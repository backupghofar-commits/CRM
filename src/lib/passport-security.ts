/**
 * Shared client + server security validation, dimension inspection, and PII/MRZ
 * masking utilities for Passport Scan uploads, archives, and audit logging.
 * Uses pure Uint8Array so it runs identically in browsers and Node.js.
 */

export const ALLOWED_PASSPORT_IMAGE_MIMES = new Set([
  'image/jpeg',
  'image/png',
  'image/webp',
]);

export const ALLOWED_PASSPORT_UPLOAD_MIMES = new Set([
  'image/jpeg',
  'image/png',
  'image/webp',
  'application/pdf',
  'application/zip',
  'application/x-zip-compressed',
]);

export const PASSPORT_MAX_ARCHIVE_BYTES = 12 * 1024 * 1024; // 12 MB preserved archive ceiling
export const PASSPORT_MAX_CLIENT_UPLOAD_BYTES = 20 * 1024 * 1024; // 20 MB upload/ZIP/PDF ceiling
export const PASSPORT_MAX_IMAGE_DIM = 10000;
export const PASSPORT_MAX_PIXELS = 40_000_000; // 40 MP anti-pixel-bomb ceiling
export const DEFAULT_PASSPORT_RETENTION_DAYS = 90;
export const PASSPORT_LOCAL_RETENTION_MS = 24 * 60 * 60 * 1000; // 24 hours local browser cache TTL

export function normalizePassportMime(rawMime: string, fileName?: string): string {
  const clean = String(rawMime || '').trim().toLowerCase().split(';')[0];
  if (clean === 'image/jpg' || clean === 'image/pjpeg') return 'image/jpeg';
  if (clean === 'application/x-zip-compressed' || clean === 'multipart/x-zip') {
    return 'application/zip';
  }
  if (clean && clean !== 'application/octet-stream') return clean;

  const lower = String(fileName || '').trim().toLowerCase();
  if (lower.endsWith('.jpg') || lower.endsWith('.jpeg')) return 'image/jpeg';
  if (lower.endsWith('.png')) return 'image/png';
  if (lower.endsWith('.webp')) return 'image/webp';
  if (lower.endsWith('.pdf')) return 'application/pdf';
  if (lower.endsWith('.zip')) return 'application/zip';
  return clean;
}

export function hasDangerousScriptHeader(bytes: Uint8Array): boolean {
  if (!bytes || bytes.length < 4) return false;
  const sampleLen = Math.min(bytes.length, 512);
  let text = '';
  for (let i = 0; i < sampleLen; i++) {
    const c = bytes[i];
    if (c === 0) continue;
    text += String.fromCharCode(c);
  }
  const trimmed = text.trimStart().toLowerCase();
  return (
    trimmed.startsWith('<svg') ||
    trimmed.startsWith('<!doctype html') ||
    trimmed.startsWith('<html') ||
    trimmed.startsWith('<script') ||
    trimmed.startsWith('<?xml') ||
    /<script[\s>]/i.test(trimmed) ||
    /<svg[\s>]/i.test(trimmed)
  );
}

export function matchesMagicBytesUint8(bytes: Uint8Array, mimeType: string): boolean {
  if (!bytes || bytes.length < 4) return false;
  const mime = normalizePassportMime(mimeType);
  if (hasDangerousScriptHeader(bytes)) return false;

  if (mime === 'image/jpeg') {
    return bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff;
  }

  if (mime === 'image/png') {
    return (
      bytes.length >= 8 &&
      bytes[0] === 0x89 &&
      bytes[1] === 0x50 &&
      bytes[2] === 0x4e &&
      bytes[3] === 0x47 &&
      bytes[4] === 0x0d &&
      bytes[5] === 0x0a &&
      bytes[6] === 0x1a &&
      bytes[7] === 0x0a
    );
  }

  if (mime === 'image/webp') {
    if (bytes.length < 12) return false;
    const riff =
      bytes[0] === 0x52 &&
      bytes[1] === 0x49 &&
      bytes[2] === 0x46 &&
      bytes[3] === 0x46;
    const webp =
      bytes[8] === 0x57 &&
      bytes[9] === 0x45 &&
      bytes[10] === 0x42 &&
      bytes[11] === 0x50;
    return riff && webp;
  }

  if (mime === 'application/pdf') {
    let offset = 0;
    while (offset < Math.min(16, bytes.length) && bytes[offset] <= 0x20) {
      offset++;
    }
    return (
      bytes.length >= offset + 5 &&
      bytes[offset] === 0x25 && // %
      bytes[offset + 1] === 0x50 && // P
      bytes[offset + 2] === 0x44 && // D
      bytes[offset + 3] === 0x46 && // F
      bytes[offset + 4] === 0x2d // -
    );
  }

  if (mime === 'application/zip') {
    return (
      bytes[0] === 0x50 &&
      bytes[1] === 0x4b &&
      ((bytes[2] === 0x03 && bytes[3] === 0x04) ||
        (bytes[2] === 0x05 && bytes[3] === 0x06))
    );
  }

  return false;
}

