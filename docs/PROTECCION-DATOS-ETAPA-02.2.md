# HALO — Protección de datos · Etapa 02.2

Fecha: 4 de diciembre de 2026, America/Buenos_Aires. Implementación exclusivamente local de exportación administrativa. Sin commit, push, despliegue ni operaciones sobre la base publicada. Se conserva el trabajo local de las etapas 01, 02.1 y del selector universal.

## Estado y uso

Oficina → Importar / Exportar separa las pestañas **Importar información** y **Exportar información**. La importación conserva su controlador, validaciones y flujo existentes. Cada usuario recibe únicamente las pestañas y conjuntos autorizados por el backend.

Para exportar: elegir conjunto, resultados filtrados o todos los autorizados, formato y columnas; consultar el resumen; revisar cantidad comprobada, filtros y advertencias; confirmar y generar. La descarga empieza después de recibir el archivo completo. Cambiar filtros, columnas o formato invalida el resumen. Los resúmenes vencen a los cinco minutos.

Las acciones Exportar de Personas, Células, Seguimiento, Nuevos, Cumpleaños, Calidad, Citas, Cargos, Áreas, Departamentos y Territorio conducen al mismo centro. Trasladan filtros compatibles; no trasladan la paginación. La ficha de una Persona permite exportar esa selección; las fichas de Célula y Departamento trasladan su identificador como filtro. La selección múltiple está soportada por el contrato central, hasta 200 identificadores, cuando el módulo proporciona una selección; no se inventa una selección múltiple en pantallas que no la tienen. El borrador se conserva solo en memoria, vinculado al usuario y a la sesión; no se ponen búsquedas ni identificadores personales en la URL.

## Conjuntos disponibles y filtros

Los siguientes **19 conjuntos** están implementados. Todos admiten columnas seleccionables, XLSX, CSV y PDF dentro de sus límites. La disponibilidad depende de la autorización efectiva y no implica acceso global.

| Conjunto | Filtros disponibles | Contenido y límites funcionales |
| --- | --- | --- |
| Personas / Matriz | Búsqueda, estado, sexo, edades, célula, cargo, área, localidad, completitud, responsabilidad, participación vigente/finalizada | Identidad, nacimiento, edad, células visibles, cargo vigente, áreas y estado; contacto excluido por defecto. Reutiliza el filtro SQL de la Matriz. |
| Células | Búsqueda, estado, clasificación, localidad, célula, grupo, día | Cantidad de integrantes, líderes/asistentes visibles, día/hora; dirección de reunión excluida por defecto. |
| Integrantes de células | Búsqueda, célula, participación | Membresías vigentes y fecha de incorporación; alcance celular y visibilidad de Personas. |
| Asistencia celular | Desde/hasta, célula, reunión, estado de asistencia | Reuniones guardadas, excluyendo canceladas; presentes, ausentes y sin registrar. No genera reuniones faltantes ni convierte falta de carga en ausencia. Totales comprobados por consulta. |
| Seguimientos | Búsqueda, situación, célula, responsable, con caso, período, casos abiertos/prioritarios | Estado administrativo, racha y fechas de referencia. Sin notas ni contactos privados. |
| Nuevos e integración | Búsqueda, estado, período, célula | Llegada, estado calculado por el módulo, derivación y asistencias registradas; teléfono opcional protegido. Sin notas. |
| Cumpleaños | Búsqueda, estado, célula, sexo, edades, mes, vista | Fechas y edad del dominio existente; sin regla alternativa de cumpleaños. |
| Calidad de Personas | Búsqueda, estado, célula, completitud, problema | Porcentaje y aspectos que requieren revisión, según el analizador existente. |
| Calidad de Células | Búsqueda, estado, célula, completitud, problema | Reutiliza el analizador de calidad celular existente. |
| Citas / Agenda | Búsqueda, vista, fecha/período, responsable, estado, persona o nuevo | Fecha/hora, duración, responsable, estado y solicitante solo si la consulta existente permite verlo. Nunca motivo ni notas pastorales. |
| Cargos eclesiásticos vigentes | Búsqueda, cargo | Cargo actual y fecha, dentro del alcance de Personas; requiere consulta institucional existente. No exporta motivos ni historial de cambios de cargo. |
| Áreas y departamentos | Búsqueda, activas/inactivas, departamento | Estructura autorizada y área superior. Las unidades inactivas conservan la restricción institucional existente. |
| Equipos y responsabilidades | Búsqueda, departamento, vigentes/finalizados, solo responsables | Responsabilidad, responsable y fechas; historial solo con autorización específica existente, intersectada con el alcance. |
| Actividades departamentales | Búsqueda, departamento, período, estado | Título, fecha, hora y estado; sin turnos ni asistencia departamental de Organización 1.3. |
| Células y organización territorial | Búsqueda, estado, clasificación, localidad, zona, sector, ubicación, edades compatibles, país, provincia, municipio | Organización, radio configurado y estado de verificación. Coordenadas opcionales solo cuando están verificadas. No infiere cobertura ni exporta domicilios geográficos de Personas. |
| Sedes institucionales | Búsqueda, localidad | Identificación y dirección institucional; coordenadas verificadas opcionales. |
| Zonas | Búsqueda, activas/inactivas | Estado y relevamiento; alcance territorial existente. |
| Sectores | Búsqueda, activas/inactivas, zona | Zona superior, estado y relevamiento; alcance territorial existente. |
| Actividades de Evangelismo | Búsqueda, período, estado, zona | Actividad, fecha/hora, participantes declarados y unidad; sin trazados GIS ni detalles personales de participantes. La consulta de estadísticas por sí sola no habilita esta exportación. |

