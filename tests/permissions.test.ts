import { PermissionFlagsBits } from 'discord.js'
import { describe, expect, it } from 'vitest'
import { REQUIRED_POST_PERMISSIONS, inviteUrl } from '../src/discord/permissions.ts'

/**
 * The guard refuses a channel the bot cannot post in, and the invite it hands
 * back has to grant exactly what the guard then demands. Adding a permission to
 * one and not the other would send people an invite that still fails the check.
 */
describe('setchannel invite', () => {
  it('asks for the permissions the guard requires, and a reaction', () => {
    const url = new URL(inviteUrl('123'))
    const granted = BigInt(url.searchParams.get('permissions') ?? '0')

    for (const { flag, label } of REQUIRED_POST_PERMISSIONS) {
      expect(granted & flag, `invite is missing ${label}`).toBe(flag)
    }
    const demanded = REQUIRED_POST_PERMISSIONS.reduce((bits, entry) => bits | entry.flag, 0n)
    expect(granted, 'invite grants more than it says').toBe(demanded | PermissionFlagsBits.AddReactions)
  })

  it('requires what a picture that replies to another post needs', () => {
    expect(REQUIRED_POST_PERMISSIONS.map((entry) => entry.flag)).toEqual([
      PermissionFlagsBits.ViewChannel,
      PermissionFlagsBits.SendMessages,
      PermissionFlagsBits.EmbedLinks,
      PermissionFlagsBits.AttachFiles,
      PermissionFlagsBits.ReadMessageHistory,
    ])
  })

  it('invites the application it is given', () => {
    const url = new URL(inviteUrl('999'))
    expect(url.searchParams.get('client_id')).toBe('999')
    expect(url.searchParams.get('scope')).toBe('bot applications.commands')
  })
})
