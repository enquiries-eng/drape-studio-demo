import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import {Viewer} from '../src/viewer.js';
import {Cloth} from '../src/cloth.js';
import {DEFAULT,BODY_PRESETS,GARMENTS} from '../src/design.js';
test('men’s mesh updates preserve every simulated vertex and valid normals',()=>{
 for(const garment of ['tshirt','trousers']){
  const d={...DEFAULT,...BODY_PRESETS.men,bodyType:'men',garment,length:GARMENTS[garment].length,fitChest:100,fitWaist:86,fitHips:100};
  const cloth=new Cloth(d,24,16),geometry=new THREE.BufferGeometry();geometry.setAttribute('position',new THREE.BufferAttribute(new Float32Array(cloth.positions.length),3));geometry.setIndex(cloth.pattern.triangles);
  for(let i=0;i<20;i++)cloth.step();Viewer.prototype.updateGeometry.call({cloth,garment:{geometry}});
  assert.deepEqual(geometry.attributes.position.array,cloth.positions);assert.ok(geometry.attributes.normal.array.every(Number.isFinite));geometry.dispose();
 }
});
