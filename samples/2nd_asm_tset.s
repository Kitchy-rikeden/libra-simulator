
 // ==========================================
 // Libra the 2nd - Assembler Test
 // 5trit data / 8trit address
 // ==========================================

START:
    // 1trit即値とレジスタ転送
    LD 0t0
    ST B
    LD 0t1
    ST C
    LD 0t#
    ADD 0t1
    SUB 0t#
    LD B
    ADD C
    ST B

    // 5trit即値
    LD  0t#100
    ADD 20
    SUB 50
    CMP 70
    LD  -121

    // 論理演算・シフト
    LD 0t#10
    AND 3
    OR 1
    MSK C
    NOT
    SHL 2
    SHL -1

    // キャリー付き演算
    LD 0
    ST [0]
    SETC
    LD 0t#100
    ADD 50
    ADC 1
    SUB 20
    SBC B

    // ページレジスタ
    LD 3
    SETDP
    GETDP
    LDP 5

    // DPページ内の直接アクセス
    LD  [10]
    ADD [11]
    CMP [12]
    ST  [13]

    // 固定ページの短縮アクセス
    LDZ 0
    STZ 1
    LDZ -1
    STZ -4

    // SP相対短縮アクセス
    ADDSP -5
    LD SP[0]
    ST SP[1]
    LD SP[-4]
    ST SP[4]
    ADDSP 5

    // SP相対拡張アクセス
    LD SP[20]
    ADD SP[10]
    ST SP[30]

    // レジスタ間接・ポスト更新
    LD [0t#10]
    ST [B]
    LD [20]
    ST [C]

    LD [B]
    LD [B+]
    ST [C+]
    LD [B-]
    ST [C-]

    // 絶対アドレス指定（ページ:オフセット）
    LD  [2:100]
    ADD [3:20]
    CMP [4:0]
    ST  [5:121]

    // I/O（9個の4bitチャネル）
    IN 0
    OUT 1
    IN 4
    OUT -4

    // 符号付き比較と分岐
    LD 0t#10
    CMP -20
    BN LESS
    BZ EQUAL
    BP GREATER

LESS:
    LD -1
    J AFTER_CMP

EQUAL:
    LD 0
    J AFTER_CMP

GREATER:
    LD 1

AFTER_CMP:
    // INC/DECとゼロ条件分岐
    LD 3
    ST B

LOOP:
    DEC B
    BNZ LOOP

LOOP_END:
    // サブルーチン呼び出し
    CALL SUBROUTINE

    // 割り込み関連
    DI
    EI

END:
    WFI
    J END

 // ==========================================
 // Subroutine
 // ==========================================

SUBROUTINE:
    ADDSP -2

    LD -42
    ST SP[0]

    LD SP[0]
    ADD 1
    ST SP[1]

    ADDSP 2
    RET