Los catálogos de filtros devuelven solo opciones autorizadas. Los selectores de Personas reutilizan la búsqueda universal paginada de 20 resultados; los demás catálogos ofrecen hasta 500 opciones e informan si existen más. Un filtro trasladado desde el módulo puede conservar una selección fuera de esas primeras opciones, siempre validada en backend. Los intervalos con ambas fechas se limitan a 366 días inclusive.

## Formatos y portabilidad

**Excel (.xlsx), formato recomendado:** ExcelJS existente; encabezados humanos, autofiltro, primera fila inmovilizada, anchos y ajuste de texto, fechas como celdas de fecha y teléfonos/identificadores como texto. Hoja Datos más Resumen para conservar institución, consulta, fecha y cantidad sin introducir filas ajenas a la tabla. Los valores que empiezan con signos de fórmula se escriben como cadenas, nunca como fórmulas.

**CSV:** UTF-8 con BOM, separador coma, CRLF y campos entre comillas con escape de comillas/saltos. Se antepone apóstrofo a cadenas con prefijo de fórmula, tabulador/salto inicial o números de texto con cero inicial. Esta medida preserva la intención de texto en Excel y neutraliza fórmulas; un consumidor CSV genérico verá ese apóstrofo y debe tratarlo como marcador de transporte. Para conservar tipos y texto exacto sin ese marcador se recomienda XLSX. En configuraciones regionales que no reconocen la coma automáticamente, usar Importar texto/CSV indicando UTF-8 y coma. CSV no tiene un esquema de tipos propio.

**PDF:** identidad HALO y nombre institucional configurado, título, fecha/hora ISO UTC, filtros, cantidad, encabezados repetidos y páginas numeradas. A4 vertical hasta cinco columnas; horizontal con seis a ocho. Celdas extensas se ajustan; si una fila no puede caber, se rechaza con indicación de usar Excel. Máximo 300 filas y ocho columnas. Fuente Archivo estática embebida derivada del recurso existente, con licencia OFL conservada. Si un carácter no está cubierto por la fuente, se rechaza el PDF y se ofrece Excel/CSV; no se eliminan caracteres silenciosamente. No hay conversión de tablas enormes a PDF.

## Autorización y privacidad

La migración `022_administrative_exports.sql` agrega dos capacidades internas:

- `datos.exportar`: autoriza exportación, además del permiso de consulta del conjunto y sus alcances. La consulta por sí sola **no** habilita exportación masiva.
- `datos.exportar_personales`: habilita columnas de contacto, documento, domicilio y coordenadas de ubicaciones; requiere también la anterior, lectura autorizada y confirmación adicional por archivo.

Se reutiliza la política de perfiles de sistema: Administrador General y Apóstol reciben las capacidades nuevas mediante el trigger ya existente; los demás perfiles/usuarios no las reciben automáticamente. Su asignación debe realizarla un administrador autorizado. La interfaz administrativa las presenta con nombres humanos; la interfaz de trabajo no muestra claves, scopes ni una lista de permisos.

