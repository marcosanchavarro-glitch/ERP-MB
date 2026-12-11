import {randomUUID} from 'node:crypto';
import {fixture,account} from './helpers.mjs';
import {principal} from '../server/identity/authorization.mjs';
import {blankPerson} from '../src/domain/person.js';
import {blankCell} from '../src/domain/cell.js';
import {installationToday} from '../server/core/calendar.mjs';
import {calendarAdd} from '../src/domain/calendar.js';
import {weekStart} from '../src/domain/meeting.js';
import {createCellsService} from '../server/cells/service.mjs';
import {createAppointmentsService} from '../server/appointments/service.mjs';
import {createNewcomersService} from '../server/newcomers/service.mjs';
export async function exportsFixture(){
 const f=await fixture(),admin=await account(f),user=await principal(f.pool,admin.id),ctx={user,sessionKey:'synthetic-session',requestId:randomUUID()},today=installationToday();
 try{
 const people=[];for(const [names,lastNames]of [['María','Gómez'],['Juana','Pérez'],['Oculta','Sintética']])people.push(await f.people.save({...blankPerson(),names,lastNames,sex:'MUJER',birthDate:'2000-02-29',phone:'01100123456',locality:'Virrey del Pino',address:'Domicilio FICTICIO 123'},{actorId:admin.id,acknowledgeDuplicates:true}));
 const cells=createCellsService(f.pool),a=await cells.save({cell:{...blankCell(),groupCode:'X',generation:1,openedDate:'2026-01-01',meetingDay:'1',meetingTime:'19:00'}},ctx),b=await cells.save({cell:{...blankCell(),groupCode:'Y',generation:1,openedDate:'2026-01-01'}},ctx);
 for(const [i,p]of people.entries()){const cell=i===2?b:a;await cells.move(cell.id,{kind:'ASSIGN',personId:p.id,role:i===0?'LEADER':'MEMBER',date:calendarAdd(today,-30),version:(await cells.get(cell.id)).version},ctx);}
 const schedule=(await f.pool.query('SELECT id FROM cell_schedules WHERE "cellId"=$1 ORDER BY sequence DESC LIMIT 1',[a.id])).rows[0].id;
 const meetings=[];for(const [i,status]of ['SCHEDULED','RECORDED'].entries()){const week=calendarAdd(weekStart(today),-7*i),id=randomUUID();await f.pool.query('INSERT INTO cell_meetings(id,"cellId",week,date,time,"scheduleId",status,"createdBy","updatedBy","snapshotAt","loadedAt") VALUES($1,$2,$3,$3,\'19:00\',$4,$5,$6,$6,CASE WHEN $5=\'RECORDED\' THEN now() END,CASE WHEN $5=\'RECORDED\' THEN now() END)',[id,a.id,week,schedule,'SCHEDULED',admin.id]);meetings.push(id);}
 await f.pool.query(`INSERT INTO meeting_attendance("meetingId","personId","membershipId",role,"startDate","endDate",status) SELECT $1,"personId",id,role,"startDate","endDate",NULL::text FROM cell_memberships WHERE "cellId"=$2 AND "endDate" IS NULL`,[meetings[1],a.id]);
 await f.pool.query('UPDATE cell_meetings SET status=\'OPEN\',"snapshotAt"=now() WHERE id=$1',[meetings[1]]);
 await f.pool.query('UPDATE meeting_attendance SET status=CASE WHEN "personId"=$2 THEN \'PRESENT\' ELSE \'ABSENT\' END WHERE "meetingId"=$1',[meetings[1],people[0].id]);
 await f.pool.query('UPDATE cell_meetings SET status=\'RECORDED\',"loadedAt"=now() WHERE id=$1',[meetings[1]]);
 const appointments=createAppointmentsService(f.pool),recipient=await appointments.saveRecipient(null,{name:'Responsable FICTICIO',active:true},ctx);await appointments.save(null,{recipientId:recipient.id,date:today,time:'10:00',duration:30,externalName:'Solicitante PRIVADO FICTICIO',externalPhone:'01100000000',reason:'NO_EXPORTAR_MOTIVO_CONFIDENCIAL',privacy:'PRIVADA'},ctx);
 await createNewcomersService(f.pool).save({data:{names:'Nuevo',lastNames:'FICTICIO',phone:'01100111222',notes:'NO_EXPORTAR_NOTA_INTERNA'},arrivalDate:today},ctx);
 const units=[randomUUID(),randomUUID()];for(const [i,id]of units.entries())await f.pool.query('INSERT INTO organizational_units(id,name,created_by,updated_by) VALUES($1,$2,$3,$3)',[id,'Departamento FICTICIO '+i,admin.id]);
 for(const [i,id]of units.entries())await f.pool.query('INSERT INTO organizational_assignments(id,person_id,unit_id,responsibility,responsibility_key,is_responsible,start_date,created_by,notes) VALUES($1,$2,$3,\'Coordinación\',\'coordinacion\',true,$4,$5,\'NO_EXPORTAR_NOTA_EQUIPO\')',[randomUUID(),people[i===0?0:2].id,id,calendarAdd(today,-10),admin.id]);
 await f.pool.query('INSERT INTO departmental_activities(id,unit_id,title,activity_date,start_time,created_by,updated_by,notes,responsible_id) VALUES($1,$2,\'Actividad FICTICIA\',$3,\'18:00\',$4,$4,\'NO_EXPORTAR_NOTA_ACTIVIDAD\',$5)',[randomUUID(),units[0],today,admin.id,people[0].id]);
 const tree=[];let parent=null;for(const [level,name]of [['COUNTRY','País FICTICIO'],['PROVINCE','Provincia FICTICIA'],['MUNICIPALITY','Municipio FICTICIO'],['LOCALITY','Localidad FICTICIA'],['ZONE','Zona FICTICIA'],['SECTOR','Sector FICTICIO']]){const id=randomUUID();await f.pool.query('INSERT INTO territory_units(id,level,parent_id,name,updated_by) VALUES($1,$2,$3,$4,$5)',[id,level,parent,name,admin.id]);tree.push(id);parent=id;}
 await f.pool.query('INSERT INTO cell_territory(cell_id,unit_id,updated_by) VALUES($1,$2,$3)',[a.id,parent,admin.id]);
 await f.pool.query('INSERT INTO evangelism_outings(id,title,date,start_time,created_by,updated_by,responsible_id,organizer,unit_id,participant_count) VALUES($1,\'Salida FICTICIA\',$2,\'15:00\',$3,$3,$4,\'Organizacion FICTICIA\',$5,1)',[randomUUID(),today,admin.id,admin.id,parent]);
 async function limited(grants,personId){const u=await account(f,[]);if(personId)await f.pool.query('UPDATE users SET person_id=$2 WHERE id=$1',[u.id,personId]);for(const [permission,scopeType='global',scopeId=null]of grants)await f.pool.query('INSERT INTO user_permissions(id,user_id,permission,scope_type,scope_id) VALUES($1,$2,$3,$4,$5)',[randomUUID(),u.id,permission,scopeType,scopeId]);return {credentials:u,user:await principal(f.pool,u.id),sessionKey:'limited-session',requestId:randomUUID()};}
 return {f,admin,ctx,people,a,b,today,meetings,units,tree,limited};
 }catch(error){await f.close();throw error;}
}
