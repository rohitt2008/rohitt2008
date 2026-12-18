import {sourceBundle} from './source.mjs';
import {readFileSync,writeFileSync,mkdirSync,existsSync,copyFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
const inputs = {
  '/':['web/index.html','text/html; charset=utf-8'],
  '/style.css':['web/style.css','text/css; charset=utf-8'],
  '/app.js':['web/app.js','text/javascript; charset=utf-8'],
  '/icons.js':['web/icons.js','text/javascript; charset=utf-8'],
  '/model.js':['src/model.js','text/javascript; charset=utf-8'],
  '/sql.js':['src/sql.js','text/javascript; charset=utf-8'],
  '/export.js':['src/export.js','text/javascript; charset=utf-8'],
  '/logo.svg':['web/logo.svg','image/svg+xml'],
  '/regular.woff':['web/fonts/400Regular.woff','font/woff'],
  '/bold.woff':['web/fonts/700Bold.woff','font/woff'],
  '/fonts-license.txt':['web/fonts/OFL.txt','text/plain; charset=utf-8']
};
const assets={};
for (const [url,[file,mime]] of Object.entries(inputs)){
  const bytes=readFileSync(file);
  const etag='"'+createHash('sha256').update(bytes).digest('hex')+'"';
  assets[url]=[mime,bytes.toString('base64'),etag];
}
const archive=sourceBundle();
if(archive) {
  assets['/raceframe-source.zip']=['application/zip',archive.toString('base64'),'"'+createHash('sha256').update(archive).digest('hex')+'"'];
  mkdirSync('dist',{recursive:true}); writeFileSync('dist/raceframe-source.zip',archive);
} else {
  const html=Buffer.from(assets['/'][1],'base64').toString().replace(/<a id="sourceLink".*?<\/a>/,'');
  assets['/'][1]=Buffer.from(html).toString('base64');
  assets['/'][2]='"'+createHash('sha256').update(html).digest('hex')+'"';
}
// Only local, single-line, named imports between these known ES modules.
const source=['src/model.js','src/sql.js','src/export.js','worker/index.js']
  .map(file=>readFileSync(file,'utf8').replace(/^import [^\n]+;$/gm,'')).join('\n');
mkdirSync('dist/server',{recursive:true});
writeFileSync('dist/server/index.js','const assets='+JSON.stringify(assets)+';\n'+source);
if(existsSync('.openai/hosting.json')){
  mkdirSync('dist/.openai',{recursive:true});
  copyFileSync('.openai/hosting.json','dist/.openai/hosting.json');
}
console.log('Built Raceframe');
