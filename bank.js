const CATS=()=>[...D.env.map(e=>e.n),'Loyer','Abonnement','Récurrent','Revenu','Autre','Entre mes comptes'];
const REGLES=[[/carrefour|leclerc|lidl|auchan|intermarch|monoprix|aldi/i,'Courses'],[/restau|mcdo|burger|uber ?eats|deliveroo/i,'Restos'],[/sncf|tcl|totalenergies|uber|essence/i,'Transport']];
const choix=o=>`<select data-cat="${o.id}">${[...new Set([o.c,...CATS()])].map(c=>`<option ${c===(o.int?'Entre mes comptes':o.c)?'selected':''}>${esc(c)}</option>`).join('')}</select>`;
const api=async body=>{const{data,error}=await sb.functions.invoke('banque',{body});if(error){const d=await error.context?.json?.().catch(()=>null);throw Error(d?.erreur||error.message)}return data};
async function relier(motif){try{
 const{banques}=await api({action:'banques'}),b=banques.find(x=>new RegExp(motif,'i').test(x.name));if(!b)return alert('Banque introuvable');
 const state=crypto.randomUUID();localStorage.setItem('eb',JSON.stringify({state,motif}));
 location.href=(await api({action:'auth',nom:b.name,duree:b.maximum_consent_validity,state})).url}catch(e){alert(e.message)}}
async function retour(){const q=new URLSearchParams(location.search),code=q.get('code'),s=JSON.parse(localStorage.getItem('eb')||'{}');
 if(!code||q.get('state')!==s.state)return;history.replaceState(null,'',location.pathname);
 const r=await api({action:'session',code}),nom=s.motif==='bourso'?'Boursorama':'Crédit Agricole';
 D.bank=[...(D.bank||[]).filter(b=>b.nom!==nom),{nom,comptes:r.accounts.filter(a=>a.cash_account_type!=='CARD').map(a=>a.uid),solde:0}];
 await save();await synchro()}
const ecart=(a,b)=>Math.abs(new Date(a)-new Date(b))/864e5;
async function synchro(){try{
 const recus=[],n={};
 for(const b of D.bank||[]){let total=0;
  for(const uid of b.comptes){const r=await api({action:'donnees',uid,depuis:mois()+'-01'});
   const s=['CLBD','ITBD'].map(t=>r.balances.find(x=>x.balance_type===t)).find(Boolean)||r.balances[0];total+=+s?.balance_amount.amount||0;
   for(const x of r.transactions){const t=x.credit_debit_indicator==='CRDT'?'rev':'dep',att=x.status==='PDNG';if(att&&t==='rev')continue;
    const m=Math.abs(+x.transaction_amount.amount),d=x.booking_date||x.transaction_date||x.value_date||jour(),lib=(x.remittance_information||[]).join(' ')||(t==='dep'?x.creditor:x.debtor)?.name||b.nom;
    let k=uid+'|'+(x.entry_reference||[d,m,t,lib].join('|'));n[k]=(n[k]||0)+1;k+='#'+n[k];recus.push({k,uid,t,m,d,lib,att,mo:b.nom})}}
  b.solde=total}
 // Les opérations en attente sont reconstruites à chaque synchronisation
 D.ops=D.ops.filter(o=>!(o.imp&&o.att));D.ops.forEach(o=>{if(o.att){delete o.eb;delete o.att}});
 for(const x of recus){if((D.vu||[]).includes(x.k)||D.ops.some(o=>o.eb===x.k))continue;
  const man=D.ops.find(o=>!o.eb&&o.t===x.t&&o.m===x.m&&ecart(o.d,x.d)<=5);if(man){man.eb=x.k;man.att=x.att;continue}
  const r=D.rec.find(r=>r.fait!==mois()&&r.t===x.t&&r.m===x.m&&x.d.startsWith(mois()));if(r)r.fait=mois();
  const c=r?(r.t==='rev'?'Revenu':'Récurrent'):(D.regles||{})[x.lib]||(x.t==='rev'?'Revenu':REGLES.find(([re])=>re.test(x.lib))?.[1]||'Autre');
  D.ops.push({...x,id:id(),eb:x.k,imp:true,rid:r?.id,c,int:c==='Entre mes comptes'})}
 for(const a of D.ops.filter(o=>o.imp&&o.t==='dep'&&!o.int)){const z=D.ops.find(o=>o.imp&&o.t==='rev'&&!o.int&&o.uid!==a.uid&&o.m===a.m&&ecart(o.d,a.d)<=3);if(z)a.int=z.int=true}
 // Le solde de la banque fait foi ; la formule du prévisionnel ne change pas
 for(const x of D.bank||[])fixer(x.nom,x.solde);
 D.sync=Date.now();await save()}catch(e){alert('Synchronisation impossible : '+e.message)}}
