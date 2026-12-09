# Documentación para desarrolladores

Guía técnica del proyecto EarthRise. La portada para usuarios, capturas principales y acceso rápido están en [`README.md`](./README.md).

## Index

- [Resumen técnico](#resumen-tecnico)
- [Tecnologías](#tecnologias)
- [Preparar el entorno](#preparar-el-entorno)
- [Arquitectura](#arquitectura)
- [Estructura del repositorio](#estructura-del-repositorio)
- [Flujo de una solicitud de interfaz](#flujo-de-una-solicitud-de-interfaz)
- [Base de datos](#base-de-datos)
- [Libros semilla y recursos](#libros-semilla-y-recursos)
- [Narración de voz](#narracion-de-voz)
- [Respaldos y datos locales](#respaldos-y-datos-locales)
- [Construcción de binarios](#construccion-de-binarios)
- [Capturas y recursos visuales](#capturas-y-recursos-visuales)
- [Verificación local](#verificacion-local)
- [Licencias](#licencias)

## Resumen técnico

EarthRise es una aplicación de escritorio local. Electron ejecuta la interfaz dentro de Chromium y mantiene las operaciones privilegiadas en el proceso principal de Node.js. El contenido educativo y las preferencias de la instalación se guardan en SQLite; imágenes, portadas y archivos añadidos desde la administración se guardan como recursos en el equipo.

El proyecto utiliza JavaScript CommonJS, HTML, CSS y plantillas Nunjucks. No depende de un servidor web remoto para iniciar la aplicación.

## Tecnologías

| Tecnología | Uso |
| --- | --- |
| Electron 33 | Ventana de escritorio, ciclo de vida, diálogos nativos e IPC |
| Node.js | Proceso principal, controladores, acceso a archivos y procesos auxiliares |
| Chromium | Renderizado de la interfaz |
| Nunjucks | Renderizado de plantillas HTML con escape automático |
| SQLite + `better-sqlite3` | Persistencia local, consultas síncronas y transacciones |
| `electron-builder` | Paquetes AppImage, NSIS y DMG |
| `sherpa-onnx-node` | Inferencia local de las voces neuronales Piper |
| eSpeak NG | Motor alternativo local de síntesis de voz |
| Lucide | Iconografía de la interfaz |

Las versiones instaladas y los comandos disponibles están definidos en [`package.json`](./package.json) y fijados para instalaciones reproducibles mediante [`package-lock.json`](./package-lock.json).

## Preparar el entorno

1. Instala una versión de Node.js compatible con la versión de Electron del proyecto y npm.
2. Clona el repositorio y entra al directorio del proyecto.
3. Instala dependencias:

   ```bash
   npm install
   ```

4. Inicia la aplicación:

   ```bash
   npm start
   ```

`npm install` ejecuta `postinstall`, que reconstruye `better-sqlite3` contra la versión de Electron instalada.

### Comandos disponibles

| Comando | Función |
| --- | --- |
| `npm start` | Ejecuta Electron |
| `npm run dev` | Ejecuta Electron con `electronmon` para desarrollo |
| `npm run postinstall` | Reconstruye `better-sqlite3` para Electron |
| `npm run build:linux` | Empaqueta como AppImage |
| `npm run build:windows` | Empaqueta como instalador NSIS |
| `npm run build:mac` | Empaqueta como DMG |

No hay actualmente scripts de prueba o lint definidos en `package.json`.

### Variables de entorno

| Variable | Valores / uso |
| --- | --- |
| `EARTHRISE_DATABASE_PATH` | Ruta opcional que reemplaza la ruta predeterminada de SQLite |
| `EARTHRISE_VOICE_ENGINE` | Selecciona `neural` (predeterminado) o `legacy` para narración |

Ejemplo en Linux/macOS:

```bash
EARTHRISE_DATABASE_PATH=/ruta/a/earthrise.db npm start
```

En Windows, define la variable desde PowerShell antes de ejecutar `npm start`, o configura el entorno desde tu terminal/IDE.

## Arquitectura

La aplicación separa la interfaz y el acceso al sistema mediante los procesos de Electron:

```text
Interfaz (Chromium)
  ├─ vistas Nunjucks / HTML + CSS + JavaScript
  └─ window.api expuesta por preload.js
            │ ipcRenderer.invoke(...)
            ▼
Proceso principal (main.js)
  ├─ handlers IPC y plantillas permitidas
  ├─ controllers/* ── diálogo, archivos, validación de flujo
  ├─ models/* ─────── consultas y transacciones
  ├─ database/ ────── SQLite + esquema + semillas
  └─ services/speech ── síntesis de voz local
```

### Proceso principal y seguridad de la ventana

[`main.js`](./main.js) crea la ventana, registra controladores y handlers IPC, verifica las plantillas permitidas y renderiza Nunjucks con escape automático. La ventana se configura con `contextIsolation: true` y `nodeIntegration: false`; la interfaz no recibe acceso directo a `require` ni a las APIs completas de Node.js.

[`preload.js`](./preload.js) usa `contextBridge` para exponer una API limitada (`window.api`) con operaciones concretas para usuario, configuración, respaldos, catálogo, renderizado de plantillas y voz. La interfaz debe llamar las funciones de esa API en vez de acceder a `ipcRenderer` o a la base de datos directamente.

Los controladores registrados en `main.js` reciben operaciones IPC y las coordinan con modelos o servicios. Los modelos concentran consultas y persistencia. Los controladores también gestionan operaciones que requieren interacción nativa, como elegir un archivo o confirmar una acción.

### Vistas y navegación

- [`views/`](./views/) contiene las plantillas Nunjucks/HTML y los estilos de cada pantalla.
- [`views/spa.js`](./views/spa.js) y las plantillas del shell implementan la navegación de la interfaz.
- Las pantallas incluyen biblioteca, detalle/lectura de libros, proyección, actividades y administración.
- Las imágenes, iconos, fuentes y modelos de voz se mantienen en [`assets/`](./assets/).

Para añadir una operación de interfaz de extremo a extremo, sigue el patrón existente: define la función acotada en `preload.js`, registra su handler `ipcMain.handle` en un controlador y conecta la llamada desde el código de la vista. Mantén la validación en el proceso principal/modelo: la entrada del renderer no debe considerarse confiable.

## Estructura del repositorio

| Ruta | Responsabilidad |
| --- | --- |
| [`main.js`](./main.js) | Entrada de Electron, creación de ventana, plantillas, servicios y ciclo de vida |
| [`preload.js`](./preload.js) | API segura y explícita entre renderer y proceso principal |
| [`controllers/`](./controllers/) | Handlers IPC y coordinación de operaciones |
| [`models/`](./models/) | Consultas SQL y reglas de persistencia |
| [`database/database.sql`](./database/database.sql) | Esquema SQLite, valores iniciales, claves e índices |
| [`database/connection.js`](./database/connection.js) | Conexión singleton, pragmas, compatibilidad de esquema y semillas |
| [`database/seeds/`](./database/seeds/) | Manifiestos JSON de libros de ejemplo |
| [`assets/stories/`](./assets/stories/) | Portadas e imágenes de páginas de las semillas |
| [`services/speech/`](./services/speech/) | Normalización de texto y control de narración neuronal |
| [`assets/voices/`](./assets/voices/) | Modelos Piper y datos de pronunciación eSpeak NG |
| [`assets/screenshots/`](./assets/screenshots/) | Capturas utilizadas en README y documentación |
| [`dist/`](./dist/) | Salida de electron-builder; está excluida del control de versiones |

## Flujo de una solicitud de interfaz

Ejemplo: cargar el catálogo de libros.

1. El código de la interfaz solicita `window.api.catalog.list()`.
2. La función expuesta en `preload.js` invoca el canal `catalog:list`.
3. El handler registrado por `controllers/catalogController.js` consulta `models/catalogModel.js`.
4. El modelo ejecuta consultas preparadas sobre la conexión de `database/connection.js`.
5. El controlador devuelve una respuesta con forma de éxito/error y la interfaz actualiza la vista.

Las operaciones que modifican varias tablas usan transacciones para mantener los datos consistentes. La interfaz debe mostrar explícitamente los errores recibidos; no ocultes fallos con valores vacíos que parezcan respuestas válidas.

## Base de datos

### Tecnología, conexión y ubicación

La persistencia usa SQLite mediante `better-sqlite3`. [`database/connection.js`](./database/connection.js) crea una conexión compartida y:

1. Elige la ruta personalizada indicada por `EARTHRISE_DATABASE_PATH`, si existe.
2. Si no, usa `app.getPath('userData')/db.db` cuando la aplicación está empaquetada; en desarrollo, usa `db.db` en la raíz.
3. Activa `foreign_keys` y el modo de journal WAL.
4. Ejecuta el esquema de [`database/database.sql`](./database/database.sql).
5. Añade con `ALTER TABLE` algunas columnas conocidas que falten en bases anteriores.
6. Ejecuta la carga de semillas mediante [`database/seedBooks.js`](./database/seedBooks.js).

El cambio de columnas es una migración de compatibilidad pequeña, no un sistema general versionado de migraciones. Si el esquema requiere cambios estructurales, actualiza el SQL y define cómo migrar las instalaciones existentes, sin confiar solo en una base nueva.

El archivo de desarrollo `db.db` no debe incluirse en commits. Mientras SQLite esté abierto puede mantener `db.db-wal` y `db.db-shm`; no los elimines ni los copies de forma aislada. Para inspección, cierra la aplicación o usa herramientas SQLite de forma consistente. `EARTHRISE_DATABASE_PATH` permite usar una copia independiente de los datos.

### Entidades y relaciones

![Diagrama entidad-relación de EarthRise](./database/diagram.jpg)

La imagen se guarda en [`database/diagram.jpg`](./database/diagram.jpg); el esquema SQL es la fuente de verdad. `sqlite_sequence`, si aparece en herramientas SQLite, es una tabla interna para los identificadores autoincrementales y no una entidad de la aplicación.

| Grupo | Tablas | Uso |
| --- | --- | --- |
| Configuración | `configuracion` | Pares clave/valor de la instalación |
| Organización escolar | `usuario`, `grado`, `grupo`, `maestro_grupo` | Perfiles, grados y asignaciones de maestros a grupos |
| Biblioteca | `libro`, `categoria`, `libro_grado`, `libro_seed`, `pagina_libro` | Metadatos de libros, grados, origen de semilla y páginas |
| Actividades | `actividad`, `pregunta`, `opcion` | Instrucciones, contenido interactivo, preguntas y respuestas |
| Uso y auditoría | `sesion_lectura`, `aplicacion_actividad`, `bitacora` | Sesiones de lectura, actividades presentadas y acciones registradas |

Relaciones centrales:

- `usuario` pertenece a un `grado`; un `grupo` también pertenece a un grado.
- `maestro_grupo` enlaza maestros con grupos (muchos-a-muchos).
- `libro_grado` enlaza libros con grados (muchos-a-muchos); la categoría de un libro es opcional.
- Un libro contiene páginas y actividades. Las actividades pueden tener preguntas, y las preguntas pueden tener opciones/respuestas.
- Una `sesion_lectura` enlaza usuario, libro y grupo; `aplicacion_actividad` relaciona una actividad con una sesión.
- `bitacora.entidad` e `id_entidad` son una referencia descriptiva/polimórfica, no una clave foránea formal hacia todas las tablas.
- `actividad.contenido` guarda JSON serializado como texto para algunos tipos de actividad, en lugar de normalizar cada elemento en tablas.

El esquema define índices únicos para nombres de categorías/grados, asignaciones únicas, orden de páginas/preguntas por padre y clave de semilla. Hay borrado en cascada explícito para páginas y `libro_seed` cuando se borra un libro, preguntas cuando se borra una actividad y opciones cuando se borra una pregunta. No todas las relaciones tienen cascada. Libros y actividades también admiten borrado lógico con `fecha_eliminacion`.

### Regenerar el diagrama

1. Abre `db.db` con una herramienta de SQLite que incluya diagramas ER, por ejemplo DBeaver; o crea una base temporal ejecutando `database/database.sql`.
2. Genera el diagrama desde las claves foráneas y contrástalo con `database/database.sql`.
3. Excluye `sqlite_sequence`.
4. Exporta una imagen legible y actualiza `database/diagram.jpg`.

Mantén la imagen acorde al esquema SQL. No uses la imagen como sustituto de las restricciones definidas en el archivo SQL.

## Libros semilla y recursos

Cada `database/seeds/*.json` declara metadatos, categoría, grado, portada, páginas y actividades de un libro. Las imágenes se guardan en `assets/stories/<key>/`; `key` debe mantenerse consistente con la carpeta que contiene los recursos.

Para añadir un libro de demostración:

1. Añade un manifiesto JSON siguiendo la estructura de otro libro.
2. Usa una clave `key` única, una categoría y un grado que existan en `database/database.sql`.
3. Coloca portada e imágenes de páginas en `assets/stories/<key>/`.
4. Si el libro contiene actividades, define su formato y tipo en el JSON.
5. Arranca EarthRise y confirma que cargó páginas, recursos y actividades.

`libro_seed.seed_key` asocia el manifiesto con el libro importado. La carga inicial de cada libro se ejecuta una vez, pero las actividades declaradas se vuelven a sembrar en arranques posteriores: la implementación elimina las actividades existentes con los mismos títulos antes de insertar las del manifiesto. Por tanto, editar directamente en la app una actividad sembrada puede no ser permanente; para cambiar el contenido canónico, actualiza el JSON. Evita reutilizar títulos de actividad de forma ambigua.

Los archivos que el usuario elige desde la administración se copian al directorio de datos de usuario de Electron (`catalog-assets`) y la base almacena sus rutas locales. No se guardan esos archivos dentro de `assets/stories/`.

## Narración de voz

La narración del lector funciona localmente:

- El motor predeterminado es `neural`; usa `sherpa-onnx-node` y los modelos Piper almacenados en `assets/voices/`.
- El motor `legacy` utiliza las alternativas locales disponibles (voz del sistema o eSpeak NG).
- `EARTHRISE_VOICE_ENGINE=legacy` permite seleccionar el motor alternativo para depuración o equipos donde el modelo neuronal no esté disponible.
- Los modelos de voz se desempaquetan fuera de `app.asar` mediante la configuración `asarUnpack` de electron-builder. No se descargan durante la ejecución.

La procedencia y licencias de las voces y datos fonéticos están descritas en [`assets/voices/README.md`](./assets/voices/README.md). Esos avisos son independientes de la licencia de los materiales educativos.

## Respaldos y datos locales

El controlador de respaldos coordina selección de archivos, recursos asociados e importación/exportación. [`models/backupModel.js`](./models/backupModel.js) lee y reemplaza la biblioteca en una transacción. Antes de probar una importación destructiva, conserva una copia del respaldo y prueba en datos aislados.

El restablecimiento de fábrica elimina la base de datos activa y recursos locales asociados, reinicia la aplicación y vuelve a cargar el contenido de muestra. Confirma la ruta activa antes de operar sobre una base de desarrollo.

## Construcción de binarios

Instala dependencias y compila en el sistema de destino:

```bash
npm install
npm run build:linux
```

Los formatos definidos son:

| Plataforma | Comando | Salida |
| --- | --- | --- |
| Linux | `npm run build:linux` | AppImage |
| Windows | `npm run build:windows` | Instalador NSIS `.exe` |
| macOS | `npm run build:mac` | Imagen `.dmg` |

Los archivos se generan en `dist/`. Lo más fiable es compilar en el sistema operativo correspondiente. Desde Linux, electron-builder requiere Wine para generar el instalador NSIS de Windows; la creación de DMG para macOS debe realizarse en macOS. El proyecto no configura firma de código, por lo que los binarios no se firman.

`better-sqlite3` es un módulo nativo y debe coincidir con la plataforma y versión de Electron. Si un intento de empaquetado para otra plataforma reemplaza el binario local y `npm start` falla con `invalid ELF header` (Linux) o un error equivalente, ejecuta:

```bash
npm run postinstall
```

Esto reconstruye el módulo nativo para el Electron instalado localmente.

## Capturas y recursos visuales

Los seis archivos fuente están en [`assets/screenshots/`](./assets/screenshots/). El [README](./README.md#capturas) muestra la galería completa:

| Archivo | Pantalla |
| --- | --- |
| `library-home.png` | Biblioteca escolar y filtros |
| `book-details.png` | Detalle del libro y actividades |
| `reading-projection.png` | Lectura proyectada |
| `activity-view.png` | Preguntas y guía del maestro |
| `book-management.png` | Administración de libros |
| `activity-editor.png` | Editor de actividades |

Al añadir capturas nuevas, usa nombres descriptivos en minúsculas con guiones, evita nombres temporales y actualiza la galería para mantener las imágenes fáciles de encontrar.

## Verificación local

No existe una suite automatizada declarada actualmente. Como mínimo, para cambios funcionales:

1. Ejecuta `npm start` y verifica la ruta afectada.
2. Comprueba operaciones de lectura/escritura y estados de error cuando el cambio afecte modelos o IPC.
3. Para cambios de base, prueba en una copia de la base y valida claves foráneas y compatibilidad con datos existentes.
4. Ejecuta `git diff --check` antes de enviar cambios.

No uses la base de datos de producción o con datos importantes para probar importaciones, reset o migraciones destructivas.

## Licencias

El aviso [`LICENSE.md`](./LICENSE.md) aplica a materiales educativos originales cuyos derechos pertenecen a la Universidad Tecnológica de Durango, bajo **Creative Commons Atribución-NoComercial 4.0 Internacional (CC BY-NC 4.0)**. No concede derechos sobre código fuente, dependencias, marcas o recursos de terceros; revisa las licencias y atribuciones de cada componente.

**Nota para mantenedores:** en el momento de redactar esta documentación, `package.json` declara `"license": "MIT"`, mientras que `LICENSE.md` describe únicamente una licencia de contenidos educativos y excluye explícitamente el código. Aclara y alinea la licencia del código y los metadatos del paquete antes de publicar o redistribuir; no asumas que `LICENSE.md` resuelve los derechos del código.
