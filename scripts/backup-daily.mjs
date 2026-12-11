import {readFile} from 'node:fs/promises';
import {open,rm} from 'node:fs/promises';
import {resolve,join} from 'node:path';
import {createBackup,safeError,secureDirectory} from './lib/protected-backup.mjs';
import {retainDaily} from './lib/backup-retention.mjs';
let lock,handle;
try{
 const config=JSON.parse(await readFile(process.argv[2]||process.env.BACKUP_CONFIG_FILE,'utf8'));await secureDirectory(config.directory);lock=join(resolve(config.directory),'.daily.lock');handle=await open(lock,'wx',0o600);
 if(config.caFile)process.env.BACKUP_CA_FILE=config.caFile;
 const backup=await createBackup({...config,purpose:'daily'}),retention=await retainDaily(config.directory,config.environment,{prune:process.argv.includes('--prune')});
 console.log(JSON.stringify({event:'daily_backup_complete',...backup,retention}));
}catch(error){console.error(JSON.stringify({event:'daily_backup_failed',...safeError(error)}));process.exitCode=1;}finally{if(handle){await handle.close();await rm(lock,{force:true});}}
