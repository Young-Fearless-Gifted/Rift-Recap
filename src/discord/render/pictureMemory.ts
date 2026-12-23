/**
 * Pictures already drawn, kept so the same one is not drawn twice.
 *
 * The key has to hold everything the picture shows. Then a new game makes a new
 * key, and an old picture cannot come back.
 */
export class PictureMemory {
  private readonly held = new Map<string, { readonly at: number; readonly picture: Promise<Buffer | null> }>()

  constructor(
    /** One is about 700 KB. */
    private readonly most = 20,
    /** The site can change how it draws without the bot knowing. */
    private readonly maxAgeMs = 60 * 60_000,
    private readonly now: () => number = Date.now,
  ) {}

  /** The picture held for this key, even one still being drawn, or a new one. Null when it cannot be drawn. */
  get(key: string, draw: () => Promise<Buffer | null>): Promise<Buffer | null> {
    const known = this.held.get(key)
    if (known && this.now() - known.at < this.maxAgeMs) return known.picture

    const picture = draw().catch(() => null).then((drawn) => {
      // One that could not be drawn is worth asking for again.
      if (!drawn && this.held.get(key)?.picture === picture) this.held.delete(key)
      return drawn
    })
    this.held.delete(key)
    this.held.set(key, { at: this.now(), picture })

    const oldest = this.held.keys().next().value
    if (this.held.size > this.most && oldest !== undefined) this.held.delete(oldest)
    return picture
  }
}
