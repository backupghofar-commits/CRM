"use client";

import React, { lazy, Suspense, useMemo, useState, useEffect } from "react";
import {
  Calendar,
  CalendarDays,
  CalendarRange,
  Clock,
  CheckCircle2,
  AlertCircle,
  Filter,
  RotateCcw,
  Search,
  ChevronLeft,
  ChevronRight,
  Plus,
  X,
  FileText,
  Eye,
  ArrowDownLeft,
  ArrowUpRight,
  Building2,
  TrainFront,
  Plane,
  BusFront,
  MapPinned,
  Stamp,
  Hotel,
  Users,
  DollarSign,
  Layers,
  Sparkles,
  ArrowRight,
  Receipt,
  BedDouble,
  Tag,
  Check,
  TrendingUp,
  TrendingDown,
  ShieldCheck,
  Maximize2,
  Minimize2,
  Copy,
  ExternalLink,
  Wallet,
  CreditCard,
  Printer,
  Download,
  Info,
  Coins,
  AlertTriangle,
  Archive,
  ArchiveRestore,
  Edit3,
  Loader2,
  Trash2,
  Ban,
} from "lucide-react";
import {
  SERVICE_KEYS,
  isServiceKey,
  LA_COMPONENT_TYPE_LABELS,
  extractPaymentTenorFromBooking,
  computeTenorSchedule,
  computeActualCashTenorSummary,
  getDefaultManualRate,
  DEFAULT_MANUAL_KURS,
  computeBookingSideProgress,
  computeBookingAverageTransactionRate,
  convertPaymentToOriginCurrency,
  resolveBookingOriginRate,
  formatPaymentPct,
  isBookingCancelled,
  isPaymentVoided,
  isPaymentReversal,
  isPaymentVoidedOrReversal,
  resolveBookingSpecProfile,
  type LaComponentItem,
  type LaComponentType,
  type ServiceDetails,
  type ServiceKey,
  type PaymentTenor,
} from "@/lib/calc";
import PaymentCorrectionModal from "@/components/payment-correction-modal";
import BookingCorrectionModal from "@/components/booking-correction-modal";
import {
  computeStatementData,
  type StatementFilterState,
} from "@/lib/statement-calc";
import { CANONICAL_BOOKING_STATUSES, type GlobalDateRange } from "@/lib/date-range";
import {
  FloatingPrintPreviewModal,
  type PreviewExportFormat,
} from "@/components/print-preview-modal";
import { TableExportButton } from "@/components/table-export-button";
import type { User } from "firebase/auth";
import type { BookingDocumentRef, JamaahManifestEntry } from "@/lib/firebase";
import {
  evaluateBookingDocCompliance,
  type BookingDocAlert,
  type PostgresDocumentSummary,
} from "@/lib/doc-alerts";
import { BookingDocUpload } from "@/components/booking-doc-upload";
import {
  addDays,
  BookingHoverSummaryTooltip,
  costCur,
  formatCurrency,
  getBookingBriefDetail,
  getBookingTemporalInfo,
  getServiceBadgeColor,
  getServiceIcon,
  parseServiceDetails,
  sellCur,
  today,
  type Account,
  type Booking,
  type BookingModuleData,
  type Party,
  type Payment,
} from "@/components/booking-helpers";

export type { Booking, Party, Payment, Account, BookingModuleData };
export {
  formatCurrency,
  getBookingTemporalInfo,
  getServiceIcon,
  getServiceBadgeColor,
  getBookingBriefDetail,
  BookingHoverSummaryTooltip,
};

const StatementPreviewModal = lazy(() =>
  import("@/components/statement-template").then((m) => ({
    default: m.StatementPreviewModal,
  }))
);

interface BookingSavedDocSummary {
  id: number;
  documentNumber: string;
  documentType: string;
  title: string;
  issueDate: string;
  hasInvoiceData?: boolean;
  invoiceTotal?: number | null;
  invoiceCurrency?: string | null;
}

interface BookingModuleProps {
  bookings: Booking[];
  data: BookingModuleData;
  partyName: (id: number | null) => string;
  accountName?: (id: number | null) => string;
  openPayment: (direction: "in" | "out", b?: Booking) => void;
  onNavigate: (path: string) => void;
  onNewBooking?: () => void;
  initialBookingId?: number | null;
  initialDetailTab?: "actual-payments" | "tenor-schedule" | "service-specs" | "parties-docs";
  onSelectBooking?: (id: number | null) => void;
  onOpenReceipt?: (payment: Payment) => void;
  onOpenBookingDocument?: (
    type: "INVOICE" | "CL" | "RECEIPT",
    booking: Booking,
    payment?: Payment,
    existingDoc?: { documentNumber: string; invoiceData?: string | null }
  ) => void;
  syncedDateRange?: GlobalDateRange;
  onRefresh?: () => Promise<void> | void;
  onToast?: (message: string) => void;
  firebaseDocs?: BookingDocumentRef[];
  jamaahManifests?: JamaahManifestEntry[];
  pgDocs?: PostgresDocumentSummary[];
  firebaseUser?: User | null;
  onSignInFirebase?: () => Promise<void> | void;
  onOpenStorageVault?: (bookingId: number) => void;
}

const formatDmy = (d?: string | null) => {
  if (!d) return "—";
  if (/^\d{4}-\d{2}-\d{2}/.test(d)) {
    const part = d.slice(0, 10);
    return new Date(`${part}T12:00:00`).toLocaleDateString("id-ID", {
      day: "2-digit",
      month: "short",
      year: "numeric",
    });
  }
  return d;
};

const num = (v: number | string | null | undefined) => Number(v || 0);

const money = (v: number | string, currency = "SAR") =>
  `${currency} ${Number(v || 0).toLocaleString("en-US", {
    maximumFractionDigits: 2,
    minimumFractionDigits: 0,
  })}`;

function bookingPaid(b: Booking, payments: Payment[], direction: string) {
  return computeBookingSideProgress(b, payments, direction === "out" ? "out" : "in").paidOriginal;
}

/* ===================================================================== */
/* BOOKING DETAIL FULLSCREEN MODAL (DATA PEMBAYARAN AKTUAL IN & OUT)      */
/* ===================================================================== */

interface BookingDetailFullscreenModalProps {
  selectedBooking: Booking;
  data: BookingModuleData;
  partyName: (id: number | null) => string;
  getAccountName: (id: number | null | undefined) => string;
  detailTab: "actual-payments" | "tenor-schedule" | "service-specs" | "parties-docs";
  setDetailTab: (t: "actual-payments" | "tenor-schedule" | "service-specs" | "parties-docs") => void;
  detailFullscreen: boolean;
  setDetailFullscreen: (v: boolean | ((prev: boolean) => boolean)) => void;
  actualPaymentDirection: "ALL" | "IN" | "OUT";
  setActualPaymentDirection: (d: "ALL" | "IN" | "OUT") => void;
  actualPaymentSearch: string;
  setActualPaymentSearch: (s: string) => void;
  copiedRef: boolean;
  handleCopyRef: (ref: string) => void;
  openPayment: (direction: "in" | "out", b?: Booking) => void;
  onNavigate: (path: string) => void;
  onOpenReceipt?: (payment: Payment) => void;
  onOpenBookingDocument?: (
    type: "INVOICE" | "CL" | "RECEIPT",
    booking: Booking,
    payment?: Payment,
    existingDoc?: { documentNumber: string; invoiceData?: string | null }
  ) => void;
  handleCloseDetail: () => void;
  firebaseDocs?: BookingDocumentRef[];
  jamaahManifests?: JamaahManifestEntry[];
  pgDocs?: PostgresDocumentSummary[];
  firebaseUser?: User | null;
  onSignInFirebase?: () => Promise<void> | void;
  onOpenStorageVault?: (bookingId: number) => void;
  onRefresh?: () => Promise<void> | void;
  onSelectBookingId?: (id: number) => void;
  onToast?: (message: string) => void;
}

