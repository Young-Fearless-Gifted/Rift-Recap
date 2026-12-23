/** Which picture answers which address. The bot builds the addresses with `pictureUrl`. */
import type { ImageResponse } from 'next/og'
import type { PictureKind } from '../../src/discord/render/tokens.ts'
import { donnieCard } from '../../src/features/donnie.ts'
import { duoCard, stackView } from '../../src/features/duo.ts'
import { lastGame } from '../../src/features/lastGame.ts'
import { playerCard } from '../../src/features/playerCard.ts'
import { currentRecords } from '../../src/features/records.ts'
import { sessionRecapData } from '../../src/sessions/recap.ts'
import { guildIdOf } from './board.ts'
import { profileImage } from './card-image.tsx'
import { duoImage, rateImage, recapImage, recordsImage, stackImage } from './command-images.tsx'
import { donnieImage } from './donnie-image.tsx'

type Draw = (guildId: string, ids: readonly string[]) => Promise<ImageResponse | null>

/** Draws what was found, or nothing when there was nothing. */
const from = async <T>(found: Promise<T | null>, draw: (data: T) => Promise<ImageResponse | null>) => {
  const data = await found
  return data && draw(data)
}

const DRAW: Record<PictureKind, Draw> = {
  profile: (guildId, [puuid = '']) => from(playerCard(guildId, puuid), profileImage),
  donnie: (guildId, [puuid = '']) => from(donnieCard(guildId, puuid), donnieImage),
  rate: (guildId, [puuid = '']) => from(lastGame(guildId, puuid), rateImage),
  duo: (guildId, [a, b]) => from(duoCard(guildId, a && b ? [a, b] : undefined), duoImage),
  stack: (guildId, [page]) => from(stackView(guildId, Number(page) || 0), stackImage),
  records: (guildId) => from(currentRecords(guildId), recordsImage),
  recap: (guildId, [sessionId = '']) =>
    from(sessionRecapData(sessionId), async (night) => (night.guildId === guildId ? recapImage(night) : null)),
}

/** Null for a dead link, an address that means nothing, or nothing to draw. */
export async function drawPicture(token: string, kind: string, ids: readonly string[]): Promise<ImageResponse | null> {
  if (!Object.hasOwn(DRAW, kind)) return null
  const guildId = await guildIdOf(token)
  return guildId ? DRAW[kind as PictureKind](guildId, ids) : null
}
