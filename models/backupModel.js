const BaseModel = require('./baseModel');

// BackupModel owns all backup-related SQL; controllers only coordinate files and IPC.
class BackupModel extends BaseModel {
  static getExportBooks() {
    const books = BackupModel.prepare(`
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
      const grades = BackupModel.prepare(`
        SELECT g.nombre FROM libro_grado lg
        JOIN grado g ON g.id_grado = lg.id_grado
        WHERE lg.id_libro = ? ORDER BY g.id_grado
      `).all(book.id_libro).map(({ nombre }) => nombre);

      const pages = BackupModel.prepare(`
        SELECT orden, imagen_url, texto FROM pagina_libro
        WHERE id_libro = ? ORDER BY orden
      `).all(book.id_libro);

      const activities = BackupModel.prepare(`
        SELECT id_actividad, titulo, instrucciones, minutos, tipo, contenido
        FROM actividad
        WHERE id_libro = ? AND fecha_eliminacion IS NULL
        ORDER BY id_actividad
      `).all(book.id_libro).map((activity) => ({
        titulo: activity.titulo,
        instrucciones: activity.instrucciones,
        minutos: activity.minutos,
        tipo: activity.tipo || 'conversacion',
        contenido: JSON.parse(activity.contenido || '[]'),
        preguntas: BackupModel.prepare(`
          SELECT id_pregunta, enunciado, tipo, orden
          FROM pregunta WHERE id_actividad = ? ORDER BY orden
        `).all(activity.id_actividad).map((question) => ({
          enunciado: question.enunciado,
          tipo: question.tipo,
          orden: question.orden,
          opciones: BackupModel.prepare(`
            SELECT texto, es_correcta, orden FROM opcion
            WHERE id_pregunta = ? ORDER BY orden
          `).all(question.id_pregunta)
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

  static replaceLibrary(books, savedAssetUrls, ownerId) {
    return BackupModel.transaction(() => {
      BackupModel.prepare(`
        UPDATE actividad SET fecha_eliminacion = CURRENT_TIMESTAMP
        WHERE fecha_eliminacion IS NULL
      `).run();
      BackupModel.prepare(`
        UPDATE libro SET fecha_eliminacion = CURRENT_TIMESTAMP
        WHERE fecha_eliminacion IS NULL
      `).run();

      const categoryId = (name) => {
        BackupModel.prepare('INSERT OR IGNORE INTO categoria (nombre) VALUES (?)').run(name);
        return BackupModel.prepare('SELECT id_categoria FROM categoria WHERE nombre = ?').get(name).id_categoria;
      };
      const gradeId = (name) => {
        const grade = BackupModel.prepare('SELECT id_grado FROM grado WHERE nombre = ?').get(name);
        if (!grade) throw new Error(`El grado "${name}" no existe en esta instalación.`);
        return grade.id_grado;
      };

      const insertBook = BackupModel.prepare(`
        INSERT INTO libro (
          id_categoria, titulo, autor, ilustrador, descripcion, portada_url,
          archivo_url, tipo_contenido, paginas, minutos_lectura, estado, id_usuario
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      `);
      const insertPage = BackupModel.prepare(`
        INSERT INTO pagina_libro (id_libro, orden, imagen_url, texto) VALUES (?, ?, ?, ?)
      `);
      const insertGrade = BackupModel.prepare('INSERT INTO libro_grado (id_libro, id_grado) VALUES (?, ?)');
      const insertSeed = BackupModel.prepare(`
        INSERT INTO libro_seed (seed_key, id_libro) VALUES (?, ?)
        ON CONFLICT(seed_key) DO UPDATE SET id_libro = excluded.id_libro
      `);
      const insertActivity = BackupModel.prepare(`
        INSERT INTO actividad (id_libro, titulo, instrucciones, minutos, tipo, contenido, id_usuario_creador)
        VALUES (?, ?, ?, ?, ?, ?, ?)
      `);
      const insertQuestion = BackupModel.prepare(`
        INSERT INTO pregunta (id_actividad, enunciado, tipo, orden) VALUES (?, ?, ?, ?)
      `);
      const insertOption = BackupModel.prepare(`
        INSERT INTO opcion (id_pregunta, texto, es_correcta, orden) VALUES (?, ?, ?, ?)
      `);

      let activityCount = 0;
      books.forEach((book) => {
        const result = insertBook.run(
          categoryId(book.categoria), book.titulo, book.autor, book.ilustrador,
          book.descripcion,
          book.portada ? savedAssetUrls.get(book.portada) : null,
          book.archivo ? savedAssetUrls.get(book.archivo) : '',
          book.tipo_contenido, book.paginas, book.minutos_lectura, book.estado, ownerId
        );
        const bookId = Number(result.lastInsertRowid);
        book.grados.forEach((grade) => insertGrade.run(bookId, gradeId(grade)));
        book.paginas_contenido.forEach((page) => {
          insertPage.run(bookId, page.orden, savedAssetUrls.get(page.asset), page.texto);
        });
        if (book.seed_key) insertSeed.run(book.seed_key, bookId);

        book.actividades.forEach((activity) => {
          const activityResult = insertActivity.run(
            bookId, activity.titulo, activity.instrucciones, activity.minutos,
            activity.tipo, JSON.stringify(activity.contenido), ownerId
          );
          const activityId = Number(activityResult.lastInsertRowid);
          activity.preguntas.forEach((question) => {
            const questionResult = insertQuestion.run(
              activityId, question.enunciado, question.tipo, question.orden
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
  }
}

module.exports = BackupModel;
