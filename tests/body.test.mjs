import test from 'node:test';
import assert from 'node:assert/strict';
import {DEFAULT,normaliseDesign} from '../src/design.js';
import {bodyProfile,bodySection,ellipseRadius} from '../src/body.js';
import {Cloth} from '../src/cloth.js';
test('independent waist and hip measurements change the intended sections',()=>{
  const a=bodyProfile(DEFAULT),b=bodyProfile({...DEFAULT,waist:100,hips:125});
  assert.ok(bodySection(b.waistY,b).rx>bodySection(a.waistY,a).rx);
  assert.ok(bodySection(b.hipY,b).rx>bodySection(a.hipY,a).rx);
  assert.equal(bodySection(b.chestY,b).rx,bodySection(a.chestY,a).rx);
});
test('inside-leg length moves the crotch while overall height is retained',()=>{
  const a=bodyProfile(DEFAULT),b=bodyProfile({...DEFAULT,inseam:86});
  assert.ok(Math.abs(b.crotch-a.crotch-.06)<1e-10);assert.equal(a.height,b.height);
});
test('a changed body preserves the garment rest cut until explicitly refitted',()=>{
  const a=new Cloth(DEFAULT,24,16),b=new Cloth({...DEFAULT,chest:120,waist:110,hips:135},24,16);
  assert.deepEqual(a.rest,b.rest);
  for(let i=0;i<180;i++)b.step();
  assert.ok(b.positions.every(v=>Number.isFinite(v)&&Math.abs(v)<4));
  assert.notDeepEqual(a.positions,b.positions);
  const refit=new Cloth({...DEFAULT,fitChest:120,fitWaist:110,fitHips:135},24,16);
  assert.notDeepEqual(a.rest,refit.rest);
});
test('elliptical circumference targets remain accurate',()=>{
  const a=ellipseRadius(100,.74),b=a*.74;
  let circumference=0,px=0,pz=b;
  for(let i=1;i<=2000;i++){const t=i/2000*Math.PI*2,x=Math.sin(t)*a,z=Math.cos(t)*b;circumference+=Math.hypot(x-px,z-pz);px=x;pz=z;}
  assert.ok(Math.abs(circumference-1)<.0001);
});
test('height and leg controls reject implausible extreme combinations',()=>{
  const d=normaliseDesign({...DEFAULT,height:145,inseam:100});assert.equal(d.inseam,75);
  assert.ok(bodyProfile(d).waistY<bodyProfile(d).shoulderY);
});
