import {preset,scenarios,modes,explore,roundRobin,nearest} from '../src/model.js';
const rows=[];
for(const kind of Object.keys(scenarios)) for(const mode of modes){
  const c=preset(kind,5);
  const start=performance.now(), {total,failed,states}=explore(c,mode);
  const elapsed=performance.now()-start;
  const nearestFlip=nearest(c,roundRobin(c),mode);
  rows.push({kind,mode,total,failed,states,ms:elapsed.toFixed(2),swaps:nearestFlip?.cost??'none'});
}
console.table(rows);
