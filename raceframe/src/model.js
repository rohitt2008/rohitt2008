// A request is a three-step state machine. The schedule names one
// request per tick. On a rejection we keep its final tick as a no-op,
// so every policy can replay exactly the same schedule.
export const letters = 'ABCDE';
export const stops = ['Bhopal', 'Jhansi', 'Agra', 'Delhi'];
export const modes = ['unsafe', 'recheck', 'atomic'];
export const scenarios = {
  seat: {
    title: 'Double-booked seat', icon: 'train', tag: 'Overlapping trips',
    intro: 'Two passengers try to book the last seat on overlapping train journeys.',
    resource: 'Seat 12A', unit: 'seats', action: 'Book', effect: 'Booked',
    hint: 'Subtract only if every leg still has room, in one SQL statement.',
    capacity: 1, demands: [[1,1,0],[0,1,1],[1,0,0],[0,0,1],[1,1,1]]
  },
  wallet: {
    title: 'Wallet overdraft', icon: 'wallet', tag: 'Check then act',
    intro: 'Two withdrawals pass the balance check before either debit is posted.',
    resource: 'Wallet', unit: 'rupees', action: 'Debit', effect: 'Debited',
    hint: 'Guard the debit with a balance check inside the UPDATE.',
    capacity: 1000, demands: [[700],[500],[400],[300],[200]]
  },
  webhook: {
    title: 'Duplicate webhook', icon: 'bolt', tag: 'Idempotency',
    intro: 'Two deliveries of the same event both try to issue a credit.',
    resource: 'evt_418', unit: 'credits', action: 'Credit', effect: 'Credited',
    hint: 'Claim the event key once with a unique constraint and handle the conflict.',
    capacity: 1, demands: [[1],[1],[1],[1],[1]]
  },
  counter: {
    title: 'Lost update', icon: 'hash', tag: 'Stale writes',
    intro: 'Two workers increment the same counter using stale snapshots.',
    resource: 'Page views', unit: 'views', action: 'Write', effect: 'Written',
    hint: 'Increment the stored counter directly instead of replacing it with a snapshot.',
    capacity: 0, demands: [[1],[1],[1],[1],[1]]
  }
};
export function preset(kind = 'seat', n = 2) {
  const s = scenarios[kind];
  return {kind, capacity:s.capacity, demands:s.demands.slice(0,n).map(a=>[...a])};
}

export function validate(c) {
  if (!c || typeof c !== 'object' || Array.isArray(c) ||
      Object.keys(c).sort().join(',') !== 'capacity,demands,kind' ||
      typeof c.kind !== 'string' || !Object.hasOwn(scenarios,c.kind)) throw Error('Unknown scenario');
  const {kind,capacity,demands} = c;
  const max = kind==='seat'?5:kind==='wallet'?10000:scenarios[kind].capacity;
  if (!Number.isInteger(capacity) || capacity < (kind==='counter'?0:1) || capacity>max ||
      !Array.isArray(demands) || demands.length<2 || demands.length>5) throw Error('Invalid workload size');
  for (const a of demands) {
    if(!Array.isArray(a) || !a.every(Number.isInteger)) throw Error('Invalid request');
    if(kind==='seat'){
      if(a.length!==3 || !['100','010','001','110','011','111'].includes(a.join(''))) throw Error('Invalid journey');
    } else if(a.length!==1 || a[0]<1 || a[0]>(kind==='wallet'?10000:1)) throw Error('Invalid quantity');
  }
  return c;
}

export function validOrder(c, order) {
  return typeof order==='string' && order.length===3*c.demands.length &&
    c.demands.every((_,i)=>order.split(letters[i]).length===4);
}
export const roundRobin = c => letters.slice(0,c.demands.length).repeat(3);
export const init = c => ({
  pc:c.demands.map(()=>0), local:c.demands.map(()=>0),
  values:c.demands[0].map(()=>c.capacity)
});

export function violated(c,s) {
  return c.kind==='counter' ? s.values[0]!==s.pc.filter(p=>p===3).length : s.values.some(v=>v<0);
}
export function step(c,s,i,mode) {
  const pc = s.pc.slice(), local = s.local.slice(), demand = c.demands[i];
  let values = s.values;
  const phase = pc[i]++;
  const counter = c.kind==='counter';
  const read = () => counter ? values[0] : +values.every((v,k)=>!demand[k] || v>=demand[k]);
  let committed = false;
  if(phase===0 || (phase===1 && mode==='recheck')) local[i] = read();
  if(phase===2) {
    if(counter) {
      values=[(mode==='atomic'?values[0]:local[i])+1];
      committed=true;
    } else if(local[i] && (mode!=='atomic' || read())) {
      values=values.map((v,k)=>v-demand[k]);
      committed=true;
    }
    // The snapshot is dead after the write. Clearing it merges histories.
    local[i]=0;
  }
  return {pc,local,values,committed};
}
export function replay(c,order,mode='unsafe') {
  validate(c);
  if(!modes.includes(mode)||!validOrder(c,order)) throw Error('Invalid replay');
  let state=init(c);
  return [...order].map((id,index)=>{
    const i=letters.indexOf(id), before=state;
    state=step(c,before,i,mode);
    return {index,id,i,phase:before.pc[i],before,after:state,bad:violated(c,state)};
  });
}

