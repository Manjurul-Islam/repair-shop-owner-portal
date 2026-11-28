'use strict';
/* Dashboard job: see the shop's health, then act on the next repair. */
function dashboardJobs(tab = 'open', extra = {}) {
  LVS.jobs = { ...(LVS.jobs || {}), q: '', tab, page: 1, sort: 'due', dir: 'asc', f: { branch: DS.branch, tech: DS.tech, ...extra } };
  JV.mode = 'list'; go('jobs');
}
const DV = { queue: 'priority', advanced: false };
PAGES.dashboard = {
  render() {
    if (!DS.from) [DS.from, DS.to] = presetRange(DS.period);
    return `<div class="dashboard-page">
    ${pageHeader('Dashboard', '')}
    <div class="overview-toolbar"><div class="overview-select"><label for="dPeriod">Reporting period</label><select class="inp" id="dPeriod">${opts([['today','Today'],['yesterday','Yesterday'],['7d','Last 7 days'],['30d','Last 30 days'],['month','This month'],['lastmonth','Last month'],['year','This year'],['custom','Custom dates']],DS.period)}</select></div><div class="overview-select"><label for="dBranch">Location</label><select class="inp" id="dBranch"><option value="">All branches</option>${opts(DB.settings.branches,DS.branch)}</select></div><button class="btn" id="dAdvanced" aria-expanded="false" aria-controls="dAdvancedPanel">${ic('filter',14)}More filters<span id="filterCount"></span></button><button class="btn ghost" id="dReset">Reset</button></div>
    <div id="dAdvancedPanel" class="advanced-panel" hidden><div class="filter-grid"><label>From<input class="inp" type="date" id="dFrom" value="${DS.from}"></label><label>To<input class="inp" type="date" id="dTo" value="${DS.to}"></label><label>Technician<select class="inp" id="dTech"><option value="">Everyone</option>${opts(techs().map(u=>[u.id,u.name]),DS.tech)}</select></label><label>Repair status<select class="inp" id="dStatus"><option value="">Any status</option>${opts(Object.entries(JOB_ST).map(([k,v])=>[k,v.l]),DS.status)}</select></label><button class="btn primary" id="dApply">Apply filters</button></div></div>
    <div id="dChecklist"></div><div class="section-heading"><h2>Workbench</h2></div><div id="dLive" class="live-strip"></div>
    <div class="overview-grid"><section class="reporting-area"><div class="section-heading"><h2>${seesMoney()?'Business performance':'Repair performance'}</h2><span id="dRange"></span></div><div id="dKpis"></div><div id="dBanner"></div>
    ${seesMoney()?`<section class="card chart-card"><div class="card-h"><div><h3>Revenue & gross profit</h3><p id="chartPeriod"></p></div><div class="legend"><button data-leg="revenue" aria-pressed="true"><i class="revenue-dot"></i>Revenue</button><button data-leg="gross" aria-pressed="true"><i class="profit-dot"></i>Gross profit</button></div></div><div id="chart" class="chart" tabindex="0" aria-label="Daily revenue chart. Use left and right arrows to explore."></div><div class="chart-foot"><span id="dCompare"></span></div></section>`:''}
    <section class="card queue-card" aria-labelledby="qT"><div class="card-h qc-h"><div><h3 id="qT">Repair Queue</h3><p class="qc-sub" id="qSub"></p></div><button class="lnk" data-alljobs>All Jobs ${ic('arrow',14)}</button></div><div class="qc-tabs" role="tablist" aria-label="Repair queue view">${[['priority','Priority'],['overdue','Overdue'],['ready','Ready<span class="qc-lx"> For Pickup</span>']].map(([v,l])=>`<button role="tab" id="qt-${v}" aria-controls="dQueue" data-queue="${v}" aria-selected="${DV.queue===v}" tabindex="${DV.queue===v?0:-1}" class="${DV.queue===v?'on':''}"><span>${l}</span><b class="qc-n" data-qn="${v}">0</b></button>`).join('')}</div><div id="dQueue" role="tabpanel" aria-labelledby="qt-${DV.queue}"></div></section>
    <div class="two-col" id="dBottom"></div></section>
    <aside class="attention-area"><section class="card rail-card"><div class="card-h"><div><h3>Needs attention <span class="cnt-b" id="attN"></span></h3></div></div><div id="dAtt"></div><button class="attention-more" id="dMoreAtt" aria-expanded="false">Show all actions</button></section><section class="card rail-card activity-card"><div class="card-h"><h3>Recent activity</h3></div><div id="dAct"></div></section></aside></div></div>`;
  },
  mount(root) {
    this.root=root;const q=id=>$('#'+id,root);const self=this;
    const toggle=on=>{DV.advanced=on;q('dAdvancedPanel').hidden=!on;q('dAdvanced').setAttribute('aria-expanded',String(on));};this.toggle=toggle;toggle(DV.advanced);
    q('dAdvanced').onclick=()=>toggle(!DV.advanced);
    q('dPeriod').onchange=e=>{if(e.target.value==='custom'){toggle(true);q('dFrom').focus();return;} DS.period=e.target.value;[DS.from,DS.to]=presetRange(DS.period);q('dFrom').value=DS.from;q('dTo').value=DS.to;this.refresh();};
    q('dBranch').onchange=e=>{DS.branch=e.target.value;this.refresh();};
    q('dApply').onclick=()=>{const from=q('dFrom').value,to=q('dTo').value;if(!from||!to||from>to){toast('Choose a valid start and end date.',{tone:'err'});return;}if(diffDays(to,from)>730){toast('Choose a range of up to two years.',{tone:'err'});return;}if(from!==DS.from||to!==DS.to||q('dPeriod').value==='custom'){DS.period='custom';q('dPeriod').value='custom';}Object.assign(DS,{from,to,tech:q('dTech').value,status:q('dStatus').value});this.refresh();toggle(false);};
    q('dReset').onclick=()=>{Object.assign(DS,{period:'month',branch:'',tech:'',status:''});[DS.from,DS.to]=presetRange('month');q('dPeriod').value='month';q('dBranch').value='';q('dTech').value='';q('dStatus').value='';q('dFrom').value=DS.from;q('dTo').value=DS.to;toggle(false);this.refresh();};
    root.addEventListener('keydown',e=>{const r=e.target.closest('.qc-tabs [role=tab]');if(!r||!['ArrowRight','ArrowLeft','Home','End'].includes(e.key))return;e.preventDefault();const all=[...r.parentElement.children];let k=all.indexOf(r);k=e.key==='Home'?0:e.key==='End'?all.length-1:(k+(e.key==='ArrowRight'?1:-1)+all.length)%all.length;all[k].click();all[k].focus();});
    root.addEventListener('click',e=>{let b;const t=e.target;
      if((b=t.closest('[data-leg]'))){const k=b.dataset.leg;DS.hide[k]=!DS.hide[k];b.classList.toggle('off',!!DS.hide[k]);b.setAttribute('aria-pressed',String(!DS.hide[k]));this.chart();}
      if((b=t.closest('[data-live]')))dashboardJobs(b.dataset.live);
      if(t.closest('[data-alljobs]'))dashboardJobs('open');
      if(t.closest('#dMoreAtt')){const list=q('dAtt'),b=q('dMoreAtt'),on=list.classList.toggle('expanded');b.setAttribute('aria-expanded',String(on));b.textContent=on?'Show fewer actions':'Show all '+this.att.length+' actions';}
      if((b=t.closest('[data-jobcode]')))go('jobs/'+b.dataset.jobcode);
      if((b=t.closest('[data-queue]'))){DV.queue=b.dataset.queue;$$('[data-queue]',root).forEach(x=>{x.classList.toggle('on',x===b);x.setAttribute('aria-selected',String(x===b));x.tabIndex=x===b?0:-1;});$('#dQueue',root).setAttribute('aria-labelledby','qt-'+DV.queue);this.queue();}
      if((b=t.closest('[data-att]'))){const a=this.att[+b.dataset.att];if(!DB.notifRead.includes(a.id))DB.notifRead.push(a.id);save();if(a.href==='jobs')dashboardJobs('ready');else if(a.href==='invoices'){LVS.invoices={q:'',tab:'due',page:1,f:{}};go('invoices');}else go(a.href);}
      if((b=t.closest('[data-pipe]')))dashboardJobs(b.dataset.pipe);
      if((b=t.closest('[data-tech]')))dashboardJobs('open',{tech:b.dataset.tech});
      if((b=t.closest('[data-actref]'))&&canSee(b.dataset.actref.split('/')[0]))go(b.dataset.actref);
      if(t.closest('[data-dismiss]')){DB.onboarding.dismissed=true;save();this.refresh();}
      if((b=t.closest('[data-cl]'))){const k=b.dataset.cl;if(k==='newjob')openNewJob();else{go(k);if(k==='customers')setTimeout(openCustomerForm,100);}}
    });
    this.rz=new ResizeObserver(debounce(()=>self.chart(),100));const c=q('chart');if(c)this.rz.observe(c);this.refresh();
  },
  openJobs(){return DB.jobs.filter(j=>isOpen(j)&&(!DS.branch||j.branch===DS.branch)&&(!DS.tech||j.techId===DS.tech)&&(!DS.status||j.status===DS.status));},
  queue(){
    const open=this.openJobs(),pri=['urgent','high','normal'],sorter=(a,b)=>(isOverdue(b)-isOverdue(a))||(pri.indexOf(a.priority)-pri.indexOf(b.priority))||a.due.localeCompare(b.due);
    const sets={priority:open,overdue:open.filter(isOverdue),ready:open.filter(j=>j.status==='ready')};
    Object.entries(sets).forEach(([k,v])=>{const n=$(`[data-qn="${k}"]`,this.root);if(n){n.textContent=v.length;n.classList.toggle('bad',k==='overdue'&&v.length>0);}});
    const all=[...sets[DV.queue]].sort(sorter),rows=all.slice(0,5),od=sets.overdue.length;
    const sub=$('#qSub',this.root);if(sub)sub.textContent=`${open.length} open${od?` · ${od} overdue`:''}`;
    const due=j=>{if(j.status==='ready'){const w=typeof daysWaiting==='function'?daysWaiting(j):0;return `<span class="qd ${w>=3?'warn':''}"><b>${w?w+'d':'Today'}</b><small>${w?'Waiting for pickup':'Ready today'}</small></span>`;}
      if(isOverdue(j)){const d=diffDays(todayS(),j.due);return `<span class="qd bad"><b>${d}d late</b><small>Due ${fmtShort(j.due)}</small></span>`;}
      if(j.due===todayS())return `<span class="qd warn"><b>Today</b><small>Due ${fmtShort(j.due)}</small></span>`;
      return `<span class="qd"><b>${fmtShort(j.due)}</b><small>In ${diffDays(j.due,todayS())}d</small></span>`;};
    const tech=j=>j.techId?`<span class="qt" title="${esc(userName(j.techId))}">${avatar(userName(j.techId),28)}<span class="sr">Technician ${esc(userName(j.techId))}</span></span>`:`<span class="qt none" title="Not assigned"><span aria-hidden="true">${ic('user',14)}</span><span class="sr">Not assigned</span></span>`;
    $('#dQueue',this.root).innerHTML=rows.length?`<div class="qc-head" aria-hidden="true"><span>Repair</span><span>Status</span><span>Promised</span><span>Tech</span><span></span></div><ul class="qc-list">${rows.map(j=>`<li><button class="qc-row ${isOverdue(j)?'is-late':''}" data-jobcode="${j.code}" aria-label="${esc(j.brand+' '+j.model)}, ${j.code}, ${esc(custName(j.custId))}, ${esc(JOB_ST[j.status].l)}"><span class="qc-id"><b>${esc(j.brand)} ${esc(j.model)}${j.priority!=='normal'?` <i class="qc-pri ${j.priority}">${j.priority==='urgent'?'Urgent':'High'}</i>`:''}</b><small><span class="mono">${j.code}</span> · ${esc(custName(j.custId))}</small></span><span class="qc-st">${jobPill(j)}</span>${due(j)}${tech(j)}<span class="qc-go" aria-hidden="true">${ic('right',16)}</span></button></li>`).join('')}</ul>${all.length>5?`<button class="qc-more" data-alljobs>View all ${all.length} ${DV.queue==='overdue'?'overdue':DV.queue==='ready'?'ready for pickup':'open repairs'} ${ic('arrow',14)}</button>`:''}`:emptyState('check','Nothing waiting here',DV.queue==='overdue'?'No overdue repairs in this scope.':DV.queue==='ready'?'Devices will appear here when they are ready for pickup.':'Your open repairs will appear here.');
  },

  refresh(){
    const root=this.root;if(!root||!root.isConnected)return;const q=id=>$('#'+id,root),financial=seesMoney(),open=this.openJobs(),f={branch:DS.branch,tech:DS.tech,status:DS.status};
    q('dChecklist').innerHTML=checklist();q('dAtt').classList.remove('expanded');q('dMoreAtt').setAttribute('aria-expanded','false');q('filterCount').textContent=[DS.tech,DS.status,DS.period==='custom'].filter(Boolean).length||'';q('dReset').hidden=!(DS.branch||DS.tech||DS.status||DS.period!=='month');
    const live=[['open','Open repairs',open.length,'','wrench'],['overdue','Overdue',open.filter(isOverdue).length,'','clock'],['ready','Ready for pickup',open.filter(j=>j.status==='ready').length,'','check'],['waiting_parts','Waiting on parts',open.filter(j=>j.status==='waiting_parts').length,'','package']];
    q('dLive').innerHTML=live.map(([k,l,n,s,i])=>`<button class="live-cell ${k==='overdue'&&n?'urgent':''}" data-live="${k}"><span class="live-icon">${ic(i,16)}</span><span><small>${l}</small><b>${n}</b></span>${ic('right',13)}</button>`).join('');
    const current=periodStats(DS.from,DS.to,f),days=diffDays(DS.to,DS.from)+1,prevTo=addDays(DS.from,-1),prevFrom=addDays(prevTo,1-days),previous=periodStats(prevFrom,prevTo,f);this.cur=current;
    q('dRange').textContent=fmtShort(DS.from)+' – '+fmtShort(DS.to)+'  ·  compared with '+fmtShort(prevFrom)+' – '+fmtShort(prevTo);const restricted=!!(DS.tech||DS.status);
    const cell=(label,value,key,sub='')=>`<div class="kpi"><div class="kpi-l">${label}</div><div class="kpi-v" title="${esc(value)}">${value}</div><div class="kpi-d">${deltaHtml(current[key],previous[key],false,'')}</div>${sub?`<div class="kpi-foot">${sub}</div>`:''}</div>`;
    q('dKpis').innerHTML=`<div class="kpis ${financial?'':'operational-kpis'}">${financial?cell('Revenue',moneyW(current.revenue),'revenue')+cell('Gross profit',moneyW(current.gross),'gross',pct(current.margin)+' margin')+cell(restricted?'Repair contribution':'Net profit',moneyW(restricted?current.gross:current.net),restricted?'gross':'net','')+cell('Cash collected',moneyW(current.collected),'collected'):cell('Repairs received',num(current.taken),'taken')+cell('Repairs delivered',num(current.delivered),'delivered')}</div>`;
    q('dBanner').innerHTML=financial?`<div class="cost-summary"><span>Parts cost <b>${money(current.cogs)}</b></span><span>Operating expenses <b>${restricted?'Not allocated':money(current.opex)}</b></span><span>Repairs delivered <b>${current.delivered}</b></span></div>${current.noCost?`<p class="report-explainer">${ic('alert',13)}Some sold items have no cost recorded, so profit may be overstated.</p>`:''}`:'';
    if(financial){q('chartPeriod').textContent=fmtDate(DS.from)+' – '+fmtDate(DS.to);q('dCompare').textContent='';this.chart();}
    this.queue();
    const stages=['received','diagnosing','quote','waiting_parts','repairing','ready'];const counts=stages.map(s=>[s,open.filter(j=>j.status===s).length]);
    const pipe=`<section class="card"><div class="card-h"><div><h3>Repair pipeline</h3><p>${open.length} open</p></div></div><div class="pipe">${counts.map(([s,n])=>`<button data-pipe="${s}"><i style="background:${s==='ready'?'var(--green)':(s==='waiting_parts'||s==='quote')?'#b58d46':'var(--accent)'}"></i><span>${JOB_ST[s].l}</span><b>${n}</b>${ic('right',12)}</button>`).join('')}</div></section>`;
    const tl=techs().filter(u=>!DS.tech||DS.tech===u.id).map(u=>({u,n:open.filter(j=>j.techId===u.id).length})).sort((a,b)=>b.n-a.n);const max=Math.max(1,...tl.map(t=>t.n));
    const team=`<section class="card"><div class="card-h"><div><h3>Technician workload</h3></div></div>${tl.length?tl.slice(0,5).map(({u,n})=>`<button class="team-row" data-tech="${u.id}">${avatar(u.name,28)}<span><b>${esc(u.name)}</b><span class="mini"><i style="width:${n/max*100}%"></i></span></span><em>${n} open</em>${ic('right',12)}</button>`).join(''):emptyState('users','No technicians yet','Add staff to assign repair work.')}</section>`;
    q('dBottom').innerHTML=pipe+team;
    const relevant=attentionItems().filter(a=>{if(a.href.startsWith('jobs/')){const j=DB.jobs.find(j=>j.code===a.href.split('/')[1]);return j&&open.some(x=>x.id===j.id);}if(a.href==='jobs')return open.some(j=>j.status==='ready');return !DS.branch&&!DS.tech&&!DS.status;});this.att=relevant;q('attN').textContent=relevant.length||'';q('dAtt').classList.toggle('many-actions',relevant.length>5);q('dMoreAtt').classList.toggle('many-actions',relevant.length>5);q('dMoreAtt').classList.toggle('mobile-more',relevant.length>3);q('dMoreAtt').textContent='Show all '+relevant.length+' actions';
    q('dAtt').innerHTML=this.att.length?this.att.map((a,i)=>`<button class="att ${a.tone}" data-att="${i}"><span class="att-i">${ic(a.icon,15)}</span><span class="att-t"><b>${esc(a.t)}</b><small>${esc(a.s)}</small><span class="att-c">${a.cta} ${ic('arrow',12)}</span></span></button>`).join(''):emptyState('check','Nothing needs attention','');
    const acts=DB.activity.filter(a=>!a.ref||canSee(a.ref.split('/')[0])).slice(0,5);q('dAct').innerHTML=acts.length?timelineHtml(acts.map(a=>({text:a.text,ref:a.ref,meta:ago(a.ts)}))):emptyState('clock','No activity yet','');
  },
  chart(){const c=$('#chart',this.root);if(c&&this.cur){drawChart(c,this.cur.daily);$$('[data-leg]',this.root).forEach(b=>{b.classList.toggle('off',!!DS.hide[b.dataset.leg]);b.setAttribute('aria-pressed',String(!DS.hide[b.dataset.leg]));});}},
  unmount(){this.rz&&this.rz.disconnect();}
};
