; Author : PIYUSH KUMAR
; User ID: 2501AI01
; Course : CS2102 Digital Logic and Computer Organization
;
; DECLARATION OF AUTHORSHIP - "I declare that this submission is entirely my own work, neither
; copied from nor shared with others."
;
; PURPOSE : FAILURE TEST - example program Tests/test7.asm, more errors.
; EXPECT  : 10 errors: invalid label '1badlabel', missing operand, unexpected
;           operand, unknown mnemonics 'foo' and '//' (a wrong comment
;           style), undefined labels 'missing_label' and 'hello' (data needs
;           a number), duplicate label 'dup', SET without a label, SET with a
;           non-numeric value. No object (.o) file.

1badlabel:
ldc 5

start:
ldc

add 10

foo 5

ldc missing_label

// Wrong Comment format

dup:
ldc 1

dup:
ldc 2

data hello

SET 10

value: SET abc

halt
