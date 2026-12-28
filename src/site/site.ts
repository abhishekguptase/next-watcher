import app from '../app.json'

/* The page at the front door. Scrolling moves one scene along: six posters leave their circle for the desktop app, then for the phone. */

const $ = <T extends HTMLElement>(q: string, from: ParentNode = document) => from.querySelector<T>(q)!
const all = <T extends HTMLElement>(q: string, from: ParentNode = document) => [...from.querySelectorAll<T>(q)]
const still = matchMedia('(prefers-reduced-motion: reduce)')
const clamp = (n: number, a = 0, b = 1) => Math.min(b, Math.max(a, n))
/** How far `p` is between two points of the scroll, from 0 to 1. */
const span = (p: number, from: number, to: number) => clamp((p - from) / (to - from))
const ease = (t: number) => (t < .5 ? 4 * t ** 3 : 1 - (2 - 2 * t) ** 3 / 2)
const out = (t: number) => 1 - (1 - t) ** 4
const mix = (a: number, b: number, t: number) => a + (b - a) * t

// Where the six posters sit in the two screenshots, as parts of their width and height.
const DESK = [.2, .33194, .46389, .59583, .72778, .85972].map(x => ({ x, y: .35667, w: .11806, round: .0824 }))
const HAND = [0, 1, 2, 3, 4, 5].map(i => ({ x: (53 + i % 3 * 336) / 1080, y: (i < 3 ? 656 : 1299) / 2400, w: 299 / 1080, round: .14 }))

const stage = $('.stage'), scene = $('.scene'), title = $('h1', scene), disc = $('.disc'), pool = $('.pool'), words = all('.words i'), desk = $('[data-window]'), hand = $('[data-phone]'), cards = all('.card'), [capDesk, capHand] = all('.caption'), top = $('.top')
/** Covers each poster in a screenshot until the real one lands there. */
const slots = (on: HTMLElement, at: typeof DESK) => at.map(s => {
  const d = document.createElement('div')
  d.className = 'slot'
  d.style.cssText = `left:${s.x * 100}%;top:${s.y * 100}%;width:${s.w * 100}%;aspect-ratio:2/3;border-radius:${s.round * 100}%/${s.round * 66.7}%`
  on.append(d)
  return d
})
const deskSlots = slots(desk, DESK), handSlots = slots(hand, HAND)

// Split into letters that can move one by one; the links carry their names in a label
let nth = 0
for (const el of all('.roll')) {
  if (el.closest('.visit')) nth = 0
  el.replaceChildren(...[...el.textContent!].map(c => { const i = document.createElement('i'); i.textContent = i.dataset.c = c; i.style.setProperty('--n', String(nth++)); return i }))
}

let W = 0, H = 0, narrow = false, edge = 0, cw = 0, floor = 0, deskW = 0, handW = 0, rim = 0
function measure() {
  W = scene.clientWidth; H = scene.clientHeight; narrow = innerWidth <= 860; edge = parseFloat(getComputedStyle(capDesk).left)
  floor = H * (narrow ? .955 : .945)
  cw = Math.min(W * (narrow ? .62 : .23), (floor - title.offsetTop - title.offsetHeight - H * .035) / 1.5)
  deskW = narrow ? W - edge * 2 : Math.min(W * .62, H * .74 * 1.6)
  handW = narrow ? Math.min(W * .62, H * .6 * .45) : H * .74 * .45
  desk.style.width = `${deskW}px`; hand.style.width = `${handW}px`; rim = parseFloat(getComputedStyle(hand).borderLeftWidth)
  for (const c of cards) c.style.width = `${cw}px`
}

const place = (el: HTMLElement, x: number, y: number, s: number) => { el.style.transform = `translate3d(${x}px,${y}px,0) scale(${s})` }
const show = (el: HTMLElement, o: number) => { el.style.opacity = String(o); el.style.visibility = o > 0 ? 'visible' : 'hidden' }
const COLOURS = [[33, 44, 72], [248, 248, 246], [248, 248, 246]]

