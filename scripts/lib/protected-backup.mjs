import {spawn,execFileSync} from 'node:child_process';
import {createReadStream,createWriteStream} from 'node:fs';
import {mkdir,readFile,writeFile,rename,rm,stat,open,appendFile,chmod,mkdtemp} from 'node:fs/promises';
import {resolve,dirname,relative,isAbsolute,join,sep} from 'node:path';
import {createHash,createCipheriv,createDecipheriv,randomBytes,randomUUID} from 'node:crypto';
import {Readable} from 'node:stream';
import {pipeline} from 'node:stream/promises';
import pg from 'pg';
import {grantRuntime} from '../../server/db/runtime-grants.mjs';
import {migrationChecksum,matchesMigration} from '../../server/db/migration-checksum.mjs';

const magic=Buffer.from('HALOBK01'),qid=s=>'"'+s.replaceAll('"','""')+'"';
const outside=rel=>rel==='..'||rel.startsWith('..'+sep)||isAbsolute(rel);
export const safeError=error=>({code:/^[A-Z0-9_]{2,40}$/.test(error.code||'')?error.code:'BACKUP_OPERATION_FAILED'});
function fail(code){throw Object.assign(new Error(code),{code});}
export async function secureDirectory(path){
 const rel=relative(resolve(import.meta.dirname,'../..'),resolve(path));
 if(!rel||(!outside(rel)&&!['.local','backups'].includes(rel.split(/[\\/]/)[0].toLowerCase())))fail('PUBLIC_OR_PROJECT_DIRECTORY_REJECTED');
 await mkdir(path,{recursive:true,mode:0o700});
 if(process.platform==='win32'){
  const sid=execFileSync('powershell.exe',['-NoProfile','-NonInteractive','-Command','[System.Security.Principal.WindowsIdentity]::GetCurrent().User.Value'],{encoding:'utf8',windowsHide:true}).trim();
  execFileSync('icacls.exe',[resolve(path),'/inheritance:r','/grant:r',`*${sid}:(OI)(CI)F`,'*S-1-5-18:(OI)(CI)F'],{stdio:'ignore',windowsHide:true});
 }else await chmod(path,0o700);
}
export function connection(url,{localOnly=false}={}){
 const u=new URL(url);if(!['postgres:','postgresql:'].includes(u.protocol))fail('INVALID_DATABASE_URL');
 const local=['127.0.0.1','localhost','[::1]'].includes(u.hostname);
 if(localOnly&&(!local||u.pathname!=='/postgres'))fail('RESTORE_TARGET_NOT_ISOLATED');
 if(u.searchParams.get('sslmode')==='disable'&&!local)fail('TLS_REQUIRED');
 for(const k of ['sslmode','sslcert','sslkey','sslrootcert'])u.searchParams.delete(k);
 return {url:u,local,config:{connectionString:u.href,connectionTimeoutMillis:15000,...(!local?{ssl:{rejectUnauthorized:true},enableChannelBinding:true}:{})}};
}
function pgEnv(url,readOnly=false){const {url:u,local}=connection(url);return {...process.env,PGHOST:u.hostname.replace(/^\[|\]$/g,''),PGPORT:u.port||'5432',PGDATABASE:decodeURIComponent(u.pathname.slice(1)),PGUSER:decodeURIComponent(u.username),PGPASSWORD:decodeURIComponent(u.password),PGSSLMODE:local?'disable':'verify-full',...(!local?{PGSSLROOTCERT:process.env.BACKUP_CA_FILE||'system'}:{}),PGCONNECT_TIMEOUT:'15',PGAPPNAME:'halo-protected-backup',PGOPTIONS:`-c timezone=UTC${readOnly?' -c default_transaction_read_only=on':''}`};}
function processTool(bin,args,env){const child=spawn(bin,args,{env,windowsHide:true,stdio:['pipe','pipe','pipe']});let category='POSTGRES_TOOL_FAILED';child.stderr.on('data',data=>{const text=data.toString();if(/already exists/i.test(text))category='RESTORE_OBJECT_EXISTS';else if(/does not exist/i.test(text))category='RESTORE_MISSING_OBJECT';else if(/permission denied/i.test(text))category='RESTORE_PRIVILEGE_ERROR';else if(/unrecognized configuration/i.test(text))category='RESTORE_CONFIGURATION_ERROR';});const done=new Promise(resolve=>{child.once('error',()=>resolve(false));child.once('exit',code=>resolve(code===0));});return {child,done,get category(){return category;}};}
export async function toolVersion(bin){const {child,done}=processTool(bin,['--version'],process.env);let text='';for await(const c of child.stdout)text+=c;const match=text.match(/PostgreSQL\)?\s+(\d+)(?:\.(\d+))?/);if(!await done||!match)fail('POSTGRES_CLIENT_UNAVAILABLE');return {major:Number(match[1]),text:text.trim()};}
export async function sha256(path){const hash=createHash('sha256');for await(const c of createReadStream(path))hash.update(c);return hash.digest('hex');}
export async function inventory(client){
 await client.query("SET TIME ZONE 'UTC'");
 const tables=(await client.query("SELECT tablename FROM pg_tables WHERE schemaname='public' ORDER BY tablename")).rows.map(r=>r.tablename),data={};
 for(const table of tables){const hash=createHash('sha256');let count=0;if(table!=='sessions')for(const r of (await client.query(`SELECT row_to_json(t)::text row FROM public.${qid(table)} t ORDER BY row_to_json(t)::text COLLATE "C"`)).rows){hash.update(r.row+'\n');count++;}data[table]={count,sha256:hash.digest('hex')};}
 const migrations=(await client.query('SELECT name,checksum FROM public.schema_migrations ORDER BY name')).rows;
 const constraints=(await client.query("SELECT c.relname AS table_name,k.conname,k.contype,k.convalidated,pg_get_constraintdef(k.oid) definition FROM pg_constraint k JOIN pg_class c ON c.oid=k.conrelid JOIN pg_namespace n ON n.oid=c.relnamespace WHERE n.nspname='public' ORDER BY c.relname,k.conname")).rows;
 const triggers=(await client.query("SELECT c.relname AS table_name,t.tgname,t.tgenabled,pg_get_triggerdef(t.oid) definition FROM pg_trigger t JOIN pg_class c ON c.oid=t.tgrelid JOIN pg_namespace n ON n.oid=c.relnamespace WHERE n.nspname='public' AND NOT t.tgisinternal ORDER BY c.relname,t.tgname")).rows;
 return {data,migrations,constraints,triggers};
}
async function keyBytes(keyFile,directory){const rel=relative(resolve(directory),resolve(keyFile));if(!rel||!outside(rel))fail('KEY_MUST_BE_SEPARATE');const key=await readFile(keyFile);if(key.length!==32)fail('INVALID_BACKUP_KEY');return key;}
export async function createBackup({databaseUrl,keyFile,directory,pgDump='pg_dump',environment,appCommit,purpose='manual'}){
 if(!/^[a-z0-9-]{1,32}$/.test(environment||'')||!/^[a-f0-9]{7,40}$/.test(appCommit||'')||!['manual','daily','predeploy'].includes(purpose))fail('BACKUP_IDENTITY_REQUIRED');
 const started=Date.now(),createdAt=new Date().toISOString(),root=resolve(directory),key=await keyBytes(keyFile,root);await secureDirectory(root);
 const client=new pg.Client(connection(databaseUrl).config);let partial,output;
 try{
  await client.connect();await client.query('BEGIN ISOLATION LEVEL REPEATABLE READ READ ONLY');
  const version=(await client.query('SHOW server_version')).rows[0].server_version,major=Number(version.split('.')[0]),tool=await toolVersion(pgDump);if(tool.major!==major)fail('POSTGRES_MAJOR_MISMATCH');
  const snapshot=(await client.query('SELECT pg_export_snapshot() snapshot')).rows[0].snapshot;
  const extensions=(await client.query("SELECT extname FROM pg_extension WHERE extname<>'plpgsql' ORDER BY extname")).rows.map(r=>r.extname);
  if(extensions.some(e=>!['pgcrypto','pg_trgm'].includes(e)))fail('EXTENSION_REVIEW_REQUIRED');
  const metadata={format:1,createdAt,environment,purpose,appCommit,serverVersion:version,pgDumpVersion:tool.text,excludedData:['public.sessions'],extensions,...await inventory(client)};
  const body=Buffer.from(JSON.stringify(metadata)),length=Buffer.alloc(4);length.writeUInt32BE(body.length);
  const name=`halo-${environment}-${purpose}-${createdAt.replaceAll(':','-')}-${randomUUID().slice(0,8)}.halobak`;output=join(root,name);partial=output+'.partial';
  const iv=randomBytes(12),header=Buffer.concat([magic,iv]),cipher=createCipheriv('aes-256-gcm',key,iv);cipher.setAAD(header);
  const file=createWriteStream(partial,{flags:'wx',mode:0o600});file.write(header);
  const {child,done}=processTool(pgDump,['--format=custom','--schema=public','--no-owner','--no-acl','--exclude-table-data=public.sessions',`--snapshot=${snapshot}`],pgEnv(databaseUrl,true));child.stdin.end();
  try{await pipeline(Readable.from((async function*(){yield length;yield body;for await(const chunk of child.stdout)yield chunk;})()),cipher,file);}catch{child.kill();fail('DUMP_STREAM_FAILED');}
  if(!await done)fail('PG_DUMP_FAILED');await appendFile(partial,cipher.getAuthTag());await client.query('COMMIT');await rename(partial,output);partial=null;
  const manifest={format:1,createdAt,environment,purpose,appCommit,serverVersion:version,pgDumpVersion:tool.text,migrations:metadata.migrations.length,tableCount:Object.keys(metadata.data).length,encrypted:true,cipher:'AES-256-GCM',bytes:(await stat(output)).size,sha256:await sha256(output),durationMs:Date.now()-started,status:'complete'};
  await writeFile(output+'.json',JSON.stringify(manifest,null,2),{flag:'wx',mode:0o600});return {file:output,manifest};
 }catch(error){if(partial)await rm(partial,{force:true});if(output)await rm(output,{force:true});throw error;}finally{key.fill(0);await client.end().catch(()=>{});}
}
export async function unpackBackup({file,keyFile,workDirectory}){
 const manifest=JSON.parse(await readFile(file+'.json','utf8'));if(manifest.status!=='complete'||manifest.bytes!==(await stat(file)).size||manifest.sha256!==await sha256(file))fail('BACKUP_CHECKSUM_MISMATCH');
 const key=await keyBytes(keyFile,dirname(file));await secureDirectory(workDirectory);const work=await mkdtemp(join(resolve(workDirectory),'decrypt-'));const payload=join(work,'payload');
 try{
  const h=await open(file,'r'),header=Buffer.alloc(20),tag=Buffer.alloc(16);try{await h.read(header,0,20,0);await h.read(tag,0,16,manifest.bytes-16);}finally{await h.close();}
  if(!header.subarray(0,8).equals(magic))fail('BACKUP_FORMAT_INVALID');const decipher=createDecipheriv('aes-256-gcm',key,header.subarray(8));decipher.setAAD(header);decipher.setAuthTag(tag);
  await pipeline(createReadStream(file,{start:20,end:manifest.bytes-17}),decipher,createWriteStream(payload,{flags:'wx',mode:0o600}));
  const p=await open(payload,'r');let metadata,offset;try{const len=Buffer.alloc(4);await p.read(len,0,4,0);const size=len.readUInt32BE();if(size<10||size>10_000_000)fail('BACKUP_FORMAT_INVALID');const json=Buffer.alloc(size);await p.read(json,0,size,4);metadata=JSON.parse(json);offset=4+size;const signature=Buffer.alloc(5);await p.read(signature,0,5,offset);if(signature.toString()!=='PGDMP'||metadata.format!==1)fail('BACKUP_FORMAT_INVALID');}finally{await p.close();}
  const archive=join(work,'archive.dump');await pipeline(createReadStream(payload,{start:offset}),createWriteStream(archive,{flags:'wx',mode:0o600}));await rm(payload);
  return {metadata,payload:archive,async cleanup(){if(dirname(work)!==resolve(workDirectory))fail('UNSAFE_CLEANUP_TARGET');await rm(work,{recursive:true,force:true});}};
 }catch(error){if(dirname(work)!==resolve(workDirectory))fail('UNSAFE_CLEANUP_TARGET');await rm(work,{recursive:true,force:true});if(!error.code||error.code.startsWith('ERR_OSSL'))fail('BACKUP_AUTHENTICATION_FAILED');throw error;}finally{key.fill(0);}
}
async function restoreTool(bin,args,env,unpacked){
 const listing=args.includes('--list'),process=processTool(bin,[...args,...(!listing&&unpacked.list?['--use-list='+unpacked.list]:[]),unpacked.payload],env);process.child.stdin.end();
 let toc='';if(listing)for await(const chunk of process.child.stdout)toc+=chunk;else process.child.stdout.resume();if(!await process.done)fail(process.category);
 if(listing){unpacked.list=join(dirname(unpacked.payload),'restore.list');await writeFile(unpacked.list,toc.split('\n').map(line=>/^\d+; \d+ \d+ SCHEMA - public /.test(line)?'; '+line:line).join('\n'),{flag:'wx',mode:0o600});}
}
async function canonicalChecks(pool,restored,original){
 const normalized=[];if(restored.length!==original.length)return normalized;
 const client=await pool.connect();try{for(let i=0;i<restored.length;i++){
  const target=restored[i],source=original[i];if(target.definition===source.definition||source.contype!=='c'||target.contype!=='c'||target.table_name!==source.table_name||target.conname!==source.conname||target.convalidated!==source.convalidated)continue;
  // Parse the source CHECK with the target server, preserving parentheses/NULL
  // semantics. Do not normalize SQL by deleting parentheses or changing text.
  const temp='restore_check_'+randomBytes(8).toString('hex');await client.query('BEGIN');try{
   await client.query(`CREATE TEMP TABLE ${qid(temp)} (LIKE public.${qid(target.table_name)}) ON COMMIT DROP`);
   await client.query(`ALTER TABLE ${qid(temp)} ADD CONSTRAINT ${qid(source.conname)} ${source.definition}`);
   const parsed=(await client.query('SELECT pg_get_constraintdef(oid) definition FROM pg_constraint WHERE conrelid=$1::regclass AND conname=$2',[temp,source.conname])).rows[0]?.definition;
   if(parsed===target.definition){target.definition=source.definition;normalized.push(source.conname);}await client.query('COMMIT');
  }catch(error){await client.query('ROLLBACK');throw error;}
 }}finally{client.release();}return normalized;
}
export async function rehearseRestore({file,keyFile,workDirectory,adminUrl,pgRestore='pg_restore',verifyApplication=async()=>({notExecuted:true})}){
 const target=connection(adminUrl,{localOnly:true}),started=Date.now(),tool=await toolVersion(pgRestore),unpacked=await unpackBackup({file,keyFile,workDirectory});
 let admin,pool,runtimePool,name,role;
 try{
  const {metadata}=unpacked;admin=new pg.Client(target.config);await admin.connect();const targetVersion=(await admin.query('SHOW server_version')).rows[0].server_version;
  if(tool.major!==Number(metadata.serverVersion.split('.')[0])||tool.major!==Number(targetVersion.split('.')[0]))fail('POSTGRES_MAJOR_MISMATCH');
  for(const migration of metadata.migrations){if(!/^\d{3}_[a-z0-9_]+\.sql$/.test(migration.name))fail('MIGRATION_NAME_INVALID');const data=await readFile(new URL('../../server/db/migrations/'+migration.name,import.meta.url),'utf8');if(!matchesMigration(migration.name,migration.checksum,migrationChecksum(data)))fail('MIGRATION_CHECKSUM_MISMATCH');}
  await restoreTool(pgRestore,['--list'],process.env,unpacked);
  name='erp_restore_'+randomUUID().replaceAll('-','');await admin.query(`CREATE DATABASE ${qid(name)} TEMPLATE template0`);const url=new URL(target.url);url.pathname='/'+name;pool=new pg.Pool(connection(url.href).config);
  for(const ext of metadata.extensions){if(!['pgcrypto','pg_trgm'].includes(ext))fail('EXTENSION_REVIEW_REQUIRED');await pool.query(`CREATE EXTENSION IF NOT EXISTS ${qid(ext)}`);}
  await restoreTool(pgRestore,['--exit-on-error','--single-transaction','--no-owner','--no-acl','--dbname='+name],pgEnv(url.href),unpacked);
  const restored=await inventory(pool),canonicalizedChecks=await canonicalChecks(pool,restored.constraints,metadata.constraints);if(JSON.stringify(restored)!==JSON.stringify({data:metadata.data,migrations:metadata.migrations,constraints:metadata.constraints,triggers:metadata.triggers})){
   const differences={tables:Object.keys(restored.data).filter(k=>JSON.stringify(restored.data[k])!==JSON.stringify(metadata.data[k])),migrations:JSON.stringify(restored.migrations)!==JSON.stringify(metadata.migrations),constraints:restored.constraints.filter((c,i)=>JSON.stringify(c)!==JSON.stringify(metadata.constraints[i])).map(c=>c.conname),triggers:restored.triggers.filter((t,i)=>JSON.stringify(t)!==JSON.stringify(metadata.triggers[i])).map(t=>t.tgname)};
   throw Object.assign(new Error('Inventory mismatch'),{code:'RESTORED_INVENTORY_MISMATCH',differences});
  }
  const validatedDuringRehearsal=[];for(const c of restored.constraints.filter(c=>!c.convalidated)){await pool.query(`ALTER TABLE public.${qid(c.table_name)} VALIDATE CONSTRAINT ${qid(c.conname)}`);validatedDuringRehearsal.push(c.conname);}
  const fks=(await pool.query("SELECT a.relname src,b.relname dst,ARRAY(SELECT attname::text FROM unnest(c.conkey) WITH ORDINALITY k(n,i) JOIN pg_attribute p ON p.attrelid=c.conrelid AND p.attnum=k.n ORDER BY k.i) sk,ARRAY(SELECT attname::text FROM unnest(c.confkey) WITH ORDINALITY k(n,i) JOIN pg_attribute p ON p.attrelid=c.confrelid AND p.attnum=k.n ORDER BY k.i) dk FROM pg_constraint c JOIN pg_class a ON a.oid=c.conrelid JOIN pg_class b ON b.oid=c.confrelid JOIN pg_namespace n ON n.oid=a.relnamespace WHERE c.contype='f' AND n.nspname='public'")).rows;
  for(const f of fks){const result=await pool.query(`SELECT 1 FROM public.${qid(f.src)} s WHERE ${f.sk.map(k=>`s.${qid(k)} IS NOT NULL`).join(' AND ')} AND NOT EXISTS(SELECT 1 FROM public.${qid(f.dst)} d WHERE ${f.sk.map((k,i)=>`s.${qid(k)}=d.${qid(f.dk[i])}`).join(' AND ')}) LIMIT 1`);if(result.rowCount)fail('ORPHAN_RECORD');}
  role='erp_restore_app_'+randomBytes(8).toString('hex');const password=randomBytes(48).toString('hex');await admin.query(`CREATE ROLE ${qid(role)} LOGIN NOSUPERUSER NOCREATEDB NOCREATEROLE NOINHERIT PASSWORD '${password}'`);await grantRuntime(pool,role);
  const acl=(await pool.query("SELECT has_table_privilege($1,'people','SELECT') people_read,has_table_privilege($1,'audit_events','INSERT') audit_insert,has_table_privilege($1,'audit_events','UPDATE') audit_update,has_table_privilege($1,'audit_events','DELETE') audit_delete",[role])).rows[0];if(!acl.people_read||!acl.audit_insert||acl.audit_update||acl.audit_delete)fail('RUNTIME_PRIVILEGES_INVALID');
  const runtimeUrl=new URL(url);runtimeUrl.username=role;runtimeUrl.password=password;runtimePool=new pg.Pool(connection(runtimeUrl.href).config);
  const application=await verifyApplication({pool:runtimePool,databaseUrl:runtimeUrl.href,ownerPool:pool});
  return {status:application.notExecuted?'database_verified':'verified',sourceVersion:metadata.serverVersion,targetVersion,pgRestoreVersion:tool.text,tables:Object.keys(restored.data).length,migrations:restored.migrations.length,foreignKeys:fks.length,constraints:restored.constraints.length,triggers:restored.triggers.length,canonicalizedChecks,validatedDuringRehearsal,auditRows:restored.data.audit_events?.count,allTableHashesMatch:true,sessionsExcluded:true,runtimePrivileges:acl,application,durationMs:Date.now()-started,cleanup:'ephemeral database, role and decrypted payload removed in finally'};
 }finally{
  await runtimePool?.end();await pool?.end();
  try{if(admin&&name&&/^erp_restore_[a-f0-9]{32}$/.test(name))await admin.query(`DROP DATABASE ${qid(name)} WITH (FORCE)`);if(admin&&role&&/^erp_restore_app_[a-f0-9]{16}$/.test(role))await admin.query(`DROP ROLE ${qid(role)}`);}finally{await admin?.end();await unpacked.cleanup();}
 }
}
