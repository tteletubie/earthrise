const db = require('../database/connection');

const questionTypes = new Set(['recordar', 'comprender', 'conectar']);
const publicationStates = new Set(['Publicado', 'Borrador']);
const contentTypes = new Set(['pdf', 'manual']);
const activityTypes = new Set([
  'conversacion',
  'prediccion',
  'pausa',
  'busca-pista',
  'ordena-historia',
  'vocabulario',
  'perspectivas',
  'final-alternativo',
  'ticket-salida',
  'memorama'
]);
const questionActivityTypes = new Set([
  'conversacion',
  'prediccion',
  'pausa',
  'busca-pista',
  'perspectivas',
  'final-alternativo',
  'ticket-salida'
]);

function requiredText(value, label, maxLength) {
  if (typeof value !== 'string') {
    throw new Error(`${label} es obligatorio.`);
  }
  const text = value.trim();
  if (!text || text.length > maxLength) {
    throw new Error(`${label} es obligatorio y no debe exceder ${maxLength} caracteres.`);
  }
  return text;
}

function optionalText(value, label, maxLength) {
  if (value == null || value === '') return null;
  if (typeof value !== 'string') throw new Error(`${label} no es válido.`);
  const text = value.trim();
  if (text.length > maxLength) throw new Error(`${label} no debe exceder ${maxLength} caracteres.`);
  return text || null;
}

function optionalPositiveInteger(value, label) {
  if (value == null || value === '') return null;
  const number = Number(value);
  if (!Number.isSafeInteger(number) || number < 1) {
    throw new Error(`${label} debe ser un número entero mayor que cero.`);
  }
  return number;
}

function requiredId(value, label) {
  const number = Number(value);
  if (!Number.isSafeInteger(number) || number < 1) throw new Error(`${label} no es válido.`);
  return number;
}

function assetValue(value, label, required) {
  if (value == null || value === '') {
    if (required) throw new Error(`${label} es obligatorio.`);
    return null;
  }
  if (typeof value !== 'string' || value.length > 1000) {
    throw new Error(`${label} no es válido.`);
  }
  return value;
}

function normalizeActivity(payload) {
  const type = payload.tipo || 'conversacion';
  if (!activityTypes.has(type)) throw new Error('El tipo de actividad no es válido.');

  if (questionActivityTypes.has(type)) {
    if (!Array.isArray(payload.preguntas) || payload.preguntas.length < 1 || payload.preguntas.length > 20) {
      throw new Error('La actividad debe tener entre 1 y 20 preguntas.');
    }
    return {
      titulo: requiredText(payload.titulo, 'El título de la actividad', 150),
      instrucciones: requiredText(payload.instrucciones, 'Las instrucciones', 5000),
      minutos: optionalPositiveInteger(payload.minutos, 'La duración de la actividad') || 8,
      tipo: type,
      contenido: [],
      preguntas: payload.preguntas.map((question, index) => {
        const prompt = requiredText(question?.enunciado, `La consigna ${index + 1}`, 2000);
        const answer = optionalText(question?.respuesta, `La respuesta ${index + 1}`, 2000);
        const questionType = question?.tipo || 'recordar';
        if (!questionTypes.has(questionType)) throw new Error(`El tipo de la pregunta ${index + 1} no es válido.`);
        return { prompt, answer, type: questionType };
      })
    };
  }

  const rawItems = payload.contenido;
  const minimumItems = type === 'ordena-historia' ? 3 : 2;
  if (!Array.isArray(rawItems) || rawItems.length < minimumItems || rawItems.length > 20) {
    throw new Error(`La actividad debe tener entre ${minimumItems} y 20 elementos.`);
  }
  const content = rawItems.map((item, index) => {
    if (type === 'ordena-historia') {
      return requiredText(item, `La escena ${index + 1}`, 255);
    }
    return {
      frente: requiredText(item?.frente, `El elemento ${index + 1}`, 255),
      reverso: requiredText(item?.reverso, `La pareja ${index + 1}`, 255)
    };
  });

  return {
    titulo: requiredText(payload.titulo, 'El título de la actividad', 150),
    instrucciones: requiredText(payload.instrucciones, 'Las instrucciones', 5000),
    minutos: optionalPositiveInteger(payload.minutos, 'La duración de la actividad') || 8,
    tipo: type,
    contenido: content,
    preguntas: []
  };
}

