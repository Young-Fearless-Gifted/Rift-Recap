import { BoardView } from '../components/board-view.tsx'
import { Hero } from '../components/hero.tsx'
import { patch } from '../lib/ddragon.ts'
import { SAMPLE } from '../lib/sample.ts'

/**
 * Set only once Riot has approved a production key. A personal key covers a
 * small private group, so until then the page must not invite strangers.
 */
const inviteUrl = process.env.DISCORD_INVITE_URL

const LINES = [
  'I wait for your game to end, then I tell the whole channel who did what.',
  'Two or more of you in one game? That gets a report, whatever the mode.',
  'When everyone goes to bed, I recap the night.',
  'Break a server record and I’ll announce it. Then everyone has a number to beat.',
  'Do something special and I’ll turn it into a card.',
  'I never call out a bad game. I only do hype.',
]

export default async function Home() {
  return (
    <>
      <Hero
        lines={LINES}
        aside={inviteUrl
          ? <a className="button" href={inviteUrl}>Add to Discord</a>
          : <p>Not open to new servers yet. It runs for one friend group until Riot approves it for public use.</p>}
      >
        <h1>Your group’s games, recapped in Discord</h1>
      </Hero>

      <section aria-labelledby="how" className="wrap how">
        <div>
          <h2 id="how">How it works</h2>
          <ol>
            <li>Someone who manages the server picks a channel with <code>/setchannel</code>.</li>
            <li>Each player opts in with <code>/link Name#TAG</code>. Nobody is tracked until they do.</li>
            <li>Reports arrive after each game you play together, and a recap after each night. <code>/profile</code>, <code>/road</code> and <code>/records</code> answer any time.</li>
            <li><code>/webpage</code> gives the server a private page like the one below. The bot’s cards link to it, and it links back to the bot’s reports.</li>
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

      <div className="wrap sample-head">
        <h2>What a server’s page looks like</h2>
        <p>Sample data. Real pages open only from a private link shared inside the server.</p>
      </div>
      <BoardView board={SAMPLE} patch={await patch()} />
    </>
  )
}
