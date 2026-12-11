import { match } from "ts-pattern";
import isEqual from "lodash/isEqual.js";
import { BalancedTernary as BT } from "./balanced_ternary";
import { isa } from "./isa";
import { t1, t2, t3, t4, t5, t8 } from "./simulator";

type Register = "A" | "B" | "C";

type JumpRealization =
  | { len: 1, kind: "unrealized" }
  | { len: 1, kind: "short"; value: t2 }
  | { len: 2, kind: "relative"; value: t4 }
  | { len: 3, kind: "absolute"; value: t8 }
  ;

type CallRealization =
  | { len: 1, kind: "unrealized" }
  | { len: 2, kind: "absolute"; value: t8 }
  ;

type BranchRealization =
  | { len: 1, kind: "unrealized" }
  | { len: 1, kind: "short"; value: t3 }
  | { len: 2, kind: "relative"; value: t4 }
  | { len: 3, kind: "absolute"; value: t8 }
  ;

type AOperand =
  | { kind: "register"; reg: Register }
  | { kind: "shortImmediate"; imm1: t1 }
  | { kind: "immediate"; imm5: t5 }
  | { kind: "address"; offset: t5 }
  | { kind: "stack"; offset4: t4 }
  | { kind: "indirect"; reg: Register; increment: "+" | "" | "-" }
  | { kind: "fullAddress"; page: t3; offset: t5 }
  ;

type JOperand =
  | { kind: "relative"; value: t4 }
  | { kind: "absolute"; value: t8 }
  ;

type ResolvedOperand =
  | { type: "A"; operand: AOperand }
  | { type: "R"; reg: Register }
  | { type: "J"; operand: JOperand }
  | { type: "I2"; imm2: t2 }
  | { type: "I3"; imm3: t3 }
  | { type: "I5"; imm5: t5 }
  | { type: "I8"; imm8: t8 }
  | { type: "N" }
  ;

type AsmOperand =
  | ResolvedOperand
  | { type: "JLabel"; label: string; real: JumpRealization }
  | { type: "CLabel"; label: string; real: CallRealization }
  | { type: "BLabel"; label: string; real: BranchRealization }
  ;

type AsmInst = {
  mnemonic: string;
  operand: AsmOperand;
  length: number;
  offset: number;
  line: number;
};

type ResolvedInst = {
  mnemonic: string;
  operand: ResolvedOperand;
};

type Token =
  | { line: number, kind: "identifier"; val: string }
  | { line: number, kind: "keyword"; val: "A" | "B" | "C" | "SP" }
  | { line: number, kind: "punctuation"; val: ":" | "[" | "]" }
  | { line: number, kind: "sign"; val: "+" | "-" }
  | { line: number, kind: "literal"; val: number }
  ;

type TokenRequirement =
  | { kind: Token["kind"] }
  | { val: Token["val"] }
  ;

function unreachable(): never {
  throw new Error("unreachable");
}

export class Assembler {
  insts: AsmInst[] = [];
  resolvedInsts: ResolvedInst[] = [];
  labels = new Map<string, number>();
  baseAddress: number;
  tokens: Token[] = [];
  lastToken: Token | undefined = undefined;
  resolvingInst: AsmInst | undefined = undefined;

  constructor(program: string, base?: number) {
    if (base === undefined) {
      this.baseAddress = -12 * 243 - 121;
    } else {
      this.baseAddress = base;
    }

    this.tokenize(program);
    this.parse();
    this.resolve();
  }

  getLabeledInst(label: string): AsmInst {
    const idx = this.labels.get(label);
    if (idx === undefined) {
      throw new Error(`Undefined label: ${label}`);
    }
    const inst = this.insts[idx];
    if (inst === undefined) {
      throw new Error(`Undefined label: ${label}`);
    }
    return inst;
  }

  rangeCheck(x: number, n: number, strict = false): boolean {
    const max = Math.floor(Math.pow(3, n) / 2);
    if (x < -max || max < x) {
      if (strict) {
        throw Error(`Out of range of ${n} digits at line ${this.lastToken?.line}`);
      }
      return false;
    }
    return true;
  }

  throwInvalidTokenError(token: Token | undefined): never {
    if (token !== undefined) {
      throw new Error(`Invalid token at line ${token.line}: ${token.val}`);
    }
    else {
      throw new Error("Empty token. Maybe wrong at last line.")
    }
  }

