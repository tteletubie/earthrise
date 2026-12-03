const { app, BrowserWindow, dialog, ipcMain } = require('electron');
const fs = require('node:fs');
const fsp = require('node:fs/promises');
const path = require('node:path');
const { pipeline } = require('node:stream');
const { promisify } = require('node:util');
const { randomUUID } = require('node:crypto');
const { fileURLToPath, pathToFileURL } = require('node:url');
const yazl = require('yazl');
const yauzl = require('yauzl');
const db = require('../database/connection');
const UserModel = require('../models/userModel');

const pipe = promisify(pipeline);
const MAX_ARCHIVE_BYTES = 2 * 1024 * 1024 * 1024;
const MAX_UNCOMPRESSED_BYTES = 1024 * 1024 * 1024;
const MAX_ENTRY_BYTES = 50 * 1024 * 1024;
const MAX_ARCHIVE_ENTRIES = 30000;
const imageExtensions = new Set(['.jpg', '.jpeg', '.png', '.webp']);
const activityTypes = new Set([
  'conversacion', 'prediccion', 'pausa', 'busca-pista', 'ordena-historia',
  'vocabulario', 'perspectivas', 'final-alternativo', 'ticket-salida', 'memorama'
]);
const questionActivityTypes = new Set([
  'conversacion', 'prediccion', 'pausa', 'busca-pista',
  'perspectivas', 'final-alternativo', 'ticket-salida'
]);

function assertText(value, label, maxLength, optional = false) {
  if (optional && (value == null || value === '')) return null;
  if (typeof value !== 'string' || !value.trim() || value.length > maxLength) {
    throw new Error(`${label} no es válido.`);
  }
  return value.trim();
}

function assertInteger(value, label, min, max) {
  if (!Number.isSafeInteger(value) || value < min || value > max) {
    throw new Error(`${label} no es válido.`);
  }
  return value;
}

function archiveAssetReference(value, label, required, extensions) {
  if (value == null || value === '') {
    if (required) throw new Error(`${label} no tiene un archivo asociado.`);
    return null;
  }
  const assetPath = assertText(value, label, 300);
  const segments = assetPath.split('/');
  if (!assetPath.startsWith('assets/')
    || assetPath.includes('\\')
    || segments.some((segment) => !segment || segment === '.' || segment === '..')
    || !extensions.has(path.posix.extname(assetPath).toLowerCase())) {
    throw new Error(`${label} contiene una ruta no permitida.`);
  }
  return assetPath;
}

async function addAsset(zipFile, assetUrl, archivePath, allowedExtensions, quota) {
  let sourcePath;
  try {
    const url = new URL(assetUrl);
    if (url.protocol !== 'file:' || (url.hostname && url.hostname !== 'localhost')) {
      throw new Error('El archivo no está guardado localmente.');
    }
    sourcePath = fileURLToPath(url);
  } catch (error) {
    throw new Error(`No se pudo leer un archivo del respaldo: ${error.message}`);
  }

  const extension = path.extname(sourcePath).toLowerCase();
  if (!allowedExtensions.has(extension)) {
    throw new Error(`Formato de archivo no permitido: ${path.basename(sourcePath)}.`);
  }
  const stats = await fsp.stat(sourcePath);
  if (!stats.isFile() || stats.size <= 0 || stats.size > MAX_ENTRY_BYTES) {
    throw new Error(`El archivo ${path.basename(sourcePath)} está vacío o supera el límite permitido.`);
  }
  quota.sourcePaths.add(await fsp.realpath(sourcePath));
  quota.entries += 1;
  quota.bytes += stats.size;
  if (quota.entries >= MAX_ARCHIVE_ENTRIES || quota.bytes > MAX_UNCOMPRESSED_BYTES) {
    throw new Error('La biblioteca supera el tamaño máximo permitido para un respaldo ZIP.');
  }
  zipFile.addFile(sourcePath, archivePath);
  return archivePath;
}

