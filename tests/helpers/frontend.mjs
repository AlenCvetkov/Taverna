import vm from 'node:vm';
import { readFileSync } from 'node:fs';
const entry = new URL('../../public/js/application.js', import.meta.url);
export async function loadFrontend(context) {
  if (!vm.SourceTextModule) throw Error('Run UI tests with npm run test:ui (VM modules required).');
  const modules = new Map();
  function load(url) {
    const key = url.href;
    if (modules.has(key)) return modules.get(key);
    const module = new vm.SourceTextModule(readFileSync(url, 'utf8'), { context, identifier: key });
    modules.set(key, module);
    return module;
  }
  const main = load(entry);
  await main.link((specifier, reference) => load(new URL(specifier, reference.identifier)));
  await main.evaluate();
  for (const module of modules.values())
    for (const [name, value] of Object.entries(module.namespace))
      if (name !== 'state') context[name] = value;
  const stateModule = modules.get(new URL('../../public/js/state.js', import.meta.url).href);
  const state = stateModule.namespace.state;
  for (const key of Object.keys(state))
    Object.defineProperty(context, key, {
      configurable: true,
      get: () => state[key],
      set: (value) => {
        state[key] = value;
      },
    });
  main.namespace.initializeApplication({ autoLogin: false });
  return { state, modules };
}
