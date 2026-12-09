// Prepares Spanish (Mexico) book text for the neural narrator.
// It never changes the stored text: it only builds a list of sentences to speak,
// each one tagged with the pause that should follow it.

const UNITS = ['cero', 'uno', 'dos', 'tres', 'cuatro', 'cinco', 'seis', 'siete', 'ocho', 'nueve',
  'diez', 'once', 'doce', 'trece', 'catorce', 'quince', 'dieciséis', 'diecisiete', 'dieciocho', 'diecinueve',
  'veinte', 'veintiuno', 'veintidós', 'veintitrés', 'veinticuatro', 'veinticinco', 'veintiséis', 'veintisiete',
  'veintiocho', 'veintinueve'];
const TENS = ['', '', 'veinte', 'treinta', 'cuarenta', 'cincuenta', 'sesenta', 'setenta', 'ochenta', 'noventa'];
const HUNDREDS = ['', 'ciento', 'doscientos', 'trescientos', 'cuatrocientos', 'quinientos', 'seiscientos',
  'setecientos', 'ochocientos', 'novecientos'];

const ORDINAL_UNITS = ['', 'primer', 'segund', 'tercer', 'cuart', 'quint', 'sext', 'séptim', 'octav', 'noven'];
const ORDINAL_TENS = ['', 'décim', 'vigésim', 'trigésim', 'cuadragésim', 'quincuagésim', 'sexagésim',
  'septuagésim', 'octogésim', 'nonagésim'];

// Nouns ending in -a that are masculine, so "1 día" stays "un día".
const MASCULINE_A_NOUNS = new Set(['día', 'días', 'mapa', 'mapas', 'planeta', 'planetas', 'problema', 'problemas',
  'idioma', 'idiomas', 'clima', 'climas', 'sistema', 'sistemas', 'tema', 'temas', 'programa', 'programas',
  'poema', 'poemas', 'cometa', 'cometas', 'tranvía', 'tranvías', 'sofá', 'sofás']);
// Common feminine nouns that do not end in -a.
const FEMININE_NOUNS = new Set(['vez', 'veces', 'noche', 'noches', 'mujer', 'mujeres', 'flor', 'flores',
  'gente', 'nube', 'nubes', 'llave', 'llaves', 'calle', 'calles', 'tarde', 'tardes', 'parte', 'partes',
  'luz', 'luces', 'voz', 'voces', 'nariz', 'raíz', 'raíces', 'ciudad', 'ciudades', 'serpiente', 'serpientes',
  'especie', 'especies', 'hoja', 'hojas', 'leche', 'mano', 'manos', 'piel', 'sal', 'red', 'redes',
  'canción', 'canciones', 'estación', 'estaciones', 'lección', 'lecciones', 'imagen', 'imágenes']);

function isFeminineNoun(word) {
  if (!word) return false;
  const lower = word.toLowerCase();
  if (MASCULINE_A_NOUNS.has(lower)) return false;
  if (FEMININE_NOUNS.has(lower)) return true;
  if (/(aba|aban|ía|ían)$/.test(lower)) return false;
  return /(a|as|ión|iones|dad|dades|tud|tudes)$/.test(lower);
}

function belowThousand(value, feminine) {
  if (value < 30) {
    if (feminine && value === 1) return 'una';
    if (feminine && value === 21) return 'veintiuna';
    return UNITS[value];
  }
  if (value < 100) {
    const tens = Math.floor(value / 10);
    const unit = value % 10;
    if (!unit) return TENS[tens];
    return `${TENS[tens]} y ${unit === 1 && feminine ? 'una' : UNITS[unit]}`;
  }
  if (value === 100) return 'cien';
  const hundreds = Math.floor(value / 100);
  const rest = value % 100;
  let hundredsWord = HUNDREDS[hundreds];
  if (feminine && hundreds > 1) hundredsWord = hundredsWord.replace(/os$/, 'as');
  return rest ? `${hundredsWord} ${belowThousand(rest, feminine)}` : hundredsWord;
}

// "uno" becomes "un" when a noun follows ("veintiún años", "un millón").
function apocopate(words) {
  return words.replace(/veintiuno$/, 'veintiún').replace(/(^|\s)uno$/, '$1un');
}

