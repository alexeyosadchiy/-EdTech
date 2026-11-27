// Original, editable pixel maps. A dot is transparent. No imported art or fonts.
export const PALETTE = Object.freeze({
  K: '#11141e', C: '#202330', L: '#3d4254', V: '#5b6071',
  S: '#ffe0b5', H: '#d6a17e', B: '#5badff', W: '#fff0cb',
  R: '#c84956', r: '#8c3549', G: '#477b67', g: '#294e4b',
  A: '#e4b267', a: '#8e5c43', P: '#a987bd', T: '#7dc4be',
});

const idle = [
  '.....K..K.......',
  '....KK.KK.K.....',
  '....KKKKKKK.....',
  '...KKKKKKKKK....',
  '...KKKKKKKKK....',
  '...KKSSSSKKK....',
  '...KSSSSSSSK....',
  '...KSBSSBSSK....',
  '....SSSSSSH.....',
  '....HSSSSSH.....',
  '.....HHHHH......',
  '....KLSHLCK.....',
  '...KCLSWLCCK....',
  '..KCCLCWLCCCK...',
  '..KCCCLWLCCCK...',
  '..KCCCKWCCCCK...',
  '..KCCCKLCCCCK...',
  '..KCCCKLCCCCK...',
  '..KCCCKVCCCCK...',
  '..KCCCKLCCCCK...',
  '..KCCCKLCCCCK...',
  '..HCKCKLCKCHH...',
  '..HHKCKLCKCHH...',
  '....KCKLCKCK....',
  '...KCCKLCCCK....',
  '...KCCKLCCCCK...',
  '...KKKKKKKKKK...',
  '.....LK.KCL.....',
  '.....LK.KCL.....',
  '.....LK.KCL.....',
  '....KKK.KKKK....',
  '...KKKK.KKKKK...',
];

function patch(map, rows) {
  return Object.freeze(map.map((row, index) => rows[index] ?? row));
}

export const EDWARD = Object.freeze({
  idle0: Object.freeze(idle),
  win: patch(idle, {
    5: '.HHKKSSSSKKKHH..',
    6: '.HHKSSSSSSSKHH..',
    7: '.KKKSBSSBSSKKK..',
    8: '.KKKSSSSSSHKCK..',
    9: '..KCHSSSSSHCK...',
    10: '..KCCCHHHCCCK...',
    11: '...KCLSHLCCK....',
    12: '....CLSWLCC.....',
    13: '....CLCWLLCC....',
    14: '....CCLWLCC.....',
    15: '....CCKWCCC.....',
    16: '....CCKLCCC.....',
    17: '....CCKLCCC.....',
    18: '....CCKVCCC.....',
    19: '....CCKLCCC.....',
    20: '....CCKLCCC.....',
    21: '....CCKLCCC.....',
    22: '....CCKLCCC.....',
  }),
  hit: patch(idle, {
    7: '...KSKSSKSSK....',
    9: '....HSSKSSH.....',
    13: '.HHCCLCWLCCCHH..',
    14: '.HHCKCLWLCKCHH..',
    15: '..KK.CKWCC.KK...',
    16: '.....CKLCC......',
    17: '.....CKLCC......',
    18: '....KCKVCCK.....',
    19: '....KCKLCCK.....',
    20: '....KCKLCCK.....',
    21: '....KCKLCCK.....',
    22: '....KCKLCCK.....',
  }),
  idle1: patch(idle, {
    13: '...KCLCWLLCCK...',
    21: '..KCKCKLCKCKK...',
    22: '..HHKCKLCKCHH...',
    23: '..HHKCKLCKCHH...',
  }),
  hop0: patch(idle, {
    13: '..KCCLCWLCCCK...',
    14: '.KCCKCLWLCKCCK..',
    15: 'HCCK.CKWCC.KCCH.',
    16: 'HHK..CKLCC..KHH.',
    17: '.....CKLCC......',
    18: '....KCKVCCK.....',
    19: '....KCKLCCK.....',
    20: '....KCKLCCK.....',
    21: '....KCKLCCK.....',
    22: '....KCKLCCK.....',
    23: '...KCCKLCCCK....',
    24: '..KCCCKLCCCCK...',
    25: '.KCCCCKLCCCCCK..',
    26: '.KKKKKKKKKKKKK..',
    27: '....LK...KCL....',
    28: '...LK.....KCL...',
    29: '..KKK.....KKKK..',
    30: '..KKK......KKK..',
    31: '................',
  }),
  hop1: patch(idle, {
    21: '.HHCKCKLCKCHH...',
    22: '.HH.KCKLCKC.HH..',
    25: '..KCCCKLCCCCK...',
    26: '..KKKKKKKKKKK...',
    27: '....LK..KCL.....',
    28: '....LK...KCL....',
    29: '...KKK...KCL....',
    30: '..KKKK...KKKK...',
    31: '................',
  }),
});

