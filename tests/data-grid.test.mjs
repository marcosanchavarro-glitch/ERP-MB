import {test} from 'node:test';
import assert from 'node:assert/strict';
import {propertyTypes,renderProperty} from '../src/ui/data-grid/properties.js';
import {renderGridPage} from '../src/ui/data-grid/grid.js';
import {peopleGridConfig} from '../src/people/grid.js';
import {personLink} from '../src/people/views.js';
const person={id:'00000000-0000-4000-8000-000000000001',names:'Ana <img src=x onerror=alert(1)>',lastNames:'Prueba',document:'001234',phone:'01100123456',status:'ACTIVA',locality:'Barrio ficticio',completeness:{percent:50,complete:false}};
test('Propiedades: cero y falso no se convierten en datos ausentes; fechas y texto seguros',()=>{
 assert.match(renderProperty('number',0),/^0$/);assert.match(renderProperty('boolean',false),/>No</);assert.match(renderProperty('progress',0),/value="0"/);
 assert.match(renderProperty('phone','01100123456'),/01100123456/);assert.match(renderProperty('date','2026-12-11'),/11/);assert.match(renderProperty('date','inválida'),/Sin información/);
 assert.doesNotMatch(renderProperty('text','<script>alert(1)</script>'),/<script>/);assert.match(renderProperty('text','<script>'),/&lt;script&gt;/);assert.match(renderProperty('percentage',null),/Sin información/);
});
test('Propiedades: tipos declarados, estados semánticos, relaciones y moneda explícita',()=>{
 assert.equal(propertyTypes.length,15);assert.match(renderProperty('currency',12,{currency:'ARS'}),/12/);assert.match(renderProperty('status',{label:'Activo',tone:'success'}),/tag--success/);
 assert.doesNotMatch(renderProperty('status',{label:'<svg>',tone:'" onclick="x'}),/onclick/);assert.match(renderProperty('multiSelect',['Uno','Dos']),/Uno/);
 assert.doesNotMatch(renderProperty('relation',{label:'Ataque',href:'javascript:alert(1)'}),/href=/);assert.match(renderProperty('relation',{label:'Célula',href:'#/oficina/celulas'}),/href="#\/oficina\/celulas"/);
 assert.doesNotMatch(renderProperty('progress',150),/<progress/);assert.match(renderProperty('progress',150),/150%/);
});
test('Página global: índices reales, total remoto, encabezados y orden declarado sin reordenar datos',()=>{
 const config={...peopleGridConfig(personLink),sort:{key:'name',direction:'desc'}};
 const html=renderGridPage({items:[person],total:1234,page:3,pageSize:20,pages:62},config);
 assert.match(html,/aria-rowcount="1235"/);assert.match(html,/aria-rowindex="42"/);assert.match(html,/aria-sort="descending"/);assert.match(html,/1234 personas · Página 3 de 62/);
 assert.match(html,/data-person-id=/);assert.doesNotMatch(html,/<img|onerror="/);assert.match(html,/01100123456/);assert.match(html,/aria-readonly="true"/);
 assert.doesNotMatch(html,/contenteditable|checkbox|Agrupar|Guardar vista|Redimensionar/);
});
test('Base universal: no inventa acciones y permite otros dominios sin semántica de Persona',()=>{
 const config={id:'activities',label:'Actividades',columns:[{key:'title',label:'Título'}]};
 const html=renderGridPage({items:[{id:'one',title:'Actividad ficticia'}],total:1,page:1,pages:1},config);
 assert.match(html,/1 registro/);assert.doesNotMatch(html,/Abrir ficha|Acciones de|persona/);
 assert.match(renderGridPage({items:[],total:0,page:1,pages:1},config),/No hay registros/);
});
