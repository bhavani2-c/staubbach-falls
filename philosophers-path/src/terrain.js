import * as T from 'three';
import {soilOcclusion} from './garden.js';
import {add,plane,Batch,random,gap} from './shared.js';
const C=T.Color;
function surface(m,noise,mode){
 m.customProgramCacheKey=()=>mode;
 m.userData.dapple=mode!=='stone';
 m.onBeforeCompile=s=>{
  s.uniforms.field={value:noise};
  if(mode==='soil')s.uniforms.occlusion={value:soilOcclusion()};
  s.vertexShader='varying vec3 pos;\n'+s.vertexShader.replace('#include <project_vertex>','#include <project_vertex>\n pos=(modelMatrix*vec4(transformed,1.)).xyz;');
  s.fragmentShader='varying vec3 pos; uniform sampler2D occlusion; uniform sampler2D field;\n'+s.fragmentShader.replace('#include <color_fragment>',`
    #include <color_fragment>
    vec2 q=${mode==='stone'?'pos.zy+.3*pos.x':'pos.xz'};
    float grain=texture2D(field,q*.37).x;
    float mottled=texture2D(field,q*.018).x*.44+texture2D(field,q*.053).y*.28+texture2D(field,q*.19).z*.15+.13*grain;
    float area=.6*texture2D(field,q*.0031).w+.4*texture2D(field,q*.0072).y;
    float wet=0.;
    ${mode==='stone'?`
       float line=pos.y+1.06+.092*(mottled-.5);
       wet=1.-smoothstep(.01,.168,line);
       float moss=smoothstep(.55,.67,mottled+.15*(area-.5)+.10*(1.-smoothstep(0.,.52,line)));
       diffuseColor.rgb*=mix(vec3(1.),vec3(.42,.61,.092),moss)*(1.+.46*(grain-.5))*(1.-wet*.71);
       diffuseColor.rgb+=vec3(.022,.029,.002)*moss*grain;
       diffuseColor.rgb+=vec3(.048,.042,.026)*(1.-smoothstep(.0,.017,abs(line-.156)))*smoothstep(.38,.54,mottled);
    `:mode==='path'?`
       diffuseColor.rgb*=(.58+.43*area+.36*mottled+.53*(grain-.5))*vec3(1.075,1.,.93);
       float verge=1.-smoothstep(0.,.39,min(abs(pos.x+4.64),abs(pos.x+2.67)));
       float moss=smoothstep(.652,.765,mottled+.09*verge+.09*(area-.5));
       diffuseColor.rgb*=mix(vec3(1.),vec3(.38,.48,.096),moss);
    `:`
       float edge=1.-smoothstep(.14,.54,abs(abs(pos.x)-2.2));
       float moss=smoothstep(.395,.62,mottled+.21*(area-.45)+.05*edge);
       float l=dot(diffuseColor.rgb,vec3(.25,.5,.25));
       diffuseColor.rgb=mix(diffuseColor.rgb*vec3(.96,.94,.92),vec3(.56,.72,.096)*l*1.12,moss)*texture2D(occlusion,vec2(.5+pos.x/16.,.65+pos.z*.01)).r;
    `}`)
  .replace('#include <roughnessmap_fragment>','#include <roughnessmap_fragment>\n roughnessFactor=mix(roughnessFactor,.19,wet);');
 };
 return m;
}
function pavement({scene,maps,noise},r){
 const paving=surface(new T.MeshStandardMaterial({map:maps.paving,normalMap:maps.pavingN,normalScale:new T.Vector2(.83,.83),vertexColors:true,roughness:.83} ),noise,'path');
 const b=new Batch(),fallen=[];
 const cols=[-4.66,-4.17,-3.67,-3.14,-2.66];
 const jitter=()=>r(-.012,.012);
 for(let i=0;i<4;i++)for(let z=-65+r(-1,0);z<35;){
   const length=r(.61,1.06),w=(cols[i+1]-cols[i]),x=(cols[i]+cols[i+1])*.5;
   let h=r(-.007,.007), t=r(-.007,.007);
   const color=new C(r.pick([0xffede1,0xfffefa,0xfff0dc,0xf0eee8,0xf7f5ef,0xece9e4,0xffefdd])).multiplyScalar(r(1.02,1.57));
   const c=z+length*.5;
   const corners=[[-1,-1],[-1,1],[1,1],[1,-1]],points=[];
   for(const [a,d] of corners){
     const x0=a*(w*.5-r(.003,.009)),z0=d*(length*.5-r(.003,.01));
     const a1=a===d?r(.007,.038):r(.007,.032), a2=r(.005,.02);
     points.push([x0-(a===d?a*a1:0),z0-(a===d?0:d*a1)],[x0-(a===d?0:a*a2),z0-(a===d?d*a2:0)]);
   }
   const u=r(),v=r(),start=b.length;
   for(let row=0;row<3;row++)for(let j=0;j<8;j++){
      const [fx,fz]=points[j], s=row===2?r(.009,.022):row===1?.003:0;
      const dx=fx*(1-s*2/w), dz=fz*(1-s*2/length);
      const dy=h+t*(dz/length)+jitter()*.18;
      const p=b.length,n=start+row*8+(j+1)%8;
      b.v(x+dx,row===0?-.059:row===1?dy-r(.006,.016):dy,c+dz,u+dx*.68,v-dz*.68,color,[.083,.42,.965][row]);
      if(row)b.idx.push(p-8,n-8,n,p-8,n,p);
   }
   const cent=b.length;b.v(x,h,c,u,v,color);
   for(let j=0;j<8;j++)b.idx.push(cent,start+16+j,start+16+(j+1)%8);
   const pile=r()<.12;
   for(let k=0;k<(pile?28:r(1,7));k++){
     let dx=r(-.48,.48)*w,dz=r(-.48,.48)*length;
     if(pile||r()<.33)dx=(i<2?-1:1)*(w*.47-r(0,.044));
     if(r()<.36)dz=length*.475-r(0,.036);
     fallen.push([x+dx,h+t*dz/length+.004,c+dz]);
   }
   z+=length;
 }
 add(scene,b.geom(),paving,false);
 const secondary=new T.MeshStandardMaterial({map:maps.slab,normalMap:maps.slabN,color:0xc2b5a1,roughness:.94});
 plane(scene,5.345,-.005,-15,1.93,100,secondary,2.05);
 for(let z of [23,-11.5,-41])plane(scene,3.465,-.002,z,1.84,2.33,secondary,2.05);
 return fallen;
}

