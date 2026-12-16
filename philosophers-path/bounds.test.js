import test from 'node:test';
import assert from 'node:assert/strict';
import {advance,west,east} from './src/bounds.js';
import {bridges,deck,gap} from './src/shared.js';

test('the footbridge deck is flush with the bank and rises steadily',()=>{
  assert.equal(deck(0),.14);
  assert.equal(deck(2.62),0);
  for(let x=.02;x<2.64;x+=.02)assert.ok(deck(-x)===deck(x)&&deck(x)<=deck(x-.02));
});
test('pressing against either parapet cannot move the camera onto a bank',()=>{
  for(const b of bridges)for(const sign of [-1,1])for(const fps of [12,24,30,45,59,60,90,120]){
    let [x,z]=[.08,b+.18];
    for(let i=0;i<fps*3;i++){
      const prev=x;
      [x,z]=advance(x,z,-.016/fps,sign*1.48/fps);
      assert.ok(Math.abs(x-prev)<.002&&Math.abs(z-b)<.726);
    }
    assert.ok(Math.abs(x)<.1 && sign*(z-b)>.71);
  }
});
test('the canal edges allow walking along each bank, including past all three bridges',()=>{
  for(const lane of [west,east]){
    let x=lane,z=26;
    for(let i=0;i<3200;i++){
      [x,z]=advance(x,z,-Math.sign(lane)*.003,-.025);
      assert.equal(x,lane);
    }
    assert.equal(z,-48);
  }
});
test('walk in both directions across each of the three bridges',()=>{
  for(const b of bridges){
    let x=-3.3,z=b;
    for(let i=0;i<420;i++)[x,z]=advance(x,z,.02,0);
    assert.ok(x>east);
    for(let i=0;i<420;i++)[x,z]=advance(x,z,-.02,0);
    assert.ok(x<west);
    assert.equal(gap(z),0);
  }
});
