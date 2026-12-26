import { Router, type Response } from 'express';
import { asc, desc, eq } from 'drizzle-orm';
import { db } from '../db/index.ts';
import {
  accounts,
  appSettings,
  bookings,
  journalEntries,
  journalLines,
  parties,
  payments,
  remittanceTransfers,
  remittances,
  serviceVouchers,
  umrahBusAssignments,
  umrahBuses,
  umrahFlights,
  umrahGroups,
  umrahHotelStays,
  umrahHotels,
  umrahOperationalCosts,
  umrahPassengers,
  visaApplications,
  ziaratDepartures,
} from '../db/schema.ts';
import {
  MANAGEMENT_REPORT_SECTIONS,
  buildManagementReportCsv,
  buildManagementReportPdfBuffer,
  buildManagementReportXlsxBuffer,
  buildManagementReportsBundle,
  managementExportFilename,
  type CurrencyFilter,
  type ManagementReportSectionKey,
  type ReportAudience,
} from '../lib/management-reports.ts';
import { getVerifiedActor, type AuthRequest } from '../middleware/auth.ts';
import { extractRequestId, logSecurityEvent } from '../lib/security-log.ts';

export const managementReportsRouter = Router();

const VALID_SECTIONS = new Set<ManagementReportSectionKey>(
  MANAGEMENT_REPORT_SECTIONS.map((s) => s.key)
);

function isIsoDate(v: string): boolean {
  return /^\d{4}-\d{2}-\d{2}$/.test(v);
}

function resolveAudienceAndAuthorize(
  req: AuthRequest,
  res: Response,
  rawAudience: string,
  section?: ManagementReportSectionKey
): ReportAudience | null {
  const actor = getVerifiedActor(req);
  const canViewInternal = actor.role === 'admin' || actor.role === 'finance';
  const requested: ReportAudience =
    String(rawAudience || '').toUpperCase() === 'CUSTOMER_FACING'
      ? 'CUSTOMER_FACING'
      : 'INTERNAL';

  if (requested === 'INTERNAL' && !canViewInternal) {
    logSecurityEvent({
      level: 'warn',
      event: 'rbac_denied',
      requestId: extractRequestId(req.headers),
      actorUid: actor.uid,
      actorEmail: actor.email,
      actorRole: actor.role,
      method: req.method,
      path: req.originalUrl || req.path,
      statusCode: 403,
      reason: 'internal_management_report_denied',
    });
    res.status(403).json({
      error: 'Forbidden: Internal financial profitability reports require admin or finance role.',
      code: 'FORBIDDEN_INTERNAL_REPORT',
    });
    return null;
  }

  if (requested === 'CUSTOMER_FACING' && section) {
    const meta = MANAGEMENT_REPORT_SECTIONS.find((s) => s.key === section);
    if (meta?.internalOnly) {
      res.status(403).json({
        error: `Report section "${section}" is internal-only and cannot be exported as customer-facing.`,
        code: 'INTERNAL_SECTION_NOT_ALLOWED_FOR_CUSTOMER',
      });
      return null;
    }
  }

  return requested;
}

