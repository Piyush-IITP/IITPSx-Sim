/*******************************************************************************
 * Author : PIYUSH KUMAR
 * User ID: 2501AI01
 * Course : CS2102 Digital Logic and Computer Organization
 *
 * DECLARATION OF AUTHORSHIP - "I declare that this submission is entirely my own work, neither
 * copied from nor shared with others."
 *
 * Pure JavaScript simulation engine for IITPSx Assembler and Emulator.
 ******************************************************************************/

const MNEMONICS = {
  ldc:    { opcode: 0,  hasOperand: true },
  adc:    { opcode: 1,  hasOperand: true },
  ldl:    { opcode: 2,  hasOperand: true },
  stl:    { opcode: 3,  hasOperand: true },
  ldnl:   { opcode: 4,  hasOperand: true },
  stnl:   { opcode: 5,  hasOperand: true },
  add:    { opcode: 6,  hasOperand: false },
  sub:    { opcode: 7,  hasOperand: false },
  shl:    { opcode: 8,  hasOperand: false },
  shr:    { opcode: 9,  hasOperand: false },
  adj:    { opcode: 10, hasOperand: true },
  a2sp:   { opcode: 11, hasOperand: false },
  sp2a:   { opcode: 12, hasOperand: false },
  call:   { opcode: 13, hasOperand: true },
  return: { opcode: 14, hasOperand: false },
  brz:    { opcode: 15, hasOperand: true },
  brlz:   { opcode: 16, hasOperand: true },
  br:     { opcode: 17, hasOperand: true },
  halt:   { opcode: 18, hasOperand: false },
  mul:    { opcode: 19, hasOperand: false },
  div:    { opcode: 20, hasOperand: false },
  data:   { opcode: -1, hasOperand: true },
  set:    { opcode: -2, hasOperand: true }
};

const TRACE_NAMES = [
  'ldc', 'adc', 'ldl', 'stl', 'ldnl', 'stnl', 'add', 'sub', 'shl', 'shr', 'adj',
  'a2sp', 'sp2a', 'call', 'return', 'brz', 'brlz', 'br', 'HALT', 'mul', 'div'
];

const hex8 = v => (v >>> 0).toString(16).toUpperCase().padStart(8, '0');

// Parse decimal, hex, or octal string
function parseNumber(text) {
  if (!text) return null;
  const s = text.trim();
  let sign = 1, numStr = s;
  if (numStr.startsWith('+')) numStr = numStr.slice(1);
  else if (numStr.startsWith('-')) { sign = -1; numStr = numStr.slice(1); }
  if (!numStr) return null;

  let val = 0;
  if (/^0x[0-9a-f]+$/i.test(numStr)) val = parseInt(numStr.slice(2), 16);
  else if (/^0[0-7]+$/.test(numStr)) val = parseInt(numStr.slice(1), 8);
  else if (/^\d+$/.test(numStr)) {
    if (numStr.length > 1 && numStr.startsWith('0')) return null;
    val = parseInt(numStr, 10);
  } else return null;

  if (isNaN(val)) return null;
  return sign * val;
}

// Validate alphanumeric label name beginning with a letter
const isValidLabel = l => /^[a-zA-Z][a-zA-Z0-9_]*$/.test(l);

