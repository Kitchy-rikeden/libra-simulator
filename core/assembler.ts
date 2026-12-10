import { match } from "ts-pattern";
import isEqual from "lodash/isEqual.js";
import { BalancedTernary as BT } from "./balanced_ternary";
import { isa } from "./isa";
import { t1, t2, t3, t4, t5, t8 } from "./simulator";


type Register = "A" | "B" | "C";

type JumpRealization =
  | { len: 1, kind: "short"; value: t2 }
  | { len: 2, kind: "relative"; value: t4 }
  | { len: 3, kind: "absolute"; value: t8 }
  ;

type CallRealization =
  | { len: 2, kind: "absolute"; value: t8 }
  ;

type BranchRealization =
  | { len: 1, kind: "short"; value: t3 }
  | { len: 2, kind: "relative"; value: t4 }
  | { len: 3, kind: "absolute"; value: t8 }
  ;

type Operand =
  | { kind: "register"; reg: Register }
  | { kind: "shortImmediate"; value: t1 }
  | { kind: "immediate"; value: t5 }
  | { kind: "address"; offset: t5 }
  | { kind: "stack"; offset: t4 }
  | { kind: "indirect"; reg: Register; increment: "+" | "" | "-" }
  | { kind: "fullAddress"; page: t3; offset: t5 }
  | { kind: "label"; name: string, real: JumpRealization | CallRealization | BranchRealization | undefined }
  | undefined
  ;

