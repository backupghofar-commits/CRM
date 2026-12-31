import {
  normalizeNationalityCode,
  parsePassportDateInput,
} from "./id-passport-scanner";

export interface PassportBaselineSnapshot {
  passportNumber: string;
  passportType: string;
  fullName: string;
  endorsementName: string;
  nationality: string;
  gender: string;
  placeOfBirth: string;
  dateOfBirth: string;
  issueDate: string;
  expiryDate: string;
  issuingOffice: string;
  registrationNo: string;
  personalNumber: string;
}

export interface PassportManualCorrection {
  field: keyof PassportBaselineSnapshot;
  label: string;
  before: string;
  after: string;
}

export interface ExistingErpPassengerRef {
  id: number;
  groupId: number | null;
  bookingId: number | null;
  hhrPassengerId: number | null;
  firestoreManifestId: string | null;
  fullName: string;
  passportNumber: string | null;
  passportExpiry: string | null;
  visaNumber: string | null;
  gender: string | null;
  nationality: string | null;
  phone: string | null;
  roomPreference: string | null;
  specialNeeds: string | null;
  status: string;
}

export interface PassportSyncCandidateInput {
  manifestRecordId?: string | null;
  targetPassengerId?: number | null;
  fullName: string;
  endorsementName?: string | null;
  passportNumber: string;
  passportExpiry?: string | null;
  gender?: string | null; // "M" | "F" | "L" | "P" | ""
  nationality?: string | null;
}

export type PassengerMatchResolution =
  | {
      kind: "REUSE_EXISTING";
      passenger: ExistingErpPassengerRef;
      matchedBy:
        | "TARGET_ID"
        | "MANIFEST_ID"
        | "PASSPORT_NUMBER"
        | "NAME_UNASSIGNED";
      conflict: null;
    }
  | {
      kind: "CREATE_NEW";
      passenger: null;
      matchedBy: null;
      conflict: null;
    }
  | {
      kind: "CONFLICT";
      passenger: ExistingErpPassengerRef | null;
      matchedBy: "PASSPORT_OWNED_BY_OTHER" | "TARGET_NOT_FOUND";
      conflict: string;
    };

export interface PassengerUpdateDiff {
  field: string;
  label: string;
  before: string;
  after: string;
}

const BASELINE_FIELD_META: Array<{
  field: keyof PassportBaselineSnapshot;
  label: string;
  kind: "text" | "date" | "nationality" | "gender" | "passport";
}> = [
  { field: "passportNumber", label: "No. Paspor", kind: "passport" },
  { field: "passportType", label: "Tipe Paspor", kind: "text" },
  { field: "fullName", label: "Nama Lengkap", kind: "text" },
  { field: "endorsementName", label: "Nama Endorsement", kind: "text" },
  { field: "nationality", label: "Kewarganegaraan", kind: "nationality" },
  { field: "gender", label: "Jenis Kelamin", kind: "gender" },
  { field: "placeOfBirth", label: "Tempat Lahir", kind: "text" },
  { field: "dateOfBirth", label: "Tanggal Lahir", kind: "date" },
  { field: "issueDate", label: "Tanggal Terbit", kind: "date" },
  { field: "expiryDate", label: "Tanggal Habis Berlaku", kind: "date" },
  { field: "issuingOffice", label: "Kantor Imigrasi", kind: "text" },
  { field: "registrationNo", label: "No. Registrasi", kind: "text" },
  { field: "personalNumber", label: "NIK / No. Opsional", kind: "text" },
];

export function normalizePassportNumberKey(raw: string | null | undefined): string {
  return String(raw ?? "")
    .trim()
    .toUpperCase()
    .replace(/[^A-Z0-9]/g, "");
}

export function normalizePersonNameKey(raw: string | null | undefined): string {
  return String(raw ?? "")
    .trim()
    .toUpperCase()
    .replace(/\s+/g, " ");
}

export function normalizeErpGender(
  raw: string | null | undefined
): "M" | "F" | null {
  const s = String(raw ?? "").trim().toUpperCase();
  if (s === "L" || s === "M") return "M";
  if (s === "P" || s === "F") return "F";
  return null;
}

