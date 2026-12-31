// GPL-2.0-or-later. WebGPU implementation of the Fauve color transformation.
// GPU histogram and translation; CPU normalization retains the C++ double rounding.
import {rect,lookup,gaussianKernel} from './core.mjs';
const common=`
struct Params { width:u32, height:u32, left:u32, top:u32, cw:u32, ch:u32, lo:i32, hi:i32 };
@group(0) @binding(0) var<storage,read> src:array<u32>;
@group(0) @binding(1) var<uniform> p:Params;
fn rgb(n:u32)->vec3<u32>{return vec3<u32>(n&255u,(n>>8u)&255u,(n>>16u)&255u);}
fn inputIndex(x:u32,y:u32)->u32{return (y+p.top)*p.width+x+p.left;}
`;
const histShader=common+`
@group(0) @binding(2) var<storage,read_write> bins:array<atomic<u32>>;
var<workgroup> localBins:array<atomic<u32>,1024>;
@compute @workgroup_size(256)
fn main(@builtin(local_invocation_index) lane:u32,@builtin(workgroup_id) group:vec3<u32>,@builtin(num_workgroups) grid:vec3<u32>){
  for(var j=lane;j<1024u;j+=256u){atomicStore(&localBins[j],0u);}
  workgroupBarrier();
  for(var j=0u;j<16u;j++){
    let i=(group.y*grid.x+group.x)*4096u+lane+j*256u;
    if(i<p.cw*p.ch){
      let c=rgb(src[inputIndex(i%p.cw,i/p.cw)]);
      let s=c.r+c.g+c.b;
      atomicAdd(&localBins[768u+(s+1u)/3u],1u);
      if(i32(s)>=p.lo && i32(s)<=p.hi){
        atomicAdd(&localBins[c.r],1u);atomicAdd(&localBins[256u+c.g],1u);atomicAdd(&localBins[512u+c.b],1u);
      }
    }
  }
  workgroupBarrier();
  for(var j=lane;j<1024u;j+=256u){
    let n=atomicLoad(&localBins[j]);if(n!=0u){atomicAdd(&bins[j],n);}
  }
}
`;
const mapShader=common+`
@group(0) @binding(2) var<storage,read> lut:array<u32>;
@group(0) @binding(3) var<storage,read_write> dst:array<u32>;
@compute @workgroup_size(16,16)
fn main(@builtin(global_invocation_id) id:vec3<u32>){
  if(id.x>=p.cw||id.y>=p.ch){return;}
  let c=rgb(src[inputIndex(id.x,id.y)]);
  dst[id.y*p.cw+id.x]=lut[c.r]|(lut[256u+c.g]<<8u)|(lut[512u+c.b]<<16u)|0xff000000u;
}
`;
const blurH=common+`
@group(0) @binding(2) var<storage,read> kernel:array<f32>;
@group(0) @binding(3) var tmp:texture_storage_2d<rgba32float,write>;
@compute @workgroup_size(16,16)
fn main(@builtin(global_invocation_id) id:vec3<u32>){
 if(id.x>=p.width||id.y>=p.height){return;}
 let r=i32(arrayLength(&kernel)/2u);
 var s=vec3<f32>(0.);
 for(var j=-r;j<=r;j++){
  let x=u32(clamp(i32(id.x)+j,0,i32(p.width)-1));
  s+=vec3<f32>(rgb(src[id.y*p.width+x]))*kernel[u32(j+r)];
 }
 textureStore(tmp,vec2<i32>(id.xy),vec4<f32>(s,1.));
}
`;
const blurV=`
struct Params { width:u32, height:u32, left:u32, top:u32, cw:u32, ch:u32, lo:i32, hi:i32 };
@group(0) @binding(0) var tmp:texture_2d<f32>;
@group(0) @binding(1) var<uniform> p:Params;
@group(0) @binding(2) var<storage,read> kernel:array<f32>;
@group(0) @binding(3) var<storage,read_write> dst:array<u32>;
@compute @workgroup_size(16,16)
fn main(@builtin(global_invocation_id) id:vec3<u32>){
 if(id.x>=p.width||id.y>=p.height){return;}
 let r=i32(arrayLength(&kernel)/2u);
 var s=vec3<f32>(0.);
 for(var j=-r;j<=r;j++){
  let y=clamp(i32(id.y)+j,0,i32(p.height)-1);
  s+=textureLoad(tmp,vec2<i32>(i32(id.x),y),0).rgb*kernel[u32(j+r)];
 }
 let c=vec3<u32>(clamp(round(s),vec3<f32>(0.),vec3<f32>(255.)));
 dst[id.y*p.width+id.x]=c.r|(c.g<<8u)|(c.b<<16u)|0xff000000u;
}
`;
export class FauveGPU {
  static async create(){
    if(!globalThis.navigator?.gpu)throw Error('WebGPU unavailable');
    const adapter=await navigator.gpu.requestAdapter();
    if(!adapter)throw Error('No WebGPU adapter');
    const device=await adapter.requestDevice({requiredLimits:{
      maxStorageBufferBindingSize:adapter.limits.maxStorageBufferBindingSize,
      maxBufferSize:adapter.limits.maxBufferSize,
      maxTextureDimension2D:adapter.limits.maxTextureDimension2D
    }});
    const o=new FauveGPU(device);
    async function pipe(code){
      const module=device.createShaderModule({code});
      const info=await module.getCompilationInfo();
      if(info.messages.some(m=>m.type==='error'))throw Error(info.messages.map(m=>m.message).join('; '));
      return device.createComputePipelineAsync({layout:'auto',compute:{module,entryPoint:'main'}});
    }
    o.hist=await pipe(histShader);o.map=await pipe(mapShader);
    o.blurH=await pipe(blurH);
    // Auto layout would request a filterable float texture; rgba32float need not be filterable.
    const mod=device.createShaderModule({code:blurV});
    const layout=device.createBindGroupLayout({entries:[
      {binding:0,visibility:GPUShaderStage.COMPUTE,texture:{sampleType:'unfilterable-float'}},
      {binding:1,visibility:GPUShaderStage.COMPUTE,buffer:{type:'uniform'}},
      {binding:2,visibility:GPUShaderStage.COMPUTE,buffer:{type:'read-only-storage'}},
      {binding:3,visibility:GPUShaderStage.COMPUTE,buffer:{type:'storage'}}
    ]});
    o.blurV=await device.createComputePipelineAsync({layout:device.createPipelineLayout({bindGroupLayouts:[layout]}),compute:{module:mod,entryPoint:'main'}});
    device.lost.then(()=>o.lost=true);
    return o;
  }
  constructor(device){this.device=device;this.lost=false;}
  async render(rgba,w,h,p){
    if(this.lost)throw Error('GPU device lost');
    const d=this.device,[l,t,r,b]=rect(p,w,h),cw=r-l,ch=b-t,n=w*h*4,outBytes=cw*ch*4;
    if(n>d.limits.maxStorageBufferBindingSize||n>d.limits.maxBufferSize||w>d.limits.maxTextureDimension2D||h>d.limits.maxTextureDimension2D)throw Error('Image exceeds GPU limits');
    const owned=[];
    const S=GPUBufferUsage.STORAGE,C=GPUBufferUsage.COPY_DST,X=GPUBufferUsage.COPY_SRC,R=GPUBufferUsage.MAP_READ,U=GPUBufferUsage.UNIFORM;
    const buf=(size,usage,data)=>{const a=d.createBuffer({size,usage});owned.push(a);if(data)d.queue.writeBuffer(a,0,data);return a;};
    const dispatch=(encoder,pipe,resources,x,y)=>{
      const pass=encoder.beginComputePass();
      const bind=d.createBindGroup({layout:pipe.getBindGroupLayout(0),entries:resources.map((v,binding)=>({binding,resource:v instanceof GPUBuffer?{buffer:v}:v}))});
      pass.setPipeline(pipe);pass.setBindGroup(0,bind);pass.dispatchWorkgroups(x,y);pass.end();
    };
    d.pushErrorScope('validation');
    let scope=true;
    try{
      let src=buf(n,S|C,rgba);
      const params=buf(32,U|C,new Int32Array([w,h,l,t,cw,ch,p.low*3-1,p.high*3+1]));
      let enc=d.createCommandEncoder();
      if(p.blur){
        const weights=gaussianKernel(p.blur),k=buf(weights.byteLength,S|C,weights);
        const tmp=d.createTexture({size:[w,h],format:'rgba32float',usage:GPUTextureUsage.STORAGE_BINDING|GPUTextureUsage.TEXTURE_BINDING});
        owned.push(tmp);
        const filtered=buf(n,S);
        dispatch(enc,this.blurH,[src,params,k,tmp.createView()],Math.ceil(w/16),Math.ceil(h/16));
        dispatch(enc,this.blurV,[tmp.createView(),params,k,filtered],Math.ceil(w/16),Math.ceil(h/16));
        src=filtered;
      }
      const bins=buf(4096,S|X|C),binRead=buf(4096,R|C);
      const groups=Math.ceil(cw*ch/4096),gx=Math.min(groups,d.limits.maxComputeWorkgroupsPerDimension);
      dispatch(enc,this.hist,[src,params,bins],gx,Math.ceil(groups/gx));
      enc.copyBufferToBuffer(bins,0,binRead,0,4096);d.queue.submit([enc.finish()]);
      await binRead.mapAsync(GPUMapMode.READ);
      const hist=new Uint32Array(binRead.getMappedRange().slice(0));binRead.unmap();
      const lut=lookup(hist,p),lutBuf=buf(3072,S|C,Uint32Array.from(lut));
      const dst=buf(outBytes,S|X),outRead=buf(outBytes,R|C);
      enc=d.createCommandEncoder();
      dispatch(enc,this.map,[src,params,lutBuf,dst],Math.ceil(cw/16),Math.ceil(ch/16));
      enc.copyBufferToBuffer(dst,0,outRead,0,outBytes);d.queue.submit([enc.finish()]);
      await outRead.mapAsync(GPUMapMode.READ);
      const out=new Uint8ClampedArray(outRead.getMappedRange().slice(0));outRead.unmap();
      const err=await d.popErrorScope();scope=false;if(err)throw Error(err.message);
      return {rgba:out,width:cw,height:ch,hist,lut};
    }finally{
      if(scope)await d.popErrorScope().catch(()=>{});
      for(const a of owned)a.destroy();
    }
  }
}
