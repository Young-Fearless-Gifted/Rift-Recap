import { PermissionFlagsBits } from 'discord.js'

/**
 * What the bot needs in a channel before an embed will go through, and the
 * invite that grants it.
 *
 * Kept free of Postgres and env so it can be tested without them — the same
 * reason the `*Rules` modules exist.
 */

/** The three an embed post needs. Nothing here is a moderation permission. */
export const REQUIRED_POST_PERMISSIONS = [
  { flag: PermissionFlagsBits.ViewChannel, label: 'View Channel' },
  { flag: PermissionFlagsBits.SendMessages, label: 'Send Messages' },
  { flag: PermissionFlagsBits.EmbedLinks, label: 'Embed Links' },
] as const

/** An invite granting exactly those permissions, nothing more. */
export function inviteUrl(applicationId: string): string {
  const permissions = REQUIRED_POST_PERMISSIONS.reduce((bits, entry) => bits | entry.flag, 0n)
  return (
    `https://discord.com/oauth2/authorize?client_id=${applicationId}` +
    `&scope=bot+applications.commands&permissions=${permissions}`
  )
}
