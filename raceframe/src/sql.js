// Standalone by design. This function is also included verbatim in a
// portable node:test export. Values are bound, never substituted into SQL.
export function statements(kind, atomic) {
  if(kind==='seat') return {
    schema:'CREATE TABLE seats (id INTEGER PRIMARY KEY, leg1 INTEGER, leg2 INTEGER, leg3 INTEGER)',
    seed:'INSERT INTO seats VALUES (12, ?, ?, ?)',
    read:'SELECT leg1, leg2, leg3 FROM seats WHERE id = 12',
    write:'UPDATE seats SET leg1 = leg1 - ?1, leg2 = leg2 - ?2, leg3 = leg3 - ?3\nWHERE id = 12' +
      (atomic?'\n  AND (?1 = 0 OR leg1 >= ?1)\n  AND (?2 = 0 OR leg2 >= ?2)\n  AND (?3 = 0 OR leg3 >= ?3)':'')
  };
  if(kind==='wallet') return {
    schema:'CREATE TABLE wallets (id INTEGER PRIMARY KEY, balance INTEGER)',
    seed:'INSERT INTO wallets VALUES (1, ?)',
    read:'SELECT balance FROM wallets WHERE id = 1',
    write:'UPDATE wallets SET balance = balance - ?1\nWHERE id = 1'+(atomic?' AND balance >= ?1':'')
  };
  if(kind==='webhook') return {
    schema:'CREATE TABLE credits (event TEXT NOT NULL'+(atomic?' UNIQUE':'')+')',
    read:"SELECT 1 - count(*) AS remaining FROM credits WHERE event = 'evt_418'",
    write:"INSERT INTO credits (event) VALUES ('evt_418')"+(atomic?'\nON CONFLICT(event) DO NOTHING':'')
  };
  return {
    schema:'CREATE TABLE visits (id INTEGER PRIMARY KEY, views INTEGER)',
    seed:'INSERT INTO visits VALUES (1, ?)',
    read:'SELECT views FROM visits WHERE id = 1',
    write:'UPDATE visits SET views = '+(atomic?'views + 1':'?1')+' WHERE id = 1'
  };
}

export function runSQLite(DatabaseSync, c, order, mode) {
  const db=new DatabaseSync(':memory:');
  try {
    const atomic=mode==='atomic', counter=c.kind==='counter';
    const sql=statements(c.kind,atomic);
    db.exec(sql.schema);
    if(sql.seed) db.prepare(sql.seed).run(...c.demands[0].map(()=>c.capacity));
    const read=db.prepare(sql.read), write=db.prepare(sql.write);
    const pc=c.demands.map(()=>0), snapshots=[], allowed=[], frames=[];
    for(const id of order) {
      const i='ABCDE'.indexOf(id), phase=pc[i]++, amount=c.demands[i];
      let committed=false;
      if(phase===0 || (phase===1 && mode==='recheck')) snapshots[i]=Object.values(read.get());
      if(phase===1) allowed[i]=counter || amount.every((n,k)=>n===0 || snapshots[i][k]>=n);
      if(phase===2 && allowed[i]) {
        let params=[];
        if(counter && !atomic) params=[snapshots[i][0]+1];
        if(c.kind==='seat'||c.kind==='wallet') params=amount;
        // SQLite's numbered parameters are named bindings in node:sqlite.
        const args=Object.fromEntries(params.map((n,k)=>['?'+(k+1),n]));
        committed=(params.length?write.run(args):write.run()).changes===1;
      }
      const values=Object.values(read.get());
      const bad=counter ? values[0]!==pc.filter(x=>x===3).length : values.some(v=>v<0);
      frames.push({values,committed,bad});
    }
    return frames;
  } finally { db.close(); }
}
