'use strict';
/* =============================================================================
   Owner portal ⇄ customer website: everything the owner controls about the
   public site (services & prices, warranty, hours, branches, pickup fee),
   online bookings, customer quote approval and customer reviews.
   Data contract lives in js/shopcfg.js (shared with site/).
   ============================================================================= */
const STAR_SVG = '<svg viewBox="0 0 20 20" aria-hidden="true" focusable="false"><path d="M10 2.2l2.36 4.78 5.27.77-3.81 3.72.9 5.25L10 14.24l-4.72 2.48.9-5.25L2.37 7.75l5.27-.77z"/></svg>';
const stars = (r, cls = '') => `<span class="rx-stars ${cls}" role="img" aria-label="${r} out of 5 stars">${[1, 2, 3, 4, 5].map(i => `<i class="${i <= Math.round(r) ? 'on' : ''}">${STAR_SVG}</i>`).join('')}</span>`;
const svcOpts = () => [['', 'Other / not sure yet'], ...DB.settings.services.map(s => [s.id, s.name + (s.web ? '' : ' (hidden on website)')])];
const slotText = s => s ? `${fmtDate(s.date)} · ${s.time}` : '—';

/* ---------- counter intake: same price the website shows ---------- */
function bindSvcPrice(f) {
  const E = f.elements, gw = $('[data-f=grade]', f), hint = $('[data-f=estimate] .hint', f);
  const upd = fromSvc => {
    const s = svcCfg(E.svc.value); gw.style.display = s && s.graded ? '' : 'none';
    if (!s) { hint.textContent = 'Labor / service charge. Parts are added later.'; return; }
    const tier = tierOf(E.brand.value, E.model.value), p = priceFor(s, tier, E.grade.value);
    hint.innerHTML = `Website price for ${esc(E.model.value || 'this phone')}: <b>${money(p)}</b> · ${TIER_NAMES[tier - 1]} tier · ${s.warranty ? s.warranty + '-day warranty' : 'no warranty'}`;
    if (fromSvc || !E.estimate.value) E.estimate.value = p || '';
    if (fromSvc && !E.issue.value.trim()) E.issue.value = s.name;
  };
  E.svc.addEventListener('change', () => upd(true)); E.grade.addEventListener('change', () => upd(true));
  ['brand', 'model'].forEach(n => E[n].addEventListener('change', () => E.svc.value && upd(true)));
  upd(false);
}
function warrantySource(j) {
  const s = jobSvcIds(j).map(id => svcCfg(id)).filter(x => x && x.id !== 'diag');
  return s.length ? `From ${s.map(x => `${esc(x.name)} (${x.warranty} days)`).join(', ')}, as promised on the website.` : `Shop default. Link a service under Edit to use its warranty.`;
}

