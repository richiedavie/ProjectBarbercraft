/**
 * Central copy repository for BarberCraft.
 * Strictly in Bahasa Indonesia without extra fluff.
 */
export const copy = {
  brand: "BarberCraft",
  logout: "Keluar",
  dashboardBtn: "Ke Dashboard",
  completeRegistrationBtn: "Lengkapi Pendaftaran",
  
  landingNav: {
    catalog: "Katalog Capster",
    schemes: "Skema Penempatan",
    howItWorks: "Cara Sewa",
    advantages: "Keunggulan",
    joinCapster: "Gabung Jadi Capster",
    rentCapster: "Sewa Capster",
  },
  
  roles: {
    owner: "OWNER",
    capster: "CAPSTER",
    unassigned: "UNASSIGNED",
  },

  ownerNav: {
    summary: "Ringkasan",
    shift: "Shift",
    applicants: "Pelamar",
    capsters: "Direktori Capster",
    barbershop: "Barbershop",
  },

  capsterNav: {
    shift: "Shift",
    applications: "Lamaran",
    wallet: "Pendapatan",
    profile: "Profil",
  },

  adminNav: {
    dashboard: "Dashboard",
    reports: "Laporan & Sengketa",
    reviews: "Moderasi Ulasan",
    users: "Kelola Pengguna",
    audit: "Log Audit",
  },

  reports: {
    title: "Laporan & Sengketa",
    fileReportBtn: "Ajukan Laporan",
    disputeNoShowBtn: "Sanggah Ketidakhadiran",
    reportPaymentBtn: "Laporkan Belum Dibayar",
    reportReviewBtn: "Laporkan Ulasan",
    successMsg: "Laporan Anda berhasil dikirim dan sedang menunggu tinjauan admin.",
    statusOpen: "Laporan sedang ditinjau",
    statusResolved: "Laporan diselesaikan",
    statusRejected: "Laporan ditolak",
    reviewAbuseTitle: "Laporkan Ulasan",
    reviewAbuseHelper:
      "Laporkan ulasan yang berisi kata kasar, fitnah, atau tidak berkaitan dengan pekerjaan. Admin akan meninjau dan dapat menyembunyikan ulasan tersebut.",
    noShowHelper:
      "Ajukan sanggahan jika Anda sebenarnya hadir atau ada kesepakatan lain dengan owner. Batas waktu sanggahan 14 hari sejak ketidakhadiran dicatat.",
    paymentHelper:
      "Ajukan laporan jika owner belum membayar lebih dari 3 hari setelah shift selesai. Admin akan meninjau akun owner terkait.",
  },

  reviewsAboutMe: {
    capsterTitle: "Ulasan tentang Anda",
    ownerTitle: "Ulasan tentang barbershop Anda",
    empty: "Belum ada ulasan.",
    noComment: "Tanpa komentar",
  },

  suspended: {
    title: "Akun Ditangguhkan",
    description: "Akses ke akun Anda dinonaktifkan sementara oleh administrator BarberCraft.",
    reasonLabel: "Alasan penangguhan",
    contactHint: "Jika menurut Anda ini keliru, hubungi tim BarberCraft.",
    logoutBtn: "Keluar dari Akun",
    backHomeBtn: "Kembali ke Beranda",
  },

  ownerSummary: {
    title: "Ringkasan",
    newShiftBtn: "Buat Shift Baru",
    activeShifts: "Shift aktif",
    activeShiftsHelper: "Dibuka dan terisi",
    incomingApplicants: "Pelamar masuk",
    incomingApplicantsHelper: "Menunggu keputusan",
    totalExpenses: "Total pengeluaran",
    totalExpensesHelper: "Bulan ini",
    emptyHeading: "Belum ada shift yang diposting.",
  },

  ownerShift: {
    title: "Shift",
    newShiftBtn: "Buat Shift Baru",
    tabs: {
      active: "Aktif",
      filled: "Terisi",
      completed: "Selesai",
      cancelled: "Dibatalkan",
    },
    emptyActive: "Belum ada shift aktif.",
    emptyFilled: "Belum ada shift terisi.",
    emptyCompleted: "Belum ada shift selesai.",
    emptyCancelled: "Belum ada shift yang dibatalkan.",
  },

  ownerNewShift: {
    title: "Buat Shift Harian",
    sections: {
      time: "Waktu",
      requirements: "Kebutuhan",
      pay: "Bayaran",
      notes: "Catatan",
    },
    fields: {
      date: "Tanggal",
      startTime: "Jam Mulai",
      endTime: "Jam Selesai",
      skills: "Keahlian Dibutuhkan",
      capsterCount: "Jumlah Capster",
      minExperience: "Pengalaman Minimum (Tahun)",
      payAmount: "Tarif per Shift",
      notes: "Catatan Tambahan",
    },
    cancelBtn: "Batal",
    publishBtn: "Terbitkan Shift",
  },

  ownerApplicants: {
    title: "Pelamar",
    tabs: {
      pending: "Menunggu",
      accepted: "Diterima",
      rejected: "Ditolak",
      cancelled: "Dibatalkan",
    },
    viewProfile: "Lihat Profil",
    accept: "Terima",
    reject: "Tolak",
    acceptedStatus: "Diterima",
    contactBtn: "Hubungi",
    emptyHeading: "Belum ada pelamar.",
    viewShiftBtn: "Lihat Shift",
  },

  ownerBarbershop: {
    title: "Barbershop",
    cards: {
      profile: "Profil Barbershop",
      operational: "Operasional",
      sop: "SOP untuk Capster",
    },
    saveBtn: "Simpan Perubahan",
  },

  capsterFeed: {
    title: "Shift Tersedia",
    filters: {
      nearest: "Terdekat",
      today: "Hari ini",
      tomorrow: "Besok",
      highestPay: "Tarif tertinggi",
    },
    perShift: "/ shift",
    applyBtn: "Lamar Shift",
    appliedBtn: "Lamaran Terkirim",
    emptyHeading: "Belum ada shift di sekitar Anda.",
  },

  capsterApplications: {
    title: "Shift Saya",
    tabs: {
      processing: "Diproses",
      accepted: "Diterima",
      completed: "Selesai",
      cancelled: "Dibatalkan",
    },
    waitingNotice: "Menunggu konfirmasi owner",
    cancelApplication: "Batalkan Lamaran",
    openInMaps: "Buka di Maps",
    contactOwner: "Hubungi Owner via WhatsApp",
    emptyHeading: "Belum ada lamaran.",
    findShiftBtn: "Cari Shift",
  },

  capsterWallet: {
    title: "Pendapatan",
    banner: "BarberCraft mencatat pendapatan; pembayaran dilakukan langsung oleh owner di luar aplikasi.",
    weekEarnings: "Penghasilan Minggu Ini",
    totalPaid: "Total Sudah Dibayar",
    pendingPayment: "Menunggu Pembayaran",
    historyTitle: "Riwayat Pendapatan Shift",
    statusPending: "Menunggu Pembayaran",
    statusPaid: "Sudah Dibayar",
    emptyHeading: "Belum ada riwayat pendapatan shift.",
  },
  ownerPayment: {
    markPaidBtn: "Tandai Sudah Dibayar",
    statusPending: "Menunggu Pembayaran",
    statusPaid: "Sudah Dibayar",
  },

  capsterProfile: {
    title: "Profil",
    skillsCard: "Keahlian",
    galleryCard: "Galeri Hasil Potong",
    certificatesCard: "Sertifikat",
    addPhotoBtn: "Tambah Foto",
    addCertificateBtn: "Tambah Sertifikat",
    editProfileBtn: "Ubah Profil",
    visibilityTitle: "Visibilitas Direktori",
    visibilityToggleLabel: "Tampilkan profil saya di direktori",
    visibilityHint:
      "Jika dinonaktifkan, profil Anda tidak tampil di direktori capster, namun tetap dapat dilihat oleh owner yang menerima atau memproses lamaran Anda.",
  },
  directory: {
    title: "Direktori Capster",
    subtitle: "Jelajahi profil capster aktif berdasarkan keahlian, pengalaman, dan ulasan barbershop.",
    filterSkillLabel: "Keahlian",
    filterMinExpLabel: "Pengalaman minimal",
    filterMinRatingLabel: "Rating minimal",
    sortLabel: "Urutkan",
    sortRating: "Rating Tertinggi",
    sortExperience: "Pengalaman Terbanyak",
    applyFilterBtn: "Terapkan Filter",
    resetFilterBtn: "Atur Ulang",
    emptyHeading: "Belum ada capster yang sesuai dengan filter Anda.",
    emptyHelper: "Coba ubah atau atur ulang kriteria pencarian di atas.",
    viewProfileBtn: "Lihat Profil",
    noRatingYet: "Belum ada ulasan",
    prevPage: "Sebelumnya",
    nextPage: "Berikutnya",
  },
  publicProfile: {
    backToDirectory: "Kembali ke Direktori",
    backToShifts: "Kembali ke Daftar Shift",
    attendanceLabel: "Tingkat kehadiran",
    attendanceNotEnough: "Belum cukup data",
    completedShiftsLabel: "Shift selesai",
    experienceLabel: "Pengalaman",
    yearsSuffix: "tahun",
    skillsTitle: "Keahlian",
    certificatesTitle: "Sertifikat",
    certificatesEmpty: "Belum ada sertifikat yang dicantumkan.",
    portfolioTitle: "Portofolio Foto",
    portfolioEmpty: "Portofolio foto akan segera tersedia.",
    reviewsTitle: "Ulasan Terbaru",
    reviewsEmpty: "Belum ada ulasan.",
    whatsappBtn: "Hubungi via WhatsApp",
    whatsappLockedNote: "Nomor WhatsApp tersedia setelah ada lamaran yang diterima (ACCEPTED).",
    barbershopOpenHours: "Jam operasional",
    barbershopChairCount: "Jumlah kursi",
    barbershopSopTitle: "SOP Barbershop",
    barbershopSopEmpty: "Belum ada SOP tertulis.",
  },
  cancelModal: {
    title: "Batalkan",
    reasonLabel: "Alasan Pembatalan",
    reasonPlaceholder: "Tuliskan alasan pembatalan (minimal 5 karakter)...",
    confirmBtn: "Konfirmasi Pembatalan",
    cancelBtn: "Batal",
  },
  rejectModal: {
    title: "Tolak Lamaran Capster",
    reasonLabel: "Alasan Penolakan",
    reasonPlaceholder: "Tuliskan alasan penolakan untuk capster (minimal 5 karakter)...",
    confirmBtn: "Konfirmasi Penolakan",
    cancelBtn: "Batal",
  },
  reviews: {
    noReviews: "Belum ada ulasan",
    reviewTitle: "Beri Ulasan",
    ratingLabel: "Rating",
    commentLabel: "Komentar",
    commentPlaceholder: "Bagikan pengalaman kerja sama Anda (opsional, minimal 5 karakter jika diisi)...",
    submitBtn: "Kirim Ulasan",
    cancelBtn: "Batal",
    successMsg: "Ulasan berhasil dikirim.",
    alreadyReviewed: "Anda sudah memberikan ulasan untuk shift ini.",
    expiredReview: "Batas waktu pemberian ulasan (14 hari) telah berakhir.",
  },
  completion: {
    confirmCompleteBtn: "Konfirmasi Selesai",
    confirmCompleteTitle: "Konfirmasi Selesai Shift",
    confirmCompleteDesc: "Apakah Anda yakin capster telah menyelesaikan shift ini dengan baik?",
    markNoShowBtn: "Tidak Hadir",
    markNoShowTitle: "Tandai Capster Tidak Hadir",
    noShowReasonLabel: "Alasan Tidak Hadir",
    noShowReasonPlaceholder: "Jelaskan mengapa capster ditandai tidak hadir (minimal 5 karakter)...",
    confirmNoShowBtn: "Konfirmasi Tidak Hadir",
  },
  notifications: {
    title: "Notifikasi",
    markAllRead: "Tandai semua dibaca",
    empty: "Tidak ada notifikasi",
    loading: "Memuat notifikasi...",
    unreadAriaLabel: "Notifikasi belum dibaca",
  },
} as const;

