import * as T from 'three'
import { rng, smooth, roadDistance } from './world.js'
import { airGLSL, airUniforms } from './air.js'
import { mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js'

// Streams are parameterised by time of flight. Water starts slowly, then
// stretches under gravity as it leaves the lip. The mist follows the wind.
function cascade({scene,time}) {
  const mat=new T.ShaderMaterial({
    side:T.DoubleSide, transparent:true, depthWrite:false, forceSinglePass:true,
    uniforms:{...airUniforms,time},
    vertexShader:/* glsl */`
    uniform float time;
    attribute vec4 stream;
    varying vec2 st;
    varying vec3 p;
    varying vec2 layer;
    void main(){
      float t=uv.y,s=uv.x*2.-1.;
      vec3 centre=vec3(212.3-16.5*sqrt(t)-1.35*t,310.6-299.*t,-520.);
      float phase=stream.x;
      vec2 wave=vec2(sin(sqrt(t)*12.+phase+time*.34),cos(sqrt(t)*17.-time*.22+phase));
      centre.xz+=t*vec2(stream.y,stream.z)+wave*t*1.38;
      vec3 v=normalize(vec3(cameraPosition.x-centre.x,0.,cameraPosition.z-centre.z));
      vec3 right=vec3(v.z,0.,-v.x);
      float w=stream.w*(1.65+3.9*sqrt(t)+6.*t);
      p=centre+s*w*right;
      st=vec2(s,t);
      layer=stream.xw;
      gl_Position=projectionMatrix*viewMatrix*vec4(p,1.);
    }`,
    fragmentShader:airGLSL+/* glsl */`
    uniform float time;
    varying vec2 st,layer;
    varying vec3 p;
    void main(){
      float t=st.y;
      float motion=sqrt(t+.002)*8.2-time*.84;
      float ph=layer.x;
      float x=st.x;
      float ripple=fractal(vec2(x*1.3+ph,motion*1.71));
      float edge=x+(ripple-.5)*(.78+1.47*t);
      float feather=1.-smoothstep(.025,1.,abs(edge));
      float string=fractal(vec2(edge*7.+ph,motion*1.07+ph));
      float lace=n2(vec2(edge*47.+ph,motion*4.8));
      float water=smoothstep(.16,.79,string*.87+lace*.29+ripple*.33-.19);
      float crown=smoothstep(0.,.055,t);
      float end=1.-smoothstep(.978,1.,t);
      float mist=layer.y>1.5?1.:0.;
      float a=feather*mix(.80,.48,crown)*mix(1.,.48,t)*end;
      a*=mix(.068,1.09,water)*mix(1.,.51,mist);
      float light=.45+.55*sin(1.+t*3.7);
      vec3 col=mix(vec3(.67,.79,.86),vec3(1.71,1.35,.94),light);
      col*=.82+.32*water;
      gl_FragColor=vec4(air(col,p),a);
    }`
  })
  const parts=[
    [1,-3,4,.65],[3,1,-3,.43],[5,-5,1,1.52],[7,4,-6,.70],
    [9,7,3,.46],[11,-9,5,.28],[13,3,8,1.73],[14,0,0,.77]
  ]
  for(const part of parts){
    const geo=new T.PlaneGeometry(1,1,2,132)
    const a=new Float32Array(geo.attributes.position.count*4)
    for(let i=0;i<a.length;i+=4)a.set(part,i)
    geo.setAttribute('stream',new T.BufferAttribute(a,4))
    const mesh=new T.Mesh(geo,mat)
    mesh.frustumCulled=false;mesh.renderOrder=10;mesh.name='Staubbach · falling water'
    scene.add(mesh)
  }
}

function spray({scene,time}){
  // Integrate a wind-sheared density volume along the view ray through a
  // finite box. Shaft intensity is constant along the sun direction.
  const material=new T.ShaderMaterial({
    transparent:true,side:T.BackSide,depthWrite:false,depthTest:false,
    uniforms:{...airUniforms,time,depthMap:{value:null},frame:{value:new T.Vector2()},clip:{value:new T.Vector2()}},
    vertexShader:`varying vec3 pos;
      void main(){
        pos=(modelMatrix*vec4(position,1.)).xyz;
        gl_Position=projectionMatrix*viewMatrix*vec4(pos,1.);
      }`,
    fragmentShader:airGLSL+/* glsl */`
      uniform float time;
      uniform sampler2D depthMap;
      uniform vec2 frame,clip;
      varying vec3 pos;
      void main(){
        vec3 origin=cameraPosition-vec3(200.,12.,-520.);
        vec3 dir=normalize(pos-cameraPosition);
        vec3 lo=(vec3(-58.,0.,-54.)-origin)/dir,hi=(vec3(58.,301.,54.)-origin)/dir;
        vec3 a=min(lo,hi),b=max(lo,hi);
        float nearT=max(max(max(a.x,a.y),a.z),0.);
        float farT=min(min(b.x,b.y),b.z);
        float depth=texture2D(depthMap,gl_FragCoord.xy/frame).r;
        float stop=clip.x*clip.y/(clip.x+(1.-depth)*(clip.y-clip.x));
        farT=min(farT,stop/max(.01,-(mat3(viewMatrix)*dir).z));
        if(farT<=nearT)discard;
        float dt=(farT-nearT)/22.;
        float j=fract(52.982*fract(dot(gl_FragCoord.xy,vec2(.06711,.00584))));
        vec3 sum=vec3(0.);float alpha=0.;
        for(int i=0;i<22;i++){
          vec3 p=origin+dir*(nearT+(float(i)+j)*dt);
          float h=p.y/299., plume=exp(-p.y*.048);
          vec2 q=p.xz+vec2(5.-16.5*(1.-sqrt(1.-min(h,1.))),0.);
          q+=vec2(8.,-3.)*plume;
          float w=2.7+10.*(1.-h)+11.*plume;
          float r2=dot(q,q)/(w*w);
          if(r2<4.5){
            vec2 uv=vec2(p.x*.12-p.z*.077+time*.24,p.y*.108+time*.11);
            float turb=n2(uv)+.53*n2(uv*2.28)-.28;
            float dens=exp(-r2*1.39)*(.0036+.011*plume)*max(.04,turb);
            float beam=n2(vec2((p.x-p.y*solar.x/solar.y)*.187,(p.z-p.y*solar.z/solar.y)*.021));
            float op=(1.-exp(-dens*dt))*(1.-alpha);
            sum+=mix(vec3(.63,.75,.87),vec3(1.86,1.39,.86),(.26+.74*h)*(.46+beam))*op;
            alpha+=op;
          }
        }
        gl_FragColor=vec4(sum/max(.001,alpha),alpha);
      }`
  })
  // Render the volume separately after the opaque depth buffer is resolved.
  const cloud=new T.Mesh(new T.BoxGeometry(116,301,108),material)
  cloud.position.set(200,162.5,-520)
  cloud.name='Staubbach · spray and light shafts'
  scene.add(cloud)
  cloud.renderOrder=12
  cloud.layers.set(1)
  return material.uniforms
}
function basin({scene,time}){
  // At the foot, aerated water spreads out across a shallow rock basin.
  const wet=new T.ShaderMaterial({
    uniforms:{...airUniforms,time},
    vertexShader:`
      varying vec3 p;
      void main(){
        p=(modelMatrix*vec4(position,1.)).xyz;
        gl_Position=projectionMatrix*viewMatrix*vec4(p,1.);
      }`,
    fragmentShader:airGLSL+`
      uniform float time;
      varying vec3 p;
      void main(){
        vec2 u=p.xz-vec2(195.,-520.);
        float r=length(u);
        vec2 q=vec2(u.x+u.y*.2,u.y)-.72*time*u/max(.1,r);
        float s=fractal(q*2.3+time*.3);
        float f=fractal(q*4.+s+.55*sin(time));
        vec3 normal=normalize(vec3((s-.5)*.84,1.,(f-.5)*.89));
        vec3 eye=normalize(cameraPosition-p);
        float sheen=pow(1.-abs(dot(eye,normal)),3.);
        vec3 col=mix(vec3(.016,.104,.101),vec3(.146,.247,.284),s);
        col+=vec3(.3,.38,.48)*sheen;
        float foam=1.-smoothstep(3.,11.,r+6.*(s-.44)+3.1*(f-.49));
        float froth=smoothstep(.46,.68,f+s*.21)*.54;
        col=mix(col,vec3(.8,.86,.85),max(foam,froth));
        col+=pow(max(0.,dot(normal,normalize(eye+solar))),102.)*vec3(3.4,2.34,1.66);
        gl_FragColor=vec4(air(col,p),1.);
      }`
  })
  const basin=new T.Mesh(new T.CircleGeometry(12.75,80).rotateX(-Math.PI/2),wet)
  basin.name='Foam and ripples'
  basin.position.set(195,12.75,-520)
  scene.add(basin)
  const drops=new T.BufferGeometry(), pos=[]
  const random=rng(1203)
  for(let i=0;i<4100;i++){
    const a=random()*Math.PI*2,r=random()**.8*16
    pos.push(r*Math.cos(a),random(),r*Math.sin(a))
  }
  drops.setAttribute('position',new T.Float32BufferAttribute(pos,3))
  const droplets=new T.ShaderMaterial({
    transparent:true,depthWrite:false,uniforms:{time},
    vertexShader:`
      uniform float time;
      varying float fade;
      void main(){
        float a=fract(position.y+time*(.293+.22*fract(position.z)));
        vec3 v=vec3(position.x-6.*a,13.1+(a-a*a)*(12.+30.*fract(position.x)),position.z);
        vec4 eye=modelViewMatrix*vec4(v,1.);
        fade=sin(3.14159*a)*(1.-smoothstep(26.,84.,-eye.z));
        gl_Position=projectionMatrix*eye;
        gl_PointSize=clamp(47./max(1.,-eye.z),.6,3.3);
      }`,
    fragmentShader:`
      varying float fade;
      void main(){
        gl_FragColor=vec4(1.82,1.58,1.26,.49*fade*(1.-smoothstep(.02,.5,length(gl_PointCoord-.5))));
      }`
  })
  const spray=new T.Points(drops,droplets)
  spray.position.set(195,0,-520)
  spray.renderOrder=11
  spray.name='Windblown spray'
  scene.add(spray)
}
function moraine({scene,surface:ground}) {
  const random=rng(48791)
  const raw=new T.IcosahedronGeometry(1,2)
  raw.deleteAttribute('normal');raw.deleteAttribute('uv')
  const rock=mergeVertices(raw)
  const pts=rock.attributes.position
  for(let i=0;i<pts.count;i++){
    const r=.81+.28*random()
    const shape=u=>Math.sign(u)*Math.abs(u)**.74*r
    pts.setXYZ(i,shape(pts.getX(i)),shape(pts.getY(i)),shape(pts.getZ(i)))
  }
  rock.computeVertexNormals()
  // Weathered limestone, with a water film in recessed areas.
  const map=new T.TextureLoader().load('./textures/rock_face_03-diff.webp')
  map.colorSpace=T.SRGBColorSpace;map.wrapS=map.wrapT=T.RepeatWrapping
  const normalMap=new T.TextureLoader().load('./textures/rock_face_03-nor_gl.webp')
  normalMap.wrapS=normalMap.wrapT=T.RepeatWrapping
  const mat=new T.MeshStandardMaterial({map,normalMap,roughness:.42,normalScale:new T.Vector2(1.45,1.45)})
  mat.onBeforeCompile=s=>{
    s.vertexShader=s.vertexShader.replace('#include <uv_vertex>',`
      #include <uv_vertex>
      vMapUv = (position.xz+position.y*vec2(.32,.56))*.51;
      vNormalMapUv=vMapUv;
    `)
    s.fragmentShader=s.fragmentShader.replace('#include <map_fragment>',`
      #include <map_fragment>
      float k=dot(diffuseColor.rgb, vec3(.28,.57,.15));
      diffuseColor.rgb = pow(k,1.18)*vec3(.91,.96,1.);
    `).replace('#include <roughnessmap_fragment>',`
      #include <roughnessmap_fragment>
      roughnessFactor=clamp(.28+k*1.97,.25,.69);
    `)
  }
  const m=new T.InstancedMesh(rock,mat,1100), o=new T.Object3D()
  let idx=0
  for(let i=0;i<1100;i++){
    const a=random()*6.283, r=9+random()**1.36*33
    const x=196+Math.cos(a)*r,z=-521+Math.sin(a)*r
    if(clearPath(x,z)||roadDistance(x,z)<2.4)continue
    const w=(.076+random()**4*3.12)*(.38+smooth(175,212,x))*smooth(9,12,r)
    if(w>1.05)scene.userData.obstacles.push([x,z,.88*w])
    o.position.set(x,ground(x,z)-.08,z)
    o.rotation.set(random()*.6,a,random()*.63);o.scale.set(w,w*(.52+random()*.4),w*(.55+random()*.61))
    o.updateMatrix();m.setMatrixAt(idx,o.matrix)
    m.setColorAt(idx++,new T.Color().setScalar(.18+.73*random()))
  }
  m.count=idx;m.name='Wet talus';m.castShadow=m.receiveShadow=true
  scene.add(m)
}
function clearPath(x,z){return x<183&&z>-510&&x>168 || Math.hypot(x-177,z+502)<5}
export function buildFalls(ctx) {
  cascade(ctx)
  moraine(ctx)
  basin(ctx)
  return spray(ctx)
}
