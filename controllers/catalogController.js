const { app, BrowserWindow, dialog, ipcMain } = require('electron');
const fs = require('node:fs/promises');
const path = require('node:path');
const { randomUUID } = require('node:crypto');
const { pathToFileURL } = require('node:url');
const CatalogModel = require('../models/catalogModel');
const UserModel = require('../models/userModel');

const assetTypes = {
  book: { extensions: ['pdf'], maxSize: 50 * 1024 * 1024, label: 'Documento PDF' },
  cover: { extensions: ['jpg', 'jpeg', 'png', 'webp'], maxSize: 10 * 1024 * 1024, label: 'Portada' },
  pageImage: { extensions: ['jpg', 'jpeg', 'png', 'webp'], maxSize: 10 * 1024 * 1024, label: 'Imagen de página' }
};

function registerCatalogController() {
  ipcMain.handle('catalog:options', async () => {
    try {
      return { success: true, data: CatalogModel.getCatalogOptions() };
    } catch (error) {
      console.error('[Catalog] Failed to load catalog options:', error);
      return { success: false, error: 'No se pudieron cargar las opciones del catálogo.' };
    }
  });

  ipcMain.handle('catalog:list', async () => {
    try {
      return { success: true, data: CatalogModel.getBooks() };
    } catch (error) {
      console.error('[Catalog] Failed to load books:', error);
      return { success: false, error: 'No se pudieron cargar los libros.' };
    }
  });

  ipcMain.handle('catalog:get', async (event, id, activityId) => {
    try {
      return { success: true, data: CatalogModel.getBook(id, activityId) };
    } catch (error) {
      return { success: false, error: error.message || 'No se pudo cargar el libro.' };
    }
  });

  ipcMain.handle('catalog:save', async (event, payload) => {
    try {
      const activeUser = UserModel.getActiveTeacher();
      const data = CatalogModel.saveBook(payload, activeUser);
      return { success: true, data };
    } catch (error) {
      return { success: false, error: error.message || 'No se pudieron guardar los cambios.' };
    }
  });

  ipcMain.handle('catalog:activity-save', async (event, bookId, payload) => {
    try {
      const activeUser = UserModel.getActiveTeacher();
      const data = CatalogModel.saveActivity(bookId, payload, activeUser);
      return { success: true, data };
    } catch (error) {
      return { success: false, error: error.message || 'No se pudo guardar la actividad.' };
    }
  });

  ipcMain.handle('catalog:delete', async (event, id) => {
    try {
      CatalogModel.deleteBook(id);
      return { success: true };
    } catch (error) {
      return { success: false, error: error.message || 'No se pudo eliminar el libro.' };
    }
  });

  ipcMain.handle('catalog:select-asset', async (event, type) => {
    try {
      const config = assetTypes[type];
      if (!config) throw new Error('El tipo de archivo solicitado no está permitido.');

      const window = BrowserWindow.fromWebContents(event.sender);
      const selection = await dialog.showOpenDialog(window, {
        properties: ['openFile'],
        filters: [{ name: config.label, extensions: config.extensions }]
      });
      if (selection.canceled) return { success: true, cancelled: true };

      const sourcePath = selection.filePaths[0];
      const stats = await fs.stat(sourcePath);
      if (!stats.isFile() || stats.size <= 0 || stats.size > config.maxSize) {
        throw new Error(`El archivo debe tener contenido y no superar ${Math.floor(config.maxSize / (1024 * 1024))} MB.`);
      }

      const extension = path.extname(sourcePath).toLowerCase();
      if (!config.extensions.includes(extension.slice(1))) {
        throw new Error('El formato del archivo no es compatible.');
      }

      const directory = path.join(app.getPath('userData'), 'catalog-assets');
      await fs.mkdir(directory, { recursive: true });
      const destinationPath = path.join(directory, `${randomUUID()}${extension}`);
      await fs.copyFile(sourcePath, destinationPath);

      return {
        success: true,
        data: {
          url: pathToFileURL(destinationPath).href,
          name: path.basename(sourcePath)
        }
      };
    } catch (error) {
      console.error('[Catalog] Failed to select asset:', error);
      return { success: false, error: error.message || 'No se pudo cargar el archivo.' };
    }
  });
}

module.exports = registerCatalogController;
