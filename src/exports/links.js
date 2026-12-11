import {sessionState} from '../auth/session.js';
let draft;
const sources=[['/oficina/personas','people'],['/oficina/celulas','cells'],['/oficina/seguimiento','followup'],['/oficina/nuevos','newcomers'],['/oficina/cumpleanos','birthdays'],['/oficina/calidad','quality'],['/oficina/citas','appointments'],['/oficina/cargos','offices'],['/oficina/areas','areas'],['/territorio/mapa','territoryCells'],['/territorio/analisis','territoryCells'],['/territorio/evangelismo','evangelism'],['/departamentos','departmentMembers']];
export function exportActionMarkup(dataset){
 if(typeof location==='undefined')return '';const path=location.hash.slice(1).split('?')[0];if(path.endsWith('/editar')||path.endsWith('/nueva'))return '';
 let match=sources.find(([base])=>path===base||path.startsWith(base+'/'));if(match&&dataset)match=[match[0],dataset];if(match&&path.startsWith('/departamentos'))match=[match[0],path==='/departamentos'?'areas':path==='/departamentos/calendario'||path.includes('/actividades/')?'activities':'departmentMembers'];if(!match||!sessionState.user?.access?.exportDatasets?.includes(match[1]))return '';
 return `<a class="button secondary export-module-action" href="#/oficina/importar-exportar?export=${match[1]}" data-export-source="${match[1]}" data-export-base="${match[0]}">Exportar</a>`;
}
export function takeExportDraft(){const value=draft;draft=null;return value&&value.owner===sessionState.user?.id&&value.csrf===sessionState.csrfToken?value:null;}
if(typeof document!=='undefined')document.addEventListener('click',event=>{
 const link=event.target.closest('[data-export-source]');if(!link)return;const filters={},ignored=new Set(['sort','direction','page','pageSize']);
 for(const input of document.querySelectorAll('#main [class*="filter"] [name],#main [class*="toolbar"] [name],#main form[data-filters] [name]'))if(!ignored.has(input.name)&&input.value&&input.type!=='checkbox')filters[input.name==='unitId'?'departmentId':input.name]=input.value;
 const path=location.hash.slice(1).split('?')[0],suffix=path.slice(link.dataset.exportBase.length).match(/^\/([a-f0-9-]{36})$/i),value={dataset:link.dataset.exportSource,filters,mode:'filtered',owner:sessionState.user?.id,csrf:sessionState.csrfToken};
 const department=path.match(/^\/departamentos\/([a-f0-9-]{36})(?:\/actividades\/([a-f0-9-]{36}))?$/i);
 if(department){value.filters.departmentId=department[1];if(department[2]||document.querySelector('[data-dept-tab="activities"][aria-pressed="true"]')){value.dataset='activities';link.href='#/oficina/importar-exportar?export=activities';if(department[2]){value.mode='selected';value.ids=[department[2]];value.filters={};}}}
 if(suffix&&value.dataset==='people'){value.mode='selected';value.ids=[suffix[1]];value.filters={};}else if(suffix&&value.dataset==='cells')value.filters={cellId:suffix[1]};else if(suffix&&value.dataset==='departmentMembers')value.filters={departmentId:suffix[1]};
 draft=value;
});
