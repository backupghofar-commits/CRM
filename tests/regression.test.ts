import assert from "node:assert/strict";
import test from "node:test";
import {
  buildActualPaymentTenorSnapshot,
  computeActualCashTenorSummary,
  computeBookingAverageTransactionRate,
  computeBookingSideProgress,
  computeDurationDays,
  computeTenorSchedule,
  convertPaymentToOriginCurrency,
  evaluateVendorPayoutGuard,
  extractPaymentTenorFromBooking,
  formatPaymentPct,
  isRemittanceAdminFeePayment,
  parseEncodedServiceSpecString,
  resolveBookingOriginRate,
  resolveBookingSpecProfile,
} from "../src/lib/calc.ts";
import { computeStatementData } from "../src/components/statement-template.tsx";
import { getCompanyFullBackup, getSettings, isBrandingAssetRef } from "../src/lib/finance.ts";
import { getBookingTemporalInfo } from "../src/components/booking-helpers.tsx";
import {
  evaluateBookingDocCompliance,
  summarizeDashboardDocAlerts,
} from "../src/lib/doc-alerts.ts";
import {
  resolveGlobalDateRange,
  isDateInRange,
  doesBookingOverlapRange,
  shiftYmd,
  normalizeBookingStatus,
  matchesBookingStatus,
  getBookingStatusOptions,
  getBookingStatusBadgeTone,
} from "../src/lib/date-range.ts";
import {
  DEFAULT_PRINT_SETTINGS,
  getMarginMetrics,
  getPaperDimensionsMm,
  getPrintableMaxWidthPx,
} from "../src/lib/print-layout.ts";
import {
  sanitizeSpreadsheetCell,
  sanitizeExportFilename,
  buildCsvContent,
  buildExcelXmlContent,
} from "../src/lib/table-export.ts";
import {
  allocateTenorMilestones,
  buildClFromBooking,
  buildInvoiceFromBooking,
  buildInvoiceLinesFromBooking,
  buildReceiptFromBookingOrPayment,
  computeBookingFinancialSummary,
  computeInvoiceTotals,
  normalizeInvoiceCurrency,
} from "../src/lib/invoice.ts";
import {
  DEFAULT_HOTEL_MASTER,
  normalizeHotelCity,
  parseHotelMasterUploadText,
  sanitizeHotelMasterList,
} from "../src/lib/hotel-master.ts";
import {
  buildMasterBookingExportFile,
  buildMasterScanAuditCsv,
  parseMasterUploadBuffer,
  planMasterBookingImport,
  safeSpreadsheetString,
} from "../src/lib/master-booking-transfer.ts";
import { db, pool } from "../src/db/index.ts";
import {
  bookings as bookingsTable,
  documents as documentsTable,
  parties as partiesTable,
  payments as paymentsTable,
  remittanceTransfers as remittanceTransfersTable,
} from "../src/db/schema.ts";
import { eq, inArray } from "drizzle-orm";

test.after(async () => {
  await pool.end();
});

test("C-02: evaluateVendorPayoutGuard blocks payout when client receipts are only PENDING_APPROVAL", () => {
  const result = evaluateVendorPayoutGuard({
    bookingPayments: [
      {
        direction: "in",
        currency: "SAR",
        amount: 5000,
        actualRate: 4650,
        baseAmount: 23250000,
        approvalStatus: "PENDING_APPROVAL",
      },
    ],
    sellCurrency: "SAR",
    costCurrency: "SAR",
    payoutAmount: 1000,
    payoutRate: 4650,
  });

  assert.equal(result.allowed, false);
  assert.equal(result.approvedIn, 0);
  assert.equal(result.pendingIn, 5000);
  assert.match(result.reason ?? "", /PENDING_APPROVAL/);
});

test("C-02: evaluateVendorPayoutGuard enforces same-currency bounds accurately", () => {
  const allowedRes = evaluateVendorPayoutGuard({
    bookingPayments: [
      {
        direction: "in",
        currency: "SAR",
        amount: 3000,
        actualRate: 4650,
        baseAmount: 13950000,
        approvalStatus: "APPROVED",
      },
      {
        direction: "out",
        currency: "SAR",
        amount: 1000,
        actualRate: 4650,
        baseAmount: 4650000,
        approvalStatus: "APPROVED",
      },
    ],
    sellCurrency: "SAR",
    costCurrency: "SAR",
    payoutAmount: 2000,
    payoutRate: 4650,
  });

  assert.equal(allowedRes.allowed, true);
  assert.equal(allowedRes.mode, "SAME_CURRENCY");
  assert.equal(allowedRes.availableBalance, 2000);

  const blockedRes = evaluateVendorPayoutGuard({
    bookingPayments: [
      {
        direction: "in",
        currency: "SAR",
        amount: 3000,
        actualRate: 4650,
        baseAmount: 13950000,
        approvalStatus: "APPROVED",
      },
    ],
    sellCurrency: "SAR",
    costCurrency: "SAR",
    payoutAmount: 3001,
    payoutRate: 4650,
  });

  assert.equal(blockedRes.allowed, false);
  assert.equal(blockedRes.mode, "SAME_CURRENCY");
});

test("C-02: evaluateVendorPayoutGuard normalizes cross-currency receipts/payouts to base IDR", () => {
  // Client pays IDR 4,650,000 (equivalent to SAR 1,000 @ 4,650)
  const validCrossCurrency = evaluateVendorPayoutGuard({
    bookingPayments: [
      {
        direction: "in",
        currency: "IDR",
        amount: 4650000,
        actualRate: 1,
        baseAmount: 4650000,
        approvalStatus: "APPROVED",
      },
    ],
    sellCurrency: "IDR",
    costCurrency: "SAR",
    payoutAmount: 1000,
    payoutRate: 4650,
  });

  assert.equal(validCrossCurrency.allowed, true);
  assert.equal(validCrossCurrency.mode, "BASE_IDR");
  assert.equal(validCrossCurrency.unitLabel, "IDR");
  assert.equal(validCrossCurrency.approvedIn, 4650000);
  assert.equal(validCrossCurrency.projectedOut, 4650000);

  const overCrossCurrency = evaluateVendorPayoutGuard({
    bookingPayments: [
      {
        direction: "in",
        currency: "IDR",
        amount: 4650000,
        actualRate: 1,
        baseAmount: 4650000,
        approvalStatus: "APPROVED",
      },
    ],
    sellCurrency: "IDR",
    costCurrency: "SAR",
    payoutAmount: 1500,
    payoutRate: 4650,
  });

  assert.equal(overCrossCurrency.allowed, false);
  assert.equal(overCrossCurrency.mode, "BASE_IDR");
  assert.equal(overCrossCurrency.projectedOut, 6975000);
});

test("H-03: computeStatementData normalizes mixed currencies to IDR and keeps single currency native", () => {
  const parties = [
    { id: 1, name: "PT Agent A", kind: "client", code: "AG-1", status: "Active", email: null, phone: null, address: null, city: null, country: null, website: null, taxNumber: null, picName: null, picRole: null, picPhone: null, picEmail: null, billingAddress: null, paymentTerms: 14, preferredCurrency: "SAR", bankName: null, bankAccountName: null, bankAccountNumber: null },
  ];

  const sarOnlyBookings = [
    { id: 10, reference: "BK-SAR-1", service: "Hotel", description: "Hotel Makkah", clientId: 1, vendorId: null, currency: "SAR", clientCurrency: "SAR", vendorCurrency: "SAR", sell: "1000", hpp: "800", serviceDetails: null, invoiceDate: "2026-08-01", status: "Active" },
  ];

  const singleResult = computeStatementData({
    bookings: sarOnlyBookings,
    payments: [],
    parties,
    filters: {
      tab: "Client",
      partyId: "all",
      serviceKey: "ALL",
      bookingId: "all",
      paymentStatus: "ALL",
      datePreset: "ALL",
      dateFrom: "2026-08-01",
      dateTo: "2026-08-31",
      transactionKind: "ALL",
    },
  });

  assert.equal(singleResult.summary.hasMixedCurrencies, false);
  assert.equal(singleResult.summary.primaryCurrency, "SAR");
  assert.equal(singleResult.summary.totalDebit, 1000);

  const mixedBookings = [
    ...sarOnlyBookings,
    { id: 11, reference: "BK-USD-1", service: "Visa", description: "Visa Umrah", clientId: 1, vendorId: null, currency: "USD", clientCurrency: "USD", vendorCurrency: "USD", sell: "100", hpp: "80", serviceDetails: null, invoiceDate: "2026-08-02", status: "Active" },
  ];

  const mixedResult = computeStatementData({
    bookings: mixedBookings,
    payments: [],
    parties,
    filters: {
      tab: "Client",
      partyId: "all",
      serviceKey: "ALL",
      bookingId: "all",
      paymentStatus: "ALL",
      datePreset: "ALL",
      dateFrom: "2026-08-01",
      dateTo: "2026-08-31",
      transactionKind: "ALL",
    },
  });

  assert.equal(mixedResult.summary.hasMixedCurrencies, true);
  assert.equal(mixedResult.summary.primaryCurrency, "IDR");
  assert.equal(mixedResult.summary.totalDebit, mixedResult.summary.totalDebitIdr);
  assert.ok(mixedResult.summary.totalDebit > 1100, "Mixed currencies must normalize to IDR rather than adding raw 1000 + 100");
});

test("C-03: getCompanyFullBackup includes core ERP, documents, and all HHR tables", async () => {
  const backup = (await getCompanyFullBackup()) as Record<string, unknown>;
  assert.equal(backup.backupVersion, 2);
  const expectedKeys = [
    "settings",
    "parties",
    "accounts",
    "bookings",
    "payments",
    "remittances",
    "remittanceTransfers",
    "documents",
    "hhrBookings",
    "hhrPassengers",
    "hhrTickets",
    "hhrSourceDocuments",
    "hhrQrAssets",
    "hhrReconciliations",
    "hhrReconciliationLog",
    "hhrOcrResults",
    "hhrScanLog",
    "hhrAuditLog",
  ];
  for (const key of expectedKeys) {
    assert.ok(Array.isArray(backup[key]), `Expected array property ${key} in backup export`);
  }
});

test("Live Server API regression checks (health, workspace, backup, payout guard, status guard, atomic batch-edit)", async () => {
  const baseUrl = "http://127.0.0.1:3000";

  const healthRes = await fetch(`${baseUrl}/api/health`);
  assert.equal(healthRes.status, 200);
  const health = (await healthRes.json()) as { ok: boolean };
  assert.equal(health.ok, true);

  const wsRes = await fetch(`${baseUrl}/api/workspace`);
  assert.equal(wsRes.status, 200);
  const ws = (await wsRes.json()) as {
    bookings: Array<{ id: number; reference: string; vendorId: number | null; clientId: number | null; sell: string; hpp: string }>;
    payments: Array<{ id: number; direction: string; bookingId: number | null; approvalStatus: string }>;
    accounts: Array<{ id: number; type: string }>;
  };
  assert.ok(Array.isArray(ws.bookings) && ws.bookings.length > 0);
  assert.ok(Array.isArray(ws.payments) && ws.payments.length > 0);

  const backupRes = await fetch(`${baseUrl}/api/settings/backup`);
  assert.equal(backupRes.status, 200);
  const backupJson = (await backupRes.json()) as Record<string, unknown>;
  assert.equal(backupJson.backupVersion, 2);
  assert.ok(Array.isArray(backupJson.documents));
  assert.ok(Array.isArray(backupJson.hhrTickets));

  // Guard: marking client receipt ('in') as SENT_TO_VENDOR must return 400
  const inPayment = ws.payments.find((p) => p.direction === "in");
  if (inPayment) {
    const patchRes = await fetch(`${baseUrl}/api/payments`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id: inPayment.id, approvalStatus: "SENT_TO_VENDOR" }),
    });
    assert.equal(patchRes.status, 400);
  }

  // Guard: excessive outbound vendor payout must return 400
  const sampleBooking = ws.bookings.find((b) => b.vendorId);
  const assetAcc = ws.accounts.find((a) => a.type === "ASSET");
  if (sampleBooking && assetAcc) {
    const payOutRes = await fetch(`${baseUrl}/api/payments`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        direction: "out",
        transactionDate: "2026-08-01",
        partyId: sampleBooking.vendorId,
        bookingId: sampleBooking.id,
        description: "Regression test over-payout",
        currency: "SAR",
        amount: 999999999,
        actualRate: 4650,
        method: "Bank Transfer",
        accountId: assetAcc.id,
      }),
    });
    assert.equal(payOutRes.status, 400);
  }

  // Guard: H-07 atomic HHR batch-edit rolls back cleanly if a nonexistent ticketId is included
  const listRes = await fetch(`${baseUrl}/api/hhr/tickets`);
  assert.equal(listRes.status, 200);
  const listJson = (await listRes.json()) as { tickets?: Array<{ id: number; passengerName: string | null }> };
  const firstTicket = listJson.tickets?.[0];
  if (firstTicket) {
    const originalName = firstTicket.passengerName;
    const batchRes = await fetch(`${baseUrl}/api/hhr/tickets/batch-edit`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        updates: [
          { ticketId: firstTicket.id, passengerName: "SHOULD ROLLBACK NAME" },
          { ticketId: 99999999, passengerName: "NONEXISTENT" },
        ],
      }),
    });
    assert.ok(batchRes.status >= 400 && batchRes.status < 500, `Expected 4xx on batch-edit with missing ticketId, got ${batchRes.status}`);

    // Confirm first ticket was rolled back to originalName
    const verifyRes = await fetch(`${baseUrl}/api/hhr/tickets`);
    const verifyJson = (await verifyRes.json()) as { tickets?: Array<{ id: number; passengerName: string | null }> };
    const reloaded = verifyJson.tickets?.find((t) => t.id === firstTicket.id);
    assert.equal(reloaded?.passengerName, originalName);
  }
});

test("PERF: getSettings assetMode='url' avoids inline base64 data URLs and preserves asset ref matching", async () => {
  assert.equal(isBrandingAssetRef("/api/settings/asset/logo?v=abc123", "logo"), true);
  assert.equal(isBrandingAssetRef("/api/settings/asset/logo?v=abc123", "stamp"), false);
  assert.equal(isBrandingAssetRef("data:image/png;base64,AAA", "logo"), false);

  const [urlSettings, dataSettings] = await Promise.all([
    getSettings({ assetMode: "url" }),
    getSettings({ assetMode: "data" }),
  ]);

  const kinds = [
    ["logo", urlSettings.companyProfile.logoData, dataSettings.companyProfile.logoData],
    ["favicon", urlSettings.companyProfile.faviconData, dataSettings.companyProfile.faviconData],
    ["stamp", urlSettings.companyProfile.stampData, dataSettings.companyProfile.stampData],
    ["signature", urlSettings.companyProfile.signatureData, dataSettings.companyProfile.signatureData],
  ] as const;

  for (const [kind, urlVal, rawVal] of kinds) {
    if (rawVal) {
      assert.equal(isBrandingAssetRef(urlVal, kind), true, `Expected URL asset ref for ${kind}`);
      assert.equal(urlVal?.startsWith("data:"), false, `Expected no inline base64 for ${kind} in url mode`);
    } else {
      assert.equal(urlVal, "");
    }
  }
});

