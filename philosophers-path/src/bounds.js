import {bridges, clamp, gap} from './shared.js';

export const west=-2.377,east=4.467;
const halfWidth=.725;
export const near=-48,far=26;

// The walkable area is a union of two lanes and three transverse strips.
// Use the same inclusive limit for entering and remaining in a strip.
// A tiny rounding allowance accounts for adding the bridge's world offset.
export function advance(x,z,dx,dz){
  const onLane=x<=west||x>=east;
  const alongLane=Math.abs(dx)<.24*Math.abs(dz);
  let X=clamp(x+dx,-4.59,6.26),Z=clamp(z+dz,near,far);
  if(onLane && (gap(z)>halfWidth+1e-8 || alongLane)){
    X=x<=west?Math.min(west,X):Math.max(east,X);
  }
  if(X>west&&X<east){
    const center=bridges.reduce((best,b)=>Math.abs(z-b)<Math.abs(z-best)?b:best);
    Z=clamp(Z,center-halfWidth,center+halfWidth);
  }
  return [X,Z];
}
