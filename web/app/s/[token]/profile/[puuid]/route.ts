import { profileImage } from '../../../../../lib/card-image.tsx'

export const dynamic = 'force-dynamic'

/** The picture for `/profile`. Only the bot asks for it: the address holds the page's private link. */
export async function GET(_: Request, { params }: { params: Promise<{ token: string; puuid: string }> }): Promise<Response> {
  if (!process.env.DATABASE_URL) return new Response('Not found', { status: 404 })
  const { token, puuid } = await params
  const { cardForToken } = await import('../../../../../lib/board.ts')
  const card = await cardForToken(token, puuid)
  return card ? profileImage(card) : new Response('Not found', { status: 404 })
}
