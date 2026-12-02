"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import {
  Printer,
  Download,
  X,
  FileText,
  Building2,
  Calendar,
  CheckCircle2,
  Receipt,
  ArrowDownLeft,
  ArrowUpRight,
  Filter,
  DollarSign,
  Wallet,
  Clock,
  Tag,
  Check,
  ChevronDown,
  Layers,
  Sparkles,
  Info,
} from "lucide-react";
import {
  computeStatementData,
  type StatementFilterState,
  type StatementLedgerRow,
  type StatementSummary,
  type StatementType,
} from "@/lib/statement-calc";
import {
  type PaperSize,
  type ResolvedPrintOrientation,
} from "@/lib/print-layout";
import {
  FloatingPrintPreviewModal,
  type PreviewExportFormat,
} from "@/components/print-preview-modal";
import type { Booking, Party, Payment, Account } from "@/components/booking-helpers";

export { computeStatementData };
export type { StatementType, StatementFilterState, StatementLedgerRow, StatementSummary };

/* ==========================================================================
   HELPER UTILITIES
   ========================================================================== */

const num = (v: number | string | null | undefined) => Number(v || 0);

const money = (v: number | string | null | undefined, currency = "IDR") => {
  const n = Number(v || 0);
  return `${currency} ${n.toLocaleString("en-US", {
    minimumFractionDigits: 0,
    maximumFractionDigits: 2,
  })}`;
};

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

/* ==========================================================================
   STATEMENT PAPER (A4 PRINT STANDARD · REKENING KORAN RESMI)
   ========================================================================== */

