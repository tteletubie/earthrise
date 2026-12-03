const db = require('../database/connection');

class UserModel {
  static create({ nombre, apellido_paterno, id_grado }) {
    const stmt = db.prepare(`INSERT INTO usuario (nombre, apellido_paterno, id_grado) VALUES (?, ?, ?)`);
    const info = stmt.run(nombre, apellido_paterno, id_grado);
    console.log('Usuario creado:', { id_usuario: info.lastInsertRowid, nombre, apellido_paterno, id_grado });
    return { id_usuario: info.lastInsertRowid, nombre, apellido_paterno, id_grado };
  }

  static getActiveTeacher() {
    const stmt = db.prepare(`SELECT u.*, g.nombre AS grado_nombre FROM usuario u JOIN grado g ON u.id_grado = g.id_grado WHERE u.es_sistema = 0 ORDER BY u.id_usuario DESC LIMIT 1`);
    return stmt.get();
  }

  static getGrades() {
    return db.prepare('SELECT id_grado AS id, nombre FROM grado ORDER BY id_grado').all();
  }

  static updateTeacher({ id_usuario, nombre, apellido_paterno, id_grado }) {
    const stmt = db.prepare(`UPDATE usuario SET nombre = ?, apellido_paterno = ?, id_grado = ? WHERE id_usuario = ? AND es_sistema = 0`);
    const result = stmt.run(nombre, apellido_paterno, id_grado, id_usuario);
    if (result.changes !== 1) {
      throw new Error('No se pudo actualizar el perfil del maestro.');
    }
  }
}

module.exports = UserModel;
