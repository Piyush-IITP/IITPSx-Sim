# IITPSx Project: Complete Study Guide

This guide explains **every file in the project, line by line**: the
assembler (`backend/asm.cpp`), the emulator (`backend/emu.cpp`), the `Makefile`, and the web
frontend (React + Vite: `frontend/api.js`, `frontend/src/App.jsx`, …). Line numbers are
written like **L56–59** and match the files as they are now.

The specification says: *"When asked by the marker, you should be able to
explain in deep detail the inner workings and structure of your code."*
This guide is built for exactly that. Every worked example below is real
output from the programs.

## Contents

0. [How to study](#0-how-to-study)
1. [The big picture](#1-the-big-picture)
2. [The machine and the encoding](#2-the-machine-and-the-encoding)
3. [Makefile, line by line](#3-makefile-line-by-line)
4. [asm.cpp, line by line](#4-asmcpp-line-by-line)
5. [emu.cpp, line by line](#5-emucpp-line-by-line)
6. [The frontend's backend: api.js and vite.config.js](#6-the-frontends-backend-frontendapijs-and-viteconfigjs)
7. [The React page: index.html and src/](#7-the-react-page-frontendindexhtml-and-frontendsrc)
8. [One click, end to end](#8-one-click-end-to-end)
9. [Writing IITPSx programs (and bubble.asm)](#9-writing-iitpsx-programs-and-bubbleasm)
10. [Known limits (be ready to explain)](#10-known-limits-be-ready-to-explain)
11. [Viva questions and answers](#11-viva-questions-and-answers)
12. [Exercises and answers](#12-exercises-and-answers)

---

## 0. How to study

| Day | Sections | Time |
|---|---|---|
| 1 | 1, 2, 3 (spec, encoding, Makefile) | 1.5 h |
| 2 | 4 (assembler) | 3 h |
| 3 | 5 (emulator) | 2 h |
| 4 | 6, 7, 8 (frontend) | 2 h |
| 5 | 9, 10, 11, 12 (programs, fixes, viva, exercises) | 2.5 h |

Keep the code open next to this guide and **run things** while you read:

```
make                                  # build backend/asm and backend/emu
                                      # (in PowerShell/cmd: mingw32-make, mingw32-make test, ...)
make test                             # regenerate every .lst and .log
backend/asm backend/tests/test01.asm         # assemble one file
backend/emu -trace backend/tests/test08.o  # run it, printing each step
make serve                            # frontend on http://localhost:8000
```

The frontend is the fastest way to *see* the emulator: load `test08.asm`,
then press → repeatedly and watch A and B change.

---

## 1. The big picture

### 1.1 What the specification asks for

| Task | Where it is done |
|---|---|
| Two-pass assembler: labels, opcodes, errors, binary object file, listing | `backend/asm.cpp` |
| Test with the sample programs (test1–test4 from the PDF) | `test01`, `test02`, `test03` and `test08` in `backend/tests/` |
| More test programs, for success and failure | `test04–07` and `test09–12` |
| (`test01–07` are the example programs from `MINIPROJECT/Tests`, test1–test7) | |
| Bubble sort in IITPSx assembly | `backend/bubble.asm` |
| Emulator | `backend/emu.cpp` |
| `mul` (opcode 19) and `div` (opcode 20) in both | `asm.cpp` L41–42, `emu.cpp` L180–191 |
| Optional `SET` pseudo-instruction | `asm.cpp` L150–161 |
| Makefile if it's more than `gcc asm.c -o asm` | `Makefile` |

### 1.2 The pipeline

```
 program.asm ──► [ asm ] ──► program.o   binary: one 32-bit word per instruction / data
                         └─► program.lst   listing: address, word, source text, ERROR rows
                         └─► console       errors, warnings, symbol table

 program.o ──► [ emu ] ──► console       optional trace, memory dump, final registers

 browser (React) ──► Vite dev server + api.js ──► runs asm, then emu (twice) ──► JSON ──► App.jsx draws it
```

The **assembler is a translator**: text in, numbers out. It never runs
anything. The **emulator is a software CPU**: it runs those numbers exactly
as the hardware would. The **frontend is only a viewer**: it runs the real
`asm` and `emu` and draws their output, so it can never disagree with them.

---

## 2. The machine and the encoding

### 2.1 Registers (all 32-bit)

| Register | Meaning |
|---|---|
| A | accumulator, the "current value"; top of a 2-item stack |
| B | second item of that stack |
| PC | address of the next instruction |
| SP | stack pointer, base address for local variables (`ldl`, `stl`) |

**A and B behave like a tiny stack.** `ldc 6` then `ldc 7` gives A = 7,
B = 6: every load pushes the old A down into B (and the old B is lost).
Then `mul` computes B × A = 42 into A.

### 2.2 One instruction = one 32-bit word

```
 bit 31 ............................ 8 | 7 ........ 0
 operand (24-bit signed two's complement) | opcode (8 bits)
 hex:   first 6 hex digits                 | last 2 hex digits
```

- `ldc 6` → operand `000006`, opcode `00` → **`00000600`**
- `adc 0x9d` → operand `00009D`, opcode `01` → **`00009D01`**
- `ldc -5` → −5 in 24 bits is 2²⁴ − 5 = `FFFFFB` → **`FFFFFB00`**
- `mul` (no operand) → `000000` and `13` (19 in hex) → **`00000013`**
- `data 99` is not an instruction: the whole word is the value → **`00000063`**

**Decoding** reverses this: last 2 hex digits = opcode, first 6 = operand.
If the operand's first hex digit is 8 or more, bit 23 is set, so it is
negative: subtract `0x1000000`. In C++ the emulator gets this for free with
`instr >> 8` on a signed int (see §5, L99).

### 2.3 PC is incremented *before* the instruction runs

The spec says so explicitly. This is why branches store
**target − (address of branch + 1)**: when `br` at address 4 executes, PC is
already 5. To land on 5, the offset must be 0. That is the spec's comment
`br next ;offset should be zero` in test1.

---

## 3. Makefile, line by line

**Which command?** In Git Bash or Linux type `make`. In **PowerShell or
cmd** on Windows the MinGW program is called **`mingw32-make`** (`make`
there gives "not recognized"). Both read the same Makefile.

| Lines | Code | Explanation |
|---|---|---|
| L1–13 | comments | Author and declaration, what each target does, and the `mingw32-make` note. |
| L15 | `CXX ?= g++` | The compiler. `?=` means "only if not already set", so you can run `make CXX=clang++`. |
| L16 | `CXXFLAGS ?= -std=c++17 -pedantic -Wall ...` | Strict standard C++17 and every useful warning. The code compiles with **zero** warnings under these (even with `-Werror`). `-O2` makes the 10-million-step loop fast. |
| L18–21 | `ifeq ($(OS),Windows_NT)` … `endif` | Windows sets `OS=Windows_NT`. There, g++ writes `asm.exe`, not `asm`; if the target were called `asm`, make would never find that file and would rebuild every time. |
| L23–24 | `ASM := backend/asm$(EXE)` | The programs are built next to their sources: `backend/asm` on Linux, `backend/asm.exe` on Windows. |
| L26 | `.PHONY: all test serve clean` | These are action names, not files. Without this, a file called `test` would make `make test` do nothing. |
| L28 | `all: $(ASM) $(EMU)` | The first target is the default: plain `make` builds both programs. |
| L30–31 | `$(ASM): backend/asm.cpp` then `$(CXX) $(CXXFLAGS) $< -o $@` | Rebuild `asm` only when `asm.cpp` is newer. `$<` = first prerequisite (`backend/asm.cpp`), `$@` = target (`backend/asm.exe`). Recipe lines must start with a **tab**. |
| L33–34 | same for `emu` | |
| L36–37 | comment | Why the remaining recipes are single commands: `mingw32-make` started from PowerShell runs recipes with `cmd.exe`, which has no `for … do` loops, `[ -f ]` tests or `rm`. A Node.js command works under both `sh` and `cmd`. |
| L38–39 | `test: all` → `node backend/run_tests.mjs` | Build first, then run every test (see below). |
| L41–43 | `serve: all` → `cd frontend && npm install && npm run dev` | The frontend needs the binaries, so it depends on `all`. `npm install` downloads React and Vite the first time (later runs just check them); `npm run dev` starts Vite with our API (§6). `cd … && …` works in both `sh` and `cmd.exe`. |
| L45–46 | `clean` → `node -e "…"` | A one-line Node.js program: delete every `.o` in `backend/` and `backend/tests/`, then the two programs (`force: true` = no error if they are already gone). |

The whole project now needs only **g++**, **make** and **Node.js** (the
same Node that runs the frontend).

### backend/run_tests.mjs, line by line

`.mjs` tells Node this is a modern JavaScript *module* (it uses `import`),
without needing a `package.json` in `backend/`.

| Lines | Explanation |
|---|---|
| L1–12 | Author, declaration, usage, and why it's Node (works the same in every shell). |
| L13–17 | Node's built-in modules only: run programs, files, temp folder, paths. |
| L19–22 | `ROOT` = the project folder (this file's folder's parent) and the paths of the two programs, with `.exe` on Windows. |
| L26–34 | **`run`**: start a program from the project folder and wait for it (`spawnSync`). Its stdout **and** stderr both go into **one temporary file** (`stdio: ['ignore', fd, fd]`), so the lines keep the order they were printed (like `2>&1` in a shell). Read the file back, turn Windows `\r\n` into `\n`, delete it, return `[exit code, output]`. |
| L36 | Work from the project folder, so the relative paths below are right wherever you start it from. |
| L37–38 | Every `backend/tests/*.asm` in sorted order, then `backend/bubble.asm`, written with `/` so the logs look the same on every system. |
| L39 | Strip `.asm` to get the base name (`backend/tests/test08`). |
| L41 | Assemble. The assembler writes `base.lst`, and `base.o` only if there were no errors. |
| L42–45 | If the `.o` exists, run the emulator and append its output and exit code (0 = HALT, 1 = runtime error) to the log. The error tests (test02, test07) have no `.o`, so their log is just the assembler's errors. |
| L46 | Write `base.log` (UTF-8, `\n` line endings). |
| L47 | Print the log's last line as a one-line summary per test. |

---

## 4. asm.cpp, line by line

### 4.0 How it works, in one paragraph

`main` calls **one routine, `runPass`, twice**. Pass 1 walks the file only
to find the address of every label, and outputs nothing. Pass 2 walks it
again, now knowing every label, and writes the binary, the listing and all
errors. The two passes share four **global** tables, which is how what
pass 1 learns reaches pass 2.

### 4.1 Header and includes (L1–11)

| Lines | Explanation |
|---|---|
| L1–8 | Name, user id and the declaration of authorship. The marking scheme makes this compulsory ("and must"). |
| L10 | `#include <bits/stdc++.h>`: a GCC-only header that includes the whole standard library. Convenient, but not portable (MSVC and clang on macOS don't have it). |
| L11 | `using namespace std;` lets the code write `string` instead of `std::string`. |

### 4.2 The instruction table (L14–45)

```cpp
struct Instruction{ int opcode; bool hasOperand; };
map<string,Instruction> mnemonicTable{ {"ldc",{0,true}}, ... };
```

| Lines | Explanation |
|---|---|
| L15–18 | `Instruction` describes one mnemonic: its opcode number and whether it needs an operand. |
| L21 | `map<string,Instruction>`: a sorted lookup table from mnemonic text to its description. Lookups are O(log n). |
| L22–42 | One row per real instruction, opcodes 0–20, copied from the spec's table. The comments quote each formal meaning. **Adding mul and div was just L41–42.** |
| L40 | The key is `"halt"` in lower case because L146 lower-cases every mnemonic, so `HALT`, `Halt` and `halt` all match. |
| L43–44 | The two **pseudo-instructions** have no opcode, so they get impossible markers: `set` = −2, `data` = −1. They are recognised by name (L150, L178), never by these numbers. |

This is the marking scheme's *"table of instruction names and expected
operands"*: everything the assembler knows about instructions lives here,
instead of being spread over `if` statements.

### 4.3 Global state shared by both passes (L47–50)

| Line | Variable | Filled in | Used in |
|---|---|---|---|
| L47 | `labelAddress`: name → value (its PC, or its SET value) | pass 1 | pass 2, symbol table |
| L48 | `labelLine`: name → line of its **first** definition | pass 1 | duplicate check, unused-label warning |
| L49 | `usedLabels`: names that appeared as an operand | pass 2 | unused-label warning |
| L50 | `hasError`: did any error happen? | `reportError` | `main` deletes the `.o` if true |

### 4.4 `generateListfile` (L56–59)

Writes one listing row: `00000003 ffffff11 br loop`.

- `setfill('0') << setw(8) << hex << PC`: 8 hex digits, zero padded.
  `setw` applies **only to the next value**, so it is repeated before
  `machineCode`. `setfill` and `hex` are **sticky**: they stay set on the
  stream afterwards (which is why L64 must say `dec`).
- `machineCode` is a signed `int`. Printing a negative int with `hex` shows
  its two's-complement bits, so `ldc -5` prints `fffffb00`.
- The operand is printed **as written in the source** (`br loop`, not
  `br -1`), which is the spec's preferred "advanced listing" style.

### 4.5 `reportError` (L62–66)

One error goes to **two places**: the console (`cerr`, line 63) and the
listing as `ERROR <line> <message>` (L64), which the frontend shows as a red
row. L65 sets `hasError`. The `dec` on both lines matters because `hex` is
sticky (see 4.4): without it, line 26 would print as `1a`.

### 4.6 `trim` (L69–73)

Removes spaces, tabs, `\r` and `\n` from both ends.

- L70: `find_first_not_of` gives the first real character; erase everything
  before it. If the string is all whitespace it returns `npos`, and
  `erase(0, npos)` erases everything.
- L71: `find_last_not_of` gives the last real character; erase after it.
  On an empty string it returns `npos`, and `npos + 1` wraps to 0, so
  `erase(0)` is harmless.
- Removing `\r` matters: a file saved on Windows ends each line with `\r\n`,
  and `getline` keeps the `\r`.

### 4.7 `isValidLabel` (L76–82)

A label must start with a letter (L77) and contain only letters, digits or
`_` (L78–80). The spec says "alphanumeric beginning with a letter"; `_` is an
extra allowance. The `(unsigned char)` casts matter: `isalpha` on a negative
`char` (any non-ASCII byte) is undefined behaviour.

`0def:` fails at L77 → "Invalid label name".

### 4.8 `parseNumber` (L85–94)

```cpp
value = stoll(text, &processedCharCnt, 0);
return processedCharCnt == text.size();
```

- `stoll` = "string to long long". Base **0** means auto-detect:
  `0x1F` → hex, `017` → octal, `17` → decimal, with optional `+`/`-`.
  This is the spec's "decimal, hex or octal" (the spec suggests `strtol`;
  `stoll` is the C++ wrapper around the same function).
- `processedCharCnt` is how many characters it used. **The number is valid
  only if it used all of them.**
  - `08ge`: the leading `0` means octal, `8` isn't an octal digit, so it
    stops after 1 character. 1 ≠ 4 → invalid. This is test2's "not a number".
  - `5,6`: stops at the comma → invalid.
- `stoll` **throws** on text with no number at all (`abc`) or one too big for
  `long long`; the `catch(...)` turns that into `false`.
- `long long` (64-bit) is used so that values outside 32 bits can still be
  read and then **reported** as out of range, instead of silently wrapping.

### 4.9 `runPass`: the two-pass routine (L99–243)

This is the heart of the assembler. Follow one line of source through it.

**Opening files (L100–106).** The source is opened in both passes. Only
pass 2 opens the outputs. `ios::binary` (L104) stops Windows from turning
a byte `0x0A` into `0x0D 0x0A`, which would corrupt the machine code. Opening
an `ofstream` truncates the file, so old output is replaced.

**Counters (L107–109).** `PC` is the location counter: "the address the
next word will go to". It is a local, so it restarts at 0 in each pass.
`lineNumber` is for error messages.

**Reading (L111–112).** `getline` reads one whole line into a `string`,
which grows as needed: none of the buffer-overrun problems the spec warns
about with `gets`/`fscanf`.

**Comments (L115–118).** Everything from the first `;` is cut off. So
`fibble; bogus mnemonic` becomes `fibble`.

**Blank lines (L120–121).** After trimming, an empty line is skipped.

**Labels (L125–142).**

```cpp
size_t colonPos = line.find(':');
label = trim(line.substr(0, colonPos));   // text before the colon
line  = trim(line.substr(colonPos + 1));  // text after it: the statement
```

Only the **first** colon counts, and spaces are optional, so
`label3:ldc label3` works (the spec requires that).

- **Pass 1 (L131–136):** if the name is valid and not seen before, record
  `labelAddress[label] = PC` and `labelLine[label] = lineNumber`. A
  duplicate is **ignored** here; the first definition wins. Pass 1 never
  complains.
- **Pass 2 (L137–141):** report an invalid name, or a duplicate. The
  duplicate test is clever: `labelLine[label]` holds the line of the *first*
  definition, so if it is not *this* line, this line is a re-definition.
  The message even says where the first one was.

**Splitting the statement (L144–145).**

```cpp
stringstream ss(line);
ss >> mnemonic >> operand >> extra;
```

`>>` reads whitespace-separated words. The third word, `extra`, exists only
to detect junk at the end of a line.

| Statement | mnemonic | operand | extra | Result |
|---|---|---|---|---|
| `ldc 5` | `ldc` | `5` | | OK |
| `ldc 5, 6` | `ldc` | `5,` | `6` | "Extra text at end of line: '6'" |
| `ldc 5,6` | `ldc` | `5,6` | | "Not a valid number '5,6'" |
| `add 5` | `add` | `5` | | "Unexpected operand" |
| (label only) | | | | skipped at L147 |

**Case (L146).** The mnemonic is lower-cased, so the spec's `HALT` and
`ldc` both match the table. Labels are **not** lower-cased: they are
case-sensitive.

**SET (L150–161).** `val: SET 75` makes `val` mean 75 instead of an address.

- Pass 1 (L153–154): if the operand is a number and this is the label's
  defining line, **overwrite** the PC that L134 just stored with the value.
- Pass 2 (L155–159): error if there's no label, or the operand isn't a
  number.
- L160 `continue` **without `PC++`**: SET uses no memory.

Why must the SET operand be a number, not a label? Because its value has to
be known *during* pass 1. That also explains test3: `adc val2` comes before
`val2: SET 66`, which only works because pass 1 records val2 = 66 before
pass 2 encodes the `adc`. A one-pass assembler can't do this.

**Pass 1 stops here (L165–168).** Every other statement takes exactly one
word, **even an unknown mnemonic**. That is essential: if pass 1 skipped a
bad line but pass 2 counted it (or vice versa), every label after it would
have the wrong address. Both passes must count identically.

**Unknown mnemonic (L170–174).** `find` returns `end()` when the key is
missing. Report it and still `PC++` (same reason as above).

**Starting the word (L177–181).** Copy the table row, note whether this is
`data`, and put the opcode in the low 8 bits (`& 0xFF`).

**Operand checks (L183–227)**, in this order:

1. **Extra text** (L183) → error.
2. **Operand needed** (L186):
   - **missing** (L187) → "Operand required".
   - **a known label** (L190) → mark it used (L192). Then:
     - `br`, `brz`, `brlz`, `call` (L195): **PC-relative**,
       `operand = target − (PC + 1)` (see §2.3).
     - every other instruction (L198): the label's value is used directly.
       This is why `ldc var1` loads var1's **address**, not its contents.
   - **a number** (L200) → `parseNumber` already stored it in `operandval`.
   - **starts with a letter** (L202) → it looked like a label but isn't
     defined: "No such label".
   - **anything else** (L205) → "Not a valid number".
   - **range** (L211–218): `data` must fit in 32 bits (it may be written
     signed or unsigned, so −2147483648 … 4294967295 is allowed).
     An instruction operand must fit in **signed 24 bits**:
     −8,388,608 … 8,388,607. `ldc 0x800000` is rejected.
   - **infinite-loop warning** (L219–222): if the instruction is `br` and its
     offset is exactly −1, it jumps back to itself (PC after the increment
     is address + 1, plus −1 = address). Nothing can ever change that, so
     it's a certain infinite loop: print
     `Warning: line 19: 'br loop' jumps to itself (infinite loop)`.
     It is a **warning**, not an error: the program is legal and the `.o`
     is still written. Only `br` with offset −1 is flagged. Saturn warns on
     *every* backward jump, but that would also flag correct loops like
     bubble sort's `br inner` / `br outer`. A `brz` or `brlz` to itself is
     not flagged: whether it loops depends on A's value at run time, which
     the assembler can't know (if the test fails, it simply falls through).
     The emulator still catches every infinite loop at run time with its
     step limit.
3. **No operand allowed but one given** (L223) → "Unexpected operand".

**Writing the word (L229–239)**, only if there was no error on this line.

```cpp
machinecode |= (int)((operandval & 0xFFFFFF) << 8);
```

- `& 0xFFFFFF` keeps the low 24 bits. For −1 that is `FFFFFF`. Because
  `operandval` is `long long`, the result is a **positive** 64-bit number,
  so shifting it left is well defined (shifting a negative signed number
  left is undefined in C++17).
- `<< 8` moves it above the opcode; `|=` combines them.
- For `data`, the value is the whole word (L231).
- L237: `binFile.write` wants a `const char*` and a byte count;
  `reinterpret_cast` views the 4 bytes of the int as chars. On x86 the bytes
  come out lowest first: **little-endian**. `ldc 6` = `00000600` is stored
  as the bytes `00 06 00 00`.
- L238: the matching listing row.

**L241 `PC++`**: one word per statement, whether it had an error or not.

### 4.10 `main` (L245–293)

| Lines | Explanation |
|---|---|
| L247–250 | No file given → print usage, exit 1. |
| L253–256 | Check the source opens *before* doing anything, so a typo in the name gives a clear message. |
| L257 | Strip the extension: `tests/test04.asm` → `tests/test04`. |
| L260–261 | Outputs go next to the source: `.o` and `.lst`. |
| L263–267 | **The two passes: the same function, called with 1 then 2.** |
| L272–276 | **Warnings**: every defined label that was never used. A warning never stops assembly. `labelLine` is a sorted `map`, so warnings come out alphabetically. |
| L278–282 | If any error happened, **delete the `.o`** (an emulator must never run a half-built program) and exit 1. |
| L284–291 | Success: print the symbol table and the output file names, exit 0. |

### 4.11 Worked example: test01 (the spec's test1)

Pass 1 (location counter on the left):

| PC | Source | Pass 1 records |
|---|---|---|
| 0 | `label:` | label = 0 |
| 0→1 | `ldc 0` | |
| 1→2 | `ldc -5` | |
| 2→3 | `ldc +5` | |
| 3→4 | `loop: br loop` | loop = 3 |
| 4→5 | `br next` | |
| 5 | `next:` | next = 5 |
| 5→6 | `ldc loop` | |
| 6→7 | `ldc var1` | |
| 7→8 | `var1: data 0` | var1 = 7 |
| 8→9 | `halt` | |

Pass 2 output (real `test01.lst`):

```
00000000 00000000 ldc 0
00000001 fffffb00 ldc -5
00000002 00000500 ldc +5
00000003 ffffff11 br loop      offset = 3 - (3+1) = -1 -> FFFFFF, opcode 0x11 = 17
00000004 00000011 br next      offset = 5 - (4+1) =  0  ("offset should be zero")
00000005 00000300 ldc loop     value of loop = 3 (not relative: ldc isn't a branch)
00000006 00000700 ldc var1     forward reference, works because of pass 1
00000007 00000000 data 0
00000008 00000012 halt         (never reached: the loop at 3 never ends)
```

Console: `Warning: line 19: 'br loop' jumps to itself (infinite loop)`
(printed by pass 2 while encoding that line, see L219–222), then
`Warning: label 'label' (line 15) is never used` and the symbol table.
(Line 15 because test01.asm starts with 14 lines of header comments.)

### 4.12 Worked example: test02 (the spec's error test)

Real output; every error the spec lists is caught:

```
Error on line 17: Duplicate label found: 'label' (first defined on line 16)
Error on line 18: No such label found: 'nonesuch'
Error on line 19: Not a valid number '08ge'
Error on line 20: Operand required for mnemonic: 'ldc'
Error on line 21: Unexpected operand for mnemonic: 'add'
Error on line 22: Extra text at end of line: '6'
Error on line 23: Invalid label name: '0def' (must start with a letter and be alphanumeric)
Error on line 24: Invalid Mnemonic/Instruction found: 'fibble'
Error on line 25: Invalid Mnemonic/Instruction found: '0def'
Warning: label 'label' (line 16) is never used
Finished with errors.
```

Why is `0def:` an invalid **label** but `0def` an unknown **mnemonic**? With
a colon, the text is parsed as a label (L125). Without one, it is the first
word of a statement, so it's looked up as a mnemonic (L170).

---

## 5. emu.cpp, line by line

### 5.0 How it works, in one paragraph

Load the `.o` file into a big array of words starting at address 0. Then
loop: **fetch** the word at PC, **decode** it into opcode and operand,
**increment PC**, **execute** with a `switch`. Stop on HALT or on any
runtime error. Finally print the memory dump and the registers.

### 5.1 Machine state (L13–25)

| Lines | Explanation |
|---|---|
| L14–17 | The four registers as `int` (32-bit signed on every platform this runs on). All start at 0. |
| L19 | `MEMORY_SIZE = 1<<24` = 16,777,216 words: every address a 24-bit operand can name. That is 64 MB of RAM. |
| L20 | `STEP_LIMIT` = 10 million. A program that runs longer is treated as an infinite loop. |
| L21 | `vector<int> memory(MEMORY_SIZE, 0)`: all memory, zero-filled. A `vector` lives on the heap; a 64 MB local array would overflow the stack. |
| L24–25 | Opcode → name, index 0–20. Only the trace uses it. |

### 5.2 `loadBinary` (L28–37)

- L29: open in **binary** mode (no newline translation on Windows).
- L30–33: can't open → message, return `false` → `main` exits 1.
- L34: read the whole file **straight into the memory array**, from address
  0 ("code starts at address zero"). `reinterpret_cast<char*>` lets `read`
  fill the ints byte by byte; on x86 the little-endian bytes the assembler
  wrote become the right ints again. If the file is shorter than memory,
  `read` just stops at the end of the file; the rest stays 0.

### 5.3 `validAddress` (L40–42)

True if `0 ≤ addr < MEMORY_SIZE`. It takes `long long` so that a sum like
`SP + offset` can be checked **before** it could overflow an `int`.

### 5.4 `dumpmemory` (L45–65)

Prints every **non-zero** word from `programEnd` (the final PC) to the end of
memory, in decimal address, hex and decimal value.

- Starting at the final PC skips the code, because data is usually placed
  after HALT. It still shows the stack, which is far above the code.
- L47 sets `left`, which is sticky, which is why addresses print as
  `mem[53    ]` (left-aligned in 6 columns). L58 switches to `right` for the
  zero-padded hex, then back to `left`.
- L56: the hex is printed from an `unsigned int` copy so −8 prints as
  `0xfffffff8`.
- A word that is **zero** is not shown: in bubble sort the array element `0`
  is missing from the dump for that reason.

### 5.5 Command line (L67–79)

`-trace` anywhere turns on tracing; any other argument is the file name.

### 5.6 The fetch-decode-execute loop (L81–196)

```
while running:
    PC outside memory?     -> error              (L85–88)
    more than 10M steps?   -> error              (L89–92)
    instr   = memory[PC]                          fetch   (L95)
    opcode  = instr & 0xFF                        decode  (L98)
    operand = instr >> 8                                  (L99)
    print trace line if -trace                            (L101–105)
    PC++                                          (L107, BEFORE executing)
    check the memory address for ldl/stl/ldnl/stnl        (L110–114)
    switch(opcode) ...                            execute (L118–194)
    stop if an error was set                              (L195)
```

**L99, decoding the operand.** `instr >> 8` on a **signed** int is an
*arithmetic* shift with GCC: the sign bit is copied in from the left. So
`fffffb00 >> 8` = `ffffffb` = −5. This does the 24-bit sign extension in one
step.

**L101–105, trace.** Printed **before** the instruction runs, so each line
shows the registers *going into* that instruction. `opcode <= 20` guards the
`mnemonicName` array (index 21+ would read past its end).

**L107, `PC++` first**, exactly as the spec says. Everything that uses PC
afterwards (`call`, branches) sees the address of the *next* instruction.

**L110–114, address check.** `ldl`/`stl` (2, 3) address `SP + offset`;
`ldnl`/`stnl` (4, 5) address `A + offset`. Done in `long long`, checked
before the access, so a bad address is a clean error, not a crash.

**The switch (L118–194)**, compared with the spec:

| Case | Spec | Code notes |
|---|---|---|
| 0 `ldc` | B := A; A := value | the 2-item stack push |
| 1 `adc` | A := A + value | computed in `long long`, cast back to `int`: wraps like 32-bit hardware instead of signed-overflow UB |
| 2 `ldl` | B := A; A := mem[SP+off] | uses the checked `address` |
| 3 `stl` | mem[SP+off] := A; A := B | the "pop" into memory |
| 4 `ldnl` | A := mem[A+off] | read through a pointer in A |
| 5 `stnl` | mem[A+off] := B | write B through the pointer in A |
| 6 `add` | A := B + A | 64-bit then cast: wraps |
| 7 `sub` | A := B − A | note the order: B minus A |
| 8 `shl` | A := B << A | see §10: undefined if A < 0 or A ≥ 32 |
| 9 `shr` | A := B >> A | arithmetic (sign-keeping) shift with GCC: −16 >> 2 = −4 |
| 10 `adj` | SP := SP + value | |
| 11 `a2sp` | SP := A; A := B | |
| 12 `sp2a` | B := A; A := SP | |
| 13 `call` | B := A; A := PC; PC := PC + off | PC was already incremented, so A gets the **return address** |
| 14 `return` | PC := A; A := B | jumps back to that return address |
| 15 `brz` | if A == 0: PC += off | |
| 16 `brlz` | if A < 0: PC += off | `A` is signed, so `< 0` works directly |
| 17 `br` | PC += off | |
| 18 `HALT` | stop | `running = false` |
| 19 `mul` | A := B × A | 64-bit product, the cast keeps the low 32 bits |
| 20 `div` | A == 0 → error, else A := B / A | also rejects INT_MIN / −1 (the answer +2147483648 doesn't fit); C++ `/` truncates toward zero: −7 / 2 = −3; B is unchanged |
| default | | any other opcode → "Unknown opcode" error |

### 5.7 After the loop (L197–206)

Dump memory from the final PC, print either `HALT encountered.` or
`Runtime Error: …` (on stdout, so the frontend sees it next to the
registers), then `A: … B: … PC: … SP: …`. Exit code 0 for HALT, 1 for an
error, which `make test` records in each log.

### 5.8 Errant programs the emulator detects

| Problem | Where | Example |
|---|---|---|
| division by zero | L184 | test10 |
| −2147483648 / −1 | L186 | |
| infinite loop (10M steps) | L89 | test01 (`loop: br loop`), test06 |
| memory access out of range | L111 | test11 (`ldc -1`, `ldnl 0`) |
| unknown opcode | L192 | test12 (`data 99` executed) |
| PC out of memory | L85 | a branch to a negative address |
| file can't be opened | L30 | |

The step limit can't *prove* a program never ends (that is the halting
problem, which no program can solve). It only says "this ran suspiciously
long".

### 5.9 Worked example: test08 trace (real output)

```
PC=00000000 00000600  ldc    6	A=0 B=0 SP=0
PC=00000001 00000700  ldc    7	A=6 B=0 SP=0
PC=00000002 00000013  mul    0	A=7 B=6 SP=0
PC=00000003 00000200  ldc    2	A=42 B=6 SP=0
PC=00000004 00000014  div    0	A=2 B=42 SP=0
PC=00000005 00000012  HALT   0	A=21 B=42 SP=0
HALT encountered. Final Register Status:
A: 21 B: 42 PC: 6 SP: 0
```

Read each line as "about to run this, and the registers are currently…".
A = 21 at the end, as the spec requires. PC = 6 because HALT, like every
instruction, incremented PC before it ran.

---

## 6. The frontend's backend: frontend/api.js and vite.config.js

**Why is there a backend at all?** A web page can't run `asm.exe`. Something
on your computer has to run it and hand the output to the page. That
"something" is **Vite's own development server**: `npm run dev` starts
it, and a small plugin (`api.js`, plain Node.js) adds three API addresses to
it. So one command serves both the React page and the API.

```
 browser (React)  ──fetch /api/run──►  Vite dev server + api.js  ──►  backend/asm.exe, backend/emu.exe
                  ◄──── JSON ────────                             ◄──  their text output
```

### 6.1 package.json and vite.config.js

`package.json` names the project and lists what `npm install` downloads:
**react** and **react-dom** (the UI library), **vite** (the dev server
and bundler) and **@vitejs/plugin-react** (lets Vite understand JSX). The
one script, `"dev": "vite"`, is what `npm run dev` runs. The exact versions
are pinned in `package-lock.json`; the downloaded code goes in
`node_modules/` (not part of the submission; `npm install` recreates it).

| Lines (vite.config.js) | Explanation |
|---|---|
| L1–10 | Author, declaration, purpose. |
| L11–13 | Vite's config helper, the React plugin, and our API plugin from `api.js`. |
| L16 | Listen on **127.0.0.1 only**, port 8000. The API runs programs on request, so it must not be reachable from other machines. `strictPort` stops with an error if 8000 is taken instead of silently moving. |
| L18–22 | Use both plugins; the same settings for `vite` (dev) and `vite preview`. |

### 6.2 api.js, line by line

| Lines | Explanation |
|---|---|
| L1–14 | Author, declaration, and the three addresses the API answers. |
| L15–19 | Node's built-in modules only: `child_process` (run programs), `fs` (files), `os` (temp folder), `path`, `url`. Nothing to install. |
| L21 | `ROOT` = the project folder: this file's folder (`frontend/`), then its parent. `import.meta.url` is how an ES module finds its own location. |
| L22–24 | Paths to the two programs in `backend/`, with `.exe` on Windows. |
| L25 | `MAX_SOURCE`: refuse programs over 100,000 characters, so a huge request can't fill the disk. |
| L26 | `MAX_TRACE`: keep only the first 5,000 trace lines. An infinite loop would print 10 million (~600 MB). |
| L27 | `TIMEOUT`: kill a program that runs longer than 30 seconds. |
| L30–44 | **`run`**: start a program and wait for it. Its stdout **and** stderr both go into **one file** (`stdio: ['ignore', fd, fd]`). If they went into two separate pipes, joining them afterwards would put all the errors after all the normal lines; one file keeps them in the order printed (the C++ code uses `endl`, which flushes every line). L35 closes our copy of the file handle (the child has its own). L36–40 read the file, turn Windows `\r\n` into `\n`, and note a timeout (exit code `null`). L42: if the program can't even start, report that. |
| L47–69 | **`trace`**: run `emu -trace` with a **pipe**, so we can read output *while it runs*. Each chunk of text is split into lines (L55–56 keep a half-finished last line for the next chunk). At the first line that isn't a `PC=` line (the memory dump has begun) or after 5,000 lines, L58–61 kill the emulator, which may still be looping. L66 resolves only on `close`, after the process has really exited, so its files can be deleted safely. |
| L73–89 | **`assembleAndRun`**: the whole job for one request. L74: a fresh temporary folder (`mkdtempSync`) per request, so two browser tabs never overwrite each other's files. L76: save the text as `prog.asm` (UTF-8). L77: run the assembler there; it writes `prog.o` and `prog.lst`. L79: read the listing (it exists even when there are errors, holding the `ERROR` rows) and turn `\r\n` into `\n`. Without that, the page's patterns would fail on Windows, because in JavaScript `.` doesn't match `\r`. L81–84: only if assembly succeeded (exit code 0), run the emulator **twice**: untraced for the complete final result, traced for stepping. L86–88: always delete the temp folder (retrying briefly, because Windows may still hold a file for a moment). |
| L92–95 | **`listExamples`**: every `.asm` under `backend/`, as `backend/tests/test01.asm`-style paths. |
| L97–101 | **`send`**: reply with a status code and JSON. |
| L103–129 | **`handle`**: the API itself, as a Connect *middleware* (a function Vite calls for every request before serving files). |
| L105 | `GET /api/examples` → the list. |
| L106–111 | `GET /api/example?path=…` → one example's text. L108 only allows paths that are **in the list**, so a request like `?path=../claims` can't read other files (path traversal). |
| L112–127 | `POST /api/run`: read the body piece by piece, refusing over-long ones (413); parse the JSON and require `source` to be a string (400); require `make` to have been run (500); run everything and reply. |
| L128 | Any other address: `next()` hands it to Vite, which serves the page. |
| L131–137 | **`iitpsxApi`**: wraps `handle` as a Vite plugin. `configureServer` adds it to `npm run dev`, `configurePreviewServer` to `vite preview`. |

---

## 7. The React page: frontend/index.html and frontend/src/

**What React does here.** The page is a function, `App`, that *describes*
the screen from a few variables (*state*): the program text, the
registers at each step, which step is shown, and so on. When a state
variable changes (`setStep(3)`), React calls `App` again and updates only
the parts of the screen that changed. So the code never says "find the A
box and change its text". It says "the A box shows `cur.a`", and React
keeps it true. This is why stepping is one line: `setStep(step + 1)`.

The layout follows last year's Saturn simulator (toolbar, editor with line
numbers, console underneath, registers and memory on the right) in a cream
theme.

| File | Job |
|---|---|
| `index.html` | the empty page: a `<div id="root">` and a script tag for `src/main.jsx` |
| `src/main.jsx` | puts `<App />` into `#root` |
| `src/App.jsx` | the whole page: state, logic and layout |
| `src/styles.css` | the cream theme |

### 7.1 index.html, main.jsx and styles.css

- **index.html (L1–21):** author and declaration, then just
  `<div id="root"></div>` and `<script type="module" src="/src/main.jsx">`.
  Vite turns the JSX into plain JavaScript as the browser asks for it.
- **main.jsx (L11–16):** `createRoot(...).render(<App />)` draws the app into
  `#root`. `<StrictMode>` adds extra checks while developing (it runs some
  code twice on purpose to catch mistakes; it has no effect on results).
- **styles.css (77 lines):**
  - **Colour tokens** on `:root`: cream background `--bg`, ivory panels
    `--panel`, warm ink `--ink`, oxblood `--accent` (the main button), gold
    `--gold` (values), soft gold `--hl` (highlights), plus error, warning and
    OK colours. Everything else uses `var(--…)`, so the theme lives in one
    place.
  - Headings use **Georgia** (a serif) for the "classy" look; code uses a
    monospace font. The file name doesn't use Georgia, because Georgia
    draws `0` like a small `o` ("testo1").
  - The **editor box** has the fixed height (so a long line-number gutter
    can't stretch it). Gutter and textarea share `line-height:20px`, so
    number *n* sits exactly beside line *n*. The textarea doesn't wrap
    lines, because a wrapped line would break that alignment.
  - Tables: sticky header, gold values, highlighted current row
    (`tr.cur`), red error rows (`tr.error`).

### 7.2 App.jsx: helpers outside the component (L12–52)

| Lines | Explanation |
|---|---|
| L12 | The three React *hooks* used: `useState` (a variable that redraws the page when set), `useEffect` (run code after a redraw), `useRef` (a handle to a real page element). |
| L14 | `ZERO`: all registers 0, shown before anything has run. |
| L15–21 | `START`: the program the editor begins with (the spec's mul/div test). |
| L23 | `hex`: `v >>> 0` reinterprets a JS number as an **unsigned** 32-bit integer, so −5 becomes 4294967291 = `FFFFFFFB`; then base 16, upper case, 8 digits. |
| L26–30 | **`parseTrace`**: one trace line → `{pc, text, a, b, sp}` with a regular expression (below). |
| L33–43 | **`parseListing`**: `.lst` text → rows. Either an instruction `{addr, word, text}` or an error `{error, line, text}` from an `ERROR <line> <message>` row. |
| L46–47 | **`parseMemory`**: every `mem[ n] = 0x… (d)` line of the emulator's output → `{addr, value, dec}`. |
| L50–52 | **`lineClass`**: a console line's colour from how it starts: `Error`/`Runtime Error` red, `Warning` amber, `Assembly complete`/`HALT encountered` green. |

The trace pattern, piece by piece:

```
PC=00000002 00000013  mul    0	A=7 B=6 SP=0
   ([0-9a-f]+) ([0-9a-f]+)\s+(\S+)\s+(-?\d+)\s+A=(-?\d+) B=(-?\d+) SP=(-?\d+)
    pc=2       word         mnemonic operand    a=7       b=6        sp=0
```

### 7.3 App.jsx: the component (L54–293)

**State (L55–68).** Each `useState` is one piece of what the screen shows:
`source` (editor text), `fileName`, `examples` (menu), `log` (console
lines), `listing`, `memory` (`null` until something has run), `states`,
`step`, `playing`, `speed`, `status` and `busy`. `states` is the key one:
`states[i]` = the registers **before** step `i`, plus one extra last entry,
the **final** state after the whole run. The `useRef`s are handles to the
gutter, editor, console, listing box and current listing row, for the few
things React doesn't do itself (scroll positions).

**Derived values (L70–74).** `live` = something has run; `last` = index of
the final state; `cur` = the state on screen (`ZERO` if none); `prev` = the
one before (to highlight changes). `stepTo(i)` stops Play and shows step
`i`, clamped into range.

**Effects (L77–100).** Each runs after React redraws:

- L77–79: once at start (`[]`), fetch `/api/examples` for the menu.
- L82–87: **Play**. While `playing`, wait `speed` ms then show the next
  step. Because `step` changes, the effect runs again: a chain of
  timeouts, one per step, until the final state. The cleanup
  (`clearTimeout`) cancels the pending step when you pause.
- L90: keep the console scrolled to its newest line.
- L93–100: scroll **only the listing box** (never the whole page) so the
  current row is visible below the sticky header.

**`assembleAndRun` (L103–139).** Stop Play, disable the button (`busy`),
then build the console text in `out`. `say` (L107) adds lines with their
colours.

- L109–111: `fetch('/api/run', {method: 'POST', body})` sends the editor
  text as JSON and `await`s the reply.
- L112–114: assembler output to the console, listing to its table, back to
  step 0.
- L116–121: assembly failed → no object file to run: clear states and
  memory, status "Assembly failed".
- L122–126: `=== Run ===` and the emulator's output; parse the trace into
  states (`.filter(Boolean)` drops lines that didn't match) and add the
  **untraced** run's final `A: … B: … PC: … SP: …` as the last state.
- L127–132: green "HALT reached normally" or red "Runtime error: …", plus
  a note if stepping only covers the first 5,000 steps; store everything.
- L133–138: on any failure, say so in the console (with the hint "is make
  serve running?"); always show the console and re-enable the button.

**Small actions (L141–170).** `load` puts text in the editor; `openFile`
reads a chosen file with `file.text()`; `saveFile` wraps the text in a
`Blob` and clicks a temporary download link; `pickExample` fetches an
example from the API, loads it and runs it; `togglePlay` pauses, or
restarts from step 0 if already at the end.

**Keyboard (L173–184).** Ctrl+Enter runs from anywhere; ← → Home End step
and Space plays, except while typing in the editor or a menu. It has no
dependency list, so it is re-attached after every redraw and always sees
the current program and step.

**The layout (L186–293).** `lineCount` and the `now` sentence are worked
out first, then the JSX (HTML-like markup inside JavaScript):

- **Toolbar:** Open is a hidden `<input type="file">` inside a label, so
  the label acts as the button. Save, the Examples menu (`value=""`
  always, so picking the same example twice still works), Assemble & Run
  (disabled while `busy`), the file name.
- **Editor:** the gutter (numbers 1…lineCount) beside a *controlled*
  textarea: its text *is* the `source` state, and typing calls
  `setSource`. `onScroll` moves the gutter with the text.
- **Console:** one `<span>` per log line with its colour class.
- **Registers:** `['a','b','pc','sp'].map(…)` makes the four rows. A row
  gets `changed` when `prev[r] !== cur[r]`.
- **Controls:** buttons call `stepTo`/`togglePlay`; the slider's value is
  `step`; the speed menu sets `speed`.
- **Listing:** each row; the row whose address equals `cur.pc` gets the
  `cur` class and the `curRow` ref (used by the scroll effect).
- **Memory:** a row per non-zero word, "(all zero)" if none.

**Security note.** React writes all text with `textContent`, never as HTML.
So a program containing `<script>` or `<img onerror=…>` in a comment is
*shown*, never *run*. There is no `innerHTML` anywhere in the app.

### 7.4 What each panel shows, what it means, and is it needed?

First, the honest big picture: **the frontend is not required by the
specification.** The PDF asks for the assembler, the emulator, test
programs, `.lst` and `.log` files and `claims`. The frontend is an extra
that makes the emulator *visible*. It is very useful for a demo in the viva,
and for checking your own understanding.

The example is `test01.asm` (the spec's test1, which contains an infinite
loop), picked from *Examples…*.

#### Toolbar: Open, Save, Examples…, Assemble & Run

**Shows:** the file actions, as in Saturn. Open loads an `.asm` from your
computer, Save downloads the editor text, Examples… loads (and runs) a
project test, and Assemble & Run (or Ctrl+Enter) sends the editor text to
the real `asm` and `emu`.
**Needed?** Assemble & Run, yes. Open, Save and Examples are conveniences.

#### Editor

**Shows:** the program with line numbers.
**Means:** this is exactly what the assembler reads. The line numbers
matter: assembler messages say "line 19", and the gutter lets you find
line 19 at a glance.
**Needed?** Yes, it's the input.

#### Console

```
=== Assemble test01.asm ===
Starting Pass 1...
Starting Pass 2...
Warning: line 19: 'br loop' jumps to itself (infinite loop)
Assembly complete.
Warning: label 'label' (line 15) is never used
Symbol table:
  label = 0
  loop = 3
  next = 5
  var1 = 7
Binary: prog.o
Listing: prog.lst

=== Run ===
Data Section (non-zero values): ...
Runtime Error: step limit of 10000000 exceeded (possible infinite loop)
Execution stopped. Final Register Status:
A: 5 B: -5 PC: 3 SP: 0
```

**Shows:** everything `asm` and then `emu` printed, unchanged. Errors are
red, warnings amber, success green.
**Means:**

- The two "Starting Pass" lines are the **two passes** of `runPass`.
- **Two different warnings, found two different ways.**
  - `line 19: 'br loop' jumps to itself` is found **while assembling**: a
    `br` whose offset is −1 jumps back to itself, so it can never end
    (asm.cpp L219–222). It appears between the passes because pass 2
    prints it as soon as it encodes that line.
  - `label 'label' … never used` is found **after** pass 2, once every use
    of every label has been seen.
- The **symbol table** is what pass 1 built: `loop = 3` is why `br loop`
  becomes offset −1.
- `prog.o` / `prog.lst` are the temporary names the server gives your
  program (api.js L76–77); they are not files in your project.
- Under `=== Run ===`: the memory dump, then the **runtime** error. The
  assembler only *warned*; the emulator actually ran the loop and stopped
  it at its 10,000,000-step limit. Two layers catch the same bug.

**Needed?** Yes. It is the full diagnostic output of both programs, and
the proof that the page shows the real C++ tools' results.

#### Registers

**Shows:** A, B, PC and SP at the current step, in hex (gold, as in
Saturn) and decimal (grey). Registers that changed since the previous step
are highlighted.
**Means:** this is the **entire CPU state**. IITPSx has only these four
registers. At step 3 of test01: A = 5, B = −5 (`0xFFFFFFFB`), PC = 3. The
three `ldc` instructions pushed 0, −5, 5 through the A/B stack.
**Needed?** Yes, it's the heart of "showing the emulator".

#### Step controls, "now" line and status

**Shows:** ⏮ first, ◀ back, ▶ Play, ▶ next, ⏭ final, a slider over all
steps, a speed menu; `Step 3 of 5000 · about to execute br -1 at address 3`;
and how the run ended.
**Means:**

- "About to execute": each step shows the registers **before** that
  instruction runs (that is how `emu -trace` prints them). Press → to see
  its effect.
- `br -1`, not `br loop`: **the emulator knows no labels**. The assembler
  turned `loop` into −1; only the listing still shows the name.
- "of 5000": the server sends at most 5,000 traced steps, plus one extra
  state, the **true final state** after the whole run (here after
  10,000,000 steps). The status line says so when this limit is hit.
- The status line is the emulator's **errant-program detection**: red
  "Runtime error: step limit …" here, green "HALT reached normally" for a
  normal program.

**Needed?** The status, yes. The step controls are what let you *watch*
the emulator work rather than just read its final result.

#### Listing (.lst)

**Shows:** one row per word: address, word, instruction, with the row at
the current PC highlighted (and kept in view) while you step. `ERROR` rows
are red.
**Means:** this is the `.lst` file the specification asks for, the bridge
between your text and the numbers the emulator runs. `00000003 FFFFFF11
br loop` reads: "address 3 holds FFFFFF11: opcode 0x11 = 17 = br, operand
FFFFFF = −1".
**Needed?** Yes. The highlighted row is how you see *where* the program is.

#### Memory (final, non-zero words)

**Shows:** the emulator's memory dump after the run: address (hex), value
(hex) and decimal, for every non-zero word from the final PC upwards.
**Means:**

- This is where **program results live**: test08's A = 21 is in a register,
  but test09's mean (23), test04's Pascal row and bubble sort's sorted
  array are in memory.
- It is the specification's "produces memory dump" item.
- For test01 it shows `0x0003 = 0xFFFFFF11 (−239)`, which is *code*. Code and
  data share one memory, so a word is only an instruction or a number
  depending on how it is used. Here PC stopped at 3, so the dump starts
  inside the code.
- Two limits come from `emu.cpp`, not the page: words equal to 0 aren't
  listed, and nothing below the final PC is shown (§10). It is the
  **final** memory only.

**Needed?** Yes. Without it you can't see what most programs computed.

#### What was removed, and why

Earlier versions also had an **Execution trace** table (every step in a
long table) and a separate **raw emulator output** panel. Both were
removed:

- The raw output now appears in the **Console**, where Saturn shows it too.
- The trace table repeated what the step controls already show one step at
  a time, so it was the least necessary panel. The trace **data** is still
  used behind the scenes: it is where every register state for the step
  controls comes from.

#### Summary

| Panel | Specification item it demonstrates | Needed? |
|---|---|---|
| Editor | the assembly language | yes, it's the input |
| Console | two passes, errors and warnings, label table, runtime errors, raw output | yes |
| Registers | the emulator's CPU state | yes |
| Status line | detects errant programs; HALT | yes |
| Step controls | (a viewing aid) | the core of watching the emulator; Play/speed are extras |
| Listing | listing file, advanced listing | yes |
| Memory | produces memory dump; program results | yes |
| Open / Save / Examples | (conveniences) | optional |

---

## 8. One click, end to end

You pick `test08.asm` in *Examples…*. What happens:

1. `pickExample` (App.jsx L158) fetches `/api/example?path=backend/tests/test08.asm`.
   `handle` (api.js L106–111) checks the path is in the example list and
   returns the text; `load` puts it in the editor and the name in the toolbar.
2. `assembleAndRun` (App.jsx L103) POSTs `{"source": "..."}` to `/api/run`.
3. `handle` (api.js L112) checks the size, the JSON and the binaries, then
   `assembleAndRun` (api.js L73) writes `prog.asm` into a fresh temp folder.
4. `asm prog.asm` runs: `runPass(1)` builds the label table, `runPass(2)`
   writes `prog.o` (6 words) and `prog.lst`. Exit code 0.
5. `emu prog.o` runs to HALT: output ends `A: 21 B: 42 PC: 6 SP: 0`.
6. `emu -trace prog.o` runs again; `trace()` keeps the 6 `PC=` lines.
7. The temp folder is deleted and the JSON goes back. `assembleAndRun` in the
   page fills the console, `setListing`, `setStates` (6 traced + 1 final =
   7 states), `setMemory` and `setStep(0)`. React redraws everything that
   depends on them.
8. Each → press calls `stepTo(step + 1)`, which changes `step`. React redraws
   the registers (highlighting the changed ones) and moves the listing
   highlight. At step 4 you see A = 2, B = 42 about to run `div`; at step 6
   (final) A = 21.

---

## 9. Writing IITPSx programs (and bubble.asm)

### 9.1 Idioms

```
ldc x       ; A = address of x     (old A pushed into B)
ldnl 0      ; A = memory[x]        -> READ a variable

            ; (A = value to store)
ldc x       ; B = value, A = address of x
stnl 0      ; memory[x] = B        -> WRITE a variable

ldc arr
ldc i
ldnl 0      ; B = &arr, A = i
add         ; A = &arr[i]
ldnl 0      ; A = arr[i]           -> READ an array element
```

The 2-item stack is the main difficulty: a third load throws away the old
B. When you need three values at once, keep one in memory first.

### 9.2 Stack frames

```
ldc 0x1000
a2sp        ; SP = 0x1000 = 4096
adj -4      ; reserve 4 local words: SP+0 .. SP+3  (SP = 4092)
ldc 0
stl 0       ; local 0 = 0
ldl 0       ; A = local 0
```

### 9.3 bubble.asm

Locals: SP+0 = i, SP+1 = j, SP+2 = addr (= &array[j]), SP+3 = temp.

- The outer loop computes `count − 1 − i`; `brz done` stops when it's 0.
- The inner loop computes `count − 1 − i − j`; `brz nexti` ends a pass.
- `addr = &array[j]` (`ldc array`, `ldl 1`, `add`, `stl 2`). Then
  `ldnl 0` reads `array[j]` and `ldnl 1` reads `array[j+1]`: **the offset
  field does the +1 for free**.
- `sub` gives `array[j] − array[j+1]`. Negative (`brlz`) or zero (`brz`) →
  already in order, skip the swap.
- The swap saves `array[j]` in temp, copies `array[j+1]` down with
  `stnl 0`, then writes temp with `stnl 1`. Before each `stnl`, B must hold
  the value and A the address.

Real result (`emu backend/bubble.o`): count at mem[53] = 10, array at
mem[54…63] = −8 −3 (0) 2 5 9 11 14 27 31 — the 0 at mem[56] isn't printed
because the dump only shows non-zero words. The locals are left at
mem[4092…4095]. Final SP = 4096: `adj 4` released the locals.

### 9.4 Subroutines (test04)

`call triangle`: B := A (one argument; the caller put the other on the
stack just above its own frame), A := return address, PC := triangle. The subroutine's first lines are the standard entry:

```
triangle: adj -3     ; make a 3-word frame: SP+0, SP+1, SP+2
          stl 1      ; SP+1 = return address (A); then A := B (the argument)
          stl 2      ; SP+2 = that argument (the other one is at SP+3)
```

and every exit is the standard return:

```
          ldl 1      ; B := result, A := return address
          adj 3      ; free the frame (SP back where it was)
          return     ; PC := A (go back), A := B (the result)
```

Because each call gets its own frame on the stack, `triangle` can call
itself (recursion): test04 computes C(10, k) = C(9, k−1) + C(9, k) this way,
and stores 1 10 45 120 210 252 210 120 45 10 in `result`.

---

## 10. Known limits (be ready to explain)

Explain these honestly if the marker asks:

- `shl`/`shr` (emu L144, L147) shift by `A` directly. In C++ shifting by a
  negative amount or by 32 or more is undefined behaviour, and `shl` of a
  negative B is too (before C++20). It works for normal shift counts (0–31),
  which `claims` states.
- `instr >> 8` and the `int` casts rely on GCC's two's-complement behaviour
  (guaranteed only from C++20, but true on every real compiler).
- `bits/stdc++.h` only exists on GCC.
- The memory dump starts at the final PC, so data placed *before* the HALT
  (test05's `sum` at address 0) and words equal to 0 are not printed.
- The listing shows labels by name in the operand (`br loop`) but has no
  separate `label:` rows.
- The spec asks for ISO C89 `asm.c`/`emu.c` but allows other languages;
  this project uses C++17, which `claims` states.

---

## 11. Viva questions and answers

**Why two passes?**
Forward references. `ldc var1` can come before `var1:`. Pass 1 records every
label's address; pass 2 encodes using them.

**Show me the single routine for both passes.**
`runPass(int pass, …)` (asm L99). `main` calls it with 1, then 2 (L264,
L267). Inside, `if(pass==1)` / `else` decide what happens. Pass 1 outputs
nothing and never reports errors; pass 2 writes output and reports
everything, including undefined labels.

**How do pass 1 and pass 2 share information?**
Through the global maps `labelAddress` and `labelLine` (L47–48).

**Why does an unknown mnemonic still increase PC?**
So both passes count words identically; otherwise every label after it gets
the wrong address.

**How do you detect a duplicate label?**
Pass 1 stores only the first definition and its line number. In pass 2, if a
label's stored line is not the current line, this is a second definition.

**How is `08ge` rejected?**
`stoll` with base 0 sees the leading 0 as octal, stops at `8`, and has used
only 1 of 4 characters, so `parseNumber` returns false.

**How is `ldc 5, 6` detected?**
`>>` splits it into `ldc`, `5,` and `6`. A third word is always an error:
"Extra text at end of line".

**Walk me through `br loop` at address 3, with loop = 3.**
br is PC-relative: 3 − (3 + 1) = −1 → 24-bit `FFFFFF`, opcode 17 = `11`
hex → `FFFFFF11`. It jumps to itself forever.

**Why +1 in branch offsets?**
PC is incremented before the instruction executes, so offsets are measured
from the next instruction.

**Why does `ldc var1` give an address, not the variable's value?**
The assembler just substitutes the label's value, which for a normal label
is its address. To read the variable you then `ldnl 0`.

**How is SET implemented?**
In pass 1 the label first gets the PC (like any label), then the SET line
overwrites it with the operand. SET doesn't increase PC: it uses no memory.

**Where are mul and div?**
Assembler: two table rows (L41–42). Emulator: `case 19` and `case 20`.

**What happens on division by zero?**
`case 20` checks A == 0 before dividing, sets "division by zero at PC n",
the loop stops, registers are printed, and the exit code is 1.

**How do you sign-extend the 24-bit operand?**
`instr >> 8` on a signed int: an arithmetic shift copies the sign bit down.

**Why compute `add` and `mul` in `long long`?**
Signed overflow on `int` is undefined in C++. In 64 bits it can't overflow,
and casting back to `int` keeps the low 32 bits: the same wrap-around a real
32-bit adder gives.

**Your assembler warns "'br loop' jumps to itself". Why not warn on every backward jump, like Saturn?**
A `br` with offset −1 jumps to itself, so it is *certainly* infinite: a safe
warning. A backward jump in general is just a loop. Bubble sort's
`br inner` and `br outer` are backward jumps that end correctly, so warning
on them would be a false alarm. Whether any other loop ends depends on
values at run time, which is the emulator's job (its step limit).

**How do you detect an infinite loop, and what's the limitation?**
A step counter (10 million). It can't prove non-termination (the halting
problem); it flags programs that run suspiciously long.

**What is an error versus a warning?**
An error makes the output wrong, so the `.o` is deleted. A warning (an
unused label) is legal but suspicious, perhaps a misspelt label, and doesn't
stop assembly.

**Why is the object file opened in binary mode?**
In text mode on Windows, a `0x0A` byte would be written as `0x0D 0x0A`,
corrupting the machine code.

**How does the frontend run the emulator?**
It doesn't emulate. A small Node.js plugin inside Vite's dev server
(`api.js`) runs the real `asm` and `emu` on the source in a temporary
folder and returns their output as JSON. The React app parses the trace
into register states and lets you step through them.

**Why does the frontend run the emulator twice?**
The traced run is cut off at 5,000 lines (an infinite loop would print 10
million); the untraced run always gives the true final state and error.

---

## 12. Exercises and answers

Do them on paper first, then check with the programs or the frontend.

1. Encode `adc -1`.
2. Decode `00000311`.
3. Decode `FFFFFE00`.
4. Why is the largest instruction operand 8,388,607?
5. Add `ldc 99` just before `loop:` in test01. What are the new words for
   `br loop` and `ldc loop`?
6. What does the assembler say about `x:y: ldc 3`?
7. Why can't a one-pass assembler handle test03?
8. Trace by hand: `ldc 10`, `ldc 3`, `sub`, `ldc 2`, `shl`, `HALT`. Final A?
9. After `call`, why does the subroutine find the return address in A?
10. Why do only `ldl`, `stl`, `ldnl`, `stnl` check the memory address?
11. Trace `ldc -7`, `ldc 2`, `div`. Final A and B?
12. In `api.js`, what would go wrong without a fresh `mkdtempSync` folder per request?
13. A program's comment contains `<img src=x onerror=alert(1)>`. Why is it harmless in the React page?
14. Write a program that stores the larger of `a` and `b` in `result`.

### Answers

1. Operand −1 → `FFFFFF`, opcode `01` → **`FFFFFF01`**.
2. Opcode `11` = 17 = **br**, operand 3 → `br 3` (skip 3 words forward).
3. Opcode 0 = **ldc**; `FFFFFE` starts with F (≥ 8), so negative:
   16777214 − 16777216 = −2 → `ldc -2`.
4. 24 signed bits hold −2²³ … 2²³ − 1, and 2²³ − 1 = 8,388,607.
5. `br loop` stays **`FFFFFF11`**: it's a relative distance and both the
   branch and its target moved by one. `ldc loop` becomes **`00000400`**,
   because loop's absolute address changed from 3 to 4.
6. Label `x`, then the mnemonic is `y:` → "Invalid Mnemonic/Instruction
   found: 'y:'" (only the first colon marks a label), plus a warning that
   `x` is never used. (Real output.)
7. At `adc val2`, val2's value isn't known yet; it is defined later.
8. A=10; then A=3, B=10; `sub` → A = 10 − 3 = 7; `ldc 2` → A=2, B=7;
   `shl` → 7 << 2 = **28**. (Real trace ends `A: 28 B: 7 PC: 6 SP: 0`.)
9. `call` does B := A, A := PC, and PC was already incremented to the
   instruction after the call: the return address.
10. Only those four touch memory. `ldc`, `adj` etc. only change registers.
    (A bad SP is caught when an `ldl`/`stl` actually uses it.)
11. B = −7, A = 2; `div` → A = −7 / 2 = **−3** (truncates toward zero),
    B stays −7. (Real trace.)
12. Two requests at once would write the same `prog.asm`/`prog.o` and
    could run each other's programs; old files would also pile up.
13. React puts text into the page as text (like `textContent`), never as
    HTML, so the tag is *shown*, not run. Only `dangerouslySetInnerHTML`
    would turn text into live HTML, and the app never uses it.
14. One solution:
    ```
            ldc a
            ldnl 0
            ldc b
            ldnl 0          ; B = a, A = b
            sub             ; A = a - b
            brlz useb       ; a < b
            ldc a
            ldnl 0
            br store
    useb:   ldc b
            ldnl 0
    store:  ldc result
            stnl 0          ; result = A
            HALT
    a:      data 17
    b:      data 42
    result: data 0
    ```
    Run it in the frontend: the final memory shows `result` = 42.
