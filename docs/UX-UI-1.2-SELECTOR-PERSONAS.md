# HALO — UX/UI 1.2 · Selector de personas

27 de octubre de 2026. Trabajo local, sin despliegue. No cambia el modelo de Personas, permisos, cargos, responsabilidades ni reglas de asistencia o membresía.

## Inventario y clasificación

| Área / formulario | Tipo | Tratamiento |
| --- | --- | --- |
| Células: incorporación por lote | D, varias Personas existentes | Selector compartido múltiple; conserva fecha, lote atómico, altas rápidas y confirmación independiente de transferencias. |
| Células: asignación individual disponible en el controlador | A | Selector compartido simple; destinos celulares conservan su buscador de células. |
| Citas: solicitante de Matriz | A | Selector compartido, con los permisos de Citas y Personas existentes. |
| Citas: solicitante Nuevo | Registro relacionado | Reutiliza la misma interacción con referencia «Ingreso» y su autorización propia de Nuevos. No convierte el ingreso en Persona. |
| Seguimiento: asignar responsable / registrar contacto | A | Selector simple; conserva identificador, acciones, versiones y auditoría existentes. |
| Seguimiento: filtro por responsable | A, filtro por identificador | Misma apariencia y comportamiento. La búsqueda textual de la lista sigue siendo informativa. |
| Administración: vincular ficha a una cuenta | A | Selector simple opcional con búsqueda administrativa autorizada; no crea una ficha. |
| Administración: destino de un acceso sobre una Persona | A | Selector simple del mismo componente. Los destinos Célula/Departamento conservan sus controles específicos. |
| Departamentos: incorporar integrante | A | Selector contextual, preservando consulta/edición sobre Personas exigida por el backend. |
| Actividades departamentales: responsable | A | Selector restringido al equipo disponible en ese departamento; conserva responsable histórico al editar. |
| Actividades departamentales: participantes previstos | D | Variante múltiple, UUID únicos y eliminación individual; no representa asistencia. |
| Evangelismo: participantes vinculados | D | Variante múltiple en el diálogo existente, con consulta de Personas y autorización de Evangelismo. |
| Evangelismo: responsable / filtros de responsable | Cuenta de usuario | Se conservan: identifican cuentas habilitadas, no fichas de Personas. Cambiarlos alteraría el modelo de responsabilidad. |
| Citas: con quién / responsable de seguimiento | Catálogo propio de destinatarios | Se conserva. No es una relación directa a la Matriz. |
| Personas / Ficha 360°: alta, edición y alta rápida | B | Se conservan los campos de registro, validaciones y prevención de duplicados. Las operaciones desde una ficha ya tienen una Persona fija; no necesitan otro selector. |
| Organización: cargos y responsabilidades desde Ficha 360° | Contexto fijo | Se conservan. La Persona es la ficha abierta; áreas y cargos no son selectores de Personas. |
| Oficina: trabajo, Matriz, cumpleaños y calidad | C | Se conservan búsquedas y filtros informativos, y selección de registros de trabajo existentes. |
| Mi Célula: integrantes / fichas del portal | C | Se conserva la búsqueda dentro del equipo autorizado. No se incorpora acceso global a Matriz. |
| Asistencia: listados, filtros y marcación de presentes/ausentes | C / registro operativo | Se conserva. No se reemplazan listas de asistencia por un selector de vinculaciones. |
| Territorio: mapas, sedes, análisis y recomendaciones desde ficha | Consulta geográfica / contexto fijo | Se conserva. No se encontraron otros selectores de fichas que deban sustituirse. |
| Nuevos: alta, integración, conversión e invitaciones a Café | B / registros de ingreso propios | Se conservan sus flujos específicos; las invitaciones seleccionan ingresos de Nuevos, no crean vínculos a Personas existentes. |
| Oficina: asignación de trabajadores | Cuenta de usuario | Se conserva; usa usuarios y configuración operativa, no Personas. |

## Componente común

`src/ui/person-selector.js` implementa selección simple y múltiple y permite configurar etiqueta, obligatoriedad, contexto de búsqueda, selección inicial y límite. `enhancePersonSelect` adapta formularios existentes conservando su campo interno y el UUID enviado al guardar. El select de respaldo está oculto: no hay dos controles visuales ni un buscador separado de un desplegable.

Al pulsar el campo se abre una página de coincidencias autorizadas. La búsqueda tiene debounce de 250 ms, cancelación por AbortController y descarte por secuencia y sesión. El cierre y desmontaje cancelan solicitudes pendientes. Las coincidencias muestran nombre y una referencia breve de ficha para distinguir homónimos, sin DNI, teléfono, domicilio ni notas. Las selecciones múltiples usan un Map por UUID y chips eliminables, con máximo de 500 por operación donde el módulo ya admite ese límite.

