import { BadGatewayException, Logger, ServiceUnavailableException } from '@nestjs/common';
import { adapter, SignInStep } from './adapter.js';
import { SiteHttp, SiteRequest, SiteResponse } from './site-http.js';
import { SiteLogin } from './site-login.js';

/** Direct access to the site, valid only inside a SiteSession task. Nothing here is retried. */
export interface Site {
  get(path: string, options?: SiteRequest): Promise<SiteResponse>;
  post(path: string, options: SiteRequest): Promise<SiteResponse>;
  /** Check the login again; true means it had ended, so earlier answers cannot be trusted. */
  recheck(): Promise<boolean>;
}

class SessionEndedException extends BadGatewayException {}

const SESSION_CHECK_MS = 60_000;
/** Reads sent to the site at the same time on one login. */
const MAX_PARALLEL = 4;

/** One signed-in session at the site, like one browser. */
export class SiteSession {
  private readonly logger: Logger;
  private readonly http: SiteHttp;
  connected = false;
  /** Work running or waiting here, not counting light reads. */
  pending = 0;
  private checkedAt = 0;
  private loginCount = 0;
  /** Set while a login is paused on its code. */
  private paused?: { state?: string };
  /** A check or login in progress, shared by every task that needs one. */
  private connecting?: Promise<void>;
  /** A read takes one slot; a write takes all of them, so it runs alone. */
  private slotsUsed = 0;
  private readonly waiting: { slots: number; start: () => void }[] = [];
  private turn: Promise<unknown> = Promise.resolve();

  constructor(
    readonly name: string,
    baseUrl: string,
    sessionFile: string,
    private readonly account: SiteLogin,
  ) {
    this.logger = new Logger(`Site login ${name}`);
    this.http = new SiteHttp(baseUrl, sessionFile, adapter.extraOrigins);
  }

  load(): Promise<void> {
    return this.http.load();
  }

  /** Changes on every login. Ids the site gave out under an earlier login may no longer work. */
  get loginId() {
    return this.loginCount;
  }

  get waitsForCode() {
    return Boolean(this.paused);
  }

  /** For anything that changes something: runs alone on this login and is never retried. */
  run<T>(task: (site: Site) => Promise<T>): Promise<T> {
    return this.counted(this.withSlots(MAX_PARALLEL, () => this.attempt(task)));
  }

  /** For tasks that change nothing: runs beside other reads, and starts over once if the login ends midway. */
  read<T>(task: (site: Site) => Promise<T>): Promise<T> {
    return this.withSlots(1, async () => {
      try {
        return await this.attempt(task);
      } catch (error) {
        if (!(error instanceof SessionEndedException)) throw error;
        return this.attempt(task);
      }
    });
  }

  /** A read that uses something the site keeps once per login (current search, cart, open form): these take turns. */
  readInTurn<T>(task: (site: Site) => Promise<T>): Promise<T> {
    const run = this.turn.then(() => this.read(task));
    this.turn = run.catch(() => undefined);
    return this.counted(run);
  }

  /** Check the login and sign in if needed. Called by a person, so it also clears a stop. */
  connect(code?: string): Promise<void> {
    return this.withSlots(MAX_PARALLEL, async () => {
      this.account.halted = undefined;
      if (!code) this.paused = undefined;
      await this.ensureConnected({ code, force: true });
    });
  }

  private async attempt<T>(task: (site: Site) => Promise<T>): Promise<T> {
    // Checked first, because many sites answer an ended session with an empty list or public data, not an error.
    await this.ensureConnected();
    let login = this.loginCount;
    const site: Site = {
      get: (path, options) => this.request(path, options),
      post: (path, options) => this.request(path, { method: 'POST', ...options }),
      recheck: async () => {
        const before = login;
        await this.ensureConnected({ force: true });
        login = this.loginCount;
        return login !== before;
      },
    };
    try {
      const result = await task(site);
      // Another read found the session ended and signed in again, so this answer may be a visitor's.
      if (login !== this.loginCount) throw new SessionEndedException('The site session ended during the request');
      return result;
    } finally {
      await this.http.save();
    }
  }

