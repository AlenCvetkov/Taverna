import assert from 'node:assert/strict';
import { startJava } from '../../scripts/java-runtime.mjs';
import { DatabaseSync } from 'node:sqlite';
import { randomUUID } from 'node:crypto';
import { rmSync } from 'node:fs';
const path = `data/bill-detail-check-${randomUUID()}.sqlite`,
  pass = randomUUID(),
  base = 'http://127.0.0.1:4196';
const env = {
  ...process.env,
  SQLITE_PATH: path,
  PORT: '4196',
};
for (const name of ['KELNER1', 'KELNER2', 'MENADZER', 'DIREKTOR'])
  env[`SEED_${name}_PASSWORD`] = pass;
let child;
async function start() {
  child = startJava({
    env,
    stdio: ['ignore', 'pipe', 'pipe'],
  });
  let errors = '';
  child.stderr.on('data', (d) => (errors += d));
  await new Promise((resolve, reject) => {
    const timeout = setTimeout(() => reject(Error(errors || 'Startup timed out')), 15000);
    child.stdout.on('data', (d) => {
      if (String(d).includes('Taverna POS:')) {
        clearTimeout(timeout);
        resolve();
      }
    });
    child.once('exit', (code) => {
      clearTimeout(timeout);
      reject(Error('Server exited ' + code + ': ' + errors));
    });
  });
}
async function stop() {
  if (child) {
    const done = new Promise((r) => child.once('exit', r));
    child.kill();
    await done;
    child = null;
  }
}
async function req(cookie, path, method = 'GET', data, status = 200) {
  const r = await fetch(base + path, {
    method,
    headers: {
      cookie,
      'Content-Type': 'application/json',
    },
    body: data ? JSON.stringify(data) : undefined,
  });
  const result = await r.json();
  assert.equal(r.status, status, JSON.stringify(result));
  return result;
}
async function login(username) {
  const r = await fetch(base + '/api/login', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      username,
      password: pass,
    }),
  });
  assert.equal(r.status, 200);
  return r.headers.get('set-cookie').split(';')[0];
}
try {
  await start();
  const waiter = await login('kelner1'),
    helper = await login('kelner2'),
    manager = await login('menadzer'),
    director = await login('direktor');
  const tables = (await req(waiter, '/api/tables')).tables,
    tableId = tables[0].id;
  const products = (await req(waiter, '/api/products?kind=all')).products;
  const burger = products.find((p) => p.code === 801),
    coffee = products.find((p) => p.code === 501),
    cheese = products.find((p) => p.code === 200);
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
          note: 'без кромид',
          addons: [
            {
              productId: cheese.id,
              quantity: 1,
            },
          ],
        },
        {
          productId: coffee.id,
          quantity: 3,
          note: '',
          addons: [],
        },
      ],
    },
    201,
  );
  const first = order.billId;
  await req(
    helper,
    '/api/orders',
    'POST',
    {
      tableId,
      idempotencyKey: randomUUID(),
      items: [
        {
          productId: coffee.id,
          quantity: 1,
          note: '',
          addons: [],
        },
      ],
    },
    201,
  );
  await req(manager, `/api/bills/${first}`, 'GET', undefined, 409);
  await req(manager, `/api/tables/${tableId}/pay`, 'POST', {});
  for (const cookie of [manager, director]) {
    const { bill } = await req(cookie, `/api/bills/${first}`);
    assert.equal(bill.id, first);
    assert.equal(bill.tableId, tableId);
    assert.equal(bill.paid, true);
    assert.equal(bill.totalMinor, 118000);
    assert.equal(bill.itemsTotalMinor, 118000);
    assert.equal(bill.historyComplete, true);
    assert.equal(bill.items.length, 3);
    assert.equal(bill.receivedBy, 'Menadzer');
    assert(bill.openedAt && bill.paidAt);
    const main = bill.items.find((i) => i.code === 801);
    assert.equal(main.quantity, 2);
    assert.equal(main.unitMinor, 35000);
    assert.equal(main.note, 'без кромид');
    assert.equal(main.totalMinor, 82000);
    assert.equal(main.addons[0].quantity, 1);
    assert.equal(main.addons[0].unitMinor, 6000);
    assert.deepEqual(new Set(bill.items.map((i) => i.waiter)), new Set(['Kelner 1', 'Kelner 2']));
  }
  await req('', `/api/bills/${first}`, 'GET', undefined, 401);
  await req(waiter, `/api/bills/${first}`, 'GET', undefined, 403);
  await req(waiter, '/api/bills/999999', 'GET', undefined, 403);
  await req(director, '/api/bills/999999', 'GET', undefined, 404);
  await req(director, '/api/bills/999999999999999999999', 'GET', undefined, 400);
  await req(director, `/api/products/${burger.id}`, 'PATCH', {
    name: 'Нов бургер',
    priceMinor: 50000,
  });
  await req(director, `/api/products/${cheese.id}`, 'PATCH', {
    name: 'Нов кашкавал',
    priceMinor: 12000,
  });
  await req(director, `/api/products/${burger.id}`, 'PATCH', {
    active: false,
  });
  const unchanged = (await req(director, `/api/bills/${first}`)).bill;
  assert.equal(unchanged.items.find((i) => i.code === 801).name, 'Таверна бургер');
  assert.equal(unchanged.items.find((i) => i.code === 801).addons[0].name, 'Кашкавал');
  assert.equal(unchanged.totalMinor, 118000);
  const later = await req(
    helper,
    '/api/orders',
    'POST',
    {
      tableId,
      idempotencyKey: randomUUID(),
      items: [
        {
          productId: coffee.id,
          quantity: 2,
          note: 'втора посета',
          addons: [],
        },
      ],
    },
    201,
  );
  assert.notEqual(later.billId, first);
  await req(manager, `/api/tables/${tableId}/pay`, 'POST', {});
  const second = (await req(manager, `/api/bills/${later.billId}`)).bill;
  assert.equal(second.items.length, 1);
  assert.equal(second.totalMinor, 18000);
  assert.equal((await req(manager, `/api/bills/${first}`)).bill.items.length, 3);
  const db = new DatabaseSync(path);
  const oldBill = Number(
    db
      .prepare(
        'INSERT INTO Smetka(MasaID,Plateno,DatumVreme,NaplatenoNa,Vkupno) VALUES(?,1,CURRENT_TIMESTAMP,CURRENT_TIMESTAMP,12345)',
      )
      .run(tables[1].id).lastInsertRowid,
  );
  assert.equal(db.prepare('SELECT COUNT(*) n FROM schema_migrations WHERE version=7').get().n, 1);
  assert.equal(
    db.prepare('SELECT COUNT(*) n FROM SmetkaStavkiPregled WHERE SmetkaID=?').get(first).n,
    3,
  );
  assert.equal(db.prepare('PRAGMA foreign_key_check').all().length, 0);
  db.close();
  const empty = (await req(director, `/api/bills/${oldBill}`)).bill;
  assert.equal(empty.items.length, 0);
  assert.equal(empty.historyComplete, false);
  assert.equal(empty.totalMinor, 12345);
  const page = await fetch(base + `/bills/${first}`);
  assert.equal(page.status, 200);
  assert((await page.text()).includes('type="module"'));
  assert.equal((await fetch(base + '/shared/product-utils.mjs')).status, 200);
  await stop();
  await start();
  const again = await login('menadzer');
  assert.equal((await req(again, `/api/bills/${first}`)).bill.totalMinor, 118000);
  console.log(
    'PASS paid receipt details: both roles, row snapshots/addons/notes/authors, permissions, invalid/open/missing receipts, separate visits to one table, missing historical lines, deep link and restart.',
  );
} finally {
  await stop();
  for (const suffix of ['', '-wal', '-shm'])
    rmSync(path + suffix, {
      force: true,
    });
}
