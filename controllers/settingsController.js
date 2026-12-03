const { ipcMain } = require('electron');
const db = require('../database/connection');
const SettingsModel = require('../models/settingsModel');
const UserModel = require('../models/userModel');

function registerSettingsController() {
  ipcMain.handle('settings:update', async (event, payload) => {
    try {
      const nombre = payload?.nombre?.trim();
      const apellido = payload?.apellido?.trim();
      const grado = Number(payload?.grado);
      const nombreEscuela = payload?.nombreEscuela?.trim();
      const fraseEscuela = payload?.fraseEscuela?.trim() || '';

      if (!nombre || nombre.length > 80) {
        throw new Error('Escribe un nombre de maestro de hasta 80 caracteres.');
      }
      if (!apellido || apellido.length > 100) {
        throw new Error('Escribe un apellido de hasta 100 caracteres.');
      }
      if (!Number.isInteger(grado) || !UserModel.getGrades().some(({ id }) => id === grado)) {
        throw new Error('Selecciona un grado válido.');
      }
      if (!nombreEscuela || nombreEscuela.length > 100) {
        throw new Error('Escribe un nombre de escuela de hasta 100 caracteres.');
      }
      if (fraseEscuela.length > 160) {
        throw new Error('La frase de la escuela no puede superar 160 caracteres.');
      }

      const activeTeacher = UserModel.getActiveTeacher();
      if (!activeTeacher) {
        throw new Error('Primero completa el registro del maestro.');
      }

      db.transaction(() => {
        UserModel.updateTeacher({
          id_usuario: activeTeacher.id_usuario,
          nombre,
          apellido_paterno: apellido,
          id_grado: grado
        });
        SettingsModel.updateSchool({ nombre: nombreEscuela, frase: fraseEscuela });
      })();

      return {
        success: true,
        data: {
          usuario: UserModel.getActiveTeacher(),
          escuela: SettingsModel.getSchool()
        }
      };
    } catch (error) {
      return { success: false, error: error.message || 'No se pudo guardar la configuración.' };
    }
  });
}

module.exports = registerSettingsController;
