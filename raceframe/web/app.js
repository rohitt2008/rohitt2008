import {nearest, preset, scenarios, letters, stops, modes, validate, roundRobin, explore, replay, init, encode, decode, validOrder} from './model.js';
import {icon} from './icons.js';
import {statements} from './sql.js';
import {generate} from './export.js';

const $=s=>document.querySelector(s);
const $$=s=>[...document.querySelectorAll(s)];
const fmt=n=>n.toLocaleString('en-US');
const labels={unsafe:'Unprotected',recheck:'Recheck',atomic:'Atomic write'};
const verbs=['Read','Check','Write'];
const modal=$('#dialog');
const glyphs=()=>$$('[data-icon]').forEach(i=>i.outerHTML=icon(i.dataset.icon));
glyphs();
let c,mode,order,cursor,frames,stats,timer,noticeTimer,view='log';
const runLink=()=>encode(c,mode,order,cursor);
const spec=()=>scenarios[c.kind];
const shortStops=['BPL','JHS','AGC','NDLS'];
const money=n=>(n<0?'−':'')+'₹'+fmt(Math.abs(n));
const journey=(a,full=false)=>{
  const names=full?stops:shortStops;
  return names[a.indexOf(1)]+' – '+names[a.lastIndexOf(1)+1];
};
function demand(i) {
  if(c.kind==='seat')return journey(c.demands[i]);
  if(c.kind==='wallet')return money(c.demands[i][0]);
  return c.kind==='counter'?'+1 view':'evt_418';
}
function notice(message){
  clearTimeout(noticeTimer);
  $('#notice').textContent=message;
  $('#notice').hidden=false;
  noticeTimer=setTimeout(()=>$('#notice').hidden=true,3300);
}
function apply(config,policy='unsafe',sequence=roundRobin(config),pos=sequence.length){
  stop();
  c=validate(config);mode=policy;order=sequence;cursor=pos;
  frames=replay(c,order,mode);
  stats=Object.fromEntries(modes.map(m=>[m,explore(c,m)]));
  $('#scenario').innerHTML=spec().title+icon('down',24);
  $('#subtitle').textContent=c.demands.length===2&&c.capacity===spec().capacity&&
    JSON.stringify(c.demands)===JSON.stringify(preset(c.kind).demands)?spec().intro:
    c.demands.length+' concurrent requests · '+(c.kind==='seat'?c.capacity+' '+(c.capacity===1?'seat':'seats')+' per leg from Bhopal to Delhi':c.kind==='wallet'?money(c.capacity)+' starting balance':c.kind==='webhook'?'One credit allowed per event':'Each increment must be counted');
  $('#seek').max=order.length;
  $('#canvas').scrollLeft=0;
  drawCoverage(); draw();
}
function loadHash() {
  if(location.hash.length>1)try{
    const parsed=decode(location.hash.slice(1));
    return apply(parsed.c,parsed.mode,parsed.order,parsed.cursor);
  }catch{notice('Invalid replay link. Loaded the default scenario.');}
  apply(preset());
}
function statusClass(){return frames[cursor-1]?.bad?'bad':cursor===order.length?'good':'pending';}
function draw(){
  const status=statusClass();
  $('#status').className='badge '+status;
  $('#status').innerHTML=status==='bad'?icon('alert',15)+'Race detected':status==='good'?icon('ok',15)+'No conflict':icon('timeline',15)+'In progress';
  $('#seek').value=cursor;
  $('#seek').style.setProperty('--pct',cursor/order.length*100+'%');
  $('#progress').textContent='Step '+cursor+' / '+order.length;
  $('#replay').setAttribute('aria-label',timer?'Pause replay':frames.at(-1).bad?'Replay race':'Replay');
  $('#replay').innerHTML=icon(timer?'pause':'play',16)+(timer?'Pause':frames.at(-1).bad?'Replay race':'Replay');
  $('#play').innerHTML=icon(timer?'pause':'play',16);
  $('#play').title=timer?'Pause':'Play';
  $('#play').setAttribute('aria-label',$('#play').title);
  for(const [name,disabled] of [['prev',!cursor],['next',cursor===order.length]]){
    const b=$('[data-act="'+name+'"]');
    b.innerHTML=icon(name,16);b.disabled=disabled;
  }
  drawGraph(); drawResult(); drawDetails();
}
function eventName(f){
  if(f.phase===2&&!f.after.committed)return 'Reject';
  if(f.phase===1&&mode==='recheck')return 'Recheck';
  return verbs[f.phase];
}
function leg(k){return stops[k]+' – '+stops[k+1];}
function eventText(f) {
  const a=f.after,b=f.before,d=c.demands[f.i],v=a.values;
  const capacity=Math.min(...v.filter((_,k)=>d[k]!==0));
  if(f.phase===0) return {
    seat:capacity+' '+(capacity===1?'seat':'seats')+' available on '+journey(d),
    webhook:v[0]>0?'Event key not found':'Event key already exists',
    counter:'Read '+v[0]+' views', wallet:'Balance is '+money(v[0])
  }[c.kind];
  if(f.phase===1) {
    if(c.kind==='counter')return 'Computed '+a.local[f.i]+' + 1';
    if(!a.local[f.i])return 'Precondition failed';
    return {seat:'Seat available for this trip',wallet:'Sufficient balance for '+demand(f.i),webhook:'Eligible for credit'}[c.kind];
  }
  if(!a.committed)return b.local[f.i]?'Atomic guard rejected the stale write':'Skipped after failed check';
  if(f.bad) return {
    seat:'Overbooked '+leg(v.findIndex(n=>n<0)),wallet:'Overdraft of '+money(-v[0]),
    webhook:'Duplicate credit for evt_418',counter:'Stored '+v[0]+', expected '+a.pc.filter(x=>x===3).length
  }[c.kind];
  return {seat:'Reserved '+journey(d),wallet:'New balance '+money(v[0]),webhook:'Credit recorded once',counter:'Stored '+v[0]+' views'}[c.kind];
}
function drawGraph(){
  const el=$('#canvas'), rows=c.demands.length;
  const status=statusClass();
  const focus=el.querySelector(':focus')?.dataset.tick;
  const compact=el.clientWidth<810, mini=el.clientWidth<600;
  const colWidth=mini?39:compact?71:100;
  const margin=mini?53:compact?103:134, right=mini?58:compact?78:92;
  const from=margin-(mini?3:10);
  const width=Math.max(el.clientWidth,margin+order.length*colWidth+right);
  const h=rows===2?(mini?211:248):44+rows*86;
  const stepW=(width-margin-right)/order.length;
  const X=i=>margin+stepW*(i+.5);
  const Y=i=>37+(h-45)/rows*(i+.5);
  const end=width-(mini?30:compact?37:49), mid=(Y(0)+Y(rows-1))/2;
  let lines='',body='';
  for(const f of frames){
    const x=X(f.index), active=f.index===cursor-1;
    lines+=`<path d="M${x} 37V${h-13}" class="guide ${active?'now':''}"/>`;
    body+=`<span class="tick ${active?'current':''}" data-x="${x}" data-y="23">${String(f.index+1).padStart(2,'0')}</span>`;
  }
  for(let i=0;i<rows;i++) {
    const id=letters[i], y=Y(i);
    const last=frames.find(f=>f.i===i&&f.phase===2);
    const through=cursor===order.length||last.index<cursor;
    const path=`M${from} ${y} H${end-(mini?31:compact?57:75)} C${end-(mini?18:20)} ${y} ${end-(mini?24:compact?39:60)} ${mid} ${end} ${mid}`;
    lines+=`<g class="actor${id}"><path d="${path}" class="track"/>
      <path d="${path}" class="flow" pathLength="100" stroke-dasharray="${through?100:cursor?Math.min(95,100*(X(cursor-1)-from)/(end-from)):0} 100"/>
      <circle cx="${from}" cy="${y}" r="3" fill="currentColor"/></g>`;
    body+=`<div class="actor actor${id}" data-x="${(from-1)/2}" data-y="${y}"><strong>${mini?"":"Request "}${id}</strong><small>${demand(i)}</small></div>`;
  }
  const firstFailure=frames.find(f=>f.bad);
  for(const f of frames) {
    const done=f.index<cursor;
    const bad=done&&f===firstFailure;
    const name=eventName(f);
    const ico=['database',c.kind==='counter'?'hash':'ok',f.after.committed?'pen':'shield'][f.phase];
    body+=`<button data-act="tick" data-tick="${f.index+1}" class="node actor${f.id} ${done?'':'future'} ${bad?'conflict':''} ${cursor===f.index+1?'selected':''}" data-x="${X(f.index)}" data-y="${Y(f.i)}"
      title="${eventText(f)}" aria-label="Step ${f.index+1}, request ${f.id}, ${name}">${icon(ico,16)}${name}</button>`;
  }
  const endText=status==='bad'?'Conflict':status==='good'?'Safe':'Pending';
  el.innerHTML=`<div class="graph ${compact?'compact':''} ${mini?'mini':''}"><svg class="lines" width="${width}" height="${h}" aria-hidden="true">${lines}</svg>${body}
    <div class="outcome ${status}" data-x="${end}" data-y="${mid}">${icon(status==='bad'?'alert':status==='good'?'shield':'database',24)}<span>${endText}</span></div></div>`;
  const g=el.firstElementChild;
  g.style.width=width+'px';g.style.height=h+'px';
  for(const n of g.querySelectorAll('[data-x]')){
    n.style.left=n.dataset.x+'px';n.style.top=n.dataset.y+'px';
  }
  if(focus)g.querySelector('[data-tick="'+focus+'"]')?.focus({preventScroll:true});
  if(timer||document.activeElement===$('#seek')||document.activeElement?.closest('.transport')){
    const x=cursor?X(cursor-1):0;
    el.scrollLeft=cursor===order.length?width:Math.max(0,x-el.clientWidth*.58);
  }
}

