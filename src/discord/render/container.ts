/**
 * Renderer two: Discord Components V2.
 *
 * An embed is one column of text with a coloured edge. A container is a real
 * layout — an accent bar, dividers, and sections that carry a thumbnail beside
 * their text. That last part is the whole reason this file exists: it is the
 * only way to put each player's champion portrait next to their own line
 * without rendering an image.
 *
 * The catch, and it is a hard one: a message sent with `IsComponentsV2` may not
 * also carry `content` or `embeds`. A surface is rendered as a container or as
 * an embed, never as both at once, which is why `poster.ts` takes a payload
 * rather than an embed.
 */
import {
  ActionRowBuilder,
  ButtonBuilder,
  ButtonStyle,
  CollapsibleBuilder,
  CollapsibleItemBuilder,
  ContainerBuilder,
  SectionBuilder,
  SeparatorBuilder,
  SeparatorSpacingSize,
  TextDisplayBuilder,
  ThumbnailBuilder,
  escapeMarkdown,
} from 'discord.js'
import { BADGES, MVP } from '../../matches/badges.ts'
import { championIconUrlAt, dataDragonVersion } from './champions.ts'
import { stackPagerRow } from './stackPager.ts'
import {
  COLORS,
  championName,
  discordTime,
  duration,
  kda,
  kdaRatio,
  queueName,
  resultColor,
  roleLabel,
  score,
  winLoss,
  winRate,
} from './tokens.ts'
import { lineupHeading } from '../../features/duoRules.ts'
import {
  duoAllGamesLine,
  duoBestGameLines,
  featuredStackGameDetails,
  featuredStackGameTitle,
  awardLine,
  awardsNotes,
  awardsWindow,
  objectivesLine,
  memberLines,
  nightStackLine,
  profileLines,
  rateScoreLine,
  rateScoringLines,
  rateStats,
  reportNotes,
  resultLabel,
  roadBarLines,
  roadBestLines,
  roadGameLines,
  roadLines,
  roadStatLines,
  roadTitle,
  sessionNotes,
  sessionPlayerLine,
  sessionRecapHeading,
  sessionRecapTime,
  stackDurationLabel,
  stackFooterLine,
  statsTable,
  wrappedLines,
  wrappedTitle,
} from '../embeds.ts'
import type {
  DuoBoardView,
  DuoDetailView,
  HighlightView,
  ProfileView,
  RateView,
  RecordsView,
  ReportMember,
  RoadView,
  SessionRecapView,
  SquadReportView,
  StackView,
  WeeklyAwardsView,
  WrappedView,
} from '../embeds.ts'

const text = (content: string): TextDisplayBuilder =>
  new TextDisplayBuilder().setContent(content)

const divider = (): SeparatorBuilder =>
  new SeparatorBuilder().setDivider(true).setSpacing(SeparatorSpacingSize.Small)

/** A link out to the player's OP.GG page. Link buttons need no handler. */
export const opggRow = (url: string): ActionRowBuilder<ButtonBuilder> =>
  new ActionRowBuilder<ButtonBuilder>().addComponents(
    new ButtonBuilder().setStyle(ButtonStyle.Link).setLabel('View on OP.GG').setURL(url),
  )

/**
 * Discord refuses a message whose components exceed this, counting every
 * nested one and the container itself. A card that grows with the roster has
 * to be measured, not estimated: the old `/squad` cost 6 components a player
 * on a base of 5 and went over the moment a sixth person linked — the command
 * answered "Invalid Form Body" for every member of that server.
 */
export const MAX_COMPONENTS = 40

/**
 * What a card that grows with the roster may use, leaving room for the web
 * page button (`boardButton.ts`): a row and the button in it.
 */
const ROSTER_BUDGET = MAX_COMPONENTS - 2

/** Count a built component and everything nested inside it. */
export function countComponents(node: unknown): number {
  if (Array.isArray(node)) return node.reduce<number>((n, child) => n + countComponents(child), 0)
  if (node === null || typeof node !== 'object') return 0

  const record = node as Record<string, unknown>
  let total = typeof record['type'] === 'number' ? 1 : 0
  // The items of a fold-out are not components themselves, but what is in them counts.
  for (const key of ['components', 'accessory', 'items']) total += countComponents(record[key])
  return total
}

/** Everyone's full numbers, folded away until somebody wants them. Discord added this in December 2026. */
export const statsFold = (members: readonly ReportMember[]): CollapsibleBuilder =>
  new CollapsibleBuilder().addItems(
    new CollapsibleItemBuilder().setLabel('Full stats').addTextDisplayComponents(text(statsTable(members))),
  )

