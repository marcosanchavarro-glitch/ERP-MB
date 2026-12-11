import {escape as e} from '../components.js';
import {leaderRequest} from './api.js';
import {mountLeader,unmountLeader,canLeaveLeader} from './controller.js';
import {canLeaveIntegration} from '../newcomers/attendance.js';
import {skeleton} from '../ui/skeleton.js';
export const weeklyPath='/asistencia-semanal';
export const weeklyNode={id:'asistencia-semanal',name:'Asistencia semanal',path:weeklyPath,icon:'people',defaultIcon:'people',children:[]};
let dispose=()=>{};
export function unmountWeekly(){dispose();dispose=()=>{};}
export async function mountWeekly(root){unmountWeekly();const abort=new AbortController();let active=true,current='',loading=false;dispose=()=>{active=false;abort.abort();};
 const api=(path='',options={})=>leaderRequest(path,{...options,signal:abort.signal},'/api/weekly-attendance');
 root.innerHTML=skeleton('list');
 async function select(id){if(loading)return;loading=true;const selector=root.querySelector('[data-weekly-cell]'),host=root.querySelector('[data-weekly-editor]');selector.disabled=true;unmountLeader();host.innerHTML=skeleton('list');try{const d=await api(`/cells/${id}/prepare`,{method:'POST',body:'{}'});if(!active)return;current=id;if(d.meeting)mountLeader(host,{kind:'meeting',cellId:id,id:d.meeting.id},{weekly:true});else host.innerHTML='<h1>Asistencia semanal</h1><p>Esta célula no tiene una reunión programada para esta semana.</p>';}catch(err){if(active)host.innerHTML=`<h1>Asistencia semanal</h1><p role="alert">${e(err.message)}</p><button type="button" class="button secondary" data-weekly-retry>Reintentar</button>`;}finally{loading=false;if(active)selector.disabled=false;}}
 try{const d=await api();if(!active)return;if(!d.cells.length){root.innerHTML='<h1>Asistencia semanal</h1><p>No hay una célula bajo tu responsabilidad con liderazgo activo.</p><button type="button" class="button secondary" data-weekly-refresh>Actualizar</button>';}else{root.innerHTML=`<p>Registrá la asistencia de tu célula correspondiente a esta semana.</p><label class="leader-search">Célula<select data-weekly-cell>${d.cells.map(c=>`<option value="${e(c.id)}">${e(c.displayCode)}</option>`).join('')}</select></label><div data-weekly-editor></div>`;await select(d.cells[0].id);}
 root.addEventListener('change',ev=>{if(!ev.target.matches('[data-weekly-cell]'))return;if(!canLeaveLeader()||!canLeaveIntegration()){ev.target.value=current;return;}select(ev.target.value);},{signal:abort.signal});
 root.addEventListener('click',ev=>{if(ev.target.closest('[data-weekly-refresh]'))mountWeekly(root);if(ev.target.closest('[data-weekly-retry]'))select(root.querySelector('[data-weekly-cell]').value);},{signal:abort.signal});
 }catch(err){if(active)root.innerHTML=`<h1>Asistencia semanal</h1><p role="alert">${e(err.message)}</p><button type="button" class="button secondary" data-weekly-retry-entry>Reintentar</button>`;root.querySelector('[data-weekly-retry-entry]')?.addEventListener('click',()=>mountWeekly(root),{signal:abort.signal});}
}
