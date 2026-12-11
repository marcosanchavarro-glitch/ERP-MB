import {test,before,after} from 'node:test';
import assert from 'node:assert/strict';
import {readFile,writeFile,mkdtemp,mkdir,rm,readdir,access} from 'node:fs/promises';
import {randomBytes} from 'node:crypto';
import {resolve,join,dirname,basename} from 'node:path';
import {execFileSync} from 'node:child_process';
import {fixture,account} from './helpers.mjs';
import {blankPerson} from '../src/domain/person.js';
import {connection,createBackup,rehearseRestore,unpackBackup,sha256,safeError,toolVersion,secureDirectory} from '../scripts/lib/protected-backup.mjs';
import {applicationSmoke} from '../scripts/lib/recovery-smoke.mjs';
import {retentionPlan,retainDaily} from '../scripts/lib/backup-retention.mjs';

const pgDump=process.env.PG_DUMP_BIN||resolve('.local/pg-clients/bin/pg_dump.exe'),pgRestore=process.env.PG_RESTORE_BIN||resolve('.local/pg-clients/bin/pg_restore.exe');
let available=true;try{await access(pgDump);await access(pgRestore);}catch{available=false;}
let f,root,keyFile,directory,workDirectory,backup,config,adminUrl,credentials;
const dummyUrl=(host,database='postgres',sslmode)=>{const url=new URL('postgresql://'+host+'/'+database);url.username='fixture';url.password='synthetic';if(sslmode)url.searchParams.set('sslmode',sslmode);return url.href;};
before(async()=>{
 if(!available)return;const u=new URL(process.env.TEST_DATABASE_URL||process.env.MIGRATION_DATABASE_URL);u.pathname='/postgres';adminUrl=u.href;connection(adminUrl,{localOnly:true});f=await fixture();credentials=await account(f);await f.people.save({...blankPerson(),names:'Persona Sintetica',lastNames:'Respaldo'},{actorId:credentials.id});
 root=await mkdtemp(join(resolve('.local'),'backup-test-'));keyFile=join(root,'test.backup-key');await writeFile(keyFile,randomBytes(32),{mode:0o600});directory=join(root,'backups');workDirectory=join(root,'restore');
 config={databaseUrl:f.url,keyFile,directory,pgDump,environment:'test',appCommit:'b739fb5'};backup=await createBackup(config);
});
after(async()=>{await f?.close();if(root){assert.equal(dirname(root),resolve('.local'));assert.ok(basename(root).startsWith('backup-test-'));await rm(root,{recursive:true,force:true});}});

