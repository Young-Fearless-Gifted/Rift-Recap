import { MOMENTS } from '../../src/features/momentRules.ts'
import { Card, DISPLAY, INK, Says, Split, WIDTH, YELLOW, picture } from '../lib/picture-parts.tsx'

export const alt = 'Rift Recap: your group’s games, recapped in Discord. Two sample moment cards, and the jester saying it only does hype.'
export const size = { width: WIDTH, height: 578 }
export const contentType = 'image/png'

/** What a link to the site unfolds into. Everyone on it is made up, on a private page's link too. */
export default function Image() {
  return picture(
    <Split
      left={510}
      cards={
        <div style={{ display: 'flex', alignItems: 'flex-start' }}>
          <Card champion="Jinx" name="Sample Bot" line="Won without dying" sub="11/0/7" ribbon={{ text: 'UNTOUCHABLE', color: MOMENTS.UNTOUCHABLE.color }} width={232} art={240} tilt={-5} covered={12} />
          <Card champion="Ahri" name="Sample Mid" line="6 solo kills" sub="12/4/6" ribbon={{ text: 'LEAVE ME ALONE', color: MOMENTS.LEAVE_ME_ALONE.color }} width={232} art={240} tilt={4} drop={44} overlap={8} />
        </div>
      }
    >
      <div style={{ display: 'flex', fontFamily: DISPLAY, fontSize: 78, lineHeight: 1.1, whiteSpace: 'nowrap', textShadow: `5px 5px 0 ${INK}` }}>Rift Recap</div>
      <div style={{ display: 'flex', margin: '6px 0 34px', fontSize: 39, lineHeight: 1.15, fontWeight: 700, color: YELLOW }}>Your group’s games, recapped in Discord</div>
      <Says line="I never call out a bad game. I only do hype." width={520} />
    </Split>,
    { height: size.height, headers: {} },
  )
}
