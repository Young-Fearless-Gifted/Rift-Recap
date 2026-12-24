'use strict'
const fs = require('fs')
const path = require('path')
const { container, message, AVATAR } = require('./cards.js')

const PREVIEW = path.join(__dirname, '../../../preview')
const OUT = path.join(__dirname, 'demo.html')

/* Every message the bot can send, keyed by surface name. One that is a picture
   is shown as the picture; its version in words is kept as `<name>-words`. */
const cards = {}
const read = (f) => fs.readFileSync(path.join(PREVIEW, f), 'utf8')
for (const f of fs.readdirSync(PREVIEW).filter((f) => f.endsWith('.picture.json'))) {
  const name = f.replace('.picture.json', '')
  cards[name] = JSON.parse(read(f).replaceAll('attachment://card.png', '../../../preview/' + name + '.png'))
}
for (const f of fs.readdirSync(PREVIEW).filter((f) => f.endsWith('.container.json'))) {
  const name = f.replace('.container.json', '')
  cards[cards[name] ? name + '-words' : name] = JSON.parse(read(f))
}
/* `/mayhem` answers in plain text with one button. */
cards.mayhem = { components: [
  { type: 10, content: '**4 ARAM: Mayhem games** for bibi, fumu and Graupel · 3–1\nThey count toward tonight’s recap.' },
  { type: 1, components: [{ type: 2, style: 2, label: 'Undo' }] },
] }
console.log('surfaces:', Object.keys(cards).join(', '))

const CHANNELS = [
  ['rift-recap', true], ['general', false], ['vods', false], ['scrims', false],
]

const html = `<!DOCTYPE html>
<html><head><meta charset="utf-8">
<link rel="preconnect" href="https://fonts.googleapis.com">
<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link href="https://fonts.googleapis.com/css2?family=Barlow:wght@500;700&family=Dela+Gothic+One&family=Inter:wght@400;500;600;700;800&display=swap" rel="stylesheet">
<link rel="stylesheet" href="styles.css">
<title>Rift Recap — demo</title></head>
<body>
<div class="app">
  <div class="rail">
    <div class="pill home">
      <svg width="28" height="28" viewBox="0 0 24 24"><path fill="#fff" d="M20.3 4.4A19 19 0 0 0 15.6 3l-.3.5a17 17 0 0 1 4.3 1.4 15 15 0 0 0-11.3 0A17 17 0 0 1 12.7 3.5L12.4 3a19 19 0 0 0-4.7 1.4C4.8 8.7 4 12.9 4.4 17a19 19 0 0 0 5.8 2.9l.5-.8c-1-.3-1.9-.8-2.8-1.3l.7-.5a13.5 13.5 0 0 0 11.6 0l.7.5c-.9.5-1.8 1-2.8 1.3l.5.8a19 19 0 0 0 5.8-2.9c.5-4.8-.8-9-3.1-12.6ZM9.7 14.6c-1.1 0-2-1-2-2.3s.9-2.3 2-2.3 2 1 2 2.3-.9 2.3-2 2.3Zm4.6 0c-1.1 0-2-1-2-2.3s.9-2.3 2-2.3 2 1 2 2.3-.9 2.3-2 2.3Z"/></svg>
    </div>
    <div class="divider"></div>
    <div class="pill active"><img src="${AVATAR}"></div>
    <div class="pill">DW</div>
    <div class="pill">+</div>
  </div>

  <div class="side">
    <div class="side-head">bot test</div>
    <div class="cat">Text channels</div>
    ${CHANNELS.map(([n, a]) => `<div class="chan${a ? ' active' : ''}"><span class="hash">#</span>${n}</div>`).join('\n    ')}
    <div class="side-user"><div class="av"></div>
      <div><div class="nm">fumu</div><div class="st">Online</div></div></div>
  </div>

  <div class="chat">
    <div class="chat-head"><span class="hash">#</span><span class="nm">rift-recap</span>
      <span class="topic">Post-game recaps for the stack</span></div>
    <div class="scroll" id="scroll"><div class="stream" id="stream"></div></div>
    <div class="composer"><div class="composer-wrap">
      <div class="ac" id="ac" style="display:none"></div>
      <div class="input"><div class="plus">+</div>
        <div class="field empty" id="field">Message #rift-recap</div></div>
    </div></div>
  </div>

  <div class="members">
    <div class="cat">Online — 6</div>
    <div class="member"><div class="av" style="background:#1e1f22;overflow:hidden">
        <img src="${AVATAR}" style="width:32px;height:32px"></div>
      <span class="nm bot">Rift Recap</span><span class="tag">APP</span></div>
    ${['fumu', 'bibi', 'mimumashin', 'notkael', 'Graupel']
      .map((n, i) => `<div class="member"><div class="av" style="background:${
        ['#00a2e8','#880015','#22b14c','#ff7f27','#a349a4'][i]}"></div><span class="nm">${n}</span></div>`).join('\n    ')}
  </div>
