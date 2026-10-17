# IITPSx assembler + emulator
# Author : PIYUSH KUMAR
# User ID: 2501AI01
# Course : CS2102 Digital Logic and Computer Organization
#
# DECLARATION OF AUTHORSHIP - "I declare that this submission is entirely my own work, neither
# copied from nor shared with others."
#
#   make          build backend/asm and backend/emu
#   make test     assemble + run every test, write .lst and .log next to each .asm
#   make serve    start the web frontend (React + Vite) on http://localhost:8000
#   make clean    remove binaries and generated .o files
# In PowerShell or cmd on Windows the command is "mingw32-make" instead of "make".

CXX      ?= g++
CXXFLAGS ?= -std=c++17 -pedantic -Wall -Wextra -Wpointer-arith -Wwrite-strings -Wshadow -O2

ifeq ($(OS),Windows_NT)
EXE := .exe
endif

ASM := backend/asm$(EXE)
EMU := backend/emu$(EXE)

.PHONY: all test serve clean

all: $(ASM) $(EMU)

$(ASM): backend/asm.cpp
	$(CXX) $(CXXFLAGS) $< -o $@

$(EMU): backend/emu.cpp
	$(CXX) $(CXXFLAGS) $< -o $@

test: all
	node backend/run_tests.mjs

serve: all
	cd frontend && npm install && npm run dev

ifeq ($(OS),Windows_NT)
clean:
	-@del /q /f backend\*.o backend\tests\*.o $(subst /,\,$(ASM)) $(subst /,\,$(EMU)) 2>nul || rm -f backend/*.o backend/tests/*.o $(ASM) $(EMU) 2>/dev/null || true
else
clean:
	rm -f backend/*.o backend/tests/*.o $(ASM) $(EMU)
endif
