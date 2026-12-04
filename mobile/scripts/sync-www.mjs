// Builds www/ for the native app from the owner portal (one codebase).
// - Keeps the portal's load order, but ships ONE minified stylesheet and ONE
//   minified script (fewer files to parse, smaller, no cache-busting queries).
// - Bundles the Inter font and preloads it, so the app never waits on the network.
// - Web-only pieces (public website, serverless API) stay out of the app.
// Usage: node scripts/sync-www.mjs [--dev]   (--dev skips minification)
import { cpSync, rmSync, mkdirSync, readFileSync, writeFileSync, statSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { transformSync } from 'esbuild';

const here = dirname(fileURLToPath(import.meta.url));
const mobile = join(here, '..'), portal = join(mobile, '..'), www = join(mobile, 'www');
const dev = process.argv.includes('--dev');

rmSync(www, { recursive: true, force: true });
mkdirSync(join(www, 'fonts'), { recursive: true });
cpSync(join(mobile, 'assets', 'fonts'), join(www, 'fonts'), { recursive: true });

const html = readFileSync(join(portal, 'index.html'), 'utf8');

/* 1. Stylesheets, in document order -> app.css */
const cssFiles = [...html.matchAll(/<link rel="stylesheet" href="(css\/[^"?]+)(?:\?v=\d+)?">/g)].map(m => m[1]);
let css = readFileSync(join(mobile, 'assets', 'inter.css'), 'utf8');
for (const f of cssFiles) css += '\n' + readFileSync(join(portal, f), 'utf8');
css = transformSync(css, { loader: 'css', minify: !dev, target: ['chrome110', 'safari16'] }).code;
writeFileSync(join(www, 'app.css'), css);

/* 2. Scripts, in document order -> app.js. They are classic scripts sharing
      globals, so concatenation keeps their meaning. Inline flags (ICON_DUO) are kept;
      the is-app detector isn't needed because the class is set in the HTML. */
const parts = [];
for (const m of html.matchAll(/<script(?: src="(js\/[^"?]+)(?:\?v=\d+)?")?>([\s\S]*?)<\/script>/g)) {
  if (m[1]) parts.push(`/* ${m[1]} */\n` + readFileSync(join(portal, m[1]), 'utf8'));
  else if (!/is-app/.test(m[2])) parts.push(m[2]);
}
let js = parts.map(p => p.replace(/^'use strict';?/m, '')).join('\n;\n');
js = transformSync(js, { loader: 'js', minify: !dev, target: 'chrome110', legalComments: 'none' }).code;
writeFileSync(join(www, 'app.js'), js);

/* 3. HTML shell */
const body = html.slice(html.indexOf('<body>') + 6, html.indexOf('</body>')).replace(/<script[\s\S]*?<\/script>\s*/g, '').trim();
const fav = (html.match(/<link rel="icon"[^>]*>/) || [''])[0];
const out = `<!doctype html>
<html lang="en" class="is-app">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1,maximum-scale=1,user-scalable=no,viewport-fit=cover,interactive-widget=resizes-content">
<meta name="theme-color" content="#FFFFFF">
<meta name="format-detection" content="telephone=no">
<title>Benchly</title>
${fav}
<link rel="preload" href="fonts/inter-latin.woff2" as="font" type="font/woff2" crossorigin>
<link rel="stylesheet" href="app.css">
</head>
<body>
${body}
<script src="app.js"></script>
</body>
</html>
`;
if (/fonts\.googleapis|\?v=\d/.test(out)) throw new Error('remote font or cache-buster left in app build');
writeFileSync(join(www, 'index.html'), out);
const kb = f => (statSync(join(www, f)).size / 1024).toFixed(0) + ' KB';
console.log(`www ready: ${cssFiles.length} stylesheets -> app.css ${kb('app.css')}, ${parts.length} scripts -> app.js ${kb('app.js')}`);
