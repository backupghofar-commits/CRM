import { Router, Request, Response } from 'express';
import { db } from '../db/index.ts';
import {
  accounts,
  bookings,
  documents,
  hhrBookings,
  parties,
  payments,
  remittances,
  remittanceTransfers,
} from '../db/schema.ts';
import { and, count, desc, eq, ilike, inArray, or, sql } from 'drizzle-orm';
import {
  ASIA_SPECIAL_RATE,
  ensureSeed,
  getAttachment,
  getCompanyBrandingAsset,
  getCompanyFullBackup,
  getSettings,
  getWorkspaceData,
  isBrandingAssetRef,
  n,
  sanitizeSafeImageDataUrl,
  saveSettings,
  setAsNewCompany,
  today,
  type BrandingAssetKind,
  type CompanyProfile,
  type NewCompanyOptions,
} from '../lib/finance.ts';
import {
  sanitizeHotelMasterList,
  type HotelMasterItem,
} from '../lib/hotel-master.ts';
import {
  isServiceKey,
  SERVICE_FORMULAS,
  visaArmadaPerPax,
  computeHotelRoomItems,
  computeLaComponents,
  detectLaDoubleBookings,
  computeTenorSchedule,
  getDefaultManualRate,
  evaluateVendorPayoutGuard,
  convertPaymentToOriginCurrency,
  resolveBookingOriginRate,
  computeBookingSideProgress,
  isBookingCancelled,
  isPaymentVoidedOrReversal,
  isRemittanceAdminFeePayment,
  syncServiceDetailsWithAverageRates,
  type HotelRoomItem,
  type LaComponentItem,
  type LaComponentType,
  type ServiceDetails,
  type PaymentTenor,
} from '../lib/calc.ts';
import {
  buildClFromBooking,
  buildInvoiceFromBooking,
  buildInvoiceLinesFromBooking,
  buildReceiptFromBookingOrPayment,
  computeInvoiceTotals,
  computeLine,
  DEFAULT_IMPORTANT_NOTICE,
  DEFAULT_INVOICE_TERMS,
  DEFAULT_PRODUCT_DETAIL,
  invoiceToXls,
  normalizeInvoice,
  normalizeInvoiceCurrency,
  normalizeConfirmationLetter,
  normalizeCashReceipt,
  normalizeDocumentDesign,
  type DocumentDesignSettings,
  terbilangId,
} from '../lib/invoice.ts';
import {
  addHhrSourceDocument,
  createHhrBooking,
  getHhrBookingTreeByCode,
  normalizeBookingCode,
} from '../lib/hhr.ts';
import { getHhrManageData, HhrManageInputError } from '../lib/hhr-manage.ts';
import {
  extractQrForSourceDocument,
  getHhrQrExtraction,
  readHhrQrOriginalImage,
  HhrQrInputError,
  HhrQrNotFoundError,
} from '../lib/hhr-qr.ts';
import { QrProcessingError } from '../lib/hhr-qr-engine.ts';
import {
  extractOcrForSourceDocument,
  getHhrOcrExtraction,
  updateHhrOcrPageManualFields,
  HhrOcrInputError,
  HhrOcrNotFoundError,
} from '../lib/hhr-ocr.ts';
import { OcrProcessingError, ocrFilePages } from '../lib/hhr-ocr-engine.ts';
import {
  parseCsvBufferToRows,
  parseJamaahManifestFromSpreadsheetRows,
  parseJamaahManifestFromText,
  type ManifestScanResult,
} from '../lib/manifest-scanner.ts';
import ExcelJS from 'exceljs';
import {
  buildMasterBookingExportFile,
  parseMasterUploadBuffer,
  planMasterBookingImport,
  type MasterImportOptions,
  type MasterImportPlan,
} from '../lib/master-booking-transfer.ts';
import type { BookingDocCategory } from '../lib/firebase.ts';
import { updateHhrSourceDocumentProcessing } from '../lib/hhr.ts';
import {
  getReconciledBooking,
  getReconciliationForScope,
  HhrReconcileInputError,
  HhrReconcileNotFoundError,
  reconcileScope,
} from '../lib/hhr-reconcile.ts';
import {
  countScans,
  listScanHistory,
  performScan,
  ScanInputError,
} from '../lib/hhr-scan.ts';
import {
  archiveHhrReconciliations,
  deleteHhrReconciliations,
  getHhrTicketView,
  getHhrTicketViewsByBookingCode,
  listHhrTicketViews,
  updateHhrTicketPrice,
  updateHhrTicketFields,
  HhrTicketInputError,
  HhrTicketNotFoundError,
} from '../lib/hhr-ticket-view.ts';
import { buildHhrTicketPdf, type PdfQrImage } from '../lib/hhr-ticket-pdf.ts';
import type { HhrTicketView } from '../lib/hhr-ticket-model.ts';
import { PDFDocument } from 'pdf-lib';
import {
  listHhrAudit,
  recordHhrAudit,
  HhrAuditInputError,
} from '../lib/hhr-audit.ts';
import { randomUUID } from 'node:crypto';

export const apiRouter = Router();

const CURRENCIES = ['SAR', 'USD', 'IDR'];
const TYPES = ['INVOICE', 'VOUCHER', 'CL', 'RECEIPT', 'LETTER', 'OTHER'] as const;
type DocType = (typeof TYPES)[number];
const PREFIX: Record<DocType, string> = {
  INVOICE: 'INV',
  VOUCHER: 'VCH',
  CL: 'CL',
  RECEIPT: 'KWT',
  LETTER: 'LTR',
  OTHER: 'DOC',
};
const day = () => new Date().toISOString().slice(0, 10);
const safeFileName = (name: unknown) =>
  String(name || 'document').replace(/[\\/\r\n\0]/g, '_').slice(0, 255);

const parsePositiveInt = (value: unknown): number | null => {
  const num = typeof value === 'number' ? value : Number(String(value ?? '').trim());
  return Number.isInteger(num) && num > 0 ? num : null;
};

const MAX_UPLOAD_BYTES = 8 * 1024 * 1024;
const ALLOWED_OTHER_DOC_MIME = new Set([
  'application/pdf',
  'image/png',
  'image/jpeg',
  'image/webp',
  'text/plain',
  'text/csv',
  'application/msword',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  'application/vnd.ms-excel',
  'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
]);
const ALLOWED_HHR_IMPORT_MIME = new Set([
  'application/pdf',
  'image/png',
  'image/jpeg',
  'image/webp',
]);

class ApiHttpError extends Error {
  constructor(public readonly status: number, message: string) {
    super(message);
  }
}

const parseServiceDetails = (raw: string | null | undefined): Partial<ServiceDetails> & Record<string, unknown> => {
  if (!raw) return {};
  try {
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === 'object' && !Array.isArray(parsed)
      ? (parsed as Partial<ServiceDetails> & Record<string, unknown>)
      : {};
  } catch {
    return {};
  }
};

// Health check
apiRouter.get('/health', async (_req, res) => {
  try {
    await db.execute(sql`SELECT 1`);
    res.json({ ok: true });
  } catch (error) {
    console.error(error);
    res.status(500).json({ ok: false });
  }
});

// Workspace overview data
apiRouter.get('/workspace', async (_req, res) => {
  try {
    const data = await getWorkspaceData();
    res.json(data);
  } catch (error) {
    console.error('Workspace error:', error);
    res.status(500).json({ error: 'Unable to load workspace' });
  }
});

// Bookings
apiRouter.post('/bookings', async (req, res) => {
  try {
    await ensureSeed();
    const b = req.body;
    const clientId = Number(b.clientId);
    const vendorId = Number(b.vendorId);
    const sellRate = Number(b.sellRate);
    const costRate = Number(b.costRate);
    const service: string = b.service;
    const clientCurrency = CURRENCIES.includes(b.clientCurrency)
      ? b.clientCurrency
      : CURRENCIES.includes(b.currency)
      ? b.currency
      : null;
    const vendorCurrency = CURRENCIES.includes(b.vendorCurrency)
      ? b.vendorCurrency
      : CURRENCIES.includes(b.currency)
      ? b.currency
      : null;

    if (
      !b.description?.trim() ||
      !isServiceKey(service) ||
      !b.invoiceDate ||
      !clientId ||
      !vendorId ||
      !clientCurrency ||
      !vendorCurrency ||
      !Number.isFinite(sellRate) ||
      sellRate < 0 ||
      !Number.isFinite(costRate) ||
      costRate < 0
    ) {
      return res.status(400).json({ error: 'Complete all booking fields with valid values.' });
    }

    const formula = SERVICE_FORMULAS[service];
    const quantities: Record<string, number> = {};
    for (const field of formula.quantityFields) {
      const value = Number(b.quantities?.[field.key]);
      if (!Number.isFinite(value) || value < field.min) {
        return res.status(400).json({ error: `Enter a valid ${field.label.toLowerCase()}.` });
      }
      quantities[field.key] = value;
    }

    const [[client], [vendor]] = await Promise.all([
      db.select().from(parties).where(eq(parties.id, clientId)),
      db.select().from(parties).where(eq(parties.id, vendorId)),
    ]);

    if (client?.kind !== 'client' || vendor?.kind !== 'vendor') {
      return res.status(400).json({ error: 'Select a valid client and vendor.' });
    }

    let { sell, hpp } = formula.compute(quantities, sellRate, costRate);

    // Support multi room types with distinct rates for Hotel
    let hotelRoomItems: HotelRoomItem[] | undefined;
    if (service === 'Hotel' && Array.isArray(b.hotelRoomItems) && b.hotelRoomItems.length > 0) {
      hotelRoomItems = (b.hotelRoomItems as Array<Record<string, unknown>>)
        .map((item) => ({
          roomType: String(item.roomType || 'Room').trim().slice(0, 40),
          rooms: Math.max(0, Math.floor(Number(item.rooms) || 0)),
          sellRate: Math.max(0, Number(item.sellRate) || 0),
          costRate: Math.max(0, Number(item.costRate) || 0),
          nights: Number(item.nights) > 0 ? Math.floor(Number(item.nights)) : Math.floor(Number(quantities.nights) || 1),
        }))
        .filter((item) => item.rooms > 0);

      if (hotelRoomItems.length > 0) {
        const computed = computeHotelRoomItems(hotelRoomItems, quantities.nights || 1);
        sell = computed.sell;
        hpp = computed.hpp;
        quantities.rooms = computed.totalRooms;
      }
    }

    // Support composite components for LA B2B with anti-double-booking and 0-discrepancy math
    let laComponents: LaComponentItem[] | undefined;
    let antiDoubleBookingStatus: 'VERIFIED_SAFE' | 'POTENTIAL_CONFLICT' = 'VERIFIED_SAFE';
    let conflictNotes: string[] = [];

    if (service === 'LA B2B' && Array.isArray(b.laComponents) && b.laComponents.length > 0) {
      laComponents = (b.laComponents as Array<Record<string, unknown>>).map((item, idx) => {
        const qty = Math.max(0, Number(item.quantity) || 0);
        const daysOrNights = Number(item.daysOrNights) > 0 ? Number(item.daysOrNights) : 1;
        const sRate = Math.max(0, Number(item.sellRate) || 0);
        const cRate = Math.max(0, Number(item.costRate) || 0);
        const subSell = Number((qty * daysOrNights * sRate).toFixed(2));
        const subCost = Number((qty * daysOrNights * cRate).toFixed(2));
        return {
          id: String(item.id || `lac-${idx + 1}`),
          type: (typeof item.type === 'string' && item.type ? item.type : 'other') as LaComponentType,
          name: String(item.name || 'Komponen LA').trim().slice(0, 150),
          vendorId: item.vendorId ? Number(item.vendorId) : null,
          vendorName: item.vendorName ? String(item.vendorName).slice(0, 100) : undefined,
          confirmationCode: item.confirmationCode ? String(item.confirmationCode).trim().slice(0, 80) : undefined,
          startDate: item.startDate ? String(item.startDate).slice(0, 20) : undefined,
          endDate: item.endDate ? String(item.endDate).slice(0, 20) : undefined,
          quantity: qty,
          unit: String(item.unit || 'unit').slice(0, 30),
          daysOrNights,
          sellRate: sRate,
          costRate: cRate,
          subtotalSell: subSell,
          subtotalCost: subCost,
          roomType: item.roomType ? String(item.roomType).slice(0, 50) : undefined,
          route: item.route ? String(item.route).slice(0, 100) : undefined,
          notes: item.notes ? String(item.notes).slice(0, 200) : undefined,
        };
      });

      if (laComponents.length > 0) {
        // Query existing active bookings for double-booking audit
        const allActiveBookings = await db
          .select({
            id: bookings.id,
            reference: bookings.reference,
            service: bookings.service,
            invoiceDate: bookings.invoiceDate,
            serviceDetails: bookings.serviceDetails,
            description: bookings.description,
            status: bookings.status,
          })
          .from(bookings);

        const conflicts = detectLaDoubleBookings(laComponents, allActiveBookings);
        if (conflicts.length > 0) {
          antiDoubleBookingStatus = 'POTENTIAL_CONFLICT';
          conflictNotes = conflicts.map(c => `[${c.componentName}] ${c.message}`);
          if (b.strictAntiDoubleBook === true) {
            return res.status(409).json({
              error: `Terdeteksi potensi double booking pada ${conflicts.length} komponen: ${conflicts[0].message}`,
              conflicts,
            });
          }
        }

        const totalPax = quantities.pax || 1;
        const calcRes = computeLaComponents(laComponents, totalPax);
        sell = calcRes.totalSell;
        hpp = calcRes.totalHpp;
      }
    }

    if (sell <= 0) {
      return res.status(400).json({ error: 'Calculated sell amount must be greater than zero.' });
    }

    const startDate = typeof b.startDate === 'string' && b.startDate.trim() ? b.startDate.trim().slice(0, 10) : '';
    const endDate = typeof b.endDate === 'string' && b.endDate.trim() ? b.endDate.trim().slice(0, 10) : '';
    if (startDate && !/^\d{4}-\d{2}-\d{2}$/.test(startDate)) {
      return res.status(400).json({ error: 'Format Start Date tidak valid (YYYY-MM-DD).' });
    }
    if (endDate && !/^\d{4}-\d{2}-\d{2}$/.test(endDate)) {
      return res.status(400).json({ error: 'Format End Date tidak valid (YYYY-MM-DD).' });
    }
    if (startDate && endDate && endDate < startDate) {
      return res.status(400).json({ error: 'End Date tidak boleh lebih awal dari Start Date.' });
    }
    const startEta = typeof b.startEta === 'string' ? b.startEta.trim().slice(0, 120) : '';
    const endEtd = typeof b.endEtd === 'string' ? b.endEtd.trim().slice(0, 120) : '';

    const details: ServiceDetails = {
      quantities,
      sellRate,
      costRate,
      sellCurrency: clientCurrency,
      costCurrency: vendorCurrency,
      ...(startDate ? { startDate } : {}),
      ...(endDate ? { endDate } : {}),
      ...(startEta ? { startEta } : {}),
      ...(endEtd ? { endEtd } : {}),
    };

    if (service === 'Visa') {
      const settings = await getSettings();
      const visaProduct = String(b.visaProduct || '').trim().slice(0, 60);
      if (!visaProduct || !settings.visaProducts.includes(visaProduct)) {
        return res.status(400).json({ error: 'Choose a valid visa product.' });
      }
      details.visaProduct = visaProduct;
      if (visaProduct === 'Visa + Armada') {
        const fullGroup = Math.floor(Number(b.fullGroup));
        const chargeSeat = Number(b.chargeSeat);
        const hppVisaOnly = Number(b.hppVisaOnly);
        const pax = quantities.pax || 0;
        if (!Number.isFinite(fullGroup) || fullGroup < 1 || fullGroup > 500) {
          return res.status(400).json({ error: 'Full group must be 1–500 pax.' });
        }
        if (!Number.isFinite(chargeSeat) || chargeSeat < 0) {
          return res.status(400).json({ error: 'Enter a valid charge seat amount.' });
        }
        if (!Number.isFinite(hppVisaOnly) || hppVisaOnly < 0) {
          return res.status(400).json({ error: 'Enter a valid HPP Visa Only rate.' });
        }
        if (pax > fullGroup) {
          return res.status(400).json({ error: `Actual pax (${pax}) exceeds full group (${fullGroup}).` });
        }
        details.fullGroup = fullGroup;
        details.chargeSeat = chargeSeat;
        details.hppVisaOnly = hppVisaOnly;
        details.hppPerPax =
          Math.round(visaArmadaPerPax(fullGroup, pax, chargeSeat, hppVisaOnly) * 100) / 100;
        details.hppCurrency = 'USD';
      }
    } else if (service === 'Hotel') {
      const hotelName = String(b.hotelName || '').trim().slice(0, 180);
      const hotelCity = String(b.hotelCity || '').trim().slice(0, 100);
      const roomTypes = Array.isArray(b.roomTypes)
        ? b.roomTypes.map((t: unknown) => String(t || '').trim().slice(0, 40)).filter(Boolean)
        : (hotelRoomItems ? hotelRoomItems.map(i => i.roomType) : []);
      const multiRoomType = String(
        b.multiRoomType ||
        (hotelRoomItems && hotelRoomItems.length > 0
          ? hotelRoomItems.map(i => `${i.rooms} ${i.roomType}`).join(', ')
          : roomTypes.join(', '))
      ).trim().slice(0, 180);
      if (hotelName) details.hotelName = hotelName;
      if (hotelCity) details.hotelCity = hotelCity;
      if (roomTypes.length) details.roomTypes = roomTypes;
      if (multiRoomType) details.multiRoomType = multiRoomType;
      if (hotelRoomItems && hotelRoomItems.length > 0) {
        details.hotelRoomItems = hotelRoomItems;
      }
    } else if (service === 'Ticket') {
      const fallbackRoute = [startEta, endEtd].filter(Boolean).join(' - ');
      const route = String(b.route || b.flightRoute || fallbackRoute).trim().slice(0, 180);
      const airline = String(b.airline || '').trim().slice(0, 100);
      if (route) details.route = route;
      if (airline) details.airline = airline;
    } else if (service === 'Vehicle') {
      const fallbackRoute = [startEta, endEtd].filter(Boolean).join(' → ');
      const armadaRoute = String(b.armadaRoute || b.route || fallbackRoute).trim().slice(0, 180);
      const vehicleType = String(b.vehicleType || '').trim().slice(0, 100);
      if (armadaRoute) details.armadaRoute = armadaRoute;
      if (vehicleType) details.vehicleType = vehicleType;
    } else if (service === 'LA B2B') {
      details.isLaB2B = true;
      details.packageType = 'LA_B2B_PACKAGE';
      details.packageName = String(b.packageName || b.description || 'Paket LA B2B').trim().slice(0, 180);
      details.paxTotal = quantities.pax || 1;
      details.daysTotal = quantities.days || 1;
      if (laComponents && laComponents.length > 0) {
        details.laComponents = laComponents;
        details.componentSellTotal = sell;
        details.componentCostTotal = hpp;
        details.calculationDiscrepancy = 0; // Exactly 0 discrepancy guaranteed
        details.antiDoubleBookingStatus = antiDoubleBookingStatus;
        if (conflictNotes.length > 0) {
          details.conflictNotes = conflictNotes;
        }
      }
    }

    // Payment Tenor & Manual Exchange Rate for ALL booking services
    const manualRate = Number(b.manualExchangeRate) > 0
      ? Number(b.manualExchangeRate)
      : getDefaultManualRate(clientCurrency);

    let paymentTenor: PaymentTenor;
    if (b.paymentTenor && typeof b.paymentTenor === 'object' && Array.isArray(b.paymentTenor.milestones) && b.paymentTenor.milestones.length > 0) {
      paymentTenor = {
        tenorType: b.paymentTenor.tenorType || 'CUSTOM',
        tenorCount: b.paymentTenor.milestones.length,
        manualExchangeRate: manualRate,
        originalCurrency: clientCurrency,
        totalSellOriginal: sell,
        totalSellIdr: Math.round(sell * manualRate),
        milestones: b.paymentTenor.milestones.map((m: any, idx: number) => ({
          termin: Number(m.termin) || idx + 1,
          name: String(m.name || `Termin ${idx + 1}`).trim().slice(0, 80),
          dueDate: String(m.dueDate || b.invoiceDate).slice(0, 10),
          percentage: Number(m.percentage) || 0,
          amountOriginal: Number(m.amountOriginal) || 0,
          manualRate,
          amountBaseIdr: Math.round((Number(m.amountOriginal) || 0) * manualRate),
          notes: m.notes ? String(m.notes).slice(0, 200) : undefined,
        })),
        notes: b.paymentTenor.notes ? String(b.paymentTenor.notes).slice(0, 300) : undefined,
      };
    } else {
      const tenorType = b.tenorType || 'ACTUAL';
      paymentTenor = computeTenorSchedule(sell, manualRate, clientCurrency, tenorType, b.invoiceDate);
    }

    details.manualExchangeRate = manualRate;
    details.initialContractRate = clientCurrency === 'IDR' ? 1 : manualRate;
    details.contractRateMode = 'TEMPORARY';
    details.contractRateTransactionCount = 0;
    details.contractRateHistory = [];
    details.paymentTenor = paymentTenor;

    const reference = `BK-${new Date().getFullYear()}-${randomUUID().slice(0, 6).toUpperCase()}`;
    const [booking] = await db
      .insert(bookings)
      .values({
        reference,
        service,
        description: String(b.description).trim().slice(0, 240),
        clientId,
        vendorId,
        currency: clientCurrency,
        clientCurrency,
        vendorCurrency,
        sell: sell.toFixed(2),
        hpp: hpp.toFixed(2),
        serviceDetails: JSON.stringify(details),
        invoiceDate: b.invoiceDate,
        status: 'Confirmed',
      })
      .returning();

    res.status(201).json({ booking });
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: 'Unable to create booking.' });
  }
});

// Real-time conflict checking endpoint for LA B2B and other components
apiRouter.post('/bookings/check-conflicts', async (req, res) => {
  try {
    const { components, bookingId } = req.body || {};
    if (!Array.isArray(components) || components.length === 0) {
      return res.json({ conflicts: [] });
    }
    let parsedBookingId: number | undefined;
    if (bookingId !== undefined && bookingId !== null && bookingId !== '') {
      const validId = parsePositiveInt(bookingId);
      if (!validId) return res.status(400).json({ error: 'Invalid booking ID.' });
      parsedBookingId = validId;
    }
    const allBookings = await db
      .select({
        id: bookings.id,
        reference: bookings.reference,
        service: bookings.service,
        invoiceDate: bookings.invoiceDate,
        serviceDetails: bookings.serviceDetails,
        description: bookings.description,
        status: bookings.status,
      })
      .from(bookings);
    const conflicts = detectLaDoubleBookings(components, allBookings, parsedBookingId);
    res.json({ conflicts });
  } catch (err) {
    console.error('Check conflicts error:', err);
    res.status(500).json({ error: 'Conflict check failed.' });
  }
});

// Master Booking & Payment History Export (.xlsx multi-sheet or .csv)
apiRouter.get('/bookings/master-export', async (req, res) => {
  try {
    await ensureSeed();
    const formatRaw = String(req.query.format || 'xlsx').trim().toLowerCase();
    const format: 'xlsx' | 'csv' = formatRaw === 'csv' ? 'csv' : 'xlsx';
    const modeRaw = String(req.query.mode || 'data').trim().toLowerCase();
    const mode: 'data' | 'template' = modeRaw === 'template' ? 'template' : 'data';

    const [allBookings, allPayments, allParties, allAccounts] = await Promise.all([
      db.select().from(bookings).orderBy(desc(bookings.id)),
      db.select().from(payments).orderBy(desc(payments.id)),
      db.select().from(parties).orderBy(parties.name),
      db.select().from(accounts).orderBy(accounts.id),
    ]);

    const file = await buildMasterBookingExportFile({
      format,
      mode,
      bookings: allBookings,
      payments: allPayments,
      parties: allParties,
      accounts: allAccounts,
    });

    res.setHeader('Content-Type', file.mimeType);
    res.setHeader('Content-Disposition', `attachment; filename="${safeFileName(file.filename)}"`);
    res.setHeader('Cache-Control', 'no-store');
    res.send(file.buffer);
  } catch (error) {
    console.error('Master booking export error:', error);
    res.status(500).json({ error: 'Gagal membuat file export master booking.' });
  }
});

const MAX_MASTER_UPLOAD_BYTES = 10 * 1024 * 1024; // 10 MB

class MasterImportValidationError extends Error {
  constructor(
    public readonly status: number,
    message: string,
    public readonly plan?: MasterImportPlan
  ) {
    super(message);
  }
}