function getExportBooks() {
  const books = db.prepare(`
    SELECT
      l.id_libro, l.titulo, l.autor, l.ilustrador, l.descripcion,
      l.portada_url, l.archivo_url, l.tipo_contenido, l.paginas,
      l.minutos_lectura, l.estado, c.nombre AS categoria,
      (SELECT seed_key FROM libro_seed WHERE id_libro = l.id_libro) AS seed_key
    FROM libro l
    LEFT JOIN categoria c ON c.id_categoria = l.id_categoria
    WHERE l.fecha_eliminacion IS NULL
    ORDER BY l.id_libro
  `).all();

  return books.map((book, bookIndex) => {
    const grades = db.prepare(`SELECT g.nombre FROM libro_grado lg JOIN grado g ON g.id_grado = lg.id_grado WHERE lg.id_libro = ? ORDER BY g.id_grado`).all(book.id_libro).map(({ nombre }) => nombre);
    const pages = db.prepare(`SELECT orden, imagen_url, texto FROM pagina_libro WHERE id_libro = ? ORDER BY orden`).all(book.id_libro);
    const activities = db.prepare(`SELECT id_actividad, titulo, instrucciones, minutos, tipo, contenido FROM actividad WHERE id_libro = ? AND fecha_eliminacion IS NULL ORDER BY id_actividad `).all(book.id_libro).map((activity) => ({
      titulo: activity.titulo,
      instrucciones: activity.instrucciones,
      minutos: activity.minutos,
      tipo: activity.tipo || 'conversacion',
      contenido: JSON.parse(activity.contenido || '[]'),
      preguntas: db.prepare(`SELECT id_pregunta, enunciado, tipo, orden FROM pregunta WHERE id_actividad = ? ORDER BY orden`).all(activity.id_actividad).map((question) => ({
        enunciado: question.enunciado,
        tipo: question.tipo,
        orden: question.orden,
        opciones: db.prepare(`SELECT texto, es_correcta, orden FROM opcion WHERE id_pregunta = ? ORDER BY orden`).all(question.id_pregunta)
      }))
    }));

    return {
      ...book,
      archiveIndex: bookIndex,
      grados: grades,
      paginas_contenido: pages,
      actividades: activities
    };
  });
}

async function exportBackup(window) {
  const selection = await dialog.showSaveDialog(window, {
    title: 'Exportar respaldo de biblioteca',
    defaultPath: `earthrise-respaldo-${new Date().toISOString().slice(0, 10)}.zip`,
    buttonLabel: 'Guardar respaldo',
    filters: [{ name: 'Respaldo EarthRise', extensions: ['zip'] }]
  });
  if (selection.canceled) return { success: true, cancelled: true };

  const destination = path.extname(selection.filePath).toLowerCase() === '.zip'
    ? selection.filePath
    : `${selection.filePath}.zip`;
  const temporaryDestination = `${destination}.${randomUUID()}.tmp`;
  const zipFile = new yazl.ZipFile();
  const quota = { entries: 0, bytes: 0, sourcePaths: new Set() };
  try {
    const books = getExportBooks();
    const manifestBooks = [];
    for (const book of books) {
      const base = `assets/book-${book.archiveIndex}`;
      const cover = book.portada_url
        ? await addAsset(
          zipFile,
          book.portada_url,
          `${base}/cover${path.extname(fileURLToPath(book.portada_url))}`,
          imageExtensions,
          quota
        )
        : null;
      const file = book.tipo_contenido === 'pdf'
        ? await addAsset(zipFile, book.archivo_url, `${base}/book.pdf`, new Set(['.pdf']), quota)
        : null;
      const pages = [];
      for (const page of book.paginas_contenido) {
        const image = await addAsset(
          zipFile,
          page.imagen_url,
          `${base}/pages/${page.orden}${path.extname(fileURLToPath(page.imagen_url))}`,
          imageExtensions,
          quota
        );
        pages.push({ orden: page.orden, asset: image, texto: page.texto });
      }

      manifestBooks.push({
        titulo: book.titulo,
        autor: book.autor,
        ilustrador: book.ilustrador,
        descripcion: book.descripcion,
        portada: cover,
        archivo: file,
        tipo_contenido: book.tipo_contenido,
        paginas: book.paginas,
        minutos_lectura: book.minutos_lectura,
        estado: book.estado,
        categoria: book.categoria,
        grados: book.grados,
        seed_key: book.seed_key,
        paginas_contenido: pages,
        actividades: book.actividades
      });
    }

    const manifest = {
      format: 'earthrise-library-backup',
      version: 1,
      exportedAt: new Date().toISOString(),
      books: manifestBooks
    };
    const manifestBuffer = Buffer.from(JSON.stringify(manifest), 'utf8');
    if (manifestBuffer.length > 25 * 1024 * 1024
      || quota.bytes + manifestBuffer.length > MAX_UNCOMPRESSED_BYTES) {
      throw new Error('El manifiesto del respaldo supera el tamaño máximo permitido.');
    }
    zipFile.addBuffer(manifestBuffer, 'manifest.json');

    const destinationRealPath = await fsp.realpath(destination).catch(() => path.resolve(destination));
    if (quota.sourcePaths.has(destinationRealPath)) {
      throw new Error('El respaldo no puede guardarse sobre uno de los archivos de la biblioteca.');
    }

    await new Promise((resolve, reject) => {
      const output = fs.createWriteStream(temporaryDestination, { flags: 'wx' });
      output.once('error', reject);
      zipFile.outputStream.once('error', reject);
      output.once('finish', resolve);
      zipFile.outputStream.pipe(output);
      zipFile.end();
    });
    await fsp.rename(temporaryDestination, destination);

    return { success: true, data: { fileName: path.basename(destination), bookCount: books.length } };
  } catch (error) {
    zipFile.outputStream.destroy();
    await fsp.rm(temporaryDestination, { force: true }).catch((cleanupError) => {
      console.error('[Backup] Failed to remove incomplete archive:', cleanupError);
    });
    throw error;
  }
}

