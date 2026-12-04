import type { ChatInputCommandInteraction, RESTPostAPIApplicationCommandsJSONBody } from 'discord.js'

export interface Command {
  readonly data: { toJSON(): RESTPostAPIApplicationCommandsJSONBody }
  execute(interaction: ChatInputCommandInteraction): Promise<void>
}

/**
 * One file per command, registered here.
 *
 * M1: /link, /unlink, /setchannel
 * M2: /live
 * M3: /rate
 * M5: /duo, /stack
 * M6: /records, /profile
 * M7: /squad, /leaderboard, /recap
 */
export const commands: readonly Command[] = []
