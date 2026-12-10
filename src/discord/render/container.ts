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
  ContainerBuilder,
  MediaGalleryBuilder,
  MediaGalleryItemBuilder,
  SectionBuilder,
  SeparatorBuilder,
  SeparatorSpacingSize,
  TextDisplayBuilder,
  ThumbnailBuilder,
} from 'discord.js'
import { BADGES, MVP } from '../../matches/badges.ts'
import { championIconUrlAt, dataDragonVersion } from './champions.ts'
import { championStrip, stripName } from './strip.ts'
import {
  COLORS,
  duration,
  kda,
  kdaRatio,
  monthDay,
  pct,
  queueName,
  resultColor,
  roleLabel,
  score,
  scoreBar,
  winLoss,
  winRate,
} from './tokens.ts'
import type {
  DuoBoardView,
  DuoDetailView,
  HighlightView,
  LeaderboardView,
  ProfileView,
  RateView,
  RecordsView,
  SessionRecapView,
  SquadReportView,
  SquadRowView,
  StackView,
} from '../embeds.ts'

const text = (content: string): TextDisplayBuilder =>
  new TextDisplayBuilder().setContent(content)

const divider = (): SeparatorBuilder =>
  new SeparatorBuilder().setDivider(true).setSpacing(SeparatorSpacingSize.Small)

const gap = (): SeparatorBuilder =>
  new SeparatorBuilder().setDivider(false).setSpacing(SeparatorSpacingSize.Small)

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

  const objectives = [
    view.dragons > 0 ? `🐉 ${view.dragons}` : null,
    view.barons > 0 ? `🪱 ${view.barons}` : null,
    view.heralds > 0 ? `🐚 ${view.heralds}` : null,
    view.towers > 0 ? `🏰 ${view.towers}` : null,
  ]
    .filter((part) => part !== null)
    .join('   ')

  const container = new ContainerBuilder()
    .setAccentColor(resultColor(view.win))
    .addTextDisplayComponents(
      text(`## ${view.heading ?? (view.isFullSquad ? '⚔️ FULL SQUAD' : '⚔️ SQUAD')} · ${result}`),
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
          `-# \`${scoreBar(member.score)}\` ${score(member.score)} · ${award ?? member.badgeLabel ?? 'played'}`,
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
    text(`-# “${view.casterLine}” · performance scores for this game`),
  )

  return container
}

/**
 * The session recap as a container. No portraits here — a session spans many
 * champions, so a per-player picture would be a lie about what they played.
 */
export function sessionRecapContainer(view: SessionRecapView): ContainerBuilder {
  const clock = (date: Date): string =>
    date.toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' })

  const container = new ContainerBuilder()
    .setAccentColor(COLORS.record)
    .addTextDisplayComponents(
      text(`## 🌙 Session Recap · ${view.games} game${view.games === 1 ? '' : 's'}`),
      text(`-# ${clock(view.startedAt)} – ${clock(view.endedAt)}`),
    )

  if (view.carryLine) {
    container.addTextDisplayComponents(text(`*${view.carryLine}*`))
  }

  container.addSeparatorComponents(divider())

  for (const player of view.players) {
    const mvps =
      player.mvps > 0 ? ` · ${player.mvps} MVP${player.mvps === 1 ? '' : 's'}` : ''
    const carry = player.isCarry ? '  🌙 **Carry of the Night**' : ''

    container.addTextDisplayComponents(
      text(
        `\`${scoreBar(player.avgScore)}\` **${score(player.avgScore)}** · ${player.gameName}` +
          `\n-# ${player.games} game${player.games === 1 ? '' : 's'} · ${player.wins}W ${player.losses}L${mvps}${carry}`,
      ),
    )
  }

  container.addSeparatorComponents(divider()).addTextDisplayComponents(
    text('-# Average performance score across the session'),
  )

  return container
}

/**
 * The season table as a container.
 *
 * Ordered by games played, not by score — the server already has exactly one
 * ranked view in `/leaderboard`, and this is not meant to be a second one.
 * Each row carries the player's most-played champion as its portrait.
 */
