// Local CC0 scan maps, embedded as data URLs in the offline build.
import * as T from 'three';
import paving from '../textures/granular_concrete_diff_1k.jpg';
import pavingN from '../textures/granular_concrete_nor_gl_1k.jpg';
import wall from '../textures/mossy_rock_diff_1k.jpg';
import earth from '../textures/forest_floor_diff_1k.jpg';
import earthN from '../textures/forest_floor_nor_gl_1k.jpg';
import cobble from '../textures/dry_river_pebbles_diff_1k.jpg';
import cobbleN from '../textures/dry_river_pebbles_nor_gl_1k.jpg';
import cobbleD from '../textures/dry_river_pebbles_disp_1k.jpg';
import slab from '../textures/japanese_stone_wall_diff_1k.jpg';
import slabN from '../textures/japanese_stone_wall_nor_gl_1k.jpg';
export async function loadMaps(){
 const loader=new T.TextureLoader();
 const maps={paving,pavingN,wall,earth,earthN,cobble,cobbleN,cobbleD,slab,slabN};
 await Promise.all(Object.entries(maps).map(async([k,url])=>{
  const tex=await loader.loadAsync(url);
  tex.wrapS=tex.wrapT=T.RepeatWrapping;
  tex.anisotropy=6;
  if(!/[ND]$/.test(k))tex.colorSpace=T.SRGBColorSpace;
  maps[k]=tex;
 }));
 return maps;
}
