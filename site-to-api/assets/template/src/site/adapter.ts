import { SiteHttp, SiteResponse } from './site-http.js';

/** What one step of signing in led to. */
export type SignInStep =
  | { ok: true }
  | { ok: false; reason: string }
  /** 'app': the authenticator makes the code. 'sent': the site emailed or texted it. `state` is handed to sendCode. */
  | { needsCode: 'app' | 'sent'; state?: string };

export interface SiteAdapter {
  /** Other addresses the site itself uses, such as https://api.example.com. Call those with the full address, not a path. */
  extraOrigins?: string[];
  /** A light page or endpoint that only a signed-in user gets. */
  checkPath: string;
  /** True for every way this site says "not signed in", also with status 200. Never true for an outage. */
  isSignedOut(response: SiteResponse): boolean;
  signIn(http: SiteHttp, account: { user: string; password: string }): Promise<SignInStep>;
  sendCode(http: SiteHttp, code: string, state?: string): Promise<SignInStep>;
}

/**
 * Everything that is special about this site's login. Replace the paths, fields and replies below with what
 * the site really does (see the skill's references/recon.md). Nothing else in src/site should need changes.
 *
 * As written, it fits a site with a web form at /login, a second form for the code, and a redirect back
 * to /login when the session is over. For a site that answers with a token, set
 * `http.headers = { authorization: `Bearer ${token}` }` and send `json` instead of `form`.
 */
export const adapter: SiteAdapter = {
  checkPath: '/',

  isSignedOut: ({ status, url }) => status === 401 || new URL(url).pathname.toLowerCase().startsWith('/login'),

  async signIn(http, { user, password }) {
    const page = await http.send('/login');
    const reply = await http.send('/login', { form: { ...hiddenFields(page.body), user, password }, referer: '/login' });
    if (reply.body.includes('name="code"')) return { needsCode: 'app' };
    return result(reply);
  },

  async sendCode(http, code) {
    return result(await http.send('/login/code', { form: { code }, referer: '/login' }));
  },
};

/** Say what the site said: this text is what a person sees when the login stops. */
function result(reply: SiteResponse): SignInStep {
  if (!adapter.isSignedOut(reply)) return { ok: true };
  return { ok: false, reason: reply.body.match(/class="error"[^>]*>([^<]+)/)?.[1]?.trim() ?? `status ${reply.status}` };
}

/** Hidden inputs such as csrf_token, which the site expects back. */
export function hiddenFields(html: string): Record<string, string> {
  const fields: Record<string, string> = {};
  for (const [input] of html.matchAll(/<input[^>]*type="hidden"[^>]*>/gi)) {
    const name = input.match(/name="([^"]+)"/i)?.[1];
    if (name) fields[name] = input.match(/value="([^"]*)"/i)?.[1] ?? '';
  }
  return fields;
}
