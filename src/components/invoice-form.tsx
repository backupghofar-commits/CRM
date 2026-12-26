"use client";

import { useMemo } from "react";
import { Plus, Trash2 } from "lucide-react";
import { addDays, computeDurationDays } from "@/lib/calc";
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
  hcnResvNumber?: string;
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

function todayLocalIso(): string {
  const d = new Date();
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}

export const emptyInvoiceRow = (): InvoiceRow => {
  const start = todayLocalIso();
  return { description: "", quantity: "1", unit: "pax", checkIn: start, checkOut: addDays(start, 1), day: "1", price: "0", discount: "0" };
};

const num = (v: string) => Number(v) || 0;
const money = (v: number, currency: string) => `${currency} ${v.toLocaleString("en-US", { maximumFractionDigits: 2, minimumFractionDigits: 0 })}`;
const inputClass = "h-9 w-full min-w-0 rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-[12px] text-slate-800 outline-none transition focus:border-[#FF5A00] focus:ring-2 focus:ring-[#FF5A00]/15 disabled:bg-slate-50 disabled:text-slate-500";
const labelClass = "mb-1 block text-[10px] font-bold uppercase tracking-wide text-slate-500";
const sectionClass = "min-w-0 max-w-full rounded-lg border border-slate-200 bg-white p-4 sm:p-5";
const sectionTitleClass = "mb-2.5 border-b border-slate-100 pb-2 text-[11px] font-extrabold uppercase tracking-[0.12em] text-[#002B8F]";
const subGroupTitleClass = "mb-2 text-[10px] font-bold uppercase tracking-[0.08em] text-slate-400";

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
      if (key === "checkIn") {
        if (updated.checkIn && (!updated.checkOut || updated.checkOut < updated.checkIn)) {
          const curDays = Math.max(1, Number(updated.day) || 1);
          updated.checkOut = addDays(updated.checkIn, curDays);
        }
        if (updated.checkIn && updated.checkOut) {
          updated.day = String(computeDurationDays(updated.checkIn, updated.checkOut, 1));
        }
      } else if (key === "checkOut") {
        if (updated.checkIn && updated.checkOut && updated.checkOut < updated.checkIn) {
          updated.checkOut = updated.checkIn;
        }
        if (updated.checkIn && updated.checkOut) {
          updated.day = String(computeDurationDays(updated.checkIn, updated.checkOut, 1));
        }
      } else if (key === "day") {
        if (updated.checkIn && /^\d{4}-\d{2}-\d{2}$/.test(updated.checkIn)) {
          const dVal = Math.max(0, Math.round(Number(value) || 0));
          updated.checkOut = addDays(updated.checkIn, dVal);
        }
      }
      return updated;
    });
    onRowsChange(next);
  };

  return (
    <div className="space-y-6">
      <div className={sectionClass}>
        <div className={sectionTitleClass}>Pelanggan &amp; Detail Pembayaran</div>
        <div className="space-y-5">
          <div>
            <div className={subGroupTitleClass}>Identitas Pelanggan</div>
            <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-4">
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
            </div>
          </div>

          <div className="border-t border-slate-100 pt-4">
            <div className={subGroupTitleClass}>Referensi Dokumen &amp; Mata Uang</div>
            <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-5">
              <Field label="Expiration Date">
                <input type="date" className={inputClass} value={header.dueDate} onChange={(e) => onHeaderChange({ dueDate: e.target.value })} />
              </Field>
              <Field label="PO #">
                <input className={inputClass} value={header.poNumber} onChange={(e) => onHeaderChange({ poNumber: e.target.value })} placeholder="Nomor PO" />
              </Field>
              <Field label="Ref. PO / Booking">
                <input className={inputClass} value={header.refPo} onChange={(e) => onHeaderChange({ refPo: e.target.value })} placeholder={bookingLabel || "Referensi booking"} />
              </Field>
              <Field label="HCN / RESV Number">
                <input className={inputClass} value={header.hcnResvNumber || ""} onChange={(e) => onHeaderChange({ hcnResvNumber: e.target.value })} placeholder="Nomor HCN / RESV (opsional)" />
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

        <div className="mt-3 min-w-0 max-w-full">
          {/* Desktop wide scrollable line-item table */}
          <div className="hidden overflow-x-auto rounded-md border border-slate-200 xl:block">
            <table className="w-full min-w-[980px] border-collapse text-left">
              <thead className="border-b border-slate-200 bg-slate-100 text-[10px] font-extrabold uppercase tracking-wide text-slate-600">
                <tr>
                  <th className="min-w-[210px] whitespace-nowrap px-2.5 py-2">Item / Description</th>
                  <th className="w-[78px] whitespace-nowrap px-2 py-2 text-center">Qty</th>
                  <th className="w-[82px] whitespace-nowrap px-2 py-2">Unit</th>
                  <th className="w-[140px] whitespace-nowrap px-2 py-2">Est. Check In</th>
                  <th className="w-[140px] whitespace-nowrap px-2 py-2">Est. Check Out</th>
                  <th className="w-[70px] whitespace-nowrap px-2 py-2 text-center">Day</th>
                  <th className="w-[120px] whitespace-nowrap px-2 py-2 text-right">Price</th>
                  <th className="w-[78px] whitespace-nowrap px-2 py-2 text-right">Disc %</th>
                  <th className="w-[130px] whitespace-nowrap px-2.5 py-2 text-right">Line Total</th>
                  <th className="w-10 whitespace-nowrap px-1.5 py-2" />
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 bg-white">
                {rows.map((row, index) => {
                  const line = computedRows[index];
                  return (
                    <tr key={index} className="align-middle hover:bg-slate-50/70">
                      <td className="px-2 py-2">
                        <input className={inputClass + " min-w-[190px]"} value={row.description} onChange={(e) => updateRow(index, "description", e.target.value)} placeholder="Deskripsi layanan / paket" />
                      </td>
                      <td className="px-1.5 py-2">
                        <input className={inputClass + " min-w-[64px] px-1.5 text-center tabular-nums"} type="number" min="0.01" step="0.01" value={row.quantity} onChange={(e) => updateRow(index, "quantity", e.target.value)} />
                      </td>
                      <td className="px-1.5 py-2">
                        <input className={inputClass + " min-w-[68px] px-2"} value={row.unit} onChange={(e) => updateRow(index, "unit", e.target.value)} placeholder="pax" />
                      </td>
                      <td className="px-1.5 py-2">
                        <input className={inputClass + " min-w-[130px] px-2 font-mono text-[11px] tabular-nums"} type="date" value={row.checkIn} onChange={(e) => updateRow(index, "checkIn", e.target.value)} />
                      </td>
                      <td className="px-1.5 py-2">
                        <input className={inputClass + " min-w-[130px] px-2 font-mono text-[11px] tabular-nums"} type="date" value={row.checkOut} onChange={(e) => updateRow(index, "checkOut", e.target.value)} />
                      </td>
                      <td className="px-1.5 py-2">
                        <input className={inputClass + " min-w-[58px] px-1.5 text-center tabular-nums"} type="number" min="0" step="1" value={row.day} onChange={(e) => updateRow(index, "day", e.target.value)} />
                      </td>
                      <td className="px-1.5 py-2">
                        <input className={inputClass + " min-w-[100px] text-right font-mono tabular-nums"} type="number" min="0" step="0.01" value={row.price} onChange={(e) => updateRow(index, "price", e.target.value)} />
                      </td>
                      <td className="px-1.5 py-2">
                        <input className={inputClass + " min-w-[64px] px-1.5 text-right font-mono tabular-nums"} type="number" min="0" max="100" step="0.01" value={row.discount} onChange={(e) => updateRow(index, "discount", e.target.value)} />
                      </td>
                      <td className="whitespace-nowrap px-2.5 py-2 text-right font-mono text-[11.5px] font-bold tabular-nums text-slate-800">
                        {money(line?.lineTotal || 0, header.fxPair)}
                      </td>
                      <td className="px-1.5 py-2 text-center">
                        <button
                          type="button"
                          onClick={() => onRowsChange(rows.length > 1 ? rows.filter((_, i) => i !== index) : [emptyInvoiceRow()])}
                          className="inline-flex h-8 w-8 items-center justify-center rounded-md text-slate-400 transition hover:bg-red-50 hover:text-red-600"
                          aria-label="Hapus baris"
                        >
                          <Trash2 size={14} />
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          {/* Responsive stacked cards below xl (prevents column overlap inside drawers/tablets/phones) */}
          <div className="space-y-2.5 xl:hidden">
            {rows.map((row, index) => {
              const line = computedRows[index];
              return (
                <div key={index} className="space-y-2.5 rounded-lg border border-slate-200 bg-white p-3">
                  <div className="flex items-start gap-2">
                    <div className="min-w-0 flex-1">
                      <span className="mb-1 block text-[10px] font-bold uppercase text-slate-500">#{index + 1} Item / Description</span>
                      <input className={inputClass} value={row.description} onChange={(e) => updateRow(index, "description", e.target.value)} placeholder="Deskripsi layanan / paket" />
                    </div>
                    <button
                      type="button"
                      onClick={() => onRowsChange(rows.length > 1 ? rows.filter((_, i) => i !== index) : [emptyInvoiceRow()])}
                      className="mt-5 inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-md border border-slate-200 text-slate-400 transition hover:bg-red-50 hover:text-red-600"
                      aria-label="Hapus baris"
                    >
                      <Trash2 size={14} />
                    </button>
                  </div>
                  <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                    <div className="min-w-0">
                      <span className="mb-1 block text-[10px] font-bold uppercase text-slate-500">Qty</span>
                      <input className={inputClass + " text-center tabular-nums"} type="number" min="0.01" step="0.01" value={row.quantity} onChange={(e) => updateRow(index, "quantity", e.target.value)} />
                    </div>
                    <div className="min-w-0">
                      <span className="mb-1 block text-[10px] font-bold uppercase text-slate-500">Unit</span>
                      <input className={inputClass} value={row.unit} onChange={(e) => updateRow(index, "unit", e.target.value)} placeholder="pax" />
                    </div>
                    <div className="min-w-0">
                      <span className="mb-1 block text-[10px] font-bold uppercase text-slate-500">Check In</span>
                      <input className={inputClass + " px-2 font-mono text-[11px] tabular-nums"} type="date" value={row.checkIn} onChange={(e) => updateRow(index, "checkIn", e.target.value)} />
                    </div>
                    <div className="min-w-0">
                      <span className="mb-1 block text-[10px] font-bold uppercase text-slate-500">Check Out</span>
                      <input className={inputClass + " px-2 font-mono text-[11px] tabular-nums"} type="date" value={row.checkOut} onChange={(e) => updateRow(index, "checkOut", e.target.value)} />
                    </div>
                  </div>
                  <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                    <div className="min-w-0">
                      <span className="mb-1 block text-[10px] font-bold uppercase text-slate-500">Day</span>
                      <input className={inputClass + " text-center tabular-nums"} type="number" min="0" step="1" value={row.day} onChange={(e) => updateRow(index, "day", e.target.value)} />
                    </div>
                    <div className="min-w-0">
                      <span className="mb-1 block text-[10px] font-bold uppercase text-slate-500">Price ({header.fxPair})</span>
                      <input className={inputClass + " text-right font-mono tabular-nums"} type="number" min="0" step="0.01" value={row.price} onChange={(e) => updateRow(index, "price", e.target.value)} />
                    </div>
                    <div className="min-w-0">
                      <span className="mb-1 block text-[10px] font-bold uppercase text-slate-500">Disc %</span>
                      <input className={inputClass + " text-right font-mono tabular-nums"} type="number" min="0" max="100" step="0.01" value={row.discount} onChange={(e) => updateRow(index, "discount", e.target.value)} />
                    </div>
                    <div className="flex min-w-0 flex-col justify-end rounded-md border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-right">
                      <span className="text-[9.5px] font-bold uppercase text-slate-500">Line Total</span>
                      <strong className="whitespace-nowrap font-mono text-xs font-extrabold tabular-nums text-slate-900">
                        {money(line?.lineTotal || 0, header.fxPair)}
                      </strong>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        <div className="mt-3 flex flex-wrap items-center justify-end gap-x-4 gap-y-1 rounded-md bg-[#002B8F] px-3.5 py-2.5 text-white">
          <span className="text-[11px] font-extrabold uppercase tracking-wide">Total Tagihan</span>
          <strong className="whitespace-nowrap font-mono text-[13.5px] tabular-nums text-[#FF5A00]">{money(totals.amountForeign, header.fxPair)}</strong>
        </div>
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-[minmax(0,1.15fr)_minmax(0,0.85fr)]">
        <div className={sectionClass + " space-y-6"}>
          <div>
            <div className={sectionTitleClass}>Detail Product</div>
            <textarea className={inputClass + " h-auto min-h-[64px]"} value={header.productDetail} onChange={(e) => onHeaderChange({ productDetail: e.target.value })} placeholder="Rincian produk / paket" />
          </div>
          <div className="border-t border-slate-100 pt-5">
            <div className={sectionTitleClass}>Syarat &amp; Ketentuan Pembayaran</div>
            <textarea className={inputClass + " h-auto min-h-[110px]"} value={header.terms} onChange={(e) => onHeaderChange({ terms: e.target.value })} placeholder={"Satu syarat per baris"} />
          </div>
        </div>

        <div className={sectionClass}>
          <div className={sectionTitleClass}>Pembayaran</div>
          <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
            <Field label={header.fxPair === "IDR" ? "Rate Dasar (IDR)" : `Rate ${header.fxPair} → IDR`}>
              <input
                className={inputClass + " font-mono tabular-nums"}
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
              <input className={inputClass + " font-mono tabular-nums"} type="number" min="0" step="0.01" value={header.deposit} onChange={(e) => onHeaderChange({ deposit: e.target.value })} placeholder="0" />
            </Field>
          </div>
          <dl className="mt-5 divide-y divide-slate-100 border-t border-slate-100 pt-2 text-[11px]">
            <div className="flex flex-wrap items-center justify-between gap-2 py-1.5">
              <dt className="text-slate-500">{header.fxPair === "IDR" ? "Kurs Acuan" : `Rate ${header.fxPair} → IDR`}</dt>
              <dd className="whitespace-nowrap font-mono font-semibold tabular-nums text-slate-800">{header.fxPair === "IDR" ? "IDR 1 (Lokal)" : `IDR ${num(header.fxRate).toLocaleString("en-US")}`}</dd>
            </div>
            <div className="flex flex-wrap items-center justify-between gap-2 py-1.5">
              <dt className="text-slate-500">Deposit / DP</dt>
              <dd className="whitespace-nowrap font-mono font-semibold tabular-nums text-slate-800">{money(totals.deposit, "IDR")}</dd>
            </div>
            <div className="flex flex-wrap items-center justify-between gap-2 py-1.5">
              <dt className="text-slate-500">Sisa Pembayaran</dt>
              <dd className="whitespace-nowrap font-mono font-semibold tabular-nums text-slate-800">{money(totals.remaining, "IDR")}</dd>
            </div>
            {header.fxPair !== "IDR" && (
              <div className="mt-2 flex flex-wrap items-center justify-between gap-2 bg-[#0D47C9] px-3 py-2 text-white">
                <dt className="font-extrabold uppercase">Jumlah Harus Dibayar ({header.fxPair})</dt>
                <dd className="whitespace-nowrap font-mono text-[13px] font-extrabold tabular-nums">{money(totals.amountForeign, header.fxPair)}</dd>
              </div>
            )}
            <div className="flex flex-wrap items-center justify-between gap-2 bg-[#002B8F] px-3 py-2 text-white">
              <dt className="font-extrabold uppercase">Jumlah Harus Dibayar (IDR)</dt>
              <dd className="whitespace-nowrap font-mono text-[13px] font-extrabold tabular-nums text-[#FF5A00]">{money(totals.amountIdr, "IDR")}</dd>
            </div>
          </dl>
          <div className="mt-4 rounded-md border border-dashed border-slate-300 bg-slate-50 p-2.5">
            <span className="text-[10px] font-extrabold uppercase tracking-wide text-[#E04E00]">Terbilang</span>
            <p className="mt-0.5 text-[11px] italic leading-relaxed text-slate-700">{terbilangId(totals.amountIdr, "IDR")}</p>
          </div>
        </div>
      </div>

      <div className={sectionClass}>
        <div className={sectionTitleClass}>Penting &amp; Tanda Tangan</div>
        <div className="space-y-5">
          <div>
            <div className={subGroupTitleClass}>Peringatan Penting</div>
            <div className="rounded-md bg-red-600 px-3 py-2 text-center text-[11px] font-extrabold tracking-wide text-white">
              <input className="w-full bg-transparent text-center text-[11px] font-extrabold text-white outline-none placeholder:text-white/60" value={header.importantNotice} onChange={(e) => onHeaderChange({ importantNotice: e.target.value })} placeholder="Banner peringatan invoice" />
            </div>
          </div>

          <div className="border-t border-slate-100 pt-4">
            <div className={subGroupTitleClass}>Pejabat Penandatangan</div>
            <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-3">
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
          </div>

          <div className="space-y-2.5 border-t border-slate-100 pt-4">
            <Field label="Nota / footer rekening bank">
              <textarea className={inputClass + " min-h-[60px]"} value={header.invoiceFooter} onChange={(e) => onHeaderChange({ invoiceFooter: e.target.value })} placeholder="Instruksi transfer bank" />
            </Field>
            <div className="flex items-center justify-between rounded-md border border-slate-200 bg-slate-50 p-2.5 text-[10.5px] text-slate-600">
              <span>✓ <strong>Logo, Cap Stempel &amp; E-Sign Digital</strong> otomatis disematkan dari Profil Perusahaan pada ekspor PDF &amp; XLS.</span>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