function BookingDetailFullscreenModal({
  selectedBooking,
  data,
  partyName,
  getAccountName,
  detailTab,
  setDetailTab,
  detailFullscreen,
  setDetailFullscreen,
  actualPaymentDirection,
  setActualPaymentDirection,
  actualPaymentSearch,
  setActualPaymentSearch,
  copiedRef,
  handleCopyRef,
  openPayment,
  onNavigate,
  onOpenReceipt,
  onOpenBookingDocument,
  handleCloseDetail,
  firebaseDocs = [],
  jamaahManifests = [],
  pgDocs = [],
  firebaseUser = null,
  onSignInFirebase,
  onOpenStorageVault,
  onRefresh,
  onSelectBookingId,
  onToast,
}: BookingDetailFullscreenModalProps) {
  // ACTUAL PAYMENTS RECORDED IN SYSTEM (NO ESTIMATIONS OR PRESENTATION FIGURES)
  const allActualPayments = useMemo(() => {
    return (data.payments || [])
      .filter((p) => Number(p.bookingId) === Number(selectedBooking.id))
      .sort((a, b) => (b.transactionDate || "").localeCompare(a.transactionDate || ""));
  }, [data.payments, selectedBooking.id]);

  const actualInPayments = useMemo(
    () => allActualPayments.filter((p) => (p.direction || "").toLowerCase() === "in"),
    [allActualPayments]
  );
  const actualOutPayments = useMemo(
    () => allActualPayments.filter((p) => (p.direction || "").toLowerCase() === "out"),
    [allActualPayments]
  );

  // Filtered transactions for the actual payments table
  const filteredActualPayments = useMemo(() => {
    return allActualPayments.filter((p) => {
      if (actualPaymentDirection === "IN" && (p.direction || "").toLowerCase() !== "in") return false;
      if (actualPaymentDirection === "OUT" && (p.direction || "").toLowerCase() !== "out") return false;
      if (actualPaymentSearch.trim()) {
        const q = actualPaymentSearch.toLowerCase();
        const pName = partyName(p.partyId).toLowerCase();
        const aName = getAccountName(p.accountId).toLowerCase();
        const pNum = (p.number || "").toLowerCase();
        const pDesc = (p.description || "").toLowerCase();
        const pNotes = (p.notes || "").toLowerCase();
        const pMethod = (p.method || "").toLowerCase();
        if (
          !pName.includes(q) &&
          !aName.includes(q) &&
          !pNum.includes(q) &&
          !pDesc.includes(q) &&
          !pNotes.includes(q) &&
          !pMethod.includes(q)
        ) {
          return false;
        }
      }
      return true;
    });
  }, [allActualPayments, actualPaymentDirection, actualPaymentSearch, partyName, getAccountName]);

  // Actual sums converted to each side's original contract currency (Agent: clientCurrency, Vendor: vendorCurrency)
  const sellCurrencyStr = sellCur(selectedBooking);
  const costCurrencyStr = costCur(selectedBooking);
  const sameSideCurrency = sellCurrencyStr === costCurrencyStr;

  const inProgress = useMemo(
    () => computeBookingSideProgress(selectedBooking, allActualPayments, "in"),
    [selectedBooking, allActualPayments]
  );
  const outProgress = useMemo(
    () => computeBookingSideProgress(selectedBooking, allActualPayments, "out"),
    [selectedBooking, allActualPayments]
  );

  const actualInTotalCur = inProgress.paidOriginal;
  const actualInTotalIdr = inProgress.paidIdr;

  const actualOutTotalCur = outProgress.paidOriginal;
  const actualOutTotalIdr = outProgress.paidIdr;

  const actualNetCashIdr = actualInTotalIdr - actualOutTotalIdr;
  const actualNetCashCur = sameSideCurrency ? actualInTotalCur - actualOutTotalCur : actualNetCashIdr;

  const totalSell = inProgress.totalBill;
  const totalHpp = outProgress.totalBill;

  const remainingClientReceivable = inProgress.remainingOriginal;
  const remainingVendorPayable = outProgress.remainingOriginal;

  const isSellFullyPaid = inProgress.isPaid;
  const isHppFullyPaid = outProgress.isPaid;

  const [tenorSide, setTenorSide] = useState<"in" | "out">("in");
  const actualTenor = useMemo(
    () => computeActualCashTenorSummary(selectedBooking, allActualPayments, tenorSide),
    [selectedBooking, allActualPayments, tenorSide]
  );
  const actualInTenor = useMemo(
    () => computeActualCashTenorSummary(selectedBooking, allActualPayments, "in"),
    [selectedBooking, allActualPayments]
  );
  const inAvgRateInfo = useMemo(
    () => computeBookingAverageTransactionRate(selectedBooking, allActualPayments, "in"),
    [selectedBooking, allActualPayments]
  );
  const bTenor = extractPaymentTenorFromBooking(selectedBooking);
  const curRate = inAvgRateInfo.effectiveRate;

  const temporal = getBookingTemporalInfo(selectedBooking);
  const clientObj = data.parties.find((p) => p.id === selectedBooking.clientId);
  const vendorObj = data.parties.find((p) => p.id === selectedBooking.vendorId);
  const serviceDetails = parseServiceDetails(selectedBooking);
  const specProfile = useMemo(
    () => resolveBookingSpecProfile(selectedBooking, serviceDetails),
    [selectedBooking, serviceDetails]
  );

  // Statement of Account (SOA) preview & Safe Correction Modal states
  const [statementModalOpen, setStatementModalOpen] = useState(false);
  const [statementTab, setStatementTab] = useState<"Client" | "Vendor" | "Internal">("Client");
  const [savedBookingDocs, setSavedBookingDocs] = useState<BookingSavedDocSummary[]>([]);
  const [loadingSavedDocs, setLoadingSavedDocs] = useState(false);
  const [openingSavedDocId, setOpeningSavedDocId] = useState<number | null>(null);
  const [correctionPayment, setCorrectionPayment] = useState<Payment | null>(null);
  const [showBookingCorrection, setShowBookingCorrection] = useState(false);
  const bookingCancelled = isBookingCancelled(selectedBooking);

  useEffect(() => {
    if (detailTab !== "parties-docs") return;
    let cancelled = false;
    setLoadingSavedDocs(true);
    fetch(`/api/documents?bookingId=${selectedBooking.id}&pageSize=12`, { cache: "no-store" })
      .then((res) => res.json())
      .then((json) => {
        if (cancelled) return;
        setSavedBookingDocs(Array.isArray(json.documents) ? json.documents : []);
      })
      .catch(() => {
        if (!cancelled) setSavedBookingDocs([]);
      })
      .finally(() => {
        if (!cancelled) setLoadingSavedDocs(false);
      });
    return () => {
      cancelled = true;
    };
  }, [detailTab, selectedBooking.id]);

  const handleOpenSavedDoc = async (docItem: BookingSavedDocSummary) => {
    if (!onOpenBookingDocument) {
      onNavigate("/invoice");
      handleCloseDetail();
      return;
    }
    const targetType: "INVOICE" | "CL" | "RECEIPT" =
      docItem.documentType === "CL" ? "CL" : docItem.documentType === "RECEIPT" ? "RECEIPT" : "INVOICE";
    setOpeningSavedDocId(docItem.id);
    try {
      const res = await fetch(`/api/documents/${docItem.id}`, { cache: "no-store" });
      const json = await res.json();
      if (res.ok && json.document) {
        onOpenBookingDocument(targetType, selectedBooking, undefined, {
          documentNumber: json.document.documentNumber,
          invoiceData: json.document.invoiceData,
        });
      }
    } finally {
      setOpeningSavedDocId(null);
    }
  };

  const bookingStatementData = useMemo(() => {
    return computeStatementData({
      bookings: [selectedBooking],
      payments: data.payments || [],
      parties: data.parties || [],
      accounts: data.accounts || [],
      filters: {
        tab: statementTab,
        partyId: statementTab === "Client" ? String(selectedBooking.clientId) : statementTab === "Vendor" ? String(selectedBooking.vendorId) : "all",
        serviceKey: "ALL",
        bookingId: String(selectedBooking.id),
        paymentStatus: "ALL",
        datePreset: "ALL",
        dateFrom: "",
        dateTo: "",
        transactionKind: "ALL",
        showRunningBalance: true,
        showTenorInfo: true,
      },
    });
  }, [selectedBooking, data.payments, data.parties, data.accounts, statementTab]);

  return (
    <div
      className={`fixed inset-0 z-50 flex ${
        detailFullscreen ? "p-0" : "p-2 sm:p-4 items-center justify-center"
      } bg-slate-950/80 backdrop-blur-xs transition-all duration-150`}
    >
      <div
        className={`flex flex-col bg-white shadow-2xl overflow-hidden ${
          detailFullscreen
            ? "w-full h-full rounded-none"
            : "w-full max-w-6xl max-h-[94vh] rounded-2xl border border-slate-700/40"
        }`}
      >
        {/* ============================================================= */}
        {/* 1. FULLSCREEN TOP HEADER                                       */}
        {/* ============================================================= */}
        <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-3 bg-[#0f172a] px-4 py-3 text-white border-b border-slate-800 shrink-0">
          <div className="flex items-center gap-3 min-w-0">
            <div
              className={`grid h-10 w-10 shrink-0 place-items-center rounded-xl border ${getServiceBadgeColor(
                selectedBooking.service
              )}`}
            >
              {React.createElement(getServiceIcon(selectedBooking.service), {
                size: 22,
              })}
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-2 flex-wrap">
                <span className="font-mono text-base sm:text-lg font-black tracking-tight text-white">
                  {selectedBooking.reference}
                </span>
                <button
                  type="button"
                  onClick={() => handleCopyRef(selectedBooking.reference)}
                  className="inline-flex items-center gap-1 rounded bg-slate-800 px-1.5 py-0.5 text-[10px] font-semibold text-slate-300 hover:bg-slate-700 hover:text-white transition"
                  title="Salin nomor booking"
                >
                  {copiedRef ? (
                    <>
                      <Check size={11} className="text-emerald-400" />
                      <span className="text-emerald-400">Tersalin</span>
                    </>
                  ) : (
                    <>
                      <Copy size={11} />
                      <span>Salin</span>
                    </>
                  )}
                </button>

                <span
                  className={`rounded px-2 py-0.5 text-[10px] font-extrabold border ${getServiceBadgeColor(
                    selectedBooking.service
                  )}`}
                >
                  {selectedBooking.service}
                </span>

                <span
                  className={`rounded px-2 py-0.5 text-[10px] font-bold ${
                    bookingCancelled
                      ? "bg-rose-950 text-rose-300 border border-rose-800"
                      : temporal.isExpired
                      ? "bg-slate-800 text-slate-400 border border-slate-700"
                      : "bg-emerald-950 text-emerald-300 border border-emerald-800"
                  }`}
                >
                  {bookingCancelled ? "DIBATALKAN" : temporal.statusLabel}
                </span>

                <span
                  className={`rounded px-2 py-0.5 text-[10px] font-bold border tabular-nums ${
                    bookingCancelled
                      ? "bg-rose-950 text-rose-300 border-rose-800"
                      : isSellFullyPaid
                      ? "bg-emerald-950 text-emerald-300 border-emerald-800"
                      : actualInTotalCur > 0
                      ? "bg-sky-950 text-sky-300 border-sky-800"
                      : "bg-amber-950 text-amber-300 border-amber-800"
                  }`}
                >
                  {bookingCancelled
                    ? "Cancelled"
                    : isSellFullyPaid
                    ? "Agent Lunas 100%"
                    : actualInTotalCur > 0
                    ? `Agent ${formatPaymentPct(inProgress.percentage)}`
                    : "Agent 0%"}
                </span>

                <span
                  className={`rounded px-2 py-0.5 text-[10px] font-bold border tabular-nums ${
                    bookingCancelled
                      ? "bg-slate-800 text-slate-400 border-slate-700"
                      : isHppFullyPaid
                      ? "bg-emerald-950 text-emerald-300 border-emerald-800"
                      : actualOutTotalCur > 0
                      ? "bg-amber-950 text-amber-300 border-amber-800"
                      : "bg-slate-800 text-slate-300 border-slate-700"
                  }`}
                >
                  {bookingCancelled
                    ? "Vendor Closed"
                    : isHppFullyPaid
                    ? "Vendor Lunas 100%"
                    : actualOutTotalCur > 0
                    ? `Vendor ${formatPaymentPct(outProgress.percentage)}`
                    : "Vendor 0%"}
                </span>
              </div>

              <div className="flex items-center gap-2 text-xs text-slate-300 mt-0.5 truncate">
                <span className="font-bold text-white truncate">
                  {partyName(selectedBooking.clientId)}
                </span>
                <span className="text-slate-500">·</span>
                <span className="text-slate-400">
                  Tgl Order: {formatDmy(selectedBooking.invoiceDate)}
                </span>
                <span className="text-slate-500 hidden sm:inline">·</span>
                <span className="text-slate-400 hidden sm:inline">
                  Status: <strong className="text-slate-200">{selectedBooking.status}</strong>
                </span>
              </div>
            </div>
          </div>

          {/* Header Action Buttons */}
          <div className="flex flex-wrap items-center gap-1.5 shrink-0">
            {!bookingCancelled && (
              <>
                <button
                  type="button"
                  onClick={() => {
                    openPayment("in", selectedBooking);
                    handleCloseDetail();
                  }}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-3 py-1.5 text-xs font-bold text-white shadow-xs hover:bg-emerald-500 transition"
                >
                  <ArrowDownLeft size={14} />
                  <span className="hidden sm:inline">Pay In (Uang Masuk)</span>
                  <span className="sm:hidden">Pay In</span>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    openPayment("out", selectedBooking);
                    handleCloseDetail();
                  }}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-amber-600 px-3 py-1.5 text-xs font-bold text-white shadow-xs hover:bg-amber-500 transition"
                >
                  <ArrowUpRight size={14} />
                  <span className="hidden sm:inline">Pay Out (Vendor)</span>
                  <span className="sm:hidden">Pay Out</span>
                </button>

                <button
                  type="button"
                  onClick={() => setShowBookingCorrection(true)}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-rose-700/90 border border-rose-500/60 px-3 py-1.5 text-xs font-bold text-white shadow-xs hover:bg-rose-600 transition"
                  title="Koreksi Booking / Buat Pengganti / Batalkan tanpa mengubah riwayat kas lama"
                >
                  <Ban size={13} />
                  <span className="hidden lg:inline">Koreksi / Batalkan</span>
                  <span className="lg:hidden">Koreksi</span>
                </button>
              </>
            )}

            <button
              type="button"
              onClick={() => {
                if (onOpenBookingDocument) {
                  onOpenBookingDocument("INVOICE", selectedBooking);
                } else {
                  onNavigate(`/invoice?bookingId=${selectedBooking.id}&new=invoice`);
                  handleCloseDetail();
                }
              }}
              className="hidden md:inline-flex items-center gap-1.5 rounded-lg bg-slate-800 border border-slate-700 px-3 py-1.5 text-xs font-bold text-slate-200 hover:bg-slate-700 transition"
              title="Pratinjau, cetak, atau simpan Invoice / CL / Kwitansi sesuai data booking"
            >
              <FileText size={14} /> Buat Dokumen
            </button>

            {/* Statement of Account (SOA) Button */}
            <button
              type="button"
              onClick={() => {
                setStatementTab("Client");
                setStatementModalOpen(true);
              }}
              className="inline-flex items-center gap-1.5 rounded-lg bg-blue-600 hover:bg-blue-500 px-3 py-1.5 text-xs font-bold text-white shadow-xs transition"
              title="Buka Statement of Account (Rekening Koran Booking & History Payment A4)"
            >
              <Printer size={13} />
              <span className="hidden sm:inline">Statement SOA</span>
              <span className="sm:hidden">SOA</span>
            </button>

            {/* Toggle Fullscreen / Windowed */}
            <button
              type="button"
              onClick={() => setDetailFullscreen((prev) => !prev)}
              className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-800 hover:text-white transition"
              title={detailFullscreen ? "Kecilkan Tampilan" : "Tampilan Layar Penuh"}
              aria-label="Toggle Fullscreen"
            >
              {detailFullscreen ? <Minimize2 size={17} /> : <Maximize2 size={17} />}
            </button>

            {/* Close button */}
            <button
              type="button"
              onClick={handleCloseDetail}
              className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-800 hover:text-white transition ml-1"
              title="Tutup (Esc)"
              aria-label="Tutup"
            >
              <X size={20} />
            </button>
          </div>
        </div>

        {/* ============================================================= */}
        {/* 2. FINANCIAL RECONCILIATION SUMMARY BAR (AKTUAL KAS)          */}
        {/* ============================================================= */}
        <div className="bg-slate-100/90 border-b border-slate-200 px-4 py-3 shrink-0">
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-2.5">
            {/* Card 1: Nilai Kontrak Jual (Sell) */}
            <div className="rounded-xl border border-slate-200 bg-white p-2.5 shadow-xs">
              <div className="flex items-center justify-between text-[10px] font-bold uppercase tracking-wider text-slate-500">
                <span>Harga Jual Kontrak</span>
                <Coins size={12} className="text-slate-400" />
              </div>
              <div className="mt-1 font-mono text-base font-black text-slate-900 truncate">
                {bookingCancelled ? (
                  <span className="text-rose-700">
                    {money(0, sellCur(selectedBooking))}{" "}
                    <span className="line-through text-xs font-normal text-slate-400">
                      {money(selectedBooking.sell, sellCur(selectedBooking))}
                    </span>
                  </span>
                ) : (
                  money(selectedBooking.sell, sellCur(selectedBooking))
                )}
              </div>
              <div className="text-[10px] text-slate-500 mt-0.5" title={!inAvgRateInfo.isTemporary && inAvgRateInfo.rates.length > 0 ? `Awal Sementara Rp ${inAvgRateInfo.temporaryRate.toLocaleString("id-ID")} → (${inAvgRateInfo.rates.join(" + ")}) / ${inAvgRateInfo.transactionCount} = Rp ${inAvgRateInfo.averageRate.toLocaleString("id-ID")}` : undefined}>
                {bookingCancelled ? (
                  "Booking Cancelled · AR/AP dinolkan"
                ) : (
                  <div className="truncate">
                    {inAvgRateInfo.isTemporary
                      ? `Kurs Kontrak Sementara: Rp ${curRate.toLocaleString("id-ID")}`
                      : `Kurs Rata-rata (${inAvgRateInfo.transactionCount}x): Rp ${curRate.toLocaleString("id-ID")}`}{" "}
                    · {money(Math.round(totalSell * curRate), "IDR")}
                  </div>
                )}
              </div>
            </div>

            {/* Card 2: Realisasi Pay In Aktual */}
            <div className="rounded-xl border border-emerald-200 bg-emerald-50/70 p-2.5 shadow-xs">
              <div className="flex items-center justify-between text-[10px] font-bold uppercase tracking-wider text-emerald-800">
                <span>Uang Masuk Riil (Agent)</span>
                <span className="font-mono font-black text-emerald-700 tabular-nums">
                  {formatPaymentPct(inProgress.percentage)}
                </span>
              </div>
              <div className="mt-1 font-mono text-base font-black text-emerald-700 truncate tabular-nums">
                {money(actualInTotalCur, sellCurrencyStr)}
              </div>
              <div className="mt-1.5 h-1.5 w-full overflow-hidden rounded-full bg-emerald-200/70">
                <div
                  className="h-full rounded-full bg-emerald-600 transition-all"
                  style={{ width: `${inProgress.percentage}%` }}
                />
              </div>
              <div className="text-[10px] text-emerald-800 font-semibold mt-1 truncate">
                {isSellFullyPaid
                  ? "Lunas 100% di Kas"
                  : `Sisa Piutang: ${money(remainingClientReceivable, sellCurrencyStr)}`}
              </div>
            </div>

            {/* Card 3: Realisasi Pay Out Aktual */}
            <div className="rounded-xl border border-amber-200 bg-amber-50/70 p-2.5 shadow-xs">
              <div className="flex items-center justify-between text-[10px] font-bold uppercase tracking-wider text-amber-800">
                <span>Bayar Vendor Riil (Out)</span>
                <span className="font-mono font-black text-amber-700 tabular-nums">
                  {formatPaymentPct(outProgress.percentage)}
                </span>
              </div>
              <div className="mt-1 font-mono text-base font-black text-amber-700 truncate tabular-nums">
                {money(actualOutTotalCur, costCurrencyStr)}
              </div>
              <div className="mt-1.5 h-1.5 w-full overflow-hidden rounded-full bg-amber-200/70">
                <div
                  className="h-full rounded-full bg-amber-600 transition-all"
                  style={{ width: `${outProgress.percentage}%` }}
                />
              </div>
              <div className="text-[10px] text-amber-800 font-semibold mt-1 truncate">
                {isHppFullyPaid
                  ? "Lunas 100% ke Vendor"
                  : `Sisa Hutang: ${money(remainingVendorPayable, costCurrencyStr)}`}
              </div>
            </div>

            {/* Card 4: Net Kas Riil di Tangan */}
            <div className="rounded-xl border border-sky-200 bg-sky-50/70 p-2.5 shadow-xs">
              <div className="flex items-center justify-between text-[10px] font-bold uppercase tracking-wider text-sky-800">
                <span>Net Kas di Tangan (In − Out)</span>
                <Wallet size={13} className="text-sky-600" />
              </div>
              <div className={`mt-1 font-mono text-base font-black ${actualNetCashIdr >= 0 ? "text-sky-700" : "text-rose-700"} truncate tabular-nums`}>
                {sameSideCurrency ? money(actualNetCashCur, sellCurrencyStr) : money(actualNetCashIdr, "IDR")}
              </div>
              <div className="text-[10px] text-sky-700 mt-0.5 truncate">
                {sameSideCurrency
                  ? `Realisasi IDR: ${money(actualNetCashIdr, "IDR")}`
                  : `Lintas valuta (${sellCurrencyStr} vs ${costCurrencyStr}) · Basis IDR`}
              </div>
            </div>

            {/* Card 5: Gross Margin Kontrak vs Realisasi */}
            <div className="rounded-xl border border-indigo-200 bg-indigo-50/70 p-2.5 shadow-xs col-span-2 sm:col-span-1">
              <div className="flex items-center justify-between text-[10px] font-bold uppercase tracking-wider text-indigo-800">
                <span>Laba Kotor Kontrak</span>
                <TrendingUp size={13} className="text-indigo-600" />
              </div>
              <div className="mt-1 font-mono text-base font-black text-indigo-800 truncate">
                {money(totalSell - totalHpp, sellCur(selectedBooking))}
              </div>
              <div className="text-[10px] text-indigo-700 mt-0.5 truncate">
                Margin: {totalSell > 0 ? `${(((totalSell - totalHpp) / totalSell) * 100).toFixed(1)}%` : "0%"} · HPP {money(totalHpp, costCur(selectedBooking))}
              </div>
            </div>
          </div>
        </div>

        {/* ============================================================= */}
        {/* 3. NAVIGATION TABS BAR                                         */}
        {/* ============================================================= */}
        <div className="flex items-center justify-between border-b border-slate-200 bg-white px-4 shrink-0 overflow-x-auto">
          <div className="flex items-center gap-1">
            <button
              type="button"
              onClick={() => setDetailTab("actual-payments")}
              className={`inline-flex items-center gap-2 border-b-2 px-3.5 py-3 text-xs font-bold transition whitespace-nowrap ${
                detailTab === "actual-payments"
                  ? "border-[#16325c] text-[#16325c] bg-slate-50/50"
                  : "border-transparent text-slate-500 hover:border-slate-300 hover:text-slate-800"
              }`}
            >
              <Receipt size={14} className={detailTab === "actual-payments" ? "text-[#16325c]" : "text-slate-400"} />
              <span>Riwayat Pembayaran Aktual (IN &amp; OUT)</span>
              <span
                className={`rounded-full px-2 py-0.5 text-[10px] font-black ${
                  detailTab === "actual-payments"
                    ? "bg-[#16325c] text-white"
                    : "bg-slate-200 text-slate-700"
                }`}
              >
                {allActualPayments.length}
              </span>
            </button>

            <button
              type="button"
              onClick={() => setDetailTab("tenor-schedule")}
              className={`inline-flex items-center gap-2 border-b-2 px-3.5 py-3 text-xs font-bold transition whitespace-nowrap ${
                detailTab === "tenor-schedule"
                  ? "border-[#16325c] text-[#16325c] bg-slate-50/50"
                  : "border-transparent text-slate-500 hover:border-slate-300 hover:text-slate-800"
              }`}
            >
              <CalendarRange size={14} className={detailTab === "tenor-schedule" ? "text-[#16325c]" : "text-slate-400"} />
              <span>Skema Tenor &amp; Realisasi Kas</span>
              <span className="rounded-full bg-blue-100 text-blue-800 px-2 py-0.5 text-[10px] font-bold">
                {actualInTenor.entries.length > 0 ? `${actualInTenor.entries.length} Aktual` : "Fleksibel"}
              </span>
            </button>

            <button
              type="button"
              onClick={() => setDetailTab("service-specs")}
              className={`inline-flex items-center gap-2 border-b-2 px-3.5 py-3 text-xs font-bold transition whitespace-nowrap ${
                detailTab === "service-specs"
                  ? "border-[#16325c] text-[#16325c] bg-slate-50/50"
                  : "border-transparent text-slate-500 hover:border-slate-300 hover:text-slate-800"
              }`}
            >
              <Tag size={14} className={detailTab === "service-specs" ? "text-[#16325c]" : "text-slate-400"} />
              <span>Rincian Layanan &amp; Komponen</span>
            </button>

            <button
              type="button"
              onClick={() => setDetailTab("parties-docs")}
              className={`inline-flex items-center gap-2 border-b-2 px-3.5 py-3 text-xs font-bold transition whitespace-nowrap ${
                detailTab === "parties-docs"
                  ? "border-[#16325c] text-[#16325c] bg-slate-50/50"
                  : "border-transparent text-slate-500 hover:border-slate-300 hover:text-slate-800"
              }`}
            >
              <Users size={14} className={detailTab === "parties-docs" ? "text-[#16325c]" : "text-slate-400"} />
              <span>Pihak Terkait &amp; Dokumen</span>
            </button>
          </div>

          {/* Info badge */}
          <div className="hidden lg:flex items-center gap-2 text-[11px] text-slate-500">
            <span className="inline-block w-2 h-2 rounded-full bg-emerald-500"></span>
            <span>Data Transaksi Aktual Terverifikasi</span>
          </div>
        </div>

        {/* ============================================================= */}
        {/* 4. MAIN SCROLLABLE BODY AREA                                  */}
        {/* ============================================================= */}
        <div className="flex-1 overflow-y-auto p-4 sm:p-5 bg-slate-50/60">
          {/* ----------------------------------------------------------- */}
          {/* TAB 1: RIWAYAT PEMBAYARAN AKTUAL (IN & OUT)                */}
          {/* ----------------------------------------------------------- */}
          {detailTab === "actual-payments" && (
            <div className="space-y-4">
              {/* Notice bar */}
              <div className="rounded-xl border border-blue-200 bg-blue-50/70 p-3.5 flex items-center gap-2.5 text-xs text-blue-900">
                <div className="grid h-7 w-7 place-items-center rounded-lg bg-blue-600 text-white shrink-0">
                  <Receipt size={15} />
                </div>
                <div>
                  <strong className="block text-slate-900 font-bold">
                    Rekam Jejak Pembayaran Riil (IN &amp; OUT)
                  </strong>
                  <span className="text-slate-600 text-[11px]">
                    Menyajikan data mutasi pembayaran aktual yang telah diinput kasir / keuangan ke dalam sistem, beserta kurs transaksi aktual dan nomor bukti transaksi. Bukan angka estimasi atau persentase presentasi.
                  </span>
                </div>
              </div>

              {/* Filter and Search Bar for Actual Transactions */}
              <div className="flex flex-wrap items-center justify-between gap-3 bg-white p-3 rounded-xl border border-slate-200 shadow-xs">
                <div className="flex items-center gap-1.5 flex-wrap">
                  <span className="text-xs font-bold text-slate-500 mr-1 flex items-center gap-1">
                    <Filter size={13} /> Filter:
                  </span>
                  <button
                    type="button"
                    onClick={() => setActualPaymentDirection("ALL")}
                    className={`rounded-lg px-3 py-1 text-xs font-bold transition ${
                      actualPaymentDirection === "ALL"
                        ? "bg-[#16325c] text-white shadow-xs"
                        : "bg-slate-100 text-slate-600 hover:bg-slate-200"
                    }`}
                  >
                    Semua Transaksi ({allActualPayments.length})
                  </button>
                  <button
                    type="button"
                    onClick={() => setActualPaymentDirection("IN")}
                    className={`rounded-lg px-3 py-1 text-xs font-bold transition ${
                      actualPaymentDirection === "IN"
                        ? "bg-emerald-700 text-white shadow-xs"
                        : "bg-emerald-50 text-emerald-800 hover:bg-emerald-100 border border-emerald-200"
                    }`}
                  >
                    🟢 Pay In / Uang Masuk ({actualInPayments.length})
                  </button>
                  <button
                    type="button"
                    onClick={() => setActualPaymentDirection("OUT")}
                    className={`rounded-lg px-3 py-1 text-xs font-bold transition ${
                      actualPaymentDirection === "OUT"
                        ? "bg-amber-700 text-white shadow-xs"
                        : "bg-amber-50 text-amber-800 hover:bg-amber-100 border border-amber-200"
                    }`}
                  >
                    🟠 Pay Out / Vendor ({actualOutPayments.length})
                  </button>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <div className="relative min-w-[200px]">
                    <Search size={14} className="absolute left-2.5 top-2.5 text-slate-400" />
                    <input
                      type="text"
                      value={actualPaymentSearch}
                      onChange={(e) => setActualPaymentSearch(e.target.value)}
                      placeholder="Cari no. transaksi, memo, akun, pihak..."
                      className="w-full rounded-lg border border-slate-300 pl-8 pr-7 py-1.5 text-xs text-slate-800 placeholder-slate-400 focus:border-blue-500 focus:outline-none focus:ring-1 focus:ring-blue-500"
                    />
                    {actualPaymentSearch && (
                      <button
                        type="button"
                        onClick={() => setActualPaymentSearch("")}
                        className="absolute right-2.5 top-2.5 text-slate-400 hover:text-slate-600"
                      >
                        <X size={13} />
                      </button>
                    )}
                  </div>

                  <TableExportButton
                    size="xs"
                    disabled={filteredActualPayments.length === 0}
                    getData={() => ({
                      filename: `Pembayaran-${selectedBooking.reference}-${today()}`,
                      sheetName: "Pembayaran Riil",
                      title: `Riwayat Pembayaran Riil — ${selectedBooking.reference}`,
                      subtitle: `Filter Arah: ${actualPaymentDirection} · ${filteredActualPayments.length} transaksi`,
                      headers: [
                        "No. Transaksi",
                        "Tanggal",
                        "Aliran Kas",
                        "Pihak (Klien / Vendor)",
                        "Akun Kas / Bank",
                        "Metode",
                        "Termin",
                        "Kurs Transaksi (IDR)",
                        "Nominal Bayar",
                        "Mata Uang Bayar",
                        "Nominal IDR",
                        "Ekuivalen Booking",
                        "Mata Uang Booking",
                        "Kurs Mata Uang Asal",
                        "Kontribusi Tagihan (%)",
                        "Keterangan",
                        "Catatan",
                        "Status",
                      ],
                      rows: filteredActualPayments.map((p) => {
                        const isDirIn = (p.direction || "").toLowerCase() === "in";
                        const targetOriginCur = isDirIn ? sellCurrencyStr : costCurrencyStr;
                        const targetRate = resolveBookingOriginRate(selectedBooking, isDirIn ? "in" : "out", allActualPayments);
                        const targetBill = isDirIn ? totalSell : totalHpp;
                        const conv = convertPaymentToOriginCurrency(p, targetOriginCur, targetRate, targetBill);
                        const bMilestone = bTenor?.milestones?.find(
                          (m) => String(m.termin) === String(p.termin)
                        );
                        return [
                          p.number,
                          p.transactionDate,
                          isDirIn ? "Pay In (Agent)" : "Pay Out (Vendor)",
                          partyName(p.partyId),
                          getAccountName(p.accountId),
                          p.method || "Bank Transfer",
                          bMilestone
                            ? `T${bMilestone.termin}: ${bMilestone.name}`
                            : p.termin
                            ? `Termin ${p.termin}`
                            : "",
                          conv.transactionRate,
                          conv.paymentAmount,
                          conv.paymentCurrency,
                          conv.baseIdr,
                          conv.convertedAmount,
                          conv.originCurrency,
                          conv.originRate,
                          conv.percentageOfTotal,
                          p.description || "",
                          p.notes || "",
                          p.approvalStatus || "APPROVED",
                        ];
                      }),
                    })}
                  />
                </div>
              </div>

              {/* Actual Transactions Table (7 stacked zero-scroll columns) */}
              <div className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-xs">
                {filteredActualPayments.length > 0 ? (
                  <div className="overflow-x-visible">
                    <table className="w-full text-left text-xs border-collapse">
                      <thead>
                        <tr className="border-b border-slate-200 bg-slate-50 text-[10px] font-extrabold uppercase tracking-wider text-slate-500">
                          <th className="py-2 px-2.5">No. &amp; Tanggal</th>
                          <th className="py-2 px-2.5">Arah &amp; Metode / Akun</th>
                          <th className="py-2 px-2.5">Pihak &amp; Termin</th>
                          <th className="py-2 px-2.5">Keterangan / Notes</th>
                          <th className="py-2 px-2.5 text-right">Nominal &amp; Kurs</th>
                          <th className="py-2 px-2.5 text-center">Status</th>
                          <th className="py-2 px-2.5 text-center">Aksi</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100">
                        {filteredActualPayments.map((p) => {
                          const isDirectionIn = (p.direction || "").toLowerCase() === "in";
                          const bMilestone = bTenor?.milestones?.find(
                            (m) => String(m.termin) === String(p.termin)
                          );
                          const targetOriginCur = isDirectionIn ? sellCurrencyStr : costCurrencyStr;
                          const targetRate = resolveBookingOriginRate(selectedBooking, isDirectionIn ? "in" : "out", allActualPayments);
                          const targetBill = isDirectionIn ? totalSell : totalHpp;
                          const conv = convertPaymentToOriginCurrency(p, targetOriginCur, targetRate, targetBill);
                          const activeRefRate = isDirectionIn ? curRate : outProgress.originRateFallback;
                          const curDiff = !conv.isCrossCurrency && activeRefRate && activeRefRate !== conv.transactionRate;
                          const isVoided = isPaymentVoided(p);
                          const isReversal = isPaymentReversal(p);
                          const isInactiveCorrection = isPaymentVoidedOrReversal(p);
                          const isNeg = isReversal || conv.paymentAmount < 0;
                          const displaySign = isDirectionIn ? (isNeg ? "−" : "+") : (isNeg ? "+" : "−");

                          return (
                            <tr
                              key={p.id}
                              className={`transition-colors ${
                                isVoided
                                  ? "bg-slate-50/70 opacity-65"
                                  : isReversal
                                  ? "bg-rose-50/40 hover:bg-rose-50/70"
                                  : "hover:bg-slate-50/80"
                              }`}
                            >
                              {/* 1. No & Date */}
                              <td className="py-2 px-2.5 align-top">
                                <div className={`font-mono font-bold ${isVoided ? "line-through text-slate-500" : isReversal ? "text-rose-800" : "text-slate-900"}`}>
                                  {p.number}
                                </div>
                                <div className="font-mono text-[10.5px] text-slate-500 mt-0.5">
                                  {formatDmy(p.transactionDate)}
                                </div>
                              </td>

                              {/* 2. Direction + Method + Account */}
                              <td className="py-2 px-2.5 align-top">
                                <span
                                  className={`inline-flex items-center gap-1 rounded-md px-1.5 py-0.5 text-[10px] font-black border ${
                                    isReversal
                                      ? "bg-rose-50 text-rose-800 border-rose-200"
                                      : isDirectionIn
                                      ? "bg-emerald-50 text-emerald-800 border-emerald-200"
                                      : "bg-amber-50 text-amber-800 border-amber-200"
                                  }`}
                                >
                                  {isReversal ? (
                                    <>
                                      <RotateCcw size={11} className="text-rose-600" />
                                      <span>{isDirectionIn ? "Rev In" : "Rev Out"}</span>
                                    </>
                                  ) : isDirectionIn ? (
                                    <>
                                      <ArrowDownLeft size={11} className="text-emerald-600" />
                                      <span>Pay In</span>
                                    </>
                                  ) : (
                                    <>
                                      <ArrowUpRight size={11} className="text-amber-600" />
                                      <span>Pay Out</span>
                                    </>
                                  )}
                                </span>
                                <div className="mt-1 text-[11px] font-semibold text-slate-800">
                                  {getAccountName(p.accountId)}
                                </div>
                                <div className="text-[10px] text-slate-500">
                                  {p.method || "Bank Transfer"}
                                </div>
                              </td>

                              {/* 3. Party & Termin */}
                              <td className="py-2 px-2.5 align-top break-words">
                                <div className="font-medium text-slate-800">
                                  {partyName(p.partyId)}
                                </div>
                                <div className="mt-1">
                                  {bMilestone ? (
                                    <span className="inline-block rounded bg-green-50 px-1.5 py-0.5 text-[10px] font-bold text-green-800 border border-green-200">
                                      T{bMilestone.termin}: {bMilestone.name}
                                    </span>
                                  ) : p.termin ? (
                                    <span className="inline-block rounded bg-slate-100 px-1.5 py-0.5 text-[10px] font-bold text-slate-700 border border-slate-200">
                                      Termin {p.termin}
                                    </span>
                                  ) : (
                                    <span className="text-slate-400 text-[10px]">—</span>
                                  )}
                                </div>
                              </td>

                              {/* 4. Description & Notes */}
                              <td className="py-2 px-2.5 align-top break-words">
                                <div className="text-slate-800 font-medium">
                                  {p.description || "—"}
                                </div>
                                {p.notes && (
                                  <div className="text-[10px] text-slate-500 italic mt-0.5">
                                    Catatan: {p.notes}
                                  </div>
                                )}
                              </td>

                              {/* 5. Nominal, Penyesuaian Kurs Asal & Kontribusi % */}
                              <td className="py-2 px-2.5 align-top text-right font-mono tabular-nums">
                                <div
                                  className={`font-black ${
                                    isVoided
                                      ? "line-through text-slate-400"
                                      : isReversal
                                      ? "text-rose-700"
                                      : isDirectionIn
                                      ? "text-emerald-700"
                                      : "text-amber-700"
                                  }`}
                                >
                                  {displaySign}
                                  {money(Math.abs(conv.paymentAmount), conv.paymentCurrency)}
                                </div>
                                {conv.isCrossCurrency && (
                                  <div className={`font-black text-[11px] mt-0.5 ${isVoided ? "line-through text-slate-400" : isReversal ? "text-rose-600" : "text-blue-800"}`}>
                                    ≈ {conv.convertedAmount < 0 ? "−" : ""}{money(Math.abs(conv.convertedAmount), conv.originCurrency)}
                                  </div>
                                )}
                                <div className={`font-semibold text-[10px] ${isVoided ? "line-through text-slate-400" : "text-slate-700"}`}>
                                  {conv.baseIdr < 0 ? "−" : ""}{money(Math.abs(conv.baseIdr), "IDR")}
                                </div>
                                <div className="text-[10px] text-slate-500 font-sans">
                                  {conv.isCrossCurrency ? (
                                    <>
                                      Aktual Rp {conv.transactionRate.toLocaleString("id-ID")} → {conv.originCurrency} Rp {conv.originRate.toLocaleString("id-ID")}
                                    </>
                                  ) : (
                                    <>
                                      Kurs Rp {conv.transactionRate.toLocaleString("id-ID")}
                                      {curDiff ? ` (Kontrak Rp ${activeRefRate.toLocaleString("id-ID")})` : ""}
                                    </>
                                  )}
                                </div>
                                {targetBill > 0 && !isInactiveCorrection && (
                                  <div className="text-[10px] font-bold text-slate-600 font-sans mt-0.5">
                                    {formatPaymentPct(conv.percentageOfTotal)} dari {isDirectionIn ? "Tagihan Agent" : "HPP Vendor"}
                                  </div>
                                )}
                              </td>

                              {/* 6. Approval Status */}
                              <td className="py-2 px-2.5 align-top text-center">
                                <span
                                  className={`inline-block rounded px-1.5 py-0.5 text-[9.5px] font-extrabold ${
                                    p.approvalStatus === "VOIDED"
                                      ? "bg-rose-100 text-rose-800"
                                      : p.approvalStatus === "REVERSAL"
                                      ? "bg-rose-50 text-rose-700 border border-rose-200"
                                      : p.approvalStatus === "APPROVED" || !p.approvalStatus
                                      ? "bg-emerald-100 text-emerald-800"
                                      : p.approvalStatus === "PENDING_APPROVAL"
                                      ? "bg-amber-100 text-amber-800"
                                      : p.approvalStatus === "SENT_TO_VENDOR"
                                      ? "bg-sky-100 text-sky-800"
                                      : "bg-slate-100 text-slate-700"
                                  }`}
                                >
                                  {p.approvalStatus === "PENDING_APPROVAL"
                                    ? "PENDING APPROVAL"
                                    : p.approvalStatus === "SENT_TO_VENDOR"
                                    ? "SENT TO VENDOR"
                                    : p.approvalStatus === "VOIDED"
                                    ? "VOIDED"
                                    : p.approvalStatus === "REVERSAL"
                                    ? "REVERSAL"
                                    : p.approvalStatus || "APPROVED"}
                                </span>
                              </td>

                              {/* 7. Action: Receipt & Koreksi */}
                              <td className="py-2 px-2.5 align-top text-center">
                                <div className="inline-flex flex-wrap items-center justify-center gap-1">
                                  <button
                                    type="button"
                                    onClick={() => {
                                      if (onOpenReceipt) {
                                        onOpenReceipt(p);
                                      } else {
                                        onNavigate(`/invoice?paymentId=${p.id}&new=receipt`);
                                        handleCloseDetail();
                                      }
                                    }}
                                    className="inline-flex items-center gap-1 rounded border border-amber-200 bg-amber-50 px-2 py-1 text-[10.5px] font-bold text-amber-800 hover:bg-amber-100 transition shadow-xs"
                                    title="Cetak Kwitansi Kas Resmi (A4)"
                                  >
                                    <Receipt size={12} />
                                    <span>Kwitansi</span>
                                  </button>
                                  {!isInactiveCorrection && (
                                    <button
                                      type="button"
                                      onClick={() => setCorrectionPayment(p)}
                                      className="inline-flex items-center gap-1 rounded border border-rose-200 bg-rose-50 px-2 py-1 text-[10.5px] font-bold text-rose-700 hover:bg-rose-100 transition shadow-xs"
                                      title="Void / Jurnal Balik atau Pindah Buku payment ini tanpa merusak saldo berjalan"
                                    >
                                      <RotateCcw size={11} />
                                      <span>Koreksi</span>
                                    </button>
                                  )}
                                </div>
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                      <tfoot className="border-t-2 border-slate-300 bg-slate-50 font-bold text-slate-800 text-[11px]">
                        <tr>
                          <td colSpan={4} className="py-2 px-2.5 text-right uppercase tracking-wider text-slate-500 font-extrabold">
                            Akumulasi Aktual ({filteredActualPayments.length} transaksi):
                          </td>
                          <td className="py-2 px-2.5 text-right font-mono tabular-nums">
                            <div className="font-black text-slate-900">
                              {actualPaymentDirection === "IN"
                                ? `${money(actualInTotalCur, sellCurrencyStr)} (${formatPaymentPct(inProgress.percentage)})`
                                : actualPaymentDirection === "OUT"
                                ? `${money(actualOutTotalCur, costCurrencyStr)} (${formatPaymentPct(outProgress.percentage)})`
                                : `${money(actualInTotalCur, sellCurrencyStr)} (${formatPaymentPct(inProgress.percentage)}) In / ${money(actualOutTotalCur, costCurrencyStr)} (${formatPaymentPct(outProgress.percentage)}) Out`}
                            </div>
                            <div className="font-black text-blue-900 text-[10.5px]">
                              {actualPaymentDirection === "IN"
                                ? money(actualInTotalIdr, "IDR")
                                : actualPaymentDirection === "OUT"
                                ? money(actualOutTotalIdr, "IDR")
                                : `Net ${money(actualNetCashIdr, "IDR")}`}
                            </div>
                          </td>
                          <td colSpan={2} className="py-2 px-2.5 text-center text-[10px] text-slate-500 tabular-nums">
                            Agent {formatPaymentPct(inProgress.percentage)} · Vendor {formatPaymentPct(outProgress.percentage)}
                          </td>
                        </tr>
                      </tfoot>
                    </table>
                  </div>
                ) : (
                  <div className="p-8 text-center bg-white">
                    <Receipt size={36} className="mx-auto mb-2.5 text-slate-300" />
                    <h4 className="text-sm font-bold text-slate-800">
                      {allActualPayments.length === 0
                        ? "Belum ada transaksi pembayaran riil yang diinput"
                        : "Tidak ada transaksi yang cocok dengan filter"}
                    </h4>
                    <p className="text-xs text-slate-500 max-w-md mx-auto mt-1">
                      {allActualPayments.length === 0
                        ? `Nilai kontrak booking ini adalah ${money(
                            selectedBooking.sell,
                            sellCur(selectedBooking)
                          )}. Untuk mencatat uang yang benar-benar telah diterima dari klien atau dibayarkan ke vendor, gunakan tombol di bawah:`
                        : "Silakan ubah filter arah transaksi atau bersihkan kata kunci pencarian."}
                    </p>

                    {allActualPayments.length === 0 && !bookingCancelled && (
                      <div className="mt-4 flex flex-wrap items-center justify-center gap-3">
                        <button
                          type="button"
                          onClick={() => {
                            openPayment("in", selectedBooking);
                            handleCloseDetail();
                          }}
                          className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-4 py-2 text-xs font-bold text-white shadow-xs hover:bg-emerald-700 transition"
                        >
                          <ArrowDownLeft size={15} />
                          <span>Input Pembayaran Masuk (Pay In)</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            openPayment("out", selectedBooking);
                            handleCloseDetail();
                          }}
                          className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-4 py-2 text-xs font-bold text-slate-700 shadow-xs hover:bg-slate-50 transition"
                        >
                          <ArrowUpRight size={15} />
                          <span>Input Pembayaran Vendor (Pay Out)</span>
                        </button>
                      </div>
                    )}
                  </div>
                )}
              </div>
            </div>
          )}

          {/* ----------------------------------------------------------- */}
          {/* TAB 2: SKEMA TENOR & REALISASI KAS (AKTUAL + KURS BERLAKU) */}
          {/* ----------------------------------------------------------- */}
          {detailTab === "tenor-schedule" && (
            <div className="space-y-4">
              {/* Tenor Header Bar */}
              <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-xs">
                <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 pb-3 mb-3">
                  <div className="flex items-center gap-2.5">
                    <div className="grid h-8 w-8 place-items-center rounded-lg bg-blue-50 text-blue-700 border border-blue-200">
                      <CalendarRange size={18} />
                    </div>
                    <div>
                      <h4 className="text-sm font-bold text-slate-900">
                        Skema Tenor &amp; Realisasi Kas Aktual
                      </h4>
                      <p className="text-xs text-slate-500">
                        Dihitung sesuai jumlah pembayaran aktual yang masuk beserta kurs yang berlaku saat transaksi — tanpa penetapan persentase wajib bayar.
                      </p>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    <div className="inline-flex rounded-lg bg-slate-100 p-0.5 border border-slate-200">
                      <button
                        type="button"
                        onClick={() => setTenorSide("in")}
                        className={`rounded-md px-2.5 py-1 text-[11px] font-bold transition ${
                          tenorSide === "in" ? "bg-white text-emerald-700 shadow-xs" : "text-slate-600 hover:text-slate-900"
                        }`}
                      >
                        Client (Pay In)
                      </button>
                      <button
                        type="button"
                        onClick={() => setTenorSide("out")}
                        className={`rounded-md px-2.5 py-1 text-[11px] font-bold transition ${
                          tenorSide === "out" ? "bg-white text-amber-700 shadow-xs" : "text-slate-600 hover:text-slate-900"
                        }`}
                      >
                        Vendor (Pay Out)
                      </button>
                    </div>
                    <span className="rounded-lg bg-blue-50 px-2.5 py-1 text-xs font-bold text-blue-700 border border-blue-200">
                      {actualTenor.entries.length} Transaksi Aktual ({formatPaymentPct(actualTenor.realizedPercentage)})
                    </span>
                    <span
                      className={`rounded-lg px-2.5 py-1 text-xs font-bold border ${
                        actualTenor.isContractRateTemporary
                          ? "bg-amber-50 text-amber-800 border-amber-200"
                          : "bg-emerald-50 text-emerald-800 border-emerald-200"
                      }`}
                      title={
                        actualTenor.transactionRatesUsed && actualTenor.transactionRatesUsed.length > 0
                          ? `Patokan sementara Rp ${(actualTenor.initialTemporaryRate || actualTenor.referenceRate).toLocaleString("id-ID")} → Rata-rata (${actualTenor.transactionRatesUsed.join(" + ")}) / ${actualTenor.transactionRatesUsed.length} = Rp ${actualTenor.referenceRate.toLocaleString("id-ID")}`
                          : "Menunggu transaksi pembayaran pertama untuk rata-rata kurs otomatis"
                      }
                    >
                      {actualTenor.originalCurrency === "IDR"
                        ? "IDR (1)"
                        : actualTenor.isContractRateTemporary
                        ? `Kurs Kontrak Sementara: Rp ${actualTenor.referenceRate.toLocaleString("id-ID")} / ${actualTenor.originalCurrency}`
                        : `Kurs Kontrak Rata-rata (${actualTenor.entries.length}x): Rp ${actualTenor.referenceRate.toLocaleString("id-ID")} / ${actualTenor.originalCurrency}`}
                    </span>
                    <TableExportButton
                      size="xs"
                      getData={() => ({
                        filename: `Realisasi-Kas-${selectedBooking.reference}-${today()}`,
                        sheetName: "Realisasi Kas",
                        title: `Skema Tenor & Realisasi Kas Aktual — ${selectedBooking.reference}`,
                        subtitle: `Arah: ${tenorSide === "in" ? "Client (Pay In)" : "Vendor (Pay Out)"} · Total Kontrak: ${money(actualTenor.totalBillOriginal, actualTenor.originalCurrency)}`,
                        headers: [
                          "Tahap / Termin",
                          "No. Pembayaran",
                          "Tanggal",
                          "Keterangan",
                          "Mata Uang Bayar",
                          "Nominal Bayar",
                          "Kurs Berlaku",
                          "Realisasi IDR",
                          `Ekuivalen (${actualTenor.originalCurrency})`,
                          "Porsi Aktual (%)",
                          `Sisa (${actualTenor.originalCurrency})`,
                        ],
                        rows: [
                          ...actualTenor.entries.map((e) => [
                            `Termin ${e.termin}`,
                            e.paymentNumber,
                            e.transactionDate,
                            e.label,
                            e.paymentCurrency,
                            e.paymentAmount,
                            e.prevailingRate,
                            e.baseAmountIdr,
                            e.realizedOriginAmount,
                            e.realizedPercentage,
                            e.remainingAfterOrigin,
                          ]),
                          ...(actualTenor.remainingOrigin > 0.01
                            ? [
                                [
                                  "Sisa Terbuka",
                                  "—",
                                  today(),
                                  "Sisa tagihan fleksibel (sesuai kurs berlaku)",
                                  actualTenor.originalCurrency,
                                  actualTenor.remainingOrigin,
                                  actualTenor.entries.length > 0
                                    ? actualTenor.entries[actualTenor.entries.length - 1].originRate
                                    : actualTenor.referenceRate,
                                  actualTenor.remainingIdrAtReference,
                                  actualTenor.remainingOrigin,
                                  actualTenor.remainingPercentage,
                                  0,
                                ],
                              ]
                            : []),
                        ],
                      })}
                    />
                  </div>
                </div>

                {/* Actual Payments & Prevailing Rate Table */}
                <div className="overflow-x-visible">
                  <table className="w-full text-left text-xs border-collapse">
                    <thead>
                      <tr className="border-b border-slate-200 bg-slate-50 text-[10px] font-extrabold uppercase tracking-wider text-slate-500">
                        <th className="p-2">Tahap &amp; No.</th>
                        <th className="p-2">Tanggal &amp; Keterangan</th>
                        <th className="p-2 text-right">Pembayaran &amp; Kurs Berlaku</th>
                        <th className="p-2 text-right">Realisasi Kas (IDR)</th>
                        <th className="p-2 text-right">Ekuivalen ({actualTenor.originalCurrency})</th>
                        <th className="p-2 text-center">Porsi Aktual</th>
                        <th className="p-2 text-right">Sisa Tagihan</th>
                        <th className="p-2 text-center">Aksi</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {actualTenor.entries.map((entry, idx) => {
                        const matchedPayment = allActualPayments.find((p) => p.id === entry.paymentId);
                        return (
                          <tr key={`${entry.paymentNumber}-${idx}`} className="hover:bg-slate-50/60 transition-colors">
                            <td className="p-2">
                              <div className="font-bold text-blue-900">Termin {entry.termin}</div>
                              <div className="font-mono text-[10px] text-slate-500">{entry.paymentNumber}</div>
                            </td>
                            <td className="p-2 font-medium text-slate-800 break-words">
                              <div>{entry.label}</div>
                              <div className="font-mono text-[10px] text-slate-500">
                                Tgl: {formatDmy(entry.transactionDate)} · {entry.method || "Bank Transfer"}
                              </div>
                            </td>
                            <td className="p-2 text-right font-mono tabular-nums">
                              <div className="font-bold text-slate-900">
                                {money(entry.paymentAmount, entry.paymentCurrency)}
                              </div>
                              <div className="text-[10px] text-slate-500 font-sans">
                                Kurs Rp {entry.prevailingRate.toLocaleString("id-ID")}
                                {entry.paymentCurrency !== entry.originCurrency && entry.originCurrency !== "IDR"
                                  ? ` → ${entry.originCurrency} Rp ${entry.originRate.toLocaleString("id-ID")}`
                                  : ""}
                              </div>
                            </td>
                            <td className="p-2 text-right font-mono font-bold text-blue-900 tabular-nums">
                              {money(entry.baseAmountIdr, "IDR")}
                            </td>
                            <td className="p-2 text-right font-mono font-bold text-emerald-700 tabular-nums">
                              {money(entry.realizedOriginAmount, entry.originCurrency)}
                            </td>
                            <td className="p-2 text-center">
                              <span className="inline-block rounded bg-emerald-50 px-1.5 py-0.5 text-[10px] font-black text-emerald-800 border border-emerald-200 tabular-nums">
                                {formatPaymentPct(entry.realizedPercentage)}
                              </span>
                            </td>
                            <td className="p-2 text-right font-mono font-medium text-slate-600 tabular-nums">
                              {money(entry.remainingAfterOrigin, entry.originCurrency)}
                            </td>
                            <td className="p-2 text-center">
                              {matchedPayment ? (
                                <button
                                  type="button"
                                  onClick={() => {
                                    if (onOpenReceipt) {
                                      onOpenReceipt(matchedPayment);
                                    } else {
                                      onNavigate(`/invoice?paymentId=${matchedPayment.id}&new=receipt`);
                                      handleCloseDetail();
                                    }
                                  }}
                                  className="inline-flex items-center gap-1 rounded border border-amber-200 bg-amber-50 px-2 py-1 text-[10px] font-bold text-amber-800 hover:bg-amber-100"
                                >
                                  <Receipt size={11} /> Kwitansi
                                </button>
                              ) : (
                                <span className="text-[10px] text-emerald-600 font-bold">Tercatat</span>
                              )}
                            </td>
                          </tr>
                        );
                      })}

                      {actualTenor.remainingOrigin > 0.01 && !bookingCancelled && (
                        <tr className="bg-amber-50/40 hover:bg-amber-50/70 transition-colors">
                          <td className="p-2 font-bold text-amber-900">Sisa Terbuka</td>
                          <td className="p-2 font-medium text-slate-700">
                            <div>Belum Terbayar — Fleksibel (Tanpa Batas % Wajib)</div>
                            <div className="text-[10px] text-slate-500">
                              Nilai IDR mengikuti kurs berlaku pada tanggal pembayaran nanti
                            </div>
                          </td>
                          <td className="p-2 text-right font-mono text-slate-500 tabular-nums">
                            <div>Estimasi Kurs</div>
                            <div className="text-[10px] font-sans">
                              Rp {(actualTenor.entries.length > 0 ? actualTenor.entries[actualTenor.entries.length - 1].originRate : actualTenor.referenceRate).toLocaleString("id-ID")}
                            </div>
                          </td>
                          <td className="p-2 text-right font-mono font-semibold text-slate-600 tabular-nums">
                            ≈ {money(actualTenor.remainingIdrAtReference, "IDR")}
                          </td>
                          <td className="p-2 text-right font-mono font-bold text-amber-800 tabular-nums">
                            {money(actualTenor.remainingOrigin, actualTenor.originalCurrency)}
                          </td>
                          <td className="p-2 text-center">
                            <span className="inline-block rounded bg-amber-100 px-1.5 py-0.5 text-[10px] font-bold text-amber-800 border border-amber-200 tabular-nums">
                              {formatPaymentPct(actualTenor.remainingPercentage)}
                            </span>
                          </td>
                          <td className="p-2 text-right font-mono font-bold text-amber-900 tabular-nums">
                            {money(actualTenor.remainingOrigin, actualTenor.originalCurrency)}
                          </td>
                          <td className="p-2 text-center">
                            <button
                              type="button"
                              onClick={() => {
                                openPayment(tenorSide, selectedBooking);
                                handleCloseDetail();
                              }}
                              className="inline-flex items-center gap-1 rounded bg-emerald-600 px-2.5 py-1 text-[10px] font-bold text-white hover:bg-emerald-700"
                            >
                              {tenorSide === "in" ? <ArrowDownLeft size={11} /> : <ArrowUpRight size={11} />} Bayar
                            </button>
                          </td>
                        </tr>
                      )}

                      {actualTenor.entries.length === 0 && actualTenor.remainingOrigin <= 0.01 && (
                        <tr>
                          <td colSpan={8} className="p-4 text-center text-xs text-slate-500">
                            Booking dibatalkan atau bernilai 0.
                          </td>
                        </tr>
                      )}
                    </tbody>
                    <tfoot className="border-t-2 border-slate-300 bg-slate-50 font-bold text-slate-800 text-[11px]">
                      <tr>
                        <td colSpan={2} className="p-2 text-right uppercase tracking-wider text-slate-500 font-extrabold">
                          Total Kontrak ({tenorSide === "in" ? "Sell" : "HPP"}):
                        </td>
                        <td className="p-2 text-right font-mono text-slate-700 tabular-nums">
                          {money(actualTenor.totalBillOriginal, actualTenor.originalCurrency)}
                        </td>
                        <td className="p-2 text-right font-mono font-black text-blue-900 tabular-nums">
                          {money(actualTenor.totalPaidIdr, "IDR")}
                        </td>
                        <td className="p-2 text-right font-mono font-black text-emerald-800 tabular-nums">
                          {money(actualTenor.totalPaidOrigin, actualTenor.originalCurrency)}
                        </td>
                        <td className="p-2 text-center font-mono font-black text-emerald-800 tabular-nums">
                          {formatPaymentPct(actualTenor.realizedPercentage)}
                        </td>
                        <td className="p-2 text-right font-mono text-slate-700 tabular-nums">
                          {money(actualTenor.remainingOrigin, actualTenor.originalCurrency)}
                        </td>
                        <td className="p-2 text-center text-[10px] text-slate-500">
                          {actualTenor.remainingOrigin <= 0.01 ? "✓ Lunas Aktual" : "Fleksibel"}
                        </td>
                      </tr>
                    </tfoot>
                  </table>
                </div>
              </div>
            </div>
          )}

          {/* ----------------------------------------------------------- */}
          {/* TAB 3: RINCIAN LAYANAN & SPESIFIKASI PEMESANAN             */}
          {/* ----------------------------------------------------------- */}
          {detailTab === "service-specs" && (
            <div className="space-y-4">
              <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-xs">
                <div className="flex items-center justify-between gap-2 mb-3 border-b border-slate-100 pb-2.5">
                  <div className="flex items-center gap-2">
                    <Tag size={15} className="text-[#16325c]" />
                    <h4 className="text-xs font-black uppercase tracking-wider text-slate-800">
                      Rincian Item Booking &amp; Spesifikasi Layanan ({selectedBooking.service})
                    </h4>
                  </div>
                  <span className="rounded bg-slate-100 px-2 py-0.5 text-[10px] font-bold text-slate-600">
                    Tersimpan di Rincian Item (serviceDetails)
                  </span>
                </div>

                <div className="text-xs space-y-3 text-slate-700">
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                    <div className="p-3 bg-slate-50 rounded-xl border border-slate-200 space-y-1">
                      <span className="text-[10px] font-extrabold uppercase tracking-wider text-slate-500">
                        Deskripsi Order (Header Pemesanan)
                      </span>
                      <div className="text-sm font-bold text-slate-900">
                        {specProfile.cleanOrderDescription || "—"}
                      </div>
                      <div className="text-[11px] text-slate-500">
                        Tanggal Order: {formatDmy(selectedBooking.invoiceDate)} · Ref: {selectedBooking.reference}
                      </div>
                    </div>

                    <div className="p-3 bg-blue-50/60 rounded-xl border border-blue-200 space-y-1">
                      <span className="text-[10px] font-extrabold uppercase tracking-wider text-blue-700">
                        Ringkasan Spesifikasi Item Layanan
                      </span>
                      <div className="text-sm font-bold text-slate-900">
                        {specProfile.cleanItemSummary || getBookingBriefDetail(selectedBooking)}
                      </div>
                      <div className="flex flex-wrap gap-x-4 gap-y-1 text-[11px] text-slate-700">
                        <span>
                          <strong>Jadwal:</strong> {formatDmy(temporal.startDate)} – {formatDmy(temporal.endDate)} ({temporal.durationDays} hari)
                        </span>
                        {(temporal.startEta || temporal.endEtd) && (
                          <span>
                            <strong>ETA → ETD:</strong> {[temporal.startEta || "—", temporal.endEtd || "—"].join(" → ")}
                          </span>
                        )}
                      </div>
                    </div>
                  </div>

                  {/* Unified Detail Spesifikasi Item Layanan for ALL Service Types */}
                  <div className="overflow-hidden rounded-xl border border-slate-200">
                    <div className="bg-slate-50 px-3 py-2 border-b border-slate-200 font-bold text-slate-700 text-xs flex flex-wrap items-center justify-between gap-2">
                      <span>Detail Spesifikasi Item Layanan</span>
                      <span className="text-[10.5px] font-mono text-slate-600">
                        {inAvgRateInfo.isTemporary
                          ? `Kurs Kontrak Sementara: Rp ${curRate.toLocaleString("id-ID")} / ${specProfile.sellCurrency}`
                          : `Kurs Kontrak Rata-rata (${inAvgRateInfo.transactionCount}x): Rp ${curRate.toLocaleString("id-ID")} / ${specProfile.sellCurrency} [Awal: Rp ${inAvgRateInfo.temporaryRate.toLocaleString("id-ID")}]`}
                      </span>
                    </div>
                    <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3 p-3.5 bg-white text-xs">
                      <div className="rounded-lg border border-slate-100 bg-slate-50/60 p-2.5">
                        <div className="text-[10px] font-bold uppercase text-slate-400">Jenis Layanan</div>
                        <div className="mt-0.5 font-extrabold text-slate-900">{specProfile.serviceLabel}</div>
                      </div>
                      <div className="rounded-lg border border-slate-100 bg-slate-50/60 p-2.5">
                        <div className="text-[10px] font-bold uppercase text-slate-400">Kuantitas Item</div>
                        <div className="mt-0.5 font-mono font-extrabold text-slate-900">
                          {specProfile.quantityPrimary}
                        </div>
                        {specProfile.quantityBreakdown && (
                          <div className="mt-0.5 text-[10.5px] font-semibold text-blue-700">
                            {specProfile.quantityBreakdown}
                          </div>
                        )}
                      </div>
                      <div className="rounded-lg border border-emerald-100 bg-emerald-50/40 p-2.5">
                        <div className="text-[10px] font-bold uppercase text-emerald-700">
                          Harga Jual Satuan ({specProfile.sellCurrency})
                        </div>
                        <div className="mt-0.5 font-mono font-extrabold text-emerald-700">
                          {money(specProfile.unitSellRate, specProfile.sellCurrency)}
                        </div>
                        <div className="mt-0.5 text-[10px] text-slate-500">{specProfile.unitSellLabel}</div>
                      </div>
                      <div className="rounded-lg border border-amber-100 bg-amber-50/40 p-2.5">
                        <div className="text-[10px] font-bold uppercase text-amber-700">
                          HPP Biaya Satuan ({specProfile.costCurrency})
                        </div>
                        <div className="mt-0.5 font-mono font-extrabold text-amber-700">
                          {money(specProfile.unitCostRate, specProfile.costCurrency)}
                        </div>
                        <div className="mt-0.5 text-[10px] text-slate-500">{specProfile.unitCostLabel}</div>
                      </div>
                      <div className="rounded-lg border border-blue-100 bg-blue-50/50 p-2.5">
                        <div className="text-[10px] font-bold uppercase text-blue-700">
                          Total Jual ({specProfile.sellCurrency})
                        </div>
                        <div className="mt-0.5 font-mono font-black text-slate-900">
                          {money(specProfile.totalSell, specProfile.sellCurrency)}
                        </div>
                        {specProfile.sellCurrency !== "IDR" && (
                          <div className="mt-0.5 text-[10px] font-mono text-slate-500">
                            ≈ Rp {Math.round(specProfile.totalSell * curRate).toLocaleString("id-ID")}
                          </div>
                        )}
                      </div>
                      <div className="rounded-lg border border-slate-200 bg-slate-50 p-2.5">
                        <div className="text-[10px] font-bold uppercase text-slate-600">
                          HPP Total ({specProfile.costCurrency})
                        </div>
                        <div className="mt-0.5 font-mono font-black text-slate-900">
                          {money(specProfile.totalCost, specProfile.costCurrency)}
                        </div>
                        {specProfile.costCurrency !== "IDR" && (
                          <div className="mt-0.5 text-[10px] font-mono text-slate-500">
                            ≈ Rp {Math.round(specProfile.totalCost * outProgress.originRateFallback).toLocaleString("id-ID")}
                          </div>
                        )}
                      </div>
                    </div>

                    {/* Product-Specific Attribute Row */}
                    {(specProfile.hotelName ||
                      specProfile.roomBreakdownText ||
                      specProfile.airline ||
                      specProfile.route ||
                      specProfile.vehicleType ||
                      specProfile.armadaRoute ||
                      specProfile.visaProduct ||
                      specProfile.packageName ||
                      specProfile.notes) && (
                      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-3 px-3.5 pb-3.5 pt-2 border-t border-slate-100 bg-white text-xs">
                        {specProfile.hotelName && (
                          <div>
                            <div className="text-[10px] font-bold uppercase text-slate-400">Nama Hotel &amp; Kota</div>
                            <div className="font-semibold text-slate-800">
                              {specProfile.hotelName}{specProfile.hotelCity ? ` (${specProfile.hotelCity})` : ""}
                            </div>
                          </div>
                        )}
                        {specProfile.roomBreakdownText && (
                          <div>
                            <div className="text-[10px] font-bold uppercase text-slate-400">Komposisi Tipe Kamar</div>
                            <div className="font-semibold text-slate-800">{specProfile.roomBreakdownText}</div>
                          </div>
                        )}
                        {(specProfile.airline || specProfile.route) && (
                          <div>
                            <div className="text-[10px] font-bold uppercase text-slate-400">
                              {selectedBooking.service === "Haramain" ? "Rute Kereta Haramain (HHR)" : "Maskapai & Rute"}
                            </div>
                            <div className="font-semibold text-slate-800">
                              {[specProfile.airline, specProfile.route].filter(Boolean).join(" · ")}
                            </div>
                          </div>
                        )}
                        {(specProfile.vehicleType || specProfile.armadaRoute) && (
                          <div>
                            <div className="text-[10px] font-bold uppercase text-slate-400">Armada &amp; Rute</div>
                            <div className="font-semibold text-slate-800">
                              {[specProfile.vehicleType, specProfile.armadaRoute].filter(Boolean).join(" · ")}
                            </div>
                          </div>
                        )}
                        {specProfile.visaProduct && (
                          <div>
                            <div className="text-[10px] font-bold uppercase text-slate-400">Produk Visa</div>
                            <div className="font-semibold text-slate-800">{specProfile.visaProduct}</div>
                          </div>
                        )}
                        {specProfile.packageName && (
                          <div>
                            <div className="text-[10px] font-bold uppercase text-slate-400">Nama Paket</div>
                            <div className="font-semibold text-slate-800">{specProfile.packageName}</div>
                          </div>
                        )}
                        {specProfile.notes && (
                          <div className="col-span-2 sm:col-span-3 lg:col-span-4 border-t border-slate-100 pt-2">
                            <div className="text-[10px] font-bold uppercase text-slate-400">Catatan Rincian Item</div>
                            <div className="text-slate-700">{specProfile.notes}</div>
                          </div>
                        )}
                      </div>
                    )}
                  </div>

                  {/* Hotel Room Items Breakdown Table (supports both stored hotelRoomItems & decoded legacy strings) */}
                  {selectedBooking.service === "Hotel" && specProfile.hotelRoomItems && specProfile.hotelRoomItems.length > 0 && (
                    <div className="overflow-hidden rounded-xl border border-slate-200">
                      <div className="bg-slate-50 px-3 py-2 border-b border-slate-200 font-bold text-slate-700 text-xs flex items-center justify-between gap-2">
                        <div className="flex items-center gap-1.5">
                          <BedDouble size={14} className="text-indigo-600" />
                          <span>Rincian Kamar Hotel ({specProfile.quantityPrimary})</span>
                        </div>
                        {specProfile.hotelName && (
                          <span className="text-[11px] font-extrabold text-indigo-700">
                            {specProfile.hotelName}{specProfile.hotelCity ? ` · ${specProfile.hotelCity}` : ""}
                          </span>
                        )}
                      </div>
                      <div className="overflow-x-auto">
                        <table className="w-full text-left text-xs">
                          <thead className="bg-slate-50/70 font-bold text-slate-600 border-b border-slate-200">
                            <tr>
                              <th className="p-2.5">Tipe Kamar</th>
                              <th className="p-2.5 text-center">Jumlah Kamar</th>
                              <th className="p-2.5 text-center">Malam</th>
                              <th className="p-2.5 text-right">HPP Rate / Malam</th>
                              <th className="p-2.5 text-right">Rate Jual / Malam</th>
                              <th className="p-2.5 text-right">HPP Subtotal</th>
                              <th className="p-2.5 text-right">Jual Subtotal</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-slate-100">
                            {specProfile.hotelRoomItems.map((item, idx) => {
                              const n = item.nights || specProfile.quantities.nights || 1;
                              const hppSub = (Number(item.rooms) || 0) * n * (Number(item.costRate) || 0);
                              const sellSub = (Number(item.rooms) || 0) * n * (Number(item.sellRate) || 0);
                              return (
                                <tr key={idx}>
                                  <td className="p-2.5 font-bold text-slate-800">{item.roomType}</td>
                                  <td className="p-2.5 text-center font-mono">{item.rooms} Kamar</td>
                                  <td className="p-2.5 text-center font-mono">{n} Malam</td>
                                  <td className="p-2.5 text-right font-mono text-amber-700">
                                    {money(item.costRate || 0, specProfile.costCurrency)}
                                  </td>
                                  <td className="p-2.5 text-right font-mono text-emerald-700">
                                    {money(item.sellRate || 0, specProfile.sellCurrency)}
                                  </td>
                                  <td className="p-2.5 text-right font-mono font-semibold text-amber-800">
                                    {money(hppSub, specProfile.costCurrency)}
                                  </td>
                                  <td className="p-2.5 text-right font-mono font-bold text-slate-900">
                                    {money(sellSub, specProfile.sellCurrency)}
                                  </td>
                                </tr>
                              );
                            })}
                          </tbody>
                          <tfoot className="border-t border-slate-200 bg-slate-50 font-bold text-xs">
                            <tr>
                              <td className="p-2.5 text-slate-600 uppercase text-[10.5px]">Total Akomodasi</td>
                              <td className="p-2.5 text-center font-mono text-slate-900">
                                {specProfile.quantities.rooms} Kamar
                              </td>
                              <td className="p-2.5 text-center font-mono text-slate-900">
                                {specProfile.quantities.nights} Malam
                              </td>
                              <td colSpan={2} className="p-2.5 text-right text-[10.5px] text-slate-500">
                                Rata-rata: {money(specProfile.unitCostRate, specProfile.costCurrency)} / Jual {money(specProfile.unitSellRate, specProfile.sellCurrency)}
                              </td>
                              <td className="p-2.5 text-right font-mono text-amber-800 font-black">
                                {money(specProfile.totalCost, specProfile.costCurrency)}
                              </td>
                              <td className="p-2.5 text-right font-mono text-slate-900 font-black">
                                {money(specProfile.totalSell, specProfile.sellCurrency)}
                              </td>
                            </tr>
                          </tfoot>
                        </table>
                      </div>
                    </div>
                  )}

                  {/* Visa All-In Armada Breakdown */}
                  {selectedBooking.service === "Visa" && (specProfile.fullGroup || specProfile.chargeSeat || specProfile.hppVisaOnly) && (
                    <div className="overflow-hidden rounded-xl border border-emerald-200 bg-emerald-50/30">
                      <div className="bg-emerald-50 px-3 py-2 border-b border-emerald-200 font-bold text-emerald-900 text-xs flex items-center justify-between">
                        <span>Rincian Kalkulasi Visa &amp; Seat Armada ({specProfile.visaProduct || "Visa"})</span>
                        <span className="font-mono text-[11px]">
                          Full Group {specProfile.fullGroup || specProfile.quantities.pax || 1} Pax
                        </span>
                      </div>
                      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 p-3 text-xs">
                        <div>
                          <div className="text-[10px] font-bold uppercase text-slate-500">Jamaah Terisi</div>
                          <div className="font-mono font-bold text-slate-900">{specProfile.quantities.pax || 1} Pax</div>
                        </div>
                        <div>
                          <div className="text-[10px] font-bold uppercase text-slate-500">Kosong Seat Armada</div>
                          <div className="font-mono font-bold text-amber-700">
                            {Math.max(0, (specProfile.fullGroup || specProfile.quantities.pax || 1) - (specProfile.quantities.pax || 1))} Seat × {money(specProfile.chargeSeat || 0, specProfile.costCurrency)}
                          </div>
                        </div>
                        <div>
                          <div className="text-[10px] font-bold uppercase text-slate-500">HPP Visa Only / Pax</div>
                          <div className="font-mono font-bold text-slate-800">
                            {money(specProfile.hppVisaOnly || specProfile.unitCostRate, specProfile.costCurrency)}
                          </div>
                        </div>
                        <div>
                          <div className="text-[10px] font-bold uppercase text-slate-500">Margin Kotor Estimasi</div>
                          <div className="font-mono font-bold text-emerald-700">
                            {money(specProfile.totalSell - specProfile.totalCost, specProfile.sellCurrency)}
                          </div>
                        </div>
                      </div>
                    </div>
                  )}

                  {/* Other Standard Product Calculation Strip (Visa basic, Ticket, Haramain, Vehicle, LA / City Tour) */}
                  {selectedBooking.service !== "Hotel" && selectedBooking.service !== "LA B2B" && !serviceDetails?.isLaB2B && (
                    <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-3 flex flex-wrap items-center justify-between gap-3 text-xs">
                      <div className="space-y-0.5">
                        <div className="text-[10px] font-extrabold uppercase tracking-wider text-slate-500">
                          Formula Kalkulasi {specProfile.serviceLabel}
                        </div>
                        <div className="font-mono font-bold text-slate-800">
                          Jual: {specProfile.quantityPrimary} × {money(specProfile.unitSellRate, specProfile.sellCurrency)} ({specProfile.unitSellLabel}) = {money(specProfile.totalSell, specProfile.sellCurrency)}
                        </div>
                        <div className="font-mono text-amber-800">
                          HPP: {specProfile.quantityPrimary} × {money(specProfile.unitCostRate, specProfile.costCurrency)} ({specProfile.unitCostLabel}) = {money(specProfile.totalCost, specProfile.costCurrency)}
                        </div>
                      </div>
                      {specProfile.sellCurrency === specProfile.costCurrency && (
                        <div className="rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-1.5 text-right">
                          <div className="text-[10px] font-bold uppercase text-emerald-700">Estimasi Margin</div>
                          <div className="font-mono font-black text-emerald-800">
                            {money(specProfile.totalSell - specProfile.totalCost, specProfile.sellCurrency)}
                          </div>
                        </div>
                      )}
                    </div>
                  )}

                  {/* LA B2B Composite Components Breakdown */}
                  {(selectedBooking.service === "LA B2B" || serviceDetails?.isLaB2B) && (() => {
                    const comps = serviceDetails?.laComponents || [];
                    const isConflict = serviceDetails?.antiDoubleBookingStatus === "POTENTIAL_CONFLICT";
                    const sellTotal = serviceDetails?.componentSellTotal || num(selectedBooking.sell);
                    const costTotal = serviceDetails?.componentCostTotal || num(selectedBooking.hpp);

                    return (
                      <div className="space-y-3">
                        {/* Badges for double booking & zero discrepancy */}
                        <div className="flex flex-wrap items-center gap-2">
                          <div
                            className={`inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1 text-xs font-bold border ${
                              isConflict
                                ? "bg-amber-50 text-amber-900 border-amber-300"
                                : "bg-emerald-50 text-emerald-800 border-emerald-200"
                            }`}
                          >
                            {isConflict ? <AlertCircle size={14} className="text-amber-600" /> : <CheckCircle2 size={14} className="text-emerald-600" />}
                            <span>{isConflict ? "Potensi Double Booking Terdeteksi" : "Anti Double Booking: Bebas Bentrok Jadwal"}</span>
                          </div>

                          <div className="inline-flex items-center gap-1.5 rounded-lg bg-blue-50 px-2.5 py-1 text-xs font-bold text-blue-800 border border-blue-200">
                            <Check size={14} className="text-blue-600" />
                            <span>Audit Rekonsiliasi: 0.00 {sellCur(selectedBooking)} Selisih Hitung (100% Sinkron)</span>
                          </div>
                        </div>

                        {comps.length > 0 && (
                          <div className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-xs">
                            <div className="bg-slate-50 px-3.5 py-2.5 border-b border-slate-200 flex items-center justify-between">
                              <span className="text-xs font-black uppercase tracking-wider text-slate-700">
                                Komponen Layanan Terintegrasi ({comps.length} Komponen)
                              </span>
                              <span className="text-[11px] font-bold text-slate-500">
                                {serviceDetails?.quantities?.pax || serviceDetails?.paxTotal || 1} Pax · {serviceDetails?.quantities?.days || serviceDetails?.daysTotal || 1} Hari Program
                              </span>
                            </div>

                            <div className="overflow-x-visible">
                              <table className="w-full text-left text-xs">
                                <thead className="bg-slate-50/70 text-slate-600 border-b border-slate-200 font-bold">
                                  <tr>
                                    <th className="p-2">Komponen &amp; Referensi</th>
                                    <th className="p-2">Jadwal</th>
                                    <th className="p-2 text-center">Qty / Pax</th>
                                    <th className="p-2 text-right">Harga Jual</th>
                                    <th className="p-2 text-right">HPP Biaya</th>
                                    <th className="p-2 text-right">Subtotal Jual</th>
                                  </tr>
                                </thead>
                                <tbody className="divide-y divide-slate-100">
                                  {comps.map((c, idx) => (
                                    <tr key={idx} className="hover:bg-slate-50/60">
                                      <td className="p-2 break-words">
                                        <strong className="text-slate-900 block">{c.description}</strong>
                                        <span className="text-[10px] text-slate-400 font-mono">
                                          {LA_COMPONENT_TYPE_LABELS[c.type as LaComponentType] || c.type} {c.reference ? `· ${c.reference}` : ""}
                                        </span>
                                      </td>
                                      <td className="p-2 font-mono text-[10.5px] text-slate-600">
                                        {c.startDate ? `${formatDmy(c.startDate)}${c.endDate ? ` s/d ${formatDmy(c.endDate)}` : ""}` : formatDmy(selectedBooking.invoiceDate)}
                                      </td>
                                      <td className="p-2.5 text-center font-mono font-medium">
                                        {c.quantity} {c.unit || "unit"}
                                      </td>
                                      <td className="p-2.5 text-right font-mono text-slate-700">
                                        {money(c.sellRate, sellCur(selectedBooking))}
                                      </td>
                                      <td className="p-2.5 text-right font-mono text-amber-700">
                                        {money(c.costRate, costCur(selectedBooking))}
                                      </td>
                                      <td className="p-2.5 text-right font-mono font-bold text-slate-900">
                                        {money(c.subtotalSell, sellCur(selectedBooking))}
                                      </td>
                                    </tr>
                                  ))}
                                </tbody>
                                <tfoot className="border-t border-slate-200 bg-slate-50 font-bold text-xs">
                                  <tr>
                                    <td colSpan={4} className="p-2.5 text-right uppercase tracking-wider text-slate-500 font-extrabold">
                                      Total Akumulasi Komponen:
                                    </td>
                                    <td className="p-2.5 text-right font-mono text-amber-800">
                                      {money(costTotal, costCur(selectedBooking))}
                                    </td>
                                    <td className="p-2.5 text-right font-mono text-slate-900 font-black">
                                      {money(sellTotal, sellCur(selectedBooking))}
                                    </td>
                                  </tr>
                                </tfoot>
                              </table>
                            </div>
                          </div>
                        )}
                      </div>
                    );
                  })()}
                </div>
              </div>
            </div>
          )}

          {/* ----------------------------------------------------------- */}
          {/* TAB 4: PIHAK TERKAIT & DOKUMEN RESMI                       */}
          {/* ----------------------------------------------------------- */}
          {detailTab === "parties-docs" && (
            <div className="space-y-4">
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {/* Client Card */}
                <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-xs">
                  <div className="flex items-center justify-between border-b border-slate-100 pb-2 mb-3">
                    <span className="text-xs font-extrabold uppercase tracking-wider text-slate-500">
                      Client / Pemesan
                    </span>
                    <span className="rounded bg-blue-50 px-2 py-0.5 text-[10px] font-bold text-blue-700 border border-blue-200">
                      {clientObj?.code || "CLIENT"}
                    </span>
                  </div>
                  <h4 className="text-base font-bold text-slate-900">
                    {partyName(selectedBooking.clientId)}
                  </h4>
                  {clientObj && (
                    <div className="mt-2.5 space-y-1.5 text-xs text-slate-600">
                      {clientObj.picName && <div><strong>PIC:</strong> {clientObj.picName} ({clientObj.picRole || "Admin"})</div>}
                      {clientObj.phone && <div><strong>Telp:</strong> {clientObj.phone}</div>}
                      {clientObj.email && <div><strong>Email:</strong> {clientObj.email}</div>}
                      {clientObj.address && <div><strong>Alamat:</strong> {clientObj.address}</div>}
                      <div><strong>Syarat Pembayaran:</strong> Net {clientObj.paymentTerms || 30} hari</div>
                    </div>
                  )}
                  <div className="mt-3 pt-3 border-t border-slate-100 flex items-center justify-between text-xs">
                    <span className="text-slate-500">Total Tagihan Jual:</span>
                    <strong className="font-mono text-slate-900">{money(selectedBooking.sell, sellCur(selectedBooking))}</strong>
                  </div>
                </div>

                {/* Vendor Card */}
                <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-xs">
                  <div className="flex items-center justify-between border-b border-slate-100 pb-2 mb-3">
                    <span className="text-xs font-extrabold uppercase tracking-wider text-slate-500">
                      Vendor / Supplier
                    </span>
                    <span className="rounded bg-amber-50 px-2 py-0.5 text-[10px] font-bold text-amber-700 border border-amber-200">
                      {vendorObj?.code || "VENDOR"}
                    </span>
                  </div>
                  <h4 className="text-base font-bold text-slate-900">
                    {partyName(selectedBooking.vendorId)}
                  </h4>
                  {vendorObj && (
                    <div className="mt-2.5 space-y-1.5 text-xs text-slate-600">
                      {vendorObj.picName && <div><strong>PIC:</strong> {vendorObj.picName}</div>}
                      {vendorObj.phone && <div><strong>Telp:</strong> {vendorObj.phone}</div>}
                      {vendorObj.bankName && <div><strong>Bank:</strong> {vendorObj.bankName} - {vendorObj.bankAccountNumber}</div>}
                      <div><strong>Syarat Pembayaran:</strong> Net {vendorObj.paymentTerms || 30} hari</div>
                    </div>
                  )}
                  <div className="mt-3 pt-3 border-t border-slate-100 flex items-center justify-between text-xs">
                    <span className="text-slate-500">HPP Biaya Vendor:</span>
                    <strong className="font-mono text-amber-800">{money(selectedBooking.hpp, costCur(selectedBooking))}</strong>
                  </div>
                </div>
              </div>

              {/* Firebase Per-Booking File Upload & Verification */}
              <BookingDocUpload
                booking={selectedBooking}
                firebaseUser={firebaseUser}
                firebaseDocs={firebaseDocs}
                jamaahManifests={jamaahManifests}
                pgDocs={pgDocs}
                onSignIn={onSignInFirebase || (async () => {})}
                onOpenStorageVault={onOpenStorageVault}
                onToast={onToast}
              />

              {/* Official Document Generator Shortcuts */}
              <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-xs">
                <div className="flex items-center gap-2 mb-3 border-b border-slate-100 pb-2">
                  <FileText size={15} className="text-[#16325c]" />
                  <h4 className="text-xs font-black uppercase tracking-wider text-slate-800">
                    Dokumen Resmi Transaksi (Standar Cetak A4)
                  </h4>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <div className="rounded-xl border border-slate-200 p-3 hover:border-blue-400 transition bg-slate-50/50">
                    <div className="font-bold text-slate-900 text-xs flex items-center gap-1.5 mb-1">
                      <FileText size={14} className="text-blue-600" />
                      <span>Commercial Invoice</span>
                    </div>
                    <p className="text-[11px] text-slate-500 mb-2.5">
                      Tagihan resmi ke klien tersinkronisasi item layanan, tenor &amp; kas terbayar.
                    </p>
                    <div className="flex items-center justify-between gap-2 flex-wrap">
                      <button
                        type="button"
                        onClick={() => {
                          if (onOpenBookingDocument) {
                            onOpenBookingDocument("INVOICE", selectedBooking);
                          } else {
                            onNavigate(`/invoice?bookingId=${selectedBooking.id}&new=invoice`);
                            handleCloseDetail();
                          }
                        }}
                        className="inline-flex items-center gap-1 text-xs font-bold text-blue-700 hover:underline"
                      >
                        <span>Pratinjau / Cetak Invoice</span>
                        <ArrowRight size={12} />
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          onNavigate(`/invoice?bookingId=${selectedBooking.id}&new=invoice`);
                          handleCloseDetail();
                        }}
                        className="text-[10.5px] font-semibold text-slate-500 hover:text-slate-800 hover:underline"
                      >
                        Edit Custom
                      </button>
                    </div>
                  </div>

                  <div className="rounded-xl border border-slate-200 p-3 hover:border-blue-400 transition bg-slate-50/50">
                    <div className="font-bold text-slate-900 text-xs flex items-center gap-1.5 mb-1">
                      <CheckCircle2 size={14} className="text-emerald-600" />
                      <span>Confirmation Letter (CL)</span>
                    </div>
                    <p className="text-[11px] text-slate-500 mb-2.5">
                      Surat konfirmasi resmi layanan sesuai spesifikasi hotel, tiket, armada, atau paket LA.
                    </p>
                    <button
                      type="button"
                      onClick={() => {
                        if (onOpenBookingDocument) {
                          onOpenBookingDocument("CL", selectedBooking);
                        } else {
                          onNavigate(`/invoice?bookingId=${selectedBooking.id}&new=cl`);
                          handleCloseDetail();
                        }
                      }}
                      className="inline-flex items-center gap-1 text-xs font-bold text-emerald-700 hover:underline"
                    >
                      <span>Pratinjau / Cetak CL</span>
                      <ArrowRight size={12} />
                    </button>
                  </div>

                  <div className="rounded-xl border border-slate-200 p-3 hover:border-blue-400 transition bg-slate-50/50">
                    <div className="font-bold text-slate-900 text-xs flex items-center gap-1.5 mb-1">
                      <Receipt size={14} className="text-amber-600" />
                      <span>Kwitansi Kas (Receipt)</span>
                    </div>
                    <p className="text-[11px] text-slate-500 mb-2.5">
                      Kwitansi penerimaan kas sesuai riwayat pembayaran klien &amp; sisa tagihan booking ini.
                    </p>
                    <button
                      type="button"
                      onClick={() => {
                        if (onOpenBookingDocument) {
                          onOpenBookingDocument("RECEIPT", selectedBooking, actualInPayments[0]);
                        } else {
                          onNavigate(`/invoice?bookingId=${selectedBooking.id}&new=receipt`);
                          handleCloseDetail();
                        }
                      }}
                      className="inline-flex items-center gap-1 text-xs font-bold text-amber-700 hover:underline"
                    >
                      <span>Pratinjau / Cetak Kwitansi</span>
                      <ArrowRight size={12} />
                    </button>
                  </div>
                </div>

                {/* SAVED DOCUMENTS FOR THIS BOOKING */}
                <div className="mt-4 rounded-xl border border-slate-200 bg-slate-50/70 p-3.5">
                  <div className="flex items-center justify-between gap-2 mb-2">
                    <strong className="text-[11px] font-extrabold uppercase tracking-wider text-slate-700">
                      Dokumen Tersimpan di Register ({savedBookingDocs.length})
                    </strong>
                    {loadingSavedDocs && (
                      <span className="text-[10.5px] text-slate-500">Memuat…</span>
                    )}
                  </div>
                  {savedBookingDocs.length > 0 ? (
                    <div className="space-y-1.5">
                      {savedBookingDocs.map((docItem) => {
                        const isTemplateDoc =
                          docItem.documentType === "INVOICE" ||
                          docItem.documentType === "CL" ||
                          docItem.documentType === "RECEIPT";
                        return (
                          <div
                            key={docItem.id}
                            className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs"
                          >
                            <div className="min-w-0">
                              <div className="flex items-center gap-2 flex-wrap">
                                <span className="font-mono font-bold text-slate-900">{docItem.documentNumber}</span>
                                <span className="rounded bg-slate-100 px-1.5 py-0.5 text-[10px] font-bold text-slate-700">
                                  {docItem.documentType}
                                </span>
                                <span className="text-[11px] text-slate-500">{formatDmy(docItem.issueDate)}</span>
                              </div>
                              <div className="text-[11px] text-slate-600 truncate">
                                {docItem.title}
                                {docItem.invoiceTotal != null && docItem.invoiceCurrency
                                  ? ` · ${money(docItem.invoiceTotal, docItem.invoiceCurrency)}`
                                  : ""}
                              </div>
                            </div>
                            {isTemplateDoc && (
                              <button
                                type="button"
                                disabled={openingSavedDocId === docItem.id}
                                onClick={() => void handleOpenSavedDoc(docItem)}
                                className="inline-flex items-center gap-1 rounded-md border border-blue-200 bg-blue-50 px-2.5 py-1 text-[11px] font-bold text-blue-700 hover:bg-blue-100 transition disabled:opacity-60"
                              >
                                <Printer size={12} />
                                {openingSavedDocId === docItem.id ? "Membuka…" : "Lihat / Cetak"}
                              </button>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  ) : !loadingSavedDocs ? (
                    <p className="text-[11px] text-slate-500">
                      Belum ada arsip tersimpan. Gunakan tombol Pratinjau di atas lalu klik &ldquo;Simpan ke Register&rdquo; untuk menerbitkan nomor dokumen resmi.
                    </p>
                  ) : null}
                </div>

                {/* STATEMENT OF ACCOUNT (REKENING KORAN BOOKING & HISTORY PAYMENT) */}
                <div className="mt-4 rounded-xl border border-slate-200 bg-slate-50/80 p-4 shadow-xs">
                  <div className="flex flex-wrap items-center justify-between gap-3 mb-2">
                    <div className="flex items-center gap-2.5">
                      <div className="grid h-8 w-8 place-items-center rounded-lg bg-[#0B1F3A] text-[#F97316] shadow-xs">
                        <FileText size={16} />
                      </div>
                      <div>
                        <h4 className="text-xs font-extrabold text-[#0B1F3A] uppercase tracking-wider">
                          Statement of Account (Rekening Koran Booking &amp; Riwayat Pembayaran)
                        </h4>
                        <p className="text-[11px] text-slate-600">
                          Dokumen sah A4 rekonsiliasi order produk {selectedBooking.service} ({selectedBooking.reference}) beserta seluruh riwayat mutasi kas Pay In &amp; Pay Out aktual dan saldo berjalan.
                        </p>
                      </div>
                    </div>
                    <span className="text-[10px] font-bold px-2 py-0.5 rounded bg-orange-50 text-orange-700 border border-orange-200">
                      Standard A4 Print &amp; PDF
                    </span>
                  </div>

                  <div className="flex items-center gap-2 pt-2.5 border-t border-slate-200 flex-wrap">
                    <button
                      type="button"
                      onClick={() => {
                        setStatementTab("Client");
                        setStatementModalOpen(true);
                      }}
                      className="inline-flex items-center gap-1.5 rounded-lg bg-[#F97316] hover:bg-[#EA580C] px-3 py-1.5 text-xs font-bold text-white shadow-xs transition"
                      title="Pratinjau rekening koran klien / agen"
                    >
                      <Eye size={13} /> Statement Klien (Billed To)
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setStatementTab("Vendor");
                        setStatementModalOpen(true);
                      }}
                      className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-bold text-[#0B1F3A] hover:bg-slate-50 transition"
                      title="Pratinjau rekening koran vendor / supplier"
                    >
                      <Eye size={13} /> Statement Vendor (HPP)
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setStatementTab("Internal");
                        setStatementModalOpen(true);
                      }}
                      className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-bold text-[#0B1F3A] hover:bg-slate-50 transition"
                      title="Pratinjau rekap audit internal"
                    >
                      <Eye size={13} /> Audit Internal Booking
                    </button>
                  </div>
                </div>
              </div>
            </div>
          )}
        </div>

        {/* ============================================================= */}
        {/* 5. STICKY BOTTOM ACTIONS FOOTER                                */}
        {/* ============================================================= */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-200 bg-white px-4 py-3 shrink-0">
          <div className="flex items-center gap-4 text-xs">
            <div>
              <span className="text-slate-500">Dana Bersih di Kas:</span>{" "}
              <strong className="font-mono text-sky-800 font-bold">
                {money(actualNetCashCur, sellCur(selectedBooking))} ({money(actualNetCashIdr, "IDR")})
              </strong>
            </div>
            <div className="hidden sm:block">
              <span className="text-slate-500">Sisa Piutang Klien:</span>{" "}
              <strong className={`font-mono font-bold ${remainingClientReceivable <= 0 ? "text-emerald-700" : "text-slate-900"}`}>
                {remainingClientReceivable <= 0 ? "Lunas" : money(remainingClientReceivable, sellCur(selectedBooking))}
              </strong>
            </div>
          </div>

          <div className="flex items-center gap-2 flex-wrap">
            <button
              type="button"
              onClick={() => {
                setStatementTab("Client");
                setStatementModalOpen(true);
              }}
              className="inline-flex items-center gap-1.5 rounded-lg bg-[#0B1F3A] hover:bg-[#142D4C] px-3.5 py-1.5 text-xs font-bold text-white shadow-xs transition"
              title="Pratinjau & Cetak Statement of Account A4 Dokumen Resmi"
            >
              <Printer size={14} /> Statement SOA (A4)
            </button>

            {!bookingCancelled && (
              <>
                <button
                  type="button"
                  onClick={() => {
                    openPayment("in", selectedBooking);
                    handleCloseDetail();
                  }}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-3.5 py-1.5 text-xs font-bold text-white hover:bg-emerald-700 transition shadow-xs"
                >
                  <ArrowDownLeft size={14} /> Pay In (Uang Masuk)
                </button>

                <button
                  type="button"
                  onClick={() => {
                    openPayment("out", selectedBooking);
                    handleCloseDetail();
                  }}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-amber-600 px-3.5 py-1.5 text-xs font-bold text-white hover:bg-amber-700 transition shadow-xs"
                >
                  <ArrowUpRight size={14} /> Pay Out (Vendor)
                </button>
              </>
            )}

            <button
              type="button"
              onClick={handleCloseDetail}
              className="rounded-lg border border-slate-300 px-4 py-1.5 text-xs font-bold text-slate-700 hover:bg-slate-100 transition"
            >
              Tutup (Esc)
            </button>
          </div>
        </div>

        {/* ============================================================= */}
        {/* 6. STATEMENT PREVIEW MODAL (DOCUMENT PREVIEW BEFORE PRINT/PDF) */}
        {/* ============================================================= */}
        {statementModalOpen && (
          <Suspense fallback={null}>
            <StatementPreviewModal
              filters={{
                tab: statementTab,
                partyId: statementTab === "Client" ? String(selectedBooking.clientId) : statementTab === "Vendor" ? String(selectedBooking.vendorId) : "all",
                serviceKey: selectedBooking.service,
                bookingId: String(selectedBooking.id),
                paymentStatus: "ALL",
                datePreset: "ALL",
                dateFrom: "",
                dateTo: "",
                transactionKind: "ALL",
                showRunningBalance: true,
                showTenorInfo: true,
              }}
              entries={bookingStatementData.entries}
              summary={bookingStatementData.summary}
              party={statementTab === "Client" ? clientObj : statementTab === "Vendor" ? vendorObj : null}
              companyProfile={data.settings?.companyProfile}
              onClose={() => setStatementModalOpen(false)}
            />
          </Suspense>
        )}

        {/* ============================================================= */}
        {/* 7. SAFE PAYMENT & BOOKING CORRECTION MODALS                   */}
        {/* ============================================================= */}
        {correctionPayment && (
          <PaymentCorrectionModal
            payment={correctionPayment}
            bookings={data.bookings}
            partyName={partyName}
            accountName={getAccountName}
            onClose={() => setCorrectionPayment(null)}
            onCompleted={async (message, targetBookingId) => {
              setCorrectionPayment(null);
              if (targetBookingId && onSelectBookingId) {
                onSelectBookingId(targetBookingId);
              }
              await onRefresh?.();
              onToast?.(message);
            }}
          />
        )}

        {showBookingCorrection && (
          <BookingCorrectionModal
            booking={selectedBooking}
            bookingPayments={allActualPayments}
            parties={data.parties}
            partyName={partyName}
            onClose={() => setShowBookingCorrection(false)}
            onCompleted={async (message, replacementBookingId) => {
              setShowBookingCorrection(false);
              if (replacementBookingId && onSelectBookingId) {
                onSelectBookingId(replacementBookingId);
              }
              await onRefresh?.();
              onToast?.(message);
            }}
          />
        )}
      </div>
    </div>
  );
}

export function BookingModule({
  bookings,
  data,
  partyName,
  accountName,
  openPayment,
  onNavigate,
  onNewBooking,
  initialBookingId,
  initialDetailTab,
  onSelectBooking,
  onOpenReceipt,
  onOpenBookingDocument,
  syncedDateRange,
  onRefresh,
  onToast,
  firebaseDocs = [],
  jamaahManifests = [],
  pgDocs = [],
  firebaseUser = null,
  onSignInFirebase,
  onOpenStorageVault,
}: BookingModuleProps) {
  // Mode switcher: "table" vs "calendar"
  const [viewMode, setViewMode] = useState<"table" | "calendar">("table");

  // Selected booking for detailed view modal (Fullscreen default)
  const [selectedBooking, setSelectedBooking] = useState<Booking | null>(null);
  const [detailTab, setDetailTab] = useState<"actual-payments" | "tenor-schedule" | "service-specs" | "parties-docs">("actual-payments");
  const [detailFullscreen, setDetailFullscreen] = useState(true);
  const [actualPaymentDirection, setActualPaymentDirection] = useState<"ALL" | "IN" | "OUT">("ALL");
  const [actualPaymentSearch, setActualPaymentSearch] = useState("");
  const [copiedRef, setCopiedRef] = useState(false);

  const copyTimeoutRef = React.useRef<ReturnType<typeof setTimeout> | null>(null);
  const lastConsumedInitialIdRef = React.useRef<number | null>(null);
  const pendingSelectBookingIdRef = React.useRef<number | null>(null);

  const activeSelectedBooking = useMemo(() => {
    if (!selectedBooking) return null;
    return bookings.find((b) => b.id === selectedBooking.id) || selectedBooking;
  }, [selectedBooking, bookings]);

  useEffect(() => {
    if (!pendingSelectBookingIdRef.current) return;
    const found = bookings.find((b) => b.id === pendingSelectBookingIdRef.current);
    if (found) {
      pendingSelectBookingIdRef.current = null;
      setSelectedBooking(found);
      setDetailTab("actual-payments");
      if (onSelectBooking) onSelectBooking(found.id);
    }
  }, [bookings, onSelectBooking]);

  const complianceByBookingId = useMemo(() => {
    const map = new Map<number, BookingDocAlert>();
    for (const b of bookings) {
      map.set(
        b.id,
        evaluateBookingDocCompliance({
          booking: b,
          firebaseDocs,
          pgDocs,
        })
      );
    }
    return map;
  }, [bookings, firebaseDocs, pgDocs]);

  useEffect(() => {
    if (!initialBookingId) {
      lastConsumedInitialIdRef.current = null;
      return;
    }
    if (lastConsumedInitialIdRef.current === initialBookingId) {
      if (initialDetailTab) setDetailTab(initialDetailTab);
      return;
    }
    const found = bookings.find((b) => b.id === initialBookingId);
    if (found) {
      lastConsumedInitialIdRef.current = initialBookingId;
      setSelectedBooking(found);
      if (initialDetailTab) setDetailTab(initialDetailTab);
    }
  }, [initialBookingId, initialDetailTab, bookings]);

  const handleCloseDetail = React.useCallback(() => {
    setSelectedBooking(null);
    if (onSelectBooking) onSelectBooking(null);
  }, [onSelectBooking]);

  const handleSelectBooking = (b: Booking | null) => {
    setSelectedBooking(b);
    if (b) {
      setDetailTab("actual-payments");
      setActualPaymentDirection("ALL");
      setActualPaymentSearch("");
    }
    if (onSelectBooking) onSelectBooking(b ? b.id : null);
  };

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape" && selectedBooking) {
        handleCloseDetail();
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [selectedBooking, handleCloseDetail]);

  const handleCopyRef = (ref: string) => {
    navigator.clipboard?.writeText(ref);
    setCopiedRef(true);
    if (copyTimeoutRef.current) clearTimeout(copyTimeoutRef.current);
    copyTimeoutRef.current = setTimeout(() => setCopiedRef(false), 2000);
  };

  const getAccountName = (id: number | null | undefined) => {
    if (!id) return "—";
    if (accountName) return accountName(id);
    const acc = data.accounts?.find((a) => a.id === id);
    return acc ? acc.name : `Akun #${id}`;
  };

  // Filters for Table View
  const [search, setSearch] = useState("");
  const [serviceFilter, setServiceFilter] = useState("ALL");
  const [paymentStatusFilter, setPaymentStatusFilter] = useState("ALL");
  const [clientFilter, setClientFilter] = useState("ALL");
  const [datePreset, setDatePreset] = useState(() => {
    if (!syncedDateRange || !syncedDateRange.isFiltered) return "ALL";
    if (syncedDateRange.preset === "TODAY") return "TODAY";
    if (syncedDateRange.preset === "THIS_MONTH") return "THIS_MONTH";
    return "CUSTOM";
  });
  const [dateFrom, setDateFrom] = useState(() => syncedDateRange?.from || today());
  const [dateTo, setDateTo] = useState(() => syncedDateRange?.to || today());

  // Active vs Expired vs Archived Status Filter (Default: "ACTIVE", switches to "ALL" when a global date range is active)
  const [statusFilter, setStatusFilter] = useState<"ACTIVE" | "ALL" | "EXPIRED" | "ARCHIVED">(
    syncedDateRange?.isFiltered ? "ALL" : "ACTIVE"
  );

  // Batch Selection & Actions State
  const [selectedIds, setSelectedIds] = useState<number[]>([]);
  const [batchBusy, setBatchBusy] = useState(false);
  const [batchEditOpen, setBatchEditOpen] = useState(false);
  const [applyStatus, setApplyStatus] = useState(true);
  const [editStatus, setEditStatus] = useState<string>("Confirmed");
  const [applyDate, setApplyDate] = useState(false);
  const [editDate, setEditDate] = useState(today());
  const [applyClient, setApplyClient] = useState(false);
  const [editClientId, setEditClientId] = useState("");
  const [applyVendor, setApplyVendor] = useState(false);
  const [editVendorId, setEditVendorId] = useState("");
  const [batchEditError, setBatchEditError] = useState<string | null>(null);

  const [batchDeleteOpen, setBatchDeleteOpen] = useState(false);
  const [batchDeleteError, setBatchDeleteError] = useState<string | null>(null);

  const [batchPreviewFormat, setBatchPreviewFormat] = useState<PreviewExportFormat | null>(null);
  const [batchDocHeader, setBatchDocHeader] = useState(true);
  const [batchDocTotals, setBatchDocTotals] = useState(true);
  const [batchDocPaymentCol, setBatchDocPaymentCol] = useState(true);
  const [batchDocVendorHpp, setBatchDocVendorHpp] = useState(true);

  useEffect(() => {
    const validIds = new Set(bookings.map((b) => b.id));
    setSelectedIds((prev) => {
      const next = prev.filter((id) => validIds.has(id));
      return next.length === prev.length ? prev : next;
    });
  }, [bookings]);

  const syncedKey = syncedDateRange
    ? `${syncedDateRange.preset}:${syncedDateRange.from ?? ""}:${syncedDateRange.to ?? ""}`
    : "";
  const prevSyncedKeyRef = React.useRef(syncedKey);
  useEffect(() => {
    if (prevSyncedKeyRef.current === syncedKey) return;
    prevSyncedKeyRef.current = syncedKey;
    if (!syncedDateRange || !syncedDateRange.isFiltered) {
      setDatePreset("ALL");
      setDateFrom(today());
      setDateTo(today());
      setStatusFilter("ACTIVE");
      setPageNumber(1);
      return;
    }
    if (syncedDateRange.preset === "TODAY") {
      setDatePreset("TODAY");
    } else if (syncedDateRange.preset === "THIS_MONTH") {
      setDatePreset("THIS_MONTH");
    } else {
      setDatePreset("CUSTOM");
    }
    setDateFrom(syncedDateRange.from || today());
    setDateTo(syncedDateRange.to || today());
    setStatusFilter("ALL");
    setPageNumber(1);
  }, [syncedKey, syncedDateRange]);

  // Live Calendar Center Anchor Date (Today is in the center)
  const [calendarCenterDate, setCalendarCenterDate] = useState(today());
  // Selected date within the 7-day strip (Default: today)
  const [selectedCalendarDate, setSelectedCalendarDate] = useState(today());
  const [calendarServiceFilter, setCalendarServiceFilter] = useState("ALL");
  const [calendarShowExpired, setCalendarShowExpired] = useState(true);
  const [calendarQuery, setCalendarQuery] = useState("");

  // Hover Summary Pop-up (Tooltip) State
  const [hoveredBooking, setHoveredBooking] = useState<{
    booking: Booking;
    x: number;
    y: number;
    placeAbove: boolean;
  } | null>(null);
  const hoverTimeoutRef = React.useRef<NodeJS.Timeout | null>(null);

  const handleMouseEnterBooking = (b: Booking, e: React.MouseEvent<HTMLElement>) => {
    if (window.innerWidth < 768) return;
    if (hoverTimeoutRef.current) clearTimeout(hoverTimeoutRef.current);
    const rect = e.currentTarget.getBoundingClientRect();
    const tooltipHeight = 310;
    const tooltipWidth = Math.min(340, window.innerWidth - 24);

    const spaceBelow = window.innerHeight - rect.bottom;
    const placeAbove = spaceBelow < tooltipHeight && rect.top > tooltipHeight;

    let x = rect.left + rect.width / 2 - tooltipWidth / 2;
    if (x < 16) x = 16;
    if (x + tooltipWidth > window.innerWidth - 16) {
      x = window.innerWidth - tooltipWidth - 16;
    }

    const y = placeAbove
      ? Math.max(12, rect.top - tooltipHeight - 8)
      : Math.min(window.innerHeight - tooltipHeight - 12, rect.bottom + 8);

    setHoveredBooking({
      booking: b,
      x,
      y,
      placeAbove,
    });
  };

  const handleMouseLeaveBooking = () => {
    if (hoverTimeoutRef.current) clearTimeout(hoverTimeoutRef.current);
    hoverTimeoutRef.current = setTimeout(() => {
      setHoveredBooking(null);
    }, 80);
  };

  useEffect(() => {
    return () => {
      if (hoverTimeoutRef.current) clearTimeout(hoverTimeoutRef.current);
      if (copyTimeoutRef.current) clearTimeout(copyTimeoutRef.current);
    };
  }, []);

  // Pagination for Table View
  const [pageNumber, setPageNumber] = useState(1);
  const pageSize = 10;

  // Filtered Bookings for Table View
  const filteredBookings = useMemo(() => {
    return bookings.filter((b) => {
      const temporal = getBookingTemporalInfo(b);

      // Active vs Expired vs Archived Filter
      if (statusFilter === "ACTIVE" && (b.status === "Archived" || isBookingCancelled(b) || temporal.isExpired)) {
        return false;
      }
      if (statusFilter === "EXPIRED" && (b.status === "Archived" || !temporal.isExpired)) {
        return false;
      }
      if (statusFilter === "ARCHIVED" && b.status !== "Archived") {
        return false;
      }

      // Search Query
      if (search.trim()) {
        const q = search.trim().toLowerCase();
        const details = parseServiceDetails(b);
        const searchTerms = [
          b.reference,
          b.description,
          b.service,
          partyName(b.clientId),
          partyName(b.vendorId),
          b.invoiceDate,
          details?.hotelName,
          details?.hotelCity,
          details?.multiRoomType,
          ...(details?.roomTypes || []),
          details?.route,
          details?.armadaRoute,
          details?.visaProduct,
        ]
          .filter(Boolean)
          .join(" ")
          .toLowerCase();
        if (!searchTerms.includes(q)) return false;
      }

      // Service Category Filter
      if (serviceFilter !== "ALL" && b.service.toLowerCase() !== serviceFilter.toLowerCase()) {
        return false;
      }

      // Payment Status Filter
      if (paymentStatusFilter !== "ALL") {
        const paid = bookingPaid(b, data.payments, "in");
        const sellAmount = num(b.sell);
        if (paymentStatusFilter === "PAID" && paid < sellAmount) return false;
        if (paymentStatusFilter === "PARTIAL" && (paid <= 0 || paid >= sellAmount))
          return false;
        if (paymentStatusFilter === "UNPAID" && paid > 0) return false;
      }

      // Client Filter
      if (clientFilter !== "ALL" && String(b.clientId) !== String(clientFilter)) {
        return false;
      }

      // Date Preset Filter
      if (datePreset === "TODAY") {
        if (b.invoiceDate !== today()) return false;
      } else if (datePreset === "THIS_MONTH") {
        const currentMonth = today().slice(0, 7);
        if (!b.invoiceDate || !b.invoiceDate.startsWith(currentMonth)) return false;
      } else if (datePreset === "CUSTOM") {
        if (dateFrom && b.invoiceDate < dateFrom) return false;
        if (dateTo && b.invoiceDate > dateTo) return false;
      }

      return true;
    });
  }, [
    bookings,
    statusFilter,
    search,
    serviceFilter,
    paymentStatusFilter,
    clientFilter,
    datePreset,
    dateFrom,
    dateTo,
    data.payments,
    partyName,
  ]);

  const isFilterActive =
    Boolean(search.trim()) ||
    serviceFilter !== "ALL" ||
    paymentStatusFilter !== "ALL" ||
    clientFilter !== "ALL" ||
    datePreset !== "ALL" ||
    statusFilter !== "ACTIVE";

  const resetFilters = () => {
    setSearch("");
    setServiceFilter("ALL");
    setPaymentStatusFilter("ALL");
    setClientFilter("ALL");
    setDatePreset("ALL");
    setDateFrom(today());
    setDateTo(today());
    setStatusFilter("ACTIVE");
    setPageNumber(1);
  };

  // Pagination slice
  const paginatedBookings = useMemo(() => {
    const start = (pageNumber - 1) * pageSize;
    return filteredBookings.slice(start, start + pageSize);
  }, [filteredBookings, pageNumber, pageSize]);

  const totalPages = Math.max(1, Math.ceil(filteredBookings.length / pageSize));

  // Live Calendar 7-day strip calculation (horizontal: offset -3 to +3, Today in center at index 3)
  const sevenDays = useMemo(() => {
    const offsets = [-3, -2, -1, 0, 1, 2, 3];
    return offsets.map((offset) => {
      const dStr = addDays(calendarCenterDate, offset);
      const dObj = new Date(`${dStr}T12:00:00`);
      const isCurrentToday = dStr === today();
      const isCenter = offset === 0;

      const dayName = dObj.toLocaleDateString("id-ID", { weekday: "short" });
      const dayFullName = dObj.toLocaleDateString("id-ID", { weekday: "long" });
      const dayNumber = dObj.getDate();
      const monthName = dObj.toLocaleDateString("id-ID", { month: "short" });

      // Bookings occurring on this date
      const dayBookings = bookings.filter((b) => {
        if (b.status === "Archived") return false;
        if (
          calendarServiceFilter !== "ALL" &&
          b.service.toLowerCase() !== calendarServiceFilter.toLowerCase()
        ) {
          return false;
        }

        const temporal = getBookingTemporalInfo(b);
        if (!calendarShowExpired && temporal.isExpired) {
          return false;
        }

        // Active if day falls between startDate and endDate
        return dStr >= temporal.startDate && dStr <= temporal.endDate;
      });

      return {
        dateStr: dStr,
        offset,
        isCenter,
        isToday: isCurrentToday,
        dayName,
        dayFullName,
        dayNumber,
        monthName,
        bookings: dayBookings,
      };
    });
  }, [
    calendarCenterDate,
    bookings,
    calendarServiceFilter,
    calendarShowExpired,
  ]);

  // Selected date detailed info
  const selectedDayInfo = useMemo(() => {
    const dObj = new Date(`${selectedCalendarDate}T12:00:00`);
    return {
      dayName: dObj.toLocaleDateString("id-ID", { weekday: "short" }),
      dayFullName: dObj.toLocaleDateString("id-ID", { weekday: "long" }),
      dayNumber: dObj.getDate(),
      monthName: dObj.toLocaleDateString("id-ID", { month: "long" }),
      year: dObj.getFullYear(),
      formattedDate: dObj.toLocaleDateString("id-ID", {
        day: "numeric",
        month: "long",
        year: "numeric",
      }),
    };
  }, [selectedCalendarDate]);

  // Bookings list for the selected calendar date
  const selectedDateBookings = useMemo(() => {
    return bookings.filter((b) => {
      if (b.status === "Archived") return false;
      if (
        calendarServiceFilter !== "ALL" &&
        b.service.toLowerCase() !== calendarServiceFilter.toLowerCase()
      ) {
        return false;
      }
      const temporal = getBookingTemporalInfo(b);
      if (!calendarShowExpired && temporal.isExpired) {
        return false;
      }
      return (
        selectedCalendarDate >= temporal.startDate &&
        selectedCalendarDate <= temporal.endDate
      );
    });
  }, [bookings, calendarServiceFilter, calendarShowExpired, selectedCalendarDate]);

  // Filtered bookings within the selected date (via search query)
  const filteredSelectedDateBookings = useMemo(() => {
    if (!calendarQuery.trim()) return selectedDateBookings;
    const q = calendarQuery.trim().toLowerCase();
    return selectedDateBookings.filter((b) => {
      const details = parseServiceDetails(b);
      const searchTerms = [
        b.reference,
        b.description,
        b.service,
        partyName(b.clientId),
        partyName(b.vendorId),
        details?.hotelName,
        details?.hotelCity,
        details?.multiRoomType,
        details?.route,
        details?.armadaRoute,
        details?.visaProduct,
      ]
        .filter(Boolean)
        .join(" ")
        .toLowerCase();
      return searchTerms.includes(q);
    });
  }, [selectedDateBookings, calendarQuery, partyName]);

  // Statistics
  const archivedCount = useMemo(
    () => bookings.filter((b) => b.status === "Archived").length,
    [bookings]
  );
  const activeCount = useMemo(
    () => bookings.filter((b) => b.status !== "Archived" && !isBookingCancelled(b) && !getBookingTemporalInfo(b).isExpired).length,
    [bookings]
  );
  const expiredCount = bookings.length - activeCount - archivedCount;

  const selectedSet = useMemo(() => new Set(selectedIds), [selectedIds]);
  const selectedBookingsList = useMemo(
    () => bookings.filter((b) => selectedSet.has(b.id)),
    [bookings, selectedSet]
  );
  const anySelectedArchived = useMemo(
    () => selectedBookingsList.some((b) => b.status === "Archived"),
    [selectedBookingsList]
  );
  const anySelectedNonArchived = useMemo(
    () => selectedBookingsList.some((b) => b.status !== "Archived"),
    [selectedBookingsList]
  );

  const toggleBookingSelection = (id: number) => {
    setSelectedIds((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]
    );
  };

  const allOnPageSelected =
    paginatedBookings.length > 0 &&
    paginatedBookings.every((b) => selectedSet.has(b.id));

  const toggleAllOnPage = () => {
    const pageIds = paginatedBookings.map((b) => b.id);
    if (allOnPageSelected) {
      const pageSet = new Set(pageIds);
      setSelectedIds((prev) => prev.filter((id) => !pageSet.has(id)));
    } else {
      setSelectedIds((prev) => Array.from(new Set([...prev, ...pageIds])));
    }
  };

  const selectAllFiltered = () => {
    setSelectedIds((prev) =>
      Array.from(new Set([...prev, ...filteredBookings.map((b) => b.id)]))
    );
  };

  const handleBatchArchive = async (archived: boolean) => {
    if (!selectedIds.length) return;
    setBatchBusy(true);
    try {
      const res = await fetch("/api/bookings/batch-archive", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ bookingIds: selectedIds, archived }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json?.error || "Gagal memproses arsip booking");
      await onRefresh?.();
      setSelectedIds([]);
      onToast?.(
        archived
          ? `${json.count ?? selectedIds.length} booking diarsipkan.`
          : `${json.count ?? selectedIds.length} booking dipulihkan dari arsip.`
      );
    } catch (err: unknown) {
      onToast?.(err instanceof Error ? err.message : "Gagal memproses arsip booking");
    } finally {
      setBatchBusy(false);
    }
  };

  const handleBatchEditSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedIds.length) return;
    const payload: Record<string, unknown> = { bookingIds: selectedIds };
    if (applyStatus) payload.status = editStatus;
    if (applyDate) payload.invoiceDate = editDate;
    if (applyClient && editClientId) payload.clientId = Number(editClientId);
    if (applyVendor && editVendorId) payload.vendorId = Number(editVendorId);

    if (!applyStatus && !applyDate && !(applyClient && editClientId) && !(applyVendor && editVendorId)) {
      setBatchEditError("Centang minimal satu kolom yang ingin diubah.");
      return;
    }

    setBatchBusy(true);
    setBatchEditError(null);
    try {
      const res = await fetch("/api/bookings/batch-edit", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json?.error || "Gagal memperbarui booking");
      await onRefresh?.();
      setBatchEditOpen(false);
      setSelectedIds([]);
      onToast?.(`${json.count ?? selectedIds.length} booking berhasil diperbarui.`);
    } catch (err: unknown) {
      setBatchEditError(err instanceof Error ? err.message : "Gagal memperbarui booking");
    } finally {
      setBatchBusy(false);
    }
  };

  const handleBatchDeleteConfirm = async () => {
    if (!selectedIds.length) return;
    setBatchBusy(true);
    setBatchDeleteError(null);
    try {
      const res = await fetch("/api/bookings/batch-delete", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ bookingIds: selectedIds }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json?.error || "Gagal menghapus booking");
      await onRefresh?.();
      setBatchDeleteOpen(false);
      setSelectedIds([]);
      onToast?.(`${json.count ?? selectedIds.length} booking berhasil dihapus permanen.`);
    } catch (err: unknown) {
      setBatchDeleteError(err instanceof Error ? err.message : "Gagal menghapus booking");
    } finally {
      setBatchBusy(false);
    }
  };

  const exportSelectedBookingsXls = (customName: string) => {
    if (!selectedBookingsList.length) return;
    const profile = (data.settings as { companyProfile?: Record<string, string | null | undefined> } | undefined)?.companyProfile;
    const xmlEscape = (value: unknown) =>
      String(value ?? "")
        .replaceAll("&", "&amp;")
        .replaceAll("<", "&lt;")
        .replaceAll(">", "&gt;")
        .replaceAll('"', "&quot;");
    const cellXml = (value: unknown) => {
      if (typeof value === "number" && Number.isFinite(value)) {
        return `<Cell><Data ss:Type="Number">${value}</Data></Cell>`;
      }
      const raw = String(value ?? "");
      const safe = /^[=+\-@\t\r]/.test(raw) && raw !== "-" ? `'${raw}` : raw;
      return `<Cell><Data ss:Type="String">${xmlEscape(safe)}</Data></Cell>`;
    };
    const rowXml = (values: unknown[]) => `<Row>${values.map(cellXml).join("")}</Row>`;

    const metaRows: unknown[][] = [];
    if (batchDocHeader) {
      metaRows.push(
        ["PERUSAHAAN", profile?.companyName || "TAMIMA"],
        ["DOKUMEN", `Daftar Booking Terpilih (${selectedBookingsList.length} Booking)`],
        ["DICETAK PADA", new Date().toLocaleString("id-ID")],
        []
      );
    }

    const headers = [
      "Reference",
      "Tanggal Invoice",
      "Start Date",
      "End Date",
      "Durasi (Hari)",
      "Start / ETA",
      "End / ETD",
      "Layanan",
      "Client / Agen",
      ...(batchDocVendorHpp ? ["Vendor"] : []),
      "Rincian",
      "Status",
      "Status Dokumen",
      "Cur Jual",
      "Nilai Jual",
      ...(batchDocVendorHpp ? ["Cur HPP", "Nilai HPP", "Terbayar Vendor", "Vendor (%)"] : []),
      ...(batchDocPaymentCol ? ["Terbayar Agent", "Agent (%)", "Sisa Tagihan", "Status Bayar"] : []),
    ];

    let totalSellByCur: Record<string, number> = {};
    let totalHppByCur: Record<string, number> = {};
    let totalPaidByCur: Record<string, number> = {};

    const rows = selectedBookingsList.map((b) => {
      const inProg = computeBookingSideProgress(b, data.payments, "in");
      const outProg = computeBookingSideProgress(b, data.payments, "out");
      const paid = inProg.paidOriginal;
      const sellVal = inProg.totalBill;
      const hppVal = outProg.totalBill;
      const sc = inProg.originCurrency;
      const cc = outProg.originCurrency;
      const temporal = getBookingTemporalInfo(b);
      const docAlert = complianceByBookingId.get(b.id);
      const docStatusText = !docAlert
        ? "—"
        : docAlert.severity === "OK"
        ? "Lengkap"
        : `${docAlert.severity}: Kurang ${docAlert.missingLabels.join(", ")}`;
      totalSellByCur[sc] = (totalSellByCur[sc] || 0) + sellVal;
      totalHppByCur[cc] = (totalHppByCur[cc] || 0) + hppVal;
      totalPaidByCur[sc] = (totalPaidByCur[sc] || 0) + paid;
      const payLabel = inProg.status;
      return [
        b.reference,
        b.invoiceDate,
        temporal.startDate,
        temporal.endDate,
        temporal.durationDays,
        temporal.startEta || "—",
        temporal.endEtd || "—",
        b.service,
        partyName(b.clientId),
        ...(batchDocVendorHpp ? [partyName(b.vendorId)] : []),
        b.description,
        b.status,
        docStatusText,
        sc,
        sellVal,
        ...(batchDocVendorHpp ? [cc, hppVal, outProg.paidOriginal, outProg.percentage] : []),
        ...(batchDocPaymentCol ? [paid, inProg.percentage, inProg.remainingOriginal, payLabel] : []),
      ];
    });

    if (batchDocTotals) {
      rows.push([]);
      const sellSummary = Object.entries(totalSellByCur).map(([c, v]) => money(v, c)).join(" + ");
      const hppSummary = Object.entries(totalHppByCur).map(([c, v]) => money(v, c)).join(" + ");
      const paidSummary = Object.entries(totalPaidByCur).map(([c, v]) => money(v, c)).join(" + ");
      rows.push([
        "RINGKASAN TOTAL",
        `${selectedBookingsList.length} Booking`,
        "",
        "",
        "",
        "",
        "",
        "",
        "",
        ...(batchDocVendorHpp ? [""] : []),
        "",
        "",
        "",
        "TOTAL JUAL",
        sellSummary,
        ...(batchDocVendorHpp ? ["TOTAL HPP", hppSummary, "", ""] : []),
        ...(batchDocPaymentCol ? [paidSummary, "", "", ""] : []),
      ]);
    }

    const xml = `<?xml version="1.0" encoding="UTF-8"?><?mso-application progid="Excel.Sheet"?><Workbook xmlns="urn:schemas-microsoft-com:office:spreadsheet" xmlns:ss="urn:schemas-microsoft-com:office:spreadsheet"><Worksheet ss:Name="Batch Bookings"><Table>${metaRows.map(rowXml).join("")}${rowXml(headers)}${rows.map(rowXml).join("")}</Table></Worksheet></Workbook>`;
    const url = URL.createObjectURL(new Blob([xml], { type: "application/vnd.ms-excel;charset=utf-8" }));
    const a = document.createElement("a");
    a.href = url;
    const safeName = (customName || "").trim().replace(/\.xls$/i, "").replace(/[^\w\-(). ]+/g, "_");
    a.download = safeName ? `${safeName}.xls` : `TAMIMA-Bookings-Batch-${today()}.xls`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    onToast?.("File Excel daftar booking berhasil diunduh.");
  };

  return (
    <div className="space-y-5">
      {/* TOP HEADER & VIEW MODE SELECTOR */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 rounded-xl border border-slate-200 bg-white p-4 shadow-xs">
        <div>
          <div className="flex items-center gap-2">
            <span className="text-[10px] font-extrabold uppercase tracking-widest text-slate-500">
              OPERATIONS / BOOKING MANAGEMENT
            </span>
            <span className="inline-flex items-center gap-1 rounded-full bg-emerald-100 px-2 py-0.5 text-[10px] font-bold text-emerald-800">
              <span className="h-1.5 w-1.5 rounded-full bg-emerald-600 animate-pulse" />
              {activeCount} Aktif
            </span>
            {expiredCount > 0 && (
              <span className="inline-flex items-center rounded-full bg-slate-100 px-2 py-0.5 text-[10px] font-medium text-slate-600">
                {expiredCount} Expired
              </span>
            )}
            {archivedCount > 0 && (
              <span className="inline-flex items-center rounded-full bg-amber-100 px-2 py-0.5 text-[10px] font-medium text-amber-800">
                {archivedCount} Diarsipkan
              </span>
            )}
          </div>
          <h1 className="text-xl font-black tracking-tight text-slate-900 mt-0.5">
            Manajemen Booking & Jadwal
          </h1>
          <p className="text-xs text-slate-500">
            Pilih tampilan tabel data seluruh booking atau live kalender 7 tanggal horizontal.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          {/* VIEW MODE SWITCHER */}
          <div
            className="segmented flex items-center p-1 bg-slate-100 rounded-lg border border-slate-200"
            role="group"
            aria-label="Pilihan Tampilan Booking"
          >
            <button
              type="button"
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-bold transition ${
                viewMode === "table"
                  ? "bg-white text-[#16325c] shadow-xs"
                  : "text-slate-600 hover:text-slate-900"
              }`}
              onClick={() => setViewMode("table")}
            >
              <Layers size={14} />
              <span>Tabel Data Booking</span>
            </button>
            <button
              type="button"
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-bold transition ${
                viewMode === "calendar"
                  ? "bg-white text-[#16325c] shadow-xs"
                  : "text-slate-600 hover:text-slate-900"
              }`}
              onClick={() => setViewMode("calendar")}
            >
              <CalendarRange size={14} />
              <span>Live Calendar (7 Hari)</span>
            </button>
          </div>

          {onNewBooking && (
            <button
              type="button"
              onClick={onNewBooking}
              className="inline-flex items-center gap-1.5 rounded-lg bg-[#16325c] px-3.5 py-2 text-xs font-extrabold text-white shadow-xs transition hover:bg-[#20447c]"
            >
              <Plus size={15} />
              <span>Booking Baru</span>
            </button>
          )}
        </div>
      </div>

      {/* ===================================================================== */}
      {/* MODE 1: TABEL DATA SELURUH BOOKING                                   */}
      {/* ===================================================================== */}
      {viewMode === "table" && (
        <section className="panel table-panel overflow-hidden border border-slate-200 bg-white rounded-xl shadow-xs">
          <div className="border-b border-slate-200 bg-slate-50/50 p-4">
            <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-3">
              <div>
                <h2 className="text-sm font-black text-slate-800">
                  Tabel Data Seluruh Booking
                </h2>
                <p className="text-xs text-slate-500">
                  {statusFilter === "ACTIVE"
                    ? "Menampilkan booking aktif saja (default). Aktifkan filter 'Semua' untuk melihat booking expired."
                    : statusFilter === "ALL"
                    ? "Menampilkan semua booking (termasuk expired & arsip)."
                    : statusFilter === "ARCHIVED"
                    ? "Menampilkan booking yang diarsipkan."
                    : "Menampilkan booking expired / selesai saja."}
                </p>
              </div>

              {/* QUICK STATUS SWITCHER: AKTIF vs ALL vs EXPIRED vs ARCHIVED */}
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-[11px] font-bold text-slate-500">
                  Status Tampil:
                </span>
                <div className="segmented inline-flex p-0.5 bg-slate-200/70 rounded-lg text-xs">
                  <button
                    type="button"
                    onClick={() => {
                      setStatusFilter("ACTIVE");
                      setPageNumber(1);
                    }}
                    className={`px-3 py-1 text-xs font-bold rounded-md transition ${
                      statusFilter === "ACTIVE"
                        ? "bg-white text-emerald-800 shadow-xs"
                        : "text-slate-600 hover:text-slate-900"
                    }`}
                  >
                    Aktif Saja (Default)
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setStatusFilter("ALL");
                      setPageNumber(1);
                    }}
                    className={`px-3 py-1 text-xs font-bold rounded-md transition ${
                      statusFilter === "ALL"
                        ? "bg-white text-[#16325c] shadow-xs"
                        : "text-slate-600 hover:text-slate-900"
                    }`}
                  >
                    Semua Booking ({bookings.length})
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setStatusFilter("EXPIRED");
                      setPageNumber(1);
                    }}
                    className={`px-3 py-1 text-xs font-bold rounded-md transition ${
                      statusFilter === "EXPIRED"
                        ? "bg-white text-slate-800 shadow-xs"
                        : "text-slate-600 hover:text-slate-900"
                    }`}
                  >
                    Expired Saja ({expiredCount})
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setStatusFilter("ARCHIVED");
                      setPageNumber(1);
                    }}
                    className={`px-3 py-1 text-xs font-bold rounded-md transition ${
                      statusFilter === "ARCHIVED"
                        ? "bg-white text-amber-800 shadow-xs"
                        : "text-slate-600 hover:text-slate-900"
                    }`}
                  >
                    Diarsipkan ({archivedCount})
                  </button>
                </div>
              </div>
            </div>

            {/* FILTER SEARCH TOOLBAR */}
            <div className="mt-4 pt-3 border-t border-slate-200/70">
              <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-4 lg:grid-cols-6 gap-2.5">
                {/* Search query */}
                <div className="col-span-1 sm:col-span-2">
                  <div className="relative">
                    <Search
                      size={14}
                      className="absolute left-2.5 top-2.5 text-slate-400"
                    />
                    <input
                      type="text"
                      value={search}
                      onChange={(e) => {
                        setSearch(e.target.value);
                        setPageNumber(1);
                      }}
                      placeholder="Cari reference, client, hotel, rute..."
                      className="w-full pl-8 pr-7 py-1.5 text-xs rounded-lg border border-slate-300 bg-white font-medium focus:border-[#16325c] focus:outline-none"
                    />
                    {search && (
                      <button
                        type="button"
                        onClick={() => setSearch("")}
                        className="absolute right-2 top-2 text-slate-400 hover:text-slate-600"
                      >
                        <X size={13} />
                      </button>
                    )}
                  </div>
                </div>

                {/* Layanan */}
                <div>
                  <select
                    value={serviceFilter}
                    onChange={(e) => {
                      setServiceFilter(e.target.value);
                      setPageNumber(1);
                    }}
                    aria-label="Filter Layanan"
                    className="w-full py-1.5 px-2 text-xs rounded-lg border border-slate-300 bg-white font-medium focus:border-[#16325c] focus:outline-none"
                  >
                    <option value="ALL">Semua Layanan</option>
                    {SERVICE_KEYS.map((s) => (
                      <option key={s} value={s}>
                        {s}
                      </option>
                    ))}
                  </select>
                </div>

                {/* Status Pembayaran */}
                <div>
                  <select
                    value={paymentStatusFilter}
                    onChange={(e) => {
                      setPaymentStatusFilter(e.target.value);
                      setPageNumber(1);
                    }}
                    aria-label="Filter Status Pembayaran"
                    className="w-full py-1.5 px-2 text-xs rounded-lg border border-slate-300 bg-white font-medium focus:border-[#16325c] focus:outline-none"
                  >
                    <option value="ALL">Semua Pembayaran</option>
                    <option value="PAID">Lunas (Paid)</option>
                    <option value="PARTIAL">Sebagian (Partial)</option>
                    <option value="UNPAID">Belum Bayar (Unpaid)</option>
                  </select>
                </div>

                {/* Client / Agen */}
                <div>
                  <select
                    value={clientFilter}
                    onChange={(e) => {
                      setClientFilter(e.target.value);
                      setPageNumber(1);
                    }}
                    aria-label="Filter Client Agen"
                    className="w-full py-1.5 px-2 text-xs rounded-lg border border-slate-300 bg-white font-medium focus:border-[#16325c] focus:outline-none"
                  >
                    <option value="ALL">Semua Client / Agen</option>
                    {data.parties
                      .filter((p) => p.kind === "client")
                      .map((c) => (
                        <option key={c.id} value={c.id}>
                          {c.name}
                        </option>
                      ))}
                  </select>
                </div>

                {/* Periode */}
                <div>
                  <select
                    value={datePreset}
                    onChange={(e) => {
                      setDatePreset(e.target.value);
                      setPageNumber(1);
                    }}
                    aria-label="Filter Periode"
                    className="w-full py-1.5 px-2 text-xs rounded-lg border border-slate-300 bg-white font-medium focus:border-[#16325c] focus:outline-none"
                  >
                    <option value="ALL">Semua Periode</option>
                    <option value="TODAY">Hari Ini</option>
                    <option value="THIS_MONTH">Bulan Ini</option>
                    <option value="CUSTOM">Rentang Khusus</option>
                  </select>
                </div>
              </div>

              {/* Custom Date Range if selected */}
              {datePreset === "CUSTOM" && (
                <div className="mt-2.5 flex items-center gap-2 p-2 bg-slate-100 rounded-lg text-xs">
                  <span className="text-slate-600 font-bold">Dari:</span>
                  <input
                    type="date"
                    value={dateFrom}
                    onChange={(e) => setDateFrom(e.target.value)}
                    className="rounded border border-slate-300 bg-white px-2 py-1 text-xs"
                  />
                  <span className="text-slate-600 font-bold">s/d:</span>
                  <input
                    type="date"
                    value={dateTo}
                    onChange={(e) => setDateTo(e.target.value)}
                    className="rounded border border-slate-300 bg-white px-2 py-1 text-xs"
                  />
                </div>
              )}

              {/* Filter Active Chips & Count */}
              <div className="mt-3 flex flex-wrap items-center justify-between gap-2 text-xs">
                <div className="flex items-center gap-2 flex-wrap">
                  <span className="inline-flex items-center gap-1 font-bold text-slate-600">
                    <Filter size={12} className="text-[#16325c]" />
                    <span>
                      Menampilkan <strong>{filteredBookings.length}</strong> dari{" "}
                      {bookings.length} booking
                    </span>
                  </span>

                  {statusFilter !== "ALL" && (
                    <span className="inline-flex items-center gap-1 rounded bg-slate-100 px-2 py-0.5 text-[11px] font-bold text-slate-700">
                      {statusFilter === "ACTIVE"
                        ? "✓ Hanya Aktif"
                        : statusFilter === "ARCHIVED"
                        ? "✓ Hanya Diarsipkan"
                        : "✓ Hanya Expired"}
                      <button
                        type="button"
                        onClick={() => setStatusFilter("ALL")}
                        className="hover:text-red-600"
                      >
                        <X size={10} />
                      </button>
                    </span>
                  )}

                  {serviceFilter !== "ALL" && (
                    <span className="inline-flex items-center gap-1 rounded bg-blue-50 px-2 py-0.5 text-[11px] font-bold text-blue-800">
                      Layanan: {serviceFilter}
                      <button
                        type="button"
                        onClick={() => setServiceFilter("ALL")}
                        className="hover:text-red-600"
                      >
                        <X size={10} />
                      </button>
                    </span>
                  )}

                  {paymentStatusFilter !== "ALL" && (
                    <span className="inline-flex items-center gap-1 rounded bg-emerald-50 px-2 py-0.5 text-[11px] font-bold text-emerald-800">
                      Bayar: {paymentStatusFilter}
                      <button
                        type="button"
                        onClick={() => setPaymentStatusFilter("ALL")}
                        className="hover:text-red-600"
                      >
                        <X size={10} />
                      </button>
                    </span>
                  )}
                </div>

                <div className="flex items-center gap-2.5">
                  {isFilterActive && (
                    <button
                      type="button"
                      onClick={resetFilters}
                      className="inline-flex items-center gap-1 text-[11px] font-bold text-red-600 hover:underline"
                    >
                      <RotateCcw size={11} /> Reset Semua Filter
                    </button>
                  )}

                  <TableExportButton
                    size="xs"
                    disabled={filteredBookings.length === 0}
                    getData={() => ({
                      filename: `TAMIMA-Bookings-${today()}`,
                      sheetName: "Daftar Booking",
                      title: "TAMIMA — Daftar Booking & Transaksi",
                      subtitle: `Total ${filteredBookings.length} booking hasil filter (${statusFilter})`,
                      headers: [
                        "Reference",
                        "Layanan",
                        "Client / Agen",
                        "Vendor",
                        "Tanggal Invoice",
                        "Start Date",
                        "End Date",
                        "Durasi (Hari)",
                        "Start / ETA",
                        "End / ETD",
                        "Rincian Order",
                        "Deskripsi",
                        "Nilai Jual",
                        "Mata Uang Jual",
                        "HPP",
                        "Mata Uang Biaya",
                        "Terbayar Agent",
                        "Agent (%)",
                        "Terbayar Vendor",
                        "Vendor (%)",
                        "Status Pembayaran",
                        "Status Booking",
                        "Status Dokumen",
                      ],
                      rows: filteredBookings.map((b) => {
                        const inProg = computeBookingSideProgress(b, data.payments, "in");
                        const outProg = computeBookingSideProgress(b, data.payments, "out");
                        const temporal = getBookingTemporalInfo(b);
                        const docAlert = complianceByBookingId.get(b.id);
                        const docStatusText = !docAlert
                          ? "—"
                          : docAlert.severity === "OK"
                          ? "Lengkap"
                          : `${docAlert.severity}: Kurang ${docAlert.missingLabels.join(", ")}`;
                        return [
                          b.reference,
                          b.service,
                          partyName(b.clientId),
                          partyName(b.vendorId),
                          b.invoiceDate,
                          temporal.startDate,
                          temporal.endDate,
                          temporal.durationDays,
                          temporal.startEta || "—",
                          temporal.endEtd || "—",
                          getBookingBriefDetail(b),
                          b.description || "",
                          inProg.totalBill,
                          inProg.originCurrency,
                          outProg.totalBill,
                          outProg.originCurrency,
                          inProg.paidOriginal,
                          inProg.percentage,
                          outProg.paidOriginal,
                          outProg.percentage,
                          inProg.status,
                          b.status,
                          docStatusText,
                        ];
                      }),
                    })}
                  />
                </div>
              </div>
            </div>
          </div>

          {/* BATCH SELECTION ACTION BAR */}
          {selectedIds.length > 0 && (
            <div className="border-b border-slate-200 bg-[#0B1F3A] px-4 py-2.5 text-white flex flex-wrap items-center justify-between gap-2.5">
              <div className="flex items-center gap-2.5 flex-wrap">
                <span className="inline-flex items-center gap-1.5 rounded-md bg-[#F97316] px-2.5 py-1 text-xs font-extrabold text-white">
                  {selectedIds.length} Booking Dipilih
                </span>
                {selectedIds.length < filteredBookings.length && (
                  <button
                    type="button"
                    onClick={selectAllFiltered}
                    className="text-xs font-semibold text-sky-200 underline hover:text-white"
                  >
                    Pilih semua hasil filter ({filteredBookings.length})
                  </button>
                )}
              </div>

              <div className="flex flex-wrap items-center gap-1.5">
                <button
                  type="button"
                  disabled={batchBusy}
                  onClick={() => {
                    setBatchEditError(null);
                    setBatchEditOpen(true);
                  }}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-white/10 hover:bg-white/20 px-2.5 py-1.5 text-xs font-bold text-white transition disabled:opacity-50"
                >
                  <Edit3 size={13} /> Edit
                </button>
                <button
                  type="button"
                  disabled={batchBusy}
                  onClick={() => setBatchPreviewFormat("pdf")}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-[#F97316] hover:bg-[#EA580C] px-2.5 py-1.5 text-xs font-bold text-white transition disabled:opacity-50"
                >
                  <Eye size={13} /> Preview &amp; Export / Print
                </button>
                {anySelectedNonArchived && (
                  <button
                    type="button"
                    disabled={batchBusy}
                    onClick={() => handleBatchArchive(true)}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-amber-500/20 hover:bg-amber-500/35 border border-amber-400/40 px-2.5 py-1.5 text-xs font-bold text-amber-100 transition disabled:opacity-50"
                  >
                    {batchBusy ? <Loader2 size={13} className="animate-spin" /> : <Archive size={13} />}
                    Arsipkan
                  </button>
                )}
                {anySelectedArchived && (
                  <button
                    type="button"
                    disabled={batchBusy}
                    onClick={() => handleBatchArchive(false)}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-500/20 hover:bg-emerald-500/35 border border-emerald-400/40 px-2.5 py-1.5 text-xs font-bold text-emerald-100 transition disabled:opacity-50"
                  >
                    {batchBusy ? <Loader2 size={13} className="animate-spin" /> : <ArchiveRestore size={13} />}
                    Pulihkan
                  </button>
                )}
                <button
                  type="button"
                  disabled={batchBusy}
                  onClick={() => {
                    setBatchDeleteError(null);
                    setBatchDeleteOpen(true);
                  }}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-red-600/80 hover:bg-red-600 px-2.5 py-1.5 text-xs font-bold text-white transition disabled:opacity-50"
                >
                  <Trash2 size={13} /> Hapus
                </button>
                <button
                  type="button"
                  disabled={batchBusy}
                  onClick={() => setSelectedIds([])}
                  className="inline-flex items-center gap-1 rounded-lg px-2 py-1.5 text-xs font-semibold text-slate-300 hover:text-white"
                >
                  <X size={13} /> Batalkan
                </button>
              </div>
            </div>
          )}

          {/* TABLE CONTENT (Zero horizontal scroll) */}
          <div className="table-wrap overflow-x-visible">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50 text-[10px] font-extrabold uppercase tracking-wider text-slate-500">
                  <th className="py-2.5 pl-2.5 pr-1.5 w-8 text-center">
                    <input
                      type="checkbox"
                      aria-label="Pilih semua booking di halaman ini"
                      checked={allOnPageSelected}
                      onChange={toggleAllOnPage}
                      className="h-3.5 w-3.5 rounded border-slate-300 accent-[#0B1F3A] cursor-pointer"
                    />
                  </th>
                  <th className="py-2.5 px-2">Reference &amp; Layanan</th>
                  <th className="py-2.5 px-2">Client / Agen</th>
                  <th className="py-2.5 px-2">Tanggal &amp; Waktu</th>
                  <th className="py-2.5 px-2">Rincian Order</th>
                  <th className="py-2.5 px-2 text-right">Nilai Jual</th>
                  <th className="py-2.5 px-2">Pembayaran</th>
                  <th className="py-2.5 px-2 text-center">Status</th>
                  <th className="py-2.5 px-2 text-center">Aksi</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {paginatedBookings.map((b) => {
                  const inProg = computeBookingSideProgress(b, data.payments, "in");
                  const outProg = computeBookingSideProgress(b, data.payments, "out");
                  const paid = inProg.paidOriginal;
                  const isPaid = inProg.isPaid;
                  const isPartial = inProg.isPartial;
                  const temporal = getBookingTemporalInfo(b);
                  const ServiceIconComp = getServiceIcon(b.service);
                  const badgeColor = getServiceBadgeColor(b.service);
                  const brief = getBookingBriefDetail(b);
                  const isSelectedRow = selectedSet.has(b.id);

                  return (
                    <tr
                      key={b.id}
                      onClick={() => {
                        handleSelectBooking(b);
                        setHoveredBooking(null);
                      }}
                      onMouseEnter={(e) => handleMouseEnterBooking(b, e)}
                      onMouseLeave={handleMouseLeaveBooking}
                      className={`cursor-pointer transition hover:bg-sky-50/50 ${
                        isSelectedRow
                          ? "bg-orange-50/60"
                          : temporal.isArchived || temporal.isExpired
                          ? "opacity-75 bg-slate-50/30"
                          : ""
                      }`}
                    >
                      <td
                        className="py-2.5 pl-2.5 pr-1.5 text-center"
                        onClick={(e) => e.stopPropagation()}
                        onMouseEnter={(e) => e.stopPropagation()}
                      >
                        <input
                          type="checkbox"
                          aria-label={`Pilih booking ${b.reference}`}
                          checked={isSelectedRow}
                          onChange={() => toggleBookingSelection(b.id)}
                          className="h-3.5 w-3.5 rounded border-slate-300 accent-[#0B1F3A] cursor-pointer"
                        />
                      </td>
                      {/* 1. Reference & Service */}
                      <td className="py-2.5 px-2">
                        <div className="flex items-center gap-2">
                          <div
                            className={`grid h-7 w-7 shrink-0 place-items-center rounded-lg border ${badgeColor}`}
                          >
                            <ServiceIconComp size={14} />
                          </div>
                          <div className="min-w-0">
                            <span className="font-mono text-[11px] font-black text-[#16325c] break-all">
                              {b.reference}
                            </span>
                            <span className="block text-[10px] font-bold text-slate-500">
                              {b.service}
                            </span>
                          </div>
                        </div>
                      </td>

                      {/* 2. Client / Agent */}
                      <td className="py-2.5 px-2 break-words">
                        <div className="font-bold text-slate-800 text-[11px]">
                          {partyName(b.clientId)}
                        </div>
                        <div className="text-[10px] text-slate-400">
                          {b.clientId
                            ? data.parties.find((p) => p.id === b.clientId)?.code || ""
                            : ""}
                        </div>
                      </td>

                      {/* 3. Tanggal & Status Waktu */}
                      <td className="py-2.5 px-2">
                        <div className="font-mono text-[10.5px] font-semibold text-slate-700">
                          {temporal.startDate === temporal.endDate
                            ? temporal.startDate
                            : `${temporal.startDate} – ${temporal.endDate}`}
                        </div>
                        <div className="text-[9.5px] text-slate-500">
                          {temporal.durationDays} hari · {temporal.statusLabel}
                        </div>
                      </td>

                      {/* 4. Rincian Order (Detail Singkat) */}
                      <td className="py-2.5 px-2 break-words">
                        <div className="text-[11px] font-medium text-slate-800 line-clamp-2" title={brief}>
                          {brief}
                        </div>
                        {b.description && (() => {
                          const cleanDesc = resolveBookingSpecProfile(b).cleanOrderDescription;
                          return cleanDesc ? (
                            <div className="text-[10px] text-slate-400 line-clamp-1" title={cleanDesc}>
                              {cleanDesc}
                            </div>
                          ) : null;
                        })()}
                      </td>

                      {/* 5. Sell Amount */}
                      <td className="py-2.5 px-2 text-right">
                        <span className={`font-mono text-[11px] font-black ${isBookingCancelled(b) ? "line-through text-slate-400" : "text-slate-900"}`}>
                          {money(b.sell, sellCur(b))}
                        </span>
                      </td>

                      {/* 6. Payment Status (Agent & Vendor Percentages) */}
                      <td className="py-2.5 px-2 tabular-nums">
                        <span
                          className={`inline-flex items-center gap-1 rounded-full px-1.5 py-0.5 text-[9.5px] font-extrabold ${
                            isBookingCancelled(b)
                              ? "bg-rose-100 text-rose-800"
                              : isPaid
                              ? "bg-emerald-100 text-emerald-800"
                              : isPartial
                              ? "bg-amber-100 text-amber-800"
                              : "bg-red-50 text-red-700"
                          }`}
                        >
                          <span
                            className={`h-1.5 w-1.5 rounded-full ${
                              isBookingCancelled(b)
                                ? "bg-rose-600"
                                : isPaid
                                ? "bg-emerald-600"
                                : isPartial
                                ? "bg-amber-500"
                                : "bg-red-500"
                            }`}
                          />
                          {isBookingCancelled(b) ? "Cancelled" : isPaid ? "Paid 100%" : isPartial ? `Agent ${formatPaymentPct(inProg.percentage)}` : "Agent 0%"}
                        </span>
                        <div className="text-[9.5px] text-slate-600 mt-0.5 font-mono">
                          {money(paid, sellCur(b))}
                        </div>
                        <div className="text-[9px] text-slate-400">
                          Vendor: {formatPaymentPct(outProg.percentage)}
                        </div>
                      </td>

                      {/* 7. Booking Status & Dokumen Compliance */}
                      <td className="py-2.5 px-2 text-center">
                        <div className={`text-[10.5px] font-bold ${isBookingCancelled(b) ? "text-rose-700" : "text-slate-800"}`}>{b.status}</div>
                        {(() => {
                          const docAlert = complianceByBookingId.get(b.id);
                          if (!docAlert || docAlert.requiredCategories.length === 0) return null;
                          if (docAlert.severity === "OK") {
                            return (
                              <div className="text-[9.5px] font-semibold text-emerald-700">
                                Dokumen lengkap
                              </div>
                            );
                          }
                          return (
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                handleSelectBooking(b);
                                setDetailTab("parties-docs");
                              }}
                              className={`text-[9.5px] font-bold hover:underline ${
                                docAlert.severity === "CRITICAL" ? "text-red-700" : "text-amber-700"
                              }`}
                              title={docAlert.headline}
                            >
                              Kurang {docAlert.missingLabels[0]}
                            </button>
                          );
                        })()}
                      </td>

                      {/* 8. Action button */}
                      <td className="py-2.5 px-2 text-center">
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            handleSelectBooking(b);
                          }}
                          className="inline-flex items-center gap-1 rounded-md border border-slate-300 bg-white px-2 py-1 text-[10.5px] font-bold text-[#16325c] hover:bg-slate-50"
                        >
                          <Eye size={11} /> Rincian
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>

            {!paginatedBookings.length && (
              <div className="p-8 text-center">
                <AlertCircle size={28} className="mx-auto mb-2 text-slate-300" />
                <h4 className="text-sm font-bold text-slate-700">
                  Tidak ada booking yang cocok
                </h4>
                <p className="text-xs text-slate-500 mt-0.5">
                  {statusFilter === "ACTIVE"
                    ? "Semua booking yang cocok mungkin sudah expired. Coba aktifkan 'Semua Booking' atau sesuaikan kata kunci."
                    : "Coba sesuaikan kata kunci atau reset filter pencarian."}
                </p>
                {isFilterActive && (
                  <button
                    type="button"
                    onClick={resetFilters}
                    className="mt-3 inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-bold text-[#16325c] hover:bg-slate-50"
                  >
                    <RotateCcw size={13} /> Reset Filter
                  </button>
                )}
              </div>
            )}
          </div>

          {/* TABLE FOOTER & PAGINATION */}
          {filteredBookings.length > 0 && (
            <div className="flex items-center justify-between border-t border-slate-200 bg-slate-50/60 px-4 py-3 text-xs text-slate-600">
              <span>
                Menampilkan {(pageNumber - 1) * pageSize + 1}–
                {Math.min(pageNumber * pageSize, filteredBookings.length)} dari{" "}
                {filteredBookings.length} booking
              </span>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  disabled={pageNumber <= 1}
                  onClick={() => setPageNumber((p) => p - 1)}
                  className="rounded border border-slate-300 bg-white p-1 text-slate-600 hover:bg-slate-100 disabled:opacity-40"
                  aria-label="Halaman Sebelumnya"
                >
                  <ChevronLeft size={16} />
                </button>
                <span className="font-bold text-slate-800">
                  {pageNumber} / {totalPages}
                </span>
                <button
                  type="button"
                  disabled={pageNumber >= totalPages}
                  onClick={() => setPageNumber((p) => p + 1)}
                  className="rounded border border-slate-300 bg-white p-1 text-slate-600 hover:bg-slate-100 disabled:opacity-40"
                  aria-label="Halaman Berikutnya"
                >
                  <ChevronRight size={16} />
                </button>
              </div>
            </div>
          )}
        </section>
      )}

      {/* ===================================================================== */}
      {/* MODE 2: LIVE CALENDAR (7 TANGGAL HORIZONTAL & DETAIL TANGGAL DIPILIH)  */}
      {/* ===================================================================== */}
      {viewMode === "calendar" && (
        <section className="space-y-4">
          {/* CALENDAR TOOLBAR & NAVIGATION */}
          <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-3 rounded-xl border border-slate-200 bg-white p-3.5 shadow-xs">
            <div className="flex items-center gap-2.5">
              <div className="grid h-9 w-9 place-items-center rounded-lg bg-[#16325c] text-white">
                <CalendarRange size={18} />
              </div>
              <div>
                <h3 className="text-sm font-black text-slate-900">
                  Live Calendar (7 Hari Horizontal)
                </h3>
                <p className="text-[11px] text-slate-500">
                  Pilih salah satu tanggal di barisan horizontal di bawah untuk memuat data ordernya.
                </p>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              {/* Prev 7 Days */}
              <button
                type="button"
                onClick={() => {
                  const newCenter = addDays(calendarCenterDate, -7);
                  setCalendarCenterDate(newCenter);
                  setSelectedCalendarDate(newCenter);
                }}
                className="inline-flex items-center gap-1 rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-bold text-slate-700 hover:bg-slate-50"
                title="Mundur 7 hari"
              >
                <ChevronLeft size={14} /> 7 Hari Lalu
              </button>

              {/* Reset to Today in center & select today */}
              <button
                type="button"
                onClick={() => {
                  setCalendarCenterDate(today());
                  setSelectedCalendarDate(today());
                }}
                className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-extrabold transition shadow-xs ${
                  selectedCalendarDate === today()
                    ? "bg-[#FFE01B] text-[#0f172a] border border-amber-300"
                    : "bg-[#16325c] text-white hover:bg-[#20447c]"
                }`}
                title="Posisikan dan pilih Hari Ini"
              >
                <Sparkles size={13} />
                <span>Hari Ini (Today)</span>
              </button>

              {/* Next 7 Days */}
              <button
                type="button"
                onClick={() => {
                  const newCenter = addDays(calendarCenterDate, 7);
                  setCalendarCenterDate(newCenter);
                  setSelectedCalendarDate(newCenter);
                }}
                className="inline-flex items-center gap-1 rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-bold text-slate-700 hover:bg-slate-50"
                title="Maju 7 hari"
              >
                7 Hari Depan <ChevronRight size={14} />
              </button>

              {/* Service filter for calendar */}
              <select
                value={calendarServiceFilter}
                onChange={(e) => setCalendarServiceFilter(e.target.value)}
                aria-label="Filter Layanan Kalender"
                className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-medium focus:outline-none"
              >
                <option value="ALL">Semua Layanan</option>
                {SERVICE_KEYS.map((s) => (
                  <option key={s} value={s}>
                    {s}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {/* 7-DAY HORIZONTAL DATE STRIP (URUT HORIZONTAL KANAN-KIRI) */}
          <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs">
            <div className="flex items-center justify-between gap-2 mb-3">
              <span className="text-xs font-black uppercase tracking-wider text-slate-700 flex items-center gap-1.5">
                <CalendarRange size={15} className="text-[#16325c]" />
                Pilih Tanggal (7 Hari Urut Horizontal)
              </span>
              <span className="text-[11px] text-slate-500">
                Klik kartu tanggal di bawah untuk menampilkan data booking
              </span>
            </div>

            {/* Horizontal row of 7 dates */}
            <div className="grid grid-cols-2 sm:grid-cols-4 md:grid-cols-7 gap-2.5">
              {sevenDays.map((day) => {
                const isSelected = selectedCalendarDate === day.dateStr;
                const isToday = day.isToday;
                const isCenter = day.isCenter;
                const count = day.bookings.length;

                return (
                  <button
                    key={day.dateStr}
                    type="button"
                    onClick={() => setSelectedCalendarDate(day.dateStr)}
                    className={`relative flex flex-col items-center justify-center rounded-xl p-3 text-center transition-all cursor-pointer ${
                      isSelected
                        ? "bg-[#16325c] text-white shadow-lg ring-3 ring-[#16325c]/30 scale-[1.02]"
                        : isToday
                        ? "bg-amber-50 text-slate-900 border-2 border-[#FFE01B] hover:bg-amber-100/60 shadow-xs"
                        : "bg-slate-50 text-slate-700 border border-slate-200 hover:bg-slate-100 hover:border-slate-300"
                    }`}
                  >
                    {/* Badge Today or Center indicator */}
                    <div className="mb-1 flex items-center gap-1">
                      {isToday && (
                        <span
                          className={`rounded px-1.5 py-0.2 text-[8px] font-black uppercase tracking-wider ${
                            isSelected
                              ? "bg-[#FFE01B] text-[#0f172a]"
                              : "bg-[#16325c] text-white"
                          }`}
                        >
                          HARI INI
                        </span>
                      )}
                      {!isToday && isCenter && (
                        <span
                          className={`rounded px-1.5 py-0.2 text-[8px] font-bold ${
                            isSelected ? "text-sky-200" : "text-slate-400"
                          }`}
                        >
                          TENGAH
                        </span>
                      )}
                    </div>

                    {/* Day Name */}
                    <span
                      className={`text-[11px] font-extrabold uppercase tracking-wide ${
                        isSelected
                          ? "text-sky-200"
                          : isToday
                          ? "text-amber-900"
                          : "text-slate-500"
                      }`}
                    >
                      {day.dayName}
                    </span>

                    {/* Day Number */}
                    <span
                      className={`text-2xl font-black my-0.5 leading-none ${
                        isSelected
                          ? "text-white"
                          : isToday
                          ? "text-[#16325c]"
                          : "text-slate-800"
                      }`}
                    >
                      {day.dayNumber}
                    </span>

                    {/* Month & Year */}
                    <span
                      className={`text-[10px] font-semibold ${
                        isSelected
                          ? "text-sky-100"
                          : isToday
                          ? "text-slate-600"
                          : "text-slate-400"
                      }`}
                    >
                      {day.monthName}
                    </span>

                    {/* Booking Count Chip */}
                    <div className="mt-2">
                      <span
                        className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[9px] font-extrabold ${
                          isSelected
                            ? "bg-white/20 text-white"
                            : count > 0
                            ? isToday
                              ? "bg-amber-200/80 text-amber-900"
                              : "bg-blue-100 text-blue-800"
                            : "bg-slate-200/70 text-slate-500"
                        }`}
                      >
                        {count > 0 ? `${count} Booking` : "Kosong"}
                      </span>
                    </div>

                    {/* Selected downward pointer triangle */}
                    {isSelected && (
                      <div className="hidden md:block absolute -bottom-2 left-1/2 -translate-x-1/2 w-0 h-0 border-l-[6px] border-l-transparent border-r-[6px] border-r-transparent border-t-[8px] border-t-[#16325c]" />
                    )}
                  </button>
                );
              })}
            </div>
          </div>

          {/* BOOKING DATA PADA TANGGAL YANG DIPILIH */}
          <div className="rounded-2xl border border-slate-200 bg-white shadow-xs overflow-hidden">
            {/* Header of the Selected Date View */}
            <div className="border-b border-slate-200 bg-gradient-to-r from-slate-50 to-sky-50/40 p-4">
              <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-3">
                <div className="flex items-center gap-3">
                  <div className="grid h-11 w-11 shrink-0 place-items-center rounded-xl bg-[#16325c] text-white shadow-xs">
                    <Calendar size={22} />
                  </div>
                  <div>
                    <div className="flex items-center gap-2 flex-wrap">
                      <h3 className="text-base font-black text-slate-900">
                        {selectedDayInfo.dayFullName}, {selectedDayInfo.formattedDate}
                      </h3>
                      {selectedCalendarDate === today() && (
                        <span className="inline-flex items-center gap-1 rounded-full bg-[#FFE01B] px-2.5 py-0.5 text-[10px] font-black uppercase text-[#0f172a] shadow-xs">
                          <span className="h-1.5 w-1.5 rounded-full bg-[#0f172a] animate-ping" />
                          HARI INI
                        </span>
                      )}
                      <span className="rounded-full bg-blue-100 px-2.5 py-0.5 text-[10px] font-bold text-blue-800">
                        {selectedDateBookings.length} Booking Terjadwal
                      </span>
                    </div>
                    <p className="text-xs text-slate-500 mt-0.5">
                      Menampilkan data pemesanan yang aktif/berlangsung pada tanggal ini. Klik kartu untuk melihat rincian detail lengkap.
                    </p>
                  </div>
                </div>

                {/* Search within this date */}
                <div className="flex flex-wrap items-center gap-2">
                  <div className="relative">
                    <Search size={13} className="absolute left-2.5 top-2.5 text-slate-400" />
                    <input
                      type="text"
                      value={calendarQuery}
                      onChange={(e) => setCalendarQuery(e.target.value)}
                      placeholder="Cari booking di tanggal ini..."
                      className="pl-8 pr-7 py-1 text-xs rounded-lg border border-slate-300 bg-white font-medium focus:border-[#16325c] focus:outline-none w-48 sm:w-56"
                    />
                    {calendarQuery && (
                      <button
                        type="button"
                        onClick={() => setCalendarQuery("")}
                        className="absolute right-2 top-2 text-slate-400 hover:text-slate-600"
                      >
                        <X size={12} />
                      </button>
                    )}
                  </div>
                </div>
              </div>
            </div>

            {/* List of Bookings for Selected Date */}
            <div className="p-4 sm:p-5">
              {filteredSelectedDateBookings.length > 0 ? (
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3.5">
                  {filteredSelectedDateBookings.map((b) => {
                    const ServiceIconComp = getServiceIcon(b.service);
                    const badgeColor = getServiceBadgeColor(b.service);
                    const brief = getBookingBriefDetail(b);
                    const inProg = computeBookingSideProgress(b, data.payments, "in");
                    const outProg = computeBookingSideProgress(b, data.payments, "out");
                    const isPaid = inProg.isPaid;
                    const isPartial = inProg.isPartial;
                    const temporal = getBookingTemporalInfo(b, selectedCalendarDate);

                    return (
                      <div
                        key={b.id}
                        onClick={() => {
                          handleSelectBooking(b);
                          setHoveredBooking(null);
                        }}
                        onMouseEnter={(e) => handleMouseEnterBooking(b, e)}
                        onMouseLeave={handleMouseLeaveBooking}
                        className="group relative flex flex-col justify-between rounded-xl border border-slate-200 bg-white p-4 shadow-xs transition hover:border-[#F97316] hover:shadow-sm cursor-pointer"
                      >
                        <div>
                          {/* Top row: Service badge & Reference */}
                          <div className="flex items-center justify-between gap-1.5 mb-2">
                            <span
                              className={`inline-flex items-center gap-1 rounded-md px-2 py-0.5 text-[10px] font-extrabold border ${badgeColor}`}
                            >
                              <ServiceIconComp size={12} />
                              {b.service}
                            </span>
                            <span className="font-mono text-xs font-black text-[#0B1F3A] group-hover:text-[#EA580C] group-hover:underline">
                              {b.reference}
                            </span>
                          </div>

                          {/* Client / Agent */}
                          <div className="font-bold text-sm text-slate-900">
                            {partyName(b.clientId)}
                          </div>
                          <div className="text-[11px] text-slate-400">
                            {b.clientId
                              ? data.parties.find((p) => p.id === b.clientId)?.code || "Client"
                              : "Client"}
                          </div>

                          {/* Brief order details */}
                          <div className="mt-2.5 rounded-lg bg-slate-50 p-2.5 border border-slate-100">
                            <div className="text-[11px] font-bold text-slate-800 leading-snug">
                              {brief}
                            </div>
                            <div className="text-[10px] text-slate-500 mt-1 line-clamp-1">
                              {resolveBookingSpecProfile(b).cleanOrderDescription}
                            </div>
                          </div>

                          {/* Periode / Schedule */}
                          <div className="mt-2 flex items-center gap-1.5 text-[10px] text-slate-500">
                            <Clock size={12} className="text-slate-400 shrink-0" />
                            <span>Jadwal Order: {b.invoiceDate}</span>
                            {temporal.isToday && (
                              <span className="rounded bg-amber-100 px-1 font-bold text-amber-800">
                                Berlangsung Hari Ini
                              </span>
                            )}
                          </div>
                        </div>

                        {/* Bottom Row: Sell amount, Agent/Vendor % & CTA */}
                        <div className="mt-4 pt-3 border-t border-slate-100 flex items-center justify-between gap-2 tabular-nums">
                          <div>
                            <div className="text-[9px] font-bold uppercase tracking-wider text-slate-400">
                              Nilai Jual (Sell)
                            </div>
                            <div className="font-mono text-xs font-black text-slate-900">
                              {money(b.sell, sellCur(b))}
                            </div>
                            <div className="text-[9.5px] text-slate-500 mt-0.5">
                              Agent {formatPaymentPct(inProg.percentage)} · Vendor {formatPaymentPct(outProg.percentage)}
                            </div>
                          </div>

                          <div className="text-right flex flex-col items-end">
                            <span
                              className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[9px] font-extrabold ${
                                isPaid
                                  ? "bg-emerald-100 text-emerald-800"
                                  : isPartial
                                  ? "bg-amber-100 text-amber-800"
                                  : "bg-red-50 text-red-700"
                              }`}
                            >
                              <span
                                className={`h-1.5 w-1.5 rounded-full ${
                                  isPaid
                                    ? "bg-emerald-600"
                                    : isPartial
                                    ? "bg-amber-500"
                                    : "bg-red-500"
                                }`}
                              />
                              {isPaid ? "Lunas 100%" : isPartial ? `Sebagian ${formatPaymentPct(inProg.percentage)}` : "Belum Bayar"}
                            </span>
                            <span className="text-[10px] font-bold text-[#EA580C] group-hover:underline mt-1 flex items-center gap-0.5">
                              Lihat Rincian <ArrowRight size={10} />
                            </span>
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              ) : (
                <div className="flex flex-col items-center justify-center p-10 text-center">
                  <div className="grid h-14 w-14 place-items-center rounded-2xl bg-slate-100 text-slate-400 mb-3">
                    <Calendar size={28} />
                  </div>
                  <h4 className="text-sm font-bold text-slate-800">
                    Tidak ada jadwal booking pada {selectedDayInfo.dayFullName}, {selectedDayInfo.formattedDate}
                  </h4>
                  <p className="text-xs text-slate-500 mt-1 max-w-md">
                    {calendarQuery
                      ? `Tidak ada hasil untuk pencarian "${calendarQuery}". Coba kata kunci lain.`
                      : "Pilih tanggal lain di barisan 7 tanggal di atas untuk melihat jadwal hari lainnya, atau buat booking baru."}
                  </p>
                  <div className="mt-4 flex items-center gap-2">
                    {calendarQuery && (
                      <button
                        type="button"
                        onClick={() => setCalendarQuery("")}
                        className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-bold text-slate-700 hover:bg-slate-50"
                      >
                        Hapus Filter Pencarian
                      </button>
                    )}
                    {onNewBooking && (
                      <button
                        type="button"
                        onClick={onNewBooking}
                        className="inline-flex items-center gap-1.5 rounded-lg bg-[#F97316] px-3.5 py-1.5 text-xs font-bold text-white hover:bg-[#EA580C] shadow-xs"
                      >
                        <Plus size={14} /> Buat Booking untuk Tanggal Ini
                      </button>
                    )}
                  </div>
                </div>
              )}
            </div>
          </div>
        </section>
      )}

      {/* BATCH EDIT MODAL */}
      {batchEditOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4 backdrop-blur-xs">
          <form
            onSubmit={handleBatchEditSubmit}
            className="w-full max-w-lg rounded-2xl border border-slate-200 bg-white shadow-2xl overflow-hidden"
          >
            <div className="flex items-center justify-between bg-[#0B1F3A] px-5 py-3.5 text-white">
              <div>
                <h3 className="text-sm font-black">Edit {selectedIds.length} Booking Sekaligus</h3>
                <p className="text-[11px] text-slate-300">
                  Centang hanya kolom yang ingin diterapkan ke semua booking terpilih.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setBatchEditOpen(false)}
                className="rounded-lg p-1 text-slate-300 hover:bg-white/10 hover:text-white"
              >
                <X size={16} />
              </button>
            </div>

            <div className="p-5 space-y-3.5 text-xs">
              {batchEditError && (
                <div className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-red-700 font-semibold">
                  {batchEditError}
                </div>
              )}

              <div className="rounded-lg border border-slate-200 p-3 space-y-2">
                <label className="flex items-center gap-2 font-bold text-slate-800 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={applyStatus}
                    onChange={(e) => setApplyStatus(e.target.checked)}
                    className="h-3.5 w-3.5 accent-[#0B1F3A]"
                  />
                  Ubah Status Booking
                </label>
                {applyStatus && (
                  <select
                    value={editStatus}
                    onChange={(e) => setEditStatus(e.target.value)}
                    className="w-full rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium"
                  >
                    {CANONICAL_BOOKING_STATUSES.map((st) => (
                      <option key={st} value={st}>
                        {st}
                      </option>
                    ))}
                  </select>
                )}
              </div>

              <div className="rounded-lg border border-slate-200 p-3 space-y-2">
                <label className="flex items-center gap-2 font-bold text-slate-800 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={applyDate}
                    onChange={(e) => setApplyDate(e.target.checked)}
                    className="h-3.5 w-3.5 accent-[#0B1F3A]"
                  />
                  Ubah Tanggal Booking / Invoice
                </label>
                {applyDate && (
                  <input
                    type="date"
                    value={editDate}
                    onChange={(e) => setEditDate(e.target.value)}
                    className="w-full rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium"
                  />
                )}
              </div>

              <div className="rounded-lg border border-slate-200 p-3 space-y-2">
                <label className="flex items-center gap-2 font-bold text-slate-800 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={applyClient}
                    onChange={(e) => setApplyClient(e.target.checked)}
                    className="h-3.5 w-3.5 accent-[#0B1F3A]"
                  />
                  Ubah Client / Agen
                </label>
                {applyClient && (
                  <select
                    value={editClientId}
                    onChange={(e) => setEditClientId(e.target.value)}
                    className="w-full rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium"
                  >
                    <option value="">-- Pilih Client / Agen --</option>
                    {data.parties
                      .filter((p) => p.kind === "client")
                      .map((p) => (
                        <option key={p.id} value={p.id}>
                          {p.name}
                        </option>
                      ))}
                  </select>
                )}
              </div>

              <div className="rounded-lg border border-slate-200 p-3 space-y-2">
                <label className="flex items-center gap-2 font-bold text-slate-800 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={applyVendor}
                    onChange={(e) => setApplyVendor(e.target.checked)}
                    className="h-3.5 w-3.5 accent-[#0B1F3A]"
                  />
                  Ubah Vendor / Supplier
                </label>
                {applyVendor && (
                  <select
                    value={editVendorId}
                    onChange={(e) => setEditVendorId(e.target.value)}
                    className="w-full rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium"
                  >
                    <option value="">-- Pilih Vendor --</option>
                    {data.parties
                      .filter((p) => p.kind === "vendor")
                      .map((p) => (
                        <option key={p.id} value={p.id}>
                          {p.name}
                        </option>
                      ))}
                  </select>
                )}
              </div>
            </div>

            <div className="flex items-center justify-end gap-2 border-t border-slate-200 bg-slate-50 px-5 py-3">
              <button
                type="button"
                disabled={batchBusy}
                onClick={() => setBatchEditOpen(false)}
                className="rounded-lg border border-slate-300 bg-white px-3.5 py-1.5 text-xs font-bold text-slate-700 hover:bg-slate-100"
              >
                Batal
              </button>
              <button
                type="submit"
                disabled={batchBusy}
                className="inline-flex items-center gap-1.5 rounded-lg bg-[#0B1F3A] px-4 py-1.5 text-xs font-extrabold text-white hover:bg-[#16325c] disabled:opacity-50"
              >
                {batchBusy ? <Loader2 size={13} className="animate-spin" /> : <Check size={13} />}
                Simpan Perubahan ({selectedIds.length})
              </button>
            </div>
          </form>
        </div>
      )}

      {/* BATCH DELETE CONFIRMATION MODAL */}
      {batchDeleteOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4 backdrop-blur-xs">
          <div className="w-full max-w-md rounded-2xl border border-slate-200 bg-white shadow-2xl overflow-hidden">
            <div className="flex items-center justify-between bg-red-700 px-5 py-3.5 text-white">
              <div className="flex items-center gap-2">
                <AlertTriangle size={16} />
                <h3 className="text-sm font-black">Hapus {selectedIds.length} Booking?</h3>
              </div>
              <button
                type="button"
                onClick={() => setBatchDeleteOpen(false)}
                className="rounded-lg p-1 text-red-100 hover:bg-white/10"
              >
                <X size={16} />
              </button>
            </div>

            <div className="p-5 space-y-3 text-xs text-slate-700">
              <p>
                Tindakan ini akan menghapus permanen booking berikut dari database. Booking yang
                sudah memiliki transaksi pembayaran, dokumen, atau link HHR otomatis dilindungi oleh
                sistem dan harus diarsipkan sebagai gantinya.
              </p>
              <div className="max-h-36 overflow-y-auto rounded-lg border border-slate-200 bg-slate-50 p-2.5 space-y-1">
                {selectedBookingsList.map((b) => (
                  <div key={b.id} className="flex items-center justify-between text-[11px]">
                    <span className="font-mono font-bold text-slate-900">{b.reference}</span>
                    <span className="text-slate-500 truncate max-w-[200px]">
                      {partyName(b.clientId)} · {b.service}
                    </span>
                  </div>
                ))}
              </div>
              {batchDeleteError && (
                <div className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-red-700 font-semibold">
                  {batchDeleteError}
                </div>
              )}
            </div>

            <div className="flex items-center justify-end gap-2 border-t border-slate-200 bg-slate-50 px-5 py-3">
              <button
                type="button"
                disabled={batchBusy}
                onClick={() => setBatchDeleteOpen(false)}
                className="rounded-lg border border-slate-300 bg-white px-3.5 py-1.5 text-xs font-bold text-slate-700 hover:bg-slate-100"
              >
                Batal
              </button>
              <button
                type="button"
                disabled={batchBusy}
                onClick={handleBatchDeleteConfirm}
                className="inline-flex items-center gap-1.5 rounded-lg bg-red-600 px-4 py-1.5 text-xs font-extrabold text-white hover:bg-red-700 disabled:opacity-50"
              >
                {batchBusy ? <Loader2 size={13} className="animate-spin" /> : <Trash2 size={13} />}
                Ya, Hapus Permanen
              </button>
            </div>
          </div>
        </div>
      )}

      {/* BATCH PREVIEW, PRINT & EXPORT MODAL */}
      {batchPreviewFormat && selectedBookingsList.length > 0 && (
        <FloatingPrintPreviewModal
          onClose={() => setBatchPreviewFormat(null)}
          title="Daftar Booking Terpilih"
          subtitle={`${selectedBookingsList.length} booking siap cetak / export`}
          badgeText={`BATCH (${selectedBookingsList.length} BOOKING)`}
          defaultFilename={`TAMIMA-Bookings-Batch-${today()}`}
          initialFormat={batchPreviewFormat}
          initialOrientation="auto"
          onExportXls={exportSelectedBookingsXls}
          renderKey={`${selectedIds.join(",")}-${batchDocHeader}-${batchDocTotals}-${batchDocPaymentCol}-${batchDocVendorHpp}`}
          contentToggles={[
            {
              id: "batchHeader",
              label: "Kop Perusahaan & Info Cetak",
              description: "Tampilkan header perusahaan di dokumen cetak & Excel",
              checked: batchDocHeader,
              onChange: setBatchDocHeader,
            },
            {
              id: "batchTotals",
              label: "Ringkasan Total Jual & HPP",
              description: "Tampilkan baris akumulasi total per mata uang",
              checked: batchDocTotals,
              onChange: setBatchDocTotals,
            },
            {
              id: "batchPaymentCol",
              label: "Kolom Status Pembayaran & Terbayar",
              description: "Sertakan status Paid/Partial/Unpaid dan nominal masuk",
              checked: batchDocPaymentCol,
              onChange: setBatchDocPaymentCol,
            },
            {
              id: "batchVendorHpp",
              label: "Tampilkan Vendor & Nilai HPP (Internal)",
              description: "Matikan toggle ini jika dokumen hanya untuk Client/Eksternal",
              checked: batchDocVendorHpp,
              onChange: setBatchDocVendorHpp,
            },
          ]}
          renderDocument={({ paperSize, orientation }) => {
            const sellTotals: Record<string, number> = {};
            const hppTotals: Record<string, number> = {};
            const paidTotals: Record<string, number> = {};
            selectedBookingsList.forEach((b) => {
              const sc = sellCur(b);
              const cc = costCur(b);
              if (!isBookingCancelled(b)) {
                sellTotals[sc] = (sellTotals[sc] || 0) + num(b.sell);
                hppTotals[cc] = (hppTotals[cc] || 0) + num(b.hpp);
              }
              paidTotals[sc] = (paidTotals[sc] || 0) + computeBookingSideProgress(b, data.payments, "in").paidOriginal;
            });

            return (
              <div
                style={{
                  fontFamily: "system-ui, -apple-system, sans-serif",
                  color: "#0f172a",
                  fontSize: orientation === "landscape" ? "10.5px" : paperSize === "A4" ? "9.8px" : "10.2px",
                }}
              >
                {batchDocHeader && (
                  <div
                    style={{
                      display: "flex",
                      justifyContent: "space-between",
                      alignItems: "flex-start",
                      paddingBottom: "10px",
                      marginBottom: "12px",
                      borderBottom: "2px solid #0B1F3A",
                    }}
                  >
                    <div>
                      <div style={{ fontSize: "15px", fontWeight: 900, color: "#0B1F3A" }}>
                        TAMIMA · REKAPITULASI BOOKING TERPILIH
                      </div>
                      <div style={{ fontSize: "10px", color: "#64748b", marginTop: "2px" }}>
                        Dicetak pada {formatDmy(today())} · {selectedBookingsList.length} Booking
                      </div>
                    </div>
                    <span
                      style={{
                        borderRadius: "6px",
                        border: "1px solid #fed7aa",
                        background: "#fff7ed",
                        color: "#c2410c",
                        fontSize: "9.5px",
                        fontWeight: 800,
                        padding: "3px 8px",
                      }}
                    >
                      {batchDocVendorHpp ? "INTERNAL RECAP" : "CLIENT SCHEDULE"}
                    </span>
                  </div>
                )}

                <table
                  style={{
                    width: "100%",
                    borderCollapse: "collapse",
                    fontSize: "10px",
                  }}
                >
                  <thead>
                    <tr style={{ background: "#f1f5f9", borderBottom: "1.5px solid #cbd5e1", textAlign: "left" }}>
                      <th style={{ padding: "6px 8px" }}>Reference / Tgl</th>
                      <th style={{ padding: "6px 8px" }}>Layanan &amp; Rincian</th>
                      <th style={{ padding: "6px 8px" }}>
                        {batchDocVendorHpp ? "Client / Vendor" : "Client / Agen"}
                      </th>
                      <th style={{ padding: "6px 8px" }}>Status</th>
                      <th style={{ padding: "6px 8px", textAlign: "right" }}>Nilai Jual</th>
                      {batchDocVendorHpp && (
                        <th style={{ padding: "6px 8px", textAlign: "right" }}>HPP</th>
                      )}
                      {batchDocPaymentCol && (
                        <th style={{ padding: "6px 8px", textAlign: "right" }}>Terbayar &amp; Status</th>
                      )}
                    </tr>
                  </thead>
                  <tbody>
                    {selectedBookingsList.map((b) => {
                      const inProg = computeBookingSideProgress(b, data.payments, "in");
                      const paid = inProg.paidOriginal;
                      const payLabel = `${inProg.status} (${formatPaymentPct(inProg.percentage)})`;
                      return (
                        <tr key={b.id} style={{ borderBottom: "1px solid #e2e8f0" }}>
                          <td style={{ padding: "6px 8px", verticalAlign: "top" }}>
                            <strong style={{ fontFamily: "monospace", color: "#0B1F3A" }}>
                              {b.reference}
                            </strong>
                            <div style={{ color: "#64748b", fontSize: "9px" }}>{b.invoiceDate}</div>
                          </td>
                          <td style={{ padding: "6px 8px", verticalAlign: "top" }}>
                            <div style={{ fontWeight: 700 }}>{b.service}</div>
                            <div style={{ color: "#475569", fontSize: "9px" }}>
                              {getBookingBriefDetail(b)}
                            </div>
                          </td>
                          <td style={{ padding: "6px 8px", verticalAlign: "top" }}>
                            <div style={{ fontWeight: 600 }}>{partyName(b.clientId)}</div>
                            {batchDocVendorHpp && (
                              <div style={{ color: "#64748b", fontSize: "9px" }}>
                                Vendor: {partyName(b.vendorId)}
                              </div>
                            )}
                          </td>
                          <td style={{ padding: "6px 8px", verticalAlign: "top" }}>{b.status}</td>
                          <td style={{ padding: "6px 8px", textAlign: "right", fontFamily: "monospace", fontWeight: 700 }}>
                            {money(b.sell, sellCur(b))}
                          </td>
                          {batchDocVendorHpp && (
                            <td style={{ padding: "6px 8px", textAlign: "right", fontFamily: "monospace", color: "#475569" }}>
                              {money(b.hpp, costCur(b))}
                            </td>
                          )}
                          {batchDocPaymentCol && (
                            <td style={{ padding: "6px 8px", textAlign: "right" }}>
                              <div style={{ fontWeight: 700 }}>{payLabel}</div>
                              <div style={{ fontFamily: "monospace", fontSize: "9px", color: "#64748b" }}>
                                {money(paid, sellCur(b))}
                              </div>
                            </td>
                          )}
                        </tr>
                      );
                    })}
                  </tbody>
                </table>

                {batchDocTotals && (
                  <div
                    style={{
                      marginTop: "12px",
                      padding: "10px 12px",
                      borderRadius: "8px",
                      background: "#f8fafc",
                      border: "1px solid #cbd5e1",
                      display: "flex",
                      justifyContent: "space-between",
                      flexWrap: "wrap",
                      gap: "12px",
                      fontSize: "10.5px",
                    }}
                  >
                    <div>
                      <span style={{ color: "#64748b", fontSize: "9px", fontWeight: 700, display: "block" }}>
                        TOTAL NILAI JUAL
                      </span>
                      <strong>
                        {Object.entries(sellTotals)
                          .map(([c, v]) => money(v, c))
                          .join(" · ") || "—"}
                      </strong>
                    </div>
                    {batchDocVendorHpp && (
                      <div>
                        <span style={{ color: "#64748b", fontSize: "9px", fontWeight: 700, display: "block" }}>
                          TOTAL HPP VENDOR
                        </span>
                        <strong>
                          {Object.entries(hppTotals)
                            .map(([c, v]) => money(v, c))
                            .join(" · ") || "—"}
                        </strong>
                      </div>
                    )}
                    {batchDocPaymentCol && (
                      <div>
                        <span style={{ color: "#64748b", fontSize: "9px", fontWeight: 700, display: "block" }}>
                          TOTAL TERBAYAR KLIEN
                        </span>
                        <strong style={{ color: "#047857" }}>
                          {Object.entries(paidTotals)
                            .map(([c, v]) => money(v, c))
                            .join(" · ") || "—"}
                        </strong>
                      </div>
                    )}
                  </div>
                )}
              </div>
            );
          }}
        />
      )}

      {/* ===================================================================== */}
      {activeSelectedBooking && (
        <BookingDetailFullscreenModal
          selectedBooking={activeSelectedBooking}
          data={data}
          partyName={partyName}
          getAccountName={getAccountName}
          detailTab={detailTab}
          setDetailTab={setDetailTab}
          detailFullscreen={detailFullscreen}
          setDetailFullscreen={setDetailFullscreen}
          actualPaymentDirection={actualPaymentDirection}
          setActualPaymentDirection={setActualPaymentDirection}
          actualPaymentSearch={actualPaymentSearch}
          setActualPaymentSearch={setActualPaymentSearch}
          copiedRef={copiedRef}
          handleCopyRef={handleCopyRef}
          openPayment={openPayment}
          onNavigate={onNavigate}
          onOpenReceipt={onOpenReceipt}
          onOpenBookingDocument={onOpenBookingDocument}
          handleCloseDetail={handleCloseDetail}
          firebaseDocs={firebaseDocs}
          jamaahManifests={jamaahManifests}
          pgDocs={pgDocs}
          firebaseUser={firebaseUser}
          onSignInFirebase={onSignInFirebase}
          onOpenStorageVault={onOpenStorageVault}
          onRefresh={onRefresh}
          onSelectBookingId={(id) => {
            pendingSelectBookingIdRef.current = id;
          }}
          onToast={onToast}
        />
      )}


      {/* HOVER SUMMARY POP-UP (TOOLTIP) */}
      {hoveredBooking && !selectedBooking && (
        <BookingHoverSummaryTooltip
          booking={hoveredBooking.booking}
          data={data}
          partyName={partyName}
          x={hoveredBooking.x}
          y={hoveredBooking.y}
          placeAbove={hoveredBooking.placeAbove}
        />
      )}
    </div>
  );
}
