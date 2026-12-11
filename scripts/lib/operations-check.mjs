import {readFile,readdir,stat,statfs,open} from 'node:fs/promises';
import {join} from 'node:path';
import {sha256} from './protected-backup.mjs';
import {retentionPlan} from './backup-retention.mjs';
export async function inspectBackups({directory,environment,restoreReportFile,executionStatusFile,now=Date.now()}){
 if(!['local','demo','production','test'].includes(environment))throw Error('Invalid backup environment');
 const entries=[];let invalid=false;
 const names=(await readdir(directory)).filter(n=>n.startsWith('halo-'+environment+'-')&&n.endsWith('.halobak.json'));if(names.length>1000)throw Error('Backup catalog requires review');
 for(const name of names)try{const path=join(directory,name);if((await stat(path)).size>32768)throw Error('Invalid manifest');const m=JSON.parse(await readFile(path,'utf8'));if(m.environment!==environment||m.status!=='complete'||m.encrypted!==true||m.cipher!=='AES-256-GCM'||!Number.isFinite(Date.parse(m.createdAt))||!Number.isSafeInteger(m.bytes)||m.bytes<32||!/^[a-f0-9]{64}$/.test(m.sha256))throw Error('Invalid manifest');entries.push({...m,file:join(directory,name.slice(0,-5))});}catch{invalid=true;}
 entries.sort((a,b)=>b.createdAt.localeCompare(a.createdAt));const latest=entries[0];let verified=false;
 if(latest)try{const handle=await open(latest.file,'r'),header=Buffer.alloc(8);try{await handle.read(header,0,8,0);}finally{await handle.close();}verified=header.toString()==='HALOBK01'&&(await stat(latest.file)).size===latest.bytes&&await sha256(latest.file)===latest.sha256;}catch{}
 const daily=entries.filter(e=>e.purpose==='daily'),retention=retentionPlan(daily);let restore=null,lastRun=null;
 if(restoreReportFile)try{const r=JSON.parse(await readFile(restoreReportFile,'utf8'));restore={status:r.status==='verified'&&r.allTableHashesMatch&&r.application?.ready?'verified':'unknown',recordedAt:(await stat(restoreReportFile)).mtime.toISOString(),tables:r.tables,migrations:r.migrations,durationMs:r.durationMs};}catch{}
 if(executionStatusFile)try{const r=JSON.parse(await readFile(executionStatusFile,'utf8'));lastRun={status:r.status,at:r.at};}catch{}
 const disk=await statfs(directory),freeBytes=Number(disk.bavail)*Number(disk.bsize),totalBytes=Number(disk.blocks)*Number(disk.bsize);
 return {format:1,environment,checkedAt:new Date(now).toISOString(),latest:latest?{createdAt:latest.createdAt,integrity:verified&&!invalid?'checksum_verified':'invalid',bytes:latest.bytes,migrations:latest.migrations,tableCount:latest.tableCount}:null,lastRun,restore,retention:{daily:daily.length,kept:retention.keep.length},storage:{freeBytes,totalBytes,status:freeBytes<1024**3||freeBytes/totalBytes<.05?'degraded':'ok'}};
}
export async function probeApplication(origin,{fetcher=fetch,now=Date.now}={}){
 const url=new URL(origin);if(url.username||url.password||url.search||url.hash||url.pathname!=='/'||url.protocol!=='https:'&&!['127.0.0.1','localhost'].includes(url.hostname))throw Error('Unsafe probe origin');
 const results=[];for(const path of ['/health/live','/health/ready','/','/src/app.js']){const started=now();try{const response=await fetcher(new URL(path,url),{signal:AbortSignal.timeout(10000),redirect:'error',headers:{'User-Agent':'HALO-operator-health-check'}}),requestId=response.headers.get('x-request-id'),reader=response.body?.getReader();let bytes=0,chunks=[];if(reader)try{while(true){const {value,done}=await reader.read();if(done)break;bytes+=value.length;if(bytes>131072){await reader.cancel();break;}chunks.push(value);}}finally{reader.releaseLock();}const text=bytes<=131072?Buffer.concat(chunks).toString('utf8'):'',type=response.headers.get('content-type')||'';let valid=false;if(path.startsWith('/health/'))try{valid=type.includes('json')&&JSON.parse(text).status==='ok';}catch{}else valid=path==='/'?type.includes('html')&&text.includes('id="app"'):/javascript/.test(type);
 results.push({path,status:response.status,ok:response.ok&&valid,durationMs:now()-started,...(/^[a-f0-9-]{36}$/.test(requestId||'')?{requestId}:{})});}catch{results.push({path,status:0,ok:false,durationMs:now()-started});}}
 return {at:new Date(now()).toISOString(),ok:results.every(r=>r.ok),results};
}
export function probeTransition(previous,probe,{now=Date.now(),cooldownMs=900000,afterMs=120000}={}){
 if(probe.ok)return {state:{failedSince:null,lastAlert:null},event:previous?.failedSince!=null?'PROBE_RECOVERED':null};
 const state={failedSince:previous?.failedSince??now,lastAlert:previous?.lastAlert??null};if(now-state.failedSince<afterMs||state.lastAlert!==null&&now-state.lastAlert<cooldownMs)return {state,event:null};state.lastAlert=now;return {state,event:'PROBE_UNAVAILABLE'};
}