// The posters stand in a circle; `front` is the one asked for and `turned` where the circle has got to
let front = 0, turned = 0
/** How many places poster `i` is from the front, the short way round. */
const away = (i: number) => ((i - turned + 3) % 6 + 6) % 6 - 3

/** Draws the scene at `p` of the way through; `t` is how far the opening has come. */
function draw(p: number, t: number) {
  // The computer rises, then steps back to make room for the phone
  const up = out(span(p, .08, .3)), back = ease(span(p, .52, .72)), scale = mix(1, narrow ? .8 : .78, back)
  const deskH = deskW / 1.6, dx0 = narrow ? edge : W - edge - deskW, dy0 = narrow ? Math.max(H * .34, (H * 1.24 - deskH) / 2) : (H - deskH) / 2 + H * .03
  const hx = narrow ? (W - handW) / 2 : W - edge - handW - rim * 2, hh = handW / .45, rise = out(span(p, .5, .68))
  const hy = mix(H * 1.1, narrow ? H * .96 - hh : (H - hh) / 2 + H * .03, rise)
  const dx = mix(dx0, narrow ? W * .1 : hx + handW * .34 - deskW * scale, back), dy = mix(H * 1.08, mix(dy0, narrow ? H * .33 : dy0 + deskH * .05, back), up)
  place(desk, dx, dy, scale); desk.style.visibility = up > 0 ? 'visible' : 'hidden'
  place(hand, hx, hy, 1); hand.style.visibility = rise > 0 ? 'visible' : 'hidden'

  const gone = span(p, .02, .12)
  title.style.transform = `translate3d(0,${-gone * H * .3}px,0)`; title.style.opacity = String(1 - gone); title.style.visibility = gone < 1 ? 'visible' : 'hidden'
  disc.style.transform = `translate3d(0,${ease(span(p, .04, .24)) * H * .75 + (1 - out(clamp(t * 1.3))) * H * .6}px,0)`
  const first = span(p, .32, .39) * (1 - span(p, .5, .56)), next = span(p, .7, .78), lift = (el: HTMLElement, o: number, from: number) => { show(el, o); el.style.transform = `translate3d(0,calc(${narrow ? 0 : -50}% + ${from}px),0)` }
  lift(capDesk, first, (1 - span(p, .32, .42)) * 40 - span(p, .5, .56) * 40); lift(capHand, next, (1 - out(next)) * 40)

  // A poster is only shown where the screenshot doesn't already have it
  const landed = span(p, .455, .485), left = span(p, .54, .555), home = span(p, .865, .89)
  const seen = p < .52 ? 1 - landed : left * (1 - home)
  for (const s of deskSlots) s.style.opacity = String(1 - span(p, .45, .455))
  for (const s of handSlots) s.style.opacity = String(1 - span(p, .86, .865))
  cards.forEach((el, i) => {
    const go = ease(span(p, .09 + i * .026, .3 + i * .03)), on = ease(span(p, .56 + i * .024, .73 + i * .026)), d = DESK[i], h = HAND[i]
    // The opening: they come up as one pile and open out to either side
    const deal = out(clamp(t * 1.5 - .25)), o = away(i) * deal, n = Math.abs(o), side = Math.sign(o), aw = cw * (1 - .2 * n + .02 * n * n)
    const ax = W / 2 + side * cw * (.93 * n - .075 * n * n) - aw / 2, ay = mix(H * 1.08, floor - aw * 1.5, out(clamp(t * 1.6)))
    const bx = dx + d.x * deskW * scale, by = dy + d.y * deskH * scale, bw = d.w * deskW * scale
    const cx = hx + rim + h.x * handW, cy = hy + rim + h.y * hh, cwide = h.w * handW
    const arc = Math.sin(Math.PI * go) * -H * .1 + Math.sin(Math.PI * on) * -H * .12, turn = Math.sin(Math.PI * go) * (i % 2 ? 9 : -9) + Math.sin(Math.PI * on) * (i % 2 ? -10 : 10)
    const w = mix(mix(aw, bw, go), cwide, on), x = mix(mix(ax, bx, go), cx, on), y = mix(mix(ay, by, go), cy, on) + arc
    el.style.transform = `translate3d(${x + w / 2}px,${y + w * .75}px,0) perspective(${cw * 4}px) rotateY(${-side * Math.min(1, n) * 32 * (1 - go)}deg) rotate(${turn}deg) scale(${w / cw}) translate(-50%,-50%)`
    // The one at the back is out of sight until they all take off
    el.style.opacity = String(seen * Math.max(clamp(3 - Math.abs(away(i))), span(go, 0, .3)))
    el.style.zIndex = p < .3 ? String(Math.round(20 - n * 4)) : ''
    el.style.pointerEvents = p < .04 && t >= 1 && n < 2.6 ? 'auto' : 'none'
  })
  // A light circle opens behind the computer, then follows the phone
  const px0 = dx0 + deskW / 2, px1 = narrow ? W / 2 : hx - handW * .1, half = pool.offsetWidth / 2
  pool.style.transform = `translate3d(${mix(px0, px1, back) - half}px,${mix(narrow ? dy0 + deskH / 2 : H * .53, narrow ? H * .62 : H * .5, back) - half}px,0) scale(${out(span(p, .2, .42))})`
  top.classList.toggle('night', p < .17)
  const [from, to, k] = p < .5 ? [COLOURS[0], COLOURS[1], ease(span(p, .1, .28))] : [COLOURS[1], COLOURS[2], ease(span(p, .52, .7))]
  scene.style.backgroundColor = `rgb(${from.map((n, i) => Math.round(mix(n, to[i], k))).join()})`
}

