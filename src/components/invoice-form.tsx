"use client";

import { useMemo } from "react";
import { Plus, Trash2 } from "lucide-react";
import { computeInvoiceTotals, computeLine, terbilangId } from "@/lib/invoice";
import { TableExportButton } from "@/components/table-export-button";

export type InvoiceRow = {
  description: string;
  quantity: string;
  unit: string;
  checkIn: string;
  checkOut: string;
  day: string;
  price: string;
  discount: string;
};

export type InvoiceHeader = {
  customerName: string;
  customerCompany: string;
  customerCity: string;
  customerPoNote: string;
  dueDate: string;
  poNumber: string;
  refPo: string;
  fxPair: "SAR" | "USD" | "IDR";
  fxRate: string;
  deposit: string;
  productDetail: string;
  terms: string;
  importantNotice: string;
  preparedBy: string;
  approvedBy: string;
  receivedBy: string;
  invoiceFooter: string;
};

export const emptyInvoiceRow = (): InvoiceRow => ({ description: "", quantity: "1", unit: "pax", checkIn: "", checkOut: "", day: "1", price: "0", discount: "0" });

const num = (v: string) => Number(v) || 0;
const money = (v: number, currency: string) => `${currency} ${v.toLocaleString("en-US", { maximumFractionDigits: 2, minimumFractionDigits: 0 })}`;
const inputClass = "w-full min-w-0 rounded-md border border-slate-300 bg-white px-2 py-1.5 text-[12px] text-slate-800 outline-none transition focus:border-[#F97316] focus:ring-2 focus:ring-[#F97316]/15 disabled:bg-slate-50 disabled:text-slate-500";
const labelClass = "mb-1 block text-[10px] font-bold uppercase tracking-wide text-slate-500";
const sectionClass = "mb-4 rounded-lg border border-slate-200 bg-white p-3 sm:p-4";
const sectionTitleClass = "mb-3 border-b border-slate-100 pb-2 text-[11px] font-extrabold uppercase tracking-[0.12em] text-[#0B1F3A]";

function Field({ label, hint, children, className = "" }: { label: string; hint?: string; children: React.ReactNode; className?: string }) {
  return (
    <label className={`block ${className}`}>
      <span className={labelClass}>{label}</span>
      {children}
      {hint && <span className="mt-1 block text-[10px] font-normal normal-case text-slate-400">{hint}</span>}
    </label>
  );
}

