import * as THREE from 'three';
import { Batch, bridges, deck, random, TAU as tau } from './shared.js';

// Periodic noise fields let the grain cross a UV seam without a telltale line.
function surfaceMaps(rng, low) {
  const noise = Float32Array.from({length: 65536}, () => rng());
  const sample = (u,v,n,m=n) => {
    u *= n; v *= m;
    const x = Math.floor(u), y = Math.floor(v);
    const a = (x & (n-1)), b = (x+1 & (n-1));
    const c = (y & (m-1)) * 251, d = (y+1 & (m-1)) * 251;
    const i = u-x, j = v-y, k = i*i*(3-2*i), l = j*j*(3-2*j);
    return (noise[(c+a)&65535]*(1-k)+noise[(c+b)&65535]*k)*(1-l) +
           (noise[(d+a)&65535]*(1-k)+noise[(d+b)&65535]*k)*l;
  };
  const clip = v => Math.max(0,Math.min(1,v));
  const n = low ? 512 : 768;
  const timber = new Uint8ClampedArray(n*n*4), granite = new Uint8ClampedArray(n*n*4);
  for (let y=0,i=0;y<n;y++) for (let x=0;x<n;x++,i+=4) {
    const u=x/n, v=y/n;
    const macro=sample(u,v,4), spots=sample(u,v,16), freckles=sample(u,v,64);
    const flecks=sample(u,v,256);
    const dust = rng();
    const salt = sample(u,v,512);
    const moss = clip((macro*.33 + spots*.48 + freckles*.17 + flecks*.12 + dust*.08 - .735)*11);
    const vein = sample(u+spots*.027+freckles*.006+flecks*.001,v+macro*.025,8);
    const crack = clip(1-Math.abs(vein-.41)*135) * clip((macro-.57)*8);
    let a = 197 + (macro-.5)*50 + (spots-.5)*47 + (freckles-.5)*42 +
            (flecks-.5)*68 + (salt-.5)*100 + (dust-.5)*81 -
            clip((.29-salt)*12)*52 - crack*83;
    granite[i] = a*(1-.51*moss);
    granite[i+1] = a*(1-.445*moss);
    granite[i+2] = a*(1-.735*moss);
    granite[i+3] = 255;
    const s=u + .03*sample(u,v,8,4) + .0055*sample(u,v,32,8) + .0015*sample(u,v,128,32);
    const patina = sample(s,v,32,4);
    const line = Math.sin(6.283185307*(76*s+sample(s,v,8,4)*2));
    const split = clip((sample(s,v,256,16)-.79)*10);
    const bleach = clip((patina+.5*macro+.25*spots-1.05)*2.4);
    a = 201 + (patina-.5)*49 + (macro-.5)*48 + (sample(s,v,128,8)-.5)*76 +
        (sample(s,v,512,32)-.5)*57 + (dust-.5)*52 + 19*line - 85*split;
    timber[i] = a+bleach*9; timber[i+1] = a+bleach*21; timber[i+2] = a+bleach*34;
    timber[i+3] = 255;
  }
  function texture(data) {
    const tex = new THREE.DataTexture(new Uint8Array(data.buffer), n, n);
    tex.colorSpace=THREE.SRGBColorSpace;
    tex.wrapS=tex.wrapT=THREE.RepeatWrapping;
    tex.generateMipmaps=true;
    tex.magFilter=THREE.LinearFilter;
    tex.minFilter=THREE.LinearMipmapLinearFilter;
    tex.anisotropy=low?2:4;
    tex.needsUpdate=true;
    return tex;
  }
  function material(tex, roughness, bumpScale) {
    return new THREE.MeshStandardMaterial({map:tex,bumpMap:tex,bumpScale,
      roughness,vertexColors:true});
  }
  const mineral=texture(granite);
  return {
    wood: material(texture(timber),.74,.0088),
    rock: material(mineral,.88,.0084),
    slate: material(mineral,.57,.0015),
    plain: new THREE.MeshStandardMaterial({vertexColors:true,roughness:.91}),
    paper: new THREE.MeshStandardMaterial({vertexColors:true,roughness:.78,
      emissive:0xffbc72,emissiveIntensity:.45}),
  };
}

const cube = new THREE.BoxGeometry();
const V = (x,y,z) => new THREE.Vector3(x,y,z);
const tint = (c,a=1) => new THREE.Color(c).multiplyScalar(a);

