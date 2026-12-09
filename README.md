# EarthRise

EarthRise es una aplicación de escritorio educativa construida con Electron. Incluye una biblioteca local de libros, actividades de lectura, perfiles de maestros y datos persistidos en SQLite.

## Requisitos

- Node.js y npm
- Dependencias instaladas con `npm install`

Iniciar la aplicación en desarrollo:

```bash
npm start
```

## Capturas de pantalla

Las imágenes se muestran aquí en una galería de dos columnas. Haz clic en cualquier captura para abrirla en tamaño completo. Los archivos originales están en [`assets/screenshots/`](./assets/screenshots/).

| Biblioteca escolar | Detalle del libro |
| --- | --- |
| [![Biblioteca escolar con libros y filtros](./assets/screenshots/library-home.png)](./assets/screenshots/library-home.png) | [![Detalle de un libro con opciones de lectura y actividades](./assets/screenshots/book-details.png)](./assets/screenshots/book-details.png) |

| Lectura en modo proyección | Vista de una actividad |
| --- | --- |
| [![Página de lectura en modo proyección](./assets/screenshots/reading-projection.png)](./assets/screenshots/reading-projection.png) | [![Actividad de comprensión con preguntas y guía para el maestro](./assets/screenshots/activity-view.png)](./assets/screenshots/activity-view.png) |

| Administración de libros | Editor de actividades |
| --- | --- |
| [![Tabla para administrar libros publicados y borradores](./assets/screenshots/book-management.png)](./assets/screenshots/book-management.png) | [![Formulario de edición de actividad y preguntas](./assets/screenshots/activity-editor.png)](./assets/screenshots/activity-editor.png) |

## Construir binarios de escritorio

Instala las dependencias antes de empaquetar:

```bash
npm install
```

Ejecuta el comando correspondiente en la plataforma de destino:

| Sistema | Comando | Formato |
| --- | --- | --- |
| Linux | `npm run build:linux` | AppImage |
| Windows | `npm run build:windows` | Instalador NSIS (`.exe`) |
| macOS | `npm run build:mac` | Imagen de disco (`.dmg`) |

Los instaladores se guardan en `dist/`. Para obtener resultados fiables, construye cada versión en su sistema operativo nativo. Crear el instalador NSIS de Windows desde Linux requiere Wine; generar el DMG de macOS debe hacerse en macOS. Los binarios no se firman porque este repositorio no configura certificados de firma.

electron-builder recompila módulos nativos para Electron durante la instalación. Si después de empaquetar para otro sistema vuelves a ejecutar EarthRise en tu sistema actual y aparece `invalid ELF header` (o un error equivalente de formato), reconstruye `better-sqlite3` para el Electron local:

```bash
npm run postinstall
```

## Licencia de materiales educativos

Los materiales educativos originales cuyos derechos pertenecen a la Universidad Tecnológica de Durango están licenciados bajo **Creative Commons Atribución-NoComercial 4.0 Internacional (CC BY-NC 4.0)**. El aviso de licencia está en [`LICENSE-CONTENIDO.md`](./LICENSE-CONTENIDO.md), en la raíz del repositorio, y enlaza al texto legal oficial. No cubre el código fuente ni obras o recursos de terceros; revisa sus atribuciones y condiciones por separado.

## Base de datos

### Tecnología y conexión

