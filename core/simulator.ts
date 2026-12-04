import { match } from "ts-pattern";
import { balancedDiv, BalancedTernary as BT } from "./balanced_ternary";
import { OpInfo, isa } from "./isa";

export type t1 = number;
export type t2 = number;
export type t3 = number;
export type t4 = number;
export type t5 = number;
export type t8 = number;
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

type ALUResult = {
    res: t5,
    carry: t1,
    sign: t1,
};

const alu = {
    sign(x: number): t1 {
        if (x > 0) return 1;
        else if (x == 0) return 0;
        else return -1;
    },

    add(a: t5, b: t5, c: t1): ALUResult {
        const sign = this.sign(a + b + c);
        const [carry, res] = balancedDiv(a + b + c, 243); // -121 ~ 121に制限
        return { res, carry, sign };
    },

    sub(a: t5, b: t5, c: t1): ALUResult {
        const sign = this.sign(a - b + c);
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
        const sign = this.sign(res);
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
        const sign = this.sign(res);
        return { res, carry, sign };
    },

    not(a: t5): ALUResult {
        const res = -a;
        const carry = 0;
        const sign = this.sign(res);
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
        const sign = this.sign(res);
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
        const sign = this.sign(res);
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
                if (op === "ST") {
                    storeFunc(AVal);
                }
                else if (op === "CMP") {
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

                this.state.pc += words;
            })
            .with("R", () => {
                const pcAfterFetch = this.state.pc + 1;
                this.state.pc = pcAfterFetch;

                const reg = inst[4];
                const incr = match(op)
                    .with("INC", () => 1)
                    .with("DEC", () => -1)
                    .otherwise(invlaidValue);
                const [_, value] = balancedDiv(this.getReg(reg) + incr, 243);

                this.setReg(reg, value);
                if (opInfo.signUpdate) {
                    this.state.sign = alu.sign(value);
                }
            })
            .with("J", () => {
                const imm1 = this.memory.get(this.state.pc + 1);
                const imm1_bt = BT.intToStr(imm1, 5);

                const [imm, words] = match(imm1_bt[0])
                    .with("0", () => [imm1, 2])
                    .with("#", () => {
                        const imm2 = this.memory.get(this.state.pc + 2);
                        const imm = BT.strToInt(imm1_bt.slice(2)) * 243 + imm2;
                        return [imm, 3];
                    })
                    .otherwise(invlaidValue);
                const pcAfterFetch = this.state.pc + words;
                this.state.pc = pcAfterFetch;

                const cond = match(op)
                    .with("JMP", () => true)
                    .with("BP", () => this.state.sign === 1)
                    .with("BZ", () => this.state.sign === 0)
                    .with("BN", () => this.state.sign === -1)
                    .otherwise(invlaidValue);

                if (cond && words === 2) {
                    this.state.pc = pcAfterFetch + imm;
                }
                else if (cond && words == 3) {
                    this.state.pc = imm;
                }
            })
            .with("I2", () => {
                const imm: t2 = BT.strToInt(inst.slice(3, 5));
                const pcAfterFetch = this.state.pc + 1;
                this.state.pc = pcAfterFetch;

                if (op === "JS") {
                    const pcAfterFetch = this.state.pc + 1;
                    this.state.pc = pcAfterFetch + imm;
                } else {
                    match(op)
                        .with("LDZ", () => {
                            const v = this.memory.get(0, imm);
                            this.setReg(1, v);
                        })
                        .with("LDS", () => {
                            const addr = this.state.sp + imm;
                            const v = this.memory.get(addr);
                            this.setReg(1, v);
                        })
                        .with("IN", () => {
                            const v = this.input(imm);
                            this.setReg(1, v);
                        })
                        .with("SHL", () => {
                            const { res, sign } = alu.shl(this.getReg(1), imm);
                            if (opInfo.signUpdate) {
                                this.state.sign = sign;
                            }
                            this.setReg(1, res);
                        })
                        .with("STZ", () => {
                            this.memory.set(0, imm, this.getReg(1));
                        })
                        .with("STS", () => {
                            const addr = this.state.sp + imm;
                            this.memory.set(addr, this.getReg(1));
                        })
                        .with("OUT", () => {
                            this.output(imm, this.getReg(1));
                        })
                        .otherwise(invlaidValue);
                }
            })
            .with("I3", () => {
                const imm: t3 = BT.strToInt(inst.slice(2, 5));
                const pcAfterFetch = this.state.pc + 1;
                this.state.pc = pcAfterFetch;
                match(op)
                    .with("BNZ", () => {
                        if (this.state.sign !== 0) {
                            this.state.pc = pcAfterFetch + imm;
                        }
                    })
                    .otherwise(invlaidValue);
            })
            .with("I5", () => {
                const imm: t5 = this.memory.get(this.state.pc + 1);
                const pcAfterFetch = this.state.pc + 2;
                this.state.pc = pcAfterFetch;
                match(op)
                    .with("LDP", () => {
                        const [_, page] = balancedDiv(imm, 27);
                        this.state.dp = page;
                    })
                    .with("CAL", () => {
                        const [pc_h, pc_l] = balancedDiv(pcAfterFetch, 243);
                        const sp = this.state.sp;

                        this.memory.set(sp - 1, pc_l);
                        this.memory.set(sp - 2, pc_h);
                        this.state.sp -= 2;
                        this.state.pc = pcAfterFetch + imm;
                    })
                    .with("ADDSP", () => {
                        this.state.sp += imm;
                    })
                    .otherwise(invlaidValue);
            })
            .with("I8", () => {
                const imm3: t3 = BT.strToInt(inst.slice(2, 5));
                const imm5: t5 = this.memory.get(this.state.pc + 1);
                const pcAfterFetch = this.state.pc + 2;
                this.state.pc = pcAfterFetch;

                match(op)
                    .with("CALD", () => {
                        const [pc_h, pc_l] = balancedDiv(pcAfterFetch, 243);
                        const sp = this.state.sp;

                        this.memory.set(sp - 1, pc_l);
                        this.memory.set(sp - 2, pc_h);
                        this.state.sp -= 2;
                        this.state.pc = imm3 * 243 + imm5;
                    })
                    .otherwise(invlaidValue);
            })
            .with("N", () => {
                const pcAfterFetch = this.state.pc + 1;
                this.state.pc = pcAfterFetch;

                match(op)
                    .with("GETDP", () => {
                        this.setReg(1, this.state.dp);
                    })
                    .with("GETC", () => {
                        this.setReg(1, this.state.carry);
                    })
                    .with("GETS", () => {
                        this.setReg(1, this.state.sign);
                    })
                    .with("EI", () => { })  // interrupt not supported
                    .with("INT", () => { }) // interrupt not supported
                    .with("DI", () => { })  // interrupt not supported
                    .with("SETDP", () => {
                        const [_, dp] = balancedDiv(this.getReg(1), 27);
                        this.state.dp = dp;
                    })
                    .with("SETC", () => {
                        const [_, c] = balancedDiv(this.getReg(1), 3);
                        this.state.carry = c;
                    })
                    .with("SETS", () => {
                        const [_, s] = balancedDiv(this.getReg(1), 3);
                        this.state.carry = s;
                    })
                    .with("WFI", () => { })  // interrupt not supported
                    .with("NOT", () => {
                        const { res, sign } = alu.not(this.getReg(1));
                        this.setReg(1, res);
                        if (opInfo.signUpdate) {
                            this.state.sign = sign;
                        }
                    })
                    .with("RET", () => {
                        const sp = this.state.sp;
                        const [_, page] = balancedDiv(this.memory.get(sp), 27);
                        const offset = this.memory.get(sp + 1);

                        this.state.sp += 2;
                        this.state.pc = page * 243 + offset;
                    })
                    .with("IRET", () => {
                        const sp = this.state.sp;
                        const [c_s, page] = balancedDiv(this.memory.get(sp), 27);
                        const [carry, sign] = balancedDiv(c_s, 3);
                        const offset = this.memory.get(sp + 1);

                        this.state.sp += 2;
                        this.state.pc = page * 243 + offset;
                        this.state.carry = carry;
                        this.state.sign = sign;
                    })
                    .otherwise(invlaidValue);
            })
            .exhaustive();
    }
}

