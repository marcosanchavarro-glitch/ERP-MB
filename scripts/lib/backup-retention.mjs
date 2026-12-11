import {readdir,readFile,rm} from 'node:fs/promises';
import {resolve,join,dirname} from 'node:path';
import {sha256} from './protected-backup.mjs';

export function retentionPlan(entries){
 const days=new Map(),weeks=new Map(),dateFormat=new Intl.DateTimeFormat('sv-SE',{timeZone:'America/Argentina/Buenos_Aires'});
 for(const entry of [...entries].sort((a,b)=>b.createdAt.localeCompare(a.createdAt))){const day=dateFormat.format(new Date(entry.createdAt)),date=new Date(day+'T00:00:00Z');date.setUTCDate(date.getUTCDate()-(date.getUTCDay()+6)%7);const week=date.toISOString().slice(0,10);if(!days.has(day))days.set(day,entry);if(!weeks.has(week))weeks.set(week,entry);}
 const keep=new Set([...days.values()].slice(0,7).concat([...weeks.values()].slice(0,4)).map(e=>e.file));return {keep:[...keep],remove:entries.filter(e=>!keep.has(e.file)).map(e=>e.file)};
}
export async function retainDaily(directory,environment,{prune=false}={}){
 const root=resolve(directory),entries=[];
 for(const name of await readdir(root)){if(!name.startsWith('halo-'+environment+'-daily-')||!name.endsWith('.halobak.json'))continue;const file=join(root,name.slice(0,-5)),m=JSON.parse(await readFile(file+'.json','utf8'));if(m.environment!==environment||m.purpose!=='daily'||m.status!=='complete'||m.sha256!==await sha256(file))throw Object.assign(new Error('Retention review required'),{code:'RETENTION_REVIEW_REQUIRED'});entries.push({file,createdAt:m.createdAt});}
 const plan=retentionPlan(entries);if(prune)for(const file of plan.remove){if(dirname(file)!==root)throw Error('Unsafe retention target');await rm(file);await rm(file+'.json');}return {...plan,pruned:prune};
}
