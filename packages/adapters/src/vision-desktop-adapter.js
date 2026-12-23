// Thin host boundary: vision intents cannot authorize JANUS actions or arbitrary commands.
// Teclas multimedia estándar del sistema (las que entiende PyAutoGUI). Lista cerrada.
const MEDIA_KEYS=Object.freeze({'media.toggle':'playpause','media.stop':'stop','media.next':'nexttrack','media.previous':'prevtrack'});
export function desktopCommand(intent,{desktop=false,click=false,zoom=false,media=false}={}){
  if(!desktop || intent?.authorizes!==false)return null;
  switch(intent.type){
    case 'pointer.move':
      if(![intent.x,intent.y].every(n=>Number.isFinite(n)&&n>=0&&n<=1))return null;
      return {type:'move',x:intent.x,y:intent.y};
    case 'pointer.down':return click?{type:'down'}:null;
    case 'pointer.up':return click?{type:'up'}:null;
    case 'scroll':return ['up','down'].includes(intent.direction)?{type:'scroll',direction:intent.direction}:null;
    case 'zoom':return zoom&&['in','out'].includes(intent.direction)?{type:'zoom',direction:intent.direction}:null;
    case 'media.toggle':case 'media.stop':case 'media.next':case 'media.previous':return media?{type:'media',key:MEDIA_KEYS[intent.type]}:null;
    case 'media.volume':return media&&['up','down'].includes(intent.direction)?{type:'media',key:intent.direction==='up'?'volumeup':'volumedown'}:null;
    default:return null;
  }
}
export function localFaceEndpoint(origin){
  const u=new URL(origin);
  if(u.protocol!=='http:'&&u.protocol!=='https:')throw Error('Local HTTP(S) required');
  if(!['127.0.0.1','[::1]','localhost'].includes(u.hostname)||u.username||u.password||u.pathname!=='/'||u.search||u.hash)throw Error('Face identity must remain on the same host');
  return new URL('/api/identity/face',u);
}
export function greetingFor(response,displayName=''){
  const name=typeof displayName==='string'?displayName.trim().slice(0,60):'';
  return response?.ok===true&&response.authorizes===false&&response.hint?.decision==='match'&&response.hint?.profile==='owner'&&response.hint?.assurance==='convenience'&&name
    ? 'Hola, '+name+'. JANUS está activo.'
    : 'Hola. JANUS está activo.';
}
