import {renderGridPage} from '../ui/data-grid/grid.js';
import {peopleGridConfig} from './grid.js';
import {skeleton} from '../ui/skeleton.js';
import {sessionState} from '../auth/session.js';
import {escape as e} from '../components.js';
import {icon} from '../icons.js';
import {fieldGroups,fields,fieldLabels,personStates,sexes,fullName} from '../domain/person.js';
export const basePath='/oficina/personas';
export const dateLabel=value=>value?new Intl.DateTimeFormat('es-AR',{dateStyle:'medium'}).format(new Date(`${value}T12:00:00`)):'Sin información';
export const statusLabel=person=>`<span class="person-status ${person.status==='ACTIVA'?'':'inactive'}">${personStates[person.status]}</span>`;
export const avatar=person=>`<span class="person-avatar" aria-hidden="true">${e((person.names[0] || '')+(person.lastNames[0] || ''))}</span>`;
// The reusable link opens a contextual sheet. Its href still permits open-in-new-tab.
export const personLink=person=>`<a class="person-link" href="#${basePath}/${e(person.id)}" data-person-id="${e(person.id)}">${e(fullName(person))}</a>`;
export const loading=skeleton('cards');
export const errorView=message=>`<div class="people-empty" role="alert"><h2>No pudimos cargar la información</h2><p>${e(message)}</p><button class="button" data-people-action="retry">Intentar nuevamente</button></div>`;
export function completenessView(person) {
 const info=person.completeness;
 return `<div class="completeness"><div><strong>Ficha ${info.percent}%</strong><span>${info.complete?'Información de referencia completa':'Información por completar'}</span></div><progress value="${info.percent}" max="100" aria-label="Completitud de la ficha">${info.percent}%</progress>${info.missing.length?`<p>Falta: ${info.missing.map(key=>e(fieldLabels[key])).join(', ')}.</p>`:'<p>Todos los datos de referencia están registrados.</p>'}<small>Orientación administrativa; los datos secundarios son opcionales.</small></div>`;
}
export function listRows(data) {return renderGridPage(data,{...peopleGridConfig(personLink),sort:{key:'name',direction:'asc'}});}

