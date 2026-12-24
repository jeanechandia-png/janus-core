/**
 * Conversación en directo con Janus: encuentra en la cuenta de voz del dueño el agente que ya existe y le pone tope diario.
 * Ni el identificador del agente ni la clave se guardan aquí: el agente se busca por su nombre con la clave de esta tablet.
 */
const API = 'https://api.elevenlabs.io';
export const LIVE_AGENT_NAME = 'Janus · conversación de Jean';
const FRESH_MS = 6 * 60 * 60_000;

export interface LiveVoiceOptions {
  key: () => Promise<string | null | undefined>;
  /** Voz del perfil elegido, tal como la conoce el proveedor. */
  voice: (profile: string) => string | undefined;
  today: () => string;
  used: (day: string) => number;
  /** Apunta segundos hablados sin pasar del tope; false cuando ya no caben. */
  spend: (day: string, seconds: number, limit: number) => boolean;
  dailySeconds: number;
  agentName?: string;
  request?: typeof fetch;
  now?: () => number;
}
export class LiveVoiceError extends Error { constructor(readonly code: 'no_key' | 'no_permission' | 'no_agent' | 'offline' | 'daily_limit', message: string) { super(message); } }

/** Lo que la pantalla cuenta cuando no puede conversar, en palabras para el registro de la tablet. */
const NOTES: Record<string, string> = {
  denied: 'el micrófono está bloqueado para Janus.', mic: 'no se pudo abrir el micrófono.', mic_lost: 'el micrófono se cerró; puede tenerlo otra app.', mic_silent: 'el micrófono está abierto pero no llega sonido.',
  unheard: 'se abrió la charla y no se oyó ninguna voz.', needs_touch: 'falta un toque para poder sonar.', unsupported: 'este navegador no puede conversar en directo.', offline: 'sin conexión.', cut: 'la charla se cortó.', refused: 'el servicio de voz no la aceptó.',
};
export const liveVoiceNote = (why: string): string => NOTES[why] ?? why;

export class LiveVoiceRuntime {
  private found: { agentId: string; at: number; key: string } | null = null;
  constructor(private readonly options: LiveVoiceOptions) {}

  private async agent(): Promise<string> {
    const key = await this.options.key(), now = (this.options.now ?? Date.now)();
    if (!key) throw new LiveVoiceError('no_key', 'Falta la clave de las voces en esta tablet.');
    if (this.found && this.found.key === key && now - this.found.at < FRESH_MS) return this.found.agentId;
    const name = this.options.agentName ?? LIVE_AGENT_NAME;
    let response: Response;
    try { response = await (this.options.request ?? fetch)(`${API}/v1/convai/agents?page_size=100&search=Janus`, { headers: { 'xi-api-key': key }, signal: AbortSignal.timeout(8000) }); }
    catch { throw new LiveVoiceError('offline', 'Ahora no hay Internet para conversar.'); }
    if (response.status === 401 || response.status === 403) throw new LiveVoiceError('no_permission', 'La clave de las voces no tiene permiso para conversar.');
    if (!response.ok) throw new LiveVoiceError('offline', 'El servicio de voz no responde ahora.');
    const body = await response.json().catch(() => null) as { agents?: Array<{ agent_id?: unknown; name?: unknown }> } | null;
    const match = body?.agents?.find((item) => item.name === name && typeof item.agent_id === 'string' && /^[A-Za-z0-9_-]{8,80}$/.test(item.agent_id));
    if (!match) throw new LiveVoiceError('no_agent', 'No encuentro la conversación de Janus en tu cuenta de voz.');
    this.found = { agentId: match.agent_id as string, at: now, key };
    return this.found.agentId;
  }
  left(): number { return Math.max(0, this.options.dailySeconds - this.options.used(this.options.today())); }
  /** Lo que la pantalla necesita para conversar. `text`: solo escrito, no gasta minutos de voz. */
  async open(profile: string, text: boolean): Promise<{ url: string; voiceId?: string; secondsLeft: number }> {
    const secondsLeft = this.left();
    if (!text && secondsLeft <= 0) throw new LiveVoiceError('daily_limit', 'Por hoy se acabaron los minutos de conversación por voz. Escríbeme y te contesto igual.');
    const agentId = await this.agent(), voiceId = this.options.voice(profile);
    return { url: `wss://api.elevenlabs.io/v1/convai/conversation?agent_id=${encodeURIComponent(agentId)}`, ...(voiceId ? { voiceId } : {}), secondsLeft };
  }
  /** La pantalla lo llama cada pocos segundos mientras habla. */
  tick(seconds: unknown): { secondsLeft: number } {
    if (typeof seconds !== 'number' || !Number.isFinite(seconds) || seconds < 1 || seconds > 120) throw new Error('Duración no válida.');
    const whole = Math.round(seconds), left = this.left();
    if (!this.options.spend(this.options.today(), Math.min(whole, Math.max(1, left)), this.options.dailySeconds)) return { secondsLeft: 0 };
    return { secondsLeft: this.left() };
  }
}
