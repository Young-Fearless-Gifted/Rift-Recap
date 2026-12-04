import type { Client, EmbedBuilder } from 'discord.js'
import { logger } from '../logger.ts'

let client: Client | null = null

/** Set once at startup, so the poller can post without importing Discord wiring. */
export function setPosterClient(next: Client): void {
  client = next
}

/** Send an embed to a guild's report channel. Returns whether it was delivered. */
export async function postEmbed(channelId: string, embed: EmbedBuilder): Promise<boolean> {
  if (!client) {
    logger.warn('no Discord client set; nothing posted')
    return false
  }

  try {
    const channel = await client.channels.fetch(channelId)
    if (!channel?.isTextBased() || !channel.isSendable()) {
      logger.warn({ channelId }, 'report channel is not a sendable text channel')
      return false
    }

    await channel.send({ embeds: [embed] })
    return true
  } catch (error) {
    logger.error({ error, channelId }, 'failed to post to the report channel')
    return false
  }
}