/* ---------- quote approval ---------- */
const needsApproval = j => !!j.online && !(j.quote && j.quote.state === 'approved') && jobTotals(j).total > (+j.estimate || 0) + 0.5;
function openSendQuote(j) {
  const t = jobTotals(j);
  if (!(t.total > 0)) { toast('Add labor or parts first. The quote is the job total.', { tone: 'err' }); openCharges(j); return; }
  formModal({
    title: `Send quote · ${j.code}`, sub: `${esc(j.brand)} ${esc(j.model)} · ${esc(custName(j.custId))}`, size: 'md', submit: 'Send for approval', values: { note: (j.quote && j.quote.note) || '' },
    fields: [
      { type: 'html', html: `<div class="sumbox"><div><span>Parts</span><b>${money(t.partsT)}</b></div><div><span>Labor</span><b>${money(t.labor)}</b></div>${t.discount ? `<div><span>Discount</span><b>−${money(t.discount)}</b></div>` : ''}<div class="tot"><span>Quote total</span><b>${money(t.total)}</b></div>${j.online ? `<div><span>Booked online at</span><b>${money(j.estimate)}</b></div>` : ''}</div>` },
      { name: 'note', label: 'What we found', type: 'textarea', span: 2, rows: 3, ph: 'e.g. Display and the charging flex are damaged. Both need replacing.', hint: 'Shown to the customer next to Approve / Decline on their tracking page and account.' }],
    onSubmit: v => { sendQuote(j, v.note); changed(); toast(`Quote sent. ${j.code} is waiting for the customer`); }
  });
}
async function quoteAnswer(j, yes) {
  if (!yes && !await confirmDialog({ title: 'Customer declined?', msg: `${j.code} will be cancelled with no charge and any parts go back to stock. The customer collects the phone as it is.`, confirm: 'Record decline', danger: true })) return;
  const er = answerQuote(j, yes, 'recorded by ' + (USER ? USER.name : 'staff')); if (er) return toast(er, { tone: 'err' });
  changed(); toast(yes ? `${j.code} approved. Repair can start` : `${j.code} cancelled: customer declined`);
}
function jobQuoteHtml(j) {
  const q = j.quote; if (!q) return '';
  if (q.state === 'pending') return `<div class="banner amber q-ban">${ic('clock', 15)}<span><b>Waiting for approval of ${money(q.amount)}</b><small>Sent ${ago(q.sentAt)}. The customer can approve on the website, or record their answer here.</small></span></div>`;
  return `<div class="q-line ${q.state}">${ic(q.state === 'approved' ? 'check' : 'x', 13)}Quote ${money(q.amount)} ${q.state} · ${esc(q.via)} · ${fmtTs(q.at)}</div>`;
}

/* ---------- drawer: website booking + review ---------- */
function jobWebHtml(j) {
  const o = j.online; if (!o) return '';
  const br = branchInfo(j.branch);
  const items = (o.items || []).map(it => { const s = svcCfg(it.id); return s ? `${esc(s.name)}${s.graded && it.q && it.q !== 'tbd' ? ` · ${it.q === 'original' ? 'Original' : 'Premium compatible'}` : ''}` : ''; }).filter(Boolean).join('<br>');
  const t = jobTotals(j), over = needsApproval(j);
  return `<section class="dsec web-sec"><div class="dsec-h">Website booking <span class="mini-tag web">${o.source === 'assistant' ? 'Assistant' : 'Checkout'}</span></div>
    ${kvList([['Appointment', slotText(o.slot)], [o.handoff === 'pickup' ? 'Courier pickup' : 'Drop-off', o.handoff === 'pickup' ? esc(o.address) + ` <span class="muted">· ${money(DB.settings.web.pickupFee)} fee</span>` : esc(br.label) + (br.addr ? ` <span class="muted">· ${esc(br.addr)}</span>` : '')], ['Promised', items || '—'], ['Booked price', `${money(j.estimate)}${over ? ` <span class="bad-t">· now ${money(t.total)}, needs approval</span>` : ''}`], ['Pays with', esc(o.pay || 'At collection')], ['Account', o.accountId ? 'Signed-in customer' : 'Guest'], ['Booked', fmtTs(o.bookedAt)]])}
    ${over && j.status !== 'quote' ? `<button class="btn sm" data-a="q-send">${ic('arrow', 13)}Send quote for approval</button>` : ''}</section>`;
}
function jobReviewHtml(j) {
  const f = (DB.feedback || []).find(x => x.jobId === j.id); if (!f) return '';
  return `<section class="dsec"><div class="dsec-h">Customer review <span class="dsec-acts">${AI.enabled('review') ? `<button class="lnk" data-a="ai-reply">${f.reply ? 'Edit reply' : 'Draft reply'}</button>` : ''}<button class="lnk" data-a="fb-hide">${f.hidden ? 'Show on website' : 'Hide from website'}</button></span></div><div class="rv-one ${f.hidden ? 'off' : ''}">${stars(f.rating)}<p>${f.text ? '“' + esc(f.text) + '”' : '<span class="muted">No comment</span>'}</p>${f.reply ? `<p class="rv-reply"><b>Your reply</b>${esc(f.reply)}</p>` : ''}<small>${fmtTs(f.at)} · via ${esc(f.via)}${f.hidden ? ' · hidden' : ''}</small></div></section>`;
}