async function parseMasterImportRequest(body: Record<string, unknown>) {
  const fileName = safeFileName(body?.fileName || '');
  const lower = fileName.toLowerCase();
  if (
    !fileName ||
    (!lower.endsWith('.xlsx') && !lower.endsWith('.csv') && !lower.endsWith('.txt') && !lower.endsWith('.json'))
  ) {
    throw new MasterImportValidationError(
      400,
      'Format file tidak didukung. Gunakan file .xlsx, .csv, atau .json hasil export/template.'
    );
  }

  const rawData = typeof body?.fileDataBase64 === 'string' ? body.fileDataBase64.trim() : '';
  if (!rawData) {
    throw new MasterImportValidationError(400, 'Konten file upload tidak boleh kosong.');
  }

  const commaIdx = rawData.indexOf(',');
  const base64Clean = rawData.startsWith('data:') && commaIdx >= 0 ? rawData.slice(commaIdx + 1) : rawData;
  const buffer = Buffer.from(base64Clean, 'base64');
  if (buffer.length === 0) {
    throw new MasterImportValidationError(400, 'File upload kosong atau tidak valid.');
  }
  if (buffer.length > MAX_MASTER_UPLOAD_BYTES) {
    throw new MasterImportValidationError(400, 'Ukuran file melebihi batas maksimal 10 MB.');
  }

  const optRaw = body?.options && typeof body.options === 'object' ? (body.options as Record<string, unknown>) : {};
  const defaultAccountId = parsePositiveInt(optRaw.defaultAccountId) ?? undefined;
  const defaultCashDate =
    typeof optRaw.defaultCashDate === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(optRaw.defaultCashDate.trim())
      ? optRaw.defaultCashDate.trim()
      : day();

  const options: MasterImportOptions = {
    autoCreateParties: optRaw.autoCreateParties !== false,
    autoReconcileRounding: optRaw.autoReconcileRounding !== false,
    capToRemaining: optRaw.capToRemaining !== false,
    ignoreInvalidRows: optRaw.ignoreInvalidRows === true,
    commitBookingsOnly: optRaw.commitBookingsOnly === true,
    defaultAccountId,
    defaultCashDate,
  };

  let parsed;
  try {
    parsed = await parseMasterUploadBuffer({
      fileName,
      buffer,
      fallbackDate: defaultCashDate,
    });
  } catch (err) {
    throw new MasterImportValidationError(
      400,
      `File tidak dapat dibaca (${err instanceof Error ? err.message : 'format korup'}).`
    );
  }

  return { fileName, parsed, options };
}

// Dry-run Preview Master Booking & Payment History Import + Report Reconciliation Check
apiRouter.post('/bookings/master-import/preview', async (req, res) => {
  try {
    await ensureSeed();
    const { parsed, options } = await parseMasterImportRequest((req.body || {}) as Record<string, unknown>);

    const [allBookings, allPayments, allParties, allAccounts] = await Promise.all([
      db.select().from(bookings),
      db.select().from(payments),
      db.select().from(parties),
      db.select().from(accounts),
    ]);

    const plan = planMasterBookingImport({
      parsed,
      existingBookings: allBookings,
      existingPayments: allPayments,
      existingParties: allParties,
      existingAccounts: allAccounts,
      options,
    });

    res.json({ ok: true, plan });
  } catch (error) {
    if (error instanceof MasterImportValidationError) {
      return res.status(error.status).json({ error: error.message, plan: error.plan });
    }
    console.error('Master booking import preview error:', error);
    res.status(500).json({ error: 'Gagal memproses pratinjau file master booking.' });
  }
});

// Commit Append-Only Master Booking & Reconciled Payment History Import (NEVER modifies or deletes existing rows)
apiRouter.post('/bookings/master-import', async (req, res) => {
  try {
    await ensureSeed();
    const { parsed, options } = await parseMasterImportRequest((req.body || {}) as Record<string, unknown>);

    const result = await db.transaction(async (tx) => {
      // Prevent concurrent master imports from racing on booking references / payment numbers
      await tx.execute(sql`SELECT pg_advisory_xact_lock(7309, 1)`);

      const [allBookings, allPayments, allParties, allAccounts] = await Promise.all([
        tx.select().from(bookings),
        tx.select().from(payments),
        tx.select().from(parties),
        tx.select().from(accounts),
      ]);

      const plan = planMasterBookingImport({
        parsed,
        existingBookings: allBookings,
        existingPayments: allPayments,
        existingParties: allParties,
        existingAccounts: allAccounts,
        options,
      });

      if (plan.errors.length > 0) {
        throw new MasterImportValidationError(400, plan.errors[0], plan);
      }

      if (!plan.reportReconciliation.isBalanced) {
        throw new MasterImportValidationError(
          409,
          'Rekonsiliasi persamaan kas akhir tidak seimbang (selisih ≠ 0). Import dibatalkan demi keamanan laporan.',
          plan
        );
      }

      // 1. Insert strictly new parties (CRM) if autoCreateParties is enabled
      const tempPartyIdMap = new Map<string, number>();
      for (const np of plan.newParties) {
        const code = `IMP-${randomUUID().slice(0, 6).toUpperCase()}`;
        const [insertedParty] = await tx
          .insert(parties)
          .values({
            name: np.name,
            kind: np.kind,
            code,
            status: 'Active',
            paymentTerms: 30,
            preferredCurrency: np.preferredCurrency || 'SAR',
          })
          .returning({ id: parties.id });
        tempPartyIdMap.set(np.tempKey, insertedParty.id);
      }

      // 2. Insert strictly new bookings (existing bookings are NEVER modified or deleted)
      const createdBookingIdByRef = new Map<string, number>();
      let createdBookingsCount = 0;
      for (const ba of plan.bookingActions) {
        if (ba.action !== 'CREATE_NEW' || !ba.payload) continue;
        const resolvedClientId =
          ba.payload.clientId ?? (ba.payload.clientTempKey ? tempPartyIdMap.get(ba.payload.clientTempKey) ?? null : null);
        const resolvedVendorId =
          ba.payload.vendorId ?? (ba.payload.vendorTempKey ? tempPartyIdMap.get(ba.payload.vendorTempKey) ?? null : null);

        const [insertedBooking] = await tx
          .insert(bookings)
          .values({
            reference: ba.payload.reference,
            service: ba.payload.service,
            description: ba.payload.description,
            clientId: resolvedClientId,
            vendorId: resolvedVendorId,
            currency: ba.payload.currency,
            clientCurrency: ba.payload.clientCurrency,
            vendorCurrency: ba.payload.vendorCurrency,
            sell: ba.payload.sell,
            hpp: ba.payload.hpp,
            serviceDetails: ba.payload.serviceDetails,
            invoiceDate: ba.payload.invoiceDate,
            status: ba.payload.status,
          })
          .returning({ id: bookings.id, reference: bookings.reference });

        createdBookingIdByRef.set(insertedBooking.reference.toUpperCase(), insertedBooking.id);
        createdBookingsCount++;
      }

      // 3. Insert strictly new payments in dependency-safe order (IN before OUT; existing payments untouched)
      let createdPaymentsCount = 0;
      for (const pa of plan.paymentActions) {
        if (pa.action !== 'INSERT_NEW' || !pa.payload) continue;
        const resolvedBookingId =
          pa.payload.bookingId ?? createdBookingIdByRef.get(pa.payload.bookingReference.toUpperCase()) ?? null;
        const resolvedPartyId =
          pa.payload.partyId ?? (pa.payload.partyTempKey ? tempPartyIdMap.get(pa.payload.partyTempKey) ?? null : null);

        if (!resolvedBookingId || !resolvedPartyId) {
          throw new MasterImportValidationError(
            400,
            `Gagal menautkan payment ${pa.paymentNumber} ke booking ${pa.bookingReference}.`,
            plan
          );
        }

        await tx.insert(payments).values({
          number: pa.payload.number,
          direction: pa.payload.direction,
          transactionDate: pa.payload.transactionDate,
          partyId: resolvedPartyId,
          bookingId: resolvedBookingId,
          description: pa.payload.description,
          currency: pa.payload.currency,
          amount: pa.payload.amount,
          actualRate: pa.payload.actualRate,
          baseAmount: pa.payload.baseAmount,
          originCurrency: pa.payload.originCurrency,
          originRate: pa.payload.originRate,
          originAmount: pa.payload.originAmount,
          method: pa.payload.method,
          accountId: pa.payload.accountId,
          termin: pa.payload.termin,
          approvalStatus: pa.payload.approvalStatus,
          notes: pa.payload.notes,
        });
        createdPaymentsCount++;
      }

      // 4. Sync average contract exchange rates for newly created bookings that received imported payments
      for (const newBookingId of createdBookingIdByRef.values()) {
        const [newBk] = await tx.select().from(bookings).where(eq(bookings.id, newBookingId));
        if (!newBk) continue;
        const bkPays = await tx.select().from(payments).where(eq(payments.bookingId, newBookingId));
        const { updatedDetailsJson } = syncServiceDetailsWithAverageRates(newBk.serviceDetails, newBk, bkPays);
        await tx
          .update(bookings)
          .set({ serviceDetails: updatedDetailsJson })
          .where(eq(bookings.id, newBookingId));
      }

      return {
        ok: true,
        createdPartiesCount: plan.newParties.length,
        createdBookingsCount,
        createdPaymentsCount,
        skippedBookingsCount: plan.summary.skippedExistingBookingsCount,
        skippedPaymentsCount: plan.summary.skippedExistingPaymentsCount,
        plan,
      };
    });

    res.status(201).json(result);
  } catch (error) {
    if (error instanceof MasterImportValidationError) {
      return res.status(error.status).json({ error: error.message, plan: error.plan });
    }
    console.error('Master booking import commit error:', error);
    res.status(500).json({ error: 'Gagal menyimpan import master booking.' });
  }
});

// Update or set Payment Tenor & Manual Exchange Rate for an existing booking
apiRouter.post('/bookings/:id/tenor', async (req, res) => {
  try {
    const id = parsePositiveInt(req.params.id);
    if (!id) {
      return res.status(400).json({ error: 'Invalid booking ID.' });
    }
    const [booking] = await db.select().from(bookings).where(eq(bookings.id, id));
    if (!booking) {
      return res.status(404).json({ error: 'Booking not found.' });
    }
    const b = req.body || {};
    let details: ServiceDetails = {
      quantities: {},
      sellRate: 0,
      costRate: 0,
    };
    if (booking.serviceDetails) {
      try {
        details = JSON.parse(booking.serviceDetails);
      } catch {
        // fallback
      }
    }
    const sell = Number(booking.sell) || 0;
    const cur = booking.clientCurrency || booking.currency || 'SAR';
    const manualRate = Number(b.manualExchangeRate) > 0
      ? Number(b.manualExchangeRate)
      : (details.manualExchangeRate || getDefaultManualRate(cur));

    let paymentTenor: PaymentTenor;
    if (b.paymentTenor && typeof b.paymentTenor === 'object' && Array.isArray(b.paymentTenor.milestones) && b.paymentTenor.milestones.length > 0) {
      paymentTenor = {
        tenorType: b.paymentTenor.tenorType || 'CUSTOM',
        tenorCount: b.paymentTenor.milestones.length,
        manualExchangeRate: manualRate,
        originalCurrency: cur,
        totalSellOriginal: sell,
        totalSellIdr: Math.round(sell * manualRate),
        milestones: b.paymentTenor.milestones.map((m: any, idx: number) => ({
          termin: Number(m.termin) || idx + 1,
          name: String(m.name || `Termin ${idx + 1}`).trim().slice(0, 80),
          dueDate: String(m.dueDate || booking.invoiceDate).slice(0, 10),
          percentage: Number(m.percentage) || 0,
          amountOriginal: Number(m.amountOriginal) || 0,
          manualRate,
          amountBaseIdr: Math.round((Number(m.amountOriginal) || 0) * manualRate),
          notes: m.notes ? String(m.notes).slice(0, 200) : undefined,
        })),
        notes: b.paymentTenor.notes ? String(b.paymentTenor.notes).slice(0, 300) : undefined,
      };
    } else {
      const tenorType = b.tenorType || 'ACTUAL';
      paymentTenor = computeTenorSchedule(sell, manualRate, cur, tenorType, booking.invoiceDate);
    }

    details.initialContractRate = cur === 'IDR' ? 1 : manualRate;
    details.manualExchangeRate = manualRate;
    details.contractRateMode = 'TEMPORARY';
    details.paymentTenor = paymentTenor;

    const existingBookingPays = await db.select().from(payments).where(eq(payments.bookingId, id));
    const { updatedDetailsJson } = syncServiceDetailsWithAverageRates(
      JSON.stringify(details),
      { ...booking, serviceDetails: JSON.stringify(details) },
      existingBookingPays
    );

    const [updated] = await db
      .update(bookings)
      .set({ serviceDetails: updatedDetailsJson })
      .where(eq(bookings.id, id))
      .returning();

    res.json({ ok: true, booking: updated });
  } catch (error) {
    console.error('Update booking tenor error:', error);
    res.status(500).json({ error: 'Gagal memperbarui payment tenor booking.' });
  }
});

const ALLOWED_BOOKING_STATUSES = new Set([
  'Confirmed',
  'Pending',
  'In progress',
  'Completed',
  'Cancelled',
  'Expired',
  'Archived',
]);

// Batch edit bookings (status, invoiceDate, clientId, vendorId, description)
apiRouter.post('/bookings/batch-edit', async (req, res) => {
  try {
    const body = req.body || {};
    const bookingIds: number[] = Array.isArray(body.bookingIds)
      ? Array.from(new Set(body.bookingIds.map(Number).filter((n: number) => Number.isInteger(n) && n > 0)))
      : [];
    if (!bookingIds.length) {
      return res.status(400).json({ error: 'Pilih minimal 1 booking untuk diedit.' });
    }
    if (bookingIds.length > 50) {
      return res.status(400).json({ error: 'Maksimal 50 booking per operasi edit massal.' });
    }

    const updates = body.updates && typeof body.updates === 'object' ? body.updates : body;
    const setData: Partial<typeof bookings.$inferInsert> = {};

    if (updates.status !== undefined && updates.status !== '') {
      const nextStatus = String(updates.status).trim();
      if (!ALLOWED_BOOKING_STATUSES.has(nextStatus)) {
        return res.status(400).json({ error: 'Status booking tidak valid.' });
      }
      setData.status = nextStatus;
    }

    if (updates.invoiceDate !== undefined && updates.invoiceDate !== '') {
      const nextDate = String(updates.invoiceDate).trim();
      if (!/^\d{4}-\d{2}-\d{2}$/.test(nextDate)) {
        return res.status(400).json({ error: 'Format tanggal booking tidak valid (YYYY-MM-DD).' });
      }
      setData.invoiceDate = nextDate;
    }

    if (updates.clientId !== undefined && updates.clientId !== '' && updates.clientId !== null) {
      const cid = parsePositiveInt(updates.clientId);
      if (!cid) return res.status(400).json({ error: 'Client ID tidak valid.' });
      const [client] = await db.select({ id: parties.id, kind: parties.kind }).from(parties).where(eq(parties.id, cid));
      if (client?.kind !== 'client') {
        return res.status(400).json({ error: 'Client yang dipilih tidak valid.' });
      }
      setData.clientId = cid;
    }

    if (updates.vendorId !== undefined && updates.vendorId !== '' && updates.vendorId !== null) {
      const vid = parsePositiveInt(updates.vendorId);
      if (!vid) return res.status(400).json({ error: 'Vendor ID tidak valid.' });
      const [vendor] = await db.select({ id: parties.id, kind: parties.kind }).from(parties).where(eq(parties.id, vid));
      if (vendor?.kind !== 'vendor') {
        return res.status(400).json({ error: 'Vendor yang dipilih tidak valid.' });
      }
      setData.vendorId = vid;
    }

    if (updates.description !== undefined && String(updates.description).trim() !== '') {
      setData.description = String(updates.description).trim().slice(0, 240);
    }

    if (Object.keys(setData).length === 0) {
      return res.status(400).json({ error: 'Isi minimal satu kolom perubahan untuk diterapkan.' });
    }

    const updatedRows = await db.transaction(async (tx) => {
      const existing = await tx.select({ id: bookings.id }).from(bookings).where(inArray(bookings.id, bookingIds));
      const foundIds = new Set(existing.map((r) => r.id));
      const missing = bookingIds.filter((id) => !foundIds.has(id));
      if (missing.length > 0) {
        throw new ApiHttpError(404, `Booking #${missing[0]} tidak ditemukan.`);
      }
      return tx.update(bookings).set(setData).where(inArray(bookings.id, bookingIds)).returning();
    });

    res.json({ ok: true, count: updatedRows.length, bookings: updatedRows });
  } catch (error) {
    if (error instanceof ApiHttpError) return res.status(error.status).json({ error: error.message });
    console.error('Batch edit bookings error:', error);
    res.status(500).json({ error: 'Gagal memperbarui booking secara massal.' });
  }
});

// Batch archive / restore bookings
apiRouter.post('/bookings/batch-archive', async (req, res) => {
  try {
    const body = req.body || {};
    const bookingIds: number[] = Array.isArray(body.bookingIds)
      ? Array.from(new Set(body.bookingIds.map(Number).filter((n: number) => Number.isInteger(n) && n > 0)))
      : [];
    if (!bookingIds.length) {
      return res.status(400).json({ error: 'Pilih minimal 1 booking untuk diarsipkan/dipulihkan.' });
    }
    if (bookingIds.length > 50) {
      return res.status(400).json({ error: 'Maksimal 50 booking per operasi arsip.' });
    }
    if (typeof body.archived !== 'boolean') {
      return res.status(400).json({ error: 'Parameter archived harus boolean.' });
    }
    const archived = body.archived;

    const updatedRows = await db.transaction(async (tx) => {
      const existing = await tx.select().from(bookings).where(inArray(bookings.id, bookingIds));
      const foundIds = new Set(existing.map((r) => r.id));
      const missing = bookingIds.filter((id) => !foundIds.has(id));
      if (missing.length > 0) {
        throw new ApiHttpError(404, `Booking #${missing[0]} tidak ditemukan.`);
      }

      const results = [];
      for (const row of existing) {
        const details = parseServiceDetails(row.serviceDetails);
        let nextStatus = row.status;
        if (archived) {
          if (row.status !== 'Archived') {
            details.archivedFromStatus = row.status || 'Confirmed';
          }
          nextStatus = 'Archived';
        } else {
          const prev = typeof details.archivedFromStatus === 'string' && ALLOWED_BOOKING_STATUSES.has(details.archivedFromStatus) && details.archivedFromStatus !== 'Archived'
            ? details.archivedFromStatus
            : 'Confirmed';
          delete details.archivedFromStatus;
          nextStatus = prev;
        }
        const [updated] = await tx
          .update(bookings)
          .set({
            status: nextStatus,
            serviceDetails: Object.keys(details).length > 0 ? JSON.stringify(details) : null,
          })
          .where(eq(bookings.id, row.id))
          .returning();
        if (updated) results.push(updated);
      }
      return results;
    });

    res.json({ ok: true, archived, count: updatedRows.length, bookings: updatedRows });
  } catch (error) {
    if (error instanceof ApiHttpError) return res.status(error.status).json({ error: error.message });
    console.error('Batch archive bookings error:', error);
    res.status(500).json({ error: 'Gagal memproses arsip booking.' });
  }
});

// Batch delete bookings (blocks deletion with 409 if payments, documents, or HHR bookings depend on them)
apiRouter.post('/bookings/batch-delete', async (req, res) => {
  try {
    const body = req.body || {};
    const bookingIds: number[] = Array.isArray(body.bookingIds)
      ? Array.from(new Set(body.bookingIds.map(Number).filter((n: number) => Number.isInteger(n) && n > 0)))
      : [];
    if (!bookingIds.length) {
      return res.status(400).json({ error: 'Pilih minimal 1 booking untuk dihapus.' });
    }
    if (bookingIds.length > 50) {
      return res.status(400).json({ error: 'Maksimal 50 booking per operasi hapus.' });
    }

    const deletedIds = await db.transaction(async (tx) => {
      const existing = await tx
        .select({ id: bookings.id, reference: bookings.reference })
        .from(bookings)
        .where(inArray(bookings.id, bookingIds));
      const foundIds = new Set(existing.map((r) => r.id));
      const missing = bookingIds.filter((id) => !foundIds.has(id));
      if (missing.length > 0) {
        throw new ApiHttpError(404, `Booking #${missing[0]} tidak ditemukan.`);
      }

      const [linkedPayments, linkedDocs, linkedHhr] = await Promise.all([
        tx.select({ bookingId: payments.bookingId }).from(payments).where(inArray(payments.bookingId, bookingIds)),
        tx.select({ bookingId: documents.bookingId }).from(documents).where(inArray(documents.bookingId, bookingIds)),
        tx.select({ bookingId: hhrBookings.bookingId }).from(hhrBookings).where(inArray(hhrBookings.bookingId, bookingIds)),
      ]);

      const blockedSet = new Set<number>();
      for (const p of linkedPayments) if (p.bookingId) blockedSet.add(p.bookingId);
      for (const d of linkedDocs) if (d.bookingId) blockedSet.add(d.bookingId);
      for (const h of linkedHhr) if (h.bookingId) blockedSet.add(h.bookingId);

      if (blockedSet.size > 0) {
        const refs = existing
          .filter((b) => blockedSet.has(b.id))
          .map((b) => b.reference)
          .slice(0, 5)
          .join(', ');
        throw new ApiHttpError(
          409,
          `Booking ${refs} memiliki data pembayaran, dokumen, atau tautan HHR terkait sehingga tidak dapat dihapus. Gunakan fitur Arsipkan.`
        );
      }

      await tx.delete(bookings).where(inArray(bookings.id, bookingIds));
      return bookingIds;
    });

    res.json({ ok: true, count: deletedIds.length, deletedIds });
  } catch (error) {
    if (error instanceof ApiHttpError) return res.status(error.status).json({ error: error.message });
    console.error('Batch delete bookings error:', error);
    res.status(500).json({ error: 'Gagal menghapus booking terpilih.' });
  }
});

// Payments
const APPROVALS = ['PENDING_APPROVAL', 'APPROVED', 'SENT_TO_VENDOR'];
const REMITTANCE_ADMIN_OPTIONS = ['NONE', 'ADMIN_FEE_WITH_PAYOUT', 'ADMIN_FEE_ONLY'] as const;
type RemittanceAdminOption = (typeof REMITTANCE_ADMIN_OPTIONS)[number];

async function syncBookingAverageExchangeRates(
  tx: Parameters<Parameters<typeof db.transaction>[0]>[0],
  bookingId: number | null | undefined
) {
  if (!bookingId) return;
  const [bk] = await tx.select().from(bookings).where(eq(bookings.id, bookingId));
  if (!bk) return;
  const bkPays = await tx.select().from(payments).where(eq(payments.bookingId, bookingId));
  const { updatedDetailsJson } = syncServiceDetailsWithAverageRates(bk.serviceDetails, bk, bkPays);
  await tx.update(bookings).set({ serviceDetails: updatedDetailsJson }).where(eq(bookings.id, bookingId));
}