test("PERF: Live Server branding asset ETag/304, private no-store API headers, and /api/documents pagination/detail split", async () => {
  const baseUrl = "http://127.0.0.1:3000";

  const wsRes = await fetch(`${baseUrl}/api/workspace`);
  assert.equal(wsRes.status, 200);
  assert.match(wsRes.headers.get("cache-control") ?? "", /no-store/);
  const ws = (await wsRes.json()) as {
    settings: { companyProfile: { logoData?: string; stampData?: string; signatureData?: string; faviconData?: string } };
  };
  for (const val of [
    ws.settings.companyProfile.logoData,
    ws.settings.companyProfile.stampData,
    ws.settings.companyProfile.signatureData,
    ws.settings.companyProfile.faviconData,
  ]) {
    assert.equal(Boolean(val && val.startsWith("data:")), false, "Workspace payload must not inline base64 images");
  }

  const badAssetRes = await fetch(`${baseUrl}/api/settings/asset/invalid-kind`);
  assert.equal(badAssetRes.status, 404);

  const logoUrl = ws.settings.companyProfile.logoData;
  if (logoUrl && logoUrl.startsWith("/api/settings/asset/")) {
    const assetRes = await fetch(`${baseUrl}${logoUrl}`);
    assert.equal(assetRes.status, 200);
    assert.match(assetRes.headers.get("content-type") ?? "", /^image\//);
    const etag = assetRes.headers.get("etag");
    assert.ok(etag, "Expected ETag header on branding asset");

    const notModifiedRes = await fetch(`${baseUrl}${logoUrl}`, {
      headers: { "If-None-Match": etag },
    });
    assert.equal(notModifiedRes.status, 304);
  }

  const badDocRes = await fetch(`${baseUrl}/api/documents/not-a-number`);
  assert.equal(badDocRes.status, 400);

  const docsRes = await fetch(`${baseUrl}/api/documents?page=1&pageSize=10`);
  assert.equal(docsRes.status, 200);
  const docsJson = (await docsRes.json()) as {
    documents: Array<{ id: number; invoiceData: string | null; hasInvoiceData?: boolean }>;
    total: number;
  };
  assert.ok(Array.isArray(docsJson.documents));
  for (const doc of docsJson.documents) {
    assert.equal(doc.invoiceData, null, "Paginated /api/documents list must omit heavy invoiceData blobs");
  }

  const withSnapshot = docsJson.documents.find((d) => d.hasInvoiceData);
  if (withSnapshot) {
    const detailRes = await fetch(`${baseUrl}/api/documents/${withSnapshot.id}`);
    assert.equal(detailRes.status, 200);
    const detailJson = (await detailRes.json()) as { document: { id: number; invoiceData: string | null } };
    assert.equal(detailJson.document.id, withSnapshot.id);
    assert.ok(typeof detailJson.document.invoiceData === "string" && detailJson.document.invoiceData.length > 0);
  }
});

test("Global Date Range: resolveGlobalDateRange handles all presets, month/year rollovers, and swapped custom bounds", () => {
  const ref = "2026-11-24"; // Tuesday

  const all = resolveGlobalDateRange("ALL", null, null, ref);
  assert.equal(all.preset, "ALL");
  assert.equal(all.from, null);
  assert.equal(all.to, null);
  assert.equal(all.isFiltered, false);

  const todayRange = resolveGlobalDateRange("TODAY", null, null, ref);
  assert.equal(todayRange.from, "2026-11-24");
  assert.equal(todayRange.to, "2026-11-24");
  assert.equal(todayRange.isFiltered, true);

  const weekRange = resolveGlobalDateRange("THIS_WEEK", null, null, ref);
  assert.equal(weekRange.from, "2026-11-23"); // Monday
  assert.equal(weekRange.to, "2026-11-29"); // Sunday

  const next7 = resolveGlobalDateRange("NEXT_7_DAYS", null, null, ref);
  assert.equal(next7.from, "2026-11-24");
  assert.equal(next7.to, "2026-12-01"); // Month rollover

  const thisMonth = resolveGlobalDateRange("THIS_MONTH", null, null, ref);
  assert.equal(thisMonth.from, "2026-11-01");
  assert.equal(thisMonth.to, "2026-11-30");

  const last30 = resolveGlobalDateRange("LAST_30_DAYS", null, null, ref);
  assert.equal(last30.from, "2026-10-25");
  assert.equal(last30.to, "2026-11-24");

  const swappedCustom = resolveGlobalDateRange("CUSTOM", "2026-11-20", "2026-11-05", ref);
  assert.equal(swappedCustom.from, "2026-11-05");
  assert.equal(swappedCustom.to, "2026-11-20");
  assert.equal(swappedCustom.isFiltered, true);

  assert.equal(shiftYmd("2026-01-01", -1), "2025-12-31");
});

test("Global Date Range: isDateInRange and doesBookingOverlapRange filter transactions and multi-day bookings accurately", () => {
  const novRange = resolveGlobalDateRange("THIS_MONTH", null, null, "2026-11-24");
  assert.equal(isDateInRange("2026-11-01", novRange), true);
  assert.equal(isDateInRange("2026-11-30", novRange), true);
  assert.equal(isDateInRange("2026-10-31", novRange), false);
  assert.equal(isDateInRange("2026-12-01", novRange), false);
  assert.equal(isDateInRange(null, novRange), false);

  const allRange = resolveGlobalDateRange("ALL", null, null, "2026-11-24");
  assert.equal(isDateInRange("2025-01-01", allRange), true);
  assert.equal(doesBookingOverlapRange("2025-01-01", "2025-01-05", allRange), true);

  // Booking starts in Oct and ends in Nov -> overlaps November
  assert.equal(doesBookingOverlapRange("2026-10-28", "2026-11-03", novRange), true);
  // Booking spans across entire November -> overlaps November
  assert.equal(doesBookingOverlapRange("2026-10-15", "2026-12-05", novRange), true);
  // Booking strictly before/after -> does not overlap
  assert.equal(doesBookingOverlapRange("2026-10-01", "2026-10-31", novRange), false);
  assert.equal(doesBookingOverlapRange("2026-12-01", "2026-12-10", novRange), false);
});

test("Dashboard Booking Status Filter: matchesBookingStatus and getBookingStatusOptions react accurately to global date range", () => {
  assert.equal(normalizeBookingStatus(" confirmed "), "Confirmed");
  assert.equal(normalizeBookingStatus("Dibatalkan"), "Cancelled");
  assert.equal(normalizeBookingStatus("Selesai"), "Completed");
  assert.equal(matchesBookingStatus("Confirmed", "ALL"), true);
  assert.equal(matchesBookingStatus("Pending", "pending"), true);
  assert.equal(matchesBookingStatus("Dibatalkan", "Cancelled"), true);
  assert.equal(matchesBookingStatus("Pending", "Confirmed"), false);

  assert.equal(getBookingStatusBadgeTone("Confirmed"), "success");
  assert.equal(getBookingStatusBadgeTone("Pending"), "warning");
  assert.equal(getBookingStatusBadgeTone("Cancelled"), "danger");
  assert.equal(getBookingStatusBadgeTone("Expired"), "neutral");

  const sampleBookings = [
    { id: 1, invoiceDate: "2026-10-12", status: "Confirmed" },
    { id: 2, invoiceDate: "2026-11-05", status: "Pending" },
    { id: 3, invoiceDate: "2026-11-12", status: "Confirmed" },
    { id: 4, invoiceDate: "2026-11-18", status: "Cancelled" },
    { id: 5, invoiceDate: "2026-11-20", status: "In progress" },
  ];

  // Unfiltered ALL range
  const allOptions = getBookingStatusOptions(sampleBookings);
  assert.equal(allOptions.find((o) => o.value === "ALL")?.count, 5);
  assert.equal(allOptions.find((o) => o.value === "Confirmed")?.count, 2);
  assert.equal(allOptions.find((o) => o.value === "Pending")?.count, 1);
  assert.equal(allOptions.find((o) => o.value === "Cancelled")?.count, 1);

  // Scoped to November 2026 global date range
  const novRange = resolveGlobalDateRange("THIS_MONTH", null, null, "2026-11-24");
  const novBookings = sampleBookings.filter((b) => doesBookingOverlapRange(b.invoiceDate, b.invoiceDate, novRange));
  const novOptions = getBookingStatusOptions(novBookings, "On Hold");
  assert.equal(novOptions.find((o) => o.value === "ALL")?.count, 4);
  assert.equal(novOptions.find((o) => o.value === "Confirmed")?.count, 1);
  assert.equal(novOptions.find((o) => o.value === "Cancelled")?.count, 1);
  assert.equal(novOptions.find((o) => o.value === "On Hold")?.count, 0);

  // Filtering intersection: November + Cancelled
  const novCancelled = novBookings.filter((b) => matchesBookingStatus(b.status, "Cancelled"));
  assert.equal(novCancelled.length, 1);
  assert.equal(novCancelled[0].id, 4);
});

test("Print & Export Settings: paper dimensions, margin presets, and printable width calculations", () => {
  assert.equal(DEFAULT_PRINT_SETTINGS.paperSize, "A4");
  assert.equal(DEFAULT_PRINT_SETTINGS.marginPreset, "minimal");
  assert.equal(DEFAULT_PRINT_SETTINGS.scaleMode, "auto");

  const a4Portrait = getPaperDimensionsMm("A4", "portrait");
  assert.deepEqual(a4Portrait, { widthMm: 210, heightMm: 297, cssName: "A4", label: "A4 (210 × 297 mm)" });

  const a4Landscape = getPaperDimensionsMm("A4", "landscape");
  assert.deepEqual(a4Landscape, { widthMm: 297, heightMm: 210, cssName: "A4", label: "A4 (210 × 297 mm)" });

  const letterPortrait = getPaperDimensionsMm("LETTER", "portrait");
  assert.equal(letterPortrait.widthMm, 215.9);
  assert.equal(letterPortrait.heightMm, 279.4);

  const legalLandscape = getPaperDimensionsMm("LEGAL", "landscape");
  assert.equal(legalLandscape.widthMm, 355.6);
  assert.equal(legalLandscape.heightMm, 215.9);

  const minimal = getMarginMetrics("minimal");
  const compact = getMarginMetrics("compact");
  const standard = getMarginMetrics("standard");
  assert.ok(minimal.horizontalMm < compact.horizontalMm && compact.horizontalMm < standard.horizontalMm);

  const portraitMinimalPx = getPrintableMaxWidthPx("A4", "portrait", "minimal");
  const portraitStandardPx = getPrintableMaxWidthPx("A4", "portrait", "standard");
  const landscapeCompactPx = getPrintableMaxWidthPx("A4", "landscape", "compact");
  assert.ok(portraitMinimalPx > portraitStandardPx);
  assert.ok(landscapeCompactPx > portraitMinimalPx);
});

test("Batch Booking & HHR Operations: edit, archive/restore, delete guard, and hideFare PDF export", async () => {
  assert.equal(normalizeBookingStatus("archived"), "Archived");
  assert.equal(normalizeBookingStatus("diarsipkan"), "Archived");
  assert.equal(getBookingStatusBadgeTone("Archived"), "neutral");

  const baseUrl = "http://127.0.0.1:3000";
  const wsRes = await fetch(`${baseUrl}/api/workspace`);
  assert.equal(wsRes.status, 200);
  const ws = (await wsRes.json()) as {
    parties: Array<{ id: number; kind: string }>;
    bookings: Array<{ id: number; reference: string }>;
    payments: Array<{ id: number; bookingId: number | null }>;
  };

  const client = ws.parties.find((p) => p.kind === "client");
  const vendor = ws.parties.find((p) => p.kind === "vendor");
  assert.ok(client && vendor, "Expected at least one client and vendor party in workspace");

  // 1. Delete guard: booking with linked payments must return 409 Conflict
  const linkedPayment = ws.payments.find((p) => p.bookingId != null);
  if (linkedPayment?.bookingId) {
    const blockedDel = await fetch(`${baseUrl}/api/bookings/batch-delete`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ bookingIds: [linkedPayment.bookingId] }),
    });
    assert.equal(blockedDel.status, 409);
  }

  // 2. Create temporary booking -> batch-edit -> batch-archive -> restore -> batch-delete
  const createRes = await fetch(`${baseUrl}/api/bookings`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      service: "Ticket",
      description: `Temporary batch regression booking ${Date.now()}`,
      clientId: client.id,
      vendorId: vendor.id,
      clientCurrency: "SAR",
      vendorCurrency: "SAR",
      sellRate: 500,
      costRate: 400,
      quantities: { pax: 1 },
      invoiceDate: "2026-11-25",
    }),
  });
  assert.equal(createRes.status, 201);
  const createdJson = (await createRes.json()) as { booking: { id: number; status: string } };
  const tempId = createdJson.booking.id;

  try {
    // Batch Edit
    const editRes = await fetch(`${baseUrl}/api/bookings/batch-edit`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        bookingIds: [tempId],
        status: "Pending",
        description: "Updated batch regression booking",
      }),
    });
    assert.equal(editRes.status, 200);
    const editJson = (await editRes.json()) as { bookings: Array<{ id: number; status: string; description: string }> };
    assert.equal(editJson.bookings[0].status, "Pending");
    assert.equal(editJson.bookings[0].description, "Updated batch regression booking");

    // Batch Archive
    const archRes = await fetch(`${baseUrl}/api/bookings/batch-archive`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ bookingIds: [tempId], archived: true }),
    });
    assert.equal(archRes.status, 200);
    const archJson = (await archRes.json()) as { bookings: Array<{ id: number; status: string }> };
    assert.equal(archJson.bookings[0].status, "Archived");

    // Batch Restore (should restore previous "Pending" status)
    const unarchRes = await fetch(`${baseUrl}/api/bookings/batch-archive`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ bookingIds: [tempId], archived: false }),
    });
    assert.equal(unarchRes.status, 200);
    const unarchJson = (await unarchRes.json()) as { bookings: Array<{ id: number; status: string }> };
    assert.equal(unarchJson.bookings[0].status, "Pending");
  } finally {
    // Batch Delete cleanup
    const delRes = await fetch(`${baseUrl}/api/bookings/batch-delete`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ bookingIds: [tempId] }),
    });
    assert.equal(delRes.status, 200);
  }

  // 3. HHR Batch Delete validation & Batch Archive + hideFare Batch PDF
  const emptyHhrDel = await fetch(`${baseUrl}/api/hhr/tickets/batch-delete`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ ticketIds: [] }),
  });
  assert.equal(emptyHhrDel.status, 400);

  const hhrListRes = await fetch(`${baseUrl}/api/hhr/tickets`);
  assert.equal(hhrListRes.status, 200);
  const hhrList = (await hhrListRes.json()) as { tickets?: Array<{ id: number; status: string }> };
  const firstTicket = hhrList.tickets?.[0];
  if (firstTicket) {
    const hhrArch = await fetch(`${baseUrl}/api/hhr/tickets/batch-archive`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ ticketIds: [firstTicket.id], archived: true }),
    });
    assert.equal(hhrArch.status, 200);
    const hhrRestore = await fetch(`${baseUrl}/api/hhr/tickets/batch-archive`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ ticketIds: [firstTicket.id], archived: false }),
    });
    assert.equal(hhrRestore.status, 200);

    const pdfRes = await fetch(`${baseUrl}/api/hhr/tickets/batch-pdf`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ ticketIds: [firstTicket.id], hideFare: true }),
    });
    assert.equal(pdfRes.status, 200);
    assert.match(pdfRes.headers.get("content-type") ?? "", /application\/pdf/);
    const pdfBytes = new Uint8Array(await pdfRes.arrayBuffer());
    assert.ok(pdfBytes.byteLength > 200);
  }
});

test("Table Export Utility: CSV & Excel XML generation, formula neutralization, and filename/sheet sanitization", () => {
  assert.deepEqual(sanitizeSpreadsheetCell(4500), { kind: "Number", raw: 4500 });
  assert.deepEqual(sanitizeSpreadsheetCell(null), { kind: "String", raw: "" });
  assert.deepEqual(sanitizeSpreadsheetCell(true), { kind: "String", raw: "TRUE" });
  assert.deepEqual(sanitizeSpreadsheetCell("=SUM(A1:A5)"), { kind: "String", raw: "'=SUM(A1:A5)" });
  assert.deepEqual(sanitizeSpreadsheetCell("+cmd|' /C calc'!A0"), { kind: "String", raw: "'+cmd|' /C calc'!A0" });
  assert.deepEqual(sanitizeSpreadsheetCell("@evil"), { kind: "String", raw: "'@evil" });
  assert.equal(sanitizeExportFilename('Bookings / Nov:2026*? "Batch"'), "Bookings-Nov-2026-Batch-");

  const payload = {
    filename: "tamima-test-export",
    sheetName: "Sheet:[Very/Long*Name?Test]_1234567890",
    title: "Laporan Test & Audit <2026>",
    subtitle: "2 baris terfilter",
    headers: ["Referensi", "Client, Agen", "Nilai", "Formula Input"],
    rows: [
      ["INV-001", 'PT "Amanah" Travel', 1250000, "=1+1"],
      ["INV-002", "Baris\nBaru", 500, "Normal"],
    ],
  };

  const csv = buildCsvContent(payload);
  assert.ok(csv.startsWith("\uFEFF"));
  assert.match(csv, /^﻿Referensi,"Client, Agen",Nilai,Formula Input\r\n/);
  assert.ok(csv.includes('"PT ""Amanah"" Travel"'));
  assert.ok(csv.includes("'=1+1"));
  assert.ok(csv.includes('"Baris\nBaru"'));

  const xml = buildExcelXmlContent(payload);
  assert.ok(xml.includes('<?mso-application progid="Excel.Sheet"?>'));
  assert.ok(xml.includes("Laporan Test &amp; Audit &lt;2026&gt;"));
  assert.ok(xml.includes('<Data ss:Type="Number">1250000</Data>'));
  assert.ok(xml.includes('<Data ss:Type="String">&apos;=1+1</Data>'));
  const sheetMatch = xml.match(/<Worksheet ss:Name="([^"]+)"/);
  assert.ok(sheetMatch);
  assert.ok(sheetMatch[1].length <= 31);
  assert.equal(/[:\\/?*[\]]/.test(sheetMatch[1]), false);
});

test("Booking Document Integration: Invoice (IDR & SAR), Confirmation Letter, Cash Receipt, and Tenor Milestones stay 100% in sync", () => {
  const company = {
    companyName: "Tamima Tour & Travel",
    legalName: "PT Tamima Sejahtera",
    city: "Surabaya",
    bankName: "Bank Syariah Indonesia",
    bankAccountNumber: "7778889990",
    bankAccountName: "PT Tamima Sejahtera",
  };
  const client = {
    id: 11,
    name: "KBIH Al-Ikhlas",
    picName: "H. Ahmad",
    phone: "08123456789",
    city: "Sidoarjo",
    paymentTerms: 14,
  };

  // 1. Native IDR Invoice + Ticket with airline & route (no SAR conversion inflation)
  const idrBooking = {
    id: 501,
    reference: "TKT-IDR-01",
    service: "Ticket",
    description: "Tiket Umrah Group Oktober",
    clientId: 11,
    currency: "IDR",
    clientCurrency: "IDR",
    sell: "150000000",
    invoiceDate: "2026-10-01",
    serviceDetails: JSON.stringify({
      airline: "Garuda Indonesia",
      route: "SUB - JED - SUB",
      quantities: { pax: 10 },
      sellRate: 15000000,
      manualExchangeRate: 1,
      paymentTenor: {
        tenorType: "2_TERMIN",
        tenorCount: 2,
        manualExchangeRate: 1,
        originalCurrency: "IDR",
        totalSellOriginal: 150000000,
        totalSellIdr: 150000000,
        milestones: [
          { termin: 1, name: "DP 50%", dueDate: "2026-10-01", percentage: 50, amountOriginal: 75000000, manualRate: 1, amountBaseIdr: 75000000 },
          { termin: 2, name: "Pelunasan", dueDate: "2026-10-15", percentage: 50, amountOriginal: 75000000, manualRate: 1, amountBaseIdr: 75000000 },
        ],
      },
    }),
  };

  const paymentsIdr = [
    {
      id: 9001,
      number: "PAY-IN-9001",
      direction: "in",
      bookingId: 501,
      partyId: 11,
      transactionDate: "2026-10-02",
      currency: "IDR",
      amount: "75000000",
      actualRate: "1",
      baseAmount: "75000000",
      method: "Bank Transfer",
      termin: 1,
      description: "DP 50% Tiket",
    },
  ];

  const invIdr = buildInvoiceFromBooking({ booking: idrBooking, payments: paymentsIdr, client, company });
  assert.equal(normalizeInvoiceCurrency(invIdr.currency), "IDR");
  assert.equal(invIdr.fxRate, 1);
  assert.equal(invIdr.total, 150000000);
  assert.equal(invIdr.amountIdr, 150000000);
  assert.equal(invIdr.deposit, 75000000);
  assert.equal(invIdr.remaining, 75000000);
  assert.match(invIdr.lineItems[0].description, /Garuda Indonesia/);
  assert.match(invIdr.lineItems[0].description, /SUB - JED - SUB/);

  const clTicket = buildClFromBooking({ booking: idrBooking, payments: paymentsIdr, client, company });
  assert.equal(clTicket.serviceType, "Ticket");
  assert.equal(clTicket.airlineCarrier, "Garuda Indonesia");
  assert.equal(clTicket.flightDeparture, "SUB - JED - SUB");
  assert.equal(clTicket.paxCount, 10);
  assert.equal(clTicket.hotels.length, 0);
  assert.equal(clTicket.totalAmount, 150000000);
  assert.equal(clTicket.depositAmount, 75000000);
  assert.equal(clTicket.balanceDue, 75000000);
  assert.equal(clTicket.sellerLegalName, "PT Tamima Sejahtera");

  const receiptIdr = buildReceiptFromBookingOrPayment({
    booking: idrBooking,
    payment: paymentsIdr[0],
    payments: paymentsIdr,
    party: client,
    company,
  });
  assert.equal(receiptIdr.amount, 75000000);
  assert.equal(receiptIdr.totalBill, 150000000);
  assert.equal(receiptIdr.paidAmount, 75000000);
  assert.equal(receiptIdr.balanceDue, 75000000);
  assert.match(receiptIdr.paymentTermin, /Termin 1/);

  // 2. Sequential tenor allocation check
  const statusesPartial = allocateTenorMilestones(invIdr.paymentTenor?.milestones, 75000000, true, 1);
  assert.deepEqual(statusesPartial.map((s) => (s.isPaid ? "PAID" : s.isPartial ? "PARTIAL" : "UNPAID")), ["PAID", "UNPAID"]);

  const statusesOverHalf = allocateTenorMilestones(invIdr.paymentTenor?.milestones, 100000000, true, 1);
  assert.deepEqual(statusesOverHalf.map((s) => (s.isPaid ? "PAID" : s.isPartial ? "PARTIAL" : "UNPAID")), ["PAID", "PARTIAL"]);

  // 3. Hotel multi-room booking in SAR -> CL uses actual rooms & zero dummy defaults
  const hotelBooking = {
    id: 502,
    reference: "HTL-SAR-02",
    service: "Hotel",
    description: "Swissotel Makkah",
    clientId: 11,
    currency: "SAR",
    clientCurrency: "SAR",
    sell: "18000",
    invoiceDate: "2026-11-01",
    serviceDetails: JSON.stringify({
      hotelName: "Swissotel Makkah",
      hotelCity: "Makkah",
      quantities: { rooms: 5, nights: 4 },
      manualExchangeRate: 4650,
      hotelRoomItems: [
        { roomType: "Quad", rooms: 3, sellRate: 1000, costRate: 850, nights: 4 },
        { roomType: "Double", rooms: 2, sellRate: 750, costRate: 650, nights: 4 },
      ],
    }),
  };
  const invSar = buildInvoiceFromBooking({ booking: hotelBooking, payments: [], client, company });
  assert.equal(invSar.fxPair, "SAR");
  assert.equal(invSar.fxRate, 4650);
  assert.equal(invSar.lineItems.length, 2);
  assert.equal(invSar.amountForeign, 18000);
  assert.equal(invSar.amountIdr, 18000 * 4650);
  assert.equal(invSar.total, 18000 * 4650);

  const clHotel = buildClFromBooking({ booking: hotelBooking, payments: [], client, company });
  assert.equal(clHotel.hotels.length, 2);
  assert.equal(clHotel.hotels[0].city, "Makkah");
  assert.equal(clHotel.hotels[0].hotelName, "Swissotel Makkah");
  assert.equal(clHotel.airlineCarrier, "");

  // 4. Direct computeInvoiceTotals in IDR keeps fxRate = 1
  const idrTotals = computeInvoiceTotals(invIdr.lineItems, "IDR", 9999, 50000000);
  assert.equal(idrTotals.fxRate, 1);
  assert.equal(idrTotals.total, 150000000);
  assert.equal(idrTotals.amountIdr, 150000000);
  assert.equal(idrTotals.remaining, 100000000);
});

