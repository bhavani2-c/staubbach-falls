import * as T from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { randomFor, joinery, earthenware, foliageAtlas, oxidation, contact, metal } from './gardenPaint.js';

const V=(...args)=>new T.Vector3(...args), C=value=>new T.Color(value);
const tau=2*Math.PI, {sin,cos,sqrt,abs}=Math;
const sides=[-1,1], up=V(0,1,0), front=V(0,0,1);
const tint=(value,mul=1)=>C(value).multiplyScalar(mul);

// Static details are batched once per surface or localized canopy. All dimensions in metres.
export function createGarden(scene,M) {
  const [faded,cobalt,aqua]=joinery();
  const clay=earthenware(), rust=oxidation(), atlas=foliageAtlas();
  const iron=metal(), underPot=contact();
  const matte=new T.MeshStandardMaterial({vertexColors:true,roughness:.92});
  const glass=new T.MeshStandardMaterial({color:0x235473,metalness:.73,roughness:.16});
  const foliage=new T.MeshLambertMaterial({map:atlas,alphaTest:.49,side:T.DoubleSide,vertexColors:true});
  const clock={value:0};
  foliage.onBeforeCompile=shader=>{
    shader.uniforms.gardenTime=clock;
    shader.vertexShader='uniform float gardenTime;\nattribute float sway;\n'+shader.vertexShader.replace('#include <begin_vertex>', `
      #include <begin_vertex>
      float phase = dot(position, vec3(1.12, .56, .75));
      float swell = sin(gardenTime * 1.25 + phase) + .46*sin(gardenTime * 2.91 - phase*2.);
      transformed += sway*vec3(swell, .35*sin(gardenTime*1.7+phase), .6*cos(phase*1.6+gardenTime*1.26));
    `);
    // Simulated diffuse transmission through the thin bracts, conserving their saturated pink.
    shader.fragmentShader=shader.fragmentShader.replace('#include <opaque_fragment>',`
      float bract = smoothstep(.042,.25,diffuseColor.r-diffuseColor.g);
      float transmitted = 0.0;
      #if NUM_DIR_LIGHTS > 0
        transmitted = max(dot(-normal, directionalLights[0].direction), 0.0) * .33;
      #endif
      outgoingLight += diffuseColor.rgb * (.04 + transmitted + bract * .16);
      #include <opaque_fragment>
    `);
  };
  const batches=new Map(), sources=[], root=new T.Matrix4();
  let random=randomFor(1), placed=0, canopy=null;
  const between=(a,b)=>a+(b-a)*random();
  const choose=list=>list[Math.floor(random()*list.length)];
  function begin({x,y,z,rot=0,seed}) {
    placed++;
    random=randomFor(seed??placed*119);
    root.makeRotationY(rot).setPosition(x,y,z);
    canopy={};
  }
  function batch(mat){
    const key=mat===foliage?canopy:mat;
    if(!batches.has(key))batches.set(key,{mat,p:[],n:[],uv:[],c:[],idx:[],sway:[]});
    return batches.get(key);
  }
  function add(g,mat,col=0xffffff,opt={}){
    const b=batch(mat), base=b.p.length/3;
    const {position:p,normal:n,uv}=g.attributes;
    const dye=tint(col), v=V(), N=V();
    for(let i=0;i<p.count;++i){
      v.fromBufferAttribute(p,i); N.fromBufferAttribute(n,i);
      let u=uv?.getX(i)||0, t=uv?.getY(i)||0;
      if(opt.wood){
        u=(opt.across?v.y:v.x)/.73+opt.ou+v.z*.7;
        t=(opt.across?v.x:v.y)/1.54+opt.ov;
      }
      const ao=opt.ao?opt.ao(v,N,u,t):1;
      v.applyMatrix4(root);N.transformDirection(root);
      b.p.push(v.x,v.y,v.z);b.n.push(N.x,N.y,N.z);b.uv.push(u,t);
      b.c.push(dye.r*ao,dye.g*ao,dye.b*ao);
    }
    if(g.index){
      for(let j=0;j<g.index.count;j++)b.idx.push(g.index.getX(j)+base);
    }else for(let i=0;i<p.count;i++)b.idx.push(base+i);
  }
  function box(mat,col,x,y,z,w,h,d,r=0,rx=0,rz=0){
    const g=r?new RoundedBoxGeometry(w,h,d,1,r):new T.BoxGeometry(w,h,d);
    if(rx)g.rotateX(rx);
    if(rz)g.rotateZ(rz);
    g.translate(x,y,z);
    const wood=mat===faded||mat===cobalt||mat===aqua;
    add(g,mat,col,wood?{wood,across:w>h,ou:random(),ov:random(),
      ao:(v,n)=>.73+.27*Math.max(0,n.z)}:{});
  }
  function pipe(mat,col,a,b,r,rTop=r,n=8) {
    const direction=b.clone().sub(a), length=direction.length();
    if(length<.00001)return;
    const g=new T.CylinderGeometry(rTop,r,length,n,1,true);
    g.applyQuaternion(new T.Quaternion().setFromUnitVectors(up,direction.normalize()));
    g.translate((a.x+b.x)*.5,(a.y+b.y)*.5,(a.z+b.z)*.5);
    add(g,mat,col);
  }
  function ring(x,y,z,r,t,col,rx=0){
    const g=new T.TorusGeometry(r,t,6,18);
    if(rx)g.rotateX(rx);
    add(g.translate(x,y,z),iron,col);
  }
  function stud(x,y,z,r,col=0x775336) {
    add(new T.SphereGeometry(r,7,4).scale(1,1,.71).translate(x,y,z),iron,col);
  }
  function streak(x,y,z,w,h) {
    add(new T.PlaneGeometry(w,h).translate(x,y-h*.44,z),rust);
  }
  function latch(x,y,z,arched) {
    const dark=0x473731, oxidized=0x92532f, burnish=0xb58c61;
    box(iron,dark,x,y,z,.368,.047,.012,.003);
    for(const [o,r] of [[-.122,.048],[-.064,.029],[.086,.04],[.154,.028]]){
      box(iron,oxidized,x+o,y,z+.006,r,.09,.007,.003);
      for(const s of sides) stud(x+o,y+s*.031,z+.012,.0067,burnish);
      box(iron,dark,x+o,y,z+.024,r*.66,.04,.034,.009);
      streak(x+o,y-.028,z-.004,r*1.08,between(.069,.104));
    }
    pipe(iron,burnish,V(x-.157,y,z+.021),V(x+.175,y,z+.021),.0102,.0102,12);
    pipe(iron,dark,V(x+.017,y,z+.022),V(x+.022,y-.011,z+.078),.009,.007);
    stud(x+.022,y-.011,z+.077,.015,burnish);
    const cx=x-.053,cy=y-.146,pz=arched?.006:z-.006;
    ring(cx,cy,pz+.048,.049,.0068,0xa36539,.13);
    box(iron,dark,cx,cy+.053,pz+.019,.024,.031,.068,.007);
    stud(cx,cy+.054,pz+.048,.014,burnish);
    box(iron,oxidized,x+.051,y-.122,pz,.039,.071,.016,.009);
    stud(x+.051,y-.112,pz+.008,.008,0x17120e);
    box(iron,0x17120e,x+.051,y-.124,pz+.009,.009,.015,.003);
    streak(cx,cy+.053,pz+.001,.031,.142);
    streak(x+.051,y-.124,pz+.001,.033,.128);
  }
  function hinge(x,y,z,dir,length) {
    const center=x+dir*length*.5;
    box(iron,0x483127,center,y,z,length,.037,.009,.004);
    box(iron,0x5c3521,x+dir*length,y,z+.001,.045,.044,.008,.002,0,Math.PI*.25);
    for(const dx of [.16,.53,1]){
      stud(x+dir*length*dx,y,z+.005,.0087);
      streak(x+dir*length*dx,y-.01,z-.004,.033,between(.028,.044));
    }
    pipe(iron,0x55351e,V(x,y-.061,z+.005),V(x,y+.061,z+.005),.014,.014,10);
    stud(x,y+.06,z+.004,.016);
  }
  function portal(w,h,arched) {
    const r=w/2, spring=arched?h-r:h;
    const trim=arched?.124:.153;
    // Dark reveal visible through the plank seams.
    box(matte,0x241c16,0,spring/2,-.085,w,spring,.09);
    if(arched)add(new T.CylinderGeometry(r,r,.071,48).rotateX(Math.PI/2).translate(0,spring,-.084),matte,0x261e19);
    for(const s of sides){
      if(arched){
        const courses=Math.round(spring/.34);
        for(let j=0;j<courses;j++){
          const t=spring/courses;
          box(M.stone,0xffffff,s*(r+trim/2),t*(j+.5),-.014,trim+between(-.006,.012),t-.003,.262+between(-.009,.01),.007);
        }
      }else box(M.white,0xffffff,s*(r+trim/2),spring/2,-.017,trim,spring+.02,.305,.022);
    }
    if(!arched)box(M.white,0xffffff,0,h+.079,-.017,w+trim*2,.177,.305,.018);
    else{
      const n=15;
      for(let i=0;i<n;i++){
        const a=i*Math.PI/n+.002, b=(i+1)*Math.PI/n-.002;
        const inner=r+.004, outer=r+trim+between(-.008,.01)+(i===7?.037:0);
        const shape=new T.Shape();
        shape.absarc(0,0,outer,a,b,false);shape.absarc(0,0,inner,b,a,true);
        shape.closePath();
        const g=new T.ExtrudeGeometry(shape,{depth:between(.239,.262),curveSegments:2,bevelSize:.002,bevelThickness:.005,bevelSegments:2});
        add(g.translate(0,spring,-.138),M.stone);
      }
    }
    box(M.stone,0xffffff,0,.011,.039,w+.074,.036,.34,.008);
  }
  // Olive-green enamel shades, swan necks and a turned porcelain bulb.
  const enamel=new T.MeshStandardMaterial({color:0x314441,metalness:.36,roughness:.37});
  const globe=new T.MeshStandardMaterial({color:0xfff4d7,roughness:.33});
  function sconce(x,y){
    const z=-.058;
    box(iron,0x47362a,x,y,z,.094,.179,.097,.018);
    for(let v of [-.061,.061])stud(x,y+v,z+.051,.009);
    const arm=new T.CubicBezierCurve3(
      V(x,y,z),V(x,y+.004,.081),V(x,y+.178,.26),V(x,y-.026,.26)
    );
    add(new T.TubeGeometry(arm,14,.009,7,false),iron,0x513827);
    const bell=new T.LatheGeometry([[.132,0],[.136,.006],[.13,.016],[.091,.032],[.05,.071],[.042,.088],[.03,.094],[.03,.117],[0,.117]].map(p=>new T.Vector2(...p)),24);
    add(bell.translate(x,y-.127,.26),enamel);
    add(new T.CylinderGeometry(.115,.13,.007,24).translate(x,y-.128,.26),globe);
    add(new T.SphereGeometry(.043,16,12).scale(.94,1.37,.94).translate(x,y-.149,.26),globe,0xfff2d7);
  }
  function door(o) {
    begin(o);
    const {w,h,arched=false,blue='faded'}=o;
    const paint=({faded,cobalt,aqua})[blue]||faded;
    portal(w,h,arched);
    if(arched&&o.z< -8)sconce(w*.5+.309,h-.181);
    const r=w/2, spring=h-(arched?r:0);
    const n=2*Math.max(3,Math.round(w/.24)), pitch=(w-.024)/n;
    const light=()=>tint(0xffffff,between(.78,1.11));
    for(let i=0;i<n;++i){
      const x=(i-(n-1)/2)*pitch, width=pitch-between(.002,.006);
      const g=new RoundedBoxGeometry(width,h-.053,.053,1,.004).translate(x,h/2+.014,between(-.027,-.023));
      if(arched) {
        const p=g.attributes.position;
        for(let j=0;j<p.count;++j){
          if(p.getY(j)>h*.5){
            const u=p.getX(j);
            p.setY(j,p.getY(j)-r+sqrt(Math.max(.00001,r*r-u*u)));
          }
        }
        g.computeVertexNormals();
      }
      add(g,paint,light(),{wood:true,ou:random(),ov:random(),ao:(v,n)=>Math.max(.48,(v.y<.08?.71:1)*(.7+.3*n.z))});
    }
    const mid=Math.min(h*.48,1.08);
    const thick=.037;
    if(!arched){
      // Recessed panels, thin quarter-round mouldings, deep paired stiles.
      for(const s of sides){
        for(const x of [r-.05,.048])box(paint,light(),s*x,h/2+.012,.021,.078,h-.056,thick,.005);
        for(const [y,b]of [[.113,.142],[mid,.147],[h-.09,.118]]) {
          box(paint,light(),s*r*.5,y,.021,r-.169,b,thick,.006);
        }
        for(const [y0,y1] of [[.19,mid-.077],[mid+.077,h-.156]]){
          for(const x of [.095,r-.097])box(paint,light(),s*x,(y0+y1)/2,.013,.017,y1-y0,.031,.008);
          for(const y of [y0,y1])box(paint,light(),s*r*.5,y,.013,r-.187,.017,.032,.006);
        }
      }
    }else{
      for(const y of [.237,mid,spring-.103])box(paint,light(),0,y,.021,w-.047,.102,thick,.005);
      const count=20;
      for(let i=0;i<count;i++){
        const a=Math.PI*(i+.5)/count;
        const q=r-.037;
        box(paint,light(),q*cos(a),spring+q*sin(a),.017,tau*q/(2*count)+.002,.05,.03,0,0,a-Math.PI/2);
      }
      for(const s of sides)box(paint,light(),s*(r-.037),spring/2+.018,.016,.05,spring-.04,.027,.003);
    }
    for(const s of sides){
      for(const y of arched?[.237,spring-.103]:[.113,h-.092]){
        hinge(s*(r-.025),y,.045,-s,Math.min(w*.236,.26));
      }
    }
    latch(arched?w*.196:0,mid,.046,arched);
  }
  function shutter(o){
    begin(o);
    const {w,h}=o, paint=choose([aqua,faded,cobalt]), rim=.048;
    box(M.white,0xffffff,0,h/2,.027,w+.13,h+.105,.082,.023);
    box(M.stone,0xffffff,0,-.037,.085,w+.24,.084,.196,.013);
    box(glass,0xffffff,0,h/2,.071,w,h,.014);
    for(const s of sides){
      const x=s*w*.25;
      for(const a of sides)box(paint,0xffffff,x+a*(w*.25-rim*.55),h/2,.096,rim,h,.057,.004);
      for(const y of [rim/2,h-rim/2,h*.42])box(paint,0xffffff,x,y,.096,w*.5-.08,rim,.056,.004);
      const count=Math.floor((h-2*rim)/.046);
      for(let j=0;j<count;j++){
        const y=rim+(j+.55)*(h-2*rim)/count;
        if(abs(y-h*.42)<rim*.78)continue;
        box(paint,tint(0xffffff,between(.72,1.02)),x,y,.092,w*.5-rim*2,.051,.013,0,-.72);
      }
      for(const y of [h*.13,h*.87])hinge(s*(w*.5-.018),y,.13,-s,.047);
    }
    box(iron,0x433222,0,.42*h,.133,.102,.023,.014);
  }
  // The cards live in the plant's own frame. They neither billboard nor turn with the viewer.
  function spray(center,dir,roll,size,aspect,tile,dye,sway) {
    const b=batch(foliage), base=b.p.length/3;
    const along=dir.clone().normalize();
    const across=V().crossVectors(along,abs(along.z)<.96?front:up).normalize().applyAxisAngle(along,roll);
    const normal=V().crossVectors(across,along).normalize().transformDirection(root);
    const cx=(tile%4)*.25+.125, cy=.875-.25*Math.floor(tile/4);
    const magenta=tile>=4&&tile<12;
    for(let j=0;j<4;j++) {
      const dx=j===0||j===3?-1:1, dy=j<2?-1:1;
      const v=center.clone().addScaledVector(across,dx*size*aspect*.5).addScaledVector(along,dy*size*.5).applyMatrix4(root);
      b.p.push(v.x,v.y,v.z);
      b.n.push(normal.x,normal.y,normal.z);
      b.uv.push(cx+.123*dx,cy+.123*dy);
      const ao=magenta?1:(dy>0?1:.68);
      b.c.push(dye.r*ao,dye.g*ao,dye.b*ao);
      b.sway.push(sway*(dy>0?1:.81));
    }
    b.idx.push(base,base+1,base+2,base,base+2,base+3);
  }
  function direction(a,h) {
    const r=sqrt(Math.max(0,1-h*h));
    return V(cos(a)*r,h,sin(a)*r);
  }
  function twig(a,b,r,shade) {
    pipe(matte,shade,a,b,r,.63*r,r>.014?6:4);
  }
  function pot(o){
    begin(o);
    const {r,kind}=o;
    add(new T.PlaneGeometry(2.08*r,2.08*r).rotateX(-Math.PI/2).translate(0,.001,0),underPot);
    const flower=kind==='flowers';
    const h=r*between(1.23,1.68), base=between(.47,.63), bulge=between(.76,.91);
    const turn=between(.76,1.22);
    const warm=choose([0xffecd9,0xf2d6c3,0xfffffc,0xfff4e5,0xffe1c2]);
    // Thrown, lightly warped terracotta. Profile includes the inner wall and rolled lips.
    function lathe(profile,brightness){
      const g=new T.LatheGeometry(profile.map(([x,y])=>new T.Vector2(x*r,y*h)),36);
      const p=g.attributes.position;
      for(let i=0;i<p.count;i++) {
        const x=p.getX(i),y=p.getY(i),z=p.getZ(i);
        const stretch=1+.008*sin(3*Math.atan2(z,x)+turn)+.005*sin(y*51+3*turn);
        p.setXYZ(i,x*stretch,y*(1+.006*sin(z*17+x*9)),z*stretch);
      }
      g.rotateY(tau*random());
      g.computeVertexNormals();
      add(g,clay,tint(warm,turn*brightness),{ao:v=>v.y<h*.22?.69:v.y<h*.81&&v.y>h*.72?.75:1});
    }
    lathe([[0,0],[.65,0],[.69,.022],[.758,.086],[.754,.113],[.72,.121],[.706,.105],[.678,.069],[.44,.047],[0,.047]],1);
    lathe([[0,.031],[base,.031],[base+.01,.066],[base-.01,.087],[base,.121],[base+.01,.15],
      [bulge-.078,.42],[bulge,.628],[.882,.69],[.89,.71],[.907,.73],[.898,.746],[.89,.754],
      [.9,.772],[.973,.79],[.99,.814],[1,.953],[.996,.982],[.972,1],[.912,1],[.882,.981],
      [.88,.94],[.82,.777],[.75,.45],[0,.4]],.99);
    const soil=h*.92;
    add(new T.CylinderGeometry(.87*r,.8*r,.119*h,30).translate(0,soil-.062*h,0),matte,0x392721);
    for(let i=0;i<22;i++) {
      const radius=between(.3,.826)*r, a=tau*random();
      const stone=new T.IcosahedronGeometry(r*between(.025,.08)).scale(1,.6,.85);
      add(stone.translate(radius*cos(a),soil-.001,radius*sin(a)),matte,choose([0x543621,0x2c1d14,0x7e5839,0x977953]));
    }
    const top=V(0,soil,0), growth=between(.9,1.32);
    const green=flower?[0x556121,0x779126,0x456416,0x819036]:[0x708536,0x80995a,0x778348,0x566529,0x9ca15c];
    const n=flower?32:56;
    for(let i=0;i<n;i++){
      const a=i*2.39996+random()*.35, radius=sqrt(random());
      const offset=V(cos(a),0,sin(a));
      const start=top.clone().addScaledVector(offset,radius*r*.35);start.y-=.02;
      const end=top.clone().addScaledVector(offset,radius*r*between(.92,1.21));
      end.y+=(.51+1.08*(1-radius))*r*growth*between(.55,1.14);
      if(flower&&i%4===0)end.y+=between(.24,.56)*r;
      const bend=start.clone().lerp(end,.53);
      bend.addScaledVector(up,r*.166);
      twig(start,bend,r*.011,0x564928);twig(bend,end,r*.009,0x6c703b);
      for(let j=0;j<(flower?6:4);j++) {
        const orient=direction(a+j*2.3,between(.02,.84));
        const size=r*between(.29,.57)*(flower?.92:1.51);
        const f=(j+.69)/(flower?6:4);
        const pos=f<.5?start.clone().lerp(bend,f*2):bend.clone().lerp(end,2*f-1);
        pos.addScaledVector(orient,size*.414);
        spray(pos,orient,between(-2.6,2.6),size,between(.69,1),flower?1:choose([2,3]),tint(choose(green),between(.65,1.23)),.004);
      }
      if(flower&&i%4===0) {
        for(let j=0;j<4;j++) {
          const d=direction(j*2.4,between(0,1)), center=end.clone().addScaledVector(d,.087*r);
          spray(center,d,between(-1.5,1.5),between(.24,.4)*r,1,choose([10,11]),tint(choose([0xffebdf,0xffcfed,0xfff9f9]),between(.8,1.31)),.005);
        }
      }
    }
  }

  function vine(o){
    begin(o);
    const {w,h,d=.56}=o;
    const green=[0x67761d,0x78832c,0x577329,0x374816,0x4f6014,0x525f14,0x8c9727];
    const pink=[0xffe2ef,0xffcceb,0xffe6f7,0xeddafa,0xffbed4,0xedd3ec];
    const bark=[0x412b19,0x675338,0x372820,0x796244,0x715239];
    const swell=between(.85,1.14), tilt=between(-.3,.3);
    const wind=between(.009,.017);
    const crownAt=t=>V(w*(t-.5)*.95,h*(.033+.087*sin(t*8+swell*9)+.05*sin(t*21)+tilt*(t-.5)),d*(.23+.14*cos(t*15)));
    const anchor=between(.17,.83), trunk=crownAt(anchor);
    for(let j=0;j<3;j++){
      const nodes=[trunk.clone()];
      for(let k=1;k<=9;k++){
        const t=k/9;
        const x=trunk.x+.063*sin(t*7+j*.45)+.024*sin(t*16+j*2)+t*(j-1)*.14;
        const z=trunk.z*(1-t)-t*.155+.027*cos(t*13+j*1.7);
        nodes.push(V(x,trunk.y-t*h*.82,z));
      }
      const curve=new T.CatmullRomCurve3(nodes);
      const g=new T.TubeGeometry(curve,23,j===0?.014:.009,6,false);
      add(g,matte,bark[j],{ao:v=>.74+.21*cos(v.x*411+v.y*19)});
    }
    function cluster(c,r,bloom,amount){
      const n=Math.round(amount*(25+116*r));
      const hue=choose(pink);
      for(let j=0;j<n;j++){
        const dir=direction(random()*tau,between(-1,1));
        const radius=sqrt(random()), edge=.56+.68*radius;
        const p=c.clone().addScaledVector(dir,r*radius*.69);
        const orient=dir.clone().addScaledVector(direction(random()*tau,between(-.82,.94)),.49).normalize();
        const dye=tint(choose(green),between(.58,1.21)*edge);
        const scale=between(.104,.171);
        spray(p,orient,random()*tau,scale,between(.75,1.08),choose([12,13,14,15]),dye,wind);
        if(random()<bloom){
          const q=p.clone().addScaledVector(dir,.055);
          const s=between(.064,.126);
          const pinkTone=tint(hue,between(.58,1.23)*edge);
          spray(q,orient,random()*tau,s,between(.83,1.16),choose([6,7,8,9]),pinkTone,wind);
          if(random()<.6) {
            q.addScaledVector(orient,s*.21);
            spray(q,dir,random()*tau,between(.044,.081),1,choose([4,5]),tint(choose(pink),between(.87,1.23)),wind);
          }
        }
      }
    }
    // A woody arcade across the crown, with loose flowering whips reaching beyond it.
    const spans=Math.max(3,Math.ceil(w/.159));
    for(let i=0;i<spans;i++){
      const t=i/spans, a=crownAt(t), b=crownAt((i+1)/spans);
      twig(a,b,.021,choose(bark));
      const r=Math.min(d*.43,between(.146,.24));
      cluster(a,r,between(.26,.88),1.38);
      const size=between(.28,.65);
      const out=direction(between(.17,2.94),between(.26,.86));
      let prev=a;
      for(let j=1;j<=4;j++){
        const pt=a.clone().addScaledVector(out,j*.25*size);pt.y-=j*j*.009;
        pt.x+=.018*sin(t*15+j*4);
        twig(prev,pt,.005*(1.1-j*.13),choose(bark));
        const dir=direction(random()*tau,between(-.22,1));
        spray(pt,dir,random()*tau,.16,.89,choose([12,13,14,15]),tint(choose(green)),wind);
        if(random()<.61)spray(pt,dir,random()*tau,.126,.96,choose([7,8]),tint(choose(pink)),wind);
        prev=pt;
      }
    }
    const arms=Math.max(4,Math.ceil(w/.22));
    for(let i=0;i<arms;i++){
      const t=(i+random())/arms;
      const a=crownAt(t), len=h*(.18+.71*(.5+.5*cos(t*15+swell*7)))*between(.59,1.23);
      const slant=between(-.36,.36);
      const n=Math.max(3,Math.ceil(len/.14));
      let b=a;
      const flowers=between(.15,.97);
      for(let j=0;j<n;j++){
        const f=(j+1)/n;
        const v=a.clone().add(V(slant*f+.1*sin(f*6+i)+.035*sin(21*f),-f*len,d*(.18+.28*sin(f*3+.61))+.038*cos(f*22)));
        const r=Math.min(d*.42,between(.109,.215)*(1-.42*f*f));
        twig(b,v,.011*(1-f)+.003,choose(bark));
        cluster(v,r,flowers*(1.09-f*.39),.96-.47*f);
        if(j%2===0) {
          const end=v.clone().add(V(between(-.26,.27),between(-.26,.27),between(.047,.2)));
          twig(v,end,.003,choose(bark));
          for(let k=0;k<4;++k) {
            const p=v.clone().lerp(end,(k+1)/4);
            const orient=direction(k*2.4,between(-.33,.94));
            spray(p,orient,random()*tau,.153,.76,choose([12,13,14,15]),tint(choose(green)),wind);
            if(random()<flowers)spray(p,orient,random()*tau,.112,.9,choose([6,7,9]),tint(choose(pink)),wind);
          }
        }
        b=v;
      }
    }
    sources.push({point:crownAt(random()).add(V(0,.04,d*.86)).applyMatrix4(root),seed:random()*24});
    // Freestanding planters grow towards the walk as well as over the seaward face.
    const planter=o.planter??(o.x>0&&sin(o.rot)>.59);
    if(planter){
      for(let j=0;j<spans;j++){
        const t=(j+.55)/spans;
        const start=crownAt(t);
        const y=-.169+.078*sin(14*t+swell*4)+between(-.04,.05);
        const b=V(start.x+.054*cos(14*t),y,-.111+.053*sin(t*16));
        const c=V(b.x+between(-.118,.116),y-.036*sin(6*t)-.023,-.31+between(-.06,.06));
        twig(start,b,.013,choose(bark));
        twig(b,c,.008,choose(bark));
        cluster(b,.212,between(.14,.85),.91);
        cluster(c,.164,between(.19,.83),.77);
        const v=V(c.x+between(-.22,.22),c.y+between(.12,.33),c.z+between(-.084,.092));
        twig(c,v,.004,choose(bark));
        for(let k=0;k<4;k++){
          const p=c.clone().lerp(v,.22+k*.25);
          const shoot=direction(k*2.4,between(-.15,.76));
          spray(p,shoot,random()*tau,.123,.96,choose([12,13,14,15]),tint(choose(green)),wind);
          if(random()<.53)spray(p,shoot,random()*tau,.123,.96,choose([6,8,9]),tint(choose(pink)),wind);
        }
      }
    }
  }

  const drifting=[];
  function finish() {
    for(const b of batches.values()){
      const g=new T.BufferGeometry();
      g.setIndex(b.idx);
      for(const [key,array,size] of [['position',b.p,3],['normal',b.n,3],['uv',b.uv,2],['color',b.c,3],['sway',b.sway,1]]){
        if(array.length)g.setAttribute(key,new T.Float32BufferAttribute(array,size));
      }
      const mesh=new T.Mesh(g,b.mat);
      mesh.castShadow=b.mat!==rust&&b.mat!==glass&&b.mat!==underPot;
      mesh.receiveShadow=true;
      mesh.name=b.mat===foliage?'Bracts and leaves':'Garden details';
      scene.add(mesh);
    }
    batches.clear();
    if(sources.length&&!drifting.length){
      const g=new T.CircleGeometry(.019,6).scale(.66,1,1);
      const p=g.attributes.position;p.setZ(0,.005);p.setZ(2,-.006);
      const m=new T.MeshLambertMaterial({color:0xd6085c,side:T.DoubleSide});
      for(const s of sources) {
        const mesh=new T.Mesh(g,m);
        mesh.visible=false; mesh.name='Falling bract';scene.add(mesh);
        drifting.push({...s,mesh});
      }
    }
  }
  function update(elapsed){
    if(batches.size)finish();
    clock.value=elapsed;
    for(const {mesh,seed,point}of drifting){
      const t=(seed+elapsed)%(13+seed*.51);
      mesh.visible=t<4.8;
      if(!mesh.visible)continue;
      mesh.position.copy(point).add(V(.21*t+.19*sin(t*3+seed),-.57*t+.071*sin(t*6),.22*cos(t*2.71+seed)+.09*t));
      mesh.rotation.set(4*t+seed,3.31*t,1.73*t);
      mesh.scale.setScalar(Math.min(1,t*6,(4.8-t)*2.2));
    }
  }
  return {door,window:shutter,pot,vine,update,finish};
}
