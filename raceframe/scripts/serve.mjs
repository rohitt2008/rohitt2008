import './build.mjs';
import {createServer} from 'node:http';
import worker from '../dist/server/index.js';
const port=Number(process.env.PORT||3000);
const host=process.env.HOST||'0.0.0.0';
createServer({maxHeaderSize:8192,requestTimeout:10000},async(req,res)=>{
  try{
    if(!/^\/(?!\/)/.test(req.url)) throw Error();
    const headers=new Headers(req.headers);
    headers.set('CF-Connecting-IP',req.socket.remoteAddress);
    const request=new Request('http://'+req.headers.host+req.url,{headers,method:req.method});
    const response=await worker.fetch(request);
    res.writeHead(response.status,Object.fromEntries(response.headers));
    res.end(Buffer.from(await response.arrayBuffer()));
  }catch{res.writeHead(400);res.end('Bad request');}
}).listen(port,host,()=>console.log('Raceframe on port '+port));