function persistActivity(bookId, activity, ownerId, currentActivity) {
  let activityId;
  const content = JSON.stringify(activity.contenido);
  if (currentActivity) {
    activityId = currentActivity.id_actividad;
    db.prepare(`
      UPDATE actividad SET titulo = ?, instrucciones = ?, minutos = ?, tipo = ?, contenido = ?
      WHERE id_actividad = ?
    `).run(activity.titulo, activity.instrucciones, activity.minutos, activity.tipo, content, activityId);
    db.prepare('DELETE FROM pregunta WHERE id_actividad = ?').run(activityId);
  } else {
    const result = db.prepare(`
      INSERT INTO actividad (id_libro, titulo, instrucciones, minutos, tipo, contenido, id_usuario_creador)
      VALUES (?, ?, ?, ?, ?, ?, ?)
    `).run(bookId, activity.titulo, activity.instrucciones, activity.minutos,
      activity.tipo, content, ownerId);
    activityId = Number(result.lastInsertRowid);
  }

  const insertQuestion = db.prepare(`
    INSERT INTO pregunta (id_actividad, enunciado, tipo, orden)
    VALUES (?, ?, ?, ?)
  `);
  const insertAnswer = db.prepare(`
    INSERT INTO opcion (id_pregunta, texto, es_correcta, orden)
    VALUES (?, ?, 0, 1)
  `);
  activity.preguntas.forEach((question, index) => {
    const result = insertQuestion.run(activityId, question.prompt, question.type, index + 1);
    if (question.answer) insertAnswer.run(Number(result.lastInsertRowid), question.answer);
  });
}

function getCatalogOptions() {
  return {
    categories: db.prepare('SELECT id_categoria AS id, nombre FROM categoria ORDER BY nombre').all(),
    grades: db.prepare('SELECT id_grado AS id, nombre FROM grado ORDER BY id_grado').all()
  };
}

function getBooks() {
  return db.prepare(`
    SELECT
      l.id_libro,
      l.titulo,
      l.autor,
      l.id_categoria,
      l.ilustrador,
      l.portada_url,
      l.paginas,
      l.tipo_contenido,
      l.minutos_lectura,
      l.estado,
      l.descripcion,
      c.nombre AS categoria,
      g.nombre AS grado,
      lg.id_grado,
      (SELECT a.id_actividad FROM actividad a WHERE a.id_libro = l.id_libro AND a.fecha_eliminacion IS NULL ORDER BY a.id_actividad DESC LIMIT 1) AS id_actividad,
      (SELECT a.tipo FROM actividad a WHERE a.id_libro = l.id_libro AND a.fecha_eliminacion IS NULL ORDER BY a.id_actividad DESC LIMIT 1) AS actividad_tipo,
      (SELECT a.contenido FROM actividad a WHERE a.id_libro = l.id_libro AND a.fecha_eliminacion IS NULL ORDER BY a.id_actividad DESC LIMIT 1) AS actividad_contenido,
      (SELECT a.titulo FROM actividad a WHERE a.id_libro = l.id_libro AND a.fecha_eliminacion IS NULL ORDER BY a.id_actividad DESC LIMIT 1) AS actividad_titulo,
      (SELECT a.minutos FROM actividad a WHERE a.id_libro = l.id_libro AND a.fecha_eliminacion IS NULL ORDER BY a.id_actividad DESC LIMIT 1) AS actividad_minutos,
      (SELECT COUNT(*) FROM actividad a WHERE a.id_libro = l.id_libro AND a.fecha_eliminacion IS NULL) AS cantidad_actividades,
      (SELECT COUNT(*) FROM pregunta p JOIN actividad a ON a.id_actividad = p.id_actividad WHERE a.id_libro = l.id_libro AND a.fecha_eliminacion IS NULL) AS cantidad_preguntas
    FROM libro l
    LEFT JOIN categoria c ON c.id_categoria = l.id_categoria
    LEFT JOIN libro_grado lg ON lg.id_libro = l.id_libro
    LEFT JOIN grado g ON g.id_grado = lg.id_grado
    WHERE l.fecha_eliminacion IS NULL
    ORDER BY l.id_libro DESC
  `).all();
}

