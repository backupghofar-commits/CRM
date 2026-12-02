import type { FieldKey } from "@/lib/hhr-ocr-parse";
import type { Issue } from "@/lib/hhr-reconcile-core";

/* ==========================================================================
   TAMIMA HHR TICKET VIEW — SHARED MODEL  (pure: no database, no I/O)
   --------------------------------------------------------------------------
   The Tamima ticket is a PRESENTATION layer only. Everything shown here is
   read from data that already exists:
     - ticket fields  -> Phase 4 OCR result of the ORIGINAL source page
     - QR image       -> Phase 3 QR asset (the original crop, never regenerated)
     - status         -> Phase 5 reconciliation
   This module only turns those stored values into display rows. It never
   creates, repairs or re-encodes anything, and the same rows feed the screen
   view, the print view and the PDF export.
   ========================================================================== */

export type TicketStatus = "VERIFIED" | "REVIEW_REQUIRED" | "ARCHIVED";
export type QrState = "FOUND" | "NOT_FOUND" | "NOT_EXTRACTED";
export type QrMatchKind = "BOTH" | "TICKET_NUMBER" | "BOOKING_CODE" | "PAGE";

export type FieldValue = { value: string | number; raw: string; confidence: number | null; method?: string };
export type FieldMap = Partial<Record<FieldKey, FieldValue>>;

/** Order requested for the ticket: Booking Code … Total. */
export const ROW_KEYS = [
  "bookingCode", "passenger", "passport", "route", "date", "departure", "arrival", "train", "coach", "seat", "class",
  "ticketNumber", "price", "vat", "total",
] as const;
export type RowKey = (typeof ROW_KEYS)[number];

export type DisplayRow = {
  key: RowKey;
  label: string;
  /** What the ticket shows (human readable; the value itself is unchanged). */
  display: string;
  /** The text exactly as read from the source (null when the field was not read). */
  raw: string | null;
  /** Shown only when the source text is written differently from `display` (e.g. 14/10/2026 vs 14 Oct 2026). */
  asRead: string | null;
  confidence: number | null;
  method: string | null;
  missing: boolean;
  sources: FieldKey[];
};

export type QrAssetView = {
  id: number;
  page: number | null;
  index: number | null;
  match: QrMatchKind;
  /** Read-only URL that serves the stored ORIGINAL QR image. */
  imageUrl: string;
  imageWidth: number | null;
  imageHeight: number | null;
  imageSize: number | null;
  imageChecksum: string | null;
  verified: boolean | null;
  payload: string | null;
  payloadBase64: string | null;
  payloadChecksum: string | null;
};

export type HhrTicketView = {
  /** Reconciliation row id — one per ticket page. */
  id: number;
  status: TicketStatus;
  isDuplicate: boolean;
  duplicateOfId: number | null;
  duplicates: { id: number; fileName: string | null; page: number }[];
  bookingCode: string | null;
  ticketNumber: string | null;
  issuer: string;
  fields: FieldMap;
  rows: DisplayRow[];
  source: {
    documentId: number; fileName: string | null; mimeType: string | null; page: number; pagesTotal: number;
    ocrResultId: number; ocrEngine: string; ocrMeanConfidence: number | null; uploadGroupCode: string | null;
  };
  qr: { state: QrState; assets: QrAssetView[] };
  issues: { blocking: Issue[]; others: Issue[] };
  evaluatedAt: string;
  notices: string[];
  generatedAt: string;
};

export type HhrTicketListItem = {
  id: number;
  ticketNumber: string | null;
  bookingCode: string | null;
  passengerName: string | null;
  route: string | null;
  travelDate: string | null;
  seat: string | null;
  status: TicketStatus;
  isDuplicate: boolean;
  qr: { state: QrState; count: number };
  blocking: number;
  fileName: string | null;
  page: number;
};
export type HhrTicketListGroup = { bookingCode: string | null; items: HhrTicketListItem[]; verified: number; reviewRequired: number; archived: number };
export type HhrTicketListResponse = { groups: HhrTicketListGroup[]; total: number; shown: number; truncated: boolean };

/* ------------------------------- formatting ------------------------------- */

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

export function formatDate(iso: string): string {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso);
  if (!m || Number(m[2]) < 1 || Number(m[2]) > 12) return iso;
  return `${Number(m[3])} ${MONTHS[Number(m[2]) - 1]} ${m[1]}`;
}

