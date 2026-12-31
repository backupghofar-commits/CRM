import { Router } from 'express';
import { and, asc, desc, eq, inArray, isNotNull, lt, sql } from 'drizzle-orm';
import { createHash, randomUUID } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { db } from '../db/index.ts';
import {
  bookings,
  documents,
  hhrBookings,
  hhrPassengers,
  hhrTickets,
  ocrDocumentIntakes,
  parties,
  travelDocAuditLogs,
  travelDocuments,
  umrahBusAssignments,
  umrahBuses,
  umrahFlights,
  umrahGroups,
  umrahHotelStays,
  umrahHotels,
  umrahOperationalCosts,
  umrahPassengers,
  umrahRoomAssignments,
  umrahRooms,
  umrahShirkas,
  visaApplications,
} from '../db/schema.ts';
import { getSettings } from '../lib/finance.ts';
import { DEFAULT_HOTEL_MASTER } from '../lib/hotel-master.ts';
import {
  ROOM_TYPE_DEFAULT_CAPACITY,
  UMRAH_COST_CATEGORIES,
  UMRAH_ROOM_TYPES,
  isValidIsoDate,
  validateBusAssignment,
  validateRoomAssignment,
  type UmrahRoomType,
} from '../lib/umrah-ops.ts';
import {
  buildPassengerNonDestructiveUpdate,
  normalizeErpGender,
  normalizePassportNumberKey,
  normalizePersonNameKey,
  resolvePassengerForPassportSync,
  type ExistingErpPassengerRef,
  type PassportManualCorrection,
} from '../lib/passport-integration.ts';
import { normalizeNationalityCode, parsePassportDateInput } from '../lib/id-passport-scanner.ts';
import {
  ALLOWED_PASSPORT_IMAGE_MIMES,
  DEFAULT_PASSPORT_RETENTION_DAYS,
  PASSPORT_MAX_ARCHIVE_BYTES,
  maskMrzLine,
  maskPassportNumber,
  validatePassportBinaryUpload,
} from '../lib/passport-security.ts';
import { ensureTravelDocsSchema } from './travel-docs-routes.ts';
import { getVerifiedActor, requireRole } from '../middleware/auth.ts';
import { extractRequestId, logSecurityEvent } from '../lib/security-log.ts';

export const umrahRouter = Router();

let umrahInitPromise: Promise<void> | null = null;
let ocrIntakesInitPromise: Promise<void> | null = null;

function parseId(raw: unknown): number | null {
  const n = Number(raw);
  if (!Number.isInteger(n) || n <= 0) return null;
  return n;
}

function cleanText(raw: unknown, max: number): string | null {
  const s = String(raw ?? '').trim();
  return s ? s.slice(0, max) : null;
}

function isoDateOrNull(raw: unknown): string | null {
  const s = String(raw ?? '').trim().slice(0, 10);
  return isValidIsoDate(s) ? s : null;
}

function parseTimestamp(raw: unknown): Date | null {
  const s = String(raw ?? '').trim();
  if (!s) return null;
  const d = new Date(s.length === 10 ? `${s}T00:00:00Z` : s);
  return Number.isNaN(d.getTime()) ? null : d;
}

function fmtDate(d: Date | string | null | undefined): string {
  if (!d) return '';
  if (d instanceof Date) return d.toISOString();
  return String(d);
}

const REQUIRED_UMRAH_TABLES = [
  'umrah_shirkas',
  'umrah_groups',
  'umrah_passengers',
  'umrah_hotels',
  'umrah_hotel_stays',
  'umrah_rooms',
  'umrah_room_assignments',
  'umrah_flights',
  'umrah_buses',
  'umrah_bus_assignments',
  'umrah_operational_costs',
] as const;

async function checkMissingUmrahTables(): Promise<string[]> {
  const result = await db.execute(sql`
    SELECT table_name
    FROM information_schema.tables
    WHERE table_schema = 'public'
      AND table_name LIKE 'umrah_%'
  `);
  const existing = new Set<string>(
    ((result as any)?.rows || []).map((r: any) => String(r.table_name || ''))
  );
  return REQUIRED_UMRAH_TABLES.filter((t) => !existing.has(t));
}

/**
 * Idempotently ensures Umrah Operations tables exist (skipping DDL when already
 * provisioned) and seeds umrah_hotels from existing app_settings.hotel_master
 * or DEFAULT_HOTEL_MASTER if empty.
 */
export async function ensureUmrahSchema(): Promise<void> {
  if (!umrahInitPromise) {
    umrahInitPromise = (async () => {
      const missing = await checkMissingUmrahTables();
      if (missing.length > 0) {
        const migrationCandidates = [
          resolve(process.cwd(), 'migrations/0002_umrah_operations.sql'),
          resolve(process.cwd(), '../migrations/0002_umrah_operations.sql'),
        ];
        let ddl = '';
        for (const candidate of migrationCandidates) {
          try {
            ddl = readFileSync(candidate, 'utf8');
            if (ddl.trim()) break;
          } catch {
            // Try next candidate path
          }
        }
        if (!ddl.trim()) {
          throw new Error(
            `Umrah Operations schema is incomplete (missing: ${missing.join(', ')}) and migration 0002_umrah_operations.sql was not found.`
          );
        }
        await db.execute(sql.raw(ddl));
      }

      // Seed hotels once from existing master catalog if empty (non-destructive)
      try {
        const existingHotels = await db.select({ id: umrahHotels.id }).from(umrahHotels).limit(1);
        if (existingHotels.length === 0) {
          let masterList = DEFAULT_HOTEL_MASTER;
          try {
            const settings = await getSettings();
            if (Array.isArray(settings.hotelMaster) && settings.hotelMaster.length > 0) {
              masterList = settings.hotelMaster;
            }
          } catch {
            masterList = DEFAULT_HOTEL_MASTER;
          }
          for (const h of masterList.slice(0, 200)) {
            await db
              .insert(umrahHotels)
              .values({
                name: String(h.name).slice(0, 180),
                city: String(h.city || 'Makkah').slice(0, 60),
                stars: typeof h.stars === 'number' ? h.stars : null,
                distance: h.distance ? String(h.distance).slice(0, 100) : null,
                area: h.area ? String(h.area).slice(0, 100) : null,
                status: 'ACTIVE',
              })
              .onConflictDoNothing();
          }
        }
      } catch (seedErr) {
        console.warn('Umrah hotel catalog seed skipped:', seedErr);
      }
    })().catch((err) => {
      umrahInitPromise = null;
      throw err;
    });
  }
  return umrahInitPromise;
}

class UmrahHttpError extends Error {
  status: number;
  constructor(status: number, message: string) {
    super(message);
    this.status = status;
  }
}

function sendError(res: any, err: unknown, fallback: string) {
  if (err instanceof UmrahHttpError) {
    return res.status(err.status).json({ error: err.message });
  }
  const pgCode = (err as any)?.code || (err as any)?.cause?.code;
  if (pgCode === '23505') {
    return res.status(409).json({ error: 'Duplicate code or record already exists.' });
  }
  if (pgCode === '23503') {
    return res.status(400).json({ error: 'Referenced record not found or still in use.' });
  }
  console.error(fallback, err);
  return res.status(500).json({ error: fallback });
}

// ---------------------------------------------------------------------------
// OVERVIEW (reuses existing bookings, parties, and HHR tables read-only)
// ---------------------------------------------------------------------------
umrahRouter.get('/overview', async (_req, res) => {
  try {
    await ensureUmrahSchema();
    const [
      shirkas,
      groups,
      passengers,
      hotels,
      stays,
      rooms,
      roomAssignments,
      flights,
      buses,
      busAssignments,
      costs,
      bookingRows,
      partyRows,
      hhrBookingRows,
      hhrPaxRows,
      hhrTicketRows,
    ] = await Promise.all([
      db.select().from(umrahShirkas).orderBy(asc(umrahShirkas.name)),
      db.select().from(umrahGroups).orderBy(desc(umrahGroups.departureDate), desc(umrahGroups.id)),
      db.select().from(umrahPassengers).orderBy(asc(umrahPassengers.fullName)),
      db.select().from(umrahHotels).orderBy(asc(umrahHotels.city), asc(umrahHotels.name)),
      db.select().from(umrahHotelStays).orderBy(asc(umrahHotelStays.checkInDate)),
      db.select().from(umrahRooms).orderBy(asc(umrahRooms.hotelId), asc(umrahRooms.roomNumber)),
      db.select().from(umrahRoomAssignments).orderBy(asc(umrahRoomAssignments.checkInDate)),
      db.select().from(umrahFlights).orderBy(asc(umrahFlights.scheduledAt)),
      db.select().from(umrahBuses).orderBy(asc(umrahBuses.code)),
      db.select().from(umrahBusAssignments).orderBy(asc(umrahBusAssignments.departureAt)),
      db.select().from(umrahOperationalCosts).orderBy(desc(umrahOperationalCosts.costDate), desc(umrahOperationalCosts.id)),
      db
        .select({
          id: bookings.id,
          reference: bookings.reference,
          service: bookings.service,
          description: bookings.description,
          clientId: bookings.clientId,
          vendorId: bookings.vendorId,
          clientCurrency: bookings.clientCurrency,
          vendorCurrency: bookings.vendorCurrency,
          sell: bookings.sell,
          hpp: bookings.hpp,
          status: bookings.status,
          invoiceDate: bookings.invoiceDate,
        })
        .from(bookings)
        .orderBy(desc(bookings.id)),
      db
        .select({ id: parties.id, name: parties.name, code: parties.code, kind: parties.kind })
        .from(parties)
        .orderBy(asc(parties.name)),
      db
        .select({
          id: hhrBookings.id,
          bookingCode: hhrBookings.bookingCode,
          route: hhrBookings.route,
          departureDate: hhrBookings.departureDate,
          totalSeats: hhrBookings.totalSeats,
          status: hhrBookings.status,
        })
        .from(hhrBookings)
        .orderBy(desc(hhrBookings.id)),
      db.select().from(hhrPassengers).orderBy(asc(hhrPassengers.fullName)),
      db
        .select({
          hhrPassengerId: hhrTickets.hhrPassengerId,
          ticketNumber: hhrTickets.ticketNumber,
          route: hhrTickets.route,
          departureDate: hhrTickets.departureDate,
        })
        .from(hhrTickets),
    ]);

    const hhrBkMap = new Map(hhrBookingRows.map((b) => [b.id, b]));
    const hhrTkMap = new Map<number, { ticketNumber: string; route: string | null; departureDate: string | null }>();
    for (const tk of hhrTicketRows) {
      if (tk.hhrPassengerId != null && !hhrTkMap.has(tk.hhrPassengerId)) {
        hhrTkMap.set(tk.hhrPassengerId, {
          ticketNumber: tk.ticketNumber,
          route: tk.route,
          departureDate: tk.departureDate,
        });
      }
    }

    const hhrPassengersRef = hhrPaxRows.map((hp) => {
      const bk = hhrBkMap.get(hp.hhrBookingId);
      const tk = hhrTkMap.get(hp.id);
      return {
        id: hp.id,
        hhrBookingId: hp.hhrBookingId,
        bookingCode: bk?.bookingCode || `HHR-${hp.hhrBookingId}`,
        fullName: hp.fullName,
        passportNumber: hp.passportNumber,
        nationality: hp.nationality,
        gender: hp.gender,
        seatNumber: hp.seatNumber,
        pnr: hp.pnr,
        ticketNumber: tk?.ticketNumber || null,
        route: tk?.route || bk?.route || null,
        departureDate: tk?.departureDate || bk?.departureDate || null,
      };
    });

    res.json({
      shirkas,
      groups,
      passengers,
      hotels,
      stays: stays.map((s) => ({
        ...s,
        actualCheckInAt: s.actualCheckInAt ? fmtDate(s.actualCheckInAt) : null,
        actualCheckOutAt: s.actualCheckOutAt ? fmtDate(s.actualCheckOutAt) : null,
      })),
      rooms,
      roomAssignments: roomAssignments.map((a) => ({
        ...a,
        actualCheckInAt: a.actualCheckInAt ? fmtDate(a.actualCheckInAt) : null,
        actualCheckOutAt: a.actualCheckOutAt ? fmtDate(a.actualCheckOutAt) : null,
      })),
      flights: flights.map((f) => ({
        ...f,
        scheduledAt: fmtDate(f.scheduledAt),
        actualAt: f.actualAt ? fmtDate(f.actualAt) : null,
      })),
      buses,
      busAssignments: busAssignments.map((ba) => ({
        ...ba,
        departureAt: fmtDate(ba.departureAt),
      })),
      costs,
      bookingsRef: bookingRows,
      partiesRef: partyRows,
      hhrBookingsRef: hhrBookingRows,
      hhrPassengersRef,
    });
  } catch (err) {
    sendError(res, err, 'Unable to load Umrah Operations data.');
  }
});

