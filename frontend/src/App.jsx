/*******************************************************************************
 * Author : PIYUSH KUMAR
 * User ID: 2501AI01
 * Course : CS2102 Digital Logic and Computer Organization
 *
 * DECLARATION OF AUTHORSHIP - "I declare that this submission is entirely my own work, neither
 * copied from nor shared with others."
 ******************************************************************************/
import { useEffect, useRef, useState } from 'react';
import { clientAssemble, clientEmulate } from './sim.js';
import { BUNDLED_EXAMPLES } from './examples.js';

// Default zero state and starter assembly program
const ZERO = { a: 0, b: 0, pc: 0, sp: 0 };
const RUN_INIT = { a: 0, b: 0, pc: 0, sp: 4096 };
const START = `; type IITPSx assembly here, or open / pick an example
ldc 6
ldc 7
mul       ; A = 42
ldc 2
div       ; A = 21
HALT`;

// Format a number as 8-digit uppercase hex
const hex = v => (v >>> 0).toString(16).toUpperCase().padStart(8, '0');

// Instruction Set Architecture (ISA) reference specifications
const ISA_TABLE = [
  { mnemonic: 'data', opcode: '', operand: 'value', spec: '' },
  { mnemonic: 'ldc', opcode: '0', operand: 'value', spec: 'B := A; A := value;' },
  { mnemonic: 'adc', opcode: '1', operand: 'value', spec: 'A := A + value;' },
  { mnemonic: 'ldl', opcode: '2', operand: 'offset', spec: 'B := A; A := memory[SP + offset];' },
  { mnemonic: 'stl', opcode: '3', operand: 'offset', spec: 'memory[SP + offset] := A; A := B;' },
  { mnemonic: 'ldnl', opcode: '4', operand: 'offset', spec: 'A := memory[A + offset];' },
  { mnemonic: 'stnl', opcode: '5', operand: 'offset', spec: 'memory[A + offset] := B;' },
  { mnemonic: 'add', opcode: '6', operand: '', spec: 'A := B + A;' },
  { mnemonic: 'sub', opcode: '7', operand: '', spec: 'A := B - A;' },
  { mnemonic: 'shl', opcode: '8', operand: '', spec: 'A := B << A;' },
  { mnemonic: 'shr', opcode: '9', operand: '', spec: 'A := B >> A;' },
  { mnemonic: 'adj', opcode: '10', operand: 'value', spec: 'SP := SP + value;' },
  { mnemonic: 'a2sp', opcode: '11', operand: '', spec: 'SP := A; A := B;' },
  { mnemonic: 'sp2a', opcode: '12', operand: '', spec: 'B := A; A := SP;' },
  { mnemonic: 'call', opcode: '13', operand: 'offset', spec: 'B := A; A := PC; PC := PC + offset;' },
  { mnemonic: 'return', opcode: '14', operand: '', spec: 'PC := A; A := B;' },
  { mnemonic: 'brz', opcode: '15', operand: 'offset', spec: 'if A == 0 then PC := PC + offset;' },
  { mnemonic: 'brlz', opcode: '16', operand: 'offset', spec: 'if A < 0 then PC := PC + offset;' },
  { mnemonic: 'br', opcode: '17', operand: 'offset', spec: 'PC := PC + offset;' },
  { mnemonic: 'HALT', opcode: '18', operand: '', spec: '' },
  { mnemonic: 'mul', opcode: '19', operand: '', spec: 'A := B * A;' },
  { mnemonic: 'div', opcode: '20', operand: '', spec: 'if A == 0 then runtime error; else A := B / A;' },
  { mnemonic: 'SET', opcode: '', operand: 'value', spec: '' }
];

// Parse a single emulator trace line into structured state
function parseTrace(line) {
  const m = line.match(/^PC=([0-9a-f]+)\s+([0-9a-f]+)\s+(\S+)\s+(-?\d+)\s+A=(-?\d+)\s+B=(-?\d+)\s+SP=(-?\d+)/i);
  if (!m) return null;
  return {
    pc: parseInt(m[1], 16),
    word: m[2],
    mnemonic: m[3].toLowerCase(),
    operand: +m[4],
    text: m[3] + ' ' + m[4],
    a: +m[5],
    b: +m[6],
    sp: +m[7]
  };
}

