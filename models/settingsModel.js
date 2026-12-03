const db = require('../database/connection');

class SettingsModel {
  static getSchool() {
    const rows = db.prepare(`
      SELECT clave, valor
      FROM configuracion
      WHERE clave IN ('nombre_escuela', 'frase_escuela')
    `).all();
    const settings = Object.fromEntries(rows.map(({ clave, valor }) => [clave, valor]));
    return {
      nombre: settings.nombre_escuela ?? 'Primaria Los Encinos',
      frase: settings.frase_escuela ?? 'Un libro, muchas formas de aprender.'
    };
  }

  static updateSchool({ nombre, frase }) {
    const update = db.prepare(`
      INSERT INTO configuracion (clave, valor)
      VALUES (?, ?)
      ON CONFLICT(clave) DO UPDATE SET valor = excluded.valor
    `);
    update.run('nombre_escuela', nombre);
    update.run('frase_escuela', frase);
  }
}

module.exports = SettingsModel;
