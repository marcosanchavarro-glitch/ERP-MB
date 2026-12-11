# HALO · Recuperación y estabilización · Etapa 01

Fecha: 4 de diciembre de 2026, America/Buenos_Aires. Continuación de la auditoría comunicada ese día. No se encontró un informe versionado con esa fecha; se contrastaron sus observaciones con Git, dependencias instaladas, pruebas actuales, Render y la base publicada. Se conserva la auditoría histórica del 25/10 y los informes de cada entrega.

## Repositorio y alcance

- Rama local y única rama remota observada: `codex/render-demo`.
- HEAD local, referencia remota y despliegue Live: `b739fb5c6067848ece3dbc5e0b4e1e14e7f7df72`.
- Repositorio: `marcosanchavarro-glitch/ERP-MB`. Servicio: `erp-mb-demo`, Render Free, auto-deploy desactivado. Despliegue observado: `dep-dbfuo4t9el5s73bc3lg0`.
- Había modificaciones locales de UX/UI 1.2, todavía sin commit: control compartido, endpoints y adaptaciones de sus consumidores, pruebas e informe. Se conservaron. Antes de intervenir se guardaron copias y un diff en `.local/recovery-2026-12-04T18-26-48.270Z` (fuera de Git).
- El ZIP de código existente queda intacto y fuera de la entrega propuesta. No se cambian cuentas, contraseñas, permisos ni registros de negocio publicados.

La aplicación es un monolito Express con JavaScript ES, HTML/CSS y PostgreSQL; no utiliza React. Validación realizada con Node 24.20.0 y Edge/Playwright existente. El PostgreSQL local estaba detenido tras la pausa: se inició la instancia existente, sin reset ni seed. El intento inicial de pruebas sin base disponible se conservó como incidencia de preparación del entorno y no se contabiliza como regresión del producto.

## Seguridad verificada y corrección

Árbol instalado y lockfile inicial: `argon2@0.45.1 → cross-env@10.1.0 → cross-spawn@7.0.6`. El aviso afecta la ejecución de comandos de Windows mediante argumentos especialmente construidos; no demuestra una vulnerabilidad en el algoritmo Argon2 ni una explotación de HALO. No se encontró uso directo de `cross-spawn` en el código del servidor.