async function loadManagementSourceData() {
  const [
    allParties,
    allAccounts,
    allBookings,
    allPayments,
    allJournals,
    allLines,
    allRemittances,
    allTransfers,
    allGroups,
    allPassengers,
    allHotels,
    allStays,
    allFlights,
    allBuses,
    allBusAssign,
    allOpCosts,
    allVisas,
    allZiaratDeps,
    allVouchers,
    settingsRows,
  ] = await Promise.all([
    db
      .select({
        id: parties.id,
        name: parties.name,
        code: parties.code,
        kind: parties.kind,
        paymentTerms: parties.paymentTerms,
      })
      .from(parties)
      .orderBy(asc(parties.name)),
    db.select().from(accounts).orderBy(asc(accounts.code)),
    db
      .select({
        id: bookings.id,
        reference: bookings.reference,
        service: bookings.service,
        description: bookings.description,
        clientId: bookings.clientId,
        vendorId: bookings.vendorId,
        currency: bookings.currency,
        clientCurrency: bookings.clientCurrency,
        vendorCurrency: bookings.vendorCurrency,
        sell: bookings.sell,
        hpp: bookings.hpp,
        invoiceDate: bookings.invoiceDate,
        status: bookings.status,
        clientContractRate: bookings.clientContractRate,
        vendorContractRate: bookings.vendorContractRate,
        arJournalEntryId: bookings.arJournalEntryId,
        apJournalEntryId: bookings.apJournalEntryId,
      })
      .from(bookings)
      .orderBy(desc(bookings.invoiceDate), desc(bookings.id)),
    db
      .select({
        id: payments.id,
        number: payments.number,
        direction: payments.direction,
        transactionDate: payments.transactionDate,
        partyId: payments.partyId,
        bookingId: payments.bookingId,
        accountId: payments.accountId,
        description: payments.description,
        currency: payments.currency,
        amount: payments.amount,
        actualRate: payments.actualRate,
        baseAmount: payments.baseAmount,
        grossBaseIdr: payments.grossBaseIdr,
        feeBaseIdr: payments.feeBaseIdr,
        adminFeeBaseAmount: payments.adminFeeBaseAmount,
        netBaseIdr: payments.netBaseIdr,
        bankOutflowBaseIdr: payments.bankOutflowBaseIdr,
        feeBearer: payments.feeBearer,
        approvalStatus: payments.approvalStatus,
        journalEntryId: payments.journalEntryId,
        voidedByPaymentId: payments.voidedByPaymentId,
        reversesPaymentId: payments.reversesPaymentId,
        notes: payments.notes,
      })
      .from(payments)
      .orderBy(desc(payments.transactionDate), desc(payments.id)),
    db
      .select({
        id: journalEntries.id,
        journalNumber: journalEntries.journalNumber,
        entryDate: journalEntries.entryDate,
        sourceType: journalEntries.sourceType,
        sourceId: journalEntries.sourceId,
        status: journalEntries.status,
        description: journalEntries.description,
        reversesJournalId: journalEntries.reversesJournalId,
      })
      .from(journalEntries)
      .orderBy(desc(journalEntries.entryDate), desc(journalEntries.id)),
    db.select().from(journalLines),
    db
      .select({ id: remittances.id, name: remittances.name, code: remittances.code })
      .from(remittances)
      .orderBy(asc(remittances.name)),
    db
      .select({
        id: remittanceTransfers.id,
        paymentId: remittanceTransfers.paymentId,
        remittanceId: remittanceTransfers.remittanceId,
        status: remittanceTransfers.status,
        workflowStage: remittanceTransfers.workflowStage,
        requestedSarAmount: remittanceTransfers.requestedSarAmount,
        exchangeRate: remittanceTransfers.exchangeRate,
        adminFeeBaseIdr: remittanceTransfers.adminFeeBaseIdr,
        vendorId: remittanceTransfers.vendorId,
        vendorName: remittanceTransfers.vendorName,
        invoiceReference: remittanceTransfers.invoiceReference,
        sentDate: remittanceTransfers.sentDate,
        confirmedDate: remittanceTransfers.confirmedDate,
      })
      .from(remittanceTransfers),
    db
      .select({
        id: umrahGroups.id,
        groupCode: umrahGroups.groupCode,
        name: umrahGroups.name,
        departureDate: umrahGroups.departureDate,
        returnDate: umrahGroups.returnDate,
        paxTarget: umrahGroups.paxTarget,
        status: umrahGroups.status,
        bookingId: umrahGroups.bookingId,
      })
      .from(umrahGroups),
    db
      .select({
        id: umrahPassengers.id,
        groupId: umrahPassengers.groupId,
        status: umrahPassengers.status,
      })
      .from(umrahPassengers),
    db
      .select({
        id: umrahHotels.id,
        name: umrahHotels.name,
        city: umrahHotels.city,
        vendorPartyId: umrahHotels.vendorPartyId,
      })
      .from(umrahHotels),
    db
      .select({
        id: umrahHotelStays.id,
        groupId: umrahHotelStays.groupId,
        hotelId: umrahHotelStays.hotelId,
        bookingId: umrahHotelStays.bookingId,
        city: umrahHotelStays.city,
        checkInDate: umrahHotelStays.checkInDate,
        checkOutDate: umrahHotelStays.checkOutDate,
        status: umrahHotelStays.status,
      })
      .from(umrahHotelStays),
    db
      .select({
        id: umrahFlights.id,
        groupId: umrahFlights.groupId,
        direction: umrahFlights.direction,
        flightNumber: umrahFlights.flightNumber,
        scheduledAt: umrahFlights.scheduledAt,
        paxCount: umrahFlights.paxCount,
        status: umrahFlights.status,
      })
      .from(umrahFlights),
    db
      .select({
        id: umrahBuses.id,
        code: umrahBuses.code,
        capacity: umrahBuses.capacity,
        status: umrahBuses.status,
      })
      .from(umrahBuses),
    db
      .select({
        id: umrahBusAssignments.id,
        busId: umrahBusAssignments.busId,
        groupId: umrahBusAssignments.groupId,
        paxCount: umrahBusAssignments.paxCount,
        departureAt: umrahBusAssignments.departureAt,
        status: umrahBusAssignments.status,
      })
      .from(umrahBusAssignments),
    db
      .select({
        id: umrahOperationalCosts.id,
        groupId: umrahOperationalCosts.groupId,
        category: umrahOperationalCosts.category,
        baseAmountIdr: umrahOperationalCosts.baseAmountIdr,
        costDate: umrahOperationalCosts.costDate,
        paymentStatus: umrahOperationalCosts.paymentStatus,
      })
      .from(umrahOperationalCosts),
    db
      .select({
        id: visaApplications.id,
        applicationCode: visaApplications.applicationCode,
        bookingId: visaApplications.bookingId,
        applicantName: visaApplications.applicantName,
        visaType: visaApplications.visaType,
        status: visaApplications.status,
        submittedDate: visaApplications.submittedDate,
        issuedDate: visaApplications.issuedDate,
        expiryDate: visaApplications.expiryDate,
        currency: visaApplications.currency,
        providerCostIdr: visaApplications.providerCostIdr,
        sellPriceIdr: visaApplications.sellPriceIdr,
      })
      .from(visaApplications),
    db
      .select({
        id: ziaratDepartures.id,
        departureCode: ziaratDepartures.departureCode,
        departureDate: ziaratDepartures.departureDate,
        paxQuota: ziaratDepartures.paxQuota,
        paxBooked: ziaratDepartures.paxBooked,
        status: ziaratDepartures.status,
        sellPriceIdr: ziaratDepartures.sellPriceIdr,
        providerCostIdr: ziaratDepartures.providerCostIdr,
      })
      .from(ziaratDepartures),
    db
      .select({
        id: serviceVouchers.id,
        voucherCode: serviceVouchers.voucherNumber,
        status: serviceVouchers.status,
        issueDate: serviceVouchers.issueDate,
      })
      .from(serviceVouchers),
    db
      .select({ key: appSettings.key, value: appSettings.value })
      .from(appSettings)
      .where(eq(appSettings.key, 'crm_party_segments')),
  ]);

  let partySegments: Record<string, string> | null = null;
  const segRow = settingsRows.find((r) => r.key === 'crm_party_segments');
  if (segRow?.value) {
    try {
      partySegments = JSON.parse(segRow.value) as Record<string, string>;
    } catch {
      partySegments = null;
    }
  }

  let companyName = 'TAMIMA BUSINESS OPERATIONS';
  try {
    const [cp] = await db
      .select({ value: appSettings.value })
      .from(appSettings)
      .where(eq(appSettings.key, 'company_profile'));
    if (cp?.value) {
      const parsed = JSON.parse(cp.value) as { name?: string };
      if (parsed?.name) companyName = String(parsed.name);
    }
  } catch {
    // keep default
  }

  return {
    parties: allParties,
    partySegments,
    accounts: allAccounts,
    bookings: allBookings,
    payments: allPayments,
    journals: allJournals,
    journalLines: allLines,
    remittances: allRemittances,
    remittanceTransfers: allTransfers,
    umrahGroups: allGroups,
    umrahPassengers: allPassengers,
    umrahHotels: allHotels,
    umrahHotelStays: allStays,
    umrahFlights: allFlights,
    umrahBuses: allBuses,
    umrahBusAssignments: allBusAssign,
    umrahOpCosts: allOpCosts,
    visaApplications: allVisas,
    ziaratDepartures: allZiaratDeps,
    serviceVouchers: allVouchers,
    companyName,
  };
}