Se intersectan Personas, alcance celular, liderazgo activo, departamentos y Territorio con las políticas existentes. Un líder explícitamente autorizado para exportar solo puede consultar sus células activas; los identificadores ajenos no amplían el alcance. Historial requiere autorización histórica/gestión existente y alcance compatible. Se comprueba el principal actualizado y la sesión antes de entregar el archivo; revocaciones o suspensión impiden la entrega.

Las columnas se resuelven desde una lista cerrada. No se exportan contraseñas, hashes, sesiones, tokens, claves, configuración privada, notas pastorales, motivos de citas, observaciones privadas ni contenido de auditoría. Los datos de contacto están desmarcados y ocultos sin autorización. Los archivos con identidad personal muestran advertencia, aunque no incluyan contacto.

## Seguridad y auditoría

Consultas parametrizadas, filtros/UUID/estados/columnas validados y límites de tamaño. Selecciones ajenas devuelven 404; falta de autorización, 403; sesión ausente, 401. Los POST exigen CSRF. El resumen está firmado con HMAC, vinculado a sesión, usuario, consulta y cantidad. Si cambia la cantidad o vence, exige revisar nuevamente.

La auditoría existente registra actor y fecha, conjunto, formato, modo, alcance resumido, categorías de columnas, cantidad, resultado y, al generar, duración y bytes. Se registran solicitudes, resúmenes, generación, rechazos y entrega/conexión interrumpida. Las búsquedas, direcciones, nombres e identificadores de filtros se representan mediante presencia, no mediante su contenido. Solo se conservan valores enumerados y fechas válidas de filtros no sensibles; campos desconocidos de solicitudes fallidas tampoco se copian al registro. No se guarda el archivo ni su contenido. Si falla la auditoría de generación, no se devuelve el archivo.

`EXPORT_SENT` significa que terminó el envío HTTP; no certifica que el usuario guardó o abrió el archivo. La generación y la entrega tienen resultados diferenciados. La revocación posterior no puede retirar copias ya descargadas: el operador debe custodiar y eliminar esas copias según la política institucional.

Los archivos se generan en memoria y se devuelven con `Cache-Control: no-store, private`, `Pragma: no-cache`, tipo correcto y attachment. No se crean archivos temporales públicos ni un historial de archivos descargables en el servidor. El navegador revoca sus object URLs al salir o al vencimiento corto. `test-results/` y `.local/` siguen excluidos de Git; solo contienen ejemplos sintéticos en esta etapa.

## Rendimiento y límites

Máximo 5000 filas completas por archivo, 18 columnas, 8 MiB de datos proyectados y 15 MiB de archivo. No hay recorte silencioso ni exportación limitada a la página visible. PDF aplica límites menores. Una generación y una descarga activas por proceso; 40 resúmenes y 10 generaciones por minuto y usuario, además de la limitación general existente. Descargas con plazo de 120 segundos.

Los conjuntos SQL utilizan conteo en servidor y cursor en lotes de 200, dentro de una transacción de lectura repetible; timeout de consulta de 15 segundos. No hay consultas por cada registro. La vista previa no devuelve filas. Seguimiento y Citas reutilizan sus consultas existentes con límite interno de exportación; el comportamiento paginado habitual se conserva. Cumpleaños/Calidad reutilizan el recorrido y los cálculos del servicio Oficina, con límite adicional de 50.000 registros examinados y 15 segundos exclusivamente para exportación. Los buffers son acotados; no se incorporan Redis, colas ni infraestructura.

Medición local con 2000 Personas ficticias y tres columnas, incluyendo resumen, generación y comprobación del archivo:

| Formato | Tiempo | Archivo | Variación heap | RSS del proceso al medir |
| --- | ---: | ---: | ---: | ---: |
| CSV | 54 ms | 168.942 bytes | 6.573.288 bytes | 143.306.752 bytes |
| XLSX | 415 ms | 90.892 bytes | 19.267.128 bytes | 178.364.416 bytes |