function safeArchiveEntryName(fileName) {
  if (typeof fileName !== 'string' || !fileName || fileName.length > 300
    || fileName.includes('\\') || fileName.includes('\0')) {
    return false;
  }
  if (fileName.startsWith('/') || /^[a-zA-Z]:/.test(fileName)) return false;
  const segments = fileName.split('/');
  return segments.every((segment) => segment && segment !== '.' && segment !== '..');
}

function extractArchive(zipPath, tempDirectory) {
  return new Promise((resolve, reject) => {
    yauzl.open(zipPath, { lazyEntries: true, validateEntrySizes: true }, (openError, archive) => {
      if (openError) {
        reject(openError);
        return;
      }

      const files = new Map();
      let totalBytes = 0;
      let entryCount = 0;
      let finished = false;
      const fail = (error) => {
        if (finished) return;
        finished = true;
        archive.close();
        reject(error);
      };

      archive.on('error', fail);
      archive.on('end', () => {
        if (finished) return;
        finished = true;
        resolve(files);
      });
      archive.on('entry', (entry) => {
        entryCount += 1;
        totalBytes += entry.uncompressedSize;
        const mode = entry.externalFileAttributes >>> 16;
        const entryType = mode & 0o170000;
        if (entryCount > MAX_ARCHIVE_ENTRIES
          || totalBytes > MAX_UNCOMPRESSED_BYTES
          || entry.uncompressedSize > MAX_ENTRY_BYTES
          || !safeArchiveEntryName(entry.fileName)
          || (entryType && entryType !== 0o100000)
          || (entry.fileName !== 'manifest.json' && !entry.fileName.startsWith('assets/'))
          || files.has(entry.fileName)) {
          fail(new Error('El ZIP contiene rutas, archivos o tamaños no permitidos.'));
          return;
        }

        const tempPath = path.join(tempDirectory, randomUUID());
        archive.openReadStream(entry, (streamError, readStream) => {
          if (streamError) {
            fail(streamError);
            return;
          }
          pipe(readStream, fs.createWriteStream(tempPath, { flags: 'wx' })).then(() => {
            files.set(entry.fileName, tempPath);
            archive.readEntry();
          }).catch(fail);
        });
      });
      archive.readEntry();
    });
  });
}