function getBook(id, activityId) {
  const bookId = requiredId(id, 'El libro');
  const book = db.prepare(`
    SELECT
      l.id_libro,
      l.id_categoria,
      l.titulo,
      l.autor,
      l.ilustrador,
      l.descripcion,
      l.portada_url,
      l.archivo_url,
      l.paginas,
      l.tipo_contenido,
      l.minutos_lectura,
      l.estado,
      c.nombre AS categoria,
      g.nombre AS grado,
      lg.id_grado
    FROM libro l
    LEFT JOIN categoria c ON c.id_categoria = l.id_categoria
    LEFT JOIN libro_grado lg ON lg.id_libro = l.id_libro
    LEFT JOIN grado g ON g.id_grado = lg.id_grado
    WHERE l.id_libro = ? AND l.fecha_eliminacion IS NULL
    ORDER BY lg.id_grado
    LIMIT 1
  `).get(bookId);

  if (!book) throw new Error('No se encontró el libro solicitado.');

  const pages = db.prepare(`
    SELECT orden, imagen_url, texto
    FROM pagina_libro
    WHERE id_libro = ?
    ORDER BY orden
  `).all(bookId);

  const activityRows = db.prepare(`
    SELECT id_actividad, titulo, instrucciones, minutos, tipo, contenido
    FROM actividad
    WHERE id_libro = ? AND fecha_eliminacion IS NULL
    ORDER BY id_actividad ASC
  `).all(bookId);

  if (!activityRows.length) {
    return { ...book, paginas_contenido: pages, activity: null, activities: [] };
  }

  const loadActivity = (activity) => {
    const questions = db.prepare(`
    SELECT
      p.id_pregunta,
      p.enunciado,
      p.tipo,
      COALESCE((
        SELECT o.texto FROM opcion o
        WHERE o.id_pregunta = p.id_pregunta AND o.es_correcta = 0
        ORDER BY o.orden
        LIMIT 1
      ), '') AS respuesta
    FROM pregunta p
    WHERE p.id_actividad = ?
    ORDER BY p.orden
    `).all(activity.id_actividad);
    return {
      ...activity,
      contenido: JSON.parse(activity.contenido || '[]'),
      preguntas: questions
    };
  };

  const activities = activityRows.map(loadActivity);
  const requestedActivityId = activityId ? Number(activityId) : null;
  const activity = requestedActivityId
    ? activities.find((item) => item.id_actividad === requestedActivityId) || activities[0]
    : activities[0];

  return {
    ...book,
    paginas_contenido: pages,
    activity,
    activities
  };
}

function saveBook(payload, activeUser) {
  if (!payload || typeof payload !== 'object') throw new Error('Los datos del libro no son válidos.');
  if (!activeUser?.id_usuario) throw new Error('Primero debes registrar un perfil de maestro.');

  const bookId = payload.id_libro == null || payload.id_libro === ''
    ? null
    : requiredId(payload.id_libro, 'El libro');
  const title = requiredText(payload.titulo, 'El título', 150);
  const author = requiredText(payload.autor, 'El autor', 120);
  const illustrator = optionalText(payload.ilustrador, 'El ilustrador', 120);
  const description = optionalText(payload.descripcion, 'La descripción', 305);
  const categoryId = requiredId(payload.id_categoria, 'La categoría');
  const gradeId = requiredId(payload.id_grado, 'El grado');
  const contentType = payload.tipo_contenido || 'pdf';
  if (!contentTypes.has(contentType)) throw new Error('El formato del libro no es válido.');
  const manualPages = payload.paginas_contenido;
  const pages = contentType === 'manual'
    ? requiredId(payload.paginas, 'El número de páginas')
    : optionalPositiveInteger(payload.paginas, 'El número de páginas');
  const readingMinutes = optionalPositiveInteger(payload.minutos_lectura, 'El tiempo de lectura');
  const state = payload.estado;
  if (!publicationStates.has(state)) throw new Error('El estado de publicación no es válido.');
  const cover = Object.hasOwn(payload, 'portada_url')
    ? assetValue(payload.portada_url, 'La portada', false)
    : undefined;
  const file = assetValue(payload.archivo_url, 'El archivo del libro', contentType === 'pdf' && !bookId);
  let normalizedPages = [];
  if (contentType === 'manual') {
    if (pages > 200 || !Array.isArray(manualPages) || manualPages.length !== pages) {
      throw new Error('El libro debe tener entre 1 y 200 páginas, con contenido para cada una.');
    }
    normalizedPages = manualPages.map((page, index) => ({
      image: assetValue(page?.imagen_url, `La imagen de la página ${index + 1}`, true),
      text: requiredText(page?.texto, `El texto de la página ${index + 1}`, 10000)
    }));
  }
  const hasActivityPayload = Object.hasOwn(payload, 'activity');
  const activityPayload = payload.activity;

  if (!db.prepare('SELECT 1 FROM categoria WHERE id_categoria = ?').get(categoryId)) {
    throw new Error('La categoría seleccionada no existe.');
  }
  if (!db.prepare('SELECT 1 FROM grado WHERE id_grado = ?').get(gradeId)) {
    throw new Error('El grado seleccionado no existe.');
  }
  if (activityPayload != null && typeof activityPayload !== 'object') {
    throw new Error('Los datos de la actividad no son válidos.');
  }

  const save = db.transaction(() => {
    let existing = null;
    if (bookId) {
      existing = db.prepare(`
        SELECT id_libro, portada_url, archivo_url FROM libro
        WHERE id_libro = ? AND fecha_eliminacion IS NULL
      `).get(bookId);
      if (!existing) throw new Error('No se encontró el libro que intentas editar.');
    }

    const coverUrl = cover === undefined ? existing?.portada_url || null : cover;
    const fileUrl = contentType === 'pdf' ? file || existing?.archivo_url || '' : '';

    let savedBookId = bookId;
    if (bookId) {
      db.prepare(`
        UPDATE libro
        SET id_categoria = ?, titulo = ?, autor = ?, ilustrador = ?, descripcion = ?,
            portada_url = ?, archivo_url = ?, tipo_contenido = ?, paginas = ?,
            minutos_lectura = ?, estado = ?
        WHERE id_libro = ?
      `).run(categoryId, title, author, illustrator, description, coverUrl, fileUrl,
        contentType, pages, readingMinutes, state, bookId);
    } else {
      const result = db.prepare(`
        INSERT INTO libro (
          id_categoria, titulo, autor, ilustrador, descripcion, portada_url, archivo_url,
          tipo_contenido, paginas, minutos_lectura, estado, id_usuario
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      `).run(categoryId, title, author, illustrator, description, coverUrl, fileUrl,
        contentType, pages, readingMinutes, state, activeUser.id_usuario);
      savedBookId = Number(result.lastInsertRowid);
    }

    db.prepare('DELETE FROM pagina_libro WHERE id_libro = ?').run(savedBookId);
    if (contentType === 'manual') {
      const insertPage = db.prepare(`
        INSERT INTO pagina_libro (id_libro, orden, imagen_url, texto)
        VALUES (?, ?, ?, ?)
      `);
      normalizedPages.forEach((page, index) => {
        insertPage.run(savedBookId, index + 1, page.image, page.text);
      });
    }

    db.prepare('DELETE FROM libro_grado WHERE id_libro = ?').run(savedBookId);
    db.prepare('INSERT INTO libro_grado (id_libro, id_grado) VALUES (?, ?)').run(savedBookId, gradeId);

    const currentActivity = db.prepare(`
      SELECT id_actividad FROM actividad
      WHERE id_libro = ? AND fecha_eliminacion IS NULL
      ORDER BY id_actividad DESC LIMIT 1
    `).get(savedBookId);

    if (!hasActivityPayload) {
      return savedBookId;
    }

    if (activityPayload == null) {
      if (currentActivity) {
        db.prepare('UPDATE actividad SET fecha_eliminacion = CURRENT_TIMESTAMP WHERE id_actividad = ?')
          .run(currentActivity.id_actividad);
      }
    } else {
      persistActivity(
        savedBookId,
        normalizeActivity(activityPayload),
        activeUser.id_usuario,
        currentActivity
      );
    }

    return savedBookId;
  });

  const savedId = save();
  return getBook(savedId);
}