// ---------------------------------------------------------------------------
// SHIRKAS
// ---------------------------------------------------------------------------
umrahRouter.post('/shirkas', requireRole('admin', 'finance', 'staff'), async (req, res) => {
  try {
    await ensureUmrahSchema();
    const b = req.body || {};
    const code = cleanText(b.code, 40)?.toUpperCase();
    const name = cleanText(b.name, 180);
    if (!code || !name) throw new UmrahHttpError(400, 'Shirka code and name are required.');
    const [row] = await db
      .insert(umrahShirkas)
      .values({
        code,
        name,
        vendorPartyId: parseId(b.vendorPartyId),
        licenseNumber: cleanText(b.licenseNumber, 80),
        contactName: cleanText(b.contactName, 140),
        contactPhone: cleanText(b.contactPhone, 40),
        city: cleanText(b.city, 80),
        country: cleanText(b.country, 80) || 'Saudi Arabia',
        status: b.status === 'INACTIVE' ? 'INACTIVE' : 'ACTIVE',
        notes: cleanText(b.notes, 2000),
      })
      .returning();
    res.status(201).json({ shirka: row });
  } catch (err) {
    sendError(res, err, 'Unable to create shirka.');
  }
});

umrahRouter.patch('/shirkas/:id', requireRole('admin', 'finance', 'staff'), async (req, res) => {
  try {
    await ensureUmrahSchema();
    const id = parseId(req.params.id);
    if (!id) throw new UmrahHttpError(400, 'Invalid shirka ID.');
    const b = req.body || {};
    const [row] = await db
      .update(umrahShirkas)
      .set({
        ...(b.name !== undefined ? { name: cleanText(b.name, 180) || '' } : {}),
        ...(b.vendorPartyId !== undefined ? { vendorPartyId: parseId(b.vendorPartyId) } : {}),
        ...(b.licenseNumber !== undefined ? { licenseNumber: cleanText(b.licenseNumber, 80) } : {}),
        ...(b.contactName !== undefined ? { contactName: cleanText(b.contactName, 140) } : {}),
        ...(b.contactPhone !== undefined ? { contactPhone: cleanText(b.contactPhone, 40) } : {}),
        ...(b.city !== undefined ? { city: cleanText(b.city, 80) } : {}),
        ...(b.country !== undefined ? { country: cleanText(b.country, 80) } : {}),
        ...(b.status !== undefined ? { status: b.status === 'INACTIVE' ? 'INACTIVE' : 'ACTIVE' } : {}),
        ...(b.notes !== undefined ? { notes: cleanText(b.notes, 2000) } : {}),
        updatedAt: new Date(),
      })
      .where(eq(umrahShirkas.id, id))
      .returning();
    if (!row) throw new UmrahHttpError(404, 'Shirka not found.');
    res.json({ shirka: row });
  } catch (err) {
    sendError(res, err, 'Unable to update shirka.');
  }
});

// ---------------------------------------------------------------------------
// GROUPS
// ---------------------------------------------------------------------------
umrahRouter.post('/groups', requireRole('admin', 'finance', 'staff'), async (req, res) => {
  try {
    await ensureUmrahSchema();
    const actor = getVerifiedActor(req);
    const b = req.body || {};
    const groupCode = cleanText(b.groupCode, 40)?.toUpperCase();
    const name = cleanText(b.name, 180);
    const departureDate = isoDateOrNull(b.departureDate);
    const returnDate = isoDateOrNull(b.returnDate);
    const paxTarget = Math.max(1, Math.min(2000, Math.floor(Number(b.paxTarget) || 1)));
    if (!groupCode || !name || !departureDate || !returnDate) {
      throw new UmrahHttpError(400, 'Group code, name, departure date, and return date are required.');
    }
    if (returnDate < departureDate) {
      throw new UmrahHttpError(400, 'Return date must be on or after departure date.');
    }
    const [row] = await db
      .insert(umrahGroups)
      .values({
        groupCode,
        name,
        bookingId: parseId(b.bookingId),
        clientPartyId: parseId(b.clientPartyId),
        shirkaId: parseId(b.shirkaId),
        hhrBookingId: parseId(b.hhrBookingId),
        departureDate,
        returnDate,
        paxTarget,
        leaderName: cleanText(b.leaderName, 140),
        leaderPhone: cleanText(b.leaderPhone, 40),
        status: ['PLANNED', 'CONFIRMED', 'IN_SAUDI', 'COMPLETED', 'CANCELLED'].includes(String(b.status))
          ? String(b.status)
          : 'PLANNED',
        notes: cleanText(b.notes, 2000),
      })
      .returning();
    logSecurityEvent({
      level: 'info',
      event: 'umrah.group.created',
      requestId: extractRequestId(req.headers),
      actorUid: actor.uid,
      actorEmail: actor.email,
      actorRole: actor.role,
      targetType: 'umrah_group',
      targetId: row.id,
      detail: { groupCode: row.groupCode },
    });
    res.status(201).json({ group: row });
  } catch (err) {
    sendError(res, err, 'Unable to create group.');
  }
});

umrahRouter.patch('/groups/:id', requireRole('admin', 'finance', 'staff'), async (req, res) => {
  try {
    await ensureUmrahSchema();
    const id = parseId(req.params.id);
    if (!id) throw new UmrahHttpError(400, 'Invalid group ID.');
    const b = req.body || {};
    const dep = b.departureDate !== undefined ? isoDateOrNull(b.departureDate) : undefined;
    const ret = b.returnDate !== undefined ? isoDateOrNull(b.returnDate) : undefined;
    if (dep !== undefined && !dep) throw new UmrahHttpError(400, 'Invalid departure date.');
    if (ret !== undefined && !ret) throw new UmrahHttpError(400, 'Invalid return date.');
    const [existing] = await db.select().from(umrahGroups).where(eq(umrahGroups.id, id));
    if (!existing) throw new UmrahHttpError(404, 'Group not found.');
    const finalDep = dep || existing.departureDate;
    const finalRet = ret || existing.returnDate;
    if (finalRet < finalDep) {
      throw new UmrahHttpError(400, 'Return date must be on or after departure date.');
    }
    const [row] = await db
      .update(umrahGroups)
      .set({
        ...(b.name !== undefined ? { name: cleanText(b.name, 180) || existing.name } : {}),
        ...(b.bookingId !== undefined ? { bookingId: parseId(b.bookingId) } : {}),
        ...(b.clientPartyId !== undefined ? { clientPartyId: parseId(b.clientPartyId) } : {}),
        ...(b.shirkaId !== undefined ? { shirkaId: parseId(b.shirkaId) } : {}),
        ...(b.hhrBookingId !== undefined ? { hhrBookingId: parseId(b.hhrBookingId) } : {}),
        departureDate: finalDep,
        returnDate: finalRet,
        ...(b.paxTarget !== undefined
          ? { paxTarget: Math.max(1, Math.min(2000, Math.floor(Number(b.paxTarget) || 1))) }
          : {}),
        ...(b.leaderName !== undefined ? { leaderName: cleanText(b.leaderName, 140) } : {}),
        ...(b.leaderPhone !== undefined ? { leaderPhone: cleanText(b.leaderPhone, 40) } : {}),
        ...(b.status !== undefined &&
        ['PLANNED', 'CONFIRMED', 'IN_SAUDI', 'COMPLETED', 'CANCELLED'].includes(String(b.status))
          ? { status: String(b.status) }
          : {}),
        ...(b.notes !== undefined ? { notes: cleanText(b.notes, 2000) } : {}),
        updatedAt: new Date(),
      })
      .where(eq(umrahGroups.id, id))
      .returning();
    res.json({ group: row });
  } catch (err) {
    sendError(res, err, 'Unable to update group.');
  }
});

umrahRouter.delete('/groups/:id', requireRole('admin', 'finance'), async (req, res) => {
  try {
    await ensureUmrahSchema();
    const id = parseId(req.params.id);
    if (!id) throw new UmrahHttpError(400, 'Invalid group ID.');
    const [deleted] = await db.delete(umrahGroups).where(eq(umrahGroups.id, id)).returning();
    if (!deleted) throw new UmrahHttpError(404, 'Group not found.');
    res.json({ deletedId: id });
  } catch (err) {
    sendError(res, err, 'Unable to delete group.');
  }
});

// ---------------------------------------------------------------------------
// PASSENGERS / JAMAAH (supports importing from HHR & Firestore manifests)
// ---------------------------------------------------------------------------
umrahRouter.post('/passengers', requireRole('admin', 'finance', 'staff'), async (req, res) => {
  try {
    await ensureUmrahSchema();
    const b = req.body || {};
    const fullName = cleanText(b.fullName, 180);
    if (!fullName) throw new UmrahHttpError(400, 'Passenger full name is required.');
    const [row] = await db
      .insert(umrahPassengers)
      .values({
        groupId: parseId(b.groupId),
        bookingId: parseId(b.bookingId),
        hhrPassengerId: parseId(b.hhrPassengerId),
        firestoreManifestId: cleanText(b.firestoreManifestId, 120),
        fullName,
        passportNumber: cleanText(b.passportNumber, 60)?.toUpperCase() || null,
        passportExpiry: isoDateOrNull(b.passportExpiry),
        visaNumber: cleanText(b.visaNumber, 60),
        gender: b.gender === 'M' || b.gender === 'F' ? b.gender : null,
        nationality: cleanText(b.nationality, 80) || 'Indonesia',
        phone: cleanText(b.phone, 40),
        roomPreference: cleanText(b.roomPreference, 40),
        specialNeeds: cleanText(b.specialNeeds, 1000),
        status: ['REGISTERED', 'CONFIRMED', 'CHECKED_IN', 'IN_SAUDI', 'RETURNED', 'CANCELLED'].includes(String(b.status))
          ? String(b.status)
          : 'REGISTERED',
      })
      .returning();
    res.status(201).json({ passenger: row });
  } catch (err) {
    sendError(res, err, 'Unable to add passenger.');
  }
});

umrahRouter.patch('/passengers/:id', requireRole('admin', 'finance', 'staff'), async (req, res) => {
  try {
    await ensureUmrahSchema();
    const id = parseId(req.params.id);
    if (!id) throw new UmrahHttpError(400, 'Invalid passenger ID.');
    const b = req.body || {};
    const [existing] = await db.select().from(umrahPassengers).where(eq(umrahPassengers.id, id));
    if (!existing) throw new UmrahHttpError(404, 'Passenger not found.');
    const nextPassport =
      b.passportNumber !== undefined
        ? cleanText(b.passportNumber, 60)?.toUpperCase() || null
        : existing.passportNumber;
    const nextFullName =
      b.fullName !== undefined ? cleanText(b.fullName, 180) || existing.fullName : existing.fullName;
    const nextExpiry =
      b.passportExpiry !== undefined ? isoDateOrNull(b.passportExpiry) : existing.passportExpiry;
    const nextNationality =
      b.nationality !== undefined ? cleanText(b.nationality, 80) : existing.nationality;

    if (nextPassport) {
      const normalizedNextPp = normalizePassportNumberKey(nextPassport);
      const conflictCandidates = await db
        .select({ id: umrahPassengers.id, fullName: umrahPassengers.fullName, passportNumber: umrahPassengers.passportNumber })
        .from(umrahPassengers);
      const dupOwner = conflictCandidates.find(
        (p) => p.id !== id && normalizePassportNumberKey(p.passportNumber) === normalizedNextPp
      );
      if (dupOwner) {
        throw new UmrahHttpError(
          409,
          `No. Paspor ${nextPassport} sudah digunakan oleh jamaah #${dupOwner.id} (${dupOwner.fullName}).`
        );
      }
    }

    const [row] = await db
      .update(umrahPassengers)
      .set({
        ...(b.groupId !== undefined ? { groupId: parseId(b.groupId) } : {}),
        ...(b.bookingId !== undefined ? { bookingId: parseId(b.bookingId) } : {}),
        fullName: nextFullName,
        passportNumber: nextPassport,
        passportExpiry: nextExpiry,
        ...(b.visaNumber !== undefined ? { visaNumber: cleanText(b.visaNumber, 60) } : {}),
        ...(b.gender !== undefined ? { gender: b.gender === 'M' || b.gender === 'F' ? b.gender : null } : {}),
        nationality: nextNationality,
        ...(b.phone !== undefined ? { phone: cleanText(b.phone, 40) } : {}),
        ...(b.roomPreference !== undefined ? { roomPreference: cleanText(b.roomPreference, 40) } : {}),
        ...(b.specialNeeds !== undefined ? { specialNeeds: cleanText(b.specialNeeds, 1000) } : {}),
        ...(b.status !== undefined &&
        ['REGISTERED', 'CONFIRMED', 'CHECKED_IN', 'IN_SAUDI', 'RETURNED', 'CANCELLED'].includes(String(b.status))
          ? { status: String(b.status) }
          : {}),
        updatedAt: new Date(),
      })
      .where(eq(umrahPassengers.id, id))
      .returning();

    // Non-destructively keep linked Visa Applications in sync when passport metadata changes
    const passportFieldsChanged =
      nextFullName !== existing.fullName ||
      nextPassport !== existing.passportNumber ||
      nextExpiry !== existing.passportExpiry ||
      nextNationality !== existing.nationality;
    if (passportFieldsChanged) {
      try {
        await ensureTravelDocsSchema();
        await db
          .update(visaApplications)
          .set({
            applicantName: nextFullName,
            passportNumber: nextPassport,
            passportExpiry: nextExpiry,
            nationality: nextNationality,
            updatedAt: new Date(),
          })
          .where(eq(visaApplications.passengerId, id));
      } catch {
        // Non-fatal if travel_docs tables aren't initialized yet
      }
    }

    res.json({ passenger: row });
  } catch (err) {
    sendError(res, err, 'Unable to update passenger.');
  }
});

