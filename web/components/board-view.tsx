import type { Board } from '../lib/board.ts'
import { portraitUrl, splashUrl } from '../lib/ddragon.ts'
import { Day } from './day.tsx'

/** Riot's key for Wukong is not his name. */
const nameOf = (champion: string): string => (champion === 'MonkeyKing' ? 'Wukong' : champion)

function Portrait({ champion, patch, size = 48 }: { champion: string | null; patch: string; size?: number }) {
  if (!champion) return <span className="portrait" style={{ width: size, height: size }} aria-hidden />
  return (
    <img
      className="portrait"
      src={portraitUrl(patch, champion)}
      alt={nameOf(champion)}
      title={nameOf(champion)}
      width={size}
      height={size}
      loading="lazy"
    />
  )
}

function Records({ title, rows, patch }: { title: string; rows: Board['records']; patch: string }) {
  if (rows.length === 0) return null
  return (
    <div>
      <h3>{title}</h3>
      <dl className="records">
        {rows.map((row) => (
          <div key={row.label} className={row.champion ? undefined : 'no-portrait'}>
            {row.champion && <Portrait champion={row.champion} patch={patch} size={40} />}
            <dt>{row.label}</dt>
            <dd className="holder">{row.player} <span className="quiet"><Day at={row.setAt} /></span></dd>
            <dd className="figure">{row.value}</dd>
          </div>
        ))}
      </dl>
    </div>
  )
}

export function BoardView({ board, patch }: { board: Board; patch: string }) {
  const { spotlight, leaders, records, squad, duos } = board
  const quietWeek = !spotlight && leaders.length === 0

  if (squad.length === 0) {
    return <p className="empty">No ranked games yet. Run <code>/link</code> in Discord and play one.</p>
  }

  return (
    <>
      <section aria-labelledby="week">
        <h2 id="week">Last seven days</h2>
        {quietWeek && <p className="empty">No ranked games this week.</p>}
        <div className="week">
          {spotlight && (
            <article
              className="spotlight"
              style={{ backgroundImage: `linear-gradient(to top, rgb(12 15 18 / .92), rgb(12 15 18 / .1) 75%), url(${splashUrl(spotlight.champion)})` }}
            >
              <h3>Game of the week</h3>
              <p className="big-score">
                {spotlight.score}
                <span>performance score</span>
              </p>
              <p className="who">{spotlight.player} on {nameOf(spotlight.champion)}</p>
              <p>{spotlight.detail} · <Day at={spotlight.playedAt} /></p>
            </article>
          )}
          {leaders.length > 0 && (
            <ul className="leaders">
              {leaders.map((leader) => (
                <li key={leader.label}>
                  <Portrait champion={leader.champion} patch={patch} size={56} />
                  <div>
                    <h3>{leader.label}</h3>
                    <p className="who">{leader.player}</p>
                    <p>{leader.value}{leader.playedAt && <span className="quiet"> · <Day at={leader.playedAt} /></span>}</p>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </div>
      </section>

      {records.length > 0 && (
        <section aria-labelledby="records">
          <h2 id="records">Hall of fame</h2>
          <div className="halls">
            <Records title="Best single games" rows={records.filter((row) => !row.career)} patch={patch} />
            <Records title="Running totals" rows={records.filter((row) => row.career)} patch={patch} />
          </div>
        </section>
      )}

      <section aria-labelledby="squad">
        <h2 id="squad">The squad</h2>
        <p className="note">Tracked ranked games, most games first.</p>
        <div className="scroll">
          <table>
            <thead>
              <tr>
                <th scope="col">Player</th>
                <th scope="col">Solo rank</th>
                <th scope="col">Role</th>
                <th scope="col" className="num">Games</th>
                <th scope="col" className="num">Record</th>
                <th scope="col" className="num">MVPs</th>
              </tr>
            </thead>
            <tbody>
              {squad.map((row) => (
                <tr key={`${row.player}#${row.tag}`}>
                  <th scope="row">
                    <Portrait champion={row.champion} patch={patch} size={36} />
                    <span>{row.player}<span className="quiet">#{row.tag}</span></span>
                  </th>
                  <td>{row.rank ?? '–'}</td>
                  <td>{row.role ?? '–'}</td>
                  <td className="num">{row.games}</td>
                  <td className="num">{row.wins}W {row.losses}L</td>
                  <td className="num">{row.mvps}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      {duos.length > 0 && (
        <section aria-labelledby="duos">
          <h2 id="duos">Duos</h2>
          <ul className="duos">
            {duos.map((duo) => (
              <li key={duo.players.join('+')} className={duo.crowned ? 'crowned' : undefined}>
                <span className="faces">
                  <Portrait champion={duo.champions[0]} patch={patch} size={44} />
                  <Portrait champion={duo.champions[1]} patch={patch} size={44} />
                </span>
                <span>
                  <span className="who">{duo.players[0]} + {duo.players[1]}</span>
                  <span className="quiet">
                    {duo.crowned && 'Best duo · '}{duo.games} game{duo.games === 1 ? '' : 's'} together
                  </span>
                </span>
                <span className="figure">{duo.wins}W {duo.losses}L</span>
              </li>
            ))}
          </ul>
        </section>
      )}
    </>
  )
}