test("Integration: POST /api/documents syncs Invoice (IDR), CL, and Receipt with booking + supports bookingId query filter", async () => {
  const baseUrl = "http://127.0.0.1:3000";
  const wsRes = await fetch(`${baseUrl}/api/workspace`);
  assert.equal(wsRes.status, 200);
  const ws = (await wsRes.json()) as {
    parties: Array<{ id: number; kind: string }>;
  };
  const client = ws.parties.find((p) => p.kind === "client");
  const vendor = ws.parties.find((p) => p.kind === "vendor");
  assert.ok(client && vendor, "Seeded client and vendor required");

  const createRes = await fetch(`${baseUrl}/api/bookings`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      service: "Ticket",
      description: "Tiket Regression Sync Test",
      clientId: client.id,
      vendorId: vendor.id,
      clientCurrency: "IDR",
      vendorCurrency: "IDR",
      sellRate: 12000000,
      costRate: 10000000,
      quantities: { pax: 2 },
      airline: "Saudia Airlines",
      route: "CGK - JED - CGK",
      invoiceDate: "2026-11-26",
    }),
  });
  assert.equal(createRes.status, 201);
  const createdBooking = (await createRes.json()) as { booking: { id: number; reference: string } };
  const bookingId = createdBooking.booking.id;

  try {
    // 1. Minimal IDR Invoice save (auto-builds line items from booking)
    const invRes = await fetch(`${baseUrl}/api/documents`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        documentType: "INVOICE",
        bookingId,
        issueDate: "2026-11-26",
        invoiceData: { currency: "IDR" },
      }),
    });
    assert.equal(invRes.status, 201);
    const invJson = (await invRes.json()) as { document: { documentNumber: string; invoiceData: string } };
    const invSnap = JSON.parse(invJson.document.invoiceData);
    assert.equal(invSnap.currency, "IDR");
    assert.equal(invSnap.total, 24000000);
    assert.equal(invSnap.amountIdr, 24000000);

    // 2. CL save
    const clRes = await fetch(`${baseUrl}/api/documents`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        documentType: "CL",
        bookingId,
        issueDate: "2026-11-26",
      }),
    });
    assert.equal(clRes.status, 201);
    const clJson = (await clRes.json()) as { document: { invoiceData: string } };
    const clSnap = JSON.parse(clJson.document.invoiceData);
    assert.equal(clSnap.serviceType, "Ticket");
    assert.equal(clSnap.airlineCarrier, "Saudia Airlines");
    assert.equal(clSnap.flightDeparture, "CGK - JED - CGK");
    assert.equal(clSnap.paxCount, 2);

    // 3. Receipt save with partial amount
    const rcRes = await fetch(`${baseUrl}/api/documents`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        documentType: "RECEIPT",
        bookingId,
        issueDate: "2026-11-26",
        receiptData: { amount: 10000000, currency: "IDR" },
      }),
    });
    assert.equal(rcRes.status, 201);
    const rcJson = (await rcRes.json()) as { document: { invoiceData: string } };
    const rcSnap = JSON.parse(rcJson.document.invoiceData);
    assert.equal(rcSnap.amount, 10000000);
    assert.equal(rcSnap.totalBill, 24000000);
    assert.equal(rcSnap.balanceDue, 14000000);

    // 4. GET /api/documents?bookingId=... filters accurately
    const listRes = await fetch(`${baseUrl}/api/documents?bookingId=${bookingId}&pageSize=15`);
    assert.equal(listRes.status, 200);
    const listJson = (await listRes.json()) as { documents: Array<{ bookingId: number; documentType: string }> };
    assert.equal(listJson.documents.length, 3);
    assert.ok(listJson.documents.every((d) => d.bookingId === bookingId));
  } finally {
    await db.delete(documentsTable).where(eq(documentsTable.bookingId, bookingId));
    await db.delete(bookingsTable).where(eq(bookingsTable.id, bookingId));
  }
});

test("Booking Document Compliance Alerts: evaluates missing Passport/Visa by status and clears via Firebase or Postgres refs", () => {
  const refToday = "2026-11-28";
  const bookings = [
    {
      id: 701,
      reference: "BK-VISA-701",
      service: "Visa",
      description: "Visa Umrah Group 40 Pax",
      clientId: 11,
      invoiceDate: "2026-11-28",
      status: "In progress",
      serviceDetails: JSON.stringify({ startDate: "2026-12-01", endDate: "2026-12-10" }),
    },
    {
      id: 702,
      reference: "BK-HTL-702",
      service: "Hotel",
      description: "Hotel Pullman Makkah",
      clientId: 11,
      invoiceDate: "2026-11-28",
      status: "Confirmed",
      serviceDetails: JSON.stringify({ startDate: "2026-12-20", endDate: "2026-12-24" }),
    },
    {
      id: 703,
      reference: "BK-DONE-703",
      service: "Visa",
      description: "Visa Selesai",
      clientId: 11,
      invoiceDate: "2026-10-01",
      status: "Completed",
      serviceDetails: null,
    },
  ];

  // Initially missing Passport + Visa for 701 (CRITICAL), Voucher for 702 (WARNING), Completed 703 ignored
  const initialSummary = summarizeDashboardDocAlerts({
    bookings,
    firebaseDocs: [],
    pgDocs: [],
    referenceDate: refToday,
  });
  assert.equal(initialSummary.criticalCount, 1);
  assert.equal(initialSummary.warningCount, 1);
  assert.equal(initialSummary.actionRequiredCount, 2);
  const alert701 = initialSummary.alerts.find((a) => a.bookingId === 701);
  assert.ok(alert701);
  assert.equal(alert701.severity, "CRITICAL");
  assert.deepEqual(alert701.missingCategories, ["PASSPORT", "VISA"]);

  // Attach Passport via Firebase doc ref + Voucher via Postgres doc summary
  const updatedSummary = summarizeDashboardDocAlerts({
    bookings,
    firebaseDocs: [
      {
        id: "fb-doc-1",
        bookingId: 701,
        bookingReference: "BK-VISA-701",
        docCategory: "PASSPORT",
        title: "Passport Group Batch 1",
        fileName: "passport-batch-1.pdf",
        mimeType: "application/pdf",
        fileSize: 102400,
        storagePath: "booking-docs/701/PASSPORT/passport-batch-1.pdf",
        downloadUrl: "https://storage.googleapis.com/example/passport.pdf",
        status: "VERIFIED",
        uploadedBy: "uid-1",
        uploadedByEmail: "div.marketingtamima@gmail.com",
        createdAt: "2026-11-28T10:00:00Z",
        updatedAt: "2026-11-28T10:00:00Z",
      },
      {
        id: "fb-doc-2",
        bookingId: 701,
        bookingReference: "BK-VISA-701",
        docCategory: "VISA",
        title: "Visa Issued Stamp",
        fileName: "visa-issued.pdf",
        mimeType: "application/pdf",
        fileSize: 98000,
        storagePath: "booking-docs/701/VISA/visa-issued.pdf",
        downloadUrl: "https://storage.googleapis.com/example/visa.pdf",
        status: "VERIFIED",
        uploadedBy: "uid-1",
        uploadedByEmail: "div.marketingtamima@gmail.com",
        createdAt: "2026-11-28T10:01:00Z",
        updatedAt: "2026-11-28T10:01:00Z",
      },
    ],
    pgDocs: [
      {
        id: 8801,
        bookingId: 702,
        documentType: "VOUCHER",
        title: "Hotel Confirmation Voucher",
        fileName: "voucher-pullman.pdf",
      },
    ],
    referenceDate: refToday,
  });

  assert.equal(updatedSummary.actionRequiredCount, 0);
  assert.equal(updatedSummary.completeCount, 2);

  const comp701 = evaluateBookingDocCompliance({
    booking: bookings[0],
    firebaseDocs: [],
    pgDocs: [{ id: 8802, bookingId: 701, documentType: "OTHER", title: "Scan Passport Jemaah", fileName: "passport-scan.pdf" }],
    referenceDate: refToday,
  });
  assert.deepEqual(comp701.presentCategories, ["PASSPORT"]);
  assert.deepEqual(comp701.missingCategories, ["VISA"]);
});

test("Date Range Picker + Start/ETA & End/ETD: duration calc, temporal extraction, and Invoice/CL + POST /api/bookings sync", async () => {
  assert.equal(computeDurationDays("2026-12-01", "2026-12-09"), 8);
  assert.equal(computeDurationDays("2026-12-01", "2026-12-01"), 1);

  const company = { companyName: "Tamima Tour & Travel", legalName: "PT Tamima Sejahtera" };
  const client = { id: 1, name: "PT Mitra Umrah" };
  const sampleBooking = {
    id: 610,
    reference: "VHC-RANGE-610",
    service: "Vehicle",
    description: "Armada Bus Eksekutif",
    clientId: 1,
    vendorId: 2,
    currency: "SAR",
    clientCurrency: "SAR",
    vendorCurrency: "SAR",
    sell: "8000",
    hpp: "6400",
    invoiceDate: "2026-12-01",
    status: "Confirmed",
    serviceDetails: JSON.stringify({
      quantities: { days: 8 },
      sellRate: 1000,
      costRate: 800,
      startDate: "2026-12-01",
      endDate: "2026-12-09",
      startEta: "Bandara JED (ETA 14:30)",
      endEtd: "Hotel Madinah (ETD 20:00)",
      armadaRoute: "Bandara JED → Hotel Madinah",
    }),
  };

  const temporal = getBookingTemporalInfo(sampleBooking, "2026-11-28");
  assert.equal(temporal.startDate, "2026-12-01");
  assert.equal(temporal.endDate, "2026-12-09");
  assert.equal(temporal.durationDays, 8);
  assert.equal(temporal.startEta, "Bandara JED (ETA 14:30)");
  assert.equal(temporal.endEtd, "Hotel Madinah (ETD 20:00)");

  const lines = buildInvoiceLinesFromBooking(sampleBooking);
  assert.equal(lines[0].checkIn, "2026-12-01");
  assert.equal(lines[0].checkOut, "2026-12-09");
  assert.match(lines[0].description, /Bandara JED \(ETA 14:30\) → Hotel Madinah \(ETD 20:00\)/);

  const inv = buildInvoiceFromBooking({ booking: sampleBooking, payments: [], client, company });
  assert.match(inv.productDetail, /2026-12-01 s\/d 2026-12-09/);
  assert.match(inv.productDetail, /Bandara JED \(ETA 14:30\) → Hotel Madinah \(ETD 20:00\)/);

  const cl = buildClFromBooking({ booking: sampleBooking, payments: [], client, company });
  assert.equal(cl.departureDate, "2026-12-01");
  assert.equal(cl.returnDate, "2026-12-09");
  assert.match(cl.transportRoute, /Bandara JED \(ETA 14:30\) → Hotel Madinah \(ETD 20:00\)/);

  // Live API POST /api/bookings validation & persistence for startDate/endDate/startEta/endEtd
  const baseUrl = "http://127.0.0.1:3000";
  const wsRes = await fetch(`${baseUrl}/api/workspace`);
  const ws = (await wsRes.json()) as {
    parties: Array<{ id: number; kind: string }>;
    documentSummaries?: Array<{ id: number; bookingId: number; documentType: string }>;
  };
  assert.ok(Array.isArray(ws.documentSummaries), "Workspace payload should include lightweight documentSummaries");

  const c = ws.parties.find((p) => p.kind === "client");
  const v = ws.parties.find((p) => p.kind === "vendor");
  assert.ok(c && v);

  // Invalid date range (endDate < startDate) must fail cleanly
  const badRangeRes = await fetch(`${baseUrl}/api/bookings`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      service: "Visa",
      description: "Invalid date range test",
      clientId: c.id,
      vendorId: v.id,
      clientCurrency: "SAR",
      vendorCurrency: "SAR",
      sellRate: 500,
      costRate: 400,
      quantities: { pax: 1 },
      invoiceDate: "2026-12-01",
      startDate: "2026-12-10",
      endDate: "2026-12-05",
    }),
  });
  assert.equal(badRangeRes.status, 400);

  // Valid range + startEta + endEtd persists in serviceDetails
  const goodRangeRes = await fetch(`${baseUrl}/api/bookings`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      service: "LA / City Tour",
      description: "Ziarah Tour Range Test",
      clientId: c.id,
      vendorId: v.id,
      clientCurrency: "SAR",
      vendorCurrency: "SAR",
      sellRate: 120,
      costRate: 90,
      quantities: { pax: 2, days: 5 },
      invoiceDate: "2026-12-01",
      startDate: "2026-12-01",
      endDate: "2026-12-06",
      startEta: "Jeddah Terminal 1 (ETA 11:00)",
      endEtd: "Madinah Airport (ETD 23:15)",
    }),
  });
  assert.equal(goodRangeRes.status, 201);
  const created = (await goodRangeRes.json()) as { booking: { id: number; serviceDetails: string | null } };
  try {
    const parsedDetails = JSON.parse(created.booking.serviceDetails || "{}");
    assert.equal(parsedDetails.startDate, "2026-12-01");
    assert.equal(parsedDetails.endDate, "2026-12-06");
    assert.equal(parsedDetails.startEta, "Jeddah Terminal 1 (ETA 11:00)");
    assert.equal(parsedDetails.endEtd, "Madinah Airport (ETD 23:15)");
  } finally {
    await db.delete(bookingsTable).where(eq(bookingsTable.id, created.booking.id));
  }
});

test("Hotel Master Data: CSV/JSON upload parsing, Makkah/Madinah normalization, deduplication, and POST /api/settings persistence", async () => {
  assert.ok(DEFAULT_HOTEL_MASTER.some((h) => h.city === "Makkah"));
  assert.ok(DEFAULT_HOTEL_MASTER.some((h) => h.city === "Madinah"));
  assert.equal(normalizeHotelCity("mecca"), "Makkah");
  assert.equal(normalizeHotelCity("medina"), "Madinah");
  assert.equal(normalizeHotelCity("", "Hotel Al Nabawi View"), "Madinah");

  const csvPayload = [
    "Nama Hotel,Kota,Bintang,Jarak,Area",
    '"Pullman Zamzam Makkah",Makkah,5,"0 m Pelataran",Clock Tower',
    '"Pullman Zamzam Makkah",makkah,5,"Duplicate ignored",Clock Tower',
    '"Taiba Front Hotel Madinah",Medina,5,"20 m Nabawi",Markaziyah',
    ',Madinah,4,"Empty name skipped",Area',
  ].join("\n");

  const csvParsed = parseHotelMasterUploadText(csvPayload);
  assert.equal(csvParsed.items.length, 2);
  assert.equal(csvParsed.items[0].name, "Pullman Zamzam Makkah");
  assert.equal(csvParsed.items[0].city, "Makkah");
  assert.equal(csvParsed.items[1].city, "Madinah");
  assert.equal(csvParsed.items[1].stars, 5);
  assert.equal(csvParsed.skipped, 2);

  const jsonParsed = parseHotelMasterUploadText(
    JSON.stringify({
      hotels: [
        { nama: "Voco Makkah", kota: "Makkah", bintang: 5, jarak: "1.2 km" },
        { name: "Dallah Taibah", city: "Madinah", stars: 4 },
      ],
    })
  );
  assert.equal(jsonParsed.items.length, 2);
  assert.equal(jsonParsed.items[0].name, "Voco Makkah");
  assert.equal(jsonParsed.items[0].stars, 5);

  const sanitized = sanitizeHotelMasterList(["Swissotel Makkah", "Swissotel Makkah", "   "]);
  assert.equal(sanitized.length, 1);
  assert.equal(sanitized[0].city, "Makkah");

  // Live API POST /api/settings hotelMaster persistence & clean restore
  const baseUrl = "http://127.0.0.1:3000";
  const initialWsRes = await fetch(`${baseUrl}/api/workspace`);
  assert.equal(initialWsRes.status, 200);
  const initialWs = (await initialWsRes.json()) as {
    settings?: { hotelMaster?: Array<{ id: string; name: string; city: string }> };
  };
  const previousHotels =
    Array.isArray(initialWs.settings?.hotelMaster) && initialWs.settings!.hotelMaster.length > 0
      ? initialWs.settings!.hotelMaster
      : DEFAULT_HOTEL_MASTER;

  const tempHotels = [
    ...previousHotels,
    {
      id: "hm-reg-test-madinah",
      name: "Regression Test Hotel Madinah",
      city: "Madinah",
      stars: 5,
      distance: "50 m Nabawi",
    },
  ];

  try {
    const saveRes = await fetch(`${baseUrl}/api/settings`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ hotelMaster: tempHotels }),
    });
    assert.equal(saveRes.status, 200);

    const updatedWsRes = await fetch(`${baseUrl}/api/workspace`);
    assert.equal(updatedWsRes.status, 200);
    const updatedWs = (await updatedWsRes.json()) as {
      settings?: { hotelMaster?: Array<{ name: string; city: string }> };
    };
    assert.ok(
      updatedWs.settings?.hotelMaster?.some(
        (h) => h.name === "Regression Test Hotel Madinah" && h.city === "Madinah"
      ),
      "Saved custom hotelMaster item should be returned by /api/workspace"
    );
  } finally {
    const restoreRes = await fetch(`${baseUrl}/api/settings`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ hotelMaster: previousHotels }),
    });
    assert.equal(restoreRes.status, 200);
  }
});

