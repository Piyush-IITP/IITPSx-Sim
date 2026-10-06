/*******************************************************************************
 * Author : PIYUSH KUMAR
 * User ID: 2501AI01
 * Course : CS2102 Digital Logic and Computer Organization
 *
 * DECLARATION OF AUTHORSHIP - "I declare that this submission is entirely my own work, neither
 * copied from nor shared with others."
 *
 * The whole page. It shows the output of the real asm/emu (run by api.js);
 * it does not emulate anything itself.
 ******************************************************************************/
import { useEffect, useRef, useState } from 'react';

const ZERO = { a: 0, b: 0, pc: 0, sp: 0 };
const START = `; type IITPSx assembly here, or open / pick an example
ldc 6
ldc 7
mul       ; A = 42
ldc 2
div       ; A = 21
HALT`;

const hex = v => (v >>> 0).toString(16).toUpperCase().padStart(8, '0');   // 32-bit two's complement

// "PC=00000002 00000013  mul    0\tA=7 B=6 SP=0"  ->  {pc, text, a, b, sp}
function parseTrace(line) {
  const m = line.match(/^PC=([0-9a-f]+) ([0-9a-f]+)\s+(\S+)\s+(-?\d+)\s+A=(-?\d+) B=(-?\d+) SP=(-?\d+)/);
  if (!m) return null;
  return { pc: parseInt(m[1], 16), text: m[3] + ' ' + m[4], a: +m[5], b: +m[6], sp: +m[7] };
}

// .lst text -> rows {addr, word, text}, or {error: true, line, text} for "ERROR <line> <message>"
function parseListing(text) {
  const rows = [];
  for (const line of text.split('\n')) {
    let m;
    if ((m = line.match(/^([0-9a-f]{8}) ([0-9a-f]{8}) (.*)$/i)))
      rows.push({ addr: parseInt(m[1], 16), word: m[2].toUpperCase(), text: m[3] });
    else if ((m = line.match(/^ERROR (\d+) (.*)$/)))
      rows.push({ error: true, line: m[1], text: m[2] });
  }
  return rows;
}

// emulator output -> memory rows {addr, value, dec} from its "mem[ n] = 0x... (d)" lines
const parseMemory = output => [...output.matchAll(/mem\[\s*(\d+)\s*\] = 0x([0-9a-f]+)\s+\((-?\d+)\)/g)]
  .map(m => ({ addr: +m[1], value: m[2].toUpperCase(), dec: m[3] }));

// console colour of one output line, from how it starts
const lineClass = line => /^(Error|Runtime Error)/.test(line) ? 'error'
  : /^Warning/.test(line) ? 'warn'
  : /^(Assembly complete|HALT encountered)/.test(line) ? 'ok' : '';

