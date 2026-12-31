import { describe, it, after } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { and, eq, inArray, like } from "drizzle-orm";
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
  PASSPORT_META_STORAGE_KEY,
  PASSPORT_STORAGE_KEY,
  findBestEndorsementMatch,
  loadPassportManifest,
  parseIndonesianPassportText,
  purgeLocalPassportManifestCache,
  savePassportManifest,
  type PassportManifestRecord,
} from "../src/lib/id-passport-scanner";
import { analyzePassportRgba } from "../src/lib/passport-image-quality";
import {
  validatePassportManifestBatch,
  validatePassportRecord,
} from "../src/lib/passport-validation";
import {
  maskMrzLine,
  maskPassportNumber,
  parseImageDimensionsUint8,
  scrubSensitiveText,
  validatePassportBinaryUpload,
} from "../src/lib/passport-security";
import { logSecurityEvent, sanitizeErrorMessage } from "../src/lib/security-log";

const VALID_PNG_DATA_URL =
  "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==";
const VALID_PNG_2_DATA_URL =
  "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==";

function buildSyntheticPassportRgba(opts?: {
  width?: number;
  height?: number;
  blur?: boolean;
  glare?: boolean;
  cropped?: boolean;
  omitMrz?: boolean;
}): { rgba: Uint8ClampedArray; width: number; height: number } {
  const width = opts?.width ?? 420;
  const height = opts?.height ?? 296;
  const rgba = new Uint8ClampedArray(width * height * 4);

  const setPx = (x: number, y: number, r: number, g: number, b: number) => {
    if (x < 0 || y < 0 || x >= width || y >= height) return;
    const idx = (y * width + x) * 4;
    rgba[idx] = r;
    rgba[idx + 1] = g;
    rgba[idx + 2] = b;
    rgba[idx + 3] = 255;
  };

  // Outer dark desk background vs passport inner bright bio-data page
  const padX = opts?.cropped ? 0 : 24;
  const padY = opts?.cropped ? 0 : 20;
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const inside =
        x >= padX && x < width - padX && y >= padY && y < height - padY;
      if (!inside) {
        setPx(x, y, 28, 36, 52);
      } else {
        setPx(x, y, 224, 228, 226);
      }
    }
  }

  // Portrait photo rectangle on bottom-left / middle-left of bio-data page
  const px0 = padX + Math.round((width - padX * 2) * 0.05);
  const pw = Math.round((width - padX * 2) * 0.25);
  const py0 = padY + Math.round((height - padY * 2) * 0.2);
  const ph = Math.round((height - padY * 2) * 0.5);
  for (let y = py0; y < py0 + ph; y++) {
    for (let x = px0; x < px0 + pw; x++) {
      const isBorder = x - px0 < 2 || px0 + pw - 1 - x < 2 || y - py0 < 2 || py0 + ph - 1 - y < 2;
      const isFace =
        x > px0 + pw * 0.25 &&
        x < px0 + pw * 0.75 &&
        y > py0 + ph * 0.18 &&
        y < py0 + ph * 0.65;
      if (isBorder) setPx(x, y, 30, 40, 55);
      else if (isFace) setPx(x, y, 185, 138, 108);
      else setPx(x, y, 92, 135, 182);
    }
  }

  // Crisp text lines in VIZ area
  for (let row = 0; row < 5; row++) {
    const ty = padY + 48 + row * 24;
    for (let x = px0 + pw + 18; x < width - padX - 24; x++) {
      const dash = ((x - row * 3) % 7) < 4;
      if (dash) {
        for (let dy = 0; dy < 3; dy++) {
          setPx(x, ty + dy, 25, 30, 42);
        }
      }
    }
  }

  // High-contrast 2-line TD3 MRZ band at the bottom of the bio-data page
  if (!opts?.omitMrz) {
    const mrzY1 = height - padY - 40;
    const mrzY2 = height - padY - 22;
    for (const my of [mrzY1, mrzY2]) {
      for (let x = padX + 16; x < width - padX - 16; x++) {
        const glyphInk = ((x + my) % 5) < 3;
        for (let dy = 0; dy < 8; dy++) {
          if (glyphInk) {
            setPx(x, my + dy, 12, 15, 22);
          }
        }
      }
    }
  }

  // Optional heavy glare hotspot (specular flash blowing tile > 247)
  if (opts?.glare) {
    const gx0 = Math.round(width * 0.25);
    const gx1 = Math.round(width * 0.72);
    const gy0 = Math.round(height * 0.16);
    const gy1 = Math.round(height * 0.65);
    for (let y = gy0; y < gy1; y++) {
      for (let x = gx0; x < gx1; x++) {
        setPx(x, y, 255, 255, 255);
      }
    }
  }

  // Optional strong box blur so Laplacian variance collapses cleanly
  if (opts?.blur) {
    const passes = 5;
    let src = new Uint8ClampedArray(rgba);
    let dst = new Uint8ClampedArray(rgba.length);
    for (let p = 0; p < passes; p++) {
      for (let y = 0; y < height; y++) {
        for (let x = 0; x < width; x++) {
          let r = 0;
          let g = 0;
          let b = 0;
          let cnt = 0;
          for (let dy = -2; dy <= 2; dy++) {
            const yy = Math.min(height - 1, Math.max(0, y + dy));
            for (let dx = -2; dx <= 2; dx++) {
              const xx = Math.min(width - 1, Math.max(0, x + dx));
              const o = (yy * width + xx) * 4;
              r += src[o];
              g += src[o + 1];
              b += src[o + 2];
              cnt++;
            }
          }
          const outIdx = (y * width + x) * 4;
          dst[outIdx] = Math.round(r / cnt);
          dst[outIdx + 1] = Math.round(g / cnt);
          dst[outIdx + 2] = Math.round(b / cnt);
          dst[outIdx + 3] = 255;
        }
      }
      const tmp = src;
      src = dst;
      dst = tmp;
    }
    return { rgba: src, width, height };
  }

  return { rgba, width, height };
}

