# HALO — Protección de datos · Etapa 02.3

Fecha: 4 de diciembre de 2026, America/Buenos_Aires. Observabilidad, alertas locales y seguridad operativa. Trabajo exclusivamente local; sin commit, push, despliegue, modificación de planes ni escrituras en la base publicada. Se conserva el trabajo de las etapas anteriores y sus informes históricos.

## 1. Infraestructura comprobada

| Componente | Evidencia y estado |
| --- | --- |
| Render | Servicio `erp-mb-demo`, My Workspace, Oregon, una instancia **Free**, sin suspensión administrativa ni mantenimiento. Rama `codex/render-demo`, despliegue manual y auto-deploy desactivado. |
| Versión publicada | Despliegue Live `b739fb5c6067848ece3dbc5e0b4e1e14e7f7df72`, terminado el 27/10/2026. Esta etapa no publicó cambios. |
| Arranque | `npm ci --omit=dev` y `npm run start:render`; el bootstrap de demo aplica migraciones/privilegios y elimina las variables administrativas del entorno antes de servir. Health check configurado: `/health/ready`. |
| Recursos | El catálogo actual del proveedor define Free como 0,1 CPU y 512 MB. Las dos consultas MCP de CPU, memoria, latencia y peticiones devolvieron series vacías: **no hay valores medidos por el proveedor para informar**, ni corresponde interpretarlos como cero. |
| Logs/eventos | No se encontraron errores en la ventana disponible ni eventos de fallo/reinicio/suspensión consultados para el 04/12. No demuestra ausencia histórica de incidentes. `notifyOnFail=default`; no se verificó entrega de correos. |
| Neon | Consulta explícita de solo lectura, con TLS validado: PostgreSQL **18.7 (3190d2f)**, **59 tablas**, **21 migraciones**. Dos conexiones observadas, una activa correspondiente a la consulta de diagnóstico; es una muestra, no un máximo histórico. |
| Privilegios publicados | El rol web no es superusuario, no crea bases ni roles y no puede actualizar/eliminar auditorías. Todavía no puede leer `schema_migrations`: el cambio local agrega exclusivamente SELECT para diagnóstico. |
| Plan de Neon | La configuración histórica declara Free, pero **el plan contratado y su ventana efectiva siguen sin verificar en la consola de cuenta**. El acceso SQL no acredita contratación ni configuración de recuperación. |
| Local | PostgreSQL en loopback, 23 migraciones; las nuevas 022 y 023 no están publicadas. No se restablecieron cuentas ni se cambiaron contraseñas. |
| Archivos y externos | Render sin disco persistente; recursos institucionales en el código y datos en PostgreSQL. No se incorporó almacenamiento de adjuntos. Geoapify conserva cartografía/geocodificación; una indisponibilidad cartográfica no hace fallar readiness de toda la aplicación. |

