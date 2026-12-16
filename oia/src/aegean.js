import * as THREE from 'three';

// Heights are referenced to the pavement at the top of the lane. All the
// distant geometry, including the little flotilla, is at its true depth.
const SEA = -138;
const TAU = Math.PI * 2;
const { cos, sin, abs, max, min, pow, floor } = Math;
const mix = (a,b,f) => a + f * (b-a);
const clamp = a => min(1, max(0,a));
const sCurve = a => a*a*(3-2*a);

// An isotropic noise lattice shared by the wind field and eroded rock.
// The last two channels are predigested fBm and a field of fine ridges.
function makeNoise() {
  const n = 512, data = new Uint8Array(n*n*4);
  let state = 347658;
  for(let i=0;i<data.length;i+=4) {
    state = (Math.imul(1664525,state)+1013904223)>>>0;
    data[i] = state>>>24;
    state = (Math.imul(22695477,state)+1)>>>0;
    data[i+1] = state>>>24;
  }
  function sample(x,y,c=0,mask=511) {
    const ix = floor(x), iy = floor(y), fx = sCurve(x-ix), fy = sCurve(y-iy);
    const a = (ix&mask)*4+c, b = ((ix+1)&mask)*4+c;
    const lo = (iy&mask)*2048, hi = ((iy+1)&mask)*2048;
    return mix(mix(data[a+lo],data[b+lo],fx),mix(data[a+hi],data[b+hi],fx),fy)/255;
  }
  for (let y=0;y<n;y++) for(let x=0;x<n;x++){
    const index = (x+y*n)*4;
    let f=0, r=0;
    for(let j=0,scale=1/32,amp=.42;j<6;j++,scale*=2,amp*=.62) {
      const mask=n*scale-1;
      f += amp*sample(x*scale,y*scale,0,mask);
      r += amp*abs(sample(x*scale,y*scale,1,mask)*2-1);
    }
    data[index+2] = clamp((f-.5)*1.38+.5)*255;
    data[index+3] = clamp(r*1.43)*255;
  }
  const tex = new THREE.DataTexture(data,n,n, THREE.RGBAFormat);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.magFilter = THREE.LinearFilter;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.generateMipmaps = true;
  tex.needsUpdate = true;
  return {tex,sample};
}

const skyGLSL = /*glsl*/ `
  uniform vec3 sun;
  vec3 air(vec3 ray) {
    float height = max(0.,ray.y);
    float mu = max(0.,dot(ray,sun));
    float glow = pow(mu,6.);
    // Spectral falloff from warm horizon haze to the deep blue zenith.
    vec3 zen = vec3(.071,.276,.58);
    vec3 haze = mix(vec3(.61,.786,.98), vec3(1.14,1.06,.89),sqrt(glow));
    vec3 atmosphere = mix(zen,haze,exp(-4.6*height)) + glow*vec3(.54,.39,.26);
    float angle = length(ray-sun);
    return atmosphere + vec3(1.,.91,.71) * (
        .007/(angle*angle+.00042) + 16.*(1.-smoothstep(.0041,.0057,angle)));
  }`;

function sky(scene,uniforms) {
  const mat = new THREE.ShaderMaterial({
    uniforms, side:THREE.BackSide, depthWrite:false,
    vertexShader: `
      varying vec3 vRay;
      void main(){
        vRay = position;
        vec4 p = projectionMatrix * viewMatrix * vec4(cameraPosition+position,1.);
        gl_Position = p.xyww;
      }`,
    fragmentShader: `
      varying vec3 vRay;
      ${skyGLSL}
      void main(){
        gl_FragColor = vec4(air(normalize(vRay)),1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`
  });
  const mesh = new THREE.Mesh(new THREE.SphereGeometry(5000,36,18),mat);
  mesh.name = 'Marine layer';
  mesh.frustumCulled = false;
  mesh.renderOrder = 101;
  scene.add(mesh);
}

