import assert from 'node:assert/strict';
import { startJava } from '../../scripts/java-runtime.mjs';
import { DatabaseSync } from 'node:sqlite';
import { randomUUID } from 'node:crypto';
import { rmSync } from 'node:fs';
const path = `data/staff-check-${randomUUID()}.sqlite`,
  pass = randomUUID(),
  base = 'http://127.0.0.1:4194';
const env = {
  ...process.env,
  SQLITE_PATH: path,
  PORT: '4194',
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
const privateKeys = [
  'salaryMinor',
  'contactEmail',
  'phone',
  'Plata',
  'Email',
  'TelefonskiBroj',
  'salt',
  'password_hash',
  'Sol',
  'LozinkaHash',
];
function assertPublic(value) {
  if (!value || typeof value !== 'object') return;
  for (const [key, child] of Object.entries(value)) {
    assert(!privateKeys.includes(key), 'Private field in public response: ' + key);
    assertPublic(child);
  }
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
  assertPublic(await r.json());
  return r.headers.get('set-cookie').split(';')[0];
}
try {
  await start();
  let director = await login('direktor');
  const manager = await login('menadzer'),
    waiter = await login('kelner1');
  const initial = (await req(director, '/api/users')).users;
  assert.equal(initial.length, 4);
  assert(
    initial.every((p) => p.salaryMinor === null && p.phone === null && p.contactEmail === null),
  );
  const db = new DatabaseSync(path),
    old = db.prepare('SELECT * FROM Lice WHERE LiceID=1').get();
  const profile = {
    salary: '43765.21',
    phone: '070 000 111',
    contactEmail: 'private.staff@outlook.example',
  };
  await req(director, '/api/users/1', 'PATCH', profile);
  const filled = (await req(director, '/api/users')).users.find((p) => p.id === 1);
  assert.equal(filled.salaryMinor, 4376521);
  assert.equal(filled.phone, '070 000 111');
  assert.equal(filled.contactEmail, profile.contactEmail);
  assert.equal(filled.username, 'kelner1');
  assert(!('salt' in filled));
  const saved = db.prepare('SELECT * FROM Lice WHERE LiceID=1').get();
  assert.equal(saved.LozinkaHash, old.LozinkaHash);
  assert.equal(saved.Sol, old.Sol);
  assert.equal(saved.Pozicija, old.Pozicija);
  assert.equal(saved.Sifra, old.Sifra);
  const freshWaiter = await login('kelner1');
  for (const cookie of [manager, waiter, freshWaiter]) {
    await req(cookie, '/api/users', 'GET', undefined, 403);
    await req(cookie, '/api/users/1', 'PATCH', profile, 403);
    await req(
      cookie,
      '/api/users',
      'POST',
      {
        name: 'No',
        username: 'no',
        role: 'waiter',
        staffCode: '009',
        password: pass,
        ...profile,
      },
      403,
    );
    for (const route of ['/api/me', '/api/tables', '/api/products', '/api/tables/1'])
      assertPublic(await req(cookie, route));
  }
  await req('', '/api/users', 'GET', undefined, 401);
  await req('', '/api/users/1', 'PATCH', profile, 401);
  const newPerson = {
    name: 'Staff example',
    username: 'newstaff',
    role: 'waiter',
    staffCode: '003',
    password: pass,
    ...profile,
  };
  for (const patch of [
    {
      salary: '',
    },
    {
      phone: '',
    },
    {
      contactEmail: 'not-an-email',
    },
    {
      salary: '20.001',
    },
    {
      phone: 'abc123',
    },
    {
      phone: '123',
    },
  ])
    await req(
      director,
      '/api/users',
      'POST',
      {
        ...newPerson,
        ...patch,
      },
      400,
    );
  await req(director, '/api/users', 'POST', newPerson, 201);
  const created = (await req(director, '/api/users')).users.find((p) => p.username === 'newstaff');
  assert.equal(created.salaryMinor, 4376521);
  assert.equal(created.contactEmail, profile.contactEmail);
  await login('newstaff');
  await req(director, `/api/users/${created.id}`, 'PATCH', {
    salary: '45000,50',
    phone: '+389 70 000 222',
    contactEmail: '',
  });
  for (const patch of [
    {
      salary: '-1',
    },
    {
      phone: '',
    },
    {
      contactEmail: 'invalid',
    },
    {
      salary: '999999999999999999999999999999999999999',
    },
  ])
    await req(
      director,
      `/api/users/${created.id}`,
      'PATCH',
      {
        ...profile,
        ...patch,
      },
      400,
    );
  await req(director, '/api/users/999999', 'PATCH', profile, 404);
  const updated = (await req(director, '/api/users')).users.find((p) => p.id === created.id);
  assert.equal(updated.salaryMinor, 4500050);
  assert.equal(updated.contactEmail, null);
  assert.equal(updated.phone, '+389 70 000 222');
  await req(
    director,
    '/api/users',
    'POST',
    {
      ...newPerson,
      name: 'Zero salary example',
      username: 'zerosalary',
      staffCode: '004',
      salary: '0',
      contactEmail: '',
    },
    201,
  );
  assert.equal(
    (await req(director, '/api/users')).users.find((p) => p.username === 'zerosalary').salaryMinor,
    0,
  );
  assert.equal(db.prepare('SELECT COUNT(*) n FROM schema_migrations WHERE version=8').get().n, 1);
  db.exec('PRAGMA foreign_keys=ON');
  assert.throws(() => db.prepare('UPDATE Lice SET Plata=-1 WHERE LiceID=1').run());
  assert.throws(() => db.prepare('UPDATE Lice SET Plata=1.5 WHERE LiceID=1').run());
  assert.equal(db.prepare('PRAGMA foreign_key_check').all().length, 0);
  db.close();
  await stop();
  await start();
  director = await login('direktor');
  const persisted = (await req(director, '/api/users')).users.find((p) => p.id === created.id);
  assert.equal(persisted.salaryMinor, 4500050);
  assert.equal(persisted.phone, updated.phone);
  await login('kelner1');
  console.log(
    'PASS staff profiles: required salary/phone, optional non-Gmail email, exact MKD decimals, old accounts, create/edit/restart, unchanged credentials, director-only read/write, no private fields in login/me/orders and DB constraints.',
  );
} finally {
  await stop();
  for (const suffix of ['', '-wal', '-shm'])
    rmSync(path + suffix, {
      force: true,
    });
}
