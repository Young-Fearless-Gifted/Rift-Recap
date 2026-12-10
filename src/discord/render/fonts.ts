/**
 * Inter, loaded once and shared by everything satori draws.
 *
 * Shipped as a dependency rather than committed to the repo, and read from
 * disk at first render — a production install has it, because `@fontsource/inter`
 * is a dependency and not a devDependency.
 */
import { readFile } from 'node:fs/promises'
import { createRequire } from 'node:module'

const require = createRequire(import.meta.url)

export type Font = { name: string; data: Buffer; weight: 400 | 600 | 700; style: 'normal' }

let fonts: readonly Font[] | null = null

export async function loadFonts(): Promise<readonly Font[]> {
  if (fonts) return fonts

  const file = (weight: number): string =>
    require.resolve(`@fontsource/inter/files/inter-latin-${weight}-normal.woff`)

  fonts = [
    { name: 'Inter', data: await readFile(file(400)), weight: 400, style: 'normal' },
    { name: 'Inter', data: await readFile(file(600)), weight: 600, style: 'normal' },
    { name: 'Inter', data: await readFile(file(700)), weight: 700, style: 'normal' },
  ]
  return fonts
}