// An angular, logarithmically spaced grid gives the water real swell motion
// near the boats while the far field converges smoothly into the haze.
function ocean(scene, uniforms) {
  const v=[], idx=[], nx=152, ny=70;
  for(let j=0;j<=ny;j++) {
    const r = 58 * (Math.exp(j/ny*5.29)-1);
    for(let i=0;i<=nx;i++){
      const theta=TAU*i/nx;
      v.push(r*sin(theta),SEA,-r*cos(theta));
      if(i*j){
        const b=j*(nx+1)+i;
        idx.push(b,b-1,b-nx-2,b-nx-2,b-nx-1,b);
      }
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setIndex(idx);
  geo.setAttribute('position',new THREE.Float32BufferAttribute(v,3));
  const mat = new THREE.ShaderMaterial({
    uniforms, side:THREE.DoubleSide,
    vertexShader: /*glsl*/`
      varying vec3 vP;
      uniform float t;
      void main() {
        vP = position;
        vec2 p = vP.xz;
        float b = sin(dot(p,vec2(.072,.109))-1.08*t);
        float c = sin(dot(p,vec2(-.123,.14))-.95*t);
        vP.y += (.127*b + .081*c)*(1.-smoothstep(150.,550.,length(p)));
        gl_Position = projectionMatrix * viewMatrix * vec4(vP,1.);
      }`,
    fragmentShader: /*glsl*/`
      varying vec3 vP;
      uniform sampler2D field;
      uniform sampler2D coast;
      uniform float t;
      ${skyGLSL}
      vec4 ripple(vec2 p) { return texture2D(field,p/512.); }
      float sq(float x) {return x*x;}
      void main(){
        vec3 eye = cameraPosition - vP;
        float d = length(eye);
        eye /= d;
        vec2 direction = normalize(-eye.xz);
        vec2 sunAzimuth = normalize(mix(sun.xz, vec2(.181,-.971),.77));
        vec2 across = vec2(-sunAzimuth.y,sunAzimuth.x);
        vec2 p = vec2(dot(across,vP.xz),dot(sunAzimuth,vP.xz));

        // Irregular wind streaks shear the coordinate system of the shorter
        // waves, breaking up the otherwise very visible tiled frequencies.
        vec4 a = ripple(p*vec2(.099,.184)+vec2(.21,-.28)*t);
        vec2 q = p + 2.57*(a.ba-.5);
        vec4 b = ripple(q*vec2(.299,.681)+vec2(-.14,-.83)*t);
        vec4 c = ripple(q*vec2(.677,1.74)+vec2(.22,-1.18)*t + b.ba);
        vec4 e = ripple((q+vec2(-.12*t,.23*t))*vec2(1.39,3.26) + .41*b.rg);
        vec4 wind = ripple(p*vec2(.026,.106)+vec2(-.06,.16)*t);
        float gust = clamp(.63+.59*(wind.b-.5)+.31*(a.a-.5),.24,1.);
        // Approximated distribution of capillary wave slopes. Multiple
        // octaves of filtered slopes converge into the reflection lobe.
        vec2 slope = (a.rg*.195+b.rg*.25+c.rg*.325+e.rg*.23-.5);
        slope += (.55*(c.ba-.5) + .34*(b.ab-.5))*.17;
        // Even when the average water is smooth there are unresolved
        // bright subpixel facets. Sample that variance without prefiltering.
        vec2 micro = textureLod(field,(q*vec2(1.21,2.12)+vec2(.29,-.91)*t)/512.,0.).rg-.5;
        vec2 fineScale = textureLod(field,(q*vec2(.512,.804)+vec2(.16,.53)*t)/512.,0.).rg-.5;
        float subpixel = smoothstep(140.,490.,d);
        slope += (.139+.146*subpixel)*micro + (.063+.12*subpixel)*fineScale;
        float rippleHeight = slope.y*(gust+.23);
        float distant = smoothstep(350.,1850.,d);
        float mu = clamp(eye.y + rippleHeight*(.414-.327*distant),0.,1.);
        float fresnel = .023+.694*pow(1.-mu,5.66);
        float shallows = 1.-smoothstep(0.,160.,vP.x - (41.-.054*vP.z) +
          42.*(a.b-.5) + 13.*(b.a-.5));
        shallows *= smoothstep(.27,.75,eye.y);
        vec3 below = mix(vec3(.003,.051,.091),vec3(.006,.182,.219),shallows);
        below *= .94 + .24*(wind.a-.5) + .32*(a.b-.5);
        vec3 reflected = vec3(.337,.559,.745) * (.91 + .19*gust);
        vec3 water = mix(below,reflected,fresnel);
        water *= 1.+(1.-.84*distant)*(-.52*rippleHeight+.21*slope.x);

        // The train of glitter has a broad multi-scatter aureole, a narrow
        // specular streak and individual, short-lived high radiance facets.
        float az = dot(direction,across);
        float delta = eye.y-.158;
        float facing = smoothstep(.34,.82,dot(direction,sunAzimuth));
        float broad = exp(-sq(az*2.92)-sq(delta*3.29))*facing;
        float lane = exp(-sq(az*6.86)-sq(delta*4.33))*facing;
        float smoothFar = smoothstep(590.,2250.,d);
        float facets = exp(-sq((az+1.45*slope.x)*24.)-sq((delta+1.12*slope.y)*29.));
        float sparkle = facets * (.9+2.*gust)*broad;
        sparkle += 1.4*pow(abs(micro.x)*1.997,14.)*pow(abs(fineScale.y)*1.997,2.)*(.23+broad)*facing;
        float fine = smoothstep(.115,.238,abs(slope.x)*.42+abs(slope.y)*.72);
        vec3 gilt = vec3(1.05,.839,.604);
        water += gilt*(.064*broad + lane*(.146 + .254*smoothFar)
               + (.021+broad*.46)*fine*(1.-.45*smoothFar) + sparkle*(1.-smoothFar));
        // Blue air over kilometres of water. A little reflected cliff shade
        // near Oia keeps the surf from glowing below the rock.
        float shoreShade = 1.-smoothstep(38.,98.,vP.x + vP.z*.052 + (b.a-.5)*19.);
        water *= 1.-.27*shoreShade*(1.-smoothstep(680.,900.,d));
        vec3 beach = texture2D(coast,vec2(.5+atan(vP.x,-vP.z)/6.2831853,.5)).rgb;
        float offset = dot(beach.rg,vec2(6528.,25.5))-length(vP.xz);
        float distanceInSurf = max(0.,offset+14.*slope.y);
        float shadow = exp(-distanceInSurf/(12.+99.*beach.b));
        shadow *= smoothstep(-30.,-4.,offset) * (1.-smoothstep(2360.,4210.,d));
        water = mix(water,vec3(.025,.082,.139),shadow*(.58+a.r*.21)*min(1.,beach.b*4.));
        water += vec3(.035,.171,.193)*pow(shadow,5.)*(.31+a.r);
        float aerial = 1.-exp(-.000194*max(0.,d-192.));
        vec3 mist = mix(vec3(.58,.695,.792),vec3(.853,.843,.798),broad);
        water=mix(water,mist,aerial);
        water=mix(water,air(-eye),smoothstep(4570.,9850.,d));
        gl_FragColor = vec4(water,1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`
  });
  const mesh=new THREE.Mesh(geo,mat);
  mesh.name = 'Aegean swells and sun glitter';
  mesh.renderOrder=99;
  scene.add(mesh);
}

// A succession of breached volcanic rims. Each profile describes a piece
// of coastline as bearing, height above the sea and distance of the toe.
// Long spurs, ledges and ravines are displaced from the face at many scales.
const profiles = [
  [218,27, [
    [-29,0,1280],[-21,146,1210],[-14,189,1120],[-10,177,1130],[-9,201,1170],
    [-6,193,1120],[-4,190,1070],[-2,184,1030],[.7,174,970],[1.3,168,960],
    [2.8,158,920],[4.7,131,903],[5.8,117,907],[6.1,107,895],[6.5,101,842],
    [7.9,83,816],[8.25,73,825],[8.36,46,851],[9,42,832],[9.6,27,837],
    [10,10,854],[10.9,4,860],[11.12,0,856]
  ]],
  [335,33, [
    [-21,0,1460],[-17,96,1500],[-9,156,1490],[-5,139,1490],[-1,113,1490],
    [1,106,1690],[2.1,134,1705],[3.2,144,1694],[4.8,146,1689],
    [6.6,132,1750],[8.9,123,1802],[11.5,118,1835],[14.6,117,1875],
    [18.5,126,1862],[21.4,137,1796],[23.6,143,1714],[24.5,154,1620],
    [25.9,147,1584],[26.4,130,1548],[27.1,126,1475],[27.5,110,1472],
    [28.4,102,1454],[29.2,94,1449],[29.7,90,1443],[30.2,76,1481],
    [31,61,1465],[31.9,44,1417],[32.3,31,1410],[32.55,10,1402],[32.9,0,1420]
  ]],
  [41,9, [[32,0,1302],[32.55,7,1311],[32.72,15,1305],[33.08,14,1314],[33.6,0,1330]]],
  [227,20, [
    [10,0,2903],[15,72,2810],[19,105,2533],[22,123,2521],[24,142,2464],
    [28,113,2431],[30,130,2400],[32,124,2380],[34,107,2360],[36,98,2370],
    [38,95,2250],[39,85,2232],[40.3,84,2197],[40.9,77,2221],[41.5,47,2276],
    [41.65,24,2258],[42.7,0,2330]
  ]],
  [281,18, [
    [23,0,3200],[29,127,3410],[32,92,3690],[34,88,3770],[36,130,3952],
    [38.7,174,4091],[40.5,196,3979],[42,171,3795],[44,145,3580],[45,162,3520],
    [47,168,3520],[49,193,3320],[52,166,3160],[56,152,3492],[60,117,3610],
    [63,106,3890],[65,83,3798],[68,40,3791],[69.1,14,3576],[71.2,0,3694]
  ]],
  [296,21, [
    [47,0,2070],[47.8,27,2052],[49.3,42,2031],[50.2,43,2071],[52,70,2112],
    [53.5,78,2133],[54,105,2128],[55,110,2183],[56,124,2207],[57,137,2188],
    [58,131,2202],[61,127,2290],[63.2,138,2408],[67,131,2494],[72,122,2651],
    [73,108,2704],[74,119,2738],[77,135,2803],[80,128,2865],[81,116,2845],
    [83,79,2741],[86,40,2727],[88,20,2720],[90,0,2692]
  ]],
  [204,14, [
    [93,0,3220],[97,43,3170],[104,67,3100],[109,84,3110],[112,103,3030],
    [115,109,3130],[119,157,3277],[123,162,3390],[127,153,3330],[132,137,3220],
    [137,167,3050],[142,170,2690],[145,170,2550],[150,135,2480],[157,120,2330],
    [161,60,2310],[169,0,2156]
  ]]
];

function islands(scene, uniforms, sample) {
  // Store the nearest shoreline for each bearing to carry a softly broken
  // cliff reflection and tiny surf fringe onto the moving water.
  const width=4096, shore=new Uint8Array(width*4).fill(255);
  const azIndex=bearing=>Math.round((bearing/360 + .5)*width);
  function coastLine(x,r,h) {
    const j=x*4, fixed=Math.ceil(r*10);
    if(fixed<shore[j]*256+shore[j+1]) {
      shore[j]=fixed>>8;
      shore[j+1]=fixed&255;
      shore[j+2]=min(255,h*1.6);
    }
  }
  const pos=[], index=[], rgba=[];
  for (const [nx,ny,rim] of profiles) {
    const start = pos.length/3, lo=rim[0][0], hi=rim.at(-1)[0];
    let last=azIndex(lo), lastRadius=0;
    for(let i=0,k=1;i<=nx;i++){
      const t=i/nx, angle=mix(lo,hi,t);
      while(angle>rim[k][0]&&k<rim.length-1)k++;
      const [a0,h0,d0] = rim[k-1], [a1,h1,d1]=rim[k];
      const blend=(angle-a0)/(a1-a0), x=t*nx + lo*32;
      const rough = sample(x*.067,k*.062)+.5*sample(x*.29,35,1)+.3*sample(x*.84,38)-.9;
      const h = mix(h0,h1,blend), dist=mix(d0,d1,blend);
      const strength = min(h*.032,1);
      const height = max(0,h + rough*21*strength);
      const ang=angle*TAU/360;
      const bedAngle = sample(x*.021,42,1)-.5;
      const foot = dist + (sample(.084*x,31)-.5)*56 + rough*12;
      for(let j=0;j<=ny;j++){
        const row=j/ny, f=row+(sample(x,j+63)-.5)*row*(1-row)*1.6/ny;
        const y=f*(height+4)-4;
        const u = x*.117 - 1.3*f + bedAngle*5.*f + 1.9*sample(x*.064,2*f);
        const v = y*.014;
        const relief = (sample(u*.52,v)-.5)*39 + (sample(u*1.72,v*1.9,1)-.5)*18 +
          (sample(u*3.8,v*3.6)-.5)*8 + (sample(u*7.4,v*7.1)-.5)*4;
        const folds=sample(.053*x,y*.017,1)*2.64;
        const strata = (sample(.045*x,y*.105+folds,1)-.5)*4;
        const r = foot + (1.7*relief+strata)*strength +
            y*(.77-bedAngle*.81) + pow(f,9)*height*.42-pow(1-f,7)*height*.125;
        if(j===0) {
          const x=azIndex(angle);
          for(let q=last;q<x;q++) coastLine(q,mix(lastRadius,r,(q-last)/(x-last)),height);
          last=x;lastRadius=r;
        }
        const bearing = ang+(sample(x*1.8+j*.2,v+.3)-.5)*.0022*strength;
        pos.push(sin(bearing)*r,SEA+y,-cos(bearing)*r);

        const material=sample(x*.097,y*.058)+.21*strata;
        const shade=sample(.109*x+y*.013,y*.024+13)*.63+sample(.205*x,y*.087,1)*.51;
        const light = max(.14,.52+.086*strata+.34*material + .24*rough - .014*relief + .34*shade);
        const variance = .21*sample(.063*x,v+4) + .19*material-.15;
        rgba.push(.142*(1+variance)*light, .099*light, .073*(1-variance*.7)*light, f);
        if(i*j){
          const id=start+i*(ny+1)+j;
          index.push(id,id-ny-1,id-1,id-ny-1,id-ny-2,id-1);
        }
      }
    }
  }
  const coast=new THREE.DataTexture(shore,width,1);
  coast.magFilter=coast.minFilter=THREE.LinearFilter;
  coast.needsUpdate=true;
  uniforms.coast={value:coast};
  const geo=new THREE.BufferGeometry();
  geo.setIndex(index);
  geo.setAttribute('position',new THREE.Float32BufferAttribute(pos,3));
  geo.setAttribute('rockColor',new THREE.Float32BufferAttribute(rgba,4));
  geo.computeVertexNormals();
  const mat=new THREE.ShaderMaterial({
    uniforms, side: THREE.DoubleSide,
    vertexShader: /*glsl*/`
      attribute vec4 rockColor;
      varying vec4 vRock;
      varying vec3 vP, vNormal;
      void main() {
        vP=position; vNormal=normal; vRock=rockColor;
        gl_Position=projectionMatrix*viewMatrix*vec4(position,1.);
      }`,
    fragmentShader: /*glsl*/`
      varying vec4 vRock;
      varying vec3 vP, vNormal;
      uniform sampler2D field;
      uniform vec3 sun;
      void main(){
        vec3 p=vP-cameraPosition;
        vec2 uv=vec2(atan(p.x,-p.z)*1430., vP.y + .019*p.x);
        vec4 a=texture2D(field,uv*vec2(.004,.002));
        vec4 b=texture2D(field,uv*vec2(.002,.008)+.23*a.ba);
        vec3 facet = normalize(cross(dFdx(vP),dFdy(vP)));
        if(dot(facet,vNormal)<0.) facet=-facet;
        vec3 n=normalize(mix(vNormal,facet,.51));
        if(dot(n,p)>0.) n=-n;
        float sky=.50+.51*n.y;
        float key=max(0.,dot(n,sun))*1.64;
        vec4 c=textureLod(field,uv*vec2(.0038,.0019) + .431*a.ba,0.);
        float veins= .49 + .38*b.a + .28*a.g + .31*(a.a-.48) + .27*c.r;
        vec3 rock=vRock.rgb*veins*(sky*vec3(.64,.796,1.14)+key*vec3(1.05,.962,.763));
        rock*=.81+.12*a.b+.27*vRock.a;
        float tide=1.-smoothstep(.54,1.34+c.g*1.53,vP.y+138.);
        rock=mix(rock,vec3(.39,.552,.53),tide*(.13+c.b*.39));
        float sunward=pow(max(0.,dot(normalize(p),sun)),5.);
        vec3 air=mix(vec3(.425,.545,.717),vec3(.758,.759,.733),sunward);
        float haze=1.-exp(-.000135*max(0.,length(p)-244.));
        float tuff=.41*a.b+.39*c.b+.2*b.g;
        float layer=sin(vP.y*.46+uv.x*.03+tuff*2.);
        rock*=.31+tuff*.91+c.g*.29+.13*layer;
        rock+=vec3(.14,.117,.068)*max(0.,layer-.73)*(.36+c.r)*vRock.a;
        rock+=vec3(.144,.131,.101)*max(0.,c.g-.55)*(.34+vRock.a);
        float cliffShade=clamp(.44+.7*vRock.a,.45,1.);
        rock*=cliffShade;
        rock=mix(rock,air,haze);
        gl_FragColor=vec4(rock,1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`
  });
  const mesh = new THREE.Mesh(geo,mat);
  mesh.name='Caldera • eroded rims';
  mesh.renderOrder=98;
  scene.add(mesh);
}

// Hulls are lofted from stations along the keel. Local +x is the bow;
// local ±z are the port and starboard sides. The tiny, very thin rigging
// gets the same soft haze as the sea below it.
function boatGeometry(cat, underSail) {
  const v=[], col=[], indices=[];
  const ivory=[1.14,1.094,.986], linen=[.79,.751,.641], teak=[.342,.189,.089];
  const blue=[.017,.066,.128], black=[.018,.031,.054], steel=[.047,.048,.051];
  const dark=[.013,.022,.031], canvas=[.96,.88,.712];
  function face(points,color,light=1){
    const n=v.length/3;
    for(const p of points){
      v.push(...p); col.push(color[0]*light,color[1]*light,color[2]*light);
    }
    for(let i=2;i<points.length;i++) indices.push(n,n+i-1,n+i);
  }
  function box(x,y,z,l,h,w,color) {
    const section=(y,l,w)=>[[x-l,y,z-w],[x+l,y,z-w],[x+l,y,z+w],[x-l,y,z+w]];
    const lo=section(y-h*.5,l*.5,w*.5),hi=section(y+h*.5,l*.5,w*.5);
    face(hi,color);
    for(let i=0;i<4;i++){
      const j=(i+1)&3;
      face([lo[i],hi[i],hi[j],lo[j]],color,[.77,.82,.48,.58][i]);
    }
  }
  function rope(p,q,r,col){
    // Two crossing strips keep narrow lines visible from overhead.
    const [a,b,c]=p,[x,y,z]=q;
    for(const [i,j,k] of [[r,0,0],[0,0,r],[0,r,0]]) {
      face([[a-i,b-j,c-k],[x-i,y-j,z-k],[x+i,y+j,z+k],[a+i,b+j,c+k]],col);
    }
  }
  function hull(z,w){
    const stations = cat ?
      [[-7.85,.65,.49],[-6,1.3,.92],[-3.2,1.55,1],[.2,1.57,1],[3.6,1.58,.76],[6.2,1.65,.48],[8.24,1.72,.04]] :
      [[-7.45,1.17,.65],[-5,1.41,.90],[-1.9,1.48,1],[1.7,1.39,.91],[5.3,1.59,.59],[7.55,1.86,.12],[8.2,1.94,.02]];
    let last;
    for(const [x,h,b] of stations){
      const section=[[x-.22,-.4,z]];
      for(const [side,ht,r] of [[-1,.26,.64],[-1,.4,.86],[-1,.82,.97],[-1,1,1],
          [1,1,1],[1,.82,.97],[1,.4,.86],[1,.26,.64]]) {
        section.push([x-.32*(1-ht),h*ht,z+w*b*side*r]);
      }
      if(!last)face(section,ivory,.57);
      else {
        for(let j=1;j<section.length;j++) {
          const mat=[black,blue,ivory,linen,ivory,ivory,ivory,blue][j-1];
          const light=[.38,.63,.62,.54,1.,.63,.36,.31][j-1];
          face([section[j-1],last[j-1],last[j],section[j]],mat,light);
        }
      }
      last=section;
    }
  }
  if(cat) {
    for(const sign of [-1,1]) hull(sign*3.01,.89);
    box(-1.55,1.34,0,10.7,.5,5.66,ivory);
    box(5.25,1.54,0,5.05,.084,5.62,linen);
    box(7.5,1.63,0,.19,.23,5.9,ivory);
  } else hull(0,2.42);
  const w=cat?5.6:3.4;
  box(-.92,1.78,0,7.37,.49,w,ivory);
  box(-1.05,2.25,0,6.35,.73,w*.975,black);
  for(const x of [-3.3,-1,.78]) box(x,2.25,0,.14,.66,w*.98,ivory);
  box(-1.26,2.64,0,6.71,.22,w*1.02,ivory);
  for(const side of [-1,1]) box(-2.67,2.795,side*w*.24,2.4,.09,w*.29,blue);
  box(-5.58,1.54,0,2.21,.11,w*.81,teak);
  box(-5.39,2.72,0,2.22,.12,w*.89,cat?ivory:blue);
  for(const sign of [-1,1]){
    rope([-6.31,1.57,sign*w*.38],[-6.31,2.73,sign*w*.38],.054,steel);
    rope([-6.7,1.52,sign*(cat?3:2)],[.93,19.6,0],.032,steel);
    rope([.93,19.6,0],[7.69,1.77,sign*(cat?3:0)],.037,steel);
    rope([.94,16,0],[.56,1.63,sign*(cat?3.6:2.4)],.038,steel);
    for(const x of [-4,-1,1,3]) box(x,1.06,sign*(cat?3.91:2.41),.68,.28,.058,dark);
  }
  rope([.9,2.65,0],[.9,20.7,0],.203,steel);
  rope([.8,3.99,0],[-5.92,3.88,0],.154,blue);
  for(let i=0;i<2;i++) rope([.91,10+5*i,-1.34],[.91,10+5*i,1.34],.059,steel);
  if(underSail){
    let previous;
    for(let i=0;i<=6;i++){
      const f=i/6, bow=sin(f*Math.PI), h=4.08+f*16.16;
      const points=[
        [.82-(1.-f)*7.77-bow*.47,h,1.15*bow],
        [.82,h,0.],
        [1.1+(1.-f)*6.27,2.38+f*17.86,bow*.94]
      ];
      if(previous){
        face([previous[0],points[0],points[1],previous[1]],canvas,1.18-.47*f);
        face([previous[2],points[2],points[1],previous[1]],ivory,.78+.36*f);
      }
      previous=points;
    }
  } else {
    box(-2.41,4.27,0,6.16,.34,.54,linen);
  }
  const geo=new THREE.BufferGeometry();
  geo.setIndex(indices);
  geo.setAttribute('position',new THREE.Float32BufferAttribute(v,3));
  geo.setAttribute('color',new THREE.Float32BufferAttribute(col,3));
  return geo;
}

// Wakes follow the curvature of each route. Foam ages outward from the
// transoms and wrinkles into fine discontinuous streaks in the cross wind.
function wakes(scene,uniforms,count){
  const geo=new THREE.PlaneGeometry(1,1,42,10);
  const motion=new THREE.InstancedBufferAttribute(new Float32Array(count*3),3);
  geo.setAttribute('wakeMotion',motion);
  const mat=new THREE.ShaderMaterial({
    uniforms,transparent:true,depthWrite:false,side:THREE.DoubleSide,
    forceSinglePass:true,
    vertexShader: /*glsl*/`
      attribute vec3 wakeMotion;
      varying vec2 boatP;
      varying vec2 wind;
      varying vec3 oceanP;
      void main(){
        wind=wakeMotion.yz;
        float x=8.7-120.*uv.x;
        float z=(uv.y-.5)*(23.+40.*uv.x);
        boatP=vec2(x,z);
        float k=.16*wakeMotion.x;
        float s=sin(k*x), c=cos(k*x);
        vec2 p=vec2(s/k,(1.-c)/k)+vec2(-s,c)*z;
        vec4 world=instanceMatrix*vec4(p.x,.33,p.y,1.);
        oceanP=world.xyz;
        gl_Position=projectionMatrix * viewMatrix * world;
      }`,
    fragmentShader: /*glsl*/`
      uniform sampler2D field;
      uniform float t;
      varying vec2 boatP;
      varying vec2 wind;
      varying vec3 oceanP;
      float gaussian(float x){return exp(-x*x);}
      void main(){
        float age=(8.-boatP.x);
        float d=length(oceanP-cameraPosition);
        float scale=max(.12,d*.00145);
        float aft=max(0.,age-15.);
        float edge=1.-smoothstep(17.,116.,age);
        vec2 q=vec2(boatP.x+t*wind.x,boatP.y);
        vec4 a=texture2D(field,q*vec2(.002,.0039));
        vec4 b=texture2D(field,q*vec2(.004,.013)+(a.rg-.5)*.003);
        float breakup=textureLod(field,q*vec2(.00244,.006),0.).r;
        float foam=.079+pow(breakup,2.)*1.29+a.b*.217+b.a*.263;
        float y=abs(boatP.y+(a.b-.5)*(.97+.028*age));
        float beam=wind.y;
        float stern=gaussian((y-abs(beam-.043*aft))/(.53+.032*aft+scale));
        float wash=.59*stern*exp(-.012*aft)*smoothstep(10.,16.,age);
        float spread=gaussian((y-.178*age-beam)/(.24+scale+.009*age));
        float crest=.63*spread*exp(-.012*age);
        float swirl=gaussian(y/(.56+beam+.078*aft))*.145*smoothstep(12.,24.,age);
        float alpha=(wash+crest+swirl)*edge*foam*smoothstep(-.6,1.3,age);
        float silhouette=gaussian((boatP.y-2.5)/(beam*1.47+1.77))*gaussian(boatP.x/9.27);
        silhouette*=.91+.39*breakup;
        vec3 shade=vec3(.003,.028,.058);
        vec3 foamColor=mix(vec3(.91,.965,.928),vec3(.716,.765,.758),smoothstep(300.,1800.,d));
        vec3 color=mix(shade,foamColor,smoothstep(.0,.39*silhouette+.04,alpha));
        float op=min(.97,max(alpha,1.11*silhouette));
        gl_FragColor=vec4(color,op*(1.-smoothstep(580.,1800.,d)*.55));
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`
  });
  const mesh=new THREE.InstancedMesh(geo,mat,count);
  mesh.name='Feathering wakes';
  mesh.frustumCulled=false;
  scene.add(mesh);
  return {mesh,motion};
}

function boats(scene,uniforms) {
  // Starting x/z, course in radians, length / 16m, speed in m/s, travel
  // signed radius, and hull family. The sweeping arcs keep craft on the water
  // and in the bay at all times, without respawning or teleportation.
  const routes=[
    [335,-305,0.47,1.41,0.54,92,0],
    [376,-606,0.62,1.27,0.57,65,1],
    [201,-593,1.94,1.10,0.49,-57,0],
    [390,-764,3.39,0.82,1.34,-86,2],
    [348,-934,4.0,0.91,1.13,116,1],
    [842,-1048,2.89,1.22,0.67,-94,0],
    [472,-249,2.89,0.94,0.73,91,2],
    [425,-51,3.7,1.16,0.81,-76,0],
    [316,132,1.13,0.89,0.74,63,1],
    [601,80,2.93,1.19,1.23,-127,2],
    [218,426,0.24,0.92,0.93,-79,0],
    [326,690,1.85,0.89,1.32,105,2]
  ];
  const mat=new THREE.MeshBasicMaterial({vertexColors:true,side:THREE.DoubleSide});
  const fleet=[0,1,2].map(type=>{
    const count=routes.filter(r=>r[6]===type).length;
    const mesh=new THREE.InstancedMesh(boatGeometry(type===0,type===2),mat,count);
    mesh.name=['Charter catamarans','Sloops','Running under sail'][type];
    mesh.frustumCulled=false;
    scene.add(mesh); return mesh;
  });
  const trail=wakes(scene,uniforms,routes.length);
  const rig=new THREE.Object3D();
  const order=[0,0,0];
  const update=t=>{
    order.fill(0);
    for(let i=0;i<routes.length;i++){
      const [x,z,heading,size,speed,r,type]=routes[i];
      const a=heading+t*speed/r;
      rig.position.set(x+r*(sin(a)-sin(heading)),SEA,z+r*(cos(heading)-cos(a)));
      rig.rotation.set(0,-a,0,'YXZ');
      rig.scale.setScalar(size);
      rig.updateMatrix();
      trail.mesh.setMatrixAt(i,rig.matrix);
      trail.motion.setXYZ(i,size/r,speed/size,type===0?2.86:1.17);
      rig.rotation.x=sin(t*.87+i)*.028;
      rig.rotation.z=sin(t*.71+3*i)*.024;
      rig.position.y+=.109*sin(t*1.02+i*1.54);
      rig.updateMatrix();
      fleet[type].setMatrixAt(order[type]++,rig.matrix);
    }
    trail.mesh.instanceMatrix.needsUpdate=true;
    trail.motion.needsUpdate=true;
    for(const ship of fleet)ship.instanceMatrix.needsUpdate=true;
  };
  update(0);
  return update;
}

export function createAegean(scene, M, sunDir) {
  const {tex,sample}=makeNoise();
  const uniforms={
    sun:{value:sunDir.clone().normalize()},
    field:{value:tex},
    t:{value:0}
  };
  sky(scene,uniforms);
  islands(scene,uniforms,sample);
  ocean(scene,uniforms);
  const steer=boats(scene,uniforms);
  return elapsedSeconds=>{
    uniforms.t.value=elapsedSeconds;
    steer(elapsedSeconds);
  };
}
