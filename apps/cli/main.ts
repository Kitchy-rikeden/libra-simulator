import yargs from "yargs";
import { hideBin } from "yargs/helpers";
import { match } from "ts-pattern";
import * as fs from "fs";

import { Assembler } from "../../core/assembler.js";
import { BalancedTernary as BT } from "../../core/balanced_ternary.js";
import { Core } from "../../core/simulator.js";
import { Reader, Writer } from "./sync-io.js"

type IFormat = "number" | "ascii";
type OFormat = "ternary" | "decimal" | "ascii" | "verbose";
const EOF_ERROR_MESSAGE = "EOF";
const CH_H = 1;
const CH_L = -1;

class Port {
  ifmt: IFormat;
  ofmt: OFormat;
  reader: Reader;
  writer: Writer;

  inHighQueue: number[] = [];
  inLowQueue: number[] = [];
  outHighQueue: number[] = [];
  outLowQueue: number[] = [];

  constructor(ifmt: IFormat, ofmt: OFormat, inFile: string | undefined, outFile: string | undefined) {
    this.ifmt = ifmt;
    this.ofmt = ofmt;

    this.reader = new Reader(inFile);
    this.writer = new Writer(outFile);
  }

  input(ch: number): number {
    if (ch === CH_H) {
      if (this.inHighQueue.length === 0) {
        this.load();
      }
      const res = this.inHighQueue.shift() as number;
      return res;
    }
    else if (ch === CH_L) {
      if (this.inLowQueue.length === 0) {
        this.load();
      }
      const res = this.inLowQueue.shift() as number;
      return res;
    }
    else {
      throw new Error(`Invalid IN channel: ${ch}`);
    }
  }

  output(ch: number, value: number): void {
    if (!Number.isInteger(value) || value < 0 || value >= 16) {
      throw new Error(`Invalid OUT value: ${value}`);
    }
    if (ch === CH_H) {
      this.outHighQueue.push(value);
    }
    else if (ch === CH_L) {
      this.outLowQueue.push(value);
    }
    else {
      throw new Error(`Invalid OUT channel: ${ch}`);
    }
  }

  // Reader から 1 要素をキューに追加
  load() {
    const x = match(this.ifmt)
      .with("number", () => {
        const s = this.reader.readLine();
        if (s === null) {
          throw new Error(EOF_ERROR_MESSAGE);
        }
        if (s.startsWith("0t")) {
          const x = BT.strToInt(s.slice(2));
          if (BT.digits(x) > 5) {
            throw new Error(`Too big number at line ${this.reader.line}`)
          }
          return x + 121;
        }
        else {
          const x = Number(s);
          if (!Number.isInteger(x) || x < 0 || x >= 256) {
            throw new Error(`Too big number at line ${this.reader.line}`)
          }
          return x;
        }
      })
      .with("ascii", () => {
        const c = this.reader.readChar();
        if (c === null) {
          throw new Error(EOF_ERROR_MESSAGE);
        }
        return c.charCodeAt(0);
      })
      .exhaustive();
    const high = x >> 4;
    const low = x & 0x0F;
    this.inHighQueue.push(high);
    this.inLowQueue.push(low);
  }

  // 出力キューの内容をファイルに出力
  print() {
    const undef2nan = (x: number | undefined) => x === undefined ? NaN : x;
    while (true) {
      const h = undef2nan(this.outHighQueue.shift());
      const l = undef2nan(this.outLowQueue.shift());
      if (isNaN(h) && isNaN(l)) {
        break;
      }
      const x: number = (h << 4) | l;

      const s = match(this.ofmt)
        .with("ascii", () => isNaN(x) ? "□" : String.fromCharCode(x))
        .with("decimal", () => String(x))
        .with("ternary", () => BT.intToStr(x))
        .with("verbose", () =>
          [String(h), String(l), String(x), BT.intToStr(x), isNaN(x) ? "□" : String.fromCharCode(x)].join(",")
        )
        .exhaustive();

      if (this.ofmt === "ascii") {
        this.writer.write(s);
      }
      else {
        this.writer.writeLine(s);
      }
    }
  }
}

function isEofError(e: unknown): boolean {
  return e instanceof Error && e.message === EOF_ERROR_MESSAGE;
}

// function othelloDebug(mem: number[]) {
//   console.log("    A B C D E F G H");
//   for (let row = 0; row < 10; row++) {
//     let items: string[] = [row.toString()];
//     for (let col = 0; col < 9; col++) {
//       const pos = row * 9 + col;
//       const cell = mem[pos + 121];
//       items.push(cell == 1 ? "w" : cell == -1 ? "B" : cell == 0 ? " " : cell.toString());
//     }
//     console.log(items.join(" "));
//   }
// }

function main() {
  const argv = yargs(hideBin(process.argv))
    .usage("$0 <program file> [--asm] [--snap] [-i <in port file>] [--ifmt <format>] [-o <out port file>] [--ofmt <format>]")
    .positional("program", {
      describe: "program file",
      type: "string"
    })
    .option("asm", {
      type: "boolean",
      default: false,
      describe: "enable asm mode"
    })
    .option("snap", {
      type: "boolean",
      default: false,
      describe: "enable snapshot mode"
    })
    .option("i", {
      alias: "input",
      type: "string",
      describe: "input file. stdin is used if omitted",
    })
    .option("ifmt", {
      type: "string",
      default: "ascii" as const,
      choices: ["ascii", "number"] as const,
      describe: "input file format. `ascii` or `number`"
    })
    .option("o", {
      alias: "output",
      type: "string",
      describe: "output file",
    })
    .option("ofmt", {
      type: "string",
      default: "ascii" as const,
      choices: ["ascii", "ternary", "decimal", "verbose"] as const,
      describe: "output file format. `ascii`, `ternary`, `decimal`, or `verbose`"
    })
    // .option("othello", {
    //   type: "boolean",
    //   default: false,
    //   describe: "enable othello mode"
    // })
    .parseSync();

  // 引数チェック
  if (typeof (argv._[0]) !== "string") {
    console.log("Please specify program file.");
    return;
  }

  // 入力プログラム
  const program_file = argv._[0];
  const program_text = fs.readFileSync(program_file, { encoding: "utf-8" });
  const program = argv.asm ? new Assembler(program_text).assemble() : program_text;

  // IO ポート
  const port = new Port(argv.ifmt, argv.ofmt, argv.i, argv.o);

  // シミュレータ
  const core = new Core(
    [{ base: -13 * 243 - 121, codes: program }],
    (ch, value) => port.output(ch, value),
    (ch) => port.input(ch),
  );

  // if (argv.snap) {
  //   console.log("opname,description,pc,sp,sign,a,b,c");
  // }
  while (true) {
    const stopped = core.step();
    if (stopped) {
      break;
    }
    // if (argv.snap) {
    //   const log = [
    //     info.opname,
    //     info.description,
    //     info.snap.pc,
    //     info.snap.sp,
    //     info.snap.sign,
    //     info.snap.a,
    //     info.snap.b,
    //     info.snap.c
    //   ].join(",");
    //   console.log(log)
    // }
    // if (othelloFlag) {
    //   othelloFlag = false;
    //   othelloDebug(core.memory.heap);
    // }
  }
  port.print();
}


main()
