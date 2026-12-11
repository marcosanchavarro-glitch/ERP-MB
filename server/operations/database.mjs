import {requestContext} from './context.mjs';
import {log} from '../core/logger.mjs';
import {errorInfo} from './errors.mjs';
const observers=new WeakMap(),instrumented=new WeakSet();
export function observePool(pool,metrics){const set=observers.get(pool)||new Set();set.add(metrics);observers.set(pool,set);return ()=>{set.delete(metrics);if(!set.size)observers.delete(pool);};}
export function instrumentPool(pool){
 pool.on('error',error=>{const set=observers.get(pool);if(!set?.size){const info=errorInfo(error);log('error','database_pool_error',{category:info.category,code:info.code});}else for(const observer of set)observer.query({durationMs:0,error});});
 pool.on('connect',client=>{if(instrumented.has(client))return;instrumented.add(client);const original=client.query;
  client.query=function(...args){const context=requestContext.getStore(),start=performance.now();let finished=false;const finish=error=>{if(finished)return;finished=true;for(const observer of observers.get(pool)||[])observer.query({durationMs:performance.now()-start,error,requestId:context?.requestId});};
   if(typeof args.at(-1)==='function'){const callback=args.at(-1);args[args.length-1]=function(error,...rest){finish(error);return callback.call(this,error,...rest);};try{return original.apply(this,args);}catch(error){finish(error);throw error;}}
   try{const result=original.apply(this,args);if(result?.then)return result.then(value=>{finish();return value;},error=>{finish(error);throw error;});if(result?.once){result.once('end',()=>finish());result.once('error',finish);}return result;}catch(error){finish(error);throw error;}
  };
 });return pool;
}
