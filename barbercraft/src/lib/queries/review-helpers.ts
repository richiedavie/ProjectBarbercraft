/**
 * Helper untuk query ulasan yang hanya menampilkan ulasan publik yang tidak disembunyikan admin.
 * Digunakan secara konsisten di seluruh aplikasi untuk perhitungan rating dan daftar ulasan.
 */
export const visibleReviewWhere = {
  hiddenAt: null,
} as const;