apiRouter.post('/payments', async (req, res) => {
  try {
    await ensureSeed();
    const body = req.body || {};
    const direction = body.direction;
    const amount = Number(body.amount);
    const rate = Number(body.actualRate);
    const partyId = parsePositiveInt(body.partyId);
    const bookingId = parsePositiveInt(body.bookingId);
    const accountId = parsePositiveInt(body.accountId);
    const date = String(body.transactionDate || '');
    const currency = String(body.currency || '').toUpperCase();
    const method = String(body.method || 'Bank Transfer').slice(0, 40);

    const rawAdminOption = String(body.remittanceAdminOption || (body.isAdminFee ? 'ADMIN_FEE_ONLY' : 'NONE'))
      .trim()
      .toUpperCase();
    const remittanceAdminOption: RemittanceAdminOption = REMITTANCE_ADMIN_OPTIONS.includes(
      rawAdminOption as RemittanceAdminOption
    )
      ? (rawAdminOption as RemittanceAdminOption)
      : 'NONE';

    if (remittanceAdminOption !== 'NONE' && (direction !== 'out' || method !== 'Remittance')) {
      return res.status(400).json({
        error: 'Opsi Biaya Admin Remittance hanya berlaku untuk transaksi Pay Out dengan metode Remittance.',
      });
    }

    const isAdminFeeOnly = remittanceAdminOption === 'ADMIN_FEE_ONLY';

    if (
      !['in', 'out'].includes(direction) ||
      !/^\d{4}-\d{2}-\d{2}$/.test(date) ||
      !Number.isFinite(amount) ||
      amount <= 0 ||
      !Number.isFinite(rate) ||
      rate <= 0 ||
      !['IDR', 'SAR', 'USD'].includes(currency) ||
      !String(body.description || '').trim() ||
      !accountId ||
      (!isAdminFeeOnly && (!partyId || !bookingId))
    ) {
      return res.status(400).json({ error: 'Please complete all required payment fields with valid values.' });
    }
    if (currency === 'IDR' && rate !== 1) {
      return res.status(400).json({ error: 'IDR payments must use an actual rate of 1.' });
    }

    const approvalStatus = APPROVALS.includes(body.approvalStatus) ? body.approvalStatus : 'APPROVED';
    const attachmentData = body.attachmentData ? String(body.attachmentData) : null;
    if (
      attachmentData &&
      (attachmentData.length > 3_000_000 ||
        !/^data:(application\/pdf|image\/(png|jpeg|webp));base64,[A-Za-z0-9+/]*={0,2}$/.test(attachmentData))
    ) {
      return res.status(400).json({ error: 'Attachment must be a PDF or image under 2 MB.' });
    }

    let remittanceId: number | null = null;
    if (direction === 'out' && method === 'Remittance') {
      remittanceId = parsePositiveInt(body.remittanceId);
      if (!remittanceId) {
        return res.status(400).json({ error: 'Choose a remittance intermediary for this payout.' });
      }
    }

    let adminFeeAmount = 0;
    let adminFeeCurrency = 'IDR';
    let adminFeeRate = 1;
    let adminFeeAccountId: number = accountId;
    if (remittanceAdminOption === 'ADMIN_FEE_WITH_PAYOUT') {
      adminFeeAmount = Number(body.adminFeeAmount);
      adminFeeCurrency = String(body.adminFeeCurrency || 'IDR').toUpperCase();
      adminFeeRate = adminFeeCurrency === 'IDR' ? 1 : Number(body.adminFeeRate);
      adminFeeAccountId = parsePositiveInt(body.adminFeeAccountId) || accountId;
      if (
        !Number.isFinite(adminFeeAmount) ||
        adminFeeAmount <= 0 ||
        !['IDR', 'SAR', 'USD'].includes(adminFeeCurrency) ||
        !Number.isFinite(adminFeeRate) ||
        adminFeeRate <= 0
      ) {
        return res.status(400).json({
          error: 'Nominal dan kurs biaya admin Remittance wajib diisi dengan nilai positif yang valid.',
        });
      }
    }

    const { payment, transfer, adminFeePayment, adminFeeTransfer } = await db.transaction(async (tx) => {
      if (isAdminFeeOnly) {
        await tx.execute(sql`SELECT pg_advisory_xact_lock(7304, ${remittanceId || 1})`);

        const [account] = await tx.select().from(accounts).where(eq(accounts.id, accountId));
        if (!account || account.type !== 'ASSET') {
          throw new ApiHttpError(400, 'Choose a cash or bank account.');
        }

        if (remittanceId) {
          const [remit] = await tx.select().from(remittances).where(eq(remittances.id, remittanceId));
          if (!remit || remit.status !== 'Active') {
            throw new ApiHttpError(400, 'Choose an active remittance company.');
          }
        }

        let optionalBookingRef = '';
        let resolvedVendorPartyId = partyId;
        if (bookingId) {
          const [refBk] = await tx.select().from(bookings).where(eq(bookings.id, bookingId));
          if (!refBk) {
            throw new ApiHttpError(400, 'Reference booking tidak ditemukan.');
          }
          optionalBookingRef = refBk.reference;
          if (!resolvedVendorPartyId && refBk.vendorId) {
            resolvedVendorPartyId = refBk.vendorId;
          }
        }

        if (resolvedVendorPartyId) {
          const [vendorParty] = await tx.select().from(parties).where(eq(parties.id, resolvedVendorPartyId));
          if (!vendorParty || vendorParty.kind !== 'vendor') {
            throw new ApiHttpError(400, 'Choose a valid vendor.');
          }
        } else {
          const [fallbackVendor] = await tx.select().from(parties).where(eq(parties.kind, 'vendor')).limit(1);
          if (!fallbackVendor) {
            throw new ApiHttpError(400, 'Choose a valid vendor.');
          }
          resolvedVendorPartyId = fallbackVendor.id;
        }

        const baseIdr = Math.round(amount * rate * 100) / 100;
        const adminNumber = `POUT-ADM-${new Date().getFullYear().toString().slice(2)}-${randomUUID().slice(0, 5).toUpperCase()}`;
        const adminTag = `[REMITTANCE_ADMIN_FEE${optionalBookingRef ? `|REF:${optionalBookingRef}` : ''}]`;
        const userNote = body.notes ? String(body.notes).trim() : '';
        const combinedNotes = [
          adminTag,
          'Biaya admin remittance mandiri (non-tagihan invoice/booking).',
          userNote,
        ]
          .filter(Boolean)
          .join(' ')
          .slice(0, 4000);

        const [savedAdmin] = await tx
          .insert(payments)
          .values({
            number: adminNumber,
            direction: 'out',
            transactionDate: date,
            partyId: resolvedVendorPartyId,
            bookingId: null,
            description: String(body.description).trim().slice(0, 240),
            currency,
            amount: amount.toFixed(2),
            actualRate: rate.toFixed(4),
            baseAmount: baseIdr.toFixed(2),
            originCurrency: null,
            originRate: null,
            originAmount: null,
            method: 'Remittance',
            accountId,
            termin: null,
            approvalStatus: 'APPROVED',
            notes: combinedNotes,
            attachmentName: attachmentData ? String(body.attachmentName || 'attachment').slice(0, 255) : null,
            attachmentData,
          })
          .returning();

        let savedAdminLeg = null;
        if (remittanceId) {
          [savedAdminLeg] = await tx
            .insert(remittanceTransfers)
            .values([
              {
                paymentId: savedAdmin.id,
                remittanceId,
                status: 'PENDING',
                sentDate: date,
                notes: `Biaya Admin Remittance (Non-Booking${optionalBookingRef ? ` · Ref ${optionalBookingRef}` : ''}) · ${adminNumber}`,
              },
            ])
            .returning();
        }

        return {
          payment: savedAdmin,
          transfer: savedAdminLeg,
          adminFeePayment: savedAdmin,
          adminFeeTransfer: savedAdminLeg,
        };
      }

      if (!partyId || !bookingId) {
        throw new ApiHttpError(400, 'Please complete all required payment fields with valid values.');
      }

      await tx.execute(sql`SELECT pg_advisory_xact_lock(7302, ${bookingId})`);

      const [[party], [account], [booking]] = await Promise.all([
        tx.select().from(parties).where(eq(parties.id, partyId)),
        tx.select().from(accounts).where(eq(accounts.id, accountId)),
        tx.select().from(bookings).where(eq(bookings.id, bookingId)),
      ]);

      if (!party || party.kind !== (direction === 'in' ? 'client' : 'vendor')) {
        throw new ApiHttpError(400, 'Choose a valid client or vendor.');
      }
      if (!account || account.type !== 'ASSET') {
        throw new ApiHttpError(400, 'Choose a cash or bank account.');
      }
      if (!booking || (direction === 'in' ? booking.clientId : booking.vendorId) !== partyId) {
        throw new ApiHttpError(400, 'Booking does not belong to the selected party.');
      }
      if (isBookingCancelled(booking)) {
        throw new ApiHttpError(400, 'Booking berstatus Cancelled tidak dapat menerima input pembayaran baru.');
      }

      if (remittanceAdminOption === 'ADMIN_FEE_WITH_PAYOUT' && adminFeeAccountId !== accountId) {
        const [feeAccount] = await tx.select().from(accounts).where(eq(accounts.id, adminFeeAccountId));
        if (!feeAccount || feeAccount.type !== 'ASSET') {
          throw new ApiHttpError(400, 'Choose a valid cash or bank account for remittance admin fee.');
        }
      }

      const expectedCurrency = (
        direction === 'in'
          ? booking.clientCurrency || booking.currency
          : booking.vendorCurrency || booking.currency
      ).toUpperCase();

      const requestedOriginRate = Number(body.originRate ?? body.originExchangeRate);
      if (
        body.originRate !== undefined &&
        body.originRate !== null &&
        body.originRate !== '' &&
        (!Number.isFinite(requestedOriginRate) || requestedOriginRate <= 0)
      ) {
        throw new ApiHttpError(400, 'Origin currency exchange rate must be a positive number.');
      }
      if (
        expectedCurrency === 'IDR' &&
        body.originRate !== undefined &&
        body.originRate !== null &&
        body.originRate !== '' &&
        requestedOriginRate !== 1
      ) {
        throw new ApiHttpError(400, 'IDR booking origin rate must be 1.');
      }

      if (remittanceId) {
        const [remit] = await tx.select().from(remittances).where(eq(remittances.id, remittanceId));
        if (!remit || remit.status !== 'Active') {
          throw new ApiHttpError(400, 'Choose an active remittance company.');
        }
      }

      const allBookingPayments = await tx
        .select()
        .from(payments)
        .where(eq(payments.bookingId, bookingId));

      if (direction === 'out') {
        const guard = evaluateVendorPayoutGuard({
          bookingPayments: allBookingPayments,
          sellCurrency: booking.clientCurrency || booking.currency,
          costCurrency: booking.vendorCurrency || booking.currency,
          payoutAmount: amount,
          payoutRate: rate,
          payoutCurrency: currency,
        });
        if (!guard.allowed && guard.reason) {
          throw new ApiHttpError(400, guard.reason);
        }
      }

      const totalBill = n(direction === 'in' ? booking.sell : booking.hpp);
      const existing = allBookingPayments.filter((p) => p.direction === direction && !isRemittanceAdminFeePayment(p));
      const existingProgress = computeBookingSideProgress(booking, existing, direction);
      const paid = existingProgress.paidOriginal;

      const baseIdr = Math.round(amount * rate * 100) / 100;
      const fallbackOriginRate = resolveBookingOriginRate(booking, direction, existing);
      const effectiveOriginRate =
        expectedCurrency === 'IDR'
          ? 1
          : currency === expectedCurrency
            ? rate
            : Number.isFinite(requestedOriginRate) && requestedOriginRate > 0
              ? requestedOriginRate
              : fallbackOriginRate;

      const conversion = convertPaymentToOriginCurrency(
        {
          direction,
          currency,
          amount,
          actualRate: rate,
          baseAmount: baseIdr,
          originCurrency: expectedCurrency,
          originRate: effectiveOriginRate,
        },
        expectedCurrency,
        effectiveOriginRate,
        totalBill
      );

      const tolerance = currency === expectedCurrency ? 0.001 : 0.05;
      if (paid + conversion.convertedAmount > totalBill + tolerance) {
        const remainingOrigin = Math.max(0, Math.round((totalBill - paid) * 100) / 100);
        throw new ApiHttpError(
          400,
          `Amount (${currency} ${amount.toLocaleString('en-US')} ≈ ${expectedCurrency} ${conversion.convertedAmount.toLocaleString('en-US')}) exceeds remaining booking balance (${expectedCurrency} ${remainingOrigin.toLocaleString('en-US')}).`
        );
      }

      const storedOriginAmount =
        currency === expectedCurrency
          ? conversion.convertedAmount
          : Math.min(conversion.convertedAmount, Math.max(0, Math.round((totalBill - paid) * 100) / 100));

      const activeExisting = existing.filter((p) => !isPaymentVoidedOrReversal(p));
      const maxTermin = activeExisting.reduce((m, p) => Math.max(m, p.termin || 0), 0);
      const termin =
        Number.isFinite(Number(body.termin)) && Number(body.termin) > 0
          ? Math.floor(Number(body.termin))
          : maxTermin + 1;
      if (activeExisting.some((p) => p.termin === termin)) {
        throw new ApiHttpError(400, `Termin ${termin} already exists for this booking side.`);
      }

      const prefix = direction === 'in' ? 'PIN' : 'POUT';
      const number = `${prefix}-${new Date().getFullYear().toString().slice(2)}-${randomUUID().slice(0, 6).toUpperCase()}`;

      const [savedPayment] = await tx
        .insert(payments)
        .values({
          number,
          direction,
          transactionDate: date,
          partyId,
          bookingId,
          description: String(body.description).trim().slice(0, 240),
          currency,
          amount: amount.toFixed(2),
          actualRate: rate.toFixed(4),
          baseAmount: baseIdr.toFixed(2),
          originCurrency: expectedCurrency,
          originRate: conversion.originRate.toFixed(4),
          originAmount: storedOriginAmount.toFixed(2),
          method,
          accountId,
          termin,
          approvalStatus,
          notes: body.notes ? String(body.notes).slice(0, 4000) : null,
          attachmentName: attachmentData ? String(body.attachmentName || 'attachment').slice(0, 255) : null,
          attachmentData,
        })
        .returning();

      let savedTransfer = null;
      if (remittanceId) {
        [savedTransfer] = await tx
          .insert(remittanceTransfers)
          .values([
            {
              paymentId: savedPayment.id,
              remittanceId,
              status: 'PENDING',
              sentDate: date,
              notes: `Kantor → remittance → vendor · auto-created from ${number}`,
            },
          ])
          .returning();
      }

      // Auto-update booking contract reference rate from actual recorded transaction rates
      await syncBookingAverageExchangeRates(tx, bookingId);

      // Optional companion Remittance Admin Fee (recorded separately, NEVER altering invoice/booking bill)
      let savedAdminFeePayment = null;
      let savedAdminFeeTransfer = null;
      if (remittanceAdminOption === 'ADMIN_FEE_WITH_PAYOUT') {
        const adminBaseIdr = Math.round(adminFeeAmount * adminFeeRate * 100) / 100;
        const adminNum = `POUT-ADM-${new Date().getFullYear().toString().slice(2)}-${randomUUID().slice(0, 5).toUpperCase()}`;
        const adminDesc = String(body.adminFeeDescription || `Biaya Admin Remittance (${booking.reference})`).trim().slice(0, 240);
        const adminNote = `[REMITTANCE_ADMIN_FEE|REF:${booking.reference}|PARENT:${number}] Biaya admin pengiriman remittance (tidak menambah tagihan booking/invoice).`.slice(0, 4000);

        [savedAdminFeePayment] = await tx
          .insert(payments)
          .values({
            number: adminNum,
            direction: 'out',
            transactionDate: date,
            partyId,
            bookingId: null,
            description: adminDesc,
            currency: adminFeeCurrency,
            amount: adminFeeAmount.toFixed(2),
            actualRate: adminFeeRate.toFixed(4),
            baseAmount: adminBaseIdr.toFixed(2),
            originCurrency: null,
            originRate: null,
            originAmount: null,
            method: 'Remittance',
            accountId: adminFeeAccountId,
            termin: null,
            approvalStatus: 'APPROVED',
            notes: adminNote,
            attachmentName: null,
            attachmentData: null,
          })
          .returning();

        if (remittanceId) {
          [savedAdminFeeTransfer] = await tx
            .insert(remittanceTransfers)
            .values([
              {
                paymentId: savedAdminFeePayment.id,
                remittanceId,
                status: 'PENDING',
                sentDate: date,
                notes: `Biaya Admin Remittance terkait ${number} (${booking.reference}) · Non-Booking`,
              },
            ])
            .returning();
        }
      }

      return {
        payment: savedPayment,
        transfer: savedTransfer,
        adminFeePayment: savedAdminFeePayment,
        adminFeeTransfer: savedAdminFeeTransfer,
      };
    });

    res.status(201).json({ payment, transfer, adminFeePayment, adminFeeTransfer });
  } catch (error) {
    if (error instanceof ApiHttpError) {
      return res.status(error.status).json({ error: error.message });
    }
    console.error(error);
    res.status(500).json({ error: 'Unable to save payment.' });
  }
});

apiRouter.patch('/payments', async (req, res) => {
  try {
    await ensureSeed();
    const body = req.body || {};
    const id = parsePositiveInt(body.id);
    const approvalStatus = String(body.approvalStatus || '');
    if (!id || !APPROVALS.includes(approvalStatus)) {
      return res.status(400).json({ error: 'Payment and approval status are required.' });
    }
    const [payment] = await db.select().from(payments).where(eq(payments.id, id));
    if (!payment) return res.status(404).json({ error: 'Payment not found.' });
    if (isPaymentVoidedOrReversal(payment)) {
      return res.status(400).json({ error: 'Transaksi berstatus VOIDED atau REVERSAL tidak dapat diubah.' });
    }
    if (payment.direction === 'out' && approvalStatus === 'PENDING_APPROVAL') {
      return res.status(400).json({ error: 'Vendor payments cannot return to pending.' });
    }
    if (payment.direction === 'in' && approvalStatus === 'SENT_TO_VENDOR') {
      return res.status(400).json({ error: 'Client receipts cannot be marked as SENT_TO_VENDOR.' });
    }
    const [updated] = await db
      .update(payments)
      .set({ approvalStatus })
      .where(eq(payments.id, id))
      .returning();
    res.json({ payment: updated });
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: 'Unable to update payment.' });
  }
});

// Void / Reversal Payment (Append-only contra entry preserving historical rates & audit trail)
apiRouter.post('/payments/:id/void', async (req, res) => {
  try {
    await ensureSeed();
    const id = parsePositiveInt(req.params.id);
    if (!id) return res.status(400).json({ error: 'Invalid payment ID.' });
    const body = req.body || {};
    const reason = String(body.reason || '').trim().slice(0, 500) || 'Koreksi salah input payment';
    const requestedDate = String(body.correctionDate || '').trim();
    const correctionDate = /^\d{4}-\d{2}-\d{2}$/.test(requestedDate) ? requestedDate : today();

    const result = await db.transaction(async (tx) => {
      await tx.execute(sql`SELECT pg_advisory_xact_lock(7303, ${id})`);
      const [payment] = await tx.select().from(payments).where(eq(payments.id, id));
      if (!payment) throw new ApiHttpError(404, 'Pembayaran tidak ditemukan.');
      if (payment.bookingId) {
        await tx.execute(sql`SELECT pg_advisory_xact_lock(7302, ${payment.bookingId})`);
      }
      if (isPaymentVoidedOrReversal(payment)) {
        throw new ApiHttpError(409, 'Pembayaran ini sudah berstatus VOIDED atau REVERSAL.');
      }

      const [existingTransfer] = await tx
        .select()
        .from(remittanceTransfers)
        .where(eq(remittanceTransfers.paymentId, payment.id));
      if (existingTransfer && existingTransfer.status === 'SUCCESS') {
        throw new ApiHttpError(
          400,
          'Pengiriman remittance pada payment ini sudah berstatus SUCCESS dan final. Gunakan Pindah Buku (Re-allocate) jika hanya salah memilih booking.'
        );
      }

      if (payment.bookingId && payment.direction === 'in') {
        const [[booking], bookingPays] = await Promise.all([
          tx.select().from(bookings).where(eq(bookings.id, payment.bookingId)),
          tx.select().from(payments).where(eq(payments.bookingId, payment.bookingId)),
        ]);
        if (booking) {
          const remainingBookingPays = bookingPays.filter((p) => p.id !== payment.id);
          const activeOuts = remainingBookingPays.filter(
            (p) => p.direction === 'out' && !isPaymentVoidedOrReversal(p)
          );
          if (activeOuts.length > 0) {
            const guardAfter = evaluateVendorPayoutGuard({
              bookingPayments: remainingBookingPays,
              sellCurrency: booking.clientCurrency || booking.currency,
              costCurrency: booking.vendorCurrency || booking.currency,
              payoutAmount: 0,
              payoutRate: 1,
              payoutCurrency: booking.vendorCurrency || booking.currency,
            });
            if (guardAfter.existingOut > guardAfter.approvedIn + 1) {
              throw new ApiHttpError(
                400,
                `Tidak dapat void Pay In ${payment.number} karena dana masih menopang Pay Out vendor aktif (${guardAfter.unitLabel} ${guardAfter.existingOut.toLocaleString('id-ID')}). Void atau pindahkan Pay Out terlebih dahulu.`
              );
            }
          }
        }
      }

      const revNumber = `REV-${new Date().getFullYear().toString().slice(2)}-${randomUUID().slice(0, 6).toUpperCase()}`;
      const absAmount = Math.abs(n(payment.amount));
      const absBase = Math.abs(n(payment.baseAmount));
      const absOrig = payment.originAmount !== null ? Math.abs(n(payment.originAmount)) : null;

      const revNotes = [
        `[REVERSAL_OF:#${payment.id}|${payment.number}${payment.termin ? `|T${payment.termin}` : ''}]`,
        `Alasan: ${reason}`,
      ].join(' ');

      const [reversalPayment] = await tx
        .insert(payments)
        .values({
          number: revNumber,
          direction: payment.direction,
          transactionDate: correctionDate,
          partyId: payment.partyId,
          bookingId: payment.bookingId,
          description: `[REVERSAL ${payment.number}] ${reason}`.slice(0, 240),
          currency: payment.currency,
          amount: (-absAmount).toFixed(2),
          actualRate: payment.actualRate,
          baseAmount: (-absBase).toFixed(2),
          originCurrency: payment.originCurrency,
          originRate: payment.originRate,
          originAmount: absOrig !== null ? (-absOrig).toFixed(2) : null,
          method: payment.method,
          accountId: payment.accountId,
          termin: null,
          approvalStatus: 'REVERSAL',
          notes: revNotes.slice(0, 4000),
          attachmentName: null,
          attachmentData: null,
        })
        .returning();

      const updatedOriginalNotes = [
        payment.notes || '',
        `[VOIDED_BY:#${reversalPayment.id}|${revNumber}|${correctionDate}] Alasan: ${reason}`,
      ]
        .filter(Boolean)
        .join('\n')
        .slice(0, 4000);

      const [voidedPayment] = await tx
        .update(payments)
        .set({
          approvalStatus: 'VOIDED',
          notes: updatedOriginalNotes,
        })
        .where(eq(payments.id, payment.id))
        .returning();

      if (existingTransfer && existingTransfer.status === 'PENDING') {
        await tx
          .update(remittanceTransfers)
          .set({
            status: 'FAILED',
            notes: `${existingTransfer.notes ? `${existingTransfer.notes} · ` : ''}[VOIDED via ${revNumber}] ${reason}`.slice(0, 4000),
          })
          .where(eq(remittanceTransfers.id, existingTransfer.id));
      }

      if (payment.bookingId) {
        await syncBookingAverageExchangeRates(tx, payment.bookingId);
      }

      return { voidedPayment, reversalPayment };
    });

    res.json({ ok: true, ...result });
  } catch (error) {
    if (error instanceof ApiHttpError) return res.status(error.status).json({ error: error.message });
    console.error('Void payment error:', error);
    res.status(500).json({ error: 'Gagal memproses void / reversal payment.' });
  }
});