function validateManifest(manifest, files) {
  if (!manifest || manifest.format !== 'earthrise-library-backup' || manifest.version !== 1
    || !Array.isArray(manifest.books) || manifest.books.length > 10000) {
    throw new Error('El archivo no es un respaldo de biblioteca EarthRise compatible.');
  }

  const expectedAssets = new Set(['manifest.json']);
  const normalizedBooks = manifest.books.map((book, bookIndex) => {
    const label = `El libro ${bookIndex + 1}`;
    if (!book || typeof book !== 'object') throw new Error(`${label} no es válido.`);
    const tipo = book.tipo_contenido;
    if (tipo !== 'pdf' && tipo !== 'manual') throw new Error(`${label} tiene un formato no permitido.`);
    if (book.estado !== 'Publicado' && book.estado !== 'Borrador') {
      throw new Error(`${label} tiene un estado no permitido.`);
    }
    const grades = book.grados;
    if (!Array.isArray(grades) || !grades.length || grades.length > 6) {
      throw new Error(`${label} debe tener al menos un grado válido.`);
    }
    const normalizedGrades = [...new Set(grades.map((grade) => assertText(grade, 'El grado', 20)))];
    if (normalizedGrades.length !== grades.length) throw new Error(`${label} repite grados.`);

    const cover = archiveAssetReference(book.portada, `${label}: portada`, false, imageExtensions);
    const file = archiveAssetReference(
      book.archivo,
      `${label}: archivo`,
      tipo === 'pdf',
      new Set(['.pdf'])
    );
    if ((tipo === 'pdf' && !file) || (tipo === 'manual' && book.archivo)) {
      throw new Error(`${label} no coincide con su formato.`);
    }
    const pages = book.paginas_contenido;
    if (!Array.isArray(pages) || pages.length > 200 || (tipo === 'manual' && pages.length < 1)
      || (tipo === 'pdf' && pages.length)) {
      throw new Error(`${label} tiene páginas no válidas.`);
    }
    const normalizedPages = pages.map((page, pageIndex) => {
      if (!page || typeof page !== 'object') throw new Error(`${label}: página no válida.`);
      const asset = archiveAssetReference(page.asset, `${label}: imagen de página`, true, imageExtensions);
      const text = assertText(page.texto, `${label}: texto de página`, 10000);
      return {
        orden: assertInteger(page.orden, `${label}: orden de página`, 1, 200),
        asset,
        texto: text
      };
    });
    if (tipo === 'manual' && pages.length !== assertInteger(book.paginas, `${label}: total de páginas`, 1, 200)) {
      throw new Error(`${label} no contiene todas sus páginas.`);
    }

    const activities = book.actividades;
    if (!Array.isArray(activities) || activities.length > 100) {
      throw new Error(`${label} tiene actividades no válidas.`);
    }
    const normalizedActivities = activities.map((activity, activityIndex) => {
      const activityLabel = `${label}, actividad ${activityIndex + 1}`;
      const type = activity?.tipo || 'conversacion';
      const content = activity?.contenido || [];
      if (!activity || typeof activity !== 'object' || !activityTypes.has(type)
        || !Array.isArray(activity.preguntas) || activity.preguntas.length > 20
        || !Array.isArray(content) || content.length > 20) {
        throw new Error(`${activityLabel} no es válida.`);
      }
      if (questionActivityTypes.has(type) && (activity.preguntas.length < 1 || content.length > 0)) {
        throw new Error(`${activityLabel} no tiene preguntas válidas.`);
      }
      if (type === 'ordena-historia' && (activity.preguntas.length > 0 || content.length < 3)) {
        throw new Error(`${activityLabel} no tiene escenas válidas.`);
      }
      if (['vocabulario', 'memorama'].includes(type)
        && (activity.preguntas.length > 0 || content.length < 2)) {
        throw new Error(`${activityLabel} no tiene parejas válidas.`);
      }
      return {
        titulo: assertText(activity.titulo, `${activityLabel}: título`, 150),
        instrucciones: assertText(activity.instrucciones, `${activityLabel}: instrucciones`, 5000),
        minutos: assertInteger(activity.minutos, `${activityLabel}: duración`, 1, 10000),
        tipo,
        contenido: content.map((item, itemIndex) => {
          if (type === 'ordena-historia') {
            return assertText(item, `${activityLabel}: escena ${itemIndex + 1}`, 255);
          }
          if (!item || typeof item !== 'object') {
            throw new Error(`${activityLabel}: pareja ${itemIndex + 1} no válida.`);
          }
          return {
            frente: assertText(item.frente, `${activityLabel}: elemento ${itemIndex + 1}`, 255),
            reverso: assertText(item.reverso, `${activityLabel}: pareja ${itemIndex + 1}`, 255)
          };
        }),
        preguntas: activity.preguntas.map((question, questionIndex) => {
          const questionLabel = `${activityLabel}, pregunta ${questionIndex + 1}`;
          if (!question || typeof question !== 'object' || !Array.isArray(question.opciones)
            || question.opciones.length > 20
            || !['recordar', 'comprender', 'conectar'].includes(question.tipo)) {
            throw new Error(`${questionLabel} no es válida.`);
          }
          return {
            enunciado: assertText(question.enunciado, questionLabel, 2000),
            tipo: question.tipo,
            orden: assertInteger(question.orden, `${questionLabel}: orden`, 1, 20),
            opciones: question.opciones.map((option, optionIndex) => {
              if (!option || typeof option !== 'object'
                || (option.es_correcta !== 0 && option.es_correcta !== 1)) {
                throw new Error(`${questionLabel}: opción ${optionIndex + 1} no válida.`);
              }
              return {
                texto: assertText(option.texto, `${questionLabel}: opción`, 255),
                es_correcta: option.es_correcta,
                orden: assertInteger(option.orden, `${questionLabel}: orden de opción`, 1, 100)
              };
            })
          };
        })
      };
    });

    if (cover) expectedAssets.add(cover);
    if (file) expectedAssets.add(file);
    normalizedPages.forEach((page) => expectedAssets.add(page.asset));
    return {
      titulo: assertText(book.titulo, `${label}: título`, 150),
      autor: assertText(book.autor, `${label}: autor`, 120),
      ilustrador: assertText(book.ilustrador, `${label}: ilustrador`, 120, true),
      descripcion: assertText(book.descripcion, `${label}: descripción`, 305, true),
      portada: cover,
      archivo: file,
      tipo_contenido: tipo,
      paginas: book.paginas == null ? null : assertInteger(book.paginas, `${label}: páginas`, 1, 200),
      minutos_lectura: book.minutos_lectura == null
        ? null
        : assertInteger(book.minutos_lectura, `${label}: minutos`, 1, 10000),
      estado: book.estado,
      categoria: assertText(book.categoria, `${label}: categoría`, 60),
      grados: normalizedGrades,
      seed_key: assertText(book.seed_key, `${label}: clave de semilla`, 100, true),
      paginas_contenido: normalizedPages,
      actividades: normalizedActivities
    };
  });

  const archivedAssets = new Set([...files.keys()].filter((name) => name !== 'manifest.json'));
  if (expectedAssets.size !== files.size || [...archivedAssets].some((asset) => !expectedAssets.has(asset))) {
    throw new Error('El respaldo contiene archivos faltantes o no asociados a un libro.');
  }
  for (const asset of expectedAssets) {
    if (!files.has(asset)) throw new Error('Al respaldo le falta uno de los archivos de biblioteca.');
  }
  return normalizedBooks;
}

