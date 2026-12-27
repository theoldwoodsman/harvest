export const SCHEMA = 1;
export const DEFAULTS = {days:7,people:1,meals:2,calories:1600,tolerance:200,cuisines:'Mexican, Italian, Southern American',avoid:'',diet:'Any',organic:true,minimal:true,freezer:true,budget:'',store:'Both',notes:''};
export const uid = () => globalThis.crypto?.randomUUID?.() || `h-${Date.now()}-${Math.random().toString(36).slice(2)}`;
export function newPlan(settings = DEFAULTS) { return {id:uid(),name:'My meal plan',settings:{...DEFAULTS,...settings},selected:{},schedule:[],checked:{},stage:'settings',dirty:true}; }
export function newState(){const p=newPlan();return {schema:SCHEMA,theme:'dark',plans:[p],activeId:p.id,recipes:[]};}
export const total = q => (q?.eat||0)+(q?.freeze||0);
export function setQuantity(q,field,value,freezer=true){
  const n=Number(value); if(!Number.isFinite(n)||n<0||n>10000||n%1) throw Error('Use whole portions from 0 to 10,000.');
  const next={...q,[field]:n};
  if(field==='freeze') next.freezeManual=true;
  if(field==='eat'&&!next.freezeManual) next.freeze=freezer?n:0;
  return next;
}
export function makeSchedule(plan){
  const remain=Object.entries(plan.selected).map(([recipeId,q])=>({recipeId,n:q.eat}));
  const slots=[];
  for(let i=0;i<plan.settings.days*plan.settings.meals;i++){
    const available=remain.filter(x=>x.n>0);const pick=available.find(x=>x.n>=plan.settings.people)||available[0];
    if(!pick){slots.push({recipeId:'',portions:plan.settings.people});continue;}
    const portions=Math.min(pick.n,plan.settings.people);pick.n-=portions;slots.push({recipeId:pick.recipeId,portions});
  }
  return slots;
}
export function fillSelection(plan){
  const ids=Object.keys(plan.selected);if(!ids.length) return;
  ids.forEach(id=>{plan.selected[id].eat=0;});
  for(let i=0;i<plan.settings.days*plan.settings.meals;i++)plan.selected[ids[i%ids.length]].eat+=plan.settings.people;
  ids.forEach(id=>{const q=plan.selected[id];if(!q.freezeManual)q.freeze=plan.settings.freezer?q.eat:0;});
  plan.schedule=makeSchedule(plan);plan.dirty=false;
}
export function syncScheduleQuantities(plan){
  const counts=new Map(Object.keys(plan.selected).map(id=>[id,0]));
  for(const slot of plan.schedule)if(slot.recipeId&&counts.has(slot.recipeId))counts.set(slot.recipeId,counts.get(slot.recipeId)+slot.portions);
  if([...counts.values()].some(n=>n>10000))throw Error('A recipe can have at most 10,000 eat portions in one plan.');
  for(const [id,n]of counts)plan.selected[id].eat=n;
  Object.values(plan.selected).forEach(q=>{if(!q.freezeManual)q.freeze=plan.settings.freezer?q.eat:0;});
}
const UNITS={g:['g',1],gram:['g',1],grams:['g',1],kg:['g',1000],oz:['g',28.349523125],ounce:['g',28.349523125],ounces:['g',28.349523125],lb:['g',453.59237],lbs:['g',453.59237],pound:['g',453.59237],pounds:['g',453.59237],ml:['ml',1],l:['ml',1000],tsp:['ml',4.92892159375],teaspoon:['ml',4.92892159375],teaspoons:['ml',4.92892159375],tbsp:['ml',14.78676478125],tbsps:['ml',14.78676478125],tablespoon:['ml',14.78676478125],tablespoons:['ml',14.78676478125],cup:['ml',236.5882365],cups:['ml',236.5882365],count:['count',1]};
export function normalizeUnit(unit){const u=String(unit||'').trim().toLowerCase();return UNITS[u]||[u||'unspecified',1];}
export const normalizeName=s=>String(s).trim().toLowerCase().replace(/\s+/g,' ');
export function groceries(plan,recipes){
  const rows=new Map();const library=new Map(recipes.map(r=>[r.id,r]));
  for(const [id,q] of Object.entries(plan.selected)){
    const r=library.get(id);if(!r||!total(q))continue;
    for(const ingredient of r.ingredients){
      const [unit,factor]=normalizeUnit(ingredient.unit);const key=JSON.stringify([normalizeName(ingredient.name),unit]);
      if(!rows.has(key))rows.set(key,{key,name:ingredient.name,unit,amount:0,unknown:0,recipes:[]});
      const row=rows.get(key);const multiplier=total(q)/r.servings;
      if(ingredient.amount===null)row.unknown+=multiplier;else row.amount+=ingredient.amount*factor*multiplier;
      if(!row.recipes.includes(r.name))row.recipes.push(r.name);
    }
  }
  return [...rows.values()].sort((a,b)=>a.name.localeCompare(b.name));
}
export const number=n=>Number(n.toFixed(2)).toLocaleString(undefined,{maximumFractionDigits:2});
export function amountLabel(amount,unit){
  if(amount===null)return 'Amount not supplied';
  if(unit==='g'&&amount>=1000)return `${number(amount/1000)} kg`;
  if(unit==='ml'&&amount>=1000)return `${number(amount/1000)} L`;
  return `${number(amount)} ${unit==='count'?'whole':unit}`;
}
export function daySummary(plan,recipes,day){
  const slots=plan.schedule.slice(day*plan.settings.meals,(day+1)*plan.settings.meals);let calories=0,unknown=false,filled=0;
  for(const s of slots){const r=recipes.find(r=>r.id===s.recipeId);if(!r)continue;filled++;if(r.calories===null)unknown=true;else calories+=r.calories*s.portions/plan.settings.people;}
  const warnings=[];if(filled!==plan.settings.meals)warnings.push(`${plan.settings.meals-filled} meal(s) still empty`);
  if(slots.some(s=>s.recipeId&&s.portions!==plan.settings.people))warnings.push('Portions differ from the number of people');
  if(unknown)warnings.push('Some calories are unknown');
  if(!unknown&&Math.abs(calories-plan.settings.calories)>plan.settings.tolerance)warnings.push('Outside your calorie range');
  return {calories,unknown,filled,warnings};
}
export function recipeFlags(r,settings){
  const flags=[];const hay=[r.name,...r.ingredients.map(i=>i.name)].join(' ').toLowerCase();
  for(const word of settings.avoid.split(',').map(x=>x.trim().toLowerCase()).filter(Boolean))if(hay.includes(word))flags.push(`Contains “${word}”`);
  if(settings.diet!=='Any'&&!r.diets.includes(settings.diet))flags.push(`${settings.diet} suitability unconfirmed`);
  if(r.freezer==='Unknown')flags.push('Freezer suitability unconfirmed');
  return flags;
}
export function safeUrl(value){try{const u=new URL(value);return ['https:','http:'].includes(u.protocol)?u.href:'';}catch{return '';}}
function obj(x){return x&&typeof x==='object'&&!Array.isArray(x);}
function fail(message){throw Error(message);}
function bounded(n,min,max,label){if(!Number.isFinite(n)||n<min||n>max)fail(`Invalid ${label}.`);return n;}
function str(s,max=20000){if(typeof s!=='string'||s.length>max)fail('Invalid text in file.');return s;}
export function validateRecipe(r){
  if(!obj(r))fail('Invalid recipe.');
  const id=str(r.id,100);if(!/^[a-zA-Z0-9_-]+$/.test(id)||['__proto__','prototype','constructor'].includes(id))fail('Invalid recipe ID.');
  if(!str(r.name,250).trim())fail('Recipe needs a name.');bounded(r.servings,1,1000,'recipe servings');
  if(r.calories!==null)bounded(r.calories,0,10000,'calories');bounded(r.minutes,0,10000,'cooking time');
  if(!Array.isArray(r.ingredients)||!r.ingredients.length||r.ingredients.length>200)fail('Recipe needs 1–200 ingredients.');
  const ingredients=r.ingredients.map(i=>{if(!obj(i))fail('Invalid ingredient.');if(!str(i.name,250).trim())fail('Ingredient needs a name.');if(i.amount!==null)bounded(i.amount,0,100000,'ingredient quantity');return {name:i.name,amount:i.amount,unit:str(i.unit,60)};});
  if(!Array.isArray(r.steps)||r.steps.length>100)fail('Invalid cooking steps.');
  if(!Array.isArray(r.diets)||r.diets.length>10)fail('Invalid diets.');
  return {id,name:r.name,servings:r.servings,calories:r.calories,minutes:r.minutes,ingredients,steps:r.steps.map(s=>str(s)),diets:r.diets.map(s=>str(s,100)),cuisine:str(r.cuisine,100),emoji:str(r.emoji||'🥣',20),freezer:['Yes','No','Unknown'].includes(r.freezer)?r.freezer:'Unknown',storage:str(r.storage||''),source:str(r.source||'Custom recipe',250),sourceUrl:safeUrl(r.sourceUrl),nutrition:str(r.nutrition||'User estimate; unverified.',500)};
}
export function validateState(data,seed){
  if(!obj(data)||data.schema!==SCHEMA)fail('This is not a supported Harvest backup (schema 1).');
  if(!Array.isArray(data.recipes)||data.recipes.length>500)fail('Invalid recipe library.');
  const recipes=data.recipes.map(validateRecipe);const ids=new Set(seed.map(r=>r.id));
  for(const r of recipes){if(ids.has(r.id))fail('Duplicate recipe ID.');ids.add(r.id);}
  if(!Array.isArray(data.plans)||!data.plans.length||data.plans.length>100)fail('Backup needs 1–100 plans.');
  const planIds=new Set();
  const plans=data.plans.map(p=>{
    if(!obj(p)||!obj(p.settings)||!obj(p.selected)||!obj(p.checked)||!Array.isArray(p.schedule))fail('Invalid plan.');
    if(planIds.has(p.id))fail('Duplicate plan ID.');planIds.add(str(p.id,100));
    const s=p.settings;for(const [key,min,max]of [['days',1,31],['people',1,20],['meals',1,6],['calories',100,10000],['tolerance',0,5000]]){bounded(s[key],min,max,key);if(s[key]%1)fail('Settings must be whole numbers.');}
    const settings={...DEFAULTS};for(const key of ['days','people','meals','calories','tolerance'])settings[key]=s[key];
    for(const key of ['cuisines','avoid','budget','notes'])settings[key]=str(s[key],4000);
    if(!['Any','Vegetarian','Vegan','Gluten-free','Dairy-free'].includes(s.diet))fail('Invalid diet.');settings.diet=s.diet;
    if(!['Both','Walmart',"Sam’s Club"].includes(s.store))fail('Invalid store.');settings.store=s.store;
    for(const key of ['organic','minimal','freezer']){if(typeof s[key]!=='boolean')fail('Invalid preferences.');settings[key]=s[key];}
    const selected=Object.create(null);for(const [id,q]of Object.entries(p.selected)){if(!ids.has(id)||!obj(q))fail('Unknown selected recipe.');for(const k of ['eat','freeze']){bounded(q[k],0,10000,'portions');if(q[k]%1)fail('Portions must be whole numbers.');}selected[id]={eat:q.eat,freeze:q.freeze,freezeManual:!!q.freezeManual};}
    if(p.schedule.length>settings.days*settings.meals)fail('Too many scheduled meals.');
    const schedule=p.schedule.map(slot=>{if(!obj(slot)||typeof slot.recipeId!=='string'||(slot.recipeId&&!Object.hasOwn(selected,slot.recipeId)))fail('Invalid scheduled recipe.');bounded(slot.portions,1,1000,'scheduled portions');if(slot.portions%1)fail('Portions must be whole numbers.');return {recipeId:slot.recipeId,portions:slot.portions};});
    const checked=Object.create(null);if(Object.keys(p.checked).length>10000)fail('Invalid grocery progress.');for(const [k,v]of Object.entries(p.checked)){str(k,700);if(v===true)checked[k]=true;}
    return {id:p.id,name:str(p.name,200),settings,selected,schedule,checked,stage:['settings','choose','review','groceries'].includes(p.stage)?p.stage:'settings',dirty:!!p.dirty};
  });
  return {schema:SCHEMA,theme:data.theme==='light'?'light':'dark',activeId:plans.some(p=>p.id===data.activeId)?data.activeId:plans[0].id,recipes,plans};
}
