import type { ReactNode } from 'react'
import { FRAMES, frameAt } from '../../src/features/frameRules.ts'
import { inkOn } from '../../src/features/momentRules.ts'
import type { Board } from '../lib/board.ts'
import { championName, portraitUrl, splashUrl, tileUrl } from '../lib/ddragon.ts'
import { AwardsClock } from './awards-clock.tsx'
import { Binder } from './binder.tsx'
import { Command } from './command.tsx'
import { Day } from './day.tsx'
import { PlayerCard } from './player-card.tsx'

type Player = Board['players'][number]
type ServerRecord = Board['records'][number]

function Portrait({ champion, patch, size = 48 }: { champion: string | null; patch: string; size?: number }) {
  if (!champion) return <span className="portrait" style={{ width: size, height: size }} aria-hidden />
  return (
    <img
      className="portrait"
      src={portraitUrl(patch, champion)}
      alt={championName(champion)}
      title={championName(champion)}
      width={size}
      height={size}
      loading="lazy"
    />
  )
}

function Band({ id, title, command, note, children }: {
  id: string
  title: string
  command?: string
  note?: ReactNode
  children: ReactNode
}) {
  return (
    <section id={id} className={`band band-${id}`} aria-labelledby={`${id}-title`}>
      <div className="wrap">
        <div className="band-head">
          <h2 id={`${id}-title`}>{title}</h2>
          {command && <Command name={command} />}
          {note && <p>{note}</p>}
        </div>
        {children}
      </div>
    </section>
  )
}

const plural = (count: number, word: string): string => `${word}${count === 1 ? '' : 's'}`

/** A twelve-point star, for the sticker on a card that holds records. */
const STAR = Array.from({ length: 24 }, (_, n) => {
  const [angle, reach] = [(n * Math.PI) / 12, n % 2 === 0 ? 47 : 37]
  return `${(50 + reach * Math.cos(angle)).toFixed(1)},${(50 + reach * Math.sin(angle)).toFixed(1)}`
}).join(' ')

function CardFront({ player }: { player: Player }) {
  // Only what there is to show. A zero is not worth printing on anyone's card.
  const stats = [
    { label: plural(player.games, 'game'), value: player.games },
    { label: plural(player.wins, 'win'), value: player.wins },
    { label: plural(player.mvps, 'MVP'), value: player.mvps },
  ].filter((stat) => stat.value > 0)

  return (
    <>
      <div className="art">
        {player.champion && <img src={tileUrl(player.champion, player.skin)} alt={championName(player.champion)} loading="lazy" />}
        <span className="foil" aria-hidden />
      </div>
      {player.title && <p className="ribbon" style={{ background: player.title.color, color: inkOn(player.title.color) }}>{player.title.label}</p>}
      {player.role && <span className={`role role-${player.role.toLowerCase()}`}>{player.role}</span>}
      {player.records.length > 0 && (
        <span className="star">
          <svg viewBox="0 0 100 100" aria-hidden><polygon points={STAR} /></svg>
          <b>{player.records.length}</b> {plural(player.records.length, 'record')}
        </span>
      )}
      <h3>{player.name}</h3>
      <p className="quiet">#{player.tag}{player.rank && ` · ${player.rank}`}</p>
      {player.quote && <p className="quote">“{player.quote}”</p>}
      <dl className="stats">
        {stats.map((stat) => <div key={stat.label}><dt>{stat.label}</dt><dd>{stat.value}</dd></div>)}
      </dl>
    </>
  )
}

function CardBack({ player, patch }: { player: Player; patch: string }) {
  const { champions, best, badges, next, records } = player
  return (
    <>
      <h3>{player.name}</h3>
      <p className="quiet">{player.wins}W {player.losses}L in ranked</p>
      {champions.length > 0 && (
        <ul className="plays" aria-label="Most played">
          {champions.map((champion) => (
            <li key={champion.name}><Portrait champion={champion.name} patch={patch} size={44} />{champion.games} {plural(champion.games, 'game')}</li>
          ))}
        </ul>
      )}
      {best && <p><b>Best game</b> {best.score} on {championName(best.champion)}, <Day at={best.playedAt} /></p>}
      {records.length > 0 && <p><b>Holds</b> {records.join(', ')}</p>}
      {badges.length > 0 && (
        <p className="badges">
          {badges.map((badge) => <span key={badge.label} title={badge.label}>{badge.emoji} <span className="sr">{badge.label}</span>{badge.count}</span>)}
        </p>
      )}
      {next.slice(0, 2).map((rung) => {
        const frame = frameAt(rung.key, rung.need)
        return (
          <label key={rung.label} className="rung">
            <span>{rung.label}</span> <span>{rung.have}/{rung.need}</span>
            <progress value={rung.have} max={rung.need} />
            {frame && <span className="prize"><i style={{ background: FRAMES[frame].fill }} aria-hidden /> Unlocks the {FRAMES[frame].title} frame</span>}
          </label>
        )
      })}
      {player.opggUrl && <a href={player.opggUrl}>OP.GG</a>}
    </>
  )
}

function RecordTile({ record, lead }: { record: ServerRecord; lead?: boolean }) {
  const { label, career, held } = record
  if (!held) {
    return <li className="record open"><h3>{label}</h3><p>Nobody holds this yet.</p></li>
  }
  return (
    <li className={['record', career && 'career', lead && 'lead'].filter(Boolean).join(' ')}>
      {held.champion && <img src={(lead ? splashUrl : tileUrl)(held.champion)} alt="" loading="lazy" />}
      <h3>{label}</h3>
      <p className="number">{held.value}</p>
      <p>
        <b>{held.player}</b>{held.champion && ` on ${championName(held.champion)}`}
        <span className="quiet"> <Day at={held.setAt} /></span>
      </p>
    </li>
  )
}

