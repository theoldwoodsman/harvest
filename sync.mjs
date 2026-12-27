// Optional authenticated household sync. No requests are made until configured.
const copy=x=>x===undefined?undefined:JSON.parse(JSON.stringify(x));
const same=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
const object=x=>x!==null&&typeof x==='object'&&!Array.isArray(x);
export const sharedState=s=>({schema:s.schema,plans:s.plans,recipes:s.recipes});
// Three-way merge: independent edits combine; overlapping edits require a choice.
export function mergeShared(base,local,remote,prefer='local'){
  const conflicts=[];
  function merge(b,l,r,path){
    if(same(l,r))return copy(l);if(same(l,b))return copy(r);if(same(r,b))return copy(l);
    if(object(b)&&object(l)&&object(r)){
      const out={};for(const key of new Set([...Object.keys(b),...Object.keys(l),...Object.keys(r)])){
        if(['__proto__','constructor','prototype'].includes(key))throw Error('Unsupported data key.');
        const v=merge(b[key],l[key],r[key],`${path}/${key}`);if(v!==undefined)out[key]=v;
      }return out;
    }
    if(Array.isArray(b)&&Array.isArray(l)&&Array.isArray(r)){
      const byId=a=>a.every(x=>object(x)&&typeof x.id==='string');
      if(byId(b)&&byId(l)&&byId(r)){
        const bm=new Map(b.map(x=>[x.id,x])),lm=new Map(l.map(x=>[x.id,x])),rm=new Map(r.map(x=>[x.id,x]));
        return [...new Set([...r.map(x=>x.id),...l.map(x=>x.id)])].map(id=>merge(bm.get(id),lm.get(id),rm.get(id),`${path}/${id}`)).filter(x=>x!==undefined);
      }
      if(b.length===l.length&&l.length===r.length&&path.endsWith('/schedule'))return l.map((v,i)=>merge(b[i],v,r[i],`${path}/${i}`));
    }
    conflicts.push(path);return copy(prefer==='local'?l:r);
  }
  return {value:merge(base,local,remote,''),conflicts};
}
export class HouseholdSync{
  constructor({getShared,applyShared,validate,onStatus}){
    this.getShared=getShared;this.applyShared=applyShared;this.validate=validate;this.onStatus=onStatus;
    this.config=this.load('harvest-cloud-config');this.session=this.load('harvest-cloud-session');this.meta=this.load('harvest-cloud-meta');this.busy=false;this.status='Local only';this.conflict=null;
    if(this.meta?.userId!==this.session?.user?.id)this.meta=null;
    this.timer=setInterval(()=>this.tick(),6000);globalThis.addEventListener?.('online',()=>this.tick());
    this.status=this.meta?'Waiting to sync':'Local only';
  }
  load(key){try{return JSON.parse(localStorage.getItem(key)||'null');}catch{return null;}}
  save(key,value){localStorage.setItem(key,JSON.stringify(value));}
  setStatus(s){this.status=s;this.onStatus?.(s);}
  configure(url,key){
    const u=new URL(url);if(u.protocol!=='https:'||!/^[-a-z0-9]+\.supabase\.co$/.test(u.hostname)||u.pathname!=='/')throw Error('Use your https://PROJECT.supabase.co project URL.');
    key=key.trim();if(!key.startsWith('sb_publishable_')||key.length<25)throw Error('Use a Supabase publishable key (sb_publishable_…), never a secret or service-role key.');
    if(this.session||this.meta)throw Error('Sign out before changing project settings.');
    this.config={url:u.origin,key};this.save('harvest-cloud-config',this.config);this.setStatus('Cloud configured; sign in to share');
  }
  async request(path,body,authenticated=true){
    if(!this.config)throw Error('Configure your household service first.');
    if(authenticated)await this.refresh();
    const controller=new AbortController();const timer=setTimeout(()=>controller.abort(),15000);
    try{
      const headers={'Content-Type':'application/json',apikey:this.config.key};if(authenticated&&this.session)headers.Authorization=`Bearer ${this.session.access_token}`;
      const res=await fetch(this.config.url+path,{method:'POST',headers,body:JSON.stringify(body),signal:controller.signal,credentials:'omit',referrerPolicy:'no-referrer'});
      const data=await res.json().catch(()=>({}));if(!res.ok)throw Error(data.msg||data.message||data.error_description||'Household service unavailable.');return data;
    }finally{clearTimeout(timer);}
  }
  async refresh(){
    if(!this.session)throw Error('Sign in to sync your household.');
    if(this.session.expires_at>Date.now()/1000+90)return;
    const data=await this.request('/auth/v1/token?grant_type=refresh_token',{refresh_token:this.session.refresh_token},false);
    this.storeSession(data);
  }
  storeSession(data){if(!data.access_token||!data.user?.id)throw Error('Please confirm your email, then sign in.');this.session={...data,expires_at:Date.now()/1000+data.expires_in};this.save('harvest-cloud-session',this.session);}
  async signIn(email,password,register=false){
    const path=register?'/auth/v1/signup':'/auth/v1/token?grant_type=password';
    const data=await this.request(path,{email,password},false);
    if(!data.access_token)return 'Check your email to confirm your account, then return here and sign in.';
    this.storeSession(data);this.setStatus('Signed in; choose a household');return 'Signed in. Create, join, or open your household below.';
  }
  async recover(email){return this.request('/auth/v1/recover',{email},false);}
  async signOut(){
    // Cancel any result still in flight before changing identities.
    this.epoch=(this.epoch||0)+1;this.session=null;this.meta=null;this.conflict=null;
    localStorage.removeItem('harvest-cloud-session');localStorage.removeItem('harvest-cloud-meta');this.setStatus('Local only');
  }
  rpc(name,body={}){return this.request(`/rest/v1/rpc/${name}`,body);}
  async attach(record){
    const document=this.validate(record.document);this.applyShared(document);
    this.meta={householdId:record.id,revision:record.revision,base:copy(document),userId:this.session.user.id,invite:record.invite||null,owner:record.owner===this.session.user.id};
    this.save('harvest-cloud-meta',this.meta);this.conflict=null;this.setStatus('Household up to date');
  }
  async create(){if(this.meta)throw Error('A household is already connected.');const document=this.getShared();const record=await this.rpc('harvest_create',{p_document:document});await this.attach(record);}
  async join(code){if(this.meta)throw Error('A household is already connected.');const record=await this.rpc('harvest_join',{p_invite:code.trim()});await this.attach(record);}
  async open(){if(this.meta)throw Error('A household is already connected.');const record=await this.rpc('harvest_read');if(!record)throw Error('This account has not joined a household yet.');await this.attach(record);}
  async rotateInvite(){const code=await this.rpc('harvest_rotate_invite');this.meta.invite=code;this.save('harvest-cloud-meta',this.meta);return code;}
  changed(){if(this.meta){this.setStatus('Changes saved here; sync pending');clearTimeout(this.debounce);this.debounce=setTimeout(()=>this.tick(),900);}}
  async tick(){
    if(!this.meta||!this.session||this.busy||this.conflict)return;
    if(globalThis.navigator?.onLine===false){this.setStatus('Offline; changes saved here');return;}
    const epoch=this.epoch||0;const meta=this.meta;this.busy=true;
    try{
      const record=await this.rpc('harvest_read');if(epoch!==(this.epoch||0)||this.meta!==meta)return;
      if(!record||record.id!==meta.householdId)throw Error('Household access changed; sign out and reconnect.');
      const remote=this.validate(record.document);
      if(record.revision!==meta.revision){
        const local=this.getShared();const result=mergeShared(meta.base,local,remote);
        if(result.conflicts.length){this.conflict={remote,revision:record.revision,paths:result.conflicts};this.setStatus('Shared edits need your review');return;}
        const merged=this.validate(result.value);this.applyShared(merged);meta.base=copy(remote);meta.revision=record.revision;this.save('harvest-cloud-meta',meta);
      }
      const snapshot=copy(this.getShared());
      if(!same(snapshot,meta.base)){
        this.setStatus('Syncing household…');
        const revision=await this.rpc('harvest_write',{p_expected:meta.revision,p_document:snapshot});
        if(epoch!==(this.epoch||0)||this.meta!==meta)return;
        if(revision===null){this.setStatus('Another edit arrived; retrying shortly');return;}
        meta.revision=revision;meta.base=snapshot;this.save('harvest-cloud-meta',meta);
      }
      this.setStatus(same(this.getShared(),meta.base)?'Household up to date':'Changes saved here; sync pending');
    }catch(e){if(epoch===(this.epoch||0))this.setStatus(`Saved here; sync unavailable: ${e.name==='AbortError'?'request timed out':e.message}`);}
    finally{this.busy=false;}
  }
  resolve(prefer){
    if(!this.conflict)return;const c=this.conflict;const value=this.validate(mergeShared(this.meta.base,this.getShared(),c.remote,prefer).value);
    this.applyShared(value);this.meta.base=copy(c.remote);this.meta.revision=c.revision;this.save('harvest-cloud-meta',this.meta);this.conflict=null;this.setStatus('Conflict resolved; syncing');this.tick();
  }
}
