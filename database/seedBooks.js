const fs = require('node:fs');
const path = require('node:path');
const { pathToFileURL } = require('node:url');

const seedDirectory = path.join(__dirname, 'seeds');
const stories = fs.readdirSync(seedDirectory).filter((fileName) => fileName.endsWith('.json')).sort().map((fileName) => JSON.parse(fs.readFileSync(path.join(seedDirectory, fileName), 'utf8')));

function getAssetUrl(story, fileName) {
  const assetPath = path.join(__dirname, '..', 'assets', 'stories', story.key, fileName);
  if (!fs.existsSync(assetPath)) {
    throw new Error(`[Database] Missing seeded story asset: ${assetPath}`);
  }
  return pathToFileURL(assetPath).href;
}

function getOwnerId(db, gradeId) {
  const existingSystemUser = db.prepare(`SELECT id_usuario FROM usuario WHERE es_sistema = 1 ORDER BY id_usuario LIMIT 1`).get();
  if (existingSystemUser) return existingSystemUser.id_usuario;

  const realUser = db.prepare(`SELECT id_usuario FROM usuario WHERE es_sistema = 0 ORDER BY id_usuario DESC LIMIT 1`).get();
  if (realUser) return realUser.id_usuario;

  const result = db.prepare(`INSERT INTO usuario (nombre, apellido_paterno, id_grado, es_sistema)VALUES ('EarthRise', 'Biblioteca', ?, 1)`).run(gradeId);
  return Number(result.lastInsertRowid);
}

function seedActivities(db, bookId, story) {
  if (!Array.isArray(story.activities) || !story.activities.length) return;

  const ownerId = db.prepare(`SELECT id_usuario FROM usuario WHERE es_sistema = 1 ORDER BY id_usuario LIMIT 1`).get()
    || db.prepare(`SELECT id_usuario FROM usuario WHERE es_sistema = 0 ORDER BY id_usuario DESC LIMIT 1`).get();
  if (!ownerId) return;

  const titles = story.activities.map((activity) => activity.title);
  if (!titles.length) return;

  const placeholders = titles.map(() => '?').join(', ');
  db.prepare(`DELETE FROM actividad WHERE id_libro = ? AND titulo IN (${placeholders})`).run(bookId, ...titles);

  const insertActivity = db.prepare(`
    INSERT INTO actividad (id_libro, titulo, instrucciones, minutos, tipo, contenido, id_usuario_creador)
    VALUES (?, ?, ?, ?, ?, ?, ?)
  `);
  const insertQuestion = db.prepare(`
    INSERT INTO pregunta (id_actividad, enunciado, tipo, orden)
    VALUES (?, ?, ?, ?)
  `);
  const insertAnswer = db.prepare(`
    INSERT INTO opcion (id_pregunta, texto, es_correcta, orden)
    VALUES (?, ?, 0, 1)
  `);

  story.activities.forEach((activity) => {
    const type = activity.type;
    const content = ['memorama', 'vocabulario', 'ordena-historia'].includes(type)
      ? activity.content
      : [];
    const result = insertActivity.run(
      bookId,
      activity.title,
      activity.instructions,
      activity.minutes || 8,
      type,
      JSON.stringify(content),
      ownerId.id_usuario
    );
    const activityId = Number(result.lastInsertRowid);

    if (Array.isArray(activity.questions)) {
      activity.questions.forEach((question, index) => {
        const questionResult = insertQuestion.run(activityId, question.prompt, question.type || 'recordar', index + 1);
        if (question.answer) {
          insertAnswer.run(Number(questionResult.lastInsertRowid), question.answer);
        }
      });
    }
  });
}

function seedStory(db, story) {
  if (!story.key || !story.title || !story.author || !Array.isArray(story.pages) || !story.pages.length) {
    throw new Error(`[Database] Invalid story seed: ${story.title || 'unknown story'}`);
  }

  const coverUrl = getAssetUrl(story, story.cover);
  const pages = story.pages.map((page, index) => {
    if (!page.image || typeof page.text !== 'string' || !page.text.trim()) {
      throw new Error(`[Database] Invalid page ${index + 1} in seed: ${story.title}`);
    }
    return { imageUrl: getAssetUrl(story, page.image), text: page.text };
  });
  const category = db.prepare('SELECT id_categoria FROM categoria WHERE nombre = ?').get(story.category);
  const grade = db.prepare('SELECT id_grado FROM grado WHERE nombre = ?').get(story.grade);
  if (!category || !grade) {
    throw new Error(`[Database] Missing category or grade for seeded story: ${story.title}`);
  }

  const existing = db.prepare(`
    SELECT id_libro FROM libro
    WHERE titulo = ? AND autor = ? AND fecha_eliminacion IS NULL
    ORDER BY id_libro
    LIMIT 1
  `).get(story.title, story.author);

  let bookId;
  if (existing) {
    bookId = existing.id_libro;
    db.prepare(`UPDATE libro SET id_categoria = ?, ilustrador = ?, descripcion = ?, portada_url = ?,archivo_url = '', tipo_contenido = 'manual', paginas = ?, minutos_lectura = ?, estado = 'Publicado' WHERE id_libro = ?`).run(category.id_categoria, story.illustrator || null, story.description || null, coverUrl, pages.length, story.minutes, bookId);
  } else {
    const ownerId = getOwnerId(db, grade.id_grado);
    const result = db.prepare(`INSERT INTO libro (id_categoria, titulo, autor, ilustrador, descripcion, portada_url, archivo_url, tipo_contenido, paginas, minutos_lectura, estado, id_usuario) VALUES (?, ?, ?, ?, ?, ?, '', 'manual', ?, ?, 'Publicado', ?)`).run(category.id_categoria, story.title, story.author, story.illustrator || null,
      story.description || null, coverUrl, pages.length, story.minutes, ownerId);
    bookId = Number(result.lastInsertRowid);
  }

  db.prepare('DELETE FROM pagina_libro WHERE id_libro = ?').run(bookId);
  const insertPage = db.prepare(`INSERT INTO pagina_libro (id_libro, orden, imagen_url, texto) VALUES (?, ?, ?, ?)`);
  pages.forEach((page, index) => {
    insertPage.run(bookId, index + 1, page.imageUrl, page.text);
  });

  db.prepare('DELETE FROM libro_grado WHERE id_libro = ?').run(bookId);
  db.prepare('INSERT INTO libro_grado (id_libro, id_grado) VALUES (?, ?)').run(bookId, grade.id_grado);
  db.prepare('INSERT OR IGNORE INTO libro_seed (seed_key, id_libro) VALUES (?, ?)').run(story.key, bookId);
  seedActivities(db, bookId, story);
}

function seedBooks(db) {
  const seed = db.transaction(() => {
    for (const story of stories) {
      const alreadySeeded = db.prepare(`
        SELECT l.id_libro
        FROM libro_seed ls
        JOIN libro l ON l.id_libro = ls.id_libro
        WHERE ls.seed_key = ? AND l.fecha_eliminacion IS NULL
      `).get(story.key);
      if (!alreadySeeded) {
        seedStory(db, story);
      } else {
        seedActivities(db, alreadySeeded.id_libro, story);
      }
    }
  });

  seed();
}

module.exports = seedBooks;
