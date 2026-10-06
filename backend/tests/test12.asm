; Author : PIYUSH KUMAR
; User ID: 2501AI01
; Course : CS2102 Digital Logic and Computer Organization
;
; DECLARATION OF AUTHORSHIP - "I declare that this submission is entirely my own work, neither
; copied from nor shared with others."
;
; PURPOSE : FAILURE TEST - executing something that is not an instruction.
;           'data 99' stores the word 00000063; its opcode (0x63 = 99)
;           is not a valid IITPSx opcode.
; EXPECT  : the emulator stops with "Unknown opcode 99 at address 1".

        ldc 1
        data 99         ; execution falls into this data word
        HALT
