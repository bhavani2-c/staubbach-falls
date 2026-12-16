import {ground} from './world.js'

// The pasture has a coarser grid away from the paths. Intersect its actual
// triangles so no roots hover over these long spans. In a terrain strip,
// the first two indices of each triangle give the left edge at Z.
export function pastureHeight(mesh) {
  if(!mesh) return ground
  const pos=mesh.geometry.attributes.position.array, tri=mesh.geometry.index.array
  const rows=[]
  for(let i=0;i<tri.length;i+=3) {
    if(!i || pos[tri[i]*3+2]!==pos[tri[i-3]*3+2]) rows.push(i/3)
  }
  rows.push(tri.length/3)
  return (x,z)=>{
    if(z < -1249||z > 500||Math.abs(x)>418) return ground(x,z)
    let lo=0,hi=rows.length-1
    while(hi>lo+1) {
      const mid=(lo+hi)>>1
      if(pos[tri[rows[mid]*3]*3+2]<=z) lo=mid
      else hi=mid
    }
    lo=rows[lo];hi=rows[hi]
    const z0=pos[tri[lo*3]*3+2], z1=pos[tri[lo*3+1]*3+2]
    const t=(z-z0)/(z1-z0)
    while(hi>lo+1) {
      const mid=(lo+hi)>>1
      if(pos[tri[3*mid]*3]*(1-t)+pos[tri[3*mid+1]*3]*t<=x) lo=mid
      else hi=mid
    }
    const a=tri[3*lo]*3,b=tri[3*lo+1]*3,c=tri[3*lo+2]*3
    const d=pos[c+2]===z0?a:b
    const leftX=pos[a]*(1-t)+pos[b]*t
    const leftY=pos[a+1]*(1-t)+pos[b+1]*t
    return leftY+(x-leftX)*(pos[c+1]-pos[d+1])/(pos[c]-pos[d])
  }
}
