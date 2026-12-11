import {DomainError} from '../core/errors.mjs';
export function errorInfo(error){
 const code=error?.code||'';
 if(['57014','ETIMEDOUT','QUERY_TIMEOUT'].includes(code)||/query read timeout|timeout exceeded when trying to connect/i.test(error?.message||''))return {status:503,category:'database_timeout',code:'DATABASE_TIMEOUT'};
 if(/^08\w{3}$/.test(code)||['ECONNREFUSED','ECONNRESET','ENOTFOUND','EHOSTUNREACH','ENETUNREACH','EAI_AGAIN','EPIPE','57P01','57P02','57P03','53300'].includes(code))return {status:503,category:'database_connection',code:'DATABASE_UNAVAILABLE'};
 if(error instanceof DomainError)return {status:error.status,category:error.status>=500?'operation_unavailable':error.status===401||error.status===403?'authorization':error.status===429?'rate_limit':'validation',code:/^[A-Z0-9_]{2,40}$/.test(error.details?.code||'')?error.details.code:'DOMAIN_ERROR'};
 if(error?.type==='entity.too.large')return {status:413,category:'validation',code:'PAYLOAD_TOO_LARGE'};
 if(error?.type==='entity.parse.failed'||error instanceof URIError||['Z_DATA_ERROR','Z_BUF_ERROR'].includes(code))return {status:400,category:'validation',code:'INVALID_REQUEST'};
 return {status:500,category:/^[0-9A-Z]{5}$/.test(code)?'database_query':'application',code:/^[0-9A-Z]{5}$/.test(code)?'DATABASE_QUERY_FAILED':'INTERNAL'};
}
