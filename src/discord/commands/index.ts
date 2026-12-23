import type { ChatInputCommandInteraction, RESTPostAPIApplicationCommandsJSONBody } from 'discord.js'
import { card } from './card.ts'
import { donnie } from './donnie.ts'
import { duo } from './duo.ts'
import { leaderboard } from './leaderboard.ts'
import { link } from './link.ts'
import { live } from './live.ts'
import { profile } from './profile.ts'
import { rate } from './rate.ts'
import { recap } from './recap.ts'
import { records } from './records.ts'
import { setchannel } from './setchannel.ts'
import { squad } from './squad.ts'
import { spotlight } from './spotlight.ts'
import { stack } from './stack.ts'
import { unlink } from './unlink.ts'
import { webpage } from './webpage.ts'

export interface Command {
  readonly data: { toJSON(): RESTPostAPIApplicationCommandsJSONBody; name: string }
  execute(interaction: ChatInputCommandInteraction): Promise<void>
}

/** One file per command, registered here. */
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
  squad,
  leaderboard,
  spotlight,
  recap,
  card,
  donnie,
  webpage,
]

export const commandsByName: ReadonlyMap<string, Command> = new Map(
  commands.map((command) => [command.data.name, command]),
)
