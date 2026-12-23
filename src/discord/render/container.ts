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
  ContainerBuilder,
  SectionBuilder,
  SeparatorBuilder,
  SeparatorSpacingSize,
  TextDisplayBuilder,
  ThumbnailBuilder,
} from 'discord.js'
import { BADGES, MVP } from '../../matches/badges.ts'
import { championIconUrlAt, dataDragonVersion } from './champions.ts'
import { stackPagerRow } from './stackPager.ts'
import {
  COLORS,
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
import {
  LEADERBOARD_SCOPE,
  LEADERBOARD_TITLE,
  leaderboardLines,
  SPOTLIGHT_EMPTY,
  SPOTLIGHT_TITLE,
  SPOTLIGHT_WINDOW,
  duoAllGamesLine,
  duoBestGameLines,
  featuredStackGameDetails,
  featuredStackGameTitle,
  awardsWindow,
  lineupHeading,
  objectivesLine,
  alsoPlaysLine,
  DONNIE_QUOTES,
  DONNIE_TITLE,
  donnieBarLines,
  donnieBestLines,
  donnieGameLines,
  donnieRoadLines,
  profileBadgeLines,
  profilePoolLines,
  profileRankLine,
  profileStrengthLine,
  profileStyleLines,
  rateScoringLines,
  rateStats,
  sessionLinksLine,
  sessionPlayerLine,
  sessionRecapHeading,
  sessionRecapTime,
  signatureChampLine,
  spotlightLines,
  squadHeading,
  squadRowLines,
  squadSubtitle,
  stackDurationLabel,
  stackFooterLine,
} from '../embeds.ts'
import type {
  DonnieView,
  DuoBoardView,
  DuoDetailView,
  HighlightView,
  LeaderboardView,
  SpotlightView,
  ProfileView,
  RateView,
  RecordsView,
  SessionRecapView,
  SquadReportView,
  SquadRowView,
  StackView,
  WeeklyAwardsView,
} from '../embeds.ts'

const text = (content: string): TextDisplayBuilder =>
  new TextDisplayBuilder().setContent(content)

const divider = (): SeparatorBuilder =>
  new SeparatorBuilder().setDivider(true).setSpacing(SeparatorSpacingSize.Small)

const gap = (): SeparatorBuilder =>
  new SeparatorBuilder().setDivider(false).setSpacing(SeparatorSpacingSize.Small)

/** A link out to the player's OP.GG page. Link buttons need no handler. */
export const opggRow = (url: string): ActionRowBuilder<ButtonBuilder> =>
  new ActionRowBuilder<ButtonBuilder>().addComponents(
    new ButtonBuilder().setStyle(ButtonStyle.Link).setLabel('View on OP.GG').setURL(url),
  )

/**
 * The squad report as a container.
 *
 * Reads result-first, the way a stats site does: the headline says what
 * happened, the team line says how, and each player gets a row with their own
 * portrait. The performance score is present but no longer the first thing on
 * the line — leading with it made the post read like a report card.
 */
/**
 * Discord refuses a message whose components exceed this, counting every
 * nested one and the container itself. A card that grows with the roster has
 * to be measured, not estimated: `/squad` cost 6 components a player on a
 * base of 5 and went over the moment a sixth person linked — the command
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
  for (const key of ['components', 'accessory']) total += countComponents(record[key])
  return total
}

export async function squadReportContainer(view: SquadReportView): Promise<ContainerBuilder> {
  const version = await dataDragonVersion()
  const result = view.win ? 'WIN' : 'LOSS'

  const objectives = objectivesLine(view)

  const container = new ContainerBuilder()
    .setAccentColor(resultColor(view.win))
    .addTextDisplayComponents(
      text(`## ${view.heading ?? squadHeading(view.isFullSquad, view.queueId)} · ${result}`),
      text(`-# ${queueName(view.queueId)} · ${duration(view.durationS)}`),
    )

  if (view.mvpLine) {
    container.addTextDisplayComponents(text(`*${view.mvpLine}*`))
  }

  container.addSeparatorComponents(divider()).addTextDisplayComponents(
    text(
      `**${view.teamKills}** / **${view.teamDeaths}** / **${view.teamAssists}**` +
        (objectives ? `  ·  ${objectives}` : ''),
    ),
  )

  container.addSeparatorComponents(divider())

  // Highest score first — the squad's own order, never a ranking of players.
  const roster = [...view.members].sort((a, b) => b.score - a.score)

  for (const member of roster) {
    const award = member.isMvp || member.badge === 'MVP' ? '👑 MVP' : null
    const extras = [
      `${kdaRatio(member.kills, member.deaths, member.assists)} KDA`,
      member.csPerMinute !== undefined ? `${member.csPerMinute.toFixed(1)} CS/m` : null,
      member.visionScore !== undefined ? `${member.visionScore} vision` : null,
    ]
      .filter((part) => part !== null)
      .join(' · ')

    const section = new SectionBuilder()
      .addTextDisplayComponents(
        text(
          `**${member.gameName}** — ${member.champion}` +
            (roleLabel(member.role) ? ` · ${roleLabel(member.role)}` : ''),
        ),
        text(`${kda(member.kills, member.deaths, member.assists)}  ·  ${extras}`),
        text(
          `-# **${score(member.score)}** · ${award ?? member.badgeLabel ?? 'played'}`,
        ),
      )
      .setThumbnailAccessory(
        new ThumbnailBuilder({
          media: { url: championIconUrlAt(version, member.champion) },
          description: member.champion,
        }),
      )

    container.addSectionComponents(section)
    container.addSeparatorComponents(gap())
  }

  container.addTextDisplayComponents(
    text('-# Performance scores for this game'),
  )

  return container
}

/**
 * The Sunday awards. An award carries the portrait of the champion it was won
 * on when there is one; the rest are plain rows, never padded with a picture
 * that would be a guess.
 */
export async function weeklyAwardsContainer(view: WeeklyAwardsView): Promise<ContainerBuilder> {
  const container = new ContainerBuilder()
    .setAccentColor(COLORS.gold)
    .addTextDisplayComponents(text('## 🏅 Weekly Awards'), text(`-# ${awardsWindow(view)}`))
    .addSeparatorComponents(divider())

  if (view.rows.length === 0) {
    return container.addTextDisplayComponents(text('No weekly awards yet.'))
  }

  const version = await dataDragonVersion()
  for (const row of view.rows) {
    const line = text(`${row.emoji} **${row.label}**
**${row.subject}** — ${row.value}`)
    if (row.champion) {
      container.addSectionComponents(
        new SectionBuilder()
          .addTextDisplayComponents(line)
          .setThumbnailAccessory(
            new ThumbnailBuilder({
              media: { url: championIconUrlAt(version, row.champion) },
              description: row.champion,
            }),
          ),
      )
    } else {
      container.addTextDisplayComponents(line)
    }
  }

  return container
    .addSeparatorComponents(divider())
    .addTextDisplayComponents(text('-# Performance scores are per game'))
}

/**
 * The session recap as a container.
 *
 * Each player's row carries the portrait of the champion they played most
 * that night, and the text names every champion they played, so the picture
 * never claims more than it should. Too many players for a picture each and
 * the card drops the pictures, never a player — the same rule as `/squad`.
 */
export async function sessionRecapContainer(view: SessionRecapView): Promise<ContainerBuilder> {
  const header = (): ContainerBuilder => {
    const container = new ContainerBuilder()
      .setAccentColor(COLORS.record)
      .addTextDisplayComponents(
        text(`## ${sessionRecapHeading(view)}`),
        text(`-# ${sessionRecapTime(view)}`),
      )
    const links = sessionLinksLine(view.gameLinks)
    if (links) container.addTextDisplayComponents(text(`-# ${links}`))
    if (view.highlight) container.addTextDisplayComponents(text(view.highlight))
    return container.addSeparatorComponents(divider())
  }

  const version = await dataDragonVersion()
  const portraits = header()
  for (const player of view.players) {
    const face = player.champions?.[0]
    if (!face) {
      portraits.addTextDisplayComponents(text(sessionPlayerLine(player)))
      continue
    }
    portraits.addSectionComponents(
      new SectionBuilder()
        .addTextDisplayComponents(text(sessionPlayerLine(player)))
        .setThumbnailAccessory(
          new ThumbnailBuilder({
            media: { url: championIconUrlAt(version, face) },
            description: face,
          }),
        ),
    )
  }
  if (countComponents(portraits.toJSON()) <= ROSTER_BUDGET) return portraits

  return header().addTextDisplayComponents(text(view.players.map(sessionPlayerLine).join('\n\n')))
}

/** The linked roster, ordered by games played. */
export async function squadTableContainer(view: {
  readonly rows: readonly SquadRowView[]
}): Promise<ContainerBuilder> {
  const version = await dataDragonVersion()

  const header = (): ContainerBuilder =>
    new ContainerBuilder()
      .setAccentColor(COLORS.milestone)
      .addTextDisplayComponents(
        text('## 📋 Squad'),
        text(`-# ${squadSubtitle(view.rows.length)}`),
      )
      .addSeparatorComponents(divider())

  if (view.rows.length === 0) {
    return header().addTextDisplayComponents(
      text('Nobody has tracked games yet. Run `/link` and play a ranked game.'),
    )
  }

  const headline = (player: SquadRowView): string => squadRowLines(player).join('\n')

  // A portrait beside every name is the layout worth having, so try it first
  // and measure the result rather than trusting a sum written by hand.
  const portraits = header()
  for (const player of view.rows) {
    if (player.topChampion) {
      portraits.addSectionComponents(
        new SectionBuilder()
          .addTextDisplayComponents(text(headline(player)))
          .setThumbnailAccessory(
            new ThumbnailBuilder({
              media: { url: championIconUrlAt(version, player.topChampion) },
              description: player.topChampion,
            }),
          ),
      )
    } else {
      portraits.addTextDisplayComponents(text(headline(player)))
    }
  }

  if (countComponents(portraits.toJSON()) <= ROSTER_BUDGET) return portraits

  // Too many players for a picture each. Everyone still gets a row: a squad
  // table that drops members is worse than one without portraits.
  return header().addTextDisplayComponents(text(view.rows.map(headline).join('\n\n')))
}

/**
 * One player's profile as a container.
 *
 * The signature champion gets the portrait, because it is the one champion
 * this card is actually about.
 */
export async function profileContainer(view: ProfileView): Promise<ContainerBuilder> {
  const version = await dataDragonVersion()

  const container = new ContainerBuilder()
    .setAccentColor(COLORS.gold)
    .addTextDisplayComponents(
      text([`## ${view.gameName}#${view.tagLine}`, ...profileStyleLines(view)].join('\n')),
      text(
        `-# ${view.games} tracked game${view.games === 1 ? '' : 's'} · ` +
          `${winLoss(view.wins, view.losses)} · ${winRate(view.wins, view.losses)}` +
          (roleLabel(view.mainRole) ? ` · Main role ${roleLabel(view.mainRole)}` : ''),
      ),
    )
    .addSeparatorComponents(divider())

  if (view.signatureChamp) {
    const champ = view.signatureChamp
    container.addSectionComponents(
      new SectionBuilder()
        .addTextDisplayComponents(
          text('**Signature champ**'),
          text(
            signatureChampLine(view) +
              (alsoPlaysLine(view) ? `\n-# ${alsoPlaysLine(view)}` : ''),
          ),
        )
        .setThumbnailAccessory(
          new ThumbnailBuilder({
            media: { url: championIconUrlAt(version, champ.champion) },
            description: champ.champion,
          }),
        ),
    )
  } else {
    container.addTextDisplayComponents(
      text(
        `-# ${signatureChampLine(view)}` +
          (alsoPlaysLine(view) ? `\n-# ${alsoPlaysLine(view)}` : ''),
      ),
    )
  }

  const pool = profilePoolLines(view)
  if (pool.length > 0) {
    container.addTextDisplayComponents(text(`**Champion pool**\n${pool.join('\n')}`))
  }

  const strengths = profileStrengthLine(view)
  container
    .addSeparatorComponents(divider())
    .addTextDisplayComponents(
      text(
        `**${score(view.avgScore)}** avg. performance score` +
          `   ·   👑 **${view.mvps}** MVP${view.mvps === 1 ? '' : 's'}` +
          (strengths
            ? `\n**Strongest areas** ${strengths}\n-# Averaged over the last ${view.strengthGames ?? view.games} games`
            : ''),
      ),
    )

  if (view.ranks.length > 0) {
    container.addSeparatorComponents(divider()).addTextDisplayComponents(
      text('**Rank**'),
      text(view.ranks.map(profileRankLine).join('\n')),
    )
  }

  if (view.badges.length > 0) {
    container.addSeparatorComponents(divider()).addTextDisplayComponents(
      text('**Most-earned badges**'),
      text(profileBadgeLines(view).join('\n')),
    )
  }

  if (view.milestones.length > 0) {
    container.addSeparatorComponents(divider()).addTextDisplayComponents(
      text('**Milestones**'),
      // Not 🎯 — that is the Objective Control badge, listed directly above.
      text(view.milestones.map((m) => `🏅 ${m}`).join('\n')),
    )
  }

  if (view.opggUrl) container.addActionRowComponents(opggRow(view.opggUrl))
  return container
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
          text(`**${view.champion}**${role}`),
          text(
            `${kda(view.kills, view.deaths, view.assists)}  ·  ` +
              `${kdaRatio(view.kills, view.deaths, view.assists)} KDA`,
          ),
          text(`**${score(view.score)}/10** performance score${badge ? ` · ${badge}` : ''}`),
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
          .addTextDisplayComponents(text(`**${name}** on ${champion === 'MonkeyKing' ? 'Wukong' : champion}`))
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
        const champion = player.champion === 'MonkeyKing' ? 'Wukong' : player.champion
        container.addSectionComponents(
          new SectionBuilder()
            .addTextDisplayComponents(
              text(
                `**${player.gameName}** — ${champion}\n` +
                  `-# ${roleLabel(player.role) ?? 'Role unavailable'}${player.isMvp ? ' · 👑 MVP' : ''}`,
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

export async function leaderboardContainer(view: LeaderboardView): Promise<ContainerBuilder> {
  const container = new ContainerBuilder()
    .setAccentColor(COLORS.gold)
    .addTextDisplayComponents(text(`## ${LEADERBOARD_TITLE}`), text(`-# ${LEADERBOARD_SCOPE}`))
    .addSeparatorComponents(divider())

  const lines = leaderboardLines(view)
  const portraitOf = (row: LeaderboardView['rows'][number]): string | undefined =>
    row.match?.champion ?? row.champion
  if (!view.rows.some(portraitOf)) {
    return container.addTextDisplayComponents(text(lines.join('\n\n')))
  }

  const version = await dataDragonVersion()
  for (const [index, line] of lines.entries()) {
    const row = view.rows[index]
    const champion = row ? portraitOf(row) : undefined
    if (!champion) {
      container.addTextDisplayComponents(text(line))
      continue
    }

    container.addSectionComponents(
      new SectionBuilder()
        .addTextDisplayComponents(text(line))
        .setThumbnailAccessory(
          new ThumbnailBuilder()
            .setURL(championIconUrlAt(version, champion))
            .setDescription(champion),
        ),
    )
  }
  return container
}

export function spotlightContainer(view: SpotlightView, thumbnailUrl?: string): ContainerBuilder {
  const container = new ContainerBuilder()
    .setAccentColor(COLORS.gold)
    .addTextDisplayComponents(text(`## ${SPOTLIGHT_TITLE}`), text(`-# ${SPOTLIGHT_WINDOW}`))
    .addSeparatorComponents(divider())

  if (!view) return container.addTextDisplayComponents(text(SPOTLIGHT_EMPTY))
  const lines = text(spotlightLines(view).join('\n'))
  if (!thumbnailUrl) container.addTextDisplayComponents(lines)
  else {
    container.addSectionComponents(
      new SectionBuilder()
        .addTextDisplayComponents(lines)
        .setThumbnailAccessory(
          new ThumbnailBuilder().setURL(thumbnailUrl).setDescription(view.champion),
        ),
    )
  }

  // The build is what makes the spotlight more than the awards row repeated.
  if (view.build) container.addSeparatorComponents(divider()).addTextDisplayComponents(text(view.build))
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

/** One friend's climb to Gold: the LP left, his best recent game, then how he is running. */
export async function donnieContainer(view: DonnieView): Promise<ContainerBuilder> {
  const container = new ContainerBuilder()
    .setAccentColor(COLORS.gold)
    .addTextDisplayComponents(
      text(`## ${DONNIE_TITLE}\n> *“${DONNIE_QUOTES.intro}”*`),
      text(`-# ${view.gameName}#${view.tagLine} · Ranked Solo/Duo`),
    )
    .addSeparatorComponents(divider())

  const road = text(donnieRoadLines(view.road).join('\n'))
  // The champion he played last is the face of the card.
  const face = view.games[0]?.champion
  if (!face) container.addTextDisplayComponents(road)
  else {
    container.addSectionComponents(
      new SectionBuilder().addTextDisplayComponents(road).setThumbnailAccessory(
        new ThumbnailBuilder({
          media: { url: championIconUrlAt(await dataDragonVersion(), face) },
          description: face,
        }),
      ),
    )
  }

  // The bar gets a line of its own: beside the portrait it wraps on a phone.
  for (const lines of [donnieBarLines(view.road), donnieBestLines(view.games), donnieGameLines(view)]) {
    if (lines.length > 0) container.addTextDisplayComponents(text(lines.join('\n')))
  }

  return container.addTextDisplayComponents(text('-# His LP updates after each ranked game'))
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
