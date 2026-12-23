import { cardImage } from '../../../lib/card-image.tsx'

export const dynamic = 'force-dynamic'

/** The picture of one moment card, for the bot to post. The id is random and names no server. */
export async function GET(_: Request, { params }: { params: Promise<{ id: string }> }): Promise<Response> {
  if (!process.env.DATABASE_URL) return new Response('Not found', { status: 404 })
  const { momentById } = await import('../../../lib/board.ts')
  const card = await momentById((await params).id)
  return card ? cardImage(card) : new Response('Not found', { status: 404 })
}