test("Cross-Currency Partial Payments: converts IDR/USD/SAR by transaction-time Aktual Kurs and calculates Agent & Vendor percentages", async () => {
  // Unit checks: SAR 10,000 sell / SAR 8,000 hpp booking
  const booking = {
    id: 950,
    reference: "HTL-FX-950",
    service: "Hotel",
    description: "Pullman Zamzam Makkah",
    clientId: 1,
    vendorId: 2,
    currency: "SAR",
    clientCurrency: "SAR",
    vendorCurrency: "SAR",
    sell: "10000",
    hpp: "8000",
    invoiceDate: "2026-11-29",
    status: "Confirmed",
    serviceDetails: JSON.stringify({
      manualExchangeRate: 4500,
    }),
  };

  // Agent pays in 3 tranches across different currencies & Aktual Kurs:
  // 1) IDR 13,500,000 when SAR Aktual Kurs = 4,500 -> SAR 3,000 (30%)
  // 2) USD 1,000 @ Rp 16,100 when SAR Aktual Kurs = 4,600 -> IDR 16,100,000 / 4,600 = SAR 3,500 (35%)
  // 3) SAR 1,500 @ Rp 4,700 -> SAR 1,500 (15%)
  // Total Agent = SAR 8,000 / 10,000 = 80%, Remaining = SAR 2,000
  const agentPayments = [
    {
      id: 1,
      number: "PAY-IN-9501",
      bookingId: 950,
      partyId: 1,
      direction: "in",
      transactionDate: "2026-11-01",
      description: "DP IDR",
      currency: "IDR",
      amount: "13500000",
      actualRate: "1",
      baseAmount: "13500000",
      originCurrency: "SAR",
      originRate: "4500",
      originAmount: "3000",
      method: "Bank Transfer",
      accountId: 1,
      termin: 1,
      approvalStatus: "APPROVED",
      notes: null,
      attachmentName: null,
    },
    {
      id: 2,
      number: "PAY-IN-9502",
      bookingId: 950,
      partyId: 1,
      direction: "in",
      transactionDate: "2026-11-05",
      description: "Tranche 2 USD",
      currency: "USD",
      amount: "1000",
      actualRate: "16100",
      baseAmount: "16100000",
      originCurrency: "SAR",
      originRate: "4600",
      originAmount: "3500",
      method: "Bank Transfer",
      accountId: 1,
      termin: 2,
      approvalStatus: "APPROVED",
      notes: null,
      attachmentName: null,
    },
    {
      id: 3,
      number: "PAY-IN-9503",
      bookingId: 950,
      partyId: 1,
      direction: "in",
      transactionDate: "2026-11-10",
      description: "Tranche 3 SAR",
      currency: "SAR",
      amount: "1500",
      actualRate: "4700",
      baseAmount: "7050000",
      originCurrency: "SAR",
      originRate: "4700",
      originAmount: "1500",
      method: "Bank Transfer",
      accountId: 1,
      termin: 3,
      approvalStatus: "APPROVED",
      notes: null,
      attachmentName: null,
    },
    // Vendor pays USD 1,500 @ 16,000 (IDR 24,000,000) when SAR originRate = 4,800 -> SAR 5,000 (5000 / 8000 = 62.5%)
    {
      id: 4,
      number: "PAY-OUT-9504",
      bookingId: 950,
      partyId: 2,
      direction: "out",
      transactionDate: "2026-11-12",
      description: "Vendor Payout USD",
      currency: "USD",
      amount: "1500",
      actualRate: "16000",
      baseAmount: "24000000",
      originCurrency: "SAR",
      originRate: "4800",
      originAmount: "5000",
      method: "Bank Transfer",
      accountId: 1,
      termin: 1,
      approvalStatus: "SENT_TO_VENDOR",
      notes: null,
      attachmentName: null,
    },
  ];

  const conv1 = convertPaymentToOriginCurrency(agentPayments[0], "SAR", 4500, 10000);
  assert.equal(conv1.convertedAmount, 3000);
  assert.equal(conv1.percentageOfTotal, 30);
  assert.equal(conv1.isCrossCurrency, true);

  const conv2 = convertPaymentToOriginCurrency(agentPayments[1], "SAR", 4500, 10000);
  assert.equal(conv2.convertedAmount, 3500);
  assert.equal(conv2.originRate, 4600);
  assert.equal(conv2.percentageOfTotal, 35);

  const inProgress = computeBookingSideProgress(booking, agentPayments, "in");
  assert.equal(inProgress.paidOriginal, 8000);
  assert.equal(inProgress.remainingOriginal, 2000);
  assert.equal(inProgress.percentage, 80);
  assert.equal(inProgress.status, "Partial");
  assert.equal(formatPaymentPct(inProgress.percentage), "80%");

  const outProgress = computeBookingSideProgress(booking, agentPayments, "out");
  assert.equal(outProgress.paidOriginal, 5000);
  assert.equal(outProgress.remainingOriginal, 3000);
  assert.equal(outProgress.percentage, 62.5);
  assert.equal(formatPaymentPct(outProgress.percentage), "62.5%");

  // Payout guard: remaining IDR funds cover another USD 500 @ 16,000 (IDR 8,000,000) out of IDR 36,650,000 in - 24,000,000 out = 12,650,000
  const guardOk = evaluateVendorPayoutGuard({
    bookingPayments: agentPayments,
    sellCurrency: "SAR",
    costCurrency: "SAR",
    payoutAmount: 500,
    payoutRate: 16000,
    payoutCurrency: "USD",
  });
  assert.equal(guardOk.allowed, true);
  assert.equal(guardOk.mode, "BASE_IDR");

  // Invoice financial summary includes accurate paidInPct & paidOutPct
  const finSummary = computeBookingFinancialSummary(booking, agentPayments);
  assert.equal(finSummary.paidInOriginal, 8000);
  assert.equal(finSummary.paidOutOriginal, 5000);
  assert.equal(finSummary.paidInPct, 80);
  assert.equal(finSummary.paidOutPct, 62.5);

  // Statement calculator adjusts cross-currency payments accurately
  const stmt = computeStatementData({
    bookings: [booking],
    payments: agentPayments,
    parties: [{ id: 1, name: "Agent Test", kind: "client", code: "AG-FX", status: "Active", email: null, phone: null, address: null, city: null, country: null, website: null, taxNumber: null, picName: null, picRole: null, picPhone: null, picEmail: null, billingAddress: null, paymentTerms: 14, preferredCurrency: "SAR", bankName: null, bankAccountName: null, bankAccountNumber: null }],
    filters: {
      tab: "Client",
      partyId: "1",
      serviceKey: "ALL",
      bookingId: "all",
      paymentStatus: "ALL",
      datePreset: "ALL",
      dateFrom: "2026-11-01",
      dateTo: "2026-11-30",
      transactionKind: "ALL",
    },
  });
  assert.equal(stmt.summary.totalDebit, 10000);
  assert.equal(stmt.summary.totalCredit, 8000);
  assert.equal(stmt.summary.netBalance, 2000);
  const usdRow = stmt.entries.find((e) => e.currency === "SAR" && e.originalPaymentCurrency === "USD");
  assert.ok(usdRow, "Expected statement entry carrying USD cross-currency metadata");
  assert.equal(usdRow.creditAmount, 3500);
  assert.equal(usdRow.percentageOfBill, 35);

  // Live API integration test: POST /api/payments accepts IDR + USD payments on a SAR booking & locks originCurrency/originRate/originAmount
  const baseUrl = "http://127.0.0.1:3000";
  const wsRes = await fetch(`${baseUrl}/api/workspace`);
  assert.equal(wsRes.status, 200);
  const ws = (await wsRes.json()) as {
    parties: Array<{ id: number; kind: string }>;
    accounts: Array<{ id: number; type: string }>;
  };
  const client = ws.parties.find((p) => p.kind === "client");
  const vendor = ws.parties.find((p) => p.kind === "vendor");
  const assetAcc = ws.accounts.find((a) => a.type === "ASSET");
  assert.ok(client && vendor && assetAcc);

  const createBookingRes = await fetch(`${baseUrl}/api/bookings`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      service: "Hotel",
      description: "FX Partial Payment Live Test",
      clientId: client.id,
      vendorId: vendor.id,
      clientCurrency: "SAR",
      vendorCurrency: "SAR",
      sellRate: 1000,
      costRate: 800,
      manualExchangeRate: 4500,
      quantities: { rooms: 2, nights: 5 }, // Sell SAR 10,000, HPP SAR 8,000
      invoiceDate: "2026-11-29",
    }),
  });
  assert.equal(createBookingRes.status, 201);
  const createdBk = (await createBookingRes.json()) as { booking: { id: number } };
  const bookingId = createdBk.booking.id;

  try {
    // 1. Agent pays IDR 13,500,000 with Aktual Kurs SAR = 4,500 -> SAR 3,000 (30%)
    const payInIdrRes = await fetch(`${baseUrl}/api/payments`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        direction: "in",
        transactionDate: "2026-11-29",
        partyId: client.id,
        bookingId,
        description: "Partial DP in IDR",
        currency: "IDR",
        amount: 13500000,
        actualRate: 1,
        originRate: 4500,
        method: "Bank Transfer",
        accountId: assetAcc.id,
      }),
    });
    assert.equal(payInIdrRes.status, 201);
    const payInIdrJson = (await payInIdrRes.json()) as {
      payment: { currency: string; originCurrency: string; originRate: string; originAmount: string };
    };
    assert.equal(payInIdrJson.payment.currency, "IDR");
    assert.equal(payInIdrJson.payment.originCurrency, "SAR");
    assert.equal(Number(payInIdrJson.payment.originRate), 4500);
    assert.equal(Number(payInIdrJson.payment.originAmount), 3000);

    // 2. Agent pays USD 1,000 @ Rp 16,100 with Aktual Kurs SAR = 4,600 -> SAR 3,500 (35%)
    const payInUsdRes = await fetch(`${baseUrl}/api/payments`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        direction: "in",
        transactionDate: "2026-11-29",
        partyId: client.id,
        bookingId,
        description: "Partial Tranche 2 in USD",
        currency: "USD",
        amount: 1000,
        actualRate: 16100,
        originRate: 4600,
        method: "Bank Transfer",
        accountId: assetAcc.id,
      }),
    });
    assert.equal(payInUsdRes.status, 201);
    const payInUsdJson = (await payInUsdRes.json()) as {
      payment: { currency: string; originCurrency: string; originRate: string; originAmount: string };
    };
    assert.equal(payInUsdJson.payment.currency, "USD");
    assert.equal(payInUsdJson.payment.originCurrency, "SAR");
    assert.equal(Number(payInUsdJson.payment.originRate), 4600);
    assert.equal(Number(payInUsdJson.payment.originAmount), 3500);

    // 3. Vendor pays USD 1,000 @ Rp 16,100 with Aktual Kurs SAR = 4,600 -> SAR 3,500 (43.8% of SAR 8,000)
    const payOutUsdRes = await fetch(`${baseUrl}/api/payments`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        direction: "out",
        transactionDate: "2026-11-29",
        partyId: vendor.id,
        bookingId,
        description: "Partial Vendor Payout in USD",
        currency: "USD",
        amount: 1000,
        actualRate: 16100,
        originRate: 4600,
        method: "Bank Transfer",
        accountId: assetAcc.id,
      }),
    });
    assert.equal(payOutUsdRes.status, 201);
    const payOutUsdJson = (await payOutUsdRes.json()) as {
      payment: { currency: string; originCurrency: string; originRate: string; originAmount: string };
    };
    assert.equal(payOutUsdJson.payment.currency, "USD");
    assert.equal(payOutUsdJson.payment.originCurrency, "SAR");
    assert.equal(Number(payOutUsdJson.payment.originAmount), 3500);

    // Verify stored records via /api/workspace and computeBookingSideProgress
    const verifyWsRes = await fetch(`${baseUrl}/api/workspace`);
    const verifyWs = (await verifyWsRes.json()) as {
      bookings: Array<typeof booking & { id: number }>;
      payments: Array<(typeof agentPayments)[number] & { id: number; bookingId: number | null }>;
    };
    const storedBk = verifyWs.bookings.find((b) => b.id === bookingId);
    const storedPays = verifyWs.payments.filter((p) => p.bookingId === bookingId);
    assert.ok(storedBk);
    assert.equal(storedPays.length, 3);

    const liveInProg = computeBookingSideProgress(storedBk, storedPays, "in");
    const liveOutProg = computeBookingSideProgress(storedBk, storedPays, "out");
    assert.equal(liveInProg.paidOriginal, 6500);
    assert.equal(liveInProg.percentage, 65);
    assert.equal(liveOutProg.paidOriginal, 3500);
    assert.equal(liveOutProg.percentage, 43.8);
  } finally {
    await db.delete(paymentsTable).where(eq(paymentsTable.bookingId, bookingId));
    await db.delete(bookingsTable).where(eq(bookingsTable.id, bookingId));
  }
});

test("PDF-01: computePageSlices avoids cutting rows mid-element and normalizes PDF filenames", async () => {
  const { computePageSlices, normalizePdfFilename } = await import("../src/lib/report-pdf.ts");

  assert.equal(normalizePdfFilename("  Profit/Loss: 2026  "), "Profit-Loss- 2026.pdf");
  assert.equal(normalizePdfFilename("Statement-Client.PDF"), "Statement-Client.PDF");
  assert.equal(normalizePdfFilename(""), "TAMIMA-Report.pdf");

  // Single page fits cleanly
  assert.deepEqual(computePageSlices(800, 1000, []), [{ start: 0, end: 800 }]);

  // Multi-page avoids cutting a straddling row [980..1030] at y=1000
  const slices = computePageSlices(1900, 1000, [
    { top: 100, bottom: 140 },
    { top: 980, bottom: 1030 },
    { top: 1400, bottom: 1450 },
  ]);
  assert.deepEqual(slices, [
    { start: 0, end: 978 },
    { start: 978, end: 1900 },
  ]);
});

test("PDF-02: report-pdf metadata resolver and HHR pdf-lib exports embed Title, Author (TAMIMA Business Operations), and Subject", async () => {
  const { resolvePdfMetadata, DEFAULT_PDF_AUTHOR } = await import("../src/lib/report-pdf.ts");
  const { buildHhrTicketPdf } = await import("../src/lib/hhr-ticket-pdf.ts");
  const { buildDisplayRows } = await import("../src/lib/hhr-ticket-model.ts");
  const { PDFDocument } = await import("pdf-lib");

  assert.equal(DEFAULT_PDF_AUTHOR, "TAMIMA Business Operations");
  const meta = resolvePdfMetadata({
    title: "Laporan Profit & Loss Q4 2026",
    subject: "Profit & Loss Statement — Konsolidasi",
  });
  assert.equal(meta.title, "Laporan Profit & Loss Q4 2026");
  assert.equal(meta.author, "TAMIMA Business Operations");
  assert.equal(meta.subject, "Profit & Loss Statement — Konsolidasi");
  assert.equal(meta.creator, "TAMIMA Business Operations");

  const defaultMeta = resolvePdfMetadata({ fallbackTitle: "Manifest-Jamaah" });
  assert.equal(defaultMeta.title, "Manifest-Jamaah");
  assert.equal(defaultMeta.author, "TAMIMA Business Operations");
  assert.match(defaultMeta.subject, /Manifest-Jamaah/);

  // Verify actual generated PDF binary metadata via pdf-lib
  const sampleView = {
    id: 99,
    status: "VERIFIED" as const,
    isDuplicate: false,
    duplicateOfId: null,
    duplicates: [],
    bookingCode: "BK-HHR-99",
    ticketNumber: "TKT-99001",
    issuer: "SAR Haramain",
    fields: {},
    rows: buildDisplayRows({}),
    source: {
      documentId: 1,
      fileName: "sample.pdf",
      mimeType: "application/pdf",
      page: 1,
      pagesTotal: 1,
      ocrResultId: 1,
      ocrEngine: "TEXT_LAYER",
      ocrMeanConfidence: null,
      uploadGroupCode: null,
    },
    qr: { state: "NOT_FOUND" as const, assets: [] },
    issues: { blocking: [], others: [] },
    evaluatedAt: "2026-11-30T10:00:00.000Z",
    notices: [],
    generatedAt: "2026-11-30T10:00:00.000Z",
  };
  const { bytes } = await buildHhrTicketPdf(sampleView, []);
  const parsedPdf = await PDFDocument.load(bytes);
  assert.equal(parsedPdf.getTitle(), "Tamima HHR Ticket TKT-99001");
  assert.equal(parsedPdf.getAuthor(), "TAMIMA Business Operations");
  assert.equal(parsedPdf.getCreator(), "TAMIMA Business Operations");
  assert.match(parsedPdf.getSubject() ?? "", /HHR ticket BK-HHR-99/);
});

