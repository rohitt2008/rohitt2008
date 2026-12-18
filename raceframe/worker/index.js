// This entry is linked by scripts/build.mjs. All assets are shipped in the
// Worker bundle, with zero runtime package imports or outbound fetches.
import {decode} from '../src/model.js';
import {generate} from '../src/export.js';
import {assets} from './assets.js';

const headers={
  'Content-Security-Policy': "default-src 'none'; script-src 'self'; style-src 'self'; font-src 'self'; img-src 'self'; connect-src 'self'; frame-ancestors 'none'; base-uri 'none'; form-action 'none'; object-src 'none'",
  'X-Content-Type-Options':'nosniff', 'Referrer-Policy':'no-referrer',
  'Permissions-Policy':'camera=(), microphone=(), geolocation=()',
  'X-Frame-Options':'DENY','Cross-Origin-Resource-Policy':'same-origin',
  'Cache-Control':'no-store'
};

export function limiter(max=30,windowMs=60000) {
  // Defense in depth per isolate. Not a distributed DDoS protection service.
  const windows=new Map();
  return (key,now)=>{
    let record=windows.get(key);
    if(!record||now>=record.end) {
      if(windows.size>=2048) windows.delete(windows.keys().next().value);
      record={hits:0,end:now+windowMs};
      windows.set(key,record);
    }
    return ++record.hits<=max;
  };
}
const allow=limiter();
function send(data,type,status=200,extra={}) {
  return new Response(data,{status,headers:{...headers,'Content-Type':type,...extra}});
}
const message=(error,status,extra)=>send(JSON.stringify({error}),'application/json',status,extra);
async function route(request) {
  const url=new URL(request.url);
  if(!['GET','HEAD'].includes(request.method)) return message('Read only',405,{'Allow':'GET, HEAD'});
  if(url.pathname==='/healthz') return send('{"ok":true,"format":1}','application/json');
  if(url.pathname==='/api/test') {
    const origin=request.headers.get('Origin');
    if((origin&&origin!==url.origin)||request.headers.get('Sec-Fetch-Site')==='cross-site')
      return message('Same-origin requests only',403);
    if(!allow(request.headers.get('CF-Connecting-IP')||'shared',Date.now()))
      return message('Try again in one minute',429,{'Retry-After':'60'});
    if(url.search.length>120) return message('Request too large',414);
    let input;
    try {
      input=decode(url.searchParams.get('run'));
      if(url.searchParams.size!==1) throw Error();
    } catch {return message('Invalid run',400);}
    return send(generate(input.c,input.order),'text/plain; charset=utf-8',200,
      {'Content-Disposition':'attachment; filename="raceframe.test.mjs"'});
  }
  const item=Object.hasOwn(assets,url.pathname)?assets[url.pathname]:null;
  if(!item) return message('Not found',404);
  const [type,bytes,etag]=item;
  const cache={'Cache-Control':type==='font/woff'?'public, max-age=86400':'public, max-age=0, must-revalidate',ETag:etag};
  if(request.headers.get('If-None-Match')===etag) return send(null,type,304,cache);
  return send(Uint8Array.from(atob(bytes),x=>x.charCodeAt(0)),type,200,cache);
}
export default {
  async fetch(request) {
    const start=Date.now();
    try {
      const response=await route(request);
      if(response.status>=400||new URL(request.url).pathname==='/api/test')
        console.info(JSON.stringify({event:'request',status:response.status,ms:Date.now()-start}));
      if(request.method==='HEAD') return new Response(null,{headers:response.headers,status:response.status});
      return response;
    } catch {
      const id=crypto.randomUUID();
      console.error(JSON.stringify({event:'handler_failed',id}));
      return message('Request failed. Reference '+id,500);
    }
  }
};