/**
 * The squad report in words. `pictureContainer` is the one people normally see.
 *
 * Everyone gets a row with their own portrait, Top to Support, and the best
 * thing they did. There is no score on it and no order of merit.
 */
export async function squadReportContainer(view: SquadReportView): Promise<ContainerBuilder> {
  const version = await dataDragonVersion()
  const objectives = objectivesLine(view)

  const container = new ContainerBuilder()
    .setAccentColor(resultColor(view.win))
    .addTextDisplayComponents(
      text(`## ⚔️ ${view.heading} · ${resultLabel(view)}`),
      text(`-# ${queueName(view.queueId)} · ${duration(view.durationS)}`),
    )
  if (view.line) container.addTextDisplayComponents(text(`*${view.line}*`))

  container.addSeparatorComponents(divider()).addTextDisplayComponents(
    text(
      `**${view.teamKills}** / **${view.teamDeaths}** / **${view.teamAssists}**` +
        (objectives ? `  ·  ${objectives}` : ''),
    ),
  )
  container.addSeparatorComponents(divider())

  for (const member of view.members) {
    container.addSectionComponents(
      new SectionBuilder()
        .addTextDisplayComponents(text(memberLines(member).join('\n')))
        .setThumbnailAccessory(
          new ThumbnailBuilder({
            media: { url: championIconUrlAt(version, member.champion) },
            description: championName(member.champion),
          }),
        ),
    )
  }

  const notes = reportNotes(view)
  if (notes.length > 0) container.addTextDisplayComponents(text(notes.join('\n')))
  return container.addCollapsibleComponents(statsFold(view.members))
}

/** The Sunday awards in words, each with the champion it was won on. */
export async function weeklyAwardsContainer(view: WeeklyAwardsView): Promise<ContainerBuilder> {
  const version = await dataDragonVersion()
  const build = (awards: (container: ContainerBuilder) => void): ContainerBuilder => {
    const container = new ContainerBuilder()
      .setAccentColor(COLORS.gold)
      .addTextDisplayComponents(text('## 🏅 Weekly Awards'), text(`-# ${awardsWindow(view)}`))
      .addSeparatorComponents(divider())
    awards(container)
    const notes = awardsNotes(view)
    return notes.length > 0 ? container.addTextDisplayComponents(text(notes.join('\n'))) : container
  }

  const portraits = build((container) => {
    for (const award of view.awards) {
      const line = text(awardLine(award))
      if (!award.champion) container.addTextDisplayComponents(line)
      else {
        container.addSectionComponents(
          new SectionBuilder()
            .addTextDisplayComponents(line)
            .setThumbnailAccessory(
              new ThumbnailBuilder({
                media: { url: championIconUrlAt(version, award.champion) },
                description: championName(award.champion),
              }),
            ),
        )
      }
    }
  })
  if (countComponents(portraits.toJSON()) <= ROSTER_BUDGET) return portraits
  return build((container) => {
    container.addTextDisplayComponents(text(view.awards.map(awardLine).join('\n')))
  })
}

/** A year in review, in words. */
export const wrappedContainer = (view: WrappedView): ContainerBuilder =>
  new ContainerBuilder()
    .setAccentColor(COLORS.gold)
    .addTextDisplayComponents(text(`## 🎁 ${wrappedTitle(view)}`), text(wrappedLines(view).join('\n')))

/**
 * The night's recap in words. `pictureContainer` is the one people normally see.
 *
 * Each player's row carries the champion from the best game they had. Too many
 * players for a picture each and the card drops the pictures, never a player.
 */
export async function sessionRecapContainer(view: SessionRecapView): Promise<ContainerBuilder> {
  const build = (players: (container: ContainerBuilder) => void): ContainerBuilder => {
    const container = new ContainerBuilder()
      .setAccentColor(COLORS.record)
      .addTextDisplayComponents(
        text(`## ${sessionRecapHeading(view)}`),
        text(`-# ${sessionRecapTime(view)}`),
      )
    if (view.story) container.addTextDisplayComponents(text(`*${view.story}*`))
    if (view.stacks.length > 0) container.addTextDisplayComponents(text(view.stacks.map(nightStackLine).join('\n')))
    container.addSeparatorComponents(divider())
    players(container)
    const notes = sessionNotes(view)
    return notes.length > 0 ? container.addTextDisplayComponents(text(notes.join('\n'))) : container
  }

  const version = await dataDragonVersion()
  const portraits = build((container) => {
    for (const player of view.players) {
      container.addSectionComponents(
        new SectionBuilder()
          .addTextDisplayComponents(text(sessionPlayerLine(player)))
          .setThumbnailAccessory(
            new ThumbnailBuilder({
              media: { url: championIconUrlAt(version, player.best.champion) },
              description: championName(player.best.champion),
            }),
          ),
      )
    }
  })
  if (view.players.length > 0 && countComponents(portraits.toJSON()) <= ROSTER_BUDGET) return portraits
  return build((container) => {
    if (view.players.length > 0) {
      container.addTextDisplayComponents(text(view.players.map(sessionPlayerLine).join('\n\n')))
    }
  })
}

