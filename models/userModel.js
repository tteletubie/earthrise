const BaseModel = require('./baseModel');
const { Teacher, SystemUser } = require('./userEntities');

// UserModel inherits shared database behavior from BaseModel.
class UserModel extends BaseModel {
  static create({ nombre, apellido_paterno, id_grado }) {
    const stmt = UserModel.prepare(`INSERT INTO usuario (nombre, apellido_paterno, id_grado) VALUES (?, ?, ?)`);
    const info = stmt.run(nombre, apellido_paterno, id_grado);
    const teacher = new Teacher({
      id_usuario: Number(info.lastInsertRowid),
      nombre,
      apellido_paterno,
      id_grado
    });
    return teacher.toPlainObject();
  }

  static getActiveTeacher() {
    const row = UserModel.prepare(`SELECT u.*, g.nombre AS grado_nombre FROM usuario u JOIN grado g ON u.id_grado = g.id_grado WHERE u.es_sistema = 0 ORDER BY u.id_usuario DESC LIMIT 1`).get();
    if (!row) return null;

    // Polymorphism: a teacher and a system user share Person behavior but override getRole().
    const teacher = new Teacher(row);
    return { ...teacher.toPlainObject(), grado_nombre: row.grado_nombre };
  }

  static getSystemUser() {
    const row = UserModel.prepare(`SELECT * FROM usuario WHERE es_sistema = 1 ORDER BY id_usuario LIMIT 1`).get();
    return row ? new SystemUser(row).getId() : null;
  }

  static getGrades() {
    return UserModel.prepare('SELECT id_grado AS id, nombre FROM grado ORDER BY id_grado').all();
  }

  static updateTeacher({ id_usuario, nombre, apellido_paterno, id_grado }) {
    const stmt = UserModel.prepare(`UPDATE usuario SET nombre = ?, apellido_paterno = ?, id_grado = ? WHERE id_usuario = ? AND es_sistema = 0`);
    const result = stmt.run(nombre, apellido_paterno, id_grado, id_usuario);
    if (result.changes !== 1) {
      throw new Error('No se pudo actualizar el perfil del maestro.');
    }
  }
}

module.exports = UserModel;
