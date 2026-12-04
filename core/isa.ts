export type ArgType = "A" | "R" | "J" | "I2" | "I3" | "I5" | "I8" | "N";
export type OpInfo = {
    argType: ArgType
    opcode: string
    carryUpdate: boolean
    signUpdate: boolean
};
type Isa = {
    [key: string]: OpInfo
};

export const isa: Isa = {
    LD: {
        argType: "A",
        opcode: "111..",
        carryUpdate: false,
        signUpdate: false,
    },
    LDZ: {
        argType: "I2",
        opcode: "110..",
        carryUpdate: false,
        signUpdate: false,
    },
    LDS: {
        argType: "I2",
        opcode: "11#..",
        carryUpdate: false,
        signUpdate: false,
    },
    GETDP: {
        argType: "N",
        opcode: "10111",
        carryUpdate: false,
        signUpdate: false,
    },
    GETC: {
        argType: "N",
        opcode: "10110",
        carryUpdate: false,
        signUpdate: false,
    },
    GETS: {
        argType: "N",
        opcode: "1011#",
        carryUpdate: false,
        signUpdate: false,
    },
    INC: {
        argType: "R",
        opcode: "1010.",
        carryUpdate: false,
        signUpdate: true,
    },
    EI: {
        argType: "N",
        opcode: "101#1",
        carryUpdate: false,
        signUpdate: false,
    },
    INT: {
        argType: "N",
        opcode: "101#0",
        carryUpdate: false,
        signUpdate: false,
    },
    DI: {
        argType: "N",
        opcode: "101##",
        carryUpdate: false,
        signUpdate: false,
    },
    IN: {
        argType: "I2",
        opcode: "100..",
        carryUpdate: false,
        signUpdate: false,
    },
    JS: {
        argType: "I2",
        opcode: "10#..",
        carryUpdate: false,
        signUpdate: false,
    },
    CALD: {
        argType: "I8",
        opcode: "1#...",
        carryUpdate: false,
        signUpdate: false,
    },
    AND: {
        argType: "A",
        opcode: "011..",
        carryUpdate: false,
        signUpdate: false,
    },
    MSK: {
        argType: "A",
        opcode: "010..",
        carryUpdate: false,
        signUpdate: true,
    },
    OR: {
        argType: "A",
        opcode: "01#..",
        carryUpdate: false,
        signUpdate: true,
    },
    ADD: {
        argType: "A",
        opcode: "001..",
        carryUpdate: true,
        signUpdate: true,
    },
    SHL: {
        argType: "I2",
        opcode: "000..",
        carryUpdate: false,
        signUpdate: true,
    },
    ADC: {
        argType: "A",
        opcode: "00#..",
        carryUpdate: true,
        signUpdate: true,
    },
    SUB: {
        argType: "A",
        opcode: "0#1..",
        carryUpdate: true,
        signUpdate: true,
    },
    CMP: {
        argType: "A",
        opcode: "0#0..",
        carryUpdate: false,
        signUpdate: true,
    },
    SBC: {
        argType: "A",
        opcode: "0##..",
        carryUpdate: true,
        signUpdate: true,
    },
    ST: {
        argType: "A",
        opcode: "#11..",
        carryUpdate: false,
        signUpdate: false,
    },
    STZ: {
        argType: "I2",
        opcode: "#10..",
        carryUpdate: false,
        signUpdate: false,
    },
    STS: {
        argType: "I2",
        opcode: "#1#..",
        carryUpdate: false,
        signUpdate: false,
    },
    SETDP: {
        argType: "N",
        opcode: "#0111",
        carryUpdate: false,
        signUpdate: false,
    },
    SETC: {
        argType: "N",
        opcode: "#0110",
        carryUpdate: false,
        signUpdate: false,
    },
    SETS: {
        argType: "N",
        opcode: "#011#",
        carryUpdate: false,
        signUpdate: false,
    },
    DEC: {
        argType: "R",
        opcode: "#010.",
        carryUpdate: false,
        signUpdate: true,
    },
    LDP: {
        argType: "I5",
        opcode: "#01#1",
        carryUpdate: false,
        signUpdate: false,
    },
    WFI: {
        argType: "N",
        opcode: "#01#0",
        carryUpdate: false,
        signUpdate: false,
    },
    OUT: {
        argType: "I2",
        opcode: "#00..",
        carryUpdate: false,
        signUpdate: false,
    },
    NOT: {
        argType: "N",
        opcode: "#0#11",
        carryUpdate: false,
        signUpdate: true,
    },
    CAL: {
        argType: "I5",
        opcode: "#0#10",
        carryUpdate: false,
        signUpdate: false,
    },
    JMP: {
        argType: "J",
        opcode: "#0#1#",
        carryUpdate: false,
        signUpdate: false,
    },
    ADDSP: {
        argType: "I5",
        opcode: "#0#01",
        carryUpdate: false,
        signUpdate: false,
    },
    RET: {
        argType: "N",
        opcode: "#0#00",
        carryUpdate: false,
        signUpdate: false,
    },
    IRET: {
        argType: "N",
        opcode: "#0#0#",
        carryUpdate: true,
        signUpdate: true,
    },
    BP: {
        argType: "J",
        opcode: "#0##1",
        carryUpdate: false,
        signUpdate: false,
    },
    BZ: {
        argType: "J",
        opcode: "#0##0",
        carryUpdate: false,
        signUpdate: false,
    },
    BN: {
        argType: "J",
        opcode: "#0###",
        carryUpdate: false,
        signUpdate: false,
    },
    BNZ: {
        argType: "I3",
        opcode: "##...",
        carryUpdate: false,
        signUpdate: false,
    },
} as const;

export type PseudoOp = "J" | "CALL";
