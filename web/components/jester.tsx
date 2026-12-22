'use client'

import { useState } from 'react'

/** The bot's own face, from its Discord avatar. Poke it and it says the next line. */
export function Jester({ lines }: { lines: readonly string[] }) {
  const [turn, setTurn] = useState(0)
  const next = () => setTurn(turn + 1)

  return (
    <div className="stage">
      <div className="bubble">
        <p aria-live="polite">{lines[turn % lines.length]}</p>
        {lines.length > 1 && <button type="button" onClick={next}>What else?</button>}
      </div>
      {/* The key restarts the laugh on every poke. The button above says the same to a screen reader. */}
      <img
        key={turn}
        className={turn === 0 ? 'jester' : 'jester laughing'}
        src="/jester.png"
        alt=""
        width={237}
        height={336}
        onClick={next}
      />
    </div>
  )
}
