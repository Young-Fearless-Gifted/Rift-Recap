import { Events, MessageFlags } from 'discord.js'
import { createDiscordClient } from './discord/client.ts'
import { commandsByName } from './discord/commands/index.ts'
import { handleStackButton } from './discord/commands/stack.ts'
import { INTERACTION_BUDGET_MS, logGatewayHealth, watchEventLoopLag } from './discord/health.ts'
import { setPosterClient } from './discord/poster.ts'
import { parseStackPageButton } from './discord/render/stackPager.ts'
import { env } from './env.ts'
import { scheduler } from './poller/scheduler.ts'
import { logger } from './logger.ts'

async function main(): Promise<void> {
  const client = createDiscordClient()
  setPosterClient(client)
  logGatewayHealth(client)
  watchEventLoopLag()

  client.once(Events.ClientReady, (ready) => {
    logger.info({ user: ready.user.tag, guilds: ready.guilds.cache.size }, 'Rift Recap online')
  })

  client.on(Events.InteractionCreate, async (interaction) => {
    if (interaction.isButton()) {
      if (parseStackPageButton(interaction.customId) === null) return

      const ageMs = Date.now() - interaction.createdTimestamp
      if (ageMs > INTERACTION_BUDGET_MS) {
        logger.warn(
          { customId: interaction.customId, ageMs },
          'button interaction expired before it reached us',
        )
        return
      }

      try {
        await handleStackButton(interaction)
      } catch (error) {
        logger.error({ error, customId: interaction.customId, ageMs }, 'button interaction failed')
        const message = error instanceof Error ? error.message : 'Something went wrong.'
        if (interaction.deferred || interaction.replied) {
          await interaction
            .followUp({ content: message, flags: MessageFlags.Ephemeral })
            .catch(() => undefined)
        } else {
          await interaction
            .reply({ content: message, flags: MessageFlags.Ephemeral })
            .catch(() => undefined)
        }
      }
      return
    }

    if (!interaction.isChatInputCommand()) return

    const command = commandsByName.get(interaction.commandName)
    if (!command) {
      logger.warn({ command: interaction.commandName }, 'unknown command')
      return
    }

    // How long the interaction spent getting here. Handlers defer before any
    // database work, so this is the whole of the delay.
    const ageMs = Date.now() - interaction.createdTimestamp

    // Past Discord's 3-second window the token is dead: deferring would only
    // earn a 10062 and bury the real cause under a REST stack trace.
    if (ageMs > INTERACTION_BUDGET_MS) {
      logger.warn(
        { command: interaction.commandName, ageMs },
        'interaction expired before it reached us',
      )
      return
    }

    try {
      await command.execute(interaction)
    } catch (error) {
      logger.error({ error, command: interaction.commandName, ageMs }, 'command failed')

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
  await scheduler.start()

  const shutdown = (): void => {
    scheduler.stop()
    void client.destroy()
  }
  process.once('SIGINT', shutdown)
  process.once('SIGTERM', shutdown)
}

main().catch((error: unknown) => {
  logger.error({ error }, 'fatal error during startup')
  process.exit(1)
})
