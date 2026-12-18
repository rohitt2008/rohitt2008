import test from 'node:test';
import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import {scenarios,modes,explore,nearest,encode,decode,validate,preset,roundRobin,replay} from '../src/model.js';
import {runSQLite} from '../src/sql.js';

// Independent permutation oracle. Deliberately no memoization or unranking.
function* all(remaining, prefix='') {
  if(remaining.every(n=>n===0)) yield prefix;
  for(const [i,n] of remaining.entries()) if(n){
    const next=remaining.slice();next[i]--;
    yield* all(next,prefix+'ABCDE'[i]);
  }
}
function sqlMatches(c,order,mode){
  const frames=replay(c,order,mode);
  const actual=runSQLite(DatabaseSync,c,order,mode);
  assert.deepEqual(actual,frames.map(({after,bad})=>({values:after.values,committed:after.committed,bad})));
  return actual.at(-1).bad;
}
function distance(a,b) {
  const queue=[...a];let n=0;
  for(const ch of b) {const i=queue.indexOf(ch);n+=i;queue.splice(i,1);}
  return n;
}
for(const k of Object.keys(scenarios)){
  for(const m of modes) {
    test(k+' · '+m+' · differential SQLite, rank, nearest outcome',()=>{
      const c=preset(k), s=explore(c,m), schedules=[...all([3,3])];
      const bad=[],good=[];
      for(const [i,o] of schedules.entries()){
        (sqlMatches(c,o,m)?bad:good).push(o);
        assert.equal(s.at(i),o);
      }
      assert.equal(s.failed,bad.length);
      assert.equal(s.failed,({unsafe:18,recheck:12,atomic:0})[m]);
      assert.equal(s.total,20);
      bad.forEach((o,i)=>assert.equal(s.at(i,'failed'),o));
      good.forEach((o,i)=>assert.equal(s.at(i,'safe'),o));
      for(const o of schedules){
        const other=bad.includes(o)?good:bad, result=nearest(c,o,m);
        if(!other.length){assert.equal(result,null);continue;}
        assert.ok(other.includes(result.order));
        assert.equal(result.cost,Math.min(...other.map(t=>distance(o,t))));
        assert.equal(distance(o,result.order),result.cost);
      }
    });
    test(k+' · '+m+' · three requests vs exhaustive enumeration',()=>{
      const c=preset(k,3),s=explore(c,m);
      let failed=0,n=0;
      for(const o of all([3,3,3])) {
        if(replay(c,o,m).at(-1).bad)failed++;
        n++;
      }
      assert.equal(n,1680);assert.equal(s.total,n);
      assert.equal(s.failed,failed);
      if(m==='atomic')assert.equal(failed,0);
    });
    test(k+' · '+m+' · five-request boundaries and round trip',()=>{
      const c=preset(k,5),s=explore(c,m);
      assert.equal(s.total,168168000);
      assert.equal(s.at(0),'AAABBBCCCDDDEEE');
      assert.equal(s.at(s.total-1),'EEEDDDCCCBBBAAA');
      assert.throws(()=>s.at(s.total));assert.throws(()=>s.at(-1));
      if(m==='atomic')assert.equal(s.failed,0);
      for(const o of [s.at(0),s.at(8127051),s.at(s.total-1),roundRobin(c)]){
        assert.deepEqual(decode(encode(c,m,o,7)),{c,mode:m,order:o,cursor:7});
        sqlMatches(c,o,m);
      }
    });
  }
}
test('nonoverlapping journeys can reuse one seat',()=>{
  const c={kind:'seat',capacity:1,demands:[[1,1,0],[0,0,1]]};
  for(const m of modes) {
    assert.equal(explore(c,m).failed,0);
    assert.equal(sqlMatches(c,'ABABAB',m),false);
    assert.deepEqual(replay(c,'ABABAB',m).at(-1).after.values,[0,0,0]);
  }
});
test('atomic multi-leg guard makes no partial change',()=>{
  const frames=runSQLite(DatabaseSync,preset(),'ABABAB','atomic');
  assert.deepEqual(frames[5].values,[0,0,1]);
  assert.equal(frames[5].committed,false);
});
test('matching wallet funds succeed exactly, oversized requests are skipped',()=>{
  for(const capacity of [1000,1200,1201,1]){
    const c={...preset('wallet'),capacity};
    for(const m of modes) {
      sqlMatches(c,roundRobin(c),m);
      if(capacity!==1000)assert.equal(explore(c,m).failed,0);
    }
  }
});
test('unequal per-leg demands match SQLite on every three-request schedule',()=>{
  const c={kind:'seat',capacity:2,demands:[[1,1,0],[0,1,1],[0,1,0]]};
  for(const m of modes){
    let failed=0;
    for(const order of all([3,3,3]))if(sqlMatches(c,order,m))failed++;
    assert.equal(explore(c,m).failed,failed);
    if(m==='atomic')assert.equal(failed,0);
  }
});
test('malformed, ambiguous and oversized workloads rejected',()=>{
  for(const v of [null,{},[],{...preset(),kind:'__proto__'},{...preset(),capacity:Infinity},
    {...preset(),demands:[[1,0,1],[0,1,1]]},{...preset(),demands:Array(6).fill([1,0,0])},
    {...preset(),kind:'wallet',demands:[[0],[2]]},{...preset(),cmd:'unknown'}])assert.throws(()=>validate(v));
  for(const v of ['v2','v1.seat.1.110-011.unsafe.AAB.3','v1.seat.1.110-011.unsafe.ABABAB.-2',
    'v1.seat.1.110-011.bad.ABABAB.5','v1.seat.1.110-011.unsafe.ABABAB.5.1','A'.repeat(200)])assert.throws(()=>decode(v));
});
