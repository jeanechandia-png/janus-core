'use strict';
/* ===== Teléfono: detección. (El tablero de widgets/botones fue RECHAZADO por Jean el 22-oct: no es un dashboard.) ===== */
const PHONE_MQ = '(max-width:47.5em),(max-height:31.25em)';
/** Teléfono tumbado: la portada es la MISMA de la tablet, a su escala (Jean, 27-12-2026). El chat sigue abriéndose entero. */
const TUMBADO_MQ = '(min-width:37.5em) and (max-height:31.25em)';
const tumbado = () => { try { return matchMedia(TUMBADO_MQ).matches; } catch (e) { return false; } };
const isPhone = () => { try { return matchMedia(PHONE_MQ).matches; } catch (e) { return false; } };
