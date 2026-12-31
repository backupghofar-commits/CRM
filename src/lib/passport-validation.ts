/* ============================================================================
   PASSPORT VALIDATION ENGINE (PHASE 4)
   ----------------------------------------------------------------------------
   Validates extracted OCR + MRZ passport data against configurable visa
   validity rules without mutating or fabricating source fields.

   Checks covered:
   1. Required passport fields
   2. Passport number format
   3. Date consistency (calendar validity + chronological order)
   4. Expired passport
   5. Remaining validity below configured threshold (default: 6 months)
   6. Invalid MRZ checksum / TD3 structure
   7. Visual OCR versus MRZ mismatch
   8. Duplicate passport number across manifest records
   9. Missing or unreadable information (including low OCR confidence ->
      Manual Review Required, never automatic rejection)
   ============================================================================ */

import {
  PASSPORT_REQUIRED_FIELDS,
  isValidCalendarDate,
  normalizeNationalityCode,
  parsePassportDateInput,
  type MrzVerificationStatus,
  type OcrExtractionStatus,
  type PassportFieldConfidence,
  type PassportFieldKey,
  type PassportManifestRecord,
  type PassportMrzChecks,
  type PassportMrzVizMismatch,
} from "@/lib/id-passport-scanner";

export type PassportValidationStatus =
  | "Valid"
  | "Warning"
  | "Invalid"
  | "Manual Review Required";

export type PassportValidationRuleId =
  | "required_fields"
  | "passport_number"
  | "date_consistency"
  | "expired_passport"
  | "validity_below_minimum"
  | "mrz_checksum"
  | "mrz_viz_mismatch"
  | "duplicate_passport"
  | "missing_or_unreadable"
  | "ocr_confidence";

export type PassportRuleSeverity = "pass" | "warning" | "review" | "error";

export interface PassportValidationCheckItem {
  id: PassportValidationRuleId;
  label: string;
  severity: PassportRuleSeverity;
  message: string;
  fields?: PassportFieldKey[];
}

export interface PassportValidationPolicy {
  /** Minimum required remaining passport validity in months (default 6). */
  minValidityMonths: number;
  /** Optional reference / travel date in YYYY-MM-DD (defaults to today). */
  referenceDateIso?: string;
  /** Minimum OCR confidence (%) before escalating to Manual Review Required (default 70). */
  minOcrConfidence?: number;
  /** Name of the visa profile for reporting (e.g. "Umrah / Standar (6 Bulan)"). */
  visaProfileLabel?: string;
}

export const DEFAULT_PASSPORT_VALIDATION_POLICY: PassportValidationPolicy = {
  minValidityMonths: 6,
  minOcrConfidence: 70,
  visaProfileLabel: "Umrah / Internasional (Min. 6 Bulan)",
};

export interface VisaValidityPreset {
  id: string;
  label: string;
  minValidityMonths: number;
  description: string;
}

export const PASSPORT_VISA_VALIDITY_PRESETS: VisaValidityPreset[] = [
  {
    id: "umrah_6m",
    label: "Umrah / Saudi / Standar (6 Bulan)",
    minValidityMonths: 6,
    description: "Ketentuan umum Arab Saudi & sebagian besar negara tujuan: sisa masa berlaku minimal 6 bulan.",
  },
  {
    id: "schengen_3m",
    label: "Schengen / Turis Pendek (3 Bulan)",
    minValidityMonths: 3,
    description: "Beberapa negara visa kunjungan pendek mensyaratkan sisa berlaku minimal 3 bulan.",
  },
  {
    id: "long_stay_12m",
    label: "Visa Tinggal / Kerja (12 Bulan)",
    minValidityMonths: 12,
    description: "Keperluan residensi, pelajar, atau izin tinggal jangka panjang minimal 12 bulan.",
  },
  {
    id: "custom",
    label: "Kustom Sesuai Visa",
    minValidityMonths: 6,
    description: "Sesuaikan jumlah bulan minimum (0–24 bulan) dan tanggal keberangkatan rujukan.",
  },
];