// Memoize a DAG of equivalent suffixes. Counts are for labelled schedules,
// not unique database outcomes. n <= 5 keeps all counts exactly representable.
export function explore(c,mode='unsafe') {
  validate(c);
  if(!modes.includes(mode)) throw Error('Invalid policy');
  const memo=new Map();
  const keyOf=s=>s.pc.join('')+'|'+s.local.join(',')+'|'+s.values.join(',');
  function count(s) {
    const key=keyOf(s);
    if(memo.has(key)) return memo.get(key);
    let total=0,failed=0;
    for(let i=0;i<s.pc.length;i++) if(s.pc[i]<3) {
      const next=count(step(c,s,i,mode));
      total+=next.total;
      failed+=next.failed;
    }
    if(!total){total=1; failed=Number(violated(c,s));}
    const result={total,failed};
    memo.set(key,result);
    return result;
  }
  const root=count(init(c));
  // Rank-select one schedule in lexicographic order without enumerating its peers.
  function at(rank,filter='all') {
    if(!['all','failed','safe'].includes(filter)) throw Error('Unknown filter');
    const size=r=>filter==='all'?r.total:filter==='failed'?r.failed:r.total-r.failed;
    if(!Number.isInteger(rank)||rank<0||rank>=size(root)) throw Error('Rank out of range');
    let s=init(c), order='';
    while(order.length<c.demands.length*3) {
      for(let i=0;i<s.pc.length;i++) if(s.pc[i]<3) {
        const next=step(c,s,i,mode), n=size(count(next));
        if(rank<n){s=next;order+=letters[i];break;}
        rank-=n;
      }
    }
    return order;
  }
  return {...root,states:memo.size,at};
}

// Stable compact share format. No scripts, SQL or personal data are accepted.
export function encode(c,mode,order,cursor) {
  return ['v1',c.kind,c.capacity,c.demands.map(a=>a.join('')).join('-'),mode,order,cursor].join('.');
}
export function decode(str) {
  if(typeof str!=='string'||str.length>100) throw Error('Bad link');
  const [v,kind,n,d,mode,order,t,...extra]=str.split('.');
  if(v!=='v1'||extra.length||!d||!modes.includes(mode)) throw Error('Unsupported link');
  const c=validate({kind,capacity:Number(n),demands:d.split('-').map(a=>kind==='seat'?[...a].map(Number):[Number(a)])});
  const cursor=Number(t);
  if(!validOrder(c,order)||!Number.isInteger(cursor)||cursor<0||cursor>order.length||
    encode(c,mode,order,cursor)!==str) throw Error('Invalid schedule');
  return {c,mode,order,cursor};
}

// Shortest edit path to the opposite outcome. A request's kth event in
// the target must match its kth event in the input (fixed program order).
// Pulling an event past d unconsumed predecessors costs d adjacent swaps.
// Only the consumed per-actor counts affect future costs, so the same DAG
// key works for min-plus DP as for path counting.
export function nearest(c,order,mode) {
  const goal = !replay(c,order,mode).at(-1).bad;
  const positions=c.demands.map((_,i)=>[...order].flatMap((id,k)=>id===letters[i]?[k]:[]));
  const memo = new Map();
  function visit(s) {
    const key=s.pc.join('')+'|'+s.local.join(',')+'|'+s.values.join(',');
    if(memo.has(key)) return memo.get(key);
    if(s.pc.every(k=>k===3))return {cost:violated(c,s)===goal?0:Infinity,order:''};
    let best={cost:Infinity,order:''};
    for(let i=0;i<s.pc.length;i++) {
      if(s.pc[i]===3)continue;
      const pos=positions[i][s.pc[i]];
      let swaps=0;
      for(let j=0;j<positions.length;j++)
        for(let k=s.pc[j];k<3&&positions[j][k]<pos;k++) swaps++;
      if(swaps>=best.cost)continue;
      const tail=visit(step(c,s,i,mode));
      if(tail.cost+swaps<best.cost) best={cost:tail.cost+swaps,order:letters[i]+tail.order};
    }
    memo.set(key,best);
    return best;
  }
  const result=visit(init(c));
  return Number.isFinite(result.cost)?result:null;
}
