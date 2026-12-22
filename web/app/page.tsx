import { BoardView } from '../components/board-view.tsx'
import { patch } from '../lib/ddragon.ts'
import { SAMPLE } from '../lib/sample.ts'

/**
 * Set only once Riot has approved a production key. A personal key covers a
 * small private group, so until then the page must not invite strangers.
 */
const inviteUrl = process.env.DISCORD_INVITE_URL

export default async function Home() {
  return (
    <>
      <section className="intro">
        <h1>Your group’s ranked games, recapped in Discord</h1>
        <p>
          Rift Recap waits for a ranked League of Legends game to finish, then posts who did
          what: a report when two or more of you queued together, the night’s recap, and the
          server records you break along the way.
        </p>
        {inviteUrl
          ? <a className="button" href={inviteUrl}>Add to Discord</a>
          : <p className="status">Not open to new servers yet. It runs for one friend group until Riot approves it for public use.</p>}
      </section>

      <section aria-labelledby="how" className="how">
        <div>
          <h2 id="how">How it works</h2>
          <ol>
            <li>Someone who manages the server picks a channel with <code>/setchannel</code>.</li>
            <li>Each player opts in with <code>/link Name#TAG</code>. Nobody is tracked until they do.</li>
            <li>Reports arrive after each game. <code>/profile</code>, <code>/duo</code> and <code>/records</code> answer any time.</li>
          </ol>
        </div>
        <div>
          <h2>What it won’t do</h2>
          <ul>
            <li>Show anything about a game still being played.</li>
            <li>Name or display players who have not linked.</li>
            <li>Rate a player. Scores describe one game, not a skill rating.</li>
            <li>Call out a worst player, a loss streak or a demotion.</li>
          </ul>
        </div>
      </section>

      <div className="sample-head">
        <h2>What a server’s page looks like</h2>
        <p>Sample data. Real pages open only from a private link shared inside the server.</p>
      </div>
      <div className="sample"><BoardView board={SAMPLE} patch={await patch()} /></div>
    </>
  )
}
