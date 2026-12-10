import { describe, expect, it, vi } from 'vitest'
import { participant } from './factories.ts'

// build.ts reaches logger -> env and the emoji lookup -> Discord. The text
// rules are pure, so both are stubbed out.
vi.mock('../src/logger.ts', () => ({
  logger: { warn: vi.fn(), error: vi.fn(), info: vi.fn(), debug: vi.fn() },
}))
vi.mock('../src/discord/emoji.ts', () => ({ appEmojis: () => Promise.resolve(new Map()) }))

const { buildIdsOf, buildText } = await import('../src/discord/render/build.ts')
const { emojiNameFor } = await import('../src/discord/render/gameData.ts')

const piece = (name: string, kind: 'i' | 'r' | 's', id: number) => ({
  name,
  iconUrl: `https://example.test/${id}.png`,
  emojiName: emojiNameFor(name, kind, id),
  uploadable: true,
})

const data = {
  items: new Map([
    [3031, piece('Infinity Edge', 'i', 3031)],
    [6672, piece('Kraken Slayer', 'i', 6672)],
    [3340, piece('Stealth Ward', 'i', 3340)],
  ]),
  spells: new Map([[4, piece('Flash', 's', 4)], [14, piece('Ignite', 's', 14)]]),
  runes: new Map([[8112, piece('Electrocute', 'r', 8112)], [8200, piece('Sorcery', 'r', 8200)]]),
}

const ids = {
  keystone: 8112,
  secondaryTree: 8200,
  spells: [4, 14],
  items: [6672, 3031],
  trinket: 3340,
}

describe('build ids', () => {
  it('drops empty slots and keeps the trinket apart', () => {
    const p = participant({
      item0: 6672, item1: 0, item2: 3031, item3: 0, item4: 0, item5: 0, item6: 3340,
      summoner1Id: 4, summoner2Id: 14,
      perks: { styles: [
        { style: 8100, selections: [{ perk: 8112 }, { perk: 8143 }] },
        { style: 8200, selections: [{ perk: 8226 }] },
      ] },
    })
    expect(buildIdsOf(p)).toEqual(ids)
  })

  it('copes with a game stored before builds were read', () => {
    expect(buildIdsOf(participant())).toEqual({ spells: [], items: [] })
  })
})

describe('build text', () => {
  it('falls back to names when no icons are uploaded', () => {
    expect(buildText(ids, data, new Map())).toBe(
      '**Build**\n**Electrocute** · Sorcery · Flash + Ignite\nKraken Slayer · Infinity Edge · Stealth Ward',
    )
  })

  it('draws icons once every piece in a row has one', () => {
    const emojis = new Map(
      [...data.items.values(), ...data.spells.values(), ...data.runes.values()].map((p) => [
        p.emojiName,
        `<:${p.emojiName}:1>`,
      ]),
    )
    const text = buildText(ids, data, emojis)!
    expect(text).toContain('<:Electrocute_r8112:1> **Electrocute**')
    expect(text).toContain('<:Flash_s4:1> <:Ignite_s14:1>')
    expect(text).toContain('<:KrakenSlayer_i6672:1> <:InfinityEdge_i3031:1> <:StealthWard_i3340:1>')
  })

  it('never mixes icons and names in one row', () => {
    const one = data.items.get(3031)!
    const text = buildText(ids, data, new Map([[one.emojiName, `<:${one.emojiName}:1>`]]))!
    expect(text).toContain('Kraken Slayer · Infinity Edge · Stealth Ward')
  })

  it('shows nothing rather than an empty heading', () => {
    expect(buildText({ spells: [], items: [] }, data, new Map())).toBeNull()
  })
})

describe('emoji names', () => {
  it('fit Discord: letters, digits, underscores, at most 32 characters', () => {
    const name = emojiNameFor("Mejai's Soulstealer of the Very Long Name", 'i', 3041)
    expect(name).toMatch(/^[A-Za-z0-9_]{2,32}$/)
    expect(name.endsWith('_i3041')).toBe(true)
    expect(emojiNameFor('Infinity Edge', 'i', 3031)).toBe('InfinityEdge_i3031')
  })
})
