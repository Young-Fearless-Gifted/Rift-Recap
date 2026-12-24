'use client'

import { useEffect, useRef, useState, type CSSProperties, type PointerEvent, type ReactNode } from 'react'

/** How far a card leans toward the pointer, in degrees. */
const LEAN = 9

/**
 * A trading card that tilts under the pointer and turns over when pressed.
 * A link to its id, like the one on the bot's `/profile` card, opens the page
 * with the card already turned.
 */
export function PlayerCard({ id, name, frame, front, back }: {
  id: string
  name: string
  /** What fills the frame they unlocked, or null for a plain card. */
  frame: string | null
  front: ReactNode
  back: ReactNode
}) {
  const [turned, setTurned] = useState(false)
  const card = useRef<HTMLDivElement>(null)

  useEffect(() => {
    const open = () => {
      if (decodeURIComponent(location.hash.slice(1)) === id) setTurned(true)
    }
    open()
    addEventListener('hashchange', open)
    return () => removeEventListener('hashchange', open)
  }, [id])

  const lean = (event: PointerEvent) => {
    const at = card.current
    if (!at || event.pointerType !== 'mouse') return
    const box = at.getBoundingClientRect()
    const x = (event.clientX - box.left) / box.width
    const y = (event.clientY - box.top) / box.height
    at.style.setProperty('--lean-x', `${(0.5 - y) * LEAN}deg`)
    at.style.setProperty('--lean-y', `${(x - 0.5) * LEAN}deg`)
    at.style.setProperty('--shine', `${x * 100}%`)
  }
  const settle = () => {
    for (const property of ['--lean-x', '--lean-y', '--shine']) card.current?.style.removeProperty(property)
  }

  return (
    <li
      id={id}
      className={frame ? 'slot framed' : 'slot'}
      style={frame ? ({ '--frame': frame } as CSSProperties) : undefined}
      onPointerMove={lean}
      onPointerLeave={settle}
    >
      <div
        ref={card}
        className={turned ? 'card turned' : 'card'}
        onClick={(event) => {
          if (!(event.target as Element).closest('a, button')) setTurned(!turned)
        }}
      >
        <div className="side front" inert={turned}>
          {front}
          <button type="button" className="turn" aria-label={`Turn over ${name}’s card`} onClick={() => setTurned(true)}>
            Turn over
          </button>
        </div>
        <div className="side back" inert={!turned}>
          {back}
          <button type="button" className="turn" aria-label={`Turn ${name}’s card back`} onClick={() => setTurned(false)}>
            Turn back
          </button>
        </div>
      </div>
    </li>
  )
}