umrahRouter.delete('/passengers/:id', requireRole('admin', 'finance'), async (req, res) => {
  try {
    await ensureUmrahSchema();
    const id = parseId(req.params.id);
    if (!id) throw new UmrahHttpError(400, 'Invalid passenger ID.');
    const [deleted] = await db.delete(umrahPassengers).where(eq(umrahPassengers.id, id)).returning();
    if (!deleted) throw new UmrahHttpError(404, 'Passenger not found.');
    res.json({ deletedId: id });
  } catch (err) {
    sendError(res, err, 'Unable to delete passenger.');
  }
});

umrahRouter.post('/passengers/import-sources', requireRole('admin', 'finance', 'staff'), async (req, res) => {
  try {
    await ensureUmrahSchema();
    const b = req.body || {};
    const groupId = parseId(b.groupId);
    const source = String(b.source || 'hhr').toLowerCase();
    const existing = await db.select().from(umrahPassengers);
    const existingHhrIds = new Set(existing.map((p) => p.hhrPassengerId).filter(Boolean));
    const existingFsIds = new Set(existing.map((p) => p.firestoreManifestId).filter(Boolean));
    const existingPassports = new Set(
      existing.map((p) => (p.passportNumber ? p.passportNumber.toUpperCase() : '')).filter(Boolean)
    );
    let imported = 0;
    let skipped = 0;

    if (source === 'hhr') {
      const hhrBookingId = parseId(b.hhrBookingId);
      const rows = hhrBookingId
        ? await db.select().from(hhrPassengers).where(eq(hhrPassengers.hhrBookingId, hhrBookingId))
        : await db.select().from(hhrPassengers);
      for (const hp of rows) {
        const pp = hp.passportNumber ? hp.passportNumber.trim().toUpperCase() : '';
        if (existingHhrIds.has(hp.id) || (pp && existingPassports.has(pp))) {
          skipped += 1;
          continue;
        }
        await db.insert(umrahPassengers).values({
          groupId,
          hhrPassengerId: hp.id,
          fullName: String(hp.fullName).slice(0, 180),
          passportNumber: pp || null,
          nationality: cleanText(hp.nationality, 80),
          gender: hp.gender === 'M' || hp.gender === 'F' ? hp.gender : null,
          status: 'CONFIRMED',
        });
        existingHhrIds.add(hp.id);
        if (pp) existingPassports.add(pp);
        imported += 1;
      }
    } else if (source === 'manifest' && Array.isArray(b.entries)) {
      for (const entry of b.entries.slice(0, 500)) {
        const fsId = cleanText(entry?.id, 120);
        const fullName = cleanText(entry?.fullName, 180);
        const pp = cleanText(entry?.passportNumber, 60)?.toUpperCase() || '';
        if (!fullName || (fsId && existingFsIds.has(fsId)) || (pp && existingPassports.has(pp))) {
          skipped += 1;
          continue;
        }
        await db.insert(umrahPassengers).values({
          groupId,
          firestoreManifestId: fsId,
          fullName,
          passportNumber: pp || null,
          passportExpiry: isoDateOrNull(entry?.passportExpiry),
          visaNumber: cleanText(entry?.visaNumber, 60),
          nationality: cleanText(entry?.nationality, 80) || 'Indonesia',
          phone: cleanText(entry?.phone, 40),
          roomPreference: cleanText(entry?.roomType, 40),
          specialNeeds: cleanText(entry?.notes, 1000),
          status: 'REGISTERED',
        });
        if (fsId) existingFsIds.add(fsId);
        if (pp) existingPassports.add(pp);
        imported += 1;
      }
    } else {
      throw new UmrahHttpError(400, 'Specify source "hhr" or "manifest" with entries.');
    }

    res.json({ imported, skipped });
  } catch (err) {
    sendError(res, err, 'Unable to import passengers.');
  }
});

// ---------------------------------------------------------------------------
// HOTELS, STAYS, ROOMS & ROOM ASSIGNMENTS (Rules 4, 5, 7, 8)
// ---------------------------------------------------------------------------
umrahRouter.post('/hotels', requireRole('admin', 'finance', 'staff'), async (req, res) => {
  try {
    await ensureUmrahSchema();
    const b = req.body || {};
    const name = cleanText(b.name, 180);
    const city = cleanText(b.city, 60);
    if (!name || !city) throw new UmrahHttpError(400, 'Hotel name and city are required.');
    const stars = Number(b.stars);
    const [row] = await db
      .insert(umrahHotels)
      .values({
        name,
        city,
        vendorPartyId: parseId(b.vendorPartyId),
        stars: Number.isFinite(stars) && stars >= 1 && stars <= 7 ? Math.round(stars) : null,
        distance: cleanText(b.distance, 100),
        area: cleanText(b.area, 100),
        address: cleanText(b.address, 240),
        checkInTime: cleanText(b.checkInTime, 10) || '16:00',
        checkOutTime: cleanText(b.checkOutTime, 10) || '12:00',
        status: b.status === 'INACTIVE' ? 'INACTIVE' : 'ACTIVE',
      })
      .returning();
    res.status(201).json({ hotel: row });
  } catch (err) {
    sendError(res, err, 'Unable to create hotel.');
  }
});

umrahRouter.post('/stays', requireRole('admin', 'finance', 'staff'), async (req, res) => {
  try {
    await ensureUmrahSchema();
    const b = req.body || {};
    const groupId = parseId(b.groupId);
    const hotelId = parseId(b.hotelId);
    const checkInDate = isoDateOrNull(b.checkInDate);
    const checkOutDate = isoDateOrNull(b.checkOutDate);
    if (!groupId || !hotelId || !checkInDate || !checkOutDate) {
      throw new UmrahHttpError(400, 'Group, hotel, check-in date, and check-out date are required.');
    }
    if (checkOutDate <= checkInDate) {
      throw new UmrahHttpError(400, 'Check-out date must be after check-in date.');
    }
    const [hotel] = await db.select().from(umrahHotels).where(eq(umrahHotels.id, hotelId));
    if (!hotel) throw new UmrahHttpError(404, 'Hotel not found.');
    const [row] = await db
      .insert(umrahHotelStays)
      .values({
        groupId,
        hotelId,
        bookingId: parseId(b.bookingId),
        city: cleanText(b.city, 60) || hotel.city,
        checkInDate,
        checkOutDate,
        confirmationNumber: cleanText(b.confirmationNumber, 100),
        status: ['PLANNED', 'CONFIRMED', 'CHECKED_IN', 'CHECKED_OUT', 'CANCELLED'].includes(String(b.status))
          ? String(b.status)
          : 'CONFIRMED',
        notes: cleanText(b.notes, 2000),
      })
      .returning();
    res.status(201).json({ stay: row });
  } catch (err) {
    sendError(res, err, 'Unable to create hotel stay.');
  }
});

umrahRouter.post('/stays/:id/check-in', requireRole('admin', 'finance', 'staff'), async (req, res) => {
  try {
    await ensureUmrahSchema();
    const id = parseId(req.params.id);
    if (!id) throw new UmrahHttpError(400, 'Invalid stay ID.');
    const [row] = await db
      .update(umrahHotelStays)
      .set({ status: 'CHECKED_IN', actualCheckInAt: new Date(), updatedAt: new Date() })
      .where(eq(umrahHotelStays.id, id))
      .returning();
    if (!row) throw new UmrahHttpError(404, 'Hotel stay not found.');
    res.json({ stay: { ...row, actualCheckInAt: fmtDate(row.actualCheckInAt) } });
  } catch (err) {
    sendError(res, err, 'Unable to check in hotel stay.');
  }
});

umrahRouter.post('/stays/:id/check-out', requireRole('admin', 'finance', 'staff'), async (req, res) => {
  try {
    await ensureUmrahSchema();
    const id = parseId(req.params.id);
    if (!id) throw new UmrahHttpError(400, 'Invalid stay ID.');
    const [row] = await db
      .update(umrahHotelStays)
      .set({ status: 'CHECKED_OUT', actualCheckOutAt: new Date(), updatedAt: new Date() })
      .where(eq(umrahHotelStays.id, id))
      .returning();
    if (!row) throw new UmrahHttpError(404, 'Hotel stay not found.');
    res.json({ stay: { ...row, actualCheckOutAt: fmtDate(row.actualCheckOutAt) } });
  } catch (err) {
    sendError(res, err, 'Unable to check out hotel stay.');
  }
});

umrahRouter.post('/rooms', requireRole('admin', 'finance', 'staff'), async (req, res) => {
  try {
    await ensureUmrahSchema();
    const b = req.body || {};
    const hotelId = parseId(b.hotelId);
    const roomNumber = cleanText(b.roomNumber, 40);
    const roomTypeRaw = String(b.roomType || 'Quad').trim() as UmrahRoomType;
    if (!hotelId || !roomNumber) throw new UmrahHttpError(400, 'Hotel and room number are required.');
    const roomType = (UMRAH_ROOM_TYPES as readonly string[]).includes(roomTypeRaw) ? roomTypeRaw : 'Quad';
    const defaultCap = ROOM_TYPE_DEFAULT_CAPACITY[roomType as UmrahRoomType] || 4;
    const cap = Math.max(1, Math.min(20, Math.floor(Number(b.capacity) || defaultCap)));
    const [row] = await db
      .insert(umrahRooms)
      .values({
        hotelId,
        roomNumber,
        roomType,
        capacity: cap,
        floor: cleanText(b.floor, 20),
        genderPolicy: ['ANY', 'M', 'F', 'FAMILY'].includes(String(b.genderPolicy)) ? String(b.genderPolicy) : 'ANY',
        status: b.status === 'OUT_OF_SERVICE' ? 'OUT_OF_SERVICE' : 'AVAILABLE',
      })
      .returning();
    res.status(201).json({ room: row });
  } catch (err) {
    sendError(res, err, 'Unable to create room.');
  }
});

umrahRouter.post('/room-assignments', requireRole('admin', 'finance', 'staff'), async (req, res) => {
  try {
    await ensureUmrahSchema();
    const b = req.body || {};
    const stayId = parseId(b.stayId);
    const roomId = parseId(b.roomId);
    const passengerId = parseId(b.passengerId);
    if (!stayId || !roomId || !passengerId) {
      throw new UmrahHttpError(400, 'Hotel stay, room, and passenger are required.');
    }

    const result = await db.transaction(async (tx) => {
      // Serialize concurrent room allocations across overlapping dates
      await tx.execute(sql`SELECT pg_advisory_xact_lock(7401, ${roomId})`);
      await tx.execute(sql`SELECT pg_advisory_xact_lock(7402, ${passengerId})`);

      const [[stay], [room], [pax]] = await Promise.all([
        tx.select().from(umrahHotelStays).where(eq(umrahHotelStays.id, stayId)),
        tx.select().from(umrahRooms).where(eq(umrahRooms.id, roomId)),
        tx.select().from(umrahPassengers).where(eq(umrahPassengers.id, passengerId)),
      ]);
      if (!stay) throw new UmrahHttpError(404, 'Hotel stay not found.');
      if (!room) throw new UmrahHttpError(404, 'Room not found.');
      if (!pax) throw new UmrahHttpError(404, 'Passenger not found.');
      if (room.hotelId !== stay.hotelId) {
        throw new UmrahHttpError(400, 'Selected room does not belong to the hotel for this stay.');
      }

      const checkInDate = isoDateOrNull(b.checkInDate) || stay.checkInDate;
      const checkOutDate = isoDateOrNull(b.checkOutDate) || stay.checkOutDate;
      const allAssignments = await tx.select().from(umrahRoomAssignments);

      const check = validateRoomAssignment({
        room,
        stay,
        passengerId,
        checkInDate,
        checkOutDate,
        existingAssignments: allAssignments.map((a) => ({
          ...a,
          actualCheckInAt: a.actualCheckInAt ? fmtDate(a.actualCheckInAt) : null,
          actualCheckOutAt: a.actualCheckOutAt ? fmtDate(a.actualCheckOutAt) : null,
        })),
      });
      if (!check.ok) throw new UmrahHttpError(409, check.error);

      const [created] = await tx
        .insert(umrahRoomAssignments)
        .values({
          stayId,
          roomId,
          groupId: stay.groupId,
          passengerId,
          checkInDate,
          checkOutDate,
          status: 'ASSIGNED',
        })
        .returning();
      return { assignment: created, peakOccupancy: check.peakAfter };
    });

    res.status(201).json(result);
  } catch (err) {
    sendError(res, err, 'Unable to assign room.');
  }
});

