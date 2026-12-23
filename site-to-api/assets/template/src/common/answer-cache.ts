/** Shares one answer between identical questions: joins one that is still running, then repeats it for a while. */
export class AnswerCache {
  private readonly answers = new Map<string, { at: number; answer: Promise<unknown> }>();

  constructor(private readonly keepMs: number) {}

  /** `stillValid` can refuse an old answer, for example when the login that produced it is gone. */
  get<T>(key: string, ask: () => Promise<T>, stillValid: () => boolean = () => true): Promise<T> {
    const now = Date.now();
    for (const [k, a] of this.answers) if (now - a.at > this.keepMs) this.answers.delete(k);
    const known = this.answers.get(key);
    if (known && stillValid()) return known.answer as Promise<T>;

    const entry = { at: now, answer: ask() };
    this.answers.set(key, entry);
    // Never keep a failure.
    entry.answer.catch(() => this.answers.get(key) === entry && this.answers.delete(key));
    return entry.answer;
  }
}