Referencias comprobadas: [planes de cómputo Render](https://render.com/docs/compute-plans), [servicios Free](https://render.com/docs/free), [métricas](https://render.com/docs/service-metrics) y [logs](https://render.com/docs/logging). El almacenamiento del servicio Free es efímero. La retención de logs/métricas depende del plan del workspace; no se dedujo ese plan del plan Free de la instancia.

Neon publica monitorización con retención según plan y, para Free, una ventana de recuperación limitada. La disponibilidad comercial no sustituye comprobar la configuración de esta cuenta. [Planes actuales de Neon](https://neon.com/docs/introduction/plans). No se activaron exportaciones de métricas, snapshots ni funciones pagas.

## 2. Health checks

- `GET /health/live`: proceso HTTP vivo; devuelve únicamente `{"status":"ok"}`. No consulta PostgreSQL.
- `GET /health/ready`: conexión y compatibilidad del esquema; devuelve únicamente `{"status":"ok"}` o `{"status":"unavailable"}`, con 200/503. No expone versión, servidor, SQL, credenciales ni nombres de migraciones.
- Diagnóstico interno: separa disponibilidad de PostgreSQL de migraciones compatibles, incompatibles o desconocidas. Compara nombres/checksums con las migraciones del artefacto, incluyendo las parejas históricas de checksum ya auditadas. No migra ni corrige la base desde un health check.

La consulta de disponibilidad se comparte entre solicitudes concurrentes y se cachea 15 segundos por defecto (`HEALTH_CACHE_MS`, 0–60000). La revisión de migraciones se cachea 60 segundos. Deadline HTTP de 3 segundos, timeout de lectura SQL de 2 segundos y una única comprobación subyacente en curso; los timeouts no generan una acumulación de consultas nuevas. El pool mantiene los límites previos: máximo 10 conexiones, conexión/statement de 10 segundos e idle de 30 segundos. No hay bucles de reconexión propios ni reintentos de escrituras.

Se marca readiness no disponible al comenzar el apagado. El cierre espera solicitudes/conexiones y tiene plazo de salida de 25 segundos. Una dependencia accesoria, un respaldo sin evidencia o una alerta de memoria no hacen fallar readiness: se muestran como degradación operativa, evitando reinicios innecesarios por servicios accesorios.

La comprobación estricta de migraciones exige publicar esquema y artefacto compatibles. En entregas futuras deberá evaluarse su efecto durante una transición entre versiones. Render considera sus propios plazos y resultados del health check; no se cambiaron sus parámetros. [Health checks](https://render.com/docs/health-checks), [despliegues](https://render.com/docs/deploys).

## 3. Logs, correlación y privacidad

Se conserva el logger JSON de lista permitida. Incluye fecha UTC, severidad, evento, UUID de solicitud generado por HALO, método, ruta **normalizada con el prefijo del módulo**, respuesta, duración y categoría. Una cabecera de identificación enviada por el cliente no reemplaza el UUID del servidor.

`AsyncLocalStorage` relaciona consultas lentas/fallidas con la solicitud HTTP. Se mide el driver de PostgreSQL respetando promesas, callbacks y clientes adquiridos mediante `connect`; no se registra SQL, parámetros, resultados ni identificadores de conexión. Las rutas no incluyen búsquedas, valores de parámetros o URL original. Se conserva `X-Request-Id` en las respuestas y en errores seguros.

El diagnóstico independiente del frontend carga antes del módulo principal. Registra categorías cerradas de fallo de recurso, red, ejecución o arranque, fase, tipo de recurso, status y UUID relacionado cuando está disponible. Mantiene como máximo 20 referencias técnicas en memoria y envía como máximo cinco avisos por minuto desde el navegador. No captura mensajes, stacks, URL, hash de navegación, formularios, cuerpos, cookies, tokens, domicilios, teléfonos ni notas. El endpoint aplica límite por IP, cuerpo de 2 KiB, validación cerrada y los controles globales de origen; no realiza operaciones institucionales ni exige una sesión funcional para informar un fallo de arranque. Los avisos son **reportes no confiables del cliente**, nunca prueba de una causa de servidor.

También admite exclusivamente `http/1.1`, `h2`, `h3` o desconocido como protocolo del documento observado mediante Navigation Timing. Es un indicio del transporte del documento, **no una afirmación sobre el protocolo de una solicitud fallida sin respuesta**. No se envían cabeceras ni URLs para obtenerlo.

Los logs técnicos y las alertas viven fuera de `audit_events`; no se eliminó ni sustituyó la auditoría institucional. Las exportaciones mantienen su auditoría de solicitud/generación/entrega; la instrumentación agrega duración HTTP agregada sin copiar archivos ni contenido.

## 4. Gestión de errores y cierre

Se conservan respuestas de validación/autorización y se clasifican 400/401/403/404/413/429/500/503. Conexión PostgreSQL, agotamiento de conexiones y timeouts producen mensajes de indisponibilidad temporal, no detalles de infraestructura. Los errores SQL internos siguen siendo seguros. Si la respuesta ya comenzó, se cierra la conexión sin delegar el error crudo al handler predeterminado de Express, que podría escribirlo en stderr.

El arranque y las excepciones/rechazos no controlados registran únicamente categoría/código seguro y finalizan el proceso; no se intenta continuar en un estado incierto. No se añadieron reintentos automáticos de operaciones de escritura. El guard existente de arranque mantiene aviso y reintento manual, y ahora aporta un aviso técnico limitado.

## 5. Monitoreo implementado

| Señal | Implementación y alcance |
| --- | --- |
| Latencia/errores HTTP | Ventana de cinco minutos por método/ruta, cantidad, 5xx, promedio, máximo e histograma p95 aproximado. Hasta 100 rutas por bucket; valores de parámetros no crean series. |
| Consultas PostgreSQL | Totales, errores y lentas ≥ 1 s; duración y correlación, sin texto SQL. No se consultan `pg_stat_statements` ni sentencias de usuarios. |
| Pool | Total, libres, espera y máximo reales de node-postgres. |
| Memoria/CPU | RSS/heap reales del proceso; CPU media acumulada desde el inicio del monitor, no un porcentaje instantáneo del contenedor ni un pico. |
| Arranque | Tiempo hasta escucha HTTP; la compatibilidad de esquema se indica por separado. |
| Exportaciones | Cantidad enviada y duración HTTP acumulada; la duración/bytes de generación siguen en la auditoría específica existente. |
| Base de datos | Readiness y estado de conexión/migraciones, con caché. |
| Incidentes | Últimos 50 incidentes técnicos de la instancia, sin información institucional. |

El muestreo local de memoria/pool/evidencia ocurre cada minuto mientras el proceso está activo. No hace una consulta SQL adicional por cada muestra. No se añadieron dependencias, Redis, colas, agentes externos ni almacenamiento de series temporales. Los contadores, incidentes y deduplicación del servidor se reinician al reiniciar/suspender la instancia.

Medición sintética local, con la regresión ejecutándose en paralelo: 200 consultas SELECT simples sin observador tardaron 96 ms y otras 200 con observador, 85 ms; se registraron las 200. Esa diferencia representa variación de la muestra, **no una mejora atribuible al monitor ni una medición precisa de overhead**. Una serie de 5000 peticiones sintéticas de una misma ruta produjo un snapshot agregado de 419 bytes. RSS del proceso de ensayo: 104.951.808 bytes. Evidencia: `test-results/operations-performance.json`. No se hizo carga intensiva sobre Render/Neon publicados.

## 6. Administración → Estado del sistema

Vista de solo consulta con permiso explícito global `sistema.estado.ver`. Ni la consulta de Personas ni `admin.usuarios.ver` conceden por sí solas este acceso. La migración 023 utiliza la política existente de capacidades nuevas de los perfiles administrativos de sistema; otros usuarios necesitan asignación explícita autorizada. Se oculta el enlace y el backend valida autorización, incluso con URL conocida. La administración presenta una etiqueta humana para asignarlo.

Muestra aplicación, versión/revisión disponible, conexión, migraciones, evidencia de respaldos/restauración, incidencias, alertas y métricas reales. Distingue operativo, degradado, no disponible y sin información. La revisión figura desconocida si no hay un SHA válido configurado; no se presenta el HEAD publicado como si identificara el código local sin commit.

Solo permite Actualizar/Reintentar. No ofrece SQL, secretos, archivos, restauraciones, rotaciones ni operaciones destructivas. Compatible con claro/oscuro/Sistema y móvil. El historial técnico es de la instancia, no un registro persistente del proveedor.

## 7. Alertas: activación real y preparación

| Detección | Regla local | Estado |
| --- | --- | --- |
| Errores repetidos HTTP | Cinco o más 5xx en cinco minutos | Implementada, probada; logs locales activos al ejecutar el código nuevo. |
| PostgreSQL no disponible | Persistencia observada durante 60 s | Implementada, simulación probada; depende de comprobaciones de salud. |
| Migraciones incompatibles/desconocidas | Compatibilidad incorrecta o metadata inaccesible con conexión disponible | Implementada y probada. |
| Respaldo ausente/fallido/inválido | Evidencia sin copia válida, ejecución informada fallida o checksum incorrecto | Implementada y probada; ejecución real del supervisor realizada. |
| Respaldo/evidencia vencida | Más de 24 h | Implementada y probada con datos sintéticos. |
| Espacio escaso | Menos de 1 GiB libre o menos del 5% en el equipo del respaldo | Implementada; mide ese equipo, no un disco de Render. |
| Pool saturado | Esperas observadas durante 30 s | Implementada; muestreo periódico, no garantía de detectar todo pico breve. |
| Memoria alta | RSS por encima de `OPERATIONS_MEMORY_MB`, por defecto 400 MiB, durante 60 s | Implementada; umbral configurable, no lectura de la cuota real del proveedor. |
| Errores del navegador | Cinco reportes recientes | Implementada, diferenciada como señal del cliente. |
| Caída prolongada del servicio | Sonda fuera del proceso, umbral de dos minutos entre observaciones | CLI preparado y ejecutado manualmente; **sin tarea periódica activada**. |

Se agrupa por código, cuenta repeticiones, registra recuperación y espera 15 minutos entre avisos equivalentes. Las condiciones del servidor se guardan en memoria; la sonda conserva solo su estado técnico en archivo privado y evita ejecuciones concurrentes del supervisor. Un proceso caído no puede autoalertar: necesita el operador o un monitor independiente.

El contador de una alerta representa observaciones de la condición, no necesariamente solicitudes fallidas individuales; la cantidad de 5xx se presenta por separado en las métricas HTTP.

**No hay envíos externos activados.** Canal propuesto: correo institucional del responsable técnico, comenzando por revisar y probar las notificaciones nativas de Render; una integración externa de disponibilidad/logs requiere autorización aparte. No se enviaron mensajes de prueba ni se contrataron servicios. La preparación local no acredita que una persona vaya a recibir una alerta.

## 8. Supervisión de respaldos y operación

Se reutilizan el formato cifrado, SHA-256 y plan de retención de 02.1. No se modifican los dumps, claves ni scripts originales del procedimiento de respaldo/restauración. `scripts/check-operations.mjs` lee configuración privada del operador y genera **únicamente evidencia saneada**: entorno, fecha, checksum, tamaño, cantidades de migraciones/tablas, antigüedad, ejecución informada, restauración informada, retención y espacio libre. Comprueba manifiesto, tamaño, cabecera del contenedor y SHA-256 del último respaldo. No descifra ni autentica de nuevo AES-GCM; esa comprobación completa pertenece al ensayo de restauración 02.1.

Se ejecutó el supervisor sobre el respaldo real ya existente y obtuvo integridad correcta, antigüedad aproximada de 2,3 h y evidencia de restauración comprobada de 59 tablas/21 migraciones. No se hizo un respaldo nuevo ni se repitió una restauración con datos publicados en esta etapa. La fecha de restauración mostrada es la fecha del archivo de evidencia generado por el ensayo. La ausencia del reporte produce Sin información.

El proceso web solo lee la proyección `OPERATIONS_STATUS_FILE`; no recibe la URL administrativa, archivo cifrado, clave ni config del operador. Si falta o vence esa evidencia, no muestra un estado verde ficticio. La última ejecución automática queda desconocida mientras no exista su registro: un respaldo manual válido no prueba que la tarea diaria esté activada.

Configuración privada preparada en `.local/operations/config.json`, con rutas a las configuraciones existentes de respaldo/restauración, archivo de proyección y estado de la sonda. Ejecución manual:

```powershell
$env:OPERATIONS_OPERATOR_CONFIG_FILE='.local/operations/config.json'
node scripts/check-operations.mjs
# Comprobación puntual adicional de cuatro recursos públicos, sin autenticación:
node scripts/check-operations.mjs --probe
```

Salida 0 indica comprobaciones satisfactorias; 1 requiere revisión. Una sonda fallida no causa reintentos infinitos. Verifica JSON de salud y tipos/contenido esperados de HTML/JavaScript, evitando considerar una página HTML de espera como readiness correcto.

`scripts/run-monitored-backup.mjs` está preparado para ejecutar el `backup-daily.mjs` existente y escribir únicamente resultado/fecha en `OPERATIONS_BACKUP_RUN_FILE`. Requiere `BACKUP_CONFIG_FILE` privado; no imprime stdout/stderr del hijo. **No se ejecutó sobre producción ni se registró una tarea**. Para adoptar el wrapper en la futura tarea diaria, revisar comando, entorno, usuario, conectividad y manejo de bloqueos; no alterar la clave ni activar pruning sin la revisión de 02.1.

Pendientes conservados: activar tarea diaria, copia independiente autorizada, custodia adicional de clave y capacidades efectivas de recuperación de Neon. El esquema publicado sigue en 21; las copias actuales no prueban restauración de la entrega local con 22/23 aplicadas. RPO 24 h y RTO 2 h continúan como objetivos, no garantías operativas.

## 9. Secretos y controles operativos

Se revisaron variables obligatorias, separación de credenciales de migración/runtime, TLS, sesión, CSRF, origen/Host, rate limiting, Helmet/CSP, autorización administrativa y exportaciones. No se relajaron cookies ni CORS. Los endpoints de diagnóstico técnico no exponen operaciones de negocio. La aplicación no sirve `.env`, `.local`, backups ni fuentes del servidor mediante rutas estáticas.

La clave cartográfica del navegador es pública por diseño y debe estar restringida por dominio; es distinta de la clave privada de geocodificación. No se interpretó su visibilidad como compromiso ni se modificaron restricciones o credenciales del proveedor. Las claves de cifrado permanecen separadas del respaldo.

Revisión de secretos: 32 commits de código/configuración/documentación, comparación en memoria con credenciales activas locales, sesión, Neon y clave cifrada en sus representaciones codificadas. **Cero coincidencias confirmadas, cero candidatos de conexión histórica y ningún archivo sensible rastreado** en el alcance revisado. No se imprimieron valores. El análisis no descarta secretos desconocidos, ya rotados o formatos no reconocidos; no es un pentest. Los valores actuales de secretos de Render y la contratación de Neon no se extrajeron/verificaron uno por uno. Auditorías npm y escáner heurístico quedan registrados en `test-results/operations-*`.

Las auditorías npm corresponden al árbol **local**, con cero vulnerabilidades reportadas tanto en la revisión completa como en producción. No se atribuye ese resultado al artefacto publicado anterior a la estabilización, que no fue reconstruido ni desplegado.

Rotación controlada preparada como procedimiento, no ejecutada: identificar proveedor y alcance del secreto; emitir reemplazo con privilegios mínimos; configurar entorno autorizado; verificar salud y autenticación; revocar sesiones si cambia el secreto de sesión; revocar la clave anterior tras confirmar recuperación. Para cifrado, conservar las claves antiguas necesarias para las copias históricas. Ante compromiso confirmado, coordinar contención y revocación urgente; nunca pegar valores en tickets, chat o logs. No se cambiaron contraseñas ni claves activas en esta etapa.

## 10. Investigación del 503/HTTP/2

Muestra nueva del 04/12/2026:

1. Alrededor de las 23:15–23:16 UTC, las lecturas `/health/live`, `/health/ready` y `/` agotaron 10 s cada una sin respuesta HTTP observable; `/src/app.js` respondió 200 en 2324 ms. Se registró status 0 como fallo de transporte/deadline, **no como HTTP 503**. No hubo UUID para las solicitudes que no recibieron cabeceras.
2. A las 23:20:44 UTC, los cuatro recursos respondieron 200 válidos: 852, 315, 308 y 238 ms respectivamente, con UUIDs de correlación. La sonda registró `PROBE_RECOVERED`.
3. Render no devolvió errores 500/502/503 en la ventana consultada, ni eventos de fallo/reinicio/suspensión seleccionados; sus métricas permanecieron vacías. Neon respondió al diagnóstico SQL de solo lectura.

Estas solicitudes se hicieron desde Node, sin forzar ni demostrar HTTP/2. La demora es compatible con varias hipótesis —arranque en frío, reactivación, proxy o red—, pero **no identifica ninguna como causa**. La documentación de Render describe suspensión y arranque en Free; eso es contexto, no evidencia causal del incidente. No se declaró resuelto el 503/HTTP/2 histórico.

Si reaparece: registrar hora UTC y zona local, UUID si existe, rutas normalizadas, liveness/readiness y estado de migraciones, incidencias del proceso y del proveedor, métricas/pool/memoria, y un HAR del navegador sin cookies, tokens, queries personales ni formularios. Comparar protocolos y recursos estáticos con contexto temporal; no cambiar protocolo, timeouts o pool basándose solo en una muestra satisfactoria. Si no llega una respuesta a la aplicación, puede no existir correlación backend: los reportes del cliente conservan ese límite.

## 11. Pruebas y evidencias

Pruebas específicas: **10/10 aprobadas**, incluyendo procesos hijos con arranque fallido, rechazo fatal y excepción no controlada; salud/cache/concurrencia, DB caída/timeouts/recuperación, migraciones incompatibles, permiso técnico, privacidad/correlación, consultas lentas/callback, alertas/deduplicación, respaldo ausente/vencido/corrupto/fallido, sonda y diagnóstico limitado del navegador. Evidencia dirigida en `test-results/operations-directed-final.log` y ejecución dentro de la suite general final.

El recorrido nuevo de Edge/Playwright aprobó autorización técnica, usuario normal sin acceso, evidencia sintética de respaldo vencido, actualización por teclado, seis anchos (320/360/390/430/768/1440) y claro/oscuro/Sistema. No necesitó desbloquear una sesión interactiva de Windows. Capturas en `test-results/operations/{light,dark}-{390,1440}.png`; nunca contienen personas reales. La emulación no certifica lectores de pantalla ni dispositivos físicos.

Suite general final: **278/278 aprobadas**, cero fallidas, omitidas o canceladas (`operations-full-final.log`). La primera ejecución tuvo 275/277 aprobadas y dos expectativas antiguas de navegación fallidas; se actualizaron para incorporar Estado del sistema, se aprobaron sus seis pruebas dirigidas y se repitió la suite completa. El caso adicional comprueba el proceso ante fallos fatales.

Navegador: **40/40 recorridos únicos aprobados** al consolidar la matriz y sus repeticiones reales. Primera pasada: 38 aprobados, Evangelismo detenido por captura WebGL y Análisis territorial por espera de estabilidad del clic. Evangelismo aprobó el recorrido completo al repetirlo, sin cambios funcionales. Análisis territorial se verificó con interacciones de teclado en cobertura y filtros, conservando las aserciones de datos, geometría, cámara, scroll e instancia; sus capturas son del viewport para evitar redimensionar todo el canvas. No se modificó Territorio para hacer pasar la prueba. **No se acreditó el clic físico en esas acciones durante esta sesión**; queda como limitación de verificación en ese entorno. Estado del sistema se repitió además con revocación real de la sesión sintética y validación del protocolo permitido.

Se conservan los fallos iniciales y los reintentos. La advertencia de node-postgres sobre consultas concurrentes de un cliente ya aparecía en el registro de 02.2; no se hizo un refactor de reglas de negocio para ocultarla. La matriz excluye únicamente tres wrappers históricos que duplican recorridos, como las etapas anteriores. La consolidación incluye el archivo concreto de evidencia final por recorrido.

Evidencias locales, ignoradas por Git: `operations-infrastructure.json`, `operations-operator.log`, `operations-operator-repeat.log`, `operations-secret-review.json`, `operations-performance.json`, `operations-browser.log`, `operations-directed-final.log`, `operations-full.log`, `operations-regression-browser/manifest.json` y auditorías npm. No contienen dumps ni valores secretos.

Cierre consolidado: `test-results/operations-final-summary.json` identifica la evidencia final de cada recorrido. Render se volvió a consultar al cierre: sigue Free/manual/Live en `b739fb5`; Neon conserva 21 migraciones. Comparación de hashes: 78 archivos previos fuera de las modificaciones autorizadas permanecen idénticos, incluidos exportador, selector y procedimientos originales de respaldo; `package.json`/lockfile no cambiaron en esta etapa. Índice Git vacío, sin commit/push. Se conservan los informes 02.1/02.2.

Comandos para repetir las comprobaciones principales, con PostgreSQL de pruebas aislado y Playwright configurado según README:

```text
npm test
node --env-file-if-exists=.env --test tests/operations.test.mjs
node --env-file-if-exists=.env tests/operations-browser.mjs
npm audit
npm audit --omit=dev
npm run check:secrets
```

El supervisor se ejecutó otra vez con su implementación final, sin sondeo externo: checksum/cabecera correctos, copia de unas 2,8 horas y restauración informada comprobada (`operations-operator-final.log`). No se generó otra copia ni se reejecutó una restauración publicada.

## 12. Costos, límites y pendientes

No se añadieron dependencias ni servicios; no se cambiaron planes. El muestreo usa recursos del proceso existente. Las consultas de salud y monitores de disponibilidad pueden mantener activo un compute y consumir cuotas, incluso sin cargo directo: **no se activó un keepalive o monitor externo periódico**. Los costos de retención externa, notificaciones, almacenamiento independiente o un plan siempre activo requieren evaluación y autorización futuras.

Render Free no ofrece persistencia del historial local. La proyección de respaldo está preparada y verificada en el equipo operador; **Render no puede leer ese archivo de Windows**. Un mecanismo autorizado de transporte/persistencia de evidencia saneada queda pendiente para mostrar respaldos actualizados desde la instancia publicada. Hasta configurarlo, esa instancia mostrará Sin información. No se incluyó ningún secreto del operador para resolverlo.

Otros límites: capacidad/retención real de Neon sin confirmar, métricas del proveedor vacías en la muestra, alertas externas sin canal activado, tarea periódica/independencia de copias/custodia aún pendientes, pruebas físicas de accesibilidad y diagnóstico definitivo 503/HTTP/2. Un resultado operativo local no acredita preparación para producción ni un SLA.

La vista administrativa necesita autenticar al usuario contra PostgreSQL. Si la base cae por completo, puede no ser posible abrirla: se utilizan los endpoints públicos mínimos, logs y sonda del operador; no se omite la autorización para facilitar el diagnóstico. La tarea Windows `HALO-Encrypted-Backup` se comprobó y no existe. También se revisó solo el catálogo del archivo de código local preexistente: 177 entradas, sin `.env`, directorios privados, bases ni respaldos identificados; no se extrajo, alteró ni incorporó a Git.

## 13. Publicación controlada

Antes de pedir publicación: revisar el diff conservado y dependencias, resultados finales, nuevo respaldo cifrado y recuperación compatible; identificar artefacto de retorno y responsables. La siguiente entrega incluye **022 y 023**, más SELECT de `schema_migrations` para el rol web mediante `grantRuntime`. Aplicarlos con el rol de migración, nunca convirtiendo al rol web en propietario. Revisar quién recibe la capacidad técnica según la política de perfiles existente.

Variables nuevas: `OPERATIONS_STATUS_FILE` (proyección saneada, opcional), `HEALTH_CACHE_MS` (15000 recomendado), `OPERATIONS_MEMORY_MB` (400 por defecto), `APP_REVISION` opcional; Render proporciona `RENDER_GIT_COMMIT`. No se requieren secretos de notificación. La configuración privada del operador y las claves de respaldo nunca se incluyen en el build.

Después de una publicación autorizada: comprobar liveness/readiness y metadatos de esquema con rol mínimo; login/revocación, autorización de Estado del sistema, correlación y descarga protegida; observar recursos y errores sin carga intensiva; verificar el alcance real del monitor desde fuera de la instancia. Probar entrega de notificaciones y continuidad de evidencia solo si se autorizan sus canales.

Rollback de aplicación no restaura PostgreSQL ni revierte automáticamente permisos agregados. Las migraciones son aditivas; revisar compatibilidad del artefacto de retorno y no restaurar toda la base como primera respuesta a un error de interfaz. No se ejecutó commit, push ni despliegue.
