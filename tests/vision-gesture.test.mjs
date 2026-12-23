import test from 'node:test';
import assert from 'node:assert/strict';
import {createVisionController,handObservation} from '../packages/modules/vision-gesture/src/index.js';
const frame=(gesture='Open_Palm',pinch=0.8,x=.5,y=.5)=>({present:true,hand:{gesture,pinch,x,y}});
const types=a=>a.map(x=>x.type);
function arm(c){c.step(frame(),0);return c.step(frame(),450);}
test('opt-in gesture held and arrival are non-authorizing',()=>{const c=createVisionController();assert.deepEqual(c.step(frame(),0),[]);const a=c.step(frame(),450);assert.deepEqual(types(a),['presence.arrive','control.on']);assert.ok(a.every(x=>x.authorizes===false));});
test('unarmed point cannot move or click',()=>{const c=createVisionController();assert.deepEqual(c.step(frame('Pointing_Up',.1),0),[]);assert.deepEqual(types(c.step(frame('Pointing_Up',.1),450)),['presence.arrive']);});
test('pinch drag and release with hysteresis',()=>{const c=createVisionController();arm(c);c.step(frame('Pointing_Up',.1),500);assert.deepEqual(types(c.step(frame('Pointing_Up',.1),950)),['pointer.move','pointer.down']);assert.deepEqual(types(c.step(frame('None',.3),1000)),['pointer.move']);assert.deepEqual(types(c.step(frame('None',.5),1050)),['pointer.up']);});
test('fist, loss, and stale frames release drag',()=>{for(const end of ['fist','loss','stale']){const c=createVisionController();arm(c);c.step(frame('Pointing_Up',.1),500);c.step(frame('Pointing_Up',.1),950);const a=end==='fist'?c.step(frame('Closed_Fist'),1000):end==='loss'?c.step({present:false},1000):c.step(frame(),1600);assert.ok(types(a).includes('pointer.up'));assert.ok(types(a).includes('control.off'));assert.equal(c.state().armed,false);}});
test('absence is debounced and return generates a new arrival',()=>{const c=createVisionController();arm(c);c.step({present:false},600);c.step({present:false},1100);assert.ok(types(c.step({present:false},1650)).includes('presence.leave'));c.step(frame(),1700);assert.ok(types(c.step(frame(),2150)).includes('presence.arrive'));});
test('scroll is throttled and bounded to directions',()=>{const c=createVisionController();arm(c);assert.deepEqual(types(c.step(frame('Open_Palm',.8,.5,.7),500)),['scroll']);assert.deepEqual(c.step(frame('Open_Palm',.8,.5,.9),550),[]);assert.equal(c.step(frame('Open_Palm',.8,.5,.9),700)[0].direction,'down');});
test('invalid input, stale timestamps and reset fail closed',()=>{const c=createVisionController();arm(c);assert.ok(types(c.step(frame(),100)).includes('control.off'));assert.equal(c.state().armed,false);assert.equal(handObservation([], 'Open_Palm'),null);assert.throws(()=>createVisionController({pinchStart:.5,pinchEnd:.2}));assert.deepEqual(c.reset(),[]);});
test('landmark mapping mirrors horizontal coordinate and scales pinch',()=>{const a=Array.from({length:21},()=>({x:.5,y:.5}));a[0]={x:.5,y:.8};a[9]={x:.5,y:.5};a[8]={x:.2,y:.4};a[4]={x:.23,y:.4};const h=handObservation(a,'Pointing_Up');assert.equal(h.x,.8);assert.ok(Math.abs(h.pinch-.1)<1e-8);});

test('pinch continues when recognizer transitions to None after pointing',()=>{const c=createVisionController();arm(c);c.step(frame('Pointing_Up'),500);c.step(frame('None',.1),600);assert.ok(types(c.step(frame('None',.1),1050)).includes('pointer.down'));assert.ok(types(c.step({present:true,hand:null},1100)).includes('pointer.up'));});
test('incomplete landmarks are rejected rather than crashing',()=>{assert.equal(handObservation(new Array(21),'Pointing_Up'),null);});

