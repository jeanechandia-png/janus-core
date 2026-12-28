// Seguro de la hora y de la isla: con el icono puesto, la página ocupa toda la pantalla del iPhone. Si el sistema no dice cuánto miden,
// la portada deja ese hueco igualmente. Lo usa src/telefono.css (--tope). Solo iPhone con isla o muesca, en vertical y abierto desde el icono.
(() => {
  if (typeof navigator === 'undefined' || navigator.standalone !== true) return;
  const mira = () => { const s = document.createElement('i'); s.style.cssText = 'position:fixed;visibility:hidden;height:env(safe-area-inset-top,0px)'; document.body.append(s); const dice = s.getBoundingClientRect().height; s.remove();
    const entera = innerHeight > innerWidth && innerWidth < 600 && screen.height >= 812 && innerHeight >= Math.max(screen.height, screen.width) - 1; document.documentElement.style.setProperty('--tope', entera && dice < 20 ? '59px' : '0px'); };
  if (document.body) mira(); else addEventListener('DOMContentLoaded', mira); addEventListener('resize', mira); addEventListener('orientationchange', () => setTimeout(mira, 300));
})();
