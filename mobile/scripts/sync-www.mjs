// Copies the owner portal (one codebase) into www/ for the native app.
// Web-only pieces (public website, serverless API) stay out of the app bundle.
import { cpSync, rmSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const mobile = join(here, '..'), portal = join(mobile, '..'), www = join(mobile, 'www');

rmSync(www, { recursive: true, force: true });
mkdirSync(www, { recursive: true });
for (const d of ['css', 'js']) cpSync(join(portal, d), join(www, d), { recursive: true });
cpSync(join(mobile, 'assets', 'fonts'), join(www, 'css', 'fonts'), { recursive: true });
cpSync(join(mobile, 'assets', 'inter.css'), join(www, 'css', 'inter.css'));

let html = readFileSync(join(portal, 'index.html'), 'utf8');
html = html
  .replace('<html lang="en">', '<html lang="en" class="is-app">')
  .replace(/<meta name="viewport"[^>]*>/, '<meta name="viewport" content="width=device-width,initial-scale=1,maximum-scale=1,user-scalable=no,viewport-fit=cover,interactive-widget=resizes-content">\n<meta name="theme-color" content="#FFFFFF">\n<meta name="format-detection" content="telephone=no">')
  .replace(/<link rel="preconnect"[^>]*>\s*/g, '')
  .replace(/<link href="https:\/\/fonts\.googleapis\.com[^>]*>/, '<link rel="stylesheet" href="css/inter.css">')
  .replace(/\?v=\d+/g, '')
  .replace(/<title>[^<]*<\/title>/, '<title>Benchly</title>');
if (!html.includes('class="is-app"')) throw new Error('could not mark is-app');
if (html.includes('fonts.googleapis')) throw new Error('remote font link left in app build');
writeFileSync(join(www, 'index.html'), html);
console.log('www ready:', www);