// Complete Two-Pass Assembler in pure JavaScript
export function clientAssemble(source) {
  const lines = source.split(/\r?\n/);
  const labelAddress = {};
  const labelLine = {};
  const usedLabels = new Set();
  const errors = [];
  const warnings = [];
  const listingRows = [];
  const binaryWords = [];

  // Pass 1: Build symbol table and calculate addresses
  let PC = 0;
  for (let i = 0; i < lines.length; i++) {
    const lineNumber = i + 1;
    let line = lines[i];
    const cPos = line.indexOf(';');
    if (cPos !== -1) line = line.slice(0, cPos);
    line = line.trim();
    if (!line) continue;

    let label = '';
    const colonPos = line.indexOf(':');
    if (colonPos !== -1) {
      label = line.slice(0, colonPos).trim();
      line = line.slice(colonPos + 1).trim();
      if (isValidLabel(label) && !(label in labelAddress)) {
        labelAddress[label] = PC;
        labelLine[label] = lineNumber;
      }
    }

    const tokens = line ? line.split(/\s+/) : [];
    const mnemonic = (tokens[0] || '').toLowerCase();
    const operand = tokens[1] || '';

    if (mnemonic === 'set') {
      const val = parseNumber(operand);
      if (val !== null && isValidLabel(label) && labelLine[label] === lineNumber) {
        labelAddress[label] = val | 0;
      }
      continue;
    }
    if (mnemonic) PC++;
  }

  // Pass 2: Code generation and error diagnostics
  PC = 0;
  for (let i = 0; i < lines.length; i++) {
    const lineNumber = i + 1;
    let line = lines[i];
    const cPos = line.indexOf(';');
    if (cPos !== -1) line = line.slice(0, cPos);
    line = line.trim();
    if (!line) continue;

    let label = '';
    const colonPos = line.indexOf(':');
    if (colonPos !== -1) {
      label = line.slice(0, colonPos).trim();
      line = line.slice(colonPos + 1).trim();
      if (!isValidLabel(label)) {
        errors.push(`Error on line ${lineNumber}: Invalid label name: '${label}' (must start with a letter and be alphanumeric)`);
      } else if (labelLine[label] !== lineNumber) {
        errors.push(`Error on line ${lineNumber}: Duplicate label found: '${label}' (first defined on line ${labelLine[label]})`);
      }
    }

    const tokens = line ? line.split(/\s+/) : [];
    const mnemonic = (tokens[0] || '').toLowerCase();
    const operand = tokens[1] || '';
    const extra = tokens.slice(2).join(' ');

    if (!mnemonic) continue;

    if (mnemonic === 'set') {
      const val = parseNumber(operand);
      if (!label) errors.push(`Error on line ${lineNumber}: SET needs a label on the same line`);
      else if (val === null) errors.push(`Error on line ${lineNumber}: Not a valid number '${operand}'`);
      continue;
    }

    if (!(mnemonic in MNEMONICS)) {
      errors.push(`Error on line ${lineNumber}: Invalid Mnemonic/Instruction found: '${mnemonic}'`);
      listingRows.push(`ERROR ${lineNumber} Invalid Mnemonic/Instruction found: '${mnemonic}'`);
      PC++;
      continue;
    }

    const info = MNEMONICS[mnemonic];
    const isData = mnemonic === 'data';
    let operandval = 0;
    let ok = true;

    if (extra) {
      errors.push(`Error on line ${lineNumber}: Extra text at end of line: '${extra}'`);
      ok = false;
    } else if (info.hasOperand) {
      if (!operand) {
        errors.push(`Error on line ${lineNumber}: Operand required for mnemonic: '${mnemonic}'`);
        ok = false;
      } else if (operand in labelAddress) {
        usedLabels.add(operand);
        const target = labelAddress[operand];
        if (['br', 'brz', 'brlz', 'call'].includes(mnemonic)) operandval = target - (PC + 1);
        else operandval = target;
      } else {
        const num = parseNumber(operand);
        if (num !== null) operandval = num;
        else if (/^[a-zA-Z]/.test(operand)) {
          errors.push(`Error on line ${lineNumber}: No such label found: '${operand}'`);
          ok = false;
        } else {
          errors.push(`Error on line ${lineNumber}: Not a valid number '${operand}'`);
          ok = false;
        }
      }

      if (ok && isData && (operandval < -2147483648 || operandval > 4294967295)) {
        errors.push(`Error on line ${lineNumber}: Value does not fit in 32 bits: '${operand}'`);
        ok = false;
      }
      if (ok && !isData && (operandval < -(1 << 23) || operandval >= (1 << 23))) {
        errors.push(`Error on line ${lineNumber}: Operand does not fit in a signed 24 bit field: '${operand}'`);
        ok = false;
      }
      if (ok && mnemonic === 'br' && operandval === -1) {
        warnings.push(`Warning: line ${lineNumber}: 'br ${operand}' jumps to itself (infinite loop)`);
      }
    } else if (operand) {
      errors.push(`Error on line ${lineNumber}: Unexpected operand for mnemonic: '${mnemonic}'`);
      ok = false;
    }

    if (ok) {
      const machinecode = isData ? (operandval | 0) : ((info.opcode & 0xFF) | ((operandval & 0xFFFFFF) << 8));
      listingRows.push(`${hex8(PC)} ${hex8(machinecode)} ${mnemonic} ${operand}`);
      binaryWords.push({ addr: PC, word: machinecode });
    } else {
      const lastErr = errors[errors.length - 1] || 'Error';
      const cleanErr = lastErr.replace(/^Error on line \d+:\s*/, '');
      listingRows.push(`ERROR ${lineNumber} ${cleanErr}`);
    }
    PC++;
  }

  // Warnings for unused labels
  for (const [lbl, lineNum] of Object.entries(labelLine)) {
    if (!usedLabels.has(lbl)) warnings.push(`Warning: label '${lbl}' (line ${lineNum}) is never used`);
  }

  const symbols = Object.keys(labelAddress).sort().map(name => {
    const val = labelAddress[name];
    return { name, value: val, hex: '0x' + (val >>> 0).toString(16).toUpperCase().padStart(8, '0') };
  });

  const outputLines = [];
  if (errors.length) errors.forEach(e => outputLines.push(e));
  if (warnings.length) warnings.forEach(w => outputLines.push(w));

  return {
    code: errors.length ? 1 : 0,
    output: outputLines.join('\n'),
    listing: listingRows.join('\n'),
    symbols,
    words: binaryWords
  };
}

