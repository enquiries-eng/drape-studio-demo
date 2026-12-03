import test from 'node:test';
import assert from 'node:assert/strict';
import {normaliseDesign,encodeDesign,decodeDesign,parseCollection,DEFAULT} from '../src/design.js';
test('share link round trips all design parameters',()=>{const d={...DEFAULT,colour:'#cc5566',pattern:'check',fabric:'satin',length:110,weight:92};assert.deepEqual(decodeDesign(encodeDesign(d)),d);});
test('untrusted imports clamp dimensions and reject invalid keys and colours',()=>{
  const d=normaliseDesign({garment:'skirt',length:500,body:-100,colour:'url(javascript:1)',pattern:'<script>',weight:Infinity});
  assert.equal(d.length,90);assert.equal(d.body,85);assert.equal(d.colour,DEFAULT.colour);assert.equal(d.pattern,'solid');assert.equal(d.weight,140);
});
test('import validates schema and prevents active image payloads',()=>{
  assert.throws(()=>parseCollection('{"schema":2,"designs":[]}'));
  const result=parseCollection(JSON.stringify({schema:1,designs:[{name:'Sample',image:'data:image/svg+xml,<svg onload=alert(1)>',design:DEFAULT}]}));
  assert.equal(result[0].image,'');assert.deepEqual(result[0].design,DEFAULT);
});
test('oversized or malformed design links fail safely',()=>{assert.throws(()=>decodeDesign('a'.repeat(2600)));assert.throws(()=>decodeDesign('!bad'));});
test('prototype keys and null designs cannot select unknown assets',()=>{assert.deepEqual(normaliseDesign(null),DEFAULT);assert.deepEqual(normaliseDesign({garment:'constructor',fabric:'__proto__'}),DEFAULT);assert.throws(()=>parseCollection('{"schema":1,"designs":[null]}'));});
