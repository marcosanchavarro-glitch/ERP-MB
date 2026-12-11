import {test} from 'node:test';
import assert from 'node:assert/strict';
import {attendanceRows} from '../src/meetings/monthly-views.js';
import {recordTable} from '../src/ui/data-grid/table.js';
import {matrixView} from '../src/meetings/views.js';

test('Tabla mensual única: alinea reuniones por fecha y distingue estados sin inferir ausencias',()=>{
 const person={id:'one',names:'Ana <script>',lastNames:'Prueba',absent:0,present:0,monthStreak:0,attempts:0,effective:0,records:[{date:'2026-09-07',state:'PENDING'},{date:'2026-09-14',state:'CANCELLED'}]};
 const html=attendanceRows({month:'2026-09',dates:['2026-09-07','2026-09-14','2026-09-21'],items:[person]});
 assert.equal((html.match(/<table /g)||[]).length,1);assert.equal((html.match(/<tr>/g)||[]).length,2);
 assert.match(html,/Pendiente/);assert.match(html,/Cancelada/);assert.match(html,/No correspondía una reunión/);assert.doesNotMatch(html,/>Ausente<|attendance-mobile|<article|<script>/);
 assert.match(html,/Ana &lt;script&gt;/);assert.match(html,/<th scope="col">21\/09/);assert.match(html,/<th scope="row">/);
});

test('Tabla compartida e historial celular conservan estados explícitos y encabezados accesibles',()=>{
 const html=recordTable({label:'Integrantes',headers:['Persona','Teléfono'],body:''});
 assert.match(html,/tabindex="0"/);assert.match(html,/colspan="2"/);assert.match(html,/<th scope="col">Teléfono/);
 const matrix=matrixView({meetings:[{id:'meeting',date:'2026-09-07',status:'SCHEDULED'}],items:[{id:'person',names:'Ana',lastNames:'Prueba',records:[]},{id:'other',names:'Brisa',lastNames:'Prueba',records:[{meetingId:'meeting',status:null}]}],page:1,pages:1});
 assert.match(matrix,/Reunión no cargada/);assert.match(matrix,/No correspondía/);assert.doesNotMatch(matrix,/>Ausente<|matrix-mobile-label/);
});
