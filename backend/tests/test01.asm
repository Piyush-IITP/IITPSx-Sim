; Author : PIYUSH KUMAR
; User ID: 2501AI01
; Course : CS2102 Digital Logic and Computer Organization
;
; DECLARATION OF AUTHORSHIP - "I declare that this submission is entirely my own work, neither
; copied from nor shared with others."
;
; PURPOSE : example program Tests/test1.asm (the specification's test1, with a
;           final halt). Valid but nonsense code.
; EXPECT  : 0 errors, 2 warnings: unused label 'label', and 'br loop' jumps to
;           itself (infinite loop). loop = 3, next = 5, var1 = 7. When run, the
;           emulator stops at its 10,000,000-step limit (exit code 1).

; test1.asm
label:	; an unused label
	ldc 0
	ldc -5
	ldc +5
loop: br loop ; an infinite loop
br next	;offset should be zero
next:
    	ldc loop ; load code address
	ldc var1 ; forward ref
var1: data 0 ; a variable
halt