export async function squadTableContainer(view: {
  readonly rows: readonly SquadRowView[]
}): Promise<ContainerBuilder> {
  const version = await dataDragonVersion()

  const header = (): ContainerBuilder =>
    new ContainerBuilder()
      .setAccentColor(COLORS.milestone)
      .addTextDisplayComponents(
        text('## 📋 Squad'),
        text('-# Tracked games this season'),
      )
      .addSeparatorComponents(divider())

  const footer = (container: ContainerBuilder): ContainerBuilder =>
    container.addTextDisplayComponents(
      text('-# Ordered by games played · performance scores are per game'),
    )

  if (view.rows.length === 0) {
    return header().addTextDisplayComponents(
      text('Nobody has linked an account here yet. Run `/link` to start.'),
    )
  }

  const headline = (player: SquadRowView): string => {
    const mvps = player.mvps > 0 ? ` · ${player.mvps} MVP${player.mvps === 1 ? '' : 's'}` : ''
    return (
      `**${player.gameName}** · ${player.games} game${player.games === 1 ? '' : 's'}\n` +
      `${winLoss(player.wins, player.losses)} · ${winRate(player.wins, player.losses)}${mvps}\n` +
      `-# \`${scoreBar(player.avgScore)}\` ${score(player.avgScore)} average`
    )
  }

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
  footer(portraits)

  if (countComponents(portraits.toJSON()) <= MAX_COMPONENTS) return portraits

  // Too many players for a picture each. Everyone still gets a row: a squad
  // table that drops members is worse than one without portraits.
  return footer(
    header().addTextDisplayComponents(text(view.rows.map(headline).join('\n\n'))),
  )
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
      text(`## ${view.gameName}#${view.tagLine}`),
      text(
        `-# ${view.games} tracked game${view.games === 1 ? '' : 's'} · ` +
          `${winLoss(view.wins, view.losses)} · ${winRate(view.wins, view.losses)}`,
      ),
    )
    .addSeparatorComponents(divider())

  if (view.signatureChamp) {
    const champ = view.signatureChamp
    container.addSectionComponents(
      new SectionBuilder()
        .addTextDisplayComponents(
          text('**Signature champ**'),
          text(`**${champ.champion}** — ${score(champ.avgScore)} average`),
          text(`-# over ${champ.games} game${champ.games === 1 ? '' : 's'}`),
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
        `-# No signature champ yet — that needs ${view.signatureMinGames} games on one champion.`,
      ),
    )
  }

  container
    .addSeparatorComponents(divider())
    .addTextDisplayComponents(
      text(
        `\`${scoreBar(view.avgScore)}\` **${score(view.avgScore)}** average` +
          `   ·   👑 **${view.mvps}** MVP${view.mvps === 1 ? '' : 's'}`,
      ),
    )

  if (view.ranks.length > 0) {
    container.addSeparatorComponents(divider()).addTextDisplayComponents(
      text('**Rank**'),
      text(view.ranks.map((r) => `${r.queue} — **${r.rank}** · ${r.lp} LP`).join('\n')),
    )
  }

  if (view.badges.length > 0) {
    container.addSeparatorComponents(divider()).addTextDisplayComponents(
      text('**Badges earned**'),
      text(view.badges.map((b) => `${b.emoji} ${b.label} ×${b.count}`).join('\n')),
    )
  }

  if (view.milestones.length > 0) {
    container.addSeparatorComponents(divider()).addTextDisplayComponents(
      text('**Milestones**'),
      // Not 🎯 — that is the Objective Hunter badge, listed directly above.
      text(view.milestones.map((m) => `🏅 ${m}`).join('\n')),
    )
  }

  return container.addSeparatorComponents(divider()).addTextDisplayComponents(
    text('-# Performance scores, averaged over tracked games'),
  )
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
    view.badge === 'MVP'
      ? `${MVP.emoji} ${MVP.label}`
      : view.badge
        ? `${BADGES[view.badge].emoji} ${BADGES[view.badge].label}`
        : null

  const role = roleLabel(view.role) ? ` · ${roleLabel(view.role)}` : ''

  return new ContainerBuilder()
    .setAccentColor(resultColor(view.win))
    .addTextDisplayComponents(
      // Not just the name: `/profile` heads its card with that, and two
      // commands answering with the same title is a real confusion.
      text(`## 🎮 Last Game — ${view.gameName}#${view.tagLine}`),
      text(
        `-# ${queueName(view.queueId)} · ${view.win ? 'WIN' : 'LOSS'} · ` +
          `<t:${Math.floor(view.startedAt.getTime() / 1000)}:R>`,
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
          text(`-# \`${scoreBar(view.score)}\` ${score(view.score)}${badge ? ` · ${badge}` : ''}`),
        )
        .setThumbnailAccessory(
          new ThumbnailBuilder({
            media: { url: championIconUrlAt(version, view.champion) },
            description: view.champion,
          }),
        ),
    )
    .addSeparatorComponents(divider())
    .addTextDisplayComponents(
      text(
        `**${pct(view.killParticipation)}** kill participation   ·   ` +
          `**${pct(view.damageShare)}** of team damage`,
      ),
      text(
        `**${view.csPerMinute.toFixed(1)}** CS/min   ·   ` +
          `**${view.visionPerMinute.toFixed(2)}** vision/min`,
      ),
    )
    .addSeparatorComponents(divider())
    .addTextDisplayComponents(text('-# Performance score for this game'))
}

