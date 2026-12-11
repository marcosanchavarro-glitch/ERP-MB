import {writeFile} from 'node:fs/promises';
import {randomBytes} from 'node:crypto';
import {resolve,dirname} from 'node:path';
import {secureDirectory,safeError} from './lib/protected-backup.mjs';
try{
 const file=resolve(process.env.BACKUP_KEY_FILE);await secureDirectory(dirname(file));
 const key=randomBytes(32);try{await writeFile(file,key,{flag:'wx',mode:0o600});}finally{key.fill(0);}
 console.log(JSON.stringify({event:'backup_key_created',file}));
}catch(error){console.error(JSON.stringify({event:'backup_key_failed',...safeError(error)}));process.exitCode=1;}
