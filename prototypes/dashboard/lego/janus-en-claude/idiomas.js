'use strict';
/* ---- Idiomas: los dos medallones aprobados, a la vista en cualquier tamaño ----
 * En la tablet los pone apps/pwa/language-buttons.js; aquí no hay servidor, así que van con su imagen dentro.
 * Misma clave y mismo aviso: cambiar aquí o allí es lo mismo. */
const ecLangs = () => '<div class="janus-language-switch ec-langs" role="group" aria-label="Idioma / Taal">' + [['nl', 'Nederlands', IMG.nl], ['es', 'Español', IMG.es]].map(([id, name, src]) => { const on = (id === 'nl') === escNl(); return '<button type="button" class="janus-language-button' + (on ? ' is-lit' : '') + '" data-act="ecLang" data-arg="' + id + '" data-language="' + id + '" aria-label="' + name + '" aria-pressed="' + on + '"><img src="' + src + '" width="44" height="44" alt=""></button>'; }).join('') + '</div>';
const ecLangSet = () => { document.documentElement.lang = escNl() ? 'nl' : 'es'; };
SALA_ACTS.ecLang = (id) => { localStorage.setItem('janus.language.founder', id === 'nl' ? 'nl' : 'es'); ecLangSet(); document.dispatchEvent(new CustomEvent('janus:language-changed', { detail: { scope: 'founder', language: id } })); void ecBrief(false); };
ecLangSet();
