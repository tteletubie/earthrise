// Offline neural narrator (Piper voices through sherpa-onnx).
// Synthesis runs in a utility process that starts on the first request and is reused until
// the voice changes or it has been idle for a while.
// Generated audio is cached in userData so the same page plays instantly the next time.
const { app, utilityProcess } = require('electron');
const crypto = require('node:crypto');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

// Change this when a model, a profile or the text preparation changes, so old cached audio is not reused.
const MODEL_VERSION = 'piper-es_MX-claude-high+ald-medium-w16/1';
const CACHE_MAX_BYTES = 200 * 1024 * 1024;
const REQUEST_TIMEOUT_MS = 60 * 1000;
// The voice process is closed after this long without requests to give its memory back.
const IDLE_SHUTDOWN_MS = 3 * 60 * 1000;
const MAX_WORKER_CRASHES = 2;

// Packaged builds keep native-readable files outside app.asar.
const voicesRoot = path.join(__dirname, '..', '..', 'assets', 'voices').replace(`app.asar${path.sep}`, `app.asar.unpacked${path.sep}`);

const VOICES = {
  female: { folder: 'es_MX-claude-high', file: 'es_MX-claude-high.onnx', speakerId: 0 },
  male: { folder: 'es_MX-ald-medium', file: 'es_MX-ald-medium.onnx', speakerId: 0 }
};

// mysterious and horror only change rate, pauses and the model's expressiveness (noise) settings:
// no pitch shifting or effects, so they stay pleasant for children.
const PROFILES = {
  female: { voice: 'female', speedFactor: 1, pauseScale: 1, noiseScale: 0.667, noiseScaleW: 0.8 },
  male: { voice: 'male', speedFactor: 1, pauseScale: 1, noiseScale: 0.667, noiseScaleW: 0.8 },
  mysterious: { voice: 'female', speedFactor: 0.88, pauseScale: 1.35, noiseScale: 0.55, noiseScaleW: 0.9 },
  horror: { voice: 'male', speedFactor: 0.82, pauseScale: 1.6, noiseScale: 0.75, noiseScaleW: 0.9 }
};

const VOICE_NAMES = [
  { id: 'female', name: 'Femenina cálida' },
  { id: 'male', name: 'Masculina profunda' },
  { id: 'mysterious', name: 'Misteriosa' },
  { id: 'horror', name: 'Terrorífica' }
];

let worker = null;
let workerVoiceKey = null;
let workerCrashes = 0;
let idleTimer = null;
let currentRequest = null;
// Requests run one at a time: the worker reads one page after another anyway.
let queue = Promise.resolve();
const stoppedWorkers = new WeakSet();

function voiceFiles(voiceId) {
  const voice = VOICES[voiceId];
  return {
    model: path.join(voicesRoot, voice.folder, voice.file),
    tokens: path.join(voicesRoot, voice.folder, 'tokens.txt'),
    dataDir: path.join(voicesRoot, 'espeak-ng-data')
  };
}

function missingFiles() {
  const files = Object.keys(VOICES).flatMap((voiceId) => Object.values(voiceFiles(voiceId)));
  return files.filter((file) => !fs.existsSync(file));
}

function isAvailable() {
  return workerCrashes < MAX_WORKER_CRASHES && missingFiles().length === 0;
}

function finishRequest(error, wav) {
  if (!currentRequest) return;
  const { resolve, reject, timer } = currentRequest;
  currentRequest = null;
  clearTimeout(timer);
  if (error) reject(error);
  else resolve(wav);
}

function startWorker(voiceKey) {
  const child = utilityProcess.fork(path.join(__dirname, 'neuralVoiceWorker.js'), [], {
    serviceName: 'EarthRise narrador',
    stdio: 'inherit'
  });
  child.on('message', ({ success, wavBase64, error }) => {
    if (success) finishRequest(null, Buffer.from(wavBase64, 'base64'));
    else finishRequest(new Error(error));
  });
  child.on('exit', (code) => {
    if (stoppedWorkers.has(child)) return;
    workerCrashes += 1;
    console.warn(`[voz] El proceso de voz terminó inesperadamente (código ${code}).`);
    if (worker === child) worker = null;
    finishRequest(new Error(`El proceso de voz terminó (código ${code}).`));
  });
  worker = child;
  workerVoiceKey = voiceKey;
  return child;
}

