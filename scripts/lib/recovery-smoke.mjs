import assert from 'node:assert/strict';
import {randomBytes} from 'node:crypto';
import {createAppServer} from '../../server/http.mjs';
import {createPeopleService} from '../../server/people/service.mjs';

// No browser, fixture data, or listening socket outside loopback is used here.
export function applicationSmoke(credentials){return async({pool,databaseUrl})=>{
 if(!credentials?.username||!credentials?.password)throw Object.assign(new Error('Recovery credentials required'),{code:'RECOVERY_LOGIN_REQUIRED'});
 const config={mode:'test',production:false,databaseUrl,sessionSecret:randomBytes(48).toString('hex'),origin:'http://127.0.0.1:0',trustProxy:false,sessionTtl:3600000,loginLimit:20,loginWindow:60000,apiLimit:300};
 const server=await createAppServer(createPeopleService(pool),{pool,config});await new Promise(r=>server.listen(0,'127.0.0.1',r));config.origin='http://127.0.0.1:'+server.address().port;
 let cookie='',csrf='';
 async function request(path,method='GET',data){const r=await fetch(config.origin+path,{method,headers:{Origin:config.origin,'Content-Type':'application/json',...(cookie?{Cookie:cookie}:{}),...(csrf?{'X-CSRF-Token':csrf}:{})},...(data?{body:JSON.stringify(data)}:{})});const value=r.headers.getSetCookie()[0];if(value)cookie=value.split(';')[0];return r;}
 try{
  assert.equal((await request('/health/ready')).status,200);assert.equal((await request('/api/people')).status,401);
  csrf=(await(await request('/api/auth/session')).json()).csrfToken;
  assert.equal((await request('/api/auth/login','POST',{username:credentials.username,password:randomBytes(32).toString('hex')})).status,401);
  const login=await request('/api/auth/login','POST',{username:credentials.username,password:credentials.password});assert.equal(login.status,200);const user=(await login.json());csrf=user.csrfToken;assert.ok(user.user.access.paths.length>0);
  assert.equal((await request('/api/people?pageSize=1')).status,200);assert.equal((await request('/api/cells?pageSize=1')).status,200);
  assert.equal((await request('/api/auth/logout','POST')).status,200);assert.equal((await request('/api/people')).status,401);
  return {ready:true,anonymousDenied:true,wrongPasswordDenied:true,restoredCredentialsAccepted:true,authorizedPeopleAndCells:true,logoutRevokes:true};
 }finally{server.closeAllConnections();await new Promise(r=>server.close(r));}
};}
