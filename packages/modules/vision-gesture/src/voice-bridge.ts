/** LEGO voice/gesture rendezvous: bounded, ephemeral, no I/O and no authorization.
 * Host must authenticate the Founder and bind the same voice session before calling.
 */
export type VisionVoiceCommand = 'stop' | 'zoom-in' | 'zoom-out';
export type VisionVoiceDecision = 'queued' | 'unavailable' | 'not-pointing' | 'busy';
export interface VisionVoiceObservation { armed: boolean; pointing: boolean; zoom: boolean }
export interface VisionVoiceEnvelope { command: VisionVoiceCommand; id: number; expiresAt: number }
const SESSION_TTL_MS = 1500;
const COMMAND_TTL_MS = 1000;
const MAX_SESSIONS = 32;
export function parseVisionVoiceCommand(text: string): VisionVoiceCommand | null {
  const clean=text.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g,'').replace(/[.!?,;:]+/g,' ').replace(/\s+/g,' ').trim();
  if (/^janus (deten|desactiva|para) (los )?gestos$/.test(clean)) return 'stop';
  if (/^janus (amplia|acerca) esto$/.test(clean)) return 'zoom-in';
  if (/^janus (reduce|aleja) esto$/.test(clean)) return 'zoom-out';
  return null;
}
export class VisionVoiceBridge {
  private entries=new Map<string,{ at:number; observation:VisionVoiceObservation; pending?:VisionVoiceEnvelope }>();
  private sequence=0;
  private prune(now:number) {
    for(const [id,e] of this.entries) if(now-e.at>SESSION_TTL_MS || now<e.at) this.entries.delete(id);
  }
  poll(session:string, observation:VisionVoiceObservation, now:number): VisionVoiceEnvelope | undefined {
    if(!/^[A-Za-z0-9_-]{1,120}$/.test(session)||!Number.isFinite(now))return undefined;
    this.prune(now);
    let entry=this.entries.get(session);
    if(!entry){
      if(this.entries.size>=MAX_SESSIONS)return undefined;
      entry={at:now,observation};this.entries.set(session,entry);
    }
    const pending=entry.pending;
    entry.at=now;entry.observation={armed:observation.armed===true,pointing:observation.pointing===true,zoom:observation.zoom===true};
    delete entry.pending;
    if(!pending||now>pending.expiresAt)return undefined;
    if(pending.command!=='stop'&&!(entry.observation.armed&&entry.observation.pointing&&entry.observation.zoom))return undefined;
    return pending;
  }
  submit(session:string,command:VisionVoiceCommand,now:number): VisionVoiceDecision {
    if(!Number.isFinite(now))return 'unavailable';
    this.prune(now);
    const entry=this.entries.get(session);
    if(!entry)return 'unavailable';
    if(command!=='stop'&&!(entry.observation.armed&&entry.observation.pointing&&entry.observation.zoom))return 'not-pointing';
    if(entry.pending&&now<=entry.pending.expiresAt&&command!=='stop')return 'busy';
    entry.pending={command,id:++this.sequence,expiresAt:now+COMMAND_TTL_MS};
    return 'queued';
  }
}
