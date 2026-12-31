"use client";

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  AlertCircle,
  AlertTriangle,
  ArrowRight,
  Camera,
  CameraOff,
  CheckCircle2,
  Crop,
  Download,
  Edit3,
  Eye,
  FileArchive,
  FileSpreadsheet,
  FileText,
  GitCompare,
  History,
  Image as ImageIcon,
  Link2,
  Loader2,
  Maximize2,
  Plus,
  Printer,
  RefreshCw,
  RotateCcw,
  RotateCw,
  Save,
  ScanLine,
  Search,
  ShieldCheck,
  Sparkles,
  Trash2,
  Upload,
  X,
} from "lucide-react";
import { apiFetch } from "@/lib/api-auth";
import {
  PASSPORT_DEFAULT_COMPRESSION,
  PASSPORT_MAX_FILE_BYTES,
  PASSPORT_REQUIRED_FIELDS,
  PRELOADED_PASSPORT_ASSET_URL,
  PRELOADED_PASSPORT_RECORD,
  SAMPLE_PASSPORT_RECORDS,
  buildPassportManifestCsv,
  compressImageDataUrl,
  cropImageDataUrl,
  describeMrzTd3Breakdown,
  detectAndCropPassportPhoto,
  findBestEndorsementMatch,
  formatBytesCompact,
  isoToPassportDisplayDate,
  loadImageFromDataUrl,
  loadPassportManifest,
  normalizeNationalityCode,
  parseIndonesianPassportText,
  parsePassportDateInput,
  purgeLocalPassportManifestCache,
  rotateImageByDegrees,
  rotateImageDataUrl,
  sanitizeFileStem,
  savePassportManifest,
  triggerBlobDownload,
  type CompressionSettings,
  type MrzVerificationStatus,
  type OcrExtractionStatus,
  type PassportCropRect,
  type PassportFieldConfidence,
  type PassportFieldKey,
  type PassportManifestRecord,
  type PassportMrzChecks,
  type PassportMrzVizMismatch,
  type PassportPageKind,
  type PassportQueueItem,
} from "@/lib/id-passport-scanner";
import {
  normalizePassportMime,
  validatePassportBinaryUpload,
} from "@/lib/passport-security";
import {
  computePassportManualCorrections,
  normalizePassportNumberKey,
  resolvePassengerForPassportSync,
  type ExistingErpPassengerRef,
  type PassportBaselineSnapshot,
  type PassportManualCorrection,
} from "@/lib/passport-integration";
import {
  downloadPassportBatchZip,
  extractSupportedFilesFromZip,
  readFileAsDataUrl,
  renderPdfPagesToImages,
  runPassportOcr,
} from "@/lib/id-passport-client-engine";
import {
  analyzePassportImageQuality,
  applyPerspectiveCorrection,
  type DocumentQuad,
  type PassportImageQualityReport,
  type PassportQualityStatus,
} from "@/lib/passport-image-quality";
import {
  DEFAULT_PASSPORT_VALIDATION_POLICY,
  PASSPORT_VISA_VALIDITY_PRESETS,
  validatePassportManifestBatch,
  validatePassportRecord,
  type PassportValidationPolicy,
  type PassportValidationResult,
  type PassportValidationStatus,
} from "@/lib/passport-validation";
import { BatchActionBar, useTableSelection } from "@/components/table-batch-kit";

export interface PassportScannerBookingRef {
  id: number;
  reference: string;
  service?: string | null;
  description?: string | null;
  status?: string;
}

export interface PassportScannerModuleProps {
  /** Optional Umrah ERP groups for one-click sync into People table */
  groups?: Array<{ id: number; groupCode: string; name: string }>;
  bookings?: PassportScannerBookingRef[];
  passengers?: ExistingErpPassengerRef[];
  onSyncRecordsToErp?: (
    records: PassportManifestRecord[],
    groupId: number | null
  ) => Promise<void>;
  onErpDataChanged?: () => Promise<void> | void;
  onToast?: (message: string) => void;
}

const ACCEPTED_MIME_SET = new Set([
  "image/jpeg",
  "image/jpg",
  "image/png",
  "image/webp",
  "application/pdf",
  "application/zip",
  "application/x-zip-compressed",
]);

function isZipFile(file: File): boolean {
  const mime = (file.type || "").toLowerCase();
  return (
    mime === "application/zip" ||
    mime === "application/x-zip-compressed" ||
    /\.zip$/i.test(file.name)
  );
}

function isSupportedPassportFile(file: File): boolean {
  const mime = (file.type || "").toLowerCase();
  if (ACCEPTED_MIME_SET.has(mime)) return true;
  return /\.(jpe?g|png|webp|pdf|zip)$/i.test(file.name);
}

interface PassportFormDraft {
  editingId: string | null;
  queueItemId: string | null;
  sourceFileName: string;
  sourcePageNumber?: number;
  passportType: string;
  passportNumber: string;
  nationality: string;
  fullName: string;
  endorsementName: string;
  gender: "P" | "L" | "";
  placeOfBirth: string;
  dateOfBirth: string;
  issueDate: string;
  expiryDate: string;
  issuingOffice: string;
  registrationNo: string;
  personalNumber: string;
  cropPhotoDataUrl: string | null;
  mrzLine1: string;
  mrzLine2: string;
  mrzValid: boolean | null;
  mrzStructureOk?: boolean | null;
  mrzStructureIssues?: string[];
  mrzChecks?: PassportMrzChecks;
  ocrExtracted: OcrExtractionStatus;
  mrzVerified: MrzVerificationStatus;
  manuallyConfirmed: boolean;
  manuallyConfirmedAt?: string;
  ocrConfidence?: number | null;
  fieldConfidences?: Partial<Record<PassportFieldKey, PassportFieldConfidence>>;
  missingFields?: PassportFieldKey[];
  uncertainFields?: PassportFieldKey[];
  mrzVizMismatches?: PassportMrzVizMismatch[];
  originalBytes?: number;
  reducedBytes?: number;
  reducedImageDataUrl?: string;
  originalImageDataUrl?: string;
  ocrBaseline?: Partial<PassportBaselineSnapshot>;
}

interface ErpVisaApplicationRef {
  id: number;
  applicationCode: string;
  bookingId: number;
  passengerId: number | null;
  applicantName: string;
  passportNumber: string;
  passportExpiry: string | null;
  nationality: string | null;
  visaType: string;
  mofaNumber: string | null;
  visaNumber: string | null;
  status: string;
  updatedAt: string;
}

interface ErpPassportVersionRef {
  id: number;
  docCode: string;
  bookingId: number;
  visaApplicationId: number | null;
  passengerId: number | null;
  pgDocumentId: number | null;
  title: string;
  documentNumber: string | null;
  version: number;
  parentDocumentId: number | null;
  isLatest: boolean;
  issueDate: string | null;
  expiryDate: string | null;
  processingStatus: string;
  fileName: string | null;
  mimeType: string | null;
  fileSize: number | null;
  fileUrl: string | null;
  notes: string | null;
  createdByEmail: string | null;
  createdAt: string;
}

interface ErpPassportIntakeRef {
  id: number;
  intakeCode: string;
  fileSha256: string;
  originalFileName: string;
  mimeType: string;
  fileSizeBytes: number;
  pgDocumentId: number | null;
  linkedBookingId: number | null;
  extractedFields: Record<string, unknown>;
  correctedFields: PassportManualCorrection[] | null;
  reviewStatus: string;
  reviewedByEmail: string | null;
  reviewedAt: string | null;
  createdAt: string;
  imageUrl: string;
}

interface ErpAuditLogRef {
  id: number;
  entityType: string;
  entityId: number;
  version: number | null;
  action: string;
  previousStatus: string | null;
  newStatus: string | null;
  actorEmail: string;
  actorRole: string;
  summary: string | null;
  metadataJson: string | null;
  createdAt: string;
}

function extractBaselineSnapshot(src: {
  passportNumber?: string | null;
  passportType?: string | null;
  fullName?: string | null;
  endorsementName?: string | null;
  nationality?: string | null;
  gender?: string | null;
  placeOfBirth?: string | null;
  dateOfBirth?: string | null;
  issueDate?: string | null;
  expiryDate?: string | null;
  issuingOffice?: string | null;
  registrationNo?: string | null;
  personalNumber?: string | null;
}): PassportBaselineSnapshot {
  return {
    passportNumber: String(src.passportNumber || "").trim().toUpperCase(),
    passportType: String(src.passportType || "").trim().toUpperCase(),
    fullName: String(src.fullName || "").trim().toUpperCase(),
    endorsementName: String(src.endorsementName || "").trim().toUpperCase(),
    nationality: normalizeNationalityCode(String(src.nationality || "")),
    gender: String(src.gender || "").trim().toUpperCase(),
    placeOfBirth: String(src.placeOfBirth || "").trim().toUpperCase(),
    dateOfBirth: String(src.dateOfBirth || "").trim(),
    issueDate: String(src.issueDate || "").trim(),
    expiryDate: String(src.expiryDate || "").trim(),
    issuingOffice: String(src.issuingOffice || "").trim().toUpperCase(),
    registrationNo: String(src.registrationNo || "").trim().toUpperCase(),
    personalNumber: String(src.personalNumber || "").trim().toUpperCase(),
  };
}

function deriveOcrExtractedStatus(
  r: Partial<PassportManifestRecord>
): OcrExtractionStatus {
  if (r.ocrExtracted) return r.ocrExtracted;
  const filled = [
    r.passportNumber,
    r.fullName,
    r.nationality,
    r.dateOfBirth,
    r.gender,
    r.placeOfBirth,
    r.issueDate,
    r.expiryDate,
    r.issuingOffice,
    r.passportType,
    r.mrzLine1,
    r.mrzLine2,
  ].filter(Boolean).length;
  if (filled === 0) return "NONE";
  return filled >= 12 ? "EXTRACTED" : "PARTIAL";
}

function deriveMrzVerifiedStatus(
  r: Partial<PassportManifestRecord>
): MrzVerificationStatus {
  if (r.mrzVerified) return r.mrzVerified;
  if (!r.mrzLine1 && !r.mrzLine2) return "UNAVAILABLE";
  if (r.mrzVizMismatches && r.mrzVizMismatches.length > 0 && r.mrzValid === true) {
    return "MISMATCH";
  }
  return r.mrzValid === true ? "VERIFIED" : "FAILED";
}

function makeEmptyFormDraft(): PassportFormDraft {
  return {
    editingId: null,
    queueItemId: null,
    sourceFileName: "INPUT MANUAL",
    passportType: "",
    passportNumber: "",
    nationality: "",
    fullName: "",
    endorsementName: "",
    gender: "",
    placeOfBirth: "",
    dateOfBirth: "",
    issueDate: "",
    expiryDate: "",
    issuingOffice: "",
    registrationNo: "",
    personalNumber: "",
    cropPhotoDataUrl: null,
    mrzLine1: "",
    mrzLine2: "",
    mrzValid: null,
    mrzStructureOk: null,
    mrzStructureIssues: [],
    mrzChecks: undefined,
    ocrExtracted: "NONE",
    mrzVerified: "UNAVAILABLE",
    manuallyConfirmed: false,
    manuallyConfirmedAt: undefined,
    ocrConfidence: null,
    fieldConfidences: undefined,
    missingFields: [],
    uncertainFields: [],
    mrzVizMismatches: [],
  };
}

function recordToFormDraft(r: PassportManifestRecord): PassportFormDraft {
  return {
    editingId: r.id,
    queueItemId: r.queueItemId || null,
    sourceFileName: r.sourceFileName || "INPUT MANUAL",
    sourcePageNumber: r.sourcePageNumber,
    passportType: r.passportType || "",
    passportNumber: r.passportNumber || "",
    nationality: normalizeNationalityCode(r.nationality),
    fullName: r.fullName || "",
    endorsementName: r.endorsementName || "",
    gender: r.gender || "",
    placeOfBirth: r.placeOfBirth || "",
    dateOfBirth: isoToPassportDisplayDate(r.dateOfBirth),
    issueDate: isoToPassportDisplayDate(r.issueDate),
    expiryDate: isoToPassportDisplayDate(r.expiryDate),
    issuingOffice: r.issuingOffice || "",
    registrationNo: r.registrationNo || "",
    personalNumber: r.personalNumber || "",
    cropPhotoDataUrl: r.cropPhotoDataUrl || null,
    mrzLine1: r.mrzLine1 || "",
    mrzLine2: r.mrzLine2 || "",
    mrzValid: r.mrzValid,
    mrzChecks: r.mrzChecks,
    ocrExtracted: deriveOcrExtractedStatus(r),
    mrzVerified: deriveMrzVerifiedStatus(r),
    manuallyConfirmed: Boolean(r.manuallyConfirmed),
    manuallyConfirmedAt: r.manuallyConfirmedAt,
    fieldConfidences: r.fieldConfidences,
    missingFields: r.missingFields || [],
    uncertainFields: r.uncertainFields || [],
    mrzVizMismatches: r.mrzVizMismatches || [],
    originalBytes: r.originalBytes,
    reducedBytes: r.reducedBytes,
    reducedImageDataUrl: r.reducedImageDataUrl,
    originalImageDataUrl: r.originalImageDataUrl,
    ocrBaseline: r.ocrBaseline,
  };
}