export function StatementPaper({
  filters,
  entries,
  summary,
  party,
  companyProfile,
  showRunningBalance = true,
  showTenorInfo = true,
  showHeader = true,
  showSummary = true,
  showSignature = true,
  embeddedInPreview = false,
  paperSize = "A4",
  orientation = "portrait",
  paperRef,
}: {
  filters: StatementFilterState;
  entries: StatementLedgerRow[];
  summary: StatementSummary;
  party?: Party | null;
  companyProfile?: any;
  showRunningBalance?: boolean;
  showTenorInfo?: boolean;
  showHeader?: boolean;
  showSummary?: boolean;
  showSignature?: boolean;
  embeddedInPreview?: boolean;
  paperSize?: PaperSize;
  orientation?: ResolvedPrintOrientation;
  paperRef?: React.RefObject<HTMLDivElement | null>;
}) {
  const isClient = filters.tab === "Client";
  const isVendor = filters.tab === "Vendor";
  const isInternal = filters.tab === "Internal";
  const isLandscape = orientation === "landscape";

  const address = [
    companyProfile?.address,
    companyProfile?.city,
    companyProfile?.postalCode,
    companyProfile?.country,
  ]
    .filter(Boolean)
    .join(", ");

  const contact = [
    companyProfile?.phone && `Telp: ${companyProfile.phone}`,
    companyProfile?.email && `Email: ${companyProfile.email}`,
    companyProfile?.taxNumber && `NPWP: ${companyProfile.taxNumber}`,
  ]
    .filter(Boolean)
    .join(" · ");

  const todayStr = new Date().toISOString().slice(0, 10);
  const docRefNumber = `SOA-${filters.tab.toUpperCase().slice(0, 3)}-${todayStr.replace(/-/g, "")}`;

  return (
    <div
      ref={paperRef}
      className={
        embeddedInPreview
          ? "bg-white text-slate-800"
          : `print-paper-target print-paper-a4 ${
              isLandscape ? "print-paper-a4-landscape" : ""
            } bg-white text-slate-800 shadow-xl border border-slate-200`
      }
      style={{
        width: "100%",
        maxWidth: embeddedInPreview ? "none" : isLandscape ? "297mm" : "210mm",
        minHeight: "auto",
        margin: "0 auto",
        padding: embeddedInPreview ? 0 : "8mm 10mm",
        boxSizing: "border-box",
        fontFamily: "'Segoe UI', -apple-system, BlinkMacSystemFont, Arial, sans-serif",
        fontSize: isLandscape ? "10.5px" : paperSize === "LEGAL" ? "10.2px" : "10px",
        lineHeight: 1.38,
        color: "#1e293b",
        backgroundColor: "#ffffff",
      }}
      data-paper-size={paperSize}
      data-orientation={orientation}
    >
      {/* 1. KOP SURAT RESMI (COMPANY LETTERHEAD) */}
      {showHeader && (
      <div className="print-avoid-break flex items-start justify-between border-b-2 border-[#0B1F3A] pb-2 mb-2.5">
        <div className="flex items-center gap-3.5 min-w-0">
          {companyProfile?.logoData ? (
            <img
              src={companyProfile.logoData}
              alt={companyProfile.companyName || "Logo"}
              style={{
                maxHeight: "52px",
                maxWidth: "150px",
                objectFit: "contain",
              }}
            />
          ) : (
            <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-[#0B1F3A] text-white font-black text-xl shrink-0">
              T<span className="text-[#F97316]">.</span>
            </div>
          )}
          <div className="min-w-0">
            <h1 className="text-base font-black tracking-tight text-[#0B1F3A] m-0 break-words">
              {companyProfile?.companyName || "TAMIMA TOURS & TRAVEL"}
            </h1>
            {companyProfile?.legalName && companyProfile.legalName !== companyProfile?.companyName && (
              <div className="text-[11px] font-semibold text-slate-600 break-words">
                {companyProfile.legalName}
              </div>
            )}
            <p className="text-[10px] text-slate-500 m-0 mt-0.5 max-w-md break-words">
              {address || "Gedung Pusat Operasional Umrah & Haji Khusus"} {contact ? ` · ${contact}` : ""}
            </p>
          </div>
        </div>

        <div className="text-right shrink-0">
          <span
            className={`inline-block px-2.5 py-0.5 rounded text-[10px] font-black uppercase tracking-wider ${
              isInternal
                ? "bg-orange-50 text-orange-800 border border-orange-200"
                : isClient
                ? "bg-[#EFF3F8] text-[#0B1F3A] border border-slate-300"
                : "bg-emerald-50 text-emerald-800 border border-emerald-200"
            }`}
          >
            {isInternal ? "INTERNAL AUDIT STATEMENT" : isClient ? "CLIENT / AGENT STATEMENT" : "VENDOR DISBURSEMENT STATEMENT"}
          </span>
          <div className="font-mono text-[11px] font-extrabold text-[#0B1F3A] mt-1">
            {docRefNumber}
          </div>
          <div className="text-[9.5px] text-slate-500">
            Tanggal Cetak: {formatDmy(todayStr)}
          </div>
        </div>
      </div>
      )}

      {/* 2. STATEMENT TITLE & RECIPIENT INFORMATION */}
      <div className="print-avoid-break grid grid-cols-2 gap-3 bg-slate-50 p-2.5 rounded-lg border border-slate-200 mb-2.5 text-xs">
        <div>
          <span className="block text-[9.5px] font-extrabold uppercase tracking-wider text-slate-400 mb-0.5">
            {isClient ? "DITUJUKAN KEPADA (BILLED TO):" : isVendor ? "VENDOR / SUPPLIER (PAYEE):" : "AUDIT INTERNAL PERUSAHAAN:"}
          </span>
          <strong className="text-sm font-black text-slate-900 block">
            {party ? party.name : isInternal ? "Seluruh Operasional Pemesanan (Internal)" : `Seluruh Akun ${filters.tab}`}
          </strong>
          {party ? (
            <div className="text-[10.5px] text-slate-600 space-y-0.5 mt-1">
              {party.picName && <div><strong>PIC:</strong> {party.picName} {party.picRole ? `(${party.picRole})` : ""}</div>}
              {party.phone && <div><strong>Telepon:</strong> {party.phone}</div>}
              {party.email && <div><strong>Email:</strong> {party.email}</div>}
              {party.billingAddress || party.address ? (
                <div><strong>Alamat:</strong> {party.billingAddress || party.address}</div>
              ) : null}
              <div><strong>Syarat Pembayaran:</strong> Net {party.paymentTerms || 30} Hari</div>
            </div>
          ) : (
            <div className="text-[10.5px] text-slate-500 mt-1">
              Menampilkan mutasi konsolidasi multi-akun yang disaring sesuai kriteria filter.
            </div>
          )}
        </div>

        <div className="text-right flex flex-col justify-between">
          <div>
            <span className="block text-[9.5px] font-extrabold uppercase tracking-wider text-slate-400 mb-0.5">
              PERIODE &amp; KRITERIA STATEMENT:
            </span>
            <div className="font-semibold text-slate-800 text-[11px]">
              {filters.datePreset === "ALL"
                ? "Semua Riwayat Transaksi"
                : `${formatDmy(filters.dateFrom)} s/d ${formatDmy(filters.dateTo)}`}
            </div>
            <div className="text-[10px] text-slate-500 mt-0.5">
              Layanan: <strong>{filters.serviceKey === "ALL" ? "Semua Produk / Layanan" : filters.serviceKey}</strong>
            </div>
            {filters.bookingId !== "all" && (
              <div className="text-[10px] text-blue-700 font-mono font-bold">
                Booking ID: #{filters.bookingId}
              </div>
            )}
          </div>

          <div className="mt-2 text-right">
            <span className="text-[10px] text-slate-500 block">Status Pelunasan:</span>
            <span
              className={`inline-block px-2 py-0.5 rounded text-[10px] font-bold ${
                summary.netBalance <= 0
                  ? "bg-emerald-100 text-emerald-800"
                  : summary.totalCredit > 0
                  ? "bg-amber-100 text-amber-800"
                  : "bg-rose-100 text-rose-800"
              }`}
            >
              {summary.netBalance <= 0
                ? "✓ LUNAS 100%"
                : summary.totalCredit > 0
                ? "⚡ TERBAYAR SEBAGIAN"
                : "⏳ BELUM DIBAYAR"}
            </span>
          </div>
        </div>
      </div>

      {/* 3. FINANCIAL SUMMARY STATS CARDS */}
      {showSummary && (
        <>
      {summary.hasMixedCurrencies && (
        <div className="print-avoid-break mb-2 px-2.5 py-1.5 rounded-md border border-amber-200 bg-amber-50 text-[10px] text-amber-900 flex items-center justify-between gap-2">
          <span>
            <strong>Konsolidasi Multi-Mata Uang ({summary.currenciesPresent?.join(", ")}):</strong> Ringkasan total dikonversi ke <strong>IDR</strong> sesuai kurs historis/acuan masing-masing transaksi agar tidak terjadi penjumlahan lintas valuta.
          </span>
        </div>
      )}
      <div className="print-avoid-break grid grid-cols-3 gap-2 mb-2.5">
        <div className="p-2 rounded-lg border border-slate-200 bg-white">
          <span className="text-[9px] font-extrabold uppercase tracking-wider text-slate-500 block">
            {isClient ? "Total Tagihan Jual (Selling)" : isVendor ? "Total Beban Biaya (HPP)" : "Total Penjualan (Revenue)"}
          </span>
          <div className="font-mono text-sm font-black text-slate-900 mt-0.5">
            {money(summary.totalDebit, summary.primaryCurrency)}
          </div>
          <small className="text-[9px] text-slate-500 block">
            {summary.bookingCount} Dokumen / Reservasi
          </small>
        </div>

        <div className="p-2 rounded-lg border border-emerald-200 bg-emerald-50/60">
          <span className="text-[9px] font-extrabold uppercase tracking-wider text-emerald-800 block">
            {isClient ? "Total Pembayaran Masuk (In)" : isVendor ? "Total Pembayaran Vendor (Out)" : "Total Kas Masuk (In)"}
          </span>
          <div className="font-mono text-sm font-black text-emerald-700 mt-0.5">
            {money(summary.totalCredit, summary.primaryCurrency)}
          </div>
          <small className="text-[9px] text-emerald-700 block">
            {summary.paymentCount} Transaksi Pembayaran Riil
          </small>
        </div>

        <div
          className={`p-2 rounded-lg border ${
            summary.netBalance <= 0
              ? "border-emerald-200 bg-emerald-50/60"
              : "border-blue-200 bg-blue-50/60"
          }`}
        >
          <span
            className={`text-[9px] font-extrabold uppercase tracking-wider block ${
              summary.netBalance <= 0 ? "text-emerald-800" : "text-blue-800"
            }`}
          >
            {isClient ? "Sisa Piutang Berjalan (Outstanding)" : isVendor ? "Sisa Hutang ke Vendor" : "Net Saldo Berjalan"}
          </span>
          <div
            className={`font-mono text-sm font-black mt-0.5 ${
              summary.netBalance <= 0 ? "text-emerald-700" : "text-blue-900"
            }`}
          >
            {money(Math.max(0, summary.netBalance), summary.primaryCurrency)}
          </div>
          <small className="text-[9px] text-slate-500 block">
            {summary.netBalanceIdr > 0 ? `Setara: ${money(summary.netBalanceIdr, "IDR")}` : "Saldo Kliring Lunas"}
          </small>
        </div>
      </div>
        </>
      )}

      {/* Internal Management Highlight (if Internal statement) */}
      {isInternal && summary.internalGrossProfit !== undefined && (
        <div className="print-avoid-break p-2 rounded-lg border border-indigo-200 bg-indigo-50/70 mb-2.5 flex items-center justify-between text-xs">
          <div>
            <strong className="text-indigo-950 font-bold block">
              Ringkasan Rekonsiliasi Internal Manajemen:
            </strong>
            <span className="text-indigo-800 text-[10.5px]">
              Revenue {money(summary.internalTotalSell, summary.primaryCurrency)} − HPP {money(summary.internalTotalHpp, summary.primaryCurrency)}
            </span>
          </div>
          <div className="text-right font-mono">
            <span className="text-[10px] text-indigo-700 block uppercase font-bold">Proyeksi Gross Profit</span>
            <strong className="text-indigo-900 text-sm font-black">
              {money(summary.internalGrossProfit, summary.primaryCurrency)} (
              {summary.internalTotalSell && summary.internalTotalSell > 0
                ? `${((summary.internalGrossProfit / summary.internalTotalSell) * 100).toFixed(1)}%`
                : "0%"}
              )
            </strong>
          </div>
        </div>
      )}

      {/* 4. CHRONOLOGICAL LEDGER TABLE */}
      <div className="mb-2.5 overflow-x-visible print:overflow-visible rounded-lg border border-slate-200">
        <table className="w-full text-left text-[10px] border-collapse">
          <thead>
            <tr className="border-b border-slate-300 bg-slate-100 text-[9px] font-black uppercase tracking-wider text-slate-700">
              <th className="py-1.5 px-2">Tanggal</th>
              <th className="py-1.5 px-2">No. Bukti / Ref</th>
              <th className="py-1.5 px-2">Layanan &amp; Deskripsi Transaksi</th>
              <th className="py-1.5 px-2 text-right">
                {isClient ? "Tagihan (Debit)" : isVendor ? "Biaya Vendor" : "Debit"}
              </th>
              <th className="py-1.5 px-2 text-right">
                {isClient ? "Pembayaran (Kredit)" : isVendor ? "Dibayarkan" : "Kredit"}
              </th>
              {showRunningBalance && (
                <th className="py-1.5 px-2 text-right">Saldo Berjalan</th>
              )}
              <th className="py-1.5 px-1.5 text-center">Mata Uang</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {entries.length > 0 ? (
              entries.map((row) => {
                const isBooking = row.type === "BOOKING";
                return (
                  <tr
                    key={row.id}
                    className={`hover:bg-slate-50/80 ${
                      isBooking ? "bg-white" : "bg-emerald-50/20"
                    }`}
                  >
                    {/* 1. Date */}
                    <td className="py-2 px-2 font-mono text-[10px] text-slate-600">
                      {formatDmy(row.date)}
                    </td>

                    {/* 2. Ref / Doc Number */}
                    <td className="py-2 px-2 break-words">
                      <strong className="font-mono text-slate-900 block text-[10px]">
                        {row.documentNumber}
                      </strong>
                      <span className="font-mono text-[9px] text-slate-400">
                        Ref: {row.bookingRef}
                      </span>
                    </td>

                    {/* 3. Description & Tenor */}
                    <td className="py-2 px-2 break-words">
                      <div className="font-semibold text-slate-900">
                        <span
                          className={`inline-block mr-1.5 px-1.5 py-0.2 rounded text-[8.5px] font-extrabold ${
                            isBooking
                              ? "bg-slate-100 text-slate-700 border border-slate-200"
                              : "bg-emerald-100 text-emerald-800 border border-emerald-200"
                          }`}
                        >
                          {isBooking ? row.service : "PAYMENT"}
                        </span>
                        {row.description}
                      </div>

                      {showTenorInfo && isBooking && row.tenorCount && row.tenorCount > 1 ? (
                        <div className="text-[9px] text-blue-700 mt-0.5">
                          🗓️ Skema Tenor: {row.tenorCount} Termin · Kurs Acuan: Rp {row.manualExchangeRate?.toLocaleString("id-ID")}
                        </div>
                      ) : null}

                      {showTenorInfo && !isBooking && row.termin ? (
                        <div className="text-[9px] text-emerald-700 mt-0.5">
                          ✓ Termin {row.termin} {row.milestoneName ? `(${row.milestoneName})` : ""} · {row.accountName ? `Rek: ${row.accountName}` : ""}
                        </div>
                      ) : null}
                      {!isBooking && row.originalPaymentCurrency && row.originalPaymentCurrency !== row.currency ? (
                        <div className="text-[9px] text-blue-700 mt-0.5 font-mono">
                          Bayar: {money(row.originalPaymentAmount || 0, row.originalPaymentCurrency)} · Aktual Kurs Rp {Number(row.actualRate || 1).toLocaleString("id-ID")} → Kurs Asal Rp {Number(row.originRate || 1).toLocaleString("id-ID")}
                          {row.percentageOfBill ? ` · ${row.percentageOfBill.toFixed(1)}% tagihan` : ""}
                        </div>
                      ) : !isBooking && row.percentageOfBill ? (
                        <div className="text-[9px] text-slate-500 mt-0.5 font-mono">
                          Kontribusi: {row.percentageOfBill.toFixed(1)}% tagihan
                        </div>
                      ) : null}
                    </td>

                    {/* 4. Debit (Charge) */}
                    <td className="py-2 px-2 text-right font-mono font-bold text-slate-900">
                      {row.debitAmount > 0 ? money(row.debitAmount, row.currency) : "—"}
                    </td>

                    {/* 5. Credit (Payment) */}
                    <td className="py-2 px-2 text-right font-mono font-black text-emerald-700">
                      {row.creditAmount > 0 ? `−${money(row.creditAmount, row.currency)}` : "—"}
                    </td>

                    {/* 6. Running Balance */}
                    {showRunningBalance && (
                      <td className="py-2 px-2 text-right font-mono font-black text-blue-900">
                        {money(Math.max(0, row.runningBalance), row.currency)}
                      </td>
                    )}

                    {/* 7. Currency */}
                    <td className="py-2 px-1.5 text-center font-mono text-[9.5px] text-slate-500">
                      {row.currency}
                    </td>
                  </tr>
                );
              })
            ) : (
              <tr>
                <td colSpan={7} className="py-8 text-center text-slate-400">
                  Tidak ada data transaksi yang cocok dengan filter yang dipilih.
                </td>
              </tr>
            )}
          </tbody>
          <tfoot className="border-t-2 border-slate-300 bg-slate-50 font-bold text-[10.5px]">
            <tr>
              <td colSpan={3} className="py-2.5 px-2.5 text-right uppercase tracking-wider text-slate-600 font-extrabold">
                Total Akumulasi:
              </td>
              <td className="py-2.5 px-2 text-right font-mono font-black text-slate-900">
                {money(summary.totalDebit, summary.primaryCurrency)}
              </td>
              <td className="py-2.5 px-2 text-right font-mono font-black text-emerald-700">
                {money(summary.totalCredit, summary.primaryCurrency)}
              </td>
              {showRunningBalance && (
                <td className="py-2.5 px-2 text-right font-mono font-black text-blue-900">
                  {money(Math.max(0, summary.netBalance), summary.primaryCurrency)}
                </td>
              )}
              <td className="py-2.5 px-1.5 text-center text-[9px] text-slate-500">
                {summary.hasMixedCurrencies ? `${summary.primaryCurrency} (Konsolidasi)` : summary.primaryCurrency}
              </td>
            </tr>
          </tfoot>
        </table>
      </div>

      {/* 5. PAYMENT INSTRUCTIONS & BANK DETAILS */}
      <div className="print-avoid-break grid grid-cols-2 gap-3 border-t border-slate-200 pt-2.5 mb-2.5 text-[10px] text-slate-600">
        <div>
          <strong className="block text-slate-900 text-[10.5px] mb-1">
            Instruksi &amp; Rekening Pembayaran Resmi:
          </strong>
          {companyProfile?.bankName ? (
            <div className="p-2 bg-slate-50 rounded border border-slate-200 space-y-0.5">
              <div>Bank: <strong>{companyProfile.bankName}</strong></div>
              <div>Nomor Rekening: <strong className="font-mono">{companyProfile.bankAccountNumber}</strong></div>
              <div>Atas Nama: <strong>{companyProfile.bankAccountName || companyProfile.companyName}</strong></div>
            </div>
          ) : (
            <div className="p-2 bg-slate-50 rounded border border-slate-200">
              Silakan hubungi bagian keuangan untuk konfirmasi nomor rekening transfer resmi.
            </div>
          )}
          <p className="mt-1 text-[9px] text-slate-400">
            * Harap cantumkan nomor booking reference pada berita transfer untuk memudahkan rekonsiliasi kas.
          </p>
        </div>

        <div className="text-right">
          <strong className="block text-slate-900 text-[10.5px] mb-1">
            Klausul Konfirmasi &amp; Rekonsiliasi:
          </strong>
          <p className="text-[9.5px] text-slate-500">
            Statement ini merupakan dokumen rekonsiliasi keuangan sah yang diterbitkan oleh sistem manajemen keuangan Tamima. Apabila terdapat selisih pencatatan, mohon konfirmasi dalam waktu 3 hari kerja sejak statement diterbitkan.
          </p>
        </div>
      </div>

      {/* 6. AUTHORIZED SIGNATURE & STAMP BLOCK */}
      {showSignature && (
      <div className="print-avoid-break mt-2 pt-2.5 border-t border-dashed border-slate-300 flex justify-between items-end text-xs">
        <div className="text-[10px] text-slate-500 max-w-xs">
          <strong className="block text-slate-800 text-[11px] mb-0.5">
            {companyProfile?.companyName || "TAMIMA"}
          </strong>
          <div>Dokumen resmi dicetak secara otomatis melalui sistem keuangan perusahaan.</div>
          <div className="text-[9px] text-slate-400 mt-1">
            Timestamp: {new Date().toISOString()} · Status: Verified Ledger
          </div>
        </div>

        {/* Signature & Stamp container */}
        <div className="w-56 text-center border border-slate-200 rounded-lg p-2.5 bg-slate-50 relative">
          <span className="text-[9px] font-extrabold uppercase tracking-wider text-slate-500 block mb-1">
            PENGESAHAN KEUANGAN RESMI
          </span>

          <div className="relative h-14 w-full flex items-center justify-center my-1">
            {companyProfile?.stampData && (
              <img
                src={companyProfile.stampData}
                alt="Stamp"
                style={{
                  position: "absolute",
                  maxHeight: "60px",
                  maxWidth: "95px",
                  objectFit: "contain",
                  opacity: 0.85,
                  pointerEvents: "none",
                  zIndex: 0,
                }}
              />
            )}
            {companyProfile?.signatureData ? (
              <img
                src={companyProfile.signatureData}
                alt="Signature"
                style={{
                  position: "relative",
                  maxHeight: "50px",
                  maxWidth: "130px",
                  objectFit: "contain",
                  pointerEvents: "none",
                  zIndex: 1,
                }}
              />
            ) : (
              <div className="w-32 border-b border-dashed border-slate-400 my-auto" />
            )}
          </div>

          <div>
            <strong className="block text-[10.5px] text-slate-900 font-bold">
              {companyProfile?.signerName || "Head of Finance & Operations"}
            </strong>
            <span className="block text-[9px] text-slate-500">
              {companyProfile?.signerRole || "Authorized Financial Signer"}
            </span>
            <span className="block text-[8px] text-emerald-700 font-bold mt-0.5">
              ✓ DIGITALLY SIGNED &amp; VERIFIED
            </span>
          </div>
        </div>
      </div>
      )}
    </div>
  );
}

/* ==========================================================================
   STATEMENT PREVIEW MODAL (FLOATING WINDOW WITH PREVIEW & PRINT SETTINGS)
   ========================================================================== */

export interface StatementXlsOptions {
  showHeader?: boolean;
  showSummary?: boolean;
  showRunningBalance?: boolean;
  showTenorInfo?: boolean;
}

export function StatementPreviewModal({
  filters,
  entries,
  summary,
  party,
  companyProfile,
  initialFormat = "pdf",
  onExportXls,
  onClose,
}: {
  filters: StatementFilterState;
  entries: StatementLedgerRow[];
  summary: StatementSummary;
  party?: Party | null;
  companyProfile?: any;
  initialFormat?: PreviewExportFormat;
  onExportXls?: (filename: string, opts?: StatementXlsOptions) => void;
  onClose: () => void;
}) {
  const [showHeader, setShowHeader] = useState(true);
  const [showSummary, setShowSummary] = useState(true);
  const [showRunningBalance, setShowRunningBalance] = useState(
    filters.showRunningBalance !== false
  );
  const [showTenorInfo, setShowTenorInfo] = useState(
    filters.showTenorInfo !== false
  );
  const [showSignature, setShowSignature] = useState(true);

  const partySlug = party ? party.name.replace(/\s+/g, "-") : "Konsolidasi";
  const defaultFilename = `Statement-${filters.tab}-${partySlug}-${new Date().toISOString().slice(0, 10)}`;

  return (
    <FloatingPrintPreviewModal
      title={party ? party.name : `Seluruh Rekening ${filters.tab}`}
      subtitle={`${entries.length} baris transaksi · ${summary.bookingCount} booking`}
      badgeText={`${filters.tab} Statement of Account`}
      defaultFilename={defaultFilename}
      initialFormat={initialFormat}
      initialOrientation="auto"
      onExportXls={
        onExportXls
          ? (name) =>
              onExportXls(name, {
                showHeader,
                showSummary,
                showRunningBalance,
                showTenorInfo,
              })
          : undefined
      }
      onClose={onClose}
      renderKey={`${entries.length}-${filters.tab}-${filters.partyId}-${showHeader}-${showSummary}-${showRunningBalance}-${showTenorInfo}-${showSignature}`}
      contentToggles={[
        {
          id: "header",
          label: "Kop Surat & Logo Perusahaan",
          description: "Tampilkan logo, alamat, dan nomor dokumen",
          checked: showHeader,
          onChange: setShowHeader,
        },
        {
          id: "summary",
          label: "Ringkasan KPI & Saldo",
          description: "Kartu total tagihan, pembayaran, dan sisa saldo",
          checked: showSummary,
          onChange: setShowSummary,
        },
        {
          id: "running-balance",
          label: "Kolom Saldo Berjalan",
          description: "Tampilkan kolom akumulasi saldo per baris",
          checked: showRunningBalance,
          onChange: setShowRunningBalance,
        },
        {
          id: "tenor-info",
          label: "Info Tenor & Kurs Acuan",
          description: "Tampilkan detail skema termin dan kurs",
          checked: showTenorInfo,
          onChange: setShowTenorInfo,
        },
        {
          id: "signature",
          label: "Blok Pengesahan & Stempel",
          description: "Tampilkan tanda tangan elektronik dan stempel resmi",
          checked: showSignature,
          onChange: setShowSignature,
        },
      ]}
      renderDocument={({ paperSize, orientation }) => (
        <StatementPaper
          filters={filters}
          entries={entries}
          summary={summary}
          party={party}
          companyProfile={companyProfile}
          showRunningBalance={showRunningBalance}
          showTenorInfo={showTenorInfo}
          showHeader={showHeader}
          showSummary={showSummary}
          showSignature={showSignature}
          embeddedInPreview
          paperSize={paperSize}
          orientation={orientation}
        />
      )}
    />
  );
}

