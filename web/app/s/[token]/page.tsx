import type { Metadata } from 'next'
import { notFound } from 'next/navigation'
import { AutoRefresh } from '../../../components/auto-refresh.tsx'
import { BoardView } from '../../../components/board-view.tsx'
import { Hero } from '../../../components/hero.tsx'
import type { Board } from '../../../lib/board.ts'
import { casterLines } from '../../../lib/caster.ts'
import { patch } from '../../../lib/ddragon.ts'

export const dynamic = 'force-dynamic'
export const metadata: Metadata = {
  title: 'Leaderboard',
  robots: { index: false, follow: false },
  referrer: 'no-referrer',
}

/**
 * Loaded only here, and only when there is a database, so the public pages
 * build and run without one. Until then every private link is a dead one.
 */
async function findBoard(token: string): Promise<Board | null> {
  if (!process.env.DATABASE_URL) return null
  const { boardForToken } = await import('../../../lib/board.ts')
  return boardForToken(token)
}

export default async function ServerPage({ params }: { params: Promise<{ token: string }> }) {
  const [board, version] = await Promise.all([findBoard((await params).token), patch()])
  if (!board) notFound()

  return (
    <>
      <Hero
        lines={casterLines(board)}
        aside={board.discordUrl && <a className="button" href={board.discordUrl}>Open in Discord</a>}
      >
        <h1>{board.name}</h1>
        <AutoRefresh at={new Date().toISOString()} />
      </Hero>
      <BoardView board={board} patch={version} />
    </>
  )
}
