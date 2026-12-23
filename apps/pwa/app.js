import { mountAppInstall } from './app-install.js';
import { mountGlowEmblem } from './glow-emblem.js';
import { authHeaders, autoEntryAllowed, createDeviceKey, devicePublicKeyPem, forgetSession, loadDeviceKey, sessionToken, signIn, signOut } from './founder-session.js';
import { approvalDecisionHeaders } from './founder-face.js';
import { PcmTtsPlayer } from './pcm-tts-player.js';
import { mountAssistantVoiceControls, selectedAssistantVoice } from './assistant-voice.js';
import { mountAttachMenu } from './attach.js';
import { proposalFromEvent, reviewKnowledgeProposal } from './knowledge-review.js';
import { mountLanguageButtons, uiLabel } from './language-buttons.js';
import { createApprovedStage, createApprovedAssetControls, initApprovedPresence, openApprovedStageDialog } from './approved-presence.js';
import { configureCharacterSync, createCharacterLibraryPanel } from './character-sync.js';
import { registerWithAutoUpdate } from './pwa-update.js';

// Founder-only private cases. No case identifiers, mail addresses or sensitive text in the public bundle.
// Never render this area for anonymous or expired sessions. The Core is the only authority.
const privateCasesSection = document.querySelector('#founderPrivateCases');
const privateCasesStatus = document.querySelector('#privateCasesStatus');
const privateCasesList = document.querySelector('#privateCasesList');
async function refreshFounderPrivateCases() {
  if (!privateCasesSection || !privateCasesStatus || !privateCasesList) return;
  privateCasesSection.hidden = true;
  privateCasesList.replaceChildren();
  if (!sessionToken()) return;
  privateCasesSection.hidden = false;
  privateCasesStatus.textContent = 'Consultando casos privados en Janus Core…';
  try {
    const response = await fetch('/api/founder/private-cases', {
      headers: authHeaders(), cache: 'no-store', credentials: 'same-origin'
    });
    if (!sessionToken() || response.status === 401 || response.status === 403) {
      privateCasesSection.hidden = true;
      return;
    }
    if (!response.ok) throw new Error('private-cases-not-ready');
    const payload = await response.json();
    if (!Array.isArray(payload.cases)) throw new Error('invalid-private-cases-response');
    privateCasesStatus.textContent = payload.cases.length ? 'Casos privados verificados por Core' : 'No hay casos privados registrados en Core.';
    for (const item of payload.cases) {
      if (!sessionToken()) { privateCasesSection.hidden = true; privateCasesList.replaceChildren(); return; }
      const entry = document.createElement('article');
      entry.className = 'event-card';
      const heading = document.createElement('strong');
      heading.textContent = String(item.title || 'Caso privado');
      const detail = document.createElement('p');
      detail.textContent = String(item.status || 'Sin estado verificado');
      entry.append(heading, detail);
      privateCasesList.append(entry);
    }
  } catch {
    privateCasesStatus.textContent = 'Integración de casos privados pendiente: Core aún no confirma el servicio.';
  }
}
void refreshFounderPrivateCases();
setInterval(() => { if (document.visibilityState === 'visible') void refreshFounderPrivateCases(); }, 60_000);

const activity = document.querySelector('#activity');
const template = document.querySelector('#eventTemplate');
const connection = document.querySelector('#connection');
const capabilityList = document.querySelector('#capabilityList');
const voiceButton = document.querySelector('#voiceButton');
const presenceState = document.querySelector('#presenceState');
// No sustituye la entrada de voz ni el dashboard existente.
const approvedPresence = document.createElement('div');
approvedPresence.className = 'janus-founder-presence';
approvedPresence.append(createApprovedStage('nexo-masculino'));
document.querySelector('section.presence')?.prepend(approvedPresence);
configureCharacterSync({ audience: 'founder', headers: authHeaders });
void initApprovedPresence();
const transcript = document.querySelector('#transcript');
const command = document.querySelector('#command');
const sendButton = document.querySelector('#sendButton');
const pauseButton = document.querySelector('#pauseButton');
const stopButton = document.querySelector('#stopButton');
const clearButton = document.querySelector('#clearButton');

// Botón «+»: archivos, foto, escáner QR/códigos y documentos. Solo para Janus (sesión de Founder); lo adjunto son datos, no órdenes.
const attach = mountAttachMenu({
  host: document.querySelector('#attachHost'),
  profile: 'founder-admin',
  uploadUrl: '/api/attachments',
  headers: () => authHeaders(),
});

const storedVoiceSessionId = localStorage.getItem('janus.voiceSessionId');
const voiceSessionId = storedVoiceSessionId || `iphone_${crypto.randomUUID()}`;
if (!storedVoiceSessionId) localStorage.setItem('janus.voiceSessionId', voiceSessionId);

const PCM_MIME_TYPE = 'audio/pcm;rate=16000;channels=1;format=s16le';
addEventListener('janus:knowledge-applied', (event) => {
  setPresence('Cambio guardado', `Conocimiento actualizado a la revisión ${event.detail.revision}.`);
});
const VAD_START_RMS = 0.025;
const VAD_END_RMS = 0.012;
const VAD_START_FRAMES = 2;
const VAD_END_FRAMES = 25;
const ttsPlayer = new PcmTtsPlayer();

let currentRunId = null;
let currentRunActive = false;
let paused = false;
let listening = false;
let recognition = null;
let recognitionConfigured = false;
let events = null;
let voiceMode = 'pending';
let voiceSocket = null;
let audioContext = null;
let mediaStream = null;
let captureSource = null;
let captureNode = null;
let muteNode = null;
let pcmStarting = false;
let speechActive = false;
let speechFrames = 0;
let silenceFrames = 0;
let ttsActive = false;
let pendingTtsAudioMeta = [];

function setConnection(online) {
  connection.classList.toggle('online', online);
  connection.classList.toggle('offline', !online);
  connection.lastChild.textContent = online ? ' conectado' : ' desconectado';
}

const interpretationNotice = document.querySelector('#interpretationNotice');
const interpretationText = document.querySelector('#interpretationText');
const interpretationAccept = document.querySelector('#interpretationAccept');
let pendingSuggestedText = '';
document.querySelector('#interpretationClose')?.addEventListener('click', () => {
  interpretationNotice.hidden = true;
  pendingSuggestedText = '';
});
interpretationAccept?.addEventListener('click', () => {
  if (!pendingSuggestedText) return;
  // Human confirmation: resend the corrected wording as a new, fully governed command.
  const corrected = pendingSuggestedText;
  pendingSuggestedText = '';
  interpretationNotice.hidden = true;
  void submit(corrected);
});

