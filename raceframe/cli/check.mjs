import {DatabaseSync} from 'node:sqlite';
import assert from 'node:assert/strict';
import {decode,explore,modes,replay,preset,roundRobin} from '../src/model.js';
import {runSQLite} from '../src/sql.js';
const input = process.argv[2]?.split('#').pop();
const {c,order}=input ? decode(input) : {c:preset(),order:roundRobin(preset())};
const rows=[];
for(const mode of modes){
  const {failed,total,states}=explore(c,mode);
  const expected=replay(c,order,mode).map(({after,bad})=>({values:after.values,committed:after.committed,bad}));
  const sql=runSQLite(DatabaseSync,c,order,mode);
  assert.deepEqual(sql,expected);
  rows.push({mode,states,total,failed,order,sqlite:sql.at(-1).bad?'Conflict':'Safe'});
}
console.table(rows);
if(rows.at(-1).failed!==0) process.exitCode=1;
