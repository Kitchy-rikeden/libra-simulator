import { match, P } from "ts-pattern";
import { balancedDiv, BalancedTernary as BT } from "./balanced_ternary";
import { ArgType, OpInfo, isa } from "./isa";

// type btChar = "1" | "0" | "#";
type t1 = number;
type t2 = number;
type t3 = number;
type t5 = number;
type t8 = number;
type State = {
    pc: t8,
    sp: t8,
    dp: t3,
    a: t5,
    b: t5,
    c: t5,
    sign: t1,
    carry: t1,
};
// export type stepInfo = {
//     opname: string,
//     description: string,
//     snap: State,
// };

function tritOutOfRange(): never {
    throw new Error("trit out of range!");
}

function invalidBTChar(): never {
    throw new Error("invalid BT character!")
}

function invlaidValue(): never {
    throw new Error("invalid value!")
}

class Memory {
    private mem: t5[] = [];

    constructor() {
        for (let i = 0; i < 6561; i++) {
            this.mem.push(0);
        }
    }

    private t8ToIndex(addr: number): number {
        const index = addr + 3280;
        if (index < 0 || index >= this.mem.length) {
            throw Error(`Address out of range! index: ${index}`);
        }
        return index;
    }

    get(addr: t8): t5;
    get(page: t3, offset: t5): t5;

    get(addr_page: number, _offset?: number): t5 {
        let addr = addr_page;
        if (_offset !== undefined) {
            addr = addr_page * 243 + _offset;
        }
        const index = this.t8ToIndex(addr);
        return this.mem[index];
    }

    set(addr: t8, value: t5): void;
    set(page: t3, offset: t5, value: t5): void;

    set(addr_page: number, value_offset: number, _value?: number): void {
        let addr = addr_page;
        let value = value_offset
        if (_value !== undefined) {
            addr = addr_page * 243 + value_offset;
            value = _value;
        }
        const index = this.t8ToIndex(addr);
        this.mem[index] = value;
    }
}

// function btCharToReg(c: string): string {
//     return c === "1" ? "A" :
//         c === "0" ? "B" :
//             "C";
// }

type ALUResult = {
    res: t5,
    carry: t1,
    sign: t1,
};

const alu = {
    _sign(x: number): t1 {
        if (x > 0) return 1;
        else if (x == 0) return 0;
        else return -1;
    },

    add(a: t5, b: t5, c: t1): ALUResult {
        const sign = this._sign(a + b + c);
        const [carry, res] = balancedDiv(a + b + c, 243); // -121 ~ 121に制限
        return { res, carry, sign };
    },

    sub(a: t5, b: t5, c: t1): ALUResult {
        const sign = this._sign(a - b + c);
        const [carry, res] = balancedDiv(a - b + c, 243);
        return { res, carry, sign };
    },

    and(a: t5, b: t5): ALUResult {
        const sa = BT.intToStr(a, 5);
        const sb = BT.intToStr(b, 5);
        let s = "";
        for (let i = 0; i < 5; i++) {
            if (sa[i] === "#" || sb[i] === "#") {
                s += "#";
            }
            else if (sa[i] === "0" || sb[i] === "0") {
                s += "0";
            }
            else {
                s += "1";
            }
        }
        const res = BT.strToInt(s);
        const carry = 0;
        const sign = this._sign(res);
        return { res, carry, sign };
    },

    or(a: t5, b: t5): ALUResult {
        const sa = BT.intToStr(a, 5);
        const sb = BT.intToStr(b, 5);
        let s = "";
        for (let i = 0; i < 5; i++) {
            if (sa[i] === "1" || sb[i] === "1") {
                s += "1";
            }
            else if (sa[i] === "0" || sb[i] === "0") {
                s += "0";
            }
            else {
                s += "#";
            }
        }
        const res = BT.strToInt(s);
        const carry = 0;
        const sign = this._sign(res);
        return { res, carry, sign };
    },

    not(a: t5): ALUResult {
        const res = -a;
        const carry = 0;
        const sign = this._sign(res);
        return { res, carry, sign };
    },

    mask(a: t5, b: t5): ALUResult {
        const sa = BT.intToStr(a, 5);
        const sb = BT.intToStr(b, 5);
        let s = "";
        for (let i = 0; i < 5; i++) {
            if (sb[i] === "1") {
                s += sa[i];
            }
            else if (sb[i] === "0") {
                s += "0";
            }
            else {
                s += "#";
            }
        }
        const res = BT.strToInt(s);
        const carry = 0;
        const sign = this._sign(res);
        return { res, carry, sign };
    },

    shl(a: t5, sh: t2): ALUResult {
        while (sh != 0) {
            if (sh > 0) {
                a *= 3;
                sh -= 1;
            }
            else {
                a = Math.round(a / 3);
                sh += 1;
            }
        }
        const [_, res] = balancedDiv(a, 243);
        const carry = 0;
        const sign = this._sign(res);
        return { res, carry, sign };
    }
}