/**
 * Shows what Janus understood when the dictation/transcription looked wrong.
 * It has its own persistent region so run progress never overwrites a question.
 */
function showInterpretation(interpretation) {
  if (!interpretationNotice || !interpretationText) return;
  if (!interpretation || !Array.isArray(interpretation.corrections) || interpretation.corrections.length === 0) {
    interpretationNotice.hidden = true;
    return;
  }
  const applied = interpretation.corrections
    .filter((correction) => correction.applied)
    .map((correction) => `«${correction.original}» → «${correction.canonical}»`);
  const parts = [];
  if (applied.length > 0) parts.push(`Interpreté ${applied.join(', ')}.`);
  if (interpretation.needsConfirmation && interpretation.confirmationPrompt) parts.push(interpretation.confirmationPrompt);
  if (parts.length === 0) return;
  interpretationText.textContent = parts.join(' ');
  pendingSuggestedText = interpretation.needsConfirmation && typeof interpretation.suggestedText === 'string'
    && interpretation.suggestedText !== interpretation.originalText
    ? interpretation.suggestedText
    : '';
  if (interpretationAccept) interpretationAccept.hidden = !pendingSuggestedText;
  interpretationNotice.classList.toggle('needs-confirmation', Boolean(interpretation.needsConfirmation));
  interpretationNotice.hidden = false;
}

function setPresence(state, text) {
  presenceState.textContent = state;
  if (text) transcript.textContent = text;
  voiceButton.classList.toggle('working', ['Trabajando', 'Ejecutando', 'Procesando'].includes(state));
}

function detailFrom(event) {
  const payload = event.payload ?? {};
  if (typeof payload.preview === 'string') return payload.preview;
  if (typeof payload.error === 'string') return payload.error;
  if (typeof payload.percent === 'number') return `Progreso: ${payload.percent}%`;
  if (typeof payload.tool === 'string') return `Herramienta: ${payload.tool}`;
  if (typeof payload.goal === 'string') return payload.goal;
  return '';
}

function eventState(type) {
  if (type.includes('failed')) return 'error';
  if (type.includes('blocked') || type.includes('approval')) return 'alert';
  if (type.includes('completed') || type === 'artifact.updated') return 'done';
  if (type.includes('cancelled')) return 'alert';
  return 'active';
}

function setRunControls(active) {
  currentRunActive = active;
  pauseButton.disabled = !active;
  stopButton.disabled = !active;
  if (!active) {
    paused = false;
    pauseButton.textContent = 'Pausar';
  }
}

function renderEvent(event) {
  if (currentRunId && event.runId !== currentRunId) return;
  const proposalId = proposalFromEvent(event);
  if (proposalId) void reviewKnowledgeProposal(proposalId).catch((error) => setPresence('Revisión pendiente', error.message));
  if (activity.classList.contains('empty')) {
    activity.classList.remove('empty');
    activity.innerHTML = '';
  }

  const detail = detailFrom(event);
  const node = template.content.firstElementChild.cloneNode(true);
  node.dataset.state = eventState(event.type);
  node.querySelector('.event-source').textContent = `${event.source} · ${event.type}`;
  node.querySelector('.event-time').textContent = new Date(event.at).toLocaleTimeString([], {
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
  });
  node.querySelector('.event-summary').textContent = event.summary;
  node.querySelector('.event-detail').textContent = detail;
  activity.append(node);
  node.scrollIntoView({ behavior: 'smooth', block: 'nearest' });

  if (event.type === 'run.heard') setPresence('Escuchado', 'Te escuché. Empiezo ahora.');
  if (event.type === 'run.started' || event.type === 'run.step.started') setPresence('Trabajando', event.summary);
  if (event.type === 'tool.progress') setPresence('Procesando', event.summary);
  if (event.type === 'run.paused') {
    paused = true;
    pauseButton.textContent = 'Continuar';
    setPresence('Pausado', 'La ejecución está detenida, pero la sesión sigue viva.');
  }
  if (event.type === 'run.resumed') {
    paused = false;
    pauseButton.textContent = 'Pausar';
    setPresence('Trabajando', 'Continuando desde el punto anterior.');
  }
  if (event.type === 'run.completed') {
    setPresence('Terminado', 'Objetivo completado.');
    setRunControls(false);
  }
  if (event.type === 'run.cancelled') {
    setPresence('Detenido', 'Ejecución detenida por tu orden.');
    setRunControls(false);
  }
  if (event.type === 'run.failed' || event.type === 'run.blocked') {
    setPresence('Necesita atención', detail || event.summary);
    setRunControls(false);
    void checkHealth();
  }
}

function connectEvents(runId) {
  events?.close();
  const query = runId ? `?runId=${encodeURIComponent(runId)}` : '';
  events = new EventSource(`/api/events${query}`);
  events.onopen = () => setConnection(true);
  events.onerror = () => setConnection(false);
  events.onmessage = (message) => {
    try {
      renderEvent(JSON.parse(message.data));
    } catch (error) {
      console.error('invalid event', error);
    }
  };
}

function renderCapabilities(capabilities) {
  capabilityList.innerHTML = '';
  if (!Array.isArray(capabilities) || capabilities.length === 0) {
    capabilityList.textContent = 'No hay herramientas registradas.';
    capabilityList.classList.add('capability-empty');
    return;
  }

  capabilityList.classList.remove('capability-empty');
  const grouped = new Map();
  for (const item of capabilities) {
    if (!item || typeof item.tool !== 'string' || typeof item.action !== 'string') continue;
    const group = grouped.get(item.tool) ?? { tool: item.tool, actions: [], states: [], reasons: [] };
    group.actions.push(item.action);
    group.states.push(item.state);
    if (typeof item.reason === 'string' && item.reason.trim()) group.reasons.push(item.reason.trim());
    grouped.set(item.tool, group);
  }

  for (const group of grouped.values()) {
    const state = aggregateCapabilityState(group.states);
    const row = document.createElement('div');
    row.className = 'capability-row';
    row.dataset.state = state;

    const copy = document.createElement('div');
    const name = document.createElement('div');
    name.className = 'capability-name';
    name.textContent = capabilityToolName(group.tool);
    const detail = document.createElement('div');
    detail.className = 'capability-detail';
    detail.textContent = group.reasons[0] ?? `${group.actions.length} acción${group.actions.length === 1 ? '' : 'es'} registrada${group.actions.length === 1 ? '' : 's'}`;
    copy.append(name, detail);

    const badge = document.createElement('div');
    badge.className = 'capability-badge';
    badge.textContent = capabilityStateLabel(state);
    row.append(copy, badge);
    capabilityList.append(row);
  }
}

