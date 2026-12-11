import {readConfig} from '../server/core/config.mjs';
import {createPool} from '../server/db/pool.mjs';
import {createPeopleService} from '../server/people/service.mjs';
import {createAppServer} from '../server/http.mjs';
import {log} from '../server/core/logger.mjs';
import {errorInfo} from '../server/operations/errors.mjs';
import {requestContext} from '../server/operations/context.mjs';
let server,pool,stopping=false,phase='configuration';
async function stop(code=0){if(stopping)return;stopping=true;server?.operations.health.drain();const deadline=setTimeout(()=>process.exit(code||1),25000);deadline.unref();if(server)await new Promise(resolve=>{server.close(resolve);server.closeIdleConnections();});await pool?.end();clearTimeout(deadline);process.exit(code);}
try{const config=readConfig();phase='database';pool=createPool(config);await pool.query('SELECT 1 FROM people LIMIT 1');phase='initialization';server=await createAppServer(createPeopleService(pool),{pool,config});phase='listen';await new Promise((resolve,reject)=>{server.once('error',reject);server.listen(config.port,config.host,resolve);});server.operations.ready(process.uptime()*1000);}
catch(error){const info=errorInfo(error);log('error','application_start_failed',{category:info.category,code:info.code,phase,durationMs:Math.round(process.uptime()*1000)});await pool?.end();process.exitCode=1;}
process.on('SIGINT',()=>stop());process.on('SIGTERM',()=>stop());
process.on('uncaughtException',()=>{log('error','fatal_exception',{requestId:requestContext.getStore()?.requestId,category:'application',code:'UNCAUGHT_EXCEPTION'});stop(1);});
process.on('unhandledRejection',()=>{log('error','fatal_rejection',{requestId:requestContext.getStore()?.requestId,category:'application',code:'UNHANDLED_REJECTION'});stop(1);});
