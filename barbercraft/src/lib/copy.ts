/**
 * Central copy repository for BarberCraft.
 * Strictly in Bahasa Indonesia without extra fluff.
 */
export const copy = {
  brand: "Raapid Barbershop",
  logout: "Keluar",
  dashboardBtn: "Ke Dashboard",
  completeRegistrationBtn: "Lengkapi Pendaftaran",
  
  landingNav: {
    services: "Keuntungan Mitra",
    advantages: "Alur Kerja",
    catalog: "Capster Aktif",
    locations: "Lokasi Gerai",
    careerLink: "Masuk",
    portalBtn: "Daftar Jadi Capster",
  },
  
  roles: {
    owner: "PENGELOLA CABANG",
    capster: "CAPSTER",
    unassigned: "UNASSIGNED",
  },

  ownerNav: {
    summary: "Ringkasan",
    shift: "Shift",
    applicants: "Pelamar",
    capsters: "Direktori Capster",
    payroll: "Payroll & Bayar",
    barbershop: "Cabang",
    backToAdmin: "Ke Panel Admin",
  },

  capsterNav: {
    shift: "Shift",
    applications: "Lamaran",
    wallet: "Pendapatan",
    profile: "Profil",
  },

  adminNav: {
    dashboard: "Dashboard",
    payments: "Verifikasi Pembayaran",
    reports: "Laporan & Sengketa",
    reviews: "Moderasi Ulasan",
    users: "Kelola Pengguna",
    audit: "Log Audit",
    branchDashboard: "Dashboard Barbershop",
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
  media: {
    avatarTitle: "Foto Profil",
    avatarHint: "Maksimal 1 foto (JPEG, PNG, WebP hingga 5 MB).",
    portfolioTitle: "Galeri Hasil Potong",
    portfolioHint: "Unggah hingga 8 foto hasil potongan rambut terbaik Anda.",
    portfolioEmpty: "Belum ada foto hasil potong yang diunggah.",
    certificateTitle: "Sertifikat Keahlian",
    certificateHint: "Unggah hingga 5 sertifikat (JPEG, PNG, WebP hingga 5 MB). File hanya dapat dilihat oleh Anda dan admin; profil publik hanya menampilkan nama sertifikat.",
    certificateEmpty: "Belum ada sertifikat yang diunggah.",
    certificateNameLabel: "Nama Sertifikat",
    certificateNamePlaceholder: "Contoh: Sertifikat Barber Pro 2025",
    shopPhotoTitle: "Foto Barbershop",
    shopPhotoHint: "Unggah hingga 5 foto area barbershop Anda (JPEG, PNG, WebP hingga 5 MB).",
    shopPhotoEmpty: "Belum ada foto barbershop yang diunggah.",
    dropzoneTitle: "Tarik dan lepas foto di sini, atau klik untuk memilih file",
    dropzoneActiveTitle: "Lepaskan foto di sini untuk langsung mengunggah",
    dropzoneSubhint: "Format JPEG, PNG, atau WebP • Maks. 5 MB per file",
    invalidTypeError: "Format file tidak didukung. Gunakan foto JPEG, PNG, atau WebP.",
    uploadBtn: "Pilih Foto",
    uploadingBtn: "Mengunggah...",
    deleteBtn: "Hapus",
    moveLeftBtn: "Geser Kiri",
    moveRightBtn: "Geser Kanan",
    privateBadge: "Privat (Pemilik & Admin)",
    adminModerationTitle: "Moderasi Media",
    adminModerationEmpty: "Belum ada media aktif yang perlu dimoderasi.",
    adminRemoveBtn: "Hapus Media",
    adminRemoveReasonLabel: "Alasan Penghapusan",
    adminRemoveReasonPlaceholder: "Jelaskan alasan penghapusan media (minimal 3 karakter)...",
  },
  map: {
    pickerTitle: "Titik Lokasi Barbershop",
    pickerHint: "Klik atau geser penanda di peta untuk menentukan posisi barbershop.",
    useMyLocationBtn: "Gunakan lokasi saya",
    locatingBtn: "Mencari lokasi...",
    locationSetLabel: "Titik lokasi sudah ditandai",
    locationUnsetLabel: "Titik lokasi belum ditandai",
    locationDeniedError: "Izin lokasi ditolak atau tidak tersedia di browser.",
    nearestError: "Gagal mengurutkan berdasarkan jarak terdekat.",
    nearestNoCoords: "Belum ada barbershop bertitik koordinat yang tersedia di feed.",
    attributionText: "© OpenStreetMap contributors",
    shopMapTitle: "Lokasi Barbershop",
  },
  directOffer: {
    offerBtn: "Tawari Shift",
    modalTitle: "Tawari Shift ke Capster",
    selectShiftLabel: "Pilih Shift Tersedia",
    notesLabel: "Catatan Tambahan (Opsional)",
    notesPlaceholder: "Contoh: Bawa peralatan fade sendiri. Dilarang mencantumkan nomor HP/WA.",
    sendOfferBtn: "Kirim Tawaran",
    sendingBtn: "Mengirim...",
    cancelBtn: "Batal",
    emptyShiftsHeading: "Belum ada shift OPEN yang tersedia untuk ditawarkan.",
    createShiftShortcut: "Buat Shift Baru",
    successMsg: "Tawaran shift berhasil dikirim ke capster.",
    invitedTab: "Tawaran Masuk",
    invitedEmpty: "Belum ada tawaran shift masuk saat ini.",
    acceptOfferBtn: "Terima Tawaran",
    rejectOfferBtn: "Tolak",
    confirmRejectTitle: "Tolak Tawaran Shift?",
    confirmRejectDesc: "Tawaran ini akan ditandai ditolak dan tidak bisa diterima lagi.",
    cancelOfferBtn: "Batalkan Tawaran",
    invitedBadge: "Menunggu Respons (Diundang)",
  },
  reminders: {
    reminder24hTitle: "Pengingat Shift Besok",
    reminder24hMsg: (shiftTitle: string, shopName: string, wibTime: string) =>
      `Jangan lupa shift ${shiftTitle} di ${shopName} besok pukul ${wibTime} WIB.`,
    reminder3hTitle: "Shift Dimulai Sebentar Lagi",
    reminder3hCapsterMsg: (shiftTitle: string, shopName: string, wibTime: string) =>
      `Shift ${shiftTitle} di ${shopName} dimulai pukul ${wibTime} WIB (kurang dari 3 jam lagi).`,
    reminder3hOwnerMsg: (shiftTitle: string, capsterName: string, wibTime: string) =>
      `Shift ${shiftTitle} bersama ${capsterName} dimulai pukul ${wibTime} WIB.`,
    reviewTitle: "Beri Ulasan Shift",
    reviewMsg: (shiftTitle: string) =>
      `Shift ${shiftTitle} telah selesai. Yuk berikan ulasan Anda.`,
  },
  analytics: {
    ownerTitle: "Analitik Barbershop",
    capsterTitle: "Analitik & Pendapatan",
    adminTitle: "Analitik Platform",
    exportCsvBtn: "Unduh Laporan CSV",
    exportCapsterCsvBtn: "Unduh Rekap CSV",
    emptyChart: "Belum ada data transaksi pada 6 bulan terakhir.",
    repeatCapstersTitle: "Repeat Capster Teratas",
    repeatCapstersEmpty: "Belum ada capster yang menyelesaikan shift.",
  },
  pwa: {
    offlineTitle: "Koneksi Internet Terputus",
    offlineDesc:
      "BarberCraft membutuhkan koneksi internet untuk memuat jadwal shift dan data terbaru.",
    retryBtn: "Coba Lagi",
    installTitle: "Pasang BarberCraft",
    installDesc:
      "Akses jadwal shift lebih cepat langsung dari layar utama ponsel Anda.",
    installBtn: "Pasang Aplikasi",
    dismissBtn: "Nanti",
    iosHint:
      "Di Safari iOS, ketuk tombol Bagikan lalu pilih \"Tambah ke Layar Utama\".",
  },
  checkIn: {
    pinBoxLabel: "PIN Kehadiran Gerai",
    showPinBtn: "Lihat PIN",
    hidePinBtn: "Sembunyikan",
    copyPinBtn: "Salin PIN",
    copiedPinMsg: "Tersalin",
    waitingCheckInBadge: "Menunggu Check-In",
    ownerCheckedInBadge: (timeWib: string, methodLabel: string) =>
      `Sudah Check-In pukul ${timeWib} WIB (${methodLabel})`,
    capsterCheckInBtn: "Absen Masuk Shift",
    capsterCheckedInBadge: (timeWib: string) =>
      `Sudah Absen Masuk (${timeWib} WIB)`,
    modalTitle: "Absen Masuk Shift",
    modalSubtitle: "Pilih metode verifikasi kehadiran Anda di barbershop.",
    geoTabLabel: "Absen via Lokasi GPS",
    pinTabLabel: "Absen via PIN Gerai",
    geoDesc:
      "Pastikan Anda berada maksimal 150 meter dari titik lokasi barbershop. Koordinat Anda hanya dihitung sesaat di memori dan tidak pernah disimpan.",
    geoSubmitBtn: "Verifikasi Lokasi GPS",
    geoSubmittingBtn: "Memeriksa Lokasi...",
    geoBrowserError: "Gagal mendapatkan lokasi GPS dari perangkat Anda. Pastikan izin lokasi aktif atau gunakan PIN Gerai.",
    pinDesc:
      "Masukkan 4 digit angka PIN Kehadiran Gerai yang ditunjukkan oleh Owner di lokasi.",
    pinInputLabel: "PIN Gerai (4 Digit)",
    pinPlaceholder: "0000",
    pinSubmitBtn: "Verifikasi PIN",
    pinSubmittingBtn: "Memverifikasi...",
    closeBtn: "Tutup",
    successMsg: "Absensi masuk berhasil dicatat.",
    methodGeo: "GPS",
    methodPin: "PIN",
    methodAdminOverride: "Admin Override",
    adminNotCheckedIn: "Belum Absen Masuk",
    adminCheckedInLabel: (dateTimeWib: string, methodLabel: string) =>
      `Hadir: ${dateTimeWib} (${methodLabel})`,
    adminEvidenceTitle: "Bukti Kehadiran",
    notifCheckedInTitle: "Capster Sudah Check-In",
    notifCheckedInMsg: (
      capsterName: string,
      shiftTitle: string,
      timeWib: string,
      methodLabel: string
    ) =>
      `${capsterName} telah absen masuk pada shift ${shiftTitle} pukul ${timeWib} WIB (${methodLabel}).`,
    notifMissingTitle: "Konfirmasi Kehadiran Capster",
    notifMissingMsg: (capsterName: string, shiftTitle: string) =>
      `Waktu shift ${shiftTitle} telah berakhir dan ${capsterName} belum tercatat check-in. Mohon verifikasi kehadiran capster.`,
  },
  availability: {
    cardTitle: "Jadwal Ketersediaan & Tanggal Libur",
    cardHint:
      "Atur hari aktif rutin dan tanggal libur khusus Anda (zona waktu WIB) agar owner mengetahui ketersediaan Anda sebelum mengirim tawaran.",
    routineDaysLabel: "Hari Aktif Rutin",
    dayShortLabels: ["Min", "Sen", "Sel", "Rab", "Kam", "Jum", "Sab"],
    dayFullLabels: ["Minggu", "Senin", "Selasa", "Rabu", "Kamis", "Jumat", "Sabtu"],
    blackoutDatesLabel: "Tanggal Libur Khusus",
    blackoutDatesHint:
      "Tambahkan tanggal tertentu saat Anda berhalangan menerima shift (maksimal 60 tanggal ke depan).",
    addDateBtn: "Tambah Tanggal Libur",
    emptyBlackout: "Belum ada tanggal libur khusus yang ditandai.",
    saveBtn: "Simpan Jadwal Ketersediaan",
    savingBtn: "Menyimpan...",
    savedMsg: "Jadwal ketersediaan dan tanggal libur berhasil disimpan.",
    availableTodayBadge: "Tersedia Hari Ini",
    offTodayBadge: "Sedang Libur Hari Ini",
    offerDayOffWarning: (dayName: string) =>
      `Peringatan Jadwal: Shift ini jatuh pada hari ${dayName} yang ditandai sebagai hari libur rutin oleh capster.`,
    offerBlackoutWarning: (dateFormatted: string) =>
      `Peringatan Jadwal: Capster menandai tanggal ${dateFormatted} sebagai tanggal libur khusus.`,
  },
  bulkShift: {
    modeLabel: "Mode Tanggal Shift",
    singleDateMode: "Satu Tanggal",
    multiDateMode: "Banyak Tanggal",
    multiDateHint:
      "Tambahkan minimal 2 hingga maksimal 14 tanggal unik (WIB) untuk menerbitkan beberapa shift sekaligus.",
    addDateBtn: "Tambah Tanggal",
    selectedDatesLabel: "Daftar Tanggal Shift",
    emptyDates: "Belum ada tanggal dipilih. Tambahkan minimal 2 tanggal.",
    publishBulkBtn: (count: number) => `Terbitkan ${count} Shift`,
    templatesSectionTitle: "Template Tersimpan",
    templatesEmpty:
      "Belum ada template shift. Isi detail shift di bawah lalu simpan sebagai template untuk pemakaian cepat.",
    saveTemplateBtn: "Simpan sebagai Template",
    saveTemplateModalTitle: "Simpan sebagai Template Shift",
    templateNameLabel: "Nama Template",
    templateNamePlaceholder: "Contoh: Shift Akhir Pekan",
    confirmSaveTemplateBtn: "Simpan Template",
    savingTemplateBtn: "Menyimpan...",
    templateSavedMsg: "Template shift berhasil disimpan.",
    templateAppliedMsg: (name: string) => `Template "${name}" diterapkan ke formulir.`,
    deleteTemplateBtn: "Hapus",
  },
  webPush: {
    cardTitle: "Notifikasi Push Perangkat Ini",
    cardHint:
      "Terima pengingat shift, tawaran kerja, dan status lamaran langsung di layar kunci HP tanpa perlu membuka browser.",
    statusActive: "Aktif di perangkat ini",
    statusInactive: "Belum aktif",
    statusUnsupported: "Browser atau perangkat ini belum mendukung Web Push.",
    statusDenied:
      "Izin notifikasi diblokir browser. Aktifkan kembali di pengaturan situs browser Anda.",
    statusUnconfigured: "Layanan notifikasi push belum dikonfigurasi di server.",
    enableBtn: "Aktifkan Notifikasi",
    disableBtn: "Nonaktifkan",
    enablingBtn: "Mengaktifkan...",
    disablingBtn: "Menonaktifkan...",
    enabledMsg: "Notifikasi push berhasil diaktifkan untuk perangkat ini.",
    disabledMsg: "Notifikasi push pada perangkat ini telah dinonaktifkan.",
  },
  reliability: {
    label: "Skor Keandalan",
    newPartnerBadge: "Mitra Baru",
    scoreBadge: (score: number) => `Keandalan ${score}%`,
    avgResponseLabel: (minutes: number) => `Rata-rata respons ${minutes} menit`,
  },
  matchmaking: {
    bestMatchLabel: "Paling Cocok",
    matchScoreBadge: (score: number) => `Cocok ${Math.round(score)}%`,
  },
  escrow: {
    paymentPageTitle: "Pembayaran Escrow Shift",
    paymentPageSubtitle:
      "Dana ditahan aman di sistem escrow BarberCraft hingga shift selesai dan melewati masa sanggah 2 jam.",
    selectMethodTitle: "Pilih Metode Pembayaran",
    allowedChannelsHint: "Metode yang didukung khusus QRIS, DANA, dan GoPay.",
    shiftAmountLabel: "Tarif Shift Capster",
    platformFeeLabel: "Biaya Layanan Platform (5%)",
    totalAmountLabel: "Total Pembayaran",
    expiresAtLabel: "Batas Waktu Bayar",
    createOrderBtn: "Buat Tagihan Pembayaran",
    creatingOrderBtn: "Memproses Tagihan...",
    qrisInstructions:
      "Pindai kode QRIS di bawah menggunakan aplikasi e-wallet atau mobile banking Anda.",
    ewalletInstructions: (channel: string) =>
      `Lanjutkan pembayaran melalui tautan resmi ${channel} sebelum batas waktu berakhir.`,
    openCheckoutBtn: (channel: string) => `Bayar via ${channel}`,
    sandboxSimulateBtn: "Simulasi Pembayaran Lunas (Sandbox)",
    sandboxSimulatingBtn: "Memverifikasi Webhook Sandbox...",
    checkStatusBtn: "Periksa Status Pembayaran",
    checkingStatusBtn: "Memeriksa Status...",
    statusStillPendingMsg: "Pembayaran masih menunggu penyelesaian di gateway.",
    countdownLabel: "Sisa waktu pembayaran",
    paidBannerTitle: "Pembayaran Escrow Berhasil",
    paidBannerDesc:
      "Dana telah diamankan di escrow, status booking kini Diterima (ACCEPTED), dan kontak WhatsApp sudah terbuka.",
    expiredBannerTitle: "Tagihan Kedaluwarsa",
    expiredBannerDesc:
      "Batas waktu pembayaran 2 jam telah terlewat. Kursi shift dibuka kembali untuk pelamar lain.",
    awaitingPaymentOwnerBadge: "Menunggu Pembayaran Escrow",
    payNowBtn: "Bayar Escrow",
    awaitingPaymentCapsterBadge: "Menunggu Pembayaran Owner",
    payoutCardTitle: "Akun Pencairan Dana (DANA / GoPay)",
    payoutCardHint:
      "Atur akun e-wallet DANA atau GoPay untuk pencairan otomatis 2 jam setelah shift selesai tanpa sengketa. Nomor HP Anda dienkripsi di server.",
    payoutChannelLabel: "Kanal Pencairan",
    payoutAccountNameLabel: "Nama Pemilik Akun",
    payoutAccountNamePlaceholder: "Sesuai nama terdaftar di DANA / GoPay",
    payoutPhoneLabel: "Nomor HP Terdaftar",
    payoutPhonePlaceholder: "Contoh: 081234567890",
    payoutSaveBtn: "Simpan Akun Pencairan",
    payoutSavingBtn: "Menyimpan...",
    payoutSavedMsg: "Akun pencairan DANA/GoPay berhasil disimpan secara terenkripsi.",
    payoutCurrentLabel: "Akun aktif saat ini",
    walletEscrowedCard: "Saldo Tertahan (Escrow)",
    walletEscrowedHelper: "Cair otomatis 2 jam pasca-shift selesai",
    walletStatusEscrowed: "Tertahan di Escrow",
    walletPayoutMissingHint:
      "Lengkapi akun DANA atau GoPay di halaman Profil agar dana escrow dapat cair otomatis.",
    notifPaymentRequiredTitle: "Selesaikan Pembayaran Escrow",
    notifPaymentRequiredMsg: (shiftTitle: string, actorName: string) =>
      `Booking bersama ${actorName} untuk shift ${shiftTitle} menunggu pembayaran escrow (batas 2 jam).`,
    notifPaymentConfirmedTitle: "Pembayaran Escrow Diterima",
    notifPaymentConfirmedMsg: (shiftTitle: string, amountFormatted: string) =>
      `Pembayaran escrow sebesar ${amountFormatted} untuk shift ${shiftTitle} telah dikonfirmasi. Kontak WhatsApp kini aktif.`,
    notifPaymentExpiredTitle: "Tagihan Pembayaran Kedaluwarsa",
    notifPaymentExpiredMsg: (shiftTitle: string) =>
      `Batas waktu pembayaran 2 jam untuk shift ${shiftTitle} berakhir. Kursi shift dibuka kembali.`,
    notifPayoutSucceededTitle: "Dana Shift Cair Otomatis",
    notifPayoutSucceededMsg: (shiftTitle: string, amountFormatted: string) =>
      `Pendapatan sebesar ${amountFormatted} dari shift ${shiftTitle} telah dicairkan ke akun e-wallet Anda.`,
    notifPayoutFailedTitle: "Pencairan Dana Gagal",
    notifPayoutFailedMsg: (shiftTitle: string, reason: string) =>
      `Pencairan dana untuk shift ${shiftTitle} gagal diproses (${reason}). Tim admin akan meninjau kendala ini.`,
    notifPayoutHeldTitle: "Pencairan Ditahan Sementara",
    notifPayoutHeldMsg: (shiftTitle: string) =>
      `Pencairan dana untuk shift ${shiftTitle} ditahan sementara karena terdapat laporan sengketa aktif.`,
  },
  favorites: {
    saveBtn: "Simpan ke Langganan",
    savedBtn: "Tersimpan di Langganan",
    savingBtn: "Memproses...",
    directoryTabAll: "Semua Capster",
    directoryTabFavorites: "Capster Langganan Saya",
    favoriteBadge: "Langganan Toko Anda",
    emptyFavoritesHeading: "Belum ada capster langganan yang sesuai dengan filter.",
    emptyFavoritesHelper:
      "Simpan capster dari direktori atau riwayat shift agar mudah dipanggil kembali.",
    rebookBtn: "Panggil Lagi",
    rebookModalTitle: "Panggil Lagi Capster (1-Click Rebook)",
    rebookCapsterLabel: "Capster Tujuan",
    rebookTitleLabel: "Judul Shift",
    rebookDateLabel: "Tanggal Shift Baru (WIB)",
    rebookStartTimeLabel: "Jam Mulai (WIB)",
    rebookEndTimeLabel: "Jam Selesai (WIB)",
    rebookPayAmountLabel: "Tarif per Shift",
    rebookSkillsLabel: "Keahlian Dibutuhkan",
    rebookNotesLabel: "Catatan Tambahan (Opsional)",
    rebookNotesPlaceholder: "Contoh: Jam dan perlengkapan sama seperti shift sebelumnya. Dilarang mencantumkan nomor HP/WA.",
    rebookSendBtn: "Kirim Tawaran Panggil Lagi",
    rebookSendingBtn: "Mengirim Tawaran...",
    rebookCancelBtn: "Batal",
    rebookSuccessMsg: "Tawaran shift baru berhasil dikirim ke capster langganan.",
    rebookAvailableMsg: "Kalender capster menunjukkan jadwal tersedia pada tanggal ini.",
    notifyFavoritesCheckbox: "Beritahu Capster Langganan Saya",
    notifyFavoritesHint:
      "Kirim 1 notifikasi ringkasan ke capster langganan aktif yang tidak sedang libur pada tanggal shift.",
    notifNewShiftTitle: "Shift Baru dari Barbershop Langganan",
    notifNewShiftMsg: (
      shopName: string,
      shiftTitle: string,
      shiftCount: number,
      startDateWib?: string
    ) =>
      shiftCount > 1
        ? `${shopName} membuka ${shiftCount} shift baru${startDateWib ? ` mulai ${startDateWib}` : ""}.`
        : `${shopName} membuka shift baru: ${shiftTitle}${startDateWib ? ` (${startDateWib})` : ""}.`,
  },
  urgent: {
    badge: "MENDESAK",
    filterBtn: "Butuh Cepat (Hari Ini)",
    escrowCreditBanner: (amountFormatted: string) =>
      `Dana Escrow ${amountFormatted} Tersedia untuk Pengganti`,
    notifUrgentTitle: "Shift Mendesak Dibutuhkan",
    notifUrgentMsg: (shopName: string, shiftTitle: string, startTimeWib?: string) =>
      `${shopName} membutuhkan capster segera untuk shift ${shiftTitle}${startTimeWib ? ` pukul ${startTimeWib} WIB` : ""}.`,
    notifRolloverOwnerTitle: "Dana Escrow Dialihkan ke Pengganti",
    notifRolloverOwnerMsg: (capsterName: string, shiftTitle: string, amountFormatted: string) =>
      `Dana escrow ${amountFormatted} otomatis dialihkan ke ${capsterName} untuk shift ${shiftTitle} tanpa pembayaran ulang.`,
    notifRolloverCapsterTitle: "Lamaran Diterima (Escrow Aktif)",
    notifRolloverCapsterMsg: (shiftTitle: string) =>
      `Lamaran Anda sebagai pengganti pada shift ${shiftTitle} telah diterima dengan dana escrow aktif.`,
    notifCancelEscrowSavedMsg: (capsterName: string, shiftTitle: string, amountFormatted: string) =>
      `${capsterName} membatalkan shift ${shiftTitle}. Dana escrow ${amountFormatted} tetap aman tersimpan di shift ini untuk capster pengganti.`,
  },
  kyc: {
    sectionTitle: "Verifikasi Identitas (KTP)",
    sectionHint:
      "Unggah foto KTP asli Anda untuk mendapatkan lencana Identitas Terverifikasi dan membuka peluang tier Master Barber. Dokumen bersifat privat dan hanya dapat dilihat oleh Anda serta admin.",
    statusUnverified: "Belum Diverifikasi",
    statusPending: "Menunggu Tinjauan Admin",
    statusVerified: "Identitas Terverifikasi",
    statusRejected: "Verifikasi Ditolak",
    verifiedBadge: "Identitas Terverifikasi",
    uploadBtn: "Unggah Foto KTP",
    uploadingBtn: "Mengunggah KTP...",
    lockedPendingHint:
      "Dokumen KTP Anda sedang ditinjau oleh admin. Pengunggahan ulang dikunci selama proses peninjauan.",
    lockedVerifiedHint:
      "Identitas Anda telah terverifikasi secara resmi dan dokumen dikunci.",
    rejectionReasonLabel: "Alasan Penolakan",
    adminNavLabel: "Verifikasi KYC",
    adminPageTitle: "Verifikasi Identitas Capster (KYC KTP)",
    adminPageSubtitle:
      "Tinjau dokumen KTP capster secara privat. Setiap pembukaan, persetujuan, dan penolakan tercatat otomatis di Log Audit.",
    adminEmpty: "Belum ada pengajuan verifikasi KTP yang menunggu tinjauan.",
    approveBtn: "Setujui KYC",
    rejectBtn: "Tolak KYC",
    rejectReasonLabel: "Alasan Penolakan KYC",
    rejectReasonPlaceholder:
      "Tuliskan alasan penolakan yang jelas (minimal 5 karakter, misal: Foto KTP buram atau terpotong)...",
    viewKtpBtn: "Lihat Foto KTP",
    hideKtpBtn: "Tutup Foto KTP",
    notifVerifiedTitle: "Verifikasi KTP Disetujui",
    notifVerifiedMsg:
      "Identitas KTP Anda telah diverifikasi oleh admin. Lencana Identitas Terverifikasi kini aktif di profil Anda.",
    notifRejectedTitle: "Verifikasi KTP Ditolak",
    notifRejectedMsg: (reason: string) =>
      `Pengajuan KTP Anda ditolak: ${reason}. Silakan unggah ulang foto KTP yang jelas.`,
  },
  tiers: {
    MITRA_BARU: "Mitra Baru",
    MITRA_AKTIF: "Mitra Aktif",
    CAPSTER_TERPERCAYA: "Capster Terpercaya",
    MASTER_BARBER: "Master Barber",
  },
  chat: {
    openBtn: "Diskusi Shift",
    drawerTitle: "Diskusi Shift",
    closeBtn: "Tutup",
    antiBypassBanner:
      "Demi keamanan transaksi, nomor kontak dan tautan disensor otomatis hingga booking aktif.",
    readOnlyBanner:
      "Diskusi bersifat hanya-baca karena status booking telah berakhir.",
    emptyMessages:
      "Belum ada pesan. Mulai diskusi mengenai detail shift di sini.",
    inputPlaceholder: "Tulis pesan untuk koordinasi shift...",
    sendBtn: "Kirim",
    sendingBtn: "Mengirim...",
    maskedNotice:
      "Sebagian pesan disensor otomatis demi keamanan transaksi.",
    notifNewMessageTitle: "Pesan Baru Diskusi Shift",
    notifNewMessageMsg: (actorName: string, shiftTitle: string) =>
      `${actorName} mengirim pesan baru pada diskusi shift ${shiftTitle}.`,
  },
  negotiation: {
    toggleLabel: "Ajukan Negosiasi Tarif",
    proposedAmountLabel: "Tarif yang Diajukan (Rp)",
    reasonLabel: "Alasan Negosiasi (Opsional)",
    reasonPlaceholder:
      "Contoh: Jarak lokasi cukup jauh atau membawa alat fade lengkap. Dilarang mencantumkan nomor HP/WA.",
    diffMore: (diffFormatted: string) => `+${diffFormatted} dari tarif standar`,
    diffLess: (diffFormatted: string) => `-${diffFormatted} dari tarif standar`,
    badgePending: (amountFormatted: string) => `Negosiasi Tarif: ${amountFormatted}`,
    badgeAccepted: (amountFormatted: string) => `Tarif Disepakati: ${amountFormatted}`,
    badgeRejected: "Negosiasi Tarif Ditolak (Tarif Standar)",
    acceptBtn: "Setuju Tarif",
    rejectBtn: "Tolak Tarif",
    notifSubmittedTitle: "Pengajuan Negosiasi Tarif",
    notifSubmittedMsg: (actorName: string, shiftTitle: string, amountFormatted: string) =>
      `${actorName} mengajukan negosiasi tarif ${amountFormatted} untuk shift ${shiftTitle}.`,
    notifDecidedAcceptedTitle: "Negosiasi Tarif Disetujui",
    notifDecidedAcceptedMsg: (shiftTitle: string, amountFormatted: string) =>
      `Pengajuan tarif ${amountFormatted} untuk shift ${shiftTitle} telah disetujui owner.`,
    notifDecidedRejectedTitle: "Negosiasi Tarif Ditolak",
    notifDecidedRejectedMsg: (shiftTitle: string) =>
      `Pengajuan negosiasi tarif untuk shift ${shiftTitle} ditolak. Lamaran Anda tetap aktif dengan tarif standar.`,
  },
  tips: {
    giveTipBtn: "Beri Tip",
    tipSentBadge: (amountFormatted: string) => `Tip Terkirim: ${amountFormatted}`,
    tipPendingBadge: (amountFormatted: string) => `Tip Menunggu Bayar: ${amountFormatted}`,
    modalTitle: "Beri Tip untuk Capster",
    modalSubtitle:
      "100% tip menjadi hak capster tanpa potongan komisi platform (0%).",
    quickAmountLabel: "Pilih Nominal Cepat",
    customAmountLabel: "Atau Nominal Lain (Rp 5.000 - Rp 1.000.000)",
    channelLabel: "Metode Pembayaran Tip",
    submitBtn: "Kirim Tip",
    submittingBtn: "Memproses...",
    cancelBtn: "Batal",
    simulatePaidBtn: "Simulasi Tip Lunas (Sandbox)",
    walletTipCard: "Total Tip Diterima",
    walletTipHelper: "100% milik Anda (0% komisi platform)",
    notifTipTitle: "Anda Menerima Tip",
    notifTipMsg: (amountFormatted: string, shiftTitle: string) =>
      `Anda menerima tip sebesar ${amountFormatted} dari owner untuk shift ${shiftTitle}.`,
  },
  invoice: {
    viewBtn: "Lihat Invoice",
    title: "INVOICE RESMI",
    printBtn: "Cetak / Simpan PDF",
    backBtn: "Kembali",
    invoiceNumberLabel: "Nomor Invoice",
    issueDateLabel: "Tanggal Terbit (WIB)",
    statusPaid: "LUNAS",
    statusPending: "MENUNGGU PEMBAYARAN",
    statusCancelled: "DIBATALKAN / REFUND",
    employerSection: "Pihak Pemberi Kerja (Barbershop)",
    partnerSection: "Pihak Mitra (Capster)",
    shiftItemLabel: "Tarif Shift Disepakati",
    baseWageLabel: "Upah Pokok Shift",
    platformFeeLabel: "Biaya Layanan Platform (5%)",
    tipLabel: "Tip Capster (0% Komisi Platform)",
    ownerTotalLabel: "Total Tagihan",
    capsterNetLabel: "Total Diterima Bersih",
    paymentMethodLabel: "Metode Pembayaran",
    gatewayRefLabel: "Referensi Gateway",
    manualMethodLabel: "MANUAL",
  },
  monthlyFinance: {
    ownerPageTitle: "Laporan Keuangan Bulanan",
    capsterPageTitle: "Laporan Keuangan Bulanan",
    navLinkLabel: "Laporan Bulanan",
    monthLabel: "Bulan",
    yearLabel: "Tahun",
    applyBtn: "Tampilkan",
    printBtn: "Cetak Laporan",
    downloadCsvBtn: "Unduh CSV Bulanan",
    emptyRows: "Belum ada transaksi pada periode bulan ini.",
  },
  featuredCapsters: {
    sectionTitle: "Capster Aktif di Raapid Barbershop",
    sectionSubtitle:
      "Lihat para capster mitra dan reguler yang aktif mengambil jadwal shift di jaringan gerai Raapid Barbershop.",
    statusAvailable: "TERSEDIA SHIFT",
    statusOnDuty: "AKTIF",
    statusDayOff: "SEDANG LIBUR",
    specialtyLabel: "Keahlian Utama",
    cityLabel: "Area Domisili",
    cityFallback: "Jabodetabek",
    emptyHeading: "Jadilah Capster Pertama yang Aktif",
    emptySubtitle:
      "Daftarkan profilmu sekarang untuk mulai melamar jadwal shift harian, pengganti, maupun penempatan reguler di Raapid Barbershop.",
    experienceLabel: (years: number | null) =>
      years && years > 0 ? `${years} Th Pengalaman` : "Mitra Capster",
    completedMeta: (completedCount: number, uniqueShopsCount: number) =>
      completedCount > 0
        ? `Telah menyelesaikan ${completedCount} shift di ${uniqueShopsCount} gerai Raapid`
        : "Mitra capster aktif di portal Raapid Barbershop",
  },
  payroll: {
    pageTitle: "Payroll & Pembayaran Capster",
    pageSubtitle:
      "Kelola pembayaran langsung ke capster (0% potongan platform) disertai bukti transfer dan konfirmasi 2 arah.",
    markPaidBtn: "Tandai Sudah Dibayar",
    modalTitle: "Konfirmasi Pembayaran ke Capster",
    modalSubtitle:
      "Pilih metode pembayaran langsung. Status akan menunggu konfirmasi penerima hingga capster menyetujui atau otomatis lunas dalam 48 jam.",
    methodTransfer: "Transfer Bank / E-Wallet",
    methodCash: "Tunai di Gerai",
    uploadProofLabel: "Foto / Screenshot Bukti Transfer (Wajib)",
    uploadProofOptionalLabel: "Foto Bukti / Kuitansi (Opsional)",
    cashNoteLabel: "Catatan Penyerahan Tunai (Wajib)",
    cashNotePlaceholder: "Contoh: Diserahkan tunai oleh kepala cabang di kasir gerai.",
    transferNotePlaceholder: "Opsional: Referensi transfer BCA / DANA / GoPay",
    submitPaidBtn: "Kirim Bukti & Tandai Dibayar",
    submittingBtn: "Memproses...",
    viewProofBtn: "Lihat Bukti Transfer",
    statusPending: "Belum Dibayar",
    statusAwaiting: "Menunggu Konfirmasi Capster",
    statusCompleted: "Lunas & Terkonfirmasi",
    statusDisputed: "Dalam Sanggahan",
    confirmReceivedBtn: "Konfirmasi Dana Diterima",
    disputeBtn: "Dana Belum Masuk / Sanggah",
    disputeModalTitle: "Sanggah Pembayaran Belum Masuk",
    disputeModalHelper:
      "Jelaskan kendala pembayaran (minimal 10 karakter). Laporan akan diteruskan ke HR/Admin Raapid Barbershop untuk ditindaklanjuti.",
    disputeSubmitBtn: "Kirim Sanggahan ke Admin",
    autoConfirmHint:
      "Pembayaran akan otomatis berstatus lunas setelah 48 jam jika tidak disanggah.",
    notifMarkedTitle: "Pembayaran Dikirim Pengelola",
    notifMarkedMsg: (shopName: string, shiftTitle: string, amountFormatted: string, methodLabel: string) =>
      `${shopName} menandai pembayaran ${amountFormatted} untuk shift ${shiftTitle} via ${methodLabel}. Mohon cek dan konfirmasi dana diterima.`,
    notifConfirmedTitle: "Dana Dikonfirmasi Diterima Capster",
    notifConfirmedMsg: (actorName: string, shiftTitle: string, amountFormatted: string) =>
      `${actorName} telah mengonfirmasi penerimaan dana ${amountFormatted} untuk shift ${shiftTitle}.`,
    notifDisputedTitle: "Sanggahan Pembayaran Capster",
    notifDisputedMsg: (actorName: string, shiftTitle: string, amountFormatted: string, reason: string) =>
      `${actorName} menyanggah pembayaran ${amountFormatted} untuk shift ${shiftTitle}: ${reason}`,
    openSlipAndSubmitBtn: "Buka Slip & Kirim Bukti",
    statusProofRejected: "Bukti Ditolak — Upload Ulang",
    adminRejectionReasonLabel: "Alasan Penolakan Admin",
    invoicePanelTitle: "Kirimkan Bukti Transfer / Pembayaran",
    invoicePanelSubtitle:
      "Unggah bukti transfer atau catat penyerahan tunai langsung dari halaman invoice. Admin dan capster akan menerima pembaruan secara real-time.",
    invoiceSubmitBtn: "Kirim Bukti Pembayaran",
    invoiceAwaitingTitle: "Menunggu Verifikasi Pembayaran",
    invoiceAwaitingSubtitle:
      "Bukti pembayaran telah dikirim dan sedang menunggu verifikasi Admin atau konfirmasi penerimaan dari Capster.",
    invoiceCompletedTitle: "Pembayaran Lunas & Terverifikasi",
    invoiceCompletedSubtitle: "Transaksi pembayaran untuk shift ini telah disahkan lunas.",
    adminVerifyBtn: "Konfirmasi & Sahkan Lunas",
    adminVerifyingBtn: "Mengesahkan...",
    adminRejectBtn: "Tolak Bukti / Minta Upload Ulang",
    adminRejectReasonLabel: "Alasan Penolakan Bukti Pembayaran (Wajib)",
    adminRejectReasonPlaceholder:
      "Contoh: Nominal transfer tidak sesuai tagihan atau foto bukti transfer buram.",
    adminRejectSubmitBtn: "Kirim Penolakan & Minta Upload Ulang",
    adminRejectingBtn: "Menolak Bukti...",
    capsterConfirmBtn: "Konfirmasi Dana Diterima",
    capsterDisputeBtn: "Sanggah / Belum Masuk",
    notifAdminMarkedTitle: "Bukti Pembayaran Baru Masuk",
    notifAdminMarkedMsg: (shopName: string, shiftTitle: string, amountFormatted: string, methodLabel: string) =>
      `${shopName} mengirim bukti pembayaran ${amountFormatted} untuk shift ${shiftTitle} via ${methodLabel}. Mohon verifikasi bukti pembayaran.`,
    notifAdminVerifiedTitle: "Pembayaran Disahkan Lunas oleh Admin",
    notifAdminVerifiedMsg: (shiftTitle: string, amountFormatted: string) =>
      `Pembayaran ${amountFormatted} untuk shift ${shiftTitle} telah diverifikasi dan disahkan lunas oleh Admin.`,
    notifProofRejectedOwnerTitle: "Bukti Pembayaran Ditolak Admin",
    notifProofRejectedOwnerMsg: (shiftTitle: string, reason: string) =>
      `Bukti pembayaran untuk shift ${shiftTitle} ditolak Admin: ${reason}. Silakan unggah ulang bukti yang benar.`,
    notifProofRejectedCapsterTitle: "Bukti Pembayaran Dikembalikan Admin",
    notifProofRejectedCapsterMsg: (shiftTitle: string, reason: string) =>
      `Bukti pembayaran untuk shift ${shiftTitle} dikembalikan Admin ke pengelola: ${reason}.`,
  },
  directSlip: {
    title: "SLIP PEMBAYARAN MITRA — RAAPID BARBERSHOP",
    slipNumberLabel: "Nomor Slip",
    statusAwaiting: "MENUNGGU KONFIRMASI CAPSTER",
    statusConfirmedCapster: "Dikonfirmasi Diterima Capster",
    statusVerifiedAdmin: "Diverifikasi Lunas oleh Admin",
    statusAutoConfirmed: "Otomatis Lunas (48 Jam)",
    statusDisputed: "Dalam Sanggahan",
    statusRejectedProof: "Bukti Ditolak — Upload Ulang",
    proofLinkLabel: "Lihat Bukti Transfer",
    zeroFeeLabel: "Potongan Platform (0%)",
  },
  adminPayments: {
    pageTitle: "Verifikasi Bukti Pembayaran",
    pageSubtitle:
      "Pantau dan verifikasi bukti transfer pembayaran shift yang dikirim pengelola cabang secara real-time.",
    emptyAwaiting: "Tidak ada bukti pembayaran yang menunggu verifikasi saat ini.",
    emptyAll: "Belum ada data pembayaran payroll.",
    openInvoiceBtn: "Buka Invoice",
    dashboardCardTitle: "Verifikasi Pembayaran",
    dashboardCardDesc: "Bukti bayar menunggu verifikasi",
  },
  security: {
    sectionTitle: "Keamanan Akun & Perangkat",
    sectionHint:
      "Jika Anda pernah masuk dari perangkat lain atau merasa akun digunakan tanpa izin, cabut seluruh sesi aktif di semua perangkat.",
    revokeAllBtn: "Keluar dari Semua Perangkat",
    revokingBtn: "Mencabut Semua Sesi...",
    confirmRevokeAll:
      "Semua perangkat yang terhubung dengan akun ini (termasuk perangkat ini) akan langsung keluar. Lanjutkan?",
  },
  landing: {
    metaTitle: "Portal Rekrutmen & Shift Capster — Raapid Barbershop",
    metaDescription:
      "Punya keahlian potong rambut dan grooming? Daftarkan profilmu secara gratis dan ambil jadwal shift harian, pengganti, maupun penempatan reguler di Raapid Barbershop tanpa potongan.",
    heroBadge: "PORTAL REKRUTMEN & SHIFT CAPSTER — RAAPID BARBERSHOP",
    heroTitle:
      "Terbuka untuk Semua Capster: Ambil Jadwal Shift & Bangun Karier di Raapid Barbershop.",
    heroSubtitle:
      "Punya keahlian potong rambut dan grooming? Daftarkan profilmu secara gratis, pilih jadwal shift harian, pengganti, maupun penempatan reguler di gerai Raapid Barbershop dengan rincian upah jelas tanpa potongan.",
    heroPrimaryCta: "Daftar Jadi Capster Sekarang",
    heroSecondaryCta: "Masuk ke Portal Shift",
    trustSterile: "Terbuka untuk Freelance & Full-Time",
    trustVerifiedBarbers: "100% Upah Masuk ke Capster (0% Potongan)",
    heroImageAlt: "Capster bertugas di gerai Raapid Barbershop",
    heroCardTitle: "Rekrutmen Capster Dibuka",
    heroCardSubtitle: "Shift Harian, Pengganti & Penempatan Reguler",
    heroCardBadge: "0% Potongan",

    servicesTitle: "Keuntungan Bergabung sebagai Capster Raapid",
    servicesSubtitle:
      "Sistem kerja transparan yang dirancang untuk mendukung penghasilan dan fleksibilitas waktu seluruh capster mitra maupun reguler.",
    services: [
      {
        icon: "calendar_month",
        title: "Jadwal Shift Fleksibel",
        duration: "Harian & Pengganti",
        description:
          "Pilih sendiri tanggal dan jam shift yang sesuai dengan waktu luangmu, baik shift harian maupun pengganti mendesak.",
      },
      {
        icon: "payments",
        title: "Upah Transparan & 0% Potongan",
        duration: "100% untuk Capster",
        description:
          "Nominal bayaran tiap shift ditampilkan jelas di awal sebelum melamar, lengkap dengan bukti transfer & slip pembayaran resmi.",
      },
      {
        icon: "smartphone",
        title: "Absensi & Rekap Digital",
        duration: "Real-Time di HP",
        description:
          "Check-in/check-out shift langsung dari HP dan pantau seluruh riwayat pendapatanmu secara real-time di dompet aplikasi.",
      },
      {
        icon: "trending_up",
        title: "Peluang Penempatan Tetap",
        duration: "Karier Berkelanjutan",
        description:
          "Capster dengan performa dan kedisiplinan tinggi berkesempatan diprioritaskan untuk jadwal rutin di gerai Raapid Barbershop.",
      },
    ],

    standardsTitle: "Cara Mulai Mengambil Shift (4 Langkah)",
    standardsSubtitle:
      "Empat langkah sederhana dari pendaftaran akun hingga menyelesaikan shift dan menerima pembayaran langsung di portal.",
    standards: [
      {
        icon: "person_add",
        accent: "orange",
        title: "1. Buat Akun Capster",
        description:
          "Daftar gratis dan lengkapi keahlian cukur, pengalaman, serta area domisili.",
      },
      {
        icon: "badge",
        accent: "green",
        title: "2. Verifikasi Profil & KTP",
        description:
          "Unggah identitas untuk keamanan kerja sama di gerai.",
      },
      {
        icon: "event_available",
        accent: "neutral",
        title: "3. Pilih & Lamar Shift",
        description:
          "Telusuri jadwal shift yang dibuka Raapid Barbershop dan ajukan lamaran sekali klik.",
      },
      {
        icon: "account_balance_wallet",
        accent: "green",
        title: "4. Jalankan Shift & Terima Upah",
        description:
          "Hadir tepat waktu di gerai, selesaikan shift, dan konfirmasi pembayaran langsung di portal.",
      },
    ],

    locationsTitle: "Lokasi Gerai Penempatan Raapid Barbershop",
    locationsSubtitle:
      "Informasi titik lokasi gerai penempatan shift bagi capster, meliputi alamat lengkap, jam operasional shift, dan jumlah kursi kerja.",
    hoursLabel: "Jam Operasional Shift",
    defaultHours: "Setiap Hari • 10.00 – 21.00 WIB",
    walkInBadge: "Penempatan Shift",
    chairsCountLabel: (count: number) => `${count} Kursi Kerja`,
    defaultBranchName: "Gerai Penempatan Raapid Barbershop",
    defaultBranchCity: "Indonesia",
    defaultBranchAddress:
      "Titik penempatan shift bagi capster harian, pengganti, maupun reguler sesuai jadwal yang dibuka di portal Raapid Barbershop.",

    careerBadge: "Portal Rekrutmen Capster",
    careerTitle: "Siap Mengisi Shift Berikutnya di Raapid Barbershop?",
    careerSubtitle:
      "Daftar gratis sekarang, lengkapi profil dan keahlian cukurmu, lalu mulai pilih jadwal shift yang paling sesuai dengan waktumu.",
    careerRegisterBtn: "Daftar Jadi Capster",
    careerPortalBtn: "Masuk ke Portal Shift",

    footerDescription:
      "Portal rekrutmen dan penjadwalan shift resmi untuk seluruh capster freelance maupun reguler yang ingin bergabung dan berkarier bersama Raapid Barbershop.",
    footerMenuHeading: "Navigasi",
    footerInternalHeading: "Portal Capster",
    footerCopyright: "© 2026 Raapid Barbershop. Seluruh hak cipta dilindungi.",
    footerTimezone: "Operasional WIB (Asia/Jakarta)",
  },
  ownerBranch: {
    adminActingBadge: "MODE ADMIN",
    branchSelectorLabel: "Cabang Aktif",
    emptyTitle: "Belum Ada Cabang Raapid Barbershop Terdaftar",
    emptySubtitle:
      "Buat profil cabang utama langsung di menu Cabang atau tambahkan akun Pengelola Cabang melalui Panel Admin.",
    setupBranchBtn: "Isi Profil Cabang Sekarang",
    addManagerBtn: "Tambah Pengelola di Admin",
  },
  adminBranchOwner: {
    addBtn: "Tambah Pengelola Cabang",
    modalTitle: "Buat Akun Pengelola / Cabang Raapid",
    modalSubtitle:
      "Akun ini langsung ber-role OWNER dan memiliki akses penuh ke Dashboard Barbershop untuk cabang terkait.",
    managerNameLabel: "Nama Penanggung Jawab",
    managerNamePlaceholder: "Contoh: Budi Santoso",
    shopNameLabel: "Nama Cabang Raapid",
    shopNamePlaceholder: "Contoh: Raapid Barbershop Kemang",
    emailLabel: "Email Login",
    emailPlaceholder: "kemang@raapidbarbershop.id",
    passwordLabel: "Kata Sandi Awal",
    passwordPlaceholder: "Minimal 8 karakter",
    whatsappLabel: "Nomor WhatsApp Cabang",
    whatsappPlaceholder: "081234567890",
    cityLabel: "Kota / Wilayah",
    cityPlaceholder: "Jakarta Selatan",
    addressLabel: "Alamat Lengkap Cabang",
    addressPlaceholder: "Jl. Kemang Raya No. 12, Jakarta Selatan",
    chairCountLabel: "Jumlah Kursi Layanan",
    submitBtn: "Buat Akun & Cabang",
    submittingBtn: "Menyimpan...",
    cancelBtn: "Batal",
    successMsg: "Akun pengelola dan cabang Raapid Barbershop berhasil dibuat.",
  },
  deleteAccount: {
    sectionTitle: "Hapus Akun Capster",
    sectionHint:
      "Menghapus akun bersifat permanen. Seluruh sesi aktif, profil capster, dan data media akan dihapus atau dinonaktifkan secara permanen.",
    emailLabel: "Konfirmasi Email Akun",
    emailHint: "Ketik alamat email akun Anda untuk mengonfirmasi penghapusan akun.",
    emailPlaceholder: "nama@email.com",
    deleteBtn: "Hapus Akun Permanen",
    deletingBtn: "Menghapus Akun...",
    emailMismatchError: "Email konfirmasi tidak sesuai dengan email akun Anda.",
    activeBookingError:
      "Akun tidak dapat dihapus karena masih ada jadwal shift aktif yang belum selesai.",
    pendingPayoutError:
      "Akun tidak dapat dihapus karena masih ada honor shift yang menunggu konfirmasi.",
  },
  realtime: {
    connected: "Sinkron",
    reconnecting: "Menyambungkan...",
    offline: "Terputus",
    statusAriaLabel: "Status sinkronisasi real-time",
  },
} as const;