  pushToken(s: string, line: number): void {
    if (s === "") return;
    else if (s === "A" || s === "B" || s === "C" || s === "SP") {
      this.tokens.push({ line, kind: "keyword", val: s });
    }
    else if (s === ":" || s === "[" || s === "]") {
      this.tokens.push({ line, kind: "punctuation", val: s });
    }
    else if (s === "+" || s === "-") {
      this.tokens.push({ line, kind: "sign", val: s });
    }
    else if (s.match(/^0t[01#]+$/)) {
      const v = BT.strToInt(s.slice(2));
      this.tokens.push({ line, kind: "literal", val: v });
    }
    else if (s.match(/^\d+$/)) {
      this.tokens.push({ line, kind: "literal", val: Number(s) });
    }
    else if (s.match(/^[a-zA-Z_]\w*$/)) {
      this.tokens.push({ line, kind: "identifier", val: s });
    }
    else {
      throw new Error(`Invalid token at line ${line}: ${s}`);
    }
  }

  getToken(req?: TokenRequirement): Token {
    const token = this.tokens.shift();
    if (token === undefined) {
      throw new Error("Token is empty!");
    }

    if (req !== undefined) {
      if ("kind" in req && token.kind !== req.kind) {
        this.throwInvalidTokenError(token);
      }
      if ("val" in req && token.val !== req.val) {
        this.throwInvalidTokenError(token);
      }
    }
    this.lastToken = token;
    return token;
  }

  tokenize(program: string): void {
    const delimiters = " \t\r\n"
    const symbols = ":[]+-"

    let line = 1;
    let buf = "";
    let isComment = false;
    for (let i = 0; i < program.length; i++) {
      if (program.slice(i, i + 2) == "//") {
        this.pushToken(buf, line);
        buf = "";
        isComment = true;
      }

      const c = program[i];
      if (!isComment) {
        const isDelimiter = delimiters.includes(c);
        const isSymbol = symbols.includes(c);

        if (isDelimiter || isSymbol) {
          this.pushToken(buf, line);
          buf = "";
        }
        else {
          buf += c;
        }
        if (isSymbol) {
          this.pushToken(c, line);
        }
      }

      if (c == "\n") {
        isComment = false;
        line++;
      }
    }
    this.pushToken(buf, line);
  }

  readIdentifier(): string {
    const token = this.getToken({ kind: "identifier" });
    return token.val as string;
  }

  // 数値を読めたら読む. 失敗した場合は undefined を返す.
  tryReadImmediate(): number | undefined {
    let x = undefined;
    const token = this.tokens[0];
    if (token?.kind === "literal") {
      this.getToken();
      x = token.val;
    }
    else if (token?.kind === "sign") {
      const next_token = this.tokens[1];

      if (next_token?.kind === "literal") {
        x = next_token.val;
        this.getToken();
        this.getToken();

        if (token.val === "-") {
          x *= -1;
        }
      }
    }
    return x;
  }

  readImmediate(n: number): number {
    const x = this.tryReadImmediate();
    if (x === undefined) {
      this.throwInvalidTokenError(this.tokens[0]);
    }
    this.rangeCheck(x, n, true);
    return x;
  }

  readRegister(): Register {
    const token = this.getToken();
    if (token.kind !== "keyword" || token.val === "SP") {
      this.throwInvalidTokenError(token);
    }
    return token.val;
  }

  readAOperand(): AOperand {
    const imm = this.tryReadImmediate();
    // 1 trit/ 5 trit 即値
    if (imm !== undefined) {
      if (this.rangeCheck(imm, 1)) {
        return { kind: "shortImmediate", imm1: imm };
      }
      else {
        this.rangeCheck(imm, 5, true);
        return { kind: "immediate", imm5: imm };
      }
    }
    else {
      const token = this.getToken();
      if (token.kind === "keyword") {

        // SP相対
        if (token.val === "SP") {
          const t1 = this.getToken({ val: "[" });
          const imm = this.readImmediate(4);
          const t2 = this.getToken({ val: "]" });
          return { kind: "stack", offset4: imm };
        }
        // レジスタ
        else {
          return { kind: "register", reg: token.val };
        }
      }
      else if (token?.val === "[") {
        const imm1 = this.tryReadImmediate();

        if (typeof (imm1) === "number") {
          const t1 = this.getToken();

          // アドレス
          if (t1.val === "]") {
            this.rangeCheck(imm1, 5, true);
            return { kind: "address", offset: imm1 };
          }
          // 8 trit アドレス
          else if (t1.val === ":") {
            this.rangeCheck(imm1, 3, true);
            const imm2 = this.readImmediate(5);
            const t2 = this.getToken({ val: "]" });
            return { kind: "fullAddress", page: imm1, offset: imm2 };
          }
          else {
            this.throwInvalidTokenError(t1);
          }
        }
        // レジスタ間接
        else {
          const reg = this.readRegister();
          const t1 = this.getToken();
          if (t1?.val === "]") {
            return { kind: "indirect", reg, increment: "" };
          }
          else if (t1?.kind === "sign") {
            const t2 = this.getToken({ val: "]" })
            return { kind: "indirect", reg, increment: t1.val };
          }
          else {
            this.throwInvalidTokenError(t1);
          }
        }
      }
      else {
        this.throwInvalidTokenError(token);
      }
    }
  }

  parse() {
    let offset = 0;
    while (this.tokens.length > 0) {
      const token = this.tokens[0];
      const next_token = this.tokens[1];

      // ラベル
      if (token.kind === "identifier" && next_token?.val === ":") {
        const label = token.val;
        if (this.labels.has(label)) {
          throw new Error(`Duplicated label: ${label}`);
        }
        this.labels.set(label, this.insts.length);

        this.getToken();
        this.getToken();
        continue;
      }

      // 命令
      const op = this.readIdentifier();
      let operand: AsmOperand;
      let length: number;

      // ラベル命令
      if (["J", "JS", "JMP"].includes(op)) {
        const label = this.readIdentifier();
        operand = { type: "JLabel", label, real: { len: 1, kind: "unrealized" } };
        length = 1;
      }
      else if (["CALL"].includes(op)) {
        const label = this.readIdentifier();
        operand = { type: "CLabel", label, real: { len: 1, kind: "unrealized" } };
        length = 1;
      }
      else if (["BP", "BZ", "BN", "BNZ"].includes(op)) {
        const label = this.readIdentifier();
        operand = { type: "BLabel", label, real: { len: 1, kind: "unrealized" } };
        length = 1;
      }
      // その他命令
      else {
        const opInfo = isa[op];
        if (opInfo === undefined) {
          throw new Error(`Invalid mnemonic: ${op}`);
        }

        const ty = opInfo.argType;
        [operand, length] = match(ty).returnType<[AsmOperand, number]>()
          .with("A", () => {
            const operand = this.readAOperand();
            const length = match(operand?.kind)
              .with("shortImmediate", () => 1)
              .with("register", () => 1)
              .with("immediate", () => 2)
              .with("address", () => 2)
              .with("indirect", () => 2)
              .with("stack", () => 2)
              .with("fullAddress", () => 3)
              .otherwise(() => { throw new Error() })

            if (op === "ST" && (operand?.kind === "shortImmediate" || operand?.kind === "immediate")) {
              throw new Error(`Invalid Operand for ST at line ${this.lastToken?.line}`);
            }
            return [{ type: "A", operand }, length];
          })
          .with("R", () => {
            const reg = this.readRegister();
            const operand: AsmOperand = { type: "R", reg };
            const length = 1;
            return [operand, length];
          })
          .with("J", unreachable) // Processed in Label
          .with("I2", () => {
            const imm2 = this.readImmediate(2);
            const operand: AsmOperand = { type: "I2", imm2 };
            const length = 1;
            return [operand, length];
          })
          .with("I3", unreachable) // Only BNZ
          .with("I5", () => {
            const imm5 = this.readImmediate(5);
            const operand: AsmOperand = { type: "I5", imm5 };
            const length = 2;
            return [operand, length];
          })
          .with("I8", unreachable) // Only CALL
          .with("N", () => {
            const operand: AsmOperand = { type: "N" };
            const length = 1;
            return [operand, length];
          })
          .exhaustive();
      }

      const inst: AsmInst = {
        mnemonic: op,
        operand,
        length,
        offset,
        line: token.line,
      };
      this.insts.push(inst);

      offset += length;
    }
  }

  throwUnresolvableError(): never {
    throw new Error(`Unresolvable instruction at line ${this.resolvingInst?.line}`);
  }

  resolveJump(mnemonic: string, label: string, offset: number, length: number, real: JumpRealization): JumpRealization {
    const targetInst = this.getLabeledInst(label);
    const distance = targetInst.offset - (offset + length);
    const address = this.baseAddress + targetInst.offset;

    // 再帰的に解決
    const res = match(real).returnType<JumpRealization>()
      .with({ kind: "unrealized" }, () => {
        if (mnemonic === "J" || mnemonic === "JS") {
          const real: JumpRealization = { len: 1, kind: "short", value: distance };
          const length = 1;
          return this.resolveJump(mnemonic, label, offset, length, real);
        }
        else {
          const real: JumpRealization = { len: 2, kind: "relative", value: distance };
          const length = 2;
          return this.resolveJump(mnemonic, label, offset, length, real);
        }
      })
      .with({ kind: "short" }, () => {
        if (!this.rangeCheck(distance, 2)) {
          if (mnemonic === "JS") {
            this.throwUnresolvableError();
          }
          else {
            const real: JumpRealization = { len: 2, kind: "relative", value: distance };
            const length = 2;
            return this.resolveJump(mnemonic, label, offset, length, real);
          }
        }
        else {
          return { len: 1, kind: "short", value: distance };
        }
      })
      .with({ kind: "relative" }, () => {
        if (!this.rangeCheck(distance, 4)) {
          const real: JumpRealization = { len: 3, kind: "absolute", value: address };
          const length = 3;
          return this.resolveJump(mnemonic, label, offset, length, real);
        }
        else {
          return { len: 2, kind: "relative", value: distance };
        }
      })
      .with({ kind: "absolute" }, () => {
        if (!this.rangeCheck(address, 8)) {
          this.throwUnresolvableError();
        }
        else {
          return { len: 3, kind: "absolute", value: address };
        }
      })
      .exhaustive();
    return res;
  }

  resolveBranch(mnemonic: string, label: string, offset: number, length: number, real: BranchRealization): BranchRealization {
    const targetInst = this.getLabeledInst(label);
    const distance = targetInst.offset - (offset + length);
    const address = this.baseAddress + targetInst.offset;

    const res = match(real).returnType<BranchRealization>()
      .with({ kind: "unrealized" }, () => {
        if (mnemonic === "BNZ") {
          const real: BranchRealization = { len: 1, kind: "short", value: distance };
          const length = 1;
          return this.resolveBranch(mnemonic, label, offset, length, real);
        }
        else {
          const real: BranchRealization = { len: 2, kind: "relative", value: distance };
          const length = 2;
          return this.resolveBranch(mnemonic, label, offset, length, real);
        }
      })
      .with({ kind: "short" }, () => {
        if (!this.rangeCheck(distance, 3)) {
          this.throwUnresolvableError();
        }
        else {
          return { len: 1, kind: "short", value: distance };
        }
      })
      .with({ kind: "relative" }, () => {
        if (!this.rangeCheck(distance, 4)) {
          const real: BranchRealization = { len: 3, kind: "absolute", value: address };
          const length = 3;
          return this.resolveBranch(mnemonic, label, offset, length, real);
        }
        else {
          return { len: 2, kind: "relative", value: distance };
        }
      })
      .with({ kind: "absolute" }, () => {
        if (!this.rangeCheck(address, 8)) {
          this.throwUnresolvableError();
        }
        else {
          return { len: 3, kind: "absolute", value: address };
        }
      })
      .exhaustive();
    return res;
  }

  resolveCall(mnemonic: string, label: string, offset: number, length: number, real: CallRealization): CallRealization {
    const targetInst = this.getLabeledInst(label);
    const address = this.baseAddress + targetInst.offset;

    const res = match(real).returnType<CallRealization>()
      .with({ kind: "unrealized" }, () => {
        const real: CallRealization = { len: 2, kind: "absolute", value: address };
        const length = 2;
        return this.resolveCall(mnemonic, label, offset, length, real);
      })
      .with({ kind: "absolute" }, () => {
        if (!this.rangeCheck(address, 8)) {
          this.throwUnresolvableError();
        }
        else {
          return { len: 2, kind: "absolute", value: address };
        }
      })
      .exhaustive();
    return res;
  }

  resolveInstStep(inst: AsmInst): AsmInst {
    this.resolvingInst = inst;
    const operand = inst.operand;
    const mnemonic = inst.mnemonic;

    if (operand.type === "JLabel") {
      const real = this.resolveJump(mnemonic, operand.label, inst.offset, inst.length, operand.real);
      return {
        ...inst,
        length: real.len,
        operand: { ...operand, real }
      };
    }
    else if (operand.type === "CLabel") {
      const real = this.resolveCall(mnemonic, operand.label, inst.offset, inst.length, operand.real);
      return {
        ...inst,
        length: real.len,
        operand: { ...operand, real }
      };
    }
    else if (operand.type === "BLabel") {
      const real = this.resolveBranch(mnemonic, operand.label, inst.offset, inst.length, operand.real);
      return {
        ...inst,
        length: real.len,
        operand: { ...operand, real }
      };
    }
    else {
      return inst;
    }
  }

  // ラベル命令の更新 -> オフセットの更新を収束するまで繰り返す.
  resolve() {
    let fixed;
    do {
      fixed = true;

      // ラベル命令更新ループ
      for (let i = 0; i < this.insts.length; i++) {
        const inst = this.insts[i];
        const resolvedInst = this.resolveInstStep(inst);

        fixed &&= isEqual(inst, resolvedInst);
        this.insts[i] = resolvedInst;
      }

      // オフセット更新ループ
      let offset = 0;
      for (let i = 0; i < this.insts.length; i++) {
        this.insts[i].offset = offset;
        offset += this.insts[i].length;
      }
    } while (!fixed);

    // 疑似命令, ラベル引数を実命令に変換
    for (let i = 0; i < this.insts.length; i++) {
      const inst = this.insts[i];
      const operand = inst.operand;

      if (operand.type === "JLabel") {
        const fixedInst = match(operand.real).returnType<ResolvedInst>()
          .with({ kind: "short" }, ({ value }) => ({
            mnemonic: "JS",
            operand: { type: "I2", imm2: value }
          }))
          .with({ kind: "relative" }, ({ value }) => ({
            mnemonic: "JMP",
            operand: { type: "J", operand: { kind: "relative", value } }
          }))
          .with({ kind: "absolute" }, ({ value }) => ({
            mnemonic: "JMP",
            operand: { type: "J", operand: { kind: "absolute", value } }
          }))
          .otherwise(unreachable);
        this.resolvedInsts.push(fixedInst);
      }
      else if (operand.type === "CLabel") {
        const fixedInst = match(operand.real).returnType<ResolvedInst>()
          .with({ kind: "absolute" }, ({ value }) => ({
            mnemonic: "CALL",
            operand: { type: "I8", imm8: value }
          }))
          .otherwise(unreachable);
        this.resolvedInsts.push(fixedInst);
      }
      else if (operand.type === "BLabel") {
        const fixedInst = match(operand.real).returnType<ResolvedInst>()
          .with({ kind: "short" }, ({ value }) => ({
            mnemonic: "BNZ",
            operand: { type: "I3", imm3: value }
          }))
          .with({ kind: "relative" }, ({ value }) => ({
            mnemonic: inst.mnemonic,
            operand: { type: "J", operand: { kind: "relative", value } }
          }))
          .with({ kind: "absolute" }, ({ value }) => ({
            mnemonic: inst.mnemonic,
            operand: { type: "J", operand: { kind: "absolute", value } }
          }))
          .otherwise(unreachable);
        this.resolvedInsts.push(fixedInst);
      }
      else {
        const fixedInst: ResolvedInst = {
          mnemonic: inst.mnemonic,
          operand
        };
        this.resolvedInsts.push(fixedInst);
      }
    }
  }

  reg2str(reg: Register): string {
    return match(reg)
      .with("A", () => "1")
      .with("B", () => "0")
      .with("C", () => "#")
      .exhaustive();
  }

  assemble(): string {
    let lines: string[] = [];

    for (let i = 0; i < this.resolvedInsts.length; i++) {
      const inst = this.resolvedInsts[i];
      const info = isa[inst.mnemonic];

      match(info.argType)
        .with("A", () => {
          if (inst.operand.type !== "A") {
            unreachable();
          }
          const operand: AOperand = inst.operand.operand;
          const head = info.opcode.slice(0, 3);
          match(operand)
            .with({ kind: "shortImmediate" }, ({ imm1 }) => {
              const tail1 = "1";
              const tail2 = BT.intToStr(imm1);
              lines.push(head + tail1 + tail2);
            })
            .with({ kind: "register" }, ({ reg }) => {
              const tail1 = "0";
              const tail2 = this.reg2str(reg);
              lines.push(head + tail1 + tail2);
            })
            .with({ kind: "immediate" }, ({ imm5 }) => {
              const tail = "#1";
              lines.push(head + tail);
              lines.push(BT.intToStr(imm5, 5));
            })
            .with({ kind: "address" }, ({ offset }) => {
              const tail = "#0";
              lines.push(head + tail);
              lines.push(BT.intToStr(offset, 5));
            })
            .with({ kind: "indirect" }, ({ reg, increment }) => {
              const tail = "##";
              const second1 = "1";
              const second2 = this.reg2str(reg);
              const second3 = match(increment)
                .with("+", () => "1")
                .with("", () => "0")
                .with("-", () => "#")
                .exhaustive();
              lines.push(head + tail);
              lines.push(second1 + second2 + second3 + "00");
            })
            .with({ kind: "stack" }, ({ offset4 }) => {
              const tail = "##";
              const secondHead = "0";
              const secondTail = BT.intToStr(offset4, 4);
              lines.push(head + tail);
              lines.push(secondHead + secondTail);
            })
            .with({ kind: "fullAddress" }, ({ page, offset }) => {
              const tail = "##";
              const secondHead = "#";
              const secondTail = BT.intToStr(page, 3);
              lines.push(head + tail);
              lines.push(secondHead + "0" + secondTail);
              lines.push(BT.intToStr(offset, 5));
            })
            .exhaustive();
        })
        .with("R", () => {
          if (inst.operand.type !== "R") {
            unreachable();
          }
          const head = info.opcode.slice(0, 4);
          const tail = this.reg2str(inst.operand.reg);
          lines.push(head + tail);
        })
        .with("J", () => {
          if (inst.operand.type !== "J") {
            unreachable();
          }
          lines.push(info.opcode);
          match(inst.operand.operand)
            .with({ kind: "relative" }, ({ value }) => {
              const secondHead = "0";
              const secondTail = BT.intToStr(value, 4);
              lines.push(secondHead + secondTail);
            })
            .with({ kind: "absolute" }, ({ value }) => {
              const secondHead = "#";
              const imm8 = BT.intToStr(value, 8);
              const secondTail = imm8.slice(0, 3);
              lines.push(secondHead + "0" + secondTail);
              lines.push(imm8.slice(3, 8));
            })
            .exhaustive();
        })
        .with("I2", () => {
          if (inst.operand.type !== "I2") {
            unreachable();
          }
          const head = info.opcode.slice(0, 3);
          const imm2 = BT.intToStr(inst.operand.imm2, 2);
          lines.push(head + imm2);
        })
        .with("I3", () => {
          if (inst.operand.type !== "I3") {
            unreachable();
          }
          const head = info.opcode.slice(0, 2);
          const imm3 = BT.intToStr(inst.operand.imm3, 3);
          lines.push(head + imm3);
        })
        .with("I5", () => {
          if (inst.operand.type !== "I5") {
            unreachable();
          }
          lines.push(info.opcode);
          lines.push(BT.intToStr(inst.operand.imm5, 5));
        })
        .with("I8", () => {
          if (inst.operand.type !== "I8") {
            unreachable();
          }
          const head = info.opcode.slice(0, 2);
          const imm8 = BT.intToStr(inst.operand.imm8, 8);
          const tail = imm8.slice(0, 3);
          lines.push(head + tail);
          lines.push(imm8.slice(3, 8));
        })
        .with("N", () => {
          if (inst.operand.type !== "N") {
            unreachable();
          }
          lines.push(info.opcode);
        })
        .exhaustive();
    }

    return lines.join("\n");
  }
}
