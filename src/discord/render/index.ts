/**
 * Picks which of the two renderers draws a surface, and falls back when the
 * container cannot.
 *
 * Falling back matters more here than anywhere else in the project: a squad
 * report is written-then-sent behind a freshness window, so a render that
 * throws does not merely look bad, it loses the post for good. Every path ends
 * at an embed, which needs no network and no portrait.
 */
import { env } from '../../env.ts'
import { stackPagerRow } from './stackPager.ts'
import { logger } from '../../logger.ts'
import type { Post } from '../poster.ts'
import {
  momentAlert,
  donnieDescription,
  donnieEmbed,
  duoBoardEmbed,
  duoDetailEmbed,
  highlightAlert,
  spotlightEmbed,
  leaderboardEmbed,
  profileDescription,
  profileEmbed,
  rateEmbed,
  recordsEmbed,
  sessionRecap,
  squadReport,
  squadTableEmbed,
  stackEmbed,
  weeklyAwardsEmbed,
  type CardEditorView,
  type DonnieView,
  type MomentView,
  type DuoBoardView,
  type DuoDetailView,
  type HighlightView,
  type SpotlightView,
  type LeaderboardView,
  type ProfileView,
  type RateView,
  type RecordsView,
  type SessionRecapView,
  type SquadReportView,
  type SquadRowView,
  type StackView,
  type WeeklyAwardsView,
} from '../embeds.ts'
import {
  donnieContainer,
  duoBoardContainer,
  duoDetailContainer,
  highlightContainer,
  spotlightContainer,
  leaderboardContainer,
  profileContainer,
  rateContainer,
  recordsContainer,
  sessionRecapContainer,
  squadReportContainer,
  squadTableContainer,
  stackContainer,
  weeklyAwardsContainer,
  opggRow,
} from './container.ts'
import { cardEditorContainer, momentContainer, pictureContainer } from './cardEditor.ts'
import { championIconUrl } from './champions.ts'

const embedPost = (embed: ReturnType<typeof squadReport>): Post => ({ kind: 'embed', embed })

/** Run a renderer, and drop to the embed if it throws. */
async function orEmbed(
  surface: string,
  render: () => Promise<Post>,
  fallback: () => Post,
): Promise<Post> {
  try {
    return await render()
  } catch (error) {
    logger.error({ error, surface }, 'renderer failed; falling back to an embed')
    return fallback()
  }
}

export async function renderSquadReport(view: SquadReportView): Promise<Post> {
  const fallback = (): Post => embedPost(squadReport(view))
  if (env.REPORT_STYLE === 'embed') return fallback()

  return orEmbed(
    'squadReport',
    async () => ({ kind: 'container', container: await squadReportContainer(view) }),
    fallback,
  )
}

export async function renderSessionRecap(view: SessionRecapView): Promise<Post> {
  const fallback = (): Post => embedPost(sessionRecap(view))
  if (env.REPORT_STYLE === 'embed') return fallback()

  return orEmbed(
    'sessionRecap',
    async () => ({ kind: 'container', container: await sessionRecapContainer(view) }),
    fallback,
  )
}

export async function renderWeeklyAwards(view: WeeklyAwardsView): Promise<Post> {
  const champion = view.rows.find((row) => row.champion)?.champion
  const thumbnailUrl = champion ? await championIconUrl(champion).catch(() => undefined) : undefined
  const fallback = (): Post => embedPost(weeklyAwardsEmbed(view, thumbnailUrl))
  if (env.REPORT_STYLE === 'embed') return fallback()

  return orEmbed(
    'weeklyAwards',
    async () => ({ kind: 'container', container: await weeklyAwardsContainer(view) }),
    fallback,
  )
}

/* --------------------------------------------------- slash-command replies */

/**
 * These three always prefer the container. They are replies a person asked
 * for and is looking at, not background posts, so the richer surface is
 * always the right one — but they still fall back to an embed rather than
 * failing the reply outright.
 */
export async function renderSquadTable(view: {
  readonly rows: readonly SquadRowView[]
}): Promise<Post> {
  const fallback = (): Post => embedPost(squadTableEmbed(view))
  if (env.REPORT_STYLE === 'embed') return fallback()

  return orEmbed(
    'squadTable',
    async () => ({ kind: 'container', container: await squadTableContainer(view) }),
    fallback,
  )
}

/** An embed with the OP.GG button under it, when there is a page to link. */
const withOpgg = (embed: ReturnType<typeof profileEmbed>, url: string | undefined): Post => ({
  kind: 'embed',
  embed,
  ...(url ? { components: [opggRow(url)] } : {}),
})

/** A reply as the picture the site draws, or null when it cannot and the words have to do. */
async function asPicture(
  view: { readonly pictureUrl: string | null; readonly opggUrl?: string },
  description: string,
): Promise<Post | null> {
  const picture = env.REPORT_STYLE === 'embed' || !view.pictureUrl ? null : await fetchPicture(view.pictureUrl)
  return picture && {
    kind: 'container',
    container: pictureContainer('attachment://card.png', description, view.opggUrl),
    files: [{ name: 'card.png', attachment: picture }],
  }
}