function drawResult(){
  const status=statusClass(), chosen=frames.slice(0,cursor), n=chosen.filter(f=>f.after.committed).length;
  const v=chosen.at(-1)?.after.values??init(c).values;
  const bad=status==='bad', good=status==='good';
  const idx=v.indexOf(Math.min(...v));
  const metric={
    seat:[c.capacity-v[idx],c.capacity,c.capacity-v[idx]===1?'seat booked':'seats booked',leg(idx)],
    wallet:[money(c.capacity-v[0]),money(c.capacity),'withdrawn','Wallet balance'],
    webhook:[1-v[0],1,'credits issued','Event evt_418'],
    counter:[v[0],n,'views recorded','Stored vs. expected']
  }[c.kind];
  const reason={
    seat:'A stale availability check let passengers overbook the '+leg(idx)+' leg'+'.',
    wallet:'Separate balance checks let withdrawals spend the same money twice.',
    webhook:'Multiple deliveries saw an unused key and each applied the same credit.',
    counter:'A later write replaced a newer count with a value based on an old read.'
  }[c.kind];
  const summary=bad?reason:good?(mode==='atomic'?spec().hint:stats[mode].failed?'This order is safe. Other schedules still break the rule.':'All modeled schedules satisfy the rule for these settings.'):chosen.length?'Request '+chosen.at(-1).id+' · '+eventText(chosen.at(-1)):'No requests have read the database yet.';
  const prevFocus=$('#result :focus')?.dataset.act;
  $('#result').innerHTML=`<div class="head"><h2>${icon('database')}Shared state</h2><span class="tiny">${c.kind==="seat"&&c.capacity>1?"Inventory":spec().resource}</span></div>
    <div class="resultBody ${status}"><div class="metric ${c.kind}"><strong>${metric[0]}</strong><b>/</b>${metric[1]}<small>${metric[2]}</small></div>
    <div class="resource">${c.kind==='seat'?stops.slice(0,3).map((s,k)=>`<div class="segment ${v[k]<0?'over':v[k]===0?'full':''}"><div></div>${shortStops[k]} – ${shortStops[k+1]}</div>`).join(''):`<div class="single">${metric[3]} · ${c.kind==='wallet'?money(v[0]):metric[0]+' / '+metric[1]}</div>`}</div>
    <div class="reason"><div>${icon(bad?'alert':good?'ok':'info',18)}<strong>${bad?'Why it failed':good?'Why it passed':'Current step'}</strong></div><p>${summary}</p></div>
    <button data-act="fix" class="${mode==='atomic'?'outline':'fix'}">${icon(mode==='atomic'?'reset':'shield',17)}${mode==='atomic'?'Restore unprotected writes':'Apply atomic fix'}</button></div>`;
  if(prevFocus)$('#result [data-act="fix"]').focus({preventScroll:true});
}
function drawCoverage(){
  const s=stats[mode],fail=s.failed;
  const previous=$('#coverage :focus')?.dataset.mode;
  $('#coverage').innerHTML=`<div class="head"><h2>${icon('chart')}Schedule analysis</h2><button class="iconBtn" data-act="guide" title="How schedules are counted" aria-label="How schedules are counted">${icon('info',17)}</button></div>
  <div class="coverageBody">
  <div class="totals"><strong>${fmt(s.total)}</strong> possible orders</div>
  <div class="summary"><span class="negative">${fmt(fail)} failed</span><span class="positive">${fmt(s.total-fail)} passed</span></div>
  <div class="heat" aria-hidden="true">${Array.from({length:Math.min(s.total,40)},(_,i)=>`<i class="${i<Math.round(fail/s.total*Math.min(s.total,40))?'fail':''}"></i>`).join('')}</div>
  <div class="modeList">${modes.map(m=>`<button data-act="mode" data-mode="${m}" aria-pressed="${m===mode}"><span class="radio"></span>${labels[m]}<span class="${stats[m].failed?'negative':'positive'}">${fmt(stats[m].failed)} failed</span></button>`).join('')}</div>
  <div class="compareBtns"><button data-act="orders" class="outline">${s.failed&&s.failed<s.total?'All orders':'Explore schedules'}</button>
  ${s.failed&&s.failed<s.total?`<button data-act="nearest" class="fix">${icon('target',16)}Nearest ${frames.at(-1).bad?'safe':'failing'} order</button>`:''}</div></div>`;
  if(previous)$('[data-mode="'+previous+'"]').focus({preventScroll:true});
}
function drawDetails(){
  for(const b of $$('#tabs button')){
    b.classList.toggle('active',b.dataset.act===view);b.setAttribute('aria-pressed',b.dataset.act===view);
  }
  const details=$('#details');
  const prevFocus=details.querySelector(':focus')?.dataset.tick;
  const s=statements(c.kind,mode==='atomic');
  $('#extra').innerHTML=view==='sql'?`<button data-act="copySQL">${icon('copy',15)}Copy</button>`:`<span class="tiny">${labels[mode]}</span>`;
  if(view==='sql'){
    const code=`-- ${labels[mode]} · SQLite\n${s.schema};\n\n-- 1. Read a snapshot\n${s.read};\n\n-- 2. ${mode==='recheck'?'Read again, then check':'Check the local snapshot'}\n${mode==='recheck'?s.read+';\n':''}-- 3. Write if eligible\n${s.write};`;
    details.innerHTML='<pre><code></code></pre>';details.querySelector('code').textContent=code;
    return;
  }
  if(view==='state'){
    details.innerHTML=`<div class="stateTable"><div><b>Step</b>${(c.kind==='seat'?['BPL – JHS','JHS – AGC','AGC – NDLS']:['Stored value']).map(t=>'<b>'+t+'</b>').join('')}</div>${[init(c),...frames.map(f=>f.after)].map((s,i)=>`<button data-act="tick" data-tick="${i}" class="${i===cursor?'picked':''}"><span>${i||'Start'}</span>${s.values.map(n=>`<span class="${n<0?'negative':''}">${c.kind==='webhook'?1-n:n}</span>`).join('')}</button>`).join('')}</div>`;
  }else{
    details.innerHTML=`<div class="log row"><span>Step</span><span>Request</span><span>Operation</span><span>Result</span></div>`+frames.map((f,i)=>`<button class="log entry ${i===cursor-1?'picked':''} ${i>=cursor?'muted':''}" data-act="tick" data-tick="${i+1}"><span>${String(i+1).padStart(2,'0')}</span><span class="actor${f.id}"><b>${f.id}</b>Request ${f.id}</span><span>${eventName(f)}</span><span class="${f.bad&&f.phase===2?'negative':''}">${eventText(f)}</span></button>`).join('');
  }
  if(prevFocus)details.querySelector('[data-tick="'+prevFocus+'"]')?.focus({preventScroll:true});
  if(timer)details.scrollTop=Math.max(0,(cursor-4)*43);
}