function saveActivity(bookId, payload, activeUser) {
  const id = requiredId(bookId, 'El libro');
  const book = db.prepare(`
    SELECT id_libro FROM libro
    WHERE id_libro = ? AND fecha_eliminacion IS NULL
  `).get(id);
  if (!book) throw new Error('No se encontró el libro para esta actividad.');

  const ownerId = activeUser?.id_usuario
    || db.prepare('SELECT id_usuario FROM usuario WHERE es_sistema = 1 ORDER BY id_usuario LIMIT 1').get()?.id_usuario;
  if (!ownerId) throw new Error('Primero debes registrar un perfil de maestro.');

  const requestedActivityId = payload?.id_actividad
    ? Number(payload.id_actividad)
    : null;
  const currentActivity = requestedActivityId
    ? db.prepare(`
        SELECT id_actividad FROM actividad
        WHERE id_actividad = ? AND id_libro = ? AND fecha_eliminacion IS NULL
      `).get(requestedActivityId, id)
    : null;

  if (payload == null) {
    if (!requestedActivityId) return getBook(id);
    if (!currentActivity) return getBook(id);
    db.prepare('UPDATE actividad SET fecha_eliminacion = CURRENT_TIMESTAMP WHERE id_actividad = ?')
      .run(currentActivity.id_actividad);
    return getBook(id);
  }
  if (typeof payload !== 'object') throw new Error('Los datos de la actividad no son válidos.');

  const activity = normalizeActivity(payload);

  const save = db.transaction(() => {
    persistActivity(id, activity, ownerId, currentActivity);
  });
  save();
  return getBook(id);
}

function deleteBook(id) {
  const bookId = requiredId(id, 'El libro');
  const remove = db.transaction(() => {
    const book = db.prepare('SELECT id_libro FROM libro WHERE id_libro = ? AND fecha_eliminacion IS NULL')
      .get(bookId);
    if (!book) throw new Error('No se encontró el libro que intentas eliminar.');
    db.prepare(`
      UPDATE actividad SET fecha_eliminacion = CURRENT_TIMESTAMP
      WHERE id_libro = ? AND fecha_eliminacion IS NULL
    `).run(bookId);
    db.prepare('UPDATE libro SET fecha_eliminacion = CURRENT_TIMESTAMP WHERE id_libro = ?').run(bookId);
  });
  remove();
}

module.exports = { getBooks, getBook, getCatalogOptions, saveBook, saveActivity, deleteBook };
