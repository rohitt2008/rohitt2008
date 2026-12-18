import test from 'node:test';
import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import {mkdtempSync,rmSync,writeFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import '../scripts/build.mjs';
const {default:worker,limiter}=await import('../dist/server/index.js');
const req=(p,opts={})=>worker.fetch(new Request('https://raceframe.example'+p,opts));
const url='/api/test?run=v1.seat.1.110-011.unsafe.ABABAB.6';
test('GET assets enforce CSP, nosniff, no CORS wildcard and validator cache',async()=>{
  for(const path of ['/','/app.js','/style.css','/icons.js','/model.js','/regular.woff','/bold.woff','/logo.svg','/sql.js','/export.js']){
    const r=await req(path);
    assert.equal(r.status,200);assert.match(r.headers.get('content-security-policy'),/script-src 'self'/);
    assert.equal(r.headers.get('x-content-type-options'),'nosniff');
    assert.equal(r.headers.get('access-control-allow-origin'),null);
    assert.equal((await req(path,{headers:{'if-none-match':r.headers.get('etag')}})).status,304);
    assert.ok((await r.arrayBuffer()).byteLength>50);
  }
});
test('valid export runs in a clean directory without dependencies',async()=>{
  const dir=mkdtempSync(join(tmpdir(),'raceframe-'));
  try {
    const r=await req(url);
    assert.equal(r.status,200);assert.match(r.headers.get('content-disposition'),/attachment/);
    assert.equal(r.headers.get('cache-control'),'no-store');
    const testPath=join(dir,'raceframe.test.mjs');
    writeFileSync(testPath,await r.text());
    const env={...process.env}; delete env.NODE_TEST_CONTEXT;
    const result=execFileSync(process.execPath,['--test','--test-reporter=tap',testPath],{cwd:dir,encoding:'utf8',env});
    assert.match(result,/# pass 3/);
  }finally{rmSync(dir,{recursive:true,force:true});}
});
test('health, empty HEAD, blocked origins, verbs and unknown files',async()=>{
  assert.equal((await req('/healthz')).status,200);
  assert.equal(await (await req('/',{method:'HEAD'})).text(),'');
  assert.equal((await req(url,{headers:{origin:'https://other.example'}})).status,403);
  assert.equal((await req(url,{headers:{'sec-fetch-site':'cross-site'}})).status,403);
  assert.equal((await req(url,{method:'POST'})).status,405);
  for(const p of ['/.env','/.git/config','/unknown','/package.json'])assert.equal((await req(p)).status,404);
});
test('invalid exports stop before generation and never echo input',async()=>{
  for(const path of ['/api/test','/api/test?run=%3Cscript%3E',url+'&extra=1',url+'&run=a']){
    const r=await req(path);assert.equal(r.status,400);assert.doesNotMatch(await r.text(),/script/);
  }
  assert.equal((await req('/api/test?run='+'a'.repeat(121))).status,414);
});
test('request limits isolate keys and reset at the window edge',()=>{
  const pass=limiter(2,1000);
  assert.ok(pass('a',0));assert.ok(pass('a',1));assert.ok(!pass('a',999));
  assert.ok(pass('b',999));assert.ok(pass('a',1000));
});
test('API throttles excess generation with a retry hint',async()=>{
  const options={headers:{'cf-connecting-ip':'192.0.2.5'}};
  for(let i=0;i<30;i++)assert.equal((await req(url,options)).status,200);
  const r=await req(url,options);assert.equal(r.status,429);assert.equal(r.headers.get('retry-after'),'60');
});
test('every control declared in shipped templates has a dispatcher branch',async()=>{
  const js=await (await req('/app.js')).text();
  const html=await (await req('/')).text();
  const buttons=[...(html+js).matchAll(/data-act="([A-Za-z]+)"/g)].map(m=>m[1]);
  assert.ok(buttons.length>25);
  for(const action of new Set(buttons)) assert.ok(js.includes("case '"+action+"':"),action);
});
