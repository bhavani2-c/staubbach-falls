import { readFileSync, readdirSync, writeFileSync } from 'node:fs'

const html=readFileSync('dist/index.html','utf8')
const license=readFileSync('node_modules/three/LICENSE','utf8')
const maps=Object.fromEntries(readdirSync('dist/textures')
  .filter(name=>name.endsWith('.webp'))
  .map(name=>['./textures/'+name,'data:image/webp;base64,'+readFileSync('dist/textures/'+name).toString('base64')]))
const code=readFileSync('dist/'+html.match(/<script [^>]*src="\.\/([^"]+)"/)[1],'utf8')
const css=readFileSync('dist/'+html.match(/<link rel="stylesheet" [^>]*href="\.\/([^"]+)"/)[1],'utf8')
const inline=html.replace(/<script [^>]*src="[^"]+"><\/script>/,'')
  .replace(/<link rel="stylesheet" [^>]+>/,()=>'<style>'+css+'</style>')
  .replace('</body>',()=>
    '<!--\n'+license+'\nSurface maps from Poly Haven (CC0), see README.md.\n-->\n'+
    '<script type="application/json" id="embedded-textures">'+JSON.stringify(maps)+'</script>\n'+
    '<script type="module">'+code.replace(/<\/script/gi,'<\\/script')+'</script></body>')
writeFileSync('Staubbach.html',inline)
console.log('Staubbach.html includes '+Object.keys(maps).length+' material maps and Three.js')
