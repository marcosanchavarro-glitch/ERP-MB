import {Router} from 'express';
import {rateLimit} from 'express-rate-limit';
import {csrfGuard} from '../identity/http.mjs';
import {createExportService} from './service.mjs';
import {shape} from '../meetings/policy.mjs';
import {DomainError} from '../core/errors.mjs';
export function exportsRouter(pool,options){const router=Router(),service=createExportService(pool,options),downloads=new Set(),ctx=req=>({user:req.user,requestId:req.requestId,sessionKey:req.sessionID});
 const limiter=max=>rateLimit({windowMs:60000,limit:max,keyGenerator:req=>req.user?.id||'anonymous',standardHeaders:true,legacyHeaders:false,handler:async(req,res)=>{await service.logFailure(req.body,ctx(req),'RATE_LIMIT');res.status(429).json({message:'Alcanzaste el límite de exportaciones. Esperá un minuto.'});}});
 router.use((req,res,next)=>{res.set('Cache-Control','no-store, private');res.set('Pragma','no-cache');if(!req.user)return next(new DomainError(401,'Iniciá sesión para continuar.',{code:'SESSION_REQUIRED'}));next();});
 router.get('/catalog',(req,res)=>res.json(service.catalog(req.user)));
 router.get('/options',async(req,res)=>{shape(req.query,['dataset','kind','q','page']);res.json(await service.options(req.query.dataset,req.query.kind,req.user,{q:req.query.q||'',page:req.query.page||'1'}));});
 router.post('/preview',csrfGuard,limiter(40),async(req,res)=>res.json(await service.preview(req.body,ctx(req))));
 router.post('/file',csrfGuard,limiter(10),async(req,res)=>{
  try{shape(req.body,['request','token','confirmed','acceptPersonal']);}catch(error){await service.logFailure(req.body?.request,ctx(req),'INVALID_ENVELOPE');throw error;}const abort=new AbortController();req.once('aborted',()=>abort.abort());res.once('close',()=>{if(!res.writableFinished)abort.abort();});const context={...ctx(req),signal:abort.signal,sessionActive:()=>new Promise(resolve=>req.sessionStore.get(req.sessionID,(error,session)=>resolve(!error&&session?.userId===req.user.id)))};
  if(downloads.size){await service.logFailure(req.body.request,context,'DOWNLOAD_BUSY');throw new DomainError(429,'Hay otra descarga en curso. Esperá un momento.');}
  const operation=Symbol('download');downloads.add(operation);const timer=setTimeout(()=>res.destroy(),120000),release=()=>{clearTimeout(timer);downloads.delete(operation);};res.once('finish',release);res.once('close',release);
  let file;try{file=await service.generate(req.body.request,req.body.token,req.body.confirmed,req.body.acceptPersonal,context);}catch(error){release();throw error;}if(res.destroyed||context.signal.aborted){release();await service.delivered(context,file.id,false);return;}let recorded=false;
  const record=success=>{if(recorded)return;recorded=true;service.delivered(context,file.id,success).catch(()=>{});};res.once('finish',()=>record(true));res.once('close',()=>{if(!res.writableFinished)record(false);});
  res.set({'Content-Type':file.mime,'Content-Disposition':`attachment; filename="${file.filename}"`,'Content-Length':String(file.buffer.length),'X-Content-Type-Options':'nosniff'}).send(file.buffer);
 });return router;
}
