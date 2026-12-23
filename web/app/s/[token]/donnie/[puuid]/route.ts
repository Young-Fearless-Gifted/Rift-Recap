import { donnieImage } from '../../../../../lib/donnie-image.tsx'

export const dynamic = 'force-dynamic'

/** The picture for `/donnie`. Only the bot asks for it, and only it knows who Donnie is. */
export async function GET(_: Request, { params }: { params: Promise<{ token: string; puuid: string }> }): Promise<Response> {
  if (!process.env.DATABASE_URL) return new Response('Not found', { status: 404 })
  const { token, puuid } = await params
  const { donnieForToken } = await import('../../../../../lib/board.ts')
  const card = await donnieForToken(token, puuid)
  return (card && (await donnieImage(card))) ?? new Response('Not found', { status: 404 })
}
