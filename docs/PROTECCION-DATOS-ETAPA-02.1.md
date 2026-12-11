# HALO · Protección de datos · Etapa 02.1

Fecha: **4 de diciembre de 2026**, America/Buenos_Aires. Versión publicada observada: `b739fb5`, rama `codex/render-demo`. No se hizo commit, push ni despliegue. Se preservó el trabajo local previo con otra copia en `.local/recovery-2026-12-04T20-58-45.797Z`.

## 1. Infraestructura comprobada

| Componente | Evidencia actual y límites |
| --- | --- |
| Aplicación | Render, servicio `erp-mb-demo`, `srv-db7cjsaj9qps73bubb50`, Oregon, **Free**, una instancia Node, auto-deploy desactivado. URL: https://erp-mb-demo.onrender.com/. |
| Despliegue | `npm ci --omit=dev`, `npm run start:render`, health check `/health/ready`. Monolito Express/JavaScript; no React. |
| PostgreSQL publicado | **Neon**, conexión directa, PostgreSQL **18.7 (3190d2f)**. Tamaño consultado: **15.802.368 bytes**, 59 tablas públicas, 21 migraciones. No es una base Render Postgres. |
| Plan de Neon | La configuración histórica declara Free. **La contratación y ventana efectiva actuales no pudieron confirmarse**: la consola requiere iniciar sesión. No equiparar esa declaración con una capacidad de recuperación verificada. |
| Entorno de ensayo | PostgreSQL local **18.4**, loopback `127.0.0.1:55432`. El procedimiento crea una base vacía aleatoria y un rol temporal, ambos exclusivos del ensayo. |
| Clientes | `pg_dump`, `pg_restore` y `psql` oficiales **18.7**, obtenidos de EDB, proveedor enlazado por PostgreSQL. Instalación privada en `.local/pg-clients/bin`, sin dependencia npm nueva. |
| Archivos | No se encontró un sistema de adjuntos/subidas persistentes en los módulos inspeccionados. El logo institucional es `src/assets/manantial-logo.png`, recurso del código. No hay disco persistente configurado en Render. |
| Externos | Geoapify: cartografía/geocodificación; OSM: fallback; GitHub: código. Las coordenadas confirmadas y configuraciones institucionales se conservan en PostgreSQL. No se crearon servicios externos. |

Variables declaradas para despliegue: `NODE_VERSION`, `NODE_ENV`, `APP_ENV`, `APP_TIMEZONE`, `HOST`, identidad pública, `TRUST_PROXY`, `DB_SSL`, `MIGRATION_DATABASE_URL`, `RUNTIME_DB_PASSWORD`, `SESSION_SECRET`, `DEMO_BOOTSTRAP_SECRET`, `ALLOW_DEMO_SEED`; cartografía: `GEOAPIFY_MAPS_BROWSER_KEY`, `GEOAPIFY_MAP_STYLE`; geocodificación: `GEOAPIFY_API_KEY` y límite diario. Se revisaron nombres/configuración del código y conexión operativa; **no se exportaron ni se verificaron uno por uno los valores actuales de Render**. Los secretos no se incluyen en este documento ni en el dump como variables de entorno.

## 2. Capacidades reales de respaldo

