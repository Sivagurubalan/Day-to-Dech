declare module 'node:sqlite' {
  export interface SQLInputValueMap {
    [key: string]: string | number | bigint | Uint8Array | null;
  }

  export type SQLInputValue = string | number | bigint | Uint8Array | null;

  export interface RunResult {
    changes: number | bigint;
    lastInsertRowid: number | bigint;
  }

  export class StatementSync {
    get(...params: SQLInputValue[]): Record<string, unknown> | undefined;
    all(...params: SQLInputValue[]): Array<Record<string, unknown>>;
    run(...params: SQLInputValue[]): RunResult;
  }

  export class DatabaseSync {
    constructor(location: string, options?: {open?: boolean; readOnly?: boolean});
    exec(sql: string): void;
    prepare(sql: string): StatementSync;
    close(): void;
  }
}
