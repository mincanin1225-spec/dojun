/* ══════════════════════════════════════════════════════════════════════
   도준이키우기 — 간단 식단/영양/육아 모듈  v81
   ----------------------------------------------------------------------
   · 이 파일은 "맨 마지막에 주입되는" 모듈입니다. 기존 파일은 하나도 고치지 않습니다.
   · 기존 화면(legacy-v70.html + 모듈 20여 개) 위에 덮어써서 동작합니다.
   · 돌(12개월)이 지난 아이 기준으로 바뀐 점
       - 재료량(g·ml) · 재고 · 장보기 · 준비 기능은 쓰지 않습니다(주인 요청으로 뺌).
       - 달력에서 날짜를 누르고, 메뉴 이름을 치고, 주재료를 톡톡 골라 한 끼를 등록합니다.
       - 영양은 "식품군을 주 몇 번 먹였나"만 셉니다. 칼로리·영양소 계산은 하지 않습니다.
   · 저장은 localStorage. 새 키 3개만 씁니다 — 기존 키는 읽기만 하고 절대 지우지 않습니다.
       dojun_v81_meals      : 날짜별 끼니 기록
       dojun_v81_vax        : 예방접종 완료 표시
       dojun_v81_custom_ing : 직접 넣은 재료
   · 바깥 라이브러리 없음. 순수 JS.
   ══════════════════════════════════════════════════════════════════════ */
