import assert from 'node:assert/strict';
import { translate } from '../../public/js/core/language.js';
import { english } from '../../public/js/core/english.js';

for (const [source, target] of Object.entries(english)) {
  assert.equal(translate(source, 'en'), target);
  assert.equal(translate(source, 'mk'), source);
}
assert.equal(translate('Маса O1 · 120 ден', 'en'), 'Table O1 · 120 MKD');
assert.equal(translate('12 слободни · 0 зафатени', 'en'), '12 free · 0 occupied');
assert.equal(translate('Пребарај по име или шифра…', 'en'), 'Search by name or code…');
assert.equal(translate('Додади нарачка', 'en'), 'Add order');
assert.equal(translate('Пилешка скара', 'en'), 'Grilled chicken');
assert.equal(translate('Марија', 'en'), 'Марија');
console.log('PASS Macedonian and English labels, totals and dynamic table counts.');
