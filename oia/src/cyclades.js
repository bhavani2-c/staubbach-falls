import * as THREE from 'three';

// The cliff, settlement and churches are a single static landscape. A little
// local-coordinate builder bakes each detail into batches by material / shadow range.
export function createCyclades(scene, M) {
  const {sin,cos,PI,min,max,abs,sqrt,floor} = Math;
  const TAU=PI*2, V=THREE.Vector3;
  let seed=3728539;
  function rnd(a=0,b=1){seed=(Math.imul(1664525,seed)+1013904223)>>>0;return a+(b-a)*seed/4294967296}
  const choice = arr => arr[floor(rnd(0,arr.length))];
  const smooth=(a,b,t)=>{t=min(1,max(0,(t-a)/(b-a)));return t*t*(3-2*t)};
  const {white,chalk,sand,blue,stone,iron}=M;
  const mat=(color,roughness=.85,metalness=0)=>new THREE.MeshStandardMaterial({color,roughness,metalness});
  const pink=mat(0xe59373), salmon=mat(0xcb755a), ochre=mat(0xdcb387), bronze=mat(0x986342,.46,.62),
    bellGold=mat(0xc49761,.38,.53), lead=mat(0x4a6f7b,.65,.17), marine=mat(0x266393,.66),
    glass=mat(0x162e44,.24,.28), azure=mat(0x448cbf,.54), pool=mat(0x418489,.31,.17),
    timber=mat(0x8f7354), optic=mat(0x7999a3), earth=mat(0x9e805e), basil=mat(0x665f32);
  const batches = [new Map(),new Map()];
  let range=0, ox=0,oy=0,oz=0,yaw=0, scale=1;
  function local(x,y,z,a,fn,s=1){
    const saved=[ox,oy,oz,yaw,scale];
    ox+=(x*cos(yaw)+z*sin(yaw))*scale; oz+=(z*cos(yaw)-x*sin(yaw))*scale;
    oy+=y*scale; yaw+=a; scale*=s; fn();
    [ox,oy,oz,yaw,scale]=saved;
  }
  function put(m,g,x=0,y=0,z=0,w=1,h=1,d=1,a=0,roll=0){
    let out=batches[range].get(m);
    if(!out){out={p:[],n:[],i:[]};batches[range].set(m,out)}
    const {p,n,i}=out,off=p.length/3;
    const X=ox+scale*(x*cos(yaw)+z*sin(yaw)),Z=oz+scale*(z*cos(yaw)-x*sin(yaw)),Y=oy+scale*y;
    const c=cos(yaw+a),s=sin(yaw+a), cr=cos(roll),sr=sin(roll);
    const pos=g.attributes.position.array, nor=g.attributes.normal.array;
    for(let j=0;j<pos.length;j+=3){
      const u=(pos[j]*w*cr-pos[j+1]*h*sr)*scale,v=pos[j+2]*d*scale;
      p.push(X+u*c+v*s,Y+(pos[j]*w*sr+pos[j+1]*h*cr)*scale,Z+v*c-u*s);
      const nx=nor[j]/w,ny=nor[j+1]/h,nz=nor[j+2]/d,l=1/(sqrt(nx*nx+ny*ny+nz*nz)||1);
      const t=nx*cr-ny*sr;
      n.push((t*c+nz*s)*l,(nx*sr+ny*cr)*l,(nz*c-t*s)*l);
    }
    if(g.index){const ix=g.index.array;for(let j=0;j<ix.length;j++)i.push(off+ix[j])}
    else for(let j=0;j<pos.length/3;j++)i.push(off+j)
  }
  const brick=new THREE.BoxGeometry(), sphere=new THREE.SphereGeometry(1,12,8);
  const boulder=new THREE.IcosahedronGeometry(1,0), post=new THREE.CylinderGeometry(1,1,1,12);
  function block(m,x,y,z,w,h,d,a=0,r=0){put(m,brick,x,y,z,w,h,d,a,r)}
  function orb(m,x,y,z,w,h=w,d=w){put(m,sphere,x,y,z,w,h,d)}
  function rod(m,x,y,z,r,h){put(m,post,x,y,z,r,h,r)}
  function lathe(m,x,y,z,profile,segments=32){
    put(m,new THREE.LatheGeometry(profile.map(([u,v])=>new THREE.Vector2(u,v)),segments),x,y,z);
  }
  // Softly rounded corners where limewash has accumulated over the years.
  function plaster(m,x,y,z,w,h,d,r=.055,a=0){
    if(oz>4||ox< -13||oz< -35){block(m,x,y,z,w,h,d,a);return}
    r=min(r,w*.46,h*.46,d*.46);
    const g=new THREE.BoxGeometry(w,h,d,3,3,3), p=g.attributes.position,n=g.attributes.normal;
    const v=new V(),l=new V(w*.5,h*.5,d*.5),inner=new V().copy(l).addScalar(-r),k=new V();
    for(let j=0;j<p.count;j++){
      v.fromBufferAttribute(p,j);
      for(const key of ['x','y','z']) if(abs(v[key])<l[key]*.9)v[key]=Math.sign(v[key])*inner[key];
      k.copy(v);
      for(const key of ['x','y','z'])k[key]=max(-inner[key],min(inner[key],k[key]));
      v.sub(k).normalize();
      n.setXYZ(j,v.x,v.y,v.z); v.multiplyScalar(r).add(k);
      p.setXYZ(j,v.x,v.y,v.z);
    }
    put(m,g,x,y,z,1,1,1,a)
  }
  // Continuous half-barrel, swept out with a softened arris on each end.
  function vault(m,x,y,z,w,h,d,a=0,n=22,rough=.018) {
    if(oz>3||ox< -12||oz< -34)n=min(n,12);
    const g=new THREE.BufferGeometry(), p=[],ix=[];
    const fil=min(.064,w*.026),r=w/2;
    const slices=[[-d/2,fil],[-d/2+.3*fil,.3*fil],[-d/2+fil,0],[-d*.22,0],[d*.16,0],[d/2-fil,0],[d/2-.3*fil,.3*fil],[d/2,fil]];
    if(n<14) slices.splice(1,6);
    for(let j=0;j<slices.length;j++) {
      const [t,b]=slices[j];
      for(let k=0;k<=n;k++) {
        let theta=PI*k/n, q=rough*(sin(theta*4.3+t*.94)+.45*cos(t*2.4-theta*8.3)+.3*sin(t*4+theta*18));
        p.push((r+q-b)*cos(theta),(h+q-b)*sin(theta),t);
        let i=j*(n+1)+k;
        if(j&&k)ix.push(i-n-2,i-n-1,i,i-n-2,i,i-1);
      }
    }
    for(let side of [-1,1]) {
      const idx=side<0?0:(slices.length-1)*(n+1), v=p.length/3;
      p.push(0,0,side*d/2);
      for(let k=0;k<=n;k++)p.push(...p.slice((idx+k)*3,(idx+k)*3+3));
      for(let k=1;k<=n;k++)if(side>0)ix.push(v,v+k,v+k+1);else ix.push(v,v+k+1,v+k);
    }
    g.setAttribute('position',new THREE.Float32BufferAttribute(p,3));g.setIndex(ix);g.computeVertexNormals();
    put(m,g,x,y,z,1,1,1,a)
  }
  // Arched openings are actual voids. The bands have inner soffits, cornices
  // on both sides, and a square spandrel or a rounded outer silhouette.
  function arch(m,x,y,z,r,R,d,square=false,steps=18){
    const g=new THREE.BufferGeometry(),p=[],ix=[];
    for(let band=0;band<4;band++){
      let start=p.length/3;
      for(let k=0;k<=steps;k++){
        let t=PI*k/steps,u=cos(t),v=sin(t);
        const radius=square?R/max(abs(u),v):R,X=radius*u,Y=radius*v;
        const pts=[[r*u,r*v,d/2],[X,Y,d/2],[X,Y,-d/2],[r*u,r*v,-d/2]];
        p.push(...pts[band],...pts[(band+1)%4]);
        const i=start+2*k;
        if(k)ix.push(i-2,i-1,i,i-1,i+1,i)
      }
    }
    g.setAttribute('position',new THREE.Float32BufferAttribute(p,3));g.setIndex(ix);g.computeVertexNormals();
    put(m,g,x,y,z);
  }
  function cross(x,y,z,s,a=0){
    local(x,y,z,a,()=>{
      lathe(chalk,0,0,0,[[.14,-.05],[.14,.036],[.104,.051],[.08,.112],[0,.113]],20);
      plaster(chalk,0,.37,0,.082,.57,.073,.009);
      plaster(chalk,0,.457,0,.39,.078,.076,.009);
      for(const side of [-1,1])block(white,side*.186,.457,0,.025,.103,.084);
      block(white,0,.647,0,.11,.03,.084);
      for(const side of [-1,1])orb(chalk,0,.457,.035*side,.052,.052,.021);
    },s)
  }

  function dome(){
    const N=10, radial=2.215, depth=.34, span=radial*Math.tan(PI/N);

    for(let j=0;j<N;j++){
      local(0,0,0,TAU*j/N,()=>{
        const z=radial-depth/2, r=.305, lintel=-.96, base=-2.09;
        // Wedge joints extend into their neighbours on the inside of the drum.
        for(let side of [-1,1]){
          block(white,side*(span+r)/2,(lintel+base)/2,z,span-r+.006,lintel-base+.005,depth);
        }
        arch(white,0,lintel,z,r,span+.002,depth,true,28);
        block(white,0,(lintel+span)/2, z,2*span+.002,-lintel-span+.002,depth);
        block(white,0,-2.58,z,2*span+.005,.985,depth);
        plaster(chalk,0,base-.018,radial-.08,.699,.065,.23,.02);
        block(glass,0,-1.3,radial-.312,.76,1.64,.042);
        block(glass,0,-1.51,radial-.264,.54,1.13,.034);
        vault(glass,0,lintel,radial-.26,.54,.26,.038,0,12,0);
        arch(marine,0,lintel,radial-.23,r-.05,r,.048,false,16);
        for(const side of [-1,1])block(marine,side*.282,-1.522,radial-.23,.046,1.125,.052);
        block(marine,0,base+.043,radial-.23,.56,.065,.046);
        block(lead,0,-1.356,radial-.216,.017,1.316,.032);
        for(let k=0;k<6;k++)block(lead,0,-1.88+.186*k,radial-.212,.542,.015,.023);
        for(let k=0;k<3;k++)block(lead,0,lintel+.15,radial-.21,.4,.014,.023,0,PI*k/3);
        for(let side of [-1,1])block(lead,.134*side,-1.394,radial-.213,.011,1.232,.024);
      })
    }
    // Circular lime fillet on the faceted drum, then the continuous painted roof.
    lathe(white,0,0,0,[[2.182,-.27],[2.207,-.19],[2.283,-.133],[2.306,-.102],[2.308,-.03],[2.265,.014],[0,.014]],72);
    const curve=[[0,-.02],[2.257,-.02],[2.278,.004],[2.282,.055],[2.27,.108]];
    for(let i=1;i<=35;i++){
      const t=i*PI/70;
      curve.push([2.27*cos(t)*(1-.027*sin(t)),.108+1.935*sin(t)]);
    }
    lathe(blue,0,0,0,curve,80);
    for(let j=0;j<12;j++){
      const angle=j*TAU/12, t=j%2?.395:.21;
      const r=2.27*cos(t)*(1-.027*sin(t));
      orb(sand,r*sin(angle),.108+1.935*sin(t),r*cos(angle),.021);
    }
    cross(0,2.035,0,1.07,-.23);
  }
  function basilica(x,y,z,angle,s){
    local(x,y,z,angle,()=>{
      dome();
      // Intersecting barrel vaults over the four arms of the church.
      plaster(white,0,-5.99,0,5.21,6.24,5.14,.18);
      for(let k=0;k<4;k++){
        local(0,0,0,k*PI/2,()=>{
          const end=k%2===0?4.71:4.49, w=k%2===0?3.74:3.51;
          plaster(k===2?chalk:white,0,-7.58,end*.5,w,6.66,end,.13);
          vault(k===1?sand:white,0,-4.33,end*.5,w+.05,1.73,end+.025,0,32);
          vault(chalk,0,-4.29,end-.018,w+.08,1.71,.192,0,28,.008);
          const radius=.33;
          arch(white,0,-4.51,end+.125,radius,radius+.125,.19);
          vault(marine,0,-4.51,end+.065,.67,.333,.047,0,16,0);
          block(glass,0,-5,end+.075,.657,.989,.05);
          for(let i of [-1,1])block(chalk,.391*i,-5,end+.119,.124,.986,.166);
          block(chalk,0,-5.507,end+.119,.914,.089,.19);
          block(lead,0,-4.871,end+.129,.024,1.23,.019);
          if(k===1||k===3){
            plaster(white,0,-7,end+.291,2.99,4.27,.694,.13);
            vault(chalk,0,-4.895,end+.272,3,1.06,.754,0,21);
            arch(chalk,0,-5.99,end+.652,.644,.833,.226);
            vault(marine,0,-5.99,end+.653,1.29,.653,.096,0,20,0);
            block(marine,0,-6.964,end+.65,1.29,1.96,.072);
            for(let s of [-1,1])plaster(chalk,.737*s,-6.964,end+.674,.19,1.96,.218,.043);
          }
        })
      }
      plaster(sand,0,-11.85,0,8.06,7.91,8.26,.09);
      plaster(white,0,-8.04,0,8.43,.386,8.57,.078);
    },s)
  }

  function hangingBell(x,y,s=1) {
    local(x,y,0,0,()=>{
      // Crown, sound bow, lip, inside of skirt and a free-hanging clapper.
      lathe(bronze,0,0,0,[[.096,.245],[.126,.161],[.15,.079],[.198,.014],[.197,-.014],[.23,-.008],[.233,.015],[.205,.044],[.185,.088],[.157,.187],[.146,.252],[.123,.293],[.082,.315],[.035,.321],[0,.324]],32);
      for(const [h,r] of [[.024,.221],[.067,.194],[.205,.155],[.248,.148]]){
        lathe(bellGold,0,h,0,[[r,0],[r+.006,.006],[r,.012]],28);
      }
      rod(iron,0,.37,0,.027,.115);rod(bronze,0,.082,0,.012,.221);orb(bronze,0,-.034,0,.034,.046,.034);
      block(iron,0,.424,0,.895,.049,.073);
      block(timber,0,.396,0,.257,.072,.082);
      for(let i of [-1,1])block(bronze,.077*i,.397,0,.019,.114,.096);
    },s)
  }
  function campanile(x,y,z,a,s,tint=pink) {
    local(x,y,z,a,()=>{
      plaster(sand,0,-4.07,0,2.08,8.12,2.01,.108);
      for(const side of [-1,1]){
        local(0,0,0,side===-1?PI:0,()=>{
          arch(chalk,0,-1.13,1,.76,.956,.221);
          for(const dir of [-1,1])plaster(chalk,dir*.852,-2.63,1,.195,3,.22,.023);
          arch(sand,0,-1.13,1.028,.697,.755,.14);
          arch(white,0,-1.194,1.056,.148,.21,.069);
          vault(glass,0,-1.19,1.038,.301,.154,.034,0,12,0);
          block(glass,0,-1.5,1.038,.307,.621,.049);
        })
      }
      plaster(chalk,0,-.036,0,2.261,.173,1.159,.063);
      plaster(tint,0,.058,0,2.235,.13,.768,.041);
      block(white,0,.137,0,2.269,.065,.812);
      function tier(count,h,pitch,r,pier,d,top=false) {
        for(let j=0;j<=count;j++){
          const x=(j-count*.5)*pitch;
          plaster(tint,x,h*.5,0,pier,h,d,.028);
          plaster(white,x,.059,0,pier+.078,.126,d+.108,.021);
          block(tint,x,.149,0,pier+.031,.056,d+.069);
          plaster(chalk,x,h-.077,0,pier+.055,.093,d+.063,.017);
          block(tint,x,h-.013,0,pier+.105,.074,d+.138);
          block(white,x,h+.028,0,pier+.044,.029,d+.075);
          for(const side of [-1,1]){
            block(tint===blue?chalk:salmon,x,h*.493,side*(d/2+.004),pier*.72,h-.332,.014);
            for(const dir of [-1,1]){
              const X=x+dir*pier*.279;
              rod(white,X,h*.486,side*(d/2+.018),.027,h-.26);
              for(let v of [.202,h-.153])rod(chalk,X,v,side*(d/2+.018),.041,.074);
            }
          }
          if(j===count)break;
          const cx=x+pitch*.5,R=pitch*.5;
          arch(tint,cx,h,0,r,R,d,!top,24);
          if(!top){
            if(j===0)block(tint,x-pier*.25,h+R*.5,0,pier/2,R,d);
            if(j===count-1)block(tint,x+pitch+pier*.25,h+R*.5,0,pier/2,R,d);
          }else{
            arch(tint,cx,h,0,R-.002,R+.066,d+.009);
            arch(white,cx,h,0,R+.063,R+.102,d+.086);
          }
          arch(white,cx,h,0,r-.021,r+.027,d+.048, false,20);
          for(let side of [-1,1]){
            arch(tint===blue?azure:salmon,cx,h,side*(d/2+.011),r+.039,R-.02,.042);
            block(chalk,cx,h+(R+r)*.5,side*(d/2+.033),.076,R-r+.048,.093);
          }
          if(!top)hangingBell(cx,h-.399,1.176);
        }
      }
      local(0,.16,0,0,()=>tier(2,1.004,.929,.321,.287,.526));
      block(white,0,1.612,0,2.236,.055,.66);
      plaster(tint,0,1.684,0,2.305,.112,.726,.019);
      plaster(chalk,0,1.767,0,2.344,.064,.771,.017);
      for(const side of [-1,1]){
        const x=side*.948;
        block(tint,x,1.848,0,.253,.142,.451);
        block(white,x,1.936,0,.279,.044,.48);
        orb(chalk,x,2.031,0,.091,.127,.091);
      }
      local(0,1.797,0,0,()=>tier(1,.61,.845,.299,.249,.466,true));
      cross(0,2.915,0,.707);
    },s)
  }
  basilica(9.3,-5.35,-16.8,.093,1);
  campanile(15.15,-9.28,-18.76,-1.351,1.174);
  basilica(6.113,-8.93,-30,-.22,.711);
  campanile(5.37,-9.487,-31.67,-.22,.744,blue);

  // Low annexes, retaining walls and vaults stepping down to the water.
  function annex(x,top,z,w,d,rise,a,m=white) {
    const spring=top-rise;
    local(x,spring,z,a,()=>{
      plaster(m,0,-6.05,0,w,12.2,d,.098);
      vault(m,0,0,0,w+.021,rise,d,0,23,.019);
      for(let side of [-1,1]) {
        vault(chalk,0,0,side*(d/2-.026),w+.068,rise+.024,.166,0,21,.01);
        for(let k of [-1,1])plaster(chalk,k*w*.482,-1.58,side*(d/2-.02),.161,3.29,.209,.053);
        const wing=side*d*.5;
        block(glass,0,-.732,wing,.638,1.118,.121);
        vault(glass,0,-.183,wing,.638,.319,.105,0,12,0);
        arch(chalk,0,-.191,wing,.319,.445,.164);
        for(const dir of [-1,1])block(chalk,dir*.382,-.758,wing,.132,1.15,.158);
        block(chalk,0,-1.309,wing,.92,.091,.252);
        block(lead,0,-.571,wing+side*.065,.041,1.311,.029);
      }
    })
  }
  annex(9.32,-8.83,-10.57,3.12,6.28,1.385,PI/2+.04);
  annex(6.16,-9.42,-9.88,3.79,6.67,1.594,.263,sand);
  annex(13.37,-10.385,-13.16,3.74,7.18,1.734,PI/2-.29);
  annex(14.31,-9.64,-20.76,3.56,5.13,1.508,-.373,white);
  annex(7.99,-8.93,-22.383,3.77,4.71,1.476,PI/2-.037);
  annex(11.44,-11.2,-24.235,3.26,7.86,1.312,PI/2-.052);
  annex(6.2,-9.68,-25.372,3.07,4.346,1.374,-.213,chalk);
  plaster(white,9.5,-20.1,-16.35,12.16,15.69,17,.177,-.006);
  plaster(sand,4.94,-21,-28.6,12.383,14.263,8.521,.187,.021);
  plaster(chalk,15.35,-15.14,-17.07,3.841,8.85,5.19,.124,-.336);
  plaster(white,15.981,-11.19,-15.24,3.163,.57,.247,.059,-.336);
  plaster(white,17.223,-11.187,-16.989,.229,.566,4.136,.055,-.336);

  // The high rim rolls down towards a thin layer of pale pumice, then breaks
  // steeply into dark bands of lava. Distort both the bedrock and the line
  // where the hillside turns over so the strata wrap the individual spurs.
  const shelf = [
    // distance along coast, x at brink, height at x=0
    [-155,-36,5],[-92,16,13],[-35,25,12],[-12,19,2.2],[0,19,-2.16],
    [18,18,-8.93],[25,17,-10.92],[33,18,-12.82],[46,19,-10.52],
    [69,14,-6.48],[93,11,-6.87],[126,1,-8.4],[155,3,-7.3],
    [175,13,-3],[218,27,1.3],[248,21,3.25],[275,18,4.8],
    [331,-7,-5],[360,-12,-4],[407,19,5],[434,37,14],[462,32,17],
    [521,35,8],[551,-9,-2],[570,-112,-12]
  ];
  function contour(t,k){
    for(let j=1;j<shelf.length;j++)if(t<=shelf[j][0]){
      const a=shelf[j-1],b=shelf[j],q=(t-a[0])/(b[0]-a[0]);
      return a[k]+(.45*q+.55*q*q*(3-2*q))*(b[k]-a[k]);
    }
    return shelf.at(-1)[k]
  }
  function brim(t){
    return contour(t,1)+1.9*sin(.224*t)+.78*cos(.436*t)+1.81*cos(.087*t)
  }
  function level(x,t) {
    const a=contour(t,2), b=.43*sin(t*.112+x*.36)+.69*cos(.31*t-x*.22);
    return min(a+max(11,16+7*cos(.076*t)),a-x*(.684+.087*cos(t*.143)))+b;
  }
  function terrain() {
    const p=[],c=[],ix=[],cols=101,cs=new THREE.Color();
    let j=0;
    for(let t=-155;t<=570;j++,t+=t< -28||t>290?3.32:t>106?1.66:.895){
      for(let k=0;k<=cols;k++){
        let T=t+rnd(-.27,.27), lip=brim(T);
        let u=max(0,(k-61)/(cols-61));
        const warp=sin(T*.444+6*u)*.7+.37*cos(T*.993-3*u)+.34*sin(T*.139+14*u);
        const erosion=warp*(1+smooth(65,161,T)*2.63);
        let x=lip+min(0,k-61)*(lip+115)/61 + u*(29+3*cos(T*.39)+2*sin(T*.22))+rnd(-.52,.52);
        const weight=smooth(3,17,x)+smooth(53,108,T);
        x+=erosion*weight*.66+u*sin(u*16+warp)*1.8;
        let y=level(min(lip,x),T);
        y+=(-155-y)*u + weight*(cos(T*.559+x*.351)+rnd(-1.1,1.1)+erosion*.386);
        // Cut back the bedrock under the route and below the buried vaults.
        const pathMask=smooth(-6.3,-3.85,x)*(1-smooth(4,5.2,x))*smooth(-9,-6,T)*(1-smooth(25.5,28,T));
        y=min(y, y+(max(-8.04,-1.3-.365*T)-y)*pathMask);
        if(T>25&&T<72&&x<16)y-=1.053*smooth(25,30,T)*(1-smooth(54,72,T));
        const layer=y+T*.12+sin(T*.034)*7+cos(T*.16)*1.48;
        const mineral=sin(layer*.51)+.51*cos(layer*.95)+.66*cos(.272*layer+.25*warp);
        const rust=smooth(-.6,1.1,sin(layer*.212)+warp*.34);
        const tint=rnd(.55,1.357)*(1+.34*mineral)*(.76+.19*warp+.29*(1-smooth(.02,.31,u)));
        cs.setRGB(tint*(1.05+.34*rust),tint*(1.2-.08*rust),tint*(1.22-.33*rust));
        p.push(x,y,-T);c.push(cs.r,cs.g,cs.b);
        if(k&&j){
          const i=j*(cols+1)+k,l=i-cols-2;
          if(rnd()<.5)ix.push(l,l+1,i,l,i,i-1);
          else ix.push(l,l+1,i-1,i-1,l+1,i)
        }
      }
    }
    const geo=new THREE.BufferGeometry();
    geo.setAttribute('position',new THREE.Float32BufferAttribute(p,3));
    geo.setAttribute('color',new THREE.Float32BufferAttribute(c,3));
    geo.setIndex(ix);geo.computeVertexNormals();
    const rm=M.rock.clone();
    rm.onBeforeCompile=M.rock.onBeforeCompile;
    rm.customProgramCacheKey=M.rock.customProgramCacheKey;
    rm.vertexColors=true;
    const mesh=new THREE.Mesh(geo,rm);
    mesh.name='Caldera · layers of scoria';mesh.receiveShadow=true;scene.add(mesh);
    return mesh;
  }
  const bedrock=terrain(),cliff=bedrock.geometry;

  const myrtle=[mat(0x536323),mat(0x425526),mat(0x384526)];
  const bract=[mat(0xae154f),mat(0xde2263),mat(0x8b0d46)];
  function herbBox(x,y,z,w,salt){
    if(oz>1.4||ox< -12||oz< -38)return;
    const saved=seed;
    seed=(1000*salt+774437)>>>0;
    block(salmon,x,y+.081,z,w,.16,.234);
    block(pink,x,y+.173,z,w+.044,.052,.284);
    for(let k=0;k<8;k++){
      const X=x+w*rnd(-.474,.474),Y=y+rnd(.171,.338),Z=z+rnd(.021,.165);
      put(choice(myrtle),boulder,X,Y,Z,rnd(.113,.213),.128,.145,rnd(-2,2),rnd(-2,2));
      if(k%2===0)put(choice(bract),boulder,X,Y+rnd(.026,.115),Z+.103,.093,.079,.105,rnd(-2,2),rnd(-2,2));
    }
    seed=saved;
  }
  seed=148680806; // Keep the layout independent of the cliff mesh resolution.
  const pastel=[white,white,white,chalk,chalk,sand,sand,white,ochre];
  const blinds=[marine,optic,azure,lead,glass,timber];
  function patio(x,y,z,w,d,a,m=white,hasPool=false) {
    local(x,y,z,a,()=>{
      const base=range?block:plaster;
      base(m,0,-5,0,w,10,d);
      base(m,0,.212,d/2-.102,w,.445,.208);
      base(m,w/2-.103,.207,0,.21,.43,d-.08);
      base(m,-w/2+.105,.225,d*.22,.218,.467,d*.54);
      if(hasPool){
        const W=.63*w,D=.47*d;
        base(chalk,0,.132,.075*d,W+.22,.343,D+.22);
        block(pool,0,.301,.075*d,W,.044,D);
        for(let side of [-1,1]){
          base(chalk,side*(W*.5+.046),.328,.075*d,.112,.132,D+.229);
          base(chalk,0,.328,.075*d+side*(D*.5+.043),W,.132,.114);
        }
        for(let s of [-1,1]){
          base(white,-W*.263*s,.105,-.313*d, .187*w,.218,.259*d);
          base(sand,-W*.263*s,.214,-.313*d, .163*w,.068,.239*d);
        }
      }
    })
  }
  function pergola(w,d,h){
    for(const s of [-1,1]){
      block(timber,s*w*.5,h,0,.105,.143,d+.28);
      for(const t of [-1,1])block(timber,s*w*.5,h*.5,t*d*.5,.108,h+.04,.108);
    }
    for(let j=-5;j<=5;j++)block(timber,0,h+.113,(d+.167)*j/10,w+.42,.086,.083);
    if(rnd()<.67)block(sand,0,h+.105,0,w+.158,.042,d+.132);
  }
  function villa(x,y,z,w,d,a,m=choice(pastel),roof='flat') {
    const near=range===0, mid=Math.abs(z)<118;
    const detail=near?plaster:block;
    const rise=roof==='vault'?rnd(.26,.445)*w:0;
    const lintel=rnd(.32,.64),glaze=choice(blinds);
    const wallHeight=near?12:16;
    local(x,y-rise,z,a,()=>{
      detail(m,0,-wallHeight*.5,0,w,wallHeight,d);
      if(rise>0) {
        vault(m,0,-.075,0,w+.026,rise+.12,d+.034,0,near?21:10,.018);
        if(near)vault(chalk,0,-.051,d/2,w+.107,rise+.138,.176,0,18,.013);
      }
      else {
        const cap=choice([white,chalk,m,m]);
        detail(cap,0,-.015,0,w+.127,.173,d+.147);
        if(mid&&rnd()<.64){
          const h=rnd(.242,.637);
          detail(cap,0,h/2,d*.5-.083,w,h,.171);
          if(rnd()<.67)detail(cap,w*.5-.09,h/2,0,.194,h,d-.115);
          if(rnd()<.51)detail(cap,-w*.5+.094,h/2,0,.2,h,d-.128);
        }
        if(rnd()<.45){
          const X=w*rnd(-.32,.32),Z=d*rnd(-.387,-.324),h=rnd(.67,1.453);
          block(m,X,h/2,Z,.398,h,.421);
          block(chalk,X,h,Z,.49,.12,.503);
          if(near)rod(sand,X,h+.15,Z,.127,.267);
        }
        if(mid&&rnd()<.169){
          local(.083*w,.063,.101*d,0,()=>pergola(w*.647,d*.54,rnd(1.91,2.33)));
        }
        else if(mid&&rnd()<.284) {
          const W=w*rnd(.43,.711),D=d*rnd(.31,.48),Z=-d*.109;
          block(m,-.057*w,.113,Z,W,.255,D);
          block(pool,-.057*w,.253,Z,W-.234,.042,D-.224);
        }
      }
      for(let side=0;side<2;side++){
        local(0,0,0,side*PI/2,()=>{
          const W=side?d:w,F=(side?w:d)/2;
          const N=max(1,floor(W/rnd(1.5,2.5)));
          const entry=rnd()<.682?floor(rnd(0,N)):-1;
          for(let j=0;j<N;j++){
            const door=entry===j;
            const X=(j+.5-N*.5)*W/N, span=(door?.91:.713)*rnd(.803,1.112);
            const height=(door?2.056:1.117)*rnd(.887,1.052);
            const arched=(rise>.1||near&&rnd()<.24)&&mid;
            const base=-lintel-height, Y=(base-lintel)/2;
            const light=door||rnd()<.18?glaze:glass;
            block(light,X,Y,F,span,height,.074);
            if(arched){
              vault(light,X,-lintel,F,span,span*.5,.075,0,9,0);
              if(near)arch(chalk,X,-lintel,F,.5*span,.5*span+.114,.181,false,12);
            }
            if(!mid)continue;
            const roll=Math.sin(x*2.842+z+j*1.774+side*3.516);
            if(door) {
              // A shallow landing on the downhill facade, where there is
              // no room for a continuous terrace.
              const W=span+.43,depth=.793;
              block(m,X,base-.203,F+depth/2,W,.394,depth+.054);
              block(chalk,X,base-.042,F+depth/2,W+.13,.128,depth+.125);
              if(roll<.213){
                const H=.788;
                block(lead,X,base+H,F+depth,W,.049,.057);
                for(let l of [-1,1])block(lead,X+l*W*.5,base+H,F+depth*.5,.044,.055,depth);
                for(let l=-3;l<=3;l++)block(lead,X+W*l/6,base+.5*H,F+depth,.034,H,.034);
                if(near&&roll<-.647)herbBox(X,base+H-.013,F+depth,W*.692,roll);
              }else{
                block(white,X,base+.241,F+depth,W,.539,.167);
                for(let l of [-1,1])block(m,X+l*(W*.5-.086),base+.255,F+depth*.5,.171,.568,depth);
                if(near&&roll>.815)herbBox(X,base+.512,F+depth,W*.712,roll);
              }
            }
            block(chalk,X,base,F+.088,span+.299,.1,.268);
            if(!door&&near&&roll<-.811)herbBox(X,base+.033,F+.158,span+.142,roll);
            if(!arched&&rnd()<.51)block(chalk,X,-lintel,F+.065,span+.266,.134,.194);
            if(near||rnd()<.213){
              for(let t of [-1,1]){
                block(chalk,X+t*(span/2+.057),Y,F+.043,.119,height,.141);
              }
              block(glaze,X,Y,F+.048,.046,height,.057);
              if(!door){
                block(glaze,X,Y+.094,F+.05,span,.054,.057);
                if(span<W/N*.444&&rnd()<.487){
                  for(let t of [-1,1])block(glaze,X+t*(span*.716+.111),Y,F+.059,span*.431,height,.093);
                }
              }
            }
          }
          if(mid&&N>1&&rnd()<.181){
            const len=W*.869;
            detail(chalk,0,-2.771,F+.35,len,.209,1.205);
            block(iron,0,-1.865,F+.893,len,.05,.054);
            const n=floor(len/.184);
            for(let j=0;j<=n;j++)block(lead,len*(j/n-.5),-2.29,F+.893,.027,.854,.027);
          }
        })
      }
      if(mid&&rnd()<.276) {
        const n=12, D=d*.608, h=.193*n;
        for(let j=0;j<n;j++){
          const top=-j*.193;
          block(m,-.208*w,(top-h-.53)/2,d/2+D*(j+.5)/n,1.057,top+h+.53,D/n+.002);
        }
        block(m,-.208*w,-h-1.834,d/2+D*.5,1.011,3.267,D);
        for(let side of [-1,1])block(m,-.208*w+side*.438,-h*.51,d/2+D*.5,.177,.432,Math.hypot(D,h),PI/2,Math.atan2(h,D));
      }
    })
  }

  // Terraces below the landing, with the shorter roofs nearest the chapel.
  patio(1.16,-10.751,-26.569,5.84,3.683,.019,sand);
  patio(9.269,-11.026,-30.372,4.182,4.693,-.075,white,true);
  patio(13.195,-13.477,-28.42,4.382,5.137,.071,white);
  patio(15.321,-14.35,-33.988,4.913,5.733,-.238,sand,true);
  villa(-4.528,-8.739,-27.319,5.778,5.312,.056,chalk,'vault');
  villa(-1.097,-10.529,-32.078,3.784,5.169,-.116,white);
  villa(3.622,-10.758,-35.612,5.958,4.334,.09,sand,'vault');
  villa(10.336,-12.136,-35.33,5.553,3.832,-.154,white,'vault');
  villa(10.18,-9.809,-6.98,5.237,3.974,.22,white,'vault');
  villa(5.688,-7.738,-5.406,3.829,3.725,.167,sand);
  villa(6.237,-7.546,-1.366,4.814,3.705,-.036,white,'vault');
  villa(10.088,-8.336,.586,3.371,4.688,-.161,chalk);
  // Changing course and setbacks follow the irregular line of the rim.
  for(let t=-56;t<289;t+=rnd(4.566,6.512)){
    const edge=brim(t),length=rnd(4.58,6.584),angle=.134*sin(t*.223)+rnd(-.167,.186);
    if(t>108&&t<158)continue;
    for(let x=-29+rnd(-2,1.6);x<edge-1.851;x+=rnd(4.573,6.633)){
      if(t> -8&&t<38&&x> -8.6)continue;
      if(t>73&&x< -19 && rnd()<.729)continue;
      if(t>218&&x>6+.42*(t-218)&&rnd()<.893)continue;
      if(rnd()<.113)continue;
      const w=rnd(3.842,6.421), z=-t+rnd(-.983,.983);
      const y=level(x,-z)+rnd(1.757,4.747);
      range=Math.hypot(x,z)>43?1:0;
      const gable=rnd()<.37?'vault':'flat';
      const a=angle+rnd(-.171,.191);
      villa(x,y,z,w,length,a,choice(pastel),gable);
    }
  }

  // The stepped cuts in the older neighbourhood continue down below the lane.
  range=0;
  villa(-4.673,-6.413,-32.026,4.917,4.394,-.146,white);
  patio(-4.236,-7.016,-36.103,5.017,3.829,.116,sand);
  patio(-.307,-8.04,-40.103,3.934,4.838,-.177,chalk);
  villa(-2.214,-7.637,-45.276,4.144,4.787,.065,white,'vault');
  villa(-6.127,-4.031,-39.648,3.932,4.991,.181,sand,'vault');
  villa(-6.287,-1.712,-44.095,4.143,3.832,-.108,white);
  range=1;
  const rubble=[M.rock,M.rock,earth,earth,stone],olive=[basil,basil,mat(0x665023),mat(0x444a20),mat(0x79733d)];
  for(let j=0;j<586;j++){
    const t=rnd(-20,293),lip=brim(t),x=lip-rnd(-1.412,9);
    const y=level(x,t),h=rnd(.43,3.351),a=rnd(-1,1);
    put(choice(rubble),boulder,x,y-h*.47,-t,h*rnd(.4,1.174),h*1.18,h*rnd(.46,1.271),a,rnd(-.6,.71));
    if(j%3===0){
      const r=rnd(.38,1.116);
      for(let k=0;k<5;k++){
        put(choice(olive),boulder,x+r*.45*sin(k*2.3),y+h*.399+r*.251,-t+r*.49*cos(k*2.3),r*.62,r*rnd(.392,.754),r*.58,rnd(-1.44,1.368),a);
      }
    }
  }

  // Static distant visibility, orthographically rasterized once. One channel
  // records height, the other depth seen from the sun. Tiny reveals still shade
  // at 100 m, outside the high-resolution real-time shadow camera.
  function bakeVillage(){
    const w=768,h=2048, depth=new Uint16Array(w*h*2);
    function raster(p,ix,sun){
      const xy=new Float32Array(p.length);
      for(let j=0;j<p.length;j+=3) {
        const y=p[j+1];
        xy[j]=(p[j]-sun*y*(.5/.59)+64)*6;
        xy[j+1]=(p[j+2]+sun*y*(.65/.59)+316)*5;
        xy[j+2]=(y+65)*500;
      }
      for(let j=0;j<ix.length;j+=3){
        const a=3*ix[j],b=3*ix[j+1],c=3*ix[j+2];
        const ax=xy[a],ay=xy[a+1],bx=xy[b],by=xy[b+1],cx=xy[c],cy=xy[c+1];
        const l=max(0,Math.ceil(min(ax,bx,cx)-.5)),r=min(w-1,floor(max(ax,bx,cx)-.5));
        const t=max(0,Math.ceil(min(ay,by,cy)-.5)),bott=min(h-1,floor(max(ay,by,cy)-.5));
        if(l>r||t>bott)continue;
        const det=(bx-ax)*(cy-ay)-(by-ay)*(cx-ax);
        if(abs(det)<1e-7)continue;
        const ih=xy[a+2],dh=xy[b+2]-ih,eh=xy[c+2]-ih;
        const f=(cy-ay)/det,g=(ax-cx)/det,k=(ay-by)/det,o=(bx-ax)/det;
        for(let y=t;y<=bott;y++){
          let u=(l+.5-ax)*f+(y+.5-ay)*g,v=(l+.5-ax)*k+(y+.5-ay)*o;
          for(let x=l;x<=r;x++,u+=f,v+=k){
            if(u<0||v<0||u+v>1)continue;
            const i=2*(w*y+x)+sun;
            depth[i]=max(depth[i],ih+dh*u+eh*v);
          }
        }
      }
    }
    for(let s=0;s<2;s++){
      for(let [,{p,i}] of batches[1])raster(p,i,s);
      raster(cliff.attributes.position.array,cliff.index.array,s);
    }
    const pix=new Uint8Array(w*h*4);
    for(let j=0;j<depth.length;j++){pix[j*2]=depth[j]>>8; pix[j*2+1]=depth[j]&255;}
    const tex=new THREE.DataTexture(pix,w,h);
    tex.magFilter=tex.minFilter=THREE.NearestFilter;
    tex.needsUpdate=true;
    return function shaded(m) {
      const copy=m.clone();
      const old=m.onBeforeCompile;
      copy.customProgramCacheKey=()=>m.customProgramCacheKey()+'_village';
      copy.onBeforeCompile=(shader,renderer)=>{
        old.call(m,shader,renderer);
        shader.uniforms.villageDepth={value:tex};
        shader.vertexShader='varying vec3 vVilla;\n'+shader.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\n vVilla = position;');
        shader.fragmentShader=`
          varying vec3 vVilla;
          uniform sampler2D villageDepth;
          vec2 mapVilla(vec2 v){ return (v+vec2(64.,316.))*vec2(6./768.,5./2048.); }
          float reliefVilla(vec2 enc){return dot(enc,vec2(130.56,.51))-65.;}
        `+shader.fragmentShader.replace('#include <color_fragment>',`
          #include <color_fragment>
          vec3 N = inverseTransformDirection(normalize(vNormal), viewMatrix);
          vec3 Q = vVilla+N*.157;
          vec2 proj=Q.xz-Q.y*vec2(.5,-.65)/.59;
          float blocked=0.;
          for(int i=0;i<4;i++){
            vec2 off=vec2(i%2,i/2)*.13-.065;
            float skyHeight=reliefVilla(texture2D(villageDepth,mapVilla(proj+off)).ba);
            blocked += smoothstep(.084,.299,skyHeight-Q.y);
          }
          float sunFace=max(0.,dot(N,vec3(.50,.59,-.65)));
          float visibility=1.-.158*blocked*min(1.,sunFace*1.647);
          float occlusion=0.;
          for(int i=0;i<6;i++){
            float t=6.283*float(i)/6.;
            vec2 line=vec2(cos(t),sin(t));
            float span=1.073+float(i%2)*1.7;
            float hill=reliefVilla(texture2D(villageDepth,mapVilla(Q.xz+line*span)).rg);
            float facing=clamp(dot(N,vec3(line.x,.47,line.y)),0.,1.);
            occlusion+=facing*smoothstep(-.165,1.58,(hill-Q.y)/span);
          }
          float fade=smoothstep(37.,55.,length(vVilla.xz))*(1.-smoothstep(269.,311.,-Q.z));
          diffuseColor.rgb*=mix(vec3(1.), (1.-.156*occlusion)*mix(vec3(.842,.947,1.),vec3(1.),visibility)*visibility,fade);
        `);
      };
      return copy;
    }
  }
  const shade=bakeVillage();
  bedrock.material=shade(bedrock.material);
  // All far structures share one draw. Vertex tint preserves the individual
  // limewashes, shutter colours and volcanic fragments.
  const union={p:[],n:[],i:[],c:[]};
  let off=0;
  for(let [m,{p,n,i}] of batches[1]){
    const {r,g,b}=m.color;
    for(let j=0;j<p.length;j+=3){
      union.p.push(p[j],p[j+1],p[j+2]);union.n.push(n[j],n[j+1],n[j+2]);union.c.push(r,g,b);
    }
    for(let k of i)union.i.push(off+k);
    off+=p.length/3;
  }
  batches[1].clear();
  const painted=shade(white); painted.color.set(0xffffff);painted.vertexColors=true;
  batches[1].set(painted,union);
  for(const [i,batch] of batches.entries()){
    for(const [m,{p,n,i:indices}] of batch){
      const g=new THREE.BufferGeometry();
      g.setAttribute('position',new THREE.Float32BufferAttribute(p,3));
      g.setAttribute('normal',new THREE.Float32BufferAttribute(n,3));
      if(i)g.setAttribute('color',new THREE.Float32BufferAttribute(union.c,3));
      g.setIndex(indices);
      const mesh=new THREE.Mesh(g,m);
      mesh.name=i?'Oia · distant terraces':'Oia · church quarter';
      mesh.receiveShadow=true;
      mesh.castShadow=!i;
      scene.add(mesh);
    }
    batch.clear();
  }
}
