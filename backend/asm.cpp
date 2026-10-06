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


//  All the Structures in One Place
struct Instruction{
    int opcode;
    bool hasOperand;
};

// Tables
map<string,Instruction> mnemonicTable{
    {"ldc",    {0,  true}},  // B := A; A := value;
    {"adc",    {1,  true}},  // A := A + value;
    {"ldl",    {2,  true}},  // Load local
    {"stl",    {3,  true}},  // Store local
    {"ldnl",   {4,  true}},  // Load non-local
    {"stnl",   {5,  true}},  // Store non-local
    {"add",    {6,  false}}, // A := B + A;
    {"sub",    {7,  false}}, // A := B - A;
    {"shl",    {8,  false}}, // Shift left
    {"shr",    {9,  false}}, // Shift right
    {"adj",    {10, true}},  // Adjust SP
    {"a2sp",   {11, false}}, // Transfer A to SP
    {"sp2a",   {12, false}}, // Transfer SP to A
    {"call",   {13, true}},  // Call procedure
    {"return", {14, false}}, // Return from procedure
    {"brz",    {15, true}},  // Branch if A == 0
    {"brlz",   {16, true}},  // Branch if A < 0
    {"br",     {17, true}},  // Branch
    {"halt",   {18, false}}, // Stop emulator
    {"mul",    {19, false}}, // IITPSx: A := B * A
    {"div",    {20, false}}, // IITPSx: A := B / A (emulator reports division by zero)
    {"set",    {-2, true}},   // Special: Set label value
    {"data",    {-1, true}}   // Special: Reserving memory location
};

map<string,int> labelAddress;   // label -> value (its PC, or the SET value)
map<string,int> labelLine;      // label -> line where it was first defined (to spot duplicates)
set<string> usedLabels;         // labels that appear as an operand (to warn about unused ones)
bool hasError = false;

// basic syntax
// fstream lib -> ifstream => read ; ofstream => write to file ; fstream => read+write
// size_t => unsigned integer used for sizes and indexes

void generateListfile(ofstream &lstFile,int PC,int machineCode,string mnemonic,string operand){
    // basically 8 digit PC and Machine code and rest simple strings
    lstFile << setfill('0') << setw(8) << hex << PC << " " << setw(8) << hex << machineCode << " " << mnemonic << " " << operand << endl;
}

// errors go to the console AND to the listing file (the IDE shows "ERROR <line> <msg>" rows)
void reportError(ofstream &lstFile,int lineNumber,string message){
    cerr<<"Error on line "<<dec<<lineNumber<<": "<<message<<endl;
    lstFile<<"ERROR "<<dec<<lineNumber<<" "<<message<<endl;
    hasError=true;
}

// removes spaces/tabs/newlines from both ends
string trim(string s){
    s.erase(0,s.find_first_not_of(" \t\r\n"));
    s.erase(s.find_last_not_of(" \t\r\n")+1);
    return s;
}

// label = a letter followed by letters/digits ('_' also allowed, bubble.asm uses it)
bool isValidLabel(const string &label){
    if(label.empty() || !isalpha((unsigned char)label[0])) return false;
    for(char c : label){
        if(!isalnum((unsigned char)c) && c!='_') return false;
    }
    return true;
}

// decimal, hex (0x..) or octal (0..) with optional sign; false if ANY character is left over
bool parseNumber(const string &text,long long &value){
    if(text.empty()) return false;
    try{
        size_t processedCharCnt=0;
        value=stoll(text,&processedCharCnt,0);// 0 for auto detection of the type out of hex,octal etc
        return processedCharCnt==text.size();
    }catch(...){
        return false; // stoll throws on "abc" or on a number too big for long long
    }
}

