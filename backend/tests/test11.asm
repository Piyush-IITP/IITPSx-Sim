; Author : PIYUSH KUMAR
; User ID: 2501AI01
; Course : CS2102 Digital Logic and Computer Organization
;
; DECLARATION OF AUTHORSHIP - "I declare that this submission is entirely my own work, neither
; copied from nor shared with others."
;
; PURPOSE : FAILURE TEST - memory access outside memory (addresses are
;           0 .. 16777215, so -1 does not exist).
; EXPECT  : assembles cleanly; the emulator stops with "memory access out
;           of range (address -1) at PC 1" and exit code 1.

        ldc -1
        ldnl 0          ; reads memory[-1]: does not exist
        HALT
