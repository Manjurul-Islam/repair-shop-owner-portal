'use strict';
/* Shop operations: check-in condition record, end-of-day cash close, uncollected devices. */

/* ---------- 1. Condition at check-in ---------- */
const COND = [['screen_crack', 'Screen cracked'], ['screen_scratch', 'Screen scratches'], ['back_crack', 'Back glass cracked'], ['frame_dent', 'Frame dents'], ['camera_glass', 'Camera glass broken'], ['buttons', 'Buttons faulty'], ['water', 'Signs of water'], ['bent', 'Bent body']];
const POWER = [['on', 'Powers on'], ['off', 'Does not power on'], ['unknown', 'Not tested']];
const LOCKS = [['none', 'No lock'], ['pin', 'PIN / password'], ['pattern', 'Pattern'], ['withheld', 'Customer kept it']];

function intakeHtml(v = {}) {
  const on = new Set(v.cond || []);
  return `<div class="ik">
    <div class="ik-row"><span class="ik-l">Powers on?</span><div class="ik-seg" role="radiogroup" aria-label="Power state">${POWER.map(([k, l]) => `<label><input type="radio" name="ik_power" value="${k}" ${(v.power || 'on') === k ? 'checked' : ''}><span>${l}</span></label>`).join('')}</div></div>
    <div class="ik-row"><span class="ik-l">Visible damage</span><div class="ik-chips">${COND.map(([k, l]) => `<label><input type="checkbox" name="ik_cond" value="${k}" ${on.has(k) ? 'checked' : ''}><span>${l}</span></label>`).join('')}<label class="ik-none"><input type="checkbox" name="ik_clean" ${v.clean ? 'checked' : ''}><span>No visible damage</span></label></div></div>
    <div class="ik-grid"><label class="ik-f"><span>Screen lock</span><select class="inp" name="ik_lock">${opts(LOCKS, v.lock || 'none')}</select></label>
      <label class="ik-f" data-ik-pass><span>PIN, password or pattern</span><input class="inp" name="ik_pass" autocomplete="off" placeholder="e.g. 4821 or L-shape 1-4-7-8-9" value="${esc(v.pass || '')}"><small>Only staff can see it. Erased when the phone is delivered.</small></label></div>
    <label class="ik-f"><span>Other notes on condition</span><input class="inp" name="ik_note" placeholder="e.g. Small chip top-left corner" value="${esc(v.note || '')}"></label>
    <label class="check ik-ok"><input type="checkbox" name="ik_agree" ${v.agreed ? 'checked' : ''}><span>Customer checked the condition above and agrees it is correct</span></label>
  </div>`;
}
function bindIntake(f) {
  const lock = f.elements.ik_lock, pw = $('[data-ik-pass]', f), clean = f.elements.ik_clean;
  const syncLock = () => { const need = ['pin', 'pattern'].includes(lock.value); pw.style.display = need ? '' : 'none'; if (!need) f.elements.ik_pass.value = ''; };
  lock.addEventListener('change', syncLock); syncLock();
  f.addEventListener('change', e => {
    if (e.target === clean && clean.checked) $$('[name=ik_cond]', f).forEach(c => c.checked = false);
    if (e.target.name === 'ik_cond' && e.target.checked) clean.checked = false;
  });
}
function readIntake(f) {
  const E = f.elements;
  return { power: (f.querySelector('[name=ik_power]:checked') || {}).value || 'unknown', cond: $$('[name=ik_cond]:checked', f).map(c => c.value), clean: E.ik_clean.checked,
    lock: E.ik_lock.value, pass: ['pin', 'pattern'].includes(E.ik_lock.value) ? E.ik_pass.value.trim() : '', note: E.ik_note.value.trim(), agreed: E.ik_agree.checked, by: USER ? USER.id : null, ts: Date.now() };
}
function intakeErr(f) {
  const v = readIntake(f);
  if (!v.cond.length && !v.clean && !v.note) return 'Tick the visible damage, or “No visible damage”';
  if (['pin', 'pattern'].includes(v.lock) && !v.pass) return 'Enter the PIN or pattern, or choose “Customer kept it”';
  if (!v.agreed) return 'Ask the customer to confirm the condition';
  return '';
}
const condText = ik => ik ? [...(ik.cond || []).map(k => (COND.find(c => c[0] === k) || [, k])[1]), ik.clean ? 'No visible damage' : '', ik.note].filter(Boolean).join(', ') : '';
const powerText = ik => ik ? (POWER.find(p => p[0] === ik.power) || [, 'Not tested'])[1] : '';
const lockText = ik => ik ? (LOCKS.find(p => p[0] === ik.lock) || [, ''])[1] : '';

