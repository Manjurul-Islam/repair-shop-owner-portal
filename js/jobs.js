'use strict';
let NJF = null;
const JV = { mode: LS.get('qf:jobsmode', 'list'), q: '', tech: '', branch: '' };
const waLink = (phone, msg) => { let p = String(phone || '').replace(/\D/g, ''); if (p.startsWith('0')) p = '88' + p; return `https://wa.me/${p}?text=${encodeURIComponent(msg)}`; };
const isOpen = j => !['delivered', 'cancelled'].includes(j.status);
const isOverdue = j => isOpen(j) && j.status !== 'ready' && j.due < todayS();
const jobPill = j => pill(JOB_ST[j.status].l, JOB_ST[j.status].tone);
const customerSelectOpts = () => [['', 'Select customer…'], ...[...DB.customers].sort((a, b) => a.name.localeCompare(b.name)).map(c => [c.id, `${c.name}${c.phone ? ' · ' + c.phone : ''}`]), ['__new', '＋ New customer']];

/* ---------- create / edit ---------- */
function openNewJob(pre = {}) {
  const brands = ['Apple', 'Samsung', 'Xiaomi', 'Realme', 'Oppo', 'Vivo', 'Infinix', 'Symphony', 'Walton', 'Huawei', 'Google', 'OnePlus', 'Nokia'];
  const tl = [['', 'Unassigned'], ...techs().map(u => [u.id, u.name])];
  formModal({
    title: 'New repair', sub: 'Log a device at the counter. A job slip can be printed afterwards.', size: 'lg', submit: 'Create repair', values: { custId: pre.custId || '', svc: '', grade: 'compatible', priority: 'normal', techId: USER.role === 'technician' ? USER.id : '', branch: DB.settings.branches[0], due: addDays(todayS(), 3), method: 'Cash', ...pre },
    fields: [
      { type: 'html', html: aiIntakeBar(), span: 2 },
      { section: 'Customer' },
      { name: 'custId', label: 'Customer', type: 'select', options: customerSelectOpts(), req: true, span: 2 },
      { name: 'newName', label: 'Full name', req: false, ph: 'e.g. Rafiq Ahmed' }, { name: 'newPhone', label: 'Phone', type: 'tel', ph: '01XXXXXXXXX' },
      { section: 'Device' },
      { name: 'brand', label: 'Brand', req: true, ph: 'Apple, Samsung…' }, { name: 'model', label: 'Model', req: true, ph: 'iPhone 12' },
      { name: 'imei', label: 'IMEI / serial', ph: 'Optional' }, { name: 'accessories', label: 'Accessories left', ph: 'SIM tray, case…' },
      { name: 'issue', label: 'Reported issue', type: 'textarea', req: true, span: 2, ph: 'What is wrong with the device?' },
      { name: 'svc', label: 'Service', type: 'select', options: svcOpts() }, { name: 'grade', label: 'Part', type: 'select', options: [['compatible', 'Premium compatible'], ['original', 'Original (OEM)']] },
      { section: 'Condition at check-in' }, { type: 'html', html: intakeHtml() + '<div class="err ik-err" role="alert"></div>' },
      { section: 'Job details' },
      { name: 'priority', label: 'Priority', type: 'select', options: Object.entries(PRIORITY).map(([k, v]) => [k, v.l]) }, { name: 'techId', label: 'Technician', type: 'select', options: tl },
      { name: 'branch', label: 'Branch', type: 'select', options: DB.settings.branches }, { name: 'due', label: 'Promised date', type: 'date', req: true },
      { name: 'estimate', label: 'Estimated charge', type: 'number', min: 0, step: '0.01', prefix: cur(), ph: '0.00', hint: 'Labor / service charge. Parts are added later.' }, { name: 'advance', label: 'Advance received', type: 'number', min: 0, step: '0.01', prefix: cur(), ph: '0.00' },
      { name: 'method', label: 'Advance method', type: 'select', options: PAY_METHODS }
    ],
    validate: v => { const e = {}; if (v.custId === '__new' && !v.newName) e.newName = 'Enter the customer name'; if (v.advance && v.estimate && v.advance > v.estimate) e.advance = 'More than the estimate'; const f = NJF, ie = f ? intakeErr(f) : ''; if (f) $('.ik-err', f).textContent = ie; if (ie) { e._ik = ie; if (!Object.keys(e).some(k => k !== '_ik')) $('.ik', f).scrollIntoView({ block: 'center', behavior: 'smooth' }); } return e; },
    onMount: (h, f) => {
      bindIntake(f); NJF = f; aiBindIntake(f);
      const dl = document.createElement('datalist'); dl.id = 'brandList'; dl.innerHTML = brands.map(b => `<option value="${b}">`).join(''); f.appendChild(dl); f.elements.brand.setAttribute('list', 'brandList');
      bindSvcPrice(f);
      const tog = () => { const on = f.elements.custId.value === '__new'; ['newName', 'newPhone'].forEach(n => $(`[data-f=${n}]`, f).style.display = on ? '' : 'none'); }; f.elements.custId.addEventListener('change', () => { tog(); if (f.elements.custId.value === '__new') f.elements.newName.focus(); }); tog();
    },
    onSubmit: v => {
      const j = createJob({ ...v, svcIds: v.svc ? [v.svc] : [], grade: v.svc && svcCfg(v.svc) && svcCfg(v.svc).graded ? v.grade : '', date: todayS() }); if (NJF) { j.intake = readIntake(NJF); logJob(j, 'Condition at check-in recorded'); } changed(); toast(`Repair <b>${j.code}</b> created`);
      go('jobs/' + j.code); return true;
    }
  });
}
function openEditJob(j) {
  formModal({
    title: `Edit ${j.code}`, size: 'lg', values: { ...j, svc: jobSvcIds(j)[0] || '' }, fields: [
      { name: 'brand', label: 'Brand', req: true }, { name: 'model', label: 'Model', req: true }, { name: 'imei', label: 'IMEI / serial' }, { name: 'accessories', label: 'Accessories left' },
      { name: 'issue', label: 'Reported issue', type: 'textarea', req: true, span: 2 }, { name: 'branch', label: 'Branch', type: 'select', options: DB.settings.branches }, { name: 'estimate', label: 'Customer estimate', type: 'number', min: 0, step: '0.01', prefix: cur() },
      { name: 'svc', label: 'Service', type: 'select', options: svcOpts(), hint: 'Sets the warranty issued at delivery.' }
    ],
    onSubmit: v => { Object.assign(j, { brand: v.brand, model: v.model, imei: v.imei, accessories: v.accessories, issue: v.issue, branch: v.branch, estimate: v.estimate || 0, svcIds: v.svc ? [v.svc] : (j.online ? j.svcIds : []) }); logJob(j, 'Job details edited'); changed(); toast('Job updated'); }
  });
}
function openCharges(j) {
  formModal({
    title: 'Labor & discount', sub: j.code, size: 'sm', values: { labor: j.labor, discount: j.discount }, fields: [
      { name: 'labor', label: 'Labor / service charge', type: 'number', min: 0, step: '0.01', prefix: cur(), req: true, span: 2, readonly: j.isWarranty }, { name: 'discount', label: 'Discount', type: 'number', min: 0, step: '0.01', prefix: cur(), span: 2 }],
    validate: v => v.discount > v.labor + sum(j.parts, p => p.qty * p.price) ? { discount: 'Larger than the bill' } : {},
    onSubmit: v => { j.labor = v.labor || 0; j.discount = v.discount || 0; logJob(j, `Charges updated: labor ${money(j.labor)}${j.discount ? `, discount ${money(j.discount)}` : ''}`); changed(); toast('Charges updated'); }
  });
}
function openAddPart(j) {
  const avail = DB.items;
  formModal({
    title: 'Add part to repair', sub: `${j.code} · stock is deducted immediately`, size: 'md', submit: 'Add part', values: { qty: 1 }, fields: [
      { type: 'html', html: `<label>Find part</label><input class="inp" id="pf" type="search" placeholder="Search parts…" autocomplete="off">` },
      { name: 'itemId', label: 'Part', type: 'select', options: [['', 'Choose a part…'], ...avail.map(i => [i.id, `${i.name} (${i.stock} in stock, ${money(i.price)})`])], req: true, span: 2 },
      { name: 'qty', label: 'Quantity', type: 'number', min: 1, step: '1', req: true }, { type: 'html', html: j.isWarranty ? `<div class="hint">Warranty job. Parts are billed at ${money(0)} but their cost is tracked.</div>` : '' }],
    onMount: (h, f) => { const s = f.elements.itemId; $('#pf', f).addEventListener('input', e => { const q = e.target.value.toLowerCase(); [...s.options].forEach((o, i) => { if (i) o.hidden = !!q && !o.text.toLowerCase().includes(q); }); const first = [...s.options].find((o, i) => i && !o.hidden); if (q && first) s.value = first.value; }); },
    validate: v => { const it = itemOf(v.itemId); return it && it.stock < v.qty ? { qty: `Only ${it.stock} in stock` } : {}; },
    onSubmit: v => { const err = addJobPart(j, itemOf(v.itemId), v.qty); if (err) { toast(err, { tone: 'err' }); return false; } changed(); toast('Part added'); }
  });
}
function openRecordPayment({ job, invoice }) {
  const due = invoice ? invBalance(invoice) : jobTotals(job).due; const tot = invoice ? invoice.amount : jobTotals(job).total;
  formModal({
    title: invoice ? `Record payment · ${invoice.code}` : `Record payment · ${job.code}`, sub: invoice ? `Balance due ${money(due)}` : 'Advance / partial payment', size: 'sm', submit: 'Record payment', values: { amount: due > 0 ? due : '', method: 'Cash' }, fields: [
      { name: 'amount', label: 'Amount received', type: 'number', min: 0.01, step: '0.01', prefix: cur(), req: true, span: 2 }, { name: 'method', label: 'Method', type: 'select', options: PAY_METHODS, span: 2 }, { name: 'note', label: 'Note', span: 2, ph: 'Optional' }],
    validate: v => invoice && v.amount > due + 0.005 ? { amount: `Can't exceed balance ${money(due)}` } : {},
    onSubmit: v => { addPayment({ amount: v.amount, method: v.method, invoiceId: invoice ? invoice.id : null, jobId: job ? job.id : (invoice && invoice.jobId) || null, note: v.note || 'Payment received', branch: (job || invoice).branch }); if (job) logJob(job, `Payment of ${money(v.amount)} received (${v.method})`); else if (invoice && invoice.jobId) { const jj = jobOf(invoice.jobId); jj && logJob(jj, `Payment of ${money(v.amount)} received (${v.method})`); } logAct(`Payment ${money(v.amount)} ${invoice ? 'on ' + invoice.code : 'on ' + job.code}`, invoice ? 'invoices/' + invoice.code : 'jobs/' + job.code); changed(); toast(`${money(v.amount)} recorded`); }
  });
}
function openDeliver(j) {
  const t = jobTotals(j);
  formModal({
    title: `Deliver ${j.code}`, sub: `${esc(j.brand)} ${esc(j.model)} · ${esc(custName(j.custId))}`, size: 'md', submit: 'Deliver & create invoice', values: { pay: t.due, method: 'Cash', warranty: jobWarrantyDays(j), print: true }, fields: [
      { type: 'html', html: `<div class="sumbox"><div><span>Parts</span><b>${money(t.partsT)}</b></div><div><span>Labor</span><b>${money(t.labor)}</b></div>${t.discount ? `<div><span>Discount</span><b>−${money(t.discount)}</b></div>` : ''}<div class="tot"><span>Total</span><b>${money(t.total)}</b></div><div><span>Already paid</span><b>${money(t.paid)}</b></div><div class="due"><span>Balance due</span><b>${money(t.due)}</b></div></div>` },
      { name: 'pay', label: 'Collect now', type: 'number', min: 0, step: '0.01', prefix: cur(), hint: t.due > 0 ? 'Leave less than the balance to keep it as due on the invoice.' : 'Fully paid already.' }, { name: 'method', label: 'Payment method', type: 'select', options: PAY_METHODS },
      { name: 'warranty', label: 'Warranty (days)', type: 'number', min: 0, step: '1', hint: j.isWarranty ? 'Warranty re-repairs do not issue new warranty' : warrantySource(j) }, { name: 'print', label: 'Open invoice after delivery', type: 'checkbox', span: 2 }],
    validate: v => (v.pay || 0) > t.due + 0.005 ? { pay: `Can't exceed balance ${money(t.due)}` } : {},
    onSubmit: v => { const inv = deliverJob(j, { pay: v.pay || 0, method: v.method, warrantyDays: j.isWarranty ? 0 : (v.warranty || 0) }); changed(); toast(`${j.code} delivered · invoice ${inv.code}`); if (v.print) openInvoice(inv.id); }
  });
}
async function openCancelJob(j) {
  const adv = jobTotals(j).paid;
  formModal({
    title: `Cancel ${j.code}?`, sub: 'Parts are returned to stock. This cannot be undone.', size: 'sm', submit: 'Cancel job', values: { reason: 'Customer declined quote', refund: true }, fields: [
      { name: 'reason', label: 'Reason', type: 'select', options: ['Customer declined quote', 'Not repairable', 'Customer unreachable', 'Duplicate entry', 'Other'], span: 2 }, ...(adv > 0 ? [{ name: 'refund', label: `Refund advance of ${money(adv)}`, type: 'checkbox', span: 2 }] : [])],
    onSubmit: v => { if (j.quote && j.quote.state === 'pending') Object.assign(j.quote, { state: 'declined', at: Date.now(), via: 'recorded by staff' }); cancelJob(j, v.reason, v.refund); changed(); toast(`${j.code} cancelled`); }
  });
}
async function moveJob(j, st) {
  if (j.status === st) return; if (j.status === 'delivered') return toast('Delivered jobs are closed. Use a warranty claim for returns.', { tone: 'err' });
  if (j.status === 'cancelled' && st !== 'received') return;
  if (st === 'quote') return openSendQuote(j);
  if (j.status === 'quote' && j.quote && j.quote.state === 'pending' && st !== 'cancelled') {
    if (!await confirmDialog({ title: 'Record customer approval?', msg: `The ${money(j.quote.amount)} quote is still waiting for an answer. Continue only if the customer approved it by phone or in person.`, confirm: 'Customer approved' })) return;
    answerQuote(j, true, 'recorded by ' + (USER ? USER.name : 'staff')); if (st !== 'repairing') setJobStatus(j, st); changed(); toast(`${j.code} approved · ${JOB_ST[j.status].l}`); return;
  }
  if (needsApproval(j) && ['waiting_parts', 'repairing', 'ready'].includes(st)) {
    const t = jobTotals(j);
    if (await confirmDialog({ title: 'Price is above the booking', msg: `${j.code} now totals <b>${money(t.total)}</b>, but the customer booked online at <b>${money(j.estimate)}</b>. The website promises we ask before any extra work.`, confirm: 'Send quote for approval' })) return openSendQuote(j);
    return;
  }
  if (st === 'delivered') return openDeliver(j); if (st === 'cancelled') return openCancelJob(j);
  const old = j.status; setJobStatus(j, st); changed();
  toast(`${j.code} → ${JOB_ST[st].l}`, { undo: () => { j.status = old; j.timeline.pop(); changed(); } });
}
function printSlip(j) {
  const c = custOf(j.custId) || {}, t = jobTotals(j), S = DB.settings;
  printDoc(`<div class="slip"><div class="top"><div><div class="brand">${esc(S.shop)}</div><div class="muted sm">${esc(S.address)}<br>${esc(S.phone)}</div></div><div style="text-align:right"><div class="badge">Job slip</div><h3 style="margin-top:6px">${j.code}</h3><div class="muted sm">${fmtDate(j.createdAt)}</div></div></div>
  <table><tr><td class="muted">Bag tag</td><td class="r"><b>#${esc(j.tag || '')}</b></td></tr><tr><td class="muted">Customer</td><td class="r"><b>${esc(c.name || 'Walk-in')}</b><br>${esc(c.phone || '')}</td></tr><tr><td class="muted">Device</td><td class="r">${esc(j.brand)} ${esc(j.model)}${j.imei ? `<br><span class="muted sm">IMEI ${esc(j.imei)}</span>` : ''}</td></tr><tr><td class="muted">Issue</td><td class="r">${esc(j.issue)}</td></tr>${j.accessories ? `<tr><td class="muted">Accessories</td><td class="r">${esc(j.accessories)}</td></tr>` : ''}${j.intake ? `<tr><td class="muted">Condition</td><td class="r">${esc(powerText(j.intake))}${condText(j.intake) ? '<br>' + esc(condText(j.intake)) : ''}</td></tr><tr><td class="muted">Screen lock</td><td class="r">${esc(lockText(j.intake))}${j.intake.pass ? ' (given to staff)' : ''}</td></tr>` : ''}<tr><td class="muted">Promised</td><td class="r">${fmtDate(j.due)}</td></tr><tr><td class="muted">Estimate</td><td class="r">${money(t.total)}</td></tr><tr><td class="muted">Advance paid</td><td class="r">${money(t.paid)}</td></tr></table>
  <div class="foot">Please bring this slip when collecting your device. Devices not collected within 30 days of notification may incur storage charges. ${esc(S.footer)}</div>${j.intake ? `<div class="sig"><div><span></span>Customer signature: condition confirmed</div><div><span></span>Received by</div></div>` : ''}</div>`, 'Job slip ' + j.code);
}