// Re-allocate Payment (Zero-cash-impact transfer from wrong booking to target booking)
apiRouter.post('/payments/:id/reallocate', async (req, res) => {
  try {
    await ensureSeed();
    const id = parsePositiveInt(req.params.id);
    const body = req.body || {};
    const targetBookingId = parsePositiveInt(body.targetBookingId);
    if (!id || !targetBookingId) {
      return res.status(400).json({ error: 'Pilih payment dan booking tujuan yang valid.' });
    }
    const reason = String(body.reason || '').trim().slice(0, 500) || 'Pindah buku salah pilih booking';
    const requestedDate = String(body.correctionDate || '').trim();
    const correctionDate = /^\d{4}-\d{2}-\d{2}$/.test(requestedDate) ? requestedDate : today();
    const requestedTermin = parsePositiveInt(body.termin);

    const result = await db.transaction(async (tx) => {
      await tx.execute(sql`SELECT pg_advisory_xact_lock(7303, ${id})`);
      const [payment] = await tx.select().from(payments).where(eq(payments.id, id));
      if (!payment) throw new ApiHttpError(404, 'Pembayaran tidak ditemukan.');
      if (isPaymentVoidedOrReversal(payment)) {
        throw new ApiHttpError(409, 'Pembayaran berstatus VOIDED atau REVERSAL tidak dapat dipindahkan.');
      }
      if (payment.bookingId === targetBookingId) {
        throw new ApiHttpError(400, 'Booking tujuan harus berbeda dari booking saat ini.');
      }

      const lockIds = [payment.bookingId, targetBookingId]
        .filter((x): x is number => typeof x === 'number' && x > 0)
        .sort((a, b) => a - b);
      for (const bLockId of lockIds) {
        await tx.execute(sql`SELECT pg_advisory_xact_lock(7302, ${bLockId})`);
      }

      const [targetBooking] = await tx.select().from(bookings).where(eq(bookings.id, targetBookingId));
      if (!targetBooking) throw new ApiHttpError(404, 'Booking tujuan tidak ditemukan.');
      if (isBookingCancelled(targetBooking)) {
        throw new ApiHttpError(400, 'Booking tujuan berstatus Cancelled.');
      }

      const oldBooking = payment.bookingId
        ? (await tx.select().from(bookings).where(eq(bookings.id, payment.bookingId)))[0]
        : undefined;

      const dir = payment.direction === 'out' ? 'out' : 'in';
      const targetPartyId = dir === 'in' ? targetBooking.clientId : targetBooking.vendorId;
      if (!targetPartyId) {
        throw new ApiHttpError(
          400,
          `Booking tujuan ${targetBooking.reference} belum memiliki ${dir === 'in' ? 'client' : 'vendor'}.`
        );
      }

      if (oldBooking && dir === 'in') {
        const oldPays = await tx.select().from(payments).where(eq(payments.bookingId, oldBooking.id));
        const remainingOld = oldPays.filter((p) => p.id !== payment.id);
        const activeOuts = remainingOld.filter((p) => p.direction === 'out' && !isPaymentVoidedOrReversal(p));
        if (activeOuts.length > 0) {
          const guardAfter = evaluateVendorPayoutGuard({
            bookingPayments: remainingOld,
            sellCurrency: oldBooking.clientCurrency || oldBooking.currency,
            costCurrency: oldBooking.vendorCurrency || oldBooking.currency,
            payoutAmount: 0,
            payoutRate: 1,
            payoutCurrency: oldBooking.vendorCurrency || oldBooking.currency,
          });
          if (guardAfter.existingOut > guardAfter.approvedIn + 1) {
            throw new ApiHttpError(
              400,
              `Tidak dapat memindahkan Pay In ${payment.number} dari ${oldBooking.reference} karena dana sedang dipakai untuk Pay Out vendor aktif.`
            );
          }
        }
      }

      const targetPays = await tx.select().from(payments).where(eq(payments.bookingId, targetBooking.id));
      const absAmount = Math.abs(n(payment.amount));
      const payRate = Math.abs(n(payment.actualRate)) || 1;
      const absBase = Math.abs(n(payment.baseAmount));

      if (dir === 'out') {
        const guard = evaluateVendorPayoutGuard({
          bookingPayments: targetPays,
          sellCurrency: targetBooking.clientCurrency || targetBooking.currency,
          costCurrency: targetBooking.vendorCurrency || targetBooking.currency,
          payoutAmount: absAmount,
          payoutRate: payRate,
          payoutCurrency: payment.currency,
        });
        if (!guard.allowed && guard.reason) {
          throw new ApiHttpError(400, `Booking tujuan ${targetBooking.reference}: ${guard.reason}`);
        }
      }

      const targetExpectedCurrency = (
        dir === 'in'
          ? targetBooking.clientCurrency || targetBooking.currency
          : targetBooking.vendorCurrency || targetBooking.currency
      ).toUpperCase();
      const targetBill = n(dir === 'in' ? targetBooking.sell : targetBooking.hpp);
      const targetSidePays = targetPays.filter((p) => p.direction === dir);
      const targetProgress = computeBookingSideProgress(targetBooking, targetSidePays, dir);
      const fallbackOriginRate = resolveBookingOriginRate(targetBooking, dir);
      const effectiveOriginRate =
        targetExpectedCurrency === 'IDR'
          ? 1
          : payment.currency.toUpperCase() === targetExpectedCurrency
            ? payRate
            : fallbackOriginRate;

      const conversion = convertPaymentToOriginCurrency(
        {
          direction: dir,
          currency: payment.currency,
          amount: absAmount,
          actualRate: payRate,
          baseAmount: absBase,
          originCurrency: targetExpectedCurrency,
          originRate: effectiveOriginRate,
        },
        targetExpectedCurrency,
        effectiveOriginRate,
        targetBill
      );

      const tolerance = payment.currency.toUpperCase() === targetExpectedCurrency ? 0.001 : 0.05;
      if (targetProgress.paidOriginal + conversion.convertedAmount > targetBill + tolerance) {
        const remaining = Math.max(0, Math.round((targetBill - targetProgress.paidOriginal) * 100) / 100);
        throw new ApiHttpError(
          400,
          `Nominal (${payment.currency} ${absAmount.toLocaleString('en-US')} ≈ ${targetExpectedCurrency} ${conversion.convertedAmount.toLocaleString('en-US')}) melebihi sisa tagihan ${targetBooking.reference} (${targetExpectedCurrency} ${remaining.toLocaleString('en-US')}).`
        );
      }

      const storedOriginAmount =
        payment.currency.toUpperCase() === targetExpectedCurrency
          ? conversion.convertedAmount
          : Math.min(conversion.convertedAmount, Math.max(0, Math.round((targetBill - targetProgress.paidOriginal) * 100) / 100));

      const activeTargetPays = targetSidePays.filter((p) => !isPaymentVoidedOrReversal(p));
      const maxTermin = activeTargetPays.reduce((m, p) => Math.max(m, p.termin || 0), 0);
      const termin = requestedTermin || maxTermin + 1;
      if (activeTargetPays.some((p) => p.termin === termin)) {
        throw new ApiHttpError(400, `Termin ${termin} sudah ada pada booking tujuan ${targetBooking.reference}.`);
      }

      const revNumber = `REV-${new Date().getFullYear().toString().slice(2)}-${randomUUID().slice(0, 6).toUpperCase()}`;
      const absOrigOld = payment.originAmount !== null ? Math.abs(n(payment.originAmount)) : null;
      const [reversalPayment] = await tx
        .insert(payments)
        .values({
          number: revNumber,
          direction: payment.direction,
          transactionDate: correctionDate,
          partyId: payment.partyId,
          bookingId: payment.bookingId,
          description: `[PINDAH BUKU → ${targetBooking.reference}] ${payment.number}`.slice(0, 240),
          currency: payment.currency,
          amount: (-absAmount).toFixed(2),
          actualRate: payment.actualRate,
          baseAmount: (-absBase).toFixed(2),
          originCurrency: payment.originCurrency,
          originRate: payment.originRate,
          originAmount: absOrigOld !== null ? (-absOrigOld).toFixed(2) : null,
          method: payment.method,
          accountId: payment.accountId,
          termin: null,
          approvalStatus: 'REVERSAL',
          notes: `[REVERSAL_OF:#${payment.id}|${payment.number}] [REALLOCATED_TO:#${targetBooking.id}|${targetBooking.reference}] Alasan: ${reason}`.slice(0, 4000),
          attachmentName: null,
          attachmentData: null,
        })
        .returning();

      const prefix = dir === 'in' ? 'PIN' : 'POUT';
      const newNumber = `${prefix}-${new Date().getFullYear().toString().slice(2)}-${randomUUID().slice(0, 6).toUpperCase()}`;
      const [reallocatedPayment] = await tx
        .insert(payments)
        .values({
          number: newNumber,
          direction: payment.direction,
          transactionDate: payment.transactionDate,
          partyId: targetPartyId,
          bookingId: targetBooking.id,
          description: `${payment.description} [Pindah dari ${oldBooking?.reference || 'General'}]`.slice(0, 240),
          currency: payment.currency,
          amount: absAmount.toFixed(2),
          actualRate: payment.actualRate,
          baseAmount: absBase.toFixed(2),
          originCurrency: targetExpectedCurrency,
          originRate: conversion.originRate.toFixed(4),
          originAmount: storedOriginAmount.toFixed(2),
          method: payment.method,
          accountId: payment.accountId,
          termin,
          approvalStatus: payment.approvalStatus === 'PENDING_APPROVAL' ? 'PENDING_APPROVAL' : payment.approvalStatus === 'SENT_TO_VENDOR' ? 'SENT_TO_VENDOR' : 'APPROVED',
          notes: `[REALLOCATED_FROM:#${oldBooking?.id || 0}|${oldBooking?.reference || 'General'}|${payment.number}] Alasan: ${reason}`.slice(0, 4000),
          attachmentName: payment.attachmentName,
          attachmentData: payment.attachmentData,
        })
        .returning();

      await tx
        .update(payments)
        .set({
          approvalStatus: 'VOIDED',
          notes: [
            payment.notes || '',
            `[VOIDED_BY:#${reversalPayment.id}|${revNumber}|${correctionDate}] [REALLOCATED_TO:#${targetBooking.id}|${targetBooking.reference}|${newNumber}] Alasan: ${reason}`,
          ]
            .filter(Boolean)
            .join('\n')
            .slice(0, 4000),
        })
        .where(eq(payments.id, payment.id));

      const [existingTransfer] = await tx
        .select()
        .from(remittanceTransfers)
        .where(eq(remittanceTransfers.paymentId, payment.id));
      if (existingTransfer) {
        await tx
          .update(remittanceTransfers)
          .set({
            paymentId: reallocatedPayment.id,
            notes: `${existingTransfer.notes ? `${existingTransfer.notes} · ` : ''}[Reallocated ${payment.number} → ${newNumber} (${targetBooking.reference})]`.slice(0, 4000),
          })
          .where(eq(remittanceTransfers.id, existingTransfer.id));
      }

      if (payment.bookingId) {
        await syncBookingAverageExchangeRates(tx, payment.bookingId);
      }
      await syncBookingAverageExchangeRates(tx, targetBooking.id);

      return { reversalPayment, reallocatedPayment, targetBooking };
    });

    res.json({ ok: true, ...result });
  } catch (error) {
    if (error instanceof ApiHttpError) return res.status(error.status).json({ error: error.message });
    console.error('Reallocate payment error:', error);
    res.status(500).json({ error: 'Gagal memindahkan alokasi payment.' });
  }
});

// Safe Booking Correction: Cancel (+ auto-reverse active payments) OR Replace (+ move active payments)
apiRouter.post('/bookings/:id/correction', async (req, res) => {
  try {
    await ensureSeed();
    const id = parsePositiveInt(req.params.id);
    if (!id) return res.status(400).json({ error: 'Invalid booking ID.' });
    const body = req.body || {};
    const mode = body.mode === 'replace' ? 'replace' : 'cancel';
    const reason = String(body.reason || '').trim().slice(0, 500) || (mode === 'replace' ? 'Koreksi data booking dengan booking pengganti' : 'Pembatalan booking salah input');
    const requestedDate = String(body.correctionDate || '').trim();
    const correctionDate = /^\d{4}-\d{2}-\d{2}$/.test(requestedDate) ? requestedDate : today();

    const result = await db.transaction(async (tx) => {
      await tx.execute(sql`SELECT pg_advisory_xact_lock(7302, ${id})`);
      const [oldBooking] = await tx.select().from(bookings).where(eq(bookings.id, id));
      if (!oldBooking) throw new ApiHttpError(404, 'Booking tidak ditemukan.');
      if (isBookingCancelled(oldBooking)) {
        throw new ApiHttpError(409, 'Booking ini sudah berstatus Cancelled.');
      }

      const oldDetails = parseServiceDetails(oldBooking.serviceDetails);
      const oldPayments = await tx.select().from(payments).where(eq(payments.bookingId, oldBooking.id));
      const activePayments = oldPayments.filter((p) => !isPaymentVoidedOrReversal(p));

      if (mode === 'cancel') {
        const reversePayments = body.reversePayments !== false;
        const reversedList: Array<typeof payments.$inferSelect> = [];

        if (reversePayments && activePayments.length > 0) {
          // Reverse OUT payments first so IN reversal never violates payout guard
          const ordered = [
            ...activePayments.filter((p) => p.direction === 'out'),
            ...activePayments.filter((p) => p.direction !== 'out'),
          ];
          for (const p of ordered) {
            const [existingTransfer] = await tx
              .select()
              .from(remittanceTransfers)
              .where(eq(remittanceTransfers.paymentId, p.id));
            if (existingTransfer && existingTransfer.status === 'SUCCESS') {
              throw new ApiHttpError(
                400,
                `Payment ${p.number} memiliki pengiriman remittance berstatus SUCCESS. Gunakan mode "Booking Pengganti & Pindah Payment" agar leg remittance tetap utuh.`
              );
            }

            const revNumber = `REV-${new Date().getFullYear().toString().slice(2)}-${randomUUID().slice(0, 6).toUpperCase()}`;
            const absAmount = Math.abs(n(p.amount));
            const absBase = Math.abs(n(p.baseAmount));
            const absOrig = p.originAmount !== null ? Math.abs(n(p.originAmount)) : null;

            const [rev] = await tx
              .insert(payments)
              .values({
                number: revNumber,
                direction: p.direction,
                transactionDate: correctionDate,
                partyId: p.partyId,
                bookingId: p.bookingId,
                description: `[BATAL BOOKING ${oldBooking.reference}] Reversal ${p.number}`.slice(0, 240),
                currency: p.currency,
                amount: (-absAmount).toFixed(2),
                actualRate: p.actualRate,
                baseAmount: (-absBase).toFixed(2),
                originCurrency: p.originCurrency,
                originRate: p.originRate,
                originAmount: absOrig !== null ? (-absOrig).toFixed(2) : null,
                method: p.method,
                accountId: p.accountId,
                termin: null,
                approvalStatus: 'REVERSAL',
                notes: `[REVERSAL_OF:#${p.id}|${p.number}${p.termin ? `|T${p.termin}` : ''}] Batal Booking ${oldBooking.reference}: ${reason}`.slice(0, 4000),
                attachmentName: null,
                attachmentData: null,
              })
              .returning();

            await tx
              .update(payments)
              .set({
                approvalStatus: 'VOIDED',
                notes: [p.notes || '', `[VOIDED_BY:#${rev.id}|${revNumber}|${correctionDate}] Batal Booking: ${reason}`]
                  .filter(Boolean)
                  .join('\n')
                  .slice(0, 4000),
              })
              .where(eq(payments.id, p.id));

            if (existingTransfer && existingTransfer.status === 'PENDING') {
              await tx
                .update(remittanceTransfers)
                .set({
                  status: 'FAILED',
                  notes: `${existingTransfer.notes ? `${existingTransfer.notes} · ` : ''}[VOIDED via ${revNumber}] ${reason}`.slice(0, 4000),
                })
                .where(eq(remittanceTransfers.id, existingTransfer.id));
            }
            reversedList.push(rev);
          }
        } else if (!reversePayments && activePayments.length > 0) {
          throw new ApiHttpError(
            400,
            `Booking masih memiliki ${activePayments.length} pembayaran aktif. Aktifkan opsi auto-reversal payment atau pindahkan payment ke booking lain terlebih dahulu.`
          );
        }

        const nextDetails = {
          ...oldDetails,
          cancelledFromStatus: oldBooking.status || 'Confirmed',
          cancellationReason: reason,
          cancelledAt: correctionDate,
        };
        const [cancelledBooking] = await tx
          .update(bookings)
          .set({
            status: 'Cancelled',
            serviceDetails: JSON.stringify(nextDetails),
          })
          .where(eq(bookings.id, oldBooking.id))
          .returning();

        return { mode: 'cancel', cancelledBooking, reversedCount: reversedList.length, replacementBooking: null, reallocatedCount: 0 };
      }

      // mode === 'replace'
      const rep = (body.replacement || {}) as Record<string, unknown>;
      const nextClientId = parsePositiveInt(rep.clientId) || oldBooking.clientId;
      const nextVendorId = parsePositiveInt(rep.vendorId) || oldBooking.vendorId;
      const nextSell = Number.isFinite(Number(rep.sell)) && Number(rep.sell) > 0 ? Number(rep.sell) : n(oldBooking.sell);
      const nextHpp = Number.isFinite(Number(rep.hpp)) && Number(rep.hpp) >= 0 ? Number(rep.hpp) : n(oldBooking.hpp);
      const nextClientCur = String(rep.clientCurrency || oldBooking.clientCurrency || oldBooking.currency || 'SAR').toUpperCase();
      const nextVendorCur = String(rep.vendorCurrency || oldBooking.vendorCurrency || oldBooking.currency || 'SAR').toUpperCase();
      const nextInvoiceDate = /^\d{4}-\d{2}-\d{2}$/.test(String(rep.invoiceDate || ''))
        ? String(rep.invoiceDate)
        : oldBooking.invoiceDate;
      const nextService = String(rep.service || oldBooking.service).trim().slice(0, 40) || oldBooking.service;
      const nextDescription = String(rep.description || oldBooking.description).trim().slice(0, 240) || oldBooking.description;

      if (!nextClientId || !nextVendorId) {
        throw new ApiHttpError(400, 'Client dan Vendor pada booking pengganti wajib dipilih.');
      }
      const [[clientRow], [vendorRow]] = await Promise.all([
        tx.select().from(parties).where(eq(parties.id, nextClientId)),
        tx.select().from(parties).where(eq(parties.id, nextVendorId)),
      ]);
      if (!clientRow || clientRow.kind !== 'client' || !vendorRow || vendorRow.kind !== 'vendor') {
        throw new ApiHttpError(400, 'Client atau Vendor pengganti tidak valid.');
      }

      const rawRef = String(rep.reference || '').trim().toUpperCase().slice(0, 40);
      const newRef = rawRef && rawRef !== oldBooking.reference
        ? rawRef
        : `${oldBooking.reference}-R${randomUUID().slice(0, 3).toUpperCase()}`.slice(0, 40);

      const mergedRepDetails = {
        ...oldDetails,
        ...(typeof rep.serviceDetails === 'object' && rep.serviceDetails !== null ? rep.serviceDetails : {}),
        replacesBookingId: oldBooking.id,
        replacesBookingRef: oldBooking.reference,
        replacementReason: reason,
      };

      const [replacementBooking] = await tx
        .insert(bookings)
        .values({
          reference: newRef,
          service: nextService,
          description: nextDescription,
          clientId: nextClientId,
          vendorId: nextVendorId,
          currency: nextClientCur,
          clientCurrency: nextClientCur,
          vendorCurrency: nextVendorCur,
          sell: nextSell.toFixed(2),
          hpp: nextHpp.toFixed(2),
          serviceDetails: JSON.stringify(mergedRepDetails),
          invoiceDate: nextInvoiceDate,
          status: 'Confirmed',
        })
        .returning();

      const reallocatePayments = body.reallocatePayments !== false;
      let reallocatedCount = 0;

      if (reallocatePayments && activePayments.length > 0) {
        // Move IN payments first so payout guard on replacement booking sees approved IN
        const ordered = [
          ...activePayments.filter((p) => p.direction === 'in'),
          ...activePayments.filter((p) => p.direction !== 'in'),
        ];

        const targetPaymentsAcc: Array<typeof payments.$inferSelect> = [];
        for (const p of ordered) {
          const dir = p.direction === 'out' ? 'out' : 'in';
          const targetPartyId = dir === 'in' ? nextClientId : nextVendorId;
          const absAmount = Math.abs(n(p.amount));
          const payRate = Math.abs(n(p.actualRate)) || 1;
          const absBase = Math.abs(n(p.baseAmount));
          const targetExpectedCurrency = dir === 'in' ? nextClientCur : nextVendorCur;
          const targetBill = dir === 'in' ? nextSell : nextHpp;

          if (dir === 'out') {
            const guard = evaluateVendorPayoutGuard({
              bookingPayments: targetPaymentsAcc,
              sellCurrency: nextClientCur,
              costCurrency: nextVendorCur,
              payoutAmount: absAmount,
              payoutRate: payRate,
              payoutCurrency: p.currency,
            });
            if (!guard.allowed && guard.reason) {
              throw new ApiHttpError(400, `Booking pengganti: ${guard.reason}`);
            }
          }

          const targetSideExisting = targetPaymentsAcc.filter((x) => x.direction === dir);
          const progress = computeBookingSideProgress(replacementBooking, targetSideExisting, dir);
          const fallbackOriginRate = resolveBookingOriginRate(replacementBooking, dir);
          const effectiveOriginRate =
            targetExpectedCurrency === 'IDR'
              ? 1
              : p.currency.toUpperCase() === targetExpectedCurrency
                ? payRate
                : fallbackOriginRate;

          const conversion = convertPaymentToOriginCurrency(
            {
              direction: dir,
              currency: p.currency,
              amount: absAmount,
              actualRate: payRate,
              baseAmount: absBase,
              originCurrency: targetExpectedCurrency,
              originRate: effectiveOriginRate,
            },
            targetExpectedCurrency,
            effectiveOriginRate,
            targetBill
          );

          const tolerance = p.currency.toUpperCase() === targetExpectedCurrency ? 0.001 : 0.05;
          if (progress.paidOriginal + conversion.convertedAmount > targetBill + tolerance) {
            throw new ApiHttpError(
              400,
              `Total payment ${dir === 'in' ? 'Pay In' : 'Pay Out'} melebihi nilai kontrak booking pengganti (${targetExpectedCurrency} ${targetBill.toLocaleString('en-US')}).`
            );
          }

          const storedOriginAmount =
            p.currency.toUpperCase() === targetExpectedCurrency
              ? conversion.convertedAmount
              : Math.min(conversion.convertedAmount, Math.max(0, Math.round((targetBill - progress.paidOriginal) * 100) / 100));

          const termin = targetSideExisting.reduce((m, x) => Math.max(m, x.termin || 0), 0) + 1;
          const revNumber = `REV-${new Date().getFullYear().toString().slice(2)}-${randomUUID().slice(0, 6).toUpperCase()}`;
          const absOrigOld = p.originAmount !== null ? Math.abs(n(p.originAmount)) : null;

          const [rev] = await tx
            .insert(payments)
            .values({
              number: revNumber,
              direction: p.direction,
              transactionDate: correctionDate,
              partyId: p.partyId,
              bookingId: oldBooking.id,
              description: `[PINDAH → ${replacementBooking.reference}] ${p.number}`.slice(0, 240),
              currency: p.currency,
              amount: (-absAmount).toFixed(2),
              actualRate: p.actualRate,
              baseAmount: (-absBase).toFixed(2),
              originCurrency: p.originCurrency,
              originRate: p.originRate,
              originAmount: absOrigOld !== null ? (-absOrigOld).toFixed(2) : null,
              method: p.method,
              accountId: p.accountId,
              termin: null,
              approvalStatus: 'REVERSAL',
              notes: `[REVERSAL_OF:#${p.id}|${p.number}] [REALLOCATED_TO:#${replacementBooking.id}|${replacementBooking.reference}] ${reason}`.slice(0, 4000),
              attachmentName: null,
              attachmentData: null,
            })
            .returning();

          const prefix = dir === 'in' ? 'PIN' : 'POUT';
          const newPayNum = `${prefix}-${new Date().getFullYear().toString().slice(2)}-${randomUUID().slice(0, 6).toUpperCase()}`;
          const [newPay] = await tx
            .insert(payments)
            .values({
              number: newPayNum,
              direction: p.direction,
              transactionDate: p.transactionDate,
              partyId: targetPartyId,
              bookingId: replacementBooking.id,
              description: `${p.description} [Pindah dari ${oldBooking.reference}]`.slice(0, 240),
              currency: p.currency,
              amount: absAmount.toFixed(2),
              actualRate: p.actualRate,
              baseAmount: absBase.toFixed(2),
              originCurrency: targetExpectedCurrency,
              originRate: conversion.originRate.toFixed(4),
              originAmount: storedOriginAmount.toFixed(2),
              method: p.method,
              accountId: p.accountId,
              termin,
              approvalStatus: p.approvalStatus === 'PENDING_APPROVAL' ? 'PENDING_APPROVAL' : p.approvalStatus === 'SENT_TO_VENDOR' ? 'SENT_TO_VENDOR' : 'APPROVED',
              notes: `[REALLOCATED_FROM:#${oldBooking.id}|${oldBooking.reference}|${p.number}] ${reason}`.slice(0, 4000),
              attachmentName: p.attachmentName,
              attachmentData: p.attachmentData,
            })
            .returning();

          await tx
            .update(payments)
            .set({
              approvalStatus: 'VOIDED',
              notes: [
                p.notes || '',
                `[VOIDED_BY:#${rev.id}|${revNumber}|${correctionDate}] [REALLOCATED_TO:#${replacementBooking.id}|${replacementBooking.reference}|${newPayNum}]`,
              ]
                .filter(Boolean)
                .join('\n')
                .slice(0, 4000),
            })
            .where(eq(payments.id, p.id));

          const [leg] = await tx.select().from(remittanceTransfers).where(eq(remittanceTransfers.paymentId, p.id));
          if (leg) {
            await tx
              .update(remittanceTransfers)
              .set({
                paymentId: newPay.id,
                notes: `${leg.notes ? `${leg.notes} · ` : ''}[Moved ${p.number} → ${newPayNum} (${replacementBooking.reference})]`.slice(0, 4000),
              })
              .where(eq(remittanceTransfers.id, leg.id));
          }

          targetPaymentsAcc.push(newPay);
          reallocatedCount++;
        }
      }

      const [cancelledBooking] = await tx
        .update(bookings)
        .set({
          status: 'Cancelled',
          serviceDetails: JSON.stringify({
            ...oldDetails,
            cancelledFromStatus: oldBooking.status || 'Confirmed',
            cancellationReason: reason,
            replacedByBookingId: replacementBooking.id,
            replacedByBookingRef: replacementBooking.reference,
            cancelledAt: correctionDate,
          }),
        })
        .where(eq(bookings.id, oldBooking.id))
        .returning();

      await syncBookingAverageExchangeRates(tx, replacementBooking.id);

      return { mode: 'replace', cancelledBooking, replacementBooking, reallocatedCount, reversedCount: reallocatedCount };
    });

    res.json({ ok: true, ...result });
  } catch (error) {
    if (error instanceof ApiHttpError) return res.status(error.status).json({ error: error.message });
    console.error('Booking correction error:', error);
    res.status(500).json({ error: 'Gagal memproses koreksi booking.' });
  }
});

apiRouter.get('/payments/:id/attachment', async (req, res) => {
  try {
    const id = parsePositiveInt(req.params.id);
    if (!id) return res.status(400).json({ error: 'Invalid payment ID.' });
    const [item] = await getAttachment(id);
    if (!item?.data) return res.status(404).json({ error: 'Attachment not found' });
    const match = item.data.match(/^data:(application\/pdf|image\/(?:png|jpeg|webp));base64,([\s\S]*)$/);
    if (!match) return res.status(400).json({ error: 'Invalid attachment' });
    const buf = Buffer.from(match[2], 'base64');
    res.setHeader('Content-Type', match[1]);
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Content-Security-Policy', 'sandbox');
    res.setHeader('Cache-Control', 'private, no-store');
    res.setHeader(
      'Content-Disposition',
      `inline; filename="${(item.name || 'attachment').replace(/[^a-zA-Z0-9._-]/g, '_')}"`
    );
    res.send(buf);
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: 'Unable to fetch attachment' });
  }
});

