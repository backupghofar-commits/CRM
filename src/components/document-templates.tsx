"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import {
  BadgeCheck,
  Check,
  CheckCircle2,
  ChevronRight,
  Copy,
  Download,
  FileSpreadsheet,
  FileText,
  Layers,
  Maximize2,
  Minimize2,
  Palette,
  Printer,
  QrCode,
  Receipt,
  RotateCcw,
  Save,
  Settings2,
  ShieldCheck,
  Sliders,
  SlidersHorizontal,
  Sparkles,
  TrainFront,
  Type,
  Users,
  X,
} from "lucide-react";
import {
  DEFAULT_PRINT_SETTINGS,
  detectReportPrintLayout,
  executeReportPrint,
  getMarginMetrics,
  getPaperDimensionsMm,
  type MarginPreset,
  type PaperSize,
  type PrintOrientationMode,
} from "@/lib/print-layout";
import { type PaymentTenor } from "@/lib/calc";
import {
  allocateTenorMilestones,
  normalizeInvoice,
  normalizeConfirmationLetter,
  normalizeCashReceipt,
  normalizeDocumentDesign,
  DEFAULT_DOCUMENT_DESIGN,
  THEME_COLOR_PRESETS,
  type CashReceiptSnapshot,
  type ConfirmationLetterSnapshot,
  type InvoiceSnapshot,
  type DocumentDesignSettings,
  type DocumentThemeColor,
  type DocumentHeaderStyle,
  type DocumentFontFamily,
  type DocumentDensity,
  type DocumentWatermark,
  type DocumentReceiptBorder,
} from "@/lib/invoice";

/* ==========================================================================
   DESIGN STYLING HELPERS & WATERMARK
   ========================================================================== */

const getFontFamilyStyle = (font?: DocumentFontFamily) => {
  if (font === "serif") return "Georgia, 'Times New Roman', Cambria, serif";
  if (font === "mono") return "ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace";
  return "'Segoe UI', -apple-system, BlinkMacSystemFont, Arial, sans-serif";
};

const getDensityStyle = (density?: DocumentDensity) => {
  if (density === "compact") {
    return {
      fontSize: "10px",
      lineHeight: 1.35,
      cellPadding: "3px 6px",
      cardPadding: "8px 10px",
      gap: "8px",
    };
  }
  if (density === "spacious") {
    return {
      fontSize: "11.5px",
      lineHeight: 1.55,
      cellPadding: "7px 10px",
      cardPadding: "14px 16px",
      gap: "14px",
    };
  }
  return {
    fontSize: "11px",
    lineHeight: 1.45,
    cellPadding: "5px 8px",
    cardPadding: "10px 12px",
    gap: "11px",
  };
};

function DocumentWatermarkOverlay({ design }: { design: DocumentDesignSettings }) {
  if (!design || !design.watermarkType || design.watermarkType === "none") return null;
  const label =
    design.watermarkType === "lunas" || design.watermarkType === "paid"
      ? "LUNAS / PAID"
      : design.watermarkType === "draft"
      ? "DRAFT / TENTATIVE"
      : design.watermarkType === "official"
      ? "OFFICIAL DOCUMENT"
      : design.customWatermarkText || "CONFIDENTIAL";

  return (
    <div
      aria-hidden="true"
      style={{
        position: "absolute",
        top: "50%",
        left: "50%",
        transform: "translate(-50%, -50%) rotate(-33deg)",
        fontSize: "52px",
        fontWeight: 900,
        letterSpacing: "4px",
        color: design.primaryColor || "#16325c",
        opacity: Math.max(0.04, Math.min(0.4, design.watermarkOpacity ?? 0.12)),
        pointerEvents: "none",
        userSelect: "none",
        whiteSpace: "nowrap",
        zIndex: 0,
        textTransform: "uppercase",
        border: `4px solid ${design.primaryColor || "#16325c"}`,
        padding: "10px 30px",
        borderRadius: "12px",
      }}
    >
      {label}
    </div>
  );
}

/* ==========================================================================
   FORMATTERS & UTILITIES
   ========================================================================== */

const money = (v: number | string, currency = "IDR") => {
  const num = Number(v || 0);
  return `${currency} ${num.toLocaleString("en-US", {
    maximumFractionDigits: 2,
    minimumFractionDigits: 0,
  })}`;
};

const dmy = (d?: string) => {
  if (!d) return "-";
  if (/^\d{4}-\d{2}-\d{2}$/.test(d)) {
    return new Date(`${d}T12:00:00`).toLocaleDateString("id-ID", {
      day: "2-digit",
      month: "short",
      year: "numeric",
    });
  }
  return d;
};

const today = () => new Date().toISOString().slice(0, 10);

/* ==========================================================================
   1. INVOICE PAPER (COMMERCIAL INVOICE · A4 PRINT STANDARD)
   ========================================================================== */

