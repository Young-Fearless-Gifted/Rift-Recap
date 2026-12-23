import { MessageFlags, SlashCommandBuilder } from 'discord.js'
import { prisma } from '../../db.ts'
import { BADGES, type BadgeKey } from '../../matches/badges.ts'
import {
  SIGNATURE_MIN_GAMES,
  milestoneLabel,
  signatureChamp,
  topMilestones,
} from '../../features/alertRules.ts'
import { milestonesOf } from '../../features/milestones.ts'
import { MOMENTS } from '../../features/momentRules.ts'
import { PLAIN_CARD, cardStyles } from '../../features/moments.ts'
import {
  STRENGTH_GAMES,
  championPool,
  mainRole,
  peakAbove,
  strongestAreas,
} from '../../features/profileRules.ts'
import { rankLabel } from '../../features/alertRules.ts'
import { QUEUE_LABELS, RANKED_QUEUES } from '../../features/rank.ts'
import { scoreLobby } from '../../matches/scoreLeague.ts'
import { RANKED_GAME } from '../../matches/squad.ts'
import { matchSummary } from '../../riot/schemas.ts'
import { withBoardLink } from '../boardLink.ts'
import { replyOptions } from '../poster.ts'
import { renderProfile } from '../render/index.ts'
import { opggProfileUrl } from '../render/tokens.ts'
import { championTags } from '../render/championEmoji.ts'
import type { Command } from './index.ts'

/** Postgres only — aggregates over performances, milestones and rank snapshots. */
export const profile: Command = {
  data: new SlashCommandBuilder()
    .setName('profile')
    .setDescription('Signature champ, MVPs, badges and milestones')
    .addUserOption((option) =>
      option.setName('user').setDescription('Whose profile (defaults to you)'),
    ),

  async execute(interaction) {
    const guildId = interaction.guildId
    if (!guildId) {
      await interaction.reply({
        content: 'Run this in a server, not a DM.',
        flags: MessageFlags.Ephemeral,
      })
      return
    }

    const target = interaction.options.getUser('user') ?? interaction.user

    const membership = await prisma.guildMember.findUnique({
      where: { guildId_discordUserId: { guildId, discordUserId: target.id } },
      select: { puuid: true },
    })
    if (!membership) {
      await interaction.reply({
        content:
          target.id === interaction.user.id
            ? 'You have not linked an account yet. Run `/link`.'
            : `${target.username} has not linked an account here.`,
        flags: MessageFlags.Ephemeral,
      })
      return
    }

    await interaction.deferReply()
    const { puuid } = membership

    const [styles, player, performances, milestones, snapshots, recent] = await Promise.all([
      cardStyles(guildId, puuid),
      prisma.player.findUniqueOrThrow({
        where: { puuid },
        select: { gameName: true, tagLine: true },
      }),
      prisma.performance.findMany({
        where: { puuid, match: RANKED_GAME },
        select: {
          win: true, score: true, isMvp: true, badge: true, champion: true,
          kills: true, deaths: true, assists: true, role: true,
        },
      }),
      milestonesOf(guildId, puuid),
      prisma.rankSnapshot.findMany({
        where: { puuid, queue: { in: [...RANKED_QUEUES] } },
        orderBy: { capturedAt: 'desc' },
        select: { queue: true, tier: true, division: true, lp: true },
      }),
      // The strongest areas are re-derived from the stored games, so they use
      // the current formula even where a row still holds an older score.
      prisma.performance.findMany({
        where: { puuid, match: RANKED_GAME },
        orderBy: { match: { startedAt: 'desc' } },
        take: STRENGTH_GAMES,
        select: { match: { select: { raw: true } } },
      }),
    ])

    const style = styles.get(puuid) ?? PLAIN_CARD
    const breakdowns = recent.flatMap((row) => {
      const parsed = matchSummary.safeParse(row.match.raw)
      const scored = parsed.success ? scoreLobby(parsed.data).get(puuid) : undefined
      return scored ? [scored.breakdown] : []
    })

    const games = performances.length
    const wins = performances.filter((row) => row.win).length
    const mvps = performances.filter((row) => row.isMvp).length

    // Group by champion for the signature champ.
    const runs = new Map<string, { total: number; games: number }>()
    for (const row of performances) {
      const run = runs.get(row.champion) ?? { total: 0, games: 0 }
      run.total += row.score
      run.games += 1
      runs.set(row.champion, run)
    }

    const signature = signatureChamp(
      [...runs].map(([champion, run]) => ({
        champion,
        games: run.games,
        avgScore: run.total / run.games,
      })),
    )

    // Badges, excluding MVP — that has its own count on the card.
    const badgeCounts = new Map<BadgeKey, number>()
    for (const row of performances) {
      if (!row.badge || row.badge === 'MVP') continue
      const key = row.badge as BadgeKey
      badgeCounts.set(key, (badgeCounts.get(key) ?? 0) + 1)
    }

    // One row per queue: the newest snapshot wins.
    const latestByQueue = new Map<string, (typeof snapshots)[number]>()
    for (const snapshot of snapshots) {
      if (!latestByQueue.has(snapshot.queue)) latestByQueue.set(snapshot.queue, snapshot)
    }

    // Beside the signature: the next two most played. With no signature yet,
    // the three most played stand in for it.
    const mostPlayed = championPool(performances, 4).map((entry) => entry.champion)
    const alsoPlays = await championTags(
      signature
        ? mostPlayed.filter((champion) => champion !== signature.champion).slice(0, 2)
        : mostPlayed.slice(0, 3),
    )

    const view = {
      gameName: player.gameName,
      tagLine: player.tagLine,
      title: style.title && MOMENTS[style.title].title,
      quote: style.quote,
      games,
      wins,
      losses: games - wins,
      avgScore: games === 0 ? 0 : performances.reduce((sum, row) => sum + row.score, 0) / games,
      mvps,
      signatureChamp: signature,
      signatureMinGames: SIGNATURE_MIN_GAMES,
      badges: [...badgeCounts]
        .sort((a, b) => b[1] - a[1])
        .map(([key, count]) => ({
          label: BADGES[key].label,
          emoji: BADGES[key].emoji,
          count,
        })),
      // Top rung per family only — otherwise the card grows for ever.
      milestones: topMilestones(milestones, mvps).map(milestoneLabel),
      ranks: [...latestByQueue.values()].map((snapshot) => {
        const peak = peakAbove(
          snapshots.filter((row) => row.queue === snapshot.queue),
          snapshot,
        )
        return {
          queue: QUEUE_LABELS[snapshot.queue] ?? snapshot.queue,
          rank: rankLabel(snapshot),
          lp: snapshot.lp,
          ...(peak ? { peak: rankLabel(peak) } : {}),
        }
      }),
      champions: championPool(performances),
      mainRole: mainRole(performances.map((row) => row.role)),
      alsoPlays,
      strengths: strongestAreas(breakdowns),
      strengthGames: breakdowns.length,
      opggUrl: opggProfileUrl(player.gameName, player.tagLine),
    }

    await interaction.editReply(replyOptions(await withBoardLink(guildId, player, await renderProfile(view))))
  },
}