function canonicalizeBaselineValue(
  raw: string | null | undefined,
  kind: "text" | "date" | "nationality" | "gender" | "passport"
): string {
  const trimmed = String(raw ?? "").trim();
  if (!trimmed) return "";
  if (kind === "passport") return normalizePassportNumberKey(trimmed);
  if (kind === "date") return parsePassportDateInput(trimmed) || trimmed.toUpperCase();
  if (kind === "nationality") {
    return normalizeNationalityCode(trimmed) || trimmed.toUpperCase();
  }
  if (kind === "gender") return normalizeErpGender(trimmed) || trimmed.toUpperCase();
  return normalizePersonNameKey(trimmed);
}

/**
 * Compares original OCR/MRZ extracted values with final user-submitted values
 * to produce an auditable list of manual corrections without flagging pure
 * formatting normalization (e.g., "05 JUL 1976" == "1976-07-05").
 */
export function computePassportManualCorrections(
  baseline: Partial<PassportBaselineSnapshot> | null | undefined,
  current: Partial<PassportBaselineSnapshot>
): PassportManualCorrection[] {
  if (!baseline) return [];
  const diffs: PassportManualCorrection[] = [];
  for (const meta of BASELINE_FIELD_META) {
    const rawBefore = String(baseline[meta.field] ?? "").trim();
    const rawAfter = String(current[meta.field] ?? "").trim();
    const normBefore = canonicalizeBaselineValue(rawBefore, meta.kind);
    const normAfter = canonicalizeBaselineValue(rawAfter, meta.kind);
    if (normBefore !== normAfter) {
      diffs.push({
        field: meta.field,
        label: meta.label,
        before: rawBefore || "(kosong)",
        after: rawAfter || "(dikosongkan)",
      });
    }
  }
  return diffs;
}

/**
 * Resolves whether an incoming verified passport should reuse/update an existing
 * umrah_passengers record, create a new passenger record, or abort cleanly on
 * duplicate-passport ownership conflict.
 */
export function resolvePassengerForPassportSync(
  incoming: PassportSyncCandidateInput,
  existingPassengers: ReadonlyArray<ExistingErpPassengerRef>
): PassengerMatchResolution {
  const incomingPp = normalizePassportNumberKey(incoming.passportNumber);
  const incomingName = normalizePersonNameKey(incoming.fullName);
  const manifestId = incoming.manifestRecordId?.trim() || null;

  const ownerOfIncomingPassport = incomingPp
    ? existingPassengers.find(
        (p) => normalizePassportNumberKey(p.passportNumber) === incomingPp
      ) || null
    : null;

  if (incoming.targetPassengerId != null) {
    const target =
      existingPassengers.find((p) => p.id === incoming.targetPassengerId) || null;
    if (!target) {
      return {
        kind: "CONFLICT",
        passenger: null,
        matchedBy: "TARGET_NOT_FOUND",
        conflict: `Jamaah ERP #${incoming.targetPassengerId} tidak ditemukan.`,
      };
    }
    if (ownerOfIncomingPassport && ownerOfIncomingPassport.id !== target.id) {
      return {
        kind: "CONFLICT",
        passenger: ownerOfIncomingPassport,
        matchedBy: "PASSPORT_OWNED_BY_OTHER",
        conflict: `No. Paspor ${incoming.passportNumber} sudah terdaftar milik jamaah #${ownerOfIncomingPassport.id} (${ownerOfIncomingPassport.fullName}).`,
      };
    }
    return {
      kind: "REUSE_EXISTING",
      passenger: target,
      matchedBy: "TARGET_ID",
      conflict: null,
    };
  }

  if (manifestId) {
    const byManifest =
      existingPassengers.find((p) => p.firestoreManifestId === manifestId) || null;
    if (byManifest) {
      if (ownerOfIncomingPassport && ownerOfIncomingPassport.id !== byManifest.id) {
        return {
          kind: "CONFLICT",
          passenger: ownerOfIncomingPassport,
          matchedBy: "PASSPORT_OWNED_BY_OTHER",
          conflict: `No. Paspor ${incoming.passportNumber} sudah dipakai jamaah #${ownerOfIncomingPassport.id} (${ownerOfIncomingPassport.fullName}).`,
        };
      }
      return {
        kind: "REUSE_EXISTING",
        passenger: byManifest,
        matchedBy: "MANIFEST_ID",
        conflict: null,
      };
    }
  }

  if (ownerOfIncomingPassport) {
    return {
      kind: "REUSE_EXISTING",
      passenger: ownerOfIncomingPassport,
      matchedBy: "PASSPORT_NUMBER",
      conflict: null,
    };
  }

  if (incomingName) {
    const unassignedNameMatches = existingPassengers.filter(
      (p) =>
        !normalizePassportNumberKey(p.passportNumber) &&
        normalizePersonNameKey(p.fullName) === incomingName
    );
    if (unassignedNameMatches.length === 1) {
      return {
        kind: "REUSE_EXISTING",
        passenger: unassignedNameMatches[0],
        matchedBy: "NAME_UNASSIGNED",
        conflict: null,
      };
    }
  }

  return {
    kind: "CREATE_NEW",
    passenger: null,
    matchedBy: null,
    conflict: null,
  };
}