export async function renderProfile(view: ProfileView): Promise<Post> {
  const picture = await asPicture(view, profileDescription(view))
  if (picture) return picture

  const fallback = (): Post => withOpgg(profileEmbed(view), view.opggUrl)
  return env.REPORT_STYLE === 'embed'
    ? fallback()
    : orEmbed('profile', async () => ({ kind: 'container', container: profileContainer(view) }), fallback)
}

export async function renderDonnie(view: DonnieView): Promise<Post> {
  const picture = await asPicture(view, donnieDescription(view))
  if (picture) return picture

  const fallback = (): Post => withOpgg(donnieEmbed(view), view.opggUrl)
  return env.REPORT_STYLE === 'embed'
    ? fallback()
    : orEmbed('donnie', async () => ({ kind: 'container', container: await donnieContainer(view) }), fallback)
}

export async function renderDuoDetail(view: DuoDetailView): Promise<Post> {
  const fallback = (): Post => embedPost(duoDetailEmbed(view))
  if (env.REPORT_STYLE === 'embed') return fallback()

  return orEmbed(
    'duoDetail',
    async () => ({ kind: 'container', container: await duoDetailContainer(view) }),
    fallback,
  )
}

export async function renderRate(view: RateView): Promise<Post> {
  const fallback = (): Post => withOpgg(rateEmbed(view), view.opggUrl)
  if (env.REPORT_STYLE === 'embed') return fallback()

  return orEmbed(
    'rate',
    async () => ({ kind: 'container', container: await rateContainer(view) }),
    fallback,
  )
}

/**
 * Cards that need no portrait, so no Data Dragon call and nothing to await
 * inside the renderer. They still go through `orEmbed`, so one bad view can
 * never cost the reply.
 */
export const renderDuoBoard = (view: DuoBoardView): Promise<Post> =>
  sync('duoBoard', () => duoBoardContainer(view), () => duoBoardEmbed(view))

export async function renderStack(view: StackView): Promise<Post> {
  const pager = stackPagerRow(view.page ?? 0, view.totalLineups ?? 1)
  const fallback = (): Post => ({
    kind: 'embed',
    embed: stackEmbed(view),
    ...(pager ? { components: [pager] } : {}),
  })
  if (env.REPORT_STYLE === 'embed') return fallback()

  return orEmbed(
    'stack',
    async () => ({ kind: 'container', container: await stackContainer(view) }),
    fallback,
  )
}

export async function renderLeaderboard(view: LeaderboardView): Promise<Post> {
  const fallback = (): Post => embedPost(leaderboardEmbed(view))
  if (env.REPORT_STYLE === 'embed') return fallback()

  return orEmbed(
    'leaderboard',
    async () => ({ kind: 'container', container: await leaderboardContainer(view) }),
    fallback,
  )
}

export async function renderSpotlight(view: SpotlightView): Promise<Post> {
  const thumbnailUrl = view ? await championIconUrl(view.champion).catch(() => undefined) : undefined
  return sync(
    'spotlight',
    () => spotlightContainer(view, thumbnailUrl),
    () => spotlightEmbed(view, thumbnailUrl),
  )
}

export const renderRecords = (view: RecordsView): Promise<Post> =>
  sync('records', () => recordsContainer(view), () => recordsEmbed(view))

function sync(
  surface: string,
  container: () => ReturnType<typeof duoBoardContainer>,
  embed: () => ReturnType<typeof duoBoardEmbed>,
): Promise<Post> {
  const fallback = (): Post => embedPost(embed())
  if (env.REPORT_STYLE === 'embed') return Promise.resolve(fallback())

  return orEmbed(surface, async () => ({ kind: 'container', container: container() }), fallback)
}

/** The `/card` menu. An embed cannot hold menus as well, so there is no simpler version of it. */
export const renderCardEditor = async (view: CardEditorView): Promise<Post> => ({
  kind: 'container',
  container: cardEditorContainer(view),
})

/** A card landing in the channel: the picture when the site can draw it, the words when it cannot. */
export async function renderMoment(view: MomentView): Promise<Post> {
  const { pictureUrl } = view
  const inWords = (): Promise<Post> => renderHighlight(momentAlert(view))
  if (!pictureUrl || env.REPORT_STYLE === 'embed') return inWords()
  // Asked for before Discord does, so a card never posts with a hole where it should be.
  if (!(await fetchPicture(pictureUrl))) return inWords()
  return { kind: 'container', container: momentContainer(view, pictureUrl) }
}

/** A picture the site draws, or null when it cannot. Never worth losing a reply over. */
async function fetchPicture(url: string): Promise<Buffer | null> {
  try {
    const response = await fetch(url, { signal: AbortSignal.timeout(10_000) })
    if (response.ok && response.headers.get('content-type')?.startsWith('image/')) {
      return Buffer.from(await response.arrayBuffer())
    }
    logger.warn({ status: response.status }, 'card picture unavailable; using words')
  } catch (error) {
    logger.warn({ error }, 'card picture unavailable; using words')
  }
  return null
}

/** A pentakill, rank-up, record or milestone alert. */
export async function renderHighlight(view: HighlightView): Promise<Post> {
  const fallback = (): Post => embedPost(highlightAlert(view))
  if (env.REPORT_STYLE === 'embed') return fallback()

  return orEmbed(
    'highlight',
    async () => ({ kind: 'container', container: await highlightContainer(view) }),
    fallback,
  )
}
