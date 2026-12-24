import type { Metadata } from 'next'
import { Barlow, Dela_Gothic_One } from 'next/font/google'
import Link from 'next/link'
import type { ReactNode } from 'react'
import { RIOT_DISCLAIMER } from '../../src/discord/render/tokens.ts'
import './globals.css'

const body = Barlow({ subsets: ['latin'], weight: ['400', '500', '700'], variable: '--body' })
const display = Dela_Gothic_One({ subsets: ['latin'], weight: '400', variable: '--display' })

export const metadata: Metadata = {
  title: { default: 'Rift Recap', template: '%s · Rift Recap' },
  description: 'A Discord bot that recaps the League of Legends games your friend group plays.',
}

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en" className={`${body.variable} ${display.variable}`}>
      <body>
        <div className="top"><Link href="/">Rift Recap</Link></div>
        <main>{children}</main>
        <footer>
          <div className="wrap">
            <nav aria-label="Site">
              <Link href="/terms">Terms</Link>
              <Link href="/privacy">Privacy</Link>
              <a href="https://github.com/Young-Fearless-Gifted/Rift-Recap">Source</a>
            </nav>
            <p>{RIOT_DISCLAIMER}</p>
          </div>
        </footer>
      </body>
    </html>
  )
}