// Accumulate indexed geometry by surface and neighborhood so only a few meshes
// need drawing, while still allowing frustum culling on a walk across the canal.
class Craft {
  constructor(scene,mats,rand,label) {
    this.scene=scene; this.mats=mats; this.r=rand; this.label=label;
    this.parts={};
  }
  use(name) {
    this.part = this.parts[name] ??= new Batch();
    return this.part.length;
  }
  vertex(x,y,z,u,v,c,occlusion=1) {
    this.part.v(x,y,z,u,v,c,occlusion);
  }
  finish() {
    for(const [key,b] of Object.entries(this.parts)) {
      const g = b.geom();
      g.computeBoundingSphere();
      const mesh = new THREE.Mesh(g,this.mats[key]);
      mesh.castShadow=key!=='paper'; mesh.receiveShadow=true;
      mesh.name=this.label+' · '+key;
      this.scene.add(mesh);
    }
    this.parts={};
  }
  // The grain follows the longest axis on each face, including rafters.
  box(mat,x,y,z,w,h,d,color,bottom=1,rz=0,rx=0,top=1) {
    const start=this.use(mat), c=tint(color);
    const u0=this.r(),v0=this.r(), p=cube.attributes.position;
    const A=Math.cos(rz),B=Math.sin(rz),C=Math.cos(rx),D=Math.sin(rx);
    const sizes=[w,h,d], coord=[0,0,0];
    for(let i=0;i<24;i++) {
      const a=coord[0]=p.getX(i)*w, b=coord[1]=p.getY(i)*h, f=coord[2]=p.getZ(i)*d;
      const axis = i>>3;
      let U=(axis+1)%3, W=(axis+2)%3;
      if(sizes[U]>sizes[W]){const old=U;U=W;W=old;}
      const e=b*C-f*D;
      this.vertex(x+a*A-e*B,y+a*B+e*A,z+b*D+f*C,u0+coord[U]*1.35,
        v0+coord[W]*(mat==='wood'?.62:1.19),c,
        (p.getY(i)>0?top:bottom)*(axis===1 && b<0?.62:1));
    }
    for(const i of cube.index.array) this.part.idx.push(start+i);
  }
  // A tapered, kinked length of timber, or a small cylindrical molding.
  rod(mat,A,B,radius,col,n=8,weather=false,cap=true) {
    const axis=B.clone().sub(A), len=axis.length();
    axis.normalize();
    const U=V(1,0,0);
    if(Math.abs(axis.x)>.94) U.set(0,1,0);
    const W=axis.clone().cross(U).normalize();
    U.crossVectors(W,axis);
    const c=tint(col), u=this.r(),v=this.r();
    const base=this.use(mat), idx=this.part.idx;
    const irregular=Array.from({length:n},()=>weather ? .94+.12*this.r() : 1);
    const upright = Math.abs(axis.y)>.8;
    const stages=weather ? [[0,.97,upright?.26:.47],[.045,1.02,.69],[.32,1,.93],
      [.63,.99,1],[.95,.98,.93],[.989,.975,1],[1,.933,1.16]] : [[0,1,1],[1,1,1]];
    const wobble=(this.r()-.5)*.014;
    for(let step=0;step<stages.length;step++) {
      const [t,scale,occlusion]=stages[step];
      const center=A.clone().lerp(B,t);
      if(weather) center.addScaledVector(U,Math.sin(Math.PI*t)*wobble);
      for(let j=0;j<=n;j++){
        const theta=tau*j/n, r=radius*scale*irregular[j%n];
        const pt=center.clone().addScaledVector(U,r*Math.cos(theta)).addScaledVector(W,r*Math.sin(theta));
        this.vertex(pt.x,pt.y,pt.z,u+j/n*tau*radius*1.26,v+t*len*.63,c,occlusion);
        if(step && j){
          const k=base+step*(n+1)+j;
          idx.push(k-n-2,k-n-1,k,k-n-2,k,k-1);
        }
      }
    }
    if(!cap) return;
    for(let end=0;end<=1;end++){
      const s=this.use(mat), C=end?B:A;
      for(let j=0;j<n;j++){
        const theta=tau*j/n,r=radius*irregular[j]*(weather?(end?.933:.97):1);
        const pt=C.clone().addScaledVector(U,r*Math.cos(theta)).addScaledVector(W,r*Math.sin(theta));
        this.vertex(pt.x,pt.y,pt.z,u+Math.cos(theta)*r,v+Math.sin(theta)*r,c,
          weather && upright && end ? 1.79 : .92);
        if(j>1) end ? idx.push(s,s+j-1,s+j) : idx.push(s,s+j,s+j-1);
      }
    }
  }
  // Weathered corners, beveled arrises and damp feet; the bridge uses
  // the same stones bent to the camber of the span.
  block(x,y,z,w,h,d,col,bevel=.016,arch=false,shade=.72,stain=1) {
    const c=tint(col), b=Math.min(bevel,h*.34,w*.27,d*.27);
    const u=this.r(),v=this.r();
    this.use('rock');
    const idx=this.part.idx;
    const ring=(inset,dy,occlusion)=>{
      const a=w/2-inset, f=d/2-inset, q=b*1.16-inset*.6;
      return [[-a+q,-f],[a-q,-f],[a,-f+q],[a,f-q],[a-q,f],[-a+q,f],[-a,f-q],[-a,-f+q]]
        .map(([X,Z])=>[x+X,y+dy+(arch?deck(x+X):0),z+Z,occlusion]);
    };
    const rings=[ring(b,-h/2,shade*.75),ring(0,-h/2+b,shade),
      ring(0,h/2-b,stain),ring(b,h/2,stain*1.035)];
    const add=([X,Y,Z,ao],s,t)=>this.vertex(X,Y,Z,u+1.19*s,v+1.19*t,c,ao);
    for(let j=0;j<8;j++) {
      const k=(j+1)%8;
      let s=this.use('rock');
      for(const row of rings) {
        for(const m of [k,j]) {
          const P=row[m];
          add(P, (j&2)?P[2]:P[0], P[1]+(j&2?P[0]:P[2])*.64);
        }
      }
      for(let l=0;l<3;l++,s+=2) idx.push(s,s+1,s+2,s+2,s+1,s+3);
    }
    for(const end of [0,3]){
      const s=this.use('rock');
      for(const p of rings[end]) add(p,p[0],p[2]);
      for(let j=2;j<8;j++) end? idx.push(s,s+j,s+j-1) : idx.push(s,s+j-1,s+j);
    }
  }
  // The same lathe profile can be circular, six-sided or square. Repeating
  // rings keep sharp drips on carved stone while smoothing the turned shaft.
  turned(mat,x,y,z,col,n,profile) {
    const start=this.use(mat), c=tint(col), idx=this.part.idx;
    const u=this.r(),v=this.r();
    let dist=0;
    for(let i=0;i<profile.length;i++){
      const [h,r,ao=1,lift=0]=profile[i];
      if(i) dist+=Math.hypot(h-profile[i-1][0],r-profile[i-1][1]);
      for(let k=0;k<=n;k++){
        const a=tau*(k+.5)/n;
        const yy=y+h+lift*Math.pow(Math.abs(Math.sin(a*2)),6);
        this.vertex(x+Math.cos(a)*r,yy,z+Math.sin(a)*r,u+k/n*1.58,v+dist,c,ao);
        if(i && k){
          const p=start+i*(n+1)+k;
          idx.push(p-n-2,p-1,p,p-n-2,p,p-n-1);
        }
      }
    }
  }
}

