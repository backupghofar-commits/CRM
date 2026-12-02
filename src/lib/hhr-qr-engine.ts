import { createHash } from "node:crypto";
import { createRequire } from "node:module";
import path from "node:path";
import { pathToFileURL } from "node:url";
import jsQR from "jsqr";
import type { Canvas, Image, SKRSContext2D } from "@napi-rs/canvas";

/* ==========================================================================
   HHR QR EXTRACTION ENGINE  (pure — no database, no HTTP)
   --------------------------------------------------------------------------
   Rules enforced here:
   - The engine only READS QR codes that already exist in the uploaded file.
   - It never generates, re-encodes, repairs or reconstructs a QR code.
   - The payload is returned byte-exact (no trim / normalise / re-case).
   - The stored image is a pixel-exact crop of the source pixels (lossless PNG);
     nothing is redrawn, sharpened, binarised or up-scaled.
   Detection is done on a throw-away working copy; the original pixels are
   only ever copied, never mutated.
   ========================================================================== */

export class QrProcessingError extends Error {}

export type QrBox = { x: number; y: number; width: number; height: number };

export type QrFinding = {
  page: number;
  index: number;
  status: "DECODED";
  /** Exact decoded text of the QR payload. */
  payload: string;
  /** Exact decoded bytes of the QR payload. */
  payloadBytes: Buffer;
  /** Lossless PNG crop of the original QR pixels. */
  image: Buffer;
  imageWidth: number;
  imageHeight: number;
  box: QrBox;
  pageWidth: number;
  pageHeight: number;
  renderScale: number;
  /** True when the stored crop was decoded again and produced the identical payload bytes. */
  verified: boolean;
  version: number;
};

export type QrPageNotFound = { page: number; index: 0; status: "QR_NOT_FOUND"; pageWidth: number; pageHeight: number; renderScale: number };

export type QrScanResult = {
  kind: "pdf" | "image";
  pagesTotal: number;
  pagesProcessed: number;
  truncated: boolean;
  findings: (QrFinding | QrPageNotFound)[];
  durationMs: number;
};

export type QrScanOptions = { maxPages?: number; deadlineMs?: number; maxQrPerPage?: number };

const MAX_IMAGE_PIXELS = 40_000_000;
const PDF_TARGET_LONG_SIDE = 2800;
const DEFAULT_MAX_PAGES = 20;
const DEFAULT_DEADLINE_MS = 60_000;
const DEFAULT_MAX_QR_PER_PAGE = 8;

/* ----------------------- runtime (non-bundled) loaders -------------------- */
// Native / ESM-only packages are loaded at runtime on purpose so the bundler never
// tries to inline them (next.config.ts stays untouched).
const runtimeRequire = createRequire(path.join(process.cwd(), "package.json"));

type CanvasModule = {
  createCanvas(width: number, height: number): Canvas;
  loadImage(source: Buffer): Promise<Image>;
};
let canvasModule: CanvasModule | null = null;
function canvasLib(): CanvasModule {
  if (!canvasModule) canvasModule = runtimeRequire("@napi-rs/canvas") as CanvasModule;
  return canvasModule;
}

type PdfPage = {
  getViewport(options: { scale: number }): { width: number; height: number };
  render(options: { canvasContext: unknown; canvas: unknown; viewport: unknown }): { promise: Promise<void> };
  cleanup(): void;
};
type PdfDocument = { numPages: number; getPage(pageNumber: number): Promise<PdfPage> };
type PdfLoadingTask = { promise: Promise<PdfDocument>; destroy(): Promise<void> };
type PdfjsModule = { getDocument(options: Record<string, unknown>): PdfLoadingTask };
let pdfjsPromise: Promise<PdfjsModule> | null = null;
function pdfjsLib(): Promise<PdfjsModule> {
  if (!pdfjsPromise) {
    const file = path.join(process.cwd(), "node_modules", "pdfjs-dist", "legacy", "build", "pdf.mjs");
    pdfjsPromise = import(/* @vite-ignore */ pathToFileURL(file).href) as Promise<PdfjsModule>;
  }
  return pdfjsPromise;
}

/* --------------------------------- helpers -------------------------------- */

export const sha256 = (bytes: Buffer | Uint8Array) => createHash("sha256").update(bytes).digest("hex");

