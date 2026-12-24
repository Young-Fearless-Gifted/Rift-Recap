import type { ImageResponse } from 'next/og'
import { list } from '../../src/discord/render/tokens.ts'
import { AWARDS_TIME_ZONE } from '../../src/features/awardRules.ts'
import { FRAMES, frameAt } from '../../src/features/frameRules.ts'
import { MOMENTS, inkOn } from '../../src/features/momentRules.ts'
import type { PlayerCard } from '../../src/features/playerCard.ts'
import type { MomentDetail } from './board.ts'
import { championName } from './ddragon.ts'
import { Bar, Card, DISPLAY, INK, Split, YELLOW, fill, fit, picture } from './picture-parts.tsx'

const day = (at: string): string =>
  new Date(at).toLocaleDateString('en-US', { month: 'short', day: 'numeric', timeZone: AWARDS_TIME_ZONE })

/**
 * A moment card, in front of its own colour. The card says what they did, so
 * the other half says how rare that is and what the game was like.
 */
export async function cardImage(card: MomentDetail): Promise<ImageResponse> {
  const ink = inkOn(card.color)
  const rarity = card.inServer === 1
    ? 'The first one in this server'
    : `One of ${card.inServer <= 5 ? 'only ' : ''}${card.inServer} in this server`
  const with_ = card.friends.length > 0 ? `With ${list(card.friends)}` : null

  return picture(
    <Split
      left={506}
      color={card.color}
      cards={
        <div style={{ display: 'flex', position: 'relative' }}>
          <Card champion={card.champion} skin={card.skin} gold={card.gold} name={card.player} line={card.line} sub={championName(card.champion)} ribbon={{ text: card.title.toUpperCase(), color: card.color }} tag={`No. ${card.number}`} width={392} art={378} tilt={-3} />
          {card.times > 1 && (
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', position: 'absolute', top: -26, left: -26, width: 82, height: 82, borderRadius: 41, background: YELLOW, color: INK, border: `5px solid ${INK}`, fontSize: 36, fontWeight: 700 }}>{`×${card.times}`}</div>
          )}
        </div>
      }
    >
      <div style={{ display: 'flex', fontSize: 29, fontWeight: 700 }}>{day(card.playedAt)}</div>
      <div style={{ display: 'flex', fontFamily: DISPLAY, fontSize: fit(card.title.toUpperCase(), 506, 74), lineHeight: 1.15, whiteSpace: 'nowrap' }}>{card.title.toUpperCase()}</div>
      <div style={{ display: 'flex', marginTop: 4, fontSize: 34, lineHeight: 1.2, fontWeight: 700 }}>{card.gold ? 'Still the record to beat' : rarity}</div>
      {card.story && <div style={{ display: 'flex', marginTop: 26, fontSize: 30, lineHeight: 1.25, fontWeight: 500 }}>{card.story}</div>}
      <div style={{ display: 'flex', flexDirection: 'column', marginTop: 26, fontSize: 27, lineHeight: 1.3, fontWeight: 700 }}>
        <div style={{ display: 'flex' }}>{card.detail}</div>
        {with_ && <div style={{ display: 'flex' }}>{with_}</div>}
      </div>
      {card.quote && <div style={{ display: 'flex', marginTop: 28, paddingLeft: 20, borderLeft: `6px solid ${ink}`, fontSize: 32, lineHeight: 1.25, fontWeight: 500 }}>{`“${card.quote}”`}</div>}
    </Split>,
    { headers: { 'Cache-Control': 'public, max-age=3600', 'X-Robots-Tag': 'noindex' } },
  )
}

/** `/profile`: their card, the moments they have and have not collected, and their quests. */
export async function profileImage(card: PlayerCard): Promise<ImageResponse> {
  const title = card.title && { text: MOMENTS[card.title].title.toUpperCase(), color: MOMENTS[card.title].color }
  const quote = card.quote && `“${card.quote}”`
  const owned = card.collection.filter((entry) => entry.count > 0)
  const missing = card.collection.filter((entry) => entry.count === 0)
  // A big collection is set smaller, or it runs into the quests.
  const [size, padding, gap] = owned.length > 8 ? [19, '3px 10px 4px', 7] : [23, '4px 13px 6px', 9]
  const looking = missing.slice(0, owned.length > 8 ? 4 : 6)
  const more = missing.length - looking.length

  return picture(
    <Split left={473} cards={<Card champion={card.champion} skin={card.skin} frame={card.frame} name={card.gameName} sub={card.rank} quote={quote} ribbon={title} width={372} art={quote ? 352 : 410} tilt={-2.5} />}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', fontFamily: DISPLAY, fontSize: 36 }}>
        <div style={{ display: 'flex' }}>Collection</div>
        <div style={{ display: 'flex', fontSize: 30, color: YELLOW }}>{`${owned.length} of ${card.collection.length}`}</div>
      </div>
      {owned.length > 0 && (
        <div style={{ display: 'flex', flexWrap: 'wrap', gap, marginTop: 14 }}>
          {owned.map(({ kind, count }) => (
            <div key={kind} style={{ display: 'flex', padding, borderRadius: 11, fontSize: size, fontWeight: 700, background: MOMENTS[kind].color, color: inkOn(MOMENTS[kind].color), border: `3px solid ${INK}` }}>
              {`${MOMENTS[kind].title}${count > 1 ? ` ×${count}` : ''}`}
            </div>
          ))}
        </div>
      )}
      {missing.length > 0 && (
        <div style={{ display: 'flex', marginTop: 14, fontSize: 23, lineHeight: 1.3, fontWeight: 500, color: '#f3cdd3' }}>
          {`Still to find: ${looking.map(({ kind }) => MOMENTS[kind].title).join(', ')}${more > 0 ? ` and ${more} more` : ''}`}
        </div>
      )}
      <div style={{ display: 'flex', marginTop: 28, fontFamily: DISPLAY, fontSize: 36 }}>Quests</div>
      {card.quests.length === 0 && <div style={{ display: 'flex', marginTop: 12, fontSize: 28, fontWeight: 500 }}>Every quest is done</div>}
      {card.quests.map((quest) => {
        const frame = frameAt(quest.key, quest.need)
        return (
          <div key={quest.label} style={{ display: 'flex', alignItems: 'center', marginTop: 12 }}>
            <div style={{ display: 'flex', flexDirection: 'column', flex: 1 }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 26, fontWeight: 700 }}>
                <div style={{ display: 'flex' }}>{quest.label}</div>
                <div style={{ display: 'flex' }}>{`${quest.have}/${quest.need}`}</div>
              </div>
              <Bar have={quest.have} need={quest.need} />
            </div>
            {/* What it pays out: the frame, small, around an empty card. */}
            {frame && (
              <div style={{ display: 'flex', width: 50, height: 62, marginLeft: 18, padding: 7, borderRadius: 12, ...fill(FRAMES[frame].fill), boxShadow: '0 0 0 3px #fff' }}>
                <div style={{ display: 'flex', flex: 1, background: '#fff', border: `3px solid ${INK}`, borderRadius: 6 }} />
              </div>
            )}
          </div>
        )
      })}
      {card.quests.some((quest) => frameAt(quest.key, quest.need)) && (
        <div style={{ display: 'flex', marginTop: 12, fontSize: 21, fontWeight: 500, color: '#f3cdd3' }}>A finished quest unlocks its frame. Put it on with /card.</div>
      )}
    </Split>,
  )
}
