/*!
 * 1평 리어카 → 100층 빌딩주 — 게임 로직
 */
(function () {
  'use strict';

  var $ = function (id) { return document.getElementById(id); };
  var clamp = function (v, a, b) { return v < a ? a : (v > b ? b : v); };
  var rnd = function (a, b) { return a + Math.random() * (b - a); };

  var SAVE_KEY = 'ktycoon.save.v1';
  var HINT_KEY = 'ktycoon.hint.v1';
  var OFFLINE_CAP = 12 * 3600;         // 최대 12시간
  var FEVER_MAX = 100;
  var FEVER_TIME = 10;                  // 10초
  var FEVER_MULT = 3;
  var FEVER_PER_TAP = 6;
  var FEVER_DECAY = 2.5;                // 초당 감소

  /* =====================================================================
   *  밸런스 데이터
   * ===================================================================== */
  var MENU = [
    { name: '붕어빵', icon: '🐟', price: 0, tap: 25, desc: '1평 리어카의 기본 메뉴' },
    { name: '삼겹살 세트', icon: '🥩', price: 12000, tap: 130, desc: '불맛 가득, 객단가 상승' },
    { name: '오마카세', icon: '🍣', price: 900000, tap: 1800, desc: '예약 손님만 받는 프리미엄' },
    { name: '글로벌 체인', icon: '🌍', price: 70000000, tap: 30000, desc: '전 세계가 내 메뉴를 먹는다' }
  ];

  var STAFF = [
    { name: '고양이 알바', icon: '🐱', base: 250, rate: 3, desc: '발 빠른 주문 접수 담당' },
    { name: '베테랑 주방장', icon: '👨‍🍳', base: 6000, rate: 30, desc: '손이 빨라 매출이 새지 않아요' },
    { name: 'AI 비서', icon: '🤖', base: 150000, rate: 380, desc: '주문·배달·재고를 자동 관리' },
    { name: '로봇 셰프', icon: '🦾', base: 3000000, rate: 5500, desc: '24시간 안 쉬는 주방' },
    { name: '전국 지점장', icon: '🧑‍💼', base: 60000000, rate: 90000, desc: '전국 매장을 혼자 총괄' }
  ];

  var ESTATE = [
    { name: '상가 1칸', icon: '🏬', base: 4000, rent: 8, desc: '작지만 내 명의의 첫 부동산' },
    { name: '오피스텔', icon: '🏨', base: 100000, rent: 150, desc: '월세가 꾸준히 들어와요' },
    { name: '꼬마빌딩', icon: '🏢', base: 2000000, rent: 2500, desc: '건물주 소리는 여기서부터' },
    { name: '강남 사옥', icon: '🏙️', base: 40000000, rent: 40000, desc: '주소만으로 신용이 달라진다' },
    { name: '100층 타워', icon: '🌆', base: 800000000, rent: 500000, desc: '하늘을 찌르는 임대 수익' }
  ];

  var STAGE_TAP = [1, 1.8, 3.2, 6, 11, 20];
  var STAGE_AUTO = [1, 1.6, 3, 5.5, 10, 16];
  var STAGE_COST = [0, 1000, 30000, 300000, 4000000, 25000000];
  var STAGE_TAG = ['첫 시작', '골목의 전설', '동네 명물', '핫플레이스', '전국 브랜드', '전설의 빌딩주'];

  var TAP_BASE_COST = 500;
  var TAP_COST_GROW = 1.5;
  var TAP_GAIN = 0.45;
  var STAFF_COST_GROW = 1.16;
  var ESTATE_COST_GROW = 1.42;

  /* 광고 슬롯 — 실제 SDK 연결 지점 */
  var AD_CONFIG = {
    enabled: true,
    bottomBanner: {
      enabled: true,
      sponsor: '',
      text: '사장님 가게를 더 크게 — 하단 배너 자리',
      html: ''          // 애드센스/애드핏 스크립트를 넣으면 이 영역이 교체된다
    },
    offlineDouble: { enabled: true, reward: true, provider: null },
    instantFever: { enabled: true, reward: true, provider: null },
    /* provider(placement, done) 를 구현하면 테스트 목업 대신 실제 광고가 재생된다 */
    provider: null
  };

  /* =====================================================================
   *  상태
   * ===================================================================== */
  var state = {
    cash: 0,
    peakAsset: 0,
    stage: 1,
    menu: 0,
    tapLv: 0,
    staff: [0, 0, 0, 0, 0],
    estate: [0, 0, 0, 0, 0],
    invested: { store: 0, estate: 0 },
    taps: 0,
    totalEarned: 0,
    fever: 0,
    nick: '',
    lastSeen: Date.now(),
    createdAt: Date.now(),
    bestStage: 1
  };

  var art = null, sound = window.KTSound;
  var feverUntil = 0, boostUntil = 0, boostKind = '';
  var nextEventAt = 0, eventCount = 0;
  var lastSave = 0, lastTick = 0, lastHud = 0;
  var lastRankAt = 0, lastRankScore = 0, rankBusy = false;
  var pendingOffline = 0, offlineClaimed = false;
  var activeModal = null;
  var tab = 'shop';
  var rowRefs = {};
  var hintHidden = false;
  var lastVibrate = 0;
  var adBusy = false;

  /* =====================================================================
   *  숫자/이름 유틸
   * ===================================================================== */
  function fmt(n) {
    n = Math.floor(Math.max(0, Number(n) || 0));
    if (n < 10000) return String(n).replace(/\B(?=(\d{3})+(?!\d))/g, ',');
    var units = [[1e16, '경'], [1e12, '조'], [1e8, '억'], [1e4, '만']];
    for (var i = 0; i < units.length; i++) {
      if (n >= units[i][0]) {
        var v = n / units[i][0];
        var s = v >= 100 ? String(Math.floor(v)).replace(/\B(?=(\d{3})+(?!\d))/g, ',')
          : (Math.round(v * 10) / 10).toFixed(1).replace(/\.0$/, '');
        return s + units[i][1];
      }
    }
    return String(n);
  }
  function won(n) { return fmt(n) + '원'; }

  function staffCost(i) { return Math.round(STAFF[i].base * Math.pow(STAFF_COST_GROW, state.staff[i])); }
  function estateCost(i) { return Math.round(ESTATE[i].base * Math.pow(ESTATE_COST_GROW, state.estate[i])); }
  function tapCost() { return Math.round(TAP_BASE_COST * Math.pow(TAP_COST_GROW, state.tapLv)); }
  function tapMult() { return 1 + TAP_GAIN * state.tapLv; }

  function staffRate() {
    var s = 0;
    for (var i = 0; i < STAFF.length; i++) s += STAFF[i].rate * state.staff[i];
    return s;
  }
  function rentRate() {
    var s = 0;
    for (var i = 0; i < ESTATE.length; i++) s += ESTATE[i].rent * state.estate[i];
    return s;
  }
  function autoPerSec() { return (staffRate() + rentRate()) * STAGE_AUTO[state.stage - 1]; }

  function isFever() { return performance.now() < feverUntil; }
  function isBoost() { return performance.now() < boostUntil; }

  function tapValue() {
    var v = MENU[state.menu].tap * tapMult() * STAGE_TAP[state.stage - 1];
    if (isFever()) v *= FEVER_MULT;
    if (isBoost()) v *= 5;
    return Math.max(1, Math.round(v));
  }

  function totalAsset() {
    return Math.floor(state.cash + state.invested.store + state.invested.estate);
  }

  function addCash(v) {
    state.cash += v;
    state.totalEarned += v;
    var ta = totalAsset();
    if (ta > state.peakAsset) state.peakAsset = ta;
  }

  /* =====================================================================
   *  저장 / 불러오기
   * ===================================================================== */
  function save() {
    state.lastSeen = Date.now();
    try { localStorage.setItem(SAVE_KEY, JSON.stringify(state)); } catch (e) {}
    lastSave = Date.now();
  }

  function load() {
    try {
      var raw = localStorage.getItem(SAVE_KEY);
      if (!raw) return false;
      var o = JSON.parse(raw);
      if (!o || typeof o !== 'object') return false;
      state.cash = Math.max(0, Number(o.cash) || 0);
      state.peakAsset = Math.max(0, Number(o.peakAsset) || 0);
      state.stage = clamp(Math.round(Number(o.stage) || 1), 1, 6);
      state.menu = clamp(Math.round(Number(o.menu) || 0), 0, MENU.length - 1);
      state.tapLv = Math.max(0, Math.round(Number(o.tapLv) || 0));
      state.taps = Math.max(0, Number(o.taps) || 0);
      state.totalEarned = Math.max(0, Number(o.totalEarned) || 0);
      state.nick = String(o.nick || '');
      state.createdAt = Number(o.createdAt) || Date.now();
      state.lastSeen = Number(o.lastSeen) || Date.now();
      state.bestStage = clamp(Math.round(Number(o.bestStage) || state.stage), 1, 6);
      state.invested = {
        store: Math.max(0, Number(o.invested && o.invested.store) || 0),
        estate: Math.max(0, Number(o.invested && o.invested.estate) || 0)
      };
      if (Array.isArray(o.staff)) for (var i = 0; i < 5; i++) state.staff[i] = Math.max(0, Math.round(Number(o.staff[i]) || 0));
      if (Array.isArray(o.estate)) for (var j = 0; j < 5; j++) state.estate[j] = Math.max(0, Math.round(Number(o.estate[j]) || 0));
      return true;
    } catch (e) { return false; }
  }

  /* =====================================================================
   *  화면 갱신
   * ===================================================================== */
  function refreshHud(force) {
    var now = performance.now();
    if (!force && now - lastHud < 180) return;
    lastHud = now;

    $('cashText').textContent = won(state.cash);
    $('incomeText').textContent = '+' + fmt(autoPerSec()) + '원/초';
    $('assetText').textContent = won(state.peakAsset || totalAsset());
    $('stageName').textContent = KTArt.STAGE_NAMES[state.stage - 1];
    $('nickText').textContent = (state.nick || '사장님') + ' ✎';
    $('hudBadge').textContent = String(state.stage);

    // 다음 단계 진행률
    if (tab === 'shop') {
      if (state.stage >= 6) $('panelSub').textContent = '최종 단계 · 탭 ' + won(tapValue());
      else if (state.cash >= STAGE_COST[state.stage]) $('panelSub').textContent = '지금 승급 가능!';
      else $('panelSub').textContent = '다음 단계까지 ' + won(STAGE_COST[state.stage] - state.cash);
    }
    updateFeverUI(now);
    refreshCards();
  }

  function popCash() {
    var el = $('cashText');
    el.classList.remove('pop');
    void el.offsetWidth;
    el.classList.add('pop');
  }

  function updateFeverUI(now) {
    var pct, on = isFever();
    if (on) {
      pct = clamp((feverUntil - now) / (FEVER_TIME * 1000), 0, 1);
      state.fever = pct * 100;
    } else {
      pct = state.fever / FEVER_MAX;
    }
    $('feverFill').style.width = (pct * 100).toFixed(1) + '%';
    var label = $('feverPct');
    if (on) {
      label.textContent = Math.ceil((feverUntil - now) / 1000) + '초 ×3';
    } else {
      label.textContent = Math.floor(state.fever) + '%';
    }
    $('feverWrap').classList.toggle('is-hot', on);
    if (art) art.setFever(on, pct);
    var b = $('btnFeverAd');
    if (b) b.style.display = on ? 'none' : 'grid';
  }

  function toast(msg, ms) {
    var el = $('toast');
    el.textContent = msg;
    el.classList.add('show');
    clearTimeout(toast._t);
    toast._t = setTimeout(function () { el.classList.remove('show'); }, ms || 1900);
  }

  function banner(text) {
    var el = $('stageBanner');
    el.textContent = text;
    el.classList.remove('show');
    void el.offsetWidth;
    el.classList.add('show');
  }

  function vibrate(ms) {
    var t = Date.now();
    if (t - lastVibrate < 45) return;
    lastVibrate = t;
    if (navigator.vibrate) { try { navigator.vibrate(ms); } catch (e) {} }
  }

  /* =====================================================================
   *  카드 패널
   * ===================================================================== */
  function cardRow(id, icon, name, lv, desc, small, price, cls) {
    var d = document.createElement('div');
    d.className = 'card' + (cls ? ' ' + cls : '');
    d.dataset.id = id;
    d.innerHTML =
      '<div class="card__ico">' + icon + '</div>' +
      '<div class="card__body">' +
        '<div class="card__name">' + name + (lv != null ? '<span class="card__lv">' + lv + '</span>' : '') + '</div>' +
        '<div class="card__desc">' + desc + '</div>' +
      '</div>' +
      '<button class="card__buy"><small>' + small + '</small><span class="price">' + price + '</span></button>';
    var btn = d.querySelector('.card__buy');
    btn.addEventListener('click', function () { buy(id, btn); });
    return d;
  }

  function noteRow(html) {
    var d = document.createElement('div');
    d.className = 'note';
    d.innerHTML = html;
    return d;
  }

  function buildPanel() {
    var box = $('panelScroll');
    var keepScroll = box.scrollTop;
    box.innerHTML = '';
    rowRefs = {};

    if (tab === 'shop') {
      $('panelTitle').textContent = '가게 업그레이드';
      if (state.stage >= 6) $('panelSub').textContent = '최종 단계 · 탭 ' + won(tapValue());
      else if (state.cash >= STAGE_COST[state.stage]) $('panelSub').textContent = '지금 승급 가능!';
      else $('panelSub').textContent = '다음 단계까지 ' + won(STAGE_COST[state.stage] - state.cash);

      // 메뉴
      var nextMenu = state.menu + 1;
      if (nextMenu < MENU.length) {
        var m = MENU[nextMenu];
        var row = cardRow('menu', m.icon, '메뉴: ' + m.name, '객단가',
          m.desc + ' · 탭 <b>' + won(m.tap) + '</b>', '메뉴 변경', won(m.price));
        box.appendChild(row);
        rowRefs.menu = row.querySelector('.card__buy');
      } else {
        var row2 = cardRow('menuMax', MENU[state.menu].icon, '메뉴: ' + MENU[state.menu].name, '최고급',
          '더 올릴 메뉴가 없어요 · 탭 <b>' + won(tapValue()) + '</b>', '완료', 'MAX', 'card--max');
        box.appendChild(row2);
        rowRefs.menu = row2.querySelector('.card__buy');
      }

      // 터치 배율
      var tr = cardRow('tap', '👆', '터치 배율', 'Lv.' + state.tapLv,
        '탭 매출 ×' + tapMult().toFixed(2) + ' · 다음 <b>×' + (tapMult() + TAP_GAIN).toFixed(2) + '</b>',
        '강화', won(tapCost()));
      box.appendChild(tr);
      rowRefs.tap = tr.querySelector('.card__buy');

      // 가게 승급
      if (state.stage < 6) {
        var ns = state.stage + 1;
        var st = cardRow('stage', ['🏪', '🏮', '🏠', '🌇', '🏢', '🌟'][state.stage - 1],
          '가게 승급: ' + KTArt.STAGE_NAMES[ns - 1], (ns) + '단계',
          '무대가 바뀝니다 · 탭 ×' + STAGE_TAP[ns - 1] + ' · 자동 ×' + STAGE_AUTO[ns - 1],
          '승급', won(STAGE_COST[state.stage]), 'card--stage');
        box.appendChild(st);
        rowRefs.stage = st.querySelector('.card__buy');
      } else {
        var stMax = cardRow('stageMax', '🌟', '100층 황금 빌딩', '완성',
          '전설의 빌딩주 · 탭 <b>' + won(tapValue()) + '</b>', '완료', 'MAX', 'card--stage card--max');
        box.appendChild(stMax);
        rowRefs.stage = stMax.querySelector('.card__buy');
      }

      box.appendChild(noteRow(
        '탭 매출 <b>' + won(tapValue()) + '</b> · 자동 매출 <b>' + won(autoPerSec()) + '/초</b>' +
        (isFever() ? ' · <span class="hot">🔥 피버 ×3</span>' : '') +
        (isBoost() ? ' · <span class="hot">🎥 유튜버 ×5</span>' : '')
      ));
    }

    if (tab === 'staff') {
      $('panelTitle').textContent = '알바 고용 (자동 매출)';
      $('panelSub').textContent = '초당 ' + won(autoPerSec());
      for (var i = 0; i < STAFF.length; i++) {
        var s = STAFF[i];
        var lv = state.staff[i];
        var rate = s.rate * lv;
        var desc = lv > 0
          ? '+' + won(rate) + '/초 · 다음 <b>+' + won(s.rate) + '/초</b>'
          : s.desc + ' · <b>+' + won(s.rate) + '/초</b>';
        var row = cardRow('staff' + i, s.icon, s.name, lv > 0 ? 'Lv.' + lv : '미고용', desc,
          lv > 0 ? 'Lv.UP' : '고용', won(staffCost(i)));
        box.appendChild(row);
        rowRefs['staff' + i] = row.querySelector('.card__buy');
      }
      box.appendChild(noteRow('알바·지점장은 가게 단계 배율 <b>×' + STAGE_AUTO[state.stage - 1] + '</b>을 받아요. 초당 <b>' + won(autoPerSec()) + '</b>'));
    }

    if (tab === 'estate') {
      $('panelTitle').textContent = '부동산 투자';
      $('panelSub').textContent = '부동산 ' + won(state.invested.estate);
      for (var k = 0; k < ESTATE.length; k++) {
        var e = ESTATE[k];
        var elv = state.estate[k];
        var rent = e.rent * elv;
        var desc = elv > 0
          ? '임대 +' + won(rent) + '/초 · 다음 <b>+' + won(e.rent) + '/초</b>'
          : e.desc + ' · <b>+' + won(e.rent) + '/초</b>';
        var row = cardRow('estate' + k, e.icon, e.name, elv > 0 ? elv + '채' : '미보유', desc,
          elv > 0 ? '매입' : '매입', won(estateCost(k)));
        box.appendChild(row);
        rowRefs['estate' + k] = row.querySelector('.card__buy');
      }
      box.appendChild(noteRow('건물 가치는 총자산에 그대로 잡혀요 · 현재 부동산 <b>' + won(state.invested.estate) + '</b> · 임대 <b>' + won(rentRate() * STAGE_AUTO[state.stage - 1]) + '/초</b>'));
    }

    box.scrollTop = keepScroll;
  }

  function markBtn(btn, cost, max) {
    if (!btn) return;
    btn.classList.remove('is-poor');
    if (max) { btn.classList.add('is-max'); return; }
    if (cost > state.cash) btn.classList.add('is-poor');
  }

  function refreshCards() {
    if (!rowRefs) return;
    if (rowRefs.menu) {
      var next = state.menu + 1;
      markBtn(rowRefs.menu, next < MENU.length ? MENU[next].price : 0, next >= MENU.length);
      var p = rowRefs.menu.querySelector('.price');
      if (p && next < MENU.length) p.textContent = won(MENU[next].price);
    }
    if (rowRefs.tap) {
      markBtn(rowRefs.tap, tapCost());
      var pt = rowRefs.tap.querySelector('.price');
      if (pt) pt.textContent = won(tapCost());
    }
    if (rowRefs.stage) {
      var sc = state.stage < 6 ? STAGE_COST[state.stage] : 0;
      markBtn(rowRefs.stage, sc, state.stage >= 6);
      var ps = rowRefs.stage.querySelector('.price');
      if (ps && state.stage < 6) ps.textContent = won(sc);
    }
    for (var i = 0; i < 5; i++) {
      var b = rowRefs['staff' + i];
      if (b) { markBtn(b, staffCost(i)); var p1 = b.querySelector('.price'); if (p1) p1.textContent = won(staffCost(i)); }
      var b2 = rowRefs['estate' + i];
      if (b2) { markBtn(b2, estateCost(i)); var p2 = b2.querySelector('.price'); if (p2) p2.textContent = won(estateCost(i)); }
    }
  }

  /* =====================================================================
   *  구매
   * ===================================================================== */
  function buy(id, btn) {
    sound.unlock();
    if (id === 'menu') {
      var nm = state.menu + 1;
      if (nm >= MENU.length) return;
      var price = MENU[nm].price;
      if (state.cash < price) return nope();
      state.cash -= price;
      state.invested.store += price;
      state.menu = nm;
      done('새 메뉴 ' + MENU[nm].name + ' 출시!', true);
      banner('🍽️ 새 메뉴 ' + MENU[nm].name + '!');
      art.confetti(3);
      buildPanel(); refreshHud(true); save();
      return;
    }
    if (id === 'tap') {
      var c = tapCost();
      if (state.cash < c) return nope();
      state.cash -= c;
      state.invested.store += c;
      state.tapLv++;
      done('터치 배율 Lv.' + state.tapLv + '!', true);
      buildPanel(); refreshHud(true); save();
      return;
    }
    if (id === 'stage') {
      if (state.stage >= 6) return;
      var sc = STAGE_COST[state.stage];
      if (state.cash < sc) return nope();
      state.cash -= sc;
      state.invested.store += sc;
      state.stage++;
      state.bestStage = Math.max(state.bestStage, state.stage);
      art.setStage(state.stage);
      sound.stageUp();
      vibrate([12, 40, 18]);
      banner('🎉 ' + KTArt.STAGE_NAMES[state.stage - 1] + ' 오픈!');
      toast('가게가 커졌어요! 탭 ×' + STAGE_TAP[state.stage - 1] + ' · 자동 ×' + STAGE_AUTO[state.stage - 1], 2600);
      buildPanel(); refreshHud(true); save();
      submitRank();
      return;
    }
    if (id.indexOf('staff') === 0) {
      var si = +id.slice(5);
      var cost = staffCost(si);
      if (state.cash < cost) return nope();
      var first = state.staff[si] === 0;
      state.cash -= cost;
      state.invested.store += cost;
      state.staff[si]++;
      done(first ? STAFF[si].name + ' 고용 완료!' : STAFF[si].name + ' Lv.' + state.staff[si] + '!', true);
      if (first) { banner('🤝 ' + STAFF[si].name + ' 합류!'); art.confetti(2); }
      buildPanel(); refreshHud(true); save();
      return;
    }
    if (id.indexOf('estate') === 0) {
      var ei = +id.slice(6);
      var ec = estateCost(ei);
      if (state.cash < ec) return nope();
      var firstE = state.estate[ei] === 0;
      state.cash -= ec;
      state.invested.estate += ec;
      state.estate[ei]++;
      done(firstE ? ESTATE[ei].name + ' 매입 완료!' : ESTATE[ei].name + ' ' + state.estate[ei] + '채!', true);
      if (firstE) { banner('🏢 ' + ESTATE[ei].name + ' 첫 매입!'); art.confetti(2); }
      buildPanel(); refreshHud(true); save();
      submitRank();
      return;
    }
    function nope() {
      sound.error();
      vibrate(20);
      toast('돈이 부족해요! 무대를 더 탭해 보세요', 1500);
      if (btn) {
        btn.animate([{ transform: 'translateX(0)' }, { transform: 'translateX(-3px)' },
          { transform: 'translateX(3px)' }, { transform: 'translateX(0)' }], { duration: 180 });
      }
    }
    function done(msg, pop) {
      sound.buy();
      vibrate(8);
      if (pop) popCash();
      toast(msg, 1500);
    }
  }

  /* =====================================================================
   *  탭 / 피버 / 이벤트
   * ===================================================================== */
  function onSceneTap(hit) {
    sound.unlock();
    hideHint();

    if (hit.type === 'event') {
      handleEventTap(hit);
      return;
    }

    var v = tapValue();
    addCash(v);
    state.taps++;
    art.floatText(hit.x + rnd(-4, 4), hit.y - 12, '+' + fmt(v) + '원', isFever() ? 22 : 17,
      isFever() ? '#FFE08A' : (isBoost() ? '#FFD0E0' : '#FFF3B0'));
    art.burst(hit.x, hit.y, v, state.stage >= 3 ? 'bill' : 'coin');
    if (hit.type === 'customer') art.serveCustomer(hit.id);
    sound.tap(v > 5000 ? 120 : 0);
    vibrate(6);
    if (!isFever()) addFever(FEVER_PER_TAP);
    popCash();
    refreshHud();
  }

  function addFever(v) {
    if (isFever()) return;
    state.fever = clamp(state.fever + v, 0, FEVER_MAX);
    if (state.fever >= FEVER_MAX) startFever();
  }

  function startFever() {
    feverUntil = performance.now() + FEVER_TIME * 1000;
    state.fever = FEVER_MAX;
    art.setFever(true, 1);
    art.flash = .35;
    art.confetti(2);
    sound.fever();
    vibrate([15, 30, 15, 30, 25]);
    banner('🔥 피버 타임! 10초 동안 매출 3배');
    $('feverWrap').classList.add('is-hot');
  }

  function endFever() {
    feverUntil = 0;
    state.fever = 0;
    art.setFever(false, 0);
    $('feverWrap').classList.remove('is-hot');
    toast('피버 타임 종료! 다시 모아보세요', 1600);
  }

  function handleEventTap(hit) {
    if (hit.kind === 'youtuber') {
      art.removeEvent(hit.id, true);
      boostUntil = performance.now() + 15000;
      boostKind = 'youtuber';
      sound.event();
      vibrate(20);
      banner('🎥 먹방 유튜버! 15초 매출 5배');
      toast('유튜버가 내 가게를 찍고 있어요! 지금 팔아요', 2400);
      art.floatText(hit.x, hit.y - 30, '×5', 24, '#FFB8D0');
      return;
    }
    if (hit.kind === 'karen') {
      var done = art.hitEvent(hit.id);
      sound.click();
      vibrate(8);
      if (done) {
        var bonus = Math.max(tapValue() * 45, Math.round(autoPerSec() * 35), 3000);
        addCash(bonus);
        art.removeEvent(hit.id, true);
        art.floatText(hit.x, hit.y - 26, '+' + fmt(bonus) + '원', 20, '#FFE08A');
        sound.kick();
        vibrate([10, 30, 10]);
        banner('😤 진상 손님 퇴장! 사이다 보너스');
        toast('사이다! 보너스 ' + won(bonus) + ' 획득', 2200);
        refreshHud(true);
      } else {
        art.floatText(hit.x + rnd(-10, 10), hit.y - 40, '!', 18, '#FF9C9C');
      }
      return;
    }
    if (hit.kind === 'bag') {
      var jack = Math.max(tapValue() * 90, Math.round(autoPerSec() * 120), 8000);
      addCash(jack);
      art.removeEvent(hit.id, true);
      art.floatText(hit.x, hit.y - 30, '+' + fmt(jack) + '원', 24, '#FFE08A');
      art.stars3(hit.x, hit.y, 18, '#FFE07A');
      sound.jackpot();
      vibrate([12, 24, 12]);
      banner('💰 황금 복주머니 대박!');
      toast('복주머니에서 ' + won(jack) + '이 나왔어요!', 2200);
      refreshHud(true);
    }
  }

  function spawnEvent() {
    if (!art || !art.events) return;
    if (document.visibilityState === 'hidden') return;
    var pool = ['youtuber', 'karen', 'bag'];
    // 가게가 클수록 복주머니·유튜버 비중이 살짝 높다
    var kind = pool[(Math.random() * pool.length) | 0];
    if (state.stage >= 4 && Math.random() < .35) kind = Math.random() < .5 ? 'bag' : 'youtuber';
    art.addEvent(kind, kind === 'bag' ? 6.5 : 8);
    eventCount++;
    var cue = { youtuber: '🎥 먹방 유튜버 등장! 탭해서 5배 매출', karen: '😤 진상 손님! 5번 탭해서 쫓아내요', bag: '💰 황금 복주머니! 빨리 탭!' }[kind];
    toast(cue, 2100);
    sound.event();
    vibrate(10);
  }

  /* =====================================================================
   *  오프라인 보상
   * ===================================================================== */
  function computeOffline() {
    if (!state.lastSeen) return 0;
    var elapsed = (Date.now() - state.lastSeen) / 1000;
    if (elapsed < 90) return 0;
    var rate = autoPerSec();
    if (rate <= 0) return 0;
    var capped = Math.min(elapsed, OFFLINE_CAP);
    return Math.floor(rate * capped);
  }

  function showOffline(amount, mins) {
    pendingOffline = amount;
    offlineClaimed = false;
    $('offlineAmount').textContent = won(amount);
    mins = mins == null ? Math.floor((Date.now() - state.lastSeen) / 60000) : mins;
    var h = Math.floor(mins / 60), m = mins % 60;
    $('offlineDesc').textContent = (h > 0 ? h + '시간 ' : '') + (m > 0 ? m + '분 ' : (h ? '' : '잠깐 ')) + '동안 알바와 임대료가 일했어요';
    $('btnOfflineClaim').disabled = false;
    $('btnOfflineDouble').disabled = false;
    openModal('offlineModal');
    sound.offline();
  }

  function claimOffline(dbl) {
    if (offlineClaimed) return;
    offlineClaimed = true;
    var v = dbl ? pendingOffline * 2 : pendingOffline;
    addCash(v);
    sound.buy();
    toast((dbl ? '2배 ' : '') + won(v) + ' 수령 완료!', 2000);
    art.burst(195, 190, v);
    art.floatText(195, 170, '+' + fmt(v) + '원', 24, '#FFE08A');
    $('offlineAmount').textContent = won(v);
    $('btnOfflineClaim').disabled = true;
    $('btnOfflineDouble').disabled = true;
    refreshHud(true);
    save();
    closeModal('offlineModal');
    closeModal('adModal');
    submitRank();
  }

  /* =====================================================================
   *  광고 (리워드 목업 → 실제 SDK 연결 지점)
   * ===================================================================== */
  function runRewardAd(placement, cb) {
    if (!AD_CONFIG.enabled || !AD_CONFIG[placement] || !AD_CONFIG[placement].enabled) {
      cb(true); return;
    }
    // 실제 광고 SDK가 연결되어 있으면 그쪽에 위임
    var provider = (AD_CONFIG[placement] && AD_CONFIG[placement].provider) || AD_CONFIG.provider;
    if (typeof provider === 'function') {
      provider(placement, function (ok) { cb(!!ok); });
      return;
    }
    // 연동 전: 3초 목업 광고
    adBusy = true;
    var bar = $('adMockBar');
    var btn = $('btnAdReward');
    bar.style.transition = 'none';
    bar.style.width = '0%';
    btn.disabled = true;
    btn.textContent = '광고 재생 중…';
    $('adModalSub').textContent = placement === 'instantFever' ? '즉시 피버 보상' : '오프라인 보상 2배';
    openModal('adModal');
    requestAnimationFrame(function () {
      bar.style.transition = 'width 3s linear';
      bar.style.width = '100%';
    });
    setTimeout(function () {
      adBusy = false;
      btn.disabled = false;
      btn.textContent = '보상 받기';
    }, 3000);
    $('btnAdReward').onclick = function () {
      if (adBusy) return;
      closeModal();
      cb(true);
    };
    $('btnAdClose').onclick = function () {
      if (adBusy) return;
      closeModal();
      $('btnAdReward').onclick = null;
      cb(false);
    };
  }

  /* =====================================================================
   *  순위표
   * ===================================================================== */
  function submitRank(force) {
    if (!window.KTycoonRank) return;
    if (!state.nick) return;
    var score = Math.floor(state.peakAsset);
    if (score < 1000) return;
    if (rankBusy) return;
    var now = Date.now();
    if (!force && (score < lastRankScore * 1.15 || now - lastRankAt < 55000)) return;
    rankBusy = true;
    window.KTycoonRank.submit(state.nick, score, state.stage).then(function (res) {
      rankBusy = false;
      lastRankAt = Date.now();
      if (res && res.ok) {
        lastRankScore = score;
        if (force) toast('🏆 순위표 ' + res.rank + '위에 올랐어요!', 2200);
        window.KTycoonRank.setMine({ name: state.nick, score: score });
      }
    }, function () { rankBusy = false; });
  }

  function openRank() {
    sound.click();
    if (window.KTycoonRank) {
      window.KTycoonRank.open({
        nick: state.nick,
        score: state.peakAsset,
        stage: state.stage,
        onNick: openNick
      });
    }
  }

  /* =====================================================================
   *  모달
   * ===================================================================== */
  function openModal(id) {
    var el = $(id);
    if (!el) return;
    el.classList.add('is-open');
    el.setAttribute('aria-hidden', 'false');
    activeModal = id;
  }

  function closeModal(id) {
    id = id || activeModal;
    if (!id) return;
    var el = $(id);
    if (!el) return;
    el.classList.remove('is-open');
    el.setAttribute('aria-hidden', 'true');
    if (activeModal === id) activeModal = null;
  }

  function openNick() {
    $('nickInput').value = state.nick || '';
    $('nickHint').textContent = '2~10자, 욕설은 자동으로 걸러져요.';
    $('nickHint').style.color = '';
    openModal('nickModal');
    setTimeout(function () { try { $('nickInput').focus(); } catch (e) {} }, 220);
  }

  function saveNick() {
    var rank = window.KTycoonRank;
    var v = rank ? rank.cleanNick($('nickInput').value) : $('nickInput').value.trim();
    var err = rank ? rank.validateNick(v) : (v.length < 2 ? '닉네임은 2자 이상으로 해주세요' : '');
    if (err) {
      $('nickHint').textContent = err;
      $('nickHint').style.color = '#ff8b8b';
      sound.error();
      return;
    }
    state.nick = v;
    try { localStorage.setItem('ktycoon.nick', v); } catch (e) {}
    $('nickHint').textContent = '저장했어요! 순위표에 이 이름으로 올라갑니다.';
    $('nickHint').style.color = '#5be0a8';
    sound.buy();
    refreshHud(true);
    save();
    if (rank) { rank.setNick(v); rank.setMine({ name: v, score: state.peakAsset }); }
    setTimeout(function () { closeModal('nickModal'); submitRank(true); }, 520);
  }

  /* =====================================================================
   *  탭 전환 / 초기화
   * ===================================================================== */
  function switchTab(t) {
    if (t === tab) return;
    tab = t;
    sound.click();
    var btns = document.querySelectorAll('.tab');
    for (var i = 0; i < btns.length; i++) btns[i].classList.toggle('is-on', btns[i].dataset.tab === t);
    buildPanel();
    refreshCards();
    $('panelScroll').scrollTop = 0;
  }

  function hideHint() {
    if (hintHidden) return;
    hintHidden = true;
    var h = $('tapHint');
    if (h) h.classList.add('is-hidden');
    try { localStorage.setItem(HINT_KEY, '1'); } catch (e) {}
  }

  /* =====================================================================
   *  게임 루프
   * ===================================================================== */
  function tick() {
    var now = performance.now();
    if (!lastTick) lastTick = now;
    var dt = Math.min(.5, (now - lastTick) / 1000);
    lastTick = now;

    // 자동 매출
    var rate = autoPerSec();
    if (rate > 0) {
      addCash(rate * dt);
    }

    // 피버
    if (feverUntil && now >= feverUntil) endFever();
    else if (!feverUntil && state.fever > 0) {
      state.fever = clamp(state.fever - FEVER_DECAY * dt, 0, FEVER_MAX);
      if (state.fever === 0) {
        // gauge
      }
    }
    if (boostUntil && now >= boostUntil) {
      boostUntil = 0;
      boostKind = '';
      toast('유튜버가 떠났어요 · 매출이 원래대로', 1600);
    }

    // 이벤트
    if (!nextEventAt) nextEventAt = now + rnd(16000, 24000);
    if (now >= nextEventAt) {
      spawnEvent();
      nextEventAt = now + rnd(22000, 36000);
    }

    // HUD
    refreshHud();

    // 저장
    if (Date.now() - lastSave > 5000) { save(); submitRank(); }

    // 탭 매출/초당 표시는 refreshHud 에서
    if (state.stage >= 6 && Math.random() < dt * .12) art.confetti(1);
  }

  function onHide() {
    if (window.__KT_SKIP_SAVE) return;
    save();
    submitRank(true);
  }

  /* =====================================================================
   *  부트
   * ===================================================================== */
  function boot() {
    var hadSave = load();

    // 닉네임 (기본 자동 생성 → 버튼 없이 순위 등록)
    if (!state.nick) {
      try { state.nick = localStorage.getItem('ktycoon.nick') || ''; } catch (e) {}
    }
    if (!state.nick && window.KTycoonRank) {
      state.nick = window.KTycoonRank.randomNick();
      try { localStorage.setItem('ktycoon.nick', state.nick); } catch (e) {}
    }

    art = KTArt.create($('scene'), { onTap: onSceneTap });
    art.setStage(state.stage, true);
    art.setEmployees(state.staff);

    // 오프라인 보상 (저장된 마지막 접속 기준)
    if (hadSave) {
      var off = computeOffline();
      if (off > 0) {
        var offMins = Math.floor((Date.now() - state.lastSeen) / 60000);
        setTimeout(function () { showOffline(off, offMins); }, 700);
      }
    }

    // 광고 배너
    var ad = AD_CONFIG.bottomBanner;
    if (ad && ad.enabled) {
      $('adText').textContent = ad.text;
      if (ad.html) {
        var bar = $('adBar');
        bar.innerHTML = ad.html;
        bar.classList.add('is-html');
      }
    } else {
      $('adBar').style.display = 'none';
    }

    // 사운드 토글
    function paintSound() {
      var b = $('btnSound');
      b.textContent = sound.muted() ? '🔇' : '🔊';
      b.classList.toggle('is-off', sound.muted());
    }
    paintSound();
    $('btnSound').addEventListener('click', function () {
      sound.setMuted(!sound.muted());
      paintSound();
      if (!sound.muted()) sound.click();
    });

    // 이벤트 바인딩
    $('btnRank').addEventListener('click', openRank);
    $('nickText').addEventListener('click', function (e) { e.stopPropagation(); openNick(); });
    $('btnStage').addEventListener('click', function () { sound.click(); renderStageRoad(); openModal('stageModal'); });
    $('btnStageClose').addEventListener('click', function () { closeModal('stageModal'); });
    $('btnRankClose').addEventListener('click', function () { closeModal('rankModal'); });
    $('btnNickClose').addEventListener('click', function () { closeModal('nickModal'); });
    $('btnAdClose').addEventListener('click', function () { closeModal('adModal'); });
    $('btnNickSave').addEventListener('click', saveNick);
    $('btnNickRandom').addEventListener('click', function () {
      if (window.KTycoonRank) $('nickInput').value = window.KTycoonRank.randomNick();
      sound.click();
    });
    $('nickInput').addEventListener('keydown', function (e) { if (e.key === 'Enter') { e.preventDefault(); saveNick(); } });
    $('nickInput').addEventListener('input', function () {
      if (window.KTycoonRank) {
        var v = window.KTycoonRank.cleanNick($('nickInput').value);
        if (v !== $('nickInput').value) $('nickInput').value = v;
      }
    });

    $('btnOfflineClaim').addEventListener('click', function () { claimOffline(false); });
    $('btnOfflineDouble').addEventListener('click', function () {
      runRewardAd('offlineDouble', function (ok) {
        if (ok) claimOffline(true);
        else openModal('offlineModal');
      });
    });

    // 즉시 피버 (리워드 광고 슬롯)
    var fa = $('btnFeverAd');
    if (fa) fa.addEventListener('click', function () {
      sound.click();
      runRewardAd('instantFever', function (ok) {
        if (!ok) return;
        if (art.events) art.events.length = 0;
        startFever();
        toast('리워드 보상으로 피버 타임!', 1800);
      });
    });

    // 탭
    var tabs = document.querySelectorAll('.tab');
    for (var i = 0; i < tabs.length; i++) {
      tabs[i].addEventListener('click', function () { switchTab(this.dataset.tab); });
    }

    // 모달 바깥 클릭 닫기 (순위표는 제외)
    ['nickModal', 'stageModal', 'adModal'].forEach(function (id) {
      var m = $(id);
      m.addEventListener('click', function (e) { if (e.target === m) closeModal(id); });
    });

    // 크기 변경
    var ro = new ResizeObserver(function () { if (art) art.resize(); });
    ro.observe($('sceneWrap'));
    window.addEventListener('orientationchange', function () { setTimeout(function () { art.resize(); }, 220); });

    // 생명주기
    document.addEventListener('visibilitychange', function () {
      if (document.visibilityState === 'hidden') onHide();
      else {
        lastTick = 0;
        if (window.KTycoonRank) window.KTycoonRank.setMine({ name: state.nick, score: state.peakAsset });
      }
    });
    window.addEventListener('pagehide', onHide);

    // 첫 힌트
    try {
      if (localStorage.getItem(HINT_KEY) === '1') hideHint();
    } catch (e) {}

    if ('serviceWorker' in navigator) {
      navigator.serviceWorker.register('sw.js?v=1').catch(function () {});
    }

    art.setEmployees(state.staff);
    buildPanel();
    refreshHud(true);
    renderStageRoad();
    save();

    if (window.KTycoonRank) {
      window.KTycoonRank.init({
        getNick: function () { return state.nick; },
        getScore: function () { return state.peakAsset; },
        getStage: function () { return state.stage; },
        onNeedNick: openNick
      });
    }

    // 안내 토스트
    if (!hadSave) {
      setTimeout(function () { toast('무대를 탭해서 장사하고, 아래에서 업그레이드하세요!', 3200); }, 900);
    }
    if (hadSave && state.stage >= 6) {
      setTimeout(function () { banner('🌟 전설의 100층 빌딩주'); }, 600);
    }

    setInterval(tick, 100);
    setInterval(function () { art.setEmployees(state.staff); }, 1200);
    requestAnimationFrame(function () { art.resize(); });
  }

  function renderStageRoad() {
    var box = $('stageRoad');
    if (!box) return;
    var html = '';
    for (var i = 1; i <= 6; i++) {
      var cls = i < state.stage ? 'is-done' : (i === state.stage ? 'is-now' : 'is-lock');
      var tag = i < state.stage ? '완료' : (i === state.stage ? '현재' : '잠금');
      html += '<div class="stageRoad__row ' + cls + '">' +
        '<span class="stageRoad__no">' + i + '</span>' +
        '<span class="stageRoad__name">' + KTArt.STAGE_LONG[i - 1] + '</span>' +
        '<span class="stageRoad__tag">' + tag + '</span></div>';
    }
    box.innerHTML = html;
  }

  /* =====================================================================
   *  테스트 훅 (?dev=1 일 때만)
   * ===================================================================== */
  function exposeDev() {
    if (!/[?&#]dev/.test(location.href)) return;
    window.__KT = {
      state: state,
      grant: function (n) { addCash(Math.max(0, Math.round(n))); refreshHud(true); save(); },
      setCash: function (n) { state.cash = Math.max(0, Math.round(n)); refreshHud(true); save(); },
      setStage: function (n) { state.stage = clamp(n | 0, 1, 6); art.setStage(state.stage, true); buildPanel(); refreshHud(true); save(); },
      addFever: function (n) { addFever(n == null ? 40 : n); refreshHud(true); },
      forceFever: function () { startFever(); refreshHud(true); },
      spawnEvent: function (kind) { art.addEvent(kind || 'bag', 20); },
      tapValue: tapValue,
      autoPerSec: autoPerSec,
      totalAsset: totalAsset,
      simulateReturn: function (msAgo) {
        window.__KT_SKIP_SAVE = true;
        state.lastSeen = Date.now() - msAgo;
        var o = JSON.parse(JSON.stringify(state));
        o.lastSeen = state.lastSeen;
        try { localStorage.setItem(SAVE_KEY, JSON.stringify(o)); } catch (e) {}
        location.reload();
      },
      setLastSeen: function (msAgo) {
        state.lastSeen = Date.now() - msAgo;
        var o = JSON.parse(JSON.stringify(state));
        o.lastSeen = state.lastSeen;
        try { localStorage.setItem(SAVE_KEY, JSON.stringify(o)); } catch (e) {}
      },
      save: save,
      art: function () { return art; },
      reset: function () {
        try { localStorage.removeItem(SAVE_KEY); localStorage.removeItem('ktycoon.nick'); } catch (e) {}
        location.reload();
      }
    };
  }

  window.addEventListener('DOMContentLoaded', function () {
    boot();
    exposeDev();
  });

  /* 바깥에서 쓰는 최소 공개 API */
  window.KTycoon = {
    fmt: fmt,
    won: won,
    getState: function () { return state; },
    getTapValue: tapValue,
    getAuto: autoPerSec,
    toast: toast
  };
})();
