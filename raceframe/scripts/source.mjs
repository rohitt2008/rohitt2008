import {spawnSync} from 'node:child_process';
import {lstatSync} from 'node:fs';

// Explicit release list. Never recursively archive the working directory.
export const tracked = [
  '.github/workflows/check.yml','.gitignore','README.md','SECURITY.md','package.json',
  'docs/ALGORITHM.md','docs/DEBUGGING.md','docs/overlap.svg','cli/check.mjs',
  'scripts/bench.mjs','scripts/build.mjs','scripts/build.sh','scripts/serve.mjs',
  'scripts/source.mjs','scripts/portable.mjs','docs/index.html','scripts/validate-artifact.mjs',
  'src/model.js','src/sql.js','src/export.js',
  'tests/core.test.js','tests/server.test.js',
  'web/app.js','web/icons.js','web/index.html','web/logo.svg','web/style.css',
  'web/fonts/400Regular.woff','web/fonts/700Bold.woff','web/fonts/OFL.txt',
  'worker/index.js'
];
export function sourceBundle(){
  for(const filename of tracked) if(!lstatSync(filename).isFile()) throw Error('Invalid source entry');
  const zip=spawnSync('zip',['-q','-X','-',...tracked],{maxBuffer:4*1024*1024});
  if(zip.error?.code==='ENOENT')return null;
  if(zip.status!==0) throw Error('Source packaging failed');
  return zip.stdout;
}