type AsmInst = {
  mnemonic: string;
  operand: Operand;
  length: number;
  offset: number;
  line: number;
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

export class Assembler {
  insts: AsmInst[] = [];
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

  throwInvalidTokenError(token: Token): never {
    throw new Error(`Invalid token at line ${token.line}: ${token.val}`);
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

  readAOperand(): Operand {
    const imm = this.tryReadImmediate();
    // 1 trit/ 5 trit 即値
    if (imm !== undefined) {
      if (this.rangeCheck(imm, 1)) {
        return { kind: "shortImmediate", value: imm };
      }
      else {
        this.rangeCheck(imm, 5, true);
        return { kind: "immediate", value: imm };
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
          return { kind: "stack", offset: imm };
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
      let operand: Operand;
      let length: number;

      // ラベル命令
      if (["J", "JS", "BNZ"].includes(op)) {
        const name = this.readIdentifier();
        operand = { kind: "label", name, real: undefined };
        length = 1;
      }
      else if (["CALL", "JMP", "BP", "BZ", "BN"].includes(op)) {
        const name = this.readIdentifier();
        operand = { kind: "label", name, real: undefined };
        length = 2;
      }
      // その他命令
      else {
        const opInfo = isa[op];
        if (opInfo === undefined) {
          throw new Error(`Invalid mnemonic: ${op}`);
        }

        const ty = opInfo.argType;
        [operand, length] = match(ty).returnType<[Operand, number]>()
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
            return [operand, length];
          })
          .with("R", () => {
            const reg = this.readRegister();
            const operand: Operand = { kind: "register", reg };
            const length = 1;
            return [operand, length];
          })
          .with("J", () => {
            throw new Error("unreachable");
          })
          .with("I2", () => {
            const value = this.readImmediate(2);
            const operand: Operand = { kind: "immediate", value };
            const length = 1;
            return [operand, length];
          })
          .with("I3", () => {
            throw new Error("unreachable");
          })
          .with("I5", () => {
            const value = this.readImmediate(5);
            const operand: Operand = { kind: "immediate", value };
            const length = 2;
            return [operand, length];
          })
          .with("I8", () => {
            throw new Error("unreachable");
          })
          .with("N", () => {
            const operand: Operand = undefined;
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

  resolveJump(mnemonic: "J" | "JS" | "JMP", label: string, offset: number, length: number, real: JumpRealization | undefined): JumpRealization {
    const targetInst = this.getLabeledInst(label);
    const distance = targetInst.offset - (offset + length);
    const address = this.baseAddress + targetInst.offset;

    // 再帰的に解決
    if (real === undefined) {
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
    }
    else if (real.kind === "short") {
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
    }
    else if (real.kind === "relative") {
      if (!this.rangeCheck(distance, 4)) {
        const real: JumpRealization = { len: 3, kind: "absolute", value: address };
        const length = 3;
        return this.resolveJump(mnemonic, label, offset, length, real);
      }
      else {
        return { len: 2, kind: "relative", value: distance };
      }
    }
    else {
      if (!this.rangeCheck(address, 8)) {
        this.throwUnresolvableError();
      }
      else {
        return { len: 3, kind: "absolute", value: address };
      }
    }
  }

  resolveBranch(mnemonic: "BP" | "BZ" | "BN" | "BNZ", label: string, offset: number, length: number, real: BranchRealization | undefined): BranchRealization {
    const targetInst = this.getLabeledInst(label);
    const distance = targetInst.offset - (offset + length);
    const address = this.baseAddress + targetInst.offset;

    if (real === undefined) {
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
    }
    else if (real.kind === "short") {
      if (!this.rangeCheck(distance, 3)) {
        this.throwUnresolvableError();
      }
      else {
        return { len: 1, kind: "short", value: distance };
      }
    }
    else if (real.kind === "relative") {
      if (!this.rangeCheck(distance, 4)) {
        const real: BranchRealization = { len: 3, kind: "absolute", value: address };
        const length = 3;
        return this.resolveBranch(mnemonic, label, offset, length, real);
      }
      else {
        return { len: 2, kind: "relative", value: distance };
      }
    }
    else {
      if (!this.rangeCheck(address, 8)) {
        this.throwUnresolvableError();
      }
      else {
        return { len: 3, kind: "absolute", value: address };
      }
    }
  }

  resolveCall(mnemonic: "CALL", label: string, offset: number, length: number, real: CallRealization | undefined): CallRealization {
    const targetInst = this.getLabeledInst(label);
    const address = this.baseAddress + targetInst.offset;

    if (real === undefined) {
      const real: CallRealization = { len: 2, kind: "absolute", value: address };
      const length = 2;
      return this.resolveCall(mnemonic, label, offset, length, real);
    }
    else {
      if (!this.rangeCheck(address, 8)) {
        this.throwUnresolvableError();
      }
      else {
        return { len: 2, kind: "absolute", value: address };
      }
    }
  }

  resolveInst(inst: AsmInst): AsmInst {
    this.resolvingInst = inst;
    const operand = inst.operand;
    const mnemonic = inst.mnemonic;

    if (operand?.kind === "label") {
      if (mnemonic === "J" || mnemonic === "JS" || mnemonic === "JMP") {
        const real = this.resolveJump(mnemonic, operand.name, inst.offset, inst.length, operand.real as JumpRealization | undefined);
        return {
          ...inst,
          length: real.len,
          operand: { ...operand, real }
        };
      }
      else if (mnemonic === "CALL") {
        const real = this.resolveCall(mnemonic, operand.name, inst.offset, inst.length, operand.real as CallRealization | undefined);
        return {
          ...inst,
          length: real.len,
          operand: { ...operand, real }
        };
      }
      else if (mnemonic === "BP" || mnemonic === "BZ" || mnemonic === "BN" || mnemonic === "BNZ") {
        const real = this.resolveBranch(mnemonic, operand.name, inst.offset, inst.length, operand.real as BranchRealization | undefined);
        return {
          ...inst,
          length: real.len,
          operand: { ...operand, real }
        };
      }
      else {
        throw new Error("unreachable!");
      }
    }
    else {
      return inst;
    }
  }

  // ラベル命令の更新 -> オフセットの更新を収束するまで繰り返す.
  relaxation() {
    let fixed;
    do {
      fixed = true;

      // ラベル命令更新ループ
      for (let i = 0; i < this.insts.length; i++) {
        const inst = this.insts[i];
        const resolvedInst = this.resolveInst(inst);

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
  }
}
