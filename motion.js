// What moves on the site, all from one idea: a light made of dots. The full stop after the title lands and switches it on, it follows
// the pointer, a press sends a ring through it, and it uncovers each part of the page the first time that part is reached.
// The About page has its own: a straight beam goes down it, the way a page is read, and comes to rest as a low sea of light.
// Without this file, or where less motion is wanted, the light is a still picture and everything is simply there (style.css).
(() => {
  const root = document.documentElement
  if (!root.classList.contains('live')) return

  // The order in which the dots of eight by eight are lit, and the greys they are lit in. 0 is nothing: the page shows through.
  let order = [[0]]
  for (let n = 1; n < 8; n *= 2) order = Array.from({ length: n * 2 }, (_, y) => Array.from({ length: n * 2 }, (_, x) => 4 * order[y % n][x % n] + [[0, 2], [3, 1]][+(y >= n)][+(x >= n)]))
  const BAYER = Float32Array.from(order.flat(), v => (v + .5) / 64)
  const grey = v => (255 << 24 | v << 16 | v << 8 | v) >>> 0
  const GROUND = grey(0x0a), GREYS = Uint32Array.of(0, grey(0x26), grey(0x4a), grey(0x78), grey(0xa8))

  const clamp = (v, a, b) => Math.min(b, Math.max(a, v)), out = t => 1 - (1 - t) ** 3
  const mouse = e => e.pointerType !== 'touch'
  const big = () => innerWidth < 760 ? 2 : innerWidth < 1200 ? 3 : 4

  /** A value that is pulled to where it should be and keeps its speed when that changes halfway. */
  class Spring {
    constructor(at = 0, pull = 170, drag = 26) { this.at = this.to = at; this.v = 0; this.pull = pull; this.drag = drag }
    set(at) { this.at = this.to = at; this.v = 0 }
    step(dt) { this.v += ((this.to - this.at) * this.pull - this.v * this.drag) * dt; this.at += this.v * dt }
    get still() { return Math.abs(this.to - this.at) < .002 && Math.abs(this.v) < .01 }
  }

  /** The light of one box. It only draws while it is on the screen and something in it changes. */
  class Light {
    constructor(host, { dot = () => 2, rx = 190, ry = 84, top = 4.6, awake = false } = {}) {
      Object.assign(this, { host, dot, rx, ry, top, awake, rings: [], seen: false, last: 0, drawn: 0, asked: 0 })
      this.on = new Spring(0); this.x = new Spring(0, 140, 17); this.y = new Spring(0, 140, 17); this.near = new Spring(0, 120, 22)
      this.canvas = Object.assign(document.createElement('canvas'), { className: 'dots', ariaHidden: 'true' })
      this.pen = this.canvas.getContext('2d')
      host.prepend(this.canvas); this.fit() // it has its size from the start, or the browser counts it as something that jumps
      new ResizeObserver(() => { this.fit(); this.draw(performance.now()); this.wake() }).observe(host)
      new IntersectionObserver(([e]) => { this.seen = e.isIntersecting; this.wake() }).observe(host)
    }
    fit() {
      const px = this.dot(), w = Math.ceil(this.host.clientWidth / px), h = Math.ceil(this.host.clientHeight / px)
      if (!w || !h || (w === this.w && h === this.h && px === this.px)) return
      Object.assign(this, { px, w, h }); this.canvas.width = w; this.canvas.height = h
      this.canvas.style.width = w * px + 'px'; this.canvas.style.height = h * px + 'px'
      this.image = this.pen.createImageData(w, h); this.dots = new Uint32Array(this.image.data.buffer)
      this.sx = new Float32Array(w)
      this.far = new Float32Array(w * h) // how far each dot is from the corner; 1 is where the light ends
      for (let y = 0, i = 0; y < h; y++) for (let x = 0; x < w; x++, i++) this.far[i] = Math.hypot((w - .5 - x) / this.rx, (h - .5 - y) / this.ry)
    }
    /** A place on the screen, in dots of this light. It hangs in the bottom right corner, as its picture does. */
    place(cx, cy) { const r = this.host.getBoundingClientRect(); return [this.w - (r.right - cx) / this.px, this.h - (r.bottom - cy) / this.px] }
    ring(cx, cy, { reach = 150, wide = 11, life = .9, strong = 2.6 } = {}) { const [x, y] = this.place(cx, cy); this.rings.push({ x, y, reach, wide, life, strong, age: 0 }); this.wake() }
    follow(e) {
      const [x, y] = this.place(e.clientX, e.clientY)
      if (!this.near.to && this.near.at < .05) { this.x.set(x); this.y.set(y) } // it comes up where the pointer is, not on its way there
      this.x.to = x; this.y.to = y; this.near.to = 1; this.wake()
    }
    leave() { this.near.to = 0; this.wake() }
    get busy() { return this.rings.length > 0 || [this.on, this.near].some(s => !s.still) || (this.near.at > .01 && !(this.x.still && this.y.still)) }
    wake() { if (!this.asked && this.seen && (this.awake || this.busy)) { this.last = performance.now(); this.asked = requestAnimationFrame(t => this.frame(t)) } }
    frame(t) {
      this.asked = 0
      if (!this.seen) return
      const dt = clamp((t - this.last) / 1000, 0, .05), busy = this.busy
      // On its own it only breathes, and half the frames are plenty for that
      if (busy || t - this.drawn > 32) {
        for (let n = 0; n < 4; n++) for (const s of [this.on, this.x, this.y, this.near]) s.step(dt / 4)
        for (const r of this.rings) r.age += dt
        this.rings = this.rings.filter(r => r.age < r.life)
        this.last = t; this.draw(t)
      }
      if (this.awake || this.busy) this.asked = requestAnimationFrame(t => this.frame(t))
      else { for (const s of [this.on, this.near]) s.set(s.to); this.draw(t) }
    }
    draw(t) {
      if (!this.w) return
      const { w, h, dots, far, sx } = this, s = t / 1000, on = Math.max(0, this.on.at), near = this.near.at
      const size = on * (1 + .035 * Math.sin(s * .8)), top = this.top * Math.min(1, .35 + .65 * on), R = 30
      for (let x = 0; x < w; x++) sx[x] = Math.sin(x * .05 + s * .7)
      for (let y = 0, i = 0; y < h; y++) {
        const wave = Math.sin(y * .075 - s * .55) * .42, line = (y - h & 7) * 8
        for (let x = 0; x < w; x++, i++) {
          const u = size > .01 ? 1 - far[i] / size : 0
          let v = u > 0 ? top * u * Math.sqrt(u) + wave * sx[x] * Math.min(1, u * 3) : 0
          if (near > .01) { const dx = x - this.x.at, dy = y - this.y.at, d = dx * dx + dy * dy; if (d < R * R) { const k = 1 - Math.sqrt(d) / R; v += near * 2.1 * k * k * (3 - 2 * k) } }
          for (const r of this.rings) {
            const a = r.age / r.life, k = 1 - Math.abs(Math.hypot(x - r.x, y - r.y) - r.reach * out(a)) / r.wide
            if (k > 0) v += r.strong * (1 - a) * k
          }
          dots[i] = v > 0 ? GREYS[Math.min(4, v + BAYER[line + (x - w & 7)] | 0)] : 0
        }
      }
      this.pen.putImageData(this.image, 0, 0); this.drawn = t
    }
  }

  /** The light of the About page. A beam comes down with the words behind it, and lies down along the bottom as water does:
   *  it rises under the pointer, and a press sends a wave to both sides. */
  class Sea extends Light {
    /** The words are uncovered by style.css, so they never wait for this file; the beam reads its place from them. */
    scan(words) { this.fall = words.getAnimations()[0]; this.wake() }
    get beam() { const f = this.fall, t = f && f.playState !== 'finished' ? f.currentTime / f.effect.getTiming().duration : 1; return t < 1 ? 1 - (1 - t) ** 2 : 1 }
    get busy() { return super.busy || this.beam < 1 || this.on.to < 1 }
    draw(t) {
      if (!this.w) return
      const { w, h, dots, px, sx } = this, s = t / 1000, at = this.beam, near = Math.max(0, this.near.at)
      if (at > .72 && !this.on.to) { this.on.pull = 30; this.on.drag = 7; this.on.to = 1 } // it rises to meet the beam, a little too far, and settles
      const deep = clamp(h * px * .2, 96, 132) / px * Math.max(0, this.on.at), lift = 56 / px, R = 170 / px
      for (let x = 0; x < w; x++) {
        const c = x * px
        let top = deep * (1 + .2 * Math.sin(c * .0062 + s * .55) + .13 * Math.sin(c * .0151 - s * .8))
        const d = Math.abs(x - this.x.at) / R
        if (near > .01 && d < 1) top += near * lift * (1 - d * d) ** 2
        for (const r of this.rings) { const a = r.age / r.life, k = 1 - Math.abs(Math.abs(x - r.x) - r.reach * out(a)) / r.wide; if (k > 0) top += lift * r.strong * (1 - a) * k * k * (3 - 2 * k) }
        sx[x] = top
      }
      const line = at * (h + 14) - 7, bright = 3.9 * Math.min(1, (1 - at) * 9), wide = 52 / px
      for (let y = 0, i = 0; y < h; y++) {
        const up = h - .5 - y, row = (y - h & 7) * 8, k = 1 - Math.abs(y - line) / wide, b = k > 0 ? bright * k * k : 0
        for (let x = 0; x < w; x++, i++) {
          const u = 1 - up / sx[x], v = Math.max(b, u > 0 && sx[x] > .5 ? 4.1 * u * Math.sqrt(u) : 0)
          dots[i] = v > 0 ? GREYS[Math.min(4, v + BAYER[row + (x - w & 7)] | 0)] : 0
        }
      }
      this.pen.putImageData(this.image, 0, 0); this.drawn = t
    }
  }

  /** A box is under a black cover until it is reached. Then the light runs over it: from its top left to the corner where the light
   *  lives, or on the About page straight down, row after row. */
  function uncover(box, down, then) {
    const veil = Object.assign(document.createElement('canvas'), { className: 'veil', ariaHidden: 'true' })
    let gone = false
    const end = () => { if (gone) return; gone = true; veil.remove(); box.removeEventListener('focusin', end); then?.() }
    box.append(veil); box.addEventListener('focusin', end) // whoever comes by keyboard waits for nothing
    return () => {
      if (gone) return
      const px = Math.max(3, big()), w = Math.ceil(veil.clientWidth / px), h = Math.ceil(veil.clientHeight / px), pen = veil.getContext('2d')
      veil.width = w; veil.height = h; veil.style.background = 'none'
      const image = pen.createImageData(w, h), dots = new Uint32Array(image.data.buffer), WIDE = down ? 34 : 52, side = down ? 0 : .5, all = w * side + h + WIDE
      const long = clamp(all * 3.2, 650, 1000); let from = 0, lit = false // a longer way takes a little longer
      const step = t => {
        if (gone) return
        from ||= t
        const p = Math.min(1, (t - from) / long), front = all * (1 - (1 - p) ** 2.2)
        for (let y = 0, i = 0; y < h; y++) for (let x = 0; x < w; x++, i++) {
          const e = (front - x * side - y) / WIDE, b = BAYER[(y - h & 7) * 8 + (x - w & 7)]
          if (e <= 0) dots[i] = GROUND
          else if (e >= 1 || (e - .34) / .66 > b) dots[i] = 0
          else dots[i] = GREYS[Math.min(4, 3.4 * Math.sin(Math.PI * Math.min(1, e * 1.25)) + b | 0)] || GROUND
        }
        pen.putImageData(image, 0, 0)
        if (p > .4 && !lit) { lit = true; then?.(); then = null }
        p < 1 ? requestAnimationFrame(step) : end()
      }
      requestAnimationFrame(step)
    }
  }

  /** Once, when a part comes into sight. */
  const reach = (el, margin, then) => { const eye = new IntersectionObserver(([e]) => { if (e.isIntersecting) { eye.disconnect(); then() } }, { rootMargin: `0px 0px -${margin}% 0px` }); eye.observe(el) }

  // The top of the page. On the home page the full stop lands, and the light goes out from there. On About the beam comes down.
  const hero = document.querySelector('.hero'), about = !!hero.closest('.about')
  const sky = new (about ? Sea : Light)(hero, { dot: big, rx: 236, ry: 132, top: 4.5, awake: true })
  let lands
  if (about) {
    const words = hero.querySelector('.wrap')
    sky.scan(words)
    words.addEventListener('focusin', () => sky.fall?.finish()) // whoever comes by keyboard waits for nothing
    lands = sky.fall ? Math.max(0, sky.fall.effect.getTiming().duration * .6 - sky.fall.currentTime) : 0
  } else {
    const stop = hero.querySelector('.stop'), fall = stop.getAnimations()[0], time = fall?.effect.getTiming(), LANDS = .5
    lands = fall ? Math.max(0, time.delay + time.duration * LANDS - fall.currentTime) : 0
    setTimeout(() => {
      const r = stop.getBoundingClientRect(); sky.fit()
      sky.ring(r.left + r.width / 2, r.bottom - r.height * .2, { reach: Math.hypot(sky.w, sky.h), wide: 20, life: 1.2, strong: 3.4 })
      sky.on.pull = 26; sky.on.drag = 9.5; sky.on.to = 1; sky.wake()
    }, lands)
  }
  hero.addEventListener('pointermove', e => mouse(e) && sky.follow(e))
  hero.addEventListener('pointerleave', () => sky.leave())
  hero.addEventListener('pointerdown', e => sky.ring(e.clientX, e.clientY, about ? { reach: sky.w * .7, wide: 130 / sky.px, life: 1.6, strong: 1.3 } : {}))

  // The titles of the parts come in, and their boxes are uncovered just behind them. What is already in sight waits for the top.
  const ready = performance.now() + lands + 120
  const later = (ms, then) => setTimeout(then, Math.max(ms, ready + ms - performance.now()))
  for (const title of document.querySelectorAll('.sec')) { title.classList.add('low'); reach(title, 10, () => later(0, () => title.classList.remove('low'))) }
  for (const box of document.querySelectorAll('.list, .cells, .end')) {
    let light
    if (box.matches('.end')) {
      light = new Light(box, { dot: () => innerWidth < 760 ? 2 : 4, awake: true })
      box.addEventListener('pointermove', e => mouse(e) && light.follow(e))
      box.addEventListener('pointerleave', () => light.leave())
      box.addEventListener('pointerdown', e => light.ring(e.clientX, e.clientY))
    }
    const go = uncover(box, about, () => { if (light) { light.on.pull = 40; light.on.drag = 12; light.on.to = 1; light.wake() } })
    reach(box, 18, () => later(about ? 240 : 120, go))
  }

  // What can be opened: the light comes out of its corner and stays near the pointer. By keyboard it is there at once.
  for (const link of document.querySelectorAll('.lit')) {
    const light = new Light(link), set = (to, pull) => { light.on.pull = pull; light.on.drag = 2 * Math.sqrt(pull); light.on.to = to; light.wake() }
    const off = () => { light.leave(); if (!link.matches(':focus-visible')) set(0, 900) }
    link.addEventListener('pointerenter', e => { if (mouse(e)) { set(1, 420); light.follow(e) } })
    link.addEventListener('pointermove', e => mouse(e) && light.follow(e))
    link.addEventListener('pointerdown', e => { set(1, 420); light.ring(e.clientX, e.clientY, { reach: 170, life: .6 }) })
    for (const e of ['pointerleave', 'pointercancel']) link.addEventListener(e, off)
    link.addEventListener('focus', () => { if (link.matches(':focus-visible')) { light.fit(); light.on.set(1); light.draw(performance.now()) } })
    link.addEventListener('blur', () => { if (!link.matches(':hover')) { light.on.set(0); light.draw(performance.now()) } })
  }

  // "projects" glides down the page for a pointer. From the keyboard it is a plain jump.
  document.querySelector('.nav a[href="#work"]')?.addEventListener('click', e => {
    if (!e.detail) return
    e.preventDefault(); history.pushState(null, '', '#work'); document.getElementById('work').scrollIntoView({ behavior: 'smooth' })
  })
})()