/** The profile in words. `pictureContainer` is the one people normally see. */
export function profileContainer(view: ProfileView): ContainerBuilder {
  const container = new ContainerBuilder()
    .setAccentColor(COLORS.gold)
    .addTextDisplayComponents(text([`## ${view.gameName}#${view.tagLine}`, ...profileLines(view)].join('\n')))
  return view.opggUrl ? container.addActionRowComponents(opggRow(view.opggUrl)) : container
}

/* ------------------------------------------------ the rest of the commands */

/**
 * One game, one player — the `/rate` card.
 *
 * The champion portrait is the obvious thumbnail here: the card is about a
 * single game on a single champion.
 */
export async function rateContainer(view: RateView): Promise<ContainerBuilder> {
  const version = await dataDragonVersion()
  const badge =
    view.badge === 'MVP' || view.isMvp
      ? `${MVP.emoji} ${MVP.label}`
      : view.badge
        ? `${BADGES[view.badge].emoji} ${BADGES[view.badge].label}`
        : null

  const role = roleLabel(view.role) ? ` · ${roleLabel(view.role)}` : ''

  const container = new ContainerBuilder()
    .setAccentColor(resultColor(view.win))
    .addTextDisplayComponents(
      // Not just the name: `/profile` heads its card with that, and two
      // commands answering with the same title is a real confusion.
      text(`## 🎮 Last Game — ${view.gameName}#${view.tagLine}`),
      text(
        `-# ${queueName(view.queueId)} · ${view.win ? 'WIN' : 'LOSS'} · ${discordTime(view.startedAt, 'R')}`,
      ),
    )
    .addSeparatorComponents(divider())
    .addSectionComponents(
      new SectionBuilder()
        .addTextDisplayComponents(
          text(`**${championName(view.champion)}**${role}`),
          text(
            `${kda(view.kills, view.deaths, view.assists)}  ·  ` +
              `${kdaRatio(view.kills, view.deaths, view.assists)} KDA`,
          ),
          ...rateScoreLine(view.score, badge).map(text),
        )
        .setThumbnailAccessory(
          new ThumbnailBuilder({
            media: { url: championIconUrlAt(version, view.champion) },
            description: view.champion,
          }),
        ),
    )
    .addSeparatorComponents(divider())
    .addTextDisplayComponents(...rateStats(view).map(text))

  if (view.build) container.addSeparatorComponents(divider()).addTextDisplayComponents(text(view.build))

  const scoringLines = rateScoringLines(view.scoring, view)
  if (scoringLines.length > 0) {
    container.addSeparatorComponents(divider()).addTextDisplayComponents(...scoringLines.map(text))
  }
  if (view.opggUrl) container.addActionRowComponents(opggRow(view.opggUrl))
  return container
}

/** The duo board: who plays well together, with nobody placed last. */
export function duoBoardContainer(view: DuoBoardView): ContainerBuilder {
  const container = new ContainerBuilder()
    .setAccentColor(COLORS.gold)
    .addTextDisplayComponents(
      text('## 🤝 Duos'),
      text(`-# Crown requires ${view.minGamesToCrown} games together and at least 50% wins`),
    )
    .addSeparatorComponents(divider())

  if (view.crowned) {
    const best = view.crowned
    container.addTextDisplayComponents(
      text(`👑 **${best.nameA} + ${best.nameB}**`),
      text(
        `${best.games} together · ${winLoss(best.wins, best.losses)} · ` +
          `${winRate(best.wins, best.losses)} · ${score(best.avgScore)} avg. performance score`,
      ),
    )
    container.addSeparatorComponents(divider())
  }

  if (view.pairs.length === 0 && !view.crowned) {
    container.addTextDisplayComponents(
      text('No duos to show yet. Queue up together to add duo games.'),
    )
  } else if (view.pairs.length > 0) {
    container.addTextDisplayComponents(
      text(
        view.pairs
          .map(
            (pair) =>
              `**${pair.nameA} + ${pair.nameB}** — ${pair.games} games · ` +
              `${winLoss(pair.wins, pair.losses)} · ${score(pair.avgScore)} avg`,
          )
          .join('\n'),
      ),
    )
  }

  return container
    .addSeparatorComponents(divider())
    .addTextDisplayComponents(text('-# Pairs on the same team · performance scores are per game'))
}

