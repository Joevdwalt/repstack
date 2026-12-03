import { spawnSync } from 'node:child_process';
import { pathToFileURL } from 'node:url';

export function runChecks(run = name => spawnSync('task', [name], { stdio: 'inherit' })) {
  let failed = false;
  for (const name of ['code:typecheck', 'code:tslint', 'test:coverage', 'code:quality']) {
    try {
      const result = run(name);
      if (result.status !== 0 || result.error || result.signal) failed = true;
    } catch (error) { console.error(`${name}: ${error.message}`); failed = true; }
  }
  return failed ? 1 : 0;
}
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) process.exitCode = runChecks();
