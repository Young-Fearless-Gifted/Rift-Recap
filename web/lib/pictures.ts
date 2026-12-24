/** Which picture answers which address. The bot builds the addresses with `pictureUrl`. */
import type { ImageResponse } from 'next/og'
import type { PictureKind } from '../../src/discord/render/tokens.ts'
import { weeklyAwards } from '../../src/features/awards.ts'
import { duoCard, stackView } from '../../src/features/duo.ts'
import { lastGame } from '../../src/features/lastGame.ts'
import { playerCard } from '../../src/features/playerCard.ts'
import { rankUpCard } from '../../src/features/rankUp.ts'
import { currentRecords } from '../../src/features/records.ts'
import { roadCard } from '../../src/features/road.ts'
import { wrapped } from '../../src/features/wrapped.ts'
import { squadReportView } from '../../src/matches/squadReport.ts'
import { sessionRecapView } from '../../src/sessions/recap.ts'
import { guildIdOf } from './board.ts'
import { profileImage } from './card-image.tsx'
import { duoImage, rateImage, recordsImage, stackImage, wrappedImage } from './command-images.tsx'
import { awardsImage, recapImage, reportImage } from './post-images.tsx'
import { rankUpImage, roadImage } from './road-image.tsx'

type Draw = (guildId: string, ids: readonly string[]) => Promise<ImageResponse | null>

/** Draws what was found, or nothing when there was nothing. */
const from = async <T>(found: Promise<T | null>, draw: (data: T) => Promise<ImageResponse | null>) => {
  const data = await found
  return data && draw(data)
}

/** Nothing, for an address with something else where the number goes. */
const NOTHING = Promise.resolve(null)
const [YEAR, MOMENT] = [/^\d{4}$/, /^\d{13}$/]

const DRAW: Record<PictureKind, Draw> = {
  profile: (guildId, [puuid = '']) => from(playerCard(guildId, puuid), profileImage),
  road: (guildId, [puuid = '']) => from(roadCard(guildId, puuid), roadImage),
  donnie: (guildId, [puuid = '']) => from(roadCard(guildId, puuid, 'donnie'), roadImage),
  rate: (guildId, [puuid = '']) => from(lastGame(guildId, puuid), rateImage),
  duo: (guildId, [a, b]) => from(duoCard(guildId, a && b ? [a, b] : undefined), duoImage),
  stack: (guildId, [page]) => from(stackView(guildId, Number(page) || 0), stackImage),
  records: (guildId) => from(currentRecords(guildId), recordsImage),
  wrapped: (guildId, [year = '', puuid]) => from(YEAR.test(year) ? wrapped(guildId, Number(year), puuid) : NOTHING, wrappedImage),
  report: (guildId, [matchId = '']) => from(squadReportView(guildId, matchId), reportImage),
  recap: (guildId, [sessionId = '']) =>
    from(sessionRecapView(sessionId), async (night) => (night.guildId === guildId ? recapImage(night) : null)),
  rankup: (guildId, [puuid = '', queue = '']) => from(rankUpCard(guildId, puuid, queue), rankUpImage),
  awards: (guildId, [at = '']) => from(MOMENT.test(at) ? weeklyAwards(guildId, Number(at)) : NOTHING, awardsImage),
}

/** Null for a dead link, an address that means nothing, or nothing to draw. */
export async function drawPicture(token: string, kind: string, ids: readonly string[]): Promise<ImageResponse | null> {
  if (!Object.hasOwn(DRAW, kind)) return null
  const guildId = await guildIdOf(token)
  return guildId ? DRAW[kind as PictureKind](guildId, ids) : null
}