Evidencia: `test-results/exports/performance.json`. Son mediciones sintéticas de un proceso local, no percentiles productivos ni memoria máxima aislada del generador. No acreditan capacidad concurrente en Render Free. Consultas de Calidad/Cumpleaños muy extensas pueden requerir filtros más acotados. Para volúmenes superiores se necesita una etapa posterior; no se habilitaron tareas en segundo plano.

## Dependencias y archivos principales

Se agrega únicamente **PDFKit 0.21.0** y sus dependencias transitivas de producción al lockfile. Se reutiliza ExcelJS 4.4.0. La actualización previa de cross-spawn 7.1.2 se conserva; no se actualizó indiscriminadamente el resto del árbol. Archivo-Regular.ttf, su cobertura de caracteres y la licencia OFL se incluyen en `server/exports/assets/`. Las herramientas de conversión/inspección de fuente y PDF utilizadas localmente no son dependencias de ejecución de HALO.

Implementación en `server/exports/` (catálogo, política, consultas, formatos, servicio y HTTP), `src/exports/` (centro, enlaces y CSS) y migración 022. Adaptaciones puntuales a filtros de Personas, proyecciones administrativas de Citas, límites internos de Oficina/Seguimiento, navegación autorizada y encabezados existentes. No se modificó el procedimiento de respaldos de 02.1. Las pruebas de migraciones se ajustan a 22 o al manifiesto del respaldo, sin cambiar migraciones históricas.

