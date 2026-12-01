import { prisma } from "@/lib/prisma";
import { buildCsv } from "@/lib/csv";
import { generatePersistentInvoiceNumber } from "@/lib/invoice";

const WIB_OFFSET_MS = 7 * 60 * 60 * 1000;

const MONTH_NAMES_ID = [
  "Januari",
  "Februari",
  "Maret",
  "April",
  "Mei",
  "Juni",
  "Juli",
  "Agustus",
  "September",
  "Oktober",
  "November",
  "Desember",
];

export function getWibMonthRange(
  year: number,
  month: number
): { startUtc: Date; endUtcExclusive: Date; label: string } {
  const safeMonth = Math.min(12, Math.max(1, Math.trunc(month)));
  const safeYear = Math.min(2100, Math.max(2020, Math.trunc(year)));

  const startUtcMs = Date.UTC(safeYear, safeMonth - 1, 1, 0, 0, 0) - WIB_OFFSET_MS;
  const endUtcMs = Date.UTC(safeYear, safeMonth, 1, 0, 0, 0) - WIB_OFFSET_MS;

  return {
    startUtc: new Date(startUtcMs),
    endUtcExclusive: new Date(endUtcMs),
    label: `${MONTH_NAMES_ID[safeMonth - 1]} ${safeYear}`,
  };
}

export function getCurrentWibYearMonth(now: Date = new Date()): {
  year: number;
  month: number;
} {
  const wib = new Date(now.getTime() + WIB_OFFSET_MS);
  return {
    year: wib.getUTCFullYear(),
    month: wib.getUTCMonth() + 1,
  };
}

export interface OwnerMonthlyFinanceRow {
  bookingId: string;
  invoiceNumber: string;
  shiftTitle: string;
  shiftStartAt: string;
  capsterName: string;
  basePay: number;
  platformFee: number;
  tipAmount: number;
  totalAmount: number;
  status: string;
  paymentChannel: string;
  payoutMethod: string | null;
  proofMediaId: string | null;
  transactionStatus: string | null;
}

export interface OwnerMonthlyFinancialReport {
  year: number;
  month: number;
  periodLabel: string;
  summary: {
    completedShiftsCount: number;
    totalBasePay: number;
    totalPlatformFee: number;
    totalTipsGiven: number;
    totalEscrowed: number;
    totalCancelledOrRefunded: number;
    grandTotalPaid: number;
  };
  rows: OwnerMonthlyFinanceRow[];
}

