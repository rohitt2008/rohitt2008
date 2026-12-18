import {modes, replay} from './model.js';
import {statements, runSQLite} from './sql.js';

// The exported tests include independent SQL operations plus model snapshots.
// A vacuous fix that rejects every write would fail the snapshot comparison.
export function generate(c,order) {
  const fixtures=modes.map(mode=>({
    mode,frames:replay(c,order,mode).map(({after,bad})=>({
      values:after.values, committed:after.committed,bad
    }))
  }));
  return [
    '// Raceframe | SQLite schedule replay. Run with Node.js 24 or later.',
    '// node --test raceframe.test.mjs',
    '// Each letter advances one logical request by one step: read, check, write.',
    '// The reproduction controls statement order, not OS thread timing.',
    "import test from 'node:test';",
    "import assert from 'node:assert/strict';",
    "import {DatabaseSync} from 'node:sqlite';",
    'const config = '+JSON.stringify(c)+';',
    'const order = '+JSON.stringify(order)+';',
    statements.toString(),runSQLite.toString(),
    'const fixtures = '+JSON.stringify(fixtures,null,2)+';',
    'for (const {mode,frames} of fixtures) {',
    "  test(mode + ' replays ' + order, () => {",
    '    const observed = runSQLite(DatabaseSync, config, order, mode);',
    '    assert.deepEqual(observed, frames);',
    "    if(mode==='atomic') assert.ok(observed.every(row=>!row.bad));",
    '  });','}',''
  ].join('\n');
}
