import test from 'node:test';
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {fixture,account,testServer,httpClient} from './helpers.mjs';
import {principal} from '../server/identity/authorization.mjs';
import {blankPerson} from '../src/domain/person.js';
import {peopleOptions,personOptionQuery} from '../server/people/options.mjs';
import {departmentCandidates} from '../server/departments/service.mjs';
import {assignOrganization} from '../server/people/organization.mjs';
import {createCellsService} from '../server/cells/service.mjs';
import {blankCell} from '../src/domain/cell.js';
import {candidates} from '../server/cells/batch.mjs';
async function setup(t){const f=await fixture();t.after(()=>f.close());const user=await account(f),actor=await principal(f.pool,user.id),persons=[];for(let i=0;i<25;i++)persons.push(await f.people.save({...blankPerson(),names:i<2?'María':'Persona '+String.fromCharCode(65+i),lastNames:i<2?'Gómez':'Prueba',notes:'PRIVATE_NOTE',phone:'1112345678'},{actorId:user.id,acknowledgeDuplicates:true}));return {f,user,actor,persons};}
test('Selector: paginación limitada, búsqueda normalizada/literal y DTO mínimo por UUID',async t=>{
 const {f,persons}=await setup(t),scope={all:true,ids:[]},first=await peopleOptions(f.pool,scope,{}),second=await peopleOptions(f.pool,scope,{page:'2'});assert.equal(first.items.length,20);assert.equal(second.items.length,5);assert.equal(first.hasMore,true);assert.equal(second.hasMore,false);assert.equal(new Set([...first.items,...second.items].map(p=>p.id)).size,25);
 assert.equal((await peopleOptions(f.pool,scope,{q:'maria gomez'})).items.length,2);assert.equal((await peopleOptions(f.pool,scope,{q:'%'})).items.length,0);assert.equal((await peopleOptions(f.pool,scope,{q:"' OR 1=1 --"})).items.length,0);assert.deepEqual(Object.keys(first.items[0]).sort(),['id','lastNames','names']);assert.notEqual(persons[0].id,persons[1].id);assert.ok(!JSON.stringify(first).includes('PRIVATE'));
 for(const query of [{page:'0'},{page:'-1'},{page:'100000'},{q:['x']},{scope:'global'},{personId:persons[0].id}])assert.throws(()=>personOptionQuery(query),e=>e.status===422);
});
test('Selector: autenticación, alcances de Personas y líder sin acceso global a Matriz',async t=>{
 const {f,persons}=await setup(t),s=await testServer(f),c=httpClient(s.base),user=await account(f,[]);assert.equal((await c.request('/api/people/options')).status,401);await c.login(user);assert.equal((await c.request('/api/people/options')).status,403);
 await f.pool.query("INSERT INTO user_permissions(id,user_id,permission,scope_type) VALUES($1,$2,'lider.portal','global')",[randomUUID(),user.id]);assert.equal((await c.request('/api/people/options')).status,403);
 await f.pool.query("INSERT INTO user_permissions(id,user_id,permission,scope_type,scope_id) VALUES($1,$2,'personas.ver','person',$3)",[randomUUID(),user.id,persons[0].id]);const data=await(await c.request('/api/people/options')).json();assert.deepEqual(data.items.map(p=>p.id),[persons[0].id]);assert.equal(data.hasMore,false);assert.equal((await c.request('/api/people/options?scope=global')).status,422);await f.pool.query('DELETE FROM user_permissions WHERE user_id=$1',[user.id]);assert.equal((await c.request('/api/people/options')).status,403);
});
test('Selector: departamento exacto sin ampliar consulta de Matriz ni subáreas',async t=>{
 const {f,actor,persons}=await setup(t),units=(await f.pool.query("SELECT id,catalog_key FROM organizational_units WHERE catalog_key IN('multimedia','recepcion')")).rows,mm=units.find(u=>u.catalog_key==='multimedia').id,rec=units.find(u=>u.catalog_key==='recepcion').id;for(const p of persons)await assignOrganization(f.pool,p.id,{unitId:mm,responsibility:'Integrante',isResponsible:false,startDate:'2025-01-01',operationId:randomUUID()},actor);
 const user=await account(f,[]);await f.pool.query("INSERT INTO user_permissions(id,user_id,permission,scope_type,scope_id) VALUES($1,$2,'departamentos.gestionar','area',$3)",[randomUUID(),user.id,mm]);const principalUser=await principal(f.pool,user.id),first=await departmentCandidates(f.pool,mm,principalUser,{}),second=await departmentCandidates(f.pool,mm,principalUser,{page:'2'});assert.equal(first.items.length,20);assert.equal(second.items.length,5);assert.ok(first.hasMore);await assert.rejects(()=>departmentCandidates(f.pool,rec,principalUser,{}),e=>e.status===404);await assert.rejects(()=>departmentCandidates(f.pool,mm,principalUser,{},true),e=>e.status===403);
});
test('Selector: disponibilidad celular preserva reglas y no devuelve DNI/teléfono en variante visual',async t=>{
 const {f,actor,user:admin}=await setup(t),cell=await createCellsService(f.pool).save({cell:{...blankCell(),groupCode:'J',openedDate:'2025-01-01'}},{user:actor}),data=await candidates(f.pool,cell.id,{selector:'1'},{user:actor});assert.equal(data.items.length,20);assert.equal(data.hasMore,true);assert.ok(data.items.every(p=>p.state==='AVAILABLE'));assert.ok(data.items.every(p=>!Object.hasOwn(p,'document')&&!Object.hasOwn(p,'phone')&&!Object.hasOwn(p,'notes')));
 const server=await testServer(f),client=httpClient(server.base);await client.login(admin);assert.equal((await client.request('/api/cells/'+cell.id+'/candidates?selector=1')).status,200);assert.equal((await client.request('/api/cells/'+cell.id+'/candidates?selector=invalid')).status,422);assert.equal((await client.request('/api/cells?selector=1')).status,422);const user=await account(f,[]);await assert.rejects(async()=>candidates(f.pool,cell.id,{selector:'1'},{user:await principal(f.pool,user.id)}),e=>e.status===403);
});