function rails(b,low) {
  const r=b.r;
  const spans=[[-55,-42.35],[-39.65,-30.8],[-29,-12.85],[-10.15,-3.8],
    [-2.3,14.75],[16.1,21.65],[24.4,32]];
  for(const [z1,z2] of spans){
    const count=Math.round((z2-z1)/1.58);
    let prev;
    for(let j=0;j<=count;j++){
      const z=z1+(z2-z1)*j/count + (j>0 && j<count?(r()-.5)*.083:0);
      const x=-4.90+(r()-.5)*.038;
      const dx=(r()-.5)*.032, dz=(r()-.5)*.043;
      const h=.86+r()*.052, radius=.082+r()*.016;
      const col=tint(0x7c6450,.95+r()*.56);
      b.rod('wood',V(x,-.032,z),V(x+dx,h,z+dz),radius,col,low?9:14,true);
      const ends=[];
      for(let level=0;level<2;level++){
        const y=.308+level*.373+(r()-.5)*.019;
        const p=V(x+dx*y/h,y,z+dz*y/h);
        if(prev) {
          b.rod('wood',prev[level],p,.054+r()*.007,tint(0x856b55,.9+.26*r()),low?8:12,true,false);
        }
        // Dark timber pegs at the tenons.
        b.rod('wood',p.clone().add(V(radius*.84,0,0)),p.clone().add(V(radius+.002,0,0)),.012,0x42362d,6);
        ends.push(p);
      }
      prev=ends;
    }
  }
}

