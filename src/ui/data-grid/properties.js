import {escape as e} from '../../components.js';
const number=new Intl.NumberFormat('es-AR'),date=new Intl.DateTimeFormat('es-AR',{day:'2-digit',month:'short',year:'numeric'});
const missing='<span class="halo-grid-missing" aria-label="Sin información">—</span>';
const label=v=>v&&typeof v==='object'?v.label??'':String(v);
const safeLink=v=>typeof v==='string'&&/^#\/[\w/?=&%.-]*$/.test(v);
export const propertyTypes=Object.freeze(['text','number','currency','date','person','relation','status','select','multiSelect','boolean','percentage','progress','phone','email','location']);
export function renderProperty(type,value,options={}){
 if(value===null||value===undefined||value==='')return missing;
 if(type==='person'){
  const v=typeof value==='object'?value:{label:String(value)},initials=v.initials||String(v.label||'').split(/\s+/).slice(0,2).map(s=>s[0]).join('');
  // Only a compiled module adapter can supply link markup; data/preferences cannot.
  const name=options.link?options.link(v):safeLink(v.href)?`<a href="${e(v.href)}">${e(v.label)}</a>`:`<strong>${e(v.label)}</strong>`;
  return `<div class="halo-grid-person"><span class="halo-grid-avatar" aria-hidden="true">${e(initials.toUpperCase())}</span><span>${name}${v.detail?`<small>${e(v.detail)}</small>`:''}</span></div>`;
 }
 if(type==='number'||type==='currency'){
  if(typeof value!=='number'||!Number.isFinite(value))return missing;
  return e(type==='currency'&&options.currency?new Intl.NumberFormat('es-AR',{style:'currency',currency:options.currency}).format(value):number.format(value));
 }
 if(type==='date'){
  const parsed=new Date(/^\d{4}-\d{2}-\d{2}$/.test(String(value))?value+'T12:00:00Z':value);
  return Number.isFinite(parsed.valueOf())?`<time datetime="${e(String(value))}">${e(date.format(parsed))}</time>`:missing;
 }
 if(type==='boolean')return typeof value==='boolean'?`<span class="halo-grid-boolean">${value?'Sí':'No'}</span>`:missing;
 if(type==='percentage'||type==='progress'){
  const v=typeof value==='object'?value.value:value;if(typeof v!=='number'||!Number.isFinite(v))return missing;
  const text=typeof value==='object'&&value.label?value.label:number.format(v)+'%';
  return `<span class="halo-grid-progress"><span>${e(text)}</span>${type==='progress'&&v>=0&&v<=100?`<progress max="100" value="${v}" aria-label="${e(options.label||'Progreso')}">${e(number.format(v))}%</progress>`:''}</span>`;
 }
 if(type==='status'||type==='select'){
  const tone=typeof value==='object'&&['success','warning','danger','info','neutral'].includes(value.tone)?value.tone:'neutral';
  return `<span class="halo-grid-tag halo-grid-tag--${tone}"><i aria-hidden="true"></i>${e(label(value))}</span>`;
 }
 if(type==='multiSelect'||type==='relation'){
  const values=Array.isArray(value)?value:[value];return values.length?`<span class="halo-grid-relations">${values.map(v=>typeof v==='object'&&safeLink(v.href)?`<a class="halo-grid-tag" href="${e(v.href)}">${e(label(v))}</a>`:`<span class="halo-grid-tag">${e(label(v))}</span>`).join('')}</span>`:missing;
 }
 if(type==='phone')return `<span class="halo-grid-contact">${e(value)}</span>`;
 if(type==='email')return e(value);
 return e(label(value));
}
