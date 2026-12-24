/**
 * Picks which of the two renderers draws a surface, and falls back when the
 * container cannot.
 *
 * Falling back matters more here than anywhere else in the project: a squad
 * report is written-then-sent behind a freshness window, so a render that
 * throws does not merely look bad, it loses the post for good. Every path ends
 * at an embed, which needs no network and no portrait.
 */
import type { ContainerBuilder } from 'discord.js'
import { env } from '../../env.ts'
import { stackPagerRow } from './stackPager.ts'
import { logger } from '../../logger.ts'
import type { Post } from '../poster.ts'
import {
  momentAlert,
  duoBoardEmbed,
  duoDetailEmbed,
  highlightAlert,
  profileEmbed,
  rateEmbed,
  recordsEmbed,
  roadEmbed,
  sessionRecap,
  squadReport,
  stackEmbed,
  weeklyAwardsEmbed,
  wrappedEmbed,
  type CardEditorView,
  type MomentView,
  type DuoBoardView,
  type DuoDetailView,
  type HighlightView,
  type ProfileView,
  type RateView,
  type RecordsView,
  type RoadView,
  type SessionRecapView,
  type SquadReportView,
  type StackView,
  type WeeklyAwardsView,
  type WrappedView,
} from '../embeds.ts'
import {
  duoBoardContainer,
  duoDetailContainer,
  highlightContainer,
  profileContainer,
  rateContainer,
  recordsContainer,
  roadContainer,
  sessionRecapContainer,
  squadReportContainer,
  stackContainer,
  weeklyAwardsContainer,
  wrappedContainer,
  opggRow,
} from './container.ts'
import { cardEditorContainer, momentContainer } from './cardEditor.ts'
import { PictureMemory } from './pictureMemory.ts'
import { pictureContainer, type Picture } from './pictures.ts'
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
  const champion = view.awards.find((award) => award.champion)?.champion
  const thumbnailUrl = champion ? await championIconUrl(champion).catch(() => undefined) : undefined
  const fallback = (): Post => embedPost(weeklyAwardsEmbed(view, thumbnailUrl))
  if (env.REPORT_STYLE === 'embed') return fallback()

  return orEmbed(
    'weeklyAwards',
    async () => ({ kind: 'container', container: await weeklyAwardsContainer(view) }),
    fallback,
  )
}

export async function renderWrapped(view: WrappedView): Promise<Post> {
  const fallback = (): Post => embedPost(wrappedEmbed(view))
  if (env.REPORT_STYLE === 'embed') return fallback()

  return orEmbed('wrapped', async () => ({ kind: 'container', container: wrappedContainer(view) }), fallback)
}

/* --------------------------------------------------- slash-command replies */

/**
 * These always prefer the container. They are replies a person asked for and is
 * looking at, not background posts, so the richer surface is always the right
 * one — but they still fall back to an embed rather than failing the reply
 * outright.
 */

/** An embed with the OP.GG button under it, when there is a page to link. */
const withOpgg = (embed: ReturnType<typeof profileEmbed>, url: string | undefined): Post => ({
  kind: 'embed',
  embed,
  ...(url ? { components: [opggRow(url)] } : {}),
})

const memory = new PictureMemory()

/** The picture itself, or null when the words have to do. Ask early for one that is about to be needed. */
export async function drawPicture({ url, shows }: Picture): Promise<Buffer | null> {
  if (env.REPORT_STYLE === 'embed' || !url) return null
  return shows ? memory.get(`${url} ${shows}`, () => fetchPicture(url)) : fetchPicture(url)
}

const ATTACHMENT = 'attachment://card.png'
const attached = (container: ContainerBuilder, picture: Buffer): Extract<Post, { kind: 'container' }> => ({
  kind: 'container', container, files: [{ name: 'card.png', attachment: picture }],
})

/** The picture when the site can draw it, the words when it cannot. */
export async function withPicture(picture: Picture | null, words: () => Promise<Post>): Promise<Post> {
  const drawn = picture && (await drawPicture(picture))
  if (!picture || !drawn) return words()
  return { ...attached(pictureContainer(ATTACHMENT, picture), drawn), words }
}

export async function renderProfile(view: ProfileView): Promise<Post> {
  const fallback = (): Post => withOpgg(profileEmbed(view), view.opggUrl)
  if (env.REPORT_STYLE === 'embed') return fallback()

  return orEmbed('profile', async () => ({ kind: 'container', container: profileContainer(view) }), fallback)
}

export async function renderRoad(view: RoadView): Promise<Post> {
  const fallback = (): Post => withOpgg(roadEmbed(view), view.opggUrl)
  if (env.REPORT_STYLE === 'embed') return fallback()

  return orEmbed('road', async () => ({ kind: 'container', container: await roadContainer(view) }), fallback)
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

/**
 * A card landing in the channel: the picture when the site can draw it, the
 * words when it cannot. The picture goes as a file, so it stays in the channel
 * whatever becomes of the page.
 */
export async function renderMoment(view: MomentView): Promise<Post> {
  const words = (): Promise<Post> => renderHighlight(momentAlert(view))
  if (!view.pictureUrl || env.REPORT_STYLE === 'embed') return words()
  const drawn = await fetchPicture(view.pictureUrl)
  return drawn ? { ...attached(momentContainer(view, ATTACHMENT), drawn), words } : words()
}

/** Drawing one takes the site a few seconds, and longer when it has been asleep. */
const PICTURE_TIMEOUT_MS = 20_000

/** A picture the site draws, or null when it cannot. Never worth losing a reply over. */
async function fetchPicture(url: string): Promise<Buffer | null> {
  try {
    const response = await fetch(url, { signal: AbortSignal.timeout(PICTURE_TIMEOUT_MS) })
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