umrahRouter.post('/room-assignments/:id/check-in', requireRole('admin', 'finance', 'staff'), async (req, res) => {
  try {
    await ensureUmrahSchema();
    const id = parseId(req.params.id);
    if (!id) throw new UmrahHttpError(400, 'Invalid assignment ID.');
    const [row] = await db
      .update(umrahRoomAssignments)
      .set({ status: 'CHECKED_IN', actualCheckInAt: new Date(), updatedAt: new Date() })
      .where(eq(umrahRoomAssignments.id, id))
      .returning();
    if (!row) throw new UmrahHttpError(404, 'Room assignment not found.');
    await db
      .update(umrahPassengers)
      .set({ status: 'CHECKED_IN', updatedAt: new Date() })
      .where(eq(umrahPassengers.id, row.passengerId));
    res.json({ assignment: { ...row, actualCheckInAt: fmtDate(row.actualCheckInAt) } });
  } catch (err) {
    sendError(res, err, 'Unable to check in passenger.');
  }
});

umrahRouter.post('/room-assignments/:id/check-out', requireRole('admin', 'finance', 'staff'), async (req, res) => {
  try {
    await ensureUmrahSchema();
    const id = parseId(req.params.id);
    if (!id) throw new UmrahHttpError(400, 'Invalid assignment ID.');
    const [row] = await db
      .update(umrahRoomAssignments)
      .set({ status: 'CHECKED_OUT', actualCheckOutAt: new Date(), updatedAt: new Date() })
      .where(eq(umrahRoomAssignments.id, id))
      .returning();
    if (!row) throw new UmrahHttpError(404, 'Room assignment not found.');
    res.json({ assignment: { ...row, actualCheckOutAt: fmtDate(row.actualCheckOutAt) } });
  } catch (err) {
    sendError(res, err, 'Unable to check out passenger.');
  }
});

umrahRouter.delete('/room-assignments/:id', requireRole('admin', 'finance', 'staff'), async (req, res) => {
  try {
    await ensureUmrahSchema();
    const id = parseId(req.params.id);
    if (!id) throw new UmrahHttpError(400, 'Invalid assignment ID.');
    const [deleted] = await db.delete(umrahRoomAssignments).where(eq(umrahRoomAssignments.id, id)).returning();
    if (!deleted) throw new UmrahHttpError(404, 'Room assignment not found.');
    res.json({ deletedId: id });
  } catch (err) {
    sendError(res, err, 'Unable to remove room assignment.');
  }
});

// ---------------------------------------------------------------------------
// AIRPORT HANDLING / FLIGHTS (Rule 9)
// ---------------------------------------------------------------------------
umrahRouter.post('/flights', requireRole('admin', 'finance', 'staff'), async (req, res) => {
  try {
    await ensureUmrahSchema();
    const b = req.body || {};
    const groupId = parseId(b.groupId);
    const direction = String(b.direction || 'ARRIVAL').toUpperCase();
    const flightNumber = cleanText(b.flightNumber, 30)?.toUpperCase();
    const originAirport = cleanText(b.originAirport, 12)?.toUpperCase();
    const destinationAirport = cleanText(b.destinationAirport, 12)?.toUpperCase();
    const scheduledAt = parseTimestamp(b.scheduledAt);
    if (!groupId || !flightNumber || !originAirport || !destinationAirport || !scheduledAt) {
      throw new UmrahHttpError(400, 'Group, flight number, airports, and scheduled date/time are required.');
    }
    if (direction !== 'ARRIVAL' && direction !== 'DEPARTURE') {
      throw new UmrahHttpError(400, 'Direction must be ARRIVAL or DEPARTURE.');
    }
    const [row] = await db
      .insert(umrahFlights)
      .values({
        groupId,
        bookingId: parseId(b.bookingId),
        direction,
        flightNumber,
        airline: cleanText(b.airline, 100),
        originAirport,
        destinationAirport,
        scheduledAt,
        actualAt: parseTimestamp(b.actualAt),
        terminal: cleanText(b.terminal, 24),
        gate: cleanText(b.gate, 24),
        paxCount: Math.max(1, Math.min(2000, Math.floor(Number(b.paxCount) || 1))),
        meetingPoint: cleanText(b.meetingPoint, 160),
        handlerName: cleanText(b.handlerName, 140),
        handlerPhone: cleanText(b.handlerPhone, 40),
        status: ['SCHEDULED', 'DELAYED', 'LANDED', 'BOARDING', 'DEPARTED', 'COMPLETED', 'CANCELLED'].includes(
          String(b.status)
        )
          ? String(b.status)
          : 'SCHEDULED',
        notes: cleanText(b.notes, 2000),
      })
      .returning();
    res.status(201).json({ flight: { ...row, scheduledAt: fmtDate(row.scheduledAt) } });
  } catch (err) {
    sendError(res, err, 'Unable to create flight handling record.');
  }
});

umrahRouter.patch('/flights/:id', requireRole('admin', 'finance', 'staff'), async (req, res) => {
  try {
    await ensureUmrahSchema();
    const id = parseId(req.params.id);
    if (!id) throw new UmrahHttpError(400, 'Invalid flight ID.');
    const b = req.body || {};
    const [row] = await db
      .update(umrahFlights)
      .set({
        ...(b.status !== undefined &&
        ['SCHEDULED', 'DELAYED', 'LANDED', 'BOARDING', 'DEPARTED', 'COMPLETED', 'CANCELLED'].includes(
          String(b.status)
        )
          ? { status: String(b.status) }
          : {}),
        ...(b.actualAt !== undefined ? { actualAt: parseTimestamp(b.actualAt) } : {}),
        ...(b.terminal !== undefined ? { terminal: cleanText(b.terminal, 24) } : {}),
        ...(b.gate !== undefined ? { gate: cleanText(b.gate, 24) } : {}),
        ...(b.handlerName !== undefined ? { handlerName: cleanText(b.handlerName, 140) } : {}),
        ...(b.handlerPhone !== undefined ? { handlerPhone: cleanText(b.handlerPhone, 40) } : {}),
        ...(b.meetingPoint !== undefined ? { meetingPoint: cleanText(b.meetingPoint, 160) } : {}),
        ...(b.notes !== undefined ? { notes: cleanText(b.notes, 2000) } : {}),
        updatedAt: new Date(),
      })
      .where(eq(umrahFlights.id, id))
      .returning();
    if (!row) throw new UmrahHttpError(404, 'Flight not found.');
    res.json({ flight: { ...row, scheduledAt: fmtDate(row.scheduledAt), actualAt: row.actualAt ? fmtDate(row.actualAt) : null } });
  } catch (err) {
    sendError(res, err, 'Unable to update flight.');
  }
});

umrahRouter.delete('/flights/:id', requireRole('admin', 'finance'), async (req, res) => {
  try {
    await ensureUmrahSchema();
    const id = parseId(req.params.id);
    if (!id) throw new UmrahHttpError(400, 'Invalid flight ID.');
    const [deleted] = await db.delete(umrahFlights).where(eq(umrahFlights.id, id)).returning();
    if (!deleted) throw new UmrahHttpError(404, 'Flight not found.');
    res.json({ deletedId: id });
  } catch (err) {
    sendError(res, err, 'Unable to delete flight.');
  }
});

// ---------------------------------------------------------------------------
// BUSES & BUS ASSIGNMENTS (Rule 6 — Hard Capacity Cap)
// ---------------------------------------------------------------------------
umrahRouter.post('/buses', requireRole('admin', 'finance', 'staff'), async (req, res) => {
  try {
    await ensureUmrahSchema();
    const b = req.body || {};
    const code = cleanText(b.code, 40)?.toUpperCase();
    const plateNumber = cleanText(b.plateNumber, 40)?.toUpperCase();
    const operatorName = cleanText(b.operatorName, 140);
    const capacity = Math.floor(Number(b.capacity) || 0);
    if (!code || !plateNumber || !operatorName || capacity < 1 || capacity > 120) {
      throw new UmrahHttpError(400, 'Bus code, plate number, operator, and valid capacity (1–120) are required.');
    }
    const [row] = await db
      .insert(umrahBuses)
      .values({
        code,
        plateNumber,
        operatorName,
        vendorPartyId: parseId(b.vendorPartyId),
        capacity,
        driverName: cleanText(b.driverName, 140),
        driverPhone: cleanText(b.driverPhone, 40),
        busType: cleanText(b.busType, 40) || 'Coach',
        status: ['ACTIVE', 'MAINTENANCE', 'INACTIVE'].includes(String(b.status)) ? String(b.status) : 'ACTIVE',
        notes: cleanText(b.notes, 2000),
      })
      .returning();
    res.status(201).json({ bus: row });
  } catch (err) {
    sendError(res, err, 'Unable to create bus.');
  }
});

umrahRouter.post('/bus-assignments', requireRole('admin', 'finance', 'staff'), async (req, res) => {
  try {
    await ensureUmrahSchema();
    const b = req.body || {};
    const busId = parseId(b.busId);
    const groupId = parseId(b.groupId);
    const passengerId = parseId(b.passengerId);
    const routeLabel = cleanText(b.routeLabel, 160) || '';
    const departureAt = parseTimestamp(b.departureAt);
    const paxCount = passengerId ? 1 : Math.floor(Number(b.paxCount) || 1);
    if (!busId || !groupId || !routeLabel || !departureAt) {
      throw new UmrahHttpError(400, 'Bus, group, route label, and departure date/time are required.');
    }

    const result = await db.transaction(async (tx) => {
      await tx.execute(sql`SELECT pg_advisory_xact_lock(7403, ${busId})`);
      const [bus] = await tx.select().from(umrahBuses).where(eq(umrahBuses.id, busId));
      if (!bus) throw new UmrahHttpError(404, 'Bus not found.');
      const allBusAssigns = await tx.select().from(umrahBusAssignments).where(eq(umrahBusAssignments.busId, busId));

      const check = validateBusAssignment({
        bus,
        groupId,
        passengerId,
        routeLabel,
        departureAt: fmtDate(departureAt),
        seatNumber: cleanText(b.seatNumber, 20),
        paxCount,
        existingAssignments: allBusAssigns.map((a) => ({ ...a, departureAt: fmtDate(a.departureAt) })),
      });
      if (!check.ok) throw new UmrahHttpError(409, check.error);

      const [created] = await tx
        .insert(umrahBusAssignments)
        .values({
          busId,
          groupId,
          passengerId,
          routeLabel,
          departureAt,
          seatNumber: cleanText(b.seatNumber, 20),
          paxCount,
          status: 'ASSIGNED',
          notes: cleanText(b.notes, 1000),
        })
        .returning();
      return {
        assignment: { ...created, departureAt: fmtDate(created.departureAt) },
        usedAfter: check.usedAfter,
        remainingAfter: check.remainingAfter,
      };
    });

    res.status(201).json(result);
  } catch (err) {
    sendError(res, err, 'Unable to assign bus.');
  }
});

umrahRouter.delete('/bus-assignments/:id', requireRole('admin', 'finance', 'staff'), async (req, res) => {
  try {
    await ensureUmrahSchema();
    const id = parseId(req.params.id);
    if (!id) throw new UmrahHttpError(400, 'Invalid assignment ID.');
    const [deleted] = await db.delete(umrahBusAssignments).where(eq(umrahBusAssignments.id, id)).returning();
    if (!deleted) throw new UmrahHttpError(404, 'Bus assignment not found.');
    res.json({ deletedId: id });
  } catch (err) {
    sendError(res, err, 'Unable to remove bus assignment.');
  }
});

