'use client'

import { useRouter } from 'next/navigation'
import { useEffect, useState } from 'react'

const REFRESH_MS = 60_000
const TICK_MS = 5_000

/**
 * Keeps an open page current. `at` is when the server read the data, so the time
 * shown only moves when the numbers really were read again.
 *
 * It asks for the page's status first. Refreshing while offline or while the
 * database is down would swap a good page for an error that never refreshes
 * again. A 404 does go through, so a link that was turned off stops showing.
 */
export function AutoRefresh({ at }: { at: string }) {
  const router = useRouter()
  const [time, setTime] = useState<string | null>(null)

  // Only the browser knows the reader's time zone.
  useEffect(() => {
    setTime(new Date(at).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' }))
  }, [at])

  useEffect(() => {
    let last = Date.now()
    const check = async () => {
      if (document.hidden || Date.now() - last < REFRESH_MS) return
      last = Date.now()
      const page = await fetch(location.pathname, { method: 'HEAD', cache: 'no-store' }).catch(() => null)
      if (page?.ok || page?.status === 404) router.refresh()
    }
    const timer = setInterval(check, TICK_MS)
    document.addEventListener('visibilitychange', check)
    return () => {
      clearInterval(timer)
      document.removeEventListener('visibilitychange', check)
    }
  }, [router])

  return <p className="note">Updates every minute{time && `. Last updated ${time}`}</p>
}