async function importBackup(window) {
  const selection = await dialog.showOpenDialog(window, {
    title: 'Importar respaldo de biblioteca',
    properties: ['openFile'],
    filters: [{ name: 'Respaldo EarthRise', extensions: ['zip'] }]
  });
  if (selection.canceled) return { success: true, cancelled: true };

  const confirmation = await dialog.showMessageBox(window, {
    type: 'warning',
    title: 'Reemplazar biblioteca',
    message: '¿Reemplazar los libros y actividades actuales?',
    detail: 'Los datos del ZIP sustituirán la biblioteca actual. El perfil, la escuela y el historial de lecturas se conservarán.',
    buttons: ['Cancelar', 'Reemplazar biblioteca'],
    defaultId: 0,
    cancelId: 0,
    noLink: true
  });
  if (confirmation.response !== 1) return { success: true, cancelled: true };

  const archivePath = selection.filePaths[0];
  const archiveStats = await fsp.stat(archivePath);
  if (!archiveStats.isFile() || archiveStats.size <= 0 || archiveStats.size > MAX_ARCHIVE_BYTES) {
    throw new Error('El ZIP está vacío o supera el límite de 2 GB.');
  }

  const tempDirectory = await fsp.mkdtemp(path.join(app.getPath('temp'), 'earthrise-backup-'));
  const createdAssets = [];
  try {
    const extractedFiles = await extractArchive(archivePath, tempDirectory);
    const manifestPath = extractedFiles.get('manifest.json');
    if (!manifestPath) throw new Error('El ZIP no contiene el manifiesto del respaldo.');
    const manifestStats = await fsp.stat(manifestPath);
    if (manifestStats.size > 25 * 1024 * 1024) throw new Error('El manifiesto del ZIP es demasiado grande.');
    const manifest = JSON.parse(await fsp.readFile(manifestPath, 'utf8'));
    const books = validateManifest(manifest, extractedFiles);
    const assetDirectory = path.join(app.getPath('userData'), 'catalog-assets');
    await fsp.mkdir(assetDirectory, { recursive: true });

    const savedAssetUrls = new Map();
    for (const assetPath of extractedFiles.keys()) {
      if (assetPath === 'manifest.json') continue;
      const extension = path.posix.extname(assetPath).toLowerCase();
      const destinationPath = path.join(assetDirectory, `${randomUUID()}${extension}`);
      await fsp.copyFile(extractedFiles.get(assetPath), destinationPath, fs.constants.COPYFILE_EXCL);
      createdAssets.push(destinationPath);
      savedAssetUrls.set(assetPath, pathToFileURL(destinationPath).href);
    }

    const activeTeacher = UserModel.getActiveTeacher();
    const systemUser = db.prepare(`
      SELECT id_usuario FROM usuario WHERE es_sistema = 1 ORDER BY id_usuario LIMIT 1
    `).get();
    const ownerId = activeTeacher?.id_usuario || systemUser?.id_usuario;
    if (!ownerId && books.length) throw new Error('No hay un perfil disponible para importar los libros.');

    const counts = db.transaction(() => {
      db.prepare(`
        UPDATE actividad SET fecha_eliminacion = CURRENT_TIMESTAMP
        WHERE fecha_eliminacion IS NULL
      `).run();
      db.prepare(`
        UPDATE libro SET fecha_eliminacion = CURRENT_TIMESTAMP
        WHERE fecha_eliminacion IS NULL
      `).run();

      const categoryId = (name) => {
        db.prepare('INSERT OR IGNORE INTO categoria (nombre) VALUES (?)').run(name);
        return db.prepare('SELECT id_categoria FROM categoria WHERE nombre = ?').get(name).id_categoria;
      };
      const gradeId = (name) => {
        const grade = db.prepare('SELECT id_grado FROM grado WHERE nombre = ?').get(name);
        if (!grade) throw new Error(`El grado "${name}" no existe en esta instalación.`);
        return grade.id_grado;
      };
      const insertBook = db.prepare(`
        INSERT INTO libro (
          id_categoria, titulo, autor, ilustrador, descripcion, portada_url,
          archivo_url, tipo_contenido, paginas, minutos_lectura, estado, id_usuario
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      `);
      const insertPage = db.prepare(`
        INSERT INTO pagina_libro (id_libro, orden, imagen_url, texto) VALUES (?, ?, ?, ?)
      `);
      const insertGrade = db.prepare('INSERT INTO libro_grado (id_libro, id_grado) VALUES (?, ?)');
      const insertSeed = db.prepare(`
        INSERT INTO libro_seed (seed_key, id_libro) VALUES (?, ?)
        ON CONFLICT(seed_key) DO UPDATE SET id_libro = excluded.id_libro
      `);
      const insertActivity = db.prepare(`
        INSERT INTO actividad (id_libro, titulo, instrucciones, minutos, tipo, contenido, id_usuario_creador)
        VALUES (?, ?, ?, ?, ?, ?, ?)
      `);
      const insertQuestion = db.prepare(`
        INSERT INTO pregunta (id_actividad, enunciado, tipo, orden) VALUES (?, ?, ?, ?)
      `);
      const insertOption = db.prepare(`
        INSERT INTO opcion (id_pregunta, texto, es_correcta, orden) VALUES (?, ?, ?, ?)
      `);
      let activityCount = 0;

      books.forEach((book) => {
        const result = insertBook.run(
          categoryId(book.categoria),
          book.titulo,
          book.autor,
          book.ilustrador,
          book.descripcion,
          book.portada ? savedAssetUrls.get(book.portada) : null,
          book.archivo ? savedAssetUrls.get(book.archivo) : '',
          book.tipo_contenido,
          book.paginas,
          book.minutos_lectura,
          book.estado,
          ownerId
        );
        const bookId = Number(result.lastInsertRowid);
        book.grados.forEach((grade) => insertGrade.run(bookId, gradeId(grade)));
        book.paginas_contenido.forEach((page) => {
          insertPage.run(bookId, page.orden, savedAssetUrls.get(page.asset), page.texto);
        });
        if (book.seed_key) insertSeed.run(book.seed_key, bookId);

        book.actividades.forEach((activity) => {
          const activityResult = insertActivity.run(
            bookId,
            activity.titulo,
            activity.instrucciones,
            activity.minutos,
            activity.tipo,
            JSON.stringify(activity.contenido),
            ownerId
          );
          const activityId = Number(activityResult.lastInsertRowid);
          activity.preguntas.forEach((question) => {
            const questionResult = insertQuestion.run(
              activityId,
              question.enunciado,
              question.tipo,
              question.orden
            );
            const questionId = Number(questionResult.lastInsertRowid);
            question.opciones.forEach((option) => {
              insertOption.run(questionId, option.texto, option.es_correcta, option.orden);
            });
          });
          activityCount += 1;
        });
      });
      return activityCount;
    })();

    return { success: true, data: { bookCount: books.length, activityCount: counts } };
  } catch (error) {
    await Promise.all(createdAssets.map((asset) => fsp.rm(asset, { force: true }).catch((cleanupError) => {
      console.error('[Backup] Failed to remove an imported asset after rollback:', cleanupError);
    })));
    throw error;
  } finally {
    await fsp.rm(tempDirectory, { recursive: true, force: true }).catch((cleanupError) => {
      console.error('[Backup] Failed to remove temporary extraction files:', cleanupError);
    });
  }
}

