'use strict';
/* =============== EXPENSES =============== */
const CAT_COL = { Rent: '#3B6FD8', Salaries: '#7448D6', Utilities: '#C99700', Internet: '#0E9F9A', Marketing: '#C2367A', 'Tools & equipment': '#E5470D', Transport: '#1E9E61', Other: '#9A9AA3' };
function openExpenseForm(e) {
  const edit = !!e;
  formModal({
    title: edit ? 'Edit expense' : 'Add expense', submit: edit ? 'Save changes' : 'Add expense', values: e || { date: todayS(), category: 'Utilities', method: 'Cash', branch: DB.settings.branches[0] }, fields: [
      { name: 'date', label: 'Date', type: 'date', req: true }, { name: 'category', label: 'Category', type: 'select', options: EXP_CATS }, { name: 'amount', label: 'Amount', type: 'number', min: 0.01, step: '0.01', prefix: cur(), req: true }, { name: 'method', label: 'Paid with', type: 'select', options: PAY_METHODS },
      { name: 'branch', label: 'Branch', type: 'select', options: DB.settings.branches, span: 2 }, { name: 'note', label: 'Note', span: 2, ph: 'e.g. Electricity bill — November' }],
    validate: v => v.date > todayS() ? { date: 'Date is in the future' } : {},
    onSubmit: v => { if (edit) { Object.assign(e, v); toast('Expense updated'); } else { e = { id: uid('e'), ...v, by: USER.id }; DB.expenses.push(e); logAct(`Expense ${money(v.amount)}: ${v.category}`, 'expenses'); toast(`${money(v.amount)} expense added`); } changed(); }
  });
}
async function deleteExpense(e) {
  if (await confirmDialog({ title: 'Delete expense?', msg: `${money(e.amount)} · ${esc(e.category)} on ${fmtDate(e.date)} will be removed from your profit calculations.`, confirm: 'Delete', danger: true })) { const copy = { ...e }; DB.expenses = DB.expenses.filter(x => x.id !== e.id); changed(); toast('Expense deleted', { undo: () => { DB.expenses.push(copy); changed(); } }); }
}
PAGES.expenses = {
  cfg() {
    const m = todayS().slice(0, 7), lm = iso(new Date(todayD().getFullYear(), todayD().getMonth() - 1, 1)).slice(0, 7);
    return {
      id: 'expenses', csvName: 'expenses', searchPh: 'Search expenses…', sort: 'date', dir: 'desc', rows: () => DB.expenses, search: e => `${e.category} ${e.note} ${e.method}`,
      tabs: [{ k: 'all', l: 'All' }, { k: 'month', l: 'This month', fn: e => e.date.startsWith(m) }, { k: 'last', l: 'Last month', fn: e => e.date.startsWith(lm) }],
      filters: [{ k: 'cat', l: 'All categories', opts: () => EXP_CATS, fn: (e, v) => e.category === v }, { k: 'branch', l: 'All branches', opts: () => DB.settings.branches, fn: (e, v) => e.branch === v }],
      cols: [
        { k: 'date', label: 'Date', sort: e => e.date, render: e => fmtDate(e.date), csv: e => e.date }, { k: 'cat', label: 'Category', sort: e => e.category, render: e => `<span class="catdot"><i style="background:${CAT_COL[e.category] || '#9A9AA3'}"></i>${esc(e.category)}</span>`, csv: e => e.category },
        { k: 'note', label: 'Note', hide: 'md', sort: e => e.note, render: e => `<span class="clip">${esc(e.note) || '—'}</span>` }, { k: 'method', label: 'Paid with', hide: 'lg', sort: e => e.method, render: e => esc(e.method) }, { k: 'branch', label: 'Branch', hide: 'lg', sort: e => e.branch, render: e => esc(e.branch) },
        { k: 'amount', label: 'Amount', align: 'right', sort: e => e.amount, render: e => `<b>${money(e.amount)}</b>`, csv: e => e.amount }
      ],
      onRow: id => openExpenseForm(byId(DB.expenses, id)), menu: e => [{ l: 'Edit', i: 'edit', fn: () => openExpenseForm(e) }, { l: 'Delete', i: 'trash', danger: true, fn: () => deleteExpense(e) }],
      emptyIcon: 'wallet', emptyTitle: 'No expenses yet', emptyMsg: 'Record rent, bills and other costs so net profit is accurate.', emptyAction: '<button class="btn primary sm" data-addexp>+ Add expense</button>'
    };
  },
  summary() {
    const d = todayD(), m = todayS().slice(0, 7), lm = iso(new Date(d.getFullYear(), d.getMonth() - 1, 1)).slice(0, 7); const cm = DB.expenses.filter(e => e.date.startsWith(m)), pm = DB.expenses.filter(e => e.date.startsWith(lm));
    const tot = sum(cm, e => e.amount), ptot = sum(pm, e => e.amount); const by = {}; cm.forEach(e => by[e.category] = (by[e.category] || 0) + e.amount); const rows = Object.entries(by).sort((a, b) => b[1] - a[1]);
    return `<div class="kpis k4"><div class="kpi"><div class="kpi-l">This month</div><div class="kpi-v">${moneyW(tot)}</div><div class="kpi-d">${deltaHtml(tot, ptot, true, 'vs last month')}</div></div><div class="kpi"><div class="kpi-l">Last month</div><div class="kpi-v">${moneyW(ptot)}</div></div><div class="kpi"><div class="kpi-l">Top category</div><div class="kpi-v sm-v">${rows[0] ? esc(rows[0][0]) : '—'}</div><div class="kpi-d"><span class="kpi-s">${rows[0] ? money(rows[0][1]) : ''}</span></div></div><div class="kpi"><div class="kpi-l">Entries this month</div><div class="kpi-v">${cm.length}</div></div></div>
    ${rows.length ? (() => { const pby = {}; pm.forEach(e => pby[e.category] = (pby[e.category] || 0) + e.amount);
      const CI = { Rent: 'catRent', Salaries: 'catPay', Utilities: 'catUtil', Internet: 'catNet', Marketing: 'catMkt', 'Tools & equipment': 'catTool', Transport: 'catMove', Other: 'catOther' };
      const col = k => CAT_COL[k] || '#9A9AA3', R = 60, C = 2 * Math.PI * R, gap = rows.length > 1 ? 3 : 0; let off = 0;
      const arcs = rows.map(r => { const len = r[1] / tot * C; const el = `<circle class="exd-a" r="${R}" cx="80" cy="80" fill="none" stroke="${col(r[0])}" stroke-width="14" stroke-linecap="butt" stroke-dasharray="${Math.max(.5, len - gap)} ${C}" stroke-dashoffset="${-off}" transform="rotate(-90 80 80)"><title>${esc(r[0])}: ${money(r[1])}</title></circle>`; off += len; return el; }).join('');
      const diff = tot - ptot, dp = ptot ? (Math.abs(diff) / ptot * 100).toFixed(1) : null;
      const delta = (now, prev) => { if (!prev) return `<span class="exd new">New this month</span>`; const d = Math.round((now - prev) / prev * 100); return d === 0 ? `<span class="exd same">Same as last month</span>` : `<span class="exd ${d > 0 ? 'up' : 'down'}">${ic(d > 0 ? 'trendUp' : 'trendDn', 14, 'tr-ic noduo')}${Math.abs(d)}%<em>vs ${moneyW(prev)}</em></span>`; };
      return `<section class="card ex-cat"><div class="card-h"><div><h3>This Month By Category</h3><p>Where the money went in ${todayD().toLocaleString('en-GB', { month: 'long' })}</p></div><span class="ex-chip">${ic('calendarM', 14)}${todayD().toLocaleString('en-GB', { month: 'short', year: 'numeric' })}</span></div>
        <div class="ex-wrap">
          <div class="ex-sum"><div class="ex-donut"><svg viewBox="0 0 160 160" role="img" aria-label="Spending by category"><circle r="${R}" cx="80" cy="80" fill="none" stroke="#EEF1F6" stroke-width="14"/>${arcs}</svg><div class="ex-mid"><small>Total spent</small><b>${moneyW(tot)}</b></div></div>
            <div class="ex-cmp ${diff > 0 ? 'up' : diff < 0 ? 'down' : ''}">${ptot ? `<b>${diff === 0 ? 'Same' : ic(diff > 0 ? 'trendUp' : 'trendDn', 14, 'tr-ic noduo') + dp + '%'}</b><span>${diff === 0 ? 'as last month' : `${moneyW(Math.abs(diff))} ${diff > 0 ? 'more' : 'less'} than last month`}</span>` : '<span>No spending last month to compare</span>'}</div></div>
          <div class="ex-tiles">${rows.map(r => `<div class="ex-tile" style="--c:${col(r[0])}"><div class="ex-th"><span class="ex-ic">${ic(CI[r[0]] || 'catOther', 18)}</span><span class="ex-nm">${esc(r[0])}</span><span class="ex-sh">${Math.round(r[1] / tot * 100)}%</span></div>
            <b class="ex-amt">${money(r[1])}</b><span class="ex-track"><i style="width:${r[1] / tot * 100}%"></i></span>${delta(r[1], pby[r[0]] || 0)}</div>`).join('')}</div>
        </div></section>`; })() : ''}`;
  },
  render() { return `${pageHeader('Expenses', 'Operating costs that feed net profit.', `<button class="btn primary" data-addexp>${ic('plus', 15)}Add expense</button>`)}<div id="eSum"></div><div id="eView"></div>`; },
  mount(root) { this.root = root; this.c = this.cfg(); $('#eSum', root).innerHTML = this.summary(); $('#eView', root).innerHTML = listHtml(this.c); listMount(this.c); root.addEventListener('click', e => { if (e.target.closest('[data-addexp]')) openExpenseForm(); }); },
  refresh() { $('#eSum', this.root).innerHTML = this.summary(); this.c.redraw(); }, onArg() { }
};

