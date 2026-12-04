/** Games within 30 minutes of each other belong to the same session. */
export const SESSION_GAP_MS = 30 * 60_000

/** Attach a squad game to the open session, or start a new one. */
export async function recordSessionGame(_guildId: string, _matchId: string): Promise<void> {
  throw new Error('recordSessionGame not implemented — M7')
}

/** Close sessions idle 30+ minutes and post their recaps. Runs on every poll tick. */
export async function closeIdleSessions(): Promise<void> {
  throw new Error('closeIdleSessions not implemented — M7')
}
