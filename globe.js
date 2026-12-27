// The globe of the About page, drawn in the dots of the light (motion.js): Brazil, Dublin, and the way from the one to the other.
// The pointer is its sun, and turns it a little. Where a browser cannot draw it, the page keeps the light it had.
window.globe = ({ Light, Spring, BAYER, clamp }) => host => {
  const canvas = document.createElement('canvas'), g = canvas.getContext('webgl2', { antialias: false, powerPreference: 'low-power' })
  if (!g) return null

  const VERTEX = `#version 300 es
void main() { gl_Position = vec4(vec2(gl_VertexID << 1 & 2, gl_VertexID & 2) * 2. - 1., 0, 1); }`
  const FRAGMENT = `#version 300 es
precision highp float; precision highp int;
uniform vec2 size, centre, sun, hand, look; uniform vec4 ring[4], words[6]; uniform float r, time, on, near, soft, wide[4]; uniform sampler2D land; out vec4 colour;
const float PI = 3.14159265; const int ORDER[64] = int[64](${Array.from(BAYER, v => Math.round(v * 64 - .5)).join()});
mat2 turn(float a) { float c = cos(a), s = sin(a); return mat2(c, -s, s, c); }
vec3 at(float lat, float lon) { lat *= PI / 180.; lon *= PI / 180.; return vec3(cos(lat) * sin(lon), sin(lat), cos(lat) * cos(lon)); }
float line(vec2 p, vec2 a, vec2 b) { vec2 d = b - a; return length(p - a - d * clamp(dot(p - a, d) / max(dot(d, d), 1e-5), 0., 1.)); }
float globe(vec2 p) {
  vec2 q = (p - centre) / r * vec2(1, -1), l = (sun - centre) / r * vec2(1, -1); float a = dot(q, q), b = 0.;
  mat2 tilt = turn(-.34 - look.y * .2), spin = turn(-.5 + .22 * sin(time * .16) - look.x * .3 + (1. - min(on, 1.)) * 5.);
  if (a < 1.) {
    vec3 n = vec3(q, sqrt(1. - a)), s = n; s.yz = tilt * s.yz; s.xz = spin * s.xz;
    vec2 m = vec2(atan(s.x, s.z) / (2. * PI) + .5, .5 - asin(clamp(s.y, -1., 1.)) / PI), e = abs(fract(m * vec2(24, 12)) - .5);
    float day = clamp(dot(n, normalize(vec3(l, 1.1))) * 1.15 + .1, 0., 1.);
    b = mix(.05 + .1 * smoothstep(.47, .5, max(e.x, e.y)), .92, step(.5, textureLod(land, m, 0.).r)) * (.12 + .88 * day) + .14 * smoothstep(.75, 1., a);
  } else b = .3 * exp(-(sqrt(a) - 1.) * 9.);

  // The way stands up from the ground, and a light runs along it
  vec3 brazil = at(-14., -52.), dublin = at(53.3, -6.3); float whole = acos(dot(brazil, dublin)), head = fract(time * .22) * 1.5, light = 0.; vec2 last = vec2(0); bool seen = false;
  for (int i = 0; i <= 28; i++) {
    float f = float(i) / 28.; vec3 x = (sin((1. - f) * whole) * brazil + sin(f * whole) * dublin) / sin(whole) * (1. + .34 * sin(f * PI)); x.xz = x.xz * spin; x.yz = x.yz * tilt;
    bool there = x.z > 0. || dot(x.xy, x.xy) > 1.;
    if (i > 0 && there && seen) light = max(light, smoothstep(1.5, .6, line(q, last, x.xy) * r) * (.42 + .6 * exp(-max(head - f, 0.) * 7.) * step(f, head)));
    last = x.xy; seen = there;
  }
  for (int i = 0; i < 2; i++) {
    vec3 x = i == 0 ? brazil : dublin; x.xz = x.xz * spin; x.yz = x.yz * tilt; if (x.z <= 0.) continue;
    vec2 d = abs(q - x.xy) * r; float m = max(d.x, d.y), t = fract(time * .22 + (i == 0 ? 0. : .33));
    if (m < 4.) b *= .15; light = max(light, max(step(m, 2.), step(abs(m - 3. - t * 16.), .6) * (1. - t) * .8));
  }
  return on * max(b * (1. - light), light);
}
void main() {
  vec2 p = vec2(gl_FragCoord.x, size.y - gl_FragCoord.y); float quiet = 0.;
  for (int i = 0; i < 6; i++) if (words[i].z > 0.) quiet = max(quiet, smoothstep(soft, 0., length(max(abs(p - words[i].xy) - words[i].zw, 0.))));
  float v = 4.6 * clamp(globe(p), 0., 1.) * (1. - .92 * quiet), k = max(0., 1. - distance(p, hand) / 30.); v += near * 1.5 * k * k * (3. - 2. * k);
  for (int i = 0; i < 4; i++) v += ring[i].w * max(0., 1. - abs(distance(p, ring[i].xy) - ring[i].z) / wide[i]);
  ivec2 i = ivec2(floor(p - size)) & 7; int n = min(4, int(v + (float(ORDER[i.y * 8 + i.x]) + .5) / 64.));
  colour = n < 1 ? vec4(0) : vec4(vec3(n == 1 ? .149 : n == 2 ? .29 : n == 3 ? .471 : .659), 1);
}`

  const map = new Image()
  class Globe extends Light {
    /** Also after the browser has taken the drawing away and given it back */
    begin() {
      const program = g.createProgram()
      for (const [type, text] of [[g.VERTEX_SHADER, VERTEX], [g.FRAGMENT_SHADER, FRAGMENT]]) { const s = g.createShader(type); g.shaderSource(s, text); g.compileShader(s); g.attachShader(program, s) }
      g.linkProgram(program); g.useProgram(program); g.bindVertexArray(g.createVertexArray())
      this.at = Object.fromEntries(['size', 'centre', 'sun', 'hand', 'look', 'ring', 'words', 'r', 'time', 'on', 'near', 'soft', 'wide'].map(n => [n, g.getUniformLocation(program, n)]))
      g.bindTexture(g.TEXTURE_2D, g.createTexture()); g.texParameteri(g.TEXTURE_2D, g.TEXTURE_MIN_FILTER, g.LINEAR); g.texParameteri(g.TEXTURE_2D, g.TEXTURE_WRAP_T, g.CLAMP_TO_EDGE)
      const print = () => g.texImage2D(g.TEXTURE_2D, 0, g.RGBA, g.RGBA, g.UNSIGNED_BYTE, map)
      g.texImage2D(g.TEXTURE_2D, 0, g.RGBA, 1, 1, 0, g.RGBA, g.UNSIGNED_BYTE, new Uint8Array(4)); if (map.complete && map.width) print(); else map.onload = print
    }
    paper() {
      if (!this.at) {
        this.born = performance.now(); this.sunX = new Spring(0, 60, 13); this.sunY = new Spring(0, 60, 13); this.lookX = new Spring(0, 30, 9); this.lookY = new Spring(0, 30, 9)
        this.springs.push(this.sunX, this.sunY, this.lookX, this.lookY); this.begin()
        canvas.addEventListener('webglcontextlost', e => e.preventDefault()); canvas.addEventListener('webglcontextrestored', () => { this.begin(); this.wake() })
        document.fonts?.ready.then(() => this.read())
      }
      // Beside the words where there is room, and under them where there is not (style.css keeps the place)
      const { w, h, px } = this, W = w * px, H = h * px, beside = matchMedia('(min-width: 1200px)').matches
      this.r = (beside ? Math.min(.39 * H, .24 * W) : Math.min(.38 * W, 190)) / px; this.centre = beside ? [w * .79, h * .5] : [w * .5, h - this.r - 24 / px]; this.read()
    }
    /** Where the words are. The globe is dim behind them */
    read() {
      this.words = [...host.querySelectorAll('.say > *')].slice(0, 6).flatMap(e => { const o = document.createRange(); o.selectNodeContents(e); const b = o.getBoundingClientRect(), [x, y] = this.place(b.left + b.width / 2, b.top + b.height / 2); return [x, y, b.width / 2 / this.px, b.height / 2 / this.px] })
      while (this.words.length < 24) this.words.push(0)
    }
    draw(now) {
      if (!this.w || g.isContextLost()) return
      const { at, w, h, r, centre: [x, y], near } = this, t = (now - this.born) / 1000, held = near.to > 0, rings = [0, 1, 2, 3].map(i => this.rings.at(-1 - i))
      this.sunX.to = held ? this.x.to : x + r * .87 * Math.cos(t * .5); this.sunY.to = held ? this.y.to : y - r * .67 * Math.sin(t * .73)
      this.lookX.to = held ? this.x.to / w * 2 - 1 : .35 * Math.sin(t * .31); this.lookY.to = held ? 1 - this.y.to / h * 2 : .3 * Math.sin(t * .23)
      if (!this.shone) { this.shone = true; for (const s of [this.sunX, this.sunY, this.lookX, this.lookY]) s.set(s.to) }
      g.viewport(0, 0, w, h); g.uniform2f(at.size, w, h); g.uniform2f(at.centre, x, y); g.uniform2f(at.sun, this.sunX.at, this.sunY.at); g.uniform2f(at.hand, this.x.at, this.y.at); g.uniform2f(at.look, this.lookX.at, this.lookY.at)
      g.uniform1f(at.r, r); g.uniform1f(at.time, t); g.uniform1f(at.on, clamp(this.on.at, 0, 1.2)); g.uniform1f(at.near, near.at); g.uniform1f(at.soft, 52 / this.px); g.uniform4fv(at.words, this.words)
      g.uniform4fv(at.ring, rings.flatMap(o => o ? [o.x, o.y, o.reach * (1 - (1 - o.age / o.life) ** 3), o.strong * (1 - o.age / o.life)] : [0, 0, 0, 0])); g.uniform1fv(at.wide, rings.map(o => o?.wide || 1))
      g.drawArrays(g.TRIANGLES, 0, 3); this.drawn = now
    }
  }
  map.src = '/land.png'
  return options => new Globe(host, { ...options, canvas })
}
