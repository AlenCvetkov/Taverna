import { spawnSync } from 'node:child_process';
import { readdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
const root = fileURLToPath(new URL('../', import.meta.url));
import { buildIfNeeded } from './java-runtime.mjs';
const selection = process.argv[2];
if (selection !== 'ui') buildIfNeeded();
if (selection && !['api', 'ui'].includes(selection)) throw Error('Choose api or ui.');
for (const group of selection ? [selection] : ['api', 'ui'])
  for (const name of readdirSync(new URL('../tests/' + group + '/', import.meta.url))
    .filter((n) => n.endsWith('.mjs'))
    .sort()) {
    console.log('\n' + group + '/' + name);
    const result = spawnSync(
      process.execPath,
      [...(group === 'ui' ? ['--experimental-vm-modules'] : []), 'tests/' + group + '/' + name],
      { cwd: root, env: process.env, stdio: 'inherit' },
    );
    if (result.error) throw result.error;
    if (result.status !== 0) process.exit(result.status ?? 1);
  }