function aggregateCapabilityState(states) {
  const priority = ['disabled', 'needs_auth', 'unavailable', 'available'];
  return priority.find((state) => states.includes(state)) ?? 'unavailable';
}

function capabilityToolName(tool) {
  if (tool === 'google-workspace') return 'Google Workspace';
  if (tool === 'github') return 'GitHub';
  return tool;
}

function capabilityStateLabel(state) {
  if (state === 'available') return 'Disponible';
  if (state === 'needs_auth') return 'Autorizar';
  if (state === 'disabled') return 'Desactivado';
  return 'No disponible';
}

function supportsPcmStreaming() {
  const AudioContextClass = window.AudioContext || window.webkitAudioContext;
  return Boolean(
    window.WebSocket
    && navigator.mediaDevices?.getUserMedia
    && AudioContextClass
    && window.AudioWorkletNode,
  );
}

function configureVoiceMode(health) {
  const streamingState = health?.voice?.streaming?.state;
  if (streamingState === 'available' && supportsPcmStreaming()) {
    voiceMode = 'pcm-stream';
    voiceButton.disabled = false;
    if (!listening) {
      setPresence('Listo', 'Voz PCM streaming lista. Toca el núcleo y habla con Janus.');
    }
    return;
  }

  if (!recognitionConfigured) configureSpeechRecognition();
  if (voiceMode === 'pending') voiceMode = recognition ? 'browser-fallback' : 'text-only';
}

async function checkHealth() {
  try {
    const response = await fetch('/health', { cache: 'no-store' });
    setConnection(response.ok);
    if (!response.ok) throw new Error('Core no disponible');
    const health = await response.json();
    renderCapabilities(health.capabilities);
    configureVoiceMode(health);
    return health;
  } catch {
    setConnection(false);
    renderCapabilities([]);
    if (!recognitionConfigured) configureSpeechRecognition();
    return null;
  }
}

function activateRun(runId) {
  currentRunId = runId;
  paused = false;
  setRunControls(true);
  connectEvents(runId);
}

const effortSelect = document.querySelector('#effortSelect');
const effortHint = document.querySelector('#effortHint');
const EFFORT_LABELS = { eco: 'ECO', normal: 'NORMAL', profundo: 'PROFUNDO', maximo: 'MÁXIMO' };
const RISK_LABELS = { none: 'ninguno', low: 'bajo', medium: 'medio', high: 'alto', critical: 'crítico' };
try {
  const saved = localStorage.getItem('janus.effort');
  if (saved && [...effortSelect.options].some((option) => option.value === saved)) effortSelect.value = saved;
} catch { /* storage unavailable: AUTO */ }
effortSelect.addEventListener('change', () => {
  try { localStorage.setItem('janus.effort', effortSelect.value); } catch { /* ignore */ }
  effortHint.textContent = '';
});

function showEffort(effort) {
  if (!effort) { effortHint.textContent = ''; return; }
  const parts = [`${EFFORT_LABELS[effort.level] ?? effort.level}${effort.source === 'auto' ? ' (auto)' : ''}`, `riesgo ${RISK_LABELS[effort.risk] ?? effort.risk}`];
  if (effort.raisedByRisk) parts.push('subido por riesgo');
  if (effort.requiresConfirmation) parts.push('pedirá confirmación');
  effortHint.textContent = parts.join(' · ');
  effortHint.dataset.level = effort.level;
}

async function submit(text) {
  const attachments = attach.getAttachments();
  const scans = attach.getScans();
  const hasExtras = attachments.length > 0 || scans.length > 0;
  const clean = text.trim() || (hasExtras ? 'Revisa lo que te adjunto.' : '');
  if (!clean) return;

  activity.classList.remove('empty');
  activity.innerHTML = '';
  setPresence('Enviando', clean);
  sendButton.disabled = true;

  try {
    const response = await fetch('/api/command', {
      method: 'POST',
      headers: { 'content-type': 'application/json', ...authHeaders() },
      body: JSON.stringify({
        text: clean,
        inputMode: 'text',
        effort: effortSelect.value,
        ...(hasExtras ? { attachments: attachments.map((item) => item.id), scans: scans.map((item) => ({ raw: item.raw, ...(item.format ? { format: item.format } : {}) })) } : {}),
      }),
    });
    const data = await response.json();
    if (!response.ok) throw new Error(data.error ?? 'No se pudo iniciar');
    activateRun(data.runId);
    showEffort(data.effort);
    showInterpretation(data.interpretation);
    command.value = '';
    attach.clear();
  } catch (error) {
    setPresence('Error', error?.message ?? String(error));
  } finally {
    sendButton.disabled = false;
  }
}

async function submitVoice(text) {
  const clean = text.trim();
  if (!clean) return;

  try {
    const response = await fetch('/api/voice/utterance', {
      method: 'POST',
      headers: { 'content-type': 'application/json', ...authHeaders() },
      body: JSON.stringify({
        sessionId: voiceSessionId,
        text: clean,
        final: true,
        language: 'es-ES',
      }),
    });
    const data = await response.json();
    if (!response.ok) throw new Error(data.error ?? 'No se pudo procesar la voz');

    if (data.result?.kind === 'local-control') {
      setPresence('Control local', data.result.localControl?.message || 'Orden local sin verificación.');
      return;
    }
    if (data.result?.kind === 'task' && data.result.runId) {
      activity.classList.remove('empty');
      activity.innerHTML = '';
      activateRun(data.result.runId);
    }
  } catch (error) {
    setPresence('Voz', error?.message ?? String(error));
  }
}

