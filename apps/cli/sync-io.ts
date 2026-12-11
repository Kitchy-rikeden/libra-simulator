import { closeSync, openSync, readSync, writeSync } from "node:fs";

/** ASCII input. Omit the path to read from stdin. */
export class Reader {
    path: string | undefined;
    fd: number;
    buffer: Buffer<ArrayBuffer>;
    eof = false;
    closed = false;
    line = 0;

    constructor(path: string | undefined) {
        this.path = path;
        this.fd = path === undefined ? 0 : openSync(path, "r");
        this.buffer = Buffer.alloc(1);
    }

    readChar(): string | null {
        if (this.closed) throw new Error("Reader is closed");
        if (this.eof) return null;

        if (readSync(this.fd, this.buffer, 0, 1, null) === 0) {
            this.eof = true;
            return null;
        }
        if (this.buffer[0] > 0x7f) {
            throw new Error("Input contains a non-ASCII byte");
        }
        return String.fromCharCode(this.buffer[0]);
    }

    /** Strip LF/CRLF. An empty line is ""; EOF is null. */
    readLine(): string | null {
        this.line += 1;
        let res = "";
        while (true) {
            const char = this.readChar();
            if (char === null) return res === "" ? null : res;
            if (char === "\n") {
                return res.endsWith("\r") ? res.slice(0, -1) : res;
            }
            res += char;
        }
    }

    close(): void {
        if (this.closed) return;
        if (this.path !== undefined) closeSync(this.fd);
        this.closed = true;
    }
}

/** ASCII output. A file is truncated on open; omit the path for stdout. */
export class Writer {
    path: string | undefined;
    fd: number;
    closed = false;

    constructor(path: string | undefined) {
        this.path = path;
        this.fd = path === undefined ? 1 : openSync(path, "w");
    }

    write(text: string): void {
        if (this.closed) throw new Error("Writer is closed");
        if (/[^\x00-\x7f]/.test(text)) {
            throw new Error("Output contains a non-ASCII character");
        }
        const buffer = Buffer.from(text, "ascii");
        let offset = 0;
        while (offset < buffer.length) {
            const written = writeSync(this.fd, buffer, offset, buffer.length - offset, null);
            if (written === 0) throw new Error("Write made no progress");
            offset += written;
        }
    }

    writeLine(line: string): void {
        this.write(line + "\n");
    }

    close(): void {
        if (this.closed) return;
        if (this.path !== undefined) closeSync(this.fd);
        this.closed = true;
    }
}