test("MANIFEST-01: parseCsvBufferToRows, spreadsheet parser, and scanned MRZ/tabular text parser extract Manifestasi Data Jamaah", async () => {
  const {
    parseCsvBufferToRows,
    parseJamaahManifestFromSpreadsheetRows,
    parseJamaahManifestFromText,
  } = await import("../src/lib/manifest-scanner.ts");

  const csvRaw = "\uFEFFNo;Nama Lengkap;No. Paspor;No. Visa;Voucher / SPJ;L/P;Tgl Lahir;Exp Paspor;Kamar\n1;Budi Santoso;E1234567;6011223344;SPJ-2026-01;L;12/05/1982;2030-08-19;QUAD\n2;Siti Aminah;C9876543;6099887766;SPJ-2026-01;P;1986-11-02;20/03/2029;DOUBLE\nTOTAL;;;;;;;;\n";
  const csvRows = parseCsvBufferToRows(csvRaw);
  assert.equal(csvRows.length, 4);

  const sheetParsed = parseJamaahManifestFromSpreadsheetRows(csvRows, {
    docCategory: "PASSPORT",
    fileName: "manifest-paspor.csv",
  });
  assert.equal(sheetParsed.entries.length, 2);
  assert.equal(sheetParsed.entries[0].fullName, "Budi Santoso");
  assert.equal(sheetParsed.entries[0].passportNumber, "E1234567");
  assert.equal(sheetParsed.entries[0].visaNumber, "6011223344");
  assert.equal(sheetParsed.entries[0].voucherCode, "SPJ-2026-01");
  assert.equal(sheetParsed.entries[0].gender, "M");
  assert.equal(sheetParsed.entries[0].dateOfBirth, "1982-05-12");
  assert.equal(sheetParsed.entries[1].gender, "F");
  assert.equal(sheetParsed.entries[1].passportExpiry, "2029-03-20");

  // Scanned Passport MRZ TD3 + SPJ text
  const mrzText = [
    "SPJ: SPJ-UMR-2026",
    "P<IDNSURYONO<<HENDRA<WIJAYA<<<<<<<<<<<<<<<<<<<",
    "E77654321<8IDN8104152M3011258<<<<<<<<<<<<<<04",
  ].join("\n");
  const mrzParsed = parseJamaahManifestFromText(mrzText, {
    docCategory: "PASSPORT",
    fileName: "scan-paspor.pdf",
  });
  assert.equal(mrzParsed.entries.length, 1);
  assert.equal(mrzParsed.entries[0].fullName, "HENDRA WIJAYA SURYONO");
  assert.equal(mrzParsed.entries[0].passportNumber, "E77654321");
  assert.equal(mrzParsed.entries[0].nationality, "IDN");
  assert.equal(mrzParsed.entries[0].gender, "M");
  assert.equal(mrzParsed.entries[0].dateOfBirth, "1981-04-15");
  assert.equal(mrzParsed.entries[0].passportExpiry, "2030-11-25");
  assert.equal(mrzParsed.entries[0].voucherCode, "SPJ-UMR-2026");
});

test("STORAGE-SCAN-01: Live /api/storage/scan parses real XLSX, CSV, and PDF master uploads into Manifestasi Data Jamaah", async () => {
  const baseUrl = "http://127.0.0.1:3000";
  const ExcelJS = (await import("exceljs")).default;
  const { PDFDocument, StandardFonts } = await import("pdf-lib");

  // 1. XLSX file via ExcelJS
  const wb = new ExcelJS.Workbook();
  const sheet = wb.addWorksheet("Manifest Jamaah");
  sheet.addRow(["No", "Nama Jamaah", "No. Paspor", "No. Visa", "Voucher / SPJ", "L/P", "Tgl Lahir", "Exp Paspor", "Kamar"]);
  sheet.addRow([1, "H. Ahmad Fauzi", "E4455667", "6012345678", "SPJ-XLS-001", "L", "1974-02-11", "2031-01-10", "QUAD"]);
  sheet.addRow([2, "Hj. Nurul Huda", "E8899001", "6087654321", "SPJ-XLS-001", "P", "1978-09-23", "2031-01-10", "DOUBLE"]);
  const xlsxBuf = Buffer.from(await wb.xlsx.writeBuffer());

  const xlsxRes = await fetch(`${baseUrl}/api/storage/scan`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      fileName: "master-passport-jamaah.xlsx",
      mimeType: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      docCategory: "PASSPORT",
      dataBase64: xlsxBuf.toString("base64"),
    }),
  });
  assert.equal(xlsxRes.status, 200);
  const xlsxJson = (await xlsxRes.json()) as {
    format: string;
    entries: Array<{ fullName: string; passportNumber: string; visaNumber: string; voucherCode: string }>;
  };
  assert.equal(xlsxJson.format, "XLSX");
  assert.equal(xlsxJson.entries.length, 2);
  assert.equal(xlsxJson.entries[0].fullName, "H. Ahmad Fauzi");
  assert.equal(xlsxJson.entries[0].passportNumber, "E4455667");
  assert.equal(xlsxJson.entries[1].voucherCode, "SPJ-XLS-001");

  // 2. Scanned PDF (via pdf-lib with text lines representing passport & visa manifest)
  const pdfDoc = await PDFDocument.create();
  const page = pdfDoc.addPage([595, 842]);
  const font = await pdfDoc.embedFont(StandardFonts.Helvetica);
  page.drawText("DAFTAR MANIFEST JAMAAH - VOUCHER: SPJ-PDF-2026", { x: 40, y: 780, size: 12, font });
  page.drawText("1. MUHAMMAD RIZKI   E5544332   6033221100   L   1990-06-15   QUAD", { x: 40, y: 745, size: 10, font });
  page.drawText("2. DEWI LESTARI     C1122334   6099112233   P   1992-08-20   DOUBLE", { x: 40, y: 725, size: 10, font });
  const pdfBuf = Buffer.from(await pdfDoc.save());

  const pdfRes = await fetch(`${baseUrl}/api/storage/scan`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      fileName: "scan-visa-manifest.pdf",
      mimeType: "application/pdf",
      docCategory: "VISA",
      dataBase64: pdfBuf.toString("base64"),
    }),
  });
  assert.equal(pdfRes.status, 200);
  const pdfJson = (await pdfRes.json()) as {
    format: string;
    entries: Array<{ fullName: string; passportNumber: string; visaNumber: string; voucherCode: string }>;
  };
  assert.equal(pdfJson.format, "PDF");
  assert.equal(pdfJson.entries.length, 2);
  assert.equal(pdfJson.entries[0].passportNumber, "E5544332");
  assert.equal(pdfJson.entries[0].visaNumber, "6033221100");
  assert.equal(pdfJson.entries[0].voucherCode, "SPJ-PDF-2026");
  assert.equal(pdfJson.entries[1].passportNumber, "C1122334");
});

test("CORRECTION-01: Reversal preserves negative signed math and Cancelled bookings isolate AR/AP to zero selisih", () => {
  // Cross-currency booking (SAR sell 10,000, rate 4,600) with USD payment + locked-rate reversal
  const crossBooking = {
    id: 991,
    reference: "HTL-CORR-991",
    service: "Hotel",
    description: "Pullman Zamzam Makkah",
    clientId: 101,
    vendorId: 201,
    currency: "SAR",
    clientCurrency: "SAR",
    vendorCurrency: "SAR",
    sell: "10000",
    hpp: "8000",
    invoiceDate: "2026-11-30",
    status: "Confirmed",
    serviceDetails: JSON.stringify({ manualExchangeRate: 4600 }),
  };

  const originalIn = {
    id: 5001,
    number: "PIN-26-TEST01",
    direction: "in",
    bookingId: 991,
    partyId: 101,
    transactionDate: "2026-11-30",
    description: "DP Uji",
    currency: "USD",
    amount: "1000.00",
    actualRate: "16100.0000",
    baseAmount: "16100000.00",
    originCurrency: "SAR",
    originRate: "4600.0000",
    originAmount: "3500.00",
    method: "Bank Transfer",
    accountId: 1,
    termin: 1,
    approvalStatus: "VOIDED",
    notes: null,
    attachmentName: null,
  };
  const reversalIn = {
    id: 5002,
    number: "REV-26-TEST01",
    direction: "in",
    bookingId: 991,
    partyId: 101,
    transactionDate: "2026-11-30",
    description: "Reversal DP Uji",
    currency: "USD",
    amount: "-1000.00",
    actualRate: "16100.0000",
    baseAmount: "-16100000.00",
    originCurrency: "SAR",
    originRate: "4600.0000",
    originAmount: "-3500.00",
    method: "Bank Transfer",
    accountId: 1,
    termin: null,
    approvalStatus: "REVERSAL",
    notes: null,
    attachmentName: null,
  };

  const makeParty = (id: number, name: string, kind: string) => ({
    id,
    name,
    kind,
    code: `P-${id}`,
    status: "Active",
    email: null,
    phone: null,
    address: null,
    city: null,
    country: null,
    website: null,
    taxNumber: null,
    picName: null,
    picRole: null,
    picPhone: null,
    picEmail: null,
    billingAddress: null,
    paymentTerms: 14,
    preferredCurrency: "SAR",
    bankName: null,
    bankAccountName: null,
    bankAccountNumber: null,
  });
  const testParties = [makeParty(101, "Agen Uji", "client"), makeParty(201, "Vendor Uji", "vendor")];

  const convOrig = convertPaymentToOriginCurrency(originalIn, "SAR", 4600, 10000);
  const convRev = convertPaymentToOriginCurrency(reversalIn, "SAR", 4600, 10000);
  assert.equal(convOrig.convertedAmount, 3500);
  assert.equal(convRev.convertedAmount, -3500);
  assert.equal(convOrig.baseIdr + convRev.baseIdr, 0);

  const prog = computeBookingSideProgress(crossBooking, [originalIn, reversalIn], "in");
  assert.equal(prog.paidOriginal, 0);
  assert.equal(prog.paidIdr, 0);
  assert.equal(prog.remainingOriginal, 10000);
  assert.equal(prog.percentage, 0);

  // Payout guard still treats net remaining balance as 0 after reversal
  const guardAfterVoid = evaluateVendorPayoutGuard({
    bookingPayments: [originalIn, reversalIn],
    sellCurrency: "SAR",
    costCurrency: "SAR",
    payoutAmount: 100,
    payoutRate: 4600,
    payoutCurrency: "SAR",
  });
  assert.equal(guardAfterVoid.allowed, false);
  assert.equal(guardAfterVoid.approvedIn, 0);

  // Cancelled booking isolation in progress & statements
  const cancelledBooking = { ...crossBooking, status: "Cancelled" };
  const cancelledProg = computeBookingSideProgress(cancelledBooking, [originalIn, reversalIn], "in");
  assert.equal(cancelledProg.totalBill, 0);
  assert.equal(cancelledProg.remainingOriginal, 0);

  const stmtActive = computeStatementData({
    bookings: [cancelledBooking],
    payments: [originalIn, reversalIn],
    parties: testParties,
    accounts: [{ id: 1, name: "BSI Operasional", currency: "IDR" }],
    filters: {
      tab: "Client",
      partyId: "all",
      serviceKey: "ALL",
      bookingId: "all",
      paymentStatus: "ALL",
      datePreset: "ALL",
      dateFrom: "",
      dateTo: "",
      transactionKind: "ALL",
      showRunningBalance: true,
      showTenorInfo: false,
    },
  });
  assert.equal(stmtActive.summary.totalDebit, 0);
  assert.equal(stmtActive.summary.totalCredit, 0);
  assert.equal(stmtActive.summary.netBalance, 0);

  // Single-booking audit still shows ledger entries canceling out to exact 0
  const stmtAudit = computeStatementData({
    bookings: [cancelledBooking],
    payments: [originalIn, reversalIn],
    parties: testParties,
    accounts: [{ id: 1, name: "BSI Operasional", currency: "IDR" }],
    filters: {
      tab: "Client",
      partyId: "all",
      serviceKey: "ALL",
      bookingId: "991",
      paymentStatus: "ALL",
      datePreset: "ALL",
      dateFrom: "",
      dateTo: "",
      transactionKind: "ALL",
      showRunningBalance: true,
      showTenorInfo: false,
    },
  });
  assert.equal(stmtAudit.summary.totalDebit, 0);
  assert.equal(stmtAudit.summary.totalCredit, 0);
  assert.equal(stmtAudit.summary.netBalance, 0);
});

test("CORRECTION-02: Live API Void/Reversal, Pindah Buku (Re-allocate), and Booking Correction (Cancel & Replace) yield zero cash selisih", async () => {
  const baseUrl = "http://127.0.0.1:3000";
  const wsBeforeRes = await fetch(`${baseUrl}/api/workspace`);
  assert.equal(wsBeforeRes.status, 200);
  const wsBefore = (await wsBeforeRes.json()) as {
    parties: Array<{ id: number; kind: string }>;
    accounts: Array<{ id: number; currency: string; openingBalance: string }>;
    payments: Array<{ accountId: number; direction: string; baseAmount: string }>;
  };

  const client = wsBefore.parties.find((p) => p.kind === "client");
  const vendor = wsBefore.parties.find((p) => p.kind === "vendor");
  const account = wsBefore.accounts.find((a) => a.currency === "IDR") || wsBefore.accounts[0];
  assert.ok(client && vendor && account, "Seeded client, vendor, and account required");

  const getCashDeltaForAccount = (pays: Array<{ accountId: number; direction: string; baseAmount: string }>, accId: number) =>
    pays
      .filter((p) => p.accountId === accId)
      .reduce((sum, p) => sum + Number(p.baseAmount || 0) * (p.direction === "in" ? 1 : -1), 0);

  const initialAccCash = getCashDeltaForAccount(wsBefore.payments, account.id);
  const createdBookingIds: number[] = [];

  try {
    // 1. Create Booking A & Booking B
    const createBooking = async (desc: string, sellRate: number, costRate: number) => {
      const res = await fetch(`${baseUrl}/api/bookings`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          service: "Ticket",
          description: desc,
          clientId: client.id,
          vendorId: vendor.id,
          clientCurrency: "SAR",
          vendorCurrency: "SAR",
          sellRate,
          costRate,
          quantities: { pax: 10 },
          airline: "Saudia",
          route: "CGK - JED",
          manualExchangeRate: 4500,
          invoiceDate: "2026-11-30",
        }),
      });
      assert.equal(res.status, 201);
      const json = (await res.json()) as { booking: { id: number; reference: string } };
      createdBookingIds.push(json.booking.id);
      return json.booking;
    };

    const bookingA = await createBooking("Correction Test A", 500, 400); // Sell SAR 5,000, HPP SAR 4,000
    const bookingB = await createBooking("Correction Test B", 600, 450); // Sell SAR 6,000, HPP SAR 4,500

    // 2. Pay In + Pay Out on Booking A
    const payInRes = await fetch(`${baseUrl}/api/payments`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        direction: "in",
        transactionDate: "2026-11-30",
        bookingId: bookingA.id,
        partyId: client.id,
        currency: "SAR",
        amount: 2000,
        actualRate: 4500,
        accountId: account.id,
        method: "Bank Transfer",
        termin: 1,
        description: "DP Termin 1 Salah Input",
      }),
    });
    assert.equal(payInRes.status, 201);
    const payInJson = (await payInRes.json()) as { payment: { id: number; number: string } };

    const payOutRes = await fetch(`${baseUrl}/api/payments`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        direction: "out",
        transactionDate: "2026-11-30",
        bookingId: bookingA.id,
        partyId: vendor.id,
        currency: "SAR",
        amount: 1000,
        actualRate: 4500,
        accountId: account.id,
        method: "Bank Transfer",
        termin: 1,
        description: "Bayar Vendor Termin 1",
      }),
    });
    assert.equal(payOutRes.status, 201);
    const payOutJson = (await payOutRes.json()) as { payment: { id: number } };

    // 3. Payout Guard must block voiding Pay In while Pay Out depends on it
    const blockedVoidRes = await fetch(`${baseUrl}/api/payments/${payInJson.payment.id}/void`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ reason: "Coba void sebelum out", correctionDate: "2026-11-30" }),
    });
    assert.equal(blockedVoidRes.status, 400);

    // 4. Void Pay Out first, then void Pay In -> Account cash returns to exact initialAccCash
    const voidOutRes = await fetch(`${baseUrl}/api/payments/${payOutJson.payment.id}/void`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ reason: "Batalkan payout salah", correctionDate: "2026-11-30" }),
    });
    assert.equal(voidOutRes.status, 200);

    const voidInRes = await fetch(`${baseUrl}/api/payments/${payInJson.payment.id}/void`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ reason: "Batalkan payin salah", correctionDate: "2026-11-30" }),
    });
    assert.equal(voidInRes.status, 200);
    const voidInJson = (await voidInRes.json()) as {
      voidedPayment: { approvalStatus: string };
      reversalPayment: { approvalStatus: string; amount: string };
    };
    assert.equal(voidInJson.voidedPayment.approvalStatus, "VOIDED");
    assert.equal(voidInJson.reversalPayment.approvalStatus, "REVERSAL");
    assert.equal(Number(voidInJson.reversalPayment.amount), -2000);

    const wsAfterVoid = (await (await fetch(`${baseUrl}/api/workspace`)).json()) as typeof wsBefore;
    assert.equal(getCashDeltaForAccount(wsAfterVoid.payments, account.id), initialAccCash);

    // 5. Re-record Termin 1 cleanly (verifying termin 1 slot reopened) & Reallocate to Booking B
    const retryInRes = await fetch(`${baseUrl}/api/payments`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        direction: "in",
        transactionDate: "2026-11-30",
        bookingId: bookingA.id,
        partyId: client.id,
        currency: "SAR",
        amount: 2500,
        actualRate: 4520,
        accountId: account.id,
        method: "Bank Transfer",
        termin: 1,
        description: "Salah pilih Booking A seharusnya B",
      }),
    });
    assert.equal(retryInRes.status, 201);
    const retryInJson = (await retryInRes.json()) as { payment: { id: number; baseAmount: string } };

    const wsBeforeRealloc = (await (await fetch(`${baseUrl}/api/workspace`)).json()) as typeof wsBefore;
    const cashWithRetry = getCashDeltaForAccount(wsBeforeRealloc.payments, account.id);
    assert.equal(cashWithRetry, initialAccCash + 2500 * 4520);

    const reallocRes = await fetch(`${baseUrl}/api/payments/${retryInJson.payment.id}/reallocate`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        targetBookingId: bookingB.id,
        reason: "Salah pilih ref booking saat input kas",
        correctionDate: "2026-11-30",
      }),
    });
    assert.equal(reallocRes.status, 200);
    const reallocJson = (await reallocRes.json()) as {
      reallocatedPayment: { bookingId: number; amount: string; actualRate: string };
    };
    assert.equal(reallocJson.reallocatedPayment.bookingId, bookingB.id);
    assert.equal(Number(reallocJson.reallocatedPayment.amount), 2500);

    const wsAfterRealloc = (await (await fetch(`${baseUrl}/api/workspace`)).json()) as typeof wsBefore;
    assert.equal(
      getCashDeltaForAccount(wsAfterRealloc.payments, account.id),
      cashWithRetry,
      "Reallocate must have ZERO cash balance impact"
    );

    // 6. Booking Correction (mode: 'replace') on Booking B creates Booking C, moves 2500 SAR to C, cancels B
    const replaceRes = await fetch(`${baseUrl}/api/bookings/${bookingB.id}/correction`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        mode: "replace",
        reason: "Koreksi nominal jual & deskripsi paket",
        correctionDate: "2026-11-30",
        reallocatePayments: true,
        replacement: {
          reference: `${bookingB.reference}-CORR`,
          clientId: client.id,
          vendorId: vendor.id,
          description: "Correction Test C (Corrected)",
          clientCurrency: "SAR",
          vendorCurrency: "SAR",
          sell: 7000,
          hpp: 5000,
          invoiceDate: "2026-11-30",
        },
      }),
    });
    assert.equal(replaceRes.status, 200);
    const replaceJson = (await replaceRes.json()) as {
      cancelledBooking: { status: string };
      replacementBooking: { id: number; status: string };
      reallocatedCount: number;
    };
    createdBookingIds.push(replaceJson.replacementBooking.id);
    assert.equal(replaceJson.cancelledBooking.status, "Cancelled");
    assert.equal(replaceJson.reallocatedCount, 1);

    const wsAfterReplace = (await (await fetch(`${baseUrl}/api/workspace`)).json()) as typeof wsBefore;
    assert.equal(getCashDeltaForAccount(wsAfterReplace.payments, account.id), cashWithRetry);

    // 7. Booking Correction (mode: 'cancel') on Booking C auto-reverses 2500 SAR and restores cash to exact initialAccCash
    const cancelRes = await fetch(`${baseUrl}/api/bookings/${replaceJson.replacementBooking.id}/correction`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        mode: "cancel",
        reason: "Batal total transaksi uji",
        correctionDate: "2026-11-30",
        reversePayments: true,
      }),
    });
    assert.equal(cancelRes.status, 200);
    const cancelJson = (await cancelRes.json()) as {
      cancelledBooking: { status: string };
      reversedCount: number;
    };
    assert.equal(cancelJson.cancelledBooking.status, "Cancelled");
    assert.equal(cancelJson.reversedCount, 1);

    const wsFinal = (await (await fetch(`${baseUrl}/api/workspace`)).json()) as typeof wsBefore;
    assert.equal(
      getCashDeltaForAccount(wsFinal.payments, account.id),
      initialAccCash,
      "Final cash balance after full void + replace + cancel must match initial baseline with ZERO discrepancy"
    );
  } finally {
    for (const bId of createdBookingIds) {
      await db.delete(paymentsTable).where(eq(paymentsTable.bookingId, bId));
      await db.delete(bookingsTable).where(eq(bookingsTable.id, bId));
    }
  }
});

