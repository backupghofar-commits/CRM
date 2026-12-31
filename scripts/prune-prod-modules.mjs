#!/usr/bin/env node
/**
 * Safe deployment size auditor & optional production node_modules pruner.
 *
 * Modes:
 *   node scripts/prune-prod-modules.mjs --check        (read-only, verifies sizes & prints report)
 *   node scripts/prune-prod-modules.mjs --dry-run      (read-only, shows exact bytes reclaimable)
 *   node scripts/prune-prod-modules.mjs --apply        (prunes .map, .d.ts, .vite cache, unused libc/tess files)
 *   node scripts/prune-prod-modules.mjs --apply --server-only
 *                                                      (also removes frontend-only packages already bundled in dist/)
 *
 * IMPORTANT: Only run --apply inside an ephemeral production deploy stage AFTER `npm run build`.
 * Never run --apply on an active development workspace where tsc/vite/tests need dev artifacts.
 */

import fs from 'node:fs';
import path from 'node:path';

const TARGET_MAX_MB = 250;
const SAFETY_MARGIN_MB = 50;

const SERVER_RUNTIME_ROOTS = [
  '@napi-rs/canvas',
  'pdfjs-dist',
  'pg',
  'tesseract.js',
];

const args = new Set(process.argv.slice(2));
const apply = args.has('--apply');
const serverOnly = args.has('--server-only');
const checkOnly = args.has('--check') || (!apply && !args.has('--dry-run'));

const rootDir = process.cwd();
const nmDir = path.join(rootDir, 'node_modules');

