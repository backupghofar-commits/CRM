import { db } from "@/db";
import {
  accounts,
  appSettings,
  bookings,
  documents,
  hhrAuditLog,
  hhrBookings,
  hhrOcrResults,
  hhrPassengers,
  hhrQrAssets,
  hhrReconciliationLog,
  hhrReconciliations,
  hhrScanLog,
  hhrSourceDocuments,
  hhrTickets,
  parties,
  payments,
  remittances,
  remittanceTransfers,
} from "@/db/schema";
import { asc, desc, eq, sql } from "drizzle-orm";
import { createHash } from "node:crypto";
import { DEFAULT_CHARGE_SEAT, DEFAULT_FULL_GROUP, DEFAULT_HPP_VISA_ONLY, DEFAULT_VISA_PRODUCTS, SERVICE_FORMULAS, visaArmadaPerPax, type ServiceDetails, type ServiceKey } from "@/lib/calc";
import { DEFAULT_DOCUMENT_DESIGN, normalizeDocumentDesign, type DocumentDesignSettings } from "@/lib/invoice";
import { DEFAULT_HOTEL_MASTER, sanitizeHotelMasterList, type HotelMasterItem } from "@/lib/hotel-master";

export const ASIA_SPECIAL_RATE = 4650;

function calcBooking(service: ServiceKey, quantities: Record<string, number>, sellRate: number, costRate: number, sellCurrency = "SAR", costCurrency = "SAR", extra: Partial<ServiceDetails> = {}) {
  const { sell, hpp } = SERVICE_FORMULAS[service].compute(quantities, sellRate, costRate);
  const details: ServiceDetails = { quantities, sellRate, costRate, sellCurrency, costCurrency, ...extra };
  return { sell: sell.toFixed(2), hpp: hpp.toFixed(2), serviceDetails: JSON.stringify(details) };
}

export type CompanyProfile = {
  companyName: string; legalName: string; registrationNumber: string; taxNumber: string;
  email: string; phone: string; fax: string; website: string; address: string; city: string; country: string; postalCode: string;
  bankName: string; bankAccountName: string; bankAccountNumber: string; iban: string; invoiceFooter: string;
  productDetail: string; termsText: string; importantNotice: string;
  logoData?: string;
  faviconData?: string;
  stampData?: string;
  signatureData?: string;
  signerName?: string;
  signerRole?: string;
};
export const DEFAULT_COMPANY_PROFILE: CompanyProfile = {
  companyName: "TAMIMA HAJJ & UMRAH SERVICE", legalName: "PT. TAMIMA JAYA WISATA", registrationNumber: "", taxNumber: "",
  email: "", phone: "0811-363838-115 / 085-220099-694", fax: "-", website: "",
  address: "JogloSemar Building, Jl. Magelang No.KM.7 LOT A3", city: "Yogyakarta", country: "Daerah Istimewa Yogyakarta", postalCode: "55285",
  bankName: "Bank Mandiri", bankAccountName: "PT. TAMIMA JAYA WISATA", bankAccountNumber: "1370008001698", iban: "",
  invoiceFooter: "Nota: Pembayaran melalui akun Bank Mandiri a.n PT. TAMIMA JAYA WISATA No. Rek. 1370008001698",
  productDetail: "Extra Route / Land dalam diluar rute bus dalam paket VISA + BUS dan dikenakan charge tambahan.",
  termsText: "Pembayaran DP minimal sesuai ketentuan 30%.\nPelunasan paling lambat H-15 sebelum tanggal keberangkatan.\nDeposit Non-refundable, apabila pembatalan dari pihak travel.\nPembayaran USD & SAR menggunakan estimasi nilai tukar RUPIAH yang berlaku.\nPembatalan secara sepihak akan dikenakan Charge Penalty sebesar 30% dari booking.",
  importantNotice: "PENTING: VISA ALL IN (VISA UMROH + BUS) TIDAK TERMASUK TASREEN RAUDHA",
  logoData: "",
  faviconData: "",
  stampData: "",
  signatureData: "",
  signerName: "H. Ahmad Fauzi, S.E.",
  signerRole: "Direktur Operasional & Keuangan",
};
export type AppSettings = {
  visaProducts: string[];
  fullGroup: number;
  chargeSeat: number;
  hppVisaOnly: number;
  companyProfile: CompanyProfile;
  documentDesign?: DocumentDesignSettings;
  hotelMaster?: HotelMasterItem[];
};

const SAFE_IMAGE_DATA_URL_RE = /^data:image\/(png|jpeg|jpg|webp|x-icon|vnd\.microsoft\.icon);base64,[A-Za-z0-9+/]+={0,2}$/i;
const BRANDING_ASSET_REF_RE = /^\/api\/settings\/asset\/(logo|favicon|stamp|signature)(\?.*)?$/i;

export type BrandingAssetKind = "logo" | "favicon" | "stamp" | "signature";

const ASSET_FIELD_BY_KIND: Record<BrandingAssetKind, "logoData" | "faviconData" | "stampData" | "signatureData"> = {
  logo: "logoData",
  favicon: "faviconData",
  stamp: "stampData",
  signature: "signatureData",
};

export function isBrandingAssetRef(value: unknown, expectedKind?: BrandingAssetKind): boolean {
  if (typeof value !== "string") return false;
  const match = value.trim().match(BRANDING_ASSET_REF_RE);
  if (!match) return false;
  return expectedKind ? match[1].toLowerCase() === expectedKind : true;
}

export function sanitizeSafeImageDataUrl(value: unknown, maxLen = 4_000_000): string {
  if (typeof value !== "string") return "";
  const trimmed = value.trim();
  if (!trimmed || trimmed.length > maxLen) return "";
  return SAFE_IMAGE_DATA_URL_RE.test(trimmed) ? trimmed : "";
}

