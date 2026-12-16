import * as T from 'three';
export const bridges=[-11.5,-41,23];
export const WATER=-1.06;
export const TAU=Math.PI*2;
export const gap=z=>Math.min(...bridges.map(b=>Math.abs(z-b)));
export const deck=x=>Math.max(0,.14*(1-(x/2.62)**2));
export const clamp=(x,a=0,b=1)=>Math.min(b,Math.max(a,x));
export function random(seed){
  const r=(a=0,b=1)=>{seed=(Math.imul(1664525,seed)+1013904223)>>>0;return a+(b-a)*seed/4294967296};
  r.pick=arr=>arr[Math.floor(r(0,arr.length))];
  r.normal=()=>r()+r()+r()-1.5;
  return r;
}
export function add(scene,g,m,cast=true,receive=true){
 const mesh=new T.Mesh(g,m);mesh.castShadow=cast;mesh.receiveShadow=receive;scene.add(mesh);return mesh;
}
export class Batch {
 pos=[];uv=[];colors=[];idx=[];normals=[];
 get length(){return this.pos.length/3}
 v(x,y,z,u,v,c,k=1){this.pos.push(x,y,z);this.uv.push(u,v);this.colors.push(c.r*k,c.g*k,c.b*k)}
 geom(){
   const g=new T.BufferGeometry();
   g.setAttribute('position',new T.Float32BufferAttribute(this.pos,3));
   g.setAttribute('color',new T.Float32BufferAttribute(this.colors,3));
   g.setAttribute('uv',new T.Float32BufferAttribute(this.uv,2));g.setIndex(this.idx);
   if(this.normals.length)g.setAttribute('normal',new T.Float32BufferAttribute(this.normals,3));
   else g.computeVertexNormals();
   return g;
 }
}
export function noiseTexture(seed=48){
 const r=random(seed),n=256,d=new Uint8Array(n*n*4);
 for(let i=0;i<d.length;i++) d[i]=r(0,256);
 const t=new T.DataTexture(d,n,n);t.wrapS=t.wrapT=T.RepeatWrapping;
 t.minFilter=T.LinearMipmapLinearFilter;t.magFilter=T.LinearFilter;t.generateMipmaps=true;t.needsUpdate=true;return t;
}
export function plane(scene,x,y,z,w,l,m,tile=1,sx=1,sz=1){
 const g=new T.PlaneGeometry(w,l,sx,sz);g.rotateX(-Math.PI/2);
 const uv=g.attributes.uv;
 for(let i=0;i<uv.count;i++)uv.setXY(i,uv.getX(i)*w/tile,uv.getY(i)*l/tile);
 const p=add(scene,g,m,false);p.position.set(x,y,z);return p;
}
