'use strict';
/* ===== Bienvenida y resumen del día (voz + texto) =====
 * Al abrir Janus: saludo ("Hola, Jean. ¿Qué tal tu día?" / "Buenos días, Jean.") y resumen: agenda, clima para la bici,
 * __HIJA__, citas, pendientes. Voz del navegador (es-ES) hasta conectar la voz propia de Janus (ElevenLabs).
 * iOS/Safari solo permite hablar tras un toque: si el navegador lo bloquea, habla en el primer toque del usuario.
 */
const OWNER = 'Jean';
// Saludos variados (Jean, 22-10): no siempre el mismo. Se elige uno por sesión.
const GREETS_DAY = ['Hola, Jean. ¿Qué tal tu día?', '¿Por dónde comenzamos, Jean?', '¿Qué tienes en mente, Jean?', '¿En qué te inspiraste hoy, Jean?', 'Hola, Jean. ¿Qué construimos hoy?', 'Aquí estoy, Jean. ¿Qué hacemos primero?'];
const GREETS_AM = ['Buenos días, Jean.', 'Buenos días, Jean. ¿Por dónde comenzamos?', 'Buen día, Jean. ¿Qué tienes en mente para hoy?'];
const GREET_PICK = Math.random();
function janusBriefing(M, X) {
  const now = new Date(), am = now.getHours() >= 5 && now.getHours() < 11, L = am ? GREETS_AM : GREETS_DAY, greet = L[Math.floor(GREET_PICK * L.length)];
  const ag = X.agenda.slice(0, 3).map((a) => a.h + ' ' + a.t).join('; ');
  const d1 = M.raw.daily[M.nowDay + 1] || M.raw.daily[0];
  const bike = M.ida.verdict === 'g' ? 'Buen día para ir en bici' : M.ida.verdict === 'r' ? 'Hoy mejor no ir en bici' : 'Bici con precaución';
  const K = X.kweek[0] && X.kweek[0].it.length ? '__HIJA__ tiene actividades hoy' : '';
  const cita = X.citas[0] ? 'Cita médica en ' + X.citas[0].days + ' días' : '';
  const pend = X.mailsOpen.length + ' correos por atender y ' + X.apprOpen.length + ' aprobaciones';
  const lines = [
    'Hoy tienes: ' + (ag || 'agenda libre') + '.',
    'Ahora ' + M.nowE.t + '°, lluvia ' + (M.raw.daily[M.nowDay] || d1).rmax + '%. ' + bike + (M.suggest != null ? '; sal a las ' + minToHm(M.suggest) : '') + '. Mañana ' + d1.tmax + '°.',
    [K, cita].filter(Boolean).join('. ') + (K || cita ? '.' : ''),
    'Pendientes: ' + pend + '.'
  ].filter((l) => l && l !== '.');
  return { greet, lines };
}
let BRIEF_SPOKEN = false;
function speakText(t) {
  const V = window.JanusAssistantVoice;
  if (V && V.say) { // JANUS encendido: voz oficial de Melanie (o la de Jean); el navegador exige un primer toque para sonar.
    if (navigator.userActivation && !navigator.userActivation.hasBeenActive) return false;
    void escSay(t); return true;
  }
  try { if (!('speechSynthesis' in window) || onCore()) return false; speechSynthesis.cancel(); const u = new SpeechSynthesisUtterance(t); u.lang = 'es-ES'; u.rate = 1.02;
    u.onstart = () => { if (window.Janus3D) Janus3D.state.talking = true; }; u.onend = u.onerror = () => { if (window.Janus3D) Janus3D.state.talking = false; };
    speechSynthesis.speak(u); return true; } catch (e) { return false; }
}
function speakBriefing(full) {
  const M = model(), X = derived(M), B = janusBriefing(M, X);
  BRIEF_SPOKEN = speakText(B.greet + ' ' + (full ? B.lines.join(' ') : ''));
}
const BRIEF_ACTS = { brief: () => speakBriefing(true) };
/* Saludo real según la hora de Ámsterdam. En JANUS encendido solo se saluda: el resumen de arriba usa datos de muestra y no se dice como si fuera cierto. */
function dayGreeting() {
  const nl = (() => { try { return localStorage.getItem('janus.language.founder') === 'nl'; } catch (_) { return false; } })();
  const h = +new Intl.DateTimeFormat('en-GB', { hour: '2-digit', hourCycle: 'h23', timeZone: 'Europe/Amsterdam' }).format(new Date());
  const k = h >= 6 && h < 12 ? 0 : h >= 12 && h < 20 ? 1 : 2;
  return nl ? 'Hallo, ' + OWNER + ', ' + ['goedemorgen', 'goedemiddag', 'goedenavond'][k] + '.' : 'Hola, ' + OWNER + ', ' + ['buenos días', 'buenas tardes', 'buenas noches'][k] + '.';
}
window.JanusGreeting = dayGreeting;
const onCore = () => !!document.querySelector('meta[name="janus-runtime"]');
const greeted = () => { try { return sessionStorage.getItem('janus.greeted') === '1'; } catch (e) { return false; } };
const setGreeted = () => { BRIEF_SPOKEN = true; try { sessionStorage.setItem('janus.greeted', '1'); } catch (e) { } };
const greetAuto = () => ST.settings.greet !== 'manual';
/** Queda saludo por decir: una vez por sesión y solo en automático; en manual es Jean quien empieza. */
const greetPending = () => onCore() && greetAuto() && !greeted() && !!window.JanusAssistantVoice;
async function greetNow() { setGreeted(); try { return await escSay(dayGreeting() + ' ' + (document.documentElement.lang === 'nl' ? 'Zeg het maar.' : 'Te escucho.'), true); } catch (e) { return false; } }
// El navegador solo deja sonar tras un toque (o con Janus instalado como app): se saluda en cuanto lo permite.
(function autoGreet() {
  if (greeted()) return;
  const say = () => { if (greeted() || !greetAuto()) return; if (!onCore()) { speakBriefing(true); if (BRIEF_SPOKEN) setGreeted(); return; }
    let session = null; try { session = sessionStorage.getItem('janus.founder.session'); } catch (e) { }
    if (session && window.JanusAssistantVoice) { setGreeted(); void escSay(dayGreeting(), true).catch(() => {}); } };
  const tap = (ev) => { // el primer toque sobre un botón de hablar ya saluda por su cuenta y después escucha
    if (ev.target.closest?.('[data-act="hablar"],[data-act="mic"],textarea,input')) return;
    say(); if (greeted() || !greetAuto()) document.removeEventListener('pointerup', tap);
  };
  document.addEventListener('pointerup', tap);
  setTimeout(() => { if (navigator.userActivation?.hasBeenActive || matchMedia('(display-mode: standalone)').matches) say(); }, 1500);
})();