// Bartenders: 24×32, original silhouettes based on Seva's sketch.
const bartender = [
  '........KKKKKK..........',
  '.......KKKKKKKK.........',
  '......KKKKKKKKKK........',
  '......KKSSSSSSKK........',
  '......KSSSSSSSSK........',
  '......KSSSSSSSSK........',
  '......KSKKSSKSSK........',
  '.......SKKSSSSS.........',
  '.......HSSSSSSH.........',
  '.......HSSKKSSH.........',
  '........HHHHHH..........',
  '........WSSSSW..........',
  '......WWWKWKWWW.........',
  '.....WWWVKKVWWWW........',
  '....WWWVVWWVVWWWW.......',
  '....WWWVVWWVVWWWW.......',
  '....WWKVVWWVVKWWW.......',
  '....WWKVVWWVVKWWW.......',
  '....WWKVVWWVVKWWW.......',
  '....WWKVVKLVVKWWW.......',
  '....WWKVVWWVVKWWW.......',
  '....HHKVVWWVVKHHH.......',
  '....HHKVVWWVVKHHH.......',
  '......KVVWWVVK..........',
  '......KVVWWVVK..........',
  '......KKKKKKKK..........',
  '.......KK..KK...........',
  '.......KK..KK...........',
  '.......KK..KK...........',
  '.......KK..KK...........',
  '......KKK..KKK..........',
  '.....KKKK..KKKK.........',
];

const secondBartender = patch(bartender, {
  0: '......K..K...K..........',
  1: '......KK.KK.KK.K........',
  2: '......KKKKKKKKKK........',
  3: '......KKKKKKKKKK........',
  4: '......KKSSSSSSKK........',
  5: '......KSKKSSKKSK........',
  6: '......KSSKSSKSSK........',
  7: '.......SSSSSSSS.........',
  8: '.......HSSKKSSH.........',
  9: '.......HSKSSKSH.........',
});

function bartenderFrames(body) {
  return Object.freeze({
    idle: Object.freeze(body),
    tv: patch(body, {
      4: '......KKKKKKKKSK........',
      5: '......KKKKKKKKSS........',
      6: '......KKKKKKKSKS........',
      7: '.......KKKKKSSS.........',
      8: '.......KKKKHSSH.........',
      9: '.......KKKKHSSH.........',
      12: '......WWWVVVWWW.........',
      13: '.....WWWVVVVWWWW........',
    }),
    windup: patch(body, {
      1: '.......KKKKKKKK....HHH..',
      2: '......KKKKKKKKKK...HHH..',
      3: '......KKSSSSSSKK...WWW..',
      4: '......KSSSSSSSSK...WWW..',
      5: '......KSSSSSSSSK...WWW..',
      6: '......KSKKSSKSSK...WWW..',
      7: '.......SKKSSSSS...WWW...',
      8: '.......HSSSSSSH..WWW....',
      9: '.......HSSKKSSH.WWW.....',
      10: '........HHHHHH.WWW......',
      11: '........WSSSSWWWW.......',
      12: '......WWWKWKWWWW........',
      13: '.....WWWVKKVWWW.........',
      14: '....WWWVVWWVVK..........',
      15: '....WWWVVWWVVK..........',
      16: '....WWKVVWWVVK..........',
      17: '....WWKVVWWVVK..........',
      18: '....WWKVVWWVVK..........',
      19: '....WWKVVKLVVK..........',
      20: '....WWKVVWWVVK..........',
      21: '....HHKVVWWVVK..........',
      22: '....HHKVVWWVVK..........',
    }),
    throw: patch(body, {
      11: '........WSSSSWWWWWWWHHH.',
      12: '......WWWKWKWWWWWWWWHHH.',
      13: '.....WWWVKKVWWW.........',
      14: '....WWWVVWWVVK..........',
      15: '....WWWVVWWVVK..........',
      16: '....WWKVVWWVVK..........',
      17: '....WWKVVWWVVK..........',
      18: '....WWKVVWWVVK..........',
      19: '....WWKVVKLVVK..........',
      20: '....WWKVVWWVVK..........',
      21: '....HHKVVWWVVK..........',
      22: '....HHKVVWWVVK..........',
    }),
  });
}

