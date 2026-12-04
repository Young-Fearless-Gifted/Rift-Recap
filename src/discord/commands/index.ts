import type { ChatInputCommandInteraction, RESTPostAPIApplicationCommandsJSONBody } from 'discord.js'
import { duo } from './duo.ts'
import { link } from './link.ts'
import { live } from './live.ts'
import { profile } from './profile.ts'
import { rate } from './rate.ts'
import { records } from './records.ts'
import { setchannel } from './setchannel.ts'
import { stack } from './stack.ts'
import { unlink } from './unlink.ts'

export interface Command {
  readonly data: { toJSON(): RESTPostAPIApplicationCommandsJSONBody; name: string }
  execute(interaction: ChatInputCommandInteraction): Promise<void>
}

/**
 * One file per command, registered here.
 *
 * M7: /squad, /leaderboard, /recap
 */
export const commands: readonly Command[] = [
  link,
  unlink,
  setchannel,
  live,
  rate,
  duo,
  stack,
  records,
  profile,
]

export const commandsByName: ReadonlyMap<string, Command> = new Map(
  commands.map((command) => [command.data.name, command]),
)
