import {execFile} from 'node:child_process';
import {promisify} from 'node:util';
import {writeFile,rename} from 'node:fs/promises';
import {dirname,resolve} from 'node:path';
import {secureDirectory} from './lib/protected-backup.mjs';
const run=promisify(execFile);let status='failed';
try{if(!process.env.BACKUP_CONFIG_FILE||!process.env.OPERATIONS_BACKUP_RUN_FILE)throw Error('Missing operator configuration');await secureDirectory(dirname(process.env.OPERATIONS_BACKUP_RUN_FILE));await run(process.execPath,[resolve('scripts/backup-daily.mjs'),process.env.BACKUP_CONFIG_FILE],{windowsHide:true,timeout:3600000,maxBuffer:32768});status='complete';}
catch{process.exitCode=1;}finally{if(process.env.OPERATIONS_BACKUP_RUN_FILE){const file=process.env.OPERATIONS_BACKUP_RUN_FILE;try{await secureDirectory(dirname(file));await writeFile(file+'.partial',JSON.stringify({format:1,status,at:new Date().toISOString()}),{mode:0o600});await rename(file+'.partial',file);}catch{process.exitCode=1;}}console.log(JSON.stringify({event:'monitored_backup',status}));}