export function InvoicePaper({
  invoice,
  documentNumber,
  design = DEFAULT_DOCUMENT_DESIGN,
}: {
  invoice: InvoiceSnapshot;
  documentNumber: string;
  design?: DocumentDesignSettings;
}) {
  const d = design || DEFAULT_DOCUMENT_DESIGN;
  const primary = d.primaryColor || "#16325c";
  const accent = d.accentColor || "#d97706";
  const density = getDensityStyle(d.density);
  const fontFam = getFontFamilyStyle(d.fontFamily);
  const paddingMm = d.paperPaddingMm || 12;

  const lines = invoice.lineItems?.length ? invoice.lineItems : [];
  const padded = [...lines, ...Array.from({ length: Math.max(0, 4 - lines.length) }, () => null)];
  const terms = (invoice.terms || "")
    .split("\n")
    .map((t) => t.trim())
    .filter(Boolean);
  const sellerAddress = [
    invoice.sellerAddress,
    invoice.sellerCity,
    invoice.sellerPostalCode,
    invoice.sellerCountry,
  ]
    .filter(Boolean)
    .join(", ");

  return (
    <article
      data-print-target="true"
      className="print-paper-target print-paper-a4 tamima-a4-doc invoice-paper-root"
      style={{
        width: "100%",
        maxWidth: "210mm",
        minHeight: "297mm",
        margin: "0 auto",
        background: "#ffffff",
        color: "#1e293b",
        fontFamily: fontFam,
        padding: `${paddingMm}mm ${Math.round(paddingMm * 1.15)}mm`,
        boxSizing: "border-box",
        position: "relative",
        boxShadow: "0 4px 25px rgba(0,0,0,0.06)",
        fontSize: density.fontSize,
        lineHeight: density.lineHeight,
      }}
    >
      <DocumentWatermarkOverlay design={d} />

      {/* MODERN ACCENT BAR */}
      {d.headerStyle === "modern" && (
        <div
          style={{
            height: "4px",
            background: `linear-gradient(90deg, ${primary}, ${accent})`,
            marginBottom: "12px",
            borderRadius: "2px",
          }}
        />
      )}

      {/* TOP HEADER */}
      <header
        style={{
          display: "flex",
          justifyContent: "space-between",
          alignItems: d.headerStyle === "minimal" ? "center" : "flex-start",
          borderBottom: d.headerStyle === "minimal" ? "1px solid #cbd5e1" : `2.5px solid ${primary}`,
          paddingBottom: "12px",
          gap: "16px",
        }}
      >
        <div style={{ display: "flex", alignItems: "flex-start", gap: "14px", flex: 1 }}>
          {d.showLogo && (
            Boolean(invoice.logoData) ? (
              <img
                src={invoice.logoData}
                alt="Logo Perusahaan"
                style={{ maxHeight: "64px", maxWidth: "150px", objectFit: "contain", flexShrink: 0 }}
              />
            ) : (
              <div
                style={{
                  width: "48px",
                  height: "48px",
                  borderRadius: "8px",
                  background: primary,
                  color: "#ffffff",
                  display: "grid",
                  placeItems: "center",
                  fontWeight: 900,
                  fontSize: "22px",
                  flexShrink: 0,
                }}
              >
                T
              </div>
            )
          )}
          <div style={{ minWidth: 0 }}>
            <h1
              style={{
                margin: 0,
                fontSize: "18px",
                fontWeight: 900,
                color: primary,
                letterSpacing: "-0.2px",
                lineHeight: 1.2,
                textTransform: "uppercase",
              }}
            >
              {invoice.sellerName || "TAMIMA HAJJ & UMRAH SERVICE"}
            </h1>
            {d.showLegalName && invoice.sellerLegalName && invoice.sellerLegalName !== invoice.sellerName && (
              <div style={{ fontSize: "10px", fontWeight: 700, color: "#64748b", marginTop: "1px" }}>
                {invoice.sellerLegalName}
              </div>
            )}
            <div style={{ fontSize: "9.5px", color: "#64748b", marginTop: "3px", lineHeight: 1.35 }}>
              {sellerAddress || "Jl. TB Simatupang No. 18, Jakarta Selatan 12430"}
            </div>
            <div style={{ fontSize: "9.5px", color: "#64748b", marginTop: "2px" }}>
              Telp: <strong style={{ color: "#334155" }}>{invoice.sellerPhone || "0811-363838-115"}</strong>
              {invoice.sellerEmail ? ` · Email: ${invoice.sellerEmail}` : ""}
              {d.showTaxNumber && invoice.sellerTaxNumber ? ` · NPWP: ${invoice.sellerTaxNumber}` : ""}
              {d.showLicenseKemenag ? " · SK Kemenag No. 129/2021" : ""}
            </div>
          </div>
        </div>

        {/* INVOICE TITLE & NUMBER */}
        <div style={{ textAlign: "right", flexShrink: 0 }}>
          <div
            style={{
              fontSize: "24px",
              fontWeight: 900,
              letterSpacing: "1px",
              color: primary,
              textTransform: "uppercase",
              lineHeight: 1,
            }}
          >
            COMMERCIAL INVOICE
          </div>
          <div
            style={{
              fontSize: "10px",
              fontWeight: 700,
              color: accent,
              textTransform: "uppercase",
              letterSpacing: "0.5px",
              marginTop: "3px",
            }}
          >
            FAKTUR TAGIHAN RESMI
          </div>
          <div
            style={{
              fontFamily: "ui-monospace, monospace",
              fontSize: "12px",
              fontWeight: 800,
              color: "#0f172a",
              background: "#f1f5f9",
              padding: "3px 8px",
              borderRadius: "4px",
              marginTop: "6px",
              display: "inline-block",
            }}
          >
            #{documentNumber}
          </div>
        </div>
      </header>

      {/* METADATA GRID: BILL-TO & PAYMENT INFO */}
      <section
        style={{
          display: "grid",
          gridTemplateColumns: "1.1fr 0.9fr",
          gap: "12px",
          margin: "12px 0",
        }}
      >
        {/* BILL TO */}
        <div
          style={{
            border: "1px solid #cbd5e1",
            borderRadius: "6px",
            overflow: "hidden",
            background: "#ffffff",
          }}
        >
          <div
            style={{
              background: "#f8fafc",
              borderBottom: "1px solid #cbd5e1",
              padding: "5px 10px",
              fontSize: "10px",
              fontWeight: 800,
              color: primary,
              textTransform: "uppercase",
              letterSpacing: "0.5px",
            }}
          >
            TAGIHAN KEPADA (BILL TO)
          </div>
          <div style={{ padding: "8px 10px", fontSize: "10.5px" }}>
            <div style={{ fontWeight: 800, fontSize: "12px", color: "#0f172a" }}>
              {invoice.customerName || invoice.billToName || "Pelanggan Terhormat"}
            </div>
            {invoice.customerCompany && (
              <div style={{ fontWeight: 600, color: "#475569", marginTop: "1px" }}>
                {invoice.customerCompany}
              </div>
            )}
            {invoice.billToAddress && (
              <div style={{ color: "#64748b", fontSize: "10px", marginTop: "2px" }}>
                {invoice.billToAddress}
              </div>
            )}
            <div style={{ color: "#64748b", fontSize: "9.5px", marginTop: "3px" }}>
              Kota / Wilayah:{" "}
              <strong style={{ color: "#334155" }}>{invoice.customerCity || "Indonesia"}</strong>
              {d.showTaxNumber && invoice.billToTaxNumber ? ` · NPWP: ${invoice.billToTaxNumber}` : ""}
            </div>
          </div>
        </div>

        {/* PAYMENT DETAILS */}
        <div
          style={{
            border: "1px solid #cbd5e1",
            borderRadius: "6px",
            overflow: "hidden",
            background: "#ffffff",
          }}
        >
          <div
            style={{
              background: "#f8fafc",
              borderBottom: "1px solid #cbd5e1",
              padding: "5px 10px",
              fontSize: "10px",
              fontWeight: 800,
              color: primary,
              textTransform: "uppercase",
              letterSpacing: "0.5px",
            }}
          >
            RINCIAN TANGGAL &amp; REFERENSI
          </div>
          <div style={{ padding: "8px 10px", fontSize: "10px" }}>
            <div style={{ display: "flex", justifyContent: "space-between", marginBottom: "3px" }}>
              <span style={{ color: "#64748b" }}>Tanggal Terbit:</span>
              <strong style={{ color: "#0f172a" }}>{dmy(invoice.invoiceDate)}</strong>
            </div>
            <div style={{ display: "flex", justifyContent: "space-between", marginBottom: "3px" }}>
              <span style={{ color: "#64748b" }}>Jatuh Tempo:</span>
              <strong style={{ color: "#b91c1c" }}>{dmy(invoice.dueDate)}</strong>
            </div>
            <div style={{ display: "flex", justifyContent: "space-between", marginBottom: "3px" }}>
              <span style={{ color: "#64748b" }}>Ref Booking / PO:</span>
              <span style={{ fontFamily: "monospace", fontWeight: 700, color: primary }}>
                {invoice.bookingReference || invoice.poNumber || "-"}
              </span>
            </div>
            <div style={{ display: "flex", justifyContent: "space-between" }}>
              <span style={{ color: "#64748b" }}>Mata Uang Acuan:</span>
              <strong style={{ color: "#0f172a" }}>{invoice.fxPair || invoice.currency || "IDR"}</strong>
            </div>
          </div>
        </div>
      </section>

      {/* LINE ITEMS TABLE */}
      <table
        className="invoice-table-grid"
        style={{
          width: "100%",
          borderCollapse: "collapse",
          tableLayout: "fixed",
          fontSize: "9.5px",
          marginTop: "10px",
        }}
      >
        <thead>
          <tr style={{ background: primary, color: "#ffffff", textAlign: "center" }}>
            <th style={{ padding: density.cellPadding, width: "30px", border: `1px solid ${primary}` }}>NO</th>
            <th style={{ padding: density.cellPadding, textAlign: "left", border: `1px solid ${primary}` }}>
              ITEM / DESKRIPSI LAYANAN
            </th>
            <th style={{ padding: density.cellPadding, width: "36px", border: `1px solid ${primary}` }}>QTY</th>
            <th style={{ padding: density.cellPadding, width: "42px", border: `1px solid ${primary}` }}>SAT</th>
            <th style={{ padding: density.cellPadding, width: "70px", border: `1px solid ${primary}` }}>CHECK IN</th>
            <th style={{ padding: density.cellPadding, width: "70px", border: `1px solid ${primary}` }}>CHECK OUT</th>
            <th style={{ padding: density.cellPadding, width: "38px", border: `1px solid ${primary}` }}>DUR</th>
            <th style={{ padding: density.cellPadding, width: "85px", textAlign: "right", border: `1px solid ${primary}` }}>
              HARGA
            </th>
            <th style={{ padding: density.cellPadding, width: "40px", border: `1px solid ${primary}` }}>DISK</th>
            <th style={{ padding: density.cellPadding, width: "95px", textAlign: "right", border: `1px solid ${primary}` }}>
              TOTAL
            </th>
          </tr>
        </thead>
        <tbody>
          {padded.map((line, i) => (
            <tr
              key={i}
              style={{
                background: i % 2 === 0 ? "#ffffff" : "#fbfcfe",
                borderBottom: "1px solid #cbd5e1",
                height: "26px",
              }}
            >
              <td style={{ textAlign: "center", border: "1px solid #cbd5e1", color: "#64748b", padding: density.cellPadding }}>
                {i + 1}
              </td>
              <td
                style={{
                  textAlign: "left",
                  border: "1px solid #cbd5e1",
                  padding: density.cellPadding,
                  fontWeight: line ? 600 : 400,
                  color: line ? "#0f172a" : "#cbd5e1",
                }}
              >
                {line?.description || ""}
              </td>
              <td style={{ textAlign: "center", border: "1px solid #cbd5e1", padding: density.cellPadding }}>
                {line ? line.quantity || "" : ""}
              </td>
              <td style={{ textAlign: "center", border: "1px solid #cbd5e1", color: "#64748b", padding: density.cellPadding }}>
                {line?.unit || ""}
              </td>
              <td style={{ textAlign: "center", border: "1px solid #cbd5e1", fontSize: "9px", padding: density.cellPadding }}>
                {dmy(line?.checkIn)}
              </td>
              <td style={{ textAlign: "center", border: "1px solid #cbd5e1", fontSize: "9px", padding: density.cellPadding }}>
                {dmy(line?.checkOut)}
              </td>
              <td style={{ textAlign: "center", border: "1px solid #cbd5e1", padding: density.cellPadding }}>
                {line?.day ? `${line.day} hr` : ""}
              </td>
              <td
                style={{
                  textAlign: "right",
                  border: "1px solid #cbd5e1",
                  padding: density.cellPadding,
                  fontFamily: "monospace",
                }}
              >
                {line ? money(line.price, invoice.currency || invoice.fxPair) : ""}
              </td>
              <td style={{ textAlign: "center", border: "1px solid #cbd5e1", padding: density.cellPadding }}>
                {line && line.discount ? `${line.discount}%` : ""}
              </td>
              <td
                style={{
                  textAlign: "right",
                  border: "1px solid #cbd5e1",
                  padding: density.cellPadding,
                  fontFamily: "monospace",
                  fontWeight: 700,
                  color: primary,
                }}
              >
                {line ? money(line.lineTotal, invoice.currency || invoice.fxPair) : ""}
              </td>
            </tr>
          ))}
        </tbody>
      </table>

      {/* TOTAL BAR */}
      <div
        style={{
          display: "flex",
          justifyContent: "space-between",
          alignItems: "center",
          background: primary,
          color: "#ffffff",
          padding: "7px 12px",
          marginTop: "-1px",
          fontWeight: 800,
          fontSize: "11px",
        }}
      >
        <span style={{ letterSpacing: "0.5px" }}>SUBTOTAL TAGIHAN</span>
        <strong style={{ fontSize: "13px", fontFamily: "monospace" }}>
          {money(invoice.amountForeign || invoice.subtotal || invoice.total, invoice.fxPair || invoice.currency)}
        </strong>
      </div>

      {/* JADWAL TERMIN PEMBAYARAN (PAYMENT TENOR) */}
      {Boolean(invoice.paymentTenor?.milestones?.length) && (() => {
        const invCur = invoice.currency || invoice.fxPair || "SAR";
        const isActualTenor = invoice.paymentTenor?.tenorType === "ACTUAL";
        const curRate = invCur === "IDR" ? 1 : (invoice.paymentTenor?.manualExchangeRate || invoice.manualExchangeRate || invoice.fxRate || 1);
        const allocatedMilestones = allocateTenorMilestones(invoice.paymentTenor?.milestones, invoice.deposit || 0, true, curRate);
        return (
          <section
            style={{
              marginTop: "10px",
              border: `1px solid ${primary}40`,
              borderRadius: "6px",
              overflow: "hidden",
              background: "#ffffff",
            }}
          >
            <div
              style={{
                background: "#f8fafc",
                borderBottom: `1.5px solid ${primary}`,
                padding: "5px 10px",
                display: "flex",
                justifyContent: "space-between",
                alignItems: "center",
                flexWrap: "wrap",
                gap: "6px",
              }}
            >
              <div style={{ display: "flex", alignItems: "center", gap: "6px" }}>
                <span
                  style={{
                    fontSize: "9.5px",
                    fontWeight: 800,
                    color: primary,
                    textTransform: "uppercase",
                    letterSpacing: "0.5px",
                  }}
                >
                  {isActualTenor ? "REALISASI KAS & PEMBAYARAN AKTUAL" : "JADWAL TERMIN PEMBAYARAN (PAYMENT TENOR)"}
                </span>
                <span
                  style={{
                    fontSize: "8.5px",
                    padding: "1px 6px",
                    borderRadius: "4px",
                    background: primary,
                    color: "#ffffff",
                    fontWeight: 700,
                  }}
                >
                  {isActualTenor ? "Aktual & Kurs Berlaku" : `${invoice.paymentTenor?.tenorCount} Termin`}
                </span>
              </div>
              <div style={{ fontSize: "9px", color: "#475569" }}>
                {invCur === "IDR" ? (
                  <strong style={{ fontFamily: "monospace", color: primary }}>Mata Uang Lokal (IDR)</strong>
                ) : (
                  <>
                    {isActualTenor ? "Kurs Efektif / Acuan:" : "Kurs Acuan Manual:"}{" "}
                    <strong style={{ fontFamily: "monospace", color: primary }}>
                      Rp {curRate.toLocaleString("id-ID")} / {invCur}
                    </strong>
                  </>
                )}
              </div>
            </div>

            <table
              style={{
                width: "100%",
                borderCollapse: "collapse",
                fontSize: "9px",
                textAlign: "left",
              }}
            >
              <thead>
                <tr style={{ background: "#f8fafc", color: "#475569", borderBottom: "1px solid #e2e8f0" }}>
                  <th style={{ padding: "4px 8px", width: "65px" }}>{isActualTenor ? "TAHAP" : "TERMIN"}</th>
                  <th style={{ padding: "4px 8px" }}>{isActualTenor ? "REALISASI / SISA TAGIHAN" : "KETERANGAN / TAHAP"}</th>
                  <th style={{ padding: "4px 8px", textAlign: "center" }}>{isActualTenor ? "TANGGAL" : "JATUH TEMPO"}</th>
                  <th style={{ padding: "4px 8px", textAlign: "center", width: "65px" }}>{isActualTenor ? "PORSI" : "BOBOT"}</th>
                  <th style={{ padding: "4px 8px", textAlign: "right" }}>NOMINAL ({invCur})</th>
                  <th style={{ padding: "4px 8px", textAlign: "right" }}>SETARA IDR</th>
                  <th style={{ padding: "4px 8px", textAlign: "center", width: "95px" }}>STATUS</th>
                </tr>
              </thead>
              <tbody>
                {allocatedMilestones.map((m) => {
                  const setaraIdr = m.targetAmount;
                  const isPast = !isActualTenor && Boolean(m.dueDate) && new Date(m.dueDate) < new Date(today()) && !m.isPaid;
                  return (
                    <tr key={m.termin} style={{ borderBottom: "1px solid #f1f5f9" }}>
                      <td style={{ padding: "4px 8px", fontWeight: 700, color: primary }}>
                        {isActualTenor ? `Tahap ${m.termin}` : `Termin ${m.termin}`}
                      </td>
                      <td style={{ padding: "4px 8px", fontWeight: 600, color: "#1e293b" }}>
                        <div>{m.name}</div>
                        {isActualTenor && m.prevailingRate && m.prevailingRate !== 1 && (
                          <div style={{ fontSize: "8px", color: "#64748b", fontWeight: 500 }}>
                            Kurs Berlaku: Rp {Number(m.prevailingRate).toLocaleString("id-ID")} {m.paymentCurrency ? `(${m.paymentCurrency})` : ""}
                          </div>
                        )}
                      </td>
                      <td style={{ padding: "4px 8px", textAlign: "center", fontFamily: "monospace" }}>
                        {dmy(m.dueDate)}
                      </td>
                      <td style={{ padding: "4px 8px", textAlign: "center", fontWeight: 700 }}>
                        {m.percentage > 0 ? `${m.percentage}%` : "Fleksibel"}
                      </td>
                      <td style={{ padding: "4px 8px", textAlign: "right", fontFamily: "monospace", fontWeight: 600 }}>
                        {money(m.amountOriginal, invCur)}
                      </td>
                      <td style={{ padding: "4px 8px", textAlign: "right", fontFamily: "monospace", fontWeight: 700, color: "#0f172a" }}>
                        {money(setaraIdr, "IDR")}
                      </td>
                      <td style={{ padding: "4px 8px", textAlign: "center" }}>
                        <span
                          style={{
                            fontSize: "8px",
                            fontWeight: 800,
                            padding: "1px 6px",
                            borderRadius: "4px",
                            textTransform: "uppercase",
                            background: m.isPaid ? "#dcfce7" : m.isPartial ? "#dbeafe" : isPast ? "#fee2e2" : "#f1f5f9",
                            color: m.isPaid ? "#15803d" : m.isPartial ? "#1d4ed8" : isPast ? "#b91c1c" : "#475569",
                            border: m.isPaid ? "1px solid #86efac" : m.isPartial ? "1px solid #93c5fd" : isPast ? "1px solid #fca5a5" : "1px solid #cbd5e1",
                          }}
                        >
                          {m.isPaid ? "✓ Lunas" : m.isPartial ? "⚡ Sebagian" : isPast ? "⚠️ Jatuh Tempo" : isActualTenor ? "Saldo Terbuka" : "Belum Tempo"}
                        </span>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </section>
        );
      })()}

      {/* LOWER SECTION: PRODUCT DETAIL, TERMS, & SETTLEMENT BOX */}
      <div
        style={{
          display: "grid",
          gridTemplateColumns: "1.15fr 0.85fr",
          gap: "12px",
          marginTop: "10px",
        }}
      >
        {/* LEFT COLUMN: NOTES & TERMS */}
        <div>
          {invoice.productDetail && (
            <div
              style={{
                background: "#f8fafc",
                border: "1px solid #e2e8f0",
                borderRadius: "6px",
                padding: "8px 10px",
                marginBottom: "8px",
              }}
            >
              <div
                style={{
                  fontSize: "9px",
                  fontWeight: 800,
                  color: primary,
                  textTransform: "uppercase",
                  letterSpacing: "0.5px",
                  marginBottom: "3px",
                }}
              >
                DETAIL PRODUK &amp; SPESIFIKASI
              </div>
              <p style={{ margin: 0, fontSize: "9.5px", color: "#475569", lineHeight: 1.4 }}>
                {invoice.productDetail}
              </p>
            </div>
          )}

          {d.showTerms && (
            <div
              style={{
                background: "#f8fafc",
                border: "1px solid #e2e8f0",
                borderRadius: "6px",
                padding: "8px 10px",
              }}
            >
              <div
                style={{
                  fontSize: "9px",
                  fontWeight: 800,
                  color: primary,
                  textTransform: "uppercase",
                  letterSpacing: "0.5px",
                  marginBottom: "4px",
                }}
              >
                KETENTUAN PEMBAYARAN
              </div>
              <ul
                style={{
                  margin: 0,
                  paddingLeft: "14px",
                  fontSize: "9px",
                  color: "#475569",
                  lineHeight: 1.45,
                }}
              >
                {terms.slice(0, 5).map((term, idx) => (
                  <li key={idx}>{term}</li>
                ))}
              </ul>
            </div>
          )}
        </div>

        {/* RIGHT COLUMN: FINANCIAL SETTLEMENT */}
        <div
          style={{
            border: "1px solid #cbd5e1",
            borderRadius: "6px",
            overflow: "hidden",
            background: "#ffffff",
          }}
        >
          <div
            style={{
              background: "#f8fafc",
              borderBottom: "1px solid #cbd5e1",
              padding: "5px 10px",
              fontSize: "10px",
              fontWeight: 800,
              color: primary,
              textTransform: "uppercase",
            }}
          >
            REKAPITULASI PEMBAYARAN
          </div>
          <div style={{ padding: "6px 10px", fontSize: "10px" }}>
            <div
              style={{
                display: "flex",
                justifyContent: "space-between",
                padding: "3px 0",
                borderBottom: "1px solid #f1f5f9",
              }}
            >
              <span style={{ color: "#64748b" }}>
                {(invoice.fxPair || invoice.currency) === "IDR" ? "Mata Uang Tagihan:" : `Kurs ${invoice.fxPair || "SAR"} → IDR:`}
              </span>
              <strong style={{ fontFamily: "monospace", color: "#334155" }}>
                {(invoice.fxPair || invoice.currency) === "IDR"
                  ? "IDR (Lokal)"
                  : `IDR ${Number(invoice.fxRate || 0).toLocaleString("id-ID")}`}
              </strong>
            </div>
            <div
              style={{
                display: "flex",
                justifyContent: "space-between",
                padding: "3px 0",
                borderBottom: "1px solid #f1f5f9",
              }}
            >
              <span style={{ color: "#64748b" }}>Uang Muka / DP:</span>
              <strong style={{ fontFamily: "monospace", color: "#059669" }}>
                {money(invoice.deposit || 0, "IDR")}
              </strong>
            </div>
            <div
              style={{
                display: "flex",
                justifyContent: "space-between",
                padding: "3px 0",
                borderBottom: "1px solid #f1f5f9",
              }}
            >
              <span style={{ color: "#64748b" }}>Sisa Pembayaran:</span>
              <strong
                style={{
                  fontFamily: "monospace",
                  color: invoice.remaining > 0 ? "#b91c1c" : "#059669",
                }}
              >
                {money(invoice.remaining || 0, "IDR")}
              </strong>
            </div>

            <div
              style={{
                background: primary,
                color: "#ffffff",
                padding: "6px 8px",
                borderRadius: "4px",
                marginTop: "6px",
                display: "flex",
                justifyContent: "space-between",
                alignItems: "center",
              }}
            >
              <span style={{ fontSize: "9px", fontWeight: 700 }}>JUMLAH IDR:</span>
              <strong style={{ fontSize: "12px", fontFamily: "monospace" }}>
                {money(invoice.amountIdr || invoice.total || 0, "IDR")}
              </strong>
            </div>
          </div>
        </div>
      </div>

      {/* TERBILANG BOX */}
      <div
        style={{
          border: "1px dashed #94a3b8",
          borderRadius: "6px",
          background: "#f8fafc",
          padding: "6px 10px",
          margin: "10px 0",
          fontSize: "9.5px",
          display: "flex",
          gap: "6px",
          alignItems: "baseline",
        }}
      >
        <span style={{ fontWeight: 800, color: primary, textTransform: "uppercase" }}>
          TERBILANG:
        </span>
        <span style={{ fontStyle: "italic", color: "#334155", fontWeight: 600 }}>
          {invoice.terbilang || "-"}
        </span>
      </div>

      {/* BANK REMITTANCE INSTRUCTIONS */}
      {d.showBankDetails && (
        <div
          style={{
            border: "1px solid #e2e8f0",
            borderRadius: "6px",
            background: "#ffffff",
            padding: "8px 10px",
            display: "flex",
            justifyContent: "space-between",
            alignItems: "center",
            flexWrap: "wrap",
            gap: "8px",
            fontSize: "9.5px",
          }}
        >
          <div>
            <span style={{ fontWeight: 800, color: primary, textTransform: "uppercase" }}>
              REKENING PEMBAYARAN RESMI:
            </span>{" "}
            <strong style={{ color: "#0f172a" }}>{invoice.bankName || "Bank Mandiri"}</strong> · No.
            Rek:{" "}
            <strong style={{ fontFamily: "monospace", color: primary, fontSize: "11px" }}>
              {invoice.bankAccountNumber || "123-00-9876543-2"}
            </strong>{" "}
            · A.N: <strong>{invoice.bankAccountName || invoice.sellerName}</strong>
            {invoice.iban ? ` · IBAN: ${invoice.iban}` : ""}
          </div>
          <div style={{ color: "#64748b", fontSize: "8.5px" }}>
            * Mohon sertakan nomor invoice #{documentNumber} pada berita transfer
          </div>
        </div>
      )}

      {/* SIGNATURE SECTION */}
      {d.showSignature && (
        <section
          style={{
            display: "grid",
            gridTemplateColumns: d.showQrStamp ? "1fr 1.2fr 1fr 90px" : "1fr 1.2fr 1fr",
            gap: "12px",
            marginTop: "14px",
            textAlign: "center",
          }}
        >
          {/* DIBUAT OLEH */}
          <div
            style={{
              border: "1px solid #e2e8f0",
              borderRadius: "6px",
              padding: "8px",
              display: "flex",
              flexDirection: "column",
              justifyContent: "space-between",
              minHeight: "95px",
            }}
          >
            <div style={{ fontSize: "9px", fontWeight: 700, color: "#64748b", textTransform: "uppercase" }}>
              Dibuat Oleh:
            </div>
            <div style={{ height: "45px" }} />
            <div>
              <strong style={{ display: "block", fontSize: "10.5px", color: "#0f172a" }}>
                {invoice.preparedBy || "Staff Finance"}
              </strong>
              <span style={{ fontSize: "8.5px", color: "#64748b" }}>Admin Keuangan</span>
            </div>
          </div>

          {/* DISETUJUI OLEH (WITH E-SIGN & OFFICIAL STAMP OVERLAY) */}
          <div
            style={{
              border: `1px solid ${primary}`,
              borderRadius: "6px",
              padding: "8px",
              display: "flex",
              flexDirection: "column",
              justifyContent: "space-between",
              minHeight: "95px",
              position: "relative",
              background: "#ffffff",
            }}
          >
            <div style={{ fontSize: "9px", fontWeight: 800, color: primary, textTransform: "uppercase" }}>
              Disetujui Oleh (Authorized):
            </div>

            <div
              style={{
                position: "relative",
                height: "55px",
                width: "100%",
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
                margin: "2px 0",
              }}
            >
              {/* OFFICIAL STAMP PNG */}
              {d.showStamp && Boolean(invoice.stampData) && (
                <img
                  src={invoice.stampData}
                  alt="Official Stamp"
                  style={{
                    position: "absolute",
                    maxHeight: "55px",
                    maxWidth: "95px",
                    objectFit: "contain",
                    opacity: 0.82,
                    zIndex: 0,
                    pointerEvents: "none",
                  }}
                />
              )}
              {/* E-SIGNATURE PNG */}
              {Boolean(invoice.signatureData) ? (
                <img
                  src={invoice.signatureData}
                  alt="Electronic Signature"
                  style={{
                    position: "relative",
                    maxHeight: "48px",
                    maxWidth: "130px",
                    objectFit: "contain",
                    zIndex: 1,
                    pointerEvents: "none",
                  }}
                />
              ) : (
                <span style={{ fontSize: "9px", color: "#94a3b8", fontStyle: "italic" }}>
                  [ Tanda Tangan Digital ]
                </span>
              )}
            </div>

            <div>
              <strong style={{ display: "block", fontSize: "10.5px", color: "#0f172a" }}>
                {invoice.approvedBy || invoice.signerName || "Direktur Operasional"}
              </strong>
              <span style={{ fontSize: "8.5px", color: "#64748b" }}>
                {invoice.signerRole || "Otorisasi Resmi Tamima"}
              </span>
              {Boolean(invoice.signatureData) && (
                <span
                  style={{
                    display: "block",
                    fontSize: "7.5px",
                    color: "#059669",
                    fontWeight: 700,
                    letterSpacing: "0.03em",
                  }}
                >
                  ✓ DIGITALLY SIGNED &amp; VERIFIED
                </span>
              )}
            </div>
          </div>

          {/* DITERIMA OLEH */}
          <div
            style={{
              border: "1px solid #e2e8f0",
              borderRadius: "6px",
              padding: "8px",
              display: "flex",
              flexDirection: "column",
              justifyContent: "space-between",
              minHeight: "95px",
            }}
          >
            <div style={{ fontSize: "9px", fontWeight: 700, color: "#64748b", textTransform: "uppercase" }}>
              Diterima Oleh:
            </div>
            <div style={{ height: "45px" }} />
            <div>
              <strong style={{ display: "block", fontSize: "10.5px", color: "#0f172a" }}>
                {invoice.receivedBy || invoice.customerName || "Pihak Pembayar"}
              </strong>
              <span style={{ fontSize: "8.5px", color: "#64748b" }}>Tanda Tangan &amp; Cap Travel</span>
            </div>
          </div>

          {/* OPTIONAL QR STAMP */}
          {d.showQrStamp && (
            <div
              style={{
                border: "1px dashed #cbd5e1",
                borderRadius: "6px",
                padding: "6px",
                display: "flex",
                flexDirection: "column",
                alignItems: "center",
                justifyContent: "center",
                background: "#f8fafc",
              }}
            >
              <div
                style={{
                  width: "48px",
                  height: "48px",
                  background: "#ffffff",
                  border: "1px solid #e2e8f0",
                  borderRadius: "4px",
                  display: "grid",
                  placeItems: "center",
                  color: primary,
                }}
              >
                <QrCode size={36} />
              </div>
              <span style={{ fontSize: "7px", color: "#64748b", fontWeight: 700, marginTop: "4px", textTransform: "uppercase" }}>
                Validasi Digital
              </span>
            </div>
          )}
        </section>
      )}

      {/* FOOTER */}
      <footer
        style={{
          display: "flex",
          justifyContent: "space-between",
          alignItems: "center",
          borderTop: "1px solid #e2e8f0",
          paddingTop: "6px",
          marginTop: "12px",
          fontSize: "8.5px",
          color: "#94a3b8",
        }}
      >
        <span>
          {invoice.invoiceFooter ||
            "Dokumen ini diterbitkan secara elektronik dan sah sebagai bukti penagihan resmi."}
        </span>
        <span>Halaman 1 dari 1 · Ukuran Cetak: A4 Standard (210 × 297 mm)</span>
      </footer>
    </article>
  );
}

/* ==========================================================================
   2. CONFIRMATION LETTER PAPER (CL · SURAT KONFIRMASI PEMESANAN & FASILITAS)
   ========================================================================== */

export function ConfirmationLetterPaper({
  letter,
  documentNumber,
  design = DEFAULT_DOCUMENT_DESIGN,
}: {
  letter: ConfirmationLetterSnapshot;
  documentNumber: string;
  design?: DocumentDesignSettings;
}) {
  const d = design || DEFAULT_DOCUMENT_DESIGN;
  const primary = d.primaryColor || "#16325c";
  const accent = d.accentColor || "#d97706";
  const density = getDensityStyle(d.density);
  const fontFam = getFontFamilyStyle(d.fontFamily);
  const paddingMm = d.paperPaddingMm || 12;

  const sellerAddress = [letter.sellerAddress, letter.sellerPhone, letter.sellerEmail]
    .filter(Boolean)
    .join(" · ");

  return (
    <article
      data-print-target="true"
      className="print-paper-target print-paper-a4 tamima-a4-doc cl-paper-root"
      style={{
        width: "100%",
        maxWidth: "210mm",
        minHeight: "297mm",
        margin: "0 auto",
        background: "#ffffff",
        color: "#1e293b",
        fontFamily: fontFam,
        padding: `${paddingMm}mm ${Math.round(paddingMm * 1.15)}mm`,
        boxSizing: "border-box",
        position: "relative",
        boxShadow: "0 4px 25px rgba(0,0,0,0.06)",
        fontSize: density.fontSize,
        lineHeight: density.lineHeight,
      }}
    >
      <DocumentWatermarkOverlay design={d} />

      {/* MODERN ACCENT BAR */}
      {d.headerStyle === "modern" && (
        <div
          style={{
            height: "4px",
            background: `linear-gradient(90deg, ${primary}, ${accent})`,
            marginBottom: "12px",
            borderRadius: "2px",
          }}
        />
      )}

      {/* FORMAL KOP SURAT */}
      <header
        style={{
          display: "flex",
          alignItems: d.headerStyle === "minimal" ? "center" : "flex-start",
          justifyContent: "space-between",
          borderBottom: d.headerStyle === "minimal" ? "1px solid #cbd5e1" : `2.5px solid ${primary}`,
          paddingBottom: "10px",
          gap: "16px",
        }}
      >
        <div style={{ display: "flex", alignItems: "center", gap: "14px" }}>
          {d.showLogo && (
            Boolean(letter.logoData) ? (
              <img
                src={letter.logoData}
                alt="Logo Perusahaan"
                style={{ maxHeight: "60px", maxWidth: "150px", objectFit: "contain", flexShrink: 0 }}
              />
            ) : (
              <div
                style={{
                  width: "48px",
                  height: "48px",
                  borderRadius: "8px",
                  background: primary,
                  color: "#ffffff",
                  display: "grid",
                  placeItems: "center",
                  fontWeight: 900,
                  fontSize: "22px",
                  flexShrink: 0,
                }}
              >
                T
              </div>
            )
          )}
          <div>
            <h1
              style={{
                margin: 0,
                fontSize: "17px",
                fontWeight: 900,
                color: primary,
                letterSpacing: "-0.2px",
                textTransform: "uppercase",
              }}
            >
              {letter.sellerName || "TAMIMA HAJJ & UMRAH SERVICE"}
            </h1>
            {d.showLegalName && (
              <div style={{ fontSize: "10px", fontWeight: 700, color: "#64748b" }}>
                {letter.sellerLegalName || "PT TAMIMA TOUR & TRAVEL"}
                {d.showLicenseKemenag && (letter.sellerLicenseNumber ? ` · ${letter.sellerLicenseNumber}` : " · SK Kemenag No. 129/2021")}
              </div>
            )}
            <div style={{ fontSize: "9px", color: "#64748b", marginTop: "2px" }}>
              {sellerAddress || "Jl. TB Simatupang No. 18, Jakarta Selatan · Telp: 0811-363838-115"}
            </div>
          </div>
        </div>

        <div style={{ textAlign: "right" }}>
          <div
            style={{
              fontSize: "10px",
              fontWeight: 800,
              color: accent,
              textTransform: "uppercase",
              letterSpacing: "1px",
            }}
          >
            CONFIRMATION LETTER
          </div>
          <div
            style={{
              fontSize: "13px",
              fontWeight: 900,
              color: primary,
              fontFamily: "monospace",
              marginTop: "2px",
            }}
          >
            {documentNumber}
          </div>
          <div style={{ fontSize: "9.5px", color: "#64748b", marginTop: "1px" }}>
            Tanggal: {dmy(letter.letterDate)}
          </div>
        </div>
      </header>

      {/* RECIPIENT & TITLE BANNER */}
      <section style={{ margin: "12px 0 10px" }}>
        <div
          style={{
            display: "flex",
            justifyContent: "space-between",
            alignItems: "flex-start",
            background: "#f8fafc",
            border: "1px solid #cbd5e1",
            borderRadius: "6px",
            padding: "9px 12px",
          }}
        >
          <div>
            <div style={{ fontSize: "9px", fontWeight: 800, color: "#64748b", textTransform: "uppercase" }}>
              Kepada Yth. Pimpinan Travel Partner:
            </div>
            <strong style={{ fontSize: "13px", color: "#0f172a", display: "block", marginTop: "1px" }}>
              {letter.clientCompany || letter.clientName || "Bapak/Ibu Pimpinan Travel"}
            </strong>
            <div style={{ fontSize: "10px", color: "#475569" }}>
              U.p: {letter.clientPic || letter.clientName || "-"} · Telp/WA: {letter.clientPhone || "-"}
            </div>
          </div>

          <div style={{ textAlign: "right" }}>
            <span
              style={{
                display: "inline-flex",
                alignItems: "center",
                gap: "4px",
                background: "#ecfdf5",
                color: "#047857",
                border: "1px solid #a7f3d0",
                fontSize: "10px",
                fontWeight: 800,
                padding: "3px 8px",
                borderRadius: "20px",
              }}
            >
              <BadgeCheck size={13} /> CONFIRMED &amp; GUARANTEED
            </span>
            <div style={{ fontSize: "9.5px", color: "#64748b", marginTop: "3px" }}>
              Ref Booking: <strong style={{ color: primary, fontFamily: "monospace" }}>{letter.bookingReference}</strong>
            </div>
          </div>
        </div>
      </section>

      {/* DOCUMENT HEADING */}
      <div style={{ textAlign: "center", margin: "10px 0 12px" }}>
        <h2
          style={{
            margin: 0,
            fontSize: "14px",
            fontWeight: 900,
            color: primary,
            letterSpacing: "0.5px",
            textTransform: "uppercase",
          }}
        >
          {letter.serviceType === "Hotel"
            ? "SURAT KONFIRMASI RESERVASI AKOMODASI & HOTEL"
            : letter.serviceType === "Ticket"
            ? "SURAT KONFIRMASI PEMESANAN TIKET PENERBANGAN"
            : letter.serviceType === "Vehicle"
            ? "SURAT KONFIRMASI ARMADA & TRANSPORTASI"
            : letter.serviceType === "Haramain"
            ? "SURAT KONFIRMASI TIKET KERETA CEPAT HARAMAIN (HHR)"
            : letter.serviceType === "Visa"
            ? "SURAT KONFIRMASI PENGURUSAN VISA & DOKUMEN"
            : "SURAT KONFIRMASI LAYANAN & FASILITAS"}
        </h2>
        <div style={{ fontSize: "10px", color: "#64748b", fontStyle: "italic", marginTop: "2px" }}>
          Official Booking Confirmation · Service Allocation &amp; Financial Terms ({letter.serviceType || "Travel Service"})
        </div>
      </div>

      {/* GROUP / BOOKING OVERVIEW CARD */}
      <section
        style={{
          border: "1px solid #cbd5e1",
          borderRadius: "6px",
          overflow: "hidden",
          marginBottom: "12px",
        }}
      >
        <div
          style={{
            background: primary,
            color: "#ffffff",
            padding: "5px 10px",
            fontSize: "10px",
            fontWeight: 800,
            letterSpacing: "0.5px",
            textTransform: "uppercase",
          }}
        >
          1. INFORMASI UMUM PEMESANAN (BOOKING SPECIFICATION)
        </div>
        <div
          style={{
            display: "grid",
            gridTemplateColumns: "repeat(3, 1fr)",
            gap: "8px 12px",
            padding: "9px 12px",
            fontSize: "10px",
            background: "#ffffff",
          }}
        >
          <div>
            <span style={{ color: "#64748b", display: "block", fontSize: "9px" }}>Nama Layanan / Grup:</span>
            <strong style={{ color: "#0f172a" }}>{letter.groupName}</strong>
          </div>
          {Boolean(letter.programDuration) && (
            <div>
              <span style={{ color: "#64748b", display: "block", fontSize: "9px" }}>Durasi / Jenis Program:</span>
              <strong style={{ color: "#0f172a" }}>{letter.programDuration}</strong>
            </div>
          )}
          <div>
            <span style={{ color: "#64748b", display: "block", fontSize: "9px" }}>Kuantitas / Peserta:</span>
            <strong style={{ color: primary }}>
              {letter.quantitySummary ||
                (letter.paxCount > 0
                  ? `${letter.paxCount} Pax${letter.childPax ? ` (${letter.adultPax} Dewasa, ${letter.childPax} Anak)` : ""}`
                  : "Sesuai Kontrak")}
            </strong>
          </div>
          <div>
            <span style={{ color: "#64748b", display: "block", fontSize: "9px" }}>Tanggal / Periode Layanan:</span>
            <strong style={{ color: "#0f172a" }}>
              {dmy(letter.departureDate)}{letter.returnDate ? ` – ${dmy(letter.returnDate)}` : ""}
            </strong>
          </div>
          {Boolean(letter.airlineCarrier) && (
            <div>
              <span style={{ color: "#64748b", display: "block", fontSize: "9px" }}>Maskapai / Penerbangan:</span>
              <strong style={{ color: "#0f172a" }}>{letter.airlineCarrier}</strong>
            </div>
          )}
          {Boolean(letter.flightDeparture) && (
            <div>
              <span style={{ color: "#64748b", display: "block", fontSize: "9px" }}>Rute Penerbangan:</span>
              <span style={{ color: "#334155", fontSize: "9.5px", fontWeight: 600 }}>
                {letter.flightDeparture}
              </span>
            </div>
          )}
        </div>
      </section>

      {/* CONFIRMED HOTELS TABLE */}
      {d.clShowHotelsTable && letter.hotels.length > 0 && (
        <section
          style={{
            border: "1px solid #cbd5e1",
            borderRadius: "6px",
            overflow: "hidden",
            marginBottom: "12px",
          }}
        >
          <div
            style={{
              background: primary,
              color: "#ffffff",
              padding: "5px 10px",
              fontSize: "10px",
              fontWeight: 800,
              letterSpacing: "0.5px",
              textTransform: "uppercase",
            }}
          >
            2. KONFIRMASI AKOMODASI &amp; HOTEL (CONFIRMED HOTELS)
          </div>
          <table style={{ width: "100%", borderCollapse: "collapse", fontSize: "9.5px" }}>
            <thead>
              <tr style={{ background: "#f1f5f9", color: "#334155", borderBottom: "1px solid #cbd5e1" }}>
                <th style={{ padding: "6px 8px", textAlign: "left" }}>KOTA</th>
                <th style={{ padding: "6px 8px", textAlign: "left" }}>NAMA HOTEL</th>
                <th style={{ padding: "6px 8px", textAlign: "center" }}>CHECK IN</th>
                <th style={{ padding: "6px 8px", textAlign: "center" }}>CHECK OUT</th>
                <th style={{ padding: "6px 8px", textAlign: "center" }}>DURASI</th>
                <th style={{ padding: "6px 8px", textAlign: "left" }}>TIPE KAMAR</th>
                <th style={{ padding: "6px 8px", textAlign: "left" }}>KONSUMSI</th>
              </tr>
            </thead>
            <tbody>
              {letter.hotels.map((h, i) => (
                <tr
                  key={i}
                  style={{
                    borderBottom: i === letter.hotels.length - 1 ? "none" : "1px solid #e2e8f0",
                    background: i % 2 === 0 ? "#ffffff" : "#fbfcfe",
                  }}
                >
                  <td style={{ padding: "6px 8px", fontWeight: 800, color: primary }}>{h.city}</td>
                  <td style={{ padding: "6px 8px", fontWeight: 700, color: "#0f172a" }}>{h.hotelName}</td>
                  <td style={{ padding: "6px 8px", textAlign: "center" }}>{dmy(h.checkIn)}</td>
                  <td style={{ padding: "6px 8px", textAlign: "center" }}>{dmy(h.checkOut)}</td>
                  <td style={{ padding: "6px 8px", textAlign: "center", fontWeight: 700 }}>
                    {h.durationNights} Malam
                  </td>
                  <td style={{ padding: "6px 8px", color: "#475569" }}>{h.roomType || "-"}</td>
                  <td style={{ padding: "6px 8px", color: "#059669", fontWeight: 600 }}>
                    {h.mealPlan || "Sesuai Paket"}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </section>
      )}

      {/* CONFIRMED SERVICE COMPONENTS / ITEMS TABLE (LA B2B, TICKET, VEHICLE, HARAMAIN, VISA) */}
      {Boolean(letter.serviceItems?.length) && (
        <section
          style={{
            border: "1px solid #cbd5e1",
            borderRadius: "6px",
            overflow: "hidden",
            marginBottom: "12px",
          }}
        >
          <div
            style={{
              background: primary,
              color: "#ffffff",
              padding: "5px 10px",
              fontSize: "10px",
              fontWeight: 800,
              letterSpacing: "0.5px",
              textTransform: "uppercase",
            }}
          >
            {letter.hotels.length > 0 && d.clShowHotelsTable
              ? "RINCIAN KOMPONEN & LAYANAN TERKONFIRMASI"
              : "2. RINCIAN LAYANAN & KOMPONEN TERKONFIRMASI"}
          </div>
          <table style={{ width: "100%", borderCollapse: "collapse", fontSize: "9.5px" }}>
            <thead>
              <tr style={{ background: "#f1f5f9", color: "#334155", borderBottom: "1px solid #cbd5e1" }}>
                <th style={{ padding: "5px 8px", textAlign: "left", width: "110px" }}>KATEGORI</th>
                <th style={{ padding: "5px 8px", textAlign: "left" }}>DESKRIPSI LAYANAN</th>
                <th style={{ padding: "5px 8px", textAlign: "center", width: "120px" }}>TANGGAL / PERIODE</th>
                <th style={{ padding: "5px 8px", textAlign: "center", width: "95px" }}>KUANTITAS</th>
                <th style={{ padding: "5px 8px", textAlign: "left" }}>KODE / CATATAN</th>
              </tr>
            </thead>
            <tbody>
              {letter.serviceItems!.map((item, idx) => (
                <tr
                  key={idx}
                  style={{
                    borderBottom: idx === letter.serviceItems!.length - 1 ? "none" : "1px solid #e2e8f0",
                    background: idx % 2 === 0 ? "#ffffff" : "#fbfcfe",
                  }}
                >
                  <td style={{ padding: "5px 8px", fontWeight: 800, color: primary }}>{item.category}</td>
                  <td style={{ padding: "5px 8px", fontWeight: 700, color: "#0f172a" }}>{item.name}</td>
                  <td style={{ padding: "5px 8px", textAlign: "center", fontFamily: "monospace", fontSize: "9px" }}>
                    {item.startDate ? `${dmy(item.startDate)}${item.endDate ? ` – ${dmy(item.endDate)}` : ""}` : "-"}
                  </td>
                  <td style={{ padding: "5px 8px", textAlign: "center", fontWeight: 700 }}>{item.qtyLabel}</td>
                  <td style={{ padding: "5px 8px", color: "#475569", fontSize: "9px" }}>
                    {[item.confirmationCode ? `Ref: ${item.confirmationCode}` : "", item.notes || ""].filter(Boolean).join(" · ") || "-"}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </section>
      )}

      {/* TRANSPORT, TRAIN, & VISA (ONLY WHEN APPLICABLE TO THIS BOOKING) */}
      {(() => {
        const showTransportCard =
          d.clShowTransport &&
          (Boolean(letter.transportType) || Boolean(letter.transportRoute) || (d.clShowHhr && Boolean(letter.trainHhr)));
        const showVisaCard = d.clShowVisaHandling && Boolean(letter.visaInfo);
        if (!showTransportCard && !showVisaCard) return null;
        return (
          <section
            style={{
              display: "grid",
              gridTemplateColumns: showTransportCard && showVisaCard ? "1fr 1fr" : "1fr",
              gap: "10px",
              marginBottom: "12px",
            }}
          >
            {showTransportCard && (
              <div style={{ border: "1px solid #cbd5e1", borderRadius: "6px", overflow: "hidden" }}>
                <div
                  style={{
                    background: "#f1f5f9",
                    padding: "4px 8px",
                    fontSize: "9.5px",
                    fontWeight: 800,
                    color: primary,
                    borderBottom: "1px solid #cbd5e1",
                    textTransform: "uppercase",
                  }}
                >
                  TRANSPORTASI &amp; PERJALANAN DARAT
                </div>
                <div style={{ padding: "8px", fontSize: "9.5px", lineHeight: 1.45 }}>
                  {Boolean(letter.transportType) && (
                    <div>
                      <span style={{ color: "#64748b" }}>Armada / Kendaraan:</span>{" "}
                      <strong>{letter.transportType}</strong>
                    </div>
                  )}
                  {Boolean(letter.transportRoute) && (
                    <div style={{ marginTop: "2px" }}>
                      <span style={{ color: "#64748b" }}>Rute Layanan:</span>{" "}
                      <span style={{ color: "#334155" }}>{letter.transportRoute}</span>
                    </div>
                  )}
                  {d.clShowHhr && Boolean(letter.trainHhr) && (
                    <div style={{ marginTop: "2px" }}>
                      <span style={{ color: "#64748b" }}>Kereta Cepat HHR:</span>{" "}
                      <span style={{ color: primary, fontWeight: 600 }}>{letter.trainHhr}</span>
                    </div>
                  )}
                </div>
              </div>
            )}

            {showVisaCard && (
              <div style={{ border: "1px solid #cbd5e1", borderRadius: "6px", overflow: "hidden" }}>
                <div
                  style={{
                    background: "#f1f5f9",
                    padding: "4px 8px",
                    fontSize: "9.5px",
                    fontWeight: 800,
                    color: primary,
                    borderBottom: "1px solid #cbd5e1",
                    textTransform: "uppercase",
                  }}
                >
                  VISA &amp; DOKUMEN PERJALANAN
                </div>
                <div style={{ padding: "8px", fontSize: "9.5px", lineHeight: 1.45 }}>
                  <div>
                    <span style={{ color: "#64748b" }}>Rincian Visa:</span>{" "}
                    <strong style={{ color: "#059669" }}>{letter.visaInfo}</strong>
                  </div>
                  <div style={{ marginTop: "2px", color: "#475569" }}>
                    Diproses sesuai data manifest dan ketentuan resmi booking {letter.bookingReference}.
                  </div>
                </div>
              </div>
            )}
          </section>
        );
      })()}

      {/* FINANCIAL CONFIRMATION BAR */}
      {d.clShowFinancialRecap && (
        <section
          style={{
            border: `1.5px solid ${primary}`,
            borderRadius: "6px",
            background: "#f8fafc",
            padding: "8px 12px",
            marginBottom: "12px",
            display: "flex",
            justifyContent: "space-between",
            alignItems: "center",
            flexWrap: "wrap",
            gap: "8px",
          }}
        >
          <div>
            <div style={{ fontSize: "9px", fontWeight: 800, color: "#64748b", textTransform: "uppercase" }}>
              TOTAL BIAYA PAKET DIKONFIRMASI:
            </div>
            <strong style={{ fontSize: "14px", color: primary, fontFamily: "monospace" }}>
              {money(letter.totalAmount, letter.currency)}
            </strong>
          </div>

          <div>
            <div style={{ fontSize: "9px", fontWeight: 800, color: "#64748b", textTransform: "uppercase" }}>
              UANG MUKA (DP) DITERIMA:
            </div>
            <strong style={{ fontSize: "13px", color: "#059669", fontFamily: "monospace" }}>
              {money(letter.depositAmount, letter.currency)}
            </strong>
          </div>

          <div>
            <div style={{ fontSize: "9px", fontWeight: 800, color: "#64748b", textTransform: "uppercase" }}>
              SISA PELUNASAN:
            </div>
            <strong style={{ fontSize: "13px", color: "#b91c1c", fontFamily: "monospace" }}>
              {money(letter.balanceDue, letter.currency)}
            </strong>
          </div>

          {Boolean(letter.paymentTenor?.manualExchangeRate || letter.manualExchangeRate) && (
            <div>
              <div style={{ fontSize: "9px", fontWeight: 800, color: "#64748b", textTransform: "uppercase" }}>
                KURS ACUAN MANUAL:
              </div>
              <strong style={{ fontSize: "12px", color: primary, fontFamily: "monospace" }}>
                Rp {(letter.paymentTenor?.manualExchangeRate || letter.manualExchangeRate || 1).toLocaleString("id-ID")} / {letter.currency}
              </strong>
            </div>
          )}

          <div style={{ textAlign: "right" }}>
            <div style={{ fontSize: "9px", fontWeight: 800, color: "#64748b", textTransform: "uppercase" }}>
              BATAS PELUNASAN (DUE DATE):
            </div>
            <strong style={{ fontSize: "11px", color: "#0f172a" }}>
              {dmy(letter.paymentDeadline || letter.departureDate)}
            </strong>
          </div>
        </section>
      )}

      {/* JADWAL TERMIN PEMBAYARAN RESMI (PAYMENT TENOR) */}
      {Boolean(letter.paymentTenor?.milestones?.length) && (() => {
        const isActualTenor = letter.paymentTenor?.tenorType === "ACTUAL";
        const curRate = letter.currency === "IDR" ? 1 : (letter.paymentTenor?.manualExchangeRate || letter.manualExchangeRate || 1);
        const allocatedMilestones = allocateTenorMilestones(
          letter.paymentTenor?.milestones,
          letter.depositAmount || 0,
          letter.currency === "IDR",
          curRate
        );
        return (
          <section
            style={{
              marginBottom: "12px",
              border: `1px solid ${primary}40`,
              borderRadius: "6px",
              overflow: "hidden",
              background: "#ffffff",
            }}
          >
            <div
              style={{
                background: "#f8fafc",
                borderBottom: `1.5px solid ${primary}`,
                padding: "5px 10px",
                display: "flex",
                justifyContent: "space-between",
                alignItems: "center",
                flexWrap: "wrap",
                gap: "6px",
              }}
            >
              <div style={{ display: "flex", alignItems: "center", gap: "6px" }}>
                <span
                  style={{
                    fontSize: "9.5px",
                    fontWeight: 800,
                    color: primary,
                    textTransform: "uppercase",
                    letterSpacing: "0.5px",
                  }}
                >
                  {isActualTenor ? "REALISASI KAS & SISA TAGIHAN (AKTUAL & KURS BERLAKU)" : "JADWAL TERMIN PEMBAYARAN RESMI (PAYMENT TENOR)"}
                </span>
                <span
                  style={{
                    fontSize: "8.5px",
                    padding: "1px 6px",
                    borderRadius: "4px",
                    background: primary,
                    color: "#ffffff",
                    fontWeight: 700,
                  }}
                >
                  {isActualTenor ? "Aktual & Kurs Berlaku" : `${letter.paymentTenor?.tenorCount} Termin`}
                </span>
              </div>
              <div style={{ fontSize: "9px", color: "#475569" }}>
                {letter.currency === "IDR" ? (
                  <strong style={{ fontFamily: "monospace", color: primary }}>Mata Uang Lokal (IDR)</strong>
                ) : (
                  <>
                    {isActualTenor ? "Kurs Efektif / Acuan:" : "Kurs Acuan Manual:"}{" "}
                    <strong style={{ fontFamily: "monospace", color: primary }}>
                      Rp {curRate.toLocaleString("id-ID")} / {letter.currency}
                    </strong>
                  </>
                )}
              </div>
            </div>

            <table
              style={{
                width: "100%",
                borderCollapse: "collapse",
                fontSize: "9px",
                textAlign: "left",
              }}
            >
              <thead>
                <tr style={{ background: "#f8fafc", color: "#475569", borderBottom: "1px solid #e2e8f0" }}>
                  <th style={{ padding: "4px 8px", width: "65px" }}>{isActualTenor ? "TAHAP" : "TERMIN"}</th>
                  <th style={{ padding: "4px 8px" }}>{isActualTenor ? "REALISASI / SISA TAGIHAN" : "KETERANGAN / TAHAP"}</th>
                  <th style={{ padding: "4px 8px", textAlign: "center" }}>{isActualTenor ? "TANGGAL" : "JATUH TEMPO"}</th>
                  <th style={{ padding: "4px 8px", textAlign: "center", width: "65px" }}>{isActualTenor ? "PORSI" : "BOBOT"}</th>
                  <th style={{ padding: "4px 8px", textAlign: "right" }}>NOMINAL ({letter.currency})</th>
                  <th style={{ padding: "4px 8px", textAlign: "right" }}>SETARA IDR</th>
                  <th style={{ padding: "4px 8px", textAlign: "center", width: "95px" }}>STATUS</th>
                </tr>
              </thead>
              <tbody>
                {allocatedMilestones.map((m) => {
                  const setaraIdr = m.amountBaseIdr || Math.round(m.amountOriginal * curRate);
                  const isPast = !isActualTenor && Boolean(m.dueDate) && new Date(m.dueDate) < new Date(today()) && !m.isPaid;
                  return (
                    <tr key={m.termin} style={{ borderBottom: "1px solid #f1f5f9" }}>
                      <td style={{ padding: "4px 8px", fontWeight: 700, color: primary }}>
                        {isActualTenor ? `Tahap ${m.termin}` : `Termin ${m.termin}`}
                      </td>
                      <td style={{ padding: "4px 8px", fontWeight: 600, color: "#1e293b" }}>
                        <div>{m.name}</div>
                        {isActualTenor && m.prevailingRate && m.prevailingRate !== 1 && (
                          <div style={{ fontSize: "8px", color: "#64748b", fontWeight: 500 }}>
                            Kurs Berlaku: Rp {Number(m.prevailingRate).toLocaleString("id-ID")} {m.paymentCurrency ? `(${m.paymentCurrency})` : ""}
                          </div>
                        )}
                      </td>
                      <td style={{ padding: "4px 8px", textAlign: "center", fontFamily: "monospace" }}>
                        {dmy(m.dueDate)}
                      </td>
                      <td style={{ padding: "4px 8px", textAlign: "center", fontWeight: 700 }}>
                        {m.percentage > 0 ? `${m.percentage}%` : "Fleksibel"}
                      </td>
                      <td style={{ padding: "4px 8px", textAlign: "right", fontFamily: "monospace", fontWeight: 600 }}>
                        {money(m.amountOriginal, letter.currency)}
                      </td>
                      <td style={{ padding: "4px 8px", textAlign: "right", fontFamily: "monospace", fontWeight: 700, color: "#0f172a" }}>
                        {money(setaraIdr, "IDR")}
                      </td>
                      <td style={{ padding: "4px 8px", textAlign: "center" }}>
                        <span
                          style={{
                            fontSize: "8px",
                            fontWeight: 800,
                            padding: "1px 6px",
                            borderRadius: "4px",
                            textTransform: "uppercase",
                            background: m.isPaid ? "#dcfce7" : m.isPartial ? "#dbeafe" : isPast ? "#fee2e2" : "#f1f5f9",
                            color: m.isPaid ? "#15803d" : m.isPartial ? "#1d4ed8" : isPast ? "#b91c1c" : "#475569",
                            border: m.isPaid ? "1px solid #86efac" : m.isPartial ? "1px solid #93c5fd" : isPast ? "1px solid #fca5a5" : "1px solid #cbd5e1",
                          }}
                        >
                          {m.isPaid ? "✓ Lunas" : m.isPartial ? "⚡ Sebagian" : isPast ? "⚠️ Jatuh Tempo" : isActualTenor ? "Saldo Terbuka" : "Belum Tempo"}
                        </span>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </section>
        );
      })()}

      {/* TERMS & POLICIES */}
      {d.showTerms && (
        <section style={{ marginBottom: "12px" }}>
          <div style={{ fontSize: "9px", fontWeight: 800, color: primary, textTransform: "uppercase" }}>
            SYARAT &amp; KETENTUAN OPERASIONAL:
          </div>
          <ul style={{ margin: "3px 0 0", paddingLeft: "14px", fontSize: "8.5px", color: "#475569", lineHeight: 1.4 }}>
            {letter.terms.map((t, i) => (
              <li key={i}>{t}</li>
            ))}
          </ul>
        </section>
      )}

      {/* SIGNATURE SECTION */}
      {d.showSignature && (
        <section
          style={{
            display: "grid",
            gridTemplateColumns: d.showQrStamp ? "1fr 1fr 90px" : "1fr 1fr",
            gap: "16px",
            marginTop: "16px",
            textAlign: "center",
          }}
        >
          {/* PIHAK TAMIMA */}
          <div
            style={{
              border: `1px solid ${primary}`,
              borderRadius: "6px",
              padding: "8px",
              display: "flex",
              flexDirection: "column",
              justifyContent: "space-between",
              minHeight: "95px",
              position: "relative",
              background: "#ffffff",
            }}
          >
            <div style={{ fontSize: "9px", fontWeight: 800, color: primary, textTransform: "uppercase" }}>
              Pihak Pengonfirmasi (Tamima Operations):
            </div>

            <div
              style={{
                position: "relative",
                height: "50px",
                width: "100%",
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
              }}
            >
              {d.showStamp && Boolean(letter.stampData) && (
                <img
                  src={letter.stampData}
                  alt="Stamp"
                  style={{
                    position: "absolute",
                    maxHeight: "50px",
                    maxWidth: "90px",
                    objectFit: "contain",
                    opacity: 0.82,
                    zIndex: 0,
                    pointerEvents: "none",
                  }}
                />
              )}
              {Boolean(letter.signatureData) ? (
                <img
                  src={letter.signatureData}
                  alt="Signature"
                  style={{
                    position: "relative",
                    maxHeight: "44px",
                    maxWidth: "120px",
                    objectFit: "contain",
                    zIndex: 1,
                    pointerEvents: "none",
                  }}
                />
              ) : (
                <span style={{ fontSize: "8.5px", color: "#94a3b8", fontStyle: "italic" }}>
                  [ Tanda Tangan Operasional ]
                </span>
              )}
            </div>

            <div>
              <strong style={{ display: "block", fontSize: "10.5px", color: "#0f172a" }}>
                {letter.signerName || "Head of Operations"}
              </strong>
              <span style={{ fontSize: "8.5px", color: "#64748b" }}>
                {letter.signerRole || "Operations & Handling Division"}
              </span>
            </div>
          </div>

          {/* PIHAK TRAVEL PARTNER */}
          <div
            style={{
              border: "1px solid #cbd5e1",
              borderRadius: "6px",
              padding: "8px",
              display: "flex",
              flexDirection: "column",
              justifyContent: "space-between",
              minHeight: "95px",
            }}
          >
            <div style={{ fontSize: "9px", fontWeight: 800, color: primary, textTransform: "uppercase" }}>
              Pihak Travel Partner (Menyetujui):
            </div>
            <div style={{ height: "45px" }} />
            <div>
              <strong style={{ display: "block", fontSize: "10.5px", color: "#0f172a" }}>
                {letter.clientPic || letter.clientCompany || "Pimpinan Travel"}
              </strong>
              <span style={{ fontSize: "8.5px", color: "#64748b" }}>Tanda Tangan &amp; Cap Travel</span>
            </div>
          </div>

          {/* QR VALIDATION BADGE */}
          {d.showQrStamp && (
            <div
              style={{
                border: "1px dashed #cbd5e1",
                borderRadius: "6px",
                padding: "6px",
                display: "flex",
                flexDirection: "column",
                alignItems: "center",
                justifyContent: "center",
                background: "#f8fafc",
              }}
            >
              <div
                style={{
                  width: "48px",
                  height: "48px",
                  background: "#ffffff",
                  border: "1px solid #e2e8f0",
                  borderRadius: "4px",
                  display: "grid",
                  placeItems: "center",
                  color: primary,
                }}
              >
                <QrCode size={36} />
              </div>
              <span style={{ fontSize: "7px", color: "#64748b", fontWeight: 700, marginTop: "4px", textTransform: "uppercase" }}>
                Validasi CL
              </span>
            </div>
          )}
        </section>
      )}

      {/* FOOTER */}
      <footer
        style={{
          display: "flex",
          justifyContent: "space-between",
          alignItems: "center",
          borderTop: "1px solid #e2e8f0",
          paddingTop: "6px",
          marginTop: "12px",
          fontSize: "8.5px",
          color: "#94a3b8",
        }}
      >
        <span>
          Surat konfirmasi ini mengikat secara resmi antara {letter.sellerLegalName || letter.sellerName || "Tamima"} dan Pihak Pemesan / Travel Partner.
        </span>
        <span>Halaman 1 dari 1 · Ukuran Cetak: A4 Standard (210 × 297 mm)</span>
      </footer>
    </article>
  );
}

/* ==========================================================================
   3. CASH RECEIPT PAPER (KWITANSI PEMBAYARAN KAS RESMI · A4 / A5 STANDARD)
   ========================================================================== */

export function CashReceiptPaper({
  receipt,
  documentNumber,
  design = DEFAULT_DOCUMENT_DESIGN,
}: {
  receipt: CashReceiptSnapshot;
  documentNumber: string;
  design?: DocumentDesignSettings;
}) {
  const d = design || DEFAULT_DOCUMENT_DESIGN;
  const primary = d.primaryColor || "#16325c";
  const accent = d.accentColor || "#d97706";
  const density = getDensityStyle(d.density);
  const fontFam = getFontFamilyStyle(d.fontFamily);
  const paddingMm = d.paperPaddingMm || 12;

  const borderStyles: React.CSSProperties =
    d.receiptBorderStyle === "double"
      ? { border: `3px double ${primary}` }
      : d.receiptBorderStyle === "clean"
      ? { border: "1.5px solid #cbd5e1", borderTop: `4px solid ${primary}` }
      : d.receiptBorderStyle === "modern"
      ? { border: "1px solid #e2e8f0", borderLeft: `5px solid ${primary}`, boxShadow: "0 4px 18px rgba(0,0,0,0.04)" }
      : { border: `3px double ${primary}`, outline: `1px dashed ${primary}44`, outlineOffset: "-6px" };

  return (
    <article
      data-print-target="true"
      className="print-paper-target print-paper-a4 tamima-a4-doc receipt-paper-root"
      style={{
        width: "100%",
        maxWidth: "210mm",
        minHeight: "297mm",
        margin: "0 auto",
        background: "#ffffff",
        color: "#1e293b",
        fontFamily: fontFam,
        padding: `${paddingMm}mm ${Math.round(paddingMm * 1.15)}mm`,
        boxSizing: "border-box",
        position: "relative",
        boxShadow: "0 4px 25px rgba(0,0,0,0.06)",
        fontSize: density.fontSize,
        lineHeight: density.lineHeight,
      }}
    >
      <DocumentWatermarkOverlay design={d} />

      {/* MODERN ACCENT BAR */}
      {d.headerStyle === "modern" && (
        <div
          style={{
            height: "4px",
            background: `linear-gradient(90deg, ${primary}, ${accent})`,
            marginBottom: "12px",
            borderRadius: "2px",
          }}
        />
      )}

      {/* SECURITY FRAME (CUSTOMIZABLE BORDER STYLE) */}
      <div
        style={{
          borderRadius: "8px",
          padding: density.cardPadding,
          position: "relative",
          background: "#ffffff",
          ...borderStyles,
        }}
      >
        {/* KOP RESMI KWITANSI */}
        <header
          style={{
            display: "flex",
            justifyContent: "space-between",
            alignItems: d.headerStyle === "minimal" ? "center" : "flex-start",
            borderBottom: d.headerStyle === "minimal" ? "1px solid #cbd5e1" : `2px solid ${primary}`,
            paddingBottom: "12px",
            gap: "16px",
          }}
        >
          <div style={{ display: "flex", alignItems: "center", gap: "12px" }}>
            {d.showLogo && (
              Boolean(receipt.logoData) ? (
                <img
                  src={receipt.logoData}
                  alt="Logo"
                  style={{ maxHeight: "56px", maxWidth: "140px", objectFit: "contain", flexShrink: 0 }}
                />
              ) : (
                <div
                  style={{
                    width: "44px",
                    height: "44px",
                    borderRadius: "8px",
                    background: primary,
                    color: "#ffffff",
                    display: "grid",
                    placeItems: "center",
                    fontWeight: 900,
                    fontSize: "20px",
                    flexShrink: 0,
                  }}
                >
                  T
                </div>
              )
            )}
            <div>
              <h1
                style={{
                  margin: 0,
                  fontSize: "16px",
                  fontWeight: 900,
                  color: primary,
                  letterSpacing: "-0.2px",
                  textTransform: "uppercase",
                }}
              >
                {receipt.sellerName || "TAMIMA HAJJ & UMRAH SERVICE"}
              </h1>
              {d.showLegalName && (
                <div style={{ fontSize: "9.5px", fontWeight: 700, color: "#64748b" }}>
                  {receipt.sellerLegalName || "PT TAMIMA TOUR & TRAVEL"}
                  {d.showLicenseKemenag ? " · SK Kemenag No. 129/2021" : ""}
                </div>
              )}
              <div style={{ fontSize: "9px", color: "#64748b" }}>
                {receipt.sellerAddress || "Jl. TB Simatupang No. 18, Jakarta Selatan"} · Telp:{" "}
                {receipt.sellerPhone || "0811-363838-115"}
              </div>
            </div>
          </div>

          <div style={{ textAlign: "right" }}>
            <div
              style={{
                fontSize: "18px",
                fontWeight: 900,
                color: primary,
                letterSpacing: "0.5px",
                textTransform: "uppercase",
              }}
            >
              KWITANSI RESMI
            </div>
            <div
              style={{
                fontSize: "9px",
                fontWeight: 700,
                color: accent,
                textTransform: "uppercase",
                letterSpacing: "0.5px",
              }}
            >
              OFFICIAL CASH RECEIPT
            </div>
            <div
              style={{
                fontFamily: "monospace",
                fontWeight: 800,
                fontSize: "12px",
                color: "#0f172a",
                background: "#f1f5f9",
                padding: "2px 8px",
                borderRadius: "4px",
                marginTop: "4px",
                display: "inline-block",
              }}
            >
              No: {documentNumber}
            </div>
          </div>
        </header>

        {/* RECEIPT FIELDS */}
        <section style={{ marginTop: "16px", display: "flex", flexDirection: "column", gap: "10px" }}>
          {/* TELAH TERIMA DARI */}
          <div
            style={{
              display: "grid",
              gridTemplateColumns: "180px 1fr",
              alignItems: "baseline",
              gap: "8px",
              paddingBottom: "8px",
              borderBottom: "1px dashed #cbd5e1",
            }}
          >
            <span style={{ fontSize: "10.5px", fontWeight: 700, color: "#475569" }}>
              Telah Diterima Dari :
            </span>
            <div style={{ fontSize: "12px", fontWeight: 800, color: "#0f172a" }}>
              {receipt.receivedFromCompany && receipt.receivedFromCompany !== receipt.receivedFrom
                ? `${receipt.receivedFrom} (${receipt.receivedFromCompany})`
                : receipt.receivedFrom}
            </div>
          </div>

          {/* UANG SEJUMLAH (TERBILANG) */}
          <div
            style={{
              display: "grid",
              gridTemplateColumns: "180px 1fr",
              alignItems: "center",
              gap: "8px",
              paddingBottom: "8px",
              borderBottom: "1px dashed #cbd5e1",
            }}
          >
            <span style={{ fontSize: "10.5px", fontWeight: 700, color: "#475569" }}>
              Uang Sejumlah :
            </span>
            <div
              style={{
                background: "#f8fafc",
                border: `1px solid ${primary}40`,
                borderRadius: "5px",
                padding: "8px 12px",
                fontSize: "11px",
                fontWeight: 700,
                color: primary,
                fontStyle: "italic",
                lineHeight: 1.4,
              }}
            >
              # {receipt.amountInWords || "-"} #
            </div>
          </div>

          {/* UNTUK PEMBAYARAN */}
          <div
            style={{
              display: "grid",
              gridTemplateColumns: "180px 1fr",
              alignItems: "baseline",
              gap: "8px",
              paddingBottom: "8px",
              borderBottom: "1px dashed #cbd5e1",
            }}
          >
            <span style={{ fontSize: "10.5px", fontWeight: 700, color: "#475569" }}>
              Untuk Pembayaran :
            </span>
            <div style={{ fontSize: "11px", color: "#1e293b", lineHeight: 1.4 }}>
              <strong>{receipt.forPayment}</strong>
              {(receipt.bookingReference || receipt.paymentTermin || receipt.paymentTenorMilestone) && (
                <div style={{ display: "flex", flexWrap: "wrap", gap: "6px", alignItems: "center", fontSize: "10px", color: "#64748b", marginTop: "3px" }}>
                  {receipt.bookingReference && (
                    <span>
                      Ref Booking: <span style={{ fontFamily: "monospace", color: primary, fontWeight: 700 }}>{receipt.bookingReference}</span>
                    </span>
                  )}
                  {(receipt.paymentTenorMilestone || receipt.paymentTermin) && (
                    <span style={{ background: `${primary}18`, color: primary, padding: "1px 6px", borderRadius: "4px", fontWeight: 700 }}>
                      📌 {receipt.paymentTenorMilestone || receipt.paymentTermin}
                    </span>
                  )}
                  {Boolean(receipt.manualRate || receipt.bookingManualRate) && (
                    <span style={{ background: "#f1f5f9", padding: "1px 6px", borderRadius: "4px", fontFamily: "monospace", color: "#334155" }}>
                      Kurs: Rp {(receipt.manualRate || receipt.bookingManualRate || 1).toLocaleString("id-ID")}
                    </span>
                  )}
                </div>
              )}
            </div>
          </div>
        </section>

        {/* NOMINAL BOX & AUDIT RECAP */}
        <section
          style={{
            display: "grid",
            gridTemplateColumns: "1.1fr 0.9fr",
            gap: "14px",
            alignItems: "center",
            margin: "18px 0 14px",
          }}
        >
          {/* BIG NOMINAL AMOUNT BOX */}
          <div
            style={{
              border: `2px solid ${primary}`,
              borderRadius: "8px",
              background: `linear-gradient(135deg, ${primary} 0%, ${primary}dd 100%)`,
              color: "#ffffff",
              padding: "14px 18px",
              display: "flex",
              flexDirection: "column",
              justifyContent: "center",
              boxShadow: "0 4px 12px rgba(0, 0, 0, 0.12)",
            }}
          >
            <span
              style={{
                fontSize: "9px",
                fontWeight: 800,
                color: "#93c5fd",
                letterSpacing: "1px",
                textTransform: "uppercase",
              }}
            >
              JUMLAH PEMBAYARAN DITERIMA:
            </span>
            <strong
              style={{
                fontSize: "22px",
                fontFamily: "monospace",
                fontWeight: 900,
                letterSpacing: "0.5px",
                marginTop: "4px",
              }}
            >
              {money(receipt.amount, receipt.currency)}
            </strong>
            <span style={{ fontSize: "9px", color: "#e2e8f0", marginTop: "4px" }}>
              Metode: <strong>{receipt.paymentMethod || "Bank Transfer"}</strong>
              {receipt.bankName ? ` via ${receipt.bankName}` : ""}
            </span>
          </div>

          {/* AUDIT SUMMARY BOX */}
          <div
            style={{
              border: "1px solid #cbd5e1",
              borderRadius: "8px",
              background: "#f8fafc",
              padding: "10px 12px",
              fontSize: "10px",
            }}
          >
            <div style={{ display: "flex", justifyContent: "space-between", marginBottom: "4px" }}>
              <span style={{ color: "#64748b" }}>Tanggal Transaksi:</span>
              <strong style={{ color: "#0f172a" }}>{dmy(receipt.receiptDate)}</strong>
            </div>
            {Boolean(receipt.totalBill) && (
              <div style={{ display: "flex", justifyContent: "space-between", marginBottom: "4px" }}>
                <span style={{ color: "#64748b" }}>Total Nilai Tagihan:</span>
                <span style={{ fontFamily: "monospace", color: "#334155" }}>
                  {money(receipt.totalBill, receipt.currency)}
                </span>
              </div>
            )}
            {Boolean(receipt.paymentTenorMilestone || receipt.paymentTermin) && (
              <div style={{ display: "flex", justifyContent: "space-between", marginBottom: "4px" }}>
                <span style={{ color: "#64748b" }}>Alokasi Termin:</span>
                <span style={{ fontWeight: 700, color: primary }}>
                  {receipt.paymentTenorMilestone || receipt.paymentTermin}
                </span>
              </div>
            )}
            {Boolean(receipt.manualRate || receipt.bookingManualRate) && (
              <div style={{ display: "flex", justifyContent: "space-between", marginBottom: "4px" }}>
                <span style={{ color: "#64748b" }}>Kurs Acuan / Transaksi:</span>
                <span style={{ fontFamily: "monospace", color: primary, fontWeight: 700 }}>
                  Rp {(receipt.manualRate || receipt.bookingManualRate || 1).toLocaleString("id-ID")}
                </span>
              </div>
            )}
            <div style={{ display: "flex", justifyContent: "space-between", marginBottom: "4px" }}>
              <span style={{ color: "#64748b" }}>Pembayaran Ini:</span>
              <span style={{ fontFamily: "monospace", fontWeight: 700, color: "#059669" }}>
                {money(receipt.amount, receipt.currency)}
              </span>
            </div>
            {receipt.paidAmount > 0 && Math.abs(receipt.paidAmount - receipt.amount) > 0.01 && (
              <div style={{ display: "flex", justifyContent: "space-between", marginBottom: "4px" }}>
                <span style={{ color: "#64748b" }}>Total Sudah Dibayar:</span>
                <span style={{ fontFamily: "monospace", fontWeight: 700, color: primary }}>
                  {money(receipt.paidAmount, receipt.currency)}
                </span>
              </div>
            )}
            <div style={{ display: "flex", justifyContent: "space-between", paddingTop: "4px", borderTop: "1px solid #e2e8f0" }}>
              <span style={{ color: "#64748b" }}>Sisa Kewajiban:</span>
              <strong
                style={{
                  fontFamily: "monospace",
                  color: receipt.balanceDue > 0 ? "#b91c1c" : "#059669",
                }}
              >
                {receipt.balanceDue > 0 ? money(receipt.balanceDue, receipt.currency) : "LUNAS ✓"}
              </strong>
            </div>
          </div>
        </section>

        {/* SIGNATURE & LEGAL VALIDATION */}
        <section
          style={{
            display: "grid",
            gridTemplateColumns: "1.2fr 1fr",
            gap: "24px",
            marginTop: "16px",
            alignItems: "flex-end",
          }}
        >
          {/* DISCLAIMER & QR VERIFICATION */}
          <div style={{ fontSize: "9px", color: "#64748b", lineHeight: 1.45 }}>
            <div style={{ display: "flex", alignItems: "center", gap: "6px", marginBottom: "4px" }}>
              <ShieldCheck size={14} className="text-[#059669]" />
              <strong style={{ color: primary, textTransform: "uppercase" }}>
                Verifikasi Transaksi Resmi
              </strong>
            </div>
            <p style={{ margin: 0 }}>
              Kwitansi ini adalah bukti pembayaran yang sah dari {receipt.sellerLegalName || receipt.sellerName || "PT Tamima Tour & Travel"}.
              Pembayaran transfer bank dinyatakan sah setelah dana efektif masuk ke rekening
              perusahaan.
            </p>
            {d.showBankDetails && Boolean(receipt.bankAccountNumber) && (
              <div style={{ marginTop: "3px", fontSize: "8.5px", color: "#475569" }}>
                Rek: <strong>{receipt.bankName}</strong> {receipt.bankAccountNumber} A.N {receipt.bankAccountName || receipt.sellerName}
              </div>
            )}
            <div style={{ marginTop: "4px", fontFamily: "monospace", fontSize: "8.5px", color: "#94a3b8" }}>
              Security ID: #{documentNumber} · Ref: {receipt.bookingReference || "Direct"}
            </div>
          </div>

          {/* AUTHORIZED CASHIER / FINANCE SIGNATURE */}
          {d.showSignature && (
            <div style={{ textAlign: "center" }}>
              <div style={{ fontSize: "9.5px", color: "#64748b", marginBottom: "2px" }}>
                {receipt.sellerCity || "Jakarta"}, {dmy(receipt.receiptDate)}
              </div>
              <div style={{ fontSize: "10px", fontWeight: 800, color: primary, textTransform: "uppercase" }}>
                Kasir / Bagian Keuangan
              </div>

              <div
                style={{
                  position: "relative",
                  height: "60px",
                  width: "100%",
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "center",
                  margin: "2px 0",
                }}
              >
                {d.showStamp && Boolean(receipt.stampData) && (
                  <img
                    src={receipt.stampData}
                    alt="Official Stamp"
                    style={{
                      position: "absolute",
                      maxHeight: "60px",
                      maxWidth: "95px",
                      objectFit: "contain",
                      opacity: 0.85,
                      zIndex: 0,
                      pointerEvents: "none",
                    }}
                  />
                )}
                {Boolean(receipt.signatureData) ? (
                  <img
                    src={receipt.signatureData}
                    alt="E-Sign"
                    style={{
                      position: "relative",
                      maxHeight: "52px",
                      maxWidth: "130px",
                      objectFit: "contain",
                      zIndex: 1,
                      pointerEvents: "none",
                    }}
                  />
                ) : (
                  <span style={{ fontSize: "9px", color: "#94a3b8", fontStyle: "italic" }}>
                    [ Tanda Tangan Kasir ]
                  </span>
                )}
              </div>

              <div style={{ borderTop: `1px solid ${primary}`, paddingTop: "3px", width: "160px", margin: "0 auto" }}>
                <strong style={{ display: "block", fontSize: "10.5px", color: "#0f172a" }}>
                  {receipt.signerName || "Finance & Cashier"}
                </strong>
                <span style={{ fontSize: "8px", color: "#059669", fontWeight: 700 }}>
                  ✓ OFFICIAL RECEIPT ISSUED
                </span>
              </div>
            </div>
          )}
        </section>
      </div>

      {/* FOOTER */}
      <footer
        style={{
          display: "flex",
          justifyContent: "space-between",
          alignItems: "center",
          marginTop: "10px",
          fontSize: "8.5px",
          color: "#94a3b8",
        }}
      >
        <span>{receipt.sellerLegalName || receipt.sellerName || "PT Tamima Tour & Travel"} · Sistem Kwitansi &amp; Pembayaran Digital</span>
        <span>Ukuran Standar Cetak: A4 (210 × 297 mm)</span>
      </footer>
    </article>
  );
}

/* ==========================================================================
   4. DOCUMENT VIEWER & PRINT MODAL (UNIFIED TEMPLATE HUB)
   ========================================================================== */

export type DocumentTemplateType = "INVOICE" | "CL" | "RECEIPT";

export function DocumentTemplateViewerModal({
  defaultType = "INVOICE",
  invoiceData,
  clData,
  receiptData,
  documentNumber,
  initialDesign,
  onSaveDesign,
  onSaveDocument,
  onClose,
  onToast,
}: {
  defaultType?: DocumentTemplateType;
  invoiceData?: InvoiceSnapshot;
  clData?: ConfirmationLetterSnapshot;
  receiptData?: CashReceiptSnapshot;
  documentNumber?: string;
  initialDesign?: DocumentDesignSettings;
  onSaveDesign?: (design: DocumentDesignSettings) => Promise<void> | void;
  onSaveDocument?: (
    type: DocumentTemplateType,
    payload: InvoiceSnapshot | ConfirmationLetterSnapshot | CashReceiptSnapshot
  ) => Promise<{ documentNumber?: string } | void>;
  onClose: () => void;
  onToast?: (message: string) => void;
}) {
  const [activeType, setActiveType] = useState<DocumentTemplateType>(defaultType);
  const [scale, setScale] = useState<"fit" | "actual">("fit");
  const [isExpanded, setIsExpanded] = useState(false);
  const [isSettingsOpen, setIsSettingsOpen] = useState(true);
  const [settingsTab, setSettingsTab] = useState<"print" | "theme" | "typography" | "header" | "legal" | "watermark" | "specific">("print");
  const [savingDesign, setSavingDesign] = useState(false);
  const [saveSuccess, setSaveSuccess] = useState(false);
  const [savingDocType, setSavingDocType] = useState<DocumentTemplateType | null>(null);
  const [savedDocNumbers, setSavedDocNumbers] = useState<Partial<Record<DocumentTemplateType, string>>>({});

  const [design, setDesign] = useState<DocumentDesignSettings>(() =>
    initialDesign ? normalizeDocumentDesign(initialDesign) : DEFAULT_DOCUMENT_DESIGN
  );

  const effectiveInvoice = useMemo(() => {
    if (invoiceData) return invoiceData;
    if (clData) {
      return normalizeInvoice({
        customerName: clData.clientName,
        customerCompany: clData.clientCompany,
        customerCity: clData.clientCity,
        billToName: clData.clientName,
        bookingReference: clData.bookingReference,
        service: clData.serviceType || "",
        invoiceDate: clData.letterDate,
        dueDate: clData.paymentDeadline || clData.letterDate,
        currency: clData.currency || "SAR",
        fxPair: clData.currency || "SAR",
        fxRate: clData.manualExchangeRate || (clData.currency === "IDR" ? 1 : 0),
        total: clData.currency === "IDR" ? clData.totalAmount : Math.round(clData.totalAmount * (clData.manualExchangeRate || 1)),
        amountIdr: clData.currency === "IDR" ? clData.totalAmount : Math.round(clData.totalAmount * (clData.manualExchangeRate || 1)),
        deposit: clData.currency === "IDR" ? clData.depositAmount : Math.round(clData.depositAmount * (clData.manualExchangeRate || 1)),
        remaining: clData.currency === "IDR" ? clData.balanceDue : Math.round(clData.balanceDue * (clData.manualExchangeRate || 1)),
        sellerName: clData.sellerName,
        sellerLegalName: clData.sellerLegalName,
        sellerAddress: clData.sellerAddress,
        sellerPhone: clData.sellerPhone,
        sellerEmail: clData.sellerEmail,
        sellerWebsite: clData.sellerWebsite,
        sellerCity: clData.sellerCity,
        paymentTenor: clData.paymentTenor,
        manualExchangeRate: clData.manualExchangeRate,
        logoData: clData.logoData,
        stampData: clData.stampData,
        signatureData: clData.signatureData,
        signerName: clData.signerName,
        signerRole: clData.signerRole,
        signedAt: clData.signedAt,
      });
    }
    if (receiptData) {
      const rate = receiptData.bookingManualRate || receiptData.manualRate || 1;
      const isIdr = (receiptData.currency || "IDR").toUpperCase() === "IDR";
      return normalizeInvoice({
        customerName: receiptData.receivedFrom,
        customerCompany: receiptData.receivedFromCompany,
        bookingReference: receiptData.bookingReference,
        currency: receiptData.currency || "IDR",
        fxPair: receiptData.currency || "IDR",
        fxRate: isIdr ? 1 : rate,
        sellerName: receiptData.sellerName,
        sellerLegalName: receiptData.sellerLegalName,
        sellerAddress: receiptData.sellerAddress,
        sellerPhone: receiptData.sellerPhone,
        sellerCity: receiptData.sellerCity,
        bankName: receiptData.bankName,
        bankAccountName: receiptData.bankAccountName,
        bankAccountNumber: receiptData.bankAccountNumber,
        total: isIdr ? (receiptData.totalBill || receiptData.amount) : Math.round((receiptData.totalBill || receiptData.amount) * rate),
        amountIdr: isIdr ? (receiptData.totalBill || receiptData.amount) : Math.round((receiptData.totalBill || receiptData.amount) * rate),
        deposit: isIdr ? (receiptData.paidAmount || receiptData.amount) : Math.round((receiptData.paidAmount || receiptData.amount) * rate),
        remaining: isIdr ? receiptData.balanceDue : Math.round(receiptData.balanceDue * rate),
        logoData: receiptData.logoData,
        stampData: receiptData.stampData,
        signatureData: receiptData.signatureData,
        signerName: receiptData.signerName,
        signerRole: receiptData.signerRole,
        signedAt: receiptData.signedAt,
      });
    }
    return normalizeInvoice({});
  }, [invoiceData, receiptData, clData]);

  const effectiveCl = useMemo(() => {
    if (clData) return clData;
    if (invoiceData) {
      const isIdr = (invoiceData.fxPair || invoiceData.currency || "IDR") === "IDR";
      const rate = isIdr ? 1 : (invoiceData.fxRate || invoiceData.manualExchangeRate || 1);
      const depositInCur = isIdr ? invoiceData.deposit : Math.round(((invoiceData.deposit || 0) / (rate || 1)) * 100) / 100;
      const totalInCur = invoiceData.amountForeign || invoiceData.subtotal || invoiceData.total || invoiceData.amountIdr;
      const balInCur = Math.max(0, Math.round((totalInCur - depositInCur) * 100) / 100);
      return normalizeConfirmationLetter({
        bookingReference: invoiceData.bookingReference,
        serviceType: invoiceData.service,
        groupName: invoiceData.productDetail || invoiceData.bookingReference || "Konfirmasi Layanan",
        letterDate: invoiceData.invoiceDate,
        departureDate: invoiceData.invoiceDate,
        paymentDeadline: invoiceData.dueDate,
        clientName: invoiceData.customerName || invoiceData.billToName,
        clientCompany: invoiceData.customerCompany,
        clientCity: invoiceData.customerCity,
        sellerName: invoiceData.sellerName,
        sellerLegalName: invoiceData.sellerLegalName,
        sellerAddress: invoiceData.sellerAddress,
        sellerCity: invoiceData.sellerCity,
        sellerPhone: invoiceData.sellerPhone,
        sellerEmail: invoiceData.sellerEmail,
        sellerWebsite: invoiceData.sellerWebsite,
        currency: invoiceData.fxPair || invoiceData.currency || "IDR",
        totalAmount: totalInCur,
        depositAmount: depositInCur,
        balanceDue: balInCur,
        paymentTenor: invoiceData.paymentTenor,
        manualExchangeRate: invoiceData.manualExchangeRate,
        logoData: invoiceData.logoData,
        stampData: invoiceData.stampData,
        signatureData: invoiceData.signatureData,
        signerName: invoiceData.signerName || invoiceData.approvedBy,
        signerRole: invoiceData.signerRole,
        signedAt: invoiceData.signedAt,
      });
    }
    if (receiptData) {
      return normalizeConfirmationLetter({
        bookingReference: receiptData.bookingReference,
        clientName: receiptData.receivedFrom,
        clientCompany: receiptData.receivedFromCompany,
        clientCity: receiptData.sellerCity,
        sellerName: receiptData.sellerName,
        sellerLegalName: receiptData.sellerLegalName,
        sellerAddress: receiptData.sellerAddress,
        sellerPhone: receiptData.sellerPhone,
        sellerCity: receiptData.sellerCity,
        currency: receiptData.currency || "IDR",
        totalAmount: receiptData.totalBill,
        depositAmount: receiptData.paidAmount,
        balanceDue: receiptData.balanceDue,
        manualExchangeRate: receiptData.manualRate || receiptData.bookingManualRate,
        logoData: receiptData.logoData,
        stampData: receiptData.stampData,
        signatureData: receiptData.signatureData,
        signerName: receiptData.signerName,
        signerRole: receiptData.signerRole,
        signedAt: receiptData.signedAt,
      });
    }
    return normalizeConfirmationLetter({});
  }, [clData, invoiceData, receiptData]);

  const effectiveReceipt = useMemo(() => {
    if (receiptData) return receiptData;
    if (invoiceData) {
      const invCur = invoiceData.fxPair || invoiceData.currency || "IDR";
      const rate = invCur === "IDR" ? 1 : (invoiceData.fxRate || invoiceData.manualExchangeRate || 1);
      const totalInCur = invoiceData.amountForeign || invoiceData.subtotal || invoiceData.total || invoiceData.amountIdr;
      const paidInCur = invCur === "IDR" ? invoiceData.deposit : Math.round(((invoiceData.deposit || 0) / (rate || 1)) * 100) / 100;
      const balInCur = Math.max(0, Math.round((totalInCur - paidInCur) * 100) / 100);
      return normalizeCashReceipt({
        receiptNumber: `KWT-${invoiceData.bookingReference || "DRAFT"}`,
        receiptDate: invoiceData.invoiceDate,
        receivedFrom: invoiceData.customerName || invoiceData.billToName,
        receivedFromCompany: invoiceData.customerCompany,
        bookingReference: invoiceData.bookingReference,
        invoiceNumber: `INV-${invoiceData.bookingReference || "DRAFT"}`,
        amount: paidInCur > 0 ? paidInCur : totalInCur,
        totalBill: totalInCur,
        paidAmount: paidInCur > 0 ? paidInCur : totalInCur,
        balanceDue: paidInCur > 0 ? balInCur : 0,
        currency: invCur,
        forPayment: `Pembayaran tagihan ${invoiceData.service || "Layanan"} · Booking ${invoiceData.bookingReference}`,
        paymentTenorMilestone: invoiceData.paymentTenor?.milestones?.[0]?.name,
        manualRate: invoiceData.manualExchangeRate,
        bookingManualRate: invoiceData.manualExchangeRate,
        bankName: invoiceData.bankName,
        bankAccountName: invoiceData.bankAccountName,
        bankAccountNumber: invoiceData.bankAccountNumber,
        sellerName: invoiceData.sellerName,
        sellerLegalName: invoiceData.sellerLegalName,
        sellerAddress: invoiceData.sellerAddress,
        sellerPhone: invoiceData.sellerPhone,
        sellerCity: invoiceData.sellerCity,
        logoData: invoiceData.logoData,
        stampData: invoiceData.stampData,
        signatureData: invoiceData.signatureData,
        signerName: invoiceData.signerName || invoiceData.approvedBy,
        signerRole: invoiceData.signerRole,
        signedAt: invoiceData.signedAt,
      });
    }
    if (clData) {
      return normalizeCashReceipt({
        receiptNumber: `KWT-${clData.bookingReference || "DRAFT"}`,
        receiptDate: clData.letterDate,
        receivedFrom: clData.clientName,
        receivedFromCompany: clData.clientCompany,
        bookingReference: clData.bookingReference,
        amount: clData.depositAmount > 0 ? clData.depositAmount : clData.totalAmount,
        totalBill: clData.totalAmount,
        paidAmount: clData.depositAmount > 0 ? clData.depositAmount : clData.totalAmount,
        balanceDue: clData.balanceDue,
        currency: clData.currency || "IDR",
        forPayment: `Pembayaran DP / Reservasi ${clData.groupName} · Booking ${clData.bookingReference}`,
        paymentTenorMilestone: clData.paymentTenor?.milestones?.[0]?.name,
        manualRate: clData.manualExchangeRate,
        bookingManualRate: clData.manualExchangeRate,
        sellerName: clData.sellerName,
        sellerLegalName: clData.sellerLegalName,
        sellerAddress: clData.sellerAddress,
        sellerPhone: clData.sellerPhone,
        sellerCity: clData.sellerCity,
        logoData: clData.logoData,
        stampData: clData.stampData,
        signatureData: clData.signatureData,
        signerName: clData.signerName,
        signerRole: clData.signerRole,
        signedAt: clData.signedAt,
      });
    }
    return normalizeCashReceipt({});
  }, [receiptData, invoiceData, clData]);

  const docNum =
    savedDocNumbers[activeType] ||
    (activeType === defaultType && documentNumber
      ? documentNumber
      : activeType === "INVOICE"
        ? `INV-${effectiveInvoice.bookingReference || "DRAFT"}`
        : activeType === "CL"
          ? effectiveCl.documentNumber || `CL-${effectiveCl.bookingReference || "DRAFT"}`
          : effectiveReceipt.receiptNumber || `KWT-${effectiveReceipt.bookingReference || "DRAFT"}`);

  const handleSaveCurrentDocument = async () => {
    if (!onSaveDocument) return;
    setSavingDocType(activeType);
    try {
      const payload =
        activeType === "INVOICE"
          ? effectiveInvoice
          : activeType === "CL"
            ? effectiveCl
            : effectiveReceipt;
      const result = await onSaveDocument(activeType, payload);
      if (result && result.documentNumber) {
        setSavedDocNumbers((prev) => ({ ...prev, [activeType]: result.documentNumber }));
      }
    } finally {
      setSavingDocType(null);
    }
  };

  const [paperSize, setPaperSize] = useState<PaperSize>(DEFAULT_PRINT_SETTINGS.paperSize);
  const [orientationMode, setOrientationMode] = useState<PrintOrientationMode>("auto");
  const [marginPreset, setMarginPreset] = useState<MarginPreset>(DEFAULT_PRINT_SETTINGS.marginPreset);
  const [scaleMode, setScaleMode] = useState<"auto" | "manual">("auto");
  const [manualScalePct, setManualScalePct] = useState<number>(DEFAULT_PRINT_SETTINGS.manualScalePct);
  const [customTitle, setCustomTitle] = useState<string>(() => `TAMIMA-${defaultType}-${docNum}`);
  const [isPrinting, setIsPrinting] = useState(false);
  const [detectedLayout, setDetectedLayout] = useState<{
    orientation: "portrait" | "landscape";
    fitScale: number;
    contentWidth: number;
  }>({
    orientation: "portrait",
    fitScale: 1,
    contentWidth: 750,
  });

  useEffect(() => {
    setCustomTitle(`TAMIMA-${activeType}-${docNum}`);
  }, [activeType, docNum]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [onClose]);

  const updateDesign = <K extends keyof DocumentDesignSettings>(key: K, value: DocumentDesignSettings[K]) => {
    setDesign((prev) => ({ ...prev, [key]: value }));
  };

  const handleResetDesign = () => {
    setDesign(DEFAULT_DOCUMENT_DESIGN);
    setPaperSize(DEFAULT_PRINT_SETTINGS.paperSize);
    setOrientationMode("auto");
    setMarginPreset(DEFAULT_PRINT_SETTINGS.marginPreset);
    setScaleMode("auto");
    setManualScalePct(DEFAULT_PRINT_SETTINGS.manualScalePct);
    setCustomTitle(`TAMIMA-${activeType}-${docNum}`);
    if (onToast) onToast("Pengaturan dokumen & cetak dikembalikan ke standar default.");
  };

  const handleSaveDesign = async () => {
    setSavingDesign(true);
    try {
      if (onSaveDesign) {
        await onSaveDesign(design);
      } else {
        const res = await fetch("/api/settings", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ documentDesign: design }),
        });
        if (!res.ok) throw new Error("Gagal menyimpan desain template");
      }
      setSaveSuccess(true);
      setTimeout(() => setSaveSuccess(false), 2500);
      if (onToast) onToast("Pengaturan layout & desain berhasil disimpan sebagai template default!");
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : "Gagal menyimpan pengaturan desain";
      if (onToast) onToast(msg);
    } finally {
      setSavingDesign(false);
    }
  };

  const paperTargetRef = useRef<HTMLDivElement>(null);
  const canvasViewportRef = useRef<HTMLDivElement>(null);
  const [canvasWidth, setCanvasWidth] = useState<number>(820);

  useEffect(() => {
    const el = canvasViewportRef.current;
    if (!el) return;
    const updateWidth = () => setCanvasWidth(el.clientWidth || 820);
    updateWidth();
    if (typeof ResizeObserver !== "undefined") {
      const ro = new ResizeObserver(updateWidth);
      ro.observe(el);
      return () => ro.disconnect();
    }
    window.addEventListener("resize", updateWidth);
    return () => window.removeEventListener("resize", updateWidth);
  }, [isExpanded, isSettingsOpen]);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      const target = paperTargetRef.current?.querySelector(".print-paper-target") as HTMLElement | null;
      if (target) {
        const res = detectReportPrintLayout(target, orientationMode, paperSize, marginPreset);
        setDetectedLayout({
          orientation: res.orientation,
          fitScale: res.fitScale,
          contentWidth: res.measuredWidth,
        });
      }
    }, 60);
    return () => window.clearTimeout(timer);
  }, [activeType, design, orientationMode, paperSize, marginPreset]);

  const effectiveOrientation = orientationMode === "auto" ? detectedLayout.orientation : orientationMode;
  const paperDims = getPaperDimensionsMm(paperSize, effectiveOrientation);
  const marginMetrics = getMarginMetrics(marginPreset);
  const effectiveFitScale =
    scaleMode === "manual"
      ? Math.max(0.55, Math.min(1, manualScalePct / 100))
      : detectedLayout.fitScale;
  const nominalPaperPx = Math.round(paperDims.widthMm * 3.7795);
  const availableCanvasPx = Math.max(300, canvasWidth - 48);
  const viewportFitZoom = Math.min(0.96, availableCanvasPx / nominalPaperPx);
  const activeViewportZoom = scale === "fit" ? viewportFitZoom : 1;

  const handlePrint = () => {
    setIsPrinting(true);
    executeReportPrint({
      targetSelector: ".print-paper-target",
      orientationMode,
      paperSize,
      marginPreset,
      scaleMode,
      manualScalePct,
      documentTitle: customTitle.trim() || `TAMIMA-${activeType}-${docNum}`,
      isPrintDocumentModal: true,
    });
    window.setTimeout(() => setIsPrinting(false), 1250);
  };

  const modalContent = (
    <div
      className="print-doc-portal-root print-doc-overlay fixed inset-0 z-50 flex items-center justify-center bg-[#0B1F3A]/65 p-2 sm:p-5 backdrop-blur-xs print:static print:inset-auto print:z-auto print:bg-white print:p-0 print:block"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Pratinjau & Pengaturan Cetak Dokumen"
        className={`print-doc-modal flex flex-col overflow-hidden border border-slate-200 bg-white shadow-2xl transition-all duration-200 ${
          isExpanded
            ? "h-full w-full rounded-none"
            : "h-[min(92vh,880px)] w-[min(1280px,96vw)] rounded-2xl"
        }`}
      >
        {/* SCREEN CONTROLS TOOLBAR */}
        <div className="hhr-no-print flex flex-wrap items-center justify-between gap-2.5 border-b border-slate-200 bg-white px-4 py-3 sm:px-5">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={onClose}
              className="grid h-8 w-8 shrink-0 place-items-center rounded-lg border border-slate-300 text-slate-500 hover:bg-slate-100 hover:text-[#0B1F3A]"
              title="Tutup pratinjau dokumen (Esc)"
            >
              <X size={17} />
            </button>
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-1.5">
                <span className="text-[10px] font-extrabold uppercase tracking-wider text-slate-400">
                  Preview &amp; Print Studio
                </span>
                <span className="rounded border border-[#FED7AA] bg-[#FFF7ED] px-1.5 py-0.5 text-[9px] font-extrabold text-[#EA580C]">
                  {paperSize} {effectiveOrientation === "landscape" ? "Landscape" : "Portrait"} ({paperDims.widthMm} × {paperDims.heightMm} mm)
                </span>
                <span className="rounded border border-slate-200 bg-slate-50 px-1.5 py-0.5 text-[9px] font-bold text-[#0B1F3A]">
                  Margin {marginMetrics.label} · Skala {Math.round(effectiveFitScale * 100)}%
                </span>
              </div>
              <h2 className="truncate text-sm font-black text-[#0B1F3A]">
                {activeType === "INVOICE"
                  ? "Faktur Tagihan Komersial (Commercial Invoice)"
                  : activeType === "CL"
                  ? "Surat Konfirmasi Fasilitas (Confirmation Letter)"
                  : "Kwitansi Pembayaran Kas (Official Cash Receipt)"}
              </h2>
            </div>
          </div>

          {/* TEMPLATE TYPE SWITCHER */}
          <div className="segmented" role="group" aria-label="Pilih Template Dokumen">
            <button
              type="button"
              className={activeType === "INVOICE" ? "selected" : ""}
              onClick={() => setActiveType("INVOICE")}
            >
              <FileText size={13} className="mr-1 inline text-blue-600" />
              1. Invoice
            </button>
            <button
              type="button"
              className={activeType === "CL" ? "selected" : ""}
              onClick={() => setActiveType("CL")}
            >
              <FileSpreadsheet size={13} className="mr-1 inline text-emerald-600" />
              2. Confirmation Letter (CL)
            </button>
            <button
              type="button"
              className={activeType === "RECEIPT" ? "selected" : ""}
              onClick={() => setActiveType("RECEIPT")}
            >
              <Receipt size={13} className="mr-1 inline text-amber-600" />
              3. Kwitansi Kas
            </button>
          </div>

          {/* ACTIONS & SETTINGS TOGGLE */}
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => setIsSettingsOpen((o) => !o)}
              className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs font-bold transition shadow-xs ${
                isSettingsOpen
                  ? "border-[#F97316] bg-[#FFF7ED] text-[#0B1F3A] ring-1 ring-[#FED7AA]"
                  : "border-slate-300 bg-white text-[#0B1F3A] hover:bg-slate-50"
              }`}
              title="Buka atau tutup panel pengaturan cetak & desain"
            >
              <Settings2 size={14} className={isSettingsOpen ? "text-[#F97316]" : "text-slate-500"} />
              <span>{isSettingsOpen ? "Tutup Pengaturan" : "Pengaturan"}</span>
            </button>

            <button
              type="button"
              onClick={() => setScale((s) => (s === "fit" ? "actual" : "fit"))}
              className="inline-flex items-center gap-1 rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-bold text-[#0B1F3A] shadow-xs hover:bg-slate-50"
              title={scale === "fit" ? "Skala 100% Real Size" : "Skala Fit View"}
            >
              <span>{scale === "fit" ? "Fit View" : "100%"}</span>
            </button>

            <button
              type="button"
              onClick={() => setIsExpanded((v) => !v)}
              className="inline-flex items-center gap-1 rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-bold text-[#0B1F3A] shadow-xs hover:bg-slate-50"
              title={isExpanded ? "Kembalikan ukuran jendela mengambang" : "Perbesar jendela penuh"}
            >
              {isExpanded ? <Minimize2 size={13} /> : <Maximize2 size={13} />}
            </button>

            {onSaveDocument && !savedDocNumbers[activeType] && !(activeType === defaultType && documentNumber && !documentNumber.includes("DRAFT") && !documentNumber.startsWith("KWT-PIN") && !documentNumber.startsWith("CL-BK-") && !documentNumber.startsWith("INV-BK-")) && (
              <button
                type="button"
                onClick={() => void handleSaveCurrentDocument()}
                disabled={savingDocType === activeType}
                className="inline-flex items-center gap-1.5 rounded-lg border border-emerald-600 bg-emerald-50 px-2.5 py-1.5 text-xs font-bold text-emerald-800 shadow-xs transition hover:bg-emerald-100 disabled:opacity-50"
                title="Simpan dokumen resmi ini ke Register Dokumen Booking"
              >
                <Save size={13} />
                <span>{savingDocType === activeType ? "Menyimpan..." : "Simpan ke Register"}</span>
              </button>
            )}

            <button
              type="button"
              onClick={handlePrint}
              disabled={isPrinting}
              className="inline-flex items-center gap-1.5 rounded-lg bg-[#F97316] px-3.5 py-1.5 text-xs font-bold text-white shadow-sm transition hover:bg-[#EA580C] active:scale-95"
              title="Cetak atau simpan dokumen sebagai PDF"
            >
              <Printer size={14} /> {isPrinting ? "Menyiapkan..." : "Print / Export PDF"}
            </button>
          </div>
        </div>

        {/* MAIN WORKSPACE BODY (CANVAS + DOCKED SETTINGS DRAWER) */}
        <div className="print-doc-split-body flex flex-col lg:flex-row flex-1 min-h-0 overflow-hidden relative">
          {/* DOCUMENT CANVAS / PAPER CONTAINER */}
          <div
            ref={canvasViewportRef}
            className="print-doc-body flex-1 min-h-[220px] overflow-auto p-3 sm:p-7 bg-slate-200/80 print:p-0 print:bg-white flex flex-col items-center"
          >
            <div className="hhr-no-print mb-3 flex w-full max-w-[980px] flex-wrap items-center justify-between gap-2 text-[11px] text-slate-600">
              <span className="font-semibold text-[#0B1F3A]">
                Pratinjau Live: {paperSize} {effectiveOrientation === "landscape" ? "Landscape" : "Portrait"}
              </span>
              <span className="font-mono text-[10.5px] text-slate-500">
                {paperDims.widthMm} × {paperDims.heightMm} mm · Margin {marginMetrics.label} · Print Scale {Math.round(effectiveFitScale * 100)}%
              </span>
            </div>

            <div
              ref={paperTargetRef}
              className="print-doc-scale print-paper-override-width bg-white border border-slate-300 shadow-xl rounded-sm print:border-0 print:shadow-none print:rounded-none"
              style={{
                transition: "width 0.18s ease, min-height 0.18s ease, padding 0.18s ease, zoom 0.15s ease",
                width: `${paperDims.widthMm}mm`,
                minHeight: `${paperDims.heightMm}mm`,
                padding: marginMetrics.css,
                boxSizing: "border-box",
                maxWidth: "none",
                zoom: activeViewportZoom,
              }}
            >
              <div
                className="print-content-scale-host border border-dashed border-slate-200/90 print:border-0"
                style={{
                  width: "100%",
                  zoom: effectiveFitScale,
                  transition: "zoom 0.15s ease",
                }}
              >
                {activeType === "INVOICE" && (
                  <InvoicePaper invoice={effectiveInvoice} documentNumber={docNum} design={design} />
                )}

                {activeType === "CL" && (
                  <ConfirmationLetterPaper letter={effectiveCl} documentNumber={docNum} design={design} />
                )}

                {activeType === "RECEIPT" && (
                  <CashReceiptPaper receipt={effectiveReceipt} documentNumber={docNum} design={design} />
                )}
              </div>
            </div>
          </div>

          {/* INTERACTIVE LAYOUT & DESIGN SETTINGS DRAWER */}
          {isSettingsOpen && (
            <aside className="hhr-no-print w-full max-h-[46vh] lg:max-h-none lg:w-96 flex flex-col border-t lg:border-t-0 lg:border-l border-slate-200 bg-white shadow-xl z-20 flex-shrink-0 overflow-hidden">
              {/* Drawer Header */}
              <div className="flex items-center justify-between border-b border-slate-200 bg-slate-50 px-4 py-3">
                <div className="flex items-center gap-2">
                  <SlidersHorizontal size={15} className="text-[#F97316]" />
                  <div>
                    <h3 className="text-xs font-black uppercase tracking-wider text-[#0B1F3A]">
                      Pengaturan Cetak &amp; Layout
                    </h3>
                    <p className="text-[10px] text-slate-500">
                      Preview live real-time sebelum Print / Export PDF
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setIsSettingsOpen(false)}
                  className="grid h-7 w-7 place-items-center rounded-md border border-slate-300 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
                  title="Tutup panel pengaturan"
                >
                  <X size={15} />
                </button>
              </div>

              {/* Navigation Tabs */}
              <div className="flex border-b border-slate-200 bg-slate-100/70 p-1 text-[11px] font-bold overflow-x-auto gap-0.5">
                <button
                  type="button"
                  onClick={() => setSettingsTab("print")}
                  className={`flex-1 rounded px-2 py-1.5 whitespace-nowrap transition ${
                    settingsTab === "print"
                      ? "bg-white text-[#F97316] shadow-xs"
                      : "text-slate-600 hover:text-slate-900"
                  }`}
                >
                  Cetak &amp; PDF
                </button>
                <button
                  type="button"
                  onClick={() => setSettingsTab("theme")}
                  className={`flex-1 rounded px-2 py-1.5 whitespace-nowrap transition ${
                    settingsTab === "theme"
                      ? "bg-white text-[#0B1F3A] shadow-xs"
                      : "text-slate-600 hover:text-slate-900"
                  }`}
                >
                  Tema
                </button>
                <button
                  type="button"
                  onClick={() => setSettingsTab("typography")}
                  className={`flex-1 rounded px-2 py-1.5 whitespace-nowrap transition ${
                    settingsTab === "typography"
                      ? "bg-white text-[#0B1F3A] shadow-xs"
                      : "text-slate-600 hover:text-slate-900"
                  }`}
                >
                  Tipografi
                </button>
                <button
                  type="button"
                  onClick={() => setSettingsTab("header")}
                  className={`flex-1 rounded px-2 py-1.5 whitespace-nowrap transition ${
                    settingsTab === "header"
                      ? "bg-white text-[#0B1F3A] shadow-xs"
                      : "text-slate-600 hover:text-slate-900"
                  }`}
                >
                  Header
                </button>
                <button
                  type="button"
                  onClick={() => setSettingsTab("legal")}
                  className={`flex-1 rounded px-2 py-1.5 whitespace-nowrap transition ${
                    settingsTab === "legal"
                      ? "bg-white text-[#0B1F3A] shadow-xs"
                      : "text-slate-600 hover:text-slate-900"
                  }`}
                >
                  Otorisasi
                </button>
                <button
                  type="button"
                  onClick={() => setSettingsTab("watermark")}
                  className={`flex-1 rounded px-2 py-1.5 whitespace-nowrap transition ${
                    settingsTab === "watermark"
                      ? "bg-white text-[#0B1F3A] shadow-xs"
                      : "text-slate-600 hover:text-slate-900"
                  }`}
                >
                  Watermark
                </button>
                <button
                  type="button"
                  onClick={() => setSettingsTab("specific")}
                  className={`flex-1 rounded px-2 py-1.5 whitespace-nowrap transition ${
                    settingsTab === "specific"
                      ? "bg-white text-[#0B1F3A] shadow-xs"
                      : "text-slate-600 hover:text-slate-900"
                  }`}
                >
                  Khusus
                </button>
              </div>

              {/* Tab Panels Scrollable Area */}
              <div className="flex-1 overflow-y-auto p-4 space-y-4 text-xs">
                {/* TAB 0: PRINT & PDF SETTINGS */}
                {settingsTab === "print" && (
                  <div className="space-y-4">
                    <div>
                      <label className="block text-[11px] font-extrabold uppercase tracking-wider text-slate-700 mb-1.5">
                        Nama Dokumen / Judul PDF
                      </label>
                      <input
                        type="text"
                        value={customTitle}
                        onChange={(e) => setCustomTitle(e.target.value)}
                        placeholder={`TAMIMA-${activeType}-${docNum}`}
                        className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs font-medium text-[#0B1F3A] focus:border-[#F97316] focus:outline-none"
                      />
                    </div>

                    <div>
                      <label className="block text-[11px] font-extrabold uppercase tracking-wider text-slate-700 mb-1.5">
                        Ukuran Kertas (Paper Size)
                      </label>
                      <div className="grid grid-cols-3 gap-1.5">
                        {(["A4", "LETTER", "LEGAL"] as const).map((sz) => (
                          <button
                            key={sz}
                            type="button"
                            onClick={() => setPaperSize(sz)}
                            className={`rounded-lg border px-2 py-2 text-xs font-bold transition ${
                              paperSize === sz
                                ? "border-[#F97316] bg-[#FFF7ED] text-[#0B1F3A] ring-1 ring-[#F97316]"
                                : "border-slate-200 bg-white text-slate-600 hover:bg-slate-50"
                            }`}
                          >
                            {sz}
                          </button>
                        ))}
                      </div>
                    </div>

                    <div>
                      <label className="block text-[11px] font-extrabold uppercase tracking-wider text-slate-700 mb-1.5">
                        Orientasi Halaman
                      </label>
                      <div className="grid grid-cols-3 gap-1.5">
                        {([
                          { id: "auto", label: "Auto Fit" },
                          { id: "portrait", label: "Portrait" },
                          { id: "landscape", label: "Landscape" },
                        ] as const).map((o) => (
                          <button
                            key={o.id}
                            type="button"
                            onClick={() => setOrientationMode(o.id)}
                            className={`rounded-lg border px-2 py-2 text-xs font-bold transition ${
                              orientationMode === o.id
                                ? "border-[#F97316] bg-[#FFF7ED] text-[#0B1F3A] ring-1 ring-[#F97316]"
                                : "border-slate-200 bg-white text-slate-600 hover:bg-slate-50"
                            }`}
                          >
                            {o.label}
                          </button>
                        ))}
                      </div>
                    </div>

                    <div>
                      <label className="block text-[11px] font-extrabold uppercase tracking-wider text-slate-700 mb-1.5">
                        Margin Cetak Fisik (@page)
                      </label>
                      <div className="grid grid-cols-3 gap-1.5">
                        {([
                          { id: "minimal", label: "Minimal" },
                          { id: "compact", label: "Compact" },
                          { id: "standard", label: "Standard" },
                        ] as const).map((m) => (
                          <button
                            key={m.id}
                            type="button"
                            onClick={() => setMarginPreset(m.id)}
                            className={`rounded-lg border px-2 py-2 text-xs font-bold transition ${
                              marginPreset === m.id
                                ? "border-[#F97316] bg-[#FFF7ED] text-[#0B1F3A] ring-1 ring-[#F97316]"
                                : "border-slate-200 bg-white text-slate-600 hover:bg-slate-50"
                            }`}
                          >
                            {m.label}
                          </button>
                        ))}
                      </div>
                    </div>

                    <div className="border-t border-slate-200 pt-3">
                      <div className="flex items-center justify-between mb-1.5">
                        <label className="text-[11px] font-extrabold uppercase tracking-wider text-slate-700">
                          Skala Halaman
                        </label>
                        <span className="font-mono text-[11px] font-extrabold text-[#0B1F3A]">
                          {Math.round(effectiveFitScale * 100)}%
                        </span>
                      </div>
                      <div className="grid grid-cols-2 gap-1.5 mb-2">
                        <button
                          type="button"
                          onClick={() => setScaleMode("auto")}
                          className={`rounded-lg border px-2 py-1.5 text-xs font-bold transition ${
                            scaleMode === "auto"
                              ? "border-[#0B1F3A] bg-[#0B1F3A] text-white"
                              : "border-slate-200 bg-white text-slate-600 hover:bg-slate-50"
                          }`}
                        >
                          Auto Fit ({Math.round(detectedLayout.fitScale * 100)}%)
                        </button>
                        <button
                          type="button"
                          onClick={() => setScaleMode("manual")}
                          className={`rounded-lg border px-2 py-1.5 text-xs font-bold transition ${
                            scaleMode === "manual"
                              ? "border-[#0B1F3A] bg-[#0B1F3A] text-white"
                              : "border-slate-200 bg-white text-slate-600 hover:bg-slate-50"
                          }`}
                        >
                          Custom ({manualScalePct}%)
                        </button>
                      </div>
                      {scaleMode === "manual" && (
                        <div>
                          <input
                            type="range"
                            min={55}
                            max={100}
                            step={1}
                            value={manualScalePct}
                            onChange={(e) => setManualScalePct(Number(e.target.value))}
                            className="w-full accent-[#F97316] cursor-pointer"
                          />
                          <div className="flex justify-between text-[9px] text-slate-400">
                            <span>55%</span>
                            <span>80%</span>
                            <span>100%</span>
                          </div>
                        </div>
                      )}
                    </div>
                  </div>
                )}

                {/* TAB 1: TEMA WARNA */}
              {settingsTab === "theme" && (
                <div className="space-y-4">
                  <div>
                    <label className="block text-[11px] font-extrabold uppercase tracking-wider text-slate-700 mb-2">
                      Preset Palet Warna Resmi
                    </label>
                    <div className="grid grid-cols-2 gap-2">
                      {(Object.entries(THEME_COLOR_PRESETS) as [DocumentThemeColor, typeof THEME_COLOR_PRESETS[DocumentThemeColor]][]).map(([id, p]) => {
                        const isSelected = design.themeColor === id;
                        return (
                          <button
                            key={id}
                            type="button"
                            onClick={() => {
                              setDesign((prev) => ({
                                ...prev,
                                themeColor: id,
                                primaryColor: p.primary,
                                accentColor: p.accent,
                              }));
                            }}
                            className={`flex flex-col items-start p-2.5 rounded-lg border text-left transition ${
                              isSelected
                                ? "border-sky-600 bg-sky-50/60 ring-2 ring-sky-400"
                                : "border-slate-200 bg-slate-50 hover:bg-slate-100"
                            }`}
                          >
                            <div className="flex items-center gap-1.5 mb-1.5">
                              <span
                                className="w-4 h-4 rounded-full border border-white shadow-xs"
                                style={{ backgroundColor: p.primary }}
                              />
                              <span
                                className="w-4 h-4 rounded-full border border-white shadow-xs"
                                style={{ backgroundColor: p.accent }}
                              />
                              <span className="font-bold text-[11px] text-slate-900 ml-1">
                                {p.name}
                              </span>
                            </div>
                            <span className="text-[10px] text-slate-500 line-clamp-1">
                              {p.border}
                            </span>
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  <div className="border-t border-slate-200 pt-3">
                    <label className="block text-[11px] font-extrabold uppercase tracking-wider text-slate-700 mb-2">
                      Kustom Warna Hex (Precision Color)
                    </label>
                    <div className="space-y-2">
                      <div>
                        <div className="flex justify-between items-center text-[10px] text-slate-600 mb-1">
                          <span>Warna Primer (Header &amp; Tabel)</span>
                          <span className="font-mono font-bold text-slate-800">
                            {design.primaryColor || "#16325c"}
                          </span>
                        </div>
                        <div className="flex items-center gap-2">
                          <input
                            type="color"
                            value={design.primaryColor || "#16325c"}
                            onChange={(e) => updateDesign("primaryColor", e.target.value)}
                            className="h-8 w-12 cursor-pointer rounded border border-slate-300 p-0.5 bg-white"
                          />
                          <input
                            type="text"
                            value={design.primaryColor || "#16325c"}
                            onChange={(e) => updateDesign("primaryColor", e.target.value)}
                            placeholder="#16325c"
                            className="flex-1 rounded border border-slate-300 px-2 py-1 text-xs font-mono"
                          />
                        </div>
                      </div>

                      <div>
                        <div className="flex justify-between items-center text-[10px] text-slate-600 mb-1">
                          <span>Warna Aksen (Badge &amp; Highlight)</span>
                          <span className="font-mono font-bold text-slate-800">
                            {design.accentColor || "#d97706"}
                          </span>
                        </div>
                        <div className="flex items-center gap-2">
                          <input
                            type="color"
                            value={design.accentColor || "#d97706"}
                            onChange={(e) => updateDesign("accentColor", e.target.value)}
                            className="h-8 w-12 cursor-pointer rounded border border-slate-300 p-0.5 bg-white"
                          />
                          <input
                            type="text"
                            value={design.accentColor || "#d97706"}
                            onChange={(e) => updateDesign("accentColor", e.target.value)}
                            placeholder="#d97706"
                            className="flex-1 rounded border border-slate-300 px-2 py-1 text-xs font-mono"
                          />
                        </div>
                      </div>
                    </div>
                  </div>
                </div>
              )}

              {/* TAB 2: TIPOGRAFI & SPASI */}
              {settingsTab === "typography" && (
                <div className="space-y-4">
                  <div>
                    <label className="block text-[11px] font-extrabold uppercase tracking-wider text-slate-700 mb-2">
                      Keluarga Font (Font Family)
                    </label>
                    <div className="space-y-1.5">
                      {(
                        [
                          { id: "sans", label: "Segoe UI / Sans-Serif", sample: "Modern, bersih, mudah dibaca" },
                          { id: "serif", label: "Georgia / Serif Klasik", sample: "Elegan, formal, prestisius" },
                          { id: "mono", label: "Monospace Konsisten", sample: "Teknis, presisi tabular angka" },
                        ] as const
                      ).map((f) => (
                        <button
                          key={f.id}
                          type="button"
                          onClick={() => updateDesign("fontFamily", f.id)}
                          className={`w-full flex items-center justify-between p-2.5 rounded-lg border text-left transition ${
                            design.fontFamily === f.id
                              ? "border-sky-600 bg-sky-50 text-sky-900 ring-1 ring-sky-400"
                              : "border-slate-200 bg-white hover:bg-slate-50"
                          }`}
                        >
                          <div>
                            <div className="font-bold text-[11px]">{f.label}</div>
                            <div className="text-[10px] text-slate-500">{f.sample}</div>
                          </div>
                          {design.fontFamily === f.id && <Check size={14} className="text-sky-600" />}
                        </button>
                      ))}
                    </div>
                  </div>

                  <div className="border-t border-slate-200 pt-3">
                    <label className="block text-[11px] font-extrabold uppercase tracking-wider text-slate-700 mb-2">
                      Kepadatan Konten (Density)
                    </label>
                    <div className="grid grid-cols-3 gap-1.5">
                      {(
                        [
                          { id: "compact", label: "Compact", desc: "Ringkas (1 Hal)" },
                          { id: "standard", label: "Standard", desc: "Seimbang" },
                          { id: "spacious", label: "Spacious", desc: "Lega" },
                        ] as const
                      ).map((d) => (
                        <button
                          key={d.id}
                          type="button"
                          onClick={() => updateDesign("density", d.id)}
                          className={`p-2 rounded-lg border text-center transition ${
                            design.density === d.id
                              ? "border-sky-600 bg-sky-50 text-sky-900 font-bold ring-1 ring-sky-400"
                              : "border-slate-200 bg-white text-slate-700 hover:bg-slate-50"
                          }`}
                        >
                          <div className="text-[11px] font-bold">{d.label}</div>
                          <div className="text-[9px] text-slate-500">{d.desc}</div>
                        </button>
                      ))}
                    </div>
                  </div>

                  <div className="border-t border-slate-200 pt-3">
                    <div className="flex justify-between items-center mb-1">
                      <label className="text-[11px] font-extrabold uppercase tracking-wider text-slate-700">
                        Margin Kertas Dalam (Padding)
                      </label>
                      <span className="font-mono font-bold text-sky-800">
                        {design.paperPaddingMm || 12} mm
                      </span>
                    </div>
                    <input
                      type="range"
                      min={6}
                      max={20}
                      step={1}
                      value={design.paperPaddingMm || 12}
                      onChange={(e) => updateDesign("paperPaddingMm", Number(e.target.value))}
                      className="w-full accent-sky-600 cursor-pointer"
                    />
                    <div className="flex justify-between text-[9px] text-slate-400 mt-0.5">
                      <span>6 mm (Tipis)</span>
                      <span>12 mm (Standar)</span>
                      <span>20 mm (Lebar)</span>
                    </div>
                  </div>
                </div>
              )}

              {/* TAB 3: HEADER & KOP SURAT */}
              {settingsTab === "header" && (
                <div className="space-y-4">
                  <div>
                    <label className="block text-[11px] font-extrabold uppercase tracking-wider text-slate-700 mb-2">
                      Gaya Kop / Header Dokumen
                    </label>
                    <div className="space-y-1.5">
                      {(
                        [
                          { id: "modern", label: "Aksen Pita & Gradien Modern", desc: "Garis aksen elegan di atas dokumen" },
                          { id: "corporate", label: "Klasik Korporat Dua Kolom", desc: "Logo kiri, detail judul & info kanan" },
                          { id: "minimal", label: "Minimalis Garis Bersih", desc: "Gaya ringkas formal tanpa latar tebal" },
                        ] as const
                      ).map((h) => (
                        <button
                          key={h.id}
                          type="button"
                          onClick={() => updateDesign("headerStyle", h.id)}
                          className={`w-full flex items-center justify-between p-2.5 rounded-lg border text-left transition ${
                            design.headerStyle === h.id
                              ? "border-sky-600 bg-sky-50 text-sky-900 ring-1 ring-sky-400"
                              : "border-slate-200 bg-white hover:bg-slate-50"
                          }`}
                        >
                          <div>
                            <div className="font-bold text-[11px]">{h.label}</div>
                            <div className="text-[10px] text-slate-500">{h.desc}</div>
                          </div>
                          {design.headerStyle === h.id && <Check size={14} className="text-sky-600" />}
                        </button>
                      ))}
                    </div>
                  </div>

                  <div className="border-t border-slate-200 pt-3">
                    <label className="block text-[11px] font-extrabold uppercase tracking-wider text-slate-700 mb-2">
                      Identitas Perusahaan pada Kop
                    </label>
                    <div className="space-y-2">
                      {[
                        { key: "showLogo", label: "Tampilkan Logo Resmi Perusahaan" },
                        { key: "showLegalName", label: "Tampilkan Nama Legal PT (Badan Usaha)" },
                        { key: "showLicenseKemenag", label: "Tampilkan Izin Resmi PPIU / Kemenag" },
                        { key: "showTaxNumber", label: "Tampilkan NPWP / Tax Identification" },
                      ].map((item) => (
                        <label
                          key={item.key}
                          className="flex items-center justify-between p-2 rounded-md border border-slate-200 bg-slate-50 hover:bg-slate-100 cursor-pointer"
                        >
                          <span className="text-[11px] font-semibold text-slate-700">
                            {item.label}
                          </span>
                          <input
                            type="checkbox"
                            checked={Boolean(design[item.key as keyof DocumentDesignSettings])}
                            onChange={(e) =>
                              updateDesign(item.key as keyof DocumentDesignSettings, e.target.checked)
                            }
                            className="h-4 w-4 rounded border-slate-300 text-sky-600 accent-sky-600 focus:ring-sky-500"
                          />
                        </label>
                      ))}
                    </div>
                  </div>
                </div>
              )}

              {/* TAB 4: OTORISASI & LEGAL */}
              {settingsTab === "legal" && (
                <div className="space-y-4">
                  <div>
                    <label className="block text-[11px] font-extrabold uppercase tracking-wider text-slate-700 mb-2">
                      Otorisasi &amp; Pengesahan
                    </label>
                    <div className="space-y-2">
                      {[
                        { key: "showSignature", label: "Tanda Tangan Elektronik Pejabat" },
                        { key: "showStamp", label: "Stempel Resmi Basah / Digital" },
                        { key: "showQrStamp", label: "QR Code Validasi Sistem / Otentikasi" },
                        { key: "showBankDetails", label: "Informasi Rekening Bank Pembayaran" },
                        { key: "showTerms", label: "Syarat & Ketentuan / Catatan Tagihan" },
                      ].map((item) => (
                        <label
                          key={item.key}
                          className="flex items-center justify-between p-2 rounded-md border border-slate-200 bg-slate-50 hover:bg-slate-100 cursor-pointer"
                        >
                          <span className="text-[11px] font-semibold text-slate-700">
                            {item.label}
                          </span>
                          <input
                            type="checkbox"
                            checked={Boolean(design[item.key as keyof DocumentDesignSettings])}
                            onChange={(e) =>
                              updateDesign(item.key as keyof DocumentDesignSettings, e.target.checked)
                            }
                            className="h-4 w-4 rounded border-slate-300 text-sky-600 accent-sky-600 focus:ring-sky-500"
                          />
                        </label>
                      ))}
                    </div>
                  </div>
                </div>
              )}

              {/* TAB 5: WATERMARK DOKUMEN */}
              {settingsTab === "watermark" && (
                <div className="space-y-4">
                  <div>
                    <label className="block text-[11px] font-extrabold uppercase tracking-wider text-slate-700 mb-2">
                      Tipe Watermark Dokumen
                    </label>
                    <div className="grid grid-cols-2 gap-2">
                      {(
                        [
                          { id: "none", label: "Tanpa Watermark" },
                          { id: "official", label: "OFFICIAL" },
                          { id: "lunas", label: "LUNAS / PAID" },
                          { id: "draft", label: "DRAFT" },
                          { id: "custom", label: "Kustom Teks" },
                        ] as const
                      ).map((w) => (
                        <button
                          key={w.id}
                          type="button"
                          onClick={() => updateDesign("watermarkType", w.id)}
                          className={`p-2 rounded-lg border text-center transition ${
                            design.watermarkType === w.id
                              ? "border-sky-600 bg-sky-50 text-sky-900 font-bold ring-1 ring-sky-400"
                              : "border-slate-200 bg-white text-slate-700 hover:bg-slate-50"
                          }`}
                        >
                          <div className="text-[11px] font-bold">{w.label}</div>
                        </button>
                      ))}
                    </div>
                  </div>

                  {design.watermarkType === "custom" && (
                    <div>
                      <label className="block text-[10px] font-bold text-slate-600 mb-1">
                        Teks Watermark Kustom
                      </label>
                      <input
                        type="text"
                        value={design.customWatermarkText || ""}
                        onChange={(e) => updateDesign("customWatermarkText", e.target.value)}
                        placeholder="Contoh: CONFIDENTIAL / TAMIMA COPY"
                        className="w-full rounded border border-slate-300 px-2 py-1.5 text-xs font-mono uppercase"
                      />
                    </div>
                  )}

                  {design.watermarkType !== "none" && (
                    <div className="border-t border-slate-200 pt-3">
                      <div className="flex justify-between items-center mb-1">
                        <label className="text-[11px] font-extrabold uppercase tracking-wider text-slate-700">
                          Transparansi (Opacity)
                        </label>
                        <span className="font-mono font-bold text-sky-800">
                          {Math.round((design.watermarkOpacity ?? 0.12) * 100)}%
                        </span>
                      </div>
                      <input
                        type="range"
                        min={0.04}
                        max={0.35}
                        step={0.01}
                        value={design.watermarkOpacity ?? 0.12}
                        onChange={(e) => updateDesign("watermarkOpacity", Number(e.target.value))}
                        className="w-full accent-sky-600 cursor-pointer"
                      />
                      <div className="flex justify-between text-[9px] text-slate-400 mt-0.5">
                        <span>4% (Samar)</span>
                        <span>12% (Ideal)</span>
                        <span>35% (Jelas)</span>
                      </div>
                    </div>
                  )}
                </div>
              )}

              {/* TAB 6: KHUSUS CL & KWITANSI */}
              {settingsTab === "specific" && (
                <div className="space-y-4">
                  {/* Kwitansi Border Settings */}
                  <div>
                    <label className="block text-[11px] font-extrabold uppercase tracking-wider text-slate-700 mb-2">
                      Gaya Bingkai Kwitansi (Receipt Border)
                    </label>
                    <div className="grid grid-cols-2 gap-2">
                      {(
                        [
                          { id: "guilloche", label: "Guilloche Keamanan" },
                          { id: "double", label: "Ganda Klasik Formal" },
                          { id: "modern", label: "Aksen Modern Kiri" },
                          { id: "clean", label: "Garis Minimalis" },
                        ] as const
                      ).map((b) => (
                        <button
                          key={b.id}
                          type="button"
                          onClick={() => updateDesign("receiptBorderStyle", b.id)}
                          className={`p-2 rounded-lg border text-center transition ${
                            design.receiptBorderStyle === b.id
                              ? "border-sky-600 bg-sky-50 text-sky-900 font-bold ring-1 ring-sky-400"
                              : "border-slate-200 bg-white text-slate-700 hover:bg-slate-50"
                          }`}
                        >
                          <div className="text-[11px] font-bold">{b.label}</div>
                        </button>
                      ))}
                    </div>
                  </div>

                  {/* Confirmation Letter Section Toggles */}
                  <div className="border-t border-slate-200 pt-3">
                    <label className="block text-[11px] font-extrabold uppercase tracking-wider text-slate-700 mb-2">
                      Bagian Confirmation Letter (CL)
                    </label>
                    <div className="space-y-2">
                      {[
                        { key: "clShowHotelsTable", label: "Tabel Hotel Makkah & Madinah" },
                        { key: "clShowTransport", label: "Rute Transportasi & Bus Ziarah" },
                        { key: "clShowHhr", label: "Jadwal Kereta Cepat Haramain (HHR)" },
                        { key: "clShowVisaHandling", label: "Layanan Handling & Visa Umroh" },
                        { key: "clShowFinancialRecap", label: "Ringkasan Finansial & Termin" },
                      ].map((item) => (
                        <label
                          key={item.key}
                          className="flex items-center justify-between p-2 rounded-md border border-slate-200 bg-slate-50 hover:bg-slate-100 cursor-pointer"
                        >
                          <span className="text-[11px] font-semibold text-slate-700">
                            {item.label}
                          </span>
                          <input
                            type="checkbox"
                            checked={Boolean(design[item.key as keyof DocumentDesignSettings])}
                            onChange={(e) =>
                              updateDesign(item.key as keyof DocumentDesignSettings, e.target.checked)
                            }
                            className="h-4 w-4 rounded border-slate-300 text-sky-600 accent-sky-600 focus:ring-sky-500"
                          />
                        </label>
                      ))}
                    </div>
                  </div>
                </div>
              )}
            </div>

            {/* Drawer Footer Actions */}
            <div className="border-t border-slate-200 bg-slate-50 p-4 space-y-2">
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={handleResetDesign}
                  className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-bold text-slate-700 shadow-xs hover:bg-slate-100 active:scale-98"
                  title="Kembalikan semua pilihan ke konfigurasi standar pabrikan"
                >
                  <RotateCcw size={13} />
                  <span>Reset Default</span>
                </button>

                <button
                  type="button"
                  onClick={handleSaveDesign}
                  disabled={savingDesign}
                  className="inline-flex flex-2 items-center justify-center gap-1.5 rounded-lg bg-sky-700 px-4 py-2 text-xs font-bold text-white shadow-md hover:bg-sky-800 disabled:opacity-50 active:scale-98 transition"
                >
                  {savingDesign ? (
                    <span>Menyimpan...</span>
                  ) : saveSuccess ? (
                    <>
                      <CheckCircle2 size={14} className="text-emerald-300" />
                      <span>Tersimpan!</span>
                    </>
                  ) : (
                    <>
                      <Save size={14} />
                      <span>Simpan Sebagai Default</span>
                    </>
                  )}
                </button>
              </div>
              <p className="text-[9.5px] text-center text-slate-400">
                Pengaturan yang disimpan menjadi tata letak standar bagi semua pencetakan Invoice, CL, dan Kwitansi Kas.
              </p>
            </div>
          </aside>
        )}
        </div>
      </div>
    </div>
  );

  if (typeof document !== "undefined") {
    return createPortal(modalContent, document.body);
  }
  return modalContent;
}
