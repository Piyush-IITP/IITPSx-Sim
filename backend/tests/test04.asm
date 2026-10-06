; Author : PIYUSH KUMAR
; User ID: 2501AI01
; Course : CS2102 Digital Logic and Computer Organization
;
; DECLARATION OF AUTHORSHIP - "I declare that this submission is entirely my own work, neither
; copied from nor shared with others."
;
; PURPOSE : example program Tests/test4.asm - recursive subroutine calls.
;           'triangle(n, k)' computes the binomial coefficient C(n, k)
;           recursively (Pascal's triangle); 'main' stores C(10, 0..9) in the
;           array 'result'. Exercises call/return, stack frames (adj, ldl,
;           stl), shl and stnl.
; EXPECT  : 0 errors, 0 warnings. HALT after 47,654 steps; memory from
;           'result' (address 75) holds 1 10 45 120 210 252 210 120 45 10.

        ldc 0x1000
        a2sp
        adj -1
        ldc result
        stl 0
        ldc count
        ldnl 0
        call main
        adj 1
        HALT
;
main:   adj -3
        stl 1
        stl 2
        ldc 0           ; zero accumulator
        stl 0
loop:   adj -1
        ldl 3
        stl 0
        ldl 1
        call triangle
        adj 1
        ldl 3
        stnl 0
        ldl 3
        adc 1
        stl 3
        ldl 0
        adc 1
        stl 0
        ldl 0           ; reload it
        ldl 2
        sub
        brlz loop
        ldl 1           ; get return address
        adj 3
        return
;
triangle:adj -3
        stl 1
        stl 2
        ldc 1
        shl
        ldl 3
        sub
        brlz skip
        ldl 3
        ldl 2
        sub
        stl 2
skip:   ldl 2
        brz one
        ldl 3
        adc -1
        stl 0
        adj -1
        ldl 1
        stl 0
        ldl 3
        adc -1
        call triangle
        ldl 1
        stl 0
        stl 1
        ldl 3
        call triangle
        adj 1
        ldl 0
        add
        ldl 1
        adj 3
        return
one:    ldc 1
        ldl 1
        adj 3
        return
;
count:  data 10
result: data 0
