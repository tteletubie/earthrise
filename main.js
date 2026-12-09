const { app, BrowserWindow, Menu, ipcMain, nativeImage } = require('electron');
const path = require('node:path');
const fs = require('node:fs');
const os = require('node:os');
const { execFile, spawn } = require('node:child_process');
const nunjucks = require('nunjucks');
const registerUserController = require('./controllers/userController');
const registerSettingsController = require('./controllers/settingsController');
const registerBackupController = require('./controllers/backupController');
const registerCatalogController = require('./controllers/catalogController');
const UserModel = require('./models/userModel');
const SettingsModel = require('./models/settingsModel');
const CatalogModel = require('./models/catalogModel');
const neuralVoice = require('./services/speech/neuralVoice');

// Narrator engine: 'neural' (offline Piper voices in assets/voices) or 'legacy' (system voice, then eSpeak NG).
// If the neural engine fails or its model files are missing, narration falls back to 'legacy' on its own.
// The EARTHRISE_VOICE_ENGINE environment variable overrides this value without editing code.
const VOICE_ENGINE = process.env.EARTHRISE_VOICE_ENGINE || 'neural';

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
  'reader/reader.njk',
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
  'reader/reader.njk': {
    rootClass: 'reader-layout',
    activeNav: 'library',
    hideTopBar: true,
    hideSidebar: true,
    fallbackInitials: 'MG',
    fallbackName: 'María García',
    fallbackRole: 'Maestro · 2.º A',
    breadcrumbCurrent: 'Lector inmersivo'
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

let espeakWorkerPromise = null;

function getEspeakWorker() {
  if (!espeakWorkerPromise) {
    espeakWorkerPromise = (async () => {
      const { default: createEspeak } = await import('@echogarden/espeak-ng-emscripten');
      const packageRoot = path.join(__dirname, 'node_modules', '@echogarden', 'espeak-ng-emscripten');
      const espeakModule = await createEspeak({
        locateFile: (fileName) => path.join(packageRoot, fileName)
      });
      return new espeakModule.eSpeakNGWorker();
    })().catch((error) => {
      espeakWorkerPromise = null;
      throw error;
    });
  }
  return espeakWorkerPromise;
}

function pcmToWav(chunks, sampleRate) {
  const totalSamples = chunks.reduce((total, chunk) => total + chunk.length, 0);
  const dataSize = totalSamples * 2;
  const wav = Buffer.alloc(44 + dataSize);
  wav.write('RIFF', 0, 'ascii');
  wav.writeUInt32LE(36 + dataSize, 4);
  wav.write('WAVE', 8, 'ascii');
  wav.write('fmt ', 12, 'ascii');
  wav.writeUInt32LE(16, 16);
  wav.writeUInt16LE(1, 20);
  wav.writeUInt16LE(1, 22);
  wav.writeUInt32LE(sampleRate, 24);
  wav.writeUInt32LE(sampleRate * 2, 28);
  wav.writeUInt16LE(2, 32);
  wav.writeUInt16LE(16, 34);
  wav.write('data', 36, 'ascii');
  wav.writeUInt32LE(dataSize, 40);

  let offset = 44;
  for (const chunk of chunks) {
    for (let index = 0; index < chunk.length; index += 1) {
      wav.writeInt16LE(chunk[index], offset);
      offset += 2;
    }
  }
  return wav;
}

function runProcess(command, args, options = {}) {
  return new Promise((resolve, reject) => {
    const child = spawn(command, args, { ...options, windowsHide: true });
    const stdout = [];
    const stderr = [];
    child.stdout?.on('data', (chunk) => stdout.push(chunk));
    child.stderr?.on('data', (chunk) => stderr.push(chunk));
    child.on('error', reject);
    child.on('close', (code) => {
      if (code === 0) resolve(Buffer.concat(stdout).toString('utf8'));
      else reject(new Error(Buffer.concat(stderr).toString('utf8') || `${command} terminó con código ${code}`));
    });
  });
}

async function synthesizeWithNativeVoice(text, profile, speed) {
  const tempDirectory = fs.mkdtempSync(path.join(os.tmpdir(), 'earthrise-voice-'));
  const wavPath = path.join(tempDirectory, 'speech.wav');
  const wordsPerMinute = Math.round(145 * speed);

  if (process.platform === 'win32') {
    const scriptPath = path.join(tempDirectory, 'speech.ps1');
    const textPath = path.join(tempDirectory, 'speech.txt');
    fs.writeFileSync(textPath, text, 'utf8');
    const genders = profile === 'female' || profile === 'mysterious'
      ? 'Female'
      : 'Male';
    const age = 'Adult';
    const script = `
Add-Type -AssemblyName System.Speech
$synth = New-Object System.Speech.Synthesis.SpeechSynthesizer
try {
  $synth.SelectVoiceByHints([System.Speech.Synthesis.VoiceGender]::${genders}, [System.Speech.Synthesis.VoiceAge]::${age}, 0, [System.Globalization.CultureInfo]::GetCultureInfo('es-MX'))
} catch {}
$synth.Rate = ${profile === 'horror' ? -5 : profile === 'mysterious' ? -3 : 0}
$synth.SetOutputToWaveFile(${JSON.stringify(wavPath)})
$synth.Speak([IO.File]::ReadAllText(${JSON.stringify(textPath)}, [Text.Encoding]::UTF8))
$synth.Dispose()
`;
    fs.writeFileSync(scriptPath, script, 'utf16le');
    await runProcess('powershell.exe', ['-NoProfile', '-ExecutionPolicy', 'Bypass', '-File', scriptPath]);
  } else if (process.platform === 'darwin') {
    let voiceName = profile === 'female' || profile === 'mysterious' ? 'Monica' : 'Diego';
    try {
      const voices = await runProcess('say', ['-v', '?']);
      const lines = voices.split(/\r?\n/).filter(Boolean);
      const matching = lines.find((line) => /^(Monica|Paulina|Mónica|Diego|Jorge)\b/i.test(line) && /es[_-]/i.test(line))
        || lines.find((line) => /es[_-]/i.test(line));
      if (matching) voiceName = matching.trim().split(/\s{2,}|\t/)[0];
    } catch {}
    await runProcess('say', ['-v', voiceName, '-r', String(wordsPerMinute), '-o', wavPath, text]);
  } else {
    const rhvoiceClient = await new Promise((resolve) => execFile('sh', ['-c', 'command -v RHVoice-test || command -v rhvoice-test'], (error, stdout) => resolve(error ? null : stdout.trim())));
    if (rhvoiceClient) {
      const rhvoiceVoice = profile === 'female' || profile === 'mysterious'
        ? 'Leticia-F123'
        : 'Mateo';
      const textPath = path.join(tempDirectory, 'speech.txt');
      fs.writeFileSync(textPath, text, 'utf8');
      const pitch = profile === 'horror' ? '-12' : profile === 'mysterious' ? '-8' : profile === 'male' ? '-5' : '5';
      const rate = Math.round(85 * speed);
      await runProcess(rhvoiceClient, ['-p', rhvoiceVoice, '-r', String(rate), '-t', pitch, '-q', 'excellent', '-o', wavPath, '-i', textPath]);
    } else {
      const espeak = await new Promise((resolve) => execFile('sh', ['-c', 'command -v espeak-ng || command -v espeak'], (error, stdout) => resolve(error ? null : stdout.trim())));
      if (espeak) {
        const pitch = profile === 'horror' ? '20' : profile === 'mysterious' ? '35' : profile === 'male' ? '40' : '55';
        await runProcess(espeak, ['-v', 'es', '-s', String(wordsPerMinute), '-p', pitch, '-w', wavPath, text]);
      } else {
        fs.rmSync(tempDirectory, { recursive: true, force: true });
        return null;
      }
    }
  }

  if (!fs.existsSync(wavPath)) {
    fs.rmSync(tempDirectory, { recursive: true, force: true });
    return null;
  }
  const wav = fs.readFileSync(wavPath);
  fs.rmSync(tempDirectory, { recursive: true, force: true });
  return wav;
}

ipcMain.handle('speech:voices', async () => {
  if (VOICE_ENGINE === 'neural' && neuralVoice.isAvailable()) {
    return neuralVoice.VOICE_NAMES.map((voice) => ({ ...voice, engine: 'Neuronal' }));
  }

  const voices = [];
  if (process.platform === 'linux') {
    const rhvoiceClient = await new Promise((resolve) => execFile('sh', ['-c', 'command -v RHVoice-test || command -v rhvoice-test'], (error, stdout) => resolve(error ? null : stdout.trim())));
    if (rhvoiceClient) {
      voices.push({ id: 'female', name: 'Femenina Leticia', engine: 'RHVoice' });
      voices.push({ id: 'male', name: 'Masculina Mateo', engine: 'RHVoice' });
      voices.push({ id: 'mysterious', name: 'Misteriosa Leticia', engine: 'RHVoice' });
      voices.push({ id: 'horror', name: 'Terrorífica Mateo', engine: 'RHVoice' });
    }
  }
  if (voices.length === 0) {
    voices.push({ id: 'female', name: 'Femenina', engine: 'Sistema' });
    voices.push({ id: 'male', name: 'Masculina', engine: 'Sistema' });
    voices.push({ id: 'mysterious', name: 'Misteriosa', engine: 'Sistema' });
    voices.push({ id: 'horror', name: 'Terrorífica', engine: 'Sistema' });
  }
  return voices;
});

async function synthesizeWithLegacyEngine(data, text, profile, speed) {
  const nativeWav = await synthesizeWithNativeVoice(text, profile, speed);
  if (nativeWav) return { success: true, wavBase64: nativeWav.toString('base64') };

  const worker = await getEspeakWorker();
  const profiles = {
    female: { variant: 'f3', pitch: 55, rate: 50, range: 45 },
    male: { variant: 'm3', pitch: 38, range: 50 },
    mysterious: { variant: 'f2', pitch: 30, range: 58 },
    horror: { variant: 'm3', pitch: 18, range: 72 }
  };
  const profileSettings = profiles[profile] || profiles.female;
  const rate = Math.round((profileSettings.rate || 48) * speed);
  worker.set_voice('es-419', profileSettings.variant, profileSettings.pitch, rate, profileSettings.range);
  const wordsPerMinute = Math.round(145 * speed);
  worker.set_rate(Math.max(90, Math.min(220, wordsPerMinute)));

  const chunks = [];
  await new Promise((resolve, reject) => {
    worker.synthesize(String(data?.text || ''), (audio) => {
      if (audio.length) chunks.push(audio);
      else resolve();
      return false;
    });
  });

  const wav = pcmToWav(chunks, worker.get_samplerate());
  return { success: true, wavBase64: wav.toString('base64') };
}

ipcMain.handle('speech:synthesize', async (event, data) => {
  try {
    const text = String(data?.text || '').trim();
    const profile = String(data?.profile || 'female');
    const speed = Math.max(0.75, Math.min(1.5, Number(data?.speed) || 1));

    if (VOICE_ENGINE === 'neural') {
      try {
        const wav = await neuralVoice.synthesize(text, profile, speed);
        return { success: true, wavBase64: wav.toString('base64') };
      } catch (error) {
        console.warn('[voz] El motor neuronal falló; se usa el motor anterior:', error.message);
      }
    }

    return await synthesizeWithLegacyEngine(data, text, profile, speed);
  } catch (error) {
    return { success: false, error: error.message || 'No se pudo generar la voz local.' };
  }
});

function verifyTemplates() {
  for (const templateName of allowedTemplates) {
    const templatePath = path.join(viewsRoot, templateName);
    if (!fs.existsSync(templatePath)) {
      throw new Error(`The permitted template is missing.: ${templateName}`);
    }
    nunjucksEnvironment.getTemplate(templateName, true);
  }
}

ipcMain.handle('templates:render', async (event, templateName, bookId, mode, activityId) => {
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
      'reader/reader.njk',
      'reading_session/reading_session.html',
      'activity_students/activity_students.html'
    ].includes(templateName)) {
      context.libro = CatalogModel.getBook(bookId, activityId);
    }

    const adminHref = shell.breadcrumbParentHref || '#admin';
    const bookHref = `#book?bookId=${encodeURIComponent(bookId)}`;
    if (templateName === 'book_detail/book_detail.njk') {
      shell.breadcrumbItems = [
        { label: 'Biblioteca escolar', href: '#home' },
        { label: 'Detalle del libro' }
      ];
    } else if (templateName === 'reading_session/reading_session.html') {
      shell.breadcrumbItems = [
        { label: 'Biblioteca escolar', href: '#home' },
        { label: 'Detalle del libro', href: bookHref },
        { label: 'Ver actividad' }
      ];
    } else if (templateName === 'admin/activity_form/activity_form.html') {
      const activityMode = mode === 'activity';
      shell.breadcrumbItems = [
        { label: 'Administración', href: adminHref },
        {
          label: activityMode ? 'Actividades' : 'Libros',
          href: activityMode ? '#activities-admin' : '#books-admin'
        },
        { label: activityMode ? 'Editar actividad' : 'Editar libro' }
      ];
    } else {
      shell.breadcrumbItems = [
        ...(shell.breadcrumbParent
          ? [{ label: shell.breadcrumbParent, href: shell.breadcrumbParentHref }]
          : []),
        { label: shell.breadcrumbCurrent }
      ];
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

app.on('will-quit', () => {
  neuralVoice.stop();
});

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') {
    app.quit();
  }
});