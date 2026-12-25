import assert from 'node:assert/strict';
import { startJava } from '../../scripts/java-runtime.mjs';
import { DatabaseSync } from 'node:sqlite';
import { randomUUID } from 'node:crypto';
import { rmSync } from 'node:fs';
const path = `data/product-sales-check-${randomUUID()}.sqlite`,
  pass = randomUUID(),
  base = 'http://127.0.0.1:4193',
  env = {
    ...process.env,
    SQLITE_PATH: path,
    PORT: '4193',
  };
for (const name of ['KELNER1', 'KELNER2', 'MENADZER', 'DIREKTOR'])
  env[`SEED_${name}_PASSWORD`] = pass;
let child,db;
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
  const response = await fetch(base + '/api/login', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      username,
      password: pass,
    }),
  });
  assert.equal(response.status, 200);
  return response.headers.get('set-cookie').split(';')[0];
}
try {
  await start();
  let director = await login('direktor');
  const waiter = await login('kelner1'),
    manager = await login('menadzer');
  assert.equal((await req(director, '/api/reports/products')).range.period, 'today');
  await req('', '/api/reports/products?period=all', 'GET', undefined, 401);
  for (const cookie of [waiter, manager])
    await req(cookie, '/api/reports/products?period=all', 'GET', undefined, 403);
  const tableId = (await req(waiter, '/api/tables')).tables[0].id;
  await req(
    director,
    '/api/products',
    'POST',
    {
      code: 804,
      name: 'Пица',
      category: 'kitchen',
      priceMinor: 40000,
    },
    201,
  );
  const catalog = (await req(waiter, '/api/products?kind=all')).products,
    coffee = catalog.find((p) => p.code === 501),
    pizza = catalog.find((p) => p.code === 804),
    cheese = catalog.find((p) => p.code === 200);
  const line = (p, quantity, addons = []) => ({
    productId: p.id,
    quantity,
    note: '',
    addons,
  });
  async function sale(items, date) {
    const order = await req(
      waiter,
      '/api/orders',
      'POST',
      {
        tableId,
        idempotencyKey: randomUUID(),
        items,
      },
      201,
    );
    await req(manager, `/api/tables/${tableId}/pay`, 'POST', {});
    return {
      id: order.billId,
      date,
    };
  }
  const report = (period,extra='') => req(director,'/api/reports/products?period='+period+extra);
  const day = (await report('today')).range;
  const month = (await report('month')).range;
  const otherDay = day.fromUtc === month.fromUtc ? day.toUtc : month.fromUtc;
  const dates = [];
  dates.push(
    await sale(
      [
        line(coffee, 3),
        line(pizza, 2, [
          {
            productId: cheese.id,
            quantity: 2,
          },
        ]),
      ],
      day.fromUtc,
    ),
  );
  await req(director, `/api/products/${coffee.id}`, 'PATCH', {
    name: 'Еспресо',
    priceMinor: 12000,
  });
  dates.push(await sale([line(coffee, 2), line(pizza, 1)], new Date(Date.parse(month.fromUtc)-1000).toISOString()));
  dates.push(await sale([line(coffee, 4)], otherDay));
  dates.push(await sale([line(coffee, 1)], new Date(Date.parse(otherDay)+1000).toISOString()));
  await req(
    waiter,
    '/api/orders',
    'POST',
    {
      tableId,
      idempotencyKey: randomUUID(),
      items: [line(coffee, 99)],
    },
    201,
  );
  const tables = (await req(waiter, '/api/tables')).tables;
  const cancelled = await req(
    waiter,
    '/api/orders',
    'POST',
    {
      tableId: tables[1].id,
      idempotencyKey: randomUUID(),
      items: [line(coffee, 7)],
    },
    201,
  );
  db = new DatabaseSync(path);
  db.exec('PRAGMA foreign_keys=ON');
  for (const entry of dates) {
    db.prepare('UPDATE Smetka SET NaplatenoNa=? WHERE SmetkaID=?').run(entry.date, entry.id);
    db.prepare('UPDATE Naplata SET DatumVreme=? WHERE SmetkaID=?').run(entry.date, entry.id);
  }
  db.prepare('UPDATE Smetka SET Otkazana=1 WHERE SmetkaID=?').run(cancelled.billId);
  db.prepare(
    "INSERT INTO Smetka(MasaID,Plateno,DatumVreme,NaplatenoNa,Vkupno) VALUES(?,1,?,?,9000)",
  ).run(tables[2].id,day.fromUtc,day.fromUtc);
  await req(director, `/api/products/${pizza.id}`, 'PATCH', {
    name: 'Пица Маргерита',
    priceMinor: 55000,
  });
  await req(director, `/api/products/${pizza.id}`, 'PATCH', {
    active: false,
  });
  await req(director, `/api/products/${cheese.id}`, 'PATCH', {
    name: 'Кашкавал',
    priceMinor: 8000,
  });
  const today = await report('today');
  assert.equal(today.summary.mainQuantity, 5);
  assert.equal(today.summary.addonQuantity, 4);
  assert.equal(today.summary.totalMinor, 131000);
  assert.equal(today.incompleteBillCount, 1);
  assert.equal((await report('month')).summary.totalMinor, 191000);
  assert.equal((await report('month')).summary.mainQuantity, 10);
  const all = await report('all');
  assert.deepEqual(all.summary, {
    productCount: 3,
    mainQuantity: 13,
    addonQuantity: 4,
    totalMinor: 255000,
  });
  const espresso = all.products.find((p) => p.id === coffee.id),
    pizzas = all.products.find((p) => p.id === pizza.id),
    addons = all.products.find((p) => p.id === cheese.id);
  assert.equal(espresso.quantity, 10);
  assert.equal(espresso.totalMinor, 111000);
  assert.equal(espresso.billCount, 4);
  assert.equal(pizzas.quantity, 3);
  assert.equal(pizzas.name, 'Пица Маргерита');
  assert.equal(pizzas.active, false);
  assert.equal(pizzas.totalMinor, 120000);
  assert.equal(addons.quantity, 4);
  assert.equal(addons.totalMinor, 24000);
  assert.equal((await report('all', '&q=espresso')).products.length, 1);
  assert.equal((await report('all', '&q=' + encodeURIComponent('ЕСПРЕСО'))).products[0].quantity, 10);
  assert.equal((await report('all', '&kind=addon')).summary.mainQuantity, 0);
  assert.equal((await report('all', '&kind=addon')).summary.totalMinor, 24000);
  const apiReport = await req(director, '/api/reports/products?period=all');
  assert.deepEqual(apiReport.summary, all.summary);
  assert.equal(apiReport.incompleteBillCount, 1);
  assert.equal(apiReport.products.length, 3);
  const empty = await req(director, '/api/reports/products?period=all&q=doesnotexist');
  assert.equal(empty.products.length, 0);
  assert.equal(empty.summary.totalMinor, 0);
  await req(director, '/api/reports/products?period=invalid', 'GET', undefined, 400);
  await req(director, '/api/reports/products?kind=invalid', 'GET', undefined, 400);
  await req(director, '/api/reports/products?q=' + 'a'.repeat(101), 'GET', undefined, 400);
  assert.equal(db.prepare('SELECT COUNT(*) n FROM schema_migrations WHERE version=9').get().n, 1);
  assert.equal(db.prepare('PRAGMA foreign_key_check').all().length, 0);
  db.close();
  await stop();
  await start();
  director = await login('direktor');
  assert.equal(
    (await req(director, '/api/reports/products?period=all')).summary.totalMinor,
    255000,
  );
  console.log(
    'PASS product sales: director-only, today/month/all, Skopje calendar boundaries, quantities, multiplied addons, exact historical revenue, inactive products, unpaid/cancelled exclusion, search, incomplete history and restart.',
  );
} finally {
  if (db?.isOpen) db.close();
  await stop();
  for (const suffix of ['', '-wal', '-shm'])
    rmSync(path + suffix, {
      force: true,
    });
}