</div>

<div class="caption" id="caption"><div class="k"></div><div class="l"></div><div class="d"></div></div>
<div class="titlecard" id="title" style="display:none"><div class="inner"></div></div>

<script>
const CARDS = ${JSON.stringify(Object.fromEntries(Object.entries(cards).map(([k, v]) => [k, container(v)])))};
const AVATAR = ${JSON.stringify(AVATAR)};
const FACE = '../../../web/public/jester.png';
const MSG_HEAD = (time) => '<div class="msg-head"><span class="author">Rift Recap</span>'
  + '<span class="bot-tag">APP</span><span class="time">' + time + '</span></div>';

const $ = (id) => document.getElementById(id);
const stream = $('stream'), scroll = $('scroll'), field = $('field'), ac = $('ac');

window.D = {
  reset () { stream.innerHTML = ''; this.clearInput(); this.hideCaption(); },

  /** append one bot message carrying a surface */
  post (key, opts = {}) {
    const { time = 'Today at 9:41 PM', reply = null } = opts;
    const card = CARDS[key];
    if (!card) throw new Error('no such surface: ' + key);
    const replyBar = reply
      ? '<div class="reply-ctx"><svg class="reply-spine" viewBox="0 0 12 8">'
        + '<path fill="none" stroke="#4e5058" stroke-width="2" d="M11 7H5a4 4 0 0 1-4-4V1"/></svg>'
        + '<img class="reply-av" src="' + AVATAR + '"><span class="reply-name">Rift Recap</span>'
        + '<span class="reply-text">' + reply + '</span></div>'
      : '';
    const el = document.createElement('div');
    el.className = 'msg' + (key === 'mayhem' ? ' plain' : '');
    el.innerHTML = replyBar + '<img class="avatar" src="' + AVATAR + '">'
      + '<div class="msg-main">' + MSG_HEAD(time) + '<div class="card-wrap">' + card + '</div></div>';
    stream.appendChild(el);
    this.bottom();
    return el;
  },

  /** a user's own slash-command message line, as Discord shows it after sending */
  postCommand (cmd) {
    const el = document.createElement('div');
    el.className = 'msg';
    el.innerHTML = '<div class="avatar" style="background:#00a2e8"></div>'
      + '<div class="msg-main"><div class="msg-head"><span class="author">fumu</span>'
      + '<span class="time">Today at 9:41 PM</span></div>'
      + '<div class="t" style="color:var(--text-mut);font-size:15px">used <span class="cmd-chip">'
      + '<img src="' + AVATAR + '">' + cmd + '</span></div></div>';
    stream.appendChild(el); this.bottom(); return el;
  },

  thinking () {
    const el = document.createElement('div');
    el.className = 'thinking'; el.id = 'thinking';
    el.innerHTML = '<img class="avatar" src="' + AVATAR + '">'
      + '<span>Rift Recap is thinking</span><span class="dots"><span></span><span></span><span></span></span>';
    stream.appendChild(el); this.bottom(); return el;
  },
  clearThinking () { const t = $('thinking'); if (t) t.remove(); },

  /* ------------------------------------------------------------- input */
  setInput (text, { chip = null } = {}) {
    field.classList.remove('empty');
    field.innerHTML = (chip ? '<span class="cmd-chip"><img src="' + AVATAR + '">' + chip + '</span> ' : '')
      + text + '<span class="caret"></span>';
  },
  clearInput () { field.className = 'field empty'; field.textContent = 'Message #rift-recap'; this.hideAutocomplete(); },

  autocomplete (items, sel = 0) {
    ac.style.display = '';
    ac.innerHTML = '<div class="ac-head">Commands matching your search</div>'
      + items.map((it, i) => '<div class="ac-item' + (i === sel ? ' sel' : '') + '">'
        + '<img class="ic" src="' + AVATAR + '"><span class="cmd">' + it[0] + '</span>'
        + '<span class="desc">' + it[1] + '</span></div>').join('');
  },
  hideAutocomplete () { ac.style.display = 'none'; ac.innerHTML = ''; },

  /* ----------------------------------------------------------- scrolling */
  bottom () { scroll.scrollTop = scroll.scrollHeight; },
  scrollTo (px, smooth = true) { scroll.scrollTo({ top: px, behavior: smooth ? 'smooth' : 'auto' }); },
  scrollBy (px) { scroll.scrollBy({ top: px, behavior: 'smooth' }); },
  scrollTop () { return scroll.scrollTop; },
  maxScroll () { return scroll.scrollHeight - scroll.clientHeight; },

  /** park the last message's top near the top of the viewport */
  frameLast (offset = 12) {
    const el = stream.lastElementChild; if (!el) return;
    scroll.scrollTo({ top: Math.max(0, el.offsetTop - offset), behavior: 'smooth' });
  },

  /* ------------------------------------------------------------- buttons */
  press (label) {
    const b = [...document.querySelectorAll('.btn')].find((x) => x.textContent.trim().startsWith(label));
    if (b) { b.classList.add('pressed'); setTimeout(() => b.classList.remove('pressed'), 420); }
    return !!b;
  },

  /** open the fold-out on the last card */
  unfold () {
    const fold = [...document.querySelectorAll('.fold')].pop();
    if (fold) fold.classList.add('open');
    this.bottom();
  },

  /** the bot's own 🔥, and a few more people adding theirs */
  cheer (count) {
    const main = [...document.querySelectorAll('.msg-main')].pop();
    const old = main.querySelector('.cheer');
    const html = '🔥 <b>' + count + '</b>';
    if (old) old.innerHTML = html;
    else { const el = document.createElement('div'); el.className = 'cheer'; el.innerHTML = html; main.appendChild(el); }
    this.bottom();
  },

  /** swap the last posted card for another surface, as a button edit would */
  swapLast (key) {
    const w = [...document.querySelectorAll('.card-wrap')].pop();
    if (w) w.innerHTML = CARDS[key];
    this.bottom();
  },

  /* ------------------------------------------------------- captions/titles */
  caption (k, l, d = '') {
    const c = $('caption');
    c.querySelector('.k').textContent = k;
    c.querySelector('.l').textContent = l;
    c.querySelector('.d').textContent = d;
    c.classList.add('on');
  },
  hideCaption () { $('caption').classList.remove('on'); },

  title (inner) { const t = $('title'); t.querySelector('.inner').innerHTML = inner + '<img class="face" src="' + FACE + '">';
    t.style.display = ''; t.classList.remove('fade'); void t.offsetWidth; t.classList.add('fade'); },
  hideTitle () { $('title').style.display = 'none'; },

  /** resolve once every image in the document has settled */
  async images () {
    const imgs = [...document.images].filter((i) => !i.complete);
    await Promise.all(imgs.map((i) => new Promise((r) => {
      i.addEventListener('load', r, { once: true });
      i.addEventListener('error', r, { once: true });
      setTimeout(r, 4000);
    })));
    return document.images.length;
  },

  /** how many images failed to load — used to verify fidelity before recording */
  brokenImages () {
    return [...document.images].filter((i) => i.complete && i.naturalWidth === 0)
      .map((i) => i.src).slice(0, 20);
  },

  surfaces () { return Object.keys(CARDS); },
};
</script>
</body></html>`

fs.writeFileSync(OUT, html)
console.log('wrote', OUT, (html.length / 1024).toFixed(0) + 'kb')
