"use client";

import React, { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { registerBarberAction } from "@/app/actions/register";

const SKILL_OPTIONS = [
  "Skin Fade",
  "Classic Cut",
  "Hair Tattoo",
  "Beard Trim",
  "Coloring",
  "Hot Towel Massage",
  "Pompadour",
];

const EXPERIENCE_OPTIONS = [
  "Kurang dari 1 tahun",
  "1 - 2 tahun",
  "3 - 5 tahun",
  "Lebih dari 5 tahun (Senior Barber)",
];

export default function RegisterBarberPage() {
  const router = useRouter();

  const [fullName, setFullName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [experience, setExperience] = useState("");
  const [whatsapp, setWhatsapp] = useState("");
  const [selectedSkills, setSelectedSkills] = useState<string[]>([]);
  const [expectedRate, setExpectedRate] = useState("200.000");
  const [portfolioFiles, setPortfolioFiles] = useState<
    { file: File; previewUrl: string }[]
  >([]);
  const [isDraggingPhoto, setIsDraggingPhoto] = useState(false);
  const [photoError, setPhotoError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const portfolioInputRef = React.useRef<HTMLInputElement | null>(null);

  const addPortfolioFiles = (incoming: File[]) => {
    setPhotoError(null);
    const allowed = new Set(["image/jpeg", "image/png", "image/webp"]);
    const remaining = Math.max(0, 3 - portfolioFiles.length);
    if (remaining <= 0) {
      setPhotoError("Maksimal 3 foto portofolio saat pendaftaran.");
      return;
    }
    const chosen = incoming.slice(0, remaining);
    for (const f of chosen) {
      if (!allowed.has(f.type)) {
        setPhotoError("Gunakan foto berformat JPEG, PNG, atau WebP.");
        return;
      }
      if (f.size > 5 * 1024 * 1024) {
        setPhotoError("Ukuran masing-masing foto maksimal 5 MB.");
        return;
      }
    }
    const mapped = chosen.map((f) => ({
      file: f,
      previewUrl: URL.createObjectURL(f),
    }));
    setPortfolioFiles((prev) => [...prev, ...mapped]);
  };

  const removePortfolioFile = (index: number) => {
    setPortfolioFiles((prev) => {
      const target = prev[index];
      if (target) URL.revokeObjectURL(target.previewUrl);
      return prev.filter((_, i) => i !== index);
    });
  };

  const toggleSkill = (skill: string) => {
    setSelectedSkills((prev) =>
      prev.includes(skill) ? prev.filter((s) => s !== skill) : [...prev, skill]
    );
  };

  // Form valid jika Nama, Email, Password, Pengalaman, dan WhatsApp terisi
  const isFormValid =
    fullName.trim().length > 0 &&
    email.trim().length > 0 &&
    password.trim().length >= 8 &&
    password.trim().length <= 128 &&
    experience.trim().length > 0 &&
    whatsapp.trim().length > 0;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!isFormValid) return;

    setIsSubmitting(true);
    let expYears = 1;
    if (experience.includes("3 - 5")) expYears = 3;
    else if (experience.includes("Lebih")) expYears = 5;
    else if (experience.includes("1 - 2")) expYears = 2;

    const rateNum = Number(expectedRate.replace(/\D/g, "")) || 200000;

    const res = await registerBarberAction({
      fullName,
      email,
      password,
      experienceYears: expYears,
      whatsapp,
      skills: selectedSkills,
      expectedRate: rateNum,
    });

    if (res.ok) {
      if (portfolioFiles.length > 0) {
        for (const item of portfolioFiles) {
          try {
            const fd = new FormData();
            fd.append("kind", "PORTFOLIO");
            fd.append("file", item.file);
            await fetch("/api/media/upload", {
              method: "POST",
              body: fd,
            });
          } catch {
            // Lanjutkan ke dashboard meskipun salah satu unggahan opsional terkendala jaringan
          }
        }
      }
      router.push("/capster");
      router.refresh();
    } else {
      setIsSubmitting(false);
      alert(res.error || "Gagal mendaftar capster.");
    }
  };

  return (
    <div className="bg-[#FFF9F0] text-[#1B1B1B] min-h-screen flex flex-col justify-between font-sans selection:bg-[#F26B21] selection:text-white">
      {/* Top App Bar / Header */}
      <header className="sticky top-0 left-0 right-0 z-50 bg-white border-b border-[#E6DFD3]">
        <div className="h-16 sm:h-[72px] max-w-[1200px] mx-auto px-4 sm:px-8 flex items-center justify-between">
          {/* Logo & Brand */}
          <Link href="/" className="flex items-center gap-2.5 sm:gap-3">
            <div className="w-9 h-9 sm:w-10 sm:h-10 rounded-[8px] bg-[#F26B21] flex items-center justify-center text-white">
              <span className="material-symbols-outlined text-[20px] sm:text-[22px]">
                content_cut
              </span>
            </div>
            <span className="text-[18px] sm:text-[20px] font-bold text-[#1B1B1B] tracking-tight">
              Raapid <span className="text-[#F26B21]">Barbershop</span>
            </span>
          </Link>

          {/* User / Exit Action */}
          <div className="flex items-center gap-3 sm:gap-4">
            <Link
              href="/login"
              className="text-xs sm:text-sm font-bold text-[#1B1B1B] hover:text-[#F26B21] transition-colors"
            >
              Sudah Punya Akun? Masuk
            </Link>
          </div>
        </div>
      </header>

      {/* Main Container */}
      <main className="w-full flex-grow flex flex-col items-center justify-center py-10 sm:py-16 px-4 sm:px-6">
        <div className="w-full max-w-[1100px] flex flex-col lg:flex-row items-start justify-between gap-10 lg:gap-16">
          {/* LEFT COLUMN: Info */}
          <div className="w-full lg:w-[380px] xl:w-[400px] shrink-0 flex flex-col items-start pt-1">
            <span className="text-xs font-bold uppercase tracking-wider text-[#F26B21] border border-[#E6DFD3] bg-white px-2.5 py-1 rounded-[6px]">
              Pendaftaran Mitra Capster
            </span>

            {/* Heading */}
            <h1 className="text-3xl sm:text-4xl md:text-[40px] font-extrabold text-[#1B1B1B] tracking-tight mt-4 leading-[1.15]">
              Gabung Tim Capster Raapid Barbershop
            </h1>

            {/* Subtext */}
            <p className="text-sm sm:text-base text-[#5C5C5C] mt-3 sm:mt-4 leading-relaxed font-normal">
              Lengkapi profil keahlian Anda untuk mulai melamar jadwal shift di gerai Raapid Barbershop dan menerima bayaran langsung tanpa potongan.
            </p>

            {/* Back Link */}
            <Link
              className="inline-flex items-center gap-2 mt-8 text-[#5C5C5C] hover:text-[#1B1B1B] text-xs sm:text-sm font-bold"
              href="/"
            >
              <span className="material-symbols-outlined text-[18px]">arrow_back</span>
              <span>Kembali ke Beranda</span>
            </Link>
          </div>

          {/* RIGHT COLUMN: Form Card */}
          <div className="w-full lg:w-[600px] xl:w-[640px] shrink-0">
            <div className="bg-white border border-[#E6DFD3] rounded-[12px] p-6 sm:p-10">
              <form className="flex flex-col space-y-5 sm:space-y-6" onSubmit={handleSubmit}>
                {/* 1. Nama Lengkap */}
                <div className="flex flex-col space-y-1.5 sm:space-y-2">
                  <label
                    className="text-xs sm:text-sm font-bold text-[#1b1b1b]"
                    htmlFor="full-name"
                  >
                    Nama Lengkap Capster
                  </label>
                  <input
                    className="w-full h-12 bg-white border border-[#e0c0b2]/80 rounded-[10px] px-4 text-sm text-[#1b1b1b] placeholder:text-[#8c7166]/60 focus:outline-none focus:border-[#f26b21] focus:ring-2 focus:ring-[#f26b21]/20 transition-all"
                    id="full-name"
                    placeholder="contoh: Arya Pratama"
                    type="text"
                    value={fullName}
                    onChange={(e) => setFullName(e.target.value)}
                    required
                  />
                </div>

                {/* 2. Email Akun */}
                <div className="flex flex-col space-y-1.5 sm:space-y-2">
                  <label
                    className="text-xs sm:text-sm font-bold text-[#1b1b1b]"
                    htmlFor="email"
                  >
                    Email Akun
                  </label>
                  <input
                    className="w-full h-12 bg-white border border-[#e0c0b2]/80 rounded-[10px] px-4 text-sm text-[#1b1b1b] placeholder:text-[#8c7166]/60 focus:outline-none focus:border-[#f26b21] focus:ring-2 focus:ring-[#f26b21]/20 transition-all"
                    id="email"
                    name="email"
                    placeholder="nama@email.com"
                    type="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    required
                  />
                  <p className="text-[11px] sm:text-xs text-[#5e5e5e]">
                    Digunakan untuk login ke akun BarberCraft Anda.
                  </p>
                </div>

                {/* 3. Kata Sandi */}
                <div className="flex flex-col space-y-1.5 sm:space-y-2">
                  <label
                    className="text-xs sm:text-sm font-bold text-[#1b1b1b]"
                    htmlFor="password"
                  >
                    Kata Sandi
                  </label>
                  <div className="relative flex items-center border border-[#e0c0b2]/80 rounded-[10px] bg-white focus-within:border-[#f26b21] focus-within:ring-2 focus-within:ring-[#f26b21]/20 transition-all">
                    <input
                      className="w-full h-12 pl-4 pr-24 bg-transparent text-sm text-[#1b1b1b] placeholder:text-[#8c7166]/60 focus:outline-none border-none"
                      id="password"
                      name="password"
                      placeholder="Minimal 8 karakter"
                      required
                      minLength={8}
                      maxLength={128}
                      type={showPassword ? "text" : "password"}
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                    />
                    <button
                      className="absolute right-3.5 text-xs font-bold text-[#5e5e5e] hover:text-[#1b1b1b] cursor-pointer select-none transition-colors"
                      onClick={() => setShowPassword(!showPassword)}
                      type="button"
                    >
                      {showPassword ? "Sembunyikan" : "Tampilkan"}
                    </button>
                  </div>
                </div>

                {/* 4. Pengalaman Kerja (Dropdown) */}
                <div className="flex flex-col space-y-1.5 sm:space-y-2">
                  <label
                    className="text-xs sm:text-sm font-bold text-[#1b1b1b]"
                    htmlFor="experience"
                  >
                    Pengalaman Kerja
                  </label>
                  <select
                    className="w-full h-12 bg-white border border-[#e0c0b2]/80 rounded-[10px] px-4 text-sm text-[#1b1b1b] focus:outline-none focus:border-[#f26b21] focus:ring-2 focus:ring-[#f26b21]/20 transition-all cursor-pointer"
                    id="experience"
                    value={experience}
                    onChange={(e) => setExperience(e.target.value)}
                    required
                  >
                    <option value="" disabled>
                      Pilih lama pengalaman
                    </option>
                    {EXPERIENCE_OPTIONS.map((opt) => (
                      <option key={opt} value={opt}>
                        {opt}
                      </option>
                    ))}
                  </select>
                </div>

                {/* 5. Nomor WhatsApp Aktif */}
                <div className="flex flex-col space-y-1.5 sm:space-y-2">
                  <label
                    className="text-xs sm:text-sm font-bold text-[#1b1b1b]"
                    htmlFor="whatsapp"
                  >
                    Nomor WhatsApp Aktif
                  </label>
                  <div className="flex items-center h-12 bg-white border border-[#e0c0b2]/80 rounded-[10px] focus-within:border-[#f26b21] focus-within:ring-2 focus-within:ring-[#f26b21]/20 transition-all overflow-hidden">
                    <span className="px-3.5 sm:px-4 text-xs sm:text-sm font-bold text-[#1b1b1b] bg-[#f6f3f2] border-r border-[#e0c0b2]/80 flex items-center h-full select-none shrink-0">
                      +62
                    </span>
                    <input
                      className="w-full h-full bg-transparent px-4 text-sm text-[#1b1b1b] placeholder:text-[#8c7166]/60 focus:outline-none border-none"
                      id="whatsapp"
                      placeholder="812 3456 7890"
                      type="tel"
                      value={whatsapp}
                      onChange={(e) => setWhatsapp(e.target.value)}
                      required
                    />
                  </div>
                  <p className="text-[11px] sm:text-xs text-[#5e5e5e]">
                    Untuk notifikasi shift dan booking dari barbershop.
                  </p>
                </div>

                {/* 6. Keahlian Utama (Chips selector) */}
                <div className="flex flex-col space-y-1.5 sm:space-y-2">
                  <label className="text-xs sm:text-sm font-bold text-[#1b1b1b]">
                    Keahlian Utama
                  </label>
                  <div className="flex flex-wrap gap-2 pt-1">
                    {SKILL_OPTIONS.map((skill) => {
                      const isSelected = selectedSkills.includes(skill);
                      return (
                        <button
                          key={skill}
                          type="button"
                          onClick={() => toggleSkill(skill)}
                          className={`h-9 px-3.5 rounded-full border text-xs sm:text-sm font-bold transition-all duration-200 cursor-pointer flex items-center gap-1.5 active:scale-95 ${
                            isSelected
                              ? "bg-[#1b1b1b] text-white border-[#1b1b1b] shadow-xs scale-102"
                              : "bg-white text-[#1b1b1b] border-[#e0c0b2]/80 hover:border-[#f26b21] hover:bg-[#fff9f0]"
                          }`}
                        >
                          <span>{skill}</span>
                          {isSelected && (
                            <span className="material-symbols-outlined text-sm">check</span>
                          )}
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* 7. Ekspektasi Tarif Harian */}
                <div className="flex flex-col space-y-1.5 sm:space-y-2">
                  <label
                    className="text-xs sm:text-sm font-bold text-[#1b1b1b]"
                    htmlFor="rate"
                  >
                    Ekspektasi Tarif Harian
                  </label>
                  <div className="flex items-center h-12 bg-white border border-[#e0c0b2]/80 rounded-[10px] focus-within:border-[#f26b21] focus-within:ring-2 focus-within:ring-[#f26b21]/20 transition-all overflow-hidden">
                    <span className="px-3.5 sm:px-4 text-xs sm:text-sm font-bold text-[#5e5e5e] bg-[#f6f3f2] border-r border-[#e0c0b2]/80 flex items-center h-full select-none shrink-0">
                      Rp
                    </span>
                    <input
                      className="w-full h-full bg-transparent px-4 text-sm text-[#1b1b1b] placeholder:text-[#8c7166]/60 focus:outline-none border-none font-semibold"
                      id="rate"
                      placeholder="200.000"
                      type="text"
                      value={expectedRate}
                      onChange={(e) => setExpectedRate(e.target.value)}
                    />
                    <span className="px-3.5 sm:px-4 text-xs sm:text-sm font-medium text-[#5e5e5e] bg-[#f6f3f2] border-l border-[#e0c0b2]/80 flex items-center h-full select-none shrink-0">
                      / shift
                    </span>
                  </div>
                </div>

                {/* 8. Foto Portofolio / Hasil Potong (Opsional) */}
                <div className="flex flex-col space-y-1.5 sm:space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-1.5">
                      <label className="text-xs sm:text-sm font-bold text-[#1b1b1b]">
                        Foto Portofolio / Hasil Potong
                      </label>
                      <span className="text-[#5e5e5e] text-xs font-normal">(opsional)</span>
                    </div>
                    <span className="text-[11px] font-bold text-[#5e5e5e]">
                      {portfolioFiles.length} / 3 foto
                    </span>
                  </div>

                  {photoError && (
                    <div className="p-2.5 rounded-[8px] border border-[#C0392B] bg-[#FFF9F0] text-xs font-medium text-[#C0392B]">
                      {photoError}
                    </div>
                  )}

                  {portfolioFiles.length > 0 && (
                    <div className="grid grid-cols-3 gap-2.5">
                      {portfolioFiles.map((item, idx) => (
                        <div
                          key={`${item.file.name}-${idx}`}
                          className="border border-[#E6DFD3] rounded-[8px] overflow-hidden bg-[#FFF9F0] flex flex-col"
                        >
                          <div className="aspect-square w-full bg-white overflow-hidden">
                            {/* eslint-disable-next-line @next/next/no-img-element */}
                            <img
                              src={item.previewUrl}
                              alt={item.file.name}
                              className="w-full h-full object-cover"
                            />
                          </div>
                          <button
                            type="button"
                            onClick={() => removePortfolioFile(idx)}
                            className="py-1.5 text-[11px] font-bold text-[#C0392B] bg-white border-t border-[#E6DFD3] hover:bg-[#FFF9F0] cursor-pointer"
                          >
                            Hapus
                          </button>
                        </div>
                      ))}
                    </div>
                  )}

                  {portfolioFiles.length < 3 && (
                    <div
                      onDragEnter={(e) => {
                        e.preventDefault();
                        e.stopPropagation();
                        setIsDraggingPhoto(true);
                      }}
                      onDragOver={(e) => {
                        e.preventDefault();
                        e.stopPropagation();
                        e.dataTransfer.dropEffect = "copy";
                        setIsDraggingPhoto(true);
                      }}
                      onDragLeave={(e) => {
                        e.preventDefault();
                        e.stopPropagation();
                        if (e.currentTarget.contains(e.relatedTarget as Node | null)) return;
                        setIsDraggingPhoto(false);
                      }}
                      onDrop={(e) => {
                        e.preventDefault();
                        e.stopPropagation();
                        setIsDraggingPhoto(false);
                        const dropped = e.dataTransfer.files
                          ? Array.from(e.dataTransfer.files)
                          : [];
                        if (dropped.length > 0) addPortfolioFiles(dropped);
                      }}
                      onClick={() => portfolioInputRef.current?.click()}
                      role="button"
                      tabIndex={0}
                      onKeyDown={(e) => {
                        if (e.key === "Enter" || e.key === " ") {
                          e.preventDefault();
                          portfolioInputRef.current?.click();
                        }
                      }}
                      className={`w-full min-h-[128px] rounded-[12px] border-2 border-dashed flex flex-col items-center justify-center p-4 text-center cursor-pointer transition-colors ${
                        isDraggingPhoto
                          ? "border-[#f26b21] bg-[#FFF9F0]"
                          : "border-[#E6DFD3] bg-[#FFF9F0] hover:border-[#f26b21]"
                      }`}
                    >
                      <input
                        ref={portfolioInputRef}
                        type="file"
                        multiple
                        accept="image/jpeg,image/png,image/webp"
                        className="hidden"
                        onChange={(e) => {
                          const picked = e.target.files ? Array.from(e.target.files) : [];
                          e.target.value = "";
                          if (picked.length > 0) addPortfolioFiles(picked);
                        }}
                      />
                      <div className="w-9 h-9 rounded-[8px] bg-white border border-[#E6DFD3] flex items-center justify-center text-[#f26b21] mb-1.5">
                        <span className="material-symbols-outlined text-[20px]">cloud_upload</span>
                      </div>
                      <p className="text-xs font-bold text-[#1b1b1b]">
                        {isDraggingPhoto
                          ? "Lepaskan foto di sini"
                          : "Tarik dan lepas foto di sini"}
                      </p>
                      <div className="flex items-center gap-2 mt-2">
                        <span className="h-7 px-3 rounded-[6px] border border-[#E6DFD3] bg-white text-[#1b1b1b] text-[11px] font-bold inline-flex items-center">
                          Pilih foto
                        </span>
                        <span className="text-[#5e5e5e] text-[11px]">
                          JPEG, PNG, WebP • Maks 5 MB
                        </span>
                      </div>
                    </div>
                  )}
                </div>

                {/* Submit Button */}
                <div className="pt-3 sm:pt-4">
                  <button
                    className={`w-full h-12 rounded-[10px] font-bold text-sm flex items-center justify-center transition-all ${
                      isFormValid
                        ? "bg-[#f26b21] hover:bg-[#d95a16] text-white active:scale-98 cursor-pointer shadow-sm"
                        : "bg-[#f26b21] text-white opacity-40 cursor-not-allowed"
                    }`}
                    disabled={!isFormValid || isSubmitting}
                    id="submit-btn"
                    type="submit"
                  >
                    {isSubmitting ? (
                      <div className="flex items-center gap-2">
                        <span className="w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin"></span>
                        <span>Menyimpan Profil...</span>
                      </div>
                    ) : (
                      "Selesaikan & Cari Shift"
                    )}
                  </button>
                </div>
              </form>
            </div>
          </div>
        </div>
      </main>

      {/* Footer */}
      <footer className="w-full bg-white border-t border-[#E6DFD3] py-6 px-4 sm:px-8">
        <div className="max-w-[1200px] mx-auto flex flex-col md:flex-row items-center justify-between text-[#5C5C5C] text-xs gap-3">
          <p className="text-center md:text-left">
            © 2026 Raapid Barbershop. Portal Resmi Mitra Capster &amp; Penjadwalan Shift.
          </p>
          <div className="flex items-center gap-5 sm:gap-6">
            <a className="hover:text-[#1b1b1b] transition-colors" href="#">
              Bantuan
            </a>
            <a className="hover:text-[#1b1b1b] transition-colors" href="#">
              Syarat &amp; Ketentuan
            </a>
            <a className="hover:text-[#1b1b1b] transition-colors" href="#">
              Kebijakan Privasi
            </a>
          </div>
        </div>
      </footer>
    </div>
  );
}

