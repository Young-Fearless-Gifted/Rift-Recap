'use client'

import { useEffect, useState } from 'react'

const MINUTE = 60_000

function timeLeft(ms: number): string {
  const minutes = Math.floor(ms / MINUTE)
  const [days, hours] = [Math.floor(minutes / 1_440), Math.floor(minutes / 60) % 24]
  if (days > 0) return `${days}d ${hours}h`
  return hours > 0 ? `${hours}h ${minutes % 60}m` : `${minutes}m`
}

/** Counts down to the weekly awards the bot posts on Sunday. */
export function AwardsClock({ at }: { at: string }) {
  const [left, setLeft] = useState<number | null>(null)

  useEffect(() => {
    const tick = () => setLeft(Date.parse(at) - Date.now())
    tick()
    const timer = setInterval(tick, MINUTE / 2)
    return () => clearInterval(timer)
  }, [at])

  return (
    <>
      Weekly awards post in Discord{' '}
      <strong>{left === null ? 'on Sunday' : left < MINUTE ? 'any minute now' : `in ${timeLeft(left)}`}</strong>
    </>
  )
}