async function controlRun(action) {
  if (!currentRunId || !currentRunActive) return;
  const response = await fetch(`/api/runs/${encodeURIComponent(currentRunId)}/${action}`, { method: 'POST', headers: authHeaders() });
  if (!response.ok) {
    const data = await response.json().catch(() => ({}));
    setPresence('Control', data.error ?? 'No se pudo controlar la ejecución.');
  }
}

async function syncMicrophone(state) {
  try {
    await fetch('/api/voice/microphone', {
      method: 'POST',
      headers: { 'content-type': 'application/json', ...authHeaders() },
      body: JSON.stringify({ sessionId: voiceSessionId, state }),
    });
  } catch {
    // El fallback puede seguir intentando recuperar la conexión de voz.
  }
}

function voiceSocketUrl() {
  const protocol = location.protocol === 'https:' ? 'wss:' : 'ws:';
  return `${protocol}//${location.host}/api/voice/stream`;
}

async function connectPcmSocket() {
  const ticketResponse = await fetch('/api/voice/ticket', {
    method: 'POST', headers: { 'content-type': 'application/json', ...authHeaders() },
    body: JSON.stringify({ sessionId: voiceSessionId }),
  });
  const access = await ticketResponse.json();
  if (!ticketResponse.ok) throw new Error(access.error || 'Identifícate antes de activar la voz.');
  const socket = new WebSocket(voiceSocketUrl());
  socket.binaryType = 'arraybuffer';
  voiceSocket = socket;
  socket.addEventListener('message', handleVoiceStreamMessage);
  socket.addEventListener('close', () => {
    if (voiceSocket === socket) voiceSocket = null;
    ttsPlayer.interrupt();
    pendingTtsAudioMeta = [];
    if (listening && voiceMode === 'pcm-stream') {
      void stopPcmVoice({ preserveMessage: true });
      setPresence('Voz desconectada', 'El canal de voz se cerró. La tarea activa sigue en Janus Core.');
    }
  });

  await waitForSocketOpen(socket);
  socket.send(JSON.stringify({
    type: 'hello',
    version: 1,
    sessionId: voiceSessionId,
    ticket: access.ticket,
    voiceId: selectedAssistantVoice(),
    audio: { mimeType: PCM_MIME_TYPE },
  }));
  await waitForVoiceReady(socket);
  return socket;
}

function waitForSocketOpen(socket) {
  if (socket.readyState === WebSocket.OPEN) return Promise.resolve();
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error('Tiempo agotado al abrir el canal de voz.')), 5000);
    const onOpen = () => {
      clearTimeout(timer);
      socket.removeEventListener('error', onError);
      resolve();
    };
    const onError = () => {
      clearTimeout(timer);
      socket.removeEventListener('open', onOpen);
      reject(new Error('No se pudo abrir el canal de voz.'));
    };
    socket.addEventListener('open', onOpen, { once: true });
    socket.addEventListener('error', onError, { once: true });
  });
}

function waitForVoiceReady(socket) {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => {
      socket.removeEventListener('message', onMessage);
      reject(new Error('Voice Gateway no confirmó disponibilidad.'));
    }, 5000);
    const onMessage = (event) => {
      if (typeof event.data !== 'string') return;
      let message;
      try {
        message = JSON.parse(event.data);
      } catch {
        return;
      }
      if (message.type === 'ready') {
        clearTimeout(timer);
        socket.removeEventListener('message', onMessage);
        resolve(message);
      } else if (message.type === 'error') {
        clearTimeout(timer);
        socket.removeEventListener('message', onMessage);
        reject(new Error(message.message ?? 'Voice Gateway no disponible.'));
      }
    };
    socket.addEventListener('message', onMessage);
  });
}

function handleVoiceStreamMessage(event) {
  if (typeof event.data !== 'string') {
    const meta = pendingTtsAudioMeta.shift();
    if (!meta || !(event.data instanceof ArrayBuffer)) return;
    void ttsPlayer.enqueue(event.data, meta.mimeType).catch((error) => {
      setPresence('Audio', error?.message ?? String(error));
    });
    return;
  }

  let message;
  try {
    message = JSON.parse(event.data);
  } catch {
    return;
  }

  if (message.type === 'transcript.partial' && typeof message.text === 'string') {
    transcript.textContent = message.text;
    return;
  }
  if (message.type === 'transcript.final' && typeof message.text === 'string') {
    transcript.textContent = message.text;
    return;
  }
  if (message.type === 'session.action' && message.result?.kind === 'local-control') {
    setPresence('Control local', message.result.localControl?.message || 'Orden local sin verificación.');
    return;
  }
  if (message.type === 'session.action' && message.result?.kind === 'task' && message.result.runId) {
    activity.classList.remove('empty');
    activity.innerHTML = '';
    activateRun(message.result.runId);
    return;
  }
  if (message.type === 'speech.started') {
    ttsActive = true;
    setPresence('Janus hablando', 'Puedes interrumpir hablando; la tarea no se detendrá.');
    return;
  }
  if (message.type === 'speech.audio' && typeof message.mimeType === 'string') {
    pendingTtsAudioMeta.push({
      sequence: message.sequence,
      mimeType: message.mimeType,
      byteLength: message.byteLength,
    });
    return;
  }
  if (message.type === 'speech.interrupted') {
    ttsActive = false;
    ttsPlayer.interrupt();
    pendingTtsAudioMeta = [];
    if (listening) setPresence('Escuchando', 'Interrupción aplicada. Canal de voz activo.');
    return;
  }
  if (message.type === 'speech.completed') {
    ttsActive = false;
    if (listening) setPresence('Escuchando', 'Canal de voz activo.');
    return;
  }
  if (message.type === 'voice.error' || message.type === 'error') {
    setPresence('Voz', message.message ?? 'El canal de voz informó un error.');
  }
}

