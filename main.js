const { app, BrowserWindow, Menu, ipcMain, nativeImage } = require('electron');
const path = require('node:path');
const fs = require('node:fs');
const nunjucks = require('nunjucks');
const registerUserController = require('./controllers/userController');
const registerSettingsController = require('./controllers/settingsController');
const registerBackupController = require('./controllers/backupController');
const registerCatalogController = require('./controllers/catalogController');
const UserModel = require('./models/userModel');
const SettingsModel = require('./models/settingsModel');
const CatalogModel = require('./models/catalogModel');

if (process.platform === 'darwin') {
  Menu.setApplicationMenu(Menu.buildFromTemplate([
    { role: 'appMenu' },
    { role: 'editMenu' }
  ]));
} else {
  Menu.setApplicationMenu(null);
}

if (process.platform === 'win32') {
  app.setAppUserModelId('com.earthrise.desktop');
}

const viewsRoot = path.join(__dirname, 'views');
const allowedTemplates = new Set([
  'home/home.njk',
  'admin/books_admin/books_admin.njk',
  'admin/activities_admin/activities_admin.njk',
  'book_detail/book_detail.njk',
  'admin/activity_form/activity_form.html',
  'projection/projection.njk',
  'reading_session/reading_session.html',
  'activity_students/activity_students.html',
  'pages/home.njk'
]);

const templateShells = {
  'home/home.njk': {
    rootClass: 'biblioteca-del-maestro',
    activeNav: 'library',
    breadcrumbCurrent: 'Biblioteca escolar'
  },
  'admin/books_admin/books_admin.njk': {
    rootClass: 'administracin-de-libros',
    activeNav: 'books',
    breadcrumbParent: 'Administración',
    breadcrumbParentHref: '#admin',
    breadcrumbCurrent: 'Libros'
  },
  'admin/activities_admin/activities_admin.njk': {
    rootClass: 'administracin-de-actividades',
    activeNav: 'activities',
    breadcrumbParent: 'Administración',
    breadcrumbParentHref: '#admin',
    breadcrumbCurrent: 'Actividades'
  },
  'book_detail/book_detail.njk': {
    rootClass: 'detalle-del-libro',
    activeNav: 'library',
    fallbackInitials: 'MG',
    fallbackName: 'María García',
    fallbackRole: 'Maestro · 2.º A',
    breadcrumbParent: 'Biblioteca escolar',
    breadcrumbParentHref: '#home',
    breadcrumbCurrent: 'Detalle del libro'
  },
  'admin/activity_form/activity_form.html': {
    rootClass: 'formulario-de-libro-y-activida',
    activeNav: 'books',
    breadcrumbParent: 'Administración',
    breadcrumbParentHref: '#admin',
    breadcrumbCurrent: 'Actividad'
  },
  'projection/projection.njk': {
    rootClass: 'lectura-en-proyeccin',
    activeNav: 'library',
    hideTopBar: true,
    hideSidebar: true,
    fallbackInitials: 'MG',
    fallbackName: 'María García',
    fallbackRole: 'Maestro · 2.º A',
    breadcrumbCurrent: 'Biblioteca escolar'
  },
  'reading_session/reading_session.html': {
    rootClass: 'actividad-de-comprensin',
    activeNav: 'library',
    fallbackInitials: 'MG',
    fallbackName: 'María García',
    fallbackRole: 'Maestro · 2.º A',
    breadcrumbParent: 'Biblioteca escolar',
    breadcrumbParentHref: '#home',
    breadcrumbCurrent: 'Lectura'
  },
  'activity_students/activity_students.html': {
    rootClass: 'actividad-en-proyeccin',
    activeNav: 'library',
    hideTopBar: true,
    hideSidebar: true,
    fallbackInitials: 'MG',
    fallbackName: 'María García',
    fallbackRole: 'Maestro · 2.º A',
    breadcrumbParent: 'Biblioteca escolar',
    breadcrumbParentHref: '#home',
    breadcrumbCurrent: 'Actividad'
  },
  'pages/home.njk': {
    rootClass: 'biblioteca-del-maestro',
    activeNav: 'library',
    breadcrumbCurrent: 'Biblioteca escolar'
  }
};

const nunjucksEnvironment = nunjucks.configure(viewsRoot, { autoescape: true });

function verifyTemplates() {
  for (const templateName of allowedTemplates) {
    const templatePath = path.join(viewsRoot, templateName);
    if (!fs.existsSync(templatePath)) {
      throw new Error(`The permitted template is missing.: ${templateName}`);
    }
    nunjucksEnvironment.getTemplate(templateName, true);
  }
}

ipcMain.handle('templates:render', async (event, templateName, bookId, mode) => {
  try {
    if (typeof templateName !== 'string') {
      throw new Error('The template name must be a string.');
    }
    if (!allowedTemplates.has(templateName)) {
      throw new Error('Template not permitted.');
    }

    const activeUser = UserModel.getActiveTeacher();
    const shell = { ...templateShells[templateName] };
    if (templateName === 'admin/activity_form/activity_form.html' && mode === 'activity') {
      shell.activeNav = 'activities';
    }
    const context = {
      usuario: activeUser || null,
      configuracion: SettingsModel.getSchool(),
      grados: UserModel.getGrades(),
      shell
    };
    if (templateName === 'home/home.njk') {
      context.libros = CatalogModel.getBooks().filter((book) => book.estado === 'Publicado');
      context.opcionesCatalogo = CatalogModel.getCatalogOptions();
    } else if ([
      'book_detail/book_detail.njk',
      'projection/projection.njk',
      'reading_session/reading_session.html',
      'activity_students/activity_students.html'
    ].includes(templateName)) {
      context.libro = CatalogModel.getBook(bookId);
    }
    const html = nunjucks.render(templateName, {
      ...context
    });
    return { success: true, html };
  } catch (error) {
    return { success: false, error: error.message || 'The template could not be rendered.' };
  }
});

const createWindow = () => {
  const window = new BrowserWindow({
    width: 800,
    height: 600,
    minWidth: 320,
    minHeight: 240,
    backgroundColor: '#f5f5f5',
    icon: path.join(__dirname, 'assets', process.platform === 'win32' ? 'icon.ico' : 'icon.png'),
    autoHideMenuBar: true,
    webPreferences: {
      contextIsolation: true,
      nodeIntegration: false,
      preload: path.join(__dirname, 'preload.js'),
    }
  });

  if (process.platform !== 'darwin') {
    window.setMenu(null);
  }
  window.loadFile(path.join(__dirname, 'index.html'));
};

app.whenReady().then(() => {
  if (process.platform === 'darwin') {
    app.dock.setIcon(nativeImage.createFromPath(path.join(__dirname, 'assets', 'icon.png')));
  }
  verifyTemplates();
  registerUserController();
  registerSettingsController();
  registerBackupController();
  registerCatalogController();
  createWindow();

  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) {
      createWindow();
    }
  });
});

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') {
    app.quit();
  }
});