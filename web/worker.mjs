import {fauve} from './core.mjs';
import {FauveGPU} from './gpu.mjs';
let engine=null, gpuFailed=false;
self.onmessage=async({data:m})=>{
  const started=performance.now();
  try{
    let result, backend='CPU';
    const rgba=new Uint8ClampedArray(m.pixels);
    if(m.gpu&&!gpuFailed){
      try{
        engine ||= await FauveGPU.create();
        result=await engine.render(rgba,m.width,m.height,m.params);
        backend='WebGPU';
      }catch(e){gpuFailed=true;console.warn('WebGPU fallback:',e);engine?.device.destroy();engine=null;}
    }
    result ||= fauve(rgba,m.width,m.height,m.params);
    self.postMessage({id:m.id,pixels:result.rgba.buffer,width:result.width,height:result.height,hist:result.hist.buffer,backend,ms:performance.now()-started},[result.rgba.buffer,result.hist.buffer]);
  }catch(e){self.postMessage({id:m.id,error:e.message});}
};