test("MASTER-BOOKING-01: Master export formula safety, append-only re-upload skip, FX/rounding auto-reconciliation, and payout guard", async () => {
  assert.equal(safeSpreadsheetString("=SUM(A1:A2)"), "'=SUM(A1:A2)");
  assert.equal(safeSpreadsheetString("+123"), "'+123");

  const existingParties = [
    { id: 1, name: "Agen Utama", kind: "client", code: "AG-01", preferredCurrency: "SAR" },
    { id: 2, name: "Vendor Makkah", kind: "vendor", code: "VN-01", preferredCurrency: "SAR" },
  ];
  const existingAccounts = [
    { id: 10, code: "101", name: "BSI Operasional", type: "ASSET", currency: "IDR", openingBalance: "100000000" },
  ];
  const existingBookings = [
    {
      id: 501,
      reference: "BK-EXIST-501",
      service: "Hotel",
      description: "=HYPERLINK(\"bad\") Pullman Makkah",
      clientId: 1,
      vendorId: 2,
      currency: "SAR",
      clientCurrency: "SAR",
      vendorCurrency: "SAR",
      sell: "5000.00",
      hpp: "4000.00",
      serviceDetails: JSON.stringify({ manualExchangeRate: 4500 }),
      invoiceDate: "2026-11-25",
      status: "Confirmed",
    },
  ];
  const existingPayments = [
    {
      id: 901,
      number: "PIN-26-501",
      direction: "in",
      transactionDate: "2026-11-26",
      partyId: 1,
      bookingId: 501,
      description: "DP 50%",
      currency: "SAR",
      amount: "2500.00",
      actualRate: "4500.0000",
      baseAmount: "11250000.00",
      originCurrency: "SAR",
      originRate: "4500.0000",
      originAmount: "2500.00",
      method: "Bank Transfer",
      accountId: 10,
      termin: 1,
      approvalStatus: "APPROVED",
      notes: "",
    },
  ];

  // 1. Export XLSX and verify round-trip is strictly append-only (0 inserts, 0 changes)
  const exportedXlsx = await buildMasterBookingExportFile({
    format: "xlsx",
    mode: "data",
    bookings: existingBookings,
    payments: existingPayments,
    parties: existingParties,
    accounts: existingAccounts,
  });
  assert.ok(exportedXlsx.buffer.length > 1000);

  const parsedRoundTrip = await parseMasterUploadBuffer({
    fileName: exportedXlsx.filename,
    buffer: exportedXlsx.buffer,
  });
  assert.equal(parsedRoundTrip.bookings.length, 1);
  assert.equal(parsedRoundTrip.payments.length, 1);

  const roundTripPlan = planMasterBookingImport({
    parsed: parsedRoundTrip,
    existingBookings,
    existingPayments,
    existingParties,
    existingAccounts,
  });
  assert.equal(roundTripPlan.summary.newBookingsCount, 0);
  assert.equal(roundTripPlan.summary.skippedExistingBookingsCount, 1);
  assert.equal(roundTripPlan.summary.newPaymentsCount, 0);
  assert.equal(roundTripPlan.summary.skippedExistingPaymentsCount, 1);
  assert.equal(roundTripPlan.reportReconciliation.cashEquationDiscrepancyIdr, 0);
  assert.equal(roundTripPlan.reportReconciliation.isBalanced, true);

  // 2. Upload JSON containing existing booking (tampered sell amount ignored!) + new booking + FX rounding payment
  const uploadJson = Buffer.from(
    JSON.stringify({
      bookings: [
        {
          reference: "BK-EXIST-501",
          service: "Hotel",
          description: "Attempted Overwrite Should Skip",
          client_name: "Agen Utama",
          vendor_name: "Vendor Makkah",
          sell_amount: 999999,
          hpp_amount: 1,
        },
        {
          reference: "BK-NEW-601",
          service: "Ticket",
          description: "Saudia Group CGK-JED",
          client_name: "Agen Baru Auto CRM",
          vendor_name: "Vendor Makkah",
          invoice_date: "2026-11-30",
          client_currency: "SAR",
          sell_amount: 1000,
          vendor_currency: "SAR",
          hpp_amount: 800,
          manual_rate: 4500,
        },
      ],
      payments: [
        // Remaining on BK-EXIST-501 is SAR 2500. Upload SAR 2500.35 -> auto-snaps to SAR 2500.00!
        {
          booking_reference: "BK-EXIST-501",
          direction: "in",
          transaction_date: "2026-11-30",
          currency: "SAR",
          amount: 2500.35,
        },
        // Full pay-in on BK-NEW-601 + vendor pay-out
        {
          booking_reference: "BK-NEW-601",
          direction: "in",
          transaction_date: "2026-11-30",
          currency: "SAR",
          amount: 1000,
          actual_rate: 4500,
        },
        {
          booking_reference: "BK-NEW-601",
          direction: "out",
          transaction_date: "2026-11-30",
          currency: "SAR",
          amount: 800,
          actual_rate: 4500,
        },
      ],
    }),
    "utf8"
  );

  const parsedNew = await parseMasterUploadBuffer({
    fileName: "master-upload.json",
    buffer: uploadJson,
  });
  const planNew = planMasterBookingImport({
    parsed: parsedNew,
    existingBookings,
    existingPayments,
    existingParties,
    existingAccounts,
    options: {
      autoCreateParties: true,
      autoReconcileRounding: true,
      capToRemaining: true,
      defaultAccountId: 10,
    },
  });

  assert.equal(planNew.errors.length, 0);
  assert.equal(planNew.summary.skippedExistingBookingsCount, 1);
  assert.equal(planNew.summary.newBookingsCount, 1);
  assert.equal(planNew.summary.newPartiesCount, 1);
  assert.equal(planNew.summary.newPaymentsCount, 3);
  assert.equal(planNew.reportReconciliation.isBalanced, true);
  assert.equal(planNew.reportReconciliation.cashEquationDiscrepancyIdr, 0);
  assert.equal(planNew.reportReconciliation.after.totalClientReceivableIdr, 0);
  assert.equal(planNew.reportReconciliation.after.totalVendorPayableIdr, 18000000); // HPP 4000 * 4500 on BK-EXIST-501 unpaid

  const snappedPay = planNew.paymentActions.find((p) => p.bookingReference === "BK-EXIST-501");
  assert.ok(snappedPay);
  assert.equal(snappedPay.adjustedAmount, 2500);
  assert.equal(snappedPay.termin, 2);
  assert.ok(snappedPay.adjustments.length >= 1);

  // 3. Payout guard blocks OUT payment if IN funds are insufficient
  const blockedOutParsed = await parseMasterUploadBuffer({
    fileName: "blocked-out.json",
    buffer: Buffer.from(
      JSON.stringify({
        bookings: [],
        payments: [
          {
            booking_reference: "BK-EXIST-501",
            direction: "out",
            transaction_date: "2026-11-30",
            currency: "SAR",
            amount: 3500,
            actual_rate: 4500,
          },
        ],
      }),
      "utf8"
    ),
  });
  const blockedPlan = planMasterBookingImport({
    parsed: blockedOutParsed,
    existingBookings,
    existingPayments,
    existingParties,
    existingAccounts,
  });
  assert.ok(blockedPlan.errors.length > 0);
  assert.equal(blockedPlan.summary.blockedPaymentsCount, 1);

  // 4. Follow-up modes: ignoreInvalidRows skips blocked rows safely; commitBookingsOnly defers payments
  const validOnlyPlan = planMasterBookingImport({
    parsed: parsedNew,
    existingBookings,
    existingPayments,
    existingParties,
    existingAccounts,
    options: { ignoreInvalidRows: true },
  });
  assert.equal(validOnlyPlan.errors.length, 0);
  assert.equal(validOnlyPlan.summary.newBookingsCount, 1);

  const bookingsOnlyPlan = planMasterBookingImport({
    parsed: parsedNew,
    existingBookings,
    existingPayments,
    existingParties,
    existingAccounts,
    options: { commitBookingsOnly: true, ignoreInvalidRows: true },
  });
  assert.equal(bookingsOnlyPlan.errors.length, 0);
  assert.equal(bookingsOnlyPlan.summary.newBookingsCount, 1);
  assert.equal(bookingsOnlyPlan.summary.newPaymentsCount, 0);
  assert.equal(bookingsOnlyPlan.reportReconciliation.isBalanced, true);
  assert.equal(bookingsOnlyPlan.reportReconciliation.cashEquationDiscrepancyIdr, 0);

  const scanCsv = buildMasterScanAuditCsv(planNew, "test-scan.xlsx");
  assert.ok(scanCsv.includes("RINGKASAN HASIL SCAN MASTER BOOKING"));
  assert.ok(scanCsv.includes("BK-NEW-601"));
});

test("MASTER-BOOKING-02: Live API export/preview/import preserves existing data 100% and reconciles final report to Rp 0 discrepancy", async () => {
  const baseUrl = "http://127.0.0.1:3000";

  // 1. Export endpoints (XLSX data, XLSX template, CSV)
  const [expDataRes, expTplRes, expCsvRes] = await Promise.all([
    fetch(`${baseUrl}/api/bookings/master-export?format=xlsx&mode=data`),
    fetch(`${baseUrl}/api/bookings/master-export?format=xlsx&mode=template`),
    fetch(`${baseUrl}/api/bookings/master-export?format=csv&mode=data`),
  ]);
  assert.equal(expDataRes.status, 200);
  assert.equal(expTplRes.status, 200);
  assert.equal(expCsvRes.status, 200);
  assert.ok((expDataRes.headers.get("content-type") || "").includes("spreadsheetml.sheet"));
  assert.ok((expCsvRes.headers.get("content-type") || "").includes("text/csv"));

  const expBuf = Buffer.from(await expDataRes.arrayBuffer());
  const parsedExp = await parseMasterUploadBuffer({
    fileName: "exported.xlsx",
    buffer: expBuf,
  });
  assert.ok(parsedExp.bookings.length >= 1, "Exported workbook must include bookings");

  // 2. Capture baseline workspace snapshot
  const wsBeforeRes = await fetch(`${baseUrl}/api/workspace`);
  assert.equal(wsBeforeRes.status, 200);
  const wsBefore = (await wsBeforeRes.json()) as {
    bookings: Array<{ id: number; reference: string; sell: string; description: string }>;
    payments: Array<{ id: number; number: string; baseAmount: string; direction: string; accountId: number }>;
    parties: Array<{ id: number; name: string; kind: string }>;
    accounts: Array<{ id: number; name: string; type: string; currency: string }>;
  };

  const sampleExistingBooking = wsBefore.bookings[0];
  const sampleVendor = wsBefore.parties.find((p) => p.kind === "vendor");
  const sampleAccount = wsBefore.accounts.find((a) => a.type === "ASSET" && a.currency === "IDR") || wsBefore.accounts[0];
  assert.ok(sampleExistingBooking && sampleVendor && sampleAccount);

  const uniqueTag = Date.now().toString(36).toUpperCase();
  const newBookingRef = `BK-MIMP-${uniqueTag}`;
  const newClientName = `Agen Master Test ${uniqueTag}`;

  let createdBookingId: number | null = null;
  let createdPartyId: number | null = null;

  try {
    // Build ExcelJS upload workbook mixing existing booking (with tampered values) + new booking + new payments
    const ExcelJS = (await import("exceljs")).default;
    const wb = new ExcelJS.Workbook();
    const wsB = wb.addWorksheet("Master_Bookings");
    wsB.addRow([
      "Reference",
      "Service",
      "Description",
      "Client_Name",
      "Vendor_Name",
      "Invoice_Date",
      "Client_Currency",
      "Sell_Amount",
      "Vendor_Currency",
      "HPP_Amount",
      "Manual_Rate",
      "Status",
    ]);
    wsB.addRow([
      sampleExistingBooking.reference,
      "Hotel",
      "DO_NOT_OVERWRITE_EXISTING_BOOKING",
      "Wrong Client",
      sampleVendor.name,
      "2026-11-30",
      "SAR",
      9999999,
      "SAR",
      1,
      4500,
      "Confirmed",
    ]);
    wsB.addRow([
      newBookingRef,
      "Hotel",
      `Master Import Test Hotel ${uniqueTag}`,
      newClientName,
      sampleVendor.name,
      "2026-11-30",
      "SAR",
      2000,
      "SAR",
      1500,
      4500,
      "Confirmed",
    ]);

    const wsP = wb.addWorksheet("Payment_History");
    wsP.addRow([
      "Payment_Number",
      "Booking_Reference",
      "Direction",
      "Transaction_Date",
      "Currency",
      "Amount",
      "Actual_Rate",
      "Origin_Rate",
      "Account_Name",
      "Description",
    ]);
    // Cross-currency IDR payment of Rp 9,000,500 @ 4,500 (2,000.11 SAR -> auto-reconciled to 2,000.00 SAR remaining)
    wsP.addRow([
      "",
      newBookingRef,
      "in",
      "2026-11-30",
      "IDR",
      9000500,
      1,
      4500,
      sampleAccount.name,
      "Pelunasan IDR Lintas Kurs",
    ]);
    // Vendor payout SAR 1,500 @ 4,500 = Rp 6,750,000
    wsP.addRow([
      "",
      newBookingRef,
      "out",
      "2026-11-30",
      "SAR",
      1500,
      4500,
      4500,
      sampleAccount.name,
      "Pelunasan Vendor SAR",
    ]);

    const uploadBuf = Buffer.from(await wb.xlsx.writeBuffer());
    const uploadB64 = uploadBuf.toString("base64");

    // 3. Dry-run Preview
    const previewRes = await fetch(`${baseUrl}/api/bookings/master-import/preview`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        fileName: `master-${uniqueTag}.xlsx`,
        fileDataBase64: uploadB64,
        options: {
          autoCreateParties: true,
          autoReconcileRounding: true,
          capToRemaining: true,
          defaultAccountId: sampleAccount.id,
        },
      }),
    });
    assert.equal(previewRes.status, 200);
    const previewJson = (await previewRes.json()) as {
      ok: boolean;
      plan: {
        summary: {
          newBookingsCount: number;
          skippedExistingBookingsCount: number;
          newPaymentsCount: number;
          newPartiesCount: number;
        };
        reportReconciliation: {
          isBalanced: boolean;
          cashEquationDiscrepancyIdr: number;
          delta: { payInIdr: number; payOutIdr: number; cashAssetsDeltaIdr: number };
        };
        errors: string[];
      };
    };
    assert.equal(previewJson.ok, true);
    assert.equal(previewJson.plan.errors.length, 0);
    assert.equal(previewJson.plan.summary.skippedExistingBookingsCount, 1);
    assert.equal(previewJson.plan.summary.newBookingsCount, 1);
    assert.equal(previewJson.plan.summary.newPaymentsCount, 2);
    assert.equal(previewJson.plan.summary.newPartiesCount, 1);
    assert.equal(previewJson.plan.reportReconciliation.isBalanced, true);
    assert.equal(previewJson.plan.reportReconciliation.cashEquationDiscrepancyIdr, 0);
    assert.equal(previewJson.plan.reportReconciliation.delta.payInIdr, 9000500);
    assert.equal(previewJson.plan.reportReconciliation.delta.payOutIdr, 6750000);
    assert.equal(previewJson.plan.reportReconciliation.delta.cashAssetsDeltaIdr, 2250500);

    // 4. Commit Import
    const commitRes = await fetch(`${baseUrl}/api/bookings/master-import`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        fileName: `master-${uniqueTag}.xlsx`,
        fileDataBase64: uploadB64,
        options: {
          autoCreateParties: true,
          autoReconcileRounding: true,
          capToRemaining: true,
          defaultAccountId: sampleAccount.id,
        },
      }),
    });
    assert.equal(commitRes.status, 201);
    const commitJson = (await commitRes.json()) as {
      ok: boolean;
      createdBookingsCount: number;
      createdPaymentsCount: number;
      createdPartiesCount: number;
      skippedBookingsCount: number;
    };
    assert.equal(commitJson.createdBookingsCount, 1);
    assert.equal(commitJson.createdPaymentsCount, 2);
    assert.equal(commitJson.createdPartiesCount, 1);
    assert.equal(commitJson.skippedBookingsCount, 1);

    // 5. Verify workspace reflects exact reconciliation and untouched existing data
    const wsAfterRes = await fetch(`${baseUrl}/api/workspace`);
    assert.equal(wsAfterRes.status, 200);
    const wsAfter = (await wsAfterRes.json()) as typeof wsBefore;

    const existingBookingAfter = wsAfter.bookings.find((b) => b.id === sampleExistingBooking.id);
    assert.ok(existingBookingAfter);
    assert.equal(existingBookingAfter.sell, sampleExistingBooking.sell);
    assert.equal(existingBookingAfter.description, sampleExistingBooking.description);

    const createdBooking = wsAfter.bookings.find((b) => b.reference === newBookingRef);
    assert.ok(createdBooking);
    createdBookingId = createdBooking.id;

    const createdParty = wsAfter.parties.find((p) => p.name === newClientName);
    assert.ok(createdParty);
    createdPartyId = createdParty.id;

    const sumCash = (pays: typeof wsBefore.payments) =>
      pays.reduce((s, p) => s + Number(p.baseAmount || 0) * (p.direction === "in" ? 1 : -1), 0);
    assert.equal(
      sumCash(wsAfter.payments) - sumCash(wsBefore.payments),
      2250500,
      "Live cash net delta after master import must match preview reconciliation with 0 discrepancy"
    );

    // 6. Re-running preview on the same workbook is 100% idempotent (0 new bookings, 0 new payments)
    const idempRes = await fetch(`${baseUrl}/api/bookings/master-import/preview`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        fileName: `master-${uniqueTag}.xlsx`,
        fileDataBase64: uploadB64,
      }),
    });
    assert.equal(idempRes.status, 200);
    const idempJson = (await idempRes.json()) as typeof previewJson;
    assert.equal(idempJson.plan.summary.newBookingsCount, 0);
    assert.equal(idempJson.plan.summary.newPaymentsCount, 0);
  } finally {
    if (createdBookingId) {
      await db.delete(paymentsTable).where(eq(paymentsTable.bookingId, createdBookingId));
      await db.delete(bookingsTable).where(eq(bookingsTable.id, createdBookingId));
    }
    if (createdPartyId) {
      await db.delete(partiesTable).where(eq(partiesTable.id, createdPartyId));
    }
  }
});