function readU16BE(bytes: Uint8Array, offset: number): number {
  return ((bytes[offset] << 8) | bytes[offset + 1]) >>> 0;
}

function readU32BE(bytes: Uint8Array, offset: number): number {
  return (
    ((bytes[offset] << 24) |
      (bytes[offset + 1] << 16) |
      (bytes[offset + 2] << 8) |
      bytes[offset + 3]) >>>
    0
  );
}

export function parseImageDimensionsUint8(
  bytes: Uint8Array,
  mimeType: string
): { width: number; height: number } | null {
  const mime = normalizePassportMime(mimeType);
  if (!matchesMagicBytesUint8(bytes, mime)) return null;

  if (mime === 'image/png') {
    if (bytes.length < 24) return null;
    // Expect IHDR chunk right after the 8-byte PNG signature
    if (
      bytes[12] !== 0x49 ||
      bytes[13] !== 0x48 ||
      bytes[14] !== 0x44 ||
      bytes[15] !== 0x52
    ) {
      return null;
    }
    const width = readU32BE(bytes, 16);
    const height = readU32BE(bytes, 20);
    if (width <= 0 || height <= 0) return null;
    return { width, height };
  }

  if (mime === 'image/jpeg') {
    let offset = 2;
    while (offset + 4 <= bytes.length) {
      if (bytes[offset] !== 0xff) {
        offset++;
        continue;
      }
      while (offset < bytes.length && bytes[offset] === 0xff) {
        offset++;
      }
      if (offset >= bytes.length) break;
      const marker = bytes[offset++];
      // Standalone markers without length field
      if (marker === 0x00 || marker === 0x01 || (marker >= 0xd0 && marker <= 0xd9)) {
        if (marker === 0xd9 || marker === 0xda) break; // EOI or SOS
        continue;
      }
      if (offset + 2 > bytes.length) break;
      const segLen = readU16BE(bytes, offset);
      if (segLen < 2 || offset + segLen > bytes.length) break;

      // SOF0..SOF15 excluding DHT(C4), JPG(C8), DAC(CC)
      const isSof =
        marker >= 0xc0 &&
        marker <= 0xcf &&
        marker !== 0xc4 &&
        marker !== 0xc8 &&
        marker !== 0xcc;
      if (isSof) {
        if (segLen < 7 || offset + 7 > bytes.length) return null;
        const height = readU16BE(bytes, offset + 3);
        const width = readU16BE(bytes, offset + 5);
        if (width <= 0 || height <= 0) return null;
        return { width, height };
      }
      offset += segLen;
    }
    return null;
  }

  if (mime === 'image/webp') {
    if (bytes.length < 30) return null;
    const tag =
      String.fromCharCode(bytes[12], bytes[13], bytes[14], bytes[15]);
    if (tag === 'VP8 ') {
      // Lossy keyframe: look for 0x9d 0x01 0x2a signature at bytes 23..25
      if (
        bytes[23] === 0x9d &&
        bytes[24] === 0x01 &&
        bytes[25] === 0x2a &&
        bytes.length >= 30
      ) {
        const width = (bytes[26] | (bytes[27] << 8)) & 0x3fff;
        const height = (bytes[28] | (bytes[29] << 8)) & 0x3fff;
        if (width > 0 && height > 0) return { width, height };
      }
      return null;
    }
    if (tag === 'VP8L') {
      if (bytes[20] === 0x2f && bytes.length >= 25) {
        const b0 = bytes[21];
        const b1 = bytes[22];
        const b2 = bytes[23];
        const b3 = bytes[24];
        const width = 1 + (b0 | ((b1 & 0x3f) << 8));
        const height =
          1 + (((b1 & 0xc0) >> 6) | (b2 << 2) | ((b3 & 0x0f) << 10));
        if (width > 0 && height > 0) return { width, height };
      }
      return null;
    }
    if (tag === 'VP8X') {
      if (bytes.length >= 30) {
        const width = 1 + (bytes[24] | (bytes[25] << 8) | (bytes[26] << 16));
        const height = 1 + (bytes[27] | (bytes[28] << 8) | (bytes[29] << 16));
        if (width > 0 && height > 0) return { width, height };
      }
      return null;
    }
    return null;
  }

  return null;
}

