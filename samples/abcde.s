// ABCDE と改行を出力する。入力は不要。
// ループ・条件分岐・CALL/RET と、上下両チャネルへの出力を確認する。
// node --import tsx apps/cli/main.ts sample/abcde.s --asm
// --ofmt decimal の期待値: 65, 66, 67, 68, 69, 10（各1行）

    LD 1
    ST B            // 文字の下位4bit: 1 .. 5
    LD 5
    ST C            // 残り文字数

LOOP:
    LD 4            // 上位4bit: 4（0x41 .. 0x45）
    OUT 1
    LD B
    OUT -1
    INC B
    DEC C
    BNZ LOOP

    CALL NEWLINE
    WFI

NEWLINE:
    LD 0
    OUT 1
    LD 10
    OUT -1
    RET