/**
 * GET /api/management-reports/overview
 */
managementReportsRouter.get('/overview', async (req, res) => {
  try {
    const audience = resolveAudienceAndAuthorize(
      req as AuthRequest,
      res,
      String(req.query.audience || 'INTERNAL')
    );
    if (!audience) return;

    const today = new Date().toISOString().slice(0, 10);
    const fromDate = isIsoDate(String(req.query.from || ''))
      ? String(req.query.from)
      : `${today.slice(0, 4)}-01-01`;
    const toDate = isIsoDate(String(req.query.to || ''))
      ? String(req.query.to)
      : today;
    const rawCur = String(req.query.currency || 'ALL').toUpperCase();
    const currency: CurrencyFilter =
      rawCur === 'IDR' || rawCur === 'SAR' || rawCur === 'USD' ? rawCur : 'ALL';
    const rawPartyId = Number(req.query.partyId);
    const partyId = Number.isInteger(rawPartyId) && rawPartyId > 0 ? rawPartyId : null;

    const source = await loadManagementSourceData();
    const bundle = buildManagementReportsBundle(source, {
      fromDate,
      toDate,
      currency,
      audience,
      partyId,
    });

    res.setHeader('Cache-Control', 'private, no-store');
    return res.json({
      companyName: source.companyName,
      sections: MANAGEMENT_REPORT_SECTIONS.filter((s) => audience === 'INTERNAL' || !s.internalOnly),
      report: bundle,
    });
  } catch (err) {
    console.error('Management reports overview error:', err);
    return res.status(500).json({ error: 'Unable to load management reports.' });
  }
});

