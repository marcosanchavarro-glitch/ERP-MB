import {Router} from 'express';
import {requirePermission} from '../identity/authorization.mjs';
import {DomainError} from '../core/errors.mjs';
export function operationsRouter(operations){const router=Router();router.get('/',async(req,res)=>{if(!req.user)throw new DomainError(401,'Iniciá sesión para continuar.');if(!requirePermission(req.user,'sistema.estado.ver').all)throw new DomainError(403,'Esta consulta no está disponible.');res.set('Cache-Control','no-store, private').json(await operations.status());});return router;}
