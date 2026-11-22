'use strict';
function custStats(c) {
  const jobs = DB.jobs.filter(j => j.custId === c.id), inv = DB.invoices.filter(i => i.custId === c.id && !i.void);
  const last = [...jobs.map(j => j.createdAt), ...inv.map(i => i.date)].sort().pop();
  return { jobs, inv, spent: sum(inv, i => i.amount), due: sum(inv, invBalance), last };
}
function openCustomerForm(c, after) {
  const edit = !!c;
  formModal({
    title: edit ? 'Edit customer' : 'Add customer', submit: edit ? 'Save changes' : 'Add customer', values: c || {}, fields: [
      { name: 'name', label: 'Full name', req: true, span: 2, ph: 'e.g. Nusrat Jahan' }, { name: 'phone', label: 'Phone', type: 'tel', req: true, ph: '01XXXXXXXXX' }, { name: 'email', label: 'Email', type: 'email', ph: 'Optional' },
      { name: 'address', label: 'Address', span: 2, ph: 'Optional' }, { name: 'notes', label: 'Notes', type: 'textarea', span: 2, ph: 'Preferences, VIP, wholesale…' }],
    validate: v => { const d = DB.customers.find(x => x.phone && x.phone === v.phone && (!c || x.id !== c.id)); return d ? { phone: `Already used by ${d.name}` } : {}; },
    onSubmit: v => {
      if (edit) { Object.assign(c, v); logAct(`Updated customer ${c.name}`, 'customers/' + c.id); toast('Customer updated'); }
      else { c = { id: uid('c'), ...v, createdAt: todayS() }; DB.customers.push(c); logAct(`Added customer ${c.name}`, 'customers/' + c.id); toast(`<b>${esc(c.name)}</b> added`); }
      changed(); after && after(c);
    }
  });
}
async function deleteCustomer(c) {
  const s = custStats(c); if (s.jobs.length || s.inv.length) return toast('This customer has repair or billing history, so it can’t be deleted.', { tone: 'err', ms: 4500 });
  if (await confirmDialog({ title: 'Delete customer?', msg: `<b>${esc(c.name)}</b> will be permanently removed.`, confirm: 'Delete', danger: true })) { DB.customers = DB.customers.filter(x => x.id !== c.id); closeDrawer(); changed(); toast('Customer deleted'); }
}
const CV = { tab: 'jobs' };
function openCustomerDrawer(id) {
  const c0 = byId(DB.customers, id); if (!c0) { toast('Customer not found', { tone: 'err' }); quietHash('customers'); return; }
  const C = () => byId(DB.customers, id); CV.tab = 'jobs';
  const h = drawer({
    width: 500, onClose: () => quietHash('customers'), title: () => esc(C().name), sub: () => `Customer since ${fmtDate(C().createdAt)}`,
    render: () => {
      const c = C(), s = custStats(c);
      const jr = s.jobs.sort((a, b) => b.createdAt.localeCompare(a.createdAt)).map(j => `<a class="lrow" href="#/jobs/${j.code}"><span><b>${j.code} · ${esc(j.brand)} ${esc(j.model)}</b><small>${esc(j.issue)} · ${fmtShort(j.createdAt)}</small></span>${jobPill(j)}</a>`).join('') || emptyState('wrench', 'No repairs yet', 'Repairs for this customer will be listed here.');
      const ir = s.inv.sort((a, b) => b.date.localeCompare(a.date)).map(i => `<a class="lrow" href="#/invoices/${i.code}"><span><b>${i.code}</b><small>${fmtShort(i.date)} · ${i.type === 'job' ? 'Repair' : 'POS sale'}</small></span><span class="lr-r"><b>${money(i.amount)}</b>${invPill(i)}</span></a>`).join('') || emptyState('file', 'No invoices yet', 'Invoices appear after a repair is delivered or a sale is made.');
      const wr = DB.warranties.filter(w => w.custId === c.id).map(w => `<a class="lrow" href="#/warranty/${w.code}"><span><b>${esc(w.title)}</b><small>${w.code} · until ${fmtDate(w.expires)}</small></span>${pill(WAR_ST[warStatus(w)][0], WAR_ST[warStatus(w)][1])}</a>`).join('') || emptyState('shield', 'No warranties', 'Warranties are issued when repairs are delivered.');
      return `<div class="tiles"><div><small>Repairs</small><b>${s.jobs.length}</b></div><div><small>Total billed</small><b>${money(s.spent)}</b></div><div class="${s.due > 0 ? 'warn' : ''}"><small>Balance due</small><b>${money(s.due)}</b></div><div><small>Last visit</small><b>${s.last ? fmtShort(s.last) : '—'}</b></div></div>
      <section class="dsec"><div class="dsec-h">Contact <button class="lnk" data-a="edit">${ic('edit', 12)}Edit</button></div>${kvList([['Phone', c.phone ? `<a class="lnk" href="tel:${esc(c.phone)}">${esc(c.phone)}</a>` : '—'], ['Email', c.email ? `<a class="lnk" href="mailto:${esc(c.email)}">${esc(c.email)}</a>` : '—'], ['Address', esc(c.address) || '—'], ['Notes', esc(c.notes) || '—']])}</section>
      <div class="tabs sm-tabs"><button class="tab ${CV.tab === 'jobs' ? 'on' : ''}" data-t="jobs">Repairs<span class="cnt">${s.jobs.length}</span></button>${canSee('invoices') ? `<button class="tab ${CV.tab === 'inv' ? 'on' : ''}" data-t="inv">Invoices<span class="cnt">${s.inv.length}</span></button>` : ''}<button class="tab ${CV.tab === 'war' ? 'on' : ''}" data-t="war">Warranty</button></div>
      <div class="lrows">${CV.tab === 'jobs' ? jr : CV.tab === 'inv' ? ir : wr}</div>`;
    },
    actions: () => [{ label: 'Delete', kind: 'ghost danger-t', icon: 'trash', fn: () => deleteCustomer(C()) }, ...(C().phone ? [{ label: 'Call', icon: 'phone', fn: () => location.href = 'tel:' + C().phone }] : []), { label: 'New repair', kind: 'primary', icon: 'plus', fn: () => openNewJob({ custId: id }) }]
  });
  h.el.addEventListener('click', e => { const t = e.target.closest('[data-t]'); if (t) { CV.tab = t.dataset.t; h.refresh(); } if (e.target.closest('[data-a=edit]')) openCustomerForm(C()); if (e.target.closest('a.lrow')) h.close(true); });
}
PAGES.customers = {
  cfg() {
    return {
      id: 'customers', csvName: 'customers', searchPh: 'Search name, phone, email…', sort: 'name', dir: 'asc', rows: () => DB.customers, search: c => `${c.name} ${c.phone} ${c.email} ${c.address}`,
      tabs: [{ k: 'all', l: 'All' }, { k: 'due', l: 'Balance due', fn: c => custStats(c).due > 0 }, { k: 'repeat', l: 'Repeat', fn: c => custStats(c).jobs.length > 1 }, { k: 'new', l: 'New (30d)', fn: c => diffDays(todayS(), c.createdAt) <= 30 }],
      cols: [
        { k: 'name', label: 'Customer', sort: c => c.name.toLowerCase(), render: c => `<div class="ident">${avatar(c.name, 32)}<div><b>${esc(c.name)}</b><small>${esc(c.address) || 'No address'}</small></div></div>`, csv: c => c.name },
        { k: 'phone', label: 'Phone', sort: c => c.phone, render: c => esc(c.phone) || '—' }, { k: 'email', label: 'Email', hide: 'lg', sort: c => c.email, render: c => `<span class="clip">${esc(c.email) || '—'}</span>` },
        { k: 'jobs', label: 'Repairs', align: 'right', sort: c => custStats(c).jobs.length, render: c => custStats(c).jobs.length },
        { k: 'spent', label: 'Total billed', align: 'right', hide: 'md', sort: c => custStats(c).spent, render: c => money(custStats(c).spent) },
        { k: 'due', label: 'Balance due', align: 'right', sort: c => custStats(c).due, render: c => { const d = custStats(c).due; return d > 0 ? `<b class="bad-t">${money(d)}</b>` : '<span class="muted">—</span>'; } },
        { k: 'last', label: 'Last visit', hide: 'md', sort: c => custStats(c).last || '', render: c => { const l = custStats(c).last; return l ? fmtShort(l) : '—'; } }
      ],
      onRow: id => go('customers/' + id), menu: c => [{ l: 'View profile', i: 'eye', fn: () => go('customers/' + c.id) }, { l: 'New repair', i: 'wrench', fn: () => openNewJob({ custId: c.id }) }, { l: 'Edit', i: 'edit', fn: () => openCustomerForm(c) }, '-', { l: 'Delete', i: 'trash', danger: true, fn: () => deleteCustomer(c) }],
      emptyIcon: 'user', emptyTitle: 'No customers yet', emptyMsg: 'Customers are added automatically with new repairs, or add one now.', emptyAction: '<button class="btn primary sm" data-addcust>+ Add customer</button>'
    };
  },
  render() { const n = DB.customers.length; return `${pageHeader('Customers', `${n} customer${n === 1 ? '' : 's'} in your book.`, `<button class="btn primary" data-addcust>${ic('plus', 15)}Add customer</button>`)}<div id="cView"></div>`; },
  mount(root, arg) { this.root = root; this.c = this.cfg(); $('#cView', root).innerHTML = listHtml(this.c); listMount(this.c); root.addEventListener('click', e => { if (e.target.closest('[data-addcust]')) openCustomerForm(); }); if (arg) this.onArg(arg); },
  refresh() { this.c.redraw(); const p = $('.ph p', this.root); if (p) p.textContent = `${DB.customers.length} customer${DB.customers.length === 1 ? '' : 's'} in your book.`; },
  onArg(arg) { arg ? openCustomerDrawer(arg) : closeDrawer(); }
};
