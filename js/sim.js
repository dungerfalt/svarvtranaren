/* Simuleringen: materialet är en bild i (Z, radie) där verktyget suddar ut
 * det det skär. Snabbgång genom material eller in i chucken = krock. */
(function (root) {
  'use strict';

  const BIG = 2000;

  class Sim {
    constructor(canvas, hooks) {
      this.cv = canvas;
      this.ctx = canvas.getContext('2d');
      this.hooks = hooks || {};
      this.speed = 4;
      this.view = 'side';
      this.yaw = -0.62; this.tilt = 0.42; this.cut3d = null; this.z3 = 1;
      this.zoom = 1;
      this.pan = { x: 0, y: 0 };
      this.single = false;
      this.running = false;
      this._raf = null;
      this._last = 0;
    }

    load(prog, tools, opts) {
      this.prog = prog;
      this.H = root.ST_CYCLES.normHeader(Object.assign({}, prog.header));
      this.toolMap = {};
      tools.forEach(t => { this.toolMap[t.name] = t; });
      const r = root.ST_CYCLES.buildPath(prog, tools, opts || {});
      this.moves = r.moves;
      this.warnings = r.warnings;
      this.startPos = r.start;
      this.totalTime = r.total;
      this.reset();
    }

    reset() {
      this.stop();
      const H = this.H;
      this.zMin = Math.min(H.ZI, H.ZB - 30) - 5;
      this.zMax = H.ZA + 6;
      this.rMax = H.XA / 2 + 6;
      const zr = this.zMax - this.zMin;
      this.k = Math.max(2, Math.min(25, 4000 / zr, 2000 / this.rMax));
      const W = Math.ceil(zr * this.k), Hh = Math.ceil(this.rMax * this.k);
      this.bm = document.createElement('canvas');
      this.bm.width = W; this.bm.height = Hh;
      this.bc = this.bm.getContext('2d', { willReadFrequently: true });
      const c = this.bc;
      const rIn = H.amne === 'ror' ? H.XI / 2 : 0;
      const z1 = H.ZI, z2 = H.ZA;
      c.fillStyle = '#9b9bb8';
      c.fillRect(this.bx(z1), this.by(H.XA / 2), (z2 - z1) * this.k, (H.XA / 2 - rIn) * this.k);
      c.save();
      c.beginPath();
      c.rect(this.bx(z1), this.by(H.XA / 2), (z2 - z1) * this.k, (H.XA / 2 - rIn) * this.k);
      c.clip();
      c.strokeStyle = '#6c6c90';
      c.lineWidth = 1;
      for (let i = -Hh; i < W; i += 7) { c.beginPath(); c.moveTo(i, Hh); c.lineTo(i + Hh, 0); c.stroke(); }
      c.restore();

      this.i = 0;
      this.segT = 0;
      this.time = 0;
      this.pos = { x: this.startPos.x, z: this.startPos.z };
      this.trace = [];
      this.alarm = null;
      this.done = !this.moves.length;
      this.blockNow = -1;
      this.partedZ = null;
      this.partImg = null;
      this._p3 = null;
      this.fit();
      this.draw();
      this.emit();
    }

    // bild-koordinater
    bx(z) { return (z - this.zMin) * this.k; }
    by(r) { return (this.rMax - r) * this.k; }

    fit() {
      const H = this.H;
      const W = this.cv.width, Hc = this.cv.height;
      const zLo = Math.max(this.zMin, H.ZB - 22), zHi = H.ZA + (this.partImg ? 20 : 12);
      const rHi = H.XA / 2 + 10;
      if (this.view === 'half') {
        this.sc = Math.min(W / (zHi - zLo), (Hc * 0.85) / rHi) * 0.94 * this.zoom;
        this.oy = Hc * 0.9 + this.pan.y;
      } else {
        this.sc = Math.min(W / (zHi - zLo), Hc / (2 * rHi)) * 0.94 * this.zoom;
        this.oy = Hc / 2 + this.pan.y;
      }
      this.ox = W / 2 - ((zLo + zHi) / 2) * this.sc + this.pan.x;
    }
    sx(z) { return this.ox + z * this.sc; }
    sy(r) { return this.oy - r * this.sc; }

    // ------------------------------------------------------------ körning
    start() {
      if (this.done || this.alarm) return;
      this.running = true;
      this._last = performance.now();
      const loop = (now) => {
        if (!this.running) return;
        const dt = Math.min(0.1, (now - this._last) / 1000);
        this._last = now;
        if (this.speed >= 100000) { const t0 = performance.now(); while (!this.done && !this.alarm && performance.now() - t0 < 30) this.step(2); if (this.done || this.alarm) this.stop(); }
        else this.step(dt * this.speed);
        this.draw();
        this.emit();
        if (this.running) this._raf = requestAnimationFrame(loop);
      };
      this._raf = requestAnimationFrame(loop);
      this.emit();
    }
    stop() {
      this.running = false;
      if (this._raf) cancelAnimationFrame(this._raf);
      this._raf = null;
    }
    toggle() { if (this.running) this.stop(); else this.start(); this.emit(); this.draw(); }

    runToEnd() { // för prov: kör allt utan animation
      let guard = 0;
      while (!this.done && !this.alarm && guard++ < 1e6) this.step(5);
      this.draw(); this.emit();
    }

    step(simDt) {
      while (simDt > 0 && !this.done && !this.alarm) {
        const mv = this.moves[this.i];
        if (this.blockNow !== mv.block) {
          const was = this.blockNow;
          this.blockNow = mv.block;
          if (this.single && was !== -1 && this.segT === 0) { this.stop(); return; }
        }
        const remain = mv.dur - this.segT;
        const use = Math.min(simDt, remain);
        this.advance(mv, use);
        simDt -= use;
        if (this.alarm) { this.stop(); break; }
        if (this.segT >= mv.dur - 1e-9) {
          this.finishMove(mv);
          this.trace.push({ z0: mv.z0, r0: mv.x0 / 2, z1: mv.z, r1: mv.x / 2, rapid: mv.rapid });
          this.i++;
          this.segT = 0;
          if (this.i >= this.moves.length) { this.done = true; this.stop(); this.hooks.onDone && this.hooks.onDone(); }
        }
      }
    }

    advance(mv, dt) {
      const L = mv.len || 0;
      const f0 = mv.dur ? this.segT / mv.dur : 1;
      this.segT += dt;
      const f1 = mv.dur ? Math.min(1, this.segT / mv.dur) : 1;
      this.time += dt;
      const steps = Math.max(1, Math.ceil(((f1 - f0) * L) / (mv.rapid ? 0.4 : 0.12)));
      const t = this.toolMap[mv.tool];
      for (let s = 1; s <= steps; s++) {
        const f = f0 + ((f1 - f0) * s) / steps;
        const x = mv.x0 + (mv.x - mv.x0) * f;
        const z = mv.z0 + (mv.z - mv.z0) * f;
        const fp = f0 + ((f1 - f0) * (s - 1)) / steps;
        const zPrev = mv.z0 + (mv.z - mv.z0) * fp, rPrev = (mv.x0 + (mv.x - mv.x0) * fp) / 2;
        this.pos = { x, z };
        if (!t || mv.exit) continue;
        if (this.hitChuck(x / 2, z, t)) {
          this.alarm = `KROCK: ${t.name} kör in i chuckbackarna (N${5 * (mv.block + 2)}).`;
          return;
        }
        if (mv.rapid) {
          if (this.inMaterial(x / 2, z, t)) {
            this.alarm = `KROCK: snabbgång genom material med ${t.name} (N${5 * (mv.block + 2)}). Snabbgång får aldrig gå genom ämnet.`;
            return;
          }
        } else {
          this.cut(x / 2, z, zPrev, t, mv, rPrev);
        }
      }
    }

    finishMove(mv) {
      if (mv.partoff != null) {
        const t = this.toolMap[mv.tool];
        const H = this.H;
        const rIn = H.amne === 'ror' ? H.XI / 2 : 0;
        // rensa även invändigt borrade hål: ligger ett hål där räcker det att nå hålkanten
        const holeR = this.holeRadiusAt(mv.partoff - (t && t.bredd ? t.bredd / 2 : 1.5));
        if (mv.x / 2 <= Math.max(rIn, holeR) + 0.01) {
          const c = this.bc;
          // spara den avstuckna detaljen så den kan visas bredvid
          const x0 = Math.max(0, Math.floor(this.bx(mv.partoff)));
          const w = this.bm.width - x0;
          if (w > 0) {
            const pc = document.createElement('canvas'); pc.width = w; pc.height = this.bm.height;
            pc.getContext('2d').drawImage(this.bm, x0, 0, w, this.bm.height, 0, 0, w, this.bm.height);
            this.partImg = { cv: pc, z: this.zMin + x0 / this.k };
          }
          c.save(); c.globalCompositeOperation = 'destination-out';
          c.fillRect(this.bx(mv.partoff), 0, BIG * this.k, this.bm.height);
          c.restore();
          this.partedZ = mv.partoff;
        }
      }
    }

    holeRadiusAt(z) {
      const px = Math.round(this.bx(z));
      if (px < 0 || px >= this.bm.width) return 0;
      const col = this.bc.getImageData(px, 0, 1, this.bm.height).data;
      // nedifrån (axeln) och upp: första materialpixeln
      for (let j = this.bm.height - 1; j >= 0; j--) {
        if (col[j * 4 + 3] > 128) return this.rMax - j / this.k;
      }
      return this.rMax;
    }

    alphaAt(r, z) {
      const px = Math.round(this.bx(z)), py = Math.round(this.by(r));
      if (px < 0 || py < 0 || px >= this.bm.width || py >= this.bm.height) return 0;
      return this.bc.getImageData(px, py, 1, 1).data[3];
    }

    inMaterial(r, z, t) {
      const e = 0.15;
      let pr = r, pz = z + e;
      if (t.typ === 'ytter' || t.typ === 'stick' || (t.typ === 'ganga' && t.sida !== 'inv')) pr = r + e;
      else if (t.typ === 'inv' || (t.typ === 'ganga' && t.sida === 'inv')) pr = r - e;
      else pr = 0.2;
      if (t.typ === 'borr' || t.typ === 'tapp') {
        return this.alphaAt(0.2, pz) > 200 || this.alphaAt((t.diam || 10) / 2 - 0.3, pz + 0.5) > 200;
      }
      return this.alphaAt(Math.max(0, pr), pz) > 200;
    }

    hitChuck(r, z, t) {
      const H = this.H;
      if (z > H.ZB) return false;
      const jawIn = H.XA / 2, jawOut = H.XA / 2 + 18;
      if (t.typ === 'borr' || t.typ === 'tapp') return false;
      return r > jawIn - 0.01 && r < jawOut && z > H.ZB - 25;
    }

    cut(r, z, zPrev, t, mv, rPrev) {
      if (rPrev == null) rPrev = r;
      // "oändligt" = bildens kant (ritmotorn klipper fel vid jättestora koordinater)
      const BIG = Math.max(this.zMax, this.rMax) + 2;
      const c = this.bc, k = this.k;
      c.save();
      c.globalCompositeOperation = 'destination-out';
      c.fillStyle = '#000';
      c.beginPath();
      const rect = (za, ra, zb, rb) => {
        const z1 = Math.min(za, zb), z2 = Math.max(za, zb), r1 = Math.min(ra, rb), r2 = Math.max(ra, rb);
        c.rect(this.bx(z1), this.by(r2), (z2 - z1) * k, (r2 - r1) * k);
      };
      // varje polygon fylls för sig: överlappande delbanor med olika varvriktning tar annars ut varandra
      const poly = (pts) => { c.beginPath(); pts.forEach((q, i) => (i ? c.lineTo(this.bx(q[0]), this.by(q[1])) : c.moveTo(this.bx(q[0]), this.by(q[1])))); c.closePath(); c.fill(); c.beginPath(); };
      const circ = (zc, rc, rad) => { c.moveTo(this.bx(zc) + rad * k, this.by(rc)); c.arc(this.bx(zc), this.by(rc), rad * k, 0, Math.PI * 2); };
      switch (t.typ) {
        // Svarvstål: skär EXAKT efter den programmerade banan (som maskinens
        // nosradiekompensering). Ett smalt band ovanför och framför punkten.
        case 'ytter': {
          // exakt efter banan: allt ovanför sträckan (och framför den, utom vid fristick)
          const top = mv.colMax != null ? mv.colMax : BIG;
          poly([[zPrev, rPrev], [z, r], [z, Math.max(r, top)], [zPrev, Math.max(rPrev, top)]]);
          if (!mv.nocol) poly([[zPrev, rPrev], [z, r], [BIG, r], [BIG, rPrev]]);
          break;
        }
        case 'inv': {
          poly([[zPrev, rPrev], [z, r], [z, 0], [zPrev, 0]]);
          if (!mv.nocol) poly([[zPrev, rPrev], [z, r], [BIG, r], [BIG, rPrev]]);
          break;
        }
        case 'stick': {
          const w = t.bredd || 3;
          if (mv.sida === 'inv') rect(z - w / 2, 0, z + w / 2, r);
          else rect(z - w / 2, r, z + w / 2, BIG);
          break;
        }
        case 'ganga': {
          if (!mv.thread) break;
          const th = mv.thread, P = th.P;
          const h = 20, tn = Math.tan(Math.PI / 6);
          const zA = Math.max(z, zPrev), zB = Math.min(z, zPrev);
          const j0 = Math.ceil((th.zref - zA) / P - 1e-9), j1 = Math.floor((th.zref - zB) / P + 1e-9);
          for (let j = j0; j <= j1; j++) {
            const zj = th.zref - j * P;
            const sgn = th.sida === 'inv' ? -1 : 1;
            c.moveTo(this.bx(zj), this.by(r));
            c.lineTo(this.bx(zj - h * tn), this.by(r + sgn * h));
            c.lineTo(this.bx(zj + h * tn), this.by(r + sgn * h));
            c.closePath();
          }
          break;
        }
        case 'tapp': {
          const P = (mv.tap && mv.tap.P) || t.stigning || 1.5;
          const rMaj = (t.diam || 10) / 2, rMin = rMaj - 0.5413 * P;
          rect(z, 0, BIG, rMin);
          if (mv.tap) {
            const zA = Math.max(z, zPrev), zB = Math.min(z, zPrev);
            const tn = Math.tan(Math.PI / 6), h = 20;
            const j0 = Math.ceil((mv.tap.zref - zA) / P - 1e-9), j1 = Math.floor((mv.tap.zref - zB) / P + 1e-9);
            for (let j = j0; j <= j1; j++) {
              const zj = mv.tap.zref - j * P;
              c.moveTo(this.bx(zj), this.by(rMaj));
              c.lineTo(this.bx(zj - h * tn), this.by(rMaj - h));
              c.lineTo(this.bx(zj + h * tn), this.by(rMaj - h));
              c.closePath();
            }
          }
          break;
        }
        case 'borr': default: {
          const R = (t.diam || 10) / 2;
          const ang = t.spets || 118;
          const dz = ang >= 179 ? 0 : R / Math.tan((ang / 2) * Math.PI / 180);
          c.moveTo(this.bx(z), this.by(0));
          c.lineTo(this.bx(z + dz), this.by(R));
          c.lineTo(this.bx(BIG), this.by(R));
          c.lineTo(this.bx(BIG), this.by(0));
          c.closePath();
          break;
        }
      }
      c.fill();
      c.restore();
    }

    // ------------------------------------------------------------ ritning
    draw() {
      const c = this.ctx, W = this.cv.width, Hc = this.cv.height, H = this.H;
      this.fit();
      c.fillStyle = '#dfe5ee';
      c.fillRect(0, 0, W, Hc);
      // rutnät
      c.strokeStyle = '#d0d8e3'; c.lineWidth = 1;
      for (let x = 0; x < W; x += 12) { c.beginPath(); c.moveTo(x + 0.5, 0); c.lineTo(x + 0.5, Hc); c.stroke(); }

      if (this.view === 'front') { this.drawFront(); return; }
      if (this.view === '3d') { this.draw3D(); return; }

      const half = this.view === 'half';
      // chuck
      const jawIn = H.XA / 2, jawOut = H.XA / 2 + 18;
      c.fillStyle = '#1f2c86';
      const jaw = (sgn) => {
        const y1 = this.sy(sgn * jawIn), y2 = this.sy(sgn * jawOut);
        c.fillRect(this.sx(H.ZB - 25), Math.min(y1, y2), 25 * this.sc, Math.abs(y2 - y1));
        const y3 = this.sy(sgn * (jawOut)), y4 = this.sy(sgn * (jawOut + 14));
        c.fillRect(this.sx(H.ZB - 60), Math.min(y3, y4), 47 * this.sc, Math.abs(y4 - y3));
      };
      jaw(1); if (!half) jaw(-1);

      // material
      const dx = this.sx(this.zMin), dy = this.sy(this.rMax);
      const dw = (this.zMax - this.zMin) * this.sc, dh = this.rMax * this.sc;
      c.imageSmoothingEnabled = true;
      c.drawImage(this.bm, dx, dy, dw, dh);
      if (!half) {
        c.save(); c.translate(0, 2 * this.oy); c.scale(1, -1);
        c.drawImage(this.bm, dx, dy, dw, dh);
        c.restore();
      }
      // avstucken detalj, förskjuten åt höger
      if (this.partImg) {
        const off = 14;
        const pw = this.partImg.cv.width / this.k * this.sc;
        const px = this.sx(this.partImg.z + off);
        c.globalAlpha = 0.95;
        c.drawImage(this.partImg.cv, px, dy, pw, dh);
        if (!half) { c.save(); c.translate(0, 2 * this.oy); c.scale(1, -1); c.drawImage(this.partImg.cv, px, dy, pw, dh); c.restore(); }
        c.globalAlpha = 1;
        c.fillStyle = '#123'; c.font = 'bold 12px Arial';
        c.fillText('Avstucken detalj', px, this.sy(H.XA / 2) - 8);
      }
      // centrumlinje
      c.strokeStyle = '#555'; c.setLineDash([14, 4, 3, 4]); c.lineWidth = 1;
      c.beginPath(); c.moveTo(0, this.oy); c.lineTo(W, this.oy); c.stroke();
      c.setLineDash([]);
      // nollpunkt
      c.strokeStyle = '#333';
      c.beginPath(); c.moveTo(this.sx(0), this.oy - 8); c.lineTo(this.sx(0), this.oy + 8); c.stroke();
      c.fillStyle = '#333'; c.font = '11px monospace'; c.fillText('W', this.sx(0) + 3, this.oy + 14);

      // spår
      const seg = (s) => {
        c.strokeStyle = s.rapid ? '#e0262a' : '#119c3c';
        c.setLineDash(s.rapid ? [5, 4] : []);
        c.lineWidth = s.rapid ? 1 : 1.3;
        c.beginPath(); c.moveTo(this.sx(s.z0), this.sy(s.r0)); c.lineTo(this.sx(s.z1), this.sy(s.r1)); c.stroke();
      };
      c.globalAlpha = this.partImg && this.done ? 0.18 : 1;
      this.trace.forEach(seg);
      c.globalAlpha = 1;
      if (!this.done && this.moves[this.i] && this.segT > 0) {
        const mv = this.moves[this.i];
        seg({ z0: mv.z0, r0: mv.x0 / 2, z1: this.pos.z, r1: this.pos.x / 2, rapid: mv.rapid });
      }
      c.setLineDash([]);

      // verktyg
      const mv = this.moves[Math.min(this.i, this.moves.length - 1)];
      const t = mv && this.toolMap[mv.tool];
      if (t) this.drawTool(t, this.pos.x / 2, this.pos.z);

      if (this.alarm) {
        c.fillStyle = 'rgba(220,30,30,.12)'; c.fillRect(0, 0, W, Hc);
        c.strokeStyle = '#d21'; c.lineWidth = 3;
        const px = this.sx(this.pos.z), py = this.sy(this.pos.x / 2);
        c.beginPath(); c.arc(px, py, 14, 0, Math.PI * 2); c.stroke();
      }
    }

    drawTool(t, r, z) {
      const c = this.ctx;
      const P = (pts, fill, stroke) => {
        c.beginPath();
        pts.forEach((p, i) => { const X = this.sx(z + p[0]), Y = this.sy(r + p[1]); if (i) c.lineTo(X, Y); else c.moveTo(X, Y); });
        c.closePath(); c.fillStyle = fill; c.fill(); c.strokeStyle = stroke || '#222'; c.lineWidth = 1; c.stroke();
      };
      switch (t.typ) {
        case 'ytter': {
          const pl = t.platt || 55;
          const a = Math.min(9, 4 + pl / 12);
          P([[3, 5], [18, 5], [18, 45], [3, 45]], '#8f99a6');
          P([[0, 0], [a, 1.2], [a + 2, a + 2], [1.2, a]], '#f2c230');
          break;
        }
        case 'inv': {
          const bar = Math.max(2, Math.min((t.minhal || 16) * 0.32, 9));
          P([[3, -bar - 1], [90, -bar - 1], [90, -1], [3, -1]], '#8f99a6');
          P([[0, 0], [6, -1.2], [8, -7], [1.2, -6]], '#f2c230');
          break;
        }
        case 'stick': {
          const w = t.bredd || 3;
          P([[-w / 2, 0], [w / 2, 0], [w / 2, 26], [-w / 2, 26]], '#f2c230');
          P([[-w / 2 - 1, 20], [w / 2 + 8, 20], [w / 2 + 8, 55], [-w / 2 - 1, 55]], '#8f99a6');
          break;
        }
        case 'ganga': {
          const s = t.sida === 'inv' ? -1 : 1;
          if (s > 0) P([[-3, 6], [8, 6], [8, 45], [-3, 45]], '#8f99a6');
          else P([[2, -7], [90, -7], [90, -2], [2, -2]], '#8f99a6');
          P([[0, 0], [-2.5, s * 4.3], [2.5, s * 4.3]], '#f2c230');
          break;
        }
        default: { // borr/tapp, ritas över hela diametern
          const R = (t.diam || 10) / 2;
          const ang = t.spets || 118;
          const dz = ang >= 179 ? 0 : R / Math.tan((ang / 2) * Math.PI / 180);
          const len = Math.max(60, R * 4);
          const fill = t.typ === 'tapp' ? '#c9b070' : '#b8c0cc';
          c.beginPath();
          c.moveTo(this.sx(z), this.sy(0));
          c.lineTo(this.sx(z + dz), this.sy(R)); c.lineTo(this.sx(z + len), this.sy(R));
          c.lineTo(this.sx(z + len), this.sy(-R)); c.lineTo(this.sx(z + dz), this.sy(-R));
          c.closePath(); c.fillStyle = fill; c.fill(); c.strokeStyle = '#222'; c.stroke();
          c.strokeStyle = '#6b7380';
          for (let q = 4; q < len; q += 6) { c.beginPath(); c.moveTo(this.sx(z + dz + q), this.sy(R)); c.lineTo(this.sx(z + dz + q + 4), this.sy(-R)); c.stroke(); }
        }
      }
    }


    // ------------------------------------------------------------ 3D-vy
    // Profilen (ytter- och innerradie per Z) roteras runt axeln och ritas med ljus och skugga.
    profil(cv, z0) {
      const W = cv.width, Hh = cv.height;
      if (!W || !Hh) return [];
      const data = cv.getContext('2d').getImageData(0, 0, W, Hh).data;
      const n = Math.min(170, W);
      const out = [];
      for (let i = 0; i < n; i++) {
        const px = Math.min(W - 1, Math.floor(((i + 0.5) / n) * W));
        let top = -1, bot = -1;
        for (let j = 0; j < Hh; j++) if (data[(j * W + px) * 4 + 3] > 100) { top = j; break; }
        if (top >= 0) for (let j = Hh - 1; j >= top; j--) if (data[(j * W + px) * 4 + 3] > 100) { bot = j; break; }
        const z = z0 + (px + 0.5) / this.k;
        if (top < 0) out.push({ z, ro: null });
        else out.push({ z, ro: this.rMax - top / this.k, ri: Math.max(0, this.rMax - (bot + 1) / this.k) });
      }
      return out;
    }
    draw3D() {
      const c = this.ctx, W = this.cv.width, Hc = this.cv.height, H = this.H;
      c.fillStyle = '#dfe5ee'; c.fillRect(0, 0, W, Hc);
      const now = performance.now();
      if (!this._p3 || this._p3dirty || (this.running && now - this._p3t > 250) || this._p3done !== this.done) {
        this._p3 = this.profil(this.bm, this.zMin);
        this._p3part = this.partImg ? this.profil(this.partImg.cv, this.partImg.z + 14) : null;
        this._p3t = now; this._p3dirty = false; this._p3done = this.done;
      }
      const prof = this._p3;
      const harHal = prof.some((p) => p.ro != null && p.ri > 0.3);
      const snitt = this.cut3d == null ? harHal : this.cut3d;
      const SEG = 40;
      const a0 = snitt ? Math.PI / 2 : 0, a1 = snitt ? 2 * Math.PI : 2 * Math.PI; // kvartsbit bort mot betraktaren
      const cy = Math.cos(this.yaw), sy = Math.sin(this.yaw), ct = Math.cos(this.tilt), st = Math.sin(this.tilt);
      const proj = (z, r, ph) => {
        const Y = r * Math.cos(ph), Z = r * Math.sin(ph);
        const x1 = z * cy + Z * sy, z1 = -z * sy + Z * cy;
        return { x: x1, y: Y * ct - z1 * st, d: Y * st + z1 * ct };
      };
      const quads = [];
      const L = (() => { const v = [-0.35, 0.75, 0.55]; const m = Math.hypot(...v); return v.map((q) => q / m); })();
      const shade = (P, base, dark) => {
        // normal i vyrymden via kryssprodukt
        const ux = P[1].x - P[0].x, uy = P[1].y - P[0].y, ud = P[1].d - P[0].d;
        const vx = P[2].x - P[0].x, vy = P[2].y - P[0].y, vd = P[2].d - P[0].d;
        let nx = uy * vd - ud * vy, ny = ud * vx - ux * vd, nd = ux * vy - uy * vx;
        const m = Math.hypot(nx, ny, nd) || 1; nx /= m; ny /= m; nd /= m;
        if (nd < 0) { nx = -nx; ny = -ny; nd = -nd; }
        const lam = Math.max(0, nx * L[0] + ny * L[1] + nd * L[2]);
        const k = (dark ? 0.25 : 0.38) + (dark ? 0.45 : 0.62) * lam;
        return `rgb(${Math.round(base[0] * k)},${Math.round(base[1] * k)},${Math.round(base[2] * k)})`;
      };
      const STAL = [205, 208, 228], INRE = [190, 185, 200], SNITT = [235, 200, 150], CHUCK = [60, 80, 200];
      const ring = (za, ra, zb, rb, base, dark) => {
        if (!(ra > 0.01) && !(rb > 0.01)) return;
        for (let s2 = 0; s2 < SEG; s2++) {
          const p1 = a0 + ((a1 - a0) * s2) / SEG, p2 = a0 + ((a1 - a0) * (s2 + 1)) / SEG;
          const P = [proj(za, ra, p1), proj(zb, rb, p1), proj(zb, rb, p2), proj(za, ra, p2)];
          quads.push({ P, d: (P[0].d + P[1].d + P[2].d + P[3].d) / 4, f: shade(P, base, dark) });
        }
      };
      const skiva = (z, r1, r2, base) => { // plan ringyta vid z mellan r1 och r2
        if (Math.abs(r2 - r1) < 0.01) return;
        for (let s2 = 0; s2 < SEG; s2++) {
          const p1 = a0 + ((a1 - a0) * s2) / SEG, p2 = a0 + ((a1 - a0) * (s2 + 1)) / SEG;
          const P = [proj(z, r1, p1), proj(z, r2, p1), proj(z, r2, p2), proj(z, r1, p2)];
          quads.push({ P, d: (P[0].d + P[1].d + P[2].d + P[3].d) / 4, f: shade(P, base, false) });
        }
      };
      const kropp = (pr) => {
        for (let i = 0; i < pr.length; i++) {
          const a = pr[i], b = pr[i + 1];
          if (a.ro == null) continue;
          const prev = pr[i - 1];
          if (!prev || prev.ro == null) skiva(a.z, a.ri, a.ro, STAL);
          if (!b || b.ro == null) { skiva(a.z, a.ri, a.ro, STAL); continue; }
          ring(a.z, a.ro, b.z, b.ro, STAL, false);
          if (a.ri > 0.05 || b.ri > 0.05) ring(a.z, a.ri, b.z, b.ri, INRE, true);
          if (snitt) for (const ph of [a0, a1]) {
            const P = [proj(a.z, a.ri, ph), proj(a.z, a.ro, ph), proj(b.z, b.ro, ph), proj(b.z, b.ri, ph)];
            quads.push({ P, d: (P[0].d + P[1].d + P[2].d + P[3].d) / 4, f: shade(P, SNITT, false) });
          }
        }
      };
      kropp(prof);
      if (this._p3part) kropp(this._p3part);
      // chuck
      const rj = H.XA / 2 + 16;
      ring(H.ZB - 30, rj, H.ZB, rj, CHUCK, false); skiva(H.ZB, H.XA / 2, rj, CHUCK);
      quads.sort((q1, q2) => q1.d - q2.d);
      // anpassa skalan
      let xmin = Infinity, xmax = -Infinity, ymin = Infinity, ymax = -Infinity;
      quads.forEach((q) => q.P.forEach((p) => { if (p.x < xmin) xmin = p.x; if (p.x > xmax) xmax = p.x; if (p.y < ymin) ymin = p.y; if (p.y > ymax) ymax = p.y; }));
      if (!isFinite(xmin)) return;
      const sc = Math.min(W / (xmax - xmin), Hc / (ymax - ymin)) * 0.9 * this.zoom;
      const ox = W / 2 - ((xmin + xmax) / 2) * sc + this.pan.x, oy = Hc / 2 + ((ymin + ymax) / 2) * sc + this.pan.y;
      c.lineJoin = 'round';
      for (const q of quads) {
        c.beginPath();
        q.P.forEach((p, i) => (i ? c.lineTo(ox + p.x * sc, oy - p.y * sc) : c.moveTo(ox + p.x * sc, oy - p.y * sc)));
        c.closePath(); c.fillStyle = q.f; c.fill(); c.strokeStyle = q.f; c.lineWidth = 0.6; c.stroke();
      }
      // verktygets spets
      const tp = proj(this.pos.z, this.pos.x / 2, 0);
      c.fillStyle = '#f2c230'; c.strokeStyle = '#222';
      c.beginPath(); c.arc(ox + tp.x * sc, oy - tp.y * sc, 5, 0, 7); c.fill(); c.stroke();
      c.fillStyle = '#123'; c.font = '12px Arial';
      c.fillText(`3D-vy${snitt ? ' med snitt' : ''}  ·  dra för att vrida`, 8, 16);
      if (this.alarm) { c.fillStyle = 'rgba(220,30,30,.12)'; c.fillRect(0, 0, W, Hc); }
    }

    drawFront() {
      const c = this.ctx, W = this.cv.width, Hc = this.cv.height, H = this.H;
      const z = Math.min(this.pos.z, H.ZA - 0.2);
      const px = Math.round(this.bx(z));
      let rOut = 0, rIn = 0;
      if (px >= 0 && px < this.bm.width) {
        const col = this.bc.getImageData(px, 0, 1, this.bm.height).data;
        let top = -1, bot = -1;
        for (let j = 0; j < this.bm.height; j++) if (col[j * 4 + 3] > 128) { if (top < 0) top = j; bot = j; }
        if (top >= 0) { rOut = this.rMax - top / this.k; rIn = Math.max(0, this.rMax - (bot + 1) / this.k); }
      }
      const sc = Math.min(W, Hc) / (H.XA + 30) * this.zoom;
      const cx = W / 2, cy = Hc / 2;
      c.fillStyle = '#1f2c86';
      for (let a = 0; a < 3; a++) {
        c.save(); c.translate(cx, cy); c.rotate(a * 2 * Math.PI / 3 - Math.PI / 2);
        c.fillRect(-6 * sc, -(H.XA / 2 + 16) * sc, 12 * sc, 16 * sc);
        c.restore();
      }
      c.fillStyle = '#9b9bb8';
      c.beginPath(); c.arc(cx, cy, rOut * sc, 0, Math.PI * 2); c.fill();
      if (rIn > 0.05) { c.fillStyle = '#dfe5ee'; c.beginPath(); c.arc(cx, cy, rIn * sc, 0, Math.PI * 2); c.fill(); }
      c.strokeStyle = '#555'; c.setLineDash([10, 3, 2, 3]);
      c.beginPath(); c.moveTo(cx - (H.XA / 2 + 20) * sc, cy); c.lineTo(cx + (H.XA / 2 + 20) * sc, cy); c.stroke();
      c.beginPath(); c.moveTo(cx, cy - (H.XA / 2 + 20) * sc); c.lineTo(cx, cy + (H.XA / 2 + 20) * sc); c.stroke();
      c.setLineDash([]);
      c.fillStyle = '#123'; c.font = '13px monospace';
      c.fillText(`Snitt vid Z ${z.toFixed(3)}:  Ø${(2 * rOut).toFixed(2)}${rIn > 0.05 ? '  hål Ø' + (2 * rIn).toFixed(2) : ''}`, 10, 20);
      c.fillStyle = '#f2c230';
      c.beginPath(); c.arc(cx, cy - (this.pos.x / 2) * sc, 4, 0, Math.PI * 2); c.fill();
    }

    // mätning av resultatet (för prov och mätverktyg): ytterdiameter och håldiameter vid z
    matYtter(z) { // ytterdiameter vid z, med delpixelnoggrannhet
      const px = Math.floor(this.bx(z)); if (px < 0 || px >= this.bm.width) return null;
      const col = this.bc.getImageData(px, 0, 1, this.bm.height).data;
      for (let j = 0; j < this.bm.height; j++) { const a = col[j * 4 + 3]; if (a > 60) return 2 * (this.rMax - (j + 1 - a / 255) / this.k); }
      return 0;
    }
    matHal(z) { // håldiameter vid z
      const px = Math.floor(this.bx(z)); if (px < 0 || px >= this.bm.width) return null;
      const col = this.bc.getImageData(px, 0, 1, this.bm.height).data;
      for (let j = this.bm.height - 1; j >= 0; j--) { const a = col[j * 4 + 3]; if (a > 60) return Math.max(0, 2 * (this.rMax - (j + a / 255) / this.k)); }
      return null;
    }
    matPlan(r) { // z för materialets framkant vid radie r
      const py = Math.floor(this.by(r)); if (py < 0 || py >= this.bm.height) return null;
      const row = this.bc.getImageData(0, py, this.bm.width, 1).data;
      for (let i = this.bm.width - 1; i >= 0; i--) { const a = row[i * 4 + 3]; if (a > 60) return this.zMin + (i + a / 255) / this.k; }
      return null;
    }
    status() {
      const mv = this.moves[Math.min(this.i, this.moves.length - 1)];
      return {
        x: this.pos.x, z: this.pos.z,
        label: this.done ? 'Programslut' : (mv ? (mv.rapid ? 'Snabbgång' : mv.label || '') : ''),
        tool: mv ? mv.tool : '',
        block: mv ? mv.block : -1,
        time: this.time, total: this.totalTime,
        running: this.running, done: this.done, alarm: this.alarm,
        speed: this.speed, single: this.single,
      };
    }
    emit() { this.hooks.onUpdate && this.hooks.onUpdate(this.status()); }
  }

  root.ST_Sim = Sim;
})(typeof window !== 'undefined' ? window : globalThis);
