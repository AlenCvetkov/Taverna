import { existsSync, readdirSync, statSync } from 'node:fs';
import { spawn, spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { join } from 'node:path';

const root = fileURLToPath(new URL('../', import.meta.url));
const jar = join(root, 'target', 'taverna.jar');
const windows = process.platform === 'win32';
const jetbrains = join(process.env.ProgramFiles || 'C:\\Program Files', 'JetBrains');
const executable = windows ? 'java.exe' : 'java';
const tools = windows && existsSync(jetbrains)
  ? readdirSync(jetbrains).filter(n => n.startsWith('IntelliJ IDEA')).sort().reverse().map(n => join(jetbrains, n))
  : [];
const home = [process.env.JAVA_HOME, ...tools.map(p => join(p,'jbr'))]
  .find(p => p && existsSync(join(p,'bin',executable)));
const java = home ? join(home,'bin',executable) : executable;

function needsBuild() {
  if (!existsSync(jar)) return true;
  const last = statSync(jar).mtimeMs;
  return ['pom.xml','src/main','public','shared','migrations'].some(path => {
    const base = join(root, path);
    return statSync(base).mtimeMs > last || (statSync(base).isDirectory() &&
      readdirSync(base,{recursive:true}).some(file => statSync(join(base,file)).mtimeMs > last));
  });
}

export function buildIfNeeded() {
  if (!needsBuild()) return;
  const bundled = tools.map(p => join(p,'plugins','maven-plugin','lib','maven3','bin','mvn.cmd')).find(p => existsSync(p));
  const command = bundled ? '"' + bundled + '"' : windows ? 'mvnw.cmd' : './mvnw';
  const result = spawnSync(command + ' -q package', {
    cwd:root, shell:true, stdio:'inherit', env:home ? {...process.env,JAVA_HOME:home} : process.env
  });
  if (result.status !== 0) throw Error('Build failed. Open pom.xml in IntelliJ IDEA with JDK 21 or later.');
}

export function startJava(options = {}) {
  // A relative path avoids Windows launchers converting Cyrillic folder names to '?'.
  const args = ['--enable-native-access=ALL-UNNAMED','-XX:TieredStopAtLevel=1','-Dtaverna.watchParent=true','-jar','target/taverna.jar'];
  if (options.env?.SQLITE_PATH) args.push('--server.address=127.0.0.1');
  return spawn(java,args,{
    cwd:root, stdio:'inherit', ...options, windowsHide:true
  });
}
