import { readFileSync } from "node:fs";
import { Assembler } from "../../core/assembler";

const programPath = process.argv[2] ?? "samples/2nd_asm_tset.s";
const program = readFileSync(programPath, "utf-8");
const assembler = new Assembler(program);

assembler.parse();

// console.dir(assembler.insts, { depth: null, maxArrayLength: null });
console.dir(assembler.labels, { depth: null, maxArrayLength: null });
