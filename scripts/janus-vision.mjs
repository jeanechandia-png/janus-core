#!/usr/bin/env node
import {spawn,execFile} from 'node:child_process';
import {createInterface} from 'node:readline';
import {fileURLToPath} from 'node:url';
import {randomUUID} from 'node:crypto';
import {performance} from 'node:perf_hooks';
import {parseArgs} from 'node:util';
import {createVisionController,handObservation} from '../packages/modules/vision-gesture/src/index.js';
import {desktopCommand,localFaceEndpoint,greetingFor} from '../packages/adapters/src/vision-desktop-adapter.js';

const {values:opts}=parseArgs({options:{
  model:{type:'string'},camera:{type:'string',default:'0'},python:{type:'string',default:'python3'},
  desktop:{type:'boolean'},click:{type:'boolean'},zoom:{type:'boolean'},wake:{type:'boolean'},greet:{type:'boolean'},
  'face-id':{type:'boolean'},help:{type:'boolean'}
},strict:true});
if(opts.help){console.log('JANUS vision: --model /local/gesture_recognizer.task [--camera 0] [--desktop] [--click] [--zoom] [--wake] [--greet] [--face-id] [--python /venv/bin/python]');process.exit(0);}
if(!opts.model||!/^\d{1,2}$/.test(opts.camera))throw Error('Local model and valid camera index required');
if(opts.click&&!opts.desktop)throw Error('--click requires --desktop');
if(opts.zoom&&!opts.desktop)throw Error('--zoom requires --desktop');
if((opts.wake||opts.greet)&&process.platform!=='darwin')throw Error('Wake and local spoken greeting currently require macOS');
if(opts['face-id']&&!opts.greet)throw Error('--face-id requires --greet');
const token=process.env.JANUS_VISION_SESSION_TOKEN;
const endpoint=opts['face-id']?localFaceEndpoint(process.env.JANUS_VISION_RUNTIME_ORIGIN||'http://127.0.0.1:8787'):null;
if(endpoint&&!token)throw Error('Existing authenticated local Founder session required for face recognition');
const name=process.env.JANUS_VISION_GREETING_NAME||'';
const childEnv={...process.env};
delete childEnv.JANUS_VISION_SESSION_TOKEN;
delete childEnv.JANUS_VISION_GREETING_NAME;
const args=[fileURLToPath(new URL('../sidecars/janus_vision_camera.py',import.meta.url)),'--model',opts.model,'--camera',opts.camera];
for(const flag of ['desktop','click','zoom','face-id'])if(opts[flag])args.push('--'+flag);
const child=spawn(opts.python,args,{env:childEnv,stdio:['pipe','pipe','inherit']});
const controller=createVisionController();
let closing=false,ready=false,lastFrame=performance.now(),arrival=0,capture=null,desktopAllowed=Boolean(opts.desktop),speech=null,faceRequest=null;
const faceSessionId=randomUUID();
function send(value){
  if(closing||!child.stdin.writable)return false;
  try {return child.stdin.write(JSON.stringify(value)+'\n');}catch{return false;}
}
function safeLog(message){console.log('[JANUS Vision] '+message);}
function dispatch(intent){
  if(intent.type==='presence.arrive'){
    arrival++;
    safeLog('Presencia detectada; no autentica.');
    if(opts.wake)execFile('/usr/bin/caffeinate',['-u','-t','2'],{env:childEnv},err=>{if(err)safeLog('No se confirmó activación del monitor.');});
    if(opts.greet){
      if(endpoint){
        void requestOwnerGreeting(arrival);
      }else greet(null,arrival);
    }
  }else if(intent.type==='presence.leave'){
    arrival++;capture=null;faceRequest?.abort();speech?.kill();speech=null;
    // Do not hand over desktop input to the next visitor. Restart explicitly to re-enable.
    if(opts.desktop){send({type:'up'});desktopAllowed=false;}
    safeLog('Ausencia detectada; control de escritorio desactivado hasta reinicio manual.');
  }else if(intent.type==='control.on'||intent.type==='control.off')safeLog(intent.type==='control.on'?'Gestos armados (no autorizan acciones).':'Gestos detenidos.');
  const cmd=desktopCommand(intent,{desktop:desktopAllowed,click:Boolean(opts.click),zoom:Boolean(opts.zoom)});
  if(cmd&&!send(cmd))shutdown('Canal de control ocupado');
}
async function requestOwnerGreeting(ticket){
  const abort=new AbortController();faceRequest=abort;
  const timeout=setTimeout(()=>abort.abort(),3500);
  let authorized=false;
  try{
    const response=await fetch(new URL('/api/auth/session',endpoint),{headers:{authorization:'Bearer '+token},redirect:'error',signal:abort.signal,cache:'no-store'});
    if(response.ok){const body=await response.json();authorized=body.ok===true&&body.principal?.role==='founder_director';}
  }catch{safeLog('Sesión local no verificada; saludo genérico.');}
  finally{clearTimeout(timeout);if(faceRequest===abort)faceRequest=null;}
  if(closing||ticket!==arrival||!controller.state().present)return;
  if(!authorized){greet(null,ticket);return;}
  const id=randomUUID();capture={id,arrival:ticket,until:performance.now()+4000};
  if(!send({type:'capture-face',id})){capture=null;greet(null,ticket);}
}
function greet(result,ticket){
  if(closing||ticket!==arrival||!controller.state().present)return;
  speech?.kill();
  const current=execFile('/usr/bin/say',[greetingFor(result,name)],{env:childEnv},err=>{if(err&&!closing&&ticket===arrival)safeLog('Saludo de voz local no confirmado.');});
  speech=current;
  current.once('exit',()=>{if(speech===current)speech=null;});
}
async function identify(frame,ticket){
  let result=null;
  if(typeof frame==='string'&&frame.length<=1400000){
    const abort=new AbortController();faceRequest=abort;
    const timeout=setTimeout(()=>abort.abort(),3500);
    try{
      const url=new URL(endpoint);url.searchParams.set('sessionId',faceSessionId);
      const response=await fetch(url,{method:'POST',headers:{authorization:'Bearer '+token,'content-type':'image/jpeg'},body:Buffer.from(frame,'base64'),redirect:'error',signal:abort.signal,cache:'no-store'});
      if(response.ok)result=await response.json();
    }catch{safeLog('Identidad facial no verificada; saludo genérico.');}
    finally{clearTimeout(timeout);if(faceRequest===abort)faceRequest=null;}
  }
  greet(result,ticket);
}
function shutdown(reason,manual=false){
  if(closing)return;
  if(!manual)process.exitCode=1;
  for(const intent of controller.reset(reason)){const cmd=desktopCommand(intent,{desktop:desktopAllowed,click:Boolean(opts.click),zoom:Boolean(opts.zoom)});if(cmd)send(cmd);}
  send({type:'up'});send({type:'quit'});
  closing=true;clearInterval(watchdog);faceRequest?.abort();speech?.kill();
  child.stdin.end();setTimeout(()=>{if(child.exitCode===null)child.kill('SIGTERM');},1000).unref();
  safeLog(reason);
}
child.stdin.on('error',()=>shutdown('Canal local cerrado'));
child.on('error',()=>{process.exitCode=1;shutdown('No se pudo iniciar el driver local');});
const watchdog=setInterval(()=>{
  const now=performance.now();
  if(ready&&now-lastFrame>800){shutdown('Señal de cámara interrumpida');return;}
  if(!ready&&now-lastFrame>30000){shutdown('Tiempo de inicio agotado');return;}
  if(capture&&now>=capture.until){const c=capture;capture=null;greet(null,c.arrival);}
},200);
createInterface({input:child.stdout,crlfDelay:Infinity}).on('line',line=>{
  if(closing)return;
  if(line.length>1500000){shutdown('Mensaje local fuera de límite');return;}
  let msg;try{msg=JSON.parse(line);}catch{shutdown('Mensaje local no válido');return;}
  if(msg.type==='ready'){ready=true;lastFrame=performance.now();safeLog('Cámara local preparada. Palma abierta para armar; puño para detener.');return;}
  if(!ready)return;
  if(msg.type==='face'){
    if(capture&&capture.id===msg.id&&performance.now()<capture.until){const c=capture;capture=null;void identify(msg.jpeg,c.arrival);}
    return;
  }
  if(msg.type!=='frame'||!Number.isInteger(msg.faceCount)||msg.faceCount<0){shutdown('Observación inválida');return;}
  const now=performance.now();lastFrame=now;
  const hand=msg.faceCount===1?handObservation(msg.hand?.landmarks,msg.hand?.gesture):null;
  const hands=msg.faceCount===1&&Array.isArray(msg.hands)&&msg.hands.length===2?msg.hands.map(h=>handObservation(h?.landmarks,h?.gesture)):null;
  for(const intent of controller.step({present:msg.faceCount>0,hand,hands},now))dispatch(intent);
});
child.on('close',(code,signal)=>{clearInterval(watchdog);faceRequest?.abort();speech?.kill();if(!closing||code!==0||signal)process.exitCode=1;safeLog('Driver local cerrado.');});
process.once('SIGINT',()=>shutdown('Detención manual',true));
process.once('SIGTERM',()=>shutdown('Detención manual',true));