// ---------------------------------------------------------------------------
// OPERATIONAL & VENDOR COSTS (Rule 10)
// ---------------------------------------------------------------------------
umrahRouter.post('/costs', requireRole('admin', 'finance', 'staff'), async (req, res) => {
  try {
    await ensureUmrahSchema();
    const b = req.body || {};
    const groupId = parseId(b.groupId);
    const description = cleanText(b.description, 240);
    const category = String(b.category || 'OTHER').toUpperCase();
    const currency = ['SAR', 'USD', 'IDR'].includes(String(b.currency).toUpperCase())
      ? String(b.currency).toUpperCase()
      : 'SAR';
    const amount = Number(b.amount);
    const fxRate = currency === 'IDR' ? 1 : Number(b.fxRateToIdr || 1);
    const costDate = isoDateOrNull(b.costDate);
    if (!groupId || !description || !costDate) {
      throw new UmrahHttpError(400, 'Group, description, and cost date are required.');
    }
    if (!(UMRAH_COST_CATEGORIES as readonly string[]).includes(category)) {
      throw new UmrahHttpError(400, 'Invalid operational cost category.');
    }
    if (!Number.isFinite(amount) || amount < 0 || amount > 1_000_000_000_000) {
      throw new UmrahHttpError(400, 'Amount must be a non-negative number.');
    }
    if (!Number.isFinite(fxRate) || fxRate <= 0) {
      throw new UmrahHttpError(400, 'FX rate to IDR must be positive.');
    }
    const baseAmountIdr = Math.round(amount * fxRate * 100) / 100;
    const [row] = await db
      .insert(umrahOperationalCosts)
      .values({
        groupId,
        bookingId: parseId(b.bookingId),
        vendorPartyId: parseId(b.vendorPartyId),
        category,
        description,
        currency,
        amount: amount.toFixed(2),
        fxRateToIdr: fxRate.toFixed(4),
        baseAmountIdr: baseAmountIdr.toFixed(2),
        costDate,
        paymentStatus: ['PLANNED', 'COMMITTED', 'PAID', 'CANCELLED'].includes(String(b.paymentStatus))
          ? String(b.paymentStatus)
          : 'PLANNED',
        reference: cleanText(b.reference, 80),
        notes: cleanText(b.notes, 2000),
      })
      .returning();
    res.status(201).json({ cost: row });
  } catch (err) {
    sendError(res, err, 'Unable to record operational cost.');
  }
});

umrahRouter.delete('/costs/:id', requireRole('admin', 'finance'), async (req, res) => {
  try {
    await ensureUmrahSchema();
    const id = parseId(req.params.id);
    if (!id) throw new UmrahHttpError(400, 'Invalid cost ID.');
    const [deleted] = await db.delete(umrahOperationalCosts).where(eq(umrahOperationalCosts.id, id)).returning();
    if (!deleted) throw new UmrahHttpError(404, 'Operational cost not found.');
    res.json({ deletedId: id });
  } catch (err) {
    sendError(res, err, 'Unable to delete operational cost.');
  }
});

// ---------------------------------------------------------------------------
// PHASE 6: PASSPORT DATA INTEGRATION (Passengers, Visa Apps, Bookings, Archive)
// ---------------------------------------------------------------------------
async function ensureOcrIntakesTable(): Promise<void> {
  if (!ocrIntakesInitPromise) {
    ocrIntakesInitPromise = (async () => {
      const check = await db.execute(sql`
        SELECT table_name
        FROM information_schema.tables
        WHERE table_schema = 'public'
          AND table_name = 'ocr_document_intakes'
      `);
      const exists = ((check as any)?.rows || []).length > 0;
      if (!exists) {
        const candidates = [
          resolve(process.cwd(), 'migrations/0004_approvals_ocr.sql'),
          resolve(process.cwd(), '../migrations/0004_approvals_ocr.sql'),
        ];
        let ddl = '';
        for (const p of candidates) {
          try {
            ddl = readFileSync(p, 'utf8');
            if (ddl.trim()) break;
          } catch {
            // Try next candidate path
          }
        }
        if (ddl.trim()) {
          await db.execute(sql.raw(ddl));
        }
      }
    })().catch((err) => {
      ocrIntakesInitPromise = null;
      throw err;
    });
  }
  await ocrIntakesInitPromise;
}

function getPassportRetentionDays(): number {
  const raw = Number(process.env.PASSPORT_RETENTION_DAYS ?? DEFAULT_PASSPORT_RETENTION_DAYS);
  if (!Number.isFinite(raw) || raw < 1) return DEFAULT_PASSPORT_RETENTION_DAYS;
  return Math.min(3650, Math.round(raw));
}

function decodePassportDataUrlImage(dataUrl: unknown): {
  mimeType: string;
  base64: string;
  bytes: Buffer;
  sha256Hex: string;
  normalizedDataUrl: string;
  width?: number;
  height?: number;
} | null {
  const raw = String(dataUrl ?? '').trim();
  if (!raw) return null;
  const m = raw.match(
    /^data:(image\/(?:jpeg|jpg|png|webp));base64,([A-Za-z0-9+/=\s]+)$/i
  );
  if (!m) {
    throw new UmrahHttpError(400, 'Format gambar paspor asli tidak valid (gunakan JPG, PNG, atau WEBP).');
  }
  const mimeType = m[1].toLowerCase() === 'image/jpg' ? 'image/jpeg' : m[1].toLowerCase();
  if (!ALLOWED_PASSPORT_IMAGE_MIMES.has(mimeType)) {
    throw new UmrahHttpError(400, 'Tipe file paspor asli harus JPG, PNG, atau WEBP.');
  }
  const base64 = m[2].replace(/\s+/g, '');
  const bytes = Buffer.from(base64, 'base64');
  const check = validatePassportBinaryUpload(bytes, mimeType, {
    maxBytes: PASSPORT_MAX_ARCHIVE_BYTES,
    requireRasterImage: true,
    minDim: 1,
  });
  if (!check.ok) {
    throw new UmrahHttpError(400, check.error);
  }
  const sha256Hex = createHash('sha256').update(bytes).digest('hex');
  return {
    mimeType: check.mimeType,
    base64,
    bytes,
    sha256Hex,
    normalizedDataUrl: `data:${check.mimeType};base64,${base64}`,
    width: check.width,
    height: check.height,
  };
}

function makeIntegrationCode(prefix: string): string {
  const ts = Date.now().toString(36).toUpperCase().slice(-5);
  const rand = randomUUID().slice(0, 6).toUpperCase();
  return `${prefix}-${ts}${rand}`;
}