export function validatePassportBinaryUpload(
  bytes: Uint8Array,
  mimeType: string,
  opts?: {
    minDim?: number;
    maxDim?: number;
    maxPixels?: number;
    maxBytes?: number;
    requireRasterImage?: boolean;
  }
): { ok: true; mimeType: string; width?: number; height?: number } | { ok: false; error: string } {
  const mime = normalizePassportMime(mimeType);
  const maxBytes = opts?.maxBytes ?? PASSPORT_MAX_ARCHIVE_BYTES;
  const minDim = opts?.minDim ?? 1;
  const maxDim = opts?.maxDim ?? PASSPORT_MAX_IMAGE_DIM;
  const maxPixels = opts?.maxPixels ?? PASSPORT_MAX_PIXELS;

  if (!bytes || bytes.length === 0) {
    return { ok: false, error: 'File kosong (0 byte) tidak dapat diproses.' };
  }
  if (bytes.length > maxBytes) {
    return {
      ok: false,
      error: `Ukuran file (${(bytes.length / (1024 * 1024)).toFixed(2)} MB) melebihi batas maksimal ${(maxBytes / (1024 * 1024)).toFixed(0)} MB.`,
    };
  }
  if (hasDangerousScriptHeader(bytes)) {
    return {
      ok: false,
      error: 'File ditolak karena terdeteksi konten HTML/SVG/Script yang tidak diizinkan.',
    };
  }
  const allowedSet = opts?.requireRasterImage
    ? ALLOWED_PASSPORT_IMAGE_MIMES
    : ALLOWED_PASSPORT_UPLOAD_MIMES;
  if (!allowedSet.has(mime)) {
    return {
      ok: false,
      error: opts?.requireRasterImage
        ? 'Tipe file paspor harus JPG, PNG, atau WEBP.'
        : 'Format file tidak didukung. Gunakan JPG, PNG, WEBP, PDF, atau ZIP.',
    };
  }
  if (!matchesMagicBytesUint8(bytes, mime)) {
    return {
      ok: false,
      error: `Isi biner file tidak cocok dengan deklarasi format (${mime}).`,
    };
  }

  if (ALLOWED_PASSPORT_IMAGE_MIMES.has(mime)) {
    const dims = parseImageDimensionsUint8(bytes, mime);
    if (!dims) {
      return {
        ok: false,
        error: 'Header dimensi gambar tidak terbaca atau file gambar korup.',
      };
    }
    if (dims.width < minDim || dims.height < minDim) {
      return {
        ok: false,
        error: `Dimensi gambar terlalu kecil (${dims.width}×${dims.height}px; minimal ${minDim}px).`,
      };
    }
    if (dims.width > maxDim || dims.height > maxDim || dims.width * dims.height > maxPixels) {
      return {
        ok: false,
        error: `Dimensi gambar terlalu besar (${dims.width}×${dims.height}px; maksimal ${maxDim}px / ${(maxPixels / 1_000_000).toFixed(0)} MP).`,
      };
    }
    return { ok: true, mimeType: mime, width: dims.width, height: dims.height };
  }

  return { ok: true, mimeType: mime };
}

export function maskPassportNumber(raw: string | null | undefined): string {
  const clean = String(raw || '').trim().toUpperCase();
  if (!clean) return '';
  if (clean.length <= 4) return '*'.repeat(clean.length);
  return `${'*'.repeat(clean.length - 4)}${clean.slice(-4)}`;
}

export function maskMrzLine(raw: string | null | undefined): string {
  const clean = String(raw || '').trim().toUpperCase().replace(/\s+/g, '');
  if (!clean) return '';
  if (clean.startsWith('P')) {
    const prefix = clean.slice(0, Math.min(5, clean.length));
    const tail = clean.slice(prefix.length).replace(/[A-Z0-9]/g, '*');
    return `${prefix}${tail}`;
  }
  // Line 2: mask document number, DOB, expiry, optional ID while preserving country code & '<'
  return clean
    .split('')
    .map((ch, idx) => {
      if (ch === '<') return '<';
      if (idx >= 10 && idx <= 12) return ch; // 3-letter nationality code
      if (idx === 20) return ch; // Sex M/F/<
      if (idx >= 5 && idx <= 8) return ch; // Keep last 4 chars of passport number
      return '*';
    })
    .join('');
}

export function scrubSensitiveText(raw: string | null | undefined): string {
  if (!raw) return '';
  return String(raw)
    .replace(/Bearer\s+[A-Za-z0-9._-]+/gi, 'Bearer [REDACTED]')
    .replace(/data:(?:image|application)\/[a-z0-9.+-]+;base64,[A-Za-z0-9+/=]{16,}/gi, '[IMAGE_DATA_REDACTED]')
    .replace(/\bP<[A-Z<]{10,44}\b/g, 'P<[MRZ_REDACTED]')
    .replace(/\b[A-Z0-9<]{9}\d[A-Z]{3}\d{7}[MF<]\d{7}[A-Z0-9<]{10,17}\b/g, '[MRZ_LINE2_REDACTED]');
}