function bridge(b,z) {
  const r=b.r;
  const stone=()=>tint(0xb6ad98,.83+.29*r());
  // A continuous dark underlayer shows through the hairline joints.
  b.box('rock',0,-.207,z,5.16,.327,2.22,0x797163,.55);
  for(let side=-1;side<=1;side+=2){
    const x=side*2.064;
    for(let j=0;j<4;j++){
      const damp=j===0?0x545039:j===1?0x716f4c:0x918970;
      for(let l=0;l<3;l++) b.block(x,-1.32+.28*j,z+(l-1)*.762,
        .41-.026*j,.279,.76,damp,.019,false,.6,.85);
    }
    b.block(x,-.326,z,.464,.183,2.38,0x928975,.026);
    b.block(x,-.207,z,.53,.097,2.39,0x8e876f,.015);
  }
  const count=11, stride=5.24/count;
  for(let j=0;j<count;j++){
    const x=-2.62+(j+.5)*stride;
    if(j) b.box('rock',x-stride*.5,deck(x-stride*.5)-.021,z,.04,.022,2.32,0x635f49);
    b.block(x,-.254,z,stride+.001,.22,2.24,0x938671,.013,true,.52,.81);
    b.block(x,-.08,z,stride-.002,.16,2.35,stone(),.009,true,.77);
  }
  for(const s of [-1,1]){
    const edge=z+s*1.02;
    const spacing=4.79/6;
    for(let j=0;j<6;j++){
      const x=(j-2.5)*spacing;
      b.block(x,.056,edge,spacing,.112,.213,0xaca38c,.009,true,.69);
      b.block(x,.527,edge,spacing,.176,.194,stone(),.01,true,.76);
    }
    for(let j=0;j<=6;j++){
      const x=(j-3)*spacing;
      if(j===0 || j===6){
        b.block(x,.366,edge,.273,.732,.292,stone(),.021,true,.55);
        b.block(x,.73,edge,.27,.048,.287,0xaca78d,.012,true,.87);
      } else {
        b.block(x,.266,edge,.164,.37,.165,stone(),.009,true,.66,.83);
      }
    }
  }
}

function lantern(b,x,z) {
  const c=0xb6a795;
  b.block(x,.065,z,.85,.176,.85,0x8d876f,.03,false,.48,.86);
  b.block(x,.209,z,.692,.143,.692,0x98937c,.028,false,.68);
  b.turned('rock',x,.274,z,c,8,[
    [0,.321,.47],[.014,.33,.75],[.065,.32,1],[.08,.284,1.1],[.098,.251,.76],
    [.114,.253,.95],[.139,.236],[.242,.19],[.462,.15],[.536,.156],
    [.617,.185,.93],[.654,.214,.74],[.676,.22,.75],[.697,.217,.65],
    [.701,.243,.47],[.729,.246,.63],[.745,.231,.6],[.755,.227,.46]
  ]);
  b.block(x,1.067,z,.556,.096,.556,0xb6a68d,.017);
  b.block(x,1.163,z,.714,.115,.714,c,.014);
  b.block(x,1.253,z,.478,.079,.478,0x9a8d72,.01);
  for (const side of [-1,1]) for(const end of [-1,1])
    b.block(x+.174*side,1.44,z+.174*end,.115,.32,.115,c,.009,false,.66,.68);
  b.block(x,1.614,z,.51,.075,.51,0x948774,.008);
  b.box('plain',x,1.439,z,.272,.30,.272,0x46382b);
  for(const side of [-1,1]){
    b.box('plain',x+side*.14,1.44,z,.012,.235,.199,0xd1b992,.72);
    b.box('wood',x+side*.151,1.44,z,.016,.278,.018,0x69533d);
    b.box('plain',x,1.44,z+side*.14,.199,.235,.012,0xc2ad8c,.71);
  }
  // Concave sweep of the kasa, with upturned corners and a lotus finial.
  b.turned('rock',x,1.637,z,0x9c9580,28,[
    [0,.202,.44],[.008,.347,.6],[.018,.429,.73,.035],[.032,.476,.87,.053],
    [.048,.473,.85,.054],[.054,.437,.79,.046],[.072,.37,.86,.029],
    [.121,.303,1,.012],[.182,.25,.92],[.196,.211,.76],[.205,.138,.66],[.207,.074,.46]
  ]);
  b.turned('rock',x,1.831,z,c,16,[
    [0,.095,.51],[.03,.14,.72],[.057,.13],[.07,.085,.8],[.081,.078,.72],
    [.098,.105,.77],[.141,.118],[.178,.101],[.203,.067],[.219,.045,.87],
    [.24,.043],[.268,0]
  ]);
}

function marker(b,x,z,side) {
  b.block(x,.333,z,.32,.73,.468,0x9c9583,.055,false,.39);
  b.block(x,.032,z,.427,.104,.59,0x706c58,.024);
  // An incised path marker on the footpath side of the stone.
  const canvas=document.createElement('canvas'); canvas.width=128; canvas.height=512;
  const ctx=canvas.getContext('2d');
  ctx.textAlign='center'; ctx.textBaseline='middle';
  ctx.font='bold 100px "Hiragino Mincho ProN", "Yu Mincho", "Noto Serif CJK JP", serif';
  for(const [i,glyph] of [...'哲学の道'].entries()){
    ctx.fillStyle='rgba(232,212,172,.48)'; ctx.fillText(glyph,65,72+120*i);
    ctx.fillStyle='#302b1e'; ctx.fillText(glyph,63,69+120*i);
  }
  const map=new THREE.CanvasTexture(canvas);
  map.colorSpace=THREE.SRGBColorSpace;
  const plaque=new THREE.Mesh(new THREE.PlaneGeometry(.124,.496),
    new THREE.MeshStandardMaterial({map,transparent:true,depthWrite:false,opacity:.8}));
  plaque.rotation.y=side*Math.PI*.5;
  plaque.position.set(x+side*.1608,.38,z);
  plaque.receiveShadow=true;
  b.scene.add(plaque);
}

