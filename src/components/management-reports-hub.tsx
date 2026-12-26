"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import {
  AlertTriangle,
  ArrowRight,
  BarChart3,
  Building2,
  CalendarDays,
  CheckCircle2,
  Clock,
  Download,
  ExternalLink,
  FileSpreadsheet,
  FileText,
  Landmark,
  Layers,
  Lock,
  Plane,
  RefreshCw,
  ShieldCheck,
  Stamp,
  TrendingUp,
  Users,
  Wallet,
} from "lucide-react";
import { apiFetch } from "@/lib/api-auth";
import type {
  CurrencyFilter,
  ManagementReportSectionKey,
  ManagementReportsBundle,
  PartyProfitRow,
  ReportAudience,
} from "@/lib/management-reports";

interface ManagementReportsHubProps {
  currentUserRole?: string | null;
  onNavigate: (path: string) => void;
  onOpenBooking: (bookingId: number) => void;
  onOpenStatement: (partyId: number, kind: "client" | "vendor") => void;
  onToast: (msg: string) => void;
}

interface SectionMeta {
  key: ManagementReportSectionKey;
  label: string;
  internalOnly: boolean;
}

const SECTION_ICONS: Record<ManagementReportSectionKey, React.FC<{ size?: number; className?: string }>> = {
  executive: BarChart3,
  "revenue-hpp": TrendingUp,
  profitability: Layers,
  cashflow: Wallet,
  "cash-bank": Landmark,
  aging: Clock,
  customers: Users,
  agents: Building2,
  vendors: Building2,
  bookings: CalendarDays,
  "hotel-visa": Stamp,
  operations: Plane,
  fx: TrendingUp,
  remittance: ArrowRight,
};

function fmtIdr(v: number | null | undefined): string {
  if (v == null || !Number.isFinite(Number(v))) return "—";
  const rounded = Math.round(Number(v));
  const sign = rounded < 0 ? "-" : "";
  return `${sign}IDR ${Math.abs(rounded).toLocaleString("id-ID")}`;
}

function fmtPct(v: number | null | undefined): string {
  if (v == null || !Number.isFinite(Number(v))) return "—";
  return `${Number(v).toFixed(1)}%`;
}

function KpiCard({
  label,
  value,
  sub,
  tone = "navy",
}: {
  label: string;
  value: string;
  sub?: string;
  tone?: "navy" | "orange" | "emerald" | "rose";
}) {
  const accent =
    tone === "orange"
      ? "border-l-[#eb6c16]"
      : tone === "emerald"
        ? "border-l-emerald-600"
        : tone === "rose"
          ? "border-l-rose-600"
          : "border-l-[#0f2547]";
  return (
    <div className={`rounded-xl border border-slate-200 border-l-4 ${accent} bg-white p-3.5 shadow-sm`}>
      <div className="text-[10px] font-bold uppercase tracking-wider text-slate-500">{label}</div>
      <div className="mt-1 font-mono text-base font-extrabold tabular-nums text-[#0f2547]">{value}</div>
      {sub && <div className="mt-0.5 text-[11px] text-slate-500">{sub}</div>}
    </div>
  );
}