Render Free usa almacenamiento efímero y puede suspenderse por inactividad. No se debe programar el respaldo dentro del proceso web ni conservar allí la única copia. Su rollback de aplicación está limitado a los dos despliegues anteriores; no restaura PostgreSQL. [Documentación actual de Render](https://render.com/docs/free).

Neon documenta para Free una ventana histórica máxima de **6 horas y 1 GB de cambios**; no equivale a siete días de copias. Los respaldos programados del proveedor requieren planes pagos. La ventana efectiva de esta cuenta sigue pendiente de confirmación. No se activaron snapshots ni funciones que puedan generar cargos. [Planes](https://neon.com/docs/introduction/plans), [estrategias de respaldo](https://neon.com/docs/postgres/backup-restore/backups).

El respaldo lógico ejecutado es independiente de esas funciones nativas. Una copia local no protege contra pérdida simultánea del equipo, del archivo y de su clave.

## 3. Inventario de información crítica

| Información | Almacenamiento recuperado |
| --- | --- |
| Personas y Ficha 360° | `people`, `person_events`; la ficha reúne también relaciones de los otros dominios. |
| Células, membresías e historia | `cells`, `cell_memberships`, `cell_events`, `cell_operations`, `cell_schedules`. |
| Reuniones y asistencia | `cell_meetings`, `meeting_attendance`, `meeting_events`, `attendance_states`; vistas derivadas incluidas en el esquema. |
| Seguimiento y contactos | `followup_*`, `office_contacts`, `office_contact_revisions`, `office_contact_claims`, `office_worker_settings`. |
| Nuevos e integración | `newcomers`, `newcomer_*`, `welcome_coffees`, `welcome_guests`. |
| Citas | `appointments`, `appointment_recipients`, `appointment_events`. |
| Usuarios y accesos | `users` con hashes Argon2, `roles`, `permissions`, `user_roles`, `role_permissions`, `user_permissions`. |
| Auditoría | `audit_events`, vista `identity_audit`, eventos funcionales de cada dominio y triggers de inmutabilidad. |
| Organización y departamentos | `ecclesiastical_*`, `organizational_*`, `departmental_activities`, participantes previstos y eventos. No existen turnos/asistencia departamental 1.3. |
| Territorio y Evangelismo | `territory_units`, `cell_territory`, `evangelism_*`, geografía de Personas/Células, `institutional_sites`, `geocoding_cache`, `geocoding_usage`. |
| Importación y migraciones | `import_batches`, `import_records`, `legacy_imports`, `schema_migrations`. |
| Sesiones | Se respalda su estructura, **se excluyen sus datos**: la recuperación exige volver a iniciar sesión. |
| Fuera de PostgreSQL | Código/recursos institucionales, variables/credenciales de proveedores, clave de cifrado y configuración del operador. Deben conservarse por separado. |

Las 59 tablas públicas quedan cubiertas, incluyendo tablas auxiliares. El dump no contiene roles globales del clúster ni sus contraseñas: el rol web se reconstruye con `grantRuntime` de la versión compatible. Tampoco respalda la cuenta de Neon/Render/Geoapify, sus facturas ni la cartografía del proveedor. Si se incorporan adjuntos, habrá que ampliar este inventario y respaldar el almacenamiento de objetos antes de considerar completa la recuperación.

## 4. Procedimiento de respaldo implementado

`scripts/backup.mjs` reutiliza `scripts/lib/protected-backup.mjs`. Ahora requiere identidad explícita del entorno, commit y clave; no genera un dump sin cifrar ni escoge implícitamente otra base por fallback.

1. Cargar configuración desde `BACKUP_CONFIG_FILE`, archivo privado con ACL restringida. Contiene `databaseUrl`, `keyFile`, `directory`, `pgDump`, `caFile`, `environment`, `appCommit` y, opcionalmente, `purpose` (`manual`, `daily`, `predeploy`). No pasar la URL en argumentos.
2. Usar TLS con validación de certificado y hostname para conexiones remotas. Los clientes libpq usan `verify-full` y un archivo público de raíces CA; Node verifica también el certificado. No se desactiva TLS para Neon.
3. Comprobar la versión mayor de servidor/cliente y las extensiones permitidas (`pgcrypto`, `pg_trgm`). Mantener clientes actualizados; una extensión nueva obliga a revisar compatibilidad.
4. Mantener una transacción `REPEATABLE READ READ ONLY`, exportar su snapshot y pasarlo a `pg_dump`. Obtener, en ese mismo snapshot, migraciones, cantidades y SHA-256 de filas canónicas por tabla, restricciones y triggers. Las consultas y el dump no hacen escrituras publicadas.
5. Generar `pg_dump --format=custom --schema=public --no-owner --no-acl`, sin datos de sesiones. Cifrar su stdout en streaming; **no existe un dump plano durante la generación**.
6. Publicar el archivo final y manifiesto solo tras éxito. El manifiesto externo registra fecha UTC, entorno, commit, versiones, tamaño, SHA-256, duración y estado. El inventario detallado queda dentro del contenido cifrado. Un `.partial` no es respaldo válido y se elimina ante error controlado.

Configuración privada preparada en `.local/backup-operator/backup.json`; no se debe imprimir ni subir. Ejecución desde la raíz, PowerShell:

```powershell
$env:BACKUP_CONFIG_FILE='.local/backup-operator/backup.json'
npm run db:backup
```

Para otro equipo, instalar clientes oficiales y preparar su configuración privada y archivo de confianza CA. `scripts/backup-key.mjs` crea una clave nueva únicamente si el archivo no existe; requiere `BACKUP_KEY_FILE` y no imprime su contenido. **No regenerar la clave existente** para recuperar una copia antigua. Conservar el identificador y la custodia de cada clave.

El operador actual usa una conexión administrativa ya existente, restringida a solo lectura durante el respaldo. No se crearon privilegios en Neon. Para operación sostenida se recomienda un rol de respaldo separado, con acceso de lectura suficiente, mediante un cambio autorizado posterior.

## 5. Restauración controlada implementada

`scripts/restore-check.mjs` utiliza configuración privada `RESTORE_CONFIG_FILE`: `file`, `keyFile`, `workDirectory`, `adminUrl`, `pgRestore`, `loginCredentialsFile`, `loginUsername`, `reportFile`.

```powershell
$env:RESTORE_CONFIG_FILE='.local/backup-operator/restore.json'
node scripts/restore-check.mjs
```

El comando **solo permite un administrador de loopback conectado a `/postgres`**, crea una base nueva `erp_restore_<aleatorio>` y nunca acepta una base de destino existente. Una URL remota se rechaza antes de abrir el respaldo.

Primero verifica SHA-256/tamaño, autentica AES-GCM, comprueba firma `PGDMP`, versión y migraciones con los helpers existentes de checksum, incluidas las parejas históricas auditadas de CRLF/LF. Descifra exclusivamente en un directorio privado. Ejecuta `pg_restore --list`, conserva el `public` vacío del destino y las extensiones previstas, y restaura el resto con `--single-transaction --exit-on-error --no-owner --no-acl`. No usa `--clean` sobre una base existente.

Después compara las 59 tablas, cantidades y hashes, migraciones, restricciones y triggers; busca registros huérfanos en todas las claves foráneas; aplica `grantRuntime` a un rol temporal sin privilegios de propietario y ejecuta HALO solo en loopback. Verifica readiness, acceso anónimo rechazado, contraseña incorrecta, credenciales recuperadas, consultas autorizadas de Personas/Células y revocación al salir. No utiliza navegador ni fixtures con datos personales reales.

La base, el rol, el archivo descifrado y el servidor HTTP se cierran/eliminan en `finally`. Una interrupción forzada o pérdida de energía puede impedirlo: inspeccionar el directorio privado y las bases `erp_restore_*` antes de repetir; comprobar que no haya un proceso activo y validar cada ruta/identificador antes de limpiar. No ejecutar archivos de respaldo de procedencia desconocida: restaurar un dump ejecuta SQL.

## 6. Evidencias de recuperación ejecutada

Respaldo publicado de origen, generado el **04/12/2026 a las 21:05:21 UTC (18:05:21 de Buenos Aires)**:

- Archivo privado: `backups/halo-demo-2026-12-04T21-05-21.719Z-530a4a18.halobak`.
- Tamaño: **617.756 bytes**. SHA-256: `0fd40f944a024f885978a53cbccc6ffd5e996eaddd4d18fe3d704ff09c1362a5`.
- Snapshot consistente del commit publicado `b739fb5`, 59 tablas y 21 migraciones.
- Restauración real verificada: **59 tablas con hashes coincidentes, 21 migraciones compatibles, 110 claves foráneas, 685 restricciones, 37 triggers y 1.093 filas de auditoría conservadas**. Sesiones excluidas deliberadamente.
- El rol temporal puede consultar Personas e insertar auditoría; no puede actualizarla ni borrarla. Autenticación y acceso efectivo funcionan sobre la recuperación.

Se detectaron dos particularidades verificadas: `institutional_sites_check` cambia únicamente su representación de agrupaciones `AND` entre Neon 18.7 y el servidor local 18.4. Para admitirlo se volvió a parsear el CHECK de origen en una tabla temporal del destino y se comparó la forma canónica; **no se borraron paréntesis ni se relajó la expresión**. `cells_coordinate_pair` ya estaba `NOT VALID` en origen; se conservó esa condición al comparar el esquema y después se validó satisfactoriamente **solo en la copia aislada**. La base publicada no fue alterada; revisar esa validación allí requiere una acción posterior autorizada.

Registros locales ignorados por Git: `test-results/protection-infrastructure.json`, `protection-backup.log`, `protection-restore.json`, `protection-restore-final.log`, `protection-tests.log`, `protection-tests-final.log`, `protection-legacy.json` y `protection-legacy-recovery.json`. No publicar estos archivos como datos de prueba. Los primeros intentos de restauración permitieron corregir el tratamiento de `public` y las comprobaciones de compatibilidad; el resultado final no se infiere de un archivo generado. La comprobación final `protection-cleanup.json` registra cero bases/roles temporales, cero archivos descifrados pendientes y cero JSON históricos planos en el directorio de respaldos.

## 7. Tiempos medidos y objetivos

| Operación | Medición / interpretación |
| --- | --- |
| Generación completa, inventario y cifrado | **112.867 ms**, aproximadamente 113 segundos. Incluye latencia de consultas a Neon. |
| Restauración verificada y smoke de HALO | **4.377 ms**, aproximadamente 4,4 segundos, en el equipo con PostgreSQL y clientes ya disponibles. La limpieza se ejecutó y comprobó aparte. |
| RPO propuesto | **24 horas**, todavía **no garantizado**: no hay respaldo diario activado ni vigilancia de antigüedad. |
| RTO propuesto | **2 horas**, todavía **no acreditado** para un incidente completo: falta ensayar pérdida de equipo/proveedor, recuperación de claves/configuración, provisión y conmutación. |

El volumen actual permite un ensayo rápido, pero este resultado no incluye detección, diagnóstico, aprovisionamiento ni indisponibilidad del proveedor. El primer respaldo no equivale a un SLA. El tiempo de instalación de clientes y los intentos de diagnóstico tampoco se incluyen artificialmente en la medición de la restauración final.

## 8. Seguridad y cifrado

Contenedor `HALOBK01`: cabecera de 8 bytes, nonce aleatorio de 12 bytes, AES-256-GCM con esa cabecera autenticada, payload cifrado (longitud e inventario JSON + dump custom) y tag final de 16 bytes. El SHA-256 externo detecta corrupción; la autenticación GCM impide aceptar un archivo modificado aunque cambien su manifiesto. Las claves tienen 32 bytes aleatorios.

Backups y configuración del operador: acceso Windows restringido al usuario actual y SYSTEM; ACL comprobadas. Clave separada en `%USERPROFILE%/.halo-backup-keys/`, fuera del repositorio y del directorio de respaldos. No está en Git, argumentos, logs, base ni informe. Las variables de conexión del proceso hijo son efímeras; un administrador del sistema sigue siendo una autoridad privilegiada.

Se encontraron **tres respaldos históricos JSON en texto plano**. Se cifraron como `*.legacy.aesgcm`, se verificó una recuperación byte por byte y solo entonces se retiraron los originales planos. El formato histórico `HALOJSON1` contiene cabecera de 9 bytes + nonce de 12 + ciphertext + tag de 16, con cabecera autenticada, utilizando la misma clave separada. Su manifiesto conserva SHA-256 de original/cifrado. Son archivos históricos, **no dumps pg_restore**. Con `BACKUP_CONFIG_FILE` privado, ejecutar `node scripts/recover-legacy-backup.mjs <archivo.legacy.aesgcm>` verifica ambos hashes y GCM, y recupera el JSON en `.local/backup-operator/legacy-recovery` con ACL restringida y sin sobrescribir archivos. Eliminar la copia plana tras su uso. El script privado de conversión se conserva en `.local/backup-operator/protect-legacy.mjs`; no volver a ejecutar sobre archivos ya cifrados.

Exclusiones ampliadas: `backups/`, `.local/`, `*.halobak`, sus manifiestos/parciales y `*.backup-key`. Los recursos HTTP solo sirven las rutas públicas previstas; no se expone `backups/` mediante el servidor. Las herramientas rechazan usar la raíz del proyecto u otras carpetas internas ajenas a `.local/` y `backups/` como directorios privados; esto evita descifrar accidentalmente bajo `src/`.

No se enviaron respaldos a terceros, GitHub ni servicios nuevos. Las copias temporales se eliminaron lógicamente. **No se puede garantizar borrado físico en SSD/WAL**; no se modificó el WAL de la instancia local ni se prometió sanitización forense. El estado de BitLocker no pudo consultarse sin derechos administrativos. Para ensayos futuros con datos reales, usar un equipo/volumen cifrado confirmado y planificar también su sanitización.

## 9. Automatización preparada, sin activar

`scripts/backup-daily.mjs` genera una copia diaria cifrada, impide dos ejecuciones simultáneas con un lock y calcula retención por calendario de Buenos Aires: últimas **siete fechas diarias** y representantes de las últimas **cuatro semanas**, conservando la unión. Las copias manuales/predeploy no se podan. Solo poda archivos propios completos con checksum correcto; un manifiesto corrupto interrumpe la poda.

La retención es **simulada por defecto**. `--prune` autoriza la poda de candidatos calculados tras generar una nueva copia completa. Antes de habilitarla, revisar la lista y preservar la copia previa al despliegue. Ante cierre abrupto, el lock no se elimina automáticamente: comprobar proceso/resultado antes de retirarlo manualmente.

```powershell
# Manual; configuración privada, sin secretos en argumentos.
node scripts/backup-daily.mjs .local/backup-operator/backup.json
# Registrar tarea solo después de revisar equipo, horario y custodia:
# powershell -File scripts/register-backup-task.ps1 -ConfigFile <archivo-privado>
```

El registro está preparado para las 03:00, usuario interactivo y privilegios limitados, ejecución pendiente al recuperar disponibilidad y sin concurrencia. **No se registró la tarea**. El equipo debe estar encendido, con sesión, red y acceso a la clave; esto no garantiza 24 horas. Falta decidir un operador/equipo disponible de forma sostenida, vigilar el código de salida y alertar si la copia válida más reciente supera 24 horas. El manifiesto permite esa comprobación, pero no hay servicio de alertas activado.

El almacenamiento independiente cifrado y una copia de custodia de la clave quedan **pendientes de elección y autorización**. No se configuró S3, Drive, GitHub Actions ni almacenamiento pago.

## 10. Costos potenciales

No se contrató ni activó ningún servicio pago. Las herramientas son locales. Debe presupuestarse espacio para la retención, tiempo del equipo y eventual almacenamiento independiente. Los dumps consumen cómputo y transferencia del plan Neon existente; verificar sus cuotas reales antes de automatizar. Las funciones nativas de snapshots, mayor retención/PITR o un ejecutor siempre disponible pueden tener cargos. No se asume una ampliación gratuita ni se activa facturación.

## 11. Procedimiento ante incidentes

| Incidente | Primera respuesta y recuperación proporcional |
| --- | --- |
| Eliminación accidental | Detener la operación afectada, preservar evidencia y auditar el alcance. Restaurar a una base aislada, comparar UUID/relaciones y preparar recuperación específica autorizada. No insertar filas sin respetar reglas/historia. |
| Corrupción de datos | Aislar escrituras, identificar último punto sano, verificar respaldo y ensayar recuperación. Restauración completa solo si el daño lo justifica; conservar evidencia del estado dañado. |
| Migración fallida | Revisar transacción, `schema_migrations`, checksum y compatibilidad. No editar migraciones aplicadas ni borrar su registro. Rollback de código únicamente si es compatible con el esquema; cambio correctivo o restauración requieren decisión explícita. |
| Despliegue defectuoso | Volver a aplicación compatible `b739fb5`/artefacto previo, verificar salud y acceso. No restaurar la base por un error visual o de recursos. El rollback antiguo también devuelve el lockfile anterior al parche de seguridad local. |
| Pérdida de acceso a PostgreSQL | Revisar cuenta, red/TLS y estado del proveedor. Recuperar credenciales por el canal autorizado; no cambiar passwords ni restaurar encima de la base existente como diagnóstico. |
| Caída del proveedor | Consultar estado, conservar RPO observado; preparar otro destino compatible desde copia/clave independientes. No crear un proveedor o transferir datos sin autorización. |
| Pérdida de archivos | Recuperar recursos versionados desde el commit compatible. Si aparecen adjuntos futuros, usar su copia independiente; el dump no los recreará. |
| Credenciales comprometidas | Contener acceso, preservar auditoría, revocar sesiones y rotar los secretos afectados mediante un procedimiento autorizado. Si se expone la clave de respaldo, considerar expuestas sus copias; cambiarla no protege retroactivamente las antiguas. |

En todo incidente registrar hora local/UTC, responsable, alcance, último respaldo verificable y decisiones. Distinguir rollback de aplicación, recuperación selectiva y recuperación completa. No reemplazar toda la base como primera respuesta.

Una recuperación completa del servicio remoto es una operación posterior distinta al ensayo: autorizar y preparar un destino nuevo compatible, recuperar clave/configuración por su canal privado, restaurar y validar allí con clientes oficiales, reconstruir el rol web/grants y comprobar HALO antes de conmutar la conexión de Render. Mantener la base anterior aislada como evidencia y posibilidad de retorno. No usar `restore-check` para eludir sus guardas de loopback ni cambiar la URL publicada sin autorización. No se ensayó esa provisión/conmutación en esta etapa.

## 12. Pruebas y estado de implementación

| Elemento | Diseñado | Implementado | Ejecutado y verificado |
| --- | --- | --- | --- |
| Dump consistente, cifrado, manifiesto y checksum | Sí | Sí | Sí, base publicada en solo lectura. |
| Restauración aislada y aplicación restringida | Sí | Sí | Sí, copia real; identidad, datos, relaciones, auditoría y permisos. |
| Corrupción, clave incorrecta, error de conexión y migración incompatible | Sí | Sí | Sí, pruebas con datos exclusivamente sintéticos. |
| Retención 7 diarias / 4 semanales | Sí | Sí | Calendario, simulación, poda y protección de manuales comprobados en datos sintéticos. |
| Tarea diaria | Sí | Script de registro | No registrada ni ejecución diaria sostenida. |
| Copia independiente/custodia de claves | Propuesta | No | Pendiente de destino autorizado. |
| Recuperación histórica nativa de Neon | Documentada según proveedor | No cambiada | Cuenta/ventana efectiva sin confirmar. |
| Recuperación completa dentro de RPO/RTO | Objetivos definidos | Parcial | No acreditada como servicio operativo. |

Resultados finales: **10 pruebas dirigidas de respaldo/recuperación aprobadas y 10 pruebas existentes de seguridad aprobadas; 0 fallidas, canceladas u omitidas**. La primera ejecución conjunta aprobó 19/19; tras agregar la prueba de poda en disco se repitió la batería de respaldo, 10/10. No se suman ambas ejecuciones como pruebas distintas. Sintaxis, UTF-8, exclusiones y secretos se verifican adicionalmente.

La batería completa de la Etapa 01 permanece como evidencia anterior (244 pruebas y 38 recorridos). No se repitió completa en esta etapa: no hay cambios de negocio, permisos o endpoints. Se añadieron y ejecutaron comprobaciones administrativas dirigidas; ningún dato personal real se incorporó a fixtures o pruebas de navegador.

## 13. Limitaciones, bloqueos y recomendaciones

Prioridades pendientes: confirmar plan/ventana Neon y variables efectivas de Render; activar un operador diario con vigilancia; autorizar una copia independiente y custodia separada recuperable de claves/configuración; confirmar cifrado de disco para futuros ensayos; ensayar pérdida real de host/proveedor y medir RTO completo. La eliminación lógica de bases/archivos no acredita borrado físico de datos en el medio.

El script cubre el esquema público y las extensiones actuales, sin roles de clúster, adjuntos inexistentes ni servicios externos. El inventario de filas se calcula en memoria por tabla: adecuado para este volumen, debe reevaluarse si crece significativamente. No sustituye un respaldo físico/WAL/PITR para un RPO menor a un día. El 503/HTTP/2 histórico sigue pendiente de diagnóstico; un respaldo no lo soluciona.

## 14. Preparación para la próxima publicación

1. Confirmar commit Live y salud actuales; conservar artefacto/commit de recuperación `b739fb5` y revisar que siga disponible en Render.
2. Revisar el diff y versiones locales, mantener credenciales, confirmar `ALLOW_DEMO_SEED` efectivo y evitar seeds/reset durante una actualización. Revisar los secretos necesarios por su canal privado.
3. Generar **un respaldo predeploy nuevo** con `purpose: predeploy`, commit de origen real y configuración privada. La copia del 04/12 pierde actualidad con nuevas escrituras; no reutilizarla indefinidamente como protección de una publicación futura.
4. Comprobar SHA/GCM y ejecutar `restore-check` sobre ese archivo. Exigir resultado de aplicación y limpieza correctos. Comparar otra vez las 21 migraciones y cualquier cambio posterior.
5. Definir rollback de aplicación compatible y responsable. No hay migración nueva en esta etapa ni en el selector universal; no se modificó la base publicada.
6. Solo con autorización posterior: commit, push y despliegue controlado. Después verificar recursos, readiness/liveness, autenticación, permisos y navegación; observar errores/recursos y el incidente histórico.

**Resultado de la etapa:** existe un respaldo cifrado verificable y una restauración aislada comprobada. El procedimiento está preparado localmente, con automatización y custodia independiente todavía pendientes. Esto habilita revisar una entrega controlada de la demo; **no acredita preparación para producción ni garantiza RPO 24 h / RTO 2 h**.