// Parties (CRM)
function partyValuesOf(b: Record<string, unknown>) {
  const text = (v: unknown, max: number) => (String(v ?? '').trim() ? String(v).trim().slice(0, max) : null);
  return {
    name: String(b.name ?? '').trim().slice(0, 180),
    kind: String(b.kind ?? ''),
    code: String(b.code ?? '').trim().slice(0, 30),
    status: b.status === 'Inactive' ? 'Inactive' : 'Active',
    email: text(b.email, 180),
    phone: text(b.phone, 40),
    address: text(b.address, 240),
    city: text(b.city, 100),
    country: text(b.country, 100),
    website: text(b.website, 180),
    taxNumber: text(b.taxNumber, 60),
    picName: text(b.picName, 140),
    picRole: text(b.picRole, 100),
    picPhone: text(b.picPhone, 40),
    picEmail: text(b.picEmail, 180),
    billingAddress: text(b.billingAddress, 240),
    paymentTerms:
      Number.isFinite(Number(b.paymentTerms)) && Number(b.paymentTerms) >= 0
        ? Math.floor(Number(b.paymentTerms))
        : 30,
    preferredCurrency: ['IDR', 'SAR', 'USD'].includes(String(b.preferredCurrency))
      ? String(b.preferredCurrency)
      : 'SAR',
    bankName: text(b.bankName, 120),
    bankAccountName: text(b.bankAccountName, 140),
    bankAccountNumber: text(b.bankAccountNumber, 60),
  };
}

apiRouter.post('/parties', async (req, res) => {
  try {
    await ensureSeed();
    const values = partyValuesOf(req.body);
    if (!values.name || !values.code || !['client', 'vendor'].includes(values.kind)) {
      return res.status(400).json({ error: 'Company name, code, and type are required.' });
    }
    const [item] = await db.insert(parties).values(values).returning();
    res.status(201).json({ party: item });
  } catch (error) {
    console.error(error);
    res.status(400).json({ error: 'Could not save the record. Check that the code is unique.' });
  }
});

apiRouter.patch('/parties', async (req, res) => {
  try {
    await ensureSeed();
    const values = partyValuesOf(req.body || {});
    const id = parsePositiveInt(req.body?.id);
    if (!id || !values.name || !values.code || !['client', 'vendor'].includes(values.kind)) {
      return res.status(400).json({ error: 'Valid ID, company name, code, and type are required.' });
    }
    const [item] = await db.update(parties).set(values).where(eq(parties.id, id)).returning();
    if (!item) return res.status(404).json({ error: 'Record not found.' });
    res.json({ party: item });
  } catch (error) {
    console.error(error);
    res.status(400).json({ error: 'Could not save the record. Check that the code is unique.' });
  }
});

// Accounts
apiRouter.post('/accounts', async (req, res) => {
  try {
    await ensureSeed();
    const b = req.body || {};
    const openingBalance = b.openingBalance === undefined || b.openingBalance === '' ? 0 : Number(b.openingBalance);
    if (
      !String(b.code || '').trim() ||
      !String(b.name || '').trim() ||
      !['ASSET', 'INCOME', 'EXPENSE', 'LIABILITY'].includes(b.type) ||
      !['IDR', 'SAR', 'USD'].includes(b.currency) ||
      !Number.isFinite(openingBalance)
    ) {
      return res.status(400).json({ error: 'Complete the account details with valid numeric values.' });
    }
    const values = {
      code: String(b.code).trim().slice(0, 20),
      name: String(b.name).trim().slice(0, 120),
      type: b.type,
      currency: b.currency,
      openingBalance: openingBalance.toFixed(2),
    };
    const [item] = await db.insert(accounts).values(values).returning();
    res.status(201).json({ account: item });
  } catch (error) {
    console.error(error);
    res.status(400).json({ error: 'Could not save account. Check that the code is unique.' });
  }
});

apiRouter.patch('/accounts', async (req, res) => {
  try {
    await ensureSeed();
    const b = req.body || {};
    const id = parsePositiveInt(b.id);
    const openingBalance = b.openingBalance === undefined || b.openingBalance === '' ? 0 : Number(b.openingBalance);
    if (
      !id ||
      !String(b.code || '').trim() ||
      !String(b.name || '').trim() ||
      !['ASSET', 'INCOME', 'EXPENSE', 'LIABILITY'].includes(b.type) ||
      !['IDR', 'SAR', 'USD'].includes(b.currency) ||
      !Number.isFinite(openingBalance)
    ) {
      return res.status(400).json({ error: 'Complete the account details with valid numeric values.' });
    }
    const values = {
      code: String(b.code).trim().slice(0, 20),
      name: String(b.name).trim().slice(0, 120),
      type: b.type,
      currency: b.currency,
      openingBalance: openingBalance.toFixed(2),
    };
    const [item] = await db.update(accounts).set(values).where(eq(accounts.id, id)).returning();
    if (!item) return res.status(404).json({ error: 'Account not found.' });
    res.json({ account: item });
  } catch (error) {
    console.error(error);
    res.status(400).json({ error: 'Could not save account. Check that the code is unique.' });
  }
});

// Remittances
function remitValuesOf(b: Record<string, unknown>) {
  const text = (v: unknown, max: number) => (String(v ?? '').trim() ? String(v).trim().slice(0, max) : null);
  const rate = Number(b.defaultRate);
  return {
    name: String(b.name ?? '').trim().slice(0, 180),
    code: String(b.code ?? '').trim().slice(0, 30),
    status: b.status === 'Inactive' ? 'Inactive' : 'Active',
    email: text(b.email, 180),
    phone: text(b.phone, 40),
    address: text(b.address, 240),
    city: text(b.city, 100),
    country: text(b.country, 100),
    picName: text(b.picName, 140),
    picRole: text(b.picRole, 100),
    picPhone: text(b.picPhone, 40),
    picEmail: text(b.picEmail, 180),
    bankName: text(b.bankName, 120),
    bankAccountName: text(b.bankAccountName, 140),
    bankAccountNumber: text(b.bankAccountNumber, 60),
    defaultRate: Number.isFinite(rate) && rate > 0 ? rate.toFixed(4) : null,
    feeNote: text(b.feeNote, 240),
  };
}

apiRouter.post('/remittances', async (req, res) => {
  try {
    await ensureSeed();
    const values = remitValuesOf(req.body);
    if (!values.name || !values.code) {
      return res.status(400).json({ error: 'Company name and code are required.' });
    }
    const [item] = await db.insert(remittances).values(values).returning();
    res.status(201).json({ remittance: item });
  } catch (error) {
    console.error(error);
    res.status(400).json({ error: 'Could not save. Check that the code is unique.' });
  }
});

apiRouter.patch('/remittances', async (req, res) => {
  try {
    await ensureSeed();
    const values = remitValuesOf(req.body || {});
    const id = parsePositiveInt(req.body?.id);
    if (!id || !values.name || !values.code) {
      return res.status(400).json({ error: 'Valid ID, company name, and code are required.' });
    }
    const [item] = await db.update(remittances).set(values).where(eq(remittances.id, id)).returning();
    if (!item) return res.status(404).json({ error: 'Record not found.' });
    res.json({ remittance: item });
  } catch (error) {
    console.error(error);
    res.status(400).json({ error: 'Could not save. Check that the code is unique.' });
  }
});

// Transfers
const TRANSFER_STATUSES = ['PENDING', 'SUCCESS', 'FAILED'];

apiRouter.post('/transfers', async (req, res) => {
  try {
    await ensureSeed();
    const b = req.body || {};
    const paymentId = parsePositiveInt(b.paymentId);
    const remittanceId = parsePositiveInt(b.remittanceId);
    const status = TRANSFER_STATUSES.includes(b.status) ? b.status : 'PENDING';
    if (!paymentId || !remittanceId) {
      return res.status(400).json({ error: 'Payment and remittance are required.' });
    }
    const leg = await db.transaction(async (tx) => {
      await tx.execute(sql`SELECT pg_advisory_xact_lock(7303, ${paymentId})`);
      const [[payment], [remit], [existing]] = await Promise.all([
        tx.select().from(payments).where(eq(payments.id, paymentId)),
        tx.select().from(remittances).where(eq(remittances.id, remittanceId)),
        tx.select().from(remittanceTransfers).where(eq(remittanceTransfers.paymentId, paymentId)),
      ]);
      if (!payment || payment.direction !== 'out') {
        throw new ApiHttpError(400, 'Only Pay Out transactions can have a delivery leg.');
      }
      if (!remit || remit.status !== 'Active') {
        throw new ApiHttpError(400, 'Choose an active remittance company.');
      }
      if (existing) {
        throw new ApiHttpError(400, 'This payment already has a delivery leg.');
      }
      const [created] = await tx
        .insert(remittanceTransfers)
        .values({
          paymentId,
          remittanceId,
          status,
          sentDate: /^\d{4}-\d{2}-\d{2}$/.test(String(b.sentDate || '')) ? b.sentDate : today(),
          confirmedDate: status === 'SUCCESS' ? today() : null,
          notes: b.notes ? String(b.notes).slice(0, 4000) : null,
        })
        .returning();
      if (status === 'SUCCESS') {
        await tx
          .update(payments)
          .set({ approvalStatus: 'SENT_TO_VENDOR' })
          .where(eq(payments.id, paymentId));
      }
      return created;
    });
    res.status(201).json({ transfer: leg });
  } catch (error) {
    if (error instanceof ApiHttpError) {
      return res.status(error.status).json({ error: error.message });
    }
    console.error(error);
    res.status(500).json({ error: 'Unable to save delivery leg.' });
  }
});

apiRouter.patch('/transfers', async (req, res) => {
  try {
    await ensureSeed();
    const b = req.body || {};
    const id = parsePositiveInt(b.id);
    const status = String(b.status || '');
    if (!id || !TRANSFER_STATUSES.includes(status)) {
      return res.status(400).json({ error: 'Delivery leg and status are required.' });
    }
    const updated = await db.transaction(async (tx) => {
      const [leg] = await tx.select().from(remittanceTransfers).where(eq(remittanceTransfers.id, id));
      if (!leg) throw new ApiHttpError(404, 'Delivery leg not found.');
      await tx.execute(sql`SELECT pg_advisory_xact_lock(7303, ${leg.paymentId})`);
      if (leg.status === 'SUCCESS') {
        throw new ApiHttpError(400, 'A successful delivery is final and cannot change.');
      }
      if (leg.status === 'PENDING' && status === 'PENDING') {
        return leg;
      }
      const [saved] = await tx
        .update(remittanceTransfers)
        .set({
          status,
          confirmedDate: status === 'SUCCESS' ? today() : null,
          notes: b.notes !== undefined ? (b.notes ? String(b.notes).slice(0, 4000) : null) : leg.notes,
        })
        .where(eq(remittanceTransfers.id, id))
        .returning();
      if (status === 'SUCCESS') {
        await tx
          .update(payments)
          .set({ approvalStatus: 'SENT_TO_VENDOR' })
          .where(eq(payments.id, leg.paymentId));
      }
      return saved;
    });
    res.json({ transfer: updated });
  } catch (error) {
    if (error instanceof ApiHttpError) {
      return res.status(error.status).json({ error: error.message });
    }
    console.error(error);
    res.status(500).json({ error: 'Unable to update delivery leg.' });
  }
});

// Settings
apiRouter.get('/settings', async (_req, res) => {
  try {
    res.json({ settings: await getSettings({ assetMode: 'url' }) });
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: 'Unable to load settings.' });
  }
});

const ALLOWED_BRANDING_KINDS = new Set<BrandingAssetKind>(['logo', 'favicon', 'stamp', 'signature']);

apiRouter.get('/settings/asset/:kind', async (req, res) => {
  try {
    const kind = String(req.params.kind || '').toLowerCase() as BrandingAssetKind;
    if (!ALLOWED_BRANDING_KINDS.has(kind)) {
      return res.status(404).json({ error: 'Branding asset not found.' });
    }
    const asset = await getCompanyBrandingAsset(kind);
    if (!asset) {
      return res.status(404).json({ error: 'Branding asset is empty.' });
    }
    const quotedEtag = `"${asset.etag}"`;
    res.setHeader('ETag', quotedEtag);
    res.setHeader('Cache-Control', 'public, max-age=300, stale-while-revalidate=3600');
    res.setHeader('X-Content-Type-Options', 'nosniff');
    const ifNoneMatch = String(req.headers['if-none-match'] || '').replace(/W\//g, '').trim();
    if (ifNoneMatch === quotedEtag || ifNoneMatch === asset.etag) {
      return res.status(304).end();
    }
    res.setHeader('Content-Type', asset.mimeType);
    res.setHeader('Content-Length', String(asset.buffer.length));
    return res.send(asset.buffer);
  } catch (error) {
    console.error('Branding asset error:', error);
    return res.status(500).json({ error: 'Unable to load branding asset.' });
  }
});

apiRouter.post('/settings', async (req, res) => {
  try {
    const b = req.body;
    const patch: {
      visaProducts?: string[];
      fullGroup?: number;
      chargeSeat?: number;
      hppVisaOnly?: number;
      companyProfile?: CompanyProfile;
      documentDesign?: DocumentDesignSettings;
      hotelMaster?: HotelMasterItem[];
    } = {};

    if (b.visaProducts !== undefined) {
      if (!Array.isArray(b.visaProducts) || !b.visaProducts.length || b.visaProducts.length > 12) {
        return res.status(400).json({ error: 'Provide 1–12 visa products.' });
      }
      const cleaned = b.visaProducts.map((x: unknown) => String(x ?? '').trim().slice(0, 60)).filter(Boolean);
      if (!cleaned.length || new Set(cleaned).size !== cleaned.length) {
        return res.status(400).json({ error: 'Product names must be unique and non-empty.' });
      }
      patch.visaProducts = cleaned;
    }
    if (b.fullGroup !== undefined) {
      const v = Math.floor(Number(b.fullGroup));
      if (!Number.isFinite(v) || v < 1 || v > 500) {
        return res.status(400).json({ error: 'Full group must be 1–500 pax.' });
      }
      patch.fullGroup = v;
    }
    if (b.chargeSeat !== undefined) {
      const v = Number(b.chargeSeat);
      if (!Number.isFinite(v) || v < 0 || v > 1000000000) {
        return res.status(400).json({ error: 'Charge seat must be a valid amount.' });
      }
      patch.chargeSeat = v;
    }
    if (b.hppVisaOnly !== undefined) {
      const v = Number(b.hppVisaOnly);
      if (!Number.isFinite(v) || v < 0 || v > 1000000000) {
        return res.status(400).json({ error: 'HPP Visa Only must be a valid amount.' });
      }
      patch.hppVisaOnly = v;
    }
    if (b.companyProfile !== undefined) {
      if (!b.companyProfile || typeof b.companyProfile !== 'object' || Array.isArray(b.companyProfile)) {
        return res.status(400).json({ error: 'Provide a valid company profile.' });
      }
      const limits: Record<keyof CompanyProfile, number> = {
        companyName: 180,
        legalName: 180,
        registrationNumber: 100,
        taxNumber: 100,
        email: 180,
        phone: 80,
        fax: 40,
        website: 180,
        address: 400,
        city: 100,
        country: 100,
        postalCode: 24,
        bankName: 120,
        bankAccountName: 180,
        bankAccountNumber: 80,
        iban: 80,
        invoiceFooter: 500,
        productDetail: 800,
        termsText: 2000,
        importantNotice: 240,
        logoData: 4_000_000,
        faviconData: 2_000_000,
        stampData: 4_000_000,
        signatureData: 4_000_000,
        signerName: 180,
        signerRole: 180,
      };
      const rawProfile = b.companyProfile as Record<string, unknown>;
      const imageFieldKinds: Record<string, BrandingAssetKind> = {
        logoData: 'logo',
        faviconData: 'favicon',
        stampData: 'stamp',
        signatureData: 'signature',
      };
      for (const [imgKey, kind] of Object.entries(imageFieldKinds)) {
        const rawVal = String(rawProfile[imgKey] ?? '').trim();
        if (
          rawVal &&
          !isBrandingAssetRef(rawVal, kind) &&
          !sanitizeSafeImageDataUrl(rawVal, limits[imgKey as keyof CompanyProfile])
        ) {
          return res.status(400).json({
            error: `Format atau ukuran gambar "${imgKey}" tidak valid. Gunakan PNG, JPG, WEBP, atau ICO.`,
          });
        }
      }
      const cleaned = Object.fromEntries(
        Object.entries(limits).map(([key, max]) => {
          const kind = imageFieldKinds[key];
          if (kind) {
            const rawVal = String(rawProfile[key] ?? '').trim();
            return [key, isBrandingAssetRef(rawVal, kind) ? rawVal : sanitizeSafeImageDataUrl(rawVal, max)];
          }
          return [key, String(rawProfile[key] ?? '').trim().slice(0, max)];
        })
      ) as CompanyProfile;
      if (!cleaned.companyName) {
        return res.status(400).json({ error: 'Company display name is required.' });
      }
      patch.companyProfile = cleaned;
    }
    if (b.documentDesign !== undefined) {
      if (!b.documentDesign || typeof b.documentDesign !== 'object' || Array.isArray(b.documentDesign)) {
        return res.status(400).json({ error: 'Provide valid document design settings.' });
      }
      patch.documentDesign = normalizeDocumentDesign(b.documentDesign as Record<string, unknown>);
    }
    if (b.hotelMaster !== undefined) {
      if (!Array.isArray(b.hotelMaster) || b.hotelMaster.length > 500) {
        return res.status(400).json({ error: 'Provide up to 500 valid hotel master entries.' });
      }
      const cleanedHotels = sanitizeHotelMasterList(b.hotelMaster);
      if (!cleanedHotels.length) {
        return res.status(400).json({ error: 'Provide at least 1 valid hotel entry with a non-empty name.' });
      }
      patch.hotelMaster = cleanedHotels;
    }
    res.json({ settings: await saveSettings(patch, { assetMode: 'url' }) });
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: 'Unable to save settings.' });
  }
});

// Download full database backup JSON before reset
apiRouter.get('/settings/backup', async (_req, res) => {
  try {
    const backup = await getCompanyFullBackup();
    const dateStr = new Date().toISOString().slice(0, 10);
    res.setHeader('Content-Type', 'application/json');
    res.setHeader('Content-Disposition', `attachment; filename="tamima-backup-${dateStr}.json"`);
    res.setHeader('Cache-Control', 'private, no-store');
    res.send(JSON.stringify(backup, null, 2));
  } catch (error) {
    console.error('Backup error:', error);
    res.status(500).json({ error: 'Gagal membuat file backup database.' });
  }
});

// Set As New Company (Mulai Dari Awal)
apiRouter.post('/settings/new-company', async (req, res) => {
  try {
    const b = req.body || {};
    const companyProfile = b.companyProfile;
    if (!companyProfile || typeof companyProfile !== 'object') {
      return res.status(400).json({ error: 'Profil perusahaan baru wajib diisi.' });
    }
    const companyName = String(companyProfile.companyName || '').trim().slice(0, 180);
    if (!companyName) {
      return res.status(400).json({ error: 'Nama Perusahaan Baru wajib diisi.' });
    }
    const confirmText = String(b.confirmText || '').trim().toUpperCase();
    if (confirmText !== 'MULAI BARU' && confirmText !== companyName.toUpperCase()) {
      return res.status(400).json({
        error: 'Konfirmasi wajib diisi. Ketik MULAI BARU atau nama perusahaan baru untuk melanjutkan.',
      });
    }

    const options: NewCompanyOptions = {
      companyProfile: {
        companyName,
        legalName: String(companyProfile.legalName || companyName).trim().slice(0, 180),
        registrationNumber: String(companyProfile.registrationNumber || '').trim().slice(0, 100),
        taxNumber: String(companyProfile.taxNumber || '').trim().slice(0, 100),
        email: String(companyProfile.email || '').trim().slice(0, 180),
        phone: String(companyProfile.phone || '').trim().slice(0, 80),
        fax: String(companyProfile.fax || '-').trim().slice(0, 40),
        website: String(companyProfile.website || '').trim().slice(0, 180),
        address: String(companyProfile.address || '').trim().slice(0, 400),
        city: String(companyProfile.city || '').trim().slice(0, 100),
        country: String(companyProfile.country || 'Indonesia').trim().slice(0, 100),
        postalCode: String(companyProfile.postalCode || '').trim().slice(0, 24),
        bankName: String(companyProfile.bankName || '').trim().slice(0, 120),
        bankAccountName: String(companyProfile.bankAccountName || '').trim().slice(0, 180),
        bankAccountNumber: String(companyProfile.bankAccountNumber || '').trim().slice(0, 80),
        iban: String(companyProfile.iban || '').trim().slice(0, 80),
        invoiceFooter: String(companyProfile.invoiceFooter || '').trim().slice(0, 500),
        productDetail: String(companyProfile.productDetail || '').trim().slice(0, 800),
        termsText: String(companyProfile.termsText || '').trim().slice(0, 2000),
        importantNotice: String(companyProfile.importantNotice || '').trim().slice(0, 240),
        logoData: isBrandingAssetRef(companyProfile.logoData, 'logo')
          ? String(companyProfile.logoData).trim()
          : sanitizeSafeImageDataUrl(companyProfile.logoData, 4_000_000),
        faviconData: isBrandingAssetRef(companyProfile.faviconData, 'favicon')
          ? String(companyProfile.faviconData).trim()
          : sanitizeSafeImageDataUrl(companyProfile.faviconData, 2_000_000),
        stampData: isBrandingAssetRef(companyProfile.stampData, 'stamp')
          ? String(companyProfile.stampData).trim()
          : sanitizeSafeImageDataUrl(companyProfile.stampData, 4_000_000),
        signatureData: isBrandingAssetRef(companyProfile.signatureData, 'signature')
          ? String(companyProfile.signatureData).trim()
          : sanitizeSafeImageDataUrl(companyProfile.signatureData, 4_000_000),
        signerName: String(companyProfile.signerName || 'Pimpinan Perusahaan').trim().slice(0, 180),
        signerRole: String(companyProfile.signerRole || 'Direktur').trim().slice(0, 180),
      },
      clearBookingsAndInvoices: b.clearBookingsAndInvoices !== false,
      clearHhrRecords: b.clearHhrRecords !== false,
      clearParties: Boolean(b.clearParties),
      resetAccountsToCleanDefault: b.resetAccountsToCleanDefault !== false,
      resetVisaDefaults: Boolean(b.resetVisaDefaults),
      actor: String(b.actor || 'Administrator').trim().slice(0, 100),
    };

    const result = await setAsNewCompany(options);
    res.json({
      message: `Perusahaan "${companyName}" berhasil disetel. Database siap digunakan dari awal.`,
      ...result,
    });
  } catch (error) {
    console.error('Set as new company error:', error);
    res.status(500).json({ error: 'Gagal mengatur perusahaan baru. Silakan coba lagi.' });
  }
});

// Documents
apiRouter.get('/documents', async (req, res) => {
  try {
    await ensureSeed();
    const page = Math.max(1, Math.floor(Number(req.query.page || 1)));
    const pageSize = Math.min(30, Math.max(5, Math.floor(Number(req.query.pageSize || 15))));
    const type = String(req.query.type || '').toUpperCase();
    const q = String(req.query.q || '').trim().slice(0, 120);
    const filterBookingId = req.query.bookingId ? parsePositiveInt(req.query.bookingId) : null;

    const filters = [];
    if (filterBookingId) filters.push(eq(documents.bookingId, filterBookingId));
    if ((TYPES as readonly string[]).includes(type)) filters.push(eq(documents.documentType, type));
    if (q) {
      const pattern = `%${q.replace(/[%_]/g, '\\$&')}%`;
      filters.push(
        or(
          ilike(documents.documentNumber, pattern),
          ilike(documents.title, pattern),
          ilike(documents.description, pattern)
        )!
      );
    }
    const where = filters.length ? and(...filters) : undefined;
    const [rawItems, totals] = await Promise.all([
      db
        .select({
          id: documents.id,
          documentNumber: documents.documentNumber,
          documentType: documents.documentType,
          bookingId: documents.bookingId,
          partyId: documents.partyId,
          title: documents.title,
          description: documents.description,
          issueDate: documents.issueDate,
          fileName: documents.fileName,
          mimeType: documents.mimeType,
          fileSize: documents.fileSize,
          invoiceData: sql<string | null>`CASE WHEN ${documents.invoiceData} IS NOT NULL THEN regexp_replace(${documents.invoiceData}, '"(logoData|stampData|signatureData|faviconData)"\\s*:\\s*"data:[^"]*"', '"\\1":""', 'g') ELSE NULL END`,
          createdAt: documents.createdAt,
        })
        .from(documents)
        .where(where)
        .orderBy(desc(documents.createdAt), desc(documents.id))
        .limit(pageSize)
        .offset((page - 1) * pageSize),
      db.select({ total: count() }).from(documents).where(where),
    ]);
    const items = rawItems.map(({ invoiceData, ...rest }) => {
      let hasInvoiceData = false;
      let invoiceTotal: number | null = null;
      let invoiceCurrency: string | null = null;
      if (invoiceData) {
        hasInvoiceData = true;
        try {
          const parsed = JSON.parse(invoiceData) as Record<string, unknown>;
          if (parsed && typeof parsed === 'object') {
            const rawTotal = parsed.total ?? parsed.totalAmount ?? parsed.amount;
            const numTotal = rawTotal !== undefined && rawTotal !== null ? Number(rawTotal) : NaN;
            if (Number.isFinite(numTotal)) invoiceTotal = numTotal;
            if (typeof parsed.currency === 'string' && parsed.currency.trim()) {
              invoiceCurrency = parsed.currency.trim();
            }
          }
        } catch {
          // ignore malformed legacy snapshot
        }
      }
      return {
        ...rest,
        invoiceData: null,
        hasInvoiceData,
        invoiceTotal,
        invoiceCurrency,
      };
    });
    res.json({ documents: items, total: Number(totals[0]?.total || 0), page, pageSize });
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: 'Unable to load booking documents.' });
  }
});

