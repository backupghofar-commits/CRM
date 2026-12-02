var __defProp = Object.defineProperty;
var __export = (target, all) => {
  for (var name in all)
    __defProp(target, name, { get: all[name], enumerable: true });
};

// server.ts
import express from "express";
import compression from "compression";
import path3 from "path";
import { fileURLToPath } from "url";

// src/server/api.ts
import { Router } from "express";

// src/db/index.ts
import { drizzle } from "drizzle-orm/node-postgres";
import { Pool } from "pg";

// src/db/schema.ts
var schema_exports = {};
__export(schema_exports, {
  accounts: () => accounts,
  appSettings: () => appSettings,
  bookings: () => bookings,
  documents: () => documents,
  hhrAuditLog: () => hhrAuditLog,
  hhrBookings: () => hhrBookings,
  hhrOcrResults: () => hhrOcrResults,
  hhrPassengers: () => hhrPassengers,
  hhrQrAssets: () => hhrQrAssets,
  hhrReconciliationLog: () => hhrReconciliationLog,
  hhrReconciliations: () => hhrReconciliations,
  hhrScanLog: () => hhrScanLog,
  hhrSourceDocuments: () => hhrSourceDocuments,
  hhrTickets: () => hhrTickets,
  parties: () => parties,
  payments: () => payments,
  remittanceTransfers: () => remittanceTransfers,
  remittances: () => remittances,
  users: () => users
});
import { pgTable, serial, varchar, text, numeric, timestamp, date, integer, boolean, uniqueIndex, index, foreignKey } from "drizzle-orm/pg-core";
var users = pgTable("users", {
  id: serial("id").primaryKey(),
  uid: text("uid").notNull().unique(),
  // Firebase Auth UID
  email: text("email").notNull(),
  createdAt: timestamp("created_at").defaultNow()
});
var parties = pgTable("parties", {
  id: serial("id").primaryKey(),
  name: varchar("name", { length: 180 }).notNull(),
  kind: varchar("kind", { length: 20 }).notNull(),
  code: varchar("code", { length: 30 }).notNull(),
  // Company profile
  email: varchar("email", { length: 180 }),
  phone: varchar("phone", { length: 40 }),
  address: varchar("address", { length: 240 }),
  city: varchar("city", { length: 100 }),
  country: varchar("country", { length: 100 }),
  website: varchar("website", { length: 180 }),
  taxNumber: varchar("tax_number", { length: 60 }),
  status: varchar("status", { length: 20 }).notNull().default("Active"),
  // PIC info
  picName: varchar("pic_name", { length: 140 }),
  picRole: varchar("pic_role", { length: 100 }),
  picPhone: varchar("pic_phone", { length: 40 }),
  picEmail: varchar("pic_email", { length: 180 }),
  // Billing & payment
  billingAddress: varchar("billing_address", { length: 240 }),
  paymentTerms: integer("payment_terms").notNull().default(30),
  preferredCurrency: varchar("preferred_currency", { length: 10 }).notNull().default("SAR"),
  bankName: varchar("bank_name", { length: 120 }),
  bankAccountName: varchar("bank_account_name", { length: 140 }),
  bankAccountNumber: varchar("bank_account_number", { length: 60 })
});
var accounts = pgTable("accounts", {
  id: serial("id").primaryKey(),
  code: varchar("code", { length: 20 }).notNull().unique(),
  name: varchar("name", { length: 120 }).notNull(),
  type: varchar("type", { length: 20 }).notNull(),
  currency: varchar("currency", { length: 10 }).notNull().default("IDR"),
  openingBalance: numeric("opening_balance", { precision: 20, scale: 2 }).notNull().default("0")
});
var bookings = pgTable(
  "bookings",
  {
    id: serial("id").primaryKey(),
    reference: varchar("reference", { length: 40 }).notNull().unique(),
    service: varchar("service", { length: 40 }).notNull(),
    description: varchar("description", { length: 240 }).notNull(),
    clientId: integer("client_id").references(() => parties.id),
    vendorId: integer("vendor_id").references(() => parties.id),
    currency: varchar("currency", { length: 10 }).notNull().default("SAR"),
    clientCurrency: varchar("client_currency", { length: 10 }).notNull().default("SAR"),
    vendorCurrency: varchar("vendor_currency", { length: 10 }).notNull().default("SAR"),
    sell: numeric("sell", { precision: 18, scale: 2 }).notNull().default("0"),
    hpp: numeric("hpp", { precision: 18, scale: 2 }).notNull().default("0"),
    serviceDetails: text("service_details"),
    invoiceDate: date("invoice_date").notNull(),
    status: varchar("status", { length: 24 }).notNull().default("Confirmed")
  },
  (t) => [
    index("idx_bookings_client_id").on(t.clientId),
    index("idx_bookings_vendor_id").on(t.vendorId),
    index("idx_bookings_invoice_date").on(t.invoiceDate)
  ]
);
var payments = pgTable(
  "payments",
  {
    id: serial("id").primaryKey(),
    number: varchar("number", { length: 40 }).notNull().unique(),
    direction: varchar("direction", { length: 10 }).notNull(),
    transactionDate: date("transaction_date").notNull(),
    partyId: integer("party_id").references(() => parties.id).notNull(),
    bookingId: integer("booking_id").references(() => bookings.id),
    description: varchar("description", { length: 240 }).notNull(),
    currency: varchar("currency", { length: 10 }).notNull(),
    amount: numeric("amount", { precision: 18, scale: 2 }).notNull(),
    actualRate: numeric("actual_rate", { precision: 18, scale: 4 }).notNull(),
    baseAmount: numeric("base_amount", { precision: 20, scale: 2 }).notNull(),
    originCurrency: varchar("origin_currency", { length: 10 }),
    originRate: numeric("origin_rate", { precision: 18, scale: 4 }),
    originAmount: numeric("origin_amount", { precision: 18, scale: 2 }),
    method: varchar("method", { length: 40 }).notNull(),
    accountId: integer("account_id").references(() => accounts.id).notNull(),
    termin: integer("termin"),
    approvalStatus: varchar("approval_status", { length: 20 }).notNull().default("APPROVED"),
    notes: text("notes"),
    attachmentName: varchar("attachment_name", { length: 255 }),
    attachmentData: text("attachment_data"),
    createdAt: timestamp("created_at").defaultNow().notNull()
  },
  (t) => [
    index("idx_payments_booking_id").on(t.bookingId),
    index("idx_payments_party_id").on(t.partyId),
    index("idx_payments_account_id").on(t.accountId),
    index("idx_payments_transaction_date").on(t.transactionDate)
  ]
);
var remittances = pgTable("remittances", {
  id: serial("id").primaryKey(),
  name: varchar("name", { length: 180 }).notNull(),
  code: varchar("code", { length: 30 }).notNull().unique(),
  status: varchar("status", { length: 20 }).notNull().default("Active"),
  // Company profile
  email: varchar("email", { length: 180 }),
  phone: varchar("phone", { length: 40 }),
  address: varchar("address", { length: 240 }),
  city: varchar("city", { length: 100 }),
  country: varchar("country", { length: 100 }),
  // PIC info
  picName: varchar("pic_name", { length: 140 }),
  picRole: varchar("pic_role", { length: 100 }),
  picPhone: varchar("pic_phone", { length: 40 }),
  picEmail: varchar("pic_email", { length: 180 }),
  // Payout & settlement
  bankName: varchar("bank_name", { length: 120 }),
  bankAccountName: varchar("bank_account_name", { length: 140 }),
  bankAccountNumber: varchar("bank_account_number", { length: 60 }),
  defaultRate: numeric("default_rate", { precision: 18, scale: 4 }),
  feeNote: varchar("fee_note", { length: 240 })
});
var remittanceTransfers = pgTable(
  "remittance_transfers",
  {
    id: serial("id").primaryKey(),
    paymentId: integer("payment_id").references(() => payments.id).notNull().unique(),
    remittanceId: integer("remittance_id").references(() => remittances.id).notNull(),
    status: varchar("status", { length: 20 }).notNull().default("PENDING"),
    sentDate: date("sent_date").notNull(),
    confirmedDate: date("confirmed_date"),
    notes: text("notes")
  },
  (t) => [index("idx_remittance_transfers_remittance_id").on(t.remittanceId)]
);
var appSettings = pgTable("app_settings", {
  key: varchar("key", { length: 60 }).primaryKey(),
  value: text("value").notNull()
});
var documents = pgTable(
  "documents",
  {
    id: serial("id").primaryKey(),
    documentNumber: varchar("document_number", { length: 120 }).notNull().unique(),
    documentType: varchar("document_type", { length: 24 }).notNull(),
    bookingId: integer("booking_id").references(() => bookings.id).notNull(),
    partyId: integer("party_id").references(() => parties.id),
    title: varchar("title", { length: 180 }).notNull(),
    description: text("description"),
    issueDate: date("issue_date").notNull(),
    fileName: varchar("file_name", { length: 255 }),
    mimeType: varchar("mime_type", { length: 120 }),
    fileSize: integer("file_size"),
    fileData: text("file_data"),
    invoiceData: text("invoice_data"),
    createdAt: timestamp("created_at").defaultNow().notNull()
  },
  (t) => [
    index("idx_documents_booking_id").on(t.bookingId),
    index("idx_documents_party_id").on(t.partyId)
  ]
);
var hhrBookings = pgTable("hhr_bookings", {
  id: serial("id").primaryKey(),
  // Normalized, unique grouping key; exact source spelling is kept separately below.
  bookingCode: varchar("booking_code", { length: 60 }).notNull().unique(),
  // Exact first source value; per-page values are also kept on hhr_reconciliations.
  originalBookingCode: text("original_booking_code"),
  source: varchar("source", { length: 24 }).notNull().default("MANUAL"),
  bookingId: integer("booking_id").references(() => bookings.id),
  clientId: integer("client_id").references(() => parties.id),
  vendorId: integer("vendor_id").references(() => parties.id),
  route: varchar("route", { length: 120 }),
  departureDate: date("departure_date"),
  serviceClass: varchar("service_class", { length: 40 }),
  currency: varchar("currency", { length: 10 }).notNull().default("SAR"),
  totalSeats: integer("total_seats").notNull().default(0),
  status: varchar("status", { length: 24 }).notNull().default("DRAFT"),
  notes: text("notes"),
  createdAt: timestamp("created_at").defaultNow().notNull(),
  updatedAt: timestamp("updated_at").defaultNow().notNull()
});
var hhrPassengers = pgTable("hhr_passengers", {
  id: serial("id").primaryKey(),
  hhrBookingId: integer("hhr_booking_id").references(() => hhrBookings.id, { onDelete: "cascade" }).notNull(),
  fullName: varchar("full_name", { length: 180 }).notNull(),
  // Stable within one Booking Code group; nullable for backward compatibility with older rows.
  passengerIndex: integer("passenger_index"),
  passportNumber: varchar("passport_number", { length: 60 }),
  nationality: varchar("nationality", { length: 80 }),
  dateOfBirth: date("date_of_birth"),
  gender: varchar("gender", { length: 12 }),
  seatNumber: varchar("seat_number", { length: 20 }),
  pnr: varchar("pnr", { length: 40 }),
  status: varchar("status", { length: 24 }).notNull().default("REGISTERED"),
  createdAt: timestamp("created_at").defaultNow().notNull()
}, (table) => [
  uniqueIndex("hhr_passenger_booking_index_idx").on(table.hhrBookingId, table.passengerIndex)
]);
var hhrTickets = pgTable("hhr_tickets", {
  id: serial("id").primaryKey(),
  hhrBookingId: integer("hhr_booking_id").references(() => hhrBookings.id, { onDelete: "cascade" }).notNull(),
  hhrPassengerId: integer("hhr_passenger_id").references(() => hhrPassengers.id, { onDelete: "set null" }),
  // Primary source document for this ticket. Additional/duplicate source pages remain on hhr_reconciliations.
  sourceDocumentId: integer("source_document_id").references(() => hhrSourceDocuments.id, { onDelete: "set null" }),
  // Normalized unique lookup value plus the exact ticket-number text seen on the source page.
  ticketNumber: varchar("ticket_number", { length: 60 }).notNull().unique(),
  originalTicketNumber: text("original_ticket_number"),
  pnr: varchar("pnr", { length: 40 }),
  route: varchar("route", { length: 120 }),
  departureDate: date("departure_date"),
  arrivalDate: date("arrival_date"),
  serviceClass: varchar("service_class", { length: 40 }),
  carriage: varchar("carriage", { length: 20 }),
  seat: varchar("seat", { length: 20 }),
  status: varchar("status", { length: 24 }).notNull().default("ISSUED"),
  fareCurrency: varchar("fare_currency", { length: 10 }).notNull().default("SAR"),
  fareAmount: numeric("fare_amount", { precision: 18, scale: 2 }).notNull().default("0"),
  // PHASE 5 — additive, nullable: ticket details read from the ticket itself.
  trainNumber: varchar("train_number", { length: 20 }),
  departureTime: varchar("departure_time", { length: 5 }),
  arrivalTime: varchar("arrival_time", { length: 5 }),
  seatType: varchar("seat_type", { length: 24 }),
  vatAmount: numeric("vat_amount", { precision: 18, scale: 2 }),
  totalAmount: numeric("total_amount", { precision: 18, scale: 2 }),
  createdAt: timestamp("created_at").defaultNow().notNull()
}, (table) => [
  index("idx_hhr_tickets_booking_id").on(table.hhrBookingId),
  index("idx_hhr_tickets_passenger_id").on(table.hhrPassengerId)
]);
var hhrSourceDocuments = pgTable("hhr_source_documents", {
  id: serial("id").primaryKey(),
  hhrBookingId: integer("hhr_booking_id").references(() => hhrBookings.id, { onDelete: "cascade" }).notNull(),
  documentType: varchar("document_type", { length: 24 }).notNull(),
  // `fileName` is the safe display/download name; this keeps the exact browser-supplied filename.
  originalFileName: text("original_file_name"),
  fileName: varchar("file_name", { length: 255 }),
  uploadedBy: varchar("uploaded_by", { length: 120 }),
  pageCount: integer("page_count"),
  processingStatus: varchar("processing_status", { length: 24 }).notNull().default("UPLOADED"),
  mimeType: varchar("mime_type", { length: 120 }),
  fileSize: integer("file_size"),
  fileData: text("file_data"),
  checksum: varchar("checksum", { length: 64 }),
  source: varchar("source", { length: 24 }).notNull().default("IMPORT"),
  notes: text("notes"),
  createdAt: timestamp("created_at").defaultNow().notNull()
}, (table) => [
  index("idx_hhr_source_docs_booking_id").on(table.hhrBookingId)
]);
var hhrQrAssets = pgTable("hhr_qr_assets", {
  id: serial("id").primaryKey(),
  // Nullable since PHASE 3: a QR is extracted from a source document BEFORE any ticket exists.
  hhrTicketId: integer("hhr_ticket_id").references(() => hhrTickets.id, { onDelete: "cascade" }),
  // PHASE 3 — QR extraction (stored separately; immutable once written, enforced by DB trigger).
  hhrBookingId: integer("hhr_booking_id").references(() => hhrBookings.id, { onDelete: "cascade" }),
  sourceDocumentId: integer("source_document_id").references(() => hhrSourceDocuments.id, { onDelete: "cascade" }),
  qrOriginalImage: text("qr_original_image"),
  qrImageMime: varchar("qr_image_mime", { length: 60 }),
  qrImageSize: integer("qr_image_size"),
  qrImageChecksum: varchar("qr_image_checksum", { length: 64 }),
  qrRawPayload: text("qr_raw_payload"),
  qrPayloadB64: text("qr_payload_b64"),
  qrPayloadChecksum: varchar("qr_payload_checksum", { length: 64 }),
  qrPage: integer("qr_page"),
  qrIndex: integer("qr_index"),
  qrDecodeStatus: varchar("qr_decode_status", { length: 24 }),
  qrBbox: text("qr_bbox"),
  originalPayload: text("original_payload"),
  fileName: varchar("file_name", { length: 255 }),
  mimeType: varchar("mime_type", { length: 120 }),
  fileSize: integer("file_size"),
  fileData: text("file_data"),
  checksum: varchar("checksum", { length: 64 }),
  isOriginal: boolean("is_original").notNull().default(true),
  capturedAt: timestamp("captured_at"),
  createdAt: timestamp("created_at").defaultNow().notNull()
}, (table) => [
  // One record per (source document, page, QR position). NULL columns (legacy ticket-bound rows) never collide.
  uniqueIndex("hhr_qr_doc_page_idx").on(table.sourceDocumentId, table.qrPage, table.qrIndex),
  index("idx_hhr_qr_ticket_id").on(table.hhrTicketId),
  index("idx_hhr_qr_booking_id").on(table.hhrBookingId)
]);
var hhrOcrResults = pgTable("hhr_ocr_results", {
  id: serial("id").primaryKey(),
  hhrBookingId: integer("hhr_booking_id").references(() => hhrBookings.id, { onDelete: "cascade" }).notNull(),
  sourceDocumentId: integer("source_document_id").references(() => hhrSourceDocuments.id, { onDelete: "cascade" }).notNull(),
  page: integer("page").notNull(),
  pagesTotal: integer("pages_total").notNull().default(1),
  ocrStatus: varchar("ocr_status", { length: 16 }).notNull(),
  engine: varchar("engine", { length: 16 }).notNull(),
  lang: varchar("lang", { length: 16 }),
  rawText: text("raw_text"),
  rawJson: text("raw_json"),
  normalizedJson: text("normalized_json"),
  fieldsFound: integer("fields_found").notNull().default(0),
  meanConfidence: numeric("mean_confidence", { precision: 5, scale: 2 }),
  pageWidth: integer("page_width"),
  pageHeight: integer("page_height"),
  renderScale: numeric("render_scale", { precision: 8, scale: 3 }),
  durationMs: integer("duration_ms"),
  createdAt: timestamp("created_at").defaultNow().notNull()
}, (table) => [
  uniqueIndex("hhr_ocr_doc_page_idx").on(table.sourceDocumentId, table.page),
  index("idx_hhr_ocr_booking_id").on(table.hhrBookingId)
]);
var hhrReconciliations = pgTable("hhr_reconciliations", {
  id: serial("id").primaryKey(),
  // The HHR booking (booking code) the ticket is grouped under. May differ from the upload group.
  hhrBookingId: integer("hhr_booking_id").references(() => hhrBookings.id, { onDelete: "set null" }),
  sourceDocumentId: integer("source_document_id").notNull(),
  ocrResultId: integer("ocr_result_id").references(() => hhrOcrResults.id, { onDelete: "cascade" }).notNull(),
  page: integer("page").notNull(),
  // Normalized grouping/search values and the exact OCR/source strings coexist.
  bookingCode: varchar("booking_code", { length: 60 }),
  originalBookingCode: text("original_booking_code"),
  ticketNumber: varchar("ticket_number", { length: 60 }),
  originalTicketNumber: text("original_ticket_number"),
  ticketId: integer("ticket_id").references(() => hhrTickets.id, { onDelete: "set null" }),
  // Primary QR identity match. `qrAssetIds` below retains every QR found on the page.
  originalQrAssetId: integer("original_qr_asset_id").references(() => hhrQrAssets.id, { onDelete: "set null" }),
  passengerId: integer("passenger_id").references(() => hhrPassengers.id, { onDelete: "set null" }),
  status: varchar("status", { length: 20 }).notNull(),
  isDuplicate: boolean("is_duplicate").notNull().default(false),
  duplicateOfId: integer("duplicate_of_id"),
  createdBooking: boolean("created_booking").notNull().default(false),
  createdTicket: boolean("created_ticket").notNull().default(false),
  createdPassenger: boolean("created_passenger").notNull().default(false),
  qrState: varchar("qr_state", { length: 16 }).notNull(),
  qrAssetIds: integer("qr_asset_ids").array().notNull().default([]),
  qrChecksums: text("qr_checksums"),
  fileChecksum: varchar("file_checksum", { length: 64 }),
  seatKey: varchar("seat_key", { length: 200 }),
  paxKey: varchar("pax_key", { length: 240 }),
  signatureJson: text("signature_json"),
  checksJson: text("checks_json"),
  baseIssuesJson: text("base_issues_json"),
  dupIssuesJson: text("dup_issues_json"),
  evidenceJson: text("evidence_json"),
  issuesHash: varchar("issues_hash", { length: 40 }),
  evaluationCount: integer("evaluation_count").notNull().default(1),
  createdAt: timestamp("created_at").defaultNow().notNull(),
  updatedAt: timestamp("updated_at").defaultNow().notNull(),
  evaluatedAt: timestamp("evaluated_at").defaultNow().notNull()
}, (table) => [
  foreignKey({
    columns: [table.sourceDocumentId],
    foreignColumns: [hhrSourceDocuments.id],
    name: "hhr_recon_doc_fk"
  }).onDelete("cascade"),
  uniqueIndex("hhr_recon_doc_page_idx").on(table.sourceDocumentId, table.page),
  index("hhr_recon_ticket_number_idx").on(table.ticketNumber),
  index("hhr_recon_booking_idx").on(table.hhrBookingId),
  index("hhr_recon_ticket_id_idx").on(table.ticketId)
]);
var hhrReconciliationLog = pgTable("hhr_reconciliation_log", {
  id: serial("id").primaryKey(),
  reconciliationId: integer("reconciliation_id").notNull(),
  event: varchar("event", { length: 24 }).notNull(),
  fromStatus: varchar("from_status", { length: 20 }),
  toStatus: varchar("to_status", { length: 20 }),
  detail: text("detail"),
  createdAt: timestamp("created_at").defaultNow().notNull()
}, (table) => [
  foreignKey({
    columns: [table.reconciliationId],
    foreignColumns: [hhrReconciliations.id],
    name: "hhr_recon_log_fk"
  }).onDelete("cascade")
]);
var hhrScanLog = pgTable("hhr_scan_log", {
  id: serial("id").primaryKey(),
  ticketId: integer("ticket_id").references(() => hhrTickets.id, { onDelete: "set null" }),
  hhrBookingId: integer("hhr_booking_id").references(() => hhrBookings.id, { onDelete: "set null" }),
  passengerId: integer("passenger_id").references(() => hhrPassengers.id, { onDelete: "set null" }),
  qrAssetId: integer("qr_asset_id").references(() => hhrQrAssets.id, { onDelete: "set null" }),
  ticketNumber: varchar("ticket_number", { length: 60 }),
  bookingCode: varchar("booking_code", { length: 60 }),
  payloadRaw: text("payload_raw"),
  payloadChecksum: varchar("payload_checksum", { length: 64 }),
  matchedBy: varchar("matched_by", { length: 20 }),
  scanner: varchar("scanner", { length: 120 }).notNull(),
  gate: varchar("gate", { length: 120 }).notNull(),
  scanDate: date("scan_date").notNull(),
  scanAt: timestamp("scan_at").defaultNow().notNull(),
  travelDate: date("travel_date"),
  expectedRoute: varchar("expected_route", { length: 120 }),
  result: varchar("result", { length: 20 }).notNull(),
  duplicateOfScanId: integer("duplicate_of_scan_id"),
  detail: text("detail"),
  createdAt: timestamp("created_at").defaultNow().notNull()
}, (table) => [
  index("hhr_scan_log_ticket_idx").on(table.ticketId),
  index("hhr_scan_log_result_idx").on(table.result),
  index("hhr_scan_log_scan_at_idx").on(table.scanAt)
]);
var hhrAuditLog = pgTable("hhr_audit_log", {
  id: serial("id").primaryKey(),
  event: varchar("event", { length: 30 }).notNull(),
  entityType: varchar("entity_type", { length: 20 }),
  entityId: integer("entity_id"),
  bookingId: integer("booking_id").references(() => hhrBookings.id, { onDelete: "set null" }),
  passengerId: integer("passenger_id").references(() => hhrPassengers.id, { onDelete: "set null" }),
  ticketId: integer("ticket_id").references(() => hhrTickets.id, { onDelete: "set null" }),
  sourceDocumentId: integer("source_document_id").references(() => hhrSourceDocuments.id, { onDelete: "set null" }),
  bookingCode: varchar("booking_code", { length: 60 }),
  ticketNumber: varchar("ticket_number", { length: 60 }),
  passengerName: varchar("passenger_name", { length: 180 }),
  actor: varchar("actor", { length: 120 }).notNull(),
  gate: varchar("gate", { length: 120 }),
  result: varchar("result", { length: 24 }),
  detail: text("detail"),
  createdAt: timestamp("created_at").defaultNow().notNull()
}, (table) => [
  index("hhr_audit_log_event_idx").on(table.event),
  index("hhr_audit_log_created_idx").on(table.createdAt)
]);

// src/db/index.ts
function resolvePoolConfig() {
  const base = {
    max: 10,
    connectionTimeoutMillis: 3e4,
    idleTimeoutMillis: 3e4
  };
  if (process.env.SQL_HOST) {
    return {
      ...base,
      host: process.env.SQL_HOST,
      user: process.env.SQL_USER,
      password: process.env.SQL_PASSWORD,
      database: process.env.SQL_DB_NAME
    };
  }
  if (process.env.DATABASE_URL) {
    return {
      ...base,
      connectionString: process.env.DATABASE_URL
    };
  }
  throw new Error("Database configuration missing: set SQL_HOST or DATABASE_URL.");
}
var createPool = () => {
  if (!global._postgresPool) {
    global._postgresPool = new Pool(resolvePoolConfig());
    global._postgresPool.on("error", (err) => {
      console.error("Unexpected error on idle SQL pool client:", err);
    });
  }
  return global._postgresPool;
};
var pool = createPool();
var db = drizzle(pool, { schema: schema_exports });

// src/server/api.ts
import { and as and6, count, desc as desc6, eq as eq10, ilike, inArray as inArray7, or as or2, sql as sql10 } from "drizzle-orm";

// src/lib/finance.ts
import { asc, desc, eq, sql } from "drizzle-orm";
import { createHash } from "node:crypto";

// src/lib/calc.ts
var SERVICE_KEYS = [
  "Visa",
  "Hotel",
  "Ticket",
  "Haramain",
  "Vehicle",
  "LA / City Tour",
  "LA B2B"
];
function visaArmadaPerPax(fullGroup, pax, chargeSeat, hppVisaOnly) {
  if (pax <= 0) return 0;
  const emptySeats = Math.max(0, fullGroup - pax);
  const emptySeatChargeTotal = emptySeats * chargeSeat;
  const chargePerPax = emptySeatChargeTotal / pax;
  return chargePerPax + hppVisaOnly;
}
function addDays(dateStr, days) {
  try {
    const d = /* @__PURE__ */ new Date(`${dateStr}T12:00:00`);
    d.setDate(d.getDate() + days);
    return d.toISOString().slice(0, 10);
  } catch {
    return dateStr;
  }
}
var SERVICE_FORMULAS = {
  Visa: {
    label: "Visa",
    formulaText: "Pax \xD7 Rate (Atau All-In Armada Formula)",
    quantityFields: [{ key: "pax", label: "Jumlah Pax", unit: "pax", min: 1, step: 1 }],
    sellLabel: "Harga Jual / Pax",
    costLabel: "HPP Dasar / Pax",
    compute: (q, sellRate, costRate) => ({
      sell: (q.pax || 0) * sellRate,
      hpp: (q.pax || 0) * costRate
    })
  },
  Hotel: {
    label: "Hotel",
    formulaText: "Jumlah Kamar \xD7 Jumlah Malam \xD7 Rate / Kamar / Malam",
    quantityFields: [
      { key: "rooms", label: "Jumlah Kamar", unit: "kamar", min: 1, step: 1 },
      { key: "nights", label: "Jumlah Malam", unit: "malam", min: 1, step: 1 }
    ],
    sellLabel: "Harga Jual / Kamar / Malam",
    costLabel: "HPP / Kamar / Malam",
    compute: (q, sellRate, costRate) => {
      const multiplier = (q.rooms || 0) * (q.nights || 0);
      return { sell: multiplier * sellRate, hpp: multiplier * costRate };
    }
  },
  Ticket: {
    label: "Tiket Pesawat",
    formulaText: "Jumlah Penumpang (Pax) \xD7 Rate / Pax",
    quantityFields: [{ key: "pax", label: "Jumlah Pax", unit: "pax", min: 1, step: 1 }],
    sellLabel: "Harga Jual Tiket / Pax",
    costLabel: "HPP Tiket / Pax",
    compute: (q, sellRate, costRate) => ({
      sell: (q.pax || 0) * sellRate,
      hpp: (q.pax || 0) * costRate
    })
  },
  Haramain: {
    label: "Haramain (HHR)",
    formulaText: "Jumlah Penumpang (Pax) \xD7 Rate Tiket HHR",
    quantityFields: [{ key: "pax", label: "Jumlah Pax", unit: "pax", min: 1, step: 1 }],
    sellLabel: "Harga Jual HHR / Pax",
    costLabel: "HPP Tiket HHR / Pax",
    compute: (q, sellRate, costRate) => ({
      sell: (q.pax || 0) * sellRate,
      hpp: (q.pax || 0) * costRate
    })
  },
  Vehicle: {
    label: "Vehicle / Armada",
    formulaText: "Jumlah Unit \xD7 Jumlah Hari \xD7 Rate / Unit / Hari",
    quantityFields: [
      { key: "units", label: "Jumlah Unit Armada", unit: "unit", min: 1, step: 1 },
      { key: "days", label: "Jumlah Hari Sewa", unit: "hari", min: 1, step: 1 }
    ],
    sellLabel: "Harga Jual / Unit / Hari",
    costLabel: "HPP / Unit / Hari",
    compute: (q, sellRate, costRate) => {
      const units = q.units !== void 0 ? q.units : q.qty || 0;
      const multiplier = (units || 0) * (q.days || 0);
      return { sell: multiplier * sellRate, hpp: multiplier * costRate };
    }
  },
  "LA / City Tour": {
    label: "LA / City Tour",
    formulaText: "Jumlah Pax \xD7 Jumlah Hari \xD7 Rate / Pax / Hari",
    quantityFields: [
      { key: "pax", label: "Jumlah Pax", unit: "pax", min: 1, step: 1 },
      { key: "days", label: "Jumlah Hari Tour", unit: "hari", min: 1, step: 1 }
    ],
    sellLabel: "Harga Jual Tour / Pax / Hari",
    costLabel: "HPP Tour / Pax / Hari",
    compute: (q, sellRate, costRate) => {
      const days = q.days !== void 0 ? q.days : 1;
      const multiplier = (q.pax || 0) * days;
      return { sell: multiplier * sellRate, hpp: multiplier * costRate };
    }
  },
  "LA B2B": {
    label: "LA B2B (Land Arrangement)",
    formulaText: "Akumulasi Komponen Terpadu (Hotel + Armada + Visa + Kereta + Handling)",
    quantityFields: [
      { key: "pax", label: "Jumlah Pax", unit: "pax", min: 1, step: 1 },
      { key: "days", label: "Jumlah Hari Program", unit: "hari", min: 1, step: 1 }
    ],
    sellLabel: "Harga Paket LA / Pax",
    costLabel: "HPP Paket LA / Pax",
    compute: (q, sellRate, costRate) => {
      const pax = q.pax || 0;
      return { sell: pax * sellRate, hpp: pax * costRate };
    }
  }
};
function isServiceKey(value) {
  return SERVICE_KEYS.includes(value);
}
function computeHotelRoomItems(items, defaultNights = 1) {
  let sell = 0;
  let hpp = 0;
  let totalRooms = 0;
  for (const item of items) {
    const rooms = Number(item.rooms) || 0;
    const nights = Number(item.nights) > 0 ? Number(item.nights) : defaultNights;
    const sRate = Number(item.sellRate) || 0;
    const cRate = Number(item.costRate) || 0;
    sell += rooms * nights * sRate;
    hpp += rooms * nights * cRate;
    totalRooms += rooms;
  }
  return { sell, hpp, totalRooms };
}
var LA_COMPONENT_TYPE_LABELS = {
  hotel_makkah: "Hotel Makkah",
  hotel_madinah: "Hotel Madinah",
  vehicle: "Armada / Transport Bus",
  visa: "Visa Umrah",
  haramain: "Kereta Cepat Haramain (HHR)",
  handling_mutawwif: "Handling & Mutawwif",
  catering: "Katering / Makanan",
  other: "Komponen Kustom"
};
function computeLaComponents(items, totalPax = 1) {
  let totalSell = 0;
  let totalHpp = 0;
  for (const item of items) {
    const qty = Number(item.quantity) || 0;
    const mult = Number(item.daysOrNights) > 0 ? Number(item.daysOrNights) : 1;
    const sRate = Number(item.sellRate) || 0;
    const cRate = Number(item.costRate) || 0;
    const subSell = Number((qty * mult * sRate).toFixed(2));
    const subCost = Number((qty * mult * cRate).toFixed(2));
    item.subtotalSell = subSell;
    item.subtotalCost = subCost;
    totalSell += subSell;
    totalHpp += subCost;
  }
  totalSell = Number(totalSell.toFixed(2));
  totalHpp = Number(totalHpp.toFixed(2));
  const totalProfit = Number((totalSell - totalHpp).toFixed(2));
  const pax = Math.max(1, totalPax);
  const sellPerPax = Number((totalSell / pax).toFixed(2));
  const hppPerPax = Number((totalHpp / pax).toFixed(2));
  return {
    totalSell,
    totalHpp,
    totalProfit,
    sellPerPax,
    hppPerPax,
    discrepancy: 0
  };
}
function detectLaDoubleBookings(components, existingBookings, currentBookingId) {
  const conflicts = [];
  for (const comp of components) {
    if (!comp.name || comp.name.trim().length < 2) continue;
    const compStart = comp.startDate;
    const compEnd = comp.endDate || compStart;
    if (!compStart) continue;
    for (const b of existingBookings) {
      if (currentBookingId && b.id === currentBookingId) continue;
      if (b.status === "Cancelled" || b.status === "Dibatalkan") continue;
      let bDetails = null;
      try {
        if (b.serviceDetails) bDetails = JSON.parse(b.serviceDetails);
      } catch {
        bDetails = null;
      }
      if (comp.type === "hotel_makkah" || comp.type === "hotel_madinah") {
        const compHotelClean = comp.name.toLowerCase().replace(/hotel|makkah|madinah/gi, "").trim();
        if (b.service === "Hotel" || bDetails?.hotelName) {
          const bHotel = (bDetails?.hotelName || b.description || "").toLowerCase().replace(/hotel|makkah|madinah/gi, "").trim();
          const bStart = b.invoiceDate;
          const bNights = bDetails?.quantities?.nights || 1;
          const bEnd = addDays(bStart, bNights);
          const datesOverlap = compStart < bEnd && (compEnd || compStart) > bStart;
          const nameMatches = compHotelClean.length > 2 && (bHotel.includes(compHotelClean) || compHotelClean.includes(bHotel));
          if (datesOverlap && nameMatches) {
            conflicts.push({
              componentId: comp.id,
              componentType: comp.type,
              componentName: comp.name,
              conflictBookingId: b.id,
              conflictBookingRef: b.reference,
              conflictService: b.service,
              conflictDates: `${bStart} s/d ${bEnd}`,
              message: `Potensi overlap kamar ${comp.name} pada periode ${compStart} - ${compEnd} dengan booking ${b.reference} (${bStart} s/d ${bEnd}).`
            });
          }
        }
        if (bDetails?.laComponents && Array.isArray(bDetails.laComponents)) {
          for (const otherComp of bDetails.laComponents) {
            if (otherComp.type === "hotel_makkah" || otherComp.type === "hotel_madinah") {
              const otherHotelClean = (otherComp.name || "").toLowerCase().replace(/hotel|makkah|madinah/gi, "").trim();
              const otherStart = otherComp.startDate || b.invoiceDate;
              const otherEnd = otherComp.endDate || addDays(otherStart, otherComp.daysOrNights || 1);
              const datesOverlap = compStart < otherEnd && (compEnd || compStart) > otherStart;
              const nameMatches = compHotelClean.length > 2 && (otherHotelClean.includes(compHotelClean) || compHotelClean.includes(otherHotelClean));
              if (datesOverlap && nameMatches) {
                conflicts.push({
                  componentId: comp.id,
                  componentType: comp.type,
                  componentName: comp.name,
                  conflictBookingId: b.id,
                  conflictBookingRef: b.reference,
                  conflictService: "LA B2B",
                  conflictDates: `${otherStart} s/d ${otherEnd}`,
                  message: `Kamar ${comp.name} pada tanggal ${compStart} - ${compEnd} bertabrakan dengan komponen di ${b.reference}.`
                });
              }
            }
          }
        }
      }
      if (comp.type === "vehicle") {
        const compRouteClean = (comp.route || comp.name).toLowerCase().replace(/bus|armada|sewa/gi, "").trim();
        if (b.service === "Vehicle" || bDetails?.armadaRoute) {
          const bRoute = (bDetails?.armadaRoute || b.description || "").toLowerCase().replace(/bus|armada|sewa/gi, "").trim();
          const bStart = b.invoiceDate;
          const bDays = bDetails?.quantities?.days || 1;
          const bEnd = addDays(bStart, bDays);
          const datesOverlap = compStart <= bEnd && (compEnd || compStart) >= bStart;
          const routeMatches = compRouteClean.length > 3 && (bRoute.includes(compRouteClean) || compRouteClean.includes(bRoute));
          if (datesOverlap && routeMatches && comp.confirmationCode && b.reference.includes(comp.confirmationCode)) {
            conflicts.push({
              componentId: comp.id,
              componentType: comp.type,
              componentName: comp.name,
              conflictBookingId: b.id,
              conflictBookingRef: b.reference,
              conflictService: b.service,
              conflictDates: `${bStart} s/d ${bEnd}`,
              message: `Unit armada rute ${comp.name} bentrok tanggal di booking ${b.reference}.`
            });
          }
        }
      }
      if (comp.confirmationCode && comp.confirmationCode.trim().length >= 4) {
        const code = comp.confirmationCode.trim().toLowerCase();
        if (b.reference.toLowerCase() === code || bDetails && JSON.stringify(bDetails).toLowerCase().includes(code)) {
          conflicts.push({
            componentId: comp.id,
            componentType: comp.type,
            componentName: comp.name,
            conflictBookingId: b.id,
            conflictBookingRef: b.reference,
            conflictService: b.service,
            conflictDates: b.invoiceDate,
            message: `Nomor konfirmasi / voucher "${comp.confirmationCode}" sudah terpakai di booking ${b.reference}.`
          });
        }
      }
    }
  }
  return conflicts;
}
var DEFAULT_MANUAL_KURS = {
  SAR: 4250,
  USD: 16250,
  IDR: 1
};
function getDefaultManualRate(currency) {
  const cur = String(currency || "SAR").toUpperCase();
  return DEFAULT_MANUAL_KURS[cur] || (cur === "IDR" ? 1 : 4250);
}
function computeTenorSchedule(arg1, arg2, arg3, arg4, arg5, arg6) {
  let totalSellOriginal = 0;
  let manualRate = 0;
  let currency = "SAR";
  let tenorType = "3_TERMIN";
  let invoiceDate = (/* @__PURE__ */ new Date()).toISOString().slice(0, 10);
  let customMilestones = void 0;
  if (typeof arg1 === "object" && arg1 !== null) {
    totalSellOriginal = arg1.totalOriginal ?? arg1.totalSellOriginal ?? 0;
    manualRate = arg1.manualExchangeRate ?? arg1.manualRate ?? 0;
    currency = arg1.currency || "SAR";
    tenorType = arg1.type || arg1.tenorType || "3_TERMIN";
    invoiceDate = arg1.startDate || arg1.invoiceDate || (/* @__PURE__ */ new Date()).toISOString().slice(0, 10);
    customMilestones = arg1.customMilestones;
  } else {
    totalSellOriginal = Number(arg1) || 0;
    manualRate = Number(arg2) || 0;
    currency = String(arg3 || "SAR");
    tenorType = arg4 || "3_TERMIN";
    invoiceDate = arg5 || (/* @__PURE__ */ new Date()).toISOString().slice(0, 10);
    customMilestones = arg6;
  }
  let normalizedType = "3_TERMIN";
  if (tenorType === "FULL" || tenorType === "1x") normalizedType = "FULL";
  else if (tenorType === "2_TERMIN" || tenorType === "2x") normalizedType = "2_TERMIN";
  else if (tenorType === "3_TERMIN" || tenorType === "3x") normalizedType = "3_TERMIN";
  else if (tenorType === "4_TERMIN" || tenorType === "4x") normalizedType = "4_TERMIN";
  else if (tenorType === "CUSTOM" || tenorType === "custom") normalizedType = "CUSTOM";
  const cur = String(currency || "SAR").toUpperCase();
  const rate = Number(manualRate) > 0 ? Number(manualRate) : getDefaultManualRate(cur);
  const totalSell = Math.max(0, Number(totalSellOriginal) || 0);
  const totalIdr = Math.round(totalSell * rate);
  let pcts = [];
  if (normalizedType === "FULL") {
    pcts = [{ name: "Pelunasan Penuh (100%)", pct: 100, dayOffset: 0 }];
  } else if (normalizedType === "2_TERMIN") {
    pcts = [
      { name: "Termin 1 (Uang Muka / DP 50%)", pct: 50, dayOffset: 0 },
      { name: "Termin 2 (Pelunasan 50%)", pct: 50, dayOffset: 14 }
    ];
  } else if (normalizedType === "4_TERMIN") {
    pcts = [
      { name: "Termin 1 (DP 25%)", pct: 25, dayOffset: 0 },
      { name: "Termin 2 (Cicilan 25%)", pct: 25, dayOffset: 15 },
      { name: "Termin 3 (Cicilan 25%)", pct: 25, dayOffset: 30 },
      { name: "Termin 4 (Pelunasan 25%)", pct: 25, dayOffset: 45 }
    ];
  } else if (normalizedType === "CUSTOM" && customMilestones && customMilestones.length > 0) {
    let runningSum = 0;
    const count2 = customMilestones.length;
    const milestones2 = customMilestones.map((m, idx) => {
      const isLast = idx === count2 - 1;
      const pct = Number(m.percentage) || 100 / count2;
      let amountOrig = Number((totalSell * (pct / 100)).toFixed(2));
      if (isLast) {
        amountOrig = Number(Math.max(0, totalSell - runningSum).toFixed(2));
      } else {
        runningSum += amountOrig;
      }
      const amountIdr = Math.round(amountOrig * rate);
      return {
        termin: idx + 1,
        name: m.name ? String(m.name).trim() : idx === 0 ? "Termin 1 (DP)" : isLast ? `Termin ${idx + 1} (Pelunasan)` : `Termin ${idx + 1}`,
        dueDate: m.dueDate ? String(m.dueDate).slice(0, 10) : addDays(invoiceDate, idx * 14),
        percentage: Number(pct.toFixed(1)),
        amountOriginal: amountOrig,
        manualRate: rate,
        amountBaseIdr: amountIdr,
        notes: m.notes ? String(m.notes) : void 0
      };
    });
    return {
      tenorType: "CUSTOM",
      tenorCount: milestones2.length,
      manualExchangeRate: rate,
      originalCurrency: cur,
      totalSellOriginal: totalSell,
      totalSellIdr: totalIdr,
      milestones: milestones2
    };
  } else {
    pcts = [
      { name: "Termin 1 (DP 30%)", pct: 30, dayOffset: 0 },
      { name: "Termin 2 (Cicilan Tahap 2 40%)", pct: 40, dayOffset: 15 },
      { name: "Termin 3 (Pelunasan Akhir 30%)", pct: 30, dayOffset: 30 }
    ];
  }
  let runningOrig = 0;
  const milestones = pcts.map((p, idx) => {
    const isLast = idx === pcts.length - 1;
    let amountOrig = Number((totalSell * (p.pct / 100)).toFixed(2));
    if (isLast) {
      amountOrig = Number(Math.max(0, totalSell - runningOrig).toFixed(2));
    } else {
      runningOrig += amountOrig;
    }
    const amountIdr = Math.round(amountOrig * rate);
    return {
      termin: idx + 1,
      name: p.name,
      dueDate: addDays(invoiceDate, p.dayOffset),
      percentage: p.pct,
      amountOriginal: amountOrig,
      manualRate: rate,
      amountBaseIdr: amountIdr
    };
  });
  return {
    tenorType: normalizedType,
    tenorCount: milestones.length,
    manualExchangeRate: rate,
    originalCurrency: cur,
    totalSellOriginal: totalSell,
    totalSellIdr: totalIdr,
    milestones
  };
}
function extractPaymentTenorFromBooking(booking) {
  if (!booking) return null;
  if (booking.serviceDetails) {
    try {
      const parsed = JSON.parse(booking.serviceDetails);
      if (parsed && typeof parsed === "object" && parsed.paymentTenor) {
        return parsed.paymentTenor;
      }
    } catch {
    }
  }
  const sellNum = Number(booking.sell) || 0;
  if (sellNum <= 0) return null;
  const cur = String(booking.clientCurrency || booking.currency || "SAR").toUpperCase();
  const rate = getDefaultManualRate(cur);
  return computeTenorSchedule(sellNum, rate, cur, "3_TERMIN", booking.invoiceDate || (/* @__PURE__ */ new Date()).toISOString().slice(0, 10));
}
var DEFAULT_VISA_PRODUCTS = [
  "Visa Group",
  "Visa + Armada",
  "Visa Only",
  "Visa Multiple",
  "Visa Stay"
];
var DEFAULT_FULL_GROUP = 35;
var DEFAULT_CHARGE_SEAT = 25;
var DEFAULT_HPP_VISA_ONLY = 133;
function safeNum(v) {
  const n2 = Number(v || 0);
  return Number.isFinite(n2) ? n2 : 0;
}
function formatMoney(v, currency = "IDR") {
  const n2 = safeNum(v);
  return `${currency} ${n2.toLocaleString("en-US", {
    minimumFractionDigits: 0,
    maximumFractionDigits: 2
  })}`;
}
function evaluateVendorPayoutGuard(params) {
  const sellCur = (params.sellCurrency || "SAR").toUpperCase();
  const costCur = (params.costCurrency || "SAR").toUpperCase();
  const payoutCur = (params.payoutCurrency || costCur).toUpperCase();
  const sameCurrency = sellCur === costCur && payoutCur === costCur && params.bookingPayments.every((p) => String(p.currency || sellCur).toUpperCase() === costCur);
  const toBaseIdr = (p) => {
    const explicitBase = safeNum(p.baseAmount);
    if (explicitBase !== 0) return explicitBase;
    const rate = safeNum(p.actualRate) || (String(p.currency || "").toUpperCase() === "IDR" ? 1 : getDefaultManualRate(String(p.currency || "SAR")));
    return safeNum(p.amount) * rate;
  };
  const inRows = params.bookingPayments.filter((p) => String(p.direction || "").toLowerCase() === "in");
  const outRows = params.bookingPayments.filter((p) => String(p.direction || "").toLowerCase() === "out");
  const approvedInRows = inRows.filter((p) => (p.approvalStatus || "APPROVED") !== "PENDING_APPROVAL");
  const pendingInRows = inRows.filter((p) => p.approvalStatus === "PENDING_APPROVAL");
  const unitLabel = sameCurrency ? costCur : "IDR";
  const approvedIn = sameCurrency ? approvedInRows.reduce((s, p) => s + safeNum(p.amount), 0) : approvedInRows.reduce((s, p) => s + toBaseIdr(p), 0);
  const pendingIn = sameCurrency ? pendingInRows.reduce((s, p) => s + safeNum(p.amount), 0) : pendingInRows.reduce((s, p) => s + toBaseIdr(p), 0);
  const existingOut = sameCurrency ? outRows.reduce((s, p) => s + safeNum(p.amount), 0) : outRows.reduce((s, p) => s + toBaseIdr(p), 0);
  const payoutNormalized = sameCurrency ? Math.max(0, safeNum(params.payoutAmount)) : Math.max(0, safeNum(params.payoutAmount) * (safeNum(params.payoutRate) || (payoutCur === "IDR" ? 1 : getDefaultManualRate(payoutCur))));
  const projectedOut = existingOut + payoutNormalized;
  const availableBalance = Math.max(0, approvedIn - existingOut);
  const tolerance = sameCurrency ? 1e-3 : 1;
  if (approvedIn <= 0) {
    const reason = pendingIn > 0 ? `Pemasukan dari client (${formatMoney(pendingIn, unitLabel)}) masih berstatus PENDING_APPROVAL dan menunggu persetujuan Finance.` : `Belum ada pemasukan tervalidasi dari client untuk booking ini. Pengeluaran vendor (${costCur}) harus menunggu dana masuk (${unitLabel}).`;
    return {
      allowed: false,
      mode: sameCurrency ? "SAME_CURRENCY" : "BASE_IDR",
      unitLabel,
      approvedIn,
      pendingIn,
      existingOut,
      projectedOut,
      availableBalance,
      reason
    };
  }
  if (projectedOut > approvedIn + tolerance) {
    const scopeNote = sameCurrency ? `dalam mata uang asal (${costCur})` : `dalam ekuivalen IDR (lintas mata uang ${sellCur}/${payoutCur} \u2192 ${costCur})`;
    return {
      allowed: false,
      mode: sameCurrency ? "SAME_CURRENCY" : "BASE_IDR",
      unitLabel,
      approvedIn,
      pendingIn,
      existingOut,
      projectedOut,
      availableBalance,
      reason: `Pengeluaran vendor (${formatMoney(projectedOut, unitLabel)}) tidak boleh melebihi pemasukan client tervalidasi (${formatMoney(approvedIn, unitLabel)}) ${scopeNote}.`
    };
  }
  return {
    allowed: true,
    mode: sameCurrency ? "SAME_CURRENCY" : "BASE_IDR",
    unitLabel,
    approvedIn,
    pendingIn,
    existingOut,
    projectedOut,
    availableBalance,
    reason: null
  };
}
function resolveBookingOriginCurrency(booking, direction) {
  if (!booking) return "SAR";
  const raw = direction === "in" ? booking.clientCurrency || booking.currency : booking.vendorCurrency || booking.currency;
  return String(raw || "SAR").toUpperCase();
}
function resolveBookingOriginRate(booking, direction) {
  const originCur = resolveBookingOriginCurrency(booking, direction);
  if (originCur === "IDR") return 1;
  if (booking?.serviceDetails) {
    try {
      const details = JSON.parse(booking.serviceDetails);
      const sellCur = resolveBookingOriginCurrency(booking, "in");
      const costCur = resolveBookingOriginCurrency(booking, "out");
      if (direction === "in") {
        const mRate = Number(details?.manualExchangeRate);
        if (Number.isFinite(mRate) && mRate > 0) return mRate;
        const tRate = Number(details?.paymentTenor?.manualExchangeRate);
        if (Number.isFinite(tRate) && tRate > 0) return tRate;
      } else {
        const vRate = Number(details?.vendorExchangeRate);
        if (Number.isFinite(vRate) && vRate > 0) return vRate;
        if (sellCur === costCur) {
          const mRate = Number(details?.manualExchangeRate);
          if (Number.isFinite(mRate) && mRate > 0) return mRate;
          const tRate = Number(details?.paymentTenor?.manualExchangeRate);
          if (Number.isFinite(tRate) && tRate > 0) return tRate;
        }
      }
    } catch {
    }
  }
  return getDefaultManualRate(originCur);
}
function isBookingCancelled(booking) {
  const s = String(booking?.status || "").trim().toLowerCase();
  return s === "cancelled" || s === "canceled" || s === "dibatalkan";
}
function isPaymentVoided(payment) {
  return String(payment?.approvalStatus || "").trim().toUpperCase() === "VOIDED";
}
function isPaymentReversal(payment) {
  if (!payment) return false;
  return String(payment.approvalStatus || "").trim().toUpperCase() === "REVERSAL" || safeNum(payment.amount) < 0;
}
function isPaymentVoidedOrReversal(payment) {
  return isPaymentVoided(payment) || isPaymentReversal(payment);
}
function convertPaymentToOriginCurrency(payment, originCurrency, fallbackOriginRate, totalBill) {
  const payCur = String(payment.currency || originCurrency || "IDR").toUpperCase();
  const origCur = String(originCurrency || payment.originCurrency || payCur || "SAR").toUpperCase();
  const rawPayAmt = safeNum(payment.amount);
  const rawBaseAmt = safeNum(payment.baseAmount);
  const sign = rawPayAmt < 0 || rawBaseAmt < 0 ? -1 : 1;
  const absPayAmt = Math.abs(rawPayAmt);
  const txRate = payCur === "IDR" ? 1 : safeNum(payment.actualRate) > 0 ? safeNum(payment.actualRate) : getDefaultManualRate(payCur);
  const absExplicitBase = Math.abs(rawBaseAmt);
  const absBaseIdr = absExplicitBase > 0 ? Math.round(absExplicitBase * 100) / 100 : Math.round(absPayAmt * txRate * 100) / 100;
  const isCrossCurrency = payCur !== origCur;
  const storedOrigMatches = !payment.originCurrency || String(payment.originCurrency).toUpperCase() === origCur;
  let originRate;
  if (origCur === "IDR") {
    originRate = 1;
  } else if (!isCrossCurrency) {
    originRate = txRate;
  } else if (storedOrigMatches && safeNum(payment.originRate) > 0) {
    originRate = safeNum(payment.originRate);
  } else if (safeNum(fallbackOriginRate) > 0) {
    originRate = safeNum(fallbackOriginRate);
  } else {
    originRate = getDefaultManualRate(origCur);
  }
  let absConvertedAmount;
  if (!isCrossCurrency) {
    absConvertedAmount = Math.round(absPayAmt * 100) / 100;
  } else if (storedOrigMatches && Math.abs(safeNum(payment.originAmount)) > 0) {
    absConvertedAmount = Math.round(Math.abs(safeNum(payment.originAmount)) * 100) / 100;
  } else if (origCur === "IDR") {
    absConvertedAmount = Math.round(absBaseIdr * 100) / 100;
  } else {
    absConvertedAmount = originRate > 0 ? Math.round(absBaseIdr / originRate * 100) / 100 : Math.round(absPayAmt * 100) / 100;
  }
  const payAmt = sign * absPayAmt;
  const baseIdr = sign * absBaseIdr;
  const convertedAmount = sign * absConvertedAmount;
  const bill = safeNum(totalBill);
  const percentageOfTotal = bill > 0 ? Math.round(convertedAmount / bill * 1e3) / 10 : 0;
  return {
    paymentCurrency: payCur,
    paymentAmount: payAmt,
    transactionRate: txRate,
    baseIdr,
    originCurrency: origCur,
    originRate,
    convertedAmount,
    isCrossCurrency,
    percentageOfTotal
  };
}
function computeBookingSideProgress(booking, payments2, direction) {
  const originCurrency = resolveBookingOriginCurrency(booking, direction);
  const originRateFallback = resolveBookingOriginRate(booking, direction);
  const totalBill = isBookingCancelled(booking) ? 0 : Math.max(0, safeNum(direction === "in" ? booking.sell : booking.hpp));
  const relevant = (payments2 || []).filter((p) => {
    const dirMatch = String(p.direction || "").toLowerCase() === direction;
    if (!dirMatch) return false;
    if (booking.id != null && p.bookingId != null) {
      return Number(p.bookingId) === Number(booking.id);
    }
    return true;
  });
  const items = relevant.map((payment) => ({
    payment,
    conversion: convertPaymentToOriginCurrency(payment, originCurrency, originRateFallback, totalBill)
  }));
  const paidOriginal = Math.round(items.reduce((sum, x) => sum + x.conversion.convertedAmount, 0) * 100) / 100;
  const paidIdr = Math.round(items.reduce((sum, x) => sum + x.conversion.baseIdr, 0) * 100) / 100;
  const remainingOriginal = Math.max(0, Math.round((totalBill - paidOriginal) * 100) / 100);
  const rawPercentage = totalBill > 0 ? Math.round(paidOriginal / totalBill * 1e3) / 10 : 0;
  const percentage = Math.min(100, Math.max(0, rawPercentage));
  const isPaid = totalBill > 0 && paidOriginal >= totalBill - 0.01;
  const isPartial = !isPaid && paidOriginal > 0;
  const status = isPaid ? "Paid" : isPartial ? "Partial" : "Unpaid";
  return {
    direction,
    originCurrency,
    originRateFallback,
    totalBill,
    paidOriginal,
    paidIdr,
    remainingOriginal,
    rawPercentage,
    percentage,
    status,
    isPaid,
    isPartial,
    items
  };
}

// src/lib/invoice.ts
var DEFAULT_INVOICE_TERMS = [
  "Pembayaran DP minimal sesuai ketentuan termin yang disepakati.",
  "Pelunasan paling lambat H-15 sebelum tanggal keberangkatan / check-in.",
  "Deposit Non-refundable apabila terjadi pembatalan sepihak setelah konfirmasi.",
  "Pembayaran USD & SAR mengikuti nilai tukar / kurs acuan kontrak yang berlaku.",
  "Perubahan jadwal atau peserta mengikuti ketersediaan dan ketentuan vendor."
].join("\n");
var DEFAULT_IMPORTANT_NOTICE = "DOKUMEN PENAGIHAN RESMI \u2014 MOHON CANTUMKAN NOMOR REFERENSI BOOKING PADA BERITA TRANSFER";
var DEFAULT_PRODUCT_DETAIL = "Rincian layanan sesuai spesifikasi kontrak booking yang tertera pada tabel di atas.";
var UNITS = ["", "satu", "dua", "tiga", "empat", "lima", "enam", "tujuh", "delapan", "sembilan"];
function threeDigits(n2) {
  const ratus = Math.floor(n2 / 100);
  const puluh = Math.floor(n2 % 100 / 10);
  const satu = n2 % 10;
  const parts = [];
  if (ratus) parts.push(ratus === 1 ? "seratus" : `${UNITS[ratus]} ratus`);
  if (puluh === 1) parts.push(satu === 0 ? "sepuluh" : satu === 1 ? "sebelas" : `${UNITS[satu]} belas`);
  else {
    if (puluh) parts.push(`${UNITS[puluh]} puluh`);
    if (satu) parts.push(UNITS[satu]);
  }
  return parts.join(" ");
}
function terbilangId(amount, currency = "IDR") {
  const cur = String(currency || "IDR").toUpperCase();
  const n2 = Math.round(Math.abs(Number(amount) || 0));
  if (!n2) return cur === "USD" ? "Nol Dolar Amerika" : cur === "SAR" ? "Nol Riyal" : "Nol Rupiah";
  const scales = ["", "ribu", "juta", "miliar", "triliun"];
  const chunks = [];
  let rest = n2;
  let scale = 0;
  while (rest > 0 && scale < scales.length) {
    const group = rest % 1e3;
    if (group) {
      let words = threeDigits(group);
      if (scale === 1 && group === 1) words = "seribu";
      else if (scales[scale]) words = `${words} ${scales[scale]}`;
      chunks.unshift(words);
    }
    rest = Math.floor(rest / 1e3);
    scale += 1;
  }
  const unit = cur === "USD" ? "Dolar Amerika" : cur === "SAR" ? "Riyal" : "Rupiah";
  const text2 = chunks.join(" ").replace(/\s+/g, " ").trim();
  return `${text2.charAt(0).toUpperCase()}${text2.slice(1)} ${unit}`;
}
function nightsBetween(checkIn, checkOut) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(checkIn) || !/^\d{4}-\d{2}-\d{2}$/.test(checkOut)) return 0;
  const a = (/* @__PURE__ */ new Date(`${checkIn}T12:00:00`)).getTime();
  const b = (/* @__PURE__ */ new Date(`${checkOut}T12:00:00`)).getTime();
  const days = Math.round((b - a) / 864e5);
  return days > 0 ? days : 0;
}
function computeLine(item) {
  const quantity = Math.max(0, Number(item.quantity) || 0);
  const day2 = Math.max(0, Number(item.day) || 0);
  const price = Math.max(0, Number(item.price) || 0);
  const discount = Math.min(100, Math.max(0, Number(item.discount) || 0));
  const multiplier = (day2 || 1) * quantity;
  const lineTotal = Math.round(multiplier * price * (1 - discount / 100) * 100) / 100;
  return {
    itemNo: String(item.itemNo || "").trim().slice(0, 40),
    description: String(item.description || "").trim().slice(0, 240),
    quantity,
    unit: String(item.unit || "").trim().slice(0, 40),
    checkIn: /^\d{4}-\d{2}-\d{2}$/.test(String(item.checkIn || "")) ? String(item.checkIn) : "",
    checkOut: /^\d{4}-\d{2}-\d{2}$/.test(String(item.checkOut || "")) ? String(item.checkOut) : "",
    day: day2,
    price,
    discount,
    lineTotal
  };
}
function normalizeInvoiceCurrency(rawCurrency) {
  const upper = String(rawCurrency || "SAR").toUpperCase();
  if (upper === "USD") return "USD";
  if (upper === "IDR") return "IDR";
  return "SAR";
}
function computeInvoiceTotals(lines, fxPair, fxRate, deposit) {
  const subtotal = Math.round(lines.reduce((sum, line) => sum + line.lineTotal, 0) * 100) / 100;
  const isIdr = fxPair === "IDR";
  const rate = isIdr ? 1 : Math.max(0, Number(fxRate) || 0);
  const amountForeign = subtotal;
  const amountIdr = isIdr ? Math.round(amountForeign * 100) / 100 : rate > 0 ? Math.round(amountForeign * rate * 100) / 100 : amountForeign;
  const depositSafe = Math.min(Math.max(0, Number(deposit) || 0), amountIdr);
  const remaining = Math.round((amountIdr - depositSafe) * 100) / 100;
  return { subtotal, discount: 0, taxRate: 0, taxAmount: 0, total: amountIdr, fxPair, fxRate: rate, deposit: depositSafe, remaining, amountForeign, amountIdr };
}
function xmlEscape(value) {
  return String(value ?? "").replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;").replaceAll('"', "&quot;");
}
function normalizeInvoice(raw) {
  const text2 = (value, fallback = "") => String(value ?? fallback);
  const fxPair = normalizeInvoiceCurrency(raw.fxPair || raw.currency);
  const rawLines = Array.isArray(raw.lineItems) ? raw.lineItems : [];
  const lines = rawLines.map((item, index2) => computeLine({
    itemNo: String(item.itemNo || index2 + 1),
    description: String(item.description || ""),
    quantity: Number(item.quantity ?? item.qty),
    unit: String(item.unit || ""),
    checkIn: String(item.checkIn || ""),
    checkOut: String(item.checkOut || ""),
    day: Number(item.day),
    price: Number(item.price ?? item.unitPrice),
    discount: Number(item.discount)
  }));
  const rawRate = fxPair === "IDR" ? 1 : Number(raw.fxRate) || Number(raw.manualExchangeRate) || 0;
  const totals = computeInvoiceTotals(lines, fxPair, rawRate, Number(raw.deposit) || 0);
  const explicitTotal = Number(raw.amountIdr ?? raw.total);
  const finalAmountIdr = lines.length > 0 ? totals.amountIdr : Number.isFinite(explicitTotal) && explicitTotal > 0 ? explicitTotal : totals.amountIdr;
  const finalDeposit = lines.length > 0 ? totals.deposit : Math.min(Math.max(0, Number(raw.deposit) || 0), finalAmountIdr);
  const finalRemaining = lines.length > 0 ? totals.remaining : Math.max(0, Math.round((finalAmountIdr - finalDeposit) * 100) / 100);
  return {
    invoiceDate: text2(raw.invoiceDate),
    dueDate: text2(raw.dueDate || raw.invoiceDate),
    currency: fxPair,
    poNumber: text2(raw.poNumber),
    refPo: text2(raw.refPo || raw.bookingReference),
    customerName: text2(raw.customerName || raw.billToName),
    customerCompany: text2(raw.customerCompany),
    customerCity: text2(raw.customerCity),
    customerPoNote: text2(raw.customerPoNote),
    sellerName: text2(raw.sellerName),
    sellerLegalName: text2(raw.sellerLegalName),
    sellerRegistrationNumber: text2(raw.sellerRegistrationNumber),
    sellerTaxNumber: text2(raw.sellerTaxNumber),
    sellerAddress: text2(raw.sellerAddress),
    sellerCity: text2(raw.sellerCity),
    sellerCountry: text2(raw.sellerCountry),
    sellerPostalCode: text2(raw.sellerPostalCode),
    sellerEmail: text2(raw.sellerEmail),
    sellerPhone: text2(raw.sellerPhone),
    sellerFax: text2(raw.sellerFax),
    sellerWebsite: text2(raw.sellerWebsite),
    bankName: text2(raw.bankName),
    bankAccountName: text2(raw.bankAccountName),
    bankAccountNumber: text2(raw.bankAccountNumber),
    iban: text2(raw.iban),
    billToName: text2(raw.billToName),
    billToAddress: text2(raw.billToAddress),
    billToEmail: text2(raw.billToEmail),
    billToTaxNumber: text2(raw.billToTaxNumber),
    bookingReference: text2(raw.bookingReference),
    service: text2(raw.service),
    lineItems: lines,
    ...totals,
    total: finalAmountIdr,
    amountIdr: finalAmountIdr,
    deposit: finalDeposit,
    remaining: finalRemaining,
    productDetail: text2(raw.productDetail, DEFAULT_PRODUCT_DETAIL),
    terms: text2(raw.terms, DEFAULT_INVOICE_TERMS),
    notes: text2(raw.notes),
    importantNotice: text2(raw.importantNotice, DEFAULT_IMPORTANT_NOTICE),
    terbilang: text2(raw.terbilang, terbilangId(finalAmountIdr, "IDR")),
    preparedBy: text2(raw.preparedBy),
    approvedBy: text2(raw.approvedBy),
    receivedBy: text2(raw.receivedBy),
    invoiceFooter: text2(raw.invoiceFooter),
    logoData: typeof raw.logoData === "string" ? raw.logoData : void 0,
    stampData: typeof raw.stampData === "string" ? raw.stampData : void 0,
    signatureData: typeof raw.signatureData === "string" ? raw.signatureData : void 0,
    signerName: typeof raw.signerName === "string" ? raw.signerName : void 0,
    signerRole: typeof raw.signerRole === "string" ? raw.signerRole : void 0,
    signedAt: typeof raw.signedAt === "string" ? raw.signedAt : void 0,
    paymentTenor: raw.paymentTenor && typeof raw.paymentTenor === "object" ? raw.paymentTenor : void 0,
    manualExchangeRate: Number(raw.manualExchangeRate) || (rawRate > 0 ? rawRate : void 0)
  };
}
function invoiceToXls(invoice, documentNumber) {
  const headers = ["NO", "ITEM # / DESCRIPTION", "QTY", "UNIT", "EST. CHECK IN", "EST. CHECK OUT", "DAY", "PRICE", "DISC. %", "LINE TOTAL"];
  const rows = invoice.lineItems.map((line, i) => [
    i + 1,
    line.description,
    line.quantity,
    line.unit,
    line.checkIn,
    line.checkOut,
    line.day,
    line.price,
    line.discount,
    line.lineTotal
  ]);
  const meta = [
    ["COMPANY", invoice.sellerName],
    ["LEGAL ENTITY", invoice.sellerLegalName || invoice.sellerName],
    ["ADDRESS", [invoice.sellerAddress, invoice.sellerCity, invoice.sellerPostalCode, invoice.sellerCountry].filter(Boolean).join(", ")],
    ["PHONE / EMAIL", [invoice.sellerPhone, invoice.sellerEmail].filter(Boolean).join(" \xB7 ")],
    ["TAX ID / NPWP", invoice.sellerTaxNumber || "-"],
    ["BANK ACCOUNT", `${invoice.bankName} - A.N ${invoice.bankAccountName} - NO REK: ${invoice.bankAccountNumber}`],
    ["INVOICE #", documentNumber],
    ["DATE", invoice.invoiceDate],
    ["EXPIRATION", invoice.dueDate],
    ["CUSTOMER", invoice.customerName || invoice.billToName],
    ["COMPANY / TRAVEL", invoice.customerCompany],
    ["CITY", invoice.customerCity],
    ["PO", invoice.poNumber],
    ["BOOKING", invoice.bookingReference],
    ["PRODUCT DETAIL", invoice.productDetail],
    [`RATE ${invoice.fxPair} -> IDR`, invoice.fxRate],
    ["DEPOSIT / DP IDR", invoice.deposit],
    ["SISA PEMBAYARAN IDR", invoice.remaining],
    [`JUMLAH HARUS DIBAYAR (${invoice.fxPair})`, invoice.amountForeign],
    ["JUMLAH HARUS DIBAYAR (IDR)", invoice.amountIdr],
    ["TERBILANG", invoice.terbilang],
    ["E-SIGNATURE", invoice.signatureData ? `DIGITALLY SIGNED BY ${invoice.approvedBy || invoice.signerName || "AUTHORIZED FINANCE"}` : invoice.approvedBy ? `Approved by ${invoice.approvedBy}` : "Pending Approval"]
  ];
  const cellXml = (value) => {
    if (typeof value === "number" && Number.isFinite(value)) {
      return `<Cell><Data ss:Type="Number">${value}</Data></Cell>`;
    }
    const raw = String(value ?? "");
    const safe = /^[=+\-@\t\r]/.test(raw) && raw !== "-" ? `'${raw}` : raw;
    return `<Cell><Data ss:Type="String">${xmlEscape(safe)}</Data></Cell>`;
  };
  const rowXml = (values) => `<Row>${values.map(cellXml).join("")}</Row>`;
  return `<?xml version="1.0" encoding="UTF-8"?><?mso-application progid="Excel.Sheet"?><Workbook xmlns="urn:schemas-microsoft-com:office:spreadsheet" xmlns:ss="urn:schemas-microsoft-com:office:spreadsheet"><Worksheet ss:Name="Invoice"><Table>${meta.map((row) => rowXml(row)).join("")}${rowXml([])}${rowXml(headers)}${rows.map(rowXml).join("")}</Table></Worksheet></Workbook>`;
}
var DEFAULT_CL_TERMS = [
  "Konfirmasi ini berlaku sebagai kesepakatan resmi penyediaan akomodasi dan layanan perjalanan sesuai spesifikasi di atas.",
  "Data peserta / manifest / rooming list wajib diserahkan sesuai jadwal operasional yang disepakati.",
  "Pelunasan sisa pembayaran wajib diselesaikan sebelum tanggal jatuh tempo atau sebelum tanggal layanan dimulai.",
  "Perubahan jadwal, unit, atau pembatalan mengikuti ketentuan dan kebijakan penalty dari penyedia layanan terkait."
];
function normalizeConfirmationLetter(raw) {
  const text2 = (value, fallback = "") => String(value ?? fallback);
  const num = (value, fallback = 0) => {
    const n2 = Number(value);
    return Number.isFinite(n2) ? n2 : fallback;
  };
  const rawHotels = Array.isArray(raw.hotels) ? raw.hotels : [];
  const hotels = rawHotels.map((h) => ({
    city: text2(h.city, "-"),
    hotelName: text2(h.hotelName, "-"),
    checkIn: text2(h.checkIn, ""),
    checkOut: text2(h.checkOut, ""),
    durationNights: num(h.durationNights, 0),
    roomType: text2(h.roomType, "-"),
    mealPlan: text2(h.mealPlan, "Sesuai Paket")
  }));
  const rawServiceItems = Array.isArray(raw.serviceItems) ? raw.serviceItems : [];
  const serviceItems = rawServiceItems.map((item) => ({
    category: text2(item.category, "Layanan"),
    name: text2(item.name, "-"),
    startDate: item.startDate ? text2(item.startDate) : void 0,
    endDate: item.endDate ? text2(item.endDate) : void 0,
    qtyLabel: text2(item.qtyLabel, "-"),
    confirmationCode: item.confirmationCode ? text2(item.confirmationCode) : void 0,
    notes: item.notes ? text2(item.notes) : void 0
  }));
  const rawItin = Array.isArray(raw.itinerary) ? raw.itinerary : [];
  const itinerary = rawItin.map((item) => ({
    date: text2(item.date, ""),
    time: text2(item.time, ""),
    activity: text2(item.activity, "")
  }));
  const rawTerms = Array.isArray(raw.terms) ? raw.terms.map((t) => String(t)).filter(Boolean) : DEFAULT_CL_TERMS;
  const total = num(raw.totalAmount, 0);
  const deposit = num(raw.depositAmount, 0);
  const balance = Math.max(0, Math.round((total - deposit) * 100) / 100);
  const paxCount = num(raw.paxCount, 0);
  return {
    documentNumber: text2(raw.documentNumber, "CL-2026-001"),
    letterDate: text2(raw.letterDate, (/* @__PURE__ */ new Date()).toISOString().slice(0, 10)),
    bookingReference: text2(raw.bookingReference, "-"),
    serviceType: typeof raw.serviceType === "string" && raw.serviceType ? raw.serviceType : void 0,
    groupName: text2(raw.groupName, "KONFIRMASI LAYANAN BOOKING"),
    quantitySummary: typeof raw.quantitySummary === "string" && raw.quantitySummary ? raw.quantitySummary : void 0,
    paxCount,
    adultPax: num(raw.adultPax, paxCount),
    childPax: num(raw.childPax, 0),
    infantPax: num(raw.infantPax, 0),
    programDuration: text2(raw.programDuration, ""),
    departureDate: text2(raw.departureDate, ""),
    returnDate: text2(raw.returnDate, ""),
    airlineCarrier: text2(raw.airlineCarrier, ""),
    flightDeparture: text2(raw.flightDeparture, ""),
    flightReturn: text2(raw.flightReturn, ""),
    clientName: text2(raw.clientName, "-"),
    clientCompany: text2(raw.clientCompany, "-"),
    clientPic: text2(raw.clientPic, "-"),
    clientPhone: text2(raw.clientPhone, "-"),
    clientCity: text2(raw.clientCity, "-"),
    hotels,
    serviceItems: serviceItems.length ? serviceItems : void 0,
    transportRoute: text2(raw.transportRoute, ""),
    transportType: text2(raw.transportType, ""),
    itinerary,
    trainHhr: text2(raw.trainHhr, ""),
    visaInfo: text2(raw.visaInfo, ""),
    totalAmount: total,
    depositAmount: deposit,
    balanceDue: raw.balanceDue !== void 0 ? num(raw.balanceDue, balance) : balance,
    currency: text2(raw.currency, "IDR"),
    paymentDeadline: text2(raw.paymentDeadline, ""),
    notes: text2(raw.notes, "Fasilitas dan jadwal sesuai data booking yang terkonfirmasi."),
    terms: rawTerms,
    sellerName: text2(raw.sellerName, "TAMIMA HAJJ & UMRAH SERVICE"),
    sellerLegalName: text2(raw.sellerLegalName, "PT TAMIMA TOUR & TRAVEL"),
    sellerAddress: text2(raw.sellerAddress, ""),
    sellerCity: text2(raw.sellerCity, "Jakarta"),
    sellerPhone: text2(raw.sellerPhone, ""),
    sellerEmail: text2(raw.sellerEmail, ""),
    sellerWebsite: text2(raw.sellerWebsite, ""),
    sellerLicenseNumber: text2(raw.sellerLicenseNumber, ""),
    logoData: typeof raw.logoData === "string" ? raw.logoData : void 0,
    stampData: typeof raw.stampData === "string" ? raw.stampData : void 0,
    signatureData: typeof raw.signatureData === "string" ? raw.signatureData : void 0,
    signerName: typeof raw.signerName === "string" ? raw.signerName : void 0,
    signerRole: typeof raw.signerRole === "string" ? raw.signerRole : void 0,
    signedAt: typeof raw.signedAt === "string" ? raw.signedAt : void 0,
    paymentTenor: raw.paymentTenor && typeof raw.paymentTenor === "object" ? raw.paymentTenor : void 0,
    manualExchangeRate: Number(raw.manualExchangeRate) || void 0
  };
}
function normalizeCashReceipt(raw) {
  const text2 = (value, fallback = "") => String(value ?? fallback);
  const num = (value, fallback = 0) => {
    const n2 = Number(value);
    return Number.isFinite(n2) ? n2 : fallback;
  };
  const amount = num(raw.amount, 0);
  const currency = text2(raw.currency, "IDR").toUpperCase();
  const explicitWords = typeof raw.amountInWords === "string" ? raw.amountInWords.trim() : "";
  const words = explicitWords || terbilangId(amount, currency);
  return {
    receiptNumber: text2(raw.receiptNumber, "KWT-2026-001"),
    receiptDate: text2(raw.receiptDate, (/* @__PURE__ */ new Date()).toISOString().slice(0, 10)),
    receivedFrom: text2(raw.receivedFrom, "Bapak / Ibu Pelanggan"),
    receivedFromCompany: text2(raw.receivedFromCompany, "-"),
    receivedFromPic: text2(raw.receivedFromPic, "-"),
    amount,
    currency,
    amountInWords: words,
    forPayment: text2(raw.forPayment, "Pembayaran Reservasi Layanan"),
    bookingReference: text2(raw.bookingReference, "-"),
    invoiceNumber: text2(raw.invoiceNumber, "-"),
    paymentMethod: text2(raw.paymentMethod, "BANK_TRANSFER"),
    bankName: text2(raw.bankName, ""),
    bankAccountName: text2(raw.bankAccountName, ""),
    bankAccountNumber: text2(raw.bankAccountNumber, ""),
    paymentTermin: text2(raw.paymentTermin, "Pembayaran Kas"),
    totalBill: num(raw.totalBill, amount),
    paidAmount: num(raw.paidAmount, amount),
    balanceDue: Math.max(0, num(raw.balanceDue, 0)),
    sellerName: text2(raw.sellerName, "TAMIMA HAJJ & UMRAH SERVICE"),
    sellerLegalName: text2(raw.sellerLegalName, "PT TAMIMA TOUR & TRAVEL"),
    sellerAddress: text2(raw.sellerAddress, ""),
    sellerPhone: text2(raw.sellerPhone, ""),
    sellerCity: text2(raw.sellerCity, "Jakarta"),
    logoData: typeof raw.logoData === "string" ? raw.logoData : void 0,
    stampData: typeof raw.stampData === "string" ? raw.stampData : void 0,
    signatureData: typeof raw.signatureData === "string" ? raw.signatureData : void 0,
    signerName: typeof raw.signerName === "string" ? raw.signerName : void 0,
    signerRole: typeof raw.signerRole === "string" ? raw.signerRole : void 0,
    signedAt: typeof raw.signedAt === "string" ? raw.signedAt : void 0,
    notes: text2(raw.notes, "Pembayaran melalui transfer bank sah setelah dana efektif masuk ke rekening perusahaan."),
    paymentTenorMilestone: typeof raw.paymentTenorMilestone === "string" ? raw.paymentTenorMilestone : void 0,
    manualRate: Number(raw.manualRate) || Number(raw.actualRate) || void 0,
    bookingManualRate: Number(raw.bookingManualRate) || void 0
  };
}
function safeParseServiceDetails(raw) {
  if (!raw) return null;
  try {
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === "object" ? parsed : null;
  } catch {
    return null;
  }
}
function paymentToTargetCurrency(p, targetCurrency, targetToIdrRate, fallbackBookingRate) {
  const tCur = String(targetCurrency || "IDR").toUpperCase();
  const effectiveFallback = targetToIdrRate > 0 ? targetToIdrRate : fallbackBookingRate;
  return convertPaymentToOriginCurrency(p, tCur, effectiveFallback).convertedAmount;
}
function computeBookingFinancialSummary(booking, payments2 = []) {
  const details = safeParseServiceDetails(booking.serviceDetails);
  const tenor = extractPaymentTenorFromBooking({
    ...booking,
    clientCurrency: booking.clientCurrency || void 0
  });
  const sellCurrency = normalizeInvoiceCurrency(booking.clientCurrency || booking.currency || "SAR");
  const costCurrency = normalizeInvoiceCurrency(booking.vendorCurrency || booking.currency || "SAR");
  const bookingRate = sellCurrency === "IDR" ? 1 : Number(details?.manualExchangeRate) || Number(tenor?.manualExchangeRate) || getDefaultManualRate(sellCurrency);
  const totalSellOriginal = Math.max(0, Number(booking.sell) || 0);
  const totalSellIdr = sellCurrency === "IDR" ? Math.round(totalSellOriginal) : Math.round(totalSellOriginal * bookingRate);
  const relevant = (payments2 || []).filter(
    (p) => booking.id == null || p.bookingId == null ? true : Number(p.bookingId) === Number(booking.id)
  );
  const inPayments = relevant.filter((p) => String(p.direction || "").toLowerCase() === "in");
  const outPayments = relevant.filter((p) => String(p.direction || "").toLowerCase() === "out");
  const inProgress = computeBookingSideProgress(booking, inPayments, "in");
  const outProgress = computeBookingSideProgress(booking, outPayments, "out");
  const paidInOriginal = inProgress.paidOriginal;
  const paidInIdr = Math.round(inProgress.paidIdr);
  const remainingOriginal = Math.max(0, Math.round((totalSellOriginal - paidInOriginal) * 100) / 100);
  const remainingIdr = Math.max(0, totalSellIdr - paidInIdr);
  const paidOutOriginal = outProgress.paidOriginal;
  const paidOutIdr = Math.round(outProgress.paidIdr);
  return {
    details,
    tenor,
    sellCurrency,
    costCurrency,
    bookingRate,
    totalSellOriginal,
    totalSellIdr,
    totalHppOriginal: outProgress.totalBill,
    paidInOriginal,
    paidInIdr,
    paidInPct: inProgress.percentage,
    remainingOriginal,
    remainingIdr,
    paidOutOriginal,
    paidOutIdr,
    paidOutPct: outProgress.percentage,
    inPayments,
    outPayments
  };
}
function buildBookingServiceDescription(booking, details) {
  const q = details?.quantities || {};
  if (booking.service === "Hotel") {
    const hotelTitle = [details?.hotelName, details?.hotelCity ? `(${details.hotelCity})` : ""].filter(Boolean).join(" ");
    const nights = q.nights || 1;
    if (details?.hotelRoomItems?.length) {
      const roomsSummary = details.hotelRoomItems.map((i) => `${i.rooms} ${i.roomType}`).join(", ");
      return `${hotelTitle || "Akomodasi Hotel"} \xB7 ${roomsSummary} (${nights} malam)`;
    }
    return `${hotelTitle || booking.description} \xB7 ${q.rooms || 1} kamar (${nights} malam)`;
  }
  if (booking.service === "LA B2B" && details?.laComponents?.length) {
    const pkg = details.packageName || booking.description || "Paket LA B2B";
    return `${pkg} \xB7 ${q.pax || details.paxTotal || 1} Pax \xB7 ${q.days || details.daysTotal || 1} Hari \xB7 ${details.laComponents.length} komponen`;
  }
  if (booking.service === "Ticket") {
    return `${details?.airline ? `[${details.airline}] ` : ""}${details?.route ? `Tiket Pesawat ${details.route}` : booking.description} \xB7 ${q.pax || 1} Pax`;
  }
  if (booking.service === "Vehicle") {
    return `${details?.vehicleType || "Armada Transport"} ${details?.armadaRoute ? `Rute ${details.armadaRoute}` : booking.description} \xB7 ${q.units || q.qty || 1} unit \xD7 ${q.days || 1} hari`;
  }
  if (booking.service === "Haramain") {
    return `Kereta Cepat Haramain (HHR) ${details?.route ? `(${details.route})` : booking.description} \xB7 ${q.pax || 1} Pax`;
  }
  if (booking.service === "Visa") {
    return `${details?.visaProduct || "Visa"} (${q.pax || 1} Pax)${details?.fullGroup ? ` \xB7 Full Group ${details.fullGroup} Pax` : ""}`;
  }
  return `${booking.description || booking.service} \xB7 ${q.pax || 1} Pax \xD7 ${q.days || 1} Hari`;
}
function buildInvoiceLinesFromBooking(booking) {
  const details = safeParseServiceDetails(booking.serviceDetails);
  const q = details?.quantities || {};
  const sellNum = Math.max(0, Number(booking.sell) || 0);
  const baseDate = details?.startDate && /^\d{4}-\d{2}-\d{2}$/.test(details.startDate) ? details.startDate : booking.invoiceDate || (/* @__PURE__ */ new Date()).toISOString().slice(0, 10);
  const explicitEnd = details?.endDate && /^\d{4}-\d{2}-\d{2}$/.test(details.endDate) && details.endDate >= baseDate ? details.endDate : "";
  const etaEtdSuffix = details?.startEta || details?.endEtd ? ` [${[details?.startEta, details?.endEtd].filter(Boolean).join(" \u2192 ")}]` : "";
  if (booking.service === "Hotel") {
    const defaultNights = Math.max(1, Number(q.nights) || 1);
    const hotelLabel = [details?.hotelName, details?.hotelCity ? `(${details.hotelCity})` : ""].filter(Boolean).join(" ");
    if (details?.hotelRoomItems && details.hotelRoomItems.length > 0) {
      return details.hotelRoomItems.map((item, idx) => {
        const nights = Math.max(1, Number(item.nights) || defaultNights);
        return computeLine({
          itemNo: String(idx + 1),
          description: `${hotelLabel ? `${hotelLabel} \xB7 ` : ""}Room ${item.roomType}${etaEtdSuffix}`,
          quantity: item.rooms,
          unit: "kamar",
          checkIn: baseDate,
          checkOut: explicitEnd || addDays(baseDate, nights),
          day: nights,
          price: item.sellRate,
          discount: 0
        });
      });
    }
    const rooms = Math.max(1, Number(q.rooms) || 1);
    const rate2 = Number(details?.sellRate) > 0 ? Number(details?.sellRate) : sellNum / rooms / defaultNights;
    return [
      computeLine({
        itemNo: "1",
        description: `${hotelLabel ? `Hotel ${hotelLabel}` : booking.description || "Akomodasi Hotel"}${details?.multiRoomType ? ` [${details.multiRoomType}]` : ""}${etaEtdSuffix}`,
        quantity: rooms,
        unit: "kamar",
        checkIn: baseDate,
        checkOut: explicitEnd || addDays(baseDate, defaultNights),
        day: defaultNights,
        price: rate2,
        discount: 0
      })
    ];
  }
  if ((booking.service === "LA B2B" || details?.isLaB2B) && details?.laComponents && details.laComponents.length > 0) {
    return details.laComponents.map((comp, idx) => {
      const start = comp.startDate || baseDate;
      const dur = Math.max(1, Number(comp.daysOrNights) || 1);
      const end = comp.endDate || (dur > 1 || comp.type.startsWith("hotel") || comp.type === "vehicle" ? addDays(start, dur) : "");
      const extras = [
        comp.roomType ? `(${comp.roomType})` : "",
        comp.route ? `[${comp.route}]` : "",
        comp.confirmationCode ? `Ref: ${comp.confirmationCode}` : ""
      ].filter(Boolean).join(" ");
      return computeLine({
        itemNo: String(idx + 1),
        description: `${comp.name}${extras ? ` ${extras}` : ""}`,
        quantity: comp.quantity,
        unit: comp.unit || "unit",
        checkIn: start,
        checkOut: end,
        day: dur,
        price: comp.sellRate,
        discount: 0
      });
    });
  }
  if (booking.service === "Vehicle") {
    const units = Math.max(1, Number(q.units ?? q.qty) || 1);
    const days = Math.max(1, Number(q.days) || 1);
    const rate2 = Number(details?.sellRate) > 0 ? Number(details?.sellRate) : sellNum / units / days;
    return [
      computeLine({
        itemNo: "1",
        description: `${details?.armadaRoute ? `Armada: ${details.armadaRoute}${details.vehicleType ? ` (${details.vehicleType})` : ""}` : booking.description || "Armada / Transport"}${etaEtdSuffix}`,
        quantity: units,
        unit: "unit",
        checkIn: baseDate,
        checkOut: explicitEnd || addDays(baseDate, days),
        day: days,
        price: rate2,
        discount: 0
      })
    ];
  }
  if (booking.service === "LA / City Tour") {
    const pax2 = Math.max(1, Number(q.pax) || 1);
    const days = Math.max(1, Number(q.days) || 1);
    const rate2 = Number(details?.sellRate) > 0 ? Number(details?.sellRate) : sellNum / pax2 / days;
    return [
      computeLine({
        itemNo: "1",
        description: `${booking.description || "LA / City Tour"}${etaEtdSuffix}`,
        quantity: pax2,
        unit: "pax",
        checkIn: baseDate,
        checkOut: explicitEnd || addDays(baseDate, days),
        day: days,
        price: rate2,
        discount: 0
      })
    ];
  }
  const pax = Math.max(1, Number(q.pax ?? q.rooms ?? q.units ?? q.qty) || 1);
  const rate = Number(details?.sellRate) > 0 ? Number(details?.sellRate) : sellNum / pax;
  let desc7 = booking.description || `${booking.service} service`;
  if (booking.service === "Ticket") {
    desc7 = `${details?.airline ? `[${details.airline}] ` : ""}${details?.route ? `Tiket Pesawat ${details.route}` : desc7}`;
  } else if (booking.service === "Haramain") {
    desc7 = `${details?.route ? `Kereta Cepat Haramain (${details.route})` : desc7}`;
  } else if (booking.service === "Visa" && details?.visaProduct && !desc7.toLowerCase().includes(details.visaProduct.toLowerCase())) {
    desc7 = `${desc7} \xB7 ${details.visaProduct}`;
  }
  return [
    computeLine({
      itemNo: "1",
      description: `${desc7}${etaEtdSuffix}`,
      quantity: pax,
      unit: "pax",
      checkIn: baseDate,
      checkOut: explicitEnd,
      day: 1,
      price: rate,
      discount: 0
    })
  ];
}
function buildInvoiceFromBooking(params) {
  const { booking, payments: payments2 = [], client, company = {}, overrides = {} } = params;
  const summary = computeBookingFinancialSummary(booking, payments2);
  const fxPair = params.fxPair || summary.sellCurrency;
  const fxRate = params.fxRate !== void 0 ? params.fxRate : fxPair === "IDR" ? 1 : summary.bookingRate;
  const issueDate = params.issueDate || booking.invoiceDate || (/* @__PURE__ */ new Date()).toISOString().slice(0, 10);
  const dueDate = params.dueDate || summary.tenor?.milestones?.[summary.tenor.milestones.length - 1]?.dueDate || addDays(issueDate, client?.paymentTerms || 14);
  const lines = params.lineItems && params.lineItems.length > 0 ? params.lineItems : buildInvoiceLinesFromBooking(booking);
  const deposit = params.deposit !== void 0 ? params.deposit : summary.paidInIdr;
  const baseSpecSummary = buildBookingServiceDescription(booking, summary.details);
  const scheduleTag = [
    summary.details?.startDate && summary.details?.endDate ? `Periode: ${summary.details.startDate} s/d ${summary.details.endDate}` : summary.details?.startDate ? `Mulai: ${summary.details.startDate}` : "",
    summary.details?.startEta || summary.details?.endEtd ? `Rute/ETA\u2013ETD: ${[summary.details?.startEta, summary.details?.endEtd].filter(Boolean).join(" \u2192 ")}` : ""
  ].filter(Boolean).join(" \xB7 ");
  const specSummary = [baseSpecSummary, scheduleTag].filter(Boolean).join(" | ");
  return normalizeInvoice({
    invoiceDate: issueDate,
    dueDate,
    fxPair,
    currency: fxPair,
    fxRate,
    deposit,
    poNumber: "",
    refPo: booking.reference,
    customerName: client?.picName || client?.name || "Pelanggan",
    customerCompany: client?.name || "",
    customerCity: client?.city || "",
    billToName: client?.name || "",
    billToAddress: client?.billingAddress || client?.address || "",
    billToEmail: client?.email || "",
    billToTaxNumber: client?.taxNumber || "",
    sellerName: company?.companyName || "",
    sellerLegalName: company?.legalName || "",
    sellerRegistrationNumber: company?.registrationNumber || "",
    sellerTaxNumber: company?.taxNumber || "",
    sellerAddress: company?.address || "",
    sellerCity: company?.city || "",
    sellerCountry: company?.country || "",
    sellerPostalCode: company?.postalCode || "",
    sellerEmail: company?.email || "",
    sellerPhone: company?.phone || "",
    sellerFax: company?.fax || "",
    sellerWebsite: company?.website || "",
    bankName: company?.bankName || "",
    bankAccountName: company?.bankAccountName || "",
    bankAccountNumber: company?.bankAccountNumber || "",
    iban: company?.iban || "",
    invoiceFooter: company?.invoiceFooter || "",
    bookingReference: booking.reference,
    service: booking.service,
    lineItems: lines,
    productDetail: specSummary || company?.productDetail || DEFAULT_PRODUCT_DETAIL,
    terms: company?.termsText || DEFAULT_INVOICE_TERMS,
    importantNotice: company?.importantNotice || DEFAULT_IMPORTANT_NOTICE,
    approvedBy: company?.signerName || "",
    receivedBy: client?.picName || client?.name || "",
    logoData: company?.logoData,
    stampData: company?.stampData,
    signatureData: company?.signatureData,
    signerName: company?.signerName,
    signerRole: company?.signerRole,
    signedAt: company?.signatureData ? (/* @__PURE__ */ new Date()).toISOString() : void 0,
    paymentTenor: summary.tenor || void 0,
    manualExchangeRate: fxPair === "IDR" ? 1 : fxRate,
    ...overrides
  });
}
function buildClFromBooking(params) {
  const { booking, payments: payments2 = [], client, company = {}, overrides = {} } = params;
  const summary = computeBookingFinancialSummary(booking, payments2);
  const details = summary.details;
  const q = details?.quantities || {};
  const baseDate = details?.startDate && /^\d{4}-\d{2}-\d{2}$/.test(details.startDate) ? details.startDate : booking.invoiceDate || (/* @__PURE__ */ new Date()).toISOString().slice(0, 10);
  const explicitEndDate = details?.endDate && /^\d{4}-\d{2}-\d{2}$/.test(details.endDate) && details.endDate >= baseDate ? details.endDate : "";
  const explicitEta = details?.startEta || "";
  const explicitEtd = details?.endEtd || "";
  let hotels = [];
  let serviceItems = [];
  let departureDate = baseDate;
  let returnDate = explicitEndDate;
  let programDuration = "";
  let airlineCarrier = "";
  let flightDeparture = explicitEta;
  let flightReturn = explicitEtd;
  let transportType = "";
  let transportRoute = [explicitEta, explicitEtd].filter(Boolean).join(" \u2192 ");
  let trainHhr = "";
  let visaInfo = "";
  let paxCount = Number(q.pax || details?.paxTotal || 0);
  let quantitySummary = "";
  if (booking.service === "Hotel") {
    const defaultNights = Math.max(1, Number(q.nights) || 1);
    const totalRooms = details?.hotelRoomItems?.length ? details.hotelRoomItems.reduce((s, r) => s + (Number(r.rooms) || 0), 0) : Number(q.rooms) || 1;
    programDuration = `${defaultNights} Malam`;
    returnDate = explicitEndDate || addDays(baseDate, defaultNights);
    quantitySummary = `${totalRooms} Kamar \xB7 ${defaultNights} Malam`;
    if (details?.hotelRoomItems && details.hotelRoomItems.length > 0) {
      hotels = details.hotelRoomItems.map((item) => {
        const nights = Math.max(1, Number(item.nights) || defaultNights);
        return {
          city: details.hotelCity || "-",
          hotelName: details.hotelName || booking.description || "Hotel",
          checkIn: baseDate,
          checkOut: explicitEndDate || addDays(baseDate, nights),
          durationNights: nights,
          roomType: `${item.rooms} Kamar ${item.roomType}`,
          mealPlan: "Sesuai Kontrak Hotel"
        };
      });
    } else {
      hotels = [
        {
          city: details?.hotelCity || "-",
          hotelName: details?.hotelName || booking.description || "Hotel",
          checkIn: baseDate,
          checkOut: returnDate,
          durationNights: defaultNights,
          roomType: details?.multiRoomType || `${totalRooms} Kamar`,
          mealPlan: "Sesuai Kontrak Hotel"
        }
      ];
    }
  } else if ((booking.service === "LA B2B" || details?.isLaB2B) && details?.laComponents?.length) {
    const days = Math.max(1, Number(q.days || details.daysTotal) || 1);
    programDuration = `${days} Hari`;
    paxCount = Number(q.pax || details.paxTotal || 1);
    quantitySummary = `${paxCount} Pax \xB7 ${days} Hari (${details.laComponents.length} Komponen)`;
    const startDates = details.laComponents.map((c) => c.startDate).filter(Boolean).sort();
    const endDates = details.laComponents.map((c) => c.endDate || (c.startDate && c.daysOrNights ? addDays(c.startDate, c.daysOrNights) : c.startDate)).filter(Boolean).sort();
    departureDate = details?.startDate || startDates[0] || baseDate;
    returnDate = explicitEndDate || endDates[endDates.length - 1] || addDays(departureDate, days);
    hotels = details.laComponents.filter((c) => c.type === "hotel_makkah" || c.type === "hotel_madinah").map((c) => {
      const sDate = c.startDate || baseDate;
      const nights = Math.max(1, Number(c.daysOrNights) || 1);
      return {
        city: c.type === "hotel_makkah" ? "Makkah" : "Madinah",
        hotelName: c.name,
        checkIn: sDate,
        checkOut: c.endDate || addDays(sDate, nights),
        durationNights: nights,
        roomType: `${c.quantity} ${c.unit}${c.roomType ? ` (${c.roomType})` : ""}`,
        mealPlan: c.confirmationCode ? `Ref: ${c.confirmationCode}` : "Sesuai Paket LA"
      };
    });
    serviceItems = details.laComponents.map((c) => ({
      category: LA_COMPONENT_TYPE_LABELS[c.type] || c.type,
      name: c.name,
      startDate: c.startDate || baseDate,
      endDate: c.endDate,
      qtyLabel: `${c.quantity} ${c.unit}${c.daysOrNights && c.daysOrNights > 1 ? ` \xD7 ${c.daysOrNights}` : ""}`,
      confirmationCode: c.confirmationCode,
      notes: c.route || c.notes
    }));
    const vehicleComp = details.laComponents.find((c) => c.type === "vehicle");
    if (vehicleComp) {
      transportType = `${vehicleComp.name} (${vehicleComp.quantity} ${vehicleComp.unit})`;
      transportRoute = vehicleComp.route || vehicleComp.notes || transportRoute || "Sesuai Itinerary Paket";
    }
    const hhrComp = details.laComponents.find((c) => c.type === "haramain");
    if (hhrComp) {
      trainHhr = `${hhrComp.name}${hhrComp.route ? ` (${hhrComp.route})` : ""} \xB7 ${hhrComp.quantity} ${hhrComp.unit}`;
    }
    const visaComp = details.laComponents.find((c) => c.type === "visa");
    if (visaComp) {
      visaInfo = `${visaComp.name} \xB7 ${visaComp.quantity} ${visaComp.unit}${visaComp.confirmationCode ? ` (Ref: ${visaComp.confirmationCode})` : ""}`;
    }
  } else if (booking.service === "Ticket") {
    paxCount = Math.max(1, Number(q.pax) || 1);
    quantitySummary = `${paxCount} Pax`;
    programDuration = explicitEndDate ? `${Math.max(1, nightsBetween(baseDate, explicitEndDate) || 1)} Hari` : "Tiket Penerbangan";
    airlineCarrier = details?.airline || "Tiket Pesawat";
    flightDeparture = explicitEta || details?.route || booking.description;
    flightReturn = explicitEtd || "";
    serviceItems = [
      {
        category: "Tiket Pesawat",
        name: `${airlineCarrier}${details?.route ? ` \xB7 ${details.route}` : ""}`,
        startDate: baseDate,
        endDate: explicitEndDate || void 0,
        qtyLabel: `${paxCount} Pax`,
        notes: [explicitEta ? `Start/ETA: ${explicitEta}` : "", explicitEtd ? `End/ETD: ${explicitEtd}` : "", booking.description].filter(Boolean).join(" \xB7 ")
      }
    ];
  } else if (booking.service === "Vehicle") {
    const units = Math.max(1, Number(q.units ?? q.qty) || 1);
    const days = Math.max(1, Number(q.days) || 1);
    programDuration = `${days} Hari`;
    returnDate = explicitEndDate || addDays(baseDate, days);
    quantitySummary = `${units} Unit \xB7 ${days} Hari`;
    transportType = `${details?.vehicleType || booking.description || "Armada Transport"} (${units} Unit)`;
    const etaEtdRoute = [explicitEta, explicitEtd].filter(Boolean).join(" \u2192 ");
    transportRoute = details?.armadaRoute ? etaEtdRoute && !details.armadaRoute.includes(etaEtdRoute) ? `${details.armadaRoute} \xB7 ${etaEtdRoute}` : details.armadaRoute : etaEtdRoute || booking.description || "-";
    serviceItems = [
      {
        category: "Armada / Vehicle",
        name: details?.vehicleType || booking.description || "Sewa Armada",
        startDate: baseDate,
        endDate: returnDate,
        qtyLabel: `${units} Unit \xD7 ${days} Hari`,
        notes: transportRoute
      }
    ];
  } else if (booking.service === "Haramain") {
    paxCount = Math.max(1, Number(q.pax) || 1);
    quantitySummary = `${paxCount} Pax`;
    programDuration = explicitEndDate ? `${Math.max(1, nightsBetween(baseDate, explicitEndDate) || 1)} Hari` : "Kereta Cepat HHR";
    const routeLabel2 = details?.route || [explicitEta, explicitEtd].filter(Boolean).join(" \u2192 ");
    trainHhr = routeLabel2 ? `Kereta Cepat Haramain (${routeLabel2}) \xB7 ${paxCount} Pax` : `${booking.description} \xB7 ${paxCount} Pax`;
    serviceItems = [
      {
        category: "Kereta Cepat HHR",
        name: booking.description || "Haramain High Speed Railway",
        startDate: baseDate,
        endDate: explicitEndDate || void 0,
        qtyLabel: `${paxCount} Pax`,
        notes: routeLabel2 || void 0
      }
    ];
  } else if (booking.service === "Visa") {
    paxCount = Math.max(1, Number(q.pax) || 1);
    quantitySummary = `${paxCount} Pax`;
    programDuration = explicitEndDate ? `${Math.max(1, nightsBetween(baseDate, explicitEndDate) || 1)} Hari (${details?.visaProduct || "Visa"})` : details?.visaProduct || "Pengurusan Visa";
    visaInfo = `${details?.visaProduct || booking.description} \xB7 ${paxCount} Pax${details?.fullGroup ? ` (Full Group ${details.fullGroup} Pax)` : ""}`;
    serviceItems = [
      {
        category: "Layanan Visa",
        name: details?.visaProduct || booking.description || "Visa",
        startDate: baseDate,
        endDate: explicitEndDate || void 0,
        qtyLabel: `${paxCount} Pax`,
        notes: [explicitEta ? `Start/ETA: ${explicitEta}` : "", explicitEtd ? `End/ETD: ${explicitEtd}` : "", details?.fullGroup ? `Full Group: ${details.fullGroup} Pax` : ""].filter(Boolean).join(" \xB7 ") || void 0
      }
    ];
  } else {
    paxCount = Math.max(1, Number(q.pax) || 1);
    const days = Math.max(1, Number(q.days) || 1);
    programDuration = `${days} Hari`;
    returnDate = explicitEndDate || addDays(baseDate, days);
    quantitySummary = `${paxCount} Pax \xB7 ${days} Hari`;
    serviceItems = [
      {
        category: booking.service,
        name: booking.description || booking.service,
        startDate: baseDate,
        endDate: returnDate,
        qtyLabel: quantitySummary,
        notes: transportRoute || void 0
      }
    ];
  }
  const deadline = summary.tenor?.milestones?.[summary.tenor.milestones.length - 1]?.dueDate || addDays(baseDate, client?.paymentTerms || 14);
  return normalizeConfirmationLetter({
    documentNumber: `CL-${booking.reference}`,
    letterDate: params.letterDate || booking.invoiceDate || (/* @__PURE__ */ new Date()).toISOString().slice(0, 10),
    bookingReference: booking.reference,
    serviceType: booking.service,
    groupName: details?.packageName || booking.description || `${booking.service} \xB7 ${booking.reference}`,
    quantitySummary,
    paxCount,
    adultPax: paxCount,
    childPax: 0,
    infantPax: 0,
    programDuration,
    departureDate,
    returnDate,
    airlineCarrier,
    flightDeparture,
    flightReturn,
    clientName: client?.name || "Pelanggan",
    clientCompany: client?.name || "-",
    clientPic: client?.picName || "-",
    clientPhone: client?.picPhone || client?.phone || "-",
    clientCity: client?.city || "-",
    hotels,
    serviceItems,
    transportType,
    transportRoute,
    trainHhr,
    visaInfo,
    totalAmount: summary.totalSellOriginal,
    depositAmount: summary.paidInOriginal,
    balanceDue: summary.remainingOriginal,
    currency: summary.sellCurrency,
    paymentDeadline: deadline,
    paymentTenor: summary.tenor || void 0,
    manualExchangeRate: summary.bookingRate,
    notes: `Konfirmasi resmi layanan ${booking.service} untuk booking ${booking.reference}.`,
    sellerName: company?.companyName || "TAMIMA HAJJ & UMRAH SERVICE",
    sellerLegalName: company?.legalName || "PT TAMIMA TOUR & TRAVEL",
    sellerAddress: company?.address || "",
    sellerCity: company?.city || "Jakarta",
    sellerPhone: company?.phone || "",
    sellerEmail: company?.email || "",
    sellerWebsite: company?.website || "",
    logoData: company?.logoData,
    stampData: company?.stampData,
    signatureData: company?.signatureData,
    signerName: company?.signerName,
    signerRole: company?.signerRole,
    signedAt: company?.signatureData ? (/* @__PURE__ */ new Date()).toISOString() : void 0,
    ...overrides
  });
}
function buildReceiptFromBookingOrPayment(params) {
  const { booking, payment, payments: payments2 = [], party, company = {}, overrides = {} } = params;
  const isPayIn = payment ? String(payment.direction || "in").toLowerCase() === "in" : true;
  const direction = isPayIn ? "in" : "out";
  const bookingSummary = booking ? computeBookingFinancialSummary(booking, payments2) : null;
  const targetCurrency = String(
    params.currency || payment?.currency || (isPayIn ? bookingSummary?.sellCurrency : bookingSummary?.costCurrency) || "IDR"
  ).toUpperCase();
  const paymentRate = payment && Number(payment.actualRate) > 0 ? Number(payment.actualRate) : targetCurrency === "IDR" ? 1 : bookingSummary?.bookingRate || getDefaultManualRate(targetCurrency);
  const bookingRate = bookingSummary?.bookingRate || paymentRate;
  const contractBaseCurrency = booking ? isPayIn ? booking.clientCurrency || booking.currency : booking.vendorCurrency || booking.currency : targetCurrency;
  const contractRaw = booking ? Number(isPayIn ? booking.sell : booking.hpp) || 0 : 0;
  const contractInIdr = contractBaseCurrency === "IDR" ? contractRaw : contractRaw * bookingRate;
  const totalBill = booking ? contractBaseCurrency.toUpperCase() === targetCurrency ? contractRaw : targetCurrency === "IDR" ? Math.round(contractInIdr) : Math.round(contractInIdr / (paymentRate || getDefaultManualRate(targetCurrency)) * 100) / 100 : 0;
  const relatedPayments = booking ? (payments2 || []).filter((x) => (x.bookingId == null || Number(x.bookingId) === Number(booking.id)) && String(x.direction || "in").toLowerCase() === direction) : payment ? [payment] : [];
  const paidFromHistory = Math.round(
    relatedPayments.reduce((sum, x) => sum + paymentToTargetCurrency(x, targetCurrency, paymentRate, bookingRate), 0) * 100
  ) / 100;
  const defaultAmount = payment ? Number(payment.amount) || 0 : params.amount !== void 0 ? Number(params.amount) || 0 : paidFromHistory > 0 ? paidFromHistory : totalBill;
  const receiptAmount = Math.max(0, params.amount !== void 0 ? Number(params.amount) || 0 : defaultAmount);
  const isAlreadyRecorded = Boolean(payment && relatedPayments.some((r) => payment.id != null ? r.id === payment.id : r === payment));
  const cumulativePaid = isAlreadyRecorded ? Math.max(receiptAmount, paidFromHistory) : Math.max(receiptAmount, paidFromHistory > 0 && params.amount === void 0 ? paidFromHistory : paidFromHistory + receiptAmount);
  const effectiveTotalBill = totalBill > 0 ? totalBill : receiptAmount;
  const balanceDue = booking ? Math.max(0, Math.round((effectiveTotalBill - cumulativePaid) * 100) / 100) : 0;
  const terminVal = params.termin !== void 0 ? params.termin : payment?.termin;
  const milestone = bookingSummary?.tenor?.milestones?.find((m) => String(m.termin) === String(terminVal)) || null;
  const paymentTerminText = milestone ? `Termin ${milestone.termin} - ${milestone.name} (${milestone.percentage}%)` : terminVal ? `Pembayaran Tahap ${terminVal} (${balanceDue === 0 ? "Pelunasan" : "Cicilan / DP"})` : balanceDue === 0 ? "Pelunasan (Lunas)" : "Pembayaran Kas";
  const rawMethod = params.paymentMethod || payment?.method || "Bank Transfer";
  const mappedMethod = rawMethod === "Cash" ? "CASH" : rawMethod === "Bank Transfer" || rawMethod === "Remittance" ? "BANK_TRANSFER" : rawMethod;
  const defaultForPayment = payment ? `${isPayIn ? "Penerimaan pembayaran" : "Pengeluaran kas"} ${milestone ? `Termin ${milestone.termin} (${milestone.name})` : terminVal ? `Termin ${terminVal}` : ""} \xB7 ${payment.description || booking?.description || "Layanan Reservasi"} (Ref: ${booking?.reference || payment.number || "-"})` : `Pembayaran ${milestone ? `Termin ${milestone.termin} (${milestone.name}) \xB7 ` : ""}${booking?.service || "Layanan"} ${booking?.description ? `(${booking.description})` : ""} \xB7 Booking ${booking?.reference || "-"}`;
  return normalizeCashReceipt({
    receiptNumber: payment ? `KWT-${payment.number || payment.id}` : `KWT-${booking?.reference || "DRAFT"}`,
    receiptDate: params.receiptDate || payment?.transactionDate || booking?.invoiceDate || (/* @__PURE__ */ new Date()).toISOString().slice(0, 10),
    receivedFrom: isPayIn ? party?.name || "Pelanggan" : company?.companyName || "TAMIMA",
    receivedFromCompany: isPayIn ? party?.name || "-" : company?.legalName || "PT Tamima Tour & Travel",
    receivedFromPic: party?.picName || "-",
    amount: receiptAmount,
    currency: targetCurrency,
    amountInWords: terbilangId(receiptAmount, targetCurrency),
    forPayment: params.forPayment || defaultForPayment,
    bookingReference: booking?.reference || "-",
    invoiceNumber: booking ? `INV-${booking.reference}` : payment?.number || "-",
    paymentMethod: mappedMethod,
    bankName: company?.bankName || "Bank Mandiri",
    bankAccountName: company?.bankAccountName || company?.companyName || "",
    bankAccountNumber: company?.bankAccountNumber || "",
    paymentTermin: paymentTerminText,
    paymentTenorMilestone: milestone ? `Termin ${milestone.termin} - ${milestone.name} (${milestone.percentage}%)` : terminVal ? `Termin ${terminVal}` : void 0,
    manualRate: targetCurrency === "IDR" ? bookingSummary?.bookingRate !== 1 ? bookingSummary?.bookingRate : void 0 : paymentRate,
    bookingManualRate: bookingSummary?.bookingRate && bookingSummary.bookingRate !== 1 ? bookingSummary.bookingRate : void 0,
    totalBill: effectiveTotalBill,
    paidAmount: cumulativePaid,
    balanceDue,
    sellerName: company?.companyName || "TAMIMA HAJJ & UMRAH SERVICE",
    sellerLegalName: company?.legalName || "PT TAMIMA TOUR & TRAVEL",
    sellerAddress: company?.address || "",
    sellerPhone: company?.phone || "",
    sellerCity: company?.city || "Jakarta",
    logoData: company?.logoData,
    stampData: company?.stampData,
    signatureData: company?.signatureData,
    signerName: company?.signerName,
    signerRole: company?.signerRole,
    signedAt: company?.signatureData ? (/* @__PURE__ */ new Date()).toISOString() : void 0,
    notes: params.notes || payment?.notes || "Kwitansi sah ini dicetak otomatis dari sistem keuangan terintegrasi.",
    ...overrides
  });
}
var THEME_COLOR_PRESETS = {
  navy: {
    name: "Tamima Navy (Default)",
    primary: "#0f284e",
    accent: "#d97706",
    bgSoft: "#f8fafc",
    border: "#16325c"
  },
  emerald: {
    name: "Emerald Syariah (Umrah)",
    primary: "#065f46",
    accent: "#b45309",
    bgSoft: "#f0fdf4",
    border: "#047857"
  },
  royal: {
    name: "Royal Sapphire",
    primary: "#1e3a8a",
    accent: "#0284c7",
    bgSoft: "#eff6ff",
    border: "#1d4ed8"
  },
  amber: {
    name: "Warm Gold / Bronze",
    primary: "#78350f",
    accent: "#d97706",
    bgSoft: "#fffbeb",
    border: "#92400e"
  },
  crimson: {
    name: "Executive Crimson",
    primary: "#881337",
    accent: "#e11d48",
    bgSoft: "#fff1f2",
    border: "#9f1239"
  },
  monochrome: {
    name: "Monochrome Minimalist",
    primary: "#18181b",
    accent: "#52525b",
    bgSoft: "#f4f4f5",
    border: "#27272a"
  }
};
var DEFAULT_DOCUMENT_DESIGN = {
  themeColor: "navy",
  primaryColor: "#0f284e",
  accentColor: "#d97706",
  fontFamily: "sans",
  density: "standard",
  headerStyle: "corporate",
  showLogo: true,
  showHeaderCompanyDetails: true,
  showLegalName: true,
  showLicenseKemenag: true,
  showTaxNumber: true,
  showBankDetails: true,
  showQrStamp: true,
  showStamp: true,
  showSignature: true,
  showWatermark: false,
  watermarkType: "none",
  customWatermarkText: "TAMIMA OFFICIAL",
  watermarkOpacity: 0.08,
  showTerms: true,
  receiptBorderStyle: "guilloche",
  clShowFlightDetails: true,
  clShowHotelsTable: true,
  clShowTransport: true,
  clShowHhr: true,
  clShowVisaHandling: true,
  clShowFinancialRecap: true,
  paperPaddingMm: 8
};
function normalizeDocumentDesign(raw) {
  if (!raw || typeof raw !== "object") return { ...DEFAULT_DOCUMENT_DESIGN };
  const theme = raw.themeColor && THEME_COLOR_PRESETS[raw.themeColor] ? raw.themeColor : DEFAULT_DOCUMENT_DESIGN.themeColor;
  const preset = THEME_COLOR_PRESETS[theme];
  return {
    themeColor: theme,
    primaryColor: typeof raw.primaryColor === "string" && raw.primaryColor ? raw.primaryColor : preset.primary,
    accentColor: typeof raw.accentColor === "string" && raw.accentColor ? raw.accentColor : preset.accent,
    fontFamily: ["sans", "serif", "mono"].includes(raw.fontFamily) ? raw.fontFamily : DEFAULT_DOCUMENT_DESIGN.fontFamily,
    density: ["compact", "standard", "spacious"].includes(raw.density) ? raw.density : DEFAULT_DOCUMENT_DESIGN.density,
    headerStyle: ["corporate", "modern", "minimal"].includes(raw.headerStyle) ? raw.headerStyle : DEFAULT_DOCUMENT_DESIGN.headerStyle,
    showLogo: raw.showLogo ?? DEFAULT_DOCUMENT_DESIGN.showLogo,
    showHeaderCompanyDetails: raw.showHeaderCompanyDetails ?? DEFAULT_DOCUMENT_DESIGN.showHeaderCompanyDetails,
    showLegalName: raw.showLegalName ?? DEFAULT_DOCUMENT_DESIGN.showLegalName,
    showLicenseKemenag: raw.showLicenseKemenag ?? DEFAULT_DOCUMENT_DESIGN.showLicenseKemenag,
    showTaxNumber: raw.showTaxNumber ?? DEFAULT_DOCUMENT_DESIGN.showTaxNumber,
    showBankDetails: raw.showBankDetails ?? DEFAULT_DOCUMENT_DESIGN.showBankDetails,
    showQrStamp: raw.showQrStamp ?? DEFAULT_DOCUMENT_DESIGN.showQrStamp,
    showStamp: raw.showStamp ?? DEFAULT_DOCUMENT_DESIGN.showStamp,
    showSignature: raw.showSignature ?? DEFAULT_DOCUMENT_DESIGN.showSignature,
    showWatermark: raw.showWatermark ?? DEFAULT_DOCUMENT_DESIGN.showWatermark,
    watermarkType: ["none", "lunas", "paid", "draft", "official", "custom"].includes(raw.watermarkType) ? raw.watermarkType : DEFAULT_DOCUMENT_DESIGN.watermarkType,
    customWatermarkText: typeof raw.customWatermarkText === "string" ? raw.customWatermarkText : DEFAULT_DOCUMENT_DESIGN.customWatermarkText,
    watermarkOpacity: typeof raw.watermarkOpacity === "number" ? Math.max(0.02, Math.min(0.4, raw.watermarkOpacity)) : DEFAULT_DOCUMENT_DESIGN.watermarkOpacity,
    showTerms: raw.showTerms ?? DEFAULT_DOCUMENT_DESIGN.showTerms,
    receiptBorderStyle: ["guilloche", "double", "clean", "modern"].includes(raw.receiptBorderStyle) ? raw.receiptBorderStyle : DEFAULT_DOCUMENT_DESIGN.receiptBorderStyle,
    clShowFlightDetails: raw.clShowFlightDetails ?? DEFAULT_DOCUMENT_DESIGN.clShowFlightDetails,
    clShowHotelsTable: raw.clShowHotelsTable ?? DEFAULT_DOCUMENT_DESIGN.clShowHotelsTable,
    clShowTransport: raw.clShowTransport ?? DEFAULT_DOCUMENT_DESIGN.clShowTransport,
    clShowHhr: raw.clShowHhr ?? DEFAULT_DOCUMENT_DESIGN.clShowHhr,
    clShowVisaHandling: raw.clShowVisaHandling ?? DEFAULT_DOCUMENT_DESIGN.clShowVisaHandling,
    clShowFinancialRecap: raw.clShowFinancialRecap ?? DEFAULT_DOCUMENT_DESIGN.clShowFinancialRecap,
    paperPaddingMm: typeof raw.paperPaddingMm === "number" ? Math.max(4, Math.min(20, raw.paperPaddingMm)) : DEFAULT_DOCUMENT_DESIGN.paperPaddingMm
  };
}

// src/lib/hotel-master.ts
var DEFAULT_HOTEL_MASTER = [
  // MAKKAH
  { id: "hm-mak-1", name: "Pullman Zamzam Makkah", city: "Makkah", stars: 5, distance: "0 m \xB7 Pelataran Haram", area: "Clock Tower / Ajyad" },
  { id: "hm-mak-2", name: "Fairmont Makkah Clock Royal Tower", city: "Makkah", stars: 5, distance: "0 m \xB7 Pelataran Haram", area: "Clock Tower" },
  { id: "hm-mak-3", name: "Swissotel Makkah", city: "Makkah", stars: 5, distance: "0 m \xB7 Pelataran Haram", area: "Ajyad / Clock Tower" },
  { id: "hm-mak-4", name: "Swissotel Al Maqam Makkah", city: "Makkah", stars: 5, distance: "0 m \xB7 Akses Langsung Haram", area: "Ibrahim Al Khalil" },
  { id: "hm-mak-5", name: "Hilton Suites Jabal Omar Makkah", city: "Makkah", stars: 5, distance: "50 m \xB7 Pelataran Haram", area: "Jabal Omar" },
  { id: "hm-mak-6", name: "Villa Hilton Makkah", city: "Makkah", stars: 5, distance: "50 m \xB7 Pelataran Haram", area: "Jabal Omar" },
  { id: "hm-mak-7", name: "Conrad Jabal Omar Makkah", city: "Makkah", stars: 5, distance: "60 m \xB7 Pelataran Haram", area: "Jabal Omar" },
  { id: "hm-mak-8", name: "Hyatt Regency Jabal Omar Makkah", city: "Makkah", stars: 5, distance: "40 m \xB7 Pelataran Haram", area: "Jabal Omar" },
  { id: "hm-mak-9", name: "Dar Al Tawhid InterContinental Makkah", city: "Makkah", stars: 5, distance: "0 m \xB7 Depan Gerbang Raja Fahd", area: "Pelataran Haram" },
  { id: "hm-mak-10", name: "Anjum Hotel Makkah", city: "Makkah", stars: 5, distance: "120 m \xB7 Terowongan Masjidil Haram", area: "Umm Al Qura" },
  { id: "hm-mak-11", name: "Le Meridien Makkah", city: "Makkah", stars: 5, distance: "100 m \xB7 Pelataran Haram", area: "Ajyad" },
  { id: "hm-mak-12", name: "Elaf Kinda Hotel Makkah", city: "Makkah", stars: 5, distance: "80 m \xB7 Pelataran Haram", area: "Ibrahim Al Khalil" },
  { id: "hm-mak-13", name: "Al Shohada Hotel Makkah", city: "Makkah", stars: 4, distance: "350 m \xB7 Ajyad", area: "Ajyad" },
  { id: "hm-mak-14", name: "Grand Makkah Hotel", city: "Makkah", stars: 4, distance: "450 m \xB7 Ring Road", area: "Jarwal" },
  // MADINAH
  { id: "hm-med-1", name: "Jowarrad Arrasyaid Madinah", city: "Madinah", stars: 4, distance: "120 m \xB7 Pelataran Nabawi", area: "Markaziyah" },
  { id: "hm-med-2", name: "Anwar Al Madinah M\xF6venpick", city: "Madinah", stars: 5, distance: "50 m \xB7 Pelataran Nabawi", area: "Central Area Utara" },
  { id: "hm-med-3", name: "Dar Al Taqwa Hotel Madinah", city: "Madinah", stars: 5, distance: "0 m \xB7 Depan Pelataran Wanita", area: "Central Area" },
  { id: "hm-med-4", name: "Pullman Zamzam Madinah", city: "Madinah", stars: 5, distance: "150 m \xB7 Bab Al Salam", area: "Central Area Selatan" },
  { id: "hm-med-5", name: "The Oberoi Madinah", city: "Madinah", stars: 5, distance: "0 m \xB7 Depan Gerbang Nabawi", area: "Northern Central" },
  { id: "hm-med-6", name: "Crowne Plaza Madinah", city: "Madinah", stars: 5, distance: "100 m \xB7 Pintu 7 Nabawi", area: "King Faisal Rd" },
  { id: "hm-med-7", name: "Frontel Al Harithia Hotel Madinah", city: "Madinah", stars: 5, distance: "80 m \xB7 Pelataran Utara", area: "Markaziyah" },
  { id: "hm-med-8", name: "Millennium Al Aqeeq Madinah", city: "Madinah", stars: 5, distance: "100 m \xB7 Pelataran Nabawi", area: "Musab Bin Umair" },
  { id: "hm-med-9", name: "Sofitel Shahd Al Madinah", city: "Madinah", stars: 5, distance: "60 m \xB7 Pintu Utama Nabawi", area: "Markaziyah" },
  { id: "hm-med-10", name: "Dallah Taibah Hotel Madinah", city: "Madinah", stars: 4, distance: "90 m \xB7 Gerbang Wanita", area: "Markaziyah" },
  { id: "hm-med-11", name: "Emaar Royal Hotel Al Madinah", city: "Madinah", stars: 4, distance: "150 m \xB7 Pelataran Utara", area: "Markaziyah" },
  { id: "hm-med-12", name: "Al Ritz Al Madinah Hotel", city: "Madinah", stars: 3, distance: "250 m \xB7 Markaziyah", area: "Markaziyah" },
  // JEDDAH
  { id: "hm-jed-1", name: "Movenpick Hotel Jeddah", city: "Jeddah", stars: 5, distance: "Pusat Kota Jeddah", area: "Al Hamra" },
  { id: "hm-jed-2", name: "Casablanca Grand Hotel Jeddah", city: "Jeddah", stars: 5, distance: "15 mnt Bandara KAIA", area: "Al Zahra" }
];
function normalizeHotelCity(rawCity, hotelNameFallback) {
  const combined = `${rawCity || ""} ${hotelNameFallback || ""}`.toLowerCase();
  if (/\b(makkah|mecca|mak|haram|ajyad|jabal omar)\b/.test(combined)) return "Makkah";
  if (/\b(madinah|medina|med|nabawi|taibah|markaziyah)\b/.test(combined)) return "Madinah";
  if (/\b(jeddah|jed)\b/.test(combined)) return "Jeddah";
  if (/\b(riyadh|ruh)\b/.test(combined)) return "Riyadh";
  if (/\b(taif|tif)\b/.test(combined)) return "Taif";
  const cleaned = String(rawCity || "").trim();
  return cleaned ? cleaned.slice(0, 40) : "Makkah";
}
function sanitizeHotelMasterList(input) {
  if (!Array.isArray(input)) return [];
  const seen = /* @__PURE__ */ new Set();
  const out = [];
  for (let i = 0; i < input.length && out.length < 500; i++) {
    const raw = input[i];
    if (!raw) continue;
    let name = "";
    let city = "";
    let stars;
    let distance;
    let area;
    let id = "";
    if (typeof raw === "string") {
      name = raw.trim();
      city = normalizeHotelCity("", name);
    } else if (typeof raw === "object") {
      const obj = raw;
      name = String(obj.name ?? obj.hotelName ?? obj.nama ?? "").trim();
      city = normalizeHotelCity(String(obj.city ?? obj.kota ?? ""), name);
      const starNum = Number(obj.stars ?? obj.bintang);
      if (Number.isFinite(starNum) && starNum >= 1 && starNum <= 7) {
        stars = Math.round(starNum);
      }
      const distStr = String(obj.distance ?? obj.jarak ?? "").trim();
      if (distStr) distance = distStr.slice(0, 80);
      const areaStr = String(obj.area ?? obj.lokasi ?? "").trim();
      if (areaStr) area = areaStr.slice(0, 80);
      id = String(obj.id ?? "").trim();
    }
    name = name.slice(0, 140);
    if (!name) continue;
    const dedupeKey = `${name.toLowerCase()}::${city.toLowerCase()}`;
    if (seen.has(dedupeKey)) continue;
    seen.add(dedupeKey);
    out.push({
      id: id && /^[a-zA-Z0-9_-]{2,48}$/.test(id) ? id : `hm-${i + 1}-${name.toLowerCase().replace(/[^a-z0-9]+/g, "-").slice(0, 20)}`,
      name,
      city,
      ...stars ? { stars } : {},
      ...distance ? { distance } : {},
      ...area ? { area } : {}
    });
  }
  return out;
}

// src/lib/finance.ts
var ASIA_SPECIAL_RATE = 4650;
function calcBooking(service, quantities, sellRate, costRate, sellCurrency = "SAR", costCurrency = "SAR", extra = {}) {
  const { sell, hpp } = SERVICE_FORMULAS[service].compute(quantities, sellRate, costRate);
  const details = { quantities, sellRate, costRate, sellCurrency, costCurrency, ...extra };
  return { sell: sell.toFixed(2), hpp: hpp.toFixed(2), serviceDetails: JSON.stringify(details) };
}
var DEFAULT_COMPANY_PROFILE = {
  companyName: "TAMIMA HAJJ & UMRAH SERVICE",
  legalName: "PT. TAMIMA JAYA WISATA",
  registrationNumber: "",
  taxNumber: "",
  email: "",
  phone: "0811-363838-115 / 085-220099-694",
  fax: "-",
  website: "",
  address: "JogloSemar Building, Jl. Magelang No.KM.7 LOT A3",
  city: "Yogyakarta",
  country: "Daerah Istimewa Yogyakarta",
  postalCode: "55285",
  bankName: "Bank Mandiri",
  bankAccountName: "PT. TAMIMA JAYA WISATA",
  bankAccountNumber: "1370008001698",
  iban: "",
  invoiceFooter: "Nota: Pembayaran melalui akun Bank Mandiri a.n PT. TAMIMA JAYA WISATA No. Rek. 1370008001698",
  productDetail: "Extra Route / Land dalam diluar rute bus dalam paket VISA + BUS dan dikenakan charge tambahan.",
  termsText: "Pembayaran DP minimal sesuai ketentuan 30%.\nPelunasan paling lambat H-15 sebelum tanggal keberangkatan.\nDeposit Non-refundable, apabila pembatalan dari pihak travel.\nPembayaran USD & SAR menggunakan estimasi nilai tukar RUPIAH yang berlaku.\nPembatalan secara sepihak akan dikenakan Charge Penalty sebesar 30% dari booking.",
  importantNotice: "PENTING: VISA ALL IN (VISA UMROH + BUS) TIDAK TERMASUK TASREEN RAUDHA",
  logoData: "",
  faviconData: "",
  stampData: "",
  signatureData: "",
  signerName: "H. Ahmad Fauzi, S.E.",
  signerRole: "Direktur Operasional & Keuangan"
};
var SAFE_IMAGE_DATA_URL_RE = /^data:image\/(png|jpeg|jpg|webp|x-icon|vnd\.microsoft\.icon);base64,[A-Za-z0-9+/]+={0,2}$/i;
var BRANDING_ASSET_REF_RE = /^\/api\/settings\/asset\/(logo|favicon|stamp|signature)(\?.*)?$/i;
var ASSET_FIELD_BY_KIND = {
  logo: "logoData",
  favicon: "faviconData",
  stamp: "stampData",
  signature: "signatureData"
};
function isBrandingAssetRef(value, expectedKind) {
  if (typeof value !== "string") return false;
  const match = value.trim().match(BRANDING_ASSET_REF_RE);
  if (!match) return false;
  return expectedKind ? match[1].toLowerCase() === expectedKind : true;
}
function sanitizeSafeImageDataUrl(value, maxLen = 4e6) {
  if (typeof value !== "string") return "";
  const trimmed = value.trim();
  if (!trimmed || trimmed.length > maxLen) return "";
  return SAFE_IMAGE_DATA_URL_RE.test(trimmed) ? trimmed : "";
}
function toBrandingAssetUrl(kind, dataUrl) {
  if (!dataUrl) return "";
  const hash = createHash("sha256").update(dataUrl).digest("hex").slice(0, 12);
  return `/api/settings/asset/${kind}?v=${hash}`;
}
async function getCompanyBrandingAsset(kind) {
  await ensureSeed();
  const [row] = await db.select({ value: appSettings.value }).from(appSettings).where(eq(appSettings.key, "companyProfile")).limit(1);
  if (!row?.value) return null;
  try {
    const parsed = JSON.parse(row.value);
    const raw = sanitizeSafeImageDataUrl(parsed?.[ASSET_FIELD_BY_KIND[kind]], 4e6);
    if (!raw) return null;
    const match = raw.match(/^data:(image\/[a-z0-9.+-]+);base64,([A-Za-z0-9+/]+={0,2})$/i);
    if (!match) return null;
    const buffer = Buffer.from(match[2], "base64");
    const etag = createHash("sha256").update(raw).digest("hex").slice(0, 24);
    return {
      buffer,
      mimeType: match[1].toLowerCase() === "image/jpg" ? "image/jpeg" : match[1].toLowerCase(),
      etag
    };
  } catch {
    return null;
  }
}
async function getSettings(options = {}) {
  const assetMode = options.assetMode ?? "data";
  await ensureSeed();
  const rows = await db.select().from(appSettings);
  const map = Object.fromEntries(rows.map((r) => [r.key, r.value]));
  let visaProducts = DEFAULT_VISA_PRODUCTS;
  try {
    const parsed = JSON.parse(map.visaProducts || "[]");
    if (Array.isArray(parsed) && parsed.length && parsed.every((x) => typeof x === "string")) visaProducts = parsed.slice(0, 12);
  } catch {
  }
  const fullGroup = Number(map.fullGroup);
  const chargeSeat = Number(map.chargeSeat);
  const hppVisaOnly = Number(map.hppVisaOnly);
  let companyProfile = DEFAULT_COMPANY_PROFILE;
  try {
    const parsed = JSON.parse(map.companyProfile || "{}");
    if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) {
      const textKeys = Object.keys(DEFAULT_COMPANY_PROFILE).filter((k) => !["logoData", "faviconData", "stampData", "signatureData"].includes(k));
      const rawLogo = sanitizeSafeImageDataUrl(parsed.logoData, 4e6);
      const rawFavicon = sanitizeSafeImageDataUrl(parsed.faviconData, 2e6);
      const rawStamp = sanitizeSafeImageDataUrl(parsed.stampData, 4e6);
      const rawSignature = sanitizeSafeImageDataUrl(parsed.signatureData, 4e6);
      companyProfile = {
        ...DEFAULT_COMPANY_PROFILE,
        ...Object.fromEntries(textKeys.map((key) => [key, String(parsed[key] ?? DEFAULT_COMPANY_PROFILE[key]).slice(0, 2e3)])),
        logoData: assetMode === "url" ? toBrandingAssetUrl("logo", rawLogo) : rawLogo,
        faviconData: assetMode === "url" ? toBrandingAssetUrl("favicon", rawFavicon) : rawFavicon,
        stampData: assetMode === "url" ? toBrandingAssetUrl("stamp", rawStamp) : rawStamp,
        signatureData: assetMode === "url" ? toBrandingAssetUrl("signature", rawSignature) : rawSignature,
        signerName: typeof parsed.signerName === "string" ? parsed.signerName.slice(0, 180) : DEFAULT_COMPANY_PROFILE.signerName,
        signerRole: typeof parsed.signerRole === "string" ? parsed.signerRole.slice(0, 180) : DEFAULT_COMPANY_PROFILE.signerRole
      };
    }
  } catch {
  }
  let documentDesign = DEFAULT_DOCUMENT_DESIGN;
  try {
    const parsed = JSON.parse(map.documentDesign || "{}");
    if (parsed && typeof parsed === "object") {
      documentDesign = normalizeDocumentDesign(parsed);
    }
  } catch {
  }
  let hotelMaster = DEFAULT_HOTEL_MASTER;
  try {
    if (map.hotelMaster) {
      const parsed = JSON.parse(map.hotelMaster);
      const cleaned = sanitizeHotelMasterList(parsed);
      if (cleaned.length > 0) {
        hotelMaster = cleaned;
      }
    }
  } catch {
  }
  return {
    visaProducts,
    fullGroup: Number.isFinite(fullGroup) && fullGroup > 0 ? Math.floor(fullGroup) : DEFAULT_FULL_GROUP,
    chargeSeat: Number.isFinite(chargeSeat) && chargeSeat >= 0 ? chargeSeat : DEFAULT_CHARGE_SEAT,
    hppVisaOnly: Number.isFinite(hppVisaOnly) && hppVisaOnly >= 0 ? hppVisaOnly : DEFAULT_HPP_VISA_ONLY,
    companyProfile,
    documentDesign,
    hotelMaster
  };
}
function resolveIncomingBrandingAsset(incoming, existingRaw, kind, maxLen) {
  if (isBrandingAssetRef(incoming, kind)) {
    return sanitizeSafeImageDataUrl(existingRaw, maxLen);
  }
  return sanitizeSafeImageDataUrl(incoming, maxLen);
}
async function saveSettings(patch, options = {}) {
  await ensureSeed();
  const entries = [];
  if (patch.visaProducts !== void 0) entries.push(["visaProducts", JSON.stringify(patch.visaProducts)]);
  if (patch.fullGroup !== void 0) entries.push(["fullGroup", String(patch.fullGroup)]);
  if (patch.chargeSeat !== void 0) entries.push(["chargeSeat", String(patch.chargeSeat)]);
  if (patch.hppVisaOnly !== void 0) entries.push(["hppVisaOnly", String(patch.hppVisaOnly)]);
  if (patch.companyProfile !== void 0) {
    const existingRaw = (await getSettings({ assetMode: "data" })).companyProfile;
    const safeProfile = {
      ...patch.companyProfile,
      logoData: resolveIncomingBrandingAsset(patch.companyProfile.logoData, existingRaw.logoData, "logo", 4e6),
      faviconData: resolveIncomingBrandingAsset(patch.companyProfile.faviconData, existingRaw.faviconData, "favicon", 2e6),
      stampData: resolveIncomingBrandingAsset(patch.companyProfile.stampData, existingRaw.stampData, "stamp", 4e6),
      signatureData: resolveIncomingBrandingAsset(patch.companyProfile.signatureData, existingRaw.signatureData, "signature", 4e6)
    };
    entries.push(["companyProfile", JSON.stringify(safeProfile)]);
  }
  if (patch.documentDesign !== void 0) entries.push(["documentDesign", JSON.stringify(patch.documentDesign)]);
  if (patch.hotelMaster !== void 0) {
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
var n = (value) => Number(value || 0);
var today = () => (/* @__PURE__ */ new Date()).toISOString().slice(0, 10);
var daysAgo = (days) => {
  const d = /* @__PURE__ */ new Date();
  d.setDate(d.getDate() - days);
  return d.toISOString().slice(0, 10);
};
var isSeeded = false;
var seedPromise = null;
async function ensureSeed() {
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
        const existing = await tx.select({ count: sql`count(*)` }).from(parties);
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
          { key: "hotelMaster", value: JSON.stringify(DEFAULT_HOTEL_MASTER) }
        ]).onConflictDoNothing();
        const ps = await tx.insert(parties).values([
          {
            name: "Al Madinah Travel",
            kind: "client",
            code: "CL-001",
            email: "finance@almadinah.travel",
            phone: "+966 12 555 0141",
            address: "King Fahd Road, Al Aziziyah",
            city: "Makkah",
            country: "Saudi Arabia",
            website: "almadinah.travel",
            taxNumber: "310225884700003",
            status: "Active",
            picName: "Khalid Al-Harbi",
            picRole: "Finance Manager",
            picPhone: "+966 55 214 8890",
            picEmail: "khalid@almadinah.travel",
            billingAddress: "King Fahd Road, Al Aziziyah, Makkah 24231",
            paymentTerms: 14,
            preferredCurrency: "SAR",
            bankName: "Al Rajhi Bank",
            bankAccountName: "Al Madinah Travel Est.",
            bankAccountNumber: "SA03 8000 0000 6080 1016 7519"
          },
          {
            name: "Barakah Tours",
            kind: "client",
            code: "CL-002",
            email: "accounts@barakahtours.com",
            phone: "+62 21 555 8821",
            address: "Jl. Casablanca Raya Kav. 88",
            city: "Jakarta",
            country: "Indonesia",
            website: "barakahtours.com",
            taxNumber: "01.234.567.8-092.000",
            status: "Active",
            picName: "Siti Rahmawati",
            picRole: "Accounting Lead",
            picPhone: "+62 812 8877 4412",
            picEmail: "siti@barakahtours.com",
            billingAddress: "Jl. Casablanca Raya Kav. 88, Jakarta 12870",
            paymentTerms: 21,
            preferredCurrency: "SAR",
            bankName: "Bank Central Asia",
            bankAccountName: "PT Barakah Tours",
            bankAccountNumber: "5421 889 007"
          },
          {
            name: "Nusantara Umrah",
            kind: "client",
            code: "CL-003",
            email: "finance@nusantara.co.id",
            phone: "+62 31 555 2210",
            address: "Jl. Raya Darmo No. 45",
            city: "Surabaya",
            country: "Indonesia",
            website: "nusantara.co.id",
            taxNumber: "02.555.871.4-612.000",
            status: "Active",
            picName: "Ahmad Fauzi",
            picRole: "Operations Director",
            picPhone: "+62 811 3320 9087",
            picEmail: "ahmad@nusantara.co.id",
            billingAddress: "Jl. Raya Darmo No. 45, Surabaya 60241",
            paymentTerms: 30,
            preferredCurrency: "SAR",
            bankName: "Bank Mandiri",
            bankAccountName: "CV Nusantara Umrah",
            bankAccountNumber: "1400 0988 7711"
          },
          {
            name: "Hilton Makkah Convention",
            kind: "vendor",
            code: "VN-001",
            email: "billing@hiltonmakkah.com",
            phone: "+966 12 555 9900",
            address: "Ibrahim Al Khalil Street",
            city: "Makkah",
            country: "Saudi Arabia",
            website: "hiltonmakkah.com",
            taxNumber: "310441226500003",
            status: "Active",
            picName: "Mansour Al-Otaibi",
            picRole: "Group Reservations",
            picPhone: "+966 54 661 2233",
            picEmail: "mansour@hiltonmakkah.com",
            billingAddress: "Ibrahim Al Khalil Street, Makkah 24231",
            paymentTerms: 30,
            preferredCurrency: "SAR",
            bankName: "Saudi National Bank",
            bankAccountName: "Hilton Makkah Convention",
            bankAccountNumber: "SA44 2000 0001 2345 6789 1234"
          },
          {
            name: "Saudi Visa Services",
            kind: "vendor",
            code: "VN-002",
            email: "billing@saudivisa.com",
            phone: "+966 11 555 7742",
            address: "Olaya District, Prince Mohammed Bin Abdulaziz Rd",
            city: "Riyadh",
            country: "Saudi Arabia",
            website: "saudivisa.com",
            taxNumber: "310778811200003",
            status: "Active",
            picName: "Norah Al-Qahtani",
            picRole: "Billing Officer",
            picPhone: "+966 50 887 4410",
            picEmail: "norah@saudivisa.com",
            billingAddress: "Olaya District, Riyadh 12212",
            paymentTerms: 15,
            preferredCurrency: "SAR",
            bankName: "Riyad Bank",
            bankAccountName: "Saudi Visa Services Co.",
            bankAccountNumber: "SA21 8030 0000 6010 1100 3352"
          },
          {
            name: "Haramain Rail",
            kind: "vendor",
            code: "VN-003",
            email: "accounts@haramainrail.sa",
            phone: "+966 12 555 3320",
            address: "Haramain High Speed Railway Station",
            city: "Jeddah",
            country: "Saudi Arabia",
            website: "haramainrail.sa",
            taxNumber: "310990011400003",
            status: "Active",
            picName: "Faisal Al-Zahrani",
            picRole: "Corporate Sales",
            picPhone: "+966 56 220 7788",
            picEmail: "faisal@haramainrail.sa",
            billingAddress: "Haramain Railway Station, Jeddah 23821",
            paymentTerms: 21,
            preferredCurrency: "SAR",
            bankName: "Saudi British Bank",
            bankAccountName: "Haramain Rail Authority",
            bankAccountNumber: "SA11 4500 0000 9876 5432 1001"
          },
          {
            name: "Al Safwa Transport",
            kind: "vendor",
            code: "VN-004",
            email: "finance@alsafwa.sa",
            phone: "+966 12 555 1188",
            address: "Misfalah Road, Al Taneem",
            city: "Makkah",
            country: "Saudi Arabia",
            website: "alsafwa.sa",
            taxNumber: "310112244700003",
            status: "Active",
            picName: "Tariq Al-Ghamdi",
            picRole: "Fleet Coordinator",
            picPhone: "+966 53 990 1122",
            picEmail: "tariq@alsafwa.sa",
            billingAddress: "Misfalah Road, Al Taneem, Makkah 24246",
            paymentTerms: 30,
            preferredCurrency: "SAR",
            bankName: "Bank AlJazira",
            bankAccountName: "Al Safwa Transport Co.",
            bankAccountNumber: "SA07 6080 0000 2011 5566 7788"
          },
          {
            name: "Agent B",
            kind: "client",
            code: "CL-010",
            email: "finance@agentb.co.id",
            phone: "+62 21 555 3344",
            address: "Jl. MH Thamrin No. 10",
            city: "Jakarta",
            country: "Indonesia",
            website: "agentb.co.id",
            taxNumber: "03.777.123.4-021.000",
            status: "Active",
            picName: "Budi Santoso",
            picRole: "Finance Manager",
            picPhone: "+62 812 5550 1122",
            picEmail: "budi@agentb.co.id",
            billingAddress: "Jl. MH Thamrin No. 10, Jakarta 10350",
            paymentTerms: 14,
            preferredCurrency: "IDR",
            bankName: "Bank Central Asia",
            bankAccountName: "PT Agent B Wisata",
            bankAccountNumber: "8210 445 667"
          },
          {
            name: "Vendor A",
            kind: "vendor",
            code: "VN-010",
            email: "billing@vendora.sa",
            phone: "+966 12 555 6677",
            address: "Ajyad Street, Al Haram District",
            city: "Makkah",
            country: "Saudi Arabia",
            website: "vendora.sa",
            taxNumber: "310556677800003",
            status: "Active",
            picName: "Adel Al-Shammari",
            picRole: "Accounts Receivable",
            picPhone: "+966 55 778 9900",
            picEmail: "adel@vendora.sa",
            billingAddress: "Ajyad Street, Makkah 24231",
            paymentTerms: 7,
            preferredCurrency: "SAR",
            bankName: "Al Rajhi Bank",
            bankAccountName: "Vendor A Services Est.",
            bankAccountNumber: "SA55 8000 0000 1122 3344 5566"
          }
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
          { code: "2200", name: "Customer Advance", type: "LIABILITY", currency: "IDR" }
        ]).returning();
        const rm = await tx.insert(remittances).values([
          {
            name: "ASIA Remittance",
            code: "RM-001",
            status: "Active",
            email: "ops@asiaremit.com",
            phone: "+62 21 555 9900",
            address: "Jl. Pintu Besar Selatan No. 3",
            city: "Jakarta",
            country: "Indonesia",
            picName: "Hendra Wijaya",
            picRole: "Settlement Officer",
            picPhone: "+62 812 9900 1122",
            picEmail: "hendra@asiaremit.com",
            bankName: "Bank Central Asia",
            bankAccountName: "PT ASIA Remit Nusantara",
            bankAccountNumber: "8990 1122 334",
            defaultRate: "4650",
            feeNote: "Jasa antar cash \xB7 kurs spesial"
          },
          {
            name: "Gulf Express Remit",
            code: "RM-002",
            status: "Active",
            email: "support@gulfexpress.sa",
            phone: "+966 12 555 2211",
            address: "Al Hamra District, Palestine Road",
            city: "Jeddah",
            country: "Saudi Arabia",
            picName: "Salem Al-Harbi",
            picRole: "Cash Delivery Lead",
            picPhone: "+966 55 123 7788",
            picEmail: "salem@gulfexpress.sa",
            bankName: "Saudi National Bank",
            bankAccountName: "Gulf Express Remit Co.",
            bankAccountNumber: "SA12 2000 0001 1111 2222 3333",
            defaultRate: "4600",
            feeNote: "Same-day cash delivery \xB7 Makkah & Jeddah"
          }
        ]).returning();
        const bs = await tx.insert(bookings).values([
          { reference: "BK-2026-0048", service: "Hotel", description: "Makkah accommodation \xB7 4 rooms \xD7 10 nights", clientId: ps[0].id, vendorId: ps[3].id, currency: "SAR", clientCurrency: "SAR", vendorCurrency: "SAR", ...calcBooking("Hotel", { rooms: 4, nights: 10 }, 250, 175), invoiceDate: daysAgo(18), status: "Confirmed" },
          { reference: "BK-2026-0047", service: "Visa", description: "Umrah visa processing \xB7 25 pax", clientId: ps[1].id, vendorId: ps[4].id, currency: "SAR", clientCurrency: "SAR", vendorCurrency: "SAR", ...calcBooking("Visa", { pax: 25 }, 340, 228), invoiceDate: daysAgo(14), status: "Confirmed" },
          { reference: "BK-2026-0046", service: "Haramain", description: "Makkah\u2013Madinah rail tickets \xB7 20 pax", clientId: ps[2].id, vendorId: ps[5].id, currency: "SAR", clientCurrency: "SAR", vendorCurrency: "SAR", ...calcBooking("Haramain", { pax: 20 }, 310, 230), invoiceDate: daysAgo(10), status: "In progress" },
          { reference: "BK-2026-0045", service: "Vehicle", description: "Airport transfer and private coach \xB7 2 vehicles \xD7 5 days", clientId: ps[0].id, vendorId: ps[6].id, currency: "SAR", clientCurrency: "SAR", vendorCurrency: "SAR", ...calcBooking("Vehicle", { units: 2, days: 5 }, 420, 280), invoiceDate: daysAgo(7), status: "Confirmed" },
          { reference: "BK-2026-0044", service: "Ticket", description: "Group flight reservation \xB7 10 pax", clientId: ps[1].id, vendorId: ps[5].id, currency: "SAR", clientCurrency: "SAR", vendorCurrency: "SAR", ...calcBooking("Ticket", { pax: 10 }, 1150, 910), invoiceDate: daysAgo(3), status: "Pending" },
          { reference: "BK-2026-0043", service: "LA / City Tour", description: "Madinah city tour package \xB7 12 pax", clientId: ps[2].id, vendorId: ps[6].id, currency: "SAR", clientCurrency: "SAR", vendorCurrency: "SAR", ...calcBooking("LA / City Tour", { pax: 12, days: 1 }, 300, 175), invoiceDate: daysAgo(2), status: "Confirmed" },
          { reference: "BKG-2026-001", service: "Visa", description: "Umrah visa group \xB7 25 pax \xB7 Agent B", clientId: ps[7].id, vendorId: ps[8].id, currency: "IDR", clientCurrency: "IDR", vendorCurrency: "SAR", ...calcBooking("Visa", { pax: 25 }, 475e3, 80, "IDR", "SAR", { visaProduct: "Visa Group" }), invoiceDate: daysAgo(20), status: "Confirmed" },
          { reference: "BKG-UMROH-02", service: "Visa", description: "Umrah Visa + Armada \xB7 25 pax \xB7 Agent B", clientId: ps[7].id, vendorId: ps[8].id, currency: "IDR", clientCurrency: "IDR", vendorCurrency: "SAR", ...calcBooking("Visa", { pax: 25 }, 266e4, 200, "IDR", "SAR", { visaProduct: "Visa + Armada", fullGroup: 35, chargeSeat: 25, hppVisaOnly: 133, hppPerPax: visaArmadaPerPax(35, 25, 25, 133), hppCurrency: "USD" }), invoiceDate: daysAgo(16), status: "Confirmed" }
        ]).returning();
        const insertedPayments = await tx.insert(payments).values([
          { number: "PIN-26001", direction: "in", transactionDate: daysAgo(15), partyId: ps[0].id, bookingId: bs[0].id, description: "Advance payment \xB7 Makkah accommodation", currency: "SAR", amount: "6000", actualRate: "4300", baseAmount: "25800000", method: "Bank Transfer", accountId: ac[1].id, termin: 1, approvalStatus: "APPROVED" },
          { number: "POUT-26001", direction: "out", transactionDate: daysAgo(13), partyId: ps[3].id, bookingId: bs[0].id, description: "Hotel deposit \xB7 Makkah accommodation", currency: "SAR", amount: "5000", actualRate: "4310", baseAmount: "21550000", method: "Bank Transfer", accountId: ac[1].id, termin: 1, approvalStatus: "APPROVED" },
          { number: "PIN-26002", direction: "in", transactionDate: daysAgo(9), partyId: ps[1].id, bookingId: bs[1].id, description: "Visa booking payment", currency: "SAR", amount: "8500", actualRate: "4290", baseAmount: "36465000", method: "Bank Transfer", accountId: ac[1].id, termin: 1, approvalStatus: "APPROVED" },
          { number: "POUT-26002", direction: "out", transactionDate: daysAgo(7), partyId: ps[4].id, bookingId: bs[1].id, description: "Visa processing fee", currency: "SAR", amount: "5700", actualRate: "4295", baseAmount: "24481500", method: "Bank Transfer", accountId: ac[1].id, termin: 1, approvalStatus: "APPROVED" },
          { number: "PIN-26003", direction: "in", transactionDate: daysAgo(5), partyId: ps[2].id, bookingId: bs[2].id, description: "Rail ticket installment", currency: "SAR", amount: "3100", actualRate: "4320", baseAmount: "13392000", method: "Bank Transfer", accountId: ac[2].id, termin: 1, approvalStatus: "APPROVED" },
          { number: "POUT-26003", direction: "out", transactionDate: daysAgo(4), partyId: ps[5].id, bookingId: bs[2].id, description: "Haramain rail reservation", currency: "SAR", amount: "2300", actualRate: "4320", baseAmount: "9936000", method: "Bank Transfer", accountId: ac[2].id, termin: 1, approvalStatus: "APPROVED" },
          { number: "PIN-26004", direction: "in", transactionDate: daysAgo(1), partyId: ps[0].id, bookingId: bs[3].id, description: "Airport transfer advance", currency: "SAR", amount: "2100", actualRate: "4330", baseAmount: "9093000", method: "Bank Transfer", accountId: ac[1].id, termin: 1, approvalStatus: "APPROVED" },
          { number: "PIN-26005", direction: "in", transactionDate: daysAgo(12), partyId: ps[7].id, bookingId: bs[6].id, description: "Termin 1 \xB7 Agent B", currency: "IDR", amount: "4750000", actualRate: "1", baseAmount: "4750000", method: "Transfer Bank", accountId: ac[1].id, termin: 1, approvalStatus: "APPROVED" },
          { number: "PIN-26006", direction: "in", transactionDate: daysAgo(6), partyId: ps[7].id, bookingId: bs[6].id, description: "Termin 2 \xB7 Agent B", currency: "IDR", amount: "2181000", actualRate: "1", baseAmount: "2181000", method: "Transfer Bank", accountId: ac[1].id, termin: 2, approvalStatus: "APPROVED" },
          { number: "POUT-26004", direction: "out", transactionDate: daysAgo(4), partyId: ps[8].id, bookingId: bs[6].id, description: "Termin 1 \xB7 Cash via ASIA \xB7 kurs 4.650", currency: "SAR", amount: "1000", actualRate: "4650", baseAmount: "4650000", method: "Remittance", accountId: ac[0].id, termin: 1, approvalStatus: "SENT_TO_VENDOR" },
          { number: "PIN-26007", direction: "in", transactionDate: daysAgo(9), partyId: ps[7].id, bookingId: bs[7].id, description: "Termin 1 \xB7 Transfer \xB7 Agent B", currency: "IDR", amount: "30000000", actualRate: "1", baseAmount: "30000000", method: "Transfer Bank", accountId: ac[1].id, termin: 1, approvalStatus: "APPROVED" },
          { number: "POUT-26005", direction: "out", transactionDate: daysAgo(5), partyId: ps[8].id, bookingId: bs[7].id, description: "Termin 1 \xB7 Cash via ASIA Remittance \xB7 kurs 4.650", currency: "SAR", amount: "2500", actualRate: "4650", baseAmount: "11625000", method: "Remittance", accountId: ac[0].id, termin: 1, approvalStatus: "SENT_TO_VENDOR" }
        ]).returning();
        const seedPout = insertedPayments.find((p) => p.number === "POUT-26004");
        const seedUmrohPout = insertedPayments.find((p) => p.number === "POUT-26005");
        const transferRows = [];
        if (seedPout) {
          transferRows.push({ paymentId: seedPout.id, remittanceId: rm[0].id, status: "SUCCESS", sentDate: daysAgo(4), confirmedDate: daysAgo(3), notes: "Diterima Vendor A \xB7 konfirmasi ASIA" });
        }
        if (seedUmrohPout) {
          transferRows.push({ paymentId: seedUmrohPout.id, remittanceId: rm[0].id, status: "SUCCESS", sentDate: daysAgo(5), confirmedDate: daysAgo(4), notes: "Diterima vendor \xB7 termin 1 bus & visa" });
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
async function getWorkspaceData() {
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
      fileName: documents.fileName
    }).from(documents)
  ]);
  return { parties: allParties, accounts: allAccounts, bookings: allBookings, remittances: allRemittances, transfers: allTransfers, settings, documentSummaries: docSummaries, payments: allPayments.map(({ attachmentData, ...p }) => p) };
}
async function getAttachment(id) {
  return db.select({ name: payments.attachmentName, data: payments.attachmentData }).from(payments).where(eq(payments.id, id)).limit(1);
}
async function setAsNewCompany(options) {
  const companyName = String(options.companyProfile.companyName || "").trim();
  if (!companyName) {
    throw new Error("Nama perusahaan baru wajib diisi.");
  }
  const existingRaw = (await getSettings({ assetMode: "data" })).companyProfile;
  const newProfile = {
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
    logoData: resolveIncomingBrandingAsset(options.companyProfile.logoData, existingRaw.logoData, "logo", 4e6),
    faviconData: resolveIncomingBrandingAsset(options.companyProfile.faviconData, existingRaw.faviconData, "favicon", 2e6),
    stampData: resolveIncomingBrandingAsset(options.companyProfile.stampData, existingRaw.stampData, "stamp", 4e6),
    signatureData: resolveIncomingBrandingAsset(options.companyProfile.signatureData, existingRaw.signatureData, "signature", 4e6),
    signerName: options.companyProfile.signerName || "Pimpinan Perusahaan",
    signerRole: options.companyProfile.signerRole || "Direktur"
  };
  await db.transaction(async (tx) => {
    await tx.execute(sql`SELECT pg_advisory_xact_lock(7301, 2)`);
    await tx.insert(appSettings).values({ key: "companyInitialized", value: "true" }).onConflictDoUpdate({ target: appSettings.key, set: { value: "true" } });
    const shouldClearTransactions = options.clearTransactions !== false && options.clearBookingsAndInvoices !== false;
    if (shouldClearTransactions) {
      await tx.delete(remittanceTransfers);
      await tx.delete(payments);
      await tx.delete(documents);
      await tx.delete(bookings);
    }
    const shouldClearHhr = options.clearHhrTickets !== false && options.clearHhrRecords !== false;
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
    const shouldClearParties = Boolean(options.clearCrmPartners || options.clearParties);
    if (shouldClearParties) {
      await tx.delete(remittances);
      await tx.delete(parties);
    }
    const shouldResetAccounts = options.resetAccounts !== false && options.resetAccountsToCleanDefault !== false;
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
        { code: "5900", name: "Biaya Umum & Administrasi", type: "EXPENSE", currency: "IDR", openingBalance: "0" }
      ];
      await tx.insert(accounts).values(standardAccounts);
    }
    await tx.insert(appSettings).values({ key: "companyProfile", value: JSON.stringify(newProfile) }).onConflictDoUpdate({ target: appSettings.key, set: { value: JSON.stringify(newProfile) } });
    if (options.resetVisaDefaults) {
      await tx.insert(appSettings).values([
        { key: "visaProducts", value: JSON.stringify(DEFAULT_VISA_PRODUCTS) },
        { key: "fullGroup", value: String(DEFAULT_FULL_GROUP) },
        { key: "chargeSeat", value: String(DEFAULT_CHARGE_SEAT) },
        { key: "hppVisaOnly", value: String(DEFAULT_HPP_VISA_ONLY) }
      ]).onConflictDoUpdate({ target: appSettings.key, set: { value: sql`EXCLUDED.value` } });
    }
    await tx.insert(hhrAuditLog).values({
      event: "NEW_COMPANY_INITIALIZED",
      actor: options.actor || "Administrator",
      result: "SUCCESS",
      detail: `Setup Perusahaan Baru: "${companyName}". Sistem siap digunakan dari awal.`
    });
  });
  isSeeded = true;
  const updatedSettings = await getSettings({ assetMode: "url" });
  return {
    ok: true,
    companyProfile: updatedSettings.companyProfile,
    settings: updatedSettings
  };
}
async function getCompanyFullBackup() {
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
    hhrAudits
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
    db.select().from(hhrAuditLog)
  ]);
  return {
    backupVersion: 2,
    timestamp: (/* @__PURE__ */ new Date()).toISOString(),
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
    hhrAuditLog: hhrAudits
  };
}

// src/lib/hhr.ts
import { createHash as createHash2 } from "node:crypto";
import { and, asc as asc2, desc as desc2, eq as eq2, inArray, or, sql as sql2 } from "drizzle-orm";
var HHR_BOOKING_STATUSES = ["DRAFT", "CONFIRMED", "TICKETED", "CANCELLED"];
var HHR_PASSENGER_STATUSES = ["REGISTERED", "TICKETED", "BOARDED", "CANCELLED"];
var HHR_TICKET_STATUSES = ["ISSUED", "VOID", "REFUNDED", "USED"];
var HHR_DOCUMENT_TYPES = ["PDF", "CSV", "IMAGE", "QR_TEXT", "OTHER"];
var HHR_SOURCES = ["IMPORT", "SCAN", "MANUAL", "EMAIL"];
var HHR_BOOKING_SOURCES = ["IMPORT", "RECONCILIATION", "LINKED_BOOKING", "MANUAL"];
var HHR_DOCUMENT_PROCESSING_STATUSES = ["UPLOADED", "QR_PARTIAL", "QR_PROCESSED", "OCR_PARTIAL", "OCR_PROCESSED", "RECONCILED", "PROCESSING_ERROR"];
var PROCESSING_RANK = { UPLOADED: 0, QR_PARTIAL: 1, QR_PROCESSED: 2, OCR_PARTIAL: 3, OCR_PROCESSED: 4, RECONCILED: 5, PROCESSING_ERROR: 0 };
var CURRENCIES = ["IDR", "SAR", "USD"];
var MAX_HHR_FILE_BYTES = 8 * 1024 * 1024;
var ALLOWED_DOC_MIME = /* @__PURE__ */ new Set([
  "application/pdf",
  "image/png",
  "image/jpeg",
  "image/webp",
  "text/plain",
  "text/csv",
  "application/msword",
  "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  "application/vnd.ms-excel",
  "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
]);
function normalizeBookingCode(raw) {
  const code = String(raw ?? "").trim().toUpperCase().replace(/[^A-Z0-9]+/g, "-").replace(/-+/g, "-").replace(/^-|-$/g, "").slice(0, 60);
  if (!code) throw new Error("Booking code is required.");
  return code;
}
function assertStatus(value, allowed, fallback, label) {
  if (value === void 0 || value === null || value === "") return fallback;
  if (!allowed.includes(value)) throw new Error(`Invalid ${label}: ${value}.`);
  return value;
}
function assertDate(value, label) {
  if (value === void 0 || value === null || value === "") return null;
  const text2 = String(value).trim().slice(0, 10);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(text2)) throw new Error(`${label} must use YYYY-MM-DD.`);
  return text2;
}
function textOrNull(value, max) {
  const text2 = String(value ?? "").trim();
  return text2 ? text2.slice(0, max) : null;
}
function readDataUrl(fileData, allowed, label) {
  const dataUrl = String(fileData ?? "");
  const match = dataUrl.match(/^data:([A-Za-z0-9.+-]+\/[A-Za-z0-9.+-]+);base64,([A-Za-z0-9+/]*={0,2})$/);
  if (!match) throw new Error(`${label}: expected a base64 data URL.`);
  const mimeType = match[1].toLowerCase();
  if (!allowed.has(mimeType)) throw new Error(`${label}: file type ${mimeType} is not supported.`);
  const bytes = Buffer.from(match[2], "base64");
  if (!bytes.length) throw new Error(`${label}: file is empty.`);
  if (bytes.length > MAX_HHR_FILE_BYTES) throw new Error(`${label}: file must be 8 MB or smaller.`);
  return { mimeType, bytes };
}
function checksumOf(bytes) {
  return createHash2("sha256").update(bytes).digest("hex");
}
function isUniqueViolation(error) {
  if (typeof error !== "object" || error === null) return false;
  const candidate = error;
  return candidate.code === "23505" || candidate.cause?.code === "23505";
}
async function loadTree(id, executor = db) {
  const [booking] = await executor.select().from(hhrBookings).where(eq2(hhrBookings.id, id));
  if (!booking) throw new Error("HHR booking not found.");
  const client = booking.clientId ? (await executor.select({ id: parties.id, name: parties.name, code: parties.code }).from(parties).where(eq2(parties.id, booking.clientId)))[0] ?? null : null;
  const vendor = booking.vendorId ? (await executor.select({ id: parties.id, name: parties.name, code: parties.code }).from(parties).where(eq2(parties.id, booking.vendorId)))[0] ?? null : null;
  const passengers = await executor.select().from(hhrPassengers).where(eq2(hhrPassengers.hhrBookingId, id)).orderBy(hhrPassengers.id);
  const tickets = await executor.select().from(hhrTickets).where(eq2(hhrTickets.hhrBookingId, id)).orderBy(hhrTickets.id);
  const documents2 = await executor.select().from(hhrSourceDocuments).where(eq2(hhrSourceDocuments.hhrBookingId, id)).orderBy(desc2(hhrSourceDocuments.id));
  const ticketIds = tickets.map((t) => t.id);
  const ticketSources = ticketIds.length ? await executor.select({
    ticketId: hhrReconciliations.ticketId,
    reconciliationId: hhrReconciliations.id,
    sourceDocumentId: hhrReconciliations.sourceDocumentId,
    page: hhrReconciliations.page,
    primaryQrAssetId: hhrReconciliations.originalQrAssetId,
    qrAssetIds: hhrReconciliations.qrAssetIds
  }).from(hhrReconciliations).where(and(eq2(hhrReconciliations.hhrBookingId, id), inArray(hhrReconciliations.ticketId, ticketIds))).orderBy(asc2(hhrReconciliations.page)) : [];
  const qrAssets = await executor.select().from(hhrQrAssets).where(or(eq2(hhrQrAssets.hhrBookingId, id), ticketIds.length ? inArray(hhrQrAssets.hhrTicketId, ticketIds) : void 0)).orderBy(desc2(hhrQrAssets.id));
  return { booking, client, vendor, passengers, tickets, ticketSources, documents: documents2, qrAssets };
}
async function createHhrBooking(input) {
  const originalBookingCode = input.originalBookingCode === void 0 || input.originalBookingCode === null ? null : String(input.originalBookingCode);
  if (originalBookingCode !== null && originalBookingCode.length > 240) throw new Error("Original booking code must be 240 characters or fewer.");
  const bookingCode = normalizeBookingCode(input.bookingCode);
  const source = assertStatus(input.source, HHR_BOOKING_SOURCES, "MANUAL", "HHR booking source");
  const currency = input.currency === void 0 ? "SAR" : String(input.currency).toUpperCase();
  if (!CURRENCIES.includes(currency)) throw new Error("Unsupported currency.");
  const status = assertStatus(input.status, HHR_BOOKING_STATUSES, "DRAFT", "HHR booking status");
  const departureDate = assertDate(input.departureDate, "Departure date");
  const [existing] = await db.select({ id: hhrBookings.id }).from(hhrBookings).where(eq2(hhrBookings.bookingCode, bookingCode));
  if (existing) throw new Error(`Booking code ${bookingCode} already exists.`);
  for (const [id, label] of [[input.bookingId, "Booking"], [input.clientId, "Client"], [input.vendorId, "Vendor"]]) {
    if (!id) continue;
    const table = label === "Booking" ? bookings : parties;
    const [row] = await db.select({ id: table.id }).from(table).where(eq2(table.id, id));
    if (!row) throw new Error(`${label} not found.`);
  }
  if (input.clientId && input.vendorId && input.clientId === input.vendorId) throw new Error("Client and vendor must differ.");
  const passengerInputs = input.passengers ?? [];
  const ticketInputs = input.tickets ?? [];
  const seenTickets = /* @__PURE__ */ new Set();
  return db.transaction(async (tx) => {
    const [booking] = await tx.insert(hhrBookings).values({
      bookingCode,
      originalBookingCode,
      source,
      bookingId: input.bookingId ?? null,
      clientId: input.clientId ?? null,
      vendorId: input.vendorId ?? null,
      route: textOrNull(input.route, 120),
      departureDate,
      serviceClass: textOrNull(input.serviceClass, 40),
      currency,
      totalSeats: Math.max(0, Math.floor(Number(input.totalSeats) || 0)),
      status,
      notes: textOrNull(input.notes, 4e3)
    }).returning();
    const passengers = [];
    const passengerIndexes = /* @__PURE__ */ new Set();
    for (let passengerOffset = 0; passengerOffset < passengerInputs.length; passengerOffset += 1) {
      const passenger = passengerInputs[passengerOffset];
      if (!String(passenger.fullName ?? "").trim()) throw new Error("Passenger name is required.");
      const passengerIndex = passenger.passengerIndex === void 0 || passenger.passengerIndex === null ? passengerOffset + 1 : Number(passenger.passengerIndex);
      if (!Number.isInteger(passengerIndex) || passengerIndex < 1 || passengerIndexes.has(passengerIndex)) throw new Error(`Passenger index ${passenger.passengerIndex ?? passengerOffset + 1} is invalid or duplicated for booking ${bookingCode}.`);
      passengerIndexes.add(passengerIndex);
      const [row] = await tx.insert(hhrPassengers).values({
        hhrBookingId: booking.id,
        passengerIndex,
        fullName: String(passenger.fullName).trim().slice(0, 180),
        passportNumber: textOrNull(passenger.passportNumber, 60),
        nationality: textOrNull(passenger.nationality, 80),
        dateOfBirth: assertDate(passenger.dateOfBirth, "Date of birth"),
        gender: textOrNull(passenger.gender, 12),
        seatNumber: textOrNull(passenger.seatNumber, 20),
        pnr: textOrNull(passenger.pnr, 40),
        status: assertStatus(passenger.status, HHR_PASSENGER_STATUSES, "REGISTERED", "passenger status")
      }).returning();
      passengers.push(row);
    }
    const tickets = [];
    for (const ticket of ticketInputs) {
      const ticketNumber = String(ticket.ticketNumber ?? "").trim().slice(0, 60);
      if (!ticketNumber) throw new Error("Ticket number is required.");
      if (seenTickets.has(ticketNumber)) throw new Error(`Duplicate ticket number ${ticketNumber}.`);
      seenTickets.add(ticketNumber);
      let passengerId = null;
      if (ticket.passengerIndex !== void 0 && ticket.passengerIndex !== null) {
        const index2 = Number(ticket.passengerIndex);
        if (!Number.isInteger(index2) || index2 < 0 || index2 >= passengers.length) {
          throw new Error(`Passenger index ${ticket.passengerIndex} is out of range for booking ${bookingCode}.`);
        }
        passengerId = passengers[index2].id;
      } else if (ticket.hhrPassengerId) {
        passengerId = Number(ticket.hhrPassengerId);
        if (!passengers.some((p) => p.id === passengerId)) throw new Error(`Passenger ${passengerId} does not belong to booking ${bookingCode}.`);
      }
      const originalTicketNumber = String(ticket.originalTicketNumber ?? ticket.ticketNumber ?? "");
      if (!originalTicketNumber || originalTicketNumber.length > 240) throw new Error("Original ticket number is required and must be 240 characters or fewer.");
      const sourceDocumentId = ticket.sourceDocumentId ? Number(ticket.sourceDocumentId) : null;
      if (sourceDocumentId) {
        const [sourceDoc] = await tx.select({ id: hhrSourceDocuments.id, hhrBookingId: hhrSourceDocuments.hhrBookingId }).from(hhrSourceDocuments).where(eq2(hhrSourceDocuments.id, sourceDocumentId));
        if (!sourceDoc || sourceDoc.hhrBookingId !== booking.id) throw new Error("Ticket source document must belong to the same HHR booking.");
      }
      const fareCurrency = String(ticket.fareCurrency ?? booking.currency).toUpperCase();
      if (!CURRENCIES.includes(fareCurrency)) throw new Error("Unsupported fare currency.");
      const fareAmount = Number(ticket.fareAmount ?? 0);
      if (!Number.isFinite(fareAmount) || fareAmount < 0) throw new Error("Fare amount must be zero or greater.");
      let row;
      try {
        [row] = await tx.insert(hhrTickets).values({
          hhrBookingId: booking.id,
          hhrPassengerId: passengerId,
          sourceDocumentId,
          ticketNumber,
          originalTicketNumber,
          pnr: textOrNull(ticket.pnr, 40),
          route: textOrNull(ticket.route, 120),
          departureDate: assertDate(ticket.departureDate, "Departure date"),
          arrivalDate: assertDate(ticket.arrivalDate, "Arrival date"),
          serviceClass: textOrNull(ticket.serviceClass, 40),
          carriage: textOrNull(ticket.carriage, 20),
          seat: textOrNull(ticket.seat, 20),
          status: assertStatus(ticket.status, HHR_TICKET_STATUSES, "ISSUED", "ticket status"),
          fareCurrency,
          fareAmount: fareAmount.toFixed(2)
        }).returning();
      } catch (error) {
        if (isUniqueViolation(error)) throw new Error(`Ticket number ${ticketNumber} already exists.`);
        throw error;
      }
      tickets.push(row);
    }
    return loadTree(booking.id, tx);
  });
}
async function getHhrBookingTreeByCode(bookingCode) {
  const code = normalizeBookingCode(bookingCode);
  const [booking] = await db.select({ id: hhrBookings.id }).from(hhrBookings).where(eq2(hhrBookings.bookingCode, code));
  if (!booking) throw new Error(`HHR booking ${code} not found.`);
  return loadTree(booking.id);
}
async function addHhrSourceDocument(hhrBookingId, input) {
  const id = Number(hhrBookingId);
  const [booking] = await db.select({ id: hhrBookings.id }).from(hhrBookings).where(eq2(hhrBookings.id, id));
  if (!booking) throw new Error("HHR booking not found.");
  const documentType = assertStatus(input.documentType, HHR_DOCUMENT_TYPES, "OTHER", "document type");
  const source = assertStatus(input.source, HHR_SOURCES, "IMPORT", "document source");
  const processingStatus = assertStatus(input.processingStatus, HHR_DOCUMENT_PROCESSING_STATUSES, "UPLOADED", "source processing status");
  const pageCount = input.pageCount === void 0 || input.pageCount === null ? null : Math.floor(Number(input.pageCount));
  if (pageCount !== null && (!Number.isInteger(pageCount) || pageCount < 1 || pageCount > 1e4)) throw new Error("Page count must be 1\u201310000 or null.");
  const originalFileName = String(input.originalFileName ?? input.fileName ?? "");
  if (originalFileName.length > 1024) throw new Error("Original file name must be 1024 characters or fewer.");
  const uploadedBy = textOrNull(input.uploadedBy, 120) ?? "System (uploader unknown)";
  let fileSize = null;
  let checksum = null;
  let fileData = null;
  let mimeType = textOrNull(input.mimeType, 120);
  if (input.fileData) {
    const parsed = readDataUrl(input.fileData, ALLOWED_DOC_MIME, "Source document");
    fileData = String(input.fileData);
    mimeType = parsed.mimeType;
    fileSize = parsed.bytes.length;
    checksum = checksumOf(parsed.bytes);
  }
  const [row] = await db.insert(hhrSourceDocuments).values({
    hhrBookingId: id,
    documentType,
    originalFileName,
    uploadedBy,
    pageCount,
    processingStatus,
    fileName: textOrNull(input.fileName, 255),
    mimeType,
    fileSize,
    fileData,
    checksum,
    source,
    notes: textOrNull(input.notes, 4e3)
  }).returning();
  return row;
}
async function updateHhrSourceDocumentProcessing(id, patch) {
  const docId = Number(id);
  if (!Number.isInteger(docId) || docId <= 0) throw new Error("Source document id is invalid.");
  const requested = assertStatus(patch.processingStatus, HHR_DOCUMENT_PROCESSING_STATUSES, "UPLOADED", "source processing status");
  const pageCount = patch.pageCount === void 0 ? void 0 : patch.pageCount === null ? null : Math.floor(Number(patch.pageCount));
  if (pageCount !== void 0 && pageCount !== null && (!Number.isInteger(pageCount) || pageCount < 1 || pageCount > 1e4)) throw new Error("Page count must be 1\u201310000 or null.");
  return db.transaction(async (tx) => {
    const [current] = await tx.select().from(hhrSourceDocuments).where(eq2(hhrSourceDocuments.id, docId)).for("update");
    if (!current) throw new Error("HHR source document not found.");
    const status = requested === "PROCESSING_ERROR" || PROCESSING_RANK[requested] < PROCESSING_RANK[current.processingStatus] ? current.processingStatus : requested;
    const [updated] = await tx.update(hhrSourceDocuments).set({
      processingStatus: status,
      ...pageCount !== void 0 ? { pageCount: pageCount ?? current.pageCount } : {}
    }).where(eq2(hhrSourceDocuments.id, docId)).returning();
    return updated;
  });
}

// src/lib/hhr-manage.ts
import { asc as asc3, sql as sql3 } from "drizzle-orm";
var HhrManageInputError = class extends Error {
};
function parseJson(value, fallback) {
  try {
    return value ? JSON.parse(value) : fallback;
  } catch {
    return fallback;
  }
}
var sval = (fields, key) => {
  const f = fields[key];
  const v = f && f.value !== void 0 && f.value !== null ? String(f.value).trim() : "";
  return v || null;
};
async function getHhrManageData() {
  const [bookingRows, passengerRows, ticketRows, reconRows, ocrRows, qrRows, docRows, linkedRows, preRows] = await Promise.all([
    db.select().from(hhrBookings).orderBy(asc3(hhrBookings.id)),
    db.select().from(hhrPassengers).orderBy(asc3(hhrPassengers.id)),
    db.select().from(hhrTickets).orderBy(asc3(hhrTickets.id)),
    db.select({
      id: hhrReconciliations.id,
      ticketId: hhrReconciliations.ticketId,
      hhrBookingId: hhrReconciliations.hhrBookingId,
      passengerId: hhrReconciliations.passengerId,
      sourceDocumentId: hhrReconciliations.sourceDocumentId,
      page: hhrReconciliations.page,
      ocrResultId: hhrReconciliations.ocrResultId,
      ticketNumber: hhrReconciliations.ticketNumber,
      bookingCode: hhrReconciliations.bookingCode,
      status: hhrReconciliations.status,
      isDuplicate: hhrReconciliations.isDuplicate,
      createdTicket: hhrReconciliations.createdTicket,
      baseIssuesJson: hhrReconciliations.baseIssuesJson,
      dupIssuesJson: hhrReconciliations.dupIssuesJson
    }).from(hhrReconciliations).orderBy(asc3(hhrReconciliations.id)),
    db.select({ id: hhrOcrResults.id, engine: hhrOcrResults.engine, meanConfidence: hhrOcrResults.meanConfidence, fieldsFound: hhrOcrResults.fieldsFound, rawTextLength: sql3`char_length(${hhrOcrResults.rawText})`, pagesTotal: hhrOcrResults.pagesTotal, normalizedJson: hhrOcrResults.normalizedJson }).from(hhrOcrResults),
    db.select({ id: hhrQrAssets.id, sourceDocumentId: hhrQrAssets.sourceDocumentId, page: hhrQrAssets.qrPage, index: hhrQrAssets.qrIndex, status: hhrQrAssets.qrDecodeStatus, rawPayload: hhrQrAssets.qrRawPayload, payloadB64: hhrQrAssets.qrPayloadB64, payloadChecksum: hhrQrAssets.qrPayloadChecksum, imageChecksum: hhrQrAssets.qrImageChecksum, imageSize: hhrQrAssets.qrImageSize }).from(hhrQrAssets),
    db.select({ id: hhrSourceDocuments.id, hhrBookingId: hhrSourceDocuments.hhrBookingId, fileName: hhrSourceDocuments.fileName }).from(hhrSourceDocuments),
    db.select({ id: bookings.id, reference: bookings.reference, service: bookings.service }).from(bookings),
    db.select({ id: hhrReconciliations.id, hhrBookingId: hhrReconciliations.hhrBookingId }).from(hhrReconciliations).where(sql3`${hhrReconciliations.createdBooking} = true`)
  ]);
  const docById = new Map(docRows.map((d) => [d.id, d]));
  const ocrById = new Map(ocrRows.map((o) => [o.id, o]));
  const paxById = new Map(passengerRows.map((p) => [p.id, p]));
  const bookingById = new Map(bookingRows.map((b) => [b.id, b]));
  const linkedById = new Map(linkedRows.map((l) => [l.id, l]));
  const createdByReconcile = new Set(preRows.map((r) => r.hhrBookingId));
  const qrByDocPage = /* @__PURE__ */ new Map();
  for (const q of qrRows) {
    const key = `${q.sourceDocumentId ?? 0}:${q.page ?? 0}`;
    const list = qrByDocPage.get(key);
    if (list) list.push(q);
    else qrByDocPage.set(key, [q]);
  }
  const qrFor = (documentId, page, bookingCode, ticketNumber) => {
    const pageQr = documentId !== null && page !== null ? qrByDocPage.get(`${documentId}:${page}`) ?? [] : [];
    const decoded = pageQr.filter((q) => q.status === "DECODED" && q.imageSize);
    const assets = decoded.map((q) => {
      const payload = q.rawPayload ?? (q.payloadB64 ? Buffer.from(q.payloadB64, "base64").toString("utf8") : null);
      const token = (value) => value ? value.toUpperCase().replace(/[^A-Z0-9]/g, "") : null;
      const hit2 = (value) => {
        const n2 = token(value);
        return n2 && n2.length >= 6 && payload && payload.toUpperCase().split(/[^A-Z0-9]+/).includes(n2);
      };
      const t = hit2(ticketNumber), b = hit2(bookingCode);
      const match = t && b ? "BOTH" : t ? "TICKET_NUMBER" : b ? "BOOKING_CODE" : "PAGE";
      return { id: q.id, match, state: "DECODED", imageUrl: `/api/hhr/qr/${q.id}/image`, payload, payloadChecksum: q.payloadChecksum, imageChecksum: q.imageChecksum, page: q.page };
    }).sort((a, b) => (a.match === "BOTH" ? 0 : a.match === "PAGE" ? 3 : 1) - (b.match === "BOTH" ? 0 : b.match === "PAGE" ? 3 : 1));
    return { state: !pageQr.length ? "NOT_EXTRACTED" : decoded.length ? "FOUND" : "NOT_FOUND", decodedCount: decoded.length, assets };
  };
  const reconForTicket = /* @__PURE__ */ new Map();
  for (const r of reconRows) if (r.ticketId) {
    const existing = reconForTicket.get(r.ticketId);
    if (!existing || r.createdTicket && !existing.createdTicket) reconForTicket.set(r.ticketId, r);
  }
  const tickets = ticketRows.map((t) => {
    const recon = reconForTicket.get(t.id) ?? null;
    const ocr = recon ? ocrById.get(recon.ocrResultId) ?? null : null;
    const fields = parseJson(ocr?.normalizedJson ?? null, {}).fields ?? {};
    const doc = recon ? docById.get(recon.sourceDocumentId) ?? null : null;
    const passenger = t.hhrPassengerId ? paxById.get(t.hhrPassengerId) ?? null : null;
    const issues = recon ? [...parseJson(recon.baseIssuesJson, []), ...parseJson(recon.dupIssuesJson, [])] : [];
    return {
      reconId: recon?.id ?? null,
      ticketId: t.id,
      ticketNumber: t.ticketNumber,
      bookingId: t.hhrBookingId,
      bookingCode: recon?.bookingCode ?? bookingById.get(t.hhrBookingId)?.bookingCode ?? null,
      passengerId: t.hhrPassengerId,
      passengerName: passenger?.fullName ?? sval(fields, "passengerName"),
      passport: passenger?.passportNumber ?? sval(fields, "passport"),
      coach: t.carriage,
      seat: t.seat,
      seatType: t.seatType,
      train: t.trainNumber,
      departureTime: t.departureTime,
      arrivalTime: t.arrivalTime,
      travelDate: t.departureDate,
      route: t.route,
      serviceClass: t.serviceClass,
      fareCurrency: t.fareCurrency,
      fareAmount: t.fareAmount,
      vatAmount: t.vatAmount,
      totalAmount: t.totalAmount,
      recordStatus: t.status,
      reconciliationStatus: recon ? recon.status : "UNRECONCILED",
      isDuplicate: recon?.isDuplicate ?? false,
      blocking: issues.filter((i) => i.severity === "CONFLICT" || i.severity === "UNCONFIRMED").length,
      source: {
        documentId: recon?.sourceDocumentId ?? null,
        fileName: doc?.fileName ?? null,
        page: recon?.page ?? null,
        pagesTotal: ocr?.pagesTotal ?? null,
        engine: ocr?.engine ?? null,
        meanConfidence: ocr?.meanConfidence === null || ocr?.meanConfidence === void 0 ? null : Number(ocr.meanConfidence)
      },
      ocr: { fieldsFound: ocr?.fieldsFound ?? null, rawTextLength: ocr?.rawTextLength !== null && ocr?.rawTextLength !== void 0 ? Number(ocr.rawTextLength) : null },
      qr: qrFor(recon?.sourceDocumentId ?? null, recon?.page ?? null, recon?.bookingCode ?? null, t.ticketNumber)
    };
  });
  const reconByBooking = /* @__PURE__ */ new Map();
  for (const r of reconRows) {
    const key = r.hhrBookingId;
    if (!key) continue;
    const list = reconByBooking.get(key);
    if (list) list.push(r);
    else reconByBooking.set(key, [r]);
  }
  const paxCountByBooking = /* @__PURE__ */ new Map();
  for (const p of passengerRows) {
    paxCountByBooking.set(p.hhrBookingId, (paxCountByBooking.get(p.hhrBookingId) ?? 0) + 1);
  }
  const ticketsByBooking = /* @__PURE__ */ new Map();
  const ticketsByPassenger = /* @__PURE__ */ new Map();
  const looseTickets = [];
  for (const t of tickets) {
    if (t.bookingId) {
      const list = ticketsByBooking.get(t.bookingId);
      if (list) list.push(t);
      else ticketsByBooking.set(t.bookingId, [t]);
    }
    if (t.passengerId && paxById.has(t.passengerId)) {
      const list = ticketsByPassenger.get(t.passengerId);
      if (list) list.push(t);
      else ticketsByPassenger.set(t.passengerId, [t]);
    } else {
      looseTickets.push(t);
    }
  }
  const bookingsOut = bookingRows.map((b) => {
    const ticks = ticketsByBooking.get(b.id) ?? [];
    const recs = reconByBooking.get(b.id) ?? [];
    const statuses = ticks.map((t) => t.reconciliationStatus);
    return {
      id: b.id,
      bookingCode: b.bookingCode,
      status: b.status,
      preRegistered: !createdByReconcile.has(b.id),
      passengerCount: paxCountByBooking.get(b.id) ?? 0,
      ticketCount: ticks.length,
      verified: statuses.filter((s) => s === "VERIFIED").length,
      reviewRequired: statuses.filter((s) => s === "REVIEW_REQUIRED").length,
      unreconciled: statuses.filter((s) => s === "UNRECONCILED").length,
      duplicates: recs.filter((r) => r.isDuplicate).length,
      routes: [...new Set(ticks.map((t) => t.route).filter((v) => !!v))],
      dates: [...new Set(ticks.map((t) => t.travelDate).filter((v) => !!v))].sort(),
      trains: [...new Set(ticks.map((t) => t.train).filter((v) => !!v))],
      currency: b.currency,
      totalSeats: b.totalSeats > 0 ? b.totalSeats : null,
      linkedBooking: b.bookingId ? linkedById.get(b.bookingId)?.reference ?? null : null,
      notes: b.notes
    };
  }).sort((a, b) => b.id - a.id);
  const passengersOut = [];
  const seen = /* @__PURE__ */ new Set();
  for (const p of passengerRows) {
    if (seen.has(p.id)) continue;
    seen.add(p.id);
    const ticks = ticketsByPassenger.get(p.id) ?? [];
    passengersOut.push({
      id: p.id,
      bookingId: p.hhrBookingId,
      bookingCode: bookingById.get(p.hhrBookingId)?.bookingCode ?? null,
      fullName: p.fullName,
      passportNumber: p.passportNumber,
      nationality: null,
      seatNumber: p.seatNumber,
      status: p.status,
      ticketCount: ticks.length,
      tickets: ticks.map((t) => ({ reconId: t.reconId, ticketId: t.ticketId, ticketNumber: t.ticketNumber, coach: t.coach, seat: t.seat, travelDate: t.travelDate, reconciliationStatus: t.reconciliationStatus }))
    });
  }
  if (looseTickets.length) {
    passengersOut.push({
      id: null,
      bookingId: looseTickets[0].bookingId,
      bookingCode: looseTickets[0].bookingCode,
      fullName: null,
      passportNumber: null,
      nationality: null,
      seatNumber: null,
      status: "NO_PASSENGER_RECORD",
      ticketCount: looseTickets.length,
      tickets: looseTickets.map((t) => ({ reconId: t.reconId, ticketId: t.ticketId, ticketNumber: t.ticketNumber, coach: t.coach, seat: t.seat, travelDate: t.travelDate, reconciliationStatus: t.reconciliationStatus }))
    });
  }
  return {
    bookings: bookingsOut,
    passengers: passengersOut,
    tickets,
    counts: {
      bookings: bookingsOut.length,
      passengers: passengersOut.length,
      tickets: tickets.length,
      verified: tickets.filter((t) => t.reconciliationStatus === "VERIFIED").length,
      reviewRequired: tickets.filter((t) => t.reconciliationStatus === "REVIEW_REQUIRED").length,
      unreconciled: tickets.filter((t) => t.reconciliationStatus === "UNRECONCILED").length,
      duplicates: tickets.filter((t) => t.isDuplicate).length
    }
  };
}

// src/lib/hhr-qr.ts
import { and as and2, asc as asc4, eq as eq4, sql as sql4 } from "drizzle-orm";

// src/lib/hhr-qr-engine.ts
import { createHash as createHash3 } from "node:crypto";
import { createRequire } from "node:module";
import path from "node:path";
import { pathToFileURL } from "node:url";
import jsQR from "jsqr";
var QrProcessingError = class extends Error {
};
var MAX_IMAGE_PIXELS = 4e7;
var PDF_TARGET_LONG_SIDE = 2800;
var DEFAULT_MAX_PAGES = 20;
var DEFAULT_DEADLINE_MS = 6e4;
var DEFAULT_MAX_QR_PER_PAGE = 8;
var runtimeRequire = createRequire(path.join(process.cwd(), "package.json"));
var canvasModule = null;
function canvasLib() {
  if (!canvasModule) canvasModule = runtimeRequire("@napi-rs/canvas");
  return canvasModule;
}
var pdfjsPromise = null;
function pdfjsLib() {
  if (!pdfjsPromise) {
    const file = path.join(process.cwd(), "node_modules", "pdfjs-dist", "legacy", "build", "pdf.mjs");
    pdfjsPromise = import(
      /* @vite-ignore */
      pathToFileURL(file).href
    );
  }
  return pdfjsPromise;
}
var sha256 = (bytes) => createHash3("sha256").update(bytes).digest("hex");
function detectFileKind(bytes) {
  if (bytes.length >= 5 && bytes.subarray(0, 5).toString("latin1") === "%PDF-") return "pdf";
  if (bytes.length >= 8 && bytes.subarray(0, 8).equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]))) return "png";
  if (bytes.length >= 3 && bytes[0] === 255 && bytes[1] === 216 && bytes[2] === 255) return "jpeg";
  return null;
}
function decodePixels(data, width, height, inversion, offset = { x: 0, y: 0 }, scale = 1) {
  let result;
  try {
    result = jsQR(data, width, height, { inversionAttempts: inversion });
  } catch {
    return null;
  }
  if (!result) return null;
  if (!result.binaryData || result.binaryData.length === 0) return null;
  const l = result.location;
  const corners = [l.topLeftCorner, l.topRightCorner, l.bottomRightCorner, l.bottomLeftCorner].map((p) => ({ x: p.x / scale + offset.x, y: p.y / scale + offset.y }));
  return { data: result.data, bytes: Buffer.from(result.binaryData), corners, version: result.version };
}
function newWhiteCanvas(width, height) {
  const canvas = canvasLib().createCanvas(width, height);
  const ctx = canvas.getContext("2d");
  ctx.fillStyle = "#ffffff";
  ctx.fillRect(0, 0, width, height);
  return { canvas, ctx };
}
function copyCanvas(source) {
  const { canvas, ctx } = newWhiteCanvas(source.width, source.height);
  ctx.drawImage(source, 0, 0);
  return { canvas, ctx };
}
function decodeFull(canvas, factor, inversion) {
  if (factor === 1) {
    const ctx2 = canvas.getContext("2d");
    return decodePixels(ctx2.getImageData(0, 0, canvas.width, canvas.height).data, canvas.width, canvas.height, inversion);
  }
  const width = Math.max(32, Math.round(canvas.width * factor));
  const height = Math.max(32, Math.round(canvas.height * factor));
  const { ctx } = newWhiteCanvas(width, height);
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = "high";
  ctx.drawImage(canvas, 0, 0, width, height);
  return decodePixels(ctx.getImageData(0, 0, width, height).data, width, height, inversion, { x: 0, y: 0 }, width / canvas.width);
}
function decodeTiles(canvas, grid, inversion) {
  const ctx = canvas.getContext("2d");
  const stepX = Math.ceil(canvas.width / grid);
  const stepY = Math.ceil(canvas.height / grid);
  const overlapX = Math.round(stepX * 0.25);
  const overlapY = Math.round(stepY * 0.25);
  for (let row = 0; row < grid; row += 1) {
    for (let col = 0; col < grid; col += 1) {
      const x = Math.max(0, col * stepX - overlapX);
      const y = Math.max(0, row * stepY - overlapY);
      const width = Math.min(canvas.width, (col + 1) * stepX + overlapX) - x;
      const height = Math.min(canvas.height, (row + 1) * stepY + overlapY) - y;
      if (width < 48 || height < 48) continue;
      const found = decodePixels(ctx.getImageData(x, y, width, height).data, width, height, inversion, { x, y });
      if (found) return found;
    }
  }
  return null;
}
function findOneQr(work, pageHasQr) {
  const attempts = [
    () => decodeFull(work, 1, "dontInvert"),
    () => decodeFull(work, 0.5, "dontInvert"),
    () => decodeTiles(work, 2, "dontInvert")
  ];
  if (!pageHasQr) {
    attempts.push(
      () => decodeFull(work, 0.35, "dontInvert"),
      () => decodeFull(work, 1, "attemptBoth"),
      () => decodeFull(work, 0.5, "attemptBoth"),
      () => decodeTiles(work, 3, "dontInvert")
    );
  }
  for (const attempt of attempts) {
    const found = attempt();
    if (found) return found;
  }
  return null;
}
function boundsOf(corners, version, padModules, width, height) {
  const xs = corners.map((p) => p.x);
  const ys = corners.map((p) => p.y);
  const side = Math.hypot(corners[1].x - corners[0].x, corners[1].y - corners[0].y);
  const modules = 17 + 4 * Math.max(1, version);
  const modulePx = side / modules;
  const pad = Math.ceil(modulePx * padModules);
  const x = Math.max(0, Math.floor(Math.min(...xs)) - pad);
  const y = Math.max(0, Math.floor(Math.min(...ys)) - pad);
  const x2 = Math.min(width, Math.ceil(Math.max(...xs)) + pad);
  const y2 = Math.min(height, Math.ceil(Math.max(...ys)) + pad);
  return { x, y, width: Math.max(1, x2 - x), height: Math.max(1, y2 - y) };
}
function cropPng(original, box) {
  const source = original.getContext("2d").getImageData(box.x, box.y, box.width, box.height);
  const target = canvasLib().createCanvas(box.width, box.height);
  target.getContext("2d").putImageData(source, 0, 0);
  return target.toBuffer("image/png");
}
async function verifyCrop(png, expected) {
  try {
    const image = await canvasLib().loadImage(png);
    const { canvas, ctx } = newWhiteCanvas(image.width, image.height);
    ctx.drawImage(image, 0, 0);
    const found = decodeFull(canvas, 1, "dontInvert") ?? decodeFull(canvas, 0.5, "dontInvert") ?? decodeFull(canvas, 1, "attemptBoth");
    return !!found && found.bytes.equals(expected);
  } catch {
    return false;
  }
}
async function scanCanvas(original, page, renderScale, maxQr, deadline) {
  const work = copyCanvas(original);
  const results = [];
  let index2 = 0;
  while (index2 < maxQr && Date.now() < deadline) {
    const found = findOneQr(work.canvas, index2 > 0);
    if (!found) break;
    index2 += 1;
    let box = boundsOf(found.corners, found.version, 5, original.width, original.height);
    let image = cropPng(original, box);
    let verified = await verifyCrop(image, found.bytes);
    for (const pad of [8, 12]) {
      if (verified) break;
      box = boundsOf(found.corners, found.version, pad, original.width, original.height);
      image = cropPng(original, box);
      verified = await verifyCrop(image, found.bytes);
    }
    results.push({
      page,
      index: index2,
      status: "DECODED",
      payload: found.data,
      payloadBytes: found.bytes,
      image,
      imageWidth: box.width,
      imageHeight: box.height,
      box,
      pageWidth: original.width,
      pageHeight: original.height,
      renderScale,
      verified,
      version: found.version
    });
    const mask = boundsOf(found.corners, found.version, 6, work.canvas.width, work.canvas.height);
    work.ctx.fillStyle = "#ffffff";
    work.ctx.fillRect(mask.x, mask.y, mask.width, mask.height);
  }
  if (!results.length) results.push({ page, index: 0, status: "QR_NOT_FOUND", pageWidth: original.width, pageHeight: original.height, renderScale });
  return results;
}
async function scanFileForQr(bytes, declaredMime, options = {}) {
  const started = Date.now();
  const deadline = started + (options.deadlineMs ?? DEFAULT_DEADLINE_MS);
  const maxPages = options.maxPages ?? DEFAULT_MAX_PAGES;
  const maxQr = options.maxQrPerPage ?? DEFAULT_MAX_QR_PER_PAGE;
  const kind = detectFileKind(bytes);
  if (!kind) throw new QrProcessingError("Isi file bukan PDF, JPG, atau PNG yang valid.");
  const declaredKind = declaredMime === "application/pdf" ? "pdf" : declaredMime === "image/png" ? "png" : declaredMime === "image/jpeg" ? "jpeg" : null;
  if (declaredKind !== kind) throw new QrProcessingError("Isi file tidak sesuai dengan tipe yang dideklarasikan.");
  if (kind !== "pdf") {
    let image;
    try {
      image = await canvasLib().loadImage(bytes);
    } catch {
      throw new QrProcessingError("Gambar tidak dapat dibaca atau rusak.");
    }
    if (!image.width || !image.height) throw new QrProcessingError("Gambar tidak valid.");
    if (image.width * image.height > MAX_IMAGE_PIXELS) throw new QrProcessingError("Resolusi gambar terlalu besar (maks 40 megapiksel).");
    const { canvas, ctx } = newWhiteCanvas(image.width, image.height);
    ctx.drawImage(image, 0, 0);
    const findings = await scanCanvas(canvas, 1, 1, maxQr, deadline);
    return { kind: "image", pagesTotal: 1, pagesProcessed: 1, truncated: false, findings, durationMs: Date.now() - started };
  }
  const pdfjs = await pdfjsLib();
  const loading = pdfjs.getDocument({
    data: new Uint8Array(bytes),
    isEvalSupported: false,
    useSystemFonts: false,
    disableFontFace: true,
    verbosity: 0,
    standardFontDataUrl: `${path.join(process.cwd(), "node_modules", "pdfjs-dist", "standard_fonts")}${path.sep}`
  });
  let pdf;
  try {
    pdf = await loading.promise;
  } catch {
    await loading.destroy().catch(() => void 0);
    throw new QrProcessingError("PDF tidak dapat dibaca (rusak atau terkunci).");
  }
  try {
    const pagesTotal = pdf.numPages;
    const limit = Math.min(pagesTotal, maxPages);
    const findings = [];
    let processed = 0;
    for (let pageNumber = 1; pageNumber <= limit; pageNumber += 1) {
      if (Date.now() >= deadline) break;
      const page = await pdf.getPage(pageNumber);
      const base = page.getViewport({ scale: 1 });
      const scale = Math.min(4, Math.max(1.5, PDF_TARGET_LONG_SIDE / Math.max(base.width, base.height)));
      const viewport = page.getViewport({ scale });
      const width = Math.ceil(viewport.width);
      const height = Math.ceil(viewport.height);
      if (width * height > MAX_IMAGE_PIXELS) throw new QrProcessingError("Ukuran halaman PDF terlalu besar.");
      const { canvas, ctx } = newWhiteCanvas(width, height);
      await page.render({ canvasContext: ctx, canvas, viewport }).promise;
      page.cleanup();
      findings.push(...await scanCanvas(canvas, pageNumber, Math.round(scale * 1e3) / 1e3, maxQr, deadline));
      processed += 1;
    }
    return { kind: "pdf", pagesTotal, pagesProcessed: processed, truncated: processed < pagesTotal, findings, durationMs: Date.now() - started };
  } catch (error) {
    if (error instanceof QrProcessingError) throw error;
    throw new QrProcessingError("PDF gagal diproses. Pastikan file tidak rusak.");
  } finally {
    await loading.destroy().catch(() => void 0);
  }
}

// src/lib/hhr-qr.ts
var HhrQrNotFoundError = class extends Error {
};
var HhrQrInputError = class extends Error {
};
async function ensureHhrQrImmutabilityGuard() {
  return Promise.resolve();
}
function parseMeta(value) {
  try {
    const parsed = value ? JSON.parse(value) : {};
    return parsed && typeof parsed === "object" ? parsed : {};
  } catch {
    return {};
  }
}
function dataUrlBytes(dataUrl) {
  const match = dataUrl.match(/^data:([A-Za-z0-9.+-]+\/[A-Za-z0-9.+-]+);base64,([A-Za-z0-9+/]*={0,2})$/);
  return match ? { mimeType: match[1].toLowerCase(), bytes: Buffer.from(match[2], "base64") } : null;
}
function toRow(finding, hhrBookingId, sourceDocumentId, scan) {
  const scanMeta = { kind: scan.kind, pagesTotal: scan.pagesTotal, pagesProcessed: scan.pagesProcessed, truncated: scan.truncated, durationMs: scan.durationMs };
  if (finding.status === "QR_NOT_FOUND") {
    return {
      hhrBookingId,
      sourceDocumentId,
      qrDecodeStatus: "QR_NOT_FOUND",
      qrPage: finding.page,
      qrIndex: 0,
      qrBbox: JSON.stringify({ pageWidth: finding.pageWidth, pageHeight: finding.pageHeight, renderScale: finding.renderScale, scan: scanMeta }),
      isOriginal: true,
      capturedAt: /* @__PURE__ */ new Date()
    };
  }
  const meta = {
    imageWidth: finding.imageWidth,
    imageHeight: finding.imageHeight,
    verified: finding.verified,
    version: finding.version,
    box: finding.box,
    pageWidth: finding.pageWidth,
    pageHeight: finding.pageHeight,
    renderScale: finding.renderScale,
    payloadTextSafe: !finding.payload.includes("\0"),
    scan: scanMeta
  };
  return {
    hhrBookingId,
    sourceDocumentId,
    qrDecodeStatus: "DECODED",
    qrPage: finding.page,
    qrIndex: finding.index,
    qrOriginalImage: `data:image/png;base64,${finding.image.toString("base64")}`,
    qrImageMime: "image/png",
    qrImageSize: finding.image.length,
    qrImageChecksum: sha256(finding.image),
    // PostgreSQL text cannot hold NUL; the exact bytes are always kept in qr_payload_b64.
    qrRawPayload: meta.payloadTextSafe ? finding.payload : null,
    qrPayloadB64: finding.payloadBytes.toString("base64"),
    qrPayloadChecksum: sha256(finding.payloadBytes),
    qrBbox: JSON.stringify(meta),
    isOriginal: true,
    capturedAt: /* @__PURE__ */ new Date()
  };
}
async function loadViews(sourceDocumentId) {
  const rows = await db.select({
    id: hhrQrAssets.id,
    sourceDocumentId: hhrQrAssets.sourceDocumentId,
    page: hhrQrAssets.qrPage,
    index: hhrQrAssets.qrIndex,
    status: hhrQrAssets.qrDecodeStatus,
    rawPayload: hhrQrAssets.qrRawPayload,
    payloadB64: hhrQrAssets.qrPayloadB64,
    payloadChecksum: hhrQrAssets.qrPayloadChecksum,
    imageMime: hhrQrAssets.qrImageMime,
    imageSize: hhrQrAssets.qrImageSize,
    imageChecksum: hhrQrAssets.qrImageChecksum,
    bbox: hhrQrAssets.qrBbox,
    createdAt: hhrQrAssets.createdAt
  }).from(hhrQrAssets).where(eq4(hhrQrAssets.sourceDocumentId, sourceDocumentId)).orderBy(asc4(hhrQrAssets.qrPage), asc4(hhrQrAssets.qrIndex));
  let docMeta = {};
  const views = rows.map((row) => {
    const meta = parseMeta(row.bbox);
    if (meta.scan && !docMeta.scan) docMeta = meta;
    const decoded = row.status === "DECODED";
    return {
      id: row.id,
      sourceDocumentId,
      page: row.page,
      index: row.index,
      status: decoded ? "DECODED" : "QR_NOT_FOUND",
      rawPayload: row.rawPayload,
      payloadBase64: row.payloadB64,
      payloadChecksum: row.payloadChecksum,
      imageUrl: decoded && row.imageSize ? `/api/hhr/qr/${row.id}/image` : null,
      imageMime: row.imageMime,
      imageSize: row.imageSize,
      imageWidth: meta.imageWidth ?? null,
      imageHeight: meta.imageHeight ?? null,
      imageChecksum: row.imageChecksum,
      verified: decoded ? meta.verified ?? null : null,
      createdAt: row.createdAt
    };
  });
  return { views, meta: docMeta };
}
async function buildExtraction(doc, alreadyExtracted) {
  const { views, meta } = await loadViews(doc.id);
  const [booking] = await db.select({ bookingCode: hhrBookings.bookingCode }).from(hhrBookings).where(eq4(hhrBookings.id, doc.hhrBookingId));
  const decoded = views.filter((v) => v.status === "DECODED");
  return {
    sourceDocumentId: doc.id,
    hhrBookingId: doc.hhrBookingId,
    bookingCode: booking?.bookingCode ?? "",
    fileName: doc.fileName,
    status: decoded.length ? "DECODED" : "QR_NOT_FOUND",
    alreadyExtracted,
    pagesTotal: meta.scan?.pagesTotal ?? null,
    pagesProcessed: meta.scan?.pagesProcessed ?? null,
    truncated: meta.scan?.truncated ?? false,
    durationMs: meta.scan?.durationMs ?? null,
    decodedCount: decoded.length,
    notFoundPages: views.filter((v) => v.status === "QR_NOT_FOUND" && v.page !== null).map((v) => v.page),
    assets: views
  };
}
async function loadSourceDocument(id) {
  if (!Number.isInteger(id) || id <= 0) throw new HhrQrInputError("Source document id is invalid.");
  const [doc] = await db.select({
    id: hhrSourceDocuments.id,
    hhrBookingId: hhrSourceDocuments.hhrBookingId,
    fileName: hhrSourceDocuments.fileName,
    mimeType: hhrSourceDocuments.mimeType,
    fileData: hhrSourceDocuments.fileData,
    checksum: hhrSourceDocuments.checksum
  }).from(hhrSourceDocuments).where(eq4(hhrSourceDocuments.id, id));
  if (!doc) throw new HhrQrNotFoundError("Source document not found.");
  return doc;
}
async function getHhrQrExtraction(sourceDocumentId) {
  const doc = await loadSourceDocument(Number(sourceDocumentId));
  const [any] = await db.select({ id: hhrQrAssets.id }).from(hhrQrAssets).where(eq4(hhrQrAssets.sourceDocumentId, doc.id)).limit(1);
  return any ? buildExtraction(doc, true) : null;
}
async function extractQrForSourceDocument(sourceDocumentId) {
  const doc = await loadSourceDocument(Number(sourceDocumentId));
  const [existing] = await db.select({ id: hhrQrAssets.id }).from(hhrQrAssets).where(eq4(hhrQrAssets.sourceDocumentId, doc.id)).limit(1);
  if (existing) return buildExtraction(doc, true);
  if (!doc.fileData || !doc.mimeType) throw new QrProcessingError("Dokumen sumber tidak memiliki file tersimpan.");
  const parsed = dataUrlBytes(doc.fileData);
  if (!parsed) throw new QrProcessingError("File dokumen sumber tidak valid.");
  if (doc.checksum && sha256(parsed.bytes) !== doc.checksum) throw new QrProcessingError("Pemeriksaan integritas file sumber gagal (checksum tidak cocok).");
  const scan = await scanFileForQr(parsed.bytes, parsed.mimeType);
  const rows = scan.findings.map((finding) => toRow(finding, doc.hhrBookingId, doc.id, scan));
  if (!rows.length) throw new QrProcessingError("Tidak ada halaman yang dapat diproses.");
  await ensureHhrQrImmutabilityGuard();
  const created = await db.transaction(async (tx) => {
    await tx.execute(sql4`SELECT pg_advisory_xact_lock(7312, ${doc.id}::int)`);
    const [again] = await tx.select({ id: hhrQrAssets.id }).from(hhrQrAssets).where(eq4(hhrQrAssets.sourceDocumentId, doc.id)).limit(1);
    if (again) return false;
    await tx.insert(hhrQrAssets).values(rows);
    return true;
  });
  return buildExtraction(doc, !created);
}
async function readHhrQrOriginalImage(assetId) {
  const id = Number(assetId);
  if (!Number.isInteger(id) || id <= 0) return null;
  const [row] = await db.select({ image: hhrQrAssets.qrOriginalImage, mime: hhrQrAssets.qrImageMime, checksum: hhrQrAssets.qrImageChecksum }).from(hhrQrAssets).where(and2(eq4(hhrQrAssets.id, id), eq4(hhrQrAssets.qrDecodeStatus, "DECODED")));
  if (!row?.image || !row.mime || !row.checksum) return null;
  const parsed = dataUrlBytes(row.image);
  if (!parsed || parsed.mimeType !== row.mime.toLowerCase()) return null;
  if (sha256(parsed.bytes) !== row.checksum) throw new Error("Stored QR image failed its integrity check.");
  return { bytes: parsed.bytes, mimeType: parsed.mimeType, checksum: row.checksum, fileName: `hhr-qr-${id}.png` };
}

// src/lib/hhr-ocr.ts
import { createHash as createHash4 } from "node:crypto";
import { asc as asc5, eq as eq5, sql as sql5 } from "drizzle-orm";

// src/lib/hhr-ocr-engine.ts
import os from "node:os";
import path2 from "node:path";
import { createRequire as createRequire2 } from "node:module";
import { pathToFileURL as pathToFileURL2 } from "node:url";
var OcrProcessingError = class extends Error {
};
var MAX_IMAGE_PIXELS2 = 4e7;
var OCR_LONG_SIDE = 2480;
var DEFAULT_MAX_PAGES2 = 20;
var DEFAULT_DEADLINE_MS2 = 8e4;
var PAGE_TIMEOUT_MS = 9e4;
var MIN_TEXT_LAYER_CHARS = 40;
var LANG = "eng";
var runtimeRequire2 = createRequire2(path2.join(process.cwd(), "package.json"));
var canvasModule2 = null;
var canvasLib2 = () => canvasModule2 ??= runtimeRequire2("@napi-rs/canvas");
var pdfjsPromise2 = null;
function pdfjsLib2() {
  if (!pdfjsPromise2) {
    const file = path2.join(process.cwd(), "node_modules", "pdfjs-dist", "legacy", "build", "pdf.mjs");
    pdfjsPromise2 = import(
      /* @vite-ignore */
      pathToFileURL2(file).href
    );
  }
  return pdfjsPromise2;
}
var workerPromise = null;
var queue = Promise.resolve();
var idleTimer = null;
function getWorker() {
  if (!workerPromise) {
    const { createWorker } = runtimeRequire2("tesseract.js");
    const langPath = path2.join(process.cwd(), "node_modules", "@tesseract.js-data", "eng", "4.0.0_best_int");
    workerPromise = createWorker(LANG, 1, {
      langPath,
      gzip: true,
      cachePath: path2.join(os.tmpdir(), "tamima-tesseract"),
      cacheMethod: "none",
      errorHandler: () => void 0,
      logger: () => void 0
    }).catch((error) => {
      workerPromise = null;
      throw error;
    });
  }
  return workerPromise;
}
async function resetWorker() {
  const current = workerPromise;
  workerPromise = null;
  if (current) await current.then((worker) => worker.terminate()).catch(() => void 0);
}
function scheduleIdleShutdown() {
  if (idleTimer) clearTimeout(idleTimer);
  idleTimer = setTimeout(() => {
    void resetWorker();
  }, 9e4);
  idleTimer.unref?.();
}
function recognize(png) {
  const job = queue.then(async () => {
    const worker = await getWorker();
    let timer;
    try {
      const result = await Promise.race([
        worker.recognize(png, {}, { text: true, blocks: true }),
        new Promise((_, reject) => {
          timer = setTimeout(() => reject(new OcrProcessingError("OCR melebihi batas waktu untuk satu halaman.")), PAGE_TIMEOUT_MS);
        })
      ]);
      return result.data;
    } catch (error) {
      if (error instanceof OcrProcessingError) await resetWorker();
      throw error;
    } finally {
      if (timer) clearTimeout(timer);
      scheduleIdleShutdown();
    }
  });
  queue = job.catch(() => void 0);
  return job;
}
function detectKind(bytes) {
  if (bytes.length >= 5 && bytes.subarray(0, 5).toString("latin1") === "%PDF-") return "pdf";
  if (bytes.length >= 8 && bytes.subarray(0, 8).equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]))) return "png";
  if (bytes.length >= 3 && bytes[0] === 255 && bytes[1] === 216 && bytes[2] === 255) return "jpeg";
  return null;
}
function whiteCanvas(width, height) {
  const canvas = canvasLib2().createCanvas(width, height);
  const ctx = canvas.getContext("2d");
  ctx.fillStyle = "#ffffff";
  ctx.fillRect(0, 0, width, height);
  return { canvas, ctx };
}
var round1 = (n2) => Math.round(n2 * 10) / 10;
function meanOf(lines) {
  const confs = lines.flatMap((l) => l.words).map((w) => w.conf).filter((c) => c !== null);
  return confs.length ? round1(confs.reduce((a, b) => a + b, 0) / confs.length) : null;
}
async function ocrCanvas(canvas, page, scale, started) {
  const data = await recognize(canvas.toBuffer("image/png"));
  const lines = [];
  for (const block of data.blocks ?? []) {
    for (const paragraph of block.paragraphs) {
      for (const line of paragraph.lines) {
        const words = line.words.filter((w) => w.text.trim()).map((w) => ({ text: w.text.trim(), conf: round1(w.confidence), x0: w.bbox.x0, y0: w.bbox.y0, x1: w.bbox.x1, y1: w.bbox.y1 }));
        if (!words.length) continue;
        lines.push({ text: words.map((w) => w.text).join(" "), conf: round1(line.confidence), words, x0: line.bbox.x0, y0: line.bbox.y0, x1: line.bbox.x1, y1: line.bbox.y1 });
      }
    }
  }
  lines.sort((a, b) => a.y0 - b.y0 || a.x0 - b.x0);
  const rawText = (data.text ?? lines.map((l) => l.text).join("\n")).replace(/\0/g, "").replace(/\s+$/, "");
  return { page, engine: "TESSERACT", lang: LANG, width: canvas.width, height: canvas.height, scale, lines, rawText, meanConfidence: meanOf(lines), durationMs: Date.now() - started };
}
function textLayerLines(items, pageHeight) {
  const words = [];
  for (const raw of items) {
    const item = raw;
    if (typeof item.str !== "string" || !Array.isArray(item.transform)) continue;
    const cleanStr = item.str.replace(/\0/g, "").replace(/\s+/g, " ").trim();
    if (!cleanStr) continue;
    const h = Math.abs(item.height) || Math.abs(item.transform[3]) || 10;
    const x0 = item.transform[4];
    const y1 = pageHeight - item.transform[5];
    words.push({ text: cleanStr, conf: null, x0, x1: x0 + (item.width || cleanStr.length * h * 0.5), y0: y1 - h, y1, h });
  }
  words.sort((a, b) => a.y1 - b.y1 || a.x0 - b.x0);
  const rows = [];
  for (const word of words) {
    const row = rows.find((r) => Math.abs(r[0].y1 - word.y1) <= Math.max(2, Math.min(r[0].h, word.h) * 0.5));
    if (row) row.push(word);
    else rows.push([word]);
  }
  return rows.map((row) => {
    row.sort((a, b) => a.x0 - b.x0);
    const clean = row.map(({ h: _h, ...w }) => {
      void _h;
      return w;
    });
    return { text: clean.map((w) => w.text).join(" "), conf: null, words: clean, x0: Math.min(...clean.map((w) => w.x0)), y0: Math.min(...clean.map((w) => w.y0)), x1: Math.max(...clean.map((w) => w.x1)), y1: Math.max(...clean.map((w) => w.y1)) };
  }).sort((a, b) => a.y1 - b.y1);
}
async function ocrFilePages(bytes, declaredMime, options = {}) {
  const started = Date.now();
  const deadline = started + (options.deadlineMs ?? DEFAULT_DEADLINE_MS2);
  const maxPages = options.maxPages ?? DEFAULT_MAX_PAGES2;
  const kind = detectKind(bytes);
  if (!kind) throw new OcrProcessingError("Isi file bukan PDF, JPG, atau PNG yang valid.");
  const declared = declaredMime === "application/pdf" ? "pdf" : declaredMime === "image/png" ? "png" : declaredMime === "image/jpeg" ? "jpeg" : null;
  if (declared !== kind) throw new OcrProcessingError("Isi file tidak sesuai dengan tipe yang dideklarasikan.");
  const skip = options.skipPages ?? /* @__PURE__ */ new Set();
  if (kind !== "pdf") {
    if (skip.has(1) || options.onlyPages && !options.onlyPages.includes(1)) return { kind: "image", pagesTotal: 1, pages: [], remaining: [], cappedAt: null };
    let image;
    try {
      image = await canvasLib2().loadImage(bytes);
    } catch {
      throw new OcrProcessingError("Gambar tidak dapat dibaca atau rusak.");
    }
    if (!image.width || !image.height) throw new OcrProcessingError("Gambar tidak valid.");
    if (image.width * image.height > MAX_IMAGE_PIXELS2) throw new OcrProcessingError("Resolusi gambar terlalu besar (maks 40 megapiksel).");
    const longSide = Math.max(image.width, image.height);
    const scale = longSide < 1500 ? Math.min(3, 2e3 / longSide) : 1;
    const { canvas, ctx } = whiteCanvas(Math.round(image.width * scale), Math.round(image.height * scale));
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = "high";
    ctx.drawImage(image, 0, 0, canvas.width, canvas.height);
    const page = await ocrCanvas(canvas, 1, Math.round(scale * 1e3) / 1e3, Date.now());
    return { kind: "image", pagesTotal: 1, pages: [page], remaining: [], cappedAt: null };
  }
  const pdfjs = await pdfjsLib2();
  const loading = pdfjs.getDocument({
    data: new Uint8Array(bytes),
    isEvalSupported: false,
    useSystemFonts: false,
    disableFontFace: true,
    verbosity: 0,
    standardFontDataUrl: `${path2.join(process.cwd(), "node_modules", "pdfjs-dist", "standard_fonts")}${path2.sep}`
  });
  let pdf;
  try {
    pdf = await loading.promise;
  } catch {
    await loading.destroy().catch(() => void 0);
    throw new OcrProcessingError("PDF tidak dapat dibaca (rusak atau terkunci).");
  }
  try {
    const pagesTotal = pdf.numPages;
    const limit = Math.min(pagesTotal, maxPages);
    const wanted = Array.from({ length: limit }, (_, i) => i + 1).filter((n2) => !skip.has(n2) && (!options.onlyPages || options.onlyPages.includes(n2)));
    const pages = [];
    const remaining = [];
    for (const pageNumber of wanted) {
      if (Date.now() >= deadline) {
        remaining.push(pageNumber);
        continue;
      }
      const pageStarted = Date.now();
      const page = await pdf.getPage(pageNumber);
      const base = page.getViewport({ scale: 1 });
      if (options.mode !== "ocr" && !page.rotate) {
        const content = await page.getTextContent();
        const lines = textLayerLines(content.items, base.height);
        const chars = lines.reduce((sum, line) => sum + line.text.replace(/\s/g, "").length, 0);
        if (chars >= MIN_TEXT_LAYER_CHARS) {
          page.cleanup();
          const rawText = lines.map((l) => l.text).join("\n").replace(/\0/g, "");
          pages.push({ page: pageNumber, engine: "TEXT_LAYER", lang: null, width: Math.round(base.width), height: Math.round(base.height), scale: 1, lines, rawText, meanConfidence: null, durationMs: Date.now() - pageStarted });
          continue;
        }
      }
      const scale = Math.min(4, Math.max(1.5, OCR_LONG_SIDE / Math.max(base.width, base.height)));
      const viewport = page.getViewport({ scale });
      const width = Math.ceil(viewport.width);
      const height = Math.ceil(viewport.height);
      if (width * height > MAX_IMAGE_PIXELS2) throw new OcrProcessingError("Ukuran halaman PDF terlalu besar.");
      const { canvas, ctx } = whiteCanvas(width, height);
      await page.render({ canvasContext: ctx, canvas, viewport }).promise;
      page.cleanup();
      pages.push(await ocrCanvas(canvas, pageNumber, Math.round(scale * 1e3) / 1e3, pageStarted));
    }
    return { kind: "pdf", pagesTotal, pages, remaining, cappedAt: pagesTotal > maxPages ? maxPages : null };
  } catch (error) {
    if (error instanceof OcrProcessingError) throw error;
    throw new OcrProcessingError("Dokumen gagal diproses. Pastikan file tidak rusak.");
  } finally {
    await loading.destroy().catch(() => void 0);
  }
}

// src/lib/hhr-ocr-parse.ts
var FIELD_KEYS = [
  "bookingCode",
  "ticketNumber",
  "passengerName",
  "passport",
  "origin",
  "destination",
  "travelDate",
  "departure",
  "arrival",
  "train",
  "coach",
  "seat",
  "seatType",
  "serviceClass",
  "currency",
  "price",
  "vat",
  "total"
];
var PCT = "(?:\\s*\\(?\\d+(?:[.,]\\d+)?\\s*%\\)?)?";
var LABELS = [
  { key: "bookingCode", re: "booking\\s*(?:code|ref(?:erence)?\\.?|no\\.?|number|id)|reservation\\s*(?:code|no\\.?|number)|pnr(?:\\s*(?:no\\.?|code))?|kode\\s*(?:booking|pemesanan)" },
  // HHR tickets often print a bare "Booking <CODE>" line. Longer labels win at the same offset (see findHits).
  { key: "bookingCode", re: "booking", weak: true },
  { key: "ticketNumber", re: "e-?\\s*ticket\\s*(?:no\\.?|number|#)?|ticket\\s*(?:no\\.?|number|#|id)|nomor\\s*tiket|no\\.?\\s*tiket" },
  { key: "passengerName", re: "passenger\\s*name|name\\s*of\\s*passenger|pax\\s*name|travell?er\\s*name|nama\\s*penumpang" },
  { key: "passengerName", re: "passenger|nama", weak: true },
  { key: "passport", re: "passport\\s*(?:no\\.?|number|#)?|(?:nomor|no\\.?)\\s*paspor|paspor" },
  { key: "origin", re: "origin|departure\\s*station|from\\s*station|asal" },
  { key: "origin", re: "from|dari", weak: true },
  { key: "destination", re: "destination|arrival\\s*station|to\\s*station|tujuan" },
  { key: "destination", re: "to|ke", weak: true },
  { key: "travelDate", re: "travel\\s*date|journey\\s*date|date\\s*of\\s*travel|departure\\s*date|tanggal\\s*(?:perjalanan|keberangkatan)" },
  { key: "travelDate", re: "date|tanggal", weak: true },
  { key: "departure", re: "departure(?:\\s*time)?|departs?|dep\\.?|berangkat|keberangkatan" },
  { key: "arrival", re: "arrival(?:\\s*time)?|arrives?|arr\\.?|tiba|kedatangan" },
  { key: "train", re: "train(?:\\s*(?:no\\.?|number|#))?|kereta" },
  { key: "coach", re: "coach(?:\\s*(?:no\\.?|number))?|carriage|gerbong" },
  { key: "seat", re: "seat(?:\\s*(?:no\\.?|number))?|kursi" },
  { key: "seatType", re: "seat\\s*type|type\\s*of\\s*seat|tipe\\s*kursi" },
  { key: "serviceClass", re: "class(?:\\s*of\\s*service)?|service\\s*class|kelas" },
  { key: "currency", re: "currency|mata\\s*uang" },
  { key: "price", re: "base\\s*fare|ticket\\s*(?:price|fare)|fare|price|harga" },
  { key: "price", re: "subtotal|net\\s*amount", weak: true },
  { key: "vat", re: `vat${PCT}|tax${PCT}|ppn${PCT}|gst${PCT}` },
  { key: "total", re: "grand\\s*total|total\\s*(?:amount|price|fare|paid|due|harga|tagihan)|jumlah(?:\\s*total)?|total" }
];
var LABEL_REGEXES = LABELS.map((def) => ({ ...def, regex: new RegExp(def.re, "gi") }));
var isLetter = (ch) => !!ch && /[A-Za-z]/.test(ch);
function asciiDigits(text2) {
  return text2.replace(/[\u0660-\u0669]/g, (c) => String(c.charCodeAt(0) - 1632)).replace(/[\u06F0-\u06F9]/g, (c) => String(c.charCodeAt(0) - 1776));
}
function findHits(text2) {
  const found = [];
  for (const def of LABEL_REGEXES) {
    def.regex.lastIndex = 0;
    let match;
    while (match = def.regex.exec(text2)) {
      if (!match[0]) {
        def.regex.lastIndex += 1;
        continue;
      }
      const start = match.index;
      const end = start + match[0].length;
      if (isLetter(text2[start - 1]) || isLetter(text2[end])) continue;
      found.push({ key: def.key, start, end, weak: !!def.weak, len: match[0].length });
    }
  }
  found.sort((a, b) => a.start - b.start || b.len - a.len);
  const chosen = [];
  let lastEnd = -1;
  for (const hit2 of found) {
    if (hit2.start < lastEnd) continue;
    chosen.push({ key: hit2.key, start: hit2.start, end: hit2.end, weak: hit2.weak });
    lastEnd = hit2.end;
  }
  return chosen;
}
function prepare(line) {
  const lineWords = line.words && Array.isArray(line.words) && line.words.length ? line.words : null;
  const words = lineWords ?? [{ text: (line.text || "").trim(), conf: line.conf ?? null, x0: line.x0 ?? 0, y0: line.y0 ?? 0, x1: line.x1 ?? 0, y1: line.y1 ?? 0 }];
  const spans = [];
  let cursor = 0;
  const parts = [];
  for (const word of words) {
    spans.push({ start: cursor, end: cursor + word.text.length });
    parts.push(word.text);
    cursor += word.text.length + 1;
  }
  return { words, text: asciiDigits(parts.join(" ")), spans };
}
function wordsInRange(line, start, end) {
  return line.words.filter((_, i) => line.spans[i].end > start && line.spans[i].start < end);
}
function wordIndexAt(line, offset) {
  const index2 = line.spans.findIndex((span) => offset >= span.start && offset < span.end + 1);
  return index2 < 0 ? 0 : index2;
}
function cleanValue(text2) {
  const lead = text2.length - text2.replace(/^[\s:：\-–—|#.~*%`'"“”]+/, "").length;
  return { text: text2.slice(lead).replace(/[\s|~*%`'"“”]+$/, ""), lead };
}
function confidenceOf(words) {
  const scored = words.filter((w) => w.conf !== null && w.text.trim());
  if (!scored.length) return null;
  return Math.round(scored.reduce((sum, w) => sum + w.conf, 0) / scored.length * 10) / 10;
}
function boxOf(words) {
  if (!words.length) return null;
  return { x0: Math.min(...words.map((w) => w.x0)), y0: Math.min(...words.map((w) => w.y0)), x1: Math.max(...words.map((w) => w.x1)), y1: Math.max(...words.map((w) => w.y1)) };
}
var MONTHS = {
  jan: 1,
  january: 1,
  januari: 1,
  feb: 2,
  february: 2,
  februari: 2,
  mar: 3,
  march: 3,
  maret: 3,
  apr: 4,
  april: 4,
  may: 5,
  mei: 5,
  jun: 6,
  june: 6,
  juni: 6,
  jul: 7,
  july: 7,
  juli: 7,
  aug: 8,
  august: 8,
  agu: 8,
  agt: 8,
  agustus: 8,
  sep: 9,
  sept: 9,
  september: 9,
  oct: 10,
  october: 10,
  okt: 10,
  oktober: 10,
  nov: 11,
  november: 11,
  nop: 11,
  dec: 12,
  december: 12,
  des: 12,
  desember: 12
};
function isoDate(year, month, day2) {
  if (year < 2e3 || year > 2100 || month < 1 || month > 12 || day2 < 1 || day2 > 31) return null;
  const date2 = new Date(Date.UTC(year, month - 1, day2));
  if (date2.getUTCFullYear() !== year || date2.getUTCMonth() !== month - 1 || date2.getUTCDate() !== day2) return null;
  return `${year}-${String(month).padStart(2, "0")}-${String(day2).padStart(2, "0")}`;
}
function parseDate(text2) {
  let m = text2.match(/\b(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})\b/);
  if (m) {
    const iso = isoDate(Number(m[1]), Number(m[2]), Number(m[3]));
    if (iso) return { iso, ambiguous: false, yearAssumed: false };
  }
  m = text2.match(/\b(\d{1,2})[-/.](\d{1,2})[-/.](\d{2}|\d{4})\b/);
  if (m) {
    const year = m[3].length === 2 ? 2e3 + Number(m[3]) : Number(m[3]);
    const iso = isoDate(year, Number(m[2]), Number(m[1]));
    if (iso) return { iso, ambiguous: Number(m[1]) <= 12 && Number(m[2]) <= 12 && m[1] !== m[2], yearAssumed: false };
  }
  m = text2.match(/\b(\d{1,2})(?:st|nd|rd|th)?[\s-]+([A-Za-z]{3,9})\.?,?[\s-]+(\d{4})\b/);
  if (m && MONTHS[m[2].toLowerCase()]) {
    const iso = isoDate(Number(m[3]), MONTHS[m[2].toLowerCase()], Number(m[1]));
    if (iso) return { iso, ambiguous: false, yearAssumed: false };
  }
  m = text2.match(/\b([A-Za-z]{3,9})\.?\s+(\d{1,2})(?:st|nd|rd|th)?,?\s+(\d{4})\b/);
  if (m && MONTHS[m[1].toLowerCase()]) {
    const iso = isoDate(Number(m[3]), MONTHS[m[1].toLowerCase()], Number(m[2]));
    if (iso) return { iso, ambiguous: false, yearAssumed: false };
  }
  m = text2.match(/\b(\d{1,2})[./-]([A-Za-z]{3,9})\.?(?:\s*,?\s*(\d{4}))?\b/);
  if (m && MONTHS[m[2].toLowerCase()]) {
    const year = m[3] ? Number(m[3]) : (/* @__PURE__ */ new Date()).getUTCFullYear();
    const iso = isoDate(year, MONTHS[m[2].toLowerCase()], Number(m[1]));
    if (iso) return { iso, ambiguous: false, yearAssumed: !m[3] };
  }
  return null;
}
function parseTime(text2) {
  const m = text2.match(/\b(\d{1,2})\s*[:.]\s*(\d{2})\s*(AM|PM|A\.M\.|P\.M\.)?/i);
  if (!m) return null;
  let hour = Number(m[1]);
  const minute = Number(m[2]);
  const meridiem = m[3]?.replace(/\./g, "").toUpperCase();
  if (minute > 59) return null;
  if (meridiem) {
    if (hour < 1 || hour > 12) return null;
    if (meridiem === "PM" && hour < 12) hour += 12;
    if (meridiem === "AM" && hour === 12) hour = 0;
  }
  if (hour > 23) return null;
  return `${String(hour).padStart(2, "0")}:${String(minute).padStart(2, "0")}`;
}
function parseAmount(text2) {
  const cleaned = text2.replace(/\d+(?:[.,]\d+)?\s*%/g, " ");
  const m = cleaned.match(/\d{1,3}(?:[.,]\d{3})+(?:[.,]\d{1,2})?|\d+(?:[.,]\d{1,2})?/);
  if (!m) return null;
  const token = m[0];
  const lastDot = token.lastIndexOf(".");
  const lastComma = token.lastIndexOf(",");
  let warning;
  let normalized;
  if (lastDot >= 0 && lastComma >= 0) {
    normalized = lastDot > lastComma ? token.replace(/,/g, "") : token.replace(/\./g, "").replace(",", ".");
  } else if (lastComma >= 0) {
    const tail = token.length - lastComma - 1;
    normalized = tail === 3 ? token.replace(/,/g, "") : token.replace(",", ".");
  } else if (lastDot >= 0) {
    const tail = token.length - lastDot - 1;
    if (tail === 3) {
      normalized = token.replace(/\./g, "");
      warning = "AMOUNT_SEPARATOR_AMBIGUOUS";
    } else normalized = token;
  } else normalized = token;
  const value = Number(normalized);
  if (!Number.isFinite(value)) return null;
  return { value: Math.round(value * 100) / 100, warning };
}
function currencyIn(text2) {
  const m = text2.match(/\b(SAR|SR|USD|IDR)\b|US\$|\bRp\b\.?|\$|﷼|ر\.س/i);
  if (!m) return null;
  const raw = m[0];
  const key = raw.toUpperCase();
  if (key === "SAR" || key === "SR" || raw === "\uFDFC" || raw === "\u0631.\u0633") return { code: "SAR", raw };
  if (key === "USD" || key === "US$" || raw === "$") return { code: "USD", raw };
  return { code: "IDR", raw };
}
var STATIONS = [
  { re: /king\s*abdul\s*aziz\s*(?:int\w*\s*)?airport|\bkaia\b|jeddah\s*(?:int\w*\s*)?airport|bandara\s*jeddah/i, name: "King Abdulaziz Airport" },
  { re: /king\s*abdullah\s*economic\s*city|\bkaec\b|rabigh/i, name: "King Abdullah Economic City" },
  { re: /mak+ah|mecca|\bmakka\b/i, name: "Makkah" },
  { re: /madin(?:ah|a)\b|medina/i, name: "Madinah" },
  { re: /sul[ae]?i?ma?niyah|sulaymaniyah|jeddah|jiddah|jedda\b/i, name: "Jeddah" }
];
function canonicalStation(raw) {
  for (const station of STATIONS) if (station.re.test(raw)) return station.name;
  return null;
}
var titleCase = (text2) => text2.toLowerCase().replace(/\b([a-z])/g, (c) => c.toUpperCase());
function codeToken(raw, opts = {}) {
  const minLen = opts.minLen ?? 2;
  for (const token of raw.trim().split(/\s+/)) {
    const code = token.toUpperCase().replace(/[^A-Z0-9]/g, "");
    if (code.length < minLen) continue;
    if (opts.needDigit && !/\d/.test(code)) continue;
    return code;
  }
  return "";
}
var stripLeadingZeros = (code) => code ? code.replace(/^0+(?=\d)/, "") || "0" : "";
var NAME_STOPWORDS = /* @__PURE__ */ new Set(["DETAILS", "DETAIL", "INFORMATION", "INFO", "NAME", "TICKET", "TRAVEL", "JOURNEY", "SUMMARY", "DATA", "TYPE", "COUNT", "NUMBER", "NO"]);
function normalizeField(key, rawIn) {
  const raw = rawIn.trim();
  if (!raw || raw.length > 90) return null;
  switch (key) {
    case "bookingCode": {
      const tokens = raw.split(/\s+/);
      let code = tokens[0];
      if (code.length < 5 && tokens[1]) code += tokens[1];
      code = code.toUpperCase().replace(/[^A-Z0-9-]/g, "");
      if (!/^[A-Z0-9][A-Z0-9-]{4,24}$/.test(code)) return null;
      if (!/\d/.test(code) && !(raw === raw.toUpperCase() && code.length >= 6)) return null;
      return { value: code };
    }
    case "ticketNumber": {
      const tokens = raw.split(/\s+/);
      let code = tokens[0];
      if (/^\d+$/.test(code)) {
        for (let i = 1; i < tokens.length && /^\d+$/.test(tokens[i]); i += 1) code += tokens[i];
      }
      code = code.toUpperCase().replace(/[^A-Z0-9-]/g, "");
      if (!/^[A-Z0-9-]{6,24}$/.test(code) || (code.match(/\d/g) ?? []).length < 4) return null;
      return { value: code };
    }
    case "passengerName": {
      if (/\d/.test(raw)) return null;
      const name = raw.replace(/[^A-Za-z .'-]/g, " ").replace(/\s+/g, " ").trim().toUpperCase();
      const tokens = name.split(" ").filter((t) => t.replace(/[^A-Z]/g, "").length >= 1);
      if (name.replace(/[^A-Z]/g, "").length < 3 || tokens.length > 8) return null;
      if (tokens.every((t) => NAME_STOPWORDS.has(t))) return null;
      return { value: name };
    }
    case "passport": {
      const code = codeToken(raw, { needDigit: true });
      if (!/^[A-Z0-9]{6,12}$/.test(code) || !/\d/.test(code)) return null;
      return { value: code };
    }
    case "origin":
    case "destination": {
      for (const station of STATIONS) if (station.re.test(raw)) return { value: station.name, known: true };
      if (/\d/.test(raw) || !/^[A-Za-z][A-Za-z .'-]{1,39}$/.test(raw) || raw.split(/\s+/).length > 5) return null;
      return { value: titleCase(raw.replace(/\s+/g, " ")), known: false };
    }
    case "travelDate": {
      const parsed = parseDate(raw);
      if (!parsed) return null;
      const warnings = [];
      if (parsed.ambiguous) warnings.push("DATE_AMBIGUOUS_DDMM");
      if (parsed.yearAssumed) warnings.push("DATE_YEAR_ASSUMED");
      return { value: parsed.iso, warnings };
    }
    case "departure":
    case "arrival": {
      const time = parseTime(raw);
      if (!time) return null;
      const date2 = parseDate(raw);
      const warnings = [];
      if (date2?.ambiguous) warnings.push("DATE_AMBIGUOUS_DDMM");
      if (date2?.yearAssumed) warnings.push("DATE_YEAR_ASSUMED");
      return { value: time, date: date2?.iso, warnings };
    }
    case "train": {
      const code = stripLeadingZeros(codeToken(raw, { needDigit: true }));
      if (!/^[A-Z]{0,3}\d{1,5}[A-Z]?$/.test(code)) return null;
      return { value: code };
    }
    case "coach": {
      const code = stripLeadingZeros(codeToken(raw, { needDigit: true }));
      if (!/^(?:[A-Z]?\d{1,3}[A-Z]?|[A-Z])$/.test(code)) return null;
      return { value: code };
    }
    case "seat": {
      const code = codeToken(raw, { minLen: 1 });
      if (!/^(?:\d{1,3}[A-Z]|[A-Z]\d{1,3}|\d{1,3})$/.test(code)) return null;
      return { value: code };
    }
    case "seatType": {
      if (/window|jendela/i.test(raw)) return { value: "Window" };
      if (/aisle|lorong/i.test(raw)) return { value: "Aisle" };
      if (/middle|tengah/i.test(raw)) return { value: "Middle" };
      if (/standard|regular/i.test(raw)) return { value: "Standard" };
      if (!/^[A-Za-z][A-Za-z -]{1,23}$/.test(raw)) return null;
      return { value: titleCase(raw) };
    }
    case "serviceClass": {
      if (/econom|ekonomi/i.test(raw)) return { value: "Economy" };
      if (/business|bisnis/i.test(raw)) return { value: "Business" };
      if (/first|premium/i.test(raw)) return { value: /premium/i.test(raw) ? "Premium" : "First" };
      if (!/^[A-Za-z][A-Za-z -]{1,23}$/.test(raw)) return null;
      return { value: titleCase(raw) };
    }
    case "currency": {
      const found = currencyIn(raw);
      return found ? { value: found.code } : null;
    }
    case "price":
    case "vat":
    case "total": {
      const amount = parseAmount(raw);
      if (!amount) return null;
      const found = currencyIn(raw);
      return { value: amount.value, warnings: amount.warning ? [amount.warning] : [], currency: found?.code, currencyRaw: found?.raw };
    }
    default:
      return null;
  }
}
var METHOD_RANK = { LABEL_INLINE: 0, COLUMN: 1, LABEL_BELOW: 2 };
function parseTicketPage(lines) {
  const prepared = lines.map(prepare);
  const candidates = [];
  let order = 0;
  for (let i = 0; i < prepared.length; i += 1) {
    const line = prepared[i];
    const hits = findHits(line.text);
    if (!hits.length) continue;
    const slices = hits.map((hit2, idx) => {
      const next = hits[idx + 1];
      const end = next ? next.start : line.text.length;
      const cleaned = cleanValue(line.text.slice(hit2.end, end));
      return { hit: hit2, valueStart: hit2.end + cleaned.lead, valueEnd: end, text: cleaned.text };
    });
    const emptyCount = slices.filter((s) => !s.text).length;
    const below = prepared[i + 1];
    const belowHasHits = below ? findHits(below.text).length > 0 : true;
    const columnWords = (idx) => {
      if (!below || belowHasHits) return [];
      const colX = (n2) => line.words[wordIndexAt(line, slices[n2].hit.start)].x0;
      const heights = below.words.map((w) => w.y1 - w.y0).filter((h) => h > 0);
      const tol = Math.max(6, 0.6 * (heights.length ? heights.reduce((a, b) => a + b, 0) / heights.length : 12));
      const left = colX(idx) - tol;
      const right = idx + 1 < slices.length ? colX(idx + 1) - tol : Number.POSITIVE_INFINITY;
      return below.words.filter((w) => w.x0 >= left && w.x0 < right);
    };
    let positional = null;
    const tcsIdx = slices.map((s, idx) => ({ s, idx })).filter(({ s }) => s.hit.key === "train" || s.hit.key === "coach" || s.hit.key === "seat");
    if (tcsIdx.length >= 2 && below && !belowHasHits) {
      const numerics = [...below.words].sort((a, b) => a.x0 - b.x0).filter((w) => /\d/.test(w.text.replace(/[^A-Z0-9]/gi, "")));
      if (numerics.length === tcsIdx.length) {
        positional = new Map(tcsIdx.map(({ idx }, k) => [idx, [numerics[k]]]));
      }
    }
    const columnCandidate = (idx) => positional?.get(idx) ?? columnWords(idx);
    slices.forEach((slice, idx) => {
      if (slice.text) {
        candidates.push({ key: slice.hit.key, raw: slice.text, method: "LABEL_INLINE", line: i, order: order++, weak: slice.hit.weak, words: wordsInRange(line, slice.valueStart, slice.valueEnd) });
        if (emptyCount >= 2) {
          const words = columnCandidate(idx);
          if (words.length) candidates.push({ key: slice.hit.key, raw: words.map((w) => w.text).join(" "), method: "COLUMN", line: i, order: order++, weak: slice.hit.weak, words });
        }
        return;
      }
      if (!below || belowHasHits) return;
      if (emptyCount >= 2) {
        const words = columnCandidate(idx);
        if (words.length) candidates.push({ key: slice.hit.key, raw: words.map((w) => w.text).join(" "), method: "COLUMN", line: i, order: order++, weak: slice.hit.weak, words });
      } else if (idx === slices.length - 1) {
        candidates.push({ key: slice.hit.key, raw: below.text, method: "LABEL_BELOW", line: i, order: order++, weak: slice.hit.weak, words: below.words });
      }
    });
  }
  const fields = {};
  const warnings = [];
  const currencyHints = [];
  let departureDate = null;
  const ticketValues = /* @__PURE__ */ new Set();
  for (const key of FIELD_KEYS) {
    const list = candidates.filter((c) => c.key === key).sort((a, b) => Number(a.weak) - Number(b.weak) || METHOD_RANK[a.method] - METHOD_RANK[b.method] || a.order - b.order);
    const accepted = [];
    for (const cand of list) {
      const norm = normalizeField(key, cand.raw);
      if (!norm) continue;
      if (cand.weak && (key === "origin" || key === "destination") && !norm.known) continue;
      if (cand.weak && key === "passengerName" && cand.raw !== cand.raw.toUpperCase()) continue;
      accepted.push({ cand, norm });
    }
    if (!accepted.length) continue;
    if (key === "ticketNumber") accepted.forEach((a) => ticketValues.add(String(a.norm.value)));
    const pick = key === "origin" || key === "destination" ? accepted.find((a) => a.norm.known) ?? accepted[0] : accepted[0];
    const field = { value: pick.norm.value, raw: pick.cand.raw, confidence: confidenceOf(pick.cand.words), method: pick.cand.method, line: pick.cand.line, bbox: boxOf(pick.cand.words) };
    fields[key] = field;
    pick.norm.warnings?.forEach((w) => {
      if (!warnings.includes(w)) warnings.push(w);
    });
    if (pick.norm.currency) currencyHints.push({ code: pick.norm.currency, raw: pick.norm.currencyRaw ?? pick.norm.currency, line: pick.cand.line, words: pick.cand.words });
    if ((key === "departure" || key === "arrival") && pick.norm.date && !departureDate) departureDate = { iso: pick.norm.date, field };
  }
  const stationHits = [];
  prepared.forEach((line, i) => {
    const m = line.text.match(/(.+?)\s+(\d{1,2})[./-]([A-Za-z]{3,9})\.?\s+(\d{1,2})\s*[:.]\s*(\d{2})/);
    if (!m) return;
    const stationWords = m[1].trim().split(/\s+/);
    let station = null;
    for (let n2 = Math.min(3, stationWords.length); n2 >= 1 && !station; n2 -= 1) {
      station = canonicalStation(stationWords.slice(-n2).join(" "));
    }
    if (!station) return;
    const words = wordsInRange(line, m.index ?? 0, (m.index ?? 0) + m[0].length);
    stationHits.push({ line: i, station, stationRaw: m[1].trim(), dateText: `${m[2]}.${m[3]}`, timeText: `${m[4]}:${m[5]}`, words });
  });
  const firstStation = stationHits[0];
  const lastStation = stationHits.length > 1 ? stationHits[stationHits.length - 1] : null;
  const stationDate = (hit2) => {
    const parsed = parseDate(hit2.dateText);
    return parsed ? { iso: parsed.iso, yearAssumed: !!parsed.yearAssumed } : null;
  };
  const stationTime = (hit2) => parseTime(hit2.timeText);
  if (!fields.origin && firstStation) {
    fields.origin = { value: firstStation.station, raw: firstStation.stationRaw, confidence: confidenceOf(firstStation.words), method: "STATION_LINE", line: firstStation.line, bbox: boxOf(firstStation.words) };
  }
  if (!fields.destination && lastStation) {
    fields.destination = { value: lastStation.station, raw: lastStation.stationRaw, confidence: confidenceOf(lastStation.words), method: "STATION_LINE", line: lastStation.line, bbox: boxOf(lastStation.words) };
  }
  if (!fields.travelDate && firstStation) {
    const parsed = stationDate(firstStation);
    if (parsed) {
      fields.travelDate = { value: parsed.iso, raw: firstStation.dateText, confidence: confidenceOf(firstStation.words), method: "STATION_LINE", line: firstStation.line, bbox: boxOf(firstStation.words) };
      if (parsed.yearAssumed && !warnings.includes("DATE_YEAR_ASSUMED")) warnings.push("DATE_YEAR_ASSUMED");
    }
  }
  if (!fields.departure && firstStation) {
    const time = stationTime(firstStation);
    if (time) fields.departure = { value: time, raw: firstStation.timeText, confidence: confidenceOf(firstStation.words), method: "STATION_LINE", line: firstStation.line, bbox: boxOf(firstStation.words) };
  }
  if (!fields.arrival && lastStation) {
    const time = stationTime(lastStation);
    if (time) fields.arrival = { value: time, raw: lastStation.timeText, confidence: confidenceOf(lastStation.words), method: "STATION_LINE", line: lastStation.line, bbox: boxOf(lastStation.words) };
  }
  if (!fields.passengerName) {
    for (let i = 0; i < Math.min(prepared.length, 8); i += 1) {
      const text2 = prepared[i].text.trim();
      if (text2.length < 6 || text2.length > 60) continue;
      if (findHits(prepared[i].text).length) continue;
      if (text2 !== text2.toUpperCase() || /\d/.test(text2) || !/^[A-Z .'-]+$/.test(text2)) continue;
      const words = text2.split(/\s+/);
      if (words.length < 2 || words.length > 4 || !words.every((w) => w.replace(/[^A-Z]/g, "").length >= 2)) continue;
      if (STATIONS.some((s) => s.re.test(text2))) continue;
      const norm = normalizeField("passengerName", text2);
      if (!norm) continue;
      fields.passengerName = { value: norm.value, raw: text2, confidence: confidenceOf(prepared[i].words), method: "STANDALONE_LINE", line: i, bbox: boxOf(prepared[i].words) };
      break;
    }
  }
  const standaloneWord = (key, re) => {
    if (fields[key]) return;
    for (let i = 0; i < prepared.length; i += 1) {
      const m = prepared[i].text.match(re);
      if (!m) continue;
      const norm = normalizeField(key, m[0]);
      if (!norm) continue;
      fields[key] = { value: norm.value, raw: m[0], confidence: confidenceOf(prepared[i].words), method: "STANDALONE_LINE", line: i, bbox: boxOf(prepared[i].words) };
      return;
    }
  };
  standaloneWord("serviceClass", /\b(economy|business|bisnis|first|premium)\b/i);
  standaloneWord("seatType", /\b(window|aisle|middle|standard|jendela|lorong|tengah|regular)\b/i);
  if (!fields.ticketNumber) {
    const found = [];
    prepared.forEach((line, i) => {
      if (/vat\s*no/i.test(line.text)) return;
      for (const m of line.text.matchAll(/\d{10,24}/g)) {
        found.push({ digits: m[0], line: i, words: wordsInRange(line, m.index ?? 0, (m.index ?? 0) + m[0].length) });
      }
    });
    const distinct = [...new Map(found.map((f) => [f.digits, f])).values()].sort((a, b) => b.digits.length - a.digits.length || a.line - b.line);
    if (distinct.length) {
      const best = distinct[0];
      const norm = normalizeField("ticketNumber", best.digits);
      if (norm) fields.ticketNumber = { value: norm.value, raw: best.digits, confidence: confidenceOf(best.words), method: "LONG_NUMBER", line: best.line, bbox: boxOf(best.words) };
      if (distinct.length > 1 && !warnings.includes("MULTIPLE_TICKET_NUMBERS")) warnings.push("MULTIPLE_TICKET_NUMBERS");
    }
  }
  if (!fields.passport) {
    for (let i = 0; i < prepared.length; i += 1) {
      const line = prepared[i];
      if (/vat\s*no/i.test(line.text)) continue;
      const m = line.text.match(/\b([A-Z0-9]{6,12})\s+(?:passport|paspor)\b/i) || line.text.match(/(?:passport|paspor)[:\s]+([A-Z0-9]{6,12})\b/i);
      if (m) {
        const norm = normalizeField("passport", m[1]);
        if (norm) {
          fields.passport = {
            value: norm.value,
            raw: m[1],
            confidence: confidenceOf(line.words),
            method: "STANDALONE_LINE",
            line: i,
            bbox: boxOf(line.words)
          };
          break;
        }
      }
    }
  }
  if (!fields.train || !fields.coach || !fields.seat) {
    for (let i = 0; i < prepared.length; i += 1) {
      if (/SEAT\s+COACH\s+TRAIN/i.test(prepared[i].text) || /TRAIN\s+NUMBER/i.test(prepared[i].text)) {
        for (let j = i + 1; j <= i + 3 && j < prepared.length; j += 1) {
          const candLine = prepared[j];
          const m = candLine.text.match(/\b(\d{1,4}[A-Za-z]?)\s+(\d{1,3})\s+(\d{4,6})\b/);
          if (m) {
            if (!fields.seat) {
              fields.seat = { value: m[1], raw: m[1], confidence: confidenceOf(candLine.words), method: "COLUMN", line: j, bbox: boxOf(candLine.words) };
            }
            if (!fields.coach) {
              fields.coach = { value: m[2], raw: m[2], confidence: confidenceOf(candLine.words), method: "COLUMN", line: j, bbox: boxOf(candLine.words) };
            }
            if (!fields.train) {
              fields.train = { value: m[3], raw: m[3], confidence: confidenceOf(candLine.words), method: "COLUMN", line: j, bbox: boxOf(candLine.words) };
            }
            break;
          }
        }
      }
    }
  }
  if (!fields.travelDate) {
    for (let i = 0; i < prepared.length; i += 1) {
      const line = prepared[i];
      const m = line.text.match(/\b(\d{1,2})\s+(JAN|FEB|MAR|APR|MAY|JUN|JUL|AUG|SEP|OCT|NOV|DEC)[A-Z]*\s+(\d{4})\b/i);
      if (m) {
        const parsed = parseDate(`${m[1]} ${m[2]} ${m[3]}`);
        if (parsed) {
          fields.travelDate = {
            value: parsed.iso,
            raw: m[0],
            confidence: confidenceOf(line.words),
            method: "STANDALONE_LINE",
            line: i,
            bbox: boxOf(line.words)
          };
          break;
        }
      }
    }
  }
  if (!fields.origin || !fields.destination) {
    for (let i = 0; i < prepared.length; i += 1) {
      if (/ARRIVAL\s+DEPARTURE\s+TO\s+FROM/i.test(prepared[i].text)) {
        for (let j = i + 1; j <= i + 3 && j < prepared.length; j += 1) {
          const candLine = prepared[j];
          const stMatch = candLine.text.match(/\b(MAKKAH|MADINAH|JEDDAH|KAEC|AIRPORT)\b.*\b(MAKKAH|MADINAH|JEDDAH|KAEC|AIRPORT)\b/i);
          if (stMatch) {
            const destStation = canonicalStation(stMatch[1]);
            const origStation = canonicalStation(stMatch[2]);
            if (origStation && !fields.origin) {
              fields.origin = { value: origStation, raw: stMatch[2], confidence: confidenceOf(candLine.words), method: "STATION_LINE", line: j, bbox: boxOf(candLine.words) };
            }
            if (destStation && !fields.destination) {
              fields.destination = { value: destStation, raw: stMatch[1], confidence: confidenceOf(candLine.words), method: "STATION_LINE", line: j, bbox: boxOf(candLine.words) };
            }
            break;
          }
        }
      }
    }
  }
  if (!fields.travelDate && departureDate) {
    fields.travelDate = { value: departureDate.iso, raw: departureDate.field.raw, confidence: departureDate.field.confidence, method: "FROM_DEPARTURE_FIELD", line: departureDate.field.line, bbox: departureDate.field.bbox };
  }
  if (!fields.currency && currencyHints.length) {
    const hint = currencyHints[0];
    fields.currency = { value: hint.code, raw: hint.raw, confidence: confidenceOf(hint.words), method: "CURRENCY_TOKEN", line: hint.line, bbox: boxOf(hint.words) };
  }
  if (ticketValues.size > 1 && !warnings.includes("MULTIPLE_TICKET_NUMBERS")) warnings.push("MULTIPLE_TICKET_NUMBERS");
  const { price, vat, total } = fields;
  if (price && vat && total && Math.abs(Number(price.value) + Number(vat.value) - Number(total.value)) > 0.02) warnings.push("AMOUNT_MISMATCH");
  for (const key of FIELD_KEYS) {
    const confidence = fields[key]?.confidence;
    if (confidence !== null && confidence !== void 0 && confidence < 60) warnings.push(`LOW_CONFIDENCE:${key}`);
  }
  return { fields, warnings, fieldsFound: Object.keys(fields).length };
}

// src/lib/hhr-ocr.ts
var HhrOcrNotFoundError = class extends Error {
};
var HhrOcrInputError = class extends Error {
};
var OCR_MAX_PAGES = 20;
var WEAK_TEXT_LAYER_FIELDS = 3;
async function ensureHhrOcrImmutabilityGuard() {
  return Promise.resolve();
}
var sha2562 = (bytes) => createHash4("sha256").update(bytes).digest("hex");
function dataUrlBytes2(dataUrl) {
  const match = dataUrl.match(/^data:([A-Za-z0-9.+-]+\/[A-Za-z0-9.+-]+);base64,([A-Za-z0-9+/]*={0,2})$/);
  return match ? { mimeType: match[1].toLowerCase(), bytes: Buffer.from(match[2], "base64") } : null;
}
function compactRaw(page) {
  return {
    engine: page.engine,
    lang: page.lang,
    width: page.width,
    height: page.height,
    scale: page.scale,
    lines: page.lines.map((line) => ({
      t: line.text,
      c: line.conf,
      b: [Math.round(line.x0), Math.round(line.y0), Math.round(line.x1), Math.round(line.y1)],
      w: line.words.map((w) => [w.text, w.conf, Math.round(w.x0), Math.round(w.y0), Math.round(w.x1), Math.round(w.y1)])
    }))
  };
}
function statusOf(page, parsed) {
  if (!page.lines.length) return "NO_TEXT";
  return parsed.fieldsFound === 0 ? "NO_FIELDS" : "EXTRACTED";
}
function sanitizePgText(val) {
  if (typeof val === "string") {
    return val.replace(/\0/g, "");
  }
  return val;
}
function rowFor(page, parsed, notes, ids, pagesTotal) {
  const normalized = { schema: 1, engine: page.engine, fields: parsed.fields, warnings: parsed.warnings, notes, fieldsFound: parsed.fieldsFound };
  const rawJsonStr = sanitizePgText(JSON.stringify(compactRaw(page))) || "{}";
  const normalizedJsonStr = sanitizePgText(JSON.stringify(normalized)) || "{}";
  const rawTextStr = sanitizePgText(page.rawText) || "";
  return {
    hhrBookingId: ids.hhrBookingId,
    sourceDocumentId: ids.sourceDocumentId,
    page: page.page,
    pagesTotal,
    ocrStatus: statusOf(page, parsed),
    engine: page.engine,
    lang: sanitizePgText(page.lang),
    rawText: rawTextStr,
    rawJson: rawJsonStr,
    normalizedJson: normalizedJsonStr,
    fieldsFound: parsed.fieldsFound,
    meanConfidence: page.meanConfidence === null || isNaN(page.meanConfidence) ? null : page.meanConfidence.toFixed(2),
    pageWidth: page.width,
    pageHeight: page.height,
    renderScale: typeof page.scale === "number" && !isNaN(page.scale) ? page.scale.toFixed(3) : "1.000",
    durationMs: Math.round(page.durationMs || 0)
  };
}
async function loadSourceDocument2(id) {
  if (!Number.isInteger(id) || id <= 0) throw new HhrOcrInputError("Source document id is invalid.");
  const [doc] = await db.select({
    id: hhrSourceDocuments.id,
    hhrBookingId: hhrSourceDocuments.hhrBookingId,
    fileName: hhrSourceDocuments.fileName,
    mimeType: hhrSourceDocuments.mimeType,
    fileData: hhrSourceDocuments.fileData,
    checksum: hhrSourceDocuments.checksum
  }).from(hhrSourceDocuments).where(eq5(hhrSourceDocuments.id, id));
  if (!doc) throw new HhrOcrNotFoundError("Source document not found.");
  return doc;
}
function parseJson2(value, fallback) {
  try {
    return value ? JSON.parse(value) : fallback;
  } catch {
    return fallback;
  }
}
async function buildExtraction2(doc, newlyProcessed, includeRaw) {
  const rows = await db.select().from(hhrOcrResults).where(eq5(hhrOcrResults.sourceDocumentId, doc.id)).orderBy(asc5(hhrOcrResults.page));
  const [booking] = await db.select({ bookingCode: hhrBookings.bookingCode }).from(hhrBookings).where(eq5(hhrBookings.id, doc.hhrBookingId));
  const pagesTotal = rows[0]?.pagesTotal ?? 0;
  const pagesLimit = Math.min(pagesTotal, OCR_MAX_PAGES);
  const stored = new Set(rows.map((r) => r.page));
  const remainingPages = Array.from({ length: pagesLimit }, (_, i) => i + 1).filter((n2) => !stored.has(n2));
  const pages = rows.map((row) => {
    const normalized = parseJson2(row.normalizedJson, {});
    const fields = {};
    for (const key of FIELD_KEYS) if (normalized.fields?.[key]) fields[key] = normalized.fields[key];
    return {
      id: row.id,
      page: row.page,
      status: row.ocrStatus,
      engine: row.engine,
      lang: row.lang,
      meanConfidence: row.meanConfidence === null ? null : Number(row.meanConfidence),
      fieldsFound: row.fieldsFound,
      fields,
      warnings: normalized.warnings ?? [],
      notes: normalized.notes ?? [],
      rawText: row.rawText,
      ...includeRaw ? { rawJson: parseJson2(row.rawJson, null) } : {},
      width: row.pageWidth,
      height: row.pageHeight,
      durationMs: row.durationMs
    };
  });
  const status = !rows.length ? "PENDING" : pages.some((p) => p.status === "EXTRACTED") ? "EXTRACTED" : pages.some((p) => p.status === "NO_FIELDS") ? "NO_FIELDS" : "NO_TEXT";
  return {
    sourceDocumentId: doc.id,
    hhrBookingId: doc.hhrBookingId,
    bookingCode: booking?.bookingCode ?? "",
    fileName: doc.fileName,
    pagesTotal,
    pagesStored: rows.length,
    pagesLimit,
    remainingPages,
    complete: rows.length > 0 && remainingPages.length === 0,
    truncatedPages: pagesTotal > OCR_MAX_PAGES,
    status,
    newlyProcessed,
    pages
  };
}
async function getHhrOcrExtraction(sourceDocumentId, options = {}) {
  const doc = await loadSourceDocument2(Number(sourceDocumentId));
  const extraction = await buildExtraction2(doc, 0, !!options.includeRaw);
  return extraction.pagesStored ? extraction : null;
}
async function extractOcrForSourceDocument(sourceDocumentId, options = {}) {
  const doc = await loadSourceDocument2(Number(sourceDocumentId));
  if (!doc.fileData || !doc.mimeType) throw new OcrProcessingError("Dokumen sumber tidak memiliki file tersimpan.");
  const parsedFile = dataUrlBytes2(doc.fileData);
  if (!parsedFile) throw new OcrProcessingError("File dokumen sumber tidak valid.");
  if (doc.checksum && sha2562(parsedFile.bytes) !== doc.checksum) throw new OcrProcessingError("Pemeriksaan integritas file sumber gagal (checksum tidak cocok).");
  await ensureHhrOcrImmutabilityGuard();
  const processed = await db.transaction(async (tx) => {
    await tx.execute(sql5`SELECT pg_advisory_xact_lock(7313, ${doc.id}::int)`);
    const existing = await tx.select({ page: hhrOcrResults.page, pagesTotal: hhrOcrResults.pagesTotal }).from(hhrOcrResults).where(eq5(hhrOcrResults.sourceDocumentId, doc.id));
    if (existing.length && existing.length >= Math.min(existing[0].pagesTotal, OCR_MAX_PAGES)) return 0;
    const skipPages = new Set(existing.map((r) => r.page));
    const scan = await ocrFilePages(parsedFile.bytes, parsedFile.mimeType, { skipPages, maxPages: OCR_MAX_PAGES, deadlineMs: options.deadlineMs });
    let inserted = 0;
    for (const page of scan.pages) {
      let chosen = page;
      let parsed = parseTicketPage(page.lines);
      const notes = [];
      if (page.engine === "TEXT_LAYER" && parsed.fieldsFound < WEAK_TEXT_LAYER_FIELDS && scan.kind === "pdf") {
        try {
          const retry = await ocrFilePages(parsedFile.bytes, parsedFile.mimeType, { mode: "ocr", onlyPages: [page.page], maxPages: OCR_MAX_PAGES });
          const ocrPage = retry.pages[0];
          if (ocrPage) {
            const ocrParsed = parseTicketPage(ocrPage.lines);
            if (ocrParsed.fieldsFound > parsed.fieldsFound) {
              chosen = ocrPage;
              parsed = ocrParsed;
              notes.push("TEXT_LAYER_WEAK_USED_OCR");
            }
          }
        } catch (error) {
          if (!(error instanceof OcrProcessingError)) throw error;
          notes.push("OCR_FALLBACK_FAILED");
        }
      }
      const result = await tx.insert(hhrOcrResults).values(rowFor(chosen, parsed, notes, { hhrBookingId: doc.hhrBookingId, sourceDocumentId: doc.id }, scan.pagesTotal)).onConflictDoNothing().returning({ id: hhrOcrResults.id });
      inserted += result.length;
    }
    return inserted;
  });
  return buildExtraction2(doc, processed, false);
}
async function updateHhrOcrPageManualFields(pageId, manualFields, actor = "Operator") {
  if (!Number.isInteger(pageId) || pageId <= 0) {
    throw new HhrOcrInputError("ID halaman OCR tidak valid.");
  }
  const [row] = await db.select().from(hhrOcrResults).where(eq5(hhrOcrResults.id, pageId));
  if (!row) {
    throw new HhrOcrNotFoundError("Data OCR halaman tidak ditemukan.");
  }
  const normalized = parseJson2(row.normalizedJson, { fields: {} });
  const existingFields = normalized.fields || {};
  const updatedFields = { ...existingFields };
  const CANON_KEY = {
    class: "serviceClass",
    travelClass: "serviceClass",
    date: "travelDate",
    departureDate: "travelDate",
    paxName: "passengerName",
    name: "passengerName",
    carriage: "coach",
    trainNumber: "train",
    pnr: "bookingCode"
  };
  for (const [rawKey, val] of Object.entries(manualFields)) {
    const key = CANON_KEY[rawKey] || rawKey;
    if (val === null || val === void 0 || val === "") {
      continue;
    }
    const strVal = String(val).trim();
    if (!strVal) continue;
    let typedVal = strVal;
    if (["price", "vat", "total"].includes(key)) {
      const num = Number(strVal.replace(/[^0-9.]/g, ""));
      if (!isNaN(num)) typedVal = num;
    }
    updatedFields[key] = {
      value: typedVal,
      raw: strVal,
      confidence: 100,
      method: "MANUAL",
      line: 0,
      bbox: null
    };
  }
  const fieldsFound = Object.keys(updatedFields).length;
  const newNormalized = {
    ...normalized,
    fields: updatedFields,
    fieldsFound
  };
  await db.update(hhrOcrResults).set({
    normalizedJson: JSON.stringify(newNormalized),
    fieldsFound,
    ocrStatus: fieldsFound > 0 ? "EXTRACTED" : row.ocrStatus
  }).where(eq5(hhrOcrResults.id, pageId));
  const recons = await db.select().from(hhrReconciliations).where(eq5(hhrReconciliations.ocrResultId, pageId));
  for (const r of recons) {
    const updates = {};
    if (updatedFields.bookingCode?.value) {
      updates.bookingCode = String(updatedFields.bookingCode.value);
    }
    if (updatedFields.ticketNumber?.value) {
      updates.ticketNumber = String(updatedFields.ticketNumber.value);
    }
    if (Object.keys(updates).length > 0) {
      await db.update(hhrReconciliations).set(updates).where(eq5(hhrReconciliations.id, r.id));
    }
    if (r.ticketId) {
      const ticketUpdates = {};
      if (updatedFields.price?.value !== void 0) ticketUpdates.fareAmount = String(Number(updatedFields.price.value).toFixed(2));
      if (updatedFields.vat?.value !== void 0) ticketUpdates.vatAmount = String(Number(updatedFields.vat.value).toFixed(2));
      if (updatedFields.total?.value !== void 0) ticketUpdates.totalAmount = String(Number(updatedFields.total.value).toFixed(2));
      if (updatedFields.currency?.value) ticketUpdates.fareCurrency = String(updatedFields.currency.value).toUpperCase();
      if (updatedFields.train?.value) ticketUpdates.trainNumber = String(updatedFields.train.value);
      if (updatedFields.coach?.value) ticketUpdates.carriage = String(updatedFields.coach.value);
      if (updatedFields.seat?.value) ticketUpdates.seat = String(updatedFields.seat.value);
      if (updatedFields.seatType?.value) ticketUpdates.seatType = String(updatedFields.seatType.value);
      if (updatedFields.departure?.value) ticketUpdates.departureTime = String(updatedFields.departure.value);
      if (updatedFields.arrival?.value) ticketUpdates.arrivalTime = String(updatedFields.arrival.value);
      if (updatedFields.serviceClass?.value) ticketUpdates.serviceClass = String(updatedFields.serviceClass.value);
      if (updatedFields.travelDate?.value) ticketUpdates.departureDate = String(updatedFields.travelDate.value);
      if (updatedFields.origin?.value && updatedFields.destination?.value) {
        ticketUpdates.route = `${updatedFields.origin.value} \u2192 ${updatedFields.destination.value}`;
      }
      if (Object.keys(ticketUpdates).length > 0) {
        await db.update(hhrTickets).set(ticketUpdates).where(eq5(hhrTickets.id, r.ticketId));
      }
    }
    if (r.passengerId) {
      const paxUpdates = {};
      if (updatedFields.passengerName?.value) paxUpdates.fullName = String(updatedFields.passengerName.value);
      if (updatedFields.passport?.value) paxUpdates.passportNumber = String(updatedFields.passport.value);
      if (Object.keys(paxUpdates).length > 0) {
        await db.update(hhrPassengers).set(paxUpdates).where(eq5(hhrPassengers.id, r.passengerId));
      }
    }
  }
  await db.insert(hhrAuditLog).values({
    event: "MANUAL_EDIT",
    actor: actor || "Operator",
    sourceDocumentId: row.sourceDocumentId,
    entityType: "ocr_result",
    entityId: pageId,
    bookingCode: updatedFields.bookingCode ? String(updatedFields.bookingCode.value) : null,
    ticketNumber: updatedFields.ticketNumber ? String(updatedFields.ticketNumber.value) : null,
    passengerName: updatedFields.passengerName ? String(updatedFields.passengerName.value) : null,
    result: "SUCCESS",
    detail: `Input manual / koreksi OCR hal ${row.page}: ${Object.keys(manualFields).join(", ")}`
  }).catch(() => void 0);
  const doc = await loadSourceDocument2(row.sourceDocumentId);
  const extraction = await buildExtraction2(doc, 0, false);
  const updatedPageView = extraction.pages.find((p) => p.id === pageId) || extraction.pages[0];
  return { page: updatedPageView, extraction };
}

// src/lib/manifest-scanner.ts
function cleanManifestText(raw, maxLen) {
  return String(raw ?? "").replace(/[\r\n\t]+/g, " ").replace(/\s{2,}/g, " ").trim().slice(0, maxLen);
}
function normalizeManifestGender(raw) {
  const s = String(raw ?? "").trim().toUpperCase();
  if (!s) return "";
  if (s === "M" || s === "L" || s === "LK" || s === "MR" || s === "TN" || s === "MALE" || s === "LAKI" || s === "LAKI-LAKI" || s === "PRIA") {
    return "M";
  }
  if (s === "F" || s === "P" || s === "PR" || s === "MRS" || s === "MS" || s === "MISS" || s === "NY" || s === "NN" || s === "FEMALE" || s === "PEREMPUAN" || s === "WANITA") {
    return "F";
  }
  return "";
}
var MONTHS_MAP = {
  JAN: "01",
  FEB: "02",
  MAR: "03",
  APR: "04",
  MEI: "05",
  MAY: "05",
  JUN: "06",
  JUL: "07",
  AGU: "08",
  AUG: "08",
  SEP: "09",
  OKT: "10",
  OCT: "10",
  NOV: "11",
  DES: "12",
  DEC: "12"
};
function normalizeManifestDate(raw) {
  if (raw == null || raw === "") return "";
  if (raw instanceof Date && !Number.isNaN(raw.getTime())) {
    return raw.toISOString().slice(0, 10);
  }
  if (typeof raw === "number" && Number.isFinite(raw) && raw > 1e3 && raw < 9e4) {
    const utcDays = Math.floor(raw - 25569);
    const d = new Date(utcDays * 86400 * 1e3);
    if (!Number.isNaN(d.getTime())) return d.toISOString().slice(0, 10);
  }
  const s = String(raw).trim();
  if (!s) return "";
  if (/^\d{4}-\d{2}-\d{2}$/.test(s)) return s;
  const isoPrefix = s.match(/^(\d{4}-\d{2}-\d{2})T/);
  if (isoPrefix) return isoPrefix[1];
  const ymdSlash = s.match(/^(\d{4})[\/.](\d{1,2})[\/.](\d{1,2})$/);
  if (ymdSlash) {
    return `${ymdSlash[1]}-${ymdSlash[2].padStart(2, "0")}-${ymdSlash[3].padStart(2, "0")}`;
  }
  const dmy = s.match(/^(\d{1,2})[\/\-.\s](\d{1,2})[\/\-.\s](\d{2,4})$/);
  if (dmy) {
    let year = Number(dmy[3]);
    if (dmy[3].length === 2) {
      year += year >= 40 ? 1900 : 2e3;
    }
    const day2 = Number(dmy[1]);
    const month = Number(dmy[2]);
    if (month >= 1 && month <= 12 && day2 >= 1 && day2 <= 31) {
      return `${String(year).padStart(4, "0")}-${String(month).padStart(2, "0")}-${String(day2).padStart(2, "0")}`;
    }
  }
  const dMonY = s.toUpperCase().match(/^(\d{1,2})[\s\-\/]([A-Z]{3})[\s\-\/](\d{2,4})$/);
  if (dMonY && MONTHS_MAP[dMonY[2]]) {
    let year = Number(dMonY[3]);
    if (dMonY[3].length === 2) {
      year += year >= 40 ? 1900 : 2e3;
    }
    return `${String(year).padStart(4, "0")}-${MONTHS_MAP[dMonY[2]]}-${dMonY[1].padStart(2, "0")}`;
  }
  return cleanManifestText(s, 30);
}
function mrzDateToIso(yymmdd, kind) {
  if (!/^\d{6}$/.test(yymmdd)) return "";
  const yy = Number(yymmdd.slice(0, 2));
  const mm = yymmdd.slice(2, 4);
  const dd = yymmdd.slice(4, 6);
  const nowYy = Number((/* @__PURE__ */ new Date()).toISOString().slice(2, 4));
  const year = kind === "dob" ? yy > nowYy ? 1900 + yy : 2e3 + yy : 2e3 + yy;
  return `${year}-${mm}-${dd}`;
}
function parseCsvBufferToRows(input) {
  const rawText = (typeof input === "string" ? input : input.toString("utf8")).replace(/^\uFEFF/, "");
  if (!rawText.trim()) return [];
  const firstLine = rawText.split(/\r?\n/).find((l) => l.trim().length > 0) || "";
  const commaCount = (firstLine.match(/,/g) || []).length;
  const semiCount = (firstLine.match(/;/g) || []).length;
  const tabCount = (firstLine.match(/\t/g) || []).length;
  const delimiter = semiCount > commaCount && semiCount >= tabCount ? ";" : tabCount > commaCount ? "	" : ",";
  const rows = [];
  let row = [];
  let cell2 = "";
  let inQuotes = false;
  for (let i = 0; i < rawText.length; i += 1) {
    const ch = rawText[i];
    if (inQuotes) {
      if (ch === '"') {
        if (rawText[i + 1] === '"') {
          cell2 += '"';
          i += 1;
        } else {
          inQuotes = false;
        }
      } else {
        cell2 += ch;
      }
    } else if (ch === '"') {
      inQuotes = true;
    } else if (ch === delimiter) {
      row.push(cell2.trim());
      cell2 = "";
    } else if (ch === "\r") {
      if (rawText[i + 1] === "\n") i += 1;
      row.push(cell2.trim());
      if (row.some((v) => v.length > 0)) rows.push(row);
      row = [];
      cell2 = "";
    } else if (ch === "\n") {
      row.push(cell2.trim());
      if (row.some((v) => v.length > 0)) rows.push(row);
      row = [];
      cell2 = "";
    } else {
      cell2 += ch;
    }
  }
  row.push(cell2.trim());
  if (row.some((v) => v.length > 0)) rows.push(row);
  return rows;
}
function classifyColumnHeader(headerRaw) {
  const h = headerRaw.toLowerCase().replace(/[_.\-\/]+/g, " ").replace(/\s+/g, " ").trim();
  if (!h) return null;
  if (/^(no|no\.?|#|urut|seq|nomor)$/.test(h)) return "rowNo";
  if (h.includes("passport") || h.includes("paspor") || h === "pp no" || h === "no pp") {
    if (h.includes("exp") || h.includes("berlaku") || h.includes("valid") || h.includes("doi")) {
      return "passportExpiry";
    }
    if (h.includes("issue") || h.includes("terbit")) return null;
    return "passportNumber";
  }
  if (h.includes("expir") || h.includes("tgl exp") || h.includes("masa berlaku") || h === "doe") {
    return "passportExpiry";
  }
  if (h.includes("visa") || h.includes("mofa") || h.includes("enjaz")) return "visaNumber";
  if (h.includes("voucher") || h.includes("spj") || h.includes("pnr") || h.includes("kode booking") || h.includes("ref")) {
    return "voucherCode";
  }
  if (h.includes("first name") || h.includes("given") || h.includes("nama depan")) return "givenName";
  if (h.includes("last name") || h.includes("surname") || h.includes("nama belakang")) return "surname";
  if (h.includes("nama") || h.includes("full name") || h.includes("fullname") || h.includes("jamaah") || h.includes("passenger") || h.includes("pilgrim") || h === "name" || h === "pax name") {
    return "fullName";
  }
  if (h.includes("nation") || h.includes("warga") || h.includes("wn") || h.includes("negara") || h.includes("country")) {
    return "nationality";
  }
  if (h === "jk" || h === "l/p" || h === "l p" || h === "lp" || h.includes("gender") || h.includes("kelamin") || h === "sex" || h.includes("title")) {
    return "gender";
  }
  if (h.includes("lahir") || h.includes("birth") || h === "dob" || h === "ttl") {
    return "dateOfBirth";
  }
  if (h.includes("room") || h.includes("kamar") || h.includes("bed")) {
    return "roomType";
  }
  if (h.includes("hp") || h.includes("phone") || h.includes("telp") || h.includes("wa") || h.includes("mobile")) {
    return "phone";
  }
  if (h.includes("note") || h.includes("catatan") || h.includes("ket") || h.includes("remark") || h.includes("mahram")) {
    return "notes";
  }
  return null;
}
var SKIP_NAME_VALUES = /* @__PURE__ */ new Set([
  "total",
  "subtotal",
  "grand total",
  "jumlah",
  "no",
  "nama",
  "nama jamaah",
  "full name",
  "name",
  "passenger name"
]);
function parseJamaahManifestFromSpreadsheetRows(rows, ctx) {
  const stringRows = rows.map((r) => Array.isArray(r) ? r.map((c) => c == null ? "" : String(c).trim()) : []).filter((r) => r.some((cell2) => cell2.length > 0));
  if (!stringRows.length) {
    return { detectedColumns: [], entries: [] };
  }
  let headerRowIdx = -1;
  let bestScore = 0;
  let columnMap = /* @__PURE__ */ new Map();
  const searchLimit = Math.min(10, stringRows.length);
  for (let i = 0; i < searchLimit; i += 1) {
    const candidate = /* @__PURE__ */ new Map();
    let score = 0;
    stringRows[i].forEach((cell2, colIdx) => {
      const key = classifyColumnHeader(cell2);
      if (key) {
        candidate.set(colIdx, key);
        score += key === "rowNo" ? 0.5 : 1;
      }
    });
    const hasNameOrId = Array.from(candidate.values()).some(
      (k) => k === "fullName" || k === "givenName" || k === "passportNumber" || k === "visaNumber"
    );
    if (hasNameOrId && score > bestScore) {
      bestScore = score;
      headerRowIdx = i;
      columnMap = candidate;
    }
  }
  const detectedColumns = headerRowIdx >= 0 ? stringRows[headerRowIdx].filter((h) => h.length > 0) : ["Col 1", "Col 2", "Col 3"];
  const startIdx = headerRowIdx >= 0 ? headerRowIdx + 1 : 0;
  const entries = [];
  for (let rIdx = startIdx; rIdx < stringRows.length; rIdx += 1) {
    const rawRow = rows[rIdx] ?? stringRows[rIdx];
    const strRow = stringRows[rIdx];
    if (!strRow.some((c) => c.length > 0)) continue;
    let fullName = "";
    let givenName = "";
    let surname = "";
    let passportNumber = "";
    let visaNumber = "";
    let voucherCode = "";
    let nationality = "";
    let gender = "";
    let dateOfBirth = "";
    let passportExpiry = "";
    let roomType = "";
    let phone = "";
    let notes = "";
    if (headerRowIdx >= 0) {
      columnMap.forEach((field, colIdx) => {
        const rawCell = Array.isArray(rawRow) ? rawRow[colIdx] : strRow[colIdx];
        const cell2 = strRow[colIdx] || "";
        if (!cell2) return;
        switch (field) {
          case "fullName":
            fullName = cleanManifestText(cell2, 160);
            break;
          case "givenName":
            givenName = cleanManifestText(cell2, 80);
            break;
          case "surname":
            surname = cleanManifestText(cell2, 80);
            break;
          case "passportNumber":
            passportNumber = cleanManifestText(cell2.toUpperCase(), 40);
            break;
          case "visaNumber":
            visaNumber = cleanManifestText(cell2.toUpperCase(), 60);
            break;
          case "voucherCode":
            voucherCode = cleanManifestText(cell2.toUpperCase(), 80);
            break;
          case "nationality":
            nationality = cleanManifestText(cell2.toUpperCase(), 60);
            break;
          case "gender":
            gender = normalizeManifestGender(cell2);
            break;
          case "dateOfBirth":
            dateOfBirth = normalizeManifestDate(rawCell ?? cell2);
            break;
          case "passportExpiry":
            passportExpiry = normalizeManifestDate(rawCell ?? cell2);
            break;
          case "roomType":
            roomType = cleanManifestText(cell2.toUpperCase(), 40);
            break;
          case "phone":
            phone = cleanManifestText(cell2, 40);
            break;
          case "notes":
            notes = cleanManifestText(cell2, 300);
            break;
          case "rowNo":
            break;
        }
      });
    } else {
      const cells = /^\d{1,4}$/.test(strRow[0]) ? strRow.slice(1) : strRow;
      fullName = cleanManifestText(cells[0] || "", 160);
      const second = cleanManifestText(cells[1] || "", 60).toUpperCase();
      if (ctx.docCategory === "VISA") visaNumber = second;
      else if (ctx.docCategory === "VOUCHER") voucherCode = second;
      else passportNumber = second;
      if (cells[2]) {
        const g = normalizeManifestGender(cells[2]);
        if (g) gender = g;
        else if (!visaNumber) visaNumber = cleanManifestText(cells[2].toUpperCase(), 60);
      }
    }
    if (!fullName && (givenName || surname)) {
      fullName = cleanManifestText([givenName, surname].filter(Boolean).join(" "), 160);
    }
    if (!fullName && passportNumber) {
      fullName = `Jamaah (${passportNumber})`;
    } else if (!fullName && visaNumber) {
      fullName = `Jamaah (${visaNumber})`;
    }
    if (!fullName || SKIP_NAME_VALUES.has(fullName.toLowerCase())) continue;
    if (ctx.docCategory === "VOUCHER" && !voucherCode && ctx.fileName) {
      const m = ctx.fileName.toUpperCase().match(/(?:VCH|SPJ|VOUCHER)[-_ ]?[A-Z0-9-]{3,}/);
      if (m) voucherCode = cleanManifestText(m[0], 80);
    }
    entries.push({
      fullName,
      passportNumber,
      visaNumber,
      voucherCode,
      nationality,
      gender,
      dateOfBirth,
      passportExpiry,
      roomType,
      phone,
      notes,
      confidence: headerRowIdx >= 0 ? 96 : 80,
      sourceRow: rIdx + 1
    });
  }
  return { detectedColumns, entries };
}
function parseJamaahManifestFromText(text2, ctx) {
  const lines = String(text2 || "").split(/\r?\n/).map((l) => l.replace(/\s+/g, " ").trim()).filter((l) => l.length > 0);
  const rawPreviewLines = lines.slice(0, 30);
  const baseConfidence = typeof ctx.meanConfidence === "number" && Number.isFinite(ctx.meanConfidence) ? Math.max(40, Math.min(99, Math.round(ctx.meanConfidence))) : 88;
  const entries = [];
  const docVoucherMatch = text2.match(/\b(?:SPJ|VCH|VOUCHER|BOOKING\s*CODE|PNR)\s*[:#\-]?\s*([A-Z0-9][A-Z0-9\-\/]{3,24})\b/i);
  const docLevelVoucher = docVoucherMatch ? cleanManifestText(docVoucherMatch[1].toUpperCase(), 80) : "";
  for (let i = 0; i < lines.length; i += 1) {
    const compact1 = lines[i].replace(/\s+/g, "").toUpperCase();
    const mrz1Match = compact1.match(/^P<[A-Z]{3}([A-Z0-9<]{5,})/);
    if (mrz1Match) {
      const nameRaw = mrz1Match[1];
      const parts = nameRaw.split("<<");
      const surname = (parts[0] || "").replace(/</g, " ").trim();
      const given = (parts.slice(1).join(" ") || "").replace(/</g, " ").trim();
      const fullName = cleanManifestText([given, surname].filter(Boolean).join(" ") || surname, 160);
      let passportNumber = "";
      let nationality = "";
      let dateOfBirth = "";
      let gender = "";
      let passportExpiry = "";
      const nextCompact = (lines[i + 1] || "").replace(/\s+/g, "").toUpperCase();
      const mrz2Match = nextCompact.match(
        /^([A-Z0-9]{7,9})<?[0-9<]?([A-Z]{3})(\d{6})\d?([MF<])(\d{6})/
      );
      if (mrz2Match) {
        passportNumber = cleanManifestText(mrz2Match[1].replace(/</g, ""), 40);
        nationality = cleanManifestText(mrz2Match[2], 60);
        dateOfBirth = mrzDateToIso(mrz2Match[3], "dob");
        gender = mrz2Match[4] === "M" || mrz2Match[4] === "F" ? mrz2Match[4] : "";
        passportExpiry = mrzDateToIso(mrz2Match[5], "exp");
        i += 1;
      }
      if (fullName) {
        entries.push({
          fullName,
          passportNumber,
          visaNumber: "",
          voucherCode: docLevelVoucher,
          nationality: nationality || "IDN",
          gender,
          dateOfBirth,
          passportExpiry,
          roomType: "",
          phone: "",
          notes: "Extracted via Passport MRZ",
          confidence: Math.min(99, baseConfidence + 5),
          sourceRow: i + 1
        });
      }
    }
  }
  const PASSPORT_TOKEN_RE = /\b([A-Z]{1,2}\d{6,8})\b/;
  const VISA_TOKEN_RE = /\b((?:60|20|70)\d{7,10})\b/;
  const DATE_TOKEN_RE = /\b(\d{4}-\d{2}-\d{2}|\d{1,2}[\/\-]\d{1,2}[\/\-]\d{2,4}|\d{1,2}\s+(?:JAN|FEB|MAR|APR|MEI|MAY|JUN|JUL|AGU|AUG|SEP|OKT|OCT|NOV|DES|DEC)\s+\d{2,4})\b/gi;
  const ROOM_TOKEN_RE = /\b(QUAD|TRIPLE|DOUBLE|TWIN|SINGLE|SUITE)\b/i;
  for (let idx = 0; idx < lines.length; idx += 1) {
    const line = lines[idx];
    if (/^P<[A-Z]{3}/i.test(line)) continue;
    if (/(?:nama\s+jamaah|passport\s+no|no\.?\s*paspor|manifest\s+data|daftar\s+jamaah)/i.test(line)) {
      continue;
    }
    const numbered = line.match(/^(\d{1,3})[.)\s\-|]+(.+)$/);
    const hasDelimitedCols = line.includes("|") || line.includes("	") || /\s{2,}/.test(line);
    if (!numbered && !hasDelimitedCols) continue;
    const payload = (numbered ? numbered[2] : line).trim();
    const pMatch = payload.match(PASSPORT_TOKEN_RE);
    const vMatch = payload.match(VISA_TOKEN_RE);
    const rMatch = payload.match(ROOM_TOKEN_RE);
    const dateMatches = Array.from(payload.matchAll(DATE_TOKEN_RE)).map((m) => normalizeManifestDate(m[1]));
    if (!pMatch && !vMatch && !numbered) continue;
    let nameCandidate = payload.replace(PASSPORT_TOKEN_RE, " ").replace(VISA_TOKEN_RE, " ").replace(DATE_TOKEN_RE, " ").replace(ROOM_TOKEN_RE, " ").replace(/\b(?:L|P|M|F|MR|MRS|MS|IDN|INDONESIA|INDONESIAN)\b/gi, " ").replace(/[|]+/g, " ").replace(/\s{2,}/g, " ").trim();
    nameCandidate = cleanManifestText(nameCandidate.replace(/^[\d.\-:;,\s]+|[\d.\-:;,\s]+$/g, ""), 160);
    if (!nameCandidate || nameCandidate.length < 3 || !/[A-Za-z]{2,}/.test(nameCandidate)) continue;
    if (SKIP_NAME_VALUES.has(nameCandidate.toLowerCase())) continue;
    let gender = "";
    if (/\b(?:MRS|MS|MISS|NY|P|F|FEMALE|PEREMPUAN)\b/i.test(payload)) gender = "F";
    else if (/\b(?:MR|TN|L|M|MALE|LAKI)\b/i.test(payload)) gender = "M";
    entries.push({
      fullName: nameCandidate,
      passportNumber: pMatch ? pMatch[1].toUpperCase() : "",
      visaNumber: vMatch ? vMatch[1].toUpperCase() : "",
      voucherCode: docLevelVoucher,
      nationality: /\b(?:IDN|INDONESIA|WNI)\b/i.test(payload) ? "IDN" : "",
      gender,
      dateOfBirth: dateMatches[0] || "",
      passportExpiry: dateMatches[1] || "",
      roomType: rMatch ? rMatch[1].toUpperCase() : "",
      phone: "",
      notes: numbered ? `Row #${numbered[1]}` : "",
      confidence: pMatch || vMatch ? baseConfidence : Math.max(60, baseConfidence - 12),
      sourceRow: idx + 1
    });
  }
  if (entries.length === 0) {
    const extractLabeled = (re) => {
      for (const l of lines) {
        const m = l.match(re);
        if (m && m[1]) return cleanManifestText(m[1], 160);
      }
      return "";
    };
    let fullName = extractLabeled(/(?:full\s*name|nama\s*lengkap|nama\s*jamaah|name|pax\s*name)\s*[:\-]\s*(.+)/i) || [
      extractLabeled(/(?:given\s*names?|first\s*name)\s*[:\-]\s*(.+)/i),
      extractLabeled(/(?:surname|last\s*name)\s*[:\-]\s*(.+)/i)
    ].filter(Boolean).join(" ");
    const passportNumber = extractLabeled(/(?:passport\s*(?:no|number)?|no\.?\s*paspor)\s*[:#\-]?\s*([A-Z0-9]{6,15})/i).toUpperCase() || (text2.match(PASSPORT_TOKEN_RE)?.[1]?.toUpperCase() || "");
    const visaNumber = extractLabeled(/(?:visa\s*(?:no|number)|no\.?\s*visa|mofa\s*(?:no|number)|enjaz)\s*[:#\-]?\s*([A-Z0-9]{6,20})/i).toUpperCase() || (text2.match(VISA_TOKEN_RE)?.[1]?.toUpperCase() || "");
    const voucherCode = extractLabeled(/(?:voucher|spj|booking\s*(?:code|ref)|confirmation\s*(?:no|number))\s*[:#\-]?\s*([A-Z0-9\-\/]{4,30})/i).toUpperCase() || docLevelVoucher;
    const nationality = extractLabeled(/(?:nationality|kewarganegaraan|country)\s*[:\-]\s*([A-Za-z ]{2,40})/i).toUpperCase();
    const dobRaw = extractLabeled(/(?:date\s*of\s*birth|tgl\.?\s*lahir|tanggal\s*lahir|dob)\s*[:\-]\s*(.+)/i);
    const expRaw = extractLabeled(/(?:date\s*of\s*expiry|expiry\s*date|berlaku\s*s\/d|tgl\.?\s*expired)\s*[:\-]\s*(.+)/i);
    const genderRaw = extractLabeled(/(?:sex|gender|jenis\s*kelamin)\s*[:\-]\s*([A-Za-z\/\- ]{1,20})/i);
    const roomType = extractLabeled(/(?:room\s*type|tipe\s*kamar|kamar)\s*[:\-]\s*([A-Za-z0-9 ]{2,30})/i).toUpperCase();
    const phone = extractLabeled(/(?:phone|telp|hp|mobile|whatsapp)\s*[:\-]\s*([+0-9\- ]{6,25})/i);
    fullName = cleanManifestText(fullName, 160);
    if (!fullName && (passportNumber || visaNumber || voucherCode)) {
      fullName = passportNumber ? `Jamaah (${passportNumber})` : visaNumber ? `Jamaah (${visaNumber})` : `Jamaah (${voucherCode})`;
    }
    if (fullName || passportNumber || visaNumber || voucherCode) {
      entries.push({
        fullName: fullName || cleanManifestText(ctx.fileName || "Jamaah Dokumen Scan", 160),
        passportNumber,
        visaNumber,
        voucherCode,
        nationality,
        gender: normalizeManifestGender(genderRaw),
        dateOfBirth: normalizeManifestDate(dobRaw),
        passportExpiry: normalizeManifestDate(expRaw),
        roomType,
        phone,
        notes: ctx.docCategory ? `Scan ${ctx.docCategory}` : "OCR Scan",
        confidence: baseConfidence,
        sourceRow: 1
      });
    }
  }
  const deduped = [];
  const seenKey = /* @__PURE__ */ new Set();
  for (const item of entries) {
    const key = item.passportNumber && `P:${item.passportNumber.toUpperCase()}` || item.visaNumber && `V:${item.visaNumber.toUpperCase()}` || `N:${item.fullName.toUpperCase()}`;
    if (seenKey.has(key)) {
      const existing = deduped.find(
        (d) => item.passportNumber && d.passportNumber.toUpperCase() === item.passportNumber.toUpperCase() || item.visaNumber && d.visaNumber.toUpperCase() === item.visaNumber.toUpperCase() || d.fullName.toUpperCase() === item.fullName.toUpperCase()
      );
      if (existing) {
        if (!existing.passportNumber && item.passportNumber) existing.passportNumber = item.passportNumber;
        if (!existing.visaNumber && item.visaNumber) existing.visaNumber = item.visaNumber;
        if (!existing.voucherCode && item.voucherCode) existing.voucherCode = item.voucherCode;
        if (!existing.dateOfBirth && item.dateOfBirth) existing.dateOfBirth = item.dateOfBirth;
        if (!existing.passportExpiry && item.passportExpiry) existing.passportExpiry = item.passportExpiry;
        if (!existing.gender && item.gender) existing.gender = item.gender;
        if (!existing.nationality && item.nationality) existing.nationality = item.nationality;
      }
      continue;
    }
    seenKey.add(key);
    deduped.push(item);
  }
  return { entries: deduped, rawPreviewLines };
}

// src/server/api.ts
import ExcelJS from "exceljs";

// src/lib/master-booking-transfer.ts
function round2(v) {
  return Math.round(v * 100) / 100;
}
function round4(v) {
  return Math.round(v * 1e4) / 1e4;
}
function sanitizeCellStr(v, maxLen = 240) {
  return String(v ?? "").replace(/[\r\n\t]+/g, " ").replace(/\s{2,}/g, " ").trim().slice(0, maxLen);
}
function safeSpreadsheetString(value) {
  const s = String(value ?? "");
  if (!s) return "";
  if (/^[=+\-@\t\r]/.test(s)) {
    return `'${s}`;
  }
  return s;
}
function parseFlexibleNumber(raw) {
  if (typeof raw === "number") return Number.isFinite(raw) ? raw : 0;
  let s = String(raw ?? "").trim();
  if (!s) return 0;
  s = s.replace(/^(rp|idr|sar|usd|\$)\s*/i, "").replace(/\s+/g, "");
  const hasComma = s.includes(",");
  const hasDot = s.includes(".");
  if (hasComma && hasDot) {
    if (s.lastIndexOf(",") > s.lastIndexOf(".")) {
      s = s.replace(/\./g, "").replace(",", ".");
    } else {
      s = s.replace(/,/g, "");
    }
  } else if (hasComma) {
    const parts = s.split(",");
    if (parts.length === 2 && parts[1].length <= 2) {
      s = s.replace(",", ".");
    } else {
      s = s.replace(/,/g, "");
    }
  } else if (hasDot) {
    const parts = s.split(".");
    if (parts.length > 2 || parts.length === 2 && parts[1].length === 3 && Number(parts[0]) > 0) {
      s = s.replace(/\./g, "");
    }
  }
  const n2 = Number(s);
  return Number.isFinite(n2) ? n2 : 0;
}
function normalizeHeaderKey(raw) {
  return String(raw ?? "").toLowerCase().replace(/[^a-z0-9]+/g, "_").replace(/^_+|_+$/g, "");
}
function normalizeServiceName(raw) {
  const s = sanitizeCellStr(raw, 40);
  if (!s) return "Hotel";
  if (isServiceKey(s)) return s;
  const low = s.toLowerCase();
  if (low.includes("visa")) return "Visa";
  if (low.includes("hotel")) return "Hotel";
  if (low.includes("haramain") || low.includes("hhr") || low.includes("kereta")) return "Haramain";
  if (low.includes("tiket") || low.includes("ticket") || low.includes("flight") || low.includes("pesawat")) return "Ticket";
  if (low.includes("vehicle") || low.includes("armada") || low.includes("bus") || low.includes("transport")) return "Vehicle";
  if (low.includes("b2b")) return "LA B2B";
  if (low.includes("la") || low.includes("city tour") || low.includes("land")) return "LA / City Tour";
  return SERVICE_KEYS.includes(s) ? s : "Hotel";
}
function normalizeCurrencyCode(raw, fallback = "SAR") {
  const s = String(raw ?? "").trim().toUpperCase();
  if (s === "IDR" || s === "RP" || s === "RUPIAH") return "IDR";
  if (s === "USD" || s === "US$" || s === "$") return "USD";
  if (s === "SAR" || s === "SR" || s === "RIYAL") return "SAR";
  return fallback;
}
function normalizeDirection(raw) {
  const s = String(raw ?? "").trim().toLowerCase();
  if (s === "out" || s === "pay out" || s === "pout" || s === "vendor" || s === "keluar" || s === "uang keluar" || s === "credit_vendor" || s === "debit_hpp") {
    return "out";
  }
  return "in";
}
function normalizeBookingStatusInput(raw) {
  const s = sanitizeCellStr(raw, 24).toLowerCase();
  if (!s) return "Confirmed";
  if (s === "pending") return "Pending";
  if (s === "in progress" || s === "inprogress" || s === "proses") return "In progress";
  if (s === "completed" || s === "selesai") return "Completed";
  if (s === "cancelled" || s === "canceled" || s === "batal") return "Cancelled";
  if (s === "archived" || s === "arsip") return "Archived";
  return "Confirmed";
}
function normalizeDateOrFallback(raw, fallback) {
  const norm = normalizeManifestDate(raw);
  if (/^\d{4}-\d{2}-\d{2}$/.test(norm)) return norm;
  return fallback;
}
function rowToRecord(headers, values) {
  const rec = {};
  for (let i = 0; i < headers.length; i++) {
    const key = headers[i];
    if (!key) continue;
    rec[key] = values[i];
  }
  return rec;
}
function pickField(rec, aliases) {
  for (const a of aliases) {
    const v = rec[a];
    if (v !== void 0 && v !== null && String(v).trim() !== "") return v;
  }
  return "";
}
function mapBookingRecord(rec, rowNumber, fallbackDate) {
  const reference = sanitizeCellStr(
    pickField(rec, ["reference", "ref", "booking_reference", "booking_ref", "no_booking", "kode_booking"]),
    40
  );
  const serviceRaw = pickField(rec, ["service", "layanan", "jenis_layanan", "produk"]);
  const description = sanitizeCellStr(
    pickField(rec, ["description", "deskripsi", "keterangan", "paket", "rincian", "detail"]),
    240
  );
  const clientName = sanitizeCellStr(
    pickField(rec, ["client_name", "client", "agen", "client_agen", "nama_client", "agent"]),
    180
  );
  const vendorName = sanitizeCellStr(
    pickField(rec, ["vendor_name", "vendor", "supplier", "nama_vendor"]),
    180
  );
  const sell = parseFlexibleNumber(
    pickField(rec, ["sell_amount", "sell", "nilai_jual", "harga_jual", "total_sell", "tagihan"])
  );
  const hpp = parseFlexibleNumber(
    pickField(rec, ["hpp_amount", "hpp", "cost", "biaya", "total_hpp"])
  );
  if (!reference && !description && !clientName && sell <= 0) return null;
  if (/^(total|ringkasan|grand total|summary)/i.test(reference || description)) return null;
  const clientCurrency = normalizeCurrencyCode(
    pickField(rec, ["client_currency", "cur_jual", "mata_uang_jual", "currency", "cur"]),
    "SAR"
  );
  const vendorCurrency = normalizeCurrencyCode(
    pickField(rec, ["vendor_currency", "cur_hpp", "mata_uang_biaya", "cur_biaya"]),
    clientCurrency
  );
  const manualRateRaw = parseFlexibleNumber(
    pickField(rec, ["manual_rate", "kurs_acuan", "exchange_rate", "kurs"])
  );
  const manualRate = clientCurrency === "IDR" ? 1 : manualRateRaw > 0 ? manualRateRaw : getDefaultManualRate(clientCurrency);
  const invoiceDate = normalizeDateOrFallback(
    pickField(rec, ["invoice_date", "tgl_invoice", "tanggal_invoice", "tanggal", "date"]),
    fallbackDate
  );
  const startDate = normalizeManifestDate(pickField(rec, ["start_date", "tgl_mulai", "check_in", "departure"]));
  const endDate = normalizeManifestDate(pickField(rec, ["end_date", "tgl_selesai", "check_out", "return"]));
  const autoPaidInAmount = parseFlexibleNumber(
    pickField(rec, ["auto_paid_in_amount", "paid_in", "bayar_masuk", "dp_masuk", "pembayaran_client"])
  );
  const autoPaidOutAmount = parseFlexibleNumber(
    pickField(rec, ["auto_paid_out_amount", "paid_out", "bayar_vendor", "bayar_keluar", "pembayaran_vendor"])
  );
  return {
    rowNumber,
    reference,
    service: normalizeServiceName(serviceRaw),
    description: description || `${normalizeServiceName(serviceRaw)} ${clientName || reference}`.trim().slice(0, 240),
    clientName,
    vendorName,
    invoiceDate,
    startDate: /^\d{4}-\d{2}-\d{2}$/.test(startDate) ? startDate : void 0,
    endDate: /^\d{4}-\d{2}-\d{2}$/.test(endDate) ? endDate : void 0,
    startEta: sanitizeCellStr(pickField(rec, ["start_eta", "eta"]), 120) || void 0,
    endEtd: sanitizeCellStr(pickField(rec, ["end_etd", "etd"]), 120) || void 0,
    clientCurrency,
    sell: round2(sell),
    vendorCurrency,
    hpp: round2(hpp),
    manualRate,
    status: normalizeBookingStatusInput(pickField(rec, ["status", "status_booking"])),
    hotelCity: sanitizeCellStr(pickField(rec, ["hotel_city", "kota_hotel"]), 100) || void 0,
    hotelName: sanitizeCellStr(pickField(rec, ["hotel_name", "nama_hotel"]), 180) || void 0,
    airlineRoute: sanitizeCellStr(pickField(rec, ["airline_route", "rute", "route"]), 180) || void 0,
    visaProduct: sanitizeCellStr(pickField(rec, ["visa_product", "produk_visa"]), 60) || void 0,
    notes: sanitizeCellStr(pickField(rec, ["notes", "catatan"]), 400) || void 0,
    autoPaidInAmount: autoPaidInAmount > 0 ? round2(autoPaidInAmount) : void 0,
    autoPaidInCurrency: autoPaidInAmount > 0 ? normalizeCurrencyCode(pickField(rec, ["auto_paid_in_cur", "paid_in_currency"]), clientCurrency) : void 0,
    autoPaidInRate: autoPaidInAmount > 0 ? parseFlexibleNumber(pickField(rec, ["auto_paid_in_rate", "paid_in_rate"])) || void 0 : void 0,
    autoPaidInDate: autoPaidInAmount > 0 ? normalizeDateOrFallback(pickField(rec, ["auto_paid_in_date", "paid_in_date"]), invoiceDate) : void 0,
    autoPaidInAccount: autoPaidInAmount > 0 ? sanitizeCellStr(pickField(rec, ["auto_paid_in_account", "paid_in_account"]), 120) || void 0 : void 0,
    autoPaidOutAmount: autoPaidOutAmount > 0 ? round2(autoPaidOutAmount) : void 0,
    autoPaidOutCurrency: autoPaidOutAmount > 0 ? normalizeCurrencyCode(pickField(rec, ["auto_paid_out_cur", "paid_out_currency"]), vendorCurrency) : void 0,
    autoPaidOutRate: autoPaidOutAmount > 0 ? parseFlexibleNumber(pickField(rec, ["auto_paid_out_rate", "paid_out_rate"])) || void 0 : void 0,
    autoPaidOutDate: autoPaidOutAmount > 0 ? normalizeDateOrFallback(pickField(rec, ["auto_paid_out_date", "paid_out_date"]), invoiceDate) : void 0,
    autoPaidOutAccount: autoPaidOutAmount > 0 ? sanitizeCellStr(pickField(rec, ["auto_paid_out_account", "paid_out_account"]), 120) || void 0 : void 0
  };
}
function mapPaymentRecord(rec, rowNumber, fallbackDate) {
  const bookingReference = sanitizeCellStr(
    pickField(rec, ["booking_reference", "booking_ref", "ref_booking", "reference", "ref"]),
    40
  );
  const paymentNumber = sanitizeCellStr(
    pickField(rec, ["payment_number", "no_payment", "nomor_transaksi", "number", "no_kwitansi"]),
    40
  );
  const amount = parseFlexibleNumber(pickField(rec, ["amount", "nominal", "jumlah", "nilai"]));
  const baseAmountIdr = parseFlexibleNumber(
    pickField(rec, ["base_amount_idr", "base_amount", "nominal_idr", "nilai_idr", "idr"])
  );
  if (!bookingReference && !paymentNumber && amount <= 0 && baseAmountIdr <= 0) return null;
  if (/^(total|ringkasan|grand total)/i.test(paymentNumber || bookingReference)) return null;
  const direction = normalizeDirection(pickField(rec, ["direction", "arah", "jenis", "type"]));
  const currency = normalizeCurrencyCode(pickField(rec, ["currency", "cur", "mata_uang"]), "IDR");
  const actualRate = parseFlexibleNumber(pickField(rec, ["actual_rate", "kurs_aktual", "kurs", "rate"]));
  const originCurrencyRaw = pickField(rec, ["origin_currency", "mata_uang_asal"]);
  const originRate = parseFlexibleNumber(pickField(rec, ["origin_rate", "kurs_asal"]));
  const originAmount = parseFlexibleNumber(pickField(rec, ["origin_amount", "nominal_asal"]));
  const terminRaw = Math.floor(parseFlexibleNumber(pickField(rec, ["termin", "angsuran"])));
  return {
    rowNumber,
    source: "SHEET",
    paymentNumber,
    bookingReference,
    direction,
    transactionDate: normalizeDateOrFallback(
      pickField(rec, ["transaction_date", "tanggal_transaksi", "tgl_bayar", "date", "tanggal"]),
      fallbackDate
    ),
    partyName: sanitizeCellStr(pickField(rec, ["party_name", "party", "client_vendor", "pihak"]), 180) || void 0,
    currency,
    amount: round2(Math.abs(amount)),
    actualRate: actualRate > 0 ? actualRate : void 0,
    baseAmountIdr: baseAmountIdr > 0 ? round2(Math.abs(baseAmountIdr)) : void 0,
    originCurrency: originCurrencyRaw ? normalizeCurrencyCode(originCurrencyRaw, currency) : void 0,
    originRate: originRate > 0 ? originRate : void 0,
    originAmount: originAmount > 0 ? round2(Math.abs(originAmount)) : void 0,
    accountName: sanitizeCellStr(pickField(rec, ["account_name", "account", "akun_kas", "akun", "bank"]), 120) || void 0,
    method: sanitizeCellStr(pickField(rec, ["method", "metode", "cara_bayar"]), 40) || "Bank Transfer",
    termin: terminRaw > 0 ? terminRaw : null,
    approvalStatus: sanitizeCellStr(pickField(rec, ["approval_status", "status"]), 20) || "APPROVED",
    description: sanitizeCellStr(pickField(rec, ["description", "deskripsi", "keterangan"]), 240) || void 0,
    notes: sanitizeCellStr(pickField(rec, ["notes", "catatan"]), 1e3) || void 0
  };
}
function sheetRowsToParsedTables(sheets, sourceFormat, fallbackDate) {
  const bookings2 = [];
  const payments2 = [];
  const warnings = [];
  for (const sheet of sheets) {
    if (!sheet.rows || sheet.rows.length < 2) continue;
    const sheetNameLow = sheet.name.toLowerCase();
    if (sheetNameLow.includes("referensi") || sheetNameLow.includes("panduan") || sheetNameLow.includes("guide")) {
      continue;
    }
    let headerIdx = 0;
    let headers = [];
    for (let r = 0; r < Math.min(6, sheet.rows.length); r++) {
      const normalized = sheet.rows[r].map((c) => normalizeHeaderKey(c));
      if (normalized.some(
        (h) => [
          "reference",
          "ref",
          "service",
          "layanan",
          "sell_amount",
          "sell",
          "nilai_jual",
          "payment_number",
          "booking_reference",
          "direction",
          "amount"
        ].includes(h)
      )) {
        headerIdx = r;
        headers = normalized;
        break;
      }
    }
    if (!headers.length) {
      headers = sheet.rows[0].map((c) => normalizeHeaderKey(c));
    }
    const isPaymentSheet = sheetNameLow.includes("payment") || sheetNameLow.includes("pembayaran") || headers.includes("direction") && (headers.includes("amount") || headers.includes("base_amount_idr"));
    for (let i = headerIdx + 1; i < sheet.rows.length; i++) {
      const rec = rowToRecord(headers, sheet.rows[i]);
      const excelRowNum = i + 1;
      if (isPaymentSheet) {
        const mapped = mapPaymentRecord(rec, excelRowNum, fallbackDate);
        if (mapped) {
          const st = String(mapped.approvalStatus || "").toUpperCase();
          if (st === "VOIDED" || st === "REVERSAL") continue;
          payments2.push(mapped);
        }
      } else {
        const mapped = mapBookingRecord(rec, excelRowNum, fallbackDate);
        if (mapped) bookings2.push(mapped);
      }
    }
  }
  if (bookings2.length === 0 && payments2.length === 0) {
    warnings.push("Tidak ada baris booking maupun history pembayaran yang dikenali pada file.");
  }
  return { sourceFormat, bookings: bookings2, payments: payments2, warnings };
}
async function parseMasterUploadBuffer(params) {
  const fallbackDate = params.fallbackDate || (/* @__PURE__ */ new Date()).toISOString().slice(0, 10);
  const nameLow = (params.fileName || "").toLowerCase();
  if (nameLow.endsWith(".json")) {
    const raw = JSON.parse(params.buffer.toString("utf8"));
    const rawBookings = Array.isArray(raw) ? raw : Array.isArray(raw?.bookings) ? raw.bookings : [];
    const rawPayments = Array.isArray(raw?.payments) ? raw.payments : [];
    const bookings2 = [];
    const payments2 = [];
    rawBookings.forEach((item, idx) => {
      const rec = {};
      for (const [k, v] of Object.entries(item || {})) rec[normalizeHeaderKey(k)] = v;
      const mapped = mapBookingRecord(rec, idx + 1, fallbackDate);
      if (mapped) bookings2.push(mapped);
    });
    rawPayments.forEach((item, idx) => {
      const rec = {};
      for (const [k, v] of Object.entries(item || {})) rec[normalizeHeaderKey(k)] = v;
      const mapped = mapPaymentRecord(rec, idx + 1, fallbackDate);
      if (mapped) {
        const st = String(mapped.approvalStatus || "").toUpperCase();
        if (st !== "VOIDED" && st !== "REVERSAL") payments2.push(mapped);
      }
    });
    return { sourceFormat: "JSON", bookings: bookings2, payments: payments2, warnings: [] };
  }
  if (nameLow.endsWith(".csv") || nameLow.endsWith(".txt")) {
    const rows = parseCsvBufferToRows(params.buffer);
    return sheetRowsToParsedTables([{ name: "CSV_Import", rows }], "CSV", fallbackDate);
  }
  const ExcelJS2 = (await import("exceljs")).default;
  const wb = new ExcelJS2.Workbook();
  const arrayBuffer = params.buffer.buffer.slice(
    params.buffer.byteOffset,
    params.buffer.byteOffset + params.buffer.byteLength
  );
  await wb.xlsx.load(arrayBuffer);
  const sheets = [];
  wb.eachSheet((ws) => {
    const rows = [];
    ws.eachRow({ includeEmpty: false }, (row) => {
      const vals = Array.isArray(row.values) ? row.values.slice(1) : [];
      const cleaned = vals.map((cell2) => {
        if (cell2 && typeof cell2 === "object") {
          if (cell2 instanceof Date) return cell2;
          if ("result" in cell2) return cell2.result ?? "";
          if ("richText" in cell2 && Array.isArray(cell2.richText)) {
            return cell2.richText.map((t) => t.text).join("");
          }
          if ("text" in cell2) return cell2.text ?? "";
        }
        return cell2;
      });
      if (cleaned.some((c) => c !== null && c !== void 0 && String(c).trim() !== "")) {
        rows.push(cleaned);
      }
    });
    sheets.push({ name: ws.name, rows });
  });
  return sheetRowsToParsedTables(sheets, "XLSX", fallbackDate);
}
function computeSnapshotMetrics(bookings2, payments2, accounts2) {
  const assetAccounts = accounts2.filter((a) => a.type === "ASSET");
  const openingTotal = assetAccounts.reduce((s, a) => s + Number(a.openingBalance || 0), 0);
  let totalPayInIdr = 0;
  let totalPayOutIdr = 0;
  let assetDelta = 0;
  const assetIds = new Set(assetAccounts.map((a) => a.id));
  for (const p of payments2) {
    const base = Number(p.baseAmount || 0);
    if (p.direction === "in") totalPayInIdr += base;
    else totalPayOutIdr += base;
    if (assetIds.has(p.accountId)) {
      assetDelta += p.direction === "in" ? base : -base;
    }
  }
  let totalClientReceivableIdr = 0;
  let totalVendorPayableIdr = 0;
  let activeBookingsCount = 0;
  for (const b of bookings2) {
    if (isBookingCancelled(b)) continue;
    activeBookingsCount++;
    const inProg = computeBookingSideProgress(b, payments2, "in");
    const outProg = computeBookingSideProgress(b, payments2, "out");
    const inRate = resolveBookingOriginRate(b, "in");
    const outRate = resolveBookingOriginRate(b, "out");
    totalClientReceivableIdr += inProg.remainingOriginal * (inProg.originCurrency === "IDR" ? 1 : inRate);
    totalVendorPayableIdr += outProg.remainingOriginal * (outProg.originCurrency === "IDR" ? 1 : outRate);
  }
  return {
    bookingsCount: bookings2.length,
    activeBookingsCount,
    paymentsCount: payments2.length,
    totalCashAssetsIdr: round2(openingTotal + assetDelta),
    totalPayInIdr: round2(totalPayInIdr),
    totalPayOutIdr: round2(totalPayOutIdr),
    netCashflowProfitIdr: round2(totalPayInIdr - totalPayOutIdr),
    totalClientReceivableIdr: round2(totalClientReceivableIdr),
    totalVendorPayableIdr: round2(totalVendorPayableIdr)
  };
}
function planMasterBookingImport(params) {
  const { parsed, existingBookings, existingPayments, existingParties, existingAccounts } = params;
  const options = {
    autoCreateParties: params.options?.autoCreateParties ?? true,
    autoReconcileRounding: params.options?.autoReconcileRounding ?? true,
    capToRemaining: params.options?.capToRemaining ?? true,
    defaultAccountId: params.options?.defaultAccountId || existingAccounts.find((a) => a.type === "ASSET" && a.currency === "IDR")?.id || existingAccounts.find((a) => a.type === "ASSET")?.id || existingAccounts[0]?.id || 1,
    defaultCashDate: params.options?.defaultCashDate || (/* @__PURE__ */ new Date()).toISOString().slice(0, 10)
  };
  const warnings = [...parsed.warnings];
  const errors = [];
  const beforeMetrics = computeSnapshotMetrics(existingBookings, existingPayments, existingAccounts);
  const assetAccounts = existingAccounts.filter((a) => a.type === "ASSET");
  const accountById = new Map(existingAccounts.map((a) => [a.id, a]));
  const accountByKey = /* @__PURE__ */ new Map();
  for (const a of assetAccounts) {
    accountByKey.set(a.name.trim().toLowerCase(), a);
    accountByKey.set(a.code.trim().toLowerCase(), a);
  }
  const partyByKey = /* @__PURE__ */ new Map();
  for (const p of existingParties) {
    partyByKey.set(`${p.kind}:${p.name.trim().toLowerCase()}`, p);
    partyByKey.set(`${p.kind}:${p.code.trim().toLowerCase()}`, p);
  }
  const newParties = [];
  const plannedPartyByKey = /* @__PURE__ */ new Map();
  let autoPartyCounter = 1;
  const resolveOrCreateParty = (name, kind, preferredCurrency) => {
    const clean = sanitizeCellStr(name, 180);
    if (!clean) {
      return { id: null, error: `Nama ${kind === "client" ? "Client/Agen" : "Vendor"} wajib diisi pada booking baru.` };
    }
    const lookupKey = `${kind}:${clean.toLowerCase()}`;
    const found = partyByKey.get(lookupKey);
    if (found) return { id: found.id };
    const planned = plannedPartyByKey.get(lookupKey);
    if (planned) return { id: null, tempKey: planned.tempKey };
    if (!options.autoCreateParties) {
      return { id: null, error: `${kind === "client" ? "Client" : "Vendor"} "${clean}" belum terdaftar di CRM.` };
    }
    const tempKey = `NEW_PARTY_${autoPartyCounter++}`;
    const np = {
      tempKey,
      name: clean,
      kind,
      preferredCurrency: preferredCurrency || "SAR"
    };
    plannedPartyByKey.set(lookupKey, np);
    newParties.push(np);
    return { id: null, tempKey, created: true };
  };
  const existingBookingByRef = /* @__PURE__ */ new Map();
  for (const b of existingBookings) {
    existingBookingByRef.set(b.reference.trim().toUpperCase(), b);
  }
  const simBookings = existingBookings.map((b) => ({ ...b }));
  const simBookingByRef = new Map(
    simBookings.map((b) => [b.reference.trim().toUpperCase(), b])
  );
  let virtualBookingId = -1;
  let autoRefSeq = 1;
  const bookingActions = [];
  const inlinePayments = [];
  for (const row of parsed.bookings) {
    const refUpper = row.reference ? row.reference.trim().toUpperCase() : "";
    if (refUpper && existingBookingByRef.has(refUpper)) {
      const existingB = existingBookingByRef.get(refUpper);
      bookingActions.push({
        rowNumber: row.rowNumber,
        reference: existingB.reference,
        action: "SKIP_EXISTING",
        service: existingB.service,
        description: existingB.description,
        clientName: row.clientName || "\u2014",
        vendorName: row.vendorName || "\u2014",
        clientCurrency: existingB.clientCurrency || existingB.currency,
        sell: Number(existingB.sell || 0),
        vendorCurrency: existingB.vendorCurrency || existingB.currency,
        hpp: Number(existingB.hpp || 0),
        manualRate: resolveBookingOriginRate(existingB, "in"),
        invoiceDate: existingB.invoiceDate,
        reason: "Sudah ada di database \u2014 data booking eksisting dipertahankan 100% tanpa perubahan."
      });
      continue;
    }
    let finalRef = row.reference.trim();
    if (!finalRef) {
      const year = (/* @__PURE__ */ new Date()).getFullYear();
      do {
        finalRef = `BK-${year}-IMP${String(autoRefSeq++).padStart(3, "0")}`;
      } while (simBookingByRef.has(finalRef.toUpperCase()));
    }
    const finalRefUpper = finalRef.toUpperCase();
    if (simBookingByRef.has(finalRefUpper)) {
      bookingActions.push({
        rowNumber: row.rowNumber,
        reference: finalRef,
        action: "SKIP_EXISTING",
        service: row.service,
        description: row.description,
        clientName: row.clientName,
        vendorName: row.vendorName,
        clientCurrency: row.clientCurrency,
        sell: row.sell,
        vendorCurrency: row.vendorCurrency,
        hpp: row.hpp,
        manualRate: row.manualRate,
        invoiceDate: row.invoiceDate,
        reason: "Referensi duplikat dalam file upload \u2014 dilewati agar tidak ganda."
      });
      continue;
    }
    if (row.sell <= 0) {
      const msg = `Baris ${row.rowNumber} (${finalRef}): Nilai Jual harus lebih besar dari 0.`;
      errors.push(msg);
      bookingActions.push({
        rowNumber: row.rowNumber,
        reference: finalRef,
        action: "ERROR",
        service: row.service,
        description: row.description,
        clientName: row.clientName,
        vendorName: row.vendorName,
        clientCurrency: row.clientCurrency,
        sell: row.sell,
        vendorCurrency: row.vendorCurrency,
        hpp: row.hpp,
        manualRate: row.manualRate,
        invoiceDate: row.invoiceDate,
        reason: msg
      });
      continue;
    }
    const clientRes = resolveOrCreateParty(row.clientName, "client", row.clientCurrency);
    const vendorRes = resolveOrCreateParty(row.vendorName || row.clientName, "vendor", row.vendorCurrency);
    if (clientRes.error || vendorRes.error) {
      const msg = `Baris ${row.rowNumber} (${finalRef}): ${clientRes.error || vendorRes.error}`;
      errors.push(msg);
      bookingActions.push({
        rowNumber: row.rowNumber,
        reference: finalRef,
        action: "ERROR",
        service: row.service,
        description: row.description,
        clientName: row.clientName,
        vendorName: row.vendorName,
        clientCurrency: row.clientCurrency,
        sell: row.sell,
        vendorCurrency: row.vendorCurrency,
        hpp: row.hpp,
        manualRate: row.manualRate,
        invoiceDate: row.invoiceDate,
        reason: msg
      });
      continue;
    }
    const details = {
      quantities: row.service === "Hotel" ? { rooms: 1, nights: 1 } : { pax: 1 },
      sellRate: row.sell,
      costRate: row.hpp,
      sellCurrency: row.clientCurrency,
      costCurrency: row.vendorCurrency,
      manualExchangeRate: row.manualRate,
      ...row.startDate ? { startDate: row.startDate } : {},
      ...row.endDate ? { endDate: row.endDate } : {},
      ...row.startEta ? { startEta: row.startEta } : {},
      ...row.endEtd ? { endEtd: row.endEtd } : {},
      ...row.hotelName ? { hotelName: row.hotelName } : {},
      ...row.hotelCity ? { hotelCity: row.hotelCity } : {},
      ...row.airlineRoute ? { route: row.airlineRoute } : {},
      ...row.visaProduct ? { visaProduct: row.visaProduct } : {},
      ...row.notes ? { notes: row.notes } : {}
    };
    const simId = virtualBookingId--;
    const simBooking = {
      id: simId,
      reference: finalRef,
      service: row.service,
      description: row.description,
      clientId: clientRes.id,
      vendorId: vendorRes.id,
      currency: row.clientCurrency,
      clientCurrency: row.clientCurrency,
      vendorCurrency: row.vendorCurrency,
      sell: row.sell.toFixed(2),
      hpp: row.hpp.toFixed(2),
      serviceDetails: JSON.stringify(details),
      invoiceDate: row.invoiceDate,
      status: row.status || "Confirmed"
    };
    simBookings.push(simBooking);
    simBookingByRef.set(finalRefUpper, simBooking);
    bookingActions.push({
      rowNumber: row.rowNumber,
      reference: finalRef,
      action: "CREATE_NEW",
      service: row.service,
      description: row.description,
      clientName: row.clientName,
      vendorName: row.vendorName || row.clientName,
      clientCurrency: row.clientCurrency,
      sell: row.sell,
      vendorCurrency: row.vendorCurrency,
      hpp: row.hpp,
      manualRate: row.manualRate,
      invoiceDate: row.invoiceDate,
      payload: {
        reference: finalRef,
        service: row.service,
        description: row.description,
        clientId: clientRes.id,
        clientTempKey: clientRes.tempKey,
        vendorId: vendorRes.id,
        vendorTempKey: vendorRes.tempKey,
        currency: row.clientCurrency,
        clientCurrency: row.clientCurrency,
        vendorCurrency: row.vendorCurrency,
        sell: row.sell.toFixed(2),
        hpp: row.hpp.toFixed(2),
        serviceDetails: JSON.stringify(details),
        invoiceDate: row.invoiceDate,
        status: row.status || "Confirmed"
      }
    });
    if (row.autoPaidInAmount && row.autoPaidInAmount > 0) {
      inlinePayments.push({
        rowNumber: row.rowNumber,
        source: "INLINE_BOOKING",
        paymentNumber: "",
        bookingReference: finalRef,
        direction: "in",
        transactionDate: row.autoPaidInDate || row.invoiceDate,
        partyName: row.clientName,
        currency: row.autoPaidInCurrency || row.clientCurrency,
        amount: row.autoPaidInAmount,
        actualRate: row.autoPaidInRate,
        accountName: row.autoPaidInAccount,
        method: "Bank Transfer",
        description: `Pembayaran Masuk Master Import (${finalRef})`
      });
    }
    if (row.autoPaidOutAmount && row.autoPaidOutAmount > 0) {
      inlinePayments.push({
        rowNumber: row.rowNumber,
        source: "INLINE_BOOKING",
        paymentNumber: "",
        bookingReference: finalRef,
        direction: "out",
        transactionDate: row.autoPaidOutDate || row.invoiceDate,
        partyName: row.vendorName || row.clientName,
        currency: row.autoPaidOutCurrency || row.vendorCurrency,
        amount: row.autoPaidOutAmount,
        actualRate: row.autoPaidOutRate,
        accountName: row.autoPaidOutAccount,
        method: "Bank Transfer",
        description: `Pembayaran Vendor Master Import (${finalRef})`
      });
    }
  }
  const existingPayNumbers = new Set(existingPayments.map((p) => p.number.trim().toUpperCase()));
  const paymentFingerprint = (bRef, dir, date2, amt, baseIdr) => `${bRef.trim().toUpperCase()}::${dir}::${date2}::${amt.toFixed(2)}::${baseIdr.toFixed(2)}`;
  const existingFingerprints = /* @__PURE__ */ new Set();
  const bookingIdToRef = new Map(simBookings.map((b) => [b.id, b.reference]));
  for (const p of existingPayments) {
    if (isPaymentVoidedOrReversal(p)) continue;
    const ref = p.bookingId ? bookingIdToRef.get(p.bookingId) || "" : "";
    if (ref) {
      existingFingerprints.add(
        paymentFingerprint(ref, p.direction, p.transactionDate, Number(p.amount || 0), Number(p.baseAmount || 0))
      );
    }
  }
  const combinedPayments = [...parsed.payments, ...inlinePayments].sort((a, b) => {
    if (a.direction !== b.direction) return a.direction === "in" ? -1 : 1;
    if (a.transactionDate !== b.transactionDate) return a.transactionDate.localeCompare(b.transactionDate);
    return a.rowNumber - b.rowNumber;
  });
  const simPayments = existingPayments.map((p) => ({ ...p }));
  const paymentActions = [];
  let autoPayNumSeq = 1;
  let totalAdjustments = 0;
  for (const pRow of combinedPayments) {
    const refUpper = pRow.bookingReference.trim().toUpperCase();
    const targetBooking = simBookingByRef.get(refUpper);
    const resolvedAccount = (pRow.accountName ? accountByKey.get(pRow.accountName.trim().toLowerCase()) : void 0) || assetAccounts.find((a) => a.currency.toUpperCase() === pRow.currency.toUpperCase()) || accountById.get(options.defaultAccountId) || assetAccounts[0];
    const fallbackAccountId = resolvedAccount?.id || options.defaultAccountId;
    const fallbackAccountName = resolvedAccount?.name || "Kas Operasional";
    if (!targetBooking) {
      const msg = `Payment baris ${pRow.rowNumber}: Booking "${pRow.bookingReference || "(kosong)"}" tidak ditemukan di database maupun file upload.`;
      errors.push(msg);
      paymentActions.push({
        rowNumber: pRow.rowNumber,
        source: pRow.source,
        paymentNumber: pRow.paymentNumber || "\u2014",
        bookingReference: pRow.bookingReference || "\u2014",
        direction: pRow.direction,
        transactionDate: pRow.transactionDate,
        currency: pRow.currency,
        originalInputAmount: pRow.amount,
        adjustedAmount: pRow.amount,
        actualRate: pRow.actualRate || 1,
        baseAmountIdr: pRow.baseAmountIdr || 0,
        originCurrency: pRow.currency,
        originRate: pRow.actualRate || 1,
        originAmount: pRow.amount,
        termin: pRow.termin ?? null,
        accountId: fallbackAccountId,
        accountName: fallbackAccountName,
        action: "BLOCKED",
        adjustments: [],
        reason: msg
      });
      continue;
    }
    if (isBookingCancelled(targetBooking)) {
      const msg = `Payment baris ${pRow.rowNumber}: Booking ${targetBooking.reference} berstatus Cancelled.`;
      errors.push(msg);
      paymentActions.push({
        rowNumber: pRow.rowNumber,
        source: pRow.source,
        paymentNumber: pRow.paymentNumber || "\u2014",
        bookingReference: targetBooking.reference,
        direction: pRow.direction,
        transactionDate: pRow.transactionDate,
        currency: pRow.currency,
        originalInputAmount: pRow.amount,
        adjustedAmount: pRow.amount,
        actualRate: pRow.actualRate || 1,
        baseAmountIdr: pRow.baseAmountIdr || 0,
        originCurrency: pRow.currency,
        originRate: pRow.actualRate || 1,
        originAmount: pRow.amount,
        termin: pRow.termin ?? null,
        accountId: fallbackAccountId,
        accountName: fallbackAccountName,
        action: "BLOCKED",
        adjustments: [],
        reason: msg
      });
      continue;
    }
    const numUpper = pRow.paymentNumber ? pRow.paymentNumber.trim().toUpperCase() : "";
    if (numUpper && existingPayNumbers.has(numUpper)) {
      paymentActions.push({
        rowNumber: pRow.rowNumber,
        source: pRow.source,
        paymentNumber: pRow.paymentNumber,
        bookingReference: targetBooking.reference,
        direction: pRow.direction,
        transactionDate: pRow.transactionDate,
        currency: pRow.currency,
        originalInputAmount: pRow.amount,
        adjustedAmount: pRow.amount,
        actualRate: pRow.actualRate || 1,
        baseAmountIdr: pRow.baseAmountIdr || 0,
        originCurrency: pRow.originCurrency || pRow.currency,
        originRate: pRow.originRate || pRow.actualRate || 1,
        originAmount: pRow.originAmount || pRow.amount,
        termin: pRow.termin ?? null,
        accountId: fallbackAccountId,
        accountName: fallbackAccountName,
        action: "SKIP_EXISTING",
        adjustments: [],
        reason: `Nomor payment ${pRow.paymentNumber} sudah tercatat \u2014 dipertahankan tanpa perubahan.`
      });
      continue;
    }
    const adjustments = [];
    const payCur = pRow.currency.toUpperCase();
    let amount = pRow.amount;
    let rate = pRow.actualRate || 0;
    let baseIdr = pRow.baseAmountIdr || 0;
    if (payCur === "IDR") {
      if (rate !== 1 && amount > 0) adjustments.push("Kurs IDR dinormalkan ke 1");
      rate = 1;
      if (amount <= 0 && baseIdr > 0) {
        amount = round2(baseIdr);
        adjustments.push("Nominal diisi dari Base IDR");
      }
      baseIdr = round2(amount);
    } else {
      if (amount > 0 && baseIdr > 0) {
        const impliedRate = round4(baseIdr / amount);
        if (!rate || Math.abs(amount * rate - baseIdr) > 1) {
          rate = impliedRate;
          adjustments.push(`Kurs aktual disesuaikan otomatis ke Rp ${rate.toLocaleString("id-ID")} agar cocok dengan Base IDR`);
        }
      } else if (amount > 0 && rate > 0) {
        baseIdr = round2(amount * rate);
        adjustments.push(`Base IDR dihitung otomatis (${amount} \xD7 ${rate})`);
      } else if (amount > 0) {
        const expectedBookCur = (pRow.direction === "in" ? targetBooking.clientCurrency || targetBooking.currency : targetBooking.vendorCurrency || targetBooking.currency).toUpperCase();
        rate = expectedBookCur === payCur ? resolveBookingOriginRate(targetBooking, pRow.direction) : getDefaultManualRate(payCur);
        baseIdr = round2(amount * rate);
        adjustments.push(`Kurs default Rp ${rate.toLocaleString("id-ID")} diterapkan otomatis`);
      } else if (baseIdr > 0 && rate > 0) {
        amount = round2(baseIdr / rate);
        adjustments.push("Nominal valas dihitung otomatis dari Base IDR \xF7 Kurs");
      }
    }
    if (amount <= 0 || rate <= 0) {
      const msg = `Payment baris ${pRow.rowNumber} (${targetBooking.reference}): Nominal atau kurs tidak valid.`;
      errors.push(msg);
      paymentActions.push({
        rowNumber: pRow.rowNumber,
        source: pRow.source,
        paymentNumber: pRow.paymentNumber || "\u2014",
        bookingReference: targetBooking.reference,
        direction: pRow.direction,
        transactionDate: pRow.transactionDate,
        currency: payCur,
        originalInputAmount: pRow.amount,
        adjustedAmount: amount,
        actualRate: rate,
        baseAmountIdr: baseIdr,
        originCurrency: payCur,
        originRate: rate,
        originAmount: amount,
        termin: pRow.termin ?? null,
        accountId: fallbackAccountId,
        accountName: fallbackAccountName,
        action: "BLOCKED",
        adjustments,
        reason: msg
      });
      continue;
    }
    const fp = paymentFingerprint(targetBooking.reference, pRow.direction, pRow.transactionDate, amount, baseIdr);
    if (existingFingerprints.has(fp)) {
      paymentActions.push({
        rowNumber: pRow.rowNumber,
        source: pRow.source,
        paymentNumber: pRow.paymentNumber || "DUP-SKIP",
        bookingReference: targetBooking.reference,
        direction: pRow.direction,
        transactionDate: pRow.transactionDate,
        currency: payCur,
        originalInputAmount: pRow.amount,
        adjustedAmount: amount,
        actualRate: rate,
        baseAmountIdr: baseIdr,
        originCurrency: payCur,
        originRate: rate,
        originAmount: amount,
        termin: pRow.termin ?? null,
        accountId: fallbackAccountId,
        accountName: fallbackAccountName,
        action: "SKIP_EXISTING",
        adjustments: [],
        reason: "Transaksi identik sudah ada pada booking \u2014 dilewati agar tidak ganda."
      });
      continue;
    }
    if (!pRow.accountName || !accountByKey.has(pRow.accountName.trim().toLowerCase())) {
      adjustments.push(`Akun kas diarahkan otomatis ke "${fallbackAccountName}"`);
    }
    const expectedOriginCurrency = (pRow.direction === "in" ? targetBooking.clientCurrency || targetBooking.currency : targetBooking.vendorCurrency || targetBooking.currency).toUpperCase();
    const totalBill = Number((pRow.direction === "in" ? targetBooking.sell : targetBooking.hpp) || 0);
    const currentBookingPays = simPayments.filter((p) => p.bookingId === targetBooking.id);
    const sideProgress = computeBookingSideProgress(targetBooking, currentBookingPays, pRow.direction);
    const remaining = round2(Math.max(0, totalBill - sideProgress.paidOriginal));
    if (remaining <= 9e-3) {
      const msg = `Payment baris ${pRow.rowNumber} (${targetBooking.reference} ${pRow.direction.toUpperCase()}): Tagihan sudah lunas 100%, transaksi dilewati agar tidak overpay.`;
      warnings.push(msg);
      paymentActions.push({
        rowNumber: pRow.rowNumber,
        source: pRow.source,
        paymentNumber: pRow.paymentNumber || "\u2014",
        bookingReference: targetBooking.reference,
        direction: pRow.direction,
        transactionDate: pRow.transactionDate,
        currency: payCur,
        originalInputAmount: pRow.amount,
        adjustedAmount: amount,
        actualRate: rate,
        baseAmountIdr: baseIdr,
        originCurrency: expectedOriginCurrency,
        originRate: rate,
        originAmount: amount,
        termin: pRow.termin ?? null,
        accountId: fallbackAccountId,
        accountName: fallbackAccountName,
        action: "BLOCKED",
        adjustments,
        reason: msg
      });
      continue;
    }
    const fallbackOrigRate = resolveBookingOriginRate(targetBooking, pRow.direction);
    const effectiveOrigRate = expectedOriginCurrency === "IDR" ? 1 : payCur === expectedOriginCurrency ? rate : pRow.originRate && pRow.originRate > 0 ? pRow.originRate : fallbackOrigRate;
    let conversion = convertPaymentToOriginCurrency(
      {
        direction: pRow.direction,
        currency: payCur,
        amount,
        actualRate: rate,
        baseAmount: baseIdr,
        originCurrency: expectedOriginCurrency,
        originRate: effectiveOrigRate,
        originAmount: pRow.originAmount
      },
      expectedOriginCurrency,
      effectiveOrigRate,
      totalBill
    );
    let originAmount = conversion.convertedAmount;
    if (originAmount > remaining) {
      const excess = round2(originAmount - remaining);
      if (options.autoReconcileRounding && excess <= 1 || options.capToRemaining) {
        if (payCur === expectedOriginCurrency) {
          amount = remaining;
          baseIdr = round2(amount * rate);
          originAmount = remaining;
        } else {
          originAmount = remaining;
          if (excess <= 1 && payCur !== "IDR") {
            baseIdr = round2(remaining * effectiveOrigRate);
            rate = amount > 0 ? round4(baseIdr / amount) : rate;
          }
        }
        adjustments.push(
          `Nominal disesuaikan otomatis ke sisa tagihan (${expectedOriginCurrency} ${remaining.toLocaleString("en-US")}) agar saldo akhir 0 selisih`
        );
      } else {
        const msg = `Payment baris ${pRow.rowNumber} (${targetBooking.reference}): Melebihi sisa tagihan ${expectedOriginCurrency} ${remaining.toLocaleString("en-US")}.`;
        errors.push(msg);
        paymentActions.push({
          rowNumber: pRow.rowNumber,
          source: pRow.source,
          paymentNumber: pRow.paymentNumber || "\u2014",
          bookingReference: targetBooking.reference,
          direction: pRow.direction,
          transactionDate: pRow.transactionDate,
          currency: payCur,
          originalInputAmount: pRow.amount,
          adjustedAmount: amount,
          actualRate: rate,
          baseAmountIdr: baseIdr,
          originCurrency: expectedOriginCurrency,
          originRate: effectiveOrigRate,
          originAmount,
          termin: pRow.termin ?? null,
          accountId: fallbackAccountId,
          accountName: fallbackAccountName,
          action: "BLOCKED",
          adjustments,
          reason: msg
        });
        continue;
      }
    } else if (options.autoReconcileRounding && remaining - originAmount > 0 && remaining - originAmount <= 0.05) {
      originAmount = remaining;
      if (payCur === expectedOriginCurrency) {
        amount = remaining;
        baseIdr = round2(amount * rate);
      }
      adjustments.push("Pembulatan pelunasan presisi diterapkan (sisa tagihan menjadi 0,00)");
    }
    if (pRow.direction === "out") {
      const guard = evaluateVendorPayoutGuard({
        bookingPayments: currentBookingPays,
        sellCurrency: targetBooking.clientCurrency || targetBooking.currency,
        costCurrency: targetBooking.vendorCurrency || targetBooking.currency,
        payoutAmount: amount,
        payoutRate: rate,
        payoutCurrency: payCur
      });
      if (!guard.allowed && guard.reason) {
        const msg = `Pay Out baris ${pRow.rowNumber} (${targetBooking.reference}): ${guard.reason}`;
        errors.push(msg);
        paymentActions.push({
          rowNumber: pRow.rowNumber,
          source: pRow.source,
          paymentNumber: pRow.paymentNumber || "\u2014",
          bookingReference: targetBooking.reference,
          direction: pRow.direction,
          transactionDate: pRow.transactionDate,
          currency: payCur,
          originalInputAmount: pRow.amount,
          adjustedAmount: amount,
          actualRate: rate,
          baseAmountIdr: baseIdr,
          originCurrency: expectedOriginCurrency,
          originRate: effectiveOrigRate,
          originAmount,
          termin: pRow.termin ?? null,
          accountId: fallbackAccountId,
          accountName: fallbackAccountName,
          action: "BLOCKED",
          adjustments,
          reason: msg
        });
        continue;
      }
    }
    const activeSidePays = currentBookingPays.filter(
      (p) => p.direction === pRow.direction && !isPaymentVoidedOrReversal(p)
    );
    const usedTermins = new Set(activeSidePays.map((p) => p.termin).filter((t) => t != null));
    const maxTermin = activeSidePays.reduce((m, p) => Math.max(m, p.termin || 0), 0);
    let assignedTermin = pRow.termin && pRow.termin > 0 ? pRow.termin : maxTermin + 1;
    if (usedTermins.has(assignedTermin)) {
      assignedTermin = maxTermin + 1;
      adjustments.push(`Termin dialihkan otomatis ke Termin ${assignedTermin}`);
    }
    const prefix = pRow.direction === "in" ? "PIN" : "POUT";
    let generatedNum = pRow.paymentNumber.trim();
    if (!generatedNum) {
      const yr = (/* @__PURE__ */ new Date()).getFullYear().toString().slice(2);
      do {
        generatedNum = `${prefix}-${yr}-IMP${String(autoPayNumSeq++).padStart(4, "0")}`;
      } while (existingPayNumbers.has(generatedNum.toUpperCase()));
    }
    const targetPartyId = pRow.direction === "in" ? targetBooking.clientId : targetBooking.vendorId;
    const targetBookingPlan = bookingActions.find(
      (ba) => ba.action === "CREATE_NEW" && ba.reference.toUpperCase() === targetBooking.reference.toUpperCase()
    );
    const partyTempKey = targetPartyId == null && targetBookingPlan?.payload ? pRow.direction === "in" ? targetBookingPlan.payload.clientTempKey : targetBookingPlan.payload.vendorTempKey : void 0;
    if (adjustments.length > 0) totalAdjustments += adjustments.length;
    const autoNoteTag = adjustments.length > 0 ? `[MASTER_IMPORT_AUTO_ADJUSTED] ${adjustments.join(" | ")}` : "[MASTER_IMPORT]";
    const fullNotes = [pRow.notes || "", autoNoteTag].filter(Boolean).join("\n").slice(0, 4e3);
    const newSimPay = {
      id: -1e5 - paymentActions.length,
      number: generatedNum,
      direction: pRow.direction,
      transactionDate: pRow.transactionDate,
      partyId: targetPartyId ?? 0,
      bookingId: targetBooking.id,
      description: pRow.description || `${pRow.direction === "in" ? "Pay In" : "Pay Out"} ${targetBooking.reference}`,
      currency: payCur,
      amount: amount.toFixed(2),
      actualRate: rate.toFixed(4),
      baseAmount: baseIdr.toFixed(2),
      originCurrency: expectedOriginCurrency,
      originRate: effectiveOrigRate.toFixed(4),
      originAmount: originAmount.toFixed(2),
      method: pRow.method || "Bank Transfer",
      accountId: fallbackAccountId,
      termin: assignedTermin,
      approvalStatus: pRow.approvalStatus || "APPROVED",
      notes: fullNotes
    };
    simPayments.push(newSimPay);
    existingPayNumbers.add(generatedNum.toUpperCase());
    existingFingerprints.add(fp);
    paymentActions.push({
      rowNumber: pRow.rowNumber,
      source: pRow.source,
      paymentNumber: generatedNum,
      bookingReference: targetBooking.reference,
      direction: pRow.direction,
      transactionDate: pRow.transactionDate,
      currency: payCur,
      originalInputAmount: pRow.amount,
      adjustedAmount: amount,
      actualRate: rate,
      baseAmountIdr: baseIdr,
      originCurrency: expectedOriginCurrency,
      originRate: effectiveOrigRate,
      originAmount,
      termin: assignedTermin,
      accountId: fallbackAccountId,
      accountName: fallbackAccountName,
      action: "INSERT_NEW",
      adjustments,
      payload: {
        number: generatedNum,
        direction: pRow.direction,
        transactionDate: pRow.transactionDate,
        partyId: targetPartyId,
        partyTempKey,
        bookingId: targetBooking.id > 0 ? targetBooking.id : null,
        bookingReference: targetBooking.reference,
        description: newSimPay.description,
        currency: payCur,
        amount: amount.toFixed(2),
        actualRate: rate.toFixed(4),
        baseAmount: baseIdr.toFixed(2),
        originCurrency: expectedOriginCurrency,
        originRate: effectiveOrigRate.toFixed(4),
        originAmount: originAmount.toFixed(2),
        method: newSimPay.method,
        accountId: fallbackAccountId,
        termin: assignedTermin,
        approvalStatus: pRow.approvalStatus === "PENDING_APPROVAL" ? "PENDING_APPROVAL" : "APPROVED",
        notes: fullNotes
      }
    });
  }
  const afterMetrics = computeSnapshotMetrics(simBookings, simPayments, existingAccounts);
  const deltaPayInIdr = round2(afterMetrics.totalPayInIdr - beforeMetrics.totalPayInIdr);
  const deltaPayOutIdr = round2(afterMetrics.totalPayOutIdr - beforeMetrics.totalPayOutIdr);
  const cashDeltaIdr = round2(afterMetrics.totalCashAssetsIdr - beforeMetrics.totalCashAssetsIdr);
  const cashEquationDiscrepancyIdr = round2(cashDeltaIdr - (deltaPayInIdr - deltaPayOutIdr));
  return {
    sourceFormat: parsed.sourceFormat,
    newParties,
    bookingActions,
    paymentActions,
    summary: {
      newBookingsCount: bookingActions.filter((b) => b.action === "CREATE_NEW").length,
      skippedExistingBookingsCount: bookingActions.filter((b) => b.action === "SKIP_EXISTING").length,
      errorBookingsCount: bookingActions.filter((b) => b.action === "ERROR").length,
      newPaymentsCount: paymentActions.filter((p) => p.action === "INSERT_NEW").length,
      skippedExistingPaymentsCount: paymentActions.filter((p) => p.action === "SKIP_EXISTING").length,
      blockedPaymentsCount: paymentActions.filter((p) => p.action === "BLOCKED").length,
      newPartiesCount: newParties.length,
      adjustmentsCount: totalAdjustments
    },
    reportReconciliation: {
      before: beforeMetrics,
      delta: {
        newBookings: afterMetrics.bookingsCount - beforeMetrics.bookingsCount,
        newPayments: afterMetrics.paymentsCount - beforeMetrics.paymentsCount,
        payInIdr: deltaPayInIdr,
        payOutIdr: deltaPayOutIdr,
        netProfitIdr: round2(afterMetrics.netCashflowProfitIdr - beforeMetrics.netCashflowProfitIdr),
        cashAssetsDeltaIdr: cashDeltaIdr,
        receivableDeltaIdr: round2(afterMetrics.totalClientReceivableIdr - beforeMetrics.totalClientReceivableIdr),
        payableDeltaIdr: round2(afterMetrics.totalVendorPayableIdr - beforeMetrics.totalVendorPayableIdr)
      },
      after: afterMetrics,
      cashEquationDiscrepancyIdr,
      isBalanced: Math.abs(cashEquationDiscrepancyIdr) < 0.01
    },
    warnings,
    errors
  };
}
async function buildMasterBookingExportFile(params) {
  const { format, mode, bookings: bookings2, payments: payments2, parties: parties2, accounts: accounts2 } = params;
  const partyById = new Map(parties2.map((p) => [p.id, p.name]));
  const accountById = new Map(accounts2.map((a) => [a.id, a.name]));
  const bookingById = new Map(bookings2.map((b) => [b.id, b.reference]));
  const todayStr = (/* @__PURE__ */ new Date()).toISOString().slice(0, 10);
  const sampleClient = parties2.find((p) => p.kind === "client")?.name || "Contoh Agen Travel";
  const sampleVendor = parties2.find((p) => p.kind === "vendor")?.name || "Contoh Vendor Saudi";
  const sampleAccount = accounts2.find((a) => a.type === "ASSET")?.name || "Bank Syariah Indonesia";
  const bookingHeaders = [
    "Reference",
    "Service",
    "Description",
    "Client_Name",
    "Vendor_Name",
    "Invoice_Date",
    "Start_Date",
    "End_Date",
    "Start_ETA",
    "End_ETD",
    "Client_Currency",
    "Sell_Amount",
    "Vendor_Currency",
    "HPP_Amount",
    "Manual_Rate",
    "Status",
    "Hotel_City",
    "Hotel_Name",
    "Airline_Route",
    "Notes",
    "Terbayar_Agent_Eksisting",
    "Terbayar_Vendor_Eksisting",
    "Auto_Paid_In_Amount",
    "Auto_Paid_In_Cur",
    "Auto_Paid_In_Rate",
    "Auto_Paid_In_Date",
    "Auto_Paid_In_Account",
    "Auto_Paid_Out_Amount",
    "Auto_Paid_Out_Cur",
    "Auto_Paid_Out_Rate",
    "Auto_Paid_Out_Date",
    "Auto_Paid_Out_Account"
  ];
  const bookingRows = mode === "template" ? [
    [
      "BK-NEW-001",
      "Hotel",
      "Pullman Zamzam Makkah 10 Kamar 4 Malam",
      sampleClient,
      sampleVendor,
      todayStr,
      todayStr,
      todayStr,
      "Check-in 14:00",
      "Check-out 12:00",
      "SAR",
      24e3,
      "SAR",
      2e4,
      4500,
      "Confirmed",
      "Makkah",
      "Pullman Zamzam Makkah",
      "",
      "Contoh baris booking baru \u2014 bisa diisi pembayaran otomatis di kolom kanan atau di sheet Payment_History",
      0,
      0,
      12e3,
      "SAR",
      4500,
      todayStr,
      sampleAccount,
      8e3,
      "SAR",
      4500,
      todayStr,
      sampleAccount
    ]
  ] : bookings2.map((b) => {
    let details = {};
    if (b.serviceDetails) {
      try {
        details = JSON.parse(b.serviceDetails);
      } catch {
        details = {};
      }
    }
    const inProg = computeBookingSideProgress(b, payments2, "in");
    const outProg = computeBookingSideProgress(b, payments2, "out");
    return [
      safeSpreadsheetString(b.reference),
      safeSpreadsheetString(b.service),
      safeSpreadsheetString(b.description),
      safeSpreadsheetString(b.clientId ? partyById.get(b.clientId) || "" : ""),
      safeSpreadsheetString(b.vendorId ? partyById.get(b.vendorId) || "" : ""),
      b.invoiceDate,
      details.startDate || "",
      details.endDate || "",
      safeSpreadsheetString(details.startEta || ""),
      safeSpreadsheetString(details.endEtd || ""),
      (b.clientCurrency || b.currency || "SAR").toUpperCase(),
      Number(b.sell || 0),
      (b.vendorCurrency || b.currency || "SAR").toUpperCase(),
      Number(b.hpp || 0),
      resolveBookingOriginRate(b, "in"),
      safeSpreadsheetString(b.status),
      safeSpreadsheetString(details.hotelCity || ""),
      safeSpreadsheetString(details.hotelName || ""),
      safeSpreadsheetString(details.route || details.armadaRoute || ""),
      safeSpreadsheetString(details.notes || ""),
      inProg.paidOriginal,
      outProg.paidOriginal,
      "",
      "",
      "",
      "",
      "",
      "",
      "",
      "",
      "",
      ""
    ];
  });
  if (format === "csv") {
    const csvEscape = (v) => {
      const s = safeSpreadsheetString(v);
      if (/[",\r\n;]/.test(s)) return `"${s.replace(/"/g, '""')}"`;
      return s;
    };
    const lines = [
      bookingHeaders.map(csvEscape).join(","),
      ...bookingRows.map((row) => row.map(csvEscape).join(","))
    ];
    return {
      buffer: Buffer.from("\uFEFF" + lines.join("\r\n"), "utf8"),
      mimeType: "text/csv; charset=utf-8",
      filename: `TAMIMA-Master-Booking-${mode}-${todayStr}.csv`
    };
  }
  const ExcelJS2 = (await import("exceljs")).default;
  const wb = new ExcelJS2.Workbook();
  wb.creator = "TAMIMA Business Operations";
  wb.created = /* @__PURE__ */ new Date();
  const styleHeader = (row) => {
    row.font = { bold: true, color: { argb: "FFFFFFFF" }, size: 10 };
    row.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FF0B1F3A" } };
    row.alignment = { vertical: "middle", horizontal: "left" };
    row.height = 24;
  };
  const wsBookings = wb.addWorksheet("Master_Bookings", {
    views: [{ state: "frozen", ySplit: 1 }]
  });
  const bhRow = wsBookings.addRow(bookingHeaders);
  styleHeader(bhRow);
  for (const r of bookingRows) wsBookings.addRow(r);
  wsBookings.columns.forEach((col, i) => {
    col.width = i === 2 ? 32 : i >= 22 ? 20 : 18;
  });
  const paymentHeaders = [
    "Payment_Number",
    "Booking_Reference",
    "Direction",
    "Transaction_Date",
    "Party_Name",
    "Currency",
    "Amount",
    "Actual_Rate",
    "Base_Amount_IDR",
    "Origin_Currency",
    "Origin_Rate",
    "Origin_Amount",
    "Account_Name",
    "Method",
    "Termin",
    "Approval_Status",
    "Description",
    "Notes"
  ];
  const wsPayments = wb.addWorksheet("Payment_History", {
    views: [{ state: "frozen", ySplit: 1 }]
  });
  const phRow = wsPayments.addRow(paymentHeaders);
  styleHeader(phRow);
  if (mode === "template") {
    wsPayments.addRow([
      "",
      "BK-NEW-001",
      "in",
      todayStr,
      sampleClient,
      "IDR",
      54e6,
      1,
      54e6,
      "SAR",
      4500,
      12e3,
      sampleAccount,
      "Bank Transfer",
      2,
      "APPROVED",
      "Pelunasan Termin 2 (IDR ke SAR)",
      "Contoh history pembayaran baru lintas mata uang"
    ]);
  } else {
    for (const p of payments2) {
      wsPayments.addRow([
        safeSpreadsheetString(p.number),
        safeSpreadsheetString(p.bookingId ? bookingById.get(p.bookingId) || "" : ""),
        p.direction,
        p.transactionDate,
        safeSpreadsheetString(partyById.get(p.partyId) || ""),
        p.currency,
        Number(p.amount || 0),
        Number(p.actualRate || 1),
        Number(p.baseAmount || 0),
        p.originCurrency || p.currency,
        Number(p.originRate || p.actualRate || 1),
        Number(p.originAmount || p.amount || 0),
        safeSpreadsheetString(accountById.get(p.accountId) || ""),
        safeSpreadsheetString(p.method),
        p.termin ?? "",
        p.approvalStatus,
        safeSpreadsheetString(p.description),
        safeSpreadsheetString(p.notes || "")
      ]);
    }
  }
  wsPayments.columns.forEach((col, idx) => {
    col.width = idx === 16 || idx === 17 ? 32 : 18;
  });
  const wsRef = wb.addWorksheet("Referensi_Sistem");
  const refHeader = wsRef.addRow(["Kategori", "Kode", "Nama_Lengkap", "Mata_Uang / Info"]);
  styleHeader(refHeader);
  wsRef.addRow(["ATURAN IMPORT", "APPEND-ONLY", "Data booking & payment eksisting TIDAK diubah", "Hanya baris booking baru & payment baru yang dimasukkan"]);
  wsRef.addRow(["ATURAN REPORT", "AUTO-REKONSILIASI", "Kurs aktual, base IDR, termin, dan pembulatan disesuaikan otomatis", "Dijamin 0 selisih kas & report akhir cocok"]);
  for (const p of parties2) {
    wsRef.addRow([
      p.kind === "client" ? "CLIENT / AGEN" : "VENDOR",
      safeSpreadsheetString(p.code),
      safeSpreadsheetString(p.name),
      p.preferredCurrency || "SAR"
    ]);
  }
  for (const a of accounts2.filter((x) => x.type === "ASSET")) {
    wsRef.addRow(["AKUN KAS/BANK", safeSpreadsheetString(a.code), safeSpreadsheetString(a.name), a.currency]);
  }
  for (const svc of SERVICE_KEYS) {
    wsRef.addRow(["LAYANAN VALID", svc, svc, "SAR / USD / IDR"]);
  }
  wsRef.columns.forEach((col) => {
    col.width = 28;
  });
  const outBuf = Buffer.from(await wb.xlsx.writeBuffer());
  return {
    buffer: outBuf,
    mimeType: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
    filename: `TAMIMA-Master-Booking-${mode}-${todayStr}.xlsx`
  };
}

// src/lib/hhr-reconcile.ts
import { and as and3, asc as asc6, eq as eq6, inArray as inArray3, sql as sql6 } from "drizzle-orm";

// src/lib/hhr-reconcile-core.ts
var alnum = (value) => String(value ?? "").toUpperCase().replace(/[^A-Z0-9]/g, "");
var spaceNorm = (value) => String(value ?? "").toUpperCase().replace(/[^A-Z0-9]+/g, " ").trim();
function canonicalBookingCode(raw) {
  const code = String(raw ?? "").trim().toUpperCase().replace(/[^A-Z0-9]+/g, "-").replace(/-+/g, "-").replace(/^-|-$/g, "").slice(0, 60);
  return code || null;
}
function stationKey(raw) {
  return (canonicalStation(raw) ?? raw).toUpperCase().replace(/[^A-Z0-9]/g, "");
}
var routeKey = (origin, destination) => `${stationKey(origin)}>${stationKey(destination)}`;
function routeKeyFromText(text2) {
  if (!text2) return null;
  const parts = text2.split(/\s*(?:→|->|>)\s*|\s+[-–—]\s+|\s+to\s+/i).map((p) => p.trim()).filter(Boolean);
  return parts.length === 2 ? routeKey(parts[0], parts[1]) : null;
}
function payloadMatch(payload, value, minLength = 6) {
  const needle = alnum(value);
  if (needle.length < minLength) return null;
  const tokens = payload.toUpperCase().split(/[^A-Z0-9]+/).filter(Boolean);
  if (tokens.includes(needle)) return "TOKEN";
  return alnum(payload).includes(needle) ? "EMBEDDED" : null;
}
function statusOf2(issues) {
  return issues.some((i) => i.severity === "CONFLICT" || i.severity === "UNCONFIRMED") ? "REVIEW_REQUIRED" : "VERIFIED";
}
function issuesHash(issues) {
  const text2 = issues.map((i) => `${i.severity}:${i.code}:${i.field ?? ""}`).sort().join("|");
  let hash = 5381;
  for (let i = 0; i < text2.length; i += 1) hash = (hash << 5) + hash + text2.charCodeAt(i) >>> 0;
  return `${text2.length}-${hash.toString(16)}`;
}
var FIELD_LABEL = {
  bookingCode: "Booking Code",
  ticketNumber: "Ticket Number",
  passengerName: "Passenger",
  passport: "Passport",
  train: "Train",
  coach: "Coach",
  seat: "Seat",
  travelDate: "Date",
  route: "Route"
};
var MISMATCH_CODE = {
  passengerName: "PASSENGER_NAME_MISMATCH",
  passport: "PASSPORT_MISMATCH",
  train: "TRAIN_MISMATCH",
  coach: "COACH_MISMATCH",
  seat: "SEAT_MISMATCH",
  travelDate: "TRAVEL_DATE_MISMATCH",
  route: "ROUTE_MISMATCH"
};
var mk = (code, severity, message, field, detail) => ({ code, severity, message, ...field ? { field } : {}, ...detail ? { detail } : {} });
function evaluateCandidate(input) {
  const { fields, ocrWarnings, qr, existing: ex } = input;
  const val = (key) => fields[key] ? String(fields[key].value) : null;
  const bookingCode = canonicalBookingCode(val("bookingCode"));
  const ticketRaw = val("ticketNumber");
  const ticketNumber = ticketRaw ? ticketRaw.trim().toUpperCase() : null;
  const tk = ex.ticket;
  const issues = [];
  const checks = [];
  const qrLinks = qr.assets.map((asset) => {
    const t = ticketNumber ? payloadMatch(asset.payload, ticketNumber) : null;
    const b = bookingCode ? payloadMatch(asset.payload, bookingCode) : null;
    return { assetId: asset.id, match: t && b ? "BOTH" : t ? "TICKET_NUMBER" : b ? "BOOKING_CODE" : "PAGE", ticketNumber: t, bookingCode: b };
  });
  const qrHasTicket = qrLinks.some((l) => l.ticketNumber !== null);
  const qrHasCode = qrLinks.some((l) => l.bookingCode !== null);
  const qrContains = (value, min) => !!value && qr.assets.some((a) => payloadMatch(a.payload, value, min) !== null);
  const qrFlag = (hit2) => qr.assets.length ? hit2 ? "CONTAINS" : "ABSENT" : "N/A";
  const codeMismatch = !!(bookingCode && tk && canonicalBookingCode(tk.bookingCode) !== bookingCode);
  const codeCorroborated = !!bookingCode && !codeMismatch && (qrHasCode || !!ex.booking?.independent || tk?.origin === "INDEPENDENT");
  const codeResult = !bookingCode ? "MISSING" : codeMismatch ? "MISMATCH" : codeCorroborated ? "MATCH" : "UNCONFIRMED";
  checks.push({
    field: "bookingCode",
    tier: "PRIMARY",
    ocr: bookingCode,
    qr: qrFlag(qrHasCode),
    existing: tk ? { value: tk.bookingCode, source: "TICKET", origin: tk.origin } : ex.booking ? { value: ex.booking.code, source: "BOOKING", origin: ex.booking.independent ? "INDEPENDENT" : "OTHER_RECON" } : null,
    result: codeResult
  });
  const ticketCorroborated = !!ticketNumber && (qrHasTicket || tk?.origin === "INDEPENDENT");
  const ticketResult = !ticketNumber ? "MISSING" : ticketCorroborated ? "MATCH" : "UNCONFIRMED";
  checks.push({
    field: "ticketNumber",
    tier: "PRIMARY",
    ocr: ticketNumber,
    qr: qrFlag(qrHasTicket),
    existing: tk ? { value: ticketNumber ?? "", source: "TICKET", origin: tk.origin } : null,
    result: ticketResult
  });
  const qrWhy = qr.state === "NOT_EXTRACTED" ? "QR belum diekstrak" : qr.state === "NOT_FOUND" ? "tidak ada QR pada halaman ini" : "QR tidak memuat nilai ini (payload berbeda atau tidak terbaca sebagai teks)";
  if (codeResult === "MISSING") issues.push(mk("BOOKING_CODE_MISSING", "UNCONFIRMED", "Booking Code tidak terbaca \u2014 tiket tidak dapat dikelompokkan.", "bookingCode"));
  if (codeResult === "UNCONFIRMED") issues.push(mk("BOOKING_CODE_UNCONFIRMED", "UNCONFIRMED", `Booking Code hanya dibaca oleh OCR: ${qrWhy}, dan belum ada booking terdaftar yang independen.`, "bookingCode", { qr: qr.state, qrAssets: qr.assets.length }));
  if (codeMismatch && tk) issues.push(mk("TICKET_NUMBER_BELONGS_TO_OTHER_BOOKING", "CONFLICT", `Nomor tiket sudah tercatat pada booking ${tk.bookingCode}, bukan ${bookingCode}.`, "bookingCode", { ocr: bookingCode, existing: tk.bookingCode }));
  if (ticketResult === "MISSING") issues.push(mk("TICKET_NUMBER_MISSING", "UNCONFIRMED", "Nomor tiket tidak terbaca \u2014 rekaman tiket tidak dibuat.", "ticketNumber"));
  if (ticketResult === "UNCONFIRMED") issues.push(mk("TICKET_NUMBER_UNCONFIRMED", "UNCONFIRMED", `Nomor tiket hanya dibaca oleh OCR: ${qrWhy}, dan belum ada rekaman tiket independen.`, "ticketNumber", { qr: qr.state, qrAssets: qr.assets.length }));
  const ocrRoute = val("origin") && val("destination") ? `${val("origin")} - ${val("destination")}` : null;
  const secondary = [
    { field: "passengerName", ocr: val("passengerName"), norm: spaceNorm, qrMin: 8 },
    { field: "passport", ocr: val("passport"), norm: alnum, qrMin: 6 },
    { field: "train", ocr: val("train"), norm: alnum },
    { field: "coach", ocr: val("coach"), norm: alnum },
    { field: "seat", ocr: val("seat"), norm: alnum },
    { field: "travelDate", ocr: val("travelDate"), norm: (v) => v.trim() },
    { field: "route", ocr: ocrRoute, norm: (v) => routeKeyFromText(v) ?? v.toLowerCase().replace(/\s+/g, "") }
  ];
  const tkValues = tk ? { passengerName: tk.passengerName, passport: tk.passportNumber, train: tk.trainNumber, coach: tk.coach, seat: tk.seat, travelDate: tk.travelDate, route: tk.route } : {};
  const bookingValues = ex.booking?.independent ? { travelDate: ex.booking.departureDate, route: ex.booking.route } : {};
  for (const def of secondary) {
    const refs = [];
    if (tk && tkValues[def.field]) refs.push({ value: String(tkValues[def.field]), source: "TICKET", origin: tk.origin });
    if (bookingValues[def.field]) refs.push({ value: String(bookingValues[def.field]), source: "BOOKING", origin: "INDEPENDENT" });
    const usable = def.field === "route" ? refs.filter((r) => routeKeyFromText(r.value) !== null) : refs;
    const testable = def.qrMin !== void 0;
    const qrHit = testable && qrContains(def.ocr, def.qrMin);
    let result;
    let shown = null;
    if (!def.ocr) {
      result = "MISSING";
      shown = usable[0] ?? null;
    } else if (usable.length) {
      const bad = usable.filter((r) => def.norm(def.ocr) !== def.norm(r.value));
      result = bad.length ? "MISMATCH" : "MATCH";
      shown = bad[0] ?? usable.find((r) => r.origin === "INDEPENDENT") ?? usable[0];
      for (const r of bad) {
        issues.push(mk(
          MISMATCH_CODE[def.field] ?? "FIELD_MISMATCH",
          "CONFLICT",
          `${FIELD_LABEL[def.field]} hasil baca (${def.ocr}) berbeda dengan data yang sudah ada (${r.value}, ${r.source === "TICKET" ? "rekaman tiket" : "data booking"}).`,
          def.field,
          { ocr: def.ocr, existing: r.value, source: r.source, origin: r.origin }
        ));
      }
    } else {
      result = qrHit ? "MATCH" : "NO_REFERENCE";
    }
    checks.push({ field: def.field, tier: "SECONDARY", ocr: def.ocr, qr: testable ? qrFlag(qrHit) : "N/A", existing: shown, result });
    if (result === "MISSING") issues.push(mk(`${def.field.replace(/[A-Z]/g, (c) => `_${c}`).toUpperCase()}_MISSING`, "INFO", `${FIELD_LABEL[def.field]} tidak terbaca pada tiket.`, def.field));
  }
  const own = ex.selfTicket;
  if (own) {
    const ownValues = { passengerName: own.passengerName, passport: own.passportNumber, train: own.trainNumber, coach: own.coach, seat: own.seat, travelDate: own.travelDate, route: own.route };
    for (const def of secondary) {
      const recorded = ownValues[def.field];
      if (!def.ocr || !recorded) continue;
      if (def.field === "route" && routeKeyFromText(recorded) === null) continue;
      if (def.norm(def.ocr) !== def.norm(recorded)) {
        issues.push(mk("RECORD_DIFFERS_FROM_SOURCE", "CONFLICT", `${FIELD_LABEL[def.field]} pada rekaman tiket (${recorded}) berbeda dari hasil baca saat ini (${def.ocr}) \u2014 rekaman tidak ditimpa.`, def.field, { ocr: def.ocr, record: recorded }));
      }
    }
    if (bookingCode && canonicalBookingCode(own.bookingCode) !== bookingCode) {
      issues.push(mk("RECORD_DIFFERS_FROM_SOURCE", "CONFLICT", `Booking Code pada rekaman tiket (${own.bookingCode}) berbeda dari hasil baca saat ini (${bookingCode}) \u2014 rekaman tidak dipindahkan.`, "bookingCode", { ocr: bookingCode, record: own.bookingCode }));
    }
  }
  const dateCheck = checks.find((c) => c.field === "travelDate");
  if (ocrWarnings.includes("DATE_AMBIGUOUS_DDMM") && !(dateCheck?.existing && dateCheck.existing.origin === "INDEPENDENT" && dateCheck.result === "MATCH")) {
    issues.push(mk("TRAVEL_DATE_AMBIGUOUS", "UNCONFIRMED", "Format tanggal hari/bulan ambigu (DD/MM vs MM/DD) dan belum ada data lain yang menguatkan.", "travelDate"));
  }
  if (ocrWarnings.includes("AMOUNT_MISMATCH")) issues.push(mk("AMOUNT_MISMATCH", "CONFLICT", "Harga + VAT tidak sama dengan Total pada tiket."));
  if (ocrWarnings.includes("MULTIPLE_TICKET_NUMBERS")) issues.push(mk("MULTIPLE_TICKETS_ON_PAGE", "UNCONFIRMED", "Halaman memuat lebih dari satu nomor tiket; hanya yang pertama diproses."));
  for (const warning of ocrWarnings) {
    if (warning.startsWith("LOW_CONFIDENCE:")) issues.push(mk("LOW_CONFIDENCE", "WARNING", `Keyakinan OCR rendah untuk ${warning.slice(15)}.`, warning.slice(15)));
  }
  if (ex.filedUnder && !ex.filedUnder.autoGenerated && bookingCode && canonicalBookingCode(ex.filedUnder.code) !== bookingCode) {
    issues.push(mk("FILED_UNDER_DIFFERENT_BOOKING", "CONFLICT", `File diunggah ke booking ${ex.filedUnder.code}, tetapi tiket menyatakan Booking Code ${bookingCode}.`, "bookingCode", { filedUnder: ex.filedUnder.code, ocr: bookingCode }));
  }
  if (qr.state === "NOT_EXTRACTED") issues.push(mk("QR_NOT_EXTRACTED", "INFO", "QR belum diekstrak untuk halaman ini."));
  if (qr.state === "NOT_FOUND") issues.push(mk("QR_NOT_FOUND", "INFO", "Tidak ada QR pada halaman ini."));
  if (qr.state === "FOUND" && !qrHasTicket && !qrHasCode) issues.push(mk("QR_DOES_NOT_CONFIRM_IDENTITY", "WARNING", "QR terbaca tetapi payload-nya tidak memuat Booking Code maupun nomor tiket hasil OCR."));
  if (qr.assets.length > 1) issues.push(mk("MULTIPLE_QR_ON_PAGE", "WARNING", `${qr.assets.length} QR pada halaman ini; kaitan ke tiket ditentukan dari isi payload.`));
  const all = [...issues, ...input.extraIssues ?? []];
  return { status: statusOf2(all), checks, issues: all, qrLinks, identity: { bookingCode, ticketNumber } };
}
var SIG_KEYS = ["bookingCode", "passengerName", "passport", "train", "coach", "seat", "travelDate", "origin", "destination"];
function seatKeyOf(sig) {
  return sig.train && sig.travelDate && sig.coach && sig.seat ? `${sig.train}|${sig.travelDate}|${sig.coach}|${sig.seat}` : null;
}
function paxKeyOf(sig) {
  if (!sig.travelDate || !sig.origin || !sig.destination) return null;
  if (sig.passport) return `P:${sig.passport}|${sig.travelDate}|${sig.origin}|${sig.destination}`;
  return sig.passengerName ? `N:${sig.passengerName}|${sig.travelDate}|${sig.origin}|${sig.destination}` : null;
}
function groupBy(items, key) {
  const map = /* @__PURE__ */ new Map();
  for (const item of items) {
    const k = key(item);
    if (!k) continue;
    const list = map.get(k);
    if (list) list.push(item);
    else map.set(k, [item]);
  }
  return map;
}
function detectDuplicates(records) {
  const sorted = [...records].sort((a, b) => a.id - b.id);
  const out = /* @__PURE__ */ new Map();
  for (const r of sorted) out.set(r.id, { issues: [], isDuplicate: false, duplicateOfId: null });
  const add = (id, issue) => {
    out.get(id).issues.push(issue);
  };
  const distinctTickets = (list) => new Set(list.map((r) => alnum(r.ticketNumber)).filter(Boolean));
  for (const [, list] of groupBy(sorted.filter((r) => r.ticketNumber), (r) => alnum(r.ticketNumber) || null)) {
    if (list.length < 2) continue;
    const primary = list[0];
    const differing = /* @__PURE__ */ new Set();
    for (const other of list.slice(1)) {
      for (const key of SIG_KEYS) if (primary.sig[key] && other.sig[key] && primary.sig[key] !== other.sig[key]) differing.add(key);
    }
    const ids = list.map((r) => r.id);
    if (differing.size) {
      for (const r of list) add(r.id, mk("DUPLICATE_TICKET_CONFLICT", "CONFLICT", `Nomor tiket yang sama muncul ${list.length}\xD7 dengan isi berbeda (${[...differing].join(", ")}).`, "ticketNumber", { ids, fields: [...differing] }));
    } else {
      add(primary.id, mk("HAS_DUPLICATES", "INFO", `Nomor tiket ini muncul lagi pada ${list.length - 1} halaman/file lain dengan isi yang sama.`, "ticketNumber", { ids }));
    }
    for (const other of list.slice(1)) {
      const verdict = out.get(other.id);
      verdict.isDuplicate = true;
      verdict.duplicateOfId = primary.id;
      if (!differing.size) add(other.id, mk("DUPLICATE_TICKET", "WARNING", "Duplikat dari tiket yang sama (isi identik); tidak membuat rekaman baru.", "ticketNumber", { duplicateOfId: primary.id }));
    }
  }
  const docsByChecksum = groupBy(sorted, (r) => r.fileChecksum);
  for (const [, list] of docsByChecksum) {
    const docs = [...new Set(list.map((r) => r.documentId))];
    if (docs.length < 2) continue;
    const firstDoc = docs[0];
    for (const r of list) if (r.documentId !== firstDoc) add(r.id, mk("DUPLICATE_FILE", "WARNING", "File ini identik dengan file yang sudah diunggah sebelumnya.", void 0, { sameAsDocumentId: firstDoc }));
  }
  const byQr = /* @__PURE__ */ new Map();
  for (const r of sorted) for (const checksum of new Set(r.qrChecksums)) {
    const l = byQr.get(checksum);
    if (l) l.push(r);
    else byQr.set(checksum, [r]);
  }
  for (const [, list] of byQr) {
    if (distinctTickets(list).size < 2) continue;
    for (const r of list) add(r.id, mk("QR_PAYLOAD_SHARED", "CONFLICT", "QR dengan payload yang sama dipakai oleh nomor tiket yang berbeda.", void 0, { ids: list.map((x) => x.id) }));
  }
  for (const [, list] of groupBy(sorted.filter((r) => r.ticketNumber), (r) => r.seatKey)) {
    if (distinctTickets(list).size < 2) continue;
    for (const r of list) add(r.id, mk("SEAT_DOUBLE_ALLOCATED", "CONFLICT", "Kursi yang sama (kereta, tanggal, gerbong, nomor kursi) dipakai oleh lebih dari satu nomor tiket.", "seat", { ids: list.map((x) => x.id), seatKey: r.seatKey }));
  }
  for (const [key, list] of groupBy(sorted.filter((r) => r.ticketNumber), (r) => r.paxKey)) {
    if (distinctTickets(list).size < 2) continue;
    const byPassport = key.startsWith("P:");
    for (const r of list) add(r.id, mk(
      byPassport ? "PASSENGER_DUPLICATE_TRAVEL" : "PASSENGER_NAME_DUPLICATE_TRAVEL",
      byPassport ? "CONFLICT" : "WARNING",
      byPassport ? "Penumpang (paspor) yang sama memiliki lebih dari satu tiket untuk perjalanan yang sama." : "Nama penumpang yang sama memiliki lebih dari satu tiket untuk perjalanan yang sama (tanpa paspor, mungkin kebetulan).",
      "passengerName",
      { ids: list.map((x) => x.id) }
    ));
  }
  return out;
}

// src/lib/hhr-reconcile.ts
var HhrReconcileInputError = class extends Error {
};
var HhrReconcileNotFoundError = class extends Error {
};
var AUTO_GROUP_RE = /^HHR-IMP-\d{8}-[0-9A-F]{4}$/i;
var CURRENCIES2 = ["IDR", "SAR", "USD"];
var CARRY_CODES = /* @__PURE__ */ new Set(["PASSENGER_MATCHED_BY_NAME_ONLY", "SAME_NAME_DIFFERENT_PASSPORT", "PASSENGER_AMBIGUOUS", "PASSENGER_NAME_DIFFERS"]);
var IDENTITYISH = ["bookingCode", "ticketNumber", "passengerName", "passport"];
function parseJson3(value, fallback) {
  try {
    return value ? JSON.parse(value) : fallback;
  } catch {
    return fallback;
  }
}
var sv = (fields, key, max) => {
  const f = fields[key];
  if (!f) return null;
  const text2 = String(f.value).trim();
  return text2 ? max ? text2.slice(0, max) : text2 : null;
};
var sourceText = (fields, key, max = 1024) => {
  const f = fields[key];
  if (!f) return null;
  const raw = String(f.raw ?? f.value);
  return raw ? raw.slice(0, max) : null;
};
var numberOf = (fields, key) => {
  const f = fields[key];
  return f && Number.isFinite(Number(f.value)) ? Number(f.value) : null;
};
var mkIssue = (code, severity, message, field, detail) => ({ code, severity, message, ...field ? { field } : {}, ...detail ? { detail } : {} });
async function bookingIsPreRegistered(reader, bookingId) {
  const [row] = await reader.select({ id: hhrReconciliations.id }).from(hhrReconciliations).where(and3(eq6(hhrReconciliations.hhrBookingId, bookingId), eq6(hhrReconciliations.createdBooking, true))).limit(1);
  return !row;
}
function signatureOf(fields) {
  const sig = {};
  const put = (key, value) => {
    if (value) sig[key] = value;
  };
  put("bookingCode", canonicalBookingCode(sv(fields, "bookingCode")));
  put("passengerName", spaceNorm(sv(fields, "passengerName")));
  put("passport", alnum(sv(fields, "passport")));
  put("train", alnum(sv(fields, "train")));
  put("coach", alnum(sv(fields, "coach")));
  put("seat", alnum(sv(fields, "seat")));
  put("travelDate", sv(fields, "travelDate"));
  const origin = sv(fields, "origin");
  const destination = sv(fields, "destination");
  put("origin", origin ? stationKey(origin) : null);
  put("destination", destination ? stationKey(destination) : null);
  return sig;
}
async function resolvePassenger(tx, bookingId, fields) {
  const name = sv(fields, "passengerName", 180);
  const passportValue = sv(fields, "passport", 60);
  const passport = passportValue ? alnum(passportValue) : null;
  if (!name) return { passengerId: null, created: false, issues: [] };
  const people = await tx.select().from(hhrPassengers).where(eq6(hhrPassengers.hhrBookingId, bookingId)).orderBy(asc6(hhrPassengers.passengerIndex), asc6(hhrPassengers.id));
  const issues = [];
  const byPassport = passport ? people.find((p) => p.passportNumber && alnum(p.passportNumber) === passport) : void 0;
  if (byPassport) {
    if (spaceNorm(byPassport.fullName) !== spaceNorm(name)) issues.push(mkIssue("PASSENGER_NAME_DIFFERS", "WARNING", `Paspor sama dengan penumpang "${byPassport.fullName}" tetapi nama pada tiket "${name}".`, "passengerName"));
    return { passengerId: byPassport.id, created: false, issues };
  }
  const sameName = people.filter((p) => spaceNorm(p.fullName) === spaceNorm(name));
  if (passport) {
    const reusable = sameName.filter((p) => !p.passportNumber);
    if (reusable.length === 1) {
      issues.push(mkIssue("PASSENGER_MATCHED_BY_NAME_ONLY", "UNCONFIRMED", `Penumpang "${name}" dicocokkan hanya dari nama (rekaman lama tanpa paspor).`, "passengerName"));
      return { passengerId: reusable[0].id, created: false, issues };
    }
    if (sameName.length) issues.push(mkIssue("SAME_NAME_DIFFERENT_PASSPORT", "WARNING", `Sudah ada penumpang bernama "${name}" dengan paspor berbeda; dicatat sebagai penumpang terpisah.`, "passport"));
  } else if (sameName.length === 1) {
    issues.push(mkIssue("PASSENGER_MATCHED_BY_NAME_ONLY", "UNCONFIRMED", `Penumpang "${name}" dicocokkan hanya dari nama (paspor tidak terbaca).`, "passengerName"));
    return { passengerId: sameName[0].id, created: false, issues };
  } else if (sameName.length > 1) {
    issues.push(mkIssue("PASSENGER_AMBIGUOUS", "UNCONFIRMED", `Ada ${sameName.length} penumpang bernama "${name}" dan paspor tidak terbaca; dicatat sebagai penumpang baru.`, "passengerName"));
  }
  const [maxIndex] = await tx.select({ value: sql6`coalesce(max(${hhrPassengers.passengerIndex}), 0)` }).from(hhrPassengers).where(eq6(hhrPassengers.hhrBookingId, bookingId));
  const passengerIndex = Number(maxIndex?.value || 0) + 1;
  const [created] = await tx.insert(hhrPassengers).values({
    hhrBookingId: bookingId,
    passengerIndex,
    fullName: name,
    passportNumber: passportValue,
    seatNumber: sv(fields, "seat", 20)
  }).returning({ id: hhrPassengers.id });
  return { passengerId: created.id, created: true, issues };
}
async function resolveDocs(scope) {
  const columns = { id: hhrSourceDocuments.id, hhrBookingId: hhrSourceDocuments.hhrBookingId, fileName: hhrSourceDocuments.fileName, checksum: hhrSourceDocuments.checksum, groupCode: hhrBookings.bookingCode };
  if (scope.sourceDocumentId !== void 0) {
    const id = Number(scope.sourceDocumentId);
    if (!Number.isInteger(id) || id <= 0) throw new HhrReconcileInputError("Source document id is invalid.");
    const rows = await db.select(columns).from(hhrSourceDocuments).innerJoin(hhrBookings, eq6(hhrBookings.id, hhrSourceDocuments.hhrBookingId)).where(eq6(hhrSourceDocuments.id, id));
    if (!rows.length) throw new HhrReconcileNotFoundError("Source document not found.");
    return rows;
  }
  if (scope.groupCode) {
    const code = canonicalBookingCode(scope.groupCode);
    if (!code) throw new HhrReconcileInputError("Group code is invalid.");
    const [group] = await db.select({ id: hhrBookings.id }).from(hhrBookings).where(eq6(hhrBookings.bookingCode, code));
    if (!group) throw new HhrReconcileNotFoundError(`HHR booking ${code} not found.`);
    return db.select(columns).from(hhrSourceDocuments).innerJoin(hhrBookings, eq6(hhrBookings.id, hhrSourceDocuments.hhrBookingId)).where(eq6(hhrSourceDocuments.hhrBookingId, group.id)).orderBy(asc6(hhrSourceDocuments.id));
  }
  throw new HhrReconcileInputError("Provide sourceDocumentId or groupCode.");
}
async function viewRows(rows) {
  if (!rows.length) return [];
  const docs = await db.select({ id: hhrSourceDocuments.id, fileName: hhrSourceDocuments.fileName }).from(hhrSourceDocuments).where(inArray3(hhrSourceDocuments.id, [...new Set(rows.map((r) => r.sourceDocumentId))]));
  const ocrs = await db.select({ id: hhrOcrResults.id, engine: hhrOcrResults.engine, mean: hhrOcrResults.meanConfidence }).from(hhrOcrResults).where(inArray3(hhrOcrResults.id, [...new Set(rows.map((r) => r.ocrResultId))]));
  return rows.map((r) => {
    const evidence = parseJson3(r.evidenceJson, {});
    const ocr = ocrs.find((o) => o.id === r.ocrResultId);
    return {
      id: r.id,
      status: r.status,
      isDuplicate: r.isDuplicate,
      duplicateOfId: r.duplicateOfId,
      bookingCode: r.bookingCode,
      ticketNumber: r.ticketNumber,
      hhrBookingId: r.hhrBookingId,
      ticketId: r.ticketId,
      passengerId: r.passengerId,
      sourceDocumentId: r.sourceDocumentId,
      fileName: docs.find((d) => d.id === r.sourceDocumentId)?.fileName ?? null,
      page: r.page,
      ocrResultId: r.ocrResultId,
      ocrEngine: ocr?.engine ?? null,
      ocrMeanConfidence: ocr?.mean === null || ocr?.mean === void 0 ? null : Number(ocr.mean),
      qrState: r.qrState,
      qrLinks: (evidence.qrLinks ?? []).map((l) => ({ ...l, imageUrl: `/api/hhr/qr/${l.assetId}/image` })),
      issues: [...parseJson3(r.baseIssuesJson, []), ...parseJson3(r.dupIssuesJson, [])],
      checks: parseJson3(r.checksJson, []),
      created: { booking: r.createdBooking, ticket: r.createdTicket, passenger: r.createdPassenger },
      evaluationCount: r.evaluationCount,
      updatedAt: r.updatedAt
    };
  });
}
async function buildTree(bookingId) {
  const [booking] = await db.select().from(hhrBookings).where(eq6(hhrBookings.id, bookingId));
  if (!booking) return null;
  const passengers = await db.select().from(hhrPassengers).where(eq6(hhrPassengers.hhrBookingId, bookingId)).orderBy(asc6(hhrPassengers.id));
  const tickets = await db.select().from(hhrTickets).where(eq6(hhrTickets.hhrBookingId, bookingId)).orderBy(asc6(hhrTickets.id));
  const rows = await db.select().from(hhrReconciliations).where(eq6(hhrReconciliations.hhrBookingId, bookingId)).orderBy(asc6(hhrReconciliations.id));
  const views = await viewRows(rows);
  const preRegistered = await bookingIsPreRegistered(db, bookingId);
  let linkedBooking = null;
  let expectedPax = booking.totalSeats > 0 ? booking.totalSeats : null;
  if (booking.bookingId) {
    const [op] = await db.select({ reference: bookings.reference, service: bookings.service, serviceDetails: bookings.serviceDetails }).from(bookings).where(eq6(bookings.id, booking.bookingId));
    if (op) {
      linkedBooking = { reference: op.reference, service: op.service };
      const pax = Number(parseJson3(op.serviceDetails, {}).quantities?.pax);
      if (Number.isFinite(pax) && pax > 0) expectedPax = pax;
    }
  }
  const ticketViews = tickets.map((t) => {
    const mine = views.filter((v) => v.ticketId === t.id);
    const primary = mine.find((v) => v.created.ticket) ?? mine[0] ?? null;
    return {
      passengerId: t.hhrPassengerId,
      ticketId: t.id,
      ticketNumber: t.ticketNumber,
      status: primary ? primary.status : "UNRECONCILED",
      details: {
        route: t.route,
        travelDate: t.departureDate,
        trainNumber: t.trainNumber,
        departureTime: t.departureTime,
        arrivalTime: t.arrivalTime,
        coach: t.carriage,
        seat: t.seat,
        seatType: t.seatType,
        serviceClass: t.serviceClass,
        fareCurrency: t.fareCurrency,
        price: t.fareAmount,
        vat: t.vatAmount,
        total: t.totalAmount
      },
      primary,
      duplicates: mine.filter((v) => v !== primary)
    };
  });
  const strip = ({ passengerId: _p, ...rest }) => {
    void _p;
    return rest;
  };
  const people = passengers.map((p) => ({ id: p.id, fullName: p.fullName, passportNumber: p.passportNumber, tickets: ticketViews.filter((t) => t.passengerId === p.id).map(strip) }));
  const loose = ticketViews.filter((t) => !t.passengerId || !passengers.some((p) => p.id === t.passengerId));
  if (loose.length) people.push({ id: null, fullName: null, passportNumber: null, tickets: loose.map(strip) });
  const verified = ticketViews.filter((t) => t.status === "VERIFIED").length;
  const reviewRequired = ticketViews.filter((t) => t.status === "REVIEW_REQUIRED").length;
  const unreconciled = ticketViews.filter((t) => t.status === "UNRECONCILED").length;
  const paxStatus = expectedPax === null ? "UNKNOWN" : tickets.length === expectedPax ? "COMPLETE" : tickets.length < expectedPax ? "INCOMPLETE" : "EXCEEDS";
  return {
    bookingCode: booking.bookingCode,
    hhrBookingId: booking.id,
    preRegistered,
    status: tickets.length > 0 && verified === tickets.length ? "VERIFIED" : "REVIEW_REQUIRED",
    summary: { passengers: passengers.length, tickets: tickets.length, verified, reviewRequired, unreconciled, duplicates: views.filter((v) => v.isDuplicate).length, expectedPax, paxStatus },
    linkedBooking,
    passengers: people
  };
}
async function getReconciledBooking(bookingCode) {
  const code = canonicalBookingCode(bookingCode);
  if (!code) throw new HhrReconcileInputError("Booking code is invalid.");
  const [row] = await db.select({ id: hhrBookings.id }).from(hhrBookings).where(eq6(hhrBookings.bookingCode, code));
  if (!row) throw new HhrReconcileNotFoundError(`HHR booking ${code} not found.`);
  return await buildTree(row.id);
}
async function buildScopeResult(docs, extra, groupCode) {
  const docIds = docs.map((d) => d.id);
  const rows = docIds.length ? await db.select().from(hhrReconciliations).where(inArray3(hhrReconciliations.sourceDocumentId, docIds)).orderBy(asc6(hhrReconciliations.id)) : [];
  const bookingIds = [...new Set(rows.map((r) => r.hhrBookingId).filter((id) => id !== null))];
  const trees = [];
  for (const id of bookingIds) {
    const tree = await buildTree(id);
    if (tree) trees.push(tree);
  }
  const unassigned = await viewRows(rows.filter((r) => r.hhrBookingId === null));
  return {
    scope: { sourceDocumentIds: docIds, groupCode },
    ...extra,
    counts: { verified: rows.filter((r) => r.status === "VERIFIED").length, reviewRequired: rows.filter((r) => r.status === "REVIEW_REQUIRED").length, duplicates: rows.filter((r) => r.isDuplicate).length },
    bookings: trees,
    unassigned
  };
}
async function getReconciliationForScope(scope) {
  const docs = await resolveDocs(scope);
  return buildScopeResult(docs, { processed: 0, skipped: [], needsOcr: [], created: { bookings: 0, passengers: 0, tickets: 0 } }, scope.groupCode ? canonicalBookingCode(scope.groupCode) : null);
}
async function reconcileScope(scope) {
  const docs = await resolveDocs(scope);
  if (!docs.length) throw new HhrReconcileInputError("Tidak ada dokumen sumber pada cakupan ini.");
  const docIds = docs.map((d) => d.id);
  const skipped = [];
  const created = { bookings: 0, passengers: 0, tickets: 0 };
  let processed = 0;
  let needsOcr = [];
  await db.transaction(async (tx) => {
    await tx.execute(sql6`SELECT pg_advisory_xact_lock(7314, 1)`);
    const ocrRows = await tx.select().from(hhrOcrResults).where(inArray3(hhrOcrResults.sourceDocumentId, docIds)).orderBy(asc6(hhrOcrResults.id));
    needsOcr = docIds.filter((id) => !ocrRows.some((o) => o.sourceDocumentId === id));
    const qrRows = await tx.select({
      id: hhrQrAssets.id,
      sourceDocumentId: hhrQrAssets.sourceDocumentId,
      page: hhrQrAssets.qrPage,
      index: hhrQrAssets.qrIndex,
      status: hhrQrAssets.qrDecodeStatus,
      payloadB64: hhrQrAssets.qrPayloadB64,
      payloadChecksum: hhrQrAssets.qrPayloadChecksum
    }).from(hhrQrAssets).where(inArray3(hhrQrAssets.sourceDocumentId, docIds)).orderBy(asc6(hhrQrAssets.qrPage), asc6(hhrQrAssets.qrIndex));
    const prev = /* @__PURE__ */ new Map();
    const scopeRowIds = /* @__PURE__ */ new Set();
    for (const o of ocrRows) {
      const parsed = parseJson3(o.normalizedJson, {});
      const fields = parsed.fields ?? {};
      const warnings = parsed.warnings ?? [];
      if (o.ocrStatus !== "EXTRACTED") {
        skipped.push({ sourceDocumentId: o.sourceDocumentId, page: o.page, reason: `OCR_${o.ocrStatus}` });
        continue;
      }
      if (!IDENTITYISH.some((k) => fields[k])) {
        skipped.push({ sourceDocumentId: o.sourceDocumentId, page: o.page, reason: "NOT_A_TICKET_PAGE" });
        continue;
      }
      const doc = docs.find((d) => d.id === o.sourceDocumentId);
      const docQr = qrRows.filter((q) => q.sourceDocumentId === o.sourceDocumentId);
      const pageQr = docQr.filter((q) => q.page === o.page);
      const decoded = pageQr.filter((q) => q.status === "DECODED" && q.payloadB64);
      const qr = {
        state: pageQr.length === 0 ? "NOT_EXTRACTED" : decoded.length ? "FOUND" : "NOT_FOUND",
        assets: decoded.map((q) => ({ id: q.id, payload: Buffer.from(q.payloadB64, "base64").toString("utf8"), payloadChecksum: q.payloadChecksum, page: q.page, index: q.index }))
      };
      const originalBookingCode = sourceText(fields, "bookingCode");
      const ocrCode = canonicalBookingCode(sv(fields, "bookingCode"));
      const ticketRaw = sv(fields, "ticketNumber", 60);
      const originalTicketNumber = sourceText(fields, "ticketNumber");
      const ticketNo = ticketRaw ? ticketRaw.toUpperCase() : null;
      const [existingRow] = await tx.select().from(hhrReconciliations).where(and3(eq6(hhrReconciliations.sourceDocumentId, o.sourceDocumentId), eq6(hhrReconciliations.page, o.page)));
      const [bookingRow] = ocrCode ? await tx.select().from(hhrBookings).where(eq6(hhrBookings.bookingCode, ocrCode)) : [];
      const bookingIndependent = bookingRow ? await bookingIsPreRegistered(tx, bookingRow.id) : false;
      const [ticketRow] = ticketNo ? await tx.select().from(hhrTickets).where(sql6`upper(regexp_replace(${hhrTickets.ticketNumber}, '[^A-Za-z0-9]', '', 'g')) = ${alnum(ticketNo)}`).limit(1) : [];
      let ticketContext = null;
      if (ticketRow) {
        const [tb] = await tx.select({ code: hhrBookings.bookingCode }).from(hhrBookings).where(eq6(hhrBookings.id, ticketRow.hhrBookingId));
        const [tp] = ticketRow.hhrPassengerId ? await tx.select().from(hhrPassengers).where(eq6(hhrPassengers.id, ticketRow.hhrPassengerId)) : [];
        const makers = await tx.select({ id: hhrReconciliations.id }).from(hhrReconciliations).where(and3(eq6(hhrReconciliations.ticketId, ticketRow.id), eq6(hhrReconciliations.createdTicket, true)));
        const origin = !makers.length ? "INDEPENDENT" : makers.some((m) => m.id === existingRow?.id) ? "SELF" : "OTHER_RECON";
        ticketContext = {
          origin,
          bookingCode: tb?.code ?? "",
          passengerName: tp?.fullName ?? null,
          passportNumber: tp?.passportNumber ?? null,
          trainNumber: ticketRow.trainNumber,
          coach: ticketRow.carriage,
          seat: ticketRow.seat,
          travelDate: ticketRow.departureDate,
          route: ticketRow.route
        };
      }
      const context = {
        ticket: ticketContext && ticketContext.origin !== "SELF" ? ticketContext : null,
        selfTicket: ticketContext && ticketContext.origin === "SELF" ? ticketContext : null,
        booking: bookingRow && bookingIndependent ? { independent: true, code: bookingRow.bookingCode, route: bookingRow.route, departureDate: bookingRow.departureDate } : null,
        filedUnder: { code: doc.groupCode, autoGenerated: AUTO_GROUP_RE.test(doc.groupCode) }
      };
      const extra = existingRow ? parseJson3(existingRow.baseIssuesJson, []).filter((i) => CARRY_CODES.has(i.code)) : [];
      let createdBooking = existingRow?.createdBooking ?? false;
      let createdTicket = existingRow?.createdTicket ?? false;
      let createdPassenger = existingRow?.createdPassenger ?? false;
      let targetBooking = bookingRow;
      let finalTicket = ticketRow;
      if (ocrCode && ticketNo && !ticketRow) {
        if (!targetBooking) {
          const currency2 = sv(fields, "currency");
          [targetBooking] = await tx.insert(hhrBookings).values({
            bookingCode: ocrCode,
            originalBookingCode,
            source: "RECONCILIATION",
            currency: currency2 && CURRENCIES2.includes(currency2) ? currency2 : "SAR",
            status: "DRAFT",
            notes: "Dibuat otomatis dari rekonsiliasi tiket HHR (QR + OCR). Rute/tanggal tidak diisi: setiap tiket menyimpan perjalanannya sendiri."
          }).returning();
          createdBooking = true;
          created.bookings += 1;
          await tx.insert(hhrAuditLog).values({ event: "BOOKING_CREATED", actor: "System (reconciliation)", bookingId: targetBooking.id, bookingCode: targetBooking.bookingCode, entityId: targetBooking.id, entityType: "booking", result: "CREATED", detail: "Grup booking HHR dibuat dari hasil rekonsiliasi tiket." });
        }
        const passenger = await resolvePassenger(tx, targetBooking.id, fields);
        extra.push(...passenger.issues);
        if (passenger.created) {
          createdPassenger = true;
          created.passengers += 1;
          await tx.insert(hhrAuditLog).values({ event: "PASSENGER_CREATED", actor: "System (reconciliation)", bookingId: targetBooking.id, bookingCode: targetBooking.bookingCode, passengerId: passenger.passengerId, passengerName: sv(fields, "passengerName", 180), entityId: passenger.passengerId, entityType: "passenger", result: "CREATED", detail: "Penumpang tercatat dari hasil baca tiket." });
        }
        const origin = sv(fields, "origin");
        const destination = sv(fields, "destination");
        const currency = sv(fields, "currency");
        [finalTicket] = await tx.insert(hhrTickets).values({
          hhrBookingId: targetBooking.id,
          hhrPassengerId: passenger.passengerId,
          sourceDocumentId: o.sourceDocumentId,
          ticketNumber: ticketNo,
          originalTicketNumber,
          route: origin && destination ? `${origin} - ${destination}`.slice(0, 120) : null,
          departureDate: sv(fields, "travelDate"),
          serviceClass: sv(fields, "serviceClass", 40),
          carriage: sv(fields, "coach", 20),
          seat: sv(fields, "seat", 20),
          fareCurrency: currency && CURRENCIES2.includes(currency) ? currency : targetBooking.currency,
          fareAmount: (numberOf(fields, "price") ?? 0).toFixed(2),
          trainNumber: sv(fields, "train", 20),
          departureTime: sv(fields, "departure", 5),
          arrivalTime: sv(fields, "arrival", 5),
          seatType: sv(fields, "seatType", 24),
          vatAmount: numberOf(fields, "vat")?.toFixed(2) ?? null,
          totalAmount: numberOf(fields, "total")?.toFixed(2) ?? null
        }).returning();
        createdTicket = true;
        created.tickets += 1;
        await tx.insert(hhrAuditLog).values({ event: "TICKET_CREATED", actor: "System (reconciliation)", bookingId: finalTicket.hhrBookingId, bookingCode: targetBooking.bookingCode, passengerId: finalTicket.hhrPassengerId, passengerName: sv(fields, "passengerName", 180), ticketId: finalTicket.id, ticketNumber: finalTicket.ticketNumber, entityId: finalTicket.id, entityType: "ticket", result: "CREATED", detail: "Tiket dibuat dari hasil rekonsiliasi QR + OCR." });
      }
      const evaluation = evaluateCandidate({ fields, ocrWarnings: warnings, qr, existing: context, extraIssues: extra });
      const sig = signatureOf(fields);
      const primaryQr = evaluation.qrLinks.find((link) => link.match === "BOTH") ?? evaluation.qrLinks.find((link) => link.match === "TICKET_NUMBER") ?? evaluation.qrLinks.find((link) => link.match === "BOOKING_CODE") ?? null;
      const values = {
        hhrBookingId: finalTicket ? finalTicket.hhrBookingId : targetBooking?.id ?? null,
        ocrResultId: o.id,
        bookingCode: ocrCode,
        originalBookingCode,
        ticketNumber: ticketNo,
        originalTicketNumber,
        ticketId: finalTicket?.id ?? null,
        originalQrAssetId: primaryQr?.assetId ?? null,
        passengerId: finalTicket?.hhrPassengerId ?? null,
        createdBooking,
        createdTicket,
        createdPassenger,
        qrState: qr.state,
        qrAssetIds: evaluation.qrLinks.map((l) => l.assetId),
        qrChecksums: JSON.stringify(qr.assets.map((a) => a.payloadChecksum).filter((c) => !!c)),
        fileChecksum: doc.checksum,
        seatKey: seatKeyOf(sig),
        paxKey: paxKeyOf(sig),
        signatureJson: JSON.stringify(sig),
        checksJson: JSON.stringify(evaluation.checks),
        baseIssuesJson: JSON.stringify(evaluation.issues),
        evidenceJson: JSON.stringify({ qrLinks: evaluation.qrLinks, ocr: { id: o.id, engine: o.engine, meanConfidence: o.meanConfidence }, filedUnder: context.filedUnder, ticketOrigin: ticketContext && ticketContext.origin !== "SELF" ? ticketContext.origin : null, bookingIndependent })
      };
      const provisionalHash = issuesHash(evaluation.issues);
      if (existingRow) {
        prev.set(existingRow.id, { status: existingRow.status, hash: existingRow.issuesHash, isNew: false });
        scopeRowIds.add(existingRow.id);
        const same = existingRow.ocrResultId === values.ocrResultId && existingRow.hhrBookingId === values.hhrBookingId && existingRow.ticketId === values.ticketId && existingRow.passengerId === values.passengerId && existingRow.bookingCode === values.bookingCode && existingRow.ticketNumber === values.ticketNumber && existingRow.qrState === values.qrState && existingRow.createdBooking === createdBooking && existingRow.createdTicket === createdTicket && existingRow.createdPassenger === createdPassenger && existingRow.checksJson === values.checksJson && existingRow.baseIssuesJson === values.baseIssuesJson && existingRow.evidenceJson === values.evidenceJson && existingRow.signatureJson === values.signatureJson && existingRow.fileChecksum === values.fileChecksum && JSON.stringify(existingRow.qrAssetIds) === JSON.stringify(values.qrAssetIds);
        if (!same) {
          await tx.update(hhrReconciliations).set({
            ...values,
            status: evaluation.status,
            issuesHash: provisionalHash,
            evaluationCount: sql6`${hhrReconciliations.evaluationCount} + 1`,
            updatedAt: /* @__PURE__ */ new Date(),
            evaluatedAt: /* @__PURE__ */ new Date()
          }).where(eq6(hhrReconciliations.id, existingRow.id));
        }
      } else {
        const [inserted] = await tx.insert(hhrReconciliations).values({
          ...values,
          sourceDocumentId: o.sourceDocumentId,
          page: o.page,
          status: evaluation.status,
          issuesHash: provisionalHash,
          dupIssuesJson: "[]"
        }).returning({ id: hhrReconciliations.id });
        prev.set(inserted.id, { status: "", hash: null, isNew: true });
        scopeRowIds.add(inserted.id);
      }
      processed += 1;
    }
    const all = await tx.select({
      id: hhrReconciliations.id,
      ticketNumber: hhrReconciliations.ticketNumber,
      sourceDocumentId: hhrReconciliations.sourceDocumentId,
      fileChecksum: hhrReconciliations.fileChecksum,
      qrChecksums: hhrReconciliations.qrChecksums,
      seatKey: hhrReconciliations.seatKey,
      paxKey: hhrReconciliations.paxKey,
      signatureJson: hhrReconciliations.signatureJson,
      baseIssuesJson: hhrReconciliations.baseIssuesJson,
      dupIssuesJson: hhrReconciliations.dupIssuesJson,
      status: hhrReconciliations.status,
      issuesHash: hhrReconciliations.issuesHash,
      isDuplicate: hhrReconciliations.isDuplicate,
      duplicateOfId: hhrReconciliations.duplicateOfId
    }).from(hhrReconciliations).orderBy(asc6(hhrReconciliations.id));
    const records = all.map((r) => ({
      id: r.id,
      documentId: r.sourceDocumentId,
      ticketNumber: r.ticketNumber,
      fileChecksum: r.fileChecksum,
      qrChecksums: parseJson3(r.qrChecksums, []),
      seatKey: r.seatKey,
      paxKey: r.paxKey,
      sig: parseJson3(r.signatureJson, {})
    }));
    const verdicts = detectDuplicates(records);
    for (const r of all) {
      const verdict = verdicts.get(r.id);
      const combined = [...parseJson3(r.baseIssuesJson, []), ...verdict.issues];
      const status = statusOf2(combined);
      const hash = issuesHash(combined);
      const dupJson = JSON.stringify(verdict.issues);
      const before = prev.get(r.id) ?? { status: r.status, hash: r.issuesHash, isNew: false };
      const changed = r.status !== status || r.issuesHash !== hash || r.isDuplicate !== verdict.isDuplicate || r.duplicateOfId !== verdict.duplicateOfId || r.dupIssuesJson !== dupJson;
      if (changed) {
        await tx.update(hhrReconciliations).set({ status, issuesHash: hash, isDuplicate: verdict.isDuplicate, duplicateOfId: verdict.duplicateOfId, dupIssuesJson: dupJson, updatedAt: /* @__PURE__ */ new Date() }).where(eq6(hhrReconciliations.id, r.id));
      }
      const detail = JSON.stringify(combined.filter((i) => i.severity === "CONFLICT" || i.severity === "UNCONFIRMED").map((i) => i.code));
      if (before.isNew) await tx.insert(hhrReconciliationLog).values({ reconciliationId: r.id, event: "CREATED", toStatus: status, detail });
      else if (before.status !== status) await tx.insert(hhrReconciliationLog).values({ reconciliationId: r.id, event: "STATUS_CHANGED", fromStatus: before.status, toStatus: status, detail });
      else if (before.hash !== hash) await tx.insert(hhrReconciliationLog).values({ reconciliationId: r.id, event: "ISSUES_CHANGED", fromStatus: before.status, toStatus: status, detail });
    }
    void scopeRowIds;
  });
  return buildScopeResult(docs, { processed, skipped, needsOcr, created }, scope.groupCode ? canonicalBookingCode(scope.groupCode) : null);
}

// src/lib/hhr-scan.ts
import { and as and4, asc as asc7, desc as desc3, eq as eq7, inArray as inArray4, sql as sql7 } from "drizzle-orm";
var ScanInputError = class extends Error {
};
var DISCLAIMER = "Internal Tamima validation/simulation layer \u2014 bukan validasi resmi HHR backend/gate. Payload QR tidak pernah diubah.";
var TODAY = () => (/* @__PURE__ */ new Date()).toISOString().slice(0, 10);
var alnum2 = (value) => String(value ?? "").toUpperCase().replace(/[^A-Z0-9]/g, "");
function parseJson4(value, fallback) {
  try {
    return value ? JSON.parse(value) : fallback;
  } catch {
    return fallback;
  }
}
function step(name, ok, detail) {
  return { step: name, ok, detail };
}
async function findTicketByPayload(payload) {
  const needle = payload.trim();
  if (!needle) return null;
  const checksum = sha256(Buffer.from(needle, "utf8"));
  const byPayload = await db.select({ ticket: hhrTickets, assetId: hhrQrAssets.id, documentId: hhrSourceDocuments.id, documentName: hhrSourceDocuments.fileName, page: hhrQrAssets.qrPage }).from(hhrQrAssets).innerJoin(hhrSourceDocuments, eq7(hhrSourceDocuments.id, hhrQrAssets.sourceDocumentId)).innerJoin(hhrReconciliations, and4(eq7(hhrReconciliations.sourceDocumentId, hhrSourceDocuments.id), eq7(hhrReconciliations.page, hhrQrAssets.qrPage))).innerJoin(hhrTickets, eq7(hhrTickets.id, hhrReconciliations.ticketId)).where(eq7(hhrQrAssets.qrPayloadChecksum, checksum));
  if (byPayload.length) {
    const row = byPayload[0];
    const [recon] = await db.select({ id: hhrReconciliations.id }).from(hhrReconciliations).where(eq7(hhrReconciliations.ticketId, row.ticket.id)).orderBy(desc3(hhrReconciliations.id)).limit(1);
    return { ticket: row.ticket, reconId: recon?.id ?? null, qrAssetId: row.assetId, matchedBy: "PAYLOAD", source: { documentId: row.documentId, fileName: row.documentName ?? null, page: row.page } };
  }
  const tickets = await db.select().from(hhrTickets).limit(5e3);
  const tokens = needle.toUpperCase().split(/[^A-Z0-9]+/).filter(Boolean);
  const flat = alnum2(needle);
  for (const t of tickets) {
    const n2 = alnum2(t.ticketNumber);
    if (n2.length < 6) continue;
    const hit2 = tokens.includes(n2) ? "TICKET_NUMBER" : flat.includes(n2) ? "TICKET_NUMBER" : null;
    if (!hit2) continue;
    const [recon] = await db.select({ id: hhrReconciliations.id, sourceDocumentId: hhrReconciliations.sourceDocumentId, page: hhrReconciliations.page }).from(hhrReconciliations).where(eq7(hhrReconciliations.ticketId, t.id)).orderBy(desc3(hhrReconciliations.id)).limit(1);
    const [doc] = recon ? await db.select({ id: hhrSourceDocuments.id, fileName: hhrSourceDocuments.fileName }).from(hhrSourceDocuments).where(eq7(hhrSourceDocuments.id, recon.sourceDocumentId)) : [];
    return { ticket: t, reconId: recon?.id ?? null, qrAssetId: null, matchedBy: "TICKET_NUMBER", source: { documentId: doc?.id ?? recon?.sourceDocumentId ?? null, fileName: doc?.fileName ?? null, page: recon?.page ?? null } };
  }
  return null;
}
async function performScan(input) {
  const scanner = String(input.scanner ?? "").trim().slice(0, 120);
  const gate = String(input.gate ?? "").trim().slice(0, 120);
  const scanDate = /^\d{4}-\d{2}-\d{2}$/.test(String(input.scanDate ?? "")) ? String(input.scanDate) : TODAY();
  const expectedRoute = input.expectedRoute ? String(input.expectedRoute).trim().slice(0, 120) : null;
  if (!scanner) throw new ScanInputError("Nama scanner (petugas) wajib diisi.");
  if (!gate) throw new ScanInputError("Nama gate wajib diisi.");
  const steps = [];
  let payload = "";
  let sourceLabel = "";
  steps.push(step("SCAN", true, "Pemindaian dimulai."));
  if (input.payload) {
    payload = String(input.payload);
    sourceLabel = "payload yang ditempel";
  } else if (input.fileData) {
    const match = String(input.fileData).match(/^data:([A-Za-z0-9.+-]+\/[A-Za-z0-9.+-]+);base64,([A-Za-z0-9+/]*={0,2})$/);
    if (!match) throw new ScanInputError("File pemindaian tidak valid.");
    const allowed = /* @__PURE__ */ new Set(["application/pdf", "image/png", "image/jpeg"]);
    const mime = match[1].toLowerCase();
    if (!allowed.has(mime)) throw new ScanInputError("Format file harus PDF, JPG, atau PNG.");
    const bytes = Buffer.from(match[2], "base64");
    if (!bytes.length) throw new ScanInputError("File pemindaian kosong.");
    if (bytes.length > 8 * 1024 * 1024) throw new ScanInputError("File pemindaian maksimal 8 MB.");
    let scan;
    try {
      scan = await scanFileForQr(bytes, mime);
    } catch (error) {
      if (error instanceof QrProcessingError) {
        steps.push(step("DECODE", false, error.message));
        steps.push(step("RESULT", false, "Hasil: NOT_FOUND (file tidak dapat dibaca)."));
        return recordScan({ steps, result: "NOT_FOUND", message: error.message, payload: "", sourceLabel, scanner, gate, scanDate, expectedRoute, ticket: null, reconId: null, qrAssetId: null, matchedBy: null, duplicateOfScanId: null });
      }
      throw error;
    }
    const decoded = scan.findings.filter((f) => f.status === "DECODED");
    if (!decoded.length) {
      steps.push(step("DECODE", false, "Tidak ada QR yang terbaca pada file."));
      steps.push(step("RESULT", false, "Hasil: NOT_FOUND (tidak ada QR terbaca)."));
      return recordScan({ steps, result: "NOT_FOUND", message: "Tidak ada QR yang terbaca pada file ini.", payload: "", sourceLabel, scanner, gate, scanDate, expectedRoute, ticket: null, reconId: null, qrAssetId: null, matchedBy: null, duplicateOfScanId: null });
    }
    payload = decoded[0].payload;
    sourceLabel = `file ${String(input.fileName || "pindaian").slice(0, 60)}`;
    steps.push(step("DECODE", true, `${decoded.length} QR terbaca; memakai payload QR pertama (tidak diubah).`));
  } else {
    throw new ScanInputError("Masukkan payload QR atau file hasil pindaian.");
  }
  if (!payload.trim()) {
    steps.push(step("DECODE", false, "Payload kosong."));
    steps.push(step("RESULT", false, "Hasil: NOT_FOUND (payload kosong)."));
    return recordScan({ steps, result: "NOT_FOUND", message: "Payload QR kosong.", payload: "", sourceLabel, scanner, gate, scanDate, expectedRoute, ticket: null, reconId: null, qrAssetId: null, matchedBy: null, duplicateOfScanId: null });
  }
  if (steps.length === 1) steps.push(step("DECODE", true, `Payload diterima dari ${sourceLabel} (dibaca apa adanya).`));
  const found = await findTicketByPayload(payload);
  if (!found) {
    steps.push(step("FIND_TICKET", false, "Payload tidak cocok dengan tiket mana pun yang tercatat."));
    steps.push(step("RESULT", false, "Hasil: NOT_FOUND (payload terbaca tetapi tidak terhubung ke tiket)."));
    return recordScan({ steps, result: "NOT_FOUND", message: "QR terbaca tetapi tidak cocok dengan tiket yang tercatat.", payload, sourceLabel, scanner, gate, scanDate, expectedRoute, ticket: null, reconId: null, qrAssetId: null, matchedBy: null, duplicateOfScanId: null });
  }
  steps.push(step("FIND_TICKET", true, `Tiket ${found.ticket.ticketNumber} ditemukan (${found.matchedBy === "PAYLOAD" ? "payload QR identik" : "nomor tiket pada payload"}).`));
  const [booking] = found.ticket.hhrBookingId ? await db.select().from(hhrBookings).where(eq7(hhrBookings.id, found.ticket.hhrBookingId)) : [];
  const bookingOk = !!booking;
  steps.push(step("FIND_BOOKING", bookingOk, booking ? `Booking ${booking.bookingCode} terkait.` : "Booking tiket tidak ditemukan."));
  const [passenger] = found.ticket.hhrPassengerId ? await db.select().from(hhrPassengers).where(eq7(hhrPassengers.id, found.ticket.hhrPassengerId)) : [];
  const passengerOk = !!passenger;
  steps.push(step("FIND_PASSENGER", passengerOk, passenger ? `Penumpang ${passenger.fullName} terkait.` : "Tiket tidak memiliki data penumpang."));
  const [recon] = found.reconId ? await db.select().from(hhrReconciliations).where(eq7(hhrReconciliations.id, found.reconId)) : [];
  const ticketSummary = {
    reconId: found.reconId,
    ticketId: found.ticket.id,
    ticketNumber: found.ticket.ticketNumber,
    recordStatus: found.ticket.status,
    reconciliationStatus: recon ? recon.status : "UNRECONCILED",
    travelDate: found.ticket.departureDate,
    route: found.ticket.route,
    train: found.ticket.trainNumber,
    coach: found.ticket.carriage,
    seat: found.ticket.seat,
    booking: { id: booking?.id ?? null, bookingCode: booking?.bookingCode ?? null },
    passenger: { id: passenger?.id ?? null, fullName: passenger?.fullName ?? null, passportNumber: passenger?.passportNumber ?? null },
    source: found.source
  };
  const record = found.ticket.status;
  const earlier = await db.select({ id: hhrScanLog.id }).from(hhrScanLog).where(and4(eq7(hhrScanLog.ticketId, found.ticket.id), inArray4(hhrScanLog.result, ["VALID", "USED"]))).orderBy(asc7(hhrScanLog.id)).limit(1);
  const duplicateOfScanId = earlier[0]?.id ?? null;
  let result = "VALID";
  let message = "";
  let validated = true;
  const checks = [];
  if (record === "VOID" || record === "REFUNDED") {
    result = "CANCELLED";
    message = `Tiket berstatus ${record}.`;
    validated = false;
    checks.push(`Status rekaman: ${record} (dibatalkan).`);
  } else if (!recon || recon.status === "REVIEW_REQUIRED") {
    result = "REVIEW_REQUIRED";
    message = recon ? "Tiket masih perlu review." : "Tiket belum direkonsiliasi.";
    validated = false;
    checks.push("Rekonsiliasi: belum terverifikasi.");
  } else if (record === "USED") {
    result = "USED";
    message = "Tiket sudah ditandai USED.";
    validated = false;
    checks.push("Status rekaman: USED.");
  } else {
    checks.push(`Status rekaman: ${record}.`);
    if (duplicateOfScanId) {
      result = "DUPLICATE_SCAN";
      message = "Tiket sudah pernah dipindai dengan hasil sukses.";
      validated = false;
      checks.push(`Pemindaian sebelumnya: #${duplicateOfScanId}.`);
    } else if (found.ticket.departureDate) {
      if (found.ticket.departureDate < scanDate) {
        result = "EXPIRED";
        message = `Tanggal perjalanan ${found.ticket.departureDate} sudah lewat (tanggal scan ${scanDate}).`;
        validated = false;
        checks.push(`Tanggal: ${found.ticket.departureDate} < ${scanDate} (lewat).`);
      } else if (found.ticket.departureDate > scanDate) {
        result = "WRONG_DATE";
        message = `Tanggal perjalanan ${found.ticket.departureDate}, tanggal scan ${scanDate}.`;
        validated = false;
        checks.push(`Tanggal: ${found.ticket.departureDate} \u2260 ${scanDate}.`);
      } else checks.push(`Tanggal: ${found.ticket.departureDate} (cocok).`);
      if (result === "VALID" && expectedRoute) {
        const want = routeKeyFromText(expectedRoute) ?? `${stationKey(expectedRoute)}`;
        const got = routeKeyFromText(found.ticket.route ?? "") ?? stationKey(found.ticket.route ?? "");
        if (want !== got) {
          result = "WRONG_ROUTE";
          message = `Rute tiket "${found.ticket.route ?? "-"}" tidak sesuai rute gate "${expectedRoute}".`;
          validated = false;
          checks.push("Rute: tidak sesuai.");
        } else checks.push("Rute: sesuai.");
      }
    } else if (expectedRoute) {
      checks.push("Tanggal perjalanan tidak terbaca; pemeriksaan tanggal dilewati.");
    }
    if (result === "VALID") {
      message = "Tiket sah untuk dipindai.";
      checks.push("Lolos semua pemeriksaan status.");
    }
  }
  steps.push(step("VALIDATE_STATUS", validated, `${checks.join(" ")}`.trim()));
  steps.push(step("RESULT", validated, `Hasil: ${result}. ${message}`));
  return recordScan({
    steps,
    result,
    message,
    payload,
    sourceLabel,
    scanner,
    gate,
    scanDate,
    expectedRoute,
    ticket: ticketSummary,
    reconId: recon?.id ?? null,
    qrAssetId: found.qrAssetId,
    matchedBy: found.matchedBy,
    duplicateOfScanId
  });
}
async function recordScan(args) {
  const raw = args.payload.length > 4e3 ? `${args.payload.slice(0, 4e3)}\u2026` : args.payload;
  const [row] = await db.insert(hhrScanLog).values({
    ticketId: args.ticket?.ticketId ?? null,
    hhrBookingId: args.ticket?.booking.id ?? null,
    passengerId: args.ticket?.passenger.id ?? null,
    qrAssetId: args.qrAssetId,
    ticketNumber: args.ticket?.ticketNumber ?? null,
    bookingCode: args.ticket?.booking.bookingCode ?? null,
    payloadRaw: raw || null,
    payloadChecksum: args.payload ? sha256(Buffer.from(args.payload, "utf8")) : null,
    matchedBy: args.matchedBy,
    scanner: args.scanner,
    gate: args.gate,
    scanDate: args.scanDate,
    travelDate: args.ticket?.travelDate ?? null,
    expectedRoute: args.expectedRoute,
    result: args.result,
    duplicateOfScanId: args.duplicateOfScanId,
    detail: JSON.stringify({ message: args.message, steps: args.steps, source: args.sourceLabel, internal: true })
  }).returning({ id: hhrScanLog.id });
  return {
    result: args.result,
    message: args.message,
    steps: args.steps,
    scannedAt: (/* @__PURE__ */ new Date()).toISOString(),
    scanDate: args.scanDate,
    scanner: args.scanner,
    gate: args.gate,
    expectedRoute: args.expectedRoute,
    travelDate: args.ticket?.travelDate ?? null,
    ticket: args.ticket,
    matchedBy: args.matchedBy,
    duplicateOfScanId: args.duplicateOfScanId,
    payload: { raw, checksum: args.payload ? sha256(Buffer.from(args.payload, "utf8")) : "", truncated: args.payload.length > 4e3 },
    historyId: row.id,
    disclaimer: DISCLAIMER
  };
}
async function listScanHistory(limit = 50) {
  const rows = await db.select({
    id: hhrScanLog.id,
    result: hhrScanLog.result,
    scanner: hhrScanLog.scanner,
    gate: hhrScanLog.gate,
    scanAt: hhrScanLog.scanAt,
    scanDate: hhrScanLog.scanDate,
    ticketNumber: hhrScanLog.ticketNumber,
    bookingCode: hhrScanLog.bookingCode,
    travelDate: hhrScanLog.travelDate,
    expectedRoute: hhrScanLog.expectedRoute,
    matchedBy: hhrScanLog.matchedBy,
    duplicateOfScanId: hhrScanLog.duplicateOfScanId,
    detail: hhrScanLog.detail,
    passengerId: hhrScanLog.passengerId
  }).from(hhrScanLog).orderBy(desc3(hhrScanLog.id)).limit(Math.min(200, Math.max(1, Number(limit) || 50)));
  if (!rows.length) return [];
  const paxIds = [...new Set(rows.map((r) => r.passengerId).filter((v) => v !== null))];
  const people = paxIds.length ? await db.select({ id: hhrPassengers.id, fullName: hhrPassengers.fullName }).from(hhrPassengers).where(inArray4(hhrPassengers.id, paxIds)) : [];
  const paxNameById = new Map(people.map((p) => [p.id, p.fullName]));
  return rows.map((r) => ({
    id: r.id,
    result: r.result,
    scanner: r.scanner,
    gate: r.gate,
    scanAt: r.scanAt.toISOString(),
    scanDate: r.scanDate,
    ticketNumber: r.ticketNumber,
    bookingCode: r.bookingCode,
    passengerName: r.passengerId ? paxNameById.get(r.passengerId) ?? null : null,
    travelDate: r.travelDate,
    expectedRoute: r.expectedRoute,
    matchedBy: r.matchedBy,
    duplicateOfScanId: r.duplicateOfScanId,
    detail: r.detail ? parseJson4(r.detail, {}).message ?? null : null
  }));
}
async function countScans() {
  const [row] = await db.select({ total: sql7`count(*)` }).from(hhrScanLog);
  return Number(row?.total ?? 0);
}

// src/lib/hhr-ticket-view.ts
import { and as and5, asc as asc8, desc as desc4, eq as eq8, inArray as inArray5, ne, sql as sql8 } from "drizzle-orm";

// src/lib/hhr-ticket-model.ts
var ROW_KEYS = [
  "bookingCode",
  "passenger",
  "passport",
  "route",
  "date",
  "departure",
  "arrival",
  "train",
  "coach",
  "seat",
  "class",
  "ticketNumber",
  "price",
  "vat",
  "total"
];
var MONTHS2 = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
function formatDate(iso) {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso);
  if (!m || Number(m[2]) < 1 || Number(m[2]) > 12) return iso;
  return `${Number(m[3])} ${MONTHS2[Number(m[2]) - 1]} ${m[1]}`;
}
function formatAmount(value) {
  return value.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
}
var looseKey = (text2) => text2.toUpperCase().replace(/[^A-Z0-9]/g, "");
var QR_MATCH_LABEL = {
  BOTH: "Payload memuat Booking Code + Nomor Tiket",
  TICKET_NUMBER: "Payload memuat Nomor Tiket",
  BOOKING_CODE: "Payload memuat Booking Code",
  PAGE: "Terkait hanya dari halaman yang sama"
};
function buildDisplayRows(fields) {
  const get = (key) => fields[key];
  const currencyField = get("currency");
  const currency = currencyField ? String(currencyField.value) : "";
  const empty = (key, label) => ({ key, label, display: "\u2014", raw: null, asRead: null, confidence: null, method: null, missing: true, sources: [] });
  const text2 = (key, label, field, format) => {
    const f = get(field);
    if (!f) return empty(key, label);
    const value = String(f.value);
    const display = format ? format(value) : value;
    return { key, label, display, raw: f.raw, asRead: looseKey(f.raw) !== looseKey(display) ? f.raw : null, confidence: f.confidence, method: f.method ?? null, missing: false, sources: [field] };
  };
  const money = (key, label, field) => {
    const f = get(field);
    if (!f || !Number.isFinite(Number(f.value))) return empty(key, label);
    const amount = formatAmount(Number(f.value));
    return { key, label, display: currency ? `${currency} ${amount}` : amount, raw: f.raw, asRead: null, confidence: f.confidence, method: f.method ?? null, missing: false, sources: currency ? [field, "currency"] : [field] };
  };
  const route = (() => {
    const o = get("origin");
    const d = get("destination");
    if (!o && !d) return empty("route", "Route");
    const display = `${o ? String(o.value) : "\u2014"} \u2192 ${d ? String(d.value) : "\u2014"}`;
    const raw = `${o ? o.raw : "\u2014"} / ${d ? d.raw : "\u2014"}`;
    const differs = o && looseKey(o.raw) !== looseKey(String(o.value)) || d && looseKey(d.raw) !== looseKey(String(d.value));
    const confs = [o?.confidence, d?.confidence].filter((c) => typeof c === "number");
    return { key: "route", label: "Route", display, raw, asRead: differs ? raw : null, confidence: confs.length ? Math.min(...confs) : null, method: o?.method ?? d?.method ?? null, missing: false, sources: ["origin", "destination"].filter((k) => get(k)) };
  })();
  const seat = (() => {
    const row = text2("seat", "Seat", "seat");
    const type = get("seatType");
    if (row.missing || !type) return row;
    return { ...row, display: `${row.display} \xB7 ${String(type.value)}`, sources: [...row.sources, "seatType"] };
  })();
  const byKey = {
    bookingCode: text2("bookingCode", "Booking Code", "bookingCode"),
    passenger: text2("passenger", "Passenger", "passengerName"),
    passport: text2("passport", "Passport", "passport"),
    route,
    date: text2("date", "Date", "travelDate", formatDate),
    departure: text2("departure", "Departure", "departure"),
    arrival: text2("arrival", "Arrival", "arrival"),
    train: text2("train", "Train", "train"),
    coach: text2("coach", "Coach", "coach"),
    seat,
    class: text2("class", "Class", "serviceClass"),
    ticketNumber: text2("ticketNumber", "Ticket Number", "ticketNumber"),
    price: money("price", "Price", "price"),
    vat: money("vat", "VAT", "vat"),
    total: money("total", "Total", "total")
  };
  return ROW_KEYS.map((key) => byKey[key]);
}
function routeLabel(fields) {
  const o = fields.origin;
  const d = fields.destination;
  if (!o && !d) return null;
  return `${o ? String(o.value) : "\u2014"} \u2192 ${d ? String(d.value) : "\u2014"}`;
}

// src/lib/hhr-ticket-view.ts
var HhrTicketNotFoundError = class extends Error {
};
var HhrTicketInputError = class extends Error {
};
var MATCH_RANK = { BOTH: 0, TICKET_NUMBER: 1, BOOKING_CODE: 2, PAGE: 3 };
function parseJson5(value, fallback) {
  try {
    return value ? JSON.parse(value) : fallback;
  } catch {
    return fallback;
  }
}
function fieldsOf(normalizedJson) {
  const parsed = parseJson5(normalizedJson, {});
  return parsed.fields && typeof parsed.fields === "object" ? parsed.fields : {};
}
var isBlocking = (issue) => issue.severity === "CONFLICT" || issue.severity === "UNCONFIRMED";
var SEVERITY_RANK = { CONFLICT: 0, UNCONFIRMED: 1, WARNING: 2, INFO: 3 };
async function issuerName(executor = db) {
  const [row] = await executor.select({ value: appSettings.value }).from(appSettings).where(eq8(appSettings.key, "companyProfile"));
  const parsed = parseJson5(row?.value, {});
  const name = typeof parsed.companyName === "string" ? parsed.companyName.trim() : "";
  return name ? name.slice(0, 120) : "TAMIMA";
}
function liveQrState(rows) {
  if (!rows.length) return "NOT_EXTRACTED";
  return rows.some((r) => r.status === "DECODED" && r.imageSize) ? "FOUND" : "NOT_FOUND";
}
async function listHhrTicketViews(limit = 500) {
  const [countRow] = await db.select({ total: sql8`count(*)` }).from(hhrReconciliations);
  const total = Number(countRow?.total ?? 0);
  const rows = await db.select({
    id: hhrReconciliations.id,
    sourceDocumentId: hhrReconciliations.sourceDocumentId,
    ocrResultId: hhrReconciliations.ocrResultId,
    page: hhrReconciliations.page,
    bookingCode: hhrReconciliations.bookingCode,
    ticketNumber: hhrReconciliations.ticketNumber,
    status: hhrReconciliations.status,
    isDuplicate: hhrReconciliations.isDuplicate,
    baseIssuesJson: hhrReconciliations.baseIssuesJson,
    dupIssuesJson: hhrReconciliations.dupIssuesJson
  }).from(hhrReconciliations).orderBy(desc4(hhrReconciliations.id)).limit(limit);
  if (!rows.length) return { groups: [], total, shown: 0, truncated: false };
  const docIds = [...new Set(rows.map((r) => r.sourceDocumentId))];
  const ocrIds = [...new Set(rows.map((r) => r.ocrResultId))];
  const [docs, ocrs, qrRows] = await Promise.all([
    db.select({ id: hhrSourceDocuments.id, fileName: hhrSourceDocuments.fileName }).from(hhrSourceDocuments).where(inArray5(hhrSourceDocuments.id, docIds)),
    db.select({ id: hhrOcrResults.id, normalizedJson: hhrOcrResults.normalizedJson }).from(hhrOcrResults).where(inArray5(hhrOcrResults.id, ocrIds)),
    db.select({
      doc: hhrQrAssets.sourceDocumentId,
      page: hhrQrAssets.qrPage,
      status: hhrQrAssets.qrDecodeStatus,
      imageSize: hhrQrAssets.qrImageSize,
      payloadChecksum: hhrQrAssets.qrPayloadChecksum,
      rawPayload: hhrQrAssets.qrRawPayload
    }).from(hhrQrAssets).where(inArray5(hhrQrAssets.sourceDocumentId, docIds))
  ]);
  const docById = new Map(docs.map((d) => [d.id, d.fileName]));
  const ocrById = new Map(ocrs.map((o) => [o.id, o.normalizedJson]));
  const qrByDocPage = /* @__PURE__ */ new Map();
  for (const q of qrRows) {
    const key = `${q.doc}:${q.page ?? 0}`;
    const list = qrByDocPage.get(key);
    if (list) list.push(q);
    else qrByDocPage.set(key, [q]);
  }
  const items = rows.map((r) => {
    const fields = fieldsOf(ocrById.get(r.ocrResultId) ?? null);
    const pageQr = qrByDocPage.get(`${r.sourceDocumentId}:${r.page}`) ?? [];
    const decodedQrs = pageQr.filter((q) => q.status === "DECODED" && q.imageSize);
    const uniqueKeys = new Set(decodedQrs.map((q) => (q.payloadChecksum || q.rawPayload || `${q.doc}-${q.page}`).trim()));
    const issues = [...parseJson5(r.baseIssuesJson, []), ...parseJson5(r.dupIssuesJson, [])];
    return {
      sortId: r.id,
      id: r.id,
      ticketNumber: r.ticketNumber,
      bookingCode: r.bookingCode,
      passengerName: fields.passengerName ? String(fields.passengerName.value) : null,
      route: routeLabel(fields),
      travelDate: fields.travelDate ? String(fields.travelDate.value) : null,
      seat: fields.seat ? String(fields.seat.value) : null,
      status: r.status,
      isDuplicate: r.isDuplicate,
      qr: { state: liveQrState(pageQr), count: uniqueKeys.size },
      blocking: issues.filter(isBlocking).length,
      fileName: docById.get(r.sourceDocumentId) ?? null,
      page: r.page
    };
  });
  const byCode = /* @__PURE__ */ new Map();
  for (const item of items) {
    const key = item.bookingCode ?? "\0none";
    const list = byCode.get(key);
    if (list) list.push(item);
    else byCode.set(key, [item]);
  }
  const groups = [...byCode.entries()].map(([key, list]) => {
    const ordered = [...list].sort((a, b) => a.sortId - b.sortId);
    return {
      bookingCode: key === "\0none" ? null : key,
      items: ordered.map(({ sortId: _s, ...item }) => {
        void _s;
        return item;
      }),
      verified: ordered.filter((i) => i.status === "VERIFIED").length,
      reviewRequired: ordered.filter((i) => i.status === "REVIEW_REQUIRED").length,
      archived: ordered.filter((i) => i.status === "ARCHIVED").length,
      newest: Math.max(...ordered.map((i) => i.sortId))
    };
  }).sort((a, b) => b.newest - a.newest);
  return { groups: groups.map(({ newest: _n, ...group }) => {
    void _n;
    return group;
  }), total, shown: rows.length, truncated: total > rows.length };
}
async function getHhrTicketView(id, executor = db) {
  if (!Number.isInteger(id) || id <= 0) throw new HhrTicketInputError("Ticket id is invalid.");
  const [recon] = await executor.select().from(hhrReconciliations).where(eq8(hhrReconciliations.id, id));
  if (!recon) throw new HhrTicketNotFoundError("Ticket not found.");
  const [[ocr], [doc], qrRows, dupRows, issuer] = await Promise.all([
    executor.select({
      id: hhrOcrResults.id,
      page: hhrOcrResults.page,
      pagesTotal: hhrOcrResults.pagesTotal,
      engine: hhrOcrResults.engine,
      meanConfidence: hhrOcrResults.meanConfidence,
      normalizedJson: hhrOcrResults.normalizedJson
    }).from(hhrOcrResults).where(eq8(hhrOcrResults.id, recon.ocrResultId)),
    // File metadata only — the file bytes are never loaded here.
    executor.select({ id: hhrSourceDocuments.id, fileName: hhrSourceDocuments.fileName, mimeType: hhrSourceDocuments.mimeType, groupId: hhrSourceDocuments.hhrBookingId }).from(hhrSourceDocuments).where(eq8(hhrSourceDocuments.id, recon.sourceDocumentId)),
    // ---- the ORIGINAL QR image(s) of this very page (images are served by /api/hhr/qr/:id/image, never copied here) ----
    executor.select({
      id: hhrQrAssets.id,
      page: hhrQrAssets.qrPage,
      index: hhrQrAssets.qrIndex,
      status: hhrQrAssets.qrDecodeStatus,
      rawPayload: hhrQrAssets.qrRawPayload,
      payloadB64: hhrQrAssets.qrPayloadB64,
      payloadChecksum: hhrQrAssets.qrPayloadChecksum,
      imageSize: hhrQrAssets.qrImageSize,
      imageChecksum: hhrQrAssets.qrImageChecksum,
      bbox: hhrQrAssets.qrBbox
    }).from(hhrQrAssets).where(and5(eq8(hhrQrAssets.sourceDocumentId, recon.sourceDocumentId), eq8(hhrQrAssets.qrPage, recon.page))).orderBy(asc8(hhrQrAssets.qrIndex)),
    recon.ticketNumber ? executor.select({ id: hhrReconciliations.id, page: hhrReconciliations.page, fileName: hhrSourceDocuments.fileName }).from(hhrReconciliations).innerJoin(hhrSourceDocuments, eq8(hhrSourceDocuments.id, hhrReconciliations.sourceDocumentId)).where(and5(eq8(hhrReconciliations.ticketNumber, recon.ticketNumber), ne(hhrReconciliations.id, recon.id))).orderBy(asc8(hhrReconciliations.id)).limit(10) : Promise.resolve([]),
    issuerName(executor)
  ]);
  if (!ocr) throw new HhrTicketNotFoundError("The OCR result of this ticket page is missing.");
  const [group] = doc ? await executor.select({ code: hhrBookings.bookingCode }).from(hhrBookings).where(eq8(hhrBookings.id, doc.groupId)) : [];
  const fields = fieldsOf(ocr.normalizedJson);
  const ticketNumber = fields.ticketNumber ? String(fields.ticketNumber.value) : recon.ticketNumber;
  const bookingCode = fields.bookingCode ? String(fields.bookingCode.value) : recon.bookingCode;
  const state = liveQrState(qrRows.map((r) => ({ status: r.status, imageSize: r.imageSize })));
  const allAssets = qrRows.filter((r) => r.status === "DECODED" && r.imageSize).map((r) => {
    const meta = parseJson5(r.bbox, {});
    const payload = r.rawPayload ?? (r.payloadB64 ? Buffer.from(r.payloadB64, "base64").toString("utf8") : null);
    const t = ticketNumber && payload ? payloadMatch(payload, ticketNumber) : null;
    const b = bookingCode && payload ? payloadMatch(payload, bookingCode) : null;
    const match = t && b ? "BOTH" : t ? "TICKET_NUMBER" : b ? "BOOKING_CODE" : "PAGE";
    return {
      id: r.id,
      page: r.page,
      index: r.index,
      match,
      imageUrl: `/api/hhr/qr/${r.id}/image`,
      imageWidth: meta.imageWidth ?? null,
      imageHeight: meta.imageHeight ?? null,
      imageSize: r.imageSize,
      imageChecksum: r.imageChecksum,
      verified: meta.verified ?? null,
      payload,
      payloadBase64: r.payloadB64,
      payloadChecksum: r.payloadChecksum
    };
  }).sort((a, b) => MATCH_RANK[a.match] - MATCH_RANK[b.match] || (a.index ?? 0) - (b.index ?? 0));
  const distinctMap = /* @__PURE__ */ new Map();
  for (const asset of allAssets) {
    const key = (asset.payloadChecksum || asset.payload || asset.payloadBase64 || asset.imageChecksum || String(asset.id)).trim();
    const existing = distinctMap.get(key);
    if (!existing) {
      distinctMap.set(key, asset);
    } else {
      const betterMatch = MATCH_RANK[asset.match] < MATCH_RANK[existing.match];
      const betterRes = (asset.imageWidth || 0) * (asset.imageHeight || 0) > (existing.imageWidth || 0) * (existing.imageHeight || 0);
      if (betterMatch || !betterMatch && MATCH_RANK[asset.match] === MATCH_RANK[existing.match] && betterRes) {
        distinctMap.set(key, asset);
      }
    }
  }
  const assets = [...distinctMap.values()].sort((a, b) => MATCH_RANK[a.match] - MATCH_RANK[b.match] || (a.index ?? 0) - (b.index ?? 0));
  const issues = [...parseJson5(recon.baseIssuesJson, []), ...parseJson5(recon.dupIssuesJson, [])].sort((a, b) => SEVERITY_RANK[a.severity] - SEVERITY_RANK[b.severity]);
  const notices = [];
  const reconciledIds = [...recon.qrAssetIds ?? []].sort((a, b) => a - b).join(",");
  if (recon.qrState !== state || reconciledIds !== assets.map((a) => a.id).sort((a, b) => a - b).join(",")) {
    notices.push("QR pada halaman ini berubah sejak rekonsiliasi terakhir. Status di bawah belum memperhitungkannya \u2014 jalankan ulang rekonsiliasi di Import Ticket.");
  }
  return {
    id: recon.id,
    status: recon.status,
    isDuplicate: recon.isDuplicate,
    duplicateOfId: recon.duplicateOfId,
    duplicates: dupRows,
    bookingCode,
    ticketNumber,
    issuer,
    fields,
    rows: buildDisplayRows(fields),
    source: {
      documentId: recon.sourceDocumentId,
      fileName: doc?.fileName ?? null,
      mimeType: doc?.mimeType ?? null,
      page: ocr.page,
      pagesTotal: ocr.pagesTotal,
      ocrResultId: ocr.id,
      ocrEngine: ocr.engine,
      ocrMeanConfidence: ocr.meanConfidence === null ? null : Number(ocr.meanConfidence),
      uploadGroupCode: group?.code ?? null
    },
    qr: { state, assets },
    issues: { blocking: issues.filter(isBlocking), others: issues.filter((i) => !isBlocking(i)) },
    evaluatedAt: recon.evaluatedAt.toISOString(),
    notices,
    generatedAt: (/* @__PURE__ */ new Date()).toISOString()
  };
}
async function getHhrTicketViewsByBookingCode(bookingCode) {
  const code = bookingCode.trim();
  if (!code) return [];
  const rows = await db.select({ id: hhrReconciliations.id }).from(hhrReconciliations).where(eq8(hhrReconciliations.bookingCode, code)).orderBy(asc8(hhrReconciliations.id));
  const views = [];
  for (const r of rows) {
    try {
      const v = await getHhrTicketView(r.id);
      views.push(v);
    } catch {
    }
  }
  return views;
}
async function updateHhrTicketPrice(reconciliationId, prices, actor = "Operator") {
  if (!Number.isInteger(reconciliationId) || reconciliationId <= 0) {
    throw new HhrTicketInputError("ID tiket tidak valid.");
  }
  const [recon] = await db.select().from(hhrReconciliations).where(eq8(hhrReconciliations.id, reconciliationId));
  if (!recon) throw new HhrTicketNotFoundError("Tiket tidak ditemukan.");
  const parseFinitePrice = (value, label) => {
    if (value === void 0 || value === null || value === "") return null;
    const cleaned = String(value).replace(/,/g, "").replace(/[^0-9.-]/g, "");
    const parsed = Number(cleaned);
    if (!Number.isFinite(parsed) || parsed < 0) {
      throw new HhrTicketInputError(`Nilai ${label} tidak valid.`);
    }
    return parsed;
  };
  const parsedPrice = parseFinitePrice(prices.price, "price");
  const parsedVat = parseFinitePrice(prices.vat, "VAT");
  const parsedTotal = parseFinitePrice(prices.total, "total");
  const [ocr] = await db.select().from(hhrOcrResults).where(eq8(hhrOcrResults.id, recon.ocrResultId));
  if (ocr) {
    const normalized = parseJson5(ocr.normalizedJson, { fields: {} });
    const fields = { ...normalized.fields || {} };
    if (parsedPrice !== null) {
      fields.price = { value: parsedPrice, raw: String(prices.price), confidence: 100, method: "MANUAL_PRICE_EDIT" };
    }
    if (parsedVat !== null) {
      fields.vat = { value: parsedVat, raw: String(prices.vat), confidence: 100, method: "MANUAL_PRICE_EDIT" };
    }
    if (parsedTotal !== null) {
      fields.total = { value: parsedTotal, raw: String(prices.total), confidence: 100, method: "MANUAL_PRICE_EDIT" };
    }
    if (prices.currency) {
      fields.currency = { value: prices.currency.toUpperCase().slice(0, 10), raw: prices.currency, confidence: 100, method: "MANUAL_PRICE_EDIT" };
    }
    await db.update(hhrOcrResults).set({
      normalizedJson: JSON.stringify({ ...normalized, fields, fieldsFound: Object.keys(fields).length })
    }).where(eq8(hhrOcrResults.id, ocr.id));
  }
  if (recon.ticketId) {
    const ticketUpdates = {};
    if (parsedPrice !== null) ticketUpdates.fareAmount = parsedPrice.toFixed(2);
    if (parsedVat !== null) ticketUpdates.vatAmount = parsedVat.toFixed(2);
    if (parsedTotal !== null) ticketUpdates.totalAmount = parsedTotal.toFixed(2);
    if (prices.currency) {
      ticketUpdates.fareCurrency = prices.currency.toUpperCase().slice(0, 10);
    }
    if (Object.keys(ticketUpdates).length > 0) {
      await db.update(hhrTickets).set(ticketUpdates).where(eq8(hhrTickets.id, recon.ticketId));
    }
  }
  await db.insert(hhrAuditLog).values({
    event: "PRICE_UPDATE",
    actor: actor || "Operator",
    sourceDocumentId: recon.sourceDocumentId,
    ticketId: recon.ticketId,
    entityType: "reconciliation",
    entityId: recon.id,
    bookingCode: recon.bookingCode,
    ticketNumber: recon.ticketNumber,
    result: "SUCCESS",
    detail: `Harga voucher tiket #${recon.id} diubah: Price SAR ${prices.price ?? "-"}, VAT SAR ${prices.vat ?? "-"}, Total SAR ${prices.total ?? "-"}`
  }).catch(() => void 0);
  return getHhrTicketView(reconciliationId);
}
async function updateHhrTicketFields(reconciliationId, fieldsToUpdate, actor = "Operator", executor = db) {
  if (!Number.isInteger(reconciliationId) || reconciliationId <= 0) {
    throw new HhrTicketInputError("ID tiket tidak valid.");
  }
  const [recon] = await executor.select().from(hhrReconciliations).where(eq8(hhrReconciliations.id, reconciliationId));
  if (!recon) throw new HhrTicketNotFoundError("Tiket tidak ditemukan.");
  const [ocr] = await executor.select().from(hhrOcrResults).where(eq8(hhrOcrResults.id, recon.ocrResultId));
  if (ocr) {
    const normalized = parseJson5(ocr.normalizedJson, { fields: {} });
    const CANON_KEY = {
      class: "serviceClass",
      travelClass: "serviceClass",
      date: "travelDate",
      departureDate: "travelDate",
      paxName: "passengerName",
      name: "passengerName",
      carriage: "coach",
      trainNumber: "train",
      pnr: "bookingCode"
    };
    const fields = {
      ...normalized.fields || {}
    };
    for (const [rawKey, val] of Object.entries(fieldsToUpdate)) {
      if (val === null || val === void 0 || val === "") continue;
      const strVal = String(val).trim();
      if (!strVal) continue;
      const canonKey = CANON_KEY[rawKey] || rawKey;
      let typed = strVal;
      if (["price", "vat", "total"].includes(canonKey)) {
        const num = Number(strVal.replace(/[^0-9.]/g, ""));
        if (!isNaN(num)) typed = num;
      }
      fields[canonKey] = { value: typed, raw: strVal, confidence: 100, method: "MANUAL" };
    }
    await executor.update(hhrOcrResults).set({
      normalizedJson: JSON.stringify({ ...normalized, fields, fieldsFound: Object.keys(fields).length })
    }).where(eq8(hhrOcrResults.id, ocr.id));
  }
  const reconUpdates = {};
  if (fieldsToUpdate.bookingCode || fieldsToUpdate.pnr) reconUpdates.bookingCode = String(fieldsToUpdate.bookingCode || fieldsToUpdate.pnr);
  if (fieldsToUpdate.ticketNumber) reconUpdates.ticketNumber = String(fieldsToUpdate.ticketNumber);
  if (Object.keys(reconUpdates).length > 0) {
    await executor.update(hhrReconciliations).set(reconUpdates).where(eq8(hhrReconciliations.id, recon.id));
  }
  if (recon.ticketId) {
    const parseEditNum = (val, label) => {
      if (val === void 0 || val === null || val === "") return null;
      const parsed = Number(String(val).replace(/,/g, "").replace(/[^0-9.-]/g, ""));
      if (!Number.isFinite(parsed) || parsed < 0) {
        throw new HhrTicketInputError(`Nilai ${label} tidak valid.`);
      }
      return parsed.toFixed(2);
    };
    const ticketUpdates = {};
    const fareVal = parseEditNum(fieldsToUpdate.price, "price");
    if (fareVal !== null) ticketUpdates.fareAmount = fareVal;
    const vatVal = parseEditNum(fieldsToUpdate.vat, "VAT");
    if (vatVal !== null) ticketUpdates.vatAmount = vatVal;
    const totalVal = parseEditNum(fieldsToUpdate.total, "total");
    if (totalVal !== null) ticketUpdates.totalAmount = totalVal;
    if (fieldsToUpdate.currency) ticketUpdates.fareCurrency = String(fieldsToUpdate.currency).toUpperCase().slice(0, 10);
    if (fieldsToUpdate.train || fieldsToUpdate.trainNumber) ticketUpdates.trainNumber = String(fieldsToUpdate.train || fieldsToUpdate.trainNumber).slice(0, 40);
    if (fieldsToUpdate.coach || fieldsToUpdate.carriage) ticketUpdates.carriage = String(fieldsToUpdate.coach || fieldsToUpdate.carriage).slice(0, 20);
    if (fieldsToUpdate.seat) ticketUpdates.seat = String(fieldsToUpdate.seat).slice(0, 20);
    if (fieldsToUpdate.seatType) ticketUpdates.seatType = String(fieldsToUpdate.seatType).slice(0, 40);
    if (fieldsToUpdate.departure) ticketUpdates.departureTime = String(fieldsToUpdate.departure).slice(0, 40);
    if (fieldsToUpdate.arrival) ticketUpdates.arrivalTime = String(fieldsToUpdate.arrival).slice(0, 40);
    const serviceClassVal = fieldsToUpdate.serviceClass || fieldsToUpdate.class || fieldsToUpdate.travelClass;
    if (serviceClassVal) ticketUpdates.serviceClass = String(serviceClassVal).slice(0, 40);
    const travelDateVal = fieldsToUpdate.travelDate || fieldsToUpdate.date || fieldsToUpdate.departureDate;
    if (travelDateVal) ticketUpdates.departureDate = String(travelDateVal).slice(0, 20);
    if (fieldsToUpdate.origin && fieldsToUpdate.destination) {
      ticketUpdates.route = `${fieldsToUpdate.origin} \u2192 ${fieldsToUpdate.destination}`.slice(0, 120);
    }
    if (Object.keys(ticketUpdates).length > 0) {
      await executor.update(hhrTickets).set(ticketUpdates).where(eq8(hhrTickets.id, recon.ticketId));
    }
  }
  if (recon.passengerId) {
    const paxUpdates = {};
    const paxName = fieldsToUpdate.passengerName || fieldsToUpdate.paxName || fieldsToUpdate.name;
    if (paxName) paxUpdates.fullName = String(paxName);
    if (fieldsToUpdate.passport) paxUpdates.passportNumber = String(fieldsToUpdate.passport);
    if (Object.keys(paxUpdates).length > 0) {
      await executor.update(hhrPassengers).set(paxUpdates).where(eq8(hhrPassengers.id, recon.passengerId));
    }
  }
  await executor.insert(hhrAuditLog).values({
    event: "MANUAL_EDIT",
    actor: actor || "Operator",
    sourceDocumentId: recon.sourceDocumentId,
    ticketId: recon.ticketId,
    entityType: "reconciliation",
    entityId: recon.id,
    bookingCode: recon.bookingCode,
    ticketNumber: recon.ticketNumber,
    result: "SUCCESS",
    detail: `Detail voucher tiket #${recon.id} diedit: ${Object.keys(fieldsToUpdate).join(", ")}`
  }).catch(() => void 0);
  return getHhrTicketView(reconciliationId, executor);
}
async function archiveHhrReconciliations(ids, archived, actor = "Operator") {
  const cleanIds = Array.from(new Set(ids.filter((n2) => Number.isInteger(n2) && n2 > 0)));
  if (!cleanIds.length) throw new HhrTicketInputError("Pilih minimal 1 tiket.");
  if (cleanIds.length > 50) throw new HhrTicketInputError("Maksimal 50 tiket per operasi arsip.");
  return db.transaction(async (tx) => {
    const existing = await tx.select().from(hhrReconciliations).where(inArray5(hhrReconciliations.id, cleanIds));
    const foundIds = new Set(existing.map((r) => r.id));
    const missing = cleanIds.filter((id) => !foundIds.has(id));
    if (missing.length > 0) {
      throw new HhrTicketNotFoundError(`Tiket #${missing[0]} tidak ditemukan.`);
    }
    const statuses = {};
    for (const row of existing) {
      const checks = parseJson5(row.checksJson, {});
      let nextStatus;
      let nextChecks;
      if (archived) {
        const prevStatus = row.status === "ARCHIVED" ? checks.archivedPrevStatus === "VERIFIED" || checks.archivedPrevStatus === "REVIEW_REQUIRED" ? checks.archivedPrevStatus : "REVIEW_REQUIRED" : row.status;
        nextStatus = "ARCHIVED";
        nextChecks = { ...checks, archivedPrevStatus: prevStatus };
      } else {
        const savedPrev = checks.archivedPrevStatus;
        if (savedPrev === "VERIFIED" || savedPrev === "REVIEW_REQUIRED") {
          nextStatus = savedPrev;
        } else {
          const issues = [...parseJson5(row.baseIssuesJson, []), ...parseJson5(row.dupIssuesJson, [])];
          nextStatus = issues.some(isBlocking) ? "REVIEW_REQUIRED" : "VERIFIED";
        }
        const rest = { ...checks };
        delete rest.archivedPrevStatus;
        nextChecks = rest;
      }
      if (row.status !== nextStatus) {
        await tx.update(hhrReconciliations).set({
          status: nextStatus,
          checksJson: JSON.stringify(nextChecks),
          updatedAt: /* @__PURE__ */ new Date()
        }).where(eq8(hhrReconciliations.id, row.id));
        await tx.insert(hhrReconciliationLog).values({
          reconciliationId: row.id,
          event: archived ? "ARCHIVE" : "UNARCHIVE",
          fromStatus: row.status,
          toStatus: nextStatus,
          detail: archived ? `Tiket #${row.id} diarsipkan oleh ${actor || "Operator"}. QR asli tetap utuh.` : `Tiket #${row.id} dipulihkan dari arsip oleh ${actor || "Operator"} menjadi ${nextStatus}.`
        });
      }
      statuses[row.id] = nextStatus;
    }
    await tx.insert(hhrAuditLog).values({
      event: archived ? "ARCHIVE" : "UNARCHIVE",
      actor: (actor || "Operator").slice(0, 120),
      bookingCode: existing[0]?.bookingCode ?? null,
      result: "SUCCESS",
      detail: `${archived ? "Arsipkan" : "Pulihkan"} ${existing.length} tiket HHR (${cleanIds.join(", ")}). QR asli tetap terlindungi.`
    }).catch(() => void 0);
    return { count: existing.length, archived, ticketIds: cleanIds, statuses };
  });
}
async function deleteHhrReconciliations(ids, actor = "Operator") {
  const cleanIds = Array.from(new Set(ids.filter((n2) => Number.isInteger(n2) && n2 > 0)));
  if (!cleanIds.length) throw new HhrTicketInputError("Pilih minimal 1 tiket untuk dihapus.");
  if (cleanIds.length > 50) throw new HhrTicketInputError("Maksimal 50 tiket per operasi hapus.");
  return db.transaction(async (tx) => {
    const existing = await tx.select().from(hhrReconciliations).where(inArray5(hhrReconciliations.id, cleanIds));
    const foundIds = new Set(existing.map((r) => r.id));
    const missing = cleanIds.filter((id) => !foundIds.has(id));
    if (missing.length > 0) {
      throw new HhrTicketNotFoundError(`Tiket #${missing[0]} tidak ditemukan.`);
    }
    for (const row of existing) {
      await tx.insert(hhrAuditLog).values({
        event: "DELETE",
        actor: (actor || "Operator").slice(0, 120),
        sourceDocumentId: row.sourceDocumentId,
        ticketId: row.ticketId,
        entityType: "reconciliation",
        entityId: row.id,
        bookingCode: row.bookingCode,
        ticketNumber: row.ticketNumber,
        result: "DELETED",
        detail: `Tiket tampilan #${row.id} (${row.ticketNumber || "tanpa nomor"} / ${row.bookingCode || "-"}) dihapus dari daftar oleh ${actor || "Operator"}.`
      });
    }
    await tx.delete(hhrReconciliations).where(inArray5(hhrReconciliations.id, cleanIds));
    return { count: existing.length, deletedIds: cleanIds };
  });
}

// src/lib/hhr-ticket-pdf.ts
import { PDFDocument, StandardFonts, rgb } from "pdf-lib";
var PW = 595.28;
var PH = 841.89;
var M = 34;
var CW = PW - M * 2;
var MAX_QR_IN_PDF = 4;
var NAVY = rgb(0.086, 0.196, 0.361);
var INK = rgb(0.09, 0.12, 0.18);
var MUTED = rgb(0.46, 0.51, 0.58);
var LINE = rgb(0.87, 0.89, 0.92);
var WHITE = rgb(1, 1, 1);
function pdfSafe(font, input) {
  let lossy = false;
  let out = "";
  const prepared = String(input ?? "").replace(/[\r\n\t\u00A0]+/g, " ").replace(/\u2192/g, "->");
  for (const ch of Array.from(prepared)) {
    try {
      font.encodeText(ch);
      out += ch;
    } catch {
      out += "?";
      lossy = true;
    }
  }
  return { text: out, lossy };
}
function fit(ctx, input, font, size, maxWidth, minSize = 6) {
  const safe = pdfSafe(font, input);
  if (safe.lossy) ctx.lossy = true;
  let s = size;
  while (s > minSize && font.widthOfTextAtSize(safe.text, s) > maxWidth) s -= 0.5;
  if (font.widthOfTextAtSize(safe.text, s) <= maxWidth) return { text: safe.text, size: s };
  let t = safe.text;
  while (t.length > 1 && font.widthOfTextAtSize(`${t}...`, s) > maxWidth) t = t.slice(0, -1);
  ctx.truncated = true;
  return { text: `${t}...`, size: s };
}
function wrap(ctx, input, font, size, maxWidth) {
  const safe = pdfSafe(font, input);
  if (safe.lossy) ctx.lossy = true;
  const lines = [];
  let line = "";
  for (const word of safe.text.split(" ")) {
    let w = word;
    while (font.widthOfTextAtSize(w, size) > maxWidth && w.length > 1) {
      let cut = w.length - 1;
      while (cut > 1 && font.widthOfTextAtSize(w.slice(0, cut), size) > maxWidth) cut -= 1;
      if (line) {
        lines.push(line);
        line = "";
      }
      lines.push(w.slice(0, cut));
      w = w.slice(cut);
    }
    const candidate = line ? `${line} ${w}` : w;
    if (line && font.widthOfTextAtSize(candidate, size) > maxWidth) {
      lines.push(line);
      line = w;
    } else line = candidate;
  }
  if (line) lines.push(line);
  return lines.length ? lines : [""];
}
var top = (y) => PH - y;
function drawText(ctx, text2, x, baseline, font, size, color = INK, align = "left") {
  const safe = pdfSafe(font, text2);
  if (safe.lossy) ctx.lossy = true;
  const width = font.widthOfTextAtSize(safe.text, size);
  const px = align === "right" ? x - width : align === "center" ? x - width / 2 : x;
  ctx.page.drawText(safe.text, { x: px, y: top(baseline), size, font, color });
}
function drawRect(ctx, x, y, w, h, opts) {
  ctx.page.drawRectangle({
    x,
    y: top(y) - h,
    width: w,
    height: h,
    ...opts.fill ? { color: opts.fill } : {},
    ...opts.border ? { borderColor: opts.border, borderWidth: opts.borderWidth ?? 0.8 } : {},
    ...opts.dash ? { borderDashArray: opts.dash } : {}
  });
}
function drawLine(ctx, x1, y1, x2, y2, color = LINE, thickness = 0.6) {
  ctx.page.drawLine({ start: { x: x1, y: top(y1) }, end: { x: x2, y: top(y2) }, thickness, color });
}
function cell(ctx, row, x, y, w, opts) {
  if (!row) return;
  drawText(ctx, row.label.toUpperCase(), x, y + 7, ctx.fonts.b, 6.5, MUTED);
  const font = opts.mono ? ctx.fonts.mb : ctx.fonts.b;
  const f = fit(ctx, row.display, font, opts.size, w - 6);
  drawText(ctx, f.text, x, y + 8 + opts.size + 3, font, f.size, row.missing ? MUTED : INK);
}
function drawRoute(ctx, view, x, y, w) {
  drawText(ctx, "ROUTE", x, y + 7, ctx.fonts.b, 6.5, MUTED);
  const origin = view.fields.origin ? String(view.fields.origin.value) : "";
  const destination = view.fields.destination ? String(view.fields.destination.value) : "";
  const baseline = y + 8 + 14 + 3;
  if (!origin && !destination) {
    drawText(ctx, "\u2014", x, baseline, ctx.fonts.b, 14, MUTED);
    return;
  }
  const font = ctx.fonts.b;
  const o = pdfSafe(font, origin || "\u2014");
  const d = pdfSafe(font, destination || "\u2014");
  if (o.lossy || d.lossy) ctx.lossy = true;
  const avail = w - 6 - 34;
  const both = (sz, a, b) => font.widthOfTextAtSize(a, sz) + font.widthOfTextAtSize(b, sz);
  let size = 14;
  while (size > 8 && both(size, o.text, d.text) > avail) size -= 0.5;
  let ot = o.text;
  let dt = d.text;
  if (both(size, ot, dt) > avail) {
    const cut = (text2, max) => {
      let t = text2;
      while (t.length > 1 && font.widthOfTextAtSize(`${t}...`, size) > max) t = t.slice(0, -1);
      return `${t}...`;
    };
    const half = avail / 2;
    const ow0 = font.widthOfTextAtSize(ot, size);
    const dw0 = font.widthOfTextAtSize(dt, size);
    if (ow0 <= half) dt = cut(dt, avail - ow0);
    else if (dw0 <= half) ot = cut(ot, avail - dw0);
    else {
      ot = cut(ot, half);
      dt = cut(dt, half);
    }
    ctx.truncated = true;
  }
  const ow = font.widthOfTextAtSize(ot, size);
  const ay = baseline - size * 0.32;
  drawText(ctx, ot, x, baseline, font, size, INK);
  drawLine(ctx, x + ow + 8, ay, x + ow + 24, ay, NAVY, 1.3);
  drawLine(ctx, x + ow + 20, ay - 3.2, x + ow + 24, ay, NAVY, 1.3);
  drawLine(ctx, x + ow + 20, ay + 3.2, x + ow + 24, ay, NAVY, 1.3);
  drawText(ctx, dt, x + ow + 32, baseline, font, size, INK);
}
function engineLabel(engine) {
  return engine === "TEXT_LAYER" ? "teks PDF" : "OCR";
}
async function buildHhrTicketPdf(view, images, opts) {
  const hideFare = opts?.hideFare === true;
  const pdf = await PDFDocument.create();
  const page = pdf.addPage([PW, PH]);
  const fonts = {
    r: await pdf.embedFont(StandardFonts.Helvetica),
    b: await pdf.embedFont(StandardFonts.HelveticaBold),
    m: await pdf.embedFont(StandardFonts.Courier),
    mb: await pdf.embedFont(StandardFonts.CourierBold)
  };
  const ctx = { page, fonts, lossy: false, truncated: false };
  const row = (key) => view.rows.find((r) => r.key === key);
  const verified = view.status === "VERIFIED";
  drawRect(ctx, 0, 0, PW, 86, { fill: NAVY });
  const brand = fit(ctx, view.issuer.toUpperCase(), fonts.b, 19, 330, 11);
  drawText(ctx, brand.text, M, 38, fonts.b, brand.size, WHITE);
  drawText(ctx, "HARAMAIN HIGH SPEED RAILWAY  |  E-TICKET  |  SALINAN TAMPILAN TAMIMA", M, 55, fonts.r, 6.8, rgb(0.78, 0.85, 0.95));
  drawText(ctx, "E-TICKET", PW - M, 34, fonts.b, 16, WHITE, "right");
  drawText(ctx, view.ticketNumber ?? "-", PW - M, 52, fonts.mb, 10, WHITE, "right");
  drawText(ctx, `TAMIMA-HHR-${view.id}`, PW - M, 68, fonts.r, 7, rgb(0.78, 0.85, 0.95), "right");
  const chip = verified ? "VERIFIED" : view.status === "ARCHIVED" ? "ARCHIVED" : "REVIEW REQUIRED";
  const chipW = fonts.b.widthOfTextAtSize(chip, 8.5) + 16;
  const messageW = CW - chipW - 26;
  const messageLines = verified ? wrap(ctx, "Booking Code dan Nomor Tiket dikuatkan oleh QR asli atau data booking independen.", fonts.r, 7.5, messageW) : (() => {
    const reasons = view.issues.blocking.map((i) => `- ${i.message}`);
    const lines = reasons.flatMap((reason) => wrap(ctx, reason, fonts.r, 7.5, messageW));
    const capped = lines.slice(0, 6);
    if (lines.length > capped.length) capped.push(`... dan ${lines.length - capped.length} baris lain (lihat tampilan layar).`);
    return capped.length ? capped : [view.status === "ARCHIVED" ? "Tiket berada dalam arsip Tamima." : "Perlu ditinjau sebelum dipakai."];
  })();
  const stripY = 96;
  const stripH = Math.max(28, 14 + messageLines.length * 9.6);
  drawRect(ctx, 0, stripY, PW, stripH, { fill: verified ? rgb(0.91, 0.97, 0.93) : rgb(1, 0.96, 0.9) });
  drawRect(ctx, M, stripY + 7, chipW, 15, { fill: verified ? rgb(0.09, 0.51, 0.36) : rgb(0.71, 0.45, 0.14) });
  drawText(ctx, chip, M + chipW / 2, stripY + 17.5, fonts.b, 8.5, WHITE, "center");
  messageLines.forEach((line, i) => drawText(ctx, line, M + chipW + 12, stripY + 16 + i * 9.6, fonts.r, 7.5, verified ? rgb(0.09, 0.4, 0.3) : rgb(0.5, 0.3, 0.05)));
  const bodyY = stripY + stripH + 18;
  const LW = 318;
  const RX = M + LW + 16;
  const RW = PW - M - RX;
  let y = bodyY;
  const rule = (at) => drawLine(ctx, M, at, M + LW, at);
  cell(ctx, row("bookingCode"), M, y, LW, { size: 16, mono: true });
  y += 38;
  rule(y - 3);
  cell(ctx, row("ticketNumber"), M, y, LW, { size: 13, mono: true });
  y += 34;
  rule(y - 3);
  cell(ctx, row("passenger"), M, y, LW, { size: 12 });
  y += 34;
  rule(y - 3);
  cell(ctx, row("passport"), M, y, 190, { size: 11, mono: true });
  cell(ctx, row("class"), M + 190, y, LW - 190, { size: 11 });
  y += 34;
  rule(y - 3);
  drawRoute(ctx, view, M, y, LW);
  y += 38;
  rule(y - 3);
  const third = LW / 3;
  cell(ctx, row("date"), M, y, third, { size: 10.5 });
  cell(ctx, row("departure"), M + third, y, third, { size: 10.5 });
  cell(ctx, row("arrival"), M + third * 2, y, third, { size: 10.5 });
  y += 34;
  rule(y - 3);
  cell(ctx, row("train"), M, y, third, { size: 10.5 });
  cell(ctx, row("coach"), M + third, y, third, { size: 10.5 });
  cell(ctx, row("seat"), M + third * 2, y, third, { size: 10.5 });
  y += 34;
  const leftBottom = y;
  const uniqueImages = [];
  const seenImageKeys = /* @__PURE__ */ new Set();
  for (const img of images) {
    const k = (img.asset.payloadChecksum || img.asset.payload || img.asset.imageChecksum || String(img.asset.id)).trim();
    if (!seenImageKeys.has(k)) {
      seenImageKeys.add(k);
      uniqueImages.push(img);
    }
  }
  const shown = uniqueImages.slice(0, MAX_QR_IN_PDF);
  const [primary, ...extras] = shown;
  const S = Math.min(150, RW - 30);
  const captionLines = wrap(ctx, "Gambar QR asli dari dokumen sumber. Tidak dibuat ulang dan tidak diubah.", fonts.r, 6.5, RW - 20);
  let cardH = 24 + S + 12 + captionLines.length * 8 + 10 + 9 + 9 + 12;
  if (extras.length) cardH += 8 + 46 + 10;
  if (!primary) cardH = 24 + S + 12 + 40;
  drawRect(ctx, RX, bodyY - 4, RW, cardH, { border: LINE, borderWidth: 1 });
  drawText(ctx, "QR ASLI HHR", RX + RW / 2, bodyY + 10, fonts.b, 8, NAVY, "center");
  const qrTop = bodyY + 20;
  let cy = qrTop;
  if (primary) {
    const embedded = await pdf.embedPng(primary.bytes);
    const qx = RX + (RW - S) / 2;
    drawRect(ctx, qx - 2, qrTop - 2, S + 4, S + 4, { fill: WHITE, border: LINE, borderWidth: 0.6 });
    page.drawImage(embedded, { x: qx, y: top(qrTop) - S, width: S, height: S });
    cy = qrTop + S + 14;
    captionLines.forEach((line, i) => drawText(ctx, line, RX + RW / 2, cy + i * 8, fonts.r, 6.5, MUTED, "center"));
    cy += captionLines.length * 8 + 4;
    drawText(ctx, `sha256 ${(primary.asset.imageChecksum ?? "").slice(0, 16)}...`, RX + RW / 2, cy, fonts.m, 6.2, MUTED, "center");
    cy += 9;
    const src = fit(ctx, `${view.source.fileName ?? `dokumen #${view.source.documentId}`} - hal. ${view.source.page}`, fonts.r, 6.5, RW - 16, 5);
    drawText(ctx, src.text, RX + RW / 2, cy, fonts.r, src.size, MUTED, "center");
    cy += 9;
    const match = fit(ctx, QR_MATCH_LABEL[primary.asset.match], fonts.b, 6.3, RW - 16, 5);
    drawText(ctx, match.text, RX + RW / 2, cy, fonts.b, match.size, primary.asset.match === "PAGE" ? MUTED : rgb(0.09, 0.45, 0.33), "center");
    cy += 8;
    if (extras.length) {
      cy += 6;
      const small = 46;
      const gap = 8;
      const total = extras.length * small + (extras.length - 1) * gap;
      let ex = RX + (RW - total) / 2;
      for (const extra of extras) {
        const img = await pdf.embedPng(extra.bytes);
        page.drawImage(img, { x: ex, y: top(cy) - small, width: small, height: small });
        drawText(ctx, extra.asset.match === "PAGE" ? "hal. saja" : "tertaut", ex + small / 2, cy + small + 7, fonts.r, 5.5, MUTED, "center");
        ex += small + gap;
      }
    }
  } else {
    drawRect(ctx, RX + 12, qrTop, RW - 24, S, { border: MUTED, borderWidth: 0.8, dash: [3, 3] });
    const message = view.qr.state === "NOT_EXTRACTED" ? "QR belum diekstrak untuk halaman ini" : "Tidak ada QR pada dokumen sumber";
    wrap(ctx, message, fonts.b, 8, RW - 48).forEach((line, i, all) => drawText(ctx, line, RX + RW / 2, qrTop + S / 2 - (all.length - 1) * 11 / 2 + i * 11, fonts.b, 8, MUTED, "center"));
    wrap(ctx, "Tamima tidak membuat QR pengganti.", fonts.r, 6.8, RW - 40).forEach((line, i) => drawText(ctx, line, RX + RW / 2, qrTop + S / 2 + 24 + i * 9, fonts.r, 6.8, MUTED, "center"));
  }
  const rightBottom = bodyY - 4 + cardH;
  const fareY = Math.max(leftBottom, rightBottom) + 16;
  if (!hideFare) {
    const fw = CW / 3;
    drawRect(ctx, M, fareY, CW, 46, { border: LINE, borderWidth: 1 });
    drawRect(ctx, M + fw * 2, fareY, fw, 46, { fill: NAVY });
    const fare = (key, i, highlight) => {
      const r = row(key);
      const x = M + fw * i + 12;
      drawText(ctx, (r?.label ?? key).toUpperCase(), x, fareY + 14, fonts.b, 6.5, highlight ? rgb(0.78, 0.85, 0.95) : MUTED);
      const f = fit(ctx, r?.display ?? "\u2014", fonts.b, 14, fw - 24, 8);
      drawText(ctx, f.text, x, fareY + 34, fonts.b, f.size, highlight ? WHITE : r?.missing ? MUTED : INK);
    };
    fare("price", 0, false);
    fare("vat", 1, false);
    fare("total", 2, true);
  }
  const sourceY = hideFare ? fareY + 14 : fareY + 46 + 14;
  const sourceLine = `Sumber data: ${view.source.fileName ?? `dokumen #${view.source.documentId}`} - halaman ${view.source.page}/${view.source.pagesTotal} - dibaca dengan ${engineLabel(view.source.ocrEngine)}${view.source.ocrMeanConfidence !== null ? ` (rata-rata ${view.source.ocrMeanConfidence}%)` : ""}`;
  const sl = fit(ctx, sourceLine, fonts.r, 7, CW, 5.5);
  drawText(ctx, sl.text, M, sourceY, fonts.r, sl.size, MUTED);
  if (images.length > MAX_QR_IN_PDF) drawText(ctx, `${images.length - MAX_QR_IN_PDF} QR lain pada halaman ini tidak ditampilkan di PDF (lihat tampilan layar).`, M, sourceY + 11, fonts.r, 6.8, MUTED);
  const notes = [
    "Dokumen ini adalah salinan tampilan (presentation copy) yang dibuat Tamima dari tiket HHR. Data ditampilkan sebagaimana terbaca dari dokumen sumber; dokumen sumber tidak diubah.",
    "QR pada dokumen ini adalah gambar QR asli dari dokumen sumber (tidak dibuat ulang, isinya tidak diubah). Validitas perjalanan mengikuti tiket HHR asli."
  ];
  if (!verified) notes.push("STATUS: PERLU REVIEW - jangan dianggap terverifikasi sebelum alasan di bagian atas diselesaikan.");
  const generated = view.generatedAt.replace("T", " ").slice(0, 16);
  const probe = notes.flatMap((n2) => wrap(ctx, n2, fonts.r, 6.8, CW));
  const lossyNote = ctx.lossy ? wrap(ctx, "Catatan: sebagian karakter non-Latin tidak dapat ditampilkan pada PDF ini dan diganti '?'. Lihat tampilan layar untuk teks lengkap.", fonts.b, 6.8, CW) : [];
  const truncNote = ctx.truncated ? wrap(ctx, "Catatan: sebagian nilai terlalu panjang dan dipotong (...) pada PDF ini. Lihat tampilan layar untuk nilai lengkap.", fonts.b, 6.8, CW) : [];
  const footerLines = [...probe, ...lossyNote, ...truncNote];
  const footerTop = PH - M - 22 - footerLines.length * 8.6;
  drawLine(ctx, M, footerTop - 8, PW - M, footerTop - 8, LINE, 0.8);
  footerLines.forEach((line, i) => drawText(ctx, line, M, footerTop + i * 8.6 + 2, i >= probe.length ? fonts.b : fonts.r, 6.8, i >= probe.length ? rgb(0.6, 0.3, 0.05) : MUTED));
  drawText(ctx, `Dibuat ${generated} UTC - TAMIMA-HHR-${view.id} - Halaman 1/1`, PW - M, PH - M + 2, fonts.r, 6.5, MUTED, "right");
  pdf.setTitle(`Tamima HHR Ticket ${view.ticketNumber ?? view.id}`);
  pdf.setSubject(
    pdfSafe(
      fonts.r,
      `HHR ticket ${view.bookingCode ?? ""} - ${view.issuer || "Haramain High Speed Railway"} - presentation copy (original QR embedded unchanged)`
    ).text.trim()
  );
  pdf.setAuthor("TAMIMA Business Operations");
  pdf.setCreator("TAMIMA Business Operations");
  pdf.setProducer("TAMIMA HHR Ticket View");
  pdf.setCreationDate(new Date(view.generatedAt));
  return { bytes: await pdf.save(), lossy: ctx.lossy, truncated: ctx.truncated };
}

// src/server/api.ts
import { PDFDocument as PDFDocument2 } from "pdf-lib";

// src/lib/hhr-audit.ts
import { desc as desc5, eq as eq9, inArray as inArray6 } from "drizzle-orm";
var HHR_AUDIT_EVENTS = [
  "UPLOAD",
  "QR_EXTRACTION",
  "OCR_EXTRACTION",
  "RECONCILIATION",
  "MANUAL_REVIEW",
  "MANUAL_EDIT",
  "PRICE_UPDATE",
  "NEW_COMPANY_INITIALIZED",
  "BOOKING_CREATED",
  "PASSENGER_CREATED",
  "TICKET_CREATED",
  "PRINT",
  "PDF_EXPORT",
  "QR_SCAN",
  "GATE_RESULT",
  "ARCHIVE",
  "UNARCHIVE",
  "DELETE"
];
var HhrAuditInputError = class extends Error {
};
var MAX_SCAN_ROWS = 2e3;
function parseJson6(value, fallback) {
  try {
    return value ? JSON.parse(value) : fallback;
  } catch {
    return fallback;
  }
}
async function recordHhrAudit(input) {
  if (!HHR_AUDIT_EVENTS.includes(input.event)) throw new HhrAuditInputError("Jenis peristiwa audit tidak dikenal.");
  const actor = String(input.actor ?? "").trim().slice(0, 120);
  if (!actor) throw new HhrAuditInputError("Operator/petugas wajib dicatat.");
  const [row] = await db.insert(hhrAuditLog).values({
    event: input.event,
    actor,
    gate: input.gate ? String(input.gate).trim().slice(0, 120) : null,
    result: input.result ? String(input.result).trim().slice(0, 24) : null,
    detail: input.detail ? String(input.detail).trim().slice(0, 4e3) : null,
    entityType: input.entityType ? String(input.entityType).slice(0, 20) : null,
    entityId: input.entityId ?? null,
    bookingId: input.bookingId ?? null,
    passengerId: input.passengerId ?? null,
    ticketId: input.ticketId ?? null,
    sourceDocumentId: input.sourceDocumentId ?? null,
    bookingCode: input.bookingCode ? String(input.bookingCode).slice(0, 60) : null,
    ticketNumber: input.ticketNumber ? String(input.ticketNumber).slice(0, 60) : null,
    passengerName: input.passengerName ? String(input.passengerName).slice(0, 180) : null
  }).returning({ id: hhrAuditLog.id });
  return { id: row.id };
}
async function passengerNames(ids) {
  const list = [...ids];
  if (!list.length) return /* @__PURE__ */ new Map();
  const rows = await db.select({ id: hhrPassengers.id, name: hhrPassengers.fullName }).from(hhrPassengers).where(inArray6(hhrPassengers.id, list));
  return new Map(rows.map((r) => [r.id, r.name]));
}
function isoOf(value) {
  return typeof value === "string" ? value : value.toISOString();
}
var dayOf = (iso) => iso.slice(0, 10);
var hit = (value, needle) => !needle || (value ?? "").toLowerCase().includes(needle.trim().toLowerCase());
async function listHhrAudit(filters = {}) {
  const limit = Math.min(500, Math.max(1, Math.floor(Number(filters.limit) || 200)));
  const [auditRows, scanRows, reconRows] = await Promise.all([
    db.select().from(hhrAuditLog).orderBy(desc5(hhrAuditLog.id)).limit(MAX_SCAN_ROWS),
    db.select().from(hhrScanLog).orderBy(desc5(hhrScanLog.id)).limit(MAX_SCAN_ROWS),
    db.select({
      id: hhrReconciliationLog.id,
      event: hhrReconciliationLog.event,
      fromStatus: hhrReconciliationLog.fromStatus,
      toStatus: hhrReconciliationLog.toStatus,
      detail: hhrReconciliationLog.detail,
      createdAt: hhrReconciliationLog.createdAt,
      ticketId: hhrReconciliations.ticketId,
      bookingId: hhrReconciliations.hhrBookingId,
      passengerId: hhrReconciliations.passengerId,
      bookingCode: hhrReconciliations.bookingCode,
      ticketNumber: hhrReconciliations.ticketNumber
    }).from(hhrReconciliationLog).innerJoin(hhrReconciliations, eq9(hhrReconciliations.id, hhrReconciliationLog.reconciliationId)).orderBy(desc5(hhrReconciliationLog.id)).limit(MAX_SCAN_ROWS)
  ]);
  const names = await passengerNames(/* @__PURE__ */ new Set([
    ...scanRows.map((r) => r.passengerId).filter((v) => v !== null),
    ...reconRows.map((r) => r.passengerId).filter((v) => v !== null),
    ...auditRows.map((r) => r.passengerId).filter((v) => v !== null)
  ]));
  const entries = [];
  for (const row of auditRows) {
    entries.push({
      id: `audit-${row.id}`,
      event: row.event,
      timestamp: isoOf(row.createdAt),
      actor: row.actor,
      gate: row.gate,
      bookingCode: row.bookingCode,
      passengerName: row.passengerName ?? (row.passengerId ? names.get(row.passengerId) ?? null : null),
      ticketNumber: row.ticketNumber,
      result: row.result,
      detail: row.detail,
      source: "hhr_audit_log",
      sourceId: row.id
    });
  }
  for (const row of scanRows) {
    const shared = {
      timestamp: isoOf(row.scanAt),
      actor: row.scanner,
      gate: row.gate,
      bookingCode: row.bookingCode,
      passengerName: row.passengerId ? names.get(row.passengerId) ?? null : null,
      ticketNumber: row.ticketNumber,
      source: "hhr_scan_log",
      sourceId: row.id
    };
    entries.push({
      ...shared,
      id: `scan-${row.id}`,
      event: "QR_SCAN",
      result: row.matchedBy ?? null,
      detail: `Payload dipindai${row.matchedBy ? ` (cocok via ${row.matchedBy === "PAYLOAD" ? "isi payload" : row.matchedBy === "TICKET_NUMBER" ? "nomor tiket" : row.matchedBy.toLowerCase()})` : " \u2014 tidak terhubung ke tiket"}.`
    });
    entries.push({
      ...shared,
      id: `gate-${row.id}`,
      event: "GATE_RESULT",
      result: row.result,
      detail: `${parseJson6(row.detail, {}).message ?? "\u2014"}${row.duplicateOfScanId ? ` \xB7 duplikat dari pemindaian #${row.duplicateOfScanId}` : ""}`
    });
  }
  for (const row of reconRows) {
    entries.push({
      id: `recon-${row.id}`,
      event: "RECONCILIATION",
      timestamp: isoOf(row.createdAt),
      actor: "System (reconciliation)",
      gate: null,
      bookingCode: row.bookingCode,
      ticketNumber: row.ticketNumber,
      passengerName: row.passengerId ? names.get(row.passengerId) ?? null : null,
      result: row.toStatus ?? null,
      detail: row.event === "CREATED" ? "Tiket direkonsiliasi." : row.event === "STATUS_CHANGED" ? `Status ${row.fromStatus ?? "\u2014"} \u2192 ${row.toStatus ?? "\u2014"}.` : "Rincian isu berubah.",
      source: "hhr_reconciliation_log",
      sourceId: row.id
    });
  }
  entries.sort((a, b) => a.timestamp < b.timestamp ? 1 : a.timestamp > b.timestamp ? -1 : a.id < b.id ? 1 : -1);
  const filtered = entries.filter((e) => {
    if (filters.from && dayOf(e.timestamp) < filters.from) return false;
    if (filters.to && dayOf(e.timestamp) > filters.to) return false;
    if (filters.event && e.event !== filters.event) return false;
    if (filters.result && !hit(e.result, filters.result)) return false;
    if (!hit(e.bookingCode, filters.bookingCode)) return false;
    if (!hit(e.passengerName, filters.passengerName)) return false;
    if (!hit(e.ticketNumber, filters.ticketNumber)) return false;
    if (!hit(e.gate, filters.gate)) return false;
    if (!hit(e.actor, filters.actor)) return false;
    return true;
  });
  const distinct = (pick) => [...new Set(entries.map(pick).filter((v) => !!v))].sort((a, b) => a.localeCompare(b));
  return {
    entries: filtered.slice(0, limit),
    total: filtered.length,
    shown: Math.min(filtered.length, limit),
    truncated: filtered.length > limit,
    options: {
      events: distinct((e) => e.event),
      bookingCodes: distinct((e) => e.bookingCode),
      passengerNames: distinct((e) => e.passengerName),
      ticketNumbers: distinct((e) => e.ticketNumber),
      results: distinct((e) => e.result),
      gates: distinct((e) => e.gate),
      actors: distinct((e) => e.actor)
    }
  };
}

// src/server/api.ts
import { randomUUID } from "node:crypto";
var apiRouter = Router();
var CURRENCIES3 = ["SAR", "USD", "IDR"];
var TYPES = ["INVOICE", "VOUCHER", "CL", "RECEIPT", "LETTER", "OTHER"];
var PREFIX = {
  INVOICE: "INV",
  VOUCHER: "VCH",
  CL: "CL",
  RECEIPT: "KWT",
  LETTER: "LTR",
  OTHER: "DOC"
};
var day = () => (/* @__PURE__ */ new Date()).toISOString().slice(0, 10);
var safeFileName = (name) => String(name || "document").replace(/[\\/\r\n\0]/g, "_").slice(0, 255);
var parsePositiveInt = (value) => {
  const num = typeof value === "number" ? value : Number(String(value ?? "").trim());
  return Number.isInteger(num) && num > 0 ? num : null;
};
var MAX_UPLOAD_BYTES = 8 * 1024 * 1024;
var ALLOWED_OTHER_DOC_MIME = /* @__PURE__ */ new Set([
  "application/pdf",
  "image/png",
  "image/jpeg",
  "image/webp",
  "text/plain",
  "text/csv",
  "application/msword",
  "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  "application/vnd.ms-excel",
  "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
]);
var ALLOWED_HHR_IMPORT_MIME = /* @__PURE__ */ new Set([
  "application/pdf",
  "image/png",
  "image/jpeg",
  "image/webp"
]);
var ApiHttpError = class extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
};
var parseServiceDetails = (raw) => {
  if (!raw) return {};
  try {
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === "object" && !Array.isArray(parsed) ? parsed : {};
  } catch {
    return {};
  }
};
apiRouter.get("/health", async (_req, res) => {
  try {
    await db.execute(sql10`SELECT 1`);
    res.json({ ok: true });
  } catch (error) {
    console.error(error);
    res.status(500).json({ ok: false });
  }
});
apiRouter.get("/workspace", async (_req, res) => {
  try {
    const data = await getWorkspaceData();
    res.json(data);
  } catch (error) {
    console.error("Workspace error:", error);
    res.status(500).json({ error: "Unable to load workspace" });
  }
});
apiRouter.post("/bookings", async (req, res) => {
  try {
    await ensureSeed();
    const b = req.body;
    const clientId = Number(b.clientId);
    const vendorId = Number(b.vendorId);
    const sellRate = Number(b.sellRate);
    const costRate = Number(b.costRate);
    const service = b.service;
    const clientCurrency = CURRENCIES3.includes(b.clientCurrency) ? b.clientCurrency : CURRENCIES3.includes(b.currency) ? b.currency : null;
    const vendorCurrency = CURRENCIES3.includes(b.vendorCurrency) ? b.vendorCurrency : CURRENCIES3.includes(b.currency) ? b.currency : null;
    if (!b.description?.trim() || !isServiceKey(service) || !b.invoiceDate || !clientId || !vendorId || !clientCurrency || !vendorCurrency || !Number.isFinite(sellRate) || sellRate < 0 || !Number.isFinite(costRate) || costRate < 0) {
      return res.status(400).json({ error: "Complete all booking fields with valid values." });
    }
    const formula = SERVICE_FORMULAS[service];
    const quantities = {};
    for (const field of formula.quantityFields) {
      const value = Number(b.quantities?.[field.key]);
      if (!Number.isFinite(value) || value < field.min) {
        return res.status(400).json({ error: `Enter a valid ${field.label.toLowerCase()}.` });
      }
      quantities[field.key] = value;
    }
    const [[client], [vendor]] = await Promise.all([
      db.select().from(parties).where(eq10(parties.id, clientId)),
      db.select().from(parties).where(eq10(parties.id, vendorId))
    ]);
    if (client?.kind !== "client" || vendor?.kind !== "vendor") {
      return res.status(400).json({ error: "Select a valid client and vendor." });
    }
    let { sell, hpp } = formula.compute(quantities, sellRate, costRate);
    let hotelRoomItems;
    if (service === "Hotel" && Array.isArray(b.hotelRoomItems) && b.hotelRoomItems.length > 0) {
      hotelRoomItems = b.hotelRoomItems.map((item) => ({
        roomType: String(item.roomType || "Room").trim().slice(0, 40),
        rooms: Math.max(0, Math.floor(Number(item.rooms) || 0)),
        sellRate: Math.max(0, Number(item.sellRate) || 0),
        costRate: Math.max(0, Number(item.costRate) || 0),
        nights: Number(item.nights) > 0 ? Math.floor(Number(item.nights)) : Math.floor(Number(quantities.nights) || 1)
      })).filter((item) => item.rooms > 0);
      if (hotelRoomItems.length > 0) {
        const computed = computeHotelRoomItems(hotelRoomItems, quantities.nights || 1);
        sell = computed.sell;
        hpp = computed.hpp;
        quantities.rooms = computed.totalRooms;
      }
    }
    let laComponents;
    let antiDoubleBookingStatus = "VERIFIED_SAFE";
    let conflictNotes = [];
    if (service === "LA B2B" && Array.isArray(b.laComponents) && b.laComponents.length > 0) {
      laComponents = b.laComponents.map((item, idx) => {
        const qty = Math.max(0, Number(item.quantity) || 0);
        const daysOrNights = Number(item.daysOrNights) > 0 ? Number(item.daysOrNights) : 1;
        const sRate = Math.max(0, Number(item.sellRate) || 0);
        const cRate = Math.max(0, Number(item.costRate) || 0);
        const subSell = Number((qty * daysOrNights * sRate).toFixed(2));
        const subCost = Number((qty * daysOrNights * cRate).toFixed(2));
        return {
          id: String(item.id || `lac-${idx + 1}`),
          type: typeof item.type === "string" && item.type ? item.type : "other",
          name: String(item.name || "Komponen LA").trim().slice(0, 150),
          vendorId: item.vendorId ? Number(item.vendorId) : null,
          vendorName: item.vendorName ? String(item.vendorName).slice(0, 100) : void 0,
          confirmationCode: item.confirmationCode ? String(item.confirmationCode).trim().slice(0, 80) : void 0,
          startDate: item.startDate ? String(item.startDate).slice(0, 20) : void 0,
          endDate: item.endDate ? String(item.endDate).slice(0, 20) : void 0,
          quantity: qty,
          unit: String(item.unit || "unit").slice(0, 30),
          daysOrNights,
          sellRate: sRate,
          costRate: cRate,
          subtotalSell: subSell,
          subtotalCost: subCost,
          roomType: item.roomType ? String(item.roomType).slice(0, 50) : void 0,
          route: item.route ? String(item.route).slice(0, 100) : void 0,
          notes: item.notes ? String(item.notes).slice(0, 200) : void 0
        };
      });
      if (laComponents.length > 0) {
        const allActiveBookings = await db.select({
          id: bookings.id,
          reference: bookings.reference,
          service: bookings.service,
          invoiceDate: bookings.invoiceDate,
          serviceDetails: bookings.serviceDetails,
          description: bookings.description,
          status: bookings.status
        }).from(bookings);
        const conflicts = detectLaDoubleBookings(laComponents, allActiveBookings);
        if (conflicts.length > 0) {
          antiDoubleBookingStatus = "POTENTIAL_CONFLICT";
          conflictNotes = conflicts.map((c) => `[${c.componentName}] ${c.message}`);
          if (b.strictAntiDoubleBook === true) {
            return res.status(409).json({
              error: `Terdeteksi potensi double booking pada ${conflicts.length} komponen: ${conflicts[0].message}`,
              conflicts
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
      return res.status(400).json({ error: "Calculated sell amount must be greater than zero." });
    }
    const startDate = typeof b.startDate === "string" && b.startDate.trim() ? b.startDate.trim().slice(0, 10) : "";
    const endDate = typeof b.endDate === "string" && b.endDate.trim() ? b.endDate.trim().slice(0, 10) : "";
    if (startDate && !/^\d{4}-\d{2}-\d{2}$/.test(startDate)) {
      return res.status(400).json({ error: "Format Start Date tidak valid (YYYY-MM-DD)." });
    }
    if (endDate && !/^\d{4}-\d{2}-\d{2}$/.test(endDate)) {
      return res.status(400).json({ error: "Format End Date tidak valid (YYYY-MM-DD)." });
    }
    if (startDate && endDate && endDate < startDate) {
      return res.status(400).json({ error: "End Date tidak boleh lebih awal dari Start Date." });
    }
    const startEta = typeof b.startEta === "string" ? b.startEta.trim().slice(0, 120) : "";
    const endEtd = typeof b.endEtd === "string" ? b.endEtd.trim().slice(0, 120) : "";
    const details = {
      quantities,
      sellRate,
      costRate,
      sellCurrency: clientCurrency,
      costCurrency: vendorCurrency,
      ...startDate ? { startDate } : {},
      ...endDate ? { endDate } : {},
      ...startEta ? { startEta } : {},
      ...endEtd ? { endEtd } : {}
    };
    if (service === "Visa") {
      const settings = await getSettings();
      const visaProduct = String(b.visaProduct || "").trim().slice(0, 60);
      if (!visaProduct || !settings.visaProducts.includes(visaProduct)) {
        return res.status(400).json({ error: "Choose a valid visa product." });
      }
      details.visaProduct = visaProduct;
      if (visaProduct === "Visa + Armada") {
        const fullGroup = Math.floor(Number(b.fullGroup));
        const chargeSeat = Number(b.chargeSeat);
        const hppVisaOnly = Number(b.hppVisaOnly);
        const pax = quantities.pax || 0;
        if (!Number.isFinite(fullGroup) || fullGroup < 1 || fullGroup > 500) {
          return res.status(400).json({ error: "Full group must be 1\u2013500 pax." });
        }
        if (!Number.isFinite(chargeSeat) || chargeSeat < 0) {
          return res.status(400).json({ error: "Enter a valid charge seat amount." });
        }
        if (!Number.isFinite(hppVisaOnly) || hppVisaOnly < 0) {
          return res.status(400).json({ error: "Enter a valid HPP Visa Only rate." });
        }
        if (pax > fullGroup) {
          return res.status(400).json({ error: `Actual pax (${pax}) exceeds full group (${fullGroup}).` });
        }
        details.fullGroup = fullGroup;
        details.chargeSeat = chargeSeat;
        details.hppVisaOnly = hppVisaOnly;
        details.hppPerPax = Math.round(visaArmadaPerPax(fullGroup, pax, chargeSeat, hppVisaOnly) * 100) / 100;
        details.hppCurrency = "USD";
      }
    } else if (service === "Hotel") {
      const hotelName = String(b.hotelName || "").trim().slice(0, 180);
      const hotelCity = String(b.hotelCity || "").trim().slice(0, 100);
      const roomTypes = Array.isArray(b.roomTypes) ? b.roomTypes.map((t) => String(t || "").trim().slice(0, 40)).filter(Boolean) : hotelRoomItems ? hotelRoomItems.map((i) => i.roomType) : [];
      const multiRoomType = String(
        b.multiRoomType || (hotelRoomItems && hotelRoomItems.length > 0 ? hotelRoomItems.map((i) => `${i.rooms} ${i.roomType}`).join(", ") : roomTypes.join(", "))
      ).trim().slice(0, 180);
      if (hotelName) details.hotelName = hotelName;
      if (hotelCity) details.hotelCity = hotelCity;
      if (roomTypes.length) details.roomTypes = roomTypes;
      if (multiRoomType) details.multiRoomType = multiRoomType;
      if (hotelRoomItems && hotelRoomItems.length > 0) {
        details.hotelRoomItems = hotelRoomItems;
      }
    } else if (service === "Ticket") {
      const fallbackRoute = [startEta, endEtd].filter(Boolean).join(" - ");
      const route = String(b.route || b.flightRoute || fallbackRoute).trim().slice(0, 180);
      const airline = String(b.airline || "").trim().slice(0, 100);
      if (route) details.route = route;
      if (airline) details.airline = airline;
    } else if (service === "Vehicle") {
      const fallbackRoute = [startEta, endEtd].filter(Boolean).join(" \u2192 ");
      const armadaRoute = String(b.armadaRoute || b.route || fallbackRoute).trim().slice(0, 180);
      const vehicleType = String(b.vehicleType || "").trim().slice(0, 100);
      if (armadaRoute) details.armadaRoute = armadaRoute;
      if (vehicleType) details.vehicleType = vehicleType;
    } else if (service === "LA B2B") {
      details.isLaB2B = true;
      details.packageType = "LA_B2B_PACKAGE";
      details.packageName = String(b.packageName || b.description || "Paket LA B2B").trim().slice(0, 180);
      details.paxTotal = quantities.pax || 1;
      details.daysTotal = quantities.days || 1;
      if (laComponents && laComponents.length > 0) {
        details.laComponents = laComponents;
        details.componentSellTotal = sell;
        details.componentCostTotal = hpp;
        details.calculationDiscrepancy = 0;
        details.antiDoubleBookingStatus = antiDoubleBookingStatus;
        if (conflictNotes.length > 0) {
          details.conflictNotes = conflictNotes;
        }
      }
    }
    const manualRate = Number(b.manualExchangeRate) > 0 ? Number(b.manualExchangeRate) : getDefaultManualRate(clientCurrency);
    let paymentTenor;
    if (b.paymentTenor && typeof b.paymentTenor === "object" && Array.isArray(b.paymentTenor.milestones) && b.paymentTenor.milestones.length > 0) {
      paymentTenor = {
        tenorType: b.paymentTenor.tenorType || "CUSTOM",
        tenorCount: b.paymentTenor.milestones.length,
        manualExchangeRate: manualRate,
        originalCurrency: clientCurrency,
        totalSellOriginal: sell,
        totalSellIdr: Math.round(sell * manualRate),
        milestones: b.paymentTenor.milestones.map((m, idx) => ({
          termin: Number(m.termin) || idx + 1,
          name: String(m.name || `Termin ${idx + 1}`).trim().slice(0, 80),
          dueDate: String(m.dueDate || b.invoiceDate).slice(0, 10),
          percentage: Number(m.percentage) || 0,
          amountOriginal: Number(m.amountOriginal) || 0,
          manualRate,
          amountBaseIdr: Math.round((Number(m.amountOriginal) || 0) * manualRate),
          notes: m.notes ? String(m.notes).slice(0, 200) : void 0
        })),
        notes: b.paymentTenor.notes ? String(b.paymentTenor.notes).slice(0, 300) : void 0
      };
    } else {
      const tenorType = b.tenorType || "3_TERMIN";
      paymentTenor = computeTenorSchedule(sell, manualRate, clientCurrency, tenorType, b.invoiceDate);
    }
    details.manualExchangeRate = manualRate;
    details.paymentTenor = paymentTenor;
    const reference = `BK-${(/* @__PURE__ */ new Date()).getFullYear()}-${randomUUID().slice(0, 6).toUpperCase()}`;
    const [booking] = await db.insert(bookings).values({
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
      status: "Confirmed"
    }).returning();
    res.status(201).json({ booking });
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: "Unable to create booking." });
  }
});
apiRouter.post("/bookings/check-conflicts", async (req, res) => {
  try {
    const { components, bookingId } = req.body || {};
    if (!Array.isArray(components) || components.length === 0) {
      return res.json({ conflicts: [] });
    }
    let parsedBookingId;
    if (bookingId !== void 0 && bookingId !== null && bookingId !== "") {
      const validId = parsePositiveInt(bookingId);
      if (!validId) return res.status(400).json({ error: "Invalid booking ID." });
      parsedBookingId = validId;
    }
    const allBookings = await db.select({
      id: bookings.id,
      reference: bookings.reference,
      service: bookings.service,
      invoiceDate: bookings.invoiceDate,
      serviceDetails: bookings.serviceDetails,
      description: bookings.description,
      status: bookings.status
    }).from(bookings);
    const conflicts = detectLaDoubleBookings(components, allBookings, parsedBookingId);
    res.json({ conflicts });
  } catch (err) {
    console.error("Check conflicts error:", err);
    res.status(500).json({ error: "Conflict check failed." });
  }
});
apiRouter.get("/bookings/master-export", async (req, res) => {
  try {
    await ensureSeed();
    const formatRaw = String(req.query.format || "xlsx").trim().toLowerCase();
    const format = formatRaw === "csv" ? "csv" : "xlsx";
    const modeRaw = String(req.query.mode || "data").trim().toLowerCase();
    const mode = modeRaw === "template" ? "template" : "data";
    const [allBookings, allPayments, allParties, allAccounts] = await Promise.all([
      db.select().from(bookings).orderBy(desc6(bookings.id)),
      db.select().from(payments).orderBy(desc6(payments.id)),
      db.select().from(parties).orderBy(parties.name),
      db.select().from(accounts).orderBy(accounts.id)
    ]);
    const file = await buildMasterBookingExportFile({
      format,
      mode,
      bookings: allBookings,
      payments: allPayments,
      parties: allParties,
      accounts: allAccounts
    });
    res.setHeader("Content-Type", file.mimeType);
    res.setHeader("Content-Disposition", `attachment; filename="${safeFileName(file.filename)}"`);
    res.setHeader("Cache-Control", "no-store");
    res.send(file.buffer);
  } catch (error) {
    console.error("Master booking export error:", error);
    res.status(500).json({ error: "Gagal membuat file export master booking." });
  }
});
var MAX_MASTER_UPLOAD_BYTES = 10 * 1024 * 1024;
var MasterImportValidationError = class extends Error {
  constructor(status, message, plan) {
    super(message);
    this.status = status;
    this.plan = plan;
  }
};
async function parseMasterImportRequest(body) {
  const fileName = safeFileName(body?.fileName || "");
  const lower = fileName.toLowerCase();
  if (!fileName || !lower.endsWith(".xlsx") && !lower.endsWith(".csv") && !lower.endsWith(".txt") && !lower.endsWith(".json")) {
    throw new MasterImportValidationError(
      400,
      "Format file tidak didukung. Gunakan file .xlsx, .csv, atau .json hasil export/template."
    );
  }
  const rawData = typeof body?.fileDataBase64 === "string" ? body.fileDataBase64.trim() : "";
  if (!rawData) {
    throw new MasterImportValidationError(400, "Konten file upload tidak boleh kosong.");
  }
  const commaIdx = rawData.indexOf(",");
  const base64Clean = rawData.startsWith("data:") && commaIdx >= 0 ? rawData.slice(commaIdx + 1) : rawData;
  const buffer = Buffer.from(base64Clean, "base64");
  if (buffer.length === 0) {
    throw new MasterImportValidationError(400, "File upload kosong atau tidak valid.");
  }
  if (buffer.length > MAX_MASTER_UPLOAD_BYTES) {
    throw new MasterImportValidationError(400, "Ukuran file melebihi batas maksimal 10 MB.");
  }
  const optRaw = body?.options && typeof body.options === "object" ? body.options : {};
  const defaultAccountId = parsePositiveInt(optRaw.defaultAccountId) ?? void 0;
  const defaultCashDate = typeof optRaw.defaultCashDate === "string" && /^\d{4}-\d{2}-\d{2}$/.test(optRaw.defaultCashDate.trim()) ? optRaw.defaultCashDate.trim() : day();
  const options = {
    autoCreateParties: optRaw.autoCreateParties !== false,
    autoReconcileRounding: optRaw.autoReconcileRounding !== false,
    capToRemaining: optRaw.capToRemaining !== false,
    defaultAccountId,
    defaultCashDate
  };
  let parsed;
  try {
    parsed = await parseMasterUploadBuffer({
      fileName,
      buffer,
      fallbackDate: defaultCashDate
    });
  } catch (err) {
    throw new MasterImportValidationError(
      400,
      `File tidak dapat dibaca (${err instanceof Error ? err.message : "format korup"}).`
    );
  }
  return { fileName, parsed, options };
}
apiRouter.post("/bookings/master-import/preview", async (req, res) => {
  try {
    await ensureSeed();
    const { parsed, options } = await parseMasterImportRequest(req.body || {});
    const [allBookings, allPayments, allParties, allAccounts] = await Promise.all([
      db.select().from(bookings),
      db.select().from(payments),
      db.select().from(parties),
      db.select().from(accounts)
    ]);
    const plan = planMasterBookingImport({
      parsed,
      existingBookings: allBookings,
      existingPayments: allPayments,
      existingParties: allParties,
      existingAccounts: allAccounts,
      options
    });
    res.json({ ok: true, plan });
  } catch (error) {
    if (error instanceof MasterImportValidationError) {
      return res.status(error.status).json({ error: error.message, plan: error.plan });
    }
    console.error("Master booking import preview error:", error);
    res.status(500).json({ error: "Gagal memproses pratinjau file master booking." });
  }
});
apiRouter.post("/bookings/master-import", async (req, res) => {
  try {
    await ensureSeed();
    const { parsed, options } = await parseMasterImportRequest(req.body || {});
    const result = await db.transaction(async (tx) => {
      await tx.execute(sql10`SELECT pg_advisory_xact_lock(7309, 1)`);
      const [allBookings, allPayments, allParties, allAccounts] = await Promise.all([
        tx.select().from(bookings),
        tx.select().from(payments),
        tx.select().from(parties),
        tx.select().from(accounts)
      ]);
      const plan = planMasterBookingImport({
        parsed,
        existingBookings: allBookings,
        existingPayments: allPayments,
        existingParties: allParties,
        existingAccounts: allAccounts,
        options
      });
      if (plan.errors.length > 0) {
        throw new MasterImportValidationError(400, plan.errors[0], plan);
      }
      if (!plan.reportReconciliation.isBalanced) {
        throw new MasterImportValidationError(
          409,
          "Rekonsiliasi persamaan kas akhir tidak seimbang (selisih \u2260 0). Import dibatalkan demi keamanan laporan.",
          plan
        );
      }
      const tempPartyIdMap = /* @__PURE__ */ new Map();
      for (const np of plan.newParties) {
        const code = `IMP-${randomUUID().slice(0, 6).toUpperCase()}`;
        const [insertedParty] = await tx.insert(parties).values({
          name: np.name,
          kind: np.kind,
          code,
          status: "Active",
          paymentTerms: 30,
          preferredCurrency: np.preferredCurrency || "SAR"
        }).returning({ id: parties.id });
        tempPartyIdMap.set(np.tempKey, insertedParty.id);
      }
      const createdBookingIdByRef = /* @__PURE__ */ new Map();
      let createdBookingsCount = 0;
      for (const ba of plan.bookingActions) {
        if (ba.action !== "CREATE_NEW" || !ba.payload) continue;
        const resolvedClientId = ba.payload.clientId ?? (ba.payload.clientTempKey ? tempPartyIdMap.get(ba.payload.clientTempKey) ?? null : null);
        const resolvedVendorId = ba.payload.vendorId ?? (ba.payload.vendorTempKey ? tempPartyIdMap.get(ba.payload.vendorTempKey) ?? null : null);
        const [insertedBooking] = await tx.insert(bookings).values({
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
          status: ba.payload.status
        }).returning({ id: bookings.id, reference: bookings.reference });
        createdBookingIdByRef.set(insertedBooking.reference.toUpperCase(), insertedBooking.id);
        createdBookingsCount++;
      }
      let createdPaymentsCount = 0;
      for (const pa of plan.paymentActions) {
        if (pa.action !== "INSERT_NEW" || !pa.payload) continue;
        const resolvedBookingId = pa.payload.bookingId ?? createdBookingIdByRef.get(pa.payload.bookingReference.toUpperCase()) ?? null;
        const resolvedPartyId = pa.payload.partyId ?? (pa.payload.partyTempKey ? tempPartyIdMap.get(pa.payload.partyTempKey) ?? null : null);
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
          notes: pa.payload.notes
        });
        createdPaymentsCount++;
      }
      return {
        ok: true,
        createdPartiesCount: plan.newParties.length,
        createdBookingsCount,
        createdPaymentsCount,
        skippedBookingsCount: plan.summary.skippedExistingBookingsCount,
        skippedPaymentsCount: plan.summary.skippedExistingPaymentsCount,
        plan
      };
    });
    res.status(201).json(result);
  } catch (error) {
    if (error instanceof MasterImportValidationError) {
      return res.status(error.status).json({ error: error.message, plan: error.plan });
    }
    console.error("Master booking import commit error:", error);
    res.status(500).json({ error: "Gagal menyimpan import master booking." });
  }
});
apiRouter.post("/bookings/:id/tenor", async (req, res) => {
  try {
    const id = parsePositiveInt(req.params.id);
    if (!id) {
      return res.status(400).json({ error: "Invalid booking ID." });
    }
    const [booking] = await db.select().from(bookings).where(eq10(bookings.id, id));
    if (!booking) {
      return res.status(404).json({ error: "Booking not found." });
    }
    const b = req.body || {};
    let details = {
      quantities: {},
      sellRate: 0,
      costRate: 0
    };
    if (booking.serviceDetails) {
      try {
        details = JSON.parse(booking.serviceDetails);
      } catch {
      }
    }
    const sell = Number(booking.sell) || 0;
    const cur = booking.clientCurrency || booking.currency || "SAR";
    const manualRate = Number(b.manualExchangeRate) > 0 ? Number(b.manualExchangeRate) : details.manualExchangeRate || getDefaultManualRate(cur);
    let paymentTenor;
    if (b.paymentTenor && typeof b.paymentTenor === "object" && Array.isArray(b.paymentTenor.milestones) && b.paymentTenor.milestones.length > 0) {
      paymentTenor = {
        tenorType: b.paymentTenor.tenorType || "CUSTOM",
        tenorCount: b.paymentTenor.milestones.length,
        manualExchangeRate: manualRate,
        originalCurrency: cur,
        totalSellOriginal: sell,
        totalSellIdr: Math.round(sell * manualRate),
        milestones: b.paymentTenor.milestones.map((m, idx) => ({
          termin: Number(m.termin) || idx + 1,
          name: String(m.name || `Termin ${idx + 1}`).trim().slice(0, 80),
          dueDate: String(m.dueDate || booking.invoiceDate).slice(0, 10),
          percentage: Number(m.percentage) || 0,
          amountOriginal: Number(m.amountOriginal) || 0,
          manualRate,
          amountBaseIdr: Math.round((Number(m.amountOriginal) || 0) * manualRate),
          notes: m.notes ? String(m.notes).slice(0, 200) : void 0
        })),
        notes: b.paymentTenor.notes ? String(b.paymentTenor.notes).slice(0, 300) : void 0
      };
    } else {
      const tenorType = b.tenorType || "3_TERMIN";
      paymentTenor = computeTenorSchedule(sell, manualRate, cur, tenorType, booking.invoiceDate);
    }
    details.manualExchangeRate = manualRate;
    details.paymentTenor = paymentTenor;
    const [updated] = await db.update(bookings).set({ serviceDetails: JSON.stringify(details) }).where(eq10(bookings.id, id)).returning();
    res.json({ ok: true, booking: updated });
  } catch (error) {
    console.error("Update booking tenor error:", error);
    res.status(500).json({ error: "Gagal memperbarui payment tenor booking." });
  }
});
var ALLOWED_BOOKING_STATUSES = /* @__PURE__ */ new Set([
  "Confirmed",
  "Pending",
  "In progress",
  "Completed",
  "Cancelled",
  "Expired",
  "Archived"
]);
apiRouter.post("/bookings/batch-edit", async (req, res) => {
  try {
    const body = req.body || {};
    const bookingIds = Array.isArray(body.bookingIds) ? Array.from(new Set(body.bookingIds.map(Number).filter((n2) => Number.isInteger(n2) && n2 > 0))) : [];
    if (!bookingIds.length) {
      return res.status(400).json({ error: "Pilih minimal 1 booking untuk diedit." });
    }
    if (bookingIds.length > 50) {
      return res.status(400).json({ error: "Maksimal 50 booking per operasi edit massal." });
    }
    const updates = body.updates && typeof body.updates === "object" ? body.updates : body;
    const setData = {};
    if (updates.status !== void 0 && updates.status !== "") {
      const nextStatus = String(updates.status).trim();
      if (!ALLOWED_BOOKING_STATUSES.has(nextStatus)) {
        return res.status(400).json({ error: "Status booking tidak valid." });
      }
      setData.status = nextStatus;
    }
    if (updates.invoiceDate !== void 0 && updates.invoiceDate !== "") {
      const nextDate = String(updates.invoiceDate).trim();
      if (!/^\d{4}-\d{2}-\d{2}$/.test(nextDate)) {
        return res.status(400).json({ error: "Format tanggal booking tidak valid (YYYY-MM-DD)." });
      }
      setData.invoiceDate = nextDate;
    }
    if (updates.clientId !== void 0 && updates.clientId !== "" && updates.clientId !== null) {
      const cid = parsePositiveInt(updates.clientId);
      if (!cid) return res.status(400).json({ error: "Client ID tidak valid." });
      const [client] = await db.select({ id: parties.id, kind: parties.kind }).from(parties).where(eq10(parties.id, cid));
      if (client?.kind !== "client") {
        return res.status(400).json({ error: "Client yang dipilih tidak valid." });
      }
      setData.clientId = cid;
    }
    if (updates.vendorId !== void 0 && updates.vendorId !== "" && updates.vendorId !== null) {
      const vid = parsePositiveInt(updates.vendorId);
      if (!vid) return res.status(400).json({ error: "Vendor ID tidak valid." });
      const [vendor] = await db.select({ id: parties.id, kind: parties.kind }).from(parties).where(eq10(parties.id, vid));
      if (vendor?.kind !== "vendor") {
        return res.status(400).json({ error: "Vendor yang dipilih tidak valid." });
      }
      setData.vendorId = vid;
    }
    if (updates.description !== void 0 && String(updates.description).trim() !== "") {
      setData.description = String(updates.description).trim().slice(0, 240);
    }
    if (Object.keys(setData).length === 0) {
      return res.status(400).json({ error: "Isi minimal satu kolom perubahan untuk diterapkan." });
    }
    const updatedRows = await db.transaction(async (tx) => {
      const existing = await tx.select({ id: bookings.id }).from(bookings).where(inArray7(bookings.id, bookingIds));
      const foundIds = new Set(existing.map((r) => r.id));
      const missing = bookingIds.filter((id) => !foundIds.has(id));
      if (missing.length > 0) {
        throw new ApiHttpError(404, `Booking #${missing[0]} tidak ditemukan.`);
      }
      return tx.update(bookings).set(setData).where(inArray7(bookings.id, bookingIds)).returning();
    });
    res.json({ ok: true, count: updatedRows.length, bookings: updatedRows });
  } catch (error) {
    if (error instanceof ApiHttpError) return res.status(error.status).json({ error: error.message });
    console.error("Batch edit bookings error:", error);
    res.status(500).json({ error: "Gagal memperbarui booking secara massal." });
  }
});
apiRouter.post("/bookings/batch-archive", async (req, res) => {
  try {
    const body = req.body || {};
    const bookingIds = Array.isArray(body.bookingIds) ? Array.from(new Set(body.bookingIds.map(Number).filter((n2) => Number.isInteger(n2) && n2 > 0))) : [];
    if (!bookingIds.length) {
      return res.status(400).json({ error: "Pilih minimal 1 booking untuk diarsipkan/dipulihkan." });
    }
    if (bookingIds.length > 50) {
      return res.status(400).json({ error: "Maksimal 50 booking per operasi arsip." });
    }
    if (typeof body.archived !== "boolean") {
      return res.status(400).json({ error: "Parameter archived harus boolean." });
    }
    const archived = body.archived;
    const updatedRows = await db.transaction(async (tx) => {
      const existing = await tx.select().from(bookings).where(inArray7(bookings.id, bookingIds));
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
          if (row.status !== "Archived") {
            details.archivedFromStatus = row.status || "Confirmed";
          }
          nextStatus = "Archived";
        } else {
          const prev = typeof details.archivedFromStatus === "string" && ALLOWED_BOOKING_STATUSES.has(details.archivedFromStatus) && details.archivedFromStatus !== "Archived" ? details.archivedFromStatus : "Confirmed";
          delete details.archivedFromStatus;
          nextStatus = prev;
        }
        const [updated] = await tx.update(bookings).set({
          status: nextStatus,
          serviceDetails: Object.keys(details).length > 0 ? JSON.stringify(details) : null
        }).where(eq10(bookings.id, row.id)).returning();
        if (updated) results.push(updated);
      }
      return results;
    });
    res.json({ ok: true, archived, count: updatedRows.length, bookings: updatedRows });
  } catch (error) {
    if (error instanceof ApiHttpError) return res.status(error.status).json({ error: error.message });
    console.error("Batch archive bookings error:", error);
    res.status(500).json({ error: "Gagal memproses arsip booking." });
  }
});
apiRouter.post("/bookings/batch-delete", async (req, res) => {
  try {
    const body = req.body || {};
    const bookingIds = Array.isArray(body.bookingIds) ? Array.from(new Set(body.bookingIds.map(Number).filter((n2) => Number.isInteger(n2) && n2 > 0))) : [];
    if (!bookingIds.length) {
      return res.status(400).json({ error: "Pilih minimal 1 booking untuk dihapus." });
    }
    if (bookingIds.length > 50) {
      return res.status(400).json({ error: "Maksimal 50 booking per operasi hapus." });
    }
    const deletedIds = await db.transaction(async (tx) => {
      const existing = await tx.select({ id: bookings.id, reference: bookings.reference }).from(bookings).where(inArray7(bookings.id, bookingIds));
      const foundIds = new Set(existing.map((r) => r.id));
      const missing = bookingIds.filter((id) => !foundIds.has(id));
      if (missing.length > 0) {
        throw new ApiHttpError(404, `Booking #${missing[0]} tidak ditemukan.`);
      }
      const [linkedPayments, linkedDocs, linkedHhr] = await Promise.all([
        tx.select({ bookingId: payments.bookingId }).from(payments).where(inArray7(payments.bookingId, bookingIds)),
        tx.select({ bookingId: documents.bookingId }).from(documents).where(inArray7(documents.bookingId, bookingIds)),
        tx.select({ bookingId: hhrBookings.bookingId }).from(hhrBookings).where(inArray7(hhrBookings.bookingId, bookingIds))
      ]);
      const blockedSet = /* @__PURE__ */ new Set();
      for (const p of linkedPayments) if (p.bookingId) blockedSet.add(p.bookingId);
      for (const d of linkedDocs) if (d.bookingId) blockedSet.add(d.bookingId);
      for (const h of linkedHhr) if (h.bookingId) blockedSet.add(h.bookingId);
      if (blockedSet.size > 0) {
        const refs = existing.filter((b) => blockedSet.has(b.id)).map((b) => b.reference).slice(0, 5).join(", ");
        throw new ApiHttpError(
          409,
          `Booking ${refs} memiliki data pembayaran, dokumen, atau tautan HHR terkait sehingga tidak dapat dihapus. Gunakan fitur Arsipkan.`
        );
      }
      await tx.delete(bookings).where(inArray7(bookings.id, bookingIds));
      return bookingIds;
    });
    res.json({ ok: true, count: deletedIds.length, deletedIds });
  } catch (error) {
    if (error instanceof ApiHttpError) return res.status(error.status).json({ error: error.message });
    console.error("Batch delete bookings error:", error);
    res.status(500).json({ error: "Gagal menghapus booking terpilih." });
  }
});
var APPROVALS = ["PENDING_APPROVAL", "APPROVED", "SENT_TO_VENDOR"];
apiRouter.post("/payments", async (req, res) => {
  try {
    await ensureSeed();
    const body = req.body || {};
    const direction = body.direction;
    const amount = Number(body.amount);
    const rate = Number(body.actualRate);
    const partyId = parsePositiveInt(body.partyId);
    const bookingId = parsePositiveInt(body.bookingId);
    const accountId = parsePositiveInt(body.accountId);
    const date2 = String(body.transactionDate || "");
    const currency = String(body.currency || "").toUpperCase();
    if (!["in", "out"].includes(direction) || !/^\d{4}-\d{2}-\d{2}$/.test(date2) || !Number.isFinite(amount) || amount <= 0 || !Number.isFinite(rate) || rate <= 0 || !["IDR", "SAR", "USD"].includes(currency) || !String(body.description || "").trim() || !accountId || !partyId || !bookingId) {
      return res.status(400).json({ error: "Please complete all required payment fields with valid values." });
    }
    if (currency === "IDR" && rate !== 1) {
      return res.status(400).json({ error: "IDR payments must use an actual rate of 1." });
    }
    const approvalStatus = APPROVALS.includes(body.approvalStatus) ? body.approvalStatus : "APPROVED";
    const attachmentData = body.attachmentData ? String(body.attachmentData) : null;
    if (attachmentData && (attachmentData.length > 3e6 || !/^data:(application\/pdf|image\/(png|jpeg|webp));base64,[A-Za-z0-9+/]*={0,2}$/.test(attachmentData))) {
      return res.status(400).json({ error: "Attachment must be a PDF or image under 2 MB." });
    }
    const method = String(body.method || "Bank Transfer").slice(0, 40);
    let remittanceId = null;
    if (direction === "out" && method === "Remittance") {
      remittanceId = parsePositiveInt(body.remittanceId);
      if (!remittanceId) {
        return res.status(400).json({ error: "Choose a remittance intermediary for this payout." });
      }
    }
    const { payment, transfer } = await db.transaction(async (tx) => {
      await tx.execute(sql10`SELECT pg_advisory_xact_lock(7302, ${bookingId})`);
      const [[party], [account], [booking]] = await Promise.all([
        tx.select().from(parties).where(eq10(parties.id, partyId)),
        tx.select().from(accounts).where(eq10(accounts.id, accountId)),
        tx.select().from(bookings).where(eq10(bookings.id, bookingId))
      ]);
      if (!party || party.kind !== (direction === "in" ? "client" : "vendor")) {
        throw new ApiHttpError(400, "Choose a valid client or vendor.");
      }
      if (!account || account.type !== "ASSET") {
        throw new ApiHttpError(400, "Choose a cash or bank account.");
      }
      if (!booking || (direction === "in" ? booking.clientId : booking.vendorId) !== partyId) {
        throw new ApiHttpError(400, "Booking does not belong to the selected party.");
      }
      if (isBookingCancelled(booking)) {
        throw new ApiHttpError(400, "Booking berstatus Cancelled tidak dapat menerima input pembayaran baru.");
      }
      const expectedCurrency = (direction === "in" ? booking.clientCurrency || booking.currency : booking.vendorCurrency || booking.currency).toUpperCase();
      const requestedOriginRate = Number(body.originRate ?? body.originExchangeRate);
      if (body.originRate !== void 0 && body.originRate !== null && body.originRate !== "" && (!Number.isFinite(requestedOriginRate) || requestedOriginRate <= 0)) {
        throw new ApiHttpError(400, "Origin currency exchange rate must be a positive number.");
      }
      if (expectedCurrency === "IDR" && body.originRate !== void 0 && body.originRate !== null && body.originRate !== "" && requestedOriginRate !== 1) {
        throw new ApiHttpError(400, "IDR booking origin rate must be 1.");
      }
      if (remittanceId) {
        const [remit] = await tx.select().from(remittances).where(eq10(remittances.id, remittanceId));
        if (!remit || remit.status !== "Active") {
          throw new ApiHttpError(400, "Choose an active remittance company.");
        }
      }
      const allBookingPayments = await tx.select().from(payments).where(eq10(payments.bookingId, bookingId));
      if (direction === "out") {
        const guard = evaluateVendorPayoutGuard({
          bookingPayments: allBookingPayments,
          sellCurrency: booking.clientCurrency || booking.currency,
          costCurrency: booking.vendorCurrency || booking.currency,
          payoutAmount: amount,
          payoutRate: rate,
          payoutCurrency: currency
        });
        if (!guard.allowed && guard.reason) {
          throw new ApiHttpError(400, guard.reason);
        }
      }
      const totalBill = n(direction === "in" ? booking.sell : booking.hpp);
      const existing = allBookingPayments.filter((p) => p.direction === direction);
      const existingProgress = computeBookingSideProgress(booking, existing, direction);
      const paid = existingProgress.paidOriginal;
      const baseIdr = Math.round(amount * rate * 100) / 100;
      const fallbackOriginRate = resolveBookingOriginRate(booking, direction);
      const effectiveOriginRate = expectedCurrency === "IDR" ? 1 : currency === expectedCurrency ? rate : Number.isFinite(requestedOriginRate) && requestedOriginRate > 0 ? requestedOriginRate : fallbackOriginRate;
      const conversion = convertPaymentToOriginCurrency(
        {
          direction,
          currency,
          amount,
          actualRate: rate,
          baseAmount: baseIdr,
          originCurrency: expectedCurrency,
          originRate: effectiveOriginRate
        },
        expectedCurrency,
        effectiveOriginRate,
        totalBill
      );
      const tolerance = currency === expectedCurrency ? 1e-3 : 0.05;
      if (paid + conversion.convertedAmount > totalBill + tolerance) {
        const remainingOrigin = Math.max(0, Math.round((totalBill - paid) * 100) / 100);
        throw new ApiHttpError(
          400,
          `Amount (${currency} ${amount.toLocaleString("en-US")} \u2248 ${expectedCurrency} ${conversion.convertedAmount.toLocaleString("en-US")}) exceeds remaining booking balance (${expectedCurrency} ${remainingOrigin.toLocaleString("en-US")}).`
        );
      }
      const storedOriginAmount = currency === expectedCurrency ? conversion.convertedAmount : Math.min(conversion.convertedAmount, Math.max(0, Math.round((totalBill - paid) * 100) / 100));
      const activeExisting = existing.filter((p) => !isPaymentVoidedOrReversal(p));
      const maxTermin = activeExisting.reduce((m, p) => Math.max(m, p.termin || 0), 0);
      const termin = Number.isFinite(Number(body.termin)) && Number(body.termin) > 0 ? Math.floor(Number(body.termin)) : maxTermin + 1;
      if (activeExisting.some((p) => p.termin === termin)) {
        throw new ApiHttpError(400, `Termin ${termin} already exists for this booking side.`);
      }
      const prefix = direction === "in" ? "PIN" : "POUT";
      const number = `${prefix}-${(/* @__PURE__ */ new Date()).getFullYear().toString().slice(2)}-${randomUUID().slice(0, 6).toUpperCase()}`;
      const [savedPayment] = await tx.insert(payments).values({
        number,
        direction,
        transactionDate: date2,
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
        notes: body.notes ? String(body.notes).slice(0, 4e3) : null,
        attachmentName: attachmentData ? String(body.attachmentName || "attachment").slice(0, 255) : null,
        attachmentData
      }).returning();
      let savedTransfer = null;
      if (remittanceId) {
        [savedTransfer] = await tx.insert(remittanceTransfers).values([
          {
            paymentId: savedPayment.id,
            remittanceId,
            status: "PENDING",
            sentDate: date2,
            notes: `Kantor \u2192 remittance \u2192 vendor \xB7 auto-created from ${number}`
          }
        ]).returning();
      }
      return { payment: savedPayment, transfer: savedTransfer };
    });
    res.status(201).json({ payment, transfer });
  } catch (error) {
    if (error instanceof ApiHttpError) {
      return res.status(error.status).json({ error: error.message });
    }
    console.error(error);
    res.status(500).json({ error: "Unable to save payment." });
  }
});
apiRouter.patch("/payments", async (req, res) => {
  try {
    await ensureSeed();
    const body = req.body || {};
    const id = parsePositiveInt(body.id);
    const approvalStatus = String(body.approvalStatus || "");
    if (!id || !APPROVALS.includes(approvalStatus)) {
      return res.status(400).json({ error: "Payment and approval status are required." });
    }
    const [payment] = await db.select().from(payments).where(eq10(payments.id, id));
    if (!payment) return res.status(404).json({ error: "Payment not found." });
    if (isPaymentVoidedOrReversal(payment)) {
      return res.status(400).json({ error: "Transaksi berstatus VOIDED atau REVERSAL tidak dapat diubah." });
    }
    if (payment.direction === "out" && approvalStatus === "PENDING_APPROVAL") {
      return res.status(400).json({ error: "Vendor payments cannot return to pending." });
    }
    if (payment.direction === "in" && approvalStatus === "SENT_TO_VENDOR") {
      return res.status(400).json({ error: "Client receipts cannot be marked as SENT_TO_VENDOR." });
    }
    const [updated] = await db.update(payments).set({ approvalStatus }).where(eq10(payments.id, id)).returning();
    res.json({ payment: updated });
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: "Unable to update payment." });
  }
});
apiRouter.post("/payments/:id/void", async (req, res) => {
  try {
    await ensureSeed();
    const id = parsePositiveInt(req.params.id);
    if (!id) return res.status(400).json({ error: "Invalid payment ID." });
    const body = req.body || {};
    const reason = String(body.reason || "").trim().slice(0, 500) || "Koreksi salah input payment";
    const requestedDate = String(body.correctionDate || "").trim();
    const correctionDate = /^\d{4}-\d{2}-\d{2}$/.test(requestedDate) ? requestedDate : today();
    const result = await db.transaction(async (tx) => {
      await tx.execute(sql10`SELECT pg_advisory_xact_lock(7303, ${id})`);
      const [payment] = await tx.select().from(payments).where(eq10(payments.id, id));
      if (!payment) throw new ApiHttpError(404, "Pembayaran tidak ditemukan.");
      if (payment.bookingId) {
        await tx.execute(sql10`SELECT pg_advisory_xact_lock(7302, ${payment.bookingId})`);
      }
      if (isPaymentVoidedOrReversal(payment)) {
        throw new ApiHttpError(409, "Pembayaran ini sudah berstatus VOIDED atau REVERSAL.");
      }
      const [existingTransfer] = await tx.select().from(remittanceTransfers).where(eq10(remittanceTransfers.paymentId, payment.id));
      if (existingTransfer && existingTransfer.status === "SUCCESS") {
        throw new ApiHttpError(
          400,
          "Pengiriman remittance pada payment ini sudah berstatus SUCCESS dan final. Gunakan Pindah Buku (Re-allocate) jika hanya salah memilih booking."
        );
      }
      if (payment.bookingId && payment.direction === "in") {
        const [[booking], bookingPays] = await Promise.all([
          tx.select().from(bookings).where(eq10(bookings.id, payment.bookingId)),
          tx.select().from(payments).where(eq10(payments.bookingId, payment.bookingId))
        ]);
        if (booking) {
          const remainingBookingPays = bookingPays.filter((p) => p.id !== payment.id);
          const activeOuts = remainingBookingPays.filter(
            (p) => p.direction === "out" && !isPaymentVoidedOrReversal(p)
          );
          if (activeOuts.length > 0) {
            const guardAfter = evaluateVendorPayoutGuard({
              bookingPayments: remainingBookingPays,
              sellCurrency: booking.clientCurrency || booking.currency,
              costCurrency: booking.vendorCurrency || booking.currency,
              payoutAmount: 0,
              payoutRate: 1,
              payoutCurrency: booking.vendorCurrency || booking.currency
            });
            if (guardAfter.existingOut > guardAfter.approvedIn + 1) {
              throw new ApiHttpError(
                400,
                `Tidak dapat void Pay In ${payment.number} karena dana masih menopang Pay Out vendor aktif (${guardAfter.unitLabel} ${guardAfter.existingOut.toLocaleString("id-ID")}). Void atau pindahkan Pay Out terlebih dahulu.`
              );
            }
          }
        }
      }
      const revNumber = `REV-${(/* @__PURE__ */ new Date()).getFullYear().toString().slice(2)}-${randomUUID().slice(0, 6).toUpperCase()}`;
      const absAmount = Math.abs(n(payment.amount));
      const absBase = Math.abs(n(payment.baseAmount));
      const absOrig = payment.originAmount !== null ? Math.abs(n(payment.originAmount)) : null;
      const revNotes = [
        `[REVERSAL_OF:#${payment.id}|${payment.number}${payment.termin ? `|T${payment.termin}` : ""}]`,
        `Alasan: ${reason}`
      ].join(" ");
      const [reversalPayment] = await tx.insert(payments).values({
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
        approvalStatus: "REVERSAL",
        notes: revNotes.slice(0, 4e3),
        attachmentName: null,
        attachmentData: null
      }).returning();
      const updatedOriginalNotes = [
        payment.notes || "",
        `[VOIDED_BY:#${reversalPayment.id}|${revNumber}|${correctionDate}] Alasan: ${reason}`
      ].filter(Boolean).join("\n").slice(0, 4e3);
      const [voidedPayment] = await tx.update(payments).set({
        approvalStatus: "VOIDED",
        notes: updatedOriginalNotes
      }).where(eq10(payments.id, payment.id)).returning();
      if (existingTransfer && existingTransfer.status === "PENDING") {
        await tx.update(remittanceTransfers).set({
          status: "FAILED",
          notes: `${existingTransfer.notes ? `${existingTransfer.notes} \xB7 ` : ""}[VOIDED via ${revNumber}] ${reason}`.slice(0, 4e3)
        }).where(eq10(remittanceTransfers.id, existingTransfer.id));
      }
      return { voidedPayment, reversalPayment };
    });
    res.json({ ok: true, ...result });
  } catch (error) {
    if (error instanceof ApiHttpError) return res.status(error.status).json({ error: error.message });
    console.error("Void payment error:", error);
    res.status(500).json({ error: "Gagal memproses void / reversal payment." });
  }
});
apiRouter.post("/payments/:id/reallocate", async (req, res) => {
  try {
    await ensureSeed();
    const id = parsePositiveInt(req.params.id);
    const body = req.body || {};
    const targetBookingId = parsePositiveInt(body.targetBookingId);
    if (!id || !targetBookingId) {
      return res.status(400).json({ error: "Pilih payment dan booking tujuan yang valid." });
    }
    const reason = String(body.reason || "").trim().slice(0, 500) || "Pindah buku salah pilih booking";
    const requestedDate = String(body.correctionDate || "").trim();
    const correctionDate = /^\d{4}-\d{2}-\d{2}$/.test(requestedDate) ? requestedDate : today();
    const requestedTermin = parsePositiveInt(body.termin);
    const result = await db.transaction(async (tx) => {
      await tx.execute(sql10`SELECT pg_advisory_xact_lock(7303, ${id})`);
      const [payment] = await tx.select().from(payments).where(eq10(payments.id, id));
      if (!payment) throw new ApiHttpError(404, "Pembayaran tidak ditemukan.");
      if (isPaymentVoidedOrReversal(payment)) {
        throw new ApiHttpError(409, "Pembayaran berstatus VOIDED atau REVERSAL tidak dapat dipindahkan.");
      }
      if (payment.bookingId === targetBookingId) {
        throw new ApiHttpError(400, "Booking tujuan harus berbeda dari booking saat ini.");
      }
      const lockIds = [payment.bookingId, targetBookingId].filter((x) => typeof x === "number" && x > 0).sort((a, b) => a - b);
      for (const bLockId of lockIds) {
        await tx.execute(sql10`SELECT pg_advisory_xact_lock(7302, ${bLockId})`);
      }
      const [targetBooking] = await tx.select().from(bookings).where(eq10(bookings.id, targetBookingId));
      if (!targetBooking) throw new ApiHttpError(404, "Booking tujuan tidak ditemukan.");
      if (isBookingCancelled(targetBooking)) {
        throw new ApiHttpError(400, "Booking tujuan berstatus Cancelled.");
      }
      const oldBooking = payment.bookingId ? (await tx.select().from(bookings).where(eq10(bookings.id, payment.bookingId)))[0] : void 0;
      const dir = payment.direction === "out" ? "out" : "in";
      const targetPartyId = dir === "in" ? targetBooking.clientId : targetBooking.vendorId;
      if (!targetPartyId) {
        throw new ApiHttpError(
          400,
          `Booking tujuan ${targetBooking.reference} belum memiliki ${dir === "in" ? "client" : "vendor"}.`
        );
      }
      if (oldBooking && dir === "in") {
        const oldPays = await tx.select().from(payments).where(eq10(payments.bookingId, oldBooking.id));
        const remainingOld = oldPays.filter((p) => p.id !== payment.id);
        const activeOuts = remainingOld.filter((p) => p.direction === "out" && !isPaymentVoidedOrReversal(p));
        if (activeOuts.length > 0) {
          const guardAfter = evaluateVendorPayoutGuard({
            bookingPayments: remainingOld,
            sellCurrency: oldBooking.clientCurrency || oldBooking.currency,
            costCurrency: oldBooking.vendorCurrency || oldBooking.currency,
            payoutAmount: 0,
            payoutRate: 1,
            payoutCurrency: oldBooking.vendorCurrency || oldBooking.currency
          });
          if (guardAfter.existingOut > guardAfter.approvedIn + 1) {
            throw new ApiHttpError(
              400,
              `Tidak dapat memindahkan Pay In ${payment.number} dari ${oldBooking.reference} karena dana sedang dipakai untuk Pay Out vendor aktif.`
            );
          }
        }
      }
      const targetPays = await tx.select().from(payments).where(eq10(payments.bookingId, targetBooking.id));
      const absAmount = Math.abs(n(payment.amount));
      const payRate = Math.abs(n(payment.actualRate)) || 1;
      const absBase = Math.abs(n(payment.baseAmount));
      if (dir === "out") {
        const guard = evaluateVendorPayoutGuard({
          bookingPayments: targetPays,
          sellCurrency: targetBooking.clientCurrency || targetBooking.currency,
          costCurrency: targetBooking.vendorCurrency || targetBooking.currency,
          payoutAmount: absAmount,
          payoutRate: payRate,
          payoutCurrency: payment.currency
        });
        if (!guard.allowed && guard.reason) {
          throw new ApiHttpError(400, `Booking tujuan ${targetBooking.reference}: ${guard.reason}`);
        }
      }
      const targetExpectedCurrency = (dir === "in" ? targetBooking.clientCurrency || targetBooking.currency : targetBooking.vendorCurrency || targetBooking.currency).toUpperCase();
      const targetBill = n(dir === "in" ? targetBooking.sell : targetBooking.hpp);
      const targetSidePays = targetPays.filter((p) => p.direction === dir);
      const targetProgress = computeBookingSideProgress(targetBooking, targetSidePays, dir);
      const fallbackOriginRate = resolveBookingOriginRate(targetBooking, dir);
      const effectiveOriginRate = targetExpectedCurrency === "IDR" ? 1 : payment.currency.toUpperCase() === targetExpectedCurrency ? payRate : fallbackOriginRate;
      const conversion = convertPaymentToOriginCurrency(
        {
          direction: dir,
          currency: payment.currency,
          amount: absAmount,
          actualRate: payRate,
          baseAmount: absBase,
          originCurrency: targetExpectedCurrency,
          originRate: effectiveOriginRate
        },
        targetExpectedCurrency,
        effectiveOriginRate,
        targetBill
      );
      const tolerance = payment.currency.toUpperCase() === targetExpectedCurrency ? 1e-3 : 0.05;
      if (targetProgress.paidOriginal + conversion.convertedAmount > targetBill + tolerance) {
        const remaining = Math.max(0, Math.round((targetBill - targetProgress.paidOriginal) * 100) / 100);
        throw new ApiHttpError(
          400,
          `Nominal (${payment.currency} ${absAmount.toLocaleString("en-US")} \u2248 ${targetExpectedCurrency} ${conversion.convertedAmount.toLocaleString("en-US")}) melebihi sisa tagihan ${targetBooking.reference} (${targetExpectedCurrency} ${remaining.toLocaleString("en-US")}).`
        );
      }
      const storedOriginAmount = payment.currency.toUpperCase() === targetExpectedCurrency ? conversion.convertedAmount : Math.min(conversion.convertedAmount, Math.max(0, Math.round((targetBill - targetProgress.paidOriginal) * 100) / 100));
      const activeTargetPays = targetSidePays.filter((p) => !isPaymentVoidedOrReversal(p));
      const maxTermin = activeTargetPays.reduce((m, p) => Math.max(m, p.termin || 0), 0);
      const termin = requestedTermin || maxTermin + 1;
      if (activeTargetPays.some((p) => p.termin === termin)) {
        throw new ApiHttpError(400, `Termin ${termin} sudah ada pada booking tujuan ${targetBooking.reference}.`);
      }
      const revNumber = `REV-${(/* @__PURE__ */ new Date()).getFullYear().toString().slice(2)}-${randomUUID().slice(0, 6).toUpperCase()}`;
      const absOrigOld = payment.originAmount !== null ? Math.abs(n(payment.originAmount)) : null;
      const [reversalPayment] = await tx.insert(payments).values({
        number: revNumber,
        direction: payment.direction,
        transactionDate: correctionDate,
        partyId: payment.partyId,
        bookingId: payment.bookingId,
        description: `[PINDAH BUKU \u2192 ${targetBooking.reference}] ${payment.number}`.slice(0, 240),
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
        approvalStatus: "REVERSAL",
        notes: `[REVERSAL_OF:#${payment.id}|${payment.number}] [REALLOCATED_TO:#${targetBooking.id}|${targetBooking.reference}] Alasan: ${reason}`.slice(0, 4e3),
        attachmentName: null,
        attachmentData: null
      }).returning();
      const prefix = dir === "in" ? "PIN" : "POUT";
      const newNumber = `${prefix}-${(/* @__PURE__ */ new Date()).getFullYear().toString().slice(2)}-${randomUUID().slice(0, 6).toUpperCase()}`;
      const [reallocatedPayment] = await tx.insert(payments).values({
        number: newNumber,
        direction: payment.direction,
        transactionDate: payment.transactionDate,
        partyId: targetPartyId,
        bookingId: targetBooking.id,
        description: `${payment.description} [Pindah dari ${oldBooking?.reference || "General"}]`.slice(0, 240),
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
        approvalStatus: payment.approvalStatus === "PENDING_APPROVAL" ? "PENDING_APPROVAL" : payment.approvalStatus === "SENT_TO_VENDOR" ? "SENT_TO_VENDOR" : "APPROVED",
        notes: `[REALLOCATED_FROM:#${oldBooking?.id || 0}|${oldBooking?.reference || "General"}|${payment.number}] Alasan: ${reason}`.slice(0, 4e3),
        attachmentName: payment.attachmentName,
        attachmentData: payment.attachmentData
      }).returning();
      await tx.update(payments).set({
        approvalStatus: "VOIDED",
        notes: [
          payment.notes || "",
          `[VOIDED_BY:#${reversalPayment.id}|${revNumber}|${correctionDate}] [REALLOCATED_TO:#${targetBooking.id}|${targetBooking.reference}|${newNumber}] Alasan: ${reason}`
        ].filter(Boolean).join("\n").slice(0, 4e3)
      }).where(eq10(payments.id, payment.id));
      const [existingTransfer] = await tx.select().from(remittanceTransfers).where(eq10(remittanceTransfers.paymentId, payment.id));
      if (existingTransfer) {
        await tx.update(remittanceTransfers).set({
          paymentId: reallocatedPayment.id,
          notes: `${existingTransfer.notes ? `${existingTransfer.notes} \xB7 ` : ""}[Reallocated ${payment.number} \u2192 ${newNumber} (${targetBooking.reference})]`.slice(0, 4e3)
        }).where(eq10(remittanceTransfers.id, existingTransfer.id));
      }
      return { reversalPayment, reallocatedPayment, targetBooking };
    });
    res.json({ ok: true, ...result });
  } catch (error) {
    if (error instanceof ApiHttpError) return res.status(error.status).json({ error: error.message });
    console.error("Reallocate payment error:", error);
    res.status(500).json({ error: "Gagal memindahkan alokasi payment." });
  }
});
apiRouter.post("/bookings/:id/correction", async (req, res) => {
  try {
    await ensureSeed();
    const id = parsePositiveInt(req.params.id);
    if (!id) return res.status(400).json({ error: "Invalid booking ID." });
    const body = req.body || {};
    const mode = body.mode === "replace" ? "replace" : "cancel";
    const reason = String(body.reason || "").trim().slice(0, 500) || (mode === "replace" ? "Koreksi data booking dengan booking pengganti" : "Pembatalan booking salah input");
    const requestedDate = String(body.correctionDate || "").trim();
    const correctionDate = /^\d{4}-\d{2}-\d{2}$/.test(requestedDate) ? requestedDate : today();
    const result = await db.transaction(async (tx) => {
      await tx.execute(sql10`SELECT pg_advisory_xact_lock(7302, ${id})`);
      const [oldBooking] = await tx.select().from(bookings).where(eq10(bookings.id, id));
      if (!oldBooking) throw new ApiHttpError(404, "Booking tidak ditemukan.");
      if (isBookingCancelled(oldBooking)) {
        throw new ApiHttpError(409, "Booking ini sudah berstatus Cancelled.");
      }
      const oldDetails = parseServiceDetails(oldBooking.serviceDetails);
      const oldPayments = await tx.select().from(payments).where(eq10(payments.bookingId, oldBooking.id));
      const activePayments = oldPayments.filter((p) => !isPaymentVoidedOrReversal(p));
      if (mode === "cancel") {
        const reversePayments = body.reversePayments !== false;
        const reversedList = [];
        if (reversePayments && activePayments.length > 0) {
          const ordered = [
            ...activePayments.filter((p) => p.direction === "out"),
            ...activePayments.filter((p) => p.direction !== "out")
          ];
          for (const p of ordered) {
            const [existingTransfer] = await tx.select().from(remittanceTransfers).where(eq10(remittanceTransfers.paymentId, p.id));
            if (existingTransfer && existingTransfer.status === "SUCCESS") {
              throw new ApiHttpError(
                400,
                `Payment ${p.number} memiliki pengiriman remittance berstatus SUCCESS. Gunakan mode "Booking Pengganti & Pindah Payment" agar leg remittance tetap utuh.`
              );
            }
            const revNumber = `REV-${(/* @__PURE__ */ new Date()).getFullYear().toString().slice(2)}-${randomUUID().slice(0, 6).toUpperCase()}`;
            const absAmount = Math.abs(n(p.amount));
            const absBase = Math.abs(n(p.baseAmount));
            const absOrig = p.originAmount !== null ? Math.abs(n(p.originAmount)) : null;
            const [rev] = await tx.insert(payments).values({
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
              approvalStatus: "REVERSAL",
              notes: `[REVERSAL_OF:#${p.id}|${p.number}${p.termin ? `|T${p.termin}` : ""}] Batal Booking ${oldBooking.reference}: ${reason}`.slice(0, 4e3),
              attachmentName: null,
              attachmentData: null
            }).returning();
            await tx.update(payments).set({
              approvalStatus: "VOIDED",
              notes: [p.notes || "", `[VOIDED_BY:#${rev.id}|${revNumber}|${correctionDate}] Batal Booking: ${reason}`].filter(Boolean).join("\n").slice(0, 4e3)
            }).where(eq10(payments.id, p.id));
            if (existingTransfer && existingTransfer.status === "PENDING") {
              await tx.update(remittanceTransfers).set({
                status: "FAILED",
                notes: `${existingTransfer.notes ? `${existingTransfer.notes} \xB7 ` : ""}[VOIDED via ${revNumber}] ${reason}`.slice(0, 4e3)
              }).where(eq10(remittanceTransfers.id, existingTransfer.id));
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
          cancelledFromStatus: oldBooking.status || "Confirmed",
          cancellationReason: reason,
          cancelledAt: correctionDate
        };
        const [cancelledBooking2] = await tx.update(bookings).set({
          status: "Cancelled",
          serviceDetails: JSON.stringify(nextDetails)
        }).where(eq10(bookings.id, oldBooking.id)).returning();
        return { mode: "cancel", cancelledBooking: cancelledBooking2, reversedCount: reversedList.length, replacementBooking: null, reallocatedCount: 0 };
      }
      const rep = body.replacement || {};
      const nextClientId = parsePositiveInt(rep.clientId) || oldBooking.clientId;
      const nextVendorId = parsePositiveInt(rep.vendorId) || oldBooking.vendorId;
      const nextSell = Number.isFinite(Number(rep.sell)) && Number(rep.sell) > 0 ? Number(rep.sell) : n(oldBooking.sell);
      const nextHpp = Number.isFinite(Number(rep.hpp)) && Number(rep.hpp) >= 0 ? Number(rep.hpp) : n(oldBooking.hpp);
      const nextClientCur = String(rep.clientCurrency || oldBooking.clientCurrency || oldBooking.currency || "SAR").toUpperCase();
      const nextVendorCur = String(rep.vendorCurrency || oldBooking.vendorCurrency || oldBooking.currency || "SAR").toUpperCase();
      const nextInvoiceDate = /^\d{4}-\d{2}-\d{2}$/.test(String(rep.invoiceDate || "")) ? String(rep.invoiceDate) : oldBooking.invoiceDate;
      const nextService = String(rep.service || oldBooking.service).trim().slice(0, 40) || oldBooking.service;
      const nextDescription = String(rep.description || oldBooking.description).trim().slice(0, 240) || oldBooking.description;
      if (!nextClientId || !nextVendorId) {
        throw new ApiHttpError(400, "Client dan Vendor pada booking pengganti wajib dipilih.");
      }
      const [[clientRow], [vendorRow]] = await Promise.all([
        tx.select().from(parties).where(eq10(parties.id, nextClientId)),
        tx.select().from(parties).where(eq10(parties.id, nextVendorId))
      ]);
      if (!clientRow || clientRow.kind !== "client" || !vendorRow || vendorRow.kind !== "vendor") {
        throw new ApiHttpError(400, "Client atau Vendor pengganti tidak valid.");
      }
      const rawRef = String(rep.reference || "").trim().toUpperCase().slice(0, 40);
      const newRef = rawRef && rawRef !== oldBooking.reference ? rawRef : `${oldBooking.reference}-R${randomUUID().slice(0, 3).toUpperCase()}`.slice(0, 40);
      const mergedRepDetails = {
        ...oldDetails,
        ...typeof rep.serviceDetails === "object" && rep.serviceDetails !== null ? rep.serviceDetails : {},
        replacesBookingId: oldBooking.id,
        replacesBookingRef: oldBooking.reference,
        replacementReason: reason
      };
      const [replacementBooking] = await tx.insert(bookings).values({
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
        status: "Confirmed"
      }).returning();
      const reallocatePayments = body.reallocatePayments !== false;
      let reallocatedCount = 0;
      if (reallocatePayments && activePayments.length > 0) {
        const ordered = [
          ...activePayments.filter((p) => p.direction === "in"),
          ...activePayments.filter((p) => p.direction !== "in")
        ];
        const targetPaymentsAcc = [];
        for (const p of ordered) {
          const dir = p.direction === "out" ? "out" : "in";
          const targetPartyId = dir === "in" ? nextClientId : nextVendorId;
          const absAmount = Math.abs(n(p.amount));
          const payRate = Math.abs(n(p.actualRate)) || 1;
          const absBase = Math.abs(n(p.baseAmount));
          const targetExpectedCurrency = dir === "in" ? nextClientCur : nextVendorCur;
          const targetBill = dir === "in" ? nextSell : nextHpp;
          if (dir === "out") {
            const guard = evaluateVendorPayoutGuard({
              bookingPayments: targetPaymentsAcc,
              sellCurrency: nextClientCur,
              costCurrency: nextVendorCur,
              payoutAmount: absAmount,
              payoutRate: payRate,
              payoutCurrency: p.currency
            });
            if (!guard.allowed && guard.reason) {
              throw new ApiHttpError(400, `Booking pengganti: ${guard.reason}`);
            }
          }
          const targetSideExisting = targetPaymentsAcc.filter((x) => x.direction === dir);
          const progress = computeBookingSideProgress(replacementBooking, targetSideExisting, dir);
          const fallbackOriginRate = resolveBookingOriginRate(replacementBooking, dir);
          const effectiveOriginRate = targetExpectedCurrency === "IDR" ? 1 : p.currency.toUpperCase() === targetExpectedCurrency ? payRate : fallbackOriginRate;
          const conversion = convertPaymentToOriginCurrency(
            {
              direction: dir,
              currency: p.currency,
              amount: absAmount,
              actualRate: payRate,
              baseAmount: absBase,
              originCurrency: targetExpectedCurrency,
              originRate: effectiveOriginRate
            },
            targetExpectedCurrency,
            effectiveOriginRate,
            targetBill
          );
          const tolerance = p.currency.toUpperCase() === targetExpectedCurrency ? 1e-3 : 0.05;
          if (progress.paidOriginal + conversion.convertedAmount > targetBill + tolerance) {
            throw new ApiHttpError(
              400,
              `Total payment ${dir === "in" ? "Pay In" : "Pay Out"} melebihi nilai kontrak booking pengganti (${targetExpectedCurrency} ${targetBill.toLocaleString("en-US")}).`
            );
          }
          const storedOriginAmount = p.currency.toUpperCase() === targetExpectedCurrency ? conversion.convertedAmount : Math.min(conversion.convertedAmount, Math.max(0, Math.round((targetBill - progress.paidOriginal) * 100) / 100));
          const termin = targetSideExisting.reduce((m, x) => Math.max(m, x.termin || 0), 0) + 1;
          const revNumber = `REV-${(/* @__PURE__ */ new Date()).getFullYear().toString().slice(2)}-${randomUUID().slice(0, 6).toUpperCase()}`;
          const absOrigOld = p.originAmount !== null ? Math.abs(n(p.originAmount)) : null;
          const [rev] = await tx.insert(payments).values({
            number: revNumber,
            direction: p.direction,
            transactionDate: correctionDate,
            partyId: p.partyId,
            bookingId: oldBooking.id,
            description: `[PINDAH \u2192 ${replacementBooking.reference}] ${p.number}`.slice(0, 240),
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
            approvalStatus: "REVERSAL",
            notes: `[REVERSAL_OF:#${p.id}|${p.number}] [REALLOCATED_TO:#${replacementBooking.id}|${replacementBooking.reference}] ${reason}`.slice(0, 4e3),
            attachmentName: null,
            attachmentData: null
          }).returning();
          const prefix = dir === "in" ? "PIN" : "POUT";
          const newPayNum = `${prefix}-${(/* @__PURE__ */ new Date()).getFullYear().toString().slice(2)}-${randomUUID().slice(0, 6).toUpperCase()}`;
          const [newPay] = await tx.insert(payments).values({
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
            approvalStatus: p.approvalStatus === "PENDING_APPROVAL" ? "PENDING_APPROVAL" : p.approvalStatus === "SENT_TO_VENDOR" ? "SENT_TO_VENDOR" : "APPROVED",
            notes: `[REALLOCATED_FROM:#${oldBooking.id}|${oldBooking.reference}|${p.number}] ${reason}`.slice(0, 4e3),
            attachmentName: p.attachmentName,
            attachmentData: p.attachmentData
          }).returning();
          await tx.update(payments).set({
            approvalStatus: "VOIDED",
            notes: [
              p.notes || "",
              `[VOIDED_BY:#${rev.id}|${revNumber}|${correctionDate}] [REALLOCATED_TO:#${replacementBooking.id}|${replacementBooking.reference}|${newPayNum}]`
            ].filter(Boolean).join("\n").slice(0, 4e3)
          }).where(eq10(payments.id, p.id));
          const [leg] = await tx.select().from(remittanceTransfers).where(eq10(remittanceTransfers.paymentId, p.id));
          if (leg) {
            await tx.update(remittanceTransfers).set({
              paymentId: newPay.id,
              notes: `${leg.notes ? `${leg.notes} \xB7 ` : ""}[Moved ${p.number} \u2192 ${newPayNum} (${replacementBooking.reference})]`.slice(0, 4e3)
            }).where(eq10(remittanceTransfers.id, leg.id));
          }
          targetPaymentsAcc.push(newPay);
          reallocatedCount++;
        }
      }
      const [cancelledBooking] = await tx.update(bookings).set({
        status: "Cancelled",
        serviceDetails: JSON.stringify({
          ...oldDetails,
          cancelledFromStatus: oldBooking.status || "Confirmed",
          cancellationReason: reason,
          replacedByBookingId: replacementBooking.id,
          replacedByBookingRef: replacementBooking.reference,
          cancelledAt: correctionDate
        })
      }).where(eq10(bookings.id, oldBooking.id)).returning();
      return { mode: "replace", cancelledBooking, replacementBooking, reallocatedCount, reversedCount: reallocatedCount };
    });
    res.json({ ok: true, ...result });
  } catch (error) {
    if (error instanceof ApiHttpError) return res.status(error.status).json({ error: error.message });
    console.error("Booking correction error:", error);
    res.status(500).json({ error: "Gagal memproses koreksi booking." });
  }
});
apiRouter.get("/payments/:id/attachment", async (req, res) => {
  try {
    const id = parsePositiveInt(req.params.id);
    if (!id) return res.status(400).json({ error: "Invalid payment ID." });
    const [item] = await getAttachment(id);
    if (!item?.data) return res.status(404).json({ error: "Attachment not found" });
    const match = item.data.match(/^data:(application\/pdf|image\/(?:png|jpeg|webp));base64,([\s\S]*)$/);
    if (!match) return res.status(400).json({ error: "Invalid attachment" });
    const buf = Buffer.from(match[2], "base64");
    res.setHeader("Content-Type", match[1]);
    res.setHeader("X-Content-Type-Options", "nosniff");
    res.setHeader("Content-Security-Policy", "sandbox");
    res.setHeader("Cache-Control", "private, no-store");
    res.setHeader(
      "Content-Disposition",
      `inline; filename="${(item.name || "attachment").replace(/[^a-zA-Z0-9._-]/g, "_")}"`
    );
    res.send(buf);
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: "Unable to fetch attachment" });
  }
});
function partyValuesOf(b) {
  const text2 = (v, max) => String(v ?? "").trim() ? String(v).trim().slice(0, max) : null;
  return {
    name: String(b.name ?? "").trim().slice(0, 180),
    kind: String(b.kind ?? ""),
    code: String(b.code ?? "").trim().slice(0, 30),
    status: b.status === "Inactive" ? "Inactive" : "Active",
    email: text2(b.email, 180),
    phone: text2(b.phone, 40),
    address: text2(b.address, 240),
    city: text2(b.city, 100),
    country: text2(b.country, 100),
    website: text2(b.website, 180),
    taxNumber: text2(b.taxNumber, 60),
    picName: text2(b.picName, 140),
    picRole: text2(b.picRole, 100),
    picPhone: text2(b.picPhone, 40),
    picEmail: text2(b.picEmail, 180),
    billingAddress: text2(b.billingAddress, 240),
    paymentTerms: Number.isFinite(Number(b.paymentTerms)) && Number(b.paymentTerms) >= 0 ? Math.floor(Number(b.paymentTerms)) : 30,
    preferredCurrency: ["IDR", "SAR", "USD"].includes(String(b.preferredCurrency)) ? String(b.preferredCurrency) : "SAR",
    bankName: text2(b.bankName, 120),
    bankAccountName: text2(b.bankAccountName, 140),
    bankAccountNumber: text2(b.bankAccountNumber, 60)
  };
}
apiRouter.post("/parties", async (req, res) => {
  try {
    await ensureSeed();
    const values = partyValuesOf(req.body);
    if (!values.name || !values.code || !["client", "vendor"].includes(values.kind)) {
      return res.status(400).json({ error: "Company name, code, and type are required." });
    }
    const [item] = await db.insert(parties).values(values).returning();
    res.status(201).json({ party: item });
  } catch (error) {
    console.error(error);
    res.status(400).json({ error: "Could not save the record. Check that the code is unique." });
  }
});
apiRouter.patch("/parties", async (req, res) => {
  try {
    await ensureSeed();
    const values = partyValuesOf(req.body || {});
    const id = parsePositiveInt(req.body?.id);
    if (!id || !values.name || !values.code || !["client", "vendor"].includes(values.kind)) {
      return res.status(400).json({ error: "Valid ID, company name, code, and type are required." });
    }
    const [item] = await db.update(parties).set(values).where(eq10(parties.id, id)).returning();
    if (!item) return res.status(404).json({ error: "Record not found." });
    res.json({ party: item });
  } catch (error) {
    console.error(error);
    res.status(400).json({ error: "Could not save the record. Check that the code is unique." });
  }
});
apiRouter.post("/accounts", async (req, res) => {
  try {
    await ensureSeed();
    const b = req.body || {};
    const openingBalance = b.openingBalance === void 0 || b.openingBalance === "" ? 0 : Number(b.openingBalance);
    if (!String(b.code || "").trim() || !String(b.name || "").trim() || !["ASSET", "INCOME", "EXPENSE", "LIABILITY"].includes(b.type) || !["IDR", "SAR", "USD"].includes(b.currency) || !Number.isFinite(openingBalance)) {
      return res.status(400).json({ error: "Complete the account details with valid numeric values." });
    }
    const values = {
      code: String(b.code).trim().slice(0, 20),
      name: String(b.name).trim().slice(0, 120),
      type: b.type,
      currency: b.currency,
      openingBalance: openingBalance.toFixed(2)
    };
    const [item] = await db.insert(accounts).values(values).returning();
    res.status(201).json({ account: item });
  } catch (error) {
    console.error(error);
    res.status(400).json({ error: "Could not save account. Check that the code is unique." });
  }
});
apiRouter.patch("/accounts", async (req, res) => {
  try {
    await ensureSeed();
    const b = req.body || {};
    const id = parsePositiveInt(b.id);
    const openingBalance = b.openingBalance === void 0 || b.openingBalance === "" ? 0 : Number(b.openingBalance);
    if (!id || !String(b.code || "").trim() || !String(b.name || "").trim() || !["ASSET", "INCOME", "EXPENSE", "LIABILITY"].includes(b.type) || !["IDR", "SAR", "USD"].includes(b.currency) || !Number.isFinite(openingBalance)) {
      return res.status(400).json({ error: "Complete the account details with valid numeric values." });
    }
    const values = {
      code: String(b.code).trim().slice(0, 20),
      name: String(b.name).trim().slice(0, 120),
      type: b.type,
      currency: b.currency,
      openingBalance: openingBalance.toFixed(2)
    };
    const [item] = await db.update(accounts).set(values).where(eq10(accounts.id, id)).returning();
    if (!item) return res.status(404).json({ error: "Account not found." });
    res.json({ account: item });
  } catch (error) {
    console.error(error);
    res.status(400).json({ error: "Could not save account. Check that the code is unique." });
  }
});
function remitValuesOf(b) {
  const text2 = (v, max) => String(v ?? "").trim() ? String(v).trim().slice(0, max) : null;
  const rate = Number(b.defaultRate);
  return {
    name: String(b.name ?? "").trim().slice(0, 180),
    code: String(b.code ?? "").trim().slice(0, 30),
    status: b.status === "Inactive" ? "Inactive" : "Active",
    email: text2(b.email, 180),
    phone: text2(b.phone, 40),
    address: text2(b.address, 240),
    city: text2(b.city, 100),
    country: text2(b.country, 100),
    picName: text2(b.picName, 140),
    picRole: text2(b.picRole, 100),
    picPhone: text2(b.picPhone, 40),
    picEmail: text2(b.picEmail, 180),
    bankName: text2(b.bankName, 120),
    bankAccountName: text2(b.bankAccountName, 140),
    bankAccountNumber: text2(b.bankAccountNumber, 60),
    defaultRate: Number.isFinite(rate) && rate > 0 ? rate.toFixed(4) : null,
    feeNote: text2(b.feeNote, 240)
  };
}
apiRouter.post("/remittances", async (req, res) => {
  try {
    await ensureSeed();
    const values = remitValuesOf(req.body);
    if (!values.name || !values.code) {
      return res.status(400).json({ error: "Company name and code are required." });
    }
    const [item] = await db.insert(remittances).values(values).returning();
    res.status(201).json({ remittance: item });
  } catch (error) {
    console.error(error);
    res.status(400).json({ error: "Could not save. Check that the code is unique." });
  }
});
apiRouter.patch("/remittances", async (req, res) => {
  try {
    await ensureSeed();
    const values = remitValuesOf(req.body || {});
    const id = parsePositiveInt(req.body?.id);
    if (!id || !values.name || !values.code) {
      return res.status(400).json({ error: "Valid ID, company name, and code are required." });
    }
    const [item] = await db.update(remittances).set(values).where(eq10(remittances.id, id)).returning();
    if (!item) return res.status(404).json({ error: "Record not found." });
    res.json({ remittance: item });
  } catch (error) {
    console.error(error);
    res.status(400).json({ error: "Could not save. Check that the code is unique." });
  }
});
var TRANSFER_STATUSES = ["PENDING", "SUCCESS", "FAILED"];
apiRouter.post("/transfers", async (req, res) => {
  try {
    await ensureSeed();
    const b = req.body || {};
    const paymentId = parsePositiveInt(b.paymentId);
    const remittanceId = parsePositiveInt(b.remittanceId);
    const status = TRANSFER_STATUSES.includes(b.status) ? b.status : "PENDING";
    if (!paymentId || !remittanceId) {
      return res.status(400).json({ error: "Payment and remittance are required." });
    }
    const leg = await db.transaction(async (tx) => {
      await tx.execute(sql10`SELECT pg_advisory_xact_lock(7303, ${paymentId})`);
      const [[payment], [remit], [existing]] = await Promise.all([
        tx.select().from(payments).where(eq10(payments.id, paymentId)),
        tx.select().from(remittances).where(eq10(remittances.id, remittanceId)),
        tx.select().from(remittanceTransfers).where(eq10(remittanceTransfers.paymentId, paymentId))
      ]);
      if (!payment || payment.direction !== "out") {
        throw new ApiHttpError(400, "Only Pay Out transactions can have a delivery leg.");
      }
      if (!remit || remit.status !== "Active") {
        throw new ApiHttpError(400, "Choose an active remittance company.");
      }
      if (existing) {
        throw new ApiHttpError(400, "This payment already has a delivery leg.");
      }
      const [created] = await tx.insert(remittanceTransfers).values({
        paymentId,
        remittanceId,
        status,
        sentDate: /^\d{4}-\d{2}-\d{2}$/.test(String(b.sentDate || "")) ? b.sentDate : today(),
        confirmedDate: status === "SUCCESS" ? today() : null,
        notes: b.notes ? String(b.notes).slice(0, 4e3) : null
      }).returning();
      if (status === "SUCCESS") {
        await tx.update(payments).set({ approvalStatus: "SENT_TO_VENDOR" }).where(eq10(payments.id, paymentId));
      }
      return created;
    });
    res.status(201).json({ transfer: leg });
  } catch (error) {
    if (error instanceof ApiHttpError) {
      return res.status(error.status).json({ error: error.message });
    }
    console.error(error);
    res.status(500).json({ error: "Unable to save delivery leg." });
  }
});
apiRouter.patch("/transfers", async (req, res) => {
  try {
    await ensureSeed();
    const b = req.body || {};
    const id = parsePositiveInt(b.id);
    const status = String(b.status || "");
    if (!id || !TRANSFER_STATUSES.includes(status)) {
      return res.status(400).json({ error: "Delivery leg and status are required." });
    }
    const updated = await db.transaction(async (tx) => {
      const [leg] = await tx.select().from(remittanceTransfers).where(eq10(remittanceTransfers.id, id));
      if (!leg) throw new ApiHttpError(404, "Delivery leg not found.");
      await tx.execute(sql10`SELECT pg_advisory_xact_lock(7303, ${leg.paymentId})`);
      if (leg.status === "SUCCESS") {
        throw new ApiHttpError(400, "A successful delivery is final and cannot change.");
      }
      if (leg.status === "PENDING" && status === "PENDING") {
        return leg;
      }
      const [saved] = await tx.update(remittanceTransfers).set({
        status,
        confirmedDate: status === "SUCCESS" ? today() : null,
        notes: b.notes !== void 0 ? b.notes ? String(b.notes).slice(0, 4e3) : null : leg.notes
      }).where(eq10(remittanceTransfers.id, id)).returning();
      if (status === "SUCCESS") {
        await tx.update(payments).set({ approvalStatus: "SENT_TO_VENDOR" }).where(eq10(payments.id, leg.paymentId));
      }
      return saved;
    });
    res.json({ transfer: updated });
  } catch (error) {
    if (error instanceof ApiHttpError) {
      return res.status(error.status).json({ error: error.message });
    }
    console.error(error);
    res.status(500).json({ error: "Unable to update delivery leg." });
  }
});
apiRouter.get("/settings", async (_req, res) => {
  try {
    res.json({ settings: await getSettings({ assetMode: "url" }) });
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: "Unable to load settings." });
  }
});
var ALLOWED_BRANDING_KINDS = /* @__PURE__ */ new Set(["logo", "favicon", "stamp", "signature"]);
apiRouter.get("/settings/asset/:kind", async (req, res) => {
  try {
    const kind = String(req.params.kind || "").toLowerCase();
    if (!ALLOWED_BRANDING_KINDS.has(kind)) {
      return res.status(404).json({ error: "Branding asset not found." });
    }
    const asset = await getCompanyBrandingAsset(kind);
    if (!asset) {
      return res.status(404).json({ error: "Branding asset is empty." });
    }
    const quotedEtag = `"${asset.etag}"`;
    res.setHeader("ETag", quotedEtag);
    res.setHeader("Cache-Control", "public, max-age=300, stale-while-revalidate=3600");
    res.setHeader("X-Content-Type-Options", "nosniff");
    const ifNoneMatch = String(req.headers["if-none-match"] || "").replace(/W\//g, "").trim();
    if (ifNoneMatch === quotedEtag || ifNoneMatch === asset.etag) {
      return res.status(304).end();
    }
    res.setHeader("Content-Type", asset.mimeType);
    res.setHeader("Content-Length", String(asset.buffer.length));
    return res.send(asset.buffer);
  } catch (error) {
    console.error("Branding asset error:", error);
    return res.status(500).json({ error: "Unable to load branding asset." });
  }
});
apiRouter.post("/settings", async (req, res) => {
  try {
    const b = req.body;
    const patch = {};
    if (b.visaProducts !== void 0) {
      if (!Array.isArray(b.visaProducts) || !b.visaProducts.length || b.visaProducts.length > 12) {
        return res.status(400).json({ error: "Provide 1\u201312 visa products." });
      }
      const cleaned = b.visaProducts.map((x) => String(x ?? "").trim().slice(0, 60)).filter(Boolean);
      if (!cleaned.length || new Set(cleaned).size !== cleaned.length) {
        return res.status(400).json({ error: "Product names must be unique and non-empty." });
      }
      patch.visaProducts = cleaned;
    }
    if (b.fullGroup !== void 0) {
      const v = Math.floor(Number(b.fullGroup));
      if (!Number.isFinite(v) || v < 1 || v > 500) {
        return res.status(400).json({ error: "Full group must be 1\u2013500 pax." });
      }
      patch.fullGroup = v;
    }
    if (b.chargeSeat !== void 0) {
      const v = Number(b.chargeSeat);
      if (!Number.isFinite(v) || v < 0 || v > 1e9) {
        return res.status(400).json({ error: "Charge seat must be a valid amount." });
      }
      patch.chargeSeat = v;
    }
    if (b.hppVisaOnly !== void 0) {
      const v = Number(b.hppVisaOnly);
      if (!Number.isFinite(v) || v < 0 || v > 1e9) {
        return res.status(400).json({ error: "HPP Visa Only must be a valid amount." });
      }
      patch.hppVisaOnly = v;
    }
    if (b.companyProfile !== void 0) {
      if (!b.companyProfile || typeof b.companyProfile !== "object" || Array.isArray(b.companyProfile)) {
        return res.status(400).json({ error: "Provide a valid company profile." });
      }
      const limits = {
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
        termsText: 2e3,
        importantNotice: 240,
        logoData: 4e6,
        faviconData: 2e6,
        stampData: 4e6,
        signatureData: 4e6,
        signerName: 180,
        signerRole: 180
      };
      const rawProfile = b.companyProfile;
      const imageFieldKinds = {
        logoData: "logo",
        faviconData: "favicon",
        stampData: "stamp",
        signatureData: "signature"
      };
      for (const [imgKey, kind] of Object.entries(imageFieldKinds)) {
        const rawVal = String(rawProfile[imgKey] ?? "").trim();
        if (rawVal && !isBrandingAssetRef(rawVal, kind) && !sanitizeSafeImageDataUrl(rawVal, limits[imgKey])) {
          return res.status(400).json({
            error: `Format atau ukuran gambar "${imgKey}" tidak valid. Gunakan PNG, JPG, WEBP, atau ICO.`
          });
        }
      }
      const cleaned = Object.fromEntries(
        Object.entries(limits).map(([key, max]) => {
          const kind = imageFieldKinds[key];
          if (kind) {
            const rawVal = String(rawProfile[key] ?? "").trim();
            return [key, isBrandingAssetRef(rawVal, kind) ? rawVal : sanitizeSafeImageDataUrl(rawVal, max)];
          }
          return [key, String(rawProfile[key] ?? "").trim().slice(0, max)];
        })
      );
      if (!cleaned.companyName) {
        return res.status(400).json({ error: "Company display name is required." });
      }
      patch.companyProfile = cleaned;
    }
    if (b.documentDesign !== void 0) {
      if (!b.documentDesign || typeof b.documentDesign !== "object" || Array.isArray(b.documentDesign)) {
        return res.status(400).json({ error: "Provide valid document design settings." });
      }
      patch.documentDesign = normalizeDocumentDesign(b.documentDesign);
    }
    if (b.hotelMaster !== void 0) {
      if (!Array.isArray(b.hotelMaster) || b.hotelMaster.length > 500) {
        return res.status(400).json({ error: "Provide up to 500 valid hotel master entries." });
      }
      const cleanedHotels = sanitizeHotelMasterList(b.hotelMaster);
      if (!cleanedHotels.length) {
        return res.status(400).json({ error: "Provide at least 1 valid hotel entry with a non-empty name." });
      }
      patch.hotelMaster = cleanedHotels;
    }
    res.json({ settings: await saveSettings(patch, { assetMode: "url" }) });
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: "Unable to save settings." });
  }
});
apiRouter.get("/settings/backup", async (_req, res) => {
  try {
    const backup = await getCompanyFullBackup();
    const dateStr = (/* @__PURE__ */ new Date()).toISOString().slice(0, 10);
    res.setHeader("Content-Type", "application/json");
    res.setHeader("Content-Disposition", `attachment; filename="tamima-backup-${dateStr}.json"`);
    res.setHeader("Cache-Control", "private, no-store");
    res.send(JSON.stringify(backup, null, 2));
  } catch (error) {
    console.error("Backup error:", error);
    res.status(500).json({ error: "Gagal membuat file backup database." });
  }
});
apiRouter.post("/settings/new-company", async (req, res) => {
  try {
    const b = req.body || {};
    const companyProfile = b.companyProfile;
    if (!companyProfile || typeof companyProfile !== "object") {
      return res.status(400).json({ error: "Profil perusahaan baru wajib diisi." });
    }
    const companyName = String(companyProfile.companyName || "").trim().slice(0, 180);
    if (!companyName) {
      return res.status(400).json({ error: "Nama Perusahaan Baru wajib diisi." });
    }
    const confirmText = String(b.confirmText || "").trim().toUpperCase();
    if (confirmText !== "MULAI BARU" && confirmText !== companyName.toUpperCase()) {
      return res.status(400).json({
        error: "Konfirmasi wajib diisi. Ketik MULAI BARU atau nama perusahaan baru untuk melanjutkan."
      });
    }
    const options = {
      companyProfile: {
        companyName,
        legalName: String(companyProfile.legalName || companyName).trim().slice(0, 180),
        registrationNumber: String(companyProfile.registrationNumber || "").trim().slice(0, 100),
        taxNumber: String(companyProfile.taxNumber || "").trim().slice(0, 100),
        email: String(companyProfile.email || "").trim().slice(0, 180),
        phone: String(companyProfile.phone || "").trim().slice(0, 80),
        fax: String(companyProfile.fax || "-").trim().slice(0, 40),
        website: String(companyProfile.website || "").trim().slice(0, 180),
        address: String(companyProfile.address || "").trim().slice(0, 400),
        city: String(companyProfile.city || "").trim().slice(0, 100),
        country: String(companyProfile.country || "Indonesia").trim().slice(0, 100),
        postalCode: String(companyProfile.postalCode || "").trim().slice(0, 24),
        bankName: String(companyProfile.bankName || "").trim().slice(0, 120),
        bankAccountName: String(companyProfile.bankAccountName || "").trim().slice(0, 180),
        bankAccountNumber: String(companyProfile.bankAccountNumber || "").trim().slice(0, 80),
        iban: String(companyProfile.iban || "").trim().slice(0, 80),
        invoiceFooter: String(companyProfile.invoiceFooter || "").trim().slice(0, 500),
        productDetail: String(companyProfile.productDetail || "").trim().slice(0, 800),
        termsText: String(companyProfile.termsText || "").trim().slice(0, 2e3),
        importantNotice: String(companyProfile.importantNotice || "").trim().slice(0, 240),
        logoData: isBrandingAssetRef(companyProfile.logoData, "logo") ? String(companyProfile.logoData).trim() : sanitizeSafeImageDataUrl(companyProfile.logoData, 4e6),
        faviconData: isBrandingAssetRef(companyProfile.faviconData, "favicon") ? String(companyProfile.faviconData).trim() : sanitizeSafeImageDataUrl(companyProfile.faviconData, 2e6),
        stampData: isBrandingAssetRef(companyProfile.stampData, "stamp") ? String(companyProfile.stampData).trim() : sanitizeSafeImageDataUrl(companyProfile.stampData, 4e6),
        signatureData: isBrandingAssetRef(companyProfile.signatureData, "signature") ? String(companyProfile.signatureData).trim() : sanitizeSafeImageDataUrl(companyProfile.signatureData, 4e6),
        signerName: String(companyProfile.signerName || "Pimpinan Perusahaan").trim().slice(0, 180),
        signerRole: String(companyProfile.signerRole || "Direktur").trim().slice(0, 180)
      },
      clearBookingsAndInvoices: b.clearBookingsAndInvoices !== false,
      clearHhrRecords: b.clearHhrRecords !== false,
      clearParties: Boolean(b.clearParties),
      resetAccountsToCleanDefault: b.resetAccountsToCleanDefault !== false,
      resetVisaDefaults: Boolean(b.resetVisaDefaults),
      actor: String(b.actor || "Administrator").trim().slice(0, 100)
    };
    const result = await setAsNewCompany(options);
    res.json({
      message: `Perusahaan "${companyName}" berhasil disetel. Database siap digunakan dari awal.`,
      ...result
    });
  } catch (error) {
    console.error("Set as new company error:", error);
    res.status(500).json({ error: "Gagal mengatur perusahaan baru. Silakan coba lagi." });
  }
});
apiRouter.get("/documents", async (req, res) => {
  try {
    await ensureSeed();
    const page = Math.max(1, Math.floor(Number(req.query.page || 1)));
    const pageSize = Math.min(30, Math.max(5, Math.floor(Number(req.query.pageSize || 15))));
    const type = String(req.query.type || "").toUpperCase();
    const q = String(req.query.q || "").trim().slice(0, 120);
    const filterBookingId = req.query.bookingId ? parsePositiveInt(req.query.bookingId) : null;
    const filters = [];
    if (filterBookingId) filters.push(eq10(documents.bookingId, filterBookingId));
    if (TYPES.includes(type)) filters.push(eq10(documents.documentType, type));
    if (q) {
      const pattern = `%${q.replace(/[%_]/g, "\\$&")}%`;
      filters.push(
        or2(
          ilike(documents.documentNumber, pattern),
          ilike(documents.title, pattern),
          ilike(documents.description, pattern)
        )
      );
    }
    const where = filters.length ? and6(...filters) : void 0;
    const [rawItems, totals] = await Promise.all([
      db.select({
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
        invoiceData: sql10`CASE WHEN ${documents.invoiceData} IS NOT NULL THEN regexp_replace(${documents.invoiceData}, '"(logoData|stampData|signatureData|faviconData)"\\s*:\\s*"data:[^"]*"', '"\\1":""', 'g') ELSE NULL END`,
        createdAt: documents.createdAt
      }).from(documents).where(where).orderBy(desc6(documents.createdAt), desc6(documents.id)).limit(pageSize).offset((page - 1) * pageSize),
      db.select({ total: count() }).from(documents).where(where)
    ]);
    const items = rawItems.map(({ invoiceData, ...rest }) => {
      let hasInvoiceData = false;
      let invoiceTotal = null;
      let invoiceCurrency = null;
      if (invoiceData) {
        hasInvoiceData = true;
        try {
          const parsed = JSON.parse(invoiceData);
          if (parsed && typeof parsed === "object") {
            const rawTotal = parsed.total ?? parsed.totalAmount ?? parsed.amount;
            const numTotal = rawTotal !== void 0 && rawTotal !== null ? Number(rawTotal) : NaN;
            if (Number.isFinite(numTotal)) invoiceTotal = numTotal;
            if (typeof parsed.currency === "string" && parsed.currency.trim()) {
              invoiceCurrency = parsed.currency.trim();
            }
          }
        } catch {
        }
      }
      return {
        ...rest,
        invoiceData: null,
        hasInvoiceData,
        invoiceTotal,
        invoiceCurrency
      };
    });
    res.json({ documents: items, total: Number(totals[0]?.total || 0), page, pageSize });
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: "Unable to load booking documents." });
  }
});
apiRouter.get("/documents/:id", async (req, res) => {
  try {
    await ensureSeed();
    const id = parsePositiveInt(req.params.id);
    if (!id) return res.status(400).json({ error: "Invalid document ID." });
    const [doc] = await db.select({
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
      createdAt: documents.createdAt
    }).from(documents).where(eq10(documents.id, id)).limit(1);
    if (!doc) return res.status(404).json({ error: "Document not found." });
    res.json({ document: doc });
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: "Unable to load document details." });
  }
});
apiRouter.post("/documents", async (req, res) => {
  try {
    await ensureSeed();
    const company = (await getSettings({ assetMode: "data" })).companyProfile;
    const resolveDocAsset = (incoming, fallbackRaw, kind) => {
      if (incoming === void 0 || isBrandingAssetRef(incoming, kind)) {
        return sanitizeSafeImageDataUrl(fallbackRaw, 4e6);
      }
      return sanitizeSafeImageDataUrl(incoming, 4e6);
    };
    const body = req.body || {};
    const documentType = String(body.documentType || "").toUpperCase();
    const bookingId = parsePositiveInt(body.bookingId);
    if (!TYPES.includes(documentType)) {
      return res.status(400).json({ error: "Choose a valid document type." });
    }
    if (!bookingId) {
      return res.status(400).json({ error: "Every document must be linked to a valid booking." });
    }
    const [booking] = await db.select().from(bookings).where(eq10(bookings.id, bookingId));
    if (!booking) {
      return res.status(400).json({ error: "Every document must be linked to a booking." });
    }
    const issueDate = /^\d{4}-\d{2}-\d{2}$/.test(String(body.issueDate || "")) ? String(body.issueDate) : day();
    let title = String(body.title || "").trim().slice(0, 180);
    let description = body.description ? String(body.description).trim().slice(0, 4e3) : null;
    let partyId = null;
    if (body.partyId !== void 0 && body.partyId !== null && body.partyId !== "") {
      const parsedPartyId = parsePositiveInt(body.partyId);
      if (!parsedPartyId) {
        return res.status(400).json({ error: "Selected client/vendor ID is invalid." });
      }
      partyId = parsedPartyId;
    } else if (documentType === "INVOICE" || documentType === "CL" || documentType === "RECEIPT") {
      partyId = booking.clientId;
    }
    let invoiceData = null;
    let fileName = null;
    let mimeType = null;
    let fileSize = null;
    let fileData = null;
    if (partyId) {
      const [party] = await db.select().from(parties).where(eq10(parties.id, partyId));
      if (!party) return res.status(400).json({ error: "Selected client/vendor was not found." });
    }
    const bookingDetails = parseServiceDetails(booking.serviceDetails);
    const bookingRate = Number(bookingDetails.manualExchangeRate) > 0 ? Number(bookingDetails.manualExchangeRate) : void 0;
    const bookingTenor = bookingDetails.paymentTenor;
    const [clientRows, bookingPayments] = documentType === "INVOICE" || documentType === "CL" || documentType === "RECEIPT" ? await Promise.all([
      booking.clientId ? db.select().from(parties).where(eq10(parties.id, booking.clientId)) : Promise.resolve([]),
      db.select().from(payments).where(eq10(payments.bookingId, bookingId))
    ]) : [[], []];
    const client = clientRows[0] || null;
    if (documentType === "INVOICE") {
      const input = body.invoiceData && typeof body.invoiceData === "object" ? body.invoiceData : {};
      const rawRequestedCur = String(input.currency || input.fxPair || booking.clientCurrency || booking.currency || "SAR").toUpperCase();
      if (!CURRENCIES3.includes(rawRequestedCur)) {
        return res.status(400).json({ error: "Choose a supported invoice currency." });
      }
      const fxPair = normalizeInvoiceCurrency(rawRequestedCur);
      const rawItems = Array.isArray(input.lineItems) ? input.lineItems.slice(0, 50) : [];
      const lineItems = rawItems.length ? rawItems.map(
        (item, index2) => computeLine({
          itemNo: String(item.itemNo || index2 + 1),
          description: String(item.description || ""),
          quantity: Number(item.quantity ?? item.qty),
          unit: String(item.unit || ""),
          checkIn: String(item.checkIn || ""),
          checkOut: String(item.checkOut || ""),
          day: Number(item.day),
          price: Number(item.price ?? item.unitPrice),
          discount: Number(item.discount)
        })
      ) : buildInvoiceLinesFromBooking(booking);
      if (!lineItems.length) {
        return res.status(400).json({ error: "Add at least one invoice line item." });
      }
      const fxRate = fxPair === "IDR" ? 1 : Number(input.fxRate ?? bookingRate ?? 0) || getDefaultManualRate(fxPair);
      const paidInIdr = bookingPayments.filter((p) => String(p.direction || "").toLowerCase() === "in").reduce((sum, p) => sum + (Number(p.baseAmount) || 0), 0);
      const deposit = input.deposit !== void 0 && input.deposit !== "" ? Number(input.deposit) || 0 : Math.round(paidInIdr);
      const safeLogo = resolveDocAsset(input.logoData, company.logoData, "logo");
      const safeStamp = resolveDocAsset(input.stampData, company.stampData, "stamp");
      const safeSignature = resolveDocAsset(input.signatureData, company.signatureData, "signature");
      const baseSnapshot = buildInvoiceFromBooking({
        booking,
        payments: bookingPayments,
        client,
        company,
        issueDate,
        dueDate: /^\d{4}-\d{2}-\d{2}$/.test(String(input.dueDate || "")) ? String(input.dueDate) : void 0,
        fxPair,
        fxRate,
        deposit,
        lineItems,
        overrides: {
          poNumber: String(input.poNumber || "").trim().slice(0, 60),
          refPo: String(input.refPo || input.poNumber || booking.reference).trim().slice(0, 60),
          customerName: String(input.customerName || input.billToName || client?.picName || client?.name || "").trim().slice(0, 180),
          customerCompany: String(input.customerCompany || client?.name || "").trim().slice(0, 180),
          customerCity: String(input.customerCity || client?.city || "").trim().slice(0, 100),
          customerPoNote: String(input.customerPoNote || "").trim().slice(0, 240),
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
          billToName: String(input.billToName || client?.name || "").trim().slice(0, 180),
          billToAddress: String(input.billToAddress || client?.billingAddress || client?.address || "").trim().slice(0, 400),
          billToEmail: String(input.billToEmail || client?.email || "").trim().slice(0, 180),
          billToTaxNumber: String(input.billToTaxNumber || client?.taxNumber || "").trim().slice(0, 100),
          productDetail: String(input.productDetail || company.productDetail || DEFAULT_PRODUCT_DETAIL).trim().slice(0, 800),
          terms: String(input.terms || company.termsText || DEFAULT_INVOICE_TERMS).trim().slice(0, 2e3),
          notes: String(input.notes || "").trim().slice(0, 2e3),
          importantNotice: String(input.importantNotice || company.importantNotice || DEFAULT_IMPORTANT_NOTICE).trim().slice(0, 240),
          preparedBy: String(input.preparedBy || "").trim().slice(0, 80),
          approvedBy: String(input.approvedBy || company.signerName || "").trim().slice(0, 80),
          receivedBy: String(input.receivedBy || client?.picName || client?.name || "").trim().slice(0, 80),
          logoData: safeLogo || void 0,
          stampData: safeStamp || void 0,
          signatureData: safeSignature || void 0,
          signerName: input.signerName !== void 0 ? String(input.signerName) : company.signerName,
          signerRole: input.signerRole !== void 0 ? String(input.signerRole) : company.signerRole,
          signedAt: safeSignature ? String(input.signedAt || (/* @__PURE__ */ new Date()).toISOString()) : void 0,
          paymentTenor: input.paymentTenor && typeof input.paymentTenor === "object" ? input.paymentTenor : bookingTenor,
          manualExchangeRate: fxPair === "IDR" ? 1 : Number(input.manualExchangeRate) > 0 ? Number(input.manualExchangeRate) : fxRate
        }
      });
      title = title || `Invoice \xB7 ${booking.reference}`;
      description = description || `Invoice for ${booking.service} booking ${booking.reference}`;
      invoiceData = JSON.stringify(baseSnapshot);
      partyId = booking.clientId;
    } else if (documentType === "CL") {
      const input = body.clData || body.invoiceData || {};
      const safeLogo = resolveDocAsset(input.logoData, company.logoData, "logo");
      const safeStamp = resolveDocAsset(input.stampData, company.stampData, "stamp");
      const safeSignature = resolveDocAsset(input.signatureData, company.signatureData, "signature");
      const snapshot = buildClFromBooking({
        booking,
        payments: bookingPayments,
        client,
        company,
        letterDate: issueDate,
        overrides: {
          ...input,
          logoData: safeLogo || void 0,
          stampData: safeStamp || void 0,
          signatureData: safeSignature || void 0,
          signerName: input.signerName !== void 0 ? String(input.signerName) : company.signerName,
          signerRole: input.signerRole !== void 0 ? String(input.signerRole) : company.signerRole,
          signedAt: safeSignature ? String(input.signedAt || (/* @__PURE__ */ new Date()).toISOString()) : void 0
        }
      });
      title = title || `Confirmation Letter (CL) \xB7 ${booking.reference}`;
      description = description || `Surat Konfirmasi Layanan untuk booking ${booking.reference}`;
      invoiceData = JSON.stringify(snapshot);
      partyId = booking.clientId;
    } else if (documentType === "RECEIPT") {
      const input = body.receiptData || body.invoiceData || {};
      const requestedPaymentId = parsePositiveInt(body.paymentId ?? input.paymentId);
      const matchedPayment = requestedPaymentId ? bookingPayments.find((p) => p.id === requestedPaymentId) || null : null;
      const receiptPartyId = matchedPayment?.partyId || partyId || booking.clientId;
      const receiptParty = receiptPartyId === booking.clientId ? client : receiptPartyId ? (await db.select().from(parties).where(eq10(parties.id, receiptPartyId)))[0] || client : client;
      const safeLogo = resolveDocAsset(input.logoData, company.logoData, "logo");
      const safeStamp = resolveDocAsset(input.stampData, company.stampData, "stamp");
      const safeSignature = resolveDocAsset(input.signatureData, company.signatureData, "signature");
      const snapshot = buildReceiptFromBookingOrPayment({
        booking,
        payment: matchedPayment,
        payments: bookingPayments,
        party: receiptParty,
        company,
        receiptDate: issueDate,
        amount: input.amount !== void 0 && input.amount !== "" ? Number(input.amount) : void 0,
        currency: input.currency ? String(input.currency) : void 0,
        paymentMethod: input.paymentMethod ? String(input.paymentMethod) : void 0,
        termin: input.termin !== void 0 ? input.termin : matchedPayment?.termin,
        forPayment: input.forPayment ? String(input.forPayment) : void 0,
        notes: input.notes ? String(input.notes) : void 0,
        overrides: {
          ...input,
          logoData: safeLogo || void 0,
          stampData: safeStamp || void 0,
          signatureData: safeSignature || void 0,
          signerName: input.signerName !== void 0 ? String(input.signerName) : company.signerName,
          signerRole: input.signerRole !== void 0 ? String(input.signerRole) : company.signerRole,
          signedAt: safeSignature ? String(input.signedAt || (/* @__PURE__ */ new Date()).toISOString()) : void 0
        }
      });
      title = title || `Kwitansi Kas (Receipt) \xB7 ${booking.reference}`;
      description = description || `Kwitansi resmi tanda terima pembayaran booking ${booking.reference}`;
      invoiceData = JSON.stringify(snapshot);
      partyId = receiptParty?.id || booking.clientId;
    } else {
      if (!title) return res.status(400).json({ error: "Document title is required." });
      const dataUrl = String(body.fileData || "");
      const match = dataUrl.match(
        /^data:([A-Za-z0-9.+-]+\/[A-Za-z0-9.+-]+);base64,([A-Za-z0-9+/]*={0,2})$/
      );
      if (!match) {
        return res.status(400).json({ error: "Select a PDF, image, Word, Excel, or text file from your device." });
      }
      mimeType = match[1].toLowerCase();
      if (!ALLOWED_OTHER_DOC_MIME.has(mimeType)) {
        return res.status(400).json({
          error: "Format file tidak didukung. Gunakan PDF, PNG, JPG, WEBP, CSV, TXT, Word, atau Excel."
        });
      }
      const buffer = Buffer.from(match[2], "base64");
      if (buffer.length === 0 || buffer.length > MAX_UPLOAD_BYTES) {
        return res.status(400).json({ error: "Ukuran file harus antara 1 byte dan 8 MB." });
      }
      fileSize = buffer.length;
      fileName = safeFileName(body.fileName || "booking-document");
      fileData = dataUrl;
    }
    const year = Number(issueDate.slice(0, 4));
    const reference = booking.reference.toUpperCase().replace(/[^A-Z0-9-]/g, "-").replace(/-+/g, "-").slice(0, 55);
    const result = await db.transaction(async (tx) => {
      await tx.execute(
        sql10`SELECT pg_advisory_xact_lock(0, hashtext(${`tamima-doc-${bookingId}-${documentType}-${year}`}))`
      );
      const [seqRow] = await tx.select({ value: count() }).from(documents).where(
        and6(
          eq10(documents.bookingId, bookingId),
          eq10(documents.documentType, documentType),
          sql10`EXTRACT(YEAR FROM ${documents.issueDate}) = ${year}`
        )
      );
      const sequence = Number(seqRow?.value || 0) + 1;
      const documentNumber = `${PREFIX[documentType]}-${year}-${reference}-${String(sequence).padStart(3, "0")}`;
      const [saved] = await tx.insert(documents).values({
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
        invoiceData
      }).returning();
      return saved;
    });
    res.status(201).json({ document: result });
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: "Unable to save document. Please retry." });
  }
});
apiRouter.get("/documents/:id/export", async (req, res) => {
  try {
    const id = parsePositiveInt(req.params.id);
    if (!id) return res.status(400).json({ error: "Invalid invoice ID." });
    const [doc] = await db.select({
      documentNumber: documents.documentNumber,
      documentType: documents.documentType,
      invoiceData: documents.invoiceData
    }).from(documents).where(eq10(documents.id, id)).limit(1);
    if (!doc || doc.documentType !== "INVOICE" || !doc.invoiceData) {
      return res.status(404).json({ error: "Invoice not found." });
    }
    let parsed;
    try {
      parsed = JSON.parse(doc.invoiceData);
    } catch {
      return res.status(422).json({ error: "Invoice data is malformed." });
    }
    const invoice = normalizeInvoice(parsed);
    const xml = invoiceToXls(invoice, doc.documentNumber);
    const name = `${doc.documentNumber.replace(/[^\w.-]+/g, "_")}.xls`;
    res.setHeader("Content-Type", "application/vnd.ms-excel;charset=utf-8");
    res.setHeader("Content-Disposition", `attachment; filename="${name}"`);
    res.setHeader("X-Content-Type-Options", "nosniff");
    res.setHeader("Cache-Control", "private, no-store");
    res.send(xml);
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: "Invoice export failed" });
  }
});
apiRouter.get("/documents/:id/file", async (req, res) => {
  try {
    const id = parsePositiveInt(req.params.id);
    if (!id) return res.status(400).json({ error: "Invalid document ID." });
    const [doc] = await db.select({
      fileName: documents.fileName,
      mimeType: documents.mimeType,
      fileData: documents.fileData
    }).from(documents).where(eq10(documents.id, id)).limit(1);
    if (!doc?.fileData || !doc.mimeType) {
      return res.status(404).json({ error: "Stored file not found." });
    }
    if (!ALLOWED_OTHER_DOC_MIME.has(doc.mimeType.toLowerCase())) {
      return res.status(400).json({ error: "Unsupported stored file type." });
    }
    const match = doc.fileData.match(
      /^data:([A-Za-z0-9.+-]+\/[A-Za-z0-9.+-]+);base64,([A-Za-z0-9+/]*={0,2})$/
    );
    if (!match) return res.status(400).json({ error: "Stored file is invalid." });
    const name = String(doc.fileName || "booking-document").replace(/[^a-zA-Z0-9._-]/g, "_");
    res.setHeader("Content-Type", doc.mimeType.toLowerCase());
    res.setHeader("Content-Disposition", `attachment; filename="${name}"`);
    res.setHeader("X-Content-Type-Options", "nosniff");
    res.setHeader("Content-Security-Policy", "sandbox");
    res.setHeader("Cache-Control", "private, no-store");
    res.send(Buffer.from(match[2], "base64"));
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: "File download failed" });
  }
});
apiRouter.post("/assistant", async (req, res) => {
  try {
    const body = req.body || {};
    const raw = String(body.message || "").trim().slice(0, 500);
    const role = body.role === "finance" ? "finance" : "operator";
    if (!raw) {
      return res.json({
        reply: "Ketik perintah, mis. `/cek BK-2026-001`. Ketik `/help` untuk panduan.",
        updated: false
      });
    }
    const [cmd, ...rest] = raw.split(/\s+/);
    const command = cmd.toLowerCase();
    const HELP = `**PAYMENT ASSISTANT \u2014 PANDUAN COMMAND**
\`/cek [Booking ID / Nama Client]\`
Cek tagihan, riwayat termin, sisa & status.
Contoh: \`/cek BK-2026-001\`
\`/bayar_client [Booking ID] [Nominal] [Termin ke-N]\`
Catat pembayaran client. Otomatis hitung sisa & buat record terverifikasi.
\`/approve [Booking ID] [Termin ke-N]\` _(role Finance)_
Setujui pembayaran termin oleh Finance.
\`/bayar_vendor [Booking ID] [Nominal SAR] [Kurs]\`
Bayar vendor via remittance (default kurs ${ASIA_SPECIAL_RATE.toLocaleString("id-ID")}).
\`/list\` \u2014 daftar booking & status pembayaran.
\`/setting_group [full N] [charge N] [hpp N]\`
Lihat/ubah Full Grup, Charge Seat (USD) & HPP Visa Only (USD).`;
    if (command === "/help" || command === "/start" || command === "help") {
      return res.json({ reply: HELP, updated: false });
    }
    await ensureSeed();
    if (command === "/setting_group") {
      const settings = await getSettings();
      if (!rest.length) {
        return res.json({
          reply: `**SETTING VISA + ARMADA SAAT INI**
- Full Grup: **${settings.fullGroup} pax**
- Charge Seat: **USD ${settings.chargeSeat}**
- HPP Visa Only: **USD ${settings.hppVisaOnly}**`,
          updated: false
        });
      }
      const argsText = rest.join(" ");
      const fullMatch = argsText.match(/full\s+(\d+)/i);
      const chargeMatch = argsText.match(/charge\s+(\d+(?:\.\d+)?)/i);
      const hppMatch = argsText.match(/hpp\s+(\d+(?:\.\d+)?)/i);
      const patch = {};
      if (fullMatch) {
        const fg = Math.floor(Number(fullMatch[1]));
        if (fg < 1 || fg > 500) {
          return res.json({ reply: "Full grup harus antara 1 sampai 500 pax.", updated: false });
        }
        patch.fullGroup = fg;
      }
      if (chargeMatch) {
        const cs = Number(chargeMatch[1]);
        if (!Number.isFinite(cs) || cs < 0 || cs > 1e9) {
          return res.json({ reply: "Charge seat harus bernilai >= 0.", updated: false });
        }
        patch.chargeSeat = cs;
      }
      if (hppMatch) {
        const hv = Number(hppMatch[1]);
        if (!Number.isFinite(hv) || hv < 0 || hv > 1e9) {
          return res.json({ reply: "HPP Visa Only harus bernilai >= 0.", updated: false });
        }
        patch.hppVisaOnly = hv;
      }
      if (!Object.keys(patch).length) {
        return res.json({
          reply: "Format: `/setting_group full 45 charge 4000 hpp 200`",
          updated: false
        });
      }
      const next = await saveSettings(patch);
      return res.json({
        reply: `Pengaturan Visa + Armada diperbarui:
- Full Grup: **${next.fullGroup} pax**
- Charge Seat: **USD ${next.chargeSeat}**
- HPP Visa Only: **USD ${next.hppVisaOnly}**`,
        updated: true
      });
    }
    if (command === "/list") {
      const [allBookings, allParties, allPayments] = await Promise.all([
        db.select().from(bookings).orderBy(desc6(bookings.invoiceDate), desc6(bookings.id)).limit(20),
        db.select({ id: parties.id, name: parties.name }).from(parties),
        db.select({ bookingId: payments.bookingId, direction: payments.direction, amount: payments.amount }).from(payments)
      ]);
      if (!allBookings.length) {
        return res.json({ reply: "Belum ada booking tercatat.", updated: false });
      }
      const partyNameById = new Map(allParties.map((p) => [p.id, p.name]));
      const totalsByBooking = /* @__PURE__ */ new Map();
      for (const p of allPayments) {
        if (!p.bookingId) continue;
        const entry = totalsByBooking.get(p.bookingId) ?? { inSum: 0, outSum: 0 };
        if (p.direction === "in") entry.inSum += n(p.amount);
        else if (p.direction === "out") entry.outSum += n(p.amount);
        totalsByBooking.set(p.bookingId, entry);
      }
      const lines = ["**DAFTAR BOOKING & STATUS**", ""];
      for (const b of allBookings.slice(0, 12)) {
        const clientName = (b.clientId ? partyNameById.get(b.clientId) : void 0) || "-";
        const t = totalsByBooking.get(b.id) ?? { inSum: 0, outSum: 0 };
        lines.push(`- **${b.reference}** \u2014 ${clientName} \u2014 ${b.service}`);
        lines.push(
          `  Client: \`${t.inSum >= n(b.sell) ? "PAID" : t.inSum > 0 ? "PARTIAL" : "UNPAID"}\` \u2014 Vendor: \`${t.outSum >= n(b.hpp) ? "PAID" : t.outSum > 0 ? "PARTIAL" : "UNPAID"}\``
        );
      }
      lines.push("", "Ketik `/cek [Booking ID]` untuk rincian.");
      return res.json({ reply: lines.join("\n"), updated: false });
    }
    if (command === "/cek" || command === "/check") {
      const query = rest.join(" ").trim().toLowerCase();
      if (!query) {
        return res.json({
          reply: "Format: `/cek [Booking ID / Nama Client]`\nContoh: `/cek BK-2026-001`",
          updated: false
        });
      }
      const [allBookings, allParties] = await Promise.all([
        db.select().from(bookings),
        db.select({ id: parties.id, name: parties.name }).from(parties)
      ]);
      const partyNameById = new Map(allParties.map((p) => [p.id, p.name]));
      const b = allBookings.find(
        (row) => row.reference.toLowerCase().includes(query) || (row.clientId ? partyNameById.get(row.clientId) || "" : "").toLowerCase().includes(query)
      );
      if (!b) {
        return res.json({
          reply: `Booking atau client **"${query}"** tidak ditemukan. Coba \`/list\` untuk melihat daftar.`,
          updated: false
        });
      }
      const bookingPayments = await db.select().from(payments).where(eq10(payments.bookingId, b.id));
      const paidIn = bookingPayments.filter((p) => p.direction === "in").reduce((s, p) => s + n(p.amount), 0);
      const paidOut = bookingPayments.filter((p) => p.direction === "out").reduce((s, p) => s + n(p.amount), 0);
      const sellCur = b.clientCurrency || b.currency;
      const costCur = b.vendorCurrency || b.currency;
      const reply = [
        `**FINANCIAL SUMMARY & PAYMENT STATUS**`,
        `**Booking ID:** ${b.reference} | **Agent:** ${(b.clientId ? partyNameById.get(b.clientId) : void 0) || "-"}`,
        `---`,
        `**1. SISI CLIENT / AGENT (INBOUND)**`,
        `- Total Tagihan: ${sellCur} ${Number(b.sell).toLocaleString("id-ID")}`,
        `- Sudah Dibayar: ${sellCur} ${paidIn.toLocaleString("id-ID")}`,
        `- **Sisa Tagihan Client: ${sellCur} ${Math.max(0, n(b.sell) - paidIn).toLocaleString("id-ID")}**`,
        ``,
        `**2. SISI VENDOR (OUTBOUND)**`,
        `- Total Tagihan ${(b.vendorId ? partyNameById.get(b.vendorId) : void 0) || "Vendor"}: ${costCur} ${Number(b.hpp).toLocaleString("id-ID")}`,
        `- Sudah Dibayar: ${costCur} ${paidOut.toLocaleString("id-ID")}`,
        `- **Sisa Tagihan Vendor: ${costCur} ${Math.max(0, n(b.hpp) - paidOut).toLocaleString("id-ID")}**`
      ].join("\n");
      return res.json({ reply, updated: false });
    }
    if (command === "/bayar_client") {
      const [refArg, amountArg, terminArg] = rest;
      const amount = Number(amountArg);
      if (!refArg || !Number.isFinite(amount) || amount <= 0) {
        return res.json({
          reply: "Format: `/bayar_client [Booking ID] [Nominal] [Termin ke-N opsional]`",
          updated: false
        });
      }
      const [b] = await db.select().from(bookings).where(ilike(bookings.reference, `%${refArg.trim().replace(/[%_]/g, "\\$&")}%`)).limit(1);
      if (!b || !b.clientId) {
        return res.json({ reply: `Booking "${refArg}" atau client terkait tidak ditemukan.`, updated: false });
      }
      if (isBookingCancelled(b)) {
        return res.json({ reply: `Booking ${b.reference} berstatus Cancelled dan tidak dapat menerima pembayaran.`, updated: false });
      }
      const clientPartyId = b.clientId;
      const cur = b.clientCurrency || b.currency;
      const details = parseServiceDetails(b.serviceDetails);
      const rate = cur === "IDR" ? 1 : Number(details.manualExchangeRate) > 0 ? Number(details.manualExchangeRate) : getDefaultManualRate(cur);
      const assetAccounts = await db.select().from(accounts).where(eq10(accounts.type, "ASSET"));
      const targetAccount = assetAccounts.find((a) => a.currency === cur) || assetAccounts[0];
      if (!targetAccount) {
        return res.json({ reply: "Akun kas/bank ASSET belum tersedia.", updated: false });
      }
      const result = await db.transaction(async (tx) => {
        await tx.execute(sql10`SELECT pg_advisory_xact_lock(7302, ${b.id})`);
        const existingIn = await tx.select().from(payments).where(and6(eq10(payments.bookingId, b.id), eq10(payments.direction, "in")));
        const paid = computeBookingSideProgress(b, existingIn, "in").paidOriginal;
        if (paid + amount > n(b.sell) + 1e-3) {
          return { error: `Nominal melebihi sisa tagihan (${cur} ${Math.max(0, n(b.sell) - paid).toLocaleString("id-ID")}).` };
        }
        const activeExistingIn = existingIn.filter((p) => !isPaymentVoidedOrReversal(p));
        const maxTermin = activeExistingIn.reduce((m, p) => Math.max(m, p.termin || 0), 0);
        const parsedTermin = terminArg ? parsePositiveInt(terminArg) : null;
        const termin = parsedTermin || maxTermin + 1;
        if (activeExistingIn.some((p) => p.termin === termin)) {
          return { error: `Termin ${termin} sudah tercatat untuk sisi client.` };
        }
        const number = `PIN-${(/* @__PURE__ */ new Date()).getFullYear().toString().slice(2)}-${randomUUID().slice(0, 6).toUpperCase()}`;
        const [saved] = await tx.insert(payments).values({
          number,
          direction: "in",
          transactionDate: today(),
          partyId: clientPartyId,
          bookingId: b.id,
          description: `Pembayaran client Termin ${termin} \xB7 ${b.reference}`,
          currency: cur,
          amount: amount.toFixed(2),
          actualRate: rate.toFixed(4),
          baseAmount: (Math.round(amount * rate * 100) / 100).toFixed(2),
          originCurrency: cur,
          originRate: rate.toFixed(4),
          originAmount: amount.toFixed(2),
          method: "Bank Transfer",
          accountId: targetAccount.id,
          termin,
          approvalStatus: role === "finance" ? "APPROVED" : "PENDING_APPROVAL"
        }).returning();
        return { saved, sisa: Math.max(0, n(b.sell) - (paid + amount)), termin };
      });
      if ("error" in result) {
        return res.json({ reply: result.error, updated: false });
      }
      return res.json({
        reply: `Pembayaran **${result.saved.number}** (Termin ${result.termin}) dicatat sebesar **${cur} ${amount.toLocaleString("id-ID")}** (${result.saved.approvalStatus}). Sisa tagihan: **${cur} ${result.sisa.toLocaleString("id-ID")}**.`,
        updated: true
      });
    }
    if (command === "/approve") {
      if (role !== "finance") {
        return res.json({
          reply: "Aksi `/approve` hanya tersedia untuk role **Finance**. Ubah role ke Finance di kanan atas.",
          updated: false
        });
      }
      const [refArg, terminArg] = rest;
      const termin = parsePositiveInt(terminArg);
      if (!refArg || !termin) {
        return res.json({ reply: "Format: `/approve [Booking ID] [Termin ke-N]`", updated: false });
      }
      const [b] = await db.select().from(bookings).where(ilike(bookings.reference, `%${refArg.trim().replace(/[%_]/g, "\\$&")}%`)).limit(1);
      if (!b) return res.json({ reply: `Booking "${refArg}" tidak ditemukan.`, updated: false });
      const [target] = await db.select().from(payments).where(and6(eq10(payments.bookingId, b.id), eq10(payments.termin, termin), eq10(payments.direction, "in"))).limit(1);
      if (!target) {
        return res.json({ reply: `Pembayaran client Termin ${termin} pada ${b.reference} tidak ditemukan.`, updated: false });
      }
      if (target.approvalStatus === "APPROVED") {
        return res.json({
          reply: `Pembayaran **${target.number}** (${b.reference} Termin ${termin}) sudah berstatus **APPROVED**.`,
          updated: false
        });
      }
      await db.update(payments).set({ approvalStatus: "APPROVED" }).where(eq10(payments.id, target.id));
      return res.json({
        reply: `Pembayaran **${target.number}** (${b.reference} Termin ${termin}) telah **APPROVED** oleh Finance.`,
        updated: true
      });
    }
    if (command === "/bayar_vendor") {
      const [refArg, amountArg, rateArg] = rest;
      const amount = Number(amountArg);
      if (!refArg || !Number.isFinite(amount) || amount <= 0) {
        return res.json({
          reply: "Format: `/bayar_vendor [Booking ID] [Nominal] [Kurs opsional]`",
          updated: false
        });
      }
      const [b] = await db.select().from(bookings).where(ilike(bookings.reference, `%${refArg.trim().replace(/[%_]/g, "\\$&")}%`)).limit(1);
      if (!b || !b.vendorId) return res.json({ reply: `Booking "${refArg}" atau vendor terkait tidak ditemukan.`, updated: false });
      if (isBookingCancelled(b)) {
        return res.json({ reply: `Booking ${b.reference} berstatus Cancelled dan tidak dapat menerima payout vendor.`, updated: false });
      }
      const vendorPartyId = b.vendorId;
      const cur = b.vendorCurrency || b.currency;
      const customRate = rateArg ? Number(rateArg) : NaN;
      const rate = cur === "IDR" ? 1 : Number.isFinite(customRate) && customRate > 0 ? customRate : ASIA_SPECIAL_RATE;
      const [assetAccounts, activeRemits] = await Promise.all([
        db.select().from(accounts).where(eq10(accounts.type, "ASSET")),
        db.select().from(remittances).where(eq10(remittances.status, "Active")).limit(1)
      ]);
      const targetAccount = assetAccounts.find((a) => a.currency === cur) || assetAccounts[0];
      if (!targetAccount) {
        return res.json({ reply: "Akun kas/bank ASSET belum tersedia.", updated: false });
      }
      const remit = activeRemits[0] || null;
      const result = await db.transaction(async (tx) => {
        await tx.execute(sql10`SELECT pg_advisory_xact_lock(7302, ${b.id})`);
        const allPay = await tx.select().from(payments).where(eq10(payments.bookingId, b.id));
        const guard = evaluateVendorPayoutGuard({
          bookingPayments: allPay,
          sellCurrency: b.clientCurrency || b.currency,
          costCurrency: cur,
          payoutAmount: amount,
          payoutRate: rate
        });
        if (!guard.allowed && guard.reason) {
          return { error: guard.reason };
        }
        const existingOut = allPay.filter((p) => p.direction === "out");
        const outTotal = computeBookingSideProgress(b, existingOut, "out").paidOriginal;
        if (outTotal + amount > n(b.hpp) + 1e-3) {
          return { error: `Nominal melebihi sisa HPP vendor (${cur} ${Math.max(0, n(b.hpp) - outTotal).toLocaleString("id-ID")}).` };
        }
        const activeExistingOut = existingOut.filter((p) => !isPaymentVoidedOrReversal(p));
        const maxTermin = activeExistingOut.reduce((m, p) => Math.max(m, p.termin || 0), 0);
        const number = `POUT-${(/* @__PURE__ */ new Date()).getFullYear().toString().slice(2)}-${randomUUID().slice(0, 6).toUpperCase()}`;
        const [saved] = await tx.insert(payments).values({
          number,
          direction: "out",
          transactionDate: today(),
          partyId: vendorPartyId,
          bookingId: b.id,
          description: `Pembayaran vendor via ${remit ? remit.name : "Bank Transfer"} \xB7 ${b.reference}`,
          currency: cur,
          amount: amount.toFixed(2),
          actualRate: rate.toFixed(4),
          baseAmount: (Math.round(amount * rate * 100) / 100).toFixed(2),
          originCurrency: cur,
          originRate: rate.toFixed(4),
          originAmount: amount.toFixed(2),
          method: remit ? "Remittance" : "Bank Transfer",
          accountId: targetAccount.id,
          termin: maxTermin + 1,
          approvalStatus: "APPROVED"
        }).returning();
        if (remit) {
          await tx.insert(remittanceTransfers).values({
            paymentId: saved.id,
            remittanceId: remit.id,
            status: "PENDING",
            sentDate: today(),
            notes: `Auto-created via Assistant (${number})`
          });
        }
        return { saved, sisaHpp: Math.max(0, n(b.hpp) - (outTotal + amount)) };
      });
      if ("error" in result) {
        return res.json({ reply: result.error, updated: false });
      }
      return res.json({
        reply: `Pembayaran vendor **${result.saved.number}** dicatat sebesar **${cur} ${amount.toLocaleString("id-ID")}** (kurs ${rate.toLocaleString("id-ID")}). Sisa HPP vendor: **${cur} ${result.sisaHpp.toLocaleString("id-ID")}**.`,
        updated: true
      });
    }
    return res.json({
      reply: `Perintah **"${cmd}"** tidak dikenali. Ketik \`/help\` untuk melihat daftar command.`,
      updated: false
    });
  } catch (error) {
    console.error(error);
    res.status(500).json({ reply: "Terjadi kesalahan sistem. Coba lagi.", updated: false });
  }
});
apiRouter.get("/hhr/manage", async (_req, res) => {
  try {
    res.json(await getHhrManageData());
  } catch (error) {
    if (error instanceof HhrManageInputError) return res.status(400).json({ error: error.message });
    console.error(error);
    res.status(500).json({ error: "Tidak dapat memuat data manajemen HHR." });
  }
});
apiRouter.post("/hhr/import", async (req, res) => {
  try {
    const body = req.body || {};
    const auditActor = String(body.actor || "System (import)").trim().slice(0, 120) || "System (import)";
    const rawFiles = Array.isArray(body.files) ? body.files : [];
    if (!rawFiles.length || rawFiles.length > 10) {
      return res.status(400).json({ error: "Pilih 1 hingga 10 file tiket (PDF/JPG/JPEG/PNG/WEBP)." });
    }
    const files = [];
    for (const file of rawFiles) {
      const dataUrl = String(file?.fileData ?? "");
      const match = dataUrl.match(/^data:([A-Za-z0-9.+-]+\/[A-Za-z0-9.+-]+);base64,([A-Za-z0-9+/]*={0,2})$/);
      if (!match) return res.status(400).json({ error: `File ${safeFileName(file?.fileName)} tidak valid.` });
      const mimeType = match[1].toLowerCase();
      if (!ALLOWED_HHR_IMPORT_MIME.has(mimeType)) {
        return res.status(400).json({ error: `Format file ${safeFileName(file?.fileName)} harus PDF, PNG, JPG, atau WEBP.` });
      }
      const buffer = Buffer.from(match[2], "base64");
      if (buffer.length === 0 || buffer.length > MAX_UPLOAD_BYTES) {
        return res.status(400).json({ error: `Ukuran file ${safeFileName(file?.fileName)} harus antara 1 byte dan 8 MB.` });
      }
      files.push({
        fileName: safeFileName(file?.fileName),
        originalFileName: String(file?.fileName ?? "").slice(0, 1024),
        mimeType,
        fileData: dataUrl
      });
    }
    let bookingCode;
    let created = false;
    if (body.bookingCode) {
      bookingCode = normalizeBookingCode(body.bookingCode);
      if (!bookingCode) {
        return res.status(400).json({ error: "Booking code tidak valid." });
      }
    } else {
      bookingCode = `HHR-IMP-${day().replace(/-/g, "")}-${randomUUID().slice(0, 4).toUpperCase()}`;
      await createHhrBooking({
        bookingCode,
        originalBookingCode: null,
        source: "IMPORT",
        currency: "SAR",
        status: "DRAFT",
        notes: "Dibuat otomatis dari import tiket HHR"
      });
      created = true;
    }
    const tree = await getHhrBookingTreeByCode(bookingCode);
    const saved = [];
    for (const file of files) {
      const doc = await addHhrSourceDocument(tree.booking.id, {
        documentType: file.mimeType === "application/pdf" ? "PDF" : "IMAGE",
        fileName: file.fileName,
        originalFileName: file.originalFileName,
        uploadedBy: auditActor,
        mimeType: file.mimeType,
        fileData: file.fileData,
        source: "IMPORT",
        processingStatus: "UPLOADED",
        notes: "Import tiket HHR"
      });
      saved.push({
        id: doc.id,
        fileName: doc.fileName,
        mimeType: doc.mimeType,
        fileSize: doc.fileSize,
        documentType: doc.documentType,
        checksum: doc.checksum,
        createdAt: doc.createdAt
      });
      await recordHhrAudit({
        event: "UPLOAD",
        actor: auditActor,
        bookingCode,
        sourceDocumentId: doc.id,
        entityId: doc.id,
        entityType: "source_document",
        result: "STORED",
        detail: `${doc.fileName} tersimpan sebagai dokumen sumber.`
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
        documents: finalTree.documents.length
      }
    });
  } catch (error) {
    if (error?.message === "Booking code is required.") {
      return res.status(400).json({ error: "Booking code tidak valid." });
    }
    console.error(error);
    res.status(500).json({ error: "Import tiket HHR gagal diproses." });
  }
});
apiRouter.post("/hhr/qr/extract", async (req, res) => {
  try {
    const sourceDocumentId = parsePositiveInt(req.body?.sourceDocumentId);
    if (!sourceDocumentId) return res.status(400).json({ error: "ID dokumen sumber tidak valid." });
    const extraction = await extractQrForSourceDocument(sourceDocumentId);
    await updateHhrSourceDocumentProcessing(extraction.sourceDocumentId, {
      pageCount: extraction.pagesTotal,
      processingStatus: extraction.truncated ? "QR_PARTIAL" : "QR_PROCESSED"
    });
    res.status(extraction.alreadyExtracted ? 200 : 201).json({ extraction });
  } catch (error) {
    if (error instanceof HhrQrNotFoundError) return res.status(404).json({ error: error.message });
    if (error instanceof HhrQrInputError) return res.status(400).json({ error: error.message });
    if (error instanceof QrProcessingError) return res.status(422).json({ error: error.message });
    console.error(error);
    res.status(500).json({ error: "Ekstraksi QR gagal." });
  }
});
apiRouter.get("/hhr/qr/extract", async (req, res) => {
  try {
    const id = parsePositiveInt(req.query.sourceDocumentId);
    if (!id) return res.status(400).json({ error: "ID dokumen sumber tidak valid." });
    res.json({ extraction: await getHhrQrExtraction(id) });
  } catch (error) {
    if (error instanceof HhrQrNotFoundError) return res.status(404).json({ error: error.message });
    if (error instanceof HhrQrInputError) return res.status(400).json({ error: error.message });
    console.error(error);
    res.status(500).json({ error: "Failed to get QR extraction" });
  }
});
apiRouter.get("/hhr/qr/:id/image", async (req, res) => {
  try {
    const id = parsePositiveInt(req.params.id);
    if (!id) return res.status(400).json({ error: "Invalid QR asset ID." });
    const image = await readHhrQrOriginalImage(id);
    if (!image) return res.status(404).json({ error: "QR image not found." });
    res.setHeader("Content-Type", image.mimeType);
    res.setHeader("Content-Length", String(image.bytes.length));
    res.setHeader("X-Content-Type-Options", "nosniff");
    res.setHeader("Content-Security-Policy", "sandbox");
    res.setHeader("Content-Disposition", `inline; filename="${image.fileName.replace(/[^a-zA-Z0-9._-]/g, "_")}"`);
    res.setHeader("Cache-Control", "private, max-age=31536000, immutable");
    res.send(image.bytes);
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: "Unable to read the QR image." });
  }
});
apiRouter.post("/hhr/ocr/extract", async (req, res) => {
  try {
    const sourceDocumentId = parsePositiveInt(req.body?.sourceDocumentId);
    if (!sourceDocumentId) return res.status(400).json({ error: "ID dokumen sumber tidak valid." });
    const extraction = await extractOcrForSourceDocument(sourceDocumentId);
    await updateHhrSourceDocumentProcessing(extraction.sourceDocumentId, {
      pageCount: extraction.pagesTotal,
      processingStatus: extraction.complete ? "OCR_PROCESSED" : "OCR_PARTIAL"
    });
    res.status(extraction.newlyProcessed > 0 ? 201 : 200).json({ extraction });
  } catch (error) {
    if (error instanceof HhrOcrNotFoundError) return res.status(404).json({ error: error.message });
    if (error instanceof HhrOcrInputError) return res.status(400).json({ error: error.message });
    if (error instanceof OcrProcessingError) return res.status(422).json({ error: error.message });
    console.error(error);
    res.status(500).json({ error: "Ekstraksi OCR gagal." });
  }
});
apiRouter.get("/hhr/ocr/extract", async (req, res) => {
  try {
    const id = parsePositiveInt(req.query.sourceDocumentId);
    if (!id) return res.status(400).json({ error: "ID dokumen sumber tidak valid." });
    res.json({ extraction: await getHhrOcrExtraction(id, { includeRaw: req.query.raw === "1" }) });
  } catch (error) {
    if (error instanceof HhrOcrNotFoundError) return res.status(404).json({ error: error.message });
    if (error instanceof HhrOcrInputError) return res.status(400).json({ error: error.message });
    console.error(error);
    res.status(500).json({ error: "Failed to get OCR extraction" });
  }
});
apiRouter.post("/hhr/ocr/page/:id/manual", async (req, res) => {
  try {
    const id = parsePositiveInt(req.params.id);
    if (!id) return res.status(400).json({ error: "ID halaman OCR tidak valid." });
    const body = req.body || {};
    const result = await updateHhrOcrPageManualFields(id, body.fields || {}, body.actor);
    res.json({ ok: true, ...result });
  } catch (error) {
    if (error instanceof HhrOcrNotFoundError) return res.status(404).json({ error: error.message });
    if (error instanceof HhrOcrInputError) return res.status(400).json({ error: error.message });
    console.error(error);
    res.status(500).json({ error: "Gagal menyimpan input manual OCR." });
  }
});
apiRouter.post("/hhr/reconcile", async (req, res) => {
  try {
    const body = req.body || {};
    let sourceDocumentId;
    if (body.sourceDocumentId !== void 0 && body.sourceDocumentId !== null && body.sourceDocumentId !== "") {
      const parsed = parsePositiveInt(body.sourceDocumentId);
      if (!parsed) return res.status(400).json({ error: "ID dokumen sumber tidak valid." });
      sourceDocumentId = parsed;
    }
    const scope = {
      ...sourceDocumentId ? { sourceDocumentId } : {},
      ...body.groupCode ? { groupCode: String(body.groupCode) } : {}
    };
    res.json({ result: await reconcileScope(scope) });
  } catch (error) {
    if (error instanceof HhrReconcileNotFoundError) return res.status(404).json({ error: error.message });
    if (error instanceof HhrReconcileInputError) return res.status(400).json({ error: error.message });
    console.error(error);
    res.status(500).json({ error: "Rekonsiliasi gagal." });
  }
});
apiRouter.get("/hhr/reconcile", async (req, res) => {
  try {
    const bookingCode = req.query.bookingCode;
    if (bookingCode) {
      return res.json({ booking: await getReconciledBooking(bookingCode) });
    }
    let sourceDocumentId;
    if (req.query.sourceDocumentId !== void 0 && req.query.sourceDocumentId !== "") {
      const parsed = parsePositiveInt(req.query.sourceDocumentId);
      if (!parsed) return res.status(400).json({ error: "ID dokumen sumber tidak valid." });
      sourceDocumentId = parsed;
    }
    const scope = {
      ...sourceDocumentId ? { sourceDocumentId } : {},
      ...req.query.groupCode ? { groupCode: String(req.query.groupCode) } : {}
    };
    res.json({ result: await getReconciliationForScope(scope) });
  } catch (error) {
    if (error instanceof HhrReconcileNotFoundError) return res.status(404).json({ error: error.message });
    if (error instanceof HhrReconcileInputError) return res.status(400).json({ error: error.message });
    console.error(error);
    res.status(500).json({ error: "Failed to get reconciliation" });
  }
});
apiRouter.post("/hhr/scan", async (req, res) => {
  try {
    const body = req.body;
    const outcome = await performScan({
      payload: body?.payload ? String(body.payload) : void 0,
      fileData: body?.fileData ? String(body.fileData) : void 0,
      fileName: body?.fileName ? String(body.fileName) : void 0,
      scanner: String(body?.scanner ?? ""),
      gate: String(body?.gate ?? ""),
      scanDate: body?.scanDate ? String(body.scanDate) : void 0,
      expectedRoute: body?.expectedRoute ? String(body.expectedRoute) : void 0
    });
    res.json({ scan: outcome });
  } catch (error) {
    if (error instanceof ScanInputError) return res.status(400).json({ error: error.message });
    console.error(error);
    res.status(500).json({ error: "Pemindaian gagal." });
  }
});
apiRouter.get("/hhr/scan", async (req, res) => {
  try {
    const limit = Number(req.query.limit || 50);
    const [history, total] = await Promise.all([listScanHistory(limit), countScans()]);
    res.json({ history, total });
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: "Failed to get scan history" });
  }
});
apiRouter.get("/hhr/tickets", async (_req, res) => {
  try {
    res.json(await listHhrTicketViews());
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: "Tidak dapat memuat daftar tiket HHR." });
  }
});
apiRouter.get("/hhr/tickets/group/:bookingCode", async (req, res) => {
  try {
    const bookingCode = String(req.params.bookingCode || "").trim();
    if (!bookingCode) return res.status(400).json({ error: "Booking code diperlukan." });
    const tickets = await getHhrTicketViewsByBookingCode(bookingCode);
    res.json({ bookingCode, count: tickets.length, tickets });
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: "Tidak dapat memuat tiket grup." });
  }
});
apiRouter.get("/hhr/tickets/:id", async (req, res) => {
  try {
    const id = parsePositiveInt(req.params.id);
    if (!id) return res.status(400).json({ error: "ID tiket tidak valid." });
    res.json({ ticket: await getHhrTicketView(id) });
  } catch (error) {
    if (error instanceof HhrTicketNotFoundError) return res.status(404).json({ error: error.message });
    if (error instanceof HhrTicketInputError) return res.status(400).json({ error: error.message });
    console.error(error);
    res.status(500).json({ error: "Tidak dapat memuat tiket." });
  }
});
apiRouter.post("/hhr/tickets/:id/price", async (req, res) => {
  try {
    const id = parsePositiveInt(req.params.id);
    if (!id) return res.status(400).json({ error: "ID tiket tidak valid." });
    const body = req.body || {};
    const updated = await updateHhrTicketPrice(id, body, body.actor);
    res.json({ ok: true, ticket: updated });
  } catch (error) {
    if (error instanceof HhrTicketNotFoundError) return res.status(404).json({ error: error.message });
    if (error instanceof HhrTicketInputError) return res.status(400).json({ error: error.message });
    console.error(error);
    res.status(500).json({ error: "Gagal mengubah harga voucher." });
  }
});
apiRouter.post("/hhr/tickets/:id/edit", async (req, res) => {
  try {
    const id = parsePositiveInt(req.params.id);
    if (!id) return res.status(400).json({ error: "ID tiket tidak valid." });
    const body = req.body || {};
    const updated = await updateHhrTicketFields(id, body.fields || body, body.actor);
    res.json({ ok: true, ticket: updated });
  } catch (error) {
    if (error instanceof HhrTicketNotFoundError) return res.status(404).json({ error: error.message });
    if (error instanceof HhrTicketInputError) return res.status(400).json({ error: error.message });
    console.error(error);
    res.status(500).json({ error: "Gagal memperbarui detail tiket." });
  }
});
apiRouter.post("/hhr/tickets/batch-edit", async (req, res) => {
  try {
    const body = req.body || {};
    const bookingCode = String(body.bookingCode || "").trim();
    let ticketIds = Array.isArray(body.ticketIds) ? Array.from(new Set(body.ticketIds.map(Number).filter((n2) => Number.isInteger(n2) && n2 > 0))) : [];
    const fields = body.fields || {};
    const actor = String(body.actor || "Operator").trim();
    if (ticketIds.length === 0 && bookingCode) {
      const groupTickets = await getHhrTicketViewsByBookingCode(bookingCode);
      ticketIds = groupTickets.map((t) => t.id);
    }
    if (ticketIds.length === 0) {
      return res.status(400).json({ error: "Pilih minimal 1 tiket atau tentukan booking code untuk diedit." });
    }
    if (ticketIds.length > 50) {
      return res.status(400).json({ error: "Maksimal 50 tiket per operasi batch edit." });
    }
    const updatedTickets = await db.transaction(async (tx) => {
      const results = [];
      for (const id of ticketIds) {
        const updated = await updateHhrTicketFields(id, fields, actor, tx);
        results.push(updated);
      }
      return results;
    });
    await recordHhrAudit({
      event: "MANUAL_REVIEW",
      actor: actor || "Operator",
      bookingCode: bookingCode || (updatedTickets[0]?.bookingCode ?? null),
      result: "CONFIRMED",
      detail: `Batch edit berhasil untuk ${updatedTickets.length} tiket rombongan. Field: ${Object.keys(fields).join(", ")}. Ekstraksi QR asli 100% utuh & tidak diubah.`
    }).catch(() => void 0);
    res.json({
      ok: true,
      count: updatedTickets.length,
      ticketIds,
      tickets: updatedTickets,
      message: `${updatedTickets.length} tiket grup berhasil diperbarui serentak. QR ekstraksi asli tetap 100% utuh & terlindungi.`
    });
  } catch (error) {
    if (error instanceof HhrTicketNotFoundError) return res.status(404).json({ error: error.message });
    if (error instanceof HhrTicketInputError) return res.status(400).json({ error: error.message });
    console.error(error);
    res.status(500).json({ error: "Gagal memperbarui tiket grup secara massal." });
  }
});
apiRouter.get("/hhr/tickets/group/:bookingCode/pdf", async (req, res) => {
  try {
    const bookingCode = String(req.params.bookingCode || "").trim();
    if (!bookingCode) return res.status(400).json({ error: "Booking code diperlukan." });
    const views = await getHhrTicketViewsByBookingCode(bookingCode);
    if (!views.length) return res.status(404).json({ error: "Tidak ada tiket untuk booking code ini." });
    if (views.length > 50) {
      return res.status(400).json({ error: "Maksimal 50 tiket per ekspor PDF rombongan." });
    }
    const mergedPdf = await PDFDocument2.create();
    mergedPdf.setTitle(`Tamima HHR Group Tickets ${bookingCode}`);
    mergedPdf.setAuthor("TAMIMA Business Operations");
    mergedPdf.setSubject(`Merged HHR group tickets for booking ${bookingCode} (${views.length} tickets)`);
    mergedPdf.setCreator("TAMIMA Business Operations");
    mergedPdf.setProducer("TAMIMA HHR Ticket Export");
    const hideFare = req.query.hideFare === "1" || req.query.hideFare === "true";
    for (const view of views) {
      const images = [];
      for (const asset of view.qr.assets.slice(0, 4)) {
        const original = await readHhrQrOriginalImage(asset.id);
        if (original) {
          images.push({ asset, bytes: original.bytes });
        }
      }
      const { bytes } = await buildHhrTicketPdf(view, images, { hideFare });
      const ticketDoc = await PDFDocument2.load(bytes);
      const copiedPages = await mergedPdf.copyPages(ticketDoc, ticketDoc.getPageIndices());
      copiedPages.forEach((page) => mergedPdf.addPage(page));
    }
    const mergedBytes = await mergedPdf.save();
    const name = `TAMIMA-HHR-GROUP-${bookingCode.replace(/[^A-Za-z0-9._-]+/g, "_")}.pdf`;
    const inline = req.query.inline === "1";
    res.setHeader("Content-Type", "application/pdf");
    res.setHeader("Content-Length", String(mergedBytes.length));
    res.setHeader("Content-Disposition", `${inline ? "inline" : "attachment"}; filename="${name}"`);
    res.setHeader("X-Content-Type-Options", "nosniff");
    res.setHeader("Cache-Control", "private, no-store");
    res.send(Buffer.from(mergedBytes));
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: "Gagal membuat PDF rombongan." });
  }
});
apiRouter.post("/hhr/tickets/batch-archive", async (req, res) => {
  try {
    const body = req.body || {};
    const ticketIds = Array.isArray(body.ticketIds) ? Array.from(new Set(body.ticketIds.map(Number).filter((n2) => Number.isInteger(n2) && n2 > 0))) : [];
    if (typeof body.archived !== "boolean") {
      return res.status(400).json({ error: "Parameter archived harus boolean." });
    }
    const actor = String(body.actor || "Operator").trim();
    const result = await archiveHhrReconciliations(ticketIds, body.archived, actor);
    res.json({ ok: true, ...result });
  } catch (error) {
    if (error instanceof HhrTicketNotFoundError) return res.status(404).json({ error: error.message });
    if (error instanceof HhrTicketInputError) return res.status(400).json({ error: error.message });
    console.error("Batch archive HHR tickets error:", error);
    res.status(500).json({ error: "Gagal memproses arsip tiket HHR." });
  }
});
apiRouter.post("/hhr/tickets/batch-delete", async (req, res) => {
  try {
    const body = req.body || {};
    const ticketIds = Array.isArray(body.ticketIds) ? Array.from(new Set(body.ticketIds.map(Number).filter((n2) => Number.isInteger(n2) && n2 > 0))) : [];
    const actor = String(body.actor || "Operator").trim();
    const result = await deleteHhrReconciliations(ticketIds, actor);
    res.json({ ok: true, ...result });
  } catch (error) {
    if (error instanceof HhrTicketNotFoundError) return res.status(404).json({ error: error.message });
    if (error instanceof HhrTicketInputError) return res.status(400).json({ error: error.message });
    console.error("Batch delete HHR tickets error:", error);
    res.status(500).json({ error: "Gagal menghapus tiket HHR." });
  }
});
apiRouter.post("/hhr/tickets/batch-pdf", async (req, res) => {
  try {
    const body = req.body || {};
    const ticketIds = Array.isArray(body.ticketIds) ? Array.from(new Set(body.ticketIds.map(Number).filter((n2) => Number.isInteger(n2) && n2 > 0))) : [];
    if (!ticketIds.length) return res.status(400).json({ error: "Pilih minimal 1 tiket untuk diekspor ke PDF." });
    if (ticketIds.length > 50) return res.status(400).json({ error: "Maksimal 50 tiket per ekspor PDF gabungan." });
    const hideFare = body.hideFare === true || body.showFare === false;
    const mergedPdf = await PDFDocument2.create();
    mergedPdf.setTitle(`Tamima HHR Batch Tickets (${ticketIds.length} tickets)`);
    mergedPdf.setAuthor("TAMIMA Business Operations");
    mergedPdf.setSubject(`Merged HHR batch tickets (${ticketIds.length} selected tickets)`);
    mergedPdf.setCreator("TAMIMA Business Operations");
    mergedPdf.setProducer("TAMIMA HHR Ticket Export");
    for (const id of ticketIds) {
      const view = await getHhrTicketView(id);
      const images = [];
      for (const asset of view.qr.assets.slice(0, 4)) {
        const original = await readHhrQrOriginalImage(asset.id);
        if (original) {
          images.push({ asset, bytes: original.bytes });
        }
      }
      const { bytes } = await buildHhrTicketPdf(view, images, { hideFare });
      const ticketDoc = await PDFDocument2.load(bytes);
      const copiedPages = await mergedPdf.copyPages(ticketDoc, ticketDoc.getPageIndices());
      copiedPages.forEach((page) => mergedPdf.addPage(page));
    }
    const mergedBytes = await mergedPdf.save();
    const name = `TAMIMA-HHR-BATCH-${ticketIds.length}TIKETS.pdf`;
    res.setHeader("Content-Type", "application/pdf");
    res.setHeader("Content-Length", String(mergedBytes.length));
    res.setHeader("Content-Disposition", `attachment; filename="${name}"`);
    res.setHeader("X-Content-Type-Options", "nosniff");
    res.setHeader("Cache-Control", "private, no-store");
    res.send(Buffer.from(mergedBytes));
  } catch (error) {
    if (error instanceof HhrTicketNotFoundError) return res.status(404).json({ error: error.message });
    if (error instanceof HhrTicketInputError) return res.status(400).json({ error: error.message });
    console.error(error);
    res.status(500).json({ error: "Gagal membuat PDF gabungan tiket." });
  }
});
apiRouter.get("/hhr/tickets/:id/pdf", async (req, res) => {
  try {
    const id = parsePositiveInt(req.params.id);
    if (!id) return res.status(400).json({ error: "ID tiket tidak valid." });
    const view = await getHhrTicketView(id);
    const images = [];
    for (const asset of view.qr.assets.slice(0, 4)) {
      const original = await readHhrQrOriginalImage(asset.id);
      if (original) {
        images.push({ asset, bytes: original.bytes });
      }
    }
    const hideFare = req.query.hideFare === "1" || req.query.hideFare === "true";
    const { bytes, lossy, truncated } = await buildHhrTicketPdf(view, images, { hideFare });
    const name = `TAMIMA-HHR-${(view.ticketNumber ?? String(view.id)).replace(/[^A-Za-z0-9._-]+/g, "_")}.pdf`;
    const inline = req.query.inline === "1";
    res.setHeader("Content-Type", "application/pdf");
    res.setHeader("Content-Length", String(bytes.length));
    res.setHeader("Content-Disposition", `${inline ? "inline" : "attachment"}; filename="${name}"`);
    res.setHeader("X-Content-Type-Options", "nosniff");
    res.setHeader("X-Pdf-Lossy-Text", lossy ? "1" : "0");
    res.setHeader("X-Pdf-Truncated-Text", truncated ? "1" : "0");
    res.setHeader("Cache-Control", "private, no-store");
    res.send(Buffer.from(bytes));
  } catch (error) {
    if (error instanceof HhrTicketNotFoundError) return res.status(404).json({ error: error.message });
    if (error instanceof HhrTicketInputError) return res.status(400).json({ error: error.message });
    console.error(error);
    res.status(500).json({ error: "Gagal membuat PDF tiket." });
  }
});
apiRouter.get("/hhr/audit", async (req, res) => {
  try {
    const p = req.query;
    const result = await listHhrAudit({
      from: p.from,
      to: p.to,
      bookingCode: p.booking,
      passengerName: p.passenger,
      ticketNumber: p.ticket,
      result: p.result,
      gate: p.gate,
      actor: p.operator,
      event: p.event,
      limit: Number(p.limit || 200)
    });
    res.json(result);
  } catch (error) {
    if (error instanceof HhrAuditInputError) return res.status(400).json({ error: error.message });
    console.error(error);
    res.status(500).json({ error: "Riwayat audit HHR tidak dapat diproses." });
  }
});
apiRouter.post("/hhr/audit", async (req, res) => {
  try {
    const body = req.body;
    const event = String(body?.event ?? "");
    if (event !== "MANUAL_REVIEW" && event !== "PRINT") {
      return res.status(400).json({ error: "Hanya peristiwa MANUAL_REVIEW dan PRINT yang dapat dicatat dari layar." });
    }
    const entry = await recordHhrAudit({
      event,
      actor: String(body?.actor ?? ""),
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
      passengerName: body?.passengerName ?? null
    });
    res.status(201).json({ audit: entry });
  } catch (error) {
    if (error instanceof HhrAuditInputError) return res.status(400).json({ error: error.message });
    console.error(error);
    res.status(500).json({ error: "Riwayat audit HHR tidak dapat diproses." });
  }
});
function normalizeExcelCellValue(val) {
  if (val == null) return "";
  if (val instanceof Date || typeof val === "string" || typeof val === "number") return val;
  if (typeof val === "boolean") return val ? "TRUE" : "FALSE";
  if (typeof val === "object") {
    const obj = val;
    if ("result" in obj && obj.result !== void 0) {
      return normalizeExcelCellValue(obj.result);
    }
    if (Array.isArray(obj.richText)) {
      return obj.richText.map((rt) => String(rt?.text ?? "")).join("");
    }
    if ("text" in obj && obj.text !== void 0) {
      return String(obj.text);
    }
    if ("hyperlink" in obj && obj.text !== void 0) {
      return String(obj.text);
    }
  }
  return String(val);
}
function parseSpreadsheetXmlFallback(xmlText) {
  const rows = [];
  const rowMatches = xmlText.match(/<Row\b[^>]*>[\s\S]*?<\/Row>/gi) || [];
  for (const rowXml of rowMatches) {
    const cells = [];
    const cellMatches = rowXml.match(/<Cell\b[^>]*>[\s\S]*?<\/Cell>/gi) || [];
    for (const cellXml of cellMatches) {
      const dataMatch = cellXml.match(/<Data\b[^>]*>([\s\S]*?)<\/Data>/i);
      const raw = dataMatch ? dataMatch[1].replace(/&amp;/g, "&").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"').replace(/&apos;/g, "'").trim() : "";
      cells.push(raw);
    }
    if (cells.some((c) => c.length > 0)) rows.push(cells);
  }
  return rows;
}
apiRouter.post("/storage/scan", async (req, res) => {
  try {
    const body = req.body || {};
    const fileName = safeFileName(body.fileName || "master-document");
    const rawMime = String(body.mimeType || "").toLowerCase();
    const rawCategory = String(body.docCategory || "PASSPORT").toUpperCase();
    const docCategory = ["PASSPORT", "VISA", "TICKET", "VOUCHER", "OTHER"].includes(rawCategory) ? rawCategory : "PASSPORT";
    const rawBase64 = String(body.dataBase64 || "").trim();
    if (!rawBase64) {
      return res.status(400).json({ error: "Konten file (dataBase64) diperlukan untuk scanning." });
    }
    const base64Clean = rawBase64.includes(",") ? rawBase64.split(",").slice(1).join(",") : rawBase64;
    const bytes = Buffer.from(base64Clean, "base64");
    if (bytes.length < 1 || bytes.length > 15 * 1024 * 1024) {
      return res.status(400).json({ error: "Ukuran file harus antara 1 byte hingga 15 MB." });
    }
    const lower = fileName.toLowerCase();
    const isXlsx = lower.endsWith(".xlsx") || rawMime === "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet";
    const isXls = lower.endsWith(".xls") || rawMime === "application/vnd.ms-excel";
    const isCsv = lower.endsWith(".csv") || rawMime === "text/csv";
    const isPdf = lower.endsWith(".pdf") || rawMime === "application/pdf" || bytes.length >= 5 && bytes.subarray(0, 5).toString("latin1") === "%PDF-";
    const isWebp = lower.endsWith(".webp") || rawMime === "image/webp";
    const isImage = isWebp || lower.endsWith(".png") || lower.endsWith(".jpg") || lower.endsWith(".jpeg") || rawMime.startsWith("image/");
    if (isCsv) {
      const rows = parseCsvBufferToRows(bytes);
      const parsed = parseJamaahManifestFromSpreadsheetRows(rows, { docCategory, fileName });
      const result = {
        format: "CSV",
        detectedColumns: parsed.detectedColumns,
        entries: parsed.entries,
        rawPreviewLines: rows.slice(0, 15).map((r) => r.join(" | "))
      };
      return res.json(result);
    }
    if (isXlsx || isXls) {
      let collectedRows = [];
      const headText = bytes.subarray(0, 300).toString("utf8").trim();
      if (isXls && (headText.startsWith("<?xml") || headText.includes("<Workbook"))) {
        collectedRows = parseSpreadsheetXmlFallback(bytes.toString("utf8"));
      } else {
        try {
          const wb = new ExcelJS.Workbook();
          await wb.xlsx.load(bytes);
          wb.eachSheet((sheet) => {
            if (collectedRows.length > 0) return;
            const sheetRows = [];
            sheet.eachRow({ includeEmpty: false }, (row) => {
              const vals = Array.isArray(row.values) ? row.values.slice(1) : [];
              const normalized = vals.map(normalizeExcelCellValue);
              if (normalized.some((v) => String(v ?? "").trim().length > 0)) {
                sheetRows.push(normalized);
              }
            });
            if (sheetRows.length > 0) {
              collectedRows = sheetRows;
            }
          });
        } catch (xlsxErr) {
          if (isXls) {
            collectedRows = parseCsvBufferToRows(bytes);
          } else {
            throw xlsxErr;
          }
        }
      }
      const parsed = parseJamaahManifestFromSpreadsheetRows(collectedRows, { docCategory, fileName });
      const result = {
        format: "XLSX",
        detectedColumns: parsed.detectedColumns,
        entries: parsed.entries,
        rawPreviewLines: collectedRows.slice(0, 15).map((r) => r.map((c) => String(c ?? "").trim()).join(" | "))
      };
      return res.json(result);
    }
    if (isPdf || isImage) {
      if (isWebp) {
        const emptyWebp = {
          format: "IMAGE",
          detectedColumns: [],
          entries: [],
          ocrSummary: { pagesTotal: 1, engines: ["IMAGE"], meanConfidence: null },
          rawPreviewLines: ["Format WEBP tersimpan di Ruang Penyimpanan. Gunakan PDF, PNG, atau JPG untuk OCR otomatis."]
        };
        return res.json(emptyWebp);
      }
      const declaredMime = isPdf ? "application/pdf" : rawMime === "image/png" || lower.endsWith(".png") ? "image/png" : "image/jpeg";
      const ocrResult = await ocrFilePages(bytes, declaredMime, { mode: "auto", maxPages: 25 });
      const combinedText = ocrResult.pages.map((p) => p.rawText).join("\n");
      const confidences = ocrResult.pages.map((p) => p.meanConfidence).filter((c) => typeof c === "number");
      const avgConfidence = confidences.length ? Math.round(confidences.reduce((a, b) => a + b, 0) / confidences.length * 10) / 10 : 92;
      const parsed = parseJamaahManifestFromText(combinedText, {
        docCategory,
        fileName,
        meanConfidence: ocrResult.pages.some((p) => p.engine === "TEXT_LAYER") ? 98 : avgConfidence
      });
      const result = {
        format: isPdf ? "PDF" : "IMAGE",
        detectedColumns: ["Full Name", "Passport No", "Visa No", "Voucher / SPJ", "DOB", "Expiry", "Gender"],
        entries: parsed.entries,
        ocrSummary: {
          pagesTotal: ocrResult.pagesTotal,
          engines: Array.from(new Set(ocrResult.pages.map((p) => p.engine))),
          meanConfidence: ocrResult.pages.some((p) => p.engine === "TEXT_LAYER") ? 98 : avgConfidence
        },
        rawPreviewLines: parsed.rawPreviewLines
      };
      return res.json(result);
    }
    return res.status(400).json({
      error: "Format file tidak didukung untuk scanning. Gunakan XLSX, CSV, PDF, PNG, atau JPG."
    });
  } catch (error) {
    if (error instanceof OcrProcessingError) {
      return res.status(400).json({ error: error.message });
    }
    console.error("Master document scan error:", error);
    return res.status(500).json({ error: "Gagal memindai dokumen menjadi Manifestasi Data Jamaah." });
  }
});

// server.ts
import dotenv from "dotenv";
dotenv.config();
var __filename = fileURLToPath(import.meta.url);
var __dirname = path3.dirname(__filename);
async function createServer() {
  const app = express();
  const PORT = 3e3;
  app.disable("x-powered-by");
  app.use(compression({ threshold: 1024 }));
  app.use((_req, res, next) => {
    res.setHeader("X-Content-Type-Options", "nosniff");
    res.setHeader("Referrer-Policy", "strict-origin-when-cross-origin");
    res.setHeader("Permissions-Policy", "camera=(), microphone=(), geolocation=()");
    next();
  });
  app.use(express.json({ limit: "50mb" }));
  app.use(express.urlencoded({ extended: true, limit: "50mb" }));
  app.use((err, _req, res, next) => {
    if (err instanceof SyntaxError && "status" in err && err.status === 400 && "body" in err) {
      return res.status(400).json({ error: "Format payload JSON tidak valid." });
    }
    return next(err);
  });
  app.use("/api", (_req, res, next) => {
    res.setHeader("Cache-Control", "private, no-store");
    next();
  });
  app.use("/api", apiRouter);
  if (process.env.NODE_ENV !== "production") {
    const { createServer: createViteServer } = await import("vite");
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: "spa"
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path3.resolve(__dirname, "dist");
    app.use(
      "/assets",
      express.static(path3.join(distDir, "assets"), {
        maxAge: "1y",
        immutable: true,
        fallthrough: false
      })
    );
    app.use(
      express.static(distDir, {
        maxAge: "1h",
        setHeaders(res, filePath) {
          if (filePath.endsWith(".html")) {
            res.setHeader("Cache-Control", "no-cache");
          }
        }
      })
    );
    app.get("*", (_req, res) => {
      res.setHeader("Cache-Control", "no-cache");
      res.sendFile(path3.resolve(distDir, "index.html"));
    });
  }
  app.listen(PORT, "0.0.0.0", () => {
    console.log(`Server is running at http://0.0.0.0:${PORT}`);
  });
}
createServer().catch((err) => {
  console.error("Failed to start server:", err);
  process.exit(1);
});