/**
 * GET /api/management-reports/export?section=&format=csv|xlsx|pdf&from=&to=&currency=&audience=&partyId=
 */
managementReportsRouter.get('/export', async (req, res) => {
  try {
    const rawSection = String(req.query.section || 'executive').trim().toLowerCase() as ManagementReportSectionKey;
    const section: ManagementReportSectionKey = VALID_SECTIONS.has(rawSection) ? rawSection : 'executive';
    const format = String(req.query.format || 'xlsx').trim().toLowerCase();
    if (format !== 'csv' && format !== 'xlsx' && format !== 'pdf') {
      return res.status(400).json({ error: 'Invalid export format. Use csv, xlsx, or pdf.' });
    }

    const audience = resolveAudienceAndAuthorize(
      req as AuthRequest,
      res,
      String(req.query.audience || 'INTERNAL'),
      section
    );
    if (!audience) return;

    const today = new Date().toISOString().slice(0, 10);
    const fromDate = isIsoDate(String(req.query.from || ''))
      ? String(req.query.from)
      : `${today.slice(0, 4)}-01-01`;
    const toDate = isIsoDate(String(req.query.to || ''))
      ? String(req.query.to)
      : today;
    const rawCur = String(req.query.currency || 'ALL').toUpperCase();
    const currency: CurrencyFilter =
      rawCur === 'IDR' || rawCur === 'SAR' || rawCur === 'USD' ? rawCur : 'ALL';
    const rawPartyId = Number(req.query.partyId);
    const partyId = Number.isInteger(rawPartyId) && rawPartyId > 0 ? rawPartyId : null;

    const source = await loadManagementSourceData();
    const bundle = buildManagementReportsBundle(source, {
      fromDate,
      toDate,
      currency,
      audience,
      partyId,
    });

    const actor = getVerifiedActor(req);
    logSecurityEvent({
      level: 'info',
      event: 'management_report_exported',
      requestId: extractRequestId(req.headers),
      actorUid: actor.uid,
      actorEmail: actor.email,
      actorRole: actor.role,
      method: req.method,
      path: req.originalUrl || req.path,
      statusCode: 200,
      detail: { section, format, audience, currency, fromDate, toDate },
    });

    const filename = managementExportFilename(section, format, audience);
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Cache-Control', 'private, no-store');
    res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);

    if (format === 'csv') {
      const csv = buildManagementReportCsv(bundle, section);
      res.setHeader('Content-Type', 'text/csv; charset=utf-8');
      return res.send(csv);
    }

    if (format === 'pdf') {
      const pdfBytes = await buildManagementReportPdfBuffer(bundle, section, source.companyName);
      res.setHeader('Content-Type', 'application/pdf');
      return res.send(Buffer.from(pdfBytes));
    }

    const xlsxBuf = await buildManagementReportXlsxBuffer(bundle, section);
    res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
    return res.send(xlsxBuf);
  } catch (err) {
    console.error('Management reports export error:', err);
    return res.status(500).json({ error: 'Unable to export management report.' });
  }
});
