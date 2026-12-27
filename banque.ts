const SITE='https://glenn-mam.github.io',RETOUR=SITE+'/Cap_Budget/',API='https://api.enablebanking.com';
const CORS={'Access-Control-Allow-Origin':SITE,'Access-Control-Allow-Headers':'authorization, x-client-info, apikey, content-type'};
const b64=(u:Uint8Array)=>btoa(String.fromCharCode(...u)).replace(/\+/g,'-').replace(/\//g,'_').replace(/=+$/,'');
const txt=(o:unknown)=>b64(new TextEncoder().encode(JSON.stringify(o)));
async function jwt(){
  const pem=Deno.env.get('EB_PRIVATE_KEY')!.replace(/-----[^-]+-----|\\n|\s/g,'');
  const cle=await crypto.subtle.importKey('pkcs8',Uint8Array.from(atob(pem),c=>c.charCodeAt(0)),{name:'RSASSA-PKCS1-v1_5',hash:'SHA-256'},false,['sign']);
  const iat=Math.floor(Date.now()/1000);
  const corps=txt({typ:'JWT',alg:'RS256',kid:Deno.env.get('EB_APP_ID')})+'.'+txt({iss:'enablebanking.com',aud:'api.enablebanking.com',iat,exp:iat+600});
  return corps+'.'+b64(new Uint8Array(await crypto.subtle.sign('RSASSA-PKCS1-v1_5',cle,new TextEncoder().encode(corps))));
}
async function eb(chemin:string,body?:unknown){
  const r=await fetch(API+chemin,{method:body?'POST':'GET',headers:{Authorization:'Bearer '+await jwt(),'Content-Type':'application/json'},body:body?JSON.stringify(body):undefined});
  const d=await r.json();
  if(!r.ok)throw new Error(d.message||'Erreur Enable Banking '+r.status);
  return d;
}
const rep=(d:unknown,status=200)=>new Response(JSON.stringify(d),{status,headers:{...CORS,'Content-Type':'application/json'}});
Deno.serve(async req=>{
  if(req.method==='OPTIONS')return new Response('ok',{headers:CORS});
  // Seul un utilisateur connecté passe (la clé publique seule ne suffit pas)
  const u=await fetch(Deno.env.get('SUPABASE_URL')+'/auth/v1/user',{headers:{Authorization:req.headers.get('Authorization')||'',apikey:Deno.env.get('SUPABASE_ANON_KEY')!}});
  if(!u.ok)return rep({erreur:'Non connecté'},401);
  try{
    const p=await req.json();
    if(p.action==='banques')return rep({banques:(await eb('/aspsps?country=FR')).aspsps});
    if(p.action==='auth'){
      const s=Math.min(p.duree||7776000,15552000)-60;
      return rep(await eb('/auth',{access:{valid_until:new Date(Date.now()+s*1000).toISOString()},aspsp:{name:p.nom,country:'FR'},state:p.state,redirect_url:RETOUR,psu_type:'personal'}));
    }
    if(p.action==='session')return rep(await eb('/sessions',{code:p.code}));
    if(p.action==='donnees'){
      const base='/accounts/'+encodeURIComponent(p.uid),transactions:unknown[]=[];
      let suite='';
      do{
        const r=await eb(base+'/transactions?date_from='+encodeURIComponent(p.depuis)+(suite?'&continuation_key='+encodeURIComponent(suite):''));
        transactions.push(...r.transactions);suite=r.continuation_key||'';
      }while(suite);
      return rep({transactions,balances:(await eb(base+'/balances')).balances});
    }
    return rep({erreur:'Action inconnue'},400);
  }catch(e){return rep({erreur:(e as Error).message},400)}
});