test('Restauracion: rechaza destinos remotos y bases locales existentes antes de escribir',async()=>{
 assert.throws(()=>connection(dummyUrl('example.com'),{localOnly:true}),{code:'RESTORE_TARGET_NOT_ISOLATED'});
 assert.throws(()=>connection(dummyUrl('127.0.0.1','erp'),{localOnly:true}),{code:'RESTORE_TARGET_NOT_ISOLATED'});
 await assert.rejects(()=>rehearseRestore({adminUrl:dummyUrl('example.com')}),{code:'RESTORE_TARGET_NOT_ISOLATED'});
});
test('Respaldos: exige TLS externo, identidad explicita y mensajes sin credenciales',async()=>{
 assert.throws(()=>connection(dummyUrl('example.com','db','disable')),{code:'TLS_REQUIRED'});
 await assert.rejects(()=>secureDirectory(resolve('src/private-recovery')),{code:'PUBLIC_OR_PROJECT_DIRECTORY_REJECTED'});
 await assert.rejects(()=>createBackup({}),{code:'BACKUP_IDENTITY_REQUIRED'});
 assert.deepEqual(safeError({message:'secret',code:'password:secret'}),{code:'BACKUP_OPERATION_FAILED'});
 await assert.rejects(()=>toolVersion('nonexistent-halo-postgres-client'),{code:'POSTGRES_CLIENT_UNAVAILABLE'});
});
test('Respaldo y restauracion reales: hashes, relaciones, auditoria, autenticacion y permisos',{skip:!available},async()=>{
 const data=await readFile(backup.file);assert.equal(data.subarray(0,8).toString(),'HALOBK01');assert.equal(data.includes(Buffer.from('Persona Sintetica')),false);assert.equal(backup.manifest.sha256,await sha256(backup.file));
 const result=await rehearseRestore({file:backup.file,keyFile,workDirectory,adminUrl,pgRestore,verifyApplication:applicationSmoke(credentials)});
 assert.equal(result.status,'verified');assert.equal(result.migrations,backup.manifest.migrations);assert.equal(result.tables,59);assert.equal(result.allTableHashesMatch,true);assert.ok(result.foreignKeys>0);assert.ok(result.triggers>0);assert.equal(result.runtimePrivileges.audit_update,false);assert.equal(result.application.restoredCredentialsAccepted,true);
 assert.deepEqual(await readdir(workDirectory),[]);
 const c=await f.pool.query("SELECT count(*)::int n FROM pg_database WHERE datname LIKE 'erp_restore_%'");assert.equal(c.rows[0].n,0);
});
test('Archivos corruptos: checksum y autenticacion GCM fallan antes de restaurar',{skip:!available},async()=>{
 const file=join(directory,'corrupt.halobak'),data=await readFile(backup.file);data[50]^=1;await writeFile(file,data);const m={...backup.manifest};await writeFile(file+'.json',JSON.stringify(m));
 await assert.rejects(()=>unpackBackup({file,keyFile,workDirectory}),{code:'BACKUP_CHECKSUM_MISMATCH'});
 m.sha256=await sha256(file);await writeFile(file+'.json',JSON.stringify(m));await assert.rejects(()=>unpackBackup({file,keyFile,workDirectory}),{code:'BACKUP_AUTHENTICATION_FAILED'});assert.deepEqual(await readdir(workDirectory),[]);
});
test('Clave incorrecta y clave junto al respaldo: rechazo y limpieza',{skip:!available},async()=>{
 const wrong=join(root,'wrong.backup-key');await writeFile(wrong,randomBytes(32));await assert.rejects(()=>unpackBackup({file:backup.file,keyFile:wrong,workDirectory}),{code:'BACKUP_AUTHENTICATION_FAILED'});
 const adjacent=join(directory,'unsafe.backup-key');await writeFile(adjacent,randomBytes(32));await assert.rejects(()=>createBackup({...config,keyFile:adjacent}),{code:'KEY_MUST_BE_SEPARATE'});assert.deepEqual(await readdir(workDirectory),[]);
 const misleading=join(directory,'..unsafe.backup-key');await writeFile(misleading,randomBytes(32));await assert.rejects(()=>createBackup({...config,keyFile:misleading}),{code:'KEY_MUST_BE_SEPARATE'});
});
test('Error de conexion: no produce un respaldo valido ni filtra el error original',{skip:!available},async()=>{
 const u=new URL(f.url);u.port='1';await assert.rejects(()=>createBackup({...config,databaseUrl:u.href}),e=>{assert.ok(['ECONNREFUSED','ETIMEDOUT'].includes(e.code));assert.ok(!JSON.stringify(safeError(e)).includes(u.password));return true;});
 assert.equal((await readdir(directory)).filter(n=>n.endsWith('.partial')).length,0);
});
test('Migracion alterada: bloquea la restauracion antes de crear el destino',{skip:!available},async()=>{
 const row=(await f.pool.query('SELECT name,checksum FROM schema_migrations ORDER BY name LIMIT 1')).rows[0];try{
  await f.pool.query('UPDATE schema_migrations SET checksum=$1 WHERE name=$2',['0'.repeat(64),row.name]);const bad=await createBackup(config);
  await assert.rejects(()=>rehearseRestore({file:bad.file,keyFile,workDirectory,adminUrl,pgRestore}),{code:'MIGRATION_CHECKSUM_MISMATCH'});
 }finally{await f.pool.query('UPDATE schema_migrations SET checksum=$1 WHERE name=$2',[row.checksum,row.name]);}
 assert.deepEqual(await readdir(workDirectory),[]);
});
test('Retencion: siete dias y cuatro semanas sin borrar respaldos fuera del conjunto',()=>{
 const entries=Array.from({length:35},(_,i)=>({file:'backup-'+i,createdAt:new Date(Date.UTC(2026,11,4-i,18)).toISOString()})),plan=retentionPlan(entries);
 assert.ok(plan.keep.length<=11);for(let i=0;i<7;i++)assert.ok(plan.keep.includes('backup-'+i));assert.equal(plan.keep.length+plan.remove.length,35);
});
test('Retencion en disco: simulacion, poda acotada y conservacion de copias manuales',{skip:!available},async()=>{
 const dir=join(root,'retention');await mkdir(dir);for(let i=0;i<35;i++){const file=join(dir,'halo-test-daily-'+i+'.halobak');await writeFile(file,randomBytes(20));await writeFile(file+'.json',JSON.stringify({environment:'test',purpose:'daily',status:'complete',sha256:await sha256(file),createdAt:new Date(Date.UTC(2026,11,4-i,18)).toISOString()}));}
 const manual=join(dir,'halo-test-manual.halobak');await writeFile(manual,'manual');const simulated=await retainDaily(dir,'test');assert.equal(simulated.pruned,false);assert.equal((await readdir(dir)).length,71);
 const pruned=await retainDaily(dir,'test',{prune:true});assert.equal(pruned.pruned,true);assert.equal((await readdir(dir)).length,pruned.keep.length*2+1);assert.equal(await readFile(manual,'utf8'),'manual');
 const retained=pruned.keep[0];await writeFile(retained,'corrupt');await assert.rejects(()=>retainDaily(dir,'test',{prune:true}),{code:'RETENTION_REVIEW_REQUIRED'});assert.equal(await readFile(manual,'utf8'),'manual');
});
test('Git excluye contenedores, claves y directorios privados',()=>{
 for(const path of ['backups/sample.halobak','.local/private.json','sample.backup-key'])assert.equal(execFileSync('git',['check-ignore',path],{encoding:'utf8'}).trim(),path);
});