export function detectFileKind(bytes: Buffer): "pdf" | "png" | "jpeg" | null {
  if (bytes.length >= 5 && bytes.subarray(0, 5).toString("latin1") === "%PDF-") return "pdf";
  if (bytes.length >= 8 && bytes.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))) return "png";
  if (bytes.length >= 3 && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) return "jpeg";
  return null;
}

type Point = { x: number; y: number };
type Found = { data: string; bytes: Buffer; corners: Point[]; version: number };
// jsQR's "onlyInvert" option is broken upstream (it crashes when no QR exists), so it is never used.
type Inversion = "dontInvert" | "attemptBoth";

function decodePixels(data: Uint8ClampedArray, width: number, height: number, inversion: Inversion, offset: Point = { x: 0, y: 0 }, scale = 1): Found | null {
  let result: ReturnType<typeof jsQR>;
  try { result = jsQR(data, width, height, { inversionAttempts: inversion }); } catch { return null; }
  if (!result) return null;
  // A real ticket QR carries data. jsQR can "decode" dense text texture into a version-1 symbol with an EMPTY payload;
  // that is a false positive, not a QR, so it is treated as "not detected" (never stored as an original QR).
  if (!result.binaryData || result.binaryData.length === 0) return null;
  const l = result.location;
  const corners = [l.topLeftCorner, l.topRightCorner, l.bottomRightCorner, l.bottomLeftCorner].map((p) => ({ x: p.x / scale + offset.x, y: p.y / scale + offset.y }));
  return { data: result.data, bytes: Buffer.from(result.binaryData), corners, version: result.version };
}

function newWhiteCanvas(width: number, height: number): { canvas: Canvas; ctx: SKRSContext2D } {
  const canvas = canvasLib().createCanvas(width, height);
  const ctx = canvas.getContext("2d");
  ctx.fillStyle = "#ffffff";
  ctx.fillRect(0, 0, width, height);
  return { canvas, ctx };
}

function copyCanvas(source: Canvas): { canvas: Canvas; ctx: SKRSContext2D } {
  const { canvas, ctx } = newWhiteCanvas(source.width, source.height);
  ctx.drawImage(source, 0, 0);
  return { canvas, ctx };
}

function decodeFull(canvas: Canvas, factor: number, inversion: Inversion): Found | null {
  if (factor === 1) {
    const ctx = canvas.getContext("2d");
    return decodePixels(ctx.getImageData(0, 0, canvas.width, canvas.height).data, canvas.width, canvas.height, inversion);
  }
  const width = Math.max(32, Math.round(canvas.width * factor));
  const height = Math.max(32, Math.round(canvas.height * factor));
  const { ctx } = newWhiteCanvas(width, height);
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = "high";
  ctx.drawImage(canvas, 0, 0, width, height);
  return decodePixels(ctx.getImageData(0, 0, width, height).data, width, height, inversion, { x: 0, y: 0 }, width / canvas.width);
}

