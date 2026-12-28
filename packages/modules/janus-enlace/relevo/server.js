'use strict';
// Entrada para el hosting (Node.js). Todo lo demás vive en relevo.mjs.
const { join } = require('node:path');
const { homedir } = require('node:os');
import('./relevo.mjs').then(({ createRelevo }) => {
  const host = process.env.JANUS_ENLACE_HOST || 'janus.infinityseed.group';
  createRelevo({ host, publicDir: join(__dirname, 'publico'), ownerPath: join(homedir(), '.janus-enlace', `${host}.json`) })
    .listen(process.env.PORT || 3000);
}).catch((error) => { console.error(error); process.exit(1); });
