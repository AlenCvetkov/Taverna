import assert from 'node:assert/strict';
import { startJava } from '../../scripts/java-runtime.mjs';
import { DatabaseSync } from 'node:sqlite';
import { randomUUID } from 'node:crypto';
import { rmSync } from 'node:fs';
const path = `data/operations-check-${randomUUID()}.sqlite`,
  pass = randomUUID(),
  base = 'http://127.0.0.1:4192',
  env = {
    ...process.env,
    SQLITE_PATH: path,
    PORT: '4192',
  };
for (const name of ['KELNER1', 'KELNER2', 'MENADZER', 'DIREKTOR'])
  env[`SEED_${name}_PASSWORD`] = pass;
let child, db;
async function start() {
  child = startJava({
    env,
    stdio: ['ignore', 'pipe', 'pipe'],
  });
  let errors = '';
  child.stderr.on('data', (d) => (errors += d));
  await new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(Error(errors || 'Startup timeout')), 15000);
    child.stdout.on('data', (d) => {
      if (String(d).includes('Taverna POS:')) {
        clearTimeout(timer);
        resolve();
      }
    });
    child.once('exit', (code) => {
      clearTimeout(timer);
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
  const response = await fetch(base + path, {
    method,
    headers: {
      cookie,
      'Content-Type': 'application/json',
    },
    body: data ? JSON.stringify(data) : undefined,
  });
  const result = await response.json();
  assert.equal(response.status, status, JSON.stringify(result));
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
  const manager = await login('menadzer'),
    director = await login('direktor'),
    waiter = await login('kelner1'),
    waiter2 = await login('kelner2');
  db = new DatabaseSync(path);
  db.exec('PRAGMA foreign_keys=ON');
  assert.equal(db.prepare('SELECT COUNT(*) n FROM schema_migrations WHERE version=12').get().n, 1);
  const tables = (await req(waiter, '/api/tables')).tables,
    catalog = (await req(waiter, '/api/products?kind=all')).products;
  const coffee = catalog.find((p) => p.code === 501),
    burger = catalog.find((p) => p.code === 801),
    cheese = catalog.find((p) => p.code === 200);
  const create = (cookie, tableId, items) =>
    req(
      cookie,
      '/api/orders',
      'POST',
      {
        tableId,
        idempotencyKey: randomUUID(),
        items,
      },
      201,
    );
  const line = (p, quantity, addons = []) => ({
    productId: p.id,
    quantity,
    note: 'тест <note>',
    addons,
  });
  const order = await create(waiter, tables[0].id, [
    line(burger, 2, [
      {
        productId: cheese.id,
        quantity: 1,
      },
    ]),
    line(coffee, 2),
  ]);
  const itemId = order.orderId,
    body = {
      reason: 'Погрешно внесена нарачка',
      requestKey: randomUUID(),
    };
  for (const cookie of [director, waiter, waiter2])
    await req(cookie, `/api/order-items/${itemId}/void`, 'POST', body, 403);
  await req('', `/api/order-items/${itemId}/void`, 'POST', body, 401);
  await req(
    manager,
    `/api/order-items/${itemId}/void`,
    'POST',
    {
      reason: '',
      requestKey: randomUUID(),
    },
    400,
  );
  const result = await req(manager, `/api/order-items/${itemId}/void`, 'POST', body, 201);
  assert.equal(result.voidedMinor, 82000);
  assert.equal(
    (await req(manager, `/api/order-items/${itemId}/void`, 'POST', body)).duplicate,
    true,
  );
  await req(
    manager,
    `/api/order-items/${itemId}/void`,
    'POST',
    {
      ...body,
      requestKey: randomUUID(),
    },
    409,
  );
  assert.equal(
    db.prepare('SELECT Vkupno FROM Smetka WHERE SmetkaID=?').get(order.billId).Vkupno,
    18000,
  );
  const active = (await req(waiter, `/api/tables/${tables[0].id}`)).table.orders[0];
  assert.equal(active.totalMinor, 18000);
  assert.equal(active.items[0].voided, true);
  assert.equal(active.items[0].addons.length, 1);
  assert.equal(active.items[0].quantity, 2);
  assert.throws(() =>
    db.prepare('UPDATE Storno SET Prichina=? WHERE StornoID=?').run('Changed', result.voidId),
  );
  assert.throws(() => db.prepare('DELETE FROM Storno WHERE StornoID=?').run(result.voidId));
  assert.throws(() =>
    db.prepare('UPDATE Narachka SET BrojNaArtikli=1 WHERE NarachkaID=?').run(itemId),
  );
  await req(
    manager,
    `/api/tables/${tables[0].id}/pay`,
    'POST',
    {
      paymentMethod: 'cash',
      expectedMinor: 100,
    },
    409,
  );
  await req(
    manager,
    `/api/tables/${tables[0].id}/pay`,
    'POST',
    {
      paymentMethod: 'other',
    },
    400,
  );
  await req(manager, `/api/tables/${tables[0].id}/pay`, 'POST', {
    paymentMethod: 'cash',
    expectedMinor: 18000,
  });
  const paid = (await req(manager, `/api/bills/${order.billId}`)).bill;
  assert.equal(paid.totalMinor, 18000);
  assert.equal(paid.historyComplete, true);
  assert.equal(paid.paymentMethod, 'cash');
  assert.equal(paid.items[0].voided, 1);
  assert.equal(paid.items[0].totalMinor, 0);
  await req(
    manager,
    `/api/order-items/${itemId + 1}/void`,
    'POST',
    {
      reason: 'По наплата',
      requestKey: randomUUID(),
    },
    409,
  );
  const sales = await req(director, '/api/reports/products?period=all');
  assert.equal(sales.summary.totalMinor, 18000);
  assert.equal(sales.summary.mainQuantity, 2);
  assert.equal(sales.summary.addonQuantity, 0);
  const only = await create(waiter, tables[1].id, [line(coffee, 1)]),
    concurrentVoid = {
      reason: 'Гости се откажаа',
      requestKey: randomUUID(),
    };
  const voidStatuses = await Promise.all(
    [1, 2].map(async () => {
      const r = await fetch(base + `/api/order-items/${only.orderId}/void`, {
        method: 'POST',
        headers: {
          cookie: manager,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify(concurrentVoid),
      });
      await r.json();
      return r.status;
    }),
  );
  assert.deepEqual(voidStatuses.sort(), [200, 201]);
  const freed = (await req(waiter, '/api/tables')).tables.find((t) => t.id === tables[1].id);
  assert.equal(freed.status, 'free');
  assert.equal(freed.isMine, false);
  assert.equal(freed.totalMinor, 0);
  assert.equal(
    db.prepare('SELECT Otkazana FROM Smetka WHERE SmetkaID=?').get(only.billId).Otkazana,
    1,
  );
  const mixed = await create(waiter, tables[2].id, [line(coffee, 1)]);
  await create(waiter2, tables[2].id, [line(burger, 1)]);
  await req(waiter2, `/api/tables/${tables[2].id}/pay`, 'POST', {
    paymentMethod: 'card',
  });
  const older = await create(waiter2, tables[3].id, [line(coffee, 1)]);
  await req(manager, `/api/tables/${tables[3].id}/pay`, 'POST', {});
  assert.equal(
    db.prepare('SELECT Nacin FROM Naplata WHERE SmetkaID=?').get(older.billId).Nacin,
    'unknown',
  );
  await create(waiter, tables[4].id, [line(coffee, 3)]);
  for (const cookie of [director, waiter])
    for (const [url, method, data] of [
      ['/api/shifts', 'GET'],
      ['/api/shifts/preview', 'GET'],
      ['/api/shifts/1', 'GET'],
      ['/api/shifts', 'POST', {}],
    ])
      await req(cookie, url, method, data, 403);
  await req(waiter, '/api/voids?period=all', 'GET', undefined, 403);
  const history = await req(director, '/api/voids?period=all');
  assert.equal(history.records.length, 2);
  assert.equal(history.totalMinor, 91000);
  assert(!JSON.stringify(history).includes('LozinkaHash'));
  // Fixture payment instants test inclusive start, exclusive end, shared-table authors and unknown tender.
  db.prepare('UPDATE Naplata SET DatumVreme=? WHERE SmetkaID=?').run(
    '2026-11-20T09:00:00Z',
    order.billId,
  );
  db.prepare('UPDATE Naplata SET DatumVreme=? WHERE SmetkaID=?').run(
    '2026-11-20T10:00:00Z',
    mixed.billId,
  );
  db.prepare('UPDATE Naplata SET DatumVreme=? WHERE SmetkaID=?').run(
    '2026-11-20T11:00:00Z',
    older.billId,
  );
  const range = {
    fromLocal: '2026-11-20T10:00:00',
    toLocal: '2026-11-20T12:00:00',
  };
  let report = (await req(manager, '/api/shifts/preview?' + new URLSearchParams(range))).report;
  assert.equal(report.totals.totalMinor, 62000);
  assert.equal(report.totals.cashMinor, 18000);
  assert.equal(report.totals.cardMinor, 44000);
  assert.equal(report.totals.unknownMinor, 0);
  assert.equal(report.totals.paymentCount, 2);
  assert.equal(report.byWaiter.find((p) => p.waiterId === 1).totalMinor, 27000);
  assert.equal(report.byWaiter.find((p) => p.waiterId === 2).totalMinor, 35000);
  assert.equal(report.openTables.length, 1);
  assert.equal(report.openTables[0].totalMinor, 27000);
  const preview = async (fromLocal, toLocal, status=200) =>
    (await req(manager, '/api/shifts/preview?' + new URLSearchParams({fromLocal,toLocal}), 'GET', undefined, status)).report;
  assert.equal((await preview(range.toLocal, '2026-11-20T12:00:01')).totals.unknownMinor,9000);
  assert.equal((await preview('2026-03-29T00:00:00','2026-03-30T00:00:00')).range.toUtc,'2026-03-29T22:00:00.000Z');
  await preview('2026-03-29T02:30','2026-03-29T04:00',400);
  await preview('2026-10-25T02:30','2026-10-25T04:00',400);
  await req(
    manager,
    '/api/shifts/preview?fromLocal=2026-02-30T10:00&toLocal=2026-03-01T12:00',
    'GET',
    undefined,
    400,
  );
  await req(
    manager,
    '/api/shifts',
    'POST',
    {
      ...range,
      requestKey: randomUUID(),
      previewToken: 'stale',
    },
    409,
  );
  // A colleague adds an order after preview: confirmation must require a fresh preview.
  await create(waiter, tables[4].id, [line(coffee, 1)]);
  await req(
    manager,
    '/api/shifts',
    'POST',
    {
      ...range,
      requestKey: randomUUID(),
      previewToken: report.previewToken,
    },
    409,
  );
  report = (await req(manager, '/api/shifts/preview?' + new URLSearchParams(range))).report;
  const closing = {
      ...range,
      requestKey: randomUUID(),
      previewToken: report.previewToken,
    },
    closed = await req(manager, '/api/shifts', 'POST', closing, 201);
  assert.equal(closed.report.totals.totalMinor, 62000);
  assert.equal((await req(manager, '/api/shifts', 'POST', closing)).duplicate, true);
  assert.equal(db.prepare('SELECT COUNT(*) n FROM SmenaNaplata').get().n, 2);
  await req(
    manager,
    '/api/shifts',
    'POST',
    {
      ...closing,
      requestKey: randomUUID(),
    },
    409,
  );
  const overlap = {
    fromLocal: '2026-11-20T11:00',
    toLocal: '2026-11-20T13:00',
  };
  assert.equal(
    (await req(manager, '/api/shifts/preview?' + new URLSearchParams(overlap))).report.overlaps
      .length,
    1,
  );
  assert.throws(() =>
    db.prepare('UPDATE Smena SET Izveshtaj=? WHERE SmenaID=?').run('{}', closed.id),
  );
  assert.throws(() =>
    db.prepare('UPDATE Naplata SET Nacin=? WHERE SmetkaID=?').run('card', order.billId),
  );
  const olderPayment = db
    .prepare('SELECT NaplataID FROM Naplata WHERE SmetkaID=?')
    .get(older.billId).NaplataID;
  assert.throws(() =>
    db.prepare('INSERT INTO SmenaNaplata VALUES(?,?)').run(closed.id, olderPayment),
  );
  assert.throws(() =>
    db
      .prepare("UPDATE Naplata SET DatumVreme='2026-11-20T09:30:00Z' WHERE NaplataID=?")
      .run(olderPayment),
  );
  const before = JSON.stringify(closed.report);
  await req(manager, `/api/products/${coffee.id}`, 'PATCH', {
    name: 'Еспресо',
    priceMinor: 15000,
  });
  assert.equal(JSON.stringify((await req(manager, '/api/shifts/' + closed.id)).report), before);
  // A delayed payment confirmation must not settle another visit with the same amount.
  const nextVisit = await create(waiter, tables[0].id, [line(burger, 1)]);
  await req(
    manager,
    `/api/tables/${tables[0].id}/pay`,
    'POST',
    {
      paymentMethod: 'cash',
      expectedBillId: order.billId,
      expectedMinor: 35000,
    },
    409,
  );
  assert.equal(
    db.prepare('SELECT Plateno FROM Smetka WHERE SmetkaID=?').get(nextVisit.billId).Plateno,
    0,
  );
  assert.equal(db.prepare('PRAGMA foreign_key_check').all().length, 0);
  assert.equal(db.prepare('PRAGMA integrity_check').get().integrity_check, 'ok');
  db.close();
  db = null;
  await stop();
  await start();
  const managerAgain = await login('menadzer');
  assert.equal(
    (await req(managerAgain, '/api/shifts/' + closed.id)).report.totals.totalMinor,
    62000,
  );
  assert.equal((await req(managerAgain, '/api/voids?period=all')).records.length, 2);
  console.log(
    'PASS operations: manager-only voids/shift closure, mandatory reasons, complete line/addon preservation, exact totals, idempotency, all-void table release, paid-item protection, sales exclusions, cash/card/unknown, author attribution, manual range boundaries, DST, immutable snapshots, overlap prevention, open tables, FK/integrity and restart.',
  );
} finally {
  db?.close();
  await stop();
  for (const suffix of ['', '-wal', '-shm'])
    rmSync(path + suffix, {
      force: true,
    });
}
