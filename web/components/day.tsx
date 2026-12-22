'use client'

import { useSyncExternalStore } from 'react'

const format = (at: string, timeZone?: string): string =>
  new Date(at).toLocaleDateString('en-US', { month: 'short', day: 'numeric', timeZone })

const never = () => () => {}

/**
 * "Dec 15", on the reader's calendar. The server runs on UTC, where a late
 * game in the Americas is already the next day, so its answer is only a
 * placeholder until the browser gives the real one.
 */
export function Day({ at }: { at: string }) {
  const day = useSyncExternalStore(never, () => format(at), () => format(at, 'UTC'))
  return <time dateTime={at}>{day}</time>
}
