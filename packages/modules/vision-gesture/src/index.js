// JANUS LEGO: pure vision observations -> bounded, non-authorizing intents.
// No camera, biometric storage, IO, permissions or OS dependencies in this module.
export const DEFAULTS = Object.freeze({holdMs:450, absenceMs:1200, staleMs:600, scrollMs:180, deadzone:0.035, pinchStart:0.22, pinchEnd:0.38, zoomDelta:0.09, zoomMs:350, pinchHoldMs:450, pinchGraceMs:900, scrollZone:0.12, swipeDelta:0.22, swipeMs:450, swipeCooldownMs:800, volumeMs:400});
const clamp = n => Math.max(0, Math.min(1,n));
const point = p => p && Number.isFinite(p.x) && Number.isFinite(p.y) && p.x>=0 && p.x<=1 && p.y>=0 && p.y<=1;
const distance = (a,b) => Math.hypot(a.x-b.x,a.y-b.y);
export function handObservation(landmarks, gesture) {
  if (!Array.isArray(landmarks) || landmarks.length!==21 || !Array.from(landmarks).every(point)) return null;
  const scale=distance(landmarks[0],landmarks[9]);
  if(scale<0.015) return null;
  return {gesture:typeof gesture==='string'?gesture:'None',x:1-landmarks[8].x,y:landmarks[8].y,pinch:distance(landmarks[4],landmarks[8])/scale};
}
export function createVisionController(options={}) {
  // Quien solo ajusta holdMs conserva el mismo tiempo para la pinza. scrollHold: la palma desplaza mientras siga apartada de su punto de partida.
  const cfg={...DEFAULTS,...(options.holdMs===undefined?{}:{pinchHoldMs:options.holdMs}),...options},scrollHold=options.scrollHold===true,media=options.media===true;
  for(const key of Object.keys(DEFAULTS)) if(!Number.isFinite(cfg[key])||cfg[key]<=0) throw new Error('Invalid vision option: '+key);
  if(cfg.pinchStart>=cfg.pinchEnd || cfg.deadzone>=0.5 || cfg.zoomDelta>=1) throw new Error('Invalid gesture thresholds');
  let armed=false,drag=false,gesture='',since=0,last=-Infinity,lastHand=-Infinity,lastSeen=-Infinity,seenSince=null,present=false,lastScroll=-Infinity,anchor=null,pointing=false,pointedAt=-Infinity,pinchSince=null,twoAnchor=null,twoSince=null,lastZoom=-Infinity,trail=[],lastSwipe=-Infinity,toggled=false,lastVolume=-Infinity;
  const intent=(type,details={})=>({type,...details,authorizes:false});
  function stop(out,reason) {
    if(drag) out.push(intent('pointer.up'));
    if(armed) out.push(intent('control.off',{reason}));
    drag=false;armed=false;gesture='';anchor=null;pointing=false;pinchSince=null;twoAnchor=null;twoSince=null;trail=[];toggled=false;
  }
  function reset(reason='manual') {
    const out=[];stop(out,reason);last=-Infinity;lastHand=-Infinity;lastSeen=-Infinity;seenSince=null;present=false;lastScroll=-Infinity;lastZoom=-Infinity;return out;
  }
  function step(frame,now) {
    const out=[];
    if(!Number.isFinite(now)||now<last) {stop(out,'invalid-time');return out;}
    if(now-last>cfg.staleMs) stop(out,'stale-frame');
    last=now;
    if(frame?.present===true){
      lastSeen=now;
      if(seenSince===null)seenSince=now;
      if(!present && now-seenSince>=cfg.holdMs){present=true;out.push(intent('presence.arrive'));}
    } else {
      seenSince=null;
      if(present && now-lastSeen>=cfg.absenceMs){present=false;out.push(intent('presence.leave'));stop(out,'absence');}
    }
    const hands=frame?.hands;
    const validHand=h=>point(h)&&Number.isFinite(h.pinch)&&h.pinch>=0;
    if(frame?.present===true && Array.isArray(hands) && hands.length===2){
      if(drag){out.push(intent('pointer.up'));drag=false;}
      gesture='';anchor=null;pointing=false;pinchSince=null;
      if(!hands.every(validHand)||hands.some(h=>h.gesture==='Closed_Fist')){
        stop(out,'two-hand-stop');return out;
      }
      lastHand=now;
      // Both palms must be deliberate. Two-hand gestures never arm the controller.
      if(!armed||!hands.every(h=>h.gesture==='Open_Palm')){
        twoAnchor=null;twoSince=null;return out;
      }
      const span=distance(hands[0],hands[1]);
      if(span<0.08){twoAnchor=null;twoSince=null;return out;}
      if(twoSince===null){twoSince=now;twoAnchor=span;return out;}
      if(now-twoSince>=cfg.holdMs && now-lastZoom>=cfg.zoomMs && Math.abs(span-twoAnchor)>=cfg.zoomDelta){
        out.push(intent('zoom',{direction:span>twoAnchor?'in':'out'}));lastZoom=now;twoAnchor=span;
      }
      return out;
    }
    twoAnchor=null;twoSince=null;
    const h=frame?.hand;
    if(!h || !point(h) || !Number.isFinite(h.pinch) || h.pinch<0 || frame?.present!==true){
      if(drag){out.push(intent('pointer.up'));drag=false;}
      if(now-lastHand>=cfg.staleMs || frame?.present!==true)stop(out,'tracking-lost');
      gesture='';anchor=null;pointing=false;pinchSince=null;return out;
    }
    lastHand=now;
    // Multimedia (opcional, `media:true`): el puño con el control activo además detiene la reproducción.
    if(h.gesture==='Closed_Fist'){if(media&&armed)out.push(intent('media.stop'));stop(out,'fist');return out;}
    if(h.gesture!==gesture){gesture=h.gesture;since=now;anchor={x:h.x,y:h.y};toggled=false;if(gesture!=='Open_Palm')trail=[];}
    if(media&&armed&&!drag){
      // ✌ mantenido = reproducir/pausar (una vez por gesto). 👍/👎 mantenidos = volumen, repetido mientras se sostengan.
      if(gesture==='Victory'){if(!toggled&&now-since>=cfg.holdMs){toggled=true;out.push(intent('media.toggle'));}pointing=false;pinchSince=null;return out;}
      if(gesture==='Thumb_Up'||gesture==='Thumb_Down'){
        if(now-since>=cfg.holdMs&&now-lastVolume>=cfg.volumeMs){out.push(intent('media.volume',{direction:gesture==='Thumb_Up'?'up':'down'}));lastVolume=now;}
        pointing=false;pinchSince=null;return out;
      }
      // Palma que barre de lado, rápida = siguiente/anterior. Lo vertical sigue siendo desplazamiento.
      if(gesture==='Open_Palm'){
        trail.push({x:h.x,y:h.y,t:now});
        while(trail.length&&now-trail[0].t>cfg.swipeMs)trail.shift();
        const first=trail[0],dx=h.x-first.x,dy=h.y-first.y;
        if(now-lastSwipe>=cfg.swipeCooldownMs&&Math.abs(dx)>=cfg.swipeDelta&&Math.abs(dx)>2*Math.abs(dy)){
          out.push(intent(dx>0?'media.next':'media.previous'));lastSwipe=now;trail=[];anchor={x:h.x,y:h.y};lastScroll=now;return out;
        }
      }
    }
    if(!armed){
      if(gesture==='Open_Palm' && now-since>=cfg.holdMs){armed=true;out.push(intent('control.on'));}
      return out;
    }
    if(drag){
      if(h.pinch>=cfg.pinchEnd){out.push(intent('pointer.up'));drag=false;pinchSince=null;}
      else {out.push(intent('pointer.move',{x:clamp(h.x),y:clamp(h.y)}));return out;}
    }
    if(gesture==='Pointing_Up'){pointing=true;pointedAt=now;}
    // Al cerrar la pinza la mano pasa por posturas sin nombre: la intención de señalar se conserva un instante.
    const closing=pointing && now-pointedAt<=cfg.pinchGraceMs;
    if(gesture==='Open_Palm' && h.pinch>cfg.pinchStart && !(closing && now-since<250)){pointing=false;pinchSince=null;}
    if(pointing && (gesture==='Pointing_Up' || h.pinch<=cfg.pinchStart)){
      out.push(intent('pointer.move',{x:clamp(h.x),y:clamp(h.y)}));
      if(h.pinch<=cfg.pinchStart){
        if(pinchSince===null)pinchSince=now;
        if(now-pinchSince>=cfg.pinchHoldMs){drag=true;out.push(intent('pointer.down'));}
      } else pinchSince=null;
    } else if(gesture==='Open_Palm' && anchor && now-lastScroll>=cfg.scrollMs){
      const dy=h.y-anchor.y;
      if(scrollHold){
        if(Math.abs(dy)>=cfg.scrollZone){out.push(intent('scroll',{direction:dy>0?'down':'up',speed:clamp((Math.abs(dy)-cfg.scrollZone)/0.3)}));lastScroll=now;}
      } else if(Math.abs(dy)>=cfg.deadzone){out.push(intent('scroll',{direction:dy>0?'down':'up'}));lastScroll=now;anchor={x:h.x,y:h.y};}
    } else if(gesture!=='Pointing_Up'){pinchSince=null;if(!closing)pointing=false;}
    return out;
  }
  return {step,reset,disarm:(reason='manual')=>{const out=[];stop(out,reason);return out;},state:()=>({armed,drag,present})};
}