export async function getOwnerMonthlyFinancialReport(
  shopId: string,
  year: number,
  month: number
): Promise<OwnerMonthlyFinancialReport> {
  const { startUtc, endUtcExclusive, label } = getWibMonthRange(year, month);

  const bookings = await prisma.booking.findMany({
    where: {
      shift: {
        shopId,
        startAt: {
          gte: startUtc,
          lt: endUtcExclusive,
        },
      },
      OR: [
        { status: { in: ["ACCEPTED", "COMPLETED", "CANCELLED"] } },
        { paymentOrder: { isNot: null } },
        { transaction: { isNot: null } },
      ],
    },
    include: {
      shift: { select: { title: true, startAt: true, payAmount: true } },
      capster: { select: { user: { select: { name: true } } } },
      paymentOrder: true,
      transaction: true,
      tip: true,
    },
    orderBy: { shift: { startAt: "desc" } },
  });

  let completedShiftsCount = 0;
  let totalBasePay = 0;
  let totalPlatformFee = 0;
  let totalTipsGiven = 0;
  let totalEscrowed = 0;
  let totalCancelledOrRefunded = 0;
  let grandTotalPaid = 0;

  const rows: OwnerMonthlyFinanceRow[] = [];

  for (const b of bookings) {
    const basePay =
      b.paymentOrder?.shiftAmount ?? b.agreedPayAmount ?? b.shift.payAmount;
    const platformFee = b.paymentOrder?.platformFee ?? 0;
    const tipAmount =
      b.tip && (b.tip.status === "PAID" || b.tip.status === "DISBURSED")
        ? b.tip.amount
        : 0;
    const totalAmount = basePay + platformFee + tipAmount;

    if (b.status === "COMPLETED") {
      completedShiftsCount++;
    }

    const isCancelledOrRefunded =
      b.status === "CANCELLED" ||
      b.paymentOrder?.status === "REFUNDED" ||
      b.paymentOrder?.status === "EXPIRED";

    if (isCancelledOrRefunded) {
      if (b.paymentOrder?.status === "REFUNDED") {
        totalCancelledOrRefunded += b.paymentOrder.totalAmount;
      }
    } else if (
      b.transaction?.status === "ESCROWED" &&
      b.status !== "COMPLETED"
    ) {
      totalEscrowed += basePay;
    }

    const isPaid =
      b.paymentOrder?.status === "PAID" ||
      b.transaction?.status === "COMPLETED" ||
      b.transaction?.status === "ESCROWED";

    if (isPaid && !isCancelledOrRefunded) {
      totalBasePay += basePay;
      totalPlatformFee += platformFee;
      totalTipsGiven += tipAmount;
      grandTotalPaid += totalAmount;
    } else if (tipAmount > 0) {
      totalTipsGiven += tipAmount;
      grandTotalPaid += tipAmount;
    }

    const invoiceNumber =
      b.paymentOrder?.invoiceNumber ??
      b.transaction?.receiptNumber ??
      generatePersistentInvoiceNumber(b.id, b.shift.startAt);

    rows.push({
      bookingId: b.id,
      invoiceNumber,
      shiftTitle: b.shift.title,
      shiftStartAt: b.shift.startAt.toISOString(),
      capsterName: b.capster.user.name,
      basePay,
      platformFee,
      tipAmount,
      totalAmount,
      status: b.status,
      paymentChannel: b.paymentOrder?.channel ?? (b.transaction?.payoutMethod ?? "MANUAL"),
      payoutMethod: b.transaction?.payoutMethod ?? null,
      proofMediaId: b.transaction?.proofMediaId ?? null,
      transactionStatus: b.transaction?.status ?? null,
    });
  }

  return {
    year,
    month,
    periodLabel: label,
    summary: {
      completedShiftsCount,
      totalBasePay,
      totalPlatformFee,
      totalTipsGiven,
      totalEscrowed,
      totalCancelledOrRefunded,
      grandTotalPaid,
    },
    rows,
  };
}

export interface CapsterMonthlyFinanceRow {
  bookingId: string;
  invoiceNumber: string;
  shopName: string;
  shiftTitle: string;
  shiftStartAt: string;
  workHours: number;
  baseEarnings: number;
  tipAmount: number;
  netTotal: number;
  payoutStatus: string;
  payoutMethod: string | null;
  proofMediaId: string | null;
}

export interface CapsterMonthlyFinancialReport {
  year: number;
  month: number;
  periodLabel: string;
  summary: {
    completedShiftsCount: number;
    totalWorkHours: number;
    totalBaseEarnings: number;
    totalTipsReceived: number;
    totalDisbursed: number;
    totalEscrowed: number;
  };
  rows: CapsterMonthlyFinanceRow[];
}