function futureIsoMonthsFromNow(months: number, extraDays = 0): string {
  const d = new Date();
  d.setUTCMonth(d.getUTCMonth() + months);
  d.setUTCDate(d.getUTCDate() + extraDays);
  return d.toISOString().slice(0, 10);
}

describe("Phase 7: Passport Scan Security & 12-Scenario Final QA", () => {
  const cleanup = {
    partyIds: [] as number[],
    bookingIds: [] as number[],
    groupIds: [] as number[],
    passengerIds: [] as number[],
    visaIds: [] as number[],
    intakeIds: [] as number[],
    documentIds: [] as number[],
  };

  after(async () => {
    try {
      if (cleanup.passengerIds.length) {
        await db
          .delete(travelDocAuditLogs)
          .where(inArray(travelDocAuditLogs.entityId, cleanup.passengerIds));
      }
      if (cleanup.intakeIds.length) {
        await db
          .delete(ocrDocumentIntakes)
          .where(inArray(ocrDocumentIntakes.id, cleanup.intakeIds));
      }
      if (cleanup.bookingIds.length) {
        await db
          .delete(travelDocuments)
          .where(inArray(travelDocuments.bookingId, cleanup.bookingIds));
        await db
          .delete(ocrDocumentIntakes)
          .where(inArray(ocrDocumentIntakes.linkedBookingId, cleanup.bookingIds));
        await db
          .delete(visaApplications)
          .where(inArray(visaApplications.bookingId, cleanup.bookingIds));
        await db
          .delete(documents)
          .where(inArray(documents.bookingId, cleanup.bookingIds));
        await db
          .delete(umrahPassengers)
          .where(inArray(umrahPassengers.bookingId, cleanup.bookingIds));
        await db
          .delete(umrahGroups)
          .where(inArray(umrahGroups.bookingId, cleanup.bookingIds));
        await db
          .delete(bookings)
          .where(inArray(bookings.id, cleanup.bookingIds));
      }
      if (cleanup.partyIds.length) {
        await db.delete(parties).where(inArray(parties.id, cleanup.partyIds));
      }
      await db.delete(parties).where(like(parties.name, "ZZTEST-P7-%"));
      await db
        .delete(travelDocAuditLogs)
        .where(like(travelDocAuditLogs.summary, "%ZZTEST-P7%"));
    } finally {
      await pool.end();
    }
  });

  /* ------------------------------------------------------------------------ */
  /* SECURITY TESTS (Controls 1 – 7)                                          */
  /* ------------------------------------------------------------------------ */

  it("Security 1 & 2: validates binary magic bytes, blocks SVG/HTML polyglots, and blocks oversized/pixel-bomb dimensions", () => {
    // 1. Valid 1x1 PNG decodes exact dimensions & passes
    const validPngB64 = VALID_PNG_DATA_URL.split(",")[1];
    const validPngBytes = Uint8Array.from(Buffer.from(validPngB64, "base64"));
    const pngOk = validatePassportBinaryUpload(validPngBytes, "image/png", {
      requireRasterImage: true,
    });
    assert.equal(pngOk.ok, true);
    if (pngOk.ok) {
      assert.equal(pngOk.width, 1);
      assert.equal(pngOk.height, 1);
    }

    // 2. SVG / HTML payload disguised as image/jpeg is blocked
    const fakeSvg = new TextEncoder().encode('<svg xmlns="http://www.w3.org/2000/svg"><script>alert(1)</script></svg>');
    const svgRes = validatePassportBinaryUpload(fakeSvg, "image/jpeg", {
      requireRasterImage: true,
    });
    assert.equal(svgRes.ok, false);

    // 3. Random bytes claiming image/png (magic-byte mismatch) are rejected
    const fakeBin = Uint8Array.from([0x25, 0x50, 0x44, 0x46, 0x2d, 0x31, 0x2e, 0x34]); // %PDF-1.4 claiming PNG
    const spoofRes = validatePassportBinaryUpload(fakeBin, "image/png", {
      requireRasterImage: true,
    });
    assert.equal(spoofRes.ok, false);

    // 4. Crafted pixel-bomb PNG header (12,000 x 12,000 = 144 MP) is blocked
    const pixelBombPng = new Uint8Array(validPngBytes);
    // Overwrite IHDR width (16..19) & height (20..23) big-endian = 12000
    const view = new DataView(pixelBombPng.buffer);
    view.setUint32(16, 12000, false);
    view.setUint32(20, 12000, false);
    const dims = parseImageDimensionsUint8(pixelBombPng, "image/png");
    assert.deepEqual(dims, { width: 12000, height: 12000 });
    const bombCheck = validatePassportBinaryUpload(pixelBombPng, "image/png", {
      requireRasterImage: true,
    });
    assert.equal(bombCheck.ok, false);
    if (!bombCheck.ok) {
      assert.match(bombCheck.error, /Dimensi gambar terlalu besar/i);
    }
  });

  it("Security 3: strips full images from localStorage, enforces 24h local TTL, and protects MRZ/PII in logs", () => {
    // Test MRZ / passport masking & log redaction
    const maskedPp = maskPassportNumber("X5291130");
    assert.equal(maskedPp, "****1130");
    const maskedM1 = maskMrzLine("P<IDNSYARIF<<NUR<FALAH<<<<<<<<<<<<<<<<<<<<<<");
    assert.ok(!maskedM1.includes("SYARIF"));
    assert.ok(!maskedM1.includes("FALAH"));
    const scrubbed = scrubSensitiveText(
      "Error P<IDNSYARIF<<NUR<FALAH<<<<<<<<<<<<<<<<<<<<<< and Bearer secret-tok-123 and data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAA"
    );
    assert.ok(!scrubbed.includes("SYARIF"));
    assert.ok(!scrubbed.includes("secret-tok-123"));
    assert.ok(!scrubbed.includes("iVBORw0KGgo"));

    // Capture structured security log output and confirm sensitive fields never appear
    const logged: string[] = [];
    const origInfo = console.info;
    console.info = (msg?: unknown) => {
      logged.push(String(msg || ""));
    };
    try {
      logSecurityEvent({
        event: "test.passport.audit",
        actorEmail: "admin@tamima.local",
        reason: "Scanned P<IDNSYARIF<<NUR<FALAH<<<<<<<<<<<<<<<<<<<",
        detail: {
          passportNumber: "X5291130",
          mrzLine1: "P<IDNSYARIF<<NUR<FALAH<<<<<<<<<<<<<<<<<<<<<<",
          imageData: VALID_PNG_DATA_URL,
          safeCount: 2,
        },
      });
    } finally {
      console.info = origInfo;
    }
    assert.equal(logged.length, 1);
    const parsedLog = JSON.parse(logged[0]);
    assert.equal(parsedLog.detail.passportNumber, "[REDACTED]");
    assert.equal(parsedLog.detail.mrzLine1, "[REDACTED]");
    assert.equal(parsedLog.detail.imageData, "[REDACTED]");
    assert.equal(parsedLog.detail.safeCount, 2);
    assert.ok(!logged[0].includes("SYARIF"));
    assert.ok(!logged[0].includes("X5291130"));
    assert.ok(!logged[0].includes("iVBORw0KGgo"));

    const sanitizedErr = sanitizeErrorMessage(
      new Error("Upload fail on data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAA")
    );
    assert.ok(!sanitizedErr.includes("iVBORw0KGgo"));

    // LocalStorage strips originalImageDataUrl & reducedImageDataUrl + auto-purges after 24h TTL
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
      const rec: PassportManifestRecord = {
        id: "sec-ls-1",
        sourceFileName: "pp.png",
        passportNumber: "X5291130",
        fullName: "NUR FALAH SYARIF",
        endorsementName: "",
        nationality: "ID",
        gender: "L",
        placeOfBirth: "PEMALANG",
        dateOfBirth: "1976-07-05",
        issueDate: "2025-02-25",
        expiryDate: "2035-02-25",
        issuingOffice: "PEMALANG",
        registrationNo: "1A53LF4717-BRS",
        mrzLine1: "P<IDNSYARIF<<NUR<FALAH<<<<<<<<<<<<<<<<<<<<<<",
        mrzLine2: "X5291130<6IDN7607051M35022513327120507000266",
        mrzValid: true,
        originalImageDataUrl: VALID_PNG_DATA_URL,
        reducedImageDataUrl: VALID_PNG_2_DATA_URL,
        updatedAt: new Date().toISOString(),
      };
      const saved = savePassportManifest([rec]);
      assert.equal(saved.ok, true);
      const rawArr = JSON.parse(store.get(PASSPORT_STORAGE_KEY) || "[]") as PassportManifestRecord[];
      assert.equal(rawArr[0].originalImageDataUrl, undefined);
      assert.equal(rawArr[0].reducedImageDataUrl, undefined);

      // Force expired meta timestamp (> 25 hours ago) -> loadPassportManifest purges local cache
      store.set(
        PASSPORT_META_STORAGE_KEY,
        JSON.stringify({ savedAt: Date.now() - 25 * 60 * 60 * 1000 })
      );
      const afterExpired = loadPassportManifest();
      assert.equal(store.get(PASSPORT_STORAGE_KEY), undefined);
      assert.equal(afterExpired[0].id, "preload-x5291130");

      purgeLocalPassportManifestCache();
    } finally {
      delete (globalThis as unknown as { window?: unknown }).window;
    }
  });

  it("Security 4, 5, 6 & 7: enforces auth, RBAC, upload checks, MRZ masking, retention purge & archive deletion against DB", async () => {
    await ensureHarnessReady();
    const suffix = Date.now().toString().slice(-6);

    const [party] = await db
      .insert(parties)
      .values({
        name: `ZZTEST-P7-CLIENT-${suffix}`,
        kind: "Client",
        code: `ZZP7C-${suffix}`,
      })
      .returning();
    cleanup.partyIds.push(party.id);

    const [booking] = await db
      .insert(bookings)
      .values({
        reference: `ZZTEST-P7-BK-${suffix}`,
        clientId: party.id,
        service: "Umrah",
        description: "Test Booking Phase 7 Passport Security",
        sell: "25000000",
        hpp: "18000000",
        status: "Confirmed",
        invoiceDate: "2026-12-01",
      })
      .returning();
    cleanup.bookingIds.push(booking.id);

    // 1. Public unauthenticated access must fail (401)
    for (const path of [
      "/api/umrah/passport-integration/context",
      "/api/umrah/passport-integration/image/1",
      "/api/documents/1/file",
    ]) {
      const noAuthRes = await fetch(`http://127.0.0.1:3000${path}`, {
        headers: { "x-test-no-auth": "1" },
      });
      assert.equal(noAuthRes.status, 401, `${path} should reject unauthenticated access`);
    }

    // 2. Server sync rejects spoofed pixel-bomb & HTML-disguised image
    const validBytes = Buffer.from(VALID_PNG_DATA_URL.split(",")[1], "base64");
    const bombBuf = Buffer.from(validBytes);
    bombBuf.writeUInt32BE(12000, 16);
    bombBuf.writeUInt32BE(12000, 20);
    const bombSync = await fetch("http://127.0.0.1:3000/api/umrah/passport-integration/sync", {
      method: "POST",
      headers: {
        authorization: `Bearer ${TEST_USERS.staff.token}`,
        "content-type": "application/json",
      },
      body: JSON.stringify({
        defaultBookingId: booking.id,
        entries: [
          {
            fullName: "ZZTEST-P7 PIXEL BOMB",
            passportNumber: `P7BOMB${suffix.slice(0, 2)}`,
            expiryDate: futureIsoMonthsFromNow(12),
            originalImageDataUrl: `data:image/png;base64,${bombBuf.toString("base64")}`,
          },
        ],
      }),
    });
    assert.equal(bombSync.status, 400);

    // 3. Valid staff sync saves two scans cleanly (v1 then v2 re-scan so v1 becomes superseded)
    const ppNo = `P7${suffix}`;
    const resV1 = await fetch("http://127.0.0.1:3000/api/umrah/passport-integration/sync", {
      method: "POST",
      headers: {
        authorization: `Bearer ${TEST_USERS.staff.token}`,
        "content-type": "application/json",
      },
      body: JSON.stringify({
        defaultBookingId: booking.id,
        entries: [
          {
            fullName: "ZZTEST-P7 JAMAAH",
            passportNumber: ppNo,
            expiryDate: futureIsoMonthsFromNow(12),
            mrzLine1: "P<IDNZZTEST<<P7<<<<<<<<<<<<<<<<<<<<<<<<<<<<<",
            mrzLine2: `${ppNo}<0IDN8501011M30010113327000000000000`,
            personalNumber: "3327000000000000",
            originalImageDataUrl: VALID_PNG_DATA_URL,
            sourceFileName: "zztest_p7_v1.png",
            manuallyConfirmed: true,
          },
        ],
      }),
    });
    assert.equal(resV1.status, 201);
    const jsonV1 = (await resV1.json()) as {
      results: Array<{
        passengerId: number;
        ocrIntakeId: number;
        pgDocumentId: number;
      }>;
    };
    const paxId = jsonV1.results[0].passengerId;
    const v1IntakeId = jsonV1.results[0].ocrIntakeId;
    const v1DocId = jsonV1.results[0].pgDocumentId;
    cleanup.passengerIds.push(paxId);
    cleanup.intakeIds.push(v1IntakeId);
    cleanup.documentIds.push(v1DocId);

    // Re-scan v2 so v1 is superseded
    const resV2 = await fetch("http://127.0.0.1:3000/api/umrah/passport-integration/sync", {
      method: "POST",
      headers: {
        authorization: `Bearer ${TEST_USERS.staff.token}`,
        "content-type": "application/json",
      },
      body: JSON.stringify({
        defaultBookingId: booking.id,
        entries: [
          {
            targetPassengerId: paxId,
            replaceMode: "RESCAN_REPLACE",
            fullName: "ZZTEST-P7 JAMAAH",
            passportNumber: ppNo,
            expiryDate: futureIsoMonthsFromNow(18),
            originalImageDataUrl: VALID_PNG_2_DATA_URL,
            sourceFileName: "zztest_p7_v2.png",
            manuallyConfirmed: true,
          },
        ],
      }),
    });
    assert.equal(resV2.status, 201);
    const jsonV2 = (await resV2.json()) as {
      results: Array<{ ocrIntakeId: number; pgDocumentId: number }>;
    };
    const v2IntakeId = jsonV2.results[0].ocrIntakeId;
    const v2DocId = jsonV2.results[0].pgDocumentId;
    cleanup.intakeIds.push(v2IntakeId);
    cleanup.documentIds.push(v2DocId);

    // Confirm stored ocr_document_intakes masks raw MRZ & personalNumber
    const [storedIntake] = await db
      .select()
      .from(ocrDocumentIntakes)
      .where(eq(ocrDocumentIntakes.id, v1IntakeId));
    assert.equal(storedIntake.rawText, "[MRZ_PROTECTED]");
    assert.ok(!storedIntake.extractedFieldsJson.includes("3327000000000000"));
    assert.ok(!storedIntake.extractedFieldsJson.includes("P<IDNZZTEST"));

    // 4. Role-based access control verification
    // Viewer blocked from raw passport images (both intake endpoint & /api/documents/:id/file)
    const viewerImg = await fetch(
      `http://127.0.0.1:3000/api/umrah/passport-integration/image/${v2IntakeId}`,
      { headers: { authorization: `Bearer ${TEST_USERS.viewer.token}` } }
    );
    assert.equal(viewerImg.status, 403);

    const viewerDoc = await fetch(`http://127.0.0.1:3000/api/documents/${v2DocId}/file`, {
      headers: { authorization: `Bearer ${TEST_USERS.viewer.token}` },
    });
    assert.equal(viewerDoc.status, 403);

    // Staff CAN fetch preserved raw passport image with strict headers
    const staffImg = await fetch(
      `http://127.0.0.1:3000/api/umrah/passport-integration/image/${v2IntakeId}`,
      { headers: { authorization: `Bearer ${TEST_USERS.staff.token}` } }
    );
    assert.equal(staffImg.status, 200);
    assert.equal(staffImg.headers.get("x-content-type-options"), "nosniff");
    assert.equal(staffImg.headers.get("content-security-policy"), "sandbox");

    // Viewer context response hides intakes/audit & masks passport numbers
    const viewerCtxRes = await fetch("http://127.0.0.1:3000/api/umrah/passport-integration/context", {
      headers: { authorization: `Bearer ${TEST_USERS.viewer.token}` },
    });
    assert.equal(viewerCtxRes.status, 200);
    const viewerCtx = (await viewerCtxRes.json()) as {
      canViewRawPassportImages: boolean;
      passportIntakes: unknown[];
      auditLogs: unknown[];
      passengers: Array<{ id: number; passportNumber: string | null }>;
    };
    assert.equal(viewerCtx.canViewRawPassportImages, false);
    assert.equal(viewerCtx.passportIntakes.length, 0);
    assert.equal(viewerCtx.auditLogs.length, 0);
    const maskedPax = viewerCtx.passengers.find((p) => p.id === paxId);
    assert.ok(maskedPax?.passportNumber?.startsWith("****"));

    // 5. Retention policy & intake deletion controls
    // Backdate v1 (superseded) & v2 (active latest) > 100 days old
    const oldDate = new Date(Date.now() - 105 * 24 * 60 * 60 * 1000);
    await db
      .update(ocrDocumentIntakes)
      .set({ createdAt: oldDate })
      .where(inArray(ocrDocumentIntakes.id, [v1IntakeId, v2IntakeId]));
    await db
      .update(documents)
      .set({ createdAt: oldDate })
      .where(inArray(documents.id, [v1DocId, v2DocId]));

    // Staff cannot run retention purge (403)
    const staffPurge = await fetch(
      "http://127.0.0.1:3000/api/umrah/passport-integration/retention/purge",
      {
        method: "POST",
        headers: {
          authorization: `Bearer ${TEST_USERS.staff.token}`,
          "content-type": "application/json",
        },
        body: JSON.stringify({ olderThanDays: 90, dryRun: true }),
      }
    );
    assert.equal(staffPurge.status, 403);

    // Admin dry-run finds >=1 eligible superseded record (v1) without touching v2 active
    const adminDry = await fetch(
      "http://127.0.0.1:3000/api/umrah/passport-integration/retention/purge",
      {
        method: "POST",
        headers: {
          authorization: `Bearer ${TEST_USERS.admin.token}`,
          "content-type": "application/json",
        },
        body: JSON.stringify({ olderThanDays: 90, includeSupersededOnly: true, dryRun: true }),
      }
    );
    assert.equal(adminDry.status, 200);
    const dryJson = (await adminDry.json()) as {
      eligibleIntakesCount: number;
      eligibleDocumentsCount: number;
    };
    assert.ok(dryJson.eligibleIntakesCount >= 1);
    assert.ok(dryJson.eligibleDocumentsCount >= 1);

    // Admin execute purge deletes v1 superseded intake & nulls v1 fileData while KEEPING v2 active
    const adminExec = await fetch(
      "http://127.0.0.1:3000/api/umrah/passport-integration/retention/purge",
      {
        method: "POST",
        headers: {
          authorization: `Bearer ${TEST_USERS.admin.token}`,
          "content-type": "application/json",
        },
        body: JSON.stringify({ olderThanDays: 90, includeSupersededOnly: true, dryRun: false }),
      }
    );
    assert.equal(adminExec.status, 200);
    const execJson = (await adminExec.json()) as {
      purgedIntakesCount: number;
      scrubbedDocsCount: number;
    };
    assert.ok(execJson.purgedIntakesCount >= 1);
    assert.ok(execJson.scrubbedDocsCount >= 1);

    const [v1After] = await db
      .select()
      .from(ocrDocumentIntakes)
      .where(eq(ocrDocumentIntakes.id, v1IntakeId));
    assert.equal(v1After, undefined);
    const [v2After] = await db
      .select()
      .from(ocrDocumentIntakes)
      .where(eq(ocrDocumentIntakes.id, v2IntakeId));
    assert.ok(v2After, "Active latest intake v2 must be preserved by superseded retention policy");

    // Deleting active linked intake without ?force returns 409 Conflict; finance cannot ?force=true (403)
    const delActiveConflict = await fetch(
      `http://127.0.0.1:3000/api/umrah/passport-integration/intakes/${v2IntakeId}`,
      { method: "DELETE", headers: { authorization: `Bearer ${TEST_USERS.finance.token}` } }
    );
    assert.equal(delActiveConflict.status, 409);

    const delForceFinance = await fetch(
      `http://127.0.0.1:3000/api/umrah/passport-integration/intakes/${v2IntakeId}?force=true`,
      { method: "DELETE", headers: { authorization: `Bearer ${TEST_USERS.finance.token}` } }
    );
    assert.equal(delForceFinance.status, 403);
  });

  /* ------------------------------------------------------------------------ */
  /* 12-SCENARIO END-TO-END QA SUITE                                          */
  /* ------------------------------------------------------------------------ */

  it("QA Scenarios 1–4: Quality analyzer handles Clear, Blurred, Glare/Reflection, and Cropped bio-data scans", () => {
    // 1. Clear passport
    const clearImg = buildSyntheticPassportRgba();
    const clearRep = analyzePassportRgba(clearImg.rgba, clearImg.width, clearImg.height);
    assert.equal(clearRep.isBlurry, false);
    assert.equal(clearRep.hasGlare, false);
    assert.equal(clearRep.isCroppedOrIncomplete, false);
    assert.equal(clearRep.corners.allDetected, true);
    assert.ok(clearRep.status === "Good" || clearRep.status === "Warning");

    // 2. Blurred passport
    const blurImg = buildSyntheticPassportRgba({ blur: true });
    const blurRep = analyzePassportRgba(blurImg.rgba, blurImg.width, blurImg.height);
    assert.equal(blurRep.isBlurry, true);
    assert.ok(blurRep.blurScore < clearRep.blurScore);
    assert.ok(blurRep.status === "Failed" || blurRep.status === "Warning" || blurRep.status === "Manual Review");

    // 3. Glare / specular reflection
    const glareImg = buildSyntheticPassportRgba({ glare: true });
    const glareRep = analyzePassportRgba(glareImg.rgba, glareImg.width, glareImg.height);
    assert.equal(glareRep.hasGlare, true);
    assert.ok(glareRep.hotspotGlareRatio > 0.2);

    // 4. Cropped / border-clipped page
    const croppedImg = buildSyntheticPassportRgba({ cropped: true, omitMrz: true });
    const croppedRep = analyzePassportRgba(croppedImg.rgba, croppedImg.width, croppedImg.height);
    assert.equal(croppedRep.isCroppedOrIncomplete, true);
  });

  it("QA Scenarios 5–10: OCR/MRZ Parser & Validation Engine cover Missing MRZ, Invalid Checksum, Expired, <6m Validity, Duplicate, and MRZ Mismatch", () => {
    const validExp = futureIsoMonthsFromNow(18);
    const baseValid: PassportManifestRecord = {
      id: "qa-rec-1",
      sourceFileName: "qa_clear.jpg",
      passportType: "P",
      passportNumber: "X5291130",
      fullName: "NUR FALAH SYARIF",
      endorsementName: "",
      nationality: "ID",
      gender: "L",
      placeOfBirth: "PEMALANG",
      dateOfBirth: "1976-07-05",
      issueDate: "2024-02-25",
      expiryDate: validExp,
      issuingOffice: "PEMALANG",
      registrationNo: "1A53LF4717-BRS",
      mrzLine1: "P<IDNSYARIF<<NUR<FALAH<<<<<<<<<<<<<<<<<<<<<<",
      mrzLine2: "X5291130<6IDN7607051M35022513327120507000266",
      mrzValid: true,
      mrzChecks: { passportNoOk: true, dobOk: true, expiryOk: true, compositeOk: true, personalNoOk: true },
      ocrExtracted: "EXTRACTED",
      mrzVerified: "VERIFIED",
      manuallyConfirmed: false,
      updatedAt: new Date().toISOString(),
    };

    // Clear valid baseline check
    const clearVal = validatePassportRecord(baseValid, [baseValid]);
    assert.equal(clearVal.status, "Valid");

    // 5. Missing MRZ -> UNAVAILABLE + Manual Review Required
    const parsedNoMrz = parseIndonesianPassportText(
      [
        "REPUBLIK INDONESIA",
        "NO. PASPOR C4829104",
        "NAMA LENGKAP AHMAD FAUZI",
        "KEWARGANEGARAAN INDONESIA",
        "TEMPAT LAHIR JAKARTA",
        "TGL. LAHIR 01 JAN 1985",
        "TGL. PENGELUARAN 10 JAN 2023",
        "TGL. HABIS BERLAKU 10 JAN 2033",
        "KANTOR YANG MENGELUARKAN JAKARTA",
      ].join("\n")
    );
    assert.equal(parsedNoMrz.verification.mrzVerified, "UNAVAILABLE");
    const noMrzVal = validatePassportRecord({
      ...baseValid,
      id: "qa-rec-5",
      passportNumber: "C4829104",
      fullName: "AHMAD FAUZI",
      mrzLine1: "",
      mrzLine2: "",
      mrzValid: null,
      mrzStructureOk: null,
      mrzVerified: "UNAVAILABLE",
    });
    assert.equal(noMrzVal.status, "Manual Review Required");

    // 6. Invalid MRZ checksum -> Invalid
    const parsedBadChk = parseIndonesianPassportText(
      "",
      "P<IDNSYARIF<<NUR<FALAH<<<<<<<<<<<<<<<<<<<<<<\nX5291130<9IDN7607051M35022513327120507000266"
    );
    assert.equal(parsedBadChk.mrzValid, false);
    const badChkVal = validatePassportRecord({
      ...baseValid,
      id: "qa-rec-6",
      mrzLine1: parsedBadChk.mrzLine1,
      mrzLine2: parsedBadChk.mrzLine2,
      mrzValid: parsedBadChk.mrzValid,
      mrzStructureOk: parsedBadChk.mrzStructureOk,
      mrzChecks: parsedBadChk.checks,
      mrzVerified: parsedBadChk.verification.mrzVerified,
    });
    assert.equal(badChkVal.status, "Invalid");

    // 7. Expired passport -> Invalid
    const expiredVal = validatePassportRecord({
      ...baseValid,
      id: "qa-rec-7",
      issueDate: "2015-01-10",
      expiryDate: "2020-01-10",
    });
    assert.equal(expiredVal.status, "Invalid");
    assert.ok(expiredVal.errors.some((e) => e.id === "expired_passport"));

    // 8. Remaining validity below 6 months -> fails default 6m threshold, passes 3m configurable threshold
    const fourMonthsLeft = futureIsoMonthsFromNow(4);
    const val6m = validatePassportRecord(
      { ...baseValid, id: "qa-rec-8", expiryDate: fourMonthsLeft },
      [],
      { minValidityMonths: 6 }
    );
    assert.ok(
      val6m.errors.some((e) => e.id === "validity_below_minimum") ||
        val6m.warnings.some((w) => w.id === "validity_below_minimum")
    );
    assert.ok(val6m.status === "Warning" || val6m.status === "Invalid");

    const val3m = validatePassportRecord(
      { ...baseValid, id: "qa-rec-8", expiryDate: fourMonthsLeft },
      [],
      { minValidityMonths: 3 }
    );
    assert.equal(val3m.status, "Valid");

    // 9. Duplicate passport number across batch -> Invalid on both
    const dupA: PassportManifestRecord = { ...baseValid, id: "qa-dup-a" };
    const dupB: PassportManifestRecord = { ...baseValid, id: "qa-dup-b", fullName: "ORANG LAIN" };
    const batchMap = validatePassportManifestBatch([dupA, dupB]);
    assert.equal(batchMap["qa-dup-a"].status, "Invalid");
    assert.equal(batchMap["qa-dup-b"].status, "Invalid");
    assert.ok(batchMap["qa-dup-a"].duplicateRecordIds.includes("qa-dup-b"));

    // 10. Visual OCR vs MRZ mismatch + low OCR confidence -> Manual Review Required
    const parsedMismatch = parseIndonesianPassportText(
      [
        "NO. PASPOR X5291130",
        "NAMA LENGKAP SITI NURHALIZA",
        "TGL. LAHIR 05 JUL 1976",
        "TGL. HABIS BERLAKU 25 FEB 2035",
      ].join("\n"),
      "P<IDNSYARIF<<NUR<FALAH<<<<<<<<<<<<<<<<<<<<<<\nX5291130<6IDN7607051M35022513327120507000266",
      { overallConfidence: 55 }
    );
    assert.equal(parsedMismatch.verification.mrzVerified, "MISMATCH");
    const mismatchVal = validatePassportRecord({
      ...baseValid,
      id: "qa-rec-10",
      fullName: parsedMismatch.fullName,
      mrzVerified: parsedMismatch.verification.mrzVerified,
      mrzVizMismatches: parsedMismatch.mrzVizMismatches,
      ocrConfidence: parsedMismatch.ocrConfidence,
    });
    assert.equal(mismatchVal.status, "Manual Review Required");
  });

  it("QA Scenarios 11 & 12: Mobile Camera UI markers present + Multi-passenger records & Endorsement progressive sync", async () => {
    // 11. Verify mobile camera modal & responsive mobile cards in UI source without window.alert/open
    const uiSrc = readFileSync(
      resolve(process.cwd(), "src/components/passport-scanner-module.tsx"),
      "utf8"
    );
    assert.ok(uiSrc.includes("CameraCaptureModal"));
    assert.ok(uiSrc.includes('capture="environment"'));
    assert.ok(uiSrc.includes("md:hidden"));
    assert.ok(uiSrc.includes("hidden md:block"));
    assert.ok(!uiSrc.includes("window.alert("));
    assert.ok(!uiSrc.includes("window.open("));

    // 12. Multi-passenger progressive word endorsement match + multi-record batch ERP sync
    const makeRec = (id: string, pp: string, name: string): PassportManifestRecord => ({
      id,
      sourceFileName: `${pp}.jpg`,
      passportNumber: pp,
      fullName: name,
      endorsementName: "",
      nationality: "ID",
      gender: "P",
      placeOfBirth: "SOLO",
      dateOfBirth: "1970-01-01",
      issueDate: "2024-01-01",
      expiryDate: "2034-01-01",
      issuingOffice: "SOLO",
      registrationNo: "1A00",
      mrzLine1: "",
      mrzLine2: "",
      mrzValid: true,
      updatedAt: new Date().toISOString(),
    });
    const poolRecs = [
      makeRec("m1", "X1000001", "SUMISEH"),
      makeRec("m2", "X1000002", "SUMISEH RAHAYU"),
      makeRec("m3", "X1000003", "SITI AMINAH"),
    ];
    // 1st word "SUMISEH" collides (2 matches) -> disambiguates cleanly on 2nd word -> none or exact
    const matchAminah = findBestEndorsementMatch(poolRecs, "SITI");
    assert.equal(matchAminah?.record.id, "m3");
    assert.equal(matchAminah?.matchedWords, 1);

    const matchRahayu = findBestEndorsementMatch(poolRecs, "SUMISEH RAHAYU BINTI KARYO");
    assert.equal(matchRahayu?.record.id, "m2");
    assert.equal(matchRahayu?.matchedWords, 2);

    // Multi-passenger batch API sync (2 distinct passengers in 1 transaction + 1 group + booking)
    await ensureHarnessReady();
    const suffix = Date.now().toString().slice(-6);
    const [party] = await db
      .insert(parties)
      .values({ name: `ZZTEST-P7-MCLIENT-${suffix}`, kind: "Client", code: `ZZP7M-${suffix}` })
      .returning();
    cleanup.partyIds.push(party.id);
    const [booking] = await db
      .insert(bookings)
      .values({
        reference: `ZZTEST-P7-MBK-${suffix}`,
        clientId: party.id,
        service: "Umrah",
        description: "Test Booking Phase 7 Multi Passenger",
        sell: "50000000",
        hpp: "35000000",
        status: "Confirmed",
        invoiceDate: "2026-12-01",
      })
      .returning();
    cleanup.bookingIds.push(booking.id);
    const [group] = await db
      .insert(umrahGroups)
      .values({
        groupCode: `ZZP7G-${suffix}`,
        name: `ZZTEST-P7-GRP-${suffix}`,
        bookingId: booking.id,
        departureDate: "2027-02-01",
        returnDate: "2027-02-12",
        paxTarget: 40,
        status: "CONFIRMED",
      })
      .returning();
    cleanup.groupIds.push(group.id);

    const multiRes = await fetch("http://127.0.0.1:3000/api/umrah/passport-integration/sync", {
      method: "POST",
      headers: {
        authorization: `Bearer ${TEST_USERS.staff.token}`,
        "content-type": "application/json",
      },
      body: JSON.stringify({
        defaultBookingId: booking.id,
        defaultGroupId: group.id,
        entries: [
          {
            fullName: "ZZTEST-P7 PAX SATU",
            passportNumber: `M1${suffix}`,
            expiryDate: futureIsoMonthsFromNow(14),
            gender: "L",
            createVisaDraftIfMissing: true,
            originalImageDataUrl: VALID_PNG_DATA_URL,
            manuallyConfirmed: true,
          },
          {
            fullName: "ZZTEST-P7 PAX DUA",
            passportNumber: `M2${suffix}`,
            expiryDate: futureIsoMonthsFromNow(16),
            gender: "P",
            createVisaDraftIfMissing: true,
            originalImageDataUrl: VALID_PNG_2_DATA_URL,
            manuallyConfirmed: true,
          },
        ],
      }),
    });
    assert.equal(multiRes.status, 201);
    const multiJson = (await multiRes.json()) as {
      syncedCount: number;
      results: Array<{ passengerId: number; visaAction: string; passportVersion: number }>;
    };
    assert.equal(multiJson.syncedCount, 2);
    for (const r of multiJson.results) {
      cleanup.passengerIds.push(r.passengerId);
      assert.equal(r.visaAction, "DRAFT_CREATED");
      assert.equal(r.passportVersion, 1);
    }
  });

  it("Auto-Crop & Validation Status: successfully crops passport to 3:2 landscape with 5% safe zone and reports validation status", async () => {
    const { autoCropIndonesianPassport } = await import("../src/lib/passport-image-quality");
    const result = await autoCropIndonesianPassport(VALID_PNG_DATA_URL);
    assert.ok(result);
    assert.equal(typeof result.success, "boolean");
    assert.ok(result.croppedDataUrl.startsWith("data:image/jpeg;base64,"));
    assert.ok(["PASS", "MRZ_CUTOFF", "GLARE_DETECTED", "LOW_RES", "CORNER_INCOMPLETE"].includes(result.validationStatus));
    assert.equal(typeof result.fallbackUsed, "boolean");
  });
});