async function startPcmVoice() {
  if (pcmStarting || listening) return;
  pcmStarting = true;
  voiceButton.disabled = true;
  setPresence('Conectando voz', 'Abriendo canal PCM seguro con Janus Core…');

  try {
    const socket = await connectPcmSocket();
    const AudioContextClass = window.AudioContext || window.webkitAudioContext;
    audioContext = new AudioContextClass({ sampleRate: 16000, latencyHint: 'interactive' });
    await audioContext.audioWorklet.addModule('/pcm-capture-worklet.js');

    mediaStream = await navigator.mediaDevices.getUserMedia({
      audio: {
        channelCount: 1,
        echoCancellation: true,
        noiseSuppression: true,
        autoGainControl: true,
      },
      video: false,
    });

    captureSource = audioContext.createMediaStreamSource(mediaStream);
    captureNode = new AudioWorkletNode(audioContext, 'janus-pcm-capture', {
      processorOptions: { targetSampleRate: 16000, frameMs: 20 },
    });
    muteNode = audioContext.createGain();
    muteNode.gain.value = 0;
    captureSource.connect(captureNode).connect(muteNode).connect(audioContext.destination);
    captureNode.port.onmessage = (event) => handlePcmFrame(event, socket);
    await audioContext.resume();

    listening = true;
    speechActive = false;
    speechFrames = 0;
    silenceFrames = 0;
    voiceButton.classList.add('listening');
    setPresence('Escuchando', 'PCM16 · 16 kHz · mono. La sesión permanece en Janus Core.');
  } catch (error) {
    await stopPcmVoice({ preserveMessage: true });
    setPresence('Voz', error?.message ?? String(error));
  } finally {
    pcmStarting = false;
    voiceButton.disabled = false;
  }
}

function handlePcmFrame(event, socket) {
  const data = event.data;
  if (!data || data.type !== 'pcm' || !(data.pcm instanceof ArrayBuffer)) return;
  if (!listening || socket.readyState !== WebSocket.OPEN) return;

  updateLocalVad(Number(data.rms), socket);
  socket.send(data.pcm);
}

function updateLocalVad(rms, socket) {
  const level = Number.isFinite(rms) ? rms : 0;
  if (!speechActive) {
    speechFrames = level >= VAD_START_RMS ? speechFrames + 1 : 0;
    if (speechFrames >= VAD_START_FRAMES) {
      speechActive = true;
      silenceFrames = 0;
      if (ttsActive) {
        ttsPlayer.interrupt();
        pendingTtsAudioMeta = [];
        setPresence('Interrumpiendo', 'Te escucho; corto la salida de voz y mantengo la tarea activa.');
      }
      socket.send(JSON.stringify({ type: 'speech.start' }));
    }
    return;
  }

  if (level <= VAD_END_RMS) {
    silenceFrames += 1;
  } else {
    silenceFrames = 0;
  }

  if (silenceFrames >= VAD_END_FRAMES) {
    speechActive = false;
    speechFrames = 0;
    silenceFrames = 0;
    socket.send(JSON.stringify({ type: 'speech.end' }));
  }
}

async function stopPcmVoice(options = {}) {
  listening = false;
  voiceButton.classList.remove('listening');

  const socket = voiceSocket;
  if (socket?.readyState === WebSocket.OPEN && speechActive) {
    socket.send(JSON.stringify({ type: 'speech.end' }));
  }
  speechActive = false;
  speechFrames = 0;
  silenceFrames = 0;
  ttsActive = false;
  ttsPlayer.interrupt();
  pendingTtsAudioMeta = [];

  captureNode?.disconnect();
  captureSource?.disconnect();
  muteNode?.disconnect();
  captureNode = null;
  captureSource = null;
  muteNode = null;

  if (mediaStream) {
    for (const track of mediaStream.getTracks()) track.stop();
    mediaStream = null;
  }

  if (audioContext) {
    await audioContext.close().catch(() => undefined);
    audioContext = null;
  }

  if (socket && socket.readyState < WebSocket.CLOSING) socket.close(1000, 'microphone paused');
  if (voiceSocket === socket) voiceSocket = null;

  if (!options.preserveMessage) {
    setPresence('Listo', 'Micrófono en pausa. La tarea activa puede seguir trabajando.');
  }
}

sendButton.addEventListener('click', () => submit(command.value));
command.addEventListener('keydown', (event) => {
  if ((event.metaKey || event.ctrlKey) && event.key === 'Enter') submit(command.value);
});

pauseButton.addEventListener('click', () => controlRun(paused ? 'resume' : 'pause'));
stopButton.addEventListener('click', () => controlRun('cancel'));

clearButton.addEventListener('click', () => {
  activity.classList.add('empty');
  activity.innerHTML = '<div class="empty-state">Vista limpia. El historial de ejecución sigue guardado en Janus Core.</div>';
});

function configureSpeechRecognition() {
  if (recognitionConfigured) return;
  recognitionConfigured = true;
  const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition;
  if (!SpeechRecognition) {
    voiceMode = 'text-only';
    transcript.textContent = 'El Voice Gateway local aún no está disponible y este navegador no ofrece fallback de reconocimiento. Puedes usar texto.';
    voiceButton.disabled = true;
    return;
  }

  voiceMode = 'browser-fallback';
  recognition = new SpeechRecognition();
  recognition.lang = 'es-ES';
  recognition.continuous = true;
  recognition.interimResults = true;

  recognition.onstart = () => {
    listening = true;
    void syncMicrophone('connected');
    voiceButton.classList.add('listening');
    setPresence('Escuchando', 'Fallback del navegador activo; Janus migrará a PCM local cuando el Voice Gateway esté disponible.');
  };

  recognition.onresult = (event) => {
    let interim = '';
    for (let index = event.resultIndex; index < event.results.length; index += 1) {
      const result = event.results[index];
      const text = result[0].transcript.trim();
      if (result.isFinal) {
        transcript.textContent = text;
        void submitVoice(text);
      } else {
        interim += `${text} `;
      }
    }
    if (interim.trim()) transcript.textContent = interim.trim();
  };

  recognition.onerror = (event) => {
    if (event.error !== 'no-speech') {
      setPresence('Reconectando voz', `Micrófono: ${event.error}. Janus mantiene la ejecución activa.`);
    }
  };

  recognition.onend = () => {
    voiceButton.classList.remove('listening');
    if (listening) {
      try {
        recognition.start();
      } catch {
        listening = false;
        void syncMicrophone('disconnected');
      }
    } else {
      void syncMicrophone('disconnected');
    }
  };
}

