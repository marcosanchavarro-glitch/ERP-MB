import {scopeFor,requirePermission} from '../identity/authorization.mjs';
import {departmentScope} from '../departments/policy.mjs';
import {canConsultOffices} from '../people/ecclesiastical.mjs';
import {organizationScope,treeSQL} from '../territory/organization.mjs';
import {territoryFilters} from '../territory/filters.mjs';
import {peopleFilter} from '../people/repository.mjs';
import {newcomerStateSql} from '../newcomers/state.mjs';
import {normalizeText,normalizePhone} from '../../src/domain/person.js';
import {installationToday} from '../core/calendar.mjs';
import {cellReadScope} from './catalog.mjs';
import {DomainError} from '../core/errors.mjs';
const quote=k=>'"'+k+'"';
export async function exportQuery(db,key,q,user,{today=installationToday()}={}){
 const values=[],bind=v=>{values.push(v);return '$'+values.length;},conditions=[];
 const scoped=(s,id)=>`(${bind(s.all)}::boolean OR ${id}=ANY(${bind(s.ids)}::uuid[]))`;
 const like=(column,value)=>{if(value)conditions.push(`${column} ILIKE ${bind('%'+value.trim().replace(/[\\%_]/g,'\\$&')+'%')} ESCAPE '\\'`);};
 const equal=(column,value)=>{if(value)conditions.push(`${column}=${bind(value)}`);};
 const period=(column)=>{if(q.from)conditions.push(`(${column})::date>=${bind(q.from)}::date`);if(q.to)conditions.push(`(${column})::date<=${bind(q.to)}::date`);};
 const result=(select,from,extra='')=>({sql:`${extra} SELECT ${select} ${from}${conditions.length?' WHERE '+conditions.join(' AND '):''}`,values});
 const fullName=p=>`concat_ws(' ',${p}.names,${p}."lastNames")`;
 if(key==='people'||key==='offices'){
  const read=requirePermission(user,'personas.ver'),shared=await peopleFilter(db,q,{...read,organizationHistory:scopeFor(user,'personas.historial')});values.push(...shared.values);
  const cells=cellReadScope(user),visible=scoped(cells,'c.id'),day=bind(today),born='p."birthDate"::date';
  // Same calendar rule as birthdayInfo: Feb 29 is clamped to Feb 28 in a
  // non-leap year. Contract tests compare this SQL with the domain helper.
  const year=`extract(year from ${day}::date)::int`,month=`extract(month from ${born})::int`,date=`make_date(${year},${month},least(extract(day from ${born})::int,extract(day from (make_date(${year},${month},1)+interval '1 month - 1 day'))::int))`;
  const age=`CASE WHEN ${born} BETWEEN '1800-01-01'::date AND ${day}::date THEN ${year}-extract(year from ${born})::int-CASE WHEN ${date}>${day}::date THEN 1 ELSE 0 END END`;
  if(q.minAge)conditions.push(`${age}>=${bind(Number(q.minAge))}`);if(q.maxAge)conditions.push(`${age}<=${bind(Number(q.maxAge))}`);
  if(q.cellId){if(!cells.all&&!cells.ids.includes(q.cellId))throw new DomainError(404,'No encontramos esta célula.');conditions.push(`EXISTS(SELECT 1 FROM cell_memberships m WHERE m."personId"=p.id AND m."cellId"=${bind(q.cellId)}::uuid AND m."endDate" IS NULL AND m."startDate"<=${day}::date)`);}
  const columns=`p.id,${fullName('p')} name,p."birthDate",${age} age,p.status,p.locality,p.phone,p.document,p.address,p.email,
   (SELECT string_agg(c."displayCode",', ' ORDER BY c."displayCode") FROM cell_memberships m JOIN cells c ON c.id=m."cellId" WHERE m."personId"=p.id AND m."endDate" IS NULL AND m."startDate"<=${day}::date AND ${visible}) cells,
   (SELECT o.name FROM ecclesiastical_appointments a JOIN ecclesiastical_offices o ON o.id=a.office_id WHERE a.person_id=p.id ORDER BY a.effective_date DESC,a.sequence DESC LIMIT 1) office,
   (SELECT a.effective_date FROM ecclesiastical_appointments a WHERE a.person_id=p.id ORDER BY a.effective_date DESC,a.sequence DESC LIMIT 1) "startDate",
   (SELECT string_agg(DISTINCT u.name,', ' ORDER BY u.name) FROM organizational_assignments a JOIN organizational_units u ON u.id=a.unit_id WHERE a.person_id=p.id AND a.end_date IS NULL) areas`;
  const built=result(columns,'FROM permitted_people p',`WITH permitted_people AS (SELECT * FROM people ${shared.filter})`);
  if(key==='offices')built.sql=`SELECT * FROM (${built.sql}) offices WHERE office IS NOT NULL`;return built;
 }
 if(['cells','members','territoryCells'].includes(key)){
  const cells=key==='territoryCells'?organizationScope(user):cellReadScope(user),person=scopeFor(user,'personas.ver');let cte='';
  if(key==='territoryCells'){const filter=territoryFilters(q,cells);values.push(...filter.values);cte=`WITH permitted_cells AS (SELECT * FROM cells WHERE ${filter.where.join(' AND ')})`;}
  else {conditions.push(scoped(cells,'c.id'));if(q.cellId){if(!cells.all&&!cells.ids.includes(q.cellId))throw new DomainError(404,'No encontramos esta célula.');equal('c.id',q.cellId);}if(q.status&&q.status!=='ALL')equal('c.status',q.status);equal('c.gender',q.gender);equal('c."groupCode"',q.groupCode);equal('c."meetingDay"',q.meetingDay);like('c.locality',q.locality);}
  const visiblePerson=`(${scoped(person,'p.id')} OR c.id=ANY(${bind(scopeFor(user,'lider.portal').all?user.leaderCellIds||[]:[])}::uuid[]))`;
  if(key==='members'){conditions.push('m."endDate" IS NULL',visiblePerson);equal('m.role',q.role);like('p."sortName"',normalizeText(q.q));return result(`m.id,${fullName('p')} name,c."displayCode" cell,m.role,m."startDate"`,'FROM cells c JOIN cell_memberships m ON m."cellId"=c.id JOIN people p ON p.id=m."personId"');}
  if(key!=='territoryCells')like('c."displayCode"',q.q);
  const peopleNames=role=>`(SELECT string_agg(${fullName('p')},', ' ORDER BY p."sortName") FROM cell_memberships m JOIN people p ON p.id=m."personId" WHERE m."cellId"=c.id AND m."endDate" IS NULL AND m.role='${role}' AND ${visiblePerson})`;
  return result(`c.id,c."displayCode" code,c.status,c.locality,c."meetingDay",c."meetingTime",c.address,
   (SELECT count(*)::int FROM cell_memberships m WHERE m."cellId"=c.id AND m."endDate" IS NULL) members,${peopleNames('LEADER')} leaders,${peopleNames('ASSISTANT')} assistants,
   (SELECT string_agg(DISTINCT coalesce(z.name,u.name),', ') FROM cell_territory ct JOIN territory_units u ON u.id=ct.unit_id LEFT JOIN territory_units z ON z.id=u.parent_id AND z.level='ZONE' WHERE ct.cell_id=c.id AND (u.level='ZONE' OR z.id IS NOT NULL)) zone,
   (SELECT string_agg(u.name,', ') FROM cell_territory ct JOIN territory_units u ON u.id=ct.unit_id WHERE ct.cell_id=c.id AND u.level='SECTOR') sector,
   c."coverageRadiusMeters" radius,c."coordinateStatus",CASE WHEN c."coordinateStatus"='VERIFIED' THEN c.latitude END latitude,CASE WHEN c."coordinateStatus"='VERIFIED' THEN c.longitude END longitude`,key==='territoryCells'?'FROM permitted_cells c':'FROM cells c',cte);
 }
 if(key==='attendance'){
  const cells=cellReadScope(user,'asistencia.ver');conditions.push(scoped(cells,'c.id'),"m.status<>'CANCELLED'");if(q.cellId){if(!cells.all&&!cells.ids.includes(q.cellId))throw new DomainError(404,'No encontramos esta célula.');equal('c.id',q.cellId);}equal('m.id',q.meetingId);period('m.date');
  const status="CASE WHEN m.status IN ('RECORDED','CLOSED') THEN coalesce(a.status,'UNRECORDED') ELSE 'UNRECORDED' END";equal(status,q.attendanceStatus);
  return result(`m.id::text||':'||p.id::text id,m.date,c."displayCode" cell,${fullName('p')} name,${status} status,m.status "meetingStatus"`,
   `FROM cell_meetings m JOIN cells c ON c.id=m."cellId" JOIN LATERAL (
    SELECT a."personId",a.status FROM meeting_attendance a WHERE a."meetingId"=m.id
    UNION ALL SELECT DISTINCT cm."personId",NULL::text FROM cell_memberships cm WHERE cm."cellId"=m."cellId" AND cm."startDate"<=m.date AND (cm."endDate" IS NULL OR cm."endDate">m.date) AND m."snapshotAt" IS NULL AND NOT EXISTS(SELECT 1 FROM meeting_attendance old WHERE old."meetingId"=m.id AND old."personId"=cm."personId")
   ) a ON true JOIN people p ON p.id=a."personId"`);
 }
 if(key==='newcomers'){
  like('n.name_key',normalizeText(q.q));if(q.state)conditions.push(`${newcomerStateSql}=${bind(q.state)}`);equal('n."cellId"',q.cellId);period('n.arrival_date');
  return result(`n.id,concat_ws(' ',n.data->>'names',n.data->>'lastNames') name,n.arrival_date "arrivalDate",${newcomerStateSql} status,n."displayCode" cell,n.attendances,n.data->>'phone' phone`,'FROM newcomer_progress n');
 }
 if(['areas','departmentMembers','activities'].includes(key)){
  const scope=departmentScope(user);conditions.push(scoped(scope,'u.id'));if(key!=='areas'||!canConsultOffices(user))conditions.push('u.active');if(q.departmentId){if(!scope.all&&!scope.ids.includes(q.departmentId))throw new DomainError(404,'No encontramos este departamento.');equal('u.id',q.departmentId);}
  if(key==='areas'){like('u.name',q.q);if(q.active)equal('u.active',q.active==='true');return result(`u.id,u.name,parent.name parent,CASE WHEN u.active THEN 'Activa' ELSE 'Inactiva' END active`,'FROM organizational_units u LEFT JOIN organizational_units parent ON parent.id=u.parent_id');}
  if(key==='departmentMembers'){
   const person=scopeFor(user,'personas.ver'),explicit=user.grants.filter(g=>['departamentos.ver','departamentos.gestionar'].includes(g.permission));
   const visible=`(${bind(explicit.some(g=>g.scope_type==='global'))}::boolean OR u.id=ANY(${bind(explicit.filter(g=>g.scope_type==='area').map(g=>g.scope_id))}::uuid[]) OR ${scoped(person,'p.id')})`;conditions.push(visible);
   if(q.history==='true'){const h=scopeFor(user,'personas.historial'),manage=departmentScope(user,true);conditions.push('a.end_date IS NOT NULL',`(${scoped(h,'p.id')} OR ${bind(scopeFor(user,'departamentos.gestionar').all)}::boolean OR u.id=ANY(${bind(user.grants.filter(g=>g.permission==='departamentos.gestionar'&&g.scope_type==='area').map(g=>g.scope_id))}::uuid[]))`);}else conditions.push('a.end_date IS NULL');
   if(q.responsible)equal('a.is_responsible',q.responsible==='true');like('p."sortName"',normalizeText(q.q));return result(`a.id,${fullName('p')} name,u.name unit,a.responsibility,CASE WHEN a.is_responsible THEN 'Sí' ELSE 'No' END responsible,a.start_date "startDate",a.end_date "endDate"`,'FROM organizational_assignments a JOIN organizational_units u ON u.id=a.unit_id JOIN people p ON p.id=a.person_id');
  }
  like('a.title',q.q);equal('a.status',q.status);period('a.activity_date');return result('a.id,u.name unit,a.title,a.activity_date date,a.start_time time,a.status','FROM departmental_activities a JOIN organizational_units u ON u.id=a.unit_id');
 }
 if(key==='sites'){organizationScope(user);like('s.name',q.q);like('s.locality',q.locality);return result(`s.id,s.name,s.institution,s.address,s.locality,s."coordinateStatus",CASE WHEN s."coordinateStatus"='VERIFIED' THEN s.latitude END latitude,CASE WHEN s."coordinateStatus"='VERIFIED' THEN s.longitude END longitude`,'FROM institutional_sites s');}
 if(key==='zones'||key==='sectors'){
  const scope=organizationScope(user);conditions.push(`t.level='${key==='zones'?'ZONE':'SECTOR'}'`,`(${bind(scope.all)}::boolean OR EXISTS(SELECT 1 FROM cell_territory ct JOIN tree leaf ON leaf.id=ct.unit_id WHERE ct.cell_id=ANY(${bind(scope.ids)}::uuid[]) AND t.id=ANY(leaf.path)))`);like('t.name',q.q);if(q.active)equal('t.active',q.active==='true');equal('t.parent_id',q.zone);
  return result(`t.id,t.name,parent.name parent,CASE WHEN t.active THEN 'Activa' ELSE 'Inactiva' END active,t.survey_status "surveyStatus"`,'FROM tree t LEFT JOIN territory_units parent ON parent.id=t.parent_id',treeSQL);
 }
 if(key==='evangelism'){like('a.title',q.q);equal('a.status',q.status);equal('a.unit_id',q.zone);period('a.date');return result('a.id,a.title,a.date,a.start_time time,a.status,a.participant_count participants,u.name unit','FROM evangelism_outings a LEFT JOIN territory_units u ON u.id=a.unit_id');}
 throw new DomainError(404,'No encontramos este conjunto de datos.');
}
