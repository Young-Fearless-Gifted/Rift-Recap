export const dynamic = 'force-dynamic'

/** The picture for a command. Only the bot asks for one: the address holds the page's private link. */
export async function GET(
  _: Request,
  { params }: { params: Promise<{ token: string; picture: string; ids?: string[] }> },
): Promise<Response> {
  if (!process.env.DATABASE_URL) return new Response('Not found', { status: 404 })
  const { token, picture, ids = [] } = await params
  const { drawPicture } = await import('../../../../../lib/pictures.ts')
  return (await drawPicture(token, picture, ids)) ?? new Response('Not found', { status: 404 })
}
