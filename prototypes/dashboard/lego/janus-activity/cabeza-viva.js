/* ===== Pieza LEGO: janus-activity / cabeza viva =====
 * La misma cabeza dorada aprobada, con las medidas y la luz de tools/cabeza3d/cabeza.py, dibujada al momento por la tarjeta gráfica:
 * así se ve desde cualquier ángulo (arriba, abajo, en diagonal, boca abajo) y no solo de derecha a izquierda.
 *   JanusCabeza.dibuja(M, S) -> lienzo de S×S con la cabeza orientada por la matriz M (3×3 por filas), o null si aún se prepara o no hay tarjeta gráfica.
 * Ejes: x derecha, y hacia el fondo, z arriba. Gira alrededor del centro de la imagen: nunca se sale del marco.
 */
(function (root) {
  'use strict';
  const A = 1, B = .93, C = .925, P = 2.3, VIDRIO = .968, VISOR = { w: .885, h: .60, z: -.035, n: 2.9 }, TAU = Math.PI * 2, CENTRO = .335, ANCHO = 2.72;
  const suma = (a, b, i, j) => [a[0] * i + b[0] * j, a[1] * i + b[1] * j, a[2] * i + b[2] * j], punto = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
  const uno = (a) => { const l = Math.hypot(a[0], a[1], a[2]) || 1; return [a[0] / l, a[1] / l, a[2] / l]; }, lleva = (a, k) => [a[0] * k, a[1] * k, a[2] * k];
  const casco = (d, k) => lleva(d, k * Math.pow(Math.pow(Math.abs(d[0] / A), P) + Math.pow(Math.abs(d[1] / B), P) + Math.pow(Math.abs(d[2] / C), P), -1 / P));

  /* ---- Malla: los mismos anillos y piezas torneadas que el modelo ---- */
  function malla() {
    const V = [], N = [], K = [], I = [];
    const teje = (rings, mats) => { // normales suaves por área, como en el modelo
      const base = V.length / 3, n = rings[0].length, pts = rings.flat(), nor = pts.map(() => [0, 0, 0]);
      for (let i = 0; i < rings.length - 1; i++) for (let j = 0; j < n; j++) {
        const k = (j + 1) % n, q = [i * n + j, i * n + k, (i + 1) * n + k, (i + 1) * n + j], [a, b, c, d] = q.map((x) => pts[x]);
        const e = suma(c, a, 1, -1), f = suma(d, b, 1, -1), m = [e[1] * f[2] - e[2] * f[1], e[2] * f[0] - e[0] * f[2], e[0] * f[1] - e[1] * f[0]];
        q.forEach((x) => { for (let z = 0; z < 3; z++) nor[x][z] += m[z]; }); I.push(base + q[0], base + q[1], base + q[2], base + q[0], base + q[2], base + q[3]);
      }
      pts.forEach((p, x) => { V.push(...p); N.push(...lleva(uno(nor[x]), -1)); K.push(mats[Math.min(mats.length - 1, Math.floor(x / n))]); });
    };
    const M = 224, F = 2048, crudo = [];
    for (let j = 0; j < F; j++) {
      const t = TAU * j / F, c = Math.cos(t), s = Math.sin(t), f = (v, k) => k * Math.sign(v) * Math.pow(Math.abs(v), 2 / VISOR.n); let x = f(c, VISOR.w); const z = f(s, VISOR.h); if (z < 0) x *= 1 - .05 * (z / VISOR.h) ** 2;
      const Z = VISOR.z + z, q = Math.max(0, 1 - Math.pow(Math.abs(x / A), P) - Math.pow(Math.abs(Z / C), P)); crudo.push(uno([x, -B * Math.pow(q, 1 / P), Z]));
    }
    const L = [0]; crudo.forEach((p, j) => { const q = crudo[(j + 1) % F]; L.push(L[j] + Math.hypot(p[0] - q[0], p[1] - q[1], p[2] - q[2])); });
    const borde = []; for (let i = 0, j = 0; i < M; i++) { const q = L[F] * i / M; while (L[j + 1] < q) j++; borde.push(uno(suma(crudo[j], crudo[(j + 1) % F], 1 - (q - L[j]) / (L[j + 1] - L[j]), (q - L[j]) / (L[j + 1] - L[j])))); }
    const delante = uno([0, -1, VISOR.z]), nuca = uno([0, 1, .02]);
    const arco = (b, q, t) => { const g = Math.acos(Math.max(-1, Math.min(1, punto(b, q)))), s = Math.sin(g); return uno(suma(b, q, Math.sin(g - t) / s, Math.sin(t) / s)); };
    const dentro = (f) => borde.map((b) => casco(arco(b, delante, f * Math.acos(punto(b, delante))), VIDRIO)), fuera = (t, k) => borde.map((b) => casco(arco(b, nuca, t), k));
    const vid = []; for (let i = 0; i <= 26; i++) vid.push(dentro(Math.max(.002, Math.min(.9995, 1 - i / 26)))); teje(vid, [2]);
    const perfil = [[1e-5, VIDRIO - .03], [.001, VIDRIO - .004], [.006, .972], [.010, .984], [.015, .9955], [.021, 1.0035], [.029, 1.0075], [.038, 1.0075], [.048, 1.004], [.060, 1.0008], [.075, 1]];
    const an = perfil.map(([t, k]) => fuera(t, k)); teje(an.slice(0, 3), [3]);
    const resto = an.slice(2); for (let i = 1; i <= 64; i++) resto.push(borde.map((b) => { const g = Math.acos(punto(b, nuca)); return casco(arco(b, nuca, .075 + (g - .075) * Math.min(.9995, i / 64)), 1); })); teje(resto, [0]);
    const torno = (pts, mat, eje, n, sub) => { // los puntos, suavizados con una curva que pasa por ellos
      const q = []; for (let i = 0; i < pts.length - 1; i++) { const p0 = pts[Math.max(i - 1, 0)], p1 = pts[i], p2 = pts[i + 1], p3 = pts[Math.min(i + 2, pts.length - 1)]; for (let s = 0; s < sub; s++) { const t = s / sub; q.push([0, 1].map((k) => .5 * (2 * p1[k] + (p2[k] - p0[k]) * t + (2 * p0[k] - 5 * p1[k] + 4 * p2[k] - p3[k]) * t * t + (3 * p1[k] - p0[k] - 3 * p2[k] + p3[k]) * t ** 3))); } } q.push(pts.at(-1));
      const lado = eje === '-x' ? 1 : -1; teje(q.map(([h, r]) => Array.from({ length: n }, (_, j) => { const u = Math.max(r, 1e-4) * Math.cos(TAU * j / n), v = Math.max(r, 1e-4) * Math.sin(TAU * j / n) * lado; return eje === 'z' ? [u, v, h] : [eje === 'x' ? h : -h, .02 + u, -.03 + v]; })), [mat]);
    };
    for (const e of ['x', '-x']) {
      torno([[.70, .455], [.86, .458], [.94, .455], [.965, .435], [.965, .40], [.94, .375], [.86, .37]], 0, e, 72, 5); torno([[.88, .41], [.94, .385], [.96, .37], [.97, .35]], 3, e, 72, 3);
      torno([[.88, .34], [.93, .372], [.985, .392], [1.05, .396], [1.11, .384], [1.155, .355], [1.172, .322], [1.165, .297], [1.142, .285], [1.10, .281]], 1, e, 96, 6); torno([[1.115, .284], [1.108, .25], [1.095, .16], [1.09, .08], [1.088, 0]], 2, e, 72, 4);
    }
    torno([[.86, .15], [.893, .15], [.912, .142], [.925, .115], [.938, .085], [.96, .066], [1, .058]], 1, 'z', 56, 5); torno([[.98, .056], [1.1, .054], [1.2, .054], [1.30, .056]], 1, 'z', 40, 3); torno([[1.262, .056], [1.275, .078], [1.295, .092], [1.32, .096], [1.35, .09]], 1, 'z', 48, 5);
    torno(Array.from({ length: 25 }, (_, i) => [1.475 - .178 * Math.cos(Math.PI * i / 24), .178 * Math.sin(Math.PI * i / 24)]), 1, 'z', 64, 2);
    return { V: new Float32Array(V), N: new Float32Array(N), K: new Float32Array(K), I: new Uint16Array(I) };
  }

  const VERT = `attribute vec3 p,n;attribute float k;uniform mat3 M;uniform vec2 inc;varying vec3 vp,vn;varying float vk;
void main(){vp=p;vn=n;vk=k;vec3 q=M*(p-vec3(0.,0.,${CENTRO}));float y=q.y*inc.x+q.z*inc.y,d=q.y*inc.y-q.z*inc.x;gl_Position=vec4(q.x/${ANCHO / 2},y/${ANCHO / 2},d/3.,1.);}`;
  /* La sala de luz es la fórmula del modelo; cada punto del oro refleja la sala o, si el rayo topa con otra pieza, esa pieza. */
  const FRAG = `precision highp float;uniform mat3 M;uniform vec3 ojo;varying vec3 vp,vn;varying float vk;
float st(float a,float b,float t){float k=clamp((t-a)/(b-a),0.,1.);return k*k*(3.-2.*k);}
float banda(float t,float c,float w,float f){return st(c-w-f,c-w,t)*(1.-st(c+w,c+w+f,t));}
vec3 sala(vec3 r){vec3 n=normalize(r+ojo+1e-6);float x=abs(n.x),y=dot(n.yz,vec2(-ojo.y*0.+${Math.sin(12 * Math.PI / 180).toFixed(6)},${Math.cos(12 * Math.PI / 180).toFixed(6)})),q=length(vec2(x,y));
 float L=.15+.22*st(-.75,.55,y)+.10*st(.55,.95,x);float f=(1.-st(.42,.74,x+.25*(y-.5)))*banda(y-.10*x,.47,.15,.20);L+=1.25*f*(.35+.65*st(.28,.60,y));
 vec2 g=vec2((x-.52)/.24,(y+.50)/.20);L+=.62*exp(-dot(g,g));g=vec2(x/.5,(y+.72)/.14);L+=.20*exp(-dot(g,g));
 L*=1.-.96*banda(q,.885,.045,.045)*st(.30,.55,y);L*=1.-.93*banda(x-.34*(y-.35),.735,.055,.07)*st(-.02,.18,y)*(1.-st(.62,.80,y));
 L*=1.-.90*banda(x-.55*(y+.86),.36,.11,.05)*(1.-st(-.80,-.72,y));L*=1.-.80*banda(q,.90,.05,.05)*(1.-st(-.35,-.1,y));L+=1.05*banda(q,.962,.012,.022)*st(-.55,.1,y);
 return max(L,.012)*mix(vec3(1.,.90,.70),vec3(1.,.97,.88),st(.45,1.6,L));}
float fc(vec3 p){vec3 q=abs(p)/vec3(1.,.93,.925);return pow(q.x,2.3)+pow(q.y,2.3)+pow(q.z,2.3)-1.;}
/* Primer choque de un rayo con el casco, la bola, la varilla y las orejas. h.w: material (−1 nada). */
vec4 choca(vec3 o,vec3 d,out vec3 n){float t=1e3,m=-1.;n=vec3(0.);
 {vec3 s=vec3(1.09,1.02,1.01),a=o/s,b=d/s;float A=dot(b,b),B=dot(a,b),D=B*B-A*(dot(a,a)-1.);if(D>0.&&fc(o)>.004){float t0=max(0.,(-B-sqrt(D))/A),t1=(-B+sqrt(D))/A;if(t1>0.){float u=t0,h=(t1-t0)/14.;for(int i=0;i<14;i++){if(fc(o+d*(u+h))<0.){for(int j=0;j<5;j++){h*=.5;if(fc(o+d*(u+h))>0.)u+=h;}t=u+h;m=0.;vec3 p=o+d*t,q=abs(p)/vec3(1.,.93,.925);n=normalize(sign(p)*pow(q,vec3(1.3))/vec3(1.,.93,.925));break;}u+=h;}}}}
 {vec3 c=o-vec3(0.,0.,1.475);float B=dot(c,d),D=B*B-dot(c,c)+.031684;if(D>0.){float u=-B-sqrt(D);if(u>.01&&u<t){t=u;m=1.;n=(c+d*u)/.178;}}}
 {float A=dot(d.xy,d.xy),B=dot(o.xy,d.xy),D=B*B-A*(dot(o.xy,o.xy)-.003);if(D>0.&&A>1e-5){float u=(-B-sqrt(D))/A,z=o.z+d.z*u;if(u>.01&&u<t&&z>.93&&z<1.33){t=u;m=1.;n=vec3((o.xy+d.xy*u)/.0548,0.);}}}
 for(int i=0;i<2;i++){float s=i==0?1.:-1.;vec2 oc=o.yz-vec2(.02,-.03);float A=dot(d.yz,d.yz),B=dot(oc,d.yz);
  for(int j=0;j<2;j++){float r=j==0?.392:.456,x0=j==0?.95:.6,x1=j==0?1.13:.955,D=B*B-A*(dot(oc,oc)-r*r);if(D>0.&&A>1e-5){float u=(-B-sqrt(D))/A,x=s*(o.x+d.x*u);if(u>.012&&u<t&&x>x0&&x<x1){t=u;m=j==0?1.:0.;n=vec3(0.,(oc+d.yz*u)/r);if(j==0)n=normalize(n+vec3(s*st(1.06,1.15,x)*1.1,0.,0.));}}}
  float u=(s*1.150-o.x)/d.x;if(u>.012&&u<t){vec2 q=oc+d.yz*u;float r=length(q);if(r<.36&&r>.29){t=u;m=1.;n=normalize(vec3(s,q/r*(r-.325)*14.));}else if(r<=.29){t=u;m=2.;n=vec3(s,0.,0.);}}}
 return vec4(o+d*t,m);}
vec3 metal(float k){return k<.5?vec3(.86,.55,.17):vec3(.86,.57,.205);}
float cristal(float c){float g=sqrt(1.32*1.32-1.+c*c),a=(g-c)/(g+c),b=(c*(g+c)-1.)/(c*(g-c)+1.);return .5*a*a*(1.+b*b);}
vec3 oro(float k,float c){vec3 F=metal(k);return F+(1.-F)*pow(1.-clamp(c,0.,1.),5.);}
vec3 mira(vec3 p,vec3 v,vec3 n,float k){ /* p, v, n en la cabeza; la sala, quieta */
 float c=max(dot(n,v),0.);vec3 r=reflect(-v,n),tinte=k<1.5?oro(k,c):k<2.5?vec3(cristal(c)):vec3(.035,.03,.027)*(1.+8.*pow(1.-c,5.)),suma=vec3(0.),peso=tinte;vec3 o=p+n*.004;
 for(int i=0;i<3;i++){vec3 m;vec4 h=choca(o,r,m);if(h.w<-.5){suma+=peso*sala(M*r);break;}
  vec3 w=-r;float e=max(dot(m,w),0.);peso*=h.w<1.5?oro(h.w,e):vec3(cristal(e));r=reflect(r,m);o=h.xyz+m*.006;if(i==2)suma+=peso*.2;}
 return suma+(k>1.5&&k<2.5?vec3(.0012,.0010,.0008):vec3(0.));}
void main(){vec3 v=ojo*M,n=normalize(vn);if(dot(n,v)<0.)n=normalize(n-v*dot(n,v)*1.02);
 vec3 c=mira(vp,v,n,floor(vk+.5));c=clamp(c,0.,1.);gl_FragColor=vec4(mix(c*12.92,1.055*pow(c,vec3(1./2.4))-.055,step(.0031308,c)),1.);}`;

  /* ---- Preparación: por partes y en segundo plano, para que la pantalla no se detenga nunca (27-12-2026: hacerlo de golpe en el primer giro la congelaba más de un segundo) ---- */
  let G = null, coste = 0; const INC = 12 * Math.PI / 180, UNO = [1, 0, 0, 0, 1, 0, 0, 0, 1], luego = (f, ms) => root.setTimeout(() => { const h = () => { try { f(); } catch (e) { G = false; JanusCabeza.fallo = String(e); } }; root.requestIdleCallback ? root.requestIdleCallback(h, { timeout: 1500 }) : h(); }, ms);
  function empieza() {
    G = { lista: false }; const cv = root.document.createElement('canvas'), g = cv.getContext('webgl', { alpha: true, premultipliedAlpha: true, antialias: true, depth: true }); if (!g) { G = false; return; }
    cv.addEventListener('webglcontextlost', () => { G = null; }); const pr = g.createProgram(), par = g.getExtension('KHR_parallel_shader_compile'); let n = 0;
    for (const [t, x] of [[g.VERTEX_SHADER, VERT], [g.FRAGMENT_SHADER, FRAG]]) { const o = g.createShader(t); g.shaderSource(o, x); g.compileShader(o); g.attachShader(pr, o); } g.linkProgram(pr);
    const espera = () => { if (par && !g.getProgramParameter(pr, par.COMPLETION_STATUS_KHR) && n++ < 200) return luego(espera, 100); if (!g.getProgramParameter(pr, g.LINK_STATUS)) { JanusCabeza.fallo = g.getProgramInfoLog(pr) || 'sin programa'; G = false; return; } luego(() => { const m = malla(); luego(() => monta(cv, g, pr, m), 40); }, 60); };
    luego(espera, par ? 100 : 700);
  }
  function monta(cv, g, pr, m) {
    g.useProgram(pr); const mete = (nom, dat, n) => { g.bindBuffer(g.ARRAY_BUFFER, g.createBuffer()); g.bufferData(g.ARRAY_BUFFER, dat, g.STATIC_DRAW); const at = g.getAttribLocation(pr, nom); g.enableVertexAttribArray(at); g.vertexAttribPointer(at, n, g.FLOAT, false, 0, 0); };
    mete('p', m.V, 3); mete('n', m.N, 3); mete('k', m.K, 1); g.bindBuffer(g.ELEMENT_ARRAY_BUFFER, g.createBuffer()); g.bufferData(g.ELEMENT_ARRAY_BUFFER, m.I, g.STATIC_DRAW); g.enable(g.DEPTH_TEST); g.clearColor(0, 0, 0, 0);
    g.uniform3f(g.getUniformLocation(pr, 'ojo'), 0, -Math.cos(INC), Math.sin(INC)); g.uniform2f(g.getUniformLocation(pr, 'inc'), Math.sin(INC), Math.cos(INC));
    const x = { cv, g, n: m.I.length, M: g.getUniformLocation(pr, 'M'), lista: false }, px = new Uint8Array(4), lee = () => g.readPixels(0, 0, 1, 1, g.RGBA, g.UNSIGNED_BYTE, px); G = x;
    pon(x, UNO, 32); g.flush(); // primer dibujo, el más lento: lo hace la tarjeta gráfica mientras la pantalla sigue
    luego(() => { lee(); pon(x, UNO, 240); g.flush(); luego(() => { lee(); const t = root.performance.now(); pon(x, UNO, 240); lee(); coste = root.performance.now() - t; x.lista = true; }, 300); }, 900);
  }
  function pon(x, M, S) {
    const { cv, g } = x, K = Math.min(1024, Math.round(S * 1.5)); if (cv.width !== K) cv.width = cv.height = K; g.viewport(0, 0, K, K); g.clear(g.COLOR_BUFFER_BIT | g.DEPTH_BUFFER_BIT);
    g.uniformMatrix3fv(x.M, false, new Float32Array([M[0], M[3], M[6], M[1], M[4], M[7], M[2], M[5], M[8]])); g.drawElements(g.TRIANGLES, x.n, g.UNSIGNED_SHORT, 0); return cv;
  }
  /** ¿Se puede dibujar ya? La primera vez que se pregunta, empieza a prepararse. */
  const lista = () => { if (G === null) empieza(); return !!(G && G.lista); };
  const dibuja = (M, S) => (lista() ? pon(G, M, S) : null);
  const JanusCabeza = root.JanusCabeza = { dibuja, lista, CENTRO, /** Una tarjeta gráfica que no llega a unas 25 imágenes por segundo. */ lenta: () => coste > 40, coste: () => coste };
})(typeof window !== 'undefined' ? window : globalThis);