voiceButton.addEventListener('click', () => {
  if (!sessionToken() && !listening) {
    setPresence('Identificación necesaria', 'Entra como Founder antes de activar el micrófono.');
    founderLoginIntent = 'voice';
    void focusFounderAccess();
    return;
  }
  if (voiceMode === 'pcm-stream') {
    if (listening) {
      void stopPcmVoice();
    } else {
      void startPcmVoice();
    }
    return;
  }

  if (!recognition) return;
  if (listening) {
    listening = false;
    recognition.stop();
    voiceButton.classList.remove('listening');
    void syncMicrophone('disconnected');
    setPresence('Listo', 'Micrófono en pausa. La tarea activa puede seguir trabajando.');
  } else {
    listening = true;
    try {
      recognition.start();
    } catch {
      listening = false;
      setPresence('Voz', 'No se pudo abrir el micrófono. La ejecución de Janus sigue disponible por texto.');
    }
  }
});

void checkHealth();

// ---- Founder approvals (sensitive actions wait here for an explicit decision) ----
const approvalsList = document.querySelector('#approvalsList');
const approvalsStatus = document.querySelector('#approvalsStatus');
const approvalsBadge = document.querySelector('#approvalsBadge');
const founderLinkButton = document.querySelector('#founderLinkButton');
const founderSignInButton = document.querySelector('#founderSignInButton');
const founderSignOutButton = document.querySelector('#founderSignOutButton');
const founderKeyBox = document.querySelector('#founderKeyBox');
const founderKeyText = document.querySelector('#founderKeyText');
const founderKeyCopy = document.querySelector('#founderKeyCopy');
const founderKeyDownload = document.querySelector('#founderKeyDownload');
let deviceKey = null;
let approvalsTimer = 0;
const assistantVoiceControls = mountAssistantVoiceControls(document.querySelector('.approvals'));
addEventListener('janus:voice-profile', () => {
  if (listening && voiceMode === 'pcm-stream') {
    void stopPcmVoice({ preserveMessage: true }).then(() => startPcmVoice()).catch(error => setPresence('Voz', error.message));
  }
});

function setApprovalsStatus(text) { approvalsStatus.textContent = text; }

async function focusFounderAccess() {
  try { await refreshFounderControls(); }
  catch { setApprovalsStatus('No se pudo recuperar la llave local. Comprueba que estás en localhost o HTTPS y vuelve a intentarlo.'); return; }
  if (sessionToken()) return;
  const action = deviceKey ? founderSignInButton : founderLinkButton;
  setApprovalsStatus(deviceKey ? 'Entra como Founder. Si falta registrar la llave, Janus te indicará cómo.' : 'Primero vincula este dispositivo para crear su llave segura.');
  action.scrollIntoView({ behavior: 'smooth', block: 'center' });
  action.focus({ preventScroll: true });
}

async function refreshFounderControls() {
  deviceKey = await loadDeviceKey();
  const signedIn = Boolean(sessionToken());
  assistantVoiceControls.refresh();
  founderLinkButton.hidden = Boolean(deviceKey);
  founderSignInButton.hidden = !deviceKey || signedIn;
  founderSignOutButton.hidden = !signedIn;
  if (signedIn) { pollApprovals(); refreshToolSync(); }
  else {
    approvalsList.replaceChildren(); approvalsBadge.hidden = true; toolSyncBox.hidden = true;
    clearKendraParentPanel();
    void refreshFounderPrivateCases();
    kendraBadge.hidden = true;
    kendraSummary.textContent = uiLabel('founder', 'pairPrompt');
  }
}

const toolSyncBox = document.querySelector('#toolSyncBox');
const toolSyncList = document.querySelector('#toolSyncList');
const toolSyncButton = document.querySelector('#toolSyncButton');
const toolSyncTitle = document.querySelector('#toolSyncTitle');
let toolSyncState = null;
let toolSyncArmed = false;

async function refreshToolSync() {
  if (!sessionToken()) { toolSyncBox.hidden = true; return; }
  try {
    const response = await fetch('/api/learning/blueprints/tool-sync', { cache: 'no-store' });
    const data = await response.json();
    toolSyncState = response.ok ? data : null;
  } catch { toolSyncState = null; }
  const additions = toolSyncState?.additions ?? [];
  toolSyncBox.hidden = additions.length === 0;
  if (additions.length === 0) return;
  const count = additions.reduce((total, item) => total + item.actions.length, 0);
  toolSyncTitle.textContent = `${count} acciones nuevas por permitir (revisión ${toolSyncState.activeRevision} → ${toolSyncState.activeRevision + 1})`;
  toolSyncList.replaceChildren(...additions.map((item) => {
    const li = document.createElement('li');
    li.textContent = `${item.tool}: ${item.actions.join(', ')}`;
    return li;
  }));
  if (!toolSyncArmed) toolSyncButton.textContent = 'Permitir herramientas nuevas';
}

toolSyncButton.addEventListener('click', async () => {
  if (!toolSyncState) return;
  if (!toolSyncArmed) {
    toolSyncArmed = true;
    toolSyncButton.textContent = 'Confirmar: crear la nueva revisión';
    setApprovalsStatus('Revisa la lista y pulsa de nuevo para confirmar.');
    return;
  }
  toolSyncArmed = false;
  toolSyncButton.disabled = true;
  try {
    const response = await fetch('/api/learning/blueprints/tool-sync', {
      method: 'POST',
      headers: { 'content-type': 'application/json', ...authHeaders() },
      body: JSON.stringify({ confirmAction: 'apply_tool_catalog_revision', expectedRevision: toolSyncState.activeRevision }),
    });
    const data = await response.json().catch(() => ({}));
    if (!response.ok) throw new Error(data.error ?? `HTTP ${response.status}`);
    setApprovalsStatus(`Listo: revisión ${data.activeRevision} activa. Janus ya puede planificar con las herramientas nuevas.`);
  } catch (error) {
    setApprovalsStatus(`No se pudo crear la revisión: ${error?.message ?? error}`);
  } finally {
    toolSyncButton.disabled = false;
    refreshToolSync();
  }
});

