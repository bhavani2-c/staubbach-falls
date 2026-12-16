import {build} from 'esbuild';
import {readFile,writeFile} from 'node:fs/promises';
const shell=await readFile('src/shell.html','utf8');
const license=await readFile('node_modules/three/LICENSE','utf8');
const compiled=await build({entryPoints:['src/main.js'],bundle:true,minify:true,write:false,format:'iife',target:'es2022',legalComments:'inline'});
const script=compiled.outputFiles[0].text.replaceAll('</script','<\\/script');
await writeFile('index.html',shell.replace('<!--bundle-->',()=>'<script>/*\n'+license+'*/\n'+script+'</script>'));
