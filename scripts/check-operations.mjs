import {readFile,writeFile,rename,open,rm} from 'node:fs/promises';
import {dirname} from 'node:path';
import {inspectBackups,probeApplication,probeTransition} from './lib/operations-check.mjs';
import {secureDirectory} from './lib/protected-backup.mjs';
import {projectBackupEvidence} from '../server/operations/backups.mjs';
let lock,lockFile;
try{
 const operator=JSON.parse(await readFile(process.env.OPERATIONS_OPERATOR_CONFIG_FILE,'utf8')),backup=JSON.parse(await readFile(operator.backupConfigFile,'utf8'));let restore={};if(operator.restoreConfigFile)restore=JSON.parse(await readFile(operator.restoreConfigFile,'utf8'));
 await secureDirectory(dirname(operator.statusFile));lockFile=operator.statusFile+'.lock';lock=await open(lockFile,'wx',0o600);const evidence=await inspectBackups({directory:backup.directory,environment:backup.environment,restoreReportFile:restore.reportFile,executionStatusFile:operator.executionStatusFile});
 await writeFile(operator.statusFile+'.partial',JSON.stringify(evidence,null,2),{mode:0o600});await rename(operator.statusFile+'.partial',operator.statusFile);
 const projected=projectBackupEvidence(evidence);console.log(JSON.stringify({event:'backup_supervision',status:projected.status,ageHours:projected.ageHours,restore:projected.restore?.status||'unknown'}));
 if(process.argv.includes('--probe')){await secureDirectory(dirname(operator.probeStateFile));let previous={};try{previous=JSON.parse(await readFile(operator.probeStateFile,'utf8'));}catch{}const probe=await probeApplication(operator.publicOrigin),transition=probeTransition(previous,probe);await writeFile(operator.probeStateFile,JSON.stringify(transition.state),{mode:0o600});console.log(JSON.stringify({event:'application_probe',...probe,alert:transition.event}));if(!probe.ok)process.exitCode=1;}
 if(projected.status!=='ok')process.exitCode=1;
}catch(error){console.error(JSON.stringify({event:'operations_check_failed',code:error.code==='EEXIST'?'MONITOR_ALREADY_RUNNING':'OPERATOR_REVIEW_REQUIRED'}));process.exitCode=1;}finally{if(lock){await lock.close();await rm(lockFile,{force:true});}}
