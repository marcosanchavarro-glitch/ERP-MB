import {AsyncLocalStorage} from 'node:async_hooks';
export const requestContext=new AsyncLocalStorage();
const prefixes=['/api/admin/system','/api/admin/users','/api/diagnostics/client','/api/exports','/api/imports','/api/people','/api/cells','/api/meetings','/api/leader','/api/weekly-attendance','/api/departments','/api/territory','/api/locations','/api/appointments','/api/newcomers','/api/office-work','/api/office','/api/followup','/api/auth','/api/modules'];
export function routeName(req){
 const prefix=prefixes.find(p=>req.originalUrl===p||req.originalUrl?.startsWith(p+'/')||req.originalUrl?.startsWith(p+'?'));
 const pattern=req.route?.path;if(typeof pattern!=='string')return prefix?prefix+'/:unmatched':req.originalUrl?.startsWith('/api/')?'/api/:unmatched':'static-or-unmatched';
 if(pattern.startsWith('/api/')||pattern.startsWith('/health/')||pattern==='/'&&/^\/(?:\?|$)/.test(req.originalUrl))return pattern;
 return prefix?prefix+pattern:'static-or-unmatched';
}
