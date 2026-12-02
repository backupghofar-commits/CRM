import { pgTable, serial, varchar, text, numeric, timestamp, date, integer, boolean, uniqueIndex, index, foreignKey, type AnyPgColumn } from "drizzle-orm/pg-core";

export const users = pgTable("users", {
  id: serial("id").primaryKey(),
  uid: text("uid").notNull().unique(), // Firebase Auth UID
  email: text("email").notNull(),
  createdAt: timestamp("created_at").defaultNow(),
});

export const parties = pgTable("parties", {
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
  bankAccountNumber: varchar("bank_account_number", { length: 60 }),
});

export const accounts = pgTable("accounts", {
  id: serial("id").primaryKey(),
  code: varchar("code", { length: 20 }).notNull().unique(),
  name: varchar("name", { length: 120 }).notNull(),
  type: varchar("type", { length: 20 }).notNull(),
  currency: varchar("currency", { length: 10 }).notNull().default("IDR"),
  openingBalance: numeric("opening_balance", { precision: 20, scale: 2 }).notNull().default("0"),
});

export const bookings = pgTable(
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
    status: varchar("status", { length: 24 }).notNull().default("Confirmed"),
  },
  (t) => [
    index("idx_bookings_client_id").on(t.clientId),
    index("idx_bookings_vendor_id").on(t.vendorId),
    index("idx_bookings_invoice_date").on(t.invoiceDate),
  ]
);

export const payments = pgTable(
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
    createdAt: timestamp("created_at").defaultNow().notNull(),
  },
  (t) => [
    index("idx_payments_booking_id").on(t.bookingId),
    index("idx_payments_party_id").on(t.partyId),
    index("idx_payments_account_id").on(t.accountId),
    index("idx_payments_transaction_date").on(t.transactionDate),
  ]
);

export const remittances = pgTable("remittances", {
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
  feeNote: varchar("fee_note", { length: 240 }),
});

export const remittanceTransfers = pgTable(
  "remittance_transfers",
  {
    id: serial("id").primaryKey(),
    paymentId: integer("payment_id").references(() => payments.id).notNull().unique(),
    remittanceId: integer("remittance_id").references(() => remittances.id).notNull(),
    status: varchar("status", { length: 20 }).notNull().default("PENDING"),
    sentDate: date("sent_date").notNull(),
    confirmedDate: date("confirmed_date"),
    notes: text("notes"),
  },
  (t) => [index("idx_remittance_transfers_remittance_id").on(t.remittanceId)]
);

export const appSettings = pgTable("app_settings", {
  key: varchar("key", { length: 60 }).primaryKey(),
  value: text("value").notNull(),
});

export const documents = pgTable(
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
    createdAt: timestamp("created_at").defaultNow().notNull(),
  },
  (t) => [
    index("idx_documents_booking_id").on(t.bookingId),
    index("idx_documents_party_id").on(t.partyId),
  ]
);

/* ==========================================================================
   HHR (Haramain High Speed Railway) — ISOLATED DATA LAYER (PHASE 1)
   --------------------------------------------------------------------------
   Additive only. Existing tables above are untouched.
   Grouping hierarchy:  HHR Booking (booking_code)
                          -> HHR Passengers
                          -> HHR Tickets
                          -> HHR Source Documents
                          -> HHR QR Assets (original QR preserved per ticket)
   `booking_code` is the primary grouping key.
   Optional link to the existing operational booking (`bookings.id`) keeps the
   module backward-compatible without duplicating booking/passenger data.
   ========================================================================== */

export const hhrBookings = pgTable("hhr_bookings", {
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
  updatedAt: timestamp("updated_at").defaultNow().notNull(),
});

export const hhrPassengers = pgTable("hhr_passengers", {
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
  createdAt: timestamp("created_at").defaultNow().notNull(),
}, (table) => [
  uniqueIndex("hhr_passenger_booking_index_idx").on(table.hhrBookingId, table.passengerIndex),
]);

export const hhrTickets = pgTable("hhr_tickets", {
  id: serial("id").primaryKey(),
  hhrBookingId: integer("hhr_booking_id").references(() => hhrBookings.id, { onDelete: "cascade" }).notNull(),
  hhrPassengerId: integer("hhr_passenger_id").references(() => hhrPassengers.id, { onDelete: "set null" }),
  // Primary source document for this ticket. Additional/duplicate source pages remain on hhr_reconciliations.
  sourceDocumentId: integer("source_document_id").references((): AnyPgColumn => hhrSourceDocuments.id, { onDelete: "set null" }),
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
  createdAt: timestamp("created_at").defaultNow().notNull(),
}, (table) => [
  index("idx_hhr_tickets_booking_id").on(table.hhrBookingId),
  index("idx_hhr_tickets_passenger_id").on(table.hhrPassengerId),
]);