  private async request(path: string, request?: SiteRequest): Promise<SiteResponse> {
    const response = await this.http.send(path, request);
    if (adapter.isSignedOut(response)) {
      this.checkedAt = 0;
      throw new SessionEndedException('The site session ended during the request');
    }
    if (response.status >= 400 && !request?.allow?.includes(response.status)) throw new BadGatewayException(`The site answered ${response.status} for ${path.split('?')[0]}`);
    return response;
  }

  private async ensureConnected({ code, force = false }: { code?: string; force?: boolean } = {}): Promise<void> {
    if (!force && this.connected && Date.now() - this.checkedAt < SESSION_CHECK_MS) return;
    this.connecting ??= this.checkLogin(code).finally(() => (this.connecting = undefined));
    await this.connecting;
  }

  private async checkLogin(code?: string): Promise<void> {
    // While a login waits for its code, opening any page could throw that login away.
    const finishing = Boolean(code && this.paused);
    if (this.paused && this.account.halted) throw new ServiceUnavailableException(this.account.halted.detail);
    if (finishing || (await this.signedOut())) {
      this.connected = false;
      await this.account.signIn(() => this.signIn(code));
    }
    this.connected = true;
    this.checkedAt = Date.now();
  }

  private async signedOut(): Promise<boolean> {
    const response = await this.http.send(adapter.checkPath);
    if (adapter.isSignedOut(response)) return true;
    // An outage must not look like a good login, and must not cause a sign-in either.
    if (response.status >= 400) throw new BadGatewayException(`The site answered ${response.status} to the login check`);
    return false;
  }

  private async signIn(code?: string): Promise<void> {
    let step: SignInStep;
    if (code && this.paused) {
      // Finish the paused login: starting a new one would invalidate a code the site already sent.
      step = await this.sendCode(code, this.paused.state);
    } else {
      this.http.forget();
      step = await adapter.signIn(this.http, this.account.credentials);
      if ('needsCode' in step) {
        const answer = step.needsCode === 'app' ? (code ?? (await this.account.nextCode())) : undefined;
        if (!answer) {
          this.paused = { state: step.state };
          this.account.halt('code_required', `The site needs the ${step.needsCode === 'app' ? 'authenticator' : 'emailed or texted'} code: POST /session/verify`);
        }
        step = await this.sendCode(answer, step.state);
      }
    }
    if ('needsCode' in step) this.block('The site asked for a second code');
    if (!step.ok) this.block(`Login failed: ${step.reason}`);
    if (await this.signedOut()) this.block('The site accepted the login but did not open a session');

    await this.http.save();
    this.logger.log('Signed in');
    this.loginCount++;
  }

  private sendCode(code: string, state?: string): Promise<SignInStep> {
    this.paused = undefined;
    return adapter.sendCode(this.http, code, state);
  }

  private block(reason: string): never {
    this.logger.error(reason);
    this.account.halt('blocked', reason);
  }

  private counted<T>(task: Promise<T>): Promise<T> {
    this.pending++;
    return task.finally(() => this.pending--);
  }

  /** First come, first served, so a waiting write is never overtaken by later reads. */
  private async withSlots<T>(slots: number, task: () => Promise<T>): Promise<T> {
    await new Promise<void>((start) => {
      this.waiting.push({ slots, start });
      this.startWaiting();
    });
    try {
      return await task();
    } finally {
      this.slotsUsed -= slots;
      this.startWaiting();
    }
  }

  private startWaiting(): void {
    while (this.waiting.length && this.slotsUsed + this.waiting[0].slots <= MAX_PARALLEL) {
      const next = this.waiting.shift()!;
      this.slotsUsed += next.slots;
      next.start();
    }
  }
}
