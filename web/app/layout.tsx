import type { Metadata } from 'next'
import { Barlow, Barlow_Condensed } from 'next/font/google'
import Link from 'next/link'
import type { ReactNode } from 'react'
import { RIOT_DISCLAIMER } from '../../src/discord/render/tokens.ts'
import './globals.css'

const body = Barlow({ subsets: ['latin'], weight: ['400', '500', '600'], variable: '--body' })
const display = Barlow_Condensed({ subsets: ['latin'], weight: ['600', '700'], variable: '--display' })

export const metadata: Metadata = {
  title: { default: 'Rift Recap', template: '%s · Rift Recap' },
  description: 'A Discord bot that recaps your friend group’s ranked League of Legends games.',
}

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en" className={`${body.variable} ${display.variable}`}>
      <body>
        <header className="top"><Link href="/">Rift Recap</Link></header>
        <main>{children}</main>
        <footer>
          <nav aria-label="Site">
            <Link href="/terms">Terms</Link>
            <Link href="/privacy">Privacy</Link>
            <a href="https://github.com/Young-Fearless-Gifted/Rift-Recap">Source</a>
          </nav>
          <p>{RIOT_DISCLAIMER}</p>
        </footer>
      </body>
    </html>
  )
}
