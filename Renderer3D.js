import * as THREE from 'https://cdn.jsdelivr.net/npm/three@0.160.0/build/three.module.js';

/**
 * Capa visual 3D para fútbol top-down. (x, y) del juego -> (x, z) en 3D, origen arriba-izquierda.
 * options: velocityScale (60 si vx/vy son px/frame, 1 si son px/s), goalWidth, redTeam,
 *          teams, stadium, cameraZoom.
 * update(state): además de ball y players acepta
 *   ball.z (altura), players[].isSliding, y en options: crossbarHeight,
 *   controlledId, focusPoint {x,y}, cameraZoom (px de pantalla por unidad de cancha; null = cancha entera),
 *   teams {red:{n,c1,c2,c3,st,shorts}, blue:{...}},
 *   stadium {enabled, seats:{n,c1,c2,c3}, sign, night}
 * Arqueros (players[].isGK === true o number === 1):
 *   inBox, isSprinting?, maxSpeed? (mismas unidades que vx/vy), isDiving,
 *   diveZ (altura, mismas unidades que ball.z),
 *   diveDir: {x,y} en la cancha | número (signo = eje y de la cancha) | 'up'/'down' | 'left'/'right' (del arquero)
 */
export class Renderer3D {
  constructor(containerElement, fieldWidth, fieldHeight, options = {}) {
    this.container = containerElement;
    this.W = fieldWidth;
    this.H = fieldHeight;
    this.velocityScale = options.velocityScale ?? 60;
    this.goalWidth = options.goalWidth ?? fieldHeight * 0.22;
    this.redTeam = options.redTeam;
    this.margin = fieldWidth * 0.06;
    this.crossbar = options.crossbarHeight;
    this.cameraZoom = options.cameraZoom ?? null;
    this.teams = options.teams || {};
    this.stadium = options.stadium || {};
    this.themeKey = JSON.stringify([this.teams, this.stadium]);

    this.renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.5));
    Object.assign(this.renderer.domElement.style, { width: '100%', height: '100%', display: 'block' });
    if (!this.container.clientHeight) this.container.style.aspectRatio = '16 / 10';
    this.container.appendChild(this.renderer.domElement);

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0x17233f);
    this.camera = new THREE.PerspectiveCamera(38, 1, 1, fieldWidth * 12);
    this.hemi = new THREE.HemisphereLight(0xffffff, 0x557755, 2.2);
    this.scene.add(this.hemi);
    const sun = new THREE.DirectionalLight(0xfff2dd, 1.4);
    sun.position.set(-0.4, 1, 0.7);
    this.scene.add(sun);

    this.players = new Map();
    this.textures = new Map();
    this.materials = new Map();
    this.lastTime = 0;
    this._initShared();
    this._buildPitch();
    this._buildGoals();
    this._buildStadium();
    this._buildBall();
    this.look = new THREE.Vector3(fieldWidth / 2, 0, fieldHeight / 2);
    this.dist = 0;
    this.rect = { left: 0, top: 0, width: 1, height: 1 };
    this._v = new THREE.Vector3();

    this.resizeObserver = new ResizeObserver(() => this._resize());
    this.resizeObserver.observe(this.container);
    this._resize();
  }

  /* ---------- Recursos compartidos ---------- */
  _initShared() {
    const ramp = new THREE.DataTexture(new Uint8Array([110, 190, 255]), 3, 1, THREE.RedFormat);
    ramp.needsUpdate = true;
    this.ramp = ramp;
    this.geo = {
      box: new THREE.BoxGeometry(1, 1, 1),
      sphere: new THREE.SphereGeometry(1, 14, 10),
      hair: new THREE.SphereGeometry(1, 14, 6, 0, Math.PI * 2, 0, Math.PI * 0.42),
      torso: new THREE.CylinderGeometry(0.48, 0.6, 1, 12),
      limb: new THREE.CylinderGeometry(0.19, 0.16, 1, 8),
      post: new THREE.CylinderGeometry(1, 1, 1, 8),
      disc: new THREE.CircleGeometry(1, 24),
    };
    this.outlineMat = new THREE.MeshBasicMaterial({ color: 0x0b0b12, side: THREE.BackSide });
    this.shadowMat = new THREE.MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: 0.32, depthWrite: false });
  }

  _toon(color) {
    if (!this.materials.has(color)) {
      this.materials.set(color, new THREE.MeshToonMaterial({ color, gradientMap: this.ramp }));
    }
    return this.materials.get(color);
  }

  _canvasTexture(w, h, draw) {
    const c = document.createElement('canvas');
    c.width = w;
    c.height = h;
    draw(c.getContext('2d'), w, h);
    const t = new THREE.CanvasTexture(c);
    t.colorSpace = THREE.SRGBColorSpace;
    t.anisotropy = 4;
    return t;
  }

  _mesh(parent, geo, mat, sx, sy, sz, x = 0, y = 0, z = 0, outline = 0) {
    const m = new THREE.Mesh(geo, mat);
    m.scale.set(sx, sy, sz);
    m.position.set(x, y, z);
    parent.add(m);
    if (outline) {
      const o = new THREE.Mesh(geo, this.outlineMat);
      o.scale.setScalar(outline);
      m.add(o);
    }
    return m;
  }

  /* ---------- Escenario ---------- */
  _buildPitch() {
    const { W, H } = this;
    const cw = 1536, ch = Math.round(cw * H / W);
    const tex = this._canvasTexture(cw, ch, (g) => {
      g.scale(cw / W, ch / H);
      for (let i = 0; i < 14; i++) {
        g.fillStyle = i % 2 ? '#2f9e44' : '#37b24d';
        g.fillRect(i * W / 14, 0, W / 14 + 1, H);
      }
      const sx = W / 105, sz = H / 68, s = Math.min(sx, sz), lw = Math.max(s * 0.35, 1.5);
      g.strokeStyle = g.fillStyle = '#fff';
      g.lineWidth = lw;
      const line = (x1, y1, x2, y2) => { g.beginPath(); g.moveTo(x1, y1); g.lineTo(x2, y2); g.stroke(); };
      const arc = (x, y, r, a = 0, b = Math.PI * 2) => { g.beginPath(); g.arc(x, y, r, a, b); g.stroke(); };
      const dot = (x, y) => { g.beginPath(); g.arc(x, y, s * 0.45, 0, Math.PI * 2); g.fill(); };
      g.strokeRect(lw / 2, lw / 2, W - lw, H - lw);
      line(W / 2, 0, W / 2, H);
      arc(W / 2, H / 2, 9.15 * s);
      dot(W / 2, H / 2);
      const bigW = Math.max(40.32 * sz, this.goalWidth + 33 * sz);
      const smallW = Math.max(18.32 * sz, this.goalWidth + 11 * sz);
      const half = Math.acos(Math.min(1, 5.5 * sx / (9.15 * s)));
      for (const [x, d] of [[0, 1], [W, -1]]) {
        g.strokeRect(Math.min(x, x + d * 16.5 * sx), (H - bigW) / 2, 16.5 * sx, bigW);
        g.strokeRect(Math.min(x, x + d * 5.5 * sx), (H - smallW) / 2, 5.5 * sx, smallW);
        const spot = x + d * 11 * sx, base = d > 0 ? 0 : Math.PI;
        dot(spot, H / 2);
        arc(spot, H / 2, 9.15 * s, base - half, base + half);
      }
      arc(0, 0, s * 1.5, 0, Math.PI / 2);
      arc(W, 0, s * 1.5, Math.PI / 2, Math.PI);
      arc(W, H, s * 1.5, Math.PI, Math.PI * 1.5);
      arc(0, H, s * 1.5, Math.PI * 1.5, Math.PI * 2);
    });
    const flat = (w, h, mat, x, y, z) => {
      const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), mat);
      m.rotation.x = -Math.PI / 2;
      m.position.set(x, y, z);
      this.scene.add(m);
    };
    const M = this.margin;
    this.outerMat = new THREE.MeshBasicMaterial({ color: 0x278a3a });
    flat(W + M * 2, H + M * 2, this.outerMat, W / 2, -1, H / 2);
    this.pitchMat = new THREE.MeshBasicMaterial({ map: tex });
    flat(W, H, this.pitchMat, W / 2, 0, H / 2);
  }

  _buildGoals() {
    const { W, H, goalWidth: gw } = this;
    const depth = this.margin * 0.7, top = this.crossbar ?? gw * 0.42, back = top * 0.7;
    const r = Math.max(W * 0.0035, 1.5);
    const white = this._toon(0xffffff);
    const net = [];
    const grid = (a, b, c, d, nu, nv) => {
      const A = new THREE.Vector3(...a), B = new THREE.Vector3(...b);
      const C = new THREE.Vector3(...c), D = new THREE.Vector3(...d);
      for (let i = 0; i <= nu; i++) net.push(A.clone().lerp(B, i / nu), D.clone().lerp(C, i / nu));
      for (let j = 0; j <= nv; j++) net.push(A.clone().lerp(D, j / nv), B.clone().lerp(C, j / nv));
    };
    for (const [x, dir] of [[0, -1], [W, 1]]) {
      const z0 = (H - gw) / 2, z1 = z0 + gw, bx = x + dir * depth;
      for (const z of [z0, z1]) this._mesh(this.scene, this.geo.post, white, r, top, r, x, top / 2, z);
      const bar = this._mesh(this.scene, this.geo.post, white, r, gw + r * 2, r, x, top, H / 2);
      bar.rotation.x = Math.PI / 2;
      grid([bx, 0, z0], [bx, 0, z1], [bx, back, z1], [bx, back, z0], 12, 5);
      grid([x, top, z0], [x, top, z1], [bx, back, z1], [bx, back, z0], 12, 4);
      for (const z of [z0, z1]) grid([x, 0, z], [bx, 0, z], [bx, back, z], [x, top, z], 4, 5);
    }
    this.scene.add(new THREE.LineSegments(
      new THREE.BufferGeometry().setFromPoints(net),
      new THREE.LineBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.55 })
    ));
  }

  _seatColors() {
    const st = this.stadium, q = st.seats;
    return st.enabled && q ? [q.c1, q.c2, q.c3].slice(0, q.n || 1) : null;
  }

  _buildStadium() {
    this.stadiumGroup = new THREE.Group();
    this.scene.add(this.stadiumGroup);
    this._buildWalls();
    this._buildStands();
    const night = !!this.stadium.night;
    this.scene.background.set(night ? 0x070b16 : 0x17233f);
    this.hemi.intensity = night ? 1.6 : 2.2;
    this.pitchMat.color.set(night ? 0x9aa4c4 : 0xffffff);
    this.outerMat.color.set(night ? 0x175428 : 0x278a3a);
  }

  _disposeStadium() {
    this.stadiumGroup.traverse((o) => {
      if (o.isInstancedMesh) o.dispose();
      for (const m of [].concat(o.material || [])) {
        if (m.map) { m.map.dispose(); m.dispose(); }
      }
    });
    this.scene.remove(this.stadiumGroup);
  }

  _buildWalls() {
    const { W, H, margin: M } = this;
    const h = M * 0.55, t = M * 0.18;
    const seats = this._seatColors();
    const c1 = seats?.[0] ?? '#d62828', c2 = seats?.[1] ?? '#ffffff';
    const sign = String(this.stadium.sign || 'MODO CARRERA');
    const base = this._canvasTexture(1024, 128, (g) => {
      for (let i = 0; i < 16; i++) {
        g.fillStyle = i % 2 ? c2 : c1;
        g.fillRect(i * 64, 0, 64, 128);
      }
      g.fillStyle = '#101a33';
      g.fillRect(192, 14, 640, 100);
      g.fillStyle = '#ffd43b';
      g.font = '900 68px Arial, sans-serif';
      g.textAlign = 'center';
      g.textBaseline = 'middle';
      g.fillText(sign, 512, 67, 600);
    });
    base.wrapS = THREE.RepeatWrapping;
    const cap = this._toon(c1);
    const wall = (len, height, x, z, rot) => {
      const map = base.clone();
      map.repeat.x = Math.max(1, Math.round(len / (height * 8)));
      const face = new THREE.MeshBasicMaterial({ map });
      const m = this._mesh(this.stadiumGroup, this.geo.box, [cap, cap, cap, cap, face, face], len, height, t, x, height / 2, z);
      m.rotation.y = rot;
    };
    wall(W + M * 2, h, W / 2, -M, 0);
    wall(W + M * 2, h * 0.45, W / 2, H + M, 0);
    wall(H + M * 2, h * 0.7, -M, H / 2, Math.PI / 2);
    wall(H + M * 2, h * 0.7, W + M, H / 2, -Math.PI / 2);
  }

  _buildStands() {
    const { W, H, margin: M } = this;
    const rows = 4, step = M * 0.45, rise = M * 0.32, seat = M * 0.22;
    const fans = [];
    const seats = this._seatColors();
    const stand = (len, x, z, angle) => {
      const g = new THREE.Group();
      g.position.set(x, 0, z);
      g.rotation.y = angle;
      this.stadiumGroup.add(g);
      for (let r = 0; r < rows; r++) {
        const h = rise * (r + 1);
        this._mesh(g, this.geo.box, this._toon(seats ? seats[r % seats.length] : r % 2 ? 0x8d99ae : 0x6c7890), len, h, step, 0, h / 2, -r * step);
        for (let p = -len / 2 + seat; p < len / 2 - seat / 2; p += seat * 1.35) {
          g.updateMatrix();
          fans.push(new THREE.Vector3(p, h, -r * step).applyMatrix4(g.matrix));
        }
      }
    };
    stand(W, W / 2, -M - step, 0);
    stand(H, -M - step, H / 2, Math.PI / 2);

    const bodies = new THREE.InstancedMesh(this.geo.box, this._toon(0xffffff), fans.length);
    const heads = new THREE.InstancedMesh(this.geo.box, this._toon(0xf1c27d), fans.length);
    const o = new THREE.Object3D(), color = new THREE.Color();
    const palette = seats ? [...seats, '#f1f3f5', seats[0]] : ['#d62828', '#ffffff', '#1d4ed8', '#ffd43b', '#212529'];
    fans.forEach((p, i) => {
      o.position.set(p.x, p.y + seat * 0.45, p.z);
      o.scale.set(seat * 0.8, seat * 0.9, seat * 0.7);
      o.updateMatrix();
      bodies.setMatrixAt(i, o.matrix);
      bodies.setColorAt(i, color.set(palette[(i * 7 + (i >> 3)) % palette.length]));
      o.position.y = p.y + seat * 1.18;
      o.scale.setScalar(seat * 0.55);
      o.updateMatrix();
      heads.setMatrixAt(i, o.matrix);
    });
    this.stadiumGroup.add(bodies, heads);
  }

  /* ---------- Pelota ---------- */
  _ballTexture() {
    const V = (a) => new THREE.Vector3(...a).normalize();
    const f = 1.618034;
    const verts = [];
    for (const a of [-1, 1]) for (const b of [-f, f]) verts.push(V([0, a, b]), V([a, b, 0]), V([b, 0, a]));
    const near = (a, b) => Math.abs(a.dot(b) - 0.4472) < 0.01;
    const faces = verts.map((n) => ({ n, inr: 0.29 }));
    for (let i = 0; i < 12; i++) for (let j = i + 1; j < 12; j++) for (let k = j + 1; k < 12; k++) {
      const [a, b, c] = [verts[i], verts[j], verts[k]];
      if (near(a, b) && near(b, c) && near(a, c)) faces.push({ n: a.clone().add(b).add(c).normalize(), inr: 0.335 });
    }
    // Normales de las aristas de cada pentágono
    const pents = verts.map((n) => ({
      n,
      edges: verts.filter((m) => near(n, m)).map((m) =>
        m.clone().addScaledVector(n, -n.dot(m)).normalize().applyAxisAngle(n, Math.PI / 5)),
    }));
    return this._canvasTexture(256, 128, (g, w, h) => {
      const img = g.createImageData(w, h), d = new THREE.Vector3(), p = new THREE.Vector3();
      for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
        const th = (y + 0.5) / h * Math.PI, ph = (x + 0.5) / w * Math.PI * 2;
        d.set(-Math.cos(ph) * Math.sin(th), Math.cos(th), Math.sin(ph) * Math.sin(th));
        let a = 9, b = 9;
        for (const face of faces) {
          const v = Math.acos(Math.min(1, d.dot(face.n))) - face.inr;
          if (v < a) { b = a; a = v; } else if (v < b) b = v;
        }
        let shade = b - a < 0.035 ? 90 : 245;
        for (const pent of pents) {
          const k = d.dot(pent.n);
          if (k < 0.85) continue;
          p.copy(d).divideScalar(k).sub(pent.n);
          if (pent.edges.every((e) => p.dot(e) < 0.3)) shade = 20;
        }
        img.data.set([shade, shade, shade, 255], (y * w + x) * 4);
      }
      g.putImageData(img, 0, 0);
    });
  }

  _buildBall() {
    const mat = new THREE.MeshToonMaterial({ map: this._ballTexture(), gradientMap: this.ramp });
    this.ball = this._mesh(this.scene, new THREE.SphereGeometry(1, 24, 16), mat, 1, 1, 1);
    const outline = new THREE.Mesh(this.ball.geometry, this.outlineMat);
    outline.scale.setScalar(1.09);
    this.ball.add(outline);
    this.ballShadowMat = this.shadowMat.clone();
    this.ballShadow = this._mesh(this.scene, this.geo.disc, this.ballShadowMat, 1, 1, 1);
    this.ballShadow.rotation.x = -Math.PI / 2;
    this.ballAxis = new THREE.Vector3();
  }

  /* ---------- Jugadores ---------- */
  _isRed(team) {
    if (this.redTeam !== undefined) return team === this.redTeam;
    return [0, '0', 'red', 'rojo', 'home', 'local', 'a'].includes(typeof team === 'string' ? team.toLowerCase() : team);
  }

  _kit(red) {
    const def = red ? { n: 2, c1: '#e03131', c2: '#ffffff', st: 'vs' } : { n: 2, c1: '#ffffff', c2: '#1c64d9', st: 'vs' };
    const u = { ...def, ...this.teams[red ? 'red' : 'blue'] };
    u.shorts = u.shorts || (u.n > 1 ? u.c2 : '#f8f9fa');
    return u;
  }

  _isGK(d) {
    return d.isGK === true || Number(d.number) === 1;
  }

  // Elige para cada arquero el color más alejado de ambos equipos (y del otro arquero)
  _gkColor(red) {
    if (!this.gkColors) {
      const rgb = (c) => { const h = new THREE.Color(c).getHex(); return [h >> 16, (h >> 8) & 255, h & 255]; };
      const dist = (a, b) => {
        const m = (a[0] + b[0]) / 2, [r, g, bl] = a.map((v, i) => v - b[i]);
        return Math.sqrt((2 + m / 256) * r * r + 4 * g * g + (2 + (255 - m) / 256) * bl * bl);
      };
      const used = [true, false].flatMap((side) => {
        const u = this._kit(side);
        return [u.c1, u.n > 1 && u.c2, u.n > 2 && (u.c3 || '#ffffff'), u.shorts].filter(Boolean).map(rgb);
      });
      const options = ['#ff7a00', '#ffe600', '#f0269b', '#7b2cbf', '#00d5e8', '#212529', '#8d99ae'];
      const pick = () => {
        const score = (c) => Math.min(...used.map((o) => dist(rgb(c), o)));
        const best = options.reduce((a, b) => (score(b) > score(a) ? b : a));
        used.push(rgb(best));
        return best;
      };
      this.gkColors = { red: pick(), blue: pick() };
    }
    return this.gkColors[red ? 'red' : 'blue'];
  }

  // Dibuja el diseño en un paño de 128x128 (mismos códigos de estilo que el juego 2D)
  _pattern(g, u) {
    const d = 128, k = d / 5, t = d / 3, st = u.st, c3 = u.c3 || '#ffffff';
    const box = (c, x, y, w, h) => { g.fillStyle = c; g.fillRect(x, y, w, h); };
    const path = (w, ...pts) => {
      g.strokeStyle = u.c2; g.lineWidth = w; g.beginPath();
      pts.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y)));
      g.stroke();
    };
    box(u.c1, 0, 0, d, d);
    if (u.n === 2) {
      if (st === 'v1') box(u.c2, d * 0.34, 0, d * 0.32, d);
      else if (st === 'h1') box(u.c2, 0, d * 0.34, d, d * 0.32);
      else if (st === 'vs') for (const i of [1, 3]) box(u.c2, i * k, 0, k, d);
      else if (st === 'hs') for (const i of [1, 3]) box(u.c2, 0, i * k, d, k);
      else if (st === 'mv') box(u.c2, d / 2, 0, d / 2, d);
      else if (st === 'mh') box(u.c2, 0, d / 2, d, d / 2);
      else if (st === 'vv') path(28, [10, 30], [64, 88], [118, 30]);
      else path(34, [0, 0], [d, d]);
    } else if (u.n === 3) {
      if (st === 'bv' || st === 'bh') {
        const bar = (c, a, w) => (st === 'bv' ? box(c, a, 0, w, d) : box(c, 0, a, d, w));
        for (const i of [1, 3]) bar(u.c2, i * k, k);
        for (let i = 1; i < 5; i++) bar(c3, i * k - 3, 6);
      } else if (st === 'cb') {
        box(u.c2, 0, 42, d, 19); box(c3, 0, 67, d, 19);
      } else if (st === 'th') {
        box(u.c2, 0, t, d, t); box(c3, 0, 2 * t, d, t + 1);
      } else {
        box(u.c2, t, 0, t, d); box(c3, 2 * t, 0, t + 1, d);
      }
    }
  }

  _shirt(red, number, solid) {
    const key = `${red}-${number}-${solid || ''}`;
    if (!this.textures.has(key)) {
      const u = solid ? { n: 1, c1: solid } : this._kit(red);
      const map = this._canvasTexture(256, 128, (g) => {
        for (const x of [-64, 64, 192]) { // frente (en la costura) y espalda
          g.save();
          g.translate(x, 0);
          g.beginPath();
          g.rect(0, 0, 128, 128);
          g.clip();
          this._pattern(g, u);
          g.restore();
        }
        g.font = '900 60px Arial, sans-serif';
        g.textAlign = 'center';
        g.textBaseline = 'middle';
        g.lineWidth = 10;
        g.strokeStyle = '#111';
        g.fillStyle = '#fff';
        for (const x of [0, 128, 256]) {
          g.strokeText(number ?? '', x, 68);
          g.fillText(number ?? '', x, 68);
        }
      });
      this.textures.set(key, new THREE.MeshToonMaterial({ map, gradientMap: this.ramp }));
    }
    return this.textures.get(key);
  }

  _label(name, color) {
    const map = this._canvasTexture(256, 64, (g) => {
      g.font = 'bold 34px Arial, sans-serif';
      const w = Math.min(250, g.measureText(name).width + 30);
      g.fillStyle = 'rgba(10,14,28,0.82)';
      g.fillRect((256 - w) / 2, 8, w, 48);
      g.fillStyle = color;
      g.fillRect((256 - w) / 2, 50, w, 6);
      g.fillStyle = '#fff';
      g.textAlign = 'center';
      g.textBaseline = 'middle';
      g.fillText(name, 128, 30, w - 16);
    });
    const s = new THREE.Sprite(new THREE.SpriteMaterial({ map, depthTest: false, sizeAttenuation: false }));
    s.center.set(0.5, 0);
    s.renderOrder = 10;
    return s;
  }

  _createPlayer(data) {
    const red = this._isRed(data.team);
    const root = new THREE.Group(), body = new THREE.Group();
    body.rotation.order = 'YXZ'; // primero mira hacia un lado, después se inclina
    root.add(body);
    const shadow = this._mesh(root, this.geo.disc, this.shadowMat, 1, 1, 1, 0, 0.04, 0);
    shadow.rotation.x = -Math.PI / 2;

    const skins = [0xf1c27d, 0xc68642, 0x8d5524, 0xffdbac];
    const hairs = [0x2b1b10, 0x111111, 0x8b4513, 0xe0b64b];
    const n = Math.abs(Number(data.number) || 0);
    const skin = this._toon(skins[n % 4]);
    const kit = this._kit(red);
    const gk = this._isGK(data);
    const solid = gk ? this._gkColor(red) : null;
    const shorts = this._toon(solid || kit.shorts);
    // Guantes blancos; flúor si la camiseta del arquero es oscura
    const gloveMat = gk ? this._toon(['#212529', '#7b2cbf'].includes(solid) ? '#ccff00' : '#ffffff') : null;

    // Tren superior con pivote en la cadera, para poder inclinarlo entero
    const upper = new THREE.Group(), chest = new THREE.Group();
    upper.position.y = 0.9;
    chest.position.y = -0.9;
    upper.add(chest);
    body.add(upper);

    const torso = this._mesh(chest, this.geo.torso, this._shirt(red, data.number, solid), 1, 1, 1, 0, 1.3, 0, 1.1);
    this._mesh(chest, this.geo.sphere, skin, 0.78, 0.74, 0.74, 0, 2.45, 0, 1.09);
    this._mesh(chest, this.geo.hair, this._toon(hairs[(n * 3) % 4]), 0.83, 0.8, 0.8, 0, 2.48, -0.03).rotation.x = -0.3;
    for (const x of [-0.26, 0.26]) this._mesh(chest, this.geo.sphere, this._toon(0x111111), 0.09, 0.13, 0.06, x, 2.42, 0.72);

    const legs = [], knees = [], arms = [], gloves = [];
    for (const side of [-1, 1]) {
      const leg = new THREE.Group();
      leg.position.set(side * 0.27, 0.9, 0);
      body.add(leg);
      this._mesh(leg, this.geo.limb, shorts, 1.25, 0.35, 1.25, 0, -0.12, 0);
      const knee = new THREE.Group();
      knee.position.y = -0.29;
      leg.add(knee);
      this._mesh(knee, this.geo.limb, gk ? shorts : skin, gk ? 1 : 0.9, 0.5, gk ? 1 : 0.9, 0, -0.21, 0); // medias
      this._mesh(knee, this.geo.box, this._toon(0x222222), 0.34, 0.24, 0.55, 0, -0.47, 0.12, 1.18);
      legs.push(leg);
      knees.push(knee);

      const arm = new THREE.Group();
      arm.position.set(side * 0.62, 1.7, 0);
      arm.rotation.z = side * 0.35;
      chest.add(arm);
      this._mesh(arm, this.geo.limb, this._toon(solid || kit.c1), 1, 0.35, 1, 0, -0.15, 0);
      if (gk) gloves.push(this._mesh(arm, this.geo.box, gloveMat, 0.46, 0.44, 0.32, 0, -0.52, 0, 1.16));
      else this._mesh(arm, this.geo.sphere, skin, 0.18, 0.2, 0.18, 0, -0.48, 0, 1.2);
      arms.push(arm);
    }

    const label = this._label(String(data.name ?? ''), solid || kit.c1);
    this.scene.add(root, label);
    const p = { root, body, upper, torso, legs, knees, arms, gloves, gk, guard: 0, dive: 0, diveZ: 0, diving: false, label, red, name: data.name, team: data.team, number: data.number,
      phase: 0, slide: 0, head: 0, kick: 1, wasKicking: false, angle: red ? Math.PI / 2 : -Math.PI / 2 };
    this._sizeLabel(p);
    return p;
  }

  _removePlayer(id) {
    const p = this.players.get(id);
    this.scene.remove(p.root, p.label);
    p.label.material.map.dispose();
    p.label.material.dispose();
    this.players.delete(id);
  }

  _sizeLabel(p) {
    const h = this.container.clientHeight || 400;
    const px = Math.max(20, Math.min(32, h * 0.05));
    const s = px / h * 2 * Math.tan(THREE.MathUtils.degToRad(this.camera.fov / 2));
    p.label.scale.set(s * 4, s, 1);
  }

  _animatePlayer(p, d, ball, dt) {
    const r = d.radius;
    p.root.position.set(d.x, 0, d.y);
    p.root.scale.setScalar(r);
    p.label.position.set(d.x, r * 3.5, d.y);

    const speed = Math.hypot(d.vx, d.vy) * this.velocityScale;
    const moving = speed > r * 0.4;
    if (d.isKicking && !p.wasKicking) p.kick = 0;
    p.wasKicking = !!d.isKicking;

    const sliding = !!d.isSliding;
    if (sliding) p.kick = 1;
    p.slide += ((sliding ? 1 : 0) - p.slide) * Math.min(1, dt * (sliding ? 16 : 7));
    if (p.slide < 0.001) p.slide = 0;

    const diving = p.gk && !!d.isDiving;
    if (diving && !p.diving) this._startDive(p, d, ball);
    p.diving = diving;
    if (diving) p.diveZ = Math.max(0, d.diveZ || 0);

    const sprinting = d.isSprinting || speed > (d.maxSpeed ? d.maxSpeed * this.velocityScale * 0.85 : r * 7);
    const guarding = p.gk && !!d.inBox && !sprinting && !sliding && !diving;

    let target = p.angle;
    if (sliding && speed > 1) target = Math.atan2(d.vx, d.vy);
    else if (sliding) target = p.angle;
    else if (p.kick < 1 && ball) target = Math.atan2(ball.x - d.x, ball.y - d.y);
    else if (guarding && ball) target = Math.atan2(ball.x - d.x, ball.y - d.y);
    else if (moving) target = Math.atan2(d.vx, d.vy);
    const diff = Math.atan2(Math.sin(target - p.angle), Math.cos(target - p.angle));
    p.angle += diff * Math.min(1, dt * 14);
    p.body.rotation.y = p.angle;

    const amp = moving ? Math.min(0.9, speed / (r * 7)) : 0;
    if (moving) p.phase += dt * Math.min(18, 5 + speed / r);
    const swing = Math.sin(p.phase) * amp;
    p.legs[0].rotation.x = swing;
    p.legs[1].rotation.x = -swing;
    p.arms[0].rotation.x = -swing * 0.8;
    p.arms[1].rotation.x = swing * 0.8;
    p.body.position.y = Math.abs(Math.cos(p.phase)) * amp * 0.14;
    p.torso.rotation.x = amp * 0.12;

    if (p.kick < 1) {
      p.kick = Math.min(1, p.kick + dt / 0.32);
      const k = p.kick, mix = THREE.MathUtils.lerp;
      p.legs[1].rotation.x = k < 0.25 ? mix(0, 0.9, k / 0.25)
        : k < 0.55 ? mix(0.9, -1.6, (k - 0.25) / 0.3)
        : mix(-1.6, 0, (k - 0.55) / 0.45);
      p.torso.rotation.x = -0.18 * Math.sin(k * Math.PI);
    }

    // Barrida: cae hacia atrás y de costado, una pierna estirada y la otra recogida
    const k = p.slide, mix = THREE.MathUtils.lerp;
    p.body.rotation.x = -1.3 * k;
    p.body.rotation.z = 0.35 * k;
    p.body.position.set(Math.sin(p.angle) * 1.1 * k, mix(p.body.position.y, 0.5, k), Math.cos(p.angle) * 1.1 * k);
    p.legs[1].rotation.x = mix(p.legs[1].rotation.x, -0.3, k);
    p.legs[0].rotation.x = mix(p.legs[0].rotation.x, 0.75, k);
    p.legs[0].scale.y = 1 - 0.35 * k;
    p.arms.forEach((arm, i) => {
      const side = i ? 1 : -1;
      arm.rotation.z = side * mix(0.35, 1.3, k);
      arm.rotation.x = mix(arm.rotation.x, 0.3, k);
    });
    p.torso.rotation.x *= 1 - k;
    p.label.position.y = r * (3.5 - 1.6 * k);

    // Cabezazo: salta y lanza el torso hacia adelante
    p.head += ((d.isHeading ? 1 : 0) - p.head) * Math.min(1, dt * (d.isHeading ? 18 : 8));
    if (p.head > 0.01) {
      const j = p.head;
      p.body.position.y += 1.1 * j;
      p.body.rotation.x += 0.5 * j;
      p.legs[0].rotation.x = mix(p.legs[0].rotation.x, 0.6, j);
      p.legs[1].rotation.x = mix(p.legs[1].rotation.x, 0.9, j);
      p.label.position.y += r * 1.1 * j;
    }

    if (p.gk) this._animateKeeper(p, r, guarding && p.kick >= 1, dt);
  }

  // Fija hacia dónde mira y de qué lado cae, al comenzar la estirada
  _startDive(p, d, ball) {
    const toBall = ball ? Math.atan2(ball.x - d.x, ball.y - d.y) : p.angle;
    let v = d.diveDir;
    if (v === 'left' || v === 'right') {
      p.angle = toBall;
      p.diveSide = v === 'left' ? 1 : -1;
      return;
    }
    if (v === 'up' || v === 'down') v = v === 'up' ? -1 : 1;
    let x = 0, y = Math.sign(Number(v)) || 0;
    if (v && typeof v === 'object') { x = v.x || 0; y = v.y || 0; }
    if (!x && !y) { x = d.vx; y = d.vy; }
    if (!x && !y) y = 1;
    // De costado: mira en perpendicular a la estirada, hacia el lado de la pelota
    let yaw = Math.atan2(x, y) + Math.PI / 2;
    if (Math.cos(yaw - toBall) < 0) yaw += Math.PI;
    p.angle = yaw;
    p.diveSide = Math.sign(x * Math.cos(yaw) - y * Math.sin(yaw)) || 1;
  }

  _animateKeeper(p, r, guarding, dt) {
    const mix = THREE.MathUtils.lerp;
    p.guard += ((guarding ? 1 : 0) - p.guard) * Math.min(1, dt * 10);
    p.dive += ((p.diving ? 1 : 0) - p.dive) * Math.min(1, dt * (p.diving ? 14 : 6));
    if (p.dive < 0.005) p.dive = 0;
    const g = p.guard * (1 - p.dive), k = p.dive;

    // Guardia: torso inclinado, rodillas flexionadas, brazos abiertos
    p.upper.rotation.x = 0.3 * g;
    p.body.position.y -= 0.12 * g;
    p.legs.forEach((leg, i) => {
      const side = i ? 1 : -1;
      leg.rotation.x = mix(mix(leg.rotation.x, leg.rotation.x * 0.5 - 0.6, g), i ? 0.25 : -0.35, k);
      leg.rotation.z = side * mix(0.2 * g, 0.12, k);
      p.knees[i].rotation.x = mix(1.1 * g, i ? 0.3 : 0.9, k);
    });
    p.arms.forEach((arm, i) => {
      const side = i ? 1 : -1;
      arm.rotation.z = mix(mix(arm.rotation.z, side * 1.1, g), side * 0.12, k);
      arm.rotation.x = mix(mix(arm.rotation.x, -0.7, g), -2.3, k);
      arm.scale.y = 1 + 0.7 * k; // brazos estirados
      p.gloves[i].scale.y = 0.44 / arm.scale.y; // el guante no se deforma
    });

    if (!k) return;
    // Estirada: cuerpo horizontal y centrado sobre (x, y), elevado según diveZ
    const roll = 1.45 * k, shift = -p.diveSide * 1.4 * Math.sin(roll);
    const lift = p.diveZ * k / r;
    p.body.rotation.x *= 1 - k;
    p.body.rotation.z = -p.diveSide * roll;
    p.torso.rotation.x *= 1 - k;
    p.body.position.set(
      Math.cos(p.angle) * shift,
      mix(p.body.position.y, 0.7 * (1 - Math.cos(roll)) + lift, k),
      -Math.sin(p.angle) * shift
    );
    p.label.position.y = r * (3.5 - 1.2 * k) + p.diveZ * k;
  }

  _applyTheme(teams = this.teams, stadium = this.stadium) {
    const key = JSON.stringify([teams, stadium]);
    if (key === this.themeKey) return;
    this.themeKey = key;
    this.teams = teams;
    this.stadium = stadium;
    this.gkColors = null;
    for (const id of [...this.players.keys()]) this._removePlayer(id);
    for (const m of this.textures.values()) { m.map.dispose(); m.dispose(); }
    this.textures.clear();
    this._disposeStadium();
    this._buildStadium();
  }

  /* ---------- Cámara ---------- */
  _updateCamera(state, dt) {
    if (!this.fit) return;
    const cam = this.camera, { W, H, margin: M } = this;
    if (state.cameraZoom !== undefined) this.cameraZoom = state.cameraZoom;
    const elev = THREE.MathUtils.degToRad(55), s = Math.sin(elev), c = Math.cos(elev);
    const tan = Math.tan(THREE.MathUtils.degToRad(cam.fov / 2));
    const fitDist = this.fit.dist;
    const wanted = this.cameraZoom
      ? Math.min(fitDist, this.container.clientHeight / (2 * tan * this.cameraZoom))
      : fitDist;
    const snap = !this.dist;
    const a = snap ? 1 : 1 - Math.exp(-dt * 5);
    this.dist += (wanted - this.dist) * a;
    const d = this.dist;

    // Huella visible en el piso respecto del punto mirado
    const edge = (ny) => d * c + (d * s / (s - ny * tan * c)) * (-c - ny * tan * s);
    const top = edge(1), bottom = edge(-1), halfW = d * tan * cam.aspect;

    let { x, y: z } = state.focusPoint || {};
    if (x === undefined) {
      const me = state.players?.find((p) => p.id === state.controlledId);
      const ball = state.ball || me || { x: W / 2, y: H / 2 };
      x = me ? me.x * 0.58 + ball.x * 0.42 : ball.x;
      z = me ? me.y * 0.58 + ball.y * 0.42 : ball.y;
      if (me) { // el jugador controlado nunca sale de cuadro
        x = THREE.MathUtils.clamp(x, me.x - halfW * 0.65, me.x + halfW * 0.65);
        z = THREE.MathUtils.clamp(z, me.y - bottom * 0.65, me.y - top * 0.65);
      }
    }
    const limit = (v, lo, hi) => (lo > hi ? (lo + hi) / 2 : THREE.MathUtils.clamp(v, lo, hi));
    x = limit(x, -M * 2.6 + halfW, W + M * 1.2 - halfW);
    z = limit(z, -M * 2.6 - top, H + M * 1.2 - bottom);
    if (!this.cameraZoom || wanted >= fitDist) ({ x, z } = this.fit.target);

    this.look.x += (x - this.look.x) * a;
    this.look.z += (z - this.look.z) * a;
    cam.position.set(this.look.x, d * s, this.look.z + d * c);
    cam.lookAt(this.look);
    cam.updateMatrixWorld();
  }

  /* ---------- API ---------- */
  /** Cancha (x, y) -> píxeles CSS de la ventana. height = altura sobre el césped. Llamar después de update(). */
  worldToScreen(x2d, y2d, height = 0) {
    const v = this._v.set(x2d, height, y2d).project(this.camera), r = this.rect;
    return {
      sx: r.left + (v.x + 1) / 2 * r.width,
      sy: r.top + (1 - v.y) / 2 * r.height,
      visible: v.z < 1 && Math.abs(v.x) <= 1 && Math.abs(v.y) <= 1,
    };
  }

  update(state) {
    const now = performance.now();
    const dt = this.lastTime ? Math.min(0.05, (now - this.lastTime) / 1000) : 1 / 60;
    this.lastTime = now;
    const { ball, players = [] } = state;
    this._applyTheme(state.teams, state.stadium);

    const seen = new Set();
    for (const d of players) {
      seen.add(d.id);
      let p = this.players.get(d.id);
      if (p && (p.name !== d.name || p.team !== d.team || p.number !== d.number || p.gk !== this._isGK(d))) {
        this._removePlayer(d.id);
        p = null;
      }
      if (!p) this.players.set(d.id, (p = this._createPlayer(d)));
      this._animatePlayer(p, d, ball, dt);
    }
    for (const id of this.players.keys()) if (!seen.has(id)) this._removePlayer(id);

    this.ball.visible = this.ballShadow.visible = !!ball;
    if (ball) {
      const r = ball.radius;
      const z = Math.max(0, ball.z || 0), high = Math.min(1, z / (r * 16));
      this.ball.position.set(ball.x, r + z, ball.y);
      this.ball.scale.setScalar(r);
      this.ballShadow.position.set(ball.x, 0.06 * r, ball.y);
      this.ballShadow.scale.setScalar(r * (1 - 0.4 * high));
      this.ballShadowMat.opacity = 0.34 * (1 - 0.55 * high);
      const speed = Math.hypot(ball.vx, ball.vy);
      if (speed > 1e-4) {
        this.ballAxis.set(ball.vy, 0, -ball.vx).divideScalar(speed);
        this.ball.rotateOnWorldAxis(this.ballAxis, speed * this.velocityScale * dt / r);
      }
    }
    this._updateCamera(state, dt);
    this.rect = this.renderer.domElement.getBoundingClientRect();
    this.renderer.render(this.scene, this.camera);
  }

  _resize() {
    const w = this.container.clientWidth, h = this.container.clientHeight;
    if (!w || !h) return;
    this.renderer.setSize(w, h, false);
    const cam = this.camera;
    cam.aspect = w / h;
    cam.updateProjectionMatrix();

    // Encuadre automático: cancha, muros y tribunas visibles en cualquier proporción
    const { W, H, margin: M } = this;
    const elev = THREE.MathUtils.degToRad(55);
    const tan = Math.tan(THREE.MathUtils.degToRad(cam.fov / 2));
    const dir = new THREE.Vector3(0, Math.sin(elev), Math.cos(elev));
    const target = new THREE.Vector3(W / 2, 0, H / 2);
    const corners = [
      [-M * 2.6, M * 1.3, -M * 2.6], [W + M, M, -M * 2.6], [-M * 2.6, M * 1.3, H + M],
      [-M, 0, H + M * 1.1], [W + M, 0, H + M * 1.1], [W + M, M, -M],
    ].map((c) => new THREE.Vector3(...c));
    const v = new THREE.Vector3();
    let dist = W * 1.5;
    for (let i = 0; i < 12; i++) {
      cam.position.copy(target).addScaledVector(dir, dist);
      cam.lookAt(target);
      cam.updateMatrixWorld();
      let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity;
      for (const c of corners) {
        v.copy(c).project(cam);
        x0 = Math.min(x0, v.x); x1 = Math.max(x1, v.x);
        y0 = Math.min(y0, v.y); y1 = Math.max(y1, v.y);
      }
      target.x += (x0 + x1) / 2 * dist * tan * cam.aspect;
      target.z -= (y0 + y1) / 2 * dist * tan / Math.sin(elev);
      dist *= Math.max(x1 - x0, y1 - y0) / 1.98;
    }
    this.fit = { target, dist };
    this.dist = 0; // reencuadra sin transición
    this._updateCamera({}, 0);
    this.dist = 0;
    this.rect = this.renderer.domElement.getBoundingClientRect();
    for (const p of this.players.values()) this._sizeLabel(p);
    this.renderer.render(this.scene, cam);
  }

  dispose() {
    this.resizeObserver.disconnect();
    this._disposeStadium();
    for (const id of [...this.players.keys()]) this._removePlayer(id);
    const items = new Set([...Object.values(this.geo), ...this.materials.values(), ...this.textures.values(),
      this.outlineMat, this.shadowMat, this.ballShadowMat, this.ramp]);
    this.scene.traverse((o) => {
      if (o.geometry) items.add(o.geometry);
      if (o.material) [].concat(o.material).forEach((m) => items.add(m));
      if (o.isInstancedMesh) items.add(o);
    });
    for (const item of items) {
      item.map?.dispose();
      item.dispose();
    }
    this.renderer.dispose();
    this.renderer.domElement.remove();
  }
}
