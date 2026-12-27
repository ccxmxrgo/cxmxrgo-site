// What moves on the home page, all from one idea: a light made of dots. The full stop after the title lands and switches it on, it follows
// the pointer, a press sends a ring through it, and it uncovers each part of the page the first time that part is reached.
// About has its own idea, white on black turned over: see the function about.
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

  /** Once, when a part comes into sight. */
  const reach = (el, margin, then) => { const eye = new IntersectionObserver(([e]) => { if (e.isIntersecting) { eye.disconnect(); then() } }, { rootMargin: `0px 0px -${margin}% 0px` }); eye.observe(el) }

  if (document.querySelector('.about')) return about()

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

  /** A box is under a black cover until it is reached. Then the light runs over it, from its top left to the corner where the light lives. */
  function uncover(box, then) {
    const veil = Object.assign(document.createElement('canvas'), { className: 'veil', ariaHidden: 'true' })
    let gone = false
    const end = () => { if (gone) return; gone = true; veil.remove(); box.removeEventListener('focusin', end); then?.() }
    box.append(veil); box.addEventListener('focusin', end) // whoever comes by keyboard waits for nothing
    return () => {
      if (gone) return
      const px = Math.max(3, big()), w = Math.ceil(veil.clientWidth / px), h = Math.ceil(veil.clientHeight / px), pen = veil.getContext('2d')
      veil.width = w; veil.height = h; veil.style.background = 'none'
      const image = pen.createImageData(w, h), dots = new Uint32Array(image.data.buffer), WIDE = 52, all = w * .5 + h + WIDE
      const long = clamp(all * 3.2, 650, 1000); let from = 0, lit = false // a longer way takes a little longer
      const step = t => {
        if (gone) return
        from ||= t
        const p = Math.min(1, (t - from) / long), front = all * (1 - (1 - p) ** 2.2)
        for (let y = 0, i = 0; y < h; y++) for (let x = 0; x < w; x++, i++) {
          const e = (front - x * .5 - y) / WIDE, b = BAYER[(y - h & 7) * 8 + (x - w & 7)]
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

  // The top of the page: the full stop lands, and the light goes out from there
  const hero = document.querySelector('.hero'), stop = hero.querySelector('.stop')
  const sky = new Light(hero, { dot: big, rx: 236, ry: 132, top: 4.5, awake: true })
  const fall = stop.getAnimations()[0], time = fall?.effect.getTiming(), LANDS = .5
  const lands = fall ? Math.max(0, time.delay + time.duration * LANDS - fall.currentTime) : 0
  setTimeout(() => {
    const r = stop.getBoundingClientRect(); sky.fit()
    sky.ring(r.left + r.width / 2, r.bottom - r.height * .2, { reach: Math.hypot(sky.w, sky.h), wide: 20, life: 1.2, strong: 3.4 })
    sky.on.pull = 26; sky.on.drag = 9.5; sky.on.to = 1; sky.wake()
  }, lands)
  hero.addEventListener('pointermove', e => mouse(e) && sky.follow(e))
  hero.addEventListener('pointerleave', () => sky.leave())
  hero.addEventListener('pointerdown', e => sky.ring(e.clientX, e.clientY))

  // The titles of the parts rise, and their boxes are uncovered just behind them. What is already in sight waits for the top.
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
    const go = uncover(box, () => { if (light) { light.on.pull = 40; light.on.drag = 12; light.on.to = 1; light.wake() } })
    reach(box, 18, () => later(120, go))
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

  /** About: whatever is white turns what it covers black. Each title starts on a white disc that shrinks into its full stop (style.css).
   *  At the top that full stop is alive: it leaves its place, grows and goes with the pointer, and comes back to end the word. */
  function about() {
    const hero = document.querySelector('.hero'), stop = hero.querySelector('.stop'), SIZE = 160
    const lens = Object.assign(document.createElement('div'), { className: 'lens', ariaHidden: 'true' }); hero.append(lens)
    const x = new Spring(0, 130, 15), y = new Spring(0, 130, 15), r = new Spring(0, 210, 19), all = [x, y, r]
    let out = false, going = false, begun = false, asked = 0, last = 0, back = 0
    /** Where the full stop stands and how big it is. The numbers are the font's own, for a letter one em high. */
    const home = () => { const h = hero.getBoundingClientRect(), s = stop.getBoundingClientRect(), em = parseFloat(getComputedStyle(stop).fontSize); return [s.left - h.left + .1484 * em, s.top - h.top + .761 * em, .1015 * em] }
    const to = (...at) => { at.forEach((v, i) => { all[i].to = v }); if (!asked) { last = performance.now(); asked = requestAnimationFrame(frame) } }
    const go = (e, size) => {
      if (!begun) return
      if (!out) { home().forEach((v, i) => all[i].set(v)); out = true; stop.classList.add('away'); lens.style.visibility = 'visible' }
      const h = hero.getBoundingClientRect(); clearTimeout(back); to(e.clientX - h.left, e.clientY - h.top, size)
    }
    const leave = () => { if (out) { to(...home()); going = true } }
    function frame(t) {
      asked = 0
      const dt = clamp((t - last) / 1000, 0, .05); last = t
      for (let n = 0; n < 4; n++) for (const s of all) s.step(dt / 4)
      const still = all.every(s => Math.abs(s.to - s.at) < .3 && Math.abs(s.v) < 6)
      if (still && going) { out = going = false; stop.classList.remove('away'); lens.style.visibility = ''; return }
      // It stretches the way it flies
      const long = Math.min(.22, Math.hypot(x.v, y.v) / 9000), k = Math.max(3, r.at) / SIZE
      lens.style.transform = `translate(${x.at - SIZE}px, ${y.at - SIZE}px) rotate(${Math.atan2(y.v, x.v)}rad) scale(${k * (1 + long)}, ${k * (1 - long)})`
      if (!still) asked = requestAnimationFrame(frame)
    }
    const size = () => innerWidth < 760 ? 44 : 72
    hero.addEventListener('pointermove', e => { if (mouse(e)) { going = false; go(e, size()) } })
    hero.addEventListener('pointerleave', e => mouse(e) && leave()) // a finger leaves as soon as it is lifted: the full stop goes back a moment later
    hero.addEventListener('pointerdown', e => { going = false; go(e, size()); r.v = Math.min(r.v + 1500, 1500); if (!mouse(e)) back = setTimeout(leave, 700) })
    hero.addEventListener('focusin', () => { for (const a of hero.getAnimations({ subtree: true })) a.finish() }) // whoever comes by keyboard waits for nothing
    const first = stop.getAnimations({ subtree: true })[0], left = first ? Math.max(0, first.effect.getComputedTiming().endTime - first.currentTime) : 0
    setTimeout(() => { begun = true }, left)

    /** The years are wound back from this one, as they went. */
    const wind = el => {
      const text = el.textContent, now = new Date().getFullYear(), wheels = []
      if (!/\d{4}/.test(text)) return
      el.ariaHidden = 'true'; el.textContent = ''
      for (const part of text.split(/(\d{4})/)) {
        if (!/^\d{4}$/.test(part)) { el.append(part); continue }
        for (const place of [1000, 100, 10, 1]) {
          const a = Math.floor(now / place), n = Math.max(0, a - Math.floor(+part / place)), wheel = document.createElement('span'), strip = document.createElement('span')
          wheel.className = 'wheel'; strip.innerText = Array.from({ length: n + 1 }, (_, k) => (a - k) % 10).join('\n'); wheel.append(strip); el.append(wheel)
          if (n) wheels.push(strip.animate({ transform: ['none', `translateY(${-100 * n / (n + 1)}%)`] }, { duration: 1100, easing: 'cubic-bezier(.23, 1, .32, 1)', fill: 'both' }))
        }
      }
      Promise.allSettled(wheels.map(w => w.finished)).then(() => { el.textContent = text; el.ariaHidden = null })
    }

    const ready = performance.now() + left * .7, later = (ms, then) => setTimeout(then, Math.max(ms, ready + ms - performance.now()))
    for (const title of document.querySelectorAll('.sec')) { title.classList.add('low'); reach(title, 12, () => later(0, () => title.classList.replace('low', 'in'))) }
    for (const box of document.querySelectorAll('.list, .cells')) {
      box.classList.add('shut')
      reach(box.closest('section'), 24, () => later(420, () => { box.classList.remove('shut'); box.querySelectorAll('.when').forEach(wind) }))

      // One white block, that goes to whatever the pointer is on
      const block = Object.assign(document.createElement(box.matches('ul') ? 'li' : 'div'), { className: 'block', ariaHidden: 'true' }); box.append(block)
      let on = null
      box.addEventListener('pointerover', e => {
        const it = mouse(e) && e.target.closest('.job, .cell')
        if (!it || it === on) return
        block.style.transitionProperty = on ? '' : 'opacity' // it comes up where the pointer is, not on its way there
        block.style.transform = `translate(${it.offsetLeft}px, ${it.offsetTop}px) scale(${it.offsetWidth / box.clientWidth}, ${it.offsetHeight / box.clientHeight})`
        block.style.opacity = 1; on = it
      })
      box.addEventListener('pointerleave', () => { block.style.opacity = 0; on = null })
    }
  }
})()