function toBrandingAssetUrl(kind: BrandingAssetKind, dataUrl: string): string {
  if (!dataUrl) return "";
  const hash = createHash("sha256").update(dataUrl).digest("hex").slice(0, 12);
  return `/api/settings/asset/${kind}?v=${hash}`;
}

export async function getCompanyBrandingAsset(
  kind: BrandingAssetKind
): Promise<{ buffer: Buffer; mimeType: string; etag: string } | null> {
  await ensureSeed();
  const [row] = await db.select({ value: appSettings.value }).from(appSettings).where(eq(appSettings.key, "companyProfile")).limit(1);
  if (!row?.value) return null;
  try {
    const parsed = JSON.parse(row.value) as Record<string, unknown>;
    const raw = sanitizeSafeImageDataUrl(parsed?.[ASSET_FIELD_BY_KIND[kind]], 4_000_000);
    if (!raw) return null;
    const match = raw.match(/^data:(image\/[a-z0-9.+-]+);base64,([A-Za-z0-9+/]+={0,2})$/i);
    if (!match) return null;
    const buffer = Buffer.from(match[2], "base64");
    const etag = createHash("sha256").update(raw).digest("hex").slice(0, 24);
    return {
      buffer,
      mimeType: match[1].toLowerCase() === "image/jpg" ? "image/jpeg" : match[1].toLowerCase(),
      etag,
    };
  } catch {
    return null;
  }
}

export async function getSettings(options: { assetMode?: "data" | "url" } = {}): Promise<AppSettings> {
  const assetMode = options.assetMode ?? "data";
  await ensureSeed();
  const rows = await db.select().from(appSettings);
  const map = Object.fromEntries(rows.map((r) => [r.key, r.value]));
  let visaProducts = DEFAULT_VISA_PRODUCTS;
  try {
    const parsed = JSON.parse(map.visaProducts || "[]");
    if (Array.isArray(parsed) && parsed.length && parsed.every((x) => typeof x === "string")) visaProducts = parsed.slice(0, 12);
  } catch { /* keep defaults */ }
  const fullGroup = Number(map.fullGroup);
  const chargeSeat = Number(map.chargeSeat);
  const hppVisaOnly = Number(map.hppVisaOnly);
  let companyProfile = DEFAULT_COMPANY_PROFILE;
  try {
    const parsed = JSON.parse(map.companyProfile || "{}");
    if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) {
      const textKeys = Object.keys(DEFAULT_COMPANY_PROFILE).filter((k) => !["logoData", "faviconData", "stampData", "signatureData"].includes(k));
      const rawLogo = sanitizeSafeImageDataUrl(parsed.logoData, 4_000_000);
      const rawFavicon = sanitizeSafeImageDataUrl(parsed.faviconData, 2_000_000);
      const rawStamp = sanitizeSafeImageDataUrl(parsed.stampData, 4_000_000);
      const rawSignature = sanitizeSafeImageDataUrl(parsed.signatureData, 4_000_000);
      companyProfile = {
        ...DEFAULT_COMPANY_PROFILE,
        ...Object.fromEntries(textKeys.map((key) => [key, String(parsed[key] ?? DEFAULT_COMPANY_PROFILE[key as keyof CompanyProfile]).slice(0, 2000)])),
        logoData: assetMode === "url" ? toBrandingAssetUrl("logo", rawLogo) : rawLogo,
        faviconData: assetMode === "url" ? toBrandingAssetUrl("favicon", rawFavicon) : rawFavicon,
        stampData: assetMode === "url" ? toBrandingAssetUrl("stamp", rawStamp) : rawStamp,
        signatureData: assetMode === "url" ? toBrandingAssetUrl("signature", rawSignature) : rawSignature,
        signerName: typeof parsed.signerName === "string" ? parsed.signerName.slice(0, 180) : DEFAULT_COMPANY_PROFILE.signerName,
        signerRole: typeof parsed.signerRole === "string" ? parsed.signerRole.slice(0, 180) : DEFAULT_COMPANY_PROFILE.signerRole,
      } as CompanyProfile;
    }
  } catch { /* keep default company profile */ }

  let documentDesign = DEFAULT_DOCUMENT_DESIGN;
  try {
    const parsed = JSON.parse(map.documentDesign || "{}");
    if (parsed && typeof parsed === "object") {
      documentDesign = normalizeDocumentDesign(parsed);
    }
  } catch { /* keep default document design */ }

  let hotelMaster = DEFAULT_HOTEL_MASTER;
  try {
    if (map.hotelMaster) {
      const parsed = JSON.parse(map.hotelMaster);
      const cleaned = sanitizeHotelMasterList(parsed);
      if (cleaned.length > 0) {
        hotelMaster = cleaned;
      }
    }
  } catch { /* keep default hotel master */ }

  return {
    visaProducts,
    fullGroup: Number.isFinite(fullGroup) && fullGroup > 0 ? Math.floor(fullGroup) : DEFAULT_FULL_GROUP,
    chargeSeat: Number.isFinite(chargeSeat) && chargeSeat >= 0 ? chargeSeat : DEFAULT_CHARGE_SEAT,
    hppVisaOnly: Number.isFinite(hppVisaOnly) && hppVisaOnly >= 0 ? hppVisaOnly : DEFAULT_HPP_VISA_ONLY,
    companyProfile,
    documentDesign,
    hotelMaster,
  };
}

function resolveIncomingBrandingAsset(
  incoming: unknown,
  existingRaw: string | undefined,
  kind: BrandingAssetKind,
  maxLen: number
): string {
  if (isBrandingAssetRef(incoming, kind)) {
    return sanitizeSafeImageDataUrl(existingRaw, maxLen);
  }
  return sanitizeSafeImageDataUrl(incoming, maxLen);
}

