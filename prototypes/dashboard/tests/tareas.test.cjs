const { test } = require('node:test'), assert = require('node:assert/strict'); require('../lego/janus-tareas/janus-tareas.js'); const T = globalThis.JanusTareas;
test('las tareas se apuntan, se miran, se cierran y se quitan hablando', () => {
  const casos = {
    'Apunta como tarea llamar al gestor': 'add:Llamar al gestor', 'Janus, anota una tarea: revisar la web de APG.': 'add:Revisar la web de APG', 'añade a mis tareas pagar el agua': 'add:Pagar el agua', 'pon comprar pan en mis tareas': 'add:Comprar pan', 'nueva tarea: enviar el presupuesto': 'add:Enviar el presupuesto', 'créame una tarea para llamar a Drickins': 'add:Llamar a Drickins', 'apúntame como tarea que hay que pedir hora': 'add:Hay que pedir hora', 'agrega comprar bombillas a la lista de tareas': 'add:Comprar bombillas',
    '¿Qué tareas tengo?': 'list', 'mis tareas': 'list', 'dime las tareas pendientes': 'list', '¿Cuáles son mis tareas?': 'list', '¿cuántas tareas me quedan?': 'list', 'léeme mis tareas de hoy': 'list',
    'tarea hecha: llamar al gestor': 'done:llamar al gestor', 'marca la tarea del gestor como hecha': 'done:gestor', 'ya hice la tarea de comprar pan': 'done:comprar pan', 'completa la tarea del agua': 'done:agua', 'he terminado la tarea del presupuesto': 'done:presupuesto',
    'quita la tarea del agua': 'remove:agua', 'bórrame la tarea de comprar pan': 'remove:comprar pan',
    'apunta como tarea llamar al gestor a las 5': '',
    'enciende la luz': '', 'qué tiempo hace': '', 'crea una tarea programada en el servidor de APG': '', 'recuérdame llamar mañana a las 9': '', 'haz la lista de la compra': '', 'explícame qué es una tarea': '', 'la lista de clientes': '',
  };
  for (const [dicho, quiero] of Object.entries(casos)) { const r = T.parse(dicho); assert.equal(r ? r.type + (r.text || r.query ? ':' + (r.text || r.query) : '') : '', quiero, dicho); }
});
test('encuentra la tarea aunque se diga distinta, y no elige si hay duda', () => {
  const lista = [{ id: 1, x: 'Llamar al gestor' }, { id: 2, x: 'Llamar a la clínica' }, { id: 3, x: 'Pagar el agua' }], ids = (q) => T.find(lista, q).map((t) => t.id).join();
  assert.equal(ids('gestor'), '1'); assert.equal(ids('llamada al gestor'), '1'); assert.equal(ids('llamar'), '1,2'); assert.equal(ids('el agua'), '3'); assert.equal(ids('comprar pan'), ''); assert.equal(ids('la'), '');
});
