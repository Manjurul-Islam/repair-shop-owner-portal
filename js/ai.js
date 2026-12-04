/* =====================================================================
   Benchly AI assistant
   - Every feature drafts; a person confirms before anything is saved or sent.
   - Online mode: POST /api/ai (Vercel function holds the provider key).
   - Offline mode: built-in rules and templates, so every feature works without a key.
   ===================================================================== */

const AI = {
  status: null, checking: null,
  cfg() {
    const d = { lang: 'en', token: '', on: { intake: true, photo: true, message: true, diagnose: true, review: true, ask: true } };
    const s = DB.settings.ai = Object.assign(d, DB.settings.ai || {}); s.on = Object.assign(d.on, s.on || {}); return s;
  },
  enabled(k) { return this.cfg().on[k] !== false; },
  live() { return !!(this.status && this.status.configured); },
  label() { return this.live() ? `AI · ${this.status.model}` : 'Offline rules'; },
  check(force) {
    if (this.checking && !force) return this.checking;
    const ctl = new AbortController(), t = setTimeout(() => ctl.abort(), 3500);
    this.checking = fetch((window.API_BASE || '') + 'api/ai', { cache: 'no-store', signal: ctl.signal })
      .then(r => r.ok && /json/.test(r.headers.get('content-type') || '') ? r.json() : { configured: false })
      .catch(() => ({ configured: false }))
      .then(s => { clearTimeout(t); this.status = s; document.dispatchEvent(new CustomEvent('ai:status')); return s; });
    return this.checking;
  },
  ctx() {
    return { today: todayS(), lang: this.cfg().lang, shop: DB.settings.shop, currency: cur(),
      services: DB.settings.services.map(s => s.id), conditions: COND.map(c => c[0]) };
  },
  /* run(task, input, {image, offline}) -> { result, mode: 'ai' | 'offline', note } */
  async run(task, input, o = {}) {
    await this.check();
    const offline = async note => ({ result: o.offline ? await o.offline() : null, mode: 'offline', note });
    if (!this.live()) return offline('');
    try {
      const r = await fetch((window.API_BASE || '') + 'api/ai', { method: 'POST', headers: { 'Content-Type': 'application/json', 'X-Benchly-Token': this.cfg().token || '' },
        body: JSON.stringify({ task, input, image: o.image || null, context: { ...this.ctx(), ...(o.ctx || {}) } }) });
      const d = await r.json().catch(() => ({}));
      if (!r.ok) throw new Error(d.error || 'AI request failed');
      return { result: d.result, mode: 'ai', note: '' };
    } catch (e) { return offline(`AI unavailable (${e.message}). Used offline rules.`); }
  }
};

/* ---------------- shared helpers ---------------- */
const aiDigits = s => String(s || '').replace(/\D/g, '');
const aiPhone = s => { const d = aiDigits(s); const m = d.match(/(01[3-9]\d{8})$/); return m ? m[1] : ''; };
const aiFirst = n => String(n || '').trim().split(/\s+/)[0] || 'there';
const aiDev = j => `${j.brand} ${j.model}`.trim();
const aiBadge = () => `<span class="ai-mode ${AI.live() ? 'on' : ''}">${ic(AI.live() ? 'aiBeautify' : 'zap', 13, 'noduo')}${esc(AI.label())}</span>`;
function aiLangSeg(name, v) { return `<div class="seg ai-lang" data-seg="${name}">${[['en', 'English'], ['bn', 'বাংলা'], ['both', 'Both']].map(([k, l]) => `<button type="button" class="${v === k ? 'on' : ''}" data-v="${k}">${l}</button>`).join('')}</div>`; }
const WD = ['sunday', 'monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday'];

/* =====================================================================
   1. QUICK INTAKE (offline parser)
   ===================================================================== */
