/* ===== Pieza LEGO: janus-activity v1.0.0 =====
 * Señal de actividad de Janus: medallón del logo (gira y se ilumina) + la cabeza dorada, única figura aprobada de Janus (Founder, 26-12-2026).
 * La cabeza es un modelo 3D (tools/cabeza3d) renderizado girando 360 grados: assets/giro/. El visor viene apagado y aquí se dibujan los ojos
 * y la boca, proyectados sobre el cristal con la misma geometría, así que cualquier emoción pasa a otra sin saltos y gira con la cabeza.
 * La luz de la cara es siempre la dorada aprobada: la emoción la dicen la forma y el movimiento. Única excepción, pedida por el Founder:
 * la «explosion», un estallido de energía con aura alrededor y ojos naranja rojizo que dura lo que dura y vuelve al dorado.
 *   const sig = JanusActivity.mount(el, { kind: 'head' | 'medallion', medalSrc });
 *   sig.set('listo' | 'escuchando' | 'pensando' | 'hablando' | 'saludando' | 'ejecutando' | 'aprobacion');
 *   JanusActivity.head.mood('contento', 3000) · .mouth(0–1) fuerza de la voz · .spin(1) una vuelta completa
 *   Con el dedo o el ratón se gira en cualquier sentido (de lado, arriba, abajo, en diagonal, boca abajo); al soltarla vuelve a mirarte.
 *   De frente se usan los fotogramas; en cualquier otro ángulo la dibuja al momento cabeza-viva.js (JanusCabeza), con la misma forma y luz.
 * Fotogramas: window.JANUS_GIRO = { '0': 'data:…', …, '180': 'data:…' } (0–30 de grado en grado, después cada 3; el otro lado es el espejo).
 */