const COMPTES=['Boursorama','Crédit Agricole'];
const mouv=n=>{const re=n==='Boursorama'?/Bourso/:/CA|Agricole/,l=D.ops.filter(o=>!o.int&&re.test(o.mo));return som(l.filter(o=>o.t==='rev'))-som(l.filter(o=>o.t==='dep'&&passe(o)))};
const soldeDe=n=>(D.cb?.[n]||0)+mouv(n);
// Le total des comptes alimente le solde actuel ; la formule ne change pas
function fixer(n,v){D.cb={...D.cb,[n]:Math.round((v-mouv(n))*100)/100};D.base=COMPTES.reduce((s,c)=>s+(D.cb[c]||0),0)}
function regler(n){const s=prompt('Solde actuel '+n+' (€), cagnottes comprises');if(s===null)return;fixer(n,num(s));save()}
const lieu=(k,i,x)=>`<p><select data-lieu="${k}" data-n="${i}"><option value="">Compte à choisir</option>${COMPTES.map(c=>`<option ${x.compte===c?'selected':''}>${c}</option>`).join('')}</select></p>`;
document.addEventListener('change',e=>{const{lieu:k,n}=e.target.dataset;if(!k)return;D[k][n].compte=e.target.value;save()});
const accueil=vues.Accueil;
vues.Accueil=()=>accueil()+`<h2>Mes comptes</h2><div class="cartes">${COMPTES.map(n=>{const lie=(D.bank||[]).some(x=>x.nom===n),connu=D.cb?.[n]!==undefined,cag=som(D.cag.filter(g=>g.compte===n));
return`<div class="carte"><span>${n}</span><b>${connu?eur(soldeDe(n)):'À saisir'}</b><span>${cag?`Cagnottes ${eur(cag)}, disponible ${eur(soldeDe(n)-cag)}`:''}</span>${lie?'<span>Mis à jour par la banque</span>':`<button onclick="regler('${n}')">Saisir le solde</button>`}</div>`}).join('')}</div>
<p><button class="go" onclick="synchro()">Synchroniser</button> <button onclick="relier('bourso')">Relier Bourso</button> <button onclick="relier('charente')">Relier Crédit Agricole</button></p><small>${D.sync?'Dernière synchronisation : '+new Date(D.sync).toLocaleString('fr-FR'):''}</small>`;
let vue='';const dessiner=draw;
draw=()=>{dessiner();const neuf=vue!==page;vue=page;const v=$('#v');v.classList.remove('entre');if(!neuf)return;void v.offsetWidth;v.classList.add('entre');
 const g=$('.big');if(!g||matchMedia('(prefers-reduced-motion:reduce)').matches)return;const fin=calc().prev,t0=performance.now();
 const pas=t=>{const p=Math.min(1,(t-t0)/700);g.textContent=eur(fin*(1-(1-p)**3));if(p<1)requestAnimationFrame(pas)};requestAnimationFrame(pas)};
document.addEventListener('change',e=>{const i=e.target.dataset.cat;if(!i)return;const o=D.ops.find(o=>o.id===i),c=e.target.value;o.int=c==='Entre mes comptes';if(!o.int)o.c=c;D.regles={...D.regles,[o.lib]:c};save()});
async function banque(){if(!sb)return;try{await retour()}catch(e){alert(e.message)}if(D.bank?.length&&Date.now()-(D.sync||0)>216e5)synchro()}
