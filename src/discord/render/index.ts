/**
 * Picks which of the three renderers draws a surface, and falls back when one
 * of them cannot.
 *
 * Falling back matters more here than anywhere else in the project: a squad
 * report is written-then-sent behind a freshness window, so a render that
 * throws does not merely look bad, it loses the post for good. Every path ends
 * at an embed, which needs no network, no font and no portrait.
 */
import { AttachmentBuilder } from 'discord.js'
import { env } from '../../env.ts'
import { stackPagerRow } from './stackPager.ts'
import { championStrip, stripNameFor } from './strip.ts'
import { logger } from '../../logger.ts'
import type { Post } from '../poster.ts'
import {
  duoBoardEmbed,
  duoDetailEmbed,
  highlightAlert,
  spotlightEmbed,
  leaderboardEmbed,
  profileEmbed,
  rateEmbed,
  recordsEmbed,
  sessionRecap,
  squadReport,
  squadTableEmbed,
  stackEmbed,
  weeklyAwardsEmbed,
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
} from './container.ts'
import { squadReportImage, weeklyAwardsImage } from './image.ts'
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

  switch (env.REPORT_STYLE) {
    case 'embed':
      return fallback()
    case 'container':
      return orEmbed('squadReport', async () => ({
        kind: 'container',
        container: await squadReportContainer(view),
      }), fallback)
    case 'image':
      return orEmbed('squadReport', async () => ({
        kind: 'image',
        png: await squadReportImage(view),
        name: 'squad-report.png',
      }), fallback)
  }
}

export async function renderSessionRecap(view: SessionRecapView): Promise<Post> {
  const fallback = (): Post => embedPost(sessionRecap(view))
  if (env.REPORT_STYLE === 'embed') return fallback()

  // There is no image form of the recap: a session spans many champions, so
  // the card would be a list with no art to carry it.
  return orEmbed(
    'sessionRecap',
    async () => ({ kind: 'container', container: sessionRecapContainer(view) }),
    fallback,
  )
}

/**
 * The awards always render as a card. They fire once a week into a channel
 * people actually read, which is exactly where the slowest renderer is worth
 * its quarter-second.
 */
export async function renderWeeklyAwards(view: WeeklyAwardsView): Promise<Post> {
  const champion = view.rows.find((row) => row.champion)?.champion
  const thumbnailUrl = champion ? await championIconUrl(champion).catch(() => undefined) : undefined
  const fallback = (): Post => embedPost(weeklyAwardsEmbed(view, thumbnailUrl))
  if (env.REPORT_STYLE === 'embed') return fallback()

  return orEmbed(
    'weeklyAwards',
    async () => ({ kind: 'image', png: await weeklyAwardsImage(view), name: 'weekly-awards.png' }),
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

export async function renderProfile(view: ProfileView): Promise<Post> {
  const fallback = (): Post => embedPost(profileEmbed(view))
  if (env.REPORT_STYLE === 'embed') return fallback()

  return orEmbed(
    'profile',
    async () => ({ kind: 'container', container: await profileContainer(view) }),
    fallback,
  )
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
  const fallback = (): Post => embedPost(rateEmbed(view))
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
    async () => {
      const fileName = stripNameFor(view.page)
      const strip = await championStrip(view.bestFive?.featuredGame?.players ?? [])
      const container = await stackContainer(view, strip ? fileName : false)

      return {
        kind: 'container',
        container,
        ...(strip ? { files: [new AttachmentBuilder(strip, { name: fileName })] } : {}),
      }
    },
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
