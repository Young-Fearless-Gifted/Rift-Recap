'use strict'
/* Renders Discord Components V2 JSON (the real preview/*.container.json
   written by `npm run preview`) into Discord-faithful DOM. */

const esc = (s) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')

/** Discord markdown subset the bot actually emits. */
function md (raw) {
  // Protect <:emoji:id> and <t:ts:R> before escaping angle brackets.
  const keep = []
  let s = raw.replace(/<:([A-Za-z0-9_]+):(\d+)>/g, (_, name, id) => {
    keep.push(`<img class="emoji" src="https://cdn.discordapp.com/emojis/${id}.png" alt=":${name}:" title=":${name}:">`)
    return `\u0000${keep.length - 1}\u0000`
  })
  s = s.replace(/<t:(\d+):([A-Za-z])>/g, (_, ts, f) => {
    keep.push(`<span class="ts">${relative(Number(ts), f)}</span>`)
    return `\u0000${keep.length - 1}\u0000`
  })
  s = esc(s)
  s = s.replace(/\[([^\]]+)\]\(([^)]+)\)/g, '<a href="$2">$1</a>')
  s = s.replace(/\*\*([^*]+)\*\*/g, '<b>$1</b>')
  s = s.replace(/(^|[^*])\*([^*]+)\*(?!\*)/g, '$1<i>$2</i>')
  s = s.replace(/`([^`]+)`/g, '<code>$1</code>')
  s = s.replace(/\u0000(\d+)\u0000/g, (_, i) => keep[Number(i)])
  return s
}

function relative (ts, f) {
  if (f !== 'R') return new Date(ts * 1000).toLocaleString()
  const mins = Math.max(1, Math.round((Date.now() / 1000 - ts) / 60))
  if (mins < 60) return `${mins} minutes ago`
  const hrs = Math.round(mins / 60)
  if (hrs < 24) return `${hrs} hour${hrs === 1 ? '' : 's'} ago`
  return `${Math.round(hrs / 24)} days ago`
}

/** One type-10 TextDisplay: per-line heading / subtext handling. */
function textDisplay (content) {
  const out = []
  let plain = []
  const flush = () => {
    if (plain.length) { out.push(`<div class="t">${plain.join('<br>')}</div>`); plain = [] }
  }
  for (const line of content.split('\n')) {
    if (line.startsWith('### ')) { flush(); out.push(`<div class="h3">${md(line.slice(4))}</div>`) }
    else if (line.startsWith('## ')) { flush(); out.push(`<div class="h2">${md(line.slice(3))}</div>`) }
    else if (line.startsWith('# ')) { flush(); out.push(`<div class="h1">${md(line.slice(2))}</div>`) }
    else if (line.startsWith('-# ')) { flush(); out.push(`<div class="sub">${md(line.slice(3))}</div>`) }
    else plain.push(md(line))
  }
  flush()
  return out.join('')
}

function component (c) {
  switch (c.type) {
    case 10:
      return textDisplay(c.content)
    case 14:
      return `<div class="sep s${c.spacing || 1}${c.divider === false ? ' nodiv' : ''}"></div>`
    case 9: {
      const body = (c.components || []).map(component).join('')
      const a = c.accessory
      const acc = a && a.type === 11
        ? `<img class="thumb" src="${a.media.url}" alt="${esc(a.description || '')}">`
        : a && a.type === 2 ? `<div class="btn-wrap">${component(a)}</div>` : ''
      return `<div class="section"><div class="section-body">${body}</div>${acc}</div>`
    }
    case 11:
      return `<img class="thumb" src="${c.media.url}" alt="${esc(c.description || '')}">`
    case 1:
      return `<div class="row">${(c.components || []).map(component).join('')}</div>`
    case 2: {
      const styles = { 1: 'primary', 2: 'secondary', 3: 'success', 4: 'danger', 5: 'link' }
      const cls = styles[c.style] || 'secondary'
      const dis = c.disabled ? ' disabled' : ''
      const ext = c.style === 5 ? '<svg class="ext" viewBox="0 0 24 24"><path fill="currentColor" d="M10 5v2H5v12h12v-5h2v6a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1V6a1 1 0 0 1 1-1h6zm11-2v8h-2V6.41l-7.29 7.3-1.42-1.42L17.59 5H13V3h8z"/></svg>' : ''
      return `<button class="btn ${cls}${dis}" data-id="${esc(c.custom_id || '')}">${esc(c.label || '')}${ext}</button>`
    }
    case 12:
      return `<div class="gallery">${(c.items || []).map((i) => `<img src="${i.media.url}">`).join('')}</div>`
    case 17:
    default:
      return container(c)
  }
}

/** type 17 — the accented container itself. */
function container (c) {
  const hex = '#' + (c.accent_color ?? 0x4f545c).toString(16).padStart(6, '0')
  return `<div class="container" style="--accent:${hex}">` +
    (c.components || []).map(component).join('') + '</div>'
}

/** A full Discord message row: avatar, author, BOT tag, time, then the card. */
function message (json, opts = {}) {
  const { time = 'Today at 9:41 PM', reply = null, id = '' } = opts
  const replyBar = reply
    ? `<div class="reply-ctx"><svg class="reply-spine" viewBox="0 0 12 8"><path fill="none" stroke="#4e5058" stroke-width="2" d="M11 7H5a4 4 0 0 1-4-4V1"/></svg>` +
      `<img class="reply-av" src="${AVATAR}"><span class="reply-name">Rift Recap</span>` +
      `<span class="reply-text">${esc(reply)}</span></div>`
    : ''
  return `<div class="msg" ${id ? `id="${id}"` : ''}>${replyBar}` +
    `<img class="avatar" src="${AVATAR}">` +
    `<div class="msg-main"><div class="msg-head"><span class="author">Rift Recap</span>` +
    `<span class="bot-tag">APP</span><span class="time">${time}</span></div>` +
    `<div class="card-wrap">${container(json)}</div></div></div>`
}

const AVATAR = 'data:image/svg+xml;utf8,' + encodeURIComponent(`
<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 80 80">
  <defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1">
    <stop offset="0" stop-color="#c89b3c"/><stop offset="1" stop-color="#7b5cff"/></linearGradient></defs>
  <rect width="80" height="80" rx="40" fill="#1e1f22"/>
  <circle cx="40" cy="40" r="26" fill="none" stroke="url(#g)" stroke-width="5"/>
  <path d="M28 46l10-18 6 11 4-6 4 13z" fill="url(#g)"/>
</svg>`)

module.exports = { container, message, md, component, AVATAR }
