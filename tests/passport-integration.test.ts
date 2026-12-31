import { describe, it, after } from "node:test";
import assert from "node:assert/strict";
import { eq, inArray, like, or } from "drizzle-orm";
import { ensureHarnessReady, TEST_USERS } from "./_test-auth-harness";
import { db, pool } from "../src/db/index";
import {
  bookings,
  documents,
  ocrDocumentIntakes,
  parties,
  travelDocAuditLogs,
  travelDocuments,
  umrahGroups,
  umrahPassengers,
  visaApplications,
} from "../src/db/schema";
import {
  buildPassengerNonDestructiveUpdate,
  computePassportManualCorrections,
  normalizeErpGender,
  normalizePassportNumberKey,
  resolvePassengerForPassportSync,
  type ExistingErpPassengerRef,
} from "../src/lib/passport-integration";
import {
  PASSPORT_STORAGE_KEY,
  savePassportManifest,
  type PassportManifestRecord,
} from "../src/lib/id-passport-scanner";

// Two distinct valid minimal PNG files (1x1 transparent & 1x1 dark pixel) so SHA-256 differs on re-scan
const PNG_V1_DATA_URL =
  "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==";
const PNG_V2_DATA_URL =
  "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==";

describe("Phase 6: Passport Data Integration — Helpers & End-to-End ERP Workflow", () => {
  const createdIds: {
    partyIds: number[];
    bookingIds: number[];
    groupIds: number[];
    passengerIds: number[];
    visaIds: number[];
    travelDocIds: number[];
    documentIds: number[];
    intakeIds: number[];
  } = {
    partyIds: [],
    bookingIds: [],
    groupIds: [],
    passengerIds: [],
    visaIds: [],
    travelDocIds: [],
    documentIds: [],
    intakeIds: [],
  };

  async function cleanupTestData() {
    try {
      if (createdIds.passengerIds.length > 0) {
        await db
          .delete(travelDocAuditLogs)
          .where(inArray(travelDocAuditLogs.entityId, createdIds.passengerIds));
      }
      if (createdIds.intakeIds.length > 0) {
        await db
          .delete(ocrDocumentIntakes)
          .where(inArray(ocrDocumentIntakes.id, createdIds.intakeIds));
      }
      if (createdIds.travelDocIds.length > 0) {
        await db
          .delete(travelDocuments)
          .where(inArray(travelDocuments.id, createdIds.travelDocIds));
      }
      if (createdIds.visaIds.length > 0) {
        await db
          .delete(visaApplications)
          .where(inArray(visaApplications.id, createdIds.visaIds));
      }
      if (createdIds.bookingIds.length > 0) {
        await db
          .delete(travelDocuments)
          .where(inArray(travelDocuments.bookingId, createdIds.bookingIds));
        await db
          .delete(ocrDocumentIntakes)
          .where(inArray(ocrDocumentIntakes.linkedBookingId, createdIds.bookingIds));
        await db
          .delete(visaApplications)
          .where(inArray(visaApplications.bookingId, createdIds.bookingIds));
        await db
          .delete(documents)
          .where(inArray(documents.bookingId, createdIds.bookingIds));
        await db
          .delete(umrahPassengers)
          .where(inArray(umrahPassengers.bookingId, createdIds.bookingIds));
      }
      if (createdIds.passengerIds.length > 0) {
        await db
          .delete(umrahPassengers)
          .where(inArray(umrahPassengers.id, createdIds.passengerIds));
      }
      if (createdIds.documentIds.length > 0) {
        await db
          .delete(documents)
          .where(inArray(documents.id, createdIds.documentIds));
      }
      if (createdIds.groupIds.length > 0) {
        await db
          .delete(umrahGroups)
          .where(inArray(umrahGroups.id, createdIds.groupIds));
      }
      if (createdIds.bookingIds.length > 0) {
        await db
          .delete(bookings)
          .where(inArray(bookings.id, createdIds.bookingIds));
      }
      if (createdIds.partyIds.length > 0) {
        await db
          .delete(parties)
          .where(inArray(parties.id, createdIds.partyIds));
      }
      await db
        .delete(umrahPassengers)
        .where(like(umrahPassengers.passportNumber, "ZZP6%"));
      await db
        .delete(bookings)
        .where(or(like(bookings.reference, "ZZTEST-P6-%"), like(bookings.service, "ZZTEST-P6-%")));
    } catch {
      // ignore cleanup failures
    }
  }

  after(async () => {
    await cleanupTestData();
  });

  it("tracks manual corrections accurately while ignoring format-only normalizations", () => {
    const baseline = {
      passportNumber: "x529-1130",
      passportType: "P",
      fullName: "NUR FALAH SYARIF",
      endorsementName: "",
      nationality: "INDONESIA",
      gender: "L",
      placeOfBirth: "PEMALANG",
      dateOfBirth: "05 JUL 1976",
      issueDate: "25 FEB 2025",
      expiryDate: "25 FEB 2035",
      issuingOffice: "PEMALANG",
      registrationNo: "1A53LF4717-BRS",
      personalNumber: "",
    };

    const currentFormattedSame = {
      passportNumber: "X5291130",
      passportType: "P",
      fullName: "NUR FALAH SYARIF",
      endorsementName: "",
      nationality: "ID",
      gender: "M",
      placeOfBirth: "PEMALANG",
      dateOfBirth: "1976-07-05",
      issueDate: "2025-02-25",
      expiryDate: "2035-02-25",
      issuingOffice: "PEMALANG",
      registrationNo: "1A53LF4717-BRS",
      personalNumber: "",
    };

    assert.equal(
      computePassportManualCorrections(baseline, currentFormattedSame).length,
      0
    );

    const edited = {
      ...currentFormattedSame,
      fullName: "NUR FALAH SYARIF HAJI",
      placeOfBirth: "JAKARTA",
    };
    const diffs = computePassportManualCorrections(baseline, edited);
    assert.equal(diffs.length, 2);
    assert.equal(diffs[0].field, "fullName");
    assert.equal(diffs[0].after, "NUR FALAH SYARIF HAJI");
    assert.equal(diffs[1].field, "placeOfBirth");
    assert.equal(diffs[1].before, "PEMALANG");
    assert.equal(diffs[1].after, "JAKARTA");
  });

  it("resolves existing passengers safely, blocks duplicate passports, and builds non-destructive patches", () => {
    const existingPool: ExistingErpPassengerRef[] = [
      {
        id: 101,
        groupId: 10,
        bookingId: 50,
        hhrPassengerId: 88,
        firestoreManifestId: "scan-row-101",
        fullName: "AHMAD FAUZI",
        passportNumber: "C1122334",
        passportExpiry: "2031-01-10",
        visaNumber: "VISA-OLD-9",
        gender: "M",
        nationality: "ID",
        phone: "+628123456789",
        roomPreference: "Quad",
        specialNeeds: "Kursi Roda",
        status: "CONFIRMED",
      },
      {
        id: 102,
        groupId: 10,
        bookingId: 50,
        hhrPassengerId: null,
        firestoreManifestId: null,
        fullName: "SITI AMINAH",
        passportNumber: null,
        passportExpiry: null,
        visaNumber: null,
        gender: "F",
        nationality: "ID",
        phone: "+628199988877",
        roomPreference: "Triple",
        specialNeeds: null,
        status: "REGISTERED",
      },
    ];

    // Match by unassigned exact name
    const nameReuse = resolvePassengerForPassportSync(
      { fullName: "SITI AMINAH", passportNumber: "E8877665" },
      existingPool
    );
    assert.equal(nameReuse.kind, "REUSE_EXISTING");
    if (nameReuse.kind === "REUSE_EXISTING") {
      assert.equal(nameReuse.passenger.id, 102);
      assert.equal(nameReuse.matchedBy, "NAME_UNASSIGNED");
    }

    // Conflict when assigning passport owned by #101 to #102
    const conflict = resolvePassengerForPassportSync(
      { targetPassengerId: 102, fullName: "SITI AMINAH", passportNumber: "c112-2334" },
      existingPool
    );
    assert.equal(conflict.kind, "CONFLICT");
    assert.equal(conflict.matchedBy, "PASSPORT_OWNED_BY_OTHER");

    // Non-destructive patch preserves existing phone/roomPreference/visaNumber while updating passport info
    const { patch, diffs } = buildPassengerNonDestructiveUpdate(
      existingPool[0],
      {
        manifestRecordId: "scan-row-101",
        fullName: "AHMAD FAUZI",
        endorsementName: "AHMAD FAUZI BIN HASAN",
        passportNumber: "C1122334",
        passportExpiry: "2033-05-01",
        gender: "L",
        nationality: "INDONESIA",
      },
      null,
      null
    );
    assert.equal(patch.groupId, 10);
    assert.equal(patch.bookingId, 50);
    assert.equal(patch.passportExpiry, "2033-05-01");
    assert.equal(patch.gender, "M");
    assert.equal(patch.nationality, "ID");
    assert.ok(patch.specialNeeds?.includes("Kursi Roda"));
    assert.ok(patch.specialNeeds?.includes("Endorsement: AHMAD FAUZI BIN HASAN"));
    assert.ok(diffs.some((d) => d.field === "passportExpiry"));
    assert.equal(normalizeErpGender("P"), "F");
    assert.equal(normalizePassportNumberKey("x-529 1130"), "X5291130");
  });

  it("strips heavy originalImageDataUrl before persisting to browser localStorage", () => {
    const store = new Map<string, string>();
    (globalThis as unknown as { window?: unknown }).window = {
      localStorage: {
        getItem: (k: string) => store.get(k) ?? null,
        setItem: (k: string, v: string) => {
          store.set(k, v);
        },
        removeItem: (k: string) => {
          store.delete(k);
        },
      },
    };

    try {
      const sample: PassportManifestRecord = {
        id: "rec-strip-1",
        sourceFileName: "passport.png",
        passportNumber: "X1234567",
        fullName: "TEST USER",
        endorsementName: "",
        nationality: "ID",
        gender: "L",
        placeOfBirth: "JAKARTA",
        dateOfBirth: "1990-01-01",
        issueDate: "2024-01-01",
        expiryDate: "2034-01-01",
        issuingOffice: "JAKARTA",
        registrationNo: "REG-1",
        mrzLine1: "",
        mrzLine2: "",
        mrzValid: null,
        originalImageDataUrl: PNG_V1_DATA_URL,
        manualCorrections: [
          { field: "fullName", label: "Nama Lengkap", before: "TEST USR", after: "TEST USER" },
        ],
        linkedPassengerId: 55,
        erpPassportVersion: 2,
        updatedAt: new Date().toISOString(),
      };
      const res = savePassportManifest([sample]);
      assert.equal(res.ok, true);
      const persisted = JSON.parse(store.get(PASSPORT_STORAGE_KEY) || "[]") as PassportManifestRecord[];
      assert.equal(persisted.length, 1);
      assert.equal(persisted[0].originalImageDataUrl, undefined);
      assert.equal(persisted[0].linkedPassengerId, 55);
      assert.equal(persisted[0].manualCorrections?.length, 1);
    } finally {
      delete (globalThis as unknown as { window?: unknown }).window;
    }
  });

  it("integrates verified passports end-to-end across Manifest, Bookings, Visa, Image Archive, Re-scan Versioning, and Audit Logs", async () => {
    await ensureHarnessReady();
    const suffix = Date.now().toString().slice(-6);

    // Seed clean isolated test Party, Booking, Group, 2 Existing Passengers (1 unassigned + 1 owning another passport), and 1 SUBMITTED Visa Application
    const [party] = await db
      .insert(parties)
      .values({
        name: `ZZTEST-P6-CLIENT-${suffix}`,
        kind: "Client",
        code: `ZZP6C-${suffix}`,
      })
      .returning();
    createdIds.partyIds.push(party.id);

    const [booking] = await db
      .insert(bookings)
      .values({
        reference: `ZZTEST-P6-BK-${suffix}`,
        clientId: party.id,
        service: "ZZTEST-P6-UMRAH",
        description: "Test Booking Phase 6 Passport Integration",
        sell: "50000000",
        hpp: "35000000",
        invoiceDate: "2027-01-10",
        status: "Confirmed",
      })
      .returning();
    createdIds.bookingIds.push(booking.id);

    const [group] = await db
      .insert(umrahGroups)
      .values({
        groupCode: `ZZP6-${suffix}`,
        name: `Test Group ${suffix}`,
        bookingId: booking.id,
        departureDate: "2027-02-10",
        returnDate: "2027-02-20",
        paxTarget: 40,
        status: "CONFIRMED",
      })
      .returning();
    createdIds.groupIds.push(group.id);

    const [paxUnassigned] = await db
      .insert(umrahPassengers)
      .values({
        groupId: group.id,
        bookingId: booking.id,
        fullName: `AHMAD SYARIF ${suffix}`,
        passportNumber: null,
        visaNumber: "VISA-EXIST-991",
        gender: "M",
        nationality: "ID",
        phone: "+628111999888",
        roomPreference: "Double",
        specialNeeds: "Vegetarian",
        status: "CONFIRMED",
      })
      .returning();
    createdIds.passengerIds.push(paxUnassigned.id);

    const ppOther = `ZZP6OTHER${suffix.slice(-4)}`;
    const [paxOther] = await db
      .insert(umrahPassengers)
      .values({
        groupId: group.id,
        bookingId: booking.id,
        fullName: `BUDI SANTOSO ${suffix}`,
        passportNumber: ppOther,
        passportExpiry: "2032-05-01",
        gender: "M",
        nationality: "ID",
        status: "CONFIRMED",
      })
      .returning();
    createdIds.passengerIds.push(paxOther.id);

    const [existingVisa] = await db
      .insert(visaApplications)
      .values({
        applicationCode: `ZZP6VISA-${suffix}`,
        bookingId: booking.id,
        passengerId: paxUnassigned.id,
        applicantName: `AHMAD SYARIF ${suffix}`,
        passportNumber: "PENDING",
        visaType: "UMRAH_VISA",
        status: "SUBMITTED",
      })
      .returning();
    createdIds.visaIds.push(existingVisa.id);

    const ppPrimary = `ZZP6PP${suffix.slice(-4)}`;
    const adminHeaders = {
      "Content-Type": "application/json",
      Authorization: `Bearer ${TEST_USERS.admin.token}`,
    };

    // 1. Sync first scan of passport -> should REUSE paxUnassigned by NAME_UNASSIGNED, link & update existing SUBMITTED Visa without overwriting status, preserve original PNG, create v1 travel_document, and log manual correction
    const sync1Resp = await fetch("http://127.0.0.1:3000/api/umrah/passport-integration/sync", {
      method: "POST",
      headers: adminHeaders,
      body: JSON.stringify({
        groupId: group.id,
        bookingId: booking.id,
        entries: [
          {
            manifestRecordId: `scan-1-${suffix}`,
            fullName: `AHMAD SYARIF ${suffix}`,
            endorsementName: `AHMAD SYARIF BIN SALIM ${suffix}`,
            passportNumber: ppPrimary,
            passportType: "P",
            nationality: "INDONESIA",
            gender: "L",
            placeOfBirth: "JAKARTA",
            dateOfBirth: "1985-03-14",
            issueDate: "2025-01-10",
            expiryDate: "2035-01-10",
            issuingOffice: "JAKARTA SELATAN",
            registrationNo: `REG-${suffix}`,
            mrzLine1: `P<IDN${suffix}<<AHMAD<<<<<<<<<<<<<<<<<<<<<<`,
            mrzLine2: `${ppPrimary}0IDN8503141M3501104<<<<<<<<<<<<<<02`,
            mrzValid: true,
            manuallyConfirmed: false,
            sourceFileName: "ahmad-paspor-v1.png",
            originalImageDataUrl: PNG_V1_DATA_URL,
            ocrConfidence: 94.5,
            manualCorrections: [
              {
                field: "fullName",
                label: "Nama Lengkap",
                before: `AHMAD SYRIF ${suffix}`,
                after: `AHMAD SYARIF ${suffix}`,
              },
            ],
          },
        ],
      }),
    });

    assert.equal(sync1Resp.status, 201, await sync1Resp.clone().text());
    const sync1Data = await sync1Resp.json();
    assert.equal(sync1Data.syncedCount, 1);
    const r1 = sync1Data.results[0];
    assert.equal(r1.passengerId, paxUnassigned.id);
    assert.equal(r1.passengerAction, "REUSED");
    assert.equal(r1.matchedBy, "NAME_UNASSIGNED");
    assert.equal(r1.visaApplicationId, existingVisa.id);
    assert.equal(r1.visaAction, "LINKED_UPDATED");
    assert.equal(r1.passportVersion, 1);
    assert.equal(r1.manualCorrectionsCount, 1);
    assert.ok(r1.pgDocumentId > 0);
    assert.ok(r1.ocrIntakeId > 0);
    assert.ok(r1.travelDocumentId > 0);
    createdIds.travelDocIds.push(r1.travelDocumentId);
    createdIds.documentIds.push(r1.pgDocumentId);
    createdIds.intakeIds.push(r1.ocrIntakeId);

    // Check DB non-destructive updates on passenger + linked visa
    const [paxAfter1] = await db
      .select()
      .from(umrahPassengers)
      .where(eq(umrahPassengers.id, paxUnassigned.id));
    assert.equal(paxAfter1.passportNumber, ppPrimary);
    assert.equal(paxAfter1.passportExpiry, "2035-01-10");
    assert.equal(paxAfter1.phone, "+628111999888");
    assert.equal(paxAfter1.roomPreference, "Double");
    assert.equal(paxAfter1.visaNumber, "VISA-EXIST-991");
    assert.ok(paxAfter1.specialNeeds?.includes("Vegetarian"));
    assert.ok(paxAfter1.specialNeeds?.includes("Endorsement:"));

    const [visaAfter1] = await db
      .select()
      .from(visaApplications)
      .where(eq(visaApplications.id, existingVisa.id));
    assert.equal(visaAfter1.status, "SUBMITTED"); // preserved workflow status
    assert.equal(visaAfter1.passportNumber, ppPrimary);
    assert.equal(visaAfter1.passportExpiry, "2035-01-10");

    // Check preserved original PNG image retrieval via both intake endpoint & document archive endpoint
    const imgResp1 = await fetch(
      `http://127.0.0.1:3000/api/umrah/passport-integration/image/${r1.ocrIntakeId}`,
      { headers: { Authorization: `Bearer ${TEST_USERS.admin.token}` } }
    );
    assert.equal(imgResp1.status, 200);
    assert.equal(imgResp1.headers.get("x-content-type-options"), "nosniff");
    assert.equal(imgResp1.headers.get("content-security-policy"), "sandbox");
    const imgBuf1 = Buffer.from(await imgResp1.arrayBuffer());
    assert.equal(imgBuf1.subarray(0, 4).toString("hex"), "89504e47"); // PNG magic bytes

    // 2. Duplicate passport prevention (both /passport-integration/sync and PATCH /passengers/:id)
    const dupSyncResp = await fetch("http://127.0.0.1:3000/api/umrah/passport-integration/sync", {
      method: "POST",
      headers: adminHeaders,
      body: JSON.stringify({
        groupId: group.id,
        bookingId: booking.id,
        entries: [
          {
            targetPassengerId: paxUnassigned.id,
            fullName: `AHMAD SYARIF ${suffix}`,
            passportNumber: ppOther, // already owned by paxOther!
          },
        ],
      }),
    });
    assert.equal(dupSyncResp.status, 409);

    const dupPatchResp = await fetch(
      `http://127.0.0.1:3000/api/umrah/passengers/${paxOther.id}`,
      {
        method: "PATCH",
        headers: adminHeaders,
        body: JSON.stringify({ passportNumber: ppPrimary }),
      }
    );
    assert.equal(dupPatchResp.status, 409);

    // 3. Re-scan and replacement with v2 PNG + manual human confirmation
    const rescanResp = await fetch("http://127.0.0.1:3000/api/umrah/passport-integration/sync", {
      method: "POST",
      headers: adminHeaders,
      body: JSON.stringify({
        groupId: group.id,
        bookingId: booking.id,
        entries: [
          {
            manifestRecordId: `scan-1-${suffix}`,
            targetPassengerId: paxUnassigned.id,
            replaceMode: "RESCAN_REPLACE",
            fullName: `AHMAD SYARIF HAJI ${suffix}`,
            passportNumber: ppPrimary,
            passportType: "P",
            nationality: "ID",
            gender: "M",
            expiryDate: "2035-01-10",
            manuallyConfirmed: true,
            sourceFileName: "ahmad-paspor-v2.png",
            originalImageDataUrl: PNG_V2_DATA_URL,
            manualCorrections: [
              {
                field: "fullName",
                label: "Nama Lengkap",
                before: `AHMAD SYARIF ${suffix}`,
                after: `AHMAD SYARIF HAJI ${suffix}`,
              },
            ],
          },
        ],
      }),
    });
    assert.equal(rescanResp.status, 201, await rescanResp.clone().text());
    const rescanData = await rescanResp.json();
    const r2 = rescanData.results[0];
    assert.equal(r2.passportVersion, 2);
    assert.equal(r2.passengerAction, "REUSED");
    createdIds.travelDocIds.push(r2.travelDocumentId);
    createdIds.documentIds.push(r2.pgDocumentId);
    createdIds.intakeIds.push(r2.ocrIntakeId);

    // Verify v1 marked SUPERSEDED + v2 marked VERIFIED & both preserved docs still exist
    const ctxResp = await fetch(
      "http://127.0.0.1:3000/api/umrah/passport-integration/context",
      { headers: { Authorization: `Bearer ${TEST_USERS.admin.token}` } }
    );
    assert.equal(ctxResp.status, 200);
    const ctx = await ctxResp.json();
    const v1Doc = ctx.passportVersions.find((d: { id: number }) => d.id === r1.travelDocumentId);
    const v2Doc = ctx.passportVersions.find((d: { id: number }) => d.id === r2.travelDocumentId);
    assert.ok(v1Doc && v2Doc);
    assert.equal(v1Doc.isLatest, false);
    assert.equal(v1Doc.processingStatus, "SUPERSEDED");
    assert.equal(v2Doc.isLatest, true);
    assert.equal(v2Doc.processingStatus, "VERIFIED");
    assert.equal(v2Doc.parentDocumentId, v1Doc.id);

    const paxAuditLogs = ctx.auditLogs.filter(
      (l: { entityType: string; entityId: number }) =>
        l.entityType === "PASSPORT_INTEGRATION" && l.entityId === paxUnassigned.id
    );
    assert.ok(paxAuditLogs.some((l: { action: string }) => l.action === "REUSE_LINK"));
    assert.ok(paxAuditLogs.some((l: { action: string }) => l.action === "RESCAN_REPLACE"));

    // Verify v1 document supersedes pointer & original v1 image archive remain intact
    const [rawDoc1] = await db
      .select()
      .from(documents)
      .where(eq(documents.id, r1.pgDocumentId));
    assert.equal(rawDoc1.supersededByDocumentId, r2.pgDocumentId);
    assert.ok(rawDoc1.fileData?.startsWith("data:image/png;base64,"));

    // 4. New passenger + auto-draft Visa Application + cross-module PATCH consistency
    const ppNew = `ZZP6NEW${suffix.slice(-4)}`;
    const newPaxSync = await fetch("http://127.0.0.1:3000/api/umrah/passport-integration/sync", {
      method: "POST",
      headers: adminHeaders,
      body: JSON.stringify({
        groupId: group.id,
        bookingId: booking.id,
        entries: [
          {
            manifestRecordId: `scan-new-${suffix}`,
            createVisaDraftIfMissing: true,
            fullName: `FATIMAH ZAHRA ${suffix}`,
            passportNumber: ppNew,
            nationality: "ID",
            gender: "F",
            expiryDate: "2034-08-20",
            manuallyConfirmed: true,
            sourceFileName: "fatimah.png",
            originalImageDataUrl: PNG_V1_DATA_URL,
          },
        ],
      }),
    });
    assert.equal(newPaxSync.status, 201);
    const rNew = (await newPaxSync.json()).results[0];
    assert.equal(rNew.passengerAction, "CREATED");
    assert.equal(rNew.visaAction, "DRAFT_CREATED");
    assert.ok(rNew.visaApplicationId > 0);
    createdIds.passengerIds.push(rNew.passengerId);
    createdIds.visaIds.push(rNew.visaApplicationId);
    createdIds.travelDocIds.push(rNew.travelDocumentId);
    createdIds.documentIds.push(rNew.pgDocumentId);
    createdIds.intakeIds.push(rNew.ocrIntakeId);

    // Cross-module PATCH consistency check
    const patchNewPax = await fetch(
      `http://127.0.0.1:3000/api/umrah/passengers/${rNew.passengerId}`,
      {
        method: "PATCH",
        headers: adminHeaders,
        body: JSON.stringify({ fullName: `FATIMAH ZAHRA ALIYAH ${suffix}` }),
      }
    );
    assert.equal(patchNewPax.status, 200);
    const [syncedVisaAfterPatch] = await db
      .select()
      .from(visaApplications)
      .where(eq(visaApplications.id, rNew.visaApplicationId));
    assert.equal(syncedVisaAfterPatch.applicantName, `FATIMAH ZAHRA ALIYAH ${suffix}`);
    assert.equal(syncedVisaAfterPatch.status, "DRAFT");
  });
});

after(async () => {
  await pool.end().catch(() => {});
});
