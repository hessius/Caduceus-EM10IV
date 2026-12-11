/* feature_boot_diag: capture the LV-init resource-acquisition failure (#114).
 *
 * The two `call 0x60051143` sites in the TruePic LV-init function 0x6018c900
 * return the acquisition status in d0; a negative value reaches the 826/836
 * panic paths. We hook the calls, record d0 + which site fired into free
 * extension RAM, then continue exactly as stock (d0 restored). The sd_loader's
 * debug_log dumps DIAG_RET/DIAG_ID into EM10MOD/CADLOG.TXT on the next boot.
 */
.equ DIAG_RET, 0x61227620   /* free extension RAM: 0x60051143 return code */
.equ DIAG_ID,  0x61227624   /* 826 or 836 (which acquisition failed) */

    .am33_2
    .section .diag,"ax"

.global diag_826
diag_826:
    call  0x60051143,[d2,d3,a2,a3],52
    mov   d0,d1              /* d1 = return code (preserve) */
    mov   DIAG_RET,d0        /* d0 = DIAG_RET address */
    mov   d0,a1
    mov   d1,(a1)            /* *a1 = return code */
    mov   826,d0
    mov   d0,(4,a1)          /* *(a1+4) = 826 */
    mov   d1,d0              /* d0 = return code (restore) */
    jmp   0x6018c97d

.global diag_836
diag_836:
    call  0x60051143,[d2,d3,a2,a3],52
    mov   d0,d1
    mov   DIAG_RET,d0
    mov   d0,a1
    mov   d1,(a1)
    mov   836,d0
    mov   d0,(4,a1)
    mov   d1,d0
    jmp   0x6018c9c4
