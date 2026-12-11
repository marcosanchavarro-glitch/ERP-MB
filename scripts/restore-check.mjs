import {readFile,writeFile} from 'node:fs/promises';
import {rehearseRestore,safeError} from './lib/protected-backup.mjs';
import {applicationSmoke} from './lib/recovery-smoke.mjs';
try{
 const config=JSON.parse(await readFile(process.env.RESTORE_CONFIG_FILE,'utf8'));
 const login=JSON.parse(await readFile(config.loginCredentialsFile,'utf8'));const credentials=login.accounts?login.accounts.find(a=>a.username===config.loginUsername):login;
 const result=await rehearseRestore({...config,verifyApplication:applicationSmoke(credentials)});
 if(config.reportFile)await writeFile(config.reportFile,JSON.stringify(result,null,2),{mode:0o600});
 console.log(JSON.stringify({event:'isolated_restore_verified',...result}));
}catch(error){console.error(JSON.stringify({event:'isolated_restore_failed',...safeError(error)}));process.exitCode=1;}
