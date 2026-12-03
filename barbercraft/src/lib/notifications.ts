import type { NotificationType } from "@prisma/client";
import type { NotificationData } from "@/lib/validations/notification";
import { formatRupiah } from "@/lib/format";
import { copy } from "@/lib/copy";

/**
 * Format relative time dalam Bahasa Indonesia zona waktu Asia/Jakarta.
 */
export function formatRelativeTimeId(dateInput: Date | string): string {
  const date = typeof dateInput === "string" ? new Date(dateInput) : dateInput;
  const now = new Date();
  const diffInSeconds = Math.floor((now.getTime() - date.getTime()) / 1000);

  if (diffInSeconds < 60) {
    return "Baru saja";
  }
  const diffInMinutes = Math.floor(diffInSeconds / 60);
  if (diffInMinutes < 60) {
    return `${diffInMinutes} menit lalu`;
  }
  const diffInHours = Math.floor(diffInMinutes / 60);
  if (diffInHours < 24) {
    return `${diffInHours} jam lalu`;
  }
  const diffInDays = Math.floor(diffInHours / 24);
  if (diffInDays < 30) {
    return `${diffInDays} hari lalu`;
  }
  const diffInMonths = Math.floor(diffInDays / 30);
  if (diffInMonths < 12) {
    return `${diffInMonths} bulan lalu`;
  }
  const diffInYears = Math.floor(diffInDays / 365);
  return `${diffInYears} tahun lalu`;
}

/**
 * Menghasilkan judul, pesan, dan tautan dari NotificationType + payload data.
 */