function jobIntakeHtml(j) {
  const ik = j.intake, open = isOpen(j);
  if (!ik) return `<section class="dsec"><div class="dsec-h">Condition at check-in ${open ? `<button class="lnk" data-a="intake">${ic('plus', 12)}Record</button>` : ''}</div><p class="muted">Not recorded for this job.</p></section>`;
  const dmg = [...(ik.cond || []).map(k => (COND.find(c => c[0] === k) || [, k])[1])];
  return `<section class="dsec"><div class="dsec-h">Condition at check-in ${open ? `<button class="lnk" data-a="intake">${ic('edit', 12)}Edit</button>` : ''}</div>
    <div class="ik-view">${pill(powerText(ik), ik.power === 'on' ? 'green' : ik.power === 'off' ? 'red' : 'grey')}${dmg.length ? dmg.map(d => `<span class="ik-tag bad">${esc(d)}</span>`).join('') : ik.clean ? '<span class="ik-tag ok">No visible damage</span>' : ''}</div>
    ${ik.note ? `<p class="ik-note">${esc(ik.note)}</p>` : ''}
    ${kvList([['Screen lock', ik.pass ? `${esc(lockText(ik))} · <span class="mono ik-pw" data-pw="${esc(ik.pass)}">••••</span> <button class="lnk" data-a="pw">Show</button>` : esc(lockText(ik)) || '—'], ['Customer confirmed', ik.agreed ? `${ic('check', 13)} Yes, ${fmtTs(ik.ts)}` : '<span class="bad-t">No</span>']])}</section>`;
}
function openIntake(j) {
  const h = modal({ title: `Condition at check-in · ${j.code}`, sub: `${esc(j.brand)} ${esc(j.model)}`, size: 'md', body: `<form id="ikF" novalidate>${intakeHtml({ ...(j.intake || {}), agreed: false })}<div class="err ik-err" role="alert"></div></form>`,
    actions: [{ label: 'Cancel', kind: 'ghost', fn: h => h.close() }, { label: 'Save', kind: 'primary', fn: h => { const f = $('#ikF', h.el), er = intakeErr(f); if (er) { $('.ik-err', f).textContent = er; return; } j.intake = readIntake(f); logJob(j, 'Condition at check-in recorded'); changed(); h.close(); toast('Condition saved'); } }] });
  bindIntake($('#ikF', h.el));
}

/* ---------- 3. Ready but not collected ---------- */
const readyAt = j => { if (j.status !== 'ready') return null; const e = [...j.timeline].reverse().find(x => /→ Ready for pickup/.test(x.text)); return e ? e.ts : null; };
const daysWaiting = j => { const t = readyAt(j); return t == null ? 0 : Math.max(0, Math.floor((Date.now() - t) / 864e5)); };
const UNCOLLECTED_DAYS = 3;
const isUncollected = j => j.status === 'ready' && daysWaiting(j) >= UNCOLLECTED_DAYS;
function reminderMsg(j) {
  const c = custOf(j.custId) || {}, t = jobTotals(j), d = daysWaiting(j);
  return `Hi ${(c.name || '').split(' ')[0] || 'there'}, your ${j.brand} ${j.model} (${j.code}) has been ready for pickup at ${DB.settings.shop} for ${d} day${d === 1 ? '' : 's'}.${t.due > 0 ? ' Balance due: ' + money(t.due) + '.' : ''} Please collect it during opening hours. Phones left over 30 days may be charged storage.`;
}
function jobReadyHtml(j) {
  if (j.status !== 'ready') return '';
  const d = daysWaiting(j), c = custOf(j.custId) || {}, last = (j.reminders || []).slice(-1)[0];
  return `<div class="banner ${d >= 14 ? 'red' : d >= UNCOLLECTED_DAYS ? 'amber' : 'green'} ready-b">${ic('clock', 15)}<span><b>Ready for ${d === 0 ? 'less than a day' : d + ' day' + (d === 1 ? '' : 's')}</b><small>${last ? `Last reminder ${fmtTs(last.ts)} · ${(j.reminders || []).length} sent` : 'No reminder sent yet'}</small></span>${c.phone ? `<a class="btn sm" data-a="remind" target="_blank" rel="noopener" href="${waLink(c.phone, reminderMsg(j))}">${ic('bell', 13)}Send reminder</a>` : ''}</div>`;
}
function logReminder(j) { j.reminders = j.reminders || []; j.reminders.push({ ts: Date.now(), by: USER ? USER.id : null }); logJob(j, `Pickup reminder sent (ready ${daysWaiting(j)} days)`); changed(); }

