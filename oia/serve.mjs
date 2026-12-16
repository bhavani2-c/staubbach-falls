import http from 'node:http';
import { readFile } from 'node:fs/promises';
const port=Number(process.env.PORT||4177);
http.createServer(async (req,res)=>{
  const path=req.url.split('?')[0];
  if(!['/','/index.html'].includes(path)){res.writeHead(404).end();return}
  try{
    const file=await readFile(new URL('./index.html',import.meta.url));
    res.writeHead(200,{'Content-Type':'text/html; charset=UTF-8','Cache-Control':'no-store'}).end(file);
  }catch{res.writeHead(500).end('Run npm run build to generate index.html.')}
}).listen(port,'127.0.0.1',()=>console.log('http://127.0.0.1:'+port));