function numberToWords(value, { feminine = false, beforeNoun = false } = {}) {
  if (!Number.isFinite(value)) return '';
  if (value < 0) return `menos ${numberToWords(-value, { feminine, beforeNoun })}`;
  if (value === 0) return 'cero';
  if (value >= 1e12) return String(value);

  const millions = Math.floor(value / 1e6);
  const thousands = Math.floor((value % 1e6) / 1000);
  const rest = value % 1000;
  const parts = [];

  if (millions) {
    parts.push(millions === 1 ? 'un millón' : `${apocopate(belowThousand(millions, false))} millones`);
  }
  if (thousands) {
    parts.push(thousands === 1 ? 'mil' : `${apocopate(belowThousand(thousands, feminine))} mil`);
  }
  if (rest) {
    const words = belowThousand(rest, feminine);
    parts.push(beforeNoun && !feminine ? apocopate(words) : words);
  }
  return parts.join(' ');
}

function ordinalToWords(value, feminine) {
  const ending = feminine ? 'a' : 'o';
  if (value <= 0 || value >= 100) return numberToWords(value, { feminine });
  if (value === 1 && !feminine) return 'primero';
  if (value === 3 && !feminine) return 'tercero';
  const tens = Math.floor(value / 10);
  const unit = value % 10;
  const unitWord = unit ? `${ORDINAL_UNITS[unit]}${unit === 1 || unit === 3 ? (feminine ? 'a' : 'o') : ending}` : '';
  if (!tens) return unitWord;
  const tensWord = `${ORDINAL_TENS[tens]}${ending}`;
  return unit ? `${tensWord} ${unitWord}` : tensWord;
}

// An abbreviation that ends a sentence keeps its period, so the sentence still ends there.
const ABBREVIATIONS = [
  [/\ba\.\s?C\.(?=\s+[A-ZÁÉÍÓÚÜÑ¿¡]|\s*$)/g, 'antes de Cristo.'],
  [/\bd\.\s?C\.(?=\s+[A-ZÁÉÍÓÚÜÑ¿¡]|\s*$)/g, 'después de Cristo.'],
  [/\betc\.(?=\s+[A-ZÁÉÍÓÚÜÑ¿¡]|\s*$)/g, 'etcétera.'],
  [/\ba\.\s?C\./g, 'antes de Cristo'],
  [/\bd\.\s?C\./g, 'después de Cristo'],
  [/\bp\.\s?ej\./gi, 'por ejemplo'],
  [/\betc\./g, 'etcétera'],
  [/\baprox\./gi, 'aproximadamente'],
  [/\bSr\./g, 'señor'],
  [/\bSra\./g, 'señora'],
  [/\bSrta\./g, 'señorita'],
  [/\bDr\./g, 'doctor'],
  [/\bDra\./g, 'doctora'],
  [/\bProf\./g, 'profesor'],
  [/\bUd\./g, 'usted'],
  [/\bUds\./g, 'ustedes'],
  [/\bEE\.\s?UU\./g, 'Estados Unidos'],
  [/\bnúm\./gi, 'número'],
  [/\bpág\./gi, 'página']
];

const UNITS_AFTER_NUMBER = {
  km: 'kilómetros', m: 'metros', cm: 'centímetros', mm: 'milímetros',
  kg: 'kilos', g: 'gramos', l: 'litros', h: 'horas', min: 'minutos', s: 'segundos',
  'km/h': 'kilómetros por hora'
};

function parseNumber(raw) {
  // Thousands with commas or spaces (1,000 / 1 000) and decimals with a point (3.5), as used in Mexico.
  const compact = raw.replace(/[\s,](?=\d{3}\b)/g, '');
  return Number(compact);
}

function decimalToWords(raw) {
  const [integerPart, decimalPart] = raw.split('.');
  const integerWords = numberToWords(Number(integerPart));
  const decimalWords = decimalPart.length <= 2 && !decimalPart.startsWith('0')
    ? numberToWords(Number(decimalPart))
    : decimalPart.split('').map((digit) => UNITS[Number(digit)]).join(' ');
  return `${integerWords} punto ${decimalWords}`;
}