export async function saveSettings(
  patch: Partial<AppSettings>,
  options: { assetMode?: "data" | "url" } = {}
): Promise<AppSettings> {
  await ensureSeed();
  const entries: [string, string][] = [];
  if (patch.visaProducts !== undefined) entries.push(["visaProducts", JSON.stringify(patch.visaProducts)]);
  if (patch.fullGroup !== undefined) entries.push(["fullGroup", String(patch.fullGroup)]);
  if (patch.chargeSeat !== undefined) entries.push(["chargeSeat", String(patch.chargeSeat)]);
  if (patch.hppVisaOnly !== undefined) entries.push(["hppVisaOnly", String(patch.hppVisaOnly)]);
  if (patch.companyProfile !== undefined) {
    const existingRaw = (await getSettings({ assetMode: "data" })).companyProfile;
    const safeProfile: CompanyProfile = {
      ...patch.companyProfile,
      logoData: resolveIncomingBrandingAsset(patch.companyProfile.logoData, existingRaw.logoData, "logo", 4_000_000),
      faviconData: resolveIncomingBrandingAsset(patch.companyProfile.faviconData, existingRaw.faviconData, "favicon", 2_000_000),
      stampData: resolveIncomingBrandingAsset(patch.companyProfile.stampData, existingRaw.stampData, "stamp", 4_000_000),
      signatureData: resolveIncomingBrandingAsset(patch.companyProfile.signatureData, existingRaw.signatureData, "signature", 4_000_000),
    };
    entries.push(["companyProfile", JSON.stringify(safeProfile)]);
  }
  if (patch.documentDesign !== undefined) entries.push(["documentDesign", JSON.stringify(patch.documentDesign)]);
  if (patch.hotelMaster !== undefined) {
    const sanitized = sanitizeHotelMasterList(patch.hotelMaster);
    entries.push(["hotelMaster", JSON.stringify(sanitized.length > 0 ? sanitized : DEFAULT_HOTEL_MASTER)]);
  }
  if (entries.length > 0) {
    await db.transaction(async (tx) => {
      for (const [key, value] of entries) {
        await tx.insert(appSettings).values({ key, value }).onConflictDoUpdate({ target: appSettings.key, set: { value } });
      }
    });
  }
  return getSettings(options);
}

export const n = (value: string | number | null | undefined) => Number(value || 0);
export const today = () => new Date().toISOString().slice(0, 10);
const daysAgo = (days: number) => { const d = new Date(); d.setDate(d.getDate() - days); return d.toISOString().slice(0, 10); };

let isSeeded = false;
let seedPromise: Promise<void> | null = null;

