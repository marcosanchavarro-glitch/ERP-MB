import {scopeFor} from '../identity/authorization.mjs';
import {departmentScope} from '../departments/policy.mjs';
import {territoryAccess} from '../territory/policy.mjs';
import {evangelismCapabilities} from '../territory/evangelism-policy.mjs';
import {canConsultOffices} from '../people/ecclesiastical.mjs';
import {appointmentCaps} from '../appointments/service.mjs';
const c=(key,label,type='text',personal=false)=>({key,label,type,personal});
const identity=[c('id','Identificador'),c('name','Nombre y apellido')];
const personFilters=['q','status','sex','minAge','maxAge','cellId','office','organizationUnit','locality','completeness','responsibility','participation'];
export const datasets={
 people:{label:'Personas / Matriz',permission:'personas.ver',filters:personFilters,columns:[...identity,c('birthDate','Fecha de nacimiento','date'),c('age','Edad','number'),c('cells','Células'),c('office','Cargo vigente'),c('areas','Áreas'),c('status','Estado'),c('locality','Localidad'),c('phone','Teléfono','text',true),c('document','Documento','text',true),c('address','Domicilio','text',true),c('email','Correo','text',true)]},
 cells:{label:'Células',permission:'celulas.ver',filters:['q','status','gender','locality','cellId','groupCode','meetingDay'],columns:[c('id','Identificador'),c('code','Célula'),c('status','Estado'),c('members','Integrantes','number'),c('leaders','Líderes'),c('assistants','Asistentes'),c('locality','Localidad'),c('meetingDay','Día'),c('meetingTime','Hora'),c('address','Lugar de reunión','text',true)]},
 members:{label:'Integrantes de células',permission:'celulas.ver',filters:['q','cellId','role'],columns:[...identity,c('cell','Célula'),c('role','Participación'),c('startDate','Incorporación','date')]},
 attendance:{label:'Asistencia celular',permission:'asistencia.ver',filters:['from','to','cellId','meetingId','attendanceStatus'],columns:[c('id','Identificador de registro'),c('date','Fecha','date'),c('cell','Célula'),c('name','Nombre y apellido'),c('status','Asistencia'),c('meetingStatus','Estado de reunión')]},
 followup:{label:'Seguimientos',permission:'seguimiento.ver',filters:['q','state','cellId','responsibleId','hasCase','from','to','caseStatus','caseLevel'],columns:[...identity,c('cell','Célula'),c('level','Prioridad'),c('caseStatus','Estado del caso'),c('streak','Racha registrada','number'),c('lastPresent','Última presencia','date'),c('lastValid','Última reunión válida','date')]},
 newcomers:{label:'Nuevos e integración',permission:'nuevos.ver',global:true,filters:['q','state','from','to','cellId'],columns:[...identity,c('arrivalDate','Llegada','date'),c('status','Estado de integración'),c('cell','Célula derivada'),c('attendances','Asistencias registradas','number'),c('phone','Teléfono','text',true)]},
 birthdays:{label:'Cumpleaños',permission:'personas.cumpleanos',filters:['q','status','cellId','sex','minAge','maxAge','month','view'],columns:[...identity,c('birthDate','Fecha de nacimiento','date'),c('age','Edad','number'),c('birthday','Próximo cumpleaños','date'),c('cells','Células'),c('phone','Teléfono','text',true)]},
 quality:{label:'Calidad de Personas',permission:'personas.calidad',filters:['q','status','cellId','completeness','problem'],columns:[...identity,c('status','Estado'),c('percent','Ficha completa (%)','number'),c('problems','Aspectos por revisar')]},
 qualityCells:{label:'Calidad de Células',permission:'celulas.calidad',filters:['q','status','cellId','completeness','problem'],columns:[c('id','Identificador'),c('code','Célula'),c('status','Estado'),c('percent','Ficha completa (%)','number'),c('problems','Aspectos por revisar')]},
 appointments:{label:'Citas / Agenda',permission:'citas.ver',global:true,filters:['q','view','date','from','to','recipientId','status','personId','newcomerId'],columns:[c('id','Identificador'),c('date','Fecha','date'),c('time','Hora'),c('duration','Duración (min)','number'),c('recipient','Responsable'),c('status','Estado'),c('applicant','Solicitante')]},
 offices:{label:'Cargos eclesiásticos vigentes',permission:'personas.ver',filters:['q','office'],columns:[...identity,c('office','Cargo'),c('startDate','Desde','date')],institutional:true},
 areas:{label:'Áreas y departamentos',department:true,filters:['q','active','departmentId'],columns:[c('id','Identificador'),c('name','Área o departamento'),c('parent','Área superior'),c('active','Estado')]},
 departmentMembers:{label:'Equipos y responsabilidades',department:true,filters:['q','departmentId','history','responsible'],columns:[...identity,c('unit','Departamento'),c('responsibility','Responsabilidad'),c('responsible','Responsable'),c('startDate','Desde','date'),c('endDate','Hasta','date')]},
 activities:{label:'Actividades departamentales',department:true,filters:['q','departmentId','from','to','status'],columns:[c('id','Identificador'),c('unit','Departamento'),c('title','Actividad'),c('date','Fecha','date'),c('time','Hora'),c('status','Estado')]},
 territoryCells:{label:'Células y organización territorial',territory:true,filters:['q','status','gender','locality','zone','sector','location','ageMin','ageMax','country','province','municipality'],columns:[c('id','Identificador'),c('code','Célula'),c('status','Estado'),c('locality','Localidad'),c('zone','Zona'),c('sector','Sector'),c('radius','Radio configurado (m)','number'),c('coordinateStatus','Verificación'),c('latitude','Latitud','number',true),c('longitude','Longitud','number',true)]},
 sites:{label:'Sedes institucionales',territory:true,filters:['q','locality'],columns:[c('id','Identificador'),c('name','Sede'),c('institution','Institución'),c('address','Dirección institucional'),c('locality','Localidad'),c('coordinateStatus','Verificación'),c('latitude','Latitud','number',true),c('longitude','Longitud','number',true)]},
 zones:{label:'Zonas territoriales',territory:true,filters:['q','active'],columns:[c('id','Identificador'),c('name','Zona'),c('active','Estado'),c('surveyStatus','Relevamiento')]},
 sectors:{label:'Sectores territoriales',territory:true,filters:['q','active','zone'],columns:[c('id','Identificador'),c('name','Sector'),c('parent','Zona'),c('active','Estado'),c('surveyStatus','Relevamiento')]},
 evangelism:{label:'Actividades de Evangelismo',evangelism:true,filters:['q','from','to','status','zone'],columns:[c('id','Identificador'),c('title','Actividad'),c('date','Fecha','date'),c('time','Hora'),c('status','Estado'),c('participants','Participantes declarados','number'),c('unit','Unidad territorial')]}
};
export const hasScope=s=>s.all||s.ids.length>0;
export const canExport=user=>Boolean(user&&scopeFor(user,'datos.exportar').all);
export function cellReadScope(user,permission='celulas.ver'){
 const scope=scopeFor(user,permission);if(hasScope(scope))return scope;
 return {all:false,ids:scopeFor(user,'lider.portal').all?user.leaderCellIds||[]:[]};
}
export function availableDatasets(user){
 if(!canExport(user))return [];
 return Object.entries(datasets).filter(([key,d])=>{
  if(d.department)return hasScope(departmentScope(user));if(d.territory)return territoryAccess(user)||(key!=='sites'&&territoryAccess(user,'territorio-analisis'));if(d.evangelism)return evangelismCapabilities(user).ver;
  if(d.institutional&&!canConsultOffices(user))return false;
  const scope=['cells','members'].includes(key)?cellReadScope(user):key==='attendance'?cellReadScope(user,'asistencia.ver'):scopeFor(user,d.permission);
  return d.global?scope.all:hasScope(scope);
 }).map(([id,d])=>({id,label:d.label,filters:d.filters,columns:d.columns.filter(c=>!c.personal||scopeFor(user,'datos.exportar_personales').all),defaults:d.columns.filter(c=>!c.personal&&c.key!=='id').slice(0,7).map(c=>c.key),selection:['people','cells','members','offices','areas','departmentMembers','activities','sites','zones','sectors','evangelism'].includes(id)}));
}