function decode(inst: string): [string, OpInfo] {
    for (const [op, info] of Object.entries(isa)) {
        const re = new RegExp(info.opcode);
        if (re.test(inst)) {
            return [op, info];
        }
    }
    throw new Error(`Invalid opcode: ${inst}`);
}

export class Core {
    state: State;
    memory: Memory;

    output: (ch: t2, v: t5) => void;
    input: (ch: t2) => t5;

    constructor(program: string, output: (ch: t2, v: t5) => void, input: (ch: t2) => t5) {
        this.state = {
            pc: -3280,
            sp: 3280,
            dp: 0,
            a: 0,
            b: 0,
            c: 0,
            sign: 0,
            carry: 0,
        };
        this.memory = new Memory();
        this.output = output;
        this.input = input;
    }

    getReg(r: t1): t5;
    getReg(r: string): t5;
    getReg(r: t1 | string): t5 {
        if (typeof r === "number") {
            return match(r)
                .with(1, () => this.state.a)
                .with(0, () => this.state.b)
                .with(-1, () => this.state.c)
                .otherwise(tritOutOfRange);
        } else {
            return match(r)
                .with("1", () => this.state.a)
                .with("0", () => this.state.b)
                .with("#", () => this.state.c)
                .otherwise(invalidBTChar);
        }
    }

    setReg(r: t1, v: t5): void;
    setReg(r: string, v: t5): void;
    setReg(r: t1 | string, v: t5): void {
        if (typeof r === "number") {
            match(r)
                .with(1, () => this.state.a = v)
                .with(0, () => this.state.b = v)
                .with(-1, () => this.state.c = v)
                .otherwise(tritOutOfRange);
        } else {
            match(r)
                .with("1", () => this.state.a = v)
                .with("0", () => this.state.b = v)
                .with("#", () => this.state.c = v)
                .otherwise(invalidBTChar);
        }
    }

    snap(): State {
        return this.state;
    }

