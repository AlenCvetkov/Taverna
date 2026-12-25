import assert from 'node:assert/strict';
import { startJava } from '../../scripts/java-runtime.mjs';
import { DatabaseSync } from 'node:sqlite';
import { randomUUID } from 'node:crypto';
import { rmSync } from 'node:fs';
const path = `data/price-attendance-check-${randomUUID()}.sqlite`,
  pass = randomUUID(),
  base = 'http://127.0.0.1:4191',
  env = {
    ...process.env,
    SQLITE_PATH: path,
    PORT: '4191',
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
  let director = await login('direktor');
  const manager = await login('menadzer'),
    waiter = await login('kelner1');
  for (const cookie of [manager, waiter])
    for (const [path, method, data] of [
      ['/api/reports/prices', 'GET'],
      ['/api/attendance', 'GET'],
      [
        '/api/attendance/cards',
        'POST',
        {
          personId: 1,
          cardCode: 'CARD000001',
        },
      ],
      [
        '/api/attendance/scan',
        'POST',
        {
          cardCode: 'CARD000001',
          requestKey: randomUUID(),
        },
      ],
      ['/api/attendance/cards/1', 'DELETE'],
    ])
      await req(cookie, path, method, data, 403);
  await req('', '/api/reports/prices', 'GET', undefined, 401);
  await req('', '/api/attendance', 'GET', undefined, 401);
  const initial = await req(director, '/api/reports/prices');
  assert(initial.products.every((p) => p.referenceMinor === null));
  assert(initial.missingCount > 0);
  assert(initial.products.every((p) => p.currentMinor >= 0));
  const db = new DatabaseSync(path);
  db.exec('PRAGMA foreign_keys=ON');
  assert.equal(db.prepare('SELECT COUNT(*) n FROM IstorijaCeni').get().n, 11);
  const coffee = db.prepare('SELECT ArticleID FROM Article WHERE Sifra=501').get().ArticleID,
    burger = db.prepare('SELECT ArticleID FROM Article WHERE Sifra=801').get().ArticleID;
  db.prepare(
    "INSERT INTO IstorijaCeni(ArticleID,Cena,VaziOd,Izvor) VALUES(?,8000,'2021-11-29T12:00:00Z','catalog')",
  ).run(coffee);
  const table = (await req(waiter, '/api/tables')).tables[0].id;
  const order = await req(
    waiter,
    '/api/orders',
    'POST',
    {
      tableId: table,
      idempotencyKey: randomUUID(),
      items: [
        {
          productId: burger,
          quantity: 1,
          note: '',
          addons: [],
        },
      ],
    },
    201,
  );
  db.prepare("UPDATE Narachka SET DodadenoNa='2021-11-29 10:00:00' WHERE NarachkaID=?").run(
    order.orderId,
  );
  const comparison = await req(director,'/api/reports/prices?date=2021-11-29');
  assert.equal(comparison.products.find((p) => p.id === coffee).referenceMinor, 8000);
  assert.equal(comparison.products.find((p) => p.id === coffee).percentChange, 12.5);
  assert.equal(comparison.products.find((p) => p.id === burger).referenceSource, 'order');
  assert.equal(comparison.products.find((p) => p.id === burger).referenceMinor, 35000);
  assert.equal(
    (await req(director,'/api/reports/prices?date=2021-11-30')).products.find((p) => p.id === burger).referenceMinor,
    null,
  );
  const count = db.prepare('SELECT COUNT(*) n FROM IstorijaCeni WHERE ArticleID=?').get(coffee).n;
  await req(manager, `/api/products/${coffee}`, 'PATCH', {
    name: 'Еспресо',
    priceMinor: 10000,
  });
  await req(manager, `/api/products/${coffee}`, 'PATCH', {
    name: 'Espresso',
    priceMinor: 10000,
  });
  assert.equal(
    db.prepare('SELECT COUNT(*) n FROM IstorijaCeni WHERE ArticleID=?').get(coffee).n,
    count + 1,
  );
  db.prepare('UPDATE Article SET Cena=12000 WHERE ArticleID=?').run(coffee);
  assert.equal(
    db.prepare('SELECT COUNT(*) n FROM IstorijaCeni WHERE ArticleID=?').get(coffee).n,
    count + 2,
  );
  const old = (await req(director, '/api/reports/prices?date=2021-11-29&q=espresso')).products;
  assert.equal(old.length, 1);
  assert.equal(old[0].currentMinor, 12000);
  assert.equal(old[0].referenceMinor, 8000);
  assert.equal(old[0].differenceMinor, 4000);
  await req(director, '/api/reports/prices?date=2099-01-01', 'GET', undefined, 400);
  await req(director, '/api/reports/prices?date=2021-02-30', 'GET', undefined, 400);
  const card = await req(director, '/api/attendance/cards', 'POST', {
    personId: 1,
    cardCode: 'CARD000001',
    label: 'Test card',
  });
  assert(card.cardId);
  await req(
    director,
    '/api/attendance/cards',
    'POST',
    {
      personId: 2,
      cardCode: 'CARD000001',
    },
    409,
  );
  const same = await req(director, '/api/attendance/cards', 'POST', {
    personId: 1,
    cardCode: 'card000001',
  });
  assert.equal(same.cardId, card.cardId);
  const key = randomUUID(),
    first = await req(director, '/api/attendance/scan', 'POST', {
      cardCode: 'CARD000001',
      requestKey: key,
      timestamp: '2000-01-01',
    });
  assert.equal(first.action, 'in');
  assert(Math.abs(Date.now() - Date.parse(first.at)) < 10000);
  assert.equal(
    (
      await req(director, '/api/attendance/scan', 'POST', {
        cardCode: 'CARD000001',
        requestKey: key,
      })
    ).ignored,
    true,
  );
  assert.equal(
    (
      await req(director, '/api/attendance/scan', 'POST', {
        cardCode: 'CARD000001',
        requestKey: randomUUID(),
      })
    ).action,
    'in',
  );
  assert.equal(db.prepare('SELECT COUNT(*) n FROM Cekiranje WHERE LiceID=1').get().n, 1);
  await req(
    director,
    '/api/attendance/scan',
    'POST',
    {
      cardCode: 'UNKNOWN0000',
      requestKey: randomUUID(),
    },
    404,
  );
  await req(
    director,
    '/api/attendance/scan',
    'POST',
    {
      cardCode: 'CARD000001',
      requestKey: 'x',
    },
    400,
  );
  const assign = (personId, cardCode) => req(director,'/api/attendance/cards','POST',{personId,cardCode});
  const scan = (cardCode, requestKey=randomUUID(), status=200) =>
    req(director,'/api/attendance/scan','POST',{cardCode,requestKey},status);
  await assign(2,'CARD000002');
  const entered = await scan('CARD000002');
  assert.equal(entered.action,'in');
  const replacement = await assign(2,'REPLACE0002');
  const retry = randomUUID();
  assert.equal((await scan('REPLACE0002',retry)).ignored,true);
  await req(director,'/api/attendance/cards/'+replacement.cardId,'DELETE',undefined,409);
  await new Promise(resolve=>setTimeout(resolve,3100));
  assert.equal((await scan('REPLACE0002',retry)).ignored,true);
  const exited = await scan('REPLACE0002');
  assert.equal(exited.action,'out');
  assert.equal(exited.sessionId,entered.sessionId);
  await req(director,'/api/attendance/cards/'+replacement.cardId,'DELETE');
  await scan('REPLACE0002', randomUUID(),404);
  await assign(1,'REPLACE0002');
  assert.equal(
    db.prepare('SELECT LiceID FROM Cekiranje WHERE PrisustvoID=?').get(entered.sessionId).LiceID,
    2,
  );
  const report = await req(director, '/api/attendance?period=all');
  assert(report.people.some((p) => p.id === 1 && p.onSite));
  assert(report.records.some((p) => p.personId === 2 && p.exitedAt));
  assert(report.people.every((p) => !('salaryMinor' in p) && !('phone' in p) && !('KodHash' in p)));
  assert(!JSON.stringify(report).includes('CARD000001'));
  await req(director, '/api/attendance?personId=bad', 'GET', undefined, 400);
  assert.throws(() =>
    db.prepare('INSERT INTO Prisustvo(LiceID,VlezNa) VALUES(1,CURRENT_TIMESTAMP)').run(),
  );
  assert.equal(db.prepare('PRAGMA foreign_key_check').all().length, 0);
  assert.equal(db.prepare('SELECT COUNT(*) n FROM schema_migrations WHERE version=10').get().n, 1);
  assert.equal(db.prepare('SELECT COUNT(*) n FROM schema_migrations WHERE version=11').get().n, 1);
  db.close();
  await stop();
  await start();
  director = await login('direktor');
  assert((await req(director, '/api/attendance?period=all')).records.length >= 2);
  assert.equal(
    (await req(director, '/api/reports/prices?date=2021-11-29&q=espresso')).products[0]
      .referenceMinor,
    8000,
  );
  console.log(
    'PASS price/attendance: honest missing history, saved observations, price audit triggers, comparison, director-only APIs, card assignment/replacement, alternate punches, retries/debounce, hashed IDs, preserved history, foreign keys and restart.',
  );
} finally {
  await stop();
  for (const suffix of ['', '-wal', '-shm'])
    rmSync(path + suffix, {
      force: true,
    });
}
