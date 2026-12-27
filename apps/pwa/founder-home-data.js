import { authHeaders, sessionToken } from './founder-session.js';
import { currentLanguage } from './language-buttons.js';

// No new data store: this projection is memory-only and restricted to the current Founder session.
export function homeCardLines(data, language='es') {
  const nl=language==='nl', t=(es,n)=>nl?n:es;
  const unavailable=t('Sin datos verificados','Geen geverifieerde gegevens');
  if (!data?.ok) return {dia:[unavailable],prioridades:[unavailable],ingresos:[unavailable],clientes:[unavailable]};
  const items=Array.isArray(data.agenda?.items)?data.agenda.items:[];
  const agenda=items.map(item=>[item.time,item.text].filter(Boolean).join(' · '));
  const names={google:'Google',iphone:'iPhone'}, linked=(data.agenda?.calendars?.connected||[]).filter(key=>names[key]), stale=(data.agenda?.calendars?.stale||[]).filter(key=>names[key]);
  const agendaNote=!linked.length?t('Agenda propia de JANUS · conecta Google y el iPhone en ☰ → Conexiones','Eigen JANUS-agenda · verbind Google en de iPhone via ☰ → Verbindingen')
    :stale.length?t('Sin actualizar ahora: ','Nu niet bijgewerkt: ')+stale.map(key=>names[key]).join(', '):['JANUS',...linked.map(key=>names[key])].join(' · ');
  const feeds=data.feeds, approvals=data.approvals;
  // Lo que hay que pagar en los próximos días va primero.
  const due=(Array.isArray(data.payments)?data.payments:[]).slice(0,2).map(item=>{
    const n=item.daysLeft, when=n<0?t('atrasado','te laat'):n===0?t('hoy','vandaag'):n===1?t('mañana','morgen'):t('en '+n+' días','over '+n+' dagen');
    return t('Pago ','Betaling ')+when+': '+[item.name,item.amount].filter(Boolean).join(' · ');
  });
  const mail=data.mail;
  // El seguimiento va primero: quién espera respuesta y desde cuándo.
  const waiting=(Array.isArray(mail?.next)?mail.next:[]).slice(0,2).map(item=>'✉ '+(item.days>0?t(item.days+(item.days===1?' día':' días')+' sin responder',item.days+(item.days===1?' dag':' dagen')+' onbeantwoord'):item.state==='new'?t('Nuevo','Nieuw'):t('Por responder','Te beantwoorden'))+' · '+[item.from,item.subject].filter(Boolean).join(': '));
  const priorities=[...waiting,...due];
  if(mail && Number.isSafeInteger(mail.unread) && Number.isSafeInteger(mail.priority)) priorities.push(t('Correos prioritarios: ','Prioriteitsmail: ')+mail.priority+' · '+t('sin leer: ','ongelezen: ')+mail.unread+(mail.stale?t(' · revisa un buzón',' · controleer een mailbox'):''));
  else if(data.mail===null) priorities.push(t('Correo sin conectar · ☰ → Conexiones','E-mail niet verbonden · ☰ → Verbindingen'));
  if(Number.isSafeInteger(approvals?.pending)) priorities.push(t('Aprobaciones: ','Goedkeuringen: ')+approvals.pending);
  if(Number.isSafeInteger(feeds?.newRequests)) priorities.push(t('Solicitudes nuevas: ','Nieuwe aanvragen: ')+feeds.newRequests+' ('+feeds.connected+'/'+feeds.total+')');
  else priorities.push(t('Solicitudes externas sin verificar','Externe aanvragen niet geverifieerd'));
  const rev=data.revenue;
  const revenue=rev?.verified===true && rev.currency==='EUR' && Number.isSafeInteger(rev.minor)
    ? [new Intl.NumberFormat(nl?'nl-NL':'es-NL',{style:'currency',currency:'EUR'}).format(rev.minor/100),
       t('Ventas registradas con justificante · ','Geboekte omzet met bewijs · ')+rev.from+' – '+rev.to]
    : [unavailable,t('Contabilidad EUR: sin asientos verificados suficientes','EUR-boekhouding: onvoldoende geverifieerde boekingen')];
  return {dia:[...(agenda.length?agenda:[linked.length?t('Nada más para hoy','Niets meer voor vandaag'):t('Sin citas pendientes en JANUS','Geen openstaande afspraken in JANUS')]),agendaNote],prioridades:priorities,ingresos:revenue,clientes:[Number.isSafeInteger(feeds?.newRequests)?t('Solicitudes nuevas: ','Nieuwe aanvragen: ')+feeds.newRequests+' ('+feeds.connected+'/'+feeds.total+')':unavailable,t('Solicitudes no equivalen a clientes confirmados','Aanvragen zijn geen bevestigde klanten')]};
}
export function mountFounderHomeData() {
  let data=null, token='', generation=0, pending=false, checkedAt=0;
  const cards=['dia','prioridades','ingresos','clientes'];
  const signatures=new WeakMap();
  // Solo líneas enteras: la que no cabe se guarda para la pestaña, nunca se ve cortada por la mitad.
  function fit(node) {
    // En la portada, dos líneas como mucho; el resto se lee al abrir la tarjeta.
    const home=node.classList.contains('jh-card-body'), lines=[...node.children]; lines.forEach((line,i)=>{line.hidden=home&&i>1;});
    for(let i=lines.length-1;i>0&&node.clientHeight&&node.scrollHeight>node.clientHeight+1;i--)lines[i].hidden=true;
  }
  addEventListener('resize',()=>{for(const node of document.querySelectorAll('[data-home-card="prioridades"] .jh-card-body'))fit(node);});
  function paint() {
    const lang=currentLanguage('founder');
    const mine=token && token===sessionToken(), valid=mine && Date.now()-checkedAt<600000;
    // Mientras Janus arranca no se dice «sin datos»: se dice lo que pasa, y lo último leído sigue a la vista.
    const wait=mine&&!data?[lang==='nl'?'Even laden…':'Un momento, lo estoy leyendo…']:null;
    const lines=wait?{dia:wait,prioridades:wait,ingresos:wait,clientes:wait}:homeCardLines(valid?data:null,lang);
    for(const key of cards){
      const nodes=document.querySelectorAll('[data-home-card="'+key+'"] .jh-card-body,[data-founder-live="'+key+'"]');
      for(const node of nodes){
        const values=lines[key], signature=JSON.stringify(values);
        if(signatures.get(node)===signature)continue;
        signatures.set(node,signature);
        const elements=values.map((line,i)=>{const p=document.createElement('p');p.className=i===0?'jh-empty':'jh-note';p.textContent=line;return p;});
        node.replaceChildren(...elements);
        fit(node);
      }
    }
    const counts={requests:data?.feeds?.newRequests,approvals:data?.approvals?.pending,mail:data?.mail?.unread};
    for(const node of document.querySelectorAll('[data-home-badge]')){
      const n=valid&&data?.ok?counts[node.dataset.homeBadge]:null, text=Number.isSafeInteger(n)&&n>0?(n>99?'99+':String(n)):'';
      if(node.textContent!==text)node.textContent=text;
      if(node.hidden!==!text)node.hidden=!text;
    }
  }
  async function refresh(){
    const current=sessionToken()||'';
    if(current!==token){generation++;token=current;data=null;pending=false;checkedAt=0;paint();}
    if(!token||pending||document.hidden){paint();return;}
    const id=++generation;pending=true;
    try{
      const response=await fetch('/api/founder/home-summary',{headers:authHeaders(),cache:'no-store',signal:AbortSignal.timeout(10000)});
      const body=response.ok?await response.json():null;
      if(id===generation&&token===sessionToken()){if(body?.ok===true){data=body;checkedAt=Date.now();}else if(response.status===401||response.status===403)data=null;}
    }catch{/* sin respuesta: se conserva lo último leído y se reintenta */}
    finally{if(id===generation){pending=false;paint();}}
  }
  const root=document.getElementById('app');
  if(root)new MutationObserver(paint).observe(root,{childList:true,subtree:true});
  document.addEventListener('janus:language-changed',paint);
  document.addEventListener('visibilitychange',()=>{if(!document.hidden)void refresh();});
  document.addEventListener('janus:founder-session-changed',()=>void refresh());
  let coreUp=false;
  addEventListener('janus:core-health',()=>{const up=Boolean(window.JanusGateway?.coreConnected?.());if(up&&!coreUp)void refresh();coreUp=up;});
  document.addEventListener('janus:founder-agenda-changed',()=>void refresh());
  let timer=setInterval(()=>void refresh(),30000);
  addEventListener('pagehide',()=>{clearInterval(timer);generation++;pending=false;checkedAt=0;data=null;paint();});
  addEventListener('pageshow',event=>{if(event.persisted){clearInterval(timer);timer=setInterval(()=>void refresh(),30000);void refresh();}});
  addEventListener('online',()=>void refresh());
  let readiness=null, readinessToken='', readinessBusy=false;
  function paintReadiness(){
    const target=document.querySelector('[data-integration-readiness]');
    if(!target)return;
    const nl=currentLanguage('founder')==='nl';
    const labels={verified:nl?'Geverifieerd':'Verificado',needs_auth:nl?'Autorisatie nodig':'Autorización necesaria',denied:nl?'Toegang geweigerd':'Acceso denegado',unavailable:nl?'Niet beschikbaar':'No disponible',invalid_response:nl?'Ongeldig antwoord':'Respuesta no válida',not_connected:nl?'Niet verbonden':'No conectado',stale_response:nl?'Verouderd antwoord':'Respuesta desactualizada',not_configured:nl?'Niet geconfigureerd':'No configurado'};
    const names={'gmail':'Gmail','calendar':'Google Calendar','infinity-business-assistant':'IBA','infinity-chatbox':'Infinity ChatBox','infinityseed-group':'InfinitySeed Group'};
    const valid=readinessToken&&readinessToken===sessionToken();
    const lines=valid&&readinessBusy?[nl?'Controleren…':'Comprobando…']:valid&&readiness?.ok?[new Date(readiness.checkedAt).toLocaleString(nl?'nl-NL':'es-NL'),...readiness.results.map(item=>(names[item.service]||(names[item.service.split(':')[0]]||item.service.split(':')[0])+' · '+item.service.split(':').slice(1).join(':'))+': '+(labels[item.state]||labels.unavailable))]:[nl?'Nog niet geverifieerd':'Sin comprobar'];
    if(signatures.get(target)===JSON.stringify(lines))return;
    signatures.set(target,JSON.stringify(lines));
    target.replaceChildren(...lines.map(line=>{const p=document.createElement('p');p.textContent=line;return p;}));
  }
  document.addEventListener('click',async event=>{
    if(!event.target.closest?.('[data-check-integrations]')||readinessBusy)return;
    readinessToken=sessionToken()||'';readiness=null;
    if(!readinessToken){paintReadiness();return;}
    readinessBusy=true;paintReadiness();
    try{const response=await fetch('/api/founder/integration-readiness',{method:'POST',headers:authHeaders(),cache:'no-store',signal:AbortSignal.timeout(20000)});
      if(response.ok&&readinessToken===sessionToken())readiness=await response.json();
    }catch{/* leave unverified */}
    finally{readinessBusy=false;paintReadiness();}
  });
  if(root)new MutationObserver(paintReadiness).observe(root,{childList:true,subtree:true});
  document.addEventListener('janus:language-changed',paintReadiness);
  addEventListener('pagehide',()=>{readiness=null;readinessToken='';paintReadiness();});
  void refresh();
}
