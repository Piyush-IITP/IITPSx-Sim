; Author : PIYUSH KUMAR
; User ID: 2501AI01
; Course : CS2102 Digital Logic and Computer Organization
;
; DECLARATION OF AUTHORSHIP - "I declare that this submission is entirely my own work, neither
; copied from nor shared with others."
;
; PURPOSE : WARNING TEST - example program Tests/test6.asm. Labels that are
;           defined but never used must give warnings, not errors.
; EXPECT  : 0 errors, 5 warnings: unused1, unused2, afterLoop, neverUsedLabel,
;           and 'br loop' jumps to itself. When run, the loop never ends, so
;           the emulator stops at its step limit with A = 15.

unused1:
unused2:

ldc 5
ldc 10
add

loop:
br loop

afterLoop:
ldc 1
ldc 2
sub

neverUsedLabel:
ldc 3
halt