export interface PassportValidationInput {
  id?: string;
  passportType?: string;
  passportNumber: string;
  fullName: string;
  nationality: string;
  gender: "L" | "P" | "" | string;
  placeOfBirth: string;
  dateOfBirth: string; // ISO YYYY-MM-DD or raw display input
  issueDate: string; // ISO YYYY-MM-DD or raw display input
  expiryDate: string; // ISO YYYY-MM-DD or raw display input
  issuingOffice: string;
  mrzLine1?: string;
  mrzLine2?: string;
  mrzValid?: boolean | null;
  mrzStructureOk?: boolean | null;
  mrzStructureIssues?: string[];
  mrzChecks?: PassportMrzChecks;
  ocrExtracted?: OcrExtractionStatus;
  mrzVerified?: MrzVerificationStatus;
  manuallyConfirmed?: boolean;
  ocrConfidence?: number | null;
  fieldConfidences?: Partial<Record<PassportFieldKey, PassportFieldConfidence>>;
  missingFields?: PassportFieldKey[];
  uncertainFields?: PassportFieldKey[];
  mrzVizMismatches?: PassportMrzVizMismatch[];
}

export interface PassportValidationResult {
  status: PassportValidationStatus;
  referenceDateIso: string;
  minValidityMonths: number;
  requiredExpiryIso: string;
  remainingDays: number | null;
  remainingMonthsApprox: number | null;
  checks: PassportValidationCheckItem[];
  errors: PassportValidationCheckItem[];
  reviews: PassportValidationCheckItem[];
  warnings: PassportValidationCheckItem[];
  duplicateRecordIds: string[];
  lowConfidenceDetected: boolean;
  summary: string;
}

/* ---------------------------- DATE UTILITIES ------------------------------ */