test("ACTUAL-TENOR-01: Tenor defaults to ACTUAL cash realization with prevailing exchange rates (no mandatory %)", () => {
  const defaultSched = computeTenorSchedule(10000, 4600, "SAR", undefined, "2026-12-01");
  assert.equal(defaultSched.tenorType, "ACTUAL");
  assert.equal(defaultSched.milestones[0].percentage, 0);

  const bk = {
    id: 777,
    reference: "BK-ACT-777",
    service: "Hotel",
    description: "Order Hotel Grup Desember",
    clientId: 1,
    currency: "SAR",
    clientCurrency: "SAR",
    vendorCurrency: "SAR",
    sell: "8000",
    hpp: "6000",
    invoiceDate: "2026-12-01",
    serviceDetails: JSON.stringify({
      hotelName: "Pullman Zamzam",
      hotelCity: "Makkah",
      quantities: { rooms: 4, nights: 5 },
      sellRate: 400,
      costRate: 300,
      manualExchangeRate: 4500,
    }),
  };

  const fallbackTenor = extractPaymentTenorFromBooking(bk);
  assert.equal(fallbackTenor?.tenorType, "ACTUAL");

  const actualPays = [
    {
      id: 1,
      number: "PAY-IN-ACT-1",
      direction: "in",
      bookingId: 777,
      transactionDate: "2026-12-02",
      currency: "SAR",
      amount: "2000",
      actualRate: "4500",
      baseAmount: "9000000",
      originCurrency: "SAR",
      originRate: "4500",
      originAmount: "2000",
      termin: 1,
      method: "Bank Transfer",
      description: "Pembayaran tahap 1",
    },
    {
      id: 2,
      number: "PAY-IN-ACT-2",
      direction: "in",
      bookingId: 777,
      transactionDate: "2026-12-05",
      currency: "IDR",
      amount: "13800000",
      actualRate: "1",
      baseAmount: "13800000",
      originCurrency: "SAR",
      originRate: "4600",
      originAmount: "3000",
      termin: 2,
      method: "Bank Transfer",
      description: "Pembayaran tahap 2 (IDR)",
    },
  ];

  const summary = computeActualCashTenorSummary(bk, actualPays, "in");
  assert.equal(summary.mode, "ACTUAL_PAYMENT_REALIZATION");
  assert.equal(summary.entries.length, 2);
  assert.equal(summary.totalPaidOrigin, 5000);
  assert.equal(summary.totalPaidIdr, 22800000);
  assert.equal(summary.realizedPercentage, 62.5);
  assert.equal(summary.remainingOrigin, 3000);
  assert.equal(summary.remainingPercentage, 37.5);
  assert.equal(summary.weightedEffectiveRate, 4560); // 22,800,000 / 5,000

  const snapshot = buildActualPaymentTenorSnapshot(bk, actualPays);
  assert.equal(snapshot.tenorType, "ACTUAL");
  assert.equal(snapshot.manualExchangeRate, 4560);
  assert.equal(snapshot.milestones.length, 3); // 2 actual tranches + 1 open balance
  assert.equal(snapshot.milestones[0].prevailingRate, 4500);
  assert.equal(snapshot.milestones[1].paymentCurrency, "IDR");
  assert.equal(snapshot.milestones[2].amountOriginal, 3000);

  const finSummary = computeBookingFinancialSummary(bk, actualPays);
  assert.equal(finSummary.tenor?.tenorType, "ACTUAL");
  assert.equal(finSummary.tenor?.milestones.length, 3);

  const receipt = buildReceiptFromBookingOrPayment({
    booking: bk,
    payment: actualPays[1],
    payments: actualPays,
    party: { id: 1, name: "Agen Demo" },
  });
  assert.match(receipt.paymentTermin, /Realisasi Aktual/);
  assert.doesNotMatch(receipt.paymentTermin, /30%|40%/);
});

test("MASTER-BOOKING-03: Master import records service specifications strictly in serviceDetails, separate from Order Description", async () => {
  const existingParties = [
    { id: 1, name: "Agen Utama", kind: "client", code: "CLI-01", preferredCurrency: "SAR" },
    { id: 2, name: "Vendor Hotel Saudi", kind: "vendor", code: "VND-01", preferredCurrency: "SAR" },
  ];
  const existingAccounts = [
    { id: 10, name: "Bank IDR", code: "1101", type: "ASSET", currency: "IDR", openingBalance: "0" },
  ];

  const payloadBuffer = Buffer.from(
    JSON.stringify({
      bookings: [
        {
          reference: "BK-SPEC-888",
          service: "Hotel",
          description: "Order Akomodasi Umrah Grup Awal Musim",
          hotel_name: "Hilton Suites Jabal Omar",
          hotel_city: "Makkah",
          room_types: "Quad, Double",
          qty_rooms: 5,
          qty_nights: 4,
          sell_rate: 600,
          cost_rate: 500,
          service_spec_detail: "3 Quad + 2 Double Fullboard Ramadhan",
          notes: "Request high floor",
          client_name: "Agen Utama",
          vendor_name: "Vendor Hotel Saudi",
          invoice_date: "2026-12-01",
          client_currency: "SAR",
          sell_amount: 12000,
          vendor_currency: "SAR",
          hpp_amount: 10000,
          manual_rate: 4600,
        },
      ],
      payments: [
        {
          booking_reference: "BK-SPEC-888",
          direction: "in",
          transaction_date: "2026-12-02",
          currency: "SAR",
          amount: 4000,
          actual_rate: 4650,
          description: "Pembayaran aktual tahap 1",
        },
      ],
    }),
    "utf8"
  );

  const parsed = await parseMasterUploadBuffer({
    fileName: "master-spec.json",
    buffer: payloadBuffer,
  });

  const plan = planMasterBookingImport({
    parsed,
    existingBookings: [],
    existingPayments: [],
    existingParties,
    existingAccounts,
    options: { defaultAccountId: 10 },
  });

  assert.equal(plan.errors.length, 0);
  const ba = plan.bookingActions.find((b) => b.reference === "BK-SPEC-888");
  assert.ok(ba && ba.payload);
  assert.equal(ba.payload.description, "Order Akomodasi Umrah Grup Awal Musim");
  assert.ok(!ba.payload.description.includes("Hilton Suites Jabal Omar"));

  const sd = JSON.parse(ba.payload.serviceDetails) as {
    hotelName?: string;
    hotelCity?: string;
    roomTypes?: string[];
    quantities?: Record<string, number>;
    sellRate?: number;
    costRate?: number;
    itemSummary?: string;
    notes?: string;
    paymentTenor?: { tenorType?: string; manualExchangeRate?: number; milestones?: Array<{ prevailingRate?: number; amountBaseIdr?: number }> };
  };

  assert.equal(sd.hotelName, "Hilton Suites Jabal Omar");
  assert.equal(sd.hotelCity, "Makkah");
  assert.deepEqual(sd.roomTypes, ["Quad", "Double"]);
  assert.equal(sd.quantities?.rooms, 5);
  assert.equal(sd.quantities?.nights, 4);
  assert.equal(sd.sellRate, 600);
  assert.equal(sd.costRate, 500);
  assert.match(sd.itemSummary || "", /3 Quad \+ 2 Double Fullboard Ramadhan/);
  assert.equal(sd.notes, "Request high floor");

  assert.equal(sd.paymentTenor?.tenorType, "ACTUAL");
  assert.equal(sd.paymentTenor?.manualExchangeRate, 4650);
  assert.equal(sd.paymentTenor?.milestones?.[0]?.prevailingRate, 4650);
  assert.equal(sd.paymentTenor?.milestones?.[0]?.amountBaseIdr, 4000 * 4650);

  const scanCsv = buildMasterScanAuditCsv(plan, "master-spec.json");
  assert.ok(scanCsv.includes("Deskripsi_Order"));
  assert.ok(scanCsv.includes("Rincian_Item_Layanan"));
  assert.ok(scanCsv.includes("Order Akomodasi Umrah Grup Awal Musim"));
  assert.ok(scanCsv.includes("Hilton Suites Jabal Omar"));
});

test("MASTER-BOOKING-04: Decodes raw key=value Hotel specs (including truncated sellDo) & builds unified Detail Spesifikasi across all 7 product types", async () => {
  const existingParties = [
    { id: 1, name: "Agen Utama", kind: "client", code: "CLI-01", preferredCurrency: "SAR" },
    { id: 2, name: "Vendor Hotel Saudi", kind: "vendor", code: "VND-01", preferredCurrency: "SAR" },
  ];
  const existingAccounts = [
    { id: 10, name: "Bank IDR", code: "1101", type: "ASSET", currency: "IDR", openingBalance: "0" },
  ];

  // 1. Exact truncated string reported by user + sell/hpp totals (1*500 + 3*550 + 4*600 = 4550/night * 5 nights = 22750 HPP)
  const rawTruncatedHotel =
    "Hotel booking; OLAYAN AL HARAM; buyDoubleQty=1; buyDoubleRate=500 | buyTripleQty=3; buyTripleRate=550 | buyQuadQty=4; buyQuadRate=600 | buyQuintQty=0; buyQuintRate=0 | buyBedQty=0; buyBedRate=0 | buyExtraBedQty=0; buyExtraBedRate=0 | sellDo";

  const parsedTruncated = parseEncodedServiceSpecString("Hotel", rawTruncatedHotel, 27400, 22750);
  assert.equal(parsedTruncated.isEncoded, true);
  assert.equal(parsedTruncated.hotelName, "OLAYAN AL HARAM");
  assert.equal(parsedTruncated.quantities.rooms, 8);
  assert.equal(parsedTruncated.quantities.nights, 5);
  assert.equal(parsedTruncated.multiRoomType, "1 Double, 3 Triple, 4 Quad");
  assert.equal(parsedTruncated.hotelRoomItems?.length, 3);
  assert.equal(parsedTruncated.sellRate, 685);
  assert.equal(parsedTruncated.costRate, 568.75);

  const profileTruncated = resolveBookingSpecProfile({
    service: "Hotel",
    description: rawTruncatedHotel,
    sell: 27400,
    hpp: 22750,
    clientCurrency: "SAR",
    vendorCurrency: "SAR",
  });
  assert.equal(profileTruncated.serviceLabel, "Hotel");
  assert.equal(profileTruncated.quantityPrimary, "8 Room × 5 Nights");
  assert.equal(profileTruncated.quantityBreakdown, "1 Double, 3 Triple, 4 Quad");
  assert.equal(profileTruncated.unitSellRate, 685);
  assert.equal(profileTruncated.unitCostRate, 568.75);
  assert.equal(profileTruncated.totalSell, 27400);
  assert.equal(profileTruncated.totalCost, 22750);
  assert.ok(!profileTruncated.cleanOrderDescription.includes("buyDoubleQty"));
  assert.ok(!profileTruncated.cleanItemSummary.includes("sellDo"));

  // 2. Full Master Upload (>240 chars raw string) does NOT truncate mid-token during CSV/JSON scan
  const fullEncodedHotel =
    "Hotel booking; OLAYAN AL HARAM; hotelCity=Madinah; nights=5; buyDoubleQty=1; buyDoubleRate=500 | buyTripleQty=3; buyTripleRate=550 | buyQuadQty=4; buyQuadRate=600 | buyQuintQty=0; buyQuintRate=0 | buyBedQty=0; buyBedRate=0 | sellDoubleQty=1; sellDoubleRate=600 | sellTripleQty=3; sellTripleRate=660 | sellQuadQty=4; sellQuadRate=725";

  const payloadBuffer = Buffer.from(
    JSON.stringify({
      bookings: [
        {
          reference: "BK-OLAYAN-01",
          service: "Hotel",
          description: fullEncodedHotel,
          client_name: "Agen Utama",
          vendor_name: "Vendor Hotel Saudi",
          invoice_date: "2026-12-01",
          client_currency: "SAR",
          sell_amount: 27300,
          vendor_currency: "SAR",
          hpp_amount: 22750,
        },
      ],
    }),
    "utf8"
  );

  const parsed = await parseMasterUploadBuffer({ fileName: "olayan-master.json", buffer: payloadBuffer });
  const plan = planMasterBookingImport({
    parsed,
    existingBookings: [],
    existingPayments: [],
    existingParties,
    existingAccounts,
    options: { defaultAccountId: 10 },
  });

  assert.equal(plan.errors.length, 0);
  const ba = plan.bookingActions[0];
  assert.ok(ba && ba.specProfile && ba.payload);
  assert.equal(ba.specProfile.quantityPrimary, "8 Room × 5 Nights");
  assert.equal(ba.specProfile.quantityBreakdown, "1 Double, 3 Triple, 4 Quad");
  assert.equal(ba.specProfile.hotelName, "OLAYAN AL HARAM");
  assert.equal(ba.specProfile.hotelCity, "Madinah");
  assert.ok(!ba.description.includes("buyDoubleQty"));
  assert.ok(!ba.payload.description.includes("buyDoubleQty"));
  assert.equal(ba.payload.description, "Hotel — OLAYAN AL HARAM");

  const importedSd = JSON.parse(ba.payload.serviceDetails) as {
    hotelName?: string;
    hotelRoomItems?: Array<{ roomType: string; rooms: number; costRate: number; sellRate: number }>;
  };
  assert.equal(importedSd.hotelName, "OLAYAN AL HARAM");
  assert.equal(importedSd.hotelRoomItems?.length, 3);
  assert.deepEqual(
    importedSd.hotelRoomItems?.map((r) => ({ rt: r.roomType, q: r.rooms, c: r.costRate, s: r.sellRate })),
    [
      { rt: "Double", q: 1, c: 500, s: 600 },
      { rt: "Triple", q: 3, c: 550, s: 660 },
      { rt: "Quad", q: 4, c: 600, s: 725 },
    ]
  );

  // 3. Verify all remaining 6 product types produce clean Detail Spesifikasi Item Layanan profiles
  const visaProfile = resolveBookingSpecProfile({
    service: "Visa",
    description: "Visa Umroh Grup Desember",
    sell: 28000,
    hpp: 21500,
    clientCurrency: "SAR",
    vendorCurrency: "SAR",
    serviceDetails: JSON.stringify({
      visaProduct: "Visa All-In Armada",
      quantities: { pax: 40 },
      fullGroup: 45,
      chargeSeat: 150,
      hppVisaOnly: 518.75,
      sellRate: 700,
      costRate: 537.5,
    }),
  });
  assert.equal(visaProfile.quantityPrimary, "40 Pax");
  assert.match(visaProfile.quantityBreakdown || "", /Full Group 45 Pax \(Kosong 5 Seat\)/);
  assert.equal(visaProfile.unitSellRate, 700);
  assert.equal(visaProfile.unitSellLabel, "/ Pax");

  const ticketProfile = resolveBookingSpecProfile({
    service: "Ticket",
    description: "Tiket Saudia Sub-Jed",
    sell: 300000000,
    hpp: 260000000,
    clientCurrency: "IDR",
    vendorCurrency: "IDR",
    serviceDetails: JSON.stringify({
      airline: "Saudia Airlines",
      route: "SUB-JED-SUB",
      quantities: { pax: 20 },
    }),
  });
  assert.equal(ticketProfile.quantityPrimary, "20 Kursi / Pax");
  assert.equal(ticketProfile.quantityBreakdown, "Saudia Airlines · SUB-JED-SUB");
  assert.equal(ticketProfile.unitSellRate, 15000000);
  assert.equal(ticketProfile.unitCostRate, 13000000);

  const haramainProfile = resolveBookingSpecProfile({
    service: "Haramain",
    description: "HHR Group A",
    sell: 4500,
    hpp: 3600,
    clientCurrency: "SAR",
    vendorCurrency: "SAR",
    serviceDetails: JSON.stringify({ route: "Makkah → Madinah", quantities: { pax: 30 } }),
  });
  assert.equal(haramainProfile.quantityPrimary, "30 Kursi / Pax");
  assert.equal(haramainProfile.unitSellRate, 150);
  assert.equal(haramainProfile.unitCostRate, 120);
  assert.equal(haramainProfile.unitSellLabel, "/ Kursi");

  const vehicleProfile = resolveBookingSpecProfile({
    service: "Vehicle",
    description: "Sewa Bus Fullboard",
    sell: 24000,
    hpp: 18000,
    clientCurrency: "SAR",
    vendorCurrency: "SAR",
    serviceDetails: JSON.stringify({ vehicleType: "Bus 49 Seat", armadaRoute: "JED-MAK-MED-JED", quantities: { units: 2, days: 8 } }),
  });
  assert.equal(vehicleProfile.quantityPrimary, "2 Unit × 8 Hari");
  assert.equal(vehicleProfile.quantityBreakdown, "Bus 49 Seat · JED-MAK-MED-JED");
  assert.equal(vehicleProfile.unitSellRate, 1500);
  assert.equal(vehicleProfile.unitCostRate, 1125);
  assert.equal(vehicleProfile.unitSellLabel, "/ Unit / Hari");

  const tourProfile = resolveBookingSpecProfile({
    service: "LA / City Tour",
    description: "City Tour Thaif + Al-Ula",
    sell: 18000,
    hpp: 13500,
    clientCurrency: "SAR",
    vendorCurrency: "SAR",
    serviceDetails: JSON.stringify({ packageName: "Thaif + Museum Wahyu", quantities: { pax: 30, days: 2 } }),
  });
  assert.equal(tourProfile.quantityPrimary, "30 Pax × 2 Hari");
  assert.equal(tourProfile.unitSellRate, 300);
  assert.equal(tourProfile.unitCostRate, 225);
  assert.equal(tourProfile.unitSellLabel, "/ Pax / Hari");

  const laB2bProfile = resolveBookingSpecProfile({
    service: "LA B2B",
    description: "Paket LA B2B 9 Hari",
    sell: 135000,
    hpp: 112500,
    clientCurrency: "SAR",
    vendorCurrency: "SAR",
    serviceDetails: JSON.stringify({
      isLaB2B: true,
      packageName: "Paket LA B2B Reguler",
      paxTotal: 45,
      daysTotal: 9,
      quantities: { pax: 45, days: 9 },
      laComponents: [
        { id: "1", type: "hotel_makkah", name: "Pullman", description: "Pullman 4N", startDate: "2026-12-01", daysOrNights: 4, quantity: 10, unit: "kamar", sellRate: 1500, costRate: 1200, subtotalSell: 60000, subtotalCost: 48000 },
      ],
    }),
  });
  assert.equal(laB2bProfile.quantityPrimary, "45 Pax × 9 Hari");
  assert.equal(laB2bProfile.unitSellRate, 3000);
  assert.equal(laB2bProfile.unitCostRate, 2500);
  assert.equal(laB2bProfile.unitSellLabel, "/ Pax");
});