function decodeTiles(canvas: Canvas, grid: number, inversion: Inversion): Found | null {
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

/** Looks for one QR code. Cheap strategies first; heavier ones only when nothing was found on the page yet. */
function findOneQr(work: Canvas, pageHasQr: boolean): Found | null {
  const attempts: Array<() => Found | null> = [
    () => decodeFull(work, 1, "dontInvert"),
    () => decodeFull(work, 0.5, "dontInvert"),
    () => decodeTiles(work, 2, "dontInvert"),
  ];
  if (!pageHasQr) {
    attempts.push(
      () => decodeFull(work, 0.35, "dontInvert"),
      () => decodeFull(work, 1, "attemptBoth"),
      () => decodeFull(work, 0.5, "attemptBoth"),
      () => decodeTiles(work, 3, "dontInvert"),
    );
  }
  for (const attempt of attempts) {
    const found = attempt();
    if (found) return found;
  }
  return null;
}

function boundsOf(corners: Point[], version: number, padModules: number, width: number, height: number): QrBox {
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

/** Pixel-exact crop of the ORIGINAL canvas, stored as lossless PNG. */
function cropPng(original: Canvas, box: QrBox): Buffer {
  const source = original.getContext("2d").getImageData(box.x, box.y, box.width, box.height);
  const target = canvasLib().createCanvas(box.width, box.height);
  target.getContext("2d").putImageData(source, 0, 0);
  return target.toBuffer("image/png");
}

async function verifyCrop(png: Buffer, expected: Buffer): Promise<boolean> {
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

async function scanCanvas(original: Canvas, page: number, renderScale: number, maxQr: number, deadline: number): Promise<(QrFinding | QrPageNotFound)[]> {
  const work = copyCanvas(original);
  const results: (QrFinding | QrPageNotFound)[] = [];
  let index = 0;
  while (index < maxQr && Date.now() < deadline) {
    const found = findOneQr(work.canvas, index > 0);
    if (!found) break;
    index += 1;
    // Try a standard quiet zone first, then progressively wider crops until the crop decodes to the same bytes.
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
      page, index, status: "DECODED", payload: found.data, payloadBytes: found.bytes, image,
      imageWidth: box.width, imageHeight: box.height, box, pageWidth: original.width, pageHeight: original.height,
      renderScale, verified, version: found.version,
    });
    // Mask the area on the WORKING COPY only, so a further QR on the same page can be found.
    const mask = boundsOf(found.corners, found.version, 6, work.canvas.width, work.canvas.height);
    work.ctx.fillStyle = "#ffffff";
    work.ctx.fillRect(mask.x, mask.y, mask.width, mask.height);
  }
  if (!results.length) results.push({ page, index: 0, status: "QR_NOT_FOUND", pageWidth: original.width, pageHeight: original.height, renderScale });
  return results;
}

/* ------------------------------- entry point ------------------------------ */

export async function scanFileForQr(bytes: Buffer, declaredMime: string, options: QrScanOptions = {}): Promise<QrScanResult> {
  const started = Date.now();
  const deadline = started + (options.deadlineMs ?? DEFAULT_DEADLINE_MS);
  const maxPages = options.maxPages ?? DEFAULT_MAX_PAGES;
  const maxQr = options.maxQrPerPage ?? DEFAULT_MAX_QR_PER_PAGE;
  const kind = detectFileKind(bytes);
  if (!kind) throw new QrProcessingError("Isi file bukan PDF, JPG, atau PNG yang valid.");
  const declaredKind = declaredMime === "application/pdf" ? "pdf" : declaredMime === "image/png" ? "png" : declaredMime === "image/jpeg" ? "jpeg" : null;
  if (declaredKind !== kind) throw new QrProcessingError("Isi file tidak sesuai dengan tipe yang dideklarasikan.");

  if (kind !== "pdf") {
    let image: Image;
    try { image = await canvasLib().loadImage(bytes); } catch { throw new QrProcessingError("Gambar tidak dapat dibaca atau rusak."); }
    if (!image.width || !image.height) throw new QrProcessingError("Gambar tidak valid.");
    if (image.width * image.height > MAX_IMAGE_PIXELS) throw new QrProcessingError("Resolusi gambar terlalu besar (maks 40 megapiksel).");
    const { canvas, ctx } = newWhiteCanvas(image.width, image.height);
    ctx.drawImage(image, 0, 0);
    const findings = await scanCanvas(canvas, 1, 1, maxQr, deadline);
    return { kind: "image", pagesTotal: 1, pagesProcessed: 1, truncated: false, findings, durationMs: Date.now() - started };
  }

  const pdfjs = await pdfjsLib();
  const loading = pdfjs.getDocument({
    data: new Uint8Array(bytes), isEvalSupported: false, useSystemFonts: false, disableFontFace: true, verbosity: 0,
    standardFontDataUrl: `${path.join(process.cwd(), "node_modules", "pdfjs-dist", "standard_fonts")}${path.sep}`,
  });
  let pdf: PdfDocument;
  try { pdf = await loading.promise; } catch { await loading.destroy().catch(() => undefined); throw new QrProcessingError("PDF tidak dapat dibaca (rusak atau terkunci)."); }
  try {
    const pagesTotal = pdf.numPages;
    const limit = Math.min(pagesTotal, maxPages);
    const findings: (QrFinding | QrPageNotFound)[] = [];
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
      findings.push(...(await scanCanvas(canvas, pageNumber, Math.round(scale * 1000) / 1000, maxQr, deadline)));
      processed += 1;
    }
    return { kind: "pdf", pagesTotal, pagesProcessed: processed, truncated: processed < pagesTotal, findings, durationMs: Date.now() - started };
  } catch (error) {
    if (error instanceof QrProcessingError) throw error;
    throw new QrProcessingError("PDF gagal diproses. Pastikan file tidak rusak.");
  } finally {
    await loading.destroy().catch(() => undefined);
  }
}