// Clip a jittered stack of sites to convex stone faces. Each stone has a
// recessed perimeter, a chipped bevel and an off-centre bulging front face.
function embankments({maps,noise,scene},r){
 const stone=surface(new T.MeshStandardMaterial({map:maps.wall,bumpMap:maps.wall,bumpScale:.063,roughness:.91,vertexColors:true}),noise,'stone');
 const backing=new T.MeshLambertMaterial({map:maps.wall,color:0x423b2c,side:T.DoubleSide});
 const b=new Batch();
 for(let sign of [-1,1]){
   const slope=.18;
   const base=plane(scene,sign*2.18,-.824,-15,1.52,100,backing,1.7);
   base.rotation.z=sign*Math.atan(1/slope);
   const sites=[];
   for(let j=0;j<5;j++) for(let i=0;i<210;i++)
    sites.push([ -65.7+(i+.5*(j%2)+r(-.27,.27))*.49, -.161-j*.317+r(-.084,.084)]);
   for(let i=0;i<sites.length;i++){
     const [z,y]=sites[i];
     let poly=[[-.59,-.47],[.59,-.47],[.59,Math.min(-y-.009,.47)],[-.59,Math.min(-y-.009,.47)]];
     for(let j=0;j<sites.length;j++){
       if(j===i)continue;
       const dz=sites[j][0]-z,dy=sites[j][1]-y;
       if(Math.abs(dz)>1.1||Math.abs(dy)>.89)continue;
       const a=dz*.60,b=dy,cut=(dz*a+dy*b)*.5;
       let next=[];
       for(let k=0;k<poly.length;k++){
        const p=poly[k],q=poly[(k+1)%poly.length];
        const v=a*p[0]+b*p[1]-cut,w=a*q[0]+b*q[1]-cut;
        if(v<=0)next.push(p);
        if(v*w<0){const f=v/(v-w);next.push([p[0]+f*(q[0]-p[0]),p[1]+f*(q[1]-p[1])])}
       }
       poly=next;
     }
     if(poly.length<3)continue;
     if(sign===-1)poly.reverse();
     const n=poly.length,start=b.length,
     tint=new C(r.pick([0xe4d1b7,0xfed9bc,0xdad3bc,0xf4e7d6,0xb3aba5,0xd5c8b2])).multiplyScalar(r(.85,1.46)),
     u=r(),v=r(),protrude=r(.035,.104);
     function vert(a,h,d,ao){
       b.v((2.20+(y+h)*slope-d)*sign,Math.min(y+h,-.051),z+a,u+a*.69+sign*d*.42,v+h*.69,tint,ao);
     }
     for(let l=0;l<3;l++){
       for(let k=0;k<n;k++){
        const [a,h]=poly[k],s=l===0?1.04:l===1?r(.91,.995):r(.56,.87),p=b.length,nxt=start+l*n+(k+1)%n;
        vert(a*s,h*s,l===0?-.194:l===1?r(-.012,.033):protrude*r(.56,1.13),[.091,.5,1.04][l]);
        if(l)b.idx.push(p-n,nxt-n,nxt,p-n,nxt,p);
       }
     }
     const idx=b.length;vert(r(-.04,.04),r(-.04,.04),protrude+.012,1.05);
     for(let k=0;k<n;k++)b.idx.push(idx,start+2*n+k,start+2*n+(k+1)%n);
   }
 }
 add(scene,b.geom(),stone,true);
 // The narrow stone coping leaves a strip of mossy earth between wall and path.
 const cap=new Batch();
 for(let sign of [1,-1])for(let z=-65;z<35;){
   let l=r(.32,.7),y=r(-.010,.002),x=sign*2.262,w=r(.204,.268);
   const n=cap.length,c=new C(0xf2dfca).multiplyScalar(r(.77,1.24)),u=r(),v=r();
   for(let row=0;row<3;row++)for(let i=0;i<4;i++){
     const dx=[-1,-1,1,1][i]*(w*.5-row*.005),dz=[0,1,1,0][i]?(l-.002-row*.006):(.002+row*.006);
     cap.v(x+dx+r(-.005,.005),row?y+(row-2)*.018:-.153,z+dz,u+dx*.68+(row===0?.15:0),v+dz*.68,c,[.33,.81,1][row]);
     let p=n+row*4+i,j=n+row*4+(i+1)%4;
     if(row)cap.idx.push(p-4,j-4,j,p-4,j,p);
   }
   cap.idx.push(n+8,n+9,n+10,n+8,n+10,n+11);
   z+=l;
 }
 add(scene,cap.geom(),stone);
}
export function buildTerrain(ctx){
 const {scene,maps,noise}=ctx,r=random(5087);
 const dirt=surface(new T.MeshStandardMaterial({map:maps.earth,normalMap:maps.earthN,roughness:.96,color:0xc1ae95}),noise,'soil');
 for(let s of [-1,1])plane(scene,7.64*s,-.022,-15,10.82,100,dirt,2.56);
 embankments(ctx,r);
 const petals=pavement(ctx,r);
 for(let i=0;i<12200;i++){
  const x=r.pick([-1,1]),z=r(-61,31);
  if(gap(z)<1.22) continue;
  petals.push([x<0?r.pick([r(-2.64,-2.444),r(-5.14,-4.7)]):r(2.43,4.31),-.017,z]);
 }
 return petals;
}
