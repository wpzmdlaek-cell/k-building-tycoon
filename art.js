/*!
 * 1평 리어카 → 100층 빌딩주 — 무대 아트 & 애니메이션
 * 6단계 가게를 Canvas 2D로 직접 그린다 (스프라이트·이모지 의존 없음).
 */
(function () {
  'use strict';

  var TAU = Math.PI * 2;
  var FONT = "Jua, 'Noto Sans KR', sans-serif";

  function clamp(v, a, b) { return v < a ? a : (v > b ? b : v); }
  function rnd(a, b) { return a + Math.random() * (b - a); }
  function pick(a) { return a[(Math.random() * a.length) | 0]; }

  function rr(c, x, y, w, h, r) {
    r = Math.min(r, w / 2, h / 2);
    c.beginPath();
    c.moveTo(x + r, y);
    c.arcTo(x + w, y, x + w, y + h, r);
    c.arcTo(x + w, y + h, x, y + h, r);
    c.arcTo(x, y + h, x, y, r);
    c.arcTo(x, y, x + w, y, r);
    c.closePath();
  }

  function lg(c, x0, y0, x1, y1, stops) {
    var g = c.createLinearGradient(x0, y0, x1, y1);
    for (var i = 0; i < stops.length; i++) g.addColorStop(stops[i][0], stops[i][1]);
    return g;
  }

  function rg(c, x0, y0, r0, x1, y1, r1, stops) {
    var g = c.createRadialGradient(x0, y0, r0, x1, y1, r1);
    for (var i = 0; i < stops.length; i++) g.addColorStop(stops[i][0], stops[i][1]);
    return g;
  }

  function ell(c, x, y, rx, ry) {
    c.beginPath();
    c.ellipse(x, y, rx, ry, 0, 0, TAU);
  }

  /* 결정적 난수 (창문 불빛이 깜빡이지 않게) */
  function h2(n) {
    var x = Math.sin(n * 127.1 + 311.7) * 43758.5453;
    return x - Math.floor(x);
  }

  var STAGE_NAMES = [
    '1평 리어카', '밤거리 포장마차', '10평 동네 맛집',
    '루프탑 카페', '프랜차이즈 본사', '100층 황금 빌딩'
  ];
  var STAGE_LONG = [
    '1평 붕어빵 리어카', '밤거리 포장마차', '10평 동네 맛집',
    '루프탑 카페', '프랜차이즈 본사', '100층 황금 빌딩'
  ];

  var SKY = [
    { top: '#FFD9A3', mid: '#FFAE83', bot: '#F98C72', sun: '#FFF4CE', sunX: 300, sunY: -206, sunR: 34, night: false, stars: 0, cloud: '#FFE9D2' },
    { top: '#131834', mid: '#2B2350', bot: '#6B3F62', sun: '#FFEBB9', sunX: 88, sunY: -188, sunR: 19, night: true, stars: 42, cloud: '#4B3F6A' },
    { top: '#BFE4F3', mid: '#E9F4F4', bot: '#FFE6C6', sun: '#FFF6D8', sunX: 316, sunY: -230, sunR: 26, night: false, stars: 0, cloud: '#FFFFFF' },
    { top: '#3C3878', mid: '#C27279', bot: '#FFB577', sun: '#FFE2A6', sunX: 300, sunY: -190, sunR: 30, night: false, stars: 0, cloud: '#F2B7A0' },
    { top: '#7FC6EE', mid: '#BFE6F7', bot: '#E8F6FF', sun: '#FFFFFF', sunX: 330, sunY: -236, sunR: 24, night: false, stars: 0, cloud: '#FFFFFF' },
    { top: '#1B1A3C', mid: '#4A2F63', bot: '#C9903E', sun: '#FFE7A8', sunX: 195, sunY: -210, sunR: 58, night: true, stars: 60, cloud: '#6B4A73' }
  ];

  var CUSTOMER_BODIES = [
    ['#F5C9A6', '#4C6EA8', '#2F3F63'], ['#F0BE9A', '#E9735A', '#8C3F32'],
    ['#E8B48C', '#5FBF9A', '#2F6B55'], ['#F7D2B4', '#8E6FC4', '#4B3A72'],
    ['#D9A078', '#F2C14E', '#8A6A16'], ['#F3C7A2', '#4FB3D9', '#266B85'],
    ['#EBBF98', '#E88AB0', '#8C4463']
  ];

  var ORDER_ICONS = ['fish', 'meat', 'sushi', 'cup'];

  /* ===================================================================== */
  function Scene(canvas, opts) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.opts = opts || {};
    this.w = 390;
    this.h = 400;
    this.sx = 1;
    this.dh = 400;
    this.B = 360;

    this.stage = 1;
    this.time = 0;
    this.stageT = 0;
    this.revealT = 0;

    this.employees = [0, 0, 0, 0, 0];
    this.feverOn = false;
    this.feverP = 0;
    this.combo = 0;

    this.customers = [];
    this.particles = [];
    this.floats = [];
    this.events = [];
    this.nextCustomer = 0.8;
    this.nextFirework = 6;

    this.stars = [];
    for (var i = 0; i < 70; i++) {
      this.stars.push({ x: Math.random(), y: Math.random(), r: rnd(.5, 1.5), p: rnd(0, TAU), s: rnd(.6, 2) });
    }
    this.clouds = [
      { x: -40, y: 26, s: .9, v: 4 }, { x: 140, y: 58, s: 1.25, v: 2.6 },
      { x: 280, y: 22, s: .75, v: 3.4 }, { x: 60, y: 96, s: 1.05, v: 2 }
    ];

    this.shake = 0;
    this.flash = 0;
    this.dpr = Math.min(3, window.devicePixelRatio || 1);
    this.resize();

    var self = this;
    this._raf = 0;
    this._last = 0;
    this._loop = function (ts) {
      if (!self._last) self._last = ts;
      var dt = Math.min(0.05, (ts - self._last) / 1000);
      self._last = ts;
      self.update(dt);
      self.draw();
      self._raf = requestAnimationFrame(self._loop);
    };
    this._raf = requestAnimationFrame(this._loop);

    this._onDown = function (e) {
      var r = canvas.getBoundingClientRect();
      var p = e.touches ? e.touches[0] : e;
      var x = (p.clientX - r.left) / (r.width / self.w);
      var y = (p.clientY - r.top) / (r.height / self.h);
      self.tapAt(x, y);
    };
    canvas.addEventListener('pointerdown', this._onDown, { passive: true });
  }

  Scene.prototype.resize = function () {
    var rect = this.canvas.getBoundingClientRect();
    var w = Math.max(1, rect.width || this.w);
    var h = Math.max(1, rect.height || this.h);
    this.w = w;
    this.h = h;
    this.dpr = Math.min(3, window.devicePixelRatio || 1);
    this.canvas.width = Math.round(w * this.dpr);
    this.canvas.height = Math.round(h * this.dpr);
    this.sx = w / 390;
    this.dh = h / this.sx;
    this.B = this.dh - 52;
  };

  Scene.prototype.setStage = function (n, quiet) {
    n = clamp(n, 1, 6);
    if (n === this.stage) return;
    this.stage = n;
    this.stageT = 0;
    if (!quiet) {
      this.revealT = 1.35;
      this.flash = .55;
      this.shake = Math.max(this.shake, .5);
      this.confetti(6);
    }
  };

  Scene.prototype.setFever = function (on, p) {
    var was = this.feverOn;
    this.feverOn = !!on;
    this.feverP = clamp(p || 0, 0, 1);
    if (this.feverOn && !was) {
      this.flash = .3;
      this.shake = Math.max(this.shake, .3);
    }
  };

  Scene.prototype.setEmployees = function (arr) {
    this.employees = arr.slice(0, 5);
  };

  Scene.prototype.nudge = function (amount) {
    this.shake = Math.max(this.shake, amount || .35);
  };

  /* ------------------------------ 파티클 ------------------------------ */
  Scene.prototype.burst = function (x, y, amount, kind) {
    var n = amount >= 1e8 ? 16 : amount >= 1e6 ? 12 : amount >= 1e4 ? 9 : 6;
    var base = clamp(7 + Math.log10(Math.max(10, amount)) * 1.7, 6, 14);
    for (var i = 0; i < n; i++) {
      var ang = -Math.PI / 2 + rnd(-1.25, 1.25);
      var sp = rnd(60, 190);
      this.particles.push({
        x: x + rnd(-8, 8), y: y + rnd(-6, 6),
        vx: Math.cos(ang) * sp, vy: Math.sin(ang) * sp - rnd(20, 90),
        g: 620, life: 0, max: rnd(.55, .95),
        type: (kind === 'bill' || Math.random() < (this.stage >= 3 ? .35 : .16)) ? 'bill' : 'coin',
        rot: rnd(0, TAU), vr: rnd(-9, 9), size: base * rnd(.75, 1.15)
      });
    }
    if (this.particles.length > 150) this.particles.splice(0, this.particles.length - 150);
  };

  Scene.prototype.hearts = function (x, y) {
    for (var i = 0; i < 4; i++) {
      this.particles.push({
        x: x + rnd(-8, 8), y: y + rnd(-4, 4), vx: rnd(-26, 26), vy: rnd(-90, -50),
        g: -18, life: 0, max: rnd(.7, 1.05), type: 'heart', rot: 0, vr: 0, size: rnd(7, 11)
      });
    }
  };

  Scene.prototype.stars3 = function (x, y, n, color) {
    for (var i = 0; i < n; i++) {
      var ang = rnd(0, TAU), sp = rnd(40, 160);
      this.particles.push({
        x: x, y: y, vx: Math.cos(ang) * sp, vy: Math.sin(ang) * sp - 30,
        g: 260, life: 0, max: rnd(.5, .9), type: 'star', rot: rnd(0, TAU), vr: rnd(-6, 6),
        size: rnd(4, 8), color: color || '#FFD45E'
      });
    }
    if (this.particles.length > 160) this.particles.splice(0, this.particles.length - 160);
  };

  Scene.prototype.confetti = function (n) {
    var cols = ['#FFC94A', '#FF7A3D', '#5BE0A8', '#7FC4EE', '#FF9CC2', '#FFF3B0'];
    for (var i = 0; i < (n || 8) * 9; i++) {
      this.particles.push({
        x: rnd(20, 370), y: rnd(-20, 60), vx: rnd(-40, 40), vy: rnd(20, 120),
        g: 240, life: 0, max: rnd(1.2, 1.8), type: 'confetti', rot: rnd(0, TAU), vr: rnd(-8, 8),
        size: rnd(3, 6), color: pick(cols)
      });
    }
  };

  Scene.prototype.floatText = function (x, y, text, size, color) {
    this.floats.push({ x: x, y: y, text: text, life: 0, max: .95, size: size || 17, color: color || '#FFF3B0' });
    if (this.floats.length > 24) this.floats.shift();
  };

  /** 월드 좌표(디자인 기준 390폭)로 변환 */
  Scene.prototype.toWorld = function (clientX, clientY, rect) {
    return {
      x: (clientX - rect.left) / (rect.width / 390),
      y: (clientY - rect.top) / (rect.height / this.dh)
    };
  };

  /* ------------------------------ 탭 판정 ------------------------------ */
  Scene.prototype.tapAt = function (x, y) {
    // 이벤트 캐릭터 우선
    for (var i = this.events.length - 1; i >= 0; i--) {
      var ev = this.events[i];
      if (ev.done) continue;
      var dx = x - ev.x, dy = y - ev.y;
      if (dx * dx + dy * dy < 42 * 42) {
        if (this.opts.onTap) this.opts.onTap({ type: 'event', kind: ev.kind, id: ev.id, x: ev.x, y: ev.y });
        return;
      }
    }
    // 손님
    for (var j = 0; j < this.customers.length; j++) {
      var cu = this.customers[j];
      if (cu.state !== 'wait') continue;
      if (Math.abs(x - cu.x) < 24 && y > this.B - 70 && y < this.B + 14) {
        if (this.opts.onTap) this.opts.onTap({ type: 'customer', id: cu.id, x: cu.x, y: cu.y - 30 });
        return;
      }
    }
    if (this.opts.onTap) this.opts.onTap({ type: 'scene', x: x, y: y });
  };

  Scene.prototype.serveCustomer = function (id) {
    for (var i = 0; i < this.customers.length; i++) {
      if (this.customers[i].id !== id) continue;
      var c = this.customers[i];
      c.state = 'leave';
      c.joy = 1;
      c.leaveDir = c.dir;
      this.hearts(c.x, c.y - 42);
      break;
    }
  };

  /* ------------------------------ 이벤트 ------------------------------ */
  Scene.prototype.addEvent = function (kind, life) {
    var id = 'ev' + Date.now() + Math.floor(Math.random() * 999);
    var x = kind === 'karen' ? rnd(250, 320) : rnd(100, 290);
    var ey = kind === 'karen' ? this.B - 26 : this.B - 66;
    var ev = { id: id, kind: kind, x: x, y: ey, born: this.time, life: life || 8, hits: 0, need: kind === 'karen' ? 5 : 1, done: false };
    this.events.push(ev);
    // 최대 2개
    if (this.events.length > 2) this.events.shift();
    return ev;
  };

  Scene.prototype.removeEvent = function (id, ok) {
    for (var i = 0; i < this.events.length; i++) {
      if (this.events[i].id !== id) continue;
      var ev = this.events[i];
      ev.done = true;
      if (ok) {
        if (ev.kind === 'bag') this.stars3(ev.x, ev.y, 14, '#FFE07A');
        else this.stars3(ev.x, ev.y, 10, '#FFD45E');
      }
      this.events.splice(i, 1);
      return;
    }
  };

  Scene.prototype.hitEvent = function (id) {
    for (var i = 0; i < this.events.length; i++) {
      var ev = this.events[i];
      if (ev.id !== id) continue;
      ev.hits++;
      ev.shake = .3;
      this.nudge(.18);
      return ev.hits >= ev.need;
    }
    return false;
  };

  /* ------------------------------ 업데이트 ------------------------------ */
  Scene.prototype.update = function (dt) {
    this.time += dt;
    this.stageT += dt;
    if (this.revealT > 0) this.revealT = Math.max(0, this.revealT - dt);
    this.shake = Math.max(0, this.shake - dt * 2.4);
    this.flash = Math.max(0, this.flash - dt * 1.9);

    // 손님 스폰
    this.nextCustomer -= dt;
    var want = this.stage >= 4 ? 3 : 2;
    var waiting = 0;
    for (var q = 0; q < this.customers.length; q++) if (this.customers[q].state === 'wait') waiting++;
    if (this.nextCustomer <= 0 && this.customers.length < want + 1 && waiting < want) {
      this.spawnCustomer();
      this.nextCustomer = rnd(2.2, 4.6) / (this.stage >= 3 ? 1.25 : 1);
    }

    // 손님 이동
    for (var i = this.customers.length - 1; i >= 0; i--) {
      var c = this.customers[i];
      c.anim = (c.anim || 0) + dt;
      if (c.state === 'walk') {
        var dir = Math.sign(c.target - c.x) || 1;
        c.dir = dir;
        c.x += dir * 52 * dt;
        if (Math.abs(c.target - c.x) < 2.5) { c.x = c.target; c.state = 'wait'; c.wait = 0; }
      } else if (c.state === 'wait') {
        c.wait += dt;
        if (c.wait > 16) { c.state = 'leave'; c.sad = true; c.leaveDir = -c.dir; }
      } else if (c.state === 'leave') {
        c.x += (c.leaveDir || 1) * 62 * dt;
        c.alpha = Math.max(0, (c.alpha == null ? 1 : c.alpha) - dt * .0);
        if (c.x < -40 || c.x > 430) this.customers.splice(i, 1);
      }
    }

    // 이벤트 수명
    for (var e = this.events.length - 1; e >= 0; e--) {
      var ev = this.events[e];
      ev.shake = Math.max(0, (ev.shake || 0) - dt * 3);
      if (this.time - ev.born > ev.life) this.events.splice(e, 1);
    }

    // 파티클
    for (var p = this.particles.length - 1; p >= 0; p--) {
      var o = this.particles[p];
      o.life += dt;
      if (o.life >= o.max) { this.particles.splice(p, 1); continue; }
      o.vy += o.g * dt;
      o.x += o.vx * dt;
      o.y += o.vy * dt;
      o.rot += o.vr * dt;
    }
    // 플로팅 텍스트
    for (var f = this.floats.length - 1; f >= 0; f--) {
      var fl = this.floats[f];
      fl.life += dt;
      fl.y -= (52 - fl.life * 26) * dt;
      if (fl.life >= fl.max) this.floats.splice(f, 1);
    }

    // 구름
    for (var cl = 0; cl < this.clouds.length; cl++) {
      var cc = this.clouds[cl];
      cc.x += cc.v * dt;
      if (cc.x > 470) cc.x = -100;
    }

    // 100층 빌딩 불꽃
    if (this.stage === 6) {
      this.nextFirework -= dt;
      if (this.nextFirework <= 0) {
        this.nextFirework = rnd(3.5, 7);
        this.stars3(rnd(60, 330), rnd(40, 160), 16, pick(['#FFE07A', '#FF9F6A', '#8FE8FF', '#FFB4D8']));
      }
    }
  };

  Scene.prototype.spawnCustomer = function () {
    var dir = Math.random() < .5 ? -1 : 1;
    var slot = (Math.random() * 3) | 0;
    var xs = [268, 224, 180];
    var target = xs[slot] + rnd(-8, 8);
    var body = pick(CUSTOMER_BODIES);
    this.customers.push({
      id: 'c' + (this._cid = (this._cid || 0) + 1),
      x: dir < 0 ? -26 : 416, y: this.B + 10, target: target, dir: dir,
      state: 'walk', wait: 0, anim: rnd(0, 2), body: body,
      order: pick(ORDER_ICONS), scale: rnd(.88, 1.06), alpha: 1
    });
  };

  /* ------------------------------ 그리기 ------------------------------ */
  Scene.prototype.draw = function () {
    var c = this.ctx;
    c.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    c.clearRect(0, 0, this.w, this.h);
    c.save();
    c.scale(this.sx, this.sx);

    var sh = this.shake;
    if (sh > 0.02) c.translate(rnd(-1, 1) * sh * 4, rnd(-1, 1) * sh * 4);

    var pal = SKY[this.stage - 1];
    this.drawSky(c, pal);
    this.drawBackdrop(c, pal);
    this.drawGround(c);
    this.drawProps(c);

    // 가게 (단계별)
    c.save();
    if (this.revealT > 0) {
      var k = this.revealT / 1.35;
      c.globalAlpha = 1;
      c.translate(0, Math.sin(k * Math.PI) * -8);
    }
    var zoom = [1.42, 1.26, 1.18, 1.24, 1.18, 1.05][this.stage - 1];
    c.translate(195, this.B);
    c.scale(zoom, zoom);
    c.translate(-195, -this.B);
    this['drawStage' + this.stage](c, pal);
    c.restore();

    // 손님 (가게 앞)
    for (var i = 0; i < this.customers.length; i++) this.drawCustomer(c, this.customers[i]);

    // 알바 (앞줄)
    this.drawEmployees(c);

    // 이벤트 캐릭터
    for (var e = 0; e < this.events.length; e++) this.drawEvent(c, this.events[e]);

    // 파티클/텍스트
    this.drawParticles(c);
    this.drawFloats(c);

    // 피버 비네트
    if (this.feverOn) {
      var pulse = .5 + .5 * Math.sin(this.time * 7);
      c.save();
      var g = rg(c, 195, this.dh * .55, 80, 195, this.dh * .55, 300,
        [[0, 'rgba(255,140,40,0)'], [.62, 'rgba(255,120,40,0)'], [1, 'rgba(255,96,24,' + (0.16 + pulse * .12) + ')']]);
      c.fillStyle = g;
      c.fillRect(0, 0, 390, this.dh);
      c.restore();
    }

    if (this.flash > 0.01) {
      c.save();
      c.globalAlpha = this.flash * .7;
      c.fillStyle = '#FFF3D0';
      c.fillRect(0, 0, 390, this.dh);
      c.restore();
    }

    c.restore();
  };

  Scene.prototype.drawSky = function (c, pal) {
    var dh = this.dh;
    var g = lg(c, 0, 0, 0, this.B + 20, [[0, pal.top], [.58, pal.mid], [1, pal.bot]]);
    c.fillStyle = g;
    c.fillRect(0, 0, 390, dh);

    // 해/달
    var sx = pal.sunX, sy = this.B + pal.sunY;
    var glow = rg(c, sx, sy, pal.sunR * .4, sx, sy, pal.sunR * 3.6,
      [[0, 'rgba(255,240,200,' + (pal.night ? .35 : .5) + ')'], [1, 'rgba(255,240,200,0)']]);
    c.fillStyle = glow;
    c.beginPath(); c.arc(sx, sy, pal.sunR * 3.6, 0, TAU); c.fill();
    c.fillStyle = pal.sun;
    c.beginPath(); c.arc(sx, sy, pal.sunR, 0, TAU); c.fill();
    if (this.stage === 6) {
      // 금빛 후광
      var gg = rg(c, 195, this.B - 130, 20, 195, this.B - 130, 250,
        [[0, 'rgba(255,206,90,.34)'], [.55, 'rgba(255,180,70,.12)'], [1, 'rgba(255,180,70,0)']]);
      c.fillStyle = gg;
      c.fillRect(0, 0, 390, this.dh);
    }

    // 별
    if (pal.stars) {
      c.save();
      for (var i = 0; i < pal.stars; i++) {
        var s = this.stars[i % this.stars.length];
        var a = .35 + .45 * Math.abs(Math.sin(this.time * s.s + s.p));
        c.globalAlpha = a;
        c.fillStyle = '#FFF8E0';
        c.beginPath(); c.arc(s.x * 390, s.y * (this.B - 40), s.r, 0, TAU); c.fill();
      }
      c.restore();
    }

    // 구름
    for (var k = 0; k < this.clouds.length; k++) {
      var cl = this.clouds[k];
      this.drawCloud(c, cl.x, cl.y, cl.s, pal.cloud, pal.night ? .28 : .55);
    }
  };

  Scene.prototype.drawCloud = function (c, x, y, s, color, alpha) {
    c.save();
    c.globalAlpha = alpha;
    c.fillStyle = color;
    c.beginPath();
    c.arc(x, y, 15 * s, 0, TAU);
    c.arc(x + 17 * s, y - 8 * s, 19 * s, 0, TAU);
    c.arc(x + 40 * s, y - 2 * s, 15 * s, 0, TAU);
    c.arc(x + 22 * s, y + 7 * s, 17 * s, 0, TAU);
    c.fill();
    c.restore();
  };

  Scene.prototype.drawBackdrop = function (c, pal) {
    // 먼 스카이라인
    var B = this.B;
    var seed = this.stage;
    c.save();
    c.globalAlpha = this.stage >= 4 ? .55 : .38;
    c.fillStyle = pal.night ? '#1A1730' : (this.stage === 6 ? '#3A2A46' : '#7E7FA6');
    var heights = [46, 70, 34, 88, 52, 64, 40, 76, 46, 58, 30, 68];
    var x = -14;
    for (var i = 0; i < heights.length; i++) {
      var hh = heights[(i + seed) % heights.length] * (this.stage >= 5 ? 1.35 : 1);
      var ww = 30 + (i % 3) * 9;
      c.fillRect(x, B - hh, ww, hh + 2);
      x += ww + 4;
    }
    // 창문 점
    c.globalAlpha = this.stage >= 2 ? .5 : .3;
    c.fillStyle = pal.night ? '#FFD98A' : '#DDEBFF';
    for (var j = 0; j < 70; j++) {
      var wx = (j * 53 + seed * 31) % 380;
      var wy = B - 12 - ((j * 37) % (this.stage >= 5 ? 110 : 76));
      if (h2(j + seed) > .45) c.fillRect(wx, wy, 2.4, 2.6);
    }
    c.restore();
    this.drawMidCity(c, pal);
  };

  /* 가게 뒤 중간 거리 — 스카이라인을 채워 하늘이 비지 않게 */
  Scene.prototype.drawMidCity = function (c, pal) {
    var B = this.B, st = this.stage;
    var night = pal.night;
    var col = night ? '#241F3C' : (st === 6 ? '#4A3450' : (st === 4 ? '#6F5572' : '#8C86A8'));
    var win = night ? 'rgba(255,214,140,.55)' : 'rgba(240,248,255,.5)';
    var blocks = [
      [-18, 96, 62], [44, 74, 56], [104, 128, 44], [156, 88, 54],
      [238, 110, 48], [292, 84, 60], [348, 132, 46]
    ];
    c.save();
    c.globalAlpha = .9;
    for (var i = 0; i < blocks.length; i++) {
      var bx = blocks[i][0], bh = blocks[i][1] * (st >= 5 ? 1.25 : 1), bw = blocks[i][2];
      c.fillStyle = col;
      c.fillRect(bx, B - bh, bw, bh);
      // 옥상 물탱크
      c.fillRect(bx + bw * .55, B - bh - 7, 9, 7);
      // 창문
      c.fillStyle = win;
      for (var wy = B - bh + 8; wy < B - 8; wy += 11) {
        for (var wx = bx + 6; wx < bx + bw - 6; wx += 11) {
          if (h2(wx * 3 + wy) > .52) c.fillRect(wx, wy, 4, 5);
        }
      }
    }
    c.restore();
  };

  /* 앞쪽 소품 */
  Scene.prototype.drawProps = function (c) {
    var B = this.B, t = this.time, st = this.stage;
    if (st === 1 || st === 3) {
      // 가로등
      c.save();
      var lx = st === 1 ? 348 : 40;
      c.strokeStyle = '#3B3550'; c.lineWidth = 2.6;
      c.beginPath(); c.moveTo(lx, B + 10); c.lineTo(lx, B - 132); c.quadraticCurveTo(lx, B - 142, lx - 12, B - 142); c.stroke();
      c.fillStyle = 'rgba(255,214,120,.22)';
      c.beginPath(); c.arc(lx - 15, B - 141, 11, 0, TAU); c.fill();
      c.fillStyle = '#FFE3A6';
      c.beginPath(); c.arc(lx - 15, B - 141, 3, 0, TAU); c.fill();
      c.fillStyle = '#4A4560';
      rr(c, lx - 4, B + 4, 8, 8, 2); c.fill();
      c.restore();
    }
    if (st === 1) {
      // 전깃줄
      c.save();
      c.strokeStyle = 'rgba(40,32,50,.45)'; c.lineWidth = .9;
      c.beginPath(); c.moveTo(-10, B - 196); c.quadraticCurveTo(120, B - 186, 210, B - 196); c.quadraticCurveTo(300, B - 206, 400, B - 194); c.stroke();
      c.beginPath(); c.moveTo(-10, B - 206); c.quadraticCurveTo(140, B - 196, 260, B - 206); c.quadraticCurveTo(330, B - 212, 400, B - 204); c.stroke();
      c.restore();
      // 나무 상자
      [24, 44].forEach(function (bx, i) {
        c.save(); c.translate(bx, B + 6 + i * 2);
        c.fillStyle = '#8A5A30'; rr(c, -10, -16, 20, 16, 2); c.fill();
        c.strokeStyle = 'rgba(60,34,12,.4)'; c.lineWidth = .8;
        c.beginPath(); c.moveTo(-10, -8); c.lineTo(10, -8); c.moveTo(-10, -2); c.lineTo(10, -2); c.stroke();
        c.restore();
      });
    }
    if (st === 2) {
      // 소주 상자 + 가스통
      c.save(); c.translate(46, B + 4);
      c.fillStyle = '#2F6B55'; rr(c, -12, -18, 24, 18, 2); c.fill();
      c.fillStyle = '#E9F6EF'; c.fillRect(-8, -14, 16, 4);
      c.restore();
      c.save(); c.translate(78, B + 2);
      c.fillStyle = '#9AA3B5'; rr(c, -7, -24, 14, 24, 5); c.fill();
      c.fillStyle = '#6E778C'; rr(c, -4, -28, 8, 5, 2); c.fill();
      c.restore();
    }
    if (st === 3) {
      // 자전거
      c.save(); c.translate(348, B + 2);
      c.strokeStyle = '#2E3A4A'; c.lineWidth = 2;
      c.beginPath(); c.arc(-10, -8, 8, 0, TAU); c.stroke();
      c.beginPath(); c.arc(10, -8, 8, 0, TAU); c.stroke();
      c.beginPath(); c.moveTo(-10, -8); c.lineTo(-2, -22); c.lineTo(10, -8); c.lineTo(-2, -8); c.closePath(); c.stroke();
      c.beginPath(); c.moveTo(-2, -22); c.lineTo(4, -24); c.stroke();
      c.fillStyle = '#C4473A'; rr(c, -14, -26, 10, 5, 2); c.fill();
      c.restore();
    }
    if (st === 5) {
      c.save();
      for (var i = 0; i < 3; i++) {
        c.fillStyle = '#8E97A8';
        rr(c, 30 + i * 300, B + 2, 7, 12, 2); c.fill();
      }
      c.restore();
    }
  };

  Scene.prototype.drawGround = function (c) {
    var B = this.B, dh = this.dh;
    // 인도
    c.fillStyle = lg(c, 0, B, 0, dh, [[0, '#4A4560'], [1, '#2B283C']]);
    c.fillRect(0, B, 390, dh - B);
    // 인도 타일
    c.save();
    c.strokeStyle = 'rgba(255,255,255,.07)';
    c.lineWidth = 1;
    for (var i = 0; i < 8; i++) {
      var x = i * 55 - 20;
      c.beginPath(); c.moveTo(x, B); c.lineTo(x - 10, dh); c.stroke();
    }
    c.strokeStyle = 'rgba(0,0,0,.18)';
    c.beginPath(); c.moveTo(0, B + 1.5); c.lineTo(390, B + 1.5); c.stroke();
    c.restore();
    // 노면
    c.fillStyle = '#1B1929';
    c.fillRect(0, dh - 11, 390, 11);
    c.fillStyle = 'rgba(255,255,255,.16)';
    for (var d = 0; d < 7; d++) c.fillRect(d * 62 + 8, dh - 6, 26, 2.4);
  };

  /* =============================== 1단계: 리어카 =============================== */
  Scene.prototype.drawStage1 = function (c) {
    var B = this.B;
    var t = this.time;
    this.shadow(c, 196, B + 1, 78, 8);

    // 우산
    var ux = 262, uy = B - 128;
    c.strokeStyle = '#6B4A32'; c.lineWidth = 3;
    c.beginPath(); c.moveTo(ux, B - 56); c.lineTo(ux, uy + 8); c.stroke();
    for (var i = 0; i < 5; i++) {
      var a0 = Math.PI + (i / 5) * Math.PI, a1 = Math.PI + ((i + 1) / 5) * Math.PI;
      c.beginPath();
      c.moveTo(ux, uy);
      c.arc(ux - 4, uy + 2, 40, a0, a1);
      c.closePath();
      c.fillStyle = i % 2 ? '#FFF3DC' : '#E9553F';
      c.fill();
      c.strokeStyle = 'rgba(120,50,30,.25)'; c.lineWidth = .8; c.stroke();
    }
    c.fillStyle = '#C8452F';
    c.beginPath(); c.arc(ux - 4, uy - 39, 3.4, 0, TAU); c.fill();

    // 카트 본체
    c.fillStyle = lg(c, 0, B - 60, 0, B - 10, [[0, '#C48449'], [.5, '#A9662F'], [1, '#82491F']]);
    rr(c, 140, B - 58, 114, 44, 5); c.fill();
    // 나무 결
    c.strokeStyle = 'rgba(70,38,12,.28)'; c.lineWidth = 1;
    for (var w = 0; w < 4; w++) {
      c.beginPath(); c.moveTo(143, B - 48 + w * 10); c.lineTo(251, B - 48 + w * 10); c.stroke();
    }
    c.strokeStyle = '#5E3413'; c.lineWidth = 2;
    rr(c, 140, B - 58, 114, 44, 5); c.stroke();

    // 바퀴
    [158, 236].forEach(function (wx) {
      c.fillStyle = '#2C2431';
      c.beginPath(); c.arc(wx, B - 12, 10.5, 0, TAU); c.fill();
      c.fillStyle = '#8D95A8';
      c.beginPath(); c.arc(wx, B - 12, 5.2, 0, TAU); c.fill();
      c.strokeStyle = '#5B6070'; c.lineWidth = 1.2;
      for (var k = 0; k < 4; k++) {
        var a = k * Math.PI / 2 + t * .6;
        c.beginPath(); c.moveTo(wx, B - 12); c.lineTo(wx + Math.cos(a) * 4.6, B - 12 + Math.sin(a) * 4.6); c.stroke();
      }
    });

    // 상판
    c.fillStyle = '#D9DEE9';
    rr(c, 133, B - 63, 128, 6, 2.5); c.fill();
    c.fillStyle = '#9AA3B5';
    c.fillRect(133, B - 58, 128, 2);

    // 유리 진열장
    c.fillStyle = 'rgba(190,235,250,.28)';
    rr(c, 148, B - 98, 84, 36, 4); c.fill();
    c.strokeStyle = 'rgba(225,245,255,.75)'; c.lineWidth = 1.4;
    rr(c, 148, B - 98, 84, 36, 4); c.stroke();
    c.fillStyle = 'rgba(255,255,255,.35)';
    c.fillRect(152, B - 96, 4, 30);
    // 붕어빵
    for (var f = 0; f < 4; f++) {
      this.fishBread(c, 160 + f * 19, B - 80, .82);
    }
    // 지붕 손잡이
    c.strokeStyle = '#C7CEDA'; c.lineWidth = 2.2;
    c.beginPath(); c.moveTo(152, B - 98); c.lineTo(152, B - 106); c.lineTo(228, B - 106); c.lineTo(228, B - 98); c.stroke();

    // 간판
    c.fillStyle = '#FFF4DC';
    rr(c, 150, B - 51, 92, 17, 3); c.fill();
    c.strokeStyle = '#8C5B2A'; c.lineWidth = 1.1;
    rr(c, 150, B - 51, 92, 17, 3); c.stroke();
    c.fillStyle = '#A33A20';
    c.font = '11px ' + FONT;
    c.textAlign = 'center'; c.textBaseline = 'middle';
    c.fillText('1평 붕어빵', 196, B - 42.5);

    // 가격 팻말
    c.fillStyle = '#2C3444';
    rr(c, 108, B - 47, 28, 30, 2); c.fill();
    c.fillStyle = '#FFE9A8';
    c.font = '8px ' + FONT;
    c.fillText('2개', 122, B - 38);
    c.fillText('500', 122, B - 29);
    c.fillText('원', 122, B - 21);
    c.strokeStyle = '#8C6A3E'; c.lineWidth = 1.6;
    c.beginPath(); c.moveTo(120, B - 17); c.lineTo(118, B - 6); c.stroke();

    // 김
    this.steam(c, 178, B - 96, t, .8);
    this.steam(c, 204, B - 96, t + 1.2, .65);

    // 전구줄
    this.bulbs(c, 236, B - 112, 262, B - 126, 5, t);
  };

  Scene.prototype.fishBread = function (c, x, y, s) {
    c.save();
    c.translate(x, y); c.scale(s, s);
    c.fillStyle = '#E7A64D';
    c.beginPath();
    c.ellipse(0, 0, 7.5, 4.2, 0, 0, TAU);
    c.fill();
    c.beginPath();
    c.moveTo(6.4, 0); c.lineTo(10, -3.4); c.lineTo(9.4, 0); c.lineTo(10, 3.4);
    c.closePath(); c.fill();
    c.fillStyle = 'rgba(255,235,180,.55)';
    c.beginPath(); c.ellipse(-1.6, -1.2, 4.2, 1.6, -.3, 0, TAU); c.fill();
    c.strokeStyle = 'rgba(150,88,25,.5)'; c.lineWidth = .7;
    c.beginPath(); c.moveTo(-3, 1.4); c.lineTo(2, 1.4); c.stroke();
    c.restore();
  };

  Scene.prototype.steam = function (c, x, y, t, s) {
    c.save();
    c.strokeStyle = 'rgba(255,255,255,.42)';
    c.lineWidth = 2.2 * (s || 1);
    c.lineCap = 'round';
    for (var i = 0; i < 3; i++) {
      var ph = (t * .55 + i * .33) % 1;
      var yy = y - ph * 34 * (s || 1);
      c.globalAlpha = Math.sin(ph * Math.PI) * .55;
      c.beginPath();
      c.moveTo(x + i * 5 - 5, yy);
      c.bezierCurveTo(x + i * 5 - 9, yy - 5, x + i * 5 - 1, yy - 8, x + i * 5 - 4, yy - 13);
      c.stroke();
    }
    c.restore();
  };

  Scene.prototype.bulbs = function (c, x0, y0, x1, y1, n, t) {
    c.save();
    c.strokeStyle = 'rgba(60,45,30,.55)'; c.lineWidth = .9;
    c.beginPath();
    c.moveTo(x0, y0);
    c.quadraticCurveTo((x0 + x1) / 2, Math.max(y0, y1) + 9, x1, y1);
    c.stroke();
    for (var i = 1; i < n; i++) {
      var k = i / n;
      var bx = x0 + (x1 - x0) * k;
      var by = y0 + (y1 - y0) * k + Math.sin(k * Math.PI) * 7;
      var glow = .55 + .45 * Math.sin(t * 3 + i);
      c.fillStyle = 'rgba(255,214,120,' + (.75 * glow) + ')';
      c.beginPath(); c.arc(bx, by, 5.4, 0, TAU); c.fill();
      c.fillStyle = '#FFE9A8';
      c.beginPath(); c.arc(bx, by, 2.1, 0, TAU); c.fill();
    }
    c.restore();
  };

  /* =============================== 2단계: 포장마차 =============================== */
  Scene.prototype.drawStage2 = function (c) {
    var B = this.B, t = this.time;
    // 가로등
    c.strokeStyle = '#3B3550'; c.lineWidth = 3;
    c.beginPath(); c.moveTo(340, B); c.lineTo(340, B - 118); c.lineTo(326, B - 124); c.stroke();
    c.fillStyle = 'rgba(255,214,120,.28)';
    c.beginPath(); c.arc(324, B - 122, 12, 0, TAU); c.fill();
    c.fillStyle = '#FFE0A0';
    c.beginPath(); c.arc(324, B - 122, 3.4, 0, TAU); c.fill();

    // 배경 골목 (벽)
    c.fillStyle = 'rgba(255,214,140,.06)';
    c.fillRect(20, B - 108, 70, 108);

    this.shadow(c, 196, B + 1, 118, 10);

    // 천막
    var tw = 214, tx = 196 - tw / 2, ty = B - 120;
    c.fillStyle = lg(c, 0, ty, 0, ty + 55, [[0, '#F0B04A'], [1, '#D8702F']]);
    c.beginPath();
    c.moveTo(tx + 10, ty); c.lineTo(tx + tw - 10, ty);
    c.lineTo(tx + tw, ty + 26); c.lineTo(tx, ty + 26);
    c.closePath(); c.fill();
    // 줄무늬
    c.save();
    c.beginPath(); c.moveTo(tx + 10, ty); c.lineTo(tx + tw - 10, ty); c.lineTo(tx + tw, ty + 26); c.lineTo(tx, ty + 26); c.closePath();
    c.clip();
    c.fillStyle = 'rgba(255,244,220,.55)';
    for (var i = 0; i < 6; i++) {
      c.beginPath();
      var bx = tx + i * 40;
      c.moveTo(bx, ty); c.lineTo(bx + 18, ty); c.lineTo(bx + 12, ty + 26); c.lineTo(bx - 6, ty + 26);
      c.closePath(); c.fill();
    }
    c.restore();
    // 천막 물결 끝단
    c.fillStyle = '#D8702F';
    for (var s = 0; s < 11; s++) {
      var cx = tx + 8 + s * 18.5;
      c.beginPath(); c.arc(cx + 8, ty + 26, 8.4, 0, Math.PI); c.fill();
    }
    // 간판
    c.fillStyle = '#2B2036';
    rr(c, 118, ty - 25, 156, 25, 5); c.fill();
    c.strokeStyle = '#FFC94A'; c.lineWidth = 1.2;
    rr(c, 118, ty - 25, 156, 25, 5); c.stroke();
    c.fillStyle = '#FFDE8C';
    c.font = '15px ' + FONT;
    c.textAlign = 'center'; c.textBaseline = 'middle';
    c.fillText('밤거리 포차', 196, ty - 12);
    // 지붕 위 종
    c.fillStyle = '#FFC94A';
    c.beginPath(); c.arc(196, ty - 28, 3, 0, TAU); c.fill();

    // 기둥
    c.fillStyle = '#5B4030';
    c.fillRect(92, ty + 24, 5, B - ty - 24);
    c.fillRect(295, ty + 24, 5, B - ty - 24);

    // 내부 따뜻한 빛
    c.fillStyle = lg(c, 0, ty + 28, 0, B - 6, [[0, 'rgba(255,196,110,.34)'], [1, 'rgba(255,150,70,.07)']]);
    c.fillRect(96, ty + 26, 200, B - ty - 32);

    // 카운터
    c.fillStyle = '#7A4A28';
    rr(c, 104, B - 54, 186, 44, 3); c.fill();
    c.fillStyle = '#C08A4C';
    rr(c, 100, B - 58, 194, 8, 2); c.fill();
    c.fillStyle = 'rgba(255,220,160,.2)';
    c.fillRect(106, B - 50, 182, 3);

    // 솥 + 김
    c.fillStyle = '#3A3B46';
    c.beginPath(); c.ellipse(140, B - 58, 15, 6, 0, 0, TAU); c.fill();
    c.fillStyle = '#555867';
    c.beginPath(); c.ellipse(140, B - 62, 15, 5.4, 0, 0, TAU); c.fill();
    c.fillStyle = '#E8B25A';
    c.beginPath(); c.ellipse(140, B - 61, 11, 3.6, 0, 0, TAU); c.fill();
    this.steam(c, 140, B - 66, t, .9);
    this.steam(c, 214, B - 62, t + 1.6, .7);

    // 어묵꼬치 국물
    c.fillStyle = '#4A4C5A';
    rr(c, 196, B - 70, 44, 14, 3); c.fill();
    c.fillStyle = '#D9C08A';
    for (var k = 0; k < 3; k++) {
      c.fillRect(204 + k * 12, B - 82, 2, 13);
      c.beginPath(); c.ellipse(205 + k * 12, B - 80, 4, 5, 0, 0, TAU); c.fill();
    }

    // 메뉴판
    c.fillStyle = '#1F1B2B';
    rr(c, 246, B - 100, 38, 44, 3); c.fill();
    c.strokeStyle = 'rgba(255,220,150,.45)'; c.lineWidth = .8;
    rr(c, 246, B - 100, 38, 44, 3); c.stroke();
    c.fillStyle = '#FFD98A';
    c.font = '7px ' + FONT;
    c.textAlign = 'center';
    c.fillText('오뎅 2,000', 265, B - 86);
    c.fillText('떡볶이 3,000', 265, B - 74);
    c.fillText('소주 4,000', 265, B - 62);

    // 스툴
    [[128, 1], [168, .95], [208, 1.05]].forEach(function (st) {
      var x = st[0], sc = st[1];
      c.save(); c.translate(x, B - 12); c.scale(sc, sc);
      c.fillStyle = '#8E3B2E';
      rr(c, -10, -9, 20, 8, 3); c.fill();
      c.fillStyle = '#4B3A35';
      c.fillRect(-8, 0, 2.4, 12); c.fillRect(5.6, 0, 2.4, 12);
      c.restore();
    });

    // 홍등
    this.lantern(c, 78, B - 102, t);
    this.lantern(c, 314, B - 96, t + 1.4, .85);

    // 전구줄
    this.bulbs(c, 74, B - 108, 196, B - 118, 7, t);
    this.bulbs(c, 196, B - 118, 318, B - 106, 7, t + .5);
  };

  Scene.prototype.lantern = function (c, x, y, t, s) {
    s = s || 1;
    c.save();
    c.translate(x, y + Math.sin(t * 1.4 + x) * 1.6);
    c.strokeStyle = '#4A3020'; c.lineWidth = 1;
    c.beginPath(); c.moveTo(0, -22 * s); c.lineTo(0, -10 * s); c.stroke();
    c.fillStyle = 'rgba(255,120,70,.25)';
    c.beginPath(); c.ellipse(0, 0, 16 * s, 14 * s, 0, 0, TAU); c.fill();
    c.fillStyle = '#E4573F';
    c.beginPath(); c.ellipse(0, 0, 11 * s, 13 * s, 0, 0, TAU); c.fill();
    c.fillStyle = '#C23E2D';
    c.fillRect(-11 * s, -1.6 * s, 22 * s, 3.2 * s);
    c.fillStyle = '#FFC94A';
    c.fillRect(-5 * s, -15 * s, 10 * s, 3);
    c.fillRect(-5 * s, 12 * s, 10 * s, 3);
    c.restore();
  };

  /* =============================== 3단계: 동네 맛집 =============================== */
  Scene.prototype.drawStage3 = function (c) {
    var B = this.B, t = this.time;
    var x0 = 64, x1 = 322, w = x1 - x0;
    this.shadow(c, 196, B + 1, 136, 10);

    // 2층 건물
    c.fillStyle = lg(c, 0, B - 158, 0, B - 74, [[0, '#F2E2C6'], [1, '#E4CDA8']]);
    c.fillRect(x0, B - 158, w, 84);
    // 옥상 난간
    c.fillStyle = '#C9AE86';
    c.fillRect(x0 - 4, B - 162, w + 8, 6);
    for (var r = 0; r < 12; r++) c.fillRect(x0 + 2 + r * 22, B - 172, 3, 10);
    c.fillRect(x0 - 2, B - 175, w + 4, 3);
    // 물탱크
    c.fillStyle = '#9AA6B4';
    rr(c, 278, B - 196, 26, 22, 4); c.fill();
    c.fillStyle = '#7C879A';
    c.fillRect(284, B - 176, 3, 5); c.fillRect(296, B - 176, 3, 5);

    // 1층 벽돌
    c.fillStyle = lg(c, 0, B - 74, 0, B, [[0, '#A6573E'], [1, '#8A4530']]);
    c.fillRect(x0, B - 74, w, 74);
    c.save();
    c.strokeStyle = 'rgba(60,25,15,.18)'; c.lineWidth = .8;
    for (var by = 0; by < 7; by++) {
      var yy = B - 68 + by * 10;
      c.beginPath(); c.moveTo(x0, yy); c.lineTo(x1, yy); c.stroke();
      for (var bx = 0; bx < 15; bx++) {
        var xx = x0 + ((bx + (by % 2) * .5) * 17.2);
        c.beginPath(); c.moveTo(xx, yy); c.lineTo(xx, yy + 10); c.stroke();
      }
    }
    c.restore();

    // 2층 창문 2개
    [96, 214].forEach(function (wx) {
      c.fillStyle = '#3A4A5A';
      rr(c, wx, B - 150, 42, 32, 3); c.fill();
      c.fillStyle = lg(c, 0, B - 138, 0, B - 104, [[0, '#9ED3E8'], [1, '#D6EEF5']]);
      rr(c, wx + 3, B - 147, 36, 26, 2); c.fill();
      c.strokeStyle = '#F2E2C6'; c.lineWidth = 2;
      c.beginPath(); c.moveTo(wx + 21, B - 147); c.lineTo(wx + 21, B - 121); c.stroke();
      c.fillStyle = 'rgba(255,255,255,.5)';
      c.beginPath();
      c.moveTo(wx + 6, B - 122); c.lineTo(wx + 16, B - 146); c.lineTo(wx + 22, B - 146); c.lineTo(wx + 12, B - 122);
      c.closePath(); c.fill();
      // 화분
      c.fillStyle = '#B4553C';
      rr(c, wx + 8, B - 118, 26, 6, 2); c.fill();
      c.fillStyle = '#5FA05C';
      c.beginPath(); c.arc(wx + 15, B - 121, 5, 0, TAU); c.arc(wx + 23, B - 123, 6, 0, TAU); c.arc(wx + 31, B - 120, 4.6, 0, TAU); c.fill();
    });

    // 차양 (어닝)
    c.save();
    var ax0 = x0 + 6, ax1 = x0 + 128, ay = B - 92;
    c.beginPath(); c.moveTo(ax0, ay - 8); c.lineTo(ax1, ay - 8); c.lineTo(ax1 + 8, ay + 12); c.lineTo(ax0 + 4, ay + 12); c.closePath();
    c.fillStyle = '#C4473A'; c.fill();
    c.clip();
    for (var st = 0; st < 7; st++) {
      c.fillStyle = st % 2 ? '#FFF0D8' : '#C4473A';
      c.fillRect(ax0 + st * 20 - 4, ay - 10, 20, 26);
    }
    c.restore();
    // 차양 물결
    for (var aw = 0; aw < 6; aw++) {
      c.fillStyle = aw % 2 ? '#FFF0D8' : '#C4473A';
      c.beginPath(); c.arc(ax0 + 14 + aw * 20, ay + 12, 10, 0, Math.PI); c.fill();
    }

    // 큰 창
    c.fillStyle = '#2E2A33';
    rr(c, 74, B - 78, 120, 66, 4); c.fill();
    c.fillStyle = lg(c, 0, B - 74, 0, B - 14, [[0, '#FFD98A'], [1, '#E8983F']]);
    rr(c, 78, B - 74, 112, 58, 3); c.fill();
    // 창 안 손님 실루엣
    c.fillStyle = 'rgba(90,45,20,.55)';
    for (var gx = 0; gx < 3; gx++) {
      var gxx = 96 + gx * 32;
      c.beginPath(); c.arc(gxx, B - 46, 5.4, 0, TAU); c.fill();
      c.beginPath(); c.ellipse(gxx, B - 33, 10, 7, 0, 0, TAU); c.fill();
    }
    c.fillStyle = 'rgba(255,255,255,.35)';
    c.beginPath();
    c.moveTo(90, B - 18); c.lineTo(118, B - 72); c.lineTo(130, B - 72); c.lineTo(102, B - 18);
    c.closePath(); c.fill();
    c.strokeStyle = '#5A3520'; c.lineWidth = 2.4;
    rr(c, 74, B - 78, 120, 66, 4); c.stroke();
    c.beginPath(); c.moveTo(134, B - 78); c.lineTo(134, B - 12); c.stroke();

    // 출입문
    c.fillStyle = '#4A382C';
    rr(c, 246, B - 76, 56, 76, 3); c.fill();
    c.fillStyle = '#2F4A4E';
    rr(c, 250, B - 72, 48, 68, 2); c.fill();
    c.fillStyle = 'rgba(160,220,225,.35)';
    rr(c, 253, B - 68, 42, 58, 2); c.fill();
    c.fillStyle = '#FFD98A';
    c.beginPath(); c.arc(262, B - 36, 2, 0, TAU); c.fill();
    // 문 위 간판
    c.fillStyle = '#1E3B33';
    rr(c, 238, B - 96, 72, 17, 3); c.fill();
    c.fillStyle = '#FFE6A6';
    c.font = '9px ' + FONT;
    c.textAlign = 'center'; c.textBaseline = 'middle';
    c.fillText('OPEN', 274, B - 87.5);

    // 메인 간판
    c.fillStyle = '#20372F';
    rr(c, 88, B - 118, 150, 21, 4); c.fill();
    c.strokeStyle = '#D9B867'; c.lineWidth = 1;
    rr(c, 88, B - 118, 150, 21, 4); c.stroke();
    c.fillStyle = '#FFE3A0';
    c.font = '15px ' + FONT;
    c.textAlign = 'center'; c.textBaseline = 'middle';
    c.fillText('동네 맛집', 163, B - 107);
    c.fillStyle = '#D9B867';
    c.font = '7px ' + FONT;
    c.fillText('10평', 223, B - 103);

    // 입간판
    c.fillStyle = '#FFF3DA';
    c.save();
    c.translate(52, B - 2); c.rotate(-.05);
    rr(c, -13, -42, 26, 42, 2); c.fill();
    c.fillStyle = '#B4462F';
    c.font = '7.5px ' + FONT;
    c.textAlign = 'center';
    c.fillText('점심', 0, -31);
    c.fillText('특선', 0, -22);
    c.fillStyle = '#4A3A2A';
    c.font = '8px ' + FONT;
    c.fillText('8,000', 0, -11);
    c.restore();

    // 화분
    [[330, .9], [70, .8]].forEach(function (p) {
      c.fillStyle = '#8E5B3D';
      rr(c, p[0] - 8, B - 16, 16, 14, 2); c.fill();
      c.fillStyle = '#4E8C55';
      c.beginPath(); c.arc(p[0] - 4, B - 22, 6, 0, TAU); c.arc(p[0] + 3, B - 25, 7, 0, TAU); c.arc(p[0] + 7, B - 18, 5, 0, TAU); c.fill();
    });

    // 전구줄
    this.bulbs(c, 74, B - 92, 196, B - 96, 6, t);
    this.bulbs(c, 196, B - 96, 320, B - 90, 6, t + .8);
  };

  /* =============================== 4단계: 루프탑 카페 =============================== */
  Scene.prototype.drawStage4 = function (c) {
    var B = this.B, t = this.time;
    var bx0 = 88, bw = 214, bh = 102;

    // 본체 빌딩
    c.fillStyle = lg(c, 0, B - bh, 0, B, [[0, '#726D8C'], [1, '#48445E']]);
    c.fillRect(bx0, B - bh, bw, bh);
    c.fillStyle = 'rgba(255,255,255,.06)';
    c.fillRect(bx0, B - bh, 10, bh);

    // 아래층 창 2줄
    for (var r = 0; r < 2; r++) {
      for (var k = 0; k < 5; k++) {
        var wx = bx0 + 10 + k * 39, wy = B - bh + 12 + r * 42;
        c.fillStyle = '#2A3048';
        rr(c, wx, wy, 30, 36, 2); c.fill();
        var lit = h2(r * 5 + k + 1);
        if (lit > .28) {
          c.fillStyle = 'rgba(255,186,96,' + (.22 + .3 * lit) + ')';
          rr(c, wx + 2, wy + 2, 26, 32, 1.5); c.fill();
          c.fillStyle = 'rgba(255,232,180,' + (.18 + .2 * lit) + ')';
          rr(c, wx + 4, wy + 4, 22, 14, 1.2); c.fill();
          c.fillStyle = 'rgba(56,36,30,.4)';
          c.fillRect(wx + 17, wy + 16, 7, 16);
        } else {
          c.fillStyle = 'rgba(150,200,235,.1)';
          rr(c, wx + 2, wy + 2, 26, 32, 1.5); c.fill();
        }
        c.fillStyle = 'rgba(255,255,255,.14)';
        c.beginPath();
        c.moveTo(wx + 5, wy + 34); c.lineTo(wx + 20, wy + 3); c.lineTo(wx + 25, wy + 3); c.lineTo(wx + 10, wy + 34);
        c.closePath(); c.fill();
        c.strokeStyle = 'rgba(255,255,255,.18)'; c.lineWidth = .9;
        rr(c, wx, wy, 30, 36, 2); c.stroke();
        c.fillStyle = 'rgba(255,255,255,.12)';
        c.fillRect(wx - 1, wy + 36, 32, 1.6);
      }
    }

    // 옥상 데크
    c.fillStyle = '#9A7050';
    rr(c, bx0 - 8, B - bh - 11, bw + 16, 12, 2); c.fill();
    c.strokeStyle = 'rgba(90,55,30,.35)'; c.lineWidth = .8;
    for (var d = 0; d < 9; d++) {
      c.beginPath(); c.moveTo(bx0 - 6 + d * 26, B - bh - 10); c.lineTo(bx0 - 6 + d * 26, B - bh + 1); c.stroke();
    }
    c.fillStyle = '#6E4C33';
    c.fillRect(bx0 - 8, B - bh + 1, bw + 16, 3);

    // 난간
    c.strokeStyle = '#3E3A4A'; c.lineWidth = 2;
    for (var i = 0; i < 12; i++) {
      c.beginPath(); c.moveTo(bx0 - 4 + i * 19, B - bh - 11); c.lineTo(bx0 - 4 + i * 19, B - bh - 31); c.stroke();
    }
    c.strokeStyle = '#5C5674'; c.lineWidth = 3;
    c.beginPath(); c.moveTo(bx0 - 6, B - bh - 32); c.lineTo(bx0 + bw + 6, B - bh - 32); c.stroke();

    // 계단 출입문 박스
    c.fillStyle = '#4B4459';
    rr(c, bx0 + 12, B - bh - 26, 26, 20, 2); c.fill();
    c.fillStyle = '#6A6280';
    c.fillRect(bx0 + 12, B - bh - 26, 26, 3);
    c.fillStyle = 'rgba(255,214,140,.5)';
    c.fillRect(bx0 + 18, B - bh - 21, 6, 10);

    // 파라솔/테이블
    this.parasol(c, 126, B - bh - 10, 1.05);
    this.parasol(c, 268, B - bh - 10, .95);
    this.cafeTable(c, 112, B - bh - 12);
    this.cafeTable(c, 252, B - bh - 12);
    this.cafeTable(c, 196, B - bh - 12);

    // 화분
    [[96, 1], [196, .85], [298, 1.05]].forEach(function (p) {
      c.save(); c.translate(p[0], B - bh - 11); c.scale(p[1], p[1]);
      c.fillStyle = '#C08A5C';
      rr(c, -7, -12, 14, 12, 2); c.fill();
      c.fillStyle = '#4B8C5E';
      c.beginPath(); c.arc(-4, -19, 7, 0, TAU); c.arc(3, -21, 8, 0, TAU); c.arc(8, -14, 6, 0, TAU); c.fill();
      c.fillStyle = '#68B27A';
      c.beginPath(); c.arc(-2, -24, 4, 0, TAU); c.fill();
      c.restore();
    });

    // 네온 간판
    c.fillStyle = 'rgba(120,240,200,.14)';
    rr(c, 168, B - bh - 70, 46, 25, 5); c.fill();
    c.strokeStyle = '#7CF2C8'; c.lineWidth = 1.6;
    rr(c, 168, B - bh - 70, 46, 25, 5); c.stroke();
    c.fillStyle = '#B8FFE6';
    c.font = '11px ' + FONT;
    c.textAlign = 'center'; c.textBaseline = 'middle';
    c.fillText('CAFE', 191, B - bh - 57);

    // 전구줄
    this.bulbs(c, 92, B - bh - 40, 196, B - bh - 48, 7, t);
    this.bulbs(c, 196, B - bh - 48, 302, B - bh - 38, 7, t + .7);

    // 메뉴 칠판
    c.save();
    c.translate(310, B - bh - 12);
    c.fillStyle = '#2E3B33';
    rr(c, -11, -26, 22, 26, 2); c.fill();
    c.fillStyle = '#EAF3E6';
    c.font = '5.5px ' + FONT;
    c.textAlign = 'center';
    c.fillText('아메리카노', 0, -17);
    c.fillText('3,500', 0, -11);
    c.fillStyle = 'rgba(255,255,255,.5)';
    c.fillRect(-7, -6, 14, 1);
    c.restore();

    // 새
    c.save();
    c.strokeStyle = 'rgba(45,40,70,.55)'; c.lineWidth = 1.4;
    var bxx = (t * 12) % 440 - 30;
    c.beginPath(); c.moveTo(bxx, B - 230); c.quadraticCurveTo(bxx + 5, B - 235, bxx + 10, B - 230); c.stroke();
    c.beginPath(); c.moveTo(bxx + 22, B - 222); c.quadraticCurveTo(bxx + 27, B - 227, bxx + 32, B - 222); c.stroke();
    c.restore();
  };

  Scene.prototype.parasol = function (c, x, y, s) {
    c.save(); c.translate(x, y); c.scale(s, s);
    c.fillStyle = 'rgba(0,0,0,.12)';
    c.beginPath(); c.ellipse(0, 1, 18, 3, 0, 0, TAU); c.fill();
    c.strokeStyle = '#6B5A4A'; c.lineWidth = 2.6;
    c.beginPath(); c.moveTo(0, 0); c.lineTo(0, -40); c.stroke();
    // 우산 천 (둥근 돔)
    var cg = lg(c, 0, -78, 0, -40, [[0, '#FFF8E8'], [1, '#F2D9AE']]);
    c.fillStyle = cg;
    c.beginPath();
    c.moveTo(-38, -40);
    c.quadraticCurveTo(-20, -80, 0, -82);
    c.quadraticCurveTo(20, -80, 38, -40);
    c.quadraticCurveTo(0, -32, -38, -40);
    c.closePath(); c.fill();
    // 패널 경계
    c.save();
    c.beginPath();
    c.moveTo(-38, -40);
    c.quadraticCurveTo(-20, -80, 0, -82);
    c.quadraticCurveTo(20, -80, 38, -40);
    c.quadraticCurveTo(0, -32, -38, -40);
    c.closePath(); c.clip();
    c.strokeStyle = 'rgba(190,150,95,.55)'; c.lineWidth = 1;
    for (var i = -2; i <= 2; i++) {
      c.beginPath(); c.moveTo(0, -81); c.quadraticCurveTo(i * 12, -62, i * 20, -38); c.stroke();
    }
    c.fillStyle = 'rgba(212,168,104,.22)';
    c.beginPath(); c.moveTo(0, -81); c.lineTo(38, -40); c.lineTo(20, -36); c.closePath(); c.fill();
    c.restore();
    // 스캘럽 끝단
    c.fillStyle = '#F6E3C1';
    for (var k = 0; k < 6; k++) {
      var px = -34 + k * 13.6;
      c.beginPath(); c.arc(px + 6.8, -38.5, 6.4, 0, Math.PI); c.fill();
    }
    c.fillStyle = '#E2B076';
    c.beginPath(); c.arc(0, -82, 2.6, 0, TAU); c.fill();
    c.restore();
  };

  Scene.prototype.cafeTable = function (c, x, y) {
    c.save(); c.translate(x, y);
    c.fillStyle = '#4B3F38';
    c.fillRect(-1.5, -16, 3, 16);
    c.fillStyle = '#8B6A4C';
    c.beginPath(); c.ellipse(0, -17, 14, 4.2, 0, 0, TAU); c.fill();
    // 컵
    c.fillStyle = '#FFF6E7';
    rr(c, -5, -23, 7, 6, 1.6); c.fill();
    c.fillStyle = '#C97A3E';
    rr(c, -4, -21.5, 5, 3, 1); c.fill();
    // 의자
    c.fillStyle = '#5C4C42';
    c.fillRect(-20, -14, 2, 12); c.fillRect(-26, -16, 8, 2.4);
    c.fillRect(18, -14, 2, 12); c.fillRect(18, -16, 8, 2.4);
    c.restore();
  };

  /* =============================== 5단계: 프랜차이즈 본사 =============================== */
  Scene.prototype.drawStage5 = function (c) {
    var B = this.B, t = this.time;
    this.shadow(c, 196, B + 1, 140, 10);

    // 좌우 작은 상가
    c.fillStyle = '#5A5F76';
    c.fillRect(26, B - 78, 56, 78);
    c.fillStyle = '#434A60';
    c.fillRect(26, B - 82, 56, 5);
    for (var s = 0; s < 2; s++) {
      c.fillStyle = '#2F3550';
      rr(c, 34 + s * 26, B - 58, 20, 30, 2); c.fill();
      c.fillStyle = 'rgba(255,214,150,.5)';
      rr(c, 36 + s * 26, B - 56, 16, 26, 1); c.fill();
    }
    c.fillStyle = '#C4473A';
    rr(c, 28, B - 70, 52, 8, 2); c.fill();
    c.fillStyle = '#5A5F76';
    c.fillRect(312, B - 66, 52, 66);
    c.fillStyle = '#434A60';
    c.fillRect(312, B - 70, 52, 5);
    c.fillStyle = '#316B5E';
    rr(c, 316, B - 58, 44, 8, 2); c.fill();

    // 본관 (유리 커튼월)
    var x0 = 88, w = 204, h = 224;
    c.fillStyle = lg(c, x0, 0, x0 + w, 0, [[0, '#2E4C6E'], [.45, '#4B7EA8'], [1, '#27405E']]);
    c.fillRect(x0, B - h, w, h);
    // 유리 패널
    for (var fl = 0; fl < 6; fl++) {
      for (var cl = 0; cl < 6; cl++) {
        var px = x0 + 6 + cl * 32.6, py = B - h + 10 + fl * 34;
        var lit = h2(fl * 9 + cl + 2) > .38;
        c.fillStyle = lit ? 'rgba(255,226,170,' + (.24 + .3 * h2(fl + cl)) + ')' : 'rgba(150,205,235,.16)';
        rr(c, px, py, 28, 28, 1.6); c.fill();
        c.strokeStyle = 'rgba(220,240,255,.12)'; c.lineWidth = .8;
        rr(c, px, py, 28, 28, 1.6); c.stroke();
      }
    }
    // 세로 기둥
    c.fillStyle = 'rgba(230,244,255,.2)';
    for (var m = 0; m <= 6; m++) c.fillRect(x0 + m * 34, B - h, 2, h);
    // 반사 하이라이트
    c.fillStyle = 'rgba(255,255,255,.1)';
    c.beginPath();
    c.moveTo(x0 + 34, B - h); c.lineTo(x0 + 62, B - h); c.lineTo(x0 + 20, B); c.lineTo(x0 - 8, B);
    c.closePath(); c.fill();

    // 옥상 구조물
    c.fillStyle = '#2A3D56';
    rr(c, x0 + 10, B - h - 18, 60, 18, 2); c.fill();
    c.fillRect(x0 + 128, B - h - 12, 4, 12);
    c.fillStyle = '#FF6B5E';
    c.beginPath(); c.arc(x0 + 130, B - h - 14, 2.4, 0, TAU); c.fill();
    // 회사 간판
    c.fillStyle = 'rgba(9,16,26,.72)';
    rr(c, x0 + 42, B - h + 30, 120, 30, 4); c.fill();
    c.fillStyle = '#FFE6A6';
    c.font = '15px ' + FONT;
    c.textAlign = 'center'; c.textBaseline = 'middle';
    c.fillText('프랜차이즈 본사', x0 + 102, B - h + 45);
    // 로고
    c.fillStyle = '#FFC94A';
    c.beginPath(); c.arc(x0 + 26, B - h + 45, 12, 0, TAU); c.fill();
    c.fillStyle = '#8C4A12';
    c.beginPath(); c.arc(x0 + 26, B - h + 46, 7, 0, Math.PI); c.fill();
    c.fillStyle = '#FFC94A';
    c.fillRect(x0 + 20, B - h + 40, 12, 3);

    // 1층 로비
    c.fillStyle = '#0F2233';
    c.fillRect(x0, B - 54, w, 54);
    c.fillStyle = 'rgba(255,214,150,.75)';
    rr(c, x0 + 24, B - 46, 48, 36, 2); c.fill();
    rr(c, x0 + 132, B - 46, 48, 36, 2); c.fill();
    c.fillStyle = '#1B3A50';
    rr(c, x0 + 84, B - 46, 36, 46, 3); c.fill();
    c.fillStyle = 'rgba(180,230,255,.45)';
    rr(c, x0 + 88, B - 42, 28, 42, 2); c.fill();
    // 캐노피
    c.fillStyle = '#E9EEF7';
    rr(c, x0 + 74, B - 56, 56, 5, 2); c.fill();
    c.fillStyle = 'rgba(210,230,255,.5)';
    c.beginPath(); c.arc(x0 + 102, B - 53, 2, 0, TAU); c.fill();

    // 깃발
    [[66, 1], [326, .9]].forEach(function (fg) {
      var fx = fg[0];
      c.strokeStyle = '#C9D2E2'; c.lineWidth = 1.6;
      c.beginPath(); c.moveTo(fx, B); c.lineTo(fx, B - 108); c.stroke();
      c.fillStyle = '#FFC94A';
      c.beginPath(); c.moveTo(fx, B - 108); c.quadraticCurveTo(fx + 12, B - 104, fx + 20, B - 110);
      c.lineTo(fx + 20, B - 92); c.quadraticCurveTo(fx + 12, B - 86, fx, B - 90); c.closePath(); c.fill();
    });

    // 가게 앞 어닝 (체인점)
    for (var a = 0; a < 2; a++) {
      var ax = x0 + 14 + a * 104;
      c.fillStyle = a ? '#2F7B67' : '#C4473A';
      c.beginPath(); c.moveTo(ax, B - 57); c.lineTo(ax + 70, B - 57); c.lineTo(ax + 74, B - 47); c.lineTo(ax - 4, B - 47); c.closePath(); c.fill();
      c.fillStyle = '#FFF3DC';
      c.font = '8px ' + FONT;
      c.textAlign = 'center';
      c.fillText(a ? '카페' : '분식', ax + 35, B - 54);
    }
  };

  /* =============================== 6단계: 100층 황금 빌딩 =============================== */
  Scene.prototype.drawStage6 = function (c) {
    var B = this.B, t = this.time;
    var cx = 195;

    // 후광
    var gl = rg(c, cx, B - 190, 24, cx, B - 190, 220,
      [[0, 'rgba(255,225,140,.45)'], [.42, 'rgba(255,190,90,.2)'], [1, 'rgba(255,170,60,0)']]);
    c.fillStyle = gl;
    c.fillRect(0, 0, 390, this.dh);

    // 뒤편 구름
    c.save();
    c.globalAlpha = .32;
    c.fillStyle = '#F4D9A6';
    c.beginPath();
    c.arc(60 + Math.sin(t * .1) * 4, B - 168, 28, 0, TAU);
    c.arc(92 + Math.sin(t * .1) * 4, B - 176, 34, 0, TAU);
    c.arc(124 + Math.sin(t * .1) * 4, B - 166, 24, 0, TAU);
    c.fill();
    c.beginPath();
    c.arc(280 + Math.sin(t * .13) * 3, B - 96, 30, 0, TAU);
    c.arc(310 + Math.sin(t * .13) * 3, B - 104, 24, 0, TAU);
    c.arc(258 + Math.sin(t * .13) * 3, B - 88, 20, 0, TAU);
    c.fill();
    c.restore();

    this.shadow(c, cx, B + 1, 120, 11);

    // 타워 (3단 구조)
    var segs = [
      { w0: 150, w1: 128, y0: B - 6, y1: B - 118, x: cx },
      { w0: 128, w1: 106, y0: B - 118, y1: B - 236, x: cx },
      { w0: 106, w1: 82, y0: B - 236, y1: B - 330, x: cx }
    ];
    for (var s = 0; s < segs.length; s++) {
      var g = segs[s];
      var grad = lg(c, g.x - g.w0 / 2, 0, g.x + g.w0 / 2, 0,
        [[0, '#8A5414'], [.18, '#D79A35'], [.36, '#FFE39A'], [.55, '#F0B24A'], [.78, '#B0711F'], [1, '#7C4A10']]);
      c.fillStyle = grad;
      c.beginPath();
      c.moveTo(g.x - g.w0 / 2, g.y0);
      c.lineTo(g.x + g.w0 / 2, g.y0);
      c.lineTo(g.x + g.w1 / 2, g.y1);
      c.lineTo(g.x - g.w1 / 2, g.y1);
      c.closePath();
      c.fill();

      // 창문 격자
      var rows = Math.round((g.y0 - g.y1) / 11);
      for (var r = 0; r < rows; r++) {
        var yy = g.y0 - 5 - r * 11;
        var frac = (g.y0 - yy) / (g.y0 - g.y1);
        var half = (g.w0 + (g.w1 - g.w0) * frac) / 2;
        var cols = Math.max(3, Math.round(half * 2 / 11));
        for (var k = 0; k < cols; k++) {
          var xx = g.x - half + 7 + k * ((half * 2 - 14) / Math.max(1, cols - 1));
          var lit = h2(r * 31 + k * 7 + s * 13);
          if (lit > .28) {
            c.fillStyle = lit > .72 ? 'rgba(255,246,204,.95)' : 'rgba(255,214,130,.75)';
            c.fillRect(xx, yy, 4.4, 5.4);
          }
        }
      }
      // 층 띠
      c.fillStyle = 'rgba(110,66,14,.45)';
      c.fillRect(g.x - g.w1 / 2 - 5, g.y1, g.w1 + 10, 5);
      c.fillStyle = 'rgba(255,235,170,.55)';
      c.fillRect(g.x - g.w1 / 2 - 5, g.y1, g.w1 + 10, 1.6);
    }

    // 첨탑
    c.strokeStyle = '#FFD45E'; c.lineWidth = 4;
    c.beginPath(); c.moveTo(cx, B - 330); c.lineTo(cx, B - 368); c.stroke();
    c.fillStyle = '#FFE9A8';
    c.beginPath(); c.arc(cx, B - 370, 4.4, 0, TAU); c.fill();
    c.fillStyle = 'rgba(255,240,190,' + (.35 + .35 * Math.sin(t * 3)) + ')';
    c.beginPath(); c.arc(cx, B - 370, 11, 0, TAU); c.fill();

    // "100" 명판
    c.fillStyle = 'rgba(60,34,6,.72)';
    rr(c, cx - 26, B - 320, 52, 22, 5); c.fill();
    c.strokeStyle = '#FFD45E'; c.lineWidth = 1.4;
    rr(c, cx - 26, B - 320, 52, 22, 5); c.stroke();
    c.fillStyle = '#FFF0B8';
    c.font = '17px ' + FONT;
    c.textAlign = 'center'; c.textBaseline = 'middle';
    c.fillText('100', cx, B - 308);

    // 입구
    c.fillStyle = '#3A2508';
    c.fillRect(cx - 26, B - 46, 52, 46);
    c.fillStyle = lg(c, 0, B - 44, 0, B, [[0, '#FFE3A0'], [1, '#FFB84A']]);
    rr(c, cx - 22, B - 42, 44, 42, 3); c.fill();
    c.fillStyle = 'rgba(70,38,4,.5)';
    c.fillRect(cx - 1.6, B - 42, 3.2, 42);
    // 레드카펫
    c.fillStyle = '#C0392B';
    c.beginPath(); c.moveTo(cx - 30, B); c.lineTo(cx + 30, B); c.lineTo(cx + 44, B + 14); c.lineTo(cx - 44, B + 14); c.closePath(); c.fill();
    c.fillStyle = 'rgba(255,200,120,.28)';
    c.fillRect(cx - 30, B, 60, 2);
    // 금장 기둥
    [[cx - 36, 1], [cx + 36, 1]].forEach(function (p) {
      c.fillStyle = '#FFD45E';
      c.fillRect(p[0] - 1.6, B - 22, 3.2, 22);
      c.beginPath(); c.arc(p[0], B - 23, 2.6, 0, TAU); c.fill();
    });

    // 깃발/현수막
    c.save();
    c.fillStyle = '#B3271E';
    c.beginPath();
    c.moveTo(cx - 74, B - 92);
    c.quadraticCurveTo(cx - 50, B - 88 + Math.sin(t * 2) * 2, cx - 26, B - 94);
    c.lineTo(cx - 26, B - 74);
    c.quadraticCurveTo(cx - 50, B - 68 + Math.sin(t * 2) * 2, cx - 74, B - 72);
    c.closePath(); c.fill();
    c.fillStyle = '#FFE6A6';
    c.font = '8px ' + FONT;
    c.textAlign = 'center';
    c.fillText('100층', cx - 50, B - 81);
    c.restore();

    // 금빛 반짝임
    for (var i = 0; i < 5; i++) {
      var ph = (t * .5 + i * .37) % 1;
      var sx2 = 60 + ((i * 67 + 23) % 270);
      var sy2 = B - 260 + ((i * 41) % 200);
      c.fillStyle = 'rgba(255,240,190,' + (Math.sin(ph * Math.PI) * .7) + ')';
      var ss = 1.6 + Math.sin(ph * Math.PI) * 2;
      c.beginPath();
      c.moveTo(sx2, sy2 - ss); c.lineTo(sx2 + ss * .4, sy2 - ss * .4); c.lineTo(sx2 + ss, sy2);
      c.lineTo(sx2 + ss * .4, sy2 + ss * .4); c.lineTo(sx2, sy2 + ss); c.lineTo(sx2 - ss * .4, sy2 + ss * .4);
      c.lineTo(sx2 - ss, sy2); c.lineTo(sx2 - ss * .4, sy2 - ss * .4); c.closePath(); c.fill();
    }
  };

  Scene.prototype.shadow = function (c, x, y, rx, ry) {
    c.save();
    c.fillStyle = 'rgba(0,0,0,.2)';
    c.beginPath(); c.ellipse(x, y, rx, ry, 0, 0, TAU); c.fill();
    c.restore();
  };

  /* ------------------------------ 손님 ------------------------------ */
  Scene.prototype.drawCustomer = function (c, cu) {
    var s = cu.scale || 1;
    var bob = cu.state === 'walk' ? Math.abs(Math.sin(cu.anim * 8)) * 2.2 : Math.sin(cu.anim * 2.2) * .8;
    var x = cu.x, y = cu.y - bob;
    c.save();
    c.translate(x, y);
    c.scale(s, s);
    if (cu.state === 'leave' && cu.sad) c.globalAlpha = .85;

    // 그림자
    c.fillStyle = 'rgba(0,0,0,.22)';
    c.beginPath(); c.ellipse(0, 2, 11, 3.4, 0, 0, TAU); c.fill();

    var skin = cu.body[0], shirt = cu.body[1], pants = cu.body[2];
    // 다리
    var step = cu.state === 'walk' ? Math.sin(cu.anim * 9) * 3 : 0;
    c.strokeStyle = pants; c.lineWidth = 4; c.lineCap = 'round';
    c.beginPath(); c.moveTo(-3, -14); c.lineTo(-3 + step, -2); c.stroke();
    c.beginPath(); c.moveTo(3, -14); c.lineTo(3 - step, -2); c.stroke();
    // 몸
    c.fillStyle = shirt;
    rr(c, -7, -30, 14, 17, 4); c.fill();
    // 팔
    c.strokeStyle = skin; c.lineWidth = 3.2;
    c.beginPath(); c.moveTo(-6, -27); c.lineTo(-9 + (cu.joy ? -2 : step * .4), -18); c.stroke();
    c.beginPath(); c.moveTo(6, -27); c.lineTo(9 - (cu.joy ? -2 : step * .4), -18); c.stroke();
    // 머리
    c.fillStyle = skin;
    c.beginPath(); c.arc(0, -36, 6.6, 0, TAU); c.fill();
    // 머리카락
    c.fillStyle = '#2A2430';
    c.beginPath(); c.arc(0, -37.4, 6.8, Math.PI * .95, Math.PI * 2.05); c.fill();
    // 눈
    c.fillStyle = '#2A2430';
    if (cu.sad) {
      c.fillRect(-3.2, -37, 2.2, .9); c.fillRect(1.4, -37, 2.2, .9);
    } else if (cu.joy) {
      c.beginPath(); c.arc(-2.4, -37, 1.5, Math.PI, TAU); c.arc(2.2, -37, 1.5, Math.PI, TAU); c.fill();
    } else {
      c.beginPath(); c.arc(-2.4, -37, 1.05, 0, TAU); c.arc(2.4, -37, 1.05, 0, TAU); c.fill();
    }
    // 입
    c.strokeStyle = '#7A3A2A'; c.lineWidth = .9;
    c.beginPath();
    if (cu.joy) c.arc(0, -33, 2, .2, Math.PI - .2);
    else c.moveTo(-1.6, -33); c.lineTo(1.6, -33);
    c.stroke();

    // 주문 말풍선
    if (cu.state === 'wait') {
      var by = -56 + Math.sin(cu.anim * 3) * 1.6;
      c.fillStyle = 'rgba(255,250,238,.96)';
      rr(c, -14, by - 11, 28, 20, 7); c.fill();
      c.beginPath(); c.moveTo(-3, by + 8); c.lineTo(1, by + 13); c.lineTo(5, by + 8); c.closePath(); c.fill();
      this.orderIcon(c, 0, by - 1, cu.order);
    }
    c.restore();
  };

  Scene.prototype.orderIcon = function (c, x, y, kind) {
    c.save(); c.translate(x, y); c.scale(.9, .9);
    if (kind === 'fish') {
      this.fishBread(c, 0, 0, .7);
    } else if (kind === 'meat') {
      c.fillStyle = '#C4653F';
      c.beginPath(); c.ellipse(0, 0, 6, 4, 0, 0, TAU); c.fill();
      c.fillStyle = '#F2D6B0';
      c.fillRect(-6, -1, 12, 1.6);
      c.fillStyle = '#C4653F';
      c.beginPath(); c.arc(4, -3, 2.2, 0, TAU); c.fill();
    } else if (kind === 'sushi') {
      c.fillStyle = '#FFF6E7';
      rr(c, -6, -2.4, 12, 5.4, 2.2); c.fill();
      c.fillStyle = '#F08A6A';
      rr(c, -6, -5.2, 12, 3.6, 2); c.fill();
      c.fillStyle = '#3A2A22';
      c.fillRect(-2.4, -3.4, 1.2, 3.4);
    } else {
      c.fillStyle = '#F2F5FF';
      rr(c, -4.4, -4.6, 8.8, 8, 1.6); c.fill();
      c.fillStyle = '#8C5A34';
      c.beginPath(); c.ellipse(0, -4.8, 4.2, 1.4, 0, 0, TAU); c.fill();
      c.strokeStyle = '#F2F5FF'; c.lineWidth = 1.4;
      c.beginPath(); c.arc(5, -1, 2.4, -.9, .9); c.stroke();
    }
    c.restore();
  };

  /* ------------------------------ 알바 ------------------------------ */
  Scene.prototype.drawEmployees = function (c) {
    var y = this.dh - 8;
    var xs = [30, 84, 138, 306, 356];
    for (var i = 0; i < 5; i++) {
      var lv = this.employees[i] || 0;
      if (!lv) continue;
      this['emp' + (i + 1)](c, xs[i], y, lv);
    }
  };

  Scene.prototype.empBase = function (c, x, y, flip) {
    c.save();
    c.translate(x, y);
    if (flip) c.scale(-1, 1);
    c.fillStyle = 'rgba(0,0,0,.25)';
    c.beginPath(); c.ellipse(0, 1, 12, 3.4, 0, 0, TAU); c.fill();
  };

  Scene.prototype.emp1 = function (c, x, y, lv) { // 고양이 알바
    var t = this.time, bob = Math.sin(t * 2 + 1) * 1.2;
    c.save(); c.translate(x, y + 0);
    c.fillStyle = 'rgba(0,0,0,.25)';
    c.beginPath(); c.ellipse(0, 0, 12, 3.4, 0, 0, TAU); c.fill();
    c.translate(0, -bob);
    // 꼬리
    c.strokeStyle = '#E08A3C'; c.lineWidth = 4; c.lineCap = 'round';
    c.beginPath(); c.moveTo(8, -12); c.quadraticCurveTo(20, -18, 16, -32); c.stroke();
    // 몸
    c.fillStyle = '#F0A44E';
    rr(c, -8, -24, 16, 18, 7); c.fill();
    // 앞치마
    c.fillStyle = '#FFF6E7';
    rr(c, -7, -20, 14, 14, 5); c.fill();
    c.fillStyle = '#E9573F';
    c.fillRect(-4, -13, 8, 2.4);
    // 머리
    c.fillStyle = '#F6B768';
    c.beginPath(); c.arc(0, -30, 8, 0, TAU); c.fill();
    // 귀
    c.beginPath(); c.moveTo(-7, -34); c.lineTo(-4, -43); c.lineTo(0, -35); c.closePath(); c.fill();
    c.beginPath(); c.moveTo(7, -34); c.lineTo(4, -43); c.lineTo(0, -35); c.closePath(); c.fill();
    // 눈
    c.fillStyle = '#2A2430';
    c.beginPath(); c.arc(-3, -31, 1.2, 0, TAU); c.arc(3, -31, 1.2, 0, TAU); c.fill();
    c.fillStyle = '#E9573F';
    c.beginPath(); c.arc(0, -28, 1.3, 0, TAU); c.fill();
    // 수염
    c.strokeStyle = 'rgba(80,50,20,.5)'; c.lineWidth = .7;
    c.beginPath(); c.moveTo(-5, -28); c.lineTo(-11, -29); c.moveTo(5, -28); c.lineTo(11, -29); c.stroke();
    // 레벨
    this.lvBadge(c, 10, -38, lv);
    c.restore();
  };

  Scene.prototype.emp2 = function (c, x, y, lv) { // 베테랑 주방장
    var t = this.time, bob = Math.sin(t * 1.7) * 1;
    c.save(); c.translate(x, y);
    c.fillStyle = 'rgba(0,0,0,.25)';
    c.beginPath(); c.ellipse(0, 0, 12, 3.4, 0, 0, TAU); c.fill();
    c.translate(0, -bob);
    // 다리
    c.fillStyle = '#3B4252';
    c.fillRect(-6, -14, 5, 14); c.fillRect(1, -14, 5, 14);
    // 몸
    c.fillStyle = '#F7F9FF';
    rr(c, -9, -34, 18, 22, 5); c.fill();
    // 앞치마
    c.fillStyle = '#E9EDF7';
    rr(c, -7, -26, 14, 14, 3); c.fill();
    c.fillStyle = '#D7DDEA';
    c.fillRect(-1.6, -26, 3.2, 8);
    // 팔
    c.strokeStyle = '#F7F9FF'; c.lineWidth = 4;
    c.beginPath(); c.moveTo(-8, -30); c.lineTo(-12, -21); c.stroke();
    c.beginPath(); c.moveTo(8, -30); c.lineTo(11, -23); c.stroke();
    // 국자
    c.strokeStyle = '#9AA3B5'; c.lineWidth = 1.2;
    c.beginPath(); c.moveTo(11, -23); c.lineTo(14, -34); c.stroke();
    // 머리
    c.fillStyle = '#F0C49C';
    c.beginPath(); c.arc(0, -40, 6.6, 0, TAU); c.fill();
    // 모자
    c.fillStyle = '#FFFFFF';
    rr(c, -6, -49, 12, 8, 2); c.fill();
    c.beginPath(); c.arc(0, -53, 7, 0, TAU); c.fill();
    c.fillStyle = '#E6EBF5';
    c.fillRect(-6, -48, 12, 1.4);
    // 눈
    c.fillStyle = '#2A2430';
    c.beginPath(); c.arc(-2.4, -40, 1, 0, TAU); c.arc(2.4, -40, 1, 0, TAU); c.fill();
    // 콧수염
    c.strokeStyle = '#6B4A32'; c.lineWidth = 1.4;
    c.beginPath(); c.arc(0, -36.4, 2.4, .2, Math.PI - .2); c.stroke();
    this.lvBadge(c, 11, -50, lv);
    c.restore();
  };

  Scene.prototype.emp3 = function (c, x, y, lv) { // AI 비서
    var t = this.time, fl = Math.sin(t * 2.6) * 3;
    c.save(); c.translate(x, y - 8 + fl);
    // 그림자
    c.fillStyle = 'rgba(0,0,0,.18)';
    c.beginPath(); c.ellipse(0, 9 - fl, 12, 3, 0, 0, TAU); c.fill();
    // 몸
    c.fillStyle = '#22304A';
    rr(c, -9, -20, 18, 22, 6); c.fill();
    // 화면
    c.fillStyle = 'rgba(110,230,255,.22)';
    rr(c, -6.6, -17, 13.2, 12, 3); c.fill();
    c.strokeStyle = '#6FE8FF'; c.lineWidth = 1.2;
    rr(c, -6.6, -17, 13.2, 12, 3); c.stroke();
    // 눈
    c.fillStyle = '#B8F6FF';
    c.fillRect(-3.6, -13.4, 2, 2.4); c.fillRect(1.6, -13.4, 2, 2.4);
    // 미소
    c.strokeStyle = '#7CE9FF'; c.lineWidth = 1;
    c.beginPath(); c.arc(0, -10.6, 2.4, .2, Math.PI - .2); c.stroke();
    // 안테나
    c.strokeStyle = '#6FE8FF'; c.lineWidth = 1.2;
    c.beginPath(); c.moveTo(0, -20); c.lineTo(0, -25); c.stroke();
    c.fillStyle = 'rgba(110,232,255,' + (.6 + .4 * Math.sin(t * 5)) + ')';
    c.beginPath(); c.arc(0, -26, 2.2, 0, TAU); c.fill();
    // 팔
    c.strokeStyle = '#2E4162'; c.lineWidth = 3.4;
    c.beginPath(); c.moveTo(-8, -14); c.lineTo(-13, -18); c.stroke();
    c.beginPath(); c.moveTo(8, -14); c.lineTo(13, -10); c.stroke();
    // 반짝
    c.fillStyle = 'rgba(140,240,255,.55)';
    c.beginPath(); c.arc(-14, -22, 1.4, 0, TAU); c.arc(14, -24, 1.1, 0, TAU); c.fill();
    this.lvBadge(c, 0, -30, lv);
    c.restore();
  };

  Scene.prototype.emp4 = function (c, x, y, lv) { // 로봇 셰프
    var t = this.time, bob = Math.sin(t * 2.2) * 1;
    c.save(); c.translate(x, y - bob);
    c.fillStyle = 'rgba(0,0,0,.25)';
    c.beginPath(); c.ellipse(0, 0, 13, 3.6, 0, 0, TAU); c.fill();
    // 바퀴
    c.fillStyle = '#31384A';
    c.beginPath(); c.arc(-6, -4, 4, 0, TAU); c.arc(6, -4, 4, 0, TAU); c.fill();
    // 몸
    c.fillStyle = lg(c, 0, -34, 0, -8, [[0, '#D3DAEA'], [1, '#8C96AD']]);
    rr(c, -11, -32, 22, 24, 5); c.fill();
    c.fillStyle = '#4E5A73';
    rr(c, -8, -26, 16, 10, 3); c.fill();
    c.fillStyle = '#FFC94A';
    c.fillRect(-5, -23, 3, 3); c.fillRect(1, -23, 3, 3);
    // 머리
    c.fillStyle = '#C4CCDE';
    rr(c, -8, -48, 16, 15, 5); c.fill();
    c.fillStyle = '#26314A';
    rr(c, -6, -45, 12, 8, 2.5); c.fill();
    c.fillStyle = '#7CF2C8';
    c.fillRect(-4, -42.6, 2.6, 2); c.fillRect(1.4, -42.6, 2.6, 2);
    // 안테나
    c.strokeStyle = '#8C96AD'; c.lineWidth = 1.4;
    c.beginPath(); c.moveTo(0, -48); c.lineTo(0, -54); c.stroke();
    c.fillStyle = 'rgba(255,110,90,' + (.5 + .5 * Math.sin(t * 4)) + ')';
    c.beginPath(); c.arc(0, -55, 2, 0, TAU); c.fill();
    // 팔
    c.strokeStyle = '#9AA5BC'; c.lineWidth = 4; c.lineCap = 'round';
    c.beginPath(); c.moveTo(-10, -28); c.lineTo(-15, -18); c.stroke();
    c.beginPath(); c.moveTo(10, -28); c.lineTo(15, -20); c.stroke();
    // 프라이팬
    c.fillStyle = '#3A3F4E';
    c.beginPath(); c.ellipse(16, -19, 5, 2.6, .2, 0, TAU); c.fill();
    this.lvBadge(c, 12, -56, lv);
    c.restore();
  };

  Scene.prototype.emp5 = function (c, x, y, lv) { // 전국 지점장
    var t = this.time, bob = Math.sin(t * 1.5) * .8;
    c.save(); c.translate(x, y - bob);
    c.fillStyle = 'rgba(0,0,0,.25)';
    c.beginPath(); c.ellipse(0, 0, 12, 3.4, 0, 0, TAU); c.fill();
    // 다리
    c.fillStyle = '#232A3C';
    c.fillRect(-6, -14, 5, 14); c.fillRect(1, -14, 5, 14);
    // 정장
    c.fillStyle = '#2C3A57';
    rr(c, -9, -33, 18, 21, 4); c.fill();
    // 셔츠/타이
    c.fillStyle = '#F2F5FF';
    c.beginPath(); c.moveTo(-4, -33); c.lineTo(0, -27); c.lineTo(4, -33); c.closePath(); c.fill();
    c.fillStyle = '#D94B4B';
    c.beginPath(); c.moveTo(0, -32); c.lineTo(2.4, -28); c.lineTo(0, -22); c.lineTo(-2.4, -28); c.closePath(); c.fill();
    // 팔
    c.strokeStyle = '#2C3A57'; c.lineWidth = 4;
    c.beginPath(); c.moveTo(-8, -30); c.lineTo(-12, -20); c.stroke();
    c.beginPath(); c.moveTo(8, -30); c.lineTo(13, -26); c.stroke();
    // 서류가방
    c.fillStyle = '#5A3E2A';
    rr(c, 11, -22, 9, 8, 2); c.fill();
    // 머리
    c.fillStyle = '#F0C49C';
    c.beginPath(); c.arc(0, -39, 6.4, 0, TAU); c.fill();
    // 머리
    c.fillStyle = '#2A2430';
    c.beginPath(); c.arc(0, -40.4, 6.6, Math.PI * .95, Math.PI * 2.05); c.fill();
    // 안경
    c.strokeStyle = '#1B2130'; c.lineWidth = .9;
    c.beginPath(); c.arc(-2.6, -39, 2.2, 0, TAU); c.arc(2.4, -39, 2.2, 0, TAU); c.stroke();
    c.beginPath(); c.moveTo(-.4, -39); c.lineTo(.2, -39); c.stroke();
    this.lvBadge(c, 11, -49, lv);
    c.restore();
  };

  Scene.prototype.lvBadge = function (c, x, y, lv) {
    c.save();
    c.fillStyle = 'rgba(12,16,26,.8)';
    var txt = 'Lv' + lv;
    c.font = '8px ' + FONT;
    var w = c.measureText(txt).width + 7;
    rr(c, x - w / 2, y - 7, w, 11, 5); c.fill();
    c.fillStyle = '#FFD45E';
    c.textAlign = 'center'; c.textBaseline = 'middle';
    c.fillText(txt, x, y - 1.2);
    c.restore();
  };

  /* ------------------------------ 돌발 캐릭터 ------------------------------ */
  Scene.prototype.drawEvent = function (c, ev) {
    var t = this.time - ev.born;
    var left = ev.life - t;
    var bob = Math.sin(this.time * 3.4) * 3;
    var x = ev.x + (ev.shake ? rnd(-2, 2) : 0);
    var y = ev.y + bob;
    var pulse = .5 + .5 * Math.sin(this.time * 5);

    c.save();
    // 등장/퇴장
    var appear = clamp(t / .28, 0, 1);
    var fade = clamp(left / .4, 0, 1);
    c.globalAlpha = appear * fade;
    c.translate(x, y);
    c.scale(.7 + .3 * appear, .7 + .3 * appear);

    // 후광 링
    c.strokeStyle = 'rgba(255,220,120,' + (.25 + .35 * pulse) + ')';
    c.lineWidth = 2.4;
    c.beginPath(); c.arc(0, 0, 34 + pulse * 3, 0, TAU); c.stroke();
    c.fillStyle = 'rgba(255,210,100,.09)';
    c.beginPath(); c.arc(0, 0, 36, 0, TAU); c.fill();

    if (ev.kind === 'youtuber') {
      // 유튜버
      c.fillStyle = '#2A2430';
      c.beginPath(); c.arc(0, -6, 7, 0, TAU); c.fill(); // head
      c.fillStyle = '#F0C49C';
      c.beginPath(); c.arc(0, -6, 6, 0, TAU); c.fill();
      c.fillStyle = '#E9573F';
      rr(c, -8, -16, 16, 5, 2); c.fill(); // cap
      c.fillStyle = '#3A4A6A';
      rr(c, -3, -1, 6, 16, 3); c.fill(); // body
      // 폰
      c.strokeStyle = '#8C96AD'; c.lineWidth = 2;
      c.beginPath(); c.moveTo(9, 8); c.lineTo(14, -12); c.stroke();
      c.fillStyle = '#1B2130';
      rr(c, 10, -20, 9, 14, 2); c.fill();
      c.fillStyle = '#7CE9FF';
      rr(c, 11.4, -18.4, 6.2, 10.4, 1); c.fill();
      // 링라이트
      c.strokeStyle = 'rgba(255,255,255,' + (.35 + .4 * pulse) + ')';
      c.lineWidth = 2.6;
      c.beginPath(); c.arc(16, -10, 13, 0, TAU); c.stroke();
      // LIVE 배지
      c.fillStyle = '#E23B3B';
      rr(c, -22, -30, 30, 12, 6); c.fill();
      c.fillStyle = '#fff'; c.font = '8px ' + FONT; c.textAlign = 'center'; c.textBaseline = 'middle';
      c.fillText('LIVE', -7, -24);
      c.fillStyle = '#fff';
      c.beginPath(); c.arc(-19, -24, 1.6, 0, TAU); c.fill();
    } else if (ev.kind === 'karen') {
      // 진상 손님
      c.fillStyle = '#B34A3A';
      c.beginPath(); c.arc(0, -6, 7.4, 0, TAU); c.fill();
      c.fillStyle = '#F0B49C';
      c.beginPath(); c.arc(0, -6, 6.4, 0, TAU); c.fill();
      // 화난 눈썹
      c.strokeStyle = '#3A1F1A'; c.lineWidth = 1.6;
      c.beginPath(); c.moveTo(-4.4, -9); c.lineTo(-1.4, -7.6); c.moveTo(4.4, -9); c.lineTo(1.4, -7.6); c.stroke();
      c.fillStyle = '#3A1F1A';
      c.beginPath(); c.arc(-2.2, -6, 1.2, 0, TAU); c.arc(2.2, -6, 1.2, 0, TAU); c.fill();
      // 입
      c.strokeStyle = '#3A1F1A'; c.lineWidth = 1.2;
      c.beginPath(); c.arc(0, -1.6, 2.6, Math.PI + .2, TAU - .2); c.stroke();
      // 몸
      c.fillStyle = '#8C3F63';
      rr(c, -8, 1, 16, 16, 4); c.fill();
      // 팔짱
      c.strokeStyle = '#F0B49C'; c.lineWidth = 3.4;
      c.beginPath(); c.moveTo(-7, 5); c.lineTo(-1, 9); c.stroke();
      c.beginPath(); c.moveTo(7, 5); c.lineTo(1, 9); c.stroke();
      // !!
      c.fillStyle = '#FF5D6C'; c.font = '16px ' + FONT; c.textAlign = 'center';
      c.fillText('!!', 16, -20);
    } else {
      // 황금 복주머니
      c.fillStyle = 'rgba(255,211,90,.25)';
      c.beginPath(); c.arc(0, 4, 24, 0, TAU); c.fill();
      c.fillStyle = lg(c, 0, -14, 0, 26, [[0, '#FFE9A0'], [.5, '#FFC23E'], [1, '#D68A16']]);
      c.beginPath();
      c.moveTo(-10, -8); c.quadraticCurveTo(-20, 8, -12, 22);
      c.quadraticCurveTo(0, 30, 12, 22); c.quadraticCurveTo(20, 8, 10, -8);
      c.closePath(); c.fill();
      c.strokeStyle = '#A96A0C'; c.lineWidth = 1.4; c.stroke();
      // 입구
      c.fillStyle = '#C0801A';
      rr(c, -10, -12, 20, 6, 2); c.fill();
      c.strokeStyle = '#FFF0B8'; c.lineWidth = 1.4;
      c.beginPath(); c.moveTo(-7, -6); c.lineTo(-9, 2); c.moveTo(7, -6); c.lineTo(9, 2); c.stroke();
      // 동전
      c.fillStyle = '#FFF2C0';
      c.beginPath(); c.arc(-2, 12, 4.2, 0, TAU); c.fill();
      c.fillStyle = '#D68A16';
      c.font = '6px ' + FONT; c.textAlign = 'center'; c.textBaseline = 'middle';
      c.fillText('₩', -2, 12);
      // 반짝
      c.fillStyle = 'rgba(255,245,200,' + (.4 + .5 * pulse) + ')';
      c.beginPath(); c.arc(-16, -16, 1.8, 0, TAU); c.arc(15, -14, 2.4, 0, TAU); c.arc(12, 24, 1.4, 0, TAU); c.fill();
    }

    // 남은 시간 게이지
    if (ev.kind === 'karen') {
      c.fillStyle = 'rgba(0,0,0,.35)';
      rr(c, -16, 44, 32, 4, 2); c.fill();
      c.fillStyle = '#FFD45E';
      rr(c, -16, 44, 32 * (ev.hits / ev.need), 4, 2); c.fill();
    }
    c.restore();
  };

  /* ------------------------------ 파티클 그리기 ------------------------------ */
  Scene.prototype.drawParticles = function (c) {
    for (var i = 0; i < this.particles.length; i++) {
      var p = this.particles[i];
      var k = 1 - p.life / p.max;
      c.save();
      c.globalAlpha = clamp(k * 1.4, 0, 1);
      c.translate(p.x, p.y);
      c.rotate(p.rot);
      if (p.type === 'coin') {
        var r = p.size * .55;
        c.fillStyle = '#F4B93A';
        c.beginPath(); c.ellipse(0, 0, r, r * (.55 + .45 * Math.abs(Math.cos(p.rot))), 0, 0, TAU); c.fill();
        c.strokeStyle = '#C98A18'; c.lineWidth = .8; c.stroke();
        c.fillStyle = '#FFE9A8';
        c.beginPath(); c.ellipse(-r * .2, -r * .25, r * .3, r * .18, 0, 0, TAU); c.fill();
      } else if (p.type === 'bill') {
        var w = p.size * 1.15, h = w * .52;
        c.fillStyle = '#7FCBA1';
        rr(c, -w / 2, -h / 2, w, h, 1.2); c.fill();
        c.strokeStyle = '#4E9A72'; c.lineWidth = .8; c.stroke();
        c.fillStyle = 'rgba(255,255,255,.55)';
        c.beginPath(); c.arc(0, 0, w * .16, 0, TAU); c.fill();
      } else if (p.type === 'heart') {
        c.fillStyle = '#FF8FA8';
        var s = p.size;
        c.beginPath();
        c.moveTo(0, s * .3);
        c.bezierCurveTo(-s, -s * .3, -s * .5, -s, 0, -s * .35);
        c.bezierCurveTo(s * .5, -s, s, -s * .3, 0, s * .3);
        c.fill();
      } else if (p.type === 'star') {
        c.fillStyle = p.color || '#FFD45E';
        var r2 = p.size * .6;
        c.beginPath();
        for (var a = 0; a < 8; a++) {
          var ang = a * Math.PI / 4;
          var rad = a % 2 ? r2 * .38 : r2;
          var px = Math.cos(ang) * rad, py = Math.sin(ang) * rad;
          if (a === 0) c.moveTo(px, py); else c.lineTo(px, py);
        }
        c.closePath(); c.fill();
      } else {
        c.fillStyle = p.color || '#FFC94A';
        c.fillRect(-p.size / 2, -p.size / 3, p.size, p.size * .66);
      }
      c.restore();
    }
  };

  Scene.prototype.drawFloats = function (c) {
    for (var i = 0; i < this.floats.length; i++) {
      var f = this.floats[i];
      var k = f.life / f.max;
      c.save();
      c.globalAlpha = k < .15 ? k / .15 : (1 - k) * .95;
      c.font = f.size + 'px ' + FONT;
      c.textAlign = 'center';
      c.lineWidth = 3.4;
      c.strokeStyle = 'rgba(40,26,6,.65)';
      c.strokeText(f.text, f.x, f.y);
      c.fillStyle = f.color;
      c.fillText(f.text, f.x, f.y);
      c.restore();
    }
  };

  Scene.prototype.destroy = function () {
    cancelAnimationFrame(this._raf);
    this.canvas.removeEventListener('pointerdown', this._onDown);
  };

  /* ===================================================================== */
  window.KTArt = {
    Scene: Scene,
    STAGE_NAMES: STAGE_NAMES,
    STAGE_LONG: STAGE_LONG,
    create: function (canvas, opts) { return new Scene(canvas, opts); }
  };
})();