test("CONTRACT-AVG-RATE-01: Temporary initial contract rate auto-updates to Math.ceil average across active payments (unit + live API)", async () => {
  // 1. Unit verification matching user's exact example: 4850 initial, 3x termin (4850, 4830, 4775) -> 4819
  const sampleBooking = {
    id: 9090,
    reference: "BK-AVG-TEST",
    service: "Hotel",
    description: "Test Auto Kurs Rata-rata",
    clientId: 1,
    vendorId: 2,
    currency: "SAR",
    clientCurrency: "SAR",
    vendorCurrency: "SAR",
    sell: "3000",
    hpp: "2400",
    invoiceDate: "2026-12-01",
    serviceDetails: JSON.stringify({
      manualExchangeRate: 4850,
      vendorExchangeRate: 4850,
      initialContractRate: 4850,
      contractRateMode: "TEMPORARY",
    }),
  };

  const beforePays = computeBookingAverageTransactionRate(sampleBooking, [], "in");
  assert.equal(beforePays.effectiveRate, 4850);
  assert.equal(beforePays.isTemporary, true);
  assert.equal(beforePays.transactionCount, 0);

  const threeTermins = [
    {
      id: 1,
      number: "PIN-AVG-1",
      direction: "in",
      bookingId: 9090,
      transactionDate: "2026-12-01",
      currency: "SAR",
      amount: "1000",
      actualRate: "4850",
      baseAmount: "4850000",
      termin: 1,
      method: "Bank Transfer",
      description: "Termin 1",
    },
    {
      id: 2,
      number: "PIN-AVG-2",
      direction: "in",
      bookingId: 9090,
      transactionDate: "2026-12-02",
      currency: "SAR",
      amount: "1000",
      actualRate: "4830",
      baseAmount: "4830000",
      termin: 2,
      method: "Bank Transfer",
      description: "Termin 2",
    },
    {
      id: 3,
      number: "PIN-AVG-3",
      direction: "in",
      bookingId: 9090,
      transactionDate: "2026-12-03",
      currency: "SAR",
      amount: "1000",
      actualRate: "4775",
      baseAmount: "4775000",
      termin: 3,
      method: "Bank Transfer",
      description: "Termin 3",
    },
    // Admin fee non-booking payment must never pollute FX averaging
    {
      id: 4,
      number: "POUT-ADM-999",
      direction: "out",
      bookingId: null,
      transactionDate: "2026-12-03",
      currency: "IDR",
      amount: "150000",
      actualRate: "1",
      baseAmount: "150000",
      method: "REMITTANCE_ADMIN_FEE",
      description: "Biaya Admin Remittance",
      notes: "[REMITTANCE_ADMIN_FEE|REF:BK-AVG-TEST]",
    },
  ];

  const afterPays = computeBookingAverageTransactionRate(sampleBooking, threeTermins, "in");
  assert.equal(afterPays.isTemporary, false);
  assert.equal(afterPays.transactionCount, 3);
  assert.deepEqual(afterPays.rates, [4850, 4830, 4775]);
  assert.equal(afterPays.effectiveRate, 4819);
  assert.equal(afterPays.averageRate, 4819);
  assert.equal(resolveBookingOriginRate(sampleBooking, "in", threeTermins), 4819);

  const finSum = computeBookingFinancialSummary(sampleBooking, threeTermins);
  assert.equal(finSum.bookingRate, 4819);
  assert.equal(finSum.totalSellIdr, 3000 * 4819);

  // 2. Live API verification
  const baseUrl = "http://127.0.0.1:3000";
  const wsRes = await fetch(`${baseUrl}/api/workspace`);
  assert.equal(wsRes.status, 200);
  const ws = (await wsRes.json()) as {
    parties: Array<{ id: number; name: string; kind: string }>;
    accounts: Array<{ id: number; name: string; type: string; currency: string }>;
  };
  const client = ws.parties.find((p) => p.kind === "client");
  const vendor = ws.parties.find((p) => p.kind === "vendor");
  const account = ws.accounts.find((a) => a.type === "ASSET" && a.currency === "IDR") || ws.accounts[0];
  assert.ok(client && vendor && account);

  let createdBookingId: number | null = null;
  const createdPaymentIds: number[] = [];

  try {
    const createBookingRes = await fetch(`${baseUrl}/api/bookings`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        service: "Hotel",
        clientId: client.id,
        vendorId: vendor.id,
        description: "Test Kurs Sementara Live API",
        clientCurrency: "SAR",
        vendorCurrency: "SAR",
        invoiceDate: "2026-12-01",
        quantities: { rooms: 3, nights: 5 },
        sellRate: 200,
        costRate: 150,
        manualExchangeRate: 4850,
        tenorType: "ACTUAL",
      }),
    });
    assert.equal(createBookingRes.status, 201);
    const createdBookingJson = (await createBookingRes.json()) as {
      booking: {
        id: number;
        serviceDetails: string;
      };
    };
    createdBookingId = createdBookingJson.booking.id;
    const initialSd = JSON.parse(createdBookingJson.booking.serviceDetails) as {
      manualExchangeRate?: number;
      initialContractRate?: number;
      contractRateMode?: string;
    };
    assert.equal(initialSd.manualExchangeRate, 4850);
    assert.equal(initialSd.initialContractRate, 4850);
    assert.equal(initialSd.contractRateMode, "TEMPORARY");

    // Record 3x Termin Pay In: 4850, 4830, 4775
    for (const [idx, r] of [4850, 4830, 4775].entries()) {
      const pRes: Response = await fetch(`${baseUrl}/api/payments`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          direction: "in",
          transactionDate: `2026-12-0${idx + 1}`,
          partyId: client.id,
          bookingId: createdBookingId,
          description: `Termin ${idx + 1} Kurs ${r}`,
          currency: "SAR",
          amount: 1000,
          actualRate: r,
          method: "Bank Transfer",
          accountId: account.id,
          termin: idx + 1,
        }),
      });
      assert.equal(pRes.status, 201);
      const pJson = (await pRes.json()) as { payment: { id: number } };
      createdPaymentIds.push(pJson.payment.id);
    }

    const wsAfter3Res = await fetch(`${baseUrl}/api/workspace`);
    const wsAfter3 = (await wsAfter3Res.json()) as {
      bookings: Array<{ id: number; serviceDetails: string }>;
    };
    const updatedBooking3 = wsAfter3.bookings.find((b) => b.id === createdBookingId);
    assert.ok(updatedBooking3);
    const sdAfter3 = JSON.parse(updatedBooking3.serviceDetails) as {
      manualExchangeRate?: number;
      initialContractRate?: number;
      contractRateMode?: string;
      contractRateHistory?: number[];
      paymentTenor?: { manualExchangeRate?: number };
    };
    assert.equal(sdAfter3.initialContractRate, 4850);
    assert.equal(sdAfter3.manualExchangeRate, 4819);
    assert.equal(sdAfter3.paymentTenor?.manualExchangeRate, 4819);
    assert.equal(sdAfter3.contractRateMode, "AVERAGE_ACTUAL_PAYMENTS");
    assert.deepEqual(sdAfter3.contractRateHistory, [4850, 4830, 4775]);

    // Void the 3rd payment (4775) -> average should recalculate to Math.ceil((4850 + 4830)/2) = 4840
    const voidRes = await fetch(`${baseUrl}/api/payments/${createdPaymentIds[2]}/void`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ reason: "Uji hitung ulang rata-rata kurs saat void" }),
    });
    assert.equal(voidRes.status, 200);

    const wsAfterVoidRes = await fetch(`${baseUrl}/api/workspace`);
    const wsAfterVoid = (await wsAfterVoidRes.json()) as {
      bookings: Array<{ id: number; serviceDetails: string }>;
    };
    const updatedBookingVoid = wsAfterVoid.bookings.find((b) => b.id === createdBookingId);
    assert.ok(updatedBookingVoid);
    const sdAfterVoid = JSON.parse(updatedBookingVoid.serviceDetails) as {
      manualExchangeRate?: number;
      contractRateHistory?: number[];
    };
    assert.equal(sdAfterVoid.manualExchangeRate, 4840);
    assert.deepEqual(sdAfterVoid.contractRateHistory, [4850, 4830]);
  } finally {
    if (createdBookingId) {
      await db.delete(paymentsTable).where(eq(paymentsTable.bookingId, createdBookingId));
      await db.delete(bookingsTable).where(eq(bookingsTable.id, createdBookingId));
    }
    if (createdPaymentIds.length > 0) {
      await db.delete(paymentsTable).where(inArray(paymentsTable.id, createdPaymentIds));
    }
  }
});

test("REMITTANCE-ADMIN-FEE-01: Remittance admin fee option records non-booking fee without altering booking/invoice balance or FX average", async () => {
  const baseUrl = "http://127.0.0.1:3000";
  const wsBeforeRes = await fetch(`${baseUrl}/api/workspace`);
  assert.equal(wsBeforeRes.status, 200);
  const wsBefore = (await wsBeforeRes.json()) as {
    parties: Array<{ id: number; name: string; kind: string }>;
    accounts: Array<{ id: number; name: string; type: string; currency: string; openingBalance: string }>;
    remittances: Array<{ id: number; name: string; status: string }>;
    payments: Array<{ id: number; number: string; accountId: number; direction: string; baseAmount: string }>;
  };

  const client = wsBefore.parties.find((p) => p.kind === "client");
  const vendor = wsBefore.parties.find((p) => p.kind === "vendor");
  const account = wsBefore.accounts.find((a) => a.type === "ASSET" && a.currency === "IDR") || wsBefore.accounts[0];
  const remittance = wsBefore.remittances.find((r) => r.status === "Active");
  assert.ok(client && vendor && account && remittance);

  let createdBookingId: number | null = null;
  const createdPaymentIds: number[] = [];

  try {
    // Create booking (Sell 2000 SAR, HPP 1500 SAR, temp rate 4850) + Pay In 2000 SAR @ 4850
    const bkRes = await fetch(`${baseUrl}/api/bookings`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        service: "Hotel",
        clientId: client.id,
        vendorId: vendor.id,
        description: "Test Remittance Admin Fee Non-Booking",
        clientCurrency: "SAR",
        vendorCurrency: "SAR",
        invoiceDate: "2026-12-01",
        quantities: { rooms: 2, nights: 5 },
        sellRate: 200,
        costRate: 150,
        manualExchangeRate: 4850,
        tenorType: "ACTUAL",
      }),
    });
    assert.equal(bkRes.status, 201);
    const bkJson = (await bkRes.json()) as { booking: { id: number; reference: string } };
    createdBookingId = bkJson.booking.id;

    const pinRes = await fetch(`${baseUrl}/api/payments`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        direction: "in",
        transactionDate: "2026-12-01",
        partyId: client.id,
        bookingId: createdBookingId,
        description: "Pay In Client Full",
        currency: "SAR",
        amount: 2000,
        actualRate: 4850,
        method: "Bank Transfer",
        accountId: account.id,
        termin: 1,
      }),
    });
    assert.equal(pinRes.status, 201);
    const pinJson = (await pinRes.json()) as { payment: { id: number } };
    createdPaymentIds.push(pinJson.payment.id);

    // 1. Standalone Remittance Admin Fee Only (with bookingId provided as optional memo reference)
    const adminOnlyRes = await fetch(`${baseUrl}/api/payments`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        direction: "out",
        transactionDate: "2026-12-02",
        partyId: vendor.id,
        bookingId: createdBookingId,
        description: "Biaya Admin Remittance Non-Booking",
        currency: "IDR",
        amount: 250000,
        actualRate: 1,
        method: "Remittance",
        remittanceId: remittance.id,
        remittanceAdminOption: "ADMIN_FEE_ONLY",
        accountId: account.id,
      }),
    });
    assert.equal(adminOnlyRes.status, 201);
    const adminOnlyResJson = (await adminOnlyRes.json()) as {
      payment: {
        id: number;
        number: string;
        bookingId: number | null;
        termin: number | null;
        notes: string | null;
      };
    };
    const adminOnlyPay = adminOnlyResJson.payment;
    createdPaymentIds.push(adminOnlyPay.id);
    assert.ok(adminOnlyPay.number.startsWith("POUT-ADM-"));
    assert.equal(adminOnlyPay.bookingId, null);
    assert.equal(adminOnlyPay.termin, null);
    assert.equal(isRemittanceAdminFeePayment(adminOnlyPay), true);
    assert.match(adminOnlyPay.notes || "", new RegExp(`REF:${bkJson.booking.reference}`));

    // 2. Vendor Payout + Companion Separate Admin Fee (ADMIN_FEE_WITH_PAYOUT)
    const comboRes = await fetch(`${baseUrl}/api/payments`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        direction: "out",
        transactionDate: "2026-12-02",
        partyId: vendor.id,
        bookingId: createdBookingId,
        description: "Bayar Vendor 500 SAR + Admin",
        currency: "SAR",
        amount: 500,
        actualRate: 4800,
        method: "Remittance",
        remittanceId: remittance.id,
        remittanceAdminOption: "ADMIN_FEE_WITH_PAYOUT",
        adminFeeAmount: 150000,
        adminFeeCurrency: "IDR",
        adminFeeRate: 1,
        adminFeeAccountId: account.id,
        adminFeeDescription: "Biaya Admin Pengiriman Vendor",
        accountId: account.id,
        termin: 1,
      }),
    });
    assert.equal(comboRes.status, 201);
    const comboJson = (await comboRes.json()) as {
      payment: { id: number; number: string; bookingId: number | null };
      adminFeePayment: { id: number; number: string; bookingId: number | null; baseAmount: string } | null;
    };
    createdPaymentIds.push(comboJson.payment.id);
    assert.equal(comboJson.payment.bookingId, createdBookingId);
    assert.ok(comboJson.adminFeePayment);
    createdPaymentIds.push(comboJson.adminFeePayment.id);
    assert.ok(comboJson.adminFeePayment.number.startsWith("POUT-ADM-"));
    assert.equal(comboJson.adminFeePayment.bookingId, null);

    // Verify workspace state: booking billing & vendor progress remain clean (only 500 SAR out, zero admin fees in booking progress or statements)
    const wsAfterRes = await fetch(`${baseUrl}/api/workspace`);
    assert.equal(wsAfterRes.status, 200);
    const wsAfter = (await wsAfterRes.json()) as {
      bookings: Parameters<typeof computeStatementData>[0]["bookings"];
      payments: Parameters<typeof computeStatementData>[0]["payments"];
      parties: Parameters<typeof computeStatementData>[0]["parties"];
      accounts: Parameters<typeof computeStatementData>[0]["accounts"];
      transfers: Array<{ id: number; paymentId: number; remittanceId: number; status: string }>;
    };

    const targetBk = wsAfter.bookings.find((b) => b.id === createdBookingId);
    assert.ok(targetBk);
    assert.equal(Number(targetBk.sell), 2000);
    assert.equal(Number(targetBk.hpp), 1500);

    const outProgress = computeBookingSideProgress(targetBk, wsAfter.payments, "out");
    assert.equal(outProgress.paidOriginal, 500);
    assert.equal(outProgress.remainingOriginal, 1000);

    const vendorAvg = computeBookingAverageTransactionRate(targetBk, wsAfter.payments, "out");
    assert.equal(vendorAvg.effectiveRate, 4800);
    assert.equal(vendorAvg.transactionCount, 1);

    // Transfer legs exist for both standalone admin fee and companion admin fee + vendor payout
    assert.ok(wsAfter.transfers.some((t) => t.paymentId === adminOnlyPay.id));
    assert.ok(wsAfter.transfers.some((t) => t.paymentId === comboJson.payment.id));
    assert.ok(wsAfter.transfers.some((t) => t.paymentId === comboJson.adminFeePayment!.id));

    // Vendor Statement excludes POUT-ADM-* Non-Booking admin fees so vendor billing statement is unaffected
    const vendorStmt = computeStatementData({
      bookings: [targetBk],
      payments: wsAfter.payments.filter((p) => createdPaymentIds.includes(p.id)),
      parties: wsAfter.parties,
      accounts: wsAfter.accounts,
      filters: {
        tab: "Vendor",
        partyId: String(vendor.id),
        serviceKey: "ALL",
        bookingId: "ALL",
        paymentStatus: "ALL",
        datePreset: "ALL",
        dateFrom: "",
        dateTo: "",
        transactionKind: "ALL",
      },
    });
    assert.equal(vendorStmt.entries.some((e) => e.documentNumber.startsWith("POUT-ADM-")), false);
  } finally {
    if (createdPaymentIds.length > 0) {
      await db.delete(remittanceTransfersTable).where(inArray(remittanceTransfersTable.paymentId, createdPaymentIds));
      await db.delete(paymentsTable).where(inArray(paymentsTable.id, createdPaymentIds));
    }
    if (createdBookingId) {
      await db.delete(bookingsTable).where(eq(bookingsTable.id, createdBookingId));
    }
  }
});



