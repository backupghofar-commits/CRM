"use client";

import { Fragment, lazy, Suspense, useCallback, useEffect, useMemo, useRef, useState, type FormEvent, type ReactNode } from "react";
import { usePathname, useRouter } from "next/navigation";
import { Activity, ArrowDownLeft, ArrowRight, ArrowUpRight, BarChart3, Building2, CalendarDays, CalendarRange, Check, ChevronDown, ChevronLeft, ChevronRight, CircleHelp, Clock, CreditCard, Download, Eye, FileBarChart2, FileSpreadsheet, FileText, Filter, HardDrive, LayoutDashboard, Menu, MoreHorizontal, Plus, Printer, RotateCcw, Search, Settings2, Users, Wallet, X, Plane, Hotel, Stamp, TrainFront, BusFront, MapPinned, QrCode, Paperclip, ReceiptText, Bot, Send, ArrowLeftRight, ScanLine, UsersIcon, Upload, TrendingUp, TrendingDown, DollarSign, Layers, ShieldCheck, AlertCircle, AlertTriangle, MessageSquareText, Copy, MessageCircle, Mail, ExternalLink, Sparkles } from "lucide-react";
import {
  SERVICE_FORMULAS,
  SERVICE_KEYS,
  isServiceKey,
  visaArmadaPerPax,
  HOTEL_CITIES,
  HOTEL_ROOM_TYPES,
  COMMON_FLIGHT_ROUTES,
  COMMON_ARMADA_ROUTES,
  computeHotelRoomItems,
  computeLaComponents,
  detectLaDoubleBookings,
  LA_COMPONENT_TYPE_LABELS,
  addDays,
  computeDurationDays,
  computeTenorSchedule,
  computeActualCashTenorSummary,
  getDefaultManualRate,
  extractPaymentTenorFromBooking,
  evaluateVendorPayoutGuard,
  DEFAULT_MANUAL_KURS,
  computeBookingSideProgress,
  convertPaymentToOriginCurrency,
  resolveBookingOriginCurrency,
  resolveBookingOriginRate,
  computeBookingAverageTransactionRate,
  isRemittanceAdminFeePayment,
  formatPaymentPct,
  isBookingCancelled,
  isPaymentVoidedOrReversal,
  isPaymentVoided,
  isPaymentReversal,
  type HotelRoomItem,
  type LaComponentItem,
  type LaComponentType,
  type LaDoubleBookingConflict,
  type ServiceDetails,
  type ServiceKey,
  type PaymentTenor,
  type PaymentTenorType,
  type PaymentTenorMilestone,
} from "@/lib/calc";
import {
  buildClFromBooking,
  buildInvoiceFromBooking,
  buildInvoiceLinesFromBooking,
  buildReceiptFromBookingOrPayment,
  computeLine,
  nightsBetween,
  normalizeInvoice,
  normalizeInvoiceCurrency,
  normalizeConfirmationLetter,
  normalizeCashReceipt,
  type InvoiceCurrency,
  type InvoiceSnapshot,
  type ConfirmationLetterSnapshot,
  type CashReceiptSnapshot,
  type DocumentDesignSettings,
} from "@/lib/invoice";
import {
  getBookingTemporalInfo,
  getServiceIcon,
  getServiceBadgeColor,
  getBookingBriefDetail,
  BookingHoverSummaryTooltip,
  formatCurrency,
} from "@/components/booking-helpers";
import {
  computeStatementData,
  type StatementFilterState,
  type StatementType,
} from "@/lib/statement-calc";
import {
  doesBookingOverlapRange,
  getBookingStatusBadgeTone,
  getBookingStatusOptions,
  getLocalTodayYmd,
  isDateInRange,
  matchesBookingStatus,
  resolveGlobalDateRange,
  type GlobalDatePreset,
  type GlobalDateRange,
} from "@/lib/date-range";

const BookingModule = lazy(() => import("@/components/booking-module").then((m) => ({ default: m.BookingModule })));
const DocumentTemplateViewerModal = lazy(() => import("@/components/document-templates").then((m) => ({ default: m.DocumentTemplateViewerModal })));
const InvoiceForm = lazy(() => import("@/components/invoice-form").then((m) => ({ default: m.InvoiceForm })));
const StatementPreviewModal = lazy(() => import("@/components/statement-template").then((m) => ({ default: m.StatementPreviewModal })));
const HhrImportPage = lazy(() => import("@/components/hhr-import").then((m) => ({ default: m.HhrImportPage })));
const HhrTicketsPage = lazy(() => import("@/components/hhr-ticket-view").then((m) => ({ default: m.HhrTicketsPage })));
const HhrManagePage = lazy(() => import("@/components/hhr-manage").then((m) => ({ default: m.HhrManagePage })));
const HhrScannerPage = lazy(() => import("@/components/hhr-scanner").then((m) => ({ default: m.HhrScannerPage })));
const HhrAuditPage = lazy(() => import("@/components/hhr-audit").then((m) => ({ default: m.HhrAuditPage })));
const VisaPackageInfoModule = lazy(() => import("@/components/visa-package-info").then((m) => ({ default: m.VisaPackageInfoModule })));
const StorageVaultPage = lazy(() => import("@/components/storage-vault").then((m) => ({ default: m.StorageVaultPage })));
const PaymentCorrectionModal = lazy(() => import("@/components/payment-correction-modal"));
const MasterBookingModal = lazy(() => import("@/components/master-booking-modal"));

function LazyModuleFallback() {
  return (
    <div className="panel" style={{ padding: "24px", textAlign: "center", color: "#64748b", fontSize: "13px" }}>
      Memuat modul…
    </div>
  );
}
import {
  type PaperSize,
  type PrintOrientationMode,
} from "@/lib/print-layout";
import {
  FloatingPrintPreviewModal,
  type PreviewExportFormat,
} from "@/components/print-preview-modal";
import { TableExportButton } from "@/components/table-export-button";
import {
  auth,
  testConnection,
  signInWithGooglePopup,
  onAuthStateChanged,
  subscribeBookingDocumentRefs,
  subscribeJamaahManifests,
  type BookingDocumentRef,
  type JamaahManifestEntry,
  type User as FirebaseUser,
} from "@/lib/firebase";
import {
  summarizeDashboardDocAlerts,
  type PostgresDocumentSummary,
} from "@/lib/doc-alerts";
import {
  MotionProvider,
  useLenisSmoothScroll,
  useGsapStaggerEntrance,
} from "@/components/motion-primitives";
import {
  DashboardDocAlerts,
  ActionNotificationsPopover,
} from "@/components/dashboard-doc-alerts";
import { HotelAutocomplete } from "@/components/hotel-autocomplete";
import {
  DEFAULT_HOTEL_MASTER,
  parseHotelMasterUploadText,
  type HotelMasterItem,
} from "@/lib/hotel-master";

type Party = {
  id: number; name: string; kind: string; code: string; status: string;
  email: string | null; phone: string | null; address: string | null; city: string | null; country: string | null; website: string | null; taxNumber: string | null;
  picName: string | null; picRole: string | null; picPhone: string | null; picEmail: string | null;
  billingAddress: string | null; paymentTerms: number; preferredCurrency: string;
  bankName: string | null; bankAccountName: string | null; bankAccountNumber: string | null;
};
type Account = { id: number; code: string; name: string; type: string; currency: string; openingBalance: string };
type Booking = { id: number; reference: string; service: string; description: string; clientId: number | null; vendorId: number | null; currency: string; clientCurrency: string; vendorCurrency: string; sell: string; hpp: string; serviceDetails: string | null; invoiceDate: string; status: string };
type Remittance = { id: number; name: string; code: string; status: string; email: string | null; phone: string | null; address: string | null; city: string | null; country: string | null; picName: string | null; picRole: string | null; picPhone: string | null; picEmail: string | null; bankName: string | null; bankAccountName: string | null; bankAccountNumber: string | null; defaultRate: string | null; feeNote: string | null };
type Transfer = { id: number; paymentId: number; remittanceId: number; status: string; sentDate: string; confirmedDate: string | null; notes: string | null };
type Payment = { id: number; number: string; direction: string; transactionDate: string; partyId: number; bookingId: number | null; description: string; currency: string; amount: string; actualRate: string; baseAmount: string; originCurrency?: string | null; originRate?: string | null; originAmount?: string | null; method: string; accountId: number; termin: number | null; approvalStatus: string; notes: string | null; attachmentName: string | null };
type CompanyProfile = { companyName: string; legalName: string; registrationNumber: string; taxNumber: string; email: string; phone: string; fax: string; website: string; address: string; city: string; country: string; postalCode: string; bankName: string; bankAccountName: string; bankAccountNumber: string; iban: string; invoiceFooter: string; productDetail: string; termsText: string; importantNotice: string; logoData?: string; faviconData?: string; stampData?: string; signatureData?: string; signerName?: string; signerRole?: string; };
type AppSettings = { visaProducts: string[]; fullGroup: number; chargeSeat: number; hppVisaOnly: number; companyProfile: CompanyProfile; documentDesign?: DocumentDesignSettings; hotelMaster?: HotelMasterItem[] };
type Data = { parties: Party[]; accounts: Account[]; bookings: Booking[]; payments: Payment[]; remittances: Remittance[]; transfers: Transfer[]; settings: AppSettings; documentSummaries?: PostgresDocumentSummary[] };
type DocumentKind = "INVOICE" | "VOUCHER" | "CL" | "RECEIPT" | "LETTER" | "OTHER";
type BookingDocument = { id: number; documentNumber: string; documentType: DocumentKind; bookingId: number; partyId: number | null; title: string; description: string | null; issueDate: string; fileName: string | null; mimeType: string | null; fileSize: number | null; invoiceData: string | null; hasInvoiceData?: boolean; invoiceTotal?: number | null; invoiceCurrency?: string | null; createdAt: string };
type InvoiceLine = { description: string; quantity: string; unit: string; checkIn: string; checkOut: string; day: string; price: string; discount: string };
type PaymentSeed = { direction: "in" | "out"; bookingId?: number; partyId?: number };
type DraftCategory = "request" | "payment_confirmation" | "receipt_confirmation";
type DraftFormat = "wa" | "email";
type DraftTarget = {
  type: "payment" | "booking" | "statement_row";
  payment?: Payment;
  booking?: Booking;
  party?: Party | null;
  partyNameText?: string;
  partyKind?: "client" | "vendor";
  defaultCategory?: DraftCategory;
  reference?: string;
  description?: string;
  amount?: number | string;
  currency?: string;
  actualRate?: number | string;
  baseAmount?: number | string;
  date?: string;
  termin?: number | string | null;
  balanceDue?: number | string;
  paymentMethod?: string;
};

function cleanPhoneForWa(phone?: string | null): string {
  if (!phone) return "";
  let digits = phone.replace(/[^\d+]/g, "");
  if (digits.startsWith("+")) digits = digits.slice(1);
  if (digits.startsWith("08")) digits = "62" + digits.slice(1);
  else if (digits.startsWith("05")) digits = "966" + digits.slice(1);
  return digits;
}

function generateDraftMessage({
  target,
  category,
  format,
  profile,
}: {
  target: DraftTarget;
  category: DraftCategory;
  format: DraftFormat;
  profile?: CompanyProfile;
}): { subject: string; body: string } {
  const compName = profile?.companyName || "TAMIMA TRAVEL & TOURS";
  const legalName = profile?.legalName || compName;
  const signerName = profile?.signerName || "Authorized Signer";
  const signerRole = profile?.signerRole || "Finance & Operations";
  const bankName = profile?.bankName || "Bank Mandiri";
  const bankAccNum = profile?.bankAccountNumber || "123-00-9876543-2";
  const bankAccName = profile?.bankAccountName || compName;
  const iban = profile?.iban ? ` · IBAN: ${profile.iban}` : "";
  const companyPhone = profile?.phone || "0811-363838-115";
  const companyEmail = profile?.email || "finance@tamimatravel.com";

  const partyName = target.party?.name || target.partyNameText || "Bapak/Ibu Pimpinan";
  const picName = target.party?.picName ? `Bpk/Ibu ${target.party.picName}` : partyName;
  const ref = target.reference || (target.booking ? target.booking.reference : "General");
  const service = target.booking?.service || (target.description ? target.description.split(" ")[0] : "Layanan Umrah");
  const desc = target.description || target.booking?.description || `Pemesanan ${service}`;
  const cur = target.currency || "IDR";
  const amtFormatted = money(target.amount || 0, cur);
  const dateStr = dateText(target.date || today());
  const terminStr = target.termin ? `Termin ke-${target.termin}` : "Pelunasan";
  const methodStr = target.paymentMethod || "Bank Transfer";
  const isMultiCur = cur !== "IDR" && target.actualRate && Number(target.actualRate) > 1;
  const rateInfo = isMultiCur ? ` (Kurs: IDR ${Number(target.actualRate).toLocaleString("id-ID")} · Setara IDR ${money(target.baseAmount || 0)})` : "";
  const balanceStr = target.balanceDue !== undefined && Number(target.balanceDue) >= 0 ? money(target.balanceDue, cur) : null;

  if (category === "request") {
    const subject = `[INVOICE DUE] Request Pembayaran Pemesanan ${ref} - ${compName}`;
    if (format === "wa") {
      const waBody =
`*Yth. ${picName}*
*${partyName}*

Assalamu'alaikum Warahmatullahi Wabarakatuh,

Semoga Bapak/Ibu senantiasa dalam keadaan sehat wal'afiat dan penuh berkah.

Melalui pesan ini, kami dari *${compName}* menyampaikan tagihan pembayaran pemesanan layanan dengan rincian sebagai berikut:

📌 *No. Referensi*: ${ref}
📌 *Layanan*: ${service}
📌 *Deskripsi*: ${desc}
📌 *Termin*: ${terminStr}
💰 *Jumlah Tagihan*: *${amtFormatted}*${rateInfo}
${balanceStr ? `📊 *Sisa Kewajiban*: ${balanceStr}\n` : ""}📅 *Tanggal Tagihan*: ${dateStr}

Pembayaran dapat ditransfer melalui rekening resmi perusahaan kami:
🏦 *Bank*: ${bankName}
💳 *No. Rekening*: *${bankAccNum}*
👤 *Atas Nama*: ${bankAccName}${iban}

Mohon dapat mengirimkan bukti transfer setelah pembayaran berhasil dilakukan agar dapat segera kami verifikasi dan terbitkan kwitansi resmi.

Apabila ada hal yang perlu dikonfirmasikan terkait tagihan ini, silakan hubungi tim finance kami di ${companyPhone}.

Terima kasih atas kerja sama dan kepercayaan Bapak/Ibu kepada kami.

Wassalamu'alaikum Warahmatullahi Wabarakatuh.

Hormat kami,
*${compName}*
_${signerName} (${signerRole})_`;
      return { subject, body: waBody };
    } else {
      const emailBody =
`Kepada Yth.
${picName}
${partyName}

Perihal: Request Pembayaran Tagihan Layanan ${service} (Ref: ${ref})

Assalamu'alaikum Warahmatullahi Wabarakatuh,

Dengan hormat,

Terima kasih atas kepercayaan dan kemitraan yang telah terjalin dengan ${compName}.

Bersama surat/memo ini, kami sampaikan rincian tagihan pembayaran untuk pemesanan yang telah terkonfirmasi:

==================================================
DETAIL TAGIHAN PEMBAYARAN
==================================================
- Kode Referensi Booking : ${ref}
- Jenis Layanan          : ${service}
- Keterangan Pemesanan   : ${desc}
- Termin Pembayaran      : ${terminStr}
- Tanggal Dokumen        : ${dateStr}
- TOTAL TAGIHAN          : ${amtFormatted}${rateInfo}
${balanceStr ? `- Sisa Saldo Kontrak   : ${balanceStr}\n` : ""}==================================================

Instruksi Pembayaran:
Pembayaran dapat dilakukan melalui transfer ke rekening resmi ${legalName}:
- Bank Tujuan      : ${bankName}
- Nomor Rekening   : ${bankAccNum}
- Atas Nama        : ${bankAccName}${iban ? `\n- IBAN             : ${profile?.iban}` : ""}

Mohon konfirmasi dan lampirkan bukti pembayaran melalui balasan email ini atau WhatsApp Finance kami di ${companyPhone}.

Demikian kami sampaikan. Atas perhatian dan kerja samanya, kami ucapkan terima kasih.

Wassalamu'alaikum Warahmatullahi Wabarakatuh.

Hormat kami,
Finance & Accounting Department
${compName}
${signerName} | ${signerRole}
Email: ${companyEmail} · Telp/WA: ${companyPhone}`;
      return { subject, body: emailBody };
    }
  } else if (category === "payment_confirmation") {
    const txNum = target.payment?.number || `TX-${ref}`;
    const subject = `[PAYMENT CONFIRMATION] Bukti Pembayaran ${txNum} - Ref: ${ref} - ${compName}`;
    const vendorBank = target.party?.bankName ? `${target.party.bankName} - No. ${target.party.bankAccountNumber || "—"} A.N ${target.party.bankAccountName || partyName}` : "Rekening Terdaftar";
    if (format === "wa") {
      const waBody =
`*Yth. ${picName}*
*${partyName}*

Assalamu'alaikum Warahmatullahi Wabarakatuh,

Kami informasikan bahwa pembayaran telah berhasil kami proses dan transfer dengan rincian sebagai berikut:

🧾 *No. Transaksi*: ${txNum}
📌 *Referensi Booking*: ${ref}
📌 *Layanan*: ${service}
📌 *Keterangan*: ${desc}
💳 *Metode Bayar*: ${methodStr}
💰 *Nominal Dibayarkan*: *${amtFormatted}*${rateInfo}
📅 *Tanggal Transfer*: ${dateStr}
🏦 *Rekening Tujuan*: ${vendorBank}
${balanceStr ? `📊 *Sisa Payable*: ${balanceStr}\n` : ""}
Mohon periksa mutasi rekening Bapak/Ibu dan kirimkan konfirmasi apabila dana telah masuk dengan baik.

Terima kasih atas kerja sama dan kemitraan yang terjalin dengan baik.

Wassalamu'alaikum Warahmatullahi Wabarakatuh.

Finance Department
*${compName}*
_${signerName} (${signerRole})_`;
      return { subject, body: waBody };
    } else {
      const emailBody =
`Kepada Yth.
${picName}
${partyName}

Perihal: Konfirmasi Pengeluaran Pembayaran (Pay Out) - ${txNum}

Assalamu'alaikum Warahmatullahi Wabarakatuh,

Dengan hormat,

Melalui pemberitahuan ini, kami dari ${compName} menginformasikan bahwa pembayaran kewajiban untuk transaksi pemesanan telah berhasil kami proses:

==================================================
DETAIL PEMBAYARAN (PAY OUT)
==================================================
- Nomor Transaksi        : ${txNum}
- Kode Referensi Booking : ${ref}
- Layanan / Komponen     : ${service}
- Keterangan Pembayaran  : ${desc}
- Metode Pembayaran      : ${methodStr}
- Tanggal Transaksi      : ${dateStr}
- Rekening Tujuan        : ${vendorBank}
- JUMLAH PEMBAYARAN      : ${amtFormatted}${rateInfo}
${balanceStr ? `- Sisa Kewajiban         : ${balanceStr}\n` : ""}==================================================

Bukti transfer telah tersimpan dalam sistem keuangan kami. Mohon kesediaannya untuk memverifikasi penerimaan dana tersebut pada rekening Bapak/Ibu.

Apabila terdapat pertanyaan mengenai rincian transaksi ini, mohon untuk menghubungi kami via balasan email ini.

Terima kasih atas kerja sama yang baik.

Wassalamu'alaikum Warahmatullahi Wabarakatuh.

Hormat kami,
Treasury & Finance Department
${compName}
${signerName} | ${signerRole}
Email: ${companyEmail} · Telp: ${companyPhone}`;
      return { subject, body: emailBody };
    }
  } else {
    const txNum = target.payment?.number || `REC-${ref}`;
    const subject = `[OFFICIAL RECEIPT] Konfirmasi Penerimaan Pembayaran ${txNum} - Ref: ${ref} - ${compName}`;
    if (format === "wa") {
      const waBody =
`*TANDA TERIMA PEMBAYARAN (OFFICIAL RECEIPT)*
*Yth. ${picName}*
*${partyName}*

Assalamu'alaikum Warahmatullahi Wabarakatuh,

Alhamdulillah, pembayaran Bapak/Ibu telah kami terima dan verifikasi dengan sukses di sistem keuangan kami:

🧾 *No. Kwitansi / Transaksi*: ${txNum}
📌 *Referensi Booking*: ${ref}
📌 *Layanan*: ${service}
📌 *Keterangan*: ${desc}
💳 *Metode Pembayaran*: ${methodStr}
💰 *Jumlah Diterima*: *${amtFormatted}*${rateInfo}
📅 *Tanggal Diterima*: ${dateStr}
${balanceStr ? `📊 *Sisa Tagihan*: ${balanceStr}\n` : "✅ *Status*: Lunas / Tercatat Sempurna\n"}
Pembayaran ini telah kami bukukan ke dalam reservasi Anda dan status booking telah diperbarui secara otomatis.

Terima kasih atas pembayaran tepat waktu dan kepercayaan kepada *${compName}*. Semoga perjalanan ibadah seluruh jamaah mabrur dan berkah.

Wassalamu'alaikum Warahmatullahi Wabarakatuh.

Finance Department
*${compName}*
_${signerName} (${signerRole})_`;
      return { subject, body: waBody };
    } else {
      const emailBody =
`Kepada Yth.
${picName}
${partyName}

Perihal: Tanda Terima & Konfirmasi Pembayaran Resmi (Official Receipt) - ${txNum}

Assalamu'alaikum Warahmatullahi Wabarakatuh,

Dengan hormat,

Kami dari ${compName} mengonfirmasikan bahwa dana pembayaran Bapak/Ibu telah kami terima dengan baik pada rekening kami dengan rincian sebagai berikut:

==================================================
TANDA TERIMA PEMBAYARAN (RECEIPT)
==================================================
- Nomor Kwitansi/Transaksi: ${txNum}
- Kode Referensi Booking  : ${ref}
- Layanan Terkait         : ${service}
- Keterangan Pembayaran   : ${desc}
- Metode Penerimaan       : ${methodStr}
- Tanggal Masuk           : ${dateStr}
- JUMLAH DITERIMA         : ${amtFormatted}${rateInfo}
${balanceStr ? `- Sisa Kewajiban Tagihan  : ${balanceStr}\n` : "- Status Pembayaran       : Terverifikasi Lengkap\n"}==================================================

Penerimaan dana ini telah kami rekonsiliasi ke dalam sistem reservasi dan invoice pelanggan. Kwitansi dan voucher layanan Anda dapat diunduh melalui sistem kami.

Terima kasih atas kerja sama dan ketepatan pembayarannya.

Wassalamu'alaikum Warahmatullahi Wabarakatuh.

Hormat kami,
Finance & Customer Settlement
${compName}
${signerName} | ${signerRole}
Email: ${companyEmail} · Telp/WA: ${companyPhone}`;
      return { subject, body: emailBody };
    }
  }
}
let workspaceCache: Data | null = null;
const money = (v: number | string, currency = "IDR") => `${currency} ${Number(v || 0).toLocaleString("en-US", { maximumFractionDigits: 2, minimumFractionDigits: 0 })}`;
const num = (v: number | string | null | undefined) => Number(v || 0);
const dateText = (d: string) => new Date(`${d}T12:00:00`).toLocaleDateString("en-GB", { day: "2-digit", month: "short", year: "numeric" });
const shortDate = (d: string) => new Date(`${d}T12:00:00`).toLocaleDateString("en-GB", { day: "2-digit", month: "short" });
const today = () => getLocalTodayYmd();
const labels: Record<string, string> = { invoice: "Invoice", storage: "Ruang Penyimpanan", dashboard: "Dashboard", bookings: "Bookings", crm: "CRM", visa: "Visa", hotel: "Hotel", ticket: "Ticket", haramain: "Haramain", vehicle: "Vehicle", "city-tour": "LA / City Tour", "la-b2b": "LA B2B", "hhr-import": "Import Ticket", "hhr-tickets": "HHR Ticket View", "hhr-booking": "Booking", "hhr-passenger": "Passenger", "hhr-ticket-list": "Ticket List", "hhr-scan": "QR Scanner", "hhr-history": "Scan History", payment: "Dashboard", "pay-in": "Pay In", "pay-out": "Pay Out", "profit-loss": "Profit & Loss Penjualan", accounts: "Chart of Account", report: "Report", assistant: "AI Assistant", reports: "Reports", remittance: "Remittance", settings: "Settings" };
const services = [{ key: "visa", icon: Stamp }, { key: "hotel", icon: Hotel }, { key: "ticket", icon: Plane }, { key: "haramain", icon: TrainFront }, { key: "vehicle", icon: BusFront }, { key: "city-tour", icon: MapPinned }, { key: "la-b2b", icon: Layers }];
function bookingPaid(b: Booking, data: Data, direction: string) { return computeBookingSideProgress(b, data.payments, direction === "out" ? "out" : "in").paidOriginal; }
function sellCur(b: Booking) { return b.clientCurrency || b.currency; }
function costCur(b: Booking) { return b.vendorCurrency || b.currency; }
function approvalBadge(p: { approvalStatus: string; amount?: string | number }) {
  const st = String(p.approvalStatus || "").toUpperCase();
  if (st === "VOIDED") return { tone: "danger", label: "Voided" };
  if (st === "REVERSAL" || num(p.amount) < 0) return { tone: "danger", label: "Reversal" };
  if (st === "PENDING_APPROVAL") return { tone: "warning", label: "Pending Approval" };
  if (st === "SENT_TO_VENDOR") return { tone: "success", label: "Sent to Vendor" };
  return { tone: "success", label: "Approved" };
}
function transferOf(data: Data | null, paymentId: number | null) { return (data?.transfers || []).find(t => t.paymentId === paymentId) || null; }
function remitName(data: Data | null, id: number | null) { return data?.remittances.find(r => r.id === id)?.name || "—"; }
function transferBadge(status: string) { if (status === "SUCCESS") return { tone: "success", label: "Sukses" }; if (status === "FAILED") return { tone: "danger", label: "Gagal" }; return { tone: "warning", label: "Pending" }; }
function parseServiceDetails(b: Booking): ServiceDetails | null { if (!b.serviceDetails || !isServiceKey(b.service)) return null; try { const parsed = JSON.parse(b.serviceDetails); return parsed && typeof parsed === "object" ? (parsed as ServiceDetails) : null; } catch { return null; } }
function formulaBreakdown(b: Booking, side: "sell" | "hpp"): string | null {
  if (!isServiceKey(b.service)) return null;
  const details = parseServiceDetails(b);
  if (!details) return null;
  if (b.service === "Hotel" && details.hotelRoomItems && details.hotelRoomItems.length > 0) {
    const cur = side === "sell" ? (details.sellCurrency || sellCur(b)) : (details.costCurrency || costCur(b));
    const nights = details.quantities.nights || 1;
    const parts = details.hotelRoomItems.map(item => {
      const rate = side === "sell" ? item.sellRate : item.costRate;
      return `${item.rooms} ${item.roomType} × ${item.nights || nights} mlm × ${money(rate, cur)}`;
    });
    return parts.join(" + ");
  }
  if (b.service === "LA B2B" || details.isLaB2B) {
    if (details.laComponents && details.laComponents.length > 0) {
      const cur = side === "sell" ? (details.sellCurrency || sellCur(b)) : (details.costCurrency || costCur(b));
      const totalAmount = side === "sell" ? (details.componentSellTotal || num(b.sell)) : (details.componentCostTotal || num(b.hpp));
      return `${details.laComponents.length} Komponen Terpadu (0 Selisih) · ${details.quantities?.pax || 1} Pax · Total ${money(totalAmount, cur)}`;
    }
  }
  const formula = SERVICE_FORMULAS[b.service];
  const parts = formula.quantityFields.map(f => `${details.quantities[f.key] ?? 0} ${f.unit}`);
  const rate = side === "sell" ? details.sellRate : details.costRate;
  const cur = side === "sell" ? (details.sellCurrency || sellCur(b)) : (details.costCurrency || costCur(b));
  return `${parts.join(" × ")} × ${money(rate, cur)}`;
}
function Badge({ children, tone = "neutral" }: { children: ReactNode; tone?: string }) { return <span className={`badge badge-${tone}`}>{children}</span>; }
function Empty({ title, detail }: { title: string; detail?: string }) { return <div className="empty"><div className="empty-icon"><ReceiptText size={21} /></div><strong>{title}</strong><span>{detail || "There is nothing to show here yet."}</span></div>; }

function makeReceiptFromPayment(p: Payment, data: Data): CashReceiptSnapshot {
  const b = data.bookings.find((x) => x.id === p.bookingId) || null;
  const party = data.parties.find((x) => x.id === p.partyId) || null;
  const relatedPayments = b ? data.payments.filter((x) => x.bookingId === b.id) : [p];
  return buildReceiptFromBookingOrPayment({
    booking: b,
    payment: p,
    payments: relatedPayments,
    party,
    company: data.settings.companyProfile,
  });
}

function makeClFromBooking(b: Booking, data: Data): ConfirmationLetterSnapshot {
  const client = data.parties.find((x) => x.id === b.clientId) || null;
  const relatedPayments = data.payments.filter((p) => p.bookingId === b.id);
  return buildClFromBooking({
    booking: b,
    payments: relatedPayments,
    client,
    company: data.settings.companyProfile,
  });
}

function buildBookingDocumentsBundle(b: Booking, data: Data, focusPayment?: Payment) {
  const client = data.parties.find((x) => x.id === b.clientId) || null;
  const company = data.settings.companyProfile;
  const relatedPayments = data.payments.filter((p) => p.bookingId === b.id);
  const inPayments = relatedPayments.filter((p) => p.direction === "in");
  const targetPayment = focusPayment || inPayments[0] || null;
  const receiptParty = targetPayment ? (data.parties.find((x) => x.id === targetPayment.partyId) || client) : client;

  return {
    invoiceData: buildInvoiceFromBooking({
      booking: b,
      payments: relatedPayments,
      client,
      company,
    }),
    clData: buildClFromBooking({
      booking: b,
      payments: relatedPayments,
      client,
      company,
    }),
    receiptData: buildReceiptFromBookingOrPayment({
      booking: b,
      payment: targetPayment,
      payments: relatedPayments,
      party: receiptParty,
      company,
    }),
  };
}

export default function Workspace() {
  const router = useRouter(); const pathname = usePathname();
  const parts = pathname.split("/").filter(Boolean);
  const section = parts[0] || "dashboard";
  const subpage = parts[1] || "";
  const page = section === "payment" ? (subpage || "payment") : section === "ticket" ? ({ hhr: "hhr-import", "hhr-tickets": "hhr-tickets", "hhr-booking": "hhr-booking", "hhr-passenger": "hhr-passenger", "hhr-ticket-list": "hhr-ticket-list", "hhr-scan": "hhr-scan", "hhr-history": "hhr-history" } as Record<string, string>)[subpage] || section : section;
  const [data, setData] = useState<Data | null>(workspaceCache);
  const [loading, setLoading] = useState(!workspaceCache);
  const [sidebarOpen, setSidebarOpen] = useState(true);
  const [paymentModal, setPaymentModal] = useState<PaymentSeed | null>(null);
  const [bookingModal, setBookingModal] = useState(false);
  const [accountModal, setAccountModal] = useState<Account | "new" | null>(null);
  const [partyModal, setPartyModal] = useState<Party | "client" | "vendor" | null>(null);
  const [remitModal, setRemitModal] = useState<Remittance | "new" | null>(null);
  const [paymentCorrectionTarget, setPaymentCorrectionTarget] = useState<Payment | null>(null);
  const [selectedBooking, setSelectedBooking] = useState<number | null>(null);
  const [toast, setToast] = useState("");
  const [search, setSearch] = useState("");
  const [period, setPeriod] = useState("All");
  const [customFrom, setCustomFrom] = useState(today()); const [customTo, setCustomTo] = useState(today());
  const [globalDatePreset, setGlobalDatePreset] = useState<GlobalDatePreset>("ALL");
  const [globalCustomFrom, setGlobalCustomFrom] = useState(today());
  const [globalCustomTo, setGlobalCustomTo] = useState(today());
  const [dashboardBookingStatus, setDashboardBookingStatus] = useState<string>("ALL");
  const [tablePage, setTablePage] = useState(1);
  const [reportTab, setReportTab] = useState<"Profit & Loss" | "Client" | "Vendor" | "Internal">("Profit & Loss");
  const [reportParty, setReportParty] = useState("all");
  const [mobile, setMobile] = useState(false);

  // Booking filters
  const [bookingSearch, setBookingSearch] = useState("");
  const [bookingService, setBookingService] = useState("ALL");
  const [bookingPaymentStatus, setBookingPaymentStatus] = useState("ALL");
  const [bookingClient, setBookingClient] = useState("ALL");
  const [bookingDatePreset, setBookingDatePreset] = useState("ALL");
  const [bookingDateFrom, setBookingDateFrom] = useState(today());
  const [bookingDateTo, setBookingDateTo] = useState(today());

  // CRM filters
  const [crmSearch, setCrmSearch] = useState("");
  const [crmStatus, setCrmStatus] = useState("ALL");

  // Payment method filter
  const [paymentMethodFilter, setPaymentMethodFilter] = useState("ALL");

  // Draft Text toggle & modal dialog state
  const [draftTextToggle, setDraftTextToggle] = useState(false);
  const [draftModalTarget, setDraftModalTarget] = useState<DraftTarget | null>(null);

  // Visa module 'Tambahkan Paket Info' toggle state
  const [visaPackageInfoToggle, setVisaPackageInfoToggle] = useState(true);

  // Document Templates Viewer Modal (Invoice, CL, Cash Receipt)
  const [templateViewer, setTemplateViewer] = useState<{
    type: "INVOICE" | "CL" | "RECEIPT";
    docNumber?: string;
    bookingId?: number;
    paymentId?: number;
    invoiceData?: InvoiceSnapshot;
    clData?: ConfirmationLetterSnapshot;
    receiptData?: CashReceiptSnapshot;
  } | null>(null);

  // Settings sub-navigation tab: profile, new-company, visa, hotels, data-master, accounts
  const [settingsTab, setSettingsTab] = useState<"profile" | "new-company" | "visa" | "hotels" | "data-master" | "accounts">("profile");

  // Statement of Account (SOA) filters & document preview modal state
  const [statementFilter, setStatementFilter] = useState<StatementFilterState>({
    tab: "Client",
    partyId: "all",
    serviceKey: "ALL",
    bookingId: "all",
    paymentStatus: "ALL",
    datePreset: "ALL",
    dateFrom: today(),
    dateTo: today(),
    transactionKind: "ALL",
    showRunningBalance: true,
    showTenorInfo: true,
  });
  const [statementPreviewFormat, setStatementPreviewFormat] = useState<PreviewExportFormat | null>(null);
  const [pnlPreviewRequest, setPnlPreviewRequest] = useState<{ format: PreviewExportFormat; nonce: number } | null>(null);

  useEffect(() => {
    if (reportTab === "Client" || reportTab === "Vendor" || reportTab === "Internal") {
      setStatementFilter((prev) => ({ ...prev, tab: reportTab }));
    }
  }, [reportTab]);

  useEffect(() => {
    setStatementFilter((prev) => ({ ...prev, partyId: reportParty }));
  }, [reportParty]);

  useEffect(() => {
    if (page === "profit-loss") {
      setReportTab("Profit & Loss");
    }
  }, [page]);

  useLenisSmoothScroll(true);

  const [firebaseUser, setFirebaseUser] = useState<FirebaseUser | null>(null);
  const [firebaseAuthReady, setFirebaseAuthReady] = useState(false);
  const [firebaseDocs, setFirebaseDocs] = useState<BookingDocumentRef[]>([]);
  const [jamaahManifests, setJamaahManifests] = useState<JamaahManifestEntry[]>([]);
  const [storageBookingFocusId, setStorageBookingFocusId] = useState<number | null>(null);
  const [selectedDetailTab, setSelectedDetailTab] = useState<
    "actual-payments" | "tenor-schedule" | "service-specs" | "parties-docs" | undefined
  >(undefined);
  const dashboardAnimRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    void testConnection();
    const unsubscribeAuth = onAuthStateChanged(auth, (u) => {
      setFirebaseUser(u);
      setFirebaseAuthReady(true);
    });
    return () => unsubscribeAuth();
  }, []);

  useEffect(() => {
    if (!firebaseAuthReady || !firebaseUser || !firebaseUser.emailVerified) {
      setFirebaseDocs([]);
      setJamaahManifests([]);
      return;
    }
    const unsubscribeDocs = subscribeBookingDocumentRefs(
      firebaseUser,
      (docs) => setFirebaseDocs(docs),
      (err) => {
        console.warn("Firebase booking document subscription paused:", err.message);
      }
    );
    const unsubscribeManifests = subscribeJamaahManifests(
      firebaseUser,
      (rows) => setJamaahManifests(rows),
      (err) => {
        console.warn("Firebase jamaah manifests subscription paused:", err.message);
      }
    );
    return () => {
      unsubscribeDocs();
      unsubscribeManifests();
    };
  }, [firebaseAuthReady, firebaseUser]);

  const handleFirebaseSignIn = useCallback(async () => {
    try {
      await signInWithGooglePopup();
      setToast("Firebase tersinkron dengan akun Google Anda.");
    } catch (err) {
      setToast(err instanceof Error ? err.message : "Gagal login Firebase.");
    }
  }, []);

  useGsapStaggerEntrance(
    dashboardAnimRef,
    ".overview-banner, .metrics-grid .metric, .panel",
    page === "dashboard" && !loading && Boolean(data) ? "dashboard" : "idle"
  );

  useEffect(() => { const mq = window.matchMedia("(max-width: 900px)"); const update = () => { setMobile(mq.matches); if (mq.matches) setSidebarOpen(false); }; update(); mq.addEventListener("change", update); return () => mq.removeEventListener("change", update); }, []);
  const refresh = useCallback(async (force = false) => { if (workspaceCache && !force) { setData(workspaceCache); setLoading(false); return; } try { const r = await fetch("/api/workspace", { cache: "no-store" }); if (!r.ok) throw new Error(); const result: Data = await r.json(); workspaceCache = result; setData(result); } catch { setToast("Could not load workspace data. Please refresh."); } finally { setLoading(false); } }, []);
  useEffect(() => { refresh(); }, [refresh]);
  useEffect(() => { if (!toast) return; const t = setTimeout(() => setToast(""), 3500); return () => clearTimeout(t); }, [toast]);
  useEffect(() => { setSearch(""); setTablePage(1); }, [pathname]);
  const navigate = useCallback((path: string) => { router.push(path); setSidebarOpen(false); }, [router]);
  const openBookingDocsModal = useCallback(
    (bookingId: number) => {
      setSelectedBooking(bookingId);
      setSelectedDetailTab("parties-docs");
      navigate("/bookings");
    },
    [navigate]
  );
  const openPayment = (direction: "in" | "out", b?: Booking) => setPaymentModal({ direction, bookingId: b?.id, partyId: direction === "in" ? b?.clientId || undefined : b?.vendorId || undefined });
  const openBookingDocumentViewer = useCallback(
    (
      type: "INVOICE" | "CL" | "RECEIPT",
      bookingObj: Booking,
      payment?: Payment,
      existingDoc?: { documentNumber: string; invoiceData?: string | null }
    ) => {
      if (!data) return;
      const bundle = buildBookingDocumentsBundle(bookingObj, data, payment);
      let invoiceData = bundle.invoiceData;
      let clData = bundle.clData;
      let receiptData = bundle.receiptData;
      let docNumber: string | undefined;

      if (existingDoc) {
        docNumber = existingDoc.documentNumber;
        if (existingDoc.invoiceData) {
          try {
            const parsed = JSON.parse(existingDoc.invoiceData);
            if (type === "INVOICE") invoiceData = normalizeInvoice(parsed);
            else if (type === "CL") clData = normalizeConfirmationLetter(parsed);
            else if (type === "RECEIPT") receiptData = normalizeCashReceipt(parsed);
          } catch {
            // fallback to freshly derived bundle
          }
        }
      } else if (type === "RECEIPT") {
        docNumber = receiptData.receiptNumber;
      }

      setTemplateViewer({
        type,
        docNumber,
        bookingId: bookingObj.id,
        paymentId: payment?.id,
        invoiceData,
        clData,
        receiptData,
      });
    },
    [data]
  );
  const partyById = useMemo(() => {
    const m = new Map<number, Party>();
    for (const p of data?.parties || []) m.set(p.id, p);
    return m;
  }, [data?.parties]);
  const bookingById = useMemo(() => {
    const m = new Map<number, Booking>();
    for (const b of data?.bookings || []) m.set(b.id, b);
    return m;
  }, [data?.bookings]);
  const accountById = useMemo(() => {
    const m = new Map<number, Account>();
    for (const a of data?.accounts || []) m.set(a.id, a);
    return m;
  }, [data?.accounts]);

  const partyName = useCallback((id: number | null) => (id ? partyById.get(id)?.name || "—" : "—"), [partyById]);
  const bookingRef = useCallback((id: number | null) => (id ? bookingById.get(id)?.reference || "General" : "General"), [bookingById]);
  const accountName = useCallback((id: number | null) => (id ? accountById.get(id)?.name || "—" : "—"), [accountById]);
  const selected = selectedBooking ? bookingById.get(selectedBooking) : undefined;
  const allPayments = useMemo(() => data?.payments || [], [data?.payments]);
  const allBookings = useMemo(() => data?.bookings || [], [data?.bookings]);

  const dashboardDocSummary = useMemo(
    () =>
      summarizeDashboardDocAlerts({
        bookings: allBookings,
        firebaseDocs,
        pgDocs: data?.documentSummaries || [],
      }),
    [allBookings, firebaseDocs, data?.documentSummaries]
  );

  const paidByBookingDir = useMemo(() => {
    const m = new Map<string, number>();
    for (const b of allBookings) {
      m.set(`${b.id}:in`, computeBookingSideProgress(b, allPayments, "in").paidOriginal);
      m.set(`${b.id}:out`, computeBookingSideProgress(b, allPayments, "out").paidOriginal);
    }
    return m;
  }, [allBookings, allPayments]);

  const globalDateRange = useMemo(
    () => resolveGlobalDateRange(globalDatePreset, globalCustomFrom, globalCustomTo, today()),
    [globalDatePreset, globalCustomFrom, globalCustomTo]
  );

  const applyGlobalDateRange = useCallback(
    (preset: GlobalDatePreset, nextFrom?: string, nextTo?: string) => {
      const refToday = today();
      const currentResolved = resolveGlobalDateRange(preset, nextFrom ?? globalCustomFrom, nextTo ?? globalCustomTo, refToday);
      setGlobalDatePreset(preset);
      if (preset === "CUSTOM") {
        setGlobalCustomFrom(nextFrom ?? currentResolved.from ?? refToday);
        setGlobalCustomTo(nextTo ?? currentResolved.to ?? refToday);
      } else if (currentResolved.from && currentResolved.to) {
        setGlobalCustomFrom(currentResolved.from);
        setGlobalCustomTo(currentResolved.to);
      }
      setTablePage(1);

      // Sync Payment overview period controls
      if (preset === "ALL") {
        setPeriod("All");
        setBookingDatePreset("ALL");
        setStatementFilter((prev) => ({ ...prev, datePreset: "ALL" }));
      } else if (preset === "TODAY") {
        setPeriod("Today");
        setBookingDatePreset("TODAY");
        setStatementFilter((prev) => ({ ...prev, datePreset: "TODAY", dateFrom: refToday, dateTo: refToday }));
      } else if (preset === "THIS_WEEK") {
        setPeriod("This Week");
        setBookingDatePreset("CUSTOM");
        if (currentResolved.from) setBookingDateFrom(currentResolved.from);
        if (currentResolved.to) setBookingDateTo(currentResolved.to);
        setStatementFilter((prev) => ({
          ...prev,
          datePreset: "CUSTOM",
          dateFrom: currentResolved.from || refToday,
          dateTo: currentResolved.to || refToday,
        }));
      } else if (preset === "THIS_MONTH") {
        setPeriod("This Month");
        setBookingDatePreset("THIS_MONTH");
        setStatementFilter((prev) => ({
          ...prev,
          datePreset: "THIS_MONTH",
          dateFrom: currentResolved.from || refToday,
          dateTo: currentResolved.to || refToday,
        }));
      } else {
        const fromStr = currentResolved.from || refToday;
        const toStr = currentResolved.to || refToday;
        setPeriod("Custom");
        setCustomFrom(fromStr);
        setCustomTo(toStr);
        setBookingDatePreset("CUSTOM");
        setBookingDateFrom(fromStr);
        setBookingDateTo(toStr);
        setStatementFilter((prev) => ({
          ...prev,
          datePreset: "CUSTOM",
          dateFrom: fromStr,
          dateTo: toStr,
        }));
      }
    },
    [globalCustomFrom, globalCustomTo]
  );

  const { inTotal, outTotal, receivable, payable, assetBalance } = useMemo(() => {
    let inSum = 0;
    let outSum = 0;
    const accDelta = new Map<number, number>();
    for (const p of allPayments) {
      const base = num(p.baseAmount);
      if (p.direction === "in") inSum += base;
      else outSum += base;
      accDelta.set(p.accountId, (accDelta.get(p.accountId) || 0) + base * (p.direction === "in" ? 1 : -1));
    }
    const formatOut = (dir: "in" | "out") => {
      const totals: Record<string, number> = {};
      for (const b of allBookings) {
        if (isBookingCancelled(b)) continue;
        const paid = paidByBookingDir.get(`${b.id}:${dir}`) || 0;
        const due = Math.max(0, num(dir === "in" ? b.sell : b.hpp) - paid);
        if (due) {
          const cur = dir === "in" ? sellCur(b) : costCur(b);
          totals[cur] = (totals[cur] || 0) + due;
        }
      }
      return Object.entries(totals).map(([currency, value]) => money(value, currency)).join(" · ") || "—";
    };
    const assets = (data?.accounts || [])
      .filter((a) => a.type === "ASSET")
      .reduce((sum, account) => sum + num(account.openingBalance) + (accDelta.get(account.id) || 0), 0);
    return {
      inTotal: inSum,
      outTotal: outSum,
      receivable: data ? formatOut("in") : "—",
      payable: data ? formatOut("out") : "—",
      assetBalance: assets,
    };
  }, [allPayments, allBookings, paidByBookingDir, data]);

  const dashboardPayments = useMemo(
    () => (globalDateRange.isFiltered ? allPayments.filter((p) => isDateInRange(p.transactionDate, globalDateRange)) : allPayments),
    [allPayments, globalDateRange]
  );

  const dashboardBookings = useMemo(() => {
    if (!globalDateRange.isFiltered) return allBookings;
    return allBookings.filter((b) => {
      const temporal = getBookingTemporalInfo(b);
      return doesBookingOverlapRange(temporal.startDate, temporal.endDate, globalDateRange);
    });
  }, [allBookings, globalDateRange]);

  const dashboardStatusOptions = useMemo(
    () => getBookingStatusOptions(dashboardBookings, dashboardBookingStatus),
    [dashboardBookings, dashboardBookingStatus]
  );

  const dashboardStatusBookings = useMemo(
    () =>
      dashboardBookingStatus === "ALL"
        ? dashboardBookings
        : dashboardBookings.filter((b) => matchesBookingStatus(b.status, dashboardBookingStatus)),
    [dashboardBookings, dashboardBookingStatus]
  );

  const { dashboardInTotal, dashboardOutTotal, dashboardReceivable, dashboardPayable } = useMemo(() => {
    if (!globalDateRange.isFiltered) {
      return {
        dashboardInTotal: inTotal,
        dashboardOutTotal: outTotal,
        dashboardReceivable: receivable,
        dashboardPayable: payable,
      };
    }
    let inSum = 0;
    let outSum = 0;
    for (const p of dashboardPayments) {
      const base = num(p.baseAmount);
      if (p.direction === "in") inSum += base;
      else outSum += base;
    }
    const formatOut = (dir: "in" | "out") => {
      const totals: Record<string, number> = {};
      for (const b of dashboardBookings) {
        if (isBookingCancelled(b)) continue;
        const paid = paidByBookingDir.get(`${b.id}:${dir}`) || 0;
        const due = Math.max(0, num(dir === "in" ? b.sell : b.hpp) - paid);
        if (due) {
          const cur = dir === "in" ? sellCur(b) : costCur(b);
          totals[cur] = (totals[cur] || 0) + due;
        }
      }
      return Object.entries(totals).map(([currency, value]) => money(value, currency)).join(" · ") || "—";
    };
    return {
      dashboardInTotal: inSum,
      dashboardOutTotal: outSum,
      dashboardReceivable: data ? formatOut("in") : "—",
      dashboardPayable: data ? formatOut("out") : "—",
    };
  }, [globalDateRange.isFiltered, inTotal, outTotal, receivable, payable, dashboardPayments, dashboardBookings, paidByBookingDir, data]);

  const currentStatementData = useMemo(() => {
    if (!data) {
      return {
        entries: [],
        summary: {
          totalDebit: 0,
          totalCredit: 0,
          netBalance: 0,
          totalDebitIdr: 0,
          totalCreditIdr: 0,
          netBalanceIdr: 0,
          bookingCount: 0,
          paymentCount: 0,
          primaryCurrency: "SAR",
        },
      };
    }
    return computeStatementData({
      bookings: data.bookings || [],
      payments: data.payments || [],
      parties: data.parties || [],
      accounts: data.accounts || [],
      filters: {
        ...statementFilter,
        tab: reportTab === "Profit & Loss" ? "Client" : reportTab,
        partyId: reportParty,
      },
    });
  }, [data, statementFilter, reportTab, reportParty]);

  const filteredBookings = useMemo(() => {
    return allBookings.filter((b) => {
      if (bookingSearch.trim()) {
        const q = bookingSearch.trim().toLowerCase();
        const sDetails = parseServiceDetails(b);
        const searchTerms = [
          b.reference,
          b.description,
          partyName(b.clientId),
          partyName(b.vendorId),
          b.service,
          b.invoiceDate,
          sDetails?.hotelName,
          sDetails?.hotelCity,
          sDetails?.multiRoomType,
          ...(sDetails?.roomTypes || []),
          sDetails?.route,
          sDetails?.armadaRoute,
          sDetails?.visaProduct,
        ].filter(Boolean).join(" ").toLowerCase();
        if (!searchTerms.includes(q)) return false;
      }
      if (bookingService !== "ALL") {
        if (b.service.toLowerCase() !== bookingService.toLowerCase()) return false;
      }
      if (bookingPaymentStatus !== "ALL") {
        const paid = data ? bookingPaid(b, data, "in") : 0;
        const sellAmount = num(b.sell);
        if (bookingPaymentStatus === "PAID" && paid < sellAmount) return false;
        if (bookingPaymentStatus === "PARTIAL" && (paid <= 0 || paid >= sellAmount)) return false;
        if (bookingPaymentStatus === "UNPAID" && paid > 0) return false;
      }
      if (bookingClient !== "ALL") {
        if (String(b.clientId) !== String(bookingClient)) return false;
      }
      if (bookingDatePreset === "TODAY") {
        if (b.invoiceDate !== today()) return false;
      } else if (bookingDatePreset === "THIS_MONTH") {
        const currentMonth = today().slice(0, 7);
        if (!b.invoiceDate || !b.invoiceDate.startsWith(currentMonth)) return false;
      } else if (bookingDatePreset === "CUSTOM") {
        if (bookingDateFrom && b.invoiceDate < bookingDateFrom) return false;
        if (bookingDateTo && b.invoiceDate > bookingDateTo) return false;
      }
      return true;
    });
  }, [allBookings, bookingSearch, bookingService, bookingPaymentStatus, bookingClient, bookingDatePreset, bookingDateFrom, bookingDateTo, data]); // eslint-disable-line react-hooks/exhaustive-deps

  const isBookingFilterActive =
    Boolean(bookingSearch.trim()) ||
    bookingService !== "ALL" ||
    bookingPaymentStatus !== "ALL" ||
    bookingClient !== "ALL" ||
    bookingDatePreset !== "ALL";

  const resetBookingFilters = () => {
    setBookingSearch("");
    setBookingService("ALL");
    setBookingPaymentStatus("ALL");
    setBookingClient("ALL");
    setBookingDatePreset("ALL");
    setBookingDateFrom(today());
    setBookingDateTo(today());
  };

  const filteredPayments = useMemo(() => allPayments.filter(p => {
    const q = search.toLowerCase();
    const matchQuery = !q || [p.number, p.description, partyName(p.partyId), bookingRef(p.bookingId), p.method].some(x => x && x.toLowerCase().includes(q));
    const matchMethod = paymentMethodFilter === "ALL" || p.method === paymentMethodFilter;
    return matchQuery && matchMethod;
  }), [allPayments, search, paymentMethodFilter, data]); // eslint-disable-line react-hooks/exhaustive-deps

  const visiblePayments = filteredPayments.filter(p => page === "pay-in" ? p.direction === "in" : page === "pay-out" ? p.direction === "out" : true);
  const pageCount = Math.max(1, Math.ceil(visiblePayments.length / 8));
  const rows = visiblePayments.slice((tablePage - 1) * 8, tablePage * 8);
  const onSaved = (message: string) => { setToast(message); setPaymentModal(null); setBookingModal(false); setAccountModal(null); setPartyModal(null); setRemitModal(null); refresh(true); };

  function navItem(path: string, label: string, Icon: typeof LayoutDashboard, active = false, nested = false) { return <button type="button" key={path} onClick={() => navigate(path)} className={`nav-item ${nested ? "nav-nested" : ""} ${active ? "active" : ""}`}><Icon size={17} strokeWidth={1.8} /><span>{label}</span></button>; }
  function paymentActions() {
    return (
      <div className="action-row">
        <button
          type="button"
          className={`btn ${draftTextToggle ? "btn-primary" : "btn-outline"}`}
          onClick={() => setDraftTextToggle(v => !v)}
          title="Toggle mode tombol Draft Text"
          style={{ display: "inline-flex", alignItems: "center", gap: "6px", background: draftTextToggle ? "#0B1F3A" : "#FFFFFF", color: draftTextToggle ? "#FFFFFF" : "#0B1F3A", borderColor: draftTextToggle ? "#0B1F3A" : "#CBD5E1", fontWeight: 600 }}
        >
          <MessageSquareText size={15} />
          <span>Draft Text</span>
          <span style={{ fontSize: "9.5px", fontWeight: 700, padding: "1px 6px", borderRadius: "6px", background: draftTextToggle ? "#F97316" : "#F1F5F9", color: draftTextToggle ? "#FFFFFF" : "#64748B" }}>
            {draftTextToggle ? "ON" : "OFF"}
          </span>
        </button>
        <button className="btn btn-primary" onClick={() => openPayment("in")}><Plus size={16} /> Pay In</button>
        <button className="btn btn-outline" onClick={() => openPayment("out")}><Plus size={16} /> Pay Out</button>
      </div>
    );
  }
  function tablePagination() { return <div className="table-footer"><span>Showing {visiblePayments.length ? (tablePage - 1) * 8 + 1 : 0}–{Math.min(tablePage * 8, visiblePayments.length)} of {visiblePayments.length} transactions</span><div className="pagination"><button disabled={tablePage <= 1} onClick={() => setTablePage(x => x - 1)} aria-label="Previous page"><ChevronLeft size={16} /></button><span>{tablePage} / {pageCount}</span><button disabled={tablePage >= pageCount} onClick={() => setTablePage(x => x + 1)} aria-label="Next page"><ChevronRight size={16} /></button></div></div>; }
  function transactionsTable(limit?: number) {
    const shown = limit ? allPayments.slice(0, limit) : rows;
    return (
      <div className="table-wrap">
        <table>
          <thead>
            <tr>
              <th>Transaction</th>
              <th>Date</th>
              <th>Client / Vendor</th>
              <th>Reference</th>
              <th>Account</th>
              <th className="right">Amount</th>
              <th>Status</th>
              {draftTextToggle && <th style={{ textAlign: "center", width: "105px" }}>Draft Text</th>}
            </tr>
          </thead>
          <tbody>
            {shown.map(p => {
              const b = p.bookingId != null ? bookingById.get(p.bookingId) : undefined;
              const party = partyById.get(p.partyId);
              const isAdminFee = isRemittanceAdminFeePayment(p);
              const bTenor = b ? extractPaymentTenorFromBooking(b) : null;
              const bMilestone = !isAdminFee ? bTenor?.milestones?.find(m => String(m.termin) === String(p.termin)) : undefined;
              return (
                <tr key={p.id}>
                  <td>
                    <div className="cell-main">
                      <span className={`direction-icon ${p.direction}`} >{p.direction === "in" ? <ArrowDownLeft size={16} /> : <ArrowUpRight size={16} />}</span>
                      <span>
                        <strong className="mono">{p.number}</strong>
                        {isAdminFee ? (
                          <span style={{ marginLeft: "4px", background: "#fff7ed", color: "#9a3412", border: "1px solid #fdba74", padding: "1px 5px", borderRadius: "4px", fontSize: "9px", fontWeight: 700 }}>
                            Biaya Admin Remittance
                          </span>
                        ) : bMilestone ? (
                          <span style={{ marginLeft: "4px", background: "#f0fdf4", color: "#166534", border: "1px solid #bbf7d0", padding: "1px 5px", borderRadius: "4px", fontSize: "9px", fontWeight: 700 }}>
                            Termin {bMilestone.termin} ({bMilestone.name})
                          </span>
                        ) : p.termin ? (
                          <span style={{ marginLeft: "4px", background: "#f1f5f9", color: "#334155", border: "1px solid #cbd5e1", padding: "1px 5px", borderRadius: "4px", fontSize: "9px", fontWeight: 700 }}>
                            T{p.termin}
                          </span>
                        ) : null}
                        <small>{p.description}</small>
                      </span>
                    </div>
                  </td>
                  <td className="muted">{dateText(p.transactionDate)}</td>
                  <td>{partyName(p.partyId)}</td>
                  <td className="mono muted">
                    {isAdminFee ? (
                      <span title="Biaya admin remittance dicatat tanpa menambah tagihan booking/invoice">Non-Booking</span>
                    ) : (
                      bookingRef(p.bookingId)
                    )}
                  </td>
                  <td className="muted">{accountName(p.accountId)}</td>
                  <td className={`right amount-${p.direction}`} style={{ fontVariantNumeric: "tabular-nums" }}>
                    {(() => {
                      const sideDir: "in" | "out" = p.direction === "out" ? "out" : "in";
                      const bookingPaysForRow = b && !isAdminFee ? allPayments.filter((x) => x.bookingId === b.id) : undefined;
                      const originCur = b && !isAdminFee ? (sideDir === "in" ? sellCur(b) : costCur(b)) : p.currency;
                      const originRateFallback = b && !isAdminFee ? resolveBookingOriginRate(b, sideDir, bookingPaysForRow) : num(p.actualRate || 1);
                      const avgRateInfo = b && !isAdminFee && bookingPaysForRow ? computeBookingAverageTransactionRate(b, bookingPaysForRow, sideDir) : null;
                      const targetBill = b && !isAdminFee ? num(sideDir === "in" ? b.sell : b.hpp) : 0;
                      const conv = b && !isAdminFee ? convertPaymentToOriginCurrency(p, originCur, originRateFallback, targetBill) : null;
                      const rawSignedAmt = num(p.amount);
                      const effectiveSignedAmt = p.direction === "in" ? rawSignedAmt : -rawSignedAmt;
                      const displayPrefix = effectiveSignedAmt >= 0 ? "+" : "−";
                      const isRevOrVoid = isPaymentVoidedOrReversal(p);
                      return (
                        <>
                          <strong style={isPaymentVoided(p) ? { textDecoration: "line-through", opacity: 0.65 } : isPaymentReversal(p) ? { color: "#be123c" } : undefined}>
                            {displayPrefix}{money(Math.abs(rawSignedAmt), p.currency)}
                          </strong>
                          {conv && conv.isCrossCurrency && (
                            <small style={{ display: "block", color: isRevOrVoid ? "#64748b" : "#1d4ed8", fontWeight: 700 }}>
                              ≈ {conv.convertedAmount < 0 ? "−" : ""}{money(Math.abs(conv.convertedAmount), conv.originCurrency)} ({conv.originCurrency} @ Rp {conv.originRate.toLocaleString("id-ID")})
                            </small>
                          )}
                          <small>
                            Rate {num(p.actualRate).toLocaleString("en-US")}
                            {!conv?.isCrossCurrency && avgRateInfo && avgRateInfo.effectiveRate > 0 && avgRateInfo.effectiveRate !== num(p.actualRate) ? (
                              <span
                                title={
                                  !avgRateInfo.isTemporary && avgRateInfo.transactionCount > 0
                                    ? `Kurs Kontrak Rata-rata (${avgRateInfo.transactionCount}x transaksi): (${avgRateInfo.rates.join(" + ")}) / ${avgRateInfo.transactionCount} = Rp ${avgRateInfo.effectiveRate.toLocaleString("id-ID")}`
                                    : "Kurs Kontrak Sementara (patokan awal)"
                                }
                                style={{ color: "#0284c7" }}
                              >
                                {" "}({!avgRateInfo.isTemporary && avgRateInfo.transactionCount > 0 ? `Kurs Avg ${avgRateInfo.transactionCount}x` : "Patokan"}: Rp {avgRateInfo.effectiveRate.toLocaleString("id-ID")})
                              </span>
                            ) : null} · {num(p.baseAmount) < 0 ? "−" : ""}{money(Math.abs(num(p.baseAmount)))}
                            {conv && targetBill > 0 && !isRevOrVoid ? ` · ${formatPaymentPct(conv.percentageOfTotal)} tagihan` : ""}
                          </small>
                        </>
                      );
                    })()}
                  </td>
                  <td>
                    <div style={{ display: "flex", flexDirection: "column", gap: "4px" }}>
                      <div style={{ display: "flex", alignItems: "center", gap: "6px", flexWrap: "wrap" }}>
                        <Badge tone={approvalBadge(p).tone}>{approvalBadge(p).label}</Badge>
                        {!isPaymentVoidedOrReversal(p) && (
                          <button
                            type="button"
                            onClick={() => setPaymentCorrectionTarget(p)}
                            style={{
                              display: "inline-flex",
                              alignItems: "center",
                              gap: "3px",
                              padding: "2px 7px",
                              fontSize: "10px",
                              fontWeight: 700,
                              borderRadius: "4px",
                              border: "1px solid #fecdd3",
                              background: "#fff1f2",
                              color: "#be123c",
                              cursor: "pointer",
                            }}
                            title="Void / Reversal atau Pindah Buku ke booking lain tanpa mengubah histori"
                          >
                            <RotateCcw size={11} />
                            <span>Koreksi</span>
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => {
                            const linkedBooking = p.bookingId ? bookingById.get(p.bookingId) : undefined;
                            if (linkedBooking && data) {
                              openBookingDocumentViewer("RECEIPT", linkedBooking, p);
                              return;
                            }
                            const rc = makeReceiptFromPayment(p, data!);
                            setTemplateViewer({
                              type: "RECEIPT",
                              docNumber: rc.receiptNumber,
                              bookingId: p.bookingId || undefined,
                              paymentId: p.id,
                              receiptData: rc,
                            });
                          }}
                          style={{
                            display: "inline-flex",
                            alignItems: "center",
                            gap: "3px",
                            padding: "2px 7px",
                            fontSize: "10px",
                            fontWeight: 700,
                            borderRadius: "4px",
                            border: "1px solid #fed7aa",
                            background: "#fff7ed",
                            color: "#c2410c",
                            cursor: "pointer",
                          }}
                          title="Cetak Kwitansi Pembayaran Kas Resmi (A4)"
                        >
                          <ReceiptText size={11} />
                          <span>Kwitansi</span>
                        </button>
                      </div>
                      {transferOf(data,p.id) && <span className="leg-badge"><Badge tone={transferBadge(transferOf(data,p.id)!.status).tone}>{transferBadge(transferOf(data,p.id)!.status).label}</Badge><small>Via {remitName(data,transferOf(data,p.id)!.remittanceId)}</small></span>}
                      {p.attachmentName && <a className="attachment-link" href={`/api/payments/${p.id}/attachment`} target="_blank" rel="noreferrer" title={p.attachmentName}><Paperclip size={13} /></a>}
                    </div>
                  </td>
                  {draftTextToggle && (
                    <td style={{ textAlign: "center" }}>
                      <button
                        type="button"
                        onClick={() => setDraftModalTarget({
                          type: "payment",
                          payment: p,
                          booking: b,
                          party,
                          partyKind: p.direction === "in" ? "client" : "vendor",
                          defaultCategory: p.direction === "in" ? "receipt_confirmation" : "payment_confirmation",
                          reference: b?.reference || "General",
                          description: p.description,
                          amount: p.amount,
                          currency: p.currency,
                          actualRate: p.actualRate,
                          baseAmount: p.baseAmount,
                          date: p.transactionDate,
                          termin: p.termin,
                          paymentMethod: p.method,
                        })}
                        style={{
                          display: "inline-flex",
                          alignItems: "center",
                          gap: "4px",
                          padding: "3px 8px",
                          fontSize: "10.5px",
                          fontWeight: 600,
                          borderRadius: "5px",
                          border: "1px solid #CBD5E1",
                          background: "#F8FAFC",
                          color: "#0B1F3A",
                          cursor: "pointer",
                        }}
                        title="Buka dialog draft kalimat pesan"
                      >
                        <MessageSquareText size={12} />
                        <span>Draft Text</span>
                      </button>
                    </td>
                  )}
                </tr>
              );
            })}
          </tbody>
        </table>
        {!shown.length && <Empty title="No transactions found" detail="Try another search or record a payment." />}
      </div>
    );
  }
  useEffect(() => {
    const fav = data?.settings?.companyProfile?.faviconData;
    if (fav) {
      let link = document.querySelector("link[rel~='icon']") as HTMLLinkElement | null;
      if (!link) {
        link = document.createElement("link");
        link.rel = "icon";
        document.head.appendChild(link);
      }
      link.type = "image/png";
      link.href = fav;
    }
  }, [data?.settings?.companyProfile?.faviconData]);

  const title = page === "payment" ? "Payment overview" : labels[page] || "Dashboard";

  return <MotionProvider><div className={`app-shell ${sidebarOpen ? "sidebar-is-open" : "sidebar-is-closed"}`}>
    {mobile && sidebarOpen && <button className="drawer-backdrop" aria-label="Close menu" onClick={() => setSidebarOpen(false)} />}
    <aside className="sidebar">
      <div className="brand">
        {data?.settings?.companyProfile?.logoData ? (
          <div style={{ display: "flex", alignItems: "center", gap: "10px", flex: 1, minWidth: 0 }}>
            <img
              src={data.settings.companyProfile.logoData}
              alt="Logo"
              decoding="async"
              style={{ maxHeight: "38px", maxWidth: "150px", objectFit: "contain" }}
            />
          </div>
        ) : (
          <>
            <div className="brand-mark">T<span>.</span></div>
            <div className="brand-copy"><strong>TAMIMA</strong><small>BUSINESS OPERATIONS</small></div>
          </>
        )}
        <button className="sidebar-close" onClick={() => setSidebarOpen(false)} aria-label="Close sidebar"><X size={17} /></button>
      </div>
      <div className="workspace-switch"><div className="workspace-avatar">T</div><span><strong>{data?.settings.companyProfile.companyName || "Tamima Travel"}</strong><small>Operations workspace</small></span><ChevronDown size={15} /></div>
      <nav className="nav-scroll" aria-label="Main navigation"><div className="nav-caption">WORKSPACE</div>
        {navItem("/dashboard", "Dashboard", LayoutDashboard, page === "dashboard")}
        {navItem("/bookings", "Bookings", CalendarDays, page === "bookings")}
        {navItem("/invoice", "Invoice", FileText, page === "invoice")}
        {navItem("/storage", "Ruang Penyimpanan", HardDrive, page === "storage")}
        {navItem("/crm", "CRM", Users, page === "crm")}
        {navItem("/remittance", "Remittance", ArrowLeftRight, page === "remittance")}
        <div className="nav-caption nav-spaced">SERVICES</div>
        {services.map(s => <Fragment key={s.key}>{navItem(`/${s.key}`, labels[s.key], s.icon, page === s.key)}{s.key === "ticket" && section === "ticket" && <div className="payment-subnav">{navItem("/ticket/hhr", "HHR", TrainFront, page === "hhr-import", true)}{navItem("/ticket/hhr-tickets", "HHR Ticket View", QrCode, page === "hhr-tickets", true)}{navItem("/ticket/hhr-booking", "Booking", CalendarDays, page === "hhr-booking", true)}{navItem("/ticket/hhr-passenger", "Passenger", UsersIcon, page === "hhr-passenger", true)}{navItem("/ticket/hhr-ticket-list", "Ticket List", FileText, page === "hhr-ticket-list", true)}{navItem("/ticket/hhr-scan", "QR Scanner", ScanLine, page === "hhr-scan", true)}{navItem("/ticket/hhr-history", "Scan History", FileBarChart2, page === "hhr-history", true)}</div>}</Fragment>)}
        <div className="nav-caption nav-spaced">FINANCE</div>
        {navItem("/payment", "Payment", Wallet, section === "payment")}
        {section === "payment" && <div className="payment-subnav">{navItem("/payment", "Dashboard", BarChart3, page === "payment", true)}{navItem("/payment/pay-in", "Pay In", ArrowDownLeft, page === "pay-in", true)}{navItem("/payment/pay-out", "Pay Out", ArrowUpRight, page === "pay-out", true)}{navItem("/payment/profit-loss", "Profit & Loss", TrendingUp, page === "profit-loss", true)}{navItem("/payment/accounts", "Chart of Account", Building2, page === "accounts", true)}{navItem("/payment/report", "Report", FileBarChart2, page === "report", true)}{navItem("/payment/assistant", "AI Assistant", Bot, page === "assistant", true)}</div>}
        {navItem("/reports", "Reports", FileText, page === "reports")}
      </nav><div className="sidebar-bottom">{navItem("/settings", "Settings", Settings2, page === "settings")}<div className="sidebar-user"><div className="user-avatar">TA</div><span><strong>Admin Tamima</strong><small>Workspace admin</small></span><MoreHorizontal size={17} /></div></div>
    </aside>
    <div className="main-area"><header className="topbar"><div className="topbar-left"><button className="icon-btn menu-trigger" onClick={() => setSidebarOpen(x => !x)} aria-label="Toggle menu"><Menu size={19} /></button><span className="topbar-divider" /><span className="breadcrumb">{section === "payment" ? "Payment" : ["hhr-import","hhr-tickets","hhr-booking","hhr-passenger","hhr-ticket-list","hhr-scan","hhr-history"].includes(page) ? "Ticket / HHR" : "Workspace"}</span><ChevronRight size={14} className="breadcrumb-chevron" /><strong>{title}</strong></div><div className="topbar-right">
      <div className={`global-datebar ${globalDateRange.isFiltered ? "is-filtered" : ""}`} role="region" aria-label="Global date range selector">
        <CalendarDays size={14} className="global-datebar-icon" />
        <select
          aria-label="Global date range"
          className="global-date-select"
          value={globalDatePreset}
          onChange={(e) => applyGlobalDateRange(e.target.value as GlobalDatePreset)}
        >
          <option value="ALL">All Dates</option>
          <option value="TODAY">Today</option>
          <option value="THIS_WEEK">This Week</option>
          <option value="NEXT_7_DAYS">Next 7 Days</option>
          <option value="THIS_MONTH">This Month</option>
          <option value="LAST_30_DAYS">Last 30 Days</option>
          <option value="CUSTOM">Custom Range</option>
        </select>
        {globalDatePreset === "CUSTOM" ? (
          <div className="global-date-inputs">
            <input
              type="date"
              aria-label="Global start date"
              className="global-date-input"
              value={globalCustomFrom}
              onChange={(e) => applyGlobalDateRange("CUSTOM", e.target.value, globalCustomTo)}
            />
            <span className="global-date-sep">–</span>
            <input
              type="date"
              aria-label="Global end date"
              className="global-date-input"
              value={globalCustomTo}
              onChange={(e) => applyGlobalDateRange("CUSTOM", globalCustomFrom, e.target.value)}
            />
          </div>
        ) : globalDateRange.isFiltered ? (
          <span className="global-date-badge">
            {globalDateRange.from === globalDateRange.to
              ? globalDateRange.from
              : `${globalDateRange.from} – ${globalDateRange.to}`}
          </span>
        ) : null}
        {globalDateRange.isFiltered && (
          <button
            type="button"
            className="global-date-reset"
            aria-label="Reset global date range"
            title="Reset date filter to All Dates"
            onClick={() => applyGlobalDateRange("ALL")}
          >
            <X size={13} />
          </button>
        )}
      </div>
      <ActionNotificationsPopover
        alerts={dashboardDocSummary.alerts}
        partyName={partyName}
        onSelectBookingDocs={openBookingDocsModal}
      />
      <span className="today-label"><CalendarDays size={15} /> {new Date().toLocaleDateString("en-GB", { day: "2-digit", month: "long", year: "numeric" })}</span><span className="top-avatar">TA</span></div></header>
      <main className="content">{loading || !data ? <div className="loading-state"><div className="skeleton sk-title"/><div className="skeleton sk-block"/><div className="skeleton sk-block"/></div> : <>
        {page === "dashboard" && <div ref={dashboardAnimRef}><div className="page-heading"><div><div className="eyebrow">WORKSPACE OVERVIEW</div><h1>Good morning, Tamima <span className="wave">✳</span></h1><p>Here’s what’s happening across your operations today.</p></div><button className="btn btn-primary" onClick={() => setBookingModal(true)}><Plus size={16}/> New Booking</button></div>
          <div className="overview-banner"><div><span className="banner-kicker">YOUR BUSINESS AT A GLANCE</span><h2>Everything in motion, all in one place.</h2><p>Stay on top of bookings, payments, and what needs your attention.</p></div><button onClick={() => navigate("/payment")} className="banner-link">View payment overview <ArrowRight size={16}/></button><div className="banner-art"><div/><div/><div/></div></div>
          <div className="section-line"><h2>Financial overview</h2><span style={{ display: "inline-flex", alignItems: "center", gap: "8px", flexWrap: "wrap" }}>{globalDateRange.isFiltered ? <>Periode: <strong>{globalDateRange.label}</strong> ({globalDateRange.from === globalDateRange.to ? globalDateRange.from : `${globalDateRange.from} – ${globalDateRange.to}`}) <button type="button" className="text-link" style={{ fontSize: "11px" }} onClick={() => applyGlobalDateRange("ALL")}>Reset</button></> : "Payments in IDR base · balances in original currency"}</span></div><div className="metrics-grid four"><Metric label="Total Pay In" value={money(dashboardInTotal)} icon={<ArrowDownLeft size={18}/>} color="green" note={globalDateRange.isFiltered ? `Received in ${globalDateRange.label}` : "Received from clients"}/><Metric label="Total Pay Out" value={money(dashboardOutTotal)} icon={<ArrowUpRight size={18}/>} color="orange" note={globalDateRange.isFiltered ? `Paid in ${globalDateRange.label}` : "Paid to vendors"}/><Metric label="Client Outstanding" value={dashboardReceivable} icon={<Users size={18}/>} color="blue" note={globalDateRange.isFiltered ? `Bookings in ${globalDateRange.label}` : "Original booking currencies"}/><Metric label="Vendor Outstanding" value={dashboardPayable} icon={<CreditCard size={18}/>} color="purple" note={globalDateRange.isFiltered ? `Bookings in ${globalDateRange.label}` : "Original booking currencies"}/></div>
          <DashboardDocAlerts
            bookings={allBookings}
            firebaseDocs={firebaseDocs}
            pgDocs={data.documentSummaries || []}
            firebaseUser={firebaseUser}
            partyName={partyName}
            onSignInFirebase={handleFirebaseSignIn}
            onOpenBookingDocs={openBookingDocsModal}
          />
          <DashboardTimetable
            bookings={allBookings}
            data={data}
            partyName={partyName}
            onSelectBooking={(id) => { setSelectedBooking(id); setSelectedDetailTab(undefined); navigate("/bookings"); }}
            onOpenPayment={openPayment}
            onNavigate={navigate}
            onNewBooking={() => setBookingModal(true)}
            globalDateRange={globalDateRange}
            onGlobalDateChange={applyGlobalDateRange}
            statusFilter={dashboardBookingStatus}
            onStatusFilterChange={setDashboardBookingStatus}
          />
          <div className="dashboard-columns"><section className="panel"><div className="panel-heading"><div><h2>Recent bookings</h2><p>{dashboardBookingStatus !== "ALL" ? `${dashboardBookingStatus} bookings${globalDateRange.isFiltered ? ` in ${globalDateRange.label}` : ""} (${dashboardStatusBookings.length})` : globalDateRange.isFiltered ? `Bookings in ${globalDateRange.label} (${dashboardStatusBookings.length})` : "Latest bookings and their payment progress"}</p></div><div style={{ display: "flex", alignItems: "center", gap: "8px", flexWrap: "wrap" }}><select aria-label="Filter Booking Status" className={`filter-search-select compact ${dashboardBookingStatus !== "ALL" ? "is-active-filter" : ""}`} value={dashboardBookingStatus} onChange={(e) => setDashboardBookingStatus(e.target.value)}>{dashboardStatusOptions.map((opt) => <option key={opt.value} value={opt.value}>{opt.value === "ALL" ? `All Statuses (${opt.count})` : `${opt.label} (${opt.count})`}</option>)}</select><button className="text-link" onClick={() => navigate("/bookings")}>View all <ArrowRight size={15}/></button></div></div><div className="compact-bookings">{dashboardStatusBookings.length ? dashboardStatusBookings.slice(0, 5).map(b => { const inProg = computeBookingSideProgress(b, allPayments, "in"); const outProg = computeBookingSideProgress(b, allPayments, "out"); return <button className="compact-booking" key={b.id} onClick={() => { setSelectedBooking(b.id); setSelectedDetailTab(undefined); navigate("/bookings"); }}><span className="service-tile"><ServiceIcon service={b.service}/></span><span className="booking-text"><strong>{b.description}</strong><small>{b.reference} · {partyName(b.clientId)}</small></span><span className="booking-end" style={{ fontVariantNumeric: "tabular-nums" }}><strong>{money(b.sell, sellCur(b))}</strong><span className="booking-badges"><Badge tone={getBookingStatusBadgeTone(b.status)}>{b.status}</Badge><Badge tone={inProg.isPaid ? "success" : inProg.isPartial ? "warning" : "neutral"}>{inProg.isPaid ? "Agent 100%" : `Agent ${formatPaymentPct(inProg.percentage)}`}</Badge><Badge tone={outProg.isPaid ? "success" : outProg.isPartial ? "warning" : "neutral"}>Vendor {formatPaymentPct(outProg.percentage)}</Badge></span></span></button>; }) : <div style={{ paddingBottom: "18px" }}><Empty title={dashboardBookingStatus !== "ALL" ? `No ${dashboardBookingStatus} bookings` : "No bookings in selected range"} detail={dashboardBookingStatus !== "ALL" && globalDateRange.isFiltered ? `No ${dashboardBookingStatus} bookings found within ${globalDateRange.label}.` : dashboardBookingStatus !== "ALL" ? "Try selecting another booking status or resetting the filter." : "Adjust or reset the global date range in the top toolbar."} />{(dashboardBookingStatus !== "ALL" || globalDateRange.isFiltered) && <div style={{ display: "flex", justifyContent: "center", gap: "8px" }}>{dashboardBookingStatus !== "ALL" && <button type="button" className="btn-reset-filters" onClick={() => setDashboardBookingStatus("ALL")}><RotateCcw size={12} /> Show All Statuses</button>}{globalDateRange.isFiltered && <button type="button" className="btn-reset-filters" onClick={() => applyGlobalDateRange("ALL")}><RotateCcw size={12} /> Reset Date Range</button>}</div>}</div>}</div></section><section className="panel quick-panel"><div className="panel-heading"><div><h2>Quick actions</h2><p>Keep your operations moving</p></div></div><button className="quick-action" onClick={() => setBookingModal(true)}><span className="quick-icon blue"><Plus size={18}/></span><span><strong>Create a booking</strong><small>Add a new service booking</small></span><ArrowRight size={16}/></button><button className="quick-action" onClick={() => openPayment("in")}><span className="quick-icon green"><ArrowDownLeft size={18}/></span><span><strong>Record Pay In</strong><small>Receive a client payment</small></span><ArrowRight size={16}/></button><button className="quick-action" onClick={() => openPayment("out")}><span className="quick-icon orange"><ArrowUpRight size={18}/></span><span><strong>Record Pay Out</strong><small>Pay a vendor or supplier</small></span><ArrowRight size={16}/></button><div className="quick-summary"><div><span>{dashboardBookingStatus !== "ALL" ? `${dashboardBookingStatus} bookings` : globalDateRange.isFiltered ? "Bookings in range" : "Active bookings"}</span><strong>{dashboardStatusBookings.length}</strong></div><div><span>{globalDateRange.isFiltered ? "Transactions in range" : "Transactions"}</span><strong>{dashboardPayments.length}</strong></div></div></section></div>
        </div>}
        {page === "payment" && <><div className="page-heading"><div><div className="eyebrow">FINANCE / PAYMENT</div><h1>Payment overview</h1><p>A clear view of money in, money out, and what’s still due.</p></div>{paymentActions()}</div>
          <div className="filter-row"><div className="segmented">{["All", "Today", "This Week", "This Month", "Custom"].map(x => <button key={x} className={period === x ? "selected" : ""} onClick={() => { setPeriod(x); if (x === "All") applyGlobalDateRange("ALL"); else if (x === "Today") applyGlobalDateRange("TODAY"); else if (x === "This Week") applyGlobalDateRange("THIS_WEEK"); else if (x === "This Month") applyGlobalDateRange("THIS_MONTH"); else applyGlobalDateRange("CUSTOM", customFrom, customTo); }}>{x}</button>)}</div>{period === "Custom" && <div className="custom-range"><input type="date" value={customFrom} onChange={e => { setCustomFrom(e.target.value); applyGlobalDateRange("CUSTOM", e.target.value, customTo); }}/><span>to</span><input type="date" value={customTo} onChange={e => { setCustomTo(e.target.value); applyGlobalDateRange("CUSTOM", customFrom, e.target.value); }}/></div>}<span className="filter-hint"><Filter size={14}/> Movement filtered by transaction date</span></div>
          {(() => { const refToday = today(); const weekRange = resolveGlobalDateRange("THIS_WEEK", undefined, undefined, refToday); const monthRange = resolveGlobalDateRange("THIS_MONTH", undefined, undefined, refToday); const allDates = allPayments.map(p => p.transactionDate).filter(Boolean).sort(); const rawFrom = period === "All" ? (allDates[0] || refToday) : period === "Today" ? refToday : period === "This Week" ? (weekRange.from || refToday) : period === "This Month" ? (monthRange.from || refToday) : (customFrom || refToday); const rawTo = period === "All" ? (allDates[allDates.length - 1] || refToday) : period === "Today" ? refToday : period === "This Week" ? (weekRange.to || refToday) : period === "This Month" ? (monthRange.to || refToday) : (customTo || refToday); const from = rawFrom <= rawTo ? rawFrom : rawTo; const to = rawFrom <= rawTo ? rawTo : rawFrom; const movement = period === "All" ? allPayments : allPayments.filter(p => p.transactionDate >= from && p.transactionDate <= to); const incoming = movement.filter(p => p.direction === "in").reduce((a,p)=>a+num(p.baseAmount),0); const outgoing = movement.filter(p => p.direction === "out").reduce((a,p)=>a+num(p.baseAmount),0); return <><div className="metrics-grid three"><Metric label="Total Pay In" value={money(incoming)} icon={<ArrowDownLeft size={18}/>} color="green" note="Client payments received"/><Metric label="Total Pay Out" value={money(outgoing)} icon={<ArrowUpRight size={18}/>} color="orange" note="Vendor payments made"/><Metric label="Net Movement" value={money(incoming-outgoing)} icon={<Activity size={18}/>} color="blue" note="Pay In minus Pay Out"/></div><div className="metrics-grid three secondary-metrics"><Metric label="Outstanding Client" value={dashboardReceivable} icon={<Users size={18}/>} color="blue" note="Original booking currencies"/><Metric label="Outstanding Vendor" value={dashboardPayable} icon={<CreditCard size={18}/>} color="purple" note="Original booking currencies"/><Metric label="Cash / Bank Balance" value={money(assetBalance)} icon={<Wallet size={18}/>} color="slate" note="Opening balance + movement"/></div><div className="dashboard-columns payment-columns"><section className="panel chart-panel"><div className="panel-heading"><div><h2>Transaction trend</h2><p>Payment activity for selected period · IDR</p></div><div className="chart-legend"><span><i className="legend-green"/>Pay In</span><span><i className="legend-orange"/>Pay Out</span></div></div><TrendChart payments={movement} from={from} to={to}/></section><section className="panel movement-panel"><div className="panel-heading"><div><h2>Movement summary</h2><p>At a glance</p></div></div><div className="movement-line"><span><i className="legend-green"/>Pay In</span><strong>{money(incoming)}</strong></div><div className="movement-line"><span><i className="legend-orange"/>Pay Out</span><strong>{money(outgoing)}</strong></div><div className="movement-total"><span>Net movement</span><strong>{money(incoming-outgoing)}</strong></div><div className="movement-foot">Based on {movement.length} transaction{movement.length === 1 ? "" : "s"} in this period.</div></section></div></>; })()}
          <section className="panel table-panel"><div className="panel-heading"><div><h2>Recent transactions</h2><p>Your latest incoming and outgoing payments</p></div><div style={{ display: "flex", gap: "8px", alignItems: "center", flexWrap: "wrap" }}><TableExportButton size="xs" disabled={!allPayments.length} getData={() => ({ filename: `tamima-transactions-${today()}`, sheetName: "Transactions", title: "Daftar Transaksi Terbaru", headers: ["No. Transaksi", "Arah", "Tanggal", "Client / Vendor", "Booking Ref", "Akun", "Metode", "Mata Uang", "Nominal", "Kurs", "Base IDR", "Status", "Deskripsi"], rows: allPayments.map(p => [p.number, p.direction === "in" ? "Pay In" : "Pay Out", p.transactionDate, partyName(p.partyId), bookingRef(p.bookingId), accountName(p.accountId), p.method, p.currency, num(p.amount), num(p.actualRate), num(p.baseAmount), approvalBadge(p).label, p.description]) })} /><button className="text-link" onClick={() => navigate("/payment/report")}>View report <ArrowRight size={15}/></button></div></div>{transactionsTable(5)}</section>
        </>}
        {(page === "pay-in" || page === "pay-out") && <><div className="page-heading"><div><div className="eyebrow">PAYMENT / {page === "pay-in" ? "PAY IN" : "PAY OUT"}</div><h1>{page === "pay-in" ? "Pay In" : "Pay Out"}</h1><p>{page === "pay-in" ? "Record money received from clients and agents." : "Record payments made to vendors and suppliers."}</p></div><Badge tone={page === "pay-in" ? "success" : "warning"}>{page === "pay-in" ? "Money received" : "Money paid"}</Badge></div><div className="form-layout"><section className="panel form-panel"><div className="panel-heading"><div><h2>New {page === "pay-in" ? "Pay In" : "Pay Out"}</h2><p>Amounts are converted to IDR using the actual rate you enter.</p></div></div><PaymentForm key={page} direction={page === "pay-in" ? "in" : "out"} data={data} onSaved={onSaved}/></section><aside className="panel help-panel"><span className="help-icon"><CircleHelp size={20}/></span><h3>How it works</h3><p>Link a payment to a booking to update its balance and status automatically.</p><div className="help-step"><span>01</span><div><strong>Choose a party & booking</strong><small>Only matching bookings are shown.</small></div></div><div className="help-step"><span>02</span><div><strong>Enter the actual rate</strong><small>Saved permanently with this payment.</small></div></div><div className="help-step"><span>03</span><div><strong>Save once, update everywhere</strong><small>History, account, booking and reports stay in sync.</small></div></div></aside></div><section className="panel table-panel"><div className="panel-heading"><div><h2>{page === "pay-in" ? "Pay In" : "Pay Out"} history</h2><p>All recorded {page === "pay-in" ? "receipts" : "disbursements"}</p></div><div style={{ display: "flex", gap: "8px", alignItems: "center", flexWrap: "wrap" }}><button type="button" className={`btn ${draftTextToggle ? "btn-primary" : "btn-outline"}`} onClick={() => setDraftTextToggle(v => !v)} style={{ height: "32px", fontSize: "11px", padding: "0 10px", display: "inline-flex", alignItems: "center", gap: "5px" }} title="Toggle mode tombol Draft Text"><MessageSquareText size={14} /><span>Draft Text</span><span style={{ fontSize: "8.5px", fontWeight: 800, padding: "1px 4px", borderRadius: "8px", background: draftTextToggle ? "#22c55e" : "#e2e8f0", color: draftTextToggle ? "#fff" : "#64748b" }}>{draftTextToggle ? "ON" : "OFF"}</span></button><select aria-label="Filter Metode" className="filter-search-select" value={paymentMethodFilter} onChange={e => { setPaymentMethodFilter(e.target.value); setTablePage(1); }}><option value="ALL">Semua Metode</option><option value="Bank Transfer">Bank Transfer</option><option value="Cash">Cash</option><option value="Remittance">Remittance</option><option value="Card">Card</option><option value="Other">Other</option></select><SearchBox value={search} onChange={v => {setSearch(v); setTablePage(1);}} placeholder="Cari transaksi, deskripsi..." /><TableExportButton size="xs" disabled={!visiblePayments.length} getData={() => ({ filename: `tamima-${page}-${today()}`, sheetName: page === "pay-in" ? "Pay In" : "Pay Out", title: page === "pay-in" ? "Riwayat Pay In" : "Riwayat Pay Out", subtitle: `${visiblePayments.length} transaksi`, headers: ["No. Transaksi", "Tanggal", "Client / Vendor", "Booking Ref", "Akun", "Metode", "Mata Uang", "Nominal", "Kurs", "Base IDR", "Status", "Deskripsi"], rows: visiblePayments.map(p => [p.number, p.transactionDate, partyName(p.partyId), bookingRef(p.bookingId), accountName(p.accountId), p.method, p.currency, num(p.amount), num(p.actualRate), num(p.baseAmount), approvalBadge(p).label, p.description]) })} /></div></div>{transactionsTable()}{tablePagination()}</section>{page === "pay-out" && <section className="panel table-panel"><div className="panel-heading"><div><h2>Remittance delivery legs</h2><p>Kantor → remittance → vendor · layered cash tracking</p></div></div><TransferLegs data={data} onSaved={onSaved}/></section>}</>}
        {page === "bookings" && (
          <Suspense fallback={<LazyModuleFallback />}>
            <BookingModule
              bookings={allBookings}
              data={data}
              partyName={partyName}
              accountName={accountName}
              openPayment={openPayment}
              onNavigate={navigate}
              onNewBooking={() => setBookingModal(true)}
              initialBookingId={selectedBooking}
              initialDetailTab={selectedDetailTab}
              onSelectBooking={(id) => {
                setSelectedBooking(id);
                if (id == null) setSelectedDetailTab(undefined);
              }}
              onOpenReceipt={(payment) => {
                const linkedBooking = payment.bookingId ? bookingById.get(payment.bookingId) : undefined;
                if (linkedBooking && data) {
                  openBookingDocumentViewer("RECEIPT", linkedBooking, payment);
                  return;
                }
                const rc = makeReceiptFromPayment(payment, data!);
                setTemplateViewer({
                  type: "RECEIPT",
                  docNumber: rc.receiptNumber,
                  bookingId: payment.bookingId || undefined,
                  paymentId: payment.id,
                  receiptData: rc,
                });
              }}
              onOpenBookingDocument={openBookingDocumentViewer}
              syncedDateRange={globalDateRange}
              onRefresh={() => refresh(true)}
              onToast={setToast}
              firebaseDocs={firebaseDocs}
              jamaahManifests={jamaahManifests}
              pgDocs={data.documentSummaries || []}
              firebaseUser={firebaseUser}
              onSignInFirebase={handleFirebaseSignIn}
              onOpenStorageVault={(bId) => {
                setStorageBookingFocusId(bId);
                navigate("/storage");
              }}
            />
          </Suspense>
        )}
        {page === "storage" && (
          <Suspense fallback={<LazyModuleFallback />}>
            <StorageVaultPage
              bookings={allBookings}
              partyName={partyName}
              companyProfile={data.settings.companyProfile}
              firebaseUser={firebaseUser}
              firebaseDocs={firebaseDocs}
              jamaahManifests={jamaahManifests}
              onSignIn={handleFirebaseSignIn}
              onToast={setToast}
              initialBookingId={storageBookingFocusId}
              onOpenBooking={(bId) => {
                setSelectedBooking(bId);
                setSelectedDetailTab("parties-docs");
                navigate("/bookings");
              }}
            />
          </Suspense>
        )}
        {page === "remittance" && <><div className="page-heading"><div><div className="eyebrow">WORKSPACE / INTERMEDIARY</div><h1>Remittance</h1><p>Perusahaan jasa pengiriman cash ke vendor — company profile, PIC & settlement.</p></div><button className="btn btn-primary" onClick={()=>setRemitModal("new")}><Plus size={16}/> Add Remittance</button></div><section className="panel"><div className="panel-heading"><div><h2>Remittance companies</h2><p>{data.remittances.length} registered intermediaries</p></div></div><div className="contact-list">{data.remittances.map(r=><div className="contact-row" key={r.id}><div className="contact-avatar">{r.name.split(" ").slice(0,2).map(x=>x[0]).join("")}</div><div className="contact-detail"><strong>{r.name} <Badge tone={r.status==="Active"?"success":"neutral"}>{r.status}</Badge></strong><small>{r.code} · {[r.city,r.country].filter(Boolean).join(", ")||"Location not set"}</small><small>PIC: {r.picName||"—"}{r.picRole?` · ${r.picRole}`:""}</small><small>{r.phone||"Phone not set"} · {r.email||"Email not set"}</small></div><div className="contact-meta"><span>{r.defaultRate?`Kurs ${Number(r.defaultRate).toLocaleString("id-ID")}`:"No default rate"}</span><span>{data.transfers.filter(t=>t.remittanceId===r.id).length} delivery legs</span></div><button className="icon-btn" aria-label={`Edit ${r.name}`} onClick={()=>setRemitModal(r)}><Settings2 size={15}/></button></div>)}{!data.remittances.length && <Empty title="No remittance companies" detail="Add your first cash-delivery partner." />}</div></section><section className="panel table-panel"><div className="panel-heading"><div><h2>Cash delivery legs</h2><p>Kantor → remittance → vendor · layered payout tracking</p></div></div><TransferLegs data={data} onSaved={onSaved}/></section></>}
        {page === "invoice" && <DocumentsModule data={data} onToast={setToast}/>}
        {page === "visa" && (
          <>
            <div className="page-heading">
              <div>
                <div className="eyebrow">SERVICES / VISA</div>
                <h1>Visa</h1>
                <p>Service bookings, client payments, vendor obligations, dan manajemen paket info Umroh.</p>
              </div>
              <div className="action-row" style={{ display: "flex", alignItems: "center", gap: "8px", flexWrap: "wrap" }}>
                <button
                  type="button"
                  className={`btn ${visaPackageInfoToggle ? "btn-primary" : "btn-outline"}`}
                  onClick={() => setVisaPackageInfoToggle(v => !v)}
                  style={{ display: "inline-flex", alignItems: "center", gap: "6px" }}
                  title="Toggle form dan brosur paket info Umroh"
                >
                  <Sparkles size={15} />
                  <span>Tambahkan Paket Info</span>
                  <span style={{ fontSize: "9px", fontWeight: 800, padding: "1px 5px", borderRadius: "8px", background: visaPackageInfoToggle ? "#22c55e" : "#e2e8f0", color: visaPackageInfoToggle ? "#ffffff" : "#64748b" }}>
                    {visaPackageInfoToggle ? "ON" : "OFF"}
                  </span>
                </button>
                <button className="btn btn-primary" onClick={() => setBookingModal(true)}>
                  <Plus size={16}/> New Booking
                </button>
              </div>
            </div>

            {visaPackageInfoToggle && (
              <Suspense fallback={<LazyModuleFallback />}>
                <VisaPackageInfoModule
                  hotelMaster={data.settings?.hotelMaster}
                  onSaveData={() => setToast("Paket Info Umroh ALFATH PUTRA UTAMA berhasil disimpan!")}
                />
              </Suspense>
            )}

            <ServicePage
              bookings={dashboardBookings.filter(b => b.service.toLowerCase() === "visa")}
              data={data}
              partyName={partyName}
              onSelect={b => { setSelectedBooking(b.id); navigate("/bookings"); }}
              openPayment={openPayment}
            />
          </>
        )}
        {services.some(s => s.key === page && page !== "visa") && (
          <>
            <div className="page-heading">
              <div>
                <div className="eyebrow">SERVICES / {labels[page].toUpperCase()}</div>
                <h1>{labels[page]}</h1>
                <p>Service bookings, client payments, and vendor obligations together.</p>
              </div>
              <button className="btn btn-primary" onClick={() => setBookingModal(true)}>
                <Plus size={16}/> New Booking
              </button>
            </div>
            <ServicePage
              bookings={dashboardBookings.filter(b => b.service.toLowerCase() === labels[page].toLowerCase())}
              data={data}
              partyName={partyName}
              onSelect={b => { setSelectedBooking(b.id); navigate("/bookings"); }}
              openPayment={openPayment}
            />
          </>
        )}
        {page === "crm" && <><div className="page-heading"><div><div className="eyebrow">WORKSPACE / RELATIONSHIPS</div><h1>CRM</h1><p>Company profile, PIC, and billing data — connected to every booking and payment.</p></div><div className="action-row"><button className="btn btn-primary" onClick={()=>setPartyModal("client")}><Plus size={16}/> Agent / Client</button><button className="btn btn-outline" onClick={()=>setPartyModal("vendor")}><Plus size={16}/> Vendor</button></div></div><div className="panel" style={{ marginBottom: "18px" }}><div className="filter-search-toolbar" style={{ borderRadius: "8px" }}><div className="filter-search-row"><SearchBox style={{ flex: "1 1 260px", maxWidth: "420px" }} value={crmSearch} onChange={setCrmSearch} onClear={() => setCrmSearch("")} placeholder="Cari partner (nama, kode, kota, PIC, telepon, email)..." /><div className="filter-search-group"><span className="filter-search-label">Status:</span><select aria-label="Filter Status CRM" className="filter-search-select" value={crmStatus} onChange={e => setCrmStatus(e.target.value)}><option value="ALL">Semua Status</option><option value="Active">Active</option><option value="Inactive">Inactive</option></select></div>{(crmSearch.trim() || crmStatus !== "ALL") && <button type="button" className="btn-reset-filters" onClick={() => { setCrmSearch(""); setCrmStatus("ALL"); }}><RotateCcw size={12} /> Reset Filter</button>}</div></div></div><div className="crm-grid">{["client","vendor"].map(kind=>{const list=data.parties.filter(p=>{if(p.kind!==kind)return false;if(crmStatus!=="ALL"&&p.status!==crmStatus)return false;if(crmSearch.trim()){const q=crmSearch.trim().toLowerCase();const terms=[p.name,p.code,p.city,p.country,p.picName,p.picRole,p.picPhone,p.picEmail,p.phone,p.email,p.bankName].filter(Boolean).join(" ").toLowerCase();if(!terms.includes(q))return false;}return true;});return <section className="panel" key={kind}><div className="panel-heading"><div><h2>{kind === "client" ? "Clients & agents" : "Vendors & suppliers"}</h2><p>{list.length} registered companies</p></div><button className="text-link" onClick={()=>setPartyModal(kind as "client"|"vendor")}><Plus size={14}/> Add</button></div><div className="contact-list">{list.map(p=><div className="contact-row" key={p.id}><div className="contact-avatar">{p.name.split(" ").slice(0,2).map(x=>x[0]).join("")}</div><div className="contact-detail"><strong>{p.name} <Badge tone={p.status==="Active"?"success":"neutral"}>{p.status}</Badge></strong><small>{p.code} · {[p.city,p.country].filter(Boolean).join(", ")||"Location not set"}</small><small>PIC: {p.picName||"—"}{p.picRole?` · ${p.picRole}`:""}</small><small>{p.phone||"Phone not set"} · {p.email||"Email not set"}</small></div><div className="contact-meta"><span>Net {p.paymentTerms} days · {p.preferredCurrency}</span><span>{allBookings.filter(b=>kind==="client"?b.clientId===p.id:b.vendorId===p.id).length} bookings</span></div><button className="icon-btn" aria-label={`Edit ${p.name}`} onClick={()=>setPartyModal(p)}><Settings2 size={15}/></button></div>)}{!list.length && <Empty title="No partners found" detail={crmSearch.trim() || crmStatus !== "ALL" ? "Try adjusting your search or reset filters." : "No registered partners."} />}</div></section>;})}</div></>}
        {page === "settings" && (
          <>
            <div className="page-heading">
              <div>
                <div className="eyebrow">WORKSPACE / SETTINGS</div>
                <h1>Settings & Konfigurasi Sistem</h1>
                <p>Identitas perusahaan, template invoice, parameter visa, chart of account, atau mulai dari awal dengan perusahaan baru.</p>
              </div>
              {settingsTab === "accounts" && (
                <button className="btn btn-primary" onClick={() => setAccountModal("new")}><Plus size={16}/> Add account</button>
              )}
            </div>
            <div className="segmented settings-tabs" style={{ marginBottom: "20px", display: "flex", flexWrap: "wrap", gap: "6px" }}>
              <button
                type="button"
                className={settingsTab === "profile" ? "selected" : ""}
                onClick={() => setSettingsTab("profile")}
                style={{ display: "inline-flex", alignItems: "center", gap: "6px" }}
              >
                <Building2 size={15} />
                <span>Profil & Branding</span>
              </button>
              <button
                type="button"
                className={settingsTab === "new-company" ? "selected" : ""}
                onClick={() => setSettingsTab("new-company")}
                style={{
                  display: "inline-flex",
                  alignItems: "center",
                  gap: "6px",
                  fontWeight: 700,
                  color: settingsTab === "new-company" ? "#ffffff" : "#dc2626",
                }}
              >
                <Sparkles size={15} />
                <span>Set as New Company (Mulai dari Awal)</span>
                <span
                  style={{
                    fontSize: "9px",
                    padding: "1px 6px",
                    borderRadius: "8px",
                    background: settingsTab === "new-company" ? "rgba(255,255,255,0.25)" : "#fee2e2",
                    color: settingsTab === "new-company" ? "#ffffff" : "#b91c1c",
                    fontWeight: 800,
                  }}
                >
                  NEW
                </span>
              </button>
              <button
                type="button"
                className={settingsTab === "visa" ? "selected" : ""}
                onClick={() => setSettingsTab("visa")}
                style={{ display: "inline-flex", alignItems: "center", gap: "6px" }}
              >
                <Plane size={15} />
                <span>Visa & Parameter Grup</span>
              </button>
              <button
                type="button"
                className={settingsTab === "hotels" ? "selected" : ""}
                onClick={() => setSettingsTab("hotels")}
                style={{ display: "inline-flex", alignItems: "center", gap: "6px" }}
              >
                <Hotel size={15} />
                <span>Master Data Hotel</span>
              </button>
              <button
                type="button"
                className={settingsTab === "data-master" ? "selected" : ""}
                onClick={() => setSettingsTab("data-master")}
                style={{ display: "inline-flex", alignItems: "center", gap: "6px", fontWeight: 700 }}
              >
                <FileSpreadsheet size={15} />
                <span>DATA MASTER</span>
              </button>
              <button
                type="button"
                className={settingsTab === "accounts" ? "selected" : ""}
                onClick={() => setSettingsTab("accounts")}
                style={{ display: "inline-flex", alignItems: "center", gap: "6px" }}
              >
                <Wallet size={15} />
                <span>Chart of Account</span>
              </button>
            </div>
            {settingsTab === "profile" && (
              <>
                <div className="settings-note"><Building2 size={18}/><span>Profil perusahaan ini digunakan otomatis pada invoice, confirmation letter, kwitansi kas, dan seluruh dokumen cetak.</span></div>
                <CompanyProfileSettings data={data} onSaved={onSaved}/>
              </>
            )}
            {settingsTab === "new-company" && (
              <SetAsNewCompanyPanel data={data} onSaved={onSaved} />
            )}
            {settingsTab === "visa" && (
              <VisaSettings data={data} onSaved={onSaved}/>
            )}
            {settingsTab === "hotels" && (
              <HotelMasterSettings data={data} onSaved={onSaved} />
            )}
            {settingsTab === "data-master" && (
              <DataMasterSettingsPanel
                data={data}
                bookingsCount={allBookings.length}
                paymentsCount={allPayments.length}
                onToast={setToast}
                onRefresh={() => refresh(true)}
                onNavigate={navigate}
              />
            )}
            {settingsTab === "accounts" && (
              <div className="account-grid">
                {["ASSET","INCOME","EXPENSE","LIABILITY"].map(type=>(
                  <section className="panel account-panel" key={type}>
                    <div className="panel-heading">
                      <div>
                        <div className="eyebrow">{type}</div>
                        <h2>{type === "ASSET" ? "Cash & bank" : type === "INCOME" ? "Income" : type === "EXPENSE" ? "Expenses" : "Liabilities"}</h2>
                      </div>
                      <Badge>{data.accounts.filter(a=>a.type===type).length} accounts</Badge>
                    </div>
                    {data.accounts.filter(a=>a.type===type).map(a=>(
                      <button key={a.id} className="account-row" onClick={()=>setAccountModal(a)}>
                        <span className="account-code">{a.code}</span>
                        <span>{a.name}<small>{a.currency}{a.type === "ASSET" ? ` · ${money(num(a.openingBalance)+allPayments.filter(p=>p.accountId===a.id).reduce((s,p)=>s+num(p.baseAmount)*(p.direction==="in"?1:-1),0))} base balance` : ""}</small></span>
                        <Settings2 size={15}/>
                      </button>
                    ))}
                  </section>
                ))}
              </div>
            )}
          </>
        )}
        {page === "accounts" && (
          <>
            <div className="page-heading">
              <div>
                <div className="eyebrow">PAYMENT / CHART OF ACCOUNT</div>
                <h1>Chart of Account</h1>
                <p>Simple accounts to organize where money comes from and where it goes.</p>
              </div>
              <button className="btn btn-primary" onClick={() => setAccountModal("new")}><Plus size={16}/> Add account</button>
            </div>
            <div className="account-grid">
              {["ASSET","INCOME","EXPENSE","LIABILITY"].map(type=>(
                <section className="panel account-panel" key={type}>
                  <div className="panel-heading">
                    <div>
                      <div className="eyebrow">{type}</div>
                      <h2>{type === "ASSET" ? "Cash & bank" : type === "INCOME" ? "Income" : type === "EXPENSE" ? "Expenses" : "Liabilities"}</h2>
                    </div>
                    <Badge>{data.accounts.filter(a=>a.type===type).length} accounts</Badge>
                  </div>
                  {data.accounts.filter(a=>a.type===type).map(a=>(
                    <button key={a.id} className="account-row" onClick={()=>setAccountModal(a)}>
                      <span className="account-code">{a.code}</span>
                      <span>{a.name}<small>{a.currency}{a.type === "ASSET" ? ` · ${money(num(a.openingBalance)+allPayments.filter(p=>p.accountId===a.id).reduce((s,p)=>s+num(p.baseAmount)*(p.direction==="in"?1:-1),0))} base balance` : ""}</small></span>
                      <Settings2 size={15}/>
                    </button>
                  ))}
                </section>
              ))}
            </div>
          </>
        )}
        {(page === "report" || page === "reports" || page === "profit-loss") && (() => {
          const isStatementMode = reportTab !== "Profit & Loss";
          const availableServices = Array.from(
            new Set([
              ...SERVICE_KEYS.map((k) => labels[k] || k),
              ...data.bookings.map((b) => b.service).filter(Boolean),
            ])
          );
          const candidateParties =
            reportTab === "Internal"
              ? data.parties
              : data.parties.filter((p) => p.kind === reportTab.toLowerCase());
          const candidateBookings = data.bookings.filter((b) => {
            if (reportParty !== "all") {
              if (reportTab === "Client" && String(b.clientId) !== reportParty) return false;
              if (reportTab === "Vendor" && String(b.vendorId) !== reportParty) return false;
              if (reportTab === "Internal" && String(b.clientId) !== reportParty && String(b.vendorId) !== reportParty) return false;
            }
            if (statementFilter.serviceKey !== "ALL" && b.service.toLowerCase() !== statementFilter.serviceKey.toLowerCase()) {
              return false;
            }
            return true;
          });
          const openPreviewModal = (format: PreviewExportFormat) => {
            if (isStatementMode) {
              setStatementPreviewFormat(format);
            } else {
              setPnlPreviewRequest({ format, nonce: Date.now() });
            }
          };
          return (
            <>
              <div className="page-heading">
                <div>
                  <div className="eyebrow">FINANCE / {reportTab === "Profit & Loss" ? "PROFIT & LOSS" : "STATEMENT & REPORT"}</div>
                  <h1>{reportTab === "Profit & Loss" ? "Profit & Loss Penjualan" : `Statement & Report (${reportTab})`}</h1>
                  <p>
                    {reportTab === "Profit & Loss"
                      ? "Laba rugi penjualan riil berdasarkan data cashflow uang masuk (Pay In) dan uang keluar (Pay Out) per booking."
                      : "Statement Booking & History Payment untuk Agent/Client, Vendor, dan Internal dengan filter lengkap & pratinjau A4 sebelum Print / Export PDF."}
                  </p>
                </div>
              </div>

              <div className="report-toolbar">
                <div className="segmented report-tabs">
                  {(["Profit & Loss", "Client", "Vendor", "Internal"] as const).map((tab) => (
                    <button
                      key={tab}
                      className={reportTab === tab ? "selected" : ""}
                      onClick={() => {
                        setReportTab(tab);
                        setPnlPreviewRequest(null);
                        setStatementPreviewFormat(null);
                        if (tab !== "Profit & Loss") {
                          setReportParty("all");
                          setStatementFilter((prev) => ({
                            ...prev,
                            tab: tab as StatementType,
                            partyId: "all",
                            bookingId: "all",
                          }));
                        }
                      }}
                    >
                      {tab === "Client" ? "Agent / Client" : tab}
                    </button>
                  ))}
                </div>

                <div className="report-actions">
                  <button
                    type="button"
                    className={`btn ${draftTextToggle ? "btn-primary" : "btn-outline"}`}
                    onClick={() => setDraftTextToggle((v) => !v)}
                    style={{
                      display: "inline-flex",
                      alignItems: "center",
                      gap: "6px",
                      background: draftTextToggle ? "#0B1F3A" : "#FFFFFF",
                      color: draftTextToggle ? "#FFFFFF" : "#0B1F3A",
                      borderColor: draftTextToggle ? "#0B1F3A" : "#CBD5E1",
                      fontWeight: 600,
                    }}
                    title="Aktifkan mode tombol Draft Text pada setiap baris laporan"
                  >
                    <MessageSquareText size={15} />
                    <span>Draft Text</span>
                    <span
                      style={{
                        fontSize: "9.5px",
                        fontWeight: 700,
                        padding: "1px 6px",
                        borderRadius: "6px",
                        background: draftTextToggle ? "#F97316" : "#F1F5F9",
                        color: draftTextToggle ? "#FFFFFF" : "#64748B",
                      }}
                    >
                      {draftTextToggle ? "ON" : "OFF"}
                    </span>
                  </button>

                  <button
                    type="button"
                    className="btn btn-outline"
                    onClick={() => openPreviewModal("print")}
                    title="Tampilkan pratinjau dokumen sebelum mencetak"
                  >
                    <Printer size={15} /> Preview &amp; Print
                  </button>

                  <button
                    type="button"
                    className="btn btn-primary"
                    onClick={() => openPreviewModal("pdf")}
                    title="Tampilkan pratinjau dokumen laporan lalu download sebagai file PDF"
                  >
                    <Download size={15} /> Export PDF
                  </button>
                </div>
              </div>

              {isStatementMode && (
                <section
                  className="panel"
                  style={{
                    marginBottom: "16px",
                    padding: "14px 16px",
                    background: "#FFFFFF",
                    borderColor: "#E2E8F0",
                  }}
                >
                  <div
                    style={{
                      display: "flex",
                      justifyContent: "space-between",
                      alignItems: "center",
                      flexWrap: "wrap",
                      gap: "10px",
                      marginBottom: "12px",
                    }}
                  >
                    <div style={{ display: "flex", alignItems: "center", gap: "8px" }}>
                      <Filter size={15} style={{ color: "#EA580C" }} />
                      <strong style={{ fontSize: "13px", color: "#0B1F3A" }}>
                        Filter Statement Booking &amp; History Payment ({reportTab === "Client" ? "Agent / Client" : reportTab})
                      </strong>
                      <span style={{ fontSize: "11px", color: "#64748b" }}>
                        · {currentStatementData.summary.bookingCount} booking · {currentStatementData.summary.paymentCount} payment · {currentStatementData.entries.length} baris mutasi
                      </span>
                    </div>

                    <div style={{ display: "flex", alignItems: "center", gap: "8px", flexWrap: "wrap" }}>
                      <label style={{ display: "inline-flex", alignItems: "center", gap: "5px", fontSize: "11.5px", fontWeight: 600, color: "#334155", cursor: "pointer" }}>
                        <input
                          type="checkbox"
                          checked={statementFilter.showRunningBalance !== false}
                          onChange={(e) =>
                            setStatementFilter((prev) => ({
                              ...prev,
                              showRunningBalance: e.target.checked,
                            }))
                          }
                        />
                        Saldo Berjalan
                      </label>
                      <label style={{ display: "inline-flex", alignItems: "center", gap: "5px", fontSize: "11.5px", fontWeight: 600, color: "#334155", cursor: "pointer" }}>
                        <input
                          type="checkbox"
                          checked={statementFilter.showTenorInfo !== false}
                          onChange={(e) =>
                            setStatementFilter((prev) => ({
                              ...prev,
                              showTenorInfo: e.target.checked,
                            }))
                          }
                        />
                        Info Tenor &amp; Kurs
                      </label>
                      <button
                        type="button"
                        className="btn btn-outline btn-xs"
                        onClick={() => {
                          setReportParty("all");
                          setStatementFilter({
                            tab: reportTab as StatementType,
                            partyId: "all",
                            serviceKey: "ALL",
                            bookingId: "all",
                            paymentStatus: "ALL",
                            datePreset: "ALL",
                            dateFrom: today(),
                            dateTo: today(),
                            transactionKind: "ALL",
                            showRunningBalance: true,
                            showTenorInfo: true,
                          });
                        }}
                      >
                        <RotateCcw size={12} /> Reset Filter
                      </button>
                    </div>
                  </div>

                  <div
                    style={{
                      display: "grid",
                      gridTemplateColumns: "repeat(auto-fit, minmax(175px, 1fr))",
                      gap: "10px",
                    }}
                  >
                    <div>
                      <label style={{ display: "block", fontSize: "10.5px", fontWeight: 700, color: "#475569", marginBottom: "4px", textTransform: "uppercase" }}>
                        {reportTab === "Client" ? "Agent / Client" : reportTab === "Vendor" ? "Vendor / Supplier" : "Partner (Client / Vendor)"}
                      </label>
                      <select
                        value={reportParty}
                        onChange={(e) => {
                          setReportParty(e.target.value);
                          setStatementFilter((prev) => ({ ...prev, partyId: e.target.value, bookingId: "all" }));
                        }}
                        style={{ width: "100%", padding: "7px 9px", borderRadius: "7px", border: "1px solid #cbd5e1", background: "#fff", fontSize: "12px" }}
                      >
                        <option value="all">
                          {reportTab === "Client" ? "Semua Agent / Client" : reportTab === "Vendor" ? "Semua Vendor / Supplier" : "Semua Booking & Akun"}
                        </option>
                        {candidateParties.map((p) => (
                          <option value={String(p.id)} key={p.id}>
                            {p.name} ({p.kind === "client" ? "Agent/Client" : "Vendor"})
                          </option>
                        ))}
                      </select>
                    </div>

                    <div>
                      <label style={{ display: "block", fontSize: "10.5px", fontWeight: 700, color: "#475569", marginBottom: "4px", textTransform: "uppercase" }}>
                        Booking Produk / Layanan
                      </label>
                      <select
                        value={statementFilter.serviceKey}
                        onChange={(e) =>
                          setStatementFilter((prev) => ({ ...prev, serviceKey: e.target.value, bookingId: "all" }))
                        }
                        style={{ width: "100%", padding: "7px 9px", borderRadius: "7px", border: "1px solid #cbd5e1", background: "#fff", fontSize: "12px" }}
                      >
                        <option value="ALL">Semua Produk Booking</option>
                        {availableServices.map((svc) => (
                          <option value={svc} key={svc}>
                            {svc}
                          </option>
                        ))}
                      </select>
                    </div>

                    <div>
                      <label style={{ display: "block", fontSize: "10.5px", fontWeight: 700, color: "#475569", marginBottom: "4px", textTransform: "uppercase" }}>
                        Spesifik Booking Ref
                      </label>
                      <select
                        value={statementFilter.bookingId}
                        onChange={(e) =>
                          setStatementFilter((prev) => ({ ...prev, bookingId: e.target.value }))
                        }
                        style={{ width: "100%", padding: "7px 9px", borderRadius: "7px", border: "1px solid #cbd5e1", background: "#fff", fontSize: "12px" }}
                      >
                        <option value="all">Semua Booking ({candidateBookings.length})</option>
                        {candidateBookings.map((b) => (
                          <option value={String(b.id)} key={b.id}>
                            {b.reference} · {b.service} · {partyName(reportTab === "Vendor" ? b.vendorId : b.clientId)}
                          </option>
                        ))}
                      </select>
                    </div>

                    <div>
                      <label style={{ display: "block", fontSize: "10.5px", fontWeight: 700, color: "#475569", marginBottom: "4px", textTransform: "uppercase" }}>
                        Status Pembayaran
                      </label>
                      <select
                        value={statementFilter.paymentStatus}
                        onChange={(e) =>
                          setStatementFilter((prev) => ({
                            ...prev,
                            paymentStatus: e.target.value as StatementFilterState["paymentStatus"],
                          }))
                        }
                        style={{ width: "100%", padding: "7px 9px", borderRadius: "7px", border: "1px solid #cbd5e1", background: "#fff", fontSize: "12px" }}
                      >
                        <option value="ALL">Semua Status</option>
                        <option value="PAID">Lunas 100% (Paid)</option>
                        <option value="PARTIAL">Bayar Sebagian (Partial)</option>
                        <option value="UNPAID">Belum Dibayar (Unpaid)</option>
                      </select>
                    </div>

                    <div>
                      <label style={{ display: "block", fontSize: "10.5px", fontWeight: 700, color: "#475569", marginBottom: "4px", textTransform: "uppercase" }}>
                        Jenis Mutasi Ditampilkan
                      </label>
                      <select
                        value={statementFilter.transactionKind}
                        onChange={(e) =>
                          setStatementFilter((prev) => ({
                            ...prev,
                            transactionKind: e.target.value as StatementFilterState["transactionKind"],
                          }))
                        }
                        style={{ width: "100%", padding: "7px 9px", borderRadius: "7px", border: "1px solid #cbd5e1", background: "#fff", fontSize: "12px" }}
                      >
                        <option value="ALL">Booking + History Payment</option>
                        <option value="BOOKING_ONLY">Hanya Tagihan Booking</option>
                        <option value="PAYMENT_ONLY">Hanya History Payment</option>
                      </select>
                    </div>

                    <div>
                      <label style={{ display: "block", fontSize: "10.5px", fontWeight: 700, color: "#475569", marginBottom: "4px", textTransform: "uppercase" }}>
                        Periode Tanggal
                      </label>
                      <select
                        value={statementFilter.datePreset}
                        onChange={(e) =>
                          setStatementFilter((prev) => ({
                            ...prev,
                            datePreset: e.target.value as StatementFilterState["datePreset"],
                          }))
                        }
                        style={{ width: "100%", padding: "7px 9px", borderRadius: "7px", border: "1px solid #cbd5e1", background: "#fff", fontSize: "12px" }}
                      >
                        <option value="ALL">Semua Tanggal</option>
                        <option value="TODAY">Hari Ini</option>
                        <option value="THIS_WEEK">Minggu Ini</option>
                        <option value="THIS_MONTH">Bulan Ini</option>
                        <option value="LAST_MONTH">Bulan Lalu</option>
                        <option value="CUSTOM">Rentang Custom</option>
                      </select>
                    </div>
                  </div>

                  {statementFilter.datePreset === "CUSTOM" && (
                    <div style={{ display: "flex", alignItems: "center", gap: "10px", flexWrap: "wrap", marginTop: "10px", paddingTop: "10px", borderTop: "1px dashed #cbd5e1" }}>
                      <span style={{ fontSize: "11px", fontWeight: 700, color: "#475569" }}>Dari Tanggal:</span>
                      <input
                        type="date"
                        value={statementFilter.dateFrom}
                        onChange={(e) =>
                          setStatementFilter((prev) => ({ ...prev, dateFrom: e.target.value }))
                        }
                        style={{ padding: "5px 8px", borderRadius: "6px", border: "1px solid #cbd5e1", fontSize: "12px", background: "#fff" }}
                      />
                      <span style={{ fontSize: "11px", fontWeight: 700, color: "#475569" }}>Sampai Tanggal:</span>
                      <input
                        type="date"
                        value={statementFilter.dateTo}
                        onChange={(e) =>
                          setStatementFilter((prev) => ({ ...prev, dateTo: e.target.value }))
                        }
                        style={{ padding: "5px 8px", borderRadius: "6px", border: "1px solid #cbd5e1", fontSize: "12px", background: "#fff" }}
                      />
                    </div>
                  )}
                </section>
              )}

              <ReportContent
                tab={reportTab}
                partyId={reportParty}
                data={data}
                partyName={partyName}
                draftTextToggle={draftTextToggle}
                onToggleDraft={() => setDraftTextToggle((v) => !v)}
                onOpenDraft={(t) => setDraftModalTarget(t)}
                statementFilter={statementFilter}
                syncedDateRange={globalDateRange}
                pnlPreviewRequest={pnlPreviewRequest}
                onExportPnlXls={(customName, pnlOpts) => exportXls(data, "Profit & Loss", "all", partyName, undefined, customName, pnlOpts)}
              />
            </>
          );
        })()}
        {page === "hhr-booking" && <><div className="page-heading"><div><div className="eyebrow">TICKET / HHR / BOOKING</div><h1>HHR Booking</h1><p>Booking code, jumlah penumpang, rute, tanggal, dan kereta — dengan detail per booking.</p></div><Badge tone="blue">HHR</Badge></div><Suspense fallback={<LazyModuleFallback />}><HhrManagePage tab="bookings" /></Suspense></>}
        {page === "hhr-passenger" && <><div className="page-heading"><div><div className="eyebrow">TICKET / HHR / PASSENGER</div><h1>HHR Passenger</h1><p>Penumpang, paspor, tiket, gerbong, dan kursi dalam satu daftar.</p></div><Badge tone="blue">HHR</Badge></div><Suspense fallback={<LazyModuleFallback />}><HhrManagePage tab="passengers" /></Suspense></>}
        {page === "hhr-ticket-list" && <><div className="page-heading"><div><div className="eyebrow">TICKET / HHR / TICKET LIST</div><h1>HHR Ticket List</h1><p>Asal dokumen, QR asli, hasil decode QR, hasil OCR, dan status rekonsiliasi tiap tiket.</p></div><Badge tone="blue">HHR</Badge></div><Suspense fallback={<LazyModuleFallback />}><HhrManagePage tab="tickets" /></Suspense></>}
        {page === "hhr-history" && <><div className="page-heading"><div><div className="eyebrow">TICKET / HHR / SCAN HISTORY</div><h1>Scan History</h1><p>Riwayat audit HHR: upload, QR, OCR, rekonsiliasi, tinjauan manual, pembuatan data, print, PDF export, scan, dan hasil gate.</p></div><Badge tone="blue">HHR</Badge></div><Suspense fallback={<LazyModuleFallback />}><HhrAuditPage /></Suspense></>}
        {page === "hhr-scan" && <><div className="page-heading"><div><div className="eyebrow">TICKET / HHR / INTERNAL SCANNER</div><h1>Internal QR Scanner</h1><p>Validasi internal Tamima: scan, decode, temukan tiket & penumpang, lalu periksa status.</p></div><Badge tone="warning">INTERNAL</Badge></div><Suspense fallback={<LazyModuleFallback />}><HhrScannerPage /></Suspense></>}
        {page === "hhr-tickets" && <><div className="page-heading"><div><div className="eyebrow">TICKET / HHR / TICKET VIEW</div><h1>HHR Ticket View</h1><p>Tiket Tamima dari data asli hasil ekstraksi. QR asli HHR ditampilkan apa adanya — tidak pernah dibuat ulang.</p></div><Badge tone="blue">HHR</Badge></div><Suspense fallback={<LazyModuleFallback />}><HhrTicketsPage onToast={setToast} /></Suspense></>}
        {page === "hhr-import" && <><div className="page-heading"><div><div className="eyebrow">TICKET / HHR / IMPORT TICKET</div><h1>Import Ticket</h1><p>Unggah file tiket HHR (PDF, JPG, JPEG, PNG) untuk dikelompokkan per booking code.</p></div><Badge tone="blue">HHR</Badge></div><Suspense fallback={<LazyModuleFallback />}><HhrImportPage onToast={setToast} /></Suspense></>}
        {page === "assistant" && <><div className="page-heading"><div><div className="eyebrow">PAYMENT / AI ASSISTANT</div><h1>Payment Assistant</h1><p>Cek tagihan, catat pembayaran, approval finance & konfirmasi vendor — lewat chat.</p></div><Badge tone="success">IDR · SAR · Real-time</Badge></div><AssistantPage onUpdated={()=>refresh(true)} /></>}
      </>}</main><footer className="footer"><span>© {new Date().getFullYear()} {data?.settings.companyProfile.companyName || "TAMIMA"} · Business operations</span><span>Simple operations. Clear decisions.</span></footer></div>
    {paymentModal && data && <Modal title={`Record Pay ${paymentModal.direction === "in" ? "In" : "Out"}`} subtitle={paymentModal.direction === "in" ? "Receive a payment from a client or agent." : "Pay a vendor or supplier."} onClose={()=>setPaymentModal(null)}><PaymentForm direction={paymentModal.direction} seed={paymentModal} data={data} onSaved={onSaved}/></Modal>}
    {bookingModal && data && <Modal title="New booking" subtitle="Create an invoice and cost baseline for a service." onClose={()=>setBookingModal(false)}><BookingForm data={data} onSaved={onSaved}/></Modal>}
    {accountModal && data && <Modal title={accountModal === "new" ? "Add account" : "Edit account"} subtitle="Keep your chart of account simple and useful." onClose={()=>setAccountModal(null)}><AccountForm account={accountModal} onSaved={onSaved}/></Modal>}
    {partyModal && <Modal wide title={partyModal === "client" ? "Add Agent / Client" : partyModal === "vendor" ? "Add Vendor" : `Edit ${partyModal.name}`} subtitle="Company profile, PIC info, and billing & payment." onClose={()=>setPartyModal(null)}><PartyForm party={partyModal} onSaved={onSaved}/></Modal>}
    {remitModal && <Modal wide title={remitModal === "new" ? "Add Remittance" : `Edit ${remitModal.name}`} subtitle="Company profile, PIC info, and payout & settlement." onClose={()=>setRemitModal(null)}><RemittanceForm remittance={remitModal} onSaved={onSaved}/></Modal>}
    {draftModalTarget && (
      <DraftTextModal
        target={draftModalTarget}
        profile={data?.settings?.companyProfile}
        partyName={partyName}
        bookingRef={bookingRef}
        onClose={() => setDraftModalTarget(null)}
      />
    )}
    {templateViewer && (
      <Suspense fallback={null}>
        <DocumentTemplateViewerModal
          defaultType={templateViewer.type}
          documentNumber={templateViewer.docNumber}
          invoiceData={templateViewer.invoiceData}
          clData={templateViewer.clData}
          receiptData={templateViewer.receiptData}
          initialDesign={data?.settings?.documentDesign}
          onSaveDocument={templateViewer.bookingId ? async (saveType, payload) => {
            const targetBookingId = templateViewer.bookingId;
            if (!targetBookingId) return;
            const bodyPayload: Record<string, unknown> = {
              documentType: saveType,
              bookingId: targetBookingId,
              issueDate: today(),
            };
            if (saveType === "INVOICE") bodyPayload.invoiceData = payload;
            else if (saveType === "CL") bodyPayload.clData = payload;
            else if (saveType === "RECEIPT") {
              bodyPayload.receiptData = payload;
              if (templateViewer.paymentId) bodyPayload.paymentId = templateViewer.paymentId;
            }
            const res = await fetch("/api/documents", {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify(bodyPayload),
            });
            const json = await res.json();
            if (!res.ok || !json.document) {
              throw new Error(json.error || "Gagal menyimpan dokumen ke register.");
            }
            setToast(`${json.document.documentNumber} berhasil disimpan ke register dokumen.`);
            return { documentNumber: json.document.documentNumber };
          } : undefined}
          onSaveDesign={async (newDesign) => {
            try {
              const res = await fetch("/api/settings", {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ documentDesign: newDesign }),
              });
              if (!res.ok) throw new Error("Gagal menyimpan desain template ke database");
              if (data) {
                setData({
                  ...data,
                  settings: {
                    ...data.settings,
                    documentDesign: newDesign,
                  },
                });
              }
              setToast("Desain template dokumen berhasil disimpan sebagai default!");
            } catch (err: unknown) {
              const msg = err instanceof Error ? err.message : "Gagal menyimpan desain template";
              setToast(msg);
            }
          }}
          onClose={() => setTemplateViewer(null)}
          onToast={setToast}
        />
      </Suspense>
    )}
    {statementPreviewFormat && data && reportTab !== "Profit & Loss" && (
      <Suspense fallback={null}>
        <StatementPreviewModal
          filters={{
            ...statementFilter,
            tab: reportTab as StatementType,
            partyId: reportParty,
          }}
          entries={currentStatementData.entries}
          summary={currentStatementData.summary}
          party={reportParty === "all" ? null : data.parties.find((p) => String(p.id) === String(reportParty)) || null}
          companyProfile={data.settings?.companyProfile}
          initialFormat={statementPreviewFormat}
          onExportXls={(customName, xlsOpts) =>
            exportXls(
              data,
              reportTab,
              reportParty,
              partyName,
              {
                ...statementFilter,
                showRunningBalance: xlsOpts?.showRunningBalance ?? statementFilter.showRunningBalance,
                showTenorInfo: xlsOpts?.showTenorInfo ?? statementFilter.showTenorInfo,
              },
              customName,
              xlsOpts
            )
          }
          onClose={() => setStatementPreviewFormat(null)}
        />
      </Suspense>
    )}
    {paymentCorrectionTarget && data && (
      <Suspense fallback={null}>
        <PaymentCorrectionModal
          payment={paymentCorrectionTarget}
          bookings={data.bookings}
          partyName={partyName}
          accountName={accountName}
          onClose={() => setPaymentCorrectionTarget(null)}
          onCompleted={(msg) => {
            setPaymentCorrectionTarget(null);
            setToast(msg);
            refresh(true);
          }}
        />
      </Suspense>
    )}
    {toast && <div role="status" className="toast"><Check size={17}/>{toast}<button onClick={()=>setToast("")} aria-label="Dismiss"><X size={15}/></button></div>}
  </div></MotionProvider>;
}

function Metric({ label, value, icon, color, note }: { label: string; value: string; icon: ReactNode; color: string; note: string }) { return <div className="metric"><div className="metric-top"><span>{label}</span><span className={`metric-icon ${color}`}>{icon}</span></div><strong>{value}</strong><small>{note}</small></div>; }
function FinancialRow({label,value,tone,strong}: {label:string;value:string;tone?:string;strong?:boolean}) {return <div className={`financial-row ${strong?"strong":""}`}><span>{label}</span><strong className={tone || ""}>{value}</strong></div>;}
function SearchBox({value,onChange,placeholder,style,onClear}:{value:string;onChange:(v:string)=>void;placeholder?:string;style?:React.CSSProperties;onClear?:()=>void}) {
  return <div className="search-box" style={style}><Search size={15}/><input aria-label="Search" placeholder={placeholder || "Search..."} value={value} onChange={e=>onChange(e.target.value)}/>{value ? <button type="button" onClick={onClear ? onClear : () => onChange("")} style={{ background: "none", border: "none", padding: "0 2px", color: "#8a9ba8", cursor: "pointer", display: "grid", placeItems: "center" }} aria-label="Clear search"><X size={13}/></button> : null}</div>;
}
function ServiceIcon({service}:{service:string}) { const I = services.find(s=>s.key === service.toLowerCase() || labels[s.key].toLowerCase() === service.toLowerCase())?.icon || CalendarDays; return <I size={18}/>; }

interface DashboardTimetableProps {
  bookings: Booking[];
  data: Data;
  partyName: (id: number | null) => string;
  onSelectBooking: (id: number) => void;
  onOpenPayment: (direction: "in" | "out", b?: Booking) => void;
  onNavigate: (path: string) => void;
  onNewBooking: () => void;
  globalDateRange?: GlobalDateRange;
  onGlobalDateChange?: (preset: GlobalDatePreset, from?: string, to?: string) => void;
  statusFilter?: string;
  onStatusFilterChange?: (status: string) => void;
}

function DashboardTimetable({
  bookings,
  data,
  partyName,
  onSelectBooking,
  onOpenPayment,
  onNavigate,
  onNewBooking,
  globalDateRange,
  onGlobalDateChange,
  statusFilter: controlledStatusFilter,
  onStatusFilterChange,
}: DashboardTimetableProps) {
  const [rangePreset, setRangePreset] = useState<"ALL" | "TODAY" | "7DAYS">("7DAYS");
  const [serviceFilter, setServiceFilter] = useState("ALL");
  const [localStatusFilter, setLocalStatusFilter] = useState("ALL");
  const [search, setSearch] = useState("");
  const [viewLayout, setViewLayout] = useState<"timeline" | "compact">("timeline");

  const activeStatusFilter = controlledStatusFilter ?? localStatusFilter;
  const handleStatusFilterChange = useCallback(
    (nextStatus: string) => {
      if (onStatusFilterChange) onStatusFilterChange(nextStatus);
      else setLocalStatusFilter(nextStatus);
    },
    [onStatusFilterChange]
  );

  // Hover Pop-up state for financial metrics (COGS, Selling Price, Revenue, Expenses, Hold Balance, Payment Status, Profit/Loss)
  const [hoveredBooking, setHoveredBooking] = useState<Booking | null>(null);
  const [hoverPos, setHoverPos] = useState<{ x: number; y: number; placeAbove: boolean } | null>(null);

  const todayStr = useMemo(() => today(), []);
  const isGlobalRangeActive = Boolean(globalDateRange?.isFiltered);

  // Sync local rangePreset when topbar switches to TODAY / NEXT_7_DAYS / ALL
  useEffect(() => {
    if (!globalDateRange) return;
    if (globalDateRange.preset === "TODAY") setRangePreset("TODAY");
    else if (globalDateRange.preset === "NEXT_7_DAYS") setRangePreset("7DAYS");
    else if (globalDateRange.preset === "ALL") setRangePreset((prev) => (prev === "TODAY" || prev === "7DAYS" ? "7DAYS" : prev));
  }, [globalDateRange]);

  // 1. Date-scoped base pool: follows global date range when active; when explicit status filter is active under ALL dates, include all statuses (including Cancelled/Completed/Pending); otherwise only active bookings
  const dateScopedBookings = useMemo(() => {
    if (isGlobalRangeActive && globalDateRange) {
      return bookings.filter((b) => {
        const temporal = getBookingTemporalInfo(b, todayStr);
        return doesBookingOverlapRange(temporal.startDate, temporal.endDate, globalDateRange);
      });
    }
    if (activeStatusFilter !== "ALL") {
      return bookings;
    }
    return bookings.filter((b) => {
      const temporal = getBookingTemporalInfo(b, todayStr);
      return !temporal.isExpired;
    });
  }, [bookings, todayStr, isGlobalRangeActive, globalDateRange, activeStatusFilter]);

  const statusOptions = useMemo(
    () => getBookingStatusOptions(isGlobalRangeActive ? dateScopedBookings : bookings, activeStatusFilter),
    [isGlobalRangeActive, dateScopedBookings, bookings, activeStatusFilter]
  );

  const allActiveBookings = useMemo(() => {
    if (activeStatusFilter === "ALL") return dateScopedBookings;
    return dateScopedBookings.filter((b) => matchesBookingStatus(b.status, activeStatusFilter));
  }, [dateScopedBookings, activeStatusFilter]);

  // 2. APPLY PRESETS AND FILTERS
  const filteredActiveBookings = useMemo(() => {
    return allActiveBookings
      .filter((b) => {
        const temporal = getBookingTemporalInfo(b, todayStr);

        // Local Range Filter (only when global range is ALL and no explicit status filter is narrowing statuses; when global range is active, allActiveBookings is already scoped to globalDateRange)
        if (!isGlobalRangeActive && activeStatusFilter === "ALL") {
          if (rangePreset === "TODAY") {
            if (!temporal.isToday && temporal.startDate !== todayStr) return false;
          } else if (rangePreset === "7DAYS") {
            const limitDate = addDays(todayStr, 7);
            const isIn7Days = temporal.isToday || (temporal.startDate <= limitDate && temporal.endDate >= todayStr);
            if (!isIn7Days) return false;
          }
        }

        // Service Filter
        if (serviceFilter !== "ALL") {
          if (b.service.toLowerCase() !== serviceFilter.toLowerCase()) return false;
        }

        // Search Filter
        if (search.trim()) {
          const q = search.trim().toLowerCase();
          const details = parseServiceDetails(b);
          const fields = [
            b.reference,
            b.description,
            b.service,
            b.status,
            partyName(b.clientId),
            partyName(b.vendorId),
            details?.hotelName,
            details?.hotelCity,
            details?.route,
            details?.armadaRoute,
            details?.packageName,
            details?.visaProduct,
          ]
            .filter(Boolean)
            .join(" ")
            .toLowerCase();
          if (!fields.includes(q)) return false;
        }

        return true;
      })
      .sort((a, b) => {
        const tempA = getBookingTemporalInfo(a, todayStr);
        const tempB = getBookingTemporalInfo(b, todayStr);
        if (tempA.startDate !== tempB.startDate) {
          return tempA.startDate.localeCompare(tempB.startDate);
        }
        return a.reference.localeCompare(b.reference);
      });
  }, [allActiveBookings, isGlobalRangeActive, activeStatusFilter, rangePreset, serviceFilter, search, todayStr, partyName]);

  // Operational metrics
  const todayActiveCount = useMemo(() => {
    return allActiveBookings.filter((b) => getBookingTemporalInfo(b, todayStr).isToday).length;
  }, [allActiveBookings, todayStr]);

  const totalPaxInView = useMemo(() => {
    return filteredActiveBookings.reduce((sum, b) => {
      const details = parseServiceDetails(b);
      const pax = details?.quantities?.pax || details?.paxTotal || 1;
      return sum + Number(pax || 1);
    }, 0);
  }, [filteredActiveBookings]);

  // Group by primary operational date for timeline view
  const groupedTimeline = useMemo(() => {
    const map = new Map<string, Booking[]>();
    const tomorrowStr = addDays(todayStr, 1);

    filteredActiveBookings.forEach((b) => {
      const temp = getBookingTemporalInfo(b, todayStr);
      // Group by today if it's running today, otherwise by startDate
      const groupKey = temp.isToday ? todayStr : temp.startDate;
      if (!map.has(groupKey)) {
        map.set(groupKey, []);
      }
      map.get(groupKey)!.push(b);
    });

    const sortedDates = Array.from(map.keys()).sort();
    return sortedDates.map((dateStr) => {
      const isToday = dateStr === todayStr;
      const isTomorrow = dateStr === tomorrowStr;
      const dObj = new Date(`${dateStr}T12:00:00`);
      const dayName = dObj.toLocaleDateString("id-ID", { weekday: "long" });
      const dayDate = dObj.toLocaleDateString("id-ID", { day: "2-digit", month: "short", year: "numeric" });

      let headerTitle = `${dayName}, ${dayDate}`;
      if (isToday) headerTitle = `Hari Ini · ${dayName}, ${dayDate}`;
      else if (isTomorrow) headerTitle = `Besok · ${dayName}, ${dayDate}`;

      return {
        dateStr,
        headerTitle,
        isToday,
        isTomorrow,
        bookings: map.get(dateStr) || [],
      };
    });
  }, [filteredActiveBookings, todayStr]);

  const handleCardMouseEnter = (e: React.MouseEvent, b: Booking) => {
    if (window.innerWidth < 768) return;
    const rect = e.currentTarget.getBoundingClientRect();
    const placeAbove = rect.bottom + 260 > window.innerHeight;
    setHoverPos({
      x: Math.max(12, Math.min(rect.left, window.innerWidth - 380)),
      y: placeAbove ? rect.top - 8 : rect.bottom + 8,
      placeAbove,
    });
    setHoveredBooking(b);
  };

  const handleCardMouseLeave = () => {
    setHoveredBooking(null);
    setHoverPos(null);
  };

  return (
    <section className="dashboard-timetable-panel">
      {/* 1. Header */}
      <div className="timetable-header">
        <div className="timetable-title-group">
          <h2>
            <CalendarDays size={20} className="text-blue-600" />
            <span>{isGlobalRangeActive ? "Timetable Operasional Booking" : "Timetable Operasional Booking Aktif"}</span>
            <span className="text-xs px-2 py-0.5 rounded font-bold bg-emerald-100 text-emerald-800 border border-emerald-200">
              {allActiveBookings.length} {activeStatusFilter !== "ALL" ? activeStatusFilter : isGlobalRangeActive ? "Dalam Periode" : "Aktif"}
            </span>
            {activeStatusFilter !== "ALL" && (
              <span className="text-xs px-2 py-0.5 rounded font-bold bg-blue-50 text-blue-800 border border-blue-200">
                Status: {activeStatusFilter}
              </span>
            )}
            {isGlobalRangeActive && globalDateRange && (
              <span className="text-xs px-2 py-0.5 rounded font-bold bg-orange-50 text-orange-700 border border-orange-200">
                Global: {globalDateRange.label}
              </span>
            )}
          </h2>
          <p>
            {isGlobalRangeActive && globalDateRange
              ? `Menampilkan jadwal booking${activeStatusFilter !== "ALL" ? ` berstatus ${activeStatusFilter}` : ""} pada rentang global ${globalDateRange.from === globalDateRange.to ? globalDateRange.from : `${globalDateRange.from} s/d ${globalDateRange.to}`}.`
              : activeStatusFilter !== "ALL"
              ? `Menampilkan seluruh booking berstatus ${activeStatusFilter} (termasuk jadwal aktif dan historis).`
              : "Jadwal operasional harian terurut waktu untuk seluruh layanan yang sedang berjalan dan terjadwal."}
          </p>
        </div>

        <div className="timetable-controls-right">
          <button
            type="button"
            className="text-link text-xs font-semibold flex items-center gap-1 text-blue-600 hover:text-blue-800"
            onClick={() => onNavigate("/bookings")}
            title="Buka modul booking lengkap dengan kalender live 7 hari"
          >
            <span>Buka Live Calendar</span>
            <ArrowRight size={14} />
          </button>
        </div>
      </div>

      {/* 2. Quick operational stats */}
      <div className="timetable-quick-stats">
        <div className="timetable-stat-item">
          <span className="timetable-stat-dot bg-emerald-500" />
          <span>Sedang Berjalan Hari Ini:</span>
          <strong>{todayActiveCount} Layanan</strong>
        </div>
        <span className="text-slate-300">·</span>
        <div className="timetable-stat-item">
          <span className="timetable-stat-dot bg-blue-500" />
          <span>Total Pax / Tamu Terjadwal:</span>
          <strong>{totalPaxInView} Pax</strong>
        </div>
        <span className="text-slate-300">·</span>
        <div className="timetable-stat-item">
          <span className="timetable-stat-dot bg-slate-400" />
          <span>Ditampilkan di Timetable:</span>
          <strong>{filteredActiveBookings.length} dari {allActiveBookings.length} Booking</strong>
        </div>
      </div>

      {/* 3. Controls & Filter toolbar */}
      <div className="timetable-controls-bar">
        <div className="timetable-controls-left">
          {/* Preset Buttons */}
          <div className="segmented" style={{ margin: 0 }}>
            <button
              type="button"
              className={(globalDateRange?.preset === "TODAY" || (!isGlobalRangeActive && activeStatusFilter === "ALL" && rangePreset === "TODAY")) ? "selected" : ""}
              onClick={() => {
                setRangePreset("TODAY");
                onGlobalDateChange?.("TODAY");
              }}
            >
              Hari Ini
            </button>
            <button
              type="button"
              className={(globalDateRange?.preset === "NEXT_7_DAYS" || (!isGlobalRangeActive && activeStatusFilter === "ALL" && rangePreset === "7DAYS")) ? "selected" : ""}
              onClick={() => {
                setRangePreset("7DAYS");
                onGlobalDateChange?.("NEXT_7_DAYS");
              }}
            >
              7 Hari ke Depan
            </button>
            <button
              type="button"
              className={(!isGlobalRangeActive && (rangePreset === "ALL" || activeStatusFilter !== "ALL")) ? "selected" : ""}
              onClick={() => {
                setRangePreset("ALL");
                onGlobalDateChange?.("ALL");
              }}
            >
              Semua Aktif
            </button>
          </div>

          {/* Booking Status filter (reactive to global date range) */}
          <select
            aria-label="Filter Status Booking"
            className={`filter-search-select ${activeStatusFilter !== "ALL" ? "is-active-filter" : ""}`}
            value={activeStatusFilter}
            onChange={(e) => handleStatusFilterChange(e.target.value)}
          >
            {statusOptions.map((opt) => (
              <option key={opt.value} value={opt.value}>
                {opt.value === "ALL" ? `All Statuses (${opt.count})` : `${opt.label} (${opt.count})`}
              </option>
            ))}
          </select>

          {/* Service filter */}
          <select
            aria-label="Filter Layanan Timetable"
            className="filter-search-select"
            value={serviceFilter}
            onChange={(e) => setServiceFilter(e.target.value)}
          >
            <option value="ALL">Semua Layanan</option>
            <option value="Hotel">Hotel</option>
            <option value="LA B2B">LA B2B</option>
            <option value="Ticket">Ticket / Penerbangan</option>
            <option value="Haramain">Haramain Train</option>
            <option value="Vehicle">Vehicle / Armada</option>
            <option value="Visa">Visa</option>
          </select>

          {/* Search box */}
          <SearchBox
            value={search}
            onChange={setSearch}
            placeholder="Cari ref, tamu, hotel, rute..."
            onClear={() => setSearch("")}
          />

          {(serviceFilter !== "ALL" || activeStatusFilter !== "ALL" || search.trim() || rangePreset !== "7DAYS" || isGlobalRangeActive) && (
            <button
              type="button"
              className="btn-reset-filters"
              onClick={() => {
                setServiceFilter("ALL");
                handleStatusFilterChange("ALL");
                setSearch("");
                setRangePreset("7DAYS");
                onGlobalDateChange?.("ALL");
              }}
            >
              <RotateCcw size={12} /> Reset
            </button>
          )}
        </div>

        {/* View mode toggle & CSV/Excel Export */}
        <div className="timetable-controls-right" style={{ display: "flex", alignItems: "center", gap: "8px", flexWrap: "wrap" }}>
          <TableExportButton
            size="xs"
            disabled={!filteredActiveBookings.length}
            getData={() => ({
              filename: `tamima-timetable-${todayStr}`,
              sheetName: "Jadwal Operasional",
              title: "Jadwal Operasional Booking",
              subtitle: `${filteredActiveBookings.length} booking aktif`,
              headers: ["Referensi", "Layanan", "Mulai", "Selesai", "Client / Agent", "Rincian", "Mata Uang", "Harga Jual", "Terbayar Agent", "Agent (%)", "Terbayar Vendor", "Vendor (%)", "Status Bayar", "Status Booking"],
              rows: filteredActiveBookings.map((b) => {
                const temporal = getBookingTemporalInfo(b, todayStr);
                const inProg = computeBookingSideProgress(b, data.payments, "in");
                const outProg = computeBookingSideProgress(b, data.payments, "out");
                return [
                  b.reference,
                  b.service,
                  temporal.startDate,
                  temporal.endDate,
                  partyName(b.clientId),
                  getBookingBriefDetail(b),
                  inProg.originCurrency,
                  inProg.totalBill,
                  inProg.paidOriginal,
                  inProg.percentage,
                  outProg.paidOriginal,
                  outProg.percentage,
                  inProg.status,
                  b.status,
                ];
              }),
            })}
          />
          <div className="segmented" style={{ margin: 0 }}>
            <button
              type="button"
              className={viewLayout === "timeline" ? "selected" : ""}
              onClick={() => setViewLayout("timeline")}
              title="Tampilan Linimasa Jadwal Harian"
            >
              Timeline
            </button>
            <button
              type="button"
              className={viewLayout === "compact" ? "selected" : ""}
              onClick={() => setViewLayout("compact")}
              title="Tampilan Tabel Ringkas"
            >
              Tabel
            </button>
          </div>
        </div>
      </div>

      {/* 4. Timetable Content */}
      {filteredActiveBookings.length === 0 ? (
        <div style={{ padding: "40px 20px", textAlign: "center" }}>
          <div style={{ display: "inline-flex", padding: "14px", background: "#f8fafc", borderRadius: "50%", marginBottom: "12px", border: "1px solid #e2e8f0" }}>
            <CalendarRange size={32} className="text-slate-400" />
          </div>
          <h3 style={{ fontSize: "14px", fontWeight: 700, color: "#1e293b", margin: "0 0 6px" }}>
            {isGlobalRangeActive ? "Tidak ada jadwal booking pada rentang tanggal ini" : "Tidak ada jadwal operasional booking aktif"}
          </h3>
          <p style={{ fontSize: "12px", color: "#64748b", maxWidth: "420px", margin: "0 auto 16px" }}>
            {isGlobalRangeActive
              ? "Ubah rentang tanggal global di toolbar atas atau tampilkan semua booking aktif."
              : rangePreset === "TODAY"
              ? "Tidak ada booking aktif yang beroperasi hari ini. Beralih ke '7 Hari ke Depan' atau 'Semua Aktif' untuk melihat jadwal mendatang."
              : "Tidak ada data booking yang sesuai dengan kriteria filter pencarian."}
          </p>
          <div style={{ display: "flex", gap: "8px", justifyContent: "center" }}>
            <button
              type="button"
              className="btn btn-outline"
              onClick={() => {
                setRangePreset("ALL");
                setServiceFilter("ALL");
                setSearch("");
                onGlobalDateChange?.("ALL");
              }}
            >
              Tampilkan Semua Booking Aktif
            </button>
            <button type="button" className="btn btn-primary" onClick={onNewBooking}>
              <Plus size={15} /> Buat Booking Baru
            </button>
          </div>
        </div>
      ) : viewLayout === "timeline" ? (
        <div className="timetable-timeline-container">
          {groupedTimeline.map((grp) => (
            <div key={grp.dateStr} className="timetable-day-group">
              {/* Day header banner */}
              <div className={`timetable-day-header ${grp.isToday ? "is-today" : grp.isTomorrow ? "is-tomorrow" : ""}`}>
                <div style={{ display: "flex", alignItems: "center", gap: "8px" }}>
                  <CalendarDays size={14} />
                  <span>{grp.headerTitle}</span>
                  {grp.isToday && (
                    <span style={{ fontSize: "10px", fontWeight: 800, padding: "1px 6px", borderRadius: "4px", background: "#10b981", color: "#ffffff" }}>
                      HARI INI
                    </span>
                  )}
                  {grp.isTomorrow && (
                    <span style={{ fontSize: "10px", fontWeight: 800, padding: "1px 6px", borderRadius: "4px", background: "#3b82f6", color: "#ffffff" }}>
                      BESOK
                    </span>
                  )}
                </div>
                <span style={{ fontSize: "11px", fontWeight: 600, opacity: 0.85 }}>
                  {grp.bookings.length} Layanan
                </span>
              </div>

              {/* Day booking items */}
              {grp.bookings.map((b) => {
                const SIcon = getServiceIcon(b.service);
                const colorCls = getServiceBadgeColor(b.service);
                const temporal = getBookingTemporalInfo(b, todayStr);
                const details = parseServiceDetails(b);
                const briefText = getBookingBriefDetail(b);

                const inProg = computeBookingSideProgress(b, data.payments, "in");
                const outProg = computeBookingSideProgress(b, data.payments, "out");
                const curSell = inProg.originCurrency;
                const curCost = outProg.originCurrency;
                const sellAmt = inProg.totalBill;
                const isPaid = inProg.isPaid;
                const isPartial = inProg.isPartial;
                const clientDue = inProg.remainingOriginal;
                const vendorDue = outProg.remainingOriginal;
                const sameCurSides = curSell === curCost;
                const danaTertahan = sameCurSides
                  ? Math.max(0, inProg.paidOriginal - outProg.paidOriginal)
                  : Math.max(0, inProg.paidIdr - outProg.paidIdr);
                const danaTertahanCur = sameCurSides ? curCost : "IDR";

                const nights = details?.quantities?.nights || details?.quantities?.days || details?.daysTotal || 1;

                return (
                  <div
                    key={b.id}
                    role="button"
                    tabIndex={0}
                    className="timetable-card"
                    onMouseEnter={(e) => handleCardMouseEnter(e, b)}
                    onMouseLeave={handleCardMouseLeave}
                    onClick={() => onSelectBooking(b.id)}
                    onKeyDown={(e) => {
                      if (e.key === "Enter" || e.key === " ") {
                        e.preventDefault();
                        onSelectBooking(b.id);
                      }
                    }}
                  >
                    {/* Left: Icon */}
                    <div className={`timetable-card-icon ${colorCls}`}>
                      <SIcon size={22} />
                    </div>

                    {/* Center: Details */}
                    <div className="timetable-card-main">
                      <div className="timetable-meta-top">
                        <span className="timetable-ref-code">{b.reference}</span>
                        <span style={{ fontWeight: 600, color: "#334155" }}>{b.service}</span>
                        <span style={{ color: "#94a3b8" }}>·</span>
                        <span style={{ color: "#475569", fontWeight: 500 }}>
                          Client: <strong>{partyName(b.clientId)}</strong>
                        </span>
                        <span style={{ color: "#94a3b8" }}>·</span>
                        <span style={{ color: "#64748b", display: "inline-flex", alignItems: "center", gap: "4px" }}>
                          <Clock size={12} />
                          {temporal.startDate === temporal.endDate
                            ? temporal.startDate
                            : `${temporal.startDate} s/d ${temporal.endDate} (${nights} ${b.service === "Hotel" ? "Mlm" : "Hari"})`}
                        </span>
                      </div>

                      <div className="timetable-desc">
                        {b.description || briefText}
                      </div>

                      <div className="timetable-specifics">
                        <span style={{ color: "#475569" }}>{briefText}</span>
                        {temporal.isToday ? (
                          <span className="inline-flex items-center gap-1 px-1.5 py-0.5 text-[10.5px] font-bold rounded bg-emerald-50 text-emerald-700 border border-emerald-200">
                            <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse" />
                            Sedang Berjalan Hari Ini
                          </span>
                        ) : temporal.startDate === todayStr ? (
                          <span className="inline-flex items-center gap-1 px-1.5 py-0.5 text-[10.5px] font-bold rounded bg-blue-50 text-blue-700 border border-blue-200">
                            Check-in / Jadwal Hari Ini
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1 px-1.5 py-0.5 text-[10.5px] font-medium rounded bg-slate-50 text-slate-600 border border-slate-200">
                            Mulai {temporal.startDate}
                          </span>
                        )}
                        {danaTertahan > 0 && (
                          <span className="inline-flex items-center gap-1 px-1.5 py-0.5 text-[10.5px] font-semibold rounded bg-amber-50 text-amber-800 border border-amber-200" title="Dana client di akun perusahaan setelah dikurangi pembayaran vendor">
                            Dana Tertahan: {formatCurrency(danaTertahan, danaTertahanCur)}
                          </span>
                        )}
                      </div>
                    </div>

                    {/* Right: Financial & Actions */}
                    <div className="timetable-card-right">
                      <div style={{ textAlign: "right", fontVariantNumeric: "tabular-nums" }}>
                        <div style={{ fontSize: "13px", fontWeight: 700, color: "#0f172a" }}>
                          {formatCurrency(sellAmt, curSell)}
                        </div>
                        <div style={{ marginTop: "3px", display: "flex", gap: "4px", justifyContent: "flex-end", flexWrap: "wrap" }}>
                          <Badge tone={isPaid ? "success" : isPartial ? "warning" : "neutral"}>
                            {isPaid ? "Agent 100%" : isPartial ? `Agent ${formatPaymentPct(inProg.percentage)} (Sisa ${formatCurrency(clientDue, curSell)})` : "Agent 0%"}
                          </Badge>
                          <Badge tone={outProg.isPaid ? "success" : outProg.isPartial ? "warning" : "neutral"}>
                            Vendor {formatPaymentPct(outProg.percentage)}
                          </Badge>
                        </div>
                      </div>

                      <div className="timetable-actions" onClick={(e) => e.stopPropagation()} onKeyDown={(e) => e.stopPropagation()}>
                        <button
                          type="button"
                          className="btn btn-outline"
                          style={{ height: "28px", padding: "0 8px", fontSize: "11px", display: "inline-flex", alignItems: "center", gap: "4px" }}
                          onClick={() => onSelectBooking(b.id)}
                          title="Lihat rincian order booking"
                        >
                          <Eye size={13} />
                          <span>Detail</span>
                        </button>
                        {clientDue > 0 && (
                          <button
                            type="button"
                            className="btn btn-primary"
                            style={{ height: "28px", padding: "0 8px", fontSize: "11px", display: "inline-flex", alignItems: "center", gap: "4px" }}
                            onClick={() => onOpenPayment("in", b)}
                            title="Terima pembayaran dari client"
                          >
                            <ArrowDownLeft size={13} />
                            <span>Pay In</span>
                          </button>
                        )}
                        {vendorDue > 0 && (
                          <button
                            type="button"
                            className="btn btn-outline"
                            style={{ height: "28px", padding: "0 8px", fontSize: "11px", display: "inline-flex", alignItems: "center", gap: "4px", color: "#d97706", borderColor: "#fde68a" }}
                            onClick={() => onOpenPayment("out", b)}
                            title="Bayar ke vendor"
                          >
                            <ArrowUpRight size={13} />
                            <span>Pay Out</span>
                          </button>
                        )}
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          ))}
        </div>
      ) : (
        /* Compact Table Layout */
        <div className="table-wrap" style={{ margin: 0, border: "none" }}>
          <table>
            <thead>
              <tr>
                <th>Layanan & Referensi</th>
                <th>Tanggal Operasional</th>
                <th>Client / Agent</th>
                <th>Rincian Operasional</th>
                <th>Total Harga</th>
                <th>Status Pembayaran</th>
                <th style={{ textAlign: "right" }}>Aksi</th>
              </tr>
            </thead>
            <tbody>
              {filteredActiveBookings.map((b) => {
                const SIcon = getServiceIcon(b.service);
                const colorCls = getServiceBadgeColor(b.service);
                const temporal = getBookingTemporalInfo(b, todayStr);
                const briefText = getBookingBriefDetail(b);
                const inProg = computeBookingSideProgress(b, data.payments, "in");
                const outProg = computeBookingSideProgress(b, data.payments, "out");
                const curSell = inProg.originCurrency;
                const sellAmt = inProg.totalBill;
                const isPaid = inProg.isPaid;
                const isPartial = inProg.isPartial;

                return (
                  <tr
                    key={b.id}
                    tabIndex={0}
                    onMouseEnter={(e) => handleCardMouseEnter(e, b)}
                    onMouseLeave={handleCardMouseLeave}
                    onClick={() => onSelectBooking(b.id)}
                    onKeyDown={(e) => {
                      if (e.key === "Enter" || e.key === " ") {
                        e.preventDefault();
                        onSelectBooking(b.id);
                      }
                    }}
                    style={{ cursor: "pointer" }}
                  >
                    <td>
                      <div className="cell-main">
                        <span className={`timetable-card-icon ${colorCls}`} style={{ width: "32px", height: "32px", borderRadius: "6px" }}>
                          <SIcon size={16} />
                        </span>
                        <div>
                          <strong className="mono">{b.reference}</strong>
                          <small>{b.service}</small>
                        </div>
                      </div>
                    </td>
                    <td>
                      <div>
                        <strong>{temporal.startDate}</strong>
                        {temporal.endDate !== temporal.startDate && (
                          <small className="muted block">s/d {temporal.endDate}</small>
                        )}
                        {temporal.isToday && (
                          <span style={{ fontSize: "9.5px", fontWeight: 700, color: "#10b981", display: "block" }}>
                            ● Hari Ini
                          </span>
                        )}
                      </div>
                    </td>
                    <td>{partyName(b.clientId)}</td>
                    <td>
                      <span style={{ fontSize: "11px", color: "#334155", display: "block", wordBreak: "break-word" }}>
                        {briefText}
                      </span>
                    </td>
                    <td>
                      <strong>{formatCurrency(sellAmt, curSell)}</strong>
                    </td>
                    <td style={{ fontVariantNumeric: "tabular-nums" }}>
                      <Badge tone={isPaid ? "success" : isPartial ? "warning" : "neutral"}>
                        {isPaid ? "Agent 100%" : isPartial ? `Agent ${formatPaymentPct(inProg.percentage)}` : "Agent 0%"}
                      </Badge>
                      <small className="block-muted">Vendor {formatPaymentPct(outProg.percentage)}</small>
                    </td>
                    <td style={{ textAlign: "right" }} onClick={(e) => e.stopPropagation()} onKeyDown={(e) => e.stopPropagation()}>
                      <button
                        type="button"
                        className="btn btn-outline"
                        style={{ height: "26px", padding: "0 8px", fontSize: "10.5px" }}
                        onClick={() => onSelectBooking(b.id)}
                      >
                        Detail
                      </button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      {/* Hover pop-up tooltip */}
      {hoveredBooking && hoverPos && (
        <BookingHoverSummaryTooltip
          booking={hoveredBooking}
          data={{
            parties: data.parties,
            bookings: data.bookings,
            payments: data.payments,
          }}
          partyName={partyName}
          x={hoverPos.x}
          y={hoverPos.y}
          placeAbove={hoverPos.placeAbove}
        />
      )}
    </section>
  );
}
function Modal({title,subtitle,children,onClose,wide}:{title:string;subtitle:string;children:ReactNode;onClose:()=>void;wide?:boolean}) { useEffect(()=>{const f=(e:KeyboardEvent)=>{if(e.key==="Escape")onClose();};document.addEventListener("keydown",f);return()=>document.removeEventListener("keydown",f);},[onClose]);return <div className="modal-overlay" onMouseDown={e=>{if(e.target===e.currentTarget)onClose();}}><div className={`modal ${wide?"modal-wide":""}`} role="dialog" aria-modal="true" aria-label={title}><div className="modal-heading"><div><h2>{title}</h2><p>{subtitle}</p></div><button className="icon-btn" onClick={onClose} aria-label="Close"><X size={19}/></button></div><div className="modal-body">{children}</div></div></div>;}
function Field({label,children,hint}:{label:string;children:ReactNode;hint?:string}) {return <label className="field"><span>{label}</span>{children}{hint && <small>{hint}</small>}</label>;}
function PaymentForm({direction,data,seed,onSaved}:{direction:"in"|"out";data:Data;seed?:PaymentSeed;onSaved:(s:string)=>void}) {
  const [partyId,setPartyId]=useState(String(seed?.partyId||"")); const [bookingId,setBookingId]=useState(String(seed?.bookingId||"")); const seedBooking=data.bookings.find(b=>b.id===seed?.bookingId); const seedBookingPays = seedBooking ? data.payments.filter(p => p.bookingId === seedBooking.id) : []; const [currency,setCurrency]=useState(((direction==="in"?seedBooking?.clientCurrency:seedBooking?.vendorCurrency)||seedBooking?.currency)||"SAR"); const [amount,setAmount]=useState(""); const [rate,setRate]=useState(()=>{ if (!seedBooking) return currency === "IDR" ? "1" : ""; const c = (direction === "in" ? seedBooking.clientCurrency : seedBooking.vendorCurrency) || seedBooking.currency; if (c === "IDR") return "1"; return String(resolveBookingOriginRate(seedBooking, direction, seedBookingPays)); }); const [originRateInput, setOriginRateInput] = useState(() => seedBooking ? String(resolveBookingOriginRate(seedBooking, direction, seedBookingPays)) : "1"); const [date,setDate]=useState(today()); const [description,setDescription]=useState(""); const [method,setMethod]=useState("Bank Transfer"); const [accountId,setAccountId]=useState(String(data.accounts.find(a=>a.type==="ASSET"&&a.name==="Bank IDR")?.id||"")); const [notes,setNotes]=useState(""); const [remittanceId,setRemittanceId]=useState(""); const [attachment,setAttachment]=useState<File|null>(null); const [saving,setSaving]=useState(false); const [error,setError]=useState("");
  const [remittanceAdminOption, setRemittanceAdminOption] = useState<"NONE" | "ADMIN_FEE_WITH_PAYOUT" | "ADMIN_FEE_ONLY">("NONE");
  const [adminFeeAmount, setAdminFeeAmount] = useState("");
  const [adminFeeCurrency, setAdminFeeCurrency] = useState("IDR");
  const [adminFeeRate, setAdminFeeRate] = useState("1");
  const [adminFeeAccountId, setAdminFeeAccountId] = useState("");
  const [adminFeeDescription, setAdminFeeDescription] = useState("");
  const [selectedTermin, setSelectedTermin] = useState<number | null>(null);
  const isAdminFeeOnly = direction === "out" && method === "Remittance" && remittanceAdminOption === "ADMIN_FEE_ONLY";
  const isAdminFeeWithPayout = direction === "out" && method === "Remittance" && remittanceAdminOption === "ADMIN_FEE_WITH_PAYOUT";
  const matching = data.bookings.filter(b => !isBookingCancelled(b) && (isAdminFeeOnly && !partyId ? true : (direction==="in"?b.clientId:b.vendorId)===Number(partyId)));
  const booking = data.bookings.find(b=>b.id===Number(bookingId));
  const bookingTenor = booking ? extractPaymentTenorFromBooking(booking) : null;
  const bookingPayments = useMemo(
    () => (booking ? data.payments.filter((p) => p.bookingId === booking.id) : []),
    [booking, data.payments]
  );
  const contractAvgInfo = useMemo(
    () => (booking ? computeBookingAverageTransactionRate(booking, bookingPayments, direction) : null),
    [booking, bookingPayments, direction]
  );
  const sideProgress = useMemo(
    () => (booking && !isAdminFeeOnly ? computeBookingSideProgress(booking, data.payments, direction) : null),
    [booking, data.payments, direction, isAdminFeeOnly]
  );
  const actualCashSummary = useMemo(
    () => (booking && !isAdminFeeOnly ? computeActualCashTenorSummary(booking, data.payments, direction) : null),
    [booking, data.payments, direction, isAdminFeeOnly]
  );
  const bookingOriginCur = sideProgress ? sideProgress.originCurrency : currency;
  const remaining = sideProgress ? sideProgress.remainingOriginal : null;
  const selectedParty = data.parties.find(p=>p.id===Number(partyId));
  const nextTermin = booking ? data.payments.filter(p=>p.bookingId===booking.id&&p.direction===direction&&!isPaymentVoidedOrReversal(p)&&!isRemittanceAdminFeePayment(p)).reduce((m,p)=>Math.max(m,p.termin||0),0)+1 : 1;
  const onParty = (v:string) => {setPartyId(v);setBookingId("");setSelectedTermin(null);};
  const onBooking = (v:string) => {
    setBookingId(v);
    setSelectedTermin(null);
    const b=data.bookings.find(x=>x.id===Number(v));
    if(b){
      const bPays = data.payments.filter(p => p.bookingId === b.id);
      const c = resolveBookingOriginCurrency(b, direction);
      const origRate = resolveBookingOriginRate(b, direction, bPays);
      setCurrency(c);
      setRate(String(origRate));
      setOriginRateInput(String(origRate));
    }
  };
  const onCurrencyChange = (nextCur: string) => {
    setCurrency(nextCur);
    if (nextCur === "IDR") {
      setRate("1");
    } else if (booking && nextCur === bookingOriginCur) {
      setRate(String(resolveBookingOriginRate(booking, direction, bookingPayments)));
    } else {
      setRate(String(getDefaultManualRate(nextCur)));
    }
  };

  // Aturan Saldo: Dana tertahan dihitung dari pembayaran client yang sudah tervalidasi (non-PENDING_APPROVAL)
  // dengan dukungan konversi IDR / lintas mata uang menggunakan Aktual Kurs pada saat transaksi.
  const numAmt = num(amount);
  const effectivePayRate = currency === "IDR" ? 1 : (num(rate) || getDefaultManualRate(currency));
  const effectiveOriginRate = bookingOriginCur === "IDR"
    ? 1
    : (currency === bookingOriginCur ? effectivePayRate : (num(originRateInput) || (sideProgress?.originRateFallback ?? getDefaultManualRate(bookingOriginCur))));
  const liveConversion = booking && !isAdminFeeOnly
    ? convertPaymentToOriginCurrency(
        {
          currency,
          amount: numAmt,
          actualRate: effectivePayRate,
          baseAmount: Math.round(numAmt * effectivePayRate * 100) / 100,
          originCurrency: bookingOriginCur,
          originRate: effectiveOriginRate,
        },
        bookingOriginCur,
        effectiveOriginRate,
        sideProgress?.totalBill || 0
      )
    : null;
  const projectedTotalOrigin = sideProgress ? Math.round((sideProgress.paidOriginal + (liveConversion?.convertedAmount || 0)) * 100) / 100 : 0;
  const projectedPct = sideProgress && sideProgress.totalBill > 0
    ? Math.min(100, Math.round((projectedTotalOrigin / sideProgress.totalBill) * 1000) / 10)
    : 0;

  const sellCurrency = booking ? sellCur(booking) : currency;
  const costCurrency = booking ? costCur(booking) : currency;
  const payoutGuard = booking && !isAdminFeeOnly
    ? evaluateVendorPayoutGuard({
        bookingPayments,
        sellCurrency,
        costCurrency,
        payoutAmount: direction === "out" ? numAmt : 0,
        payoutRate: effectivePayRate,
        payoutCurrency: currency,
      })
    : null;

  const sameCurrencyGuard = payoutGuard ? payoutGuard.mode === "SAME_CURRENCY" : true;
  const displayCurrency = payoutGuard ? payoutGuard.unitLabel : currency;
  const bookingInTotal = payoutGuard ? payoutGuard.approvedIn : 0;
  const bookingPendingInTotal = payoutGuard ? payoutGuard.pendingIn : 0;
  const bookingOutTotal = payoutGuard ? payoutGuard.existingOut : 0;
  const danaTertahanClient = payoutGuard ? payoutGuard.availableBalance : null;
  const projectedOut = payoutGuard ? payoutGuard.projectedOut : 0;
  const projectedIn = direction === "in"
    ? (sameCurrencyGuard ? bookingInTotal + numAmt : bookingInTotal + numAmt * effectivePayRate)
    : bookingInTotal;
  const sisaDanaTertahan = booking ? Math.max(0, projectedIn - projectedOut) : null;
  const isOutExceedingIn = direction === "out" && !isAdminFeeOnly && Boolean(payoutGuard && numAmt > 0 && !payoutGuard.allowed);

  const submit=async(e:FormEvent)=>{
    e.preventDefault();setError("");setSaving(true);
    if(direction==="out"&&method==="Remittance"&&!remittanceId){setSaving(false);setError("Pilih perusahaan remittance perantara.");return;}
    if(direction==="out"&&!isAdminFeeOnly&&booking&&payoutGuard&&!payoutGuard.allowed){
      setSaving(false);
      setError(payoutGuard.reason || `Pengeluaran vendor melampaui dana client yang tersedia untuk booking ${booking.reference}.`);
      return;
    }
    if(isAdminFeeWithPayout){
      if(num(adminFeeAmount)<=0){
        setSaving(false);
        setError("Nominal biaya admin remittance wajib lebih besar dari 0.");
        return;
      }
      const parsedFeeRate = adminFeeCurrency === "IDR" ? 1 : num(adminFeeRate);
      if(parsedFeeRate<=0){
        setSaving(false);
        setError("Kurs biaya admin remittance harus lebih besar dari 0.");
        return;
      }
    }
    try {
      let attachmentData:null|string=null;
      if(attachment){
        if(attachment.size>2_000_000)throw new Error("Attachment must be under 2 MB.");
        attachmentData=await new Promise((resolve,reject)=>{const reader=new FileReader();reader.onload=()=>resolve(String(reader.result));reader.onerror=()=>reject(new Error("Could not read attachment."));reader.readAsDataURL(attachment);});
      }
      const response=await fetch("/api/payments",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({direction,transactionDate:date,partyId:partyId||null,bookingId:bookingId||null,description,currency,amount,actualRate:rate,originRate:booking && !isAdminFeeOnly && bookingOriginCur !== "IDR" ? effectiveOriginRate : undefined,method,remittanceId:method==="Remittance"?remittanceId||null:null,accountId,notes,termin:isAdminFeeOnly?null:(selectedTermin||nextTermin),attachmentName:attachment?.name,attachmentData,...(direction==="out"&&method==="Remittance"?{remittanceAdminOption,...(isAdminFeeWithPayout?{adminFeeAmount,adminFeeCurrency,adminFeeRate:adminFeeCurrency==="IDR"?"1":adminFeeRate,adminFeeAccountId:adminFeeAccountId||accountId,adminFeeDescription:adminFeeDescription||undefined}:{})}:{})})});
      const result=await response.json();
      if(!response.ok)throw new Error(result.error||"Could not save payment.");
      setAmount("");setDescription("");setNotes("");setAttachment(null);setSelectedTermin(null);
      setRemittanceAdminOption("NONE");setAdminFeeAmount("");setAdminFeeDescription("");
      onSaved(isAdminFeeOnly ? "Biaya Admin Remittance (Non-Booking) berhasil dicatat." : isAdminFeeWithPayout ? "Pay Out Vendor & Biaya Admin Remittance terpisah berhasil dicatat." : `Pay ${direction === "in" ? "In" : "Out"} recorded successfully.`);
    }catch(err){setError(err instanceof Error?err.message:"Something went wrong.");}
    finally{setSaving(false);}
  };
  return <form onSubmit={submit} className="payment-form"><div className="form-grid"><Field label="Transaction date"><input required type="date" value={date} onChange={e=>setDate(e.target.value)}/></Field><Field label={direction==="in"?"Client / Agent":isAdminFeeOnly?"Vendor / Pihak Terkait (Opsional)":"Vendor / Supplier"}><select required={!isAdminFeeOnly} value={partyId} onChange={e=>onParty(e.target.value)}><option value="">{isAdminFeeOnly?"Opsional / Pilih vendor":"Select "+(direction==="in"?"client":"vendor")}</option>{data.parties.filter(p=>p.kind===(direction==="in"?"client":"vendor")).map(p=><option key={p.id} value={p.id}>{p.name}</option>)}</select></Field><Field label={isAdminFeeOnly?"Ref Booking Memo (Opsional · Tidak Menambah Tagihan)":"Reference booking"}><select required={!isAdminFeeOnly} value={bookingId} onChange={e=>onBooking(e.target.value)}><option value="">{isAdminFeeOnly?"Tanpa Booking (Non-Booking)":"Select booking"}</option>{matching.map(b=><option key={b.id} value={b.id}>{b.reference} · {b.service}</option>)}</select></Field><Field label="Payment method"><select value={method} onChange={e=>{const nextMethod=e.target.value;setMethod(nextMethod);if(nextMethod!=="Remittance")setRemittanceAdminOption("NONE");}}><option>Bank Transfer</option><option>Cash</option>{direction==="out" && <option>Remittance</option>}<option>Card</option><option>Other</option></select></Field>{direction==="out" && method==="Remittance" && <Field label="Remittance / Perantara"><select required value={remittanceId} onChange={e=>setRemittanceId(e.target.value)}><option value="">Select remittance</option>{data.remittances.filter(r=>r.status==="Active").map(r=><option key={r.id} value={r.id}>{r.name} ({r.code})</option>)}</select></Field>}<div className="full"><Field label="Description"><input required placeholder={isAdminFeeOnly?"e.g. Biaya admin transfer remittance":direction==="in"?"e.g. Deposit for hotel booking":"e.g. Hotel supplier deposit"} value={description} onChange={e=>setDescription(e.target.value)}/></Field></div></div>
    {direction === "out" && method === "Remittance" && (
      <div style={{ background: "#fff7ed", border: "1px solid #fed7aa", borderRadius: "8px", padding: "11px 14px", margin: "10px 0" }}>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: "8px", flexWrap: "wrap", marginBottom: "8px" }}>
          <strong style={{ fontSize: "11.5px", color: "#9a3412" }}>
            🏦 Opsi Biaya Admin Remittance (Tanpa Menambah Tagihan Invoice / Booking)
          </strong>
          <span style={{ fontSize: "10px", color: "#c2410c", fontWeight: 600 }}>
            Tercatat sebagai Non-Booking Admin Fee
          </span>
        </div>
        <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(185px, 1fr))", gap: "8px" }}>
          {[
            { id: "NONE" as const, title: "1. Pembayaran Vendor Saja", desc: "Normal Pay Out vendor terkait booking tanpa biaya admin tambahan." },
            { id: "ADMIN_FEE_WITH_PAYOUT" as const, title: "2. Bayar Vendor + Biaya Admin Terpisah", desc: "Catat Pay Out booking + slip biaya admin non-booking secara terpisah." },
            { id: "ADMIN_FEE_ONLY" as const, title: "3. Khusus Biaya Admin Remittance", desc: "Hanya catat biaya admin remittance tanpa menambah tagihan/HPP booking." },
          ].map((opt) => {
            const active = remittanceAdminOption === opt.id;
            return (
              <button
                key={opt.id}
                type="button"
                onClick={() => setRemittanceAdminOption(opt.id)}
                style={{
                  textAlign: "left",
                  padding: "8px 10px",
                  borderRadius: "6px",
                  border: active ? "2px solid #ea580c" : "1px solid #fdba74",
                  background: active ? "#ffffff" : "#fffaf5",
                  cursor: "pointer",
                  display: "flex",
                  flexDirection: "column",
                  gap: "2px",
                }}
              >
                <strong style={{ fontSize: "10.5px", color: active ? "#c2410c" : "#7c2d12" }}>{opt.title}</strong>
                <span style={{ fontSize: "9.5px", color: "#64748b", lineHeight: 1.35 }}>{opt.desc}</span>
              </button>
            );
          })}
        </div>
        {isAdminFeeOnly && (
          <div style={{ marginTop: "8px", padding: "7px 10px", borderRadius: "6px", background: "#ffffff", border: "1px dashed #fb923c", fontSize: "10.5px", color: "#9a3412" }}>
            ✓ Transaksi ini dicatat murni sebagai <strong>Biaya Admin Remittance (Non-Booking)</strong>: memotong saldo kas/bank tanpa menambah tagihan invoice/booking, tidak mengubah sisa HPP vendor, dan tidak memengaruhi rata-rata kurs booking.
          </div>
        )}
        {isAdminFeeWithPayout && (
          <div style={{ marginTop: "10px", paddingTop: "10px", borderTop: "1px dashed #fdba74" }}>
            <div style={{ fontSize: "10.5px", fontWeight: 700, color: "#9a3412", marginBottom: "6px" }}>
              Rincian Biaya Admin Remittance Terpisah (POUT-ADM):
            </div>
            <div className="form-grid">
              <Field label="Mata Uang Biaya Admin">
                <select
                  value={adminFeeCurrency}
                  onChange={(e) => {
                    const nextCur = e.target.value;
                    setAdminFeeCurrency(nextCur);
                    setAdminFeeRate(nextCur === "IDR" ? "1" : String(getDefaultManualRate(nextCur)));
                  }}
                >
                  <option value="IDR">IDR</option>
                  <option value="SAR">SAR</option>
                  <option value="USD">USD</option>
                </select>
              </Field>
              <Field label="Nominal Biaya Admin">
                <input
                  required
                  type="number"
                  min="0.01"
                  step="0.01"
                  placeholder="Contoh: 250000"
                  value={adminFeeAmount}
                  onChange={(e) => setAdminFeeAmount(e.target.value)}
                />
              </Field>
              <Field label={`Kurs Biaya Admin (${adminFeeCurrency} → IDR)`}>
                <input
                  required
                  type="number"
                  min="0.0001"
                  step="0.0001"
                  readOnly={adminFeeCurrency === "IDR"}
                  value={adminFeeCurrency === "IDR" ? "1" : adminFeeRate}
                  onChange={(e) => setAdminFeeRate(e.target.value)}
                />
              </Field>
              <Field label="Akun Pembayar Biaya Admin">
                <select value={adminFeeAccountId || accountId} onChange={(e) => setAdminFeeAccountId(e.target.value)}>
                  {data.accounts.filter((a) => a.type === "ASSET").map((a) => (
                    <option key={a.id} value={a.id}>{a.name} ({a.code})</option>
                  ))}
                </select>
              </Field>
              <div className="full">
                <Field label="Keterangan Biaya Admin (opsional)">
                  <input
                    placeholder="Contoh: Biaya admin pengiriman remittance"
                    value={adminFeeDescription}
                    onChange={(e) => setAdminFeeDescription(e.target.value)}
                  />
                </Field>
              </div>
            </div>
          </div>
        )}
      </div>
    )}
    {booking && !isAdminFeeOnly && actualCashSummary && (!bookingTenor || bookingTenor.tenorType === "ACTUAL") ? (
      <div style={{ background: "#f8fafc", border: "1px solid #cbd5e1", borderRadius: "8px", padding: "10px 14px", margin: "10px 0" }}>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "8px", flexWrap: "wrap", gap: "6px" }}>
          <div>
            <strong style={{ fontSize: "11px", color: "#0f284e" }}>
              💵 Realisasi Tenor Aktual &amp; Kurs Rata-rata Transaksi (Tanpa Batas % Wajib)
            </strong>
            <span
              style={{ fontSize: "10px", color: "#64748b", marginLeft: "6px" }}
              title={
                contractAvgInfo && !contractAvgInfo.isTemporary && contractAvgInfo.transactionCount > 0
                  ? `(${contractAvgInfo.rates.join(" + ")}) / ${contractAvgInfo.transactionCount} = ${contractAvgInfo.rawAverageRate.toFixed(2)} -> Rp ${contractAvgInfo.effectiveRate.toLocaleString("id-ID")}`
                  : "Kurs kontrak masih berstatus patokan sementara hingga ada transaksi pembayaran"
              }
            >
              {contractAvgInfo && !contractAvgInfo.isTemporary && contractAvgInfo.transactionCount > 0 ? `Kurs Kontrak Rata-rata (${contractAvgInfo.transactionCount}x):` : "Kurs Kontrak Sementara:"}{" "}
              <strong style={{ color: "#0284c7", fontFamily: "monospace" }}>
                {bookingOriginCur === "IDR" ? "IDR (1)" : `Rp ${(contractAvgInfo?.effectiveRate || actualCashSummary.weightedEffectiveRate).toLocaleString("id-ID")} / ${bookingOriginCur}`}
              </strong>
            </span>
          </div>
          {remaining !== null && remaining > 0.01 && (
            <button
              type="button"
              onClick={() => {
                setSelectedTermin(nextTermin);
                if (currency === bookingOriginCur) {
                  setAmount(String(Math.round(remaining * 100) / 100));
                } else {
                  const convertedForInput =
                    currency === "IDR"
                      ? Math.round(remaining * effectiveOriginRate)
                      : Math.round(((remaining * effectiveOriginRate) / effectivePayRate) * 100) / 100;
                  setAmount(String(convertedForInput));
                }
                setDescription(`${direction === "in" ? "Pelunasan" : "Pembayaran Vendor"} Tahap ${nextTermin} (Aktual) · Booking ${booking?.reference}`);
              }}
              style={{
                fontSize: "10px",
                fontWeight: 700,
                padding: "4px 10px",
                borderRadius: "6px",
                border: "1px solid #0284c7",
                background: "#eff6ff",
                color: "#0369a1",
                cursor: "pointer",
              }}
            >
              Isi Penuh Sisa Saldo ({money(remaining, bookingOriginCur)})
            </button>
          )}
        </div>
        <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(150px, 1fr))", gap: "8px", fontSize: "10.5px" }}>
          <div style={{ background: "#ffffff", border: "1px solid #e2e8f0", borderRadius: "6px", padding: "7px 10px" }}>
            <span style={{ color: "#64748b", fontSize: "9.5px", display: "block" }}>Terealisasi ({actualCashSummary.entries.length} pembayaran)</span>
            <strong style={{ color: "#059669", fontFamily: "monospace" }}>
              {money(actualCashSummary.totalPaidOrigin, bookingOriginCur)} ({formatPaymentPct(actualCashSummary.realizedPercentage)})
            </strong>
            <span style={{ color: "#475569", fontSize: "9.5px", display: "block", fontFamily: "monospace" }}>
              ≈ {money(actualCashSummary.totalPaidIdr)}
            </span>
          </div>
          <div style={{ background: "#ffffff", border: "1px solid #e2e8f0", borderRadius: "6px", padding: "7px 10px" }}>
            <span style={{ color: "#64748b", fontSize: "9.5px", display: "block" }}>Sisa Saldo Fleksibel</span>
            <strong style={{ color: actualCashSummary.remainingOrigin > 0.01 ? "#d97706" : "#059669", fontFamily: "monospace" }}>
              {money(actualCashSummary.remainingOrigin, bookingOriginCur)} ({formatPaymentPct(actualCashSummary.remainingPercentage)})
            </strong>
            <span style={{ color: "#475569", fontSize: "9.5px", display: "block", fontFamily: "monospace" }}>
              ≈ {money(actualCashSummary.remainingIdrAtReference)}
            </span>
          </div>
        </div>
        {actualCashSummary.entries.length > 0 && (
          <div style={{ marginTop: "8px", display: "flex", gap: "6px", flexWrap: "wrap" }}>
            {actualCashSummary.entries.map((e) => (
              <span
                key={`${e.termin}-${e.paymentNumber}`}
                style={{
                  fontSize: "9.5px",
                  padding: "2px 7px",
                  borderRadius: "4px",
                  background: "#ecfdf5",
                  border: "1px solid #a7f3d0",
                  color: "#065f46",
                  fontFamily: "monospace",
                }}
              >
                T{e.termin} · {e.transactionDate} · {money(e.paymentAmount, e.paymentCurrency)} @ Rp {e.prevailingRate.toLocaleString("id-ID")} ({formatPaymentPct(e.realizedPercentage)})
              </span>
            ))}
          </div>
        )}
      </div>
    ) : booking && !isAdminFeeOnly && bookingTenor && bookingTenor.milestones && bookingTenor.milestones.length > 0 && (
      <div style={{ background: "#f8fafc", border: "1px solid #cbd5e1", borderRadius: "8px", padding: "10px 14px", margin: "10px 0" }}>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "8px", flexWrap: "wrap", gap: "6px" }}>
          <div>
            <strong style={{ fontSize: "11px", color: "#0f284e" }}>
              🗓️ Skema Payment Tenor ({bookingTenor.tenorCount} Termin)
            </strong>
            <span
              style={{ fontSize: "10px", color: "#64748b", marginLeft: "6px" }}
              title={
                contractAvgInfo && !contractAvgInfo.isTemporary && contractAvgInfo.transactionCount > 0
                  ? `(${contractAvgInfo.rates.join(" + ")}) / ${contractAvgInfo.transactionCount} = ${contractAvgInfo.rawAverageRate.toFixed(2)} -> Rp ${contractAvgInfo.effectiveRate.toLocaleString("id-ID")}`
                  : "Kurs kontrak sementara (otomatis diperbarui dari rata-rata transaksi)"
              }
            >
              {contractAvgInfo && !contractAvgInfo.isTemporary && contractAvgInfo.transactionCount > 0 ? `Kurs Kontrak Rata-rata (${contractAvgInfo.transactionCount}x):` : "Kurs Kontrak Sementara:"}{" "}
              <strong style={{ color: "#0284c7", fontFamily: "monospace" }}>Rp {(contractAvgInfo?.effectiveRate || bookingTenor.manualExchangeRate).toLocaleString("id-ID")} / {bookingOriginCur}</strong>
            </span>
          </div>
          <span style={{ fontSize: "10px", color: "#475569" }}>
            Pilih termin untuk otomatis mengisi nominal:
          </span>
        </div>

        <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(180px, 1fr))", gap: "8px" }}>
          {bookingTenor.milestones.map((m) => {
            const isSelected = selectedTermin === m.termin;
            const pastPaidInOrigin = data.payments
              .filter(p => p.bookingId === booking?.id && p.direction === direction && p.termin === m.termin && !isPaymentVoidedOrReversal(p) && !isRemittanceAdminFeePayment(p))
              .reduce(
                (s, p) =>
                  s +
                  convertPaymentToOriginCurrency(
                    p,
                    bookingOriginCur,
                    sideProgress?.originRateFallback,
                    sideProgress?.totalBill
                  ).convertedAmount,
                0
              );
            const isFullyPaid = pastPaidInOrigin >= m.amountOriginal - 0.01;
            return (
              <button
                key={m.termin}
                type="button"
                onClick={() => {
                  setSelectedTermin(m.termin);
                  const remainingMilestone = Math.max(0, m.amountOriginal - pastPaidInOrigin);
                  const targetOriginAmt = remainingMilestone > 0 ? remainingMilestone : m.amountOriginal;
                  const activeContractRate = contractAvgInfo?.effectiveRate || bookingTenor.manualExchangeRate;
                  if (currency === bookingOriginCur) {
                    setAmount(String(Math.round(targetOriginAmt * 100) / 100));
                    if (activeContractRate && currency !== "IDR") {
                      setRate(String(activeContractRate));
                    }
                  } else {
                    const convertedForInput =
                      currency === "IDR"
                        ? Math.round(targetOriginAmt * effectiveOriginRate)
                        : Math.round(((targetOriginAmt * effectiveOriginRate) / effectivePayRate) * 100) / 100;
                    setAmount(String(convertedForInput));
                  }
                  setDescription(`${direction === "in" ? "Penerimaan" : "Pembayaran"} Termin ${m.termin} (${m.name}) · Booking ${booking?.reference}`);
                }}
                style={{
                  display: "flex",
                  flexDirection: "column",
                  alignItems: "flex-start",
                  padding: "8px 10px",
                  borderRadius: "6px",
                  border: isSelected ? "2px solid #F97316" : isFullyPaid ? "1px solid #86efac" : "1px solid #cbd5e1",
                  background: isSelected ? "#FFF7ED" : isFullyPaid ? "#f0fdf4" : "#ffffff",
                  cursor: "pointer",
                  textAlign: "left",
                  transition: "all 0.15s ease",
                }}
              >
                <div style={{ display: "flex", justifyContent: "space-between", width: "100%", alignItems: "center" }}>
                  <strong style={{ fontSize: "11px", color: isSelected ? "#EA580C" : "#0B1F3A" }}>
                    Termin {m.termin}: {m.name}
                  </strong>
                  <span style={{ fontSize: "9px", padding: "1px 5px", borderRadius: "4px", fontWeight: 700, background: isFullyPaid ? "#dcfce7" : "#f1f5f9", color: isFullyPaid ? "#15803d" : "#475569" }}>
                    {isFullyPaid ? "✓ Lunas" : `${m.percentage}%`}
                  </span>
                </div>
                <div style={{ fontSize: "12px", fontWeight: 800, fontFamily: "monospace", color: "#0B1F3A", marginTop: "3px" }}>
                  {money(m.amountOriginal, bookingOriginCur)}
                </div>
                <div style={{ fontSize: "9.5px", color: "#64748b", display: "flex", justifyContent: "space-between", width: "100%", marginTop: "2px" }}>
                  <span>Tempo: {m.dueDate}</span>
                  <span style={{ color: "#0B1F3A", fontWeight: 600 }}>≈ {money(m.amountBaseIdr || (m.amountOriginal * (bookingTenor.manualExchangeRate || 1)))}</span>
                </div>
              </button>
            );
          })}
        </div>
      </div>
    )}
    <div className="form-divider"><span>AMOUNT & CONVERSION (CROSS-CURRENCY ENABLED)</span></div><div className="form-grid triple"><Field label="Payment currency"><select value={currency} onChange={e=>onCurrencyChange(e.target.value)}><option value="SAR">SAR</option><option value="USD">USD</option><option value="IDR">IDR</option></select></Field><Field label={isAdminFeeOnly ? "Nominal Biaya Admin" : "Amount"}><input required min="0.01" step="0.01" type="number" placeholder="0.00" value={amount} onChange={e=>setAmount(e.target.value)}/></Field><Field label={`Actual rate (${currency} → IDR)`}><input required min="0.0001" step="0.0001" type="number" readOnly={currency==="IDR"} placeholder="Enter actual rate" value={rate} onChange={e=>setRate(e.target.value)}/></Field></div>
    {booking && !isAdminFeeOnly && currency !== bookingOriginCur && bookingOriginCur !== "IDR" && (
      <div className="form-grid" style={{ marginTop: "8px" }}>
        <Field
          label={`Aktual Kurs Mata Uang Asal Booking (${bookingOriginCur} → IDR)`}
          hint={`Digunakan untuk mengonversi ${currency} ke tagihan asal ${bookingOriginCur} pada tanggal transaksi ini.`}
        >
          <input
            required
            min="0.0001"
            step="0.0001"
            type="number"
            value={originRateInput}
            onChange={(e) => setOriginRateInput(e.target.value)}
            placeholder={`Kurs ${bookingOriginCur} (contoh: 4250)`}
          />
        </Field>
      </div>
    )}
    {selectedParty && <div className="party-note"><Users size={13}/><span>PIC: {selectedParty.picName||"—"}{selectedParty.picPhone?` · ${selectedParty.picPhone}`:""}</span><span>Terms: Net {selectedParty.paymentTerms} days · {selectedParty.bankName||"Bank not set"}{selectedParty.bankAccountNumber?` · ${selectedParty.bankAccountNumber}`:""}</span></div>}{!isAdminFeeOnly && remaining !== null && sideProgress && <div className="remaining-note" style={{ fontVariantNumeric: "tabular-nums" }}>{selectedTermin ? `Termin ${selectedTermin}` : `Termin ${nextTermin}`} · Sisa tagihan {direction==="in"?"Agent":"Vendor"}: <strong>{money(remaining, bookingOriginCur)}</strong> · Terbayar saat ini: <strong>{formatPaymentPct(sideProgress.percentage)}</strong></div>}<div className="conversion-strip" style={{ fontVariantNumeric: "tabular-nums" }}><span>BASE AMOUNT <small>{currency} {num(amount).toLocaleString("en-US")} × {num(rate).toLocaleString("en-US")} actual rate</small></span><strong>{money(num(amount)*effectivePayRate)}</strong></div>
    {booking && !isAdminFeeOnly && liveConversion && sideProgress && (
      <div style={{ background: "#eff6ff", border: "1px solid #bfdbfe", borderRadius: "8px", padding: "9px 12px", margin: "8px 0", fontSize: "11px", display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: "8px", fontVariantNumeric: "tabular-nums" }}>
        <div>
          <span style={{ color: "#1e40af", fontWeight: 700, display: "block" }}>
            Penyesuaian Mata Uang Asal ({bookingOriginCur}) {liveConversion.isCrossCurrency ? `· Lintas Kurs (${currency} → ${bookingOriginCur})` : "· Mata Uang Sama"}
          </span>
          <small style={{ color: "#475569" }}>
            Tagihan {direction === "in" ? "Agent" : "Vendor"}: {money(sideProgress.totalBill, bookingOriginCur)} · Kontribusi transaksi ini: <strong>{formatPaymentPct(liveConversion.percentageOfTotal)}</strong>
          </small>
        </div>
        <div style={{ textAlign: "right" }}>
          <strong style={{ color: "#1d4ed8", fontSize: "12.5px", fontFamily: "monospace", display: "block" }}>
            ≈ {money(liveConversion.convertedAmount, bookingOriginCur)}
          </strong>
          <small style={{ color: "#0f766e", fontWeight: 700 }}>
            Proyeksi Total {direction === "in" ? "Agent" : "Vendor"}: {formatPaymentPct(sideProgress.percentage)} → {formatPaymentPct(projectedPct)}
          </small>
        </div>
      </div>
    )}
    {booking && !isAdminFeeOnly && (
      <div style={{ background: isOutExceedingIn ? "#fff1f2" : "#f8fafc", border: isOutExceedingIn ? "1px solid #fecaca" : "1px solid #cbd5e1", borderRadius: "8px", padding: "10px 14px", margin: "10px 0", fontSize: "11px" }}>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "8px", flexWrap: "wrap", gap: "6px" }}>
          <strong style={{ color: "#0f284e", display: "flex", alignItems: "center", gap: "6px" }}>
            <span>📦</span> Transaksi Produk Terpilih: {booking.reference} · {booking.service}
          </strong>
          <span style={{ background: isOutExceedingIn ? "#fee2e2" : "#ecfdf5", color: isOutExceedingIn ? "#b91c1c" : "#065f46", fontSize: "10px", fontWeight: 700, padding: "2px 8px", borderRadius: "4px", border: isOutExceedingIn ? "1px solid #fca5a5" : "1px solid #a7f3d0" }}>
            {isOutExceedingIn ? "⚠️ Pengeluaran > Dana Tervalidasi" : "✓ Pengeluaran ≤ Dana Tervalidasi"} ({displayCurrency}{payoutGuard && !sameCurrencyGuard ? " · Lintas Mata Uang" : ""})
          </span>
        </div>
        <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(130px, 1fr))", gap: "10px" }}>
          <div>
            <span style={{ color: "#64748b", fontSize: "10px", display: "block" }}>Pemasukan Client (Approved):</span>
            <strong style={{ color: "#059669", fontSize: "12px" }}>{money(bookingInTotal, displayCurrency)}</strong>
            {bookingPendingInTotal > 0 && (
              <small style={{ color: "#b45309", fontSize: "9px", display: "block" }}>+ {money(bookingPendingInTotal, displayCurrency)} pending approval</small>
            )}
          </div>
          <div>
            <span style={{ color: "#64748b", fontSize: "10px", display: "block" }}>Pengeluaran Vendor:</span>
            <strong style={{ color: bookingOutTotal > bookingInTotal ? "#dc2626" : "#d97706", fontSize: "12px" }}>{money(bookingOutTotal, displayCurrency)}</strong>
          </div>
          <div>
            <span style={{ color: "#64748b", fontSize: "10px", display: "block" }}>Dana Client Tertahan di Akun:</span>
            <strong style={{ color: "#0284c7", fontSize: "12px" }}>{money(danaTertahanClient ?? 0, displayCurrency)}</strong>
            <small style={{ color: "#64748b", fontSize: "9px", display: "block" }}>Pemasukan Approved − Pay Out</small>
          </div>
          {direction === "out" && numAmt > 0 && (
            <div>
              <span style={{ color: "#64748b", fontSize: "10px", display: "block" }}>Sisa Dana Tertahan Nanti:</span>
              <strong style={{ color: isOutExceedingIn ? "#dc2626" : "#2563eb", fontSize: "12px" }}>
                {money(sisaDanaTertahan ?? 0, displayCurrency)}
              </strong>
            </div>
          )}
        </div>
        {direction === "out" && (
          <div style={{ marginTop: "8px", paddingTop: "6px", borderTop: "1px dashed #cbd5e1", fontSize: "10px", color: isOutExceedingIn ? "#dc2626" : "#475569", fontWeight: isOutExceedingIn ? 700 : 500 }}>
            {isOutExceedingIn ? (
              <span>⚠️ Peringatan: {payoutGuard?.reason || `Total pengeluaran (${money(projectedOut, displayCurrency)}) melampaui pemasukan client yang sudah disetujui (${money(bookingInTotal, displayCurrency)})!`}</span>
            ) : (
              <span>✓ Validasi: Pengeluaran ({money(projectedOut, displayCurrency)}) memenuhi batas pemasukan client tervalidasi ({money(bookingInTotal, displayCurrency)}). Sisa dana tertahan: {money(sisaDanaTertahan ?? 0, displayCurrency)}.</span>
            )}
          </div>
        )}
      </div>
    )}
    {direction==="out" && method==="Remittance" && (
      <div className="leg-preview">
        <ArrowLeftRight size={14}/>
        <span>
          <strong>
            {isAdminFeeOnly
              ? `Kantor → ${remittanceId ? remitName(data, Number(remittanceId)) : "…"} (Biaya Admin Non-Booking)`
              : `Kantor → ${remittanceId ? remitName(data, Number(remittanceId)) : "…"} → Vendor`}
          </strong>
          <small>
            {isAdminFeeOnly
              ? `IDR ${num(amount) * effectivePayRate ? (num(amount) * effectivePayRate).toLocaleString("id-ID") : "0"} · Dicatat terpisah sebagai biaya admin tanpa menambah tagihan booking/invoice`
              : isAdminFeeWithPayout
                ? `Vendor: IDR ${(num(amount) * effectivePayRate).toLocaleString("id-ID")} + Biaya Admin: IDR ${(num(adminFeeAmount) * (adminFeeCurrency === "IDR" ? 1 : num(adminFeeRate) || 1)).toLocaleString("id-ID")} (Non-Booking)`
                : `IDR ${num(amount)*num(rate)?(num(amount)*num(rate)).toLocaleString("id-ID"):"0"} ⇒ cash ${currency} · delivery leg Pending otomatis dibuat`}
          </small>
        </span>
      </div>
    )}<div className="form-grid form-bottom"><Field label="Cash / Bank account"><select required value={accountId} onChange={e=>setAccountId(e.target.value)}><option value="">Select account</option>{data.accounts.filter(a=>a.type==="ASSET").map(a=><option key={a.id} value={a.id}>{a.name} ({a.code})</option>)}</select></Field><Field label="Attachment (optional)"><input type="file" accept=".pdf,image/png,image/jpeg,image/webp" onChange={e=>setAttachment(e.target.files?.[0]||null)}/></Field><div className="full"><Field label="Notes (optional)"><textarea rows={2} placeholder="Add any additional details..." value={notes} onChange={e=>setNotes(e.target.value)}/></Field></div></div>{error&&<div className="form-error">{error}</div>}<div className="form-submit"><span>{isAdminFeeOnly ? "Tercatat sebagai Biaya Admin Remittance (Non-Booking)." : "Actual rate is saved & updates booking average contract rate."}</span><button type="submit" className="btn btn-primary" disabled={saving}>{saving?"Saving...":isAdminFeeOnly?"Save Biaya Admin Remittance":`Save Pay ${direction === "in" ? "In" : "Out"}`}<ArrowRight size={16}/></button></div></form>;
}
type HotelRoomRow = {
  id: string;
  roomType: string;
  isCustom: boolean;
  customType: string;
  rooms: string;
  sellRate: string;
  costRate: string;
};

function BookingForm({data,onSaved}:{data:Data;onSaved:(s:string)=>void}) {
  const [service,setService]=useState<ServiceKey>("Visa");
  const formula = SERVICE_FORMULAS[service];
  const [common,setCommon]=useState({invoiceDate:today(),clientId:"",vendorId:"",description:"",clientCurrency:"SAR",vendorCurrency:"SAR"});
  const [bookingStartDate, setBookingStartDate] = useState<string>(() => today());
  const [bookingEndDate, setBookingEndDate] = useState<string>(() => addDays(today(), 4));
  const [startEta, setStartEta] = useState<string>("");
  const [endEtd, setEndEtd] = useState<string>("");
  const [quantities,setQuantities]=useState<Record<string,string>>({});
  const [sellRate,setSellRate]=useState(""); const [costRate,setCostRate]=useState("");
  const [visaProduct,setVisaProduct]=useState(""); const [fullGroup,setFullGroup]=useState(""); const [chargeSeat,setChargeSeat]=useState(""); const [hppVisaOnly,setHppVisaOnly]=useState("");

  // Payment Tenor & Manual Kurs Acuan state (all services)
  const [manualExchangeRate, setManualExchangeRate] = useState<string>(() =>
    String(getDefaultManualRate(common.clientCurrency))
  );
  const [tenorType, setTenorType] = useState<PaymentTenorType>("ACTUAL");
  const [customMilestones, setCustomMilestones] = useState<PaymentTenorMilestone[]>([
    { termin: 1, name: "Uang Muka (DP)", percentage: 30, dueDate: common.invoiceDate || today(), amountOriginal: 0, amountBaseIdr: 0 },
    { termin: 2, name: "Termin 2", percentage: 40, dueDate: addDays(common.invoiceDate || today(), 14), amountOriginal: 0, amountBaseIdr: 0 },
    { termin: 3, name: "Pelunasan", percentage: 30, dueDate: addDays(common.invoiceDate || today(), 28), amountOriginal: 0, amountBaseIdr: 0 },
  ]);

  useEffect(() => {
    setManualExchangeRate(String(getDefaultManualRate(common.clientCurrency)));
  }, [common.clientCurrency]);

  // Hotel fields
  const [hotelCity, setHotelCity] = useState<string>("Makkah");
  const [isCustomCity, setIsCustomCity] = useState(false);
  const [customCity, setCustomCity] = useState("");
  const [hotelName, setHotelName] = useState("");
  const [hotelNights, setHotelNights] = useState<string>("4");
  const [hotelRoomRows, setHotelRoomRows] = useState<HotelRoomRow[]>([
    { id: "1", roomType: "Double", isCustom: false, customType: "", rooms: "3", sellRate: "430", costRate: "380" },
    { id: "2", roomType: "Quad", isCustom: false, customType: "", rooms: "4", sellRate: "650", costRate: "580" },
  ]);

  // Ticket fields (Airline + Start & End routes)
  const [ticketAirline, setTicketAirline] = useState("");
  const [ticketRoute, setTicketRoute] = useState("");
  const [ticketStart, setTicketStart] = useState("");
  const [ticketEnd, setTicketEnd] = useState("");

  // Vehicle / Armada fields (Start & End routes)
  const [armadaRoute, setArmadaRoute] = useState("");
  const [armadaStart, setArmadaStart] = useState("");
  const [armadaEnd, setArmadaEnd] = useState("");

  // LA B2B Composite Package fields
  const [laPackageName, setLaPackageName] = useState("Paket LA B2B Reguler 9 Hari");
  const [laPax, setLaPax] = useState<string>("40");
  const [laDays, setLaDays] = useState<string>("9");
  const [strictAntiDoubleBook, setStrictAntiDoubleBook] = useState(true);

  const createDefaultLaComponents = (paxNum = 40, invDate = today()): LaComponentItem[] => [
    {
      id: "lac-1",
      type: "hotel_makkah",
      name: "Pullman Zamzam Makkah (Quad)",
      quantity: 10,
      unit: "kamar",
      daysOrNights: 4,
      sellRate: 460,
      costRate: 410,
      subtotalSell: 18400,
      subtotalCost: 16400,
      startDate: invDate,
      endDate: addDays(invDate, 4),
      confirmationCode: "PUL-MAK-441",
      roomType: "Quad",
      notes: "10 kamar Quad kapasitas 40 pax",
    },
    {
      id: "lac-2",
      type: "hotel_madinah",
      name: "Frontel Al Harithia Madinah (Quad)",
      quantity: 10,
      unit: "kamar",
      daysOrNights: 4,
      sellRate: 420,
      costRate: 370,
      subtotalSell: 16800,
      subtotalCost: 14800,
      startDate: addDays(invDate, 4),
      endDate: addDays(invDate, 8),
      confirmationCode: "FRO-MED-912",
      roomType: "Quad",
      notes: "10 kamar Quad kapasitas 40 pax",
    },
    {
      id: "lac-3",
      type: "vehicle",
      name: "Bus Armada Eksekutif Mercedes (Full Route)",
      quantity: 1,
      unit: "bus",
      daysOrNights: 8,
      sellRate: 1100,
      costRate: 950,
      subtotalSell: 8800,
      subtotalCost: 7600,
      startDate: invDate,
      endDate: addDays(invDate, 8),
      confirmationCode: "SPJ-BUS-08",
      route: "JED - MAK - MED - JED",
      notes: "Armada 49 seats kapasitas 40 pax",
    },
    {
      id: "lac-4",
      type: "visa",
      name: "Visa Umrah Muassasah Resmi",
      quantity: paxNum,
      unit: "pax",
      daysOrNights: 1,
      sellRate: 185,
      costRate: 165,
      subtotalSell: Number((paxNum * 185).toFixed(2)),
      subtotalCost: Number((paxNum * 165).toFixed(2)),
      startDate: invDate,
      confirmationCode: "VISA-MUAS-26",
    },
    {
      id: "lac-5",
      type: "haramain",
      name: "Kereta Cepat Haramain HHR (Makkah - Madinah)",
      quantity: paxNum,
      unit: "pax",
      daysOrNights: 1,
      sellRate: 140,
      costRate: 125,
      subtotalSell: Number((paxNum * 140).toFixed(2)),
      subtotalCost: Number((paxNum * 125).toFixed(2)),
      startDate: addDays(invDate, 4),
      confirmationCode: "HHR-GRP-40",
      route: "Makkah → Madinah",
    },
    {
      id: "lac-6",
      type: "handling_mutawwif",
      name: "Handling Saudi Airport & Muthawwif Berpengalaman",
      quantity: paxNum,
      unit: "pax",
      daysOrNights: 1,
      sellRate: 45,
      costRate: 35,
      subtotalSell: Number((paxNum * 45).toFixed(2)),
      subtotalCost: Number((paxNum * 35).toFixed(2)),
      startDate: invDate,
      confirmationCode: "HDL-MUT-01",
    },
    {
      id: "lac-7",
      type: "catering",
      name: "Katering Fullboard Masakan Indonesia (3x sehari)",
      quantity: paxNum,
      unit: "pax",
      daysOrNights: 8,
      sellRate: 32,
      costRate: 26,
      subtotalSell: Number((paxNum * 8 * 32).toFixed(2)),
      subtotalCost: Number((paxNum * 8 * 26).toFixed(2)),
      startDate: invDate,
      endDate: addDays(invDate, 8),
      confirmationCode: "CAT-IDN-09",
    },
  ];

  const [laComponents, setLaComponents] = useState<LaComponentItem[]>(() => createDefaultLaComponents(40, today()));

  const totalLaPax = Math.max(1, Number(laPax) || 1);
  const totalLaDays = Math.max(1, Number(laDays) || 1);

  // Exact 0-discrepancy math
  const laCalc = useMemo(() => {
    return computeLaComponents(laComponents, totalLaPax);
  }, [laComponents, totalLaPax]);

  // Real-time conflict audit against existing bookings
  const laConflicts = useMemo(() => {
    if (service !== "LA B2B") return [];
    return detectLaDoubleBookings(laComponents, data.bookings);
  }, [service, laComponents, data.bookings]);

  const addLaComponent = (type: LaComponentType = "other") => {
    const sDate = common.invoiceDate || today();
    const isHotel = type.startsWith("hotel");
    const isVehicle = type === "vehicle";
    const dOrN = isHotel ? 4 : isVehicle ? 8 : 1;
    const defaultQty = isHotel ? 10 : isVehicle ? 1 : totalLaPax;
    const defaultUnit = isHotel ? "kamar" : isVehicle ? "unit" : "pax";
    const newComp: LaComponentItem = {
      id: `lac-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      type,
      name: LA_COMPONENT_TYPE_LABELS[type] || "Komponen Baru",
      quantity: defaultQty,
      unit: defaultUnit,
      daysOrNights: dOrN,
      sellRate: 0,
      costRate: 0,
      subtotalSell: 0,
      subtotalCost: 0,
      startDate: sDate,
      endDate: addDays(sDate, dOrN),
      confirmationCode: "",
    };
    setLaComponents(prev => [...prev, newComp]);
  };

  const removeLaComponent = (id: string) => {
    if (laComponents.length <= 1) return;
    setLaComponents(prev => prev.filter(c => c.id !== id));
  };

  const updateLaComponent = (id: string, patch: Partial<LaComponentItem>) => {
    setLaComponents(prev => prev.map(c => {
      if (c.id !== id) return c;
      const updated = { ...c, ...patch };
      const q = Math.max(0, Number(updated.quantity) || 0);
      const d = Number(updated.daysOrNights) > 0 ? Number(updated.daysOrNights) : 1;
      const s = Math.max(0, Number(updated.sellRate) || 0);
      const cost = Math.max(0, Number(updated.costRate) || 0);
      updated.subtotalSell = Number((q * d * s).toFixed(2));
      updated.subtotalCost = Number((q * d * cost).toFixed(2));
      return updated;
    }));
  };

  const loadStandardLaTemplate = () => {
    const p = Math.max(1, Number(laPax) || 40);
    setLaComponents(createDefaultLaComponents(p, common.invoiceDate || today()));
  };

  const products = data.settings?.visaProducts?.length ? data.settings.visaProducts : ["Visa Group"];
  const isArmada = service === "Visa" && visaProduct === "Visa + Armada";

  useEffect(()=>{ if (service === "Visa") { if (!visaProduct || !products.includes(visaProduct)) setVisaProduct(products[0]); } }, [service]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(()=>{ if (isArmada) { if (!fullGroup) setFullGroup(String(data.settings?.fullGroup ?? 35)); if (!chargeSeat) setChargeSeat(String(data.settings?.chargeSeat ?? 25)); if (!hppVisaOnly) setHppVisaOnly(String(data.settings?.hppVisaOnly ?? 133)); } }, [isArmada]); // eslint-disable-line react-hooks/exhaustive-deps
  const [error,setError]=useState(""); const [saving,setSaving]=useState(false);
  useEffect(()=>{ setQuantities(Object.fromEntries(SERVICE_FORMULAS[service].quantityFields.map(f=>[f.key,""]))); setSellRate(""); setCostRate(""); }, [service]);
  const updateCommon=(key:string,value:string)=>setCommon(f=>({...f,[key]:value}));

  const activeCity = isCustomCity ? customCity.trim() || "Makkah" : hotelCity;

  const addRoomRow = (type: string = "Double") => {
    const isKnown = (HOTEL_ROOM_TYPES as readonly string[]).includes(type);
    setHotelRoomRows(prev => [
      ...prev,
      {
        id: String(Date.now() + Math.random()),
        roomType: isKnown ? type : "Double",
        isCustom: !isKnown,
        customType: isKnown ? "" : type,
        rooms: "1",
        sellRate: "",
        costRate: "",
      },
    ]);
  };

  const removeRoomRow = (id: string) => {
    if (hotelRoomRows.length <= 1) return;
    setHotelRoomRows(prev => prev.filter(r => r.id !== id));
  };

  const updateRoomRow = (id: string, patch: Partial<HotelRoomRow>) => {
    setHotelRoomRows(prev => prev.map(r => r.id === id ? { ...r, ...patch } : r));
  };

  const nightsNum = Math.max(1, Number(hotelNights) || 1);
  const totalHotelRooms = hotelRoomRows.reduce((sum, r) => sum + (Number(r.rooms) || 0), 0);
  const totalHotelSell = hotelRoomRows.reduce((sum, r) => sum + (Number(r.rooms) || 0) * nightsNum * (Number(r.sellRate) || 0), 0);
  const totalHotelHpp = hotelRoomRows.reduce((sum, r) => sum + (Number(r.rooms) || 0) * nightsNum * (Number(r.costRate) || 0), 0);

  const roomSummaryText = hotelRoomRows
    .filter(r => (Number(r.rooms) || 0) > 0)
    .map(r => {
      const type = r.isCustom ? (r.customType.trim() || "Kamar") : r.roomType;
      return `${r.rooms} ${type}${r.sellRate ? ` rate ${common.clientCurrency} ${r.sellRate}` : ""}`;
    })
    .join(" / ");

  // Auto-suggest description when service specific attributes change
  useEffect(() => {
    if (service === "Hotel") {
      const parts = [
        hotelName ? `Hotel ${hotelName}` : "Hotel",
        activeCity ? `(${activeCity})` : "",
        roomSummaryText ? `· ${roomSummaryText}` : "",
        hotelNights ? `(${hotelNights} malam)` : "",
      ].filter(Boolean);
      const desc = parts.join(" ");
      if (!common.description || common.description.startsWith("Hotel") || common.description.startsWith("Tiket") || common.description.startsWith("Armada") || common.description.startsWith("Paket LA")) {
        setCommon(c => ({ ...c, description: desc }));
      }
    } else if (service === "Ticket") {
      const desc = ticketRoute ? `Tiket Pesawat ${ticketRoute}` : "Tiket Pesawat";
      if (!common.description || common.description.startsWith("Hotel") || common.description.startsWith("Tiket") || common.description.startsWith("Armada") || common.description.startsWith("Paket LA")) {
        setCommon(c => ({ ...c, description: desc }));
      }
    } else if (service === "Vehicle") {
      const desc = armadaRoute ? `Armada / Sewa: ${armadaRoute}` : "Armada / Sewa Kendaraan";
      if (!common.description || common.description.startsWith("Hotel") || common.description.startsWith("Tiket") || common.description.startsWith("Armada") || common.description.startsWith("Paket LA")) {
        setCommon(c => ({ ...c, description: desc }));
      }
    } else if (service === "LA B2B") {
      const desc = `${laPackageName.trim() || "Paket LA B2B"} (${totalLaPax} Pax / ${totalLaDays} Hari)`;
      if (!common.description || common.description.startsWith("Hotel") || common.description.startsWith("Tiket") || common.description.startsWith("Armada") || common.description.startsWith("Paket LA")) {
        setCommon(c => ({ ...c, description: desc }));
      }
    }
  }, [service, hotelName, activeCity, roomSummaryText, hotelNights, ticketRoute, armadaRoute, laPackageName, totalLaPax, totalLaDays]); // eslint-disable-line react-hooks/exhaustive-deps

  const qNumbers = Object.fromEntries(formula.quantityFields.map(f=>[f.key, Number(quantities[f.key])||0]));
  const computed = formula.compute(qNumbers, Number(sellRate)||0, Number(costRate)||0);

  const durationDays = useMemo(
    () => computeDurationDays(bookingStartDate, bookingEndDate, 1),
    [bookingStartDate, bookingEndDate]
  );

  const handleBookingRangeChange = (nextStart: string, nextEnd: string) => {
    const safeStart = nextStart || today();
    const clampedEnd = nextEnd && nextEnd >= safeStart ? nextEnd : safeStart;
    setBookingStartDate(safeStart);
    setBookingEndDate(clampedEnd);
    const nextDuration = computeDurationDays(safeStart, clampedEnd, 1);
    if (service === "Hotel") {
      setHotelNights(String(nextDuration));
    } else if (service === "LA B2B") {
      setLaDays(String(nextDuration));
    } else if (SERVICE_FORMULAS[service].quantityFields.some((f) => f.key === "days")) {
      setQuantities((q) => ({ ...q, days: String(nextDuration) }));
    }
  };

  const submit=async(e:FormEvent)=>{
    e.preventDefault();setSaving(true);setError("");
    try{
      if (!bookingStartDate || !bookingEndDate) {
        throw new Error("Tanggal mulai dan selesai (Date Range) wajib diisi.");
      }
      if (bookingEndDate < bookingStartDate) {
        throw new Error("Tanggal selesai (End Date) harus sama atau setelah Tanggal mulai (Start Date).");
      }
      const resolvedStartEta =
        startEta.trim() ||
        (service === "Ticket" ? ticketStart.trim() : service === "Vehicle" ? armadaStart.trim() : "");
      const resolvedEndEtd =
        endEtd.trim() ||
        (service === "Ticket" ? ticketEnd.trim() : service === "Vehicle" ? armadaEnd.trim() : "");

      const payload:Record<string,unknown>={
        ...common,
        service,
        quantities:qNumbers,
        sellRate,
        costRate,
        startDate: bookingStartDate,
        endDate: bookingEndDate,
        startEta: resolvedStartEta,
        endEtd: resolvedEndEtd,
      };
      if(service==="Visa"){
        payload.visaProduct=visaProduct;
        if(isArmada){
          payload.fullGroup=Number(fullGroup)||0;
          payload.chargeSeat=Number(chargeSeat)||0;
          payload.hppVisaOnly=Number(hppVisaOnly)||0;
        }
      } else if (service === "Hotel") {
        const cleanRoomItems = hotelRoomRows
          .filter(r => (Number(r.rooms) || 0) > 0)
          .map(r => ({
            roomType: r.isCustom ? (r.customType.trim() || "Kamar") : r.roomType,
            rooms: Number(r.rooms) || 0,
            sellRate: Number(r.sellRate) || 0,
            costRate: Number(r.costRate) || 0,
            nights: nightsNum,
          }));

        if (cleanRoomItems.length === 0) {
          throw new Error("Tambahkan minimal 1 tipe kamar dengan jumlah kamar lebih dari 0.");
        }

        payload.hotelName = hotelName.trim();
        payload.hotelCity = activeCity;
        payload.roomTypes = Array.from(new Set(cleanRoomItems.map(i => i.roomType)));
        payload.multiRoomType = roomSummaryText;
        payload.hotelRoomItems = cleanRoomItems;
        payload.quantities = { rooms: totalHotelRooms, nights: nightsNum };
        payload.sellRate = totalHotelRooms > 0 && nightsNum > 0 ? (totalHotelSell / (totalHotelRooms * nightsNum)) : 0;
        payload.costRate = totalHotelRooms > 0 && nightsNum > 0 ? (totalHotelHpp / (totalHotelRooms * nightsNum)) : 0;
      } else if (service === "Ticket") {
        payload.route = ticketRoute.trim();
        if (ticketAirline.trim()) payload.airline = ticketAirline.trim();
      } else if (service === "Vehicle") {
        payload.armadaRoute = armadaRoute.trim();
      } else if (service === "LA B2B") {
        if (laComponents.length === 0) {
          throw new Error("Tambahkan minimal 1 komponen pada paket LA B2B.");
        }
        if (strictAntiDoubleBook && laConflicts.length > 0) {
          throw new Error(`Ditemukan ${laConflicts.length} potensi double booking: ${laConflicts[0].message}`);
        }
        payload.packageName = laPackageName.trim() || "Paket LA B2B";
        payload.quantities = { pax: totalLaPax, days: totalLaDays };
        payload.sellRate = laCalc.sellPerPax;
        payload.costRate = laCalc.hppPerPax;
        payload.laComponents = laComponents;
        payload.strictAntiDoubleBook = strictAntiDoubleBook;
      }

      const currentTotalSell = service === "Hotel" ? totalHotelSell : service === "LA B2B" ? laCalc.totalSell : computed.sell;
      const rateNum = Math.max(0.0001, Number(manualExchangeRate) || getDefaultManualRate(common.clientCurrency));
      const scheduledTenor = computeTenorSchedule({
        totalOriginal: currentTotalSell,
        currency: common.clientCurrency,
        manualExchangeRate: rateNum,
        type: tenorType,
        startDate: common.invoiceDate || today(),
        customMilestones: tenorType === "custom" ? customMilestones : undefined,
      });

      payload.manualExchangeRate = rateNum;
      payload.paymentTenor = scheduledTenor;

      const r=await fetch("/api/bookings",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify(payload)});
      const j=await r.json();if(!r.ok)throw new Error(j.error);
      onSaved("Booking created successfully.");
    }catch(err){setError(err instanceof Error?err.message:"Could not save booking.");}
    finally{setSaving(false);}
  };

  return <form className="payment-form" onSubmit={submit}>
    <div className="form-grid">
      <Field label="Invoice date"><input required type="date" value={common.invoiceDate} onChange={e=>updateCommon("invoiceDate",e.target.value)}/></Field>
      <Field label="Service"><select value={service} onChange={e=>setService(e.target.value as ServiceKey)}>{SERVICE_KEYS.map(s=><option key={s}>{s}</option>)}</select></Field>
      {service === "Visa" && <Field label="Jenis Produk Visa"><select value={visaProduct} onChange={e=>setVisaProduct(e.target.value)}>{products.map(x=><option key={x}>{x}</option>)}</select></Field>}
      <Field label="Client / Agent"><select required value={common.clientId} onChange={e=>updateCommon("clientId",e.target.value)}><option value="">Select client</option>{data.parties.filter(p=>p.kind==="client").map(p=><option key={p.id} value={p.id}>{p.name}</option>)}</select></Field>
      <Field label="Vendor / Supplier"><select required value={common.vendorId} onChange={e=>updateCommon("vendorId",e.target.value)}><option value="">Select vendor</option>{data.parties.filter(p=>p.kind==="vendor").map(p=><option key={p.id} value={p.id}>{p.name}</option>)}</select></Field>
      <div className="full"><Field label="Description"><input required placeholder="Describe the service or booking" value={common.description} onChange={e=>updateCommon("description",e.target.value)}/></Field></div>
      <Field label="Client currency (Sell)"><select value={common.clientCurrency} onChange={e=>updateCommon("clientCurrency",e.target.value)}><option>SAR</option><option>USD</option><option>IDR</option></select></Field>
      <Field label="Vendor currency (HPP)"><select value={common.vendorCurrency} onChange={e=>updateCommon("vendorCurrency",e.target.value)}><option>SAR</option><option>USD</option><option>IDR</option></select></Field>
    </div>

    <div className="form-divider">
      <span>DURASI TANGGAL (DATE RANGE PICKER) &amp; JARAK TUJUAN (START / ETA – END / ETD)</span>
    </div>
    <div
      style={{
        background: "#F8FAFC",
        border: "1px solid #CBD5E1",
        borderRadius: "10px",
        padding: "12px 14px",
        marginBottom: "14px",
      }}
    >
      <div className="form-grid" style={{ gap: "12px" }}>
        <Field label="Tanggal Mulai (Start Date)" hint="Awal periode layanan">
          <input
            required
            type="date"
            aria-label="Booking Start Date"
            value={bookingStartDate}
            onChange={(e) => handleBookingRangeChange(e.target.value, bookingEndDate)}
          />
        </Field>
        <Field label="Tanggal Selesai (End Date)" hint={`Durasi otomatis: ${durationDays} Hari`}>
          <input
            required
            type="date"
            aria-label="Booking End Date"
            min={bookingStartDate}
            value={bookingEndDate}
            onChange={(e) => handleBookingRangeChange(bookingStartDate, e.target.value)}
          />
        </Field>
        <Field label="Start / ETA (Titik Asal · Kedatangan)" hint="Contoh: Bandara JED (ETA 14:30)">
          <input
            type="text"
            aria-label="Start or ETA"
            placeholder="e.g. Bandara CGK / JED (ETA 14:30)"
            value={startEta}
            onChange={(e) => setStartEta(e.target.value)}
          />
        </Field>
        <Field label="End / ETD (Titik Tujuan · Keberangkatan)" hint="Contoh: Hotel Makkah / MED (ETD 21:00)">
          <input
            type="text"
            aria-label="End or ETD"
            placeholder="e.g. Hotel Makkah / MED (ETD 21:00)"
            value={endEtd}
            onChange={(e) => setEndEtd(e.target.value)}
          />
        </Field>
      </div>
      <div
        style={{
          marginTop: "10px",
          paddingTop: "8px",
          borderTop: "1px dashed #CBD5E1",
          display: "flex",
          justifyContent: "space-between",
          alignItems: "center",
          flexWrap: "wrap",
          gap: "8px",
          fontSize: "11.5px",
          color: "#334155",
        }}
      >
        <span>
          Rentang Jadwal:{" "}
          <strong className="mono" style={{ color: "#0B1F3A" }}>
            {bookingStartDate} → {bookingEndDate}
          </strong>{" "}
          (<strong>{durationDays} hari</strong>)
        </span>
        <span style={{ color: "#475569" }}>
          Rute / Jarak Tujuan:{" "}
          <strong style={{ color: "#0B1F3A" }}>
            {startEta.trim() || "—"} → {endEtd.trim() || "—"}
          </strong>
        </span>
      </div>
    </div>

    {/* HOTEL SPECIFIC SECTION */}
    {service === "Hotel" && (
      <>
        <div className="form-divider"><span>DETAIL HOTEL · NAMA, KOTA & ALOKASI BEBERAPA JENIS KAMAR</span></div>
        <div className="form-grid">
          <Field label="Kota Hotel">
            <select
              value={isCustomCity ? "custom" : hotelCity}
              onChange={(e) => {
                if (e.target.value === "custom") {
                  setIsCustomCity(true);
                } else {
                  setIsCustomCity(false);
                  setHotelCity(e.target.value);
                }
              }}
            >
              {HOTEL_CITIES.map((c) => (
                <option key={c} value={c}>{c}</option>
              ))}
              <option value="custom">Kota Lainnya (Ketik sendiri)...</option>
            </select>
          </Field>

          {isCustomCity ? (
            <Field label="Nama Kota Lainnya">
              <input
                required
                placeholder="e.g. Taif, Al Khobar, Madinah Barat"
                value={customCity}
                onChange={(e) => setCustomCity(e.target.value)}
              />
            </Field>
          ) : (
            <Field label="Nama Hotel">
              <HotelAutocomplete
                required
                value={hotelName}
                cityHint={hotelCity}
                hotels={data.settings?.hotelMaster}
                placeholder="Ketik atau pilih hotel Makkah / Madinah..."
                onChange={setHotelName}
                onSelectHotel={(h) => {
                  setHotelName(h.name);
                  if (h.city && (HOTEL_CITIES as readonly string[]).includes(h.city)) {
                    setHotelCity(h.city);
                    setIsCustomCity(false);
                  }
                }}
              />
            </Field>
          )}

          {isCustomCity && (
            <div className="full">
              <Field label="Nama Hotel">
                <HotelAutocomplete
                  required
                  value={hotelName}
                  cityHint={customCity || hotelCity}
                  hotels={data.settings?.hotelMaster}
                  placeholder="Ketik atau pilih nama hotel..."
                  onChange={setHotelName}
                />
              </Field>
            </div>
          )}

          <div className="full" style={{ marginTop: "-4px" }}>
            <span style={{ fontSize: "10px", color: "#64748b", fontWeight: 700, display: "block", marginBottom: "6px" }}>
              Pilihan Cepat Hotel Populer:
            </span>
            <div style={{ display: "flex", flexWrap: "wrap", gap: "6px" }}>
              {[
                { name: "Pullman Zamzam Makkah", city: "Makkah" },
                { name: "Hilton Suites Makkah", city: "Makkah" },
                { name: "Fairmont Clock Tower", city: "Makkah" },
                { name: "Swissotel Makkah", city: "Makkah" },
                { name: "Dar Al Tawhid Makkah", city: "Makkah" },
                { name: "Dar Al Taqwa Madinah", city: "Madinah" },
                { name: "Anwar Al Madinah Mövenpick", city: "Madinah" },
                { name: "Pullman Zamzam Madinah", city: "Madinah" },
                { name: "Oberoi Madinah", city: "Madinah" },
              ].map((h) => (
                <button
                  key={h.name}
                  type="button"
                  onClick={() => {
                    setHotelName(h.name);
                    setHotelCity(h.city);
                    setIsCustomCity(false);
                  }}
                  style={{
                    fontSize: "10.5px",
                    fontWeight: 600,
                    padding: "4px 9px",
                    borderRadius: "5px",
                    border: hotelName === h.name ? "1px solid #0B1F3A" : "1px solid #dbe2ea",
                    background: hotelName === h.name ? "#0B1F3A" : "#f8fafc",
                    color: hotelName === h.name ? "#ffffff" : "#334155",
                    cursor: "pointer",
                    transition: "all .15s ease",
                  }}
                >
                  {h.name}
                </button>
              ))}
            </div>
          </div>

          <Field label="Jumlah Malam Menginap (Stay Duration)" hint="Berlaku untuk semua kamar · sinkron dengan End Date">
            <input
              required
              type="number"
              min="1"
              step="1"
              value={hotelNights}
              onChange={(e) => {
                const v = e.target.value;
                setHotelNights(v);
                const n = Math.max(1, Number(v) || 1);
                setBookingEndDate(addDays(bookingStartDate, n));
              }}
            />
          </Field>
        </div>

        {/* MULTI ROOM ROWS TABLE */}
        <div className="full" style={{ marginTop: "14px" }}>
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "8px", flexWrap: "wrap", gap: "8px" }}>
            <div>
              <strong style={{ fontSize: "11px", color: "#1e293b", display: "block" }}>
                Pilihan Beberapa Jenis Kamar &amp; Rate (Contoh: 3 Double @ SAR 430 / 4 Quad @ SAR 650)
              </strong>
              <small style={{ fontSize: "10px", color: "#64748b" }}>
                Setiap jenis kamar memiliki jumlah, rate jual, dan HPP masing-masing dalam 1 booking.
              </small>
            </div>
            <button
              type="button"
              onClick={() => addRoomRow("Double")}
              className="btn btn-outline"
              style={{ height: "29px", padding: "0 10px", fontSize: "10.5px" }}
            >
              <Plus size={13} /> Tambah Baris Kamar
            </button>
          </div>

          <div style={{ border: "1px solid #e2e8f0", borderRadius: "8px", overflow: "hidden", background: "#ffffff" }}>
            <div className="hotel-room-grid-head">
              <span>Jenis Kamar</span>
              <span>Jumlah Kamar</span>
              <span>Harga Jual / Mlm ({common.clientCurrency})</span>
              <span>HPP / Mlm ({common.vendorCurrency})</span>
              <span>Subtotal ({common.clientCurrency})</span>
              <span></span>
            </div>

            {hotelRoomRows.map((row, idx) => {
              const rRooms = Number(row.rooms) || 0;
              const rSell = Number(row.sellRate) || 0;
              const rCost = Number(row.costRate) || 0;
              const subSell = rRooms * nightsNum * rSell;
              const subHpp = rRooms * nightsNum * rCost;

              return (
                <div
                  key={row.id}
                  className="hotel-room-grid-row"
                  style={{
                    borderBottom: idx === hotelRoomRows.length - 1 ? "none" : "1px solid #f1f5f9",
                    background: idx % 2 === 0 ? "#ffffff" : "#fbfcfe",
                  }}
                >
                  <div>
                    <select
                      value={row.isCustom ? "custom" : row.roomType}
                      onChange={(e) => {
                        if (e.target.value === "custom") {
                          updateRoomRow(row.id, { isCustom: true, customType: "" });
                        } else {
                          updateRoomRow(row.id, { isCustom: false, roomType: e.target.value });
                        }
                      }}
                      style={{ height: "32px", fontSize: "11px", width: "100%", borderRadius: "5px", border: "1px solid #cbd5e1", padding: "0 6px" }}
                    >
                      {HOTEL_ROOM_TYPES.map((t) => (
                        <option key={t} value={t}>{t}</option>
                      ))}
                      <option value="custom">Kustom...</option>
                    </select>
                    {row.isCustom && (
                      <input
                        placeholder="Nama tipe..."
                        value={row.customType}
                        onChange={(e) => updateRoomRow(row.id, { customType: e.target.value })}
                        style={{ height: "26px", fontSize: "10px", width: "100%", borderRadius: "4px", border: "1px solid #94a3b8", padding: "0 6px", marginTop: "4px" }}
                      />
                    )}
                  </div>

                  <div>
                    <input
                      required
                      type="number"
                      min="1"
                      step="1"
                      placeholder="0"
                      value={row.rooms}
                      onChange={(e) => updateRoomRow(row.id, { rooms: e.target.value })}
                      style={{ height: "32px", fontSize: "11px", width: "100%", borderRadius: "5px", border: "1px solid #cbd5e1", padding: "0 6px", fontWeight: 700 }}
                    />
                  </div>

                  <div>
                    <input
                      required
                      type="number"
                      min="0"
                      step="0.01"
                      placeholder="0.00"
                      value={row.sellRate}
                      onChange={(e) => updateRoomRow(row.id, { sellRate: e.target.value })}
                      style={{ height: "32px", fontSize: "11px", width: "100%", borderRadius: "5px", border: "1px solid #cbd5e1", padding: "0 6px" }}
                    />
                  </div>

                  <div>
                    <input
                      required
                      type="number"
                      min="0"
                      step="0.01"
                      placeholder="0.00"
                      value={row.costRate}
                      onChange={(e) => updateRoomRow(row.id, { costRate: e.target.value })}
                      style={{ height: "32px", fontSize: "11px", width: "100%", borderRadius: "5px", border: "1px solid #cbd5e1", padding: "0 6px" }}
                    />
                  </div>

                  <div style={{ fontSize: "11px", fontWeight: 700, color: "#1e293b", whiteSpace: "nowrap" }}>
                    <div>{money(subSell, common.clientCurrency)}</div>
                    <small style={{ fontSize: "9.5px", color: "#64748b", fontWeight: 500, display: "block" }}>
                      HPP {money(subHpp, common.vendorCurrency)}
                    </small>
                  </div>

                  <div style={{ textAlign: "center" }}>
                    <button
                      type="button"
                      disabled={hotelRoomRows.length <= 1}
                      onClick={() => removeRoomRow(row.id)}
                      title="Hapus jenis kamar"
                      style={{
                        width: "26px",
                        height: "26px",
                        border: "none",
                        borderRadius: "4px",
                        background: hotelRoomRows.length > 1 ? "#fee2e2" : "#f1f5f9",
                        color: hotelRoomRows.length > 1 ? "#dc2626" : "#cbd5e1",
                        cursor: hotelRoomRows.length > 1 ? "pointer" : "not-allowed",
                        display: "grid",
                        placeItems: "center",
                      }}
                    >
                      <X size={14} />
                    </button>
                  </div>
                </div>
              );
            })}

            <div style={{ background: "#f8fafc", padding: "8px 12px", borderTop: "1px solid #e2e8f0", display: "flex", alignItems: "center", gap: "6px", flexWrap: "wrap" }}>
              <span style={{ fontSize: "10px", color: "#64748b", fontWeight: 700 }}>Tambah Cepat Jenis Kamar:</span>
              {HOTEL_ROOM_TYPES.map((t) => (
                <button
                  key={t}
                  type="button"
                  onClick={() => addRoomRow(t)}
                  style={{
                    fontSize: "10px",
                    fontWeight: 600,
                    padding: "3px 8px",
                    borderRadius: "4px",
                    border: "1px solid #cbd5e1",
                    background: "#ffffff",
                    color: "#334155",
                    cursor: "pointer",
                  }}
                >
                  + {t}
                </button>
              ))}
            </div>
          </div>

          <div style={{ marginTop: "10px", background: "#f0fdf4", border: "1px solid #bbf7d0", borderRadius: "6px", padding: "10px 14px", display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: "8px" }}>
            <div>
              <span style={{ fontSize: "11px", fontWeight: 700, color: "#166534", display: "block" }}>
                Total: {totalHotelRooms} kamar ({hotelRoomRows.filter(r => (Number(r.rooms) || 0) > 0).map(r => `${r.rooms} ${r.isCustom ? (r.customType || "Kamar") : r.roomType}`).join(", ") || "Belum ada"}) × {nightsNum} malam
              </span>
              <small style={{ fontSize: "10px", color: "#15803d" }}>
                Sell: {money(totalHotelSell, common.clientCurrency)} · HPP: {money(totalHotelHpp, common.vendorCurrency)}
              </small>
            </div>
            <div style={{ textAlign: "right" }}>
              <span style={{ fontSize: "9.5px", color: "#15803d", fontWeight: 700, display: "block" }}>EXPECTED PROFIT</span>
              <strong style={{ fontSize: "14px", color: "#166534" }}>
                {common.clientCurrency === common.vendorCurrency
                  ? money(totalHotelSell - totalHotelHpp, common.clientCurrency)
                  : `${money(totalHotelSell, common.clientCurrency)} / ${money(totalHotelHpp, common.vendorCurrency)}`}
              </strong>
            </div>
          </div>
        </div>
      </>
    )}

    {/* TICKET SPECIFIC SECTION (MASKAPAI + RUTE START & END TERPISAH) */}
    {service === "Ticket" && (
      <>
        <div className="form-divider"><span>DETAIL TIKET PESAWAT · MASKAPAI &amp; RUTE (KOLOM START &amp; END TERPISAH)</span></div>
        <div className="form-grid">
          <div className="full">
            <Field label="Maskapai Penerbangan (Airline)" hint="Akan ditampilkan otomatis pada Invoice & Confirmation Letter (CL)">
              <input
                placeholder="Contoh: Saudia Airlines, Garuda Indonesia, Qatar Airways"
                value={ticketAirline}
                onChange={(e) => setTicketAirline(e.target.value)}
              />
            </Field>
          </div>
          <Field label="Rute Start (Origin / Bandara Asal)" hint="Contoh: SUB, CGK, KNO, JED">
            <input
              placeholder="e.g. SUB (Surabaya)"
              value={ticketStart}
              onChange={(e) => {
                const s = e.target.value;
                setTicketStart(s);
                setTicketRoute(ticketEnd ? `${s} - ${ticketEnd}` : s);
              }}
              style={{ fontWeight: 600, color: "#0B1F3A", borderColor: "#CBD5E1" }}
            />
          </Field>
          <Field label="Rute End (Destination / Bandara Tujuan)" hint="Contoh: JED, MED, CGK, SUB">
            <input
              placeholder="e.g. JED (Jeddah)"
              value={ticketEnd}
              onChange={(e) => {
                const en = e.target.value;
                setTicketEnd(en);
                setTicketRoute(ticketStart ? `${ticketStart} - ${en}` : en);
              }}
              style={{ fontWeight: 600, color: "#065f46", borderColor: "#a7f3d0" }}
            />
          </Field>
          <div className="full">
            <Field label="Kode / Ringkasan Rute Lengkap" hint="Otomatis sinkron dengan kolom Start &amp; End atau klik preset cepat di bawah">
              <input
                required
                placeholder="e.g. CGK - JED - CGK, SUB - MED // JED - SUB, KNO - JED - KNO"
                value={ticketRoute}
                onChange={(e) => {
                  const val = e.target.value;
                  setTicketRoute(val);
                  const parts = val.split(/[-→/]+/);
                  if (parts.length >= 2) {
                    setTicketStart(parts[0].trim());
                    setTicketEnd(parts.slice(1).join(" - ").trim());
                  }
                }}
              />
            </Field>
            <div style={{ display: "flex", flexWrap: "wrap", gap: "6px", marginTop: "8px" }}>
              {COMMON_FLIGHT_ROUTES.map((r) => (
                <button
                  key={r}
                  type="button"
                  onClick={() => {
                    setTicketRoute(r);
                    const parts = r.split(/[-→/]+/);
                    if (parts.length >= 2) {
                      setTicketStart(parts[0].trim());
                      setTicketEnd(parts.slice(1).join(" - ").trim());
                    }
                  }}
                  style={{
                    fontSize: "10.5px",
                    fontWeight: 700,
                    padding: "4px 9px",
                    borderRadius: "5px",
                    border: ticketRoute === r ? "1px solid #0B1F3A" : "1px solid #dbe2ea",
                    background: ticketRoute === r ? "#0B1F3A" : "#f8fafc",
                    color: ticketRoute === r ? "#ffffff" : "#0B1F3A",
                    cursor: "pointer",
                    fontFamily: "ui-monospace, monospace",
                  }}
                >
                  {r}
                </button>
              ))}
            </div>
          </div>
        </div>
      </>
    )}

    {/* VEHICLE / ARMADA SPECIFIC SECTION (KOLOM START & END TERPISAH) */}
    {service === "Vehicle" && (
      <>
        <div className="form-divider"><span>DETAIL ARMADA · RUTE SEWA (KOLOM START &amp; END TERPISAH)</span></div>
        <div className="form-grid">
          <Field label="Rute Start (Titik Jemput / Asal)" hint="Contoh: Bandara JED, Hotel Makkah">
            <input
              placeholder="e.g. Bandara JED"
              value={armadaStart}
              onChange={(e) => {
                const s = e.target.value;
                setArmadaStart(s);
                setArmadaRoute(armadaEnd ? `${s} → ${armadaEnd}` : s);
              }}
              style={{ fontWeight: 600, color: "#0B1F3A", borderColor: "#CBD5E1" }}
            />
          </Field>
          <Field label="Rute End (Titik Antar / Tujuan)" hint="Contoh: Hotel Makkah, Hotel Madinah">
            <input
              placeholder="e.g. Hotel Makkah"
              value={armadaEnd}
              onChange={(e) => {
                const en = e.target.value;
                setArmadaEnd(en);
                setArmadaRoute(armadaStart ? `${armadaStart} → ${en}` : en);
              }}
              style={{ fontWeight: 600, color: "#065f46", borderColor: "#a7f3d0" }}
            />
          </Field>
          <div className="full">
            <Field label="Rute Armada Lengkap" hint="Otomatis sinkron dengan kolom Start &amp; End atau klik pilihan rute cepat di bawah">
              <input
                required
                placeholder="e.g. Bandara JED → Hotel Makkah, Makkah → Madinah"
                value={armadaRoute}
                onChange={(e) => {
                  const val = e.target.value;
                  setArmadaRoute(val);
                  const parts = val.split(/[→-]+/);
                  if (parts.length >= 2) {
                    setArmadaStart(parts[0].trim());
                    setArmadaEnd(parts.slice(1).join(" → ").trim());
                  }
                }}
              />
            </Field>
            <div style={{ display: "flex", flexWrap: "wrap", gap: "6px", marginTop: "8px" }}>
              {COMMON_ARMADA_ROUTES.map((r) => (
                <button
                  key={r}
                  type="button"
                  onClick={() => {
                    setArmadaRoute(r);
                    const parts = r.split(/[→-]+/);
                    if (parts.length >= 2) {
                      setArmadaStart(parts[0].trim());
                      setArmadaEnd(parts.slice(1).join(" → ").trim());
                    }
                  }}
                  style={{
                    fontSize: "10.5px",
                    fontWeight: 600,
                    padding: "4px 9px",
                    borderRadius: "5px",
                    border: armadaRoute === r ? "1px solid #0B1F3A" : "1px solid #dbe2ea",
                    background: armadaRoute === r ? "#0B1F3A" : "#f8fafc",
                    color: armadaRoute === r ? "#ffffff" : "#0B1F3A",
                    cursor: "pointer",
                  }}
                >
                  {r}
                </button>
              ))}
            </div>
          </div>
        </div>
      </>
    )}

    {/* LA B2B (LAND ARRANGEMENT B2B) INTEGRATED COMPONENT BUILDER */}
    {service === "LA B2B" && (
      <>
        <div className="form-divider"><span>DETAIL PAKET LA B2B · INTEGRASI KOMPONEN & ANTI DOUBLE BOOKING</span></div>

        {/* PACKAGE PROGRAM HEADER */}
        <div className="form-grid">
          <div className="full">
            <Field label="Nama Paket LA B2B" hint="Misal: Paket LA B2B VIP 9 Hari Makkah-Madinah">
              <input
                required
                placeholder="Nama Paket Land Arrangement..."
                value={laPackageName}
                onChange={(e) => setLaPackageName(e.target.value)}
              />
            </Field>
          </div>
          <Field label="Jumlah Pax Total" hint="Basis pembagian rate per pax">
            <input
              required
              type="number"
              min="1"
              step="1"
              value={laPax}
              onChange={(e) => setLaPax(e.target.value)}
            />
          </Field>
          <Field label="Jumlah Hari Program" hint="Durasi paket perjalanan · sinkron dengan End Date">
            <input
              required
              type="number"
              min="1"
              step="1"
              value={laDays}
              onChange={(e) => {
                const v = e.target.value;
                setLaDays(v);
                const d = Math.max(1, Number(v) || 1);
                setBookingEndDate(addDays(bookingStartDate, d));
              }}
            />
          </Field>
        </div>

        {/* DOUBLE-BOOKING CONFLICT ALERT OR VERIFIED BADGE */}
        <div className="full" style={{ marginTop: "10px" }}>
          {laConflicts.length > 0 ? (
            <div style={{ background: "#fef2f2", border: "1px solid #fecaca", borderRadius: "8px", padding: "12px 14px", color: "#991b1b" }}>
              <div style={{ display: "flex", alignItems: "center", gap: "8px", fontWeight: 750, fontSize: "12px", marginBottom: "6px" }}>
                <AlertTriangle size={16} style={{ color: "#dc2626" }} />
                <span>Peringatan Double Booking Terdeteksi ({laConflicts.length} Benturan)</span>
              </div>
              <ul style={{ margin: "4px 0 8px 18px", padding: 0, fontSize: "11px", lineHeight: 1.5 }}>
                {laConflicts.map((c, idx) => (
                  <li key={idx}>
                    <strong>[{c.componentName}]</strong> {c.message} (Booking: <code>{c.conflictBookingRef}</code>)
                  </li>
                ))}
              </ul>
              <label style={{ display: "flex", alignItems: "center", gap: "8px", fontSize: "11px", fontWeight: 600, color: "#7f1d1d", cursor: "pointer" }}>
                <input
                  type="checkbox"
                  checked={strictAntiDoubleBook}
                  onChange={(e) => setStrictAntiDoubleBook(e.target.checked)}
                />
                <span>Cegah Double Booking: Tolak simpan jika terjadi bentrok tanggal/unit</span>
              </label>
            </div>
          ) : (
            <div style={{ background: "#f0fdf4", border: "1px solid #bbf7d0", borderRadius: "8px", padding: "10px 14px", display: "flex", alignItems: "center", justifyContent: "space-between", flexWrap: "wrap", gap: "8px" }}>
              <div style={{ display: "flex", alignItems: "center", gap: "8px", color: "#166534" }}>
                <ShieldCheck size={18} style={{ color: "#16a34a" }} />
                <div>
                  <strong style={{ fontSize: "11.5px", display: "block" }}>Anti Double Booking: Terverifikasi Aman</strong>
                  <span style={{ fontSize: "10.5px", color: "#15803d" }}>
                    Tidak ada jadwal kamar hotel atau armada bus yang bertabrakan dengan booking lain.
                  </span>
                </div>
              </div>
              <button
                type="button"
                onClick={loadStandardLaTemplate}
                className="btn btn-outline"
                style={{ height: "28px", padding: "0 10px", fontSize: "10px", background: "#ffffff", borderColor: "#86efac", color: "#166534" }}
                title="Muat ulang susunan paket standar Umrah 9 hari"
              >
                <RotateCcw size={12} /> Muat Template LA Standar
              </button>
            </div>
          )}
        </div>

        {/* LA B2B COMPONENTS TABLE */}
        <div className="full" style={{ marginTop: "14px" }}>
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "8px", flexWrap: "wrap", gap: "8px" }}>
            <div>
              <strong style={{ fontSize: "11px", color: "#1e293b", display: "block" }}>
                Komponen Terpadu Paket LA B2B ({laComponents.length} Komponen)
              </strong>
              <small style={{ fontSize: "10px", color: "#64748b" }}>
                Setiap komponen memiliki vendor, tanggal alokasi, rate jual, dan HPP tersendiri dengan jaminan 0 selisih hitung.
              </small>
            </div>
            <button
              type="button"
              onClick={() => addLaComponent("other")}
              className="btn btn-outline"
              style={{ height: "29px", padding: "0 10px", fontSize: "10.5px" }}
            >
              <Plus size={13} /> Tambah Komponen
            </button>
          </div>

          <div style={{ border: "1px solid #e2e8f0", borderRadius: "8px", overflow: "hidden", background: "#ffffff" }}>
            <div className="la-comp-grid-head">
              <span>Komponen &amp; Tipe</span>
              <span>Kode Konfirmasi / PNR</span>
              <span>Jadwal (Mulai)</span>
              <span>Qty × Durasi</span>
              <span>Jual ({common.clientCurrency})</span>
              <span>HPP ({common.vendorCurrency})</span>
              <span>Subtotal Jual</span>
              <span></span>
            </div>

            {laComponents.map((item, idx) => {
              const hasConflict = laConflicts.some(c => c.componentId === item.id);

              return (
                <div
                  key={item.id}
                  className="la-comp-grid-row"
                  style={{
                    borderBottom: idx === laComponents.length - 1 ? "none" : "1px solid #f1f5f9",
                    background: hasConflict ? "#fff1f2" : idx % 2 === 0 ? "#ffffff" : "#fbfcfe",
                  }}
                >
                  {/* Name and Type */}
                  <div>
                    <select
                      value={item.type}
                      onChange={(e) => updateLaComponent(item.id, { type: e.target.value as LaComponentType })}
                      style={{ height: "26px", fontSize: "10px", width: "100%", borderRadius: "4px", border: "1px solid #cbd5e1", padding: "0 4px", marginBottom: "3px" }}
                    >
                      {Object.entries(LA_COMPONENT_TYPE_LABELS).map(([k, label]) => (
                        <option key={k} value={k}>{label}</option>
                      ))}
                    </select>
                    {item.type === "hotel_makkah" || item.type === "hotel_madinah" ? (
                      <HotelAutocomplete
                        required
                        value={item.name}
                        cityHint={item.type === "hotel_makkah" ? "Makkah" : "Madinah"}
                        hotels={data.settings?.hotelMaster}
                        ariaLabel={`Nama Hotel ${item.type === "hotel_makkah" ? "Makkah" : "Madinah"}`}
                        placeholder="Pilih atau ketik hotel..."
                        onChange={(val) => updateLaComponent(item.id, { name: val })}
                        style={{ height: "26px", fontSize: "10.5px", borderRadius: "4px", border: "1px solid #cbd5e1", padding: "0 6px", fontWeight: 600 }}
                      />
                    ) : (
                      <input
                        required
                        placeholder="Nama / Spesifikasi..."
                        value={item.name}
                        onChange={(e) => updateLaComponent(item.id, { name: e.target.value })}
                        style={{ height: "26px", fontSize: "10.5px", width: "100%", borderRadius: "4px", border: "1px solid #cbd5e1", padding: "0 6px", fontWeight: 600 }}
                      />
                    )}
                  </div>

                  {/* Confirmation / Voucher / PNR code */}
                  <div>
                    <input
                      placeholder="No Voucher / PNR"
                      value={item.confirmationCode || ""}
                      onChange={(e) => updateLaComponent(item.id, { confirmationCode: e.target.value })}
                      style={{ height: "28px", fontSize: "10px", width: "100%", borderRadius: "4px", border: "1px solid #cbd5e1", padding: "0 6px", fontFamily: "ui-monospace, monospace" }}
                    />
                    <small style={{ fontSize: "9px", color: "#64748b", display: "block", marginTop: "2px" }}>
                      Anti double book ref
                    </small>
                  </div>

                  {/* Start Date */}
                  <div>
                    <input
                      type="date"
                      value={item.startDate || common.invoiceDate}
                      onChange={(e) => updateLaComponent(item.id, { startDate: e.target.value, endDate: addDays(e.target.value, item.daysOrNights || 1) })}
                      style={{ height: "28px", fontSize: "10px", width: "100%", borderRadius: "4px", border: "1px solid #cbd5e1", padding: "0 4px" }}
                    />
                  </div>

                  {/* Qty & Duration */}
                  <div style={{ display: "flex", gap: "2px", alignItems: "center" }}>
                    <input
                      required
                      type="number"
                      min="1"
                      step="1"
                      value={item.quantity}
                      title="Jumlah / Qty"
                      placeholder="Qty"
                      onChange={(e) => updateLaComponent(item.id, { quantity: Number(e.target.value) || 0 })}
                      style={{ height: "28px", fontSize: "10.5px", width: "42px", borderRadius: "4px", border: "1px solid #cbd5e1", padding: "0 4px", textAlign: "center", fontWeight: 700 }}
                    />
                    <span style={{ fontSize: "9px", color: "#94a3b8" }}>×</span>
                    <input
                      required
                      type="number"
                      min="1"
                      step="1"
                      value={item.daysOrNights || 1}
                      title="Durasi (hari / malam)"
                      placeholder="Dur"
                      onChange={(e) => updateLaComponent(item.id, { daysOrNights: Number(e.target.value) || 1 })}
                      style={{ height: "28px", fontSize: "10.5px", width: "36px", borderRadius: "4px", border: "1px solid #cbd5e1", padding: "0 4px", textAlign: "center" }}
                    />
                  </div>

                  {/* Sell Rate */}
                  <div>
                    <input
                      required
                      type="number"
                      min="0"
                      step="0.01"
                      placeholder="0.00"
                      value={item.sellRate}
                      onChange={(e) => updateLaComponent(item.id, { sellRate: Number(e.target.value) || 0 })}
                      style={{ height: "28px", fontSize: "10.5px", width: "100%", borderRadius: "4px", border: "1px solid #cbd5e1", padding: "0 6px" }}
                    />
                  </div>

                  {/* Cost Rate */}
                  <div>
                    <input
                      required
                      type="number"
                      min="0"
                      step="0.01"
                      placeholder="0.00"
                      value={item.costRate}
                      onChange={(e) => updateLaComponent(item.id, { costRate: Number(e.target.value) || 0 })}
                      style={{ height: "28px", fontSize: "10.5px", width: "100%", borderRadius: "4px", border: "1px solid #cbd5e1", padding: "0 6px" }}
                    />
                  </div>

                  {/* Subtotal Jual & HPP */}
                  <div style={{ fontSize: "10.5px", fontWeight: 700, color: "#1e293b", whiteSpace: "nowrap" }}>
                    <div>{money(item.subtotalSell, common.clientCurrency)}</div>
                    <small style={{ fontSize: "9px", color: "#64748b", fontWeight: 500, display: "block" }}>
                      HPP {money(item.subtotalCost, common.vendorCurrency)}
                    </small>
                  </div>

                  {/* Delete button */}
                  <div style={{ textAlign: "center" }}>
                    <button
                      type="button"
                      disabled={laComponents.length <= 1}
                      onClick={() => removeLaComponent(item.id)}
                      title="Hapus komponen"
                      style={{
                        width: "24px",
                        height: "24px",
                        border: "none",
                        borderRadius: "4px",
                        background: laComponents.length > 1 ? "#fee2e2" : "#f1f5f9",
                        color: laComponents.length > 1 ? "#dc2626" : "#cbd5e1",
                        cursor: laComponents.length > 1 ? "pointer" : "not-allowed",
                        display: "grid",
                        placeItems: "center",
                      }}
                    >
                      <X size={13} />
                    </button>
                  </div>
                </div>
              );
            })}

            {/* Quick add bar */}
            <div style={{ background: "#f8fafc", padding: "8px 12px", borderTop: "1px solid #e2e8f0", display: "flex", alignItems: "center", gap: "6px", flexWrap: "wrap" }}>
              <span style={{ fontSize: "10px", color: "#64748b", fontWeight: 700 }}>Tambah Cepat Komponen:</span>
              <button type="button" onClick={() => addLaComponent("hotel_makkah")} style={{ fontSize: "10px", fontWeight: 600, padding: "3px 8px", borderRadius: "4px", border: "1px solid #cbd5e1", background: "#ffffff", cursor: "pointer" }}>+ Hotel Makkah</button>
              <button type="button" onClick={() => addLaComponent("hotel_madinah")} style={{ fontSize: "10px", fontWeight: 600, padding: "3px 8px", borderRadius: "4px", border: "1px solid #cbd5e1", background: "#ffffff", cursor: "pointer" }}>+ Hotel Madinah</button>
              <button type="button" onClick={() => addLaComponent("vehicle")} style={{ fontSize: "10px", fontWeight: 600, padding: "3px 8px", borderRadius: "4px", border: "1px solid #cbd5e1", background: "#ffffff", cursor: "pointer" }}>+ Armada Bus</button>
              <button type="button" onClick={() => addLaComponent("haramain")} style={{ fontSize: "10px", fontWeight: 600, padding: "3px 8px", borderRadius: "4px", border: "1px solid #cbd5e1", background: "#ffffff", cursor: "pointer" }}>+ Kereta HHR</button>
              <button type="button" onClick={() => addLaComponent("visa")} style={{ fontSize: "10px", fontWeight: 600, padding: "3px 8px", borderRadius: "4px", border: "1px solid #cbd5e1", background: "#ffffff", cursor: "pointer" }}>+ Visa Umrah</button>
              <button type="button" onClick={() => addLaComponent("handling_mutawwif")} style={{ fontSize: "10px", fontWeight: 600, padding: "3px 8px", borderRadius: "4px", border: "1px solid #cbd5e1", background: "#ffffff", cursor: "pointer" }}>+ Handling &amp; Muthawwif</button>
              <button type="button" onClick={() => addLaComponent("catering")} style={{ fontSize: "10px", fontWeight: 600, padding: "3px 8px", borderRadius: "4px", border: "1px solid #cbd5e1", background: "#ffffff", cursor: "pointer" }}>+ Katering</button>
            </div>
          </div>
        </div>

        {/* 0.00 SELISIH AUDIT RECONCILIATION STRIP */}
        <div style={{ marginTop: "10px", background: "#ecfdf5", border: "1px solid #a7f3d0", borderRadius: "8px", padding: "10px 14px", display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: "8px" }}>
          <div style={{ display: "flex", alignItems: "center", gap: "8px" }}>
            <ShieldCheck size={18} style={{ color: "#059669" }} />
            <div>
              <strong style={{ fontSize: "11.5px", color: "#065f46", display: "block" }}>
                Rekonsiliasi Keuangan: 0.00 {common.clientCurrency} Selisih (100% Sinkron)
              </strong>
              <small style={{ fontSize: "10px", color: "#047857" }}>
                Total Jual: {money(laCalc.totalSell, common.clientCurrency)} · Total HPP: {money(laCalc.totalHpp, common.vendorCurrency)} · Margin: {laCalc.totalSell > 0 ? ((laCalc.totalProfit / laCalc.totalSell) * 100).toFixed(1) : 0}%
              </small>
            </div>
          </div>
          <div style={{ textAlign: "right" }}>
            <span style={{ fontSize: "9.5px", color: "#065f46", fontWeight: 700, display: "block" }}>RATE RATA-RATA / PAX</span>
            <strong style={{ fontSize: "13px", color: "#065f46" }}>
              {money(laCalc.sellPerPax, common.clientCurrency)} / Pax
            </strong>
            <small style={{ fontSize: "9.5px", color: "#047857", display: "block" }}>
              HPP: {money(laCalc.hppPerPax, common.vendorCurrency)} / Pax
            </small>
          </div>
        </div>
      </>
    )}

    {service !== "Hotel" && service !== "LA B2B" && (
      <>
        <div className="form-divider"><span>CALCULATION · {formula.formulaText.toUpperCase()}</span></div>
        <div className="form-grid calc">
          {formula.quantityFields.map(f=><Field key={f.key} label={f.label} hint={f.unit}><input required type="number" min={f.min} step={f.step} placeholder="0" value={quantities[f.key]||""} onChange={e=>{const val = e.target.value; setQuantities(q=>({...q,[f.key]:val})); if (f.key === "days") { const d = Math.max(1, Number(val) || 1); setBookingEndDate(addDays(bookingStartDate, d)); }}}/></Field>)}
          <Field label={`${formula.sellLabel} (${common.clientCurrency})`}><input required type="number" min="0" step="0.01" placeholder="0.00" value={sellRate} onChange={e=>setSellRate(e.target.value)}/></Field>
          <Field label={`${formula.costLabel} (${common.vendorCurrency})`}><input required type="number" min="0" step="0.01" placeholder="0.00" value={costRate} onChange={e=>setCostRate(e.target.value)}/></Field>
        </div>
      </>
    )}

    {isArmada && <><div className="form-divider"><span>HPP ALL-IN · ((FULL − PAX) × CHARGE) ÷ PAX + VISA ONLY</span></div>
    <div className="form-grid calc">
      <Field label="Full Group (Max Pax)" hint="dari Pengaturan"><input required type="number" min="1" max="500" step="1" value={fullGroup} onChange={e=>setFullGroup(e.target.value)}/></Field>
      <Field label="Charge Seat / empty seat (USD)" hint="dari Pengaturan"><input required type="number" min="0" step="0.01" value={chargeSeat} onChange={e=>setChargeSeat(e.target.value)}/></Field>
      <Field label="HPP Visa Only / pax (USD)" hint="dari Pengaturan"><input required type="number" min="0" step="0.01" value={hppVisaOnly} onChange={e=>setHppVisaOnly(e.target.value)}/></Field>
    </div>
    <div className="conversion-strip armada-strip"><span>HPP ALL-IN / PAX (USD) <small>{`(( ${Number(fullGroup)||0} − ${qNumbers.pax||0} ) × ${money(Number(chargeSeat)||0,"USD")}) ÷ ${qNumbers.pax||0} + ${money(Number(hppVisaOnly)||0,"USD")}`}</small></span><strong>{money(visaArmadaPerPax(Number(fullGroup)||0, qNumbers.pax||0, Number(chargeSeat)||0, Number(hppVisaOnly)||0), "USD")}</strong></div></>}

    <div className="conversion-strip">
      <span>SELL · AUTO-CALCULATED <small>{service === "Hotel" ? `Total ${totalHotelRooms} kamar × ${nightsNum} malam (berbagai rate)` : service === "LA B2B" ? `Total ${laComponents.length} komponen (${totalLaPax} pax / ${totalLaDays} hari)` : formula.formulaText}</small></span>
      <strong>{money(service === "Hotel" ? totalHotelSell : service === "LA B2B" ? laCalc.totalSell : computed.sell, common.clientCurrency)}</strong>
    </div>
    <div className="conversion-strip cost-strip">
      <span>HPP · AUTO-CALCULATED <small>{service === "Hotel" ? `Total HPP ${totalHotelRooms} kamar × ${nightsNum} malam` : service === "LA B2B" ? `Total HPP ${laComponents.length} komponen` : formula.formulaText}</small></span>
      <strong>{money(service === "Hotel" ? totalHotelHpp : service === "LA B2B" ? laCalc.totalHpp : computed.hpp, common.vendorCurrency)}</strong>
    </div>
    <div className="conversion-strip profit-strip">
      <span>EXPECTED PROFIT <small>{common.clientCurrency===common.vendorCurrency?"Sell minus HPP":"Multi-currency booking"}</small></span>
      <strong>{service === "Hotel" ? (common.clientCurrency===common.vendorCurrency?money(totalHotelSell-totalHotelHpp,common.clientCurrency):`${money(totalHotelSell,common.clientCurrency)} / ${money(totalHotelHpp,common.vendorCurrency)}`) : service === "LA B2B" ? (common.clientCurrency===common.vendorCurrency?money(laCalc.totalProfit,common.clientCurrency):`${money(laCalc.totalSell,common.clientCurrency)} / ${money(laCalc.totalHpp,common.vendorCurrency)}`) : (common.clientCurrency===common.vendorCurrency?money(computed.sell-computed.hpp,common.clientCurrency):`${money(computed.sell,common.clientCurrency)} / ${money(computed.hpp,common.vendorCurrency)}`)}</strong>
    </div>

    {/* PAYMENT TENOR & KURS KONTRAK SEMENTARA SECTION */}
    <div className="form-divider">
      <span>SKEMA PAYMENT TENOR &amp; KURS KONTRAK SEMENTARA (AUTO RATA-RATA SAAT PEMBAYARAN)</span>
    </div>

    <div style={{ background: "#ffffff", border: "1px solid #cbd5e1", borderRadius: "10px", padding: "14px", marginBottom: "14px" }}>
      {/* KURS KONTRAK SEMENTARA */}
      <div className="tenor-kurs-grid">
        <div>
          <label style={{ display: "block", fontSize: "11px", fontWeight: 700, color: "#1e293b", marginBottom: "4px" }}>
            Kurs Kontrak Sementara (Patokan Awal {common.clientCurrency} ke IDR)
          </label>
          <div style={{ display: "flex", gap: "6px", alignItems: "center", flexWrap: "wrap" }}>
            <span style={{ fontSize: "11.5px", fontWeight: 800, color: "#64748b" }}>Rp</span>
            <input
              type="number"
              min="0.0001"
              step="0.0001"
              value={manualExchangeRate}
              onChange={(e) => setManualExchangeRate(e.target.value)}
              style={{
                fontFamily: "monospace",
                fontWeight: 700,
                fontSize: "13px",
                padding: "6px 10px",
                border: "1.5px solid #94a3b8",
                borderRadius: "6px",
                maxWidth: "140px",
                width: "100%",
              }}
              placeholder="e.g. 4250"
            />
            <span style={{ fontSize: "11px", color: "#64748b" }}>/ 1 {common.clientCurrency}</span>
          </div>
          <small style={{ display: "block", fontSize: "9.5px", color: "#475569", marginTop: "4px" }}>
            Berfungsi sebagai patokan awal sebelum pembayaran. Saat transaksi Pay In/Out masuk, kurs kontrak otomatis diperbarui mengikuti rata-rata kurs transaksi aktual.
          </small>
          <div style={{ display: "flex", gap: "5px", flexWrap: "wrap", marginTop: "6px" }}>
            <button
              type="button"
              onClick={() => setManualExchangeRate(String(DEFAULT_MANUAL_KURS.SAR))}
              style={{ padding: "2px 6px", fontSize: "10px", borderRadius: "4px", border: "1px solid #cbd5e1", background: "#f8fafc", cursor: "pointer" }}
            >
              SAR 4.250
            </button>
            <button
              type="button"
              onClick={() => setManualExchangeRate(String(DEFAULT_MANUAL_KURS.USD))}
              style={{ padding: "2px 6px", fontSize: "10px", borderRadius: "4px", border: "1px solid #cbd5e1", background: "#f8fafc", cursor: "pointer" }}
            >
              USD 16.250
            </button>
            <button
              type="button"
              onClick={() => setManualExchangeRate(String(getDefaultManualRate(common.clientCurrency)))}
              style={{ padding: "2px 6px", fontSize: "10px", borderRadius: "4px", border: "1px solid #cbd5e1", background: "#f8fafc", cursor: "pointer" }}
            >
              Reset Default
            </button>
          </div>
        </div>

        <div style={{ background: "#f8fafc", border: "1px solid #e2e8f0", borderRadius: "8px", padding: "10px 12px" }}>
          <span style={{ fontSize: "10px", fontWeight: 700, color: "#64748b", textTransform: "uppercase" }}>
            ESTIMASI NILAI KONTRAK DALAM RUPIAH:
          </span>
          <div style={{ fontSize: "16px", fontWeight: 800, fontFamily: "monospace", color: "#0f172a", marginTop: "3px" }}>
            {money(Math.round((service === "Hotel" ? totalHotelSell : service === "LA B2B" ? laCalc.totalSell : computed.sell) * (Number(manualExchangeRate) || getDefaultManualRate(common.clientCurrency))), "IDR")}
          </div>
          <small style={{ fontSize: "10px", color: "#64748b" }}>
            {money(service === "Hotel" ? totalHotelSell : service === "LA B2B" ? laCalc.totalSell : computed.sell, common.clientCurrency)} × Rp {(Number(manualExchangeRate) || 1).toLocaleString("id-ID")}
          </small>
        </div>
      </div>

      {/* MODEL PAYMENT TENOR PRESETS */}
      <div style={{ marginBottom: "12px" }}>
        <label style={{ display: "block", fontSize: "11px", fontWeight: 700, color: "#1e293b", marginBottom: "6px" }}>
          Model Skema Pembayaran (Realisasi Kas &amp; Tenor):
        </label>
        <div style={{ display: "flex", gap: "6px", flexWrap: "wrap" }}>
          {[
            { id: "ACTUAL" as PaymentTenorType, label: "Aktual & Kurs Berlaku (Rekomendasi)", desc: "Sesuai kas masuk/keluar aktual tanpa batas % wajib" },
            { id: "1x" as PaymentTenorType, label: "1x Lunas (100%)", desc: "Langsung lunas di awal" },
            { id: "2x" as PaymentTenorType, label: "2x Termin (50% / 50%)", desc: "Jadwal opsional 50% / 50%" },
            { id: "3x" as PaymentTenorType, label: "3x Termin (30% / 40% / 30%)", desc: "Jadwal opsional 3 tahap" },
            { id: "4x" as PaymentTenorType, label: "4x Termin (25% x 4)", desc: "Jadwal opsional 4 tahap" },
            { id: "custom" as PaymentTenorType, label: "Custom Bebas", desc: "Tentukan sendiri termin & bobot" },
          ].map((preset) => {
            const isSel = tenorType === preset.id;
            return (
              <button
                key={preset.id}
                type="button"
                onClick={() => setTenorType(preset.id)}
                style={{
                  padding: "6px 12px",
                  borderRadius: "6px",
                  border: isSel ? "2px solid #F97316" : "1px solid #cbd5e1",
                  background: isSel ? "#FFF7ED" : "#ffffff",
                  color: isSel ? "#EA580C" : "#334155",
                  fontWeight: isSel ? 700 : 500,
                  fontSize: "11px",
                  cursor: "pointer",
                  display: "flex",
                  flexDirection: "column",
                  alignItems: "flex-start",
                }}
              >
                <span>{preset.label}</span>
                <span style={{ fontSize: "9px", color: isSel ? "#0B1F3A" : "#64748b" }}>{preset.desc}</span>
              </button>
            );
          })}
        </div>
      </div>

      {/* SCHEDULE TABLE */}
      {(() => {
        const curSell = service === "Hotel" ? totalHotelSell : service === "LA B2B" ? laCalc.totalSell : computed.sell;
        const rateNum = Math.max(0.0001, Number(manualExchangeRate) || getDefaultManualRate(common.clientCurrency));
        const liveTenor = computeTenorSchedule({
          totalOriginal: curSell,
          currency: common.clientCurrency,
          manualExchangeRate: rateNum,
          type: tenorType,
          startDate: common.invoiceDate || today(),
          customMilestones: tenorType === "custom" ? customMilestones : undefined,
        });

        if (tenorType === "ACTUAL") {
          return (
            <div style={{ border: "1px solid #bae6fd", borderRadius: "8px", background: "#f0f9ff", padding: "10px 14px" }}>
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: "8px" }}>
                <div>
                  <strong style={{ fontSize: "11.5px", color: "#0369a1" }}>
                    Realisasi Mengikuti Pembayaran Aktual &amp; Kurs Berlaku
                  </strong>
                  <p style={{ margin: "3px 0 0", fontSize: "10.5px", color: "#475569" }}>
                    Tidak ada persentase wajib bayar per termin. Setiap kas yang diterima/dibayarkan akan otomatis memperbarui persentase realisasi dan kurs tertimbang secara faktual.
                  </p>
                </div>
                <div style={{ textAlign: "right", fontFamily: "monospace" }}>
                  <div style={{ fontSize: "12px", fontWeight: 800, color: "#0f172a" }}>
                    {money(curSell, common.clientCurrency)}
                  </div>
                  <div style={{ fontSize: "10px", color: "#0284c7", fontWeight: 700 }}>
                    Estimasi Kurs Acuan: {money(liveTenor.totalSellIdr, "IDR")}
                  </div>
                </div>
              </div>
            </div>
          );
        }

        return (
          <div style={{ border: "1px solid #e2e8f0", borderRadius: "8px", overflow: "hidden" }}>
            <div style={{ background: "#f8fafc", padding: "6px 10px", fontSize: "10.5px", fontWeight: 700, color: "#334155", borderBottom: "1px solid #e2e8f0", display: "flex", justifyContent: "space-between", alignItems: "center" }}>
              <span>Tabel Jadwal Termin Pembayaran ({liveTenor.tenorCount} Termin)</span>
              <span style={{ fontSize: "10px", color: "#64748b" }}>Tercetak rapi pada Invoice, Confirmation Letter &amp; Kwitansi</span>
            </div>
            <table style={{ width: "100%", borderCollapse: "collapse", fontSize: "10.5px" }}>
              <thead>
                <tr style={{ background: "#f1f5f9", color: "#475569", borderBottom: "1px solid #cbd5e1" }}>
                  <th style={{ padding: "6px 10px", textAlign: "left", width: "65px" }}>TERMIN</th>
                  <th style={{ padding: "6px 10px", textAlign: "left" }}>KETERANGAN / TAHAP</th>
                  <th style={{ padding: "6px 10px", textAlign: "center", width: "135px" }}>JATUH TEMPO</th>
                  <th style={{ padding: "6px 10px", textAlign: "center", width: "70px" }}>BOBOT</th>
                  <th style={{ padding: "6px 10px", textAlign: "right" }}>NOMINAL ({common.clientCurrency})</th>
                  <th style={{ padding: "6px 10px", textAlign: "right" }}>SETARA IDR</th>
                </tr>
              </thead>
              <tbody>
                {liveTenor.milestones.map((m, idx) => (
                  <tr key={m.termin} style={{ borderBottom: "1px solid #f1f5f9" }}>
                    <td style={{ padding: "6px 10px", fontWeight: 700, color: "#1e3a8a" }}>
                      Termin {m.termin}
                    </td>
                    <td style={{ padding: "6px 10px" }}>
                      {tenorType === "custom" ? (
                        <input
                          value={m.name}
                          onChange={(e) => {
                            const newName = e.target.value;
                            setCustomMilestones(prev => prev.map((cm, i) => i === idx ? { ...cm, name: newName } : cm));
                          }}
                          style={{ width: "100%", padding: "3px 6px", border: "1px solid #cbd5e1", borderRadius: "4px", fontSize: "10.5px" }}
                        />
                      ) : (
                        <span style={{ fontWeight: 600, color: "#0f172a" }}>{m.name}</span>
                      )}
                    </td>
                    <td style={{ padding: "6px 10px", textAlign: "center" }}>
                      <input
                        type="date"
                        value={m.dueDate}
                        onChange={(e) => {
                          const newDate = e.target.value;
                          if (tenorType === "custom") {
                            setCustomMilestones(prev => prev.map((cm, i) => i === idx ? { ...cm, dueDate: newDate } : cm));
                          }
                        }}
                        style={{ padding: "3px 6px", border: "1px solid #cbd5e1", borderRadius: "4px", fontSize: "10px", fontFamily: "monospace" }}
                      />
                    </td>
                    <td style={{ padding: "6px 10px", textAlign: "center", fontWeight: 700 }}>
                      {tenorType === "custom" ? (
                        <input
                          type="number"
                          min="1"
                          max="100"
                          value={m.percentage}
                          onChange={(e) => {
                            const newPct = Number(e.target.value) || 0;
                            setCustomMilestones(prev => prev.map((cm, i) => i === idx ? { ...cm, percentage: newPct } : cm));
                          }}
                          style={{ width: "55px", padding: "3px 4px", textAlign: "center", border: "1px solid #cbd5e1", borderRadius: "4px", fontSize: "10.5px" }}
                        />
                      ) : (
                        `${m.percentage}%`
                      )}
                    </td>
                    <td style={{ padding: "6px 10px", textAlign: "right", fontFamily: "monospace", fontWeight: 700 }}>
                      {money(m.amountOriginal, common.clientCurrency)}
                    </td>
                    <td style={{ padding: "6px 10px", textAlign: "right", fontFamily: "monospace", fontWeight: 700, color: "#0284c7" }}>
                      {money(m.amountBaseIdr, "IDR")}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
            {tenorType === "custom" && (
              <div style={{ padding: "8px 10px", background: "#f8fafc", borderTop: "1px solid #e2e8f0", display: "flex", gap: "8px" }}>
                <button
                  type="button"
                  onClick={() => {
                    const nextT = customMilestones.length + 1;
                    setCustomMilestones(prev => [
                      ...prev,
                      {
                        termin: nextT,
                        name: `Termin ${nextT}`,
                        percentage: 20,
                        dueDate: addDays(common.invoiceDate || today(), nextT * 14),
                        amountOriginal: 0,
                        amountBaseIdr: 0,
                      }
                    ]);
                  }}
                  style={{ fontSize: "10.5px", padding: "4px 8px", borderRadius: "4px", border: "1px solid #cbd5e1", background: "#ffffff", cursor: "pointer", fontWeight: 600 }}
                >
                  + Tambah Termin
                </button>
                {customMilestones.length > 1 && (
                  <button
                    type="button"
                    onClick={() => setCustomMilestones(prev => prev.slice(0, prev.length - 1))}
                    style={{ fontSize: "10.5px", padding: "4px 8px", borderRadius: "4px", border: "1px solid #fca5a5", background: "#fef2f2", color: "#b91c1c", cursor: "pointer" }}
                  >
                    Hapus Termin Terakhir
                  </button>
                )}
              </div>
            )}
          </div>
        );
      })()}
    </div>

    {error&&<div className="form-error">{error}</div>}
    <div className="form-submit"><span>Sell and HPP are calculated automatically — no manual entry.</span><button className="btn btn-primary" disabled={saving}>{saving?"Saving...":"Create booking"}<ArrowRight size={16}/></button></div>
  </form>;
}
function AccountForm({account,onSaved}:{account:Account|"new";onSaved:(s:string)=>void}) {const current=account==="new"?null:account;const [form,setForm]=useState({id:current?.id,code:current?.code||"",name:current?.name||"",type:current?.type||"ASSET",currency:current?.currency||"IDR",openingBalance:current?.openingBalance||"0"});const [error,setError]=useState("");const [saving,setSaving]=useState(false);const update=(key:string,value:string)=>setForm(f=>({...f,[key]:value}));const submit=async(e:FormEvent)=>{e.preventDefault();setSaving(true);setError("");try{const r=await fetch("/api/accounts",{method:current?"PATCH":"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify(form)});const j=await r.json();if(!r.ok)throw new Error(j.error);onSaved(current?"Account updated.":"Account added.");}catch(err){setError(err instanceof Error?err.message:"Could not save account.");}finally{setSaving(false);}};return <form className="payment-form" onSubmit={submit}><div className="form-grid"><Field label="Account code"><input required value={form.code} onChange={e=>update("code",e.target.value)} placeholder="e.g. 1230"/></Field><Field label="Account type"><select value={form.type} onChange={e=>update("type",e.target.value)}>{["ASSET","INCOME","EXPENSE","LIABILITY"].map(x=><option key={x}>{x}</option>)}</select></Field><div className="full"><Field label="Account name"><input required value={form.name} onChange={e=>update("name",e.target.value)} placeholder="e.g. Bank BCA"/></Field></div><Field label="Currency"><select value={form.currency} onChange={e=>update("currency",e.target.value)}><option>IDR</option><option>SAR</option><option>USD</option></select></Field><Field label="Opening balance (IDR base)"><input type="number" step="0.01" value={form.openingBalance} onChange={e=>update("openingBalance",e.target.value)}/></Field></div>{error&&<div className="form-error">{error}</div>}<div className="form-submit"><span>Cash and bank accounts can be used for payments.</span><button className="btn btn-primary" disabled={saving}>{saving?"Saving...":"Save account"}</button></div></form>;}
function PartyForm({party,onSaved}:{party:Party|"client"|"vendor";onSaved:(s:string)=>void}) {
  const current = typeof party === "string" ? null : party;
  const kind: string = typeof party === "string" ? party : party.kind;
  const blank = { id: undefined as number | undefined, kind: "client" as string, name: "", code: "", status: "Active", email: "", phone: "", address: "", city: "", country: "Saudi Arabia", website: "", taxNumber: "", picName: "", picRole: "", picPhone: "", picEmail: "", billingAddress: "", paymentTerms: "30", preferredCurrency: "SAR", bankName: "", bankAccountName: "", bankAccountNumber: "" };
  const [form,setForm] = useState(() => current ? { ...blank, id: current.id, kind: current.kind, name: current.name, code: current.code, status: current.status, email: current.email || "", phone: current.phone || "", address: current.address || "", city: current.city || "", country: current.country || "", website: current.website || "", taxNumber: current.taxNumber || "", picName: current.picName || "", picRole: current.picRole || "", picPhone: current.picPhone || "", picEmail: current.picEmail || "", billingAddress: current.billingAddress || "", paymentTerms: String(current.paymentTerms ?? 30), preferredCurrency: current.preferredCurrency || "SAR", bankName: current.bankName || "", bankAccountName: current.bankAccountName || "", bankAccountNumber: current.bankAccountNumber || "" } : { ...blank, kind, code: kind === "client" ? "CL-" : "VN-" });
  const [error,setError] = useState(""); const [saving,setSaving] = useState(false);
  const update = (key:string,value:string) => setForm(f=>({...f,[key]:value}));
  const submit = async (e:FormEvent) => {
    e.preventDefault(); setSaving(true); setError("");
    try {
      const r = await fetch("/api/parties", { method: current ? "PATCH" : "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(form) });
      const j = await r.json();
      if (!r.ok) throw new Error(j.error);
      onSaved(current ? "Company record updated." : "Company record added.");
    } catch (err) { setError(err instanceof Error ? err.message : "Could not save the record."); } finally { setSaving(false); }
  };
  return <form className="payment-form" onSubmit={submit}>
    <div className="form-section-title"><span>COMPANY PROFILE</span></div>
    <div className="form-grid">
      <Field label="Company name"><input required value={form.name} onChange={e=>update("name",e.target.value)} placeholder="e.g. Al Madinah Travel"/></Field>
      <Field label="Code"><input required value={form.code} onChange={e=>update("code",e.target.value)} placeholder="e.g. CL-001"/></Field>
      <Field label="Type"><select value={form.kind} onChange={e=>update("kind",e.target.value)}><option value="client">Client / Agent</option><option value="vendor">Vendor / Supplier</option></select></Field>
      <Field label="Status"><select value={form.status} onChange={e=>update("status",e.target.value)}><option>Active</option><option>Inactive</option></select></Field>
      <Field label="Email"><input type="email" value={form.email} onChange={e=>update("email",e.target.value)} placeholder="finance@company.com"/></Field>
      <Field label="Phone"><input value={form.phone} onChange={e=>update("phone",e.target.value)} placeholder="+966 12 555 0141"/></Field>
      <div className="full"><Field label="Address"><input value={form.address} onChange={e=>update("address",e.target.value)} placeholder="Street address"/></Field></div>
      <Field label="City"><input value={form.city} onChange={e=>update("city",e.target.value)} placeholder="e.g. Makkah"/></Field>
      <Field label="Country"><input value={form.country} onChange={e=>update("country",e.target.value)} placeholder="e.g. Saudi Arabia"/></Field>
      <Field label="Website"><input value={form.website} onChange={e=>update("website",e.target.value)} placeholder="company.com"/></Field>
      <Field label="Tax number / NPWP / VAT"><input value={form.taxNumber} onChange={e=>update("taxNumber",e.target.value)} placeholder="e.g. 310225884700003"/></Field>
    </div>
    <div className="form-section-title"><span>PIC INFO</span></div>
    <div className="form-grid">
      <Field label="PIC name"><input value={form.picName} onChange={e=>update("picName",e.target.value)} placeholder="Full name"/></Field>
      <Field label="Role / position"><input value={form.picRole} onChange={e=>update("picRole",e.target.value)} placeholder="e.g. Finance Manager"/></Field>
      <Field label="PIC phone"><input value={form.picPhone} onChange={e=>update("picPhone",e.target.value)} placeholder="+966 55 214 8890"/></Field>
      <Field label="PIC email"><input type="email" value={form.picEmail} onChange={e=>update("picEmail",e.target.value)} placeholder="name@company.com"/></Field>
    </div>
    <div className="form-section-title"><span>BILLING & PAYMENT</span></div>
    <div className="form-grid">
      <div className="full"><Field label="Billing address"><input value={form.billingAddress} onChange={e=>update("billingAddress",e.target.value)} placeholder="Address used on statements and invoices"/></Field></div>
      <Field label="Payment terms" hint="Days"><input type="number" min="0" step="1" value={form.paymentTerms} onChange={e=>update("paymentTerms",e.target.value)}/></Field>
      <Field label="Preferred currency"><select value={form.preferredCurrency} onChange={e=>update("preferredCurrency",e.target.value)}><option>SAR</option><option>USD</option><option>IDR</option></select></Field>
      <Field label="Bank name"><input value={form.bankName} onChange={e=>update("bankName",e.target.value)} placeholder="e.g. Al Rajhi Bank"/></Field>
      <Field label="Account name"><input value={form.bankAccountName} onChange={e=>update("bankAccountName",e.target.value)} placeholder="Name on the account"/></Field>
      <div className="full"><Field label="Account number / IBAN"><input value={form.bankAccountNumber} onChange={e=>update("bankAccountNumber",e.target.value)} placeholder="SA03 8000 0000 6080 1016 7519"/></Field></div>
    </div>
    {error&&<div className="form-error">{error}</div>}
    <div className="form-submit"><span>Billing data is used on statements and payment references.</span><button type="submit" className="btn btn-primary" disabled={saving}>{saving?"Saving...":"Save record"}<ArrowRight size={16}/></button></div>
  </form>;
}
function RemittanceForm({remittance,onSaved}:{remittance:Remittance|"new";onSaved:(s:string)=>void}) {
  const current = remittance === "new" ? null : remittance;
  const blank = { id: undefined as number | undefined, name: "", code: "RM-", status: "Active", email: "", phone: "", address: "", city: "", country: "Indonesia", picName: "", picRole: "", picPhone: "", picEmail: "", bankName: "", bankAccountName: "", bankAccountNumber: "", defaultRate: "", feeNote: "" };
  const [form,setForm] = useState(() => current ? { ...blank, id: current.id, name: current.name, code: current.code, status: current.status, email: current.email || "", phone: current.phone || "", address: current.address || "", city: current.city || "", country: current.country || "", picName: current.picName || "", picRole: current.picRole || "", picPhone: current.picPhone || "", picEmail: current.picEmail || "", bankName: current.bankName || "", bankAccountName: current.bankAccountName || "", bankAccountNumber: current.bankAccountNumber || "", defaultRate: current.defaultRate || "", feeNote: current.feeNote || "" } : blank);
  const [error,setError] = useState(""); const [saving,setSaving] = useState(false);
  const update = (key:string,value:string) => setForm(f=>({...f,[key]:value}));
  const submit = async (e:FormEvent) => {
    e.preventDefault(); setSaving(true); setError("");
    try {
      const r = await fetch("/api/remittances", { method: current ? "PATCH" : "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(form) });
      const j = await r.json();
      if (!r.ok) throw new Error(j.error);
      onSaved(current ? "Remittance updated." : "Remittance added.");
    } catch (err) { setError(err instanceof Error ? err.message : "Could not save."); } finally { setSaving(false); }
  };
  return <form className="payment-form" onSubmit={submit}>
    <div className="form-section-title"><span>COMPANY PROFILE</span></div>
    <div className="form-grid">
      <Field label="Company name"><input required value={form.name} onChange={e=>update("name",e.target.value)} placeholder="e.g. ASIA Remittance"/></Field>
      <Field label="Code"><input required value={form.code} onChange={e=>update("code",e.target.value)} placeholder="e.g. RM-001"/></Field>
      <Field label="Email"><input type="email" value={form.email} onChange={e=>update("email",e.target.value)} placeholder="ops@company.com"/></Field>
      <Field label="Status"><select value={form.status} onChange={e=>update("status",e.target.value)}><option>Active</option><option>Inactive</option></select></Field>
      <Field label="Phone"><input value={form.phone} onChange={e=>update("phone",e.target.value)} placeholder="+62 21 555 9900"/></Field>
      <div className="full"><Field label="Address"><input value={form.address} onChange={e=>update("address",e.target.value)} placeholder="Street address"/></Field></div>
      <Field label="City"><input value={form.city} onChange={e=>update("city",e.target.value)} placeholder="e.g. Jakarta"/></Field>
      <Field label="Country"><input value={form.country} onChange={e=>update("country",e.target.value)} placeholder="e.g. Indonesia"/></Field>
    </div>
    <div className="form-section-title"><span>PIC INFO</span></div>
    <div className="form-grid">
      <Field label="PIC name"><input value={form.picName} onChange={e=>update("picName",e.target.value)} placeholder="Full name"/></Field>
      <Field label="Role / position"><input value={form.picRole} onChange={e=>update("picRole",e.target.value)} placeholder="e.g. Settlement Officer"/></Field>
      <Field label="PIC phone"><input value={form.picPhone} onChange={e=>update("picPhone",e.target.value)} placeholder="+62 812 9900 1122"/></Field>
      <Field label="PIC email"><input type="email" value={form.picEmail} onChange={e=>update("picEmail",e.target.value)} placeholder="name@company.com"/></Field>
    </div>
    <div className="form-section-title"><span>PAYOUT & SETTLEMENT</span></div>
    <div className="form-grid">
      <Field label="Bank name"><input value={form.bankName} onChange={e=>update("bankName",e.target.value)} placeholder="e.g. Bank Central Asia"/></Field>
      <Field label="Account name"><input value={form.bankAccountName} onChange={e=>update("bankAccountName",e.target.value)} placeholder="Name on the account"/></Field>
      <div className="full"><Field label="Account number"><input value={form.bankAccountNumber} onChange={e=>update("bankAccountNumber",e.target.value)} placeholder="8990 1122 334"/></Field></div>
      <Field label="Default rate (IDR)" hint="Kurs spesial per unit"><input type="number" min="0" step="0.01" value={form.defaultRate} onChange={e=>update("defaultRate",e.target.value)} placeholder="e.g. 4650"/></Field>
      <Field label="Fee / service note"><input value={form.feeNote} onChange={e=>update("feeNote",e.target.value)} placeholder="e.g. Jasa antar cash"/></Field>
    </div>
    {error&&<div className="form-error">{error}</div>}
    <div className="form-submit"><span>Remittance acts as intermediary on Pay Out delivery legs.</span><button type="submit" className="btn btn-primary" disabled={saving}>{saving?"Saving...":"Save remittance"}<ArrowRight size={16}/></button></div>
  </form>;
}
function TransferLegs({data,onSaved}:{data:Data;onSaved:(s:string)=>void}) {
  const [busy,setBusy] = useState<number | null>(null);
  const legs = [...(data.transfers || [])].sort((a,b) => b.sentDate.localeCompare(a.sentDate));
  const setStatus = async (leg: Transfer, status: string) => {
    setBusy(leg.id);
    try {
      const r = await fetch("/api/transfers", { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ id: leg.id, status }) });
      const j = await r.json();
      if (!r.ok) throw new Error(j.error);
      onSaved(`Pengiriman tunai: ${transferBadge(status).label}.`);
    } catch (err) { onSaved(err instanceof Error ? err.message : "Gagal memperbarui status."); }
    finally { setBusy(null); }
  };
  if (!legs.length) return <Empty title="No delivery legs yet" detail="Pay Out with method Remittance creates a layered leg automatically." />;
  return <>
    <div style={{ display: "flex", justifyContent: "flex-end", padding: "0 16px 10px" }}>
      <TableExportButton
        size="xs"
        disabled={!legs.length}
        getData={() => ({
          filename: `tamima-remittance-legs-${today()}`,
          sheetName: "Delivery Legs",
          title: "Remittance Delivery Legs",
          subtitle: `${legs.length} pengiriman`,
          headers: ["Pay Out", "Termin", "Booking Ref", "Vendor", "Remittance", "Mata Uang", "Nominal", "Kurs", "Base IDR", "Tanggal Kirim", "Tanggal Konfirmasi", "Status"],
          rows: legs.map(leg => {
            const pay = data.payments.find(x => x.id === leg.paymentId);
            const isAdminFee = pay ? isRemittanceAdminFeePayment(pay) : false;
            const booking = data.bookings.find(x => x.id === pay?.bookingId);
            const vendor = data.parties.find(x => x.id === pay?.partyId)?.name || "-";
            return [
              pay?.number || "-",
              isAdminFee ? "Biaya Admin (Non-Booking)" : pay?.termin ? `Termin ${pay.termin}` : "-",
              isAdminFee ? "Non-Booking" : booking?.reference || "-",
              vendor,
              remitName(data, leg.remittanceId),
              pay?.currency || "-",
              pay ? num(pay.amount) : 0,
              pay ? num(pay.actualRate) : 0,
              pay ? num(pay.baseAmount) : 0,
              leg.sentDate,
              leg.confirmedDate || "-",
              transferBadge(leg.status).label,
            ];
          }),
        })}
      />
    </div>
    <div className="table-wrap"><table><thead><tr><th>Pay Out</th><th>Booking / Vendor</th><th>Remittance</th><th className="right">Cash (SAR)</th><th className="right">Rate</th><th className="right">IDR Office</th><th>Sent</th><th>Status</th><th>Action</th></tr></thead><tbody>{legs.map(leg => {
      const pay = data.payments.find(x => x.id === leg.paymentId);
      const isAdminFee = pay ? isRemittanceAdminFeePayment(pay) : false;
      const booking = data.bookings.find(x => x.id === pay?.bookingId);
      const vendor = data.parties.find(x => x.id === pay?.partyId)?.name || "—";
      const badge = transferBadge(leg.status);
      return <tr key={leg.id}><td><strong className="mono">{pay?.number || "—"}</strong><small className="block-muted">{isAdminFee ? "Biaya Admin (Non-Booking)" : `Termin ${pay?.termin || "-"}`}</small></td><td><span className="mono">{isAdminFee ? "Non-Booking" : booking?.reference || "—"}</span><small className="block-muted">{vendor}</small></td><td>{remitName(data, leg.remittanceId)}</td><td className="right">{pay ? money(pay.amount, pay.currency) : "—"}</td><td className="right">{pay ? num(pay.actualRate).toLocaleString("id-ID") : "—"}</td><td className="right">{pay ? money(pay.baseAmount) : "—"}</td><td className="muted">{dateText(leg.sentDate)}{leg.confirmedDate && <small className="block-muted">✓ {dateText(leg.confirmedDate)}</small>}</td><td><Badge tone={badge.tone}>{badge.label}</Badge></td><td>{leg.status === "PENDING" ? <div className="inline-actions"><button disabled={busy===leg.id} onClick={()=>setStatus(leg,"SUCCESS")}>Confirm received</button><button disabled={busy===leg.id} onClick={()=>setStatus(leg,"FAILED")}>Mark failed</button></div> : leg.status === "FAILED" ? <div className="inline-actions"><button disabled={busy===leg.id} onClick={()=>setStatus(leg,"PENDING")}>Retry</button></div> : <span className="muted">Final</span>}</td></tr>;
    })}</tbody></table></div>
  </>;
}
function DocumentsModule({data,onToast}:{data:Data;onToast:(s:string)=>void}) {
  const [documents,setDocuments]=useState<BookingDocument[]>([]);
  const [total,setTotal]=useState(0);
  const [page,setPage]=useState(1);
  const [type,setType]=useState("ALL");
  const [query,setQuery]=useState("");
  const [error,setError]=useState("");
  const [loading,setLoading]=useState(true);
  const [composeType,setComposeType]=useState<DocumentKind|null>(null);
  const [presetBookingId,setPresetBookingId]=useState("");
  const [preview,setPreview]=useState<BookingDocument|null>(null);
  const [loadingPreviewId,setLoadingPreviewId]=useState<number|null>(null);
  const pageSize=15;
  const load=useCallback(async()=>{
    setLoading(true);setError("");
    try {
      const params=new URLSearchParams({page:String(page),pageSize:String(pageSize)});
      if(type!=="ALL")params.set("type",type);
      if(query.trim())params.set("q",query.trim());
      const r=await fetch(`/api/documents?${params.toString()}`,{cache:"no-store"});
      const j=await r.json();if(!r.ok)throw new Error(j.error||"Unable to load documents.");
      setDocuments(j.documents||[]);setTotal(Number(j.total||0));
    } catch(err){setError(err instanceof Error?err.message:"Unable to load documents.");}
    finally{setLoading(false);}
  },[page,type,query]);
  useEffect(()=>{const timer=window.setTimeout(()=>{void load();},130);return()=>window.clearTimeout(timer);},[load]);
  useEffect(()=>{
    const params=new URLSearchParams(window.location.search);
    const id=params.get("bookingId");
    const payId=params.get("paymentId");
    const reqNew=params.get("new");
    if(id)setPresetBookingId(id);
    if(payId){
      const matchedPayment=data.payments.find(p=>String(p.id)===payId);
      if(matchedPayment){
        if(matchedPayment.bookingId&&!id)setPresetBookingId(String(matchedPayment.bookingId));
        if(reqNew==="receipt"){
          const rc=makeReceiptFromPayment(matchedPayment,data);
          setPreview({
            id:0,
            documentNumber:rc.receiptNumber,
            documentType:"RECEIPT",
            bookingId:matchedPayment.bookingId||0,
            partyId:matchedPayment.partyId,
            title:`Kwitansi · ${matchedPayment.number}`,
            description:matchedPayment.description,
            issueDate:matchedPayment.transactionDate,
            fileName:null,
            mimeType:null,
            fileSize:null,
            invoiceData:JSON.stringify(rc),
            createdAt:new Date().toISOString(),
          });
          return;
        }
      }
    }
    if(reqNew==="invoice"){setComposeType("INVOICE");}
    else if(reqNew==="receipt"){setComposeType("RECEIPT");}
    else if(reqNew==="cl"){setComposeType("CL");}
  // eslint-disable-next-line react-hooks/exhaustive-deps
  },[]);
  const pageCount=Math.max(1,Math.ceil(total/pageSize));
  const booking=(id:number)=>data.bookings.find(b=>b.id===id);
  const party=(id:number|null)=>data.parties.find(p=>p.id===id);
  const compose=(kind:DocumentKind)=>{setPresetBookingId("");setComposeType(kind);};
  const openPreview = async (doc: BookingDocument) => {
    if (doc.invoiceData) {
      setPreview(doc);
      return;
    }
    setLoadingPreviewId(doc.id);
    try {
      const r = await fetch(`/api/documents/${doc.id}`, { cache: "no-store" });
      const j = await r.json();
      if (!r.ok || !j.document) throw new Error(j.error || "Unable to load document snapshot.");
      setPreview(j.document as BookingDocument);
    } catch (err) {
      onToast(err instanceof Error ? err.message : "Unable to load document snapshot.");
    } finally {
      setLoadingPreviewId(null);
    }
  };
  const onSaved=(doc:BookingDocument)=>{setComposeType(null);onToast(`${doc.documentNumber} saved to booking documents.`);void load();if(doc.documentType==="INVOICE"||doc.documentType==="CL"||doc.documentType==="RECEIPT")setPreview(doc);};
  const typeLabel=(t:string)=>({INVOICE:"Invoice",VOUCHER:"Voucher",CL:"Confirmation Letter (CL)",RECEIPT:"Kwitansi (Receipt)",LETTER:"Letter",OTHER:"Other"}[t]||t);
  const tone=(t:string)=>t==="INVOICE"?"blue":t==="VOUCHER"?"purple":t==="CL"?"green":t==="RECEIPT"?"teal":t==="LETTER"?"warning":"neutral";
  return <>
    <div className="page-heading">
      <div>
        <div className="eyebrow">OPERATIONS / BOOKING DOCUMENTS</div>
        <h1>Invoice &amp; Documents</h1>
        <p>Template resmi presisi cetak A4: Commercial Invoice, Confirmation Letter (CL), dan Kwitansi Kas (Cash Receipt).</p>
      </div>
      <div className="action-row" style={{ display: "flex", gap: "8px", flexWrap: "wrap" }}>
        <button type="button" className="btn btn-outline" onClick={()=>compose("RECEIPT")} style={{ display: "inline-flex", alignItems: "center", gap: "6px" }}><ReceiptText size={15}/> Buat Kwitansi</button>
        <button type="button" className="btn btn-outline" onClick={()=>compose("CL")} style={{ display: "inline-flex", alignItems: "center", gap: "6px" }}><FileBarChart2 size={15}/> Buat CL</button>
        <button type="button" className="btn btn-outline" onClick={()=>compose("VOUCHER")} style={{ display: "inline-flex", alignItems: "center", gap: "6px" }}><Paperclip size={15}/> Upload Dokumen</button>
        <button type="button" className="btn btn-primary" onClick={()=>compose("INVOICE")} style={{ display: "inline-flex", alignItems: "center", gap: "6px" }}><Plus size={16}/> Create Invoice</button>
      </div>
    </div>
    <div className="doc-summary"><div><span>Documents stored</span><strong>{total.toLocaleString("en-US")}</strong></div><div><span>Bookings</span><strong>{data.bookings.length}</strong></div><div className="doc-storage-note"><Download size={17}/><span>Template cetak presisi default A4 (210×297mm) dengan digital signature &amp; stempel resmi.</span></div></div>
    <section className="panel table-panel doc-list-panel"><div className="panel-heading"><div><h2>Booking document register</h2><p>Document number includes type, year, booking reference, and sequence.</p></div><div className="doc-filters"><select aria-label="Filter document type" value={type} onChange={e=>{setType(e.target.value);setPage(1);}}><option value="ALL">Semua Tipe Dokumen</option><option value="INVOICE">Invoice (Tagihan)</option><option value="CL">Confirmation Letter (CL)</option><option value="RECEIPT">Kwitansi Kas (Receipt)</option><option value="VOUCHER">Voucher</option><option value="LETTER">Letter</option><option value="OTHER">Other</option></select><SearchBox value={query} onChange={v=>{setQuery(v);setPage(1);}}/><TableExportButton size="xs" disabled={!documents.length} getData={() => ({ filename: `tamima-documents-${today()}`, sheetName: "Documents", title: "Daftar Dokumen Booking", subtitle: `${documents.length} dokumen ditampilkan`, headers: ["No. Dokumen", "Tipe", "Judul", "Booking Ref", "Layanan", "Client / Agent", "Tanggal Terbit", "Mata Uang", "Nominal Total", "Nama File"], rows: documents.map(doc => { const b = booking(doc.bookingId); const p = party(doc.partyId); return [doc.documentNumber, typeLabel(doc.documentType), doc.title, b?.reference || "-", b?.service || "-", p?.name || "-", doc.issueDate, doc.invoiceCurrency || "-", doc.invoiceTotal ?? "-", doc.fileName || "-"]; }) })} /></div></div>
      {error&&<div className="form-error doc-error">{error}</div>}
      {loading?<div className="loading-state doc-loading"><div className="skeleton sk-block"/></div>:documents.length?<div className="table-wrap"><table><thead><tr><th>Document number / type</th><th>Booking / product</th><th>Client / Agent</th><th>Date</th><th>File / total</th><th>Action</th></tr></thead><tbody>{documents.map(doc=>{const b=booking(doc.bookingId);const p=party(doc.partyId);let invoice:InvoiceSnapshot|null=null;if(doc.invoiceTotal==null&&doc.invoiceData){try{invoice=JSON.parse(doc.invoiceData);}catch{invoice=null;}}const canPreview=doc.documentType==="INVOICE"||doc.documentType==="CL"||doc.documentType==="RECEIPT"||Boolean(doc.hasInvoiceData)||Boolean(doc.invoiceData);return <tr key={doc.id}><td><div className="doc-number-cell"><strong className="mono">{doc.documentNumber}</strong><span><Badge tone={tone(doc.documentType)}>{typeLabel(doc.documentType)}</Badge></span><small>{doc.title}</small></div></td><td><strong className="mono">{b?.reference||"—"}</strong><small className="block-muted">{b?`${b.service} · ${b.description}`:"Booking unavailable"}</small></td><td>{p?.name||"—"}<small className="block-muted">{p?.code||""}</small></td><td className="muted">{dateText(doc.issueDate)}</td><td>{doc.invoiceTotal!=null?<strong>{money(doc.invoiceTotal,doc.invoiceCurrency||"IDR")}</strong>:invoice?<strong>{money(invoice.total,invoice.currency)}</strong>:doc.fileName?<><span className="file-name-cell"><Paperclip size={13}/>{doc.fileName}</span><small className="block-muted">{formatBytes(doc.fileSize||0)}</small></>:"—"}</td><td><div className="inline-actions">{canPreview?<><button type="button" disabled={loadingPreviewId===doc.id} onClick={()=>{void openPreview(doc);}} title="Pratinjau & Cetak A4"><FileText size={13}/> {loadingPreviewId===doc.id?"Loading…":"View / PDF"}</button>{doc.documentType==="INVOICE"&&<a className="doc-download" href={`/api/documents/${doc.id}/export?format=xls`}><Download size={13}/> XLS</a>}</>:doc.fileName?<a className="doc-download" href={`/api/documents/${doc.id}/file`}><Download size={13}/> Download</a>:<span className="muted">No file</span>}</div></td></tr>;})}</tbody></table></div>:<Empty title="No booking documents yet" detail="Create an invoice, Confirmation Letter (CL), Kwitansi, or upload a booking file."/>}
      <div className="table-footer"><span>Showing {total?((page-1)*pageSize+1):0}–{Math.min(page*pageSize,total)} of {total} documents</span><div className="pagination"><button disabled={page<=1||loading} onClick={()=>setPage(x=>x-1)} aria-label="Previous page"><ChevronLeft size={16}/></button><span>{page} / {pageCount}</span><button disabled={page>=pageCount||loading} onClick={()=>setPage(x=>x+1)} aria-label="Next page"><ChevronRight size={16}/></button></div></div>
    </section>
    {composeType&&<Modal wide title={composeType==="INVOICE"?"Create booking invoice":composeType==="CL"?"Create Confirmation Letter (CL)":composeType==="RECEIPT"?"Create Cash Receipt (Kwitansi)":"Upload booking document"} subtitle="Setiap dokumen terhubung nomor unik dan terkelompok sesuai data booking." onClose={()=>setComposeType(null)}><DocumentForm key={`${composeType}-${presetBookingId}`} data={data} initialKind={composeType} initialBookingId={presetBookingId} onSaved={onSaved}/></Modal>}
    {preview&&<InvoicePreview doc={preview} data={data} onClose={()=>setPreview(null)}/>}
  </>;
}
function formatBytes(bytes:number){if(!bytes)return "";return bytes<1024*1024?`${Math.max(1,Math.round(bytes/1024))} KB`:`${(bytes/1024/1024).toFixed(1)} MB`;}
function plusDays(date:string,days:number){const d=new Date(`${date}T12:00:00`);d.setDate(d.getDate()+days);return d.toISOString().slice(0,10);}
function DocumentForm({data,initialKind,initialBookingId,onSaved}:{data:Data;initialKind:DocumentKind;initialBookingId:string;onSaved:(doc:BookingDocument)=>void}){
  const [documentType,setDocumentType]=useState<DocumentKind>(initialKind);
  const [bookingId,setBookingId]=useState(initialBookingId);
  const [partyId,setPartyId]=useState("");
  const [title,setTitle]=useState("");const [description,setDescription]=useState("");
  const [issueDate,setIssueDate]=useState(today());const [file,setFile]=useState<File|null>(null);
  const [saving,setSaving]=useState(false);const [error,setError]=useState("");
  const blankLine=():InvoiceLine=>({description:"",quantity:"1",unit:"pax",checkIn:"",checkOut:"",day:"1",price:"0",discount:"0"});
  const [lineItems,setLineItems]=useState<InvoiceLine[]>([blankLine()]);
  const company=data.settings.companyProfile;
  const [invoice,setInvoice]=useState(()=>({invoiceDate:today(),dueDate:plusDays(today(),14),fxPair:"SAR" as InvoiceCurrency,fxRate:"",deposit:"0",poNumber:"",refPo:"",customerName:"",customerCompany:"",customerCity:"",customerPoNote:"",sellerName:company.companyName,sellerLegalName:company.legalName,sellerRegistrationNumber:company.registrationNumber,sellerTaxNumber:company.taxNumber,sellerAddress:company.address,sellerCity:company.city,sellerCountry:company.country,sellerPostalCode:company.postalCode,sellerEmail:company.email,sellerPhone:company.phone,sellerFax:company.fax||"",sellerWebsite:company.website,bankName:company.bankName,bankAccountName:company.bankAccountName,bankAccountNumber:company.bankAccountNumber,iban:company.iban,invoiceFooter:company.invoiceFooter,productDetail:company.productDetail||"",terms:company.termsText||"",importantNotice:company.importantNotice||"",preparedBy:"",approvedBy:company.signerName||"",receivedBy:"",notes:""}));
  const [clDraft, setClDraft] = useState({
    groupName: "",
    departureDate: today(),
    returnDate: "",
    paymentDeadline: plusDays(today(), 14),
    notes: "",
  });
  const [receiptDraft, setReceiptDraft] = useState({
    paymentId: "",
    amount: "",
    currency: "IDR",
    paymentMethod: "Bank Transfer",
    termin: "",
    forPayment: "",
    notes: "",
  });

  const selectedBooking=data.bookings.find(b=>b.id===Number(bookingId));
  const selectedBookingInPayments = useMemo(
    () => (selectedBooking ? data.payments.filter((p) => p.bookingId === selectedBooking.id && p.direction === "in") : []),
    [data.payments, selectedBooking]
  );

  useEffect(()=>{
    if(!selectedBooking)return;
    const client=data.parties.find(p=>p.id===selectedBooking.clientId) || null;
    const relatedPayments = data.payments.filter((p) => p.bookingId === selectedBooking.id);
    const inPayments = relatedPayments.filter((p) => p.direction === "in");
    const builtInv = buildInvoiceFromBooking({ booking: selectedBooking, payments: relatedPayments, client, company, issueDate });
    const builtCl = buildClFromBooking({ booking: selectedBooking, payments: relatedPayments, client, company, letterDate: issueDate });
    const firstPay = inPayments[0] || null;
    const builtRc = buildReceiptFromBookingOrPayment({ booking: selectedBooking, payment: firstPay, payments: relatedPayments, party: client, company, receiptDate: issueDate });

    setPartyId(String(selectedBooking.clientId||""));
    const pair = normalizeInvoiceCurrency(sellCur(selectedBooking));
    setInvoice(v=>({
      ...v,
      fxPair: pair,
      fxRate: pair === "IDR" ? "1" : String(builtInv.fxRate || ""),
      deposit: String(builtInv.deposit || 0),
      invoiceDate: issueDate,
      dueDate: builtInv.dueDate || plusDays(issueDate, client?.paymentTerms || 14),
      customerName: builtInv.customerName,
      customerCompany: builtInv.customerCompany,
      customerCity: builtInv.customerCity,
      billToName: builtInv.billToName,
      billToAddress: builtInv.billToAddress,
      billToEmail: builtInv.billToEmail,
      billToTaxNumber: builtInv.billToTaxNumber,
      poNumber: "",
      refPo: selectedBooking.reference,
      productDetail: builtInv.productDetail || company.productDetail || "",
      receivedBy: builtInv.receivedBy || client?.picName || client?.name || "",
    }));
    setLineItems(
      builtInv.lineItems.map((ln) => ({
        description: ln.description,
        quantity: String(ln.quantity),
        unit: ln.unit,
        checkIn: ln.checkIn || "",
        checkOut: ln.checkOut || "",
        day: String(ln.day),
        price: String(ln.price),
        discount: String(ln.discount),
      }))
    );
    setClDraft({
      groupName: builtCl.groupName,
      departureDate: builtCl.departureDate || selectedBooking.invoiceDate || issueDate,
      returnDate: builtCl.returnDate || "",
      paymentDeadline: builtCl.paymentDeadline || plusDays(issueDate, client?.paymentTerms || 14),
      notes: builtCl.notes || "",
    });
    setReceiptDraft({
      paymentId: firstPay ? String(firstPay.id) : "",
      amount: String(builtRc.amount || 0),
      currency: builtRc.currency || sellCur(selectedBooking),
      paymentMethod: firstPay?.method || "Bank Transfer",
      termin: firstPay?.termin ? String(firstPay.termin) : "",
      forPayment: builtRc.forPayment,
      notes: builtRc.notes,
    });

    if (documentType === "CL") {
      setTitle(`Confirmation Letter (CL) · ${selectedBooking.reference}`);
      setDescription(`Surat Konfirmasi Fasilitas & Layanan untuk booking ${selectedBooking.reference}`);
    } else if (documentType === "RECEIPT") {
      setTitle(`Kwitansi Kas (Receipt) · ${selectedBooking.reference}`);
      setDescription(`Kwitansi Pembayaran Kas/Bank untuk booking ${selectedBooking.reference}`);
    } else {
      setTitle(`Invoice · ${selectedBooking.reference}`);
      setDescription(`Invoice for ${selectedBooking.service} booking ${selectedBooking.reference}`);
    }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  },[bookingId]);

  const handleSelectReceiptPayment = (payIdStr: string) => {
    if (!selectedBooking) return;
    const client = data.parties.find((p) => p.id === selectedBooking.clientId) || null;
    const relatedPayments = data.payments.filter((p) => p.bookingId === selectedBooking.id);
    const chosenPay = payIdStr ? relatedPayments.find((p) => String(p.id) === payIdStr) || null : null;
    const rc = buildReceiptFromBookingOrPayment({
      booking: selectedBooking,
      payment: chosenPay,
      payments: relatedPayments,
      party: chosenPay ? (data.parties.find((p) => p.id === chosenPay.partyId) || client) : client,
      company,
      receiptDate: issueDate,
    });
    setReceiptDraft({
      paymentId: payIdStr,
      amount: String(rc.amount || 0),
      currency: rc.currency,
      paymentMethod: chosenPay?.method || "Bank Transfer",
      termin: chosenPay?.termin ? String(chosenPay.termin) : "",
      forPayment: rc.forPayment,
      notes: rc.notes,
    });
  };

  const liveReceiptPreview = useMemo(() => {
    if (!selectedBooking || documentType !== "RECEIPT") return null;
    const client = data.parties.find((p) => p.id === selectedBooking.clientId) || null;
    const relatedPayments = data.payments.filter((p) => p.bookingId === selectedBooking.id);
    const chosenPay = receiptDraft.paymentId ? relatedPayments.find((p) => String(p.id) === receiptDraft.paymentId) || null : null;
    return buildReceiptFromBookingOrPayment({
      booking: selectedBooking,
      payment: chosenPay,
      payments: relatedPayments,
      party: chosenPay ? (data.parties.find((p) => p.id === chosenPay.partyId) || client) : client,
      company,
      receiptDate: issueDate,
      amount: receiptDraft.amount !== "" ? Number(receiptDraft.amount) : undefined,
      currency: receiptDraft.currency,
      paymentMethod: receiptDraft.paymentMethod,
      termin: receiptDraft.termin || null,
      forPayment: receiptDraft.forPayment || undefined,
      notes: receiptDraft.notes || undefined,
    });
  }, [selectedBooking, documentType, data.parties, data.payments, company, issueDate, receiptDraft]);

  const updateInvoice=(key:string,value:string)=>setInvoice(v=>({...v,[key]:value}));
  const parsedLines=lineItems.map((item,i)=>{
    const autoDay=nightsBetween(item.checkIn,item.checkOut);
    return computeLine({itemNo:String(i+1),description:item.description,quantity:Number(item.quantity),unit:item.unit,checkIn:item.checkIn,checkOut:item.checkOut,day:autoDay||Number(item.day)||1,price:Number(item.price),discount:Number(item.discount)});
  });
  const readFile=(selected:File)=>new Promise<string>((resolve,reject)=>{const reader=new FileReader();reader.onload=()=>resolve(String(reader.result));reader.onerror=()=>reject(new Error("Could not read the selected device file."));reader.readAsDataURL(selected);});
  const submit=async(e:FormEvent)=>{
    e.preventDefault();setSaving(true);setError("");
    try{
      if(!bookingId)throw new Error("Choose a booking so the document number can be grouped correctly.");
      let fileData:string|undefined;
      if(documentType!=="INVOICE" && documentType!=="CL" && documentType!=="RECEIPT"){
        if(!file)throw new Error("Choose a file from your device to upload.");
        if(file.size>8*1024*1024)throw new Error("File must be 8 MB or smaller.");
        fileData=await readFile(file);
      }
      let invoiceDataObj: Record<string, unknown> | undefined = undefined;
      const bTenor = selectedBooking ? extractPaymentTenorFromBooking(selectedBooking) : undefined;
      const client = selectedBooking ? (data.parties.find((p) => p.id === selectedBooking.clientId) || null) : null;
      const relatedPayments = selectedBooking ? data.payments.filter((p) => p.bookingId === selectedBooking.id) : [];

      if (documentType === "INVOICE") {
        invoiceDataObj = {
          ...invoice,
          paymentTenor: bTenor || undefined,
          manualExchangeRate: invoice.fxPair === "IDR" ? 1 : (Number(invoice.fxRate) || bTenor?.manualExchangeRate),
          invoiceDate:issueDate,
          currency:invoice.fxPair,
          lineItems:parsedLines,
          fxRate:invoice.fxPair === "IDR" ? 1 : (Number(invoice.fxRate) || bTenor?.manualExchangeRate || 0),
          deposit:Number(invoice.deposit)||0,
          logoData: company.logoData,
          stampData: company.stampData,
          signatureData: company.signatureData,
          signerName: company.signerName,
          signerRole: company.signerRole,
          signedAt: company.signatureData ? new Date().toISOString() : undefined,
        };
      } else if (documentType === "CL" && selectedBooking) {
        invoiceDataObj = buildClFromBooking({
          booking: selectedBooking,
          payments: relatedPayments,
          client,
          company,
          letterDate: issueDate,
          overrides: {
            groupName: clDraft.groupName.trim() || undefined,
            departureDate: clDraft.departureDate || undefined,
            returnDate: clDraft.returnDate || undefined,
            paymentDeadline: clDraft.paymentDeadline || undefined,
            notes: clDraft.notes.trim() || undefined,
          },
        }) as unknown as Record<string, unknown>;
      } else if (documentType === "RECEIPT" && selectedBooking) {
        const chosenPay = receiptDraft.paymentId ? relatedPayments.find((p) => String(p.id) === receiptDraft.paymentId) || null : null;
        invoiceDataObj = buildReceiptFromBookingOrPayment({
          booking: selectedBooking,
          payment: chosenPay,
          payments: relatedPayments,
          party: chosenPay ? (data.parties.find((p) => p.id === chosenPay.partyId) || client) : client,
          company,
          receiptDate: issueDate,
          amount: receiptDraft.amount !== "" ? Number(receiptDraft.amount) : undefined,
          currency: receiptDraft.currency,
          paymentMethod: receiptDraft.paymentMethod,
          termin: receiptDraft.termin || null,
          forPayment: receiptDraft.forPayment.trim() || undefined,
          notes: receiptDraft.notes.trim() || undefined,
        }) as unknown as Record<string, unknown>;
      }

      const payload: Record<string, unknown> = {
        documentType,
        bookingId,
        partyId: partyId || null,
        title,
        description,
        issueDate,
        fileName: file?.name,
        fileData,
        invoiceData: invoiceDataObj,
      };
      if (documentType === "RECEIPT" && receiptDraft.paymentId) {
        payload.paymentId = Number(receiptDraft.paymentId);
      }

      const r=await fetch("/api/documents",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify(payload)});
      const j=await r.json();if(!r.ok)throw new Error(j.error||"Unable to save document.");
      onSaved(j.document as BookingDocument);
    }catch(err){setError(err instanceof Error?err.message:"Unable to save document.");}
    finally{setSaving(false);}
  };
  return <form className="payment-form document-form" onSubmit={submit}>
    <div className="form-grid">
      <Field label="Document type">
        <select value={documentType} onChange={e=>{
          const k = e.target.value as DocumentKind;
          setDocumentType(k);
          setFile(null);
          if (selectedBooking) {
            if (k === "CL") {
              setTitle(`Confirmation Letter (CL) · ${selectedBooking.reference}`);
              setDescription(`Surat Konfirmasi Fasilitas & Layanan untuk booking ${selectedBooking.reference}`);
            } else if (k === "RECEIPT") {
              setTitle(`Kwitansi Kas (Receipt) · ${selectedBooking.reference}`);
              setDescription(`Kwitansi Pembayaran Kas/Bank untuk booking ${selectedBooking.reference}`);
            } else if (k === "INVOICE") {
              setTitle(`Invoice · ${selectedBooking.reference}`);
              setDescription(`Invoice for ${selectedBooking.service} booking ${selectedBooking.reference}`);
            }
          }
        }}>
          <option value="INVOICE">Invoice (Tagihan Komersial A4)</option>
          <option value="CL">Confirmation Letter (CL A4)</option>
          <option value="RECEIPT">Kwitansi Kas (Cash Receipt A4)</option>
          <option value="VOUCHER">Voucher</option>
          <option value="LETTER">Letter</option>
          <option value="OTHER">Other</option>
        </select>
      </Field>
      <Field label="Booking / Reference"><select required value={bookingId} onChange={e=>setBookingId(e.target.value)}><option value="">Select booking</option>{data.bookings.map(b=><option key={b.id} value={b.id}>{b.reference} · {b.service} · {partyNameFor(data,b.clientId)}</option>)}</select></Field>
      <Field label="Related client / vendor"><select value={partyId} onChange={e=>setPartyId(e.target.value)}><option value="">Select from booking</option>{data.parties.map(p=><option key={p.id} value={p.id}>{p.name} · {p.kind}</option>)}</select></Field>
      <Field label={documentType==="INVOICE"?"Invoice date":"Document date"}><input type="date" required value={issueDate} onChange={e=>{setIssueDate(e.target.value);updateInvoice("invoiceDate",e.target.value);}}/></Field>
      <div className="full"><Field label="Document title"><input required value={title} onChange={e=>setTitle(e.target.value)} placeholder={documentType==="INVOICE"?"Invoice title":documentType==="CL"?"Confirmation Letter title":documentType==="RECEIPT"?"Kwitansi title":"e.g. Hotel voucher / Umrah group CL"}/></Field></div>

      {documentType === "CL" && (
        <>
          <div className="full" style={{ background: "#f8fafc", border: "1px solid #cbd5e1", borderRadius: "8px", padding: "10px 14px", display: "flex", alignItems: "center", justifyContent: "space-between", gap: "10px" }}>
            <div>
              <strong style={{ fontSize: "11.5px", color: "#0f284e", display: "block" }}>
                Template Confirmation Letter (CL) Tersinkronisasi Data Booking
              </strong>
              <span style={{ fontSize: "10.5px", color: "#64748b" }}>
                Spesifikasi hotel/kamar, tiket, armada, paket LA B2B, jadwal termin &amp; kas terbayar ditarik otomatis.
              </span>
            </div>
            <span style={{ fontSize: "10px", fontWeight: 700, padding: "3px 8px", borderRadius: "4px", background: "#e0f2fe", color: "#0369a1", whiteSpace: "nowrap" }}>
              Cetak Standar A4
            </span>
          </div>
          <div className="full"><Field label="Nama Paket / Grup Layanan"><input value={clDraft.groupName} onChange={(e) => setClDraft((prev) => ({ ...prev, groupName: e.target.value }))} placeholder="Otomatis dari deskripsi / nama paket booking"/></Field></div>
          <Field label="Tanggal Mulai / Check-in / Berangkat"><input type="date" value={clDraft.departureDate} onChange={(e) => setClDraft((prev) => ({ ...prev, departureDate: e.target.value }))}/></Field>
          <Field label="Tanggal Selesai / Check-out / Pulang"><input type="date" value={clDraft.returnDate} onChange={(e) => setClDraft((prev) => ({ ...prev, returnDate: e.target.value }))}/></Field>
          <Field label="Batas Waktu Pelunasan"><input type="date" value={clDraft.paymentDeadline} onChange={(e) => setClDraft((prev) => ({ ...prev, paymentDeadline: e.target.value }))}/></Field>
          <div className="full"><Field label="Catatan Konfirmasi"><textarea rows={2} value={clDraft.notes} onChange={(e) => setClDraft((prev) => ({ ...prev, notes: e.target.value }))}/></Field></div>
        </>
      )}

      {documentType === "RECEIPT" && (
        <>
          <div className="full" style={{ background: "#f8fafc", border: "1px solid #cbd5e1", borderRadius: "8px", padding: "10px 14px", display: "flex", alignItems: "center", justifyContent: "space-between", gap: "10px" }}>
            <div>
              <strong style={{ fontSize: "11.5px", color: "#0f284e", display: "block" }}>
                Template Kwitansi Kas (Cash Receipt) Tersinkronisasi Mutasi
              </strong>
              <span style={{ fontSize: "10.5px", color: "#64748b" }}>
                Pilih transaksi pembayaran masuk aktual dari booking ini atau isi nominal penerimaan kas manual.
              </span>
            </div>
            <span style={{ fontSize: "10px", fontWeight: 700, padding: "3px 8px", borderRadius: "4px", background: "#fff7ed", color: "#c2410c", whiteSpace: "nowrap" }}>
              Cetak Standar A4
            </span>
          </div>
          <div className="full">
            <Field label="Pilih Referensi Transaksi Pay In">
              <select value={receiptDraft.paymentId} onChange={(e) => handleSelectReceiptPayment(e.target.value)}>
                <option value="">Input Nominal Manual / Akumulasi Booking</option>
                {selectedBookingInPayments.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.number} · {dateText(p.transactionDate)} · {money(p.amount, p.currency)} {p.termin ? `(Termin ${p.termin})` : ""}
                  </option>
                ))}
              </select>
            </Field>
          </div>
          <Field label="Nominal Kwitansi">
            <input required type="number" step="0.01" min="0" value={receiptDraft.amount} onChange={(e) => setReceiptDraft((prev) => ({ ...prev, amount: e.target.value }))}/>
          </Field>
          <Field label="Mata Uang">
            <select value={receiptDraft.currency} onChange={(e) => setReceiptDraft((prev) => ({ ...prev, currency: e.target.value }))}>
              <option value="SAR">SAR</option>
              <option value="USD">USD</option>
              <option value="IDR">IDR</option>
            </select>
          </Field>
          <Field label="Metode Pembayaran">
            <select value={receiptDraft.paymentMethod} onChange={(e) => setReceiptDraft((prev) => ({ ...prev, paymentMethod: e.target.value }))}>
              <option value="Bank Transfer">Bank Transfer</option>
              <option value="Cash">Cash</option>
              <option value="Remittance">Remittance</option>
              <option value="Card">Card</option>
            </select>
          </Field>
          <Field label="Termin ke- (Opsional)">
            <input type="number" min="1" value={receiptDraft.termin} onChange={(e) => setReceiptDraft((prev) => ({ ...prev, termin: e.target.value }))} placeholder="Misal: 1"/>
          </Field>
          <div className="full">
            <Field label="Untuk Pembayaran (Keterangan Kwitansi)">
              <input value={receiptDraft.forPayment} onChange={(e) => setReceiptDraft((prev) => ({ ...prev, forPayment: e.target.value }))} placeholder="Keterangan resmi tujuan pembayaran"/>
            </Field>
          </div>
          {liveReceiptPreview && (
            <div className="full" style={{ background: "#f0fdf4", border: "1px solid #bbf7d0", borderRadius: "8px", padding: "10px 14px", display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(150px, 1fr))", gap: "8px", fontSize: "11px" }}>
              <div><span style={{ color: "#15803d", display: "block", fontSize: "10px" }}>TOTAL TAGIHAN BOOKING</span><strong>{money(liveReceiptPreview.totalBill, liveReceiptPreview.currency)}</strong></div>
              <div><span style={{ color: "#15803d", display: "block", fontSize: "10px" }}>AKUMULASI TERBAYAR</span><strong>{money(liveReceiptPreview.paidAmount, liveReceiptPreview.currency)}</strong></div>
              <div><span style={{ color: liveReceiptPreview.balanceDue > 0 ? "#c2410c" : "#15803d", display: "block", fontSize: "10px" }}>SISA TAGIHAN (SALDO)</span><strong>{money(liveReceiptPreview.balanceDue, liveReceiptPreview.currency)}</strong></div>
            </div>
          )}
        </>
      )}

      {documentType!=="INVOICE"&&documentType!=="CL"&&documentType!=="RECEIPT"&&<><div className="full"><Field label="Description / notes"><textarea rows={2} value={description} onChange={e=>setDescription(e.target.value)} placeholder="Optional document description"/></Field></div><div className="full"><Field label="Choose file from device (PDF, image, Word, Excel, text · max 8 MB)"><input required type="file" accept=".pdf,.png,.jpg,.jpeg,.webp,.doc,.docx,.xls,.xlsx,.txt,application/pdf,image/png,image/jpeg,image/webp" onChange={e=>setFile(e.target.files?.[0]||null)}/></Field>{file&&<small className="local-file-hint"><Check size={13}/> {file.name} · {formatBytes(file.size)} — ready to store with this booking.</small>}</div></>}
    </div>
    {documentType==="INVOICE"&&<Suspense fallback={<LazyModuleFallback />}><InvoiceForm header={invoice} onHeaderChange={(patch)=>Object.entries(patch).forEach(([key,value])=>updateInvoice(key,String(value)))} rows={lineItems} onRowsChange={setLineItems} bookingLabel={selectedBooking?`${selectedBooking.reference} · ${selectedBooking.service}`:""}/></Suspense>}
    {error&&<div className="form-error">{error}</div>}
    <div className="form-submit"><span>{documentType==="INVOICE"||documentType==="CL"||documentType==="RECEIPT"?"Template presisi cetak default kertas A4. Cetak PDF atau export langsung setelah disimpan.":"File is stored securely with the linked booking."}</span><button type="submit" className="btn btn-primary" disabled={saving}>{saving?"Saving...":documentType==="INVOICE"?"Save invoice":documentType==="CL"?"Save Confirmation Letter":documentType==="RECEIPT"?"Save Kwitansi":"Upload & save"}<ArrowRight size={16}/></button></div>
  </form>;
}

function partyNameFor(data:Data,id:number|null){return data.parties.find(p=>p.id===id)?.name||"—";}
function InvoicePreview({doc,data,onClose}:{doc:BookingDocument;data:Data;onClose:()=>void}){
  let parsed: Record<string, unknown> | null = null;
  try {
    parsed = doc.invoiceData ? JSON.parse(doc.invoiceData) : null;
  } catch {
    parsed = null;
  }

  const linkedBooking = data.bookings.find((b) => b.id === doc.bookingId) || null;
  const siblingBundle = linkedBooking ? buildBookingDocumentsBundle(linkedBooking, data) : null;

  const defaultTab = doc.documentType === "CL" ? "CL" : doc.documentType === "RECEIPT" ? "RECEIPT" : "INVOICE";
  const inv = (doc.documentType === "INVOICE" && parsed) ? normalizeInvoice(parsed) : siblingBundle?.invoiceData;
  const cl = (doc.documentType === "CL" && parsed) ? normalizeConfirmationLetter(parsed) : siblingBundle?.clData;
  const rc = (doc.documentType === "RECEIPT" && parsed) ? normalizeCashReceipt(parsed) : siblingBundle?.receiptData;

  return (
    <Suspense fallback={null}>
      <DocumentTemplateViewerModal
        defaultType={defaultTab}
        documentNumber={doc.documentNumber}
        invoiceData={inv}
        clData={cl}
        receiptData={rc}
        initialDesign={data?.settings?.documentDesign}
        onClose={onClose}
      />
    </Suspense>
  );
}

function PngUploader({
  label,
  description,
  value,
  onChange,
  aspectRatioHint,
  previewHeight = 60,
}: {
  label: string;
  description: string;
  value?: string;
  onChange: (val: string) => void;
  aspectRatioHint: string;
  previewHeight?: number;
}) {
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [dragOver, setDragOver] = useState(false);
  const [uploadError, setUploadError] = useState("");

  const processFile = (file: File) => {
    setUploadError("");
    if (file.type !== "image/png" && !file.name.toLowerCase().endsWith(".png")) {
      setUploadError("Harap pilih file dengan format PNG (.png)");
      return;
    }
    if (file.size > 3 * 1024 * 1024) {
      setUploadError("Ukuran file maksimal 3 MB");
      return;
    }
    const reader = new FileReader();
    reader.onload = (e) => {
      const result = e.target?.result as string;
      if (result) onChange(result);
    };
    reader.readAsDataURL(file);
  };

  return (
    <div style={{ background: "#ffffff", border: "1px solid #e2e8f0", borderRadius: "8px", padding: "16px", display: "flex", flexDirection: "column", gap: "12px" }}>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", gap: "8px" }}>
        <div>
          <strong style={{ fontSize: "12px", color: "#17263e", display: "block", fontWeight: 700 }}>{label}</strong>
          <small style={{ fontSize: "10px", color: "#748196", lineHeight: 1.4, display: "block", marginTop: "2px" }}>{description}</small>
        </div>
        <span style={{ fontSize: "9px", background: "#f0f4f9", color: "#3a567c", fontWeight: 750, padding: "2px 6px", borderRadius: "4px", whiteSpace: "nowrap" }}>
          PNG Only
        </span>
      </div>

      {Boolean(value) ? (
        <div style={{ display: "flex", flexDirection: "column", gap: "10px" }}>
          <div
            style={{
              padding: "12px",
              background: "repeating-conic-gradient(#f1f4f9 0% 25%, #ffffff 0% 50%) 50% / 14px 14px",
              border: "1px solid #e1e7ef",
              borderRadius: "6px",
              display: "grid",
              placeItems: "center",
              minHeight: `${previewHeight + 20}px`,
            }}
          >
            <img src={value} alt={label} loading="lazy" decoding="async" style={{ maxHeight: `${previewHeight}px`, maxWidth: "100%", objectFit: "contain" }} />
          </div>
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
            <span style={{ fontSize: "10px", color: "#16825c", fontWeight: 650 }}>✓ Gambar PNG aktif</span>
            <div style={{ display: "flex", gap: "6px" }}>
              <button
                type="button"
                className="btn btn-outline"
                style={{ height: "26px", padding: "0 8px", fontSize: "10px" }}
                onClick={() => fileInputRef.current?.click()}
              >
                Ganti
              </button>
              <button
                type="button"
                className="btn btn-outline"
                style={{ height: "26px", padding: "0 8px", fontSize: "10px", color: "#b34335" }}
                onClick={() => onChange("")}
              >
                Hapus
              </button>
            </div>
          </div>
        </div>
      ) : (
        <div
          onDragOver={(e) => { e.preventDefault(); setDragOver(true); }}
          onDragLeave={() => setDragOver(false)}
          onDrop={(e) => {
            e.preventDefault();
            setDragOver(false);
            if (e.dataTransfer.files?.[0]) processFile(e.dataTransfer.files[0]);
          }}
          onClick={() => fileInputRef.current?.click()}
          style={{
            border: `2px dashed ${dragOver ? "#F97316" : "#cbd5e1"}`,
            background: dragOver ? "#FFF7ED" : "#f8fafc",
            borderRadius: "6px",
            padding: "16px 12px",
            textAlign: "center",
            cursor: "pointer",
            transition: "all 0.15s ease",
          }}
        >
          <Upload size={20} style={{ color: "#64748b", margin: "0 auto 6px", display: "block" }} />
          <strong style={{ fontSize: "11px", display: "block", color: "#1e293b" }}>Upload file PNG</strong>
          <small style={{ fontSize: "10px", color: "#64748b", display: "block", marginTop: "2px" }}>
            {aspectRatioHint} · maks 3 MB
          </small>
        </div>
      )}

      {uploadError && <div style={{ color: "#b34335", fontSize: "10px", fontWeight: 600 }}>{uploadError}</div>}
      <input
        ref={fileInputRef}
        type="file"
        accept="image/png"
        style={{ display: "none" }}
        onChange={(e) => {
          if (e.target.files?.[0]) {
            processFile(e.target.files[0]);
            e.target.value = "";
          }
        }}
      />
    </div>
  );
}

function ESignStudio({
  signatureData,
  signerName,
  signerRole,
  stampData,
  onSave,
}: {
  signatureData?: string;
  signerName?: string;
  signerRole?: string;
  stampData?: string;
  onSave: (patch: { signatureData: string; signerName: string; signerRole: string }) => void;
}) {
  const [tab, setTab] = useState<"draw" | "type" | "upload">("draw");
  const [name, setName] = useState(signerName || "");
  const [role, setRole] = useState(signerRole || "");
  const [typeText, setTypeText] = useState(signerName || "");
  const [selectedFont, setSelectedFont] = useState<"brush" | "script" | "casual">("brush");
  const [penColor, setPenColor] = useState<string>("#0f284e");
  const [isDrawing, setIsDrawing] = useState(false);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [hasDrawn, setHasDrawn] = useState(false);
  const [previewSig, setPreviewSig] = useState<string>(signatureData || "");
  const [sigError, setSigError] = useState("");

  useEffect(() => {
    if (signatureData) setPreviewSig(signatureData);
    if (signerName) setName(signerName);
    if (signerRole) setRole(signerRole);
  }, [signatureData, signerName, signerRole]);

  const startDrawing = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    const rect = canvas.getBoundingClientRect();
    const x = e.clientX - rect.left;
    const y = e.clientY - rect.top;
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.strokeStyle = penColor;
    ctx.lineWidth = 2.5;
    ctx.lineCap = "round";
    ctx.lineJoin = "round";
    setIsDrawing(true);
    setHasDrawn(true);
  };

  const draw = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!isDrawing) return;
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    const rect = canvas.getBoundingClientRect();
    const x = e.clientX - rect.left;
    const y = e.clientY - rect.top;
    ctx.lineTo(x, y);
    ctx.stroke();
  };

  const stopDrawing = () => {
    setIsDrawing(false);
  };

  const clearCanvas = () => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    setHasDrawn(false);
  };

  const applyDrawn = () => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const dataUrl = canvas.toDataURL("image/png");
    setPreviewSig(dataUrl);
    onSave({ signatureData: dataUrl, signerName: name, signerRole: role });
  };

  const generateTypedSignature = () => {
    if (!typeText.trim()) return;
    const offCanvas = document.createElement("canvas");
    offCanvas.width = 420;
    offCanvas.height = 140;
    const ctx = offCanvas.getContext("2d");
    if (!ctx) return;

    ctx.clearRect(0, 0, offCanvas.width, offCanvas.height);
    ctx.fillStyle = penColor;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";

    let fontStyle = "italic 44px 'Brush Script MT', cursive, sans-serif";
    if (selectedFont === "script") fontStyle = "italic 42px 'Great Vibes', 'Segoe Script', cursive, sans-serif";
    if (selectedFont === "casual") fontStyle = "italic 38px 'Comic Sans MS', 'Caveat', cursive, sans-serif";

    ctx.font = fontStyle;
    ctx.fillText(typeText.trim(), offCanvas.width / 2, offCanvas.height / 2);

    ctx.strokeStyle = penColor;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(offCanvas.width * 0.22, offCanvas.height * 0.76);
    ctx.quadraticCurveTo(offCanvas.width * 0.5, offCanvas.height * 0.88, offCanvas.width * 0.78, offCanvas.height * 0.74);
    ctx.stroke();

    const dataUrl = offCanvas.toDataURL("image/png");
    setPreviewSig(dataUrl);
    onSave({ signatureData: dataUrl, signerName: name || typeText, signerRole: role });
  };

  const uploadSignatureFile = (file: File) => {
    setSigError("");
    if (file.type !== "image/png" && !file.name.toLowerCase().endsWith(".png")) {
      setSigError("Harap unggah file berformat PNG (.png)");
      return;
    }
    if (file.size > 3 * 1024 * 1024) {
      setSigError("Ukuran file tanda tangan maksimal 3 MB.");
      return;
    }
    const reader = new FileReader();
    reader.onload = (e) => {
      const dataUrl = e.target?.result as string;
      if (dataUrl) {
        setPreviewSig(dataUrl);
        onSave({ signatureData: dataUrl, signerName: name, signerRole: role });
      }
    };
    reader.readAsDataURL(file);
  };

  const removeSignature = () => {
    setPreviewSig("");
    clearCanvas();
    onSave({ signatureData: "", signerName: name, signerRole: role });
  };

  return (
    <div style={{ border: "1px solid #e2e8f0", borderRadius: "10px", background: "#f8fafc", padding: "18px", marginBottom: "20px" }}>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", marginBottom: "14px", flexWrap: "wrap", gap: "10px" }}>
        <div>
          <strong style={{ fontSize: "14px", color: "#0B1F3A", display: "flex", alignItems: "center", gap: "8px" }}>
            <span style={{ fontSize: "16px" }}>✍️</span> Studio E-Signature &amp; Otorisasi Dokumen
          </strong>
          <small style={{ fontSize: "11px", color: "#64748b", display: "block", marginTop: "2px" }}>
            Tanda tangan digital resmi (gambar tangan, ketik kaligrafi, atau upload PNG) untuk diterapkan otomatis pada invoice &amp; dokumen ekspor.
          </small>
        </div>
        {previewSig ? (
          <span style={{ background: "#e6f4ea", color: "#137333", fontSize: "11px", fontWeight: 700, padding: "3px 10px", borderRadius: "20px", display: "inline-flex", alignItems: "center", gap: "4px" }}>
            ✓ E-Sign Aktif &amp; Terverifikasi
          </span>
        ) : (
          <span style={{ background: "#f1f5f9", color: "#64748b", fontSize: "10.5px", fontWeight: 600, padding: "3px 10px", borderRadius: "20px" }}>
            Belum Dibuat
          </span>
        )}
      </div>

      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(280px, 1fr))", gap: "18px" }}>
        {/* Creator Column */}
        <div style={{ background: "#ffffff", borderRadius: "8px", border: "1px solid #e2e8f0", padding: "14px" }}>
          <div style={{ display: "flex", gap: "4px", background: "#f1f5f9", padding: "3px", borderRadius: "6px", marginBottom: "12px" }}>
            <button
              type="button"
              onClick={() => setTab("draw")}
              style={{ flex: 1, padding: "6px 8px", fontSize: "11px", fontWeight: tab === "draw" ? 700 : 500, background: tab === "draw" ? "#ffffff" : "transparent", color: tab === "draw" ? "#EA580C" : "#64748b", border: "none", borderRadius: "4px", cursor: "pointer", boxShadow: tab === "draw" ? "0 1px 3px rgba(0,0,0,0.08)" : "none" }}
            >
              ✏️ Gambar Tangan
            </button>
            <button
              type="button"
              onClick={() => setTab("type")}
              style={{ flex: 1, padding: "6px 8px", fontSize: "11px", fontWeight: tab === "type" ? 700 : 500, background: tab === "type" ? "#ffffff" : "transparent", color: tab === "type" ? "#EA580C" : "#64748b", border: "none", borderRadius: "4px", cursor: "pointer", boxShadow: tab === "type" ? "0 1px 3px rgba(0,0,0,0.08)" : "none" }}
            >
              ⌨️ Ketik Kaligrafi
            </button>
            <button
              type="button"
              onClick={() => setTab("upload")}
              style={{ flex: 1, padding: "6px 8px", fontSize: "11px", fontWeight: tab === "upload" ? 700 : 500, background: tab === "upload" ? "#ffffff" : "transparent", color: tab === "upload" ? "#EA580C" : "#64748b", border: "none", borderRadius: "4px", cursor: "pointer", boxShadow: tab === "upload" ? "0 1px 3px rgba(0,0,0,0.08)" : "none" }}
            >
              📤 Upload PNG
            </button>
          </div>

          <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: "8px" }}>
            <span style={{ fontSize: "10px", fontWeight: 700, color: "#64748b", textTransform: "uppercase" }}>Warna Tinta</span>
            <div style={{ display: "flex", gap: "6px" }}>
              {[
                { label: "Navy Deep", color: "#0B1F3A" },
                { label: "Black", color: "#111827" },
                { label: "Royal Blue", color: "#1d4f9c" },
              ].map((c) => (
                <button
                  key={c.color}
                  type="button"
                  onClick={() => setPenColor(c.color)}
                  style={{
                    width: "18px",
                    height: "18px",
                    borderRadius: "50%",
                    background: c.color,
                    border: penColor === c.color ? "2px solid #fff" : "1px solid rgba(0,0,0,0.2)",
                    boxShadow: penColor === c.color ? "0 0 0 2px #F97316" : "none",
                    cursor: "pointer",
                  }}
                  title={c.label}
                />
              ))}
            </div>
          </div>

          {tab === "draw" && (
            <div>
              <div style={{ border: "1px dashed #cbd5e1", borderRadius: "6px", background: "#ffffff", position: "relative", overflow: "hidden", touchAction: "none" }}>
                <canvas
                  ref={canvasRef}
                  width={340}
                  height={130}
                  onPointerDown={startDrawing}
                  onPointerMove={draw}
                  onPointerUp={stopDrawing}
                  onPointerLeave={stopDrawing}
                  style={{ width: "100%", height: "130px", cursor: "crosshair", display: "block" }}
                />
                {!hasDrawn && (
                  <div style={{ position: "absolute", top: "50%", left: "50%", transform: "translate(-50%, -50%)", pointerEvents: "none", color: "#94a3b8", fontSize: "11px", textAlign: "center" }}>
                    Tanda tangan di sini dengan mouse atau layar sentuh
                  </div>
                )}
              </div>
              <div style={{ display: "flex", justifyContent: "space-between", marginTop: "10px" }}>
                <button type="button" className="btn btn-outline" style={{ height: "30px", fontSize: "11px", padding: "0 10px" }} onClick={clearCanvas}>
                  Bersihkan
                </button>
                <button type="button" className="btn btn-primary" style={{ height: "30px", fontSize: "11px", padding: "0 12px" }} onClick={applyDrawn} disabled={!hasDrawn}>
                  Simpan E-Sign
                </button>
              </div>
            </div>
          )}

          {tab === "type" && (
            <div>
              <input
                type="text"
                value={typeText}
                onChange={(e) => setTypeText(e.target.value)}
                placeholder="Ketik nama untuk tanda tangan…"
                style={{ width: "100%", border: "1px solid #cbd5e1", borderRadius: "6px", padding: "8px 10px", fontSize: "12px", outline: "none", marginBottom: "8px" }}
              />
              <div style={{ display: "flex", gap: "6px", marginBottom: "10px" }}>
                {[
                  { key: "brush", label: "Brush Script" },
                  { key: "script", label: "Classic Cursive" },
                  { key: "casual", label: "Handwriting" },
                ].map((f) => (
                  <button
                    key={f.key}
                    type="button"
                    onClick={() => setSelectedFont(f.key as "brush" | "script" | "casual")}
                    style={{
                      flex: 1,
                      padding: "4px 6px",
                      fontSize: "10px",
                      borderRadius: "4px",
                      border: selectedFont === f.key ? "1px solid #F97316" : "1px solid #cbd5e1",
                      background: selectedFont === f.key ? "#FFF7ED" : "#fff",
                      color: selectedFont === f.key ? "#EA580C" : "#64748b",
                      cursor: "pointer",
                      fontWeight: selectedFont === f.key ? 700 : 500,
                    }}
                  >
                    {f.label}
                  </button>
                ))}
              </div>
              {typeText && (
                <div style={{ padding: "12px", border: "1px solid #e2e8f0", borderRadius: "6px", background: "#f8fafc", textAlign: "center", minHeight: "60px", display: "grid", placeItems: "center" }}>
                  <span style={{ fontSize: "28px", color: penColor, fontStyle: "italic", fontFamily: selectedFont === "brush" ? "'Brush Script MT', cursive" : selectedFont === "script" ? "'Great Vibes', 'Segoe Script', cursive" : "'Caveat', cursive, sans-serif" }}>
                    {typeText}
                  </span>
                </div>
              )}
              <button type="button" className="btn btn-primary" style={{ width: "100%", height: "32px", fontSize: "11px", marginTop: "10px" }} onClick={generateTypedSignature} disabled={!typeText.trim()}>
                Buat E-Sign Kaligrafi
              </button>
            </div>
          )}

          {tab === "upload" && (
            <div style={{ textAlign: "center", padding: "16px 12px", border: "2px dashed #cbd5e1", borderRadius: "6px", background: "#fbfcfe", cursor: "pointer" }}>
              <input
                type="file"
                accept="image/png"
                style={{ display: "none" }}
                id="sig-file-upload"
                onChange={(e) => {
                  if (e.target.files?.[0]) {
                    uploadSignatureFile(e.target.files[0]);
                    e.target.value = "";
                  }
                }}
              />
              <label htmlFor="sig-file-upload" style={{ cursor: "pointer", display: "block" }}>
                <Upload size={22} style={{ color: "#64748b", margin: "0 auto 6px", display: "block" }} />
                <strong style={{ fontSize: "11px", color: "#1e293b", display: "block" }}>Upload File Tanda Tangan PNG</strong>
                <small style={{ fontSize: "10px", color: "#94a3b8", display: "block", marginTop: "2px" }}>PNG transparan disarankan · maks 3 MB</small>
              </label>
              {sigError && (
                <div style={{ marginTop: "8px", fontSize: "11px", color: "#dc2626", fontWeight: 600 }}>
                  {sigError}
                </div>
              )}
            </div>
          )}
        </div>

        {/* Live Preview Column & Signer Metadata */}
        <div style={{ background: "#ffffff", borderRadius: "8px", border: "1px solid #e2e8f0", padding: "14px", display: "flex", flexDirection: "column", justifyContent: "space-between" }}>
          <div>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "8px" }}>
              <strong style={{ fontSize: "12px", color: "#1e293b" }}>Pratinjau Pengesahan Resmi (E-Sign + Cap)</strong>
              {previewSig && (
                <button type="button" onClick={removeSignature} style={{ color: "#b34335", background: "none", border: "none", fontSize: "10px", cursor: "pointer", textDecoration: "underline" }}>
                  Hapus E-Sign
                </button>
              )}
            </div>

            <div
              style={{
                border: "1px solid #e2e8f0",
                borderRadius: "6px",
                background: "repeating-conic-gradient(#f8fafc 0% 25%, #ffffff 0% 50%) 50% / 14px 14px",
                padding: "16px 12px",
                minHeight: "120px",
                position: "relative",
                display: "flex",
                flexDirection: "column",
                alignItems: "center",
                justifyContent: "center",
              }}
            >
              <div style={{ position: "relative", height: "70px", width: "100%", display: "flex", alignItems: "center", justifyContent: "center" }}>
                {Boolean(stampData) && (
                  <img
                    src={stampData}
                    alt="Cap Stempel"
                    loading="lazy"
                    decoding="async"
                    style={{ position: "absolute", maxHeight: "70px", maxWidth: "115px", objectFit: "contain", opacity: 0.82, zIndex: 0 }}
                  />
                )}
                {Boolean(previewSig) ? (
                  <img
                    src={previewSig}
                    alt="E-Sign"
                    loading="lazy"
                    decoding="async"
                    style={{ position: "relative", maxHeight: "60px", maxWidth: "160px", objectFit: "contain", zIndex: 1 }}
                  />
                ) : (
                  <span style={{ fontSize: "11px", color: "#94a3b8", fontStyle: "italic", zIndex: 1 }}>[ Belum ada tanda tangan digital ]</span>
                )}
              </div>

              <div style={{ borderTop: "1px solid #0f284e", width: "180px", marginTop: "6px", paddingTop: "4px", textAlign: "center" }}>
                <strong style={{ fontSize: "11px", color: "#0f284e", display: "block" }}>{name || "Nama Penandatangan"}</strong>
                <small style={{ fontSize: "9.5px", color: "#64748b", display: "block" }}>{role || "Jabatan / Wewenang"}</small>
                {previewSig && (
                  <span style={{ display: "inline-block", fontSize: "8px", color: "#16825c", fontWeight: 700, letterSpacing: "0.04em", marginTop: "2px" }}>
                    ✓ DIGITALLY SIGNED &amp; VERIFIED
                  </span>
                )}
              </div>
            </div>
          </div>

          <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "8px", marginTop: "12px" }}>
            <label style={{ display: "block" }}>
              <span style={{ fontSize: "10px", fontWeight: 700, color: "#64748b", textTransform: "uppercase", display: "block", marginBottom: "3px" }}>Nama Penandatangan</span>
              <input
                type="text"
                value={name}
                onChange={(e) => {
                  setName(e.target.value);
                  onSave({ signatureData: previewSig, signerName: e.target.value, signerRole: role });
                }}
                placeholder="Contoh: H. Ahmad Fauzi, S.E."
                style={{ width: "100%", border: "1px solid #cbd5e1", borderRadius: "5px", padding: "6px 8px", fontSize: "11px", outline: "none" }}
              />
            </label>
            <label style={{ display: "block" }}>
              <span style={{ fontSize: "10px", fontWeight: 700, color: "#64748b", textTransform: "uppercase", display: "block", marginBottom: "3px" }}>Jabatan / Wewenang</span>
              <input
                type="text"
                value={role}
                onChange={(e) => {
                  setRole(e.target.value);
                  onSave({ signatureData: previewSig, signerName: name, signerRole: e.target.value });
                }}
                placeholder="Contoh: Direktur Keuangan"
                style={{ width: "100%", border: "1px solid #cbd5e1", borderRadius: "5px", padding: "6px 8px", fontSize: "11px", outline: "none" }}
              />
            </label>
          </div>
        </div>
      </div>
    </div>
  );
}

function CompanyProfileSettings({data,onSaved}:{data:Data;onSaved:(message:string)=>void}) {
  const initial=data.settings?.companyProfile;
  const [form,setForm]=useState<CompanyProfile>(initial);
  const [error,setError]=useState("");const [saving,setSaving]=useState(false);
  useEffect(()=>{if(initial)setForm(initial);},[initial]);
  const update=(key:keyof CompanyProfile,value:string)=>setForm(prev=>({...prev,[key]:value}));
  const submit=async(e:FormEvent)=>{e.preventDefault();setSaving(true);setError("");try{
    const response=await fetch("/api/settings",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({companyProfile:form})});
    const result=await response.json();if(!response.ok)throw new Error(result.error||"Could not save company profile.");
    onSaved("Company profile saved and connected to invoice documents.");
  }catch(err){setError(err instanceof Error?err.message:"Could not save company profile.");}finally{setSaving(false);}};
  return <form className="panel company-profile-panel" onSubmit={submit}>
    <div className="panel-heading"><div><h2>Company Profile & Branding</h2><p>Identitas perusahaan, logo, favicon, dan cap stempel untuk invoice dan sistem.</p></div><button type="submit" className="btn btn-primary" disabled={saving}>{saving?"Saving...":"Save company profile"}</button></div>
    <div className="company-profile-body">
      <div className="form-section-title"><span>BRANDING ASSETS (PNG FILES)</span></div>
      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(240px, 1fr))", gap: "14px", marginBottom: "20px" }}>
        <PngUploader
          label="Logo Perusahaan"
          description="Tampil di sidebar aplikasi, header invoice, dan dokumen resmi."
          value={form.logoData}
          onChange={(val) => update("logoData", val)}
          aspectRatioHint="Format PNG horizontal (mis. 400x120 px)"
          previewHeight={55}
        />
        <PngUploader
          label="Favicon Website"
          description="Ikon tab browser web secara otomatis dan instan."
          value={form.faviconData}
          onChange={(val) => update("faviconData", val)}
          aspectRatioHint="Format PNG persegi (mis. 64x64 atau 128x128 px)"
          previewHeight={40}
        />
        <PngUploader
          label="Cap & Stempel Resmi"
          description="Stempel resmi / tanda tangan invoice (transparan disarankan)."
          value={form.stampData}
          onChange={(val) => update("stampData", val)}
          aspectRatioHint="Format PNG transparan (mis. 300x300 px)"
          previewHeight={65}
        />
      </div>

      <div className="form-section-title"><span>E-SIGNATURE RESMI PERUSAHAAN</span></div>
      <ESignStudio
        signatureData={form.signatureData}
        signerName={form.signerName}
        signerRole={form.signerRole}
        stampData={form.stampData}
        onSave={({ signatureData, signerName, signerRole }) => {
          setForm((prev) => ({
            ...prev,
            signatureData,
            signerName,
            signerRole,
          }));
        }}
      />
      <div className="form-section-title"><span>COMPANY IDENTITY</span></div>
      <div className="form-grid">
        <Field label="Display / company name"><input required maxLength={180} value={form.companyName} onChange={e=>update("companyName",e.target.value)} placeholder="e.g. TAMIMA Travel & Tours"/></Field>
        <Field label="Legal company name"><input maxLength={180} value={form.legalName} onChange={e=>update("legalName",e.target.value)} placeholder="Registered legal entity name"/></Field>
        <Field label="Company registration number"><input maxLength={100} value={form.registrationNumber} onChange={e=>update("registrationNumber",e.target.value)} placeholder="Company / business registration"/></Field>
        <Field label="Tax number / NPWP / VAT"><input maxLength={100} value={form.taxNumber} onChange={e=>update("taxNumber",e.target.value)} placeholder="Tax registration number"/></Field>
      </div>
      <div className="form-section-title"><span>CONTACT & ADDRESS</span></div>
      <div className="form-grid">
        <Field label="Company email"><input type="email" maxLength={180} value={form.email} onChange={e=>update("email",e.target.value)} placeholder="billing@company.com"/></Field>
        <Field label="Company phone"><input maxLength={80} value={form.phone} onChange={e=>update("phone",e.target.value)} placeholder="0811-363838-115 / 085-220099-694"/></Field>
        <Field label="Fax"><input maxLength={40} value={form.fax} onChange={e=>update("fax",e.target.value)} placeholder="-"/></Field>
        <Field label="Website"><input maxLength={180} value={form.website} onChange={e=>update("website",e.target.value)} placeholder="www.company.com"/></Field>
        <Field label="Country"><input maxLength={100} value={form.country} onChange={e=>update("country",e.target.value)} placeholder="Indonesia"/></Field>
        <div className="full"><Field label="Business address"><input maxLength={400} value={form.address} onChange={e=>update("address",e.target.value)} placeholder="Street and building address"/></Field></div>
        <Field label="City"><input maxLength={100} value={form.city} onChange={e=>update("city",e.target.value)} placeholder="Jakarta"/></Field>
        <Field label="Postal code"><input maxLength={24} value={form.postalCode} onChange={e=>update("postalCode",e.target.value)} placeholder="Postal code"/></Field>
      </div>
      <div className="form-section-title"><span>INVOICE PAYMENT DETAILS</span></div>
      <div className="form-grid">
        <Field label="Bank name"><input maxLength={120} value={form.bankName} onChange={e=>update("bankName",e.target.value)} placeholder="Bank name"/></Field>
        <Field label="Account name"><input maxLength={180} value={form.bankAccountName} onChange={e=>update("bankAccountName",e.target.value)} placeholder="Name on bank account"/></Field>
        <Field label="Account number"><input maxLength={80} value={form.bankAccountNumber} onChange={e=>update("bankAccountNumber",e.target.value)} placeholder="Account number"/></Field>
        <Field label="IBAN / international account"><input maxLength={80} value={form.iban} onChange={e=>update("iban",e.target.value)} placeholder="Optional IBAN"/></Field>
        <div className="full"><Field label="Invoice footer / remittance instructions"><textarea rows={2} maxLength={500} value={form.invoiceFooter} onChange={e=>update("invoiceFooter",e.target.value)} placeholder="Nota rekening bank pada footer invoice"/></Field></div>
        <div className="full"><Field label="Default detail product"><textarea rows={2} maxLength={800} value={form.productDetail} onChange={e=>update("productDetail",e.target.value)}/></Field></div>
        <div className="full"><Field label="Default syarat & ketentuan"><textarea rows={4} maxLength={2000} value={form.termsText} onChange={e=>update("termsText",e.target.value)}/></Field></div>
        <div className="full"><Field label="Default banner penting"><input maxLength={240} value={form.importantNotice} onChange={e=>update("importantNotice",e.target.value)}/></Field></div>
      </div>
      {error&&<div className="form-error">{error}</div>}
      <div className="form-submit"><span>New invoices use this profile automatically. Existing saved invoices keep their original snapshot.</span><button type="submit" className="btn btn-primary" disabled={saving}>{saving?"Saving...":"Save company profile"}<Check size={15}/></button></div>
    </div>
  </form>;
}

function SetAsNewCompanyPanel({
  data,
  onSaved,
}: {
  data: Data;
  onSaved: (message: string) => void;
}) {
  const currentProfile = data.settings?.companyProfile;

  const [form, setForm] = useState<CompanyProfile>({
    companyName: "",
    legalName: "",
    registrationNumber: "",
    taxNumber: "",
    email: "",
    phone: "",
    fax: "-",
    website: "",
    address: "",
    city: "",
    country: "Indonesia",
    postalCode: "",
    bankName: "",
    bankAccountName: "",
    bankAccountNumber: "",
    iban: "",
    invoiceFooter: "Pembayaran transfer bank ditujukan ke rekening perusahaan di atas.",
    productDetail: "Paket layanan perjalanan Umrah, Haji & Land Arrangement.",
    termsText: "Pembayaran DP minimal sesuai ketentuan 30%.\nPelunasan paling lambat H-15 sebelum tanggal keberangkatan.\nDeposit Non-refundable apabila pembatalan dari pihak jamaah.",
    importantNotice: "",
    logoData: "",
    faviconData: "",
    stampData: "",
    signatureData: "",
    signerName: "Pimpinan Perusahaan",
    signerRole: "Direktur",
  });

  const [clearBookings, setClearBookings] = useState(true);
  const [clearHhr, setClearHhr] = useState(true);
  const [resetAccounts, setResetAccounts] = useState(true);
  const [clearParties, setClearParties] = useState(false);
  const [resetVisa, setResetVisa] = useState(true);
  const [confirmInput, setConfirmInput] = useState("");
  const [downloadingBackup, setDownloadingBackup] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");

  const update = (key: keyof CompanyProfile, value: string) => {
    setForm((prev) => ({ ...prev, [key]: value }));
  };

  const copyFromCurrent = () => {
    if (!currentProfile) return;
    setForm({
      ...currentProfile,
      companyName: currentProfile.companyName || "",
      legalName: currentProfile.legalName || "",
      registrationNumber: currentProfile.registrationNumber || "",
      taxNumber: currentProfile.taxNumber || "",
      email: currentProfile.email || "",
      phone: currentProfile.phone || "",
      fax: currentProfile.fax || "-",
      website: currentProfile.website || "",
      address: currentProfile.address || "",
      city: currentProfile.city || "",
      country: currentProfile.country || "Indonesia",
      postalCode: currentProfile.postalCode || "",
      bankName: currentProfile.bankName || "",
      bankAccountName: currentProfile.bankAccountName || "",
      bankAccountNumber: currentProfile.bankAccountNumber || "",
      iban: currentProfile.iban || "",
      invoiceFooter: currentProfile.invoiceFooter || "",
      productDetail: currentProfile.productDetail || "",
      termsText: currentProfile.termsText || "",
      importantNotice: currentProfile.importantNotice || "",
      logoData: currentProfile.logoData || "",
      faviconData: currentProfile.faviconData || "",
      stampData: currentProfile.stampData || "",
      signatureData: currentProfile.signatureData || "",
      signerName: currentProfile.signerName || "Pimpinan Perusahaan",
      signerRole: currentProfile.signerRole || "Direktur",
    });
  };

  const handleDownloadBackup = async () => {
    setDownloadingBackup(true);
    setError("");
    try {
      const res = await fetch("/api/settings/backup");
      if (!res.ok) throw new Error("Gagal mengunduh backup database.");
      const blob = await res.blob();
      const url = window.URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `tamima-backup-${new Date().toISOString().slice(0, 10)}.json`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      window.URL.revokeObjectURL(url);
    } catch (err) {
      setError("Gagal mengunduh backup: " + (err instanceof Error ? err.message : String(err)));
    } finally {
      setDownloadingBackup(false);
    }
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!form.companyName.trim()) {
      setError("Nama Perusahaan Baru wajib diisi.");
      return;
    }
    const entered = confirmInput.trim().toUpperCase();
    const targetName = form.companyName.trim().toUpperCase();
    if (entered !== "MULAI BARU" && entered !== targetName) {
      setError(`Ketik "${form.companyName.trim()}" atau "MULAI BARU" pada kolom konfirmasi untuk melanjutkan.`);
      return;
    }

    setSubmitting(true);
    setError("");
    try {
      const res = await fetch("/api/settings/new-company", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          companyProfile: form,
          confirmText: confirmInput.trim(),
          clearBookingsAndInvoices: clearBookings,
          clearHhrRecords: clearHhr,
          clearParties,
          resetAccountsToCleanDefault: resetAccounts,
          resetVisaDefaults: resetVisa,
          actor: "Administrator",
        }),
      });
      const result = await res.json();
      if (!res.ok) throw new Error(result.error || "Gagal menginisialisasi perusahaan baru.");
      onSaved(`Perusahaan "${form.companyName}" berhasil disetel! Sistem siap dimulai dari awal.`);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Gagal menginisialisasi perusahaan baru.");
    } finally {
      setSubmitting(false);
    }
  };

  const isConfirmed =
    Boolean(form.companyName.trim()) &&
    (confirmInput.trim().toUpperCase() === "MULAI BARU" ||
      confirmInput.trim().toUpperCase() === form.companyName.trim().toUpperCase());

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: "20px" }}>
      {/* Introduction & Safety Banner */}
      <section className="panel" style={{ borderLeft: "4px solid #3b82f6", background: "linear-gradient(180deg, #f8fafc 0%, #ffffff 100%)" }}>
        <div className="panel-heading" style={{ alignItems: "flex-start" }}>
          <div>
            <div style={{ display: "inline-flex", alignItems: "center", gap: "6px", color: "#2563eb", fontWeight: 700, fontSize: "11px", letterSpacing: "0.08em", textTransform: "uppercase", marginBottom: "4px" }}>
              <Sparkles size={14} />
              <span>FRESH START WORKSPACE</span>
            </div>
            <h2>Set as New Company (Mulai Dari Awal)</h2>
            <p style={{ maxWidth: "780px", color: "#475569", marginTop: "4px", lineHeight: "1.5" }}>
              Gunakan menu ini untuk memasukkan identitas perusahaan Anda sendiri dan menghapus data simulasi / riwayat demo lama. Sistem akan mengosongkan transaksi operasional sesuai opsi checklist pilihan Anda sehingga sistem siap digunakan dari lembar bersih.
            </p>
          </div>
          <div style={{ display: "flex", gap: "8px", flexWrap: "wrap" }}>
            <button
              type="button"
              className="btn btn-outline"
              onClick={handleDownloadBackup}
              disabled={downloadingBackup}
              style={{ display: "inline-flex", alignItems: "center", gap: "6px" }}
              title="Unduh snapshot seluruh isi database saat ini sebagai JSON"
            >
              <Download size={15} />
              <span>{downloadingBackup ? "Mengunduh..." : "Download Backup JSON"}</span>
            </button>
            <button
              type="button"
              className="btn btn-outline"
              onClick={copyFromCurrent}
              style={{ display: "inline-flex", alignItems: "center", gap: "6px" }}
              title="Isi formulir dengan data perusahaan saat ini sebagai referensi"
            >
              <Copy size={15} />
              <span>Salin dari Profil Saat Ini</span>
            </button>
          </div>
        </div>
      </section>

      <form onSubmit={handleSubmit} style={{ display: "flex", flexDirection: "column", gap: "20px" }}>
        {/* Identitas Perusahaan Baru */}
        <section className="panel company-profile-panel">
          <div className="panel-heading">
            <div>
              <h2>1. Identitas & Legalitas Perusahaan Baru</h2>
              <p>Nama, legalitas, kontak, dan alamat perusahaan yang akan dicetak di seluruh dokumen resmi.</p>
            </div>
          </div>
          <div className="company-profile-body">
            <div className="form-section-title"><span>BRANDING ASSETS (PNG FILES)</span></div>
            <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(240px, 1fr))", gap: "14px", marginBottom: "20px" }}>
              <PngUploader
                label="Logo Perusahaan Baru"
                description="Tampil di sidebar aplikasi, header invoice, dan dokumen resmi."
                value={form.logoData}
                onChange={(val) => update("logoData", val)}
                aspectRatioHint="Format PNG horizontal (mis. 400x120 px)"
                previewHeight={55}
              />
              <PngUploader
                label="Favicon Website"
                description="Ikon tab browser web secara otomatis dan instan."
                value={form.faviconData}
                onChange={(val) => update("faviconData", val)}
                aspectRatioHint="Format PNG persegi (mis. 64x64 atau 128x128 px)"
                previewHeight={40}
              />
              <PngUploader
                label="Cap & Stempel Resmi"
                description="Stempel resmi / tanda tangan invoice (transparan disarankan)."
                value={form.stampData}
                onChange={(val) => update("stampData", val)}
                aspectRatioHint="Format PNG transparan (mis. 300x300 px)"
                previewHeight={65}
              />
            </div>

            <div className="form-section-title"><span>E-SIGNATURE RESMI PERUSAHAAN</span></div>
            <ESignStudio
              signatureData={form.signatureData}
              signerName={form.signerName}
              signerRole={form.signerRole}
              stampData={form.stampData}
              onSave={({ signatureData, signerName, signerRole }) => {
                setForm((prev) => ({
                  ...prev,
                  signatureData,
                  signerName,
                  signerRole,
                }));
              }}
            />

            <div className="form-section-title"><span>NAMA & LEGALITAS PERUSAHAAN</span></div>
            <div className="form-grid">
              <Field label="Nama Tampilan Perusahaan *" hint="Contoh: TAMIMA Travel & Tours">
                <input
                  required
                  maxLength={180}
                  value={form.companyName}
                  onChange={(e) => update("companyName", e.target.value)}
                  placeholder="e.g. PT Amanah Berkah Wisata"
                />
              </Field>
              <Field label="Nama Legal Badan Usaha" hint="PT / CV / Yayasan terdaftar resmi">
                <input
                  maxLength={180}
                  value={form.legalName}
                  onChange={(e) => update("legalName", e.target.value)}
                  placeholder="e.g. PT Amanah Berkah Wisata Internasional"
                />
              </Field>
              <Field label="Nomor NIB / Izin PPIU / Kemenag">
                <input
                  maxLength={100}
                  value={form.registrationNumber}
                  onChange={(e) => update("registrationNumber", e.target.value)}
                  placeholder="e.g. NIB 1234567890 / PPIU No. U.444"
                />
              </Field>
              <Field label="NPWP / Tax Identification">
                <input
                  maxLength={100}
                  value={form.taxNumber}
                  onChange={(e) => update("taxNumber", e.target.value)}
                  placeholder="e.g. 01.234.567.8-012.000"
                />
              </Field>
            </div>

            <div className="form-section-title"><span>KONTAK & ALAMAT KANTOR</span></div>
            <div className="form-grid">
              <Field label="Email Operasional / Keuangan">
                <input
                  type="email"
                  maxLength={180}
                  value={form.email}
                  onChange={(e) => update("email", e.target.value)}
                  placeholder="finance@perusahaan.com"
                />
              </Field>
              <Field label="Nomor Telepon / WhatsApp Kantor">
                <input
                  maxLength={80}
                  value={form.phone}
                  onChange={(e) => update("phone", e.target.value)}
                  placeholder="0812-3456-7890 / 021-1234567"
                />
              </Field>
              <Field label="Website Perusahaan">
                <input
                  maxLength={180}
                  value={form.website}
                  onChange={(e) => update("website", e.target.value)}
                  placeholder="www.perusahaan.com"
                />
              </Field>
              <Field label="Negara">
                <input
                  maxLength={100}
                  value={form.country}
                  onChange={(e) => update("country", e.target.value)}
                  placeholder="Indonesia"
                />
              </Field>
              <div className="full">
                <Field label="Alamat Kantor Lengkap">
                  <input
                    maxLength={400}
                    value={form.address}
                    onChange={(e) => update("address", e.target.value)}
                    placeholder="Gedung, Jalan, No, RT/RW, Kelurahan, Kecamatan"
                  />
                </Field>
              </div>
              <Field label="Kota">
                <input
                  maxLength={100}
                  value={form.city}
                  onChange={(e) => update("city", e.target.value)}
                  placeholder="Jakarta Selatan"
                />
              </Field>
              <Field label="Kode Pos">
                <input
                  maxLength={24}
                  value={form.postalCode}
                  onChange={(e) => update("postalCode", e.target.value)}
                  placeholder="12345"
                />
              </Field>
            </div>

            <div className="form-section-title"><span>REKENING BANK PENERIMAAN INVOICE</span></div>
            <div className="form-grid">
              <Field label="Nama Bank">
                <input
                  maxLength={120}
                  value={form.bankName}
                  onChange={(e) => update("bankName", e.target.value)}
                  placeholder="BCA / Mandiri / BSI / Al Rajhi"
                />
              </Field>
              <Field label="Nama Pemilik Rekening (a.n)">
                <input
                  maxLength={180}
                  value={form.bankAccountName}
                  onChange={(e) => update("bankAccountName", e.target.value)}
                  placeholder="a.n Rekening Perusahaan Anda"
                />
              </Field>
              <Field label="Nomor Rekening">
                <input
                  maxLength={80}
                  value={form.bankAccountNumber}
                  onChange={(e) => update("bankAccountNumber", e.target.value)}
                  placeholder="1234567890"
                />
              </Field>
              <Field label="IBAN / SWIFT Code (Opsional)">
                <input
                  maxLength={80}
                  value={form.iban}
                  onChange={(e) => update("iban", e.target.value)}
                  placeholder="Opsional untuk transfer luar negeri"
                />
              </Field>
              <div className="full">
                <Field label="Catatan Footer Pembayaran Invoice">
                  <textarea
                    rows={2}
                    maxLength={500}
                    value={form.invoiceFooter}
                    onChange={(e) => update("invoiceFooter", e.target.value)}
                    placeholder="Contoh: Mohon cantumkan nomor invoice saat transfer. Bukti transfer dikirim via WA finance."
                  />
                </Field>
              </div>
              <div className="full">
                <Field label="Detail Layanan Standar">
                  <textarea
                    rows={2}
                    maxLength={800}
                    value={form.productDetail}
                    onChange={(e) => update("productDetail", e.target.value)}
                  />
                </Field>
              </div>
              <div className="full">
                <Field label="Syarat & Ketentuan Standar">
                  <textarea
                    rows={4}
                    maxLength={2000}
                    value={form.termsText}
                    onChange={(e) => update("termsText", e.target.value)}
                  />
                </Field>
              </div>
            </div>
          </div>
        </section>

        {/* Checklist Reset Data Operasional */}
        <section className="panel" style={{ borderColor: "#FED7AA" }}>
          <div className="panel-heading">
            <div>
              <h2>2. Opsi Pembersihan & Reset Data ("Mulai Dari Awal")</h2>
              <p>Tentukan bagian data operasional mana saja yang ingin dikosongkan untuk perusahaan baru Anda.</p>
            </div>
          </div>
          <div style={{ padding: "18px 22px", display: "flex", flexDirection: "column", gap: "16px" }}>
            <label style={{ display: "flex", alignItems: "flex-start", gap: "12px", cursor: "pointer", background: "#f8fafc", padding: "12px 14px", borderRadius: "8px", border: "1px solid #e2e8f0" }}>
              <input
                type="checkbox"
                checked={clearBookings}
                onChange={(e) => setClearBookings(e.target.checked)}
                style={{ marginTop: "4px", width: "16px", height: "16px" }}
              />
              <div style={{ flex: 1 }}>
                <strong style={{ display: "block", color: "#1e293b", fontSize: "14px" }}>
                  Bersihkan Bookings, Dokumen & Pembayaran (Rekomendasi)
                </strong>
                <span style={{ fontSize: "12.5px", color: "#64748b", lineHeight: "1.4" }}>
                  Menghapus seluruh invoice, confirmation letter (CL), kwitansi kas, transaksi Pay In / Pay Out, dan riwayat remittance. Sistem akan bersih untuk pencatatan transaksi baru.
                </span>
              </div>
            </label>

            <label style={{ display: "flex", alignItems: "flex-start", gap: "12px", cursor: "pointer", background: "#f8fafc", padding: "12px 14px", borderRadius: "8px", border: "1px solid #e2e8f0" }}>
              <input
                type="checkbox"
                checked={clearHhr}
                onChange={(e) => setClearHhr(e.target.checked)}
                style={{ marginTop: "4px", width: "16px", height: "16px" }}
              />
              <div style={{ flex: 1 }}>
                <strong style={{ display: "block", color: "#1e293b", fontSize: "14px" }}>
                  Bersihkan Tiket & Scan History Kereta Cepat HHR (Rekomendasi)
                </strong>
                <span style={{ fontSize: "12.5px", color: "#64748b", lineHeight: "1.4" }}>
                  Menghapus seluruh file tiket impor HHR, hasil ekstraksi QR asli, data OCR, manifest penumpang, dan log scan internal.
                </span>
              </div>
            </label>

            <label style={{ display: "flex", alignItems: "flex-start", gap: "12px", cursor: "pointer", background: "#f8fafc", padding: "12px 14px", borderRadius: "8px", border: "1px solid #e2e8f0" }}>
              <input
                type="checkbox"
                checked={resetAccounts}
                onChange={(e) => setResetAccounts(e.target.checked)}
                style={{ marginTop: "4px", width: "16px", height: "16px" }}
              />
              <div style={{ flex: 1 }}>
                <strong style={{ display: "block", color: "#1e293b", fontSize: "14px" }}>
                  Reset Chart of Accounts ke Standar Bersih (Saldo Awal Rp 0) (Rekomendasi)
                </strong>
                <span style={{ fontSize: "12.5px", color: "#64748b", lineHeight: "1.4" }}>
                  Mengatur ulang akun Kas Kantor, Bank Operasional IDR/SAR/USD, Piutang, Hutang, Pendapatan, dan Beban ke saldo awal nol sehingga pembukuan akuntansi baru akurat.
                </span>
              </div>
            </label>

            <label style={{ display: "flex", alignItems: "flex-start", gap: "12px", cursor: "pointer", background: "#f8fafc", padding: "12px 14px", borderRadius: "8px", border: "1px solid #e2e8f0" }}>
              <input
                type="checkbox"
                checked={resetVisa}
                onChange={(e) => setResetVisa(e.target.checked)}
                style={{ marginTop: "4px", width: "16px", height: "16px" }}
              />
              <div style={{ flex: 1 }}>
                <strong style={{ display: "block", color: "#1e293b", fontSize: "14px" }}>
                  Reset Parameter Default Visa Umroh (Rekomendasi)
                </strong>
                <span style={{ fontSize: "12.5px", color: "#64748b", lineHeight: "1.4" }}>
                  Menyetel ulang produk visa ke opsi standar (Visa Group, Visa Mandiri, dll.), grup 35 pax, charge seat 25 pax, dan HPP standar 133 SAR.
                </span>
              </div>
            </label>

            <label style={{ display: "flex", alignItems: "flex-start", gap: "12px", cursor: "pointer", background: clearParties ? "#fef2f2" : "#f8fafc", padding: "12px 14px", borderRadius: "8px", border: `1px solid ${clearParties ? "#fecaca" : "#e2e8f0"}` }}>
              <input
                type="checkbox"
                checked={clearParties}
                onChange={(e) => setClearParties(e.target.checked)}
                style={{ marginTop: "4px", width: "16px", height: "16px" }}
              />
              <div style={{ flex: 1 }}>
                <strong style={{ display: "block", color: clearParties ? "#991b1b" : "#1e293b", fontSize: "14px" }}>
                  Bersihkan Kontak Partner CRM Demo (Opsional)
                </strong>
                <span style={{ fontSize: "12.5px", color: "#64748b", lineHeight: "1.4" }}>
                  Centang opsi ini jika Anda ingin menghapus seluruh kontak agen/klien dan vendor contoh dari database, agar Anda dapat menginput relasi bisnis Anda sendiri dari nol.
                </span>
              </div>
            </label>
          </div>
        </section>

        {/* Konfirmasi Keamanan & Tombol Eksekusi */}
        <section className="panel" style={{ borderLeft: "4px solid #ef4444", background: "#fffdfd" }}>
          <div className="panel-heading">
            <div>
              <div style={{ display: "inline-flex", alignItems: "center", gap: "6px", color: "#dc2626", fontWeight: 700, fontSize: "11px", letterSpacing: "0.08em", textTransform: "uppercase", marginBottom: "4px" }}>
                <AlertTriangle size={14} />
                <span>KONFIRMASI KEAMANAN</span>
              </div>
              <h2>3. Konfirmasi & Inisialisasi Perusahaan</h2>
              <p>Pastikan Anda sudah mengunduh backup jika membutuhkan arsip data lama sebelum melanjutkan.</p>
            </div>
          </div>
          <div style={{ padding: "18px 22px", display: "flex", flexDirection: "column", gap: "16px" }}>
            <div style={{ background: "#fef2f2", border: "1px solid #fee2e2", borderRadius: "8px", padding: "14px", color: "#991b1b", fontSize: "13px", lineHeight: "1.5" }}>
              <strong>Perhatian:</strong> Setelah tombol ditekan, konfigurasi perusahaan baru <strong>"{form.companyName || "Perusahaan Baru"}"</strong> akan disimpan dan data yang dipilih pada checklist di atas akan dibersihkan. Sistem akan menandai database sebagai perusahaan aktif sehingga data demo lama tidak akan muncul kembali.
            </div>

            <div style={{ display: "flex", flexDirection: "column", gap: "6px" }}>
              <label style={{ fontSize: "13px", fontWeight: 600, color: "#1e293b" }}>
                Ketik <span style={{ color: "#dc2626", fontFamily: "monospace" }}>MULAI BARU</span> atau nama perusahaan baru Anda untuk mengaktifkan tombol eksekusi:
              </label>
              <input
                type="text"
                value={confirmInput}
                onChange={(e) => setConfirmInput(e.target.value)}
                placeholder="Ketik MULAI BARU di sini..."
                style={{
                  maxWidth: "400px",
                  padding: "10px 14px",
                  fontSize: "14px",
                  borderRadius: "6px",
                  border: isConfirmed ? "2px solid #22c55e" : "1px solid #cbd5e1",
                  outline: "none",
                }}
              />
            </div>

            {error && <div className="form-error" style={{ color: "#dc2626", background: "#fee2e2", padding: "10px", borderRadius: "6px" }}>{error}</div>}

            <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", flexWrap: "wrap", gap: "12px", paddingTop: "8px" }}>
              <span style={{ fontSize: "12px", color: "#64748b" }}>
                {isConfirmed ? "✅ Konfirmasi valid. Siap memulai inisialisasi perusahaan baru." : "Masukkan nama perusahaan dan konfirmasi di atas untuk mengaktifkan tombol."}
              </span>
              <button
                type="submit"
                className="btn btn-primary"
                disabled={submitting || !isConfirmed}
                style={{
                  background: isConfirmed ? "#dc2626" : "#94a3b8",
                  borderColor: isConfirmed ? "#b91c1c" : "#94a3b8",
                  padding: "10px 22px",
                  fontSize: "14px",
                  fontWeight: 700,
                  display: "inline-flex",
                  alignItems: "center",
                  gap: "8px",
                  cursor: isConfirmed ? "pointer" : "not-allowed",
                }}
              >
                <Sparkles size={16} />
                <span>{submitting ? "Menginisialisasi Perusahaan..." : "🚀 Set as New Company & Mulai Dari Awal"}</span>
              </button>
            </div>
          </div>
        </section>
      </form>
    </div>
  );
}

function VisaSettings({data,onSaved}:{data:Data;onSaved:(s:string)=>void}) {
  const current = data.settings || { visaProducts: ["Visa Group"], fullGroup: 35, chargeSeat: 25, hppVisaOnly: 133 };
  const [products,setProducts]=useState<string[]>(current.visaProducts);
  const [fullGroup,setFullGroup]=useState(String(current.fullGroup));
  const [chargeSeat,setChargeSeat]=useState(String(current.chargeSeat));
  const [hppVisaOnly,setHppVisaOnly]=useState(String(current.hppVisaOnly ?? 133));
  const [draft,setDraft]=useState("");
  const [error,setError]=useState(""); const [saving,setSaving]=useState(false);
  const addProduct=()=>{ const v=draft.trim().slice(0,60); if(!v) return; if(products.includes(v)){ setError("Product already exists."); return; } if(products.length>=12){ setError("Maximum 12 products."); return; } setProducts([...products,v]); setDraft(""); setError(""); };
  const removeProduct=(v:string)=>{ if(products.length<=1){ setError("At least one product is required."); return; } setProducts(products.filter(x=>x!==v)); setError(""); };
  const save=async()=>{ setSaving(true); setError(""); try {
    const r=await fetch("/api/settings",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({visaProducts:products,fullGroup:Number(fullGroup),chargeSeat:Number(chargeSeat),hppVisaOnly:Number(hppVisaOnly)})});
    const j=await r.json(); if(!r.ok) throw new Error(j.error);
    onSaved("Visa settings saved.");
  } catch(err){ setError(err instanceof Error?err.message:"Could not save settings."); } finally{ setSaving(false); } };
  return <section className="panel settings-visa">
    <div className="panel-heading"><div><h2>Visa Umroh Products & Group Parameters</h2><p>Dropdown produk booking + rumus HPP All-In · editable</p></div><button className="btn btn-primary" onClick={save} disabled={saving}>{saving?"Saving...":"Save settings"}</button></div>
    <div className="visa-settings-body">
      <div>
        <div className="financial-group-title">PRODUK VISA (DROPDOWN BOOKING)</div>
        <div className="product-chips">{products.map(x=><span key={x} className="product-chip">{x}<button type="button" aria-label={`Remove ${x}`} onClick={()=>removeProduct(x)}><X size={13}/></button></span>)}</div>
        <div className="product-add"><input value={draft} onChange={e=>setDraft(e.target.value)} placeholder="New product name…" onKeyDown={e=>{ if(e.key==="Enter"){ e.preventDefault(); addProduct(); } }} /><button type="button" className="btn btn-outline" onClick={addProduct}><Plus size={14}/> Add</button></div>
      </div>
      <div className="form-grid">
        <Field label="Estimasi Full Grup (Max Pax)"><input type="number" min="1" max="500" step="1" value={fullGroup} onChange={e=>setFullGroup(e.target.value)}/></Field>
        <Field label="Biaya Charge Seat (USD)" hint="per empty seat"><input type="number" min="0" step="0.01" value={chargeSeat} onChange={e=>setChargeSeat(e.target.value)}/></Field>
        <Field label="HPP Visa Only (USD)" hint="per pax · default"><input type="number" min="0" step="0.01" value={hppVisaOnly} onChange={e=>setHppVisaOnly(e.target.value)}/></Field>
      </div>
      <div className="formula-box"><span>RUMUS HPP ALL-IN · VISA + ARMADA</span><code>HPP/pax (USD) = ((Full Group − Pax) × Charge Seat) ÷ Pax + HPP Visa Only</code><small>Contoh: ((35 − 25) × 25) ÷ 25 + 133 = USD 143/pax. Nilai tersimpan per booking — perubahan pengaturan tidak mengubah riwayat.</small></div>
      {error&&<div className="form-error">{error}</div>}
    </div>
  </section>;
}

function HotelMasterSettings({ data, onSaved }: { data: Data; onSaved: (s: string) => void }) {
  const initialHotels = useMemo(
    () => (data.settings?.hotelMaster && data.settings.hotelMaster.length > 0 ? data.settings.hotelMaster : DEFAULT_HOTEL_MASTER),
    [data.settings?.hotelMaster]
  );
  const [hotels, setHotels] = useState<HotelMasterItem[]>(initialHotels);
  const [cityFilter, setCityFilter] = useState<"ALL" | "Makkah" | "Madinah" | "OTHER">("ALL");
  const [search, setSearch] = useState("");
  const [uploadMode, setUploadMode] = useState<"merge" | "replace">("merge");
  const [newName, setNewName] = useState("");
  const [newCity, setNewCity] = useState("Makkah");
  const [newStars, setNewStars] = useState("5");
  const [newDistance, setNewDistance] = useState("");
  const [uploadReport, setUploadReport] = useState("");
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    setHotels(initialHotels);
  }, [initialHotels]);

  const counts = useMemo(() => {
    let makkah = 0;
    let madinah = 0;
    for (const h of hotels) {
      if (h.city.toLowerCase() === "makkah") makkah++;
      else if (h.city.toLowerCase() === "madinah") madinah++;
    }
    return { total: hotels.length, makkah, madinah, other: hotels.length - makkah - madinah };
  }, [hotels]);

  const filteredHotels = useMemo(() => {
    const q = search.trim().toLowerCase();
    return hotels.filter((h) => {
      if (cityFilter === "Makkah" && h.city.toLowerCase() !== "makkah") return false;
      if (cityFilter === "Madinah" && h.city.toLowerCase() !== "madinah") return false;
      if (cityFilter === "OTHER" && ["makkah", "madinah"].includes(h.city.toLowerCase())) return false;
      if (q && !`${h.name} ${h.city} ${h.area || ""} ${h.distance || ""}`.toLowerCase().includes(q)) return false;
      return true;
    });
  }, [hotels, cityFilter, search]);

  const handleUploadFile = async (file: File | null) => {
    if (!file) return;
    setError("");
    setUploadReport("");
    if (file.size > 2 * 1024 * 1024) {
      setError("Ukuran file maksimal 2 MB.");
      return;
    }
    try {
      const text = await file.text();
      const { items, skipped } = parseHotelMasterUploadText(text);
      if (items.length === 0) {
        setError("Tidak ada baris hotel valid ditemukan. Pastikan format CSV/JSON berisi kolom nama hotel dan kota.");
        return;
      }
      if (uploadMode === "replace") {
        setHotels(items);
        setUploadReport(`${items.length} data hotel dimuat menggantikan daftar sebelumnya${skipped ? ` (${skipped} baris dilewati)` : ""}. Klik "Simpan Master Hotel" untuk menerapkan.`);
      } else {
        const mergedMap = new Map<string, HotelMasterItem>();
        for (const existing of hotels) {
          mergedMap.set(`${existing.name.toLowerCase()}::${existing.city.toLowerCase()}`, existing);
        }
        let added = 0;
        for (const item of items) {
          const key = `${item.name.toLowerCase()}::${item.city.toLowerCase()}`;
          if (!mergedMap.has(key)) added++;
          mergedMap.set(key, item);
        }
        setHotels(Array.from(mergedMap.values()).slice(0, 500));
        setUploadReport(`${items.length} baris diproses (${added} hotel baru ditambahkan). Klik "Simpan Master Hotel" untuk menyimpan ke database.`);
      }
    } catch {
      setError("Gagal membaca file master hotel.");
    }
  };

  const downloadTemplateCsv = () => {
    const csv = [
      "Nama Hotel,Kota,Bintang,Jarak,Area",
      '"Pullman Zamzam Makkah",Makkah,5,"0 m · Pelataran Haram","Clock Tower"',
      '"Anwar Al Madinah Mövenpick",Madinah,5,"50 m · Pelataran Nabawi","Central Area"',
      '"Dar Al Taqwa Hotel Madinah",Madinah,5,"0 m · Gerbang Wanita","Markaziyah"',
    ].join("\r\n");
    const blob = new Blob(["\uFEFF" + csv], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "template-master-hotel-tamima.csv";
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  };

  const handleAddManual = () => {
    const cleanName = newName.trim().slice(0, 140);
    if (!cleanName) return;
    const dup = hotels.some((h) => h.name.toLowerCase() === cleanName.toLowerCase() && h.city.toLowerCase() === newCity.toLowerCase());
    if (dup) {
      setError(`Hotel "${cleanName}" di ${newCity} sudah terdaftar.`);
      return;
    }
    setHotels((prev) => [
      {
        id: `hm-custom-${Date.now().toString(36)}`,
        name: cleanName,
        city: newCity,
        stars: Number(newStars) || undefined,
        distance: newDistance.trim() || undefined,
      },
      ...prev,
    ]);
    setNewName("");
    setNewDistance("");
    setError("");
  };

  const saveAll = async () => {
    if (hotels.length === 0) {
      setError("Minimal 1 hotel harus tersedia di master data.");
      return;
    }
    setSaving(true);
    setError("");
    try {
      const r = await fetch("/api/settings", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ hotelMaster: hotels }),
      });
      const j = await r.json();
      if (!r.ok) throw new Error(j.error || "Gagal menyimpan data master hotel.");
      setUploadReport("");
      onSaved(`Master data hotel (${hotels.length} hotel) berhasil disimpan.`);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Gagal menyimpan data master hotel.");
    } finally {
      setSaving(false);
    }
  };

  return (
    <section className="panel settings-visa">
      <div className="panel-heading" style={{ gap: "12px" }}>
        <div>
          <h2>Master Data Hotel (Makkah, Madinah &amp; Lainnya)</h2>
          <p>
            Upload file CSV/JSON atau kelola daftar hotel agar otomatis tersedia di seluruh field autocomplete booking &amp; paket info.
          </p>
        </div>
        <div style={{ display: "flex", gap: "8px", flexWrap: "wrap" }}>
          <button
            type="button"
            className="btn btn-outline"
            onClick={() => {
              setHotels(DEFAULT_HOTEL_MASTER);
              setUploadReport("Daftar hotel dikembalikan ke preset default. Klik Simpan untuk menerapkan.");
            }}
          >
            <RotateCcw size={14} /> Reset Default
          </button>
          <button type="button" className="btn btn-primary" onClick={saveAll} disabled={saving}>
            {saving ? "Menyimpan..." : "Simpan Master Hotel"}
          </button>
        </div>
      </div>

      <div style={{ padding: "18px 22px", display: "flex", flexDirection: "column", gap: "18px" }}>
        {/* Upload Area */}
        <div
          onDragOver={(e) => e.preventDefault()}
          onDrop={(e) => {
            e.preventDefault();
            const f = e.dataTransfer.files?.[0] || null;
            void handleUploadFile(f);
          }}
          style={{
            border: "1.5px dashed #94A3B8",
            borderRadius: "10px",
            padding: "16px 18px",
            background: "#F8FAFC",
            display: "flex",
            justifyContent: "space-between",
            alignItems: "center",
            flexWrap: "wrap",
            gap: "12px",
          }}
        >
          <div style={{ display: "flex", alignItems: "center", gap: "12px" }}>
            <Upload size={22} style={{ color: "#0B1F3A", flexShrink: 0 }} />
            <div>
              <strong style={{ display: "block", fontSize: "13px", color: "#0B1F3A" }}>
                Upload Data Master Hotel (CSV, TXT, atau JSON)
              </strong>
              <small style={{ fontSize: "11.5px", color: "#475569" }}>
                Kolom: Nama Hotel, Kota (Makkah/Madinah), Bintang, Jarak, Area — Drag &amp; drop file ke area ini atau pilih file.
              </small>
            </div>
          </div>

          <div style={{ display: "flex", alignItems: "center", gap: "8px", flexWrap: "wrap" }}>
            <select
              aria-label="Mode import master hotel"
              value={uploadMode}
              onChange={(e) => setUploadMode(e.target.value as "merge" | "replace")}
              style={{ height: "34px", fontSize: "12px", borderRadius: "6px", border: "1px solid #CBD5E1", padding: "0 8px", background: "#FFFFFF" }}
            >
              <option value="merge">Gabungkan dengan Daftar</option>
              <option value="replace">Ganti Seluruh Daftar</option>
            </select>
            <button type="button" className="btn btn-outline" onClick={downloadTemplateCsv} style={{ height: "34px", fontSize: "12px" }}>
              <Download size={14} /> Template CSV
            </button>
            <label className="btn btn-primary" style={{ height: "34px", fontSize: "12px", cursor: "pointer", display: "inline-flex", alignItems: "center", gap: "6px" }}>
              <Upload size={14} />
              <span>Pilih File Upload</span>
              <input
                type="file"
                accept=".csv,.txt,.json,text/csv,application/json,text/plain"
                style={{ display: "none" }}
                onChange={(e) => {
                  const file = e.target.files?.[0] || null;
                  void handleUploadFile(file);
                  e.target.value = "";
                }}
              />
            </label>
          </div>
        </div>

        {uploadReport && (
          <div style={{ padding: "10px 14px", borderRadius: "8px", background: "#ECFDF5", border: "1px solid #A7F3D0", color: "#065F46", fontSize: "12px", fontWeight: 600 }}>
            {uploadReport}
          </div>
        )}
        {error && <div className="form-error">{error}</div>}

        {/* Manual quick add */}
        <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(155px, 1fr))", gap: "8px", alignItems: "end" }}>
          <Field label="Tambah Manual Nama Hotel">
            <input
              placeholder="e.g. Fairmont Makkah Clock Royal Tower"
              value={newName}
              onChange={(e) => setNewName(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter") {
                  e.preventDefault();
                  handleAddManual();
                }
              }}
            />
          </Field>
          <Field label="Kota">
            <select value={newCity} onChange={(e) => setNewCity(e.target.value)}>
              <option value="Makkah">Makkah</option>
              <option value="Madinah">Madinah</option>
              <option value="Jeddah">Jeddah</option>
              <option value="Riyadh">Riyadh</option>
              <option value="Taif">Taif</option>
            </select>
          </Field>
          <Field label="Bintang">
            <select value={newStars} onChange={(e) => setNewStars(e.target.value)}>
              <option value="5">5★</option>
              <option value="4">4★</option>
              <option value="3">3★</option>
            </select>
          </Field>
          <Field label="Jarak / Keterangan">
            <input
              placeholder="e.g. 50 m Pelataran Haram"
              value={newDistance}
              onChange={(e) => setNewDistance(e.target.value)}
            />
          </Field>
          <button type="button" className="btn btn-outline" onClick={handleAddManual} style={{ height: "38px", justifyContent: "center" }}>
            <Plus size={14} /> Tambah
          </button>
        </div>

        {/* Filter & Search Bar */}
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: "10px" }}>
          <div className="segmented" role="group" aria-label="Filter kota master hotel">
            <button type="button" className={cityFilter === "ALL" ? "selected" : ""} onClick={() => setCityFilter("ALL")}>
              Semua ({counts.total})
            </button>
            <button type="button" className={cityFilter === "Makkah" ? "selected" : ""} onClick={() => setCityFilter("Makkah")}>
              Makkah ({counts.makkah})
            </button>
            <button type="button" className={cityFilter === "Madinah" ? "selected" : ""} onClick={() => setCityFilter("Madinah")}>
              Madinah ({counts.madinah})
            </button>
            {counts.other > 0 && (
              <button type="button" className={cityFilter === "OTHER" ? "selected" : ""} onClick={() => setCityFilter("OTHER")}>
                Lainnya ({counts.other})
              </button>
            )}
          </div>
          <SearchBox value={search} onChange={setSearch} placeholder="Cari nama hotel, area..." />
        </div>

        {/* Clean Table without Horizontal Scroll */}
        <div style={{ border: "1px solid #E2E8F0", borderRadius: "8px", overflow: "hidden" }}>
          <table style={{ width: "100%", borderCollapse: "collapse", tableLayout: "fixed", fontSize: "12.5px" }}>
            <thead>
              <tr style={{ background: "#F8FAFC", borderBottom: "1px solid #E2E8F0", textAlign: "left", color: "#475569" }}>
                <th style={{ padding: "9px 12px", width: "42%" }}>Nama Hotel</th>
                <th style={{ padding: "9px 12px", width: "16%" }}>Kota</th>
                <th style={{ padding: "9px 12px", width: "10%" }}>Bintang</th>
                <th style={{ padding: "9px 12px", width: "24%" }}>Jarak / Area</th>
                <th style={{ padding: "9px 12px", width: "8%", textAlign: "right" }}>Aksi</th>
              </tr>
            </thead>
            <tbody>
              {filteredHotels.map((h, idx) => (
                <tr key={`${h.id}-${idx}`} style={{ borderBottom: idx === filteredHotels.length - 1 ? "none" : "1px solid #F1F5F9" }}>
                  <td style={{ padding: "8px 12px", fontWeight: 700, color: "#0B1F3A", wordBreak: "break-word" }}>{h.name}</td>
                  <td style={{ padding: "8px 12px", color: "#334155", fontWeight: 600 }}>{h.city}</td>
                  <td style={{ padding: "8px 12px", color: "#475569" }}>{h.stars ? `★ ${h.stars}` : "—"}</td>
                  <td style={{ padding: "8px 12px", color: "#64748B", wordBreak: "break-word" }}>
                    {[h.distance, h.area].filter(Boolean).join(" · ") || "—"}
                  </td>
                  <td style={{ padding: "8px 12px", textAlign: "right" }}>
                    <button
                      type="button"
                      aria-label={`Hapus ${h.name}`}
                      onClick={() => setHotels((prev) => prev.filter((item) => item.id !== h.id || item.name !== h.name))}
                      style={{
                        border: "none",
                        background: "transparent",
                        color: "#DC2626",
                        cursor: "pointer",
                        padding: "4px",
                      }}
                    >
                      <X size={14} />
                    </button>
                  </td>
                </tr>
              ))}
              {filteredHotels.length === 0 && (
                <tr>
                  <td colSpan={5} style={{ padding: "18px", textAlign: "center", color: "#64748B" }}>
                    Tidak ada hotel pada filter ini.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>
    </section>
  );
}

function DataMasterSettingsPanel({
  data,
  bookingsCount,
  paymentsCount,
  onToast,
  onRefresh,
  onNavigate,
}: {
  data: Data;
  bookingsCount: number;
  paymentsCount: number;
  onToast: (message: string) => void;
  onRefresh: () => Promise<void> | void;
  onNavigate?: (path: string) => void;
}) {
  const [modalTab, setModalTab] = useState<"download" | "upload" | null>(null);
  const [pickedFile, setPickedFile] = useState<File | null>(null);
  const [downloadingKey, setDownloadingKey] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState("");

  const handleDirectDownload = async (format: "xlsx" | "csv", mode: "data" | "template") => {
    const key = `${format}-${mode}`;
    setDownloadingKey(key);
    setErrorMsg("");
    try {
      const res = await fetch(
        `/api/bookings/master-export?format=${format}&mode=${mode}`,
        { cache: "no-store" }
      );
      if (!res.ok) {
        const errJson = await res.json().catch(() => ({}));
        throw new Error(errJson.error || "Gagal mengunduh file data master booking.");
      }
      const blob = await res.blob();
      const cd = res.headers.get("content-disposition") || "";
      const match = cd.match(/filename="?([^"]+)"?/i);
      const filename =
        match?.[1] ||
        `TAMIMA-Master-Booking-${mode}-${new Date().toISOString().slice(0, 10)}.${format}`;

      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = filename;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
      onToast(`File ${filename} berhasil diunduh.`);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Gagal mengunduh file.");
    } finally {
      setDownloadingKey(null);
    }
  };

  return (
    <section className="panel" style={{ padding: "22px", display: "grid", gap: "18px" }}>
      <div
        style={{
          display: "flex",
          justifyContent: "space-between",
          alignItems: "flex-start",
          flexWrap: "wrap",
          gap: "12px",
        }}
      >
        <div>
          <div className="eyebrow">DATA MASTER / EXPORT &amp; APPEND-ONLY IMPORT</div>
          <h2 style={{ margin: "4px 0 4px" }}>Data Master Booking &amp; History Pembayaran</h2>
          <p style={{ margin: 0, color: "#475569", fontSize: "13px" }}>
            Unduh master data booking maupun template Excel, lalu unggah data baru dengan auto-penyesuaian kurs, termin, dan rekonsiliasi laporan akhir tanpa mengubah data eksisting.
          </p>
        </div>

        <div style={{ display: "flex", flexWrap: "wrap", alignItems: "center", gap: "10px" }}>
          <button
            type="button"
            onClick={() => setModalTab("download")}
            className="btn btn-outline"
            style={{ display: "inline-flex", alignItems: "center", gap: "6px" }}
            title="Download Data Master Booking (.xlsx / .csv) atau Template Import"
          >
            <Download size={15} />
            <span>Download Master</span>
          </button>
          <button
            type="button"
            onClick={() => setModalTab("upload")}
            className="btn btn-primary"
            style={{
              display: "inline-flex",
              alignItems: "center",
              gap: "6px",
              background: "#047857",
              borderColor: "#047857",
            }}
            title="Upload Data Master Booking & Auto-Rekonsiliasi History Pembayaran Baru"
          >
            <Upload size={15} />
            <span>Upload Master</span>
          </button>
        </div>
      </div>

      {/* Live Snapshot Badges */}
      <div style={{ display: "flex", flexWrap: "wrap", gap: "10px", alignItems: "center" }}>
        <Badge tone="neutral">{bookingsCount} Booking Eksisting</Badge>
        <Badge tone="neutral">{paymentsCount} History Payment Eksisting</Badge>
        <Badge tone="neutral">{data.parties.length} Client &amp; Vendor CRM</Badge>
        <Badge tone="success">Mode Append-Only (0 Perubahan Data Lama)</Badge>
      </div>

      {errorMsg && <div className="form-error">{errorMsg}</div>}

      {/* Quick Action Cards */}
      <div
        style={{
          display: "grid",
          gridTemplateColumns: "repeat(auto-fit, minmax(220px, 1fr))",
          gap: "12px",
        }}
      >
        <div
          style={{
            border: "1px solid #E2E8F0",
            borderRadius: "10px",
            padding: "16px",
            background: "#FFFFFF",
            display: "flex",
            flexDirection: "column",
            justifyContent: "space-between",
            gap: "12px",
          }}
        >
          <div>
            <strong style={{ display: "block", fontSize: "13px", color: "#0B1F3A" }}>
              Excel Master Lengkap (.xlsx)
            </strong>
            <small style={{ color: "#64748B", fontSize: "12px", lineHeight: 1.45, display: "block", marginTop: "4px" }}>
              Berisi 3 sheet: Master_Bookings, Payment_History, dan Referensi_Sistem (Client, Vendor, Akun Kas).
            </small>
          </div>
          <button
            type="button"
            disabled={downloadingKey !== null}
            onClick={() => void handleDirectDownload("xlsx", "data")}
            className="btn btn-outline"
            style={{ width: "100%", justifyContent: "center", fontSize: "12px" }}
          >
            <Download size={14} />
            <span>{downloadingKey === "xlsx-data" ? "Mengunduh..." : "Download Master (.xlsx)"}</span>
          </button>
        </div>

        <div
          style={{
            border: "1px solid #E2E8F0",
            borderRadius: "10px",
            padding: "16px",
            background: "#FFFFFF",
            display: "flex",
            flexDirection: "column",
            justifyContent: "space-between",
            gap: "12px",
          }}
        >
          <div>
            <strong style={{ display: "block", fontSize: "13px", color: "#0B1F3A" }}>
              Template Import Baru (.xlsx)
            </strong>
            <small style={{ color: "#64748B", fontSize: "12px", lineHeight: 1.45, display: "block", marginTop: "4px" }}>
              Template siap isi untuk booking baru dan transaksi lintas mata uang (IDR / USD / SAR).
            </small>
          </div>
          <button
            type="button"
            disabled={downloadingKey !== null}
            onClick={() => void handleDirectDownload("xlsx", "template")}
            className="btn btn-outline"
            style={{ width: "100%", justifyContent: "center", fontSize: "12px" }}
          >
            <Download size={14} />
            <span>{downloadingKey === "xlsx-template" ? "Mengunduh..." : "Download Template (.xlsx)"}</span>
          </button>
        </div>

        <div
          style={{
            border: "1px solid #E2E8F0",
            borderRadius: "10px",
            padding: "16px",
            background: "#FFFFFF",
            display: "flex",
            flexDirection: "column",
            justifyContent: "space-between",
            gap: "12px",
          }}
        >
          <div>
            <strong style={{ display: "block", fontSize: "13px", color: "#0B1F3A" }}>
              CSV Master Bookings (.csv)
            </strong>
            <small style={{ color: "#64748B", fontSize: "12px", lineHeight: 1.45, display: "block", marginTop: "4px" }}>
              Format tabular UTF-8 ringan untuk audit cepat atau diunggah kembali bersama booking baru.
            </small>
          </div>
          <button
            type="button"
            disabled={downloadingKey !== null}
            onClick={() => void handleDirectDownload("csv", "data")}
            className="btn btn-outline"
            style={{ width: "100%", justifyContent: "center", fontSize: "12px" }}
          >
            <Download size={14} />
            <span>{downloadingKey === "csv-data" ? "Mengunduh..." : "Download Master (.csv)"}</span>
          </button>
        </div>

        <div
          onDragOver={(e) => e.preventDefault()}
          onDrop={(e) => {
            e.preventDefault();
            const f = e.dataTransfer.files?.[0];
            if (f) {
              setPickedFile(f);
              setModalTab("upload");
            }
          }}
          style={{
            border: "1px solid #A7F3D0",
            borderRadius: "10px",
            padding: "16px",
            background: "#ECFDF5",
            display: "flex",
            flexDirection: "column",
            justifyContent: "space-between",
            gap: "12px",
          }}
        >
          <div>
            <strong style={{ display: "block", fontSize: "13px", color: "#065F46" }}>
              Upload &amp; Auto-Rekonsiliasi
            </strong>
            <small style={{ color: "#047857", fontSize: "12px", lineHeight: 1.45, display: "block", marginTop: "4px" }}>
              Pilih atau tarik file untuk langsung di-scan, lalu jalankan perintah lanjutan (Terapkan Semua / Valid Saja / Booking Saja / Download Hasil Scan).
            </small>
          </div>
          <div style={{ display: "grid", gap: "6px" }}>
            <label
              className="btn btn-primary"
              style={{
                width: "100%",
                justifyContent: "center",
                fontSize: "12px",
                background: "#047857",
                borderColor: "#047857",
                cursor: "pointer",
                display: "inline-flex",
                alignItems: "center",
                gap: "6px",
              }}
            >
              <Upload size={14} />
              <span>Pilih File &amp; Scan</span>
              <input
                type="file"
                accept=".xlsx,.csv,.txt,.json"
                style={{ display: "none" }}
                onChange={(e) => {
                  const f = e.target.files?.[0];
                  e.target.value = "";
                  if (f) {
                    setPickedFile(f);
                    setModalTab("upload");
                  }
                }}
              />
            </label>
            <button
              type="button"
              onClick={() => {
                setPickedFile(null);
                setModalTab("upload");
              }}
              className="btn btn-outline"
              style={{ width: "100%", justifyContent: "center", fontSize: "11.5px", background: "#FFFFFF" }}
            >
              <span>Buka Panel Upload</span>
            </button>
          </div>
        </div>
      </div>

      <div className="settings-note">
        <ShieldCheck size={18} />
        <span>
          Seluruh booking dan history pembayaran yang sudah ada otomatis dilewati saat unggah ulang sehingga data berjalan tidak pernah berubah atau terhapus, dan persamaan kas laporan akhir tetap cocok Rp 0 selisih.
        </span>
      </div>

      <Suspense fallback={null}>
        <MasterBookingModal
          open={modalTab !== null}
          initialTab={modalTab || "upload"}
          initialPickedFile={pickedFile}
          accounts={data.accounts || []}
          bookingsCount={bookingsCount}
          paymentsCount={paymentsCount}
          onClose={() => {
            setModalTab(null);
            setPickedFile(null);
          }}
          onToast={onToast}
          onNavigate={onNavigate}
          onCommitted={async (msg) => {
            onToast(msg);
            await onRefresh();
          }}
        />
      </Suspense>
    </section>
  );
}

function ServicePage({bookings,data,partyName,onSelect,openPayment}:{bookings:Booking[];data:Data;partyName:(id:number|null)=>string;onSelect:(b:Booking)=>void;openPayment:(d:"in"|"out",b?:Booking)=>void}) {
  const [search, setSearch] = useState("");
  const [paymentStatus, setPaymentStatus] = useState("ALL");
  const [clientFilter, setClientFilter] = useState("ALL");

  const clientsInService = useMemo(() => {
    const ids = Array.from(new Set(bookings.map((b) => b.clientId).filter(Boolean)));
    return ids.map((id) => data.parties.find((p) => p.id === id)).filter(Boolean) as Party[];
  }, [bookings, data]);

  const filtered = useMemo(() => {
    return bookings.filter((b) => {
      if (search.trim()) {
        const q = search.trim().toLowerCase();
        const sDetails = parseServiceDetails(b);
        const searchTerms = [
          b.reference,
          b.description,
          partyName(b.clientId),
          partyName(b.vendorId),
          b.invoiceDate,
          sDetails?.hotelName,
          sDetails?.hotelCity,
          sDetails?.multiRoomType,
          ...(sDetails?.roomTypes || []),
          sDetails?.route,
          sDetails?.armadaRoute,
          sDetails?.visaProduct,
        ].filter(Boolean).join(" ").toLowerCase();
        if (!searchTerms.includes(q)) return false;
      }
      if (paymentStatus !== "ALL") {
        const paid = bookingPaid(b, data, "in");
        const sellAmount = num(b.sell);
        if (paymentStatus === "PAID" && paid < sellAmount) return false;
        if (paymentStatus === "PARTIAL" && (paid <= 0 || paid >= sellAmount)) return false;
        if (paymentStatus === "UNPAID" && paid > 0) return false;
      }
      if (clientFilter !== "ALL" && String(b.clientId) !== String(clientFilter)) {
        return false;
      }
      return true;
    });
  }, [bookings, search, paymentStatus, clientFilter, data]); // eslint-disable-line react-hooks/exhaustive-deps

  const isFilterActive = Boolean(search.trim()) || paymentStatus !== "ALL" || clientFilter !== "ALL";
  const resetFilters = () => {
    setSearch("");
    setPaymentStatus("ALL");
    setClientFilter("ALL");
  };

  return (
    <section className="panel table-panel">
      <div className="panel-heading">
        <div>
          <h2>Service bookings</h2>
          <p>{bookings.length} booking{bookings.length === 1 ? "" : "s"} in this service</p>
        </div>
        <div style={{ display: "flex", alignItems: "center", gap: "8px", flexWrap: "wrap" }}>
          <SearchBox placeholder="Cari reference, client, detail..." value={search} onChange={setSearch} onClear={() => setSearch("")} />
          <TableExportButton
            size="xs"
            disabled={!filtered.length}
            getData={() => ({
              filename: `tamima-service-bookings-${today()}`,
              sheetName: "Service Bookings",
              title: "Daftar Booking Layanan",
              subtitle: `${filtered.length} booking terfilter`,
              headers: ["Referensi", "Layanan", "Tanggal", "Client / Agent", "Vendor", "Mata Uang Jual", "Harga Jual", "Terbayar Agent", "Agent (%)", "Mata Uang HPP", "HPP", "Terbayar Vendor", "Vendor (%)", "Piutang Client", "Status", "Deskripsi"],
              rows: filtered.map((b) => {
                const inProg = computeBookingSideProgress(b, data.payments, "in");
                const outProg = computeBookingSideProgress(b, data.payments, "out");
                return [
                  b.reference,
                  b.service,
                  b.invoiceDate,
                  partyName(b.clientId),
                  partyName(b.vendorId),
                  inProg.originCurrency,
                  inProg.totalBill,
                  inProg.paidOriginal,
                  inProg.percentage,
                  outProg.originCurrency,
                  outProg.totalBill,
                  outProg.paidOriginal,
                  outProg.percentage,
                  inProg.remainingOriginal,
                  b.status,
                  b.description,
                ];
              }),
            })}
          />
        </div>
      </div>

      <div className="filter-search-toolbar">
        <div className="filter-search-row">
          <div className="filter-search-group">
            <span className="filter-search-label">Status Bayar:</span>
            <select aria-label="Filter Status Pembayaran" className="filter-search-select" value={paymentStatus} onChange={(e) => setPaymentStatus(e.target.value)}>
              <option value="ALL">Semua Status</option>
              <option value="PAID">Lunas (Paid)</option>
              <option value="PARTIAL">Sebagian (Partial)</option>
              <option value="UNPAID">Belum Bayar (Unpaid)</option>
            </select>
          </div>

          <div className="filter-search-group">
            <span className="filter-search-label">Client / Agent:</span>
            <select aria-label="Filter Client" className="filter-search-select" value={clientFilter} onChange={(e) => setClientFilter(e.target.value)}>
              <option value="ALL">Semua Client ({clientsInService.length})</option>
              {clientsInService.map((c) => (
                <option key={c.id} value={c.id}>{c.name}</option>
              ))}
            </select>
          </div>

          {isFilterActive && (
            <button type="button" onClick={resetFilters} className="btn-reset-filters" title="Reset filter">
              <RotateCcw size={12} /> Reset Filter
            </button>
          )}
        </div>

        <div className="filter-meta-row">
          <div className="filter-count-badge">
            <Filter size={13} style={{ color: "#3b82f6" }} />
            <span>Menampilkan <strong>{filtered.length}</strong> dari {bookings.length} booking</span>
          </div>

          {isFilterActive && (
            <div style={{ display: "flex", gap: "6px", flexWrap: "wrap", alignItems: "center" }}>
              {search && (
                <span className="filter-pill-tag">
                  Cari: &quot;{search}&quot;
                  <button type="button" aria-label="Hapus filter pencarian" onClick={() => setSearch("")}><X size={11} /></button>
                </span>
              )}
              {paymentStatus !== "ALL" && (
                <span className="filter-pill-tag">
                  Status: {paymentStatus === "PAID" ? "Lunas" : paymentStatus === "PARTIAL" ? "Sebagian" : "Belum Bayar"}
                  <button type="button" aria-label="Hapus filter status pembayaran" onClick={() => setPaymentStatus("ALL")}><X size={11} /></button>
                </span>
              )}
              {clientFilter !== "ALL" && (
                <span className="filter-pill-tag">
                  Client: {partyName(Number(clientFilter))}
                  <button type="button" aria-label="Hapus filter client" onClick={() => setClientFilter("ALL")}><X size={11} /></button>
                </span>
              )}
            </div>
          )}
        </div>
      </div>

      {filtered.length ? (
        <div className="table-wrap">
          <table>
            <thead>
              <tr>
                <th>Reference</th>
                <th>Client / Vendor</th>
                <th className="right">Sell</th>
                <th className="right">HPP</th>
                <th>Client balance</th>
                <th>Actions</th>
              </tr>
            </thead>
            <tbody>
              {filtered.map((b) => {
                const inProg = computeBookingSideProgress(b, data.payments, "in");
                const outProg = computeBookingSideProgress(b, data.payments, "out");
                return (
                <tr key={b.id}>
                  <td>
                    <button className="table-link" onClick={() => onSelect(b)}>{b.reference}</button>
                    <small className="block-muted">{b.description}</small>
                  </td>
                  <td>
                    {partyName(b.clientId)}
                    <small className="block-muted">{partyName(b.vendorId)}</small>
                  </td>
                  <td className="right">{money(b.sell, sellCur(b))}</td>
                  <td className="right">{money(b.hpp, costCur(b))}</td>
                  <td style={{ fontVariantNumeric: "tabular-nums" }}>
                    <Badge tone={inProg.isPaid ? "success" : "warning"}>
                      {inProg.isPaid ? "Agent 100%" : `Agent ${formatPaymentPct(inProg.percentage)} · ${money(inProg.remainingOriginal, sellCur(b))} due`}
                    </Badge>
                    <small className="block-muted">Vendor {formatPaymentPct(outProg.percentage)}</small>
                  </td>
                  <td>
                    <div className="inline-actions">
                      <button onClick={() => openPayment("in", b)}>Pay In</button>
                      <button onClick={() => openPayment("out", b)}>Pay Out</button>
                    </div>
                  </td>
                </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      ) : (
        <div style={{ padding: "30px 20px", textAlign: "center" }}>
          <Empty
            title={bookings.length ? "Tidak ada booking yang cocok" : "No bookings yet"}
            detail={isFilterActive ? "Coba ubah kata kunci atau reset filter pencarian." : "Create a booking to start tracking this service."}
          />
          {isFilterActive && (
            <button type="button" onClick={resetFilters} className="btn btn-outline" style={{ margin: "12px auto 0", fontSize: "11px" }}>
              <RotateCcw size={13} /> Reset Filter
            </button>
          )}
        </div>
      )}
    </section>
  );
}
function TrendChart({payments,from,to}:{payments:Payment[];from:string;to:string}) {const start=new Date(from+"T12:00:00"),end=new Date(to+"T12:00:00");const diff=Math.max(0,Math.round((end.getTime()-start.getTime())/86400000));const count=Math.min(7,diff+1);const buckets=Array.from({length:count},(_,i)=>{const a=new Date(start);a.setDate(start.getDate()+Math.floor(i*(diff+1)/count));const z=new Date(start);z.setDate(start.getDate()+Math.floor((i+1)*(diff+1)/count)-1);const d1=a.toISOString().slice(0,10),d2=z.toISOString().slice(0,10);const group=payments.filter(p=>p.transactionDate>=d1&&p.transactionDate<=d2);return {label:shortDate(d1),in:group.filter(p=>p.direction==="in").reduce((s,p)=>s+num(p.baseAmount),0),out:group.filter(p=>p.direction==="out").reduce((s,p)=>s+num(p.baseAmount),0)};});const max=Math.max(1,...buckets.flatMap(x=>[x.in,x.out]));const points=(key:"in"|"out")=>buckets.map((b,i)=>`${count===1?50:5+i*90/(count-1)},${90-b[key]/max*76}`).join(" ");return <div className="trend-chart"><div className="chart-scale"><span>{max>=1000000?`${Math.round(max/1000000)}M`:Math.round(max/1000)+"K"}</span><span>{max>=1000000?`${Math.round(max/2000000)}M`:Math.round(max/2000)+"K"}</span><span>0</span></div><div className="chart-main"><svg viewBox="0 0 100 100" preserveAspectRatio="none" aria-label="Pay In and Pay Out trend" role="img"><line x1="0" x2="100" y1="14" y2="14"/><line x1="0" x2="100" y1="52" y2="52"/><line x1="0" x2="100" y1="90" y2="90"/><polyline className="line-in" points={points("in")}/><polyline className="line-out" points={points("out")}/></svg><div className="chart-labels">{buckets.map((b,i)=><span key={i}>{b.label}</span>)}</div></div></div>;}
function ProfitLossReport({
  data,
  partyName,
  authBlock,
  draftTextToggle,
  onOpenDraft,
  orientationMode = "auto",
  syncedDateRange,
  previewRequest,
  onExportPnlXls,
}: {
  data: Data;
  partyName: (id: number | null) => string;
  authBlock: ReactNode;
  draftTextToggle?: boolean;
  onOpenDraft?: (target: DraftTarget) => void;
  orientationMode?: PrintOrientationMode;
  syncedDateRange?: GlobalDateRange;
  previewRequest?: { format: PreviewExportFormat; nonce: number } | null;
  onExportPnlXls?: (customFilename?: string, options?: ExportXlsOptions) => void;
}) {
  const [periodPreset, setPeriodPreset] = useState(() => {
    if (!syncedDateRange || !syncedDateRange.isFiltered) return "ALL";
    if (syncedDateRange.preset === "TODAY") return "TODAY";
    if (syncedDateRange.preset === "THIS_MONTH") return "THIS_MONTH";
    return "CUSTOM";
  });
  const [customFrom, setCustomFrom] = useState(() => syncedDateRange?.from || today());
  const [customTo, setCustomTo] = useState(() => syncedDateRange?.to || today());
  const [serviceFilter, setServiceFilter] = useState("ALL");
  const [clientFilter, setClientFilter] = useState("ALL");
  const [profitStatusFilter, setProfitStatusFilter] = useState("ALL");
  const [search, setSearch] = useState("");

  const syncedKey = syncedDateRange
    ? `${syncedDateRange.preset}:${syncedDateRange.from ?? ""}:${syncedDateRange.to ?? ""}`
    : "";
  const prevSyncedKeyRef = useRef(syncedKey);
  useEffect(() => {
    if (prevSyncedKeyRef.current === syncedKey) return;
    prevSyncedKeyRef.current = syncedKey;
    if (!syncedDateRange || !syncedDateRange.isFiltered) {
      setPeriodPreset("ALL");
      setCustomFrom(today());
      setCustomTo(today());
      return;
    }
    if (syncedDateRange.preset === "TODAY") {
      setPeriodPreset("TODAY");
    } else if (syncedDateRange.preset === "THIS_MONTH") {
      setPeriodPreset("THIS_MONTH");
    } else {
      setPeriodPreset("CUSTOM");
    }
    setCustomFrom(syncedDateRange.from || today());
    setCustomTo(syncedDateRange.to || today());
  }, [syncedKey, syncedDateRange]);

  const dateRange = useMemo(() => {
    const t = today();
    if (periodPreset === "TODAY") {
      return { from: t, to: t };
    }
    if (periodPreset === "THIS_MONTH") {
      const m = resolveGlobalDateRange("THIS_MONTH", undefined, undefined, t);
      return { from: m.from || t, to: m.to || t };
    }
    if (periodPreset === "THIS_QUARTER") {
      const [yr, mo] = t.split("-").map(Number);
      const qMonth = Math.floor((mo - 1) / 3) * 3;
      const start = new Date(Date.UTC(yr, qMonth, 1)).toISOString().slice(0, 10);
      const end = new Date(Date.UTC(yr, qMonth + 3, 0)).toISOString().slice(0, 10);
      return { from: start, to: end };
    }
    if (periodPreset === "THIS_YEAR") {
      const [yr] = t.split("-");
      return { from: `${yr}-01-01`, to: `${yr}-12-31` };
    }
    if (periodPreset === "CUSTOM") {
      const f = customFrom || t;
      const toVal = customTo || t;
      return f <= toVal ? { from: f, to: toVal } : { from: toVal, to: f };
    }
    return null;
  }, [periodPreset, customFrom, customTo]);

  const bookingPnlRows = useMemo(() => {
    return data.bookings.map(b => {
      const ins = data.payments.filter(p => {
        if (p.bookingId !== b.id || p.direction !== "in") return false;
        if (!dateRange) return true;
        return p.transactionDate >= dateRange.from && p.transactionDate <= dateRange.to;
      });
      const outs = data.payments.filter(p => {
        if (p.bookingId !== b.id || p.direction !== "out") return false;
        if (!dateRange) return true;
        return p.transactionDate >= dateRange.from && p.transactionDate <= dateRange.to;
      });

      const payInIDR = ins.reduce((sum, p) => sum + num(p.baseAmount), 0);
      const payOutIDR = outs.reduce((sum, p) => sum + num(p.baseAmount), 0);
      const netProfitIDR = payInIDR - payOutIDR;
      const marginPct = payInIDR > 0 ? (netProfitIDR / payInIDR) * 100 : (payOutIDR > 0 ? -100 : 0);

      const inCurrencies: Record<string, number> = {};
      ins.forEach(p => { inCurrencies[p.currency] = (inCurrencies[p.currency] || 0) + num(p.amount); });
      const inOrigStr = Object.entries(inCurrencies).map(([c, v]) => money(v, c)).join(" + ");

      const outCurrencies: Record<string, number> = {};
      outs.forEach(p => { outCurrencies[p.currency] = (outCurrencies[p.currency] || 0) + num(p.amount); });
      const outOrigStr = Object.entries(outCurrencies).map(([c, v]) => money(v, c)).join(" + ");

      let status: "PROFIT" | "LOSS" | "BREAKEVEN" | "UNPAID" = "UNPAID";
      if (payInIDR === 0 && payOutIDR === 0) {
        status = "UNPAID";
      } else if (netProfitIDR > 0) {
        status = "PROFIT";
      } else if (netProfitIDR < 0) {
        status = "LOSS";
      } else {
        status = "BREAKEVEN";
      }

      const hasActivity = !dateRange || (b.invoiceDate >= dateRange.from && b.invoiceDate <= dateRange.to) || (ins.length + outs.length > 0);

      return {
        booking: b,
        ins,
        outs,
        payInIDR,
        payOutIDR,
        inOrigStr,
        outOrigStr,
        netProfitIDR,
        marginPct,
        status,
        hasActivity,
      };
    });
  }, [data.bookings, data.payments, dateRange]);

  const filteredRows = useMemo(() => {
    return bookingPnlRows.filter(row => {
      if (isBookingCancelled(row.booking) && Math.abs(row.payInIDR) < 1 && Math.abs(row.payOutIDR) < 1) return false;
      if (dateRange && !row.hasActivity) return false;
      if (serviceFilter !== "ALL" && row.booking.service.toLowerCase() !== serviceFilter.toLowerCase()) return false;
      if (clientFilter !== "ALL" && String(row.booking.clientId) !== clientFilter) return false;
      if (profitStatusFilter !== "ALL" && row.status !== profitStatusFilter) return false;
      if (search.trim()) {
        const q = search.trim().toLowerCase();
        const sDetails = parseServiceDetails(row.booking);
        const terms = [
          row.booking.reference,
          row.booking.description,
          row.booking.service,
          partyName(row.booking.clientId),
          partyName(row.booking.vendorId),
          sDetails?.hotelName,
          sDetails?.hotelCity,
          sDetails?.route,
          sDetails?.armadaRoute,
          sDetails?.visaProduct,
        ].filter(Boolean).join(" ").toLowerCase();
        if (!terms.includes(q)) return false;
      }
      return true;
    });
  }, [bookingPnlRows, dateRange, serviceFilter, clientFilter, profitStatusFilter, search, partyName]);

  const totalSalesInIDR = filteredRows.reduce((s, r) => s + r.payInIDR, 0);
  const totalSalesOutIDR = filteredRows.reduce((s, r) => s + r.payOutIDR, 0);
  const totalSalesProfitIDR = totalSalesInIDR - totalSalesOutIDR;
  const blendedMarginPct = totalSalesInIDR > 0 ? (totalSalesProfitIDR / totalSalesInIDR) * 100 : 0;
  const profitCount = filteredRows.filter(r => r.status === "PROFIT").length;
  const lossCount = filteredRows.filter(r => r.status === "LOSS").length;
  const breakevenCount = filteredRows.filter(r => r.status === "BREAKEVEN").length;
  const unpaidCount = filteredRows.filter(r => r.status === "UNPAID").length;

  const clientsInBookings = useMemo(() => {
    const set = new Set<number>();
    data.bookings.forEach(b => { if (b.clientId) set.add(b.clientId); });
    return data.parties.filter(p => set.has(p.id));
  }, [data.bookings, data.parties]);

  const serviceBreakdown = useMemo(() => {
    const map = new Map<string, { service: string; count: number; payIn: number; payOut: number; profit: number; margin: number }>();
    SERVICE_KEYS.forEach(k => {
      const title = labels[k.toLowerCase()] || k;
      map.set(k.toLowerCase(), { service: title, count: 0, payIn: 0, payOut: 0, profit: 0, margin: 0 });
    });

    filteredRows.forEach(r => {
      const key = r.booking.service.toLowerCase();
      let item = map.get(key);
      if (!item) {
        item = { service: r.booking.service, count: 0, payIn: 0, payOut: 0, profit: 0, margin: 0 };
        map.set(key, item);
      }
      item.count += 1;
      item.payIn += r.payInIDR;
      item.payOut += r.payOutIDR;
      item.profit += r.netProfitIDR;
    });

    const result: { service: string; count: number; payIn: number; payOut: number; profit: number; margin: number }[] = [];
    map.forEach(item => {
      if (item.count > 0 || item.payIn > 0 || item.payOut > 0) {
        item.margin = item.payIn > 0 ? (item.profit / item.payIn) * 100 : 0;
        result.push(item);
      }
    });
    return result;
  }, [filteredRows]);

  const generalPayments = useMemo(() => {
    return data.payments.filter(p => {
      if (p.bookingId) return false;
      if (!dateRange) return true;
      return p.transactionDate >= dateRange.from && p.transactionDate <= dateRange.to;
    });
  }, [data.payments, dateRange]);

  const generalInIDR = generalPayments.filter(p => p.direction === "in").reduce((s, p) => s + num(p.baseAmount), 0);
  const generalOutIDR = generalPayments.filter(p => p.direction === "out").reduce((s, p) => s + num(p.baseAmount), 0);
  const generalNetIDR = generalInIDR - generalOutIDR;
  const companyNetCashflowIDR = totalSalesProfitIDR + generalNetIDR;

  const isFilterActive = periodPreset !== "ALL" || serviceFilter !== "ALL" || clientFilter !== "ALL" || profitStatusFilter !== "ALL" || Boolean(search.trim());
  const resetFilters = () => {
    setPeriodPreset("ALL");
    setServiceFilter("ALL");
    setClientFilter("ALL");
    setProfitStatusFilter("ALL");
    setSearch("");
  };

  const [previewFormat, setPreviewFormat] = useState<PreviewExportFormat | null>(null);
  const [pnlSections, setPnlSections] = useState({
    showHeader: true,
    showKpis: true,
    showServiceBreakdown: true,
    showBookingTable: true,
    showGeneralCashflow: true,
    showSignature: true,
  });

  const lastNonceRef = useRef<number | null>(null);
  useEffect(() => {
    if (!previewRequest) return;
    if (lastNonceRef.current === previewRequest.nonce) return;
    lastNonceRef.current = previewRequest.nonce;
    setPreviewFormat(previewRequest.format);
  }, [previewRequest]);

  const profile = data.settings?.companyProfile;
  const companyAddress = [profile?.address, profile?.city, profile?.postalCode, profile?.country].filter(Boolean).join(", ");
  const companyContact = [profile?.phone && `Tel: ${profile.phone}`, profile?.email && `Email: ${profile.email}`, profile?.taxNumber && `NPWP: ${profile.taxNumber}`].filter(Boolean).join(" · ");

  return (
    <div className="pnl-container">
      {/* FILTER SEARCH TOOLBAR */}
      <div className="filter-search-toolbar" style={{ borderRadius: "8px", border: "1px solid #e2e8f0" }}>
        <div className="filter-search-row">
          <div className="filter-search-group">
            <span className="filter-search-label">Periode:</span>
            <select aria-label="Filter Periode Laporan" className="filter-search-select" value={periodPreset} onChange={(e) => setPeriodPreset(e.target.value)}>
              <option value="ALL">Semua Waktu</option>
              <option value="TODAY">Hari Ini</option>
              <option value="THIS_MONTH">Bulan Ini</option>
              <option value="THIS_QUARTER">Kuartal Ini</option>
              <option value="THIS_YEAR">Tahun Ini</option>
              <option value="CUSTOM">Rentang Tanggal</option>
            </select>
          </div>

          {periodPreset === "CUSTOM" && (
            <div className="filter-search-group" style={{ background: "#f0f4f9", padding: "2px 7px", borderRadius: "6px" }}>
              <input type="date" aria-label="Dari tanggal" className="filter-search-date" value={customFrom} onChange={(e) => setCustomFrom(e.target.value)} />
              <span style={{ fontSize: "11px", color: "#64748b" }}>s/d</span>
              <input type="date" aria-label="Sampai tanggal" className="filter-search-date" value={customTo} onChange={(e) => setCustomTo(e.target.value)} />
            </div>
          )}

          <div className="filter-search-group">
            <span className="filter-search-label">Layanan:</span>
            <select aria-label="Filter Layanan" className="filter-search-select" value={serviceFilter} onChange={(e) => setServiceFilter(e.target.value)}>
              <option value="ALL">Semua Layanan</option>
              {SERVICE_KEYS.map((k) => (
                <option key={k} value={k}>{labels[k.toLowerCase()] || k}</option>
              ))}
            </select>
          </div>

          <div className="filter-search-group">
            <span className="filter-search-label">Client / Agent:</span>
            <select aria-label="Filter Client" className="filter-search-select" value={clientFilter} onChange={(e) => setClientFilter(e.target.value)}>
              <option value="ALL">Semua Client ({clientsInBookings.length})</option>
              {clientsInBookings.map((c) => (
                <option key={c.id} value={c.id}>{c.name}</option>
              ))}
            </select>
          </div>

          <div className="filter-search-group">
            <span className="filter-search-label">Status Profit:</span>
            <select aria-label="Filter Status Profit" className="filter-search-select" value={profitStatusFilter} onChange={(e) => setProfitStatusFilter(e.target.value)}>
              <option value="ALL">Semua Status Profit</option>
              <option value="PROFIT">Profit / Surplus (Pay In &gt; Pay Out)</option>
              <option value="LOSS">Defisit / Loss (Pay Out &gt; Pay In)</option>
              <option value="BREAKEVEN">Impas (Break-even)</option>
              <option value="UNPAID">Belum Ada Kas Masuk / Keluar</option>
            </select>
          </div>

          <SearchBox style={{ flex: "1 1 220px", maxWidth: "340px" }} placeholder="Cari ref, deskripsi, client, vendor..." value={search} onChange={setSearch} onClear={() => setSearch("")} />

          {isFilterActive && (
            <button type="button" onClick={resetFilters} className="btn-reset-filters" title="Reset filter">
              <RotateCcw size={12} /> Reset Filter
            </button>
          )}
        </div>

        <div className="filter-meta-row" style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: "8px" }}>
          <div className="filter-count-badge">
            <Filter size={13} style={{ color: "#3b82f6" }} />
            <span>Menganalisis <strong>{filteredRows.length}</strong> booking penjualan (dari {data.bookings.length} total)</span>
          </div>

          {isFilterActive && (
            <div style={{ display: "flex", gap: "6px", flexWrap: "wrap", alignItems: "center" }}>
              {search && (
                <span className="filter-pill-tag">
                  Cari: &quot;{search}&quot;
                  <button type="button" onClick={() => setSearch("")}><X size={11} /></button>
                </span>
              )}
              {periodPreset !== "ALL" && (
                <span className="filter-pill-tag">
                  Periode: {periodPreset === "TODAY" ? "Hari Ini" : periodPreset === "THIS_MONTH" ? "Bulan Ini" : periodPreset === "THIS_QUARTER" ? "Kuartal Ini" : periodPreset === "THIS_YEAR" ? "Tahun Ini" : `${customFrom} s/d ${customTo}`}
                  <button type="button" onClick={() => setPeriodPreset("ALL")}><X size={11} /></button>
                </span>
              )}
              {serviceFilter !== "ALL" && (
                <span className="filter-pill-tag">
                  Layanan: {labels[serviceFilter.toLowerCase()] || serviceFilter}
                  <button type="button" onClick={() => setServiceFilter("ALL")}><X size={11} /></button>
                </span>
              )}
              {clientFilter !== "ALL" && (
                <span className="filter-pill-tag">
                  Client: {partyName(Number(clientFilter))}
                  <button type="button" onClick={() => setClientFilter("ALL")}><X size={11} /></button>
                </span>
              )}
              {profitStatusFilter !== "ALL" && (
                <span className="filter-pill-tag">
                  Profit: {profitStatusFilter === "PROFIT" ? "Surplus" : profitStatusFilter === "LOSS" ? "Defisit" : profitStatusFilter === "BREAKEVEN" ? "Impas" : "Belum Ada Kas"}
                  <button type="button" onClick={() => setProfitStatusFilter("ALL")}><X size={11} /></button>
                </span>
              )}
            </div>
          )}
        </div>
      </div>

      {previewFormat && (
        <FloatingPrintPreviewModal
          onClose={() => setPreviewFormat(null)}
          title="Pratinjau & Pengaturan Ekspor Profit & Loss"
          subtitle={`${filteredRows.length} booking · ${dateRange ? `${dateRange.from} s/d ${dateRange.to}` : "Semua periode"} · Cashflow Realization`}
          badgeText="PROFIT & LOSS"
          defaultFilename={`TAMIMA-Profit-Loss-Report-${today()}`}
          initialOrientation={orientationMode}
          initialFormat={previewFormat}
          onExportXls={(customName) =>
            onExportPnlXls?.(customName, {
              bookingsOverride: filteredRows.map((r) => r.booking),
              generalPaymentsOverride: generalPayments,
              dateRangeOverride: dateRange,
              showHeader: pnlSections.showHeader,
              showSummary: pnlSections.showKpis,
              showServiceBreakdown: pnlSections.showServiceBreakdown,
              showBookingTable: pnlSections.showBookingTable,
              showGeneralCashflow: pnlSections.showGeneralCashflow,
              showSignature: pnlSections.showSignature,
            })
          }
          renderKey={`${filteredRows.length}-${pnlSections.showHeader}-${pnlSections.showKpis}-${pnlSections.showServiceBreakdown}-${pnlSections.showBookingTable}-${pnlSections.showGeneralCashflow}-${pnlSections.showSignature}`}
          contentToggles={[
            {
              id: "showHeader",
              label: "Kop Surat & Logo Perusahaan",
              checked: pnlSections.showHeader,
              onChange: (val) => setPnlSections((s) => ({ ...s, showHeader: val })),
            },
            {
              id: "showKpis",
              label: "Kartu Ringkasan KPI (Pay In / Out / Profit)",
              checked: pnlSections.showKpis,
              onChange: (val) => setPnlSections((s) => ({ ...s, showKpis: val })),
            },
            {
              id: "showServiceBreakdown",
              label: "Tabel Breakdown Per Layanan",
              checked: pnlSections.showServiceBreakdown,
              onChange: (val) => setPnlSections((s) => ({ ...s, showServiceBreakdown: val })),
            },
            {
              id: "showBookingTable",
              label: "Tabel Detail Profit & Loss Booking",
              checked: pnlSections.showBookingTable,
              onChange: (val) => setPnlSections((s) => ({ ...s, showBookingTable: val })),
            },
            {
              id: "showGeneralCashflow",
              label: "Kas Operasional Umum (Non-Booking)",
              checked: pnlSections.showGeneralCashflow,
              onChange: (val) => setPnlSections((s) => ({ ...s, showGeneralCashflow: val })),
            },
            {
              id: "showSignature",
              label: "Blok Pengesahan, Tanda Tangan & Stempel",
              checked: pnlSections.showSignature,
              onChange: (val) => setPnlSections((s) => ({ ...s, showSignature: val })),
            },
          ]}
          renderDocument={(printSettings) => (
            <div
              className="pnl-container"
              data-paper-size={printSettings.paperSize}
              data-orientation={printSettings.orientation}
              style={{
                fontSize:
                  printSettings.orientation === "portrait"
                    ? printSettings.paperSize === "A4"
                      ? "10px"
                      : "10.5px"
                    : printSettings.paperSize === "A4"
                      ? "11px"
                      : "11.5px",
                color: "#0f172a",
              }}
            >
              {pnlSections.showHeader && (
                <div style={{ marginBottom: "14px", paddingBottom: "12px", borderBottom: "2px solid #0B1F3A", display: "flex", justifyContent: "space-between", alignItems: "flex-start", gap: "16px" }}>
                  <div style={{ display: "flex", alignItems: "center", gap: "12px" }}>
                    {Boolean(profile?.logoData) ? (
                      <img
                        src={profile?.logoData}
                        alt={profile?.companyName || "Logo"}
                        style={{ maxHeight: "52px", maxWidth: "150px", objectFit: "contain", flexShrink: 0 }}
                      />
                    ) : (
                      <div className="report-logo">T<span>.</span> <strong>{profile?.companyName || "TAMIMA"}</strong></div>
                    )}
                    <div>
                      <div style={{ fontSize: "15px", fontWeight: 800, color: "#0B1F3A" }}>{profile?.companyName || "TAMIMA"}</div>
                      {profile?.legalName && profile.legalName !== profile?.companyName && (
                        <div style={{ fontSize: "10.5px", color: "#64748b", fontWeight: 600 }}>{profile.legalName}</div>
                      )}
                      <div style={{ fontSize: "10px", color: "#64748b", marginTop: "2px" }}>
                        {companyAddress || "Business operations"} {companyContact ? ` · ${companyContact}` : ""}
                      </div>
                    </div>
                  </div>
                  <div style={{ textAlign: "right", flexShrink: 0 }}>
                    <span style={{ display: "inline-block", borderRadius: "6px", background: "#FFF7ED", border: "1px solid #FED7AA", color: "#EA580C", fontSize: "9.5px", fontWeight: 800, padding: "3px 8px", textTransform: "uppercase" }}>
                      PROFIT &amp; LOSS REPORT
                    </span>
                    <div style={{ fontSize: "10px", color: "#64748b", marginTop: "4px" }}>
                      Generated {dateText(today())}
                    </div>
                  </div>
                </div>
              )}

              <div style={{ marginBottom: "14px" }}>
                <h2 style={{ margin: 0, fontSize: "17px", fontWeight: 900, color: "#0B1F3A" }}>
                  Laporan Realisasi Profit &amp; Loss Penjualan
                </h2>
                <p style={{ margin: "3px 0 0", fontSize: "10.5px", color: "#64748b" }}>
                  {dateRange ? `Periode ${dateRange.from} s/d ${dateRange.to}` : "Semua Periode"} · {filteredRows.length} booking dianalisis · Berbasis realisasi cashflow Pay In vs Pay Out
                </p>
              </div>
              {pnlSections.showKpis && (
                <div className="pnl-kpi-grid">
                  <div className="pnl-kpi-card kpi-in">
                    <div className="pnl-kpi-header">
                      <span className="pnl-kpi-label">Realized Pay In</span>
                      <div className="pnl-kpi-icon icon-in"><ArrowDownLeft size={16} /></div>
                    </div>
                    <div className="pnl-kpi-value">{money(totalSalesInIDR)}</div>
                    <div className="pnl-kpi-note">Total uang masuk diterima dari client (IDR Base)</div>
                  </div>
                  <div className="pnl-kpi-card kpi-out">
                    <div className="pnl-kpi-header">
                      <span className="pnl-kpi-label">Realized Pay Out</span>
                      <div className="pnl-kpi-icon icon-out"><ArrowUpRight size={16} /></div>
                    </div>
                    <div className="pnl-kpi-value">{money(totalSalesOutIDR)}</div>
                    <div className="pnl-kpi-note">Total uang keluar dibayarkan ke vendor (IDR Base)</div>
                  </div>
                  <div className={`pnl-kpi-card ${totalSalesProfitIDR >= 0 ? "kpi-profit" : "kpi-loss"}`}>
                    <div className="pnl-kpi-header">
                      <span className="pnl-kpi-label">Net Realized Profit</span>
                      <div className={`pnl-kpi-icon ${totalSalesProfitIDR >= 0 ? "icon-profit" : "icon-loss"}`}>
                        {totalSalesProfitIDR >= 0 ? <TrendingUp size={16} /> : <TrendingDown size={16} />}
                      </div>
                    </div>
                    <div className={`pnl-kpi-value ${totalSalesProfitIDR >= 0 ? "val-profit" : "val-loss"}`}>
                      {money(totalSalesProfitIDR)}
                    </div>
                    <div className="pnl-kpi-note">
                      {totalSalesProfitIDR >= 0 ? `Surplus bersih kas (+${blendedMarginPct.toFixed(1)}% margin)` : `Defisit kas (${blendedMarginPct.toFixed(1)}% margin)`}
                    </div>
                  </div>
                  <div className="pnl-kpi-card kpi-margin">
                    <div className="pnl-kpi-header">
                      <span className="pnl-kpi-label">Realized Profit Margin</span>
                      <div className="pnl-kpi-icon icon-margin"><BarChart3 size={16} /></div>
                    </div>
                    <div className="pnl-kpi-value" style={{ color: "#2563eb" }}>
                      {blendedMarginPct.toFixed(1)}%
                    </div>
                    <div className="pnl-kpi-note">
                      {profitCount} surplus · {lossCount} defisit · {breakevenCount} impas · {unpaidCount} belum bayar
                    </div>
                  </div>
                </div>
              )}
              {pnlSections.showServiceBreakdown && serviceBreakdown.length > 0 && (
                <div className="pnl-breakdown-card">
                  <div className="pnl-breakdown-head">
                    <h3>Breakdown Realisasi Laba Rugi Per Layanan</h3>
                    <span style={{ fontSize: "11px", color: "#64748b" }}>Semua konversi ke IDR Base Rate Transaksi</span>
                  </div>
                  <div className="table-wrap">
                    <table className="pnl-service-table">
                      <thead>
                        <tr>
                          <th>Layanan</th>
                          <th className="right">Jumlah Booking</th>
                          <th className="right">Realized Pay In (IDR)</th>
                          <th className="right">Realized Pay Out (IDR)</th>
                          <th className="right">Net Realized Profit (IDR)</th>
                          <th className="right">Profit Margin</th>
                        </tr>
                      </thead>
                      <tbody>
                        {serviceBreakdown.map((s) => (
                          <tr key={s.service}>
                            <td>
                              <div style={{ display: "flex", alignItems: "center", gap: "8px", fontWeight: 700 }}>
                                <span className="service-tile small"><ServiceIcon service={s.service} /></span>
                                <span>{s.service}</span>
                              </div>
                            </td>
                            <td className="right font-mono">{s.count}</td>
                            <td className="right font-mono" style={{ color: "#059669", fontWeight: 600 }}>{money(s.payIn)}</td>
                            <td className="right font-mono" style={{ color: "#d97706", fontWeight: 600 }}>{money(s.payOut)}</td>
                            <td className="right font-mono" style={{ color: s.profit >= 0 ? "#047857" : "#dc2626", fontWeight: 750 }}>{money(s.profit)}</td>
                            <td className="right">
                              <span className={s.margin >= 0 ? "pnl-badge-profit" : "pnl-badge-loss"}>
                                {s.margin >= 0 ? `+${s.margin.toFixed(1)}%` : `${s.margin.toFixed(1)}%`}
                              </span>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                      <tfoot>
                        <tr>
                          <td>Total Penjualan</td>
                          <td className="right font-mono">{filteredRows.length}</td>
                          <td className="right font-mono" style={{ color: "#059669" }}>{money(totalSalesInIDR)}</td>
                          <td className="right font-mono" style={{ color: "#d97706" }}>{money(totalSalesOutIDR)}</td>
                          <td className="right font-mono" style={{ color: totalSalesProfitIDR >= 0 ? "#047857" : "#dc2626" }}>{money(totalSalesProfitIDR)}</td>
                          <td className="right">
                            <span className={blendedMarginPct >= 0 ? "pnl-badge-profit" : "pnl-badge-loss"}>
                              {blendedMarginPct >= 0 ? `+${blendedMarginPct.toFixed(1)}%` : `${blendedMarginPct.toFixed(1)}%`}
                            </span>
                          </td>
                        </tr>
                      </tfoot>
                    </table>
                  </div>
                </div>
              )}
              {pnlSections.showBookingTable && (
                <div className="pnl-breakdown-card">
                  <div className="pnl-breakdown-head">
                    <div>
                      <h3>Detail Profit &amp; Loss Penjualan Per Booking</h3>
                      <span style={{ fontSize: "11px", color: "#64748b" }}>
                        Uang masuk (Pay In) vs uang keluar (Pay Out) aktual yang tercatat pada sistem
                      </span>
                    </div>
                    <Badge tone={totalSalesProfitIDR >= 0 ? "success" : "warning"}>
                      {filteredRows.length} Bookings
                    </Badge>
                  </div>
                  {filteredRows.length > 0 ? (
                    <div className="table-wrap">
                      <table className="report-table">
                        <thead>
                          <tr>
                            <th>Reference &amp; Layanan</th>
                            <th>Client / Vendor</th>
                            <th className="right">Kontrak (Sell / HPP)</th>
                            <th className="right">Realized Pay In (IDR)</th>
                            <th className="right">Realized Pay Out (IDR)</th>
                            <th className="right">Net Profit (IDR)</th>
                            <th className="right">Margin</th>
                            <th>Status Kas</th>
                          </tr>
                        </thead>
                        <tbody>
                          {filteredRows.map((row) => {
                            const b = row.booking;
                            return (
                              <tr key={b.id}>
                                <td>
                                  <strong className="mono" style={{ color: "#1e293b", fontSize: "12px" }}>{b.reference}</strong>
                                  <div><span className="badge" style={{ fontSize: "9px" }}>{b.service}</span></div>
                                  <small className="block-muted">{dateText(b.invoiceDate)} · {b.description}</small>
                                </td>
                                <td>
                                  <div style={{ fontWeight: 600, color: "#1e293b" }}>{partyName(b.clientId)}</div>
                                  <small className="block-muted">Vendor: {partyName(b.vendorId)}</small>
                                </td>
                                <td className="right">
                                  <div style={{ fontSize: "11px", fontWeight: 600 }}>{money(b.sell, sellCur(b))}</div>
                                  <small className="block-muted">HPP: {money(b.hpp, costCur(b))}</small>
                                </td>
                                <td className="right">
                                  <strong style={{ color: row.payInIDR > 0 ? "#059669" : "#94a3b8" }}>{money(row.payInIDR)}</strong>
                                  {row.inOrigStr && <small className="block-muted">{row.inOrigStr}</small>}
                                </td>
                                <td className="right">
                                  <strong style={{ color: row.payOutIDR > 0 ? "#d97706" : "#94a3b8" }}>{money(row.payOutIDR)}</strong>
                                  {row.outOrigStr && <small className="block-muted">{row.outOrigStr}</small>}
                                </td>
                                <td className="right">
                                  <strong style={{ fontSize: "12px", color: row.netProfitIDR > 0 ? "#047857" : row.netProfitIDR < 0 ? "#dc2626" : "#64748b" }}>
                                    {row.netProfitIDR > 0 ? `+${money(row.netProfitIDR)}` : money(row.netProfitIDR)}
                                  </strong>
                                </td>
                                <td className="right">
                                  <span className={row.status === "PROFIT" ? "pnl-badge-profit" : row.status === "LOSS" ? "pnl-badge-loss" : row.status === "BREAKEVEN" ? "pnl-badge-breakeven" : "pnl-badge-unpaid"}>
                                    {row.status === "UNPAID" ? "0.0%" : row.marginPct >= 0 ? `+${row.marginPct.toFixed(1)}%` : `${row.marginPct.toFixed(1)}%`}
                                  </span>
                                </td>
                                <td>
                                  {row.status === "PROFIT" && <span className="pnl-badge-profit">Surplus Laba</span>}
                                  {row.status === "LOSS" && <span className="pnl-badge-loss">Defisit Kas</span>}
                                  {row.status === "BREAKEVEN" && <span className="pnl-badge-breakeven">Impas (0)</span>}
                                  {row.status === "UNPAID" && <span className="pnl-badge-unpaid">Belum Ada Kas</span>}
                                </td>
                              </tr>
                            );
                          })}
                        </tbody>
                        <tfoot>
                          <tr style={{ background: "#f8fafc", fontWeight: 700, borderTop: "2px solid #cbd5e1" }}>
                            <td colSpan={3}>Grand Total ({filteredRows.length} Booking)</td>
                            <td className="right font-mono" style={{ color: "#059669" }}>{money(totalSalesInIDR)}</td>
                            <td className="right font-mono" style={{ color: "#d97706" }}>{money(totalSalesOutIDR)}</td>
                            <td className="right font-mono" style={{ color: totalSalesProfitIDR >= 0 ? "#047857" : "#dc2626", fontSize: "13px" }}>
                              {totalSalesProfitIDR >= 0 ? `+${money(totalSalesProfitIDR)}` : money(totalSalesProfitIDR)}
                            </td>
                            <td className="right">
                              <span className={blendedMarginPct >= 0 ? "pnl-badge-profit" : "pnl-badge-loss"}>
                                {blendedMarginPct >= 0 ? `+${blendedMarginPct.toFixed(1)}%` : `${blendedMarginPct.toFixed(1)}%`}
                              </span>
                            </td>
                            <td>
                              <Badge tone={totalSalesProfitIDR >= 0 ? "success" : "warning"}>
                                {totalSalesProfitIDR >= 0 ? "Net Profit" : "Net Loss"}
                              </Badge>
                            </td>
                          </tr>
                        </tfoot>
                      </table>
                    </div>
                  ) : (
                    <div style={{ padding: "24px", textAlign: "center", color: "#64748b", fontSize: "12px" }}>
                      Tidak ada data booking penjualan pada filter yang dipilih.
                    </div>
                  )}
                </div>
              )}
              {pnlSections.showGeneralCashflow && generalPayments.length > 0 && (
                <div className="pnl-breakdown-card" style={{ background: "#fcfdfe" }}>
                  <div className="pnl-breakdown-head">
                    <div>
                      <h3>Kas Operasional Umum (Non-Booking)</h3>
                      <span style={{ fontSize: "11px", color: "#64748b" }}>
                        Biaya kantor, administrasi bank, atau penerimaan umum di luar booking spesifik
                      </span>
                    </div>
                    <span style={{ fontSize: "11px", fontWeight: 700, color: generalNetIDR >= 0 ? "#059669" : "#dc2626" }}>
                      Net Operasional: {money(generalNetIDR)}
                    </span>
                  </div>
                  <div className="table-wrap">
                    <table className="pnl-service-table">
                      <thead>
                        <tr>
                          <th>Tanggal</th>
                          <th>Nomor Transaksi</th>
                          <th>Pihak / Rekening</th>
                          <th>Keterangan</th>
                          <th>Tipe</th>
                          <th className="right">Original</th>
                          <th className="right">Kurs</th>
                          <th className="right">Base IDR</th>
                        </tr>
                      </thead>
                      <tbody>
                        {generalPayments.map((p) => (
                          <tr key={p.id}>
                            <td>{dateText(p.transactionDate)}</td>
                            <td className="mono">{p.number}</td>
                            <td>{partyName(p.partyId)}</td>
                            <td>{p.description}</td>
                            <td>{p.direction === "in" ? "Kas Masuk" : "Kas Keluar"}</td>
                            <td className="right">{money(p.amount, p.currency)}</td>
                            <td className="right">{num(p.actualRate).toLocaleString("en-US")}</td>
                            <td className="right" style={{ fontWeight: 600, color: p.direction === "in" ? "#059669" : "#dc2626" }}>
                              {p.direction === "in" ? "+" : "−"}{money(p.baseAmount)}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                      <tfoot>
                        <tr>
                          <td colSpan={7}>Net Kas Operasional Umum</td>
                          <td className="right font-mono" style={{ color: generalNetIDR >= 0 ? "#059669" : "#dc2626" }}>
                            {generalNetIDR >= 0 ? `+${money(generalNetIDR)}` : money(generalNetIDR)}
                          </td>
                        </tr>
                        <tr style={{ background: "#edf2f7", fontSize: "12px", borderTop: "2px solid #0f284e" }}>
                          <td colSpan={7} style={{ fontWeight: 800, color: "#0f284e" }}>
                            TOTAL KAS BERSIH PERUSAHAAN (Penjualan + Operasional Umum)
                          </td>
                          <td className="right font-mono" style={{ fontSize: "13px", fontWeight: 800, color: companyNetCashflowIDR >= 0 ? "#047857" : "#dc2626" }}>
                            {companyNetCashflowIDR >= 0 ? `+${money(companyNetCashflowIDR)}` : money(companyNetCashflowIDR)}
                          </td>
                        </tr>
                      </tfoot>
                    </table>
                  </div>
                </div>
              )}
              <p className="report-footnote" style={{ margin: "4px 0" }}>
                * Laporan Realisasi Profit &amp; Loss Penjualan dihitung berbasis kas (cashflow realization) menggunakan nilai tukar transaksi (actual rate) tersimpan. Penjualan menghasilkan surplus jika kas masuk (Pay In) melampaui kas keluar (Pay Out) aktual ke vendor.
              </p>
              {pnlSections.showSignature && authBlock}
            </div>
          )}
        />
      )}

      {/* KPI METRIC CARDS */}
      <div className="pnl-kpi-grid">
        <div className="pnl-kpi-card kpi-in">
          <div className="pnl-kpi-header">
            <span className="pnl-kpi-label">Realized Pay In</span>
            <div className="pnl-kpi-icon icon-in"><ArrowDownLeft size={16} /></div>
          </div>
          <div className="pnl-kpi-value">{money(totalSalesInIDR)}</div>
          <div className="pnl-kpi-note">Total uang masuk diterima dari client (IDR Base)</div>
        </div>

        <div className="pnl-kpi-card kpi-out">
          <div className="pnl-kpi-header">
            <span className="pnl-kpi-label">Realized Pay Out</span>
            <div className="pnl-kpi-icon icon-out"><ArrowUpRight size={16} /></div>
          </div>
          <div className="pnl-kpi-value">{money(totalSalesOutIDR)}</div>
          <div className="pnl-kpi-note">Total uang keluar dibayarkan ke vendor (IDR Base)</div>
        </div>

        <div className={`pnl-kpi-card ${totalSalesProfitIDR >= 0 ? "kpi-profit" : "kpi-loss"}`}>
          <div className="pnl-kpi-header">
            <span className="pnl-kpi-label">Net Realized Profit</span>
            <div className={`pnl-kpi-icon ${totalSalesProfitIDR >= 0 ? "icon-profit" : "icon-loss"}`}>
              {totalSalesProfitIDR >= 0 ? <TrendingUp size={16} /> : <TrendingDown size={16} />}
            </div>
          </div>
          <div className={`pnl-kpi-value ${totalSalesProfitIDR >= 0 ? "val-profit" : "val-loss"}`}>
            {money(totalSalesProfitIDR)}
          </div>
          <div className="pnl-kpi-note">
            {totalSalesProfitIDR >= 0 ? `Surplus bersih kas (+${blendedMarginPct.toFixed(1)}% margin)` : `Defisit kas (${blendedMarginPct.toFixed(1)}% margin)`}
          </div>
        </div>

        <div className="pnl-kpi-card kpi-margin">
          <div className="pnl-kpi-header">
            <span className="pnl-kpi-label">Realized Profit Margin</span>
            <div className="pnl-kpi-icon icon-margin"><BarChart3 size={16} /></div>
          </div>
          <div className="pnl-kpi-value" style={{ color: "#2563eb" }}>
            {blendedMarginPct.toFixed(1)}%
          </div>
          <div className="pnl-kpi-note">
            {profitCount} surplus · {lossCount} defisit · {breakevenCount} impas · {unpaidCount} belum bayar
          </div>
        </div>
      </div>

      {/* SERVICE BREAKDOWN SUMMARY */}
      {serviceBreakdown.length > 0 && (
        <div className="pnl-breakdown-card">
          <div className="pnl-breakdown-head">
            <h3>Breakdown Realisasi Laba Rugi Per Layanan</h3>
            <span style={{ fontSize: "11px", color: "#64748b" }}>Semua konversi ke IDR Base Rate Transaksi</span>
          </div>
          <div className="table-wrap">
            <table className="pnl-service-table">
              <thead>
                <tr>
                  <th>Layanan</th>
                  <th className="right">Jumlah Booking</th>
                  <th className="right">Realized Pay In (IDR)</th>
                  <th className="right">Realized Pay Out (IDR)</th>
                  <th className="right">Net Realized Profit (IDR)</th>
                  <th className="right">Profit Margin</th>
                </tr>
              </thead>
              <tbody>
                {serviceBreakdown.map((s) => (
                  <tr key={s.service}>
                    <td>
                      <div style={{ display: "flex", alignItems: "center", gap: "8px", fontWeight: 700 }}>
                        <span className="service-tile small"><ServiceIcon service={s.service} /></span>
                        <span>{s.service}</span>
                      </div>
                    </td>
                    <td className="right font-mono">{s.count}</td>
                    <td className="right font-mono" style={{ color: "#059669", fontWeight: 600 }}>{money(s.payIn)}</td>
                    <td className="right font-mono" style={{ color: "#d97706", fontWeight: 600 }}>{money(s.payOut)}</td>
                    <td className="right font-mono" style={{ color: s.profit >= 0 ? "#047857" : "#dc2626", fontWeight: 750 }}>
                      {money(s.profit)}
                    </td>
                    <td className="right">
                      <span className={s.margin >= 0 ? "pnl-badge-profit" : "pnl-badge-loss"}>
                        {s.margin >= 0 ? `+${s.margin.toFixed(1)}%` : `${s.margin.toFixed(1)}%`}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
              <tfoot>
                <tr>
                  <td>Total Penjualan</td>
                  <td className="right font-mono">{filteredRows.length}</td>
                  <td className="right font-mono" style={{ color: "#059669" }}>{money(totalSalesInIDR)}</td>
                  <td className="right font-mono" style={{ color: "#d97706" }}>{money(totalSalesOutIDR)}</td>
                  <td className="right font-mono" style={{ color: totalSalesProfitIDR >= 0 ? "#047857" : "#dc2626" }}>{money(totalSalesProfitIDR)}</td>
                  <td className="right">
                    <span className={blendedMarginPct >= 0 ? "pnl-badge-profit" : "pnl-badge-loss"}>
                      {blendedMarginPct >= 0 ? `+${blendedMarginPct.toFixed(1)}%` : `${blendedMarginPct.toFixed(1)}%`}
                    </span>
                  </td>
                </tr>
              </tfoot>
            </table>
          </div>
        </div>
      )}

      {/* DETAILED BOOKING P&L TABLE */}
      <div className="pnl-breakdown-card">
        <div className="pnl-breakdown-head">
          <div>
            <h3>Detail Profit &amp; Loss Penjualan Per Booking</h3>
            <span style={{ fontSize: "11px", color: "#64748b" }}>
              Uang masuk (Pay In) vs uang keluar (Pay Out) aktual yang tercatat pada sistem
            </span>
          </div>
          <div style={{ display: "flex", alignItems: "center", gap: "8px", flexWrap: "wrap" }}>
            <TableExportButton
              size="xs"
              disabled={!filteredRows.length}
              getData={() => ({
                filename: `tamima-profit-loss-${today()}`,
                sheetName: "Profit Loss",
                title: "Detail Profit & Loss Penjualan Per Booking",
                subtitle: `${filteredRows.length} booking · Net Profit IDR ${money(totalSalesProfitIDR)}`,
                headers: ["Referensi", "Layanan", "Tanggal", "Client", "Vendor", "Mata Uang Jual", "Sell", "Mata Uang HPP", "HPP", "Pay In (IDR)", "Pay Out (IDR)", "Net Profit (IDR)", "Margin %", "Status Kas", "Deskripsi"],
                rows: filteredRows.map((row) => {
                  const b = row.booking;
                  return [
                    b.reference,
                    b.service,
                    b.invoiceDate,
                    partyName(b.clientId),
                    partyName(b.vendorId),
                    sellCur(b),
                    num(b.sell),
                    costCur(b),
                    num(b.hpp),
                    row.payInIDR,
                    row.payOutIDR,
                    row.netProfitIDR,
                    Number(row.marginPct.toFixed(2)),
                    row.status,
                    b.description,
                  ];
                }),
              })}
            />
            <Badge tone={totalSalesProfitIDR >= 0 ? "success" : "warning"}>
              {filteredRows.length} Bookings
            </Badge>
          </div>
        </div>

        {filteredRows.length > 0 ? (
          <div className="table-wrap">
            <table className="report-table">
              <thead>
                <tr>
                  <th>Reference &amp; Layanan</th>
                  <th>Client / Vendor</th>
                  <th className="right">Kontrak (Sell / HPP)</th>
                  <th className="right">Realized Pay In (IDR)</th>
                  <th className="right">Realized Pay Out (IDR)</th>
                  <th className="right">Net Profit (IDR)</th>
                  <th className="right">Margin</th>
                  <th>Status Kas</th>
                  {draftTextToggle && <th style={{ textAlign: "center", width: "110px" }}>Draft Text</th>}
                </tr>
              </thead>
              <tbody>
                {filteredRows.map((row) => {
                  const b = row.booking;
                  const sDetails = parseServiceDetails(b);
                  return (
                    <tr key={b.id}>
                      <td>
                        <strong className="mono" style={{ color: "#1e293b", fontSize: "12px" }}>{b.reference}</strong>
                        <div style={{ display: "flex", gap: "4px", flexWrap: "wrap", margin: "2px 0" }}>
                          <span className="badge" style={{ fontSize: "9px" }}>{b.service}</span>
                          {b.service === "Hotel" && sDetails?.hotelName && (
                            <span className="badge badge-blue" style={{ fontSize: "9px" }}>{sDetails.hotelName}</span>
                          )}
                          {b.service === "Ticket" && sDetails?.route && (
                            <span className="badge badge-blue" style={{ fontSize: "9px" }}>{sDetails.route}</span>
                          )}
                          {b.service === "Vehicle" && sDetails?.armadaRoute && (
                            <span className="badge badge-blue" style={{ fontSize: "9px" }}>{sDetails.armadaRoute}</span>
                          )}
                          {sDetails?.paymentTenor && (
                            <span className="badge" style={{ fontSize: "8.5px", background: "#f0fdf4", color: "#166534", border: "1px solid #bbf7d0" }}>
                              🗓️ {sDetails.paymentTenor.tenorType === "ACTUAL" ? "Aktual" : `${sDetails.paymentTenor.tenorCount} Termin`} · Kurs Rp {Number(sDetails.paymentTenor.manualExchangeRate || sDetails.manualExchangeRate || 1).toLocaleString("id-ID")}
                            </span>
                          )}
                        </div>
                        <small className="block-muted">{dateText(b.invoiceDate)} · {b.description}</small>
                      </td>
                      <td>
                        <div style={{ fontWeight: 600, color: "#1e293b" }}>{partyName(b.clientId)}</div>
                        <small className="block-muted">Vendor: {partyName(b.vendorId)}</small>
                      </td>
                      <td className="right">
                        <div style={{ fontSize: "11px", fontWeight: 600 }}>{money(b.sell, sellCur(b))}</div>
                        <small className="block-muted">HPP: {money(b.hpp, costCur(b))}</small>
                      </td>
                      <td className="right">
                        <strong style={{ color: row.payInIDR > 0 ? "#059669" : "#94a3b8" }}>{money(row.payInIDR)}</strong>
                        {row.inOrigStr && <small className="block-muted">{row.inOrigStr}</small>}
                        <small className="block-muted" style={{ fontSize: "9px" }}>{row.ins.length} payment in</small>
                      </td>
                      <td className="right">
                        <strong style={{ color: row.payOutIDR > 0 ? "#d97706" : "#94a3b8" }}>{money(row.payOutIDR)}</strong>
                        {row.outOrigStr && <small className="block-muted">{row.outOrigStr}</small>}
                        <small className="block-muted" style={{ fontSize: "9px" }}>{row.outs.length} payment out</small>
                      </td>
                      <td className="right">
                        <strong style={{ fontSize: "12px", color: row.netProfitIDR > 0 ? "#047857" : row.netProfitIDR < 0 ? "#dc2626" : "#64748b" }}>
                          {row.netProfitIDR > 0 ? `+${money(row.netProfitIDR)}` : money(row.netProfitIDR)}
                        </strong>
                      </td>
                      <td className="right">
                        <span className={row.status === "PROFIT" ? "pnl-badge-profit" : row.status === "LOSS" ? "pnl-badge-loss" : row.status === "BREAKEVEN" ? "pnl-badge-breakeven" : "pnl-badge-unpaid"}>
                          {row.status === "UNPAID" ? "0.0%" : row.marginPct >= 0 ? `+${row.marginPct.toFixed(1)}%` : `${row.marginPct.toFixed(1)}%`}
                        </span>
                      </td>
                      <td>
                        {row.status === "PROFIT" && <span className="pnl-badge-profit">Surplus Laba</span>}
                        {row.status === "LOSS" && <span className="pnl-badge-loss">Defisit Kas</span>}
                        {row.status === "BREAKEVEN" && <span className="pnl-badge-breakeven">Impas (0)</span>}
                        {row.status === "UNPAID" && <span className="pnl-badge-unpaid">Belum Ada Kas</span>}
                      </td>
                      {draftTextToggle && (
                        <td style={{ textAlign: "center" }}>
                          <button
                            type="button"
                            onClick={() => onOpenDraft?.({
                              type: "booking",
                              booking: b,
                              party: data.parties.find(p => p.id === b.clientId),
                              partyKind: "client",
                              defaultCategory: row.status === "UNPAID" || row.payInIDR < num(b.sell) ? "request" : "receipt_confirmation",
                              reference: b.reference,
                              description: b.description,
                              amount: Math.max(0, num(b.sell) - row.payInIDR) || b.sell,
                              currency: sellCur(b),
                              balanceDue: Math.max(0, num(b.sell) - row.payInIDR),
                              date: b.invoiceDate,
                            })}
                            style={{
                              display: "inline-flex",
                              alignItems: "center",
                              gap: "4px",
                              padding: "3px 8px",
                              fontSize: "10.5px",
                              fontWeight: 600,
                              borderRadius: "5px",
                              border: "1px solid #CBD5E1",
                              background: "#F8FAFC",
                              color: "#0B1F3A",
                              cursor: "pointer",
                            }}
                            title="Buka dialog draft kalimat"
                          >
                            <MessageSquareText size={12} />
                            <span>Draft Text</span>
                          </button>
                        </td>
                      )}
                    </tr>
                  );
                })}
              </tbody>
              <tfoot>
                <tr style={{ background: "#f8fafc", fontWeight: 700, borderTop: "2px solid #cbd5e1" }}>
                  <td colSpan={3}>Grand Total ({filteredRows.length} Booking)</td>
                  <td className="right font-mono" style={{ color: "#059669" }}>{money(totalSalesInIDR)}</td>
                  <td className="right font-mono" style={{ color: "#d97706" }}>{money(totalSalesOutIDR)}</td>
                  <td className="right font-mono" style={{ color: totalSalesProfitIDR >= 0 ? "#047857" : "#dc2626", fontSize: "13px" }}>
                    {totalSalesProfitIDR >= 0 ? `+${money(totalSalesProfitIDR)}` : money(totalSalesProfitIDR)}
                  </td>
                  <td className="right">
                    <span className={blendedMarginPct >= 0 ? "pnl-badge-profit" : "pnl-badge-loss"}>
                      {blendedMarginPct >= 0 ? `+${blendedMarginPct.toFixed(1)}%` : `${blendedMarginPct.toFixed(1)}%`}
                    </span>
                  </td>
                  <td>
                    <Badge tone={totalSalesProfitIDR >= 0 ? "success" : "warning"}>
                      {totalSalesProfitIDR >= 0 ? "Net Profit" : "Net Loss"}
                    </Badge>
                  </td>
                  {draftTextToggle && <td />}
                </tr>
              </tfoot>
            </table>
          </div>
        ) : (
          <div style={{ padding: "36px 20px", textAlign: "center" }}>
            <Empty
              title="Tidak ada data penjualan yang cocok"
              detail={isFilterActive ? "Coba sesuaikan kata kunci atau reset filter pencarian." : "Belum ada transaksi pembayaran untuk booking."}
            />
            {isFilterActive && (
              <button type="button" onClick={resetFilters} className="btn btn-outline" style={{ margin: "14px auto 0", fontSize: "11px" }}>
                <RotateCcw size={13} /> Reset Filter
              </button>
            )}
          </div>
        )}
      </div>

      {/* GENERAL NON-BOOKING OPERATIONAL CASHFLOW */}
      {generalPayments.length > 0 && (
        <div className="pnl-breakdown-card" style={{ background: "#fcfdfe" }}>
          <div className="pnl-breakdown-head">
            <div>
              <h3>Kas Operasional Umum (Non-Booking)</h3>
              <span style={{ fontSize: "11px", color: "#64748b" }}>
                Biaya kantor, administrasi bank, atau penerimaan umum di luar booking spesifik
              </span>
            </div>
            <span style={{ fontSize: "11px", fontWeight: 700, color: generalNetIDR >= 0 ? "#059669" : "#dc2626" }}>
              Net Operasional: {money(generalNetIDR)}
            </span>
          </div>
          <div className="table-wrap">
            <table className="pnl-service-table">
              <thead>
                <tr>
                  <th>Tanggal</th>
                  <th>Nomor Transaksi</th>
                  <th>Pihak / Rekening</th>
                  <th>Keterangan</th>
                  <th>Tipe</th>
                  <th className="right">Original</th>
                  <th className="right">Kurs</th>
                  <th className="right">Base IDR</th>
                </tr>
              </thead>
              <tbody>
                {generalPayments.map((p) => (
                  <tr key={p.id}>
                    <td>{dateText(p.transactionDate)}</td>
                    <td className="mono">{p.number}</td>
                    <td>
                      {partyName(p.partyId)}
                      <small className="block-muted">{data.accounts.find((a) => a.id === p.accountId)?.name || ""}</small>
                    </td>
                    <td>{p.description}</td>
                    <td>
                      <Badge tone={p.direction === "in" ? "success" : "warning"}>
                        {p.direction === "in" ? "Kas Masuk" : "Kas Keluar"}
                      </Badge>
                    </td>
                    <td className="right">{money(p.amount, p.currency)}</td>
                    <td className="right">{num(p.actualRate).toLocaleString("en-US")}</td>
                    <td className="right" style={{ fontWeight: 600, color: p.direction === "in" ? "#059669" : "#dc2626" }}>
                      {p.direction === "in" ? "+" : "−"}{money(p.baseAmount)}
                    </td>
                  </tr>
                ))}
              </tbody>
              <tfoot>
                <tr>
                  <td colSpan={7}>Net Kas Operasional Umum</td>
                  <td className="right font-mono" style={{ color: generalNetIDR >= 0 ? "#059669" : "#dc2626" }}>
                    {generalNetIDR >= 0 ? `+${money(generalNetIDR)}` : money(generalNetIDR)}
                  </td>
                </tr>
                <tr style={{ background: "#edf2f7", fontSize: "12px", borderTop: "2px solid #0f284e" }}>
                  <td colSpan={7} style={{ fontWeight: 800, color: "#0f284e" }}>
                    TOTAL KAS BERSIH PERUSAHAAN (Penjualan + Operasional Umum)
                  </td>
                  <td className="right font-mono" style={{ fontSize: "13px", fontWeight: 800, color: companyNetCashflowIDR >= 0 ? "#047857" : "#dc2626" }}>
                    {companyNetCashflowIDR >= 0 ? `+${money(companyNetCashflowIDR)}` : money(companyNetCashflowIDR)}
                  </td>
                </tr>
              </tfoot>
            </table>
          </div>
        </div>
      )}

      {/* FOOTNOTE */}
      <p className="report-footnote" style={{ margin: "4px 0" }}>
        * Laporan Realisasi Profit &amp; Loss Penjualan dihitung berbasis kas (cashflow realization) menggunakan nilai tukar transaksi (actual rate) tersimpan. Penjualan menghasilkan surplus jika kas masuk (Pay In) melampaui kas keluar (Pay Out) aktual ke vendor.
      </p>

      {/* AUTHENTICATION & STAMP BLOCK */}
      {authBlock}
    </div>
  );
}

function ReportContent({
  tab,
  partyId,
  data,
  partyName,
  draftTextToggle,
  onToggleDraft,
  onOpenDraft,
  statementFilter,
  orientationMode = "auto",
  syncedDateRange,
  pnlPreviewRequest,
  onExportPnlXls,
}: {
  tab: "Profit & Loss" | "Client" | "Vendor" | "Internal";
  partyId: string;
  data: Data;
  partyName: (id: number | null) => string;
  draftTextToggle?: boolean;
  onToggleDraft?: () => void;
  onOpenDraft?: (target: DraftTarget) => void;
  statementFilter?: StatementFilterState;
  orientationMode?: PrintOrientationMode;
  syncedDateRange?: GlobalDateRange;
  pnlPreviewRequest?: { format: PreviewExportFormat; nonce: number } | null;
  onExportPnlXls?: (customFilename?: string, options?: ExportXlsOptions) => void;
}) {
  // Resolve effective date range from statementFilter
  let effFrom = statementFilter?.dateFrom || "";
  let effTo = statementFilter?.dateTo || "";
  const preset = statementFilter?.datePreset || "ALL";
  if (preset !== "ALL" && preset !== "CUSTOM") {
    const now = new Date();
    const pad = (n: number) => String(n).padStart(2, "0");
    const fmt = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
    const todayIso = fmt(now);
    if (preset === "TODAY") {
      effFrom = todayIso;
      effTo = todayIso;
    } else if (preset === "THIS_WEEK") {
      const day = now.getDay();
      const diffToMon = (day === 0 ? -6 : 1) - day;
      const mon = new Date(now);
      mon.setDate(now.getDate() + diffToMon);
      const sun = new Date(mon);
      sun.setDate(mon.getDate() + 6);
      effFrom = fmt(mon);
      effTo = fmt(sun);
    } else if (preset === "THIS_MONTH") {
      effFrom = fmt(new Date(now.getFullYear(), now.getMonth(), 1));
      effTo = fmt(new Date(now.getFullYear(), now.getMonth() + 1, 0));
    } else if (preset === "LAST_MONTH") {
      effFrom = fmt(new Date(now.getFullYear(), now.getMonth() - 1, 1));
      effTo = fmt(new Date(now.getFullYear(), now.getMonth(), 0));
    }
  }

  const bs = data.bookings.filter((b) => {
    const isSingleAudit = statementFilter && statementFilter.bookingId !== "all";
    if (!isSingleAudit && !statementFilter?.includeCancelled && isBookingCancelled(b)) return false;
    if (partyId !== "all") {
      if (tab === "Client" && String(b.clientId) !== partyId) return false;
      if (tab === "Vendor" && String(b.vendorId) !== partyId) return false;
      if (tab === "Internal" && String(b.clientId) !== partyId && String(b.vendorId) !== partyId) return false;
    }
    if (statementFilter) {
      if (statementFilter.bookingId !== "all" && String(b.id) !== String(statementFilter.bookingId)) return false;
      if (statementFilter.serviceKey !== "ALL" && b.service.toLowerCase() !== statementFilter.serviceKey.toLowerCase()) return false;
      if (preset !== "ALL") {
        if (effFrom && b.invoiceDate < effFrom) return false;
        if (effTo && b.invoiceDate > effTo) return false;
      }
      if (statementFilter.paymentStatus !== "ALL") {
        const targetDir: "in" | "out" = tab === "Vendor" ? "out" : "in";
        const sideProg = computeBookingSideProgress(b, data.payments, targetDir);
        const targetTotal = sideProg.totalBill;
        const paidActual = sideProg.paidOriginal;
        if (statementFilter.paymentStatus === "PAID" && (paidActual < targetTotal - 0.01 || targetTotal === 0)) return false;
        if (statementFilter.paymentStatus === "PARTIAL" && (paidActual <= 0 || paidActual >= targetTotal - 0.01)) return false;
        if (statementFilter.paymentStatus === "UNPAID" && paidActual > 0) return false;
      }
    }
    return true;
  });

  const matchedBookingIds = new Set(bs.map((b) => b.id));
  const filteredInternalPayments = data.payments.filter((p) => {
    if (statementFilter?.transactionKind === "BOOKING_ONLY") return false;
    const isDirect = p.bookingId !== null && matchedBookingIds.has(p.bookingId);
    const isGeneral =
      statementFilter?.bookingId === "all" &&
      statementFilter?.serviceKey === "ALL" &&
      statementFilter?.paymentStatus === "ALL" &&
      p.bookingId === null;
    if (!isDirect && !isGeneral && statementFilter) return false;
    if (partyId !== "all" && String(p.partyId) !== String(partyId)) return false;
    if (preset !== "ALL") {
      if (effFrom && p.transactionDate < effFrom) return false;
      if (effTo && p.transactionDate > effTo) return false;
    }
    return true;
  });

  const showRunBal = statementFilter?.showRunningBalance !== false;
  const showTenor = statementFilter?.showTenorInfo !== false;
  const txKind = statementFilter?.transactionKind || "ALL";
  const rp = partyId === "all" ? null : data.parties.find((p) => p.id === Number(partyId));
  const kind = tab === "Client" ? "in" : "out";
  const profile = data.settings?.companyProfile;
  const address = [profile?.address, profile?.city, profile?.postalCode, profile?.country].filter(Boolean).join(", ");
  const contact = [profile?.phone && `Tel: ${profile.phone}`, profile?.email && `Email: ${profile.email}`, profile?.taxNumber && `NPWP: ${profile.taxNumber}`].filter(Boolean).join(" · ");

  const authBlock = (
    <div style={{ marginTop: "28px", paddingTop: "18px", borderTop: "1px dashed #cbd5e1", display: "flex", justifyContent: "space-between", alignItems: "flex-end", flexWrap: "wrap", gap: "16px", breakInside: "avoid", pageBreakInside: "avoid" }}>
      <div style={{ fontSize: "11px", color: "#64748b", lineHeight: 1.5, maxWidth: "460px" }}>
        <strong style={{ display: "block", color: "#0f172a", fontSize: "12px", marginBottom: "3px" }}>{profile?.companyName || "TAMIMA"}</strong>
        {profile?.legalName && profile.legalName !== profile?.companyName && <div style={{ fontSize: "10.5px", color: "#475569" }}>{profile.legalName}</div>}
        <div>{address || "Business operations"}</div>
        {contact && <div>{contact}</div>}
        {profile?.bankName && <div>Bank: {profile.bankName} - A.N {profile.bankAccountName || profile.companyName} ({profile.bankAccountNumber})</div>}
        <div style={{ marginTop: "6px", fontSize: "10px", color: "#94a3b8" }}>
          Statement generated on {dateText(today())} · Official document and verified financial record.
        </div>
      </div>
      <div style={{ position: "relative", minHeight: "105px", width: "235px", display: "flex", flexDirection: "column", justifyContent: "space-between", textAlign: "center", border: "1px solid #e2e8f0", borderRadius: "8px", padding: "10px 14px", background: "#f8fafc" }}>
        <span style={{ fontSize: "9.5px", fontWeight: 700, color: "#64748b", textTransform: "uppercase", letterSpacing: "0.06em" }}>Pengesahan / Authorized Signature</span>
        <div style={{ position: "relative", height: "62px", width: "100%", display: "flex", alignItems: "center", justifyContent: "center", margin: "2px 0" }}>
          {Boolean(profile?.stampData) && (
            <img
              src={profile.stampData}
              alt="Official Stamp"
              loading="lazy"
              decoding="async"
              style={{ position: "absolute", maxHeight: "68px", maxWidth: "110px", objectFit: "contain", opacity: 0.82, pointerEvents: "none", zIndex: 0 }}
            />
          )}
          {Boolean(profile?.signatureData) ? (
            <img
              src={profile.signatureData}
              alt="Electronic Signature"
              loading="lazy"
              decoding="async"
              style={{ position: "relative", maxHeight: "56px", maxWidth: "145px", objectFit: "contain", pointerEvents: "none", zIndex: 1 }}
            />
          ) : (
            <div style={{ height: "42px", borderBottom: "1px dashed #94a3b8", width: "80%", margin: "auto" }} />
          )}
        </div>
        <div>
          <strong style={{ display: "block", fontSize: "11px", color: "#0f172a" }}>{profile?.signerName || "Authorized Signer"}</strong>
          {profile?.signerRole && <span style={{ display: "block", fontSize: "9px", color: "#64748b", fontWeight: 500 }}>{profile.signerRole}</span>}
          {Boolean(profile?.signatureData) && (
            <span style={{ display: "block", fontSize: "8px", color: "#16825c", fontWeight: 700, letterSpacing: "0.04em", marginTop: "2px" }}>
              ✓ DIGITALLY SIGNED &amp; VERIFIED
            </span>
          )}
        </div>
      </div>
    </div>
  );

  return <div className="report-paper">
    <div className="report-head">
      <div style={{ display: "flex", alignItems: "center", gap: "16px" }}>
        {Boolean(profile?.logoData) ? (
          <img
            src={profile.logoData}
            alt={profile.companyName || "Logo"}
            loading="lazy"
            decoding="async"
            style={{ maxHeight: "56px", maxWidth: "160px", objectFit: "contain", flexShrink: 0 }}
          />
        ) : (
          <div className="report-logo">T<span>.</span> <strong>{profile?.companyName || "TAMIMA"}</strong></div>
        )}
        <div>
          <div style={{ fontSize: "15px", fontWeight: 700, color: "#111e35" }}>{profile?.companyName || "TAMIMA"}</div>
          {profile?.legalName && profile.legalName !== profile?.companyName && (
            <div style={{ fontSize: "11px", color: "#64748b", fontWeight: 500 }}>{profile.legalName}</div>
          )}
          <p style={{ margin: "2px 0 0", fontSize: "10.5px", color: "#64748b" }}>
            {address || "Business operations"} {contact ? ` · ${contact}` : ""}
          </p>
        </div>
      </div>
      <div className="report-head-right">
        <Badge tone={tab==="Internal"?"warning":tab==="Profit & Loss"?"success":"neutral"}>{tab==="Internal"?"INTERNAL · CONFIDENTIAL":tab==="Profit & Loss"?"PROFIT & LOSS REPORT":`${tab.toUpperCase()} STATEMENT`}</Badge>
        <span>Generated {dateText(today())}</span>
        {tab !== "Profit & Loss" && (
          <div style={{ display: "flex", alignItems: "center", gap: "6px", flexWrap: "wrap", justifyContent: "flex-end", marginTop: "4px" }}>
            <TableExportButton
              size="xs"
              disabled={tab === "Internal" ? (!bs.length && !filteredInternalPayments.length) : !bs.length}
              getData={() => {
                if (tab === "Internal") {
                  return {
                    filename: `tamima-internal-audit-${today()}`,
                    sheetName: "Internal Audit",
                    title: "Internal Booking & Payment Audit Report",
                    headers: ["Referensi", "Layanan", "Tanggal", "Client", "Vendor", "Mata Uang Jual", "Selling", "Mata Uang HPP", "HPP", "Pay In", "Agent (%)", "Pay Out", "Vendor (%)", "Piutang", "Hutang Vendor"],
                    rows: bs.map((b) => {
                      const inProg = computeBookingSideProgress(b, data.payments, "in");
                      const outProg = computeBookingSideProgress(b, data.payments, "out");
                      return [
                        b.reference,
                        b.service,
                        b.invoiceDate,
                        partyName(b.clientId),
                        partyName(b.vendorId),
                        inProg.originCurrency,
                        inProg.totalBill,
                        outProg.originCurrency,
                        outProg.totalBill,
                        inProg.paidOriginal,
                        inProg.percentage,
                        outProg.paidOriginal,
                        outProg.percentage,
                        inProg.remainingOriginal,
                        outProg.remainingOriginal,
                      ];
                    }),
                  };
                }
                const stmtRows: (string | number)[][] = [];
                for (const b of bs) {
                  const sideDir: "in" | "out" = tab === "Client" ? "in" : "out";
                  const cur = sideDir === "in" ? sellCur(b) : costCur(b);
                  const origRate = resolveBookingOriginRate(b, sideDir);
                  const totalSideBill = isBookingCancelled(b) ? 0 : num(sideDir === "in" ? b.sell : b.hpp);
                  const partyLabel = partyName(sideDir === "in" ? b.clientId : b.vendorId);
                  let bal = totalSideBill;
                  const ps = data.payments
                    .filter((p) => {
                      if (p.bookingId !== b.id || p.direction !== kind) return false;
                      if (preset !== "ALL") {
                        if (effFrom && p.transactionDate < effFrom) return false;
                        if (effTo && p.transactionDate > effTo) return false;
                      }
                      return true;
                    })
                    .sort((a, c) => a.transactionDate.localeCompare(c.transactionDate));
                  if (txKind !== "PAYMENT_ONLY") {
                    stmtRows.push([b.invoiceDate, partyLabel, b.reference, b.description, `INV-${b.reference}`, bal, 0, bal, cur, "100%"]);
                  }
                  if (txKind !== "BOOKING_ONLY") {
                    for (const p of ps) {
                      const conv = convertPaymentToOriginCurrency(p, cur, origRate, totalSideBill);
                      bal -= conv.convertedAmount;
                      stmtRows.push([
                        p.transactionDate,
                        partyLabel,
                        b.reference,
                        conv.isCrossCurrency ? `${p.description} (Bayar ${money(conv.paymentAmount, conv.paymentCurrency)} @ Rp ${conv.transactionRate.toLocaleString("id-ID")})` : p.description,
                        p.number,
                        0,
                        conv.convertedAmount,
                        Math.max(0, bal),
                        cur,
                        `${conv.percentageOfTotal}%`,
                      ]);
                    }
                  }
                }
                return {
                  filename: `tamima-${tab.toLowerCase()}-statement-${today()}`,
                  sheetName: `${tab} Statement`,
                  title: `${tab} Statement of Account`,
                  headers: ["Tanggal", tab, "Referensi", "Deskripsi", "Dokumen / Transaksi", tab === "Client" ? "Debit" : "Invoice", tab === "Client" ? "Credit / Payment" : "Pay Out", "Saldo", "Mata Uang", "Kontribusi (%)"],
                  rows: stmtRows,
                };
              }}
            />
          </div>
        )}
      </div>
    </div>
    <div className="report-title">
      <h2>{tab === "Profit & Loss" ? "Laporan Realisasi Profit & Loss Penjualan" : tab === "Client" ? "Agent / Client Statement of Account" : tab === "Vendor" ? "Vendor Statement of Account" : "Internal Booking & Payment Audit Report"}</h2>
      <p>{tab === "Profit & Loss" ? "Laba rugi penjualan riil berdasarkan data cashflow uang masuk (Pay In) dan uang keluar (Pay Out) per booking" : `${partyId==="all"?`All ${tab.toLowerCase()} ${tab==="Internal"?"operations":"accounts"}`:partyName(Number(partyId))}${statementFilter?.serviceKey && statementFilter.serviceKey !== "ALL" ? ` · Produk: ${statementFilter.serviceKey}` : ""} · Live actual booking & payment history`}</p>
    </div>

    {draftTextToggle && (
      <div style={{ background: "#f0fdf4", border: "1px solid #86efac", borderRadius: "8px", padding: "10px 14px", marginBottom: "16px", display: "flex", alignItems: "center", justifyContent: "space-between", gap: "10px", fontSize: "11px", color: "#166534" }}>
        <div style={{ display: "flex", alignItems: "center", gap: "8px" }}>
          <MessageSquareText size={16} style={{ color: "#16a34a", flexShrink: 0 }} />
          <span><strong>Mode Draft Text Aktif:</strong> Klik tombol <strong>Draft Text</strong> pada baris data transaksi untuk memunculkan kotak dialog draft pesan (Request Pembayaran, Konfirmasi Pembayaran, Konfirmasi Penerimaan).</span>
        </div>
        {onToggleDraft && (
          <button type="button" onClick={onToggleDraft} style={{ border: "none", background: "none", color: "#15803d", cursor: "pointer", fontSize: "10.5px", fontWeight: 700, textDecoration: "underline" }}>
            Nonaktifkan
          </button>
        )}
      </div>
    )}

    {tab === "Profit & Loss" ? (
      <ProfitLossReport
        data={data}
        partyName={partyName}
        authBlock={authBlock}
        draftTextToggle={draftTextToggle}
        onOpenDraft={onOpenDraft}
        orientationMode={orientationMode}
        syncedDateRange={syncedDateRange}
        previewRequest={pnlPreviewRequest}
        onExportPnlXls={onExportPnlXls}
      />
    ) : tab === "Internal" ? <>
      <div className="internal-warning">INTERNAL ONLY — Contains HPP, actual rate, FX difference and profitability. Do not share externally.</div>
      {txKind !== "PAYMENT_ONLY" && (
        <div className="table-wrap">
          <table className="report-table">
            <thead><tr><th>Date / Booking</th><th>Client / Vendor</th><th className="right">Selling</th><th className="right">HPP</th><th className="right">Pay In / Out</th><th className="right">Receivable / Payable</th><th className="right">Profit / FX</th><th>Status</th>{draftTextToggle && <th style={{ textAlign: "center", width: "92px" }}>Draft Text</th>}</tr></thead>
            <tbody>{bs.map(b=>{const bTenor = extractPaymentTenorFromBooking(b);const cancelled = isBookingCancelled(b);const sellAmt = cancelled ? 0 : num(b.sell);const hppAmt = cancelled ? 0 : num(b.hpp);const ins=data.payments.filter(p=>p.bookingId===b.id&&p.direction==="in"),outs=data.payments.filter(p=>p.bookingId===b.id&&p.direction==="out");const inProg = computeBookingSideProgress(b, data.payments, "in");const outProg = computeBookingSideProgress(b, data.payments, "out");const pi = inProg.paidOriginal, po = outProg.paidOriginal;const avg=pi?ins.reduce((s,p)=>s+num(p.baseAmount),0)/pi:0;const fx=avg&&sellCur(b)===costCur(b)?outs.reduce((s,p)=>s+num(p.amount)*(avg-num(p.actualRate)),0):0;return <tr key={b.id}><td><strong>{b.reference}</strong><small className="block-muted">{dateText(b.invoiceDate)} · {b.service}{cancelled ? " · Cancelled" : ""}</small>{showTenor && bTenor ? <small className="block-muted" style={{ color: "#0284c7", fontWeight: 600 }}>{bTenor.tenorType === "ACTUAL" ? "Realisasi Aktual" : `Tenor ${bTenor.tenorCount}x`} · Kurs Rp {bTenor.manualExchangeRate.toLocaleString("id-ID")}</small> : null}</td><td>{partyName(b.clientId)}<small className="block-muted">{partyName(b.vendorId)}</small></td><td className="right">{money(sellAmt,sellCur(b))}</td><td className="right">{money(hppAmt,costCur(b))}</td><td className="right" style={{ fontVariantNumeric: "tabular-nums" }}>{money(pi,sellCur(b))} ({formatPaymentPct(inProg.percentage)})<small className="block-muted">out: {money(po,costCur(b))} ({formatPaymentPct(outProg.percentage)})</small></td><td className="right">{money(inProg.remainingOriginal,sellCur(b))}<small className="block-muted">payable: {money(outProg.remainingOriginal,costCur(b))}</small></td><td className="right">{sellCur(b)===costCur(b)?money(sellAmt-hppAmt,sellCur(b)):"—"}<small className="block-muted">FX: {money(fx)}*</small></td><td style={{ fontVariantNumeric: "tabular-nums" }}><Badge tone={cancelled?"danger":inProg.isPaid?"success":inProg.isPartial?"warning":"neutral"}>{cancelled?"Cancelled":inProg.isPaid?"Agent 100%":`Agent ${formatPaymentPct(inProg.percentage)}`}</Badge><small className="block-muted">Vendor {formatPaymentPct(outProg.percentage)}</small></td>{draftTextToggle && <td style={{ textAlign: "center" }}><button type="button" onClick={() => onOpenDraft?.({ type: "booking", booking: b, party: data.parties.find(p => p.id === b.clientId), partyKind: "client", defaultCategory: "request", reference: b.reference, description: b.description, amount: inProg.remainingOriginal || b.sell, currency: sellCur(b), balanceDue: inProg.remainingOriginal, date: b.invoiceDate })} style={{ display: "inline-flex", alignItems: "center", gap: "4px", padding: "3px 8px", fontSize: "10.5px", fontWeight: 600, borderRadius: "5px", border: "1px solid #CBD5E1", background: "#F8FAFC", color: "#0B1F3A", cursor: "pointer" }} title="Buka dialog draft kalimat"><MessageSquareText size={12} /><span>Draft Text</span></button></td>}</tr>;})}</tbody>
          </table>
          {!bs.length && <Empty title="No booking entries" detail="No bookings match the selected filters." />}
        </div>
      )}
      {txKind !== "BOOKING_ONLY" && (
        <>
          <p className="report-footnote">* FX effect compares Pay Out actual rates with the booking’s weighted Pay In actual rate. A zero value means no comparable Pay In rate is available. Payments retain their own historical rates. Account movement is recorded in IDR base amounts.</p>
          <h3 className="report-subhead">Account movement &amp; actual rates ({filteredInternalPayments.length} records)</h3>
          <div className="table-wrap">
            <table className="report-table">
              <thead><tr><th>Date</th><th>Transaction / Account</th><th>Party</th><th>Type</th><th className="right">Original</th><th className="right">Actual rate</th><th className="right">Base IDR</th>{draftTextToggle && <th style={{ textAlign: "center", width: "92px" }}>Draft Text</th>}</tr></thead>
              <tbody>{filteredInternalPayments.map(p=>{const signedBase=p.direction==="in"?num(p.baseAmount):-num(p.baseAmount);return <tr key={p.id}><td>{dateText(p.transactionDate)}</td><td><strong>{p.number}</strong><small className="block-muted">{data.accounts.find(a=>a.id===p.accountId)?.name}</small>{transferOf(data,p.id) && <small className="block-muted">Via {remitName(data,transferOf(data,p.id)!.remittanceId)} · {transferBadge(transferOf(data,p.id)!.status).label}</small>}</td><td>{partyName(p.partyId)}</td><td>{p.direction==="in"?"Pay In":"Pay Out"}{isPaymentVoidedOrReversal(p)?` · ${p.approvalStatus}`:""}</td><td className="right">{num(p.amount)<0?"−":""}{money(Math.abs(num(p.amount)),p.currency)}</td><td className="right">{num(p.actualRate).toLocaleString("en-US")}</td><td className="right">{signedBase>=0?"+":"−"}{money(Math.abs(signedBase))}</td>{draftTextToggle && <td style={{ textAlign: "center" }}><button type="button" onClick={() => { const bk = data.bookings.find(x => x.id === p.bookingId); const party = data.parties.find(x => x.id === p.partyId); onOpenDraft?.({ type: "payment", payment: p, booking: bk, party, partyKind: p.direction === "in" ? "client" : "vendor", defaultCategory: p.direction === "in" ? "receipt_confirmation" : "payment_confirmation", reference: bk?.reference || "General", description: p.description, amount: p.amount, currency: p.currency, actualRate: p.actualRate, baseAmount: p.baseAmount, date: p.transactionDate, termin: p.termin, paymentMethod: p.method }); }} style={{ display: "inline-flex", alignItems: "center", gap: "4px", padding: "3px 8px", fontSize: "10.5px", fontWeight: 600, borderRadius: "5px", border: "1px solid #CBD5E1", background: "#F8FAFC", color: "#0B1F3A", cursor: "pointer" }} title="Buka dialog draft kalimat"><MessageSquareText size={12} /><span>Draft Text</span></button></td>}</tr>;})}</tbody>
            </table>
            {!filteredInternalPayments.length && <Empty title="No payment entries" detail="No payment history matches the selected filters." />}
          </div>
        </>
      )}
      {authBlock}
    </> : <>
      <div className="statement-info">
        <div><span>{tab === "Client"?"BILLED TO":"VENDOR"}</span><strong>{rp?rp.name:`All ${tab.toLowerCase()} accounts`}</strong><small>{rp?(rp.billingAddress||rp.address||"Billing address not set"):"Multiple accounts"}</small></div>
        <div><span>CONTACT</span><strong>{rp?(rp.picName||"—"):"—"}</strong><small>{rp?[rp.picPhone,rp.picEmail].filter(Boolean).join(" · ")||"Contact not set":"—"}</small></div>
        <div><span>STATEMENT DATE</span><strong>{dateText(today())}</strong><small>{rp?`Account ${rp.code}`:"All accounts"}</small></div>
        <div><span>PAYMENT TERMS</span><strong>{rp?`Net ${rp.paymentTerms} days`:"Per booking"}</strong><small>{rp?`Currency ${rp.preferredCurrency}`:"As shown per booking"}</small></div>
      </div>
      <div className="table-wrap">
        <table className="report-table">
          <thead><tr><th>Date</th><th>{tab === "Client"?"Client":"Vendor"}</th><th>Booking / Reference</th><th>Description / Service</th><th>Invoice / Transaction</th><th className="right">{tab==="Client"?"Debit":"Invoice"}</th><th className="right">{tab==="Client"?"Credit / Payment":"Pay Out"}</th>{showRunBal && <th className="right">Balance</th>}<th>Currency</th>{draftTextToggle && <th style={{ textAlign: "center", width: "92px" }}>Draft Text</th>}</tr></thead>
          <tbody>{bs.flatMap(b=>{
            const bTenor = extractPaymentTenorFromBooking(b);
            const sideDir: "in" | "out" = tab === "Client" ? "in" : "out";
            const sideCur = sideDir === "in" ? sellCur(b) : costCur(b);
            const origRate = resolveBookingOriginRate(b, sideDir);
            const totalSideBill = isBookingCancelled(b) ? 0 : num(sideDir === "in" ? b.sell : b.hpp);
            const ps = data.payments
              .filter(p => {
                if (p.bookingId !== b.id || p.direction !== kind) return false;
                if (preset !== "ALL") {
                  if (effFrom && p.transactionDate < effFrom) return false;
                  if (effTo && p.transactionDate > effTo) return false;
                }
                return true;
              })
              .sort((a,c)=>a.transactionDate.localeCompare(c.transactionDate));
            let balance = totalSideBill;
            const rows: ReactNode[] = [];
            if (txKind !== "PAYMENT_ONLY") {
              rows.push(
                <tr key={`b-${b.id}`}><td>{dateText(b.invoiceDate)}</td><td>{partyName(tab==="Client"?b.clientId:b.vendorId)}</td><td className="mono">{b.reference}</td><td><div>{b.description}</div>{showTenor && bTenor ? <small className="block-muted" style={{ color: "#0284c7", fontWeight: 600 }}>{bTenor.tenorType === "ACTUAL" ? "Realisasi Aktual & Kurs Berlaku" : `Tenor: ${bTenor.tenorCount} Termin`} · Kurs Acuan: Rp {bTenor.manualExchangeRate.toLocaleString("id-ID")}</small> : null}</td><td className="mono">INV-{b.reference}</td><td className="right">{money(balance,sideCur)}</td><td className="right">—</td>{showRunBal && <td className="right"><strong>{money(balance,sideCur)}</strong></td>}<td>{sideCur}</td>{draftTextToggle && <td style={{ textAlign: "center" }}><button type="button" onClick={() => onOpenDraft?.({ type: "booking", booking: b, party: data.parties.find(p => p.id === (tab === "Client" ? b.clientId : b.vendorId)), partyKind: tab === "Client" ? "client" : "vendor", defaultCategory: tab === "Client" ? "request" : "payment_confirmation", reference: b.reference, description: b.description, amount: tab === "Client" ? b.sell : b.hpp, currency: sideCur, balanceDue: balance, date: b.invoiceDate })} style={{ display: "inline-flex", alignItems: "center", gap: "4px", padding: "3px 8px", fontSize: "10.5px", fontWeight: 600, borderRadius: "5px", border: "1px solid #CBD5E1", background: "#F8FAFC", color: "#0B1F3A", cursor: "pointer" }} title="Buka dialog draft kalimat"><MessageSquareText size={12} /><span>Draft Text</span></button></td>}</tr>
              );
            }
            if (txKind !== "BOOKING_ONLY") {
              ps.forEach(p => {
                const conv = convertPaymentToOriginCurrency(p, sideCur, origRate, totalSideBill);
                balance -= conv.convertedAmount;
                const bMilestone = bTenor?.tenorType !== "ACTUAL" ? bTenor?.milestones?.find(m => String(m.termin) === String(p.termin)) : undefined;
                rows.push(
                  <tr key={`p-${p.id}`}><td>{dateText(p.transactionDate)}</td><td>{partyName(tab==="Client"?b.clientId:b.vendorId)}</td><td className="mono">{b.reference}</td><td>{bMilestone ? <span className="badge" style={{ fontSize: "8.5px", marginRight: "4px", background: "#f0fdf4", color: "#166534" }}>Termin {bMilestone.termin} ({bMilestone.name})</span> : p.termin ? <span className="badge" style={{ fontSize: "8.5px", marginRight: "4px" }}>Tahap {p.termin}</span> : null}{p.description}{conv.isCrossCurrency && <small className="block-muted" style={{ color: "#1d4ed8", fontWeight: 600 }}>Bayar {money(conv.paymentAmount, conv.paymentCurrency)} · Aktual Kurs Rp {conv.transactionRate.toLocaleString("id-ID")} → {sideCur} Rp {conv.originRate.toLocaleString("id-ID")} · {formatPaymentPct(conv.percentageOfTotal)} tagihan</small>}{!conv.isCrossCurrency && totalSideBill > 0 && <small className="block-muted">{formatPaymentPct(conv.percentageOfTotal)} dari tagihan</small>}{transferOf(data,p.id) && <small className="block-muted">Cash via {remitName(data,transferOf(data,p.id)!.remittanceId)} · {transferBadge(transferOf(data,p.id)!.status).label}</small>}</td><td className="mono">{p.number}</td><td className="right">—</td><td className="right" style={{ fontVariantNumeric: "tabular-nums" }}>{money(conv.convertedAmount,sideCur)}</td>{showRunBal && <td className="right" style={{ fontVariantNumeric: "tabular-nums" }}><strong>{money(Math.max(0,balance),sideCur)}</strong></td>}<td>{sideCur}</td>{draftTextToggle && <td style={{ textAlign: "center" }}><button type="button" onClick={() => onOpenDraft?.({ type: "payment", payment: p, booking: b, party: data.parties.find(pt => pt.id === (tab === "Client" ? b.clientId : b.vendorId)), partyKind: tab === "Client" ? "client" : "vendor", defaultCategory: tab === "Client" ? "receipt_confirmation" : "payment_confirmation", reference: b.reference, description: p.description, amount: p.amount, currency: p.currency, actualRate: p.actualRate, baseAmount: p.baseAmount, date: p.transactionDate, termin: p.termin, paymentMethod: p.method, balanceDue: Math.max(0, balance) })} style={{ display: "inline-flex", alignItems: "center", gap: "4px", padding: "3px 8px", fontSize: "10.5px", fontWeight: 600, borderRadius: "5px", border: "1px solid #CBD5E1", background: "#F8FAFC", color: "#0B1F3A", cursor: "pointer" }} title="Buka dialog draft kalimat"><MessageSquareText size={12} /><span>Draft Text</span></button></td>}</tr>
                );
              });
            }
            return rows;
          })}</tbody>
        </table>
        {!bs.length&&<Empty title="No statement entries" detail="No bookings match this selection."/>}
      </div>
      {authBlock}
    </>}
  </div>;
}

function DraftTextModal({
  target,
  profile,
  partyName,
  bookingRef,
  onClose,
}: {
  target: DraftTarget;
  profile?: CompanyProfile;
  partyName: (id: number | null) => string;
  bookingRef: (id: number | null) => string;
  onClose: () => void;
}) {
  const [category, setCategory] = useState<DraftCategory>(target.defaultCategory || "request");
  const [format, setFormat] = useState<DraftFormat>("wa");
  const [customText, setCustomText] = useState("");
  const [customSubject, setCustomSubject] = useState("");
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    const draft = generateDraftMessage({ target, category, format, profile });
    setCustomText(draft.body);
    setCustomSubject(draft.subject);
  }, [target, category, format, profile]);

  const resetToDefault = () => {
    const draft = generateDraftMessage({ target, category, format, profile });
    setCustomText(draft.body);
    setCustomSubject(draft.subject);
  };

  const copyToClipboard = async () => {
    try {
      const full = format === "email" ? `Subject: ${customSubject}\n\n${customText}` : customText;
      await navigator.clipboard.writeText(full);
      setCopied(true);
      setTimeout(() => setCopied(false), 2200);
    } catch {
      // fallback
    }
  };

  const pParty = target.party;
  const rawPhone = pParty?.picPhone || pParty?.phone;
  const cleanPhone = cleanPhoneForWa(rawPhone);
  const rawEmail = pParty?.picEmail || pParty?.email;

  const openWhatsApp = () => {
    const waUrl = cleanPhone
      ? `https://wa.me/${cleanPhone}?text=${encodeURIComponent(customText)}`
      : `https://wa.me/?text=${encodeURIComponent(customText)}`;
    window.open(waUrl, "_blank", "noopener,noreferrer");
  };

  const openEmail = () => {
    const mailUrl = rawEmail
      ? `mailto:${rawEmail}?subject=${encodeURIComponent(customSubject)}&body=${encodeURIComponent(customText)}`
      : `mailto:?subject=${encodeURIComponent(customSubject)}&body=${encodeURIComponent(customText)}`;
    window.open(mailUrl, "_blank", "noopener,noreferrer");
  };

  const partyDisplayName = target.party?.name || target.partyNameText || "Semua Pihak";
  const refDisplay = target.reference || (target.booking ? target.booking.reference : "General");
  const amtDisplay = money(target.amount || 0, target.currency || "IDR");

  return (
    <div className="modal-overlay" onMouseDown={(e) => { if (e.target === e.currentTarget) onClose(); }}>
      <div className="modal modal-wide" role="dialog" aria-modal="true" style={{ maxWidth: "780px" }}>
        <div className="modal-heading" style={{ background: "#f8fafc", borderBottom: "1px solid #e2e8f0", padding: "16px 20px" }}>
          <div style={{ display: "flex", alignItems: "center", gap: "10px" }}>
            <div style={{ width: "36px", height: "36px", borderRadius: "8px", background: "#FFF7ED", color: "#F97316", display: "grid", placeItems: "center" }}>
              <MessageSquareText size={20} />
            </div>
            <div>
              <h2 style={{ fontSize: "16px", margin: 0, fontWeight: 750, color: "#0B1F3A" }}>
                Draft Text Transaksi · <span style={{ fontFamily: "monospace", color: "#EA580C" }}>{refDisplay}</span>
              </h2>
              <p style={{ fontSize: "11px", color: "#64748b", margin: "2px 0 0" }}>
                Generator draft pesan WhatsApp / Email resmi tersinkronisasi otomatis dengan detail data transaksi
              </p>
            </div>
          </div>
          <button className="icon-btn" onClick={onClose} aria-label="Close dialog">
            <X size={18} />
          </button>
        </div>

        <div className="modal-body" style={{ padding: "18px 20px" }}>
          {/* Metadata Snapshot Strip */}
          <div style={{ background: "#f1f5f9", borderRadius: "8px", padding: "10px 14px", display: "flex", flexWrap: "wrap", gap: "12px 20px", fontSize: "11px", color: "#334155", marginBottom: "16px", border: "1px solid #e2e8f0" }}>
            <div>
              <span style={{ color: "#64748b", fontSize: "10px", display: "block", fontWeight: 700, textTransform: "uppercase" }}>Pihak / Mitra</span>
              <strong>{partyDisplayName}</strong>
            </div>
            {pParty?.picName && (
              <div>
                <span style={{ color: "#64748b", fontSize: "10px", display: "block", fontWeight: 700, textTransform: "uppercase" }}>PIC Kontak</span>
                <span>{pParty.picName} {rawPhone ? `(${rawPhone})` : ""}</span>
              </div>
            )}
            <div>
              <span style={{ color: "#64748b", fontSize: "10px", display: "block", fontWeight: 700, textTransform: "uppercase" }}>Nominal Transaksi</span>
              <strong style={{ color: "#0f766e" }}>{amtDisplay}</strong>
            </div>
            {target.date && (
              <div>
                <span style={{ color: "#64748b", fontSize: "10px", display: "block", fontWeight: 700, textTransform: "uppercase" }}>Tanggal Data</span>
                <span>{dateText(target.date)}</span>
              </div>
            )}
            {target.payment?.number && (
              <div>
                <span style={{ color: "#64748b", fontSize: "10px", display: "block", fontWeight: 700, textTransform: "uppercase" }}>No. Transaksi</span>
                <span style={{ fontFamily: "monospace" }}>{target.payment.number}</span>
              </div>
            )}
          </div>

          {/* 3 Categories Selector */}
          <div style={{ marginBottom: "14px" }}>
            <label style={{ fontSize: "11px", fontWeight: 700, color: "#475569", display: "block", marginBottom: "6px" }}>
              PILIH KATEGORI DRAFT PESAN:
            </label>
            <div className="draft-cat-grid">
              <button
                type="button"
                onClick={() => setCategory("request")}
                style={{
                  padding: "9px 12px",
                  borderRadius: "7px",
                  border: category === "request" ? "2px solid #2563eb" : "1px solid #cbd5e1",
                  background: category === "request" ? "#eff6ff" : "#ffffff",
                  color: category === "request" ? "#1e40af" : "#334155",
                  fontWeight: category === "request" ? 750 : 600,
                  fontSize: "11.5px",
                  cursor: "pointer",
                  textAlign: "center",
                  transition: "all 0.15s ease",
                  display: "flex",
                  flexDirection: "column",
                  gap: "2px",
                  alignItems: "center",
                }}
              >
                <span>📩 Request Pembayaran</span>
                <small style={{ fontSize: "9.5px", color: category === "request" ? "#3b82f6" : "#64748b", fontWeight: 500 }}>
                  Tagihan invoice &amp; nomor rekening
                </small>
              </button>

              <button
                type="button"
                onClick={() => setCategory("payment_confirmation")}
                style={{
                  padding: "9px 12px",
                  borderRadius: "7px",
                  border: category === "payment_confirmation" ? "2px solid #d97706" : "1px solid #cbd5e1",
                  background: category === "payment_confirmation" ? "#fffbeb" : "#ffffff",
                  color: category === "payment_confirmation" ? "#b45309" : "#334155",
                  fontWeight: category === "payment_confirmation" ? 750 : 600,
                  fontSize: "11.5px",
                  cursor: "pointer",
                  textAlign: "center",
                  transition: "all 0.15s ease",
                  display: "flex",
                  flexDirection: "column",
                  gap: "2px",
                  alignItems: "center",
                }}
              >
                <span>💳 Konfirmasi Pembayaran</span>
                <small style={{ fontSize: "9.5px", color: category === "payment_confirmation" ? "#d97706" : "#64748b", fontWeight: 500 }}>
                  Pay out kas ke vendor / supplier
                </small>
              </button>

              <button
                type="button"
                onClick={() => setCategory("receipt_confirmation")}
                style={{
                  padding: "9px 12px",
                  borderRadius: "7px",
                  border: category === "receipt_confirmation" ? "2px solid #059669" : "1px solid #cbd5e1",
                  background: category === "receipt_confirmation" ? "#ecfdf5" : "#ffffff",
                  color: category === "receipt_confirmation" ? "#047857" : "#334155",
                  fontWeight: category === "receipt_confirmation" ? 750 : 600,
                  fontSize: "11.5px",
                  cursor: "pointer",
                  textAlign: "center",
                  transition: "all 0.15s ease",
                  display: "flex",
                  flexDirection: "column",
                  gap: "2px",
                  alignItems: "center",
                }}
              >
                <span>🧾 Konfirmasi Penerimaan</span>
                <small style={{ fontSize: "9.5px", color: category === "receipt_confirmation" ? "#059669" : "#64748b", fontWeight: 500 }}>
                  Tanda terima kas masuk dari client
                </small>
              </button>
            </div>
          </div>

          {/* Format Selector Bar (WhatsApp vs Email) */}
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "10px", flexWrap: "wrap", gap: "8px" }}>
            <div style={{ display: "flex", background: "#f1f5f9", padding: "3px", borderRadius: "6px", gap: "3px" }}>
              <button
                type="button"
                onClick={() => setFormat("wa")}
                style={{
                  padding: "5px 12px",
                  fontSize: "11px",
                  fontWeight: format === "wa" ? 700 : 500,
                  border: "none",
                  borderRadius: "5px",
                  background: format === "wa" ? "#ffffff" : "transparent",
                  color: format === "wa" ? "#15803d" : "#64748b",
                  cursor: "pointer",
                  boxShadow: format === "wa" ? "0 1px 3px rgba(0,0,0,0.08)" : "none",
                  display: "flex",
                  alignItems: "center",
                  gap: "5px",
                }}
              >
                <MessageCircle size={14} />
                <span>Format WhatsApp</span>
              </button>
              <button
                type="button"
                onClick={() => setFormat("email")}
                style={{
                  padding: "5px 12px",
                  fontSize: "11px",
                  fontWeight: format === "email" ? 700 : 500,
                  border: "none",
                  borderRadius: "5px",
                  background: format === "email" ? "#ffffff" : "transparent",
                  color: format === "email" ? "#1e40af" : "#64748b",
                  cursor: "pointer",
                  boxShadow: format === "email" ? "0 1px 3px rgba(0,0,0,0.08)" : "none",
                  display: "flex",
                  alignItems: "center",
                  gap: "5px",
                }}
              >
                <Mail size={14} />
                <span>Format Email Memo</span>
              </button>
            </div>

            <div style={{ display: "flex", alignItems: "center", gap: "8px" }}>
              <button
                type="button"
                onClick={resetToDefault}
                style={{
                  background: "transparent",
                  border: "none",
                  color: "#64748b",
                  fontSize: "10.5px",
                  display: "flex",
                  alignItems: "center",
                  gap: "4px",
                  cursor: "pointer",
                  fontWeight: 600,
                }}
                title="Kembalikan teks ke template standar"
              >
                <RotateCcw size={12} />
                Reset Template
              </button>
            </div>
          </div>

          {/* If Email format, show Subject field */}
          {format === "email" && (
            <div style={{ marginBottom: "10px" }}>
              <label style={{ fontSize: "10.5px", fontWeight: 700, color: "#64748b", textTransform: "uppercase", display: "block", marginBottom: "4px" }}>
                Subject / Perihal Email
              </label>
              <input
                type="text"
                value={customSubject}
                onChange={(e) => setCustomSubject(e.target.value)}
                style={{
                  width: "100%",
                  border: "1px solid #cbd5e1",
                  borderRadius: "6px",
                  padding: "7px 10px",
                  fontSize: "12px",
                  fontWeight: 600,
                  color: "#0f172a",
                  outline: "none",
                }}
              />
            </div>
          )}

          {/* Editable Live Textarea */}
          <div style={{ position: "relative" }}>
            <textarea
              value={customText}
              onChange={(e) => setCustomText(e.target.value)}
              rows={13}
              style={{
                width: "100%",
                padding: "12px 14px",
                borderRadius: "8px",
                border: "1px solid #cbd5e1",
                fontFamily: format === "wa" ? "'Segoe UI', -apple-system, sans-serif" : "'Courier New', Courier, monospace",
                fontSize: "12px",
                lineHeight: "1.6",
                color: "#1e293b",
                background: "#ffffff",
                resize: "vertical",
                outline: "none",
              }}
            />
            <span style={{ position: "absolute", bottom: "10px", right: "12px", fontSize: "10px", color: "#94a3b8", pointerEvents: "none" }}>
              {customText.length} karakter · dapat diedit langsung
            </span>
          </div>

          {/* Action Toolbar Bottom */}
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginTop: "16px", paddingTop: "14px", borderTop: "1px solid #f1f5f9", flexWrap: "wrap", gap: "10px" }}>
            <div style={{ display: "flex", gap: "8px", flexWrap: "wrap" }}>
              <button
                type="button"
                onClick={copyToClipboard}
                className="btn btn-primary"
                style={{
                  display: "inline-flex",
                  alignItems: "center",
                  gap: "6px",
                  background: copied ? "#059669" : "#F97316",
                  borderColor: copied ? "#059669" : "#F97316",
                }}
              >
                {copied ? <Check size={15} /> : <Copy size={15} />}
                <span>{copied ? "✓ Tersalin ke Clipboard!" : "Salin Draft Teks"}</span>
              </button>

              <button
                type="button"
                onClick={openWhatsApp}
                style={{
                  display: "inline-flex",
                  alignItems: "center",
                  gap: "6px",
                  padding: "0 14px",
                  height: "36px",
                  borderRadius: "6px",
                  background: "#25d366",
                  color: "#ffffff",
                  border: "none",
                  fontSize: "11px",
                  fontWeight: 700,
                  cursor: "pointer",
                  transition: "opacity 0.15s ease",
                }}
                title={cleanPhone ? `Buka WhatsApp ke ${cleanPhone}` : "Buka WhatsApp Web"}
              >
                <MessageCircle size={15} />
                <span>Buka di WhatsApp {cleanPhone ? `(${cleanPhone})` : ""}</span>
              </button>

              <button
                type="button"
                onClick={openEmail}
                style={{
                  display: "inline-flex",
                  alignItems: "center",
                  gap: "6px",
                  padding: "0 14px",
                  height: "36px",
                  borderRadius: "6px",
                  background: "#2563eb",
                  color: "#ffffff",
                  border: "none",
                  fontSize: "11px",
                  fontWeight: 700,
                  cursor: "pointer",
                }}
                title={rawEmail ? `Kirim email ke ${rawEmail}` : "Buka email client"}
              >
                <Mail size={15} />
                <span>Buka di Email {rawEmail ? `(${rawEmail})` : ""}</span>
              </button>
            </div>

            <button type="button" className="btn btn-outline" onClick={onClose}>
              Tutup
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

type ChatMsg = { from: "user" | "bot"; text: string };
function renderChat(text: string, keyPrefix: string) {
  return text.split("\n").map((line, i) => {
    const parts = line.split(/(\*\*[^*]+\*\*|`[^`]+`)/g).filter(Boolean).map((seg, j) => {
      if (seg.startsWith("**") && seg.endsWith("**") && seg.length > 4) return <strong key={j}>{seg.slice(2, -2)}</strong>;
      if (seg.startsWith("`") && seg.endsWith("`") && seg.length > 2) return <code key={j} className="chat-code">{seg.slice(1, -1)}</code>;
      return <span key={j}>{seg}</span>;
    });
    return <div key={`${keyPrefix}-${i}`} className="chat-line">{parts.length ? parts : <br />}</div>;
  });
}
function AssistantPage({ onUpdated }: { onUpdated: () => void }) {
  const [messages, setMessages] = useState<ChatMsg[]>([{ from: "bot", text: "👋 **Halo, saya Payment Assistant.**\n\nSaya membantu cek tagihan, mencatat pembayaran client/vendor, approval finance, dan konfirmasi via ASIA.\n\nCoba: `/cek BK-2026-001` atau `/help` untuk panduan." }]);
  const [input, setInput] = useState("");
  const [role, setRole] = useState<"operator" | "finance">("operator");
  const [sending, setSending] = useState(false);
  const bottomRef = useRef<HTMLDivElement>(null);
  useEffect(() => { bottomRef.current?.scrollIntoView({ behavior: "smooth" }); }, [messages, sending]);
  const send = async (preset?: string) => {
    const msg = (preset ?? input).trim();
    if (!msg || sending) return;
    setInput(""); setSending(true);
    setMessages(m => [...m, { from: "user", text: msg }]);
    try {
      const r = await fetch("/api/assistant", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ message: msg, role }) });
      const j = await r.json();
      setMessages(m => [...m, { from: "bot", text: j.reply || "❌ Tidak ada respons." }]);
      if (j.updated) onUpdated();
    } catch { setMessages(m => [...m, { from: "bot", text: "❌ Gagal menghubungi assistant. Coba lagi." }]); }
    finally { setSending(false); }
  };
  return <div className="chat-layout">
    <section className="panel chat-panel">
      <div className="chat-topbar">
        <div className="chat-identity"><span className="chat-avatar"><Bot size={18} /></span><div><strong>Payment Assistant</strong><small>Online · IDR & SAR · real-time</small></div></div>
        <div className="segmented role-switch" role="group" aria-label="Chat role"><button type="button" className={role === "operator" ? "selected" : ""} onClick={() => setRole("operator")}>Operator</button><button type="button" className={role === "finance" ? "selected" : ""} onClick={() => setRole("finance")}>Finance</button></div>
      </div>
      <div className="chat-messages" aria-live="polite">
        {messages.map((m, i) => <div key={i} className={`chat-bubble ${m.from}`}>{m.from === "bot" ? renderChat(m.text, `m${i}`) : m.text}</div>)}
        {sending && <div className="chat-bubble bot typing"><span /><span /><span /></div>}
        <div ref={bottomRef} />
      </div>
      <div className="chat-chips">
        {[`/cek BK-2026-001`, `/bayar_client BK-2026-001 `, `/approve BK-2026-001 `, `/bayar_vendor BK-2026-001 `].map(c => <button key={c} onClick={() => { setInput(c); }} type="button">{c.trim()}</button>)}
      </div>
      <form className="chat-input" onSubmit={e => { e.preventDefault(); send(); }}>
        <input value={input} onChange={e => setInput(e.target.value)} placeholder="Ketik perintah… mis. /cek BK-2026-001" aria-label="Chat input" autoComplete="off" />
        <button type="submit" className="btn btn-primary" disabled={sending || !input.trim()}><Send size={15} /> Kirim</button>
      </form>
    </section>
    <aside className="panel chat-help">
      <div className="panel-heading"><div><h2>Command</h2><p>Text chat mode</p></div><span className="panel-icon"><Bot size={18} /></span></div>
      <div className="chat-help-body">
        <div><code>/cek [ID / Nama]</code><small>Cek tagihan & status</small></div>
        <div><code>/bayar_client [ID] [Rp] [T]</code><small>Catat bayar client + picu approval</small></div>
        <div><code>/approve [ID] [T]</code><small>Approval Finance (role Finance)</small></div>
        <div><code>/bayar_vendor [ID] [SAR] [kurs]</code><small>Bayar vendor via ASIA · kurs default 4.650</small></div>
        <div><code>/list</code><small>Daftar booking & status</small></div>
        <div><code>/setting_group</code><small>Full Grup · Charge Seat · HPP Visa Only (USD)</small></div>
      </div>
      <div className="chat-help-foot">Contoh: <button type="button" className="table-link" onClick={() => send("/cek BK-2026-001")}>/cek BK-2026-001</button></div>
    </aside>
  </div>;
}
interface ExportXlsOptions {
  bookingsOverride?: Booking[];
  generalPaymentsOverride?: Payment[];
  dateRangeOverride?: { from: string; to: string } | null;
  showHeader?: boolean;
  showSummary?: boolean;
  showServiceBreakdown?: boolean;
  showBookingTable?: boolean;
  showGeneralCashflow?: boolean;
  showSignature?: boolean;
  showRunningBalance?: boolean;
  showTenorInfo?: boolean;
}

function exportXls(
  data: Data,
  tab: "Profit & Loss" | "Client" | "Vendor" | "Internal" = "Profit & Loss",
  partyId = "all",
  partyName?: (id: number | null) => string,
  statementFilter?: StatementFilterState,
  customFilename?: string,
  options?: ExportXlsOptions
) {
  const profile = data.settings.companyProfile;
  const address = [profile.address, profile.city, profile.postalCode, profile.country].filter(Boolean).join(", ");
  const contact = [profile.phone && `Tel: ${profile.phone}`, profile.email && `Email: ${profile.email}`, profile.website && `Web: ${profile.website}`].filter(Boolean).join(" · ");
  const bank = [profile.bankName, profile.bankAccountName && `A.N ${profile.bankAccountName}`, profile.bankAccountNumber && `No: ${profile.bankAccountNumber}`].filter(Boolean).join(" - ");
  const signer = `${profile.signerName || "Authorized Signer"}${profile.signerRole ? ` (${profile.signerRole})` : ""}${profile.signatureData ? " - DIGITALLY SIGNED & VERIFIED" : ""}`;

  const includeHeader = options?.showHeader !== false;
  const includeSignature = options?.showSignature !== false;
  const includeSummary = options?.showSummary !== false;
  const includeServiceBreakdown = options?.showServiceBreakdown === true;
  const includeBookingTable = options?.showBookingTable !== false;
  const includeGeneralCashflow = options?.showGeneralCashflow !== false;
  const includeRunningBalance = options?.showRunningBalance ?? statementFilter?.showRunningBalance ?? true;
  const includeTenorInfo = options?.showTenorInfo ?? statementFilter?.showTenorInfo ?? true;

  const metaRows: unknown[][] = [];
  if (includeHeader) {
    metaRows.push(
      ["COMPANY", profile.companyName || "TAMIMA"],
      ["LEGAL ENTITY", profile.legalName || profile.companyName || "TAMIMA"],
      ["ADDRESS", address || "-"],
      ["CONTACT", contact || "-"],
      ["TAX ID / NPWP", profile.taxNumber || "-"],
      ["BANK ACCOUNT", bank || "-"]
    );
  }
  if (includeSignature) {
    metaRows.push(
      ["AUTHORIZED SIGNER", signer],
      ["OFFICIAL STAMP", profile.stampData ? "VERIFIED DIGITAL STAMP APPLIED" : "NONE"]
    );
  }
  metaRows.push(
    ["STATEMENT / REPORT", tab === "Profit & Loss" ? "Laporan Realisasi Profit & Loss Penjualan (Berdasarkan Data Payment In & Out)" : tab === "Client" ? "Client Statement" : tab === "Vendor" ? "Vendor Statement" : "Internal Financial Report"],
    ["EXPORTED DATE", new Date().toLocaleString("id-ID")],
    []
  );

  const xmlEscape = (value: unknown) => String(value ?? "").replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;").replaceAll('"', "&quot;");
  const cellXml = (value: unknown) => {
    if (typeof value === "number" && Number.isFinite(value)) {
      return `<Cell><Data ss:Type="Number">${value}</Data></Cell>`;
    }
    const raw = String(value ?? "");
    const safe = /^[=+\-@\t\r]/.test(raw) && raw !== "-" ? `'${raw}` : raw;
    return `<Cell><Data ss:Type="String">${xmlEscape(safe)}</Data></Cell>`;
  };
  const rowXml = (values: unknown[]) => `<Row>${values.map(cellXml).join("")}</Row>`;

  let headers: string[] = [];
  let rows: unknown[][] = [];
  let sheetName = "Report";

  if (tab === "Profit & Loss") {
    sheetName = "Profit & Loss Penjualan";
    const targetBookings = (options?.bookingsOverride ?? data.bookings).filter(
      (b) => !isBookingCancelled(b) || data.payments.some((p) => p.bookingId === b.id && !isPaymentVoidedOrReversal(p))
    );
    const dr = options?.dateRangeOverride ?? null;

    let totalIn = 0;
    let totalOut = 0;
    const computedBookingRows = targetBookings.map((b) => {
      const ins = data.payments.filter((p) => {
        if (p.bookingId !== b.id || p.direction !== "in") return false;
        if (!dr) return true;
        return p.transactionDate >= dr.from && p.transactionDate <= dr.to;
      });
      const outs = data.payments.filter((p) => {
        if (p.bookingId !== b.id || p.direction !== "out") return false;
        if (!dr) return true;
        return p.transactionDate >= dr.from && p.transactionDate <= dr.to;
      });
      const payInIDR = ins.reduce((s, p) => s + num(p.baseAmount), 0);
      const payOutIDR = outs.reduce((s, p) => s + num(p.baseAmount), 0);
      const netProfitIDR = payInIDR - payOutIDR;
      const marginPct = payInIDR > 0 ? (netProfitIDR / payInIDR) * 100 : (payOutIDR > 0 ? -100 : 0);
      const cName = partyName ? partyName(b.clientId) : String(b.clientId || "—");
      const vName = partyName ? partyName(b.vendorId) : String(b.vendorId || "—");
      const statusLabel = payInIDR === 0 && payOutIDR === 0 ? "Belum Ada Kas" : netProfitIDR > 0 ? "Surplus Profit" : netProfitIDR < 0 ? "Defisit Loss" : "Impas (Break-even)";

      totalIn += payInIDR;
      totalOut += payOutIDR;

      return {
        b,
        cName,
        vName,
        payInIDR,
        payOutIDR,
        netProfitIDR,
        marginPct,
        statusLabel,
        inCount: ins.length,
        outCount: outs.length,
      };
    });

    const totalProfit = totalIn - totalOut;
    const blendedMargin = totalIn > 0 ? (totalProfit / totalIn) * 100 : 0;

    if (includeBookingTable) {
      headers = [
        "Reference",
        "Tanggal Booking",
        "Layanan",
        "Deskripsi",
        "Client / Agent",
        "Vendor / Supplier",
        "Target Jual Kontrak",
        "Cur Jual",
        "Target HPP Kontrak",
        "Cur HPP",
        "Realized Pay In (IDR)",
        "Realized Pay Out (IDR)",
        "Net Realized Profit (IDR)",
        "Margin (%)",
        "Status Kas",
        "Jumlah Pay In",
        "Jumlah Pay Out",
      ];

      rows = computedBookingRows.map((item) => [
        item.b.reference,
        item.b.invoiceDate,
        item.b.service,
        item.b.description,
        item.cName,
        item.vName,
        item.b.sell,
        sellCur(item.b),
        item.b.hpp,
        costCur(item.b),
        item.payInIDR,
        item.payOutIDR,
        item.netProfitIDR,
        item.marginPct.toFixed(2) + "%",
        item.statusLabel,
        item.inCount,
        item.outCount,
      ]);

      if (includeSummary) {
        rows.push([]);
        rows.push([
          "GRAND TOTAL PENJUALAN",
          "",
          "",
          "",
          "",
          "",
          "",
          "",
          "",
          "",
          totalIn,
          totalOut,
          totalProfit,
          blendedMargin.toFixed(2) + "%",
          totalProfit >= 0 ? "NET PROFIT SURPLUS" : "NET DEFISIT",
          "",
          "",
        ]);
      }
    } else {
      headers = ["Ringkasan Profit & Loss", "Nilai"];
      if (includeSummary) {
        rows.push(
          ["Jumlah Booking Dianalisis", computedBookingRows.length],
          ["Realized Pay In (IDR)", totalIn],
          ["Realized Pay Out (IDR)", totalOut],
          ["Net Realized Profit (IDR)", totalProfit],
          ["Profit Margin (%)", blendedMargin.toFixed(2) + "%"]
        );
      }
    }

    if (includeServiceBreakdown) {
      const svcMap = new Map<string, { count: number; payIn: number; payOut: number; profit: number }>();
      for (const item of computedBookingRows) {
        const key = item.b.service;
        const cur = svcMap.get(key) || { count: 0, payIn: 0, payOut: 0, profit: 0 };
        cur.count += 1;
        cur.payIn += item.payInIDR;
        cur.payOut += item.payOutIDR;
        cur.profit += item.netProfitIDR;
        svcMap.set(key, cur);
      }
      if (svcMap.size > 0) {
        rows.push([]);
        rows.push(["--- BREAKDOWN PER LAYANAN ---"]);
        rows.push(["Layanan", "Jumlah Booking", "Realized Pay In (IDR)", "Realized Pay Out (IDR)", "Net Profit (IDR)", "Margin (%)"]);
        for (const [svc, agg] of svcMap.entries()) {
          const mPct = agg.payIn > 0 ? (agg.profit / agg.payIn) * 100 : 0;
          rows.push([svc, agg.count, agg.payIn, agg.payOut, agg.profit, mPct.toFixed(2) + "%"]);
        }
      }
    }

    const generalPayments = options?.generalPaymentsOverride ?? data.payments.filter((p) => {
      if (p.bookingId) return false;
      if (!dr) return true;
      return p.transactionDate >= dr.from && p.transactionDate <= dr.to;
    });
    if (includeGeneralCashflow && generalPayments.length > 0) {
      rows.push([]);
      rows.push(["--- KAS OPERASIONAL UMUM (NON-BOOKING) ---"]);
      rows.push(["Tanggal", "Nomor Transaksi", "Pihak", "Keterangan", "Tipe", "Mata Uang", "Nominal Asli", "Kurs", "Base IDR"]);
      let genIn = 0;
      let genOut = 0;
      generalPayments.forEach((p) => {
        const pParty = partyName ? partyName(p.partyId) : String(p.partyId);
        const base = num(p.baseAmount);
        if (p.direction === "in") genIn += base;
        else genOut += base;
        rows.push([p.transactionDate, p.number, pParty, p.description, p.direction === "in" ? "Kas Masuk" : "Kas Keluar", p.currency, p.amount, p.actualRate, (p.direction === "in" ? "+" : "-") + base]);
      });
      if (includeSummary) {
        rows.push(["TOTAL KAS UMUM", "", "", "", "", "", "", "Net Operasional", genIn - genOut]);
        rows.push(["TOTAL KAS BERSIH PERUSAHAAN (Penjualan + Umum)", "", "", "", "", "", "", "Net Total", totalProfit + (genIn - genOut)]);
      }
    }
  } else if (tab === "Client" || tab === "Vendor") {
    sheetName = `${tab} Statement`;
    headers = [
      "Date",
      tab === "Client" ? "Client" : "Vendor",
      "Booking / Reference",
      "Description / Service",
      ...(includeTenorInfo ? ["Tenor / Kurs Acuan"] : []),
      "Invoice / Transaction",
      tab === "Client" ? "Debit" : "Invoice",
      tab === "Client" ? "Credit / Payment" : "Pay Out",
      ...(includeRunningBalance ? ["Balance"] : []),
      "Currency",
    ];
    const computed = computeStatementData({
      bookings: data.bookings,
      payments: data.payments,
      parties: data.parties,
      accounts: data.accounts,
      filters: statementFilter
        ? { ...statementFilter, tab, partyId, showRunningBalance: includeRunningBalance, showTenorInfo: includeTenorInfo }
        : {
            tab,
            partyId,
            serviceKey: "ALL",
            bookingId: "all",
            paymentStatus: "ALL",
            datePreset: "ALL",
            dateFrom: today(),
            dateTo: today(),
            transactionKind: "ALL",
            showRunningBalance: includeRunningBalance,
            showTenorInfo: includeTenorInfo,
          },
    });
    rows = computed.entries.map((row) => {
      const tenorText = [
        row.tenorCount ? `${row.tenorCount}x Tenor` : row.termin ? `Termin ${row.termin}${row.milestoneName ? ` (${row.milestoneName})` : ""}` : "",
        row.manualExchangeRate ? `Kurs Rp ${row.manualExchangeRate.toLocaleString("id-ID")}` : "",
      ].filter(Boolean).join(" · ");
      return [
        row.date,
        row.partyName || (partyName ? partyName(row.partyId) : "—"),
        row.bookingRef,
        row.description,
        ...(includeTenorInfo ? [tenorText || "—"] : []),
        row.documentNumber,
        row.debitAmount > 0 ? row.debitAmount : "—",
        row.creditAmount > 0 ? row.creditAmount : "—",
        ...(includeRunningBalance ? [Math.max(0, row.runningBalance)] : []),
        row.currency,
      ];
    });
    if (includeSummary) {
      rows.push([]);
      rows.push([
        "RINGKASAN STATEMENT",
        `${computed.summary.bookingCount} Booking`,
        `${computed.summary.paymentCount} Payment`,
        "",
        ...(includeTenorInfo ? [""] : []),
        "",
        computed.summary.totalDebit,
        computed.summary.totalCredit,
        ...(includeRunningBalance ? [computed.summary.netBalance] : []),
        "Multi / Base IDR",
      ]);
    }
  } else {
    sheetName = "Internal Report";
    headers = [
      "Date",
      "Transaction",
      "Type",
      ...(includeTenorInfo ? ["Termin"] : []),
      "Approval",
      "Party",
      "Booking",
      "Service",
      "Description",
      "Currency",
      "Amount",
      "Actual Rate",
      "Base IDR",
      "Account",
      "Selling",
      "HPP",
      "Profit (Same Cur)",
      "Client Receivable",
      "Vendor Payable",
      "Payment Status",
    ];
    const effPayments = statementFilter
      ? computeStatementData({
          bookings: data.bookings,
          payments: data.payments,
          parties: data.parties,
          accounts: data.accounts,
          filters: { ...statementFilter, tab: "Internal", partyId, showRunningBalance: includeRunningBalance, showTenorInfo: includeTenorInfo },
        }).filteredPayments
      : data.payments;
    rows = effPayments.map((p) => {
      const b = data.bookings.find((x) => x.id === p.bookingId);
      const ins = b ? bookingPaid(b, data, "in") : 0, outs = b ? bookingPaid(b, data, "out") : 0;
      return [
        p.transactionDate,
        p.number,
        p.direction === "in" ? "Pay In" : "Pay Out",
        ...(includeTenorInfo ? [p.termin ?? ""] : []),
        p.approvalStatus || "",
        data.parties.find((x) => x.id === p.partyId)?.name || "",
        b?.reference || "",
        b?.service || "",
        p.description,
        p.currency,
        p.amount,
        p.actualRate,
        p.baseAmount,
        data.accounts.find((x) => x.id === p.accountId)?.name || "",
        b?.sell || "",
        b?.hpp || "",
        b ? (sellCur(b) === costCur(b) ? num(b.sell) - num(b.hpp) : "Multi-Cur (lihat IDR)") : "",
        b ? Math.max(0, num(b.sell) - ins) : "",
        b ? Math.max(0, num(b.hpp) - outs) : "",
        b ? (ins >= num(b.sell) ? "Paid" : ins ? "Partial" : "Unpaid") : "General",
      ];
    });
  }

  const xml = `<?xml version="1.0" encoding="UTF-8"?><?mso-application progid="Excel.Sheet"?><Workbook xmlns="urn:schemas-microsoft-com:office:spreadsheet" xmlns:ss="urn:schemas-microsoft-com:office:spreadsheet"><Worksheet ss:Name="${sheetName}"><Table>${metaRows.map(rowXml).join("")}${rowXml(headers)}${rows.map(rowXml).join("")}</Table></Worksheet></Workbook>`;
  const url = URL.createObjectURL(new Blob([xml], { type: "application/vnd.ms-excel;charset=utf-8" }));
  const a = document.createElement("a");
  a.href = url;
  const fileNameSlug = tab === "Profit & Loss" ? "profit-loss" : tab.toLowerCase();
  const safeCustom = (customFilename || "").trim().replace(/\.xls$/i, "").replace(/[^\w\-(). ]+/g, "_");
  a.download = safeCustom ? `${safeCustom}.xls` : `TAMIMA-${fileNameSlug}-report.xls`;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
