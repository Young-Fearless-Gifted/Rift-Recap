import { Client, GatewayIntentBits } from 'discord.js'

/**
 * Guilds is the only intent needed: slash commands arrive as interactions, and
 * the bot never reads message content. Asking for more would require privileged
 * intents we have no use for.
 */
export function createDiscordClient(): Client {
  return new Client({ intents: [GatewayIntentBits.Guilds] })
}
