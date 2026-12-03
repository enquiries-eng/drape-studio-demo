import {build} from 'esbuild';
import {mkdir,rm,cp,writeFile} from 'node:fs/promises';
for(const dir of ['dist','docs']) await rm(dir,{recursive:true,force:true});
await mkdir('dist',{recursive:true});
await cp('public','dist',{recursive:true});
await build({entryPoints:['src/app.js'],bundle:true,minify:true,format:'esm',target:['es2022'],outfile:'dist/app.js',legalComments:'eof'});
await cp('dist','docs',{recursive:true});
await writeFile('docs/.nojekyll','');
console.log('Built self-contained web demo into dist/ and GitHub Pages docs/.');
