// Pruebas de las funciones puras de src/core.js.
//   node test/core.test.js   (o: npm test)
import assert from 'node:assert';
import * as core from '../src/core.js';

let passed = 0;
const test = (name, fn) => { fn(); passed++; console.log('  ok -', name); };

test('isDeletable distingue los tipos borrables', () => {
  assert.strictEqual(core.isDeletable({ type: 0 }), true);
  assert.strictEqual(core.isDeletable({ type: 6 }), true);
  assert.strictEqual(core.isDeletable({ type: 21 }), true);
  assert.strictEqual(core.isDeletable({ type: 1 }), false);
  assert.strictEqual(core.isDeletable({ type: 22 }), false);
});

test('dateToSnowflake es creciente y acota fechas antiguas', () => {
  assert.strictEqual(core.dateToSnowflake('2000-01-01T00:00:00Z'), '0');
  const a = BigInt(core.dateToSnowflake('2022-01-01T00:00:00Z'));
  const b = BigInt(core.dateToSnowflake('2023-01-01T00:00:00Z'));
  assert.ok(b > a, 'una fecha posterior debe dar un snowflake mayor');
});

test('flattenHits se queda con el acierto de cada grupo', () => {
  const data = { messages: [[{ id: '1' }, { id: '2', hit: true }], [{ id: '3' }]] };
  assert.deepStrictEqual(core.flattenHits(data).map((m) => m.id), ['2', '3']);
  assert.deepStrictEqual(core.flattenHits({}), []);
});

test('buildSearchPath arma la query con filtros', () => {
  const path = core.buildSearchPath(
    { id: '123' },
    { guildId: '900', channelId: '800', content: 'hola', hasLink: true },
    50,
  );
  assert.ok(path.startsWith('/guilds/900/messages/search?'));
  assert.ok(path.includes('author_id=123'));
  assert.ok(path.includes('channel_id=800'));
  assert.ok(path.includes('content=hola'));
  assert.ok(path.includes('has=link'));
  assert.ok(path.includes('offset=50'));
});

test('buildSearchPath usa el canal cuando no hay servidor', () => {
  const path = core.buildSearchPath({ id: '1' }, { channelId: '800' }, 0);
  assert.ok(path.startsWith('/channels/800/messages/search?'));
});

test('messagePreview recorta y cuenta adjuntos', () => {
  assert.strictEqual(core.messagePreview({ content: '' }), '(sin texto)');
  assert.strictEqual(core.messagePreview({ content: 'hola', attachments: [1, 2] }), 'hola [2 adj.]');
  const long = core.messagePreview({ content: 'x'.repeat(200) });
  assert.ok(long.length <= 103 && long.endsWith('...'));
});

test('compilePattern devuelve la regex o el error, nunca lo ignora', () => {
  assert.strictEqual(core.compilePattern('').regex, null);
  assert.ok(core.compilePattern('^hola').regex.test('Hola mundo'));
  const bad = core.compilePattern('(sin cerrar');
  assert.ok(bad.error && !bad.regex);
});

console.log(`\n${passed} pruebas OK`);
