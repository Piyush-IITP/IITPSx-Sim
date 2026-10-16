/*******************************************************************************
 * Author : PIYUSH KUMAR
 * User ID: 2501AI01
 * Course : CS2102 Digital Logic and Computer Organization
 *
 * DECLARATION OF AUTHORSHIP - "I declare that this submission is entirely my own work, neither
 * copied from nor shared with others."
 *
 * The page's backend, as a Vite plugin: Vite's own server (npm run dev) answers
 *   GET  /api/examples          every example .asm in backend/
 *   GET  /api/example?path=...  one example's text
 *   POST /api/run  {source}     run the REAL asm and emu on it, return their output
 * The page never emulates anything, so it can never disagree with the C++ programs.
 ******************************************************************************/
import { spawn } from 'node:child_process';
import { closeSync, existsSync, mkdtempSync, openSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');   // the project folder
const EXE = process.platform === 'win32' ? '.exe' : '';
const ASM = path.join(ROOT, 'backend', 'asm' + EXE);
const EMU = path.join(ROOT, 'backend', 'emu' + EXE);
const MAX_SOURCE = 100_000;   // characters of assembly accepted from the browser
const MAX_TRACE = 5000;       // trace lines sent back; an infinite loop would print 10 million
const TIMEOUT = 30_000;       // ms before a stuck program is killed

// Run a program to the end. stdout and stderr go to ONE file, so lines stay in the order printed.
function run(cmd, args, cwd) {
  return new Promise(resolve => {
    const outFile = path.join(cwd, 'out.txt');
    const fd = openSync(outFile, 'w');
    const p = spawn(cmd, args, { cwd, stdio: ['ignore', fd, fd], timeout: TIMEOUT });
    closeSync(fd);   // the child has its own copy of the handle
    const done = code => {
      let output = readFileSync(outFile, 'utf8').replace(/\r\n/g, '\n');
      if (code === null) output += '\n(stopped: took longer than 30 s)\n';
      resolve({ code, output });
    };
    p.on('close', done);
    p.on('error', err => resolve({ code: -1, output: String(err) }));
  });
}

// Run 'emu -trace prog.o' and keep only the first MAX_TRACE trace lines, then stop it.
function trace(cwd) {
  return new Promise(resolve => {
    const p = spawn(EMU, ['-trace', 'prog.o'], { cwd, stdio: ['ignore', 'pipe', 'ignore'] });
    const lines = [];
    let rest = '', stopped = false;
    p.stdout.setEncoding('utf8');
    p.stdout.on('data', chunk => {
      if (stopped) return;
      const parts = (rest + chunk).split('\n');
      rest = parts.pop();   // the last piece may be half a line
      for (const line of parts) {
        if (!line.startsWith('PC=') || lines.length >= MAX_TRACE) {   // trace over (memory dump follows) or enough
          stopped = true;
          p.kill();
          return;
        }
        lines.push(line.replace(/\r$/, ''));
      }
    });
    p.on('close', () => resolve(lines));   // only after the process has really exited
    p.on('error', () => resolve(lines));
  });
}

// Parse symbol table output from asm
function parseSymbols(output) {
  const symbols = [];
  let inSymbols = false;
  for (const line of output.split('\n')) {
    if (line.startsWith('Symbol table:')) { inSymbols = true; continue; }
    if (inSymbols) {
      if (line.startsWith('Binary:') || line.startsWith('Listing:')) break;
      const m = line.match(/^\s*([A-Za-z_]\w*)\s*=\s*(-?\d+)/);
      if (m) {
        const val = parseInt(m[2], 10);
        symbols.push({ name: m[1], value: val, hex: '0x' + (val >>> 0).toString(16).toUpperCase().padStart(8, '0') });
      }
    }
  }
  return symbols;
}

// Assemble source code only and extract listing and symbols
async function assembleOnly(source) {
  const tmp = mkdtempSync(path.join(tmpdir(), 'iitpsx-'));
  try {
    writeFileSync(path.join(tmp, 'prog.asm'), source, 'utf8');
    const asm = await run(ASM, ['prog.asm'], tmp);
    const lst = path.join(tmp, 'prog.lst');
    const listing = existsSync(lst) ? readFileSync(lst, 'utf8').replace(/\r\n/g, '\n') : '';
    const symbols = parseSymbols(asm.output);
    return { asm: { ...asm, listing, symbols } };
  } finally {
    try { rmSync(tmp, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 }); } catch {}
  }
}

