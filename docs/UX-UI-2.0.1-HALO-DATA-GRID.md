# HALO Data Grid — UX/UI 2.0.1

## Corrección posterior: filas y columnas sencillas

El usuario pidió simplificar el prototipo con una presentación de base de datos similar a Notion y extenderla a las tablas de personas, especialmente asistencia. Esta corrección sustituye la presentación en tarjetas móviles descrita en el cierre original conservado abajo. No incorpora vistas guardadas, edición libre ni otras funciones avanzadas.

- Grilla plana, líneas verticales y horizontales discretas, filas compactas, encabezados visibles y nombre fijo. Se quitan avatares y barras decorativas de Personas; documento, teléfono, estado y porcentaje tienen sus propias columnas.
- La misma tabla permanece en móvil, con desplazamiento horizontal contenido y una indicación visible. No se duplican registros en tarjetas ni se ocultan sus columnas.
- Presentación compartida en Personas; matriz e integrantes de Células; asistencia mensual; matriz histórica de célula e historial de persona; carga de asistencia de Oficina; integrantes y carga de Mi Célula, incluida la entrada semanal aislada; asistencia de Nuevos en integración.
- La asistencia mensual comienza con Persona y las fechas reales. Célula, resumen, contacto y acción conservan columnas separadas. Se muestran nombres de estado, manteniendo la diferencia entre ausente, pendiente, cancelada y no correspondía.
- `src/ui/data-grid/table.js` comparte el contenedor y los encabezados nativos de las tablas de dominio, con el mismo estilo de HaloDataGrid. Los formularios conservan sus radios, atributos, validación, confirmaciones y manejadores existentes; no se convierten en una grilla de edición libre.
- El menú de Personas se mantiene alineado durante el desplazamiento si su control sigue visible, y se cierra cuando sale del contenedor. No se agregan temporizadores ni restauraciones artificiales de scroll.

Validación de esta corrección: **25 pruebas específicas aprobadas**, cero fallidas/omitidas; ocho suites de navegador aprobadas: Data Grid, Personas, Células, vista mensual, Reuniones, líderes, Recepción/asistencia semanal y Nuevos. Se comprueban filtros, contexto, foco/teclado, carga/corrección/cierre, conflictos, sesión/red, permisos y anchos 320–1440 px, incluidos claro/oscuro/automático en los recorridos correspondientes. La suite general de 288 pruebas corresponde a la entrega original; no se declara repetida para esta corrección de presentación. Dos pruebas nuevas verifican alineación de fechas, estados y ausencia de duplicación móvil. Las capturas sintéticas de la grilla mensual están en `test-results/simple-tables-monthly-{light,dark,system}-{320,1440}.png`; las de Personas, en `test-results/data-grid/after-*.png`.

Sin dependencias, endpoints ni migraciones nuevas; sin cambios de negocio o autorización. Respaldo previo de la revisión `bfa2a2b`: 59 tablas/24 migraciones, cifrado AES-256-GCM, generación 104,2 s; restauración aislada verificada en 3,4 s con hashes, autenticación y permisos conservados. La publicación utiliza el mismo servicio Free; no cambia credenciales.

## Cierre original de la fundación

Entrega del 11/12/2026. Alcance: fundación y prototipo en Personas. El pedido posterior «cuando termines publica la version» autoriza publicar esta subetapa; no habilita 2.0.2–2.0.4.

## Inventario y reutilización

