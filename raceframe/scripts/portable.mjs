import {readFileSync,writeFileSync,mkdirSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {Script} from 'node:vm';

const read=p=>readFileSync(p,'utf8');
const uri=(p,mime)=>'data:'+mime+';base64,'+readFileSync(p).toString('base64');
const hash=s=>"'sha256-"+createHash("sha256").update(s).digest("base64")+"'";
const svg=uri('web/logo.svg','image/svg+xml');
const css=read('web/style.css')
  .replace('/regular.woff',uri('web/fonts/400Regular.woff','font/woff'))
  .replace('/bold.woff',uri('web/fonts/700Bold.woff','font/woff'));
const replacements=[
  ["a.href='/api/test?run='+runLink();",
   "a.href=URL.createObjectURL(new Blob([generate(c,order)],{type:'text/plain'}));setTimeout(()=>URL.revokeObjectURL(a.href),30000);"],
  ["location.origin+location.pathname+'#'+runLink()",
   "(location.protocol==='file:'?'https://raceframe.blithepatio64.chatgpt.site/':location.href.split('#')[0])+'#'+runLink()"]
];
let code=['src/model.js','src/sql.js','src/export.js','web/icons.js','web/app.js']
 .map(p=>read(p).replace(/^import [^\n]+;$/gm,'').replace(/^export /gm,'')).join('\n');
for(const [from,to] of replacements) {
  if(!code.includes(from))throw Error('Unexpected source revision');
  code=code.replace(from,to);
}
const script="(()=>{\n'use strict';\n"+code+"\n})();";
new Script(script);
const csp="default-src 'none'; img-src data:; font-src data:; style-src "+hash(css)+"; script-src "+hash(script)+"; base-uri 'none'; form-action 'none'";
let html=read('web/index.html')
 .replace('<meta charset="utf-8">','<meta charset="utf-8"><meta http-equiv="Content-Security-Policy" content="'+csp+'">')
 .replaceAll('/logo.svg',svg)
 .replace('<link rel="stylesheet" href="/style.css">',()=>'<style>'+css+'</style>')
 .replace('<script type="module" src="/app.js"></script>','')
 .replace('href="/" class="brand"','href="#" class="brand"')
 .replace(/<a id="sourceLink".*?<\/a>/,'')
 .replace('</body>',()=>'<script>'+script+'</script>\n</body>')
 .replace('</html>','<!-- Inter font license\n'+read('web/fonts/OFL.txt')+'-->\n</html>');
mkdirSync('docs',{recursive:true});
writeFileSync('docs/index.html',html);
console.log('Standalone build created in docs/index.html');
