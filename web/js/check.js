// Сравнивает ответ ученика с эталоном: регистр, пунктуация, сокращения
// и британское или американское написание не считаются ошибкой.
const SPELLING = {
  realize: 'realise', realized: 'realised', apologize: 'apologise', apologized: 'apologised',
  organize: 'organise', color: 'colour', favorite: 'favourite', neighbor: 'neighbour',
  neighbors: 'neighbours', traveling: 'travelling', traveled: 'travelled', center: 'centre',
  recognize: 'recognise', emphasize: 'emphasise', ok: 'okay', mum: 'mom', mums: 'moms',
};

const words = (text) =>
  text.toLowerCase().replace(/[’‘`´]/g, "'").replace(/[^\p{L}\p{N}'\s]/gu, ' ')
    .split(/\s+/).map((w) => w.replace(/^'+|'+$/g, '')).filter(Boolean);

// 's и 'd неоднозначны (is / has / чей-то, would / had), поэтому каждое слово
// превращается в список возможных полных форм.
function expand(word) {
  if (SPELLING[word]) return [SPELLING[word]];
  const fixed = { "can't": 'can not', cannot: 'can not', "won't": 'will not', "shan't": 'shall not', "let's": 'let us' }[word];
  if (fixed) return [fixed];
  if (word.endsWith("n't")) return [`${word.slice(0, -3)} not`];
  const [stem, end] = [word.slice(0, word.lastIndexOf("'")), word.slice(word.lastIndexOf("'") + 1)];
  if (!word.includes("'")) return [word];
  if (end === 'm') return [`${stem} am`];
  if (end === 're') return [`${stem} are`];
  if (end === 've') return [`${stem} have`];
  if (end === 'll') return [`${stem} will`];
  if (end === 's') return [word, `${stem} is`, `${stem} has`];
  if (end === 'd') return [`${stem} would`, `${stem} had`];
  return [word];
}

function variants(text) {
  let list = [''];
  for (const word of words(text)) {
    list = list.flatMap((head) => expand(word).map((tail) => `${head} ${tail}`));
    if (list.length > 256) list.length = 256;
  }
  return list.map((v) => v.trim());
}

export function sameAnswer(given, expected) {
  const right = new Set(variants(expected));
  return variants(given).some((v) => v !== '' && right.has(v));
}

export const isCorrect = (exercise, given) =>
  exercise.type === 'choice'
    ? given === exercise.answers[0]
    : exercise.answers.some((answer) => sameAnswer(given, answer));

// Слово из карточки: «to go to work» можно ввести без to, «letter» с артиклем.
export function isWordCorrect(en, given) {
  const strip = (s) => s.replace(/^\s*(to|an?|the)\s+/i, '');
  return sameAnswer(strip(given), strip(en));
}