function expandNumbers(text) {
  let result = text;

  // Temperatures: 30 °C, -5°C
  result = result.replace(/(-?\d+(?:\.\d+)?)\s?°\s?([CF])\b/g, (match, number, scale) => {
    const words = number.includes('.') ? decimalToWords(number.replace('-', '')) : numberToWords(Math.abs(Number(number)));
    return `${number.startsWith('-') ? 'menos ' : ''}${words} grados ${scale === 'C' ? 'centígrados' : 'Fahrenheit'}`;
  });

  // Ordinals: 5°, 5º, 5.°, 1.er, 3er, 2ª, 2.ª
  result = result.replace(/\b(\d{1,2})\.?(°|º|ª|er\b|ero\b|era\b|o\b|a\b)(?=[\s,.;:!?)]|$)/g, (match, number, mark) => {
    const value = Number(number);
    const feminine = mark === 'ª' || mark === 'a' || mark === 'era';
    if (mark === 'er') return value === 1 ? 'primer' : value === 3 ? 'tercer' : ordinalToWords(value, false);
    if ((mark === 'o' || mark === 'a') && value > 20) return match;
    return ordinalToWords(value, feminine);
  });

  // Remaining degree signs are angles or temperatures without a scale.
  result = result.replace(/(\d+)\s?°/g, (match, number) => `${numberToWords(Number(number))} grados`);

  // Percentages.
  result = result.replace(/(\d+(?:\.\d+)?)\s?%/g, (match, number) => `${number.includes('.') ? decimalToWords(number) : numberToWords(Number(number))} por ciento`);

  // Number + unit (10 cm, 15 km/h).
  result = result.replace(/(\d+(?:[.,]\d+)?)\s?(km\/h|km|cm|mm|kg|min|m|g|l|h|s)\b(?!\.\w)/g, (match, number, unit) => {
    const value = number.includes('.') ? decimalToWords(number) : numberToWords(parseNumber(number), { beforeNoun: true });
    if (number === '1' && UNITS_AFTER_NUMBER[unit].endsWith('s')) {
      return `un ${UNITS_AFTER_NUMBER[unit].replace(/s$/, '').replace('kilómetro por hora', 'kilómetro por hora')}`;
    }
    return `${value} ${UNITS_AFTER_NUMBER[unit]}`;
  });

  // Plain numbers, with gender taken from the next word ("21 niñas" -> "veintiuna niñas").
  result = result.replace(/\d{1,3}(?:[,\s]\d{3})+(?:\.\d+)?|\d+\.\d+|\d+/g, (match, offset, whole) => {
    const nextWord = (whole.slice(offset + match.length).match(/^\s+([A-Za-zÁÉÍÓÚÜÑáéíóúüñ]+)/) || [])[1];
    if (match.includes('.') && !/[,\s]/.test(match)) return decimalToWords(match);
    const value = parseNumber(match);
    // Four-digit numbers without separators are usually years: always masculine ("mil ochocientos diez").
    const looksLikeYear = /^\d{4}$/.test(match);
    return numberToWords(value, { feminine: !looksLikeYear && isFeminineNoun(nextWord), beforeNoun: Boolean(nextWord) });
  });

  return result;
}

