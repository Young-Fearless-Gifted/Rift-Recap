'use client'

import { useState } from 'react'
import type { Board, MomentCard } from '../lib/board.ts'
import { inkOn } from '../../src/features/momentRules.ts'
import { championName, tileUrl } from '../lib/ddragon.ts'
import { Day } from './day.tsx'

/** Cards and gaps together, which fills whole rows at two, three, four or six across. */
const SPACES = 12

function Moment({ card }: { card: MomentCard }) {
  return (
    <li id={`moment-${card.number}`} className={card.gold ? 'moment gold' : 'moment'} title={card.gold ? 'Gold for as long as it is the record' : undefined}>
      <div className="art">
        <img src={tileUrl(card.champion, card.skin)} alt="" loading="lazy" />
        <span className="foil" aria-hidden />
        <span className="number-tag">No. {card.number}</span>
      </div>
      {card.times > 1 && <span className="times" title={`${card.player} has earned this ${card.times} times`}>×{card.times}</span>}
      <h3 className="ribbon" style={{ background: card.color, color: inkOn(card.color) }}>{card.title}</h3>
      <p><b>{card.line}</b></p>
      <p>{card.player} on {championName(card.champion)}</p>
      <p className="quiet">{card.detail} · <Day at={card.playedAt} /></p>
    </li>
  )
}

/** Every card anyone here has earned, and a gap for each kind nobody has yet. */
export function Binder({ cards, unearned }: { cards: readonly MomentCard[]; unearned: Board['unearned'] }) {
  const [owner, setOwner] = useState<string | null>(null)
  const [all, setAll] = useState(false)

  const counts = new Map<string, number>()
  for (const card of cards) counts.set(card.player, (counts.get(card.player) ?? 0) + 1)
  const owners = [...counts].sort((a, b) => a[0].localeCompare(b[0]))

  const theirs = owner ? cards.filter((card) => card.player === owner) : cards
  const gaps = owner ? [] : unearned
  const shown = all ? theirs : theirs.slice(0, Math.max(6, SPACES - gaps.length))
  const pick = (name: string | null) => () => {
    setOwner(name)
    setAll(false)
  }

  return (
    <>
      {owners.length > 1 && (
        <div className="owners" role="group" aria-label="Whose cards">
          <button type="button" aria-pressed={owner === null} onClick={pick(null)}>Everyone {cards.length}</button>
          {owners.map(([name, count]) => (
            <button key={name} type="button" aria-pressed={owner === name} onClick={pick(name)}>{name} {count}</button>
          ))}
        </div>
      )}
      <ul className="binder">
        {shown.map((card) => <Moment key={card.id} card={card} />)}
        {gaps.map(({ title, how }) => (
          <li key={title} className="moment gap"><h3>{title}</h3><p>{how}. Nobody has this yet.</p></li>
        ))}
      </ul>
      {shown.length < theirs.length && (
        <button type="button" className="button" onClick={() => setAll(true)}>Show all {theirs.length}</button>
      )}
    </>
  )
}