const AI_COND_RE = [
  ['screen_crack', /(crack|broken|shatter)\w*\s+(screen|display|glass)|(screen|display)\s+(is\s+)?(crack|broken|shatter)|ভাঙ/],
  ['screen_scratch', /scratch/], ['back_crack', /back\s*(glass|panel)?\s*(is\s*)?(crack|broken)|(crack|broken)\w*\s+back/],
  ['frame_dent', /dent/], ['camera_glass', /camera\s*(glass|lens)\s*(is\s*)?(crack|broken)|(crack|broken)\w*\s+camera\s*(glass|lens)/],
  ['buttons', /(button|power key|volume key)s?\s*(not|isn'?t|doesn'?t|faulty|broken|stuck)/], ['water', /water|wet|liquid|rain|পানি|ভিজ/], ['bent', /\bbent\b|বাঁক/]
];
function aiParseIntake(text) {
  const raw = String(text || ''), lo = ' ' + raw.toLowerCase().replace(/\s+/g, ' ') + ' ', out = { customer: {}, cond: [], notes: [] };
  const ph = aiPhone(raw.replace(/[\s-]/g, '').match(/(\+?88)?01[3-9]\d{8}/) ? raw.replace(/[\s-]/g, '').match(/(\+?88)?01[3-9]\d{8}/)[0] : ''); if (ph) out.customer.phone = ph;
  const im = raw.match(/\b(\d{15})\b/); if (im) out.imei = im[1];
  const M = MODELS.find(m => m.re.test(lo));
  if (M) { out.brand = M.brand; out.model = M.model; }
  else {
    const B = BRANDS.find(b => b[1].test(lo)); if (B) out.brand = B[0];
    const g = raw.match(/\b(i ?phone\s?(?:\d{1,2}|x[rs]?|se)(?:\s?(?:pro max|pro|plus|mini|max))?|galaxy\s?[a-z]?\s?\d{1,3}\w*|redmi\s?(?:note\s?)?\d{1,2}\w*(?:\s?pro)?|poco\s?[a-z]\d\w*|pixel\s?\d\w*|realme\s?[a-z]?\d{1,3}\w*|vivo\s?[a-z]\d{1,3}\w*|oppo\s?[a-z]\d{1,3}\w*|(?:infinix|tecno|symphony|walton|nokia|huawei)\s?[a-z]*\s?\d{1,3}\w*|[a-z]\d{2,3}[a-z]?)\b/i);
    if (g) { let m = g[1].replace(/\s+/g, ' ').trim(); if (/^i ?phone/i.test(m)) { m = m.replace(/^i ?phone\s?/i, 'iPhone '); out.brand = 'Apple'; } else if (/^galaxy/i.test(m)) { m = 'Galaxy ' + m.replace(/^galaxy\s?/i, '').toUpperCase(); out.brand = 'Samsung'; } else m = m.replace(/\b\w/g, c => c.toUpperCase()); out.model = m; }
  }
  // customer: phone match first, then a known name, else the leading words before the first comma
  const byPhone = ph && DB.customers.find(c => aiPhone(c.phone) === ph);
  const byName = !byPhone && !ph && DB.customers.filter(c => c.name && new RegExp(`\\b${c.name.toLowerCase().replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\b`).test(lo)).sort((a, b) => b.name.length - a.name.length)[0];
  const known = byPhone || byName;
  if (known) { out.customer.id = known.id; out.customer.name = known.name; }
  else {
    const lead = raw.split(/[,;\n]/)[0].replace(/(\+?88)?01[3-9][\d\s-]{8,}/, '').trim();
    if (lead && /^[A-Za-z\u0980-\u09FF][A-Za-z\u0980-\u09FF .'-]{1,40}$/.test(lead) && lead.split(/\s+/).length <= 4 && !(BRANDS.some(b => b[1].test(lead.toLowerCase())) || /phone|screen|battery|galaxy|redmi|pixel/i.test(lead))) {
      out.customer.name = lead.replace(/\b\w/g, c => c.toUpperCase());
      const first = DB.customers.filter(c => aiFirst(c.name).toLowerCase() === aiFirst(lead).toLowerCase());
      if (ph && first.length) out.notes.push(`New customer, because ${ph} isn’t on file. ${first.length === 1 ? first[0].name + ' (' + first[0].phone + ')' : 'Others named ' + aiFirst(lead)} already exist${first.length === 1 ? 's' : ''}; pick them instead if it’s the same person.`);
      else if (first.length === 1 && lead.split(/\s+/).length === 1) { out.customer.id = first[0].id; out.customer.name = first[0].name; out.notes.push(`Matched “${lead}” to ${first[0].name}. Change it if this is someone else.`); }
    }
  }
  // service from the issue
  const svc = DB.settings.services.find(s => s.id !== 'diag' && svcRe(s).test(lo)) || (/স্ক্রিন|ডিসপ্লে/.test(lo) && svcCfg('screen')) || (/ব্যাটারি/.test(lo) && svcCfg('battery')) || (/চার্জ/.test(lo) && svcCfg('port')) || (/পানি|ভিজ/.test(lo) && svcCfg('water'));
  if (svc) out.service = svc.id;
  // issue text: the clause that mentions the problem
  const parts = raw.split(/[,;\n]/).map(s => s.trim()).filter(Boolean);
  const issue = parts.filter(p => (svc && svcRe(svc).test(p.toLowerCase())) || /not|n't|won|no |dead|slow|hot|crack|broke|issue|problem|stuck|water|drop|lines|noise|ভাঙ|সমস্যা|কাজ করে না|চার্জ|পানি/i.test(p)).filter(p => !/^(advance|paid|deposit|pin|pattern|password)\b/i.test(p));
  out.issue = issue.join(', ') || (svc ? svc.name : '');
  if (/\b(original|oem|genuine|asli|আসল)\b/.test(lo)) out.grade = 'original'; else if (/\b(compatible|copy|cheap|budget|high copy)\b/.test(lo)) out.grade = 'compatible';
  out.priority = /\b(urgent|asap|emergency|right now)\b|জরুরি/.test(lo) ? 'urgent' : /\b(quick|fast|priority|express)\b/.test(lo) ? 'high' : 'normal';
  // due date
  let due = null; const t0 = parseD(todayS());
  if (/\btoday\b|আজ/.test(lo)) due = todayS();
  else if (/day after tomorrow|পরশু/.test(lo)) due = addDays(todayS(), 2);
  else if (/\btomorrow\b|\btmr\b|আগামীকাল|কাল/.test(lo)) due = addDays(todayS(), 1);
  else { const n = lo.match(/in (\d{1,2}) days?/); if (n) due = addDays(todayS(), +n[1]); const w = WD.find(d => new RegExp(`\\b(on |by |next )?${d}\\b`).test(lo)); if (!due && w) { const k = (WD.indexOf(w) - t0.getDay() + 7) % 7 || 7; due = addDays(todayS(), k); }
    const dm = lo.match(/\b(\d{1,2})[\/.-](\d{1,2})\b/) || lo.match(/\b(\d{1,2})\s?(jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)\w*/); if (!due && dm) { const mon = isNaN(dm[2]) ? 'janfebmaraprmayjunjulaugsepoctnovdec'.indexOf(dm[2]) / 3 : +dm[2] - 1; const y = t0.getFullYear(); let d = new Date(y, mon, +dm[1]); if (d < t0) d = new Date(y + 1, mon, +dm[1]); due = iso(d); } }
  if (due) out.due = due;
  const tm = lo.match(/\b(\d{1,2})(?::(\d{2}))?\s?(am|pm)\b/); if (tm) out.notes.push(`Customer asked for ${tm[0].trim()}.`);
  const adv = lo.match(/(?:advance|adv|paid|deposit|অগ্রিম)\s*(?:of\s*)?(?:tk|৳|bdt)?\s*(\d[\d,]*)/); if (adv) out.advance = +adv[1].replace(/,/g, '');
  const acc = ['sim tray', 'sim card', 'sim', 'case', 'cover', 'charger', 'cable', 'box', 'memory card', 'sd card', 'earphone'].filter(a => new RegExp(`(with|left|keeping|plus)[^,.]*\\b${a}\\b`).test(lo)); if (acc.length) out.accessories = acc.map(a => a[0].toUpperCase() + a.slice(1)).join(', ');
  out.power = /\b(dead|no power|not (turning|switching|powering) on|won'?t (turn|switch|power) on|doesn'?t (turn|switch) on)\b|অন হয় না/.test(lo) ? 'off' : /\b(turns on|powers on|switches on)\b/.test(lo) ? 'on' : null;
  AI_COND_RE.forEach(([k, re]) => { if (re.test(lo)) out.cond.push(k); });
  const pin = lo.match(/\b(?:pin|passcode|password|code)\s*(?:is|:|=)?\s*(\d{4,8})\b/), pat = lo.match(/\bpattern\s*(?:is|:|=)?\s*([0-9-]{3,17}|[a-z]-?shape)?/);
  if (pin) { out.lock = 'pin'; out.pass = pin[1]; } else if (pat) { out.lock = 'pattern'; out.pass = (pat[1] || '').toUpperCase(); } else if (/no (lock|password|pin)/.test(lo)) out.lock = 'none';
  return out;
}

function aiApplyIntake(f, r) {
  const E = f.elements, filled = [], set = (n, v, label) => { if (v == null || v === '' || !E[n]) return; E[n].value = v; E[n].dispatchEvent(new Event('change', { bubbles: true })); E[n].dispatchEvent(new Event('input', { bubbles: true })); const w = E[n].closest('.field') || E[n]; w.classList.remove('ai-hit'); void w.offsetWidth; w.classList.add('ai-hit'); if (label && !filled.includes(label)) filled.push(label); };
  const c = r.customer || {};
  if (c.id && DB.customers.some(x => x.id === c.id)) set('custId', c.id, `Customer: ${custName(c.id)}`);
  else if (c.phone && DB.customers.find(x => aiPhone(x.phone) === aiPhone(c.phone))) set('custId', DB.customers.find(x => aiPhone(x.phone) === aiPhone(c.phone)).id, 'Customer (matched by phone)');
  else if (c.name || c.phone) { set('custId', '__new'); set('newName', c.name || '', 'New customer'); set('newPhone', c.phone || ''); }
  set('brand', r.brand, 'Device'); set('model', r.model, 'Device'); set('imei', r.imei, 'IMEI'); set('accessories', r.accessories, 'Accessories'); set('issue', r.issue, 'Issue');
  if (r.service && svcCfg(r.service)) set('svc', r.service, `Service: ${svcCfg(r.service).name}`);
  set('grade', r.grade, 'Part grade'); if (r.priority && r.priority !== 'normal') set('priority', r.priority, `Priority: ${PRIORITY[r.priority].l}`);
  set('due', r.due, 'Promised date'); if (r.advance) set('advance', r.advance, 'Advance');
  if (r.power) { const p = f.querySelector(`[name=ik_power][value=${r.power}]`); if (p) { p.checked = true; filled.push('Power state'); } }
  if (r.cond && r.cond.length) { $$('[name=ik_cond]', f).forEach(x => { if (r.cond.includes(x.value)) x.checked = true; }); if (E.ik_clean) E.ik_clean.checked = false; filled.push('Visible damage'); }
  if (r.lock && E.ik_lock) { E.ik_lock.value = r.lock; E.ik_lock.dispatchEvent(new Event('change', { bubbles: true })); if (r.pass && E.ik_pass) E.ik_pass.value = r.pass; filled.push('Screen lock'); }
  if (E.svc && E.svc.value) E.svc.dispatchEvent(new Event('change', { bubbles: true }));
  return filled;
}

function aiIntakeBar() {
  if (!AI.enabled('intake') && !AI.enabled('photo')) return '';
  return `<div class="ai-q" data-ai-intake>
    <div class="ai-q-h"><b>${ic('aiBeautify', 15)}Quick Fill</b><span class="ai-q-mode"></span></div>
    <div class="ai-q-box"><textarea class="inp" rows="2" data-ai-text placeholder="e.g. Rafiq 017…, iPhone 13, cracked screen, original, tomorrow" aria-label="Describe the repair in one line"></textarea>
      <div class="ai-q-tools">${AI.enabled('photo') ? `<button type="button" class="icon-btn" data-ai-photo aria-label="Fill from a photo" title="Fill from a photo">${ic('camera', 17)}</button>` : ''}<button type="button" class="icon-btn" data-ai-mic aria-label="Dictate" title="Dictate">${ic('mic', 17)}</button><button type="button" class="btn sm primary" data-ai-fill>Fill Form</button></div></div>
    <input type="file" accept="image/*" capture="environment" data-ai-file hidden>
    <div class="ai-q-out" aria-live="polite"></div></div>`;
}
function aiBindIntake(f) {
  const box = $('[data-ai-intake]', f); if (!box) return; const ta = $('[data-ai-text]', box), out = $('.ai-q-out', box), mode = $('.ai-q-mode', box);
  const paintMode = () => { mode.innerHTML = aiBadge(); }; AI.check().then(paintMode); paintMode();
  const show = (filled, notes, extra) => { out.innerHTML = `${filled.length ? `<p class="ai-ok">${ic('check', 14, 'noduo')}Filled ${filled.length} field${filled.length === 1 ? '' : 's'}: ${esc([...new Set(filled)].join(', '))}. Check them before saving.</p>` : `<p class="ai-warn">${ic('alert', 14, 'noduo')}Couldn’t find job details in that. Try including the phone model and the problem.</p>`}${(notes || []).map(n => `<p class="ai-note">${esc(n)}</p>`).join('')}${extra || ''}`; };
  const fill = async () => {
    const text = ta.value.trim(); if (!text) { ta.focus(); return; }
    const b = $('[data-ai-fill]', box); b.disabled = true; b.textContent = 'Reading…';
    const r = await AI.run('intake', text, { offline: () => aiParseIntake(text) });
    b.disabled = false; b.textContent = 'Fill Form';
    const res = r.result || {}; if (r.mode === 'ai' && res.service && !svcCfg(res.service)) res.service = null;
    if (r.mode === 'ai' && res.customer && !res.customer.id) { const m = res.customer.phone && DB.customers.find(c => aiPhone(c.phone) === aiPhone(res.customer.phone)); if (m) res.customer.id = m.id; }
    show(aiApplyIntake(f, res), [...(res.notes || []), r.note].filter(Boolean));
  };
  $('[data-ai-fill]', box).addEventListener('click', fill);
  ta.addEventListener('keydown', e => { if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) { e.preventDefault(); fill(); } });
  // dictation
  const SR = window.SpeechRecognition || window.webkitSpeechRecognition, mic = $('[data-ai-mic]', box);
  if (!SR) mic.hidden = true; else {
    let rec = null;
    mic.addEventListener('click', () => {
      if (rec) { rec.stop(); return; }
      rec = new SR(); rec.lang = AI.cfg().lang === 'bn' ? 'bn-BD' : 'en-IN'; rec.interimResults = true; rec.continuous = false; const base = ta.value ? ta.value.trim() + ' ' : '';
      rec.onresult = e => { ta.value = base + [...e.results].map(x => x[0].transcript).join(' '); };
      rec.onend = () => { mic.classList.remove('rec'); rec = null; if (ta.value.trim()) fill(); };
      rec.onerror = e => { mic.classList.remove('rec'); rec = null; if (e.error === 'not-allowed') toast('Allow microphone access to dictate', { tone: 'err' }); };
      mic.classList.add('rec'); rec.start();
    });
  }
  // photo
  const pb = $('[data-ai-photo]', box), file = $('[data-ai-file]', box);
  if (pb) pb.addEventListener('click', () => file.click());
  file.addEventListener('change', async () => {
    const fl = file.files[0]; file.value = ''; if (!fl) return;
    out.innerHTML = `<p class="ai-note">${ic('clock', 14, 'noduo')}Reading the photo…</p>`;
    const img = await aiResize(fl, 1280);
    let imei = null; try { if ('BarcodeDetector' in window) { const bd = new BarcodeDetector(); const bm = await createImageBitmap(fl); const codes = await bd.detect(bm); const c = codes.map(x => aiDigits(x.rawValue)).find(d => d.length === 15); if (c) imei = c; } } catch { }
    const r = await AI.run('photo', 'Read this photo.', { image: img, offline: () => null });
    if (r.mode === 'ai' && r.result) { const res = r.result; if (imei && !res.imei) res.imei = imei; show(aiApplyIntake(f, res), res.notes); }
    else { const filled = imei ? aiApplyIntake(f, { imei }) : []; out.innerHTML = `${filled.length ? `<p class="ai-ok">${ic('check', 14, 'noduo')}Found IMEI ${esc(imei)} from the barcode.</p>` : ''}<p class="ai-warn">${ic('alert', 14, 'noduo')}Reading the model and damage from a photo needs the AI key (Settings → AI Assistant). ${imei ? '' : 'No IMEI barcode was found in this photo.'}</p>`; }
  });
}
function aiResize(file, max) {
  return new Promise(res => { const img = new Image(); img.onload = () => { const k = Math.min(1, max / Math.max(img.width, img.height)); const c = document.createElement('canvas'); c.width = Math.round(img.width * k); c.height = Math.round(img.height * k); c.getContext('2d').drawImage(img, 0, 0, c.width, c.height); URL.revokeObjectURL(img.src); res(c.toDataURL('image/jpeg', .82)); }; img.onerror = () => res(null); img.src = URL.createObjectURL(file); });
}

/* =====================================================================
   2. CUSTOMER MESSAGES (offline templates in English and Bangla)
   ===================================================================== */
const AI_MSG_TYPES = [['received', 'Received'], ['quote', 'Quote'], ['delay', 'Delay'], ['ready', 'Ready'], ['reminder', 'Pickup reminder'], ['thanks', 'Thank you']];
function aiMsgType(j) { if (j.status === 'delivered') return 'thanks'; if (j.status === 'ready') return typeof isUncollected === 'function' && isUncollected(j) ? 'reminder' : 'ready'; if (j.status === 'quote') return 'quote'; if (isOverdue(j) || j.status === 'waiting_parts') return 'delay'; return 'received'; }
function aiMsgOffline(j, type, lang) {
  const S = DB.settings, c = custOf(j.custId) || { name: '' }, t = jobTotals(j), n = aiFirst(c.name), dev = aiDev(j), shop = S.shop, br = j.branch || S.branches[0];
  const svc = jobSvcIds(j).map(id => svcCfg(id) && svcCfg(id).name.toLowerCase()).filter(Boolean).join(' and ') || 'the repair';
  const amt = money((j.quote && j.quote.amount) || t.total), bal = t.due > 0 ? money(t.due) : '', ready = typeof readyAt === 'function' && readyAt(j) ? fmtDate(iso(new Date(readyAt(j)))) : fmtDate(j.due);
  const newDue = fmtDate(j.due < todayS() ? addDays(todayS(), 2) : j.due), parts = j.status === 'waiting_parts';
  const warr = (jobSvcIds(j).map(id => svcCfg(id)).filter(Boolean)[0] || {}).warranty || S.warrantyDays || 0;
  const en = {
    received: `Hi ${n}, we’ve received your ${dev} (${j.code}). We’ll check it and update you by ${fmtDate(j.due)}. ${shop}`,
    quote: `Hi ${n}, your ${dev} needs ${svc}. The total is ${amt}, parts and labour included. Reply YES to approve and we’ll start. ${shop}`,
    delay: `Hi ${n}, your ${dev} (${j.code}) is taking longer than planned${parts ? ' because we’re waiting for the part' : ''}. New expected date: ${newDue}. Sorry for the wait. ${shop}`,
    ready: `Hi ${n}, your ${dev} (${j.code}) is ready to collect from our ${br}.${bal ? ` Balance due: ${bal}.` : ''} ${shop}`,
    reminder: `Hi ${n}, your ${dev} has been ready since ${ready}. Please collect it from our ${br} when you can.${bal ? ` Balance due: ${bal}.` : ''} ${shop}`,
    thanks: `Thanks for choosing ${shop}, ${n}. Your ${dev} repair has a ${warr}-day warranty. If anything feels off, bring it back and we’ll check it free.`
  };
  const bn = {
    received: `${n}, আপনার ${dev} (${j.code}) আমরা জমা নিয়েছি। চেক করে ${fmtDate(j.due)}-এর মধ্যে আপনাকে জানাব। ${shop}`,
    quote: `${n}, আপনার ${dev}-এ ${svc} লাগবে। পার্টস ও কাজসহ মোট খরচ ${amt}। রাজি থাকলে YES লিখে জানান, আমরা কাজ শুরু করব। ${shop}`,
    delay: `${n}, আপনার ${dev} (${j.code}) ঠিক করতে একটু বেশি সময় লাগছে${parts ? ', পার্টসের জন্য অপেক্ষা করছি' : ''}। নতুন সম্ভাব্য তারিখ ${newDue}। দেরির জন্য দুঃখিত। ${shop}`,
    ready: `${n}, আপনার ${dev} (${j.code}) মেরামত শেষ। আমাদের ${br} থেকে নিয়ে যেতে পারেন।${bal ? ` বাকি ${bal}।` : ''} ${shop}`,
    reminder: `${n}, আপনার ${dev} ${ready} থেকে তৈরি আছে। সুবিধামতো আমাদের ${br} থেকে নিয়ে যাবেন।${bal ? ` বাকি ${bal}।` : ''} ${shop}`,
    thanks: `${shop} বেছে নেওয়ার জন্য ধন্যবাদ, ${n}। আপনার ${dev} মেরামতে ${warr} দিনের ওয়ারেন্টি আছে। কোনো সমস্যা হলে নিয়ে আসবেন, আমরা বিনা খরচে দেখে দেব।`
  };
  return { text: lang === 'bn' ? bn[type] : lang === 'both' ? `${bn[type]}\n\n${en[type]}` : en[type] };
}
function aiMessage(j) {
  const c = custOf(j.custId) || {}; let type = aiMsgType(j), lang = AI.cfg().lang;
  const h = modal({ title: `Message to ${c.name || 'customer'}`, sub: `${esc(j.code)} · ${esc(aiDev(j))}`, size: 'md', cls: 'ai-modal',
    body: `<div class="ai-msg"><div class="ai-row"><div class="ai-type seg-chips" data-seg="t" role="group" aria-label="Message type">${AI_MSG_TYPES.map(([k, l]) => `<button type="button" class="chip ${k === type ? 'on' : ''}" aria-pressed="${k === type}" data-v="${k}">${l}</button>`).join('')}</div></div>
      <div class="ai-row ai-row2">${aiLangSeg('l', lang)}<span class="ai-badge-slot">${aiBadge()}</span></div>
      <textarea class="inp ai-text" rows="6" aria-label="Message"></textarea><p class="ai-foot"><span class="ai-count"></span>${c.phone ? `Sends to ${esc(c.phone)}` : 'This customer has no phone number'}</p></div>`,
    actions: [{ label: 'Copy', kind: '' }, { label: 'Regenerate', kind: 'ghost' }, { label: 'Send on WhatsApp', kind: 'primary' }] });
  const ta = h.q('.ai-text'), cnt = h.q('.ai-count');
  const count = () => { cnt.textContent = `${ta.value.length} characters · `; };
  const gen = async () => { ta.value = ''; ta.placeholder = 'Writing…'; const r = await AI.run('message', { type, job: { code: j.code, device: aiDev(j), status: JOB_ST[j.status].l, customer: aiFirst(c.name), services: jobSvcIds(j).map(id => (svcCfg(id) || {}).name).filter(Boolean), total: money(jobTotals(j).total), balance: money(jobTotals(j).due), due: fmtDate(j.due), branch: j.branch, quote: j.quote ? money(j.quote.amount) : null } }, { ctx: { lang }, offline: () => aiMsgOffline(j, type, lang) }); ta.value = (r.result && r.result.text) || aiMsgOffline(j, type, lang).text; ta.placeholder = ''; h.q('.ai-badge-slot').innerHTML = aiBadge() + (r.note ? `<small class="ai-note">${esc(r.note)}</small>` : ''); count(); };
  ta.addEventListener('input', count);
  h.el.addEventListener('click', e => { const b = e.target.closest('[data-seg] button'); if (!b) return; const s = b.closest('[data-seg]'); $$('button', s).forEach(x => { x.classList.toggle('on', x === b); x.setAttribute('aria-pressed', x === b); }); if (s.dataset.seg === 't') type = b.dataset.v; else lang = b.dataset.v; gen(); });
  const btn = i => h.q(`[data-act="${i}"]`);
  btn(0).onclick = () => { navigator.clipboard && navigator.clipboard.writeText(ta.value); toast('Message copied'); };
  btn(1).onclick = gen;
  btn(2).disabled = !c.phone;
  btn(2).onclick = () => { if (!c.phone) return; window.open(waLink(c.phone, ta.value), '_blank'); logJob(j, `${AI_MSG_TYPES.find(x => x[0] === type)[1]} message sent on WhatsApp`); changed(); h.close(); };
  gen();
}

/* =====================================================================
   3. LIKELY CAUSES (offline knowledge base)
   ===================================================================== */
const AI_DIAG = [
  { re: /screen|display|lcd|oled|touch|lines|flicker|black screen|dead pixel|green line|স্ক্রিন|ডিসপ্লে/, svc: 'screen', causes: [['Damaged display panel', 'high', 'Power on and look for lines, dead areas or a dim image'], ['Loose or damaged display connector', 'medium', 'Reseat the display flex and check for corrosion'], ['Touch layer (digitizer) fault', 'medium', 'Draw across the whole screen in a test app to find dead zones'], ['Backlight or display circuit on the board', 'low', 'Shine a torch on the screen: a faint image means backlight']] },
  { re: /battery|drain|swollen|swell|dies|shuts? (off|down)|percent|ব্যাটারি/, svc: 'battery', causes: [['Worn battery (low health)', 'high', 'Read battery health or cycle count; load-test with a USB meter'], ['Swollen battery', 'medium', 'Look for a lifted screen or back; do not charge if swollen'], ['Background app or software drain', 'medium', 'Check battery usage by app after a restart'], ['Charging circuit fault', 'low', 'Measure current draw while charging']] },
  { re: /charg|port|cable|usb|lightning|চার্জ/, svc: 'port', causes: [['Lint or dirt in the charging port', 'high', 'Inspect with a light and clean with a plastic pick'], ['Worn or damaged port pins', 'medium', 'Try a known-good cable and wiggle-test the connection'], ['Faulty charging flex', 'medium', 'Check current with a USB meter: 0 A points to the flex or board'], ['Charging IC on the board', 'low', 'If a new flex doesn’t help, test the board']] },
  { re: /water|wet|liquid|rain|drop.*(toilet|pool)|পানি|ভিজ/, svc: 'water', causes: [['Corrosion on board connectors', 'high', 'Open, check the liquid indicators and inspect connectors under a scope'], ['Short circuit on the board', 'medium', 'Measure current draw on a bench supply before powering on'], ['Damaged display or charging flex', 'medium', 'Test parts one by one after cleaning'], ['Speaker or mic blocked by residue', 'low', 'Clean the grilles and test audio']] },
  { re: /camera|blur|focus|photo|lens/, svc: 'camera', causes: [['Cracked camera lens glass', 'high', 'Check the outer lens for cracks or haze'], ['Camera module fault', 'medium', 'Test front and rear cameras and the flash separately'], ['Loose camera connector', 'medium', 'Reseat the camera flex'], ['Optical stabilizer damage after a drop', 'low', 'Listen for rattling and check for shaky video']] },
  { re: /speaker|sound|audio|mic|microphone|hear|call|earpiece|volume|শব্দ|কথা/, svc: 'speaker', causes: [['Blocked speaker or mic grille', 'high', 'Inspect and clean the grilles'], ['Faulty loudspeaker or earpiece', 'medium', 'Play test audio on each speaker separately'], ['Microphone fault', 'medium', 'Record a voice memo with each mic'], ['Audio IC on the board', 'low', 'If parts test fine, check the board']] },
  { re: /logo|boot|restart|reboot|stuck|freez|hang|slow|update|software|virus|data|forgot|locked|frp|হ্যাং/, svc: 'software', causes: [['Corrupted system update', 'high', 'Try recovery mode and a system repair without data loss'], ['Storage full', 'medium', 'Check free storage; under 1 GB causes boot loops'], ['Faulty app after an update', 'medium', 'Start in safe mode'], ['Storage chip or board fault', 'low', 'If a full restore fails, test the board']] },
  { re: /back glass|back panel|back crack|rear glass/, svc: 'back', causes: [['Cracked back glass', 'high', 'Check for sharp edges and wireless charging damage'], ['Bent frame under the glass', 'medium', 'Lay the phone flat to check the frame'], ['Damaged wireless charging coil', 'low', 'Test wireless charging after the repair']] },
  { re: /network|signal|sim|no service|wifi|wi-fi|bluetooth|নেটওয়ার্ক/, svc: 'diag', causes: [['SIM card or tray problem', 'high', 'Try another SIM and clean the tray contacts'], ['Network settings', 'medium', 'Reset network settings'], ['Antenna or flex damage after a drop', 'medium', 'Check signal bars in different spots'], ['Baseband or Wi-Fi chip on the board', 'low', 'If settings and SIM are fine, check the board']] },
  { re: /hot|heat|overheat|গরম/, svc: 'diag', causes: [['Worn or swollen battery', 'high', 'Check battery health and look for swelling'], ['App or process stuck in the background', 'medium', 'Check battery usage by app'], ['Short circuit on the board', 'low', 'Measure idle current on a bench supply']] },
  { re: /button|power key|volume key|side key|home/, svc: 'diag', causes: [['Worn button flex', 'high', 'Press each button and check the response in a test app'], ['Dirt under the button', 'medium', 'Clean around the button with isopropyl alcohol'], ['Bent frame pressing the button', 'low', 'Check the frame for dents near the button']] },
  { re: /dead|no power|not (turning|switching) on|won'?t (turn|switch) on|অন হয় না/, svc: 'diag', causes: [['Fully drained or failed battery', 'high', 'Charge for 30 minutes, then try a forced restart'], ['Faulty charging port or flex', 'medium', 'Check current draw while charging'], ['Display fault (phone is on but black)', 'medium', 'Call the phone or listen for sounds'], ['Board fault', 'low', 'Measure current on a bench supply']] }
];
function aiDiagOffline(j) {
  const lo = ` ${j.issue || ''} ${j.notes || ''} `.toLowerCase(), hits = AI_DIAG.filter(d => d.re.test(lo));
  const k = hits[0] || { svc: 'diag', causes: [['Not enough detail to narrow it down', 'medium', 'Run a full function test: screen, touch, charging, audio, cameras, buttons, network']] };
  const extra = hits.slice(1, 2).flatMap(h => h.causes.slice(0, 1).map(c => [c[0], 'low', c[2]]));
  const s = svcCfg(k.svc), tier = tierOf(j.brand, j.model), notes = [];
  if (/apple/i.test(j.brand) && k.svc === 'screen') notes.push('Transfer True Tone data when fitting a new screen.');
  if (/apple/i.test(j.brand) && k.svc === 'battery') notes.push('A non-genuine battery shows a notice in Settings on iPhone 11 and later. Tell the customer.');
  if (k.svc === 'water') notes.push('Don’t charge or power it on before cleaning the board.');
  return { causes: [...k.causes, ...extra].slice(0, 4).map(([cause, likelihood, check]) => ({ cause, likelihood, check })), service: k.svc, time: s ? s.time : '', price: s ? priceFor(s, tier, 'compatible') : 0, notes: notes.join(' ') };
}
function aiDiagnose(j) {
  const h = modal({ title: 'Likely Causes', sub: `${esc(j.code)} · ${esc(aiDev(j))} · “${esc(j.issue || 'No issue written')}”`, size: 'md', cls: 'ai-modal', body: `<div class="ai-diag"><p class="ai-note">${ic('clock', 14, 'noduo')}Thinking…</p></div>`,
    actions: [{ label: 'Close', kind: 'ghost' }, { label: 'Add to Internal Notes', kind: 'primary' }] });
  let res = null;
  AI.run('diagnose', { device: aiDev(j), issue: j.issue, notes: j.notes, condition: j.intake ? (j.intake.cond || []) : [] }, { offline: () => aiDiagOffline(j) }).then(r => {
    res = r.result || aiDiagOffline(j); const s = res.service && svcCfg(res.service), p = s ? priceFor(s, tierOf(j.brand, j.model), 'compatible') : 0, linked = jobSvcIds(j).includes(res.service);
    h.setBody(`<div class="ai-diag"><ol class="ai-causes">${(res.causes || []).map(c => `<li><div><b>${esc(c.cause)}</b><span class="ai-lk ${esc(c.likelihood)}">${esc(String(c.likelihood || '').replace(/^\w/, m => m.toUpperCase()))}</span></div><p>${ic('arrow', 13, 'noduo')}${esc(c.check)}</p></li>`).join('')}</ol>
      ${s ? `<div class="ai-svc"><span>Suggested service</span><b>${esc(s.name)}</b><small>${p ? money(p) + ' for ' + esc(aiDev(j)) + ' · ' : ''}${esc(res.time || s.time)}</small>${linked ? '<em>Already on this job</em>' : ''}</div>` : ''}
      ${res.notes ? `<p class="ai-tip">${ic('info', 14, 'noduo')}${esc(res.notes)}</p>` : ''}<div class="ai-badge-row">${aiBadge()}${r.note ? `<small class="ai-note">${esc(r.note)}</small>` : ''}</div><p class="ai-disclaimer">A starting point for the bench. Confirm with tests before quoting.</p></div>`);
  });
  h.q('[data-act="0"]').onclick = () => h.close();
  h.q('[data-act="1"]').onclick = () => { if (!res) return; const txt = `Likely causes (${fmtShort(todayS())}): ` + (res.causes || []).map((c, i) => `${i + 1}. ${c.cause}, check: ${c.check}`).join(' '); j.notes = (j.notes ? j.notes.trim() + '\n' : '') + txt; logJob(j, 'Likely causes added to notes'); changed(); toast('Added to internal notes'); h.close(); };
}

/* =====================================================================
   4. REVIEW REPLIES & CALL-BACK NOTES
   ===================================================================== */
function aiReviewOffline(f, lang) {
  const S = DB.settings, n = aiFirst(f.name), svc = ((f.svcIds || []).map(id => (svcCfg(id) || {}).name).filter(Boolean)[0] || 'repair').toLowerCase(), low = f.rating <= 3;
  const en = f.rating >= 5 ? `Thank you, ${n}. Glad the ${svc} on your ${f.model} went well. ${S.shop}` : f.rating === 4 ? `Thanks for the feedback, ${n}. If anything about the ${svc} could have been better, tell us and we’ll fix it. ${S.shop}` : `Sorry the ${svc} wasn’t what you expected, ${n}. We’d like to put it right. Please call us on ${S.phone}. ${S.shop}`;
  const bn = f.rating >= 5 ? `ধন্যবাদ, ${n}। আপনার ${f.model}-এর কাজ ভালো হয়েছে জেনে খুশি হলাম। ${S.shop}` : f.rating === 4 ? `মতামতের জন্য ধন্যবাদ, ${n}। কোথাও ভালো করতে পারতাম কি না জানালে আমরা ঠিক করে দেব। ${S.shop}` : `দুঃখিত, ${n}, কাজটা আপনার প্রত্যাশামতো হয়নি। আমরা ঠিক করে দিতে চাই। অনুগ্রহ করে ${S.phone} নম্বরে কল করুন। ${S.shop}`;
  const c = DB.customers.find(x => x.name === f.name) || {};
  return { reply: lang === 'bn' ? bn : lang === 'both' ? `${bn}\n\n${en}` : en,
    callNote: low ? `Call ${f.name}${c.phone ? ' (' + c.phone + ')' : ''} about ${f.code}, ${f.model}. They rated it ${f.rating} of 5${f.text ? ': “' + f.text + '”' : ''}. Ask what went wrong, offer a free check, and note the outcome on the job.` : null };
}
function aiReview(f) {
  let lang = AI.cfg().lang;
  const h = modal({ title: `Reply to ${f.name}`, sub: `${'★'.repeat(f.rating)}${'☆'.repeat(5 - f.rating)} · ${esc(f.code)} · ${esc(f.model)}`, size: 'md', cls: 'ai-modal',
    body: `<div class="ai-msg">${f.text ? `<blockquote class="ai-quote">“${esc(f.text)}”</blockquote>` : ''}<div class="ai-row ai-row2">${aiLangSeg('l', lang)}<span class="ai-badge-slot">${aiBadge()}</span></div>
      <label class="ai-lbl">Reply<textarea class="inp ai-text" rows="4"></textarea></label><div class="ai-call" hidden><label class="ai-lbl">Call-back note for staff<textarea class="inp ai-call-t" rows="3"></textarea></label></div></div>`,
    actions: [{ label: 'Copy Reply', kind: '' }, { label: 'Regenerate', kind: 'ghost' }, { label: 'Save Reply', kind: 'primary' }] });
  const ta = h.q('.ai-text'), call = h.q('.ai-call'), ct = h.q('.ai-call-t');
  { const ft = h.q('.modal-f'), cp = h.q('[data-act="0"]'), rg = h.q('[data-act="1"]'), sv = h.q('[data-act="2"]');
    ft.classList.add('split'); rg.className = 'btn tint'; rg.innerHTML = `${ic('refresh', 18)}Regenerate`; cp.innerHTML = `${ic('copy', 18)}Copy Reply`; sv.innerHTML = `${ic('check', 18)}Save Reply`;
    const g = document.createElement('div'); g.className = 'modal-f-g'; g.append(cp, sv); ft.replaceChildren(rg, g); }
  const gen = async () => { ta.value = ''; ta.placeholder = 'Writing…'; const r = await AI.run('review', { name: aiFirst(f.name), rating: f.rating, text: f.text, device: f.model, code: f.code }, { ctx: { lang }, offline: () => aiReviewOffline(f, lang) }); const o = r.result || aiReviewOffline(f, lang), fb = aiReviewOffline(f, lang); ta.value = o.reply || fb.reply; ta.placeholder = ''; const note = o.callNote || fb.callNote; call.hidden = !note; ct.value = note || ''; h.q('.ai-badge-slot').innerHTML = aiBadge() + (r.note ? `<small class="ai-note">${esc(r.note)}</small>` : ''); };
  if (f.reply) { ta.value = f.reply; const fb = aiReviewOffline(f, lang); call.hidden = !fb.callNote; ct.value = f.callNote || fb.callNote || ''; } else gen();
  h.el.addEventListener('click', e => { const b = e.target.closest('.seg button'); if (!b) return; $$('button', b.closest('.seg')).forEach(x => x.classList.toggle('on', x === b)); lang = b.dataset.v; gen(); });
  h.q('[data-act="0"]').onclick = () => { navigator.clipboard && navigator.clipboard.writeText(ta.value); toast('Reply copied'); };
  h.q('[data-act="1"]').onclick = gen;
  h.q('[data-act="2"]').onclick = () => { f.reply = ta.value.trim(); f.replyAt = Date.now(); if (!call.hidden) f.callNote = ct.value.trim(); const j = jobOf(f.jobId); if (j && f.callNote) { j.notes = (j.notes ? j.notes.trim() + '\n' : '') + 'Call-back: ' + f.callNote; logJob(j, 'Review call-back note added'); } changed(); toast('Reply saved'); h.close(); };
}

/* =====================================================================
   5. ASK YOUR SHOP
   ===================================================================== */
const AI_ASK_SAMPLES = ['Which repairs made the most profit this month?', 'Who hasn’t collected for 2 weeks?', 'What parts should I reorder?', 'Which repairs are overdue?', 'How much cash did we collect this week?', 'Who are my top customers this year?', 'Which service has the lowest rating?', 'What did we spend this month?'];
function aiPeriod(q) {
  const p = /yesterday/.test(q) ? 'yesterday' : /today/.test(q) ? 'today' : /last month/.test(q) ? 'lastmonth' : /this year|year/.test(q) ? 'year' : /week|7 days/.test(q) ? '7d' : /30 days/.test(q) ? '30d' : 'month';
  const L = { today: 'today', yesterday: 'yesterday', '7d': 'the last 7 days', '30d': 'the last 30 days', month: 'this month', lastmonth: 'last month', year: 'this year' };
  const [from, to] = presetRange(p); return { from, to, label: L[p] };
}
function aiSvcProfit(from, to) {
  const by = {}; DB.invoices.filter(i => !i.void && i.type === 'job' && i.date >= from && i.date <= to).forEach(i => { const j = jobOf(i.jobId); const ids = j ? jobSvcIds(j) : []; const k = ids[0] || 'other'; const o = by[k] = by[k] || { rev: 0, cost: 0, n: 0 }; o.rev += i.amount; o.cost += i.cogs || 0; o.n++; });
  return Object.entries(by).map(([k, o]) => ({ k, name: k === 'other' ? 'Not linked to a service' : (svcCfg(k) || { name: k }).name, ...o, profit: o.rev - o.cost })).sort((a, b) => b.profit - a.profit);
}
function aiAskOffline(question) {
  const q = question.toLowerCase(), P = aiPeriod(q), row = (label, value, href) => ({ label, value, href: href || null });
  if (/profit|margin|earn|made the most|best.*(repair|service)|most money/.test(q)) {
    const r = aiSvcProfit(P.from, P.to); if (!r.length) return { answer: `No repair invoices ${P.label}.`, rows: [] };
    return { answer: `${r[0].name} made the most profit ${P.label}: ${money(r[0].profit)} from ${r[0].n} repair${r[0].n === 1 ? '' : 's'}. Profit is invoice amount minus parts cost.`, rows: r.map(x => row(`${x.name} · ${x.n} job${x.n === 1 ? '' : 's'}`, `${money(x.profit)} profit · ${money(x.rev)} billed`)) };
  }
  if (/collect|pick ?up|picked|uncollected|not collected|waiting.*(shelf|ready)|ready/.test(q) && !/cash|money/.test(q)) {
    const n = +(q.match(/(\d+)\s*(day|week)/) || [])[1] || (/week/.test(q) ? 1 : 0), unit = /week/.test(q) ? 7 : 1, min = n ? n * unit : (typeof UNCOLLECTED_DAYS !== 'undefined' ? UNCOLLECTED_DAYS : 3);
    const r = DB.jobs.filter(j => j.status === 'ready' && daysWaiting(j) >= min).sort((a, b) => daysWaiting(b) - daysWaiting(a));
    return { answer: r.length ? `${r.length} phone${r.length === 1 ? ' has' : 's have'} been ready for ${min}+ days without being collected.` : `Nothing has waited ${min}+ days.`, rows: r.map(j => row(`${j.code} · ${custName(j.custId)} · ${aiDev(j)}`, `${daysWaiting(j)} days${jobTotals(j).due > 0 ? ' · ' + money(jobTotals(j).due) + ' due' : ''}`, 'jobs/' + j.code)) };
  }
  if (/reorder|restock|low stock|out of stock|running low|(buy|order) (more|parts)|stock/.test(q)) {
    const r = DB.items.filter(i => itemState(i) !== 'ok').sort((a, b) => a.stock - b.stock);
    return { answer: r.length ? `${r.length} item${r.length === 1 ? ' is' : 's are'} at or below the reorder level. Suggested quantities bring each to twice its reorder level.` : 'Everything is above its reorder level.', rows: r.map(i => row(`${i.name} · ${i.stock} left`, `Order ${Math.max(1, i.reorder * 2 - i.stock)} · ${money(i.cost)} each`, 'inventory/' + i.id)) };
  }
  if (/overdue|late|behind|past due|delay/.test(q)) {
    const r = DB.jobs.filter(isOverdue).sort((a, b) => a.due.localeCompare(b.due));
    return { answer: r.length ? `${r.length} repair${r.length === 1 ? ' is' : 's are'} past the promised date.` : 'No repairs are overdue.', rows: r.map(j => row(`${j.code} · ${aiDev(j)} · ${custName(j.custId)}`, `${diffDays(todayS(), j.due)}d late · ${JOB_ST[j.status].l}${j.techId ? ' · ' + userName(j.techId) : ''}`, 'jobs/' + j.code)) };
  }
  if (/top customer|best customer|spent (the )?most|loyal|regular/.test(q)) {
    const by = {}; DB.invoices.filter(i => !i.void && i.custId && i.date >= P.from && i.date <= P.to).forEach(i => { by[i.custId] = (by[i.custId] || 0) + i.amount; });
    const r = Object.entries(by).sort((a, b) => b[1] - a[1]).slice(0, 10);
    return { answer: r.length ? `Top customers ${P.label} by amount billed.` : `No invoices ${P.label}.`, rows: r.map(([id, v]) => row(custName(id), money(v), 'customers/' + id)) };
  }
  if (/technician|tech\b|who.*(busy|working)|workload|assigned/.test(q)) {
    const r = techs().map(u => ({ u, n: DB.jobs.filter(j => isOpen(j) && j.techId === u.id), od: DB.jobs.filter(j => isOverdue(j) && j.techId === u.id).length })).sort((a, b) => b.n.length - a.n.length);
    const un = DB.jobs.filter(j => isOpen(j) && !j.techId).length;
    return { answer: `Open repairs by technician.${un ? ` ${un} unassigned.` : ''}`, rows: r.map(x => row(x.u.name, `${x.n.length} open${x.od ? ' · ' + x.od + ' overdue' : ''}`)) };
  }
  if (/due|outstanding|owe|unpaid|balance|receivable/.test(q)) {
    const r = DB.invoices.filter(i => !i.void && invBalance(i) > 0).sort((a, b) => invBalance(b) - invBalance(a));
    return { answer: r.length ? `${money(sum(r, invBalance))} is still to collect across ${r.length} invoice${r.length === 1 ? '' : 's'}.` : 'No unpaid balances.', rows: r.slice(0, 15).map(i => row(`${i.code} · ${custName(i.custId)}`, `${money(invBalance(i))}${i.due < todayS() ? ' · ' + diffDays(todayS(), i.due) + 'd overdue' : ''}`, 'invoices/' + i.code)) };
  }
  if (/rating|review|rated|stars?/.test(q)) {
    const r = DB.settings.services.filter(s => s.id !== 'diag').map(s => ({ s, r: ratingOf(s.id) })).filter(x => x.r.n).sort((a, b) => (/lowest|worst/.test(q) ? a.r.avg - b.r.avg : b.r.avg - a.r.avg));
    const all = ratingOf(); return { answer: r.length ? `${/lowest|worst/.test(q) ? 'Lowest' : 'Highest'} rated: ${r[0].s.name} at ${r[0].r.avg.toFixed(1)} from ${r[0].r.n} review${r[0].r.n === 1 ? '' : 's'}. Overall ${all.avg.toFixed(1)} from ${all.n}.` : 'No reviews yet.', rows: r.map(x => row(x.s.name, `${x.r.avg.toFixed(1)} ★ · ${x.r.n} review${x.r.n === 1 ? '' : 's'}`)) };
  }
  if (/expense|spend|spent|cost|rent|salary|bill/.test(q)) {
    const e = DB.expenses.filter(x => x.date >= P.from && x.date <= P.to), by = {}; e.forEach(x => by[x.category] = (by[x.category] || 0) + x.amount);
    return { answer: `${money(sum(e, x => x.amount))} spent ${P.label} across ${e.length} entr${e.length === 1 ? 'y' : 'ies'}.`, rows: Object.entries(by).sort((a, b) => b[1] - a[1]).map(([k, v]) => row(k, money(v))) };
  }
  if (/revenue|sales|income|collected|cash|money|turnover|how much|profit/.test(q)) {
    const s = periodStats(P.from, P.to, {});
    return { answer: `${P.label[0].toUpperCase() + P.label.slice(1)}: ${money(s.revenue)} billed and ${money(s.collected)} collected. Gross profit ${money(s.gross)}.`, rows: [row('Revenue', money(s.revenue)), row('Cash collected', money(s.collected)), row('Gross profit', money(s.gross)), row('Net profit', money(s.net)), row('Repairs delivered', String(s.delivered))] };
  }
  return { answer: 'Offline, I can answer questions about profit by repair, uncollected phones, reorders, overdue repairs, revenue and cash, top customers, technician workload, unpaid invoices, ratings and expenses. Connect an AI key to ask anything else.', rows: [] };
}
function aiSnapshot() {
  const m = presetRange('month'), lm = presetRange('lastmonth'), w = presetRange('7d'), y = presetRange('year');
  const st = (r) => { const s = periodStats(r[0], r[1], {}); return { from: r[0], to: r[1], revenue: s.revenue, collected: s.collected, gross: s.gross, net: s.net, delivered: s.delivered }; };
  return {
    today: todayS(), currency: cur(), periods: { last7days: st(w), thisMonth: st(m), lastMonth: st(lm), thisYear: st(y) },
    profitByService: { thisMonth: aiSvcProfit(m[0], m[1]).map(x => ({ service: x.name, jobs: x.n, billed: x.rev, partsCost: x.cost, profit: x.profit })), lastMonth: aiSvcProfit(lm[0], lm[1]).map(x => ({ service: x.name, jobs: x.n, profit: x.profit })) },
    readyNotCollected: DB.jobs.filter(j => j.status === 'ready').map(j => ({ code: j.code, customer: custName(j.custId), device: aiDev(j), daysWaiting: daysWaiting(j), balance: jobTotals(j).due, link: 'jobs/' + j.code })),
    overdue: DB.jobs.filter(isOverdue).map(j => ({ code: j.code, device: aiDev(j), customer: custName(j.custId), daysLate: diffDays(todayS(), j.due), status: JOB_ST[j.status].l, tech: j.techId ? userName(j.techId) : null, link: 'jobs/' + j.code })),
    openByStatus: Object.fromEntries(Object.keys(JOB_ST).map(k => [JOB_ST[k].l, DB.jobs.filter(j => j.status === k).length])),
    lowStock: DB.items.filter(i => itemState(i) !== 'ok').map(i => ({ item: i.name, stock: i.stock, reorderAt: i.reorder, cost: i.cost, link: 'inventory/' + i.id })),
    unpaidInvoices: DB.invoices.filter(i => !i.void && invBalance(i) > 0).slice(0, 40).map(i => ({ code: i.code, customer: custName(i.custId), balance: invBalance(i), due: i.due, link: 'invoices/' + i.code })),
    technicians: techs().map(u => ({ name: u.name, open: DB.jobs.filter(j => isOpen(j) && j.techId === u.id).length })),
    ratings: { overall: ratingOf(), byService: DB.settings.services.map(s => ({ service: s.name, ...ratingOf(s.id) })).filter(x => x.n) },
    expensesThisMonth: (() => { const by = {}; DB.expenses.filter(x => x.date >= m[0] && x.date <= m[1]).forEach(x => by[x.category] = (by[x.category] || 0) + x.amount); return by; })(),
    topCustomersThisYear: (() => { const by = {}; DB.invoices.filter(i => !i.void && i.custId && i.date >= y[0]).forEach(i => by[i.custId] = (by[i.custId] || 0) + i.amount); return Object.entries(by).sort((a, b) => b[1] - a[1]).slice(0, 10).map(([id, v]) => ({ customer: custName(id), billed: v, link: 'customers/' + id })); })()
  };
}
function aiAsk(initial) {
  if (!isMgr()) { toast('Only owners and managers can ask about the business', { tone: 'err' }); return; }
  const h = modal({ title: 'Ask About Your Shop', sub: 'Answers come from your own records. Nothing is changed.', size: 'lg', cls: 'ai-modal ai-ask-m',
    body: `<div class="ai-ask"><form class="ai-ask-f"><span class="ai-ask-ic">${ic('aiBeautify', 18)}</span><input class="inp" type="text" placeholder="Ask about jobs, stock, money…" aria-label="Question" autocomplete="off"><button class="btn primary" type="submit">Ask</button></form>
      <div class="ai-chips">${AI_ASK_SAMPLES.map(s => `<button type="button" class="chip" data-q="${esc(s)}">${esc(s)}</button>`).join('')}</div><div class="ai-answers" aria-live="polite"></div><div class="ai-badge-row">${aiBadge()}</div></div>` });
  const inp = h.q('.ai-ask-f input'), list = h.q('.ai-answers');
  const ask = async q => {
    q = q.trim(); if (!q) return; inp.value = ''; const card = document.createElement('div'); card.className = 'ai-ans'; card.innerHTML = `<p class="ai-qtext">${esc(q)}</p><p class="ai-note">${ic('clock', 14, 'noduo')}Looking through your records…</p>`; list.prepend(card); h.q('.ai-chips').hidden = true;
    const r = await AI.run('ask', { question: q, snapshot: AI.live() ? aiSnapshot() : null }, { offline: () => aiAskOffline(q) });
    const o = r.result || aiAskOffline(q);
    card.innerHTML = `<p class="ai-qtext">${esc(q)}</p><p class="ai-atext">${esc(o.answer || '')}</p>${(o.rows || []).length ? `<div class="ai-rows">${o.rows.slice(0, 20).map(x => `<${x.href ? 'a' : 'div'} class="ai-r" ${x.href ? `href="#/${esc(x.href)}" data-ai-go` : ''}><span>${esc(x.label)}</span><b>${esc(x.value)}</b>${x.href ? ic('right', 13, 'noduo') : ''}</${x.href ? 'a' : 'div'}>`).join('')}</div>` : ''}${r.note ? `<small class="ai-note">${esc(r.note)}</small>` : ''}`;
  };
  h.q('.ai-ask-f').addEventListener('submit', e => { e.preventDefault(); ask(inp.value); });
  h.el.addEventListener('click', e => { const c = e.target.closest('[data-q]'); if (c) ask(c.dataset.q); if (e.target.closest('[data-ai-go]')) h.close(); });
  setTimeout(() => inp.focus(), 60); if (initial) ask(initial);
}

/* =====================================================================
   6. SETTINGS
   ===================================================================== */
function aiSettingsPanel() {
  const c = AI.cfg(), st = AI.status || {}, live = AI.live();
  const feats = [['intake', 'Quick fill on New Repair', 'Type or dictate a job in one line'], ['photo', 'Fill from a photo', 'Model, IMEI and visible damage. Needs a key'], ['message', 'Customer messages', 'Drafts for quotes, ready, delays and reminders'], ['diagnose', 'Likely causes', 'Suggestions for the bench from the reported issue'], ['review', 'Review replies', 'Reply drafts and call-back notes for low ratings'], ['ask', 'Ask about your shop', 'Questions answered from your records']];
  return `<section class="card pad ai-set"><h3>AI Assistant</h3>
    <div class="ai-status ${live ? 'on' : ''}"><span class="ai-dot"></span><div><b>${live ? `Connected · ${esc(st.provider)} · ${esc(st.model)}` : 'Offline rules'}</b><small>${live ? 'Drafts use the AI provider. Staff still confirm everything.' : 'Every feature works with built-in rules and templates. Add a key on the server to switch to AI.'}</small></div><button type="button" class="btn sm" data-ai-recheck>${ic('refresh', 14, 'noduo')}Check Again</button></div>
    <form id="fAi" class="fgrid inline-f" novalidate>
      <div class="field"><label for="aiLang">Message language</label><select class="inp" id="aiLang" name="lang">${opts([['en', 'English'], ['bn', 'বাংলা (Bangla)'], ['both', 'Bangla and English']], c.lang)}</select></div>
      <div class="field"><label for="aiTok">Access token</label><input class="inp" id="aiTok" name="token" type="password" autocomplete="off" value="${esc(c.token)}" placeholder="${st.needsToken ? 'Required by the server' : 'Optional'}"><small class="hint">Must match AI_ACCESS_TOKEN on the server.</small></div>
      <div class="field span2"><label>Features</label><div class="ai-feats">${feats.map(([k, l, d]) => `<label class="ai-feat"><input type="checkbox" name="on_${k}" ${c.on[k] !== false ? 'checked' : ''}><span><b>${l}</b><small>${d}</small></span></label>`).join('')}</div></div>
      <div class="span2 f-actions"><button class="btn primary" type="submit">Save Changes</button></div></form></section>
    <section class="card pad"><h3>Connect a Provider</h3><ol class="ai-steps"><li>Create an API key with OpenAI, Anthropic or Google Gemini.</li><li>In Vercel, open the portal project, then Settings → Environment Variables.</li><li>Add <code>AI_PROVIDER</code> (openai, anthropic or gemini) and <code>AI_API_KEY</code>. Optional: <code>AI_MODEL</code> and <code>AI_ACCESS_TOKEN</code>.</li><li>Redeploy, then press Check Again above.</li></ol>
      <p class="muted-p">The key stays on the server and is never sent to the browser. Only the details needed for each draft are sent. Screen-lock PINs and passwords are never sent.</p></section>`;
}
function aiBindSettings(root) {
  const f = $('#fAi', root); if (!f) return;
  f.addEventListener('submit', e => { e.preventDefault(); const c = AI.cfg(), v = new FormData(f); c.lang = v.get('lang'); c.token = String(v.get('token') || '').trim(); Object.keys(c.on).forEach(k => c.on[k] = !!v.get('on_' + k)); logAct('Updated AI assistant settings', 'settings'); changed(); toast('Saved'); });
  const rb = $('[data-ai-recheck]', root); if (rb) rb.addEventListener('click', async () => { rb.disabled = true; await AI.check(true); toast(AI.live() ? `Connected to ${AI.status.provider}` : 'No AI key found. Using offline rules.'); PAGES.settings.draw(); });
}

/* ---------- entry points used by other modules ---------- */
function aiJobHtml(j) {
  if (!AI.enabled('message') && !AI.enabled('diagnose')) return '';
  return `<section class="dsec ai-sec"><div class="dsec-h">Assistant</div><div class="ai-acts">${AI.enabled('message') ? `<button type="button" class="btn sm" data-a="ai-msg">${ic('chat', 14)}Draft Message</button>` : ''}${AI.enabled('diagnose') && isOpen(j) ? `<button type="button" class="btn sm" data-a="ai-diag">${ic('stethoscope', 14)}Likely Causes</button>` : ''}</div></section>`;
}
/* Check the AI service once the app is idle, off the startup path */
document.addEventListener('DOMContentLoaded', () => (window.requestIdleCallback ? requestIdleCallback(() => AI.check(), { timeout: 4000 }) : setTimeout(() => AI.check(), 1500)));