function normalizePunctuation(text) {
  return text
    .replace(/\r\n?/g, '\n')
    .replace(/[«»“”„"]/g, '')
    .replace(/[‘’‚]/g, "'")
    .replace(/(^|\s)'|'(?=\s|[.,;:!?]|$)/g, '$1')
    .replace(/…|\.{3,}/g, '…')
    // Dialogue dashes: "—Hola —dijo—. Ven" -> "Hola, dijo. Ven"
    .replace(/[—–]|(?<=\s)-(?=\s)|^-(?=\S)/gm, ' — ')
    .replace(/(^|\n)[ \t]*—\s*/g, '$1')
    .replace(/([.,;:!?¡¿…])\s*—\s*/g, '$1 ')
    .replace(/\s*—\s*(?=[.,;:!?…])/g, '')
    .replace(/\s*—\s*/g, ', ')
    .replace(/[ \t]+/g, ' ')
    .replace(/ +([.,;:!?…])/g, '$1')
    .replace(/([!?…])[.,]/g, '$1')
    .replace(/,\s*,/g, ',')
    .replace(/([¡¿])\s+/g, '$1');
}

// Splits a paragraph into sentences. A sentence only ends at . ! ? … when the next
// word starts a new sentence (capital letter or ¿ ¡), so "—¿Vienes? —preguntó" stays together.
function splitSentences(paragraph) {
  const sentences = [];
  const pattern = /[^.!?…]+(?:[.!?…]+|$)/g;
  let buffer = '';
  let match;
  while ((match = pattern.exec(paragraph)) && match[0]) {
    buffer += match[0];
    const rest = paragraph.slice(pattern.lastIndex);
    const nextStartsSentence = /^\s*($|[¡¿A-ZÁÉÍÓÚÜÑ0-9])/.test(rest);
    if (/[.!?…]\s*$/.test(buffer) && nextStartsSentence) {
      sentences.push(buffer.trim());
      buffer = '';
    }
  }
  if (buffer.trim()) sentences.push(buffer.trim());
  return sentences;
}

const SENTENCE_PAUSE_MS = 320;
const ELLIPSIS_PAUSE_MS = 450;
const PARAGRAPH_PAUSE_MS = 650;
const CLAUSE_PAUSE_MS = 120;
// The voice model needs memory in proportion to the length of what it reads at once,
// so long sentences are read in clauses of at most this size (keeps it near 400 MB).
const MAX_CHUNK_LENGTH = 120;

// Splits a long sentence at the last ; : or , that fits, or at a space if there is none.
function splitLongSentence(sentence) {
  const chunks = [];
  let rest = sentence;
  while (rest.length > MAX_CHUNK_LENGTH) {
    const window = rest.slice(0, MAX_CHUNK_LENGTH);
    let cut = Math.max(window.lastIndexOf('; '), window.lastIndexOf(': '), window.lastIndexOf(', '));
    if (cut < MAX_CHUNK_LENGTH / 3) cut = window.lastIndexOf(' ');
    if (cut <= 0) break;
    const hasPunctuation = /[;:,]/.test(rest[cut]);
    chunks.push({ text: rest.slice(0, cut + (hasPunctuation ? 1 : 0)).trim(), pauseAfterMs: hasPunctuation ? CLAUSE_PAUSE_MS : 0 });
    rest = rest.slice(cut + 1).trim();
  }
  chunks.push({ text: rest, pauseAfterMs: null });
  return chunks;
}

/**
 * Turns a book page into speakable sentences.
 * @param {string} text Original page text (not modified).
 * @returns {{ text: string, pauseAfterMs: number }[]}
 */
function prepareNarration(text) {
  const normalized = normalizePunctuation(String(text || ''));
  const paragraphs = normalized.split(/\n\s*\n|\n/).map((paragraph) => paragraph.trim()).filter(Boolean);
  const items = [];

  paragraphs.forEach((paragraph, paragraphIndex) => {
    let expanded = paragraph;
    for (const [pattern, replacement] of ABBREVIATIONS) expanded = expanded.replace(pattern, replacement);
    expanded = expandNumbers(expanded);

    const sentences = splitSentences(expanded);
    sentences.forEach((sentence, sentenceIndex) => {
      const lastInParagraph = sentenceIndex === sentences.length - 1;
      const isLast = lastInParagraph && paragraphIndex === paragraphs.length - 1;
      let pauseAfterMs = SENTENCE_PAUSE_MS;
      if (sentence.endsWith('…')) pauseAfterMs = ELLIPSIS_PAUSE_MS;
      if (lastInParagraph) pauseAfterMs = PARAGRAPH_PAUSE_MS;
      if (isLast) pauseAfterMs = 0;
      const speakable = sentence.replace(/…/g, '...').replace(/^[,;:\s]+/, '').trim();
      for (const chunk of splitLongSentence(speakable)) {
        if (/[A-Za-zÁÉÍÓÚÜÑáéíóúüñ0-9]/.test(chunk.text)) {
          items.push({ text: chunk.text, pauseAfterMs: chunk.pauseAfterMs ?? pauseAfterMs });
        }
      }
    });
  });

  return items;
}

module.exports = { prepareNarration, numberToWords, ordinalToWords };