function renderApprovals(pending) {
  approvalsBadge.hidden = pending.length === 0;
  approvalsBadge.textContent = String(pending.length);
  if (pending.length === 0) {
    approvalsList.replaceChildren();
    setApprovalsStatus('No hay acciones esperando tu decisión.');
    return;
  }
  setApprovalsStatus(pending.length === 1 ? '1 acción espera tu decisión.' : `${pending.length} acciones esperan tu decisión.`);
  approvalsList.replaceChildren(...pending.map((item) => {
    const li = document.createElement('li');
    li.className = 'approval-item';
    const title = document.createElement('strong');
    title.textContent = item.label;
    const meta = document.createElement('div');
    meta.className = 'approval-meta';
    const minutes = Math.max(0, Math.round((Date.parse(item.expiresAt) - Date.now()) / 60000));
    meta.textContent = [item.tool && item.operation ? `${item.tool}.${item.operation}` : null, item.reason, `riesgo ${RISK_LABELS[item.risk] ?? item.risk ?? '—'}`, item.reversible === false ? 'irreversible' : null, `caduca en ${minutes} min`].filter(Boolean).join(' · ');
    const actions = document.createElement('div');
    actions.className = 'approval-buttons';
    for (const [label, approved, kind] of [['Aprobar', true, 'primary'], ['Rechazar', false, 'secondary']]) {
      const button = document.createElement('button');
      button.type = 'button';
      button.className = kind;
      button.textContent = label;
      button.addEventListener('click', () => decideApproval(item.id, approved, actions));
      actions.append(button);
    }
    li.append(title, meta, actions);
    return li;
  }));
}

async function pollApprovals() {
  clearTimeout(approvalsTimer);
  const token = sessionToken();
  if (!token) return;
  try {
    const response = await fetch('/api/approvals', { headers: authHeaders(), cache: 'no-store' });
    if (sessionToken() !== token) return;
    if (response.status === 401 || response.status === 403) {
      forgetSession(token);
      setApprovalsStatus('Tu sesión de Founder caducó. Vuelve a entrar.');
      await refreshFounderControls();
      return;
    }
    const data = await response.json();
    if (response.ok && sessionToken() === token) { lastApprovals = data.pending ?? []; renderApprovals(lastApprovals); }
  } catch {
    setApprovalsStatus('No se pudo consultar las aprobaciones; reintento en unos segundos.');
  }
  if (document.visibilityState === 'visible') approvalsTimer = setTimeout(pollApprovals, 4000);
}

let lastApprovals = [];
async function decideApproval(id, approved, container) {
  for (const button of container.querySelectorAll('button')) button.disabled = true;
  try {
    // Lo delicado (dinero, acceso, borrar, puerta) pide el Face ID del aparato antes de aprobar.
    const headers = await approvalDecisionHeaders(lastApprovals.find(item => item.id === id), approved);
    const response = await fetch(`/api/approvals/${encodeURIComponent(id)}/decision`, {
      method: 'POST',
      headers,
      body: JSON.stringify({ approved }),
    });
    const data = await response.json().catch(() => ({}));
    if (!response.ok) throw new Error(data.error ?? `HTTP ${response.status}`);
    setApprovalsStatus(approved ? 'Aprobado. Janus continúa con la acción.' : 'Rechazado. Janus no ejecutará la acción.');
  } catch (error) {
    setApprovalsStatus(`No se pudo registrar la decisión: ${error?.message ?? error}`);
  }
  pollApprovals();
}

founderLinkButton.addEventListener('click', async () => {
  try {
    deviceKey = await createDeviceKey();
    founderKeyText.value = await devicePublicKeyPem(deviceKey);
    founderKeyBox.hidden = false;
    setApprovalsStatus('Llave creada en este dispositivo. Regístrala en Janus y luego entra como Founder.');
  } catch (error) {
    setApprovalsStatus(error?.message ?? String(error));
  }
  refreshFounderControls();
});
founderKeyCopy.addEventListener('click', async () => {
  try { await navigator.clipboard.writeText(founderKeyText.value); setApprovalsStatus('Llave pública copiada.'); }
  catch { founderKeyText.select(); setApprovalsStatus('Selecciona y copia la llave manualmente.'); }
});
founderKeyDownload.addEventListener('click', () => {
  if (!founderKeyText.value.startsWith('-----BEGIN PUBLIC KEY-----')) return;
  const url = URL.createObjectURL(new Blob([founderKeyText.value], { type: 'application/x-pem-file' }));
  const link = document.createElement('a');
  link.href = url; link.download = 'janus-founder-public.pem';
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
  setApprovalsStatus('Llave pública descargada. La llave privada sigue en este dispositivo.');
});
founderSignInButton.addEventListener('click', async () => {
  founderSignInButton.disabled = true;
  let navigating = false;
  try {
    await signIn(deviceKey);
    setApprovalsStatus('Sesión de Founder iniciada en este dispositivo.');
    const returnTo = new URLSearchParams(location.search).get('returnTo');
    const intent = founderLoginIntent;
    founderLoginIntent = null;
    if (intent === 'parent' || (!intent && returnTo === 'kendra-parent')) {
      const destination = new URL(location.href);
      destination.searchParams.delete('returnTo');
      destination.hash = 'kendraTitle';
      history.replaceState(null, '', destination);
      await openKendraParentPanel();
      void refreshKendraSummary();
    } else if (intent === 'voice') {
      voiceButton.focus();
      setPresence('Listo', 'Toca el micrófono para hablar.');
    } else {
      location.assign(returnTo === '/dashboard/b' ? '/dashboard/b' : '/dashboard/a');
      navigating = true;
    }
  } catch (error) {
    setApprovalsStatus(error?.message ?? String(error));
    if (deviceKey) { founderKeyText.value = await devicePublicKeyPem(deviceKey); founderKeyBox.hidden = false; }
  } finally {
    if (!navigating) {
      founderSignInButton.disabled = false;
      await refreshFounderControls();
    }
  }
});
founderSignOutButton.addEventListener('click', async () => {
  if (voiceMode === 'pcm-stream') await stopPcmVoice({ preserveMessage: true });
  else { listening = false; recognition?.stop(); voiceButton.classList.remove('listening'); }
  await signOut();
  setApprovalsStatus('Sesión cerrada.');
  refreshFounderControls();
});
document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') { pollApprovals(); void autoFounderEntry(); } });
// Entrada automática (orden del Founder, 23-12-2026): con la llave de este aparato ya registrada no se pide
// tocar «Identificarme». Si llega con returnTo, se usa el mismo botón para conservar el destino pedido.
let autoFounderTried = false;
async function autoFounderEntry() {
  if (sessionToken() || autoFounderTried || document.hidden || !autoEntryAllowed()) return;
  const key = await loadDeviceKey();
  if (!key || sessionToken()) return;
  autoFounderTried = true;
  deviceKey = key;
  if (new URLSearchParams(location.search).has('returnTo')) { founderSignInButton.click(); return; }
  try {
    await signIn(key);
    setApprovalsStatus('Hola, Jean. Sesión abierta sola en este dispositivo.');
    await refreshFounderControls();
  } catch { autoFounderTried = false; /* el botón sigue disponible y explica la causa */ }
}
void refreshFounderControls().then(autoFounderEntry);

