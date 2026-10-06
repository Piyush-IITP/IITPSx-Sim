; bubble.asm - Bubble sort in IITPSx assembly
; Author : PIYUSH KUMAR
; User ID: 2501AI01
; Course : CS2102 Digital Logic and Computer Organization
;
; DECLARATION OF AUTHORSHIP - "I declare that this submission is entirely my own work, neither
; copied from nor shared with others."
;
; Sorts 'array' (with 'count' elements) into ascending order, in place.
;
;   for (i = 0; i < count - 1; i++)
;       for (j = 0; j < count - 1 - i; j++)
;           if (array[j] > array[j+1]) swap(array[j], array[j+1])
;
; The loop variables are LOCALS on the stack, reached through SP:
;   SP+0 = i      SP+1 = j      SP+2 = addr (= &array[j])      SP+3 = temp
;   ldl k : B := A, A := memory[SP + k]      (push a local)
;   stl k : memory[SP + k] := A, A := B      (pop into a local)
;
; EXPECT : before  9 -3 27 0 14 5 -8 31 2 11
;          after  -8 -3 0 2 5 9 11 14 27 31
; VERIFY : "emu bubble.o" prints the final memory; the array starts at the
;          address of 'array' in the symbol table printed by asm. (A word
;          equal to 0 is not printed by the dump.)

        ldc 0x1000
        a2sp                    ; SP = 0x1000
        adj -4                  ; reserve 4 locals: i, j, addr, temp
        ldc 0
        stl 0                   ; i = 0
outer:  ldc count
        ldnl 0
        adc -1                  ; A = count - 1
        ldl 0                   ; B = count - 1, A = i
        sub                     ; A = count - 1 - i
        brz done                ; i reached count - 1: sorted
        brlz done               ; (also stops safely if count is 0)
        ldc 0
        stl 1                   ; j = 0
inner:  ldc count
        ldnl 0
        adc -1
        ldl 0
        sub                     ; A = count - 1 - i
        ldl 1                   ; B = count - 1 - i, A = j
        sub                     ; A = count - 1 - i - j
        brz nexti               ; j reached the end of this pass
        ldc array
        ldl 1                   ; B = &array, A = j
        add                     ; A = &array[j]
        stl 2                   ; addr = &array[j]
        ldl 2
        ldnl 0                  ; A = array[j]
        ldl 2                   ; B = array[j], A = addr
        ldnl 1                  ; A = array[j+1]   (B still array[j])
        sub                     ; A = array[j] - array[j+1]
        brlz nextj              ; array[j] < array[j+1]: in order
        brz nextj               ; equal: in order
        ldl 2
        ldnl 0
        stl 3                   ; temp = array[j]
        ldl 2
        ldnl 1                  ; A = array[j+1]
        ldl 2                   ; B = array[j+1], A = addr
        stnl 0                  ; array[j] = array[j+1]
        ldl 3                   ; A = temp
        ldl 2                   ; B = temp, A = addr
        stnl 1                  ; array[j+1] = temp
nextj:  ldl 1
        adc 1
        stl 1                   ; j = j + 1
        br inner
nexti:  ldl 0
        adc 1
        stl 0                   ; i = i + 1
        br outer
done:   adj 4                   ; release the locals
        HALT

count:  data 10
array:  data 9
        data -3
        data 27
        data 0
        data 14
        data 5
        data -8
        data 31
        data 2
        data 11
