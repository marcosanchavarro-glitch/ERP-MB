import {test} from 'node:test';
import assert from 'node:assert/strict';
import {randomUUID,createHash} from 'node:crypto';
import {mkdir,writeFile,rm} from 'node:fs/promises';
import {resolve,join,sep} from 'node:path';
import {fixture,account,testServer,httpClient} from './helpers.mjs';
import {createHealth,migrationManifest} from '../server/operations/health.mjs';
import {createAlerts} from '../server/operations/alerts.mjs';
import {createMetrics} from '../server/operations/metrics.mjs';
import {projectBackupEvidence,readBackupEvidence} from '../server/operations/backups.mjs';
import {inspectBackups,probeApplication,probeTransition} from '../scripts/lib/operations-check.mjs';
import {logRecord} from '../server/core/logger.mjs';
import {errorInfo} from '../server/operations/errors.mjs';
import {DomainError} from '../server/core/errors.mjs';
import {observePool} from '../server/operations/database.mjs';
import {requestContext,routeName} from '../server/operations/context.mjs';
import {execFile} from 'node:child_process';
import {promisify} from 'node:util';
const secret='NO_REGISTRAR_DOMICILIO_TELEFONO_CLAVE';
test('Proceso: arranque fallido y rechazo fatal cierran de forma segura sin secretos',async t=>{
 const run=promisify(execFile),f=await fixture();t.after(()=>f.close());const env={...process.env,NODE_ENV:'test',PORT:'0',HOST:'127.0.0.1',APP_ORIGIN:'http://127.0.0.1:5173',OPERATIONS_STATUS_FILE:'',SESSION_SECRET:randomUUID()+randomUUID()};
 for(const [source,databaseUrl,event]of [["await import('./scripts/serve.mjs')",'postgresql://synthetic:'+secret+'@127.0.0.1:1/test','application_start_failed'],["await import('./scripts/serve.mjs');setTimeout(()=>Promise.reject(new Error('"+secret+"')),50)",f.url,'fatal_rejection'],["await import('./scripts/serve.mjs');setTimeout(()=>{throw new Error('"+secret+"')},50)",f.url,'fatal_exception']]){
  let error;try{await run(process.execPath,['--input-type=module','-e',source],{env:{...env,DATABASE_URL:databaseUrl},windowsHide:true,timeout:10000});}catch(e){error=e;}assert.equal(error?.code,1);assert.ok(error.stdout.includes(event));assert.doesNotMatch(error.stdout+error.stderr,new RegExp(secret));assert.doesNotMatch(error.stdout+error.stderr,/postgresql:\/\//);
 }
});
async function limited(f,permission){const user=await account(f,[]);await f.pool.query("INSERT INTO user_permissions(id,user_id,permission,scope_type) VALUES($1,$2,$3,'global')",[randomUUID(),user.id,permission]);return user;}

test('Salud: conexión, caché compartida, migraciones, timeout y recuperación',async()=>{
 let now=1000,calls=0,fail=false;const expected=new Map([['001.sql','checksum']]),pool={async query(q){calls++;if(fail)throw Object.assign(new Error(secret),{code:'ECONNREFUSED'});return {rows:q.text.includes('schema_migrations')?[{name:'001.sql',checksum:'checksum'}]:[]};}};
 const health=createHealth(pool,expected,{now:()=>now,cacheMs:100,timeoutMs:20});assert.equal((await health.check()).status,'ok');await Promise.all(Array.from({length:10},()=>health.check()));assert.equal(calls,2);now+=101;fail=true;assert.equal((await health.check()).status,'unavailable');fail=false;now+=101;assert.equal((await health.check()).status,'ok');health.drain();assert.equal((await health.check()).status,'unavailable');
 const slow=createHealth({query:()=>new Promise(()=>{})},expected,{timeoutMs:10});const start=performance.now();assert.equal((await slow.check()).database,'timeout');assert.ok(performance.now()-start<250);
 const mismatch=createHealth({query:async()=>({rows:[]})},expected,{cacheMs:0});assert.equal((await mismatch.check()).migrations.status,'incompatible');
});

test('HTTP salud mínima y administración solo con permiso técnico explícito',async t=>{
 const f=await fixture();t.after(()=>f.close());const server=await testServer(f,{config:{healthCacheMs:0}}),anonymous=httpClient(server.base);assert.equal((await anonymous.request('/api/admin/system')).status,401);assert.deepEqual(await(await fetch(server.base+'/health/live')).json(),{status:'ok'});
 const user=await limited(f,'admin.usuarios.ver'),reader=httpClient(server.base);await reader.login(user);assert.equal((await reader.request('/api/admin/system')).status,403);
 const admin=await account(f),api=httpClient(server.base);await api.login(admin);const response=await api.request('/api/admin/system'),status=await response.json();assert.equal(response.status,200);assert.equal(status.migrations.status,'compatible');assert.equal(status.migrations.expected,24);assert.equal(status.backups.status,'unknown');assert.equal(status.notifications.external,'disabled');assert.ok(response.headers.get('cache-control').includes('no-store'));assert.doesNotMatch(JSON.stringify(status),/postgresql:|SESSION_SECRET|password|databaseUrl|sqlText|NO_REGISTRAR/);
 await f.pool.query("UPDATE schema_migrations SET checksum='incompatible' WHERE name='023_operational_monitoring.sql'");const fresh=createHealth(f.pool,await migrationManifest(),{cacheMs:0});assert.equal((await fresh.check()).status,'unavailable');
});

test('Errores: conexión/timeout seguros, correlación y rutas sin parámetros personales',async t=>{
 assert.equal(routeName({originalUrl:'/api/people/'+randomUUID()+'?q='+secret}),'/api/people/:unmatched');assert.equal(routeName({originalUrl:'/api/'+secret}),'/api/:unmatched');
 const f=await fixture();t.after(()=>f.close());const people={...f.people,list:async()=>{throw Object.assign(new Error(secret),{code:'ECONNREFUSED'});}},server=await testServer(f,{people}),admin=await account(f),api=httpClient(server.base);await api.login(admin);
 const response=await api.request('/api/people?q='+secret,{headers:{'X-Request-Id':secret}}),body=await response.json();assert.equal(response.status,503);assert.equal(body.requestId,response.headers.get('x-request-id'));assert.notEqual(body.requestId,secret);assert.doesNotMatch(JSON.stringify(body),new RegExp(secret));
 const metrics=server.server.operations.metrics.snapshot(f.pool);assert.ok(metrics.routes.some(r=>r.route==='/api/people/'&&r.errors===1));assert.ok(metrics.incidents.some(i=>i.requestId===body.requestId));assert.doesNotMatch(JSON.stringify(metrics),new RegExp(secret));
 for(const code of ['ETIMEDOUT','57014','53300','08006'])assert.equal(errorInfo({code}).status,503);assert.equal(errorInfo({code:'42P01'}).status,500);assert.equal(errorInfo(new DomainError(429,'Reintentar')).category,'rate_limit');
 const log=logRecord('error','request_error',{requestId:body.requestId,password:secret,token:secret,cookie:secret,body:secret,sql:secret,phone:secret,category:'database_connection'});assert.doesNotMatch(JSON.stringify(log),new RegExp(secret));
});

test('PostgreSQL: consultas lentas con correlación, sin SQL ni valores, soporte callback',async t=>{
 const f=await fixture();t.after(()=>f.close());const records=[],metrics=createMetrics({sink:(level,event,context)=>records.push({level,event,...context})}),remove=observePool(f.pool,metrics);t.after(remove);const requestId=randomUUID();await requestContext.run({requestId},()=>f.pool.query('SELECT pg_sleep(1.05)'));await new Promise((resolve,reject)=>f.pool.query('SELECT $1::text',[secret],error=>error?reject(error):resolve()));assert.equal(metrics.snapshot(f.pool).queries.count,2);assert.equal(records[0].event,'slow_database_query');assert.equal(records[0].requestId,requestId);assert.doesNotMatch(JSON.stringify(records),/pg_sleep|SELECT|NO_REGISTRAR/);
});

test('Alertas: espera, deduplicación, enfriamiento y recuperación',()=>{
 let now=0;const sent=[],alerts=createAlerts({now:()=>now,cooldownMs:100,notify:a=>sent.push(a)});alerts.evaluate('DATABASE_UNAVAILABLE',true,{afterMs:20});assert.equal(sent.length,0);now=21;alerts.evaluate('DATABASE_UNAVAILABLE',true,{afterMs:20});assert.equal(sent.length,1);for(let n=0;n<20;n++)alerts.evaluate('DATABASE_UNAVAILABLE',true);assert.equal(sent.length,1);now=122;alerts.evaluate('DATABASE_UNAVAILABLE',true);assert.equal(sent.length,2);alerts.evaluate('DATABASE_UNAVAILABLE',false);assert.equal(alerts.snapshot()[0].active,false);
 const metrics=createMetrics({now:()=>now,sink:()=>{}});for(let n=0;n<5;n++)metrics.request({route:'/api/people/',method:'GET',status:503,durationMs:100});assert.ok(metrics.snapshot({}).alerts.find(a=>a.key==='HTTP_ERRORS').active);now+=360000;metrics.request({route:'/api/people/',method:'GET',status:200,durationMs:1});assert.equal(metrics.snapshot({}).alerts.find(a=>a.key==='HTTP_ERRORS').active,false);
});

test('Respaldos: evidencia ausente, vencida, fallida y sin datos privados',async()=>{
 const now=Date.now(),evidence={format:1,environment:'test',checkedAt:new Date(now).toISOString(),latest:{createdAt:new Date(now-3600000).toISOString(),integrity:'checksum_verified',bytes:100,migrations:23,tableCount:59},privateKey:secret};assert.equal(projectBackupEvidence(evidence,now).status,'ok');assert.equal(projectBackupEvidence(evidence,now+25*3600000).status,'degraded');assert.equal(projectBackupEvidence({...evidence,lastRun:{status:'failed',at:new Date(now).toISOString()}},now).status,'unavailable');assert.equal(projectBackupEvidence({...evidence,latest:null},now).status,'unavailable');assert.equal((await readBackupEvidence(null)).status,'unknown');assert.doesNotMatch(JSON.stringify(projectBackupEvidence(evidence)),new RegExp(secret));
});

test('Operador: checksum real, corrupción, retención y restauración informada',async()=>{
 const root=resolve('.local/operations-test-'+randomUUID());assert.ok(root.startsWith(resolve('.local')+sep));await mkdir(root,{recursive:true});try{const now=Date.now(),bytes=Buffer.from('HALOBK01 DATOS SINTETICOS: NO ES UN RESPALDO REAL'.repeat(3)),name=join(root,'halo-test-daily-fixture.halobak');await writeFile(name,bytes);await writeFile(name+'.json',JSON.stringify({environment:'test',status:'complete',createdAt:new Date(now).toISOString(),purpose:'daily',encrypted:true,cipher:'AES-256-GCM',bytes:bytes.length,sha256:createHash('sha256').update(bytes).digest('hex'),migrations:23,tableCount:59}));const report=join(root,'restore.json');await writeFile(report,JSON.stringify({status:'verified',allTableHashesMatch:true,application:{ready:true},tables:59,migrations:23}));let result=await inspectBackups({directory:root,environment:'test',restoreReportFile:report});assert.equal(result.latest.integrity,'checksum_verified');assert.equal(result.restore.status,'verified');assert.equal(result.retention.daily,1);await writeFile(name,'corrupto');result=await inspectBackups({directory:root,environment:'test'});assert.equal(projectBackupEvidence(result).status,'unavailable');}finally{await rm(root,{recursive:true,force:true});}
});

test('Sonda externa: lecturas limitadas, fallo, espera y recuperación; sin reintentar escrituras',async()=>{
 const calls=[],probe=await probeApplication('https://example.invalid',{fetcher:async(url,options)=>{calls.push({path:url.pathname,method:options.method||'GET'});return new Response(url.pathname.startsWith('/health/')?'{"status":"ok"}':url.pathname==='/'?'<div id="app"></div>':'export {};',{status:200,headers:{'content-type':url.pathname.startsWith('/health/')?'application/json':url.pathname==='/'?'text/html':'text/javascript'}});}});assert.equal(probe.ok,true);assert.equal(calls.length,4);assert.ok(calls.every(c=>c.method==='GET'));assert.equal((await probeApplication('https://example.invalid',{fetcher:async()=>new Response('{"status":"ok"}',{headers:{'content-type':'application/json'}})})).results[0].ok,true);assert.equal((await probeApplication('https://example.invalid',{fetcher:async()=>{throw Error(secret);}})).ok,false);await assert.rejects(()=>probeApplication('https://user:password@example.invalid'));
 let transition=probeTransition(null,{ok:false},{now:0,afterMs:100});assert.equal(transition.event,null);transition=probeTransition(transition.state,{ok:false},{now:101,afterMs:100});assert.equal(transition.event,'PROBE_UNAVAILABLE');assert.equal(probeTransition(transition.state,{ok:false},{now:102,afterMs:100}).event,null);assert.equal(probeTransition(transition.state,{ok:true},{now:103}).event,'PROBE_RECOVERED');
});

test('Diagnóstico del navegador: datos cerrados, sin mensajes/URL, límite por IP',async t=>{
 const f=await fixture();t.after(()=>f.close());const server=await testServer(f),api=httpClient(server.base);const requestId=randomUUID(),payload={kind:'network',phase:'startup',asset:'configuration',status:503,relatedRequestId:requestId,documentProtocol:'h2'};assert.equal((await api.request('/api/diagnostics/client',{method:'POST',body:JSON.stringify({...payload,message:secret})})).status,400);assert.equal((await api.request('/api/diagnostics/client',{method:'POST',body:JSON.stringify({...payload,documentProtocol:secret})})).status,400);assert.equal((await api.request('/api/diagnostics/client',{method:'POST',body:JSON.stringify(payload)})).status,204);for(let n=0;n<7;n++)await api.request('/api/diagnostics/client',{method:'POST',body:JSON.stringify(payload)});assert.equal((await api.request('/api/diagnostics/client',{method:'POST',body:JSON.stringify(payload)})).status,429);assert.ok(server.server.operations.metrics.snapshot(f.pool).incidents.some(i=>i.category==='client_network'));
});