export const hhrSourceDocuments = pgTable("hhr_source_documents", {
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
  createdAt: timestamp("created_at").defaultNow().notNull(),
}, (table) => [
  index("idx_hhr_source_docs_booking_id").on(table.hhrBookingId),
]);

export const hhrQrAssets = pgTable("hhr_qr_assets", {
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
  createdAt: timestamp("created_at").defaultNow().notNull(),
}, (table) => [
  // One record per (source document, page, QR position). NULL columns (legacy ticket-bound rows) never collide.
  uniqueIndex("hhr_qr_doc_page_idx").on(table.sourceDocumentId, table.qrPage, table.qrIndex),
  index("idx_hhr_qr_ticket_id").on(table.hhrTicketId),
  index("idx_hhr_qr_booking_id").on(table.hhrBookingId),
]);

/* ==========================================================================
   HHR OCR RESULTS (PHASE 4)
   One row per (source document, page). Stored in its OWN table so QR assets
   (hhr_qr_assets) are never touched by OCR. The raw OCR output is immutable
   (DB trigger); only the normalized result may be corrected later.
   ========================================================================== */
export const hhrOcrResults = pgTable("hhr_ocr_results", {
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
  createdAt: timestamp("created_at").defaultNow().notNull(),
}, (table) => [
  uniqueIndex("hhr_ocr_doc_page_idx").on(table.sourceDocumentId, table.page),
  index("idx_hhr_ocr_booking_id").on(table.hhrBookingId),
]);


/* ==========================================================================
   HHR RECONCILIATION (PHASE 5)
   QR (hhr_qr_assets) + OCR (hhr_ocr_results) + existing booking data
   -> one row per ticket page: VERIFIED | REVIEW_REQUIRED.
   Derived data only: it never modifies the QR / OCR / source-document rows it reads.
   ========================================================================== */
export const hhrReconciliations = pgTable("hhr_reconciliations", {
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
  evaluatedAt: timestamp("evaluated_at").defaultNow().notNull(),
}, (table) => [
  foreignKey({
    columns: [table.sourceDocumentId],
    foreignColumns: [hhrSourceDocuments.id],
    name: "hhr_recon_doc_fk",
  }).onDelete("cascade"),
  uniqueIndex("hhr_recon_doc_page_idx").on(table.sourceDocumentId, table.page),
  index("hhr_recon_ticket_number_idx").on(table.ticketNumber),
  index("hhr_recon_booking_idx").on(table.hhrBookingId),
  index("hhr_recon_ticket_id_idx").on(table.ticketId),
]);

// Append-only audit trail: every creation / status change is recorded, never silent.
export const hhrReconciliationLog = pgTable("hhr_reconciliation_log", {
  id: serial("id").primaryKey(),
  reconciliationId: integer("reconciliation_id").notNull(),
  event: varchar("event", { length: 24 }).notNull(),
  fromStatus: varchar("from_status", { length: 20 }),
  toStatus: varchar("to_status", { length: 20 }),
  detail: text("detail"),
  createdAt: timestamp("created_at").defaultNow().notNull(),
}, (table) => [
  foreignKey({
    columns: [table.reconciliationId],
    foreignColumns: [hhrReconciliations.id],
    name: "hhr_recon_log_fk",
  }).onDelete("cascade"),
]);


/* ==========================================================================
   HHR INTERNAL SCAN LOG (PHASE 8)
   Append-only record of every internal Tamima scan/validation attempt:
   ticket, booking, passenger, scanner, gate, timestamp, result.
   This is an internal Tamima validation/simulation layer; it is NOT the
   official HHR backend/gate validation and never changes a QR payload.
   ========================================================================== */
export const hhrScanLog = pgTable("hhr_scan_log", {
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
  createdAt: timestamp("created_at").defaultNow().notNull(),
}, (table) => [
  index("hhr_scan_log_ticket_idx").on(table.ticketId),
  index("hhr_scan_log_result_idx").on(table.result),
  index("hhr_scan_log_scan_at_idx").on(table.scanAt),
]);


/* ==========================================================================
   HHR AUDIT LOG (PHASE 9)
   Additive audit trail for HHR events that were not recorded anywhere else:
   upload, QR/OCR extraction, manual review, booking/passenger/ticket creation,
   print, PDF export. QR scans and gate results stay in hhr_scan_log and
   reconciliation events stay in hhr_reconciliation_log — those existing audit
   records are REUSED (read) by the audit view, never altered or duplicated.
   Booking / passenger / ticket ids are kept as soft references (denormalized
   names stay readable even after a record is removed).
   ========================================================================== */
export const hhrAuditLog = pgTable("hhr_audit_log", {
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
  createdAt: timestamp("created_at").defaultNow().notNull(),
}, (table) => [
  index("hhr_audit_log_event_idx").on(table.event),
  index("hhr_audit_log_created_idx").on(table.createdAt),
]);
