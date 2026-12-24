/**
 * What goes out on a clock instead of after a game: the Sunday awards, and the
 * year in review on New Year's Eve. The scheduler asks on every tick.
 *
 * Each is marked as posted before it is sent, so a crash between the two costs
 * a post rather than sending it twice into a channel other people read.
 */
import { prisma } from '../db.ts'
import { pageOf, withBoardButton } from '../discord/boardLink.ts'
import { cheersOn, post } from '../discord/poster.ts'
import { renderWeeklyAwards, renderWrapped, withPicture } from '../discord/render/index.ts'
import { awardsPicture, wrappedPicture } from '../discord/render/pictures.ts'
import { logger } from '../logger.ts'
import { awardsDue, playersYear, wrapDue } from './awardRules.ts'
import { weeklyAwards } from './awards.ts'
import { WEEK_MS } from './season.ts'
import { wrapped } from './wrapped.ts'

/** Returns how many servers were posted to. */
export async function postWeeklyAwards(now: number = Date.now()): Promise<number> {
  const guilds = await prisma.guild.findMany({ select: { id: true, reportChannelId: true, awardsPostedAt: true } })

  let posted = 0
  for (const guild of guilds) {
    if (!awardsDue(new Date(now), guild.awardsPostedAt)) continue
    await prisma.guild.update({ where: { id: guild.id }, data: { awardsPostedAt: new Date(now) } })
    if (!guild.reportChannelId) continue

    await countCheers(guild.id, now)
    const week = await weeklyAwards(guild.id, now)
    // A quiet week earns no post at all, rather than an empty awards card.
    if (week.awards.length === 0) continue

    const picture = awardsPicture(await pageOf(guild.id), now, week)
    const card = await withPicture(picture, () => renderWeeklyAwards(week))
    if (await post(guild.reportChannelId, await withBoardButton(guild.id, 'week', card), { cheer: true })) posted += 1
    logger.info({ guildId: guild.id, awards: week.awards.length }, 'weekly awards posted')
  }
  return posted
}

/** The whole server's year, once, on New Year's Eve. */
export async function postYearWraps(now: number = Date.now()): Promise<number> {
  const year = playersYear(new Date(now))
  const guilds = await prisma.guild.findMany({ select: { id: true, reportChannelId: true, wrappedYear: true } })

  let posted = 0
  for (const guild of guilds) {
    if (!wrapDue(new Date(now), guild.wrappedYear)) continue
    await prisma.guild.update({ where: { id: guild.id }, data: { wrappedYear: year } })
    const view = guild.reportChannelId ? await wrapped(guild.id, year) : null
    if (!guild.reportChannelId || !view) continue

    const card = await withPicture(wrappedPicture(await pageOf(guild.id), view), () => renderWrapped(view))
    if (await post(guild.reportChannelId, await withBoardButton(guild.id, 'cards', card), { cheer: true })) posted += 1
    logger.info({ guildId: guild.id, year }, 'year in review posted')
  }
  return posted
}

/**
 * Count the reactions on the week's own posts and write them down, for the
 * Crowd Favorite. The site draws the awards and cannot ask Discord itself.
 */
async function countCheers(guildId: string, now: number): Promise<void> {
  const since = new Date(now - WEEK_MS)
  const [cards, reports, members] = await Promise.all([
    prisma.moment.findMany({
      where: { guildId, createdAt: { gte: since }, messageId: { not: null } },
      select: { id: true, puuid: true, channelId: true, messageId: true },
    }),
    prisma.squadGame.findMany({
      where: { guildId, reportMessageId: { not: null }, match: { startedAt: { gte: since } } },
      select: { matchId: true, reportChannelId: true, reportMessageId: true },
    }),
    prisma.guildMember.findMany({ where: { guildId }, select: { puuid: true, discordUserId: true } }),
  ])

  for (const { id, puuid, channelId, messageId } of cards) {
    const people = channelId && messageId ? await cheersOn(channelId, messageId) : null
    if (!people) continue
    // Cheering for your own card does not make a crowd.
    const owner = members.find((member) => member.puuid === puuid)?.discordUserId
    await prisma.moment.update({ where: { id }, data: { cheers: people.size - (owner && people.has(owner) ? 1 : 0) } })
  }
  for (const { matchId, reportChannelId, reportMessageId } of reports) {
    const people = reportChannelId && reportMessageId ? await cheersOn(reportChannelId, reportMessageId) : null
    if (people) {
      await prisma.squadGame.update({ where: { guildId_matchId: { guildId, matchId } }, data: { cheers: people.size } })
    }
  }
}
