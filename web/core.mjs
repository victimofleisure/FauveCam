// Port of FauveEdit 1.0.04.001, Copyleft 2022–2026 Chris Korda.
// GPL-2.0-or-later. Browser adaptation under the same license.
export const defaults = () => ({low:0, high:255, hue:[0,0,0], invert:false, blur:0, crop:null});
export function rect(p,w,h) {
  const r = p.crop || [0,0,w,h];
  if (!r.every(Number.isInteger) || r[0]<0 || r[1]<0 || r[2]>w || r[3]>h || r[2]<=r[0] || r[3]<=r[1]) throw new Error('Invalid crop');
  return r;
}
// SSE conversion in Round.h uses nearest, ties to even.
export function roundEven(v) {
  const n=Math.floor(v), f=v-n;
  return f<0.5?n:f>0.5?n+1:n+(n&1);
}
export function lookup(hist,p) {
  const lut=new Uint8Array(768);
  for(let c=0;c<3;c++){
    const o=c*256;
    let max=1;
    for(let i=0;i<256;i++) max=Math.max(max,hist[o+i]);
    for(let i=0;i<256;i++){
      const n=(i+p.hue[c])&255;
      lut[o+i]=roundEven(hist[o+n]/max*255)^(p.invert?255:0);
    }
  }
  return lut;
}
export function histogram(rgba,w,h,p){
  const [l,t,r,b]=rect(p,w,h), hist=new Uint32Array(1024);
  const a=p.low*3-1,z=p.high*3+1;
  for(let y=t;y<b;y++){
    let i=(y*w+l)*4, end=(y*w+r)*4;
    for(;i<end;i+=4){
      const R=rgba[i],G=rgba[i+1],B=rgba[i+2],s=R+G+B;
      hist[768+Math.floor((s+1)/3)]++;
      if(s>=a&&s<=z){hist[R]++;hist[256+G]++;hist[512+B]++;}
    }
  }
  return hist;
}
export function translate(rgba,w,h,p,lut){
  const [l,t,r,b]=rect(p,w,h), out=new Uint8ClampedArray((r-l)*(b-t)*4);
  let o=0;
  for(let y=t;y<b;y++){
    let i=(y*w+l)*4, end=(y*w+r)*4;
    for(;i<end;i+=4){
      out[o++]=lut[rgba[i]]; out[o++]=lut[256+rgba[i+1]];
      out[o++]=lut[512+rgba[i+2]];out[o++]=255;
    }
  }
  return out;
}
export function gaussianKernel(sigma){
  if (!(sigma>0)) return Float32Array.of(1);
  const radius=Math.ceil(sigma*3), k=new Float32Array(radius*2+1);
  let sum=0;
  for(let j=-radius;j<=radius;j++){const v=Math.exp(-j*j/(2*sigma*sigma));k[j+radius]=v;sum+=v;}
  for(let j=0;j<k.length;j++) k[j]/=sum;
  return k;
}
// Separable Gaussian convolution, clamped border, one final byte quantization.
// Sigma in source pixels; not a claim of equivalence to Photoshop's radius.
export function gaussian(rgba,w,h,sigma){
  if(!sigma) return rgba;
  const k=gaussianKernel(sigma), radius=(k.length-1)/2;
  const tmp=new Float32Array(w*h*3), out=new Uint8ClampedArray(w*h*4);
  for(let y=0;y<h;y++)for(let x=0;x<w;x++){
    let R=0,G=0,B=0;
    for(let j=-radius;j<=radius;j++){
      const q=(y*w+Math.max(0,Math.min(w-1,x+j)))*4,v=k[j+radius];
      R+=rgba[q]*v;G+=rgba[q+1]*v;B+=rgba[q+2]*v;
    }
    const q=(y*w+x)*3;tmp[q]=R;tmp[q+1]=G;tmp[q+2]=B;
  }
  for(let y=0;y<h;y++)for(let x=0;x<w;x++){
    let R=0,G=0,B=0;
    for(let j=-radius;j<=radius;j++){
      const q=(Math.max(0,Math.min(h-1,y+j))*w+x)*3,v=k[j+radius];
      R+=tmp[q]*v;G+=tmp[q+1]*v;B+=tmp[q+2]*v;
    }
    const q=(y*w+x)*4;out[q]=R;out[q+1]=G;out[q+2]=B;out[q+3]=255;
  }
  return out;
}
export function fauve(rgba,w,h,p=defaults()){
  rgba=gaussian(rgba,w,h,p.blur);
  const hist=histogram(rgba,w,h,p),lut=lookup(hist,p),[l,t,r,b]=rect(p,w,h);
  return {rgba:translate(rgba,w,h,p,lut),width:r-l,height:b-t,hist,lut};
}

// Parse the actual Windows PNG chunk (little-endian payload, PNG chunk CRC).
export function readParams(bytes){
  const d=new DataView(bytes.buffer,bytes.byteOffset,bytes.byteLength);
  if(d.byteLength<8||d.getUint32(0)!==0x89504e47||d.getUint32(4)!==0x0d0a1a0a)return null;
  for(let i=8;i+12<=d.byteLength;){
    const n=d.getUint32(i),type=d.getUint32(i+4),start=i+8;
    if(n>d.byteLength-i-12)throw new Error('Malformed PNG');
    if(type===0x66615556){
      if(n<34||d.getUint32(start,true)!==0xFAE92022||d.getUint32(start+4,true)!==1)throw new Error('Unsupported Fauve PNG metadata');
      let crc=crc32(bytes.subarray(i+4,start+n));
      if(crc!==d.getUint32(start+n))throw new Error('Fauve metadata CRC mismatch');
      const crop=Array.from({length:4},(_,j)=>d.getInt32(start+8+j*4,true));
      const flags=d.getUint8(start+30);
      return {crop:crop[2]>crop[0]&&crop[3]>crop[1]?crop:null,low:d.getUint8(start+24),high:d.getUint8(start+25),hue:[24+2,24+3,24+4].map(j=>d.getUint8(start+j)),invert:!!(flags&4),rotation:flags&3,blur:0};
    }
    i=start+n+4;
  }
  return null;
}
function crc32(bytes){let crc=0xffffffff;for(const byte of bytes){crc^=byte;for(let j=0;j<8;j++)crc=(crc>>>1)^((crc&1)?0xedb88320:0);}return (crc^0xffffffff)>>>0;}
