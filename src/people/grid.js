import {personStates,fullName} from '../domain/person.js';
import {renderProperty} from '../ui/data-grid/properties.js';
export function peopleGridColumns(personLink){return [
 {key:'person',label:'Persona',type:'person',icon:'people',width:285,primary:true,sortKey:'name',render:p=>renderProperty('person',{label:fullName(p),initials:(p.names[0]||'')+(p.lastNames[0]||''),detail:p.document||'Sin documento'},{link:()=>personLink(p)})},
 {key:'phone',label:'Contacto',type:'phone',icon:'phone',width:165},
 {key:'locality',label:'Localidad',type:'location',icon:'map',width:160},
 {key:'status',label:'Estado',type:'status',icon:'tag',width:125,value:p=>({label:personStates[p.status],tone:p.status==='ACTIVA'?'success':'neutral'})},
 {key:'completeness',label:'Ficha',type:'progress',icon:'layers',width:155,value:p=>({value:p.completeness.percent,label:p.completeness.percent+'% · '+(p.completeness.complete?'Completa':'Por completar')})},
 ];}
export const peopleGridConfig=personLink=>({id:'people',label:'Matriz de personas',pageSize:20,recordNames:{one:'persona',other:'personas'},emptyTitle:'No hay personas para mostrar',columns:peopleGridColumns(personLink),getLabel:fullName,actions:p=>[{label:'Abrir ficha completa',href:'#/oficina/personas/'+p.id}]});