async function resetApp() {
  if (!db.name || db.name === ':memory:') {
    throw new Error('No se pudo localizar la base de datos de la aplicación.');
  }
  const databasePath = path.resolve(db.name);

  const assetsPath = path.join(app.getPath('userData'), 'catalog-assets');
  await fsp.rm(assetsPath, { recursive: true, force: true });
  db.close();
  await Promise.all([
    fsp.rm(databasePath, { force: true }),
    fsp.rm(`${databasePath}-wal`, { force: true }),
    fsp.rm(`${databasePath}-shm`, { force: true })
  ]);
  setImmediate(() => {
    app.relaunch();
    app.exit(0);
  });
  return { success: true };
}

function registerBackupController() {
  ipcMain.handle('backup:export', async (event) => {
    try {
      const window = BrowserWindow.fromWebContents(event.sender);
      return await exportBackup(window);
    } catch (error) {
      console.error('[Backup] Failed to export library:', error);
      return { success: false, error: error.message || 'No se pudo exportar la biblioteca.' };
    }
  });

  ipcMain.handle('backup:import', async (event) => {
    try {
      const window = BrowserWindow.fromWebContents(event.sender);
      return await importBackup(window);
    } catch (error) {
      console.error('[Backup] Failed to import library:', error);
      return { success: false, error: error.message || 'No se pudo importar la biblioteca.' };
    }
  });

  ipcMain.handle('app:factory-reset', async (event) => {
    try {
      const window = BrowserWindow.fromWebContents(event.sender);
      const confirmation = await dialog.showMessageBox(window, {
        type: 'warning',
        title: 'Restablecimiento de fábrica',
        message: '¿Borrar todos los datos guardados en esta computadora?',
        detail: 'Se eliminarán el perfil, la configuración, los libros y los archivos guardados. La aplicación se reiniciará y volverá a cargar las lecturas de muestra.',
        buttons: ['Cancelar', 'Borrar y reiniciar'],
        defaultId: 0,
        cancelId: 0,
        noLink: true
      });
      if (confirmation.response !== 1) return { success: true, cancelled: true };
      return await resetApp();
    } catch (error) {
      console.error('[Settings] Failed to reset app data:', error);
      return { success: false, error: error.message || 'No se pudieron borrar los datos.' };
    }
  });
}

module.exports = registerBackupController;
module.exports.exportBackup = exportBackup;
module.exports.importBackup = importBackup;
module.exports.resetApp = resetApp;