const leftFrames = bartenderFrames(bartender);
// Keep each face and hairstyle across poses, including the raised-arm frames.
const rightFrames = Object.fromEntries(Object.entries(bartenderFrames(secondBartender)).map(([pose, map]) => [pose,
  Object.freeze(map.map((row, y) => y <= 10 && pose !== 'tv' ? row.slice(0, 6) + secondBartender[y].slice(6, 16) + row.slice(16) : row)),
]));
export const BARTENDERS = Object.freeze([leftFrames, Object.freeze(rightFrames)]);

export const BONUS_SPRITES = Object.freeze({
  brezel: Object.freeze([
    '..AAA..AAA..', '.AaWA.AWAaA.', 'Aa..AAA..aAA', 'Aa..AAA..aAA',
    '.AaAAAAAaAA.', '..AAaaAAaA..', '..AA..AAaA..', '.AaA..AaAA..',
    '.AaAAAAaAA..', '..AAAAAAA...',
  ]),
  ball: Object.freeze([
    '...WWWW...', '..WKKWWW..', '.WWKKWWWW.', 'WWWWWWKKWW', 'WWKKWWKKWW',
    'WWKKWWWWWW', 'WWWWWWKKWW', '.WKKWWKKW.', '..KKWWWW..', '...WWWW...',
  ]),
  schal: Object.freeze([
    '.RRRRWWWWRRRR.', 'RRRRRWWWWRRRRR', 'RRRRRWWWWRRRRR',
    '.WWWRRRRWWW.RR', '.WWWRRRRWWW.RR', '.RRR........WW',
    '.RRR........WW', '.WWW........RR', '.WWW........RR',
    '.R.R........RR',
  ]),
});

export const DRINK_SPRITES = Object.freeze({
  cola: Object.freeze([
    '..WW..', '..aa..', '..aa..', '.aaaa.', '.aAaa.', '.aAaa.',
    '.aAaa.', '.aAaa.', '.aAaa.', '.aaaa.', '.aKaa.', '.KKKK.',
  ]),
  fanta: Object.freeze([
    '.WWWW.', 'AAAAAA', 'AWAAAA', 'AWAAAA', 'AWAAAA', 'AAAAAA', 'AAAAAA', '.aaaa.',
  ]),
  sprite: Object.freeze([
    '..WW..', '..GG..', '..GG..', '.GGGG.', '.GTGG.', '.GTGG.',
    '.GTGG.', '.GTGG.', '.GTGG.', '.GGGG.', '.GgGG.', '.gggg.',
  ]),
  apfelschorle: Object.freeze([
    'WWWWWWWW', 'W......W', 'WAAAAAAW', 'WAaAAWAW', 'WAAAAAAW', 'WAWAAAAW',
    'WAAAAAAW', 'WAAAWAAW', 'WAAAAAAW', '.WAAAAW.', '.WAAAAW.', '.WWWWWW.',
  ]),
});

function rotateQuarter(map) {
  return Object.freeze(Array.from({ length: map[0].length }, (_, x) => map.map(row => row[x]).reverse().join('')));
}
const can1 = rotateQuarter(DRINK_SPRITES.fanta);
const can2 = rotateQuarter(can1);
export const CAN_ROTATIONS = Object.freeze([DRINK_SPRITES.fanta, can1, can2, rotateQuarter(can2)]);

export const BOTTLE = Object.freeze([
  '..WW..', '..GG..', '..GG..', '.GGGG.', '.GTGG.', '.GTGG.',
  '.GWWG.', '.GWWG.', '.GgGG.', '.gggg.',
]);