export function formatAmount(value: number): string {
  return value.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
}

const looseKey = (text: string) => text.toUpperCase().replace(/[^A-Z0-9]/g, "");

export const QR_MATCH_LABEL: Record<QrMatchKind, string> = {
  BOTH: "Payload memuat Booking Code + Nomor Tiket",
  TICKET_NUMBER: "Payload memuat Nomor Tiket",
  BOOKING_CODE: "Payload memuat Booking Code",
  PAGE: "Terkait hanya dari halaman yang sama",
};

/* ------------------------------ display rows ------------------------------ */

export function buildDisplayRows(fields: FieldMap): DisplayRow[] {
  const get = (key: FieldKey) => fields[key];
  const currencyField = get("currency");
  const currency = currencyField ? String(currencyField.value) : "";
  const empty = (key: RowKey, label: string): DisplayRow => ({ key, label, display: "—", raw: null, asRead: null, confidence: null, method: null, missing: true, sources: [] });

  const text = (key: RowKey, label: string, field: FieldKey, format?: (value: string) => string): DisplayRow => {
    const f = get(field);
    if (!f) return empty(key, label);
    const value = String(f.value);
    const display = format ? format(value) : value;
    return { key, label, display, raw: f.raw, asRead: looseKey(f.raw) !== looseKey(display) ? f.raw : null, confidence: f.confidence, method: f.method ?? null, missing: false, sources: [field] };
  };

  const money = (key: RowKey, label: string, field: FieldKey): DisplayRow => {
    const f = get(field);
    if (!f || !Number.isFinite(Number(f.value))) return empty(key, label);
    const amount = formatAmount(Number(f.value));
    return { key, label, display: currency ? `${currency} ${amount}` : amount, raw: f.raw, asRead: null, confidence: f.confidence, method: f.method ?? null, missing: false, sources: currency ? [field, "currency"] : [field] };
  };

  const route = ((): DisplayRow => {
    const o = get("origin");
    const d = get("destination");
    if (!o && !d) return empty("route", "Route");
    const display = `${o ? String(o.value) : "—"} → ${d ? String(d.value) : "—"}`;
    const raw = `${o ? o.raw : "—"} / ${d ? d.raw : "—"}`;
    const differs = (o && looseKey(o.raw) !== looseKey(String(o.value))) || (d && looseKey(d.raw) !== looseKey(String(d.value)));
    const confs = [o?.confidence, d?.confidence].filter((c): c is number => typeof c === "number");
    return { key: "route", label: "Route", display, raw, asRead: differs ? raw : null, confidence: confs.length ? Math.min(...confs) : null, method: o?.method ?? d?.method ?? null, missing: false, sources: (["origin", "destination"] as FieldKey[]).filter((k) => get(k)) };
  })();

  const seat = ((): DisplayRow => {
    const row = text("seat", "Seat", "seat");
    const type = get("seatType");
    if (row.missing || !type) return row;
    return { ...row, display: `${row.display} · ${String(type.value)}`, sources: [...row.sources, "seatType"] };
  })();

  const byKey: Record<RowKey, DisplayRow> = {
    bookingCode: text("bookingCode", "Booking Code", "bookingCode"),
    passenger: text("passenger", "Passenger", "passengerName"),
    passport: text("passport", "Passport", "passport"),
    route,
    date: text("date", "Date", "travelDate", formatDate),
    departure: text("departure", "Departure", "departure"),
    arrival: text("arrival", "Arrival", "arrival"),
    train: text("train", "Train", "train"),
    coach: text("coach", "Coach", "coach"),
    seat,
    class: text("class", "Class", "serviceClass"),
    ticketNumber: text("ticketNumber", "Ticket Number", "ticketNumber"),
    price: money("price", "Price", "price"),
    vat: money("vat", "VAT", "vat"),
    total: money("total", "Total", "total"),
  };
  return ROW_KEYS.map((key) => byKey[key]);
}

export function routeLabel(fields: FieldMap): string | null {
  const o = fields.origin;
  const d = fields.destination;
  if (!o && !d) return null;
  return `${o ? String(o.value) : "—"} → ${d ? String(d.value) : "—"}`;
}