let shown = false, at = -1, began = 0, frame = 0, before = 0
/** Follows the scroll a little behind it, and rests once it has caught up. */
function tick(now: number) {
  began ||= now
  const room = stage.offsetHeight - H, want = clamp(scrollY / room), t = still.matches ? 1 : clamp((now - began) / 1700), dt = Math.min(50, now - before)
  before = now
  // Without motion, the scene changes in three steps instead of flying between them
  const goal = still.matches ? (want < .25 ? 0 : want < .6 ? .495 : 1) : want
  at = at < 0 || still.matches ? goal : at + (goal - at) * (1 - Math.exp(-dt / 90))
  if (Math.abs(goal - at) < .0002) at = goal
  turned = still.matches ? front : turned + (front - turned) * (1 - Math.exp(-dt / 190))
  if (Math.abs(front - turned) < .0005) turned = front
  draw(at, t)
  frame = at === goal && t >= 1 && turned === front ? 0 : requestAnimationFrame(tick)
}
const wake = () => { if (shown && !frame) { before = performance.now(); frame = requestAnimationFrame(tick) } }

addEventListener('scroll', wake, { passive: true })
new ResizeObserver(() => { measure(); wake() }).observe(scene)
/** The page takes over from its skeleton once the letters and the pictures on show have arrived, or have taken too long. */
async function open() {
  const inView = all<HTMLImageElement>('main img').filter(i => { const b = i.getBoundingClientRect(); return b.width && b.bottom > 0 && b.top < innerHeight })
  await Promise.race([Promise.allSettled([document.fonts.load('700 1em "Inter Variable"'), ...cards.map(c => $<HTMLImageElement>('img', c).decode()), ...inView.map(i => i.decode())]), new Promise(done => setTimeout(done, 3000))])
  // Someone who has been looking at the skeleton sees it fill in; otherwise the posters make their entrance
  if (performance.now() > 900) began = -1e6; else document.documentElement.classList.add('enter')
  shown = true
  measure()
  tick(performance.now())
  document.documentElement.classList.add('ready')
}
void open()
void document.fonts.ready.then(() => { measure(); wake() })
addEventListener('pagehide', () => { try { if (scrollY > innerHeight * .75) sessionStorage.setItem('site.low', '1'); else sessionStorage.removeItem('site.low') } catch { /* private window */ } })
still.addEventListener('change', wake)

