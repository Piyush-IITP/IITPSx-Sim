; Author : PIYUSH KUMAR
; User ID: 2501AI01
; Course : CS2102 Digital Logic and Computer Organization
;
; DECLARATION OF AUTHORSHIP - "I declare that this submission is entirely my own work, neither
; copied from nor shared with others."
;
; PURPOSE : example program Tests/test5.asm - sum of 1..n with n given by
;           SET (count = 10). The locals live at SP+0 and SP+1 with SP = 0.
; EXPECT  : 0 errors, 1 warning (unused label 'start'). HALT with B = 55
;           (10 + 9 + ... + 1); the sum is also stored in 'sum' (address 0).

count:  SET 10
sum:    data 0

start:
ldc count
stl 0

ldc 0
stl 1

loop:
ldl 0
brz done

ldl 1
ldl 0
add
stl 1

ldl 0
adc -1
stl 0

br loop

done:
ldl 1
ldc sum
stnl 0

halt