/* ---------- Reviews page ---------- */
PAGES.reviews = {
  cfg() {
    return {
      id: 'reviews', csvName: 'reviews', searchPh: 'Search name, job or comment…', sort: 'at', dir: 'desc', rows: () => DB.feedback, search: f => `${f.name} ${f.code} ${f.text} ${f.model}`,
      tabs: [{ k: 'all', l: 'All' }, { k: 'live', l: 'On Website', fn: f => !f.hidden }, { k: 'hidden', l: 'Hidden', fn: f => f.hidden }, { k: 'low', l: '3 Stars Or Lower', fn: f => f.rating <= 3 }, { k: 'noreply', l: 'No Reply', fn: f => !f.reply }],
      filters: [{ k: 'svc', l: 'All services', opts: () => DB.settings.services.map(s => [s.id, s.name]), fn: (f, v) => (f.svcIds || []).includes(v) }],
      cols: [
        { k: 'name', label: 'Customer & Job', sort: f => f.name, render: f => `<div class="ident">${avatar(f.name, 32)}<div><b>${esc(f.name)}</b><small>${esc(f.code)} · ${esc(f.model)}</small></div></div>`, csv: f => f.name + ' / ' + f.code },
        { k: 'rating', label: 'Rating', sort: f => f.rating, render: f => `<span class="rx-rt ${f.rating <= 3 ? 'low' : ''}">${stars(f.rating)}<b>${f.rating}.0</b></span>`, csv: f => f.rating },
        { k: 'text', label: 'Review', hide: 'md', render: f => `<div class="rx-c">${f.text ? `<p>${esc(f.text)}</p>` : '<p class="rx-none">No comment left</p>'}<div class="rx-meta">${(f.svcIds || []).map(id => (svcCfg(id) || {}).name).filter(Boolean).map(n => `<span class="rx-tag">${esc(n)}</span>`).join('')}${f.reply ? `<span class="rx-replied">${ic('chat', 14)}Replied</span>` : ''}</div></div>`, csv: f => f.text },
        { k: 'at', label: 'Date', sort: f => f.at, render: f => `<span class="rx-d">${fmtShort(iso(f.at))}</span>`, csv: f => iso(f.at) },
        { k: 'st', label: 'Website', sort: f => f.hidden ? 1 : 0, render: f => f.hidden ? pill('Hidden', 'grey') : pill('Shown', 'green'), csv: f => f.hidden ? 'hidden' : 'shown' }
      ],
      onRow: id => { const f = byId(DB.feedback, id); const j = f && jobOf(f.jobId); if (j) go('jobs/' + j.code); },
      menu: f => [...(AI.enabled('review') ? [{ l: f.reply ? 'Edit Reply' : 'Draft Reply', i: 'chat', fn: () => aiReview(f) }] : []), { l: 'Open Job', i: 'eye', fn: () => { const j = jobOf(f.jobId); j && go('jobs/' + j.code); } }, { l: f.hidden ? 'Show On Website' : 'Hide From Website', i: f.hidden ? 'eye' : 'eyeoff', fn: () => { f.hidden = !f.hidden; changed(); toast(f.hidden ? 'Hidden from the website' : 'Shown on the website'); } }],
      emptyIcon: 'star', emptyTitle: 'No reviews here', emptyMsg: 'Customers can rate a repair from their tracking page or account once it is collected.'
    };
  },
  summary() {
    const all = ratingOf(), F = DB.feedback || [], svcs = DB.settings.services.filter(s => s.web && s.id !== 'diag');
    const now = Date.now(), d30 = F.filter(f => now - f.at < 30 * 864e5), p30 = F.filter(f => now - f.at >= 30 * 864e5 && now - f.at < 60 * 864e5);
    const avg = l => l.length ? l.reduce((s, f) => s + f.rating, 0) / l.length : 0, low = F.filter(f => f.rating <= 3), five = F.filter(f => f.rating === 5).length;
    const vis = F.filter(f => !f.hidden), cnt = [5, 4, 3, 2, 1].map(r => vis.filter(f => f.rating === r).length), tot = Math.max(1, vis.length);
    const hidden = F.length - vis.length, replied = F.filter(f => f.reply).length, open = low.filter(f => !f.reply).sort((x, y) => y.at - x.at);
    const svcRows = svcs.map(s => ({ s, r: ratingOf(s.id) })).sort((x, y) => (y.r.n ? y.r.avg : -1) - (x.r.n ? x.r.avg : -1));
    const tr = d30.length && p30.length ? (() => { const up = avg(d30) >= avg(p30); return `<span class="rx-trend ${up ? 'up' : 'down'}">${ic(up ? 'trendUp' : 'trendDn', 14, 'noduo')}<span>${up ? 'Up' : 'Down'} from ${avg(p30).toFixed(1)}</span></span>`; })() : '';
    const stat = (l, v, foot, tone = '') => `<div class="rx-stat"><dt>${l}</dt><dd class="rx-sv ${tone}">${v}</dd><dd class="rx-sf">${foot}</dd></div>`;
    const phoneOf = f => { const j = jobOf(f.jobId), c = j && custOf(j.custId); return c && c.phone ? c.phone : ''; };
    const fu = f => { const ph = phoneOf(f); return `<li class="rx-fu"><div class="rx-fu-t">${avatar(f.name, 32)}<div class="rx-fu-n"><b>${esc(f.name)}</b><small>${esc(f.code)} · ${esc(f.model)}</small></div><span class="rx-rt low">${stars(f.rating)}<b>${f.rating}.0</b></span></div>
      <p class="${f.text ? '' : 'rx-none'}">${f.text ? esc(f.text) : 'No comment left'}</p>
      <div class="rx-fu-a"><span class="rx-d">${fmtShort(iso(f.at))}</span><span class="grow"></span>${ph ? `<a class="btn sm" href="tel:${esc(ph.replace(/[^\d+]/g, ''))}" aria-label="Call ${esc(f.name)}">${ic('phone', 16)}Call</a>` : ''}${AI.enabled('review') ? `<button type="button" class="btn sm" data-rvreply="${f.id}" aria-label="Draft a reply to ${esc(f.name)}">${ic('chat', 16)}Draft Reply</button>` : ''}<button type="button" class="btn sm ghost" data-rvjob="${esc(f.jobId)}" aria-label="Open job ${esc(f.code)}">Open Job</button></div></li>`; };
    return `<section class="card rx-ov" aria-labelledby="rxOvT"><h2 class="sr" id="rxOvT">Rating summary</h2>
        <div class="rx-score"><p class="rx-big"><b>${all.n ? all.avg.toFixed(1) : '–'}</b><span>out of 5</span></p>${stars(all.avg || 0, 'lg')}<p class="rx-n">${all.n} review${all.n === 1 ? '' : 's'} on the website${hidden ? ` · ${hidden} hidden` : ''}</p></div>
        <div class="rx-dist"><h3 id="rxDistT">Rating Breakdown</h3><ul aria-labelledby="rxDistT">${cnt.map((c, i) => { const p = Math.round(c / tot * 100); return `<li><span class="rx-dl">${5 - i} star${i === 4 ? '' : 's'}</span><span class="rx-bar" role="presentation"><i style="width:${p}%"></i></span><span class="rx-dc"><b>${c}</b><small>${p}%</small></span></li>`; }).join('')}</ul></div>
        <dl class="rx-stats">${stat('Last 30 Days', d30.length, d30.length ? `Average ${avg(d30).toFixed(1)} ${tr}` : 'No new reviews')}${stat('Five Stars', F.length ? Math.round(five / F.length * 100) + '%' : '–', `${five} of ${F.length} reviews`)}${stat('Replied', F.length ? Math.round(replied / F.length * 100) + '%' : '–', `${replied} of ${F.length} reviews`)}</dl>
      </section>
      <div class="rx-grid">
        <section class="card rx-low" aria-labelledby="rxLowT"><div class="rx-h"><div><h3 id="rxLowT">Needs Follow-Up ${open.length ? `<span class="cnt bad">${open.length}<span class="sr"> waiting</span></span>` : ''}</h3><p>Ratings of 3 stars or lower without a reply. Call the customer, then reply.</p></div></div>
          ${open.length ? `<ul class="rx-ful">${open.slice(0, 3).map(fu).join('')}</ul>${open.length > 3 ? `<button type="button" class="rx-more" data-rvtab="low">View all ${open.length} ${ic('arrow', 14)}</button>` : ''}` : `<div class="rx-ok"><span>${ic('check', 18)}</span><b>All caught up</b><small>Every low rating has a reply.</small></div>`}</section>
        <section class="card rx-svc" aria-labelledby="rxSvcT"><div class="rx-h"><div><h3 id="rxSvcT">By Service</h3><p>Each repair page on the website shows its own rating.</p></div></div>
          <ul class="rx-sl">${svcRows.map(({ s, r }) => `<li class="${r.n && r.avg < 4.5 ? 'warn' : ''}"><span class="rx-sn">${esc(s.name)}</span><span class="rx-bar" role="presentation"><i style="width:${r.n ? r.avg / 5 * 100 : 0}%"></i></span><span class="rx-sa">${r.n ? `<b>${r.avg.toFixed(1)}</b><span class="sr"> out of 5,</span>` : '<b>–</b>'}<small>${r.n ? r.n + ' review' + (r.n === 1 ? '' : 's') : 'None yet'}</small></span></li>`).join('')}</ul></section>
      </div>
      <h2 class="rx-lh" id="rxAllT">All Reviews</h2>`;
  },
  render() { return `${pageHeader('Reviews', '', `<a class="btn" href="site/index.html" target="_blank" rel="noopener">${ic('eye', 18)}View Website</a>`)}<div id="rvSum"></div><div id="rvView" aria-labelledby="rxAllT" role="region"></div>`; },
  mount(root) {
    this.root = root; $('#rvSum', root).innerHTML = this.summary();
    root.addEventListener('click', e => {
      const b = e.target.closest('[data-rvjob]'); if (b) { const j = jobOf(b.dataset.rvjob); j && go('jobs/' + j.code); return; }
      const r = e.target.closest('[data-rvreply]'); if (r) { const f = byId(DB.feedback, r.dataset.rvreply); f && aiReview(f); return; }
      const t = e.target.closest('[data-rvtab]'); if (t) { const tab = $(`#rvView [data-tab="${t.dataset.rvtab}"], #rvView [data-lvtab="${t.dataset.rvtab}"]`, root); tab && tab.click(); $('#rvView', root).scrollIntoView({ behavior: 'smooth', block: 'start' }); }
    });
    this.c = this.cfg(); $('#rvView', root).innerHTML = listHtml(this.c); listMount(this.c);
  },
  refresh() { if (!this.root) return; $('#rvSum', this.root).innerHTML = this.summary(); this.c.redraw(); }, onArg() { }
};