function stop(){clearInterval(timer);timer=null;}
function seek(pos){stop();cursor=Math.max(0,Math.min(order.length,pos));draw();}
function play(restart=false){
  if(timer){stop();draw();return;}
  if(restart||cursor===order.length)cursor=0;
  timer=setInterval(()=>{
    cursor++;
    draw();
    if(cursor===order.length){stop();draw();}
  },1000/Number($('#speed').value));draw();
}
function open(title,body){
  if(timer){stop();draw();}
  modal.innerHTML=`<div class="head"><h2 id="modalTitle">${title}</h2><button data-act="close" aria-label="Close">${icon('close',20)}</button></div><div class="content">${body}</div>`;
  if(!modal.open)modal.showModal();
}
function select(options,value,id){
  return `<label class="select"><select id="${id}" aria-label="${id}">${options.map(([v,label])=>`<option value="${v}" ${v==value?'selected':''}>${label}</option>`).join('')}</select>${icon('down',16)}</label>`;
}
function number(id,n,max=10000){
  return `<input type="number" aria-label="${id}" id="${id}" min="1" max="${max}" step="1" required value="${n}">`;
}
function config(){
  const journeys=['100','010','001','110','011','111'].map(x=>[x,journey([...x].map(Number),true)]);
  const options=[2,3,4,5].map(n=>[n,n+' requests']);
  open('Configure workload',`<form id="config">
  <div class="field"><span>Concurrency</span>${select(options,c.demands.length,'concurrency')}</div>
  ${c.kind==='seat'||c.kind==='wallet'?`<div class="field"><span>${c.kind==='seat'?'Seats per leg (1–5)':'Balance in ₹'}</span>${number('capacity',c.capacity,c.kind==='seat'?5:10000)}</div>`:''}
  <div class="fields">${Array.from({length:5},(_,i)=>{
    const a=c.demands[i]??spec().demands[i];
    return `<div class="field request" data-i="${i}"><strong class="actor${letters[i]}">Request ${letters[i]}</strong>${c.kind==='seat'?select(journeys,a.join(''),'trip'+i):c.kind==='wallet'?number('debit'+i,a[0]):c.kind==='counter'?'+1 view':'evt_418'}</div>`;
  }).join('')}</div>
  <p class="help">Each request takes three steps. The new replay starts in round-robin order.</p>
  <div class="bottom"><button type="button" data-act="defaults">Reset defaults</button><button class="primary">Run analysis</button></div></form>`);
  const change=()=>$$('.request').forEach(a=>{
    a.hidden=Number(a.dataset.i)>=Number($('#concurrency').value);
    const input=a.querySelector('input');if(input)input.disabled=a.hidden;
  });
  change();$('#concurrency').onchange=change;
  $('#config').onsubmit=e=>{
    e.preventDefault();
    const draft=preset(c.kind,Number($('#concurrency').value));
    if($('#capacity'))draft.capacity=Number($('#capacity').value);
    draft.demands=draft.demands.map((a,i)=>c.kind==='seat'?[...$('#trip'+i).value].map(Number):
      c.kind==='wallet'?[Number($('#debit'+i).value)]:a);
    try{validate(draft);}catch{notice('Check the workload values.');return;}
    modal.close();apply(draft,mode);
  };
}
function orders(){
  const s=stats[mode];
  open('Explore schedules',`<p>Every letter advances one request by a step. Enter an order or jump to a passing or failing schedule.</p>
    <form id="custom"><label for="sequence">Execution order</label>
    <div class="inputline"><input id="sequence" autocomplete="off" maxlength="30" value="${order}" spellcheck="false"><button class="primary">Load</button></div>
    <p class="help" id="validation">Use ${letters.slice(0,c.demands.length).split('').join(', ')} exactly three times each.</p></form>
    <div class="field"><b>${labels[mode]}</b>${select([['all','All orders'],['failed','Failed only'],['safe','Passed only']],'all','filter')}</div>
    <div class="rank"><label for="rank">Order</label>${number('rank',1,s.total)}<span id="of"></span><button class="outline" data-act="rank">Go</button></div>
    <div id="choices"></div><p class="help">Counted ${fmt(s.total)} orders in ${fmt(s.states)} distinct states. Each request keeps its internal order. Counts do not predict real-world probabilities.</p>`);
  const update=()=>{
    const filter=$('#filter').value;
    const size=filter==='all'?s.total:filter==='failed'?s.failed:s.total-s.failed;
    $('#of').textContent='of '+fmt(size);$('#rank').max=size;$('#rank').value=1;
    $('[data-act="rank"]').disabled=!size;$('#rank').disabled=!size;
    const ids=[...new Set(Array.from({length:Math.min(size,8)},(_,i)=>Math.round(i*(size-1)/Math.max(1,Math.min(size,8)-1))))];
    $('#choices').innerHTML=ids.map(rank=>{
      const seq=s.at(rank,filter),bad=replay(c,seq,mode).at(-1).bad;
      return `<button data-act="order" data-order="${seq}"><small>#${fmt(rank+1)}</small><code>${seq}</code><span class="${bad?'negative':'positive'}">${bad?'Failed':'Passed'}</span></button>`;
    }).join('')||'<p>No orders match this filter.</p>';
  };
  $('#filter').onchange=update;update();
  $('#custom').onsubmit=e=>{
    e.preventDefault();
    const seq=$('#sequence').value.toUpperCase().replace(/\s/g,'');
    if(!validOrder(c,seq)){
      $('#validation').classList.add('negative');$('#sequence').focus();return;
    }
    modal.close();apply(c,mode,seq);
  };
}
async function copy(value,b){
  try{await navigator.clipboard.writeText(value);if(b&&modal.open)b.textContent='Copied';else notice('Copied to clipboard');}
  catch{open('Copy manually','<textarea readonly rows="5"></textarea>');$('textarea').value=value;$('textarea').select();}
}
function setMode(m){
  apply(c,m,order);
  if(m==='atomic')notice('Same schedule replayed with atomic writes.');
}
function dispatch(b){
  const action=b.dataset.act;
  switch(action){
    case 'home': if(modal.open)modal.close();window.scrollTo({top:0,behavior:'smooth'});break;
    case 'close':modal.close();break;
    case 'prev':seek(cursor-1);break;
    case 'next':seek(cursor+1);break;
    case 'reset':seek(0);$('#canvas').scrollLeft=0;break;
    case 'play':play();break;
    case 'replay':play(true);break;
    case 'tick':seek(Number(b.dataset.tick));break;
    case 'fix':setMode(mode==='atomic'?'unsafe':'atomic');break;
    case 'mode':setMode(b.dataset.mode);break;
    case 'shuffle':{
      const s=stats[mode];
      let seq=s.at(Math.floor(Math.random()*s.total));
      if(seq===order)seq=s.at(order===s.at(0)?1:0);
      apply(c,mode,seq);notice('Loaded schedule '+seq);break;
    }
    case 'log':case 'sql':case 'state':view=action;drawDetails();break;
    case 'copySQL':copy($('pre code').textContent);break;
    case 'configure':config();break;
    case 'defaults':modal.close();apply(preset(c.kind));break;
    case 'orders':orders();break;
    case 'nearest':counterfactual();break;
    case 'order':modal.close();apply(c,mode,b.dataset.order);break;
    case 'rank':{
      if(!$('#rank').reportValidity())return;
      const seq=stats[mode].at(Number($('#rank').value)-1,$('#filter').value);
      modal.close();apply(c,mode,seq);break;
    }
    case 'expand':{
      const expanded=$('.layout').classList.toggle('expanded');
      b.title=expanded?'Restore layout':'Expand timeline';b.setAttribute('aria-label',b.title);
      b.innerHTML=icon(expanded?'close':'expand');drawGraph();break;
    }
    case 'scenarios': open('Choose a scenario',`<div class="scenarios">${Object.entries(scenarios).map(([kind,s])=>`<button data-act="scenario" data-kind="${kind}" aria-pressed="${kind===c.kind}">${icon(s.icon,24)}<div><strong>${s.title}</strong><small>${s.intro}</small></div>${kind===c.kind?icon('check'):''}</button>`).join('')}</div>`);break;
    case 'scenario':modal.close();apply(preset(b.dataset.kind));break;
    case 'guide':open('How Raceframe works',`<article>
      <h3>Replay a race</h3><p>Each colored lane represents one request. Read stores a snapshot, Check decides whether to proceed, and Write changes the database or skips a rejected request. Select a node or log row to inspect that moment.</p>
      <h3>Try to break the fix</h3><p>Recheck refreshes the snapshot at step two. A different request can still write before step three. Atomic write puts the guard or increment inside a single statement. Open SQL to compare the queries.</p>
      <h3>Current invariant</h3><p>${({seat:'Each leg has its own seat inventory. Bhopal (BPL), Jhansi (JHS), Agra (AGC) and Delhi (NDLS) form a simulated route. Adjacent trips may reuse capacity. No leg can go below zero. The model counts available seats per leg, not assigned seat numbers for a multi-seat coach.',wallet:'The balance must stay nonnegative. Values are simulated integer rupees.',webhook:'A repeated event key may create at most one credit row. External payment calls are outside this model.',counter:'The number of views must match completed increments.'})[c.kind]}</p>
      <h3>What the counts prove</h3><p>Raceframe counts all legal orders for two to five requests. It reuses equivalent states and counts skipped writes as steps to compare policies. These counts describe this model alone. They do not measure live traffic, crashes, retries outside the workload or database isolation levels.</p>
      <h3>Reproduce locally</h3><p>Export test runs all three policies against in-memory SQLite, one statement at a time. It checks the values after each step, including the expected failure in a broken schedule.</p>
      <p class="help">Space plays or pauses. Left and right step through the replay. Esc closes a dialog.</p>
      </article>`);break;
    case 'share':
      open('Share replay',`<p>This link includes the workload, write policy, order and current step. Use simulated data only.</p><div class="inputline"><input aria-label="Replay link" id="link" readonly><button data-act="copy" class="primary">Copy link</button></div>`);
      $('#link').value=location.origin+location.pathname+'#'+runLink();$('#link').onfocus=e=>e.target.select();break;
    case 'copy':copy($('#link').value,b);break;
    case 'export':open('Export SQLite test',`<p>Replay <code>${order}</code> against three write policies. The test compares SQLite with the model after every step and checks that the atomic fix preserves the rule.</p>
      <div class="command"><code>node --test raceframe.test.mjs</code><button data-act="command" title="Copy command" aria-label="Copy command">${icon('copy',16)}</button></div><p class="help">Requires Node.js 24 or later. No packages or external database needed. A passing test means the expected outcomes reproduced.</p>
      <div class="bottom"><button data-act="copyTest">Copy test code</button><button class="primary" data-act="download">${icon('export')}Download test</button></div>`);break;
    case 'copyTest':copy(generate(c,order),b);break;
    case 'download':{
      const a=document.createElement('a');
      a.download='raceframe.test.mjs';
      a.href='/api/test?run='+runLink();
      modal.append(a);
      a.click();
      a.remove();
      break;
    }
    case 'command':copy('node --test raceframe.test.mjs',b);break;
  }
}
document.addEventListener('click',e=>{const b=e.target.closest('button[data-act]');if(b)dispatch(b);});
$('#seek').oninput=e=>seek(Number(e.target.value));
$('#speed').onchange=()=>{if(timer){stop();play();}};
document.addEventListener('keydown',e=>{
  if(modal.open||e.altKey||e.metaKey||e.ctrlKey||e.target.closest('input,button,select,textarea,a'))return;
  if(e.key===' '){e.preventDefault();play();}
  if(e.key==='ArrowLeft')seek(cursor-1);
  if(e.key==='ArrowRight')seek(cursor+1);
});
window.addEventListener('hashchange',loadHash);
window.addEventListener('resize',drawGraph);
loadHash();

