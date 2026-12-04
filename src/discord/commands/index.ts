import type { ChatInputCommandInteraction, RESTPostAPIApplicationCommandsJSONBody } from 'discord.js'
import { link } from './link.ts'
import { live } from './live.ts'
import { rate } from './rate.ts'
import { setchannel } from './setchannel.ts'
import { unlink } from './unlink.ts'

export interface Command {
  readonly data: { toJSON(): RESTPostAPIApplicationCommandsJSONBody; name: string }
  execute(interaction: ChatInputCommandInteraction): Promise<void>
}

/**
 * One file per command, registered here.
 *
 * M5: /duo, /stack
 * M6: /records, /profile
 * M7: /squad, /leaderboard, /recap
 */
export const commands: readonly Command[] = [link, unlink, setchannel, live, rate]

export const commandsByName: ReadonlyMap<string, Command> = new Map(
  commands.map((command) => [command.data.name, command]),
)
