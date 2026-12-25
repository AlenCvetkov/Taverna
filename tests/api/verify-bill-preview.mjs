import assert from 'node:assert/strict';
import { startJava } from '../../scripts/java-runtime.mjs';
import { once } from 'node:events';
import { DatabaseSync } from 'node:sqlite';
import { randomUUID } from 'node:crypto';
import { rmSync } from 'node:fs';

const path = `data/bill-preview-${randomUUID()}.sqlite`,
  password = randomUUID();
const env = { ...process.env, PORT: '0', SQLITE_PATH: path };
for (const name of ['KELNER1', 'KELNER2', 'MENADZER', 'DIREKTOR'])
  env[`SEED_${name}_PASSWORD`] = password;
let child, base, db;
async function start() {
  child = startJava({ env, stdio: ['ignore', 'pipe', 'pipe'] });
  let errors = '';
  child.stderr.on('data', (data) => {
    errors += data;
  });
  base = await new Promise((resolve, reject) => {
    const timeout = setTimeout(() => reject(Error(errors || 'Startup timed out')), 15000);
    child.once('error', (error) => {
      clearTimeout(timeout);
      reject(error);
    });
    child.once('exit', () => {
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
}
async function stop() {
  if (child && child.exitCode === null) {
    const stopped = once(child, 'exit');
    child.kill();
    await stopped;
  }
  child = null;
}
async function req(cookie, path, method = 'GET', body, expected = 200) {
  const response = await fetch(base + path, {
    method,
    headers: { cookie, 'Content-Type': 'application/json' },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  const data = await response.json();
  assert.equal(response.status, expected, JSON.stringify(data));
  return data;
}
async function login(username) {
  const response = await fetch(base + '/api/login', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ username, password }),
  });
  assert.equal(response.status, 200);
  return response.headers.get('set-cookie').split(';')[0];
}
function snapshot() {
  return db
    .prepare("SELECT name FROM sqlite_master WHERE type='table' ORDER BY name")
    .all()
    .map(({ name }) => [
      name,
      db
        .prepare(`SELECT * FROM "${name.replaceAll('"', '""')}"`)
        .all()
        .map((row) => JSON.stringify(row))
        .sort(),
    ]);
}
try {
  await start();
  let waiter = await login('kelner1');
  const helper = await login('kelner2'),
    manager = await login('menadzer'),
    director = await login('direktor');
  db = new DatabaseSync(path);
  const tables = (await req(waiter, '/api/tables')).tables,
    tableId = tables[0].id;
  const catalog = (await req(waiter, '/api/products?kind=all')).products;
  const burger = catalog.find((p) => p.code === 801),
    coffee = catalog.find((p) => p.code === 501),
    cheese = catalog.find((p) => p.code === 200);
  const endpoint = `/api/tables/${tableId}/preview`;
  await req('', endpoint, 'GET', undefined, 401);
  await req(waiter, endpoint, 'GET', undefined, 409);
  await req(waiter, '/api/tables/9999/preview', 'GET', undefined, 404);
  await req(waiter, '/api/tables/9007199254740992/preview', 'GET', undefined, 400);
  const order = await req(
    waiter,
    '/api/orders',
    'POST',
    {
      tableId,
      idempotencyKey: randomUUID(),
      items: [
        {
          productId: burger.id,
          quantity: 2,
          note: 'без кромид <note>',
          addons: [{ productId: cheese.id, quantity: 2 }],
        },
        { productId: coffee.id, quantity: 1, note: '', addons: [] },
      ],
    },
    201,
  );
  await req(
    helper,
    '/api/orders',
    'POST',
    {
      tableId,
      idempotencyKey: randomUUID(),
      items: [{ productId: coffee.id, quantity: 2, addons: [] }],
    },
    201,
  );
  const expected = 2 * (burger.priceMinor + 2 * cheese.priceMinor) + 3 * coffee.priceMinor;
  const before = snapshot(),
    overviewBefore = await req(director, '/api/overview'),
    salesBefore = await req(director, '/api/reports/products?period=all');
  const preview = (await req(waiter, endpoint)).preview;
  assert.equal(preview.totalMinor, expected);
  assert.equal(preview.paid, false);
  assert.equal(preview.fiscal, false);
  assert.equal(preview.tableLabel, tables[0].label);
  assert.equal(preview.billId, order.billId);
  assert.equal(preview.items.length, 3, 'Preserve separate rows and both waiters’ orders');
  assert.equal(preview.items[0].totalMinor, 2 * (burger.priceMinor + 2 * cheese.priceMinor));
  assert.equal(preview.items[0].note, 'без кромид <note>');
  for (const cookie of [waiter, helper, manager, director])
    assert.deepEqual((await req(cookie, endpoint)).preview, preview);
  assert.deepEqual(snapshot(), before, 'Preview must not write to ANY database table');
  assert.deepEqual(await req(director, '/api/overview'), overviewBefore);
  assert.deepEqual(await req(director, '/api/reports/products?period=all'), salesBefore);
  assert.equal(
    (await req(waiter, '/api/tables')).tables.find((t) => t.id === tableId).status,
    'occupied',
  );
  assert.equal(db.prepare('SELECT COUNT(*) n FROM Naplata').get().n, 0);
  await req(waiter, endpoint, 'POST', {}, 404);

  await req(director, `/api/products/${burger.id}`, 'PATCH', {
    priceMinor: burger.priceMinor + 10000,
    active: false,
  });
  await req(director, `/api/products/${cheese.id}`, 'PATCH', {
    priceMinor: cheese.priceMinor + 10000,
    active: false,
  });
  assert.deepEqual(
    (await req(waiter, endpoint)).preview,
    preview,
    'Historical snapshots survive catalogue changes',
  );
  await req(
    manager,
    `/api/order-items/${order.orderId}/void`,
    'POST',
    { reason: 'Погрешна нарачка', requestKey: randomUUID() },
    201,
  );
  const remaining = (await req(waiter, endpoint)).preview;
  assert.equal(remaining.items.length, 2);
  assert.equal(remaining.totalMinor, 3 * coffee.priceMinor);
  assert(remaining.items.every((item) => item.code === coffee.code));
  assert.equal(db.prepare('SELECT COUNT(*) n FROM Naplata').get().n, 0);

  await stop();
  await start();
  waiter = await login('kelner1');
  assert.deepEqual((await req(waiter, endpoint)).preview, remaining);
  await req(waiter, `/api/tables/${tableId}/pay`, 'POST', {
    paymentMethod: 'cash',
    expectedBillId: remaining.billId,
    expectedMinor: remaining.totalMinor,
  });
  await req(waiter, endpoint, 'GET', undefined, 409);
  assert.equal(
    db.prepare('SELECT COUNT(*) n FROM Naplata').get().n,
    1,
    'Only explicit payment creates revenue',
  );
  const next = await req(
    waiter,
    '/api/orders',
    'POST',
    {
      tableId,
      idempotencyKey: randomUUID(),
      items: [{ productId: coffee.id, quantity: 1, addons: [] }],
    },
    201,
  );
  const nextPreview = (await req(waiter, endpoint)).preview;
  assert.equal(nextPreview.billId, next.billId);
  assert.notEqual(nextPreview.billId, remaining.billId);
  assert.equal(nextPreview.items.length, 1);
  assert.equal(nextPreview.totalMinor, coffee.priceMinor);
  assert.equal(db.prepare('PRAGMA foreign_key_check').all().length, 0);
  console.log(
    'PASS bill preview: authenticated read-only snapshots, separate rows/authors, addon totals, no payment/report/ownership writes, historic prices, voids, refresh, restart and independent explicit cash payment.',
  );
} finally {
  db?.close();
  await stop();
  for (const suffix of ['', '-wal', '-shm']) rmSync(path + suffix, { force: true });
}
