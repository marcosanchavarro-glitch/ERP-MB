import {readFile,writeFile} from 'node:fs/promises';
import {resolve,join,basename} from 'node:path';
import {createDecipheriv,createHash} from 'node:crypto';
import {secureDirectory,safeError} from './lib/protected-backup.mjs';
let key,plain;
try{
 const file=resolve(process.argv[2]),output=resolve(process.env.LEGACY_RECOVERY_DIRECTORY||'.local/backup-operator/legacy-recovery');
 const config=process.env.BACKUP_CONFIG_FILE?JSON.parse(await readFile(process.env.BACKUP_CONFIG_FILE,'utf8')):{};
 key=await readFile(process.env.BACKUP_KEY_FILE||config.keyFile);if(key.length!==32)throw Error('Invalid key');
 const blob=await readFile(file),manifest=JSON.parse(await readFile(file+'.json','utf8')),hash=b=>createHash('sha256').update(b).digest('hex');
 if(hash(blob)!==manifest.encryptedSha256||blob.subarray(0,9).toString()!=='HALOJSON1'||basename(manifest.originalName)!==manifest.originalName||!/^demo-before-all-[0-9TZ.:-]+\.json$/.test(manifest.originalName))throw Error('Invalid legacy backup');
 const decipher=createDecipheriv('aes-256-gcm',key,blob.subarray(9,21));decipher.setAAD(blob.subarray(0,21));decipher.setAuthTag(blob.subarray(-16));plain=Buffer.concat([decipher.update(blob.subarray(21,-16)),decipher.final()]);
 if(hash(plain)!==manifest.originalSha256)throw Error('Invalid plaintext checksum');
 await secureDirectory(output);const target=join(output,manifest.originalName);await writeFile(target,plain,{flag:'wx',mode:0o600});console.log(JSON.stringify({event:'legacy_json_recovered',file:target,temporary:true}));
}catch(error){console.error(JSON.stringify({event:'legacy_recovery_failed',...safeError(error)}));process.exitCode=1;}finally{key?.fill(0);plain?.fill(0);}