export function InvoiceForm({
  header,
  onHeaderChange,
  rows,
  onRowsChange,
  bookingLabel,
}: {
  header: InvoiceHeader;
  onHeaderChange: (patch: Partial<InvoiceHeader>) => void;
  rows: InvoiceRow[];
  onRowsChange: (rows: InvoiceRow[]) => void;
  bookingLabel?: string;
}) {
  const computedRows = useMemo(
    () =>
      rows.map((row) =>
        computeLine({
          itemNo: "",
          description: row.description,
          quantity: num(row.quantity),
          unit: row.unit,
          checkIn: row.checkIn,
          checkOut: row.checkOut,
          day: num(row.day),
          price: num(row.price),
          discount: num(row.discount),
        }),
      ),
    [rows],
  );

  const totals = useMemo(
    () => computeInvoiceTotals(computedRows, header.fxPair, num(header.fxRate), num(header.deposit)),
    [computedRows, header.fxPair, header.fxRate, header.deposit],
  );

  const updateRow = (index: number, key: keyof InvoiceRow, value: string) => {
    const next = rows.map((row, i) => {
      if (i !== index) return row;
      const updated = { ...row, [key]: value };
      if (key === "checkIn" || key === "checkOut") {
        const a = new Date(`${updated.checkIn}T12:00:00`).getTime();
        const b = new Date(`${updated.checkOut}T12:00:00`).getTime();
        const days = Math.round((b - a) / 86400000);
        if (!Number.isNaN(days) && days > 0) updated.day = String(days);
      }
      return updated;
    });
    onRowsChange(next);
  };

  return (
    <div className="space-y-4">
      <div className={sectionClass}>
        <div className={sectionTitleClass}>Pelanggan &amp; Detail Pembayaran</div>
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <Field label="Nama Pelanggan">
            <input className={inputClass} value={header.customerName} onChange={(e) => onHeaderChange({ customerName: e.target.value })} placeholder="Nama kontak" />
          </Field>
          <Field label="Perusahaan / Travel">
            <input className={inputClass} value={header.customerCompany} onChange={(e) => onHeaderChange({ customerCompany: e.target.value })} placeholder="Nama travel / agen" />
          </Field>
          <Field label="Kota / Lokasi">
            <input className={inputClass} value={header.customerCity} onChange={(e) => onHeaderChange({ customerCity: e.target.value })} placeholder="Kota" />
          </Field>
          <Field label="Keterangan PO">
            <input className={inputClass} value={header.customerPoNote} onChange={(e) => onHeaderChange({ customerPoNote: e.target.value })} placeholder="Catatan PO" />
          </Field>
          <Field label="Expiration Date">
            <input type="date" className={inputClass} value={header.dueDate} onChange={(e) => onHeaderChange({ dueDate: e.target.value })} />
          </Field>
          <Field label="PO #">
            <input className={inputClass} value={header.poNumber} onChange={(e) => onHeaderChange({ poNumber: e.target.value })} placeholder="Nomor PO" />
          </Field>
          <Field label="Ref. PO / Booking">
            <input className={inputClass} value={header.refPo} onChange={(e) => onHeaderChange({ refPo: e.target.value })} placeholder={bookingLabel || "Referensi booking"} />
          </Field>
          <Field label="Mata Uang Paket">
            <select
              className={inputClass}
              value={header.fxPair}
              onChange={(e) => {
                const nextCur = e.target.value as "SAR" | "USD" | "IDR";
                onHeaderChange(nextCur === "IDR" ? { fxPair: nextCur, fxRate: "1" } : { fxPair: nextCur });
              }}
            >
              <option value="SAR">SAR</option>
              <option value="USD">USD</option>
              <option value="IDR">IDR</option>
            </select>
          </Field>
        </div>
      </div>

      <div className={sectionClass}>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className={sectionTitleClass + " mb-0 border-none pb-0"}>Item / Layanan</div>
          <div className="flex items-center gap-2">
            <TableExportButton
              size="xs"
              getData={() => ({
                filename: `invoice-items-${header.poNumber || bookingLabel || "draft"}`,
                sheetName: "Item Invoice",
                title: `Item Layanan — ${header.customerCompany || header.customerName || "Invoice"}`,
                subtitle: `${rows.length} baris · Mata Uang ${header.fxPair}`,
                headers: ["No", "Item / Description", "Qty", "Unit", "Est. Check In", "Est. Check Out", "Day", `Price (${header.fxPair})`, "Disc %", `Line Total (${header.fxPair})`],
                rows: rows.map((row, idx) => [
                  idx + 1,
                  row.description || "—",
                  num(row.quantity),
                  row.unit || "—",
                  row.checkIn || "—",
                  row.checkOut || "—",
                  num(row.day),
                  num(row.price),
                  num(row.discount),
                  computedRows[idx]?.lineTotal || 0,
                ]),
              })}
            />
            <button
              type="button"
              onClick={() => onRowsChange([...rows, emptyInvoiceRow()])}
              className="inline-flex items-center gap-1.5 rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-[11px] font-bold text-[#33506c] transition hover:border-slate-400 hover:bg-slate-50"
            >
              <Plus size={13} /> Tambah Baris
            </button>
          </div>
        </div>

        <div className="mt-3 w-full space-y-2">
          <div className="hidden lg:grid lg:grid-cols-[minmax(0,1.6fr)_48px_52px_104px_104px_44px_82px_50px_84px_28px] items-center gap-1.5 rounded-md bg-slate-100 px-2 py-1.5 text-[9px] font-extrabold uppercase tracking-wide text-slate-500">
            <span>Item / Description</span>
            <span>Qty</span>
            <span>Unit</span>
            <span>Est. Check In</span>
            <span>Est. Check Out</span>
            <span>Day</span>
            <span>Price</span>
            <span>Disc %</span>
            <span className="text-right">Line Total</span>
            <span />
          </div>

          {rows.map((row, index) => {
            const line = computedRows[index];
            return (
              <div key={index} className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-[minmax(0,1.6fr)_48px_52px_104px_104px_44px_82px_50px_84px_28px] items-center gap-1.5 rounded-md border border-slate-200 bg-white p-2 lg:p-1.5">
                <div className="col-span-2 sm:col-span-4 lg:col-span-1">
                  <span className="mb-0.5 block text-[9px] font-bold uppercase text-slate-400 lg:hidden">Item / Description</span>
                  <input className={inputClass} value={row.description} onChange={(e) => updateRow(index, "description", e.target.value)} placeholder="Deskripsi layanan / paket" />
                </div>
                <div>
                  <span className="mb-0.5 block text-[9px] font-bold uppercase text-slate-400 lg:hidden">Qty</span>
                  <input className={inputClass} type="number" min="0.01" step="0.01" value={row.quantity} onChange={(e) => updateRow(index, "quantity", e.target.value)} />
                </div>
                <div>
                  <span className="mb-0.5 block text-[9px] font-bold uppercase text-slate-400 lg:hidden">Unit</span>
                  <input className={inputClass} value={row.unit} onChange={(e) => updateRow(index, "unit", e.target.value)} placeholder="pax" />
                </div>
                <div>
                  <span className="mb-0.5 block text-[9px] font-bold uppercase text-slate-400 lg:hidden">Check In</span>
                  <input className={inputClass} type="date" value={row.checkIn} onChange={(e) => updateRow(index, "checkIn", e.target.value)} />
                </div>
                <div>
                  <span className="mb-0.5 block text-[9px] font-bold uppercase text-slate-400 lg:hidden">Check Out</span>
                  <input className={inputClass} type="date" value={row.checkOut} onChange={(e) => updateRow(index, "checkOut", e.target.value)} />
                </div>
                <div>
                  <span className="mb-0.5 block text-[9px] font-bold uppercase text-slate-400 lg:hidden">Day</span>
                  <input className={inputClass} type="number" min="0" step="1" value={row.day} onChange={(e) => updateRow(index, "day", e.target.value)} />
                </div>
                <div>
                  <span className="mb-0.5 block text-[9px] font-bold uppercase text-slate-400 lg:hidden">Price</span>
                  <input className={inputClass} type="number" min="0" step="0.01" value={row.price} onChange={(e) => updateRow(index, "price", e.target.value)} />
                </div>
                <div>
                  <span className="mb-0.5 block text-[9px] font-bold uppercase text-slate-400 lg:hidden">Disc %</span>
                  <input className={inputClass} type="number" min="0" max="100" step="0.01" value={row.discount} onChange={(e) => updateRow(index, "discount", e.target.value)} />
                </div>
                <div className="text-right text-[11px] font-bold tabular-nums text-slate-800 break-words">{money(line?.lineTotal || 0, header.fxPair)}</div>
                <div className="flex justify-end">
                  <button
                    type="button"
                    onClick={() => onRowsChange(rows.length > 1 ? rows.filter((_, i) => i !== index) : [emptyInvoiceRow()])}
                    className="grid h-7 w-7 place-items-center rounded-md text-slate-400 transition hover:bg-red-50 hover:text-red-600"
                    aria-label="Hapus baris"
                  >
                    <Trash2 size={13} />
                  </button>
                </div>
              </div>
            );
          })}
        </div>

        <div className="mt-3 flex items-center justify-end gap-4 rounded-md bg-[#0B1F3A] px-3 py-2 text-white">
          <span className="text-[11px] font-extrabold uppercase tracking-wide">Total Tagihan</span>
          <strong className="text-[13px] tabular-nums text-[#F97316]">{money(totals.amountForeign, header.fxPair)}</strong>
        </div>
      </div>

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-[1.15fr_0.85fr]">
        <div className={sectionClass}>
          <div className={sectionTitleClass}>Detail Product</div>
          <textarea className={inputClass + " min-h-[64px]"} value={header.productDetail} onChange={(e) => onHeaderChange({ productDetail: e.target.value })} placeholder="Rincian produk / paket" />
          <div className={sectionTitleClass + " mt-4"}>Syarat &amp; Ketentuan Pembayaran</div>
          <textarea className={inputClass + " min-h-[110px]"} value={header.terms} onChange={(e) => onHeaderChange({ terms: e.target.value })} placeholder={"Satu syarat per baris"} />
        </div>

        <div className={sectionClass}>
          <div className={sectionTitleClass}>Pembayaran</div>
          <div className="grid grid-cols-2 gap-3">
            <Field label={header.fxPair === "IDR" ? "Rate Dasar (IDR)" : `Rate ${header.fxPair} → IDR`}>
              <input
                className={inputClass}
                type="number"
                min="0"
                step="0.01"
                disabled={header.fxPair === "IDR"}
                value={header.fxPair === "IDR" ? "1" : header.fxRate}
                onChange={(e) => onHeaderChange({ fxRate: e.target.value })}
                placeholder="0"
              />
            </Field>
            <Field label="Deposit / DP (IDR)">
              <input className={inputClass} type="number" min="0" step="0.01" value={header.deposit} onChange={(e) => onHeaderChange({ deposit: e.target.value })} placeholder="0" />
            </Field>
          </div>
          <dl className="mt-3 divide-y divide-slate-100 text-[11px]">
            <div className="flex items-center justify-between py-2">
              <dt className="text-slate-500">{header.fxPair === "IDR" ? "Kurs Acuan" : `Rate ${header.fxPair} → IDR`}</dt>
              <dd className="font-semibold tabular-nums text-slate-800">{header.fxPair === "IDR" ? "IDR 1 (Lokal)" : `IDR ${num(header.fxRate).toLocaleString("en-US")}`}</dd>
            </div>
            <div className="flex items-center justify-between py-2">
              <dt className="text-slate-500">Deposit / DP</dt>
              <dd className="font-semibold tabular-nums text-slate-800">{money(totals.deposit, "IDR")}</dd>
            </div>
            <div className="flex items-center justify-between py-2">
              <dt className="text-slate-500">Sisa Pembayaran</dt>
              <dd className="font-semibold tabular-nums text-slate-800">{money(totals.remaining, "IDR")}</dd>
            </div>
            {header.fxPair !== "IDR" && (
              <div className="flex items-center justify-between bg-[#142D4C] px-3 py-2 text-white">
                <dt className="font-extrabold uppercase">Jumlah Harus Dibayar ({header.fxPair})</dt>
                <dd className="text-[13px] font-extrabold tabular-nums">{money(totals.amountForeign, header.fxPair)}</dd>
              </div>
            )}
            <div className="flex items-center justify-between bg-[#0B1F3A] px-3 py-2 text-white">
              <dt className="font-extrabold uppercase">Jumlah Harus Dibayar (IDR)</dt>
              <dd className="text-[13px] font-extrabold tabular-nums text-[#F97316]">{money(totals.amountIdr, "IDR")}</dd>
            </div>
          </dl>
          <div className="mt-3 rounded-md border border-dashed border-slate-300 bg-slate-50 p-2.5">
            <span className="text-[10px] font-extrabold uppercase tracking-wide text-[#EA580C]">Terbilang</span>
            <p className="mt-1 text-[11px] italic leading-relaxed text-slate-700">{terbilangId(totals.amountIdr, "IDR")}</p>
          </div>
        </div>
      </div>

      <div className={sectionClass}>
        <div className={sectionTitleClass}>Penting &amp; Tanda Tangan</div>
        <div className="rounded-md bg-red-600 px-3 py-2 text-center text-[11px] font-extrabold tracking-wide text-white">
          <input className="w-full bg-transparent text-center text-[11px] font-extrabold text-white outline-none placeholder:text-white/60" value={header.importantNotice} onChange={(e) => onHeaderChange({ importantNotice: e.target.value })} placeholder="Banner peringatan invoice" />
        </div>
        <div className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-3">
          <Field label="Dibuat oleh">
            <input className={inputClass} value={header.preparedBy} onChange={(e) => onHeaderChange({ preparedBy: e.target.value })} />
          </Field>
          <Field label="Disetujui oleh">
            <input className={inputClass} value={header.approvedBy} onChange={(e) => onHeaderChange({ approvedBy: e.target.value })} />
          </Field>
          <Field label="Diterima oleh">
            <input className={inputClass} value={header.receivedBy} onChange={(e) => onHeaderChange({ receivedBy: e.target.value })} />
          </Field>
        </div>
        <div className="mt-3">
          <Field label="Nota / footer rekening bank">
            <textarea className={inputClass + " min-h-[60px]"} value={header.invoiceFooter} onChange={(e) => onHeaderChange({ invoiceFooter: e.target.value })} placeholder="Instruksi transfer bank" />
          </Field>
        </div>
        <div className="mt-3 rounded-md border border-slate-200 bg-slate-50 p-2.5 text-[10.5px] text-slate-600 flex items-center justify-between">
          <span>✓ <strong>Logo, Cap Stempel &amp; E-Sign Digital</strong> otomatis disematkan dari Profil Perusahaan pada ekspor PDF &amp; XLS.</span>
        </div>
      </div>
    </div>
  );
}
