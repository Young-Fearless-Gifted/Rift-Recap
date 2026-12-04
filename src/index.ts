import { Events, MessageFlags } from 'discord.js'
import { createDiscordClient } from './discord/client.ts'
import { commandsByName } from './discord/commands/index.ts'
import { env } from './env.ts'
import { logger } from './logger.ts'

async function main(): Promise<void> {
  const client = createDiscordClient()

  client.once(Events.ClientReady, (ready) => {
    logger.info({ user: ready.user.tag, guilds: ready.guilds.cache.size }, 'Rift Recap online')
  })

  client.on(Events.InteractionCreate, async (interaction) => {
    if (!interaction.isChatInputCommand()) return

    const command = commandsByName.get(interaction.commandName)
    if (!command) {
      logger.warn({ command: interaction.commandName }, 'unknown command')
      return
    }

    try {
      await command.execute(interaction)
    } catch (error) {
      logger.error({ error, command: interaction.commandName }, 'command failed')

      const message = error instanceof Error ? error.message : 'Something went wrong.'
      // A deferred interaction has already been acknowledged, so it needs editReply.
      if (interaction.deferred || interaction.replied) {
        await interaction.editReply(message).catch(() => undefined)
      } else {
        await interaction
          .reply({ content: message, flags: MessageFlags.Ephemeral })
          .catch(() => undefined)
      }
    }
  })

  await client.login(env.DISCORD_TOKEN)

  // M2: rebuild the poll heap from players.next_poll_at and start the scheduler.
}

main().catch((error: unknown) => {
  logger.error({ error }, 'fatal error during startup')
  process.exit(1)
})