(function () {
  'use strict';

  /* ────────────────────────────────────────────────────────────────
     0. 안전장치 — 화면을 못 찾으면 아무것도 하지 않는다
     기존 화면을 깨는 것보다, 조용히 비켜서는 쪽이 낫다.
     ──────────────────────────────────────────────────────────────── */
  var TABBAR = document.getElementById('tabbar');
  var MAIN = document.getElementById('main') || document.querySelector('main');
  if (!TABBAR || !MAIN) return;           // 탭바나 본문 영역이 없으면 종료
  if (document.getElementById('s81-css')) return;  // 두 번 주입 방지

  function mainEl() { return document.getElementById('main') || document.querySelector('main'); }

  /* ────────────────────────────────────────────────────────────────
     1. 아이 정보 (확정값만 · 추정 금지)
     주민등록번호는 넣지 않는다. 생일만 쓴다.
     ──────────────────────────────────────────────────────────────── */
  var BIRTH = '2025-12-05';               // 도준이 생일
  var BABY = '도준이';

  /* ────────────────────────────────────────────────────────────────
     2. 저장소 — 전부 try/catch. 실패해도 화면은 떠야 한다.
     ──────────────────────────────────────────────────────────────── */
  var K_MEAL = 'dojun_v81_meals';
  var K_VAX = 'dojun_v81_vax';
  var K_ING = 'dojun_v81_custom_ing';

  function load(key, dflt) {
    try {
      var raw = localStorage.getItem(key);
      if (!raw) return dflt;
      var v = JSON.parse(raw);
      return (v && typeof v === 'object') ? v : dflt;
    } catch (e) { return dflt; }
  }
  function save(key, val) {
    try { localStorage.setItem(key, JSON.stringify(val)); return true; }
    catch (e) { return false; }           // 저장이 막혀도 화면은 계속 돈다
  }

  var meals = load(K_MEAL, {});           // { "2026-12-11": [ {id,slot,name,ing:[],react}, ... ] }
  var vax = load(K_VAX, {});              // { "mmr1": {date:"2026-12-19"} }
  var customIng = load(K_ING, {});        // { "채소": ["미역순"], ... }
  function saveMeals() { save(K_MEAL, meals); }

  /* ────────────────────────────────────────────────────────────────
     3. 날짜 도우미
     ──────────────────────────────────────────────────────────────── */
  function pad(n) { return (n < 10 ? '0' : '') + n; }
  function iso(d) { return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate()); }
  function parse(s) { var p = String(s).split('-'); return new Date(+p[0], +p[1] - 1, +p[2]); }
  function addDays(s, n) { var d = parse(s); d.setDate(d.getDate() + n); return iso(d); }
  function todayISO() { return iso(new Date()); }
  // 그 주 월요일
  function monday(s) { var d = parse(s); var w = (d.getDay() + 6) % 7; d.setDate(d.getDate() - w); return iso(d); }
  // 두 날짜 차이(일)
  function diffDays(a, b) { return Math.round((parse(b) - parse(a)) / 86400000); }
  function esc(s) {
    return String(s == null ? '' : s)
      .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;').replace(/'/g, '&#39;');
  }
  // 받침을 보고 조사를 고른다 ("생선이" / "곡류가")
  function josa(word, withBat, noBat) {
    var c = String(word || '').charCodeAt(String(word).length - 1);
    var has = (c >= 0xAC00 && c <= 0xD7A3) ? ((c - 0xAC00) % 28 !== 0) : true;
    return word + (has ? withBat : noBat);
  }
  // 화면 스크롤 (환경에 따라 없을 수 있으니 감싼다)
  function scrollTo0(y) { try { window.scrollTo(0, y); } catch (e) { } }
  // 개월 수 (만 나이)
  function ageMonths(on) {
    var b = parse(BIRTH), n = parse(on);
    var m = (n.getFullYear() - b.getFullYear()) * 12 + (n.getMonth() - b.getMonth());
    if (new Date(b.getFullYear(), b.getMonth() + m, b.getDate()) > n) m--;
    return m;
  }

  /* ────────────────────────────────────────────────────────────────
     4. 재료판 — 군별 기본 목록
     ⛔ 분량(g)은 쓰지 않는다. 이름만 고른다.
     ──────────────────────────────────────────────────────────────── */
  var GROUPS = ['곡류', '고기', '생선', '달걀·콩', '채소', '과일', '유제품'];
  var BASE_ING = {
    '곡류': ['쌀밥', '현미밥', '오트밀', '국수', '빵', '감자', '고구마', '옥수수'],
    '고기': ['소고기', '돼지고기', '닭고기'],
    '생선': ['흰살생선', '연어', '멸치', '김'],
    '달걀·콩': ['달걀', '두부', '콩', '렌틸'],
    // ※ '미역'은 추천 메뉴(소고기 미역국)에 쓰여서 채소군 기본 목록에 더해 두었다.
    '채소': ['당근', '애호박', '브로콜리', '시금치', '양파', '파', '버섯', '배추', '무',
      '단호박', '가지', '토마토', '오이', '파프리카', '비트', '청경채', '미역'],
    '과일': ['사과', '배', '바나나', '딸기', '블루베리', '귤', '포도', '키위', '수박', '참외'],
    '유제품': ['우유', '치즈', '요구르트', '생크림']
  };
  // 재료 이름 → 군  (빠른 역색인)
  function groupOf(name) {
    for (var i = 0; i < GROUPS.length; i++) {
      var g = GROUPS[i];
      if (BASE_ING[g].indexOf(name) >= 0) return g;
      if (customIng[g] && customIng[g].indexOf(name) >= 0) return g;
    }
    return null;                          // 어느 군에도 없으면 영양 집계에서 빠진다
  }
  // 그 군의 전체 재료(기본 + 직접 넣은 것)
  function ingOf(g) {
    return BASE_ING[g].concat(customIng[g] || []);
  }

  /* 최근 30일 사용 횟수 — 자주 쓴 재료를 군 맨 앞으로 올리는 데 쓴다 */
  function recentUse() {
    var cnt = {}, from = addDays(todayISO(), -30), to = todayISO();
    for (var day in meals) {
      if (!Object.prototype.hasOwnProperty.call(meals, day)) continue;
      if (day < from || day > to) continue;
      (meals[day] || []).forEach(function (m) {
        (m.ing || []).forEach(function (n) { cnt[n] = (cnt[n] || 0) + 1; });
      });
    }
    return cnt;
  }
  // 사용 횟수 많은 순으로 정렬(같으면 원래 순서 유지)
  function sortByUse(list, cnt) {
    return list.map(function (n, i) { return { n: n, i: i, c: cnt[n] || 0 }; })
      .sort(function (a, b) { return (b.c - a.c) || (a.i - b.i); })
      .map(function (x) { return x.n; });
  }

  /* ────────────────────────────────────────────────────────────────
     5. 12~18개월 추천 식단 (돌 지난 유아식)
     이 시기 특징
       · 밥 알갱이가 살아 있는 진밥 → 점차 보통 밥으로
       · 하루 세 끼 + 간식 1~2회
       · 어른 반찬을 싱겁게 덜어 먹기 시작
       · 소금·설탕은 최소, 꿀은 돌 지나면 가능
       · 손으로 집어 먹는 핑거푸드 권장
       · 생우유 시작 가능 (하루 400~500ml를 넘지 않게)
     ⛔ 기존 이유식 추천(월령 6~11개월)은 쓰지 않는다.
     ──────────────────────────────────────────────────────────────── */
  var SLOTS = [['b', '아침'], ['l', '점심'], ['d', '저녁'], ['s', '간식']];
  function slotName(k) { for (var i = 0; i < SLOTS.length; i++) if (SLOTS[i][0] === k) return SLOTS[i][1]; return ''; }

  var RECO = [
    // 아침
    { s: 'b', n: '달걀 채소 스크램블', g: ['달걀', '애호박', '양파', '치즈'] },
    { s: 'b', n: '오트밀 바나나 죽', g: ['오트밀', '바나나', '우유'] },
    { s: 'b', n: '단호박 치즈 매시', g: ['단호박', '치즈'] },
    { s: 'b', n: '두부 달걀찜', g: ['두부', '달걀', '파'] },
    { s: 'b', n: '소고기 애호박 진밥', g: ['소고기', '애호박', '당근', '쌀밥'] },
    { s: 'b', n: '감자 치즈전', g: ['감자', '치즈', '양파'] },
    { s: 'b', n: '흰살생선 채소죽', g: ['흰살생선', '당근', '시금치', '쌀밥'] },
    // 점심
    { s: 'l', n: '소고기 밥볼', g: ['소고기', '당근', '파', '쌀밥'] },
    { s: 'l', n: '닭고기 채소죽', g: ['닭고기', '애호박', '당근', '쌀밥'] },
    { s: 'l', n: '연어 구이와 진밥', g: ['연어', '브로콜리', '쌀밥'] },
    { s: 'l', n: '두부 채소전', g: ['두부', '당근', '애호박', '달걀'] },
    { s: 'l', n: '소고기 미역국', g: ['소고기', '미역', '쌀밥'] },
    { s: 'l', n: '닭고기 브로콜리 볶음밥', g: ['닭고기', '브로콜리', '양파', '쌀밥'] },
    { s: 'l', n: '돼지고기 가지볶음 진밥', g: ['돼지고기', '가지', '파프리카', '쌀밥'] },
    { s: 'l', n: '멸치 주먹밥', g: ['멸치', '김', '당근', '쌀밥'] },
    // 저녁
    { s: 'd', n: '소고기 뭇국과 진밥', g: ['소고기', '무', '파', '쌀밥'] },
    { s: 'd', n: '닭고기 단호박 조림', g: ['닭고기', '단호박', '양파', '쌀밥'] },
    { s: 'd', n: '흰살생선 두부조림', g: ['흰살생선', '두부', '무', '쌀밥'] },
    { s: 'd', n: '소고기 시금치 비빔밥', g: ['소고기', '시금치', '당근', '쌀밥'] },
    { s: 'd', n: '돼지고기 배추 진밥', g: ['돼지고기', '배추', '양파', '쌀밥'] },
    { s: 'd', n: '렌틸 채소 밥', g: ['렌틸', '당근', '감자', '쌀밥'] },
    { s: 'd', n: '닭고기 버섯 진밥', g: ['닭고기', '버섯', '애호박', '쌀밥'] },
    { s: 'd', n: '연어 감자 그라탕', g: ['연어', '감자', '치즈', '우유'] },
    // 간식
    { s: 's', n: '바나나 요구르트', g: ['바나나', '요구르트'] },
    { s: 's', n: '사과 배 조림', g: ['사과', '배'] },
    { s: 's', n: '고구마 스틱', g: ['고구마'] },
    { s: 's', n: '치즈 감자볼', g: ['감자', '치즈'] },
    { s: 's', n: '블루베리 요구르트볼', g: ['블루베리', '요구르트', '오트밀'] },
    { s: 's', n: '과일 치즈 플레이트', g: ['키위', '귤', '치즈'] },
    { s: 's', n: '쌀빵 핑거푸드', g: ['빵', '우유'] },
    { s: 's', n: '토마토 오이 스틱', g: ['토마토', '오이'] }
  ];

  var STAGE_TIP =
    '돌이 지나면 진밥에서 보통 밥으로 천천히 옮겨 가요. 하루 세 끼에 간식 1~2회가 기준이고, ' +
    '어른 반찬은 싱겁게 덜어서 줍니다. 소금·설탕은 최소로, 꿀은 돌이 지났으니 먹여도 괜찮아요. ' +
    '손으로 집어 먹는 핑거푸드를 늘려 주세요. 생우유는 시작할 수 있지만 하루 400~500ml를 넘지 않게 합니다.';

  /* ────────────────────────────────────────────────────────────────
     6. 주간 권장 횟수 (12~18개월 기준)
     ⛔ 칼로리·영양소 수치는 계산하지 않는다. 오직 "몇 번 먹였나"만 센다.
     ──────────────────────────────────────────────────────────────── */
  var WEEK_GOAL = {
    '곡류': 21,      // 매 끼
    '고기': 4,
    '생선': 2,
    '달걀·콩': 5,
    '채소': 14,
    '과일': 7,
    '유제품': 7
  };
  var MONTH_FACTOR = 4.3;   // 월간 권장 = 주간 권장 × 4.3

  // 군별 한 줄 조언 (겁주지 않는 말투)
  var ADVICE = {
    '생선': '흰살생선 죽이나 연어 구이 어떨까요',
    '고기': '소고기 밥볼이나 닭고기 채소죽 어떨까요',
    '달걀·콩': '두부 달걀찜이나 두부 채소전 어떨까요',
    '채소': '애호박·당근을 잘게 썰어 밥에 섞어 보세요',
    '과일': '사과 배 조림이나 바나나를 간식으로 어떨까요',
    '유제품': '요구르트나 치즈를 간식에 더해 보세요',
    '곡류': '진밥을 한 끼 더 올려 보세요'
  };

  /* ────────────────────────────────────────────────────────────────
     7. 예방접종 · 영유아 검진 (파일에 명시된 값만)
     ──────────────────────────────────────────────────────────────── */
  var VAX = [
    { id: 'mmr1', d: '2026-12-19', w: '3주차', m: '12개월', n: 'MMR 1차', g: '—', r: '12~15개월', p: '26.12.05~27.04.04' },
    { id: 'var1', d: '2027-01-16', w: '3주차', m: '13개월', n: '수두 1차', g: '4주', r: '12~15개월', p: '26.12.05~27.04.04' },
    { id: 'pcv4', d: '2027-02-13', w: '2주차', m: '14개월', n: '폐렴구균 4차', g: '4주', r: '12~15개월', p: '26.12.05~27.04.04' },
    { id: 'hib4', d: '2027-03-13', w: '2주차', m: '15개월', n: '뇌수막염(Hib) 4차', g: '4주', r: '12~15개월', p: '26.12.05~27.04.04' },
    { id: 'dtap4', d: '2027-05-15', w: '3주차', m: '17개월', n: 'DTaP 4차', g: '9주', r: '15~18개월', p: '27.03.05~27.07.04' },
    { id: 'je1', d: '2027-06-12', w: '2주차', m: '18개월', n: '일본뇌염 생백신 1차', g: '4주', r: '12~23개월', p: '26.12.05~27.12.04' },
    { id: 'hepa1', d: '2027-08-14', w: '2주차', m: '20개월', n: 'A형간염 1차', g: '9주', r: '12~23개월', p: '26.12.05~27.12.04' },
    { id: 'flu', d: '2027-10-16', w: '3주차', m: '22개월', n: '독감', g: '9주', r: '매년', p: '매년 해당 절기' },
    { id: 'hepa2', d: '2028-02-19', w: '3주차', m: '26개월', n: 'A형간염 2차', g: '18주', r: '제품별 확인', p: '1차 후 6개월 이상' },
    { id: 'je2', d: '2028-06-17', w: '3주차', m: '30개월', n: '일본뇌염 생백신 2차', g: '17주', r: '생백신', p: '1차 12개월 후' }
  ];
  var VAX_DONE_PAST = [
    '결핵(BCG 피내용) 1회', 'B형간염 3회', 'DTaP 3회', '폴리오 3회',
    '뇌수막염(Hib) 3회', '폐렴구균 3회', '로타바이러스 2회 (로타릭스 = 2회로 완료)', '독감 2회'
  ];
  var VAX_NOTE = [
    '한 번에 한 종류씩 맞히는 계획이에요. 여러 백신을 같은 날 맞아도 됩니다',
    'MMR과 수두를 다른 날 맞으면 최소 4주(28일)를 띄웁니다. 일본뇌염 생백신도 같습니다',
    '접종 후 20~30분은 병원에서 관찰하세요. MMR은 1~2주 뒤에도 열이 날 수 있어요',
    '숨쉬기 힘들어하거나 얼굴·목이 심하게 붓거나 경련이 있으면 바로 119',
    '이전에 미열만 있었다면 보통 다음 접종을 그대로 진행합니다',
    '권장 기간 마지막 날은 기한이 아니에요. 늦어지면 소아과에서 따라잡기 일정을 잡습니다',
    '일본뇌염은 생백신 기준이에요. 불활성화 백신을 고르면 일정이 달라집니다',
    'A형간염 2차는 제품과 실제 1차 날짜를 확인하세요',
    '접종이 없는 달 — 2027년 4·7·9·11·12월, 2028년 1·3·4·5월'
  ];
  var CHECKUP = {
    date: '2026-11-27',
    place: '미래안소아청소년과',
    round: '생후 9~12개월 차',
    items: [
      { n: '키', v: '72.8cm', p: 22 },
      { n: '몸무게', v: '9.7kg', p: 60 },
      { n: '머리둘레', v: '47.9cm', p: 95 }
    ],
    ok: ['신체계측 양호', '시각 양호', '청각 양호', '발달평가 양호'],
    verdict: '양호',
    opinion: '성장과 발달 및 신체 소견이 양호한 건강한 아이입니다',
    edu: ['영양', '구강', '안전사고 예방', '정서 및 사회성'],
    next: '생후 14~35개월 (2차)'
  };

  /* ────────────────────────────────────────────────────────────────
     8. 기존 데이터 옮겨오기 (있으면 좋고, 없으면 빈 상태로 시작)
     ⛔ 기존 키는 읽기만 한다. 쓰지도, 지우지도 않는다.
     ──────────────────────────────────────────────────────────────── */
  function migrateOnce() {
    if (meals.__meta && meals.__meta.migrated) return;
    var moved = 0;
    try {
      var raw = localStorage.getItem('dj:logs');       // 기존 앱의 끼니 반응 기록
      var logs = raw ? JSON.parse(raw) : null;
      if (logs && typeof logs === 'object') {
        var order = ['b', 'l', 'd'];
        for (var day in logs) {
          if (!Object.prototype.hasOwnProperty.call(logs, day)) continue;
          if (!/^\d{4}-\d{2}-\d{2}$/.test(day)) continue;
          var rec = logs[day] || {};
          order.forEach(function (sl, idx) {
            var L = rec[sl];
            if (!L || !L.s) return;                     // 반응이 남은 끼니만 옮긴다
            var nm = '';
            // 기존 앱이 만든 메뉴 이름을 읽을 수 있으면 가져온다(추정하지 않는다)
            try { if (typeof mText === 'function') nm = mText(day, idx) || ''; } catch (e) { nm = ''; }
            if (!meals[day]) meals[day] = [];
            meals[day].push({
              id: 'mg' + day + sl, slot: sl,
              name: nm || '(이전 기록)', ing: [], react: L.s
            });
            moved++;
          });
        }
      }
    } catch (e) { /* 못 읽어도 그냥 빈 상태로 시작 */ }
    meals.__meta = { migrated: 1, at: todayISO(), moved: moved };
    saveMeals();
  }

  /* 날짜별 끼니 목록 꺼내기 (__meta는 제외) */
  function dayMeals(day) {
    if (day === '__meta') return [];
    var a = meals[day];
    return Array.isArray(a) ? a : [];
  }
  function eachDay(fn) {
    for (var d in meals) {
      if (!Object.prototype.hasOwnProperty.call(meals, d)) continue;
      if (d === '__meta' || !Array.isArray(meals[d])) continue;
      fn(d, meals[d]);
    }
  }

  /* ────────────────────────────────────────────────────────────────
     9. 화면 모양 (기존 앱 색을 그대로 쓴다)
     배경 #FFF8F1 · 글자 #7C7065 계열 · 포인트는 따뜻한 주황
     버튼은 손가락으로 누르기 좋게 최소 44px
     ──────────────────────────────────────────────────────────────── */
  function injectCss() {
    if (document.getElementById('s81-css')) return;
    var s = document.createElement('style');
    s.id = 's81-css';
    s.textContent = [
      '.s81{--pk:#F2925C;--pks:#FDEADD;--ink:#4A4038;--ink2:#7C7065;--mut:#ADA093;',
      '  --ln:#F0E6DA;--ln2:#F7F0E7;--cd:#fff;--mint:#6FBFA0;--mints:#E4F4EC;--sky:#77A8D8;color:#4A4038}',
      '.s81 .s81card{background:#fff;border:1px solid #F0E6DA;border-radius:20px;padding:14px;',
      '  box-shadow:0 2px 4px rgba(74,64,56,.04),0 10px 24px rgba(74,64,56,.06);margin-bottom:12px}',
      '.s81 .s81sec{display:flex;align-items:center;justify-content:space-between;margin:16px 2px 8px}',
      '.s81 .s81sec h2{font-size:16px;margin:0;letter-spacing:-.02em}',
      '.s81 .s81hint{font-size:12px;color:#ADA093;line-height:1.6;margin:6px 2px}',
      /* 달력 */
      '.s81 .s81nav{display:flex;align-items:center;gap:10px}',
      '.s81 .s81nav b{font-size:16px}',
      '.s81 .s81rd{width:44px;height:44px;border-radius:50%;border:1px solid #F0E6DA;background:#fff;font-size:17px;color:#7C7065}',
      '.s81 .s81wh{display:grid;grid-template-columns:repeat(7,1fr);text-align:center;font-size:11px;color:#ADA093;margin-bottom:4px}',
      '.s81 .s81cal{display:grid;grid-template-columns:repeat(7,1fr);gap:4px}',
      '.s81 .s81day{min-height:48px;border-radius:14px;background:#fff;border:1px solid #F7F0E7;',
      '  display:flex;flex-direction:column;align-items:center;justify-content:center;gap:3px;padding:4px 0;font-size:13px;color:#4A4038}',
      '.s81 .s81day.blank{background:transparent;border:0}',
      '.s81 .s81day.sun{color:#E2809B}',
      '.s81 .s81day.today{border:1.6px solid #F2925C}',
      '.s81 .s81day.on{background:#FDEADD;border-color:#F2925C}',
      '.s81 .s81dots{display:flex;gap:3px;height:6px;align-items:center}',
      '.s81 .s81dots i{width:5px;height:5px;border-radius:50%;background:#F2925C;display:block}',
      /* 버튼 */
      '.s81 .s81btn{min-height:44px;padding:0 16px;border-radius:14px;border:1px solid #F0E6DA;background:#fff;',
      '  font-size:13.5px;font-weight:600;color:#7C7065}',
      '.s81 .s81btn.pri{background:#F2925C;border-color:#F2925C;color:#fff}',
      '.s81 .s81btn.on{background:#FDEADD;border-color:#F2925C;color:#4A4038}',
      '.s81 .s81row{display:flex;gap:8px;flex-wrap:wrap;margin-top:10px}',
      /* 재료 칩 */
      '.s81 .s81gtitle{font-size:12.5px;font-weight:700;color:#7C7065;margin:12px 0 6px}',
      '.s81 .s81chips{display:flex;flex-wrap:wrap;gap:6px}',
      '.s81 .s81chip{min-height:44px;padding:0 13px;border-radius:999px;border:1px solid #F0E6DA;',
      '  background:#fff;font-size:13px;color:#7C7065}',
      '.s81 .s81chip.on{background:#F2925C;border-color:#F2925C;color:#fff;font-weight:700}',
      /* 입력 */
      '.s81 input[type=text],.s81 input[type=date],.s81 select{width:100%;min-height:44px;border:1px solid #F0E6DA;',
      '  border-radius:14px;padding:0 13px;font-size:15px;background:#fff;color:#4A4038;font-family:inherit}',
      '.s81 .s81lab{font-size:12px;color:#ADA093;margin:12px 2px 6px;font-weight:700}',
      /* 끼니 줄 */
      '.s81 .s81meal{border-top:1px solid #F7F0E7;padding:11px 0}',
      '.s81 .s81meal:first-child{border-top:0}',
      '.s81 .s81meal .tp{display:flex;align-items:center;justify-content:space-between;gap:8px}',
      '.s81 .s81meal .sl{font-size:11px;color:#fff;background:#F2925C;border-radius:999px;padding:3px 9px;flex:none}',
      '.s81 .s81meal .nm{font-size:15px;font-weight:700;flex:1}',
      '.s81 .s81meal .ig{font-size:12px;color:#ADA093;margin-top:4px}',
      '.s81 .s81rec{display:flex;gap:5px;flex-wrap:wrap;margin-top:8px}',
      '.s81 .s81rec button{min-height:44px;padding:0 11px;border-radius:12px;border:1px solid #F0E6DA;',
      '  background:#fff;font-size:12.5px;color:#7C7065}',
      '.s81 .s81rec button[aria-pressed=true]{background:#E4F4EC;border-color:#6FBFA0;color:#3F7A63;font-weight:700}',
      '.s81 .s81del{min-height:44px;padding:0 11px;border-radius:12px;border:1px solid #F0E6DA;background:#fff;font-size:12px;color:#ADA093}',
      /* 영양 */
      '.s81 .s81nrow{display:flex;align-items:center;gap:10px;padding:11px 0;border-top:1px solid #F7F0E7}',
      '.s81 .s81nrow:first-child{border-top:0}',
      '.s81 .s81nrow .gl{width:66px;font-weight:700;font-size:13.5px;flex:none}',
      '.s81 .s81bar{flex:1;height:10px;border-radius:99px;background:#F7F0E7;overflow:hidden}',
      '.s81 .s81bar i{display:block;height:100%;border-radius:99px;background:#6FBFA0}',
      '.s81 .s81bar i.low{background:#F2925C}',
      '.s81 .s81nv{font-size:12px;color:#7C7065;width:92px;text-align:right;flex:none}',
      '.s81 .s81lack{background:#FDEADD;border:1px solid #F2925C;border-radius:16px;padding:12px;margin-bottom:8px}',
      '.s81 .s81lack b{font-size:15px}',
      '.s81 .s81tip{background:#E4F4EC;border:1px solid #6FBFA0;border-radius:16px;padding:13px;font-size:13.5px;line-height:1.6;color:#3F7A63}',
      /* 접종·검진 */
      '.s81 .s81next{background:linear-gradient(135deg,#FDEADD,#fff);border:1px solid #F2925C}',
      '.s81 .s81next h2{font-size:20px;margin:0}',
      '.s81 .s81next .dd{font-size:28px;font-weight:800;color:#F2925C;letter-spacing:-.03em}',
      '.s81 .s81vx{display:flex;align-items:center;gap:9px;padding:11px 0;border-top:1px solid #F7F0E7}',
      '.s81 .s81vx:first-child{border-top:0}',
      '.s81 .s81vx .bd{flex:1;min-width:0}',
      '.s81 .s81vx .t{font-size:14px;font-weight:700}',
      '.s81 .s81vx .s{font-size:11.5px;color:#ADA093;line-height:1.5;margin-top:2px}',
      '.s81 .s81vx.done .t{color:#ADA093;text-decoration:line-through}',
      '.s81 .s81pct{display:flex;align-items:center;gap:9px;padding:10px 0;border-top:1px solid #F7F0E7}',
      '.s81 .s81pct:first-child{border-top:0}',
      '.s81 .s81pct .l{width:60px;font-size:13px;font-weight:700;flex:none}',
      '.s81 .s81pct .v{width:62px;font-size:13.5px;font-weight:700;color:#F2925C;flex:none}',
      '.s81 .s81pct .b{flex:1;height:9px;border-radius:99px;background:#F7F0E7;overflow:hidden}',
      '.s81 .s81pct .b i{display:block;height:100%;background:#77A8D8;border-radius:99px}',
      '.s81 .s81pct .p{width:46px;text-align:right;font-size:11.5px;color:#ADA093;flex:none}',
      '.s81 details.s81fold{border:1px solid #F0E6DA;border-radius:16px;background:#fff;padding:12px;margin-bottom:10px}',
      '.s81 details.s81fold summary{font-size:13.5px;font-weight:700;color:#7C7065;cursor:pointer;min-height:24px}',
      '.s81 details.s81fold ul{margin:10px 0 0;padding-left:18px;font-size:13px;color:#7C7065;line-height:1.8}',
      '.s81 .s81ok{display:inline-block;background:#E4F4EC;color:#3F7A63;border-radius:999px;padding:4px 10px;font-size:12px;margin:3px 4px 0 0}'
    ].join('\n');
    document.head.appendChild(s);
  }

  /* ────────────────────────────────────────────────────────────────
     10. 화면 상태 (이 모듈 안에서만 쓰는 값)
     ──────────────────────────────────────────────────────────────── */
  var S = {
    month: todayISO().slice(0, 7),   // 달력이 보고 있는 달
    pick: todayISO(),                // 고른 날짜
    open: false,                     // 등록 창이 열려 있나
    slot: 'l',                       // 고른 끼니
    name: '',                        // 타이핑한 메뉴 이름
    ing: [],                         // 고른 주재료
    reco: false,                     // 추천 목록 펼침
    editId: null,                    // 고치는 중인 끼니 id
    nutRange: 'week',                // 영양 탭 — week | month
    vaxOpen: null                    // 날짜 입력 중인 접종 id
  };

  /* ────────────────────────────────────────────────────────────────
     11. 식단 탭 그리기
     ──────────────────────────────────────────────────────────────── */
  function calHtml() {
    var y = +S.month.slice(0, 4), mo = +S.month.slice(5, 7);
    var dim = new Date(y, mo, 0).getDate();
    var first = (new Date(y, mo - 1, 1).getDay() + 6) % 7;   // 월요일 시작
    var t = todayISO(), cells = '';
    for (var i = 0; i < first; i++) cells += '<div class="s81day blank"></div>';
    for (var d = 1; d <= dim; d++) {
      var on = y + '-' + pad(mo) + '-' + pad(d);
      var list = dayMeals(on);
      var wd = new Date(y, mo - 1, d).getDay();
      var dots = list.slice(0, 4).map(function () { return '<i></i>'; }).join('');
      cells += '<button class="s81day' + (wd === 0 ? ' sun' : '') + (on === t ? ' today' : '') +
        (on === S.pick ? ' on' : '') + '" data-s81="day" data-v="' + on + '" aria-label="' + mo + '월 ' + d + '일">' +
        '<span>' + d + '</span><span class="s81dots">' + dots + '</span></button>';
    }
    return '<div class="s81sec"><div class="s81nav">' +
      '<button class="s81rd" data-s81="mon" data-v="-1">&lsaquo;</button>' +
      '<b>' + y + '년 ' + mo + '월</b>' +
      '<button class="s81rd" data-s81="mon" data-v="1">&rsaquo;</button></div>' +
      '<button class="s81btn" data-s81="today">오늘</button></div>' +
      '<div class="s81wh"><span>월</span><span>화</span><span>수</span><span>목</span><span>금</span><span>토</span><span>일</span></div>' +
      '<div class="s81cal">' + cells + '</div>';
  }

  var REACTIONS = [['good', '잘 먹음'], ['normal', '보통'], ['little', '조금'], ['refused', '거부']];

  function mealListHtml(day) {
    var list = dayMeals(day);
    if (!list.length) return '<p class="s81hint" style="margin:0">아직 등록한 끼니가 없어요. 아래 “+ 한 끼 등록”을 눌러 주세요.</p>';
    // 아침 → 점심 → 저녁 → 간식 순으로 보여준다
    var ord = { b: 0, l: 1, d: 2, s: 3 };
    return list.slice().sort(function (a, b) { return (ord[a.slot] || 9) - (ord[b.slot] || 9); })
      .map(function (m) {
        return '<div class="s81meal">' +
          '<div class="tp"><span class="sl">' + esc(slotName(m.slot)) + '</span>' +
          '<span class="nm">' + esc(m.name || '(이름 없음)') + '</span>' +
          '<button class="s81del" data-s81="edit" data-v="' + esc(m.id) + '">고치기</button>' +
          '<button class="s81del" data-s81="del" data-v="' + esc(m.id) + '">삭제</button></div>' +
          ((m.ing && m.ing.length) ? '<div class="ig">' + esc(m.ing.join(' · ')) + '</div>' : '') +
          '<div class="s81rec">' + REACTIONS.map(function (r) {
            return '<button aria-pressed="' + (m.react === r[0]) + '" data-s81="react" data-v="' +
              esc(m.id) + '|' + r[0] + '">' + r[1] + '</button>';
          }).join('') + '</div></div>';
      }).join('');
  }

  function chipsHtml() {
    var cnt = recentUse();
    return GROUPS.map(function (g) {
      var list = sortByUse(ingOf(g), cnt);   // 자주 쓴 재료가 맨 앞
      return '<div class="s81gtitle">' + esc(g) + '</div><div class="s81chips" data-grp="' + esc(g) + '">' +
        list.map(function (n) {
          return '<button class="s81chip' + (S.ing.indexOf(n) >= 0 ? ' on' : '') +
            '" data-s81="ing" data-v="' + esc(n) + '">' + esc(n) + '</button>';
        }).join('') + '</div>';
    }).join('');
  }

  function recoHtml() {
    if (!S.reco) return '';
    return '<div class="s81card" style="background:#FDF3DA;border-color:#F3C65C;margin-top:10px">' +
      '<div class="s81gtitle" style="margin-top:0">12~18개월 추천 메뉴 — 누르면 이름과 재료가 채워져요</div>' +
      SLOTS.map(function (sl) {
        var items = RECO.filter(function (r) { return r.s === sl[0]; });
        if (!items.length) return '';
        return '<div class="s81gtitle">' + sl[1] + '</div><div class="s81chips">' +
          items.map(function (r) {
            return '<button class="s81chip" data-s81="reco" data-v="' + esc(r.n) + '">' + esc(r.n) + '</button>';
          }).join('') + '</div>';
      }).join('') + '</div>';
  }

  function formHtml() {
    if (!S.open) {
      return '<div class="s81row"><button class="s81btn pri" data-s81="new" style="flex:1">+ 한 끼 등록</button></div>';
    }
    return '<div class="s81card" id="s81form" style="border-color:#F2925C">' +
      '<div class="s81lab" style="margin-top:0">1 · 어느 끼니인가요</div>' +
      '<div class="s81row" style="margin-top:0">' +
      SLOTS.map(function (sl) {
        return '<button class="s81btn' + (S.slot === sl[0] ? ' on' : '') + '" data-s81="slot" data-v="' + sl[0] + '">' + sl[1] + '</button>';
      }).join('') + '</div>' +
      '<div class="s81lab">2 · 메뉴 이름</div>' +
      '<input type="text" id="s81name" placeholder="예) 소고기 밥볼" value="' + esc(S.name) + '">' +
      '<div class="s81row"><button class="s81btn" data-s81="recotoggle">' +
      (S.reco ? '추천 닫기' : '추천에서 고르기') + '</button></div>' +
      recoHtml() +
      '<div class="s81lab">3 · 주재료 고르기 (여러 개)</div>' +
      '<div id="s81chips">' + chipsHtml() + '</div>' +
      '<div class="s81lab">목록에 없나요 · 직접 넣기</div>' +
      '<div style="display:flex;gap:8px"><input type="text" id="s81newing" placeholder="재료 이름" style="flex:1">' +
      '<select id="s81newgrp" style="width:112px">' +
      GROUPS.map(function (g) { return '<option value="' + esc(g) + '">' + esc(g) + '</option>'; }).join('') +
      '</select><button class="s81btn" data-s81="adding">추가</button></div>' +
      '<div class="s81row" style="margin-top:16px">' +
      '<button class="s81btn pri" data-s81="done" style="flex:1">마감</button>' +
      '<button class="s81btn" data-s81="cancel">취소</button></div></div>';
  }

  function renderMeal() {
    injectCss();
    var m = mainEl(); if (!m) return;
    var sy = window.scrollY;
    var pickTxt = parse(S.pick).getMonth() + 1 + '월 ' + parse(S.pick).getDate() + '일';
    var am = ageMonths(S.pick);
    m.className = 's81';
    m.innerHTML =
      '<div class="s81card" style="margin-bottom:10px">' +
      '<b style="font-size:15px">' + esc(BABY) + ' · 만 ' + am + '개월</b>' +
      '<div class="s81hint" style="margin:6px 0 0">' + esc(STAGE_TIP) + '</div></div>' +
      calHtml() +
      '<div class="s81sec"><h2>' + pickTxt + '</h2><span class="s81hint" style="margin:0">' +
      dayMeals(S.pick).length + '끼 기록</span></div>' +
      '<div class="s81card">' + mealListHtml(S.pick) + '</div>' +
      formHtml();
    scrollTo0(sy);
  }

  /* ────────────────────────────────────────────────────────────────
     12. 영양 탭 그리기 — 식품군 "횟수"만 센다
     세는 방법: 한 끼에 같은 군은 한 번만 센다.
       예) 당근·애호박·파가 한 끼에 들어가도 채소는 1회.
     ──────────────────────────────────────────────────────────────── */
  function countGroups(from, to) {
    var out = {};
    GROUPS.forEach(function (g) { out[g] = 0; });
    eachDay(function (day, list) {
      if (day < from || day > to) return;
      list.forEach(function (meal) {
        var seen = {};
        (meal.ing || []).forEach(function (n) {
          var g = groupOf(n);
          if (g && !seen[g]) { seen[g] = 1; out[g]++; }
        });
      });
    });
    return out;
  }

  function renderNut() {
    injectCss();
    var m = mainEl(); if (!m) return;
    var sy = window.scrollY;
    var t = todayISO(), from, to, goalOf, head, note;

    if (S.nutRange === 'week') {
      from = monday(t); to = addDays(from, 6);
      // 이번 주는 아직 지나지 않은 날이 있으므로, 지난 날 수만큼만 목표를 잡는다
      var elapsedW = Math.min(7, diffDays(from, t) + 1);
      goalOf = function (g) { return WEEK_GOAL[g] * elapsedW / 7; };
      head = parse(from).getMonth() + 1 + '/' + parse(from).getDate() + ' – ' +
        (parse(to).getMonth() + 1) + '/' + parse(to).getDate();
      note = '이번 주 ' + elapsedW + '일이 지났어요. 지난 날 수에 맞춰 견줍니다.';
    } else {
      from = t.slice(0, 7) + '-01';
      var last = new Date(+t.slice(0, 4), +t.slice(5, 7), 0).getDate();
      to = t.slice(0, 7) + '-' + pad(last);
      var elapsedM = +t.slice(8, 10);
      // 월간 권장 = 주간 권장 × 4.3 · 지난 날 수 비율로 환산
      goalOf = function (g) { return WEEK_GOAL[g] * MONTH_FACTOR * elapsedM / last; };
      head = +t.slice(5, 7) + '월';
      note = '이번 달 ' + elapsedM + '일이 지났어요. 월 권장은 주간 권장 × 4.3로 잡습니다.';
    }

    var cnt = countGroups(from, to);
    var rows = GROUPS.map(function (g) {
      var goal = goalOf(g), have = cnt[g];
      var full = (S.nutRange === 'week') ? WEEK_GOAL[g] : Math.round(WEEK_GOAL[g] * MONTH_FACTOR);
      return { g: g, have: have, goal: goal, full: full, lack: have < Math.floor(goal) };
    });
    var lacking = rows.filter(function (r) { return r.lack; })
      .sort(function (a, b) { return (a.have / (a.goal || 1)) - (b.have / (b.goal || 1)); });
    var filled = rows.filter(function (r) { return !r.lack; });

    function bar(r) {
      var w = Math.min(100, r.full ? Math.round(r.have / r.full * 100) : 0);
      return '<div class="s81nrow"><span class="gl">' + esc(r.g) + '</span>' +
        '<span class="s81bar"><i class="' + (r.lack ? 'low' : '') + '" style="width:' + w + '%"></i></span>' +
        '<span class="s81nv">' + r.have + '회 / ' + r.full + '회</span></div>';
    }

    var tip = '';
    if (lacking.length) {
      var w0 = lacking[0];
      tip = '<div class="s81tip">이번 ' + (S.nutRange === 'week' ? '주' : '달') + ' ' +
        esc(josa(w0.g, '이 ', '가 ')) + (w0.have ? w0.have + '회뿐이에요' : '없었어요') +
        '. ' + esc(ADVICE[w0.g] || '') + '.</div>';
    } else {
      tip = '<div class="s81tip">일곱 가지 군을 고루 챙겼어요. 지금처럼만 해 주세요.</div>';
    }

    m.className = 's81';
    m.innerHTML =
      '<div class="s81sec"><div class="s81nav"><b>' + esc(head) + '</b></div>' +
      '<div style="display:flex;gap:6px">' +
      '<button class="s81btn' + (S.nutRange === 'week' ? ' on' : '') + '" data-s81="nrange" data-v="week">이번 주</button>' +
      '<button class="s81btn' + (S.nutRange === 'month' ? ' on' : '') + '" data-s81="nrange" data-v="month">이번 달</button>' +
      '</div></div>' +
      tip +
      (lacking.length ?
        '<div class="s81sec"><h2>모자란 것</h2></div>' +
        lacking.map(function (r) {
          return '<div class="s81lack"><b>' + esc(r.g) + ' ' + r.have + '회</b> · ' +
            (S.nutRange === 'week' ? '주 ' : '월 ') + r.full + '회 권장</div>';
        }).join('') : '') +
      '<div class="s81sec"><h2>' + (lacking.length ? '채운 것' : '모두 채웠어요') + '</h2></div>' +
      '<div class="s81card">' + (filled.length ? filled.map(bar).join('') :
        '<p class="s81hint" style="margin:0">아직 채운 군이 없어요.</p>') + '</div>' +
      (lacking.length ? '<div class="s81card">' + lacking.map(bar).join('') + '</div>' : '') +
      '<p class="s81hint">' + esc(note) + ' 한 끼에 같은 군은 한 번만 셉니다. ' +
      '칼로리나 영양소 양은 계산하지 않아요 — 등록한 끼니의 재료만 셉니다.</p>' +
      '<p class="s81hint">12~18개월 주간 권장 · 곡류 21 · 고기 4 · 생선 2 · 달걀·콩 5 · 채소 14 · 과일 7 · 유제품 7</p>';
    scrollTo0(sy);
  }

  /* ────────────────────────────────────────────────────────────────
     13. 육아 탭 — 기존 내용 "아래에" 접종·검진 블록을 덧붙인다
     ⛔ 기존 육아 화면(외출·건강관리 카드)은 지우지 않는다.
     ──────────────────────────────────────────────────────────────── */
  function vaxHtml() {
    var t = todayISO();
    var todo = [], done = [];
    VAX.forEach(function (v) { (vax[v.id] && vax[v.id].date) ? done.push(v) : todo.push(v); });
    todo.sort(function (a, b) { return a.d < b.d ? -1 : 1; });

    var next = todo[0];
    var head = '';
    if (next) {
      var dd = diffDays(t, next.d);
      var ddTxt = dd > 0 ? 'D-' + dd : (dd === 0 ? 'D-DAY' : '지남 ' + (-dd) + '일');
      head = '<div class="s81card s81next"><div class="s81hint" style="margin:0 0 4px">다음 접종</div>' +
        '<h2>' + esc(next.n) + '</h2>' +
        '<div style="display:flex;align-items:baseline;gap:10px;margin-top:6px">' +
        '<span class="dd">' + esc(ddTxt) + '</span>' +
        '<span style="font-size:14px;color:#7C7065">' + (+next.d.slice(5, 7)) + '월 ' + (+next.d.slice(8, 10)) + '일 · ' + esc(next.m) + '</span>' +
        '</div><div class="s81hint" style="margin:8px 0 0">권장 ' + esc(next.r) + ' · ' + esc(next.p) + '</div></div>';
    }

    function row(v, isDone) {
      var open = (S.vaxOpen === v.id);
      return '<div class="s81vx' + (isDone ? ' done' : '') + '"><div class="bd">' +
        '<div class="t">' + esc(v.n) + '</div>' +
        '<div class="s">' + (isDone
          ? '맞은 날 ' + esc(vax[v.id].date)
          : esc(v.d) + ' 예정 · ' + esc(v.m) + ' · 권장 ' + esc(v.r) + ' (' + esc(v.p) + ')') + '</div>' +
        (open ? '<div style="display:flex;gap:6px;margin-top:8px">' +
          '<input type="date" id="s81vaxdate" value="' + esc(v.d) + '" style="flex:1">' +
          '<button class="s81btn pri" data-s81="vaxsave" data-v="' + esc(v.id) + '">저장</button></div>' : '') +
        '</div>' +
        (isDone
          ? '<button class="s81del" data-s81="vaxundo" data-v="' + esc(v.id) + '">되돌리기</button>'
          : '<button class="s81btn" data-s81="vaxdo" data-v="' + esc(v.id) + '">맞았어요</button>') +
        '</div>';
    }

    /* 전체 일정 — 파일에 적힌 순서(날짜순) 그대로 한 줄씩 */
    var all = VAX.slice().sort(function (a, b) { return a.d < b.d ? -1 : 1; });

    function schRow(v) {
      var isDone = !!(vax[v.id] && vax[v.id].date);
      var open = (S.vaxOpen === v.id);
      var dd = diffDays(t, v.d);
      var tag = isDone ? '맞음'
        : (dd > 0 ? 'D-' + dd : (dd === 0 ? 'D-DAY' : '지남 ' + (-dd) + '일'));
      var tagBg = isDone ? '#E8F3EC' : (dd < 0 ? '#FDE9E4' : '#FFF1E6');
      var tagFg = isDone ? '#3C7A55' : (dd < 0 ? '#C0543A' : '#B4702F');

      return '<div style="padding:11px 0;border-top:1px solid #F0E7DE' + (isDone ? ';opacity:.55' : '') + '">' +
        '<div style="display:flex;align-items:center;gap:8px">' +
          '<span style="font-size:13px;color:#8A7C70;min-width:88px">' + esc(v.d) + '</span>' +
          '<b style="font-size:15px;flex:1">' + esc(v.n) + '</b>' +
          '<span style="font-size:12px;padding:3px 8px;border-radius:999px;background:' + tagBg + ';color:' + tagFg + '">' + esc(tag) + '</span>' +
        '</div>' +
        '<div style="font-size:12px;color:#9A8C80;margin-top:4px;line-height:1.6">' +
          esc(v.w) + ' · ' + esc(v.m) + ' · 간격 ' + esc(v.g) + '<br>' +
          '권장 ' + esc(v.r) + ' (' + esc(v.p) + ')' +
          (isDone ? '<br>맞은 날 ' + esc(vax[v.id].date) : '') +
        '</div>' +
        (open ? '<div style="display:flex;gap:6px;margin-top:8px">' +
          '<input type="date" id="s81vaxdate" value="' + esc(v.d) + '" style="flex:1">' +
          '<button class="s81btn pri" data-s81="vaxsave" data-v="' + esc(v.id) + '">저장</button></div>' : '') +
        '<div style="margin-top:7px">' +
          (isDone
            ? '<button class="s81del" data-s81="vaxundo" data-v="' + esc(v.id) + '">되돌리기</button>'
            : '<button class="s81btn" data-s81="vaxdo" data-v="' + esc(v.id) + '">맞았어요</button>') +
        '</div>' +
      '</div>';
    }

    return '<div class="s81sec"><h2>예방접종 일정</h2><span class="s81hint" style="margin:0">전체 ' + all.length + '건 · 남은 ' + todo.length + '건</span></div>' +
      head +
      '<div class="s81card" style="padding-top:2px">' +
        '<div class="s81hint" style="margin:6px 0 2px">2025.12.05 출생 기준 · 한 번에 한 종류씩</div>' +
        all.map(schRow).join('') +
      '</div>' +
      '<details class="s81fold"><summary>지난 접종 기록 (' + VAX_DONE_PAST.length + '종)</summary><ul>' +
      VAX_DONE_PAST.map(function (x) { return '<li>' + esc(x) + '</li>'; }).join('') + '</ul></details>' +
      '<details class="s81fold"><summary>접종 전후 안내</summary><ul>' +
      VAX_NOTE.map(function (x) { return '<li>' + esc(x) + '</li>'; }).join('') + '</ul></details>';
  }

  function checkupHtml() {
    var c = CHECKUP;
    return '<div class="s81sec"><h2>영유아 검진</h2><span class="s81hint" style="margin:0">' + esc(c.round) + '</span></div>' +
      '<div class="s81card">' +
      '<div style="display:flex;align-items:baseline;justify-content:space-between">' +
      '<b style="font-size:15px">' + esc(c.date) + '</b>' +
      '<span class="s81hint" style="margin:0">' + esc(c.place) + '</span></div>' +
      '<div style="margin-top:12px">' + c.items.map(function (it) {
        return '<div class="s81pct"><span class="l">' + esc(it.n) + '</span>' +
          '<span class="v">' + esc(it.v) + '</span>' +
          '<span class="b"><i style="width:' + it.p + '%"></i></span>' +
          '<span class="p">' + it.p + '%</span></div>';
      }).join('') + '</div>' +
      '<p class="s81hint" style="margin-top:10px">막대와 % 는 또래 100명 중 순서(백분위)예요.</p>' +
      '</div>' +
      '<div class="s81card">' +
      '<div style="display:flex;align-items:center;gap:9px">' +
      '<span style="font-size:13px;color:#ADA093">종합판정</span>' +
      '<b style="font-size:19px;color:#6FBFA0">' + esc(c.verdict) + '</b></div>' +
      '<p style="margin:9px 0 0;font-size:13.5px;line-height:1.6">' + esc(c.opinion) + '</p>' +
      '<div style="margin-top:10px">' + c.ok.map(function (x) {
        return '<span class="s81ok">' + esc(x) + '</span>';
      }).join('') + '</div>' +
      '<p class="s81hint" style="margin-top:10px">건강교육 · ' + esc(c.edu.join(' · ')) + '</p>' +
      '</div>' +
      '<div class="s81card" style="background:#E7F0FA;border-color:#77A8D8">' +
      '<b style="font-size:14px">다음 검진 · ' + esc(c.next) + '</b>' +
      '<p class="s81hint" style="margin:6px 0 0;color:#5B7A99">참고로만 표시한 차수예요. 정확한 시기는 병원에서 확인해 주세요.</p>' +
      '</div>';
  }

  // 기존 육아 허브 화면 아래에 덧붙인다 (허브를 못 찾으면 건너뛴다)
  function appendCare() {
    var m = mainEl(); if (!m) return;
    var hub = m.querySelector('[data-care="health"], .care-hero');
    if (!hub) return;                       // 허브가 아니면(외출 목록 등) 아무것도 하지 않는다
    var old = document.getElementById('s81care');
    if (old && old.parentNode) old.parentNode.removeChild(old);
    injectCss();
    var box = document.createElement('div');
    box.id = 's81care';
    box.className = 's81';
    box.style.marginTop = '4px';
    box.innerHTML = vaxHtml() + checkupHtml();
    m.appendChild(box);
  }

  /* ────────────────────────────────────────────────────────────────
     14. 탭바 — 식단 · 영양 · 육아 · 설정 네 개만 보이게
     ⛔ 버튼을 지우지 않고 감추기만 한다(기존 코드가 다시 그려도 깨지지 않게).
     ──────────────────────────────────────────────────────────────── */
  var HIDE = ['tab:shop', 'tab:food'];      // 준비 · 재료는 뺀다
  function trimTabs() {
    var nav = document.getElementById('tabbar'); if (!nav) return;
    HIDE.forEach(function (a) {
      var b = nav.querySelector('[data-a="' + a + '"]');
      if (b && b.style.display !== 'none') b.style.display = 'none';
    });
    // 내 탭이 켜져 있을 때 표시도 맞춰 준다
    var t = curTab();
    if (t === 'cal' || t === 'nut') {
      nav.querySelectorAll('button').forEach(function (b) {
        b.setAttribute('aria-selected', String(b.dataset.a === 'tab:' + t));
      });
    }
  }

  /* ────────────────────────────────────────────────────────────────
     15. 그리기 가로채기 — 기존 render 를 감싼다
     식단(cal) · 영양(nut) 은 내가 그리고, 나머지는 기존 화면 그대로.
     ──────────────────────────────────────────────────────────────── */
  var hasRender = (typeof render === 'function');
  var baseRender = hasRender ? render : null;

  // 기존 앱의 tab 값을 못 읽을 때를 대비한 내 쪽 기록
  var myTab = null;

  function curTab() {
    if (typeof tab !== 'undefined') return tab;
    return myTab;
  }
  function mine() {
    var t = curTab();
    return t === 'cal' || t === 'nut';
  }

  function drawMine() {
    try { if (typeof bar === 'function') bar(); } catch (e) { }
    if (curTab() === 'nut') renderNut(); else renderMeal();
    trimTabs();
  }

  if (hasRender) {
    render = function (keep) {
      try {
        if (mine()) { drawMine(); return; }
        var r = baseRender(keep);
        trimTabs();
        // 육아 탭이면 기존 화면 아래에 접종·검진을 붙인다
        if (typeof tab !== 'undefined' && tab === 'outing') {
          appendCare();
          setTimeout(appendCare, 0);        // 다른 모듈이 뒤늦게 다시 그려도 붙게
          setTimeout(appendCare, 140);
        }
        return r;
      } catch (e) {
        // 내가 터져도 기존 화면은 살려 둔다
        try { return baseRender ? baseRender(keep) : undefined; } catch (e2) { }
      }
    };
  } else {
    // render 를 못 찾았을 때 — 탭 버튼을 직접 듣고 내 화면만 그린다
    document.addEventListener('click', function (e) {
      var b = e.target.closest && e.target.closest('[data-a^="tab:"]');
      if (!b) return;
      var k = b.dataset.a.slice(4);
      if (k === 'cal' || k === 'nut') {
        myTab = k;
        try { if (typeof tab !== 'undefined') tab = k; } catch (e2) { }
        drawMine();
      }
    }, false);
  }

  /* ────────────────────────────────────────────────────────────────
     16. 내 화면의 누름 처리
     data-s81 이 붙은 것만 내가 가져간다(기존 data-a 와 부딪히지 않는다).
     ──────────────────────────────────────────────────────────────── */
  function syncName() {   // 다시 그리기 전에 타이핑한 이름을 상태에 담아 둔다
    var el = document.getElementById('s81name');
    if (el) S.name = el.value;
  }

  function newId() { return 'm' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6); }

  document.addEventListener('click', function (e) {
    var el = e.target.closest && e.target.closest('[data-s81]');
    if (!el) return;
    var a = el.dataset.s81, v = el.dataset.v || '';
    e.preventDefault(); e.stopPropagation();
    if (e.stopImmediatePropagation) e.stopImmediatePropagation();

    /* --- 달력 --- */
    if (a === 'day') { syncName(); S.pick = v; S.month = v.slice(0, 7); renderMeal(); return; }
    if (a === 'mon') {
      syncName();
      var y = +S.month.slice(0, 4), mo = +S.month.slice(5, 7) + (+v);
      var d2 = new Date(y, mo - 1, 1);
      S.month = d2.getFullYear() + '-' + pad(d2.getMonth() + 1);
      renderMeal(); return;
    }
    if (a === 'today') { syncName(); S.pick = todayISO(); S.month = S.pick.slice(0, 7); renderMeal(); return; }

    /* --- 등록 창 --- */
    if (a === 'new') { S.open = true; S.editId = null; S.name = ''; S.ing = []; S.reco = false; S.slot = 'l'; renderMeal(); return; }
    if (a === 'cancel') { S.open = false; S.editId = null; S.name = ''; S.ing = []; S.reco = false; renderMeal(); return; }
    if (a === 'recotoggle') { syncName(); S.reco = !S.reco; renderMeal(); return; }

    // 끼니 고르기 — 다시 그리지 않고 표시만 바꾼다(타이핑이 날아가지 않게)
    if (a === 'slot') {
      S.slot = v;
      var box = el.parentNode;
      if (box) box.querySelectorAll('[data-s81="slot"]').forEach(function (b) {
        b.classList.toggle('on', b.dataset.v === v);
      });
      return;
    }

    // 재료 톡톡 — 역시 다시 그리지 않는다
    if (a === 'ing') {
      var i = S.ing.indexOf(v);
      if (i >= 0) S.ing.splice(i, 1); else S.ing.push(v);
      el.classList.toggle('on', S.ing.indexOf(v) >= 0);
      return;
    }

    // 추천에서 고르기 → 이름과 재료가 자동으로 채워진다(그 뒤 고쳐도 된다)
    if (a === 'reco') {
      var r = null;
      for (var k = 0; k < RECO.length; k++) if (RECO[k].n === v) { r = RECO[k]; break; }
      if (!r) return;
      S.name = r.n; S.ing = r.g.slice(); S.slot = r.s;
      var nm = document.getElementById('s81name'); if (nm) nm.value = r.n;
      document.querySelectorAll('#s81chips .s81chip').forEach(function (c) {
        c.classList.toggle('on', S.ing.indexOf(c.dataset.v) >= 0);
      });
      document.querySelectorAll('[data-s81="slot"]').forEach(function (b) {
        b.classList.toggle('on', b.dataset.v === S.slot);
      });
      return;
    }

    // 직접 넣기 — 그 군에 남는다
    if (a === 'adding') {
      var inp = document.getElementById('s81newing'), sel = document.getElementById('s81newgrp');
      if (!inp || !sel) return;
      var name = (inp.value || '').trim(), grp = sel.value;
      if (!name) return;
      if (!customIng[grp]) customIng[grp] = [];
      if (BASE_ING[grp].indexOf(name) < 0 && customIng[grp].indexOf(name) < 0) {
        customIng[grp].push(name);
        save(K_ING, customIng);
      }
      if (S.ing.indexOf(name) < 0) S.ing.push(name);
      inp.value = '';
      // 칩 하나만 새로 끼워 넣는다(화면을 통째로 다시 그리지 않는다)
      var wrap = document.querySelector('#s81chips .s81chips[data-grp="' + grp + '"]');
      if (wrap) {
        var btn = document.createElement('button');
        btn.className = 's81chip on'; btn.setAttribute('data-s81', 'ing'); btn.setAttribute('data-v', name);
        btn.textContent = name; wrap.appendChild(btn);
      }
      return;
    }

    // 마감 — 한 끼 등록
    if (a === 'done') {
      syncName();
      var nm2 = (S.name || '').trim();
      if (!nm2 && !S.ing.length) { S.open = false; renderMeal(); return; }
      if (!meals[S.pick] || !Array.isArray(meals[S.pick])) meals[S.pick] = [];
      if (S.editId) {
        var list = meals[S.pick];
        for (var j = 0; j < list.length; j++) {
          if (list[j].id === S.editId) { list[j].name = nm2; list[j].ing = S.ing.slice(); list[j].slot = S.slot; break; }
        }
      } else {
        meals[S.pick].push({ id: newId(), slot: S.slot, name: nm2, ing: S.ing.slice(), react: '' });
      }
      saveMeals();
      S.open = false; S.editId = null; S.name = ''; S.ing = []; S.reco = false;
      renderMeal(); return;
    }

    /* --- 등록한 끼니 다루기 --- */
    if (a === 'react') {                   // 먹은 양 — 나중에 눌러도 된다
      var p = v.split('|'), id = p[0], rc = p[1];
      (meals[S.pick] || []).forEach(function (m) {
        if (m.id === id) m.react = (m.react === rc ? '' : rc);
      });
      saveMeals(); renderMeal(); return;
    }
    if (a === 'del') {
      var arr = meals[S.pick] || [];
      meals[S.pick] = arr.filter(function (m) { return m.id !== v; });
      if (!meals[S.pick].length) delete meals[S.pick];
      saveMeals(); renderMeal(); return;
    }
    if (a === 'edit') {
      var tgt = null;
      (meals[S.pick] || []).forEach(function (m) { if (m.id === v) tgt = m; });
      if (!tgt) return;
      S.open = true; S.editId = v; S.name = tgt.name || ''; S.ing = (tgt.ing || []).slice();
      S.slot = tgt.slot || 'l'; S.reco = false;
      renderMeal(); return;
    }

    /* --- 영양 탭 --- */
    if (a === 'nrange') { S.nutRange = v; renderNut(); return; }

    /* --- 접종 --- */
    if (a === 'vaxdo') { S.vaxOpen = v; appendCare(); return; }
    if (a === 'vaxsave') {
      var di = document.getElementById('s81vaxdate');
      var dv = di && di.value ? di.value : '';
      if (!dv) { S.vaxOpen = null; appendCare(); return; }
      vax[v] = { date: dv };
      save(K_VAX, vax);
      S.vaxOpen = null; appendCare(); return;
    }
    if (a === 'vaxundo') { delete vax[v]; save(K_VAX, vax); S.vaxOpen = null; appendCare(); return; }
  }, true);

  /* ────────────────────────────────────────────────────────────────
     17. 시작
     ──────────────────────────────────────────────────────────────── */
  /* 화면 어딘가에 적힌 옛 버전 표기(v80…)를 지금 버전으로 고쳐 쓴다.
     기존 파일은 건드리지 않고, 보이는 글자만 바꾼다. */
  var VER_NOW = 'v81-simple';
  function fixVersionText() {
    try {
      var w = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT, null);
      var n;
      while ((n = w.nextNode())) {
        var s = n.nodeValue;
        if (!s || s.length > 80) continue;
        if (s.indexOf('v80') === -1) continue;
        var t = s.replace(/(?:\d{8}-)?v80[0-9A-Za-z-]*/g, VER_NOW);
        if (t !== s) n.nodeValue = t;
      }
    } catch (e) { }
  }

  injectCss();
  migrateOnce();
  trimTabs();
  fixVersionText();
  try { setTimeout(fixVersionText, 800); setTimeout(fixVersionText, 2500); } catch (e) { }

  // 다른 모듈이 탭바를 다시 그려도 네 개만 보이게 유지한다.
  // (값을 바꿔야 할 때만 바꾸므로 감시가 되돌이표를 만들지 않는다)
  try {
    var obs = new MutationObserver(function () { trimTabs(); fixVersionText(); });
    obs.observe(TABBAR, { childList: true, subtree: true });
  } catch (e) { }

  // 지금 열려 있는 탭이 내 탭이면 바로 다시 그린다
  try {
    if (mine()) drawMine();
    else if (typeof tab !== 'undefined' && tab === 'outing') appendCare();
  } catch (e) { }
})();