const two=(left=.3,right=.7,gesture='Open_Palm')=>({present:true,hands:[{gesture,x:left,y:.5,pinch:.8},{gesture,x:right,y:.5,pinch:.8}]});
test('two-hand zoom requires single-hand arming, dwell and distance change',()=>{const c=createVisionController();c.step(two(),0);assert.deepEqual(types(c.step(two(.2,.8),450)),['presence.arrive']);assert.equal(c.state().armed,false);c.reset();arm(c);assert.deepEqual(c.step(two(),500),[]);assert.deepEqual(c.step(two(.2,.8),800),[]);assert.deepEqual(c.step(two(.2,.8),950),[{type:'zoom',direction:'in',authorizes:false}]);assert.deepEqual(c.step(two(.3,.7),1000),[]);assert.deepEqual(c.step(two(.3,.7),1300),[{type:'zoom',direction:'out',authorizes:false}]);});
test('two hands release an existing drag, and fist disarms',()=>{const c=createVisionController();arm(c);c.step(frame('Pointing_Up',.1),500);c.step(frame('Pointing_Up',.1),950);assert.ok(types(c.step(two(),1000)).includes('pointer.up'));assert.ok(types(c.step(two(.3,.7,'Closed_Fist'),1050)).includes('control.off'));assert.equal(c.state().armed,false);});

test('voice disarm releases control but keeps the present user',()=>{const c=createVisionController();arm(c);assert.equal(c.state().present,true);assert.ok(types(c.disarm('voice-stop')).includes('control.off'));assert.equal(c.state().armed,false);assert.equal(c.state().present,true);});

// Multimedia (orden del Founder, 23-12-2026): opcional, nunca autoriza y no cambia lo anterior.
test('media gestures are opt-in and need the control armed',()=>{
  const off=createVisionController();arm(off);off.step(frame('Victory'),500);assert.deepEqual(off.step(frame('Victory'),1000),[]);
  const cold=createVisionController({media:true});cold.step(frame('Victory'),0);assert.ok(!types(cold.step(frame('Victory'),600)).includes('media.toggle'));
});
test('victory toggles once per hold, thumbs repeat volume',()=>{
  const c=createVisionController({media:true});arm(c);
  c.step(frame('Victory'),500);const t=c.step(frame('Victory'),960);assert.deepEqual(t,[{type:'media.toggle',authorizes:false}]);
  assert.deepEqual(c.step(frame('Victory'),1400),[]);
  c.step(frame('Thumb_Up'),1450);assert.deepEqual(types(c.step(frame('Thumb_Up'),1910)),['media.volume']);
  assert.deepEqual(c.step(frame('Thumb_Up'),2000),[]);assert.equal(c.step(frame('Thumb_Up'),2320)[0].direction,'up');
  c.step(frame('Thumb_Down'),2400);assert.equal(c.step(frame('Thumb_Down'),2860)[0].direction,'down');
});
test('fast sideways palm is next/previous, vertical stays scroll',()=>{
  const c=createVisionController({media:true});arm(c);
  c.step(frame('Open_Palm',.8,.3,.5),500);assert.deepEqual(types(c.step(frame('Open_Palm',.8,.6,.52),700)),['media.next']);
  assert.deepEqual(c.step(frame('Open_Palm',.8,.3,.5),900),[]);
  c.step(frame('Open_Palm',.8,.7,.5),1400);c.step(frame('Open_Palm',.8,.7,.5),1600);assert.deepEqual(types(c.step(frame('Open_Palm',.8,.4,.5),1800)),['media.previous']);
  const v=createVisionController({media:true});arm(v);assert.deepEqual(types(v.step(frame('Open_Palm',.8,.5,.7),500)),['scroll']);
});
test('fist stops playback and disarms',()=>{
  const c=createVisionController({media:true});arm(c);const out=types(c.step(frame('Closed_Fist'),500));
  assert.deepEqual(out,['media.stop','control.off']);assert.equal(c.state().armed,false);
});
