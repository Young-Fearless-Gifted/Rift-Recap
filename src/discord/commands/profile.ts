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
import { QUEUE_LABELS, RANKED_QUEUES } from '../../features/rank.ts'
import { replyOptions } from '../poster.ts'
import { renderProfile } from '../render/index.ts'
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

    const [player, performances, milestones, snapshots] = await Promise.all([
      prisma.player.findUniqueOrThrow({
        where: { puuid },
        select: { gameName: true, tagLine: true },
      }),
      prisma.performance.findMany({
        where: { puuid },
        select: { win: true, score: true, isMvp: true, badge: true, champion: true },
      }),
      milestonesOf(guildId, puuid),
      prisma.rankSnapshot.findMany({
        where: { puuid, queue: { in: [...RANKED_QUEUES] } },
        orderBy: { capturedAt: 'desc' },
        select: { queue: true, tier: true, division: true, lp: true },
      }),
    ])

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

    const view = {
      gameName: player.gameName,
      tagLine: player.tagLine,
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
      ranks: [...latestByQueue.values()].map((snapshot) => ({
        queue: QUEUE_LABELS[snapshot.queue] ?? snapshot.queue,
        rank: `${snapshot.tier.charAt(0)}${snapshot.tier.slice(1).toLowerCase()} ${snapshot.division}`,
        lp: snapshot.lp,
      })),
    }

    await interaction.editReply(replyOptions(await renderProfile(view)))
  },
}
