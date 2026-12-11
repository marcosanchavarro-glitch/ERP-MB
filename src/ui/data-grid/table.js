import {escape as e} from '../../components.js';

// Domain views own and escape their cell markup; this shared shell adds no data or actions.
export function recordTable({label,headers,body,minWidth=720,className=''}) {
 return `<p class="halo-table-hint">Desplazá la tabla para ver todas las columnas.</p><div class="halo-table-scroll" role="region" aria-label="${e(label)} · desplazamiento horizontal" tabindex="0"><table class="halo-record-table ${e(className)}" style="min-width:${Math.max(480,Number(minWidth)||720)}px"><caption class="sr-only">${e(label)}</caption><thead><tr>${headers.map(h=>`<th scope="col">${typeof h==='string'?e(h):h.html}</th>`).join('')}</tr></thead><tbody>${body||`<tr><td colspan="${headers.length}">No hay registros para mostrar.</td></tr>`}</tbody></table></div>`;
}
