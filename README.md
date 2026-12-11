# libra-simulator

Libra the Processor のシミュレータ

ブログでのブラウザ上での実行と Node でのローカル実行

## 環境構築

- Node, npm のインストール
- `npm install`

## ローカル

### シミュレータ

`npx tsx apps/cli/main.ts <program file> [--asm] [--snap] [-i <input file>] [--ifmt <format>] [-o <output file>] [--ofmt <format>]`

- program file: アセンブリ後の機械語ファイル.
- asm: 指定した場合は program file がアセンブリ前のファイルとして解釈する.
- snap: 指定した場合は 1 命令ごとのスナップを標準出力に出力する.
- in port file: 入力命令で読むファイル. 指定しない場合は標準入力から読む.
- out port file: 出力命令で書くファイル. 指定しない場合は標準出力に出力する.
- format: ファイルの形式. ifmt は `ascii`, `number` のいずれか. ofmt は `ascii`, `ternary`, `decimal`, `verbose` のいずれか. デフォルトはともに `ascii`.
  - number の場合は 1 行に整数を一つ並べる.
  - prefix なしの場合は 10 進, 0b は 2進, 0x は 16 進として解釈する.
  - 0t の 場合は平衡三進で解釈し, 121 のオフセットを加えて解釈する.
  - 標準入力から読む場合、`ascii` は 1 文字ずつ、`number` は 1 行ずつ処理する. 入力がない場合は待機し、EOF の場合はエラーになる.
- 入出力ポートのチャネルは 1 が上位, -1 が下位とする.
  - それ以外のチャネルに対する読み書きはエラーとする.
- WFI 命令で正常終了する.

### アセンブラ

`npx tsx apps/cli/assembler.ts <program file>`

## ウェブ

### テスト

`npm run dev:web`

### デプロイ

[Notion memo](https://www.notion.so/wordpress-react-144dc1b02bf180ed929ef8682b228157)