export async function getCapsterMonthlyFinancialReport(
  capsterProfileId: string,
  year: number,
  month: number
): Promise<CapsterMonthlyFinancialReport> {
  const { startUtc, endUtcExclusive, label } = getWibMonthRange(year, month);

  const bookings = await prisma.booking.findMany({
    where: {
      capsterId: capsterProfileId,
      shift: {
        startAt: {
          gte: startUtc,
          lt: endUtcExclusive,
        },
      },
      OR: [
        { status: { in: ["ACCEPTED", "COMPLETED"] } },
        { transaction: { isNot: null } },
      ],
    },
    include: {
      shift: {
        select: {
          title: true,
          startAt: true,
          endAt: true,
          payAmount: true,
          shop: { select: { shopName: true } },
        },
      },
      paymentOrder: { select: { invoiceNumber: true } },
      transaction: true,
      tip: true,
    },
    orderBy: { shift: { startAt: "desc" } },
  });

  let completedShiftsCount = 0;
  let totalWorkMinutes = 0;
  let totalBaseEarnings = 0;
  let totalTipsReceived = 0;
  let totalDisbursed = 0;
  let totalEscrowed = 0;

  const rows: CapsterMonthlyFinanceRow[] = [];

  for (const b of bookings) {
    const baseEarnings =
      b.transaction?.amount ?? b.agreedPayAmount ?? b.shift.payAmount;
    const tipAmount =
      b.tip && (b.tip.status === "PAID" || b.tip.status === "DISBURSED")
        ? b.tip.amount
        : 0;
    const netTotal = baseEarnings + tipAmount;

    const diffMs = b.shift.endAt.getTime() - b.shift.startAt.getTime();
    const workHours =
      diffMs > 0 ? Math.round((diffMs / (1000 * 60 * 60)) * 10) / 10 : 0;

    if (b.status === "COMPLETED") {
      completedShiftsCount++;
      if (diffMs > 0) {
        totalWorkMinutes += diffMs / (1000 * 60);
      }
    }

    totalBaseEarnings += baseEarnings;
    totalTipsReceived += tipAmount;

    if (b.transaction?.status === "COMPLETED") {
      totalDisbursed += baseEarnings;
    } else if (b.transaction?.status === "ESCROWED") {
      totalEscrowed += baseEarnings;
    }

    if (b.tip?.status === "DISBURSED" || b.tip?.status === "PAID") {
      totalDisbursed += tipAmount;
    }

    const invoiceNumber =
      b.paymentOrder?.invoiceNumber ??
      b.transaction?.receiptNumber ??
      generatePersistentInvoiceNumber(b.id, b.shift.startAt);

    rows.push({
      bookingId: b.id,
      invoiceNumber,
      shopName: b.shift.shop.shopName,
      shiftTitle: b.shift.title,
      shiftStartAt: b.shift.startAt.toISOString(),
      workHours,
      baseEarnings,
      tipAmount,
      netTotal,
      payoutStatus: b.transaction?.status ?? b.status,
      payoutMethod: b.transaction?.payoutMethod ?? null,
      proofMediaId: b.transaction?.proofMediaId ?? null,
    });
  }

  return {
    year,
    month,
    periodLabel: label,
    summary: {
      completedShiftsCount,
      totalWorkHours: Math.round((totalWorkMinutes / 60) * 10) / 10,
      totalBaseEarnings,
      totalTipsReceived,
      totalDisbursed,
      totalEscrowed,
    },
    rows,
  };
}

export function buildOwnerMonthlyFinanceCsv(
  report: OwnerMonthlyFinancialReport
): string {
  return buildCsv(
    [
      "Periode",
      "Nomor Invoice",
      "Tanggal Shift (WIB)",
      "Judul Shift",
      "Capster",
      "Tarif Shift (Rp)",
      "Biaya Layanan (Rp)",
      "Tip (Rp)",
      "Total (Rp)",
      "Metode",
      "Status",
    ],
    report.rows.map((r) => [
      report.periodLabel,
      r.invoiceNumber,
      r.shiftStartAt,
      r.shiftTitle,
      r.capsterName,
      r.basePay,
      r.platformFee,
      r.tipAmount,
      r.totalAmount,
      r.paymentChannel,
      r.status,
    ])
  );
}

export function buildCapsterMonthlyFinanceCsv(
  report: CapsterMonthlyFinancialReport
): string {
  return buildCsv(
    [
      "Periode",
      "Nomor Invoice",
      "Tanggal Shift (WIB)",
      "Barbershop",
      "Judul Shift",
      "Jam Kerja",
      "Upah Pokok (Rp)",
      "Tip 0% Potongan (Rp)",
      "Total Bersih (Rp)",
      "Status Pencairan",
    ],
    report.rows.map((r) => [
      report.periodLabel,
      r.invoiceNumber,
      r.shiftStartAt,
      r.shopName,
      r.shiftTitle,
      r.workHours,
      r.baseEarnings,
      r.tipAmount,
      r.netTotal,
      r.payoutStatus,
    ])
  );
}
