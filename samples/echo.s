// 入力を1バイトずつ出力し、LF（10）を出力したら終了する。
// EOFで終了するプログラムではないので、入力の末尾にはLFが必要。
// node --import tsx apps/cli/main.ts sample/echo.s --asm -i sample/echo.txt
// printf 'Hello, Libra!\n' | node --import tsx apps/cli/main.ts sample/echo.s --asm
// printf '0\n16\n65\n255\n10\n' | node --import tsx apps/cli/main.ts sample/echo.s --asm --ifmt number --ofmt decimal
// 数値入力の期待値: 0, 16, 65, 255, 10（各1行）

LOOP:
    IN 1
    ST B
    OUT 1
    IN -1
    ST C
    OUT -1

    LD B
    CMP 0
    BNZ LOOP        // 上位4bitが0以外なら続ける
    LD C
    CMP 10
    BNZ LOOP        // 下位4bitが10以外なら続ける
    WFI
