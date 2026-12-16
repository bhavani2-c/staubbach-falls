import { build } from 'esbuild';
import { readFile, writeFile } from 'node:fs/promises';
import { createServer } from 'node:http';
const dev = process.argv.includes('--serve');
const compile = async () => {
  const { outputFiles } = await build({
    entryPoints: ['src/main.js'], bundle: true, write: false,
    format: 'iife', target: 'es2022', minify: !dev, legalComments: 'none',
    loader: { '.jpg':'dataurl' }, charset: 'utf8'
  });
  const license = await readFile('node_modules/three/LICENSE','utf8');
  const page = await readFile('src/shell.html','utf8');
  return page.replace('<!-- bundle -->', () => '<script>/* '+license+' */\n'+outputFiles[0].text.replaceAll('</script','<\\/script')+'</script>');
};
if(dev){
  createServer(async (req,res) => {
    if(!['/','/index.html'].includes(req.url.split('?')[0])){res.writeHead(404);res.end();return;}
    try {
      const text = await compile();
      res.writeHead(200,{'Content-Type':'text/html; charset=utf-8','Cache-Control':'no-store'});res.end(text);
    }catch(e){res.writeHead(500);res.end(e.message);}
  }).listen(5741,'127.0.0.1',()=>console.log('Philosopher’s Path  http://127.0.0.1:5741/'));
}else{
  await writeFile('Philosophers Path.html', await compile());
}