| Área / implementación | Presentación existente y comportamiento | Decisión 2.0.1 |
| --- | --- | --- |
| Personas, `src/people/views.js` | Matriz paginada; búsqueda, filtros de estado/sexo/cargo/área/responsabilidad/participación/localidad/completitud; orden remoto; Ficha contextual y completa; creación y exportación según acceso | Única adopción del componente |
| Células, `src/cells/views.js` | Matriz paginada y tabla de integrantes; flujos celulares y acciones autorizadas | Conservar; candidata futura |
| Asistencia, `src/meetings/views.js` | Matriz de carga con estados y validaciones del dominio | Conservar editor especializado |
| Control mensual, `src/meetings/monthly-views.js` | Matriz por período, estados y alternativa móvil | Evaluar adaptación futura sin perder semántica temporal |
| Territorio, `src/territory/analysis-views.js` | Tablas pequeñas de distribución agregada | Conservar informe; no forzar Data Grid |
| Estado del sistema, `src/operations/controller.js` | Indicadores técnicos de consulta administrativa | Conservar informe |
| `src/ui/skeleton.js` | Tabla de carga, sin registros reales | No constituye conjunto de datos |
| Seguimientos, Nuevos, Cumpleaños/Calidad, Citas, Departamentos/Actividades, Cargos/Organización, Evangelismo, Usuarios/Auditoría | Listas, tarjetas o formularios específicos; no son matrices HTML equivalentes | No modificar en esta etapa |

La autorización y los alcances siguen siendo responsabilidad de los servicios existentes. El adaptador recibe exclusivamente el DTO autorizado de Personas. Los botones de creación conservan las capacidades devueltas por `/api/people/meta`; una revocación elimina los resultados ante el siguiente rechazo del servidor. No se agrega ningún permiso ni endpoint.

## Evaluación y arquitectura

