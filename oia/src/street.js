import * as T from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

const {sin,cos,min,max,abs,PI,hypot,floor}=Math;
const half=PI/2;
const ease=t=>t*t*(3-2*t);
const sat=x=>Math.min(1,Math.max(0,x));
function profile(knots,s){
  for(let j=1;j<knots.length;j++){
    const [a,x]=knots[j-1],[b,y]=knots[j];
    if(s<b)return x+(y-x)*ease(sat((s-a)/(b-a)));
  }
  return knots.at(-1)[1];
}
// Longitudinal coordinate s increases downhill. The two edges of the lane
// follow independent splines, including the bulb of the lookout terrace.
export const east=s=>profile([[-4,1.76],[-.4,1.37],[5.4,.167],[11,1.91],[16.6,.74],[19.4,1.53],[22,2.95],[23.3,2.95],[24.15,2.25]],s);
export const west=s=>profile([[-4,-1.42],[1.6,-1.45],[3.65,-1.18],[5.55,-1.47],[6.8,-.88],[10,-.63],[12,-.78],[16,-1.82],[19,-1.46],[22,-2.36],[24.2,-1.62]],s);
export const center=s=>(east(s)+west(s))*.5;
const lengths=[.45,.39,.4,.46,.41,.39,.44,.49,.42,.43,.45,.46,.89,.43,.44,.38,.4,.46,.51,.53,.48,.71,.41,.44,.51,.44,.45,.49,.46,.45,.85,.45,.43,.51,.39,.46,.41,.4,.51,.48];
const edges=[0];
for(let l of lengths)edges.push(edges.at(-1)+l);
export const endFlight=edges.at(-1);
const riser=.165;
export function height(s) {
  if(s<0)return -s*.31;
  let j=1;while(j<edges.length&&edges[j]<s)j++;
  if(j>=edges.length) return -6.6;
  const f=(s-edges[j-1])/lengths[j-1];
  return -(j-1+.67*f+.33*ease(sat((f-.2)/.6)))*riser;
}
// Smooth the height of the plaster over individual risers.
function rail(s){
  return (height(s-.425)+2*height(s-.206)+3*height(s)+2*height(s+.206)+height(s+.425))/9;
}
function head(s){
  return .712+rail(max(s,0))+.038*sin(1.37*s)+.016*sin(s*2.9)+.071*ease(sat((s-17)/4));
}
export function createStreet(scene,M,garden){
  let state=1349817;
  function rand(a=0,b=1){state=(Math.imul(state,1664525)+1013904223)>>>0;return a+state/4294967296*(b-a)}
  const pick=a=>a[floor(rand(0,a.length))];
  const groups=new Map();
  function add(g,m){
    if(!groups.has(m))groups.set(m,[]);
    g.deleteAttribute('uv');
    groups.get(m).push(g.index?g.toNonIndexed():g);
  }
  function block(m,x,y,z,w,h,d,rot=0,r=.042){
    const g=new RoundedBoxGeometry(w,h,d,r>.03?3:2,r),p=g.attributes.position;
    // Gentle slumping of the lime at the exposed corners.
    if(r>.03)for(let i=0;i<p.count;i++){
      const u=p.getX(i),v=p.getY(i),q=p.getZ(i);
      p.setXYZ(i,u+.009*sin(1.28*v+q*3),v+.011*cos(u*1.98+q*4.1),q+.012*sin(u*3.7-v*1.89));
    }
    add(g.rotateY(rot).translate(x,y,z),m);
  }
  // A sweep with rounded coping. Thickness, batter and surface undulate at
  // different scales, including a narrow ledge just below the crest.
  function wall(curve,n,width,mat,depth=6){
    const pos=[],inds=[],k=18;
    for(let i=0;i<=n;i++){
      const t=i/n,[x,h,z]=curve(t);
      const [ax,,az]=curve(max(0,t-.001)),[bx,,bz]=curve(min(1,t+.001));
      const ds=hypot(bx-ax,bz-az),nx=(az-bz)/ds,nz=(bx-ax)/ds;
      const b=width*.5+.011*sin(2.7*x-z*2.05)+.005*cos(z*6.3+x);
      const section=[[-b-.07,-depth],[-b-.04,-1.3],[-b-.02,-.6],[-b,-.12],[-b-.007,-.074],[-b-.009,-.046],[-b,-.021],[-b+.023,-.003],[-b*.45,.004],[b*.29,.007],[b-.026,0],[b,-.015],[b+.011,-.045],[b+.01,-.074],[b,-.12],[b+.019,-.62],[b+.042,-1.23],[b+.08,-depth]];
      for(let j=0;j<k;j++){
        const [offset,v]=section[j];
        const u=offset+.006*cos(x*6+z*5-v*3)+.005*sin(x*3+z*11+v*3)+.003*sin(z*25+x*12+v*8);
        pos.push(x+u*nx,h+v+.005*sin(z*13+x*9+u*4)+.002*cos(x*25+z*30),z+u*nz);
        if(i&&j){
          const o=i*k+j;
          inds.push(o-k-1,o,o-1,o-k-1,o-k,o);
        }
      }
    }
    const g=new T.BufferGeometry();
    g.setAttribute('position',new T.Float32BufferAttribute(pos,3));
    g.setIndex(inds);g.computeVertexNormals();
    add(g,mat);
  }
  wall(t=>{let s=-5+29*t;return [east(s)+.145,head(s)+.3*max(0,-s),-s]},363,.294,M.lime,15);
  wall(t=>[2.62-6*t,-5.73+.048*sin(5*t)+.048*cos(10*t),-23.97-.35*sin(t*PI)],82,.32,M.lime,12);
  wall(t=>{let s=7.2+16.9*t;return [west(s)-.26,rail(s)+.074+.027*sin(5*t),-s]},189,.31,M.render);
  // The lightweight step bodies support a bed of individually shaped paving.
  // Fan the nosings across each bend instead of slicing the lane on a grid.
  // The same shear applies to the bedding, individual stones and scattered petals.
  function wind(x,s){
    if(s<0||s>=endFlight)return s;
    const slope=center(s+.5)-center(s-.5);
    const k=-.38*slope+.023*sin(s*6.15)+.011*cos(s*5.3);
    return s+max(-1.72,min(1.72,x-center(s)))*k*ease(sat((endFlight-s)*1.6))*ease(sat(s*1.5));
  }
  function slab(s0,s1,l0,l1,r0,r1,y){
    const top=y-.012,base=y-.48;
    const g=new T.BoxGeometry(1,1,1,1,1,1);
    const p=g.attributes.position;
    for(let i=0;i<p.count;i++){
      const u=p.getX(i)>0,v=p.getZ(i)>0;
      const x=v?(u?r0:l0):(u?r1:l1);
      p.setXYZ(i,x,p.getY(i)>0?top:base,-wind(x,v?s0:s1));
    }
    g.computeVertexNormals(); add(g,M.mortar);
  }
  // Convex Voronoi cells are clipped within a tread, chipped along the edges
  // and surfaced with a small, variably polished crown.
  const pp=[],cc=[],tt=[];
  function paver(poly,y,color,lip=false){
    if(poly.length<3)return;
    const cx=poly.reduce((v,p)=>v+p[0],0)/poly.length, cs=poly.reduce((v,p)=>v+p[1],0)/poly.length;
    const base=y+rand(-.006,.006);
    const edge=[];
    for(let j=0;j<poly.length;j++){
      const a=poly[j],b=poly[(j+1)%poly.length];
      const dx=b[0]-a[0],dz=b[1]-a[1],dist=hypot(dx,dz);
      if(dist<.008)continue;
      const n=max(1,Math.ceil(dist/.048));
      for(let k=0;k<n;k++){
        const t=k/n;
        let x=a[0]+t*dx,s=a[1]+t*dz;
        const dt=hypot(x-cx,s-cs),f=min(.49,(k===0?rand(.011,.029):rand(-.002,.014))/max(.01,dt));
        edge.push([x+(cx-x)*f,s+(cs-s)*f,rand(-.0055,.0055)]);
      }
    }
    if(edge.length<3)return;
    let start=pp.length/3;
    const c=new T.Color(color).multiplyScalar(rand(.88,1.11));
    for(let [x,s,j] of edge){
      const inv=1/max(.035,hypot(x-cx,s-cs));
      for(let [r,h,f] of [[-.002,-.034,.55],[0,-.009,.82],[.009,-.002,.958],[.019,.001,1]]){
        pp.push(x+(cx-x)*r*inv,base+h+j,-s-(cs-s)*r*inv);
        const l=f*rand(.93,1.03);
        cc.push(c.r*l,c.g*l,c.b*l);
      }
    }
    const cap=pp.length/3;
    pp.push(cx,base+(lip?.001:.003),-cs);cc.push(c.r*1.02,c.g*1.02,c.b*1.02);
    for(let j=0;j<edge.length;j++){
      const a=start+4*j,b=start+4*((j+1)%edge.length);
      for(let i=0;i<3;i++)tt.push(a+i,b+i,b+i+1,a+i,b+i+1,a+i+1);
      tt.push(a+3,b+3,cap);
    }
  }
  function cut(poly,a,b){
    const dx=b[0]-a[0], dz=b[1]-a[1], x=(a[0]+b[0])*.5, z=(a[1]+b[1])*.5;
    const d=u=>(u[0]-x)*dx+(u[1]-z)*dz;
    const out=[];
    for(let j=0;j<poly.length;j++){
      const p=poly[j],q=poly[(j+1)%poly.length];
      const l=d(p),r=d(q);
      if(l<=0)out.push(p);
      if((l<=0)!==(r<=0)){
        const f=l/(l-r);
        out.push([p[0]+(q[0]-p[0])*f,p[1]+(q[1]-p[1])*f]);
      }
    }
    return out;
  }
  function tread(s,t,y,front=true){
    const l=min(west(s),west(t))-.35-(s>6.42?.916:0.),r=max(east(s),east(t))+.18;
    const start=s-.004,end=t+(front?.014:.006);
    slab(s-.01,t+.008,l,l,r,r,y);
    const depth=t-s;
    const strip=front?rand(.049,.109):0;
    const n=Math.ceil((r-l)/rand(.294,.567)), k=Math.ceil((depth-strip)/.43);
    const sites=[];
    for(let row=0;row<k;row++)for(let i=0;i<n;i++){
      sites.push([l+(r-l)*(i+rand(.13,.89))/n,start+(depth-strip)*(row+rand(.09,.94))/k]);
    }
    for(let p of sites){
      let poly=[[l,start],[r,start],[r,end-strip],[l,end-strip]];
      for(let q of sites)if(p!==q && hypot(q[0]-p[0],q[1]-p[1])<1.5)poly=cut(poly,p,q);
      paver(poly,y,pick([0xb8a186,0xd6bea2,0xbdab95,0xc4af95,0xb29c86,0xb2a28c,0xd6c3ad,0xb59d88,0xc9b7a4,0xaf9984]));
    }
    for(let x=l;front&&x<r;){
      const u=min(r,x+rand(.35,1.24));
      paver([[x,end-strip-.006],[u,end-strip-.005],[u,end],[x,end]],y+.003,pick([0xfff6e7,0xf4e9d6,0xefe1c9]),true);
      x=u;
    }
  }
  for(let i=-11;i<0;i++)tread(.46*i,.46*(i+1),-.143*i);
  for(let j=0;j<lengths.length;j++)tread(edges[j],edges[j+1],-.165*j);
  for(let j=endFlight;j<24;j+=1.12)tread(j,min(j+1.12,24.31),-6.6,false);
  const stones=new T.BufferGeometry();
  for(let j=0;j<pp.length;j+=3)pp[j+2]=-wind(pp[j],-pp[j+2]);
  stones.setAttribute('position',new T.Float32BufferAttribute(pp,3));
  stones.setAttribute('color',new T.Float32BufferAttribute(cc,3));
  stones.setIndex(tt);stones.computeVertexNormals();
  add(stones,M.paving);
  // The thick substructure continues down to the volcanic shelf.
  for(let s=-5;s<24;s+=.4){
    const r=east(s+.2),l=west(s+.2);
    block(M.sand,(l+r)*.5-.23,height(s)-7.33,-s-.2,r-l+.65,14,.51,0,.015);
  }
  function panel(m,x,y,z,rot,u,v,q,w,h,d,r){
    block(m,x+cos(rot)*u+sin(rot)*q,y+v,z-sin(rot)*u+cos(rot)*q,w,h,d,rot,r);
  }
  function house(x,s,y,rot,w,h,blue,arched=false,dw=1.06,dh=2.14,tint=M.lime){
    const make=(m,...args)=>panel(m,x,y,-s,rot,...args);
    make(tint,0,h/2-3.9,-1.626,w,h+7.8,3.06,.095);
    make(M.edging,0,h-.035,-1.581,w+.033,.14,3.067,.043);
    make(M.render,0,h+.037,-.163,w+.006,.116,.232,.033);
    if(blue){
      make(M.stone,0,-.103,.092,dw+.44,.205,.565,.018);
      make(M.mortar,0,-.376,.1,dw+.44,.4,.63,.027);
      garden.door({x,y,z:-s,rot,w:dw,h:dh,blue,arched,seed:floor(rand(1,300000))});
    }
  }
  function vase(x,y,s,r,kind='flowers'){
    garden.pot({x,y,z:-s,r,kind,seed:floor(rand(1,4000000))});
  }
  function ledge(x,y,s,w,d,positions){
    block(M.render,x,y-.96,-s,w,1.82,d,0,.055);
    block(M.edging,x,y-.043,-s,w+.018,.087,d+.01,0,.018);
    for(let [dx,ds,r,k] of positions)vase(x+dx,y,s+ds,r,k);
  }
  function vine(x,y,s,rot,w,h,d){
    garden.vine({x,y,z:-s,rot,w,h,d,seed:floor(rand(1,6000000))});
  }
  function windowAt(x,y,s,rot=half,w=.8,h=.99){
    garden.window({x,y,z:-s,rot,w,h,seed:floor(rand(1,400000))});
  }
  // Upper lane. Both doors have level sills which run into the uphill riser.
  house(-1.778,2.803,-.897,1.348,1.836,2.554,'faded',false,1.062,2.069,M.lime);
  block(M.render,-3.54,0,-.083,3.51,4.61,3.992,-.07,.083);
  windowAt(-1.76,.84,.29);
  block(M.white,-3.76,-2.33,-4.08,3.35,7.52,1.77,0,.121);
  block(M.lime,-2.235,-.065,-4.39,.61,2.56,1.43,0,.08);
  windowAt(-1.924,.016,4.267,half,.675,.641);
  garden.window({x:-1.313,y:-1.311,z:-4.22,rot:half,w:.755,h:.318,seed:13962});
  ledge(-1.68,-.868,4.113,.728,1.341,[[.173,-.125,.174],[-.041,.177,.148,'herb'],[.15,.459,.165]]);
  ledge(-1.88,-.586,5.026,.599,.53,[[.152,.053,.128]]);
  ledge(-1.62,-.087,1.076,.876,.766,[[.204,-.046,.202,'herb']]);
  house(-1.951,5.882,-1.944,.737,2.77,2.766,'cobalt',true,1.04,2.18,M.white);
  block(M.render,-3.59,-2.8,-5.51,2.39,8.32,2.45,.191,.18);
  block(M.sand,-4.65,1.05,-7.51,3.29,3.7,4,.118,.109);
  windowAt(-3.004,1.308,7.773,1.689,.732,.88);
  vine(-1.979,1.855,3.633,1.35,2.81,1.042,.901);
  vine(-2.097,1.485,4.902,1.113,2.04,1.237,.757);
  vine(-1.956,.975,5.91,.742,2.677,.732,.776);
  vine(-1.205,.791,6.793,.924,1.316,2.51,.698);
  vine(-3.98,2.817,5.16,1.396,4.68,1.877,.899);

  // Recesses, raised courtyards and extra dwellings around the second bend.
  house(-1.865,8.294,-2.83,1.29,2.788,2.81,null);
  windowAt(-1.949,-1.984,8.327,1.29,.68,.951);
  block(M.white,-2.965,-5.38,-10.18,2.718,8.21,3.27,.056,.081);
  ledge(-1.222,-2.79,9.636,.929,1.683,[[.011,-.52,.171],[.018,.054,.208,'herb'],[.083,.539,.151]]);
  vine(-1.79,-.048,8.228,1.251,1.923,1.295,.536);
  house(-1.274,11.861,-3.927,1.641,2.96,2.831,'aqua',true,1.176,2.15);
  vine(-1.417,-1.117,11.23,1.482,3.472,1.27,.593);
  block(M.render,-4.065,-5.209,-14.03,4.2,6.04,3.963,.028,.098);
  windowAt(-1.952,-3.679,14.419,half,1.03,1.12);
  ledge(-1.807,-4.36,14.569,.845,1.588,[[.177,-.491,.192],[.181,.043,.185],[.158,.552,.161,'herb']]);
  house(-2.27,16.688,-5.751,1.361,3.59,2.811,null,false,1,2,M.sand);
  windowAt(-2.345,-4.704,16.792,1.361,.78,.89);
  vine(-2.322,-2.97,16.341,1.359,2.738,1.665,.747);
  house(-2.308,18.945,-6.43,.982,2.609,2.794,null);
  house(-2.773,22.077,-6.59,1.796,4.547,3.13,'cobalt',true,1.193,2.302,M.white);
  vine(-2.91,-3.48,21.831,1.664,3.69,1.175,.702);
  ledge(-2.365,-6.107,20.867,1.13,1.388,[[.361,-.145,.192],[.078,.318,.184,'herb']]);
  // Return at the top of the street, looking back uphill.
  block(M.white,-3.026,-1.466,3.297,2.45,8.767,3.742,.014,.084);
  house(.178,-4.28,1.355,PI,6.38,3.305,'aqua',true,1.277,2.395);
  windowAt(-1.481,2.44,-4.32,PI,.819,1);
  vine(.387,4.658,-4.2,PI,4.611,1.444,.75);
  // Flower beds run along the sea face, backed by the retaining wall.
  for(let [s,w,h,d] of [[2.585,2.83,1.135,.763],[4.675,2.485,1.218,.795],[6.983,2.488,1.41,.792],[10.938,2.758,1.205,.689],[15.309,2.377,.956,.62],[19.183,2.116,1.157,.691]]){
    const x=east(s)+.982, y=head(s)-.292-.303*ease(sat((s-3.3)/3.5));
    const a=Math.atan2(w,east(s+w/2)-east(s-w/2));
    block(M.white,x,y-4.595,-s,w+.145,8.27,1.117,a,.092);
    block(M.rock,x,y-.521,-s,w+.093,.183,1.009,a,.055);
    vine(x,y-(s<4.8?.021:.206),s,a,w,h,d);
  }
  // Planters frame the overlook without narrowing the landing.
  block(M.lime,3.693,-9.849,-25.675,1.594,6.154,1.87,.213,.069);
  block(M.rock,3.693,-6.764,-25.675,1.584,.092,1.81,.213,.049);
  vine(3.674,-6.445,25.784,1.878,2.054,1.133,.889);
  block(M.render,-.801,-6.392,-23.65,1.436,.395,.502,-.076,.062);
  block(M.chalk,-.8,-6.175,-23.65,1.475,.099,.533,-.076,.036);
  vase(-1.254,-6.121,23.647,.187);
  vase(-.722,-6.121,23.677,.153,'herb');
  // Small fallen bracts and loose flakes collect near the edges.
  const fallen=[0xad0c4c,0xe7356d,0x8d574b,0x862838,0xc7a570,0x96501c].map(color=>new T.MeshStandardMaterial({color,side:T.DoubleSide}));
  for(let j=0;j<289;j++){
    const s=rand(.8,18.45), side=rand()<.65;
    const x=side?west(s)+rand(.03,.66):east(s)-rand(.04,.54);
    const g=new T.CircleGeometry(rand(.006,.022),6).scale(.61,1,1);
    g.attributes.position.setZ(0,-.005);
    add(g.rotateX(-half).rotateY(rand(0,6.28)).translate(x,-.165*(edges.findIndex(e=>e>s)-1)+.012,-wind(x,s)),pick(fallen));
  }
  for(let [mat,arr]of groups){
    const mesh=new T.Mesh(mergeGeometries(arr,false),mat);
    mesh.name=mat===M.paving?'Pumice and limestone flagging':'Terrace masonry';
    mesh.castShadow=mesh.receiveShadow=true;scene.add(mesh);
    for(let g of arr)g.dispose();
  }
  garden.finish();
}