// X is the wall plane, F points from the garden out into the lane.
function gardenGate(b,X,F,z,span,rise,detail,leanTo) {
  const frame=0x694a34, black=0x41332c, roof=0x747274, r=b.r;
  const box=(mat,x,y,d,w,h,l,col,ao=1)=>b.box(mat,X+F*x,y,z+d,w,h,l,col,ao);
  const w=span*.5, H=rise;
  b.block(X,.043,z,.96,.131,2*w+.28,0x978c7b,.023);
  box('rock',.63,.02,0,.34,.07,span+.28,0xa39a84);
  box('wood',-.152,H/2,0,.062,H,span,0x433126,.46);
  // Paired lattice leaves with a crossbar and brass pull.
  for(const s of [-1,1]){
    box('wood',.052,H/2+.04,s*w,.237,H+.03,.207,frame,.57);
    box('rock',.052,.175,s*w,.25,.242,.223,0x67645a,.64);
    box('wood',.015,H*.5,s*(w-.185),.153,H-.05,.099,frame,.64);
    box('wood',.015,H*.5,s*.061,.153,H-.05,.101,frame,.64);
    for(const y of [.187,H*.458,H-.125]) box('wood',.014,y,s*w*.5,.149,.097,w-.064,frame,.74);
    const slats=Math.floor((w-.37)/(leanTo?.139:.063));
    for(let j=0;j<slats;j++){
      const t=(j+.5)/slats;
      box('wood',.012,H*.5+.035,s*(.11+(w-.344)*t),.097,H-.248,
        leanTo?(w-.344)/slats-.004:.027,
        tint(leanTo?0x825a40:0x8c7054,.76+.52*r()),.72);
    }
    box('plain',.096,.963,s*.061,.019,.238,.061,0x312c26);
    box('plain',.113,.974,s*.056,.021,.15,.025,0x957249);
    box('wood',.034,H+.178,s*(w-.065),.224,.44,.204,frame,.48);
    box('wood',.034,H+.19,s*(w-.046),1.283,.137,.145,black,.63);
    box('wood',.052,H+.286,s*(w-.034),1.368,.073,.201,frame,.81);
    box('wood',.163,.91,s*w,.028,.52,.108,0x543929);
    for(let i=0;i<3;i++) box('plain',.184,.784+i*.122,s*w,.014,.024,.024,0x8b714e);
  }
  box('wood',.071,H,0,.26,.197,span+.29,frame,.59);
  box('wood',.023,H+.194,0,.144,.237,span-.32,black,.58);
  box('wood',.033,H+.363,0,.188,.114,span+.61,frame,.66);
  if(leanTo) {
    // Lower pent roofs run parallel to the garden wall, with a small
    // lantern mounted on the jamb instead of a central pendant.
    const width=span+.744;
    b.box('wood',X,H+.446,z,1.56,.113,width,frame,.65,-F*.19);
    b.box('slate',X,H+.539,z,1.65,.095,width+.083,roof,.72,-F*.19);
    box('wood',.746,H+.24,0,.092,.113,width+.03,frame,.56);
    box('slate',-.788,H+.724,0,.119,.09,width+.1,0x827f7a,.62);
    const n=Math.ceil(width/.217);
    for(let j=0;j<n;j++){
      const t=z+((j+.5)/n-.5)*width;
      b.rod('slate',V(X-F*.732,H+.709,t),V(X+F*.879,H+.398,t),
        .057,tint(roof,.87+.23*r()),detail?9:6);
    }
    box('wood',.247,1.568,w,.175,.307,.168,black,.45);
    box('paper',.288,1.569,w,.126,.209,.13,0xe6d8bb);
    box('slate',.27,1.753,w,.224,.079,.257,roof,.57);
    for(const s of [-1,1]) {
      box('wood',.35,1.568,w+s*.064,.029,.241,.017,black);
      for(const y of [.259,H-.193]) {
        box('plain',.093,y,s*(w-.273),.021,.054,.34,0x3f332b);
        box('plain',.11,y,s*(w-.344),.018,.028,.028,0x988574);
      }
    }
    return;
  }
  const run=w+.53, drop=.348*run, slope=Math.atan(.348);
  const peak=H+.457+drop;
  box('wood',0,peak-.094,0,1.51,.135,.156,frame,.67);
  box('wood',0,H+.46+(drop-.07)*.5,0,.21,drop+.118,.135,frame,.67);
  for(const s of [-1,1]){
    box('wood',.003,H+.48,s*(w-.058),.212,.316,.173,frame,.59);
    box('wood',.003,H+.595,s*(w-.058),1.356,.11,.183,black,.66);
    const mid=z+s*run/2;
    for(let k=0;k<4;k++) {
      const t=(k+.5)/4;
      box('wood',0,H+.414+(1-t)*drop,s*t*run,1.34,.117,.106,black,.56);
    }
    b.box('wood',X,peak-drop*.5,mid,1.612,.098,run/Math.cos(slope)+.044,
      frame,.65,0,s*slope);
    b.box('slate',X,peak+.073-drop*.5,mid,1.677,.087,run/Math.cos(slope)+.062,
      roof,.61,0,s*slope);
    for (const face of [-1,1]){
      b.box('wood',X+face*.812,peak-.052-drop*.5,mid,.081,.14,
        run/Math.cos(slope)+.059,frame,.63,0,s*slope);
      b.box('plain',X+face*.854,peak+.023-drop*.5,mid,.014,.026,
        run/Math.cos(slope)+.06,0xaaa291,.68,0,s*slope);
    }
    // Barrel tiles at the gables, including their round eave ends.
    const rows=detail?9:6;
    for(let k=0;k<rows;k++) {
      const x=X+.819-k*1.638/(rows-1);
      b.rod('slate',V(x,peak+.109,z),V(x,peak+.109-drop,z+s*(run+.051)),
        .061,tint(0x79787d,.9+.28*r()),detail?9:6);
      if(detail)b.rod('slate',V(x,peak+.113-drop,z+s*(run+.045)),
        V(x,peak+.102-drop,z+s*(run+.084)),.067,0x89868a,10);
    }
  }
  box('slate',0,peak+.143,0,1.757,.143,.222,0x777372,.64);
  b.rod('slate',V(X-.928,peak+.219,z),V(X+.928,peak+.219,z),.099,0x7c7979,12);
  // Small warm washi pendant under the lintel.
  box('wood',.225,H+.319,0,.419,.092,.061,black);
  box('wood',.335,H+.111,0,.022,.392,.021,0x42332b);
  b.turned('paper',X+F*.335,H-.126,z,0xf9e7c5,14,[
    [0,.055,.62],[.022,.092,.77],[.064,.117],[.116,.124],[.18,.113],
    [.208,.089],[.224,.056,.66]
  ]);
  box('wood',.335,H-.127,0,.099,.031,.097,black);
  box('wood',.335,H+.104,0,.107,.035,.101,black);
}

