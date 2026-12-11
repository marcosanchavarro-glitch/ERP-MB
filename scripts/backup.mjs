import {readFile} from 'node:fs/promises';
import {createBackup,safeError} from './lib/protected-backup.mjs';
try{
 const config=process.env.BACKUP_CONFIG_FILE?JSON.parse(await readFile(process.env.BACKUP_CONFIG_FILE,'utf8')):{databaseUrl:process.env.BACKUP_DATABASE_URL,keyFile:process.env.BACKUP_KEY_FILE,directory:process.env.BACKUP_DIRECTORY||'backups',pgDump:process.env.PG_DUMP_BIN,environment:process.env.BACKUP_ENV,appCommit:process.env.BACKUP_APP_COMMIT};
 if(config.caFile)process.env.BACKUP_CA_FILE=config.caFile;
 const result=await createBackup(config);console.log(JSON.stringify({event:'encrypted_backup_complete',...result}));
}catch(error){console.error(JSON.stringify({event:'backup_failed',...safeError(error)}));process.exitCode=1;}
