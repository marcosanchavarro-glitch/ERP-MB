import {test,before,after} from 'node:test';
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {mkdir,writeFile,readFile} from 'node:fs/promises';
import ExcelJS from 'exceljs';
import {exportsFixture} from './exports-fixture.mjs';
import {createExportService} from '../server/exports/service.mjs';
import {availableDatasets} from '../server/exports/catalog.mjs';
import {exportQuery} from '../server/exports/queries.mjs';
import {generateFile,csvCell} from '../server/exports/formats.mjs';
import {birthdayInfo} from '../src/domain/birthday.js';
import {httpClient,testServer} from './helpers.mjs';
let x,s;const request=(dataset,format='csv',extra={})=>({dataset,format,mode:'filtered',filters:{},...extra});
before(async()=>{x=await exportsFixture();s=createExportService(x.f.pool,{secret:'synthetic-export-secret-00000000000000',organizationName:'Manantial de Bendiciones · Muestra sintética'});await mkdir('test-results/exports',{recursive:true});});after(async()=>{await x?.f.close();});
test('Exportaciones: catálogo autorizado y consultas de todos los conjuntos',async()=>{
 for(const entry of availableDatasets(x.ctx.user)){if(!['birthdays','quality','qualityCells','followup','appointments'].includes(entry.id)){const built=await exportQuery(x.f.pool,entry.id,{},x.ctx.user);await x.f.pool.query('SELECT count(*) FROM ('+built.sql+') fixture_export',built.values);}const p=await s.preview(request(entry.id),x.ctx);assert.ok(Number.isInteger(p.count),entry.id);assert.ok(p.columns.length);assert.ok(!Object.hasOwn(p,'rows'));}
});
test('Excel/CSV/PDF: archivos íntegros, fechas, acentos y encabezados',async()=>{
 for(const format of ['xlsx','csv','pdf']){const q=request('people',format,{columns:['name','birthDate','age','status','phone']});const p=await s.preview(q,x.ctx);assert.equal(p.count,3);assert.equal(p.personal,true);const file=await s.generate(q,p.token,true,true,x.ctx);await writeFile('test-results/exports/personas-sinteticas.'+format,file.buffer);if(format==='csv'){const text=file.buffer.toString();assert.ok(text.startsWith('\uFEFF'));assert.ok(text.includes('María'));assert.ok(text.includes("'01100123456"));}if(format==='pdf')assert.equal(file.buffer.subarray(0,5).toString(),'%PDF-');if(format==='xlsx'){const b=new ExcelJS.Workbook();await b.xlsx.load(file.buffer);const sheet=b.getWorksheet('Datos');assert.equal(sheet.rowCount,4);assert.equal(sheet.views[0].ySplit,1);assert.ok(sheet.autoFilter);assert.ok(sheet.getCell('B2').value instanceof Date);assert.equal(sheet.getCell('E2').type,ExcelJS.ValueType.String);assert.equal(sheet.getCell('E2').value,'01100123456');}}
});
test('CSV y XLSX: fórmulas nunca se ejecutan ni se escriben como fórmulas',async()=>{
 for(const value of ['=SUM(1,2)','+cmd','-cmd','@SUM(1)','\t=SUM(1)','\r=1','  =1'])assert.ok(csvCell(value,{type:'text'}).startsWith('"\''));
 assert.equal(csvCell('Una "comilla", y\nsalto'), '"Una ""comilla"", y\nsalto"');const columns=[{key:'name',label:'Nombre',type:'text'}],rows=[{name:'=HYPERLINK("x")'}],f=await generateFile({rows,columns,format:'xlsx',title:'Prueba',filters:'Sin filtros',generatedAt:new Date()});const b=new ExcelJS.Workbook();await b.xlsx.load(f.buffer);assert.equal(b.getWorksheet('Datos').getCell('A2').type,ExcelJS.ValueType.String);
});
test('PDF: varias páginas, fuente estática y encabezados/paginación en el informe',async()=>{
 const columns=[{key:'name',label:'Nombre y apellido',type:'text'},{key:'date',label:'Fecha',type:'date'},{key:'status',label:'Estado',type:'text'}],rows=Array.from({length:90},(_,i)=>({name:'María FICTICIA '+(i+1),date:'2026-12-04',status:'ACTIVA'})),file=await generateFile({rows,columns,format:'pdf',title:'Informe de prueba con datos sintéticos',filters:'Estado: Activa',organizationName:'Manantial de Bendiciones · DEMOSTRACIÓN',generatedAt:new Date('2026-12-04T18:00:00Z')});await writeFile('test-results/exports/informe-multipagina.pdf',file.buffer);assert.ok((file.buffer.toString('latin1').match(/\/Type \/Page\b/g)||[]).length>=2&&(file.buffer.toString('latin1').match(/\/Type \/Page\b/g)||[]).length<=5);const font=await readFile('server/exports/assets/Archivo-Regular.ttf');assert.notEqual(font.subarray(0,4).toString(),'wOF2');
});
test('Personas: filtros, selección, edad del dominio y exclusión de datos personales',async()=>{
 for(const today of ['2025-02-27','2025-02-28','2025-03-01']){const built=await exportQuery(x.f.pool,'people',{},x.ctx.user,{today});const rows=(await x.f.pool.query('SELECT age FROM ('+built.sql+') birthdays',built.values)).rows;assert.ok(rows.every(r=>Number(r.age)===birthdayInfo('2000-02-29',today).age));}
 const q=request('people','csv',{filters:{q:'María',minAge:'20',cellId:x.a.id},columns:['name','age']});const p=await s.preview(q,x.ctx);assert.equal(p.count,1);const f=await s.generate(q,p.token,true,false,x.ctx);assert.ok(f.buffer.toString().includes(String(birthdayInfo('2000-02-29',x.today).age)));
 const selected=request('people','csv',{mode:'selected',ids:[x.people[0].id],columns:['name']});assert.equal((await s.preview(selected,x.ctx)).count,1);await assert.rejects(()=>s.preview({...selected,ids:[randomUUID()]},x.ctx),e=>e.status===404);
 const restricted=await x.limited([['datos.exportar'],['personas.ver','person',x.people[0].id]]);assert.equal((await s.preview(request('people'),restricted)).count,1);await assert.rejects(()=>s.preview(request('people','csv',{columns:['phone']}),restricted),e=>e.status===422);await assert.rejects(()=>s.preview({...selected,ids:[x.people[2].id]},restricted),e=>e.status===404);
});
test('Consulta no concede exportación masiva; líderes solo exportan su célula',async()=>{
 const read=await x.limited([['personas.ver']]);assert.equal(availableDatasets(read.user).length,0);await assert.rejects(()=>s.preview(request('people'),read),e=>e.status===403);
 const leader=await x.limited([['datos.exportar'],['lider.portal']],x.people[0].id);assert.equal((await s.preview(request('cells'),leader)).count,1);const p=await s.preview(request('members'),leader);assert.equal(p.count,2);await assert.rejects(()=>s.preview(request('cells','csv',{filters:{cellId:x.b.id}}),leader),e=>e.status===404);
});
test('Asistencia: presentes, ausentes y sin registrar, sin inferencias de ausencia',async()=>{
 const p=await s.preview(request('attendance'),x.ctx);assert.deepEqual(p.totals,{present:1,absent:1,unrecorded:2});assert.equal(p.count,4);assert.equal((await s.preview(request('attendance','csv',{filters:{attendanceStatus:'ABSENT'}}),x.ctx)).count,1);assert.equal((await s.preview(request('attendance','csv',{filters:{meetingId:x.meetings[0]}}),x.ctx)).count,2);
});
test('Departamentos y Territorio: alcance exacto y datos de otras unidades ocultos',async()=>{
 const ctx=await x.limited([['datos.exportar'],['departamentos.ver','area',x.units[0]]]);assert.equal((await s.preview(request('departmentMembers'),ctx)).count,1);await assert.rejects(()=>s.preview(request('departmentMembers','csv',{filters:{departmentId:x.units[1]}}),ctx),e=>e.status===404);
 const territory=await x.limited([['datos.exportar'],['celulas.ver','cell',x.a.id],['modulos.acceder','subarea','territorio-mapa']]);assert.equal((await s.preview(request('zones'),territory)).count,1);assert.equal((await s.preview(request('sectors'),territory)).count,1);await assert.rejects(()=>s.preview(request('territoryCells','csv',{columns:['latitude']}),territory),e=>e.status===422);
});
test('Citas y nuevos: motivos, notas y solicitante privado no salen del generador',async()=>{
 const ctx=await x.limited([['datos.exportar'],['citas.ver']]);const q=request('appointments','csv',{columns:['date','recipient','applicant']}),p=await s.preview(q,ctx),file=await s.generate(q,p.token,true,false,ctx);assert.equal(p.count,1);assert.doesNotMatch(file.buffer.toString(),/PRIVADO|NO_EXPORTAR|01100000000/);await assert.rejects(()=>s.preview(request('appointments','csv',{columns:['reason']}),x.ctx),e=>e.status===422);
 const n=request('newcomers'),np=await s.preview(n,x.ctx);assert.doesNotMatch((await s.generate(n,np.token,true,false,x.ctx)).buffer.toString(),/NO_EXPORTAR/);
});
test('Confirmación, token, errores de filtro, vacío y auditoría sin datos personales',async()=>{
 for(const dataset of ['activities','appointments'])assert.ok(Number.isInteger((await s.preview(request(dataset,'csv',{filters:{from:'2027-01-01',to:'2027-03-01'}}),x.ctx)).count));
 for(const dataset of ['activities','evangelism','newcomers'])assert.equal((await s.preview(request(dataset,'csv',{filters:{from:x.today,to:x.today}}),x.ctx)).count,1);
 assert.ok((await s.preview(request('attendance','csv',{filters:{from:x.today,to:x.today}}),x.ctx)).count>=0);
 await assert.rejects(()=>s.preview(request('activities','csv',{filters:{from:'2027-02-29'}}),x.ctx),e=>e.status===422);
 const q=request('people','csv',{filters:{q:'SIN_COINCIDENCIAS_PERSONALES'}}),p=await s.preview(q,x.ctx);assert.equal(p.count,0);await assert.rejects(()=>s.generate(q,p.token,false,false,x.ctx),e=>e.status===422);await assert.rejects(()=>s.generate(q,p.token+'x',true,false,x.ctx),e=>e.status===409);const f=await s.generate(q,p.token,true,false,x.ctx);assert.ok(f.buffer.length>0);
 await assert.rejects(()=>s.preview(request('people','csv',{filters:{sort:'malicious'}}),x.ctx),e=>e.status===422);await assert.rejects(()=>s.preview(request('people','pdf',{columns:availableDatasets(x.ctx.user).find(d=>d.id==='people').columns.slice(0,9).map(c=>c.key)}),x.ctx),e=>e.status===422);
 await assert.rejects(()=>s.preview(request('people','csv',{filters:{NO_EXPORTAR_FILTRO_PRIVADO:'privado'}}),x.ctx),e=>e.status===422);await assert.rejects(()=>s.preview(request('people','csv',{filters:{status:'NO_EXPORTAR_VALOR_PRIVADO'}}),x.ctx),e=>e.status===422);
 const audit=(await x.f.pool.query("SELECT action,context FROM audit_events WHERE entity='DATA_EXPORT'")).rows;assert.ok(audit.some(a=>a.action==='EXPORT_GENERATED'));assert.ok(audit.some(a=>a.action==='EXPORT_FAILED'));assert.doesNotMatch(JSON.stringify(audit),/SIN_COINCIDENCIAS_PERSONALES|NO_EXPORTAR|Domicilio FICTICIO|01100123456/);
});
test('HTTP: autenticación, CSRF, descarga sin caché y revocación de permisos',async()=>{
 const server=await testServer(x.f),api=httpClient(server.base);assert.equal((await api.request('/api/exports/catalog')).status,401);await api.login(x.admin);const q=request('people');assert.equal((await api.request('/api/exports/preview',{method:'POST',headers:{'X-CSRF-Token':'wrong'},body:JSON.stringify(q)})).status,403);
 const r=await api.request('/api/exports/preview',{method:'POST',body:JSON.stringify(q)}),p=await r.json();assert.equal(r.status,200);const file=await api.request('/api/exports/file',{method:'POST',body:JSON.stringify({request:q,token:p.token,confirmed:true})});assert.equal(file.status,200);assert.ok(file.headers.get('cache-control').includes('no-store'));assert.ok(file.headers.get('content-disposition').includes('attachment'));await file.arrayBuffer();
 const minimal=await x.limited([['personas.ver']]),other=httpClient(server.base);await other.login(minimal.credentials);assert.equal((await other.request('/api/exports/preview',{method:'POST',body:JSON.stringify(q)})).status,403);
});
test('Revocación y fallo de auditoría impiden devolver archivos',async()=>{
 const ctx=await x.limited([['datos.exportar'],['personas.ver']]),q=request('people','csv',{columns:['name']}),p=await s.preview(q,ctx);await x.f.pool.query("DELETE FROM user_permissions WHERE user_id=$1 AND permission='datos.exportar'",[ctx.user.id]);await assert.rejects(()=>s.generate(q,p.token,true,false,ctx),e=>e.status===403);
 const preview=await s.preview(q,x.ctx);await x.f.pool.query("CREATE FUNCTION reject_export_audit() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN IF NEW.action='EXPORT_GENERATED' THEN RAISE EXCEPTION 'fixture audit unavailable'; END IF; RETURN NEW; END; $$; CREATE TRIGGER reject_export_audit BEFORE INSERT ON audit_events FOR EACH ROW EXECUTE FUNCTION reject_export_audit()");try{await assert.rejects(()=>s.generate(q,preview.token,true,false,x.ctx),e=>e.status===503);}finally{await x.f.pool.query('DROP TRIGGER reject_export_audit ON audit_events; DROP FUNCTION reject_export_audit()');}
});
test('Tokens de sesión, SQL inyectado y concurrencia fallan de forma segura',async()=>{
 const q=request('people','csv',{columns:['name'],filters:{q:'María'}}),p=await s.preview(q,x.ctx);await assert.rejects(()=>s.generate(q,p.token,true,false,{...x.ctx,sessionKey:'otra-sesion'}),e=>e.status===409);
 await assert.rejects(()=>s.generate(q,p.token,true,false,{...x.ctx,sessionActive:async()=>false}),e=>e.status===401);
 assert.equal((await s.preview(request('people','csv',{filters:{q:"%' OR TRUE --"}}),x.ctx)).count,0);await assert.rejects(()=>s.preview(request('people','csv',{columns:['password_hash']}),x.ctx),e=>e.status===422);
 const results=await Promise.allSettled([s.generate(q,p.token,true,false,x.ctx),s.generate(q,p.token,true,false,x.ctx)]);assert.equal(results.filter(r=>r.status==='fulfilled').length,1);assert.equal(results.find(r=>r.status==='rejected').reason.status,429);
});
test('Volumen: 2000 filas completas, generación acotada y límites sin recortes silenciosos',async()=>{
 const insert=n=>x.f.pool.query(`INSERT INTO people(id,names,"lastNames",status,"nameKey","phoneKey","localityKey","searchText","sortName","createdAt","updatedAt") SELECT gen_random_uuid(),'Volumen FICTICIO '||g,'Exportacion','ACTIVA','volumen '||g,'','','volumen ficticio '||g,'exportacion volumen '||g,now(),now() FROM generate_series(1,$1::int) g`,[n]);await insert(2000);const measurements=[];
 for(const format of ['csv','xlsx']){const before=process.memoryUsage(),start=performance.now(),q=request('people',format,{filters:{q:'Volumen FICTICIO'},columns:['id','name','status']}),p=await s.preview(q,x.ctx),file=await s.generate(q,p.token,true,false,x.ctx);assert.equal(p.count,2000);if(format==='csv')assert.equal(file.buffer.toString().trim().split('\r\n').length,2001);else{const book=new ExcelJS.Workbook();await book.xlsx.load(file.buffer);assert.equal(book.getWorksheet('Datos').rowCount,2001);}measurements.push({rows:p.count,format,durationMs:Math.round(performance.now()-start),bytes:file.buffer.length,heapDeltaBytes:process.memoryUsage().heapUsed-before.heapUsed,rssBytes:process.memoryUsage().rss});}
 await writeFile('test-results/exports/performance.json',JSON.stringify(measurements,null,2));await assert.rejects(()=>s.preview(request('people','pdf',{filters:{q:'Volumen FICTICIO'}}),x.ctx),e=>e.status===422);await insert(3100);await assert.rejects(()=>s.preview(request('people','xlsx',{filters:{q:'Volumen FICTICIO'}}),x.ctx),e=>e.status===422);
});