function gardenWall(b,X,F,start,end,style,H,detail) {
  const w=end-start, z=(start+end)/2, r=b.r;
  const box=(mat,x,y,t,a,h,d,col,ao=1,top=1)=>
    b.box(mat,X+F*x,y,t,a,h,d,col,ao,0,0,top);
  const wood=0x765440;
  const stoneHeight = style===1?.52:style===2?.41:.29;
  box('rock',0,stoneHeight/2-.011,z,.39,stoneHeight,w,0x65594b,.58);
  const courses=style===1?2:1;
  for(let i=0;i<courses;i++) {
    const n=Math.ceil(w/(i===0?.465:.414));
    for(let j=0;j<n;j++){
      const x=X+F*(.134+r()*.049);
      const Z=start+w*(j+.5)/n;
      const col=tint(0x938874,.62+r()*.51);
      const y=(i+.5)*stoneHeight/courses-.018;
      if(detail) b.block(x,y,Z,.17+r()*.077,stoneHeight/courses-.004,w/n-.005,col,.037+r()*.023);
      else b.box('rock',x,y,Z,.177,stoneHeight/courses-.01,w/n-.014,col,.55);
    }
  }
  box('rock',.024,stoneHeight+.041,z,.456,.107,w,0x988d77,.61);
  const base=stoneHeight+.094;
  const n=Math.ceil(w/1.78);
  if(style===1){
    // Kurobei. The wide, dark backing boards keep the shadow well recessed.
    box('wood',-.16,(base+H)/2,z,.052,H-base,w,0x231e19,.63,.49);
    for(let j=0;j<n;j++){
      const m=start+w*(j+.5)/n;
      for (const h of [base+.109,(base+H)/2,H-.155])
        box('wood',-.058,h,m,.137,.079,w/n,0x594334,.66);
      const count=Math.ceil((w/n-.085)/.219);
      for(let k=0;k<count;k++) {
        const t=m+((k+.5)/count-.5)*(w/n-.144);
        box('wood',.065,(H+base)*.5,t,.119,H-base-.008,.126,
          tint(0x917460,.73+.64*r()),.7,.61);
        if(detail) for(const h of [base+.111,H-.155])
          box('plain',.128,h,t,.011,.014,.014,0x453b31);
      }
    }
    box('wood',.028,H,z,.363,.099,w+.032,0x66503b,.67);
    box('slate',.028,H+.063,z,.394,.044,w+.063,0x938a7e,.79);
  } else if(style===2) {
    // Split bamboo screen, lashed onto a cedar frame.
    box('wood',-.074,(base+H)/2,z,.079,H-base,w,0xab8763,.66,.68);
    const count=Math.ceil(w/(detail?.061:.113));
    for(let j=0;j<count;j++) {
      const t=start+w*(j+.5)/count;
      box('wood',0,(base+H)/2,t,.077,H-base,w/count*.926,
        tint(0xba9671,.8+r()*.45),.65,.68);
    }
    for(const h of [base+.079,base+(H-base)*.36,base+(H-base)*.71,H-.05]){
      box('wood',.06,h,z,.094,.065,w,0x9a7450,.64);
      if(detail) for(let t=start+.27;t<end;t+=.61) box('wood',.067,h,t,.106,.08,.022,0x3a2c23);
    }
    box('slate',0,H+.035,z,.291,.091,w+.029,0x696260,.69);
  } else {
    const mid = H-.573;
    box('plain',-.055,(mid+H)/2,z,.18,H-mid,w,tint(0xe1bf95,.73+r()*.32),.76,.47);
    box('wood',-.071,(base+mid)/2,z,.111,mid-base,w,0x4f382b,.51,.7);
    const count=Math.floor(w/.179);
    for(let j=0;j<count;j++){
      const t=start+(j+.5)*w/count;
      box('wood',.023,(base+mid)/2,t,.078,mid-base,w/count-.006,
        tint(0x825a42,.75+.54*r()),.57,.74);
    }
    for(const h of [base+.051,mid,H-.076]) box('wood',.071,h,z,.131,.126,w,wood,.61);
    box('wood',.02,H+.022,z,.824,.083,w+.075,0x57412f,.61);
    box('slate',.02,H+.088,z,.88,.083,w+.078,0x676565,.64);
    box('slate',-.17,H+.167,z,.191,.106,w+.092,0x756e69,.65);
    const tiles=Math.ceil(w/.227);
    for(let j=0;j<tiles;j++) {
      const t=start+(j+.5)*w/tiles;
      b.rod('slate',V(X-F*.161,H+.189,t),V(X+F*.495,H+.106,t),
        .064,tint(0x797a80,.8+r()*.45),detail?9:6);
    }
  }
  for(let j=0;j<=n;j++) box('wood',.042,(base+H)/2,start+j*w/n,.206,H-base,.145,
    tint(wood,.82+r()*.33),.62,.69);
}