Se evaluaron [AG Grid Community](https://www.ag-grid.com/javascript-data-grid/community-vs-enterprise/) (MIT, integración JavaScript, funcionalidades Enterprise separadas), [Tabulator](https://www.tabulator.info/docs/6.x/license/) (MIT, motor independiente, [accesibilidad](https://www.tabulator.info/docs/6.x/accessibility/)) y [Grid.js](https://gridjs.io/docs) ([MIT](https://gridjs.io/docs/license), renderizado basado en Preact). La aplicación utiliza JavaScript/HTML/CSS sin React. Para páginas remotas de 20 registros, una base nativa evita otra dependencia y otro ciclo de renderizado. No se adopta una biblioteca ni se cambia de framework; esta decisión deberá revisarse antes de funciones avanzadas o volúmenes visibles que justifiquen virtualización.

`src/ui/data-grid/grid.js` encapsula estructura, ciclo de vida, eventos, foco, carga, error, menú y paginación. La configuración declara columnas, propiedades, valor/renderizado, identificador, etiqueta, acciones de fila y callbacks de consulta. `properties.js` define 15 representaciones reutilizables; `grid.css` consume tokens HALO. `src/people/grid.js` adapta el DTO y reutiliza `personLink` y la Ficha 360° existentes. No se duplican consultas, exportadores ni lógica de fichas.

Implementado: encabezados con iconos, iniciales reales, estados semánticos, progreso de completitud ya calculado por backend, encabezado y columna principal fijos, menú de ficha completa, orden remoto de nombre, buscador con debounce, filtros existentes plegables, cancelación de consultas obsoletas, skeleton/estados vacíos/reintento y tarjetas móviles con los mismos registros DOM. Un teléfono conserva su texto y ceros iniciales. No se agregan fechas al listado porque su DTO actual no las proporciona.

La base representa texto, números, moneda con divisa explícita, fechas, personas, relaciones, estados, selección única/múltiple, booleanos, porcentaje, progreso, teléfono, correo y ubicación. No convierte cero/falso en ausencia ni crea valores, fotos o relaciones ficticias. Los renderizadores personalizados pertenecen al código del módulo y deben escapar entradas; nunca se aceptan plantillas HTML desde usuarios.

## Accesibilidad y rendimiento

Grid de consulta con índices globales, total remoto, un punto de entrada por teclado, flechas, Inicio/Fin, Ctrl+Inicio/Fin, Enter y Shift+F10; Escape cierra el menú y devuelve el foco. Ascender desde la primera fila permite llegar al encabezado ordenable. La Ficha contextual conserva su manejo de foco. Controles fuera de las celdas mantienen Tab normal. Se respetan movimiento reducido y colores forzados. Referencia: [WAI-ARIA Grid Pattern](https://www.w3.org/WAI/ARIA/apg/patterns/grid/). Las pruebas automatizadas no sustituyen una evaluación manual con lector de pantalla.

La paginación del servidor limita el DOM a 20 registros de un conjunto sintético de 2000. No se descarga toda la matriz, no se agrupa una página como si fuera el total y no se ordena localmente. No se implementa virtualización innecesaria sobre esas 20 filas.

Medición local en Edge headless, 30 renderizados de HTML después de calentamiento sobre la misma respuesta: antes mediana inferior a la resolución del reloj (0 ms), máximo 0,5 ms; después mediana 0,2 ms y máximo 0,9 ms. Solicitud de listado observada: 9,2 ms antes y 8,4 ms después. Ambas versiones renderizan 20 filas de 2000. El prototipo agrega un pequeño costo de HTML; estas cifras no miden interacción completa, heap ni producción y no prueban una mejora de velocidad. Evidencia: `test-results/data-grid/{before,after}-performance.json`.

## Evidencias y revisión

Capturas comparables con datos exclusivamente sintéticos: `test-results/data-grid/{before,after}-{light,dark}-{1440,390}.png`. El índice `test-results/data-grid/comparacion.html` permite examinarlas lado a lado. Los artefactos quedan fuera de Git y del despliegue.

Revisión local aislada: `http://127.0.0.1:52637/#/oficina/personas`. Cuenta temporal de revisión en `.local/grid-review/credenciales.txt`, excluida de Git y con acceso restringido. No cambia las credenciales publicadas. La URL funciona mientras el proceso local de revisión esté activo; sus 2000 registros no pertenecen a la base publicada.

Pruebas: cuatro tests nuevos de representaciones, escape, enlaces, metadatos y reutilización entre dominios; recorrido específico con 2000 personas, teclado/foco, columnas fijas, menú, filtros/orden/paginación remotos, ficha, cancelación de respuesta obsoleta, 503/reintento/vacío, autorización limitada/revocada/denegada y cero escrituras de Personas. Anchos 320/360/390/430/768 y capturas 1440/390, claro/oscuro. Se ejecutan además el recorrido existente de Personas, la regresión de temas y la suite general; resultado final: **288/288 pruebas generales aprobadas, cero fallidas/omitidas**, incluidos los cuatro tests nuevos. Los tres recorridos de navegador (Data Grid, Personas y temas) aprobaron. La comprobación táctil también verifica que el menú no quede tapado por la celda principal y permanezca visible en móvil, incluso al emularlo desde escritorio.

## Límites y publicación

Sin dependencias ni migraciones nuevas. Sin cambios de reglas, permisos, geocodificación ni otros módulos. El acceso de exportación existente se conserva; no se simula exportación de selección o columnas nuevas.

Pendientes por alcance: columnas personalizables y arrastre, densidades, filtros AND/OR, agrupaciones globales, vistas/persistencia, selección múltiple (2.0.2); edición, panel nuevo e integración avanzada de exportación (2.0.3); adopción transversal (2.0.4). No hay controles decorativos para esas capacidades. Requieren aprobación de la siguiente subetapa.

Publicación controlada en el servicio Render existente Free y rama `codex/render-demo`, sin cambios de secretos ni credenciales. Respaldo cifrado previo ejecutado y restauración aislada verificada: 59 tablas, 24 migraciones, hashes coincidentes, autenticación y privilegios mínimos comprobados. El primer intento del operador omitió su configuración de CA y falló; se corrigió el entorno del comando privado y se repitió con éxito, sin modificar la implementación de respaldos. Generación: 102,3 s; restauración: 5,8 s. SHA-256: `53524ab2d2a7b2e535f15fcb82180dcc8b56904420a24b9df48357d7d75a0b90`. Artefacto privado excluido de Git. Se revisan salud, versión y APIs al finalizar el despliegue. Versión anterior recuperable: `922210a`. Las limitaciones históricas de respaldos automáticos, cinco avisos moderados transitivos documentados y 503/HTTP/2 sin diagnóstico definitivo no se declaran resueltas por esta mejora visual.
