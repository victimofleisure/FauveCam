import {test} from 'node:test';
import assert from 'node:assert/strict';
import {defaults, fauve, roundEven, gaussian} from '../core.mjs';

const image=Uint8Array.of(10,20,30,255,10,20,40,255,50,60,70,255);

test('histogram popularity, luma, output and ties-to-even',()=>{
 const o=fauve(image,3,1);
 assert.deepEqual([...o.rgba],[255,255,255,255,255,255,255,255,128,128,255,255]);
 assert.equal(o.hist[10],2); assert.equal(o.hist[50],1);
 assert.equal(o.hist[768+20],1); assert.equal(o.hist[768+23],1); assert.equal(o.hist[768+60],1);
 assert.deepEqual([roundEven(.5),roundEven(1.5),roundEven(2.5)],[0,2,2]);
});
test('crop and luma filtering affect histogram; inversion and hue shifting',()=>{
 const p={...defaults(),crop:[1,0,3,1],low:22,high:24};
 const o=fauve(image,3,1,p);
 assert.equal(o.width,2); assert.equal(o.height,1);
 assert.deepEqual([...o.rgba],[255,255,255,255,0,0,0,255]);
 assert.equal(o.hist[768+60],1); assert.equal(o.hist[50],0);
 const inv=fauve(image,3,1,{...p,invert:true,hue:[1,0,0]});
 assert.deepEqual([...inv.rgba],[255,0,0,255,255,255,255,255]);
});
test('zero-count normalization and constant Gaussian input',()=>{
 const one=Uint8Array.of(0,0,0,255);
 assert.deepEqual([...fauve(one,1,1,{...defaults(),low:1}).rgba],[0,0,0,255]);
 assert.deepEqual([...gaussian(Uint8Array.of(11,22,33,255),1,1,4)],[11,22,33,255]);
});
test('hue shift wraps across the 8-bit bin boundary',()=>{
 const o=fauve(Uint8Array.of(255,10,20,255,0,10,20,255,0,10,20,255),3,1,{...defaults(),hue:[1,0,0]});
 assert.equal(o.rgba[0],255); // input R=255 samples bin 0, count 2
 assert.equal(o.rgba[4],0); // input R=0 samples bin 1, count 0
});
