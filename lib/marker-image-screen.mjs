import path from 'node:path';
import {access} from 'node:fs/promises';
import sharp from 'sharp';
import tf from '@tensorflow/tfjs';
import wasm from '@tensorflow/tfjs-backend-wasm';
import faceapi from '@vladmandic/face-api/dist/face-api.node-wasm.js';
import tesseract from 'tesseract.js';
import {markerImageDecision} from './marker-image-policy.mjs';

const packageDir=name=>path.join(process.cwd(),'node_modules',name);
const ocrWorkerDependencies=["bmp-js","idb-keyval","is-url","node-fetch","regenerator-runtime","tesseract.js-core","wasm-feature-detect","zlibjs","whatwg-url","tr46","webidl-conversions","tesseract.js"];
let faceRuntime;
async function loadFaces(){
 if(!faceRuntime)faceRuntime=(async()=>{
  wasm.setWasmPaths(path.join(packageDir('@tensorflow/tfjs-backend-wasm'),'dist')+path.sep);
  await tf.setBackend('wasm');await tf.ready();
  if(tf.getBackend()!=='wasm')throw Error('Local detector unavailable');
  await faceapi.nets.ssdMobilenetv1.loadFromDisk(path.join(packageDir('@vladmandic/face-api'),'model'));
 })().catch(error=>{faceRuntime=null;throw error});
 return faceRuntime;
}

// Local-only screening. No image, OCR content, or metadata is sent to an external service.
export async function screenMarkerImage(bytes){
 let tensor,worker;
 try{
  const input=Buffer.from(bytes);
  if(!input.length||input.length>15*1024*1024)return 'withheld';
  const decoded=sharp(input,{limitInputPixels:16777216,failOn:'error'});
  const info=await decoded.metadata();
  if(!['jpeg','png','webp'].includes(info.format)||!info.width||!info.height||info.width>2048||info.height>2048||info.pages>1||info.exif||info.iptc||info.xmp)return 'withheld';
  const raster=await decoded.rotate().flatten({background:'#ffffff'}).toColourspace('srgb').png().toBuffer();
  await loadFaces();
  const {data,info:raw}=await sharp(raster).removeAlpha().raw().toBuffer({resolveWithObject:true});
  tensor=tf.tensor3d(new Uint8Array(data),[raw.height,raw.width,3],'int32');
  const faces=await faceapi.detectAllFaces(tensor,new faceapi.SsdMobilenetv1Options({minConfidence:0.4}));
  if(faces.length)return 'withheld';
  // Worker dependencies are loaded in a separate Node thread, so check their deployment assets before starting it.
  await Promise.all(ocrWorkerDependencies.map(name=>access(path.join(packageDir(name),'package.json'))));
  await access(path.join(packageDir('@tesseract.js-data/eng'),'4.0.0_best_int','eng.traineddata.gz'));
  worker=await tesseract.createWorker('eng',1,{langPath:path.join(packageDir('@tesseract.js-data/eng'),'4.0.0_best_int'),cachePath:'/tmp',corePath:packageDir('tesseract.js-core'),logger:()=>{},errorHandler:()=>{}});
  const result=await worker.recognize(raster);
  if(!result?.data||typeof result.data.text!=='string')return 'unavailable';
  return markerImageDecision(faces.length,result.data.text);
 }catch{return 'unavailable'}
 finally{tensor?.dispose();if(worker)await worker.terminate().catch(()=>{})}
}