// Set the actual houses back behind their garden walls. The roof slopes
// and deep exposed rafters are visible over the walls from the other bank.
function machiya(b,X,F,z,w,detail) {
  const r=b.r, frame=tint(0x72513b,.76+.49*r());
  const plaster=tint(r()>.55?0xd7c3a7:0xe1cdb0,.72+.29*r());
  const h=4.3+r()*1.29, depth=5.7+r()*.9;
  const terrace=2.31+r()*.38;
  const box=(m,x,y,t,a,c,d,col,ao=1,top=1)=>b.box(m,X+F*x,y,t,a,c,d,col,ao,0,0,top);
  box('plain',-depth/2,h/2,z,depth,h,w,plaster,.51,.76);
  const bays=Math.ceil(w/2.041);
  for(let i=0;i<bays;i++){
    const t=z-w/2+(i+.5)*w/bays;
    const opening=(w/bays)-.213;
    if(r()>.21){
      box('wood',.068,terrace+.89,t,.146,1.549,opening,frame,.64,.69);
      box('plain',.146,terrace+.89,t,.022,1.327,opening-.112,
        r()>.27?0x443e39:0x8a7762,.63,.43);
      for(let j=-1;j<=1;j++) box('wood',.169,terrace+.89+j*.398,t,.057,.054,opening,frame,.66);
      const n=detail?8:4;
      for(let j=1;j<n;j++) box('wood',.174,terrace+.89,t+opening*(j/n-.5),
        .063,1.397,.03,frame,.58,.59);
    }
    box('wood',.024,terrace*.48,t,.092,terrace*.96,opening,0x6d4c38,.58,.64);
    box('wood',.079,terrace*.47,t,.099,1.66,opening*.89,0x44342a,.6);
    for(let j=0;j<7;j++) box('wood',.158,terrace*.477,t+(j-3)*opening/8,.079,1.74,.061,frame,.61,.74);
  }
  for(let i=0;i<=bays;i++) box('wood',.024,h/2,z-w/2+i*w/bays,.205,h,.146,frame,.5,.67);
  for(const y of [.17,terrace-.197,terrace+.117,terrace+1.657,h-.125])
    box('wood',.064,y,z,.179,.163,w+.062,frame,.59);
  const pitch=.348+r()*.131, run=depth/2+1.04;
  const angle=Math.atan(pitch), ridge=h+pitch*depth/2;
  // Seal both gable ends up to the ridge, including their framing.
  const mid=X-F*depth/2;
  for (const s of [-1,1]){
    const t=z+s*w/2, i=b.use('plain');
    b.vertex(mid-s*depth/2,h,t,0,0,plaster,.63);
    b.vertex(mid+s*depth/2,h,t,1,0,plaster,.63);
    b.vertex(mid,ridge,t,.5,1,plaster,.49);
    b.part.idx.push(i,i+1,i+2);
    b.box('wood',mid,h,t,depth,.127,.153,frame,.65);
    b.box('wood',mid,(h+ridge)/2,t,.13,ridge-h,.15,frame,.6);
  }
  for (const s of [-1,1]){
    const Xc=X-F*depth/2+s*run/2, Yc=ridge-pitch*run/2;
    b.box('wood',Xc,Yc,z,run/Math.cos(angle),.213,w+.685,frame,.61,-s*angle);
    b.box('slate',Xc,Yc+.139,z,run/Math.cos(angle)+.085,.122,w+.796,
      tint(0x707174,.82+.29*r()),.59,-s*angle);
    for (let j=1;j<=3;j++) {
      const t=run*j/4;
      box('slate',-depth/2+s*F*t,ridge-pitch*t+.21,z,.076,.032,w+.763,0x88898b,.76);
    }
  }
  box('slate',-depth/2,ridge+.223,z,.368,.345,w+.883,0x6a6766,.64);
  box('slate',-depth/2,ridge+.42,z,.241,.086,w+.962,0x868488,.6);
  b.box('wood',X+F*.492,terrace-.066,z,1.32,.122,w+.355,frame,.68,-F*.203);
  b.box('slate',X+F*.501,terrace+.019,z,1.393,.096,w+.39,0x77736f,.63,-F*.203);
  for(const level of [terrace-.27,h-.493]){
    box('wood',.94,level,z,.201,.123,w+.627,frame,.55);
    const count=Math.ceil(w/(detail?.381:.584));
    for(let j=0;j<count;j++){
      const t=z-w/2+(j+.5)*w/count;
      b.box('wood',X+F*.515,level+.066,t,1.14,.103,.079,frame,.64,-F*.175);
    }
  }
  const tiles=Math.ceil((w+.685)/(detail?.266:.374));
  for(let j=0;j<tiles;j++){
    const t=z-(w+.685)/2+(j+.5)*(w+.685)/tiles;
    b.rod('slate',V(X-F*depth/2,ridge+.196,t),V(X+F*1.097,h-pitch*1.097+.2,t),
      .074,tint(0x848485,.8+.37*r()),6);
    b.rod('slate',V(X,terrace+.184,t),V(X+F*1.224,terrace-.061,t),
      .064,0x85827e,6);
  }
}