/**
 * Produces a non-destructive update payload + field diff for an existing
 * umrah_passengers record so unrelated operational attributes (phone, visaNumber,
 * roomPreference, hhrPassengerId) are strictly preserved.
 */
export function buildPassengerNonDestructiveUpdate(
  existing: ExistingErpPassengerRef,
  incoming: PassportSyncCandidateInput,
  resolvedGroupId: number | null,
  resolvedBookingId: number | null
): {
  patch: {
    groupId: number | null;
    bookingId: number | null;
    firestoreManifestId: string | null;
    fullName: string;
    passportNumber: string | null;
    passportExpiry: string | null;
    gender: "M" | "F" | null;
    nationality: string | null;
    specialNeeds: string | null;
  };
  diffs: PassengerUpdateDiff[];
} {
  const nextFullName =
    normalizePersonNameKey(incoming.fullName) || existing.fullName;
  const nextPassport =
    normalizePassportNumberKey(incoming.passportNumber) || existing.passportNumber;
  const parsedExpiry = incoming.passportExpiry
    ? parsePassportDateInput(incoming.passportExpiry) || null
    : null;
  const nextExpiry = parsedExpiry ?? existing.passportExpiry;
  const nextGender = normalizeErpGender(incoming.gender) ?? normalizeErpGender(existing.gender);
  const normNat = incoming.nationality
    ? normalizeNationalityCode(incoming.nationality) || incoming.nationality.trim().toUpperCase()
    : null;
  const nextNat = normNat || existing.nationality;
  const nextGroupId = resolvedGroupId ?? existing.groupId;
  const nextBookingId = resolvedBookingId ?? existing.bookingId;
  const nextManifestId =
    incoming.manifestRecordId?.trim() || existing.firestoreManifestId;

  let nextSpecialNeeds = existing.specialNeeds;
  const endorsement = String(incoming.endorsementName || "").trim().toUpperCase();
  if (endorsement) {
    const marker = `Endorsement: ${endorsement}`;
    const existingText = existing.specialNeeds || "";
    if (!existingText.toUpperCase().includes(endorsement)) {
      nextSpecialNeeds = existingText
        ? `${existingText} | ${marker}`.slice(0, 1000)
        : marker.slice(0, 1000);
    }
  }

  const diffs: PassengerUpdateDiff[] = [];
  const checkDiff = (
    field: string,
    label: string,
    beforeVal: unknown,
    afterVal: unknown
  ) => {
    const b = String(beforeVal ?? "").trim();
    const a = String(afterVal ?? "").trim();
    if (b !== a) {
      diffs.push({
        field,
        label,
        before: b || "(kosong)",
        after: a || "(kosong)",
      });
    }
  };

  checkDiff("fullName", "Nama Lengkap", existing.fullName, nextFullName);
  checkDiff("passportNumber", "No. Paspor", existing.passportNumber, nextPassport);
  checkDiff("passportExpiry", "Expired Paspor", existing.passportExpiry, nextExpiry);
  checkDiff("gender", "Gender", existing.gender, nextGender);
  checkDiff("nationality", "Kewarganegaraan", existing.nationality, nextNat);
  checkDiff("groupId", "Umrah Group", existing.groupId, nextGroupId);
  checkDiff("bookingId", "Booking", existing.bookingId, nextBookingId);

  return {
    patch: {
      groupId: nextGroupId,
      bookingId: nextBookingId,
      firestoreManifestId: nextManifestId,
      fullName: nextFullName.slice(0, 180),
      passportNumber: nextPassport ? nextPassport.slice(0, 60) : null,
      passportExpiry: nextExpiry,
      gender: nextGender,
      nationality: nextNat ? nextNat.slice(0, 80) : null,
      specialNeeds: nextSpecialNeeds,
    },
    diffs,
  };
}
