import {build} from 'esbuild';
import {mkdir,rm,cp,writeFile,readFile,rename} from 'node:fs/promises';
import {createHash} from 'node:crypto';
for(const dir of ['dist','docs']) await rm(dir,{recursive:true,force:true});
await mkdir('dist',{recursive:true});
await cp('public','dist',{recursive:true});
await build({entryPoints:['src/app.js'],bundle:true,minify:true,format:'esm',target:['es2022'],outfile:'dist/app.js',legalComments:'eof'});
const bundle=await readFile('dist/app.js');
const assetName='app.'+createHash('sha256').update(bundle).digest('hex').slice(0,12)+'.js';
await rename('dist/app.js','dist/'+assetName);
for(const file of ['index.html','sw.js']){
  const contents=await readFile('dist/'+file,'utf8');
  await writeFile('dist/'+file,contents.replaceAll('./app.js','./'+assetName));
}
await cp('dist','docs',{recursive:true});
await writeFile('docs/.nojekyll','');
console.log('Built self-contained web demo into dist/ and GitHub Pages docs/.');