// ONE routine for both passes (spec: "use a single routine to do both passes").
// pass 1: only builds the label table, outputs nothing and never complains.
// pass 2: reports every error, writes the binary and the listing file.
void runPass(int pass,string filename,string outputBin,string listingFile){
    ifstream file(filename);
    ofstream binFile, lstFile;
    if(pass==2){
        // to prevent opening file in default text mode use ios::binary it will make sure that only binary input is written
        binFile.open(outputBin,ios::binary);
        lstFile.open(listingFile);
    }
    string line;
    int PC=0;
    int lineNumber=0;

    while(getline(file,line)){
        lineNumber++;

        // cleaning out comment
        size_t commentPos=line.find(';');
        if(commentPos!=string::npos){
            line=line.substr(0,commentPos);
        }

        line=trim(line);
        if(line.empty())continue;

        string label="",mnemonic="",operand="",extra="";

        size_t colonPos=line.find(':');
        if(colonPos!=string::npos){
            // we have a label
            label=trim(line.substr(0,colonPos));
            line=trim(line.substr(colonPos+1));

            if(pass==1){
                // remember only the first definition, pass 2 reports the duplicates
                if(isValidLabel(label) && !labelAddress.count(label)){
                    labelAddress[label]=PC;
                    labelLine[label]=lineNumber;
                }
            }else if(!isValidLabel(label)){
                reportError(lstFile,lineNumber,"Invalid label name: '"+label+"' (must start with a letter and be alphanumeric)");
            }else if(labelLine[label]!=lineNumber){
                reportError(lstFile,lineNumber,"Duplicate label found: '"+label+"' (first defined on line "+to_string(labelLine[label])+")");
            }
        }

        stringstream ss(line);
        ss>>mnemonic>>operand>>extra;
        for(auto &c : mnemonic) c = tolower(c);
        if(mnemonic.empty())continue;// a label on its own

        // SET: the label gets the operand's value instead of the PC, and no memory is used
        if(mnemonic=="set"){
            long long value=0;
            bool isNumber=parseNumber(operand,value);
            if(pass==1){
                if(isNumber && isValidLabel(label) && labelLine[label]==lineNumber) labelAddress[label]=(int)value;
            }else if(label.empty()){
                reportError(lstFile,lineNumber,"SET needs a label on the same line");
            }else if(!isNumber){
                reportError(lstFile,lineNumber,"Not a valid number '"+operand+"'");
            }
            continue;
        }

        // every other mnemonic (even a wrong one) takes exactly one memory word,
        // so pass 1 and pass 2 always agree on the PC of every line
        if(pass==1){
            PC++;
            continue;
        }

        if(mnemonicTable.find(mnemonic)== mnemonicTable.end()){
            reportError(lstFile,lineNumber,"Invalid Mnemonic/Instruction found: '"+mnemonic+"'");
            PC++;
            continue;
        }

        // mnemonic is valid
        Instruction info=mnemonicTable[mnemonic];
        bool isData=(mnemonic=="data");
        int machinecode=(info.opcode & 0xFF);
        long long operandval=0;
        bool ok=true;

        if(!extra.empty()){
            reportError(lstFile,lineNumber,"Extra text at end of line: '"+extra+"'");
            ok=false;
        }else if(info.hasOperand){
            if(operand.empty()){
                reportError(lstFile,lineNumber,"Operand required for mnemonic: '"+mnemonic+"'");
                ok=false;
            }else if(labelAddress.count(operand)){
                // operand is a label
                usedLabels.insert(operand);
                long long targetAdd=labelAddress[operand];
                // branch logic: branches store the displacement from the NEXT instruction
                if(mnemonic=="br" || mnemonic=="brz" || mnemonic=="brlz" || mnemonic=="call"){
                    operandval=targetAdd-(PC+1);
                }else{
                    operandval=targetAdd;
                }
            }else if(parseNumber(operand,operandval)){
                // not a label => a raw number like hex or dec or oct
            }else if(isalpha((unsigned char)operand[0])){
                reportError(lstFile,lineNumber,"No such label found: '"+operand+"'");
                ok=false;
            }else{
                reportError(lstFile,lineNumber,"Not a valid number '"+operand+"'");
                ok=false;
            }

            // data fills a whole 32 bit word, an instruction operand only has the upper 24 bits
            if(ok && isData && (operandval<INT32_MIN || operandval>UINT32_MAX)){
                reportError(lstFile,lineNumber,"Value does not fit in 32 bits: '"+operand+"'");
                ok=false;
            }
            if(ok && !isData && (operandval<-(1<<23) || operandval>=(1<<23))){
                reportError(lstFile,lineNumber,"Operand does not fit in a signed 24 bit field: '"+operand+"'");
                ok=false;
            }
            // br with offset -1 jumps back to itself: a certain infinite loop (a warning, not an error)
            if(ok && mnemonic=="br" && operandval==-1){
                cout<<"Warning: line "<<lineNumber<<": 'br "<<operand<<"' jumps to itself (infinite loop)"<<endl;
            }
        }else if(!operand.empty()){
            // mnemonic doesn't have a operand
            reportError(lstFile,lineNumber,"Unexpected operand for mnemonic: '"+mnemonic+"'");
            ok=false;
        }

        if(ok){
            if(isData){
                machinecode=(int)operandval;
            }else{
                // creating a 32 bit machinecode: operand in the upper 24 bits, opcode in the lower 8
                machinecode |=(int)((operandval & 0xFFFFFF)<<8);
            }
            // write() requires char* but machine code req int * => covert pointer type
            binFile.write(reinterpret_cast<const char*>(&machinecode),sizeof(machinecode));
            generateListfile(lstFile,PC,machinecode,mnemonic,operand);
        }

        PC++;
    }
}

int main(int argc, char* argv[]) {
    // Check for filename
    if (argc < 2) {
        cout << "Usage: " << argv[0] << " <filename.asm>" << endl;
        return 1;
    }

    string inputFileName = argv[1];
    if (!ifstream(inputFileName)) {
        cerr << "Unable to open source file: '" << inputFileName << "'" << endl;
        return 1;
    }
    string baseName = inputFileName.substr(0, inputFileName.find_last_of("."));

    // Define output filenames based on input
    string binFileName = baseName + ".o";
    string lstFileName = baseName + ".lst";

    cout << "Starting Pass 1..." << endl;
    runPass(1, inputFileName, binFileName, lstFileName);

    cout << "Starting Pass 2..." << endl;
    runPass(2, inputFileName, binFileName, lstFileName);

    cout << "Assembly complete." << endl;

    // warnings never stop assembly, they only point at something dubious
    for (auto &entry : labelLine) {
        if (!usedLabels.count(entry.first)) {
            cout << "Warning: label '" << entry.first << "' (line " << entry.second << ") is never used" << endl;
        }
    }

    if (hasError) {
        remove(binFileName.c_str()); // never leave a half-built binary for the emulator to run
        cout << "Finished with errors." << endl;
        return 1;
    }

    cout << "Symbol table:" << endl;
    for (auto &entry : labelAddress) {
        cout << "  " << entry.first << " = " << entry.second << endl;
    }

    cout << "Binary: " << binFileName << endl;
    cout << "Listing: " << lstFileName << endl;

    return 0;
}