function refreshFounderLocale() {
  const labels = {
    'h1': 'heading',
    '#founderLinkButton': 'linkDevice',
    '#founderSignInButton': 'enterFounder',
    '#founderSignOutButton': 'signOut',
    '#founderKeyCopy': 'copyKey',
    '#founderKeyDownload': 'downloadKey',
    '#kendraOpenApp': 'openKid',
    '#kendraOpenPanel': document.querySelector('#kendraPanel').hidden ? 'manageKid' : 'closeParent',
    '#approvalsTitle': 'approvals',
    '#capabilityTitle': 'capabilities',
    '#sendButton': 'run',
    '#pauseButton': 'pause',
    '#stopButton': 'stop',
  };
  if (!sessionToken()) labels['#kendraSummary'] = 'pairPrompt';
  for (const [selector, key] of Object.entries(labels)) {
    const element = document.querySelector(selector);
    if (element) element.textContent = uiLabel('founder', key);
  }
}
mountLanguageButtons(document.querySelector('#founderLanguageSwitch'), 'founder', { onChange: refreshFounderLocale });
refreshFounderLocale();

mountGlowEmblem(document.querySelector('#janusEmblem'));
mountAppInstall({ appName: 'JANUS', iconSrc: '/icons/janus-icon-180.png', lang: document.documentElement.lang || 'es' });

registerWithAutoUpdate('/sw.js');

// ── Tarjeta de Kendra (módulo kid-dashboard): resumen + panel de padres con la sesión de Founder ─────────────────────
const kendraSummary = document.querySelector('#kendraSummary');
const kendraBadge = document.querySelector('#kendraBadge');
const kendraPanel = document.querySelector('#kendraPanel');
const kendraOpenPanel = document.querySelector('#kendraOpenPanel');
let kendraPanelHandle = null;
let founderLoginIntent = null;

function clearKendraParentPanel() {
  kendraPanelHandle?.destroy();
  kendraPanelHandle = null;
  kendraPanel.hidden = true;
  kendraOpenPanel.textContent = uiLabel('founder', 'manageKid');
}

async function openKendraParentPanel() {
  const token = sessionToken();
  const { mountKidParentPanel } = await import('./kendra-parent.js');
  if (!token || sessionToken() !== token || kendraPanelHandle) return;
  kendraPanel.hidden = false;
  kendraOpenPanel.textContent = uiLabel('founder', 'closeParent');
  kendraPanelHandle = mountKidParentPanel(kendraPanel, { mode: 'founder', kidId: 'kendra', request: kendraRequest, onClose: () => kendraOpenPanel.click() });
  kendraOpenPanel.scrollIntoView({ block: 'start' });
}

async function kendraRequest(method, path, body) {
  try {
    const response = await fetch(path, {
      method,
      cache: 'no-store',
      headers: { ...(body !== undefined ? { 'content-type': 'application/json' } : {}), ...authHeaders() },
      ...(body !== undefined ? { body: JSON.stringify(body) } : {}),
    });
    let data = {};
    try { data = await response.json(); } catch { data = {}; }
    return { status: response.status, body: data };
  } catch {
    return { status: 0, body: { error: 'Sin conexión con Janus.' } };
  }
}

async function refreshKendraSummary() {
  const token = sessionToken();
  if (!kendraSummary || !token) return;
  const result = await kendraRequest('GET', '/api/parent/kid/overview?kidId=kendra');
  if (sessionToken() !== token) return;
  if (result.status !== 200) {
    kendraSummary.textContent = result.status === 401 || result.status === 403 ? 'Entra como Founder para ver su actividad, sus avisos y sus ajustes.' : (result.body.error || 'No pude cargar el resumen de Kendra.');
    return;
  }
  const overview = result.body;
  const unseen = overview.flags.filter((flag) => !flag.seen).length;
  const requests = overview.mediaRequests.length + overview.pendingFeed.length;
  kendraSummary.textContent = overview.devices.filter((device) => !device.revokedAt).length === 0
    ? 'Todavía no hay ningún dispositivo emparejado. Abre su panel para crear un código.'
    : `Hoy: ${Math.round(overview.today.totalMinutes)} min de actividad · ${unseen} aviso(s) sin ver · ${requests} petición(es) por revisar.`;
  if (kendraBadge) { kendraBadge.hidden = unseen + requests === 0; kendraBadge.textContent = String(unseen + requests); }
}

kendraOpenPanel?.addEventListener('click', async () => {
  if (kendraPanelHandle) { clearKendraParentPanel(); void refreshKendraSummary(); return; }
  if (!sessionToken()) {
    founderLoginIntent = 'parent';
    const destination = new URL(location.href);
    destination.searchParams.set('returnTo', 'kendra-parent');
    destination.hash = 'approvals';
    history.replaceState(null, '', destination);
    kendraSummary.textContent = 'Identifícate para administrar la cuenta de Kendra.';
    await focusFounderAccess();
    return;
  }
  await openKendraParentPanel();
});

refreshKendraSummary();
const originalManagerButton = document.createElement('button');
originalManagerButton.type = 'button'; originalManagerButton.className = 'secondary';
originalManagerButton.textContent = 'Instalar JANUS 3D original';
originalManagerButton.addEventListener('click', () => {
  if (!sessionToken()) { setPresence('Identificación necesaria', 'Entra como Founder antes de instalar originales.'); return; }
  const dialog = document.createElement('dialog'); dialog.className = 'janus-3d-dialog';
  const close = document.createElement('button'); close.type = 'button'; close.textContent = 'Cerrar';
  close.addEventListener('click', () => dialog.close());
  dialog.append(createApprovedAssetControls({ family: 'janus' }), createCharacterLibraryPanel({ openStage: openApprovedStageDialog }), close);
  dialog.addEventListener('close', () => dialog.remove());
  document.body.append(dialog); dialog.showModal();
});
document.querySelector('section.presence')?.append(originalManagerButton);
setInterval(() => { if (document.visibilityState === 'visible' && !kendraPanelHandle) refreshKendraSummary(); }, 60_000);