La aplicación utiliza SQLite mediante [`better-sqlite3`](https://github.com/WiseLibs/better-sqlite3). La conexión se crea una sola vez en [`database/connection.js`](./database/connection.js) y se comparte como singleton. [`models/baseModel.js`](./models/baseModel.js) la expone a los modelos que heredan de `BaseModel` (`userModel`, `settingsModel` y `backupModel`); [`models/catalogModel.js`](./models/catalogModel.js) importa la misma conexión directamente. Esos módulos ejecutan consultas preparadas y, cuando se necesita, transacciones. Los controladores coordinan la interfaz y las operaciones; los modelos concentran el acceso SQL.

Al iniciar la app, la conexión:

1. Abre o crea el archivo de base de datos.
2. Activa las claves foráneas (`foreign_keys = ON`) y el registro en modo WAL (`journal_mode = WAL`).
3. Ejecuta [`database/database.sql`](./database/database.sql), que crea las tablas e inserta valores iniciales cuando faltan.
4. Agrega ciertas columnas que faltan en instalaciones existentes, como parte de una migración compatible.
5. Ejecuta [`database/seedBooks.js`](./database/seedBooks.js) dentro de una transacción para cargar los libros y actividades iniciales.

El archivo se ubica así:

| Contexto | Ubicación |
| --- | --- |
| Desarrollo | `db.db` en la raíz del repositorio |
| Aplicación empaquetada | `app.getPath('userData')/db.db`, dentro de los datos de usuario de Electron |
| Ruta personalizada | La ruta definida en `EARTHRISE_DATABASE_PATH` |

SQLite puede crear archivos auxiliares `db.db-wal` y `db.db-shm` mientras trabaja. No se deben borrar ni copiar por separado mientras la aplicación esté abierta. Para hacer una copia manual consistente, cierra EarthRise primero o usa el flujo de exportación/importación de respaldos de la aplicación.

### Diagrama entidad-relación

![Diagrama entidad-relación de la base de datos EarthRise](./database/diagram.jpg)

El diagrama visual incluye `sqlite_sequence`, una tabla interna que SQLite crea para mantener los identificadores autoincrementales; no es una entidad propia de la aplicación. La definición autoritativa del esquema y las claves foráneas está en [`database/database.sql`](./database/database.sql).

Para reconstruir o actualizar el diagrama:

1. Inicia EarthRise con `npm start` para crear o actualizar `db.db` desde `database/database.sql`.
2. Abre `db.db` como una conexión SQLite en una herramienta con diagramas ER, por ejemplo DBeaver, e inspecciona el diagrama de las tablas.
3. Contrasta las tablas, claves foráneas e índices únicos con `database/database.sql`; no incluyas `sqlite_sequence`, que SQLite administra internamente.
4. Exporta el diagrama como JPG y reemplaza `database/diagram.jpg`. Mantén este archivo de imagen y esta referencia sincronizados con el esquema.

Si no tienes una base local inicializada, puedes usar `database/database.sql` como fuente para crear una base SQLite temporal e importarla en la herramienta de diagramación.

### Qué representa cada grupo de tablas

- **Perfiles y organización:** `usuario` contiene maestros y usuarios internos del sistema (`es_sistema = 1`); `grado` organiza perfiles y grupos. `grupo` identifica un grupo dentro de un grado y ciclo escolar. `maestro_grupo` resuelve la relación muchos-a-muchos entre maestros y grupos.
- **Biblioteca:** `libro` contiene los metadatos y el estado de publicación. La categoría es opcional; el usuario propietario es obligatorio. `pagina_libro` guarda las páginas de libros manuales en orden. `libro_grado` permite recomendar un libro para varios grados y guardar varios libros por grado. `libro_seed` vincula un libro importado con la clave estable de su archivo JSON.
- **Actividades:** un libro puede tener varias filas en `actividad`. El campo `tipo` distingue conversación, predicción, memorama, vocabulario, orden de historia y otros formatos. `contenido` guarda como JSON los elementos propios de formatos interactivos; las actividades basadas en preguntas usan `pregunta` y `opcion`.
- **Respuestas de apoyo:** cada `pregunta` puede tener varias filas en `opcion`. En las actividades de conversación, la respuesta guía se guarda como una opción con `es_correcta = 0`; no representa una opción de examen calificada. Las opciones correctas de otros flujos pueden marcarse con `es_correcta = 1`.
- **Registro de uso:** `sesion_lectura` relaciona al maestro, un libro y un grupo durante una lectura. `aplicacion_actividad` indica qué actividad se mostró en una sesión y cuándo terminó. `bitacora` guarda acciones asociadas a un usuario y una entidad.
- **Configuración:** `configuracion` guarda valores de la escuela, por ejemplo `nombre_escuela` y `frase_escuela`.

### Relaciones, integridad y borrado

- Un libro y sus grados forman una relación muchos-a-muchos mediante `libro_grado`; lo mismo ocurre entre maestros y grupos mediante `maestro_grupo`.
- Las claves foráneas se verifican en cada conexión SQLite. Los índices únicos impiden repetir la asignación libro/grado, maestro/grupo o el orden de página/pregunta dentro de su padre.
- El esquema define borrado en cascada explícitamente para las páginas y la clave de semilla de un libro, las preguntas de una actividad y las opciones de una pregunta. No todas las relaciones tienen cascada.
- Libros y actividades tienen `fecha_eliminacion` para borrado lógico. Las consultas de biblioteca y catálogo excluyen los registros con esa fecha establecida; el registro permanece en la base.
- `contenido` en `actividad` es JSON almacenado en una columna `TEXT`, no una tabla relacional. El modelo lo serializa al guardar y lo analiza al leerlo.

### Semillas de libros

Cada `database/seeds/*.json` describe un libro, sus páginas y actividades; los archivos de imagen correspondientes viven en `assets/stories/<key>/`. `libro_seed.seed_key` evita volver a importar el libro completo después de su primera carga. En los arranques siguientes, las actividades que tengan títulos declarados en la semilla se vuelven a crear desde el JSON; por eso los cambios hechos directamente a esas actividades en la base pueden reemplazarse en el siguiente inicio. Mantén las claves y los títulos estables para que la actualización sea predecible.

## Respaldos

Los respaldos de biblioteca exportan metadatos, grados, páginas, actividades, preguntas y opciones junto con los recursos asociados. La implementación de consultas y reemplazo de biblioteca está en [`models/backupModel.js`](./models/backupModel.js); el controlador coordina el archivo y los recursos. Para copias completas o migraciones, usa el flujo de respaldos de la app en vez de editar filas a mano.
