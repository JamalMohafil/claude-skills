import { Injectable, Logger, OnApplicationBootstrap, OnModuleDestroy, OnModuleInit } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { mkdir } from 'node:fs/promises';
import { join } from 'node:path';
import { Env } from '../config/env.js';
import { SiteLogin } from './site-login.js';
import { SiteSession, Site } from './site-session.js';

/** Often enough that the site does not sign an idle session out. */
const KEEP_ALIVE_MS = 5 * 60_000;

/**
 * The logins of the one site account. Normally one. With SITE_WORKER_LOGINS, slow work that the site allows
 * only once per login gets its own logins, and everything else stays quick on the main one.
 */
@Injectable()
export class SiteService implements OnModuleInit, OnApplicationBootstrap, OnModuleDestroy {
  private readonly logger = new Logger(SiteService.name);
  private readonly dataDir: string;
  private readonly login: SiteLogin;
  private readonly main: SiteSession;
  private readonly workers: SiteSession[];
  private readonly pickedAt = new Map<SiteSession, number>();
  private picks = 0;
  private timer?: NodeJS.Timeout;
  private refreshing = false;

  constructor(config: ConfigService<Env, true>) {
    const get = <K extends keyof Env>(key: K) => config.get(key, { infer: true }) as Env[K];
    this.dataDir = get('DATA_DIR');
    this.login = new SiteLogin({
      user: get('SITE_USER'),
      password: get('SITE_PASSWORD'),
      totpSecret: get('SITE_TOTP_SECRET'),
      codeFile: join(this.dataDir, 'last-code'),
    });
    const open = (name: string, file: string) => new SiteSession(name, get('SITE_BASE_URL'), join(this.dataDir, file), this.login);
    this.main = open('0', 'session.json');
    this.workers = Array.from({ length: get('SITE_WORKER_LOGINS') }, (_, i) => open(`${i + 1}`, `worker-${i + 1}.json`));
    if (!this.workers.length) this.workers = [this.main];
  }

  async onModuleInit(): Promise<void> {
    await mkdir(this.dataDir, { recursive: true, mode: 0o700 });
    await Promise.all(this.sessions.map((s) => s.load()));
  }

  onApplicationBootstrap(): void {
    void this.staySignedIn();
    this.timer = setInterval(() => void this.staySignedIn(), KEEP_ALIVE_MS);
  }

  onModuleDestroy(): void {
    clearInterval(this.timer);
  }

  read<T>(task: (site: Site) => Promise<T>): Promise<T> {
    return this.main.read(task);
  }

  run<T>(task: (site: Site) => Promise<T>): Promise<T> {
    return this.main.run(task);
  }

  /**
   * The login for a new piece of slow work: the least busy, then a signed-in one, then the longest unused.
   * Keep the returned session with any id the site gives you: the id works only there.
   */
  pickWorker(): SiteSession {
    const rank = (s: SiteSession) => [s.pending, s.connected ? 0 : 1, this.pickedAt.get(s) ?? 0];
    const [best] = [...this.workers].sort((a, b) => {
      const [x, y] = [rank(a), rank(b)];
      return x[0] - y[0] || x[1] - y[1] || x[2] - y[2];
    });
    this.pickedAt.set(best, ++this.picks);
    return best;
  }

  status() {
    return {
      state: this.login.halted?.state ?? (this.main.connected ? 'connected' : 'unknown'),
      detail: this.login.halted?.detail ?? '',
      autoLogin: this.login.automatic,
      workerLogins: { ready: this.workers.filter((s) => s.connected).length, total: this.workers.length },
    };
  }

  /** Called by a person: tries again after a failed login. A code goes to the login that is waiting for one. */
  async connect(code?: string) {
    await (this.sessions.find((s) => code && s.waitsForCode) ?? this.main).connect(code);
    return this.status();
  }

  private get sessions() {
    return [...new Set([this.main, ...this.workers])];
  }

  private async staySignedIn(): Promise<void> {
    if (this.refreshing || this.login.halted) return;
    this.refreshing = true;
    const check = (s: SiteSession) =>
      s.readInTurn(async () => undefined).catch((e: Error) => this.logger.warn(`Login ${s.name} not checked: ${e.message}`));
    await check(this.main);
    await Promise.all(this.workers.map(check));
    this.refreshing = false;
  }
}
