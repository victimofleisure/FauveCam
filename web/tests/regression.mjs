// Run against the private original FauveEdit test fixture directory.
import fs from 'node:fs';
import path from 'node:path';
import {createRequire} from 'node:module';
import assert from 'node:assert/strict';
import {fauve,readParams,defaults,roundEven} from '../core.mjs';
const require=createRequire(import.meta.url), {PNG}=require('pngjs');
const dir=process.argv[2];
if(!dir)throw Error('Usage: node tests/regression.mjs /path/to/FauveTest (requires pngjs)');
const input=PNG.sync.read(fs.readFileSync(path.join(dir,'FauveTest01_IN.png')));
const raw=fs.readFileSync(path.join(dir,'FauveTest01_OUT.png'));
const expected=PNG.sync.read(raw),p=readParams(raw);
assert.ok(p); assert.equal(p.rotation,0);
const out=fauve(input.data,input.width,input.height,p);
assert.equal(out.width,expected.width);assert.equal(out.height,expected.height);
let bad=0,max=0;
for(let i=0;i<out.rgba.length;i+=4){
 let diff=Math.max(...[0,1,2].map(j=>Math.abs(out.rgba[i+j]-expected.data[i+j])));
 if(diff)bad++;max=Math.max(max,diff);
}
console.log(JSON.stringify({params:p,width:out.width,height:out.height,pixels:out.width*out.height,differingPixels:bad,maxChannelDifference:max},null,2));
assert.equal(bad,0);
assert.deepEqual([roundEven(0.5),roundEven(1.5),roundEven(2.5)],[0,2,2]);
const one=Uint8Array.of(0,0,0,255);
assert.deepEqual(Array.from(fauve(one,1,1,{...defaults(),low:1}).rgba),[0,0,0,255]);
assert.deepEqual(Array.from(fauve(one,1,1,{...defaults(),low:1,invert:true}).rgba),[255,255,255,255]);
console.log('PASS');
