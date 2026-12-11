import {readFile} from 'node:fs/promises';
import {createMetrics} from './metrics.mjs';
import {createHealth,migrationManifest} from './health.mjs';
import {observePool} from './database.mjs';
import {readBackupEvidence} from './backups.mjs';
export async function createOperations(pool,config){
 const metrics=createMetrics(),stopObserving=observePool(pool,metrics),expected=await migrationManifest(),health=createHealth(pool,expected,{cacheMs:config.healthCacheMs??15000,metrics});
 const pkg=JSON.parse(await readFile(new URL('../../package.json',import.meta.url),'utf8'));let backup={status:'unknown',reason:'NOT_CONFIGURED'},backupChecked=0;
 async function sample(){if(Date.now()-backupChecked>=60000){backup=await readBackupEvidence(config.operationsStatusFile);backupChecked=Date.now();}metrics.alerts.evaluate('BACKUP_UNAVAILABLE',backup.status==='unavailable',{severity:'critical'});metrics.alerts.evaluate('BACKUP_STALE',backup.ageHours>24||backup.evidenceAgeHours>24);metrics.alerts.evaluate('STORAGE_LOW',backup.storage?.status==='degraded');metrics.alerts.evaluate('BACKUP_UNKNOWN',backup.status==='unknown');metrics.alerts.evaluate('POOL_SATURATED',(pool.waitingCount||0)>0,{afterMs:30000});metrics.alerts.evaluate('MEMORY_HIGH',process.memoryUsage().rss>(config.operationsMemoryMb??400)*1024*1024,{afterMs:60000});return backup;}
 const timer=config.mode==='test'?null:setInterval(()=>sample().catch(()=>metrics.incident('backup_evidence_unavailable')),60000);timer?.unref();
 return {metrics,health,async status(){const [check,backups]=await Promise.all([health.check(),sample()]);const snapshot=metrics.snapshot(pool);return {status:check.status!=='ok'?'unavailable':backups.status==='ok'&&!snapshot.alerts.some(a=>a.active)?'ok':'degraded',checkedAt:new Date().toISOString(),timezone:config.timezone||'America/Argentina/Buenos_Aires',application:{status:'ok',version:pkg.version,revision:/^[a-f0-9]{7,40}$/.test(config.appRevision||'')?config.appRevision:'unknown'},database:{status:check.database==='ok'?'ok':'unavailable'},migrations:check.migrations,backups,metrics:snapshot,notifications:{external:'disabled',local:'enabled',persistentHistory:false}};},close(){clearInterval(timer);stopObserving();},ready:ms=>metrics.ready(ms)};
}
