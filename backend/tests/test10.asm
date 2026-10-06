; Author : PIYUSH KUMAR
; User ID: 2501AI01
; Course : CS2102 Digital Logic and Computer Organization
;
; DECLARATION OF AUTHORSHIP - "I declare that this submission is entirely my own work, neither
; copied from nor shared with others."
;
; PURPOSE : FAILURE TEST - division by zero.
; EXPECT  : assembles cleanly; the emulator stops with
;           "division by zero at PC 2" and exit code 1.

        ldc 10
        ldc 0
        div             ; 10 / 0 -> runtime error
        HALT