apiRouter.get('/documents/:id', async (req, res) => {
  try {
    await ensureSeed();
    const id = parsePositiveInt(req.params.id);
    if (!id) return res.status(400).json({ error: 'Invalid document ID.' });
    const [doc] = await db
      .select({
        id: documents.id,
        documentNumber: documents.documentNumber,
        documentType: documents.documentType,
        bookingId: documents.bookingId,
        partyId: documents.partyId,
        title: documents.title,
        description: documents.description,
        issueDate: documents.issueDate,
        fileName: documents.fileName,
        mimeType: documents.mimeType,
        fileSize: documents.fileSize,
        invoiceData: documents.invoiceData,
        createdAt: documents.createdAt,
      })
      .from(documents)
      .where(eq(documents.id, id))
      .limit(1);
    if (!doc) return res.status(404).json({ error: 'Document not found.' });
    res.json({ document: doc });
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: 'Unable to load document details.' });
  }
});

apiRouter.post('/documents', async (req, res) => {
  try {
    await ensureSeed();
    const company = (await getSettings({ assetMode: 'data' })).companyProfile;
    const resolveDocAsset = (incoming: unknown, fallbackRaw: string | undefined, kind: BrandingAssetKind) => {
      if (incoming === undefined || isBrandingAssetRef(incoming, kind)) {
        return sanitizeSafeImageDataUrl(fallbackRaw, 4_000_000);
      }
      return sanitizeSafeImageDataUrl(incoming, 4_000_000);
    };
    const body = req.body || {};
    const documentType = String(body.documentType || '').toUpperCase() as DocType;
    const bookingId = parsePositiveInt(body.bookingId);
    if (!(TYPES as readonly string[]).includes(documentType)) {
      return res.status(400).json({ error: 'Choose a valid document type.' });
    }
    if (!bookingId) {
      return res.status(400).json({ error: 'Every document must be linked to a valid booking.' });
    }

    const [booking] = await db.select().from(bookings).where(eq(bookings.id, bookingId));
    if (!booking) {
      return res.status(400).json({ error: 'Every document must be linked to a booking.' });
    }

    const issueDate = /^\d{4}-\d{2}-\d{2}$/.test(String(body.issueDate || ''))
      ? String(body.issueDate)
      : day();
    let title = String(body.title || '').trim().slice(0, 180);
    let description = body.description ? String(body.description).trim().slice(0, 4000) : null;
    let partyId: number | null = null;
    if (body.partyId !== undefined && body.partyId !== null && body.partyId !== '') {
      const parsedPartyId = parsePositiveInt(body.partyId);
      if (!parsedPartyId) {
        return res.status(400).json({ error: 'Selected client/vendor ID is invalid.' });
      }
      partyId = parsedPartyId;
    } else if (documentType === 'INVOICE' || documentType === 'CL' || documentType === 'RECEIPT') {
      partyId = booking.clientId;
    }

    let invoiceData: string | null = null;
    let fileName: string | null = null;
    let mimeType: string | null = null;
    let fileSize: number | null = null;
    let fileData: string | null = null;

    if (partyId) {
      const [party] = await db.select().from(parties).where(eq(parties.id, partyId));
      if (!party) return res.status(400).json({ error: 'Selected client/vendor was not found.' });
    }

    const bookingDetails = parseServiceDetails(booking.serviceDetails);
    const bookingRate = Number(bookingDetails.manualExchangeRate) > 0
      ? Number(bookingDetails.manualExchangeRate)
      : undefined;
    const bookingTenor = bookingDetails.paymentTenor;

    const [clientRows, bookingPayments] = documentType === 'INVOICE' || documentType === 'CL' || documentType === 'RECEIPT'
      ? await Promise.all([
          booking.clientId ? db.select().from(parties).where(eq(parties.id, booking.clientId)) : Promise.resolve([]),
          db.select().from(payments).where(eq(payments.bookingId, bookingId)),
        ])
      : [[], []];
    const client = clientRows[0] || null;

    if (documentType === 'INVOICE') {
      const input = (body.invoiceData && typeof body.invoiceData === 'object' ? body.invoiceData : {}) as Record<string, unknown>;
      const rawRequestedCur = String(input.currency || input.fxPair || booking.clientCurrency || booking.currency || 'SAR').toUpperCase();
      if (!CURRENCIES.includes(rawRequestedCur)) {
        return res.status(400).json({ error: 'Choose a supported invoice currency.' });
      }
      const fxPair = normalizeInvoiceCurrency(rawRequestedCur);
      const rawItems = Array.isArray(input.lineItems) ? input.lineItems.slice(0, 50) : [];
      const lineItems = rawItems.length
        ? rawItems.map((item: Record<string, unknown>, index: number) =>
            computeLine({
              itemNo: String(item.itemNo || index + 1),
              description: String(item.description || ''),
              quantity: Number(item.quantity ?? item.qty),
              unit: String(item.unit || ''),
              checkIn: String(item.checkIn || ''),
              checkOut: String(item.checkOut || ''),
              day: Number(item.day),
              price: Number(item.price ?? item.unitPrice),
              discount: Number(item.discount),
            })
          )
        : buildInvoiceLinesFromBooking(booking);

      if (!lineItems.length) {
        return res.status(400).json({ error: 'Add at least one invoice line item.' });
      }
      const fxRate = fxPair === 'IDR'
        ? 1
        : (Number(input.fxRate ?? bookingRate ?? 0) || getDefaultManualRate(fxPair));
      const paidInIdr = bookingPayments
        .filter((p) => String(p.direction || '').toLowerCase() === 'in')
        .reduce((sum, p) => sum + (Number(p.baseAmount) || 0), 0);
      const deposit = input.deposit !== undefined && input.deposit !== ''
        ? Number(input.deposit) || 0
        : Math.round(paidInIdr);

      const safeLogo = resolveDocAsset(input.logoData, company.logoData, 'logo');
      const safeStamp = resolveDocAsset(input.stampData, company.stampData, 'stamp');
      const safeSignature = resolveDocAsset(input.signatureData, company.signatureData, 'signature');

      const baseSnapshot = buildInvoiceFromBooking({
        booking,
        payments: bookingPayments,
        client,
        company,
        issueDate,
        dueDate: /^\d{4}-\d{2}-\d{2}$/.test(String(input.dueDate || ''))
          ? String(input.dueDate)
          : undefined,
        fxPair,
        fxRate,
        deposit,
        lineItems,
        overrides: {
          poNumber: String(input.poNumber || '').trim().slice(0, 60),
          refPo: String(input.refPo || input.poNumber || booking.reference).trim().slice(0, 60),
          customerName: String(input.customerName || input.billToName || client?.picName || client?.name || '').trim().slice(0, 180),
          customerCompany: String(input.customerCompany || client?.name || '').trim().slice(0, 180),
          customerCity: String(input.customerCity || client?.city || '').trim().slice(0, 100),
          customerPoNote: String(input.customerPoNote || '').trim().slice(0, 240),
          sellerName: String(input.sellerName || company.companyName).trim().slice(0, 180),
          sellerLegalName: String(input.sellerLegalName || company.legalName).trim().slice(0, 180),
          sellerRegistrationNumber: String(input.sellerRegistrationNumber || company.registrationNumber).trim().slice(0, 100),
          sellerTaxNumber: String(input.sellerTaxNumber || company.taxNumber).trim().slice(0, 100),
          sellerAddress: String(input.sellerAddress || company.address).trim().slice(0, 400),
          sellerCity: String(input.sellerCity || company.city).trim().slice(0, 100),
          sellerCountry: String(input.sellerCountry || company.country).trim().slice(0, 100),
          sellerPostalCode: String(input.sellerPostalCode || company.postalCode).trim().slice(0, 24),
          sellerEmail: String(input.sellerEmail || company.email).trim().slice(0, 180),
          sellerPhone: String(input.sellerPhone || company.phone).trim().slice(0, 80),
          sellerFax: String(input.sellerFax || company.fax).trim().slice(0, 40),
          sellerWebsite: String(input.sellerWebsite || company.website).trim().slice(0, 180),
          bankName: String(input.bankName || company.bankName).trim().slice(0, 120),
          bankAccountName: String(input.bankAccountName || company.bankAccountName).trim().slice(0, 180),
          bankAccountNumber: String(input.bankAccountNumber || company.bankAccountNumber).trim().slice(0, 80),
          iban: String(input.iban || company.iban).trim().slice(0, 80),
          invoiceFooter: String(input.invoiceFooter || company.invoiceFooter).trim().slice(0, 500),
          billToName: String(input.billToName || client?.name || '').trim().slice(0, 180),
          billToAddress: String(input.billToAddress || client?.billingAddress || client?.address || '').trim().slice(0, 400),
          billToEmail: String(input.billToEmail || client?.email || '').trim().slice(0, 180),
          billToTaxNumber: String(input.billToTaxNumber || client?.taxNumber || '').trim().slice(0, 100),
          productDetail: String(input.productDetail || company.productDetail || DEFAULT_PRODUCT_DETAIL).trim().slice(0, 800),
          terms: String(input.terms || company.termsText || DEFAULT_INVOICE_TERMS).trim().slice(0, 2000),
          notes: String(input.notes || '').trim().slice(0, 2000),
          importantNotice: String(input.importantNotice || company.importantNotice || DEFAULT_IMPORTANT_NOTICE).trim().slice(0, 240),
          preparedBy: String(input.preparedBy || '').trim().slice(0, 80),
          approvedBy: String(input.approvedBy || company.signerName || '').trim().slice(0, 80),
          receivedBy: String(input.receivedBy || client?.picName || client?.name || '').trim().slice(0, 80),
          logoData: safeLogo || undefined,
          stampData: safeStamp || undefined,
          signatureData: safeSignature || undefined,
          signerName: input.signerName !== undefined ? String(input.signerName) : company.signerName,
          signerRole: input.signerRole !== undefined ? String(input.signerRole) : company.signerRole,
          signedAt: safeSignature ? String(input.signedAt || new Date().toISOString()) : undefined,
          paymentTenor: input.paymentTenor && typeof input.paymentTenor === 'object' ? input.paymentTenor : bookingTenor,
          manualExchangeRate: fxPair === 'IDR' ? 1 : (Number(input.manualExchangeRate) > 0 ? Number(input.manualExchangeRate) : fxRate),
        },
      });
      title = title || `Invoice · ${booking.reference}`;
      description = description || `Invoice for ${booking.service} booking ${booking.reference}`;
      invoiceData = JSON.stringify(baseSnapshot);
      partyId = booking.clientId;
    } else if (documentType === 'CL') {
      const input = (body.clData || body.invoiceData || {}) as Record<string, unknown>;
      const safeLogo = resolveDocAsset(input.logoData, company.logoData, 'logo');
      const safeStamp = resolveDocAsset(input.stampData, company.stampData, 'stamp');
      const safeSignature = resolveDocAsset(input.signatureData, company.signatureData, 'signature');

      const snapshot = buildClFromBooking({
        booking,
        payments: bookingPayments,
        client,
        company,
        letterDate: issueDate,
        overrides: {
          ...input,
          logoData: safeLogo || undefined,
          stampData: safeStamp || undefined,
          signatureData: safeSignature || undefined,
          signerName: input.signerName !== undefined ? String(input.signerName) : company.signerName,
          signerRole: input.signerRole !== undefined ? String(input.signerRole) : company.signerRole,
          signedAt: safeSignature ? String(input.signedAt || new Date().toISOString()) : undefined,
        },
      });
      title = title || `Confirmation Letter (CL) · ${booking.reference}`;
      description = description || `Surat Konfirmasi Layanan untuk booking ${booking.reference}`;
      invoiceData = JSON.stringify(snapshot);
      partyId = booking.clientId;
    } else if (documentType === 'RECEIPT') {
      const input = (body.receiptData || body.invoiceData || {}) as Record<string, unknown>;
      const requestedPaymentId = parsePositiveInt(body.paymentId ?? input.paymentId);
      const matchedPayment = requestedPaymentId
        ? bookingPayments.find((p) => p.id === requestedPaymentId) || null
        : null;
      const receiptPartyId = matchedPayment?.partyId || partyId || booking.clientId;
      const receiptParty = receiptPartyId === booking.clientId
        ? client
        : (receiptPartyId ? (await db.select().from(parties).where(eq(parties.id, receiptPartyId)))[0] || client : client);

      const safeLogo = resolveDocAsset(input.logoData, company.logoData, 'logo');
      const safeStamp = resolveDocAsset(input.stampData, company.stampData, 'stamp');
      const safeSignature = resolveDocAsset(input.signatureData, company.signatureData, 'signature');

      const snapshot = buildReceiptFromBookingOrPayment({
        booking,
        payment: matchedPayment,
        payments: bookingPayments,
        party: receiptParty,
        company,
        receiptDate: issueDate,
        amount: input.amount !== undefined && input.amount !== '' ? Number(input.amount) : undefined,
        currency: input.currency ? String(input.currency) : undefined,
        paymentMethod: input.paymentMethod ? String(input.paymentMethod) : undefined,
        termin: input.termin !== undefined ? (input.termin as number | string | null) : matchedPayment?.termin,
        forPayment: input.forPayment ? String(input.forPayment) : undefined,
        notes: input.notes ? String(input.notes) : undefined,
        overrides: {
          ...input,
          logoData: safeLogo || undefined,
          stampData: safeStamp || undefined,
          signatureData: safeSignature || undefined,
          signerName: input.signerName !== undefined ? String(input.signerName) : company.signerName,
          signerRole: input.signerRole !== undefined ? String(input.signerRole) : company.signerRole,
          signedAt: safeSignature ? String(input.signedAt || new Date().toISOString()) : undefined,
        },
      });
      title = title || `Kwitansi Kas (Receipt) · ${booking.reference}`;
      description = description || `Kwitansi resmi tanda terima pembayaran booking ${booking.reference}`;
      invoiceData = JSON.stringify(snapshot);
      partyId = receiptParty?.id || booking.clientId;
    } else {
      if (!title) return res.status(400).json({ error: 'Document title is required.' });
      const dataUrl = String(body.fileData || '');
      const match = dataUrl.match(
        /^data:([A-Za-z0-9.+-]+\/[A-Za-z0-9.+-]+);base64,([A-Za-z0-9+/]*={0,2})$/
      );
      if (!match) {
        return res
          .status(400)
          .json({ error: 'Select a PDF, image, Word, Excel, or text file from your device.' });
      }
      mimeType = match[1].toLowerCase();
      if (!ALLOWED_OTHER_DOC_MIME.has(mimeType)) {
        return res.status(400).json({
          error: 'Format file tidak didukung. Gunakan PDF, PNG, JPG, WEBP, CSV, TXT, Word, atau Excel.',
        });
      }
      const buffer = Buffer.from(match[2], 'base64');
      if (buffer.length === 0 || buffer.length > MAX_UPLOAD_BYTES) {
        return res.status(400).json({ error: 'Ukuran file harus antara 1 byte dan 8 MB.' });
      }
      fileSize = buffer.length;
      fileName = safeFileName(body.fileName || 'booking-document');
      fileData = dataUrl;
    }

    const year = Number(issueDate.slice(0, 4));
    const reference = booking.reference
      .toUpperCase()
      .replace(/[^A-Z0-9-]/g, '-')
      .replace(/-+/g, '-')
      .slice(0, 55);

    const result = await db.transaction(async (tx) => {
      await tx.execute(
        sql`SELECT pg_advisory_xact_lock(0, hashtext(${`tamima-doc-${bookingId}-${documentType}-${year}`}))`
      );
      const [seqRow] = await tx
        .select({ value: count() })
        .from(documents)
        .where(
          and(
            eq(documents.bookingId, bookingId),
            eq(documents.documentType, documentType),
            sql`EXTRACT(YEAR FROM ${documents.issueDate}) = ${year}`
          )
        );
      const sequence = Number(seqRow?.value || 0) + 1;
      const documentNumber = `${PREFIX[documentType]}-${year}-${reference}-${String(sequence).padStart(3, '0')}`;
      const [saved] = await tx
        .insert(documents)
        .values({
          documentNumber,
          documentType,
          bookingId,
          partyId,
          title,
          description,
          issueDate,
          fileName,
          mimeType,
          fileSize,
          fileData,
          invoiceData,
        })
        .returning();
      return saved;
    });

    res.status(201).json({ document: result });
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: 'Unable to save document. Please retry.' });
  }
});

apiRouter.get('/documents/:id/export', async (req, res) => {
  try {
    const id = parsePositiveInt(req.params.id);
    if (!id) return res.status(400).json({ error: 'Invalid invoice ID.' });
    const [doc] = await db
      .select({
        documentNumber: documents.documentNumber,
        documentType: documents.documentType,
        invoiceData: documents.invoiceData,
      })
      .from(documents)
      .where(eq(documents.id, id))
      .limit(1);

    if (!doc || doc.documentType !== 'INVOICE' || !doc.invoiceData) {
      return res.status(404).json({ error: 'Invoice not found.' });
    }
    let parsed: Record<string, unknown>;
    try {
      parsed = JSON.parse(doc.invoiceData);
    } catch {
      return res.status(422).json({ error: 'Invoice data is malformed.' });
    }
    const invoice = normalizeInvoice(parsed);
    const xml = invoiceToXls(invoice, doc.documentNumber);
    const name = `${doc.documentNumber.replace(/[^\w.-]+/g, '_')}.xls`;
    res.setHeader('Content-Type', 'application/vnd.ms-excel;charset=utf-8');
    res.setHeader('Content-Disposition', `attachment; filename="${name}"`);
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Cache-Control', 'private, no-store');
    res.send(xml);
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: 'Invoice export failed' });
  }
});

apiRouter.get('/documents/:id/file', async (req, res) => {
  try {
    const id = parsePositiveInt(req.params.id);
    if (!id) return res.status(400).json({ error: 'Invalid document ID.' });
    const [doc] = await db
      .select({
        fileName: documents.fileName,
        mimeType: documents.mimeType,
        fileData: documents.fileData,
      })
      .from(documents)
      .where(eq(documents.id, id))
      .limit(1);

    if (!doc?.fileData || !doc.mimeType) {
      return res.status(404).json({ error: 'Stored file not found.' });
    }
    if (!ALLOWED_OTHER_DOC_MIME.has(doc.mimeType.toLowerCase())) {
      return res.status(400).json({ error: 'Unsupported stored file type.' });
    }
    const match = doc.fileData.match(
      /^data:([A-Za-z0-9.+-]+\/[A-Za-z0-9.+-]+);base64,([A-Za-z0-9+/]*={0,2})$/
    );
    if (!match) return res.status(400).json({ error: 'Stored file is invalid.' });
    const name = String(doc.fileName || 'booking-document').replace(/[^a-zA-Z0-9._-]/g, '_');
    res.setHeader('Content-Type', doc.mimeType.toLowerCase());
    res.setHeader('Content-Disposition', `attachment; filename="${name}"`);
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Content-Security-Policy', 'sandbox');
    res.setHeader('Cache-Control', 'private, no-store');
    res.send(Buffer.from(match[2], 'base64'));
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: 'File download failed' });
  }
});