// ---- The poster in front ----

function bring(to: number) {
  const was = (front % 6 + 6) % 6, now = (to % 6 + 6) % 6
  front = to
  if (was === now) return
  words.forEach((w, i) => { w.className = i === now ? 'on' : i === was ? 'off' : '' })
  wake()
}
// Keeps turning while it is on show, and leaves you time to look at one you picked
let picked = -1e5
setInterval(() => { if (shown && !still.matches && !document.hidden && at < .02 && performance.now() - picked > 6000) bring(front + 1) }, 2300)
cards.forEach((el, i) => el.addEventListener('click', () => { picked = performance.now(); bring(front + Math.round(away(i))) }))

// ---- Pictures that change ----

const PICTURES = import.meta.glob<string>('./img/*.webp', { eager: true, query: '?url', import: 'default' })
const url = (name: string) => PICTURES[`./img/${name}.webp`]
/** Lays the new picture over the old one, uncovering it as `frames` say, then drops the old. */
async function swap(box: HTMLElement, name: string, alt: string, frames: Keyframe[], duration = 800) {
  const img = new Image()
  img.src = url(name); img.alt = alt
  box.dataset.now = name
  try { await img.decode() } catch { return }
  if (box.dataset.now !== name) return
  const old = all('img', box)
  box.append(img)
  if (!still.matches) await img.animate(frames, { duration, easing: 'cubic-bezier(.65, 0, .2, 1)' }).finished.catch(() => {})
  for (const o of old) o.remove()
}
/** One choice at a time, by pointer or by arrow keys. */
function choices(list: HTMLElement[], state: string, pick: (el: HTMLElement, e: Event) => void) {
  const choose = (el: HTMLElement, e: Event) => {
    if (el.getAttribute(state) === 'true') return
    for (const x of list) { x.setAttribute(state, String(x === el)); x.tabIndex = x === el ? 0 : -1 }
    pick(el, e)
  }
  list.forEach((el, i) => {
    el.tabIndex = i ? -1 : 0
    el.addEventListener('click', e => choose(el, e))
    el.addEventListener('keydown', e => {
      const n = ['ArrowDown', 'ArrowRight'].includes(e.key) ? i + 1 : ['ArrowUp', 'ArrowLeft'].includes(e.key) ? i - 1 : e.key === 'Home' ? 0 : e.key === 'End' ? list.length - 1 : undefined
      if (n === undefined) return
      e.preventDefault()
      const to = list[(n + list.length) % list.length]
      to.focus(); choose(to, e)
    })
  })
}

const view = $('.tour-view'), pages = all('.tabs button')
let page = 0
choices(pages, 'aria-selected', el => {
  const n = pages.indexOf(el), down = n > page, name = el.dataset.page!, label = $('b', el).textContent
  page = n
  view.setAttribute('aria-labelledby', el.id)
  const edge = down ? 'inset(100% 0 0 0)' : 'inset(0 0 100% 0)', shift = down ? '12%' : '-12%'
  void swap($('.window', view), `desktop-${name}`, `${label} on a computer`, [{ clipPath: edge, transform: `translateY(${shift})` }, { clipPath: 'inset(0)', transform: 'none' }])
  void swap($('.phone', view), `phone-${name}`, `${label} in the Android app`, [{ transform: `translateX(${down ? 100 : -100}%)` }, { transform: 'none' }], 700)
})

