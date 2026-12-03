import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import {Viewer,buildRenderMesh} from '../src/viewer.js';
import {Cloth} from '../src/cloth.js';
import {DEFAULT,BODY_PRESETS,GARMENTS} from '../src/design.js';
const designFor=garment=>{const g=GARMENTS[garment],b=BODY_PRESETS[g.bodyType];return {...DEFAULT,...b,bodyType:g.bodyType,garment,length:g.length,flare:g.flare,ease:g.ease,fitChest:b.chest,fitRibcage:b.ribcage,fitWaist:b.waist,fitHips:b.hips};};
test('drawn mesh covers every simulated vertex and copies positions after steps',()=>{
 for(const garment of Object.keys(GARMENTS)){
  const cloth=new Cloth(designFor(garment),24,16),mesh=buildRenderMesh(cloth);
  assert.deepEqual(new Set(mesh.map).size,cloth.count,`${garment} covers the cloth`);
  const geometry=new THREE.BufferGeometry();geometry.setAttribute('position',new THREE.BufferAttribute(new Float32Array(mesh.map.length*3),3));geometry.setIndex(mesh.indices);
  for(let i=0;i<20;i++)cloth.step();Viewer.prototype.updateGeometry.call({cloth,map:mesh.map,garment:{geometry}});
  const arr=geometry.attributes.position.array;
  mesh.map.forEach((s,i)=>{for(let k=0;k<3;k++)assert.equal(arr[i*3+k],cloth.positions[s*3+k]);});
  assert.ok(geometry.attributes.normal.array.every(Number.isFinite));assert.ok(mesh.uv.every(Number.isFinite));
  assert.ok(Math.max(...mesh.indices)<mesh.map.length);geometry.dispose();
 }
});
test('fabric coordinates are in metres so photos keep their real size',()=>{
 const d=designFor('column'),cloth=new Cloth(d,48,30),{uv}=buildRenderMesh(cloth);
 let minU=Infinity,maxU=-Infinity,minV=Infinity;for(let i=0;i<49;i++){minU=Math.min(minU,uv[i*2]);maxU=Math.max(maxU,uv[i*2]);}
 for(let i=1;i<uv.length;i+=2)minV=Math.min(minV,uv[i]);
 const around=maxU-minU;assert.ok(around>.75&&around<1.2,`top circumference ${around} m`);
 assert.ok(Math.abs(-minV-d.length/100)<.08,`garment length ${-minV} m`);
 assert.ok(Math.abs(uv[24*2])<.03,'u is zero at centre front');
});