function safeParseIntegrationJson<T>(raw: string | null | undefined, fallback: T): T {
  if (!raw) return fallback;
  try {
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

umrahRouter.get(
  '/passport-integration/context',
  requireRole('admin', 'finance', 'staff', 'viewer'),
  async (req, res) => {
    try {
      await ensureUmrahSchema();
      await ensureTravelDocsSchema();
      await ensureOcrIntakesTable();

      const actor = getVerifiedActor(req);
      const isViewer = actor.role === 'viewer';
      const retentionPolicyDays = getPassportRetentionDays();

      const [
        passengers,
        groups,
        bookingRows,
        visaApps,
        passportVersions,
        passportIntakes,
        auditLogs,
      ] = await Promise.all([
        db
          .select()
          .from(umrahPassengers)
          .orderBy(asc(umrahPassengers.fullName)),
        db
          .select({
            id: umrahGroups.id,
            groupCode: umrahGroups.groupCode,
            name: umrahGroups.name,
            bookingId: umrahGroups.bookingId,
            shirkaId: umrahGroups.shirkaId,
            departureDate: umrahGroups.departureDate,
            returnDate: umrahGroups.returnDate,
            status: umrahGroups.status,
          })
          .from(umrahGroups)
          .orderBy(desc(umrahGroups.departureDate), desc(umrahGroups.id)),
        db
          .select({
            id: bookings.id,
            reference: bookings.reference,
            service: bookings.service,
            description: bookings.description,
            clientId: bookings.clientId,
            status: bookings.status,
            invoiceDate: bookings.invoiceDate,
          })
          .from(bookings)
          .orderBy(desc(bookings.id))
          .limit(500),
        db
          .select({
            id: visaApplications.id,
            applicationCode: visaApplications.applicationCode,
            bookingId: visaApplications.bookingId,
            passengerId: visaApplications.passengerId,
            applicantName: visaApplications.applicantName,
            passportNumber: visaApplications.passportNumber,
            passportExpiry: visaApplications.passportExpiry,
            nationality: visaApplications.nationality,
            visaType: visaApplications.visaType,
            mofaNumber: visaApplications.mofaNumber,
            visaNumber: visaApplications.visaNumber,
            status: visaApplications.status,
            updatedAt: visaApplications.updatedAt,
          })
          .from(visaApplications)
          .orderBy(desc(visaApplications.id))
          .limit(500),
        db
          .select()
          .from(travelDocuments)
          .where(eq(travelDocuments.docCategory, 'PASSPORT'))
          .orderBy(desc(travelDocuments.id))
          .limit(500),
        isViewer
          ? Promise.resolve([])
          : db
              .select({
                id: ocrDocumentIntakes.id,
                intakeCode: ocrDocumentIntakes.intakeCode,
                fileSha256: ocrDocumentIntakes.fileSha256,
                originalFileName: ocrDocumentIntakes.originalFileName,
                mimeType: ocrDocumentIntakes.mimeType,
                fileSizeBytes: ocrDocumentIntakes.fileSizeBytes,
                pgDocumentId: ocrDocumentIntakes.pgDocumentId,
                linkedBookingId: ocrDocumentIntakes.linkedBookingId,
                extractedFieldsJson: ocrDocumentIntakes.extractedFieldsJson,
                correctedFieldsJson: ocrDocumentIntakes.correctedFieldsJson,
                reviewStatus: ocrDocumentIntakes.reviewStatus,
                reviewedByEmail: ocrDocumentIntakes.reviewedByEmail,
                reviewedAt: ocrDocumentIntakes.reviewedAt,
                createdAt: ocrDocumentIntakes.createdAt,
              })
              .from(ocrDocumentIntakes)
              .where(eq(ocrDocumentIntakes.documentClass, 'PASSPORT'))
              .orderBy(desc(ocrDocumentIntakes.id))
              .limit(250),
        isViewer
          ? Promise.resolve([])
          : db
              .select()
              .from(travelDocAuditLogs)
              .where(
                inArray(travelDocAuditLogs.entityType, [
                  'PASSPORT_INTEGRATION',
                  'TRAVEL_DOCUMENT',
                  'VISA_APPLICATION',
                  'UMRAH_PASSENGER',
                ])
              )
              .orderBy(desc(travelDocAuditLogs.id))
              .limit(200),
      ]);

      res.json({
        actorRole: actor.role,
        canViewRawPassportImages: !isViewer,
        retentionPolicyDays,
        passengers: isViewer
          ? passengers.map((p) => ({
              ...p,
              passportNumber: p.passportNumber ? maskPassportNumber(p.passportNumber) : null,
            }))
          : passengers,
        groups,
        bookings: bookingRows,
        visaApplications: isViewer
          ? visaApps.map((v) => ({
              ...v,
              passportNumber: maskPassportNumber(v.passportNumber),
            }))
          : visaApps,
        passportVersions: isViewer
          ? passportVersions.map((d) => ({
              ...d,
              documentNumber: d.documentNumber ? maskPassportNumber(d.documentNumber) : null,
              fileUrl: null,
            }))
          : passportVersions,
        passportIntakes: passportIntakes.map((row) => ({
          id: row.id,
          intakeCode: row.intakeCode,
          fileSha256: row.fileSha256,
          originalFileName: row.originalFileName,
          mimeType: row.mimeType,
          fileSizeBytes: row.fileSizeBytes,
          pgDocumentId: row.pgDocumentId,
          linkedBookingId: row.linkedBookingId,
          extractedFields: safeParseIntegrationJson(row.extractedFieldsJson, {}),
          correctedFields: safeParseIntegrationJson(row.correctedFieldsJson, null),
          reviewStatus: row.reviewStatus,
          reviewedByEmail: row.reviewedByEmail,
          reviewedAt: row.reviewedAt,
          createdAt: row.createdAt,
          imageUrl: row.pgDocumentId
            ? `/api/documents/${row.pgDocumentId}/file`
            : `/api/umrah/passport-integration/image/${row.id}`,
        })),
        auditLogs,
      });
    } catch (err) {
      sendError(res, err, 'Unable to load passport integration context.');
    }
  }
);

umrahRouter.get(
  '/passport-integration/image/:intakeId',
  requireRole('admin', 'finance', 'staff'),
  async (req, res) => {
    try {
      await ensureOcrIntakesTable();
      const intakeId = parseId(req.params.intakeId);
      if (!intakeId) throw new UmrahHttpError(400, 'Invalid passport archive ID.');
      const [row] = await db
        .select({
          originalFileName: ocrDocumentIntakes.originalFileName,
          mimeType: ocrDocumentIntakes.mimeType,
          originalDataBase64: ocrDocumentIntakes.originalDataBase64,
        })
        .from(ocrDocumentIntakes)
        .where(eq(ocrDocumentIntakes.id, intakeId))
        .limit(1);

      if (!row?.originalDataBase64 || !row.mimeType) {
        throw new UmrahHttpError(404, 'Original passport image archive not found.');
      }
      const mime = row.mimeType.toLowerCase();
      if (!ALLOWED_PASSPORT_IMAGE_MIMES.has(mime)) {
        throw new UmrahHttpError(400, 'Unsupported passport archive MIME type.');
      }
      const bytes = Buffer.from(row.originalDataBase64, 'base64');
      const check = validatePassportBinaryUpload(bytes, mime, {
        maxBytes: PASSPORT_MAX_ARCHIVE_BYTES,
        requireRasterImage: true,
        minDim: 1,
      });
      if (!check.ok) {
        throw new UmrahHttpError(400, 'Arsip gambar paspor tidak lolos verifikasi biner.');
      }
      const safeName = String(row.originalFileName || 'passport-original.jpg').replace(
        /[^a-zA-Z0-9._-]/g,
        '_'
      );
      res.setHeader('Content-Type', mime);
      res.setHeader('Content-Disposition', `inline; filename="${safeName}"`);
      res.setHeader('X-Content-Type-Options', 'nosniff');
      res.setHeader('Content-Security-Policy', 'sandbox');
      res.setHeader('Cache-Control', 'private, no-store');
      res.send(bytes);
    } catch (err) {
      sendError(res, err, 'Unable to load preserved passport image.');
    }
  }
);

umrahRouter.post(
  '/passport-integration/retention/purge',
  requireRole('admin'),
  async (req, res) => {
    try {
      await ensureUmrahSchema();
      await ensureTravelDocsSchema();
      await ensureOcrIntakesTable();

      const actor = getVerifiedActor(req);
      const body = (req.body || {}) as Record<string, unknown>;
      const defaultDays = getPassportRetentionDays();
      const rawDays = body.olderThanDays != null ? Number(body.olderThanDays) : defaultDays;
      if (!Number.isFinite(rawDays) || rawDays < 1 || rawDays > 3650) {
        throw new UmrahHttpError(400, 'olderThanDays harus di antara 1 sampai 3650 hari.');
      }
      const olderThanDays = Math.round(rawDays);
      const dryRun = Boolean(body.dryRun);
      const includeSupersededOnly = body.includeSupersededOnly !== false;
      const cutoffDate = new Date(Date.now() - olderThanDays * 24 * 60 * 60 * 1000);

      const purgeOutcome = await db.transaction(async (tx) => {
        const [activeDocs, candidateIntakes, candidateDocs] = await Promise.all([
          tx
            .select({
              id: travelDocuments.id,
              pgDocumentId: travelDocuments.pgDocumentId,
              fileSha256: travelDocuments.fileUrl,
            })
            .from(travelDocuments)
            .where(and(eq(travelDocuments.docCategory, 'PASSPORT'), eq(travelDocuments.isLatest, true))),
          tx
            .select({
              id: ocrDocumentIntakes.id,
              intakeCode: ocrDocumentIntakes.intakeCode,
              pgDocumentId: ocrDocumentIntakes.pgDocumentId,
              createdAt: ocrDocumentIntakes.createdAt,
            })
            .from(ocrDocumentIntakes)
            .where(
              and(
                eq(ocrDocumentIntakes.documentClass, 'PASSPORT'),
                lt(ocrDocumentIntakes.createdAt, cutoffDate)
              )
            ),
          tx
            .select({
              id: documents.id,
              documentNumber: documents.documentNumber,
              title: documents.title,
              supersededByDocumentId: documents.supersededByDocumentId,
              createdAt: documents.createdAt,
            })
            .from(documents)
            .where(
              and(
                isNotNull(documents.fileData),
                isNotNull(documents.supersededByDocumentId),
                lt(documents.createdAt, cutoffDate)
              )
            ),
        ]);

        const activePgIds = new Set(
          activeDocs.map((d) => d.pgDocumentId).filter((v): v is number => typeof v === 'number')
        );

        const intakesToPurge = candidateIntakes.filter((i) => {
          if (!includeSupersededOnly) return true;
          return !i.pgDocumentId || !activePgIds.has(i.pgDocumentId);
        });

        const docsToPurge = candidateDocs.filter(
          (d) =>
            (String(d.documentNumber || '').toUpperCase().startsWith('PPDOC-') ||
              String(d.title || '').toUpperCase().startsWith('PASPOR ')) &&
            !activePgIds.has(d.id)
        );

        let purgedIntakesCount = 0;
        let scrubbedDocsCount = 0;

        if (!dryRun) {
          const intakeIds = intakesToPurge.map((i) => i.id);
          if (intakeIds.length > 0) {
            await tx.delete(ocrDocumentIntakes).where(inArray(ocrDocumentIntakes.id, intakeIds));
            purgedIntakesCount = intakeIds.length;
          }

          const docIds = docsToPurge.map((d) => d.id);
          if (docIds.length > 0) {
            await tx
              .update(documents)
              .set({
                fileData: null,
                fileSize: 0,
                description: `[PURGED_BY_RETENTION_POLICY_${olderThanDays}D]`,
              })
              .where(inArray(documents.id, docIds));
            scrubbedDocsCount = docIds.length;
          }

          if (purgedIntakesCount > 0 || scrubbedDocsCount > 0) {
            await tx.insert(travelDocAuditLogs).values({
              entityType: 'PASSPORT_INTEGRATION',
              entityId: 0,
              version: null,
              action: 'RETENTION_PURGE',
              previousStatus: 'ARCHIVED',
              newStatus: 'PURGED',
              actorUid: actor.uid,
              actorEmail: actor.email,
              actorRole: actor.role,
              summary: `Retensi ${olderThanDays} hari: ${purgedIntakesCount} arsip intake dihapus, ${scrubbedDocsCount} gambar dokumen superseded dibersihkan.`,
              metadataJson: JSON.stringify({
                olderThanDays,
                includeSupersededOnly,
                purgedIntakesCount,
                scrubbedDocsCount,
                cutoffIso: cutoffDate.toISOString(),
              }),
            });
          }
        }

        return {
          dryRun,
          olderThanDays,
          includeSupersededOnly,
          cutoffIso: cutoffDate.toISOString(),
          eligibleIntakesCount: intakesToPurge.length,
          eligibleDocumentsCount: docsToPurge.length,
          purgedIntakesCount,
          scrubbedDocsCount,
        };
      });

      logSecurityEvent({
        level: 'info',
        event: 'umrah.passport_integration.retention_purge',
        requestId: extractRequestId(req.headers),
        actorUid: actor.uid,
        actorEmail: actor.email,
        actorRole: actor.role,
        targetType: 'ocr_document_intakes',
        detail: {
          dryRun: purgeOutcome.dryRun,
          olderThanDays: purgeOutcome.olderThanDays,
          eligibleIntakes: purgeOutcome.eligibleIntakesCount,
          eligibleDocs: purgeOutcome.eligibleDocumentsCount,
          purgedIntakes: purgeOutcome.purgedIntakesCount,
          scrubbedDocs: purgeOutcome.scrubbedDocsCount,
        },
      });

      res.json(purgeOutcome);
    } catch (err) {
      sendError(res, err, 'Unable to run passport retention policy.');
    }
  }
);

umrahRouter.delete(
  '/passport-integration/intakes/:id',
  requireRole('admin', 'finance'),
  async (req, res) => {
    try {
      await ensureUmrahSchema();
      await ensureTravelDocsSchema();
      await ensureOcrIntakesTable();

      const actor = getVerifiedActor(req);
      const id = parseId(req.params.id);
      if (!id) throw new UmrahHttpError(400, 'Invalid passport intake ID.');
      const force = String(req.query.force || '').toLowerCase() === 'true';
      if (force && actor.role !== 'admin') {
        throw new UmrahHttpError(403, 'Penghapusan paksa arsip aktif hanya untuk role admin.');
      }

      const deletedOutcome = await db.transaction(async (tx) => {
        const [intake] = await tx
          .select({
            id: ocrDocumentIntakes.id,
            intakeCode: ocrDocumentIntakes.intakeCode,
            pgDocumentId: ocrDocumentIntakes.pgDocumentId,
          })
          .from(ocrDocumentIntakes)
          .where(eq(ocrDocumentIntakes.id, id))
          .limit(1);

        if (!intake) {
          throw new UmrahHttpError(404, 'Arsip scan paspor tidak ditemukan.');
        }

        if (intake.pgDocumentId && !force) {
          const [activeRef] = await tx
            .select({ id: travelDocuments.id, docCode: travelDocuments.docCode })
            .from(travelDocuments)
            .where(
              and(
                eq(travelDocuments.pgDocumentId, intake.pgDocumentId),
                eq(travelDocuments.isLatest, true)
              )
            )
            .limit(1);
          if (activeRef) {
            throw new UmrahHttpError(
              409,
              `Arsip ${intake.intakeCode} masih tertaut ke dokumen paspor aktif (${activeRef.docCode}). Gunakan re-scan untuk mengganti versi terlebih dahulu.`
            );
          }
        }

        await tx.delete(ocrDocumentIntakes).where(eq(ocrDocumentIntakes.id, id));
        if (intake.pgDocumentId) {
          await tx
            .update(documents)
            .set({
              fileData: null,
              fileSize: 0,
              description: '[DELETED_BY_ARCHIVE_POLICY]',
            })
            .where(eq(documents.id, intake.pgDocumentId));
        }

        await tx.insert(travelDocAuditLogs).values({
          entityType: 'PASSPORT_INTEGRATION',
          entityId: id,
          version: null,
          action: 'INTAKE_DELETE',
          previousStatus: 'ARCHIVED',
          newStatus: 'DELETED',
          actorUid: actor.uid,
          actorEmail: actor.email,
          actorRole: actor.role,
          summary: `Arsip gambar paspor ${intake.intakeCode} dihapus oleh ${actor.email}.`,
          metadataJson: JSON.stringify({
            intakeId: id,
            intakeCode: intake.intakeCode,
            pgDocumentId: intake.pgDocumentId,
            force,
          }),
        });

        return { deletedId: id, intakeCode: intake.intakeCode };
      });

      logSecurityEvent({
        level: 'info',
        event: 'umrah.passport_integration.intake_deleted',
        requestId: extractRequestId(req.headers),
        actorUid: actor.uid,
        actorEmail: actor.email,
        actorRole: actor.role,
        targetType: 'ocr_document_intakes',
        targetId: id,
      });

      res.json(deletedOutcome);
    } catch (err) {
      sendError(res, err, 'Unable to delete passport archive.');
    }
  }
);

umrahRouter.post(
  '/passport-integration/sync',
  requireRole('admin', 'finance', 'staff'),
  async (req, res) => {
    try {
      await ensureUmrahSchema();
      await ensureTravelDocsSchema();
      await ensureOcrIntakesTable();

      const actor = getVerifiedActor(req);
      const body = (req.body || {}) as Record<string, unknown>;
      const rawEntries = Array.isArray(body.entries) ? body.entries.slice(0, 100) : [];
      if (rawEntries.length === 0) {
        throw new UmrahHttpError(400, 'Minimal satu data paspor harus dikirim untuk sinkronisasi ERP.');
      }
      const defaultGroupId = parseId(body.defaultGroupId ?? body.groupId);
      const defaultBookingId = parseId(body.defaultBookingId ?? body.bookingId);

      const syncResult = await db.transaction(async (tx) => {
        const [allPassengersRaw, allGroups, allBookings, allVisaApps, allPassportDocs, existingIntakes] =
          await Promise.all([
            tx.select().from(umrahPassengers),
            tx.select().from(umrahGroups),
            tx.select({ id: bookings.id, reference: bookings.reference }).from(bookings),
            tx.select().from(visaApplications),
            tx
              .select()
              .from(travelDocuments)
              .where(eq(travelDocuments.docCategory, 'PASSPORT'))
              .orderBy(desc(travelDocuments.version), desc(travelDocuments.id)),
            tx
              .select({
                id: ocrDocumentIntakes.id,
                intakeCode: ocrDocumentIntakes.intakeCode,
                fileSha256: ocrDocumentIntakes.fileSha256,
                pgDocumentId: ocrDocumentIntakes.pgDocumentId,
                linkedBookingId: ocrDocumentIntakes.linkedBookingId,
              })
              .from(ocrDocumentIntakes)
              .where(eq(ocrDocumentIntakes.documentClass, 'PASSPORT')),
          ]);

        const passengerPool: ExistingErpPassengerRef[] = allPassengersRaw.map((p) => ({
          id: p.id,
          groupId: p.groupId,
          bookingId: p.bookingId,
          hhrPassengerId: p.hhrPassengerId,
          firestoreManifestId: p.firestoreManifestId,
          fullName: p.fullName,
          passportNumber: p.passportNumber,
          passportExpiry: p.passportExpiry,
          visaNumber: p.visaNumber,
          gender: p.gender,
          nationality: p.nationality,
          phone: p.phone,
          roomPreference: p.roomPreference,
          specialNeeds: p.specialNeeds,
          status: p.status,
        }));

        const groupMap = new Map(allGroups.map((g) => [g.id, g]));
        const bookingMap = new Map(allBookings.map((b) => [b.id, b]));
        const results: Array<{
          manifestRecordId: string | null;
          passengerId: number;
          passengerAction: 'REUSED' | 'CREATED';
          matchedBy: string | null;
          bookingId: number | null;
          groupId: number | null;
          visaApplicationId: number | null;
          visaAction: 'LINKED_UPDATED' | 'DRAFT_CREATED' | 'NONE';
          travelDocumentId: number | null;
          passportVersion: number | null;
          pgDocumentId: number | null;
          ocrIntakeId: number | null;
          originalImageUrl: string | null;
          manualCorrectionsCount: number;
          diffsCount: number;
        }> = [];

        for (const rawItem of rawEntries) {
          const item = (rawItem || {}) as Record<string, unknown>;
          const manifestRecordId = cleanText(item.manifestRecordId ?? item.id, 120);
          const fullName = normalizePersonNameKey(String(item.fullName ?? ''));
          const passportNumber = normalizePassportNumberKey(String(item.passportNumber ?? ''));
          if (!passportNumber || !fullName) {
            throw new UmrahHttpError(
              400,
              'No. Paspor dan Nama Lengkap wajib diisi sebelum integrasi ke manifest & visa.'
            );
          }

          const endorsementName = cleanText(item.endorsementName, 180)?.toUpperCase() || '';
          const parsedExpiry =
            isoDateOrNull(parsePassportDateInput(String(item.expiryDate ?? item.passportExpiry ?? ''))) ||
            null;
          const parsedIssueDate =
            isoDateOrNull(parsePassportDateInput(String(item.issueDate ?? ''))) || null;
          const parsedDob =
            isoDateOrNull(parsePassportDateInput(String(item.dateOfBirth ?? ''))) || null;
          const normNationality =
            normalizeNationalityCode(String(item.nationality ?? '')) || 'ID';
          const erpGender = normalizeErpGender(String(item.gender ?? ''));
          const placeOfBirth = cleanText(item.placeOfBirth, 100)?.toUpperCase() || '';
          const issuingOffice = cleanText(item.issuingOffice, 140)?.toUpperCase() || '';
          const registrationNo = cleanText(item.registrationNo, 80)?.toUpperCase() || '';
          const personalNumber = cleanText(item.personalNumber, 60)?.toUpperCase() || '';
          const passportType = cleanText(item.passportType, 12)?.toUpperCase() || 'P';
          const manuallyConfirmed = Boolean(item.manuallyConfirmed);
          const targetPassengerId = parseId(item.targetPassengerId);
          const requestedGroupId = parseId(item.groupId) ?? defaultGroupId;
          const requestedBookingId = parseId(item.bookingId) ?? defaultBookingId;
          const requestedVisaId = parseId(item.visaApplicationId);
          const createVisaDraftIfMissing = Boolean(item.createVisaDraftIfMissing);
          const replaceMode =
            String(item.replaceMode || 'AUTO').toUpperCase() === 'RESCAN_REPLACE'
              ? 'RESCAN_REPLACE'
              : 'AUTO';

          if (requestedBookingId && !bookingMap.has(requestedBookingId)) {
            throw new UmrahHttpError(400, `Booking #${requestedBookingId} tidak ditemukan.`);
          }
          if (requestedGroupId && !groupMap.has(requestedGroupId)) {
            throw new UmrahHttpError(400, `Umrah Group #${requestedGroupId} tidak ditemukan.`);
          }

          const linkedGroup = requestedGroupId ? groupMap.get(requestedGroupId) || null : null;
          const preSelectedVisa = requestedVisaId
            ? allVisaApps.find((v) => v.id === requestedVisaId) || null
            : null;
          if (requestedVisaId && !preSelectedVisa) {
            throw new UmrahHttpError(400, `Aplikasi Visa #${requestedVisaId} tidak ditemukan.`);
          }

          // 1 & 2 & 3. Resolve target passenger safely — reuses existing, prevents duplicate passport #
          const resolution = resolvePassengerForPassportSync(
            {
              manifestRecordId,
              targetPassengerId,
              fullName,
              endorsementName,
              passportNumber,
              passportExpiry: parsedExpiry,
              gender: erpGender,
              nationality: normNationality,
            },
            passengerPool
          );

          if (resolution.kind === 'CONFLICT') {
            throw new UmrahHttpError(409, resolution.conflict);
          }

          // Check explicit visa ownership consistency before applying DB mutations
          if (preSelectedVisa?.passengerId != null && resolution.kind === 'REUSE_EXISTING') {
            if (preSelectedVisa.passengerId !== resolution.passenger.id) {
              throw new UmrahHttpError(
                409,
                `Aplikasi Visa ${preSelectedVisa.applicationCode} sudah terhubung ke jamaah lain (#${preSelectedVisa.passengerId}).`
              );
            }
          } else if (preSelectedVisa?.passengerId != null && resolution.kind === 'CREATE_NEW') {
            const ownerPax = passengerPool.find((p) => p.id === preSelectedVisa.passengerId);
            if (
              ownerPax?.passportNumber &&
              normalizePassportNumberKey(ownerPax.passportNumber) !== passportNumber
            ) {
              throw new UmrahHttpError(
                409,
                `Aplikasi Visa ${preSelectedVisa.applicationCode} dimiliki jamaah ${ownerPax.fullName} dengan No. Paspor berbeda (${ownerPax.passportNumber}).`
              );
            }
          }

          const effectiveGroupId = requestedGroupId ?? linkedGroup?.id ?? null;
          const preliminaryBookingId =
            requestedBookingId ??
            preSelectedVisa?.bookingId ??
            linkedGroup?.bookingId ??
            null;

          let resolvedPax: ExistingErpPassengerRef;
          let passengerAction: 'REUSED' | 'CREATED';
          let passengerDiffs: Array<{ field: string; label: string; before: string; after: string }> = [];

          if (resolution.kind === 'REUSE_EXISTING') {
            const { patch, diffs } = buildPassengerNonDestructiveUpdate(
              resolution.passenger,
              {
                manifestRecordId,
                fullName,
                endorsementName,
                passportNumber,
                passportExpiry: parsedExpiry,
                gender: erpGender,
                nationality: normNationality,
              },
              effectiveGroupId,
              preliminaryBookingId
            );
            passengerDiffs = diffs;
            passengerAction = 'REUSED';
            const [updatedPax] = await tx
              .update(umrahPassengers)
              .set({
                groupId: patch.groupId,
                bookingId: patch.bookingId,
                firestoreManifestId: patch.firestoreManifestId,
                fullName: patch.fullName,
                passportNumber: patch.passportNumber,
                passportExpiry: patch.passportExpiry,
                gender: patch.gender,
                nationality: patch.nationality,
                specialNeeds: patch.specialNeeds,
                updatedAt: new Date(),
              })
              .where(eq(umrahPassengers.id, resolution.passenger.id))
              .returning();

            resolvedPax = {
              id: updatedPax.id,
              groupId: updatedPax.groupId,
              bookingId: updatedPax.bookingId,
              hhrPassengerId: updatedPax.hhrPassengerId,
              firestoreManifestId: updatedPax.firestoreManifestId,
              fullName: updatedPax.fullName,
              passportNumber: updatedPax.passportNumber,
              passportExpiry: updatedPax.passportExpiry,
              visaNumber: updatedPax.visaNumber,
              gender: updatedPax.gender,
              nationality: updatedPax.nationality,
              phone: updatedPax.phone,
              roomPreference: updatedPax.roomPreference,
              specialNeeds: updatedPax.specialNeeds,
              status: updatedPax.status,
            };
            const poolIdx = passengerPool.findIndex((p) => p.id === resolvedPax.id);
            if (poolIdx >= 0) passengerPool[poolIdx] = resolvedPax;
          } else {
            const initialSpecialNeeds = endorsementName
              ? `Endorsement: ${endorsementName}`.slice(0, 1000)
              : null;
            const [insertedPax] = await tx
              .insert(umrahPassengers)
              .values({
                groupId: effectiveGroupId,
                bookingId: preliminaryBookingId,
                firestoreManifestId: manifestRecordId,
                fullName: fullName.slice(0, 180),
                passportNumber: passportNumber.slice(0, 60),
                passportExpiry: parsedExpiry,
                gender: erpGender,
                nationality: normNationality.slice(0, 80),
                specialNeeds: initialSpecialNeeds,
                status: manuallyConfirmed ? 'CONFIRMED' : 'REGISTERED',
              })
              .returning();
            passengerAction = 'CREATED';
            resolvedPax = {
              id: insertedPax.id,
              groupId: insertedPax.groupId,
              bookingId: insertedPax.bookingId,
              hhrPassengerId: insertedPax.hhrPassengerId,
              firestoreManifestId: insertedPax.firestoreManifestId,
              fullName: insertedPax.fullName,
              passportNumber: insertedPax.passportNumber,
              passportExpiry: insertedPax.passportExpiry,
              visaNumber: insertedPax.visaNumber,
              gender: insertedPax.gender,
              nationality: insertedPax.nationality,
              phone: insertedPax.phone,
              roomPreference: insertedPax.roomPreference,
              specialNeeds: insertedPax.specialNeeds,
              status: insertedPax.status,
            };
            passengerPool.push(resolvedPax);
          }

          const finalBookingId =
            requestedBookingId ??
            resolvedPax.bookingId ??
            preSelectedVisa?.bookingId ??
            (resolvedPax.groupId ? groupMap.get(resolvedPax.groupId)?.bookingId ?? null : null);

          if (finalBookingId && resolvedPax.bookingId !== finalBookingId) {
            await tx
              .update(umrahPassengers)
              .set({ bookingId: finalBookingId, updatedAt: new Date() })
              .where(eq(umrahPassengers.id, resolvedPax.id));
            resolvedPax.bookingId = finalBookingId;
          }

          // 4 & 7. Manual corrections & OCR verification payload
          const manualCorrections: PassportManualCorrection[] = Array.isArray(item.manualCorrections)
            ? (item.manualCorrections as Array<Record<string, unknown>>)
                .slice(0, 20)
                .map((c) => ({
                  field: String(c.field || 'fullName') as PassportManualCorrection['field'],
                  label: String(c.label || c.field || '').slice(0, 80),
                  before: String(c.before ?? '').slice(0, 240),
                  after: String(c.after ?? '').slice(0, 240),
                }))
            : [];

          const extractedSnapshot = {
            passportNumber: maskPassportNumber(passportNumber),
            passportType,
            fullName,
            endorsementName,
            nationality: normNationality,
            gender: erpGender,
            placeOfBirth,
            dateOfBirth: parsedDob,
            issueDate: parsedIssueDate,
            expiryDate: parsedExpiry,
            issuingOffice,
            registrationNo,
            personalNumber: maskPassportNumber(personalNumber),
            mrzLine1: maskMrzLine(cleanText(item.mrzLine1, 60) || ''),
            mrzLine2: maskMrzLine(cleanText(item.mrzLine2, 60) || ''),
            mrzValid: typeof item.mrzValid === 'boolean' ? item.mrzValid : null,
            validationStatus: cleanText(item.validationStatus, 40),
            passengerId: resolvedPax.id,
          };

          // 5 & 6. Preserve original passport image immutably + support re-scan versioning
          const decodedOriginal = decodePassportDataUrlImage(item.originalImageDataUrl);
          const sourceFileName =
            cleanText(item.sourceFileName, 200) || `PASPOR_${passportNumber}.jpg`;
          const ocrConfidenceNum =
            typeof item.ocrConfidence === 'number' && Number.isFinite(item.ocrConfidence)
              ? Math.max(0, Math.min(100, item.ocrConfidence))
              : null;

          const priorLatestPassport =
            allPassportDocs.find(
              (d) =>
                d.isLatest &&
                (d.passengerId === resolvedPax.id ||
                  (d.documentNumber &&
                    normalizePassportNumberKey(d.documentNumber) === passportNumber))
            ) || null;

          let ocrIntakeId: number | null = parseId(item.erpIntakeId);
          let pgDocumentId: number | null = parseId(item.erpDocumentId);
          let fileSha256: string | null = null;

          if (decodedOriginal) {
            fileSha256 = decodedOriginal.sha256Hex;
            const duplicateArchive =
              replaceMode !== 'RESCAN_REPLACE'
                ? existingIntakes.find(
                    (ex) =>
                      ex.fileSha256 === decodedOriginal.sha256Hex &&
                      (ex.linkedBookingId === finalBookingId || finalBookingId === null)
                  ) || null
                : null;

            if (duplicateArchive) {
              ocrIntakeId = duplicateArchive.id;
              pgDocumentId = duplicateArchive.pgDocumentId ?? pgDocumentId;
            }

            // Create/preserve booking documents archive entry whenever a booking is linked
            if (finalBookingId && (!duplicateArchive || !pgDocumentId)) {
              let previousPgDocId: number | null = priorLatestPassport?.pgDocumentId ?? null;
              if (!previousPgDocId) {
                const previousBookingPassportDocs = await tx
                  .select({ id: documents.id })
                  .from(documents)
                  .where(
                    and(
                      eq(documents.bookingId, finalBookingId),
                      eq(documents.title, `PASPOR ${passportNumber} - ${resolvedPax.fullName}`)
                    )
                  )
                  .orderBy(desc(documents.id))
                  .limit(1);
                previousPgDocId = previousBookingPassportDocs[0]?.id ?? null;
              }

              const [savedPgDoc] = await tx
                .insert(documents)
                .values({
                  documentNumber: makeIntegrationCode('PPDOC').slice(0, 120),
                  documentType: 'OTHER',
                  bookingId: finalBookingId,
                  title: `PASPOR ${passportNumber} - ${resolvedPax.fullName}`.slice(0, 180),
                  description: `Arsip gambar paspor asli (${sourceFileName}) jamaah #${resolvedPax.id}`,
                  issueDate: new Date().toISOString().slice(0, 10),
                  fileName: sourceFileName,
                  mimeType: decodedOriginal.mimeType,
                  fileSize: decodedOriginal.bytes.length,
                  fileData: decodedOriginal.normalizedDataUrl,
                  isFinalized: manuallyConfirmed,
                  version: priorLatestPassport ? priorLatestPassport.version + 1 : previousPgDocId ? 2 : 1,
                })
                .returning();

              pgDocumentId = savedPgDoc.id;

              if (previousPgDocId && previousPgDocId !== savedPgDoc.id) {
                await tx
                  .update(documents)
                  .set({ supersededByDocumentId: savedPgDoc.id })
                  .where(eq(documents.id, previousPgDocId));
              }
            }

            if (!duplicateArchive) {
              const [savedIntake] = await tx
                .insert(ocrDocumentIntakes)
                .values({
                  intakeCode: makeIntegrationCode('PPIMG'),
                  fileSha256: decodedOriginal.sha256Hex,
                  originalFileName: sourceFileName,
                  mimeType: decodedOriginal.mimeType,
                  fileSizeBytes: decodedOriginal.bytes.length,
                  originalDataBase64: decodedOriginal.base64,
                  pgDocumentId,
                  linkedBookingId: finalBookingId,
                  documentClass: 'PASSPORT',
                  classificationConfidence: '100.00',
                  ocrEngine: 'CLIENT_PASSPORT_OCR',
                  meanConfidence: ocrConfidenceNum != null ? ocrConfidenceNum.toFixed(2) : null,
                  rawText:
                    item.mrzLine1 || item.mrzLine2
                      ? '[MRZ_PROTECTED]'
                      : '',
                  extractedFieldsJson: JSON.stringify(extractedSnapshot),
                  correctedFieldsJson: manualCorrections.length
                    ? JSON.stringify(manualCorrections)
                    : null,
                  validationIssuesJson: JSON.stringify(
                    item.validationSummary ? [{ summary: String(item.validationSummary) }] : []
                  ),
                  reviewStatus: manuallyConfirmed ? 'HUMAN_VERIFIED' : 'NEEDS_REVIEW',
                  reviewedByUid: manuallyConfirmed ? actor.uid : null,
                  reviewedByEmail: manuallyConfirmed ? actor.email : null,
                  reviewedAt: manuallyConfirmed ? new Date() : null,
                  uploadedByUid: actor.uid,
                  uploadedByEmail: actor.email,
                })
                .returning();

              ocrIntakeId = savedIntake.id;
              existingIntakes.push({
                id: savedIntake.id,
                intakeCode: savedIntake.intakeCode,
                fileSha256: savedIntake.fileSha256,
                pgDocumentId: savedIntake.pgDocumentId,
                linkedBookingId: savedIntake.linkedBookingId,
              });
            }
          }

          // 7. Link & sync Visa Applications cleanly without overwriting workflow/pricing fields
          const matchingVisaApps = allVisaApps.filter((v) => {
            if (preSelectedVisa && v.id === preSelectedVisa.id) return true;
            if (v.passengerId === resolvedPax.id) return true;
            if (
              finalBookingId &&
              v.bookingId === finalBookingId &&
              v.passengerId == null &&
              ((v.passportNumber &&
                normalizePassportNumberKey(v.passportNumber) === passportNumber) ||
                normalizePersonNameKey(v.applicantName) === fullName)
            ) {
              return true;
            }
            return false;
          });

          let primaryVisaId: number | null = preSelectedVisa?.id ?? null;
          let visaAction: 'LINKED_UPDATED' | 'DRAFT_CREATED' | 'NONE' = 'NONE';
          const syncedVisaIds: number[] = [];

          for (const va of matchingVisaApps) {
            const [updatedVisa] = await tx
              .update(visaApplications)
              .set({
                passengerId: resolvedPax.id,
                applicantName: fullName.slice(0, 180),
                passportNumber: passportNumber.slice(0, 60),
                passportExpiry: parsedExpiry ?? va.passportExpiry,
                nationality: normNationality.slice(0, 80),
                updatedAt: new Date(),
              })
              .where(eq(visaApplications.id, va.id))
              .returning();
            if (updatedVisa) {
              syncedVisaIds.push(updatedVisa.id);
              if (primaryVisaId == null) primaryVisaId = updatedVisa.id;
              visaAction = 'LINKED_UPDATED';
              const idx = allVisaApps.findIndex((x) => x.id === updatedVisa.id);
              if (idx >= 0) allVisaApps[idx] = updatedVisa;
            }
          }

          if (syncedVisaIds.length === 0 && createVisaDraftIfMissing && finalBookingId) {
            const [createdVisa] = await tx
              .insert(visaApplications)
              .values({
                applicationCode: makeIntegrationCode('VISA'),
                bookingId: finalBookingId,
                passengerId: resolvedPax.id,
                applicantName: fullName.slice(0, 180),
                passportNumber: passportNumber.slice(0, 60),
                passportExpiry: parsedExpiry,
                nationality: normNationality.slice(0, 80),
                visaType: 'UMRAH_VISA',
                shirkaId: linkedGroup?.shirkaId ?? null,
                status: 'DRAFT',
                notes: `Dibuat otomatis dari Scan Paspor (${sourceFileName})`,
              })
              .returning();
            allVisaApps.push(createdVisa);
            syncedVisaIds.push(createdVisa.id);
            primaryVisaId = createdVisa.id;
            visaAction = 'DRAFT_CREATED';
          }

          // 8. Versioned Travel Document (docCategory='PASSPORT') when booking is known
          let travelDocumentId: number | null = null;
          let passportVersion: number | null = null;
          const originalImageUrl = pgDocumentId
            ? `/api/documents/${pgDocumentId}/file`
            : ocrIntakeId
            ? `/api/umrah/passport-integration/image/${ocrIntakeId}`
            : null;

          if (finalBookingId) {
            const priorLatestPassport =
              allPassportDocs.find(
                (d) =>
                  d.isLatest &&
                  (d.passengerId === resolvedPax.id ||
                    (d.documentNumber &&
                      normalizePassportNumberKey(d.documentNumber) === passportNumber))
              ) || null;

            const isReplacement = Boolean(priorLatestPassport);
            const nextDocCode =
              priorLatestPassport?.docCode ||
              `PP-${passportNumber.slice(0, 14)}-${resolvedPax.id}`.slice(0, 60);
            const nextVer = priorLatestPassport ? priorLatestPassport.version + 1 : 1;

            if (priorLatestPassport) {
              await tx
                .update(travelDocuments)
                .set({
                  isLatest: false,
                  processingStatus: 'SUPERSEDED',
                  updatedAt: new Date(),
                })
                .where(eq(travelDocuments.docCode, priorLatestPassport.docCode));
            }

            const [savedTravelDoc] = await tx
              .insert(travelDocuments)
              .values({
                docCode: nextDocCode,
                bookingId: finalBookingId,
                visaApplicationId: primaryVisaId,
                passengerId: resolvedPax.id,
                pgDocumentId,
                docCategory: 'PASSPORT',
                title: `Paspor ${passportNumber} — ${resolvedPax.fullName}`.slice(0, 180),
                documentNumber: passportNumber.slice(0, 100),
                version: nextVer,
                parentDocumentId: priorLatestPassport?.id ?? null,
                isLatest: true,
                issueDate: parsedIssueDate,
                expiryDate: parsedExpiry,
                processingStatus: manuallyConfirmed ? 'VERIFIED' : 'PENDING',
                fileName: sourceFileName,
                mimeType: decodedOriginal?.mimeType ?? priorLatestPassport?.mimeType ?? null,
                fileSize: decodedOriginal?.bytes.length ?? priorLatestPassport?.fileSize ?? null,
                fileUrl: originalImageUrl ?? priorLatestPassport?.fileUrl ?? null,
                notes: [
                  manuallyConfirmed ? 'Confirmed manual' : 'Menunggu review manual',
                  manualCorrections.length
                    ? `${manualCorrections.length} koreksi manual`
                    : '',
                  isReplacement ? `Re-scan menggantikan v${priorLatestPassport!.version}` : '',
                ]
                  .filter(Boolean)
                  .join(' · ')
                  .slice(0, 2000),
                createdByEmail: actor.email,
              })
              .returning();

            allPassportDocs.unshift(savedTravelDoc);
            travelDocumentId = savedTravelDoc.id;
            passportVersion = savedTravelDoc.version;
          }

          // 9. Maintain structured audit history
          const auditAction =
            passportVersion && passportVersion > 1
              ? 'RESCAN_REPLACE'
              : passengerAction === 'REUSED'
              ? 'REUSE_LINK'
              : 'CREATE';
          const summaryParts = [
            `Paspor ${passportNumber} (${resolvedPax.fullName})`,
            passengerAction === 'REUSED'
              ? `reuse jamaah #${resolvedPax.id} (${resolution.matchedBy})`
              : `buat jamaah #${resolvedPax.id}`,
            passportVersion ? `versi v${passportVersion}` : 'tanpa booking (arsip intake)',
            syncedVisaIds.length ? `visa #${syncedVisaIds.join(',#')}` : '',
            manualCorrections.length
              ? `${manualCorrections.length} koreksi manual tercatat`
              : '',
          ].filter(Boolean);

          await tx.insert(travelDocAuditLogs).values({
            entityType: 'PASSPORT_INTEGRATION',
            entityId: resolvedPax.id,
            version: passportVersion,
            action: auditAction,
            previousStatus: resolution.kind === 'REUSE_EXISTING' ? resolution.passenger.status : null,
            newStatus: manuallyConfirmed ? 'VERIFIED' : 'PENDING_REVIEW',
            actorUid: actor.uid,
            actorEmail: actor.email,
            actorRole: actor.role,
            summary: summaryParts.join(' · ').slice(0, 500),
            metadataJson: JSON.stringify({
              passportNumber,
              passengerId: resolvedPax.id,
              passengerAction,
              matchedBy: resolution.matchedBy,
              bookingId: finalBookingId,
              groupId: resolvedPax.groupId,
              visaApplicationId: primaryVisaId,
              syncedVisaIds,
              visaAction,
              travelDocumentId,
              passportVersion,
              pgDocumentId,
              ocrIntakeId,
              fileSha256,
              manualCorrections,
              passengerDiffs,
              mrzValid: typeof item.mrzValid === 'boolean' ? item.mrzValid : null,
              validationStatus: item.validationStatus ?? null,
              manuallyConfirmed,
            }).slice(0, 4000),
          });

          results.push({
            manifestRecordId,
            passengerId: resolvedPax.id,
            passengerAction,
            matchedBy: resolution.matchedBy,
            bookingId: finalBookingId,
            groupId: resolvedPax.groupId,
            visaApplicationId: primaryVisaId,
            visaAction,
            travelDocumentId,
            passportVersion,
            pgDocumentId,
            ocrIntakeId,
            originalImageUrl,
            manualCorrectionsCount: manualCorrections.length,
            diffsCount: passengerDiffs.length,
          });
        }

        return results;
      });

      logSecurityEvent({
        level: 'info',
        event: 'umrah.passport_integration.synced',
        requestId: extractRequestId(req.headers),
        actorUid: actor.uid,
        actorEmail: actor.email,
        actorRole: actor.role,
        targetType: 'umrah_passengers',
        targetId: syncResult.map((r) => r.passengerId).join(','),
        detail: { syncedCount: syncResult.length },
      });

      res.status(201).json({
        syncedCount: syncResult.length,
        results: syncResult,
      });
    } catch (err) {
      sendError(res, err, 'Unable to integrate passport data into ERP.');
    }
  }
);
