/*******************************************************************************
 * Author : PIYUSH KUMAR
 * User ID: 2501AI01
 * Course : CS2102 Digital Logic and Computer Organization
 *
 * DECLARATION OF AUTHORSHIP - "I declare that this submission is entirely my own work, neither
 * copied from nor shared with others."
 ******************************************************************************/

 #include <bits/stdc++.h>
using namespace std;

// SIMPLEX Registers: All 32-bit size
int A = 0;   // Accumulator (Internal stack top)
int B = 0;   // Register B (Internal stack bottom)
int PC = 0;  // Program Counter
int SP = 0;  // Stack Pointer

const int MEMORY_SIZE = 1<<24;      // 2^24 words: every address a 24 bit operand can name
const long long STEP_LIMIT = 10000000; // more steps than this => treat it as an infinite loop
vector<int> memory(MEMORY_SIZE,0);

// opcode -> name, only used by -trace
const char* mnemonicName[] = {"ldc","adc","ldl","stl","ldnl","stnl","add","sub","shl","shr","adj",
                              "a2sp","sp2a","call","return","brz","brlz","br","HALT","mul","div"};

// loading the binary file produced by the assembler; returns false if it can't be opened
bool loadBinary(string filename){
    ifstream file(filename,ios::binary);
    if(!file){
        cerr<<"Unable to open Binary file: '"<<filename<<"'"<<endl;
        return false;
    }
    file.read(reinterpret_cast<char*>(memory.data()),memory.size()*sizeof(int));
    file.close();
    return true;
}

// true if addr is inside memory, used before every memory read/write
bool validAddress(long long addr){
    return addr>=0 && addr<MEMORY_SIZE;
}

// performing the memory dump for the final state
void dumpmemory(int programEnd) {
    cout << "\nData Section (non-zero values):" << endl;
    cout << left << setw(14) << "Address"
         << setw(14) << "Hex"
         << "Decimal" << endl;
    cout << string(40, '-') << endl;

    bool found = false;
    // ponytail: starts where execution stopped (data usually follows HALT); scans all of memory so the stack shows too
    for(int i = max(programEnd, 0); i < MEMORY_SIZE; i++) {
        if(memory[i] != 0) {
            unsigned int uval = (unsigned int)memory[i];
            cout << "mem[" << dec << setfill(' ') << setw(6) << i << "] = "
                 << "0x" << right << hex << setfill('0') << setw(8) << uval << left
                 << "  (" << dec << setfill(' ') << memory[i] << ")"
                 << endl;
            found = true;
        }
    }
    if(!found) cout << "  (no non-zero values found)" << endl;
}