Referencias de implementación: [ExcelJS](https://github.com/exceljs/exceljs#readme), [PDFKit](https://pdfkit.org/docs/text.html) y [fuentes estáticas con fontTools](https://fonttools.readthedocs.io/en/latest/varLib/instancer.html).

## Verificación y evidencia

Todas las bases y cuentas de prueba son temporales y sintéticas; no se usaron Personas de la demo publicada. Los tests eliminan sus bases aisladas al finalizar.

- Suite general: **268/268 aprobadas**, cero fallidas, omitidas o canceladas (`test-results/exports-full-final.log`). La primera pasada detectó dos aserciones antiguas con 21 migraciones; se actualizaron a 22 y se repitió la suite completa.
- Pruebas específicas finales: **14/14 aprobadas** (`exports-tests-final.log`), incluyendo catálogo/consultas de los 19 conjuntos, integridad XLSX/CSV/PDF, fechas bisiestas, acentos, ceros, fórmulas, columnas, filtros, selecciones, permiso independiente, alcances celular/departamental/territorial, confidencialidad, auditoría, sesión/CSRF, revocación, vacío/errores, volumen y concurrencia. También se ejecutó el grupo exportaciones + Oficina: **23/23**.
- Navegador: centro de exportación aprobado en Edge/Playwright; descarga real de los tres formatos, escritorio y móvil, filtros trasladados desde Personas y calendario departamental, acción contextual de Actividades y Calidad de Células, usuario restringido, importación preservada, teclado, vacío/error. Anchos 320, 360, 390, 430, 768 y 1440; claro, oscuro y Sistema con cambio de preferencia del sistema. Sin errores JavaScript ni desbordamiento horizontal. Evidencia final: `exports-browser-final-2.log`.
- Matriz general de navegador: **39/39 recorridos únicos aprobados**, cero fallidos al cierre. Consolidación por recorrido y evidencia final en `exports-final-summary.json`; se conservan la primera ejecución y los reintentos en `exports-regression-browser/manifest.json` y `exports-browser-retry/manifest.json`. Organización requería esperar la restauración asíncrona de URL al cancelar una navegación con borrador. Evangelismo excedía el plazo de captura de pantalla WebGL: se conservó `reducedMotion`, se evitó la pausa forzada de animaciones de Playwright y se dio un plazo de captura de 45 segundos; el recorrido completo y sus capturas aprobaron (`exports-evangelism-final.log`). No se alteró Evangelismo para hacer pasar la prueba. Se excluyen los tres wrappers históricos que repiten otros recorridos, como en Etapa 01.
- Inspección de archivos: XLSX reabierto y verificado con ExcelJS; CSV comprobado como bytes/texto; PDF extraído con pypdf y renderizado con Poppler. Se inspeccionaron visualmente el informe de Personas y las cuatro páginas del informe sintético de 90 filas. Encabezados, acentos, teléfonos, las 90 filas y numeración comprobados (`exports/pdf-review.json`). Se corrigieron durante el desarrollo una fuente variable incompatible y páginas vacías al escribir el pie; los ejemplos finales ya no presentan esos problemas.
- Auditorías npm total y de producción: **cero vulnerabilidades**. Revisión heurística de secretos sin hallazgos. Diff, UTF-8 y sintaxis registrados en `test-results/exports-*`. HEAD sigue en `b739fb5`, índice sin archivos preparados para commit; selector universal y documento 02.1 conservados por comparación de hashes (`exports-closeout.json`). Se eliminó una base sintética huérfana de la primera preparación fallida, después de verificar su huella de fixture y ausencia de conexiones.

La revisión final de períodos detectó y corrigió dos defectos del exportador nuevo: uso de un validador de fechas de apertura celular que rechazaba fechas futuras, y comparación de columnas de fechas ISO almacenadas como texto contra parámetros SQL date sin conversión. Se agregaron pruebas de períodos actuales/futuros y fechas inválidas; las 14 pruebas específicas y el recorrido de exportación se repitieron después de las correcciones. No se modificaron los validadores ni reglas de fechas de los módulos originales.

La emulación de navegador no sustituye ensayos físicos con Excel, teléfonos o lectores de pantalla. El control de foco, etiquetas, estados, tabulación y anuncios está preparado y probado por DOM/teclado; no se afirma certificación de accesibilidad ni PDF etiquetado/PDF-UA.

## Ejemplos y capturas locales

Archivos reproducibles con datos exclusivamente sintéticos, fuera de Git:

- [Personas XLSX](../test-results/exports/personas-sinteticas.xlsx), [CSV](../test-results/exports/personas-sinteticas.csv), [PDF](../test-results/exports/personas-sinteticas.pdf).
- [Informe PDF de 90 registros ficticios](../test-results/exports/informe-multipagina.pdf), cuatro páginas.
- Descargas de navegador: `test-results/exports/browser-personas.{xlsx,csv,pdf}` y `mobile-personas.xlsx`.
- [Escritorio claro](../test-results/exports/light-1440.png), [oscuro](../test-results/exports/dark-1440.png), [móvil claro](../test-results/exports/light-390.png), [móvil oscuro](../test-results/exports/dark-390.png).
- Resultado responsive y funcional: `test-results/exports/browser-result.json`.

Para repetir: `npm test`; `node --env-file-if-exists=.env --test tests/exports.test.mjs`; y `node --env-file-if-exists=.env tests/exports-browser.mjs` con Playwright disponible y `BROWSER_CHANNEL=msedge`. Se requiere PostgreSQL local configurado para bases de prueba; no apuntar estos comandos a la base publicada.

## Publicación y pendientes

La instalación local pasó de 21 a **22 migraciones** el 04/12/2026 a las 22:47 UTC, mediante conexión de propietario verificada en loopback: `exports-local-migration.json`. No se restablecieron cuentas ni contraseñas. La migración 022 agrega permisos y utiliza la política administrativa existente; no agrega tablas ni modifica datos funcionales.

La versión publicada sigue siendo la identificada en Etapa 01, `b739fb5`, con **21 migraciones**. Esta etapa no realizó acciones remotas para cambiar ese estado. Todo el exportador y los cambios locales anteriores siguen sin commit/push/despliegue. Antes de publicar: autorización explícita, respaldo cifrado nuevo y comprobado mediante 02.1, revisión de la asignación de las capacidades nuevas, aplicación controlada de 022 por el rol de migración y verificaciones de acceso/descarga posteriores. El rol web no debe ejecutar migraciones. Un rollback de interfaz no requiere restaurar la base completa: 022 es aditiva y los permisos pueden permanecer sin ser utilizados por la versión anterior.

No se implementaron Organización 1.3, actualización masiva Excel, fusión de Personas, Google Sheets, GIS, programación ni envío por correo. Tampoco un exportador de historiales pastorales, auditoría completa o secretos. Los límites de filas/caracteres y la portabilidad particular de CSV están descritos arriba. La exportación administrativa no reemplaza el respaldo cifrado/restauración de 02.1 ni cierra el incidente histórico 503/HTTP/2.

No se contrataron servicios ni generaron transferencias externas de datos. No se desarrolló otro módulo funcional.