export const profileTabs=[['summary','Resumen'],['ecclesiastical','Cargo eclesiástico'],['personal','Datos personales'],['contact','Contacto'],['address','Domicilio'],['family','Familia'],['cell','Célula'],['recommendations','Buscar células cercanas'],['attendance','Asistencia'],['followup','Seguimiento'],['officeContacts','Contactos de Oficina'],['areas','Áreas y responsabilidades'],['departmentActivities','Actividades departamentales'],['training','Formación'],['history','Historial']];
function valuesView(person,group) {
 return `<section class="profile-section"><h2>${group.label}</h2><dl class="person-data">${group.fields.map(field=>`<div class="${field.type==='textarea'?'wide':''}"><dt>${e(field.label)}</dt><dd>${e(person[field.key] ? field.type==='date'?dateLabel(person[field.key]):field.options?field.options[person[field.key]]:person[field.key] : 'Sin información')}</dd></div>`).join('')}</dl></section>`;
}
export function profileBody(person,tab='summary') {
 if(tab==='summary') return `<div class="profile-summary">${completenessView(person)}<div class="summary-data">${valuesView(person,fieldGroups[1])}${valuesView(person,fieldGroups[3])}</div><div class="future-inline">${icon('people')}<p>Consultá la sección Célula para ver pertenencias e historia</p></div></div>`;
 if(['personal','contact','address'].includes(tab)) return valuesView(person,fieldGroups.find(group=>group.id===tab));
 if(tab==='departmentActivities')return '<section class="profile-section" data-person-department-activities>'+loading+'</section>';
 if(tab==='areas')return '<section class="profile-section" data-person-organization>'+loading+'</section>';
 if(tab==='ecclesiastical')return '<section class="profile-section" data-person-office>'+loading+'</section>';
 if(tab==='officeContacts')return '<section class="profile-section" data-person-contacts>'+loading+'</section>';
 if(tab==='followup')return '<section class="profile-section" data-person-followup>'+loading+'</section>';
 if(tab==='attendance')return '<section class="profile-section" data-person-attendance>'+loading+'</section>';
 if(tab==='recommendations')return '<section class="profile-section" data-person-recommendations>'+loading+'</section>';
 if(tab==='cell')return '<section class="profile-section" data-person-cells>'+loading+'</section>';
 if(tab==='history') return '<div data-history-host>'+skeleton('list')+'</div>';
 const title=profileTabs.find(([id])=>id===tab)?.[1] || 'Sección';
 return `<div class="people-empty"><span class="placeholder-icon">${icon('layers')}</span><h2>${title}</h2><p>${tab==='cell'?'Consultá la sección Célula para ver pertenencias e historia':'Esta sección todavía no está disponible.'}</p><small>Se incorporará en una próxima subfase. No hay información registrada.</small></div>`;
}
export function profileView(person,{contextual=false,tab='summary'}={}) {
 return `<div class="profile-heading"><div class="person-heading">${avatar(person)}<div><div class="eyebrow">FICHA 360° · PERSONA</div><h1>${e(fullName(person))}</h1><div class="profile-meta">${statusLabel(person)}<span>${person.document?`Documento ${e(person.document)}`:'Sin documento registrado'}</span></div></div></div><div class="profile-actions">${sessionState.user?.access?.paths?.some(p=>p.path==='/oficina/citas')?`<a class="button secondary" href="#/oficina/citas?view=all&personId=${e(person.id)}" data-context-navigate>Ver citas</a>`:''}${person.capabilities.account?'<span data-person-account></span>':''}${contextual?`<a class="button secondary" href="#${basePath}/${e(person.id)}" data-context-navigate>Ver ficha completa ${icon('arrow')}</a>`:''}${person.capabilities.edit?`<a class="button" href="#${basePath}/${e(person.id)}/editar" data-context-navigate>Editar persona</a>`:''}</div></div><nav class="profile-tabs" aria-label="Secciones de la ficha">${profileTabs.filter(([id])=>(id!=='departmentActivities'||person.capabilities.departments)&&(id!=='recommendations'||person.capabilities.recommendations)&&(id!=='history'||person.capabilities.history)&&(!['cell','attendance','followup'].includes(id)||person.capabilities[id])&&(id!=='officeContacts'||sessionState.user?.access?.officeWork?.['contactos.ver'])).map(([id,label])=>`<button type="button" class="profile-tab" data-profile-tab="${id}" aria-pressed="${tab===id}">${label}</button>`).join('')}</nav><div class="profile-body" data-profile-body>${profileBody(person,tab)}</div>`;
}
export function historyView(data) {
 return `<section class="profile-section"><h2>Historial de la persona</h2><p class="subtle">Hechos registrados por el ERP, del más reciente al más antiguo.</p><ol class="person-timeline">${data.items.map(event=>`<li><span class="timeline-dot"></span><div><strong>${e(event.summary)}</strong><time datetime="${e(event.occurredAt)}">${e(new Intl.DateTimeFormat('es-AR',{dateStyle:'medium',timeStyle:'short'}).format(new Date(event.occurredAt)))}</time><small>${event.actorId==='system:demo-seed'?'Sistema · carga de demostración':event.actorId.startsWith('system:')?'Sistema · registro histórico':'Usuario autenticado'}</small></div></li>`).join('')}</ol>${!data.items.length?'<p>No hay eventos registrados.</p>':''}<div class="people-pagination"><span>Página ${data.page} de ${data.pages}</span><div><button class="button secondary" data-history-page="${data.page-1}" ${data.page<=1?'disabled':''}>Más recientes</button><button class="button secondary" data-history-page="${data.page+1}" ${data.page>=data.pages?'disabled':''}>Más antiguos</button></div></div></section>`;
}
export function formView(person) {
 return `<form id="person-form" novalidate><div id="form-message" tabindex="-1"></div><div class="person-form-groups">${fieldGroups.map(group=>`<fieldset><legend>${group.label}</legend><div class="form-grid">${group.fields.map(field=>`<div class="form-field ${field.type==='textarea'?'wide':''}"><label for="person-${field.key}">${e(field.label)}${field.required?' <span aria-hidden="true">*</span>':''}</label>${field.options?`<select id="person-${field.key}" name="${field.key}" ${field.required?'required':''}>${field.key==='sex'?`<option value="" disabled hidden ${!person.sex?'selected':''}>Seleccionar sexo</option>`:!field.required?'<option value="">Sin información</option>':''}${Object.entries(field.options).map(([value,label])=>`<option value="${value}" ${person[field.key]===value?'selected':''}>${label}</option>`).join('')}</select>`:field.type==='textarea'?`<textarea id="person-${field.key}" name="${field.key}" maxlength="${field.max}" rows="4">${e(person[field.key]||'')}</textarea>`:`<input id="person-${field.key}" name="${field.key}" type="${field.type || 'text'}" value="${e(person[field.key]||'')}" ${field.max?`maxlength="${field.max}"`:''} ${field.required?'required':''} autocomplete="off">`}<span class="field-error" id="error-${field.key}"></span></div>`).join('')}</div></fieldset>`).join('')}</div><div class="form-actions"><span>* Nombres, apellidos y estado son obligatorios.</span><button type="button" class="button secondary" data-people-action="cancel-form">Cancelar</button><button type="submit" class="button" id="save-person">Guardar persona</button></div></form>`;
}
export const formData=form=>Object.fromEntries(fields.map(field=>[field.key,new FormData(form).get(field.key)]));
