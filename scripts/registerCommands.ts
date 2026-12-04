import { REST, Routes } from 'discord.js'
import { commands } from '../src/discord/commands/index.ts'
import { env } from '../src/env.ts'
import { logger } from '../src/logger.ts'

/** Pushes the slash command definitions to Discord. Run after adding a command. */
async function main(): Promise<void> {
  const rest = new REST().setToken(env.DISCORD_TOKEN)
  const body = commands.map((command) => command.data.toJSON())

  await rest.put(Routes.applicationCommands(env.DISCORD_CLIENT_ID), { body })
  logger.info({ count: body.length }, 'registered slash commands')
}

main().catch((error: unknown) => {
  logger.error({ error }, 'failed to register commands')
  process.exit(1)
})