/* ---------- drawer ---------- */
function openJobDrawer(code) {
  const j0 = DB.jobs.find(j => j.code === code); if (!j0) { toast('Job not found', { tone: 'err' }); quietHash('jobs'); return; }
  const J = () => jobOf(j0.id);
  const h = drawer({
    width: 520, onClose: () => quietHash('jobs'),
    title: () => `${esc(J().code)}${J().isWarranty ? ' <span class="mini-tag">Warranty claim</span>' : ''}`, sub: () => `${jobPill(J())} ${pill(PRIORITY[J().priority].l, PRIORITY[J().priority].tone, false)}`,
    render: () => {
      const j = J(), c = custOf(j.custId) || { name: 'Walk-in customer' }, t = jobTotals(j), edit = isOpen(j), inv = j.invoiceId && invOf(j.invoiceId);
      const idx = JOB_FLOW.indexOf(j.status);
      const steps = j.status === 'cancelled' ? `<div class="banner red">${ic('x', 15)}This job was cancelled.<button class="lnk" data-a="reopen">Reopen</button></div>` : `<div class="stepper">${JOB_FLOW.map((s, i) => `<button class="step ${i < idx ? 'done' : i === idx ? 'cur' : ''}" data-step="${s}" ${j.status === 'delivered' ? 'disabled' : ''}><i>${i < idx ? ic('check', 11) : i + 1}</i><span>${JOB_ST[s].l.replace(' for pickup', '').replace('Waiting for parts', 'Parts').replace('Awaiting approval', 'Quote')}</span></button>`).join('')}</div>`;
      const partsRows = j.parts.map(p => `<tr><td>${esc(p.name)}</td><td class="r">${p.qty}</td><td class="r">${money(p.price)}</td><td class="r">${money(p.qty * p.price)}</td>${edit ? `<td class="r"><button class="icon-btn sm" data-a="rmpart" data-id="${p.id}" aria-label="Remove part">${ic('x', 13)}</button></td>` : ''}</tr>`).join('');
      const pays = (j.invoiceId ? DB.payments.filter(p => p.invoiceId === j.invoiceId) : DB.payments.filter(p => p.jobId === j.id)).sort((a, b) => a.ts - b.ts);
      return `${steps}${jobReadyHtml(j)}${jobQuoteHtml(j)}
      <div class="tiles"><div><small>Total</small><b>${money(t.total)}</b></div><div><small>Paid</small><b>${money(t.paid)}</b></div><div class="${t.due > 0 ? 'warn' : ''}"><small>Balance due</small><b>${money(t.due)}</b></div><div class="${isOverdue(j) ? 'bad' : ''}"><small>Promised</small><b>${fmtShort(j.due)}</b></div></div>
      <section class="dsec"><div class="dsec-h">Customer</div><div class="cust-row"><a class="cust-l" href="#/customers/${c.id || ''}">${avatar(c.name, 36)}<span><b>${esc(c.name)}</b><small>${esc(c.phone || 'No phone')}</small></span></a>${c.phone ? `<div class="cbtns"><a class="btn sm" href="tel:${esc(c.phone)}">${ic('phone', 13)}Call</a><a class="btn sm" target="_blank" rel="noopener" href="${waLink(c.phone, `Hi ${c.name.split(' ')[0]}, your ${j.brand} ${j.model} (${j.code}) ${j.status === 'ready' ? 'is ready for pickup' : 'repair update: ' + JOB_ST[j.status].l} at ${DB.settings.shop}.${t.due > 0 ? ' Balance due: ' + money(t.due) : ''}`)}">WhatsApp</a></div>` : ''}</div></section>
      ${aiJobHtml(j)}${jobWebHtml(j)}${jobReviewHtml(j)}${jobIntakeHtml(j)}
      <section class="dsec"><div class="dsec-h">Device & job ${edit ? `<button class="lnk" data-a="edit">${ic('edit', 12)}Edit</button>` : ''}</div>${kvList([['Device', `${esc(j.brand)} ${esc(j.model)}`], ['Bag tag', `<span class="mono">#${esc(j.tag || '—')}</span>`], ['Service', jobSvcIds(j).map(id => svcCfg(id) ? esc(svcCfg(id).name) : '').filter(Boolean).join(', ') || '<span class="muted">Not linked</span>'], ['IMEI / serial', esc(j.imei) || '—'], ['Issue', esc(j.issue)], ['Accessories', esc(j.accessories) || '—'], ['Branch', esc(j.branch)], ['Received', fmtDate(j.createdAt)]])}
      <div class="inl"><label>Technician<select class="inp sm" data-jf="techId" ${edit ? '' : 'disabled'}><option value="">Unassigned</option>${opts(techs().map(u => [u.id, u.name]), j.techId)}</select></label><label>Priority<select class="inp sm" data-jf="priority" ${edit ? '' : 'disabled'}>${opts(Object.entries(PRIORITY).map(([k, v]) => [k, v.l]), j.priority)}</select></label><label>Promised date<input class="inp sm" type="date" data-jf="due" value="${j.due}" ${edit ? '' : 'disabled'}></label></div></section>
      <section class="dsec"><div class="dsec-h">Billing ${edit ? `<button class="lnk" data-a="charges">${ic('edit', 12)}Labor & discount</button>` : ''}</div>
        <table class="mini-t"><thead><tr><th>Item</th><th class="r">Qty</th><th class="r">Price</th><th class="r">Total</th>${edit ? '<th></th>' : ''}</tr></thead><tbody>${partsRows || `<tr><td colspan="5" class="muted">No parts used yet</td></tr>`}<tr><td colspan="3">Labor / service${j.isWarranty ? ' (warranty, no charge)' : ''}</td><td class="r">${money(t.labor)}</td>${edit ? '<td></td>' : ''}</tr>${t.discount ? `<tr><td colspan="3">Discount</td><td class="r">−${money(t.discount)}</td>${edit ? '<td></td>' : ''}</tr>` : ''}<tr class="grand"><td colspan="3">Total</td><td class="r">${money(t.total)}</td>${edit ? '<td></td>' : ''}</tr></tbody></table>
        ${edit ? `<button class="btn sm" data-a="addpart">${ic('plus', 13)}Add part</button>` : ''}</section>
      <section class="dsec"><div class="dsec-h">Payments ${j.status !== 'cancelled' && t.due > 0 ? `<button class="lnk" data-a="pay">${ic('plus', 12)}Record payment</button>` : ''}</div>${pays.length ? pays.map(p => `<div class="prow"><span>${fmtShort(p.date)} · ${esc(p.method)}<small>${esc(p.note)}</small></span><b class="${p.amount < 0 ? 'neg' : ''}">${money(p.amount)}</b></div>`).join('') : '<p class="muted">No payments recorded.</p>'}${inv ? `<button class="btn sm" data-a="invoice">${ic('file', 13)}View invoice ${inv.code}</button>` : ''}</section>
      <section class="dsec"><div class="dsec-h">Internal notes</div><textarea class="inp" rows="3" data-jf="notes" placeholder="Diagnosis findings, customer requests…">${esc(j.notes)}</textarea></section>
      <section class="dsec"><div class="dsec-h">Timeline</div>${timelineHtml([...j.timeline].reverse().map(e => ({ text: e.text, meta: fmtTs(e.ts) + (e.by && userOf(e.by) ? ' · ' + esc(userOf(e.by).name) : '') })))}</section>
`;
    },
    actions: () => {
      const j = J(), a = [{ label: 'Print slip', icon: 'printer', fn: () => printSlip(J()) }];
      if (j.status === 'delivered') { a.push({ label: 'Warranty', icon: 'shield', fn: () => { const w = DB.warranties.find(w => w.jobId === j.id); w ? go('warranty/' + w.code) : toast('No warranty was issued for this job') } }); }
      else if (j.status === 'cancelled') { }
      else if (j.status === 'quote' && j.quote && j.quote.state === 'pending') { a.push({ label: 'Customer declined', kind: 'ghost danger-t', fn: () => quoteAnswer(J(), false) }); a.push({ label: 'Customer approved', kind: 'primary', icon: 'check', fn: () => quoteAnswer(J(), true) }); }
      else { a.push({ label: 'Cancel job', kind: 'ghost danger-t', fn: () => openCancelJob(J()) }); const nx = JOB_FLOW[JOB_FLOW.indexOf(j.status) + 1]; if (nx === 'delivered') a.push({ label: 'Deliver & collect', kind: 'primary', icon: 'check', fn: () => openDeliver(J()) }); else if (nx === 'quote') a.push({ label: 'Send quote', kind: 'primary', icon: 'arrow', fn: () => openSendQuote(J()) }); else a.push({ label: `Move to ${JOB_ST[nx].l}`, kind: 'primary', icon: 'arrow', fn: () => moveJob(J(), nx) }); }
      return a;
    }
  });
  h.el.addEventListener('click', e => {
    const j = J(); const s = e.target.closest('[data-step]'); if (s) return moveJob(j, s.dataset.step);
    const b = e.target.closest('[data-a]'); if (!b) return; const a = b.dataset.a;
    if (a === 'ai-msg') return aiMessage(j); if (a === 'ai-diag') return aiDiagnose(j); if (a === 'ai-reply') { const f = (DB.feedback || []).find(x => x.jobId === j.id); return f && aiReview(f); }
    if (a === 'intake') openIntake(j); if (a === 'remind') logReminder(j); if (a === 'pw') { const s = $('.ik-pw', h.el); const on = s.textContent === '••••'; s.textContent = on ? s.dataset.pw : '••••'; b.textContent = on ? 'Hide' : 'Show'; }
    if (a === 'edit') openEditJob(j); if (a === 'charges') openCharges(j); if (a === 'addpart') openAddPart(j); if (a === 'rmpart') { removeJobPart(j, b.dataset.id); changed(); }
    if (a === 'pay') openRecordPayment(j.invoiceId ? { invoice: invOf(j.invoiceId) } : { job: j }); if (a === 'invoice') openInvoice(j.invoiceId); if (a === 'q-send') openSendQuote(j); if (a === 'q-yes') quoteAnswer(j, true); if (a === 'q-no') quoteAnswer(j, false); if (a === 'fb-hide') { const f = DB.feedback.find(x => x.jobId === j.id); if (f) { f.hidden = !f.hidden; changed(); toast(f.hidden ? 'Review hidden from the website' : 'Review shown on the website'); } } if (a === 'reopen') { setJobStatus(j, 'received'); changed(); }
  });
  h.el.addEventListener('change', e => {
    const f = e.target.closest('[data-jf]'); if (!f) return; const j = J(), k = f.dataset.jf; if (k === 'notes') { j.notes = f.value; save(); return; }
    if (k === 'due' && !f.value) { f.value = j.due; return; }
    j[k] = f.value || null; if (k === 'techId') logJob(j, `Assigned to ${userName(j.techId)}`); if (k === 'priority') logJob(j, `Priority set to ${PRIORITY[j.priority].l}`); if (k === 'due') logJob(j, `Promised date changed to ${fmtDate(j.due)}`);
    changed(); toast('Saved');
  });
  return h;
}

/* ---------- board ---------- */
function jobCard(j) {
  const od = isOverdue(j); return `<div class="kcard ${od ? 'od' : ''}" draggable="true" data-id="${j.id}" data-code="${j.code}"><div class="kc-t"><b>${j.code}</b><span class="kc-m">${j.priority !== 'normal' ? `<span class="kc-p ${j.priority}">${PRIORITY[j.priority].l}</span>` : ''}${j.isWarranty ? `<span class="kc-g" title="Warranty repair">${ic('shield', 13, 'noduo')}</span>` : ''}${j.online ? `<span class="kc-g" title="Booked on the website">${ic('eye', 13, 'noduo')}</span>` : ''}</span></div><div class="kc-d">${esc(j.brand)} ${esc(j.model)}</div><div class="kc-i">${esc(j.issue)}</div><div class="kc-f"><span class="kc-c">${esc(custName(j.custId))}</span><span class="kc-due ${od ? 'bad' : ''}" title="Due ${fmtDate(j.due)}">${od ? `${diffDays(todayS(), j.due)}d late` : j.due === todayS() ? 'Due today' : fmtShort(j.due)}</span>${j.techId ? avatar(userName(j.techId), 22) : ''}</div></div>`;
}
function drawBoard() {
  const root = $('#jobsView'); const q = JV.q.toLowerCase();
  let jobs = DB.jobs.filter(j => (!JV.tech || j.techId === JV.tech) && (!JV.branch || j.branch === JV.branch) && (!q || (j.code + ' ' + j.brand + ' ' + j.model + ' ' + j.issue + ' ' + custName(j.custId) + ' ' + j.imei).toLowerCase().includes(q)));
  const cols = ['received', 'diagnosing', 'quote', 'waiting_parts', 'repairing', 'ready', 'delivered']; const COL = { received: '#3B6FD8', diagnosing: '#275FCE', quote: '#C99700', waiting_parts: '#C99700', repairing: '#275FCE', ready: '#1E9E61', delivered: '#9A9AA3' };
  $('.board', root).innerHTML = cols.map(s => { let js = jobs.filter(j => j.status === s); if (s === 'delivered') js = js.filter(j => j.deliveredAt && diffDays(todayS(), j.deliveredAt) <= 14); js.sort((a, b) => a.due.localeCompare(b.due)); return `<div class="bcol" data-col="${s}"><div class="bcol-h"><i style="background:${COL[s]}"></i><b>${JOB_ST[s].l}</b><span class="cnt">${js.length}</span>${s === 'delivered' ? '<small>last 14 days</small>' : ''}</div><div class="bcol-b">${js.map(jobCard).join('') || '<div class="bempty">Drop here</div>'}</div></div>`; }).join('');
}
function bindBoard() {
  const root = $('#jobsView'); const board = $('.board', root); let dragId = null;
  board.addEventListener('dragstart', e => { const c = e.target.closest('.kcard'); if (!c) return; dragId = c.dataset.id; c.classList.add('drag'); e.dataTransfer.effectAllowed = 'move'; e.dataTransfer.setData('text/plain', dragId); });
  board.addEventListener('dragend', e => { dragId = null; $$('.kcard.drag,.bcol.over', board).forEach(x => x.classList.remove('drag', 'over')); });
  board.addEventListener('dragover', e => { const col = e.target.closest('.bcol'); if (!col || !dragId) return; e.preventDefault(); $$('.bcol.over', board).forEach(x => x !== col && x.classList.remove('over')); col.classList.add('over'); });
  board.addEventListener('drop', e => { const col = e.target.closest('.bcol'); if (!col || !dragId) return; e.preventDefault(); col.classList.remove('over'); const j = jobOf(dragId); dragId = null; if (j) moveJob(j, col.dataset.col); });
  board.addEventListener('click', e => { const c = e.target.closest('.kcard'); if (c) go('jobs/' + c.dataset.code); });
}

PAGES.jobs = {
  cfg() {
    return {
      id: 'jobs', csvName: 'jobs', searchPh: 'Search jobs…', sort: 'due', dir: 'asc',
      rows: () => DB.jobs, search: j => `${j.code} ${j.brand} ${j.model} ${j.issue} ${j.imei} ${custName(j.custId)} ${custOf(j.custId) ? custOf(j.custId).phone : ''}`,
      tabs: [{ k: 'open', l: 'Open', fn: isOpen }, ...['received', 'diagnosing', 'quote', 'waiting_parts', 'repairing', 'ready'].map(s => ({ k: s, l: JOB_ST[s].l.replace('Waiting for parts', 'Waiting parts').replace(' for pickup', '').replace('Awaiting approval', 'Approval'), fn: j => j.status === s })), { k: 'web', l: 'Online', fn: j => !!j.online && isOpen(j) }, { k: 'overdue', l: 'Overdue', fn: isOverdue }, { k: 'uncollected', l: 'Not collected', fn: isUncollected }, { k: 'delivered', l: 'Delivered', fn: j => j.status === 'delivered' }, { k: 'cancelled', l: 'Cancelled', fn: j => j.status === 'cancelled' }, { k: 'all', l: 'All' }],
      filters: [{ k: 'tech', l: 'All technicians', opts: () => techs().map(u => [u.id, u.name]), fn: (j, v) => j.techId === v }, { k: 'prio', l: 'Any priority', opts: () => Object.entries(PRIORITY).map(([k, v]) => [k, v.l]), fn: (j, v) => j.priority === v }, { k: 'branch', l: 'All branches', opts: () => DB.settings.branches, fn: (j, v) => j.branch === v }, { k: 'src', l: 'Any source', opts: () => [['web', 'Website'], ['counter', 'Counter']], fn: (j, v) => v === 'web' ? !!j.online : !j.online }],
      cols: [
        { k: 'code', label: 'Job', sort: j => +j.code.slice(3), render: j => `<span class="mono">${j.code}</span>${j.isWarranty ? ' <span class="mini-tag">W</span>' : ''}${j.online ? ' <span class="mini-tag web">Web</span>' : ''}`, csv: j => j.code },
        { k: 'cust', label: 'Customer & device', sort: j => custName(j.custId).toLowerCase(), render: j => `<div class="ident">${avatar(custName(j.custId), 30)}<div><b>${esc(custName(j.custId))}</b><small>${esc(j.brand)} ${esc(j.model)}</small></div></div>`, csv: j => custName(j.custId) + ' / ' + j.brand + ' ' + j.model },
        { k: 'issue', label: 'Issue', hide: 'md', sort: j => j.issue, render: j => `<span class="clip">${esc(j.issue)}</span>` },
        { k: 'tech', label: 'Technician', hide: 'lg', sort: j => userName(j.techId), render: j => j.techId ? `<span class="who">${avatar(userName(j.techId), 22)}${esc(userName(j.techId).split(' ')[0])}</span>` : '<span class="muted">Unassigned</span>', csv: j => userName(j.techId) },
        { k: 'prio', label: 'Priority', hide: 'md', sort: j => ['normal', 'high', 'urgent'].indexOf(j.priority), render: j => pill(PRIORITY[j.priority].l, PRIORITY[j.priority].tone, false), csv: j => j.priority },
        { k: 'status', label: 'Status', sort: j => JOB_FLOW.indexOf(j.status), render: jobPill, csv: j => JOB_ST[j.status].l },
        { k: 'due', label: 'Promised', sort: j => j.due, render: j => j.status === 'ready' ? `<span class="${isUncollected(j) ? 'warn-t' : 'muted'}">Ready ${daysWaiting(j)}d</span>` : `<span class="${isOverdue(j) ? 'bad-t' : ''}">${fmtShort(j.due)}</span>`, csv: j => j.due },
        { k: 'total', label: 'Total', align: 'right', sort: j => jobTotals(j).total, render: j => money(jobTotals(j).total), csv: j => jobTotals(j).total }
      ],
      rowCls: j => isOverdue(j) ? 'row-od' : '', onRow: id => { const j = jobOf(id); go('jobs/' + j.code); },
      menu: j => [{ l: 'Open job', i: 'eye', fn: () => go('jobs/' + j.code) }, ...(isOpen(j) ? [{ l: 'Print slip', i: 'printer', fn: () => printSlip(j) }, '-', ...JOB_FLOW.filter(s => s !== j.status && s !== 'received').map(s => ({ l: `Move to ${JOB_ST[s].l}`, i: 'arrow', fn: () => moveJob(j, s) })), '-', { l: 'Cancel job', i: 'x', danger: true, fn: () => openCancelJob(j) }] : [{ l: 'Print slip', i: 'printer', fn: () => printSlip(j) }])],
      emptyIcon: 'wrench', emptyTitle: 'No repair jobs yet', emptyMsg: 'Log the first device that comes in for repair.', emptyAction: '<button class="btn primary sm" data-newjob2>+ New Repair</button>'
    };
  },
  render() { return `${pageHeader('Jobs', 'Every repair from intake to delivery.', `${segmented('jmode', [['list', 'List', 'list'], ['board', 'Board', 'kanban']], JV.mode)}<button class="btn primary" data-newjob2>${ic('plus', 15)}New Repair</button>`)}<div id="jobsView"></div>`; },
  mount(root, arg) {
    this.root = root; this.draw();
    root.addEventListener('click', e => {
      if (e.target.closest('[data-newjob2]')) return openNewJob();
      const s = e.target.closest('[data-seg=jmode] button'); if (s) { JV.mode = s.dataset.v; LS.set('qf:jobsmode', JV.mode); $$('[data-seg=jmode] button', root).forEach(b => b.classList.toggle('on', b === s)); this.draw(); }
    });
    if (arg) this.onArg(arg);
  },
  draw() {
    const v = $('#jobsView', this.root);
    if (JV.mode === 'list') { this.c = this.cfg(); v.innerHTML = listHtml(this.c); listMount(this.c); }
    else { v.innerHTML = `<div class="lv-bar bboard"><label class="search">${ic('search', 15)}<input type="search" placeholder="Search board…" value="${esc(JV.q)}"></label><select class="inp sm" id="bTech"><option value="">All technicians</option>${opts(techs().map(u => [u.id, u.name]), JV.tech)}</select><select class="inp sm" id="bBranch"><option value="">All branches</option>${opts(DB.settings.branches, JV.branch)}</select><span class="grow"></span></div><div class="board"></div>`; drawBoard(); bindBoard(); $('.search input', v).oninput = debounce(e => { JV.q = e.target.value; drawBoard(); }); $('#bTech', v).onchange = e => { JV.tech = e.target.value; drawBoard(); }; $('#bBranch', v).onchange = e => { JV.branch = e.target.value; drawBoard(); }; }
  },
  refresh() { if (JV.mode === 'list') this.c && this.c.redraw && this.c.redraw(); else drawBoard(); },
  onArg(arg) { if (arg) openJobDrawer(arg); else closeDrawer(); }
};
