/**
 * Iconografía 3D única del ecosistema (oro pulido + obsidiana) para las PWA: cambia cada emoji conocido por su objeto.
 * Mapa e imágenes son los MISMOS de la dashboard (prototypes/dashboard/lego/janus-gold), servidos en /icons-3d/.
 * Sin red ni mapa, el emoji original permanece: nunca queda un hueco.
 */
const SKIP = 'script,style,option,textarea,input,.creature-svg,[data-plain-emoji],.i3d';
let map = null, re = null;

export const icon3dSrc = (emoji) => {
  const name = map?.[String(emoji).replace(/\uFE0F/g, '')];
  return name ? `/icons-3d/${name}.webp` : null;
};

function icon(emoji) {
  const src = icon3dSrc(emoji);
  const box = document.createElement('span'); box.className = 'i3d'; box.setAttribute('aria-hidden', 'true');
  box.style.setProperty('--ji', `url("${src}")`);
  // Continúa la animación donde iba: repintar la pantalla no produce saltos.
  box.style.setProperty('--ji-d', (-(performance.now() / 1000)).toFixed(2) + 's');
  const img = document.createElement('img'); img.src = src; img.alt = ''; img.decoding = 'async';
  img.addEventListener('error', () => box.replaceWith(document.createTextNode(emoji)), { once: true });
  box.append(img); return box;
}

export function iconize3d(root) {
  if (!re || !root) return;
  if (root.nodeType === Node.TEXT_NODE ? root.parentElement?.closest(SKIP) : root.closest?.(SKIP)) return;
  const texts = [];
  if (root.nodeType === Node.TEXT_NODE) texts.push(root);
  else {
    const walk = document.createTreeWalker(root, NodeFilter.SHOW_TEXT, { acceptNode: (n) => n.parentElement?.closest(SKIP) ? NodeFilter.FILTER_REJECT : NodeFilter.FILTER_ACCEPT });
    while (walk.nextNode()) texts.push(walk.currentNode);
  }
  for (const node of texts) {
    const parts = node.data.split(re); if (parts.length < 2) continue;
    node.replaceWith(...parts.map((part, i) => i % 2 ? icon(part) : part).filter((part) => part !== '' && part !== undefined));
  }
}

export async function mountIcons3d(root) {
  try {
    const response = await fetch('/icons-3d/map.json'); if (!response.ok) return false;
    map = await response.json();
  } catch { return false; }
  re = new RegExp('(' + Object.keys(map).sort((a, b) => b.length - a.length).join('|') + ')\\uFE0F?', 'u');
  iconize3d(root);
  new MutationObserver((list) => {
    for (const change of list) for (const node of change.addedNodes) if (node.isConnected && (node.nodeType === 1 || node.nodeType === 3)) iconize3d(node);
  }).observe(root, { childList: true, subtree: true });
  return true;
}
