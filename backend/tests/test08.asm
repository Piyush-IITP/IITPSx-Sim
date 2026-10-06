; Author : PIYUSH KUMAR
; User ID: 2501AI01
; Course : CS2102 Digital Logic and Computer Organization
;
; DECLARATION OF AUTHORSHIP - "I declare that this submission is entirely my own work, neither
; copied from nor shared with others."
;
; PURPOSE : the specification's mul/div program.
; EXPECT  : 0 errors. When run, the emulator ends with A = 21:
;           6 * 7 = 42, then 42 / 2 = 21.

; test4.asm
; Test IITPSx mul and div
ldc 6
ldc 7
mul ; A = 42
ldc 2
div ; A = 21
HALT
