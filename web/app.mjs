import {defaults} from './core.mjs';
const $=id=>document.getElementById(id);
const video=$('video'), output=$('output'), sourceView=$('sourceView'),histCanvas=$('hist');
const source=document.createElement('canvas'),sctx=source.getContext('2d',{alpha:false,willReadFrequently:true});
const worker=new Worker('./worker.mjs',{type:'module'});
let params=defaults(),stream=null,mode='empty',busy=false,pending=false,seq=0,revision=0,last=null,lastHist=null,showOriginal=false,cropping=false,drag=null,sourceName='Fauve',timer=0;
function status(s){$('status').textContent=s;}
function canvasSize(c,w,h){if(c.width!==w)c.width=w;if(c.height!==h)c.height=h;}
function stopCamera(){clearTimeout(timer);if(stream){for(const t of stream.getTracks())t.stop();stream=null;}video.srcObject=null;$('camera').textContent='Live camera';$('capture').disabled=true;}
function readControls(){
 params.low=+$('low').value;params.high=+$('high').value;params.hue=['R','G','B'].map(c=>+$('hue'+c).value);params.invert=$('invert').checked;params.blur=+$('blur').value;
 $('levelsRead').textContent=params.low+' — '+params.high;
 ['R','G','B'].forEach((c,i)=>$('val'+c).textContent=params.hue[i]);$('blurRead').textContent=params.blur.toFixed(1);
 drawHist();
}
function updateControls(){
 $('low').value=params.low;$('high').value=params.high;['R','G','B'].forEach((c,i)=>$('hue'+c).value=params.hue[i]);$('invert').checked=params.invert;$('blur').value=params.blur;readControls();
}
function invalidate(){revision++;last=null;$('save').disabled=true;if(mode==='still')schedule();}
function schedule(){pending=true;if(!busy)render();}
function drawing(){
 const c=histCanvas.getContext('2d'),w=histCanvas.width,h=histCanvas.height;
 c.clearRect(0,0,w,h);c.fillStyle='#252525';c.fillRect(0,0,w,h);
 const a=params.low/255*w,b=params.high/255*w;c.fillStyle='#101010';c.fillRect(0,0,a,h);c.fillRect(b,0,w-b,h);
 if(lastHist){let max=1;for(let i=768;i<1024;i++)max=Math.max(max,lastHist[i]);c.fillStyle='#b9b8b2';for(let i=0;i<256;i++){const f=lastHist[768+i]/max;c.fillRect(i*w/256,h-7-f*(h-15),Math.max(1,w/256),f*(h-15));}}
 for(const x of [Math.max(5,a),Math.min(w-5,b)]){c.fillStyle='#e0c581';c.fillRect(x-1,0,2,h);c.beginPath();c.moveTo(x-6,h);c.lineTo(x+6,h);c.lineTo(x,h-12);c.fill();}
}
function drawHist(){drawing();}
let histDrag=null;
function setHist(e){
 const r=histCanvas.getBoundingClientRect(),v=Math.max(0,Math.min(255,Math.round((e.clientX-r.left)/r.width*255)));
 if(histDrag===null)histDrag=Math.abs(v-params.low)<Math.abs(v-params.high)?'low':'high';
 $(histDrag).value=histDrag==='low'?Math.min(v,params.high-1):Math.max(v,params.low+1);
 readControls();invalidate();
}
histCanvas.addEventListener('pointerdown',e=>{histCanvas.setPointerCapture(e.pointerId);setHist(e);});histCanvas.addEventListener('pointermove',e=>{if(histDrag!==null)setHist(e);});for(const ev of ['pointerup','pointercancel'])histCanvas.addEventListener(ev,()=>histDrag=null);
for(const id of ['low','high','hueR','hueG','hueB','invert','blur','gpu']){
 $(id).addEventListener('input',()=>{
  if(+$('low').value>=+$('high').value){if(id==='low')$('low').value=+$('high').value-1;else $('high').value=+$('low').value+1;}
  readControls();invalidate();
 });
}
$('zeroHue').onclick=()=>{params.hue=[0,0,0];updateControls();invalidate();};
$('reset').onclick=()=>{params=defaults();lastHist=null;updateControls();displayOriginal(showOriginal);invalidate();};
$('resolution').onchange=()=>{params.crop=null;invalidate();};
function displayOriginal(value){
 showOriginal=value;$('original').textContent=value?'Fauve':'Original';
 output.hidden=value;sourceView.hidden=!value;
 if(value&&source.width&&source.height){canvasSize(sourceView,source.width,source.height);sourceView.getContext('2d').drawImage(source,0,0);}
 $('cropBox').hidden=true;
}
function reveal(){
 $('empty').hidden=true;$('imageWrap').hidden=false;$('original').disabled=false;
 $('cropMode').disabled=mode!=='still';$('clearCrop').disabled=mode!=='still';
}
function render(){
 if(busy||mode==='empty')return;
 pending=false;
 if(mode==='live'){
  if(!video.videoWidth||!stream){timer=setTimeout(schedule,100);return;}
  const limit=+$('resolution').value,scale=limit?Math.min(1,limit/Math.max(video.videoWidth,video.videoHeight)):1;
  canvasSize(source,Math.max(1,Math.round(video.videoWidth*scale)),Math.max(1,Math.round(video.videoHeight*scale)));
  sctx.drawImage(video,0,0,source.width,source.height);
 }
 if(showOriginal&&!cropping)displayOriginal(true);
 const pixels=sctx.getImageData(0,0,source.width,source.height).data;
 const id=++seq;busy=true;const rev=revision;
 current={id,rev,mode};
 const p={...params,hue:[...params.hue],crop:mode==='live'?null:params.crop};
 status(mode==='still'?'Processing…':'Live · processing');
 worker.postMessage({id,width:source.width,height:source.height,pixels:pixels.buffer,params:p,gpu:$('gpu').checked},[pixels.buffer]);
}
let current=null;
worker.onmessage=({data:m})=>{
 busy=false;
 if(m.id===current?.id&&current.rev===revision&&current.mode===mode){
  if(m.error){status(m.error);}
  else{
   canvasSize(output,m.width,m.height);
   output.getContext('2d',{alpha:false}).putImageData(new ImageData(new Uint8ClampedArray(m.pixels),m.width,m.height),0,0);
   last=m;lastHist=new Uint32Array(m.hist);drawHist();reveal();
   $('dimensions').textContent=m.width+' × '+m.height;
   status(m.backend+' · '+Math.round(m.ms)+' ms'+(mode==='live'?' · live':''));
   $('save').disabled=mode!=='still';
  }
 }
 if(mode==='live'||pending){clearTimeout(timer);timer=setTimeout(schedule,mode==='live'?20:0);}
};
worker.onerror=e=>{busy=false;status('Processing worker error: '+e.message);};
$('camera').onclick=async()=>{
 if(stream){stopCamera();mode='still';cropping=false;displayOriginal(false);invalidate();return;}
 if(!navigator.mediaDevices?.getUserMedia){status('Camera needs HTTPS and browser permission.');return;}
 try{
  status('Requesting camera…');
  stream=await navigator.mediaDevices.getUserMedia({video:{facingMode:{ideal:'environment'},width:{ideal:4096},height:{ideal:3072}},audio:false});
  video.srcObject=stream;await video.play();mode='live';sourceName='Fauve-camera';params.crop=null;cropping=false;revision++;last=null;$('save').disabled=true;
  $('camera').textContent='Stop camera';$('capture').disabled=false;displayOriginal(false);reveal();schedule();
 }catch(e){stopCamera();status('Camera: '+e.message);}
};
$('capture').onclick=()=>{
 if(!stream||!video.videoWidth)return;
 canvasSize(source,video.videoWidth,video.videoHeight);sctx.drawImage(video,0,0);
 stopCamera();mode='still';params.crop=null;cropping=false;displayOriginal(false);reveal();invalidate();
};
$('photo').onclick=()=>$('photoInput').click();$('open').onclick=()=>$('openInput').click();
for(const id of ['photoInput','openInput'])$(id).onchange=async e=>{
 const file=e.target.files[0];e.target.value='';if(!file)return;
 stopCamera();mode='empty';revision++;last=null;$('save').disabled=true;
 status('Loading image…');
 try{
  // Browser decodes the native image, including EXIF orientation where supported.
  const url=URL.createObjectURL(file),img=new Image();
  try{img.src=url;await img.decode();canvasSize(source,img.naturalWidth,img.naturalHeight);sctx.drawImage(img,0,0);}finally{URL.revokeObjectURL(url);}
  sourceName=file.name.replace(/\.[^.]+$/,'');params.crop=null;mode='still';cropping=false;lastHist=null;displayOriginal(false);reveal();invalidate();
 }catch(e){status('Cannot open image: '+e.message);}
};
$('original').onclick=()=>{cropping=false;displayOriginal(!showOriginal);$('cropMode').textContent='Crop';};
$('cropMode').onclick=()=>{
 if(mode!=='still')return;
 cropping=!cropping;displayOriginal(cropping);$('cropMode').textContent=cropping?'Cancel crop':'Crop';
 if(cropping)status('Drag a rectangle on the source image.');
};
$('clearCrop').onclick=()=>{params.crop=null;cropping=false;$('cropMode').textContent='Crop';displayOriginal(false);invalidate();};
function cropPoint(e){const r=sourceView.getBoundingClientRect();return [Math.max(0,Math.min(1,(e.clientX-r.left)/r.width)),Math.max(0,Math.min(1,(e.clientY-r.top)/r.height))];}
function cropRect(a,b){return [Math.min(a[0],b[0]),Math.min(a[1],b[1]),Math.max(a[0],b[0]),Math.max(a[1],b[1])];}
sourceView.onpointerdown=e=>{if(!cropping)return;sourceView.setPointerCapture(e.pointerId);drag=cropPoint(e);};
sourceView.onpointermove=e=>{if(!drag)return;const [l,t,r,b]=cropRect(drag,cropPoint(e)),box=$('cropBox');box.hidden=false;Object.assign(box.style,{left:l*100+'%',top:t*100+'%',width:(r-l)*100+'%',height:(b-t)*100+'%'});};
sourceView.onpointerup=e=>{if(!drag)return;const [l,t,r,b]=cropRect(drag,cropPoint(e));drag=null;
 const p=[Math.floor(l*source.width),Math.floor(t*source.height),Math.ceil(r*source.width),Math.ceil(b*source.height)];
 if(p[2]-p[0]<2||p[3]-p[1]<2){$('cropBox').hidden=true;return;}
 params.crop=p;cropping=false;$('cropMode').textContent='Crop';displayOriginal(false);invalidate();
};
sourceView.onpointercancel=()=>{drag=null;$('cropBox').hidden=true;};
$('save').onclick=async()=>{
 if(mode!=='still'||!last)return;
 const blob=await new Promise(r=>output.toBlob(r,'image/png'));if(!blob){status('PNG encoding failed');return;}
 const file=new File([blob],sourceName+'-Fauve.png',{type:'image/png'});
 try{
  if(navigator.canShare?.({files:[file]})){await navigator.share({files:[file]});return;}
 }catch(e){if(e.name==='AbortError')return;}
 const a=document.createElement('a');a.href=URL.createObjectURL(blob);a.download=file.name;a.click();setTimeout(()=>URL.revokeObjectURL(a.href),30000);
};
window.addEventListener('pagehide',stopCamera);
updateControls();
// A deliberately artificial test chart, generated locally for UI smoke testing.
if(new URLSearchParams(location.search).has('sample')){
 canvasSize(source,960,640);
 const test=sctx.createImageData(960,640),a=test.data;
 for(let y=0;y<640;y++)for(let x=0;x<960;x++){
  const i=(y*960+x)*4,v=(Math.sin(x/61)+Math.cos(y/79))*23+110;
  a[i]=Math.round(v+((x>>5)%3)*24);a[i+1]=Math.round(v+y/12);a[i+2]=Math.round(v+x/17);a[i+3]=255;
 }
 sctx.putImageData(test,0,0);mode='still';sourceName='Fauve-test';reveal();invalidate();
}