export async function ensureSeed() {
  if (isSeeded) return;
  if (seedPromise) return seedPromise;

  seedPromise = (async () => {
    try {
      await db.transaction(async (tx) => {
        await tx.execute(sql`SELECT pg_advisory_xact_lock(7301, 1)`);

        const [initRow] = await tx.select().from(appSettings).where(eq(appSettings.key, "companyInitialized"));
        if (initRow?.value === "true") {
          isSeeded = true;
          return;
        }
        const existing = await tx.select({ count: sql<number>`count(*)` }).from(parties);
        if (Number(existing[0]?.count || 0) > 0) {
          isSeeded = true;
          return;
        }

        await tx.insert(appSettings).values([
          { key: "visaProducts", value: JSON.stringify(DEFAULT_VISA_PRODUCTS) },
          { key: "fullGroup", value: String(DEFAULT_FULL_GROUP) },
          { key: "chargeSeat", value: String(DEFAULT_CHARGE_SEAT) },
          { key: "hppVisaOnly", value: String(DEFAULT_HPP_VISA_ONLY) },
          { key: "companyProfile", value: JSON.stringify(DEFAULT_COMPANY_PROFILE) },
          { key: "hotelMaster", value: JSON.stringify(DEFAULT_HOTEL_MASTER) },
        ]).onConflictDoNothing();
        const ps = await tx.insert(parties).values([
          {
            name: "Al Madinah Travel", kind: "client", code: "CL-001", email: "finance@almadinah.travel", phone: "+966 12 555 0141",
            address: "King Fahd Road, Al Aziziyah", city: "Makkah", country: "Saudi Arabia", website: "almadinah.travel", taxNumber: "310225884700003", status: "Active",
            picName: "Khalid Al-Harbi", picRole: "Finance Manager", picPhone: "+966 55 214 8890", picEmail: "khalid@almadinah.travel",
            billingAddress: "King Fahd Road, Al Aziziyah, Makkah 24231", paymentTerms: 14, preferredCurrency: "SAR",
            bankName: "Al Rajhi Bank", bankAccountName: "Al Madinah Travel Est.", bankAccountNumber: "SA03 8000 0000 6080 1016 7519",
          },
          {
            name: "Barakah Tours", kind: "client", code: "CL-002", email: "accounts@barakahtours.com", phone: "+62 21 555 8821",
            address: "Jl. Casablanca Raya Kav. 88", city: "Jakarta", country: "Indonesia", website: "barakahtours.com", taxNumber: "01.234.567.8-092.000", status: "Active",
            picName: "Siti Rahmawati", picRole: "Accounting Lead", picPhone: "+62 812 8877 4412", picEmail: "siti@barakahtours.com",
            billingAddress: "Jl. Casablanca Raya Kav. 88, Jakarta 12870", paymentTerms: 21, preferredCurrency: "SAR",
            bankName: "Bank Central Asia", bankAccountName: "PT Barakah Tours", bankAccountNumber: "5421 889 007",
          },
          {
            name: "Nusantara Umrah", kind: "client", code: "CL-003", email: "finance@nusantara.co.id", phone: "+62 31 555 2210",
            address: "Jl. Raya Darmo No. 45", city: "Surabaya", country: "Indonesia", website: "nusantara.co.id", taxNumber: "02.555.871.4-612.000", status: "Active",
            picName: "Ahmad Fauzi", picRole: "Operations Director", picPhone: "+62 811 3320 9087", picEmail: "ahmad@nusantara.co.id",
            billingAddress: "Jl. Raya Darmo No. 45, Surabaya 60241", paymentTerms: 30, preferredCurrency: "SAR",
            bankName: "Bank Mandiri", bankAccountName: "CV Nusantara Umrah", bankAccountNumber: "1400 0988 7711",
          },
          {
            name: "Hilton Makkah Convention", kind: "vendor", code: "VN-001", email: "billing@hiltonmakkah.com", phone: "+966 12 555 9900",
            address: "Ibrahim Al Khalil Street", city: "Makkah", country: "Saudi Arabia", website: "hiltonmakkah.com", taxNumber: "310441226500003", status: "Active",
            picName: "Mansour Al-Otaibi", picRole: "Group Reservations", picPhone: "+966 54 661 2233", picEmail: "mansour@hiltonmakkah.com",
            billingAddress: "Ibrahim Al Khalil Street, Makkah 24231", paymentTerms: 30, preferredCurrency: "SAR",
            bankName: "Saudi National Bank", bankAccountName: "Hilton Makkah Convention", bankAccountNumber: "SA44 2000 0001 2345 6789 1234",
          },
          {
            name: "Saudi Visa Services", kind: "vendor", code: "VN-002", email: "billing@saudivisa.com", phone: "+966 11 555 7742",
            address: "Olaya District, Prince Mohammed Bin Abdulaziz Rd", city: "Riyadh", country: "Saudi Arabia", website: "saudivisa.com", taxNumber: "310778811200003", status: "Active",
            picName: "Norah Al-Qahtani", picRole: "Billing Officer", picPhone: "+966 50 887 4410", picEmail: "norah@saudivisa.com",
            billingAddress: "Olaya District, Riyadh 12212", paymentTerms: 15, preferredCurrency: "SAR",
            bankName: "Riyad Bank", bankAccountName: "Saudi Visa Services Co.", bankAccountNumber: "SA21 8030 0000 6010 1100 3352",
          },
          {
            name: "Haramain Rail", kind: "vendor", code: "VN-003", email: "accounts@haramainrail.sa", phone: "+966 12 555 3320",
            address: "Haramain High Speed Railway Station", city: "Jeddah", country: "Saudi Arabia", website: "haramainrail.sa", taxNumber: "310990011400003", status: "Active",
            picName: "Faisal Al-Zahrani", picRole: "Corporate Sales", picPhone: "+966 56 220 7788", picEmail: "faisal@haramainrail.sa",
            billingAddress: "Haramain Railway Station, Jeddah 23821", paymentTerms: 21, preferredCurrency: "SAR",
            bankName: "Saudi British Bank", bankAccountName: "Haramain Rail Authority", bankAccountNumber: "SA11 4500 0000 9876 5432 1001",
          },
          {
            name: "Al Safwa Transport", kind: "vendor", code: "VN-004", email: "finance@alsafwa.sa", phone: "+966 12 555 1188",
            address: "Misfalah Road, Al Taneem", city: "Makkah", country: "Saudi Arabia", website: "alsafwa.sa", taxNumber: "310112244700003", status: "Active",
            picName: "Tariq Al-Ghamdi", picRole: "Fleet Coordinator", picPhone: "+966 53 990 1122", picEmail: "tariq@alsafwa.sa",
            billingAddress: "Misfalah Road, Al Taneem, Makkah 24246", paymentTerms: 30, preferredCurrency: "SAR",
            bankName: "Bank AlJazira", bankAccountName: "Al Safwa Transport Co.", bankAccountNumber: "SA07 6080 0000 2011 5566 7788",
          },
          {
            name: "Agent B", kind: "client", code: "CL-010", email: "finance@agentb.co.id", phone: "+62 21 555 3344",
            address: "Jl. MH Thamrin No. 10", city: "Jakarta", country: "Indonesia", website: "agentb.co.id", taxNumber: "03.777.123.4-021.000", status: "Active",
            picName: "Budi Santoso", picRole: "Finance Manager", picPhone: "+62 812 5550 1122", picEmail: "budi@agentb.co.id",
            billingAddress: "Jl. MH Thamrin No. 10, Jakarta 10350", paymentTerms: 14, preferredCurrency: "IDR",
            bankName: "Bank Central Asia", bankAccountName: "PT Agent B Wisata", bankAccountNumber: "8210 445 667",
          },
          {
            name: "Vendor A", kind: "vendor", code: "VN-010", email: "billing@vendora.sa", phone: "+966 12 555 6677",
            address: "Ajyad Street, Al Haram District", city: "Makkah", country: "Saudi Arabia", website: "vendora.sa", taxNumber: "310556677800003", status: "Active",
            picName: "Adel Al-Shammari", picRole: "Accounts Receivable", picPhone: "+966 55 778 9900", picEmail: "adel@vendora.sa",
            billingAddress: "Ajyad Street, Makkah 24231", paymentTerms: 7, preferredCurrency: "SAR",
            bankName: "Al Rajhi Bank", bankAccountName: "Vendor A Services Est.", bankAccountNumber: "SA55 8000 0000 1122 3344 5566",
          },
        ]).returning();
        const ac = await tx.insert(accounts).values([
          { code: "1100", name: "Cash", type: "ASSET", currency: "IDR", openingBalance: "12500000" },
          { code: "1200", name: "Bank IDR", type: "ASSET", currency: "IDR", openingBalance: "185000000" },
          { code: "1210", name: "Bank SAR", type: "ASSET", currency: "SAR", openingBalance: "32000000" },
          { code: "1220", name: "Bank USD", type: "ASSET", currency: "USD", openingBalance: "25000000" },
          { code: "4100", name: "Customer Payment", type: "INCOME", currency: "IDR" },
          { code: "4200", name: "Other Income", type: "INCOME", currency: "IDR" },
          { code: "5100", name: "Hotel", type: "EXPENSE", currency: "IDR" },
          { code: "5200", name: "Visa", type: "EXPENSE", currency: "IDR" },
          { code: "5300", name: "Ticket", type: "EXPENSE", currency: "IDR" },
          { code: "5400", name: "Vehicle", type: "EXPENSE", currency: "IDR" },
          { code: "5500", name: "LA / City Tour", type: "EXPENSE", currency: "IDR" },
          { code: "5900", name: "Other Expense", type: "EXPENSE", currency: "IDR" },
          { code: "2100", name: "Vendor Payable", type: "LIABILITY", currency: "IDR" },
          { code: "2200", name: "Customer Advance", type: "LIABILITY", currency: "IDR" },
        ]).returning();
        const rm = await tx.insert(remittances).values([
          {
            name: "ASIA Remittance", code: "RM-001", status: "Active", email: "ops@asiaremit.com", phone: "+62 21 555 9900",
            address: "Jl. Pintu Besar Selatan No. 3", city: "Jakarta", country: "Indonesia",
            picName: "Hendra Wijaya", picRole: "Settlement Officer", picPhone: "+62 812 9900 1122", picEmail: "hendra@asiaremit.com",
            bankName: "Bank Central Asia", bankAccountName: "PT ASIA Remit Nusantara", bankAccountNumber: "8990 1122 334",
            defaultRate: "4650", feeNote: "Jasa antar cash · kurs spesial",
          },
          {
            name: "Gulf Express Remit", code: "RM-002", status: "Active", email: "support@gulfexpress.sa", phone: "+966 12 555 2211",
            address: "Al Hamra District, Palestine Road", city: "Jeddah", country: "Saudi Arabia",
            picName: "Salem Al-Harbi", picRole: "Cash Delivery Lead", picPhone: "+966 55 123 7788", picEmail: "salem@gulfexpress.sa",
            bankName: "Saudi National Bank", bankAccountName: "Gulf Express Remit Co.", bankAccountNumber: "SA12 2000 0001 1111 2222 3333",
            defaultRate: "4600", feeNote: "Same-day cash delivery · Makkah & Jeddah",
          },
        ]).returning();
        const bs = await tx.insert(bookings).values([
          { reference: "BK-2026-0048", service: "Hotel", description: "Makkah accommodation · 4 rooms × 10 nights", clientId: ps[0].id, vendorId: ps[3].id, currency: "SAR", clientCurrency: "SAR", vendorCurrency: "SAR", ...calcBooking("Hotel", { rooms: 4, nights: 10 }, 250, 175), invoiceDate: daysAgo(18), status: "Confirmed" },
          { reference: "BK-2026-0047", service: "Visa", description: "Umrah visa processing · 25 pax", clientId: ps[1].id, vendorId: ps[4].id, currency: "SAR", clientCurrency: "SAR", vendorCurrency: "SAR", ...calcBooking("Visa", { pax: 25 }, 340, 228), invoiceDate: daysAgo(14), status: "Confirmed" },
          { reference: "BK-2026-0046", service: "Haramain", description: "Makkah–Madinah rail tickets · 20 pax", clientId: ps[2].id, vendorId: ps[5].id, currency: "SAR", clientCurrency: "SAR", vendorCurrency: "SAR", ...calcBooking("Haramain", { pax: 20 }, 310, 230), invoiceDate: daysAgo(10), status: "In progress" },
          { reference: "BK-2026-0045", service: "Vehicle", description: "Airport transfer and private coach · 2 vehicles × 5 days", clientId: ps[0].id, vendorId: ps[6].id, currency: "SAR", clientCurrency: "SAR", vendorCurrency: "SAR", ...calcBooking("Vehicle", { units: 2, days: 5 }, 420, 280), invoiceDate: daysAgo(7), status: "Confirmed" },
          { reference: "BK-2026-0044", service: "Ticket", description: "Group flight reservation · 10 pax", clientId: ps[1].id, vendorId: ps[5].id, currency: "SAR", clientCurrency: "SAR", vendorCurrency: "SAR", ...calcBooking("Ticket", { pax: 10 }, 1150, 910), invoiceDate: daysAgo(3), status: "Pending" },
          { reference: "BK-2026-0043", service: "LA / City Tour", description: "Madinah city tour package · 12 pax", clientId: ps[2].id, vendorId: ps[6].id, currency: "SAR", clientCurrency: "SAR", vendorCurrency: "SAR", ...calcBooking("LA / City Tour", { pax: 12, days: 1 }, 300, 175), invoiceDate: daysAgo(2), status: "Confirmed" },
          { reference: "BKG-2026-001", service: "Visa", description: "Umrah visa group · 25 pax · Agent B", clientId: ps[7].id, vendorId: ps[8].id, currency: "IDR", clientCurrency: "IDR", vendorCurrency: "SAR", ...calcBooking("Visa", { pax: 25 }, 475000, 80, "IDR", "SAR", { visaProduct: "Visa Group" }), invoiceDate: daysAgo(20), status: "Confirmed" },
          { reference: "BKG-UMROH-02", service: "Visa", description: "Umrah Visa + Armada · 25 pax · Agent B", clientId: ps[7].id, vendorId: ps[8].id, currency: "IDR", clientCurrency: "IDR", vendorCurrency: "SAR", ...calcBooking("Visa", { pax: 25 }, 2660000, 200, "IDR", "SAR", { visaProduct: "Visa + Armada", fullGroup: 35, chargeSeat: 25, hppVisaOnly: 133, hppPerPax: visaArmadaPerPax(35, 25, 25, 133), hppCurrency: "USD" }), invoiceDate: daysAgo(16), status: "Confirmed" },
        ]).returning();
        const insertedPayments = await tx.insert(payments).values([
          { number: "PIN-26001", direction: "in", transactionDate: daysAgo(15), partyId: ps[0].id, bookingId: bs[0].id, description: "Advance payment · Makkah accommodation", currency: "SAR", amount: "6000", actualRate: "4300", baseAmount: "25800000", method: "Bank Transfer", accountId: ac[1].id, termin: 1, approvalStatus: "APPROVED" },
          { number: "POUT-26001", direction: "out", transactionDate: daysAgo(13), partyId: ps[3].id, bookingId: bs[0].id, description: "Hotel deposit · Makkah accommodation", currency: "SAR", amount: "5000", actualRate: "4310", baseAmount: "21550000", method: "Bank Transfer", accountId: ac[1].id, termin: 1, approvalStatus: "APPROVED" },
          { number: "PIN-26002", direction: "in", transactionDate: daysAgo(9), partyId: ps[1].id, bookingId: bs[1].id, description: "Visa booking payment", currency: "SAR", amount: "8500", actualRate: "4290", baseAmount: "36465000", method: "Bank Transfer", accountId: ac[1].id, termin: 1, approvalStatus: "APPROVED" },
          { number: "POUT-26002", direction: "out", transactionDate: daysAgo(7), partyId: ps[4].id, bookingId: bs[1].id, description: "Visa processing fee", currency: "SAR", amount: "5700", actualRate: "4295", baseAmount: "24481500", method: "Bank Transfer", accountId: ac[1].id, termin: 1, approvalStatus: "APPROVED" },
          { number: "PIN-26003", direction: "in", transactionDate: daysAgo(5), partyId: ps[2].id, bookingId: bs[2].id, description: "Rail ticket installment", currency: "SAR", amount: "3100", actualRate: "4320", baseAmount: "13392000", method: "Bank Transfer", accountId: ac[2].id, termin: 1, approvalStatus: "APPROVED" },
          { number: "POUT-26003", direction: "out", transactionDate: daysAgo(4), partyId: ps[5].id, bookingId: bs[2].id, description: "Haramain rail reservation", currency: "SAR", amount: "2300", actualRate: "4320", baseAmount: "9936000", method: "Bank Transfer", accountId: ac[2].id, termin: 1, approvalStatus: "APPROVED" },
          { number: "PIN-26004", direction: "in", transactionDate: daysAgo(1), partyId: ps[0].id, bookingId: bs[3].id, description: "Airport transfer advance", currency: "SAR", amount: "2100", actualRate: "4330", baseAmount: "9093000", method: "Bank Transfer", accountId: ac[1].id, termin: 1, approvalStatus: "APPROVED" },
          { number: "PIN-26005", direction: "in", transactionDate: daysAgo(12), partyId: ps[7].id, bookingId: bs[6].id, description: "Termin 1 · Agent B", currency: "IDR", amount: "4750000", actualRate: "1", baseAmount: "4750000", method: "Transfer Bank", accountId: ac[1].id, termin: 1, approvalStatus: "APPROVED" },
          { number: "PIN-26006", direction: "in", transactionDate: daysAgo(6), partyId: ps[7].id, bookingId: bs[6].id, description: "Termin 2 · Agent B", currency: "IDR", amount: "2181000", actualRate: "1", baseAmount: "2181000", method: "Transfer Bank", accountId: ac[1].id, termin: 2, approvalStatus: "APPROVED" },
          { number: "POUT-26004", direction: "out", transactionDate: daysAgo(4), partyId: ps[8].id, bookingId: bs[6].id, description: "Termin 1 · Cash via ASIA · kurs 4.650", currency: "SAR", amount: "1000", actualRate: "4650", baseAmount: "4650000", method: "Remittance", accountId: ac[0].id, termin: 1, approvalStatus: "SENT_TO_VENDOR" },
          { number: "PIN-26007", direction: "in", transactionDate: daysAgo(9), partyId: ps[7].id, bookingId: bs[7].id, description: "Termin 1 · Transfer · Agent B", currency: "IDR", amount: "30000000", actualRate: "1", baseAmount: "30000000", method: "Transfer Bank", accountId: ac[1].id, termin: 1, approvalStatus: "APPROVED" },
          { number: "POUT-26005", direction: "out", transactionDate: daysAgo(5), partyId: ps[8].id, bookingId: bs[7].id, description: "Termin 1 · Cash via ASIA Remittance · kurs 4.650", currency: "SAR", amount: "2500", actualRate: "4650", baseAmount: "11625000", method: "Remittance", accountId: ac[0].id, termin: 1, approvalStatus: "SENT_TO_VENDOR" },
        ]).returning();
        const seedPout = insertedPayments.find((p) => p.number === "POUT-26004");
        const seedUmrohPout = insertedPayments.find((p) => p.number === "POUT-26005");
        const transferRows = [];
        if (seedPout) {
          transferRows.push({ paymentId: seedPout.id, remittanceId: rm[0].id, status: "SUCCESS", sentDate: daysAgo(4), confirmedDate: daysAgo(3), notes: "Diterima Vendor A · konfirmasi ASIA" });
        }
        if (seedUmrohPout) {
          transferRows.push({ paymentId: seedUmrohPout.id, remittanceId: rm[0].id, status: "SUCCESS", sentDate: daysAgo(5), confirmedDate: daysAgo(4), notes: "Diterima vendor · termin 1 bus & visa" });
        }
        if (transferRows.length) {
          await tx.insert(remittanceTransfers).values(transferRows);
        }
        isSeeded = true;
      });
    } catch (err) {
      console.warn("Database checking/seeding notice:", err instanceof Error ? err.message : err);
    } finally {
      seedPromise = null;
    }
  })();

  return seedPromise;
}