function fmt(bytes) {
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

function getDirStats(dir) {
  let bytes = 0;
  let files = 0;
  if (!fs.existsSync(dir)) return { bytes, files };
  const stack = [dir];
  while (stack.length > 0) {
    const cur = stack.pop();
    let entries;
    try {
      entries = fs.readdirSync(cur, { withFileTypes: true });
    } catch {
      continue;
    }
    for (const e of entries) {
      const fp = path.join(cur, e.name);
      if (e.isDirectory()) {
        stack.push(fp);
      } else if (e.isFile()) {
        try {
          bytes += fs.statSync(fp).size;
          files += 1;
        } catch {
          // ignore unreadable entries
        }
      }
    }
  }
  return { bytes, files };
}

function resolveClosure(roots) {
  const seen = new Set();
  const queue = [...roots];
  while (queue.length > 0) {
    const name = queue.shift();
    if (seen.has(name)) continue;
    const pj = path.join(nmDir, name, 'package.json');
    if (!fs.existsSync(pj)) continue;
    seen.add(name);
    try {
      const meta = JSON.parse(fs.readFileSync(pj, 'utf8'));
      const deps = { ...meta.dependencies, ...meta.optionalDependencies };
      for (const d of Object.keys(deps)) {
        if (!seen.has(d)) queue.push(d);
      }
    } catch {
      // ignore malformed package.json
    }
  }
  return seen;
}

function detectIsGlibc() {
  if (process.platform !== 'linux') return false;
  try {
    return Boolean(process.report?.getReport?.()?.header?.glibcVersionRuntime);
  } catch {
    return false;
  }
}

function collectRemovalTargets() {
  const targets = [];
  const pushTarget = (fp, reason) => {
    if (!fs.existsSync(fp)) return;
    const st = fs.statSync(fp);
    const bytes = st.isDirectory() ? getDirStats(fp).bytes : st.size;
    targets.push({ fp, bytes, reason, isDir: st.isDirectory() });
  };

  // 1. Local Vite prebundle cache
  pushTarget(path.join(nmDir, '.vite'), 'vite_cache');
  pushTarget(path.join(nmDir, '.vite-temp'), 'vite_cache');

  // 2. Unused libc binding on Linux x64
  if (process.platform === 'linux' && process.arch === 'x64') {
    if (detectIsGlibc()) {
      pushTarget(path.join(nmDir, '@napi-rs', 'canvas-linux-x64-musl'), 'unused_musl_binary');
      pushTarget(path.join(nmDir, '@rolldown', 'binding-linux-x64-musl'), 'unused_musl_binary');
      pushTarget(path.join(nmDir, 'lightningcss-linux-x64-musl'), 'unused_musl_binary');
      pushTarget(
        path.join(nmDir, '@tailwindcss', 'node', 'node_modules', 'lightningcss', 'node_modules', 'lightningcss-linux-x64-musl'),
        'unused_musl_binary'
      );
    } else {
      pushTarget(path.join(nmDir, '@napi-rs', 'canvas-linux-x64-gnu'), 'unused_gnu_binary');
    }
  }

  // 3. Unused Tesseract traineddata variant (server uses 4.0.0_best_int; browser uses CDN)
  pushTarget(path.join(nmDir, '@tesseract.js-data', 'eng', '4.0.0'), 'unused_tess_4_0_0');

  // 4. Unused non-LSTM and relaxedsimd Tesseract WASM binaries (server uses OEM=1 LSTM)
  const tessCoreDir = path.join(nmDir, 'tesseract.js-core');
  if (fs.existsSync(tessCoreDir)) {
    for (const name of fs.readdirSync(tessCoreDir)) {
      const isNonLstm = name.startsWith('tesseract-core') && !name.includes('lstm') && !name.endsWith('.d.ts');
      const isRelaxed = name.includes('relaxedsimd');
      if (isNonLstm || isRelaxed) {
        pushTarget(path.join(tessCoreDir, name), 'unused_tess_wasm');
      }
    }
  }

  // 4b. Unused pdfjs-dist subdirectories in --server-only mode
  // (server only loads legacy/build/pdf.mjs + standard_fonts/)
  const unusedPdfjsDirs = [];
  if (serverOnly) {
    for (const sub of ['build', 'web', 'cmaps', 'image_decoders', 'wasm', 'types']) {
      const p = path.join(nmDir, 'pdfjs-dist', sub);
      unusedPdfjsDirs.push(p);
      pushTarget(p, 'unused_pdfjs_dir');
    }
  }

  // 5. Optional: mark frontend-only & dev packages already bundled into dist/
  const removedPkgDirs = new Set();
  if (serverOnly) {
    const keep = resolveClosure(SERVER_RUNTIME_ROOTS);
    const keepNorm = new Set([...keep].map((n) => n.replace(/\\/g, '/')));
    for (const entry of fs.readdirSync(nmDir, { withFileTypes: true })) {
      if (entry.name.startsWith('.') || entry.name === '@napi-rs') continue;
      if (entry.name.startsWith('@') && entry.isDirectory()) {
        const scopeDir = path.join(nmDir, entry.name);
        for (const sub of fs.readdirSync(scopeDir, { withFileTypes: true })) {
          const pkgName = `${entry.name}/${sub.name}`;
          if (!keepNorm.has(pkgName)) {
            const fullPkgPath = path.join(scopeDir, sub.name);
            removedPkgDirs.add(fullPkgPath);
            pushTarget(fullPkgPath, 'non_server_pkg');
          }
        }
      } else if (entry.isDirectory()) {
        if (!keepNorm.has(entry.name)) {
          const fullPkgPath = path.join(nmDir, entry.name);
          removedPkgDirs.add(fullPkgPath);
          pushTarget(fullPkgPath, 'non_server_pkg');
        }
      }
    }
  }

  // 6. All .map source maps and .d.ts declarations inside remaining node_modules
  const skipDirs = new Set([
    path.join(nmDir, '.vite'),
    path.join(nmDir, '.vite-temp'),
    path.join(nmDir, '@napi-rs', 'canvas-linux-x64-musl'),
    path.join(nmDir, '@tesseract.js-data', 'eng', '4.0.0'),
    ...unusedPdfjsDirs,
    ...removedPkgDirs,
  ]);
  const removedTessFiles = new Set(targets.filter((t) => t.reason === 'unused_tess_wasm').map((t) => t.fp));
  const stack = [nmDir];
  while (stack.length > 0) {
    const cur = stack.pop();
    if (skipDirs.has(cur)) continue;
    let entries;
    try {
      entries = fs.readdirSync(cur, { withFileTypes: true });
    } catch {
      continue;
    }
    for (const e of entries) {
      const fp = path.join(cur, e.name);
      if (e.isDirectory()) {
        if (skipDirs.has(fp)) continue;
        stack.push(fp);
      } else if (e.isFile()) {
        if (removedTessFiles.has(fp)) continue;
        if (e.name.endsWith('.map')) {
          try {
            targets.push({ fp, bytes: fs.statSync(fp).size, reason: 'source_map', isDir: false });
          } catch {}
        } else if (e.name.endsWith('.d.ts') || e.name.endsWith('.d.mts') || e.name.endsWith('.d.cts')) {
          try {
            targets.push({ fp, bytes: fs.statSync(fp).size, reason: 'type_decl', isDir: false });
          } catch {}
        }
      }
    }
  }

  return targets;
}

function summarizeWorkspace() {
  const sourceKeep = [
    'src',
    'public',
    'migrations',
    'package.json',
    'bun.lock',
    'index.html',
    'metadata.json',
    'firebase-applet-config.json',
    'firebase-blueprint.json',
    'firestore.rules',
    'vite.config.ts',
    'server.ts',
    '.env.example',
    'scripts/build-server.mjs',
    'scripts/prune-prod-modules.mjs',
  ];
  let sourceBytes = 0;
  for (const item of sourceKeep) {
    const fp = path.join(rootDir, item);
    if (!fs.existsSync(fp)) continue;
    const st = fs.statSync(fp);
    sourceBytes += st.isDirectory() ? getDirStats(fp).bytes : st.size;
  }
  const distBytes = getDirStats(path.join(rootDir, 'dist')).bytes;
  const serverJsPath = path.join(rootDir, 'server.js');
  const serverJsBytes = fs.existsSync(serverJsPath) ? fs.statSync(serverJsPath).size : 0;
  const nmBytes = getDirStats(nmDir).bytes;
  const serverClosure = resolveClosure(SERVER_RUNTIME_ROOTS);
  let serverRawBytes = 0;
  for (const pkg of serverClosure) {
    serverRawBytes += getDirStats(path.join(nmDir, pkg)).bytes;
  }
  return { sourceBytes, distBytes, serverJsBytes, nmBytes, serverRawBytes, serverPkgCount: serverClosure.size };
}

const stats = summarizeWorkspace();
const targets = collectRemovalTargets();

const byReason = {};
const seenPaths = new Set();
let totalReclaimBytes = 0;
for (const t of targets) {
  if (seenPaths.has(t.fp)) continue;
  seenPaths.add(t.fp);
  totalReclaimBytes += t.bytes;
  byReason[t.reason] = (byReason[t.reason] || 0) + t.bytes;
}

console.log('=== DEPLOYMENT STORAGE REPORT ===');
console.log(`Source-only upload (excl. node_modules, dist, docs, tests): ${fmt(stats.sourceBytes)}`);
console.log(`Prebuilt dist/:                                             ${fmt(stats.distBytes)}`);
console.log(`Prebuilt server.js:                                         ${fmt(stats.serverJsBytes)}`);
console.log(`Source + prebuilt (no node_modules):                        ${fmt(stats.sourceBytes + stats.distBytes + stats.serverJsBytes)}`);
console.log(`Current node_modules/:                                      ${fmt(stats.nmBytes)}`);
console.log(`Server runtime closure (${stats.serverPkgCount} pkgs, unpruned):             ${fmt(stats.serverRawBytes)}`);
console.log('--- Reclaimable via --apply ---');
for (const [reason, bytes] of Object.entries(byReason).sort((a, b) => b[1] - a[1])) {
  console.log(`  ${reason.padEnd(24)} ${fmt(bytes)}`);
}
console.log(`Estimated after prune (on current tree):                    ${fmt(stats.nmBytes - totalReclaimBytes)}`);

if (apply) {
  console.log('\nApplying prune...');
  let removedBytes = 0;
  let removedCount = 0;
  for (const t of targets) {
    if (!fs.existsSync(t.fp)) continue;
    try {
      fs.rmSync(t.fp, { recursive: true, force: true });
      removedBytes += t.bytes;
      removedCount += 1;
    } catch {
      // skip locked/missing paths
    }
  }
  const postNmBytes = getDirStats(nmDir).bytes;
  const totalDeployBytes = postNmBytes + stats.distBytes + stats.serverJsBytes;
  console.log(`Removed ${removedCount} entries (${fmt(removedBytes)}).`);
  console.log(`Remaining node_modules/: ${fmt(postNmBytes)}`);
  console.log(`Total runtime bundle (node_modules + dist + server.js): ${fmt(totalDeployBytes)}`);
  if (totalDeployBytes > TARGET_MAX_MB * 1024 * 1024) {
    console.error(`FAIL: Runtime bundle exceeds ${TARGET_MAX_MB} MB limit!`);
    process.exit(1);
  }
  console.log(`PASS: Within ${TARGET_MAX_MB} MB limit (margin: ${fmt(TARGET_MAX_MB * 1024 * 1024 - totalDeployBytes)}).`);
} else if (checkOnly) {
  const sourceUploadMb = (stats.sourceBytes + stats.distBytes + stats.serverJsBytes) / (1024 * 1024);
  const okSource = sourceUploadMb < TARGET_MAX_MB - SAFETY_MARGIN_MB;
  console.log(
    okSource
      ? `PASS: Source upload package (${sourceUploadMb.toFixed(2)} MB) is well below ${TARGET_MAX_MB} MB target.`
      : `WARN: Source upload package (${sourceUploadMb.toFixed(2)} MB) exceeds ${TARGET_MAX_MB - SAFETY_MARGIN_MB} MB safety threshold.`
  );
  if (!okSource) process.exit(1);
}