function DuoPair({ duo }: { duo: Board['duos'][number] }) {
  return (
    <li className={duo.crowned ? 'duo crowned' : 'duo'}>
      <span className="pair">
        {duo.champions.map((champion, n) => (
          champion && <img key={n} src={tileUrl(champion)} alt={championName(champion)} loading="lazy" />
        ))}
        {duo.crowned && (
          <svg className="crown" viewBox="0 0 100 62" aria-hidden><path d="M7 57 3 12 28 33 49 4 71 32 97 10 92 58Z" /></svg>
        )}
      </span>
      <div>
        {duo.crowned && <p>Best duo</p>}
        <h3>{duo.players[0]} + {duo.players[1]}</h3>
        <p><b>{duo.wins}W {duo.losses}L</b> in {duo.games} {plural(duo.games, 'game')} together</p>
      </div>
    </li>
  )
}

export function BoardView({ board, patch }: { board: Board; patch: string }) {
  const { spotlight, leaders, records, players, duos, games, moments, unearned } = board
  const singles = records.filter((record) => !record.career)
  const totals = records.filter((record) => record.career)

  if (players.length === 0) {
    return (
      <section className="wrap page">
        <p>No ranked games yet. Run <code>/link</code> in Discord and play one.</p>
      </section>
    )
  }

  return (
    <>
      <Band id="cards" title="Player cards" command="/profile" note="Press a card to turn it over.">
        <ul className="deck">
          {players.map((player) => (
            <PlayerCard
              key={player.anchor}
              id={player.anchor}
              name={player.name}
              frame={player.frame && FRAMES[player.frame].fill}
              front={<CardFront player={player} />}
              back={<CardBack player={player} patch={patch} />}
            />
          ))}
        </ul>
      </Band>

      <Band
        id="binder"
        title="The binder"
        command="/card"
        note="Do something special in a game and it becomes a card. History stays gold for as long as it’s the record."
      >
        <Binder cards={moments} unearned={unearned} />
      </Band>

      <Band
        id="records"
        title="Records to beat"
        command="/records"
        note="Beat a number in a ranked game and it’s yours. The bot announces it."
      >
        <ul className="wall">
          {[...singles, ...totals].map((record, n) => <RecordTile key={record.label} record={record} lead={n === 0} />)}
        </ul>
      </Band>

      <Band
        id="week"
        title="This week"
        note={board.awardsAt ? <AwardsClock at={board.awardsAt} /> : 'The last seven days.'}
      >
        <label className="goal">
          <span>{board.goal.wins >= board.goal.target ? 'Weekly goal done' : `Weekly goal: win ${board.goal.target} games together`}</span>
          <span>{board.goal.wins} of {board.goal.target}</span>
          <progress value={Math.min(board.goal.wins, board.goal.target)} max={board.goal.target} />
        </label>
        {!spotlight && leaders.length === 0 && <p>No ranked games in the last seven days.</p>}
        <div className="week">
          {spotlight && (
            <article className="poster">
              <img src={splashUrl(spotlight.champion)} alt={championName(spotlight.champion)} />
              <div>
                <h3>Game of the week</h3>
                <p className="number">{spotlight.score}</p>
                <p><b>{spotlight.player} on {championName(spotlight.champion)}</b></p>
                <p>{spotlight.detail} · <Day at={spotlight.playedAt} /></p>
                {spotlight.reportUrl && <a className="button" href={spotlight.reportUrl}>See the report in Discord</a>}
              </div>
            </article>
          )}
          {leaders.length > 0 && (
            <ul className="leaders">
              {leaders.map((leader) => (
                <li key={leader.label}>
                  <Portrait champion={leader.champion} patch={patch} size={60} />
                  <div>
                    <h3>{leader.label}</h3>
                    <p className="who">{leader.player}</p>
                    <p>{leader.value}{leader.playedAt && <> · <Day at={leader.playedAt} /></>}</p>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </div>
      </Band>

      {duos.length > 0 && (
        <Band id="duos" title="Duos" command="/duo">
          <ul className="duos">{duos.map((duo) => <DuoPair key={duo.players.join('+')} duo={duo} />)}</ul>
        </Band>
      )}

      {games.length > 0 && (
        <Band id="games" title="Latest games together" command="/recap">
          <ul className="log">
            {games.map((game) => (
              <li key={game.id}>
                <span className={game.win ? 'result win' : 'result'}>{game.win ? 'Win' : 'Loss'}</span>
                <p className="when">
                  <b>{game.fiveStack ? 'Five-stack' : `${game.players.length} together`}</b>
                  <span>{game.queue} · <Day at={game.playedAt} /></span>
                </p>
                <ul className="lineup">
                  {game.players.map((player) => (
                    <li key={player.name}>
                      <Portrait champion={player.champion} patch={patch} size={44} />
                      <span>{player.name}{player.mvp && <b> MVP</b>}</span>
                    </li>
                  ))}
                </ul>
                {game.reportUrl && <a className="button" href={game.reportUrl}>Report in Discord</a>}
              </li>
            ))}
          </ul>
        </Band>
      )}
    </>
  )
}
