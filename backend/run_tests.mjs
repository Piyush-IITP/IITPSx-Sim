/*******************************************************************************
 * Author : PIYUSH KUMAR
 * User ID: 2501AI01
 * Course : CS2102 Digital Logic and Computer Organization
 *
 * DECLARATION OF AUTHORSHIP - "I declare that this submission is entirely my own work, neither
 * copied from nor shared with others."
 *
 * Assemble and run every test program; write a .log next to each .asm.
 * Usage:  make test     (or, from the project folder: node backend/run_tests.mjs)
 * Node instead of a shell loop, so it works the same in PowerShell, cmd, bash and Linux.
 ******************************************************************************/
import { spawnSync } from 'node:child_process';
import { closeSync, existsSync, openSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');   // the project folder
const EXE = process.platform === 'win32' ? '.exe' : '';
const ASM = path.join(ROOT, 'backend', 'asm' + EXE);
const EMU = path.join(ROOT, 'backend', 'emu' + EXE);

// Run a program from the project folder; return [exit code, stdout+stderr].
// Both streams go to ONE file, so the lines stay in the order they were printed.
function run(args) {
  const outFile = path.join(tmpdir(), `iitpsx-test-${process.pid}.txt`);
  const fd = openSync(outFile, 'w');
  const p = spawnSync(args[0], args.slice(1), { cwd: ROOT, stdio: ['ignore', fd, fd] });
  closeSync(fd);
  const output = readFileSync(outFile, 'utf8').replace(/\r\n/g, '\n');   // Windows writes \r\n
  rmSync(outFile);
  return [p.status, output];
}

process.chdir(ROOT);
const tests = readdirSync('backend/tests').filter(f => f.endsWith('.asm')).sort().map(f => 'backend/tests/' + f);
for (const src of [...tests, 'backend/bubble.asm']) {   // '/' paths, so the logs look the same on every system
  const base = src.slice(0, -'.asm'.length);
  console.log('== ' + src);
  let [, log] = run([ASM, src]);                         // writes base.o (only if no errors) and base.lst
  if (existsSync(base + '.o')) {
    const [code, out] = run([EMU, base + '.o']);
    log += `\n===== Emulator: emu ${base}.o =====\n` + out + `[emulator exit code: ${code}]\n`;
  }
  writeFileSync(base + '.log', log, 'utf8');
  console.log(log.replace(/\n+$/, '').split('\n').pop());   // one-line summary per test
}