export function renderNotificationContent(
  type: NotificationType,
  data: NotificationData,
  userRole?: "OWNER" | "CAPSTER" | "ADMIN"
): { title: string; message: string; link: string } {
  switch (type) {
    case "APPLICANT_NEW":
      return {
        title: "Pelamar Baru",
        message: `${data.actorName || "Capster"} melamar ke shift ${data.shiftTitle}.`,
        link: "/owner/pelamar",
      };
    case "APPLICANT_ACCEPTED":
      return {
        title: "Lamaran Diterima",
        message: `Lamaran Anda untuk shift ${data.shiftTitle} telah diterima.`,
        link: "/capster/lamaran",
      };
    case "APPLICANT_REJECTED":
      return {
        title: "Lamaran Ditolak",
        message: `Lamaran Anda untuk shift ${data.shiftTitle} belum berhasil.`,
        link: "/capster/lamaran",
      };
    case "BOOKING_CANCELLED":
      if (userRole === "OWNER") {
        return {
          title: "Pembatalan Lamaran",
          message: data.amount
            ? copy.urgent.notifCancelEscrowSavedMsg(
                data.actorName || "Capster",
                data.shiftTitle ?? "",
                formatRupiah(data.amount)
              )
            : `${data.actorName || "Capster"} membatalkan lamaran pada shift ${data.shiftTitle}.`,
          link: data.amount ? "/owner/shift" : "/owner/pelamar",
        };
      }
      return {
        title: "Booking Dibatalkan",
        message: `Booking Anda untuk shift ${data.shiftTitle} telah dibatalkan oleh pemilik toko.`,
        link: "/capster/lamaran",
      };
    case "SHIFT_CANCELLED":
      return {
        title: "Shift Dibatalkan",
        message: `Shift ${data.shiftTitle} telah dibatalkan oleh pemilik barbershop.`,
        link: "/capster/lamaran",
      };
    case "SHIFT_BOOKED":
      return {
        title: "Kuota Shift Terpenuhi",
        message: `Shift ${data.shiftTitle} kini telah penuh terisi.`,
        link: "/owner/shift",
      };
    case "SHIFT_COMPLETED":
      if (userRole === "OWNER") {
        return {
          title: "Shift Selesai",
          message: `Shift ${data.shiftTitle} telah selesai. Silakan beri ulasan capster.`,
          link: "/owner/shift",
        };
      }
      return {
        title: "Shift Selesai",
        message: data.amount
          ? `Shift ${data.shiftTitle} selesai. Pendapatan ${formatRupiah(data.amount)} menunggu pembayaran dari owner.`
          : `Shift ${data.shiftTitle} telah selesai dikonfirmasi. Jangan lupa berikan ulasan.`,
        link: "/capster/dompet",
      };
    case "EARNING_PAID":
      return {
        title: "Pembayaran Dikonfirmasi",
        message: data.amount
          ? `Owner telah menandai pembayaran sebesar ${formatRupiah(data.amount)} untuk shift ${data.shiftTitle} sudah dibayar.`
          : `Owner telah menandai pembayaran untuk shift ${data.shiftTitle} sudah dibayar.`,
        link: "/capster/dompet",
      };
    case "SHIFT_EXPIRED":
      if (userRole === "OWNER") {
        return {
          title: "Shift Kedaluwarsa",
          message: `Shift ${data.shiftTitle} kedaluwarsa karena tidak ada pelamar yang diterima.`,
          link: "/owner/shift",
        };
      }
      return {
        title: "Shift Kedaluwarsa",
        message: `Shift ${data.shiftTitle} yang Anda lamar telah kedaluwarsa.`,
        link: "/capster/lamaran",
      };
    case "NO_SHOW":
      return {
        title: "Ketidakhadiran Dicatat",
        message: `Anda ditandai tidak hadir pada shift ${data.shiftTitle}.`,
        link: "/capster/lamaran",
      };
    case "REVIEW_RECEIVED":
      return {
        title: "Ulasan Baru Masuk",
        message: `Anda menerima ulasan ${data.rating ? `${data.rating} bintang` : ""} untuk shift ${data.shiftTitle}.`,
        link: userRole === "OWNER" ? "/owner/barbershop" : "/capster/profil",
      };
    case "REPORT_RESOLVED":
      return {
        title: "Laporan Diselesaikan",
        message: data.resolutionNote
          ? `Laporan Anda untuk shift ${data.shiftTitle} telah diselesaikan oleh admin: ${data.resolutionNote}`
          : `Laporan Anda untuk shift ${data.shiftTitle} telah selesai ditindaklanjuti oleh admin.`,
        link: userRole === "OWNER" ? "/owner/shift" : "/capster/lamaran",
      };
    case "NO_SHOW_REVERSED":
      return {
        title: "Status Ketidakhadiran Dibatalkan",
        message: `Sanggahan ketidakhadiran Anda untuk shift ${data.shiftTitle} diterima admin. Status telah diubah menjadi Selesai.`,
        link: "/capster/dompet",
      };
    case "REVIEW_HIDDEN":
      return {
        title: "Ulasan Dimoderasi",
        message: `Ulasan pada shift ${data.shiftTitle ?? ""} telah disembunyikan oleh admin karena tidak sesuai pedoman.`,
        link: userRole === "OWNER" ? "/owner/barbershop" : "/capster/profil",
      };
    case "MEDIA_REMOVED":
      return {
        title: "Media Dihapus Admin",
        message: data.reason
          ? `Media${data.mediaLabel ? ` (${data.mediaLabel})` : ""} Anda dihapus oleh admin: ${data.reason}`
          : `Media${data.mediaLabel ? ` (${data.mediaLabel})` : ""} Anda telah dihapus oleh admin karena melanggar pedoman.`,
        link: userRole === "OWNER" ? "/owner/barbershop" : "/capster/profil",
      };
    case "SHIFT_INVITATION":
      return {
        title: "Tawaran Shift Masuk",
        message: `${data.actorName || "Owner barbershop"} menawari Anda shift ${data.shiftTitle ?? ""}.`,
        link: "/capster/lamaran",
      };
    case "SHIFT_INVITATION_ACCEPTED":
      return {
        title: "Tawaran Shift Diterima",
        message: `${data.actorName || "Capster"} menerima tawaran shift ${data.shiftTitle ?? ""}.`,
        link: "/owner/shift",
      };
    case "SHIFT_INVITATION_REJECTED":
      return {
        title: "Tawaran Shift Ditolak",
        message: `${data.actorName || "Capster"} menolak tawaran shift ${data.shiftTitle ?? ""}.`,
        link: "/owner/shift",
      };
    case "SHIFT_INVITATION_CANCELLED":
      return {
        title: "Tawaran Shift Dibatalkan",
        message: `Tawaran shift ${data.shiftTitle ?? ""} telah dibatalkan.`,
        link: "/capster/lamaran",
      };
    case "SHIFT_REMINDER_24H":
      return {
        title: copy.reminders.reminder24hTitle,
        message: copy.reminders.reminder24hMsg(
          data.shiftTitle ?? "",
          data.shopName ?? "Barbershop",
          data.startTimeWib ?? "-"
        ),
        link: "/capster/lamaran",
      };
    case "SHIFT_REMINDER_3H":
      return {
        title: copy.reminders.reminder3hTitle,
        message: copy.reminders.reminder3hCapsterMsg(
          data.shiftTitle ?? "",
          data.shopName ?? "Barbershop",
          data.startTimeWib ?? "-"
        ),
        link: "/capster/lamaran",
      };
    case "OWNER_SHIFT_REMINDER_3H":
      return {
        title: copy.reminders.reminder3hTitle,
        message: copy.reminders.reminder3hOwnerMsg(
          data.shiftTitle ?? "",
          data.actorName ?? "Capster",
          data.startTimeWib ?? "-"
        ),
        link: "/owner/shift",
      };
    case "REVIEW_REMINDER":
      return {
        title: copy.reminders.reviewTitle,
        message: copy.reminders.reviewMsg(data.shiftTitle ?? ""),
        link: userRole === "OWNER" ? "/owner/shift" : "/capster/lamaran",
      };
    case "SHIFT_CHECKED_IN": {
      const methodLabel =
        data.checkInMethod === "GEO"
          ? copy.checkIn.methodGeo
          : data.checkInMethod === "PIN"
          ? copy.checkIn.methodPin
          : copy.checkIn.methodAdminOverride;
      return {
        title: copy.checkIn.notifCheckedInTitle,
        message: copy.checkIn.notifCheckedInMsg(
          data.actorName ?? "Capster",
          data.shiftTitle ?? "",
          data.checkedInTimeWib ?? "-",
          methodLabel
        ),
        link: "/owner/shift",
      };
    }
    case "SHIFT_CHECKIN_MISSING":
      return {
        title: copy.checkIn.notifMissingTitle,
        message: copy.checkIn.notifMissingMsg(
          data.actorName ?? "Capster",
          data.shiftTitle ?? ""
        ),
        link: "/owner/shift",
      };
    case "PAYMENT_REQUIRED":
      return {
        title: copy.escrow.notifPaymentRequiredTitle,
        message: copy.escrow.notifPaymentRequiredMsg(
          data.shiftTitle ?? "",
          data.actorName ?? "Capster"
        ),
        link: "/owner/pembayaran",
      };
    case "PAYMENT_CONFIRMED":
      return {
        title: copy.escrow.notifPaymentConfirmedTitle,
        message: copy.escrow.notifPaymentConfirmedMsg(
          data.shiftTitle ?? "",
          data.amount ? formatRupiah(data.amount) : ""
        ),
        link: userRole === "OWNER" ? "/owner/shift" : "/capster/lamaran",
      };
    case "PAYMENT_EXPIRED":
      return {
        title: copy.escrow.notifPaymentExpiredTitle,
        message: copy.escrow.notifPaymentExpiredMsg(data.shiftTitle ?? ""),
        link: "/owner/shift",
      };
    case "PAYOUT_SUCCEEDED":
      return {
        title: copy.escrow.notifPayoutSucceededTitle,
        message: copy.escrow.notifPayoutSucceededMsg(
          data.shiftTitle ?? "",
          data.amount ? formatRupiah(data.amount) : ""
        ),
        link: "/capster/dompet",
      };
    case "PAYOUT_FAILED":
      if (userRole === "OWNER") {
        return {
          title: copy.payroll.notifProofRejectedOwnerTitle,
          message: copy.payroll.notifProofRejectedOwnerMsg(
            data.shiftTitle ?? "",
            data.reason ?? "Bukti pembayaran perlu diunggah ulang"
          ),
          link: data.bookingId ? `/invoice/${data.bookingId}` : "/owner/pembayaran",
        };
      }
      if (userRole === "CAPSTER" && data.transactionId) {
        return {
          title: copy.payroll.notifProofRejectedCapsterTitle,
          message: copy.payroll.notifProofRejectedCapsterMsg(
            data.shiftTitle ?? "",
            data.reason ?? "Bukti pembayaran dikembalikan Admin"
          ),
          link: data.bookingId ? `/invoice/${data.bookingId}` : "/capster/dompet",
        };
      }
      return {
        title: copy.escrow.notifPayoutFailedTitle,
        message: copy.escrow.notifPayoutFailedMsg(
          data.shiftTitle ?? "",
          data.reason ?? "Kendala gateway pembayaran"
        ),
        link: "/capster/dompet",
      };
    case "PAYOUT_HELD":
      return {
        title: copy.escrow.notifPayoutHeldTitle,
        message: copy.escrow.notifPayoutHeldMsg(data.shiftTitle ?? ""),
        link: "/capster/dompet",
      };
    case "FAVORITE_SHOP_NEW_SHIFT":
      return {
        title: copy.favorites.notifNewShiftTitle,
        message: copy.favorites.notifNewShiftMsg(
          data.shopName ?? "Barbershop langganan Anda",
          data.shiftTitle ?? "",
          data.shiftCount ?? 1,
          data.startDateWib
        ),
        link: "/capster",
      };
    case "URGENT_SHIFT_BROADCAST":
      return {
        title: copy.urgent.notifUrgentTitle,
        message: copy.urgent.notifUrgentMsg(
          data.shopName ?? "Barbershop",
          data.shiftTitle ?? "",
          data.startTimeWib
        ),
        link: "/capster",
      };
    case "ESCROW_ROLLOVER_APPLIED":
      if (userRole === "OWNER") {
        return {
          title: copy.urgent.notifRolloverOwnerTitle,
          message: copy.urgent.notifRolloverOwnerMsg(
            data.actorName ?? "Capster pengganti",
            data.shiftTitle ?? "",
            data.amount ? formatRupiah(data.amount) : ""
          ),
          link: "/owner/shift",
        };
      }
      return {
        title: copy.urgent.notifRolloverCapsterTitle,
        message: copy.urgent.notifRolloverCapsterMsg(data.shiftTitle ?? ""),
        link: "/capster/lamaran",
      };
    case "KYC_VERIFIED":
      return {
        title: copy.kyc.notifVerifiedTitle,
        message: copy.kyc.notifVerifiedMsg,
        link: "/capster/profil",
      };
    case "KYC_REJECTED":
      return {
        title: copy.kyc.notifRejectedTitle,
        message: copy.kyc.notifRejectedMsg(data.reason ?? "Dokumen belum sesuai ketentuan"),
        link: "/capster/profil",
      };
    case "NEW_BOOKING_MESSAGE":
      return {
        title: copy.chat.notifNewMessageTitle,
        message: copy.chat.notifNewMessageMsg(
          data.actorName ?? "Pengguna",
          data.shiftTitle ?? ""
        ),
        link: userRole === "OWNER" ? "/owner/pelamar" : "/capster/lamaran",
      };
    case "COUNTER_OFFER_SUBMITTED":
      return {
        title: copy.negotiation.notifSubmittedTitle,
        message: copy.negotiation.notifSubmittedMsg(
          data.actorName ?? "Capster",
          data.shiftTitle ?? "",
          data.amount ? formatRupiah(data.amount) : ""
        ),
        link: "/owner/pelamar",
      };
    case "COUNTER_OFFER_DECIDED":
      if (data.decision === "ACCEPTED") {
        return {
          title: copy.negotiation.notifDecidedAcceptedTitle,
          message: copy.negotiation.notifDecidedAcceptedMsg(
            data.shiftTitle ?? "",
            data.amount ? formatRupiah(data.amount) : ""
          ),
          link: "/capster/lamaran",
        };
      }
      return {
        title: copy.negotiation.notifDecidedRejectedTitle,
        message: copy.negotiation.notifDecidedRejectedMsg(data.shiftTitle ?? ""),
        link: "/capster/lamaran",
      };
    case "TIP_RECEIVED":
      return {
        title: copy.tips.notifTipTitle,
        message: copy.tips.notifTipMsg(
          data.amount ? formatRupiah(data.amount) : "",
          data.shiftTitle ?? ""
        ),
        link: "/capster/dompet",
      };
    case "PAYOUT_MARKED_PAID":
      if (userRole === "ADMIN") {
        return {
          title: copy.payroll.notifAdminMarkedTitle,
          message: copy.payroll.notifAdminMarkedMsg(
            data.shopName ?? copy.brand,
            data.shiftTitle ?? "",
            data.amount ? formatRupiah(data.amount) : "",
            data.payoutMethod === "CASH" ? copy.payroll.methodCash : copy.payroll.methodTransfer
          ),
          link: data.bookingId ? `/invoice/${data.bookingId}` : "/admin/pembayaran",
        };
      }
      return {
        title: copy.payroll.notifMarkedTitle,
        message: copy.payroll.notifMarkedMsg(
          data.shopName ?? copy.brand,
          data.shiftTitle ?? "",
          data.amount ? formatRupiah(data.amount) : "",
          data.payoutMethod === "CASH" ? copy.payroll.methodCash : copy.payroll.methodTransfer
        ),
        link: data.bookingId ? `/invoice/${data.bookingId}` : "/capster/dompet",
      };
    case "PAYOUT_CONFIRMED_BY_CAPSTER":
      if (data.actorName === "Admin") {
        return {
          title: copy.payroll.notifAdminVerifiedTitle,
          message: copy.payroll.notifAdminVerifiedMsg(
            data.shiftTitle ?? "",
            data.amount ? formatRupiah(data.amount) : ""
          ),
          link: data.bookingId ? `/invoice/${data.bookingId}` : "/owner/pembayaran",
        };
      }
      return {
        title: copy.payroll.notifConfirmedTitle,
        message: copy.payroll.notifConfirmedMsg(
          data.actorName ?? "Capster",
          data.shiftTitle ?? "",
          data.amount ? formatRupiah(data.amount) : ""
        ),
        link: data.bookingId ? `/invoice/${data.bookingId}` : "/owner/pembayaran",
      };
    case "PAYOUT_DISPUTED":
      return {
        title: copy.payroll.notifDisputedTitle,
        message: copy.payroll.notifDisputedMsg(
          data.actorName ?? "Capster",
          data.shiftTitle ?? "",
          data.amount ? formatRupiah(data.amount) : "",
          data.reason ?? "Dana belum diterima"
        ),
        link: userRole === "OWNER" ? "/owner/pembayaran" : "/admin/laporan",
      };
    default:
      return {
        title: "Pemberitahuan",
        message: `Pembaruan pada shift ${data.shiftTitle ?? ""}.`,
        link: "/",
      };
  }
}