El componente muestra carga, vacío y error recuperable; permite cargar más sin obtener toda la Matriz de una vez. Los formularios de creación se mantienen separados. Una búsqueda escrita no se envía como identidad: se guarda únicamente el identificador elegido. Cambiar el texto invalida la selección simple anterior.

## Endpoints y seguridad

Se agrega `GET /api/people/options`, bajo la autorización existente `personas.ver` y su alcance resuelto en el servidor. Devuelve únicamente `id`, `names`, `lastNames`, página y existencia de más resultados. No admite identificadores de usuario ni parámetros de ampliación de alcance. Un usuario autenticado sin permiso, incluido un líder con acceso únicamente al portal, recibe 403.

Se reutilizan y paginan los candidatos de Administración, Citas, Departamentos y Evangelismo. Se mantiene la autorización de cada servicio: administración global de cuentas donde ya correspondía; Citas + detalles + acceso al tipo de solicitante; departamento exacto y equipo vigente; Evangelismo + consulta autorizada de Personas. No se hereda acceso de un departamento a otro ni de una responsabilidad a un permiso.

La variante del endpoint de candidatos de Células destinada al selector omite DNI, celular y notas y conserva disponibilidad, advertencia y datos de transferencia autorizados. La API anterior sigue disponible para sus consumidores existentes. Las consultas de selección usan páginas de 20, una fila adicional para detectar más coincidencias y orden estable por nombre normalizado e ID. La búsqueda compartida admite nombres y apellidos en cualquier orden y escapa comodines.

No se modifican endpoints de guardado, versiones, transacciones, auditoría ni reglas de pertenencia. No hay migración, permiso técnico, servicio externo o dependencia nueva.

## Accesibilidad y presentación

Combobox con etiqueta, lista de opciones, selección y opción activa anunciadas. Flechas y Enter permiten elegir; Escape cierra sin mover el documento. Tab permite alcanzar «Más resultados» o reintentar; Av Pág también carga otra página. Los botones y chips tienen nombres accesibles y foco visible.

El listado usa la capa superior de Popover para evitar el recorte de formularios y diálogos, se posiciona según el campo y adapta su altura al viewport visual. Se utiliza el sistema de tokens en claro, oscuro y sistema. La prueba móvil es emulación en navegador; no equivale a una sesión física con teclado virtual o lector de pantalla.

## Verificación y evidencia

Suite general: **244/244**, sin fallos, canceladas u omitidas. Pruebas dirigidas de los servicios afectados: **22/22**. Validación posterior de selector y Células, incluida la proyección mínima por HTTP: **15/15**. Ocho recorridos de navegador aprobados: componente compartido, Departamentos, Citas, Células, Seguimiento, Administración, carga múltiple/alta rápida y Evangelismo.

Se verificó explícitamente el guardado administrativo de un acceso sobre una Persona concreta y el mantenimiento del foco al cargar la última página con teclado. Los recorridos de Evangelismo conservaron estados, trazados, auditoría y mapa. Comprobaciones de sintaxis, diferencias y búsqueda heurística de secretos sin incidencias.

Pruebas de servidor: búsqueda normalizada y literal, homónimos con UUID diferentes, límite/paginación, respuestas mínimas, autenticación, revocación y alcance de Personas, líder sin acceso a Matriz, departamento exacto y disponibilidad celular. También se ejecutaron las pruebas existentes de los módulos afectados.

El recorrido del componente verifica selección/cambio/limpieza, ausencia de resultados, error de red y reintento, solicitudes concurrentes, múltiples sin duplicados, teclado, scroll y seis anchos (320, 360, 390, 430, 768, 1440) en claro/oscuro/sistema. Los recorridos de integración verifican guardados reales en bases temporales.

Evidencia local: `test-results/person-selector-full.log`, `person-selector-new.log`, `person-selector-directed.log` y `person-selector-*-browser.log`. Capturas de escritorio y móvil en `test-results/person-selector/`. Los registros y cuentas son fixtures aislados; no se alteraron datos de la demo.

Capturas verificadas del control abierto: `light-1440.png`, `dark-1440.png`, `light-390.png` y `dark-390.png`. Las pruebas se actualizaron para interactuar con el combobox y sus opciones abiertas, conservando las comprobaciones funcionales anteriores. Los recorridos antiguos de Citas y Seguimiento también se ajustaron al selector de tema y a la ruta explícita de Mi Célula ya vigentes en HALO.

## Límites

Los destinatarios que son usuarios, células, departamentos o ingresos de Nuevos conservan sus tipos y autorizaciones; no se convierten artificialmente en Personas. La paginación usa carga incremental explícita y no incorpora búsqueda externa. El componente requiere un navegador moderno compatible con Popover, consistente con el navegador verificado del proyecto. La validación física con lector de pantalla y teclado móvil queda fuera de la emulación realizada.

No desplegado. La publicación de UX/UI 1.2 requiere una instrucción posterior del usuario.
