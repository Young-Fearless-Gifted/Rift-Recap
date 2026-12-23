import { MessageFlags, SlashCommandBuilder } from 'discord.js'
import { prisma } from '../../db.ts'
import { lastGame } from '../../features/lastGame.ts'
import { matchSummary } from '../../riot/schemas.ts'
import { scoreLobby } from '../../matches/scoreLeague.ts'
import type { BadgeKey } from '../../matches/badges.ts'
import { pageOf, withBoardLink } from '../boardLink.ts'
import { replyOptions } from '../poster.ts'
import { buildIdsOf, describeBuild } from '../render/build.ts'
import { renderRate, withPicture } from '../render/index.ts'
import { ratePicture } from '../render/pictures.ts'
import { opggProfileUrl } from '../render/tokens.ts'
import type { Command } from './index.ts'

/** Postgres only — no Riot call, so it answers instantly. */
export const rate: Command = {
  data: new SlashCommandBuilder()
    .setName('rate')
    .setDescription("Show someone's performance score for their last game")
    .addUserOption((option) =>
      option.setName('user').setDescription('Whose last game (defaults to you)'),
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

    const performance = await prisma.performance.findFirst({
      where: { puuid: membership.puuid },
      orderBy: { match: { startedAt: 'desc' } },
      include: { match: true, player: true },
    })
    if (!performance) {
      await interaction.reply({
        content: 'No scored games yet. The poller will pick up the next one.',
        flags: MessageFlags.Ephemeral,
      })
      return
    }

    // Deferred because the container resolves a Data Dragon version first.
    await interaction.deferReply()

    const parsed = matchSummary.safeParse(performance.match.raw)
    const scored = parsed.success ? scoreLobby(parsed.data).get(performance.puuid) : undefined
    // A historical row can still hold the original formula's score until rescored.
    const scoring = scored && Math.abs(scored.score - performance.score) < 1e-6
      ? scored.breakdown
      : undefined
    const participant = parsed.success
      ? parsed.data.info.participants.find((p) => p.puuid === performance.puuid)
      : undefined
    const build = participant ? await describeBuild(buildIdsOf(participant)) : null

    const view = {
      gameName: performance.player.gameName,
      tagLine: performance.player.tagLine,
      champion: performance.champion,
      role: performance.role,
      win: performance.win,
      kills: performance.kills,
      deaths: performance.deaths,
      assists: performance.assists,
      score: performance.score,
      scoring,
      badge: performance.badge as BadgeKey | 'MVP' | null,
      isMvp: performance.isMvp,
      killParticipation: performance.killParticipation,
      damageShare: performance.damageShare,
      csPerMinute: performance.csPerMinute,
      visionPerMinute: performance.visionPerMinute,
      startedAt: performance.match.startedAt,
      queueId: performance.match.queueId,
      build,
      opggUrl: opggProfileUrl(performance.player.gameName, performance.player.tagLine),
    }

    const [page, game] = await Promise.all([pageOf(guildId), lastGame(guildId, membership.puuid)])
    const reply = await withPicture(
      game && ratePicture(page, membership.puuid, game, view),
      () => renderRate(view),
    )
    await interaction.editReply(replyOptions(await withBoardLink(guildId, performance.player, reply)))
  },
}