/* ---------- 2. End-of-day cash close ---------- */
const CLOSE_METHODS = ['Cash', 'bKash', 'Nagad', 'Card', 'Bank transfer'];
function dayFigures(date, branch) {
  const inB = x => !branch || (x.branch || DB.settings.branches[0]) === branch;
  const pays = DB.payments.filter(p => p.date === date && inB(p));
  const exps = (DB.expenses || []).filter(e => e.date === date && inB(e));
  const rows = CLOSE_METHODS.map(m => { const inn = sum(pays.filter(p => p.method === m && p.amount > 0), p => p.amount), out = -sum(pays.filter(p => p.method === m && p.amount < 0), p => p.amount), exp = sum(exps.filter(e => (e.method || 'Cash') === m), e => e.amount); return { m, inn, out, exp }; });
  return { rows, pays, exps };
}
const closeOf = (date, branch) => (DB.closings || []).find(c => c.date === date && c.branch === branch);

PAGES.dayclose = {
  st: { date: null, branch: null },
  render() { return `${pageHeader('Day close', 'Count the money at closing and match it with what the system recorded.')}<div id="dcBody"></div>`; },
  mount(root) {
    this.root = root; const S = this.st; S.date = S.date || todayS(); S.branch = S.branch || DB.settings.branches[0]; this.draw();
    root.addEventListener('change', e => { const t = e.target; if (t.id === 'dcDate') { S.date = t.value || todayS(); this.draw(); } if (t.id === 'dcBranch') { S.branch = t.value; this.draw(); } });
    root.addEventListener('input', e => { if (e.target.closest('[data-count]') || e.target.id === 'dcFloat') this.calc(); });
    root.addEventListener('click', e => { if (e.target.closest('[data-close]')) this.close(); if (e.target.closest('[data-reopen]')) this.reopen(); const h = e.target.closest('[data-dc]'); if (h) { const [d, b] = h.dataset.dc.split('|'); S.date = d; S.branch = b; this.draw(); window.scrollTo({ top: 0, behavior: 'smooth' }); } });
  },
  refresh() { if (!this.root || !this.root.isConnected) return; if (!this.root.querySelector('[data-count]:focus')) this.draw(); },
  float(date, branch) { const prev = (DB.closings || []).filter(c => c.branch === branch && c.date < date).sort((a, b) => b.date.localeCompare(a.date))[0]; return prev ? prev.carry : 0; },
  draw() {
    const S = this.st, F = dayFigures(S.date, S.branch), done = closeOf(S.date, S.branch), fl = done ? done.float : this.float(S.date, S.branch);
    const exp = r => r.m === 'Cash' ? fl + r.inn - r.out - r.exp : r.inn - r.out - r.exp;
    const hist = [...(DB.closings || [])].sort((a, b) => b.date.localeCompare(a.date) || a.branch.localeCompare(b.branch)).slice(0, 14);
    $('#dcBody', this.root).innerHTML = `<div class="dc-bar"><label>Date<input class="inp sm" type="date" id="dcDate" value="${S.date}" max="${todayS()}"></label><label>Branch<select class="inp sm" id="dcBranch">${opts(DB.settings.branches, S.branch)}</select></label>
      ${done ? pill(`Closed by ${userName(done.by)} · ${fmtTs(done.ts)}`, 'green') : S.date < todayS() ? pill('Not closed', 'amber') : pill('Open today', 'blue')}</div>
      <div class="dc-grid"><section class="card dc-card"><div class="dc-h"><h3>Count</h3><label class="dc-float">Opening cash in drawer<span class="inp-wrap"><span class="pre">${cur()}</span><input class="inp sm" id="dcFloat" type="number" min="0" step="1" value="${fl}" ${done ? 'disabled' : ''}></span></label></div>
        <table class="dc-t"><thead><tr><th>Method</th><th class="r">Received</th><th class="r">Refunds</th><th class="r">Expenses</th><th class="r">Expected</th><th class="r">Counted</th><th class="r">Difference</th></tr></thead>
        <tbody>${F.rows.map(r => { const c = done ? done.counted[r.m] : ''; return `<tr data-m="${r.m}"><td><b>${r.m}</b></td><td class="r">${money(r.inn)}</td><td class="r">${r.out ? '−' + money(r.out) : '—'}</td><td class="r">${r.exp ? '−' + money(r.exp) : '—'}</td><td class="r" data-exp="${r.m === 'Cash' ? r.inn - r.out - r.exp : exp(r)}"><b>${money(exp(r))}</b></td><td class="r"><input class="inp sm dc-in" data-count="${r.m}" type="number" step="1" inputmode="decimal" placeholder="${exp(r)}" value="${c ?? ''}" ${done ? 'disabled' : ''} aria-label="Counted ${r.m}"></td><td class="r dc-diff" data-diff="${r.m}">—</td></tr>`; }).join('')}</tbody>
        <tfoot><tr><td><b>Total</b></td><td class="r">${money(sum(F.rows, r => r.inn))}</td><td class="r">${money(sum(F.rows, r => r.out))}</td><td class="r">${money(sum(F.rows, r => r.exp))}</td><td class="r"><b id="dcExpT"></b></td><td class="r"><b id="dcCntT"></b></td><td class="r" id="dcDiffT"></td></tr></tfoot></table>
        <div class="dc-foot"><label class="dc-note">Note<input class="inp" id="dcNote" placeholder="Explain any difference, e.g. ৳200 change given from own pocket" value="${esc(done ? done.note : '')}" ${done ? 'disabled' : ''}></label>
          ${done ? (isMgr() ? `<button class="btn" data-reopen>${ic('undo', 14)}Reopen day</button>` : '') : `<label class="dc-carry">Cash left in drawer for tomorrow<span class="inp-wrap"><span class="pre">${cur()}</span><input class="inp sm" id="dcCarry" type="number" min="0" step="1" value="${Math.min(2000, Math.max(0, fl))}"></span></label><button class="btn primary" data-close>${ic('lock', 14)}Close day</button>`}</div>
        ${done ? `<p class="muted dc-kept">${money(done.carry)} left in the drawer for the next day.</p>` : ''}</section>
      <section class="card dc-card dc-side"><h3>Today’s entries</h3><p class="muted">${F.pays.length} payment${F.pays.length === 1 ? '' : 's'} · ${F.exps.length} expense${F.exps.length === 1 ? '' : 's'}</p>
        <div class="dc-list">${[...F.pays.map(p => ({ ts: p.ts, t: p.note || (p.jobId && jobOf(p.jobId) ? jobOf(p.jobId).code : 'Payment'), s: p.method, a: p.amount })), ...F.exps.map(e => ({ ts: parseD(e.date).getTime(), t: e.category + (e.note ? ' · ' + e.note : ''), s: e.method || 'Cash', a: -e.amount }))].sort((a, b) => b.ts - a.ts).map(x => `<div class="prow"><span>${esc(x.t)}<small>${esc(x.s)}</small></span><b class="${x.a < 0 ? 'neg' : ''}">${money(x.a)}</b></div>`).join('') || '<p class="muted">No money in or out on this day.</p>'}</div></section></div>
      <section class="card dc-card"><h3>Recent closes</h3>${hist.length ? `<table class="dc-t dc-h-t"><thead><tr><th>Date</th><th>Branch</th><th class="r">Expected</th><th class="r">Counted</th><th class="r">Difference</th><th>Closed by</th></tr></thead><tbody>${hist.map(c => `<tr data-dc="${c.date}|${esc(c.branch)}" tabindex="0"><td>${fmtDate(c.date)}</td><td>${esc(c.branch)}</td><td class="r">${money(c.expected)}</td><td class="r">${money(c.countedT)}</td><td class="r ${Math.abs(c.diff) < .5 ? 'ok-t' : 'bad-t'}">${Math.abs(c.diff) < .5 ? 'Matched' : (c.diff > 0 ? '+' : '−') + money(Math.abs(c.diff))}</td><td>${esc(userName(c.by))}</td></tr>`).join('')}</tbody></table>` : '<p class="muted">No days closed yet. Close today when the shop shuts.</p>'}</section>`;
    this.calc();
  },
  calc() {
    const r = this.root, S = this.st, F = dayFigures(S.date, S.branch), fl = +(($('#dcFloat', r) || {}).value || 0); let eT = 0, cT = 0, all = true;
    F.rows.forEach(row => {
      const e = row.m === 'Cash' ? fl + row.inn - row.out - row.exp : row.inn - row.out - row.exp; eT += e;
      const td = $(`[data-m="${row.m}"] [data-exp]`, r); if (td) td.innerHTML = `<b>${money(e)}</b>`;
      const inp = $(`[data-count="${row.m}"]`, r); inp.placeholder = String(Math.round(e)); const v = inp.value === '' ? null : +inp.value; const d = $(`[data-diff="${row.m}"]`, r);
      if (v === null) { all = false; d.textContent = '—'; d.className = 'r dc-diff'; cT += e; return; }
      cT += v; const df = v - e; d.textContent = Math.abs(df) < .5 ? 'Matched' : (df > 0 ? '+' : '−') + money(Math.abs(df)); d.className = 'r dc-diff ' + (Math.abs(df) < .5 ? 'ok-t' : 'bad-t');
    });
    $('#dcExpT', r).textContent = money(eT); $('#dcCntT', r).textContent = money(cT); const dt = cT - eT, el = $('#dcDiffT', r);
    el.textContent = Math.abs(dt) < .5 ? 'Matched' : (dt > 0 ? 'Over ' : 'Short ') + money(Math.abs(dt)); el.className = 'r ' + (Math.abs(dt) < .5 ? 'ok-t' : 'bad-t');
    return { eT, cT, dt, all, fl };
  },
  async close() {
    const r = this.root, S = this.st, c = this.calc(), F = dayFigures(S.date, S.branch);
    const counted = {}; F.rows.forEach(row => { const i = $(`[data-count="${row.m}"]`, r); counted[row.m] = i.value === '' ? +i.placeholder : +i.value; });
    const note = $('#dcNote', r).value.trim(), carry = Math.max(0, +$('#dcCarry', r).value || 0);
    if (carry > counted.Cash + .5) return toast('Cash left for tomorrow is more than the cash counted', { tone: 'err' });
    if (Math.abs(c.dt) >= .5 && !note) { $('#dcNote', r).focus(); return toast('Add a note explaining the difference', { tone: 'err' }); }
    if (!c.all && !await confirmDialog({ title: 'Some amounts weren’t counted', msg: 'Empty boxes are taken as matching the expected amount. Close the day anyway?', confirm: 'Close day' })) return;
    DB.closings = DB.closings || []; DB.closings = DB.closings.filter(x => !(x.date === S.date && x.branch === S.branch));
    DB.closings.push({ id: uid('dc'), date: S.date, branch: S.branch, float: c.fl, counted, expected: c.eT, countedT: c.cT, diff: +(c.cT - c.eT).toFixed(2), note, carry, by: USER.id, ts: Date.now() });
    logAct(`Closed ${fmtDate(S.date)} at ${S.branch}${Math.abs(c.dt) >= .5 ? ` (${c.dt > 0 ? 'over' : 'short'} ${money(Math.abs(c.dt))})` : ''}`, 'dayclose'); changed(); this.draw(); toast(Math.abs(c.dt) < .5 ? 'Day closed. Everything matched.' : 'Day closed with a difference noted');
  },
  async reopen() {
    const S = this.st; if (!await confirmDialog({ title: 'Reopen this day?', msg: 'The saved count is removed so it can be counted again.', confirm: 'Reopen', danger: true })) return;
    DB.closings = (DB.closings || []).filter(x => !(x.date === S.date && x.branch === S.branch)); logAct(`Reopened ${fmtDate(S.date)} at ${S.branch}`, 'dayclose'); changed(); this.draw();
  }
};
