import type { ReactNode } from 'react'
import { Jester } from './jester.tsx'

/** The avatar at the size of a page: a two-colour hood with the jester hanging out of it. */
export function Hero({ children, aside, lines }: { children: ReactNode; aside?: ReactNode; lines: readonly string[] }) {
  return (
    <header className="hero">
      <div className="hood">
        <div className="hood-main">{children}</div>
        {aside && <div className="hood-side">{aside}</div>}
      </div>
      <svg className="hem" viewBox="0 0 100 10" preserveAspectRatio="none" aria-hidden>
        {/* The right half starts a hair early, under the left, so no light shows at the seam. */}
        <path className="hem-right" d="M67.8 0H100V1C88 0 76 4 68 10H67.8Z" />
        <path className="hem-left" d="M0 0H68V10C52 5 24 1 0 5Z" />
      </svg>
      <Jester lines={lines} />
    </header>
  )
}
