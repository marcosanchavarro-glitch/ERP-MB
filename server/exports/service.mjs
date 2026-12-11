import {randomUUID,randomBytes,createHmac,timingSafeEqual} from 'node:crypto';
import {appendAudit} from '../audit/repository.mjs';
import {principal,scopeFor} from '../identity/authorization.mjs';
import {canImportMatrix} from '../imports/service.mjs';
import {createOfficeService} from '../office/service.mjs';
import {createFollowupService} from '../followup/service.mjs';
import {createAppointmentsService} from '../appointments/service.mjs';
import {peopleOptions} from '../people/options.mjs';
import {departmentScope} from '../departments/policy.mjs';
import {territorialUnits,organizationScope} from '../territory/organization.mjs';
import {officeCatalog} from '../people/ecclesiastical.mjs';
import {datasets,availableDatasets,cellReadScope} from './catalog.mjs';
import {normalizeExport,filterLabels,filterOptions,readableFilters,MAX_ROWS,MAX_PDF_ROWS,fail} from './policy.mjs';
import {exportQuery} from './queries.mjs';
import {generateFile} from './formats.mjs';
const qid=k=>'"'+k+'"';
const accessFingerprint=user=>JSON.stringify([user.grants.map(g=>[g.permission,g.scope_type,g.scope_id||''].join(':')).sort(),[...(user.leaderCellIds||[])].sort()]);
const active=new Map();let totalActive=0;
export function createExportService(pool,{secret=randomBytes(32),organizationName='Manantial de Bendiciones',timezone,now=()=>new Date()}={}){
 const sign=value=>createHmac('sha256',secret).update(value).digest('base64url');
 const fingerprint=spec=>sign(JSON.stringify(spec));
 function context(spec,count,result,columns=[]){const known=Object.hasOwn(datasets,spec?.dataset||'')?datasets[spec.dataset]:null,safeFilters={};for(const [key,value]of Object.entries(spec?.filters||{})){if(!known?.filters.includes(key))continue;const options=filterOptions(spec.dataset,key);safeFilters[key]=typeof value==='string'&&(options&&Object.hasOwn(options,value)||['from','to','date'].includes(key)&&/^\d{4}-\d{2}-\d{2}$/.test(value))?value:true;}
  return {dataset:known?spec.dataset:'unknown',format:['xlsx','csv','pdf'].includes(spec?.format)?spec.format:'unknown',mode:['all','filtered','selected'].includes(spec?.mode)?spec.mode:'unknown',filters:safeFilters,columns:columns.map(c=>c.personal?'contact_or_location':['name','birthDate','applicant'].includes(c.key)?'identity':c.type==='date'?'calendar':'administrative'),columnCount:columns.length,selectionCount:Array.isArray(spec?.ids)?spec.ids.length:0,count,result};}
 async function audit(ctx,action,id,details){const d=datasets[details.dataset];let read={all:false,ids:[]},kind='unknown';if(d)try{kind=d.department?'department':d.territory?'territory':d.evangelism?'evangelism':d.permission;read=d.department?departmentScope(ctx.user):d.territory?organizationScope(ctx.user):['cells','members','attendance'].includes(details.dataset)?cellReadScope(ctx.user,details.dataset==='attendance'?'asistencia.ver':'celulas.ver'):scopeFor(ctx.user,d.permission||'evangelismo.ver');}catch{}
  await appendAudit(pool,{actorId:ctx.user.id,entity:'DATA_EXPORT',entityId:id,action,context:{requestId:ctx.requestId,...details,accessScope:{kind,global:read.all,targetCount:read.ids.length}}});}
 async function describe(spec,user,forFile=false){const items=[];for(const [key,value]of Object.entries(spec.filters)){let label=filterOptions(spec.dataset,key)?.[value]||value;if(forFile&&key==='q')label='Búsqueda aplicada';else if(['cellId','meetingId','departmentId','organizationUnit','office','recipientId','zone','sector','responsibleId','personId','newcomerId'].includes(key)){const data=await options(spec.dataset,key,user);label=data.items.find(i=>i.id===value)?.label||'Selección aplicada';}items.push(`${filterLabels[key]||key}: ${label}`);}return items.join(' · ')||'Sin filtros adicionales';}
 async function logFailure(input,ctx,code='REJECTED'){if(ctx.user)await audit(ctx,'EXPORT_FAILED',randomUUID(),{...context(input,null,'failed'),reason:code});}
 const catalog=user=>{const entries=availableDatasets(user),canImport=canImportMatrix(user);if(!entries.length&&!canImport)fail('Esta sección no está disponible.',403);return {canImport,datasets:entries.map(d=>({...d,filters:d.filters.map(key=>({key,label:filterLabels[key]||key,options:filterOptions(d.id,key),type:['from','to','date'].includes(key)?'date':['minAge','maxAge','ageMin','ageMax','month'].includes(key)?'number':'text'}))})),formats:['xlsx','csv','pdf'],limits:{rows:MAX_ROWS,pdfRows:MAX_PDF_ROWS,pdfColumns:8}};};
 function checkSize(count,spec){if(count>MAX_ROWS)fail('La consulta supera 5000 registros. Acotá los filtros; no se descargará una parte de los resultados.');if(spec.format==='pdf'&&count>MAX_PDF_ROWS)fail('El informe supera 300 filas. Acotá los filtros o elegí Excel.');}
 async function collect(spec,entry,columns,user,{countOnly=false,signal}={}){
  if(signal?.aborted)fail('La generación fue cancelada.',409);
  let result;
  if(['birthdays','quality','qualityCells'].includes(spec.dataset)){
   const service=createOfficeService(pool,{timezone}),filters={status:'',...spec.filters,...(spec.dataset==='birthdays'&&!spec.filters.view?{view:'all'}:{})};
   const d=await service.exportRows(spec.dataset==='birthdays'?'birthdays':spec.dataset==='qualityCells'?'cells':'people',filters,user,{countOnly});
   result={count:d.total,rows:countOnly?[]:d.items.map(p=>({id:p.id,name:[p.names,p.lastNames].join(' '),code:p.displayCode,birthDate:p.birthDate,age:p.birthday?.age,birthday:p.birthday?.date,cells:p.cells?.map(c=>c.displayCode).join(', '),phone:p.phone,status:p.status,percent:p.completeness?.percent,problems:p.problems?.map(p=>p.label).join('; ')}))};
  }else{
   const db=await pool.connect();try{
    await db.query('BEGIN ISOLATION LEVEL REPEATABLE READ READ ONLY');await db.query("SET LOCAL statement_timeout='15s'");
    if(['followup','appointments'].includes(spec.dataset)){
     const facade={query:db.query.bind(db)},d=spec.dataset==='followup'?await createFollowupService(facade).list(spec.filters,{user},countOnly?0:5001):await createAppointmentsService(facade,{timezone}).list({view:'all',...spec.filters},{user},countOnly?0:5001);
     result={count:d.total,rows:countOnly?[]:d.items.map(p=>spec.dataset==='followup'?{id:p.id,name:[p.names,p.lastNames].join(' '),cell:p.displayCode,level:p.level,caseStatus:p.caseStatus,streak:p.streak,lastPresent:p.last_present,lastValid:p.last_valid}:p)};
    }else{
     const built=await exportQuery(db,spec.dataset,spec.filters,user),values=[...built.values];let sql=built.sql;
     if(spec.mode==='selected'){values.push(spec.ids);sql=`SELECT * FROM (${sql}) selected WHERE id::text=ANY($${values.length}::text[])`;}
     const countSql=spec.dataset==='attendance'?`SELECT count(*)::int n,count(*) FILTER(WHERE status='PRESENT')::int present,count(*) FILTER(WHERE status='ABSENT')::int absent,count(*) FILTER(WHERE status='UNRECORDED')::int unrecorded FROM (${sql}) counted`:`SELECT count(*)::int n FROM (${sql}) counted`;
     const stats=(await db.query(countSql,values)).rows[0],count=stats.n;checkSize(count,spec);
     if(spec.mode==='selected'&&count!==spec.ids.length)fail('No encontramos todos los registros seleccionados en esta consulta.',404);
     const rows=[];if(!countOnly){const selected=[...new Set(['id',...columns.map(c=>c.key)])].map(qid).join(',');await db.query(`DECLARE export_rows NO SCROLL CURSOR FOR SELECT ${selected} FROM (${sql}) export_data ORDER BY id`,values);let bytes=0;const start=Date.now();
      while(true){if(signal?.aborted||Date.now()-start>15000)fail('La consulta fue cancelada o excedió el tiempo disponible.',409);const batch=(await db.query('FETCH FORWARD 200 FROM export_rows')).rows;if(!batch.length)break;for(const row of batch){bytes+=Buffer.byteLength(JSON.stringify(row));if(bytes>8*1024*1024||rows.length>=MAX_ROWS)fail('La consulta es demasiado extensa. Acotá filtros o columnas.');rows.push(row);}}
     }
     result={count,rows,...(spec.dataset==='attendance'?{totals:{present:stats.present,absent:stats.absent,unrecorded:stats.unrecorded}}:{})};
    }
    await db.query('COMMIT');
   }catch(error){await db.query('ROLLBACK');throw error;}finally{db.release();}
  }
  checkSize(result.count,spec);if(!countOnly&&result.rows.length!==result.count)fail('Los resultados cambiaron. Volvé a consultar el resumen.',409);
  return result;
 }
 async function preview(input,ctx){let normalized;try{
  normalized=normalizeExport(input,ctx.user);const {spec,entry,columns}=normalized,data=await collect(spec,entry,columns,ctx.user,{countOnly:true,signal:ctx.signal});
  const payload=Buffer.from(JSON.stringify({user:ctx.user.id,session:sign(ctx.sessionKey||''),spec:fingerprint(spec),count:data.count,expires:now().getTime()+300000})).toString('base64url'),token=payload+'.'+sign(payload);
  await audit(ctx,'EXPORT_PREVIEWED',randomUUID(),context(spec,data.count,'previewed',columns));
  const containsPersonal=columns.some(c=>c.personal)||['people','members','attendance','followup','newcomers','birthdays','quality','appointments','offices','departmentMembers'].includes(spec.dataset)&&columns.some(c=>['name','birthDate','applicant','id'].includes(c.key))||spec.dataset==='cells'&&columns.some(c=>['leaders','assistants'].includes(c.key));
  return {dataset:entry.label,format:spec.format,count:data.count,columns:columns.map(c=>c.label),filters:await describe(spec,ctx.user),mode:spec.mode,personal:columns.some(c=>c.personal),containsPersonal,token,...(data.totals?{totals:data.totals}:{}),expiresIn:300};
 }catch(error){await logFailure(normalized?.spec||input,ctx,error.status===403?'FORBIDDEN':'PREVIEW_REJECTED');if(error.status)throw error;fail('No pudimos preparar la exportación. Intentá nuevamente.',503);}}
 async function generate(input,token,confirmed,acceptPersonal,ctx){let normalized,locked=false;const started=Date.now(),id=randomUUID();try{
  normalized=normalizeExport(input,ctx.user);const {spec,entry,columns}=normalized;if(confirmed!==true)fail('Confirmá el resumen antes de generar.');if(columns.some(c=>c.personal)&&acceptPersonal!==true)fail('Confirmá expresamente la inclusión de datos personales.');
  if(typeof token!=='string'||token.length>2000)fail('Volvé a consultar el resumen.',409);const [payload,signature]=token.split('.'),expected=Buffer.from(sign(payload||'')),actual=Buffer.from(signature||'');if(expected.length!==actual.length||!timingSafeEqual(expected,actual))fail('Volvé a consultar el resumen.',409);
  const check=JSON.parse(Buffer.from(payload,'base64url'));if(check.user!==ctx.user.id||check.session!==sign(ctx.sessionKey||'')||check.spec!==fingerprint(spec)||check.expires<now().getTime())fail('El resumen venció o cambió. Consultalo nuevamente.',409);
  if(active.has(ctx.user.id)||totalActive>=1)fail('Hay otra exportación en curso. Esperá un momento.',429);active.set(ctx.user.id,true);totalActive++;locked=true;
  await audit(ctx,'EXPORT_REQUESTED',id,context(spec,check.count,'requested',columns));const data=await collect(spec,entry,columns,ctx.user,{signal:ctx.signal});if(data.count!==check.count)fail('La cantidad de resultados cambió. Revisá el resumen nuevamente.',409);
  if(Buffer.byteLength(JSON.stringify(data.rows))>8*1024*1024)fail('La consulta es demasiado extensa. Acotá los filtros.');
  if(data.rows.some(row=>columns.some(c=>String(row[c.key]??'').length>16000)))fail('Un campo es demasiado extenso. Quitá esa columna o acotá la consulta.');
  const file=await generateFile({rows:data.rows,columns,format:spec.format,title:entry.label,filters:await describe(spec,ctx.user,true),generatedAt:now(),organizationName});if(file.buffer.length>15*1024*1024)fail('El archivo es demasiado grande. Acotá los filtros.');
  const fresh=await principal(pool,ctx.user.id);if(!fresh||!availableDatasets(fresh).some(d=>d.id===spec.dataset)||accessFingerprint(fresh)!==accessFingerprint(ctx.user))fail('Tus accesos cambiaron. Actualizá la consulta.',403);
  if(ctx.sessionActive&&!await ctx.sessionActive())fail('La sesión finalizó. Iniciá sesión nuevamente.',401);
  if(ctx.signal?.aborted)fail('La descarga fue cancelada.',409);
  await audit(ctx,'EXPORT_GENERATED',id,{...context(spec,data.count,'generated',columns),bytes:file.buffer.length,durationMs:Date.now()-started});
  return {...file,id,count:data.count,filename:`halo-${spec.dataset}-${now().toISOString().slice(0,10)}.${spec.format}`};
 }catch(error){await logFailure(normalized?.spec||input,ctx,error.status===403?'FORBIDDEN':error.status===429?'BUSY':'GENERATION_REJECTED');if(error.status)throw error;fail('No pudimos generar el archivo. No se inició una descarga.',503);}finally{if(locked){active.delete(ctx.user.id);totalActive--;}}}
 async function options(key,kind,user,query={}){const entry=availableDatasets(user).find(e=>e.id===key);if(!entry||!entry.filters.includes(kind))fail('Este filtro no está disponible.',403);
  if(Object.entries(query).some(([k,v])=>!['q','page'].includes(k)||typeof v!=='string'||v.length>100))fail('Consulta de opciones inválida.');
  let rows=[];if(['cellId','meetingId'].includes(kind)){const scope=cellReadScope(user,key==='attendance'?'asistencia.ver':'celulas.ver');rows=kind==='cellId'?(await pool.query('SELECT id,"displayCode" label FROM cells WHERE ($1 OR id=ANY($2::uuid[])) ORDER BY "displayCode" LIMIT 501',[scope.all,scope.ids])).rows:(await pool.query('SELECT m.id,c."displayCode"||\' · \'||m.date::text label FROM cell_meetings m JOIN cells c ON c.id=m."cellId" WHERE ($1 OR c.id=ANY($2::uuid[])) ORDER BY m.date DESC,m.id LIMIT 501',[scope.all,scope.ids])).rows;}
  else if(['departmentId','organizationUnit'].includes(kind)){const scope=kind==='departmentId'?departmentScope(user):{all:scopeFor(user,'personas.ver').all,ids:[]};rows=kind==='departmentId'?(await pool.query('SELECT id,name label FROM organizational_units WHERE ($1 OR id=ANY($2::uuid[])) ORDER BY name,id LIMIT 501',[scope.all,scope.ids])).rows:(await pool.query('SELECT id,name label FROM organizational_units ORDER BY name,id LIMIT 501')).rows;}
  else if(kind==='office')rows=(await officeCatalog(pool)).map(o=>({id:o.id,label:o.name}));
  else if(kind==='recipientId')rows=(await createAppointmentsService(pool,{timezone}).recipients({}, {user})).items.map(r=>({id:r.id,label:r.name}));
  else if(['zone','sector'].includes(kind))rows=(await territorialUnits(pool,user)).items.filter(u=>u.level===(kind==='zone'?'ZONE':'SECTOR')).map(u=>({id:u.id,label:u.label}));
  else if(['responsibleId','personId'].includes(kind)){const data=await peopleOptions(pool,scopeFor(user,'personas.ver'),query);return {...data,items:data.items.map(p=>({id:p.id,label:[p.names,p.lastNames].join(' ')}))};}
  else if(kind==='newcomerId'&&scopeFor(user,'nuevos.ver').all)rows=(await pool.query('SELECT id,concat_ws(\' \',data->>\'names\',data->>\'lastNames\') label FROM newcomers ORDER BY label,id LIMIT 501')).rows;
  return {items:rows.slice(0,500),more:rows.length>500};
 }
 return {catalog,preview,generate,options,logFailure,delivered:(ctx,id,success)=>audit(ctx,success?'EXPORT_SENT':'EXPORT_DELIVERY_FAILED',id,{result:success?'sent':'connection_closed'})};
}
