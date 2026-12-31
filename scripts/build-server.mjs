import { build } from 'esbuild';

await build({
  entryPoints: ['server.ts'],
  bundle: true,
  platform: 'node',
  format: 'esm',
  minify: true,
  outfile: 'server.js',
  logLevel: 'warning',
  banner: {
    js: "import { createRequire as __tamimaCreateRequire } from 'node:module'; const require = __tamimaCreateRequire(import.meta.url);",
  },
  // Only native bindings, dynamic worker/asset loaders, optional dev Vite,
  // and pg (optional pg-native) remain external in node_modules.
  external: [
    'vite',
    '@napi-rs/canvas',
    'tesseract.js',
    'pdfjs-dist',
    'pg',
    'pg-native',
  ],
});
