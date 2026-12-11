import {readFile,stat} from 'node:fs/promises';
const states=['ok','degraded','unavailable','unknown'];
const date=value=>typeof value==='string'&&Number.isFinite(Date.parse(value))?new Date(value).toISOString():null;
const number=value=>Number.isFinite(value)&&value>=0?value:null;
export function projectBackupEvidence(input,now=Date.now()){
 if(!input||input.format!==1||!['local','demo','production','test'].includes(input.environment)||!date(input.checkedAt))return {status:'unknown',reason:'EVIDENCE_INVALID'};
 const latest=input.latest&&{createdAt:date(input.latest.createdAt),integrity:['checksum_verified','invalid'].includes(input.latest.integrity)?input.latest.integrity:'unknown',bytes:number(input.latest.bytes),migrations:number(input.latest.migrations),tableCount:number(input.latest.tableCount)};
 const ageHours=latest?.createdAt?(now-Date.parse(latest.createdAt))/3600000:null,evidenceAgeHours=(now-Date.parse(input.checkedAt))/3600000;
 const lastRun=input.lastRun&&{status:['complete','failed'].includes(input.lastRun.status)?input.lastRun.status:'unknown',at:date(input.lastRun.at)};
 const restore=input.restore&&{status:input.restore.status==='verified'?'verified':'unknown',recordedAt:date(input.restore.recordedAt),tables:number(input.restore.tables),migrations:number(input.restore.migrations),durationMs:number(input.restore.durationMs)};
 const storage=input.storage&&{freeBytes:number(input.storage.freeBytes),totalBytes:number(input.storage.totalBytes),status:states.includes(input.storage.status)?input.storage.status:'unknown'};
 const status=latest?.integrity==='invalid'||lastRun?.status==='failed'?'unavailable':!latest?'unavailable':ageHours===null||ageHours<0||ageHours>24||evidenceAgeHours<0||evidenceAgeHours>24||storage?.status==='degraded'?'degraded':latest.integrity==='checksum_verified'?'ok':'unknown';
 return {status,environment:input.environment,checkedAt:date(input.checkedAt),evidenceAgeHours:Math.round(evidenceAgeHours*10)/10,latest,ageHours:ageHours===null?null:Math.round(ageHours*10)/10,lastRun,restore,storage,retention:{daily:number(input.retention?.daily),kept:number(input.retention?.kept)},automation:'not_verified',independentCopy:'not_verified',additionalKeyCustody:'not_verified'};
}
export async function readBackupEvidence(file,now=Date.now()){
 if(!file)return {status:'unknown',reason:'NOT_CONFIGURED'};
 try{if((await stat(file)).size>32768)return {status:'unknown',reason:'EVIDENCE_INVALID'};return projectBackupEvidence(JSON.parse(await readFile(file,'utf8')),now);}catch{return {status:'unknown',reason:'EVIDENCE_UNAVAILABLE'};}
}