// Assemble in a fresh temporary folder; if that works, run twice: untraced for the
// complete final state, traced for stepping (the trace may be cut off at MAX_TRACE).
async function assembleAndRun(source) {
  const tmp = mkdtempSync(path.join(tmpdir(), 'iitpsx-'));
  try {
    writeFileSync(path.join(tmp, 'prog.asm'), source, 'utf8');
    const asm = await run(ASM, ['prog.asm'], tmp);
    const lst = path.join(tmp, 'prog.lst');
    const listing = existsSync(lst) ? readFileSync(lst, 'utf8').replace(/\r\n/g, '\n') : '';   // Windows writes \r\n
    const symbols = parseSymbols(asm.output);
    const result = { asm: { ...asm, listing, symbols }, emu: null };
    if (asm.code === 0) {
      const emu = await run(EMU, ['prog.o'], tmp);
      result.emu = { ...emu, trace: await trace(tmp), traceLimit: MAX_TRACE };
    }
    return result;
  } finally {
    try { rmSync(tmp, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 }); } catch { /* a leftover temp folder is harmless */ }
  }
}

// every .asm under backend/, as 'backend/tests/test01.asm' style paths
const listExamples = () => readdirSync(path.join(ROOT, 'backend'), { recursive: true })
  .filter(f => f.endsWith('.asm'))
  .map(f => 'backend/' + f.split(path.sep).join('/'))
  .sort();

function send(res, status, data) {
  res.statusCode = status;
  res.setHeader('Content-Type', 'application/json');
  res.end(JSON.stringify(data));
}

async function handle(req, res, next) {
  const url = new URL(req.url, 'http://localhost');
  if (req.method === 'GET' && url.pathname === '/api/examples') return send(res, 200, listExamples());
  if (req.method === 'GET' && url.pathname === '/api/example') {
    const name = url.searchParams.get('path');
    if (!listExamples().includes(name)) return send(res, 404, { error: 'no such example' });   // only listed files: no '../' tricks
    res.setHeader('Content-Type', 'text/plain; charset=utf-8');
    return res.end(readFileSync(path.join(ROOT, name), 'utf8'));
  }
  if (req.method === 'POST' && url.pathname === '/api/assemble') {
    let body = '';
    for await (const chunk of req) {
      body += chunk;
      if (body.length > MAX_SOURCE) return send(res, 413, { error: 'source too large' });
    }
    let source;
    try { source = JSON.parse(body).source; } catch {}
    if (typeof source !== 'string') return send(res, 400, { error: 'bad request' });
    if (!existsSync(ASM)) return send(res, 500, { error: "asm not built: run 'make' first" });
    try {
      return send(res, 200, await assembleOnly(source));
    } catch (err) {
      return send(res, 500, { error: String(err.message) });
    }
  }
  if (req.method === 'POST' && url.pathname === '/api/run') {
    let body = '';
    for await (const chunk of req) {
      body += chunk;
      if (body.length > MAX_SOURCE) return send(res, 413, { error: 'source too large' });
    }
    let source;
    try { source = JSON.parse(body).source; } catch { /* handled below */ }
    if (typeof source !== 'string') return send(res, 400, { error: 'bad request' });
    if (!existsSync(ASM) || !existsSync(EMU)) return send(res, 500, { error: "asm/emu not built: run 'make' first" });
    try {
      return send(res, 200, await assembleAndRun(source));
    } catch (err) {
      return send(res, 500, { error: String(err.message) });
    }
  }
  next();   // anything else: Vite serves the page itself
}

export function iitpsxApi() {
  return {
    name: 'iitpsx-api',
    configureServer: server => { server.middlewares.use(handle); },
    configurePreviewServer: server => { server.middlewares.use(handle); },
  };
}
