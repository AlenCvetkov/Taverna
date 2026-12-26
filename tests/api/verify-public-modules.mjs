import assert from 'node:assert/strict';
import { startJava } from '../../scripts/java-runtime.mjs';
import { once } from 'node:events';
import { randomUUID } from 'node:crypto';
import { rmSync } from 'node:fs';

// Use an empty, temporary database; never start this check against the restaurant database.
const database = `data/public-modules-${randomUUID()}.sqlite`;
const child = startJava({
  env: {
    ...process.env,
    PORT: '0',
    SQLITE_PATH: database,
    SEED_KELNER1_PASSWORD: '',
    SEED_KELNER2_PASSWORD: '',
    SEED_MENADZER_PASSWORD: '',
    SEED_DIREKTOR_PASSWORD: '',
  },
  stdio: ['ignore', 'pipe', 'pipe'],
});
let errors = '';
child.stderr.on('data', (data) => {
  errors += data;
});
try {
  const base = await new Promise((resolve, reject) => {
    const timeout = setTimeout(() => reject(Error(errors || 'Startup timed out')), 15000);
    child.on('error', (error) => {
      clearTimeout(timeout);
      reject(error);
    });
    child.on('exit', () => {
      clearTimeout(timeout);
      reject(Error(errors || 'Server exited'));
    });
    child.stdout.on('data', (data) => {
      const match = String(data).match(/Taverna POS: (http:\/\/localhost:\d+)/);
      if (match) {
        clearTimeout(timeout);
        resolve(match[1]);
      }
    });
  });
  const htmlResponse = await fetch(base);
  assert.equal(htmlResponse.status, 200);
  const html = await htmlResponse.text();
  assert(!html.includes('<style>'), 'CSS should be loaded from stylesheets');
  const entry = html.match(/<script type="module" src="([^"]+)"/)[1];
  const loaded = new Set();
  async function checkModule(url) {
    if (loaded.has(url)) return;
    loaded.add(url);
    const response = await fetch(url);
    assert.equal(response.status, 200, url);
    assert.match(response.headers.get('content-type'), /^text\/javascript/);
    const code = await response.text();
    for (const match of code.matchAll(/\bimport\s+(?:[^;]*?\s+from\s+)?['"]([^'"]+)['"]/g)) {
      assert(match[1].startsWith('.'), `Browser import must be relative: ${match[1]}`);
      await checkModule(new URL(match[1], url).href);
    }
  }
  await checkModule(new URL(entry, base).href);
  assert(loaded.size >= 16, 'The full frontend module graph must load');
  const styles = [...html.matchAll(/<link rel="stylesheet" href="(\/styles\/[^"?]+)"/g)];
  assert.equal(styles.length, 5);
  assert(styles.some(([, path]) => path === '/styles/language.css'));
  for (const [, path] of styles) {
    const response = await fetch(base + path);
    assert.equal(response.status, 200);
    assert.match(response.headers.get('content-type'), /^text\/css/);
    assert((await response.text()).length > 100);
  }
  for (const path of ['/bills/12', '/index.html']) {
    assert.equal(await (await fetch(base + path)).text(), html);
  }
  const photo = await fetch(base + '/assets/taverna.png');
  assert.equal(photo.status, 200);
  assert.equal(photo.headers.get('content-type'), 'image/png');
  assert.equal(Buffer.from(await photo.arrayBuffer()).subarray(0, 8).toString('hex'), '89504e470d0a1a0a');
  const image = await fetch(base + '/assets/products/espresso.svg');
  assert.equal(image.status, 200);
  assert.match(image.headers.get('content-type'), /^image\/svg\+xml/);
  for (const path of [
    '/assets/other.png',
    '/server.mjs',
    '/pom.xml',
    '/target/taverna.jar',
    '/application.properties',
    '/src/main/java/mk/taverna/Sessions.java',
    '/migrations/006_per_schema.sql',
    '/src/server/auth.mjs',
    '/src/server/routes/staff.mjs',
    '/.env',
    '/.env.example',
    '/package.json',
    '/data/taverna.sqlite',
    '/tests/helpers/frontend.mjs',
    '/migrations/001_initial.sql',
    '/docs/PER-SCHEMA.md',
  ]) {
    assert.equal((await fetch(base + path)).status, 404, `Private path: ${path}`);
  }
  assert.equal((await fetch(base + entry, { method: 'POST' })).status, 405);
  console.log(
    `PASS public modules: ${loaded.size} browser modules, ${styles.length} stylesheets, bill deep links, login photo, SVGs, MIME types and private-file isolation.`,
  );
} finally {
  if (child.exitCode === null) {
    const stopped = once(child, 'exit');
    child.kill();
    await stopped;
  }
  for (const suffix of ['', '-wal', '-shm']) rmSync(database + suffix, { force: true });
}
