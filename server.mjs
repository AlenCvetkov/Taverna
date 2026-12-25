// Compatibility entry point for npm start and existing IDE shortcuts.
import { buildIfNeeded, startJava } from './scripts/java-runtime.mjs';
buildIfNeeded();
const server = startJava();
for (const signal of ['SIGINT','SIGTERM']) process.once(signal, () => server.kill(signal));
server.on('error', error => {
  console.error('Java 21+ is required.', error.message);
  process.exitCode = 1;
});
server.on('exit', code => { process.exitCode = code ?? 0; });
