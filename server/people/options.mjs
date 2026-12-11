import {DomainError} from '../core/errors.mjs';
import {normalizeText} from '../../src/domain/person.js';
export function personOptionQuery(query){
 if(Object.entries(query).some(([k,v])=>!['q','page'].includes(k)||typeof v!=='string'||v.length>100)||query.page&&!/^[1-9]\d{0,4}$/.test(query.page))throw new DomainError(422,'Búsqueda no válida.');
 const tokens=normalizeText(query.q||'').split(/\s+/).filter(Boolean).map(t=>'%'+t.replace(/[\\%_]/g,'\\$&')+'%');
 return {tokens,page:Number(query.page)||1,term:'%'+normalizeText(query.q||'').replace(/[\\%_]/g,'\\$&')+'%'};
}
export async function peopleOptions(pool,scope,query){const {page,tokens}=personOptionQuery(query);const rows=(await pool.query('SELECT id,names,"lastNames" FROM people WHERE ($1 OR id=ANY($2::uuid[])) AND "sortName" LIKE ALL($3::text[]) ORDER BY "sortName",id LIMIT 21 OFFSET $4',[scope.all,scope.ids,tokens,(page-1)*20])).rows;return {items:rows.slice(0,20),page,hasMore:rows.length>20};}
