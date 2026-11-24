import { describe, it, expect, beforeEach } from "vitest";
import { testPrisma, clearTestDatabase } from "./setup";
import { createTestOwner, createTestCapster } from "./helpers";
import {
  updateCapsterAvailability,
  checkCapsterAvailabilityForDate,
  getCapsterDirectory,
} from "@/server/services/profiles";
import { getInvitableShiftsWithAvailability } from "@/server/services/offers";
import {
  createBulkShifts,
  createShiftTemplate,
  listShiftTemplates,
  deleteShiftTemplate,
} from "@/server/services/shifts";
import { DomainError } from "@/server/errors";

describe("Phase 20 Automated Tests: Capster Availability Calendar, Bulk Shifts & Shift Templates", () => {
  beforeEach(async () => {
    await clearTestDatabase();
  });

  it("1. Menyimpan availableDays & blackoutDates (membersihkan tanggal lampau WIB) serta akurasi WIB pada shift dini hari 01.00-06.00 WIB", async () => {
    const capster = await createTestCapster();
    const owner = await createTestOwner();

    // Anggap "hari ini WIB" adalah 2027-03-10
    const mockNow = new Date("2027-03-10T09:00:00+07:00");

    const saved = await updateCapsterAvailability({
      userId: capster.user.id,
      now: mockNow,
      data: {
        // Hanya aktif Senin(1), Rabu(3), Jumat(5) — Selasa(2) libur rutin!
        availableDays: [5, 1, 3],
        // 2027-03-09 sudah lewat WIB -> harus otomatis dibersihkan
        blackoutDates: ["2027-03-09", "2027-03-12", "2027-03-10"],
      },
    });

    expect(saved.availableDays).toEqual([1, 3, 5]);
    expect(saved.blackoutDates).toEqual(["2027-03-10", "2027-03-12"]);

    // Uji kritis zona waktu WIB vs UTC:
    // Selasa, 2027-03-16 pukul 02:30 WIB adalah 2027-03-15T19:30:00.000Z (di UTC masih Senin 15 Maret!)
    // Karena di WIB sudah Selasa (indeks 2), dan capster tidak aktif di hari Selasa (2), wajib terdeteksi DAY_OFF!
    const earlyMorningTuesdayWib = new Date("2027-03-16T02:30:00+07:00");
    expect(earlyMorningTuesdayWib.getUTCDay()).toBe(1); // Senin di UTC
    const evalEarlyTue = checkCapsterAvailabilityForDate(saved, earlyMorningTuesdayWib);
    expect(evalEarlyTue.wibDate).toBe("2027-03-16");
    expect(evalEarlyTue.wibDayOfWeek).toBe(2); // Selasa di WIB
    expect(evalEarlyTue.isAvailableOnDate).toBe(false);
    expect(evalEarlyTue.reason).toBe("DAY_OFF");

    // Jumat, 2027-03-12 pukul 01:15 WIB (Kamis 18:15 UTC) adalah hari aktif Jumat(5) NAMUN masuk blackoutDates("2027-03-12")
    const earlyMorningBlackoutFri = new Date("2027-03-12T01:15:00+07:00");
    const evalBlackout = checkCapsterAvailabilityForDate(saved, earlyMorningBlackoutFri);
    expect(evalBlackout.wibDate).toBe("2027-03-12");
    expect(evalBlackout.isAvailableOnDate).toBe(false);
    expect(evalBlackout.reason).toBe("BLACKOUT_DATE");

    // Jumat berikutnya, 2027-03-19 pukul 03:00 WIB -> tersedia!
    const earlyMorningAvailableFri = new Date("2027-03-19T03:00:00+07:00");
    const evalAvailable = checkCapsterAvailabilityForDate(saved, earlyMorningAvailableFri);
    expect(evalAvailable.wibDate).toBe("2027-03-19");
    expect(evalAvailable.wibDayOfWeek).toBe(5);
    expect(evalAvailable.isAvailableOnDate).toBe(true);
    expect(evalAvailable.reason).toBeNull();

    // Direktori Capster juga menyertakan flag isAvailableToday
    const dir = await getCapsterDirectory({
      userId: owner.user.id,
      role: "OWNER",
      barberProfileId: owner.profile.id,
    });
    expect(dir.items).toHaveLength(1);
    expect(typeof dir.items[0].isAvailableToday).toBe("boolean");
  });

  it("2. Deteksi peringatan jadwal libur rutin & blackoutDates pada daftar shift tawaran langsung Phase 15", async () => {
    const owner = await createTestOwner();
    const capster = await createTestCapster();

    const baseNow = new Date("2027-04-01T08:00:00+07:00");

    // Capster libur rutin hari Minggu (0), dan blackout pada Senin 2027-04-05
    await updateCapsterAvailability({
      userId: capster.user.id,
      now: baseNow,
      data: {
        availableDays: [1, 2, 3, 4, 5, 6], // Minggu (0) libur
        blackoutDates: ["2027-04-05"],      // Senin 5 April libur khusus
      },
    });

    // Buat 3 shift sekaligus: Minggu 2027-04-04, Senin 2027-04-05, Selasa 2027-04-06
    await createBulkShifts({
      shopId: owner.profile.id,
      now: baseNow,
      data: {
        title: "Shift Evaluasi Tawaran",
        dates: ["2027-04-04", "2027-04-05", "2027-04-06"],
        startTime: "10.00",
        endTime: "18.00",
        payAmount: 250000,
        capsterCount: 1,
        requiredSkills: ["Classic Cut"],
      },
    });

    const options = await getInvitableShiftsWithAvailability({
      barberProfileId: owner.profile.id,
      capsterProfileId: capster.profile.id,
      now: baseNow,
    });

    expect(options).toHaveLength(3);

    // 1. Minggu 2027-04-04 -> DAY_OFF
    expect(options[0].wibDate).toBe("2027-04-04");
    expect(options[0].isAvailableOnDate).toBe(false);
    expect(options[0].unavailableReason).toBe("DAY_OFF");

    // 2. Senin 2027-04-05 -> BLACKOUT_DATE
    expect(options[1].wibDate).toBe("2027-04-05");
    expect(options[1].isAvailableOnDate).toBe(false);
    expect(options[1].unavailableReason).toBe("BLACKOUT_DATE");

    // 3. Selasa 2027-04-06 -> Tersedia normal
    expect(options[2].wibDate).toBe("2027-04-06");
    expect(options[2].isAvailableOnDate).toBe(true);
    expect(options[2].unavailableReason).toBeNull();
  });

  it("3. createBulkShifts membuat shift multi-tanggal secara atomik dalam WIB, serta menolak tanggal duplikat, > 14 tanggal, dan tanggal lampau", async () => {
    const owner = await createTestOwner();
    const baseNow = new Date("2027-07-10T10:00:00+07:00");

    // 1. Tolak duplikat tanggal
    await expect(
      createBulkShifts({
        shopId: owner.profile.id,
        now: baseNow,
        data: {
          title: "Shift Duplikat",
          dates: ["2027-07-12", "2027-07-12"],
          startTime: "10.00",
          endTime: "18.00",
          payAmount: 250000,
          capsterCount: 1,
          requiredSkills: [],
        },
      })
    ).rejects.toThrow(/duplikat/i);

    // 2. Tolak > 14 tanggal (15 tanggal)
    const fifteenDates = Array.from({ length: 15 }, (_, idx) => {
      const day = String(11 + idx).padStart(2, "0");
      return `2027-07-${day}`;
    });
    await expect(
      createBulkShifts({
        shopId: owner.profile.id,
        now: baseNow,
        data: {
          title: "Shift Kebanyakan",
          dates: fifteenDates,
          startTime: "10.00",
          endTime: "18.00",
          payAmount: 250000,
          capsterCount: 1,
          requiredSkills: [],
        },
      })
    ).rejects.toThrow(/14 tanggal/i);

    // 3. Tolak jika salah satu tanggal sudah lewat WIB (2027-07-09 < 2027-07-10)
    await expect(
      createBulkShifts({
        shopId: owner.profile.id,
        now: baseNow,
        data: {
          title: "Shift Lampau",
          dates: ["2027-07-09", "2027-07-11"],
          startTime: "10.00",
          endTime: "18.00",
          payAmount: 250000,
          capsterCount: 1,
          requiredSkills: [],
        },
      })
    ).rejects.toThrow(/terlewat/i);

    // Pastikan belum ada satupun shift yang tersimpan di DB
    expect(await testPrisma.shift.count({ where: { shopId: owner.profile.id } })).toBe(0);

    // 4. Sukses membuat 3 tanggal valid sekaligus dalam zona waktu WIB
    const created = await createBulkShifts({
      shopId: owner.profile.id,
      now: baseNow,
      data: {
        title: "Paket Shift Weekend",
        dates: ["2027-07-18", "2027-07-16", "2027-07-17"],
        startTime: "10.00",
        endTime: "19.00",
        payAmount: 275000,
        capsterCount: 2,
        requiredSkills: ["Skin Fade", "Beard Trim"],
      },
    });

    expect(created).toHaveLength(3);
    // Terurut berdasarkan tanggal dan akurat UTC+7 (10:00 WIB = 03:00 UTC)
    expect(created[0].startAt.toISOString()).toBe("2027-07-16T03:00:00.000Z");
    expect(created[0].endAt.toISOString()).toBe("2027-07-16T12:00:00.000Z");
    expect(created[1].startAt.toISOString()).toBe("2027-07-17T03:00:00.000Z");
    expect(created[2].startAt.toISOString()).toBe("2027-07-18T03:00:00.000Z");
  });

  it("4. CRUD ShiftTemplate terisolasi ketat per barbershop (proteksi IDOR) dan dibatasi maksimal 10 template", async () => {
    const ownerA = await createTestOwner();
    const ownerB = await createTestOwner();

    const tplA = await createShiftTemplate({
      shopId: ownerA.profile.id,
      data: {
        name: "Shift Akhir Pekan Kemang",
        title: "Shift Sabtu Minggu",
        startTime: "10.00",
        endTime: "20.00",
        capsterCount: 2,
        payType: "FLAT",
        payAmount: 300000,
        requiredSkills: ["Skin Fade"],
        notes: "Bawa clipper sendiri",
      },
    });

    // Toko B tidak bisa melihat template milik Toko A
    const listA = await listShiftTemplates(ownerA.profile.id);
    const listB = await listShiftTemplates(ownerB.profile.id);
    expect(listA).toHaveLength(1);
    expect(listA[0].id).toBe(tplA.id);
    expect(listB).toHaveLength(0);

    // Toko B mencoba menghapus template milik Toko A -> harus ditolak FORBIDDEN
    await expect(
      deleteShiftTemplate({
        shopId: ownerB.profile.id,
        templateId: tplA.id,
      })
    ).rejects.toThrow(DomainError);

    // Template Toko A tetap aman
    expect(await listShiftTemplates(ownerA.profile.id)).toHaveLength(1);

    // Tambah 9 template lagi untuk Toko A hingga mencapai batas 10
    for (let i = 2; i <= 10; i++) {
      await createShiftTemplate({
        shopId: ownerA.profile.id,
        data: {
          name: `Template ${i}`,
          title: `Judul Shift ${i}`,
          startTime: "09.00",
          endTime: "17.00",
          capsterCount: 1,
          payType: "FLAT",
          payAmount: 200000,
          requiredSkills: [],
        },
      });
    }

    // Template ke-11 harus ditolak
    await expect(
      createShiftTemplate({
        shopId: ownerA.profile.id,
        data: {
          name: "Template 11 Lebih Kuota",
          title: "Judul 11",
          startTime: "09.00",
          endTime: "17.00",
          capsterCount: 1,
          payType: "FLAT",
          payAmount: 200000,
          requiredSkills: [],
        },
      })
    ).rejects.toThrow(/Maksimal 10 template/i);

    // Toko A menghapus salah satu templatenya sendiri -> sukses
    await deleteShiftTemplate({
      shopId: ownerA.profile.id,
      templateId: tplA.id,
    });
    expect(await listShiftTemplates(ownerA.profile.id)).toHaveLength(9);
  });
});