export async function getWorkspaceData() {
  await ensureSeed();
  const [settings, allParties, allAccounts, allBookings, allPayments, allRemittances, allTransfers, docSummaries] = await Promise.all([
    getSettings({ assetMode: "url" }),
    db.select().from(parties).orderBy(asc(parties.name)),
    db.select().from(accounts).orderBy(asc(accounts.code)),
    db.select().from(bookings).orderBy(desc(bookings.invoiceDate)),
    db.select().from(payments).orderBy(desc(payments.transactionDate), desc(payments.id)),
    db.select().from(remittances).orderBy(asc(remittances.name)),
    db.select().from(remittanceTransfers).orderBy(desc(remittanceTransfers.id)),
    db.select({
      id: documents.id,
      bookingId: documents.bookingId,
      documentType: documents.documentType,
      title: documents.title,
      fileName: documents.fileName,
    }).from(documents),
  ]);
  return { parties: allParties, accounts: allAccounts, bookings: allBookings, remittances: allRemittances, transfers: allTransfers, settings, documentSummaries: docSummaries, payments: allPayments.map(({ attachmentData, ...p }) => p) };
}

export async function getAttachment(id: number) {
  return db.select({ name: payments.attachmentName, data: payments.attachmentData }).from(payments).where(eq(payments.id, id)).limit(1);
}