Se confirmó un paquete vulnerable con dos avisos: [inyección de comandos, criticidad crítica](https://github.com/advisories/GHSA-ghv9-86vm-4v8m) e [inyección de argumentos, criticidad alta](https://github.com/advisories/GHSA-m6qr-m48x-3xhh). Ambos requieren las condiciones descritas por el aviso para Windows; la presencia transitiva justifica corregir el paquete, sin atribuir automáticamente ese alcance al servidor Linux publicado.

Se ejecutó únicamente `npm update cross-spawn --ignore-scripts --no-audit --no-fund`: versión resultante **7.1.2**, compatible con el rango existente. Cambió ese paquete en el lockfile; `package.json`, Argon2 y las demás dependencias no se actualizaron. No se utilizó `npm audit fix` ni `--force`. `body-parser` ya estaba en 2.4.0, a diferencia del informe histórico de octubre.

Las auditorías completas y de producción posteriores muestran **0 vulnerabilidades** al momento de la consulta. El hashing real Argon2id aceptó una contraseña correcta y rechazó una incorrecta, conservando memoria de 64 MiB, 3 iteraciones y paralelismo 1. Las pruebas de autenticación complementan esta comprobación.

La corrección es exclusivamente local: el commit publicado conserva el lockfile anterior. Requiere una entrega autorizada para llegar a la demo.

## Selector universal y Organización Eclesiástica

UX/UI 1.2 ya existía localmente: combobox compartido, selección única/múltiple, búsqueda paginada, cancelación de solicitudes, homónimos identificables y navegación por teclado. Integra Citas, Seguimiento, vinculación y accesos administrativos, Células, Departamentos y participantes de Evangelismo. Conserva UUID y contratos de guardado. Los endpoints aplican los permisos y alcances del contexto; la proyección mínima evita entregar fichas completas para elegir una persona. No requiere nuevas dependencias ni migraciones.

**Organización Eclesiástica 1.3 no está implementada en la copia ni en las referencias Git inspeccionadas.** Hay cargos e historia (1.0), estructura (1.1), equipos, actividades y participantes previstos (1.2). No existen modelos, migraciones, rutas ni pruebas de turnos y asistencia departamental. No confundir con Territorio 1.3 o la asistencia celular. No se desarrolla ese módulo durante esta etapa.

## Pruebas actuales

| Verificación | Resultado final |
| --- | --- |
| Suite completa `npm test` | **244 aprobadas, 0 fallidas**, sin canceladas ni omitidas. |
| Recorridos únicos Edge/Playwright | **38 aprobados, 0 fallidos** tras corregir y repetir los afectados. Primera pasada: 31 aprobados y 7 fallidos por referencias/fixtures antiguos. |
| Auditoría npm completa / producción | **0 vulnerabilidades** en ambas. |
| Sintaxis y UTF-8 de archivos candidatos | Sin errores; comprobación registrada en `recovery-integrity.json`. |
| Heurística de secretos / `git diff --check` | Sin incidencias. La heurística no garantiza ausencia absoluta de secretos. |

No se comprobó una regresión funcional de la aplicación que exigiera cambiar lógica de negocio durante esta etapa. Las correcciones nuevas se limitan a dependencias, pruebas y documentación; el selector funcional previo se conserva.

La matriz de navegador ejecuta cada recorrido único, incluyendo los agregados después de `npm run test:browser`; excluye los tres wrappers que repiten otros recorridos. Usa bases temporales aisladas. Incluye Inicio, Ficha 360°, Oficina, Células, asistencia, Departamentos, selector, Territorio, Evangelismo, autorización, scroll y temas. Los anchos cubiertos por las suites responsive incluyen 320, 360, 390, 430, 768 y escritorio; claro, oscuro y sistema. La emulación no sustituye pruebas físicas de lector de pantalla o dispositivos.

Se corrigieron pruebas con referencias obsoletas al antiguo selector de tema, a los portales decorativos de Inicio y al nombre anterior del control de cobertura. También se completó el fixture de metadatos de Personas con el contrato vigente de Organización y se hizo explícito el fallback Leaflet en los recorridos que comprueban ese motor. Se mantienen las comprobaciones funcionales: acciones autorizadas, navegación, guardados y conservación del mapa. No se reinstalaron interfaces antiguas para satisfacer estas pruebas. MapLibre/WebGL se ejecuta realmente con datos del proveedor simulados; las teselas OSM del fallback tienen un recorrido real independiente. No se realizó una nueva validación autenticada de la cartografía Geoapify publicada.

Evidencia reproducible local (ignorada por Git): `test-results/recovery-final-summary.json` consolida cada recorrido y su evidencia final; `recovery-full.log`, `recovery-browser/manifest.json` y registros por recorrido, `recovery-browser-retry/` y repeticiones finales individuales, auditorías `recovery-audit-*.json`, `recovery-migrations.json`, `recovery-secrets.log` y `recovery-diff-check.log`. Se conservan los fallos iniciales y las repeticiones, sin sustituirlos por resultados ficticios. Las cuentas de prueba no son credenciales de la demo. Capturas actuales del selector en claro/oscuro a 390 y 1440 px: `test-results/person-selector/`.

## Arranque publicado y 503/HTTP/2

El informe de octubre documentó `ERR_HTTP2_SERVER_REFUSED_STREAM` al descargar el módulo inicial y CSS, con pantalla vacía. No demostró qué componente de navegador/red/proxy/CDN lo originaba. Un 503 de readiness por falta de base y un rechazo de stream son síntomas distintos; no deben atribuirse a una única causa sin correlación de solicitudes.

Muestra actual del 04/12, 18:37–18:38 UTC: **6/6 cargas públicas correctas**, escritorio y 390 px. Tres con protocolo normal (una HTTP/2 y dos HTTP/3), tres forzando HTTP/1.1 únicamente en el navegador de diagnóstico. En todas apareció el login, HTTP 200, sin recursos fallidos, errores JavaScript ni `#app` vacío. No se autenticó ni modificó la demo durante esta muestra. `/health/live` y `/health/ready` respondieron 200; `/api/territory/cells` anónimo respondió 401. La consulta de logs de nivel error de Render desde las 00:00 UTC no devolvió entradas; eso no descarta incidentes fuera de la muestra o de la retención disponible.

La prueba local de arranque verifica además la recuperación ya existente ante descarga fallida del módulo principal, dependencias y configuración 503: hay aviso, reintento y conservación de URL. Esa mitigación no identifica ni elimina la causa del rechazo histórico de streams.

No se modificó el protocolo del servicio, Render ni la entrega de recursos a partir de esta muestra. Si reaparece: registrar hora y request ID, HAR con protocolo/recursos fallidos sin cookies, estado de ambos health checks y logs/recursos de Render en esa ventana. El diagnóstico de la causa histórica permanece abierto; no se declara resuelto.

## Versión local frente a publicada y migraciones

Publicado: HALO visual 1–4, Oficina operativa, Territorio 1.0–1.5, Organización 1.0–1.2, Inicio 2.0 y UX/UI 1.0–1.1, según el commit Live y su contenido. Local adicional: UX/UI 1.2, parche transitivo de seguridad, mantenimiento de pruebas e informe de recuperación. Esta etapa no publica ninguno de esos cambios.

Consulta de la base publicada en modo lectura, 04/12/2026 18:32 UTC: **21 migraciones**, última `021_department_activities.sql`, checksums coincidentes con los archivos locales y **ninguna pendiente**. No se ejecutó DDL, reset, seed ni migración remota. La entrega del selector y del lockfile no requiere conversión de datos ni cambios de privilegios. Volver a comparar al publicar, porque la base puede cambiar después de esta revisión.

## Plan de entrega controlada · requiere autorización

1. Revisar el diff final y los archivos nuevos del selector; incluirlos junto con el lockfile y las pruebas/documentación. Excluir `.env`, `.local`, ZIP, credenciales, backups y `test-results`. Registrar el commit Live y obtener/verificar un backup antes de intervenir.
2. Confirmar el árbol de dependencias, auditorías y resultados finales; comparar otra vez las migraciones/checksums. No volver a ejecutar seeds o creación de cuentas. No cambiar contraseñas.
3. Solo con autorización: crear commit, push a la rama acordada y desplegar manualmente en el mismo servicio Free. `npm ci` debe respetar el lockfile corregido. No contratar recursos ni habilitar auto-deploy como parte de esta entrega.
4. Verificar readiness/liveness, login, recursos iniciales con protocolo normal, navegación y selector; comprobar perfiles administrativo, oficinista, líder, departamental y restringido sin ampliar accesos. Las operaciones de escritura se validan en fixtures aislados; no usar personas reales como prueba de guardado.
5. Observar errores, latencia y memoria después del despliegue. Si falla el arranque o una función crítica, volver al despliegue previo registrado y verificar salud, autorización y lectura de datos.

### Recuperación ante fallos

Rollback de aplicación al commit `b739fb5` o a su artefacto Live previo. No hay migración nueva que revertir; no restaurar toda la base por un fallo de interfaz. El rollback también devuelve el lockfile vulnerable anterior: sirve para recuperar servicio temporalmente, exige mantener seguimiento del parche y no cierra el incidente de seguridad. Si se comprobara corrupción de datos, detener escrituras y acordar restauración verificada antes de ejecutarla; el backup no debe presumirse recuperable sin ensayo.

## Límites y recomendación

Recomendación: **apto para preparar una publicación controlada de la demo**, con autorización previa, revisión del conjunto de archivos y backup verificado. No hay pruebas fallidas pendientes ni migraciones bloqueantes para esa entrega. La publicación no se ejecuta en esta etapa. Hasta entonces, el parche de seguridad y el selector continúan exclusivamente locales.

Bloqueos para afirmar preparación productiva: diagnóstico no cerrado del incidente intermitente 503/HTTP/2, ausencia de un ensayo de recuperación y de evidencias operativas sostenidas en esta etapa. La muestra actual satisfactoria y las pruebas locales no eliminan esos límites. El control compartido requiere Popover de navegador moderno; falta validación física con lector de pantalla y dispositivos.

La operación productiva exige además evidencia de restauración de backups/PITR, alertas y supervisión sostenida, gestión de secretos y revisión de la capacidad del entorno gratuito. Esta etapa no acredita esas condiciones ni una prueba de carga concurrente. Organización 1.3 queda como desarrollo pendiente, no como una funcionalidad oculta o una migración faltante.

No se realizó commit, push ni despliegue. Se conservan los informes históricos y el trabajo previo. La etapa no habilita avanzar a módulos nuevos.
