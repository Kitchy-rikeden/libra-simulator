import { isInteger } from "lodash";

export class BalancedTernary {
    static strToInt(s: string): number {
        // 先頭の0を取り除く
        while (s.length >= 2 && s[0] === "0") {
            s = s.slice(1);
        }

        let n: number;
        if (s[0] === "0") {
            return 0;
        } else if (s[0] === "1") {
            n = 1;
        } else if (s[0] === "#") {
            n = -1;
        } else {
            throw new Error("Invalid character in input string");
        }

        s = s.slice(1);
        while (s.length > 0) {
            n *= 3;
            if (s[0] === "0") {
                n += 0;
            } else if (s[0] === "1") {
                n += 1;
            } else if (s[0] === "#") {
                n += -1;
            } else {
                throw new Error("Invalid character in input string");
            }

            s = s.slice(1);
        }

        return n;
    }

    static intToStr(n: number, digits?: number): string {
        if (isNaN(n)) {
            return "NaN"
        }
        let base = 1;

        while (true) {
            const [m, _] = balancedDiv(n, base * 3);
            if (m === 0) {
                break;
            }
            base *= 3;
        }

        let res = "";
        while (base >= 1) {
            const [m, r] = balancedDiv(n, base);
            if (m === -1) {
                res += "#";
            } else {
                res += String(m);
            }

            n = r;
            base = Math.floor(base / 3);
        }

        return digits === undefined ? res : res.padStart(digits, "0");
    }

    static digits(x: number): number {
        let digits = 1;
        let max = 1;
        while (true) {
            if (-max <= x && x <= max) {
                return digits;
            }
            digits += 1;
            max = max * 3 + 1;
        }
    }
}

export function balancedDiv(a: number, b: number): [number, number] {
    /**
     * ret -> [m, r]
     * a = b * m + r
     * -b//2 <= r <= b//2 (bが偶数の時は下は<)
     */
    let sign = 1;
    if (a < 0) {
        sign = -1;
        a *= -1;
    }
    let m = Math.floor(a / b);
    let r = a % b;
    if (r > Math.floor(b / 2)) {
        r -= b;
        m += 1;
    }
    return [m * sign, r * sign];
}