export type NewCompanyOptions = {
  companyProfile: Partial<CompanyProfile> & { companyName: string };
  clearTransactions?: boolean;
  clearBookingsAndInvoices?: boolean;
  clearHhrTickets?: boolean;
  clearHhrRecords?: boolean;
  clearCrmPartners?: boolean;
  clearParties?: boolean;
  resetAccounts?: boolean;
  resetAccountsToCleanDefault?: boolean;
  resetVisaDefaults?: boolean;
  actor?: string;
};

/**
 * Initializes the workspace for a brand new company ("memulai dari awal").
 * Replaces company identity, resets chosen transactional data cleanly,
 * sets up fresh standard accounts, and ensures demo seed is never re-injected.
 */
export async function setAsNewCompany(options: NewCompanyOptions) {
  const companyName = String(options.companyProfile.companyName || "").trim();
  if (!companyName) {
    throw new Error("Nama perusahaan baru wajib diisi.");
  }

  const existingRaw = (await getSettings({ assetMode: "data" })).companyProfile;
  const newProfile: CompanyProfile = {
    companyName,
    legalName: options.companyProfile.legalName || companyName,
    registrationNumber: options.companyProfile.registrationNumber || "",
    taxNumber: options.companyProfile.taxNumber || "",
    email: options.companyProfile.email || "",
    phone: options.companyProfile.phone || "",
    fax: options.companyProfile.fax || "-",
    website: options.companyProfile.website || "",
    address: options.companyProfile.address || "",
    city: options.companyProfile.city || "",
    country: options.companyProfile.country || "Indonesia",
    postalCode: options.companyProfile.postalCode || "",
    bankName: options.companyProfile.bankName || "",
    bankAccountName: options.companyProfile.bankAccountName || "",
    bankAccountNumber: options.companyProfile.bankAccountNumber || "",
    iban: options.companyProfile.iban || "",
    invoiceFooter: options.companyProfile.invoiceFooter || `Pembayaran transfer bank ditujukan ke ${options.companyProfile.bankName || "rekening perusahaan"} a.n ${options.companyProfile.bankAccountName || companyName}`,
    productDetail: options.companyProfile.productDetail || "Paket layanan perjalanan Umrah, Haji & Land Arrangement.",
    termsText: options.companyProfile.termsText || "Pembayaran DP minimal sesuai ketentuan 30%.\nPelunasan paling lambat H-15 sebelum tanggal keberangkatan.\nDeposit Non-refundable apabila pembatalan dari pihak jamaah.",
    importantNotice: options.companyProfile.importantNotice || "",
    logoData: resolveIncomingBrandingAsset(options.companyProfile.logoData, existingRaw.logoData, "logo", 4_000_000),
    faviconData: resolveIncomingBrandingAsset(options.companyProfile.faviconData, existingRaw.faviconData, "favicon", 2_000_000),
    stampData: resolveIncomingBrandingAsset(options.companyProfile.stampData, existingRaw.stampData, "stamp", 4_000_000),
    signatureData: resolveIncomingBrandingAsset(options.companyProfile.signatureData, existingRaw.signatureData, "signature", 4_000_000),
    signerName: options.companyProfile.signerName || "Pimpinan Perusahaan",
    signerRole: options.companyProfile.signerRole || "Direktur",
  };

  await db.transaction(async (tx) => {
    await tx.execute(sql`SELECT pg_advisory_xact_lock(7301, 2)`);

    // 1. Mark system as initialized so demo seed will never run again
    await tx.insert(appSettings)
      .values({ key: "companyInitialized", value: "true" })
      .onConflictDoUpdate({ target: appSettings.key, set: { value: "true" } });

    // 2. Clear transactional invoices & payments if selected (default true)
    const shouldClearTransactions =
      options.clearTransactions !== false && options.clearBookingsAndInvoices !== false;
    if (shouldClearTransactions) {
      await tx.delete(remittanceTransfers);
      await tx.delete(payments);
      await tx.delete(documents);
      await tx.delete(bookings);
    }

    // 3. Clear HHR tickets and OCR data if selected (default true)
    const shouldClearHhr =
      options.clearHhrTickets !== false && options.clearHhrRecords !== false;
    if (shouldClearHhr) {
      await tx.delete(hhrScanLog);
      await tx.delete(hhrReconciliationLog);
      await tx.delete(hhrAuditLog);
      await tx.delete(hhrReconciliations);
      await tx.delete(hhrTickets);
      await tx.delete(hhrPassengers);
      await tx.delete(hhrQrAssets);
      await tx.delete(hhrOcrResults);
      await tx.delete(hhrSourceDocuments);
      await tx.delete(hhrBookings);
    }

    // 4. Clear CRM Partners if selected
    const shouldClearParties = Boolean(options.clearCrmPartners || options.clearParties);
    if (shouldClearParties) {
      await tx.delete(remittances);
      await tx.delete(parties);
    }

    // 5. Reset Chart of Accounts to clean initial accounts if selected (default true)
    const shouldResetAccounts =
      options.resetAccounts !== false && options.resetAccountsToCleanDefault !== false;
    if (shouldResetAccounts && shouldClearTransactions) {
      await tx.delete(accounts);
      const standardAccounts = [
        { code: "1100", name: "Kas Utama", type: "ASSET", currency: "IDR", openingBalance: "0" },
        { code: "1200", name: "Bank Operasional IDR", type: "ASSET", currency: "IDR", openingBalance: "0" },
        { code: "1210", name: "Bank Operasional SAR", type: "ASSET", currency: "SAR", openingBalance: "0" },
        { code: "1220", name: "Bank USD", type: "ASSET", currency: "USD", openingBalance: "0" },
        { code: "1300", name: "Piutang Usaha (AR)", type: "ASSET", currency: "IDR", openingBalance: "0" },
        { code: "2100", name: "Hutang Vendor / Supplier (AP)", type: "LIABILITY", currency: "SAR", openingBalance: "0" },
        { code: "2200", name: "Uang Muka Pelanggan / Deposit", type: "LIABILITY", currency: "IDR", openingBalance: "0" },
        { code: "4100", name: "Pendapatan Paket Umrah & Tour", type: "INCOME", currency: "IDR", openingBalance: "0" },
        { code: "4200", name: "Pendapatan Tiket & Visa", type: "INCOME", currency: "SAR", openingBalance: "0" },
        { code: "4300", name: "Pendapatan Operasional Lain", type: "INCOME", currency: "IDR", openingBalance: "0" },
        { code: "5100", name: "Biaya Hotel", type: "EXPENSE", currency: "SAR", openingBalance: "0" },
        { code: "5200", name: "Biaya Visa", type: "EXPENSE", currency: "SAR", openingBalance: "0" },
        { code: "5300", name: "Biaya Tiket Kereta & Pesawat", type: "EXPENSE", currency: "SAR", openingBalance: "0" },
        { code: "5400", name: "Biaya Transportasi & Bus", type: "EXPENSE", currency: "SAR", openingBalance: "0" },
        { code: "5500", name: "Biaya Land Arrangement (LA) & City Tour", type: "EXPENSE", currency: "SAR", openingBalance: "0" },
        { code: "5900", name: "Biaya Umum & Administrasi", type: "EXPENSE", currency: "IDR", openingBalance: "0" },
      ];
      await tx.insert(accounts).values(standardAccounts);
    }

    // 6. Update company profile
    await tx.insert(appSettings)
      .values({ key: "companyProfile", value: JSON.stringify(newProfile) })
      .onConflictDoUpdate({ target: appSettings.key, set: { value: JSON.stringify(newProfile) } });

    if (options.resetVisaDefaults) {
      await tx.insert(appSettings).values([
        { key: "visaProducts", value: JSON.stringify(DEFAULT_VISA_PRODUCTS) },
        { key: "fullGroup", value: String(DEFAULT_FULL_GROUP) },
        { key: "chargeSeat", value: String(DEFAULT_CHARGE_SEAT) },
        { key: "hppVisaOnly", value: String(DEFAULT_HPP_VISA_ONLY) },
      ]).onConflictDoUpdate({ target: appSettings.key, set: { value: sql`EXCLUDED.value` } });
    }

    // 7. Record audit log inside the atomic transaction
    await tx.insert(hhrAuditLog).values({
      event: "NEW_COMPANY_INITIALIZED",
      actor: options.actor || "Administrator",
      result: "SUCCESS",
      detail: `Setup Perusahaan Baru: "${companyName}". Sistem siap digunakan dari awal.`,
    });
  });

  isSeeded = true;

  const updatedSettings = await getSettings({ assetMode: "url" });
  return {
    ok: true,
    companyProfile: updatedSettings.companyProfile,
    settings: updatedSettings,
  };
}