// Assistant
apiRouter.post('/assistant', async (req, res) => {
  try {
    const body = req.body || {};
    const raw = String(body.message || '').trim().slice(0, 500);
    const role = body.role === 'finance' ? 'finance' : 'operator';
    if (!raw) {
      return res.json({
        reply: 'Ketik perintah, mis. `/cek BK-2026-001`. Ketik `/help` untuk panduan.',
        updated: false,
      });
    }

    const [cmd, ...rest] = raw.split(/\s+/);
    const command = cmd.toLowerCase();

    const HELP = `**PAYMENT ASSISTANT — PANDUAN COMMAND**\n\`/cek [Booking ID / Nama Client]\`\nCek tagihan, riwayat termin, sisa & status.\nContoh: \`/cek BK-2026-001\`\n\`/bayar_client [Booking ID] [Nominal] [Termin ke-N]\`\nCatat pembayaran client. Otomatis hitung sisa & buat record terverifikasi.\n\`/approve [Booking ID] [Termin ke-N]\` _(role Finance)_\nSetujui pembayaran termin oleh Finance.\n\`/bayar_vendor [Booking ID] [Nominal SAR] [Kurs]\`\nBayar vendor via remittance (default kurs ${ASIA_SPECIAL_RATE.toLocaleString('id-ID')}).\n\`/list\` — daftar booking & status pembayaran.\n\`/setting_group [full N] [charge N] [hpp N]\`\nLihat/ubah Full Grup, Charge Seat (USD) & HPP Visa Only (USD).`;

    if (command === '/help' || command === '/start' || command === 'help') {
      return res.json({ reply: HELP, updated: false });
    }

    await ensureSeed();

    if (command === '/setting_group') {
      const settings = await getSettings();
      if (!rest.length) {
        return res.json({
          reply: `**SETTING VISA + ARMADA SAAT INI**\n- Full Grup: **${settings.fullGroup} pax**\n- Charge Seat: **USD ${settings.chargeSeat}**\n- HPP Visa Only: **USD ${settings.hppVisaOnly}**`,
          updated: false,
        });
      }
      const argsText = rest.join(' ');
      const fullMatch = argsText.match(/full\s+(\d+)/i);
      const chargeMatch = argsText.match(/charge\s+(\d+(?:\.\d+)?)/i);
      const hppMatch = argsText.match(/hpp\s+(\d+(?:\.\d+)?)/i);
      const patch: { fullGroup?: number; chargeSeat?: number; hppVisaOnly?: number } = {};
      if (fullMatch) {
        const fg = Math.floor(Number(fullMatch[1]));
        if (fg < 1 || fg > 500) {
          return res.json({ reply: 'Full grup harus antara 1 sampai 500 pax.', updated: false });
        }
        patch.fullGroup = fg;
      }
      if (chargeMatch) {
        const cs = Number(chargeMatch[1]);
        if (!Number.isFinite(cs) || cs < 0 || cs > 1_000_000_000) {
          return res.json({ reply: 'Charge seat harus bernilai >= 0.', updated: false });
        }
        patch.chargeSeat = cs;
      }
      if (hppMatch) {
        const hv = Number(hppMatch[1]);
        if (!Number.isFinite(hv) || hv < 0 || hv > 1_000_000_000) {
          return res.json({ reply: 'HPP Visa Only harus bernilai >= 0.', updated: false });
        }
        patch.hppVisaOnly = hv;
      }
      if (!Object.keys(patch).length) {
        return res.json({
          reply: 'Format: `/setting_group full 45 charge 4000 hpp 200`',
          updated: false,
        });
      }
      const next = await saveSettings(patch);
      return res.json({
        reply: `Pengaturan Visa + Armada diperbarui:\n- Full Grup: **${next.fullGroup} pax**\n- Charge Seat: **USD ${next.chargeSeat}**\n- HPP Visa Only: **USD ${next.hppVisaOnly}**`,
        updated: true,
      });
    }

    if (command === '/list') {
      const [allBookings, allParties, allPayments] = await Promise.all([
        db.select().from(bookings).orderBy(desc(bookings.invoiceDate), desc(bookings.id)).limit(20),
        db.select({ id: parties.id, name: parties.name }).from(parties),
        db.select({ bookingId: payments.bookingId, direction: payments.direction, amount: payments.amount }).from(payments),
      ]);
      if (!allBookings.length) {
        return res.json({ reply: 'Belum ada booking tercatat.', updated: false });
      }
      const partyNameById = new Map(allParties.map((p) => [p.id, p.name]));
      const totalsByBooking = new Map<number, { inSum: number; outSum: number }>();
      for (const p of allPayments) {
        if (!p.bookingId) continue;
        const entry = totalsByBooking.get(p.bookingId) ?? { inSum: 0, outSum: 0 };
        if (p.direction === 'in') entry.inSum += n(p.amount);
        else if (p.direction === 'out') entry.outSum += n(p.amount);
        totalsByBooking.set(p.bookingId, entry);
      }

      const lines = ['**DAFTAR BOOKING & STATUS**', ''];
      for (const b of allBookings.slice(0, 12)) {
        const clientName = (b.clientId ? partyNameById.get(b.clientId) : undefined) || '-';
        const t = totalsByBooking.get(b.id) ?? { inSum: 0, outSum: 0 };
        lines.push(`- **${b.reference}** — ${clientName} — ${b.service}`);
        lines.push(
          `  Client: \`${t.inSum >= n(b.sell) ? 'PAID' : t.inSum > 0 ? 'PARTIAL' : 'UNPAID'}\` — Vendor: \`${t.outSum >= n(b.hpp) ? 'PAID' : t.outSum > 0 ? 'PARTIAL' : 'UNPAID'}\``
        );
      }
      lines.push('', 'Ketik `/cek [Booking ID]` untuk rincian.');
      return res.json({ reply: lines.join('\n'), updated: false });
    }

    if (command === '/cek' || command === '/check') {
      const query = rest.join(' ').trim().toLowerCase();
      if (!query) {
        return res.json({
          reply: 'Format: `/cek [Booking ID / Nama Client]`\nContoh: `/cek BK-2026-001`',
          updated: false,
        });
      }
      const [allBookings, allParties] = await Promise.all([
        db.select().from(bookings),
        db.select({ id: parties.id, name: parties.name }).from(parties),
      ]);
      const partyNameById = new Map(allParties.map((p) => [p.id, p.name]));
      const b = allBookings.find(
        (row) =>
          row.reference.toLowerCase().includes(query) ||
          (row.clientId ? partyNameById.get(row.clientId) || '' : '').toLowerCase().includes(query)
      );
      if (!b) {
        return res.json({
          reply: `Booking atau client **"${query}"** tidak ditemukan. Coba \`/list\` untuk melihat daftar.`,
          updated: false,
        });
      }
      const bookingPayments = await db.select().from(payments).where(eq(payments.bookingId, b.id));
      const paidIn = bookingPayments.filter((p) => p.direction === 'in').reduce((s, p) => s + n(p.amount), 0);
      const paidOut = bookingPayments.filter((p) => p.direction === 'out').reduce((s, p) => s + n(p.amount), 0);
      const sellCur = b.clientCurrency || b.currency;
      const costCur = b.vendorCurrency || b.currency;

      const reply = [
        `**FINANCIAL SUMMARY & PAYMENT STATUS**`,
        `**Booking ID:** ${b.reference} | **Agent:** ${(b.clientId ? partyNameById.get(b.clientId) : undefined) || '-'}`,
        `---`,
        `**1. SISI CLIENT / AGENT (INBOUND)**`,
        `- Total Tagihan: ${sellCur} ${Number(b.sell).toLocaleString('id-ID')}`,
        `- Sudah Dibayar: ${sellCur} ${paidIn.toLocaleString('id-ID')}`,
        `- **Sisa Tagihan Client: ${sellCur} ${Math.max(0, n(b.sell) - paidIn).toLocaleString('id-ID')}**`,
        ``,
        `**2. SISI VENDOR (OUTBOUND)**`,
        `- Total Tagihan ${(b.vendorId ? partyNameById.get(b.vendorId) : undefined) || 'Vendor'}: ${costCur} ${Number(b.hpp).toLocaleString('id-ID')}`,
        `- Sudah Dibayar: ${costCur} ${paidOut.toLocaleString('id-ID')}`,
        `- **Sisa Tagihan Vendor: ${costCur} ${Math.max(0, n(b.hpp) - paidOut).toLocaleString('id-ID')}**`,
      ].join('\n');

      return res.json({ reply, updated: false });
    }

    if (command === '/bayar_client') {
      const [refArg, amountArg, terminArg] = rest;
      const amount = Number(amountArg);
      if (!refArg || !Number.isFinite(amount) || amount <= 0) {
        return res.json({
          reply: 'Format: `/bayar_client [Booking ID] [Nominal] [Termin ke-N opsional]`',
          updated: false,
        });
      }
      const [b] = await db
        .select()
        .from(bookings)
        .where(ilike(bookings.reference, `%${refArg.trim().replace(/[%_]/g, '\\$&')}%`))
        .limit(1);
      if (!b || !b.clientId) {
        return res.json({ reply: `Booking "${refArg}" atau client terkait tidak ditemukan.`, updated: false });
      }
      if (isBookingCancelled(b)) {
        return res.json({ reply: `Booking ${b.reference} berstatus Cancelled dan tidak dapat menerima pembayaran.`, updated: false });
      }
      const clientPartyId = b.clientId;
      const cur = b.clientCurrency || b.currency;
      const details = parseServiceDetails(b.serviceDetails);
      const rate = cur === 'IDR' ? 1 : (Number(details.manualExchangeRate) > 0 ? Number(details.manualExchangeRate) : getDefaultManualRate(cur));
      const assetAccounts = await db.select().from(accounts).where(eq(accounts.type, 'ASSET'));
      const targetAccount = assetAccounts.find((a) => a.currency === cur) || assetAccounts[0];
      if (!targetAccount) {
        return res.json({ reply: 'Akun kas/bank ASSET belum tersedia.', updated: false });
      }

      const result = await db.transaction(async (tx) => {
        await tx.execute(sql`SELECT pg_advisory_xact_lock(7302, ${b.id})`);
        const existingIn = await tx
          .select()
          .from(payments)
          .where(and(eq(payments.bookingId, b.id), eq(payments.direction, 'in')));
        const paid = computeBookingSideProgress(b, existingIn, 'in').paidOriginal;
        if (paid + amount > n(b.sell) + 0.001) {
          return { error: `Nominal melebihi sisa tagihan (${cur} ${Math.max(0, n(b.sell) - paid).toLocaleString('id-ID')}).` };
        }
        const activeExistingIn = existingIn.filter((p) => !isPaymentVoidedOrReversal(p));
        const maxTermin = activeExistingIn.reduce((m, p) => Math.max(m, p.termin || 0), 0);
        const parsedTermin = terminArg ? parsePositiveInt(terminArg) : null;
        const termin = parsedTermin || maxTermin + 1;
        if (activeExistingIn.some((p) => p.termin === termin)) {
          return { error: `Termin ${termin} sudah tercatat untuk sisi client.` };
        }
        const number = `PIN-${new Date().getFullYear().toString().slice(2)}-${randomUUID().slice(0, 6).toUpperCase()}`;
        const [saved] = await tx
          .insert(payments)
          .values({
            number,
            direction: 'in',
            transactionDate: today(),
            partyId: clientPartyId,
            bookingId: b.id,
            description: `Pembayaran client Termin ${termin} · ${b.reference}`,
            currency: cur,
            amount: amount.toFixed(2),
            actualRate: rate.toFixed(4),
            baseAmount: (Math.round(amount * rate * 100) / 100).toFixed(2),
            originCurrency: cur,
            originRate: rate.toFixed(4),
            originAmount: amount.toFixed(2),
            method: 'Bank Transfer',
            accountId: targetAccount.id,
            termin,
            approvalStatus: role === 'finance' ? 'APPROVED' : 'PENDING_APPROVAL',
          })
          .returning();
        await syncBookingAverageExchangeRates(tx, b.id);
        return { saved, sisa: Math.max(0, n(b.sell) - (paid + amount)), termin };
      });

      if ('error' in result) {
        return res.json({ reply: result.error, updated: false });
      }
      return res.json({
        reply: `Pembayaran **${result.saved.number}** (Termin ${result.termin}) dicatat sebesar **${cur} ${amount.toLocaleString('id-ID')}** (${result.saved.approvalStatus}). Sisa tagihan: **${cur} ${result.sisa.toLocaleString('id-ID')}**.`,
        updated: true,
      });
    }

    if (command === '/approve') {
      if (role !== 'finance') {
        return res.json({
          reply: 'Aksi `/approve` hanya tersedia untuk role **Finance**. Ubah role ke Finance di kanan atas.',
          updated: false,
        });
      }
      const [refArg, terminArg] = rest;
      const termin = parsePositiveInt(terminArg);
      if (!refArg || !termin) {
        return res.json({ reply: 'Format: `/approve [Booking ID] [Termin ke-N]`', updated: false });
      }
      const [b] = await db
        .select()
        .from(bookings)
        .where(ilike(bookings.reference, `%${refArg.trim().replace(/[%_]/g, '\\$&')}%`))
        .limit(1);
      if (!b) return res.json({ reply: `Booking "${refArg}" tidak ditemukan.`, updated: false });

      const [target] = await db
        .select()
        .from(payments)
        .where(and(eq(payments.bookingId, b.id), eq(payments.termin, termin), eq(payments.direction, 'in')))
        .limit(1);
      if (!target) {
        return res.json({ reply: `Pembayaran client Termin ${termin} pada ${b.reference} tidak ditemukan.`, updated: false });
      }
      if (target.approvalStatus === 'APPROVED') {
        return res.json({
          reply: `Pembayaran **${target.number}** (${b.reference} Termin ${termin}) sudah berstatus **APPROVED**.`,
          updated: false,
        });
      }
      await db.update(payments).set({ approvalStatus: 'APPROVED' }).where(eq(payments.id, target.id));
      return res.json({
        reply: `Pembayaran **${target.number}** (${b.reference} Termin ${termin}) telah **APPROVED** oleh Finance.`,
        updated: true,
      });
    }

    if (command === '/bayar_vendor') {
      const [refArg, amountArg, rateArg] = rest;
      const amount = Number(amountArg);
      if (!refArg || !Number.isFinite(amount) || amount <= 0) {
        return res.json({
          reply: 'Format: `/bayar_vendor [Booking ID] [Nominal] [Kurs opsional]`',
          updated: false,
        });
      }
      const [b] = await db
        .select()
        .from(bookings)
        .where(ilike(bookings.reference, `%${refArg.trim().replace(/[%_]/g, '\\$&')}%`))
        .limit(1);
      if (!b || !b.vendorId) return res.json({ reply: `Booking "${refArg}" atau vendor terkait tidak ditemukan.`, updated: false });
      if (isBookingCancelled(b)) {
        return res.json({ reply: `Booking ${b.reference} berstatus Cancelled dan tidak dapat menerima payout vendor.`, updated: false });
      }
      const vendorPartyId = b.vendorId;

      const cur = b.vendorCurrency || b.currency;
      const customRate = rateArg ? Number(rateArg) : NaN;
      const rate = cur === 'IDR' ? 1 : (Number.isFinite(customRate) && customRate > 0 ? customRate : ASIA_SPECIAL_RATE);
      const [assetAccounts, activeRemits] = await Promise.all([
        db.select().from(accounts).where(eq(accounts.type, 'ASSET')),
        db.select().from(remittances).where(eq(remittances.status, 'Active')).limit(1),
      ]);
      const targetAccount = assetAccounts.find((a) => a.currency === cur) || assetAccounts[0];
      if (!targetAccount) {
        return res.json({ reply: 'Akun kas/bank ASSET belum tersedia.', updated: false });
      }
      const remit = activeRemits[0] || null;

      const result = await db.transaction(async (tx) => {
        await tx.execute(sql`SELECT pg_advisory_xact_lock(7302, ${b.id})`);
        const allPay = await tx.select().from(payments).where(eq(payments.bookingId, b.id));
        const guard = evaluateVendorPayoutGuard({
          bookingPayments: allPay,
          sellCurrency: b.clientCurrency || b.currency,
          costCurrency: cur,
          payoutAmount: amount,
          payoutRate: rate,
        });
        if (!guard.allowed && guard.reason) {
          return { error: guard.reason };
        }
        const existingOut = allPay.filter((p) => p.direction === 'out');
        const outTotal = computeBookingSideProgress(b, existingOut, 'out').paidOriginal;
        if (outTotal + amount > n(b.hpp) + 0.001) {
          return { error: `Nominal melebihi sisa HPP vendor (${cur} ${Math.max(0, n(b.hpp) - outTotal).toLocaleString('id-ID')}).` };
        }
        const activeExistingOut = existingOut.filter((p) => !isPaymentVoidedOrReversal(p));
        const maxTermin = activeExistingOut.reduce((m, p) => Math.max(m, p.termin || 0), 0);
        const number = `POUT-${new Date().getFullYear().toString().slice(2)}-${randomUUID().slice(0, 6).toUpperCase()}`;
        const [saved] = await tx
          .insert(payments)
          .values({
            number,
            direction: 'out',
            transactionDate: today(),
            partyId: vendorPartyId,
            bookingId: b.id,
            description: `Pembayaran vendor via ${remit ? remit.name : 'Bank Transfer'} · ${b.reference}`,
            currency: cur,
            amount: amount.toFixed(2),
            actualRate: rate.toFixed(4),
            baseAmount: (Math.round(amount * rate * 100) / 100).toFixed(2),
            originCurrency: cur,
            originRate: rate.toFixed(4),
            originAmount: amount.toFixed(2),
            method: remit ? 'Remittance' : 'Bank Transfer',
            accountId: targetAccount.id,
            termin: maxTermin + 1,
            approvalStatus: 'APPROVED',
          })
          .returning();
        if (remit) {
          await tx.insert(remittanceTransfers).values({
            paymentId: saved.id,
            remittanceId: remit.id,
            status: 'PENDING',
            sentDate: today(),
            notes: `Auto-created via Assistant (${number})`,
          });
        }
        await syncBookingAverageExchangeRates(tx, b.id);
        return { saved, sisaHpp: Math.max(0, n(b.hpp) - (outTotal + amount)) };
      });

      if ('error' in result) {
        return res.json({ reply: result.error, updated: false });
      }
      return res.json({
        reply: `Pembayaran vendor **${result.saved.number}** dicatat sebesar **${cur} ${amount.toLocaleString('id-ID')}** (kurs ${rate.toLocaleString('id-ID')}). Sisa HPP vendor: **${cur} ${result.sisaHpp.toLocaleString('id-ID')}**.`,
        updated: true,
      });
    }

    return res.json({
      reply: `Perintah **"${cmd}"** tidak dikenali. Ketik \`/help\` untuk melihat daftar command.`,
      updated: false,
    });
  } catch (error) {
    console.error(error);
    res.status(500).json({ reply: 'Terjadi kesalahan sistem. Coba lagi.', updated: false });
  }
});

// HHR Routes
apiRouter.get('/hhr/manage', async (_req, res) => {
  try {
    res.json(await getHhrManageData());
  } catch (error) {
    if (error instanceof HhrManageInputError) return res.status(400).json({ error: error.message });
    console.error(error);
    res.status(500).json({ error: 'Tidak dapat memuat data manajemen HHR.' });
  }
});

apiRouter.post('/hhr/import', async (req, res) => {
  try {
    const body = req.body || {};
    const auditActor = String(body.actor || 'System (import)').trim().slice(0, 120) || 'System (import)';
    const rawFiles = Array.isArray(body.files) ? body.files : [];
    if (!rawFiles.length || rawFiles.length > 10) {
      return res.status(400).json({ error: 'Pilih 1 hingga 10 file tiket (PDF/JPG/JPEG/PNG/WEBP).' });
    }
    const files = [];
    for (const file of rawFiles) {
      const dataUrl = String(file?.fileData ?? '');
      const match = dataUrl.match(/^data:([A-Za-z0-9.+-]+\/[A-Za-z0-9.+-]+);base64,([A-Za-z0-9+/]*={0,2})$/);
      if (!match) return res.status(400).json({ error: `File ${safeFileName(file?.fileName)} tidak valid.` });
      const mimeType = match[1].toLowerCase();
      if (!ALLOWED_HHR_IMPORT_MIME.has(mimeType)) {
        return res.status(400).json({ error: `Format file ${safeFileName(file?.fileName)} harus PDF, PNG, JPG, atau WEBP.` });
      }
      const buffer = Buffer.from(match[2], 'base64');
      if (buffer.length === 0 || buffer.length > MAX_UPLOAD_BYTES) {
        return res.status(400).json({ error: `Ukuran file ${safeFileName(file?.fileName)} harus antara 1 byte dan 8 MB.` });
      }
      files.push({
        fileName: safeFileName(file?.fileName),
        originalFileName: String(file?.fileName ?? '').slice(0, 1024),
        mimeType,
        fileData: dataUrl,
      });
    }

    let bookingCode: string;
    let created = false;
    if (body.bookingCode) {
      bookingCode = normalizeBookingCode(body.bookingCode);
      if (!bookingCode) {
        return res.status(400).json({ error: 'Booking code tidak valid.' });
      }
    } else {
      bookingCode = `HHR-IMP-${day().replace(/-/g, '')}-${randomUUID().slice(0, 4).toUpperCase()}`;
      await createHhrBooking({
        bookingCode,
        originalBookingCode: null,
        source: 'IMPORT',
        currency: 'SAR',
        status: 'DRAFT',
        notes: 'Dibuat otomatis dari import tiket HHR',
      });
      created = true;
    }

    const tree = await getHhrBookingTreeByCode(bookingCode);
    const saved = [];
    for (const file of files) {
      const doc = await addHhrSourceDocument(tree.booking.id, {
        documentType: file.mimeType === 'application/pdf' ? 'PDF' : 'IMAGE',
        fileName: file.fileName,
        originalFileName: file.originalFileName,
        uploadedBy: auditActor,
        mimeType: file.mimeType,
        fileData: file.fileData,
        source: 'IMPORT',
        processingStatus: 'UPLOADED',
        notes: 'Import tiket HHR',
      });
      saved.push({
        id: doc.id,
        fileName: doc.fileName,
        mimeType: doc.mimeType,
        fileSize: doc.fileSize,
        documentType: doc.documentType,
        checksum: doc.checksum,
        createdAt: doc.createdAt,
      });
      await recordHhrAudit({
        event: 'UPLOAD',
        actor: auditActor,
        bookingCode,
        sourceDocumentId: doc.id,
        entityId: doc.id,
        entityType: 'source_document',
        result: 'STORED',
        detail: `${doc.fileName} tersimpan sebagai dokumen sumber.`,
      });
    }

    const finalTree = await getHhrBookingTreeByCode(bookingCode);
    res.status(201).json({
      bookingCode,
      created,
      imported: saved.length,
      documents: saved,
      group: {
        passengers: finalTree.passengers.length,
        tickets: finalTree.tickets.length,
        documents: finalTree.documents.length,
      },
    });
  } catch (error: any) {
    if (error?.message === 'Booking code is required.') {
      return res.status(400).json({ error: 'Booking code tidak valid.' });
    }
    console.error(error);
    res.status(500).json({ error: 'Import tiket HHR gagal diproses.' });
  }
});

// QR Extraction
apiRouter.post('/hhr/qr/extract', async (req, res) => {
  try {
    const sourceDocumentId = parsePositiveInt(req.body?.sourceDocumentId);
    if (!sourceDocumentId) return res.status(400).json({ error: 'ID dokumen sumber tidak valid.' });
    const extraction = await extractQrForSourceDocument(sourceDocumentId);
    await updateHhrSourceDocumentProcessing(extraction.sourceDocumentId, {
      pageCount: extraction.pagesTotal,
      processingStatus: extraction.truncated ? 'QR_PARTIAL' : 'QR_PROCESSED',
    });
    res.status(extraction.alreadyExtracted ? 200 : 201).json({ extraction });
  } catch (error: any) {
    if (error instanceof HhrQrNotFoundError) return res.status(404).json({ error: error.message });
    if (error instanceof HhrQrInputError) return res.status(400).json({ error: error.message });
    if (error instanceof QrProcessingError) return res.status(422).json({ error: error.message });
    console.error(error);
    res.status(500).json({ error: 'Ekstraksi QR gagal.' });
  }
});

apiRouter.get('/hhr/qr/extract', async (req, res) => {
  try {
    const id = parsePositiveInt(req.query.sourceDocumentId);
    if (!id) return res.status(400).json({ error: 'ID dokumen sumber tidak valid.' });
    res.json({ extraction: await getHhrQrExtraction(id) });
  } catch (error) {
    if (error instanceof HhrQrNotFoundError) return res.status(404).json({ error: error.message });
    if (error instanceof HhrQrInputError) return res.status(400).json({ error: error.message });
    console.error(error);
    res.status(500).json({ error: 'Failed to get QR extraction' });
  }
});

apiRouter.get('/hhr/qr/:id/image', async (req, res) => {
  try {
    const id = parsePositiveInt(req.params.id);
    if (!id) return res.status(400).json({ error: 'Invalid QR asset ID.' });
    const image = await readHhrQrOriginalImage(id);
    if (!image) return res.status(404).json({ error: 'QR image not found.' });
    res.setHeader('Content-Type', image.mimeType);
    res.setHeader('Content-Length', String(image.bytes.length));
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Content-Security-Policy', 'sandbox');
    res.setHeader('Content-Disposition', `inline; filename="${image.fileName.replace(/[^a-zA-Z0-9._-]/g, '_')}"`);
    res.setHeader('Cache-Control', 'private, max-age=31536000, immutable');
    res.send(image.bytes);
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: 'Unable to read the QR image.' });
  }
});

// OCR Extraction
apiRouter.post('/hhr/ocr/extract', async (req, res) => {
  try {
    const sourceDocumentId = parsePositiveInt(req.body?.sourceDocumentId);
    if (!sourceDocumentId) return res.status(400).json({ error: 'ID dokumen sumber tidak valid.' });
    const extraction = await extractOcrForSourceDocument(sourceDocumentId);
    await updateHhrSourceDocumentProcessing(extraction.sourceDocumentId, {
      pageCount: extraction.pagesTotal,
      processingStatus: extraction.complete ? 'OCR_PROCESSED' : 'OCR_PARTIAL',
    });
    res.status(extraction.newlyProcessed > 0 ? 201 : 200).json({ extraction });
  } catch (error: any) {
    if (error instanceof HhrOcrNotFoundError) return res.status(404).json({ error: error.message });
    if (error instanceof HhrOcrInputError) return res.status(400).json({ error: error.message });
    if (error instanceof OcrProcessingError) return res.status(422).json({ error: error.message });
    console.error(error);
    res.status(500).json({ error: 'Ekstraksi OCR gagal.' });
  }
});

apiRouter.get('/hhr/ocr/extract', async (req, res) => {
  try {
    const id = parsePositiveInt(req.query.sourceDocumentId);
    if (!id) return res.status(400).json({ error: 'ID dokumen sumber tidak valid.' });
    res.json({ extraction: await getHhrOcrExtraction(id, { includeRaw: req.query.raw === '1' }) });
  } catch (error) {
    if (error instanceof HhrOcrNotFoundError) return res.status(404).json({ error: error.message });
    if (error instanceof HhrOcrInputError) return res.status(400).json({ error: error.message });
    console.error(error);
    res.status(500).json({ error: 'Failed to get OCR extraction' });
  }
});

// Manual input for empty or undetected OCR fields
apiRouter.post('/hhr/ocr/page/:id/manual', async (req, res) => {
  try {
    const id = parsePositiveInt(req.params.id);
    if (!id) return res.status(400).json({ error: 'ID halaman OCR tidak valid.' });
    const body = req.body || {};
    const result = await updateHhrOcrPageManualFields(id, body.fields || {}, body.actor);
    res.json({ ok: true, ...result });
  } catch (error: any) {
    if (error instanceof HhrOcrNotFoundError) return res.status(404).json({ error: error.message });
    if (error instanceof HhrOcrInputError) return res.status(400).json({ error: error.message });
    console.error(error);
    res.status(500).json({ error: 'Gagal menyimpan input manual OCR.' });
  }
});

// Reconciliation
apiRouter.post('/hhr/reconcile', async (req, res) => {
  try {
    const body = req.body || {};
    let sourceDocumentId: number | undefined;
    if (body.sourceDocumentId !== undefined && body.sourceDocumentId !== null && body.sourceDocumentId !== '') {
      const parsed = parsePositiveInt(body.sourceDocumentId);
      if (!parsed) return res.status(400).json({ error: 'ID dokumen sumber tidak valid.' });
      sourceDocumentId = parsed;
    }
    const scope = {
      ...(sourceDocumentId ? { sourceDocumentId } : {}),
      ...(body.groupCode ? { groupCode: String(body.groupCode) } : {}),
    };
    res.json({ result: await reconcileScope(scope) });
  } catch (error: any) {
    if (error instanceof HhrReconcileNotFoundError) return res.status(404).json({ error: error.message });
    if (error instanceof HhrReconcileInputError) return res.status(400).json({ error: error.message });
    console.error(error);
    res.status(500).json({ error: 'Rekonsiliasi gagal.' });
  }
});

apiRouter.get('/hhr/reconcile', async (req, res) => {
  try {
    const bookingCode = req.query.bookingCode as string;
    if (bookingCode) {
      return res.json({ booking: await getReconciledBooking(bookingCode) });
    }
    let sourceDocumentId: number | undefined;
    if (req.query.sourceDocumentId !== undefined && req.query.sourceDocumentId !== '') {
      const parsed = parsePositiveInt(req.query.sourceDocumentId);
      if (!parsed) return res.status(400).json({ error: 'ID dokumen sumber tidak valid.' });
      sourceDocumentId = parsed;
    }
    const scope = {
      ...(sourceDocumentId ? { sourceDocumentId } : {}),
      ...(req.query.groupCode ? { groupCode: String(req.query.groupCode) } : {}),
    };
    res.json({ result: await getReconciliationForScope(scope) });
  } catch (error: any) {
    if (error instanceof HhrReconcileNotFoundError) return res.status(404).json({ error: error.message });
    if (error instanceof HhrReconcileInputError) return res.status(400).json({ error: error.message });
    console.error(error);
    res.status(500).json({ error: 'Failed to get reconciliation' });
  }
});

