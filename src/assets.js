import { DefaultLoadingManager } from 'three'

// The website uses ordinary relative URLs. The single-file edition provides
// exactly the same maps in a JSON block so it also works offline on file://.
const embedded=document.getElementById('embedded-textures')
if(embedded){
  const textures=JSON.parse(embedded.textContent)
  DefaultLoadingManager.setURLModifier(url=>textures[url]||url)
  embedded.remove()
}
