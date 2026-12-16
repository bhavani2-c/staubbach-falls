// All dimensions in metres. -Z follows the valley. Terrain queries are shared
// by the surfaces, colliders, vegetation roots and the eye-level controller.
export const clamp = (x, lo = 0, hi = 1) => Math.max(lo, Math.min(x, hi))
export function smooth(a,b,t) {
  t=clamp((t-a)/(b-a))
  return t*t*(3-2*t)
}
export function rng(seed) {
  return () => {
    seed = (Math.imul(seed,1664525)+1013904223)>>>0
    return seed/4294967296
  }
}
const {sin, cos, abs, max, min} = Math
export function path(z) {
  const d=-z
  return -.18+1.32*(1-cos(.148*d))-.37*sin(.305*d)*smooth(0,10,d)
    + smooth(20,112,d) * (5.4*sin(d*.055)-1.4)
    + smooth(97,330,d) * (9*sin(.022*d)+5*cos(.039*d))
    - smooth(475,1120,d)*119
}
export function spur(z) {
  const t=clamp((-z-88)/419)
  return path(-88)+t*(184+10*sin(13*t)+3*sin(26*t)) + 5*sin(24*t)
}
export function fenceX(side,z) {
  return path(z)+side*(1.98+.092*cos(z*.49+side)+.052*sin(.21*z))
}
export function fenced(side,z) {
  if(z>45 || z< -150) return false
  const d=-z
  return side>0 ? !(d>12.4 && d<16.6 || d>28 && d<33 || d>49 && d<54 || d>84 && d<103 || d< -7 && d> -12)
                : !(d>24 && d<29 || d>46 && d<52 || d>66 && d<75 || d< -25 && d> -30)
}

export const houses=[
  // east, south, rotation, footprint, barn, level of detail
  [17.42,22.9,-1.21,10.35,11.2,0,2],
  [-17.25,49,-.1,8.45,10,1,1],
  [9.8,69,-.33,10.7,12,0,1],
  [19.6,56,-1.04,7.7,10.1,1,1],
  [-17.6,88,.75,8.9,11.7,0,1],
  [-33,82,-.14,8,8.2,1,0],
  [25,96,-.62,9,9.4,0,0],
  [-25,120,-.66,10.1,12.2,0,0],
  [-14.2,151,.3,9.3,11,1,0],
  [36,150,.21,8.4,13,1,0],
  [12,175,-.43,9.4,12,0,0],
  [-56,191,.21,11.7,13.2,1,0],
  [68,212,-.8,10,11,1,0],
  [52,272,-1.05,10,12,0,0],
  [-34,320,.25,9,11,0,0],
  [101,389,-.38,9.2,10.7,1,0],
  [-12,-32,2.45,9.5,12.2,1,1],
  [33,-51,2.78,9.7,10,0,0],
  [-43,-88,1.82,8.4,12,1,0]
].map(([x,d,angle,w,depth,barn,detail])=>({x,z:-d,angle,w,d:depth,barn:!!barn,detail,c:cos(angle),s:sin(angle)}))

function field(x,z) {
  const d=-z, ax=abs(x)
  const hill=smooth(1,36,ax), left=smooth(4,46,-x)
  const side=smooth(45,207,ax)
  const rise=smooth(70,315,d)
  return .105*sin(.18*d)+.08*sin(.074*d) -1.5*smooth(1,33,d)+1.2*smooth(60,110,d)
    + .035*sin(.7*x+.45*z)+.022*cos(1.54*x-.21*z)-.022
    + hill*(1.5*sin(d*.054+x*.017)+1.7*cos(.073*x+.3)+1.2*sin(x*.122)+2.4*left-.8)
    + left*3.9*(1-smooth(46,114,d))
    + side*(11+4.7*cos(.043*d+.015*x)+4*sin(.028*x-.05*d))
    + rise*(3.4+2.1*cos(.023*d)+1.2*sin(.045*x+.029*d))
    + smooth(553,1240,d)*(56+19*sin(.018*x-.007*d))
    + smooth(86,460,z)*31 + 3.8*smooth(2,26,-x)*smooth(42,25,d)*smooth(0,30,d)
}
for (const h of houses) h.y=h.detail===2?-1.8:field(h.x,h.z)-(h.barn?.48:0)
export function houseDistance(x,z,h) {
  const u=x-h.x, v=z-h.z
  return max(abs(u*h.c-v*h.s)-h.w*.5, abs(u*h.s+v*h.c)-h.d*.5)
}
export function ground(x,z) {
  let y=field(x,z)
  if(x>173 && z< -499) {
    const r=Math.hypot(x-195,z+520)
    if(r<20) {
      const bank=11.6+1.7*smooth(7,13,r+.46*sin(x*1.9+z))
      y=bank+(y-bank)*smooth(13,20,r)
    }
  }
  for (const h of houses) {
    if(abs(x-h.x)>14 || abs(z-h.z)>14) continue
    const delta=houseDistance(x,z,h)
    if(delta<4.1) y=h.y+(y-h.y)*smooth(.25,4.1,delta)
  }
  return y
}
export function roadDistance(x,z) {
  let r=abs(x-path(z))-1.17
  if(z< -86 && z> -508) r=min(r,abs(x-spur(z))-1.15)
  return r
}
export function clearance(x,z) {
  let r= Math.min(roadDistance(x,z),entryDistance(x,z))
  for (const h of houses) {
    if(abs(x-h.x)>16 || abs(z-h.z)>16) continue
    r=min(r,houseDistance(x,z,h)-.72)
  }
  return r
}

// Worn entrance from the gate to the chalet stairs.
export function entryDistance(x,z) {
  const t=clamp(((x-4)*7.56-(z+14.5)*6.15)/94.976)
  const a=x-(4+7.56*t),b=z+14.5+6.15*t
  return Math.sqrt(a*a+b*b)-.7
}