export function buildKyoto({scene,quality}) {
  const r=random(42179);
  const low=quality==='low', mats=surfaceMaps(random(676139),low);
  const batch=name=>new Craft(scene,mats,r,name);
  const path=batch('Philosopher’s Path');
  rails(path,low); lantern(path,-5.44,-1.78);
  marker(path,-5.27,2.38,1); marker(path,3.935,-13.24,1);
  path.finish();
  for(const z of bridges){
    const span=batch('Granite footbridge '+z);
    bridge(span,z); span.finish();
  }
  for(const F of [-1,1]){
    const left=F===1;
    // [gate center, style of adjoining wall, roof height]
    const frontage=left?
      [[-59,1,1.88],[-48,0,2.14],[-37,0,2.04],[-25.4,1,1.96],[-12.3,2,1.85],
       [-.2,0,2.37],[12.22,0,2.18],[24.82,2,1.88],[33,1,1.98]]:
      [[-58,2,2.06],[-45.3,0,2.17],[-34.5,1,1.97],[-23.7,0,2.26],[-13,0,2.32],
       [-4.31,1,1.81],[6.2,1,1.96],[17.33,2,1.96],[29,0,2.36]];
    const X=left?-7.41:6.78;
    const b=batch(left?'West gardens':'East gardens');
    for(let j=0;j<frontage.length;j++){
      const [center,style,h]=frontage[j];
      const start=j?(center+frontage[j-1][0])/2:-65;
      const end=j+1<frontage.length?(center+frontage[j+1][0])/2:35;
      const detail=!low && center>-31 && center<17;
      const width=left&&j===5?2.7:1.84+r()*.644;
      const height=left&&j===5?2.237:1.894+r()*.266;
      const gateX=X+F*(.104+r()*.103);
      gardenGate(b,gateX,F,center,width,height,detail,left?j%3!==2:j%2===1);
      gardenWall(b,X,F,start,center-width/2,style,h,detail);
      gardenWall(b,X,F,center+width/2,end,style,h,detail);
      machiya(b,X-F*(1.894+r()*2.366),F,(start+end)/2,end-start-1.476,detail);
      if(j%3===2) b.finish();
    }
    b.finish();
  }
}