function counterfactual(){
  const failed=frames.at(-1).bad;
  const target=nearest(c,order,mode);
  if(!target){notice('No opposite outcome for this workload.');return;}
  const alternate=replay(c,target.order,mode);
  const first=alternate.findIndex((f,k)=>f.id!==order[k]);
  const describe=f=>`Request ${f.id} · ${eventName(f)}`;
  const strip=(seq,bad)=>`<div class="compare"><b class="${bad?'negative':'positive'}">${bad?'Failed':'Passed'}</b><div>${[...seq].map((id,k)=>`<span class="actor${id} ${frames[k].id!==alternate[k].id||frames[k].phase!==alternate[k].phase?'change':''}">${id}</span>`).join('')}</div></div>`;
  open('Nearest '+(failed?'safe':'failing')+' schedule',`<p>The smallest change that flips this outcome takes <b>${target.cost} adjacent swap${target.cost===1?'':'s'}</b>. Each request still executes in its own original order.</p>
    ${strip(order,failed)}${strip(target.order,!failed)}
    <p>At step ${first+1}, run <b>${describe(alternate[first])}</b> in place of <b>${describe(frames[first])}</b>. Highlighted letters show all changed positions.</p>
    <p class="help">The workload and write policy stay the same. A safe order alone cannot prevent a race.</p>
    <div class="bottom"><button data-act="close">Keep current</button><button class="primary" data-act="order" data-order="${target.order}">Load ${failed?'safe':'failing'} order</button></div>`);
}
