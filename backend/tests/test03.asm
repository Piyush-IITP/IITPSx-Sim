; Author : PIYUSH KUMAR
; User ID: 2501AI01
; Course : CS2102 Digital Logic and Computer Organization
;
; DECLARATION OF AUTHORSHIP - "I declare that this submission is entirely my own work, neither
; copied from nor shared with others."
;
; PURPOSE : example program Tests/test3.asm (the specification's SET test).
; EXPECT  : 0 errors. val = 75, val2 = 66 (used before its SET line).
;           Words 00004b00 (ldc 75) and 00004201 (adc 66). There is no HALT,
;           so when run the emulator stops at its step limit.

; test3.asm
; Test SET
val: SET 75
ldc     val
adc     val2
val2: SET 66
