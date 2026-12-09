# EarthRise

Aplicación de escritorio educativa para organizar lecturas, proyectar libros y compartir actividades con grupos escolares.

EarthRise está construida con Electron y guarda sus datos localmente en SQLite. Incluye una biblioteca de libros, lectura ilustrada, actividades interactivas, administración de contenidos y narración de texto en español.

## Inicio rápido

Requisitos: Node.js y npm.

```bash
npm install
npm start
```

`npm install` reconstruye los módulos nativos para Electron mediante el script `postinstall`. Si empaquetas para otro sistema operativo y después la app local falla al cargar SQLite, vuelve a ejecutar `npm run postinstall`.

## Capturas

Haz clic en una imagen para verla en tamaño completo. Las capturas originales están organizadas en [`assets/screenshots/`](./assets/screenshots/).

| Biblioteca escolar | Detalle del libro |
| --- | --- |
| [![Biblioteca escolar](./assets/screenshots/library-home.png)](./assets/screenshots/library-home.png) | [![Detalle del libro](./assets/screenshots/book-details.png)](./assets/screenshots/book-details.png) |

| Lectura proyectada | Actividades |
| --- | --- |
| [![Lectura en modo proyección](./assets/screenshots/reading-projection.png)](./assets/screenshots/reading-projection.png) | [![Vista de actividad](./assets/screenshots/activity-view.png)](./assets/screenshots/activity-view.png) |

| Administración de libros | Editor de actividades |
| --- | --- |
| [![Administración de libros](./assets/screenshots/book-management.png)](./assets/screenshots/book-management.png) | [![Editor de actividades](./assets/screenshots/activity-editor.png)](./assets/screenshots/activity-editor.png) |

## Para usuarios

- Arranca la aplicación con `npm start`.
- La aplicación y la biblioteca funcionan localmente; la base de datos de desarrollo se guarda como `db.db` en la raíz del proyecto.
- Para crear una versión instalable, consulta [Construcción de binarios](./DOCS.md#construccion-de-binarios).

## Para desarrolladores

La guía técnica está en [`DOCS.md`](./DOCS.md). Incluye arquitectura, tecnologías, estructura del repositorio, flujo de datos, base de datos, semillas de contenido, narración, empaquetado y notas para contribuir.

- [Preparar el entorno](./DOCS.md#preparar-el-entorno)
- [Arquitectura de la aplicación](./DOCS.md#arquitectura)
- [Base de datos y diagrama](./DOCS.md#base-de-datos)
- [Construir binarios](./DOCS.md#construccion-de-binarios)
- [Capturas y recursos visuales](./DOCS.md#capturas-y-recursos-visuales)

## Licencia

Los materiales educativos originales cuyos derechos pertenecen a la Universidad Tecnológica de Durango se ofrecen bajo **Creative Commons Atribución-NoComercial 4.0 Internacional (CC BY-NC 4.0)**. Consulta [`LICENSE.md`](./LICENSE.md) y el [código legal oficial](https://creativecommons.org/licenses/by-nc/4.0/legalcode.es).

Ese aviso cubre únicamente los materiales educativos originales indicados; excluye el código fuente, las dependencias y las obras o recursos de terceros. Verifica los avisos de cada componente antes de reutilizarlo. La guía para desarrolladores también señala una diferencia pendiente entre el alcance de `LICENSE.md` y el campo `license` de `package.json`.