/* =============== WARRANTY =============== */
function warCustomer(w) { return custName(w.custId); }
function openClaim(w) {
  const j = w.jobId && jobOf(w.jobId);
  formModal({
    title: 'File warranty claim', sub: `${esc(w.title)} · ${w.code} · valid until ${fmtDate(w.expires)}`, size: 'md', submit: 'Create claim job', values: { priority: 'high', techId: j ? j.techId || '' : '' }, fields: [
      { name: 'note', label: 'What is the problem?', type: 'textarea', req: true, span: 2, ph: 'Describe what the customer reports' }, { name: 'priority', label: 'Priority', type: 'select', options: Object.entries(PRIORITY).map(([k, v]) => [k, v.l]) }, { name: 'techId', label: 'Technician', type: 'select', options: [['', 'Unassigned'], ...techs().map(u => [u.id, u.name])] },
      { type: 'html', html: `<div class="hint">A zero-charge repair job is created and linked to this warranty. Parts used are costed but not billed.</div>` }],
    onSubmit: v => {
      const nj = createJob({ custId: w.custId, brand: j ? j.brand : 'Product', model: j ? j.model : w.title, imei: j ? j.imei : '', issue: 'Warranty claim: ' + v.note, techId: v.techId || null, branch: j ? j.branch : DB.settings.branches[0], isWarranty: true, warrantyId: w.id, estimate: 0, priority: v.priority });
      nj.labor = 0; w.claims.push({ id: uid('cl'), date: todayS(), note: v.note, jobId: nj.id, status: 'open' }); logAct(`Warranty claim on ${w.code} → ${nj.code}`, 'jobs/' + nj.code); changed(); toast(`Claim filed — job <b>${nj.code}</b> created`); go('jobs/' + nj.code);
    }
  });
}
function openWarrantyDrawer(code) {
  const w0 = DB.warranties.find(w => w.code === code); if (!w0) { toast('Warranty not found', { tone: 'err' }); quietHash('warranty'); return; }
  const W = () => byId(DB.warranties, w0.id);
  const h = drawer({
    width: 480, onClose: () => quietHash('warranty'), title: () => `${W().code} · ${esc(W().title)}`, sub: () => `${pill(WAR_ST[warStatus(W())][0], WAR_ST[warStatus(W())][1])} <span class="muted">${W().kind === 'repair' ? 'Repair warranty' : 'Product warranty'}</span>`,
    render: () => {
      const w = W(), left = diffDays(w.expires, todayS()), total = w.days, used = clamp(total - Math.max(0, left), 0, total), c = custOf(w.custId), j = w.jobId && jobOf(w.jobId);
      return `<div class="tiles"><div><small>Duration</small><b>${w.days}d</b></div><div><small>Started</small><b>${fmtShort(w.start)}</b></div><div><small>Expires</small><b>${fmtShort(w.expires)}</b></div><div class="${left < 0 ? 'bad' : left <= 7 ? 'warn' : ''}"><small>${left < 0 ? 'Expired' : 'Days left'}</small><b>${left < 0 ? Math.abs(left) + 'd ago' : left}</b></div></div>
      <div class="wbar"><i style="width:${total ? used / total * 100 : 0}%"></i></div>
      <section class="dsec"><div class="dsec-h">Coverage</div>${kvList([['Customer', c ? `<a class="lnk" href="#/customers/${c.id}">${esc(c.name)}</a>${c.phone ? ' · ' + esc(c.phone) : ''}` : 'Walk-in customer'], ['Item', esc(w.title)], ['Covers', esc(w.covers)], ['Source', j ? `<a class="lnk" href="#/jobs/${j.code}">Repair ${j.code}</a>` : w.saleId ? `<a class="lnk" href="#/invoices/${(invOf((byId(DB.sales, w.saleId) || {}).invoiceId) || {}).code || ''}">POS sale</a>` : '—'], ['IMEI', j && j.imei ? esc(j.imei) : '—']])}</section>
      <section class="dsec"><div class="dsec-h">Claims (${w.claims.length})</div>${w.claims.length ? w.claims.map(cl => { const cj = jobOf(cl.jobId); return `<a class="lrow" href="#/jobs/${cj ? cj.code : ''}"><span><b>${esc(cl.note)}</b><small>${fmtDate(cl.date)}${cj ? ' · ' + cj.code : ''}</small></span>${pill({ open: 'Open', resolved: 'Resolved', rejected: 'Rejected' }[cl.status], { open: 'violet', resolved: 'green', rejected: 'red' }[cl.status])}</a>`; }).join('') : '<p class="muted">No claims filed against this warranty.</p>'}</section>`;
    },
    actions: () => { const w = W(), s = warStatus(w), a = []; if (isMgr() && !w.voided) { a.push({ label: 'Void', kind: 'ghost danger-t', fn: async () => { if (await confirmDialog({ title: 'Void warranty?', msg: `${w.code} will no longer be claimable.`, confirm: 'Void', danger: true })) { w.voided = true; changed(); toast('Warranty voided'); } } }); a.push({ label: 'Extend 30d', icon: 'clock', fn: () => { w.days += 30; w.expires = addDays(w.expires, 30); logAct(`Extended warranty ${w.code} by 30 days`, 'warranty/' + w.code); changed(); toast('Extended by 30 days'); } }); } if (s === 'active' || s === 'expiring') a.push({ label: 'File claim', kind: 'primary', icon: 'shield', fn: () => openClaim(W()) }); return a; }
  });
  h.el.addEventListener('click', e => { if (e.target.closest('a')) h.close(true); });
}
PAGES.warranty = {
  cfg() {
    const S = w => warStatus(w);
    return {
      id: 'warranty', csvName: 'warranties', searchPh: 'Search warranties…', sort: 'expires', dir: 'asc', rows: () => DB.warranties,
      search: w => `${w.code} ${w.title} ${w.covers} ${custName(w.custId)} ${(custOf(w.custId) || {}).phone || ''} ${(w.jobId && jobOf(w.jobId) || {}).imei || ''}`,
      tabs: [{ k: 'all', l: 'All' }, { k: 'active', l: 'Active', fn: w => S(w) === 'active' }, { k: 'expiring', l: 'Expiring soon', fn: w => S(w) === 'expiring' }, { k: 'claimed', l: 'In claim', fn: w => S(w) === 'claimed' }, { k: 'expired', l: 'Expired', fn: w => S(w) === 'expired' }],
      filters: [{ k: 'kind', l: 'All types', opts: () => [['repair', 'Repair'], ['product', 'Product']], fn: (w, v) => w.kind === v }],
      cols: [
        { k: 'code', label: 'Warranty', sort: w => w.code, render: w => `<span class="mono">${w.code}</span>` }, { k: 'item', label: 'Item & customer', sort: w => w.title, render: w => `<div class="ident"><span class="tile-ic">${ic(w.kind === 'repair' ? 'wrench' : 'package', 15)}</span><div><b>${esc(w.title)}</b><small>${esc(warCustomer(w))}</small></div></div>`, csv: w => w.title + ' / ' + warCustomer(w) },
        { k: 'covers', label: 'Covers', hide: 'lg', render: w => `<span class="clip">${esc(w.covers)}</span>`, sort: w => w.covers }, { k: 'start', label: 'Start', hide: 'md', sort: w => w.start, render: w => fmtShort(w.start), csv: w => w.start },
        { k: 'expires', label: 'Expires', sort: w => w.expires, render: w => { const l = diffDays(w.expires, todayS()); return `${fmtDate(w.expires)}<small class="sub-d ${l < 0 ? '' : l <= 7 ? 'warn-t' : ''}">${l < 0 ? 'expired' : l + 'd left'}</small>`; }, csv: w => w.expires },
        { k: 'status', label: 'Status', sort: w => S(w), render: w => pill(WAR_ST[S(w)][0], WAR_ST[S(w)][1]), csv: w => WAR_ST[S(w)][0] }
      ],
      onRow: id => go('warranty/' + byId(DB.warranties, id).code), menu: w => [{ l: 'View', i: 'eye', fn: () => go('warranty/' + w.code) }, ...(['active', 'expiring'].includes(S(w)) ? [{ l: 'File claim', i: 'shield', fn: () => openClaim(w) }] : [])],
      emptyIcon: 'shield', emptyTitle: 'No warranties yet', emptyMsg: 'Warranties are issued automatically when repairs are delivered or warranty-backed items are sold.'
    };
  },
  kpis() { const c = k => DB.warranties.filter(w => warStatus(w) === k).length; return `<div class="kpis k4"><div class="kpi"><div class="kpi-l">Active</div><div class="kpi-v">${c('active')}</div></div><div class="kpi"><div class="kpi-l">Expiring in 7 days</div><div class="kpi-v ${c('expiring') ? 'warn-t' : ''}">${c('expiring')}</div></div><div class="kpi"><div class="kpi-l">Claims in progress</div><div class="kpi-v">${c('claimed')}</div></div><div class="kpi"><div class="kpi-l">Total claims filed</div><div class="kpi-v">${sum(DB.warranties, w => w.claims.length)}</div></div></div>`; },
  render() { return `${pageHeader('Warranty', 'Track coverage and handle returns without losing the paper trail.')}<div id="wKpis"></div><div id="wView"></div>`; },
  mount(root, arg) { this.root = root; this.c = this.cfg(); $('#wKpis', root).innerHTML = this.kpis(); $('#wView', root).innerHTML = listHtml(this.c); listMount(this.c); if (arg) this.onArg(arg); },
  refresh() { $('#wKpis', this.root).innerHTML = this.kpis(); this.c.redraw(); }, onArg(arg) { arg ? openWarrantyDrawer(arg) : closeDrawer(); }
};
