'use strict';
// Acceso tipo app para iPhone y iPad con el logo aprobado: un perfil de iOS con un único icono de pantalla de inicio.
// Uso: node lego/janus-app/perfil.cjs <https://direccion> <salida.mobileconfig> [nombre] [icono.png]
// La dirección es privada de cada persona: se pasa al generar y nunca se guarda en el repositorio.
const fs = require('fs'), path = require('path'), crypto = require('crypto');
const ICONO = path.join(__dirname, '../../../../apps/pwa/icons/janus-icon-180.png'); // el medallón aprobado, byte a byte
const x = (v) => String(v).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
const uuid = (s) => { const h = crypto.createHash('sha256').update(s).digest('hex'); return [h.slice(0, 8), h.slice(8, 12), '5' + h.slice(13, 16), 'a' + h.slice(17, 20), h.slice(20, 32)].join('-').toUpperCase(); };
function perfil({ url, nombre = 'JANUS', icono = ICONO }) {
  const u = new URL(url); if (u.protocol !== 'https:') throw new Error('La dirección debe ser https');
  const png = fs.readFileSync(icono); if (png.readUInt32BE(0) !== 0x89504e47) throw new Error('El icono debe ser PNG');
  const id = 'group.infinityseed.' + (nombre.toLowerCase().replace(/[^a-z0-9]+/g, '-') || 'app'), s = (k, v) => '<key>' + k + '</key><string>' + x(v) + '</string>\n', b = (k, v) => '<key>' + k + '</key><' + v + '/>\n';
  return '<?xml version="1.0" encoding="UTF-8"?>\n<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">\n<plist version="1.0">\n<dict>\n' +
    '<key>PayloadContent</key>\n<array>\n<dict>\n' + s('PayloadType', 'com.apple.webClip.managed') + '<key>PayloadVersion</key><integer>1</integer>\n' + s('PayloadIdentifier', id + '.icono') + s('PayloadUUID', uuid(id + '.icono ' + u.href)) + s('PayloadDisplayName', nombre) +
    s('Label', nombre) + s('URL', u.href) + '<key>Icon</key>\n<data>\n' + png.toString('base64').replace(/.{76}/g, '$&\n') + '\n</data>\n' + b('IsRemovable', 'true') + b('Precomposed', 'true') + b('FullScreen', 'false') + '</dict>\n</array>\n' +
    s('PayloadType', 'Configuration') + '<key>PayloadVersion</key><integer>1</integer>\n' + s('PayloadIdentifier', id) + s('PayloadUUID', uuid(id + ' ' + u.href)) + s('PayloadDisplayName', nombre) + s('PayloadOrganization', 'InfinitySeed Group') +
    s('PayloadDescription', 'Pone el icono de ' + nombre + ' en la pantalla de inicio. No cambia nada más.') + b('PayloadRemovalDisallowed', 'false') + '</dict>\n</plist>\n';
}
module.exports = { perfil, ICONO };
if (require.main === module) { const [, , url, out, nombre, icono] = process.argv; fs.writeFileSync(out, perfil({ url, nombre, icono })); console.log('ok', out); }