/** The duo board: who plays well together, with nobody placed last. */
export function duoBoardContainer(view: DuoBoardView): ContainerBuilder {
  const container = new ContainerBuilder()
    .setAccentColor(COLORS.gold)
    .addTextDisplayComponents(
      text('## 🤝 Duos'),
      text(`-# A pair needs ${view.minGamesToCrown} games together to be crowned`),
    )
    .addSeparatorComponents(divider())

  if (view.crowned) {
    const best = view.crowned
    container.addTextDisplayComponents(
      text(`👑 **${best.nameA} + ${best.nameB}**`),
      text(
        `${best.games} together · ${winLoss(best.wins, best.losses)} · ` +
          `${winRate(best.wins, best.losses)} · \`${scoreBar(best.avgScore)}\` ${score(best.avgScore)}`,
      ),
    )
    if (view.casterLine) container.addTextDisplayComponents(text(`*${view.casterLine}*`))
    container.addSeparatorComponents(divider())
  }

  if (view.pairs.length === 0) {
    container.addTextDisplayComponents(
      text('No pair has enough games together yet. Queue up and this fills in.'),
    )
  } else {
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

/**
 * One pair's own record — their shared stat, never a placement.
 *
 * Each player gets a section with the champion they actually play together,
 * so the card shows who the duo *is*, not just two names and a number. A
 * section carries one thumbnail, which is why this is two sections and not
 * one: a pair has two faces.
 */
export async function duoDetailContainer(view: DuoDetailView): Promise<ContainerBuilder> {
  const version = await dataDragonVersion()

  const container = new ContainerBuilder()
    .setAccentColor(COLORS.gold)
    .addTextDisplayComponents(
      text(`## 🤝 ${view.nameA} + ${view.nameB}`),
      text(`-# ${view.games} ranked game${view.games === 1 ? '' : 's'} on the same team`),
    )
    .addSeparatorComponents(divider())

  const side = (name: string, champion: string | null | undefined): void => {
    if (champion) {
      container.addSectionComponents(
        new SectionBuilder()
          .addTextDisplayComponents(text(`**${name}**`), text(`-# mostly ${champion}`))
          .setThumbnailAccessory(
            new ThumbnailBuilder({
              media: { url: championIconUrlAt(version, champion) },
              description: champion,
            }),
          ),
      )
    } else {
      container.addTextDisplayComponents(text(`**${name}**`))
    }
  }

  side(view.nameA, view.championA)
  side(view.nameB, view.championB)

  container
    .addSeparatorComponents(divider())
    .addTextDisplayComponents(
      text(
        `${winLoss(view.wins, view.losses)}  ·  ${winRate(view.wins, view.losses)}  ·  ` +
          `\`${scoreBar(view.avgScore)}\` **${score(view.avgScore)}** together`,
      ),
    )

  if (view.bestAvgScore !== null) {
    container
      .addSeparatorComponents(divider())
      .addTextDisplayComponents(
        text('**Best game together**'),
        text(`\`${scoreBar(view.bestAvgScore)}\` ${score(view.bestAvgScore)} averaged across the pair`),
      )
  }

  return container
    .addSeparatorComponents(divider())
    .addTextDisplayComponents(text('-# Performance scores, averaged across the pair'))
}

/** Full Squad: the five-stack record and the Best Five lineup. */
export async function stackContainer(view: StackView): Promise<ContainerBuilder> {
  const container = new ContainerBuilder()
    .setAccentColor(COLORS.gold)
    .addTextDisplayComponents(
      text('## 🫂 Full Squad'),
      text(
        `-# ${view.games} game${view.games === 1 ? '' : 's'} with the whole stack on one team`,
      ),
    )

  if (view.games === 0) {
    return container
      .addSeparatorComponents(divider())
      .addTextDisplayComponents(
        text('No full-squad games yet. Get five linked players into one lobby and this fills in.'),
      )
  }

  container.addSeparatorComponents(divider())

  // What they have done together, before any record: with a losing week the
  // hours and the combined line are the part worth reading.
  const totals = view.totals
  if (totals) {
    const hours =
      totals.hours >= 1
        ? `**${totals.hours.toFixed(1)}** hours on the Rift together`
        : `**${Math.round(totals.hours * 60)}** minutes on the Rift together`

    container.addTextDisplayComponents(
      text(
        `${hours}  ·  **${totals.kills}** / **${totals.deaths}** / **${totals.assists}** combined`,
      ),
      text(
        `-# ${totals.objectives.toLocaleString('en-US')} objectives · ` +
          `${totals.vision.toLocaleString('en-US')} vision score`,
      ),
    )
  }

  container.addTextDisplayComponents(
    text(
      `${winLoss(view.wins, view.losses)}  ·  ${winRate(view.wins, view.losses)}  ·  ` +
        `\`${scoreBar(view.avgScore)}\` **${score(view.avgScore)}** average team score`,
    ),
  )

  const five = view.bestFive
  if (five) {
    // One portrait each, on one line. Five separate gallery items come back
    // as two big tiles over three, filling the card, and Discord offers no
    // size control — so the five are composed into a single strip that
    // already is the row. A failed strip falls back to the gallery rather
    // than losing the portraits.
    const faces = five.champions.filter((champion) => champion !== null)
    if (faces.length > 0) {
      const strip = await championStrip(faces)

      if (strip) {
        container.addMediaGalleryComponents(
          new MediaGalleryBuilder().addItems(
            new MediaGalleryItemBuilder()
              .setURL(`attachment://${stripName}`)
              .setDescription(faces.join(', ')),
          ),
        )
      } else {
        const version = await dataDragonVersion()
        container.addMediaGalleryComponents(
          new MediaGalleryBuilder().addItems(
            faces.map((champion) =>
              new MediaGalleryItemBuilder()
                .setURL(championIconUrlAt(version, champion))
                .setDescription(champion),
            ),
          ),
        )
      }
    }

    container
      .addSeparatorComponents(divider())
      .addTextDisplayComponents(
        text(
          five.crowned
            ? `👑 **Best Five** — ${five.games} of the ${view.games}`
            : `**The Lineup** — ${five.games} of the ${view.games}`,
        ),
        text(five.names.join(' · ')),
      )

    const trailer = [
      view.bestRun !== undefined && view.bestRun > 1 ? `best run ${view.bestRun} straight` : null,
      view.bestNight
        ? `best night ${score(view.bestNight.avgScore)} average${
            view.bestNight.at ? ` on ${monthDay(view.bestNight.at)}` : ''
          }`
        : null,
    ].filter((part) => part !== null)

    if (trailer.length > 0) container.addTextDisplayComponents(text(`-# ${trailer.join(' · ')}`))
    if (view.casterLine) container.addTextDisplayComponents(text(`*${view.casterLine}*`))
  } else {
    container
      .addSeparatorComponents(divider())
      .addTextDisplayComponents(
        text(`-# A lineup needs ${view.minGamesToCrown} games together to be crowned.`),
      )
  }

  // Everyone here has at least one, so it spreads credit rather than ranking
  // the stack: a member with none is absent, not placed last.
  const mvps = view.mvps ?? []
  if (mvps.length > 0) {
    container
      .addSeparatorComponents(divider())
      .addTextDisplayComponents(
        text('🔥 **Who carries the stack**'),
        text(
          mvps
            .map((row) => `${row.gameName} ${row.mvps} MVP${row.mvps === 1 ? '' : 's'}`)
            .join(' · '),
        ),
      )
  }

  return container
    .addSeparatorComponents(divider())
    .addTextDisplayComponents(text('-# Performance scores are per game'))
}

/**
 * The top list.
 *
 * A cut, not a ranking of the server: qualified players only, and nobody is
 * shown in a last place. The number is always called a performance score.
 */
export function leaderboardContainer(view: LeaderboardView): ContainerBuilder {
  const container = new ContainerBuilder()
    .setAccentColor(COLORS.gold)
    .addTextDisplayComponents(
      text('## 🏆 Top Performances'),
      text(`-# Best average performance score · ${view.minGames} game minimum`),
    )
    .addSeparatorComponents(divider())

  if (view.rows.length === 0) {
    return container.addTextDisplayComponents(
      text(`Nobody has ${view.minGames} tracked games yet. Play a few more and this fills in.`),
    )
  }

  return container
    .addTextDisplayComponents(
      text(
        view.rows
          .map(
            (row) =>
              `\`${scoreBar(row.avgScore)}\` **${score(row.avgScore)}** · ${row.gameName}\n` +
              `-# ${row.games} game${row.games === 1 ? '' : 's'}`,
          )
          .join('\n'),
      ),
    )
    .addSeparatorComponents(divider())
    .addTextDisplayComponents(text('-# A performance score rates one game, not a player'))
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
              `-# ${row.gameName} · <t:${Math.floor(row.setAt.getTime() / 1000)}:R>`,
          )
          .join('\n'),
      ),
    )
    .addSeparatorComponents(divider())
    .addTextDisplayComponents(text('-# Performance scores are per game'))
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
    .addTextDisplayComponents(text(`## ${view.emoji} ${view.heading}`))

  const lines = [text(`*${view.casterLine}*`)]
  if (view.detail) lines.push(text(`-# ${view.detail}`))

  if (view.champion) {
    const version = await dataDragonVersion()
    container.addSectionComponents(
      new SectionBuilder()
        .addTextDisplayComponents(...lines)
        .setThumbnailAccessory(
          new ThumbnailBuilder({
            media: { url: championIconUrlAt(version, view.champion) },
            description: view.champion,
          }),
        ),
    )
  } else {
    container.addSeparatorComponents(divider()).addTextDisplayComponents(...lines)
  }

  return container
}
