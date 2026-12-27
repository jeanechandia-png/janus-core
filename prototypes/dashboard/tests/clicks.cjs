const { chromium } = require(process.env.PLAYWRIGHT_MODULE || 'playwright');
(async()=>{const b=await chromium.launch({...(process.env.CHROME_PATH ? { executablePath: process.env.CHROME_PATH } : {}), args:['--no-sandbox']});
const p=await (await b.newContext({viewport:{width:1194,height:834}})).newPage(); const errs=[];p.on('pageerror',e=>errs.push(String(e)));
await p.route('**/api.open-meteo.com/**',r=>r.abort());
await p.goto('file://' + require('path').resolve(process.env.DASH_FILE || require('path').join(__dirname, '../dist/Janus-A-Obsidiana-interactivo.html')));await p.waitForTimeout(400);
const L=[];const t=async(n,f)=>{try{await f();await p.waitForTimeout(300);L.push(n+': '+await p.evaluate(()=>location.hash+' | '+document.title));}catch(e){L.push(n+' FALLO '+e.message.split('\n')[0]);}};
await t('clima desde portada', ()=>p.click('.jh-card[data-go=clima]'));
const ver=async(sel)=>{const e=p.locator(sel).first();await e.waitFor({state:'attached'});for(let i=0;i<30&&!await e.isVisible();i++){const m=p.locator('.pt-sig:not([hidden]) .pt-mas-b');if(!await m.isVisible())break;await m.click();await p.waitForTimeout(80);}await e.waitFor();return e;};
const pulsa=async(sel)=>(await ver(sel)).click();
await t('hora 17h', ()=>p.evaluate(()=>{location.hash='#clima/h17'}));
await t('métrica lluvia', ()=>pulsa('[data-act=clMetric][data-arg=r]'));
await t('día 3', ()=>pulsa('[data-act=clDay][data-arg="3"]'));
await t('slider lluvia 80', ()=>p.$eval('input[data-set=rainBad]',e=>{e.value=80;e.dispatchEvent(new Event('input',{bubbles:true}));e.dispatchEvent(new Event('change',{bubbles:true}))}));
L.push('  sugerencia tras umbral 80: '+await p.$eval('.sug',e=>e.textContent));
await t('volver', ()=>p.click('.back'));
L.push('  clima en portada: '+await p.$eval('.jh-card[data-go=clima]',e=>e.textContent));
await t('prioridades', ()=>p.click('.jh-nav > [data-go=prioridades]'));
await t('atendido', ()=>pulsa('[data-act=mail]'));
await t('Esc', ()=>p.keyboard.press('Escape'));
L.push('  navegación principal: '+await p.locator('.jh-nav > *').count());
await t('clientes desde portada', ()=>p.click('.jh-nav > [data-go=clientes]'));
// Una pestaña, una pantalla: se vuelve a la portada y se entra por su botón, el de abajo o el de «Más», como la persona.
const tab=async(r)=>{await p.evaluate(()=>{location.hash='#dashboard'});await p.locator('.jh-nav').waitFor();const v=p.locator('.jh-shell>.jh-nav>[data-go='+r+']');if(await v.count()&&await v.first().isVisible())await v.first().click();else{await p.click('.jh-more summary');await p.locator('.jh-more-list [data-go='+r+']').first().click();}await p.locator('#view .vb-'+r).waitFor();};
await t('tab janus', ()=>tab('janus'));
await t('aprobar', ()=>pulsa('[data-act=appr]'));
await t('Mi día añadir', async()=>{await tab('dia');await (await ver('[data-f=evT]')).fill('Prueba');await pulsa('[data-act=evAdd]');});
L.push('  eventos personal: '+await p.$eval('.vb-dia .cd >> nth=0',e=>e.querySelector('.mt').textContent));
await t('reload persiste', ()=>p.reload());
L.push('  tras recarga: '+await p.$eval('.vb-dia .cd >> nth=0',e=>e.querySelector('.mt').textContent));
await t('lo añadido sigue tras recargar', async()=>{if(!(await p.locator('.vb-dia').textContent()).includes('Prueba'))throw new Error('no está el evento');});
console.log(L.join('\n'));console.log(errs.length?'ERRORES '+errs.join('|'):'sin errores JS');await b.close();
// Este smoke debe FALLAR en CI ante un clic roto o error de ejecución; la versión anterior solo imprimía FALLO y devolvía exit 0.
if (errs.length || L.some(line => line.includes(' FALLO '))) { console.error('JANUS: navegación o control funcional fallido'); process.exitCode = 1; }
})();