// Complete Emulator in pure JavaScript
export function clientEmulate(words) {
  const MEM_SIZE = 1 << 24;
  const memory = new Map();
  for (const item of words) memory.set(item.addr, item.word | 0);

  let A = 0, B = 0, PC = 0, SP = 0;
  const trace = [];
  const MAX_TRACE = 5000;
  const STEP_LIMIT = 10000000;
  let steps = 0;
  let running = true;
  let runtimeError = '';

  while (running) {
    if (PC < 0 || PC >= MEM_SIZE) {
      runtimeError = `PC out of memory range (${PC})`;
      break;
    }
    if (++steps > STEP_LIMIT) {
      runtimeError = `step limit of ${STEP_LIMIT} exceeded (possible infinite loop)`;
      break;
    }

    const instr = memory.get(PC) || 0;
    const opcode = instr & 0xFF;
    const operand = (instr << 8) >> 16; // sign-extended 24-bit operand

    if (trace.length < MAX_TRACE && opcode <= 20) {
      const mName = TRACE_NAMES[opcode] || '???';
      trace.push(`PC=${hex8(PC)} ${hex8(instr)}  ${mName.padEnd(6)} ${operand.toString().padStart(6)}\tA=${A} B=${B} SP=${SP}`);
    }

    PC++;
    const address = (opcode === 2 || opcode === 3) ? (SP + operand) : (A + operand);
    if ((opcode >= 2 && opcode <= 5) && (address < 0 || address >= MEM_SIZE)) {
      runtimeError = `memory access out of range (address ${address}) at PC ${PC - 1}`;
      break;
    }

    switch (opcode) {
      case 0: B = A; A = operand; break;
      case 1: A = (A + operand) | 0; break;
      case 2: B = A; A = memory.get(address) || 0; break;
      case 3: memory.set(address, A); A = B; break;
      case 4: A = memory.get(address) || 0; break;
      case 5: memory.set(address, B); break;
      case 6: A = (B + A) | 0; break;
      case 7: A = (B - A) | 0; break;
      case 8: A = (B << A) | 0; break;
      case 9: A = (B >> A) | 0; break;
      case 10: SP = (SP + operand) | 0; break;
      case 11: SP = A; A = B; break;
      case 12: B = A; A = SP; break;
      case 13: B = A; A = PC; PC = (PC + operand) | 0; break;
      case 14: PC = A; A = B; break;
      case 15: if (A === 0) PC = (PC + operand) | 0; break;
      case 16: if (A < 0) PC = (PC + operand) | 0; break;
      case 17: PC = (PC + operand) | 0; break;
      case 18: running = false; break;
      case 19: A = Math.imul(B, A); break;
      case 20:
        if (A === 0) runtimeError = `division by zero at PC ${PC - 1}`;
        else if (B === -2147483648 && A === -1) runtimeError = `division overflow (-2147483648 / -1) at PC ${PC - 1}`;
        else A = Math.trunc(B / A) | 0;
        break;
      default:
        runtimeError = `Unknown opcode ${opcode} at address ${PC - 1}`;
    }
    if (runtimeError) running = false;
  }

  // Generate data section memory dump
  const dumpLines = ['\nData Section (non-zero values):', 'Address       Hex           Decimal', '----------------------------------------'];
  const nonZero = Array.from(memory.entries())
    .filter(([addr, val]) => addr >= PC && val !== 0)
    .sort((a, b) => a[0] - b[0]);

  if (nonZero.length === 0) dumpLines.push('  (no non-zero values found)');
  else {
    for (const [addr, val] of nonZero) {
      dumpLines.push(`mem[${addr.toString().padEnd(6)}] = 0x${hex8(val).toLowerCase()}  (${val})`);
    }
  }

  const statusLine = runtimeError
    ? `Runtime Error: ${runtimeError}\nExecution stopped. Final Register Status:`
    : `HALT encountered. Final Register Status:`;
  const regLine = `A: ${A} B: ${B} PC: ${PC} SP: ${SP}`;
  const output = `${dumpLines.join('\n')}\n${statusLine}\n${regLine}\n`;

  return {
    code: runtimeError ? 1 : 0,
    output,
    trace,
    traceLimit: MAX_TRACE
  };
}

