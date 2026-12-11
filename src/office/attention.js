import {escape as e} from '../components.js';
// Presentation only: retain the server's order, counts, destinations and access filtering.
export function attentionView(widgets,{empty='No tenés pendientes registrados.'}={}){
 const pending=widgets.filter(w=>w.items.some(i=>i.count>0)),primary=pending.slice(0,3),rest=widgets.filter(w=>!primary.includes(w)),morePending=pending.length-primary.length;
 const group=(w,includeZero=false)=>`<div class="attention-group" data-widget="${e(w.id)}"><h3>${e(w.title)}</h3><div class="attention-links">${w.items.filter(i=>includeZero||i.count>0).map(i=>`<a href="#${e(i.path)}"><strong>${i.count}</strong><span>${e(i.label)}</span></a>`).join('')}</div>${includeZero&&w.note?`<p>${e(w.note)}</p>`:''}</div>`;
 return `${primary.length?primary.map(w=>group(w)).join(''):`<p>${e(empty)}</p>`}${rest.length?`<details class="summary-details"><summary>Ver otros temas${morePending?` · ${morePending} con pendientes`:''}</summary>${rest.map(w=>group(w,true)).join('')}</details>`:''}`;
}

export function preserveSummaryDetails(root){const open=new Set([...root.querySelectorAll('details[open]')].map(d=>d.querySelector(':scope > summary')?.textContent));return ()=>{for(const d of root.querySelectorAll('details'))d.open=open.has(d.querySelector(':scope > summary')?.textContent);};}