// Scan
apiRouter.post('/hhr/scan', async (req, res) => {
  try {
    const body = req.body;
    const outcome = await performScan({
      payload: body?.payload ? String(body.payload) : undefined,
      fileData: body?.fileData ? String(body.fileData) : undefined,
      fileName: body?.fileName ? String(body.fileName) : undefined,
      scanner: String(body?.scanner ?? ''),
      gate: String(body?.gate ?? ''),
      scanDate: body?.scanDate ? String(body.scanDate) : undefined,
      expectedRoute: body?.expectedRoute ? String(body.expectedRoute) : undefined,
    });
    res.json({ scan: outcome });
  } catch (error: any) {
    if (error instanceof ScanInputError) return res.status(400).json({ error: error.message });
    console.error(error);
    res.status(500).json({ error: 'Pemindaian gagal.' });
  }
});

apiRouter.get('/hhr/scan', async (req, res) => {
  try {
    const limit = Number(req.query.limit || 50);
    const [history, total] = await Promise.all([listScanHistory(limit), countScans()]);
    res.json({ history, total });
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: 'Failed to get scan history' });
  }
});

// Tickets
apiRouter.get('/hhr/tickets', async (_req, res) => {
  try {
    res.json(await listHhrTicketViews());
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: 'Tidak dapat memuat daftar tiket HHR.' });
  }
});

apiRouter.get('/hhr/tickets/group/:bookingCode', async (req, res) => {
  try {
    const bookingCode = String(req.params.bookingCode || '').trim();
    if (!bookingCode) return res.status(400).json({ error: 'Booking code diperlukan.' });
    const tickets = await getHhrTicketViewsByBookingCode(bookingCode);
    res.json({ bookingCode, count: tickets.length, tickets });
  } catch (error: any) {
    console.error(error);
    res.status(500).json({ error: 'Tidak dapat memuat tiket grup.' });
  }
});

apiRouter.get('/hhr/tickets/:id', async (req, res) => {
  try {
    const id = parsePositiveInt(req.params.id);
    if (!id) return res.status(400).json({ error: 'ID tiket tidak valid.' });
    res.json({ ticket: await getHhrTicketView(id) });
  } catch (error: any) {
    if (error instanceof HhrTicketNotFoundError) return res.status(404).json({ error: error.message });
    if (error instanceof HhrTicketInputError) return res.status(400).json({ error: error.message });
    console.error(error);
    res.status(500).json({ error: 'Tidak dapat memuat tiket.' });
  }
});

// Update voucher price (price, vat, total, currency)
apiRouter.post('/hhr/tickets/:id/price', async (req, res) => {
  try {
    const id = parsePositiveInt(req.params.id);
    if (!id) return res.status(400).json({ error: 'ID tiket tidak valid.' });
    const body = req.body || {};
    const updated = await updateHhrTicketPrice(id, body, body.actor);
    res.json({ ok: true, ticket: updated });
  } catch (error: any) {
    if (error instanceof HhrTicketNotFoundError) return res.status(404).json({ error: error.message });
    if (error instanceof HhrTicketInputError) return res.status(400).json({ error: error.message });
    console.error(error);
    res.status(500).json({ error: 'Gagal mengubah harga voucher.' });
  }
});

// Update general ticket fields (train, coach, seat, times, date, passenger, price)
apiRouter.post('/hhr/tickets/:id/edit', async (req, res) => {
  try {
    const id = parsePositiveInt(req.params.id);
    if (!id) return res.status(400).json({ error: 'ID tiket tidak valid.' });
    const body = req.body || {};
    const updated = await updateHhrTicketFields(id, body.fields || body, body.actor);
    res.json({ ok: true, ticket: updated });
  } catch (error: any) {
    if (error instanceof HhrTicketNotFoundError) return res.status(404).json({ error: error.message });
    if (error instanceof HhrTicketInputError) return res.status(400).json({ error: error.message });
    console.error(error);
    res.status(500).json({ error: 'Gagal memperbarui detail tiket.' });
  }
});

// Update multiple tickets simultaneously (Batch / Group Edit)
// PENTING: Ekstraksi QR asli tidak diubah atau dirusak sama sekali
apiRouter.post('/hhr/tickets/batch-edit', async (req, res) => {
  try {
    const body = req.body || {};
    const bookingCode = String(body.bookingCode || '').trim();
    let ticketIds: number[] = Array.isArray(body.ticketIds)
      ? Array.from(new Set(body.ticketIds.map(Number).filter((n: number) => Number.isInteger(n) && n > 0)))
      : [];
    const fields = body.fields || {};
    const actor = String(body.actor || 'Operator').trim();

    if (ticketIds.length === 0 && bookingCode) {
      const groupTickets = await getHhrTicketViewsByBookingCode(bookingCode);
      ticketIds = groupTickets.map((t) => t.id);
    }

    if (ticketIds.length === 0) {
      return res.status(400).json({ error: 'Pilih minimal 1 tiket atau tentukan booking code untuk diedit.' });
    }
    if (ticketIds.length > 50) {
      return res.status(400).json({ error: 'Maksimal 50 tiket per operasi batch edit.' });
    }

    const updatedTickets = await db.transaction(async (tx) => {
      const results: HhrTicketView[] = [];
      for (const id of ticketIds) {
        const updated = await updateHhrTicketFields(id, fields, actor, tx);
        results.push(updated);
      }
      return results;
    });

    await recordHhrAudit({
      event: 'MANUAL_REVIEW',
      actor: actor || 'Operator',
      bookingCode: bookingCode || (updatedTickets[0]?.bookingCode ?? null),
      result: 'CONFIRMED',
      detail: `Batch edit berhasil untuk ${updatedTickets.length} tiket rombongan. Field: ${Object.keys(fields).join(', ')}. Ekstraksi QR asli 100% utuh & tidak diubah.`,
    }).catch(() => undefined);

    res.json({
      ok: true,
      count: updatedTickets.length,
      ticketIds,
      tickets: updatedTickets,
      message: `${updatedTickets.length} tiket grup berhasil diperbarui serentak. QR ekstraksi asli tetap 100% utuh & terlindungi.`,
    });
  } catch (error: any) {
    if (error instanceof HhrTicketNotFoundError) return res.status(404).json({ error: error.message });
    if (error instanceof HhrTicketInputError) return res.status(400).json({ error: error.message });
    console.error(error);
    res.status(500).json({ error: 'Gagal memperbarui tiket grup secara massal.' });
  }
});

// Export all tickets in a group as a single merged multi-page PDF document
apiRouter.get('/hhr/tickets/group/:bookingCode/pdf', async (req, res) => {
  try {
    const bookingCode = String(req.params.bookingCode || '').trim();
    if (!bookingCode) return res.status(400).json({ error: 'Booking code diperlukan.' });

    const views = await getHhrTicketViewsByBookingCode(bookingCode);
    if (!views.length) return res.status(404).json({ error: 'Tidak ada tiket untuk booking code ini.' });
    if (views.length > 50) {
      return res.status(400).json({ error: 'Maksimal 50 tiket per ekspor PDF rombongan.' });
    }

    const mergedPdf = await PDFDocument.create();
    mergedPdf.setTitle(`Tamima HHR Group Tickets ${bookingCode}`);
    mergedPdf.setAuthor('TAMIMA Business Operations');
    mergedPdf.setSubject(`Merged HHR group tickets for booking ${bookingCode} (${views.length} tickets)`);
    mergedPdf.setCreator('TAMIMA Business Operations');
    mergedPdf.setProducer('TAMIMA HHR Ticket Export');

    const hideFare = req.query.hideFare === '1' || req.query.hideFare === 'true';

    for (const view of views) {
      const images: PdfQrImage[] = [];
      for (const asset of view.qr.assets.slice(0, 4)) {
        const original = await readHhrQrOriginalImage(asset.id);
        if (original) {
          images.push({ asset, bytes: original.bytes });
        }
      }
      const { bytes } = await buildHhrTicketPdf(view, images, { hideFare });
      const ticketDoc = await PDFDocument.load(bytes);
      const copiedPages = await mergedPdf.copyPages(ticketDoc, ticketDoc.getPageIndices());
      copiedPages.forEach((page) => mergedPdf.addPage(page));
    }

    const mergedBytes = await mergedPdf.save();
    const name = `TAMIMA-HHR-GROUP-${bookingCode.replace(/[^A-Za-z0-9._-]+/g, '_')}.pdf`;
    const inline = req.query.inline === '1';

    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('Content-Length', String(mergedBytes.length));
    res.setHeader('Content-Disposition', `${inline ? 'inline' : 'attachment'}; filename="${name}"`);
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Cache-Control', 'private, no-store');
    res.send(Buffer.from(mergedBytes));
  } catch (error: any) {
    console.error(error);
    res.status(500).json({ error: 'Gagal membuat PDF rombongan.' });
  }
});

// Archive or restore multiple HHR tickets
apiRouter.post('/hhr/tickets/batch-archive', async (req, res) => {
  try {
    const body = req.body || {};
    const ticketIds: number[] = Array.isArray(body.ticketIds)
      ? Array.from(new Set(body.ticketIds.map(Number).filter((n: number) => Number.isInteger(n) && n > 0)))
      : [];
    if (typeof body.archived !== 'boolean') {
      return res.status(400).json({ error: 'Parameter archived harus boolean.' });
    }
    const actor = String(body.actor || 'Operator').trim();
    const result = await archiveHhrReconciliations(ticketIds, body.archived, actor);
    res.json({ ok: true, ...result });
  } catch (error: any) {
    if (error instanceof HhrTicketNotFoundError) return res.status(404).json({ error: error.message });
    if (error instanceof HhrTicketInputError) return res.status(400).json({ error: error.message });
    console.error('Batch archive HHR tickets error:', error);
    res.status(500).json({ error: 'Gagal memproses arsip tiket HHR.' });
  }
});

// Delete multiple HHR ticket views (preserves audit trail, keeps immutable QR intact)
apiRouter.post('/hhr/tickets/batch-delete', async (req, res) => {
  try {
    const body = req.body || {};
    const ticketIds: number[] = Array.isArray(body.ticketIds)
      ? Array.from(new Set(body.ticketIds.map(Number).filter((n: number) => Number.isInteger(n) && n > 0)))
      : [];
    const actor = String(body.actor || 'Operator').trim();
    const result = await deleteHhrReconciliations(ticketIds, actor);
    res.json({ ok: true, ...result });
  } catch (error: any) {
    if (error instanceof HhrTicketNotFoundError) return res.status(404).json({ error: error.message });
    if (error instanceof HhrTicketInputError) return res.status(400).json({ error: error.message });
    console.error('Batch delete HHR tickets error:', error);
    res.status(500).json({ error: 'Gagal menghapus tiket HHR.' });
  }
});

// Export selected batch tickets as a single merged multi-page PDF document
apiRouter.post('/hhr/tickets/batch-pdf', async (req, res) => {
  try {
    const body = req.body || {};
    const ticketIds: number[] = Array.isArray(body.ticketIds)
      ? Array.from(new Set(body.ticketIds.map(Number).filter((n: number) => Number.isInteger(n) && n > 0)))
      : [];
    if (!ticketIds.length) return res.status(400).json({ error: 'Pilih minimal 1 tiket untuk diekspor ke PDF.' });
    if (ticketIds.length > 50) return res.status(400).json({ error: 'Maksimal 50 tiket per ekspor PDF gabungan.' });

    const hideFare = body.hideFare === true || body.showFare === false;
    const mergedPdf = await PDFDocument.create();
    mergedPdf.setTitle(`Tamima HHR Batch Tickets (${ticketIds.length} tickets)`);
    mergedPdf.setAuthor('TAMIMA Business Operations');
    mergedPdf.setSubject(`Merged HHR batch tickets (${ticketIds.length} selected tickets)`);
    mergedPdf.setCreator('TAMIMA Business Operations');
    mergedPdf.setProducer('TAMIMA HHR Ticket Export');

    for (const id of ticketIds) {
      const view = await getHhrTicketView(id);
      const images: PdfQrImage[] = [];
      for (const asset of view.qr.assets.slice(0, 4)) {
        const original = await readHhrQrOriginalImage(asset.id);
        if (original) {
          images.push({ asset, bytes: original.bytes });
        }
      }
      const { bytes } = await buildHhrTicketPdf(view, images, { hideFare });
      const ticketDoc = await PDFDocument.load(bytes);
      const copiedPages = await mergedPdf.copyPages(ticketDoc, ticketDoc.getPageIndices());
      copiedPages.forEach((page) => mergedPdf.addPage(page));
    }

    const mergedBytes = await mergedPdf.save();
    const name = `TAMIMA-HHR-BATCH-${ticketIds.length}TIKETS.pdf`;

    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('Content-Length', String(mergedBytes.length));
    res.setHeader('Content-Disposition', `attachment; filename="${name}"`);
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Cache-Control', 'private, no-store');
    res.send(Buffer.from(mergedBytes));
  } catch (error: any) {
    if (error instanceof HhrTicketNotFoundError) return res.status(404).json({ error: error.message });
    if (error instanceof HhrTicketInputError) return res.status(400).json({ error: error.message });
    console.error(error);
    res.status(500).json({ error: 'Gagal membuat PDF gabungan tiket.' });
  }
});

apiRouter.get('/hhr/tickets/:id/pdf', async (req, res) => {
  try {
    const id = parsePositiveInt(req.params.id);
    if (!id) return res.status(400).json({ error: 'ID tiket tidak valid.' });
    const view = await getHhrTicketView(id);
    const images: PdfQrImage[] = [];
    for (const asset of view.qr.assets.slice(0, 4)) {
      const original = await readHhrQrOriginalImage(asset.id);
      if (original) {
        images.push({ asset, bytes: original.bytes });
      }
    }
    const hideFare = req.query.hideFare === '1' || req.query.hideFare === 'true';
    const { bytes, lossy, truncated } = await buildHhrTicketPdf(view, images, { hideFare });
    const name = `TAMIMA-HHR-${(view.ticketNumber ?? String(view.id)).replace(/[^A-Za-z0-9._-]+/g, '_')}.pdf`;
    const inline = req.query.inline === '1';
    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('Content-Length', String(bytes.length));
    res.setHeader('Content-Disposition', `${inline ? 'inline' : 'attachment'}; filename="${name}"`);
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('X-Pdf-Lossy-Text', lossy ? '1' : '0');
    res.setHeader('X-Pdf-Truncated-Text', truncated ? '1' : '0');
    res.setHeader('Cache-Control', 'private, no-store');
    res.send(Buffer.from(bytes));
  } catch (error: any) {
    if (error instanceof HhrTicketNotFoundError) return res.status(404).json({ error: error.message });
    if (error instanceof HhrTicketInputError) return res.status(400).json({ error: error.message });
    console.error(error);
    res.status(500).json({ error: 'Gagal membuat PDF tiket.' });
  }
});

// Audit
apiRouter.get('/hhr/audit', async (req, res) => {
  try {
    const p = req.query;
    const result = await listHhrAudit({
      from: p.from as string,
      to: p.to as string,
      bookingCode: p.booking as string,
      passengerName: p.passenger as string,
      ticketNumber: p.ticket as string,
      result: p.result as string,
      gate: p.gate as string,
      actor: p.operator as string,
      event: p.event as string,
      limit: Number(p.limit || 200),
    });
    res.json(result);
  } catch (error: any) {
    if (error instanceof HhrAuditInputError) return res.status(400).json({ error: error.message });
    console.error(error);
    res.status(500).json({ error: 'Riwayat audit HHR tidak dapat diproses.' });
  }
});

apiRouter.post('/hhr/audit', async (req, res) => {
  try {
    const body = req.body;
    const event = String(body?.event ?? '');
    if (event !== 'MANUAL_REVIEW' && event !== 'PRINT') {
      return res
        .status(400)
        .json({ error: 'Hanya peristiwa MANUAL_REVIEW dan PRINT yang dapat dicatat dari layar.' });
    }
    const entry = await recordHhrAudit({
      event,
      actor: String(body?.actor ?? ''),
      gate: body?.gate ?? null,
      result: body?.result ?? null,
      detail: body?.detail ?? null,
      entityType: body?.entityType ?? null,
      entityId: body?.entityId ?? null,
      bookingId: body?.bookingId ?? null,
      passengerId: body?.passengerId ?? null,
      ticketId: body?.ticketId ?? null,
      sourceDocumentId: body?.sourceDocumentId ?? null,
      bookingCode: body?.bookingCode ?? null,
      ticketNumber: body?.ticketNumber ?? null,
      passengerName: body?.passengerName ?? null,
    });
    res.status(201).json({ audit: entry });
  } catch (error: any) {
    if (error instanceof HhrAuditInputError) return res.status(400).json({ error: error.message });
    console.error(error);
    res.status(500).json({ error: 'Riwayat audit HHR tidak dapat diproses.' });
  }
});

// -------------------------------------------------------------------------
// Ruang Penyimpanan: Master Document Scanner (XLSX, CSV, Scanned PDF/Image)
// -------------------------------------------------------------------------
function normalizeExcelCellValue(val: unknown): string | number | Date {
  if (val == null) return '';
  if (val instanceof Date || typeof val === 'string' || typeof val === 'number') return val;
  if (typeof val === 'boolean') return val ? 'TRUE' : 'FALSE';
  if (typeof val === 'object') {
    const obj = val as Record<string, unknown>;
    if ('result' in obj && obj.result !== undefined) {
      return normalizeExcelCellValue(obj.result);
    }
    if (Array.isArray(obj.richText)) {
      return obj.richText.map((rt: any) => String(rt?.text ?? '')).join('');
    }
    if ('text' in obj && obj.text !== undefined) {
      return String(obj.text);
    }
    if ('hyperlink' in obj && obj.text !== undefined) {
      return String(obj.text);
    }
  }
  return String(val);
}

function parseSpreadsheetXmlFallback(xmlText: string): string[][] {
  const rows: string[][] = [];
  const rowMatches = xmlText.match(/<Row\b[^>]*>[\s\S]*?<\/Row>/gi) || [];
  for (const rowXml of rowMatches) {
    const cells: string[] = [];
    const cellMatches = rowXml.match(/<Cell\b[^>]*>[\s\S]*?<\/Cell>/gi) || [];
    for (const cellXml of cellMatches) {
      const dataMatch = cellXml.match(/<Data\b[^>]*>([\s\S]*?)<\/Data>/i);
      const raw = dataMatch
        ? dataMatch[1]
            .replace(/&amp;/g, '&')
            .replace(/&lt;/g, '<')
            .replace(/&gt;/g, '>')
            .replace(/&quot;/g, '"')
            .replace(/&apos;/g, "'")
            .trim()
        : '';
      cells.push(raw);
    }
    if (cells.some((c) => c.length > 0)) rows.push(cells);
  }
  return rows;
}

apiRouter.post('/storage/scan', async (req: Request, res: Response) => {
  try {
    const body = req.body || {};
    const fileName = safeFileName(body.fileName || 'master-document');
    const rawMime = String(body.mimeType || '').toLowerCase();
    const rawCategory = String(body.docCategory || 'PASSPORT').toUpperCase();
    const docCategory: BookingDocCategory = (
      ['PASSPORT', 'VISA', 'TICKET', 'VOUCHER', 'OTHER'].includes(rawCategory)
        ? rawCategory
        : 'PASSPORT'
    ) as BookingDocCategory;

    const rawBase64 = String(body.dataBase64 || '').trim();
    if (!rawBase64) {
      return res.status(400).json({ error: 'Konten file (dataBase64) diperlukan untuk scanning.' });
    }
    const base64Clean = rawBase64.includes(',') ? rawBase64.split(',').slice(1).join(',') : rawBase64;
    const bytes = Buffer.from(base64Clean, 'base64');
    if (bytes.length < 1 || bytes.length > 15 * 1024 * 1024) {
      return res.status(400).json({ error: 'Ukuran file harus antara 1 byte hingga 15 MB.' });
    }

    const lower = fileName.toLowerCase();
    const isXlsx =
      lower.endsWith('.xlsx') ||
      rawMime === 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';
    const isXls = lower.endsWith('.xls') || rawMime === 'application/vnd.ms-excel';
    const isCsv = lower.endsWith('.csv') || rawMime === 'text/csv';
    const isPdf =
      lower.endsWith('.pdf') ||
      rawMime === 'application/pdf' ||
      (bytes.length >= 5 && bytes.subarray(0, 5).toString('latin1') === '%PDF-');
    const isWebp = lower.endsWith('.webp') || rawMime === 'image/webp';
    const isImage =
      isWebp ||
      lower.endsWith('.png') ||
      lower.endsWith('.jpg') ||
      lower.endsWith('.jpeg') ||
      rawMime.startsWith('image/');

    if (isCsv) {
      const rows = parseCsvBufferToRows(bytes);
      const parsed = parseJamaahManifestFromSpreadsheetRows(rows, { docCategory, fileName });
      const result: ManifestScanResult = {
        format: 'CSV',
        detectedColumns: parsed.detectedColumns,
        entries: parsed.entries,
        rawPreviewLines: rows.slice(0, 15).map((r) => r.join(' | ')),
      };
      return res.json(result);
    }

    if (isXlsx || isXls) {
      let collectedRows: unknown[][] = [];
      const headText = bytes.subarray(0, 300).toString('utf8').trim();
      if (isXls && (headText.startsWith('<?xml') || headText.includes('<Workbook'))) {
        collectedRows = parseSpreadsheetXmlFallback(bytes.toString('utf8'));
      } else {
        try {
          const wb = new ExcelJS.Workbook();
          await wb.xlsx.load(bytes as unknown as ArrayBuffer);
          wb.eachSheet((sheet) => {
            if (collectedRows.length > 0) return;
            const sheetRows: unknown[][] = [];
            sheet.eachRow({ includeEmpty: false }, (row) => {
              const vals = Array.isArray(row.values) ? row.values.slice(1) : [];
              const normalized = vals.map(normalizeExcelCellValue);
              if (normalized.some((v) => String(v ?? '').trim().length > 0)) {
                sheetRows.push(normalized);
              }
            });
            if (sheetRows.length > 0) {
              collectedRows = sheetRows;
            }
          });
        } catch (xlsxErr) {
          // If ExcelJS cannot open a pseudo-XLS CSV or XML export, fall back safely
          if (isXls) {
            collectedRows = parseCsvBufferToRows(bytes);
          } else {
            throw xlsxErr;
          }
        }
      }

      const parsed = parseJamaahManifestFromSpreadsheetRows(collectedRows, { docCategory, fileName });
      const result: ManifestScanResult = {
        format: 'XLSX',
        detectedColumns: parsed.detectedColumns,
        entries: parsed.entries,
        rawPreviewLines: collectedRows
          .slice(0, 15)
          .map((r) => r.map((c) => String(c ?? '').trim()).join(' | ')),
      };
      return res.json(result);
    }

    if (isPdf || isImage) {
      if (isWebp) {
        const emptyWebp: ManifestScanResult = {
          format: 'IMAGE',
          detectedColumns: [],
          entries: [],
          ocrSummary: { pagesTotal: 1, engines: ['IMAGE'], meanConfidence: null },
          rawPreviewLines: ['Format WEBP tersimpan di Ruang Penyimpanan. Gunakan PDF, PNG, atau JPG untuk OCR otomatis.'],
        };
        return res.json(emptyWebp);
      }

      const declaredMime = isPdf
        ? 'application/pdf'
        : rawMime === 'image/png' || lower.endsWith('.png')
        ? 'image/png'
        : 'image/jpeg';

      const ocrResult = await ocrFilePages(bytes, declaredMime, { mode: 'auto', maxPages: 25 });
      const combinedText = ocrResult.pages.map((p) => p.rawText).join('\n');
      const confidences = ocrResult.pages
        .map((p) => p.meanConfidence)
        .filter((c): c is number => typeof c === 'number');
      const avgConfidence = confidences.length
        ? Math.round((confidences.reduce((a, b) => a + b, 0) / confidences.length) * 10) / 10
        : 92;

      const parsed = parseJamaahManifestFromText(combinedText, {
        docCategory,
        fileName,
        meanConfidence: ocrResult.pages.some((p) => p.engine === 'TEXT_LAYER') ? 98 : avgConfidence,
      });

      const result: ManifestScanResult = {
        format: isPdf ? 'PDF' : 'IMAGE',
        detectedColumns: ['Full Name', 'Passport No', 'Visa No', 'Voucher / SPJ', 'DOB', 'Expiry', 'Gender'],
        entries: parsed.entries,
        ocrSummary: {
          pagesTotal: ocrResult.pagesTotal,
          engines: Array.from(new Set(ocrResult.pages.map((p) => p.engine))),
          meanConfidence: ocrResult.pages.some((p) => p.engine === 'TEXT_LAYER') ? 98 : avgConfidence,
        },
        rawPreviewLines: parsed.rawPreviewLines,
      };
      return res.json(result);
    }

    return res.status(400).json({
      error: 'Format file tidak didukung untuk scanning. Gunakan XLSX, CSV, PDF, PNG, atau JPG.',
    });
  } catch (error: any) {
    if (error instanceof OcrProcessingError) {
      return res.status(400).json({ error: error.message });
    }
    console.error('Master document scan error:', error);
    return res.status(500).json({ error: 'Gagal memindai dokumen menjadi Manifestasi Data Jamaah.' });
  }
});

