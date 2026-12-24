import { PermissionFlagsBits } from 'discord.js'

/**
 * What the bot needs in a channel before a post will go through, and the
 * invite that grants it.
 *
 * Kept free of Postgres and env so it can be tested without them — the same
 * reason the `*Rules` modules exist.
 */

/**
 * What a post needs. Pictures go out as files, and a card replies to the report
 * it belongs to, which takes the message history. Nothing here is a moderation
 * permission.
 */
export const REQUIRED_POST_PERMISSIONS = [
  { flag: PermissionFlagsBits.ViewChannel, label: 'View Channel' },
  { flag: PermissionFlagsBits.SendMessages, label: 'Send Messages' },
  { flag: PermissionFlagsBits.EmbedLinks, label: 'Embed Links' },
  { flag: PermissionFlagsBits.AttachFiles, label: 'Attach Files' },
  { flag: PermissionFlagsBits.ReadMessageHistory, label: 'Read Message History' },
] as const

/** Asked for, but not worth refusing a channel over: the first reaction on a post. */
const WELCOME_PERMISSIONS = PermissionFlagsBits.AddReactions

/** An invite granting exactly those permissions, nothing more. */
export function inviteUrl(applicationId: string): string {
  const permissions = REQUIRED_POST_PERMISSIONS.reduce((bits, entry) => bits | entry.flag, WELCOME_PERMISSIONS)
  return (
    `https://discord.com/oauth2/authorize?client_id=${applicationId}` +
    `&scope=bot+applications.commands&permissions=${permissions}`
  )
}