export function ManagementReportsHub({
  currentUserRole,
  onNavigate,
  onOpenBooking,
  onOpenStatement,
  onToast,
}: ManagementReportsHubProps) {
  const canViewInternal =
    currentUserRole === "admin" || currentUserRole === "finance";

  const today = useMemo(() => new Date().toISOString().slice(0, 10), []);
  const yearStart = useMemo(() => `${today.slice(0, 4)}-01-01`, [today]);

  const [fromDate, setFromDate] = useState(yearStart);
  const [toDate, setToDate] = useState(today);
  const [currency, setCurrency] = useState<CurrencyFilter>("ALL");
  const [audience, setAudience] = useState<ReportAudience>(
    canViewInternal ? "INTERNAL" : "CUSTOMER_FACING"
  );
  const [activeSection, setActiveSection] = useState<ManagementReportSectionKey>("executive");
  const [sections, setSections] = useState<SectionMeta[]>([]);
  const [report, setReport] = useState<ManagementReportsBundle | null>(null);
  const [loading, setLoading] = useState(false);
  const [exporting, setExporting] = useState<"csv" | "xlsx" | "pdf" | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!canViewInternal && audience === "INTERNAL") {
      setAudience("CUSTOMER_FACING");
    }
  }, [canViewInternal, audience]);

  const loadData = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const params = new URLSearchParams({
        from: fromDate,
        to: toDate,
        currency,
        audience,
      });
      const res = await apiFetch(`/api/management-reports/overview?${params.toString()}`);
      const json = await res.json();
      if (!res.ok) {
        throw new Error(json?.error || "Unable to load management reports.");
      }
      setReport(json.report as ManagementReportsBundle);
      const list = (json.sections || []) as SectionMeta[];
      setSections(list);
      if (list.length > 0 && !list.some((s) => s.key === activeSection)) {
        setActiveSection(list[0].key);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load reports.");
    } finally {
      setLoading(false);
    }
  }, [fromDate, toDate, currency, audience, activeSection]);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  const handleExport = async (format: "csv" | "xlsx" | "pdf") => {
    setExporting(format);
    try {
      const params = new URLSearchParams({
        section: activeSection,
        format,
        from: fromDate,
        to: toDate,
        currency,
        audience,
      });
      const res = await apiFetch(`/api/management-reports/export?${params.toString()}`);
      if (!res.ok) {
        const j = await res.json().catch(() => null);
        throw new Error(j?.error || `Export ${format.toUpperCase()} failed.`);
      }
      const blob = await res.blob();
      const cd = res.headers.get("Content-Disposition") || "";
      const match = cd.match(/filename="?([^"]+)"?/i);
      const filename = match?.[1] || `tamima-${activeSection}.${format}`;
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = filename;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
      onToast(`Exported ${filename}`);
    } catch (err) {
      onToast(err instanceof Error ? err.message : "Export failed.");
    } finally {
      setExporting(null);
    }
  };

  const renderPartyTable = (rows: PartyProfitRow[], kind: "client" | "vendor", title: string) => (
    <div className="rounded-xl border border-slate-200 bg-white overflow-hidden">
      <div className="flex items-center justify-between border-b border-slate-200 bg-slate-50 px-4 py-2.5">
        <h3 className="text-xs font-extrabold uppercase tracking-wider text-[#0f2547]">{title}</h3>
        <span className="text-[11px] font-semibold text-slate-500">{rows.length} partners</span>
      </div>
      <div className="overflow-x-auto">
        <table className="w-full text-left text-xs">
          <thead className="bg-slate-50/70 text-[10px] font-bold uppercase tracking-wider text-slate-500">
            <tr>
              <th className="px-3.5 py-2">Partner</th>
              <th className="px-3 py-2 text-right">Bookings</th>
              <th className="px-3 py-2 text-right">Revenue</th>
              <th className="px-3 py-2 text-right">HPP / Cost</th>
              <th className="px-3 py-2 text-right">Gross Profit</th>
              <th className="px-3 py-2 text-right">Margin</th>
              <th className="px-3 py-2 text-right">Settled</th>
              <th className="px-3 py-2 text-right">Outstanding</th>
              <th className="px-3 py-2 text-right">Drill-down</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {rows.map((p) => (
              <tr key={p.partyId} className="hover:bg-slate-50">
                <td className="px-3.5 py-2">
                  <div className="font-bold text-[#0f2547]">{p.name}</div>
                  <div className="font-mono text-[10px] text-slate-500">{p.code}</div>
                </td>
                <td className="px-3 py-2 text-right tabular-nums">{p.bookingsCount}</td>
                <td className="px-3 py-2 text-right font-mono tabular-nums">{fmtIdr(p.revenueIdr)}</td>
                <td className="px-3 py-2 text-right font-mono tabular-nums text-slate-600">{fmtIdr(p.hppIdr)}</td>
                <td className="px-3 py-2 text-right font-mono tabular-nums font-bold text-emerald-700">{fmtIdr(p.grossProfitIdr)}</td>
                <td className="px-3 py-2 text-right tabular-nums font-semibold">{fmtPct(p.marginPct)}</td>
                <td className="px-3 py-2 text-right font-mono tabular-nums">{fmtIdr(p.settledIdr)}</td>
                <td className="px-3 py-2 text-right font-mono tabular-nums text-amber-700">{fmtIdr(p.outstandingIdr)}</td>
                <td className="px-3 py-2 text-right">
                  <button
                    type="button"
                    onClick={() => onOpenStatement(p.partyId, kind)}
                    className="inline-flex items-center gap-1 rounded-md border border-slate-200 px-2 py-1 text-[11px] font-semibold text-[#0f2547] hover:bg-slate-100"
                  >
                    Statement <ExternalLink size={11} />
                  </button>
                </td>
              </tr>
            ))}
            {rows.length === 0 && (
              <tr>
                <td colSpan={9} className="px-4 py-8 text-center text-slate-400">
                  No records match the selected date and currency filters.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </div>
  );

  const isInternal = Boolean(report && !report.redactedForCustomer);
  const maxTrend = useMemo(() => {
    if (!report?.monthlyTrend?.length) return 1;
    return Math.max(
      1,
      ...report.monthlyTrend.map((m) => Math.max(m.revenueIdr, m.hppIdr || 0, m.inflowIdr))
    );
  }, [report]);

  return (
    <div className="space-y-4">
      {/* Header & Unified Filter Bar */}
      <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <div className="flex items-center gap-2 text-[10px] font-extrabold uppercase tracking-widest text-[#eb6c16]">
              <span>MANAGEMENT</span>
              <span>/</span>
              <span>REPORTS &amp; ANALYTICS</span>
              {report?.redactedForCustomer ? (
                <span className="inline-flex items-center gap-1 rounded bg-sky-50 px-1.5 py-0.5 text-sky-700 border border-sky-200">
                  <ShieldCheck size={10} /> Customer-Facing View
                </span>
              ) : (
                <span className="inline-flex items-center gap-1 rounded bg-amber-50 px-1.5 py-0.5 text-amber-800 border border-amber-200">
                  <Lock size={10} /> Internal Confidential
                </span>
              )}
            </div>
            <h1 className="mt-1 text-xl font-extrabold text-[#0f2547]">
              Unified Management Reports &amp; Analytics
            </h1>
            <p className="text-xs text-slate-500">
              Live database &amp; posted General Ledger analytics with consistent date/currency filtering, transaction drill-down, and PDF/XLSX/CSV export.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => void handleExport("pdf")}
              disabled={exporting !== null || !report}
              className="inline-flex items-center gap-1.5 rounded-lg border border-[#0f2547] bg-[#0f2547] px-3 py-1.5 text-xs font-bold text-white hover:bg-[#193561] disabled:opacity-50"
            >
              <FileText size={13} /> {exporting === "pdf" ? "PDF..." : "Export PDF"}
            </button>
            <button
              type="button"
              onClick={() => void handleExport("xlsx")}
              disabled={exporting !== null || !report}
              className="inline-flex items-center gap-1.5 rounded-lg border border-emerald-700 bg-emerald-700 px-3 py-1.5 text-xs font-bold text-white hover:bg-emerald-800 disabled:opacity-50"
            >
              <FileSpreadsheet size={13} /> {exporting === "xlsx" ? "XLSX..." : "Export XLSX"}
            </button>
            <button
              type="button"
              onClick={() => void handleExport("csv")}
              disabled={exporting !== null || !report}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-bold text-[#0f2547] hover:bg-slate-50 disabled:opacity-50"
            >
              <Download size={13} /> {exporting === "csv" ? "CSV..." : "CSV"}
            </button>
          </div>
        </div>

        <div className="mt-4 flex flex-wrap items-end gap-3 border-t border-slate-100 pt-3">
          <div>
            <label className="block text-[10px] font-bold uppercase text-slate-500 mb-1">From Date</label>
            <input
              type="date"
              value={fromDate}
              onChange={(e) => setFromDate(e.target.value)}
              className="h-8 rounded-lg border border-slate-300 px-2.5 text-xs"
            />
          </div>
          <div>
            <label className="block text-[10px] font-bold uppercase text-slate-500 mb-1">To Date</label>
            <input
              type="date"
              value={toDate}
              onChange={(e) => setToDate(e.target.value)}
              className="h-8 rounded-lg border border-slate-300 px-2.5 text-xs"
            />
          </div>
          <div>
            <label className="block text-[10px] font-bold uppercase text-slate-500 mb-1">Currency</label>
            <select
              value={currency}
              onChange={(e) => setCurrency(e.target.value as CurrencyFilter)}
              className="h-8 rounded-lg border border-slate-300 bg-white px-2.5 text-xs font-semibold"
            >
              <option value="ALL">All (IDR Base)</option>
              <option value="IDR">IDR Only</option>
              <option value="SAR">SAR Only</option>
              <option value="USD">USD Only</option>
            </select>
          </div>
          {canViewInternal && (
            <div>
              <label className="block text-[10px] font-bold uppercase text-slate-500 mb-1">Audience Mode</label>
              <select
                value={audience}
                onChange={(e) => setAudience(e.target.value as ReportAudience)}
                className="h-8 rounded-lg border border-slate-300 bg-white px-2.5 text-xs font-semibold"
              >
                <option value="INTERNAL">Internal (Full Financial)</option>
                <option value="CUSTOMER_FACING">Customer-Facing (Redacted)</option>
              </select>
            </div>
          )}
          <button
            type="button"
            onClick={() => void loadData()}
            disabled={loading}
            className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-slate-300 bg-slate-50 px-3 text-xs font-bold text-[#0f2547] hover:bg-slate-100 disabled:opacity-50"
          >
            <RefreshCw size={13} className={loading ? "animate-spin" : ""} /> Refresh
          </button>
        </div>
      </div>

      {/* Section Navigation */}
      <div className="flex flex-wrap gap-1.5 rounded-xl border border-slate-200 bg-white p-2 shadow-sm">
        {(sections.length
          ? sections
          : [{ key: "executive" as ManagementReportSectionKey, label: "Executive Dashboard", internalOnly: false }]
        ).map((sec) => {
          const Icon = SECTION_ICONS[sec.key] || BarChart3;
          const active = activeSection === sec.key;
          return (
            <button
              key={sec.key}
              type="button"
              onClick={() => setActiveSection(sec.key)}
              className={`inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-[11px] font-bold transition ${
                active
                  ? "bg-[#0f2547] text-white shadow-sm"
                  : "bg-slate-50 text-slate-700 hover:bg-slate-100"
              }`}
            >
              <Icon size={12} /> {sec.label}
            </button>
          );
        })}
      </div>

      {error && (
        <div className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-xs font-semibold text-rose-800">
          {error}
        </div>
      )}

      {/* GL Reconciliation Strip (Internal only) */}
      {isInternal && report?.glCrossCheck && (
        <div
          className={`flex flex-wrap items-center justify-between gap-3 rounded-xl border px-4 py-2.5 text-xs ${
            report.glCrossCheck.reconciliation.errorCount === 0
              ? "border-emerald-200 bg-emerald-50 text-emerald-900"
              : "border-amber-200 bg-amber-50 text-amber-900"
          }`}
        >
          <div className="flex items-center gap-2 font-semibold">
            {report.glCrossCheck.reconciliation.errorCount === 0 ? (
              <CheckCircle2 size={15} className="text-emerald-700" />
            ) : (
              <AlertTriangle size={15} className="text-amber-700" />
            )}
            <span>
              GL Verification: Revenue {fmtIdr(report.glCrossCheck.glRevenueIdr)} vs Bookings {fmtIdr(report.glCrossCheck.bookingRevenueIdr)} (Δ {fmtIdr(report.glCrossCheck.revenueVarianceIdr)}) · Reconciliation Errors: {report.glCrossCheck.reconciliation.errorCount}, Warnings: {report.glCrossCheck.reconciliation.warningCount}
            </span>
          </div>
          <button
            type="button"
            onClick={() => onNavigate("/payment/accounting")}
            className="inline-flex items-center gap-1 font-bold underline hover:opacity-80"
          >
            Open Accounting &amp; GL <ExternalLink size={12} />
          </button>
        </div>
      )}

      {!report && loading && (
        <div className="rounded-xl border border-slate-200 bg-white p-10 text-center text-xs text-slate-500">
          Loading live management analytics from PostgreSQL and General Ledger...
        </div>
      )}

      {/* EXECUTIVE DASHBOARD */}
      {report && activeSection === "executive" && (
        <div className="space-y-4">
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <KpiCard
              label="Revenue (Bookings)"
              value={fmtIdr(report.kpis.revenueIdr)}
              sub={`${report.kpis.activeBookings} active bookings`}
              tone="navy"
            />
            {isInternal && (
              <KpiCard
                label="HPP / Direct Cost"
                value={fmtIdr(report.kpis.hppIdr)}
                sub={`GL COGS: ${fmtIdr(report.kpis.glCogsIdr)}`}
                tone="orange"
              />
            )}
            {isInternal && (
              <KpiCard
                label="Gross Profit"
                value={fmtIdr(report.kpis.grossProfitIdr)}
                sub={`Margin: ${fmtPct(report.kpis.grossMarginPct)}`}
                tone="emerald"
              />
            )}
            {isInternal && (
              <KpiCard
                label="Net Profit (Posted GL)"
                value={fmtIdr(report.kpis.glNetProfitIdr)}
                sub={`Expenses: ${fmtIdr(report.kpis.glExpensesIdr)}`}
                tone={(report.kpis.glNetProfitIdr || 0) >= 0 ? "emerald" : "rose"}
              />
            )}
            {isInternal && (
              <KpiCard
                label="Cash & Bank Balance"
                value={fmtIdr(report.kpis.cashAndBankIdr)}
                sub={`${report.cashBank.length} accounts`}
                tone="navy"
              />
            )}
            <KpiCard
              label="Open Receivables (AR)"
              value={fmtIdr(report.kpis.openReceivablesIdr)}
              sub={`${report.arAging.rows.length} unpaid invoices`}
              tone="orange"
            />
            {isInternal && (
              <KpiCard
                label="Open Payables (AP)"
                value={fmtIdr(report.kpis.openPayablesIdr)}
                sub={`${report.apAging?.rows.length || 0} open bills`}
                tone="rose"
              />
            )}
            <KpiCard
              label={isInternal ? "FX Net (Realized / Unreal.)" : "Total Passengers"}
              value={
                isInternal
                  ? fmtIdr((report.kpis.realizedFxNetIdr || 0) + (report.kpis.unrealizedFxNetIdr || 0))
                  : String(report.kpis.totalPax)
              }
              sub={
                isInternal
                  ? `R: ${fmtIdr(report.kpis.realizedFxNetIdr)} · U: ${fmtIdr(report.kpis.unrealizedFxNetIdr)}`
                  : "Linked Umrah manifest pax"
              }
              tone="navy"
            />
          </div>

          {/* Monthly Trend Visual Bars (Real API Data) */}
          <div className="rounded-xl border border-slate-200 bg-white p-4">
            <div className="mb-3 flex items-center justify-between">
              <h3 className="text-xs font-extrabold uppercase tracking-wider text-[#0f2547]">
                Monthly Revenue, {isInternal ? "HPP & " : ""}Cash Inflow Trend
              </h3>
              <span className="text-[11px] text-slate-500">{report.monthlyTrend.length} active months</span>
            </div>
            {report.monthlyTrend.length === 0 ? (
              <div className="py-8 text-center text-xs text-slate-400">No transactions recorded in selected period.</div>
            ) : (
              <div className="space-y-2.5">
                {report.monthlyTrend.map((m) => (
                  <div key={m.month} className="grid grid-cols-12 items-center gap-2 text-xs">
                    <div className="col-span-2 font-mono font-bold text-[#0f2547]">{m.month}</div>
                    <div className="col-span-7 space-y-1">
                      <div className="flex items-center gap-2">
                        <div className="h-2.5 rounded bg-[#0f2547]" style={{ width: `${Math.max(2, (m.revenueIdr / maxTrend) * 100)}%` }} />
                        <span className="text-[10px] font-mono text-slate-600">{fmtIdr(m.revenueIdr)}</span>
                      </div>
                      {isInternal && m.hppIdr != null && (
                        <div className="flex items-center gap-2">
                          <div className="h-2 rounded bg-[#eb6c16]" style={{ width: `${Math.max(2, (m.hppIdr / maxTrend) * 100)}%` }} />
                          <span className="text-[10px] font-mono text-slate-500">{fmtIdr(m.hppIdr)}</span>
                        </div>
                      )}
                    </div>
                    <div className="col-span-3 text-right font-mono text-[11px] text-emerald-700">
                      In: {fmtIdr(m.inflowIdr)}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* REVENUE & HPP */}
      {report && activeSection === "revenue-hpp" && (
        <div className="rounded-xl border border-slate-200 bg-white overflow-hidden">
          <div className="border-b border-slate-200 bg-slate-50 px-4 py-2.5 text-xs font-extrabold uppercase tracking-wider text-[#0f2547]">
            Revenue &amp; HPP by Service Category
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50/70 text-[10px] font-bold uppercase text-slate-500">
                <tr>
                  <th className="px-4 py-2">Service</th>
                  <th className="px-3 py-2 text-right">Bookings</th>
                  <th className="px-3 py-2 text-right">Revenue (IDR)</th>
                  <th className="px-3 py-2 text-right">HPP (IDR)</th>
                  <th className="px-3 py-2 text-right">Gross Profit (IDR)</th>
                  <th className="px-4 py-2 text-right">Margin %</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {report.serviceBreakdown.map((s) => (
                  <tr key={s.serviceKey} className="hover:bg-slate-50">
                    <td className="px-4 py-2 font-bold text-[#0f2547]">{s.label}</td>
                    <td className="px-3 py-2 text-right tabular-nums">{s.bookingsCount}</td>
                    <td className="px-3 py-2 text-right font-mono tabular-nums">{fmtIdr(s.revenueIdr)}</td>
                    <td className="px-3 py-2 text-right font-mono tabular-nums text-slate-600">{fmtIdr(s.hppIdr)}</td>
                    <td className="px-3 py-2 text-right font-mono tabular-nums font-bold text-emerald-700">{fmtIdr(s.grossProfitIdr)}</td>
                    <td className="px-4 py-2 text-right tabular-nums font-semibold">{fmtPct(s.marginPct)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* GROSS & NET PROFIT (POSTED GL) */}
      {report && activeSection === "profitability" && report.profitAndLoss && (
        <div className="space-y-4">
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-4">
            <KpiCard label="GL Revenue" value={fmtIdr(report.profitAndLoss.totalRevenueIdr)} tone="navy" />
            <KpiCard label="GL COGS" value={fmtIdr(report.profitAndLoss.totalCogsIdr)} tone="orange" />
            <KpiCard label="GL Gross Profit" value={fmtIdr(report.profitAndLoss.grossProfitIdr)} tone="emerald" />
            <KpiCard
              label="GL Net Income"
              value={fmtIdr(report.profitAndLoss.netIncomeIdr)}
              sub={`OpEx: ${fmtIdr(report.profitAndLoss.totalExpensesIdr)}`}
              tone={report.profitAndLoss.netIncomeIdr >= 0 ? "emerald" : "rose"}
            />
          </div>
          <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
            {[
              { title: "Revenue Accounts", rows: report.profitAndLoss.revenue, total: report.profitAndLoss.totalRevenueIdr },
              { title: "COGS / HPP Accounts", rows: report.profitAndLoss.cogs, total: report.profitAndLoss.totalCogsIdr },
              { title: "Operating & FX Expenses", rows: report.profitAndLoss.expenses, total: report.profitAndLoss.totalExpensesIdr },
            ].map((grp) => (
              <div key={grp.title} className="rounded-xl border border-slate-200 bg-white overflow-hidden">
                <div className="border-b border-slate-200 bg-slate-50 px-3.5 py-2 text-xs font-bold text-[#0f2547]">{grp.title}</div>
                <table className="w-full text-xs">
                  <tbody className="divide-y divide-slate-100">
                    {grp.rows.map((ln) => (
                      <tr key={ln.accountId}>
                        <td className="px-3 py-1.5 font-mono text-[10px] text-slate-500">{ln.code}</td>
                        <td className="px-2 py-1.5">{ln.name}</td>
                        <td className="px-3 py-1.5 text-right font-mono tabular-nums">{fmtIdr(ln.balanceIdr)}</td>
                      </tr>
                    ))}
                    {grp.rows.length === 0 && (
                      <tr><td colSpan={3} className="px-3 py-4 text-center text-slate-400">No posted GL entries.</td></tr>
                    )}
                    <tr className="bg-slate-50 font-bold text-[#0f2547]">
                      <td colSpan={2} className="px-3 py-2">Total</td>
                      <td className="px-3 py-2 text-right font-mono">{fmtIdr(grp.total)}</td>
                    </tr>
                  </tbody>
                </table>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* CASHFLOW */}
      {report && activeSection === "cashflow" && report.cashFlow && (
        <div className="space-y-4">
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-5">
            <KpiCard label="Opening Cash" value={fmtIdr(report.cashFlow.openingCashIdr)} tone="navy" />
            <KpiCard label="Operating CF" value={fmtIdr(report.cashFlow.operatingCashFlowIdr)} tone="emerald" />
            <KpiCard label="Investing CF" value={fmtIdr(report.cashFlow.investingCashFlowIdr)} tone="orange" />
            <KpiCard label="Financing CF" value={fmtIdr(report.cashFlow.financingCashFlowIdr)} tone="navy" />
            <KpiCard
              label="Closing Cash"
              value={fmtIdr(report.cashFlow.closingCashIdr)}
              sub={report.cashFlow.equationBalanced ? "Equation Balanced ✓" : "Check Discrepancy"}
              tone="emerald"
            />
          </div>
          <button
            type="button"
            onClick={() => onNavigate("/cash-desk")}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-bold text-[#0f2547] hover:bg-slate-50"
          >
            Open Cash Desk (Cashbook / Bankbook) <ExternalLink size={12} />
          </button>
        </div>
      )}

      {/* CASH & BANK */}
      {report && activeSection === "cash-bank" && (
        <div className="rounded-xl border border-slate-200 bg-white overflow-hidden">
          <div className="border-b border-slate-200 bg-slate-50 px-4 py-2.5 text-xs font-extrabold uppercase tracking-wider text-[#0f2547]">
            Cash &amp; Bank Balances (GL vs Payment Ledger Check)
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50/70 text-[10px] font-bold uppercase text-slate-500">
                <tr>
                  <th className="px-3.5 py-2">Account</th>
                  <th className="px-3 py-2">Currency</th>
                  <th className="px-3 py-2 text-right">Opening</th>
                  <th className="px-3 py-2 text-right">Inflow</th>
                  <th className="px-3 py-2 text-right">Outflow</th>
                  <th className="px-3 py-2 text-right">GL Closing</th>
                  <th className="px-3 py-2 text-right">Variance</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {report.cashBank.map((a) => (
                  <tr key={a.accountId} className="hover:bg-slate-50">
                    <td className="px-3.5 py-2">
                      <span className="font-mono text-[10px] text-slate-500 mr-2">{a.code}</span>
                      <span className="font-bold text-[#0f2547]">{a.name}</span>
                    </td>
                    <td className="px-3 py-2 font-mono">{a.currency}</td>
                    <td className="px-3 py-2 text-right font-mono tabular-nums">{fmtIdr(a.openingIdr)}</td>
                    <td className="px-3 py-2 text-right font-mono tabular-nums text-emerald-700">{fmtIdr(a.inflowIdr)}</td>
                    <td className="px-3 py-2 text-right font-mono tabular-nums text-rose-700">{fmtIdr(a.outflowIdr)}</td>
                    <td className="px-3 py-2 text-right font-mono tabular-nums font-bold">{fmtIdr(a.glClosingIdr)}</td>
                    <td className={`px-3 py-2 text-right font-mono tabular-nums ${Math.abs(a.varianceIdr) > 1 ? "text-amber-700 font-bold" : "text-slate-400"}`}>
                      {fmtIdr(a.varianceIdr)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* AR / AP AGING */}
      {report && activeSection === "aging" && (
        <div className="space-y-4">
          {[
            { label: "Accounts Receivable (AR) Aging", data: report.arAging },
            ...(report.apAging ? [{ label: "Accounts Payable (AP) Aging", data: report.apAging }] : []),
          ].map((block) => (
            <div key={block.label} className="rounded-xl border border-slate-200 bg-white overflow-hidden">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 bg-slate-50 px-4 py-2.5">
                <h3 className="text-xs font-extrabold uppercase tracking-wider text-[#0f2547]">{block.label}</h3>
                <div className="flex flex-wrap gap-3 font-mono text-[11px]">
                  <span>Cur: <b>{fmtIdr(block.data.buckets.current)}</b></span>
                  <span>1–30d: <b>{fmtIdr(block.data.buckets.d1_30)}</b></span>
                  <span>31–60d: <b>{fmtIdr(block.data.buckets.d31_60)}</b></span>
                  <span>61–90d: <b>{fmtIdr(block.data.buckets.d61_90)}</b></span>
                  <span className="text-rose-700">&gt;90d: <b>{fmtIdr(block.data.buckets.over90)}</b></span>
                </div>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="bg-slate-50/70 text-[10px] font-bold uppercase text-slate-500">
                    <tr>
                      <th className="px-3.5 py-2">Booking Ref</th>
                      <th className="px-3 py-2">Party</th>
                      <th className="px-3 py-2">Invoice</th>
                      <th className="px-3 py-2">Due</th>
                      <th className="px-3 py-2">Bucket</th>
                      <th className="px-3 py-2 text-right">Outstanding</th>
                      <th className="px-3 py-2 text-right">Open</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {block.data.rows.slice(0, 100).map((r) => (
                      <tr key={`${block.label}-${r.bookingId}`} className="hover:bg-slate-50">
                        <td className="px-3.5 py-2 font-mono font-bold text-[#0f2547]">{r.reference}</td>
                        <td className="px-3 py-2">{r.partyName}</td>
                        <td className="px-3 py-2 font-mono text-[11px]">{r.invoiceDate}</td>
                        <td className="px-3 py-2 font-mono text-[11px]">{r.dueDate}</td>
                        <td className="px-3 py-2 font-semibold">{r.bucket} ({r.daysOverdue}d)</td>
                        <td className="px-3 py-2 text-right font-mono tabular-nums font-bold">{fmtIdr(r.outstandingIdr)}</td>
                        <td className="px-3 py-2 text-right">
                          <button type="button" onClick={() => onOpenBooking(r.bookingId)} className="text-[11px] font-bold text-[#eb6c16] hover:underline">
                            View
                          </button>
                        </td>
                      </tr>
                    ))}
                    {block.data.rows.length === 0 && (
                      <tr><td colSpan={7} className="px-4 py-6 text-center text-slate-400">No open balances in this period.</td></tr>
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* CUSTOMER / AGENT / VENDOR PROFITABILITY */}
      {report && activeSection === "customers" && renderPartyTable(report.customerProfitability, "client", "Customer Profitability (Direct Clients)")}
      {report && activeSection === "agents" && renderPartyTable(report.agentProfitability, "client", "B2B Travel Agent Profitability")}
      {report && activeSection === "vendors" && renderPartyTable(report.vendorProfitability, "vendor", "Vendor / Supplier Profitability & Spend")}

      {/* BOOKING PROFITABILITY (Redacts HPP/Vendor/Margin when CUSTOMER_FACING) */}
      {report && activeSection === "bookings" && (
        <div className="rounded-xl border border-slate-200 bg-white overflow-hidden">
          <div className="flex items-center justify-between border-b border-slate-200 bg-slate-50 px-4 py-2.5">
            <h3 className="text-xs font-extrabold uppercase tracking-wider text-[#0f2547]">
              {isInternal ? "Booking Profitability & GL Status" : "Customer Booking Statement"}
            </h3>
            <span className="text-[11px] text-slate-500">{report.bookingProfitability.length} bookings</span>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50/70 text-[10px] font-bold uppercase text-slate-500">
                <tr>
                  <th className="px-3.5 py-2">Ref</th>
                  <th className="px-3 py-2">Date</th>
                  <th className="px-3 py-2">Service</th>
                  <th className="px-3 py-2">Client</th>
                  {isInternal && <th className="px-3 py-2">Vendor</th>}
                  <th className="px-3 py-2 text-right">Sell (IDR)</th>
                  {isInternal && <th className="px-3 py-2 text-right">HPP (IDR)</th>}
                  {isInternal && <th className="px-3 py-2 text-right">Gross Profit</th>}
                  <th className="px-3 py-2 text-right">AR Bal</th>
                  <th className="px-3 py-2 text-right">Drill-down</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {report.bookingProfitability.slice(0, 150).map((b) => (
                  <tr key={b.bookingId} className="hover:bg-slate-50">
                    <td className="px-3.5 py-2 font-mono font-bold text-[#0f2547]">{b.reference}</td>
                    <td className="px-3 py-2 font-mono text-[11px]">{b.invoiceDate}</td>
                    <td className="px-3 py-2">{b.service}</td>
                    <td className="px-3 py-2">{b.clientName}</td>
                    {isInternal && <td className="px-3 py-2 text-slate-600">{b.vendorName}</td>}
                    <td className="px-3 py-2 text-right font-mono tabular-nums">{fmtIdr(b.sellIdr)}</td>
                    {isInternal && <td className="px-3 py-2 text-right font-mono tabular-nums text-slate-600">{fmtIdr(b.hppIdr)}</td>}
                    {isInternal && <td className="px-3 py-2 text-right font-mono tabular-nums font-bold text-emerald-700">{fmtIdr(b.grossProfitIdr)}</td>}
                    <td className="px-3 py-2 text-right font-mono tabular-nums text-amber-700">{fmtIdr(b.arBalanceIdr)}</td>
                    <td className="px-3 py-2 text-right">
                      <button
                        type="button"
                        onClick={() => onOpenBooking(b.bookingId)}
                        className="inline-flex items-center gap-1 rounded border border-slate-200 px-2 py-0.5 text-[11px] font-bold text-[#0f2547] hover:bg-slate-100"
                      >
                        Open <ExternalLink size={10} />
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* HOTEL & VISA */}
      {report && activeSection === "hotel-visa" && report.hotelReport && report.visaReport && (
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
          <div className="rounded-xl border border-slate-200 bg-white overflow-hidden">
            <div className="flex items-center justify-between border-b border-slate-200 bg-slate-50 px-4 py-2.5">
              <h3 className="text-xs font-extrabold uppercase text-[#0f2547]">Hotel Performance</h3>
              <button type="button" onClick={() => onNavigate("/umrah")} className="text-[11px] font-bold text-[#eb6c16] hover:underline">
                Umrah Desk →
              </button>
            </div>
            <div className="grid grid-cols-3 gap-2 p-3 border-b border-slate-100 text-xs">
              <div><span className="text-slate-500">Stays:</span> <b>{report.hotelReport.staysTotal}</b></div>
              <div><span className="text-slate-500">Nights:</span> <b>{report.hotelReport.totalNights}</b></div>
              <div><span className="text-slate-500">Margin:</span> <b className="text-emerald-700">{fmtIdr(report.hotelReport.bookingMarginIdr)}</b></div>
            </div>
            <table className="w-full text-xs">
              <tbody className="divide-y divide-slate-100">
                {report.hotelReport.hotels.map((h) => (
                  <tr key={h.hotelId}>
                    <td className="px-3.5 py-2">
                      <div className="font-bold text-[#0f2547]">{h.name}</div>
                      <div className="text-[10px] text-slate-500">{h.city} · {h.staysCount} stays / {h.totalNights} nights</div>
                    </td>
                    <td className="px-3 py-2 text-right font-mono">{fmtIdr(h.revenueIdr)}</td>
                    <td className="px-3.5 py-2 text-right font-mono font-bold text-emerald-700">{fmtIdr(h.grossProfitIdr)}</td>
                  </tr>
                ))}
                {report.hotelReport.hotels.length === 0 && (
                  <tr><td colSpan={3} className="px-4 py-6 text-center text-slate-400">No hotel stays or bookings in range.</td></tr>
                )}
              </tbody>
            </table>
          </div>

          <div className="rounded-xl border border-slate-200 bg-white overflow-hidden">
            <div className="flex items-center justify-between border-b border-slate-200 bg-slate-50 px-4 py-2.5">
              <h3 className="text-xs font-extrabold uppercase text-[#0f2547]">Visa Performance</h3>
              <button type="button" onClick={() => onNavigate("/travel-docs")} className="text-[11px] font-bold text-[#eb6c16] hover:underline">
                Visa &amp; Docs →
              </button>
            </div>
            <div className="grid grid-cols-3 gap-2 p-3 border-b border-slate-100 text-xs">
              <div><span className="text-slate-500">Apps:</span> <b>{report.visaReport.applicationsTotal}</b></div>
              <div><span className="text-slate-500">Exp &lt;30d:</span> <b className="text-amber-700">{report.visaReport.expiringWithin30Days}</b></div>
              <div><span className="text-slate-500">Margin:</span> <b className="text-emerald-700">{fmtIdr(report.visaReport.marginTotalIdr)}</b></div>
            </div>
            <table className="w-full text-xs">
              <tbody className="divide-y divide-slate-100">
                {report.visaReport.byStatus.map((v) => (
                  <tr key={v.status}>
                    <td className="px-3.5 py-2 font-bold text-[#0f2547]">{v.status}</td>
                    <td className="px-3 py-2 text-right tabular-nums">{v.count} apps</td>
                    <td className="px-3.5 py-2 text-right font-mono font-bold text-emerald-700">{fmtIdr(v.marginIdr)}</td>
                  </tr>
                ))}
                {report.visaReport.byStatus.length === 0 && (
                  <tr><td colSpan={3} className="px-4 py-6 text-center text-slate-400">No visa applications in range.</td></tr>
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* OPERATIONAL PERFORMANCE */}
      {report && activeSection === "operations" && report.operations && (
        <div className="space-y-4">
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <KpiCard label="Umrah Groups" value={`${report.operations.totalGroups}`} sub={`${report.operations.completedGroups} completed`} tone="navy" />
            <KpiCard label="Total Passengers" value={`${report.operations.totalPassengers}`} sub="Manifest linked" tone="emerald" />
            <KpiCard label="Flights Handled" value={`${report.operations.flightsTotal}`} sub={`Arr: ${report.operations.arrivalsCount} · Dep: ${report.operations.departuresCount}`} tone="orange" />
            <KpiCard label="Bus Utilization" value={fmtPct(report.operations.busUtilizationPct)} sub={`${report.operations.busPaxAssigned} / ${report.operations.totalBusCapacity} seats`} tone="navy" />
            <KpiCard label="Ziarat Departures" value={`${report.operations.ziaratDeparturesTotal}`} sub={`${report.operations.ziaratPaxBooked} pax booked`} tone="orange" />
            <KpiCard label="Vouchers Issued" value={`${report.operations.vouchersIssued} / ${report.operations.vouchersTotal}`} tone="emerald" />
            <KpiCard label="Operational Cost" value={fmtIdr(report.operations.operationalCostIdr)} tone="rose" />
          </div>
          <div className="flex flex-wrap gap-2">
            <button type="button" onClick={() => onNavigate("/umrah")} className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-bold text-[#0f2547] hover:bg-slate-50">
              Open Umrah Operations →
            </button>
            <button type="button" onClick={() => onNavigate("/travel-docs")} className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-bold text-[#0f2547] hover:bg-slate-50">
              Open Ziarat &amp; Visa Docs →
            </button>
          </div>
        </div>
      )}

      {/* FX GAIN / LOSS */}
      {report && activeSection === "fx" && report.fxReport && (
        <div className="space-y-4">
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-4">
            <KpiCard label="Realized FX Gain (7110)" value={fmtIdr(report.fxReport.realizedGainIdr)} tone="emerald" />
            <KpiCard label="Realized FX Loss (7120)" value={fmtIdr(report.fxReport.realizedLossIdr)} tone="rose" />
            <KpiCard label="Unrealized FX Gain (7210)" value={fmtIdr(report.fxReport.unrealizedGainIdr)} tone="emerald" />
            <KpiCard label="Unrealized FX Loss (7220)" value={fmtIdr(report.fxReport.unrealizedLossIdr)} tone="rose" />
          </div>
          <div className="rounded-xl border border-slate-200 bg-white overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-slate-50 text-[10px] font-bold uppercase text-slate-500">
                  <tr>
                    <th className="px-3.5 py-2">Date</th>
                    <th className="px-3 py-2">Journal</th>
                    <th className="px-3 py-2">Account</th>
                    <th className="px-3 py-2">Type</th>
                    <th className="px-3 py-2">CCY</th>
                    <th className="px-3 py-2 text-right">Impact (IDR)</th>
                    <th className="px-3.5 py-2">Memo</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {report.fxReport.rows.map((r, i) => (
                    <tr key={`${r.journalEntryId}-${r.accountCode}-${i}`}>
                      <td className="px-3.5 py-2 font-mono">{r.entryDate}</td>
                      <td className="px-3 py-2 font-mono font-bold text-[#0f2547]">{r.journalNumber}</td>
                      <td className="px-3 py-2 font-mono">{r.accountCode}</td>
                      <td className="px-3 py-2 font-semibold">{r.kind}</td>
                      <td className="px-3 py-2 font-mono">{r.currency}</td>
                      <td className={`px-3 py-2 text-right font-mono font-bold ${r.signedImpactIdr >= 0 ? "text-emerald-700" : "text-rose-700"}`}>
                        {fmtIdr(r.signedImpactIdr)}
                      </td>
                      <td className="px-3.5 py-2 text-slate-600">{r.description}</td>
                    </tr>
                  ))}
                  {report.fxReport.rows.length === 0 && (
                    <tr><td colSpan={7} className="px-4 py-6 text-center text-slate-400">No posted FX gain/loss entries in selected range.</td></tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* REMITTANCE REPORT */}
      {report && activeSection === "remittance" && report.remittanceReport && (
        <div className="space-y-4">
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-4">
            <KpiCard label="Transfers" value={`${report.remittanceReport.transfersCount}`} sub={`Pending: ${report.remittanceReport.pendingCount} · Done: ${report.remittanceReport.completedCount}`} tone="navy" />
            <KpiCard label="Gross Sent (IDR)" value={fmtIdr(report.remittanceReport.grossSentIdr)} tone="orange" />
            <KpiCard label="Requested SAR" value={`SAR ${report.remittanceReport.totalRequestedSar.toLocaleString("en-US")}`} tone="navy" />
            <KpiCard label="Total Admin Fees" value={fmtIdr(report.remittanceReport.totalAdminFeeIdr)} tone="rose" />
          </div>
          <div className="rounded-xl border border-slate-200 bg-white overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-slate-50 text-[10px] font-bold uppercase text-slate-500">
                  <tr>
                    <th className="px-3.5 py-2">Date</th>
                    <th className="px-3 py-2">Payment</th>
                    <th className="px-3 py-2">Provider</th>
                    <th className="px-3 py-2">Vendor</th>
                    <th className="px-3 py-2">Status</th>
                    <th className="px-3 py-2 text-right">Gross IDR</th>
                    <th className="px-3 py-2 text-right">SAR</th>
                    <th className="px-3 py-2 text-right">Admin Fee</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {report.remittanceReport.rows.map((r) => (
                    <tr key={r.transferId}>
                      <td className="px-3.5 py-2 font-mono">{r.sentDate}</td>
                      <td className="px-3 py-2 font-mono font-bold text-[#0f2547]">{r.paymentNumber}</td>
                      <td className="px-3 py-2">{r.providerName}</td>
                      <td className="px-3 py-2">{r.vendorName}</td>
                      <td className="px-3 py-2 font-semibold">{r.status}</td>
                      <td className="px-3 py-2 text-right font-mono">{fmtIdr(r.grossSentIdr)}</td>
                      <td className="px-3 py-2 text-right font-mono">{r.requestedSar.toLocaleString("en-US")}</td>
                      <td className="px-3 py-2 text-right font-mono text-rose-700">{fmtIdr(r.adminFeeIdr)}</td>
                    </tr>
                  ))}
                  {report.remittanceReport.rows.length === 0 && (
                    <tr><td colSpan={8} className="px-4 py-6 text-center text-slate-400">No remittance transfers in selected range.</td></tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
