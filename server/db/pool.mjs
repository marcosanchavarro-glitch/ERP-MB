import pg from 'pg';
import {flushEvaluation} from '../followup/evaluator.mjs';
import {readFileSync} from 'node:fs';
import {instrumentPool} from '../operations/database.mjs';
pg.types.setTypeParser(1082,value=>value);
pg.types.setTypeParser(1184,value=>new Date(value).toISOString());
export function createPool(config) {
 const url=new URL(config.databaseUrl);
 // URL SSL flags must not override explicit certificate verification (pg parses them last).
 if(config.dbSsl)for(const key of ['sslmode','sslcert','sslkey','sslrootcert'])url.searchParams.delete(key);
 return instrumentPool(new pg.Pool({connectionString:url.href,enableChannelBinding:true,max:10,connectionTimeoutMillis:10000,idleTimeoutMillis:30000,statement_timeout:10000,
  ssl:config.dbSsl?{rejectUnauthorized:true,...(config.dbCa?{ca:readFileSync(config.dbCa,'utf8')}:{})}:undefined}));
}
export async function transaction(pool,callback) {
 const client=await pool.connect();
 try {await client.query('BEGIN');const result=await callback(client);await flushEvaluation(client);await client.query('COMMIT');return result;}
 catch(error){await client.query('ROLLBACK');throw error;}finally{client.release();}
}