function todayIsoLocal(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, "0");
  const d = String(now.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

function parseIsoParts(iso: string): { year: number; month: number; day: number } | null {
  const m = String(iso || "").trim().match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (!m) return null;
  const year = Number(m[1]);
  const month = Number(m[2]);
  const day = Number(m[3]);
  if (!isValidCalendarDate(year, month, day)) return null;
  return { year, month, day };
}

function isoToEpochDays(iso: string): number | null {
  const p = parseIsoParts(iso);
  if (!p) return null;
  return Math.floor(Date.UTC(p.year, p.month - 1, p.day) / 86_400_000);
}

/**
 * Adds `months` calendar months to an ISO YYYY-MM-DD date safely,
 * clamping end-of-month overflow (e.g. Aug 31 + 6 months -> Feb 28/29).
 */
export function addCalendarMonthsIso(iso: string, months: number): string {
  const p = parseIsoParts(iso);
  if (!p) return "";
  const wholeMonths = Math.max(0, Math.round(months));
  const totalMonths = p.year * 12 + (p.month - 1) + wholeMonths;
  const targetYear = Math.floor(totalMonths / 12);
  const targetMonth = (totalMonths % 12) + 1;
  const isLeap =
    (targetYear % 4 === 0 && targetYear % 100 !== 0) || targetYear % 400 === 0;
  const maxDay = [31, isLeap ? 29 : 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31][
    targetMonth - 1
  ];
  const targetDay = Math.min(p.day, maxDay);
  return `${targetYear}-${String(targetMonth).padStart(2, "0")}-${String(
    targetDay
  ).padStart(2, "0")}`;
}

function resolveDateIso(raw?: string | null): {
  raw: string;
  iso: string;
  invalidFormat: boolean;
} {
  const trimmed = String(raw || "").trim();
  if (!trimmed) return { raw: "", iso: "", invalidFormat: false };
  const parsed = parsePassportDateInput(trimmed);
  if (parsed && parseIsoParts(parsed)) {
    return { raw: trimmed, iso: parsed, invalidFormat: false };
  }
  return { raw: trimmed, iso: "", invalidFormat: true };
}

function formatRemainingDuration(days: number): string {
  if (days < 0) return `Kedaluwarsa ${Math.abs(days)} hari lalu`;
  if (days === 0) return "Habis berlaku hari ini";
  const months = Math.floor(days / 30.4375);
  const remDays = Math.max(0, Math.round(days - months * 30.4375));
  if (months > 0) {
    return remDays > 0 ? `${months} bulan ${remDays} hari` : `${months} bulan`;
  }
  return `${days} hari`;
}

function normalizePassportKey(raw?: string | null): string {
  return String(raw || "")
    .toUpperCase()
    .replace(/[^A-Z0-9]/g, "")
    .trim();
}

function hasUnreadablePlaceholder(raw?: string | null): boolean {
  const s = String(raw || "").trim();
  if (!s) return false;
  return /\?{2,}|\*{2,}|_{2,}|\bUNREADABLE\b|\bTIDAK\s+TERBACA\b/i.test(s);
}

/* ------------------------- CORE VALIDATION ENGINE ------------------------- */

const CORE_REQUIRED_FIELDS: Array<{ key: PassportFieldKey; label: string }> = [
  { key: "passportNumber", label: "No. Paspor" },
  { key: "fullName", label: "Nama Lengkap" },
  { key: "nationality", label: "Kewarganegaraan" },
  { key: "dateOfBirth", label: "Tgl Lahir" },
  { key: "gender", label: "Jenis Kelamin" },
  { key: "expiryDate", label: "Tgl Habis Berlaku" },
];

const SECONDARY_REQUIRED_FIELDS: Array<{ key: PassportFieldKey; label: string }> = [
  { key: "placeOfBirth", label: "Tempat Lahir" },
  { key: "issueDate", label: "Tgl Terbit" },
  { key: "issuingOffice", label: "Kantor Imigrasi" },
  { key: "passportType", label: "Tipe Paspor" },
];

export function validatePassportRecord(
  input: PassportValidationInput,
  allRecords: Array<Pick<PassportManifestRecord, "id" | "passportNumber" | "fullName">> = [],
  policyOverride?: Partial<PassportValidationPolicy>
): PassportValidationResult {
  const minValidityMonths = Math.max(
    0,
    Math.min(
      36,
      Number.isFinite(Number(policyOverride?.minValidityMonths))
        ? Number(policyOverride?.minValidityMonths)
        : DEFAULT_PASSPORT_VALIDATION_POLICY.minValidityMonths
    )
  );
  const minOcrConfidence =
    typeof policyOverride?.minOcrConfidence === "number" &&
    Number.isFinite(policyOverride.minOcrConfidence)
      ? Math.max(30, Math.min(99, policyOverride.minOcrConfidence))
      : DEFAULT_PASSPORT_VALIDATION_POLICY.minOcrConfidence || 70;

  const refCandidate = resolveDateIso(policyOverride?.referenceDateIso);
  const referenceDateIso = refCandidate.iso || todayIsoLocal();
  const refDays = isoToEpochDays(referenceDateIso)!;
  const requiredExpiryIso = addCalendarMonthsIso(referenceDateIso, minValidityMonths);
  const requiredExpiryDays = isoToEpochDays(requiredExpiryIso)!;

  const passportNoNorm = normalizePassportKey(input.passportNumber);
  const fullNameClean = String(input.fullName || "").trim().toUpperCase();
  const nationalityCode = normalizeNationalityCode(input.nationality);
  const genderClean = String(input.gender || "").trim().toUpperCase();
  const placeClean = String(input.placeOfBirth || "").trim().toUpperCase();
  const officeClean = String(input.issuingOffice || "").trim().toUpperCase();
  const typeClean = String(input.passportType || "").trim().toUpperCase();
  const mrz1Clean = String(input.mrzLine1 || "").trim().toUpperCase();
  const mrz2Clean = String(input.mrzLine2 || "").trim().toUpperCase();

  const dobRes = resolveDateIso(input.dateOfBirth);
  const issueRes = resolveDateIso(input.issueDate);
  const expiryRes = resolveDateIso(input.expiryDate);

  const dobDays = dobRes.iso ? isoToEpochDays(dobRes.iso) : null;
  const issueDays = issueRes.iso ? isoToEpochDays(issueRes.iso) : null;
  const expiryDays = expiryRes.iso ? isoToEpochDays(expiryRes.iso) : null;

  const remainingDays = expiryDays !== null ? expiryDays - refDays : null;
  const remainingMonthsApprox =
    remainingDays !== null ? Number((remainingDays / 30.4375).toFixed(1)) : null;

  // Determine whether OCR confidence is low (must trigger Manual Review, never automatic rejection).
  // Distinguish true OCR readability loss from deterministic MRZ checksum, date logic, or VIZ/MRZ mismatch penalties.
  const isOcrLowFieldEntry = (fc: PassportFieldConfidence | undefined): boolean => {
    if (!fc || fc.status === "MISSING" || fc.status === "MISMATCH") return false;
    const reason = fc.reason || "";
    if (reason.includes("Konfidensi OCR rendah")) return true;
    const deterministicPenalty =
      reason.includes("Check digit") ||
      reason.includes("Struktur") ||
      reason.includes("Urutan tanggal") ||
      reason.includes("Berbeda antara MRZ");
    if (deterministicPenalty) return false;
    return fc.status === "LOW" || fc.confidence < minOcrConfidence;
  };

  const fcMap = input.fieldConfidences;
  const lowFieldEntries = Object.values(fcMap || {}).filter(
    (fc): fc is PassportFieldConfidence => isOcrLowFieldEntry(fc)
  );
  const ocrConfOverall =
    typeof input.ocrConfidence === "number" && Number.isFinite(input.ocrConfidence)
      ? input.ocrConfidence
      : null;
  const hasOverallLowOcr = ocrConfOverall !== null && ocrConfOverall < minOcrConfidence;
  const lowConfidenceDetected =
    !input.manuallyConfirmed && (hasOverallLowOcr || lowFieldEntries.length > 0);

  const isFieldLowConfidence = (key: PassportFieldKey): boolean => {
    if (input.manuallyConfirmed) return false;
    if (isOcrLowFieldEntry(fcMap?.[key])) return true;
    return hasOverallLowOcr;
  };

  const checks: PassportValidationCheckItem[] = [];

  // -------------------------------------------------------------------------
  // 1. REQUIRED PASSPORT FIELDS
  // -------------------------------------------------------------------------
  const fieldValues: Record<PassportFieldKey, string> = {
    passportNumber: passportNoNorm,
    fullName: fullNameClean,
    nationality: nationalityCode,
    dateOfBirth: dobRes.iso || dobRes.raw,
    gender: genderClean,
    placeOfBirth: placeClean,
    issueDate: issueRes.iso || issueRes.raw,
    expiryDate: expiryRes.iso || expiryRes.raw,
    issuingOffice: officeClean,
    passportType: typeClean,
    mrzLine1: mrz1Clean,
    mrzLine2: mrz2Clean,
  };

  const missingCore = CORE_REQUIRED_FIELDS.filter((f) => !fieldValues[f.key]);
  const missingSecondary = SECONDARY_REQUIRED_FIELDS.filter((f) => !fieldValues[f.key]);

  if (missingCore.length > 0) {
    const coreSeverity: PassportRuleSeverity = lowConfidenceDetected ? "review" : "error";
    checks.push({
      id: "required_fields",
      label: "Kolom Wajib Paspor",
      severity: coreSeverity,
      message: `${lowConfidenceDetected ? "Gagal baca OCR / kolom" : "Kolom wajib belum terisi"}: ${missingCore
        .map((f) => f.label)
        .join(", ")}.`,
      fields: missingCore.map((f) => f.key),
    });
  } else if (missingSecondary.length > 0) {
    checks.push({
      id: "required_fields",
      label: "Kolom Wajib Paspor",
      severity: "review",
      message: `Kolom pendukung paspor belum lengkap: ${missingSecondary
        .map((f) => f.label)
        .join(", ")}.`,
      fields: missingSecondary.map((f) => f.key),
    });
  } else {
    checks.push({
      id: "required_fields",
      label: "Kolom Wajib Paspor",
      severity: "pass",
      message: "Seluruh kolom identitas utama & pendukung paspor terisi lengkap.",
    });
  }

  // -------------------------------------------------------------------------
  // 2. PASSPORT NUMBER FORMAT
  // -------------------------------------------------------------------------
  const rawPassTrimmed = String(input.passportNumber || "").trim();
  const hasBadPassChars = /[^A-Z0-9\s-]/i.test(rawPassTrimmed);
  if (!passportNoNorm) {
    checks.push({
      id: "passport_number",
      label: "Format Nomor Paspor",
      severity: lowConfidenceDetected || hasUnreadablePlaceholder(rawPassTrimmed) ? "review" : "error",
      message: hasUnreadablePlaceholder(rawPassTrimmed)
        ? `Nomor paspor "${rawPassTrimmed}" memuat karakter tidak terbaca — perlu review manual.`
        : "Nomor paspor kosong / belum terbaca.",
      fields: ["passportNumber"],
    });
  } else if (hasUnreadablePlaceholder(rawPassTrimmed)) {
    checks.push({
      id: "passport_number",
      label: "Format Nomor Paspor",
      severity: "review",
      message: `Nomor paspor "${rawPassTrimmed}" memuat karakter tidak terbaca — perlu review manual.`,
      fields: ["passportNumber"],
    });
  } else if (
    hasBadPassChars ||
    passportNoNorm.length < 6 ||
    passportNoNorm.length > 12 ||
    !/\d/.test(passportNoNorm) ||
    !/[A-Z0-9]/.test(passportNoNorm)
  ) {
    const sev: PassportRuleSeverity = isFieldLowConfidence("passportNumber") ? "review" : "error";
    checks.push({
      id: "passport_number",
      label: "Format Nomor Paspor",
      severity: sev,
      message: `Format nomor paspor "${rawPassTrimmed}" tidak valid (harus 6–12 karakter alfanumerik dan memuat angka).`,
      fields: ["passportNumber"],
    });
  } else if (
    nationalityCode === "ID" &&
    !/^(?:[A-Z]\d{7}|[A-Z]{2}\d{6,7})$/.test(passportNoNorm)
  ) {
    checks.push({
      id: "passport_number",
      label: "Format Nomor Paspor",
      severity: isFieldLowConfidence("passportNumber") ? "review" : "warning",
      message: `Nomor paspor Indonesia "${passportNoNorm}" di luar pola umum (1 huruf + 7 digit atau 2 huruf + 6 digit); periksa ulang.`,
      fields: ["passportNumber"],
    });
  } else {
    checks.push({
      id: "passport_number",
      label: "Format Nomor Paspor",
      severity: "pass",
      message: `Nomor paspor ${passportNoNorm} sesuai format standar.`,
      fields: ["passportNumber"],
    });
  }

  // -------------------------------------------------------------------------
  // 3. DATE CONSISTENCY
  // -------------------------------------------------------------------------
  const dateProblems: string[] = [];
  const dateWarningProblems: string[] = [];
  const affectedDateFields = new Set<PassportFieldKey>();

  if (dobRes.invalidFormat) {
    dateProblems.push(`Tanggal lahir tidak valid ("${dobRes.raw}")`);
    affectedDateFields.add("dateOfBirth");
  }
  if (issueRes.invalidFormat) {
    dateProblems.push(`Tanggal terbit tidak valid ("${issueRes.raw}")`);
    affectedDateFields.add("issueDate");
  }
  if (expiryRes.invalidFormat) {
    dateProblems.push(`Tanggal habis berlaku tidak valid ("${expiryRes.raw}")`);
    affectedDateFields.add("expiryDate");
  }
  if (dobDays !== null && dobDays > refDays) {
    dateProblems.push("Tanggal lahir berada di masa depan");
    affectedDateFields.add("dateOfBirth");
  }
  if (issueDays !== null && issueDays > refDays + 1) {
    dateProblems.push("Tanggal terbit berada di masa depan");
    affectedDateFields.add("issueDate");
  }
  if (dobDays !== null && issueDays !== null && issueDays <= dobDays) {
    dateProblems.push("Tanggal terbit harus setelah tanggal lahir");
    affectedDateFields.add("issueDate");
    affectedDateFields.add("dateOfBirth");
  }
  if (dobDays !== null && expiryDays !== null && expiryDays <= dobDays) {
    dateProblems.push("Tanggal habis berlaku harus setelah tanggal lahir");
    affectedDateFields.add("expiryDate");
    affectedDateFields.add("dateOfBirth");
  }
  if (issueDays !== null && expiryDays !== null && expiryDays <= issueDays) {
    dateProblems.push("Tanggal habis berlaku harus setelah tanggal terbit");
    affectedDateFields.add("expiryDate");
    affectedDateFields.add("issueDate");
  }
  if (issueDays !== null && expiryDays !== null && expiryDays > issueDays) {
    const spanYears = (expiryDays - issueDays) / 365.25;
    if (spanYears > 12) {
      dateWarningProblems.push(
        `Rentang masa berlaku ${spanYears.toFixed(1)} tahun melebihi standar umum paspor (5–10 tahun)`
      );
      affectedDateFields.add("expiryDate");
    }
  }
  if (dobDays !== null && refDays - dobDays > 120 * 365.25) {
    dateWarningProblems.push("Usia pemegang paspor > 120 tahun — periksa tahun lahir");
    affectedDateFields.add("dateOfBirth");
  }

  const dateHasLowConf =
    [...affectedDateFields].some((f) => isFieldLowConfidence(f)) || hasOverallLowOcr;

  if (dateProblems.length > 0) {
    checks.push({
      id: "date_consistency",
      label: "Konsistensi Tanggal",
      severity: dateHasLowConf ? "review" : "error",
      message: dateProblems.join("; ") + ".",
      fields: [...affectedDateFields],
    });
  } else if (dateWarningProblems.length > 0) {
    checks.push({
      id: "date_consistency",
      label: "Konsistensi Tanggal",
      severity: "warning",
      message: dateWarningProblems.join("; ") + ".",
      fields: [...affectedDateFields],
    });
  } else if (expiryDays !== null || dobDays !== null || issueDays !== null) {
    checks.push({
      id: "date_consistency",
      label: "Konsistensi Tanggal",
      severity: "pass",
      message: "Urutan tanggal lahir, tanggal terbit, dan masa berlaku konsisten.",
    });
  } else {
    checks.push({
      id: "date_consistency",
      label: "Konsistensi Tanggal",
      severity: "review",
      message: "Tanggal paspor belum tersedia untuk diperiksa.",
      fields: ["dateOfBirth", "issueDate", "expiryDate"],
    });
  }

  // -------------------------------------------------------------------------
  // 4. EXPIRED PASSPORT
  // -------------------------------------------------------------------------
  if (expiryDays === null) {
    checks.push({
      id: "expired_passport",
      label: "Status Kedaluwarsa",
      severity: lowConfidenceDetected ? "review" : "error",
      message: "Tanggal habis berlaku belum terbaca/tidak valid sehingga status kedaluwarsa tidak bisa dipastikan.",
      fields: ["expiryDate"],
    });
  } else if (expiryDays < refDays) {
    const expiredLowConf = isFieldLowConfidence("expiryDate") || hasOverallLowOcr;
    checks.push({
      id: "expired_passport",
      label: "Status Kedaluwarsa",
      severity: expiredLowConf ? "review" : "error",
      message: `Paspor sudah kedaluwarsa sejak ${expiryRes.iso} (${formatRemainingDuration(
        expiryDays - refDays
      )} dari rujukan ${referenceDateIso}).`,
      fields: ["expiryDate"],
    });
  } else {
    checks.push({
      id: "expired_passport",
      label: "Status Kedaluwarsa",
      severity: "pass",
      message: `Paspor masih berlaku s.d. ${expiryRes.iso} (${formatRemainingDuration(
        expiryDays - refDays
      )}).`,
      fields: ["expiryDate"],
    });
  }

  // -------------------------------------------------------------------------
  // 5. REMAINING VALIDITY BELOW CONFIGURABLE MINIMUM MONTHS (DEFAULT 6 MONTHS)
  // -------------------------------------------------------------------------
  if (expiryDays !== null && expiryDays >= refDays) {
    if (minValidityMonths > 0 && expiryDays < requiredExpiryDays) {
      checks.push({
        id: "validity_below_minimum",
        label: `Syarat Visa (${minValidityMonths} Bulan)`,
        severity: "warning",
        message: `Sisa masa berlaku tinggal ${formatRemainingDuration(
          expiryDays - refDays
        )} (habis ${expiryRes.iso}), kurang dari syarat minimum visa ${minValidityMonths} bulan (minimal ${requiredExpiryIso}).`,
        fields: ["expiryDate"],
      });
    } else {
      checks.push({
        id: "validity_below_minimum",
        label: `Syarat Visa (${minValidityMonths} Bulan)`,
        severity: "pass",
        message:
          minValidityMonths > 0
            ? `Memenuhi syarat sisa masa berlaku ≥ ${minValidityMonths} bulan (batas minimal ${requiredExpiryIso}).`
            : "Tidak ada batas minimum bulan berlaku (0 bulan dikonfigurasi).",
        fields: ["expiryDate"],
      });
    }
  }

  // -------------------------------------------------------------------------
  // 6. INVALID MRZ CHECKSUM / STRUCTURE
  // -------------------------------------------------------------------------
  const hasMrz = Boolean(mrz1Clean || mrz2Clean);
  const failedSubChecks: string[] = [];
  if (input.mrzChecks) {
    if (input.mrzChecks.passportNoOk === false) failedSubChecks.push("No. Paspor");
    if (input.mrzChecks.dobOk === false) failedSubChecks.push("Tgl Lahir");
    if (input.mrzChecks.expiryOk === false) failedSubChecks.push("Habis Berlaku");
    if (input.mrzChecks.compositeOk === false) failedSubChecks.push("Composite");
  }
  const mrzLowConf =
    !input.manuallyConfirmed &&
    (hasOverallLowOcr || isFieldLowConfidence("mrzLine1") || isFieldLowConfidence("mrzLine2"));

  if (hasMrz) {
    const structBad = input.mrzStructureOk === false;
    const checksumBad =
      input.mrzValid === false || failedSubChecks.length > 0 || input.mrzVerified === "FAILED";
    if (checksumBad || structBad) {
      const details = [
        ...(input.mrzStructureIssues || []),
        ...(failedSubChecks.length
          ? [`Check digit Modulo 10 gagal pada: ${failedSubChecks.join(", ")}`]
          : []),
      ];
      checks.push({
        id: "mrz_checksum",
        label: "Validasi Checksum MRZ",
        severity: mrzLowConf ? "review" : "error",
        message:
          details.join("; ") ||
          "Checksum atau struktur MRZ TD3 tidak valid.",
        fields: ["mrzLine1", "mrzLine2"],
      });
    } else if (input.mrzValid === true || input.mrzVerified === "VERIFIED") {
      checks.push({
        id: "mrz_checksum",
        label: "Validasi Checksum MRZ",
        severity: "pass",
        message: "Struktur 2×44 TD3 dan seluruh check digit Modulo 10 valid.",
        fields: ["mrzLine1", "mrzLine2"],
      });
    } else {
      checks.push({
        id: "mrz_checksum",
        label: "Validasi Checksum MRZ",
        severity: "review",
        message: "Status validasi checksum MRZ belum diverifikasi.",
        fields: ["mrzLine1", "mrzLine2"],
      });
    }
  } else {
    checks.push({
      id: "mrz_checksum",
      label: "Validasi Checksum MRZ",
      severity: input.ocrExtracted && input.ocrExtracted !== "NONE" ? "review" : "warning",
      message: "Data MRZ 2 baris tidak tersedia (input manual / belum terbaca OCR).",
      fields: ["mrzLine1", "mrzLine2"],
    });
  }

  // -------------------------------------------------------------------------
  // 7. VISUAL OCR VERSUS MRZ MISMATCH
  // -------------------------------------------------------------------------
  const mismatches = input.mrzVizMismatches || [];
  if (mismatches.length > 0 || input.mrzVerified === "MISMATCH") {
    const mismatchLabels = mismatches.length
      ? mismatches.map((m) => `${m.label} (MRZ: ${m.mrzValue} ≠ VIZ: ${m.vizValue})`).join("; ")
      : "Terdapat perbedaan antara data MRZ dan teks visual paspor (VIZ).";
    checks.push({
      id: "mrz_viz_mismatch",
      label: "Perbandingan MRZ vs OCR Visual",
      severity: "review",
      message: `Ketidakcocokan MRZ & VIZ memerlukan verifikasi manusia: ${mismatchLabels}`,
      fields: mismatches.map((m) => m.field),
    });
  } else if (hasMrz && input.ocrExtracted === "EXTRACTED") {
    checks.push({
      id: "mrz_viz_mismatch",
      label: "Perbandingan MRZ vs OCR Visual",
      severity: "pass",
      message: "Seluruh data visual (VIZ) konsisten dengan data MRZ.",
    });
  }

  // -------------------------------------------------------------------------
  // 8. DUPLICATE PASSPORT NUMBER
  // -------------------------------------------------------------------------
  const duplicates = passportNoNorm
    ? allRecords.filter(
        (r) =>
          r.id !== input.id &&
          normalizePassportKey(r.passportNumber) === passportNoNorm
      )
    : [];
  const duplicateRecordIds = duplicates.map((d) => d.id);

  if (duplicates.length > 0) {
    const names = duplicates
      .map((d) => d.fullName || d.id)
      .filter(Boolean)
      .slice(0, 3)
      .join(", ");
    checks.push({
      id: "duplicate_passport",
      label: "Duplikasi Nomor Paspor",
      severity: "error",
      message: `Nomor paspor ${passportNoNorm} terdeteksi ganda pada ${duplicates.length} baris manifest lain (${names}).`,
      fields: ["passportNumber"],
    });
  } else if (passportNoNorm) {
    checks.push({
      id: "duplicate_passport",
      label: "Duplikasi Nomor Paspor",
      severity: "pass",
      message: `Tidak ada duplikasi nomor paspor ${passportNoNorm} di manifest.`,
      fields: ["passportNumber"],
    });
  }

  // -------------------------------------------------------------------------
  // 9. MISSING OR UNREADABLE INFORMATION & OCR CONFIDENCE GATE
  // -------------------------------------------------------------------------
  const unreadableFields: PassportFieldKey[] = [];
  for (const { key } of PASSPORT_REQUIRED_FIELDS) {
    if (hasUnreadablePlaceholder(fieldValues[key])) {
      unreadableFields.push(key);
    }
  }
  const missingFromExtraction = (input.missingFields || []).filter((k) => !fieldValues[k]);
  const uncertainList = (input.uncertainFields || []).filter((k) =>
    Boolean(fieldValues[k])
  );

  if (unreadableFields.length > 0) {
    checks.push({
      id: "missing_or_unreadable",
      label: "Kelengkapan & Keterbacaan Data",
      severity: "review",
      message: `Karakter tidak terbaca pada kolom: ${unreadableFields.join(", ")}.`,
      fields: unreadableFields,
    });
  } else if (missingFromExtraction.length > 0 && missingCore.length === 0) {
    checks.push({
      id: "missing_or_unreadable",
      label: "Kelengkapan & Keterbacaan Data",
      severity: "review",
      message: `Sebagian informasi belum terbaca OCR: ${missingFromExtraction
        .map((k) => PASSPORT_REQUIRED_FIELDS.find((f) => f.key === k)?.label || k)
        .join(", ")}.`,
      fields: missingFromExtraction,
    });
  } else if (missingCore.length === 0 && missingSecondary.length === 0) {
    checks.push({
      id: "missing_or_unreadable",
      label: "Kelengkapan & Keterbacaan Data",
      severity: "pass",
      message: "Tidak ada informasi kosong atau karakter tidak terbaca.",
    });
  }

  if (lowConfidenceDetected) {
    const lowFieldNames = lowFieldEntries.map((f) => `${f.label} (${f.confidence}%)`);
    checks.push({
      id: "ocr_confidence",
      label: "Konfidensi OCR",
      severity: "review",
      message: `Konfidensi OCR rendah (${
        ocrConfOverall !== null ? `rata-rata ${ocrConfOverall}%` : ""
      }${lowFieldNames.length ? `${ocrConfOverall !== null ? " · " : ""}${lowFieldNames.join(", ")}` : ""}) — wajib review manual, tidak ditolak otomatis.`,
      fields: lowFieldEntries.map((f) => f.key),
    });
  } else if (uncertainList.length > 0 && !input.manuallyConfirmed) {
    checks.push({
      id: "ocr_confidence",
      label: "Konfidensi OCR",
      severity: "review",
      message: `Terdapat ${uncertainList.length} kolom ragu yang perlu dicek manual (${uncertainList
        .map((k) => PASSPORT_REQUIRED_FIELDS.find((f) => f.key === k)?.label || k)
        .join(", ")}).`,
      fields: uncertainList,
    });
  }

  // -------------------------------------------------------------------------
  // AGGREGATE STATUS (Strict Rule Precedence)
  // -------------------------------------------------------------------------
  const errors = checks.filter((c) => c.severity === "error");
  const reviews = checks.filter((c) => c.severity === "review");
  const warnings = checks.filter((c) => c.severity === "warning");

  let status: PassportValidationStatus;
  if (errors.length > 0) {
    status = "Invalid";
  } else if (reviews.length > 0 || lowConfidenceDetected) {
    status = "Manual Review Required";
  } else if (warnings.length > 0) {
    status = "Warning";
  } else {
    status = "Valid";
  }

  const summary =
    status === "Valid"
      ? `Paspor valid (sisa berlaku ${
          remainingDays !== null ? formatRemainingDuration(remainingDays) : "—"
        }, syarat ≥ ${minValidityMonths} bulan terpenuhi).`
      : status === "Warning"
      ? warnings[0]?.message || "Terdapat peringatan masa berlaku paspor."
      : status === "Manual Review Required"
      ? reviews[0]?.message || "Memerlukan pengecekan manual petugas."
      : errors[0]?.message || "Data paspor tidak valid.";

  return {
    status,
    referenceDateIso,
    minValidityMonths,
    requiredExpiryIso,
    remainingDays,
    remainingMonthsApprox,
    checks,
    errors,
    reviews,
    warnings,
    duplicateRecordIds,
    lowConfidenceDetected,
    summary,
  };
}

export function validatePassportManifestBatch(
  records: PassportManifestRecord[],
  policy?: Partial<PassportValidationPolicy>
): Record<string, PassportValidationResult> {
  const map: Record<string, PassportValidationResult> = {};
  for (const r of records) {
    map[r.id] = validatePassportRecord(r, records, policy);
  }
  return map;
}