/** One pair’s shared history, with their best game in focus. */
export async function duoDetailContainer(view: DuoDetailView): Promise<ContainerBuilder> {
  const container = new ContainerBuilder()
    .setAccentColor(COLORS.gold)
    .addTextDisplayComponents(
      text(`## 🤝 ${view.nameA} + ${view.nameB}`),
      text(`-# ${view.games} ranked game${view.games === 1 ? '' : 's'} on the same team · ${winLoss(view.wins, view.losses)}`),
    )

  if (view.bestGame) {
    const game = view.bestGame
    container.addSeparatorComponents(divider()).addTextDisplayComponents(
      text('### Best game together'),
      ...duoBestGameLines(game).map(text),
    )

    // Each of them, with what they played that game.
    const version = await dataDragonVersion()
    for (const [name, champion] of [[view.nameA, game.championA], [view.nameB, game.championB]] as const) {
      if (!champion) continue
      container.addSectionComponents(
        new SectionBuilder()
          .addTextDisplayComponents(text(`**${name}** on ${championName(champion)}`))
          .setThumbnailAccessory(
            new ThumbnailBuilder({
              media: { url: championIconUrlAt(version, champion) },
              description: champion,
            }),
          ),
      )
    }
  }

  return container
    .addSeparatorComponents(divider())
    .addTextDisplayComponents(text(duoAllGamesLine(view)))
}

/** Five-Stack: the featured five-player lineup, its best game, milestones and server totals. */
export async function stackContainer(view: StackView): Promise<ContainerBuilder> {
  const container = new ContainerBuilder()
    .setAccentColor(COLORS.gold)
    .addTextDisplayComponents(text('## 🫂 Five-Stack'))

  if (view.games === 0) {
    return container
      .addSeparatorComponents(divider())
      .addTextDisplayComponents(
        text('No five-stack games yet. Get five linked players into one lobby and this fills in.'),
      )
  }

  container.addSeparatorComponents(divider())

  const five = view.bestFive
  const page = view.page ?? 0
  const totalLineups = view.totalLineups ?? (five ? 1 : 0)

  if (five) {
    const heading = lineupHeading(five.crowned, page, totalLineups, five.isMostPlayed)
    const durationText = stackDurationLabel(five.hours)
    const summaryParts = [
      `**${five.games} game${five.games === 1 ? '' : 's'} together**`,
      `**${winLoss(five.wins, five.losses)}**`,
      durationText ? `**${durationText}**` : null,
      five.lastPlayedAt ? `Last played ${discordTime(five.lastPlayedAt, 'd')}` : null,
    ].filter((part): part is string => part !== null)

    container.addTextDisplayComponents(
      text(`### ${five.crowned ? '👑 ' : ''}${heading}\n${summaryParts.join(' · ')}`),
    )

    const game = five.featuredGame
    if (game) {
      container.addTextDisplayComponents(
        text(`**${featuredStackGameTitle(game)}**\n-# ${featuredStackGameDetails(game)}`),
      )

      // One row per player, Top to Support, each with its own portrait —
      // the squad report's layout, at the thumbnail size Discord controls.
      const version = await dataDragonVersion()
      for (const player of game.players) {
        const champion = championName(player.champion)
        container.addSectionComponents(
          new SectionBuilder()
            .addTextDisplayComponents(
              text(
                `**${player.gameName}** — ${champion}\n` +
                  `-# ${roleLabel(player.role) ?? 'Role unavailable'}${player.kda ? ` · ${player.kda}` : ''}${player.isMvp ? ' · 👑 MVP' : ''}`,
              ),
            )
            .setThumbnailAccessory(
              new ThumbnailBuilder({
                media: { url: championIconUrlAt(version, player.champion) },
                description: champion,
              }),
            ),
        )
      }

      const objectives = objectivesLine(game.objectives)
      if (objectives) {
        container.addTextDisplayComponents(text(objectives))
      }
    } else {
      container.addTextDisplayComponents(text(five.names.join(' · ')))
    }

    const milestones = five.milestones
    if (milestones && (milestones.earned.length > 0 || milestones.next)) {
      const lines = ['**Stack Milestones**']
      if (milestones.earned.length > 0) {
        lines.push(milestones.earned.map((item) => `🏅 ${item}`).join(' · '))
      }
      if (milestones.next) {
        lines.push(`-# Next milestone · ${milestones.next}`)
      }
      container.addSeparatorComponents(divider()).addTextDisplayComponents(text(lines.join('\n')))
    }
  } else {
    container.addTextDisplayComponents(
      text(`-# A lineup needs ${view.minGamesToCrown} games together to be crowned.`),
    )
  }

  container
    .addSeparatorComponents(divider())
    .addTextDisplayComponents(text(`-# ${stackFooterLine(view)}`))

  const pager = stackPagerRow(page, totalLineups)
  if (pager) {
    container.addActionRowComponents(pager)
  }

  return container
}