export const FLAG = Object.freeze([
  Object.freeze([
    'RRRRRRRRRRrrrr......', 'RRRRRRRRRRRRRRrrrr..',
    'RRRRRRRRRRRRRRRRRRrr', 'RRRRRRRRRRRRRRRRRRrr',
    'WWWWWWWWWWRRRRRRRRrr', 'WWWWWWWWWWWWWWRRRRrr',
    'WWWWWWWWWWWWWWWWWWWW', 'WWWWWWWWWWWWWWWWWWWW',
    'rrrrRRRRRRWWWWWWWWWW', '....rrrrRRRRRRWWWWWW',
    '........rrrrRRRRRRrr', '............rrrrRRrr',
  ]),
  Object.freeze([
    '....rrrrRRRRRRrrrr..', 'rrrrRRRRRRRRRRRRRRrr',
    'RRRRRRRRRRRRRRRRRRrr', 'RRRRRRRRRRRRRRRRRRrr',
    'RRRRWWWWWWWWWWRRRRrr', 'WWWWWWWWWWWWWWWWWWWW',
    'WWWWWWWWWWWWWWWWWWWW', 'WWWWWWWWWWWWWWWWWWWW',
    'WWWWrrrrRRRRRRWWWWWW', 'rrrrRRRRRRRRRRrrrrWW',
    '....rrrrRRRRRRrrrr..', '........rrrrrr......',
  ]),
]);