/* ---------- Settings: Services & prices ---------- */
function servicesPanel() {
  const S = DB.settings, row = (s, i) => `<tr data-svc="${i}"><td><input class="inp sm" name="name" value="${esc(s.name)}" aria-label="Service name"><input type="hidden" name="id" value="${esc(s.id)}"></td><td><input class="inp sm w-s" name="time" value="${esc(s.time)}" aria-label="Repair time"></td><td><input class="inp sm w-n" type="number" min="0" step="1" name="warranty" value="${s.warranty}" aria-label="Warranty days"></td>${[0, 1, 2, 3].map(t => `<td><input class="inp sm w-p" type="number" min="0" step="50" name="p${t}" value="${s.price[t]}" aria-label="${TIER_NAMES[t]} price"></td>`).join('')}<td class="c"><input type="checkbox" name="graded" ${s.graded ? 'checked' : ''} aria-label="Offers compatible part"></td><td class="c"><input type="checkbox" name="web" ${s.web ? 'checked' : ''} aria-label="Show on website"></td><td>${SVC_DEFAULTS.some(d => d.id === s.id) ? '' : `<button type="button" class="icon-btn sm" data-svcdel="${i}" aria-label="Remove service">${ic('trash', 14)}</button>`}</td></tr>`;
  return `<section class="card pad"><h3>Services & prices</h3><p class="muted-p">The website’s catalogue, repair pages, checkout, assistant quotes and your counter intake all use this table. Prices are for the <b>original part</b> by phone tier; the compatible part is priced at the percentage below.</p>
    <form id="fSvc" novalidate><div class="tbl-wrap"><table class="tbl svc-t"><thead><tr><th>Service</th><th>Time</th><th>Warranty (days)</th>${TIER_NAMES.map((n, t) => `<th title="${esc(tierModels(t + 1))}">${n}<small>${esc(tierModels(t + 1).split(', ').slice(0, 2).join(', '))}…</small></th>`).join('')}<th class="c">Compatible part</th><th class="c">On website</th><th></th></tr></thead><tbody>${S.services.map(row).join('')}</tbody></table></div>
    <div class="svc-foot"><button type="button" class="btn sm" data-svcadd>${ic('plus', 14)}Add service</button><label class="inl-f">Compatible part price<input class="inp sm w-n" type="number" min="30" max="100" step="1" name="compatPct" value="${S.web.compatPct}">% of the original price</label><span class="grow"></span><button class="btn primary" type="submit">Save prices</button></div></form></section>`;
}
function bindServices(root, redraw) {
  const f = $('#fSvc', root); if (!f) return;
  const collect = () => $$('tr[data-svc]', f).map(tr => { const q = n => tr.querySelector(`[name=${n}]`); const old = svcCfg(q('id').value) || {}; return { ...old, id: q('id').value, name: q('name').value.trim(), time: q('time').value.trim() || '1 hour', warranty: Math.max(0, Math.round(+q('warranty').value || 0)), price: [0, 1, 2, 3].map(t => Math.max(0, Math.round(+q('p' + t).value || 0))), graded: q('graded').checked, web: q('web').checked, days: old.days || 1, icon: old.icon || 'wrench' }; });
  f.addEventListener('click', e => {
    if (e.target.closest('[data-svcadd]')) { DB.settings.services = collect(); DB.settings.services.push({ id: 'svc' + Date.now().toString(36), name: 'New service', icon: 'wrench', time: '1 hour', days: 1, warranty: 30, price: [500, 700, 900, 1200], graded: false, web: false }); redraw(); setTimeout(() => { const i = $$('#fSvc tr[data-svc] [name=name]', root).pop(); i && (i.focus(), i.select()); }); }
    const d = e.target.closest('[data-svcdel]'); if (d) { const list = collect(); const s = list[+d.dataset.svcdel]; if (DB.jobs.some(j => jobSvcIds(j).includes(s.id))) return toast('This service is used by jobs. Untick “On website” instead.', { tone: 'err' }); list.splice(+d.dataset.svcdel, 1); DB.settings.services = list; changed(); redraw(); toast('Service removed'); }
  });
  f.addEventListener('submit', e => {
    e.preventDefault(); const list = collect(); const bad = list.find(s => !s.name); if (bad) return toast('Every service needs a name', { tone: 'err' });
    const pct = Math.round(+f.compatPct.value); if (!(pct >= 30 && pct <= 100)) return toast('Compatible price must be 30–100% of original', { tone: 'err' });
    DB.settings.services = list; DB.settings.web.compatPct = pct; logAct('Updated services & prices', 'settings'); changed(); toast('Prices saved. The website now shows them');
  });
}