/** The hall of fame — current holders only. */
export function recordsContainer(view: RecordsView): ContainerBuilder {
  const container = new ContainerBuilder()
    .setAccentColor(COLORS.gold)
    .addTextDisplayComponents(
      text('## 📜 Server Records'),
      text('-# Current holders'),
    )
    .addSeparatorComponents(divider())

  if (view.rows.length === 0) {
    return container.addTextDisplayComponents(
      text('No records yet. They get set as tracked games come in.'),
    )
  }

  return container
    .addTextDisplayComponents(
      text(
        view.rows
          .map(
            (row) =>
              `**${row.label}** — ${row.value}\n` +
              // A date, not "3 days ago": a record is meant to last.
              `-# ${row.gameName} · set ${discordTime(row.setAt, 'd')}`,
          )
          .join('\n'),
      ),
    )
    .addSeparatorComponents(divider())
    .addTextDisplayComponents(text('-# Performance scores are per game'))
}

/** Someone's climb to a rank, in words. `pictureContainer` is the one people normally see. */
export async function roadContainer(view: RoadView): Promise<ContainerBuilder> {
  const quote = view.quote ? `\n> *“${escapeMarkdown(view.quote)}”*` : ''
  const container = new ContainerBuilder()
    .setAccentColor(COLORS.gold)
    .addTextDisplayComponents(
      text(`## ${view.voice ? roadTitle(view).toUpperCase() : roadTitle(view)}${quote}`),
      text(`-# ${view.gameName}#${view.tagLine} · Ranked Solo/Duo`),
    )
    .addSeparatorComponents(divider())

  const road = text(roadLines(view).join('\n'))
  const face = view.champion
  if (!face) container.addTextDisplayComponents(road)
  else {
    container.addSectionComponents(
      new SectionBuilder().addTextDisplayComponents(road).setThumbnailAccessory(
        new ThumbnailBuilder({
          media: { url: championIconUrlAt(await dataDragonVersion(), face) },
          description: championName(face),
        }),
      ),
    )
  }

  // The bar gets a line of its own: beside the portrait it wraps on a phone.
  const blocks = [
    [...roadBarLines(view.road), ...roadStatLines(view.form)],
    roadBestLines(view.form.best, view.voice),
    roadGameLines(view),
    ['-# LP updates after each ranked game'],
  ]
  for (const lines of blocks) {
    if (lines.length > 0) container.addTextDisplayComponents(text(lines.join('\n')))
  }
  return view.opggUrl ? container.addActionRowComponents(opggRow(view.opggUrl)) : container
}

/**
 * A highlight alert — a pentakill, a rank-up, a record, a milestone.
 *
 * These are the smallest things the bot posts and they were the plainest: a
 * title, two lines, the same gold bar every time. A container gives them a
 * colour that says which kind it is at a glance, and a portrait when the
 * alert is about one champion, which a pentakill always is.
 */
export async function highlightContainer(view: HighlightView): Promise<ContainerBuilder> {
  const container = new ContainerBuilder()
    .setAccentColor(view.accent ?? COLORS.gold)
    .addTextDisplayComponents(text(`## ${[view.emoji, view.heading].filter(Boolean).join(' ')}`))

  const detail = text(view.detail)

  if (view.champion) {
    const version = await dataDragonVersion()
    container.addSectionComponents(
      new SectionBuilder()
        .addTextDisplayComponents(detail)
        .setThumbnailAccessory(
          new ThumbnailBuilder({
            media: { url: championIconUrlAt(version, view.champion) },
            description: view.champion,
          }),
        ),
    )
  } else {
    container.addSeparatorComponents(divider()).addTextDisplayComponents(detail)
  }

  return container
}
