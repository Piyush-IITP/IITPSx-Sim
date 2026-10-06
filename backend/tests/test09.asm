; Author : PIYUSH KUMAR
; User ID: 2501AI01
; Course : CS2102 Digital Logic and Computer Organization
;
; DECLARATION OF AUTHORSHIP - "I declare that this submission is entirely my own work, neither
; copied from nor shared with others."
;
; PURPOSE : mean (average) of an array, using div.
; EXPECT  : sum = 115, mean = 115 / 5 = 23 (00000017).
; VERIFY  : "emu test09.o".

        ldc 0
        ldc sum
        stnl 0
        ldc 0
        ldc i
        stnl 0
loop:   ldc n
        ldnl 0
        ldc i
        ldnl 0
        sub
        brz done
        ldc array
        ldc i
        ldnl 0
        add
        ldnl 0
        ldc sum
        ldnl 0
        add
        ldc sum
        stnl 0          ; sum = sum + array[i]
        ldc i
        ldnl 0
        adc 1
        ldc i
        stnl 0
        br loop
done:   ldc sum
        ldnl 0
        ldc n
        ldnl 0          ; B = sum, A = n
        div             ; A = sum / n
        ldc mean
        stnl 0
        HALT

n:      data 5
i:      data 0
sum:    data 0
mean:   data 0
array:  data 12
        data 7
        data 30
        data 41
        data 25
