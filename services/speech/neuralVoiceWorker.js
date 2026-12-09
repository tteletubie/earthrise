// Runs inside an Electron utility process (see neuralVoice.js), so neural synthesis
// never blocks the main process or the UI, and a native crash cannot take the app down.
const sherpaOnnx = require('sherpa-onnx-node');
const { prepareNarration } = require('./textNormalizer');

// The main process starts a new worker whenever the model or its settings change
// (that is the only reliable way to give the memory back), so one worker keeps one model.
let loadedModel = null;
let loadedModelKey = null;

function getModel(voice) {
  const key = JSON.stringify(voice);
  if (loadedModelKey === key) return loadedModel;

  loadedModel = new sherpaOnnx.OfflineTts({
    model: {
      vits: {
        model: voice.model,
        tokens: voice.tokens,
        dataDir: voice.dataDir,
        noiseScale: voice.noiseScale,
        noiseScaleW: voice.noiseScaleW
      },
      numThreads: voice.numThreads,
      provider: 'cpu',
      debug: false
    },
    maxNumSentences: 1
  });
  loadedModelKey = key;
  return loadedModel;
}

function toWav(chunks, sampleRate) {
  const totalSamples = chunks.reduce((total, chunk) => total + chunk.length, 0);
  const wav = Buffer.alloc(44 + totalSamples * 2);
  wav.write('RIFF', 0, 'ascii');
  wav.writeUInt32LE(36 + totalSamples * 2, 4);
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
  wav.writeUInt32LE(totalSamples * 2, 40);

  let offset = 44;
  for (const chunk of chunks) {
    for (let index = 0; index < chunk.length; index += 1) {
      const sample = Math.max(-1, Math.min(1, chunk[index]));
      wav.writeInt16LE(Math.round(sample * 32767), offset);
      offset += 2;
    }
  }
  return wav;
}

function synthesize({ text, voice, speed, pauseScale }) {
  const model = getModel(voice);
  const sampleRate = model.sampleRate;
  const chunks = [];

  for (const sentence of prepareNarration(text)) {
    // Electron forbids native (external) buffers, so ask sherpa-onnx to copy the samples.
    const audio = model.generate({ text: sentence.text, sid: voice.speakerId, speed, enableExternalBuffer: false });
    if (audio.samples.length) chunks.push(audio.samples);
    const pauseMs = sentence.pauseAfterMs * pauseScale;
    if (pauseMs > 0) chunks.push(new Float32Array(Math.round((sampleRate * pauseMs) / 1000)));
  }

  if (!chunks.length) throw new Error('El texto no tiene nada que leer.');
  return toWav(chunks, sampleRate);
}

process.parentPort.on('message', ({ data }) => {
  try {
    const wavBase64 = synthesize(data.request).toString('base64');
    process.parentPort.postMessage({ success: true, wavBase64 });
  } catch (error) {
    process.parentPort.postMessage({ success: false, error: error.message || String(error) });
  }
});
