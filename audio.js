/*!
 * 1평 리어카 → 100층 빌딩주 — Web Audio 효과음
 * 외부 음원 없이 오실레이터·노이즈로 합성한다.
 */
(function () {
  'use strict';

  var AC = window.AudioContext || window.webkitAudioContext;
  var ctx = null, master = null, muted = false;
  var lastTapAt = 0, tapStep = 0;

  var MUTE_KEY = 'ktycoon.mute';

  try { muted = localStorage.getItem(MUTE_KEY) === '1'; } catch (e) {}

  function ensure() {
    if (!AC) return null;
    if (!ctx) {
      try {
        ctx = new AC();
        master = ctx.createGain();
        master.gain.value = muted ? 0 : 0.9;
        master.connect(ctx.destination);
      } catch (e) { ctx = null; }
    }
    if (ctx && ctx.state === 'suspended') { try { ctx.resume(); } catch (e) {} }
    return ctx;
  }

  function now() { return ctx ? ctx.currentTime : 0; }

  function env(g, t0, a, d, vol) {
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.exponentialRampToValueAtTime(Math.max(0.0002, vol), t0 + a);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + a + d);
  }

  /** 단일 톤 */
  function tone(o) {
    if (!ensure() || muted) return;
    o = o || {};
    var t0 = now() + (o.delay || 0);
    var dur = o.dur || 0.12;
    var osc = ctx.createOscillator();
    var g = ctx.createGain();
    var vol = o.vol == null ? 0.16 : o.vol;
    osc.type = o.type || 'sine';
    osc.frequency.setValueAtTime(o.f, t0);
    if (o.to) osc.frequency.exponentialRampToValueAtTime(Math.max(30, o.to), t0 + dur);
    env(g, t0, o.a || 0.005, dur, vol);
    if (o.filter) {
      var bp = ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.value = o.filter;
      bp.Q.value = o.q || 1;
      osc.connect(bp); bp.connect(g);
    } else {
      osc.connect(g);
    }
    g.connect(master);
    osc.start(t0);
    osc.stop(t0 + dur + 0.06);
  }

  /** 노이즈 버스트 (쉬익/박수/레지스터) */
  function noise(o) {
    if (!ensure() || muted) return;
    o = o || {};
    var t0 = now() + (o.delay || 0);
    var dur = o.dur || 0.16;
    var len = Math.max(1, Math.floor(ctx.sampleRate * dur));
    var buf = ctx.createBuffer(1, len, ctx.sampleRate);
    var d = buf.getChannelData(0);
    for (var i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / len);
    var src = ctx.createBufferSource();
    src.buffer = buf;
    var f = ctx.createBiquadFilter();
    f.type = o.type || 'highpass';
    f.frequency.setValueAtTime(o.f || 3000, t0);
    if (o.to) f.frequency.exponentialRampToValueAtTime(o.to, t0 + dur);
    f.Q.value = o.q || 0.7;
    var g = ctx.createGain();
    env(g, t0, o.a || 0.004, dur, o.vol == null ? 0.1 : o.vol);
    src.connect(f); f.connect(g); g.connect(master);
    src.start(t0);
  }

  var api = {
    unlock: function () {
      ensure();
      // iOS 무음 스위치 우회용 무음 재생
      if (ctx && ctx.state === 'running') {
        try {
          var b = ctx.createBuffer(1, 1, 22050);
          var s = ctx.createBufferSource();
          s.buffer = b; s.connect(master); s.start(0);
        } catch (e) {}
      }
    },
    muted: function () { return muted; },
    setMuted: function (m) {
      muted = !!m;
      try { localStorage.setItem(MUTE_KEY, muted ? '1' : '0'); } catch (e) {}
      if (master) master.gain.value = muted ? 0 : 0.9;
      if (!muted) api.unlock();
      return muted;
    },
    /** 탭/판매음 — 연타하면 음이 살짝 올라간다 */
    tap: function (pitch) {
      var t = Date.now();
      if (t - lastTapAt > 900) tapStep = 0;
      lastTapAt = t;
      tapStep = Math.min(6, tapStep + 1);
      var f = 1180 + tapStep * 55 + (pitch || 0);
      tone({ f: f, to: f * 1.5, dur: 0.075, type: 'triangle', vol: 0.13 });
      tone({ f: f * 2, to: f * 2.4, dur: 0.05, type: 'sine', vol: 0.07, delay: 0.02 });
      noise({ dur: 0.05, f: 5200, vol: 0.035 });
    },
    serve: function () {
      tone({ f: 880, to: 1320, dur: 0.1, type: 'sine', vol: 0.09 });
      tone({ f: 1320, to: 1760, dur: 0.08, type: 'triangle', vol: 0.06, delay: 0.05 });
    },
    coin: function () {
      tone({ f: 1568, dur: 0.06, type: 'square', vol: 0.055 });
      tone({ f: 2093, dur: 0.1, type: 'square', vol: 0.05, delay: 0.06 });
    },
    buy: function () {
      noise({ dur: 0.09, f: 1800, to: 700, vol: 0.09, type: 'bandpass', q: 1.2 });
      tone({ f: 660, dur: 0.08, type: 'square', vol: 0.09 });
      tone({ f: 990, dur: 0.12, type: 'square', vol: 0.09, delay: 0.07 });
      tone({ f: 1320, dur: 0.16, type: 'triangle', vol: 0.1, delay: 0.14 });
    },
    error: function () {
      tone({ f: 220, to: 150, dur: 0.16, type: 'sawtooth', vol: 0.07 });
    },
    fever: function () {
      var notes = [523, 659, 784, 1047, 1319, 1568];
      for (var i = 0; i < notes.length; i++) {
        tone({ f: notes[i], dur: 0.16, type: 'square', vol: 0.075, delay: i * 0.055 });
        tone({ f: notes[i] * 2, dur: 0.1, type: 'sine', vol: 0.045, delay: i * 0.055 + 0.01 });
      }
      noise({ dur: 0.5, f: 900, to: 6000, vol: 0.05, type: 'bandpass' });
    },
    feverTick: function () {
      tone({ f: 1760, dur: 0.05, type: 'sine', vol: 0.05 });
    },
    event: function () {
      tone({ f: 1046, dur: 0.1, type: 'sine', vol: 0.09 });
      tone({ f: 1318, dur: 0.14, type: 'sine', vol: 0.08, delay: 0.09 });
      tone({ f: 1568, dur: 0.18, type: 'triangle', vol: 0.06, delay: 0.18 });
    },
    kick: function () {
      tone({ f: 160, to: 60, dur: 0.16, type: 'sine', vol: 0.2 });
      noise({ dur: 0.14, f: 900, to: 300, vol: 0.1, type: 'lowpass' });
      tone({ f: 880 }, 0);
      tone({ f: 1174, dur: 0.1, type: 'square', vol: 0.07, delay: 0.14 });
      tone({ f: 1568, dur: 0.12, type: 'square', vol: 0.07, delay: 0.2 });
    },
    jackpot: function () {
      var notes = [659, 880, 1046, 1318, 1760];
      for (var i = 0; i < notes.length; i++) {
        tone({ f: notes[i], dur: 0.22, type: 'triangle', vol: 0.09, delay: i * 0.07 });
      }
      noise({ dur: 0.6, f: 4000, vol: 0.06, delay: 0.1 });
    },
    stageUp: function () {
      var notes = [523, 659, 784, 1046, 1318];
      for (var i = 0; i < notes.length; i++) {
        tone({ f: notes[i], dur: 0.3, type: 'square', vol: 0.08, delay: i * 0.12 });
        tone({ f: notes[i] * 1.5, dur: 0.22, type: 'triangle', vol: 0.05, delay: i * 0.12 + 0.02 });
      }
      noise({ dur: 0.9, f: 1200, to: 7000, vol: 0.05, delay: 0.35, type: 'bandpass' });
    },
    offline: function () {
      tone({ f: 392, dur: 0.24, type: 'sine', vol: 0.09 });
      tone({ f: 523, dur: 0.26, type: 'sine', vol: 0.08, delay: 0.14 });
      tone({ f: 659, dur: 0.3, type: 'triangle', vol: 0.06, delay: 0.28 });
    },
    click: function () {
      tone({ f: 720, dur: 0.035, type: 'square', vol: 0.045 });
    },
    nope: function () {
      tone({ f: 300, to: 240, dur: 0.09, type: 'triangle', vol: 0.05 });
    }
  };

  window.KTSound = api;
})();