const sheet = $('.looks .window'), rail = $('.rail')
all('.hang', rail).forEach((h, i) => h.style.setProperty('--n', String(i)))
new IntersectionObserver((seen, me) => { if (seen.some(s => s.isIntersecting)) { me.disconnect(); rail.classList.add('in') } }, { threshold: .6 }).observe(rail)
choices(all('.rail button'), 'aria-checked', (el, e) => {
  // The new style spreads from the name you pressed
  const r = sheet.getBoundingClientRect(), b = el.getBoundingClientRect(), x = (e instanceof MouseEvent && e.clientX ? e.clientX : b.left + b.width / 2) - r.left, y = b.bottom - r.top, look = el.dataset.look!
  for (const x of all('.pull', rail)) x.classList.remove('pull')
  void el.offsetWidth // so that the swing starts over
  el.classList.add('pull')
  const far = Math.hypot(Math.max(x, r.width - x), r.height - y)
  void swap(sheet, look === 'classic' ? 'desktop-home' : `look-${look}`, `Home in the ${el.textContent} style`, [{ clipPath: `circle(${Math.max(0, -y)}px at ${x}px ${y}px)` }, { clipPath: `circle(${far}px at ${x}px ${y}px)` }], 1000)
})
// Fetched as their section comes near, so the first change is as quick as the rest
new IntersectionObserver((seen, me) => { if (seen.some(s => s.isIntersecting)) { me.disconnect(); for (const k in PICTURES) if (!/poster|library/.test(k)) new Image().src = PICTURES[k] } }, { rootMargin: '60% 0px' }).observe($('.tour'))

// ---- The name ----

$('[data-version]').textContent = `, version ${app.version}`
const credit = $('.credit'), name = $('.name'), letters = all('.name > span').flatMap(word => {
  const parts = [...word.textContent!].map(c => { const i = document.createElement('i'), u = document.createElement('u'); u.textContent = c; i.append(c, u); return i })
  word.replaceChildren(...parts)
  return parts
})
letters.forEach((l, i) => l.style.setProperty('--n', String(i)))
const blue = letters.map(l => l.lastElementChild as HTMLElement), lifted = letters.map(() => 0), speed = letters.map(() => 0)
let spots: [number, number][] = [], wide = 1, tall = 1, px = 0, py = 0, near = false, on = false, busy = 0, last = 0, clock = 0
// Measured once per size, so that nothing has to be measured while it moves
new ResizeObserver(() => { spots = letters.map(l => [l.offsetLeft + l.offsetWidth / 2, l.offsetTop + l.offsetHeight / 2]); wide = name.offsetWidth; tall = letters[0].offsetHeight }).observe(name)
/** A wave strolls through the name; letters near the pointer rise to it instead. */
function sway(now: number) {
  const dt = Math.min(32, now - last) / 1000
  last = now; clock += dt
  const wave = (clock % 4.2) / 2.4 * 1.5 - .25
  letters.forEach((l, i) => {
    const [x, y] = spots[i], d = near ? Math.hypot(x - px, (y - py) * .8) / (tall * 1.5) : Math.abs(wave - (x / wide)) * 5, k = clamp(1 - d), goal = k * k * (3 - 2 * k) * (near ? 1 : .7)
    // A light spring: quick to follow, soft to settle
    speed[i] += ((goal - lifted[i]) * 190 - speed[i] * 21) * dt
    lifted[i] += speed[i] * dt
    l.style.transform = `translate3d(0,${(-lifted[i] * tall * .13).toFixed(2)}px,0)`
    blue[i].style.opacity = clamp(lifted[i]).toFixed(3)
  })
  busy = on && !still.matches ? requestAnimationFrame(sway) : 0
}
credit.addEventListener('pointermove', e => { const b = name.getBoundingClientRect(), a = name.offsetLeft, t = name.offsetTop; px = e.clientX - b.left + a; py = e.clientY - b.top + t; near = py > t - tall * .8 && py < t + b.height + tall * .5 })
for (const end of ['pointerleave', 'pointercancel']) credit.addEventListener(end, () => { near = false; clock = 0 })
new IntersectionObserver(([s]) => {
  if (s.intersectionRatio > .35) credit.classList.add('in')
  on = s.isIntersecting
  if (on && !busy && !still.matches) { last = performance.now(); clock = -1.1; busy = requestAnimationFrame(sway) }
}, { threshold: [0, .36] }).observe(credit)