// Parse listing text into instruction rows or error entries
function parseListing(text) {
  const rows = [];
  for (const line of text.split('\n')) {
    let m;
    if ((m = line.match(/^([0-9a-f]{8})\s+([0-9a-f]{8})\s+(.*)$/i))) {
      rows.push({ addr: parseInt(m[1], 16), word: m[2].toUpperCase(), text: m[3] });
    } else if ((m = line.match(/^ERROR\s+(\d+)\s+(.*)$/i))) {
      rows.push({ error: true, line: m[1], text: m[2] });
    }
  }
  return rows;
}

// Extract symbol table entries from assembler output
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

// Parse final memory dump lines from emulator output
const parseMemory = output => [...output.matchAll(/mem\[\s*(\d+)\s*\] = 0x([0-9a-f]+)\s+\((-?\d+)\)/g)]
  .map(m => ({ addr: +m[1], value: m[2].toUpperCase(), dec: +m[3] }));

// Determine styling class for console log lines
const lineClass = line => /^(Error|Runtime Error)/i.test(line) ? 'error'
  : /^Warning/i.test(line) ? 'warn'
  : /^(Assembly complete|HALT encountered)/i.test(line) ? 'ok' : '';

export default function App() {
  const [openFiles, setOpenFiles] = useState([
    {
      id: 'f-1',
      name: 'untitled.asm',
      source: START,
      modified: false,
      isAssembled: false,
      listing: [],
      symbols: [],
      states: [],
      initialRam: []
    }
  ]);
  const [activeFileId, setActiveFileId] = useState('f-1');
  const [examples, setExamples] = useState([]);
  const [selectedExample, setSelectedExample] = useState('');
  const [log, setLog] = useState([{ text: 'Assemble code to view listing and enable execution.', cls: 'dim' }]);
  const [step, setStep] = useState(0);
  const [playing, setPlaying] = useState(false);
  const [speed, setSpeed] = useState(150);
  const [status, setStatus] = useState({ text: '', cls: '' });
  const [busy, setBusy] = useState(false);
  const [isArmed, setIsArmed] = useState(false);
  const [activeTab, setActiveTab] = useState('listing');
  const [editorHeight, setEditorHeight] = useState(300);

  const activeFile = openFiles.find(f => f.id === activeFileId) || openFiles[0];
  const source = activeFile?.source ?? '';
  const fileName = activeFile?.name ?? 'untitled.asm';
  const isAssembled = Boolean(activeFile?.isAssembled);
  const listing = activeFile?.listing ?? [];
  const symbols = activeFile?.symbols ?? [];
  const states = activeFile?.states ?? [];
  const initialRam = activeFile?.initialRam ?? [];
  const [theme, setTheme] = useState(() => localStorage.getItem('iitpsx_theme') || 'light');

  const gutter = useRef(null), editor = useRef(null), consoleBox = useRef(null);
  const listingBox = useRef(null), curRow = useRef(null);
  const isDragging = useRef(false), startY = useRef(0), startH = useRef(0);

  const live = states.length > 0;
  const last = Math.max(0, states.length - 1);
  const cur = live ? (states[step] ?? ZERO) : (isAssembled ? RUN_INIT : ZERO);
  const prev = live && step > 0 ? states[step - 1] : null;
  const curRam = live ? (cur.ram ?? []) : initialRam;

  // Sync theme changes with DOM and localStorage
  useEffect(() => {
    document.documentElement.setAttribute('data-theme', theme);
    localStorage.setItem('iitpsx_theme', theme);
  }, [theme]);

  // Load example files list once at startup
  useEffect(() => {
    fetch('/api/examples')
      .then(r => { if (!r.ok) throw new Error(); return r.json(); })
      .then(setExamples)
      .catch(() => setExamples(Object.keys(BUNDLED_EXAMPLES)));
  }, []);

  // Timer playback loop advancing execution steps
  useEffect(() => {
    if (!playing) return;
    if (step >= last) { setPlaying(false); return; }
    const t = setTimeout(() => setStep(s => s + 1), speed);
    return () => clearTimeout(t);
  }, [playing, step, last, speed]);

  // Auto-scroll console to latest log line
  useEffect(() => {
    if (consoleBox.current) consoleBox.current.scrollTop = consoleBox.current.scrollHeight;
  }, [log]);

  // Keep active instruction row in listing tab visible
  useEffect(() => {
    if (activeTab !== 'listing' || !curRow.current || !listingBox.current) return;
    const tr = curRow.current, box = listingBox.current;
    const head = box.querySelector('th')?.offsetHeight || 0;
    if (tr.offsetTop - head < box.scrollTop) box.scrollTop = tr.offsetTop - head;
    else if (tr.offsetTop + tr.offsetHeight > box.scrollTop + box.clientHeight)
      box.scrollTop = tr.offsetTop + tr.offsetHeight - box.clientHeight;
  }, [step, listing, activeTab]);

  // Update step and pause active playback
  const stepTo = i => {
    if (!isArmed) return;
    setPlaying(false);
    setStep(Math.max(0, Math.min(last, i)));
  };

  // Build live memory map and step states from trace output
  function buildExecutionStates(parsedTrace, emuOutput, baseListing) {
    const ram = new Map();
    for (const r of baseListing) {
      if (!r.error && r.word) ram.set(r.addr, parseInt(r.word, 16) | 0);
    }
    const all = [];
    let writesCount = 0;
    let prevWrittenAddr = null;

    for (let i = 0; i < parsedTrace.length; i++) {
      const t = parsedTrace[i];
      const ramList = Array.from(ram.entries()).map(([addr, val]) => ({
        addr,
        value: hex(val),
        dec: val
      }));
      if (t.sp >= 0 && !ram.has(t.sp)) ramList.push({ addr: t.sp, value: '00000000', dec: 0 });
      ramList.sort((a, b) => a.addr - b.addr);

      all.push({
        pc: t.pc,
        text: t.text,
        a: t.a,
        b: t.b,
        sp: t.sp,
        ram: ramList,
        writtenAddr: prevWrittenAddr,
        cycles: i,
        instructions: i,
        writes: writesCount
      });

      if (t.mnemonic === 'stl') {
        const addr = (t.sp + t.operand) >>> 0;
        ram.set(addr, t.a);
        prevWrittenAddr = addr;
        writesCount++;
      } else if (t.mnemonic === 'stnl') {
        const addr = (t.a + t.operand) >>> 0;
        ram.set(addr, t.b);
        prevWrittenAddr = addr;
        writesCount++;
      } else {
        prevWrittenAddr = null;
      }
    }

    const fin = emuOutput.match(/A: (-?\d+) B: (-?\d+) PC: (-?\d+) SP: (-?\d+)/);
    if (fin) {
      for (const m of parseMemory(emuOutput)) ram.set(m.addr, parseInt(m.value, 16) | 0);
      const ramList = Array.from(ram.entries()).map(([addr, val]) => ({
        addr,
        value: hex(val),
        dec: val
      }));
      if (+fin[4] >= 0 && !ram.has(+fin[4])) ramList.push({ addr: +fin[4], value: '00000000', dec: 0 });
      ramList.sort((a, b) => a.addr - b.addr);

      all.push({
        pc: +fin[3],
        text: '',
        a: +fin[1],
        b: +fin[2],
        sp: +fin[4],
        ram: ramList,
        writtenAddr: prevWrittenAddr,
        cycles: parsedTrace.length,
        instructions: parsedTrace.length,
        writes: writesCount
      });
    }
    return all;
  }

  // Invoke backend assembly pass and populate listing and symbol table
  async function handleAssemble(text = source, name = fileName) {
    setPlaying(false);
    setBusy(true);
    setIsArmed(false);
    const out = [{ text: `=== Assemble ${name} ===`, cls: 'dim' }];

    try {
      let data;
      try {
        const res = await fetch('/api/assemble', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ source: text })
        });
        if (!res.ok) throw new Error('HTTP ' + res.status);
        data = await res.json();
        if (data.error) throw new Error(data.error);
      } catch {
        data = { asm: clientAssemble(text) };
      }

      const parsedLst = parseListing(data.asm.listing);
      const parsedSyms = data.asm.symbols || parseSymbols(data.asm.output);
      const hasErrors = data.asm.code !== 0 || parsedLst.some(r => r.error);

      const errorLines = [];
      const warnLines = [];
      for (const line of (data.asm.output || '').split('\n')) {
        const trimmed = line.trim();
        if (/^Error\b/i.test(trimmed)) errorLines.push(trimmed);
        else if (/^Warning\b/i.test(trimmed)) warnLines.push(trimmed);
      }
      for (const r of parsedLst) {
        if (r.error) {
          const errStr = `Error on line ${r.line}: ${r.text}`;
          if (!errorLines.includes(errStr)) errorLines.push(errStr);
        }
      }

      if (hasErrors) {
        if (errorLines.length === 0) errorLines.push('Assembly failed with errors.');
        errorLines.forEach(err => out.push({ text: err, cls: 'error' }));
        warnLines.forEach(w => out.push({ text: w, cls: 'warn' }));
        setOpenFiles(files => files.map(f => f.id === activeFileId ? {
          ...f,
          isAssembled: false,
          listing: parsedLst,
          symbols: [],
          states: [],
          initialRam: []
        } : f));
        setStatus({ text: 'Assembly failed. Correct errors before running.', cls: 'error' });
      } else {
        warnLines.forEach(w => out.push({ text: w, cls: 'warn' }));
        const instCount = parsedLst.filter(r => !r.error && r.word).length;
        const symCount = parsedSyms.length;
        out.push({
          text: `Assembly completed successfully with ${instCount} instruction${instCount === 1 ? '' : 's'}, ${symCount} symbol${symCount === 1 ? '' : 's'}, and 0 errors.`,
          cls: 'ok'
        });

        const initRamMap = new Map();
        for (const r of parsedLst) if (!r.error && r.word) initRamMap.set(r.addr, parseInt(r.word, 16) | 0);
        if (!initRamMap.has(4096)) initRamMap.set(4096, 0);
        const ramList = Array.from(initRamMap.entries())
          .map(([addr, val]) => ({ addr, value: hex(val), dec: val }))
          .sort((a, b) => a.addr - b.addr);

        setOpenFiles(files => files.map(f => f.id === activeFileId ? {
          ...f,
          isAssembled: true,
          modified: false,
          listing: parsedLst,
          symbols: parsedSyms,
          states: [],
          initialRam: ramList
        } : f));
        setStatus({ text: 'Assembly successful. Ready to run.', cls: 'ok' });
      }
    } catch (e) {
      out.push({ text: 'Error: ' + e.message + ' (ensure dev server is running)', cls: 'error' });
      setStatus({ text: 'Assembly error: ' + e.message, cls: 'error' });
    } finally {
      setLog(out);
      setBusy(false);
    }
  }

  // Execute emulator, load memory words, and enable stepping controls
  async function handleRun(text = source) {
    if (!isAssembled) return;
    setPlaying(false);
    setBusy(true);
    const out = [...log, { text: '=== Run ===', cls: 'dim' }];
    const say = t => { for (const l of t.replace(/\n$/, '').split('\n')) out.push({ text: l, cls: lineClass(l) }); };

    try {
      let emu;
      try {
        const res = await fetch('/api/run', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ source: text })
        });
        if (!res.ok) throw new Error('HTTP ' + res.status);
        const data = await res.json();
        if (data.error) throw new Error(data.error);
        emu = data.emu;
        if (!emu) throw new Error('No emulator output returned.');
      } catch {
        const words = listing.filter(r => !r.error && r.word).map(r => ({
          addr: r.addr,
          word: parseInt(r.word, 16) | 0
        }));
        emu = clientEmulate(words);
      }
      say(emu.output);

      const parsedTrace = (emu.trace || []).map(parseTrace).filter(Boolean);
      const computedStates = buildExecutionStates(parsedTrace, emu.output, listing);
      setOpenFiles(files => files.map(f => f.id === activeFileId ? {
        ...f,
        states: computedStates
      } : f));
      setStep(0);
      setIsArmed(true);

      const err = emu.output.match(/Runtime Error: (.*)/);
      let msg = err ? 'Runtime error: ' + err[1] : 'HALT reached normally';
      if (emu.trace?.length >= emu.traceLimit) msg += ` · stepping covers first ${emu.traceLimit} steps`;
      setStatus({ text: msg, cls: err ? 'error' : 'ok' });
    } catch (e) {
      say('Error: ' + e.message, 'error');
      setStatus({ text: 'Run error: ' + e.message, cls: 'error' });
    } finally {
      setLog(out);
      setBusy(false);
    }
  }

  // Add a new blank tab
  function addNewFile() {
    const newId = 'f-' + Date.now();
    const count = openFiles.length + 1;
    setOpenFiles(prev => [...prev, {
      id: newId,
      name: `untitled${count}.asm`,
      source: '; New IITPSx program\nHALT\n',
      modified: false,
      isAssembled: false,
      listing: [],
      symbols: [],
      states: [],
      initialRam: []
    }]);
    setActiveFileId(newId);
    setSelectedExample('');
  }

  // Close an open tab
  function closeFile(idToClose) {
    if (openFiles.length <= 1) return;
    const idx = openFiles.findIndex(f => f.id === idToClose);
    const nextFiles = openFiles.filter(f => f.id !== idToClose);
    setOpenFiles(nextFiles);
    if (activeFileId === idToClose) {
      const nextActive = nextFiles[Math.max(0, idx - 1)] || nextFiles[0];
      setActiveFileId(nextActive.id);
    }
  }

  // Open file from local computer in a new or existing tab
  async function openFile(e) {
    const file = e.target.files[0];
    if (file) {
      setSelectedExample('');
      const text = await file.text();
      const existing = openFiles.find(f => f.name === file.name);
      if (existing) {
        setOpenFiles(files => files.map(f => f.id === existing.id ? {
          ...f,
          source: text,
          modified: false,
          isAssembled: false,
          listing: [],
          symbols: [],
          states: [],
          initialRam: []
        } : f));
        setActiveFileId(existing.id);
      } else {
        const newId = 'f-' + Date.now();
        setOpenFiles(prev => [...prev, {
          id: newId,
          name: file.name,
          source: text,
          modified: false,
          isAssembled: false,
          listing: [],
          symbols: [],
          states: [],
          initialRam: []
        }]);
        setActiveFileId(newId);
      }
      setLog([{ text: `Opened ${file.name}. Click "Assemble" to assemble.`, cls: 'dim' }]);
      setStatus({ text: `Opened ${file.name}. Ready to assemble.`, cls: '' });
    }
    e.target.value = '';
  }

  // Save active editor text to file download
  function saveFile() {
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([source], { type: 'text/plain' }));
    a.download = fileName;
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
    setOpenFiles(files => files.map(f => f.id === activeFileId ? { ...f, modified: false } : f));
  }

  // Fetch and load selected example in a tab
  async function pickExample(path) {
    if (!path) return;
    setSelectedExample(path);
    const name = path.split('/').pop();
    const existing = openFiles.find(f => f.path === path || f.name === name);
    if (existing) {
      setActiveFileId(existing.id);
      return;
    }
    let text = '';
    try {
      const res = await fetch('/api/example?path=' + encodeURIComponent(path));
      if (!res.ok) throw new Error();
      text = await res.text();
    } catch {
      text = BUNDLED_EXAMPLES[path] || '';
    }
    const newId = 'f-' + Date.now();
    setOpenFiles(prev => [...prev, {
      id: newId,
      name,
      path,
      source: text,
      modified: false,
      isAssembled: false,
      listing: [],
      symbols: [],
      states: [],
      initialRam: []
    }]);
    setActiveFileId(newId);
    setLog([{ text: `Opened ${name}. Click "Assemble" to assemble.`, cls: 'dim' }]);
    setStatus({ text: `Opened ${name}. Ready to assemble.`, cls: '' });
  }

  // Toggle playback between play and pause
  function togglePlay() {
    if (!isArmed) return;
    if (playing) return setPlaying(false);
    if (last < 1) return;
    if (step >= last) setStep(0);
    setPlaying(true);
  }

  // Mouse drag handler for horizontal splitter between editor and console
  const onMouseDownResizer = e => {
    isDragging.current = true;
    startY.current = e.clientY;
    startH.current = editorHeight;
    document.body.style.cursor = 'row-resize';
    document.body.style.userSelect = 'none';

    const onMouseMove = ev => {
      if (!isDragging.current) return;
      const delta = ev.clientY - startY.current;
      const newH = Math.max(100, Math.min(window.innerHeight - 200, startH.current + delta));
      setEditorHeight(newH);
    };

    const onMouseUp = () => {
      isDragging.current = false;
      document.body.style.cursor = '';
      document.body.style.userSelect = '';
      window.removeEventListener('mousemove', onMouseMove);
      window.removeEventListener('mouseup', onMouseUp);
    };

    window.addEventListener('mousemove', onMouseMove);
    window.addEventListener('mouseup', onMouseUp);
  };

  // Keyboard navigation shortcuts
  useEffect(() => {
    const onKey = e => {
      if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) {
        e.preventDefault();
        if (!isAssembled) handleAssemble();
        else handleRun();
        return;
      }
      if (['TEXTAREA', 'SELECT', 'INPUT'].includes(e.target.tagName) || !isArmed || !live) return;
      if (e.key === ' ' && e.target.tagName === 'BUTTON') return;
      const keys = { ArrowLeft: step - 1, ArrowRight: step + 1, Home: 0, End: last };
      if (e.key in keys) { e.preventDefault(); stepTo(keys[e.key]); }
      else if (e.key === ' ') { e.preventDefault(); togglePlay(); }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  });

  const lineCount = source.split('\n').length;
  const now = !isArmed
    ? (isAssembled ? 'Assembly ready. Click Run to initialize registers and RAM.' : 'Program not assembled yet.')
    : step === last
      ? `Step ${step} of ${last} · final state`
      : `Step ${step} of ${last} · about to execute ${cur.text} at PC ${cur.pc}`;

  return (
    <>
      <header>
        <h1>IITPSx <small>Assembler &amp; Emulator</small></h1>
        <label className="btn" title="Open an .asm file from your computer">
          Open<input type="file" accept=".asm,.txt" hidden onChange={openFile} />
        </label>
        <button onClick={saveFile} title="Download the editor contents">Save</button>
        <select
          value={selectedExample}
          onChange={e => {
            if (e.target.value) pickExample(e.target.value);
            else setSelectedExample('');
          }}
          aria-label="Load an example"
        >
          <option value="">Examples…</option>
          {examples.map(p => <option key={p} value={p}>{p.split('/').pop()}</option>)}
        </select>
        <button className="primary" onClick={() => handleAssemble()} disabled={busy} title="Assemble code">
          Assemble
        </button>
        <button className="btn-run" onClick={() => handleRun()} disabled={!isAssembled || busy} title="Run assembled program">
          Run
        </button>
        <div className="theme-toggle-wrap">
          <button
            type="button"
            role="switch"
            aria-checked={theme === 'dark'}
            aria-label="Toggle dark mode"
            className={`theme-pill ${theme === 'dark' ? 'dark' : ''}`}
            onClick={() => setTheme(t => t === 'light' ? 'dark' : 'light')}
          >
            <span className="theme-knob">
              <svg className="theme-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor">
                <circle cx="12" cy="12" r="5" strokeWidth="1.8" />
                <path d="M 12 7 A 5 5 0 0 1 12 17 Z" fill="currentColor" stroke="none" />
                <line x1="12" y1="1.5" x2="12" y2="4" strokeWidth="1.8" strokeLinecap="round" />
                <line x1="12" y1="20" x2="12" y2="22.5" strokeWidth="1.8" strokeLinecap="round" />
                <line x1="1.5" y1="12" x2="4" y2="12" strokeWidth="1.8" strokeLinecap="round" />
                <line x1="20" y1="12" x2="22.5" y2="12" strokeWidth="1.8" strokeLinecap="round" />
                <line x1="4.5" y1="4.5" x2="6.5" y2="6.5" strokeWidth="1.8" strokeLinecap="round" />
                <line x1="17.5" y1="17.5" x2="19.5" y2="19.5" strokeWidth="1.8" strokeLinecap="round" />
                <line x1="4.5" y1="19.5" x2="6.5" y2="17.5" strokeWidth="1.8" strokeLinecap="round" />
                <line x1="17.5" y1="6.5" x2="19.5" y2="4.5" strokeWidth="1.8" strokeLinecap="round" />
              </svg>
            </span>
          </button>
          <span className="theme-label">{theme === 'dark' ? 'DARK' : 'LIGHT'}</span>
        </div>
      </header>

      <main>
        <div className="left-col">
          <section className="editor-section" style={{ height: `${editorHeight}px` }}>
            <div className="editor-tab-bar">
              <div className="editor-tabs">
                {openFiles.map(f => (
                  <button
                    key={f.id}
                    type="button"
                    className={`editor-tab ${f.id === activeFileId ? 'active' : ''}`}
                    onClick={() => {
                      setPlaying(false);
                      setActiveFileId(f.id);
                      setStep(0);
                    }}
                    title={f.name}
                  >
                    <span className="tab-name">{f.name}{f.modified ? ' •' : ''}</span>
                    {openFiles.length > 1 && (
                      <span
                        className="tab-close"
                        role="button"
                        title="Close tab"
                        onClick={e => {
                          e.stopPropagation();
                          closeFile(f.id);
                        }}
                      >
                        ×
                      </span>
                    )}
                  </button>
                ))}
                <button type="button" className="tab-add" onClick={addNewFile} title="New file">
                  +
                </button>
              </div>
            </div>
            <div className="editor-wrap">
              <pre className="gutter" ref={gutter}>{Array.from({ length: lineCount }, (_, i) => i + 1).join('\n')}</pre>
              <textarea
                ref={editor}
                value={source}
                spellCheck={false}
                wrap="off"
                aria-label="Assembly source"
                onChange={e => {
                  const val = e.target.value;
                  setOpenFiles(files => files.map(f => f.id === activeFileId ? {
                    ...f,
                    source: val,
                    modified: true,
                    isAssembled: false
                  } : f));
                  if (isArmed) setIsArmed(false);
                }}
                onScroll={e => { gutter.current.scrollTop = e.target.scrollTop; }}
              />
            </div>
          </section>

          <div className="resizer-h" onMouseDown={onMouseDownResizer} title="Drag to resize panels">
            <div className="resizer-line" />
          </div>

          <section className="console-section">
            <h2>Console <button onClick={() => setLog([])}>Clear</button></h2>
            <pre className="console" ref={consoleBox}>
              {log.map((l, i) => <span key={i} className={l.cls}>{l.text + '\n'}</span>)}
            </pre>
          </section>
        </div>

        <div className="right-col">
          <section className="controls-section">
            <h2>Registers</h2>
            <div className="regs">
              {['a', 'b', 'pc', 'sp'].map(r => (
                <div key={r} className={`reg-card ${prev && prev[r] !== cur[r] ? 'changed' : ''}`}>
                  <b>{r.toUpperCase()}</b>
                  <code>0x{hex(cur[r])}</code>
                  <small>{cur[r]}</small>
                </div>
              ))}
            </div>
            <div className="controls">
              <button onClick={() => stepTo(0)} disabled={!isArmed} title="First step (Home)">⏮</button>
              <button onClick={() => stepTo(step - 1)} disabled={!isArmed} title="Previous step (←)">◀</button>
              <button onClick={togglePlay} disabled={!isArmed} title="Play / pause (Space)">{playing ? '⏸ Pause' : '▶ Play'}</button>
              <button onClick={() => stepTo(step + 1)} disabled={!isArmed} title="Next step (→)">▶</button>
              <button onClick={() => stepTo(last)} disabled={!isArmed} title="Final state (End)">⏭</button>
              <input
                type="range"
                min="0"
                max={Math.max(0, last)}
                value={step}
                disabled={!isArmed}
                aria-label="Step"
                onChange={e => stepTo(+e.target.value)}
              />
              <select value={speed} onChange={e => setSpeed(+e.target.value)} aria-label="Speed">
                <option value="500">slow</option><option value="150">normal</option><option value="20">fast</option>
              </select>
            </div>
            <div className="now mono">{now}</div>
            <div className={'status ' + status.cls}>{status.text}</div>
          </section>

          <div className="tabbed-card">
            <div className="tab-nav">
              <button className={`tab-btn ${activeTab === 'listing' ? 'active' : ''}`} onClick={() => setActiveTab('listing')}>
                Listing
              </button>
              <button className={`tab-btn ${activeTab === 'memory' ? 'active' : ''}`} onClick={() => setActiveTab('memory')}>
                Memory
              </button>
              <button className={`tab-btn ${activeTab === 'symbols' ? 'active' : ''}`} onClick={() => setActiveTab('symbols')}>
                Symbol Table {symbols.length ? `(${symbols.length})` : ''}
              </button>
              <button className={`tab-btn ${activeTab === 'stats' ? 'active' : ''}`} onClick={() => setActiveTab('stats')}>
                Execution Stats
              </button>
              <button className={`tab-btn ${activeTab === 'isa' ? 'active' : ''}`} onClick={() => setActiveTab('isa')}>
                ISA
              </button>
            </div>

            <div className="tab-content" ref={listingBox}>
              {activeTab === 'listing' && (
                <table>
                  <thead>
                    <tr><th>Address</th><th>Word</th><th>Instruction</th></tr>
                  </thead>
                  <tbody>
                    {listing.length === 0 && (
                      <tr><td colSpan={3} className="dim">Assemble a program to display the listing.</td></tr>
                    )}
                    {listing.map((row, i) => row.error ? (
                      <tr key={i} className="error"><td>line {row.line}</td><td>ERROR</td><td>{row.text}</td></tr>
                    ) : (
                      <tr
                        key={i}
                        ref={isArmed && live && row.addr === cur.pc ? curRow : null}
                        className={isArmed && live && row.addr === cur.pc ? 'cur' : ''}
                      >
                        <td>{hex(row.addr)}</td><td>{row.word}</td><td>{row.text}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}

              {activeTab === 'memory' && (
                <table>
                  <thead>
                    <tr><th>Address</th><th>Hex</th><th>Decimal</th></tr>
                  </thead>
                  <tbody>
                    {curRam.length === 0 && (
                      <tr><td colSpan={3} className="dim">No active RAM data. Assemble or run to inspect memory.</td></tr>
                    )}
                    {curRam.map(m => (
                      <tr key={m.addr} className={live && cur.writtenAddr === m.addr ? 'mem-written' : ''}>
                        <td>
                          0x{m.addr.toString(16).toUpperCase().padStart(4, '0')}
                          {cur.sp === m.addr && <span className="sp-badge">SP</span>}
                        </td>
                        <td className="val">0x{m.value}</td>
                        <td>{m.dec}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}

              {activeTab === 'symbols' && (
                <table>
                  <thead>
                    <tr><th>Symbol Label</th><th>Resolved Address</th></tr>
                  </thead>
                  <tbody>
                    {symbols.length === 0 ? (
                      <tr><td colSpan={2} className="dim">No symbols defined.</td></tr>
                    ) : (
                      symbols.map(s => (
                        <tr key={s.name}>
                          <td><b>{s.name}</b></td>
                          <td className="val">{s.hex}</td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              )}

              {activeTab === 'stats' && (
                <div>
                  <div className="stats-grid">
                    <div className="stat-card">
                      <div className="stat-label">Cycle Count</div>
                      <div className="stat-value">{cur.cycles ?? 0}</div>
                    </div>
                    <div className="stat-card">
                      <div className="stat-label">Instructions Executed</div>
                      <div className="stat-value">{cur.instructions ?? 0}</div>
                    </div>
                    <div className="stat-card">
                      <div className="stat-label">Memory Writes</div>
                      <div className="stat-value">{cur.writes ?? 0}</div>
                    </div>
                  </div>
                  <div className="stat-details">
                    <div className="stat-row"><span>Status:</span> <code>{status.text || 'Idle'}</code></div>
                    <div className="stat-row"><span>Next Instruction:</span> <code>{cur.text || '(none / halted)'}</code></div>
                    <div className="stat-row"><span>Program Counter:</span> <code>0x{hex(cur.pc)} ({cur.pc})</code></div>
                    <div className="stat-row"><span>Stack Pointer:</span> <code>0x{hex(cur.sp)} ({cur.sp})</code></div>
                  </div>
                </div>
              )}

              {activeTab === 'isa' && (
                <table className="isa-table">
                  <thead>
                    <tr>
                      <th>Mnemonic</th>
                      <th>Opcode</th>
                      <th>Operand</th>
                      <th>Formal Specification</th>
                    </tr>
                  </thead>
                  <tbody>
                    {ISA_TABLE.map(row => (
                      <tr key={row.mnemonic}>
                        <td className="mnemonic">{row.mnemonic}</td>
                        <td className="opcode">{row.opcode}</td>
                        <td className="operand">{row.operand}</td>
                        <td className="spec">{row.spec}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
            </div>
          </div>
        </div>
      </main>
    </>
  );
}
