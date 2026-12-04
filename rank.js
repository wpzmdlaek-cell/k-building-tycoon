/*!
 * 1평 리어카 → 100층 빌딩주 — 실시간 재벌 순위표
 *
 * 저장소: jsonstorage.com (가입·로그인 없는 공용 JSON 스토리지, CORS 허용)
 *   GET  /{id}          공개 읽기
 *   PUT  /{id}          X-Bin-Key 필요
 * GitHub Pages 같은 정적 호스팅에서 서버 없이 동작한다.
 * 쓰기 키가 클라이언트에 포함되므로 읽기→합치기→쓰기와 값 검증으로 기존 기록을 지킨다.
 */
(function () {
  'use strict';

  var API = {
    base: 'https://jsonstorage.com',
    id: 'ZV0O-ynIlHLwf6',
    key: 'Ci6Tj3olm2eqEgpMRRQWkP-2LT-bXxNZ',
    timeout: 9000
  };

  var TOP_SHOW = 20;
  var MAX_KEEP = 100;
  var MAX_SCORE = 1e15;
  var MAX_NICK = 10;
  var POLL_MS = 20000;

  var STAGE_SHORT = ['리어', '포장마차', '동네맛집', '루프탑', '본사', '100층'];

  var cfg = {
    getNick: function () { return ''; },
    getScore: function () { return 0; },
    getStage: function () { return 1; },
    onNeedNick: null
  };

  var el = {}, mine = { name: '', score: 0 };
  var pollTimer = null, busy = false, lastList = [], lastErr = null;

  function $(id) { return document.getElementById(id); }

  function lsGet(k, d) { try { var v = localStorage.getItem(k); return v == null ? d : v; } catch (e) { return d; } }

  function cleanNick(raw) {
    var s = String(raw == null ? '' : raw).replace(/[^0-9A-Za-z\uAC00-\uD7A3\u3131-\u318E _.\-·]/g, '');
    s = s.replace(/\s+/g, ' ').replace(/^[\s._\-·]+|[\s._\-·]+$/g, '');
    return s.slice(0, MAX_NICK);
  }

  var BAD = ['시발', '씨발', '시팔', '씨팔', 'ㅅㅂ', 'ㅆㅂ', '병신', '븅신', '지랄', '좆', '좃', 'ㅈㄹ',
    '개새끼', '새끼', '미친놈', '미친년', '엠창', '창녀', '걸레', '야동', '섹스', '자위', '후장', '똘추',
    '니미', '애미', '애비', '김치녀', '한남', 'fuck', 'shit', 'bitch', 'asshole', 'dick', 'pussy', 'nigga',
    'rape', 'porn', 'admin', '운영자', '시스템'];
  var BAD_EXACT = ['보지', '자지', 'sex', '죽어', '뒤져'];

  function hasBad(nick) {
    var low = nick.toLowerCase().replace(/\s+/g, '');
    for (var i = 0; i < BAD.length; i++) if (low.indexOf(BAD[i]) >= 0) return true;
    for (var j = 0; j < BAD_EXACT.length; j++) if (low === BAD_EXACT[j]) return true;
    return false;
  }

  function validateNick(raw) {
    var n = cleanNick(raw);
    if (!n) return '닉네임을 입력해 주세요';
    if (n.length < 2) return '닉네임은 2자 이상으로 해주세요';
    if (hasBad(n)) return '사용할 수 없는 닉네임이에요';
    return '';
  }

  var NICK_A = ['붕어빵', '리어카', '골목', '야시장', '황금', '빌딩', '달인', '왕손', '행운', '전설'];
  var NICK_B = ['사장', 'CEO', '대표', '주인', '큰손', '부자'];

  function randomNick() {
    var a = NICK_A[(Math.random() * NICK_A.length) | 0];
    var b = NICK_B[(Math.random() * NICK_B.length) | 0];
    var n = String(10 + ((Math.random() * 90) | 0));
    var s = (a + b + n).slice(0, MAX_NICK);
    return s;
  }

  function fmt(n) {
    n = Math.floor(Math.max(0, Number(n) || 0));
    if (n < 10000) return String(n).replace(/\B(?=(\d{3})+(?!\d))/g, ',');
    var u = [[1e16, '경'], [1e12, '조'], [1e8, '억'], [1e4, '만']];
    for (var i = 0; i < u.length; i++) {
      if (n >= u[i][0]) {
        var v = n / u[i][0];
        var s = v >= 100 ? String(Math.floor(v)).replace(/\B(?=(\d{3})+(?!\d))/g, ',')
          : (Math.round(v * 10) / 10).toFixed(1).replace(/\.0$/, '');
        return s + u[i][1];
      }
    }
    return String(n);
  }

  function fmtDate(t) {
    if (!t) return '-';
    var d = new Date(t);
    if (isNaN(d.getTime())) return '-';
    var mm = d.getMonth() + 1, dd = d.getDate();
    return (mm < 10 ? '0' : '') + mm + '.' + (dd < 10 ? '0' : '') + dd;
  }

  function ago(ts) {
    if (!ts) return '';
    var s = Math.max(0, Math.round((Date.now() - ts) / 1000));
    if (s < 10) return '방금 갱신';
    if (s < 60) return s + '초 전 갱신';
    var m = Math.round(s / 60);
    if (m < 60) return m + '분 전 갱신';
    return Math.round(m / 60) + '시간 전 갱신';
  }

  /* ------------------------------ 서버 ------------------------------ */
  function req(method, url, body) {
    var ctrl = ('AbortController' in window) ? new AbortController() : null;
    var opt = { method: method, cache: 'no-store', headers: {} };
    if (body != null) {
      opt.headers['Content-Type'] = 'application/json';
      opt.body = body;
    }
    if (method === 'PUT') opt.headers['X-Bin-Key'] = API.key;
    if (ctrl) opt.signal = ctrl.signal;
    var timer = setTimeout(function () { if (ctrl) ctrl.abort(); }, API.timeout);
    return fetch(url, opt).then(function (res) {
      clearTimeout(timer);
      if (!res.ok) { var e = new Error('HTTP ' + res.status); e.status = res.status; throw e; }
      return res.json().catch(function () { return null; });
    }, function () {
      clearTimeout(timer);
      var e = new Error('network'); e.status = 0; throw e;
    });
  }

  function readBoard() {
    return req('GET', API.base + '/' + API.id + '?t=' + Date.now()).then(normalize);
  }

  function writeBoard(list) {
    return req('PUT', API.base + '/' + API.id, JSON.stringify({ v: 1, u: Date.now(), s: list }));
  }

  function sortList(a) {
    a.sort(function (x, y) {
      if (y.s !== x.s) return y.s - x.s;
      if (x.t !== y.t) return x.t - y.t;
      return x.n < y.n ? -1 : (x.n > y.n ? 1 : 0);
    });
    return a;
  }

  function normalize(raw) {
    var out = [], seen = {}, src = (raw && Array.isArray(raw.s)) ? raw.s : [];
    for (var i = 0; i < src.length; i++) {
      var e = src[i];
      if (!e || typeof e.n !== 'string') continue;
      var n = cleanNick(e.n);
      if (!n || n.length < 2 || hasBad(n)) continue;
      var s = Math.round(Number(e.s));
      if (!isFinite(s) || s <= 0 || s > MAX_SCORE) continue;
      var st = Math.round(Number(e.i));
      if (!(st >= 0 && st <= 5)) st = 0;
      var t = Number(e.t);
      if (!isFinite(t) || t <= 0) t = 0;
      var key = n.toLowerCase();
      if (seen[key] != null) {
        if (out[seen[key]].s >= s) continue;
        out[seen[key]] = { n: n, s: s, i: st, t: t };
        continue;
      }
      seen[key] = out.length;
      out.push({ n: n, s: s, i: st, t: t });
    }
    return sortList(out);
  }

  function merge(list, entry) {
    var key = entry.n.toLowerCase(), copy = list.slice();
    for (var i = 0; i < copy.length; i++) {
      if (copy[i].n.toLowerCase() !== key) continue;
      if (copy[i].s >= entry.s) return { list: sortList(copy), improved: false, best: copy[i] };
      copy[i] = entry;
      return { list: sortList(copy).slice(0, MAX_KEEP), improved: true, best: entry };
    }
    copy.push(entry);
    return { list: sortList(copy).slice(0, MAX_KEEP), improved: true, best: entry };
  }

  function indexOf(list, entry) {
    for (var i = 0; i < list.length; i++) {
      if (list[i].n.toLowerCase() === entry.n.toLowerCase() && list[i].s >= entry.s) return i;
    }
    return -1;
  }

  function submit(nick, score, stage) {
    var clean = cleanNick(nick);
    var err = validateNick(clean);
    if (err) return Promise.reject({ ok: false, status: -1, message: err });
    var s = Math.round(Number(score));
    if (!isFinite(s) || s <= 0) return Promise.reject({ ok: false, status: -1, message: '점수가 없어요' });
    var entry = { n: clean, s: s, i: clampInt(stage, 0, 5), t: Date.now() };
    var attempt = 0;

    function once() {
      attempt++;
      return readBoard().then(function (list) {
        var m = merge(list, entry);
        return writeBoard(m.list).then(function () {
          return readBoard().then(function (after) {
            var idx = indexOf(after, entry);
            if (idx < 0) {
              if (attempt < 3) return once();
              throw { ok: false, status: -2, message: '확인 실패' };
            }
            return { ok: true, rank: idx + 1, total: after.length, improved: m.improved, best: m.best, list: after, entry: entry };
          });
        });
      }, function (e) {
        if (e && e.status === 0 && attempt < 2) return once();
        throw e;
      });
    }

    return once().catch(function (e) {
      if (e && e.ok === false) throw e;
      var st = e && e.status;
      throw { ok: false, status: st == null ? -1 : st, message: st === 404 ? '보드가 초기화됐어요' : '연결 실패' };
    });
  }

  function clampInt(v, a, b) {
    v = Math.round(Number(v) || 0);
    return v < a ? a : (v > b ? b : v);
  }

  /* ------------------------------ 화면 ------------------------------ */
  function ready() {
    el.modal = $('rankModal');
    el.list = $('rankList');
    el.status = $('rankStatus');
    el.foot = $('rankFoot');
    el.meName = $('rankMeName');
    el.meScore = $('rankMeScore');
    el.submit = $('btnRankSubmit');
    el.refresh = $('btnRankRefresh');
    el.close = $('btnRankClose');

    if (el.refresh) el.refresh.addEventListener('click', function () { refresh(true); });
    if (el.close) el.close.addEventListener('click', function () { close(); });
    if (el.submit) el.submit.addEventListener('click', function () {
      var nick = cleanNick(cfg.getNick());
      if (validateNick(nick)) {
        if (cfg.onNeedNick) cfg.onNeedNick();
        return;
      }
      manualSubmit(nick);
    });
  }

  function setMine(m) {
    mine.name = m && m.name ? m.name : cfg.getNick();
    mine.score = m && m.score ? m.score : cfg.getScore();
    if (el.meName) el.meName.textContent = mine.name || '사장님';
    if (el.meScore) el.meScore.textContent = mine.score ? fmt(mine.score) + '원' : '0원';
  }

  function stateBox(text, cls) {
    var d = document.createElement('div');
    d.className = 'rank-state' + (cls ? ' ' + cls : '');
    d.textContent = text;
    return d;
  }

  function rows(list, offline) {
    el.list.innerHTML = '';
    if (!list.length) {
      el.list.appendChild(stateBox(offline ? '아직 이 기기에 저장된 기록이 없어요' : '아직 등록된 사장님이 없어요.\n첫 번째 빌딩주가 되어보세요!', 'rank-state--empty'));
      return;
    }
    var myKey = (mine.name || '').toLowerCase();
    for (var i = 0; i < list.length && i < TOP_SHOW; i++) {
      var e = list[i];
      var row = document.createElement('div');
      row.className = 'rank-row' + (i === 0 ? ' rank-row--top' : '') + (myKey && e.n.toLowerCase() === myKey ? ' is-me' : '');

      var no = document.createElement('span');
      no.className = 'rank-no' + (i < 3 ? ' rank-no--' + (i + 1) : '');
      no.textContent = String(i + 1);

      var main = document.createElement('div');
      main.className = 'rank-main';
      var name = document.createElement('b');
      name.className = 'rank-name';
      name.textContent = e.n;
      if (myKey && e.n.toLowerCase() === myKey) {
        var badge = document.createElement('span');
        badge.className = 'rank-me';
        badge.textContent = '나';
        name.appendChild(badge);
      }
      var meta = document.createElement('span');
      meta.className = 'rank-meta';
      meta.textContent = STAGE_SHORT[e.i] + ' · ' + fmtDate(e.t);
      main.appendChild(name);
      main.appendChild(meta);

      var sc = document.createElement('span');
      sc.className = 'rank-score';
      sc.textContent = fmt(e.s);

      row.appendChild(no); row.appendChild(main); row.appendChild(sc);
      el.list.appendChild(row);
    }
  }

  function refresh(manual) {
    if (!el.modal || !el.modal.classList.contains('is-open')) return;
    if (manual) el.status.textContent = '새로고침 중…';
    return readBoard().then(function (list) {
      lastList = list;
      lastErr = null;
      el.status.textContent = (list.length ? 'TOP ' + Math.min(list.length, TOP_SHOW) : '아직 기록 없음') + ' · ' + ago(Date.now());
      rows(list, false);
      el.foot.textContent = '총자산은 한 번이라도 달성한 최고 기록으로 올라가요 · 20초마다 자동 갱신';
    }).catch(function (e) {
      lastErr = e;
      var expired = e && e.status === 404;
      el.status.textContent = expired ? '순위표가 초기화됐어요' : '오프라인 · 이 기기 기록';
      el.foot.textContent = expired ? '보관 기간이 끝나 기록이 비었어요. 다시 등록해 보세요.' : '네트워크가 돌아오면 다시 불러와요';
      rows(normalize({ s: loadMine() }), true);
    });
  }

  function loadMine() {
    try {
      var arr = JSON.parse(lsGet('ktycoon.rank.mine', '[]'));
      return Array.isArray(arr) ? arr : [];
    } catch (e) { return []; }
  }

  function saveMine(entry) {
    var arr = loadMine(), key = entry.n.toLowerCase(), found = false;
    for (var i = 0; i < arr.length; i++) {
      if (arr[i] && arr[i].n && arr[i].n.toLowerCase() === key) {
        if (entry.s >= arr[i].s) arr[i] = entry;
        found = true;
        break;
      }
    }
    if (!found) arr.push(entry);
    arr.sort(function (a, b) { return b.s - a.s; });
    try { localStorage.setItem('ktycoon.rank.mine', JSON.stringify(arr.slice(0, 30))); } catch (e) {}
  }

  function manualSubmit(nick) {
    if (busy) return;
    busy = true;
    el.submit.disabled = true;
    el.submit.textContent = '등록 중…';
    submit(nick, cfg.getScore(), cfg.getStage()).then(function (res) {
      busy = false;
      el.submit.disabled = false;
      el.submit.textContent = '순위 등록';
      saveMine(res.entry);
      el.status.textContent = res.improved ? '🏆 ' + res.rank + '위에 등록됐어요!' : '📌 내 최고 기록이 유지 중이에요';
      rows(res.list, false);
      if (window.KTSound) window.KTSound.buy();
      setMine({ name: nick, score: Math.max(cfg.getScore(), res.best.s) });
    }).catch(function (e) {
      busy = false;
      el.submit.disabled = false;
      el.submit.textContent = '순위 등록';
      el.status.textContent = e && e.status === 0 ? '오프라인 · 이 기기에만 저장했어요' : (e && e.message) || '등록하지 못했어요';
      saveMine({ n: nick, s: Math.max(0, Math.round(cfg.getScore())), i: clampInt(cfg.getStage() - 1, 0, 5), t: Date.now() });
    });
  }

  function open(opts) {
    opts = opts || {};
    if (!el.modal) return;
    if (window.KTSound) window.KTSound.click();
    setMine({ name: opts.nick || cfg.getNick(), score: opts.score != null ? opts.score : cfg.getScore() });
    el.modal.classList.add('is-open');
    el.modal.setAttribute('aria-hidden', 'false');
    el.status.textContent = 'TOP 20 · 불러오는 중…';
    el.list.innerHTML = '';
    el.list.appendChild(stateBox('순위표를 불러오는 중…', 'rank-state--loading'));
    refresh(true);
    if (pollTimer) clearInterval(pollTimer);
    pollTimer = setInterval(function () { refresh(false); }, POLL_MS);
  }

  function close() {
    if (!el.modal) return;
    el.modal.classList.remove('is-open');
    el.modal.setAttribute('aria-hidden', 'true');
    if (pollTimer) { clearInterval(pollTimer); pollTimer = null; }
  }

  function init(c) {
    for (var k in c) if (Object.prototype.hasOwnProperty.call(c, k)) cfg[k] = c[k];
    setMine({ name: cfg.getNick(), score: cfg.getScore() });
  }

  window.KTycoonRank = {
    init: init,
    open: open,
    close: close,
    submit: submit,
    setMine: setMine,
    setNick: function (n) { mine.name = n; },
    cleanNick: cleanNick,
    validateNick: validateNick,
    randomNick: randomNick,
    fmt: fmt,
    _config: API,
    _read: readBoard
  };

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', ready);
  else ready();
})();
