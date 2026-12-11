import {personStates,fullName} from '../domain/person.js';
export function peopleGridColumns(personLink){return [
 {key:'person',label:'Persona',type:'person',icon:'people',width:240,primary:true,sortKey:'name',render:p=>personLink(p)},
 {key:'document',label:'Documento',type:'text',icon:'text',width:130},
 {key:'phone',label:'Teléfono',type:'phone',icon:'phone',width:155},
 {key:'locality',label:'Localidad',type:'location',icon:'map',width:170},
 {key:'status',label:'Estado',type:'status',icon:'tag',width:115,value:p=>({label:personStates[p.status],tone:p.status==='ACTIVA'?'success':'neutral'})},
 {key:'completeness',label:'Ficha completa',type:'percentage',icon:'layers',width:140,value:p=>p.completeness.percent},
 ];}
export const peopleGridConfig=personLink=>({id:'people',label:'Matriz de personas',pageSize:20,recordNames:{one:'persona',other:'personas'},emptyTitle:'No hay personas para mostrar',columns:peopleGridColumns(personLink),getLabel:fullName,actions:p=>[{label:'Abrir ficha completa',href:'#/oficina/personas/'+p.id}]});