function makeEmptyRecord(): PassportManifestRecord {
  return {
    id: `pax-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    sourceFileName: "INPUT MANUAL",
    passportType: "",
    passportNumber: "",
    fullName: "",
    endorsementName: "",
    nationality: "",
    gender: "",
    placeOfBirth: "",
    dateOfBirth: "",
    issueDate: "",
    expiryDate: "",
    issuingOffice: "",
    registrationNo: "",
    personalNumber: "",
    mrzLine1: "",
    mrzLine2: "",
    mrzValid: null,
    ocrExtracted: "NONE",
    mrzVerified: "UNAVAILABLE",
    manuallyConfirmed: false,
    notes: "",
    updatedAt: new Date().toISOString(),
  };
}

function PassportVerificationBadges({
  ocrExtracted,
  mrzVerified,
  manuallyConfirmed,
  compact = false,
}: {
  ocrExtracted: OcrExtractionStatus;
  mrzVerified: MrzVerificationStatus;
  manuallyConfirmed: boolean;
  compact?: boolean;
}) {
  const pad = compact ? "px-1.5 py-0.5 text-[9px]" : "px-2 py-0.5 text-[10px]";
  const ocrCls =
    ocrExtracted === "EXTRACTED"
      ? "border-sky-200 bg-sky-50 text-sky-800"
      : ocrExtracted === "PARTIAL"
      ? "border-amber-200 bg-amber-50 text-amber-800"
      : "border-slate-200 bg-slate-100 text-slate-600";
  const ocrLabel =
    ocrExtracted === "EXTRACTED"
      ? "OCR Extracted"
      : ocrExtracted === "PARTIAL"
      ? "OCR Partial"
      : "OCR Kosong";

  const mrzCls =
    mrzVerified === "VERIFIED"
      ? "border-emerald-200 bg-emerald-50 text-emerald-800"
      : mrzVerified === "MISMATCH"
      ? "border-rose-300 bg-rose-50 text-rose-800"
      : mrzVerified === "FAILED"
      ? "border-amber-300 bg-amber-50 text-amber-800"
      : "border-slate-200 bg-slate-100 text-slate-600";
  const mrzLabel =
    mrzVerified === "VERIFIED"
      ? "MRZ Verified"
      : mrzVerified === "MISMATCH"
      ? "MRZ ≠ VIZ"
      : mrzVerified === "FAILED"
      ? "MRZ Failed"
      : "MRZ N/A";

  const manCls = manuallyConfirmed
    ? "border-emerald-300 bg-emerald-600 text-white"
    : "border-slate-300 bg-white text-slate-600";
  const manLabel = manuallyConfirmed ? "Confirmed ✓" : "Unconfirmed";

  return (
    <div className="flex flex-wrap items-center gap-1">
      <span className={`rounded border font-bold whitespace-nowrap ${pad} ${ocrCls}`}>
        {ocrLabel}
      </span>
      <span className={`rounded border font-bold whitespace-nowrap ${pad} ${mrzCls}`}>
        {mrzLabel}
      </span>
      <span className={`rounded border font-bold whitespace-nowrap ${pad} ${manCls}`}>
        {manLabel}
      </span>
    </div>
  );
}

function fieldConfidenceChip(
  fieldConfidences: Partial<Record<PassportFieldKey, PassportFieldConfidence>> | undefined,
  key: PassportFieldKey
): React.ReactNode {
  const fc = fieldConfidences?.[key];
  if (!fc) return null;
  if (fc.status === "MISSING") {
    return (
      <span className="rounded bg-rose-100 px-1 py-0.2 text-[9px] font-bold text-rose-700">
        Kosong
      </span>
    );
  }
  if (fc.status === "MISMATCH") {
    return (
      <span
        title={fc.reason}
        className="rounded bg-rose-100 px-1 py-0.2 text-[9px] font-bold text-rose-800"
      >
        Mismatch {fc.confidence}%
      </span>
    );
  }
  if (fc.uncertain || fc.status === "LOW") {
    return (
      <span
        title={fc.reason}
        className="rounded bg-amber-100 px-1 py-0.2 text-[9px] font-bold text-amber-800"
      >
        Cek {fc.confidence}%
      </span>
    );
  }
  return (
    <span
      title={`Sumber: ${fc.source}`}
      className="rounded bg-emerald-100 px-1 py-0.2 text-[9px] font-bold text-emerald-800"
    >
      {fc.confidence}% · {fc.source}
    </span>
  );
}

function PassportFieldAuditPanel({
  draft,
}: {
  draft: PassportFormDraft;
}) {
  const hasDiagnostics =
    Boolean(draft.mrzVizMismatches?.length) ||
    Boolean(draft.mrzStructureIssues?.length) ||
    Boolean(draft.missingFields?.length) ||
    Boolean(draft.uncertainFields?.length) ||
    Boolean(draft.fieldConfidences && Object.keys(draft.fieldConfidences).length > 0);

  if (!hasDiagnostics) return null;

  const missingLabels = (draft.missingFields || []).map(
    (k) => PASSPORT_REQUIRED_FIELDS.find((f) => f.key === k)?.label || k
  );
  const uncertainLabels = (draft.uncertainFields || []).map(
    (k) => PASSPORT_REQUIRED_FIELDS.find((f) => f.key === k)?.label || k
  );

  return (
    <div className="space-y-2 rounded-xl border border-slate-200 bg-slate-50/80 p-2.5 text-[10.5px]">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="font-black text-[#0F172A]">
          Audit Ekstraksi OCR, Konfidensi &amp; Perbandingan MRZ vs VIZ
        </span>
        {typeof draft.ocrConfidence === "number" && (
          <span className="rounded bg-slate-200 px-1.5 py-0.5 font-mono text-[10px] font-bold text-slate-800">
            Rata-rata OCR: {draft.ocrConfidence}%
          </span>
        )}
      </div>

      {draft.mrzStructureIssues && draft.mrzStructureIssues.length > 0 && (
        <div className="rounded-lg border border-amber-300 bg-amber-50 px-2.5 py-1.5 text-amber-900">
          <div className="font-bold">Struktur MRZ TD3 Perlu Dicek:</div>
          <ul className="list-disc pl-4 space-y-0.5">
            {draft.mrzStructureIssues.map((iss, idx) => (
              <li key={idx}>{iss}</li>
            ))}
          </ul>
        </div>
      )}

      {draft.mrzVizMismatches && draft.mrzVizMismatches.length > 0 && (
        <div className="rounded-lg border border-rose-300 bg-rose-50 px-2.5 py-2 text-rose-900 space-y-1">
          <div className="font-black">
            Ketidakcocokan MRZ vs Teks Visual (VIZ) ({draft.mrzVizMismatches.length}):
          </div>
          <div className="overflow-x-auto rounded border border-rose-200 bg-white">
            <table className="w-full text-left text-[10px]">
              <thead className="bg-rose-100/70 text-rose-950 font-bold">
                <tr>
                  <th className="px-2 py-1">Kolom</th>
                  <th className="px-2 py-1">Nilai MRZ</th>
                  <th className="px-2 py-1">Nilai Visual (VIZ)</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-rose-100">
                {draft.mrzVizMismatches.map((mm) => (
                  <tr key={mm.field}>
                    <td className="px-2 py-1 font-bold">{mm.label}</td>
                    <td className="px-2 py-1 font-mono text-rose-800">{mm.mrzValue}</td>
                    <td className="px-2 py-1 font-mono text-slate-800">{mm.vizValue}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {(missingLabels.length > 0 || uncertainLabels.length > 0) && (
        <div className="grid grid-cols-1 gap-1.5 sm:grid-cols-2">
          {missingLabels.length > 0 && (
            <div className="rounded-lg border border-rose-200 bg-white px-2.5 py-1.5">
              <div className="font-bold text-rose-700">
                Kolom Belum Terbaca ({missingLabels.length}):
              </div>
              <div className="text-slate-700">{missingLabels.join(", ")}</div>
            </div>
          )}
          {uncertainLabels.length > 0 && (
            <div className="rounded-lg border border-amber-200 bg-white px-2.5 py-1.5">
              <div className="font-bold text-amber-800">
                Kolom Perlu Dicek / Ragu ({uncertainLabels.length}):
              </div>
              <div className="text-slate-700">{uncertainLabels.join(", ")}</div>
            </div>
          )}
        </div>
      )}

      {draft.fieldConfidences && Object.keys(draft.fieldConfidences).length > 0 && (
        <details className="rounded-lg border border-slate-200 bg-white">
          <summary className="cursor-pointer px-2.5 py-1.5 text-[10px] font-bold text-slate-700 hover:bg-slate-50">
            Detail Konfidensi Per Kolom (12 Kolom Standar Paspor)
          </summary>
          <div className="grid grid-cols-1 gap-1 border-t border-slate-100 p-2 sm:grid-cols-2">
            {PASSPORT_REQUIRED_FIELDS.map(({ key, label }) => {
              const fc = draft.fieldConfidences?.[key];
              if (!fc) return null;
              return (
                <div
                  key={key}
                  className="flex items-center justify-between gap-2 rounded border border-slate-100 px-2 py-1 text-[9.5px]"
                >
                  <div className="min-w-0">
                    <div className="font-bold text-slate-700 truncate">{label}</div>
                    <div className="text-slate-500 truncate">
                      {fc.source} {fc.reason ? `· ${fc.reason}` : ""}
                    </div>
                  </div>
                  <span
                    className={`shrink-0 rounded px-1.5 py-0.5 font-mono font-bold ${
                      fc.status === "HIGH"
                        ? "bg-emerald-100 text-emerald-800"
                        : fc.status === "MEDIUM"
                        ? "bg-amber-100 text-amber-800"
                        : "bg-rose-100 text-rose-800"
                    }`}
                  >
                    {fc.status === "MISSING" ? "0%" : `${fc.confidence}%`}
                  </span>
                </div>
              );
            })}
          </div>
        </details>
      )}
    </div>
  );
}

const PASSPORT_POLICY_STORAGE_KEY = "tamima_passport_validation_policy_v1";

function loadValidationPolicy(): PassportValidationPolicy {
  if (typeof window === "undefined") return DEFAULT_PASSPORT_VALIDATION_POLICY;
  try {
    const raw = window.localStorage.getItem(PASSPORT_POLICY_STORAGE_KEY);
    if (!raw) return DEFAULT_PASSPORT_VALIDATION_POLICY;
    const parsed = JSON.parse(raw) as Partial<PassportValidationPolicy>;
    return {
      minValidityMonths:
        typeof parsed.minValidityMonths === "number" &&
        Number.isFinite(parsed.minValidityMonths)
          ? Math.max(0, Math.min(36, parsed.minValidityMonths))
          : DEFAULT_PASSPORT_VALIDATION_POLICY.minValidityMonths,
      referenceDateIso: parsed.referenceDateIso || "",
      minOcrConfidence:
        typeof parsed.minOcrConfidence === "number" &&
        Number.isFinite(parsed.minOcrConfidence)
          ? parsed.minOcrConfidence
          : DEFAULT_PASSPORT_VALIDATION_POLICY.minOcrConfidence,
      visaProfileLabel:
        parsed.visaProfileLabel || DEFAULT_PASSPORT_VALIDATION_POLICY.visaProfileLabel,
    };
  } catch {
    return DEFAULT_PASSPORT_VALIDATION_POLICY;
  }
}

function validationStatusBadgeClasses(status: PassportValidationStatus): string {
  if (status === "Valid") return "border-emerald-300 bg-emerald-100 text-emerald-900";
  if (status === "Warning") return "border-amber-300 bg-amber-100 text-amber-900";
  if (status === "Manual Review Required") {
    return "border-violet-300 bg-violet-100 text-violet-900";
  }
  return "border-rose-300 bg-rose-100 text-rose-900";
}

function PassportValidationBadge({
  status,
  compact = false,
  title,
}: {
  status: PassportValidationStatus;
  compact?: boolean;
  title?: string;
}) {
  return (
    <span
      title={title}
      className={`inline-flex items-center gap-1 rounded-full border font-bold whitespace-nowrap ${
        compact ? "px-2 py-0.5 text-[9.5px]" : "px-2.5 py-0.5 text-[10px]"
      } ${validationStatusBadgeClasses(status)}`}
    >
      {status === "Valid" && <CheckCircle2 size={compact ? 10 : 11} />}
      {status === "Warning" && <AlertTriangle size={compact ? 10 : 11} />}
      {status === "Manual Review Required" && <AlertTriangle size={compact ? 10 : 11} />}
      {status === "Invalid" && <AlertCircle size={compact ? 10 : 11} />}
      {status}
    </span>
  );
}

function PassportValidationPanel({
  validation,
  policy,
  onPolicyChange,
}: {
  validation: PassportValidationResult;
  policy: PassportValidationPolicy;
  onPolicyChange: (next: PassportValidationPolicy) => void;
}) {
  const wrapTone =
    validation.status === "Valid"
      ? "border-emerald-200 bg-emerald-50/65"
      : validation.status === "Warning"
      ? "border-amber-200 bg-amber-50/70"
      : validation.status === "Manual Review Required"
      ? "border-violet-200 bg-violet-50/70"
      : "border-rose-300 bg-rose-50/75";

  const flaggedChecks = validation.checks.filter((c) => c.severity !== "pass");
  const matchedPreset =
    PASSPORT_VISA_VALIDITY_PRESETS.find(
      (p) => p.id !== "custom" && p.minValidityMonths === policy.minValidityMonths
    )?.id || "custom";

  return (
    <div className={`space-y-2 rounded-xl border p-2.5 text-[10.5px] ${wrapTone}`}>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-1.5">
          <ShieldCheck size={14} className="text-[#0F172A]" />
          <span className="font-black text-[#0F172A]">
            Hasil Validasi Paspor:
          </span>
          <PassportValidationBadge status={validation.status} />
        </div>
        <div className="flex flex-wrap items-center gap-1.5 font-mono text-[10px] text-slate-700">
          <span>
            Rujukan: <strong>{validation.referenceDateIso}</strong>
          </span>
          {validation.remainingDays !== null && (
            <span className="rounded bg-white/80 px-1.5 py-0.5 font-bold">
              {validation.remainingDays < 0
                ? `Expired ${Math.abs(validation.remainingDays)} hr`
                : `Sisa ${validation.remainingMonthsApprox} bln (${validation.remainingDays} hr)`}
            </span>
          )}
        </div>
      </div>

      <div className="font-semibold text-slate-800 leading-snug">
        {validation.summary}
      </div>

      {/* Configurable Visa Validity Requirement */}
      <div className="grid grid-cols-1 gap-1.5 rounded-lg border border-slate-200/80 bg-white/85 p-2 sm:grid-cols-3">
        <label className="space-y-0.5">
          <span className="block text-[9.5px] font-bold text-slate-600">
            Profil Syarat Visa
          </span>
          <select
            value={matchedPreset}
            onChange={(e) => {
              const found = PASSPORT_VISA_VALIDITY_PRESETS.find(
                (p) => p.id === e.target.value
              );
              if (found && found.id !== "custom") {
                onPolicyChange({
                  ...policy,
                  minValidityMonths: found.minValidityMonths,
                  visaProfileLabel: found.label,
                });
              }
            }}
            className="w-full rounded border border-slate-300 bg-white px-2 py-1 text-[10px] font-semibold text-slate-800"
          >
            {PASSPORT_VISA_VALIDITY_PRESETS.map((p) => (
              <option key={p.id} value={p.id}>
                {p.label}
              </option>
            ))}
          </select>
        </label>

        <label className="space-y-0.5">
          <span className="block text-[9.5px] font-bold text-slate-600">
            Min. Berlaku (Bulan)
          </span>
          <input
            type="number"
            min={0}
            max={36}
            value={policy.minValidityMonths}
            onChange={(e) => {
              const n = Math.max(0, Math.min(36, Number(e.target.value) || 0));
              onPolicyChange({
                ...policy,
                minValidityMonths: n,
                visaProfileLabel: `Kustom (${n} Bulan)`,
              });
            }}
            className="w-full rounded border border-slate-300 bg-white px-2 py-1 font-mono text-[10px] font-bold text-slate-800"
          />
        </label>

        <label className="space-y-0.5">
          <span className="block text-[9.5px] font-bold text-slate-600">
            Tgl Rujukan / Berangkat
          </span>
          <input
            type="date"
            value={policy.referenceDateIso || ""}
            onChange={(e) =>
              onPolicyChange({
                ...policy,
                referenceDateIso: e.target.value,
              })
            }
            className="w-full rounded border border-slate-300 bg-white px-2 py-1 font-mono text-[10px] text-slate-800"
          />
        </label>
      </div>

      {/* Issue Highlights */}
      {flaggedChecks.length > 0 && (
        <div className="space-y-1">
          {flaggedChecks.map((chk) => (
            <div
              key={`${chk.id}-${chk.message}`}
              className={`rounded-md border px-2 py-1 text-[10px] leading-snug ${
                chk.severity === "error"
                  ? "border-rose-200 bg-white text-rose-900"
                  : chk.severity === "review"
                  ? "border-violet-200 bg-white text-violet-900"
                  : "border-amber-200 bg-white text-amber-900"
              }`}
            >
              <strong className="uppercase">
                [{chk.severity === "error" ? "INVALID" : chk.severity === "review" ? "REVIEW" : "WARNING"} · {chk.label}]
              </strong>{" "}
              {chk.message}
            </div>
          ))}
        </div>
      )}

      {/* Full Rule Audit */}
      <details className="rounded-lg border border-slate-200/80 bg-white/90">
        <summary className="cursor-pointer px-2.5 py-1 text-[10px] font-bold text-slate-700 hover:bg-slate-50">
          Rincian Aturan Validasi ({validation.checks.length - flaggedChecks.length}/{validation.checks.length} Lolos)
        </summary>
        <div className="divide-y divide-slate-100 border-t border-slate-100">
          {validation.checks.map((chk, i) => (
            <div
              key={`${chk.id}-${i}`}
              className="flex items-start justify-between gap-2 px-2.5 py-1 text-[9.5px]"
            >
              <div>
                <div className="font-bold text-slate-800">{chk.label}</div>
                <div className="text-slate-600">{chk.message}</div>
              </div>
              <span
                className={`shrink-0 rounded px-1.5 py-0.5 font-bold uppercase ${
                  chk.severity === "pass"
                    ? "bg-emerald-100 text-emerald-800"
                    : chk.severity === "warning"
                    ? "bg-amber-100 text-amber-800"
                    : chk.severity === "review"
                    ? "bg-violet-100 text-violet-800"
                    : "bg-rose-100 text-rose-800"
                }`}
              >
                {chk.severity}
              </span>
            </div>
          ))}
        </div>
      </details>
    </div>
  );
}

function MrzCheckSummaryStrip({
  mrzValid,
  checks,
}: {
  mrzValid: boolean | null;
  checks?: PassportMrzChecks;
}) {
  if (mrzValid === null && !checks) return null;
  const items: Array<{ label: string; ok: boolean | null | undefined }> = [
    { label: "No. Paspor", ok: checks?.passportNoOk },
    { label: "Tgl Lahir", ok: checks?.dobOk },
    { label: "Habis Berlaku", ok: checks?.expiryOk },
    ...(checks?.personalNoOk !== undefined
      ? [{ label: "Opsional/NIK", ok: checks.personalNoOk }]
      : []),
    { label: "Composite", ok: checks?.compositeOk },
  ];
  return (
    <div
      className={`flex flex-wrap items-center justify-between gap-2 rounded-lg border px-2.5 py-1.5 text-[10.5px] ${
        mrzValid === true
          ? "border-emerald-200 bg-emerald-50/70 text-emerald-900"
          : mrzValid === false
          ? "border-amber-300 bg-amber-50/80 text-amber-900"
          : "border-slate-200 bg-slate-50 text-slate-600"
      }`}
    >
      <span className="font-bold">
        {mrzValid === true
          ? "MRZ Valid"
          : mrzValid === false
          ? "Perlu Cek Manual"
          : "Manual"}
      </span>
      {checks && (
        <div className="flex flex-wrap items-center gap-1.5 font-mono text-[9.5px]">
          {items.map((it) => (
            <span
              key={it.label}
              className={`rounded px-1.5 py-0.5 font-bold ${
                it.ok === true
                  ? "bg-emerald-100 text-emerald-800"
                  : it.ok === false
                  ? "bg-amber-200/80 text-amber-900"
                  : "bg-slate-200/70 text-slate-600"
              }`}
            >
              {it.label}: {it.ok === true ? "OK" : it.ok === false ? "CEK" : "—"}
            </span>
          ))}
        </div>
      )}
    </div>
  );
}

function MrzTd3BreakdownTable({
  line1,
  line2,
}: {
  line1: string;
  line2: string;
}) {
  const breakdown = useMemo(
    () => (line1 && line2 ? describeMrzTd3Breakdown(line1, line2) : null),
    [line1, line2]
  );
  if (!breakdown) return null;

  return (
    <details
      open
      className="overflow-hidden rounded-xl border border-slate-200 bg-white"
    >
      <summary className="flex cursor-pointer list-none items-center justify-between gap-2 bg-slate-900 px-3 py-2 text-[10.5px] font-bold text-white">
        <span>Teks MRZ Mentah &amp; Hasil Parsing Standar ICAO (TD3)</span>
        <span
          className={`rounded px-1.5 py-0.5 text-[9.5px] font-bold ${
            breakdown.mrzValid
              ? "bg-emerald-500/20 text-emerald-300"
              : "bg-amber-500/25 text-amber-300"
          }`}
        >
          {breakdown.mrzValid ? "MRZ VALID ✓" : "PERLU CEK MANUAL"}
        </span>
      </summary>
      <div className="space-y-2 p-2.5">
        <div className="rounded-lg bg-slate-950 px-2.5 py-2 font-mono text-[10px] leading-relaxed text-emerald-300 overflow-x-auto">
          <div className="mb-0.5 text-[9px] uppercase tracking-wider text-slate-400">
            Teks MRZ Mentah (2 Baris · 44 Karakter)
          </div>
          <div className="whitespace-pre">{breakdown.line1}</div>
          <div className="whitespace-pre">{breakdown.line2}</div>
        </div>
        <div className="overflow-x-auto rounded-lg border border-slate-200">
          <table className="w-full text-left text-[10px]">
            <thead className="bg-slate-50 text-[9.5px] font-bold uppercase tracking-wide text-slate-500">
              <tr>
                <th className="px-2 py-1.5">Kolom</th>
                <th className="px-2 py-1.5">Hasil Ekstraksi</th>
                <th className="px-2 py-1.5">Keterangan / Validasi</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {breakdown.rows.map((row) => (
                <tr key={row.label} className="hover:bg-slate-50/70">
                  <td className="px-2 py-1 font-semibold text-slate-600 whitespace-nowrap">
                    {row.label}
                  </td>
                  <td className="px-2 py-1 font-mono font-bold text-[#0F172A] break-all">
                    {row.value}
                  </td>
                  <td className="px-2 py-1">
                    <span
                      className={
                        row.valid === true
                          ? "font-semibold text-emerald-700"
                          : row.valid === false
                          ? "font-semibold text-amber-700"
                          : "text-slate-500"
                      }
                    >
                      {row.note}
                    </span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </details>
  );
}

function kindBadgeClasses(kind: PassportPageKind): string {
  if (kind === "IDENTITAS") return "bg-blue-100 text-blue-800 border-blue-200";
  if (kind === "ENDORSEMENT") return "bg-amber-100 text-amber-800 border-amber-200";
  return "bg-slate-100 text-slate-600 border-slate-200";
}

function kindLabel(kind: PassportPageKind): string {
  if (kind === "IDENTITAS") return "Identitas (Hal. 2–3)";
  if (kind === "ENDORSEMENT") return "Endorsement (Hal. 4–5)";
  return "Halaman Lain";
}

/* ============================================================================
   INTERACTIVE HTML5 CANVAS PHOTO CROPPER
   ============================================================================ */

function qualityStatusBadgeClasses(status: PassportQualityStatus): string {
  if (status === "Good") return "bg-emerald-100 text-emerald-800 border-emerald-300";
  if (status === "Warning") return "bg-amber-100 text-amber-800 border-amber-300";
  if (status === "Manual Review") return "bg-violet-100 text-violet-800 border-violet-300";
  return "bg-rose-100 text-rose-800 border-rose-300";
}

function qualityStatusShortLabel(status: PassportQualityStatus): string {
  if (status === "Manual Review") return "Review";
  return status;
}

function PassportQualityBanner({
  report,
  busy,
  cornerMode,
  onToggleCornerMode,
  onAutoRotate,
  onApplyPerspective,
  onApplyAllAiSuggestions,
  onRecheck,
}: {
  report: PassportImageQualityReport | null | undefined;
  busy: boolean;
  cornerMode: boolean;
  onToggleCornerMode: () => void;
  onAutoRotate: (deg: 90 | 180 | 270) => void;
  onApplyPerspective: () => void;
  onApplyAllAiSuggestions: () => void;
  onRecheck: () => void;
}) {
  if (!report) {
    return (
      <div className="flex items-center justify-between gap-2 rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-[11px] text-slate-600">
        <span>Kualitas gambar belum dianalisis.</span>
        <button
          type="button"
          disabled={busy}
          onClick={onRecheck}
          className="inline-flex items-center gap-1 rounded border border-slate-300 bg-white px-2 py-1 text-[10.5px] font-bold text-slate-700 hover:bg-slate-100 disabled:opacity-50"
        >
          {busy ? <Loader2 size={11} className="animate-spin" /> : <RefreshCw size={11} />}
          Cek Kualitas
        </button>
      </div>
    );
  }

  const wrapTone =
    report.status === "Good"
      ? "border-emerald-200 bg-emerald-50/70"
      : report.status === "Warning"
      ? "border-amber-200 bg-amber-50/75"
      : report.status === "Manual Review"
      ? "border-violet-200 bg-violet-50/75"
      : "border-rose-200 bg-rose-50/80";

  return (
    <div className={`rounded-xl border p-2.5 space-y-2 ${wrapTone}`}>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-1.5">
          {report.status === "Good" ? (
            <CheckCircle2 size={14} className="text-emerald-700" />
          ) : report.status === "Failed" ? (
            <AlertCircle size={14} className="text-rose-700" />
          ) : (
            <AlertTriangle
              size={14}
              className={
                report.status === "Manual Review" ? "text-violet-700" : "text-amber-700"
              }
            />
          )}
          <span className="text-[11px] font-black text-[#0F172A]">
            Kualitas Gambar (Pra-OCR):
          </span>
          <span
            className={`rounded border px-2 py-0.5 text-[10px] font-black ${qualityStatusBadgeClasses(
              report.status
            )}`}
          >
            {report.status}
          </span>
          <span className="font-mono text-[10.5px] font-bold text-slate-700">
            Skor {report.score}/100
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-1">
          {report.suggestedRotateDeg !== 0 && (
            <button
              type="button"
              disabled={busy}
              onClick={() => onAutoRotate(report.suggestedRotateDeg as 90 | 180 | 270)}
              className="inline-flex items-center gap-1 rounded-md bg-[#F97316] px-2 py-1 text-[10px] font-bold text-white hover:bg-[#ea580c] disabled:opacity-50"
            >
              <RotateCw size={11} /> Auto-Rotasi {report.suggestedRotateDeg}°
            </button>
          )}
          <button
            type="button"
            disabled={busy}
            onClick={onToggleCornerMode}
            className={`inline-flex items-center gap-1 rounded-md border px-2 py-1 text-[10px] font-bold transition disabled:opacity-50 ${
              cornerMode
                ? "border-sky-600 bg-sky-600 text-white"
                : "border-slate-300 bg-white text-slate-700 hover:bg-slate-50"
            }`}
          >
            <Maximize2 size={11} /> {cornerMode ? "Selesai Sudut" : "Atur 4 Sudut"}
          </button>
          <button
            type="button"
            disabled={busy}
            onClick={onApplyAllAiSuggestions}
            className="inline-flex items-center gap-1.5 rounded-md bg-[#0F172A] px-2.5 py-1 text-[10.5px] font-black text-white hover:bg-slate-800 disabled:opacity-50 shadow-sm"
            title="Terapkan seluruh saran AI (Rotasi, Koreksi Perspektif, dan Optimalisasi Sudut) secara otomatis"
          >
            {busy ? <Loader2 size={11} className="animate-spin" /> : <Sparkles size={11} className="text-[#F97316]" />}
            Terapkan Seluruh Saran AI
          </button>
          <button
            type="button"
            disabled={busy}
            onClick={onApplyPerspective}
            className="inline-flex items-center gap-1 rounded-md border border-sky-300 bg-sky-50 px-2 py-1 text-[10px] font-bold text-sky-900 hover:bg-sky-100 disabled:opacity-50"
            title="Luruskan gambar berdasarkan 4 sudut dokumen"
          >
            {busy ? <Loader2 size={11} className="animate-spin" /> : <Sparkles size={11} />}
            Koreksi Perspektif
          </button>
          <button
            type="button"
            disabled={busy}
            onClick={onRecheck}
            className="inline-flex items-center gap-1 rounded-md border border-slate-300 bg-white px-2 py-1 text-[10px] font-bold text-slate-700 hover:bg-slate-50 disabled:opacity-50"
          >
            <RefreshCw size={11} /> Cek Ulang
          </button>
        </div>
      </div>

      <div className="flex flex-wrap gap-1">
        {report.checks.map((c) => (
          <span
            key={c.key}
            title={c.detail}
            className={`rounded border px-1.5 py-0.5 text-[9.5px] font-semibold ${
              c.severity === "ok"
                ? "border-emerald-200 bg-emerald-100/70 text-emerald-800"
                : c.severity === "warn"
                ? "border-amber-200 bg-amber-100/80 text-amber-900"
                : "border-rose-200 bg-rose-100/80 text-rose-900"
            }`}
          >
            {c.label}: {c.value || (c.severity === "ok" ? "OK" : c.severity === "warn" ? "Cek" : "Gagal")}
          </span>
        ))}
      </div>

      {report.instructions.length > 0 && (
        <ul className="list-disc pl-4 space-y-0.5 text-[10.5px] leading-snug text-slate-800">
          {report.instructions.map((tip, idx) => (
            <li key={idx}>{tip}</li>
          ))}
        </ul>
      )}

      {report.status === "Failed" && (
        <div className="rounded-md bg-rose-100/90 px-2 py-1 text-[10px] font-bold text-rose-900">
          OCR otomatis ditahan sampai kualitas gambar diperbaiki. Anda tetap bisa klik{" "}
          <span className="underline">Baca Ulang OCR</span> jika ingin memaksa pembacaan.
        </div>
      )}
    </div>
  );
}

type CornerKey = "topLeft" | "topRight" | "bottomRight" | "bottomLeft";

function InteractivePassportCanvas({
  imageUrl,
  cropMode,
  cropRect,
  onCropRectChange,
  cornerMode = false,
  cornerQuad = null,
  onCornerQuadChange,
}: {
  imageUrl: string;
  cropMode: boolean;
  cropRect: PassportCropRect | null;
  onCropRectChange: (rect: PassportCropRect | null) => void;
  cornerMode?: boolean;
  cornerQuad?: DocumentQuad | null;
  onCornerQuadChange?: (quad: DocumentQuad) => void;
}) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const imgRef = useRef<HTMLImageElement | null>(null);
  const dragStartRef = useRef<{ x: number; y: number } | null>(null);
  const dragCornerRef = useRef<CornerKey | null>(null);
  const [imgVersion, setImgVersion] = useState(0);

  useEffect(() => {
    let active = true;
    imgRef.current = null;
    if (!imageUrl) return;
    loadImageFromDataUrl(imageUrl)
      .then((img) => {
        if (!active) return;
        imgRef.current = img;
        setImgVersion((v) => v + 1);
      })
      .catch(() => {
        if (!active) return;
        imgRef.current = null;
      });
    return () => {
      active = false;
    };
  }, [imageUrl]);

  const drawCanvas = useCallback(() => {
    const canvas = canvasRef.current;
    const img = imgRef.current;
    if (!canvas || !img) return;
    const maxW = 900;
    const maxH = 620;
    const natW = img.naturalWidth || 1;
    const natH = img.naturalHeight || 1;
    // Auto-zoom small passport images (up to 3x) so they fit the media frame cleanly
    // and the auto-crop rectangle aligns tightly over the face portrait.
    const ratio = Math.min(maxW / natW, maxH / natH, 3);
    const drawW = Math.max(160, Math.round(natW * ratio));
    const drawH = Math.max(120, Math.round(natH * ratio));
    if (canvas.width !== drawW || canvas.height !== drawH) {
      canvas.width = drawW;
      canvas.height = drawH;
    }
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    ctx.clearRect(0, 0, drawW, drawH);
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = "high";
    ctx.drawImage(img, 0, 0, drawW, drawH);

    if (cornerQuad) {
      const showSubtle =
        cornerMode || cornerQuad.hasOuterBackground || !cornerQuad.allDetected;
      if (showSubtle) {
        const pts: Array<{ key: CornerKey; label: string; x: number; y: number }> = [
          { key: "topLeft", label: "TL", x: cornerQuad.topLeft.x * drawW, y: cornerQuad.topLeft.y * drawH },
          { key: "topRight", label: "TR", x: cornerQuad.topRight.x * drawW, y: cornerQuad.topRight.y * drawH },
          { key: "bottomRight", label: "BR", x: cornerQuad.bottomRight.x * drawW, y: cornerQuad.bottomRight.y * drawH },
          { key: "bottomLeft", label: "BL", x: cornerQuad.bottomLeft.x * drawW, y: cornerQuad.bottomLeft.y * drawH },
        ];
        ctx.save();
        ctx.beginPath();
        ctx.moveTo(pts[0].x, pts[0].y);
        for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i].x, pts[i].y);
        ctx.closePath();
        ctx.strokeStyle = cornerMode
          ? "#0EA5E9"
          : cornerQuad.allDetected
          ? "#10B981"
          : "#F43F5E";
        ctx.lineWidth = cornerMode ? 2.5 : 2;
        ctx.setLineDash(cornerMode ? [] : [8, 5]);
        ctx.stroke();
        ctx.setLineDash([]);
        if (cornerMode) {
          ctx.fillStyle = "rgba(14, 165, 233, 0.12)";
          ctx.fill();
          for (const p of pts) {
            ctx.beginPath();
            ctx.arc(p.x, p.y, 11, 0, Math.PI * 2);
            ctx.fillStyle = "#0EA5E9";
            ctx.fill();
            ctx.lineWidth = 2.5;
            ctx.strokeStyle = "#FFFFFF";
            ctx.stroke();
            ctx.fillStyle = "#FFFFFF";
            ctx.font = "bold 8.5px sans-serif";
            ctx.textAlign = "center";
            ctx.textBaseline = "middle";
            ctx.fillText(p.label, p.x, p.y);
          }
        }
        ctx.restore();
      }
    }

    if (!cornerMode && cropRect && cropRect.w > 0.01 && cropRect.h > 0.01) {
      const rx = cropRect.x * drawW;
      const ry = cropRect.y * drawH;
      const rw = cropRect.w * drawW;
      const rh = cropRect.h * drawH;

      // Darken outer region
      ctx.save();
      ctx.fillStyle = "rgba(15, 23, 42, 0.52)";
      ctx.fillRect(0, 0, drawW, ry);
      ctx.fillRect(0, ry + rh, drawW, drawH - (ry + rh));
      ctx.fillRect(0, ry, rx, rh);
      ctx.fillRect(rx + rw, ry, drawW - (rx + rw), rh);

      // Selection border & corner markers
      ctx.strokeStyle = "#F97316";
      ctx.lineWidth = 2.5;
      ctx.setLineDash([6, 4]);
      ctx.strokeRect(rx, ry, rw, rh);
      ctx.setLineDash([]);

      // Solid corners
      const corner = Math.min(16, rw * 0.25, rh * 0.25);
      ctx.strokeStyle = "#FFFFFF";
      ctx.lineWidth = 3;
      const drawCorner = (x: number, y: number, dx: number, dy: number) => {
        ctx.beginPath();
        ctx.moveTo(x + dx * corner, y);
        ctx.lineTo(x, y);
        ctx.lineTo(x, y + dy * corner);
        ctx.stroke();
      };
      drawCorner(rx, ry, 1, 1);
      drawCorner(rx + rw, ry, -1, 1);
      drawCorner(rx, ry + rh, 1, -1);
      drawCorner(rx + rw, ry + rh, -1, -1);
      ctx.restore();
    }
  }, [cornerMode, cornerQuad, cropRect]);

  useEffect(() => {
    drawCanvas();
  }, [drawCanvas, imgVersion]);

  const getNormalizedPoint = (clientX: number, clientY: number) => {
    const canvas = canvasRef.current;
    if (!canvas) return null;
    const rect = canvas.getBoundingClientRect();
    if (!rect.width || !rect.height) return null;
    return {
      x: Math.max(0, Math.min(1, (clientX - rect.left) / rect.width)),
      y: Math.max(0, Math.min(1, (clientY - rect.top) / rect.height)),
    };
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const pt = getNormalizedPoint(e.clientX, e.clientY);
    if (!pt) return;

    if (cornerMode && cornerQuad && onCornerQuadChange) {
      const keys: CornerKey[] = ["topLeft", "topRight", "bottomRight", "bottomLeft"];
      let nearest: CornerKey | null = null;
      let bestDist = 0.09;
      for (const k of keys) {
        const d = Math.hypot(cornerQuad[k].x - pt.x, cornerQuad[k].y - pt.y);
        if (d < bestDist) {
          bestDist = d;
          nearest = k;
        }
      }
      if (nearest) {
        e.currentTarget.setPointerCapture(e.pointerId);
        dragCornerRef.current = nearest;
        onCornerQuadChange({
          ...cornerQuad,
          [nearest]: pt,
          touchesBorder: false,
          allDetected: true,
        });
      }
      return;
    }

    if (!cropMode) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    dragStartRef.current = pt;
    onCropRectChange({ x: pt.x, y: pt.y, w: 0, h: 0 });
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const pt = getNormalizedPoint(e.clientX, e.clientY);
    if (!pt) return;

    if (cornerMode && dragCornerRef.current && cornerQuad && onCornerQuadChange) {
      const key = dragCornerRef.current;
      onCornerQuadChange({
        ...cornerQuad,
        [key]: pt,
      });
      return;
    }

    if (!cropMode || !dragStartRef.current) return;
    const start = dragStartRef.current;
    onCropRectChange({
      x: Math.min(start.x, pt.x),
      y: Math.min(start.y, pt.y),
      w: Math.abs(pt.x - start.x),
      h: Math.abs(pt.y - start.y),
    });
  };

  const handlePointerUp = () => {
    dragStartRef.current = null;
    dragCornerRef.current = null;
  };

  return (
    <div className="relative flex min-h-[280px] items-center justify-center overflow-hidden rounded-xl border border-slate-200 bg-slate-950/95 p-2">
      <canvas
        ref={canvasRef}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
        onPointerCancel={handlePointerUp}
        className={`max-h-[460px] w-auto max-w-full rounded-lg shadow-lg touch-none ${
          cornerMode ? "cursor-move" : cropMode ? "cursor-crosshair" : "cursor-default"
        }`}
      />
      {cornerMode ? (
        <div className="pointer-events-none absolute left-3 top-3 rounded-lg bg-sky-950/90 px-2.5 py-1 text-[11px] font-semibold text-sky-200 shadow">
          Seret 4 titik biru (TL, TR, BR, BL) ke sudut paspor lalu klik Koreksi Perspektif
        </div>
      ) : (
        cropMode && (
          <div className="pointer-events-none absolute left-3 top-3 rounded-lg bg-slate-900/85 px-2.5 py-1 text-[11px] font-semibold text-orange-300 shadow">
            Drag kotak langsung di atas pas foto wajah pada paspor
          </div>
        )
      )}
    </div>
  );
}

/* ============================================================================
   PHASE 5 UI COMPONENTS: CAMERA CAPTURE, WORKFLOW STEPPER, OCR & EXPIRY ALERTS
   ============================================================================ */

function CameraCaptureModal({
  open,
  onClose,
  onCaptureFile,
  onOpenFallbackCapture,
}: {
  open: boolean;
  onClose: () => void;
  onCaptureFile: (file: File) => void;
  onOpenFallbackCapture: () => void;
}) {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const [facingMode, setFacingMode] = useState<"environment" | "user">("environment");
  const [cameraError, setCameraError] = useState<string>("");
  const [starting, setStarting] = useState(false);
  const [capturedUrl, setCapturedUrl] = useState<string | null>(null);
  const [capturedFile, setCapturedFile] = useState<File | null>(null);

  const stopStream = useCallback(() => {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    }
    if (videoRef.current) {
      videoRef.current.srcObject = null;
    }
  }, []);

  useEffect(() => {
    if (!open) {
      stopStream();
      setCapturedUrl(null);
      setCapturedFile(null);
      setCameraError("");
      return;
    }

    if (capturedUrl) return;

    let cancelled = false;
    setStarting(true);
    setCameraError("");

    const startCamera = async () => {
      if (
        typeof navigator === "undefined" ||
        !navigator.mediaDevices ||
        !navigator.mediaDevices.getUserMedia
      ) {
        if (!cancelled) {
          setCameraError(
            "Browser atau konteks halaman saat ini belum mendukung akses kamera langsung. Gunakan tombol kamera perangkat di bawah."
          );
          setStarting(false);
        }
        return;
      }

      try {
        stopStream();
        const stream = await navigator.mediaDevices.getUserMedia({
          video: {
            facingMode: { ideal: facingMode },
            width: { ideal: 1920 },
            height: { ideal: 1080 },
          },
          audio: false,
        });
        if (cancelled) {
          stream.getTracks().forEach((t) => t.stop());
          return;
        }
        streamRef.current = stream;
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
          await videoRef.current.play().catch(() => undefined);
        }
        setStarting(false);
      } catch (err) {
        if (cancelled) return;
        const msg =
          err instanceof Error && err.name === "NotAllowedError"
            ? "Izin kamera ditolak oleh browser. Izinkan akses kamera atau gunakan kamera perangkat."
            : "Kamera tidak terdeteksi atau sedang dipakai aplikasi lain.";
        setCameraError(msg);
        setStarting(false);
      }
    };

    void startCamera();

    return () => {
      cancelled = true;
      stopStream();
    };
  }, [open, facingMode, capturedUrl, stopStream]);

  if (!open) return null;

  const handleCaptureFrame = () => {
    const video = videoRef.current;
    if (!video || !video.videoWidth || !video.videoHeight) return;
    const canvas = document.createElement("canvas");
    canvas.width = video.videoWidth;
    canvas.height = video.videoHeight;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
    const dataUrl = canvas.toDataURL("image/jpeg", 0.94);
    canvas.toBlob(
      (blob) => {
        if (!blob) return;
        const stamp = new Date().toISOString().replace(/[:.]/g, "-").slice(0, 19);
        const file = new File([blob], `kamera-paspor-${stamp}.jpg`, {
          type: "image/jpeg",
        });
        stopStream();
        setCapturedUrl(dataUrl);
        setCapturedFile(file);
      },
      "image/jpeg",
      0.94
    );
  };

  return (
    <div
      className="fixed inset-0 z-[130] flex items-center justify-center bg-slate-950/75 p-3 sm:p-4 backdrop-blur-[1px]"
      onClick={() => {
        stopStream();
        onClose();
      }}
    >
      <div
        className="w-full max-w-2xl overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between bg-[#0F172A] px-4 py-3 text-white">
          <div className="flex items-center gap-2.5">
            <span className="inline-flex h-8 w-8 items-center justify-center rounded-lg bg-[#F97316] text-white">
              <Camera size={16} />
            </span>
            <div>
              <h3 className="text-sm font-black">Ambil Foto Paspor via Kamera</h3>
              <p className="text-[11px] text-slate-300">
                Posisikan seluruh halaman bio-data &amp; 2 baris MRZ di dalam bingkai.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => {
              stopStream();
              onClose();
            }}
            aria-label="Tutup kamera"
            className="rounded-lg p-1.5 text-slate-300 hover:bg-white/10 hover:text-white"
          >
            <X size={16} />
          </button>
        </div>

        <div className="space-y-3 p-4">
          <div className="relative flex min-h-[260px] sm:min-h-[340px] items-center justify-center overflow-hidden rounded-xl border border-slate-800 bg-slate-950">
            {capturedUrl ? (
              <img
                src={capturedUrl}
                alt="Hasil tangkapan kamera paspor"
                className="max-h-[420px] w-auto max-w-full object-contain"
              />
            ) : cameraError ? (
              <div className="max-w-md space-y-3 p-6 text-center text-slate-200">
                <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-rose-500/20 text-rose-300">
                  <CameraOff size={22} />
                </div>
                <div className="text-xs font-bold text-white">{cameraError}</div>
                <button
                  type="button"
                  onClick={() => {
                    stopStream();
                    onClose();
                    onOpenFallbackCapture();
                  }}
                  className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg bg-[#F97316] px-4 py-2 text-xs font-bold text-white hover:bg-[#ea580c]"
                >
                  <Camera size={14} /> Buka Kamera Perangkat (Fallback)
                </button>
              </div>
            ) : (
              <>
                <video
                  ref={videoRef}
                  autoPlay
                  playsInline
                  muted
                  className="max-h-[420px] w-full object-contain"
                />
                {starting && (
                  <div className="absolute inset-0 flex flex-col items-center justify-center gap-2 bg-slate-950/75 text-white">
                    <Loader2 size={24} className="animate-spin text-[#F97316]" />
                    <span className="text-xs font-semibold">Menyiapkan kamera...</span>
                  </div>
                )}
                {/* Passport Bio-data + Bottom MRZ Alignment Frame */}
                {!starting && (
                  <div className="pointer-events-none absolute inset-4 sm:inset-6 flex flex-col justify-between rounded-xl border-2 border-dashed border-orange-400/80">
                    <div className="flex items-center justify-between px-3 py-1.5 text-[10px] font-bold text-orange-200">
                      <span className="rounded bg-slate-950/75 px-2 py-0.5">
                        PASTIKAN 4 SUDUT HALAMAN TERLIHAT
                      </span>
                      <span className="rounded bg-slate-950/75 px-2 py-0.5">
                        HINDARI PANTULAN LAMPU
                      </span>
                    </div>
                    <div className="mx-3 mb-2 rounded border border-emerald-400/70 bg-emerald-950/45 py-1 text-center font-mono text-[10px] font-bold tracking-wider text-emerald-200">
                      ZONA MRZ (P&lt;IDN... 2 BARIS BAWAH)
                    </div>
                  </div>
                )}
              </>
            )}
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2">
            {!capturedUrl ? (
              <>
                <div className="flex flex-wrap items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() =>
                      setFacingMode((m) => (m === "environment" ? "user" : "environment"))
                    }
                    className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                  >
                    <RefreshCw size={13} />
                    {facingMode === "environment" ? "Kamera Belakang" : "Kamera Depan"}
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      stopStream();
                      onClose();
                      onOpenFallbackCapture();
                    }}
                    className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                  >
                    <Upload size={13} /> Kamera Native / Galeri
                  </button>
                </div>
                <button
                  type="button"
                  disabled={starting || Boolean(cameraError)}
                  onClick={handleCaptureFrame}
                  className="inline-flex min-h-[40px] items-center gap-1.5 rounded-lg bg-[#F97316] px-4 py-2 text-xs font-bold text-white hover:bg-[#ea580c] disabled:opacity-45"
                >
                  <Camera size={14} /> Ambil Foto
                </button>
              </>
            ) : (
              <>
                <button
                  type="button"
                  onClick={() => {
                    setCapturedUrl(null);
                    setCapturedFile(null);
                  }}
                  className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3.5 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                >
                  <RotateCcw size={13} /> Foto Ulang
                </button>
                <button
                  type="button"
                  disabled={!capturedFile}
                  onClick={() => {
                    if (!capturedFile) return;
                    const file = capturedFile;
                    stopStream();
                    onCaptureFile(file);
                    onClose();
                  }}
                  className="inline-flex min-h-[40px] items-center gap-1.5 rounded-lg bg-[#0F172A] px-4 py-2 text-xs font-bold text-white hover:bg-[#1e293b] disabled:opacity-50"
                >
                  <CheckCircle2 size={14} className="text-[#F97316]" /> Gunakan Foto Paspor Ini
                </button>
              </>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}

function PassportScanWorkflowBar({
  queueCount,
  selectedItem,
  validation,
  manuallyConfirmed,
  isSaved,
}: {
  queueCount: number;
  selectedItem: PassportQueueItem | null;
  validation: PassportValidationResult;
  manuallyConfirmed: boolean;
  isSaved: boolean;
}) {
  const qStatus = selectedItem?.qualityReport?.status;
  const ocrStatus = selectedItem?.ocrStatus;

  const steps: Array<{
    num: string;
    label: string;
    detail: string;
    tone: "done" | "active" | "warn" | "error" | "idle";
  }> = [
    {
      num: "1",
      label: "Upload / Kamera",
      detail: queueCount > 0 ? `${queueCount} halaman siap` : "Pilih file atau kamera",
      tone: queueCount > 0 ? "done" : "active",
    },
    {
      num: "2",
      label: "Kualitas & Crop",
      detail: !selectedItem
        ? "Menunggu gambar"
        : qStatus === "Good"
        ? `Good (${selectedItem.qualityReport?.score ?? 100}/100)`
        : qStatus === "Failed"
        ? "Gagal kualitas"
        : qStatus
        ? `${qStatus} (${selectedItem.qualityReport?.score ?? 0}/100)`
        : "Siap periksa",
      tone: !selectedItem
        ? "idle"
        : qStatus === "Good"
        ? "done"
        : qStatus === "Failed"
        ? "error"
        : qStatus
        ? "warn"
        : "active",
    },
    {
      num: "3",
      label: "OCR & MRZ",
      detail: !selectedItem
        ? "Menunggu proses"
        : ocrStatus === "PROCESSING"
        ? `Memproses ${selectedItem.ocrProgress}%`
        : ocrStatus === "DONE"
        ? selectedItem.parsed?.mrzValid
          ? "MRZ Verified"
          : "OCR Selesai"
        : ocrStatus === "ERROR"
        ? "OCR Error"
        : "Siap OCR",
      tone: !selectedItem
        ? "idle"
        : ocrStatus === "PROCESSING"
        ? "active"
        : ocrStatus === "ERROR"
        ? "error"
        : ocrStatus === "DONE"
        ? selectedItem.parsed?.mrzValid
          ? "done"
          : "warn"
        : "idle",
    },
    {
      num: "4",
      label: "Validasi Paspor",
      detail: validation.status,
      tone:
        validation.status === "Valid"
          ? "done"
          : validation.status === "Invalid"
          ? "error"
          : "warn",
    },
    {
      num: "5",
      label: "Konfirmasi & Simpan",
      detail: manuallyConfirmed
        ? isSaved
          ? "Tersimpan & Confirmed"
          : "Siap Simpan"
        : "Menunggu Review",
      tone: manuallyConfirmed && isSaved ? "done" : manuallyConfirmed ? "active" : "idle",
    },
  ];

  const toneCls = (tone: "done" | "active" | "warn" | "error" | "idle") => {
    if (tone === "done") return "border-emerald-200 bg-emerald-50/70 text-emerald-950";
    if (tone === "active") return "border-[#F97316] bg-orange-50/75 text-[#0F172A]";
    if (tone === "warn") return "border-amber-200 bg-amber-50/70 text-amber-950";
    if (tone === "error") return "border-rose-200 bg-rose-50/75 text-rose-950";
    return "border-slate-200 bg-white text-slate-600";
  };

  const badgeCls = (tone: "done" | "active" | "warn" | "error" | "idle") => {
    if (tone === "done") return "bg-emerald-600 text-white";
    if (tone === "active") return "bg-[#F97316] text-white";
    if (tone === "warn") return "bg-amber-600 text-white";
    if (tone === "error") return "bg-rose-600 text-white";
    return "bg-[#0F172A] text-white";
  };

  return (
    <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-5">
      {steps.map((s) => (
        <div
          key={s.num}
          className={`flex items-center gap-2 rounded-xl border px-2.5 py-2 transition ${toneCls(
            s.tone
          )}`}
        >
          <span
            className={`inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-full font-mono text-[10px] font-black tabular-nums ${badgeCls(
              s.tone
            )}`}
          >
            {s.tone === "done" ? "✓" : s.num}
          </span>
          <div className="min-w-0">
            <div className="truncate text-[10.5px] font-black leading-tight">{s.label}</div>
            <div className="truncate text-[9.5px] font-medium opacity-80">{s.detail}</div>
          </div>
        </div>
      ))}
    </div>
  );
}

function PassportOcrStatusBanner({
  item,
  scanningAll,
}: {
  item: PassportQueueItem | null;
  scanningAll: boolean;
}) {
  if (!item) return null;
  const isProcessing = item.ocrStatus === "PROCESSING" || scanningAll;
  const isError = item.ocrStatus === "ERROR";
  if (!isProcessing && !isError) return null;

  if (isError && !isProcessing) {
    return (
      <div className="flex items-start gap-2 rounded-xl border border-rose-300 bg-rose-50 px-3 py-2 text-[11px] text-rose-900">
        <AlertCircle size={14} className="mt-0.5 shrink-0 text-rose-600" />
        <div>
          <div className="font-black">Pembacaan OCR Gagal / Terhenti</div>
          <div className="text-[10.5px]">{item.ocrMessage}</div>
        </div>
      </div>
    );
  }

  const pct = Math.max(0, Math.min(100, item.ocrProgress || 0));
  return (
    <div className="space-y-1.5 rounded-xl border border-[#F97316]/40 bg-orange-50/75 px-3 py-2.5">
      <div className="flex items-center justify-between gap-2 text-[11px]">
        <div className="flex items-center gap-1.5 font-black text-[#0F172A]">
          <Loader2 size={14} className="animate-spin text-[#F97316]" />
          <span>Sedang Memproses OCR &amp; Deteksi MRZ TD3...</span>
        </div>
        <span className="font-mono text-[11px] font-black text-[#F97316] tabular-nums">
          {pct}%
        </span>
      </div>
      <div className="h-2 w-full overflow-hidden rounded-full bg-slate-200">
        <div
          className="h-full rounded-full bg-[#F97316] transition-all duration-200"
          style={{ width: `${Math.max(8, pct)}%` }}
        />
      </div>
      <div className="text-[10px] font-medium text-slate-600">
        {item.ocrMessage || "Menganalisis teks halaman bio-data dan baris MRZ..."}
      </div>
    </div>
  );
}

function PassportExpiryWarningBanner({
  expiryDate,
  validation,
  policy,
}: {
  expiryDate: string;
  validation: PassportValidationResult;
  policy: PassportValidationPolicy;
}) {
  const expiredCheck = validation.checks.find(
    (c) => c.id === "expired_passport" && c.severity === "error"
  );
  const lowValidityCheck = validation.checks.find(
    (c) => c.id === "validity_below_minimum" && c.severity === "warning"
  );

  if (!expiredCheck && !lowValidityCheck) return null;

  const isExpired = Boolean(expiredCheck);
  return (
    <div
      role="alert"
      className={`flex items-start gap-2.5 rounded-xl border px-3 py-2.5 text-[11px] ${
        isExpired
          ? "border-rose-300 bg-rose-50 text-rose-950"
          : "border-amber-300 bg-amber-50 text-amber-950"
      }`}
    >
      {isExpired ? (
        <AlertCircle size={16} className="mt-0.5 shrink-0 text-rose-700" />
      ) : (
        <AlertTriangle size={16} className="mt-0.5 shrink-0 text-amber-700" />
      )}
      <div className="min-w-0 flex-1 space-y-0.5">
        <div className="flex flex-wrap items-center justify-between gap-1">
          <span className="font-black uppercase tracking-wide">
            {isExpired
              ? "Peringatan: Paspor Sudah Kedaluwarsa (Expired)"
              : `Peringatan: Masa Berlaku Paspor < ${policy.minValidityMonths} Bulan`}
          </span>
          {expiryDate && (
            <span className="rounded bg-white/85 px-1.5 py-0.5 font-mono text-[10px] font-bold tabular-nums">
              Exp: {expiryDate}
            </span>
          )}
        </div>
        <p className="text-[10.5px] leading-snug">
          {isExpired ? expiredCheck?.message : lowValidityCheck?.message}
        </p>
      </div>
    </div>
  );
}

function ExtractedPassportPreviewStrip({ draft }: { draft: PassportFormDraft }) {
  const hasAny =
    Boolean(draft.passportNumber) ||
    Boolean(draft.fullName) ||
    Boolean(draft.dateOfBirth) ||
    Boolean(draft.expiryDate);
  if (!hasAny) return null;

  const cells: Array<{ label: string; value: string; mono?: boolean }> = [
    { label: "No. Paspor", value: draft.passportNumber || "—", mono: true },
    { label: "Nama Lengkap", value: draft.fullName || "—" },
    {
      label: "WN / JK",
      value: `${draft.nationality || "—"} · ${draft.gender || "—"}`,
      mono: true,
    },
    { label: "Tgl Lahir", value: draft.dateOfBirth || "—", mono: true },
    { label: "Tgl Terbit", value: draft.issueDate || "—", mono: true },
    { label: "Habis Berlaku", value: draft.expiryDate || "—", mono: true },
  ];

  return (
    <div className="rounded-xl border border-slate-200 bg-slate-50/75 p-2.5">
      <div className="mb-1.5 flex items-center justify-between gap-2 text-[10px] font-black uppercase tracking-wider text-[#0F172A]">
        <span>Pratinjau Data Terekstrak (Bio-Data Summary)</span>
        <span className="font-mono text-[9.5px] font-bold text-slate-500">
          {draft.passportType || "P"} · {draft.issuingOffice || "Kanim —"}
        </span>
      </div>
      <div className="grid grid-cols-2 gap-1.5 sm:grid-cols-3">
        {cells.map((c) => (
          <div key={c.label} className="rounded-lg border border-slate-200/80 bg-white px-2 py-1">
            <div className="text-[9px] font-bold uppercase text-slate-500">{c.label}</div>
            <div
              className={`truncate text-[10.5px] font-bold text-[#0F172A] ${
                c.mono ? "font-mono tabular-nums" : ""
              }`}
              title={c.value}
            >
              {c.value}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

/* ============================================================================
   MAIN PASSPORT SCANNER & MANIFEST MODULE
   ============================================================================ */

export function PassportScannerModule({
  groups = [],
  bookings = [],
  passengers = [],
  onSyncRecordsToErp,
  onErpDataChanged,
  onToast,
}: PassportScannerModuleProps) {
  const [records, setRecords] = useState<PassportManifestRecord[]>(() =>
    loadPassportManifest()
  );
  const [queue, setQueue] = useState<PassportQueueItem[]>([]);
  const [selectedQueueId, setSelectedQueueId] = useState<string | null>(null);
  const [isDragging, setIsDragging] = useState(false);
  const [uploadErrors, setUploadErrors] = useState<string[]>([]);
  const [importingFiles, setImportingFiles] = useState(false);
  const [importStatusText, setImportStatusText] = useState("");
  const [cameraModalOpen, setCameraModalOpen] = useState(false);
  const [compression, setCompression] = useState<CompressionSettings>(
    PASSPORT_DEFAULT_COMPRESSION
  );
  const [compressingAll, setCompressingAll] = useState(false);
  const [cropMode, setCropMode] = useState(true);
  const [cornerMode, setCornerMode] = useState(false);
  const [qualityBusy, setQualityBusy] = useState(false);
  const [liveCropPreview, setLiveCropPreview] = useState<string | null>(null);
  const [scanningAll, setScanningAll] = useState(false);
  const [autoScanOnUpload, setAutoScanOnUpload] = useState(true);
  const [autoCropBusy, setAutoCropBusy] = useState(false);
  const [formDraft, setFormDraft] = useState<PassportFormDraft>(() => {
    const existing = loadPassportManifest().find(
      (r) => r.passportNumber.toUpperCase() === PRELOADED_PASSPORT_RECORD.passportNumber
    );
    const draft = recordToFormDraft(existing || PRELOADED_PASSPORT_RECORD);
    if (!existing) draft.editingId = null;
    if (!draft.ocrBaseline) {
      draft.ocrBaseline = extractBaselineSnapshot(PRELOADED_PASSPORT_RECORD);
    }
    return draft;
  });
  const [mrzPasteInput, setMrzPasteInput] = useState(
    `${PRELOADED_PASSPORT_RECORD.mrzLine1}\n${PRELOADED_PASSPORT_RECORD.mrzLine2}`
  );
  const [zipBusy, setZipBusy] = useState(false);
  const [zipStatus, setZipStatus] = useState("");
  const [syncBusy, setSyncBusy] = useState(false);
  const [syncGroupId, setSyncGroupId] = useState<string>(
    groups[0] ? String(groups[0].id) : ""
  );
  const [syncBookingId, setSyncBookingId] = useState<string>(
    bookings[0] ? String(bookings[0].id) : ""
  );
  const [syncTargetPassengerId, setSyncTargetPassengerId] = useState<string>("");
  const [syncVisaId, setSyncVisaId] = useState<string>("");
  const [createVisaDraftIfMissing, setCreateVisaDraftIfMissing] = useState<boolean>(true);
  const [replaceMode, setReplaceMode] = useState<"AUTO" | "RESCAN_REPLACE">("AUTO");
  const [erpIntegrationError, setErpIntegrationError] = useState<string>("");
  const [showIntegrationArchive, setShowIntegrationArchive] = useState<boolean>(false);
  const [retentionBusy, setRetentionBusy] = useState<boolean>(false);
  const [intakeBusyId, setIntakeBusyId] = useState<number | null>(null);
  const [erpCtx, setErpCtx] = useState<{
    loaded: boolean;
    loading: boolean;
    actorRole: string;
    canViewRawPassportImages: boolean;
    retentionPolicyDays: number;
    passengers: ExistingErpPassengerRef[];
    groups: Array<{ id: number; groupCode: string; name: string; bookingId?: number | null }>;
    bookings: PassportScannerBookingRef[];
    visaApplications: ErpVisaApplicationRef[];
    passportVersions: ErpPassportVersionRef[];
    passportIntakes: ErpPassportIntakeRef[];
    auditLogs: ErpAuditLogRef[];
  }>({
    loaded: false,
    loading: false,
    actorRole: "viewer",
    canViewRawPassportImages: false,
    retentionPolicyDays: 90,
    passengers: [],
    groups: [],
    bookings: [],
    visaApplications: [],
    passportVersions: [],
    passportIntakes: [],
    auditLogs: [],
  });
  const [archivePreviewModal, setArchivePreviewModal] = useState<{
    title: string;
    subtitle: string;
    blobUrl: string | null;
    loading: boolean;
    error: string;
  } | null>(null);
  const [search, setSearch] = useState("");
  const [editingRecord, setEditingRecord] = useState<PassportManifestRecord | null>(
    null
  );
  const [showPrintModal, setShowPrintModal] = useState(false);
  const [confirmClearAll, setConfirmClearAll] = useState(false);
  const [confirmDeleteSelected, setConfirmDeleteSelected] = useState(false);
  const [saveStateLabel, setSaveStateLabel] = useState<string>("Tersimpan lokal");
  const [validationPolicy, setValidationPolicy] = useState<PassportValidationPolicy>(() =>
    loadValidationPolicy()
  );
  const manifestSel = useTableSelection<string>();

  const loadErpIntegrationContext = useCallback(async () => {
    setErpCtx((prev) => ({ ...prev, loading: true }));
    try {
      const res = await apiFetch("/api/umrah/passport-integration/context", {
        cache: "no-store",
      });
      if (!res.ok) {
        setErpCtx((prev) => ({ ...prev, loading: false }));
        return;
      }
      const json = (await res.json()) as {
        actorRole?: string;
        canViewRawPassportImages?: boolean;
        retentionPolicyDays?: number;
        passengers?: ExistingErpPassengerRef[];
        groups?: Array<{ id: number; groupCode: string; name: string; bookingId?: number | null }>;
        bookings?: PassportScannerBookingRef[];
        visaApplications?: ErpVisaApplicationRef[];
        passportVersions?: ErpPassportVersionRef[];
        passportIntakes?: ErpPassportIntakeRef[];
        auditLogs?: ErpAuditLogRef[];
      };
      setErpCtx({
        loaded: true,
        loading: false,
        actorRole: String(json.actorRole || "viewer"),
        canViewRawPassportImages: Boolean(json.canViewRawPassportImages),
        retentionPolicyDays:
          typeof json.retentionPolicyDays === "number" && json.retentionPolicyDays > 0
            ? json.retentionPolicyDays
            : 90,
        passengers: Array.isArray(json.passengers) ? json.passengers : [],
        groups: Array.isArray(json.groups) ? json.groups : [],
        bookings: Array.isArray(json.bookings) ? json.bookings : [],
        visaApplications: Array.isArray(json.visaApplications) ? json.visaApplications : [],
        passportVersions: Array.isArray(json.passportVersions) ? json.passportVersions : [],
        passportIntakes: Array.isArray(json.passportIntakes) ? json.passportIntakes : [],
        auditLogs: Array.isArray(json.auditLogs) ? json.auditLogs : [],
      });
      if (Array.isArray(json.bookings) && json.bookings.length > 0) {
        setSyncBookingId((cur) => cur || String(json.bookings![0].id));
      }
      if (Array.isArray(json.groups) && json.groups.length > 0) {
        setSyncGroupId((cur) => cur || String(json.groups![0].id));
      }
    } catch {
      setErpCtx((prev) => ({ ...prev, loading: false }));
    }
  }, []);

  useEffect(() => {
    void loadErpIntegrationContext();
  }, [loadErpIntegrationContext]);

  const effectiveGroups = erpCtx.groups.length ? erpCtx.groups : groups;
  const effectiveBookings = erpCtx.bookings.length ? erpCtx.bookings : bookings;
  const effectivePassengers = erpCtx.loaded ? erpCtx.passengers : passengers;

  const openPreservedImageModal = useCallback(
    async (imageUrl: string, title: string, subtitle: string) => {
      setArchivePreviewModal({
        title,
        subtitle,
        blobUrl: null,
        loading: true,
        error: "",
      });
      try {
        const res = imageUrl.startsWith("/api/")
          ? await apiFetch(imageUrl, { cache: "no-store" })
          : await fetch(imageUrl);
        if (!res.ok) {
          throw new Error(`Gagal memuat gambar arsip (HTTP ${res.status}).`);
        }
        const blob = await res.blob();
        const objectUrl = URL.createObjectURL(blob);
        setArchivePreviewModal({
          title,
          subtitle,
          blobUrl: objectUrl,
          loading: false,
          error: "",
        });
      } catch (err) {
        setArchivePreviewModal({
          title,
          subtitle,
          blobUrl: null,
          loading: false,
          error: err instanceof Error ? err.message : "Gambar paspor asli gagal dimuat.",
        });
      }
    },
    []
  );

  const closeArchivePreviewModal = useCallback(() => {
    setArchivePreviewModal((prev) => {
      if (prev?.blobUrl) {
        URL.revokeObjectURL(prev.blobUrl);
      }
      return null;
    });
  }, []);

  useEffect(() => {
    if (typeof window === "undefined") return;
    try {
      window.localStorage.setItem(
        PASSPORT_POLICY_STORAGE_KEY,
        JSON.stringify(validationPolicy)
      );
    } catch {
      // ignore storage quota errors
    }
  }, [validationPolicy]);

  useEffect(() => {
    if (typeof document === "undefined") return;
    if (showPrintModal) {
      document.body.classList.add("print-passport-manifest");
    } else {
      document.body.classList.remove("print-passport-manifest");
    }
    return () => {
      document.body.classList.remove("print-passport-manifest");
    };
  }, [showPrintModal]);

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const cameraInputRef = useRef<HTMLInputElement | null>(null);
  const queueRef = useRef<PassportQueueItem[]>([]);
  queueRef.current = queue;
  const recordsRef = useRef<PassportManifestRecord[]>([]);
  recordsRef.current = records;
  const selectedQueueIdRef = useRef<string | null>(null);
  selectedQueueIdRef.current = selectedQueueId;

  const notify = useCallback(
    (msg: string) => {
      onToast?.(msg);
    },
    [onToast]
  );

  // Hydrate the pre-loaded NUR FALAH SYARIF (X5291130) passport preview upright (90° CW)
  // with auto-cropped face photo & compressed size once on mount — ZERO OCR wait.
  const preloadedHydratedRef = useRef(false);
  useEffect(() => {
    if (preloadedHydratedRef.current) return;
    preloadedHydratedRef.current = true;
    let active = true;
    (async () => {
      try {
        const resp = await fetch(PRELOADED_PASSPORT_ASSET_URL);
        if (!resp.ok) return;
        const blob = await resp.blob();
        const rawDataUrl = await readFileAsDataUrl(
          new File([blob], PRELOADED_PASSPORT_RECORD.sourceFileName, {
            type: blob.type || "image/png",
          })
        );
        if (!active) return;

        // Rotate 90° clockwise so the sideways Indonesian e-passport sits upright
        const uprightDataUrl = await rotateImageByDegrees(rawDataUrl, 90);
        if (!active) return;

        const [compressed, detected, qualityReport] = await Promise.all([
          compressImageDataUrl(uprightDataUrl, PASSPORT_DEFAULT_COMPRESSION),
          detectAndCropPassportPhoto(uprightDataUrl, 0.92).catch(() => null),
          analyzePassportImageQuality(uprightDataUrl).catch(() => null),
        ]);
        if (!active) return;

        const parsedPreload = parseIndonesianPassportText(
          [
            "REPUBLIK INDONESIA",
            "JENIS / TYPE  KODE NEGARA  NO. PASPOR",
            "P  IDN  X5291130",
            "NAMA LENGKAP / FULL NAME",
            "NUR FALAH SYARIF",
            "KEWARGANEGARAAN / NATIONALITY",
            "INDONESIA",
            "TGL. LAHIR / DATE OF BIRTH   KELAMIN / SEX   TEMPAT LAHIR / PLACE OF BIRTH",
            "05 JUL 1976  L/M  PEMALANG",
            "TGL. PENGELUARAN / DATE OF ISSUE   TGL. HABIS BERLAKU / DATE OF EXPIRY",
            "25 FEB 2025  25 FEB 2035",
            "NO.REG.  KANTOR YANG MENGELUARKAN / ISSUING OFFICE",
            "1A53LF4717-BRS  PEMALANG",
            PRELOADED_PASSPORT_RECORD.mrzLine1,
            PRELOADED_PASSPORT_RECORD.mrzLine2,
          ].join("\n")
        );

        const qItem: PassportQueueItem = {
          id: PRELOADED_PASSPORT_RECORD.queueItemId || "preload-q-x5291130",
          sourceGroupId: "preload-x5291130",
          fileName: PRELOADED_PASSPORT_RECORD.sourceFileName,
          mimeType: blob.type || "image/png",
          pageNumber: 1,
          totalPages: 1,
          originalBytes: blob.size,
          originalBlob: blob,
          originalDataUrl: rawDataUrl,
          workingDataUrl: uprightDataUrl,
          rotationDeg: 90,
          reducedDataUrl: compressed.dataUrl,
          reducedBytes: compressed.byteSize,
          cropRect: detected?.rect || null,
          cropPhotoDataUrl: detected?.cropDataUrl || null,
          ocrStatus: "DONE",
          ocrProgress: 100,
          ocrMessage: "MRZ Valid · Pre-load otomatis",
          pageKind: "IDENTITAS",
          rawText: `${PRELOADED_PASSPORT_RECORD.mrzLine1}\n${PRELOADED_PASSPORT_RECORD.mrzLine2}`,
          parsed: parsedPreload,
          qualityReport,
          cornerOverride: null,
        };

        setQueue((prev) => (prev.length > 0 ? prev : [qItem]));
        setSelectedQueueId((cur) => cur || qItem.id);
        if (detected?.cropDataUrl) {
          setLiveCropPreview((cur) => cur || detected.cropDataUrl);
        }

        const preloadBaseline = extractBaselineSnapshot(parsedPreload);

        // Attach preview/crop/size/baseline to the preloaded manifest row & form draft if still active
        setRecords((prev) => {
          const idx = prev.findIndex(
            (r) =>
              r.passportNumber.toUpperCase() ===
              PRELOADED_PASSPORT_RECORD.passportNumber
          );
          if (idx === -1) return prev;
          const cur = prev[idx];
          const next = [...prev];
          next[idx] = {
            ...cur,
            queueItemId: cur.queueItemId || qItem.id,
            originalBytes: cur.originalBytes || blob.size,
            reducedBytes: cur.reducedBytes || compressed.byteSize,
            reducedImageDataUrl: cur.reducedImageDataUrl || compressed.dataUrl,
            originalImageDataUrl: cur.originalImageDataUrl || rawDataUrl,
            cropPhotoDataUrl: cur.cropPhotoDataUrl || detected?.cropDataUrl,
            ocrBaseline: cur.ocrBaseline || preloadBaseline,
          };
          return next;
        });

        setFormDraft((prev) => {
          if (
            prev.passportNumber.toUpperCase() !==
            PRELOADED_PASSPORT_RECORD.passportNumber
          ) {
            return prev;
          }
          return {
            ...prev,
            queueItemId: prev.queueItemId || qItem.id,
            originalBytes: prev.originalBytes || blob.size,
            reducedBytes: prev.reducedBytes || compressed.byteSize,
            reducedImageDataUrl: prev.reducedImageDataUrl || compressed.dataUrl,
            originalImageDataUrl: prev.originalImageDataUrl || rawDataUrl,
            ocrBaseline: prev.ocrBaseline || preloadBaseline,
            cropPhotoDataUrl: prev.cropPhotoDataUrl || detected?.cropDataUrl || null,
            fieldConfidences: prev.fieldConfidences || parsedPreload.fieldConfidences,
            ocrConfidence: prev.ocrConfidence ?? parsedPreload.ocrConfidence,
          };
        });
      } catch {
        // Ignore if asset isn't accessible in offline/test context
      }
    })();
    return () => {
      active = false;
    };
  }, []);

  const applyParsedMrzInput = useCallback(
    (rawInput: string) => {
      const raw = rawInput.trim();
      if (!raw) {
        notify("Tempel 2 baris MRZ (44 karakter/baris) atau 1 baris gabungan 88 karakter.");
        return;
      }
      const parsed = parseIndonesianPassportText("", raw);
      if (!parsed.mrzLine1 || !parsed.mrzLine2) {
        notify("Format MRZ TD3 tidak dikenali. Pastikan berisi baris P<IDN... dan baris ke-2 (88 karakter).");
        return;
      }
      setFormDraft((prev) => ({
        ...prev,
        passportType: parsed.passportType || prev.passportType,
        passportNumber: parsed.passportNumber || prev.passportNumber,
        fullName: parsed.fullName || prev.fullName,
        nationality: normalizeNationalityCode(
          parsed.nationality || prev.nationality
        ),
        gender: parsed.gender || prev.gender,
        dateOfBirth: parsed.dateOfBirth
          ? isoToPassportDisplayDate(parsed.dateOfBirth)
          : prev.dateOfBirth,
        expiryDate: parsed.expiryDate
          ? isoToPassportDisplayDate(parsed.expiryDate)
          : prev.expiryDate,
        personalNumber: parsed.personalNumber || prev.personalNumber,
        mrzLine1: parsed.mrzLine1,
        mrzLine2: parsed.mrzLine2,
        mrzValid: parsed.mrzValid,
        mrzStructureOk: parsed.mrzStructureOk,
        mrzStructureIssues: parsed.mrzStructureIssues,
        mrzChecks: parsed.checks,
        ocrExtracted: parsed.verification.ocrExtracted,
        mrzVerified: parsed.verification.mrzVerified,
        manuallyConfirmed: false,
        manuallyConfirmedAt: undefined,
        fieldConfidences: parsed.fieldConfidences,
        missingFields: parsed.missingFields,
        uncertainFields: parsed.uncertainFields,
        mrzVizMismatches: parsed.mrzVizMismatches,
        ocrConfidence: parsed.ocrConfidence,
        ocrBaseline: prev.ocrBaseline || extractBaselineSnapshot(parsed),
      }));
      notify(
        parsed.mrzValid
          ? `MRZ Valid: ${parsed.fullName || parsed.passportNumber} (semua check digit cocok — perlu konfirmasi manual).`
          : "MRZ terbaca — Perlu Cek Manual (ada struktur atau check digit yang tidak cocok)."
      );
    },
    [notify]
  );

  const handleParseManualMrz = useCallback(() => {
    applyParsedMrzInput(mrzPasteInput);
  }, [applyParsedMrzInput, mrzPasteInput]);

  // Auto-save manifest to LocalStorage on every change
  useEffect(() => {
    const res = savePassportManifest(records);
    if (res.ok) {
      setSaveStateLabel(
        res.strippedImages
          ? "Tersimpan (teks ringkas)"
          : `Auto-saved ${new Date().toLocaleTimeString("id-ID", { hour: "2-digit", minute: "2-digit" })}`
      );
    } else {
      setSaveStateLabel("Penyimpanan browser penuh");
    }
  }, [records]);

  const selectedItem = useMemo(
    () => queue.find((q) => q.id === selectedQueueId) || queue[0] || null,
    [queue, selectedQueueId]
  );

  // Keep live crop preview synced when user adjusts rectangle
  useEffect(() => {
    let active = true;
    if (
      !selectedItem ||
      !selectedItem.cropRect ||
      selectedItem.cropRect.w < 0.02 ||
      selectedItem.cropRect.h < 0.02
    ) {
      setLiveCropPreview(selectedItem?.cropPhotoDataUrl || null);
      return;
    }
    const timer = window.setTimeout(() => {
      cropImageDataUrl(selectedItem.workingDataUrl, selectedItem.cropRect!, 0.9)
        .then((url) => {
          if (active) setLiveCropPreview(url);
        })
        .catch(() => {
          if (active) setLiveCropPreview(null);
        });
    }, 90);
    return () => {
      active = false;
      window.clearTimeout(timer);
    };
  }, [selectedItem]);

  // Aggregate size statistics (Asli vs Reduced)
  const sizeStats = useMemo(() => {
    const originalTotal = queue.reduce((s, q) => s + (q.originalBytes || 0), 0);
    const reducedTotal = queue.reduce((s, q) => s + (q.reducedBytes || 0), 0);
    const savedPct =
      originalTotal > 0
        ? Math.max(0, Math.round(((originalTotal - reducedTotal) / originalTotal) * 100))
        : 0;
    return { originalTotal, reducedTotal, savedPct };
  }, [queue]);

  const filteredRecords = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return records;
    return records.filter((r) =>
      [
        r.passportNumber,
        r.fullName,
        r.endorsementName,
        r.nationality,
        r.placeOfBirth,
        r.issuingOffice,
        r.registrationNo,
        r.personalNumber || "",
        r.sourceFileName,
      ]
        .join(" ")
        .toLowerCase()
        .includes(q)
    );
  }, [records, search]);

  const mrzValidCount = useMemo(
    () => records.filter((r) => deriveMrzVerifiedStatus(r) === "VERIFIED").length,
    [records]
  );

  const manualConfirmedCount = useMemo(
    () => records.filter((r) => Boolean(r.manuallyConfirmed)).length,
    [records]
  );

  const recordValidations = useMemo(
    () => validatePassportManifestBatch(records, validationPolicy),
    [records, validationPolicy]
  );

  const formValidation = useMemo(
    () =>
      validatePassportRecord(
        {
          id: formDraft.editingId || undefined,
          passportType: formDraft.passportType,
          passportNumber: formDraft.passportNumber,
          fullName: formDraft.fullName,
          nationality: formDraft.nationality,
          gender: formDraft.gender,
          placeOfBirth: formDraft.placeOfBirth,
          dateOfBirth: formDraft.dateOfBirth,
          issueDate: formDraft.issueDate,
          expiryDate: formDraft.expiryDate,
          issuingOffice: formDraft.issuingOffice,
          mrzLine1: formDraft.mrzLine1,
          mrzLine2: formDraft.mrzLine2,
          mrzValid: formDraft.mrzValid,
          mrzStructureOk: formDraft.mrzStructureOk,
          mrzStructureIssues: formDraft.mrzStructureIssues,
          mrzChecks: formDraft.mrzChecks,
          ocrExtracted: formDraft.ocrExtracted,
          mrzVerified: formDraft.mrzVerified,
          manuallyConfirmed: formDraft.manuallyConfirmed,
          ocrConfidence: formDraft.ocrConfidence,
          fieldConfidences: formDraft.fieldConfidences,
          missingFields: formDraft.missingFields,
          uncertainFields: formDraft.uncertainFields,
          mrzVizMismatches: formDraft.mrzVizMismatches,
        },
        records,
        validationPolicy
      ),
    [formDraft, records, validationPolicy]
  );

  const validationCounts = useMemo(() => {
    let valid = 0;
    let warning = 0;
    let review = 0;
    let invalid = 0;
    for (const r of records) {
      const st = recordValidations[r.id]?.status;
      if (st === "Valid") valid++;
      else if (st === "Warning") warning++;
      else if (st === "Manual Review Required") review++;
      else if (st === "Invalid") invalid++;
    }
    return { valid, warning, review, invalid };
  }, [records, recordValidations]);

  const syncFormFromQueueItem = useCallback((item: PassportQueueItem) => {
    const p = item.parsed;
    const allRecs = recordsRef.current;
    const matched =
      allRecs.find((r) => r.queueItemId === item.id) ||
      (p?.passportNumber
        ? allRecs.find(
            (r) =>
              r.passportNumber &&
              r.passportNumber.toUpperCase() === p.passportNumber.toUpperCase()
          )
        : undefined) ||
      (p?.pageKind === "ENDORSEMENT" ||
      item.pageKind === "ENDORSEMENT" ||
      (!p?.mrzLine1 && Boolean(p?.endorsementName))
        ? allRecs.find((r) => r.sourceFileName === item.fileName) ||
          (p?.endorsementName
            ? findBestEndorsementMatch(allRecs, p.endorsementName)?.record
            : undefined)
        : undefined);

    setFormDraft({
      editingId: matched?.id || null,
      queueItemId: matched?.queueItemId || item.id,
      sourceFileName: matched?.sourceFileName || item.fileName,
      sourcePageNumber: matched?.sourcePageNumber ?? item.pageNumber,
      passportType: p?.passportType || matched?.passportType || "",
      passportNumber: p?.passportNumber || matched?.passportNumber || "",
      nationality: normalizeNationalityCode(
        p?.nationality || matched?.nationality || ""
      ),
      fullName: p?.fullName || matched?.fullName || "",
      endorsementName: p?.endorsementName || matched?.endorsementName || "",
      gender: p?.gender || matched?.gender || "",
      placeOfBirth: p?.placeOfBirth || matched?.placeOfBirth || "",
      dateOfBirth: isoToPassportDisplayDate(p?.dateOfBirth || matched?.dateOfBirth || ""),
      issueDate: isoToPassportDisplayDate(p?.issueDate || matched?.issueDate || ""),
      expiryDate: isoToPassportDisplayDate(p?.expiryDate || matched?.expiryDate || ""),
      issuingOffice: p?.issuingOffice || matched?.issuingOffice || "",
      registrationNo: p?.registrationNo || matched?.registrationNo || "",
      personalNumber: p?.personalNumber || matched?.personalNumber || "",
      cropPhotoDataUrl: item.cropPhotoDataUrl || matched?.cropPhotoDataUrl || null,
      mrzLine1: p?.mrzLine1 || matched?.mrzLine1 || "",
      mrzLine2: p?.mrzLine2 || matched?.mrzLine2 || "",
      mrzValid:
        p?.mrzValid !== undefined && p?.mrzValid !== null
          ? p.mrzValid
          : matched?.mrzValid ?? null,
      mrzStructureOk: p?.mrzStructureOk ?? null,
      mrzStructureIssues: p?.mrzStructureIssues || [],
      mrzChecks: p?.mrzLine1 ? p.checks : matched?.mrzChecks,
      ocrExtracted: p
        ? p.verification.ocrExtracted
        : matched
        ? deriveOcrExtractedStatus(matched)
        : "NONE",
      mrzVerified: p
        ? p.verification.mrzVerified
        : matched
        ? deriveMrzVerifiedStatus(matched)
        : "UNAVAILABLE",
      // CRITICAL: Never auto-confirm documents from OCR
      manuallyConfirmed: p ? false : Boolean(matched?.manuallyConfirmed),
      manuallyConfirmedAt: p ? undefined : matched?.manuallyConfirmedAt,
      ocrConfidence: p?.ocrConfidence ?? null,
      fieldConfidences: p?.fieldConfidences || matched?.fieldConfidences,
      missingFields: p?.missingFields || matched?.missingFields || [],
      uncertainFields: p?.uncertainFields || matched?.uncertainFields || [],
      mrzVizMismatches: p?.mrzVizMismatches || matched?.mrzVizMismatches || [],
      originalBytes: item.originalBytes || matched?.originalBytes,
      reducedBytes: item.reducedBytes || matched?.reducedBytes,
      reducedImageDataUrl: item.reducedDataUrl || matched?.reducedImageDataUrl,
      originalImageDataUrl: item.originalDataUrl || matched?.originalImageDataUrl,
      ocrBaseline: p ? extractBaselineSnapshot(p) : matched?.ocrBaseline,
    });
    const nextL1 = p?.mrzLine1 || matched?.mrzLine1 || "";
    const nextL2 = p?.mrzLine2 || matched?.mrzLine2 || "";
    setMrzPasteInput(nextL1 && nextL2 ? `${nextL1}\n${nextL2}` : nextL1);
  }, []);

  const mergeParsedIntoRecords = useCallback(
    (item: PassportQueueItem) => {
      const parsed = item.parsed;
      if (!parsed) return;
      const nowIso = new Date().toISOString();

      setRecords((prev) => {
        // 1. If this queue item already has a row, update it & reset manual confirmation
        const byQueueIdx = prev.findIndex((r) => r.queueItemId === item.id);
        if (byQueueIdx >= 0) {
          const cur = prev[byQueueIdx];
          const next = [...prev];
          next[byQueueIdx] = {
            ...cur,
            passportType: parsed.passportType || cur.passportType || "",
            passportNumber: parsed.passportNumber || cur.passportNumber,
            fullName: parsed.fullName || cur.fullName,
            endorsementName: parsed.endorsementName || cur.endorsementName,
            nationality: normalizeNationalityCode(
              parsed.nationality || cur.nationality || ""
            ),
            gender: parsed.gender || cur.gender,
            placeOfBirth: parsed.placeOfBirth || cur.placeOfBirth,
            dateOfBirth: parsed.dateOfBirth || cur.dateOfBirth,
            issueDate: parsed.issueDate || cur.issueDate,
            expiryDate: parsed.expiryDate || cur.expiryDate,
            issuingOffice: parsed.issuingOffice || cur.issuingOffice,
            registrationNo: parsed.registrationNo || cur.registrationNo,
            personalNumber: parsed.personalNumber || cur.personalNumber,
            mrzLine1: parsed.mrzLine1 || cur.mrzLine1,
            mrzLine2: parsed.mrzLine2 || cur.mrzLine2,
            mrzValid: parsed.mrzValid !== null ? parsed.mrzValid : cur.mrzValid,
            mrzChecks: parsed.mrzLine1 ? parsed.checks : cur.mrzChecks,
            ocrExtracted: parsed.verification.ocrExtracted,
            mrzVerified: parsed.verification.mrzVerified,
            manuallyConfirmed: false,
            manuallyConfirmedAt: undefined,
            fieldConfidences: parsed.fieldConfidences,
            missingFields: parsed.missingFields,
            uncertainFields: parsed.uncertainFields,
            mrzVizMismatches: parsed.mrzVizMismatches,
            cropPhotoDataUrl: item.cropPhotoDataUrl || cur.cropPhotoDataUrl,
            reducedImageDataUrl: item.reducedDataUrl || cur.reducedImageDataUrl,
            originalImageDataUrl: item.originalDataUrl || cur.originalImageDataUrl,
            ocrBaseline: extractBaselineSnapshot(parsed),
            originalBytes: item.originalBytes,
            reducedBytes: item.reducedBytes,
            updatedAt: nowIso,
          };
          return next;
        }

        // 2. If it's an ENDORSEMENT page, attach to matching passport, same source PDF,
        // or progressively match by word 1, word 2, word 3, ... of Nama Lengkap
        if (parsed.pageKind === "ENDORSEMENT" || (!parsed.mrzLine1 && parsed.endorsementName)) {
          let matchIdx = prev.findIndex(
            (r) =>
              (parsed.passportNumber &&
                r.passportNumber.toUpperCase() === parsed.passportNumber.toUpperCase()) ||
              r.sourceFileName === item.fileName
          );
          let matchNote = `Endorsement hal. ${item.pageNumber}`;
          if (matchIdx < 0 && parsed.endorsementName) {
            const nameMatch = findBestEndorsementMatch(prev, parsed.endorsementName);
            if (nameMatch) {
              matchIdx = nameMatch.index;
              const wordLabel =
                nameMatch.matchedWords > 1
                  ? `1–${nameMatch.matchedWords}`
                  : "1";
              matchNote = `Endorsement hal. ${item.pageNumber} (cocok kata ${wordLabel})`;
            }
          }
          if (matchIdx >= 0) {
            const cur = prev[matchIdx];
            const next = [...prev];
            next[matchIdx] = {
              ...cur,
              endorsementName: parsed.endorsementName || cur.endorsementName,
              issuingOffice: parsed.issuingOffice || cur.issuingOffice,
              registrationNo: parsed.registrationNo || cur.registrationNo,
              notes: cur.notes ? `${cur.notes}; ${matchNote}` : matchNote,
              updatedAt: nowIso,
            };
            return next;
          }
        }

        // 3. Otherwise if passport number matches an existing row, enrich it
        if (parsed.passportNumber) {
          const matchPassIdx = prev.findIndex(
            (r) =>
              r.passportNumber &&
              r.passportNumber.toUpperCase() === parsed.passportNumber.toUpperCase()
          );
          if (matchPassIdx >= 0) {
            const cur = prev[matchPassIdx];
            const next = [...prev];
            next[matchPassIdx] = {
              ...cur,
              queueItemId: cur.queueItemId || item.id,
              passportType: parsed.passportType || cur.passportType || "",
              fullName: parsed.fullName || cur.fullName,
              endorsementName: parsed.endorsementName || cur.endorsementName,
              nationality: normalizeNationalityCode(
                parsed.nationality || cur.nationality || ""
              ),
              gender: parsed.gender || cur.gender,
              placeOfBirth: parsed.placeOfBirth || cur.placeOfBirth,
              dateOfBirth: parsed.dateOfBirth || cur.dateOfBirth,
              issueDate: parsed.issueDate || cur.issueDate,
              expiryDate: parsed.expiryDate || cur.expiryDate,
              issuingOffice: parsed.issuingOffice || cur.issuingOffice,
              registrationNo: parsed.registrationNo || cur.registrationNo,
              personalNumber: parsed.personalNumber || cur.personalNumber,
              mrzLine1: parsed.mrzLine1 || cur.mrzLine1,
              mrzLine2: parsed.mrzLine2 || cur.mrzLine2,
              mrzValid: parsed.mrzValid !== null ? parsed.mrzValid : cur.mrzValid,
              mrzChecks: parsed.mrzLine1 ? parsed.checks : cur.mrzChecks,
              ocrExtracted: parsed.verification.ocrExtracted,
              mrzVerified: parsed.verification.mrzVerified,
              manuallyConfirmed: false,
              manuallyConfirmedAt: undefined,
              fieldConfidences: parsed.fieldConfidences,
              missingFields: parsed.missingFields,
              uncertainFields: parsed.uncertainFields,
              mrzVizMismatches: parsed.mrzVizMismatches,
              cropPhotoDataUrl: item.cropPhotoDataUrl || cur.cropPhotoDataUrl,
              reducedImageDataUrl: item.reducedDataUrl || cur.reducedImageDataUrl,
              originalImageDataUrl: item.originalDataUrl || cur.originalImageDataUrl,
              ocrBaseline: extractBaselineSnapshot(parsed),
              updatedAt: nowIso,
            };
            return next;
          }
        }

        // 4. Create new manifest record (never auto-confirmed)
        const created: PassportManifestRecord = {
          id: `pax-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
          queueItemId: item.id,
          sourceFileName: item.fileName,
          sourcePageNumber: item.pageNumber,
          passportType: parsed.passportType || "",
          passportNumber: parsed.passportNumber,
          fullName: parsed.fullName,
          endorsementName: parsed.endorsementName,
          nationality: normalizeNationalityCode(parsed.nationality || ""),
          gender: parsed.gender,
          placeOfBirth: parsed.placeOfBirth,
          dateOfBirth: parsed.dateOfBirth,
          issueDate: parsed.issueDate,
          expiryDate: parsed.expiryDate,
          issuingOffice: parsed.issuingOffice,
          registrationNo: parsed.registrationNo,
          personalNumber: parsed.personalNumber || undefined,
          mrzLine1: parsed.mrzLine1,
          mrzLine2: parsed.mrzLine2,
          mrzValid: parsed.mrzValid,
          mrzChecks: parsed.mrzLine1 ? parsed.checks : undefined,
          ocrExtracted: parsed.verification.ocrExtracted,
          mrzVerified: parsed.verification.mrzVerified,
          manuallyConfirmed: false,
          fieldConfidences: parsed.fieldConfidences,
          missingFields: parsed.missingFields,
          uncertainFields: parsed.uncertainFields,
          mrzVizMismatches: parsed.mrzVizMismatches,
          cropPhotoDataUrl: item.cropPhotoDataUrl || undefined,
          reducedImageDataUrl: item.reducedDataUrl || undefined,
          originalImageDataUrl: item.originalDataUrl || undefined,
          ocrBaseline: extractBaselineSnapshot(parsed),
          originalBytes: item.originalBytes,
          reducedBytes: item.reducedBytes,
          updatedAt: nowIso,
        };
        return [...prev, created];
      });
    },
    []
  );

  const runOcrForQueueItem = useCallback(
    async (itemId: string, itemOverride?: PassportQueueItem) => {
      const target = itemOverride || queueRef.current.find((q) => q.id === itemId);
      if (!target) return;

      setQueue((prev) =>
        prev.map((q) =>
          q.id === itemId
            ? { ...q, ocrStatus: "PROCESSING", ocrProgress: 5, ocrMessage: "Memulai OCR..." }
            : q
        )
      );

      try {
        const result = await runPassportOcr(target.workingDataUrl, (pct, message) => {
          setQueue((prev) =>
            prev.map((q) =>
              q.id === itemId ? { ...q, ocrProgress: pct, ocrMessage: message } : q
            )
          );
        });

        // If OCR auto-rotated a sideways/upside-down passport, keep the upright image
        const uprightDataUrl = result.workingDataUrl || target.workingDataUrl;
        const appliedRot = result.rotatedByDeg || 0;
        let reducedDataUrl = target.reducedDataUrl;
        let reducedBytes = target.reducedBytes;
        if (appliedRot > 0) {
          try {
            const recompressed = await compressImageDataUrl(
              uprightDataUrl,
              compression
            );
            reducedDataUrl = recompressed.dataUrl;
            reducedBytes = recompressed.byteSize;
          } catch {
            // Keep existing compressed image if re-compression fails
          }
        }

        // Auto-crop face portrait automatically on IDENTITAS pages (skip tight MRZ-only strips)
        let autoCropRect: PassportCropRect | null =
          appliedRot > 0 ? null : target.cropRect;
        let autoCropUrl: string | null =
          appliedRot > 0 ? null : target.cropPhotoDataUrl;
        if (
          result.parsed.pageKind === "IDENTITAS" &&
          !autoCropUrl &&
          !result.isMrzStrip
        ) {
          try {
            const detected = await detectAndCropPassportPhoto(uprightDataUrl, 0.92);
            autoCropRect = detected.rect;
            autoCropUrl = detected.cropDataUrl;
          } catch {
            // Leave crop empty if auto-detection encounters an image error
          }
        }

        const isEndorsement =
          result.parsed.pageKind === "ENDORSEMENT" ||
          (!result.parsed.mrzLine1 && Boolean(result.parsed.endorsementName));

        const endorsementDirectMatch = isEndorsement
          ? recordsRef.current.find(
              (r) =>
                (result.parsed.passportNumber &&
                  r.passportNumber.toUpperCase() ===
                    result.parsed.passportNumber.toUpperCase()) ||
                r.sourceFileName === target.fileName
            )
          : undefined;
        const endorsementNameMatch =
          isEndorsement && !endorsementDirectMatch && result.parsed.endorsementName
            ? findBestEndorsementMatch(recordsRef.current, result.parsed.endorsementName)
            : null;
        const endorsementMatchedRecord =
          endorsementDirectMatch || endorsementNameMatch?.record;

        const baseStatus =
          result.parsed.verification.mrzVerified === "MISMATCH"
            ? "MRZ ≠ VIZ (cek perbandingan)"
            : result.parsed.mrzValid
            ? "MRZ Valid"
            : isEndorsement
            ? endorsementMatchedRecord
              ? `Endorsement tersinkron: ${endorsementMatchedRecord.fullName || endorsementMatchedRecord.passportNumber}`
              : "Endorsement terdeteksi"
            : result.parsed.mrzLine1
            ? "MRZ Perlu Cek Manual"
            : "Selesai (periksa hasil)";

        const updatedItem: PassportQueueItem = {
          ...target,
          workingDataUrl: uprightDataUrl,
          rotationDeg: (target.rotationDeg + appliedRot) % 360,
          reducedDataUrl,
          reducedBytes,
          ocrStatus: "DONE",
          ocrProgress: 100,
          ocrMessage:
            appliedRot > 0 ? `${baseStatus} · Auto-rotasi ${appliedRot}°` : baseStatus,
          pageKind: result.parsed.pageKind,
          rawText: result.rawText,
          parsed: result.parsed,
          cropRect: autoCropRect,
          cropPhotoDataUrl: autoCropUrl,
        };

        setQueue((prev) =>
          prev.map((q) => (q.id === itemId ? updatedItem : q))
        );

        if (
          updatedItem.parsed?.passportNumber ||
          updatedItem.parsed?.fullName ||
          updatedItem.parsed?.endorsementName
        ) {
          mergeParsedIntoRecords(updatedItem);
        }

        if (isEndorsement && result.parsed.endorsementName) {
          if (endorsementNameMatch) {
            const wordRange =
              endorsementNameMatch.matchedWords > 1
                ? `1–${endorsementNameMatch.matchedWords}`
                : "1";
            notify(
              `Endorsement "${result.parsed.endorsementName}" disinkronkan ke ${endorsementNameMatch.record.fullName} (cocok kata ${wordRange}).`
            );
          } else if (endorsementDirectMatch) {
            notify(
              `Endorsement "${result.parsed.endorsementName}" disinkronkan ke ${endorsementDirectMatch.fullName || endorsementDirectMatch.passportNumber}.`
            );
          } else {
            notify(
              `Endorsement "${result.parsed.endorsementName}" belum menemukan 1 kecocokan unik di manifest.`
            );
          }
        }

        // Sync Form Data Paspor if this is the active item, IDENTITAS, or an endorsement matching a record
        const isActive =
          selectedQueueIdRef.current === itemId || !selectedQueueIdRef.current;
        if (isActive || updatedItem.pageKind === "IDENTITAS") {
          setSelectedQueueId((cur) => cur || itemId);
          syncFormFromQueueItem(updatedItem);
          if (autoCropUrl && isActive) {
            setLiveCropPreview(autoCropUrl);
          }
        } else if (isEndorsement && updatedItem.parsed?.endorsementName) {
          setFormDraft((prev) => {
            const matchesCurrent =
              (endorsementMatchedRecord &&
                prev.editingId === endorsementMatchedRecord.id) ||
              prev.sourceFileName === updatedItem.fileName ||
              (updatedItem.parsed?.passportNumber &&
                prev.passportNumber.toUpperCase() ===
                  updatedItem.parsed.passportNumber.toUpperCase());
            if (matchesCurrent) {
              return {
                ...prev,
                endorsementName:
                  updatedItem.parsed?.endorsementName || prev.endorsementName,
                issuingOffice:
                  prev.issuingOffice || updatedItem.parsed?.issuingOffice || "",
                registrationNo:
                  prev.registrationNo || updatedItem.parsed?.registrationNo || "",
              };
            }
            return prev;
          });
        }
      } catch (err) {
        const msg = err instanceof Error ? err.message : "OCR gagal diproses.";
        setQueue((prev) =>
          prev.map((q) =>
            q.id === itemId
              ? { ...q, ocrStatus: "ERROR", ocrProgress: 0, ocrMessage: msg }
              : q
          )
        );
        notify(`OCR gagal (${target.fileName}): ${msg}`);
      }
    },
    [compression, mergeParsedIntoRecords, notify, syncFormFromQueueItem]
  );

  const handleFilesSelected = useCallback(
    async (fileList: FileList | File[]) => {
      const files = Array.from(fileList);
      if (!files.length) return;

      const errors: string[] = [];
      const accepted: File[] = [];

      for (const f of files) {
        if (f.size > PASSPORT_MAX_FILE_BYTES) {
          errors.push(
            `"${f.name}" ditolak (${formatBytesCompact(f.size)}) — melebihi batas maksimal 20 MB per file.`
          );
          continue;
        }
        if (!isSupportedPassportFile(f)) {
          errors.push(
            `"${f.name}" tidak didukung. Gunakan JPG, PNG, WEBP, PDF multi-halaman, atau ZIP.`
          );
          continue;
        }
        const bytes = new Uint8Array(await f.arrayBuffer());
        const resolvedMime = normalizePassportMime(f.type, f.name);
        const binaryCheck = validatePassportBinaryUpload(bytes, resolvedMime, {
          maxBytes: PASSPORT_MAX_FILE_BYTES,
          minDim: 1,
        });
        if (!binaryCheck.ok) {
          errors.push(`"${f.name}" ditolak (${binaryCheck.error})`);
          continue;
        }
        accepted.push(f);
      }

      if (!accepted.length) {
        setUploadErrors(errors);
        if (errors.length) notify(errors[0]);
        return;
      }

      setImportingFiles(true);
      const newItems: PassportQueueItem[] = [];

      try {
        // Unpack any uploaded ZIP archives first
        const expandedFiles: File[] = [];
        for (const f of accepted) {
          if (isZipFile(f)) {
            const unpacked = await extractSupportedFilesFromZip(f, (txt) =>
              setImportStatusText(txt)
            );
            expandedFiles.push(...unpacked.files);
            if (unpacked.skipped.length) {
              errors.push(...unpacked.skipped.slice(0, 6));
            }
            if (!unpacked.files.length) {
              errors.push(
                `"${f.name}" tidak berisi file JPG, PNG, WEBP, atau PDF yang didukung.`
              );
            }
          } else {
            expandedFiles.push(f);
          }
        }

        setUploadErrors(errors);

        for (const file of expandedFiles) {
          const groupId = `grp-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
          const isPdf =
            file.type.toLowerCase() === "application/pdf" ||
            /\.pdf$/i.test(file.name);

          if (isPdf) {
            setImportStatusText(`Merender halaman PDF: ${file.name}...`);
            const pages = await renderPdfPagesToImages(file, (p, total) => {
              setImportStatusText(`Merender ${file.name} (Hal. ${p}/${total})...`);
            });
            for (const pg of pages) {
              const reduced = await compressImageDataUrl(pg.dataUrl, compression);
              // Hint page kind from Indonesian standard booklet layout (p2–3 bio, p4–5 endorsement)
              const inferredKind: PassportPageKind =
                pg.pageNumber === 4 || pg.pageNumber === 5
                  ? "ENDORSEMENT"
                  : pg.pageNumber === 2 || pg.pageNumber === 3 || pg.totalPages === 1
                  ? "IDENTITAS"
                  : "LAINNYA";
              newItems.push({
                id: `q-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
                fileName: file.name,
                sourceGroupId: groupId,
                pageNumber: pg.pageNumber,
                totalPages: pg.totalPages,
                mimeType: "application/pdf",
                pageKind: inferredKind,
                originalDataUrl: pg.dataUrl,
                originalBytes: Math.max(
                  pg.byteSize,
                  Math.round(file.size / Math.max(1, pages.length))
                ),
                originalBlob: file,
                workingDataUrl: pg.dataUrl,
                rotationDeg: 0,
                reducedDataUrl: reduced.dataUrl,
                reducedBytes: reduced.byteSize,
                cropRect: null,
                cropPhotoDataUrl: null,
                ocrStatus: "IDLE",
                ocrProgress: 0,
                ocrMessage: autoScanOnUpload ? "Menunggu baca otomatis..." : "Siap dipindai",
                rawText: "",
                parsed: null,
              });
            }
          } else {
            setImportStatusText(`Memuat & mengompresi gambar: ${file.name}...`);
            const dataUrl = await readFileAsDataUrl(file);
            const reduced = await compressImageDataUrl(dataUrl, compression);
            newItems.push({
              id: `q-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
              fileName: file.name,
              sourceGroupId: groupId,
              pageNumber: 1,
              totalPages: 1,
              mimeType: file.type || "image/jpeg",
              pageKind: "IDENTITAS",
              originalDataUrl: dataUrl,
              originalBytes: file.size,
              originalBlob: file,
              workingDataUrl: dataUrl,
              rotationDeg: 0,
              reducedDataUrl: reduced.dataUrl,
              reducedBytes: reduced.byteSize,
              cropRect: null,
              cropPhotoDataUrl: null,
              ocrStatus: "IDLE",
              ocrProgress: 0,
              ocrMessage: autoScanOnUpload ? "Menunggu baca otomatis..." : "Siap dipindai",
              rawText: "",
              parsed: null,
            });
          }
        }

        if (newItems.length) {
          setQueue((prev) => [...prev, ...newItems]);
          setSelectedQueueId(newItems[0].id);
          selectedQueueIdRef.current = newItems[0].id;
          notify(
            autoScanOnUpload
              ? `${newItems.length} halaman masuk antrean — membaca paspor & auto-crop pas foto otomatis...`
              : `${newItems.length} halaman/gambar masuk antrean dari ${accepted.length} file.`
          );
          setImportingFiles(false);
          setImportStatusText("");

          // Phase 2: Pre-OCR image quality detection on every newly queued page
          const analyzedItems: PassportQueueItem[] = [];
          for (const item of newItems) {
            try {
              const qReport = await analyzePassportImageQuality(item.workingDataUrl);
              analyzedItems.push({
                ...item,
                qualityReport: qReport,
                ocrMessage:
                  qReport.status === "Failed"
                    ? "Kualitas gagal — perbaiki gambar dulu atau klik Baca Ulang OCR"
                    : item.ocrMessage,
              });
            } catch {
              analyzedItems.push(item);
            }
          }
          setQueue((prev) =>
            prev.map((q) => {
              const found = analyzedItems.find((a) => a.id === q.id);
              return found || q;
            })
          );

          if (autoScanOnUpload) {
            setScanningAll(true);
            let skippedFailed = 0;
            try {
              for (const item of analyzedItems) {
                if (item.qualityReport?.status === "Failed") {
                  skippedFailed += 1;
                  continue;
                }
                await runOcrForQueueItem(item.id, item);
              }
              if (skippedFailed > 0) {
                notify(
                  `${skippedFailed} halaman ditahan pra-OCR (status kualitas Failed). Perbaiki gambar sesuai instruksi sebelum OCR.`
                );
              } else {
                notify(
                  `Pembacaan otomatis & auto-crop selesai untuk ${analyzedItems.length} halaman.`
                );
              }
            } finally {
              setScanningAll(false);
            }
          }
        }
      } catch (err) {
        const msg = err instanceof Error ? err.message : "Gagal memproses file upload.";
        setUploadErrors((prev) => [...prev, msg]);
        notify(msg);
      } finally {
        setImportingFiles(false);
        setImportStatusText("");
      }
    },
    [autoScanOnUpload, compression, notify, runOcrForQueueItem]
  );

  const handleRotateSelected = async (direction: "left" | "right") => {
    if (!selectedItem) return;
    try {
      const rotated = await rotateImageDataUrl(selectedItem.workingDataUrl, direction);
      const [reduced, qualityReport] = await Promise.all([
        compressImageDataUrl(rotated, compression),
        analyzePassportImageQuality(rotated).catch(() => null),
      ]);
      const delta = direction === "right" ? 90 : 270;
      setQueue((prev) =>
        prev.map((q) =>
          q.id === selectedItem.id
            ? {
                ...q,
                workingDataUrl: rotated,
                rotationDeg: (q.rotationDeg + delta) % 360,
                reducedDataUrl: reduced.dataUrl,
                reducedBytes: reduced.byteSize,
                cropRect: null,
                cornerOverride: null,
                qualityReport,
              }
            : q
        )
      );
      notify(
        `Gambar diputar 90° ke ${direction === "right" ? "kanan" : "kiri"}${
          qualityReport ? ` · Kualitas: ${qualityReport.status}` : ""
        }.`
      );
    } catch (err) {
      notify(err instanceof Error ? err.message : "Gagal memutar gambar.");
    }
  };

  const handleCheckQualitySelected = async () => {
    if (!selectedItem) return;
    setQualityBusy(true);
    try {
      const qualityReport = await analyzePassportImageQuality(selectedItem.workingDataUrl);
      setQueue((prev) =>
        prev.map((q) =>
          q.id === selectedItem.id
            ? { ...q, qualityReport }
            : q
        )
      );
      notify(
        `Kualitas gambar: ${qualityReport.status} (Skor ${qualityReport.score}/100).`
      );
    } catch (err) {
      notify(err instanceof Error ? err.message : "Gagal memeriksa kualitas gambar.");
    } finally {
      setQualityBusy(false);
    }
  };

  const handleAutoRotateSelected = async (degCw: 90 | 180 | 270) => {
    if (!selectedItem) return;
    setQualityBusy(true);
    try {
      const rotated = await rotateImageByDegrees(selectedItem.workingDataUrl, degCw);
      const [reduced, qualityReport] = await Promise.all([
        compressImageDataUrl(rotated, compression),
        analyzePassportImageQuality(rotated).catch(() => null),
      ]);
      setQueue((prev) =>
        prev.map((q) =>
          q.id === selectedItem.id
            ? {
                ...q,
                workingDataUrl: rotated,
                rotationDeg: (q.rotationDeg + degCw) % 360,
                reducedDataUrl: reduced.dataUrl,
                reducedBytes: reduced.byteSize,
                cropRect: null,
                cornerOverride: null,
                qualityReport,
              }
            : q
        )
      );
      notify(
        `Auto-rotasi ${degCw}° selesai${
          qualityReport ? ` · Kualitas: ${qualityReport.status} (${qualityReport.score}/100)` : ""
        }.`
      );
    } catch (err) {
      notify(err instanceof Error ? err.message : "Gagal melakukan auto-rotasi.");
    } finally {
      setQualityBusy(false);
    }
  };

  const handleApplyPerspectiveSelected = async () => {
    if (!selectedItem) return;
    const activeQuad =
      selectedItem.cornerOverride || selectedItem.qualityReport?.corners;
    if (!activeQuad) {
      notify("Sudut dokumen belum tersedia. Klik Cek Kualitas terlebih dahulu.");
      return;
    }
    setQualityBusy(true);
    try {
      const warped = await applyPerspectiveCorrection(
        selectedItem.workingDataUrl,
        activeQuad
      );
      const [reduced, qualityReport] = await Promise.all([
        compressImageDataUrl(warped, compression),
        analyzePassportImageQuality(warped).catch(() => null),
      ]);
      setQueue((prev) =>
        prev.map((q) =>
          q.id === selectedItem.id
            ? {
                ...q,
                workingDataUrl: warped,
                reducedDataUrl: reduced.dataUrl,
                reducedBytes: reduced.byteSize,
                cropRect: null,
                cornerOverride: null,
                qualityReport,
              }
            : q
        )
      );
      setCornerMode(false);
      notify(
        `Koreksi perspektif selesai${
          qualityReport ? ` · Kualitas: ${qualityReport.status} (${qualityReport.score}/100)` : ""
        }.`
      );
    } catch (err) {
      notify(err instanceof Error ? err.message : "Gagal menerapkan koreksi perspektif.");
    } finally {
      setQualityBusy(false);
    }
  };

  const handleApplyAllAiSuggestions = async () => {
    if (!selectedItem) {
      notify("Pilih dokumen paspor terlebih dahulu.");
      return;
    }
    setQualityBusy(true);
    try {
      let currentDataUrl = selectedItem.workingDataUrl;
      let report = selectedItem.qualityReport;

      if (!report) {
        report = await analyzePassportImageQuality(currentDataUrl);
      }

      // 1. Auto-Rotate if suggested
      if (report && report.suggestedRotateDeg) {
        currentDataUrl = await rotateImageByDegrees(currentDataUrl, report.suggestedRotateDeg as 90 | 180 | 270);
      }

      // 2. Perspective correction if recommended or corners are detected
      const activeQuad = selectedItem.cornerOverride || report?.corners;
      if (report && (report.needsPerspectiveCorrection || (activeQuad && activeQuad.confidence >= 0.5))) {
        try {
          const warped = await applyPerspectiveCorrection(currentDataUrl, activeQuad);
          if (warped) {
            currentDataUrl = warped;
          }
        } catch {
          // Fall back if warp fails
        }
      }

      // 3. Re-analyze and compress
      const [reduced, newReport] = await Promise.all([
        compressImageDataUrl(currentDataUrl, compression),
        analyzePassportImageQuality(currentDataUrl).catch(() => report),
      ]);

      setQueue((prev) =>
        prev.map((q) =>
          q.id === selectedItem.id
            ? {
                ...q,
                workingDataUrl: currentDataUrl,
                rotationDeg: 0,
                reducedDataUrl: reduced.dataUrl,
                reducedBytes: reduced.byteSize,
                cropRect: null,
                cornerOverride: null,
                qualityReport: newReport,
              }
            : q
        )
      );
      setCornerMode(false);
      notify(
        `✨ Seluruh saran AI kualitas gambar berhasil diterapkanotomatis. Skor Kualitas: ${newReport?.score ?? 100}/100 (${newReport?.status ?? 'Good'}).`
      );
    } catch (err) {
      notify(err instanceof Error ? err.message : "Gagal menerapkan seluruh saran AI.");
    } finally {
      setQualityBusy(false);
    }
  };

  const handleAutoCropSelected = async () => {
    if (!selectedItem) {
      notify("Upload & pilih halaman identitas paspor terlebih dahulu.");
      return;
    }
    setAutoCropBusy(true);
    try {
      const detected = await detectAndCropPassportPhoto(
        selectedItem.workingDataUrl,
        0.92
      );
      setQueue((prev) =>
        prev.map((q) =>
          q.id === selectedItem.id
            ? {
                ...q,
                cropRect: detected.rect,
                cropPhotoDataUrl: detected.cropDataUrl,
              }
            : q
        )
      );
      setLiveCropPreview(detected.cropDataUrl);
      setFormDraft((prev) => ({ ...prev, cropPhotoDataUrl: detected.cropDataUrl }));
      setRecords((prev) =>
        prev.map((r) =>
          r.queueItemId === selectedItem.id ||
          (formDraft.passportNumber &&
            r.passportNumber.toUpperCase() ===
              formDraft.passportNumber.trim().toUpperCase())
            ? {
                ...r,
                cropPhotoDataUrl: detected.cropDataUrl,
                updatedAt: new Date().toISOString(),
              }
            : r
        )
      );
      notify("Pas foto wajah berhasil di-auto crop. Anda tetap dapat menggeser kotak di preview.");
    } catch (err) {
      notify(err instanceof Error ? err.message : "Auto crop pas foto gagal.");
    } finally {
      setAutoCropBusy(false);
    }
  };

  const handleSaveCrop = async () => {
    if (!selectedItem || !selectedItem.cropRect || selectedItem.cropRect.w < 0.02) {
      notify("Tarik kotak seleksi pada pas foto wajah terlebih dahulu.");
      return;
    }
    try {
      const croppedUrl = await cropImageDataUrl(
        selectedItem.workingDataUrl,
        selectedItem.cropRect,
        0.92
      );
      setQueue((prev) =>
        prev.map((q) =>
          q.id === selectedItem.id ? { ...q, cropPhotoDataUrl: croppedUrl } : q
        )
      );
      setFormDraft((prev) => ({ ...prev, cropPhotoDataUrl: croppedUrl }));
      // Sync cropped photo to any matching manifest record
      setRecords((prev) =>
        prev.map((r) =>
          r.queueItemId === selectedItem.id ||
          (selectedItem.parsed?.passportNumber &&
            r.passportNumber.toUpperCase() ===
              selectedItem.parsed.passportNumber.toUpperCase())
            ? { ...r, cropPhotoDataUrl: croppedUrl, updatedAt: new Date().toISOString() }
            : r
        )
      );
      setLiveCropPreview(croppedUrl);
      notify("Pas foto wajah berhasil dipotong & disimpan.");
    } catch (err) {
      notify(err instanceof Error ? err.message : "Gagal memotong foto.");
    }
  };

  const handleResetCrop = () => {
    if (selectedItem) {
      setQueue((prev) =>
        prev.map((q) =>
          q.id === selectedItem.id
            ? { ...q, cropRect: null, cropPhotoDataUrl: null }
            : q
        )
      );
    }
    setLiveCropPreview(null);
    setFormDraft((prev) => ({ ...prev, cropPhotoDataUrl: null }));
    notify("Pas foto hasil crop direset.");
  };

  const handleDownloadCrop = async () => {
    const url =
      formDraft.cropPhotoDataUrl ||
      liveCropPreview ||
      selectedItem?.cropPhotoDataUrl;
    if (!url) {
      notify("Belum ada pas foto hasil crop untuk diunduh.");
      return;
    }
    const stem = sanitizeFileStem(
      `${formDraft.passportNumber || selectedItem?.parsed?.passportNumber || "PASPOR"}_${
        formDraft.fullName || selectedItem?.parsed?.fullName || "JAMAAH"
      }`
    );
    const res = await fetch(url);
    const blob = await res.blob();
    triggerBlobDownload(blob, `${stem}_foto.jpg`);
  };

  const draftManualCorrections = useMemo(
    () =>
      computePassportManualCorrections(formDraft.ocrBaseline, {
        passportNumber: formDraft.passportNumber,
        passportType: formDraft.passportType,
        fullName: formDraft.fullName,
        endorsementName: formDraft.endorsementName,
        nationality: normalizeNationalityCode(formDraft.nationality),
        gender: formDraft.gender,
        placeOfBirth: formDraft.placeOfBirth,
        dateOfBirth: parsePassportDateInput(formDraft.dateOfBirth),
        issueDate: parsePassportDateInput(formDraft.issueDate),
        expiryDate: parsePassportDateInput(formDraft.expiryDate),
        issuingOffice: formDraft.issuingOffice,
        registrationNo: formDraft.registrationNo,
        personalNumber: formDraft.personalNumber,
      }),
    [formDraft]
  );

  const formMatchResolution = useMemo(() => {
    const explicitTarget =
      syncTargetPassengerId && syncTargetPassengerId !== "NEW"
        ? Number(syncTargetPassengerId)
        : undefined;
    if (syncTargetPassengerId === "NEW") {
      const pp = normalizePassportNumberKey(formDraft.passportNumber);
      const owner = pp
        ? effectivePassengers.find(
            (p) => normalizePassportNumberKey(p.passportNumber) === pp
          ) || null
        : null;
      if (owner) {
        return {
          kind: "CONFLICT" as const,
          passenger: owner,
          matchedBy: "PASSPORT_OWNED_BY_OTHER" as const,
          conflict: `No. Paspor ${pp} sudah dimiliki jamaah #${owner.id} (${owner.fullName}). Pilih Auto-Match atau target jamaah tersebut.`,
        };
      }
      return {
        kind: "CREATE_NEW" as const,
        passenger: null,
        matchedBy: null,
        conflict: null,
      };
    }
    return resolvePassengerForPassportSync(
      {
        manifestRecordId: formDraft.editingId || undefined,
        targetPassengerId: explicitTarget,
        fullName: formDraft.fullName,
        endorsementName: formDraft.endorsementName,
        passportNumber: formDraft.passportNumber,
        passportExpiry: parsePassportDateInput(formDraft.expiryDate),
        gender: formDraft.gender,
        nationality: normalizeNationalityCode(formDraft.nationality),
      },
      effectivePassengers
    );
  }, [effectivePassengers, formDraft, syncTargetPassengerId]);

  const activeExistingPassportVersion = useMemo(() => {
    const pp = normalizePassportNumberKey(formDraft.passportNumber);
    const paxId =
      formMatchResolution.kind === "REUSE_EXISTING"
        ? formMatchResolution.passenger.id
        : null;
    return (
      erpCtx.passportVersions.find(
        (d) =>
          d.isLatest &&
          ((paxId != null && d.passengerId === paxId) ||
            (pp && normalizePassportNumberKey(d.documentNumber) === pp))
      ) || null
    );
  }, [erpCtx.passportVersions, formDraft.passportNumber, formMatchResolution]);

  const buildSavedRecordFromDraft = useCallback((): PassportManifestRecord | null => {
    const passportNo = formDraft.passportNumber.trim().toUpperCase();
    const name = formDraft.fullName.trim().toUpperCase();
    if (!passportNo || !name) {
      notify("No. Paspor dan Nama Lengkap wajib diisi.");
      return null;
    }

    const cropUrl =
      formDraft.cropPhotoDataUrl ||
      liveCropPreview ||
      selectedItem?.cropPhotoDataUrl ||
      undefined;
    const originalImgUrl =
      formDraft.originalImageDataUrl ||
      selectedItem?.originalDataUrl ||
      formDraft.reducedImageDataUrl ||
      selectedItem?.reducedDataUrl ||
      undefined;
    const existingRow = formDraft.editingId
      ? recordsRef.current.find((r) => r.id === formDraft.editingId)
      : undefined;

    const recordId =
      formDraft.editingId ||
      `pax-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;

    const snapshotAfter = extractBaselineSnapshot({
      passportNumber: passportNo,
      passportType: formDraft.passportType.trim().toUpperCase(),
      fullName: name,
      endorsementName: formDraft.endorsementName.trim().toUpperCase(),
      nationality: normalizeNationalityCode(formDraft.nationality),
      gender: formDraft.gender,
      placeOfBirth: formDraft.placeOfBirth.trim().toUpperCase(),
      dateOfBirth: parsePassportDateInput(formDraft.dateOfBirth),
      issueDate: parsePassportDateInput(formDraft.issueDate),
      expiryDate: parsePassportDateInput(formDraft.expiryDate),
      issuingOffice: formDraft.issuingOffice.trim().toUpperCase(),
      registrationNo: formDraft.registrationNo.trim().toUpperCase(),
      personalNumber: formDraft.personalNumber.trim().toUpperCase(),
    });
    const computedManualCorrections = computePassportManualCorrections(
      formDraft.ocrBaseline || existingRow?.ocrBaseline,
      snapshotAfter
    );

    const savedRecord: PassportManifestRecord = {
      ...(existingRow || {}),
      id: recordId,
      queueItemId: formDraft.queueItemId || selectedItem?.id || existingRow?.queueItemId,
      sourceFileName:
        formDraft.sourceFileName ||
        selectedItem?.fileName ||
        existingRow?.sourceFileName ||
        "INPUT MANUAL",
      sourcePageNumber: formDraft.sourcePageNumber ?? selectedItem?.pageNumber,
      passportType: snapshotAfter.passportType,
      passportNumber: passportNo,
      fullName: name,
      endorsementName: snapshotAfter.endorsementName,
      nationality: snapshotAfter.nationality,
      gender: formDraft.gender,
      placeOfBirth: snapshotAfter.placeOfBirth,
      dateOfBirth: snapshotAfter.dateOfBirth,
      issueDate: snapshotAfter.issueDate,
      expiryDate: snapshotAfter.expiryDate,
      issuingOffice: snapshotAfter.issuingOffice,
      registrationNo: snapshotAfter.registrationNo,
      personalNumber: snapshotAfter.personalNumber || undefined,
      mrzLine1: formDraft.mrzLine1,
      mrzLine2: formDraft.mrzLine2,
      mrzValid: formDraft.mrzValid,
      mrzChecks: formDraft.mrzChecks,
      ocrExtracted: formDraft.ocrExtracted,
      mrzVerified: formDraft.mrzVerified,
      manuallyConfirmed: formDraft.manuallyConfirmed,
      manuallyConfirmedAt: formDraft.manuallyConfirmed
        ? formDraft.manuallyConfirmedAt || new Date().toISOString()
        : undefined,
      fieldConfidences: formDraft.fieldConfidences,
      missingFields: formDraft.missingFields,
      uncertainFields: formDraft.uncertainFields,
      mrzVizMismatches: formDraft.mrzVizMismatches,
      cropPhotoDataUrl: cropUrl,
      reducedImageDataUrl:
        formDraft.reducedImageDataUrl || selectedItem?.reducedDataUrl || existingRow?.reducedImageDataUrl,
      originalImageDataUrl: originalImgUrl || existingRow?.originalImageDataUrl,
      ocrBaseline: formDraft.ocrBaseline || existingRow?.ocrBaseline,
      manualCorrections: computedManualCorrections,
      originalBytes: formDraft.originalBytes ?? selectedItem?.originalBytes ?? existingRow?.originalBytes,
      reducedBytes: formDraft.reducedBytes ?? selectedItem?.reducedBytes ?? existingRow?.reducedBytes,
      updatedAt: new Date().toISOString(),
    };

    setRecords((prev) => {
      const idxById = prev.findIndex((r) => r.id === recordId);
      if (idxById >= 0) {
        const next = [...prev];
        next[idxById] = { ...prev[idxById], ...savedRecord };
        return next;
      }
      const idxByNo = prev.findIndex(
        (r) => r.passportNumber.toUpperCase() === passportNo
      );
      if (idxByNo >= 0) {
        const next = [...prev];
        next[idxByNo] = { ...prev[idxByNo], ...savedRecord, id: prev[idxByNo].id };
        return next;
      }
      return [...prev, savedRecord];
    });

    setFormDraft((prev) => ({
      ...prev,
      editingId: savedRecord.id,
      cropPhotoDataUrl: cropUrl || null,
      originalImageDataUrl: originalImgUrl,
    }));

    return savedRecord;
  }, [formDraft, liveCropPreview, notify, selectedItem]);

  const handleSubmitFormDraft = (e: React.FormEvent) => {
    e.preventDefault();
    const saved = buildSavedRecordFromDraft();
    if (!saved) return;
    const corrCount = saved.manualCorrections?.length || 0;
    notify(
      corrCount > 0
        ? `Data paspor ${saved.passportNumber} (${saved.fullName}) disimpan (${corrCount} koreksi manual terlacak).`
        : `Data paspor ${saved.passportNumber} (${saved.fullName}) disimpan ke tabel manifest.`
    );
  };

  const handleRecompressAll = async () => {
    if (!queue.length) return;
    setCompressingAll(true);
    try {
      const updated: PassportQueueItem[] = [];
      for (const q of queue) {
        const reduced = await compressImageDataUrl(q.workingDataUrl, compression);
        updated.push({
          ...q,
          reducedDataUrl: reduced.dataUrl,
          reducedBytes: reduced.byteSize,
        });
      }
      setQueue(updated);
      notify("Seluruh gambar antrean berhasil dikompresi ulang.");
    } catch (err) {
      notify(err instanceof Error ? err.message : "Gagal mengompresi gambar.");
    } finally {
      setCompressingAll(false);
    }
  };

  const handleScanAll = async () => {
    const pending = queue.filter((q) => q.ocrStatus !== "DONE");
    const targets = pending.length ? pending : queue;
    if (!targets.length) {
      notify("Unggah file paspor terlebih dahulu.");
      return;
    }
    setScanningAll(true);
    try {
      for (const item of targets) {
        await runOcrForQueueItem(item.id);
      }
      notify(`Pemindaian OCR selesai untuk ${targets.length} halaman.`);
    } finally {
      setScanningAll(false);
    }
  };

  const handleDownloadZip = async () => {
    if (!records.length && !queue.length) {
      notify("Belum ada data manifest atau file paspor untuk diunduh.");
      return;
    }
    setZipBusy(true);
    try {
      const { fileCount, zipName } = await downloadPassportBatchZip(
        records,
        queue,
        (lbl) => setZipStatus(lbl)
      );
      notify(`ZIP siap (${fileCount} file): ${zipName}`);
    } catch (err) {
      notify(err instanceof Error ? err.message : "Gagal membuat file ZIP.");
    } finally {
      setZipBusy(false);
      setZipStatus("");
    }
  };

  const handleExportCsv = () => {
    if (!records.length) {
      notify("Belum ada baris manifest untuk di-export.");
      return;
    }
    const csv = buildPassportManifestCsv(records, recordValidations);
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
    triggerBlobDownload(
      blob,
      `manifest-paspor-jamaah-${new Date().toISOString().slice(0, 10)}.csv`
    );
    notify("CSV UTF-8 BOM berhasil diunduh (siap buka di Excel).");
  };

  const handleLoadSamples = () => {
    setRecords((prev) => {
      const existingNos = new Set(prev.map((r) => r.passportNumber.toUpperCase()));
      const fresh = SAMPLE_PASSPORT_RECORDS.filter(
        (s) => !existingNos.has(s.passportNumber.toUpperCase())
      ).map((s) => ({
        ...s,
        id: `sample-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        updatedAt: new Date().toISOString(),
      }));
      if (!fresh.length) {
        notify("Contoh data sudah ada di tabel manifest.");
        return prev;
      }
      notify(`${fresh.length} contoh data jamaah dimuat.`);
      return [...prev, ...fresh];
    });
  };

  const syncEntriesToBackend = useCallback(
    async (
      targetRecords: PassportManifestRecord[],
      overrides?: {
        targetPassengerId?: number | null;
        visaApplicationId?: number | null;
        replaceMode?: "AUTO" | "RESCAN_REPLACE";
      }
    ) => {
      const validRows = targetRecords.filter(
        (r) => r.fullName.trim() && r.passportNumber.trim()
      );
      if (!validRows.length) {
        notify("Minimal satu baris harus memiliki Nama Lengkap dan No. Paspor.");
        return;
      }

      setSyncBusy(true);
      setErpIntegrationError("");
      try {
        const targetGroup = syncGroupId ? Number(syncGroupId) : null;
        const targetBooking = syncBookingId ? Number(syncBookingId) : null;
        const explicitPax =
          overrides?.targetPassengerId !== undefined
            ? overrides.targetPassengerId
            : validRows.length === 1 &&
              syncTargetPassengerId &&
              syncTargetPassengerId !== "NEW"
            ? Number(syncTargetPassengerId)
            : null;
        const explicitVisa =
          overrides?.visaApplicationId !== undefined
            ? overrides.visaApplicationId
            : validRows.length === 1 && syncVisaId
            ? Number(syncVisaId)
            : null;

        const payloadEntries = validRows.map((r) => {
          const linkedQ = queueRef.current.find((q) => q.id === r.queueItemId);
          const originalImage =
            r.originalImageDataUrl ||
            linkedQ?.originalDataUrl ||
            r.reducedImageDataUrl ||
            linkedQ?.reducedDataUrl ||
            undefined;
          const corrections =
            r.manualCorrections && r.manualCorrections.length > 0
              ? r.manualCorrections
              : r.ocrBaseline
              ? computePassportManualCorrections(r.ocrBaseline, {
                  passportNumber: r.passportNumber,
                  passportType: r.passportType || "",
                  fullName: r.fullName,
                  endorsementName: r.endorsementName || "",
                  nationality: r.nationality,
                  gender: r.gender,
                  placeOfBirth: r.placeOfBirth,
                  dateOfBirth: r.dateOfBirth,
                  issueDate: r.issueDate,
                  expiryDate: r.expiryDate,
                  issuingOffice: r.issuingOffice,
                  registrationNo: r.registrationNo,
                  personalNumber: r.personalNumber || "",
                })
              : [];

          const rowVal = recordValidations[r.id];
          return {
            manifestRecordId: r.id,
            id: r.id,
            targetPassengerId: explicitPax ?? undefined,
            groupId: targetGroup,
            bookingId: targetBooking,
            visaApplicationId: explicitVisa ?? undefined,
            createVisaDraftIfMissing: createVisaDraftIfMissing && Boolean(targetBooking),
            replaceMode: overrides?.replaceMode || replaceMode,
            fullName: r.fullName,
            endorsementName: r.endorsementName,
            passportNumber: r.passportNumber,
            passportType: r.passportType || "P",
            nationality: normalizeNationalityCode(r.nationality) || "ID",
            gender: r.gender === "P" ? "F" : r.gender === "L" ? "M" : "",
            placeOfBirth: r.placeOfBirth,
            dateOfBirth: r.dateOfBirth,
            issueDate: r.issueDate,
            expiryDate: r.expiryDate,
            issuingOffice: r.issuingOffice,
            registrationNo: r.registrationNo,
            personalNumber: r.personalNumber || "",
            mrzLine1: r.mrzLine1,
            mrzLine2: r.mrzLine2,
            mrzValid: r.mrzValid,
            manuallyConfirmed: Boolean(r.manuallyConfirmed),
            validationStatus: rowVal?.status || null,
            validationSummary: rowVal?.summary || null,
            sourceFileName: r.sourceFileName,
            originalImageDataUrl: originalImage,
            ocrConfidence: linkedQ?.parsed?.ocrConfidence ?? null,
            manualCorrections: corrections,
            erpIntakeId: r.erpIntakeId ?? undefined,
            erpDocumentId: r.erpDocumentId ?? undefined,
          };
        });

        const res = await apiFetch("/api/umrah/passport-integration/sync", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            groupId: targetGroup,
            bookingId: targetBooking,
            entries: payloadEntries,
          }),
        });

        // Graceful fallback if authenticated ERP integration route isn't available
        if ((res.status === 401 || res.status === 404) && onSyncRecordsToErp) {
          await onSyncRecordsToErp(validRows, targetGroup);
          const ids = new Set(validRows.map((x) => x.id));
          setRecords((prev) =>
            prev.map((r) => (ids.has(r.id) ? { ...r, syncedToErp: true } : r))
          );
          return;
        }

        const json = await res.json().catch(() => null);
        if (!res.ok) {
          const msg =
            (json && typeof json.error === "string" && json.error) ||
            `Gagal integrasi paspor ke ERP (HTTP ${res.status}).`;
          setErpIntegrationError(msg);
          notify(msg);
          return;
        }

        const resultList = Array.isArray(json?.results) ? json.results : [];
        const byManifestId = new Map<
          string,
          {
            passengerId: number;
            passengerAction: "REUSED" | "CREATED";
            bookingId: number | null;
            visaApplicationId: number | null;
            visaAction: string;
            passportVersion: number | null;
            pgDocumentId: number | null;
            ocrIntakeId: number | null;
            originalImageUrl: string | null;
          }
        >();
        for (const item of resultList) {
          if (item?.manifestRecordId) {
            byManifestId.set(String(item.manifestRecordId), item);
          }
        }

        setRecords((prev) =>
          prev.map((r) => {
            const matched = byManifestId.get(r.id);
            if (!matched) return r;
            return {
              ...r,
              syncedToErp: true,
              linkedPassengerId: matched.passengerId,
              linkedBookingId: matched.bookingId,
              linkedVisaApplicationId: matched.visaApplicationId,
              erpPassportVersion: matched.passportVersion,
              erpDocumentId: matched.pgDocumentId,
              erpIntakeId: matched.ocrIntakeId,
              erpOriginalImageUrl: matched.originalImageUrl,
            };
          })
        );

        const reusedCount = resultList.filter(
          (r: { passengerAction?: string }) => r.passengerAction === "REUSED"
        ).length;
        const createdCount = resultList.filter(
          (r: { passengerAction?: string }) => r.passengerAction === "CREATED"
        ).length;
        const visaLinked = resultList.filter(
          (r: { visaApplicationId?: number | null }) => r.visaApplicationId != null
        ).length;
        const corrTotal = resultList.reduce(
          (sum: number, r: { manualCorrectionsCount?: number }) =>
            sum + (r.manualCorrectionsCount || 0),
          0
        );

        notify(
          `Integrasi ERP selesai (${resultList.length} paspor): ${reusedCount} reuse jamaah, ${createdCount} jamaah baru, ${visaLinked} link/draft visa, ${corrTotal} koreksi manual dicatat.`
        );

        await Promise.all([
          loadErpIntegrationContext(),
          Promise.resolve(onErpDataChanged?.()),
        ]);
      } catch (err) {
        const msg =
          err instanceof Error
            ? err.message
            : "Gagal menghubungkan data paspor ke ERP.";
        setErpIntegrationError(msg);
        notify(msg);
      } finally {
        setSyncBusy(false);
      }
    },
    [
      createVisaDraftIfMissing,
      loadErpIntegrationContext,
      notify,
      onErpDataChanged,
      onSyncRecordsToErp,
      recordValidations,
      replaceMode,
      syncBookingId,
      syncGroupId,
      syncTargetPassengerId,
      syncVisaId,
    ]
  );

  const handleIntegrateFormDraftToErp = async () => {
    if (formMatchResolution.kind === "CONFLICT") {
      setErpIntegrationError(formMatchResolution.conflict);
      notify(formMatchResolution.conflict);
      return;
    }
    const saved = buildSavedRecordFromDraft();
    if (!saved) return;
    await syncEntriesToBackend([saved]);
  };

  const handleSyncToErp = async () => {
    if (!records.length) return;
    await syncEntriesToBackend(records);
  };

  return (
    <div className="space-y-4">
      {/* Header Summary Strip */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 bg-gradient-to-r from-[#0F172A] to-[#1E293B] p-4 text-white">
        <div>
          <div className="flex items-center gap-2">
            <span className="inline-flex h-8 w-8 items-center justify-center rounded-lg bg-[#F97316] text-white">
              <ScanLine size={16} />
            </span>
            <div>
              <h2 className="text-sm font-black tracking-tight">
                Scan Paspor Indonesia &amp; Manifest Jamaah (MRZ TD3)
              </h2>
              <p className="text-[11px] text-slate-300">
                Upload PDF multi-halaman atau foto paspor (maks. 20 MB/file), rotasi &amp; crop pas foto, OCR otomatis, kompres ukuran, dan unduh ZIP.
              </p>
            </div>
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2 text-[11px]">
          <span className="inline-flex items-center gap-1 rounded-full bg-white/10 px-2.5 py-1 font-semibold text-emerald-300">
            <Save size={12} /> {saveStateLabel}
          </span>
          <span className="rounded-full bg-white/10 px-2.5 py-1 font-semibold">
            {records.length} Jamaah · {mrzValidCount} MRZ Verified · {manualConfirmedCount} Confirmed Manual
          </span>
          {records.length > 0 && (
            <span className="rounded-full bg-white/10 px-2.5 py-1 font-semibold text-sky-200">
              Validasi ({validationPolicy.minValidityMonths} Bln): {validationCounts.valid} Valid
              {validationCounts.warning > 0 ? ` · ${validationCounts.warning} Warning` : ""}
              {validationCounts.review > 0 ? ` · ${validationCounts.review} Review` : ""}
              {validationCounts.invalid > 0 ? ` · ${validationCounts.invalid} Invalid` : ""}
            </span>
          )}
          {sizeStats.originalTotal > 0 && (
            <span className="rounded-full bg-[#F97316]/25 px-2.5 py-1 font-semibold text-orange-200">
              Hemat {sizeStats.savedPct}% ({formatBytesCompact(sizeStats.originalTotal)} → {formatBytesCompact(sizeStats.reducedTotal)})
            </span>
          )}
        </div>
      </div>

      {/* Scan Workflow Progress Stepper */}
      <PassportScanWorkflowBar
        queueCount={queue.length}
        selectedItem={selectedItem}
        validation={formValidation}
        manuallyConfirmed={formDraft.manuallyConfirmed}
        isSaved={Boolean(formDraft.editingId)}
      />

      {/* Upload Drop Zone & Compression Controls */}
      <div className="grid grid-cols-1 gap-3 lg:grid-cols-3">
        <div
          onDragOver={(e) => {
            e.preventDefault();
            setIsDragging(true);
          }}
          onDragLeave={() => setIsDragging(false)}
          onDrop={(e) => {
            e.preventDefault();
            setIsDragging(false);
            if (e.dataTransfer?.files?.length) {
              void handleFilesSelected(e.dataTransfer.files);
            }
          }}
          onClick={() => fileInputRef.current?.click()}
          className={`lg:col-span-2 flex cursor-pointer flex-col items-center justify-center rounded-xl border-2 border-dashed p-4 sm:p-5 text-center transition ${
            isDragging
              ? "border-[#F97316] bg-orange-50/70"
              : "border-slate-300 bg-white hover:border-[#0F172A] hover:bg-slate-50/60"
          }`}
        >
          <input
            ref={fileInputRef}
            type="file"
            multiple
            accept="image/jpeg,image/png,image/webp,application/pdf,application/zip,application/x-zip-compressed,.jpg,.jpeg,.png,.webp,.pdf,.zip"
            className="hidden"
            onChange={(e) => {
              if (e.target.files?.length) {
                void handleFilesSelected(e.target.files);
              }
              e.target.value = "";
            }}
          />
          <input
            ref={cameraInputRef}
            type="file"
            accept="image/*"
            capture="environment"
            className="hidden"
            onChange={(e) => {
              if (e.target.files?.length) {
                void handleFilesSelected(e.target.files);
              }
              e.target.value = "";
            }}
          />
          {importingFiles ? (
            <div className="flex flex-col items-center gap-2 py-2">
              <Loader2 size={26} className="animate-spin text-[#F97316]" />
              <div className="text-xs font-bold text-slate-800">
                {importStatusText || "Memproses file..."}
              </div>
              <div className="text-[11px] text-slate-500">
                PDF multi-halaman &amp; arsip ZIP diekstrak otomatis di browser
              </div>
            </div>
          ) : (
            <>
              <div className="mb-2 flex h-10 w-10 items-center justify-center rounded-xl bg-slate-100 text-[#0F172A]">
                <Upload size={20} />
              </div>
              <div className="text-xs font-bold text-[#0F172A]">
                Drag &amp; Drop atau Pilih Metode Input Paspor
              </div>
              <p className="mt-1 max-w-xl text-[11px] text-slate-500">
                Mendukung <strong>JPG, PNG, WEBP, PDF Multi-Halaman, ZIP</strong> (maks. <strong>20 MB/file</strong>) atau foto langsung via <strong>Kamera</strong>.
              </p>
              <div
                onClick={(e) => e.stopPropagation()}
                className="mt-3 flex flex-wrap items-center justify-center gap-2"
              >
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg bg-[#0F172A] px-3.5 py-2 text-xs font-bold text-white hover:bg-[#1e293b]"
                >
                  <Upload size={14} /> Pilih File / PDF / ZIP
                </button>
                <button
                  type="button"
                  onClick={() => setCameraModalOpen(true)}
                  className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg bg-[#F97316] px-3.5 py-2 text-xs font-bold text-white hover:bg-[#ea580c]"
                >
                  <Camera size={14} /> Buka Kamera
                </button>
              </div>
              <label
                onClick={(e) => e.stopPropagation()}
                className="mt-2.5 inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1 text-[11px] font-semibold text-slate-700"
              >
                <input
                  type="checkbox"
                  checked={autoScanOnUpload}
                  onChange={(e) => setAutoScanOnUpload(e.target.checked)}
                  className="h-3.5 w-3.5 accent-[#F97316]"
                />
                Otomatis baca OCR &amp; auto-crop pas foto saat upload
              </label>
            </>
          )}
        </div>

        {/* Compression Settings Panel */}
        <div className="rounded-xl border border-slate-200 bg-white p-4 space-y-3">
          <div className="flex items-center justify-between">
            <h3 className="text-xs font-black uppercase tracking-wider text-[#0F172A]">
              Kompresi (Reduce Size)
            </h3>
            <span className="text-[10.5px] font-bold text-[#F97316]">
              {sizeStats.savedPct > 0 ? `Hemat ${sizeStats.savedPct}%` : "Auto JPEG"}
            </span>
          </div>

          <div className="space-y-1">
            <div className="flex justify-between text-[11px] text-slate-600">
              <span>Kualitas JPEG</span>
              <strong className="font-mono">{Math.round(compression.quality * 100)}%</strong>
            </div>
            <input
              type="range"
              min={30}
              max={95}
              step={5}
              value={Math.round(compression.quality * 100)}
              onChange={(e) =>
                setCompression((c) => ({ ...c, quality: Number(e.target.value) / 100 }))
              }
              className="w-full accent-[#F97316]"
            />
          </div>

          <div className="space-y-1">
            <div className="flex justify-between text-[11px] text-slate-600">
              <span>Resolusi Maksimal</span>
              <strong className="font-mono">{compression.maxDimension} px</strong>
            </div>
            <input
              type="range"
              min={800}
              max={2400}
              step={100}
              value={compression.maxDimension}
              onChange={(e) =>
                setCompression((c) => ({ ...c, maxDimension: Number(e.target.value) }))
              }
              className="w-full accent-[#0F172A]"
            />
          </div>

          <div className="flex items-center justify-between rounded-lg bg-slate-50 px-2.5 py-1.5 text-[11px] font-mono text-slate-600">
            <span>Asli: {formatBytesCompact(sizeStats.originalTotal)}</span>
            <ArrowRight size={12} className="text-slate-400" />
            <span className="font-bold text-emerald-700">
              {formatBytesCompact(sizeStats.reducedTotal)}
            </span>
          </div>

          <button
            type="button"
            disabled={!queue.length || compressingAll}
            onClick={() => void handleRecompressAll()}
            className="w-full inline-flex items-center justify-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-[11px] font-bold text-[#0F172A] hover:bg-slate-50 disabled:opacity-50"
          >
            {compressingAll ? <Loader2 size={13} className="animate-spin" /> : <ImageIcon size={13} />}
            Terapkan Kompresi ke Semua
          </button>
        </div>
      </div>

      {/* File Validation Alerts */}
      {uploadErrors.length > 0 && (
        <div className="rounded-xl border border-rose-200 bg-rose-50 p-3 text-xs text-rose-800">
          <div className="flex items-start justify-between gap-2">
            <div className="space-y-1">
              <div className="flex items-center gap-1.5 font-bold">
                <AlertCircle size={14} /> Beberapa file tidak dapat diproses:
              </div>
              {uploadErrors.map((err, i) => (
                <div key={i} className="pl-5 text-[11px]">• {err}</div>
              ))}
            </div>
            <button
              type="button"
              onClick={() => setUploadErrors([])}
              className="rounded p-1 hover:bg-rose-100"
              aria-label="Tutup peringatan"
            >
              <X size={13} />
            </button>
          </div>
        </div>
      )}

      {/* Horizontal Queue Strip (only when files are uploaded) */}
      {queue.length > 0 && (
        <div className="rounded-xl border border-slate-200 bg-white">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 px-3.5 py-2.5">
            <div>
              <div className="text-xs font-black text-[#0F172A]">
                Antrean Halaman Uploaded ({queue.length})
              </div>
              <div className="text-[10.5px] text-slate-500">
                Klik halaman untuk preview, rotasi, crop ulang &amp; mencocokkan ke Form Data Paspor
              </div>
            </div>
            <button
              type="button"
              disabled={scanningAll}
              onClick={() => void handleScanAll()}
              className="inline-flex items-center gap-1 rounded-lg bg-[#F97316] px-3 py-1.5 text-[11px] font-bold text-white hover:bg-[#ea580c] disabled:opacity-50"
            >
              {scanningAll ? (
                <Loader2 size={12} className="animate-spin" />
              ) : (
                <ScanLine size={12} />
              )}
              {scanningAll ? "Membaca OCR..." : "Scan OCR Semua"}
            </button>
          </div>
          <div className="flex gap-2 overflow-x-auto p-2.5">
            {queue.map((item) => {
              const active = selectedItem?.id === item.id;
              const itemPct =
                item.originalBytes > 0
                  ? Math.max(
                      0,
                      Math.round(
                        ((item.originalBytes - item.reducedBytes) / item.originalBytes) * 100
                      )
                    )
                  : 0;
              return (
                <div
                  key={item.id}
                  onClick={() => {
                    setSelectedQueueId(item.id);
                    syncFormFromQueueItem(item);
                  }}
                  className={`flex w-[235px] shrink-0 cursor-pointer gap-2 rounded-lg border p-2 transition ${
                    active
                      ? "border-[#F97316] bg-orange-50/55 shadow-sm"
                      : "border-slate-200/80 hover:bg-slate-50"
                  }`}
                >
                  <img
                    src={item.workingDataUrl}
                    alt={item.fileName}
                    className="h-14 w-11 shrink-0 rounded border border-slate-200 bg-slate-100 object-cover"
                  />
                  <div className="min-w-0 flex-1 space-y-0.5">
                    <div className="flex items-start justify-between gap-1">
                      <div
                        className="truncate text-[11px] font-bold text-[#0F172A]"
                        title={item.fileName}
                      >
                        {item.fileName}
                      </div>
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          setQueue((prev) => prev.filter((x) => x.id !== item.id));
                        }}
                        title="Hapus dari antrean"
                        className="shrink-0 rounded p-0.5 text-slate-400 hover:bg-rose-50 hover:text-rose-600"
                      >
                        <X size={12} />
                      </button>
                    </div>
                    <div className="flex flex-wrap items-center gap-1">
                      <span className="rounded bg-slate-100 px-1 py-0.5 text-[9px] font-bold text-slate-700">
                        Hal.{item.pageNumber}/{item.totalPages}
                      </span>
                      <span
                        className={`rounded border px-1 py-0.5 text-[9px] font-bold ${kindBadgeClasses(
                          item.pageKind
                        )}`}
                      >
                        {item.pageKind === "ENDORSEMENT"
                          ? "Endors"
                          : item.pageKind === "IDENTITAS"
                          ? "Bio"
                          : "Lain"}
                      </span>
                      {item.cropPhotoDataUrl && (
                        <span className="rounded bg-emerald-100 px-1 py-0.5 text-[9px] font-bold text-emerald-800">
                          Foto ✓
                        </span>
                      )}
                      {item.qualityReport && (
                        <span
                          className={`rounded border px-1 py-0.5 text-[9px] font-bold ${qualityStatusBadgeClasses(
                            item.qualityReport.status
                          )}`}
                        >
                          {qualityStatusShortLabel(item.qualityReport.status)}
                        </span>
                      )}
                    </div>
                    <div className="flex items-center justify-between text-[9.5px] text-slate-500">
                      <span className="font-mono">
                        {formatBytesCompact(item.reducedBytes)}{" "}
                        {itemPct > 0 ? `(-${itemPct}%)` : ""}
                      </span>
                      <span
                        className={`font-bold ${
                          item.ocrStatus === "DONE"
                            ? "text-emerald-700"
                            : item.ocrStatus === "PROCESSING"
                            ? "text-blue-700"
                            : item.ocrStatus === "ERROR"
                            ? "text-rose-600"
                            : "text-slate-400"
                        }`}
                      >
                        {item.ocrStatus === "PROCESSING"
                          ? `${item.ocrProgress}%`
                          : item.ocrStatus === "DONE"
                          ? "OCR OK"
                          : item.ocrStatus === "ERROR"
                          ? "Error"
                          : "Idle"}
                      </span>
                    </div>
                    {item.ocrStatus === "PROCESSING" && (
                      <div className="h-1 w-full overflow-hidden rounded-full bg-slate-200">
                        <div
                          className="h-full bg-[#F97316] transition-all"
                          style={{ width: `${item.ocrProgress}%` }}
                        />
                      </div>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* Main Split Workbench: Canvas Preview + Form Data Paspor */}
      <div className="grid grid-cols-1 gap-3 lg:grid-cols-12">
        {selectedItem && (
          <div className="lg:col-span-7 rounded-xl border border-slate-200 bg-white p-3.5 space-y-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-1.5">
                  <span className="truncate text-xs font-black text-[#0F172A]">
                    {selectedItem.fileName} (Hal. {selectedItem.pageNumber})
                  </span>
                  <span
                    className={`rounded border px-2 py-0.5 text-[10px] font-bold ${kindBadgeClasses(
                      selectedItem.pageKind
                    )}`}
                  >
                    {kindLabel(selectedItem.pageKind)}
                  </span>
                </div>
                <div className="flex flex-wrap items-center gap-2 text-[11px] text-slate-500">
                  <span>
                    Status OCR: <strong>{selectedItem.ocrMessage}</strong> · Rotasi:{" "}
                    {selectedItem.rotationDeg}°
                  </span>
                  {selectedItem.parsed && (
                    <PassportVerificationBadges
                      compact
                      ocrExtracted={selectedItem.parsed.verification.ocrExtracted}
                      mrzVerified={selectedItem.parsed.verification.mrzVerified}
                      manuallyConfirmed={false}
                    />
                  )}
                </div>
              </div>
              <div className="flex flex-wrap items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => void handleRotateSelected("left")}
                  className="inline-flex min-h-[34px] sm:min-h-0 items-center gap-1 rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 sm:px-2 sm:py-1 text-[11px] font-semibold text-slate-700 hover:bg-slate-50"
                  title="Putar 90° ke Kiri"
                >
                  <RotateCcw size={12} /> 90°
                </button>
                <button
                  type="button"
                  onClick={() => void handleRotateSelected("right")}
                  className="inline-flex min-h-[34px] sm:min-h-0 items-center gap-1 rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 sm:px-2 sm:py-1 text-[11px] font-semibold text-slate-700 hover:bg-slate-50"
                  title="Putar 90° ke Kanan"
                >
                  <RotateCw size={12} /> 90°
                </button>
                <button
                  type="button"
                  onClick={() => setCropMode((v) => !v)}
                  className={`inline-flex min-h-[34px] sm:min-h-0 items-center gap-1 rounded-lg border px-2.5 py-1.5 sm:px-2 sm:py-1 text-[11px] font-bold transition ${
                    cropMode
                      ? "border-[#F97316] bg-orange-50 text-orange-700"
                      : "border-slate-300 bg-white text-slate-700 hover:bg-slate-50"
                  }`}
                >
                  <Crop size={12} /> {cropMode ? "Crop Aktif" : "Crop"}
                </button>
                <button
                  type="button"
                  disabled={autoCropBusy}
                  onClick={() => void handleAutoCropSelected()}
                  className="inline-flex min-h-[34px] sm:min-h-0 items-center gap-1 rounded-lg border border-emerald-300 bg-emerald-50 px-2.5 py-1.5 sm:px-2 sm:py-1 text-[11px] font-bold text-emerald-800 hover:bg-emerald-100 disabled:opacity-50"
                >
                  {autoCropBusy ? (
                    <Loader2 size={12} className="animate-spin" />
                  ) : (
                    <Sparkles size={12} />
                  )}
                  Auto Crop
                </button>
                <button
                  type="button"
                  disabled={selectedItem.ocrStatus === "PROCESSING"}
                  onClick={() => void runOcrForQueueItem(selectedItem.id)}
                  className="inline-flex min-h-[34px] sm:min-h-0 items-center gap-1 rounded-lg bg-[#0F172A] px-2.5 py-1.5 sm:py-1 text-[11px] font-bold text-white hover:bg-[#1e293b] disabled:opacity-50"
                >
                  {selectedItem.ocrStatus === "PROCESSING" ? (
                    <Loader2 size={12} className="animate-spin" />
                  ) : (
                    <ScanLine size={12} />
                  )}
                  Baca Ulang OCR
                </button>
              </div>
            </div>

            <PassportOcrStatusBanner item={selectedItem} scanningAll={scanningAll} />

            <PassportQualityBanner
              report={selectedItem.qualityReport}
              busy={qualityBusy}
              cornerMode={cornerMode}
              onToggleCornerMode={() => setCornerMode((v) => !v)}
              onAutoRotate={(deg) => void handleAutoRotateSelected(deg)}
              onApplyPerspective={() => void handleApplyPerspectiveSelected()}
              onApplyAllAiSuggestions={() => void handleApplyAllAiSuggestions()}
              onRecheck={() => void handleCheckQualitySelected()}
            />

            <InteractivePassportCanvas
              imageUrl={selectedItem.workingDataUrl}
              cropMode={cropMode && !cornerMode}
              cropRect={selectedItem.cropRect}
              onCropRectChange={(rect) =>
                setQueue((prev) =>
                  prev.map((q) =>
                    q.id === selectedItem.id ? { ...q, cropRect: rect } : q
                  )
                )
              }
              cornerMode={cornerMode}
              cornerQuad={
                selectedItem.cornerOverride || selectedItem.qualityReport?.corners || null
              }
              onCornerQuadChange={(quad) =>
                setQueue((prev) =>
                  prev.map((q) =>
                    q.id === selectedItem.id ? { ...q, cornerOverride: quad } : q
                  )
                )
              }
            />

            <div className="flex flex-wrap items-center justify-between gap-2 text-[11px]">
              <div className="text-slate-500">
                Seret kotak di atas foto wajah untuk menyesuaikan, lalu klik{" "}
                <strong>Simpan Crop</strong>.
              </div>
              <button
                type="button"
                onClick={() => void handleSaveCrop()}
                className="inline-flex items-center gap-1 rounded-lg bg-[#F97316] px-2.5 py-1 text-[11px] font-bold text-white hover:bg-[#ea580c]"
              >
                <Save size={12} /> Simpan Crop Manual
              </button>
            </div>

            {selectedItem.parsed?.mrzLine1 && (
              <div className="rounded-lg bg-slate-900 p-2 font-mono text-[10px] leading-snug text-emerald-300 break-all">
                <div className="mb-0.5 flex items-center justify-between text-[9px] uppercase tracking-wider text-slate-400">
                  <span>MRZ TD3 Terbaca (44 Karakter · Modulo 10 / 7-3-1)</span>
                  <span
                    className={
                      selectedItem.parsed.mrzValid
                        ? "font-bold text-emerald-400"
                        : "font-bold text-amber-400"
                    }
                  >
                    {selectedItem.parsed.mrzValid
                      ? "MRZ VALID ✓"
                      : "PERLU CEK MANUAL"}
                  </span>
                </div>
                <div>{selectedItem.parsed.mrzLine1}</div>
                <div>{selectedItem.parsed.mrzLine2}</div>
                <div className="mt-1.5 flex flex-wrap gap-1.5 text-[9px]">
                  {[
                    ["Paspor", selectedItem.parsed.checks.passportNoOk],
                    ["Tgl Lahir", selectedItem.parsed.checks.dobOk],
                    ["Habis", selectedItem.parsed.checks.expiryOk],
                    ["Opsional/NIK", selectedItem.parsed.checks.personalNoOk],
                    ["Composite", selectedItem.parsed.checks.compositeOk],
                  ].map(([lbl, ok]) => (
                    <span
                      key={String(lbl)}
                      className={`rounded px-1.5 py-0.5 font-bold ${
                        ok === true
                          ? "bg-emerald-500/20 text-emerald-300"
                          : ok === false
                          ? "bg-amber-500/25 text-amber-300"
                          : "bg-white/10 text-slate-300"
                      }`}
                    >
                      {String(lbl)}: {ok === true ? "OK" : ok === false ? "CEK" : "—"}
                    </span>
                  ))}
                </div>
              </div>
            )}
          </div>
        )}

        {/* FORM DATA PASPOR — Auto-Matched Side-by-Side Panel */}
        <form
          onSubmit={handleSubmitFormDraft}
          className={`${
            selectedItem ? "lg:col-span-5" : "lg:col-span-12"
          } rounded-xl border border-slate-200 bg-white p-4 space-y-3`}
        >
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-2.5">
            <div>
              <h3 className="text-sm font-black text-[#0F172A]">
                Form Data Paspor
              </h3>
              <p className="text-[10.5px] text-slate-500">
                {selectedItem
                  ? `Tersambung ke: ${formDraft.sourceFileName}`
                  : "Upload file paspor atau buka kamera di atas agar terisi otomatis."}
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-1.5">
              <PassportValidationBadge
                status={formValidation.status}
                title={formValidation.summary}
              />
              <PassportVerificationBadges
                ocrExtracted={formDraft.ocrExtracted}
                mrzVerified={formDraft.mrzVerified}
                manuallyConfirmed={formDraft.manuallyConfirmed}
              />
              <span
                className={`rounded-full px-2.5 py-0.5 text-[10px] font-bold ${
                  formDraft.editingId
                    ? "bg-blue-100 text-blue-800"
                    : "bg-orange-100 text-orange-800"
                }`}
              >
                {formDraft.editingId ? "Edit Tersimpan" : "Data Baru"}
              </span>
            </div>
          </div>

          <PassportOcrStatusBanner item={selectedItem} scanningAll={scanningAll} />

          <PassportExpiryWarningBanner
            expiryDate={formDraft.expiryDate}
            validation={formValidation}
            policy={validationPolicy}
          />

          <ExtractedPassportPreviewStrip draft={formDraft} />

          <MrzCheckSummaryStrip
            mrzValid={formDraft.mrzValid}
            checks={formDraft.mrzChecks}
          />

          <MrzTd3BreakdownTable
            line1={formDraft.mrzLine1}
            line2={formDraft.mrzLine2}
          />

          <PassportFieldAuditPanel draft={formDraft} />

          <PassportValidationPanel
            validation={formValidation}
            policy={validationPolicy}
            onPolicyChange={setValidationPolicy}
          />

          {/* Paste / Parse MRZ TD3 Manual (2 baris atau 1 baris 88 karakter) */}
          <div className="space-y-1.5 rounded-xl border border-slate-200 bg-slate-50 p-2.5">
            <label className="block text-[10.5px] font-bold text-slate-600">
              Paste / Parse MRZ TD3 Manual (2 baris atau 1 baris 88 karakter)
            </label>
            <div className="flex flex-col gap-1.5 sm:flex-row sm:items-stretch">
              <textarea
                rows={2}
                value={mrzPasteInput}
                onChange={(e) => setMrzPasteInput(e.target.value.toUpperCase())}
                onPaste={(e) => {
                  const pasted = e.clipboardData.getData("text");
                  if (pasted && pasted.replace(/\s+/g, "").length >= 80) {
                    setTimeout(() => applyParsedMrzInput(pasted), 0);
                  }
                }}
                placeholder={"P<IDNSANTOSO<<BUDI<<<<<<<<<<<<<<<<<<<<<<<<<<\nC4829104<8IDN8405140M3308109<<<<<<<<<<<<<<04"}
                className="min-w-0 flex-1 resize-none rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 font-mono text-[10px] leading-snug text-slate-800 uppercase outline-none focus:border-orange-500"
              />
              <button
                type="button"
                onClick={handleParseManualMrz}
                className="inline-flex shrink-0 items-center justify-center gap-1 rounded-lg bg-[#0F172A] px-3 py-1.5 text-[10.5px] font-bold text-white hover:bg-[#1e293b]"
              >
                <ScanLine size={12} />
                Parse MRZ
              </button>
            </div>
          </div>

          {/* Pas Foto (Hasil Crop) */}
          <div className="flex flex-wrap items-center gap-3 rounded-xl border border-slate-200 bg-slate-50 p-2.5">
            <div className="flex h-24 w-20 shrink-0 items-center justify-center overflow-hidden rounded-lg border border-dashed border-slate-300 bg-white">
              {formDraft.cropPhotoDataUrl || liveCropPreview ? (
                <img
                  src={formDraft.cropPhotoDataUrl || liveCropPreview || ""}
                  alt="Pas Foto (Hasil Crop)"
                  className="h-full w-full object-cover"
                />
              ) : (
                <ImageIcon size={20} className="text-slate-300" />
              )}
            </div>
            <div className="min-w-0 flex-1 space-y-1.5">
              <div>
                <div className="text-xs font-bold text-[#0F172A]">
                  Pas Foto (Hasil Crop)
                </div>
                <p className="text-[10.5px] text-slate-500">
                  Akan ditampilkan di tabel manifest &amp; disertakan dalam ZIP.
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-1.5">
                <button
                  type="button"
                  disabled={!selectedItem || autoCropBusy}
                  onClick={() => void handleAutoCropSelected()}
                  className="inline-flex items-center gap-1 rounded-lg bg-[#0F172A] px-2.5 py-1 text-[10.5px] font-bold text-white hover:bg-[#1e293b] disabled:opacity-40"
                >
                  {autoCropBusy ? (
                    <Loader2 size={11} className="animate-spin" />
                  ) : (
                    <Sparkles size={11} />
                  )}
                  Auto Crop
                </button>
                <button
                  type="button"
                  disabled={!formDraft.cropPhotoDataUrl && !liveCropPreview}
                  onClick={() => void handleDownloadCrop()}
                  className="inline-flex items-center gap-1 rounded-lg border border-slate-300 bg-white px-2.5 py-1 text-[10.5px] font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-40"
                >
                  <Download size={11} /> Unduh
                </button>
                <button
                  type="button"
                  disabled={!formDraft.cropPhotoDataUrl && !liveCropPreview}
                  onClick={handleResetCrop}
                  className="inline-flex items-center gap-1 rounded-lg border border-slate-300 bg-white px-2.5 py-1 text-[10.5px] font-semibold text-rose-600 hover:bg-rose-50 disabled:opacity-40"
                >
                  Reset
                </button>
              </div>
            </div>
          </div>

          <div
            className={`grid grid-cols-1 gap-2.5 text-xs ${
              selectedItem ? "sm:grid-cols-2" : "sm:grid-cols-2 lg:grid-cols-3"
            }`}
          >
            <label className="space-y-1">
              <div className="flex items-center justify-between gap-1">
                <span className="text-[11px] font-bold text-slate-700">
                  No. Paspor *
                </span>
                {fieldConfidenceChip(formDraft.fieldConfidences, "passportNumber")}
              </div>
              <input
                required
                value={formDraft.passportNumber}
                onChange={(e) =>
                  setFormDraft((f) => ({
                    ...f,
                    passportNumber: e.target.value.toUpperCase(),
                    manuallyConfirmed: false,
                    manuallyConfirmedAt: undefined,
                  }))
                }
                placeholder="Cth: X5291130"
                className={`w-full rounded-lg border px-2.5 py-1.5 font-mono uppercase focus:border-[#F97316] focus:outline-none ${
                  formDraft.fieldConfidences?.passportNumber?.status === "MISMATCH"
                    ? "border-rose-400 bg-rose-50/40"
                    : formDraft.fieldConfidences?.passportNumber?.uncertain
                    ? "border-amber-400 bg-amber-50/35"
                    : "border-slate-300"
                }`}
              />
            </label>

            <label className="space-y-1">
              <div className="flex items-center justify-between gap-1">
                <span className="text-[11px] font-bold text-slate-700">
                  Tipe Paspor
                </span>
                {fieldConfidenceChip(formDraft.fieldConfidences, "passportType")}
              </div>
              <input
                value={formDraft.passportType}
                onChange={(e) =>
                  setFormDraft((f) => ({
                    ...f,
                    passportType: e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, "").slice(0, 3),
                    manuallyConfirmed: false,
                    manuallyConfirmedAt: undefined,
                  }))
                }
                placeholder="P / PD / PO"
                className={`w-full rounded-lg border px-2.5 py-1.5 font-mono uppercase focus:border-[#F97316] focus:outline-none ${
                  formDraft.fieldConfidences?.passportType?.status === "MISMATCH"
                    ? "border-rose-400 bg-rose-50/40"
                    : formDraft.fieldConfidences?.passportType?.uncertain
                    ? "border-amber-400 bg-amber-50/35"
                    : "border-slate-300"
                }`}
              />
            </label>

            <label className="space-y-1">
              <div className="flex items-center justify-between gap-1">
                <span className="text-[11px] font-bold text-slate-700">
                  Kewarganegaraan (WN)
                </span>
                {fieldConfidenceChip(formDraft.fieldConfidences, "nationality")}
              </div>
              <input
                value={formDraft.nationality}
                onChange={(e) =>
                  setFormDraft((f) => ({
                    ...f,
                    nationality: e.target.value.toUpperCase(),
                    manuallyConfirmed: false,
                    manuallyConfirmedAt: undefined,
                  }))
                }
                placeholder="ID / MYS / SGP"
                className={`w-full rounded-lg border px-2.5 py-1.5 uppercase focus:border-[#F97316] focus:outline-none ${
                  formDraft.fieldConfidences?.nationality?.status === "MISMATCH"
                    ? "border-rose-400 bg-rose-50/40"
                    : formDraft.fieldConfidences?.nationality?.uncertain
                    ? "border-amber-400 bg-amber-50/35"
                    : "border-slate-300"
                }`}
              />
            </label>

            <label className="space-y-1">
              <div className="flex items-center justify-between gap-1">
                <span className="text-[11px] font-bold text-slate-700">
                  Jenis Kelamin
                </span>
                {fieldConfidenceChip(formDraft.fieldConfidences, "gender")}
              </div>
              <select
                value={formDraft.gender}
                onChange={(e) =>
                  setFormDraft((f) => ({
                    ...f,
                    gender: e.target.value as "P" | "L" | "",
                    manuallyConfirmed: false,
                    manuallyConfirmedAt: undefined,
                  }))
                }
                className={`w-full rounded-lg border bg-white px-2.5 py-1.5 uppercase focus:border-[#F97316] focus:outline-none ${
                  formDraft.fieldConfidences?.gender?.status === "MISMATCH"
                    ? "border-rose-400 bg-rose-50/40"
                    : formDraft.fieldConfidences?.gender?.uncertain
                    ? "border-amber-400 bg-amber-50/35"
                    : "border-slate-300"
                }`}
              >
                <option value="">— BELUM TERBACA —</option>
                <option value="P">P / F (PEREMPUAN)</option>
                <option value="L">L / M (LAKI-LAKI)</option>
              </select>
            </label>

            <label
              className={`space-y-1 ${
                selectedItem ? "sm:col-span-2" : "sm:col-span-2 lg:col-span-3"
              }`}
            >
              <div className="flex items-center justify-between gap-1">
                <span className="text-[11px] font-bold text-slate-700">
                  Nama Lengkap *
                </span>
                {fieldConfidenceChip(formDraft.fieldConfidences, "fullName")}
              </div>
              <input
                required
                value={formDraft.fullName}
                onChange={(e) =>
                  setFormDraft((f) => ({
                    ...f,
                    fullName: e.target.value.toUpperCase(),
                    manuallyConfirmed: false,
                    manuallyConfirmedAt: undefined,
                  }))
                }
                placeholder="Cth: NUR FALAH SYARIF"
                className={`w-full rounded-lg border px-2.5 py-1.5 font-semibold uppercase focus:border-[#F97316] focus:outline-none ${
                  formDraft.fieldConfidences?.fullName?.status === "MISMATCH"
                    ? "border-rose-400 bg-rose-50/40"
                    : formDraft.fieldConfidences?.fullName?.uncertain
                    ? "border-amber-400 bg-amber-50/35"
                    : "border-slate-300"
                }`}
              />
            </label>

            <label
              className={`space-y-1 ${
                selectedItem ? "sm:col-span-2" : "sm:col-span-2 lg:col-span-3"
              }`}
            >
              <span className="text-[11px] font-bold text-amber-800">
                Nama Tambahan / Endorsement (Hal. 4-5)
              </span>
              <input
                value={formDraft.endorsementName}
                onChange={(e) =>
                  setFormDraft((f) => ({
                    ...f,
                    endorsementName: e.target.value.toUpperCase(),
                  }))
                }
                placeholder="Cth: ERNAWATI CASNAWI / ANAK DARI..."
                className="w-full rounded-lg border border-amber-300 bg-amber-50/40 px-2.5 py-1.5 uppercase focus:border-[#F97316] focus:outline-none"
              />
            </label>

            <label className="space-y-1">
              <div className="flex items-center justify-between gap-1">
                <span className="text-[11px] font-bold text-slate-700">
                  Tempat Lahir
                </span>
                {fieldConfidenceChip(formDraft.fieldConfidences, "placeOfBirth")}
              </div>
              <input
                value={formDraft.placeOfBirth}
                onChange={(e) =>
                  setFormDraft((f) => ({
                    ...f,
                    placeOfBirth: e.target.value.toUpperCase(),
                    manuallyConfirmed: false,
                    manuallyConfirmedAt: undefined,
                  }))
                }
                placeholder="Cth: PEMALANG"
                className={`w-full rounded-lg border px-2.5 py-1.5 uppercase focus:border-[#F97316] focus:outline-none ${
                  formDraft.fieldConfidences?.placeOfBirth?.uncertain
                    ? "border-amber-400 bg-amber-50/35"
                    : "border-slate-300"
                }`}
              />
            </label>

            <label className="space-y-1">
              <div className="flex items-center justify-between gap-1">
                <span className="text-[11px] font-bold text-slate-700">
                  Tgl Lahir (ISO YYYY-MM-DD)
                </span>
                {fieldConfidenceChip(formDraft.fieldConfidences, "dateOfBirth")}
              </div>
              <input
                value={formDraft.dateOfBirth}
                onChange={(e) =>
                  setFormDraft((f) => ({
                    ...f,
                    dateOfBirth: e.target.value.toUpperCase(),
                    manuallyConfirmed: false,
                    manuallyConfirmedAt: undefined,
                  }))
                }
                placeholder="YYYY-MM-DD atau 05 JUL 1976"
                className={`w-full rounded-lg border px-2.5 py-1.5 font-mono uppercase focus:border-[#F97316] focus:outline-none ${
                  formDraft.fieldConfidences?.dateOfBirth?.status === "MISMATCH"
                    ? "border-rose-400 bg-rose-50/40"
                    : formDraft.fieldConfidences?.dateOfBirth?.uncertain
                    ? "border-amber-400 bg-amber-50/35"
                    : "border-slate-300"
                }`}
              />
            </label>

            <label className="space-y-1">
              <div className="flex items-center justify-between gap-1">
                <span className="text-[11px] font-bold text-slate-700">
                  Tgl Terbit (ISO YYYY-MM-DD)
                </span>
                {fieldConfidenceChip(formDraft.fieldConfidences, "issueDate")}
              </div>
              <input
                value={formDraft.issueDate}
                onChange={(e) =>
                  setFormDraft((f) => ({
                    ...f,
                    issueDate: e.target.value.toUpperCase(),
                    manuallyConfirmed: false,
                    manuallyConfirmedAt: undefined,
                  }))
                }
                placeholder="YYYY-MM-DD atau 25 FEB 2025"
                className={`w-full rounded-lg border px-2.5 py-1.5 font-mono uppercase focus:border-[#F97316] focus:outline-none ${
                  formDraft.fieldConfidences?.issueDate?.uncertain
                    ? "border-amber-400 bg-amber-50/35"
                    : "border-slate-300"
                }`}
              />
            </label>

            <label className="space-y-1">
              <div className="flex items-center justify-between gap-1">
                <span className="text-[11px] font-bold text-slate-700">
                  Tgl Habis Berlaku (ISO YYYY-MM-DD)
                </span>
                {fieldConfidenceChip(formDraft.fieldConfidences, "expiryDate")}
              </div>
              <input
                value={formDraft.expiryDate}
                onChange={(e) =>
                  setFormDraft((f) => ({
                    ...f,
                    expiryDate: e.target.value.toUpperCase(),
                    manuallyConfirmed: false,
                    manuallyConfirmedAt: undefined,
                  }))
                }
                placeholder="YYYY-MM-DD atau 25 FEB 2035"
                className={`w-full rounded-lg border px-2.5 py-1.5 font-mono uppercase focus:border-[#F97316] focus:outline-none ${
                  formDraft.fieldConfidences?.expiryDate?.status === "MISMATCH"
                    ? "border-rose-400 bg-rose-50/40"
                    : formDraft.fieldConfidences?.expiryDate?.uncertain
                    ? "border-amber-400 bg-amber-50/35"
                    : "border-slate-300"
                }`}
              />
            </label>

            <label className="space-y-1">
              <div className="flex items-center justify-between gap-1">
                <span className="text-[11px] font-bold text-slate-700">
                  Kantor Imigrasi / Otoritas Penerbit
                </span>
                {fieldConfidenceChip(formDraft.fieldConfidences, "issuingOffice")}
              </div>
              <input
                value={formDraft.issuingOffice}
                onChange={(e) =>
                  setFormDraft((f) => ({
                    ...f,
                    issuingOffice: e.target.value.toUpperCase(),
                    manuallyConfirmed: false,
                    manuallyConfirmedAt: undefined,
                  }))
                }
                placeholder="Cth: PEMALANG"
                className={`w-full rounded-lg border px-2.5 py-1.5 uppercase focus:border-[#F97316] focus:outline-none ${
                  formDraft.fieldConfidences?.issuingOffice?.uncertain
                    ? "border-amber-400 bg-amber-50/35"
                    : "border-slate-300"
                }`}
              />
            </label>

            <label className="space-y-1">
              <span className="text-[11px] font-bold text-slate-700">
                No. Reg
              </span>
              <input
                value={formDraft.registrationNo}
                onChange={(e) =>
                  setFormDraft((f) => ({
                    ...f,
                    registrationNo: e.target.value.toUpperCase(),
                  }))
                }
                placeholder="Cth: 1A53LF4717-BRS"
                className="w-full rounded-lg border border-slate-300 px-2.5 py-1.5 font-mono uppercase focus:border-[#F97316] focus:outline-none"
              />
            </label>

            <label className="space-y-1">
              <span className="text-[11px] font-bold text-slate-700">
                NIK / No. Opsional (MRZ)
              </span>
              <input
                value={formDraft.personalNumber}
                onChange={(e) =>
                  setFormDraft((f) => ({
                    ...f,
                    personalNumber: e.target.value.toUpperCase(),
                  }))
                }
                placeholder="OTOMATIS JIKA TERSEDIA"
                className="w-full rounded-lg border border-slate-300 px-2.5 py-1.5 font-mono uppercase focus:border-[#F97316] focus:outline-none"
              />
            </label>
          </div>

          {draftManualCorrections.length > 0 && (
            <div className="rounded-xl border border-amber-200 bg-amber-50/75 p-2.5 text-[11px] text-amber-950">
              <div className="flex items-center justify-between gap-2 font-black text-amber-900">
                <span className="inline-flex items-center gap-1.5">
                  <GitCompare size={13} className="text-amber-700" />
                  Koreksi Manual Terlacak ({draftManualCorrections.length} perubahan dari hasil OCR/MRZ)
                </span>
                <span className="text-[10px] font-semibold text-amber-800">
                  Dicatat di audit log ERP
                </span>
              </div>
              <div className="mt-1.5 flex flex-wrap gap-1.5">
                {draftManualCorrections.map((c) => (
                  <span
                    key={c.field}
                    className="inline-flex items-center gap-1 rounded border border-amber-300 bg-white px-2 py-0.5 text-[10px] font-mono"
                  >
                    <strong className="font-sans text-slate-700">{c.label}:</strong>
                    <span className="text-rose-700 line-through">{c.before}</span>
                    <ArrowRight size={10} className="text-slate-400" />
                    <span className="font-bold text-emerald-800">{c.after}</span>
                  </span>
                ))}
              </div>
            </div>
          )}

          {/* Phase 6: ERP Manifest, Booking & Visa Linking Panel */}
          <div className="rounded-xl border border-slate-200 bg-slate-50/90 p-3 space-y-2.5 text-[11px]">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-1.5 font-black text-[#0F172A]">
                <Link2 size={13} className="text-[#F97316]" />
                <span>Integrasi ERP: Passenger Manifest, Booking &amp; Visa</span>
              </div>
              <div className="flex flex-wrap items-center gap-1.5">
                {formMatchResolution.kind === "REUSE_EXISTING" && (
                  <span className="rounded bg-emerald-100 px-2 py-0.5 text-[10px] font-bold text-emerald-800">
                    Reuse Jamaah #{formMatchResolution.passenger.id} · {formMatchResolution.passenger.fullName} ({formMatchResolution.matchedBy})
                  </span>
                )}
                {formMatchResolution.kind === "CREATE_NEW" && (
                  <span className="rounded bg-slate-200 px-2 py-0.5 text-[10px] font-bold text-slate-800">
                    Buat Jamaah Baru di Manifest
                  </span>
                )}
                {formMatchResolution.kind === "CONFLICT" && (
                  <span className="rounded bg-rose-100 px-2 py-0.5 text-[10px] font-bold text-rose-800">
                    Konflik Duplikat Paspor
                  </span>
                )}
                {activeExistingPassportVersion && (
                  <span className="rounded bg-blue-100 px-2 py-0.5 text-[10px] font-bold text-blue-800">
                    Versi Aktif v{activeExistingPassportVersion.version} → v{activeExistingPassportVersion.version + 1} (Re-scan)
                  </span>
                )}
              </div>
            </div>

            {formMatchResolution.kind === "CONFLICT" && (
              <div className="flex items-start gap-1.5 rounded-lg border border-rose-300 bg-rose-50 px-2.5 py-1.5 text-[10.5px] font-semibold text-rose-800">
                <AlertTriangle size={13} className="mt-0.5 shrink-0 text-rose-600" />
                <span>{formMatchResolution.conflict}</span>
              </div>
            )}

            {erpIntegrationError && (
              <div className="flex items-center justify-between gap-2 rounded-lg border border-rose-300 bg-rose-50 px-2.5 py-1.5 text-[10.5px] font-semibold text-rose-800">
                <span>{erpIntegrationError}</span>
                <button
                  type="button"
                  onClick={() => setErpIntegrationError("")}
                  className="rounded px-1.5 py-0.5 text-[10px] font-bold hover:bg-rose-100"
                >
                  Tutup
                </button>
              </div>
            )}

            <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-4">
              <label className="space-y-1">
                <span className="text-[10px] font-bold uppercase text-slate-600">
                  Booking Record
                </span>
                <select
                  value={syncBookingId}
                  onChange={(e) => setSyncBookingId(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 bg-white px-2 py-1.5 text-[11px]"
                >
                  <option value="">Tanpa Booking (Simpan Jamaah Saja)</option>
                  {effectiveBookings.map((b) => (
                    <option key={b.id} value={b.id}>
                      {b.reference} {b.service ? `· ${b.service}` : ""} ({b.status || "ACTIVE"})
                    </option>
                  ))}
                </select>
              </label>

              <label className="space-y-1">
                <span className="text-[10px] font-bold uppercase text-slate-600">
                  Umrah Group
                </span>
                <select
                  value={syncGroupId}
                  onChange={(e) => setSyncGroupId(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 bg-white px-2 py-1.5 text-[11px]"
                >
                  <option value="">Tanpa Group</option>
                  {effectiveGroups.map((g) => (
                    <option key={g.id} value={g.id}>
                      {g.groupCode} · {g.name}
                    </option>
                  ))}
                </select>
              </label>

              <label className="space-y-1">
                <span className="text-[10px] font-bold uppercase text-slate-600">
                  Target Jamaah Manifest
                </span>
                <select
                  value={syncTargetPassengerId}
                  onChange={(e) => setSyncTargetPassengerId(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 bg-white px-2 py-1.5 text-[11px]"
                >
                  <option value="">Auto-Match (Reuse Paspor / Nama)</option>
                  <option value="NEW">Buat Record Jamaah Baru</option>
                  {effectivePassengers.map((p) => (
                    <option key={p.id} value={p.id}>
                      #{p.id} · {p.fullName} {p.passportNumber ? `(${p.passportNumber})` : "(Belum ada paspor)"}
                    </option>
                  ))}
                </select>
              </label>

              <label className="space-y-1">
                <span className="text-[10px] font-bold uppercase text-slate-600">
                  Aplikasi Visa &amp; Versi
                </span>
                <select
                  value={syncVisaId}
                  onChange={(e) => setSyncVisaId(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 bg-white px-2 py-1.5 text-[11px]"
                >
                  <option value="">Auto-Match Visa / Sesuai Pilihan</option>
                  {erpCtx.visaApplications.map((v) => (
                    <option key={v.id} value={v.id}>
                      {v.applicationCode} · {v.applicantName} ({v.status})
                    </option>
                  ))}
                </select>
              </label>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 pt-0.5 text-[10.5px] text-slate-600">
              <label className="inline-flex items-center gap-1.5 cursor-pointer">
                <input
                  type="checkbox"
                  checked={createVisaDraftIfMissing}
                  onChange={(e) => setCreateVisaDraftIfMissing(e.target.checked)}
                  className="h-3.5 w-3.5 accent-[#F97316]"
                />
                <span>Buat Draft Aplikasi Visa otomatis jika belum ada (bila Booking dipilih)</span>
              </label>
              <label className="inline-flex items-center gap-1.5">
                <span className="font-semibold text-slate-700">Mode Gambar:</span>
                <select
                  value={replaceMode}
                  onChange={(e) =>
                    setReplaceMode(e.target.value === "RESCAN_REPLACE" ? "RESCAN_REPLACE" : "AUTO")
                  }
                  className="rounded border border-slate-300 bg-white px-2 py-0.5 text-[10.5px]"
                >
                  <option value="AUTO">Otomatis (Deduplikasi SHA-256 / Tambah Versi)</option>
                  <option value="RESCAN_REPLACE">Re-scan &amp; Ganti Versi Paspor Asli</option>
                </select>
              </label>
            </div>
          </div>

          <label
            className={`flex items-start gap-2.5 rounded-xl border p-2.5 text-[11px] cursor-pointer transition ${
              formDraft.manuallyConfirmed
                ? "border-emerald-300 bg-emerald-50/80 text-emerald-950"
                : "border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100/70"
            }`}
          >
            <input
              type="checkbox"
              checked={formDraft.manuallyConfirmed}
              onChange={(e) => {
                const checked = e.target.checked;
                const ts = checked ? new Date().toISOString() : undefined;
                setFormDraft((f) => ({
                  ...f,
                  manuallyConfirmed: checked,
                  manuallyConfirmedAt: ts,
                }));
              }}
              className="mt-0.5 h-4 w-4 accent-emerald-600 cursor-pointer"
            />
            <div className="space-y-0.5">
              <div className="font-black text-[#0F172A]">
                Konfirmasi Manual Data Paspor (Human Review)
              </div>
              <p className="text-[10.5px] leading-snug text-slate-600">
                Dokumen tidak pernah disetujui otomatis oleh OCR atau MRZ. Centang kotak ini setelah memverifikasi seluruh kolom sesuai halaman bio-data paspor asli.
              </p>
            </div>
          </label>

          <div className="flex flex-wrap items-center justify-end gap-2 border-t border-slate-100 pt-2.5">
            <button
              type="button"
              onClick={() => setFormDraft(makeEmptyFormDraft())}
              className="min-h-[38px] rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
            >
              Reset Form
            </button>
            <button
              type="submit"
              className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg bg-[#F97316] px-4 py-1.5 text-xs font-bold text-white hover:bg-[#ea580c]"
            >
              <CheckCircle2 size={13} />
              {formDraft.editingId
                ? "Konfirmasi & Update Manifest"
                : "Konfirmasi & Simpan Manifest"}
            </button>
            <button
              type="button"
              disabled={syncBusy || formMatchResolution.kind === "CONFLICT"}
              onClick={() => void handleIntegrateFormDraftToErp()}
              className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg bg-[#0F172A] px-4 py-1.5 text-xs font-bold text-white hover:bg-[#1e293b] disabled:opacity-50"
            >
              {syncBusy ? (
                <Loader2 size={13} className="animate-spin" />
              ) : (
                <Link2 size={13} />
              )}
              Simpan &amp; Integrasikan ke ERP
            </button>
          </div>
        </form>
      </div>

      {/* Interactive Manifest Table */}
      <div className="rounded-xl border border-slate-200 bg-white">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 p-3.5">
          <div className="flex flex-wrap items-center gap-2">
            <h3 className="text-sm font-black text-[#0F172A]">
              Tabel Manifest Data Jamaah ({filteredRecords.length})
            </h3>
            <div className="relative">
              <Search
                size={13}
                className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 text-slate-400"
              />
              <input
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Cari nama, paspor, kanim, reg..."
                className="rounded-lg border border-slate-300 py-1.5 pl-8 pr-3 text-xs"
              />
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            <button
              type="button"
              onClick={() => setEditingRecord(makeEmptyRecord())}
              className="inline-flex items-center gap-1 rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-semibold text-[#0F172A] hover:bg-slate-50"
            >
              <Plus size={13} /> Tambah Baris
            </button>
            <button
              type="button"
              onClick={handleLoadSamples}
              className="inline-flex items-center gap-1 rounded-lg border border-orange-300 bg-orange-50 px-2.5 py-1.5 text-xs font-bold text-orange-800 hover:bg-orange-100"
            >
              <Sparkles size={13} /> Muat Contoh Data
            </button>
            <button
              type="button"
              disabled={zipBusy || (!records.length && !queue.length)}
              onClick={() => void handleDownloadZip()}
              className="inline-flex items-center gap-1 rounded-lg bg-[#0F172A] px-3 py-1.5 text-xs font-bold text-white hover:bg-[#1e293b] disabled:opacity-50"
            >
              {zipBusy ? (
                <Loader2 size={13} className="animate-spin" />
              ) : (
                <FileArchive size={13} />
              )}
              {zipBusy ? zipStatus || "Membuat ZIP..." : "Download Semua (ZIP)"}
            </button>
            <button
              type="button"
              disabled={!records.length}
              onClick={handleExportCsv}
              className="inline-flex items-center gap-1 rounded-lg border border-emerald-300 bg-emerald-50 px-2.5 py-1.5 text-xs font-bold text-emerald-800 hover:bg-emerald-100 disabled:opacity-50"
            >
              <FileSpreadsheet size={13} /> Export CSV (Excel)
            </button>
            <button
              type="button"
              disabled={!records.length}
              onClick={() => setShowPrintModal(true)}
              className="inline-flex items-center gap-1 rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-semibold text-[#0F172A] hover:bg-slate-50 disabled:opacity-50"
            >
              <Printer size={13} /> Cetak / Print
            </button>
            {records.length > 0 &&
              (confirmClearAll ? (
                <div className="inline-flex items-center gap-1 rounded-lg border border-rose-300 bg-rose-50 px-2 py-1 text-[11px]">
                  <span className="font-semibold text-rose-800">Hapus semua?</span>
                  <button
                    type="button"
                    onClick={() => {
                      setRecords([]);
                      setConfirmClearAll(false);
                      notify("Seluruh data manifest lokal dibersihkan.");
                    }}
                    className="rounded bg-rose-600 px-2 py-0.5 font-bold text-white hover:bg-rose-700"
                  >
                    Ya
                  </button>
                  <button
                    type="button"
                    onClick={() => setConfirmClearAll(false)}
                    className="rounded px-1.5 py-0.5 font-semibold text-slate-600 hover:bg-white"
                  >
                    Batal
                  </button>
                </div>
              ) : (
                <button
                  type="button"
                  onClick={() => setConfirmClearAll(true)}
                  className="inline-flex items-center gap-1 rounded-lg border border-rose-200 bg-white px-2.5 py-1.5 text-xs font-semibold text-rose-700 hover:bg-rose-50"
                >
                  <Trash2 size={13} /> Reset
                </button>
              ))}
          </div>
        </div>

        {/* Sync to Umrah Operations ERP (Passenger Manifest, Bookings, Visa & Original Archive) */}
        {(erpCtx.loaded || Boolean(onSyncRecordsToErp)) && records.length > 0 && (
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 bg-slate-50/70 px-3.5 py-2 text-xs">
            <div className="text-slate-600">
              <strong className="text-[#0F172A]">Integrasi Batch ke ERP:</strong>{" "}
              Reuse jamaah existing, cegah duplikat paspor, link booking/visa &amp; arsipkan gambar asli.
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <select
                value={syncBookingId}
                onChange={(e) => setSyncBookingId(e.target.value)}
                className="rounded-lg border border-slate-300 bg-white px-2.5 py-1 text-[11px]"
              >
                <option value="">Tanpa Booking</option>
                {effectiveBookings.map((b) => (
                  <option key={b.id} value={b.id}>
                    {b.reference} {b.service ? `· ${b.service}` : ""}
                  </option>
                ))}
              </select>
              <select
                value={syncGroupId}
                onChange={(e) => setSyncGroupId(e.target.value)}
                className="rounded-lg border border-slate-300 bg-white px-2.5 py-1 text-[11px]"
              >
                <option value="">Tanpa Group</option>
                {effectiveGroups.map((g) => (
                  <option key={g.id} value={g.id}>
                    {g.groupCode} · {g.name}
                  </option>
                ))}
              </select>
              <button
                type="button"
                disabled={syncBusy}
                onClick={() => void handleSyncToErp()}
                className="inline-flex items-center gap-1 rounded-lg bg-[#F97316] px-3 py-1 text-[11px] font-bold text-white hover:bg-[#ea580c] disabled:opacity-50"
              >
                {syncBusy ? <Loader2 size={12} className="animate-spin" /> : <CheckCircle2 size={12} />}
                Integrasikan ke ERP ({records.length})
              </button>
            </div>
          </div>
        )}

        <BatchActionBar
          count={manifestSel.count}
          totalFiltered={filteredRecords.length}
          label="jamaah"
          onSelectAll={() => manifestSel.toggleAll(filteredRecords.map((r) => r.id))}
          onClear={() => {
            manifestSel.clear();
            setConfirmDeleteSelected(false);
          }}
          onExportCsv={() => {
            const picked = filteredRecords.filter((r) => manifestSel.selectedSet.has(r.id));
            if (!picked.length) return;
            const csv = buildPassportManifestCsv(picked, recordValidations);
            const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
            triggerBlobDownload(
              blob,
              `manifest-paspor-terpilih-${new Date().toISOString().slice(0, 10)}.csv`
            );
            notify(`${picked.length} baris terpilih di-export ke CSV.`);
          }}
          extraActions={
            <>
              <button
                type="button"
                disabled={zipBusy}
                onClick={() => {
                  const picked = records.filter((r) => manifestSel.selectedSet.has(r.id));
                  if (!picked.length) return;
                  const linkedIds = new Set(picked.map((p) => p.queueItemId).filter(Boolean));
                  const pickedQueue = queue.filter((q) => linkedIds.has(q.id));
                  setZipBusy(true);
                  void downloadPassportBatchZip(picked, pickedQueue, (lbl) => setZipStatus(lbl))
                    .then(({ fileCount, zipName }) =>
                      notify(`ZIP terpilih siap (${fileCount} file): ${zipName}`)
                    )
                    .catch((err) =>
                      notify(err instanceof Error ? err.message : "Gagal membuat ZIP terpilih.")
                    )
                    .finally(() => {
                      setZipBusy(false);
                      setZipStatus("");
                    });
                }}
                className="inline-flex items-center gap-1 rounded-md bg-white/15 px-2.5 py-1 text-[11px] font-bold text-white transition hover:bg-white/25 cursor-pointer disabled:opacity-50"
              >
                <FileArchive size={12} /> ZIP Terpilih
              </button>
              {(erpCtx.loaded || Boolean(onSyncRecordsToErp)) && (
                <button
                  type="button"
                  disabled={syncBusy}
                  onClick={() => {
                    const picked = records.filter((r) => manifestSel.selectedSet.has(r.id));
                    if (!picked.length) return;
                    void syncEntriesToBackend(picked).then(() => manifestSel.clear());
                  }}
                  className="inline-flex items-center gap-1 rounded-md bg-[#F97316] px-2.5 py-1 text-[11px] font-bold text-white transition hover:bg-[#ea580c] cursor-pointer disabled:opacity-50"
                >
                  <CheckCircle2 size={12} /> Integrasikan ke ERP
                </button>
              )}
              {confirmDeleteSelected ? (
                <div className="inline-flex items-center gap-1 rounded-md bg-rose-600 px-2 py-1 text-[11px] font-bold">
                  <span>Hapus {manifestSel.count}?</span>
                  <button
                    type="button"
                    onClick={() => {
                      const ids = manifestSel.selectedSet;
                      setRecords((prev) => prev.filter((x) => !ids.has(x.id)));
                      manifestSel.clear();
                      setConfirmDeleteSelected(false);
                      notify(`${ids.size} baris manifest dihapus.`);
                    }}
                    className="rounded bg-white px-2 py-0.5 text-rose-700 hover:bg-rose-50"
                  >
                    Ya
                  </button>
                  <button
                    type="button"
                    onClick={() => setConfirmDeleteSelected(false)}
                    className="rounded px-1.5 py-0.5 text-white/90 hover:bg-white/10"
                  >
                    Batal
                  </button>
                </div>
              ) : (
                <button
                  type="button"
                  onClick={() => setConfirmDeleteSelected(true)}
                  className="inline-flex items-center gap-1 rounded-md bg-rose-500/90 px-2.5 py-1 text-[11px] font-bold text-white hover:bg-rose-600 cursor-pointer"
                >
                  <Trash2 size={12} /> Hapus
                </button>
              )}
            </>
          }
        />

        {/* Responsive Mobile Manifest Cards (< md) */}
        <div className="divide-y divide-slate-100 md:hidden">
          {filteredRecords.map((r, idx) => {
            const rowVal = recordValidations[r.id];
            return (
              <div
                key={`mob-${r.id}`}
                className={`p-3 space-y-2 ${
                  manifestSel.isSelected(r.id) ? "bg-orange-50/55" : "bg-white"
                }`}
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="flex items-start gap-2 min-w-0">
                    <input
                      type="checkbox"
                      aria-label={`Pilih jamaah ${r.fullName || r.passportNumber || idx + 1}`}
                      checked={manifestSel.isSelected(r.id)}
                      onChange={() => manifestSel.toggle(r.id)}
                      className="mt-1 h-4 w-4 accent-[#F97316] cursor-pointer"
                    />
                    {r.cropPhotoDataUrl ? (
                      <img
                        src={r.cropPhotoDataUrl}
                        alt={r.fullName || "Foto"}
                        className="h-12 w-10 shrink-0 rounded border border-slate-200 object-cover"
                      />
                    ) : (
                      <div className="flex h-12 w-10 shrink-0 items-center justify-center rounded border border-dashed border-slate-300 bg-slate-50 text-[10px] text-slate-400">
                        —
                      </div>
                    )}
                    <div className="min-w-0">
                      <div className="truncate text-xs font-black text-[#0F172A]">
                        {idx + 1}. {r.fullName || "—"}
                      </div>
                      <div className="flex flex-wrap items-center gap-1.5 font-mono text-[11px] font-bold text-slate-700">
                        <span>{r.passportNumber || "KOSONG"}</span>
                        <span className="rounded bg-slate-100 px-1 py-0.5 text-[9.5px]">
                          {normalizeNationalityCode(r.nationality) || "—"} · {r.gender || "—"}
                        </span>
                      </div>
                      <div className="text-[10.5px] text-slate-500">
                        Exp: <strong className="font-mono text-slate-800">{r.expiryDate || "—"}</strong>
                        {rowVal?.remainingDays !== null && rowVal?.remainingDays !== undefined
                          ? rowVal.remainingDays < 0
                            ? ` (Expired ${Math.abs(rowVal.remainingDays)} hr)`
                            : ` (Sisa ${rowVal.remainingMonthsApprox} bln)`
                          : ""}
                      </div>
                    </div>
                  </div>
                  <div className="flex items-center gap-1 shrink-0">
                    <button
                      type="button"
                      onClick={() => {
                        setFormDraft(recordToFormDraft(r));
                        if (r.queueItemId) setSelectedQueueId(r.queueItemId);
                        notify(`Data ${r.fullName || r.passportNumber} dimuat ke Form Data Paspor.`);
                      }}
                      title="Edit di Form Data Paspor"
                      className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-slate-300 bg-white text-slate-700 hover:bg-slate-100"
                    >
                      <Edit3 size={13} />
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setRecords((prev) => prev.filter((x) => x.id !== r.id));
                        notify("Baris manifest dihapus.");
                      }}
                      title="Hapus Baris"
                      className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-rose-200 bg-white text-rose-600 hover:bg-rose-50"
                    >
                      <Trash2 size={13} />
                    </button>
                  </div>
                </div>
                <div className="flex flex-wrap items-center gap-1.5 pl-6">
                  {rowVal && (
                    <PassportValidationBadge compact status={rowVal.status} title={rowVal.summary} />
                  )}
                  <PassportVerificationBadges
                    compact
                    ocrExtracted={deriveOcrExtractedStatus(r)}
                    mrzVerified={deriveMrzVerifiedStatus(r)}
                    manuallyConfirmed={Boolean(r.manuallyConfirmed)}
                  />
                  {(r.syncedToErp || r.linkedPassengerId) && (
                    <span className="rounded bg-blue-100 px-1.5 py-0.5 text-[9.5px] font-bold text-blue-800">
                      {r.linkedPassengerId ? `ERP #${r.linkedPassengerId}` : "ERP ✓"}
                      {r.erpPassportVersion ? ` · v${r.erpPassportVersion}` : ""}
                    </span>
                  )}
                  {r.linkedVisaApplicationId && (
                    <span className="rounded bg-emerald-100 px-1.5 py-0.5 text-[9.5px] font-bold text-emerald-800">
                      Visa #{r.linkedVisaApplicationId}
                    </span>
                  )}
                  {r.manualCorrections && r.manualCorrections.length > 0 && (
                    <span className="rounded bg-amber-100 px-1.5 py-0.5 text-[9.5px] font-bold text-amber-800">
                      {r.manualCorrections.length} koreksi
                    </span>
                  )}
                  {r.erpOriginalImageUrl && (
                    <button
                      type="button"
                      onClick={() =>
                        void openPreservedImageModal(
                          r.erpOriginalImageUrl!,
                          `Arsip Paspor Asli — ${r.passportNumber}`,
                          `${r.fullName} · Versi v${r.erpPassportVersion || 1}`
                        )
                      }
                      className="inline-flex items-center gap-0.5 rounded bg-slate-100 px-1.5 py-0.5 text-[9.5px] font-bold text-slate-700 hover:bg-slate-200"
                    >
                      <Eye size={10} /> Asli
                    </button>
                  )}
                </div>
              </div>
            );
          })}
          {filteredRecords.length === 0 && (
            <div className="px-4 py-8 text-center">
              <FileText size={24} className="mx-auto mb-2 text-slate-300" />
              <div className="text-xs font-bold text-slate-700">
                {search.trim()
                  ? "Tidak ada jamaah yang cocok dengan kata kunci pencarian."
                  : "Belum ada data manifest paspor tersimpan."}
              </div>
            </div>
          )}
        </div>

        <div className="hidden md:block overflow-x-auto">
          <table className="w-full min-w-[1200px] text-left text-[11.5px]">
            <thead className="border-b border-slate-200 bg-[#0F172A] text-[10px] font-bold uppercase tracking-wider text-white">
              <tr>
                <th className="px-2.5 py-2.5 text-center w-9">
                  <input
                    type="checkbox"
                    aria-label="Pilih semua baris manifest paspor"
                    checked={manifestSel.areAllSelected(filteredRecords.map((r) => r.id))}
                    onChange={() => manifestSel.toggleAll(filteredRecords.map((r) => r.id))}
                    className="h-3.5 w-3.5 accent-[#F97316] cursor-pointer"
                  />
                </th>
                <th className="px-2.5 py-2.5 text-center w-9">No</th>
                <th className="px-2.5 py-2.5 w-14 text-center">Foto</th>
                <th className="px-3 py-2.5">No. Paspor / Tipe</th>
                <th className="px-3 py-2.5">Nama Lengkap</th>
                <th className="px-3 py-2.5">Nama Endorsement</th>
                <th className="px-2.5 py-2.5">WN</th>
                <th className="px-2 py-2.5 text-center">L/P</th>
                <th className="px-3 py-2.5">Tempat &amp; Tgl Lahir</th>
                <th className="px-3 py-2.5">Tgl Terbit</th>
                <th className="px-3 py-2.5">Habis Berlaku</th>
                <th className="px-3 py-2.5">Kantor Imigrasi &amp; No. Reg</th>
                <th className="px-2.5 py-2.5 text-left">Verifikasi (OCR · MRZ · Manual)</th>
                <th className="px-2.5 py-2.5 text-left">Validasi</th>
                <th className="px-2.5 py-2.5 text-center w-20">Aksi</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filteredRecords.map((r, idx) => {
                const rowVal = recordValidations[r.id];
                return (
                <tr key={r.id} className={manifestSel.isSelected(r.id) ? "bg-orange-50/55" : "hover:bg-slate-50/80"}>
                  <td className="px-2.5 py-2 text-center">
                    <input
                      type="checkbox"
                      aria-label={`Pilih jamaah ${r.fullName || r.passportNumber || idx + 1}`}
                      checked={manifestSel.isSelected(r.id)}
                      onChange={() => manifestSel.toggle(r.id)}
                      className="h-3.5 w-3.5 accent-[#F97316] cursor-pointer"
                    />
                  </td>
                  <td className="px-2.5 py-2 text-center font-mono text-slate-500">
                    {idx + 1}
                  </td>
                  <td className="px-2.5 py-2 text-center">
                    {r.cropPhotoDataUrl ? (
                      <img
                        src={r.cropPhotoDataUrl}
                        alt={r.fullName || "Foto"}
                        className="mx-auto h-10 w-8 rounded border border-slate-200 object-cover"
                      />
                    ) : (
                      <div className="mx-auto flex h-10 w-8 items-center justify-center rounded border border-dashed border-slate-300 bg-slate-50 text-[9px] text-slate-400">
                        —
                      </div>
                    )}
                  </td>
                  <td className="px-3 py-2 font-mono font-bold text-[#0F172A]">
                    <div className="flex items-center gap-1.5">
                      <span>{r.passportNumber || <span className="font-sans text-rose-600">KOSONG</span>}</span>
                      {r.passportType && (
                        <span className="rounded bg-slate-100 px-1 py-0.5 text-[9.5px] font-bold text-slate-700">
                          {r.passportType}
                        </span>
                      )}
                    </div>
                  </td>
                  <td className="px-3 py-2 font-bold text-slate-900">
                    <div>{r.fullName || "—"}</div>
                    {(r.syncedToErp || r.linkedPassengerId || (r.manualCorrections && r.manualCorrections.length > 0)) && (
                      <div className="mt-0.5 flex flex-wrap items-center gap-1">
                        {(r.syncedToErp || r.linkedPassengerId) && (
                          <span className="rounded bg-blue-100 px-1.5 py-0.5 text-[9px] font-bold text-blue-800">
                            {r.linkedPassengerId ? `ERP #${r.linkedPassengerId}` : "ERP ✓"}
                            {r.erpPassportVersion ? ` · v${r.erpPassportVersion}` : ""}
                          </span>
                        )}
                        {r.linkedVisaApplicationId && (
                          <span className="rounded bg-emerald-100 px-1.5 py-0.5 text-[9px] font-bold text-emerald-800">
                            Visa #{r.linkedVisaApplicationId}
                          </span>
                        )}
                        {r.manualCorrections && r.manualCorrections.length > 0 && (
                          <span className="rounded bg-amber-100 px-1.5 py-0.5 text-[9px] font-bold text-amber-800">
                            {r.manualCorrections.length} koreksi
                          </span>
                        )}
                        {r.erpOriginalImageUrl && (
                          <button
                            type="button"
                            onClick={() =>
                              void openPreservedImageModal(
                                r.erpOriginalImageUrl!,
                                `Arsip Paspor Asli — ${r.passportNumber}`,
                                `${r.fullName} · Versi v${r.erpPassportVersion || 1}`
                              )
                            }
                            className="inline-flex items-center gap-0.5 rounded bg-slate-100 px-1.5 py-0.5 text-[9px] font-bold text-slate-700 hover:bg-slate-200"
                          >
                            <Eye size={10} /> Asli
                          </button>
                        )}
                      </div>
                    )}
                  </td>
                  <td className="px-3 py-2 font-medium text-amber-800">
                    {r.endorsementName || "—"}
                  </td>
                  <td className="px-2.5 py-2 text-center font-bold text-slate-700">
                    {normalizeNationalityCode(r.nationality) || "—"}
                  </td>
                  <td className="px-2.5 py-2 text-center font-bold">{r.gender || "—"}</td>
                  <td className="px-3 py-2">
                    <div className="text-slate-800">{r.placeOfBirth || "—"}</div>
                    <div className="font-mono text-[10.5px] text-slate-500">
                      {r.dateOfBirth || "—"}
                    </div>
                  </td>
                  <td className="px-3 py-2 font-mono text-slate-600">{r.issueDate || "—"}</td>
                  <td className="px-3 py-2 font-mono font-semibold text-slate-800">
                    {r.expiryDate || "—"}
                  </td>
                  <td className="px-3 py-2">
                    <div className="max-w-[200px] truncate text-slate-700" title={r.issuingOffice}>
                      {r.issuingOffice || "—"}
                    </div>
                    <div className="font-mono text-[10px] text-slate-500">
                      {r.registrationNo || "—"}
                    </div>
                    {r.personalNumber && (
                      <div className="font-mono text-[9.5px] text-blue-700">
                        NIK: {r.personalNumber}
                      </div>
                    )}
                  </td>
                  <td
                    className="px-2.5 py-2"
                    title={
                      r.mrzChecks
                        ? `Paspor: ${r.mrzChecks.passportNoOk ? "OK" : "CEK"} | Lahir: ${
                            r.mrzChecks.dobOk ? "OK" : "CEK"
                          } | Exp: ${r.mrzChecks.expiryOk ? "OK" : "CEK"} | Composite: ${
                            r.mrzChecks.compositeOk ? "OK" : "CEK"
                          }`
                        : r.mrzValid === null
                        ? "Input manual tanpa MRZ"
                        : undefined
                    }
                  >
                    <PassportVerificationBadges
                      compact
                      ocrExtracted={deriveOcrExtractedStatus(r)}
                      mrzVerified={deriveMrzVerifiedStatus(r)}
                      manuallyConfirmed={Boolean(r.manuallyConfirmed)}
                    />
                  </td>
                  <td className="px-2.5 py-2" title={rowVal?.summary}>
                    {rowVal ? (
                      <div className="space-y-0.5">
                        <PassportValidationBadge
                          compact
                          status={rowVal.status}
                          title={rowVal.summary}
                        />
                        {rowVal.remainingDays !== null && (
                          <div className="font-mono text-[9.5px] text-slate-500 whitespace-nowrap">
                            {rowVal.remainingDays < 0
                              ? `Exp ${Math.abs(rowVal.remainingDays)} hr`
                              : `Sisa ${rowVal.remainingMonthsApprox} bln`}
                          </div>
                        )}
                      </div>
                    ) : (
                      "—"
                    )}
                  </td>
                  <td className="px-2.5 py-2 text-center">
                    <div className="inline-flex items-center gap-1">
                      <button
                        type="button"
                        onClick={() => {
                          setFormDraft(recordToFormDraft(r));
                          if (r.queueItemId) setSelectedQueueId(r.queueItemId);
                          notify(`Data ${r.fullName || r.passportNumber} dimuat ke Form Data Paspor.`);
                        }}
                        title="Edit di Form Data Paspor"
                        className="rounded border border-slate-300 bg-white p-1.5 text-slate-700 hover:bg-slate-100"
                      >
                        <Edit3 size={12} />
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setRecords((prev) => prev.filter((x) => x.id !== r.id));
                          notify("Baris manifest dihapus.");
                        }}
                        title="Hapus Baris"
                        className="rounded border border-rose-200 bg-white p-1.5 text-rose-600 hover:bg-rose-50"
                      >
                        <Trash2 size={12} />
                      </button>
                    </div>
                  </td>
                </tr>
                );
              })}
              {filteredRecords.length === 0 && (
                <tr>
                  <td colSpan={15} className="px-4 py-10 text-center">
                    <FileText size={26} className="mx-auto mb-2 text-slate-300" />
                    <div className="text-xs font-bold text-slate-700">
                      {search.trim()
                        ? "Tidak ada jamaah yang cocok dengan kata kunci pencarian."
                        : "Belum ada data manifest paspor tersimpan."}
                    </div>
                    <p className="mt-1 text-[11px] text-slate-500">
                      Upload file paspor di atas lalu klik <strong>Scan OCR Semua</strong>, atau klik <strong>Muat Contoh Data</strong> untuk mencoba fitur CSV, Print &amp; ZIP.
                    </p>
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Phase 6 & 7: Preserved Original Passport Versions, Security Retention & Audit Trail */}
      {erpCtx.loaded && (
        <div className="rounded-xl border border-slate-200 bg-white overflow-hidden">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 bg-[#0F172A] px-4 py-3 text-white">
            <div className="flex items-center gap-2">
              <History size={15} className="text-[#F97316]" />
              <div>
                <h3 className="text-xs font-black tracking-tight">
                  Arsip Versi Paspor Asli &amp; Kebijakan Retensi Keamanan
                </h3>
                <p className="text-[10.5px] text-slate-300">
                  {erpCtx.passportVersions.length} versi dokumen ·{" "}
                  {erpCtx.canViewRawPassportImages
                    ? `${erpCtx.passportIntakes.length} gambar asli terarsip · ${erpCtx.auditLogs.length} jejak audit`
                    : "Akses gambar asli & MRZ mentah dibatasi (role viewer)"}{" "}
                  · Retensi server {erpCtx.retentionPolicyDays} hr (cache lokal 24 jam)
                </p>
              </div>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => {
                  purgeLocalPassportManifestCache();
                  setSaveStateLabel("Cache lokal dibersihkan");
                  notify("Cache manifest paspor di browser dibersihkan (gambar penuh tidak disimpan lokal).");
                }}
                className="inline-flex items-center gap-1 rounded-lg border border-white/20 bg-white/10 px-2.5 py-1 text-[11px] font-semibold text-white hover:bg-white/20"
              >
                <Trash2 size={11} /> Hapus Cache Lokal
              </button>
              {erpCtx.actorRole === "admin" && (
                <button
                  type="button"
                  disabled={retentionBusy}
                  onClick={async () => {
                    setRetentionBusy(true);
                    try {
                      const dryRes = await apiFetch("/api/umrah/passport-integration/retention/purge", {
                        method: "POST",
                        headers: { "Content-Type": "application/json" },
                        body: JSON.stringify({
                          olderThanDays: erpCtx.retentionPolicyDays,
                          includeSupersededOnly: true,
                          dryRun: true,
                        }),
                      });
                      const dryJson = (await dryRes.json().catch(() => ({}))) as {
                        eligibleIntakesCount?: number;
                        eligibleDocumentsCount?: number;
                        error?: string;
                      };
                      if (!dryRes.ok) {
                        notify(dryJson.error || "Gagal memeriksa retensi arsip.");
                        return;
                      }
                      const totalEligible =
                        (dryJson.eligibleIntakesCount || 0) + (dryJson.eligibleDocumentsCount || 0);
                      if (totalEligible === 0) {
                        notify(
                          `Retensi ${erpCtx.retentionPolicyDays} hari aman: 0 arsip kadaluarsa/superseded perlu dibersihkan.`
                        );
                        return;
                      }
                      const execRes = await apiFetch("/api/umrah/passport-integration/retention/purge", {
                        method: "POST",
                        headers: { "Content-Type": "application/json" },
                        body: JSON.stringify({
                          olderThanDays: erpCtx.retentionPolicyDays,
                          includeSupersededOnly: true,
                          dryRun: false,
                        }),
                      });
                      const execJson = (await execRes.json().catch(() => ({}))) as {
                        purgedIntakesCount?: number;
                        scrubbedDocsCount?: number;
                        error?: string;
                      };
                      if (!execRes.ok) {
                        notify(execJson.error || "Gagal menjalankan purge retensi.");
                        return;
                      }
                      notify(
                        `Purge retensi selesai: ${execJson.purgedIntakesCount || 0} intake lama & ${execJson.scrubbedDocsCount || 0} gambar superseded dibersihkan.`
                      );
                      await loadErpIntegrationContext();
                    } finally {
                      setRetentionBusy(false);
                    }
                  }}
                  className="inline-flex items-center gap-1 rounded-lg border border-amber-400/40 bg-amber-500/20 px-2.5 py-1 text-[11px] font-bold text-amber-200 hover:bg-amber-500/30 disabled:opacity-50"
                >
                  <ShieldCheck size={12} />
                  {retentionBusy ? "Membersihkan..." : `Purge >${erpCtx.retentionPolicyDays}h`}
                </button>
              )}
              <button
                type="button"
                onClick={() => void loadErpIntegrationContext()}
                className="inline-flex items-center gap-1 rounded-lg border border-white/20 bg-white/10 px-2.5 py-1 text-[11px] font-semibold text-white hover:bg-white/20"
              >
                <RefreshCw size={12} className={erpCtx.loading ? "animate-spin" : ""} /> Refresh
              </button>
              <button
                type="button"
                onClick={() => setShowIntegrationArchive((v) => !v)}
                className="inline-flex items-center gap-1 rounded-lg bg-[#F97316] px-2.5 py-1 text-[11px] font-bold text-white hover:bg-[#ea580c]"
              >
                {showIntegrationArchive ? "Sembunyikan Detail" : "Lihat Versi & Audit"}
              </button>
            </div>
          </div>

          {showIntegrationArchive && (
            <div className="grid grid-cols-1 gap-4 p-4 lg:grid-cols-2">
              {/* Preserved Document Versions */}
              <div className="space-y-2">
                <div className="text-xs font-black text-[#0F172A]">
                  Versi Paspor &amp; Gambar Asli ({erpCtx.passportVersions.length})
                </div>
                <div className="max-h-72 space-y-2 overflow-y-auto pr-1">
                  {erpCtx.passportVersions.slice(0, 20).map((doc) => (
                    <div
                      key={doc.id}
                      className={`rounded-lg border p-2.5 text-[11px] ${
                        doc.isLatest
                          ? "border-slate-200 bg-slate-50"
                          : "border-slate-200/70 bg-white opacity-80"
                      }`}
                    >
                      <div className="flex flex-wrap items-center justify-between gap-1.5">
                        <div className="font-bold text-[#0F172A]">
                          <span className="font-mono text-xs">{doc.documentNumber || doc.docCode}</span>{" "}
                          <span className="rounded bg-[#0F172A] px-1.5 py-0.5 text-[9.5px] font-bold text-white">
                            v{doc.version}
                          </span>{" "}
                          <span
                            className={`rounded px-1.5 py-0.5 text-[9.5px] font-bold ${
                              doc.isLatest
                                ? doc.processingStatus === "VERIFIED"
                                  ? "bg-emerald-100 text-emerald-800"
                                  : "bg-amber-100 text-amber-800"
                                : "bg-slate-200 text-slate-600"
                            }`}
                          >
                            {doc.isLatest ? doc.processingStatus : "SUPERSEDED"}
                          </span>
                        </div>
                        <div className="flex items-center gap-1.5">
                          {erpCtx.canViewRawPassportImages && doc.fileUrl && (
                            <button
                              type="button"
                              onClick={() =>
                                void openPreservedImageModal(
                                  doc.fileUrl!,
                                  `${doc.title} (v${doc.version})`,
                                  `${doc.fileName || "paspor-asli"} · ${formatBytesCompact(doc.fileSize || 0)}`
                                )
                              }
                              className="inline-flex items-center gap-1 rounded border border-slate-300 bg-white px-2 py-0.5 text-[10px] font-bold text-slate-700 hover:bg-slate-100"
                            >
                              <Eye size={11} /> Lihat Asli
                            </button>
                          )}
                          {erpCtx.canViewRawPassportImages && doc.isLatest && doc.passengerId != null && (
                            <button
                              type="button"
                              onClick={() => {
                                setSyncTargetPassengerId(String(doc.passengerId));
                                if (doc.bookingId) setSyncBookingId(String(doc.bookingId));
                                if (doc.visaApplicationId) setSyncVisaId(String(doc.visaApplicationId));
                                setReplaceMode("RESCAN_REPLACE");
                                notify(
                                  `Mode Re-scan aktif untuk Jamaah #${doc.passengerId} (${doc.documentNumber || doc.docCode}). Upload scan baru lalu klik Simpan & Integrasikan ke ERP.`
                                );
                              }}
                              className="inline-flex items-center gap-1 rounded bg-[#F97316]/15 px-2 py-0.5 text-[10px] font-bold text-[#c2410c] hover:bg-[#F97316]/25"
                            >
                              <RefreshCw size={10} /> Scan Ulang / Ganti
                            </button>
                          )}
                        </div>
                      </div>
                      <div className="mt-1 text-[10.5px] text-slate-600">
                        {doc.title} · Booking #{doc.bookingId}
                        {doc.visaApplicationId ? ` · Visa #${doc.visaApplicationId}` : ""}
                        {doc.passengerId ? ` · Jamaah #${doc.passengerId}` : ""}
                      </div>
                      {doc.notes && (
                        <div className="mt-0.5 text-[10px] text-slate-500">{doc.notes}</div>
                      )}
                    </div>
                  ))}
                  {erpCtx.passportVersions.length === 0 && (
                    <div className="rounded-lg border border-dashed border-slate-200 p-4 text-center text-[11px] text-slate-500">
                      Belum ada versi paspor tersimpan di database ERP.
                    </div>
                  )}
                </div>

                {erpCtx.canViewRawPassportImages && erpCtx.passportIntakes.length > 0 && (
                  <div className="pt-2 border-t border-slate-200">
                    <div className="mb-1.5 text-[11px] font-black text-[#0F172A]">
                      Arsip Intake Gambar Paspor ({erpCtx.passportIntakes.length})
                    </div>
                    <div className="max-h-44 space-y-1.5 overflow-y-auto pr-1">
                      {erpCtx.passportIntakes.slice(0, 12).map((intake) => (
                        <div
                          key={intake.id}
                          className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-[10.5px]"
                        >
                          <div className="min-w-0 truncate">
                            <span className="font-mono font-bold text-[#0F172A]">{intake.intakeCode}</span>{" "}
                            <span className="text-slate-600">{intake.originalFileName}</span>{" "}
                            <span className="text-slate-400">({formatBytesCompact(intake.fileSizeBytes)})</span>
                          </div>
                          <div className="flex items-center gap-1.5 shrink-0">
                            <button
                              type="button"
                              onClick={() =>
                                void openPreservedImageModal(
                                  intake.imageUrl,
                                  `Arsip Intake ${intake.intakeCode}`,
                                  `${intake.originalFileName} · ${intake.reviewStatus}`
                                )
                              }
                              className="inline-flex items-center gap-1 rounded border border-slate-300 bg-white px-2 py-0.5 text-[10px] font-bold text-slate-700 hover:bg-slate-100"
                            >
                              <Eye size={10} /> Lihat
                            </button>
                            {(erpCtx.actorRole === "admin" || erpCtx.actorRole === "finance") && (
                              <button
                                type="button"
                                disabled={intakeBusyId === intake.id}
                                onClick={async () => {
                                  setIntakeBusyId(intake.id);
                                  try {
                                    const res = await apiFetch(
                                      `/api/umrah/passport-integration/intakes/${intake.id}`,
                                      { method: "DELETE" }
                                    );
                                    const json = (await res.json().catch(() => ({}))) as { error?: string };
                                    if (!res.ok) {
                                      notify(json.error || "Arsip aktif tidak dapat dihapus langsung.");
                                      return;
                                    }
                                    notify(`Arsip intake ${intake.intakeCode} dihapus.`);
                                    await loadErpIntegrationContext();
                                  } finally {
                                    setIntakeBusyId(null);
                                  }
                                }}
                                className="inline-flex items-center gap-1 rounded border border-rose-200 bg-rose-50 px-2 py-0.5 text-[10px] font-bold text-rose-700 hover:bg-rose-100 disabled:opacity-50"
                              >
                                <Trash2 size={10} /> Hapus
                              </button>
                            )}
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </div>

              {/* Integration Audit Logs & Manual Corrections */}
              <div className="space-y-2">
                <div className="text-xs font-black text-[#0F172A]">
                  Riwayat Audit &amp; Koreksi Manual ({erpCtx.auditLogs.length})
                </div>
                <div className="max-h-72 space-y-2 overflow-y-auto pr-1">
                  {erpCtx.auditLogs.slice(0, 20).map((log) => {
                    let meta: Record<string, unknown> | null = null;
                    try {
                      meta = log.metadataJson ? JSON.parse(log.metadataJson) : null;
                    } catch {
                      meta = null;
                    }
                    const corrections = Array.isArray(meta?.manualCorrections)
                      ? (meta!.manualCorrections as PassportManualCorrection[])
                      : [];
                    return (
                      <div
                        key={log.id}
                        className="rounded-lg border border-slate-200 bg-slate-50/70 p-2.5 text-[11px]"
                      >
                        <div className="flex flex-wrap items-center justify-between gap-1.5">
                          <div className="flex items-center gap-1.5">
                            <span
                              className={`rounded px-1.5 py-0.5 text-[9.5px] font-bold ${
                                log.action === "RESCAN_REPLACE"
                                  ? "bg-blue-100 text-blue-800"
                                  : log.action === "REUSE_LINK"
                                  ? "bg-emerald-100 text-emerald-800"
                                  : log.action === "RETENTION_PURGE" || log.action === "INTAKE_DELETE"
                                  ? "bg-amber-100 text-amber-800"
                                  : "bg-slate-200 text-slate-800"
                              }`}
                            >
                              {log.action}
                            </span>
                            {log.version != null && (
                              <span className="font-mono text-[10px] font-bold text-slate-700">
                                v{log.version}
                              </span>
                            )}
                            <span className="text-[10px] text-slate-500">
                              oleh {log.actorEmail}
                            </span>
                          </div>
                          <span className="font-mono text-[10px] text-slate-400">
                            {new Date(log.createdAt).toLocaleString("id-ID", {
                              day: "2-digit",
                              month: "short",
                              hour: "2-digit",
                              minute: "2-digit",
                            })}
                          </span>
                        </div>
                        {log.summary && (
                          <div className="mt-1 text-[10.5px] font-medium text-slate-800">
                            {log.summary}
                          </div>
                        )}
                        {corrections.length > 0 && (
                          <div className="mt-1.5 flex flex-wrap gap-1">
                            {corrections.map((c, ci) => (
                              <span
                                key={`${log.id}-c-${ci}`}
                                className="inline-flex items-center gap-1 rounded border border-amber-300 bg-white px-1.5 py-0.5 text-[9.5px] font-mono"
                              >
                                <strong className="font-sans text-slate-600">{c.label}:</strong>
                                <span className="text-rose-700 line-through">{c.before}</span>
                                <span className="text-slate-400">→</span>
                                <span className="font-bold text-emerald-800">{c.after}</span>
                              </span>
                            ))}
                          </div>
                        )}
                      </div>
                    );
                  })}
                  {erpCtx.auditLogs.length === 0 && (
                    <div className="rounded-lg border border-dashed border-slate-200 p-4 text-center text-[11px] text-slate-500">
                      {erpCtx.canViewRawPassportImages
                        ? "Belum ada catatan audit integrasi paspor."
                        : "Catatan audit & data sensitif paspor dibatasi untuk role admin/finance/staff."}
                    </div>
                  )}
                </div>
              </div>
            </div>
          )}
        </div>
      )}

      {/* Preserved Original Passport Image Modal */}
      {archivePreviewModal && (
        <div
          className="fixed inset-0 z-[135] flex items-center justify-center bg-slate-900/75 p-4 backdrop-blur-[1px]"
          onClick={closeArchivePreviewModal}
        >
          <div
            className="flex w-full max-w-4xl flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between bg-[#0F172A] px-5 py-3 text-white">
              <div>
                <div className="text-sm font-black">{archivePreviewModal.title}</div>
                <div className="text-[11px] text-slate-300">{archivePreviewModal.subtitle}</div>
              </div>
              <button
                type="button"
                onClick={closeArchivePreviewModal}
                className="rounded-lg p-1.5 hover:bg-white/10"
              >
                <X size={16} />
              </button>
            </div>
            <div className="flex max-h-[75vh] min-h-[280px] items-center justify-center overflow-auto bg-slate-100 p-4">
              {archivePreviewModal.loading ? (
                <div className="flex items-center gap-2 text-xs font-semibold text-slate-600">
                  <Loader2 size={16} className="animate-spin text-[#F97316]" /> Memuat arsip gambar paspor asli...
                </div>
              ) : archivePreviewModal.error ? (
                <div className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-xs font-semibold text-rose-800">
                  {archivePreviewModal.error}
                </div>
              ) : archivePreviewModal.blobUrl ? (
                <img
                  src={archivePreviewModal.blobUrl}
                  alt={archivePreviewModal.title}
                  className="max-h-[68vh] rounded-lg border border-slate-300 bg-white object-contain shadow"
                />
              ) : null}
            </div>
          </div>
        </div>
      )}

      {/* Edit / Add Manifest Row Modal */}
      {editingRecord && (
        <div
          className="fixed inset-0 z-[120] flex items-center justify-center bg-slate-900/55 p-4 backdrop-blur-[1px]"
          onClick={() => setEditingRecord(null)}
        >
          <div
            className="w-full max-w-2xl rounded-2xl border border-slate-200 bg-white shadow-2xl overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between bg-[#0F172A] px-5 py-3.5 text-white">
              <div>
                <h3 className="text-sm font-black">
                  {records.some((r) => r.id === editingRecord.id)
                    ? "Edit Data Paspor Jamaah"
                    : "Tambah Baris Manifest Jamaah"}
                </h3>
                <p className="text-[11px] text-slate-300">
                  Perubahan otomatis tersimpan ke LocalStorage browser.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setEditingRecord(null)}
                className="rounded-lg p-1.5 hover:bg-white/10"
              >
                <X size={16} />
              </button>
            </div>

            <form
              onSubmit={(e) => {
                e.preventDefault();
                const updated: PassportManifestRecord = {
                  ...editingRecord,
                  passportType: (editingRecord.passportType || "").trim().toUpperCase(),
                  passportNumber: editingRecord.passportNumber.trim().toUpperCase(),
                  fullName: editingRecord.fullName.trim().toUpperCase(),
                  endorsementName: editingRecord.endorsementName.trim().toUpperCase(),
                  nationality: normalizeNationalityCode(editingRecord.nationality),
                  placeOfBirth: editingRecord.placeOfBirth.trim().toUpperCase(),
                  issuingOffice: editingRecord.issuingOffice.trim().toUpperCase(),
                  registrationNo: editingRecord.registrationNo.trim().toUpperCase(),
                  manuallyConfirmed: Boolean(editingRecord.manuallyConfirmed),
                  manuallyConfirmedAt: editingRecord.manuallyConfirmed
                    ? editingRecord.manuallyConfirmedAt || new Date().toISOString()
                    : undefined,
                  updatedAt: new Date().toISOString(),
                };
                setRecords((prev) => {
                  const idx = prev.findIndex((r) => r.id === updated.id);
                  if (idx >= 0) {
                    const next = [...prev];
                    next[idx] = updated;
                    return next;
                  }
                  return [...prev, updated];
                });
                setEditingRecord(null);
                notify("Data jamaah berhasil disimpan.");
              }}
              className="grid grid-cols-1 gap-3 p-5 sm:grid-cols-2 text-xs max-h-[75vh] overflow-y-auto"
            >
              <label className="space-y-1">
                <span className="font-bold text-slate-700">Nomor Paspor *</span>
                <input
                  required
                  value={editingRecord.passportNumber}
                  onChange={(e) =>
                    setEditingRecord({
                      ...editingRecord,
                      passportNumber: e.target.value.toUpperCase(),
                    })
                  }
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 font-mono uppercase"
                />
              </label>
              <label className="space-y-1">
                <span className="font-bold text-slate-700">Tipe Paspor</span>
                <input
                  value={editingRecord.passportType || ""}
                  onChange={(e) =>
                    setEditingRecord({
                      ...editingRecord,
                      passportType: e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, "").slice(0, 3),
                    })
                  }
                  placeholder="P / PD / PO"
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 font-mono uppercase"
                />
              </label>
              <label className="space-y-1">
                <span className="font-bold text-slate-700">No. Registrasi</span>
                <input
                  value={editingRecord.registrationNo}
                  onChange={(e) =>
                    setEditingRecord({
                      ...editingRecord,
                      registrationNo: e.target.value.toUpperCase(),
                    })
                  }
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 font-mono uppercase"
                />
              </label>
              <label className="space-y-1">
                <span className="font-bold text-slate-700">Kewarganegaraan (WN)</span>
                <input
                  value={editingRecord.nationality}
                  onChange={(e) =>
                    setEditingRecord({
                      ...editingRecord,
                      nationality: e.target.value.toUpperCase(),
                    })
                  }
                  placeholder="ID / MYS / SGP"
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 uppercase"
                />
              </label>
              <label className="space-y-1 sm:col-span-2">
                <span className="font-bold text-slate-700">Nama Lengkap *</span>
                <input
                  required
                  value={editingRecord.fullName}
                  onChange={(e) =>
                    setEditingRecord({
                      ...editingRecord,
                      fullName: e.target.value.toUpperCase(),
                    })
                  }
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 uppercase"
                />
              </label>
              <label className="space-y-1 sm:col-span-2">
                <span className="font-bold text-amber-800">Nama Tambahan (Endorsement)</span>
                <input
                  value={editingRecord.endorsementName}
                  onChange={(e) =>
                    setEditingRecord({
                      ...editingRecord,
                      endorsementName: e.target.value.toUpperCase(),
                    })
                  }
                  placeholder="CONTOH: AHMAD FAUZI BIN HASYIM"
                  className="w-full rounded-lg border border-amber-300 bg-amber-50/40 px-3 py-2 uppercase"
                />
              </label>
              <label className="space-y-1">
                <span className="font-bold text-slate-700">Jenis Kelamin (L/P)</span>
                <select
                  value={editingRecord.gender}
                  onChange={(e) =>
                    setEditingRecord({
                      ...editingRecord,
                      gender: e.target.value as "L" | "P" | "",
                    })
                  }
                  className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 uppercase"
                >
                  <option value="">— BELUM TERBACA —</option>
                  <option value="L">L (LAKI-LAKI)</option>
                  <option value="P">P (PEREMPUAN)</option>
                </select>
              </label>
              <label className="space-y-1">
                <span className="font-bold text-slate-700">Tempat Lahir</span>
                <input
                  value={editingRecord.placeOfBirth}
                  onChange={(e) =>
                    setEditingRecord({
                      ...editingRecord,
                      placeOfBirth: e.target.value.toUpperCase(),
                    })
                  }
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 uppercase"
                />
              </label>
              <label className="space-y-1">
                <span className="font-bold text-slate-700">Tanggal Lahir</span>
                <input
                  type="date"
                  value={editingRecord.dateOfBirth}
                  onChange={(e) =>
                    setEditingRecord({ ...editingRecord, dateOfBirth: e.target.value })
                  }
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 font-mono uppercase"
                />
              </label>
              <label className="space-y-1">
                <span className="font-bold text-slate-700">Tanggal Terbit</span>
                <input
                  type="date"
                  value={editingRecord.issueDate}
                  onChange={(e) =>
                    setEditingRecord({ ...editingRecord, issueDate: e.target.value })
                  }
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 font-mono uppercase"
                />
              </label>
              <label className="space-y-1">
                <span className="font-bold text-slate-700">Tanggal Habis Berlaku</span>
                <input
                  type="date"
                  value={editingRecord.expiryDate}
                  onChange={(e) =>
                    setEditingRecord({ ...editingRecord, expiryDate: e.target.value })
                  }
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 font-mono uppercase"
                />
              </label>
              <label className="space-y-1">
                <span className="font-bold text-slate-700">Kantor Imigrasi</span>
                <input
                  value={editingRecord.issuingOffice}
                  onChange={(e) =>
                    setEditingRecord({
                      ...editingRecord,
                      issuingOffice: e.target.value.toUpperCase(),
                    })
                  }
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 uppercase"
                />
              </label>
              <label className="space-y-1 sm:col-span-2">
                <span className="font-bold text-slate-700">Catatan</span>
                <input
                  value={editingRecord.notes || ""}
                  onChange={(e) =>
                    setEditingRecord({
                      ...editingRecord,
                      notes: e.target.value.toUpperCase(),
                    })
                  }
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 uppercase"
                />
              </label>
              <label className="sm:col-span-2 flex items-start gap-2.5 rounded-xl border border-slate-200 bg-slate-50 p-3 cursor-pointer">
                <input
                  type="checkbox"
                  checked={Boolean(editingRecord.manuallyConfirmed)}
                  onChange={(e) =>
                    setEditingRecord({
                      ...editingRecord,
                      manuallyConfirmed: e.target.checked,
                      manuallyConfirmedAt: e.target.checked
                        ? new Date().toISOString()
                        : undefined,
                    })
                  }
                  className="mt-0.5 h-4 w-4 accent-emerald-600 cursor-pointer"
                />
                <div>
                  <div className="font-black text-[#0F172A]">
                    Konfirmasi Manual Data Paspor (Human Review)
                  </div>
                  <div className="text-[11px] text-slate-600">
                    Centang setelah memastikan data cocok dengan paspor fisik/gambar bio-data.
                  </div>
                </div>
              </label>

              <div className="sm:col-span-2 flex items-center justify-end gap-2 border-t border-slate-100 pt-3">
                <button
                  type="button"
                  onClick={() => setEditingRecord(null)}
                  className="rounded-lg border border-slate-300 px-4 py-2 font-semibold text-slate-700 hover:bg-slate-50"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  className="rounded-lg bg-[#0F172A] px-4 py-2 font-bold text-white hover:bg-[#1e293b]"
                >
                  Simpan Perubahan
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Clean A4 Landscape Print Preview Modal */}
      {showPrintModal && (
        <div
          className="fixed inset-0 z-[130] flex flex-col bg-slate-900/75 p-4 print:static print:bg-white print:p-0"
          onClick={() => setShowPrintModal(false)}
        >
          <div
            className="mx-auto flex w-full max-w-6xl flex-1 flex-col overflow-hidden rounded-2xl bg-white shadow-2xl print:max-w-none print:rounded-none print:shadow-none"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between border-b border-slate-200 bg-[#0F172A] px-5 py-3 text-white print:hidden">
              <div className="text-sm font-black">
                Pratinjau Cetak Manifest Paspor Jamaah ({records.length} orang)
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => window.print()}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-[#F97316] px-3.5 py-1.5 text-xs font-bold text-white hover:bg-[#ea580c]"
                >
                  <Printer size={14} /> Cetak / Simpan PDF
                </button>
                <button
                  type="button"
                  onClick={() => setShowPrintModal(false)}
                  className="rounded-lg p-1.5 hover:bg-white/10"
                >
                  <X size={16} />
                </button>
              </div>
            </div>

            <div className="passport-manifest-print-sheet flex-1 overflow-auto p-6 print:p-0">
              <div className="mb-4 flex items-end justify-between border-b-2 border-[#0F172A] pb-3">
                <div>
                  <div className="text-base font-black text-[#0F172A]">
                    PT. TAMIMA JAYA WISATA
                  </div>
                  <div className="text-xs font-semibold text-slate-600">
                    MANIFEST DATA PASPOR JAMAAH / PENUMPANG UMROH
                  </div>
                </div>
                <div className="text-right text-[11px] text-slate-500">
                  <div>Tanggal Cetak: {new Date().toLocaleDateString("id-ID")}</div>
                  <div>Total Jamaah: <strong>{records.length} pax</strong></div>
                </div>
              </div>

              <table className="w-full border-collapse text-[10px]">
                <thead>
                  <tr className="bg-[#0F172A] text-white">
                    <th className="border border-slate-300 px-1.5 py-1.5 text-center">No</th>
                    <th className="border border-slate-300 px-2 py-1.5 text-left">No. Paspor</th>
                    <th className="border border-slate-300 px-2 py-1.5 text-left">Nama Lengkap</th>
                    <th className="border border-slate-300 px-2 py-1.5 text-left">Endorsement</th>
                    <th className="border border-slate-300 px-1.5 py-1.5 text-center">WN</th>
                    <th className="border border-slate-300 px-1.5 py-1.5 text-center">L/P</th>
                    <th className="border border-slate-300 px-2 py-1.5 text-left">Tempat / Tgl Lahir</th>
                    <th className="border border-slate-300 px-2 py-1.5 text-left">Terbit</th>
                    <th className="border border-slate-300 px-2 py-1.5 text-left">Berlaku s.d</th>
                    <th className="border border-slate-300 px-2 py-1.5 text-left">Kantor Imigrasi</th>
                    <th className="border border-slate-300 px-2 py-1.5 text-left">No. Reg</th>
                    <th className="border border-slate-300 px-2 py-1.5 text-left">Validasi</th>
                  </tr>
                </thead>
                <tbody>
                  {records.map((r, i) => (
                    <tr key={r.id} className={i % 2 === 1 ? "bg-slate-50" : "bg-white"}>
                      <td className="border border-slate-300 px-1.5 py-1 text-center">{i + 1}</td>
                      <td className="border border-slate-300 px-2 py-1 font-mono font-bold">
                        {r.passportNumber || "—"}
                        {r.passportType ? ` (${r.passportType})` : ""}
                      </td>
                      <td className="border border-slate-300 px-2 py-1 font-semibold">
                        {r.fullName || "—"}
                      </td>
                      <td className="border border-slate-300 px-2 py-1">
                        {r.endorsementName || "—"}
                      </td>
                      <td className="border border-slate-300 px-1.5 py-1 text-center">
                        {normalizeNationalityCode(r.nationality) || "—"}
                      </td>
                      <td className="border border-slate-300 px-1.5 py-1 text-center">
                        {r.gender || "—"}
                      </td>
                      <td className="border border-slate-300 px-2 py-1">
                        {[r.placeOfBirth, r.dateOfBirth].filter(Boolean).join(", ") || "—"}
                      </td>
                      <td className="border border-slate-300 px-2 py-1 font-mono">
                        {r.issueDate || "—"}
                      </td>
                      <td className="border border-slate-300 px-2 py-1 font-mono">
                        {r.expiryDate || "—"}
                      </td>
                      <td className="border border-slate-300 px-2 py-1">
                        {r.issuingOffice || "—"}
                      </td>
                      <td className="border border-slate-300 px-2 py-1 font-mono">
                        {r.registrationNo || "—"}
                      </td>
                      <td className="border border-slate-300 px-2 py-1 font-semibold">
                        {recordValidations[r.id]?.status || "—"}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      <CameraCaptureModal
        open={cameraModalOpen}
        onClose={() => setCameraModalOpen(false)}
        onCaptureFile={(file) => {
          void handleFilesSelected([file]);
        }}
        onOpenFallbackCapture={() => cameraInputRef.current?.click()}
      />
    </div>
  );
}
