import { GatewayTimeoutException } from '@nestjs/common';
import { mkdir, readFile, rename, writeFile } from 'node:fs/promises';
import { dirname } from 'node:path';
import { CookieJar } from 'tough-cookie';

export interface SiteResponse {
  status: number;
  url: string;
  body: string;
}

export interface SiteRequest {
  method?: string;
  /** Sent as a normal web form. */
  form?: Record<string, string>;
  /** Sent as JSON. */
  json?: unknown;
  headers?: Record<string, string>;
  ajax?: boolean;
  referer?: string;
  timeoutMs?: number;
  /** Error statuses this call wants to read itself, such as [404]. Others become a 502. */
  allow?: number[];
}

/** If the site sends this client different pages than your browser gets, use your browser's own value here. */
const USER_AGENT = 'Mozilla/5.0 (compatible; site-api/1.0)';
const MAX_REDIRECTS = 8;
const TIMEOUT_MS = 60_000;

/** HTTP client that keeps the site's cookies and token headers. Knows nothing about login. */
export class SiteHttp {
  private jar = new CookieJar();
  /** Sent with every request and kept with the cookies, for sites that use a token: { authorization: 'Bearer ...' } */
  headers: Record<string, string> = {};
  private saving: Promise<void> = Promise.resolve();

  constructor(
    private readonly baseUrl: string,
    private readonly sessionFile: string,
    /** Other addresses the site itself uses, such as https://api.example.com. */
    private readonly extraOrigins: string[] = [],
  ) {}

  async load(): Promise<void> {
    try {
      const saved = JSON.parse(await readFile(this.sessionFile, 'utf8')) as { cookies: string; headers: Record<string, string> };
      this.jar = CookieJar.fromJSON(saved.cookies);
      this.headers = saved.headers;
    } catch {
      this.forget();
    }
  }

  /** Start clean, as a new browser would. */
  forget(): void {
    this.jar = new CookieJar();
    this.headers = {};
  }

  /** Requests run in parallel, so saves are lined up: they all write the same file. */
  save(): Promise<void> {
    this.saving = this.saving.catch(() => undefined).then(() => this.writeSession());
    return this.saving;
  }

  private async writeSession(): Promise<void> {
    await mkdir(dirname(this.sessionFile), { recursive: true, mode: 0o700 });
    const temp = `${this.sessionFile}.tmp`;
    await writeFile(temp, JSON.stringify({ cookies: JSON.stringify(this.jar.toJSON()), headers: this.headers }), { mode: 0o600 });
    await rename(temp, this.sessionFile);
  }

  async send(path: string, request: SiteRequest = {}): Promise<SiteResponse> {
    const allowed = [this.baseUrl, ...this.extraOrigins].map((u) => new URL(u).origin);
    let url = new URL(path, this.baseUrl);
    let body = request.form ? new URLSearchParams(request.form) : request.json === undefined ? undefined : JSON.stringify(request.json);
    let method = request.method ?? (body === undefined ? 'GET' : 'POST');

    for (let hop = 0; hop <= MAX_REDIRECTS; hop++) {
      // Never carry the session or form data to another host.
      if (!allowed.includes(url.origin)) throw new Error(`Refusing to leave ${allowed[0]}: ${url.origin}`);

      const headers: Record<string, string> = {
        'user-agent': USER_AGENT,
        'accept-language': 'en',
        referer: new URL(request.referer ?? '/', this.baseUrl).href,
        cookie: await this.jar.getCookieString(url.href),
        ...this.headers,
        ...request.headers,
      };
      if (request.ajax) headers['x-requested-with'] = 'XMLHttpRequest';
      if (body !== undefined) headers.origin = allowed[0];
      if (request.json !== undefined && body !== undefined) headers['content-type'] = 'application/json';

      const noAnswer = (error: Error) => {
        throw new GatewayTimeoutException(`No answer from the site for ${url.pathname}: ${(error.cause as Error)?.message ?? error.message}`);
      };
      const response = await fetch(url, {
        method,
        headers,
        body,
        redirect: 'manual',
        signal: AbortSignal.timeout(request.timeoutMs ?? TIMEOUT_MS),
      }).catch(noAnswer);
      for (const cookie of response.headers.getSetCookie()) {
        await this.jar.setCookie(cookie, url.href, { ignoreError: true });
      }

      const location = response.headers.get('location');
      if (response.status >= 300 && response.status < 400 && location) {
        await response.body?.cancel();
        url = new URL(location, url);
        if (response.status !== 307 && response.status !== 308 && method !== 'HEAD') {
          body = undefined;
          method = 'GET';
        }
        continue;
      }
      return { status: response.status, url: url.href, body: await response.text().catch(noAnswer) };
    }
    throw new Error(`Too many redirects for ${path}`);
  }
}
