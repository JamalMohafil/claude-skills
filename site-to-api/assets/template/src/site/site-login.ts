import { ServiceUnavailableException } from '@nestjs/common';
import { readFile, writeFile } from 'node:fs/promises';
import { setTimeout as sleep } from 'node:timers/promises';
import { parseTotpSecret, totp, TOTP_PERIOD_MS } from './totp.js';

export interface SiteAccount {
  user: string;
  password: string;
  totpSecret: string;
  /** Remembers the last code used, so a restart does not send the same one again. */
  codeFile: string;
}

/** What all logins of the one site account share: one sign-in at a time, one use per code, one stop for all. */
export class SiteLogin {
  /** Set after a failed sign-in: more attempts could lock the account, so every session waits for a person. */
  halted?: { state: 'blocked' | 'code_required'; detail: string };
  private readonly totpSecret?: Buffer;
  private lastStep?: number;
  private queue: Promise<unknown> = Promise.resolve();

  constructor(private readonly account: SiteAccount) {
    if (account.totpSecret) this.totpSecret = parseTotpSecret(account.totpSecret);
  }

  get automatic() {
    return Boolean(this.totpSecret);
  }

  get credentials() {
    return { user: this.account.user, password: this.account.password };
  }

  /** Runs one sign-in after another; refuses while a person is needed. */
  signIn(task: () => Promise<void>): Promise<void> {
    const run = this.queue.then(() => {
      if (this.halted) throw new ServiceUnavailableException(this.halted.detail);
      return task();
    });
    this.queue = run.catch(() => undefined);
    return run;
  }

  halt(state: 'blocked' | 'code_required', detail: string): never {
    this.halted = { state, detail };
    throw new ServiceUnavailableException(detail);
  }

  /** A code works once, so wait for the next one if the current was already used. */
  async nextCode(): Promise<string | undefined> {
    if (!this.totpSecret) return undefined;
    this.lastStep ??= Number(await readFile(this.account.codeFile, 'utf8').catch(() => 0)) || 0;
    let step = Math.floor(Date.now() / TOTP_PERIOD_MS);
    if (step <= this.lastStep) {
      step = this.lastStep + 1;
      await sleep(step * TOTP_PERIOD_MS - Date.now() + 500);
    }
    this.lastStep = step;
    await writeFile(this.account.codeFile, String(step), { mode: 0o600 });
    return totp(this.totpSecret, step);
  }
}