/* ---------- Settings: Website ---------- */
function websitePanel() {
  const W = DB.settings.web;
  return `<section class="card pad"><h3>Customer website</h3><p class="muted-p">Your booking site reads everything from this workspace — bookings land in Jobs, customers approve quotes and leave reviews there.</p><div class="btn-row"><a class="btn" href="site/index.html" target="_blank" rel="noopener">${ic('eye', 15)}Open website</a><a class="btn" href="site/repairs.html" target="_blank" rel="noopener">${ic('tag', 15)}Price list</a></div></section>
    <section class="card pad"><h3>Booking rules</h3><p class="muted-p">Used in checkout, the assistant and the job a booking creates.</p><form id="fWeb" class="fgrid inline-f" novalidate>
      ${fieldHtml({ name: 'pickupFee', label: 'Courier pickup fee', type: 'number', min: 0, step: '10', prefix: cur(), hint: 'Added to the job when a customer chooses pickup.' }, W)}${fieldHtml({ name: 'since', label: 'In business since (year)', ph: 'e.g. 2016', hint: 'Shown in the website footer. Leave blank to hide.' }, W)}
      <div class="fsec span2">Opening hours</div><div class="span2 hours-g">${WEEK_ORDER.map(d => { const h = W.week[d]; return `<div class="hr-row" data-day="${d}"><b>${DAY_L[d]}</b><label class="check"><input type="checkbox" name="open${d}" ${h ? 'checked' : ''}><span>Open</span></label><input class="inp sm" type="time" name="from${d}" value="${h ? h[0] : '10:00'}" ${h ? '' : 'disabled'} aria-label="${DAY_L[d]} opens"><span class="muted">to</span><input class="inp sm" type="time" name="to${d}" value="${h ? h[1] : '21:00'}" ${h ? '' : 'disabled'} aria-label="${DAY_L[d]} closes"></div>`; }).join('')}</div>
      <div class="span2 hint">Website shows: ${hoursRows(W.week).map(r => `<b>${r[0]}</b> ${r[1]}`).join(' · ')}. Booking slots follow these hours.</div>
      <div class="span2 f-actions"><button class="btn primary" type="submit">Save website settings</button></div></form></section>
    ${webContentPanel()}`;
}
function webContentPanel() {
  const C = webContent(), sv = C.show, so = C.socials;
  const tog = (k, l, h) => `<label class="wc-tog"><input type="checkbox" name="show_${k}" ${sv[k] ? 'checked' : ''}><span><b>${l}</b><small>${h}</small></span></label>`;
  return `<section class="card pad"><div class="wc-h"><div><h3>Website content</h3><p class="muted-p">Headline, sections and social links on your homepage. Changes appear on an open website tab instantly.</p></div><a class="btn sm" href="site/index.html" target="_blank" rel="noopener">${ic('eye', 14)}Preview</a></div>
    <form id="fWebC" class="fgrid inline-f" novalidate>
      <div class="fsec span2">Hero</div>
      ${fieldHtml({ name: 'announce', label: 'Announcement pill', span: 2, max: 60 }, C)}
      ${fieldHtml({ name: 'h1a', label: 'Headline, line 1', max: 32 }, C)}${fieldHtml({ name: 'h1b', label: 'Headline, line 2 (accent)', max: 32 }, C)}
      ${fieldHtml({ name: 'lede', label: 'Intro text', type: 'textarea', rows: 2, span: 2, max: 180 }, C)}
      <div class="fsec span2">Homepage sections</div>
      <div class="span2 wc-grid">${tog('track', 'Track a repair', 'Code + last 4 digits lookup')}${tog('reviews', 'Reviews', 'Visible reviews from Reviews')}${tog('guides', 'Repair guides', 'Technician articles')}${tog('faq', 'FAQ', 'Straight answers before booking')}</div>
      <div class="fsec span2">Social links</div>
      ${fieldHtml({ name: 'facebook', label: 'Facebook URL', ph: 'https://facebook.com/yourshop', hint: 'Leave blank to hide the icon.' }, so)}${fieldHtml({ name: 'instagram', label: 'Instagram URL', ph: 'https://instagram.com/yourshop' }, so)}
      ${fieldHtml({ name: 'youtube', label: 'YouTube URL', ph: 'https://youtube.com/@yourshop' }, so)}
      <label class="wc-tog span1"><input type="checkbox" name="whatsapp" ${so.whatsapp ? 'checked' : ''}><span><b>WhatsApp</b><small>Uses the main branch number</small></span></label>
      <div class="span2 f-actions"><button class="btn ghost" type="button" data-wc-reset>Restore defaults</button><button class="btn primary" type="submit">Publish to website</button></div>
    </form></section>`;
}
function bindWebContent(root, redraw) {
  const f = $('#fWebC', root); if (!f) return; const E = f.elements, url = v => !v || /^https?:\/\/\S+\.\S+/.test(v);
  f.addEventListener('submit', e => {
    e.preventDefault(); const v = k => E[k].value.trim();
    if (!v('h1a')) return setErr(f, 'h1a', 'Add a headline');
    for (const k of ['facebook', 'instagram', 'youtube']) if (!url(v(k))) return setErr(f, k, 'Enter a full link starting with https://');
    DB.settings.web.content = { announce: v('announce'), h1a: v('h1a'), h1b: v('h1b'), lede: v('lede'),
      socials: { facebook: v('facebook'), instagram: v('instagram'), youtube: v('youtube'), whatsapp: E.whatsapp.checked },
      show: Object.fromEntries(['track', 'reviews', 'guides', 'faq'].map(k => [k, E['show_' + k].checked])) };
    logAct('Published website content', 'settings'); changed(); redraw(); toast('Published. Your website is updated');
  });
  $('[data-wc-reset]', f).addEventListener('click', async () => { if (!await confirmDialog({ title: 'Restore default content?', msg: 'Headline, sections and social links go back to the original text.', confirm: 'Restore' })) return; DB.settings.web.content = JSON.parse(JSON.stringify(CONTENT_DEFAULTS)); changed(); redraw(); toast('Defaults restored'); });
}
function bindWebsite(root, redraw) {
  bindWebContent(root, redraw);
  const f = $('#fWeb', root); if (!f) return;
  f.addEventListener('change', e => { const m = /^open(\d)$/.exec(e.target.name || ''); if (m) ['from', 'to'].forEach(k => f.elements[k + m[1]].disabled = !e.target.checked); });
  f.addEventListener('submit', e => {
    e.preventDefault(); const week = [0, 1, 2, 3, 4, 5, 6].map(d => f.elements['open' + d].checked ? [f.elements['from' + d].value, f.elements['to' + d].value] : null);
    const bad = week.findIndex(h => h && !(h[0] && h[1] && h[0] < h[1])); if (bad >= 0) return toast(`${DAY_L[bad]}: closing time must be after opening`, { tone: 'err' });
    if (!week.some(Boolean)) return toast('Open at least one day', { tone: 'err' });
    const since = f.elements.since.value.trim(); if (since && !/^(19|20)\d\d$/.test(since)) return setErr(f, 'since', 'Enter a year like 2016');
    Object.assign(DB.settings.web, { pickupFee: Math.max(0, +f.elements.pickupFee.value || 0), since, week }); logAct('Updated website settings', 'settings'); changed(); redraw(); toast('Website settings saved');
  });
}
/* branch contact details shown on the website */
function branchInfoHtml(name) {
  const b = branchInfo(name);
  return `<div class="br-info" data-bi="${esc(name)}">${[['label', 'Public name', 'e.g. Elephant Road'], ['phone', 'Phone', '01XXXXXXXXX'], ['addr', 'Address', 'Street, area, city'], ['near', 'Landmark', 'Opposite …']].map(([k, l, ph]) => `<label><span>${l}</span><input class="inp sm" name="${k}" value="${esc(b[k] || '')}" placeholder="${ph}"></label>`).join('')}</div>`;
}
function bindBranchInfo(root) {
  $$('[data-bi] input', root).forEach(i => i.addEventListener('change', () => { const name = i.closest('[data-bi]').dataset.bi; DB.settings.branchInfo[name] = { ...branchInfo(name), [i.name]: i.value.trim() }; if (i.name === 'phone' && name === DB.settings.branches[0] && i.value.trim()) DB.settings.phone = i.value.trim(); changed(); toast('Branch details saved'); }));
}