(function (root) {
  'use strict';
  const STATES = ['listo', 'escuchando', 'pensando', 'hablando', 'saludando', 'ejecutando', 'aprobacion'];
  const clamp = (v, a, b) => Math.min(b, Math.max(a, v)), mix = (a, b, k) => a + (b - a) * k;
  const now = () => (root.performance ? root.performance.now() : Date.now());

  /* ---- Lo que siente: forma de cada ojo, boca y postura ----
   * eye: w/h tamaño · lid párpado de arriba (0 abierto, 1 cerrado) · tilt inclinación del párpado (+ hacia dentro: firme; − hacia fuera: pena)
   *      low párpado de abajo · joy ojo sonriente en arco · x/y mirada. mouth: w ancho · smile curva · open apertura · up labio de arriba · x/y · skew ladeo. */
  const EYE = { w: .205, h: .225, lid: 0, tilt: 0, low: 0, joy: 0, x: 0, y: 0 }, MOUTH = { w: .215, smile: .088, open: 0, up: 0, x: 0, y: 0, skew: 0, wave: 0 };
  const face = (eye, mouth, pose, l, r) => ({ l: { ...EYE, ...eye, ...l }, r: { ...EYE, ...eye, ...r }, m: { ...MOUTH, ...mouth }, yaw: 0, nod: 0, tilt: 0, glow: 1, furia: 0, ...pose });
  const SENTIR = {
    atento: face({}, {}, { yaw: 13 }),
    contento: face({ joy: 1, h: .20, w: .20, y: -.02 }, { w: .24, smile: .10, open: .17 }, { yaw: 9, nod: -3, glow: 1.15 }),
    alegre: face({ joy: 1, h: .23, w: .215, y: .01 }, { w: .30, smile: .08, open: .27, y: .03 }, { yaw: 4, nod: -6, glow: 1.3 }),
    pensativo: face({ x: .07, y: .075 }, { w: .10, smile: .012, x: .07, skew: .03 }, { yaw: 27, nod: -5, tilt: -4 }, { lid: .34, h: .20 }, { lid: .06 }),
    curioso: face({ x: .03, y: .03 }, { w: .10, smile: .06, x: .04, skew: .03 }, { yaw: 20, tilt: 8, nod: -2 }, { w: .19, h: .20, low: .08 }, { w: .23, h: .26 }),
    triste: face({ lid: .30, tilt: -.36, h: .20, y: -.05, x: -.01 }, { w: .175, smile: -.08, y: -.03 }, { yaw: -12, nod: 9, tilt: -5, glow: .72 }),
    preocupado: face({ lid: .16, tilt: -.30, y: .01 }, { w: .15, smile: -.02, wave: .022 }, { yaw: 6, nod: 3, tilt: -3, glow: .88 }),
    sorprendido: face({ w: .235, h: .275, y: .03 }, { w: .075, smile: 0, open: .10, up: .085, y: .0 }, { yaw: 3, nod: -7, glow: 1.25 }),
    serio: face({ lid: .30, h: .205 }, { w: .14, smile: .0 }, { yaw: 8, nod: 2 }),
    enojado: face({ lid: .33, tilt: .42, h: .215, low: .06 }, { w: .15, smile: -.07 }, { yaw: 2, nod: 6, glow: 1.05 }),
    explosion: face({ lid: .30, tilt: .50, h: .235, w: .22, low: .10 }, { w: .25, smile: -.085, open: .115, up: .045, y: -.01 }, { yaw: 0, nod: -4, glow: 1.5, furia: 1 }),
    orgulloso: face({ lid: .27, low: .03, tilt: .04 }, { w: .20, smile: .09, x: .03, skew: .055 }, { yaw: 22, nod: -8, tilt: 3, glow: 1.1 }),
    carino: face({ low: .27, h: .215, w: .21 }, { w: .19, smile: .10 }, { yaw: 10, tilt: 8, nod: 2, glow: 1.15 }),
    guino: face({}, { w: .21, smile: .09, skew: .045, x: .02 }, { yaw: 14, tilt: 6, glow: 1.1 }, {}, { joy: 1, h: .15, w: .19 }),
    cansado: face({ lid: .50, tilt: -.20, h: .21, y: -.03, low: 0 }, { w: .11, smile: .02, open: .03, up: .02 }, { yaw: -8, nod: 8, tilt: -6, glow: .7 }),
  };
  const DE_ESTADO = { listo: 'atento', escuchando: 'atento', pensando: 'pensativo', hablando: 'atento', saludando: 'contento', ejecutando: 'serio', aprobacion: 'curioso' };
  const H = { mood: '', until: 0, mouth: 0, heard: 0, blink: 0, next: 2400, timer: 0, raf: 0, vel: [0, 0], turn: 0, eje: [0, 0, 1], sale: 0, drag: null, q: [1, 0, 0, 0], look: { x: 0, y: 0, next: 1500 }, last: null, busy: null, seen: new WeakMap() };
  /** Fuerza de la boca al hablar. Sin medida de la voz lleva su propio ritmo de sílabas. */
  const habla = (t, h) => (t - h.heard < 400 ? h.mouth : Math.max(0, Math.sin(t / 74) * .5 + Math.sin(t / 211) * .4));
  /** Qué gesto toca ahora. Pura, para poder probarla. */
  function gesto(state, t, h) {
    const mood = h.mood && t < h.until ? h.mood : '';
    if (state === 'hablando' || state === 'saludando') { const m = habla(t, h); if (m > .5) return 'abierta'; if (m > .14) return 'media'; }
    const base = mood || DE_ESTADO[state] || 'atento';
    return t < h.blink && base !== 'pensativo' ? 'parpado' : base;
  }
  /** La cara completa en este instante, en números que se pueden mezclar. */
  function cara(state, t, h) {
    const base = SENTIR[h.mood && t < h.until ? h.mood : DE_ESTADO[state]] || SENTIR.atento, f = { ...base, l: { ...base.l }, r: { ...base.r }, m: { ...base.m } };
    if (state === 'escuchando' && f.yaw === 13) { f.yaw = 0; f.tilt = 5; f.l.h = f.r.h = .24; }                 // escuchar es mirarte de frente
    if (state === 'hablando' || state === 'saludando') {
      const m = clamp(habla(t, h), 0, 1); f.m.open = Math.max(f.m.open * .45, m * .25); f.m.w = mix(f.m.w, .17, m * .5); f.m.up = Math.max(f.m.up, m * .03); f.m.smile *= 1 - m * .35;
      f.yaw += Math.sin(t / 1300) * 9; f.nod += Math.sin(t / 420) * 1.6; f.tilt += Math.sin(t / 900) * 2.5;
    }
    if (state === 'pensando') { f.yaw += Math.sin(t / 1700) * 16; f.l.x += Math.sin(t / 900) * .035; f.r.x += Math.sin(t / 900) * .035; }
    if (state === 'listo' || state === 'escuchando') [f.l, f.r].forEach((e) => { e.x += h.look.x; e.y += h.look.y; });
    return f;
  }

  /* ---- Geometría: las mismas medidas que tools/cabeza3d/cabeza.py ---- */
  const A = 1, B = .93, C = .925, P = 2.3, VID = .968, INC = 12 * Math.PI / 180, ANCHO = 2.72, MIRA = .335, VISOR = { w: .885, h: .60, z: -.035, n: 2.9 };
  const sinP = Math.sin(INC), cosP = Math.cos(INC);
  /* Orientación: un cuaternio (sin ejes que se atasquen), así gira en cualquier sentido. M = matriz 3×3 por filas. */
  const por = (a, b) => [a[0] * b[0] - a[1] * b[1] - a[2] * b[2] - a[3] * b[3], a[0] * b[1] + a[1] * b[0] + a[2] * b[3] - a[3] * b[2], a[0] * b[2] - a[1] * b[3] + a[2] * b[0] + a[3] * b[1], a[0] * b[3] + a[1] * b[2] - a[2] * b[1] + a[3] * b[0]];
  const gira = (eje, g) => { const l = Math.hypot(...eje) || 1, s = Math.sin(g * Math.PI / 360) / l; return [Math.cos(g * Math.PI / 360), eje[0] * s, eje[1] * s, eje[2] * s]; };
  const matriz = ([w, x, y, z]) => [1 - 2 * (y * y + z * z), 2 * (x * y - w * z), 2 * (x * z + w * y), 2 * (x * y + w * z), 1 - 2 * (x * x + z * z), 2 * (y * z - w * x), 2 * (x * z - w * y), 2 * (y * z + w * x), 1 - 2 * (x * x + y * y)];
  const abierto = (q) => 2 * Math.acos(Math.min(1, Math.abs(q[0]))) * 180 / Math.PI;                            // grados que le faltan para mirarte
  const ARRIBA = [0, Math.sin(INC), Math.cos(INC)], DERECHA = [1, 0, 0];
  /** Los sentidos de sus volteretas: cada saludo o alegría estrena uno. */
  const SENTIDOS = [[0, 0, 1], [1, 0, 0], [.7, 0, 1], [0, 0, -1], [-1, 0, 0], [0, 1, 0], [-.7, 0, 1], [.6, -.6, .8]];
  const voltea = (n) => { H.eje = viva() && !root.JanusCabeza.lenta() ? SENTIDOS[H.sale++ % SENTIDOS.length] : SENTIDOS[0]; H.turn = 360 * (n || 1); };
  const viva = () => !!(root.JanusCabeza && root.JanusCabeza.lista());
  /** Punto (x, z) del cristal → píxel de una imagen de lado S con la cabeza orientada por M; v dice si mira hacia nosotros. */
  function proyecta(x, z, M, S) {
    const q = Math.max(0, 1 - Math.pow(Math.abs(x / (VID * A)), P) - Math.pow(Math.abs(z / (VID * C)), P)), y = -VID * B * Math.pow(q, 1 / P), h = z - MIRA;
    const g = (v, k) => Math.sign(v) * Math.pow(Math.abs(v) / k, P - 1) / k, nx = g(x, A), ny = g(y, B), nz = g(z, C), f = (i, a, b, c) => M[i] * a + M[i + 1] * b + M[i + 2] * c;
    return { x: (.5 + f(0, x, y, h) / ANCHO) * S, y: (.5 - (f(3, x, y, h) * sinP + f(6, x, y, h) * cosP) / ANCHO) * S, v: (-f(3, nx, ny, nz) * cosP + f(6, nx, ny, nz) * sinP) / Math.hypot(nx, ny, nz) };
  }
  const BOCA_VISOR = Array.from({ length: 72 }, (_, i) => { const t = i / 72 * 2 * Math.PI, c = Math.cos(t), s = Math.sin(t), f = (v, k) => k * Math.sign(v) * Math.pow(Math.abs(v), 2 / VISOR.n); let x = f(c, VISOR.w); const z = f(s, VISOR.h); if (z < 0) x *= 1 - .05 * (z / VISOR.h) ** 2; return [x * .985, VISOR.z + z * .985]; });
  /** Dibuja un contorno del cristal; lo que queda detrás del horizonte no se ve. */
  function traza(c, pts, a, S) {
    const q = pts.map(([x, z]) => proyecta(x, z, a, S)); if (!q.some((p) => p.v > .02)) return false;
    c.beginPath(); let abierto = false; q.forEach((p) => { if (p.v <= 0) return; if (abierto) c.lineTo(p.x, p.y); else { c.moveTo(p.x, p.y); abierto = true; } }); c.closePath(); return true;
  }
  const U = Array.from({ length: 33 }, (_, i) => -Math.cos(i / 32 * Math.PI));                                    // más puntos en las puntas: redondas
  function ojo(e, lado, t) {
    const w = Math.max(.02, e.w - t), h = Math.max(.004, e.h - t), arriba = [], abajo = [];
    U.forEach((u) => {
      const r = Math.sqrt(Math.max(0, 1 - u * u)); let up = h * r, dn = -h * r;
      up = Math.min(up, h * (1 - 2 * e.lid) + e.tilt * h * u * lado); dn = Math.max(dn, -h * (1 - 2 * e.low) - .22 * h * e.low * u * u);
      if (e.joy > 0) dn = mix(dn, up - .16 * h * r, e.joy); if (dn > up) { const m = (e.lid >= .5 ? up : dn); up = dn = clamp(m, -h * r, h * r); }
      const cx = lado * .43 + e.x + u * w, cz = .035 + e.y - e.joy * h * .32; arriba.push([cx, cz + up]); abajo.push([cx, cz + dn]);
    });
    return arriba.concat(abajo.reverse());
  }
  function boca(m, t) {
    const arriba = [], abajo = [];
    U.forEach((u) => { const r = Math.sqrt(Math.max(0, 1 - u * u)), y = -.335 + m.y + m.smile * (u * u - .5) + m.skew * u + m.wave * Math.sin(u * 7.5), x = m.x + u * Math.max(.02, m.w - t); arriba.push([x, y + m.up * r]); abajo.push([x, y - m.open * r]); });
    return arriba.concat(abajo.reverse());
  }
  const tono = (p, q, k) => 'rgb(' + p.map((v, i) => Math.round(mix(v, q[i], k))).join() + ')';
  function pintaCara(c, f, a, S) {
    c.save(); if (!traza(c, BOCA_VISOR, a, S)) { c.restore(); return; } c.clip(); c.lineJoin = c.lineCap = 'round';
    const px = S / ANCHO, piezas = [[ojo(f.l, -1, .016), .032], [ojo(f.r, 1, .016), .032], [boca(f.m, .028), .056]];
    const pasa = (halo, color, extra) => { c.fillStyle = c.strokeStyle = color; c.shadowColor = tono([255, 178, 30], [255, 62, 10], f.furia); c.shadowBlur = halo * px; piezas.forEach(([pts, t]) => { if (!traza(c, pts, a, S)) return; c.lineWidth = (t + extra) * px; c.fill(); c.stroke(); }); };
    c.globalAlpha = clamp(.62 * f.glow, 0, 1); pasa(.16 * f.glow, tono([232, 148, 15], [226, 52, 8], f.furia), .022); c.globalAlpha = clamp(.80 + .2 * f.glow, 0, 1); const luz = tono([255, 240, 160], [255, 122, 44], f.furia); pasa(.05, luz, 0); pasa(0, luz, 0); c.restore();
  }

  /* ---- Aura de la explosión: fuego de energía calculado por la tarjeta gráfica (ruido fractal que sube), detrás de la cabeza ---- */
  const AURA = `precision highp float;uniform float t,k;varying vec2 v;
float h(vec2 p){p=fract(p*vec2(123.34,456.21));p+=dot(p,p+45.32);return fract(p.x*p.y);}
float n(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+vec2(1,1)),f.x),f.y);}
float fb(vec2 p){float a=.5,s=0.;for(int i=0;i<5;i++){s+=a*n(p);p=mat2(1.6,1.2,-1.2,1.6)*p+7.;a*=.5;}return s;}
float rg(vec2 p){float a=.5,s=0.;for(int i=0;i<4;i++){s+=a*(1.-abs(2.*n(p)-1.));p=mat2(1.7,1.1,-1.1,1.7)*p+3.;a*=.5;}return s;}
float llama(vec2 p,float T,float sc,float al){ // una capa de fuego: el aire la dobla, sube y se deshace en lenguas
 float y=max(p.y,0.);vec2 w=vec2(fb(vec2(p.x*2.6+7.,p.y*1.7-T*1.5)),fb(vec2(p.x*2.6-3.,p.y*1.7-T*1.9)))-.5;p+=w*vec2(.16+.42*y,.20);
 vec2 q=vec2(p.x*(1.+.75*y*y),p.y>0.?p.y*.60:p.y*1.08);float d=length(q)-.44;
 float a=fb(vec2(p.x*4.6*sc,p.y*1.5*sc-T*2.7)),b=rg(vec2(p.x*7.*sc+w.x*5.,p.y*2.3*sc-T*4.4));
 return smoothstep(.02,.60,a*.72+b*.52-.10-d*al/(.42+.75*smoothstep(-.6,.8,p.y)));}
void main(){vec2 p=v;p.y+=.16;float d=length(vec2(p.x,p.y>0.?p.y*.72:p.y))-.45;
 float f1=llama(p,t,1.,2.5),f2=llama(p*1.04,t*1.35+9.,1.7,3.1),hu=llama(p*.93,t*.75+4.,.8,2.0);
 float den=clamp(f1*.78+f2*.55,0.,1.35);float fil=rg(vec2(p.x*9.+f1*2.,p.y*2.6-t*5.2));den*=.72+.42*fil;
 float ve=fb(vec2(p.x*5.2+f2*1.2,p.y*1.9-t*3.1));float cal=clamp(den*.98-.12*smoothstep(.0,.9,p.y)-.62*smoothstep(.36,.66,ve)*smoothstep(.05,-.25,d)-.10,0.,1.15);
 vec3 c=vec3(1.,.20,.015);c=mix(c,vec3(1.,.46,.04),smoothstep(.14,.42,cal));c=mix(c,vec3(1.,.74,.16),smoothstep(.40,.74,cal));c=mix(c,vec3(1.,.93,.58),smoothstep(.72,1.02,cal));c=mix(c,vec3(1.,.99,.90),smoothstep(1.0,1.22,cal));
 float lat=.84+.16*sin(t*21.)*sin(t*8.3+1.);float f=smoothstep(.03,.62,den)*mix(1.,.80,smoothstep(.1,-.3,d));
 float halo=(exp(-max(d,0.)*4.6)*.40+hu*.16)*lat*(1.-f)*smoothstep(.98,.42,length(v+vec2(0.,.06)));
 float ch=0.;for(int i=0;i<3;i++){float k=float(i),z=9.+k*5.;vec2 g=vec2(p.x*z+sin(p.y*5.+t*2.+k*2.)*.45,p.y*z-t*(6.5+k*2.6));vec2 ce=floor(g);float r=h(ce+k*17.);
  vec2 o=fract(g)-vec2(.3+.4*fract(r*37.),.3+.4*fract(r*91.));float br=step(.90,r)*(.55+.45*sin(t*30.*fract(r*13.)+r*50.));ch+=br*smoothstep(.17,.0,length(o*vec2(1.5,.62)));}
 ch*=smoothstep(.62,.10,d)*smoothstep(-.60,-.20,p.y)*(1.-.75*f);
 float R=floor(t*13.),x1=p.x*1.5+(fb(vec2(p.y*3.6,R))-.5)*1.1+h(vec2(R,3.))*1.6-.8;float ray=(.006/(abs(x1)+.006))*step(.60,h(vec2(R,9.)))*smoothstep(-.10,.02,d)*smoothstep(.40,.05,d);
 float B=smoothstep(1.,.74,abs(v.x))*smoothstep(1.,.80,v.y)*smoothstep(-1.,-.78,v.y),w=f+halo+ray+ch+.0001;
 vec3 o=(c*f+vec3(1.,.50,.10)*halo+vec3(1.,.95,.80)*ray+vec3(1.,.80,.36)*ch)/w;float a=(1.-(1.-f*.97)*(1.-min(halo,1.))*(1.-min(ray,1.))*(1.-min(ch,1.)))*k*B;gl_FragColor=vec4(o*a,a);}`;
  let gpu = null;
  function fuego(t, k, S) {
    if (gpu === false) return null;
    if (!gpu) {
      const cv = root.document.createElement('canvas'), g = cv.getContext('webgl', { alpha: true, premultipliedAlpha: true, antialias: false }); gpu = false; if (!g) return null;
      const pr = g.createProgram(); for (const [k2, src] of [[g.VERTEX_SHADER, 'attribute vec2 p;varying vec2 v;void main(){v=p;gl_Position=vec4(p,0,1);}'], [g.FRAGMENT_SHADER, AURA]]) { const o = g.createShader(k2); g.shaderSource(o, src); g.compileShader(o); g.attachShader(pr, o); }
      g.linkProgram(pr); if (!g.getProgramParameter(pr, g.LINK_STATUS)) return null;
      g.useProgram(pr); g.bindBuffer(g.ARRAY_BUFFER, g.createBuffer()); g.bufferData(g.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), g.STATIC_DRAW); g.enableVertexAttribArray(0); g.bindAttribLocation(pr, 0, 'p'); const at = g.getAttribLocation(pr, 'p'); g.enableVertexAttribArray(at); g.vertexAttribPointer(at, 2, g.FLOAT, false, 0, 0);
      cv.addEventListener('webglcontextlost', () => { gpu = false; }); gpu = { cv, g, t: g.getUniformLocation(pr, 't'), k: g.getUniformLocation(pr, 'k'), at: -1 };
    }
    if (gpu.at !== t || gpu.cv.width !== S) { if (gpu.cv.width !== S) gpu.cv.width = gpu.cv.height = S; const g = gpu.g; g.viewport(0, 0, S, S); g.uniform1f(gpu.t, (t / 1000) % 600); g.uniform1f(gpu.k, k); g.clearColor(0, 0, 0, 0); g.clear(g.COLOR_BUFFER_BIT); g.drawArrays(g.TRIANGLES, 0, 3); gpu.at = t; }
    return gpu.cv;
  }
  /** Mientras hay aura, el fuego se dibuja al ritmo de la pantalla (60 por segundo); al apagarse, no gasta nada. */
  let arde = 0, fino = 1, ultimo = 0, pasos = []; // si el equipo no llega, baja la resolución del fuego, no su fluidez
  const sigue = (ms) => { arde = ms ? root.setTimeout(() => quema(now()), ms) : root.requestAnimationFrame(quema); };
  function quema(t) {
    let pausa = 0; if (ultimo) pasos.push(t - ultimo); ultimo = t;
    if (pasos.length >= 3) { // se mira el valor central de tres: un tirón suelto no baja la calidad
      const m = pasos.sort((x, y) => x - y)[1]; pasos = [];
      if (m > 27 && fino > .3) fino = Math.max(.3, fino * clamp(Math.sqrt(20 / m), .45, .85)); else if (m > 120) pausa = 1;
    }
    const heads = [...root.document.querySelectorAll('.jh3')].filter((e) => (H.seen.get(e)?.p.furia || 0) >= .02 && e.clientWidth); if (!heads.length || root.document.hidden) { arde = 0; ultimo = 0; pasos = []; return; }
    const antes = now(); heads.forEach((e) => pintaAura(e, H.seen.get(e).p.furia, t)); const coste = now() - antes;
    sigue(pausa || coste > 60 ? Math.min(400, Math.max(60, coste)) : 0); // sin tarjeta gráfica, la mitad del tiempo queda libre para el resto
  }
  /** El aura sobresale de la cabeza: va en su propio lienzo, detrás, y solo existe mientras dura. */
  function pintaAura(el, k, t) {
    let cv = el.querySelector('.jh3-aura'); if (k < .02) { if (cv) cv.remove(); return; }
    if (!cv) { cv = root.document.createElement('canvas'); cv.className = 'jh3-aura'; el.append(cv); }
    const S = Math.max(96, Math.round(Math.min(640, cv.clientWidth * Math.min(2, root.devicePixelRatio || 1)) * fino)), src = fuego(t, 1, S); if (cv.width !== S) cv.width = cv.height = S;
    const c = cv.getContext('2d'); c.clearRect(0, 0, S, S); c.globalAlpha = Math.min(1, k * 1.15); if (src) c.drawImage(src, 0, 0, S, S);
  }

  /* ---- Fotogramas del giro ---- */
  const IMGS = {}; let base = null, baseG = 0;
  const grado = (a) => { const g = Math.abs(a); return g <= 30 ? Math.round(g) : Math.min(180, Math.round(g / 3) * 3); };
  function foto(g) {
    const src = (root.JANUS_GIRO || {})[g]; if (!src) return null;
    if (!IMGS[g]) { const im = IMGS[g] = new root.Image(); im.src = src; im.decode?.().catch(() => {}); }
    return IMGS[g].complete && IMGS[g].naturalWidth ? IMGS[g] : null;
  }
  /** Hacia dónde mira, de lado: 0 de frente, ±180 de espaldas. */
  const rumbo = (M) => Math.atan2(-M[1], M[4]) * 180 / Math.PI;
  const vuelta = (a) => ((a + 180) % 360 + 360) % 360 - 180;
  function pinta(el, st, f, yaw, Q) {
    const cv = el.firstElementChild, css = el.clientWidth; if (!cv || !css) return;
    const S = Math.min(512, Math.max(64, Math.round(css * Math.min(3, root.devicePixelRatio || 1)))), libre = abierto(Q) > .4, M = libre ? matriz(por(Q, gira([0, 0, 1], yaw))) : null, ya = libre && viva() && !(Math.abs(Q[1]) + Math.abs(Q[2]) < 1e-6 && root.JanusCabeza.lenta()), a = vuelta(libre && !ya ? rumbo(M) : yaw), g = grado(a), vivo = ya ? root.JanusCabeza.dibuja(M, S) : null, /* de lado hay fotogramas: un aparato lento los usa */ im = vivo || foto(g) || base; if (!im) return;
    if (!vivo && foto(g)) { base = im; baseG = g; } // mientras carga el ángulo exacto se enseña el último, con su gesto
    const firma = [S, ...(vivo ? M : [g * Math.sign(a || 1)]), f.glow, f.furia, f.furia > .02 ? Math.sin(now() / 40) : 0, ...Object.values(f.l), ...Object.values(f.r), ...Object.values(f.m)].map((v) => Math.round(v * 400)).join(); if (st.firma === firma && (vivo || st.im === im)) return;
    st.firma = firma; st.im = im; if (cv.width !== S) cv.width = cv.height = S; const c = cv.getContext('2d');
    c.clearRect(0, 0, S, S); c.imageSmoothingQuality = 'high'; c.save(); if (a < 0 && !vivo) { c.translate(S, 0); c.scale(-1, 1); } c.drawImage(im, 0, 0, S, S); c.restore();
    if (f.furia > .02) { // el fuego ilumina el oro desde los bordes, con parpadeo
      const w = c.createRadialGradient(S * .5, S * .6, S * .16, S * .5, S * .58, S * .52), l = f.furia * (.42 + .12 * Math.sin(now() / 47) * Math.sin(now() / 131)); w.addColorStop(0, 'rgba(255,120,20,0)'); w.addColorStop(1, 'rgba(255,150,40,' + l.toFixed(3) + ')');
      c.save(); c.globalCompositeOperation = 'source-atop'; c.fillStyle = w; c.fillRect(0, 0, S, S); c.restore();
    }
    pintaCara(c, f, vivo ? M : matriz(gira([0, 0, 1], Math.sign(a) * baseG)), S);
  }
  const mezcla = (p, q, k, km) => { const o = { l: {}, r: {}, m: {} }; for (const s of ['l', 'r']) for (const n in q[s]) o[s][n] = mix(p[s][n], q[s][n], k); for (const n in q.m) o.m[n] = mix(p.m[n], q.m[n], n === 'open' || n === 'up' ? km : k); for (const n of ['yaw', 'nod', 'tilt', 'glow', 'furia']) o[n] = mix(p[n], q[n], k * .55); return o; };
  const quieto = () => { try { return root.matchMedia('(prefers-reduced-motion: reduce)').matches; } catch (e) { return false; } };
  /** Lo que gira al arrastrar (dx, dy): la bola sigue al dedo. */
  const empuja = (dx, dy, k) => gira([DERECHA[0] * dy + ARRIBA[0] * dx, ARRIBA[1] * dx, ARRIBA[2] * dx], Math.hypot(dx, dy) * k);
  function paintHeads(suave) {
    if (H.raf && suave !== true) return; // mientras se mueve, va al ritmo de la pantalla
    const heads = root.document.querySelectorAll('.jh3'), t = now(); if (!heads.length) { root.clearInterval(H.timer); H.timer = 0; return; }
    if (root.document.hidden) return;
    const falta = t - (H.at || t), dt = Math.min(120, falta) || 40, pasado = Math.min(1500, falta) || 40; H.at = t; // con `pasado` la vuelta tarda lo mismo en un equipo lento; `falta`: lo que ha pasado de verdad desde la imagen anterior
    if (falta > 200) { H.blink = 0; H.next = t + 2200; } // con imágenes tan espaciadas un parpadeo se quedaría congelado
    if (t > H.next) { H.blink = t + 130; H.next = t + 2200 + Math.random() * 3200; if (Math.random() < .18) H.next = t + 330; }
    if (t > H.look.next) { const mira = Math.random() < .55; H.look = { x: mira ? 0 : (Math.random() - .5) * .11, y: mira ? 0 : (Math.random() - .5) * .07, next: t + 900 + Math.random() * 2600 }; }
    // Giro: el dedo manda, en cualquier sentido; al soltar sigue con su impulso y vuelve por el camino corto a mirarte.
    if (H.turn) { const paso = Math.sign(H.turn) * Math.min(Math.abs(H.turn), dt * .30 * clamp(Math.abs(H.turn) / 70, .22, 1)); H.q = por(gira(H.eje, paso), H.q); H.turn -= paso; if (Math.abs(H.turn) < .4) H.turn = 0; }
    else if (!H.drag) {
      const v = Math.hypot(...H.vel);
      if (v > .02) { const roce = Math.exp(-pasado / 420); H.q = por(empuja(H.vel[0], H.vel[1], 420 * (1 - roce)), H.q); H.vel = H.vel.map((x) => x * roce); H.back = t + 900; }
      else { H.vel = [0, 0]; if (t > (H.back || 0) && H.q[0] !== 1) { const g = abierto(H.q), s = H.q[0] < 0 ? -1 : 1; H.q = g < .4 ? [1, 0, 0, 0] : gira([H.q[1] * s, H.q[2] * s, H.q[3] * s], g * Math.exp(-pasado / 260)); } }
    }
    const l = Math.hypot(...H.q); H.q = H.q.map((x) => x / l);
    heads.forEach((el) => {
      if (!el.clientWidth || el.checkVisibility?.({ visibilityProperty: true }) === false) return;
      const state = el.closest('[data-js]')?.getAttribute('data-js') || 'listo', g = gesto(state, t, H), f = cara(state, t, H); let st = H.seen.get(el);
      if (!st) { st = { p: H.last || f }; H.seen.set(el, st); if (!el.dataset.giro) { el.dataset.giro = '1'; agarra(el); } }
      if (state === 'saludando' && st.state !== state && !H.turn && !quieto()) voltea();                        // saluda con una vuelta entera
      st.state = state; st.p = falta > 350 ? f : mezcla(st.p, f, 1 - Math.exp(-dt / 95), 1 - Math.exp(-dt / 38)); H.last = st.p; // un equipo lento llega al gesto a tiempo en vez de arrastrarlo
      const v = { ...st.p, l: { ...st.p.l }, r: { ...st.p.r } }; if (t < H.blink) [v.l, v.r].forEach((e) => { if (e.joy < .5) { const k = Math.sin((1 - (H.blink - t) / 130) * Math.PI) ** .5; e.lid = mix(e.lid, .56, k); e.low = mix(e.low, .44, k); } });
      pinta(el, st, v, st.p.yaw, H.q); if (st.p.furia < .02) pintaAura(el, 0, t); else if (!arde) arde = root.requestAnimationFrame(quema); el.style.setProperty('--nod', (st.p.nod * .32 + (st.p.furia > .5 && !quieto() ? Math.sin(t / 19) * .9 : 0)).toFixed(1) + '%'); el.style.setProperty('--lado', st.p.tilt.toFixed(1) + 'deg');
      if (el.dataset.g !== g) el.dataset.g = g;
    });
    if (H.drag?.moved || H.turn || H.q[0] !== 1) H.raf = root.requestAnimationFrame(() => { H.raf = 0; paintHeads(true); });
  }
  /** Se gira con el dedo hacia cualquier lado. Un toque sin arrastrar sigue haciendo lo de siempre. */
  function agarra(el) {
    el.addEventListener('pointerdown', (ev) => { if (ev.button) return; H.drag = { id: ev.pointerId, x: ev.clientX, y: ev.clientY, x0: ev.clientX, y0: ev.clientY, t: now(), moved: false }; H.vel = [0, 0]; H.turn = 0; });
    el.addEventListener('pointermove', (ev) => {
      const d = H.drag; if (!d || d.id !== ev.pointerId) return; const t = now();
      if (!d.moved && Math.hypot(ev.clientX - d.x0, ev.clientY - d.y0) < 7) return; if (!d.moved) { d.moved = true; try { el.setPointerCapture(ev.pointerId); } catch (e) { } }
      const k = 200 / Math.max(60, el.clientWidth), dx = (ev.clientX - d.x) * k, dy = viva() ? (ev.clientY - d.y) * k : 0, dt = Math.max(8, t - d.t); H.q = por(empuja(dx, dy, 1), H.q);
      H.vel = [mix(H.vel[0], dx / dt, .5), mix(H.vel[1], dy / dt, .5)]; d.x = ev.clientX; d.y = ev.clientY; d.t = t; ev.preventDefault();
    });
    const fin = (ev) => { const d = H.drag; if (!d || d.id !== ev.pointerId) return; H.drag = null; if (now() - d.t > 90) H.vel = [0, 0]; H.back = now() + 900; if (d.moved) { const no = (e) => { e.stopPropagation(); e.preventDefault(); }; root.addEventListener('click', no, { capture: true, once: true }); setTimeout(() => root.removeEventListener('click', no, { capture: true }), 60); } };
    el.addEventListener('pointerup', fin); el.addEventListener('pointercancel', fin); el.addEventListener('dragstart', (ev) => ev.preventDefault());
  }
  function headHtml(cls) {
    if (root.document && !H.timer) { H.timer = root.setInterval(paintHeads, 40); if (!H.pide) H.pide = root.setTimeout(viva, 1800); } // se prepara para girar en cualquier sentido sin que se note
    return '<span class="jh3 ' + (cls || '') + '" aria-hidden="true"><canvas width="8" height="8"></canvas></span>';
  }
  const head = {
    gesto, cara, MOODS: Object.keys(SENTIR),
    mood(name, ms) { if (!SENTIR[name]) return; H.mood = name; H.until = now() + (ms || 3000); if ((name === 'alegre' || name === 'explosion') && !H.turn && !quieto()) voltea(); },
    mouth(v) { H.mouth = v; H.heard = now(); }, spin(n, eje) { voltea(n); if (eje) H.eje = eje; }, yaw: () => rumbo(matriz(por(H.q, gira([0, 0, 1], H.last ? H.last.yaw : 13)))),
    pose: () => { const M = matriz(por(H.q, gira([0, 0, 1], H.last ? H.last.yaw : 13))); return { yaw: rumbo(M), cabeceo: Math.asin(clamp(-M[7], -1, 1)) * 180 / Math.PI, libre: abierto(H.q), M }; },
  };
  /* Medallón bifronte (moneda de Jano) con aro de actividad. */
  function medallionHtml(src, cls) { return '<div class="mdl ' + (cls || '') + '"><div class="mdl-c"><img src="' + src + '" alt=""><img src="' + src + '" alt=""></div></div>'; }
  function mount(el, opt) {
    const o = opt || {};
    el.setAttribute('data-js', 'listo');
    el.innerHTML = o.kind === 'medallion' ? medallionHtml(o.medalSrc || '', o.cls) : headHtml(o.cls);
    return { set: (s) => { if (STATES.indexOf(s) >= 0) el.setAttribute('data-js', s); }, get: () => el.getAttribute('data-js'), destroy: () => { el.innerHTML = ''; el.removeAttribute('data-js'); } };
  }
  root.JanusActivity = { version: '1.0.0', STATES, headHtml, head, medallionHtml, mount };
})(typeof window !== 'undefined' ? window : globalThis);