/**
 * Downloads a complete JSON snapshot of all company database records
 * before performing a reset.
 */
export async function getCompanyFullBackup() {
  const [
    pts,
    accs,
    bks,
    pyms,
    docs,
    rmts,
    rmtTrans,
    stgs,
    hhrBks,
    hhrPaxs,
    hhrTks,
    hhrSrcDocs,
    hhrQrs,
    hhrRecons,
    hhrReconLogs,
    hhrOcrs,
    hhrScans,
    hhrAudits,
  ] = await Promise.all([
    db.select().from(parties),
    db.select().from(accounts),
    db.select().from(bookings),
    db.select().from(payments),
    db.select().from(documents),
    db.select().from(remittances),
    db.select().from(remittanceTransfers),
    db.select().from(appSettings),
    db.select().from(hhrBookings),
    db.select().from(hhrPassengers),
    db.select().from(hhrTickets),
    db.select().from(hhrSourceDocuments),
    db.select().from(hhrQrAssets),
    db.select().from(hhrReconciliations),
    db.select().from(hhrReconciliationLog),
    db.select().from(hhrOcrResults),
    db.select().from(hhrScanLog),
    db.select().from(hhrAuditLog),
  ]);
  return {
    backupVersion: 2,
    timestamp: new Date().toISOString(),
    parties: pts,
    accounts: accs,
    bookings: bks,
    payments: pyms,
    documents: docs,
    remittances: rmts,
    remittanceTransfers: rmtTrans,
    settings: stgs,
    hhrBookings: hhrBks,
    hhrPassengers: hhrPaxs,
    hhrTickets: hhrTks,
    hhrSourceDocuments: hhrSrcDocs,
    hhrQrAssets: hhrQrs,
    hhrReconciliations: hhrRecons,
    hhrReconciliationLog: hhrReconLogs,
    hhrOcrResults: hhrOcrs,
    hhrScanLog: hhrScans,
    hhrAuditLog: hhrAudits,
  };
}