function stop() {
  clearTimeout(idleTimer);
  if (!worker) return;
  stoppedWorkers.add(worker);
  worker.kill();
  worker = null;
  workerVoiceKey = null;
  finishRequest(new Error('El proceso de voz se cerró.'));
}

function runInWorker(request) {
  clearTimeout(idleTimer);
  // A model's memory is only given back when its process ends, so a different voice
  // (or different voice settings) gets a fresh worker instead of a second model.
  const voiceKey = JSON.stringify(request.voice);
  if (worker && workerVoiceKey !== voiceKey) stop();
  const child = worker || startWorker(voiceKey);

  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => {
      workerCrashes += 1;
      finishRequest(new Error('El motor de voz tardó demasiado.'));
      stop();
    }, REQUEST_TIMEOUT_MS);
    currentRequest = { resolve, reject, timer };
    child.postMessage({ request });
  }).finally(() => {
    if (worker) idleTimer = setTimeout(stop, IDLE_SHUTDOWN_MS);
  });
}

function cacheDirectory() {
  return path.join(app.getPath('userData'), 'voice-cache');
}

function cacheKey(text, profile, speed) {
  return crypto.createHash('sha256')
    .update(JSON.stringify(['neural', MODEL_VERSION, text, profile, speed]))
    .digest('hex');
}

function readCache(key) {
  const file = path.join(cacheDirectory(), `${key}.wav`);
  try {
    const wav = fs.readFileSync(file);
    const now = new Date();
    fs.utimesSync(file, now, now);
    return wav;
  } catch {
    return null;
  }
}

// Keeps the cache under CACHE_MAX_BYTES by deleting the least recently played files.
function writeCache(key, wav) {
  try {
    const directory = cacheDirectory();
    fs.mkdirSync(directory, { recursive: true });
    fs.writeFileSync(path.join(directory, `${key}.wav`), wav);

    const files = fs.readdirSync(directory)
      .filter((name) => name.endsWith('.wav'))
      .map((name) => {
        const file = path.join(directory, name);
        const stats = fs.statSync(file);
        return { file, size: stats.size, used: stats.mtimeMs };
      })
      .sort((first, second) => second.used - first.used);

    let total = 0;
    for (const entry of files) {
      total += entry.size;
      if (total > CACHE_MAX_BYTES) fs.rmSync(entry.file, { force: true });
    }
  } catch (error) {
    console.warn('[voz] No se pudo guardar el audio en caché:', error.message);
  }
}

function synthesize(text, profileId, speed) {
  if (!isAvailable()) {
    const missing = missingFiles();
    return Promise.reject(new Error(missing.length
      ? `Faltan archivos del modelo de voz: ${missing.join(', ')}`
      : 'El motor de voz neuronal se desactivó tras varios fallos.'));
  }

  const profileKey = PROFILES[profileId] ? profileId : 'female';
  const key = cacheKey(text, profileKey, speed);
  const cached = readCache(key);
  if (cached) return Promise.resolve(cached);

  const profile = PROFILES[profileKey];
  const request = {
    text,
    speed: speed * profile.speedFactor,
    pauseScale: profile.pauseScale,
    voice: {
      ...voiceFiles(profile.voice),
      speakerId: VOICES[profile.voice].speakerId,
      noiseScale: profile.noiseScale,
      noiseScaleW: profile.noiseScaleW,
      numThreads: Math.max(1, Math.min(4, os.availableParallelism() - 1))
    }
  };

  const result = queue.then(() => runInWorker(request));
  queue = result.catch(() => {});
  return result.then((wav) => {
    writeCache(key, wav);
    return wav;
  });
}

module.exports = { synthesize, isAvailable, stop, VOICE_NAMES };
