# IITPSx Assembler and Emulator

CS2102 Mini Project 2026. Author: **PIYUSH KUMAR** (2501AI01)

A two-pass assembler (`backend/asm.cpp`) and an emulator (`backend/emu.cpp`) for the IITPSx
processor, plus a browser frontend that runs them and lets you step through
a program one instruction at a time.

```
program.asm --> [ asm ] --> program.o  (binary machine code, little-endian 32-bit words)
                        --> program.lst  (listing: address, word, instruction; ERROR rows)
program.o --> [ emu ] --> final registers + non-zero memory dump (+ per-step trace with -trace)
```

## Demo

Live Web Emulator: https://tinyurl.com/iitpsx-sim

## Folder layout

| Path | What it is |
|---|---|
| `backend/asm.cpp` | the assembler (one routine, `runPass`, does both passes) |
| `backend/emu.cpp` | the emulator (fetch, decode, execute loop, with CLI parity flags) |
| `Makefile` | build, test and frontend targets |
| `backend/bubble.asm` | bubble sort program |
| `backend/tests/test01.asm` … `test07.asm` | the example programs from `MINIPROJECT/Tests` (test1–test7), with headers and expected results |
| `backend/tests/test08.asm` … `test12.asm` | mul/div (the spec's test4), mean, division by zero, memory out of range, unknown opcode |
| `backend/run_tests.mjs` | runs every test for `make test` (Node.js, so it works in any shell) |
| `frontend/src/App.jsx` | the React UI: editor, console, registers, step controls, listing, symbols, memory |
| `frontend/src/sim.js` | pure JavaScript simulation engine (two-pass assembler + cycle-accurate emulator) |
| `frontend/src/examples.js` | pre-bundled algorithm and test examples for instant loading in the web UI |
| `frontend/api.js` | the local dev backend: a Vite plugin (Node.js) running native `asm` and `emu` |
| `frontend/vite.config.js`, `package.json` | Vite configuration and npm scripts (`build`, `preview`, `dev`) |
| `claims` | what the submission claims to do |

## Requirements

- `g++` with C++17 (tested with MinGW-w64 g++ 15.2 on Windows)
- GNU make: `make` in Git Bash or Linux, **`mingw32-make` in PowerShell or cmd** on Windows
- Node.js 20.19+ or 22.12+ with npm, for `make test` and running the local web frontend
  (`make clean` uses native shell commands and does not require Node.js; `make serve` installs dependencies into `frontend/node_modules` on first run)

## Build

```
make             # Git Bash or Linux
mingw32-make     # PowerShell or cmd on Windows
```

Every target works with either command (`mingw32-make test`, `mingw32-make serve`, …).
In PowerShell, plain `make` gives "not recognized"; that is expected, use `mingw32-make`.

This builds `backend/asm` and `backend/emu` (`asm.exe` and `emu.exe` on Windows) with
`-std=c++17 -pedantic -Wall -Wextra -Wpointer-arith -Wwrite-strings -Wshadow`.
They compile with no warnings. Without make:

```
cd backend
g++ asm.cpp -o asm
g++ emu.cpp -o emu
```

## Using the assembler

```
backend/asm backend/tests/test04.asm
```

- Writes `test04.o` and `test04.lst` next to the source.
- Prints errors as `Error on line N: message` and also writes them into the
  listing as `ERROR N message` rows.
- Prints a warning for every label that is never used.
- On any error it deletes the `.o` file and exits with code 1.
- On success it prints the symbol table.

Listing format (one row per word):

```
00000000 00000600 ldc 6
00000001 00000700 ldc 7
00000002 00000013 mul
```

## Using the emulator

```
backend/emu backend/tests/test04.o            # run, then print memory dump and registers
backend/emu -trace backend/tests/test04.o     # cycle-by-cycle execution trace
backend/emu -before backend/tests/test04.o    # dump non-zero memory before execution begins
backend/emu -after backend/tests/test04.o     # dump non-zero memory after execution halts
backend/emu -isa                              # print ISA specification table and exit
```

Trace lines show the state **before** each instruction executes:

```
PC=00000002 00000013  mul    0	A=7 B=6 SP=0
```

At the end it prints every non-zero memory word from the final PC upwards,
then `HALT encountered` or `Runtime Error: ...`, and the registers
`A: 21 B: 42 PC: 6 SP: 0`. Exit code is 0 on HALT and 1 on a runtime error.

Runtime errors it detects: division by zero, `-2147483648 / -1` overflow,
memory access outside the 2²⁴-word memory, PC outside memory, unknown
opcode, and more than 10,000,000 steps (treated as an infinite loop).

## Running all tests

```
make test
```

For every `backend/tests/*.asm` and `backend/bubble.asm` this assembles the
program, writes the `.lst`, and writes a `.log` holding the assembler output
followed by the emulator output (if it assembled). The error tests
(`test02`, `test07`) are expected to fail assembly. test01 and test06 also
show the assembler's infinite-loop warning (`'br loop' jumps to itself`).

## Frontend

```
make serve
```

Then open <http://localhost:8000>.

The frontend is an interactive **React + Vite** web application featuring:
- **Code Editor & Example Loader:** Write IITPSx assembly directly or load bundled tests (`bubble.asm`, `test01`–`test12`).
- **Interactive Controls:** One-click Assemble, Run, Step-by-step trace execution, and Reset.
- **Live Panels:** Real-time register monitors (`A`, `B`, `PC`, `SP`), reactive memory inspector, and clean status/diagnostic logs.
- **Tabbed Inspector:** Switch between **Listing (`.lst`)**, resolved **Symbol Table** (label & hex address), and **ISA Reference** table.

### Dual-Mode Simulation Architecture
1. **Local Mode (`make serve`):** When running locally, Vite's dev middleware (`frontend/api.js`) directly invokes your native C++ binaries (`backend/asm` and `backend/emu`).
2. **Browser-Native Mode (Live Demo):** When hosted on the web (as on [https://tinyurl.com/iitpsx-sim](https://tinyurl.com/iitpsx-sim)) or if the local backend server is unreachable, the frontend automatically falls back to [`frontend/src/sim.js`](frontend/src/sim.js)—a pure JavaScript two-pass assembler and emulator providing 100% execution parity client-side without any server dependencies.

Production build commands:
```bash
cd frontend
npm run build     # compiles production bundle to frontend/dist
npm run preview   # previews the static production build locally
```

## Instruction set

Each instruction is one 32-bit word: operand in bits 31..8 (signed 24-bit),
opcode in bits 7..0. The PC is incremented **before** each instruction runs,
so branch offsets are measured from the next instruction.

| Mnemonic | Opcode | Operand | Meaning |
|---|---|---|---|
| `data` | – | value | reserve one word holding value |
| `ldc` | 0 | value | B := A; A := value |
| `adc` | 1 | value | A := A + value |
| `ldl` | 2 | offset | B := A; A := memory[SP + offset] |
| `stl` | 3 | offset | memory[SP + offset] := A; A := B |
| `ldnl` | 4 | offset | A := memory[A + offset] |
| `stnl` | 5 | offset | memory[A + offset] := B |
| `add` | 6 | | A := B + A |
| `sub` | 7 | | A := B − A |
| `shl` | 8 | | A := B << A |
| `shr` | 9 | | A := B >> A |
| `adj` | 10 | value | SP := SP + value |
| `a2sp` | 11 | | SP := A; A := B |
| `sp2a` | 12 | | B := A; A := SP |
| `call` | 13 | offset | B := A; A := PC; PC := PC + offset |
| `return` | 14 | | PC := A; A := B |
| `brz` | 15 | offset | if A == 0 then PC := PC + offset |
| `brlz` | 16 | offset | if A < 0 then PC := PC + offset |
| `br` | 17 | offset | PC := PC + offset |
| `HALT` | 18 | | stop |
| `mul` | 19 | | A := B × A |
| `div` | 20 | | A := B / A (division by zero is a runtime error) |
| `SET` | – | value | the label on this line gets value instead of the PC |

Assembly syntax: one statement per line, `;` starts a comment,
`label:` defines a label (it may share the line with an instruction),
numbers may be decimal, hex (`0x1F`) or octal (`017`). Mnemonics are
case-insensitive, labels are case-sensitive.

## Cleaning up

```
make clean     # removes asm, emu and every generated .o
```