// Original 5×7 alphabet, including lower case and German characters.
const glyphs = {
  ' ': '00000/00000/00000/00000/00000/00000/00000',
  A: '01110/10001/10001/11111/10001/10001/10001',
  B: '11110/10001/10001/11110/10001/10001/11110',
  C: '01111/10000/10000/10000/10000/10000/01111',
  D: '11110/10001/10001/10001/10001/10001/11110',
  E: '11111/10000/10000/11110/10000/10000/11111',
  F: '11111/10000/10000/11110/10000/10000/10000',
  G: '01111/10000/10000/10111/10001/10001/01111',
  H: '10001/10001/10001/11111/10001/10001/10001',
  I: '01110/00100/00100/00100/00100/00100/01110',
  J: '00111/00010/00010/00010/10010/10010/01100',
  K: '10001/10010/10100/11000/10100/10010/10001',
  L: '10000/10000/10000/10000/10000/10000/11111',
  M: '10001/11011/10101/10101/10001/10001/10001',
  N: '10001/11001/10101/10011/10001/10001/10001',
  O: '01110/10001/10001/10001/10001/10001/01110',
  P: '11110/10001/10001/11110/10000/10000/10000',
  Q: '01110/10001/10001/10001/10101/10010/01101',
  R: '11110/10001/10001/11110/10100/10010/10001',
  S: '01111/10000/10000/01110/00001/00001/11110',
  T: '11111/00100/00100/00100/00100/00100/00100',
  U: '10001/10001/10001/10001/10001/10001/01110',
  V: '10001/10001/10001/10001/10001/01010/00100',
  W: '10001/10001/10001/10101/10101/10101/01010',
  X: '10001/10001/01010/00100/01010/10001/10001',
  Y: '10001/10001/01010/00100/00100/00100/00100',
  Z: '11111/00001/00010/00100/01000/10000/11111',
  a: '00000/00000/01110/00001/01111/10001/01111',
  b: '10000/10000/10110/11001/10001/10001/11110',
  c: '00000/00000/01111/10000/10000/10000/01111',
  d: '00001/00001/01101/10011/10001/10001/01111',
  e: '00000/00000/01110/10001/11111/10000/01111',
  f: '00110/01001/01000/11100/01000/01000/01000',
  g: '00000/01111/10001/10001/01111/00001/01110',
  h: '10000/10000/10110/11001/10001/10001/10001',
  i: '00100/00000/01100/00100/00100/00100/01110',
  j: '00010/00000/00110/00010/00010/10010/01100',
  k: '10000/10000/10010/10100/11000/10100/10010',
  l: '01100/00100/00100/00100/00100/00100/01110',
  m: '00000/00000/11010/10101/10101/10101/10101',
  n: '00000/00000/10110/11001/10001/10001/10001',
  o: '00000/00000/01110/10001/10001/10001/01110',
  p: '00000/11110/10001/10001/11110/10000/10000',
  q: '00000/01111/10001/10001/01111/00001/00001',
  r: '00000/00000/10110/11001/10000/10000/10000',
  s: '00000/00000/01111/10000/01110/00001/11110',
  t: '01000/01000/11100/01000/01000/01001/00110',
  u: '00000/00000/10001/10001/10001/10011/01101',
  v: '00000/00000/10001/10001/10001/01010/00100',
  w: '00000/00000/10001/10001/10101/10101/01010',
  x: '00000/00000/10001/01010/00100/01010/10001',
  y: '00000/10001/10001/10001/01111/00001/01110',
  z: '00000/00000/11111/00010/00100/01000/11111',
  Ä: '01010/00000/01110/10001/11111/10001/10001',
  Ö: '01010/00000/01110/10001/10001/10001/01110',
  Ü: '01010/00000/10001/10001/10001/10001/01110',
  ä: '01010/00000/01110/00001/01111/10001/01111',
  ö: '01010/00000/01110/10001/10001/10001/01110',
  ü: '01010/00000/10001/10001/10001/10011/01101',
  ß: '01100/10010/10010/10100/10010/10001/10110',
  '0': '01110/10001/10011/10101/11001/10001/01110',
  '1': '00100/01100/00100/00100/00100/00100/01110',
  '2': '01110/10001/00001/00010/00100/01000/11111',
  '3': '11110/00001/00001/01110/00001/00001/11110',
  '4': '00010/00110/01010/10010/11111/00010/00010',
  '5': '11111/10000/10000/11110/00001/00001/11110',
  '6': '01110/10000/10000/11110/10001/10001/01110',
  '7': '11111/00001/00010/00100/01000/01000/01000',
  '8': '01110/10001/10001/01110/10001/10001/01110',
  '9': '01110/10001/10001/01111/00001/00001/01110',
  '.': '00000/00000/00000/00000/00000/00100/00100',
  ',': '00000/00000/00000/00000/00100/00100/01000',
  ':': '00000/00100/00100/00000/00100/00100/00000',
  '!': '00100/00100/00100/00100/00100/00000/00100',
  '?': '01110/10001/00001/00010/00100/00000/00100',
  '+': '00000/00100/00100/11111/00100/00100/00000',
  '-': '00000/00000/00000/01110/00000/00000/00000',
  '–': '00000/00000/00000/11111/00000/00000/00000',
  "'": '00100/00100/01000/00000/00000/00000/00000',
  '/': '00001/00001/00010/00100/01000/10000/10000',
  '←': '00000/00100/01000/11111/01000/00100/00000',
  '→': '00000/00100/00010/11111/00010/00100/00000',
};

export const FONT = Object.freeze(Object.fromEntries(Object.entries(glyphs).map(([letter, rows]) => [letter, Object.freeze(rows.split('/'))])));

export function drawSprite(ctx, map, x, y, palette = PALETTE, flip = false) {
  const width = map[0].length;
  for (let row = 0; row < map.length; row++) {
    for (let col = 0; col < width; col++) {
      const color = palette[map[row][col]];
      if (!color) continue;
      ctx.fillStyle = color;
      ctx.fillRect(Math.round(x) + (flip ? width - col - 1 : col), Math.round(y) + row, 1, 1);
    }
  }
}

export function textWidth(text, scale = 1) {
  return Math.max(0, Array.from(String(text)).length * 6 - 1) * scale;
}

export function drawText(ctx, text, x, y, color = PALETTE.W, scale = 1, align = 'left') {
  const width = textWidth(text, scale);
  let cursor = Math.round(x - (align === 'center' ? width / 2 : align === 'right' ? width : 0));
  ctx.fillStyle = color;
  for (const char of String(text)) {
    const glyph = FONT[char] ?? FONT['?'];
    glyph.forEach((row, gy) => {
      for (let gx = 0; gx < row.length; gx++) {
        if (row[gx] === '1') ctx.fillRect(cursor + gx * scale, Math.round(y) + gy * scale, scale, scale);
      }
    });
    cursor += 6 * scale;
  }
}
