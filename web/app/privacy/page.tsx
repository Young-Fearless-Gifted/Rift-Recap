import type { Metadata } from 'next'

export const metadata: Metadata = { title: 'Privacy Policy' }

export default function Privacy() {
  return (
    <article className="wrap page prose">
      <h1>Privacy Policy</h1>
      <p className="note">Last updated December 24, 2026</p>
      <p>Rift Recap tracks a player only after they run <code>/link</code> themselves.</p>
      <h2>What is stored</h2>
      <ul>
        <li>Your Discord user ID and the ID of each server you linked in.</li>
        <li>Your Riot ID, Riot’s account identifier for it, and your ranked tier over time.</li>
        <li>Your finished ranked games from shortly before you linked onward, and the scores, badges, records and milestones worked out from them.</li>
        <li>Games in any other mode that you played on the same team as another linked player, some of them from before you linked. The bot looks at your other games to see who was in them and does not keep them.</li>
        <li>ARAM: Mayhem results that you or a friend type in with <code>/mayhem</code>, and who was in them.</li>
        <li>What you choose with <code>/card</code> and <code>/road</code>: a title, a champion and skin, a frame, a quote and the rank you are aiming for.</li>
        <li>For each server: its ID, its name if the web page is used, the channel chosen for reports, which posts the bot made there, and how many reactions they got.</li>
      </ul>
      <p>Riot’s record of a game includes all ten players. The other players’ stats are kept with the game and used only to compare performances. They are never named or shown.</p>
      <p>The bot does not read your messages. It counts the reactions on its own posts and does not record who reacted. This site sets no cookies and runs no analytics. Champion pictures load from Riot’s image servers, which see your IP address as any website does.</p>
      <h2>Who can see it</h2>
      <p>Members of the servers where you linked, through the bot’s posts and commands. If someone who manages the server turns on its web page, the bot’s messages there link to it, and anyone who has that private link can see the same information. A moment card posted in the channel is a picture at a random address, which works for anyone who has it. It is not sold or shared with anyone else. The database is hosted by Supabase.</p>
      <h2>Stopping and deleting</h2>
      <p><code>/unlink</code> stops new games from being tracked in that server and takes you off its web page. Games already stored are kept until you ask for them to be deleted, and can stay in private backups for about 30 days after that. To ask, open an issue on <a href="https://github.com/Young-Fearless-Gifted/Rift-Recap/issues">GitHub</a> or message whoever runs the bot in your server.</p>
      <h2>Changes</h2>
      <p>If this policy changes, the date at the top changes with it.</p>
    </article>
  )
}
