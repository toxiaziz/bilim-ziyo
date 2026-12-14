/* ============================================================
   Builds js/i18n.data.js from lang/uz.json and lang/ru.json.
   Usage: node tools/build-i18n.js
   ============================================================ */
'use strict';

const fs = require('fs');
const path = require('path');

const root = path.join(__dirname, '..');
const LANGS = ['uz', 'ru'];

function read(lang) {
  const file = path.join(root, 'lang', lang + '.json');
  return JSON.parse(fs.readFileSync(file, 'utf8'));
}

function flatten(obj, prefix, out) {
  Object.keys(obj).forEach((key) => {
    const value = obj[key];
    const full = prefix ? prefix + '.' + key : key;
    if (value && typeof value === 'object' && !Array.isArray(value)) flatten(value, full, out);
    else out.push(full);
  });
  return out;
}

const data = {};
const keys = {};
LANGS.forEach((lang) => {
  data[lang] = read(lang);
  keys[lang] = flatten(data[lang], '', []).sort();
});

/* Report keys that exist in one dictionary but not in the other */
const base = keys[LANGS[0]];
LANGS.slice(1).forEach((lang) => {
  const missing = base.filter((k) => !keys[lang].includes(k));
  const extra = keys[lang].filter((k) => !base.includes(k));
  if (missing.length) console.warn(`[i18n] ${lang}.json yetishmayotgan kalitlar: ${missing.join(', ')}`);
  if (extra.length) console.warn(`[i18n] ${lang}.json ortiqcha kalitlar: ${extra.join(', ')}`);
});

const banner = `/* AUTO-GENERATED FILE - qo'lda tahrirlamang.
   Manba: lang/uz.json va lang/ru.json. Qayta yig'ish: node tools/build-i18n.js */
`;
const target = path.join(root, 'js', 'i18n.data.js');
fs.writeFileSync(target, banner + 'window.I18N_DATA = ' + JSON.stringify(data, null, 2) + ';\n', 'utf8');
console.log('[i18n] js/i18n.data.js yozildi (' + LANGS.join(', ') + ').');
