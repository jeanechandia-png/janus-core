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
  desktop:{type:'boolean'},click:{type:'boolean'},zoom:{type:'boolean'},media:{type:'boolean'},wake:{type:'boolean'},greet:{type:'boolean'},
  'face-id':{type:'boolean'},'voice-session':{type:'string'},help:{type:'boolean'}
},strict:true});
if(opts.help){console.log('JANUS vision: --model /local/gesture_recognizer.task [--camera 0] [--desktop] [--click] [--zoom] [--media] [--wake] [--greet] [--face-id] [--voice-session id] [--python /venv/bin/python]');process.exit(0);}
if(!opts.model||!/^\d{1,2}$/.test(opts.camera))throw Error('Local model and valid camera index required');
if(opts.click&&!opts.desktop)throw Error('--click requires --desktop');
if(opts.zoom&&!opts.desktop)throw Error('--zoom requires --desktop');
if(opts.media&&!opts.desktop)throw Error('--media requires --desktop');
if(opts['voice-session']&&(!opts.desktop||!(/^[A-Za-z0-9_-]{1,120}$/).test(opts['voice-session'])))throw Error('--voice-session requires --desktop and a valid existing voice session identifier');
if((opts.wake||opts.greet)&&process.platform!=='darwin')throw Error('Wake and local spoken greeting currently require macOS');
if(opts['face-id']&&!opts.greet)throw Error('--face-id requires --greet');
const token=process.env.JANUS_VISION_SESSION_TOKEN;
const runtimeOrigin=process.env.JANUS_VISION_RUNTIME_ORIGIN||'http://127.0.0.1:8787';
const endpoint=opts['face-id']?localFaceEndpoint(runtimeOrigin):null;
const voiceEndpoint=opts['voice-session']?new URL('/api/vision/voice/poll',localFaceEndpoint(runtimeOrigin)):null;
if((endpoint||voiceEndpoint)&&!token)throw Error('Existing authenticated local Founder session required for face or voice controls');
const name=process.env.JANUS_VISION_GREETING_NAME||'';
const childEnv={...process.env};
delete childEnv.JANUS_VISION_SESSION_TOKEN;
delete childEnv.JANUS_VISION_GREETING_NAME;
const args=[fileURLToPath(new URL('../sidecars/janus_vision_camera.py',import.meta.url)),'--model',opts.model,'--camera',opts.camera];
for(const flag of ['desktop','click','zoom','media','face-id'])if(opts[flag])args.push('--'+flag);
if(voiceEndpoint)args.push('--voice');
const child=spawn(opts.python,args,{env:childEnv,stdio:['pipe','pipe','inherit']});
const controller=createVisionController({media:Boolean(opts.media)});
let closing=false,ready=false,lastFrame=performance.now(),arrival=0,capture=null,desktopAllowed=Boolean(opts.desktop),speech=null,faceRequest=null;
const faceSessionId=randomUUID();
let voiceAbort=null,lastPointing=false,lastPoll=-Infinity,voiceConnected=false;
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
  const cmd=desktopCommand(intent,{desktop:desktopAllowed,click:Boolean(opts.click),zoom:Boolean(opts.zoom),media:Boolean(opts.media)});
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
async function pollVoice(now){
  if(!voiceEndpoint||closing||!ready||voiceAbort||now-lastPoll<250)return;
  lastPoll=now;
  const abort=new AbortController();voiceAbort=abort;
  const timeout=setTimeout(()=>abort.abort(),700);
  try{
    const livePoint=()=>desktopAllowed&&controller.state().armed&&!controller.state().drag&&lastPointing&&performance.now()-lastFrame<=350;
    const response=await fetch(voiceEndpoint,{method:'POST',headers:{authorization:'Bearer '+token,'content-type':'application/json'},body:JSON.stringify({sessionId:opts['voice-session'],armed:desktopAllowed&&controller.state().armed,pointing:livePoint(),zoom:Boolean(opts.zoom)}),redirect:'error',signal:abort.signal,cache:'no-store'});
    if(!response.ok)throw Error('Voice bridge unavailable');
    const data=await response.json();
    if(data?.ok!==true)throw Error('Invalid bridge response');
    if(closing)return;
    if(!voiceConnected){voiceConnected=true;safeLog('Puente de voz local conectado; ejecución no certificada.');}
    const command=data.command;
    if(!command||!Number.isSafeInteger(command.id)||!Number.isFinite(command.expiresAt)||command.expiresAt<Date.now()||command.expiresAt>Date.now()+1000)return;
    if(command.command==='stop'){
      for(const intent of controller.disarm('voice-stop'))dispatch(intent);
      send({type:'up'});desktopAllowed=false;lastPointing=false;
      safeLog('Orden local de detener recibida; control nativo desactivado hasta reinicio manual.');
    }else if(opts.zoom&&livePoint()&&['zoom-in','zoom-out'].includes(command.command)){
      if(!send({type:'voice-zoom',direction:command.command==='zoom-in'?'in':'out'}))shutdown('Canal de control ocupado');
    }
  }catch{
    if(voiceConnected){voiceConnected=false;safeLog('Puente de voz local desconectado.');}
  }finally{clearTimeout(timeout);if(voiceAbort===abort)voiceAbort=null;}
}
function shutdown(reason,manual=false){
  if(closing)return;
  if(!manual)process.exitCode=1;
  for(const intent of controller.reset(reason)){const cmd=desktopCommand(intent,{desktop:desktopAllowed,click:Boolean(opts.click),zoom:Boolean(opts.zoom)});if(cmd)send(cmd);}
  send({type:'up'});send({type:'quit'});
  closing=true;clearInterval(watchdog);faceRequest?.abort();voiceAbort?.abort();speech?.kill();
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
  void pollVoice(now);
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
  lastPointing=Boolean(hand&&hand.gesture==='Pointing_Up'&&hand.pinch>=0.38&&!hands);
  for(const intent of controller.step({present:msg.faceCount>0,hand,hands},now))dispatch(intent);
});
child.on('close',(code,signal)=>{clearInterval(watchdog);faceRequest?.abort();voiceAbort?.abort();speech?.kill();if(!closing||code!==0||signal)process.exitCode=1;safeLog('Driver local cerrado.');});
process.once('SIGINT',()=>shutdown('Detención manual',true));
process.once('SIGTERM',()=>shutdown('Detención manual',true));
