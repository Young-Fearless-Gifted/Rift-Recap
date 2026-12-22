import type { Metadata } from 'next'

export const metadata: Metadata = { title: 'Terms of Service' }

export default function Terms() {
  return (
    <article className="wrap page prose">
      <h1>Terms of Service</h1>
      <p className="note">Last updated December 21, 2026</p>
      <p>Rift Recap is a free Discord bot and website that summarizes finished ranked League of Legends games. By adding the bot, linking an account or using this site, you agree to these terms.</p>
      <h2>Using it</h2>
      <ul>
        <li>Link only a Riot account that belongs to you.</li>
        <li>Follow the <a href="https://discord.com/terms">Discord Terms of Service</a> and the <a href="https://www.riotgames.com/en/terms-of-service">Riot Games Terms of Service</a>.</li>
        <li>Do not use it to harass anyone, to bet on games, or to overload or break the service.</li>
      </ul>
      <h2>What the numbers mean</h2>
      <p>A performance score describes one finished game. It is not a skill rating and has no connection to Riot’s ranked system. Results come from Riot’s API and can be late, incomplete or wrong.</p>
      <h2>Stopping</h2>
      <p>Run <code>/unlink</code> to stop being tracked in a server, or remove the bot from the server. The service can change, or stop, at any time, and access can be removed for breaking these terms.</p>
      <h2>No warranty</h2>
      <p>The service is provided as is, without warranties of any kind. To the extent the law allows, the people who run it are not liable for losses that come from using it.</p>
      <h2>Contact</h2>
      <p>Open an issue on <a href="https://github.com/Young-Fearless-Gifted/Rift-Recap/issues">GitHub</a>.</p>
    </article>
  )
}