int main(int argc,char* argv[]){
    // usage: emu [-trace] <filename.o>   (-trace prints every instruction executed)
    bool trace = false;
    string filename = "";
    for(int i=1;i<argc;i++){
        if(string(argv[i])=="-trace") trace=true;
        else filename=argv[i];
    }
    if(filename.empty()){
        cout<<"Usage: ./emu [-trace] <filename.o>"<<endl;
        return 1;
    }
    if(!loadBinary(filename)) return 1;

    bool running=true;
    string runtimeError="";   // set by a failing instruction, stops the loop
    long long steps=0;
    while(running){
        if(!validAddress(PC)){
            runtimeError="PC out of memory range ("+to_string(PC)+")";
            break;
        }
        if(++steps>STEP_LIMIT){
            runtimeError="step limit of "+to_string(STEP_LIMIT)+" exceeded (possible infinite loop)";
            break;
        }

        // fetching the instruction from the memory
        int instr=memory[PC];

        // decode => bottom 8 bits = opcode , upper 24 bits = operand
        int opcode = instr & (0xFF);
        int operand = (instr>>8); // signed 2's complement shift to handle negative operands

        if(trace && opcode<=20){
            cout<<"PC="<<setfill('0')<<setw(8)<<hex<<PC<<" "<<setw(8)<<(unsigned int)instr<<dec<<setfill(' ')
                <<"  "<<left<<setw(6)<<mnemonicName[opcode]<<right<<" "<<operand
                <<"\tA="<<A<<" B="<<B<<" SP="<<SP<<endl;
        }

        PC++;

        // memory address used by ldl/stl (SP based) or ldnl/stnl (A based)
        long long address = (opcode==2 || opcode==3) ? (long long)SP + operand : (long long)A + operand;
        if((opcode>=2 && opcode<=5) && !validAddress(address)){
            runtimeError="memory access out of range (address "+to_string(address)+") at PC "+to_string(PC-1);
            break;
        }

        // arithmetic is done in 64 bits and cut back to 32, so overflow wraps around
        // instead of being undefined behaviour in C++
        switch(opcode) {
            case 0:  // ldc: B:=A; A:=value
                B = A; A = operand;
                break;
            case 1:  // adc: A:=A+value
                A = (int)((long long)A + operand);
                break;
            case 2:  // ldl: B:=A; A:=memory[SP+offset]
                B = A; A = memory[address];
                break;
            case 3:  // stl: memory[SP+offset]:=A; A:=B
                memory[address] = A; A = B;
                break;
            case 4:  // ldnl: A:=memory[A+offset]
                A = memory[address];
                break;
            case 5:  // stnl: memory[A+offset]:=B
                memory[address] = B;
                break;
            case 6:  // add: A:=B+A
                A = (int)((long long)B + A);
                break;
            case 7:  // sub: A:=B-A
                A = (int)((long long)B - A);
                break;
            case 8:  // shl: A:=B<<A
                A = B << A;
                break;
            case 9:  // shr: A:=B>>A
                A = B >> A;
                break;
            case 10: // adj: SP:=SP+value
                SP = SP + operand;
                break;
            case 11: // a2sp: SP:=A; A:=B
                SP = A; A = B;
                break;
            case 12: // sp2a: B:=A; A:=SP
                B = A; A = SP;
                break;
            case 13: // call: B:=A; A:=PC; PC:=PC+offset
                B = A; A = PC; PC = PC + operand;
                break;
            case 14: // return: PC:=A; A:=B
                PC = A; A = B;
                break;
            case 15: // brz: if A==0 then PC:=PC+offset
                if (A == 0) {
                    PC = PC + operand;
                }
                break;
            case 16: // brlz: if A<0 then PC:=PC+offset
                if (A < 0) {
                    PC = PC + operand;
                }
                break;
            case 17: // br: PC:=PC+offset
                PC = PC + operand;
                break;
            case 18: // HALT: Stop emulator
                running = false;
                break;
            case 19: // mul: A:=B*A (signed, low 32 bits of the product are kept)
                A = (int)((long long)B * A);
                break;
            case 20: // div: if A==0 runtime error else A:=B/A (signed, rounds toward zero)
                if (A == 0) {
                    runtimeError = "division by zero at PC " + to_string(PC - 1);
                } else if (B == INT_MIN && A == -1) {
                    runtimeError = "division overflow (-2147483648 / -1) at PC " + to_string(PC - 1);
                } else {
                    A = B / A;
                }
                break;
            default:
                runtimeError = "Unknown opcode " + to_string(opcode) + " at address " + to_string(PC - 1);
        }
        if(!runtimeError.empty()) running=false;
    }
    dumpmemory(PC);
    if(runtimeError.empty()){
        cout << "HALT encountered. Final Register Status:" << endl;
    }else{
        // printed on stdout (not stderr) so the IDE still shows the registers alongside the error
        cout << "Runtime Error: " << runtimeError << endl;
        cout << "Execution stopped. Final Register Status:" << endl;
    }
    cout << "A: " << A << " B: " << B << " PC: " << PC << " SP: " << SP << endl;
    return runtimeError.empty() ? 0 : 1;
}