    step() {
        const inst = BT.intToStr(this.memory.get(this.state.pc), 5);
        const [op, opInfo] = decode(inst);
        match(opInfo.argType)
            .with("A", () => {
                type ADecode = [t5, number, (() => void) | undefined, (v: t5) => void];
                const [src, words, postEffect, storeFunc]: ADecode = match(inst[3]).returnType<ADecode>()
                    .with("1", () => [BT.strToInt(inst[4]), 1, undefined, (v: t5) => invlaidValue()])
                    .with("0", () => [this.getReg(inst[4]), 1, undefined, (v: t5) => this.setReg(inst[4], v)])
                    .with("#", () => {
                        const inst2Val = this.memory.get(this.state.pc + 1);
                        const inst2 = BT.intToStr(inst2Val);
                        return match(inst[4]).returnType<ADecode>()
                            .with("1", () => [inst2Val, 2, undefined, (v: t5) => invlaidValue()])
                            .with("0", () => [this.memory.get(this.state.dp, inst2Val), 2, undefined, (v: t5) => this.memory.set(this.state.dp, inst2Val, v)])
                            .with("#", () => {
                                return match(inst2[0]).returnType<ADecode>()
                                    .with("1", () => {
                                        const spOffset = BT.strToInt(inst2.slice(1, 5));
                                        const addr = this.state.sp + spOffset;
                                        return [this.memory.get(addr), 2, undefined, (v: t5) => this.memory.set(addr, v)];
                                    })
                                    .with("0", () => {
                                        const reg = inst2[1];
                                        const incr = BT.strToInt(inst2[2]);
                                        const regValue = this.getReg(reg);
                                        const postEffect = () => {
                                            this.setReg(reg, regValue + incr);
                                        };
                                        return [this.memory.get(this.state.dp, regValue), 2, postEffect, (v: t5) => this.memory.set(this.state.dp, regValue, v)];
                                    })
                                    .with("#", () => {
                                        const page = BT.strToInt(inst2.slice(2, 5));
                                        const offset = this.memory.get(this.state.pc + 2);
                                        return [this.memory.get(page, offset), 3, undefined, (v: t5) => this.memory.set(page, offset, v)];
                                    })
                                    .otherwise(invalidBTChar);
                            })
                            .otherwise(invalidBTChar);
                    })
                    .otherwise(invalidBTChar);

                const AVal = this.getReg(1);
                if (op == "ST") {
                    storeFunc(AVal);
                }
                else if (op == "CMP") {
                    const res = alu.sub(AVal, src, 0);
                    this.state.sign = res.sign;
                }
                else {
                    const { res, carry, sign }: ALUResult = match(op)
                        .with("LD", () => ({ res: src, carry: 0, sign: 0 }))
                        .with("AND", () => alu.and(AVal, src))
                        .with("MSK", () => alu.mask(AVal, src))
                        .with("OR", () => alu.or(AVal, src))
                        .with("ADD", () => alu.add(AVal, src, 0))
                        .with("ADC", () => alu.add(AVal, src, this.state.carry))
                        .with("SUB", () => alu.sub(AVal, src, 0))
                        .with("SBC", () => alu.sub(AVal, src, this.state.carry))
                        .otherwise(invlaidValue);
                    this.setReg(1, res);
                    if (opInfo.carryUpdate) {
                        this.state.carry = carry;
                    }
                    if (opInfo.signUpdate) {
                        this.state.sign = sign;
                    }
                }

                if (postEffect !== undefined) {
                    postEffect();
                }
            })

        // match(op)
        //     // OP2, OP2I命令
        //     .with(P.string.regex(/^(1[10#]|00)[10].[10#]$/), () => {
        //         const a = this.reg.a;
        //         const immFlag = op[0] == "0";
        //         let ri: t5;
        //         if (immFlag) {
        //             const imm = getByT5(this.memory.inst, this.pc + 1);
        //             ri = BT.strToInt(imm);
        //         }
        //         else {
        //             ri = this.getReg(op[1] as btChar);
        //         }

        //         // タプル化する関数
        //         const t: (s: string, t: string, v: number) => [string, string, number]
        //             = (s, t, v) => [s, t, v]

        //         let [opname, opsym, v] = match(op.substring(2, 4))
        //             .with("11", () => t("AND", "&", ALU.and(a, ri)))
        //             .with("1#", () => t("OR", "|", ALU.or(a, ri)))
        //             .with("01", () => t("ADD", "+", ALU.add(a, ri)))
        //             .with("00", () => t("MOV", "", ri))
        //             .with("0#", () => t("SUB", "-", ALU.sub(a, ri)))
        //             .otherwise(() => t("undefined", "", 0));

        //         if (opname === "undefined") {
        //             throw Error(`Invalid opcode ${op}`);
        //         }

        //         this.setReg(op[4] as btChar, v);
        //         this.sign = v > 0 ? "1" : v == 0 ? "0" : "#";
        //         if (immFlag) {
        //             this.pc += 2;
        //         }
        //         else {
        //             this.pc += 1;
        //         }

        //         // info
        //         const destReg = btCharToReg(op[4]);
        //         const srcReg = btCharToReg(op[1]);
        //         if (opname == "MOV") {
        //             if (immFlag) {
        //                 res.opname = "MOVI";
        //                 res.description = `${destReg} = ${ri}`;
        //             }
        //             else {
        //                 res.opname = "MOV";
        //                 res.description = `${destReg} = ${srcReg}`;
        //             }
        //         }
        //         else {
        //             if (immFlag) {
        //                 res.opname = opname + "I";
        //                 res.description = `${destReg} = A ${opsym} ${ri}`;
        //             }
        //             else {
        //                 res.opname = opname;
        //                 res.description = `${destReg} = A ${opsym} ${srcReg}`;
        //             }
        //         }
        //     })

        //     // LD, LDI
        //     .with(P.string.regex(/^(1[10#]|00)#1[10#]$/), () => {
        //         const immFlag = op[0] == "0";
        //         let ri: t5;
        //         if (immFlag) {
        //             const imm = getByT5(this.memory.inst, this.pc + 1);
        //             ri = BT.strToInt(imm);
        //         }
        //         else {
        //             ri = this.getReg(op[1] as btChar);
        //         }

        //         let v: t5;
        //         // address 121 は MMIO
        //         if (ri == 121) {
        //             v = this.input();
        //         }
        //         else {
        //             v = getByT5(this.memory.heap, ri);
        //         }

        //         this.setReg(op[4] as btChar, v);
        //         if (immFlag) {
        //             this.pc += 2;
        //         }
        //         else {
        //             this.pc += 1;
        //         }

        //         // info
        //         const destReg = btCharToReg(op[4]);
        //         const srcReg = btCharToReg(op[1]);
        //         if (immFlag) {
        //             res.opname = "LDI";
        //             res.description = `${destReg} = mem[${ri}]`;
        //         }
        //         else {
        //             res.opname = "LD";
        //             res.description = `${destReg} = mem[${srcReg}]`;
        //         }
        //     })

        //     // CMP, CMPI
        //     .with(P.string.regex(/^(1[10#]|00)#0.$/), () => {
        //         const immFlag = op[0] == "0";
        //         const a = this.reg.a;
        //         let ri: t5;
        //         if (immFlag) {
        //             const imm = getByT5(this.memory.inst, this.pc + 1);
        //             ri = BT.strToInt(imm);
        //         }
        //         else {
        //             ri = this.getReg(op[1] as btChar);
        //         }
        //         const v = ALU.sub(a, ri);    // TODO: オーバーフローのことを考えて実機の実装変えなきゃ

        //         this.sign = v > 0 ? "1" : v == 0 ? "0" : "#";
        //         if (immFlag) {
        //             this.pc += 2;
        //         }
        //         else {
        //             this.pc += 1;
        //         }

        //         // info
        //         const srcReg = btCharToReg(op[1]);
        //         if (immFlag) {
        //             res.opname = "CMPI";
        //             res.description = `A - ${ri}`;
        //         }
        //         else {
        //             res.opname = "CMP";
        //             res.description = `A - ${srcReg}`;
        //         }
        //     })

        //     // ST, STI
        //     .with(P.string.regex(/^(1[10#]|00)##.$/), () => {
        //         const immFlag = op[0] == "0";
        //         const a = this.reg.a;
        //         let ri: t5;
        //         if (immFlag) {
        //             const imm = getByT5(this.memory.inst, this.pc + 1);
        //             ri = BT.strToInt(imm);
        //         }
        //         else {
        //             ri = this.getReg(op[1] as btChar);
        //         }

        //         // address 121 は MMIO
        //         if (ri == 121) {
        //             this.output(a);
        //         }
        //         else {
        //             setByT5(this.memory.heap, ri, a);
        //         }

        //         if (immFlag) {
        //             this.pc += 2;
        //         }
        //         else {
        //             this.pc += 1;
        //         }

        //         // info
        //         const srcReg = btCharToReg(op[1]);
        //         if (immFlag) {
        //             res.opname = "STI";
        //             res.description = `mem[${ri}] = A`;
        //         }
        //         else {
        //             res.opname = "ST";
        //             res.description = `mem[${srcReg}] = A`;
        //         }
        //     })

        //     // OP1命令
        //     .with(P.string.regex(/^01[10#].[10#]$/), () => {
        //         const a = this.reg.a;

        //         // タプル化する関数
        //         const t: (s: string, v: number) => [string, number]
        //             = (s, v) => [s, v];
        //         const [opname, v] = match(op[2] as btChar)
        //             .with("1", () => t("SL", ALU.sl(a)))
        //             .with("0", () => t("NOT", ALU.not(a)))
        //             .with("#", () => t("SR", ALU.sr(a)))
        //             .exhaustive();

        //         this.setReg(op[4] as btChar, v);
        //         this.sign = v > 0 ? "1" : v == 0 ? "0" : "#";
        //         this.pc += 1;

        //         // info
        //         const destReg = btCharToReg(op[4]);
        //         res.opname = opname;
        //         if (opname == "SL") {
        //             res.description = `${destReg} = A << 1`;
        //         }
        //         else if (opname == "NOT") {
        //             res.description = `${destReg} = ~A`;
        //         }
        //         else {
        //             res.description = `${destReg} = A >> 1`;
        //         }
        //     })

        //     // PUSH
        //     .with(P.string.regex(/^0#1..$/), () => {
        //         setByT5(this.memory.stack, this.sp, this.reg.a);
        //         this.sp += 1;

        //         this.pc += 1;

        //         // info
        //         res.opname = "PUSH";
        //         res.description = "PUSH(A)";
        //     })

        //     // POP
        //     .with(P.string.regex(/^0##.[10#]$/), () => {
        //         this.sp -= 1;
        //         const v = getByT5(this.memory.stack, this.sp);

        //         this.setReg(op[4] as btChar, v);
        //         this.pc += 1;

        //         // info
        //         res.opname = "POP";
        //         const destReg = btCharToReg(op[4]);
        //         res.description = `${destReg} = POP()`;
        //     })

        //     // J
        //     .with(P.string.regex(/^#.11.$/), () => {
        //         const imm = getByT5(this.memory.inst, this.pc + 1);
        //         const imm_n = BT.strToInt(imm);
        //         this.pc = imm_n;

        //         // info
        //         res.opname = "J";
        //         res.description = `PC = ${imm_n}`;
        //     })

        //     // JC
        //     .with(P.string.regex(/^#[10#]#1.$/), () => {
        //         const imm = getByT5(this.memory.inst, this.pc + 1);
        //         const imm_n = BT.strToInt(imm);

        //         if (this.sign === op[1]) {  // 条件成立
        //             this.pc = imm_n;
        //         }
        //         else {
        //             this.pc += 2;
        //         }

        //         // info
        //         res.opname = (op[1] === "1") ? "JP" :
        //             (op[1] === "0") ? "JZ" : "JN";
        //         res.description = `if (sign == ${op[1]}) PC = ${imm_n}`;
        //     })

        //     // Call
        //     .with(P.string.regex(/^#.10.$/), () => {
        //         const imm = getByT5(this.memory.inst, this.pc + 1);
        //         const imm_n = BT.strToInt(imm);
        //         setByT5(this.memory.stack, this.sp, this.pc + 2);
        //         this.sp += 1;

        //         this.pc = imm_n;

        //         // info
        //         res.opname = "CALL";
        //         res.description = `PUSH(PC+2); PC = ${imm_n}`;
        //     })

        //     // Ret
        //     .with(P.string.regex(/^#.#0.$/), () => {
        //         this.sp -= 1;
        //         const v = getByT5(this.memory.stack, this.sp);

        //         this.pc = v;

        //         // info
        //         res.opname = "RET";
        //         res.description = `PC = POP()`;
        //     })

        //     // Halt
        //     .with(P.string.regex(/^#####$/), () => {
        //         res.opname = "HALT";
        //         res.description = "HALT";
        //     })

        //     .otherwise(() => {
        //         throw Error(`Invalid opcode ${op}`);
        //     });

        // res.snap = this.snap();
        // return res;
    }
}