export default function App() {
  const [source, setSource] = useState(START);
  const [fileName, setFileName] = useState('untitled.asm');
  const [examples, setExamples] = useState([]);
  const [log, setLog] = useState([{ text: 'Press "Assemble & Run" (Ctrl+Enter).', cls: 'dim' }]);
  const [listing, setListing] = useState([]);
  const [memory, setMemory] = useState(null);   // null until a program has run
  const [states, setStates] = useState([]);     // registers BEFORE each step; the last one is the final state
  const [step, setStep] = useState(0);          // which state is on screen
  const [playing, setPlaying] = useState(false);
  const [speed, setSpeed] = useState(150);      // ms per step while playing
  const [status, setStatus] = useState({ text: '', cls: '' });
  const [busy, setBusy] = useState(false);      // a request is running
  const gutter = useRef(null), editor = useRef(null), consoleBox = useRef(null);
  const listingBox = useRef(null), curRow = useRef(null);

  const live = states.length > 0;
  const last = states.length - 1;
  const cur = states[step] ?? ZERO;
  const prev = states[step - 1];
  const stepTo = i => { setPlaying(false); setStep(Math.max(0, Math.min(last, i))); };

  // fill the Examples menu once
  useEffect(() => {
    fetch('/api/examples').then(r => r.json()).then(setExamples).catch(() => {});
  }, []);

  // Play: one step every `speed` ms, stopping at the final state
  useEffect(() => {
    if (!playing) return;
    if (step >= last) { setPlaying(false); return; }
    const t = setTimeout(() => setStep(s => s + 1), speed);
    return () => clearTimeout(t);
  }, [playing, step, last, speed]);

  // the console always shows its newest line
  useEffect(() => { consoleBox.current.scrollTop = consoleBox.current.scrollHeight; }, [log]);

  // scroll only the listing box (never the page) so the current row is visible below the sticky header
  useEffect(() => {
    const tr = curRow.current, box = listingBox.current;
    if (!tr) return;
    const head = box.querySelector('th').offsetHeight;
    if (tr.offsetTop - head < box.scrollTop) box.scrollTop = tr.offsetTop - head;
    else if (tr.offsetTop + tr.offsetHeight > box.scrollTop + box.clientHeight)
      box.scrollTop = tr.offsetTop + tr.offsetHeight - box.clientHeight;
  }, [step, listing]);

  // send the program to the real asm/emu and turn their output into what the panels show
  async function assembleAndRun(text = source, name = fileName) {
    setPlaying(false);
    setBusy(true);
    const out = [{ text: `=== Assemble ${name} ===`, cls: 'dim' }];
    const say = (t, cls) => { for (const line of t.replace(/\n$/, '').split('\n')) out.push({ text: line, cls: cls ?? lineClass(line) }); };
    try {
      const res = await fetch('/api/run', { method: 'POST', body: JSON.stringify({ source: text }) });
      const data = await res.json();
      if (data.error) throw new Error(data.error);
      say(data.asm.output);
      setListing(parseListing(data.asm.listing));
      setStep(0);
      const emu = data.emu;
      if (!emu) {   // assembly failed, so there is no object file to run
        setStates([]);
        setMemory(null);
        setStatus({ text: 'Assembly failed', cls: 'error' });
        return;
      }
      say('\n=== Run ===', 'dim');
      say(emu.output);
      const all = emu.trace.map(parseTrace).filter(Boolean);
      const fin = emu.output.match(/A: (-?\d+) B: (-?\d+) PC: (-?\d+) SP: (-?\d+)/);
      if (fin) all.push({ a: +fin[1], b: +fin[2], pc: +fin[3], sp: +fin[4], text: '' });
      const err = emu.output.match(/Runtime Error: (.*)/);
      let msg = err ? 'Runtime error: ' + err[1] : 'HALT reached normally';
      if (emu.trace.length >= emu.traceLimit) msg += ` · stepping covers the first ${emu.traceLimit} steps`;
      setStates(all);
      setMemory(parseMemory(emu.output));
      setStatus({ text: msg, cls: err ? 'error' : 'ok' });
    } catch (e) {
      say('Error: ' + e.message + '  (is "make serve" running?)', 'error');
    } finally {
      setLog(out);
      setBusy(false);
    }
  }

  function load(text, name) {
    setSource(text);
    setFileName(name);
    if (editor.current) editor.current.scrollTop = 0;
  }
  async function openFile(e) {
    const file = e.target.files[0];
    if (file) load(await file.text(), file.name);
    e.target.value = '';   // so opening the same file again still works
  }
  function saveFile() {
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([source], { type: 'text/plain' }));
    a.download = fileName;
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  }
  async function pickExample(path) {
    if (!path) return;
    const text = await (await fetch('/api/example?path=' + encodeURIComponent(path))).text();
    const name = path.split('/').pop();
    load(text, name);
    assembleAndRun(text, name);
  }
  function togglePlay() {
    if (playing) return setPlaying(false);
    if (last < 1) return;
    if (step >= last) setStep(0);
    setPlaying(true);
  }

  // keyboard: Ctrl+Enter runs from anywhere; arrows / Home / End / Space step, except while typing
  useEffect(() => {
    const onKey = e => {
      if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) { e.preventDefault(); assembleAndRun(); return; }
      if (['TEXTAREA', 'SELECT', 'INPUT'].includes(e.target.tagName) || !live) return;
      if (e.key === ' ' && e.target.tagName === 'BUTTON') return;   // the browser already clicks it
      const keys = { ArrowLeft: step - 1, ArrowRight: step + 1, Home: 0, End: last };
      if (e.key in keys) { e.preventDefault(); stepTo(keys[e.key]); }
      else if (e.key === ' ') { e.preventDefault(); togglePlay(); }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  });   // re-attached every render, so it always sees the current program and step

  const lineCount = source.split('\n').length;
  const now = !live ? (status.text === 'Assembly failed' ? 'Not run: fix the assembler errors first.' : 'No program run yet.')
    : step === last ? `Step ${step} of ${last} · final state (after the whole run)`
    : `Step ${step} of ${last} · about to execute  ${cur.text}  at address ${cur.pc}`;

  return (
    <>
      <header>
        <h1>IITPSx <small>assembler &amp; emulator</small></h1>
        <label className="btn" title="Open an .asm file from your computer">
          Open<input type="file" accept=".asm,.txt" hidden onChange={openFile} />
        </label>
        <button onClick={saveFile} title="Download the editor contents">Save</button>
        <select value="" onChange={e => pickExample(e.target.value)} aria-label="Load an example">
          <option value="">Examples…</option>
          {examples.map(p => <option key={p} value={p}>{p.split('/').pop()}</option>)}
        </select>
        <button className="primary" onClick={() => assembleAndRun()} disabled={busy} title="Ctrl+Enter">Assemble &amp; Run</button>
        <span className="file-name">{fileName}</span>
      </header>

      <main>
        <div className="col">
          <section>
            <h2>Editor</h2>
            <div className="editor">
              <pre className="gutter" ref={gutter}>{Array.from({ length: lineCount }, (_, i) => i + 1).join('\n')}</pre>
              <textarea ref={editor} value={source} spellCheck={false} wrap="off" aria-label="Assembly source"
                        onChange={e => setSource(e.target.value)}
                        onScroll={e => { gutter.current.scrollTop = e.target.scrollTop; }} />
            </div>
          </section>
          <section>
            <h2>Console <button onClick={() => setLog([])}>Clear</button></h2>
            <pre className="console" ref={consoleBox}>
              {log.map((l, i) => <span key={i} className={l.cls}>{l.text + '\n'}</span>)}
            </pre>
          </section>
        </div>

        <div className="col">
          <section>
            <h2>Registers</h2>
            <div className="regs">
              {['a', 'b', 'pc', 'sp'].map(r => (
                <div key={r} className={prev && prev[r] !== cur[r] ? 'changed' : ''}>
                  <b>{r.toUpperCase()}</b>
                  <span><code>0x{hex(cur[r])}</code><small>{cur[r]}</small></span>
                </div>
              ))}
            </div>
            <div className="controls">
              <button onClick={() => stepTo(0)} title="First step (Home)">⏮</button>
              <button onClick={() => stepTo(step - 1)} title="Previous step (←)">◀</button>
              <button onClick={togglePlay} title="Play / pause (Space)">{playing ? '⏸ Pause' : '▶ Play'}</button>
              <button onClick={() => stepTo(step + 1)} title="Next step (→)">▶</button>
              <button onClick={() => stepTo(last)} title="Final state (End)">⏭</button>
              <input type="range" min="0" max={Math.max(0, last)} value={step} aria-label="Step"
                     onChange={e => stepTo(+e.target.value)} />
              <select value={speed} onChange={e => setSpeed(+e.target.value)} aria-label="Speed">
                <option value="500">slow</option><option value="150">normal</option><option value="20">fast</option>
              </select>
            </div>
            <div className="now mono">{now}</div>
            <div className={'status ' + status.cls}>{status.text}</div>
          </section>

          <section>
            <h2>Listing <span className="note">.lst</span></h2>
            <div className="scroll" ref={listingBox}>
              <table>
                <thead><tr><th>Address</th><th>Word</th><th>Instruction</th></tr></thead>
                <tbody>
                  {listing.map((row, i) => row.error
                    ? <tr key={i} className="error"><td>line {row.line}</td><td>ERROR</td><td>{row.text}</td></tr>
                    : (
                      <tr key={i} ref={live && row.addr === cur.pc ? curRow : null}
                          className={live && row.addr === cur.pc ? 'cur' : ''}>
                        <td>{hex(row.addr)}</td><td>{row.word}</td><td>{row.text}</td>
                      </tr>
                    ))}
                </tbody>
              </table>
            </div>
          </section>

          <section>
            <h2>Memory <span className="note">final, non-zero words</span></h2>
            <div className="scroll">
              <table>
                <thead><tr><th>Address</th><th>Value</th><th>Decimal</th></tr></thead>
                <tbody>
                  {memory && !memory.length && <tr><td colSpan={3}>(all zero)</td></tr>}
                  {memory?.map(m => (
                    <tr key={m.addr}>
                      <td>0x{m.addr.toString(16).toUpperCase().padStart(4, '0')}</td>
                      <td className="val">0x{m.value}</td><td>{m.dec}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>
        </div>
      </main>
    </>
  );
}
