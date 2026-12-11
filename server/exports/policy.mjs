import {DomainError} from '../core/errors.mjs';
import {availableDatasets} from './catalog.mjs';
import {validUuid} from '../../src/domain/cell.js';
import {personStates,sexes} from '../../src/domain/person.js';
import {newcomerStates} from '../../src/domain/newcomer.js';
import {birthdayViews} from '../../src/domain/birthday.js';
import {departmentStates} from '../../src/domain/department.js';
import {cellDays} from '../../src/domain/cell.js';
import {problemLabels} from '../office/quality.mjs';
export const MAX_ROWS=5000,MAX_PDF_ROWS=300,MAX_PDF_COLUMNS=8;
// Export filters also cover future appointments and scheduled activities.
// The cellular opening-date validator intentionally only accepts past dates.
const validFilterDate=v=>typeof v==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(v)&&Number.isFinite(Date.parse(v))&&new Date(v).toISOString().slice(0,10)===v&&v>='1900-01-01'&&v<='2200-12-31';
export const fail=(message,status=422)=>{throw new DomainError(status,message);};
export const filterLabels={q:'Buscar',status:'Estado',sex:'Sexo',minAge:'Edad mínima',maxAge:'Edad máxima',cellId:'Célula',office:'Cargo',organizationUnit:'Área',locality:'Localidad',completeness:'Ficha',responsibility:'Responsabilidad',participation:'Participación',gender:'Clasificación',groupCode:'Grupo',meetingDay:'Día de reunión',role:'Participación celular',from:'Desde',to:'Hasta',meetingId:'Reunión',attendanceStatus:'Asistencia',state:'Situación',responsibleId:'Responsable',hasCase:'Con caso',caseStatus:'Casos',caseLevel:'Prioridad del caso',month:'Mes',view:'Vista',recipientId:'Responsable de citas',departmentId:'Departamento',history:'Historial',responsible:'Solo responsables',active:'Estado',zone:'Zona',sector:'Sector',location:'Ubicación',ageMin:'Edad compatible desde',ageMax:'Edad compatible hasta',country:'País',province:'Provincia',municipality:'Municipio',date:'Fecha',personId:'Persona',newcomerId:'Nuevo'};
export function filterOptions(dataset,key){
 if(key==='problem')return {all:'Todos',complete:'Ficha completa',incomplete:'Ficha incompleta',review:'Requiere revisión',...(dataset==='quality'?{duplicates:'Posibles duplicados'}:{}),...Object.fromEntries(Object.entries(problemLabels).filter(([k])=>dataset!=='qualityCells'||['missing_openedDate','missing_meetingDay','missing_meetingTime','missing_leader'].includes(k)))};
 if(key==='status')return dataset==='people'||['birthdays','quality'].includes(dataset)?personStates:['cells','territoryCells','qualityCells'].includes(dataset)?{ACTIVE:'Activas',CLOSED:'Cerradas',ALL:'Todas'}:dataset==='activities'?departmentStates:dataset==='appointments'?{AGENDADA:'Agendada',REALIZADA:'Realizada',NO_ASISTIO:'No asistió',CANCELADA:'Cancelada'}:dataset==='evangelism'?{PLANNED:'Planificada',IN_PROGRESS:'En curso',COMPLETED:'Finalizada',CANCELLED:'Cancelada'}:null;
 return {meetingDay:cellDays,sex:sexes,gender:{M:'Hombres',F:'Mujeres'},role:{LEADER:'Líder',ASSISTANT:'Asistente',MEMBER:'Integrante'},attendanceStatus:{PRESENT:'Presente',ABSENT:'Ausente',UNRECORDED:'Sin registrar'},state:dataset==='newcomers'?newcomerStates:{REGULAR:'Regular',ATTENTION:'Atención',URGENT:'Prioritario'},completeness:{complete:'Completa',incomplete:'Por completar'},participation:{current:'Vigente',ended:'Finalizada',any:'Actual o anterior'},view:dataset==='birthdays'?birthdayViews:{today:'Hoy',upcoming:'Próximas',past:'Anteriores',cancelled:'Canceladas',followup:'Seguimiento',all:'Todas'},hasCase:{yes:'Sí',no:'No'},caseStatus:{active:'Abiertos'},caseLevel:{URGENT:'Prioritarios'},history:{false:'Vigentes',true:'Finalizados'},active:{true:'Activas',false:'Inactivas'},responsible:{true:'Sí',false:'No'},location:{valid:'Con coordenadas',missing:'Sin coordenadas',verified:'Confirmada',pending:'Pendiente'}}[key]||null;
}
export function normalizeExport(input,user){
 if(!input||typeof input!=='object'||Array.isArray(input)||Object.keys(input).some(k=>!['dataset','format','filters','columns','mode','ids'].includes(k)))fail('La solicitud de exportación no es válida.');
 const entry=availableDatasets(user).find(d=>d.id===input.dataset);if(!entry)fail('Esta exportación no está disponible.',403);
 if(!['xlsx','csv','pdf'].includes(input.format))fail('Elegí Excel, CSV o PDF.');
 const mode=input.mode||'filtered';if(!['all','filtered','selected'].includes(mode))fail('Elegí qué resultados exportar.');
 const filters=input.filters||{};if(!filters||typeof filters!=='object'||Array.isArray(filters)||Object.entries(filters).some(([k,v])=>!entry.filters.includes(k)||typeof v!=='string'||v.length>150||/[\x00-\x1f]/.test(v)))fail('Revisá los filtros de exportación.');
 const clean=Object.fromEntries(Object.entries(filters).filter(([,v])=>v!==''));if(mode==='all'&&Object.keys(clean).length)fail('Para todos los resultados, quitá los filtros.');
 for(const [key,value]of Object.entries(clean)){
  const options=filterOptions(entry.id,key);if(options&&!Object.hasOwn(options,value))fail('Elegí una opción válida para '+filterLabels[key]+'.');
  if(['cellId','organizationUnit','meetingId','responsibleId','recipientId','departmentId','zone','sector','personId','newcomerId'].includes(key)&&!validUuid(value))fail('Elegí un registro válido para '+filterLabels[key]+'.');
  if(['from','to','date'].includes(key)&&!validFilterDate(value))fail('Elegí una fecha válida.');
  if(['minAge','maxAge','ageMin','ageMax','month'].includes(key)&&(!/^\d{1,3}$/.test(value)||Number(value)>(key==='month'?12:250)||key==='month'&&Number(value)<1))fail('Revisá las edades o el mes.');
 }
 if(clean.from&&clean.to&&(clean.to<clean.from||Date.parse(clean.to)-Date.parse(clean.from)>365*86400000))fail('Elegí un período de hasta 366 días.');
 for(const [min,max]of [['minAge','maxAge'],['ageMin','ageMax']])if(clean[min]&&clean[max]&&Number(clean[min])>Number(clean[max]))fail('Revisá el rango de edades.');
 const columns=input.columns||entry.defaults;if(!Array.isArray(columns)||!columns.length||columns.length>18||new Set(columns).size!==columns.length||columns.some(k=>!entry.columns.some(c=>c.key===k)))fail('Elegí columnas autorizadas.');
 if(input.format==='pdf'&&columns.length>MAX_PDF_COLUMNS)fail('El PDF admite hasta 8 columnas. Elegí menos columnas o usá Excel.');
 const ids=input.ids||[];if(!Array.isArray(ids)||ids.length>200||new Set(ids).size!==ids.length||ids.some(id=>typeof id!=='string'||(entry.id==='sites'?!/^[a-zA-Z0-9_-]{1,100}$/.test(id):!validUuid(id))))fail('Revisá los registros seleccionados.');
 if(mode==='selected'&&(!entry.selection||!ids.length)||mode!=='selected'&&ids.length)fail('Revisá la selección de registros.');
 if(entry.id==='people'&&['ended','any'].includes(clean.participation)&&!user.grants.some(g=>g.permission==='personas.historial'))fail('Esta consulta histórica no está disponible.',403);
 if(entry.id==='departmentMembers'&&clean.history==='true'&&!user.grants.some(g=>['personas.historial','departamentos.gestionar'].includes(g.permission)))fail('Esta consulta histórica no está disponible.',403);
 return {spec:{dataset:entry.id,format:input.format,filters:clean,columns,mode,ids},entry,columns:columns.map(k=>entry.columns.find(c=>c.key===k))};
}
export const readableFilters=filters=>Object.entries(filters).map(([key,value])=>`${filterLabels[key]||key}: ${value}`).join(' · ')||'Sin filtros adicionales';
