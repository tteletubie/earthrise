# Neural narrator voices

Offline voices used by the book reader ("Escuchar página"). They run locally with
[sherpa-onnx](https://github.com/k2-fsa/sherpa-onnx) (`sherpa-onnx-node`, Apache-2.0); nothing is downloaded at runtime.

| Folder | Used by profiles | Voice | Model license | Dataset license |
| --- | --- | --- | --- | --- |
| `es_MX-claude-high/` | Femenina, Misteriosa | Piper `es_MX-claude-high` (Mexican Spanish, female) | MIT (Piper) | Apache-2.0 |
| `es_MX-ald-medium/` | Masculina, Terrorífica | Piper `es_MX-ald-medium` (Mexican Spanish, male) | MIT (Piper) | Unlicense |
| `espeak-ng-data/` | both | Spanish phonemizer data from eSpeak NG | GPL-3.0-or-later | — |

Each voice folder keeps its original `MODEL_CARD`.

## How these files were made

1. Downloaded `vits-piper-es_MX-claude-high` and `vits-piper-es_MX-ald-medium` (float32) from the
   sherpa-onnx `tts-models` release on GitHub.
2. Stored the weights as float16 to keep every file under 50 MB: each large float32 initializer became a
   float16 initializer followed by a `Cast` back to float32, so inference still runs in float32 and the
   output matches the original model. (The official fp16 exports do not load in sherpa-onnx 1.13.)
3. Kept only the Spanish files of `espeak-ng-data` (`phontab`, `phonindex`, `phondata`, `intonations`,
   `es_dict`, `lang/roa/es`, `lang/roa/es-419`). The phonemes are identical to the full data set.

If you replace a model, change `MODEL_VERSION` in `services/speech/neuralVoice.js` so cached audio is
regenerated.
