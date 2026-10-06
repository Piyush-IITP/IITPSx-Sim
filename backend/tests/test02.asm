; Author : PIYUSH KUMAR
; User ID: 2501AI01
; Course : CS2102 Digital Logic and Computer Organization
;
; DECLARATION OF AUTHORSHIP - "I declare that this submission is entirely my own work, neither
; copied from nor shared with others."
;
; PURPOSE : FAILURE TEST - example program Tests/test2.asm (the
;           specification's error test).
; EXPECT  : 9 errors: duplicate label, no such label, invalid number '08ge',
;           missing operand, unexpected operand, extra text, invalid label
;           name '0def', unknown mnemonics 'fibble' and '0def'. No object (.o) file.

; test2.asm
; Test error handling
label:
label: ; duplicate label definiton
br nonesuch ; no such label
ldc 08ge ; not a number
ldc ; missing operand
add 5 ; unexpected operand
ldc 5, 6; extra on end of line
0def: ; bogus label name
fibble; bogus mnemonic
0def ; bogus mnemonic
