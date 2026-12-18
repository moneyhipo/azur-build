import { KIND, ELEMENT_COLOR, ELEMENT, ROLE, KIBO_STAGE, KIBO_TAG, paramName, elements } from "./terms.js?v=66c6f70503";
import { kindIcon, kiboArt } from "./art.js?v=c12c859a85";
import { MARK_RULES, MARK_EFFECTS } from "./marks.js?v=4751e24970";
import { applySkillFix } from "./skillfix.js?v=3da2578f33";
import { SKILL_BUFFS } from "./skillbuffs.js?v=f4b930b37b";
import { GRADE_BUFFS } from "./gradebuffs.js?v=80d5be898b";
import { SOUL_BUFFS } from "./soulbuffs.js?v=9ed3ed9d6a";
import { applyCasts, castOf } from "./casts.js?v=6ef8782133";
import { readKiboShot, GRADE_LV } from "./shot.js?v=9f31d6d454";
import { DATA as BD, loadBuildData, charStats, finalStats, stepDamage, overDamage, MARK_MAX, resolveBuild, statName, isPct,
  talentSkillUp, SKILL_UP_SLOT, soulStar, soulStarMax, soulSkillText, kiboBondLv, kiboBondMax,
  kiboSS, KIBO_SS_MAX, KIBO_SS_DEFAULT, kiboBuffText, kiboBuffHits, fromAttrId, kiboUseStats, kiboFinal, kiboPartyStats, finalWith, breakDamage, overAfter, kiboDnaSlots, fxParse,
  kiboLv, KIBO_LV_MAX, KIBO_POT, KIBO_POT_CRIT, KIBO_POT_GRADE, kiboPotLv, favorLv, favorMax, TOTEM_MAX, totemLv, accountLines, KIBO_LV_DEFAULT,
  ENEMY_DEFAULT, ENEMY_REF, ENEMY_ELS, enemyDefOf, lvBase, gearQLabel, gearQ } from "./build.js?v=1a7dae1888";

const STORE_KEY = "azur-build-v1";
const COMBAT_KINDS = ["normal", "battle", "link", "ultimate"];
const SLOT_LABEL = ["캐릭터(주)", "캐릭터2", "캐릭터3"];

const $ = (sel) => document.querySelector(sel);

function el(tag, attrs = {}, ...children) {
  const e = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (k === "class") e.className = v;
    else if (k === "style") e.style.cssText = v;
    else if (k.startsWith("on")) e.addEventListener(k.slice(2), v);
    else if (v !== undefined && v !== null && v !== false) e.setAttribute(k, v);
  }
  for (const c of children.flat()) {
    if (c === null || c === undefined || c === false) continue;
    e.append(c instanceof Node ? c : document.createTextNode(String(c)));
  }
  return e;
}

// 숫자 표시: Intl 포매터를 한 번만 만들어 쓴다(toLocaleString을 매번 부르면 느림)
const NF1 = new Intl.NumberFormat("ko-KR", { maximumFractionDigits: 1 });
const NF0 = new Intl.NumberFormat("ko-KR", { maximumFractionDigits: 0 });
const pct = (x) => `${NF1.format(x * 100)}%`;
const elColor = (ch) => ELEMENT_COLOR[ch?.element?.split(/[、,]/)[0]] ?? "#9ca3af"; // 속성이 둘이면 첫 번째 색

let CHARS = [];
let byId = new Map();
let KIBOS = []; // web/data/kibo.json (없으면 빈 목록)
let kiboById = new Map();

// 빌드 하나: 파티 3칸(캐릭터 id), 캐릭터별 스킬 레벨, 흐름표 단계, 키보(캐릭터 id → 키보 id),
// build(캐릭터 id → 별의 은총·조율·영자·장비, web/build.js)
// 탭마다 빌드 하나. state = 지금 보고 있는 빌드(store.builds의 한 항목)
const blankBuild = (name) => ({ name, party: [null, null, null], levels: {}, steps: [], kibo: {}, broken: false, build: {}, acct: {}, enemy: { ...ENEMY_DEFAULT } });
let store = { builds: [], active: 0, view: "build" }; // view: "build" | "compare"
let state = blankBuild("빌드 1");

function fixBuild(b, i) {
  b.name ||= `빌드 ${i + 1}`;
  b.party = (Array.isArray(b.party) ? b.party : [null, null, null]).map((id, j, arr) => (byId.has(id) && arr.indexOf(id) === j ? id : null));
  b.kibo ??= {};
  b.steps = (b.steps ?? []).filter((st) => st.mark || (b.party[st.p] === st.c && (st.kibo == null || b.kibo[st.c] === st.kibo)));
  // 예전 빌드: 한 번 시전 묶음(web/casts.js)의 칸을 따로 눌러 둔 것 → 묶음 첫 칸 하나로(바로 앞이 같은 묶음이면 지움)
  b.steps = b.steps.reduce((acc, st) => {
    const g = st.kibo == null && !st.mark ? castOf(byId.get(st.c)?.skills.find((x) => x.slot === st.slot), st.param) : null;
    if (!g || st.param === g.ks[0]) { acc.push(st); return acc; }
    const prev = acc[acc.length - 1];
    if (prev && prev.c === st.c && prev.slot === st.slot && g.ks.includes(prev.param)) return acc;
    acc.push({ ...st, param: g.ks[0] });
    return acc;
  }, []);
  b.levels ??= {};
  b.build ??= {};
  b.broken ??= false;
  b.acct ??= {}; // 계정 공용 버프(요리·도감·토템) — 빌드마다 따로
  b.enemy = { ...ENEMY_DEFAULT, ...(b.enemy ?? {}) }; // 적(허수아비) — 사용자가 직접 넣는 값
  return b;
}

function load() {
  let s = null;
  try { s = JSON.parse(localStorage.getItem(STORE_KEY)); } catch { /* 저장된 게 없거나 깨짐 */ }
  if (s?.builds?.length) store = { ...store, ...s };
  else store.builds = [{ ...blankBuild("빌드 1"), ...(s && Array.isArray(s.party) ? s : {}) }]; // 탭 전 저장(빌드 하나)을 옮김
  store.builds = store.builds.map(fixBuild);
  if (!(store.active >= 0 && store.active < store.builds.length)) store.active = 0;
  state = store.builds[store.active];
}

// 계산 캐시: 상태가 바뀌면(save·renderAll) REV가 올라가 statsOf·evaluate를 새로 계산한다.
// 비교 화면(withBuild)은 state 객체가 달라 따로 계산된다
let REV = 0;
const memo = (key, fn) => {
  const c = memo.box.get(key);
  if (c && c.rev === REV && c.state === state) return c.val;
  const val = fn();
  memo.box.set(key, { rev: REV, state, val });
  return val;
};
memo.box = new Map();
function save() {
  REV++;
  localStorage.setItem(STORE_KEY, JSON.stringify(store));
}

// 다른 빌드를 잠깐 지금 빌드로 놓고 계산(비교 화면용). 계산 함수들이 전역 state를 읽기 때문
function withBuild(b, fn) {
  const keep = state;
  state = b;
  try { return fn(); } finally { state = keep; }
}

// 피해 기준이 공격력이 아니면 이름 뒤에 표시 (예: 카타루 방어력 기준 피해)
const BASE_LABEL = { def: "방어력 기준", hp: "체력 기준", kibo: "키보 공격력 기준" };
// 행동 이름: 나무위키 배율 줄 이름(param_ko, tools/parse_namu_chars.py)이 있으면 그것, 없으면 중국어 이름을 옮긴 것
function actName(skill, k) {
  if (skill.kind === "kibo") return skill.label;
  const g = castOf(skill, k);
  if (g) return g.label; // 한 번 시전에 같이 나가는 칸 묶음(web/casts.js)
  const b = BASE_LABEL[skill.param_base?.[k]];
  const n = skill.param_ko?.[k] ?? paramName(skill.params[k]);
  return b ? `${n} (${b})` : n;
}
// 스킬 이름·설명: 나무위키 한국어(name_ko·desc_ko)가 있으면 그것
const skillName = (s) => s.name_ko ?? s.name;
const skillDesc = (s) => s.desc_ko ?? s.description;
// 툴팁용: 문장마다 줄바꿈, [강공]·[회피 공격] 칸 사이는 빈 줄(사용자 12-09 "어케 읽으라는거")
const sentences = (t) => [...new Set(String(t ?? "").split(/(?<=[다요]\.|\)\.)\s*/).map((x) => x.trim()).filter(Boolean))];
const descText = (s) => String(skillDesc(s) ?? "").split(/(?=\[[^\]]+\])/).map((p) => sentences(p).join("\n")).join("\n\n");
// 행동 이름의 낱말(숫자 붙은 '1타' 같은 건 뺌)이 다 들어 있는 문장
const looseHit = (name, x) => { const w = name.split(/\s+/).filter((v) => v.length > 1 && !/\d/.test(v)); return w.length > 0 && w.every((v) => x.includes(v)); };
// 버튼 하나(행동 칸 k)의 설명만: [이름] 칸을 고르고, 그 안에서 이 행동 문장만(더 긴 다른 행동 이름이 나오는 문장은 뺌)
function descFor(s, k) {
  const full = String(skillDesc(s) ?? "");
  const secs = full.split(/(?=\[[^\]]+\])/).map((p) => { const m = /^\[([^\]]+)\]\s*/.exec(p); return m ? { name: m[1], body: p.slice(m[0].length) } : { name: "", body: p }; });
  const names = (s.param_ko ?? []).map((x) => String(x ?? "").replace(/\s*\(.*\)$/, "").trim());
  const name = names[k] ?? "";
  if (!name) return descText(s);
  const named = secs.find((x) => x.name === name) ?? secs.filter((x) => x.name && name.includes(x.name)).sort((a, b) => b.name.length - a.name.length)[0];
  const sec = named ?? secs[0];
  const head = (x) => (x.name ? `[${x.name}]\n` : "");
  const key = /「[^」]+」/.exec(name)?.[0] ?? name;
  const longer = names.filter((x, j) => j !== k && x.length > name.length && (x.includes(key) || looseHit(key, x)));
  const others = sec.name ? [] : names.filter((x, j) => j !== k && /「/.test(x)).map((x) => /「[^」]+」/.exec(x)[0]);
  const main = sec.name ? name === sec.name : k === 0;
  let ss = sentences(sec.body);
  // 단계 칸(강공 2단계, 강공 2 충전 완료 등): "2단계"·"2형"이 처음 나온 문장부터 다른 단계 번호가 나올 때까지.
  // "강인성 1단계 강화"·"최대 3단계까지"·"3단계에 걸쳐"는 단계 이름이 아니라 뺌
  const stageNo = (n) => { const m = /(\d+)\s*(단계|형)?(?:\s|$)/.exec(n); return m ? m[1] + (m[2] ?? "형") : null; }; // "강공 2" = 강공 2형
  const stageMarks = (x) => [...x.matchAll(/(최대\s*)?(\d+)\s*(단계|형)(?!\s*강화|까지|에 걸쳐)/g)].filter((m) => !m[1]).map((m) => m[2] + m[3]);
  const runOf = (st) => {
    const i0 = ss.findIndex((x) => stageMarks(x).includes(st)); if (i0 < 0) return null;
    const kind = st.replace(/^\d+/, ""); // "형" 칸 안의 "1단계" 같은 하위 단계에서는 안 끊음
    const same = (x) => stageMarks(x).filter((m) => m.endsWith(kind));
    let i1 = i0 + 1; while (i1 < ss.length && (same(ss[i1]).includes(st) || !same(ss[i1]).length)) i1++;
    return ss.slice(i0, i1);
  };
  const stage = stageNo(name);
  const stageRun = () => runOf(stage);
  const run = !main && stage ? stageRun() : null;
  let dropped = false;
  if (main || (stage && !run)) { // 기본 칸(또는 '강공 1'처럼 설명에 제 단계가 없는 칸): 다른 단계 칸 몫의 문장은 뺌
    const drop = new Set(names.filter((x, j) => j !== k).map(stageNo).filter((v) => v && v !== stage).flatMap((v) => runOf(v) ?? []));
    if (drop.size && drop.size < ss.length) { ss = ss.filter((x) => !drop.has(x)); dropped = true; }
  }
  if (run) ss = run;
  else if (!main && !dropped) {
    const strict = ss.filter((x) => x.includes(key));
    if (strict.length) ss = strict;
    else {
      const lh = ss.filter((x) => looseHit(key, x));
      if (lh.length) ss = lh;
      else {
        // 머리글에 없으면 다른 칸에서 찾는다(예: 페페 '피해 증가'는 [강공] 칸 문장)
        const hits = secs.map((x) => ({ x, ss: sentences(x.body).filter((y) => looseHit(key, y)) })).filter((v) => v.ss.length);
        if (hits.length) return hits.map((v) => head(v.x) + v.ss.join("\n")).join("\n\n");
      }
    }
  }
  ss = ss.filter((x) => !longer.some((l) => x.includes(l) || (main && looseHit(l, x))) && !(main && others.some((o) => x.includes(o))));
  if (!ss.length) ss = sentences(sec.body);
  return head(sec) + ss.join("\n");
}

function combatSkills(ch) {
  return ch.skills.filter((s) => COMBAT_KINDS.includes(s.kind) && s.levels.length);
}

// 스킬 레벨은 따로 올리지 않고 별의 은총 룬이 정한다(사용자 12-09: "그 레벨로 조정됨"):
// Lv.1 + 지금 은총 단계까지 룬의 스킬 레벨업 합. 은총 12단계 다 하면 칸마다 +10 → Lv.11.
// 성장 표가 없는 캐릭터는 예전처럼 표의 최대 레벨.
const skillBonus = (ch, skill) => talentSkillUp(ch.id, state.build[ch.id])[SKILL_UP_SLOT[skill.kind]] ?? 0;
function skillLevel(ch, skill) {
  const max = skill.levels.length;
  if (!BD.growth?.[ch.id]?.talent?.length) return max;
  return Math.max(1, Math.min(max, 1 + skillBonus(ch, skill)));
}

// ---------- 일반공격 1타씩 ----------
// 단수는 설명문("至多五段", "普攻变为三段")에서 읽는다. 타별 배율은 위키·나무위키 어디에도 없어
// 1타 = 합계 ÷ 단수로 똑같이 나눈다(화면에 ≈). 끝까지 치면 합계는 정확히 맞는다.
// 카타루·모르윈처럼 "普攻"이 두 칸(두 속성)이면 한 타에 둘 다 들어간다.
const CN_NUM = "一二三四五六七八九";
function comboOf(skill, k) {
  if (skill.kind !== "normal") return null;
  const p = skill.params[k];
  const t = skill.template ?? "";
  let m = null;
  if (p === "普攻") m = t.match(/【普攻】至多([一二三四五六七八九])段/);
  else if (p.endsWith("时普攻")) m = t.match(/普攻变为([一二三四五六七八九])段/);
  if (!m) return null;
  const ks = p === "普攻" ? skill.params.flatMap((q, j) => (q === "普攻" ? [j] : [])) : [k];
  return { hits: CN_NUM.indexOf(m[1]) + 1, ks };
}

// 단계가 각인 규칙(marks.js)의 on과 맞는지. 두 속성 일반공격은 어느 칸으로 눌러도 같은 행동
function ruleMatches(r, st, hitN) {
  if (r.on.s !== st.slot) return false;
  if (r.grade && (state.build[st.c]?.grade ?? 0) < r.grade) return false; // 조율 N단계부터 생기는 규칙(치요)
  const v = stepValue(st);
  const ks = v?.combo?.ks ?? [st.param];
  return ks.includes(r.on.k) && (r.on.hit == null || r.on.hit === hitN);
}

// 이 행동 뒤 같은 캐릭터의 일반공격이 몇 타부터 이어지는지(marks.js의 resume)
function resumeAfter(st) {
  return (MARK_RULES[st.c] ?? []).find((r) => r.resume && ruleMatches(r, st, null))?.resume ?? 0;
}

// 발마다 배율이 다른 행동(사용자 12-09 실측): 표 값은 N발 전체 합계, 발 순번마다 합계에 곱할 몫.
// 루비 강화 일반 공격: 표 920%(1레벨) = 1~6발 각 60%(20%×3타) + 7~11발 각 80%(20%×4타) + 12발째 160%(마무리 40%×4타).
// 12-10 고침(커뮤니티 제보 "1~6발 3타 / 7~12발 4타 / 12발 계수 2배"): 연습장 영상(12-09 23-17-06) 콤보가 끝까지 42타
// (= 3×6 + 4×6, 예전 "39타"는 잘못 읽음), 11발 ≈200 → 12발 ≈347로 약 2배. optimizer 타별 표 「爆发普攻终结 hit1~4」 40%도 같음
const SHOTS = { "103002:1:1": [...Array(6).fill(60 / 920), ...Array(5).fill(80 / 920), 160 / 920] };
// 같은 몫이 이어지는 발 묶기: [[첫 발, 끝 발, 몫], …]
const shotRuns = (w) => w.reduce((r, x, n) => (r.length && Math.abs(r.at(-1)[2] - x) < 1e-9 ? (r.at(-1)[1] = n + 1) : r.push([n + 1, n + 1, x]), r), []);
const shotsOf = (st) => SHOTS[`${st.c}:${st.slot}:${st.param}`] ?? null;

// 일반 공격(普攻) 단계별 배율(12-09): 1레벨 %, 단계마다 [普攻 칸별 값](칸 순서 = comboOf ks). 합계는 표와 정확히 같다.
// 근거: 외부 계산기 타별 표(_raw/ext_ref/optimizer_heroes.json) — 단계별 합이 표 합계와 맞는 캐릭터만.
// 연습장 실측(체험 캐릭터): 루비 16·26·48(4타), 한요요 18·40·42·60·220(표 합 340%에 빠진 40%는 4·5타에 20%씩 — 영상으로 확인).
// 도산소옥·멧사는 실측 단계별 피해 비율만 넣음(합계는 표 값으로 맞춰 나눔). 이제 일반 공격 단계가 있는 22명 모두 단계별 값.
const COMBO_STAGES = {
  101003: [[18], [40], [42], [60], [220]], // 한요요(연습장 5타 전부 실측 12-09: 21·46·48·69·253 ÷ 1.17)
  101007: [[16], [30], [30], [291]], // 펭펭(연습장 12-09: 21·13×3·60치명 ÷1.3). 2타는 1타 명중 시 자동 추격, 4타는 연타 횟수만큼 커지는 연속 공격 — 291%는 끝까지 연타한 최대치
  101008: [[25], [55], [64], [178]], // 페페
  101014: [[15], [35], [54], [105]], // 난향자
  102001: [[15], [25], [45], [70], [90]], // 릴리
  101010: [[20], [50], [64], [80], [128]], // 도산소옥(연습장 12-10 적 하나, 1%당 1.45: 29 / 29+15×3 / 12×8 / 29×4 / 24×8 = 20 / 20+10×3 / 8×8 / 20×4 / 16×8%, 합 342 — 표 358%와 16% 차이는 못 찾음, 비율만 씀)
  103002: [[16], [26], [48]], // 루비
  107001: [[15], [30], [66]], // 심포리아(연습장 12-10, 1%당 1.4: 21 / 21×2 / 30×3 = 15 / 15×2 / 22×3%, 합 111% 정확. 루미 자동 공격 5는 따로)
  107002: [[7], [34], [34], [91]], // 멧사(연습장 12-09, 적 2: 단계별 피해 14·68·68(치명 뺌)·182 — 4타는 14씩 13타, 적 하나 기준 비율)
  107003: [[35], [34], [80], [120]], // 아비
  108001: [[20], [40], [72], [92], [110]], // 테라라
  108002: [[20], [30], [92]], // 루루카
  108003: [[30], [60], [80]], // 미티(연습장 12-10: 화살 2/3/4발 × 15·20·20% = 30·60·80, 합 170% 정확 — 1발 17·23·23 ÷1.15)
  108005: [[24, 0], [48, 0], [35, 40]], // 카타루 [불, 땅]
  109001: [[14, 14], [30, 29], [56, 70], [94, 54], [169, 36]], // 모르윈 [번개, 바람]
  109002: [[25], [52], [14], [90], [125], [135]], // 샬레(연습장 12-09: 4~6타 141·195·216 ÷1.6 = 90·125·135 확인, 2·3타는 빠르게 이어져 표 이름 '普攻2.5'대로 나눔, 「引爆」 175% 안 터짐)
  111001: [[48], [50], [60], [105]], // 파란타
  112001: [[30], [50], [107], [66], [128]], // 캐시벨
  112002: [[10], [24], [105]], // 애니스
  199001: [[15], [32], [45], [50], [60]], // 성림자
  199003: [[20], [36], [70], [80], [130]], // 노노
  199008: [[22], [36], [48], [80]], // 메이플
};
// 이 캐릭터·칸 묶음의 단계별 몫(합계에 곱함): [[칸별 몫]…] 또는 null
function comboStageW(cid, skill, combo) {
  const t = COMBO_STAGES[cid];
  if (!t || skill.kind !== "normal" || skill.params[combo.ks[0]] !== "普攻" || t.length !== combo.hits || t[0].length !== combo.ks.length) return null;
  const tot = combo.ks.map((_, ji) => t.reduce((a, r) => a + r[ji], 0));
  return t.map((r) => r.map((x, ji) => (tot[ji] ? x / tot[ji] : 0)));
}

// 흐름표 단계마다 일반공격이 몇 타째인지. 같은 캐릭터의 일반공격이 이어지는 동안 1, 2, … N, 1, …
// 다른 행동이 끼면 끊긴다(그 행동이 "普攻第X段"으로 이어 주면 X타부터)
// 협동 공격 칸(치요 「귀수」: 일반 공격 3~5단·도약 공격 중에 같이 나감)은 콤보를 끊지 않는다 →
// { follow: 앞 행동의 타 수(일반 공격이 아니면 0), prev: "칸:행동[@타]", cnt: 같은 행동 뒤 몇 번째 협동 공격인지 }
const isFollowUp = (skill, k) => /「鬼手」协同/.test(skill?.params?.[k] ?? "");
function comboHits(steps) {
  let last = null, cnt = 0; // 협동 공격이 붙는 앞 행동(같은 캐릭터)
  return comboHitsRaw(steps).map((r, i) => {
    const st = steps[i];
    if (st.kibo != null || st.mark) return r;
    const v = stepValue(st);
    if (v && isFollowUp(v.skill, st.param)) {
      cnt = last?.c === st.c ? cnt + 1 : 1;
      return { follow: last?.c === st.c ? last.n ?? 0 : 0, prev: last?.c === st.c ? last.key : null, cnt };
    }
    const key = `${st.slot}:${st.param}`;
    last = { c: st.c, n: r?.n, key: r?.n ? `${key}@${r.n}` : key };
    cnt = 0;
    return r;
  });
}
function comboHitsRaw(steps) {
  let prev = null, n = 0, next = 0;
  let sPrev = null, sN = 0, sAt = -2, iStep = 0; // 여러 단계 묶음 카운터(iStep: 키보·아머 칸을 뺀 행동 순번)
  let shotN = 0, shotPrev = null, shotAt = -2; // 발 순번(SHOTS): 바로 앞 행동이 같은 캐릭터의 같은 행동이면 다음 발
  return steps.map((st) => {
    if (st.kibo != null || st.mark) return null; // 키보 스킬·아머 파괴 칸은 캐릭터 일반공격 콤보를 끊지 않는다고 봄
    if (isFollowUp(stepValue(st)?.skill, st.param)) return null; // 협동 공격 칸도 콤보를 안 끊음(comboHits가 채움)
    const w = shotsOf(st);
    if (w) {
      const same = shotPrev && shotPrev.c === st.c && shotPrev.slot === st.slot && shotPrev.param === st.param && shotAt === iStep - 1;
      shotN = same ? (shotN % w.length) + 1 : 1;
      shotPrev = st; shotAt = iStep++;
      prev = st; n = 0; next = 0; // 일반 공격 콤보는 끊김
      return { n: shotN, of: w.length, shot: true };
    }
    const v = stepValue(st);
    if (v?.combo?.share) { // 일반공격과 콤보 칸을 같이 쓰는 묶음(사용자 12-10 페페: 일반-각성-일반 3/4-일반 4/4, 각성×3-일반 4/4)
      const ck = v.skill.params.indexOf("普攻"), c = comboOf(v.skill, ck);
      const cont = n && prev?.c === st.c && prev.slot === st.slot && prev.param === ck;
      n = cont ? (n % c.hits) + 1 : next && prev?.c === st.c ? next : 1;
      next = 0; prev = { c: st.c, slot: st.slot, param: ck }; iStep++;
      return { n: Math.min(n, v.combo.hits), of: v.combo.hits, stage: true };
    }
    if (v?.combo?.stage) { // 여러 단계 묶음: 바로 앞이 같은 행동이면 다음 단계. 일반공격 콤보는 안 끊음
      const same = sPrev && sPrev.c === st.c && sPrev.slot === st.slot && sPrev.param === st.param && sAt === iStep - 1;
      sN = same ? (sN % v.combo.hits) + 1 : 1;
      sPrev = st; sAt = iStep++;
      return { n: sN, of: v.combo.hits, stage: true };
    }
    iStep++;
    const c = v && comboOf(v.skill, st.param);
    if (!c) {
      next = v ? resumeAfter(st) : 0;
      const after = v && n && prev?.c === st.c ? n : 0;
      prev = st; n = 0;
      return after ? { after } : null;
    }
    const cont = n && prev.c === st.c && prev.slot === st.slot && prev.param === st.param;
    n = cont ? (n % c.hits) + 1 : next && prev?.c === st.c ? next : 1;
    next = 0; prev = st;
    return { n, of: c.hits };
  });
}

// ---------- 키보 스킬 ----------
// 흐름표 단계 { p, c: 주인 캐릭터, kibo: 키보 id, ks: fixed(특기)|skill1|skill2|combo(합격기), param: 0 }
// 레벨 = 원천맥 단계(특기 Lv). 피해 배율 = 한 번 쓸 때 공격력 대비 합(tools/build_kibo_skills.py: 클라이언트 표 문장 +
// "N次"·"至多"·"每个" 읽기 + optimizer 1타 값 대조, 모르는 타수는 data/kibo_skill_hits.json 추정, 지속 피해는 뺌)
const KIBO_SLOT_KO = { fixed: "특기", skill1: "기술 1", skill2: "기술 2", combo: "합격기" };
const kiboSkillLv = (ch, s) => Math.min(s.levels.length, kiboSS(state.build[ch.id]));
const kiboSkillName = (k, s) => kTerm(s.name);
function kiboStepValue(st) {
  const ch = byId.get(st.c), k = kiboById.get(st.kibo);
  const s = k?.skills?.find((x) => x.slot === st.ks);
  if (!ch || !s || state.kibo[ch.id] !== k.id) return null;
  const lv = kiboSkillLv(ch, s), L = s.levels[lv - 1] ?? {};
  const value = (L.damage ?? []).reduce((a, x) => a + x, 0);
  const name = kiboSkillName(k, s);
  const el0 = s.element ?? elements(k.element)[0];
  const skill = { kind: "kibo", name, label: `${KIBO_SLOT_KO[s.slot] ?? s.slot} 「${name}」`, params: [name], param_types: ["damage"],
    param_element: [el0], param_base: ["kibo"], levels: [[value]], description: kiboSkillSummary(k, s, lv, L, el0, statsOf(ch).cs.kibo?.ks), lv };
  return { ch, skill, value, combo: null, kibo: k, kslot: s.slot };
}
// 키보 스킬 설명(한국어 요약): 원문은 중국어(국服 클라이언트 표)라 데이터에서 뽑은 것만 — 속성·타격별 배율·각인·버프
// 타 한 칸: "a × n" + 꼬리표(최대 = 여러 타 합계의 최댓값 · 추정 = 타수 추정) — 자세한 근거는 ※ 줄과 data/kibo_skill_review.md
const KHOW = (h) => (h.n > 1 ? `${pct(h.v)} × ${h.n}` : pct(h.v)) + (/^최대/.test(h.how) ? " (최대)" : /추정/.test(h.how) ? " (추정)" : "");
function kiboSkillSummary(k, s, lv, L, el0, ks = null) {
  const dm = L.damage ?? [], hs = (L.hits ?? []).filter((h) => h.n > 0);
  const tot = dm.reduce((a, x) => a + x, 0);
  const lines = [!dm.length || !tot ? "피해 없음"
    : hs.length ? `${ELEMENT[el0] ?? el0} 속성 피해(한 번 쓸 때): 공격력의 ${hs.map(KHOW).join(" + ")}${hs.length > 1 || hs[0].n > 1 ? ` = ${pct(tot)}` : ""}`
    : `${ELEMENT[el0] ?? el0} 속성 피해: 공격력의 ${dm.map((x) => pct(x)).join(" · ")}${dm.length > 1 ? ` (합 ${pct(tot)})` : ""}`];
  if (L.est) lines.push(`※ 타수 추정: ${typeof L.est === "string" ? L.est : "설명에 횟수가 없음"}`);
  const sp = s.slot === "fixed" ? BD.kiboFx?.items?.[k.id]?.special : null;
  const S = sp?.levels?.[Math.min(lv, sp.levels.length) - 1];
  if (S) {
    lines.push(...S.gain.map((g) => `아군 전체 ${markName(g.el)} +${g.n}`),
      ...S.use.map((u) => `${markName(u.el)} ${u.n}개 소모${u.over ? " → 초월 피해" : ""}`),
      ...S.buffs.map((bf) => kiboBuffText(bf, ks))); // ks: "키보 스탯 N당" 버프를 이 키보 스탯으로 계산
  }
  if (/架势槽造成大量伤害/.test(L.text ?? "")) lines.push("적 아머(강인도)에 큰 피해");
  if (/护盾/.test(L.text ?? "")) lines.push("보호막");
  if (/恢复/.test(L.text ?? "") && /生命/.test(L.text ?? "")) lines.push("HP 회복");
  return lines.join("\n") + "\n(원문은 중국어라 숫자·효과만 옮김. 지속 피해(화상·열상 등)는 뺌)";
}
// 특기 레벨의 각인 얻기·쓰기·버프(kibo_fx.json)
const kiboSpecial = (st) => { const v = kiboStepValue(st); const sp = BD.kiboFx?.items?.[st.kibo]?.special; return v && sp ? sp.levels[Math.min(v.skill.lv, sp.levels.length) - 1] : null; };

function stepValue(st) {
  if (st.kibo != null) return kiboStepValue(st);
  const ch = byId.get(st.c);
  const skill = ch?.skills.find((s) => s.slot === st.slot);
  if (!skill) return null;
  const row = skill.levels[skillLevel(ch, skill) - 1];
  const g = castOf(skill, st.param);
  const c = comboOf(skill, st.param) ?? (g ? { ks: g.ks, hits: g.hits ?? 1, cast: true, stage: (g.hits ?? 1) > 1, stageW: g.stageW, share: !!g.share } : null); // cast: 한 번 시전 묶음(stage: 여러 단계)
  const value = c ? c.ks.reduce((a, j) => a + (row?.[j] ?? 0), 0) / c.hits : row?.[st.param] ?? 0;
  return { ch, skill, value, combo: c };
}

// 행동의 강인도 계수(break.json, 레벨별). 일반공격 콤보는 피해처럼 단수로 나눈 1타 몫. 키보는 아직 없음
// break.json ok=false(타격 조합이 여럿이라 범위만 앎)면 "≈"로 보인다
function stepBreakEntry(st) {
  const v = stepValue(st);
  if (!v) return null;
  if (v.kibo) return BD.brk?.kibos?.[v.kibo.id]?.[v.kslot] ?? null; // 키보: tools/build_kibo_break.py, lv[원천맥 단계-1]
  return brkOf(v.ch.id, v.skill, v.combo ? v.combo.ks[0] : st.param);
}
// 보정 뒤 칸 k의 강인도 항목. 칸을 합치거나 늘린 스킬(skillfix brkMap)은 보정 전 칸들을 배수만큼 더한 값
const brkCache = new Map();
function brkOf(cid, skill, k) {
  const row = BD.brk?.chars?.[cid]?.[skill.slot];
  const m = skill.brkMap?.[k];
  if (!m || (m.length === 1 && m[0][0] === k && m[0][1] === 1)) return row?.[k] ?? null;
  const key = `${cid}:${skill.slot}:${k}`;
  if (brkCache.has(key)) return brkCache.get(key);
  const es = m.map(([j, t]) => [row?.[j], t]);
  const e = !m.length || es.some(([x]) => !x?.lv) ? null : {
    lv: es[0][0].lv.map((_, i) => es.reduce((a, [x, t]) => a + x.lv[i] * t, 0)),
    ok: es.every(([x]) => x.ok), note: "보정 전 칸 합: " + m.map(([j, t]) => `${j}×${t}`).join(" + "),
  };
  brkCache.set(key, e);
  return e;
}
function stepBreakCoef(st) {
  const v = stepValue(st), e = stepBreakEntry(st);
  if (v?.kibo) return e?.lv?.[(v.skill.lv ?? 1) - 1] ?? 0;
  if (v?.combo?.cast) { // 한 번 시전 묶음: 칸마다 강인도 계수를 더함
    const lv = skillLevel(v.ch, v.skill) - 1;
    return v.combo.ks.reduce((a, k) => a + (brkOf(v.ch.id, v.skill, k)?.lv?.[lv] ?? 0), 0) / v.combo.hits;
  }
  const x = e?.lv?.[skillLevel(v.ch, v.skill) - 1] ?? 0;
  return v.combo ? x / v.combo.hits : x;
}

// 스킬 버프가 이 캐릭터(target)에게 주는 스탯. self = 주인만, party·main·enemy = 모두(적 디버프는 모든 피해에)
// 흐름표 버프 정의: 캐릭터 스킬(web/skillbuffs.js) + 끼운 영자 스킬(문장에서 읽음)
// 조율 버프(web/gradebuffs.js): 고른 조율 단계까지. patch는 기존 스킬 버프를 고친다(루비 「분노」 9중첩 등)
const gradeOf = (id) => state.build[id]?.grade ?? 0;
function gradeDefs(id) {
  const g = gradeOf(id), xs = (GRADE_BUFFS[id] ?? []).filter((d) => d.grade <= g);
  const patches = xs.filter((d) => d.patch);
  const base = (SKILL_BUFFS[id] ?? []).map((d) => patches.filter((p) => p.patch === d.id).reduce((a, p) => ({ ...a, ...(p.set ?? {}),
    on: [...(p.onN ? (a.on ?? []).map((o) => (p.onN[`${o.s}:${o.k}`] ? { ...o, n: p.onN[`${o.s}:${o.k}`] } : o)) : a.on ?? []), ...(p.addOn ?? [])],
    spend: [...(a.spend ?? []), ...(p.addSpend ?? [])],
    stats: [...(a.stats ?? []), ...(p.addStats ?? [])], label: `${a.label} + 조율 ${p.grade}` }), d));
  return [...base, ...xs.filter((d) => !d.patch && !d.skip)];
}
const buffDefs = (id) => [...gradeDefs(id), ...soulBuffDefs(id), ...fxBuffDefs(id)];
// 장비 고유 옵션·세트·조율·키보 특성의 조건부 효과(스탯 창 "계산에 안 넣은 효과") → 흐름표 버프. 영자는 soulBuffDefs
function fxBuffDefs(id) {
  const ch = byId.get(id), b = state.build[id];
  if (!ch) return [];
  const curated = new Set((GRADE_BUFFS[id] ?? []).map((d) => `조율 ${d.grade}`)); // 손으로 정리한 조율 단계는 자동 풀이 안 씀
  return memo(`fxdefs:${id}`, () => (statsOf(ch).cs.fx ?? []).filter((g) => !/^영자 /.test(g.from) && !curated.has(g.from))
    .flatMap((g, gi) => textBuffDefs(g.text, g.from, `fx${gi}`, id)));
}
// 효과 문장 → 흐름표 버프. 문장마다 발동(가장 앞에 나오는 것): 교체 등장·액티브·궁극·패시브·강공/일반 공격 = 그 칸,
// 각인 소모 = 각인을 쓴 단계, 초월 피해 = 초월 피해가 난 단계, 명중·공격 = 그 캐릭터의 아무 행동,
// 「상태」가 있는 동안 = 그 스킬 버프가 켜져 있을 때(처음부터). 대상: 파티·아군 전체 → 파티, 그 밖 → 자신.
// 못 읽는 문장은 넣지 않는다("최대치 가정"에서만)
function textBuffDefs(text, label, idp, owner) {
  const KEYS = [[/교체 등장|등장할 때/, { s: 4 }], [/궁극 스킬/, { s: 3 }], [/액티브 스킬/, { s: 2 }], [/패시브 스킬/, { s: 4 }],
    [/강공|일반 공격|완벽 회피|완벽 패링|정확한 방어/, { s: 1 }], [/각인[^.,]{0,6}소모/, { use: true }],
    [/초월 피해를 (?:1회 )?입히|초월 피해 발동/, { over: true }], [/명중|공격하여|치명타 피해를 입힐|치명타 발동|전투 시작/, { any: true }]];
  const defs = [];
  String(text ?? "").split(/(?<=[.。])\s+/).forEach((sen, i) => {
    const got = fxParse(sen);
    if (!got.length) return;
    const st = /「([^」]+)」[^.]{0,12}(?:있는 동안|지속되는 동안|유지되는 동안)/.exec(sen);
    const stDef = st && (SKILL_BUFFS[owner] ?? []).find((d) => d.label.includes(`「${st[1]}」`));
    // 발동어는 뒤에 조건 말(시·때·면·후·뒤·마다·경우)이 붙을 때만 — "일반 공격 및 강공 피해 +4.5%"의 강공은 발동이 아님
    const COND = /^[^.,+]{0,14}?(?:시 |시$|때|면 |면$|후|뒤|마다|경우)/;
    const hit = KEYS.map(([re, on]) => { const m = re.exec(sen); return m && COND.test(sen.slice(m.index + m[0].length)) ? [m.index, on] : null; })
      .filter(Boolean).sort((x, y) => x[0] - y[0])[0];
    // 조건 말이 아예 없는 문장은 처음부터 켜진 효과(장비 "액티브 스킬 및 궁극 스킬 피해 +8%" 등)
    const plain = !hit && !stDef && !/시 |때|면 |동안|마다|경우|후|뒤/.test(sen);
    if (!stDef && !hit && !plain) return;
    const stack = Math.max(1, ...got.map((x) => x.stacks ?? 1));
    defs.push({ id: `${idp}.${i}`, label, to: /파티|아군 전체|메인 캐릭터|치료를 받는|치료받은/.test(sen) ? "party" : "self",
      need: stDef ? stDef.id : /이 효과가 있는 동안/.test(sen) && defs.length ? defs.at(-1).id : undefined,
      always: (stDef && !hit) || plain ? true : undefined, on: hit ? [hit[1]] : [], needBreak: /아머가 파괴된/.test(sen) || undefined,
      stack: stack > 1 ? stack : undefined, stats: got.map((x) => ({ stat: x.stat, v: x.v / (x.stacks ?? 1) })),
      note: /(\d+(?:\.\d+)?)초/.exec(sen)?.[0] ?? "" });
  });
  return defs;
}
// 영자 스킬 → 흐름표 버프. 문장마다 발동 행동(액티브·궁극·패시브·강공/일반 공격 = 그 칸 아무 행동)과
// 대상(아군 전체·파티 → 파티, 그 밖 → 자신), "이 효과가 있는 동안"이면 앞 문장 효과가 켜져 있을 때만.
// "전부 반영"을 켰으면 이미 늘 붙어 있으니 흐름표에는 안 넣는다(두 번 계산 방지). 직업이 다르면 효과 없음
function soulBuffDefs(id) {
  const b = state.build[id], ch = byId.get(id);
  const so = b?.soul?.id && BD.soul?.items?.find((x) => x.id === b.soul.id);
  if (!so?.skill || so.skill.stat || (so.role && ch?.role && so.role !== ch.role)) return [];
  const star = soulStar(so, b.soul.star), pv = (x) => parseFloat(x) / (/%$/.test(String(x)) ? 100 : 1);
  if (SOUL_BUFFS[so.id]) return SOUL_BUFFS[so.id].map((d) => ({ ...d, stats: d.stats.map(({ i, ...x }) => (i != null ? { ...x, v: pv(so.skill.v[star]?.[i]) } : x)) }));
  return textBuffDefs(soulSkillText(so, star), `영자 「${so.name}」`, "soul", id);
  const KEYS = [[/궁극 스킬/, 3], [/액티브 스킬/, 2], [/패시브 스킬/, 4], [/강공|일반 공격/, 1]];
  const defs = [];
  text.split(/(?<=[.。])\s+/).forEach((sen, i) => { // 마침표 뒤 공백에서만(5.63%의 소수점은 안 자름)
    const got = fxParse(sen);
    if (!got.length) return;
    const hit = KEYS.map(([re, slot]) => [sen.search(re), slot]).filter(([at]) => at >= 0).sort((x, y) => x[0] - y[0])[0];
    if (!hit) return;
    const stack = Math.max(1, ...got.map((x) => x.stacks ?? 1));
    defs.push({ id: `soul${i}`, label: `영자 「${so.name}」`, to: /아군 전체|파티|치료받은/.test(sen) ? "party" : "self",
      need: /이 효과가 있는 동안/.test(sen) && defs.length ? defs.at(-1).id : undefined, on: [{ s: hit[1] }],
      stack: stack > 1 ? stack : undefined, stats: got.map((x) => ({ stat: x.stat, v: x.v / (x.stacks ?? 1) })),
      note: /(\d+(?:\.\d+)?)초/.exec(sen)?.[0] ?? "" });
  });
  return defs;
}

// 칩 툴팁: 누구에게 · 무엇이 · 얼마나(지금 중첩) · 조건 · 메모
const TO_KO = { self: "자신", party: "파티 전원", main: "메인 캐릭터", enemy: "적" };
// 버프 이름을 짧게: "「광채」 (…)" → 「광채」, "액티브 1단: 파티 공격력 +5%" → 액티브 1단
const buffName = (label) => (/「[^」]+」/.exec(label)?.[0] ?? label.split(/[:(]/)[0]).trim();
// 메모(재검토 때 적은 것)에서 사용자에게 보일 것은 지속시간뿐: 맨 앞의 "N초"
const buffDur = (def) => /(\d+(?:\.\d+)?)초/.exec(def.note ?? "")?.[1];
function skillBuffTip(def, owner, stacks) {
  const lines = (def.stats ?? []).map((x) => {
    const v = sbVal(x, owner) * stacks;
    return `${statName(x.stat)} ${v >= 0 ? "+" : ""}${isPct(x.stat) ? pct(v) : int(v)}`;
  });
  const need = def.need ? buffName(buffDefs(owner)?.find((d) => d.id === def.need)?.label ?? def.need) : null;
  const dur = buffDur(def);
  return [buffName(def.label),
    `대상: ${TO_KO[def.to] ?? def.to}`,
    lines.length ? `효과: ${lines.join(", ")}` : "효과: 상태(다른 효과의 조건)",
    def.stack > 1 ? `중첩: ${stacks} / ${def.stack}` : "",
    need ? `조건: ${need} 중` : "",
    def.needBreak ? "조건: 적 아머 파괴 중" : "",
    dur ? `지속: ${dur}초 (흐름표는 시간을 안 봐서 끝까지 유지)` : "지속: 흐름표 끝까지"].filter(Boolean).join("\n");
}
function markBuffTip(b, stacks) {
  const to = b.to?.all ? "모든 피해" : b.to?.heavy ? "강공 피해" : b.to?.els ? `${b.to.els.map((e) => ELEMENT[e] ?? e).join("·")} 속성 피해` : "";
  return [b.label, `효과: ${b.kind === "taken" ? `적이 받는 ${to}` : to} +${pct(b.pct * (b.stack ? stacks : 1))}`,
    b.stack ? `중첩: ${stacks} / ${b.stack}` : "", b.needBreak ? "조건: 적 아머 파괴 중" : "", "지속: 흐름표 끝까지"].filter(Boolean).join("\n");
}
// 스킬 버프 한 줄의 값: of(주인 최종 스탯 비례, "base:def"면 기본 풀 — 흰 숫자) | s·k(스킬 레벨 값) | v
const ofStat = (owner, of) => (of.startsWith("base:") ? statsOf(byId.get(owner)).cs?.base?.[of.slice(5)] : statsOf(byId.get(owner)).f?.[of]) ?? 0;
const sbVal = (x, owner) => (x.of ? ofStat(owner, x.of) * (x.scale ?? 1)
  : x.s != null ? levelValue(owner, x.s, x.k) * (x.scale ?? 1) : x.v);

function skillBuffStats(list, target, broken = state.broken, hitN) {
  const on = new Set((list ?? []).map(({ owner, def }) => `${owner}:${def.id}`));
  return (list ?? []).filter(({ owner, def }) => (def.to !== "self" || owner === target.id)
      && (!def.need || on.has(`${owner}:${def.need}`)) && (!def.needBreak || broken))
    .flatMap(({ owner, def, stacks }) => (def.stats ?? []).filter((x) => !x.hits || x.hits.includes(hitN)) // hits: 일반 공격 N타에만(치요 조율 6)
      .map((x) => ({ stat: x.stat, from: def.label, v: sbVal(x, owner) * stacks })));
}

// 행동 종류(조건부 효과의 "강공 피해 증가"·"궁극 스킬 배율" 등이 붙는 곳). 일반 공격 칸에서 이름에 강공이 있으면 강공
function stepKinds(skill, k) {
  const name = `${skill.param_ko?.[k] ?? ""} ${skill.params?.[k] ?? ""}`;
  const out = { normal: [/강공|重击/.test(name) ? "heavy" : "normal"], battle: ["battle"], ultimate: ["ultimate"], link: ["link"] }[skill.kind] ?? [];
  if (/추가 공격|追击/.test(name)) out.push("chase");
  return out;
}

// 스킬 칸 s의 행동 칸 k 값(지금 고른 레벨)
function levelValue(charId, s, k) {
  const ch = byId.get(charId);
  const skill = ch?.skills.find((x) => x.slot === s);
  return skill?.levels[skillLevel(ch, skill) - 1]?.[k] ?? 0;
}

// ---------- 속성 각인 ----------
// 흐름표를 앞에서부터 따라가며 파티 공용 각인 수를 센다. 단계마다 얻은 것·쓴 것·초월 피해 횟수·피해 증가를 돌려준다.
// 각인은 속성마다 최대 5개(『蓝原数据机制导论』 6.1, build.js MARK_MAX) — 넘게 얻은 건 버린다
// 한 단계의 피해 조각(두 속성 일반공격은 속성별로 나눔): [{ v: 배율, el: 속성 }]
// h = comboHits의 이 단계 값(발 순번 SHOTS, 단계별 몫 casts.js stageW에 씀)
function stepParts(st, h) {
  const v = stepValue(st);
  if (!v) return [];
  if (v.kibo) return [{ v: v.value, el: v.skill.param_element[0], base: "kibo" }];
  const row = v.skill.levels[skillLevel(v.ch, v.skill) - 1] ?? [];
  const pe = v.skill.param_element ?? [];
  const pb = v.skill.param_base ?? [];
  const w = shotsOf(st);
  const cw = v.combo && !v.combo.cast && h?.n && !h.stage ? comboStageW(st.c, v.skill, v.combo) : null; // 일반 공격 N타
  const sw = v.combo?.stageW && h?.stage ? v.combo.stageW[h.n - 1] : cw ? cw[h.n - 1] : null; // 단계마다 칸별 몫
  return v.combo
    ? v.combo.ks.map((j, ji) => ({ k: j, v: (row[j] ?? 0) * (sw ? sw[ji] : 1 / v.combo.hits), el: pe[j], base: pb[j] ?? "atk" }))
    : [{ k: st.param, v: (row[st.param] ?? 0) * (w ? w[(h?.shot ? h.n : 1) - 1] : 1), el: pe[st.param], base: pb[st.param] ?? "atk" }];
}
const isHeavy = (skill, k) => skill.kind === "normal" && /重击|投枪/.test(skill.params[k] ?? "");

// 각인을 써서 붙은 효과(marks.js의 buff)가 이 단계에 주는 피해 증가.
// 피해 증가(dmg)끼리는 더한다. taken은 「맹렬한 추격」(아머 파괴 중, 속성 234)뿐이라 따로 곱한다(문서 4.1의 12).
function buffBonus(buffs, st, el, broken) {
  const v = stepValue(st);
  let dmg = 0, taken = 0;
  const used = [];
  for (const b of buffs.values()) {
    if (b.needBreak && !broken) continue;
    const hit = b.to.all || (b.to.heavy && isHeavy(v.skill, st.param)) || b.to.els?.includes(el);
    if (!hit) continue;
    const add = b.pct * (b.stacks ?? 1);
    if (b.kind === "taken") taken += add; else dmg += add;
    used.push(`${b.label} +${pct(add)}${b.stack ? ` (${b.stacks}중첩)` : ""}`);
  }
  return { dmg, taken, used };
}

// 초월 피해에 붙는 각인·버프 효과: 「맹렬한 추격」(아머 파괴 중) 빼고, 모두·그 속성 대상만
function overBuff(buffs, el) {
  let dmg = 0, taken = 0;
  for (const b of buffs.values()) {
    if (b.needBreak || !(b.to.all || b.to.els?.includes(el))) continue;
    const add = b.pct * (b.stacks ?? 1);
    if (b.kind === "taken") taken += add; else dmg += add;
  }
  return { dmg, taken };
}

function simulateMarks(steps, hits, broken = state.broken) {
  const pool = {}, flags = new Map(), counts = new Map(), buffs = new Map();
  const kiboUses = {}; // 캐릭터 id → 지금까지 키보 특기를 쓴 횟수
  // 스킬 버프(web/skillbuffs.js): "주인 id:버프 id" → { owner, def, stacks }. 상시(always)는 처음부터
  const sbuf = new Map();
  for (const id of state.party.filter(Boolean)) for (const def of buffDefs(id) ?? []) if (def.always) sbuf.set(`${id}:${def.id}`, { owner: id, def, stacks: def.stack ?? 1 });
  let last = null;
  let brk = broken; // 흐름표의 "아머 파괴" 칸을 지날 때마다 파괴 ↔ 회복
  return steps.map((st, i) => {
    const out = { gain: [], use: [], miss: [], over: [], overHits: [], boost: 0, boostTo: [], notes: [], buffs: [], poolBefore: { ...pool },
      kiboUses: { ...kiboUses }, skillBuffs: [...sbuf.values()].map((x) => ({ ...x })), granted: [], broken: brk };
    if (st.mark) {
      brk = !brk;
      return { ...out, pool: { ...pool }, base: 0, value: 0, parts: [], applied: [], broken: brk, isMark: true };
    }
    const rules = st.kibo != null ? [] : MARK_RULES[st.c] ?? [];
    const before = new Map([...buffs].map(([id, b]) => [id, { ...b }])); // 이 단계 전에 붙어 있던 효과
    rules.forEach((r, ri) => {
      if (!(r.gain || r.use || r.boost || r.give) || !ruleMatches(r, st, hits[i]?.n)) return;
      const key = `${st.c}:${ri}`;
      if (r.after && !flags.get(key)) return;
      if (r.needBuff && !sbuf.has(`${st.c}:${r.needBuff}`)) return; // 그 상태가 아니면 이 규칙은 없음
      if (r.every) {
        const n = (counts.get(key) ?? 0) + 1;
        counts.set(key, n);
        if (n % r.every) return;
      }
      if (r.after) flags.set(key, false);
      if (r.note) out.notes.push(r.note);
      if (r.boost) {
        const ok = r.boost.need.some(([e, n]) => (pool[e] ?? 0) >= n);
        const val = levelValue(st.c, r.boost.s, r.boost.k);
        if (ok) { out.boost += val; out.boostTo.push({ v: val, to: r.boost.to, add: !!r.boost.add }); }
        out.notes.push(`${r.boost.add ? "배율" : "피해 증가"} +${pct(val)}: ${ok ? "조건 충족" : "각인 부족"}`);
      }
      if (r.use) {
        const u = r.use, min = u.min ?? 1;
        const els = u.pick === "one" ? [u.els.find((e) => (pool[e] ?? 0) >= min)].filter(Boolean) : u.els;
        let used = 0, first = null;
        for (const e of els) {
          const n = Math.min(u.max, pool[e] ?? 0);
          if (n < min) continue;
          pool[e] -= n;
          used += n;
          first ??= e;
          out.use.push([e, n]);
          // 초월 피해: [속성, 횟수, 쓴 각인 수]. 한 번의 초월 피해는 쓴 각인 수에 비례(1개당 공격력 40%)
          const times = { mark: n, el: 1 }[u.per];
          if (times) { out.over.push([e, times, n]); out.overHits.push({ el: e, n, ...overBuff(before, e) }); }
        }
        if (u.per === "once" && used) { // 여러 속성을 한 번에 쓰는 초월 피해 1회(속성은 첫 각인)
          out.over.push([first, 1, used]);
          out.overHits.push({ el: first, n: used, ...overBuff(before, first) });
        }
        if (!used) out.miss.push(u.els);
        if (used && r.buff) {
          const b = r.buff, cur = buffs.get(b.id);
          const stacks = b.stack ? Math.min(b.stack, (cur?.stacks ?? 0) + used) : 1;
          buffs.set(b.id, { ...b, stacks });
          out.buffs.push(`${b.label} +${pct(b.pct * stacks)}${b.stack ? ` (${stacks}중첩${b.needBreak ? ", 아머 파괴 중" : ""})` : ""} — 다음 단계부터`);
          out.granted.push({ kind: "mark", label: b.label, stacks: b.stack ? stacks : 0, tip: markBuffTip(b, stacks) });
        }
      }
      if (r.give) { // 각인과 상관없이 붙는 효과(다음 단계부터)
        buffs.set(r.give.id, { ...r.give, stacks: 1 });
        out.buffs.push(`${r.give.label} +${pct(r.give.pct)} — 다음 단계부터`);
        out.granted.push({ kind: "mark", label: r.give.label, stacks: 0, tip: markBuffTip(r.give, 1) });
      }
      for (const [g, n] of r.gain ?? []) {
        const e = g === "last" ? last : g;
        if (!e) { out.notes.push("얻은 각인이 아직 없어 못 받음"); continue; }
        const got = Math.min(n, MARK_MAX - (pool[e] ?? 0));
        pool[e] = (pool[e] ?? 0) + Math.max(0, got);
        last = e;
        out.gain.push([e, n]);
        if (got < n) out.notes.push(`${markName(e)} 각인은 ${MARK_MAX}개까지라 ${n - Math.max(0, got)}개 버림`);
      }
    });
    rules.forEach((r, ri) => {
      if (r.after && r.after.s === st.slot && r.after.k === st.param) flags.set(`${st.c}:${ri}`, true);
    });
    // 스킬 버프: 이 행동이 on과 맞으면 생기거나 중첩 +1(need가 있으면 그 상태가 켜져 있어야). 다음 단계부터
    if (st.kibo == null) {
      const sv = stepValue(st), ks = sv?.combo?.ks ?? [st.param], h = hits[i];
      const defs = buffDefs(st.c) ?? [];
      // 쌓아 두고 쓰는 자원(res, 치요 「업화」): spend와 맞는 행동이 먼저 쓰고(gate면 모자랄 때 그 행동이 안 나감), 그 뒤 on으로 얻는다.
      // spend: { s, k, n | all, gate, after: { "칸:행동[@타]": 그 행동 뒤 최대 횟수 } } — 협동 공격이 붙을 수 있는 앞 행동
      const spent = {}, gainedNow = new Set();
      for (const def of defs) for (const sp of def.spend ?? []) {
        if (sp.s !== st.slot || (sp.k != null && !ks.includes(sp.k))) continue;
        const key = `${st.c}:${def.id}`, cur = sbuf.get(key), have = cur?.stacks ?? 0, nm = buffName(def.label);
        if (sp.after) {
          const max = h?.prev ? sp.after[h.prev] ?? 0 : 0;
          if ((h?.cnt ?? 1) > max) {
            out.gated = max ? `${actName(sv.skill, st.param)}: 앞 행동 뒤 최대 ${max}회` : `${actName(sv.skill, st.param)}: 이어 줄 행동이 없음(${Object.keys(sp.after).map((x) => x.replace(/^1:0@(\d)$/, "일반 공격 $1단").replace("1:5", "도약 공격")).join("·")} 뒤에만)`;
            continue;
          }
        }
        const need = sp.all ? 0 : sp.n ?? 1;
        if (sp.gate && have < need) { out.gated = `${nm} 부족(${have}/${need}) — 이 행동은 안 나감`; continue; }
        const n = sp.all ? have : Math.min(have, need);
        if (!n) continue;
        spent[def.id] = (spent[def.id] ?? 0) + n;
        if (have - n > 0) sbuf.set(key, { ...cur, stacks: have - n }); else sbuf.delete(key);
        out.buffs.push(`${nm} −${n} (남은 ${have - n})`);
        out.granted.push({ kind: "end", label: def.label, stacks: have - n, tip: `${nm} ${n}중첩 씀 → 남은 ${have - n} / ${def.stack}` });
      }
      if (out.gated) out.notes.push(out.gated);
      const kinds = sv && !sv.kibo ? stepKinds(sv.skill, st.param) : [];
      const hit = (o) => {
        if (o.any) return true;
        if (o.use) return out.use.length > 0;
        if (o.over) return out.over.length > 0;
        if (o.gained) return gainedNow.has(o.gained); // 그 자원을 이 행동에서 얻었을 때(얻을 때마다 1)
        if (o.spent) return (spent[o.spent] ?? 0) > 0; // 그 자원을 이 행동에서 썼을 때(쓴 만큼)
        if (o.marks && !o.marks.every(([e, n]) => (pool[e] ?? 0) >= n)) return false; // 각인 N개 이상 보유 중
        if (o.kind && !kinds.includes(o.kind)) return false; // 행동 종류(heavy 강공 등)
        if (o.s != null && o.s !== st.slot) return false;
        if (o.k != null && !ks.includes(o.k)) return false;
        if (o.hit != null && h?.n !== o.hit) return false;
        if (o.follow != null && h?.follow !== o.follow) return false; // N타 뒤의 협동 공격
        return o.s != null || o.kind != null;
      };
      const offs = [];
      // 자원을 얻고/쓴 것에 걸린 버프는 자원 버프 뒤에 본다
      const late = (d) => (d.on ?? []).some((o) => o.gained || o.spent);
      for (const def of out.gated ? [] : [...defs.filter((d) => !late(d)), ...defs.filter(late)]) {
        if ((def.off ?? []).some(hit)) offs.push(`${st.c}:${def.id}`);
        const o = def.always ? null : (def.on ?? []).find(hit);
        if (!o) continue;
        if (def.need) { // "id" = 그 버프가 켜져 있을 때, "id@N" = 그 버프가 N중첩일 때
          const [nid, nst] = def.need.split("@");
          if ((sbuf.get(`${st.c}:${nid}`)?.stacks ?? 0) < (Number(nst) || 1)) continue;
        }
        const key = `${st.c}:${def.id}`, cur = sbuf.get(key);
        if (!cur) for (const [e, n] of def.gainMarks ?? []) { // 버프가 켜지는 순간 각인을 얻는 것(심포리아 「바람의 숨결」)
          const got = Math.min(n, MARK_MAX - (pool[e] ?? 0));
          pool[e] = (pool[e] ?? 0) + Math.max(0, got);
          last = e;
          out.gain.push([e, n]);
        }
        let n = o.spent ? spent[o.spent] * (o.n ?? 1) : o.n ?? 1;
        for (const [bid, m] of Object.entries(def.stackBy ?? {})) if (sbuf.has(`${st.c}:${bid}`)) n = m;
        const stacks = Math.min(def.stack ?? 1, (cur?.stacks ?? 0) + n);
        sbuf.set(key, { owner: st.c, def, stacks });
        gainedNow.add(def.id);
        out.buffs.push(`${def.label}${def.stack > 1 ? ` (${stacks}중첩)` : ""} — 다음 단계부터`);
        out.granted.push({ kind: "skill", label: def.label, stacks: def.stack > 1 ? stacks : 0, tip: skillBuffTip(def, st.c, stacks) });
      }
      for (const key of offs) {
        const gone = sbuf.get(key);
        if (!sbuf.delete(key)) continue;
        out.buffs.push(`${gone.def.label} 끝남 — 다음 단계부터`);
        out.granted.push({ kind: "end", label: gone.def.label, stacks: 0, tip: `${gone.def.label} — 이 행동으로 끝남(다음 단계부터 없음)` });
      }
    }
    // 키보 특기: 각인 쓰기(키보가 파티 각인을 소모 → 초월 피해) → 아군 전체 각인 얻기 → 다음 단계부터 특기 버프
    const ksp = st.kibo != null && st.ks === "fixed" ? kiboSpecial(st) : null;
    if (ksp) {
      for (const u of ksp.use) {
        const n = Math.min(u.n, pool[u.el] ?? 0);
        if (!n) { out.miss.push([u.el]); continue; }
        pool[u.el] -= n;
        out.use.push([u.el, n]);
        if (u.over) { out.over.push([u.el, 1, n]); out.overHits.push({ el: u.el, n, ...overBuff(before, u.el) }); }
      }
      for (const g of ksp.gain) {
        const got = Math.min(g.n, MARK_MAX - (pool[g.el] ?? 0));
        pool[g.el] = (pool[g.el] ?? 0) + Math.max(0, got);
        last = g.el;
        out.gain.push([g.el, g.n]);
        if (got < g.n) out.notes.push(`${markName(g.el)}은 ${MARK_MAX}개까지라 ${g.n - Math.max(0, got)}개 버림`);
      }
      kiboUses[st.c] = (kiboUses[st.c] ?? 0) + 1;
      const kb = statsOf(byId.get(st.c)).cs.kibo;
      if (kb?.onUse?.length) out.granted.push({ kind: "kibo", label: `키보 특기 ${kiboUses[st.c]}번째`, stacks: 0,
        tip: `키보 특기 버프(다음 단계부터, 쓴 횟수만큼 중첩)\n${kb.onUse.map(({ bf, from }) => `· ${from.replace(/^키보 /, "")}: ${kiboBuffText(bf, kb.ks)}`).join("\n")}` });
      out.notes.push(`키보 특기 ${kiboUses[st.c]}번째 — 특기 버프는 다음 단계부터`);
    }
    out.pool = { ...pool };
    // 이 단계 피해 = 조각마다 배율 × (1 + 피해 증가 합) × (1 + 받는 피해 증가 합)
    const parts = out.gated ? [] : stepParts(st, hits[i]); // 자원이 모자라 안 나간 행동(치요 「귀수」)은 피해 0
    out.base = parts.reduce((a, q) => a + q.v, 0);
    out.applied = new Set();
    out.parts = []; // 실제 피해 계산용(web/build.js stepDamage): 조각마다 배율·피해 증가·받는 피해 증가
    out.value = parts.reduce((a, q) => {
      const b = buffBonus(before, st, q.el, brk);
      b.used.forEach((x) => out.applied.add(x));
      // 각인 피해 증가(boost)는 to에 적힌 칸에만(페페: 땅 칸만). 묶음이 아니면 단계 전체.
      // add면 피해 증가가 아니라 배율에 더함(샬레 투창 +300%: 연습장 12-10 큰 타 200% → 500%, 실측 확인)
      const on = (o) => !o.to || q.k == null || o.to.includes(q.k);
      const bo = out.boostTo.reduce((x, o) => x + (!o.add && on(o) ? o.v : 0), 0);
      const ad = out.boostTo.reduce((x, o) => x + (o.add && on(o) ? o.v : 0), 0);
      const { k: _k, ...part } = q;
      part.v = q.v + ad;
      out.parts.push({ ...part, dmg: b.dmg + bo, taken: b.taken });
      return a + part.v * (1 + b.dmg + bo) * (1 + b.taken);
    }, 0);
    out.applied = [...out.applied];
    out.hasChase = [...buffs.values()].some((b) => b.needBreak);
    out.hitN = hits[i]?.n; // 몇 타째(조율 6 치요 3~5단 배율처럼 타 수가 붙은 스탯)
    out.res = Object.fromEntries([...sbuf].filter(([, x]) => x.def.res).map(([k, x]) => [k, x.stacks])); // 이 단계 뒤 자원
    return out;
  });
}

// 직접 그린 SVG 그림(art.js)을 넣는 칸
function svgBox(svg, cls, attrs = {}) {
  const e = el("span", { class: cls, ...attrs });
  e.innerHTML = svg;
  return e;
}

// 키보 그림: 도감 아이콘(B站 위키와 같은 그림, tools/fetch_kibo_icons.py). 없으면 직접 그린 그림(art.js)이 보인다
// 키보 이름(스킬·특성) 한국어: kibo_fx.json terms(옮긴 것), 없으면 중국어 그대로
const kTerm = (zh) => BD.kiboFx?.terms?.[zh] ?? zh;
// 진짜 그림이 뜨면 대신 그려 둔 그림(art.js)을 지운다(겹쳐 보이지 않게)
const dropArt = (e) => e.currentTarget.parentNode?.querySelectorAll(":scope > svg, :scope > .item-art").forEach((n) => n.remove());
function kiboPic(k) {
  const box = svgBox(kiboArt(k.id, ELEMENT_COLOR[elements(k.element)[0]] ?? "#9ca3af"), "kibo-pic", { title: kiboLabel(k) });
  const im = img(`img/kibo/${k.id}.png`, "kibo-icon", kiboLabel(k));
  im.addEventListener("load", dropArt);
  box.append(im);
  return box;
}

// 그림이 없으면(아직 안 뽑음) 그림 자리를 지워 대신 글자가 보이게 한다
const img = (src, cls, alt = "") => el("img", {
  class: cls, src, alt, loading: "lazy", draggable: "false",
  onerror: (e) => e.currentTarget.remove(),
});

function face(ch, extraClass = "") {
  return el("div", { class: `face ${extraClass}` },
    el("span", { class: "face-ch" }, ch ? ch.name.slice(0, 1) : "?"), // 그림이 있으면 CSS가 숨김(투명 배경 뒤로 비치지 않게)
    ch ? img(`img/hero/${ch.id}.png`, "face-img", ch.name) : null);
}

// 성급(이름 아래 별)과 직업(게임 '전략 직업' 아이콘, hero.position 1~5 = 폭발·파괴·맹공·증폭·부여) — azprguide 캐릭터 머리 모양(사용자 12-09)
// 성급 별: 게임 그림(UI/Page/Common/tex_icon_status_star2)
const stars = (n) => (n ? el("div", { class: "stars", title: `${n}성` },
  Array.from({ length: n }, () => el("img", { src: "img/ui/star.png", alt: "★" }))) : "");
const roleTag = (ch) => (ch.role ? el("span", { class: "tag role", title: "전략 직업" },
  img(`img/role/${ch.role}.png`, "role-icon"), ROLE[ch.role] ?? ch.role) : "");

function elementTags(ch) {
  return elements(ch.element).map((e) => el("span", { class: "tag el", style: `--el:${ELEMENT_COLOR[e] ?? "#9ca3af"}` },
    img(`img/element/${e}.png`, "el-icon"), ELEMENT[e] ?? e));
}

// ---------- 캐릭터 카드 (파티 + 행동 버튼) ----------
// 캐릭터 고르기: 이름 버튼 → 고르기 창(얼굴·이름·속성·성급·역할·무기·Lv.100 기본 스탯)
// 칸 i에 캐릭터 id를 넣는다. 다른 칸 j에 이미 있으면 두 칸을 맞바꾼다(흐름표 단계도 칸 번호만 바꿔 그대로 둠)
function setPartySlot(i, id) {
  const j = id == null ? -1 : state.party.indexOf(id);
  if (j >= 0 && j !== i) {
    [state.party[i], state.party[j]] = [state.party[j], state.party[i]];
    state.steps.forEach((st) => { st.p = st.p === i ? j : st.p === j ? i : st.p; });
  } else {
    state.party[i] = id;
    state.steps = state.steps.filter((st) => st.p !== i);
  }
  save();
  renderAll();
}
function openCharPicker(i, id) {
  const list = [...CHARS].sort((a, b) => (b.rarity ?? 0) - (a.rarity ?? 0));
  openPicker({ title: `${SLOT_LABEL[i]} 고르기`, kind: "char", list, curId: id, ch: byId.get(id),
    tag: (c) => {
      const j = state.party.indexOf(c.id);
      return c.id !== id && j >= 0 ? `${SLOT_LABEL[j]}에 있음 → 누르면 자리 바꿈` : null;
    },
    emptyLabel: "비우기", emptyNote: "이 칸을 비웁니다",
    onPick: (c) => { if ((c?.id ?? null) !== (id ?? null)) setPartySlot(i, c ? c.id : null); } });
}
function charSelect(i, id) {
  if (!id) return el("button", { class: "item-btn char-pick-empty", onclick: () => openCharPicker(i, null) },
    itemIcon("char", null), el("span", { class: "item-txt" }, el("b", {}, "캐릭터 선택"), el("small", {}, "눌러서 고르기")));
  return el("button", { class: "char-select", title: "다른 캐릭터로 바꾸기", onclick: () => openCharPicker(i, id) },
    byId.get(id)?.name ?? "?", el("span", { class: "caret" }, " ▾"));
}

// 교체 패시브(星携技): 22명 모두 등장 때(入场时触发) 또는 퇴장 때(离场时触发) 저절로 나간다(사용자 12-09).
// 다른 캐릭터 행동 버튼을 누르면 나가는 캐릭터의 퇴장 패시브 → 들어오는 캐릭터의 등장 패시브를 먼저 흐름표에 넣는다.
// 흐름표 첫 행동은 캐릭터(주)에서 바뀌는 것으로 본다. 키보 행동은 교체가 아니다. 쿨타임(24초 등)은 흐름표에 시간이 없어 안 본다.
function linkTrigger(ch) {
  const s = ch?.skills.find((x) => x.kind === "link");
  const t = s?.template ?? s?.description ?? "";
  const when = /入场时触发/.test(t) ? "entry" : /离场时触发/.test(t) ? "exit" : null;
  const k = Math.max(0, s?.params.findIndex((p, i) => p === "星携技" && s.param_types[i] === "damage") ?? 0);
  return s && when ? { s, when, k } : null;
}
// ---------- 스타링크 협동 ↔ 키보 합격기 ----------
// 합격기(合击技, 아머 게이지에 큰 피해)를 쓰면 계약한 캐릭터가 「스타링크 협동」(星结合击)으로 같이 친다 → 버튼 하나로 두 단계가 짝(pair)으로 들어간다.
// 피해는 키보 스탯·캐릭터 스탯으로 따로 계산해야 해서 단계는 둘, 지우기·옮기기는 같이.
const starlinkK = (ch) => { const s = ch?.skills.find((x) => x.slot === 2); const k = s?.params.indexOf("星结合击") ?? -1; return k >= 0 ? k : null; };
function pushStarlink(i, ch) {
  const k = kiboById.get(state.kibo[ch.id]);
  const combo = k?.skills?.find((x) => x.slot === "combo");
  const sk = starlinkK(ch);
  const pair = combo && sk != null ? `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}` : null;
  const kst = combo ? { p: i, c: ch.id, kibo: k.id, ks: "combo", param: 0, ...(pair ? { pair } : {}) } : null;
  if (sk == null) { state.steps.push(kst); return; }
  pushAction({ p: i, c: ch.id, slot: 2, param: sk, ...(pair ? { pair } : {}) });
  if (kst) state.steps.splice(state.steps.length - 1, 0, kst); // 합격기 → 스타링크 협동 순서
}
// 짝 단계(pair)는 한 덩어리: [시작, 개수]
function stepSpan(idx) {
  const p = state.steps[idx]?.pair;
  if (!p) return [idx, 1];
  let a = idx, b = idx;
  while (a > 0 && state.steps[a - 1]?.pair === p) a--;
  while (b + 1 < state.steps.length && state.steps[b + 1]?.pair === p) b++;
  return [a, b - a + 1];
}
const removeStep = (idx) => { const [a, n] = stepSpan(idx); state.steps.splice(a, n); };
function moveStep(from, to) {
  const [a, n] = stepSpan(from);
  if (to >= a && to < a + n) return;
  const block = state.steps.splice(a, n);
  const [t0] = stepSpan(to > a ? to - n : to); // 놓은 곳이 짝 덩어리 안이면 그 앞에
  state.steps.splice(to > a ? Math.min(t0 + stepSpan(t0)[1], state.steps.length) : t0, 0, ...block);
}

// 앞에 딸려 나가는 행동(사용자 12-09, 파란타): 추가 공격은 일반 공격 뒤 타이밍 입력으로 나가므로
// 추가 공격(1~3단계)마다 일반 공격 1타가 앞에 짝으로 같이 들어간다(사용자: 일반 공격에 추가 피해가 붙는 형식). 키 = "슬롯:칸" → 앞 행동 칸
const LEAD = { 111001: { "1:1": "1:0", "1:2": "1:0", "1:3": "1:0" } };
function pushWithLead(st) {
  const lead = LEAD[st.c]?.[`${st.slot}:${st.param}`];
  if (!lead) return pushAction(st);
  const [slot, param] = lead.split(":").map(Number);
  const pair = `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;
  pushAction({ p: st.p, c: st.c, slot, param, pair });
  state.steps.push({ ...st, pair });
}
function pushAction(st) {
  const last = [...state.steps].reverse().find((x) => x.kibo == null && !x.mark);
  const prev = last ?? (state.party[0] != null ? { p: 0, c: state.party[0] } : null);
  if (prev && prev.c !== st.c && st.kibo == null) {
    const out = linkTrigger(byId.get(prev.c)), inn = linkTrigger(byId.get(st.c));
    if (out?.when === "exit") state.steps.push({ p: prev.p, c: prev.c, slot: out.s.slot, param: out.k, auto: "exit" });
    if (inn?.when === "entry" && st.slot !== inn.s.slot) state.steps.push({ p: st.p, c: st.c, slot: inn.s.slot, param: inn.k, auto: "entry" });
  }
  state.steps.push(st);
}

// 스킬 버튼에 흐름표 몇 번째 칸인지 번호(많으면 ×횟수). 흐름표가 바뀔 때마다(renderFlow) 새로
// 탄약(사용자 12-09, 루비 설명문): 강공·극한 반격·정확한 방어 +1발, 루비가 각인을 쓰면 12발로 채움(패시브 — 궁극의
// 무한 탄약도 각인 소모라 같이 채워짐), 강화 일반 공격 1발 = 탄약 1발(발마다 배율은 SHOTS). 최대 12, 시작 0. 키 = "슬롯:칸"
// 궁극의 무한 탄약은 안 넣고, 각인을 소모했을 때 전탄 장전(12발)으로만(사용자 12-09)
const AMMO = { 103002: { max: 12, gain: { "1:4": 1, "4:1": 1, "4:2": 1 }, use: { "1:1": 1 }, refill: true } };
function ammoTrack(steps, marks) {
  const cur = {};
  return steps.map((st, i) => {
    const a = AMMO[st.c];
    if (!a || st.kibo != null || st.mark) return null;
    const k = `${st.slot}:${st.param}`, before = cur[st.c] ?? 0;
    let n = before - (a.use[k] ?? 0);
    const short = n < 0;
    n = Math.max(0, n);
    if (a.gain[k]) n = Math.min(a.max, n + a.gain[k]);
    if (a.refill && marks?.[i]?.use?.length) n = a.max;
    cur[st.c] = n;
    return { before, after: n, short };
  });
}
const ammoNow = (cid) => {
  const t = ammoTrack(state.steps, simulateMarks(state.steps, comboHits(state.steps)));
  for (let i = t.length - 1; i >= 0; i--) if (t[i] && state.steps[i].c === cid) return t[i].after;
  return 0;
};

// 게이지(사용자 12-09, 도산소옥 「인연도」): 강공 한 번 = 9타(사용자 실측: 보스에 강공 2번 18콤보) × 명중당 5pt = +45,
// 조율 1부터 명중당 +3pt 더(×9 = +27, 1돌이면 2번에 참 — 사용자 확인). 특수 강공 +40, 극한 반격 +4, 완벽 패링 +40.
// 100pt가 차면(또는 궁극) 「인연 맺기」 — 흐름표엔 끝이 없어 그 뒤 끝까지 상태로 본다. 상태 전용 행동은 그 전엔 못 누름
const GAUGE = { 101010: { name: "인연도", need: 100, gain: { "1:2": 45, "1:4": 40, "4:1": 4, "4:2": 40 }, gradeGain: { 1: { "1:2": 27 } }, unlock: { "3:0": true },
  gated: ["1:1", "1:3", "1:5"], state: "「인연 맺기」" } };
function gaugeNow(cid) {
  const g = GAUGE[cid];
  let pt = 0, on = false;
  const grade = state.build[cid]?.grade ?? 0;
  const extra = (k) => Object.entries(g.gradeGain ?? {}).reduce((a, [gr, m]) => a + (grade >= +gr ? m[k] ?? 0 : 0), 0);
  for (const st of state.steps) {
    if (st.c !== cid || st.kibo != null || st.mark) continue;
    const k = `${st.slot}:${st.param}`;
    if (g.unlock[k]) on = true;
    if (!on) { pt = Math.min(g.need, pt + (g.gain[k] ?? 0) + extra(k)); if (pt >= g.need) on = true; }
  }
  return { pt, on };
}

function refreshActBadges() {
  for (const cid of Object.keys(GAUGE)) {
    const g = GAUGE[cid], btns = [...document.querySelectorAll(`#party .act[data-act^="${cid}:"]`)];
    if (!btns.length) continue;
    const { pt, on } = gaugeNow(Number(cid));
    for (const b of btns) {
      if (!g.gated.includes(b.dataset.act.split(":").slice(1).join(":"))) continue;
      b.disabled = !on;
      b.title = b.title.split("\n\n[게이지]")[0] + (on ? "" : `\n\n[게이지] ${g.name} ${pt}/${g.need} — 차면(또는 궁극) ${g.state}. 강공 +5·특수 강공 +40·극한 반격 +4·완벽 패링 +40`);
    }
    const info = document.querySelector(`#party .gauge-line[data-gauge="${cid}"]`);
    if (info) info.textContent = on ? `${g.state} 중` : `${g.name} ${pt}/${g.need}`;
  }
  // 쌓아 두고 쓰는 자원(치요 「업화」, skillbuffs.js res): 흐름표 끝 기준 중첩 수. 모자라면 그 자원을 쓰는 행동(gate)은 못 누름
  const resEnd = state.steps.length ? simulateMarks(state.steps, comboHits(state.steps)).at(-1)?.res ?? {} : {};
  for (const id of state.party.filter(Boolean)) for (const def of buffDefs(id).filter((d) => d.res)) {
    const have = resEnd[`${id}:${def.id}`] ?? 0, nm = buffName(def.label);
    const info = document.querySelector(`#party .gauge-line[data-res="${id}:${def.id}"]`);
    if (info) info.textContent = `${nm} ${have}/${def.stack}`;
    for (const sp of def.spend ?? []) {
      if (!sp.gate) continue;
      const b = document.querySelector(`#party .act[data-act="${id}:${sp.s}:${sp.k}"]`);
      if (!b) continue;
      b.disabled = have < (sp.n ?? 1);
      b.title = b.title.split("\n\n[자원]")[0] + `\n\n[자원] 지금 ${nm} ${have}/${def.stack}중첩(흐름표 끝 기준). 이 행동에 ${sp.n ?? 1}중첩을 씀 — 모자라면 못 넣음.`;
    }
  }
  // 탄약이 드는 행동: 탄약 없으면 못 누름
  const ammo = {};
  document.querySelectorAll("#party .act[data-burst]").forEach((b) => {
    const [c, slot, k] = b.dataset.burst.split(":"), a = AMMO[c], need = a.use[`${slot}:${k}`];
    const n = (ammo[c] ??= ammoNow(Number(c))), shots = Math.floor(n / need);
    b.disabled = !shots;
    const st0 = { c: Number(c), slot: Number(slot), param: Number(k) }, w = shotsOf(st0);
    // 발마다 배율이 다르면 1발째부터 shots발까지의 합(이어 쏘던 중이면 실제와 조금 다를 수 있음)
    const sum = (stepValue(st0)?.value ?? 0) * (w ? w.slice(0, shots).reduce((a, x) => a + x, 0) : shots);
    b.querySelector(".ammo").textContent = `${shots}발 · ${pct(sum)}`;
  });
  document.querySelectorAll("#party .act[data-act]").forEach((b) => {
    const [c, slot, k] = b.dataset.act.split(":"), a = AMMO[c];
    if (!a?.use[`${slot}:${k}`]) return;
    const n = (ammo[c] ??= ammoNow(Number(c)));
    b.disabled = n < a.use[`${slot}:${k}`];
    // 남은 탄약은 '전탄 격발' 버튼에만 보인다(버튼 정리, 사용자 12-09)
    b.title = b.title.split("\n\n[탄약]")[0] + `\n\n[탄약] 지금 ${n}발. 강공·극한 반격·정확한 방어 +1발, 루비가 각인을 소모하면(궁극 포함) 12발로 채움. 탄약이 없으면 못 넣음.`;
  });
  const at = new Map();
  state.steps.forEach((st, i) => {
    if (st.mark || st.kibo != null) return;
    const key = `${st.c}:${st.slot}:${st.param}`;
    at.set(key, [...(at.get(key) ?? []), i + 1]);
  });
  document.querySelectorAll("#party .act[data-act]").forEach((b) => {
    const nos = at.get(b.dataset.act) ?? [], badge = b.querySelector(".act-no");
    b.classList.toggle("picked", nos.length > 0);
    if (!badge) return;
    badge.hidden = !nos.length;
    badge.textContent = nos.length > 1 ? `×${nos.length}` : nos.join(""); // 폭 고정: 여러 번이면 횟수만(칸 번호는 툴팁)
    badge.title = nos.length ? `흐름표 ${nos.join(", ")}번째 칸 (${nos.length}번)` : "";
  });
}

function skillBlock(i, ch, s) {
  const cur = skillLevel(ch, s);
  const row = s.levels[cur - 1];
  const info = [skillName(s), s.cooldown ? `쿨 ${s.cooldown}초` : null, s.energy ? `에너지 ${s.energy}` : null]
    .filter(Boolean).join(" · ");

  const lv = el("span", { class: "lv", title: `스킬 레벨은 별의 은총 단계가 정합니다(스탯 창에서 고름). 표 최대 Lv.${s.levels.length}` }, `Lv.${cur}`);

  // 버튼 묶음(사용자 12-09): 기본 → 특수 강공(따로, 눈에 띄게) → 각성·「상태」 시리즈 → 회피·도약(맨 아래, 흐리게)
  const grp = { base: [], special: [], awake: [], move: [] };
  const groupOf = (k) => { const n = String(s.param_ko?.[k] ?? actName(s, k));
    return /^(회피|도약) 공격/.test(n) ? "move" : /각성|^「/.test(n) ? "awake" : /특수/.test(n) ? "special" : "base"; };
  (s.param_order ?? s.params.map((_, i) => i)).forEach((k) => { // 버튼 순서(web/skillfix.js param_order)
    if (s.param_types[k] !== "damage") return;
    const g = castOf(s, k);
    if (g && g.ks[0] !== k) return; // 한 번 시전 묶음은 버튼 하나(web/casts.js)
    const c = comboOf(s, k);
    if (c && c.ks[0] !== k) return; // 두 속성 일반공격은 버튼 하나
    const w = SHOTS[`${ch.id}:${s.slot}:${k}`];
    const cw = c ? comboStageW(ch.id, s, c) : null; // 일반 공격 단계별 몫(COMBO_STAGES)
    const stageV = (W, n) => (c ?? g).ks.reduce((a, j, ji) => a + (row?.[j] ?? 0) * W[n][ji], 0); // n단계 배율
    const value = cw ? stageV(cw, 0) : g?.stageW ? stageV(g.stageW, 0)
      : c ? c.ks.reduce((a, j) => a + (row?.[j] ?? 0), 0) / c.hits : g ? g.ks.reduce((a, j) => a + (row?.[j] ?? 0), 0) / (g.hits ?? 1)
      : (row?.[k] ?? 0) * (w ? w[0] : 1);
    grp[groupOf(k)].push(el("button", {
      class: `act act-${groupOf(k)}`,
      "data-act": `${ch.id}:${s.slot}:${k}`,
      title: w ? `누를 때마다 1발씩 쌓입니다(${w.length}발 연속, 이어 누르면 다음 발).
${w.length}발 합계 ${pct(row?.[k] ?? 0)}: ${shotRuns(w).map(([a, b, x]) => `${a === b ? a : `${a}~${b}`}발${a === b ? "" : " 각"} ${pct((row?.[k] ?? 0) * x)}`).join(" · ")}(연습장 영상 실측, 12-10).

${descFor(s, k)}`
        : cw ? `누를 때마다 1타씩 쌓입니다(${c.hits}단, 흐름표에서 이어지면 다음 타).
타별 배율(타별 표·연습장 실측 12-09): ${cw.map((_, n) => `${n + 1}타 ${pct(stageV(cw, n))}`).join(" · ")} (합계 ${pct(c.ks.reduce((a, j) => a + (row?.[j] ?? 0), 0))})

${descFor(s, k)}`
        : c
        ? `누를 때마다 1타씩 쌓입니다(${c.hits}단).
타별 배율은 공개 자료에 없어 ${c.hits}단 합계 ${pct(value * c.hits)}를 똑같이 나눈 값입니다.

${descFor(s, k)}`
        : g?.hits > 1 && g.stageW ? `누를 때마다 1단계씩 쌓입니다(최대 ${g.hits}단계, 일반 공격 콤보는 안 끊음).
단계별 배율(타별 표·연습장 실측 12-09): ${g.stageW.map((sw, n) => `${n + 1}단계 ${g.ks.map((j, ji) => pct((row?.[j] ?? 0) * sw[ji])).join("+")}`).join(" · ")}

${descFor(s, k)}`
        : g?.hits > 1 ? `누를 때마다 1단계씩 쌓입니다(최대 ${g.hits}단계, 일반 공격 콤보는 안 끊음).
단계별 배율은 공개 자료에 없어 합계(${g.ks.map((j) => `${s.param_ko?.[j] ?? paramName(s.params[j])} ${pct(row?.[j] ?? 0)}`).join(" + ")})를 ${g.hits}으로 똑같이 나눈 값입니다.

${descFor(s, k)}`
        : g ? `한 번 시전에 같이 나가는 피해: ${g.ks.map((j) => `${s.param_ko?.[j] ?? paramName(s.params[j])} ${pct(row?.[j] ?? 0)}`).join(" + ")}

${descFor(s, k)}`
        : (LEAD[ch.id]?.[`${s.slot}:${k}`] ? "누르면 앞에 일반 공격 1타가 짝으로 같이 들어갑니다(지우기·옮기기도 같이).\n\n" : "") + descFor(s, k),
      onclick: () => {
        if (s.slot === 2 && k === starlinkK(ch) && kiboById.get(state.kibo[ch.id])?.skills?.some((x) => x.slot === "combo")) pushStarlink(i, ch); // 키보 합격기와 같이
        else pushWithLead({ p: i, c: ch.id, slot: s.slot, param: k });
        save();
        renderFlow();
        renderResult();
      },
    }, c ? `${actName(s, k)} 1타` : g?.hits > 1 ? `${actName(s, k)} 1단계` : actName(s, k), el("span", { class: "v" }, (c && !cw) || (g?.hits > 1 && !g.stageW) ? `≈${pct(value)}` : pct(value)),
      el("span", { class: "act-no", hidden: "" })));
  });
  if (GAUGE[ch.id] && s.slot === 1) grp.awake.push(el("span", { class: "gauge-line", "data-gauge": ch.id }));
  if (s.slot === 1) for (const d of buffDefs(ch.id).filter((x) => x.res)) grp.base.push(el("span", { class: "gauge-line", "data-res": `${ch.id}:${d.id}` }));
  // 전탄 격발(사용자 12-09, 루비): 남은 탄약만큼 강화 일반 공격을 한 발씩 한 번에 쌓는다
  for (const key of Object.keys(AMMO[ch.id]?.use ?? {})) {
    const [slot, k] = key.split(":").map(Number);
    if (slot !== s.slot) continue;
    grp.base.push(el("button", { class: "act burst", "data-burst": `${ch.id}:${key}`,
      title: "남은 탄약을 전부 써서 강화 일반 공격을 탄약 수만큼(1발씩) 한 번에 흐름표에 넣습니다. 12발이면 합계가 표의 배율과 같습니다.",
      onclick: () => {
        const n = Math.floor(ammoNow(ch.id) / AMMO[ch.id].use[key]);
        if (!n) return;
        for (let j = 0; j < n; j++) pushAction({ p: i, c: ch.id, slot, param: k });
        save(); renderFlow(); renderResult();
      } }, "전탄 격발", el("span", { class: "ammo" })));
  }

  return el("div", { class: "skill" },
    el("div", { class: "skill-head" },
      s.icon ? img(`img/skill/${s.icon}`, "skill-icon") : svgBox(kindIcon(s.kind), "skill-icon", { style: `background:${elColor(ch)}` }),
      el("span", { class: "kind" }, KIND[s.kind]),
      el("span", { class: "info", title: descText(s) }, info),
      lv),
    el("div", { class: "act-groups" }, ...Object.entries(grp).filter(([, v]) => v.length).map(([g, v]) => el("div", { class: `acts acts-${g}` }, ...v))));
}

// ---------- 키보: 이름 입력(자동완성) + 목록 선택 ----------
const kiboLabel = (k) => k.name_ko ?? k.name_zh ?? k.name; // 한국어 이름만(중국어 원문은 고르기 창 검색에 쓰임: name_zh)
function setKibo(ch, kiboId) {
  if (kiboId === null) delete state.kibo[ch.id];
  else state.kibo[ch.id] = kiboId;
  state.steps = state.steps.filter((st) => st.kibo == null || st.c !== ch.id || st.kibo === kiboId); // 바꾼 키보의 흐름표 단계는 지움
  save();
  renderAll();
}

// 키보 스킬 버튼(누르면 흐름표에 쌓임) + 특기가 주는 것(각인·버프) 요약
function kiboActs(i, ch, k) {
  const acts = el("div", { class: "acts" });
  for (const s of k.skills ?? []) {
    const st = { p: i, c: ch.id, kibo: k.id, ks: s.slot, param: 0 };
    const v = kiboStepValue(st);
    if (!v) continue;
    const sp = s.slot === "fixed" ? kiboSpecial(st) : null;
    acts.append(el("button", { class: `act kibo-act${s.slot === "fixed" ? " special" : ""}`,
      title: `${v.skill.label} Lv.${v.skill.lv} (원천맥 단계)\n\n${v.skill.description}\n\n배율은 설명에 적힌 값의 합입니다. 키보 피해는 키보 스탯으로 계산합니다.${s.slot === "combo" && starlinkK(ch) != null ? `\n\n누르면 ${ch.name}의 「스타링크 협동」도 같이 들어갑니다(짝으로 지우기·옮기기).` : ""}`,
      onclick: () => changeSteps(() => (s.slot === "combo" ? pushStarlink(i, ch) : state.steps.push(st))) },
      `${KIBO_SLOT_KO[s.slot] ?? s.slot} ${v.skill.name}`, el("span", { class: "v" }, pct(v.value)),
      sp ? [...sp.gain.map((g) => orb(g.el, "gain", g.n)), ...sp.use.map((u) => orb(u.el, "use", u.n))] : ""));
  }
  const kb = statsOf(ch).cs.kibo;
  const use = kb?.onUse ?? [];
  return el("div", {}, acts,
    use.length ? el("div", { class: "kibo-uses", title: "흐름표에서 특기를 쓰면 다음 단계부터 들어갑니다(쓴 횟수만큼 중첩)" },
      el("b", {}, "특기 사용 시 "),
      use.map(({ bf, from }) => el("span", { class: kiboBuffHits(bf, ch) ? "" : "off" }, `${from.replace(/^키보 /, "")}: ${kiboBuffText(bf, kb.ks)}`))) : "");
}

// 키보 칸 한 줄 요약 + 상세(스탯·인자) 버튼 → 스탯 창의 키보 카드로
function kiboSummary(ch) {
  const kb = statsOf(ch).cs.kibo;
  if (!kb) return "";
  const n = kb.ks?.manual?.length ?? 0;
  const dna = (kb.dna ?? []).map((d) => d.ko ?? d.zh);
  return el("div", { class: "kibo-sum" },
    el("span", { class: "faint" }, `공격력 ${int(kb.ks?.atk ?? 0)} · ${n ? `게임 값 ${n}개` : "추정 스탯"} · 원천맥 ${kb.stage}단계${dna.length ? ` · 인자 ${dna.join(", ")}` : " · 인자 없음"}`),
    el("button", { class: "tag stat-btn", title: "키보 상세 스탯(게임 값 입력)·인자 고르기", onclick: () => openStats(ch, ".kibo-card") }, "⚙ 키보 상세·인자", el("span", { class: "stat-btn-go" }, "›")));
}

function kiboBlock(ch, i) {
  const cur = kiboById.get(state.kibo[ch.id]);
  const noData = !KIBOS.length;
  // 키보 고르기 창(그림·이름·속성·성장 단계·역할·종족 특성), 캐릭터·무기 고르기와 같은 창
  const pick = el("button", { class: "item-btn", disabled: noData ? "" : null,
    onclick: () => openPicker({ title: `키보 고르기 · ${ch.name}`, kind: "kibo", list: KIBOS, curId: cur?.id, ch,
      emptyNote: "키보 빼기", onPick: (k) => setKibo(ch, k ? k.id : null) }) },
    itemIcon("kibo", cur),
    el("span", { class: "item-txt" },
      el("b", {}, cur ? kiboLabel(cur) : noData ? "키보 데이터 수집 중" : "키보 선택"),
      el("small", {}, cur ? itemStats("kibo", cur).join(" · ") || "눌러서 바꾸기" : "눌러서 고르기")));

  return el("div", { class: "kibo" },
    el("div", { class: "skill-head" },
      el("span", { class: "kind" }, "키보"),
      noData ? null : kiboShotButton(ch),
      cur ? el("button", { class: "ghost kibo-out", title: "키보 빼기", onclick: () => setKibo(ch, null) }, "빼기 ✕") : null),
    el("div", { class: "kibo-body" },
      cur ? kiboPic(cur) : null,
      el("div", { class: "kibo-pick" }, pick)),
    cur ? kiboSummary(ch) : "",
    cur ? kiboActs(i, ch, cur) : "");
}

function renderParty() {
  const root = $("#party");
  root.replaceChildren();
  $("#acct-slot")?.replaceChildren(accountButton());
  state.party.forEach((id, i) => {
    const ch = byId.get(id);
    const cls = ["card", i === 0 ? "main" : "", ch ? "" : "empty"].join(" ");
    const card = el("div", { class: cls, style: `--el:${elColor(ch)}` });

    if (!ch) {
      card.append(el("div", { class: "slot-label" }, SLOT_LABEL[i]), charSelect(i, null));
      root.append(card);
      return;
    }

    card.append(el("div", { class: "card-head" },
      face(ch),
      el("div", { class: "who" },
        el("div", { class: "slot-label" }, SLOT_LABEL[i]),
        charSelect(i, id),
        stars(ch.rarity),
        el("div", { class: "tags" },
          elementTags(ch),
          roleTag(ch),
          ch.unreleased ? el("span", { class: "tag warn", title: "아직 안 나온 캐릭터. 클라이언트 표에만 있는 값이라 출시 때 바뀔 수 있음" }, "미출시") : null,
          ch.test_data && !ch.unreleased ? el("span", { class: "tag warn", title: "위키에 테스트 서버 수치라고 적혀 있음" }, "테스트 수치") : null,
          ch.adjusted ? el("span", { class: "tag warn", title: ch.adjusted }, "임의 조정") : null,
          statButton(ch)))));

    card.append(kiboBlock(ch, i));
    for (const s of combatSkills(ch)) card.append(skillBlock(i, ch, s));
    root.append(card);
  });
}

// ---------- 흐름표 ----------
let dragFrom = null;

function changeSteps(fn) {
  fn();
  save();
  renderFlow();
  renderResult();
}

// 각인 구슬: 게임 그림(img/mark/<영어 속성>.png)이 있으면 그것, 없으면 속성 색 동그라미.
// 쓴 구슬은 앞 단계까지 그 각인이 있어서 실제로 썼을 때만 붙는다(없어서 못 쓴 건 툴팁에만)
const MARK_FILE = { "火": "fire", "水": "water", "风": "wind", "地": "earth", "雷": "thunder", "冰": "ice", "光": "light", "暗": "dark", "木": "wood" };
const markName = (e) => `${ELEMENT[e]} 각인`;
const poolText = (pool) => Object.entries(pool).filter(([, n]) => n).map(([e, n]) => `${ELEMENT[e]} ${n}`).join(" · ");
function orb(e, kind, n) {
  const sign = { gain: "+", use: "−" }[kind];
  return el("span", { class: `orb ${kind}`, style: `--c:${ELEMENT_COLOR[e] ?? "#9ca3af"}` },
    img(`img/mark/${MARK_FILE[e]}.png`, "orb-img"),
    el("span", { class: "orb-n" }, `${sign}${n > 1 ? n : ""}`));
}
function markRow(m) {
  const items = [
    ...m.use.map(([e, n]) => orb(e, "use", n)),
    ...m.gain.map(([e, n]) => orb(e, "gain", n)),
  ];
  return items.length ? el("div", { class: "marks" }, items) : "";
}
function markTip(m) {
  const lines = [
    ...m.use.map(([e, n]) => `${markName(e)} ${n}개 씀`),
    ...m.over.map(([e, n, k]) => `${ELEMENT[e]} 속성 초월 피해 ${n}회${n === 1 && k > 1 ? `(각인 ${k}개)` : ""}`),
    ...m.use.filter(([e]) => MARK_EFFECTS[e]?.use).map(([e, n]) => `${markName(e)} 소모 효과(×${n}): ${MARK_EFFECTS[e].use}${MARK_EFFECTS[e].useCalc ? "" : " — 합계에 안 넣음"}`),
    ...m.miss.map((els) => `${els.map(markName).join(" 또는 ")} 없음 → 못 씀`),
    ...m.gain.map(([e, n]) => `${markName(e)} ${n}개 얻음`),
    ...m.buffs,
    ...m.notes,
  ];
  const on = m.applied.length ? `\n\n[받는 효과] ${m.applied.join(" / ")}` : "";
  if (!lines.length) return on;
  return `\n\n[각인·효과] ${lines.join(" / ")}\n남은 각인: ${poolText(m.pool) || "없음"}${on}`;
}
function overNote(marks, hasAbs) {
  const by = {}, cnt = {};
  marks.forEach((m) => m.overHits.forEach((h) => { by[h.el] = (by[h.el] ?? 0) + h.n; cnt[h.el] = (cnt[h.el] ?? 0) + 1; }));
  const total = Object.values(cnt).reduce((a, n) => a + n, 0);
  const left = poolText(marks.at(-1)?.pool ?? {});
  if (!total && !left) return "";
  // 흐름에 나온 속성의 각인 자체 효과(보유·소모)
  const seen = new Set(marks.flatMap((m) => [...m.gain, ...m.use].map(([e]) => e)));
  const fx = [...seen].filter((e) => MARK_EFFECTS[e]).map((e) => {
    const x = MARK_EFFECTS[e];
    return `${markName(e)} — 보유(1개당): ${x.hold}${x.holdCalc ? "" : "(안 넣음)"}, 소모(1개당): ${x.use}${x.useCalc ? "" : "(안 넣음)"}`;
  });
  // 한 줄 요약 + 자세한 설명은 접어 둔다(사용자 12-09 "글 난잡한 거 정리")
  const line = [total ? `초월 피해 ${total}회 (각인 ${poolText(by)})` : "", left ? `끝에 남은 각인: ${left}` : ""].filter(Boolean).join(" · ");
  return el("div", { class: "res-notes" },
    el("div", { class: "res-line" }, line),
    el("details", { class: "src" }, el("summary", {}, "초월 피해·각인 계산 방식"),
      el("ul", { class: "notes" },
        total ? el("li", {}, hasAbs
          ? "초월 피해 = 공격력 × 40% × 쓴 각인 수 × (1 + 초월 강도/100) × 초월 치명(×2) × 속성·피해 증가. 일반 치명타·「맹렬한 추격」은 안 받음."
          : "스탯 데이터가 없어 초월 피해는 배율 합계(공격력 대비)에 안 넣었습니다.") : "",
        el("li", {}, "각인은 속성마다 최대 5개. 보유 효과는 그 단계 때 가진 개수로 넣음."),
        total ? el("li", {}, "초월 뒤 15초 효과(층당): 물 적 방어 −0.5% · 번개 방어 관통 +0.3%(행동하는 캐릭터) · 어둠 적 속성 저항 −0.4% · 나무 초월 강도 +0.6% · 땅 아머 파괴 효율 +0.2%. 시간 축이 없어 다음 단계부터 끝까지 걸고, 같은 속성이 또 나면 마지막 층수로 바꿈.") : "",
        fx.map((t) => el("li", {}, t)))));
}

function renderFlow() {
  const root = $("#flow");
  root.replaceChildren();
  refreshActBadges();
  $("#undo").disabled = $("#clear").disabled = !state.steps.length;
  if (!state.steps.length) {
    root.append(el("div", { class: "placeholder" }, "파티 카드의 행동 버튼을 누르면 여기에 순서대로 쌓입니다."));
    return;
  }
  const hits = comboHits(state.steps);
  const marks = simulateMarks(state.steps, hits);
  const kbOf = new Map(state.party.filter(Boolean).map((id) => [id, statsOf(byId.get(id)).cs.kibo]));
  const evAll = evaluate().all.filter((r) => !r.over);
  const brkOf = new Map(evAll.map((r) => [r.i, r.brk])); // 단계별 강인도 피해
  const brkOk = new Map(evAll.map((r) => [r.i, r.brkOk]));
  const ledger = { prev: new Map(), byChar: new Map() }; // 버프 장부(칸에 새로 들어간 버프만 적기)
  state.steps.forEach((st, idx) => {
    if (st.mark) {
      if (idx > 0) root.append(el("div", { class: "arrow" }, "→"));
      const on = marks[idx].broken;
      root.append(el("div", { class: `node flow-mark${on ? "" : " recover"}`, draggable: "true",
        title: on ? "아머 파괴: 이 뒤 단계는 적 아머가 파괴된 상태로 계산(모든 피해 ×1.5, 「맹렬한 추격」, 아머 파괴 조건 버프)\n다음 칸까지 이어집니다.\n\n누르면 지웁니다"
          : "아머 회복: 이 뒤 단계는 아머가 파괴되지 않은 상태로 계산\n\n누르면 지웁니다",
        onclick: () => changeSteps(() => removeStep(idx)),
        ondragstart: (e) => { dragFrom = idx; e.currentTarget.classList.add("dragging"); },
        ondragend: (e) => e.currentTarget.classList.remove("dragging"),
        ondragover: (e) => e.preventDefault(),
        ondrop: (e) => {
          e.preventDefault();
          if (dragFrom === null || dragFrom === idx) return;
          const from = dragFrom;
          dragFrom = null;
          changeSteps(() => moveStep(from, idx));
        } },
        el("span", { class: "no" }, idx + 1), el("div", { class: "mark-bolt" }, on ? "⚡" : "↺"),
        el("div", { class: "name" }, on ? "아머 파괴" : "아머 회복"), el("div", { class: "kind" }, on ? "이후 ×1.5" : "이후 보통")));
      return;
    }
    const v = stepValue(st);
    if (!v) return;
    // 이 단계가 받는 키보 특기 버프
    const kx = v.kibo ? [] : [...Object.entries(marks[idx].kiboUses).flatMap(([o, n]) => kiboUseStats(kbOf.get(Number(o)), n, v.ch)),
      ...[...kbOf.values()].flatMap((kb) => kiboPartyStats(kb, v.ch))]; // + 다른 캐릭터 키보의 상시 파티 효과
    const sx = v.kibo ? [] : skillBuffStats(marks[idx].skillBuffs, v.ch, undefined, marks[idx].hitN);
    const fmtX = (x) => `${buffName(x.from)} ${statName(x.stat)} +${isPct(x.stat) ? pct(x.v) : int(x.v)}`;
    const kxTip = (kx.length ? `\n\n[키보 버프] ${kx.map(fmtX).join(" / ")}` : "") + (sx.length ? `\n\n[스킬 버프] ${sx.map(fmtX).join(" / ")}` : "");
    // 이 단계에 들어간 버프(버프 이름마다 한 줄, 스탯은 묶어서)
    const allRows = [];
    for (const [cls, xs] of [["kibo", kx], ["skill", sx]]) {
      const by = new Map();
      for (const x of xs) {
        const k = buffName(x.from);
        by.set(k, [...(by.get(k) ?? []), `${statName(x.stat)} +${isPct(x.stat) ? pct(x.v) : int(x.v)}`]);
      }
      for (const [k, ys] of by) allRows.push({ cls, key: `${cls}:${k}`, text: `${k} ${ys.join(", ")}` });
    }
    for (const t of marks[idx].applied ?? []) allRows.push({ cls: "mark", key: `mark:${t}`, text: buffName(t) });
    // 칸에는 장부처럼 "처음 들어간 때"만 적는다(사용자 12-10): 바로 앞 칸이나 같은 캐릭터의 앞 칸에
    // 같은 내용으로 이미 들어가 있었으면 생략, 수치가 바뀌면(중첩 등) 다시 적는다. 전체 목록은 마우스를 올리면.
    const charPrev = ledger.byChar.get(st.c) ?? new Map();
    const onRows = v.kibo ? [] : allRows.filter((r) => ledger.prev.get(r.key) !== r.text && charPrev.get(r.key) !== r.text);
    if (!v.kibo) {
      ledger.prev = new Map(allRows.map((r) => [r.key, r.text]));
      ledger.byChar.set(st.c, ledger.prev);
    }
    const h = hits[idx];
    const label0 = h?.stage ? `${actName(v.skill, st.param)} ${h.n}단계` : h?.shot ? `${actName(v.skill, st.param)} ${h.n}발` : h?.n ? `${actName(v.skill, st.param)} ${h.n}타` : h?.after ? `${actName(v.skill, st.param)} (${h.after}타 뒤)` : h?.follow ? `${actName(v.skill, st.param)} (${h.follow}타 중 ${h.cnt}번째)` : actName(v.skill, st.param);
    const label = st.auto ? [label0, el("span", { class: "auto", title: st.auto === "entry" ? "교체 등장 때 저절로 발동" : "퇴장 때 저절로 발동" },
      st.auto === "entry" ? " 등장 자동" : " 퇴장 자동")] : label0;
    if (idx > 0) root.append(st.pair && state.steps[idx - 1]?.pair === st.pair
      ? el("div", { class: "arrow pair-join", title: "합격기와 스타링크 협동은 같이 나갑니다(지우기·옮기기도 같이)" }, "+")
      : el("div", { class: "arrow" }, "→"));
    root.append(el("div", {
      class: `node${st.p === 0 ? " main" : ""}${st.pair ? " paired" : ""}`,
      style: `--el:${elColor(v.ch)}`,
      draggable: "true",
      title: `${v.kibo ? `키보 ${kiboLabel(v.kibo)} · ${v.skill.label}` : skillName(v.skill)}${markTip(marks[idx])}${kxTip}\n\n${v.kibo ? skillDesc(v.skill) : descFor(v.skill, st.param)}\n\n누르면 지웁니다`,
      onclick: () => changeSteps(() => removeStep(idx)),
      ondragstart: (e) => { dragFrom = idx; e.currentTarget.classList.add("dragging"); },
      ondragend: (e) => e.currentTarget.classList.remove("dragging"),
      ondragover: (e) => e.preventDefault(),
      ondrop: (e) => {
        e.preventDefault();
        if (dragFrom === null || dragFrom === idx) return;
        const from = dragFrom;
        dragFrom = null;
        changeSteps(() => moveStep(from, idx));
      },
    },
      el("span", { class: "no" }, idx + 1),
      markRow(marks[idx]),
      v.kibo ? el("span", { class: "face kibo-face" }, itemIcon("kibo", v.kibo)) : face(v.ch),
      el("div", { class: "name" }, v.kibo ? `키보 · ${v.ch.name}` : v.ch.name),
      el("div", { class: "kind" }, label, h?.n ? el("span", { class: "of" }, `/${h.of}`) : ""),
      el("div", { class: "val" }, v.combo && !(v.combo.stageW || (h?.n && !h.stage && comboStageW(st.c, v.skill, v.combo))) ? `≈${pct(marks[idx].value)}` : pct(marks[idx].value),
        marks[idx].value > marks[idx].base + 1e-9
          ? el("span", { class: "boost", title: "각인 효과로 오른 만큼" }, ` +${pct(marks[idx].value / marks[idx].base - 1)}`) : ""),
      marks[idx].granted.length ? el("div", { class: "buff-chips" }, marks[idx].granted.map((g) =>
        el("span", { class: `buff-chip ${g.kind}`, title: g.tip, onclick: (e) => e.stopPropagation() },
          `${g.kind === "end" ? "✕ " : "▲ "}${buffName(g.label).slice(0, 12)}${g.stacks ? ` ${g.stacks}` : ""}`))) : "",
      onRows.length ? el("div", { class: "buff-on", title: `이 칸부터 들어간 버프\n${onRows.map((r) => r.text).join("\n")}\n\n이 칸에 적용 중인 버프 전부\n${allRows.map((r) => r.text).join("\n")}` },
        onRows.map((r) => el("div", { class: `buff-on-row ${r.cls}` }, r.text))) : "",
      st.ks === "combo" ? el("div", { class: "brk", title: "합격기 자체 강인도 피해는 계수 10% × 키보 강인성 파괴치(위 숫자). 계산에는 이 값만 넣었습니다.\n단, 적 아머가 위험선(엘리트 25%, 보스 27.5% 또는 25%) 아래로 내려간 뒤 10초 안에 쓰면 남은 아머를 전부 없앱니다(커뮤니티 공식 문서 optimizer formulas-spec 5.3). 그 경우 흐름표에 「⚡ 아머 파괴 지점」 칸을 직접 넣으세요." },
        `강인도 ${int(brkOf.get(idx) ?? 0)}`, el("div", { class: "brk-note" }, "※ 아머 25% 이하일 때만 전부 파괴"))
      : brkOf.get(idx) > 0 ? el("div", { class: "brk", title: "강인도(아머) 피해 = 행동 계수 × 강인성 파괴치 × (1 + 아머 파괴 효율)" },
        `강인도 ${brkOk.get(idx) ? "" : "≈"}${int(brkOf.get(idx))}`) : "",
    ));
  });
}

// ---------- 결과 ----------
function bars(title, entries, total, fmt = pct) {
  const max = Math.max(...entries.map((e) => e.value), 0);
  return el("div", {},
    el("h3", {}, title),
    entries.sort((a, b) => b.value - a.value).map((e) =>
      el("div", { class: "bar-row", style: `--el:${e.color}` },
        el("span", { class: "label", title: e.label }, e.label),
        el("div", { class: "bar" }, el("span", { style: `width:${max ? (e.value / max) * 100 : 0}%` })),
        el("span", { class: "num" }, `${fmt(e.value)} · ${pct(total ? e.value / total : 0)}`))));
}

const int = (x) => NF0.format(Math.round(x));

// 캐릭터 스탯(web/build.js). 기본 스탯 데이터가 없으면 null
function statsOf(ch) {
  return memo(`stats:${ch.id}`, () => statsOfRaw(ch));
}
// 스탯 창 표시용: "최대치 가정"을 켰으면 조건부 효과를 꽉 채운 미리보기(계산에는 안 씀)
function statsPreview(ch) {
  if (!state.build[ch.id]?.allFx) return statsOf(ch);
  return memo(`preview:${ch.id}`, () => {
    const cs = charStats(ch, state.build[ch.id], kiboById.get(state.kibo[ch.id]), BD, true, state.acct);
    return { cs, f: cs.has ? finalStats(cs) : null };
  });
}
function statsOfRaw(ch) {
  const cs = charStats(ch, state.build[ch.id], kiboById.get(state.kibo[ch.id]), BD, false, state.acct);
  return { cs, f: cs.has ? finalStats(cs) : null };
}

// ---------- 적(허수아비) ----------
// 값은 사용자가 직접 넣는다(build.js ENEMY_DEFAULT·ENEMY_REF). 캐릭터 레벨은 기본값 표의 최대 레벨(Lv.100), 키보는 키보 레벨
const charLv = (id) => Number(BD.growth?.[id]?.maxLevel) || 100;
// 적에게 건 방어력 감소(멧사 「가시」 등, 스킬 버프 stat defDown). 적 하나라 누가 때려도 같다
const enemyDefDown = (m, ch) => Math.min(1, skillBuffStats(m.skillBuffs, ch, m.broken)
  .filter((x) => x.stat === "defDown").reduce((a, x) => a + x.v, 0));

function renderEnemy() {
  const root = $("#enemy");
  if (!root) return;
  root.replaceChildren();
  const en = state.enemy;
  const set = (patch) => { state.enemy = { ...en, ...patch }; save(); renderEnemy(); renderFlow(); renderResult(); };
  const num = (key, label, opt, toV = (x) => x, fromV = (x) => x) => el("label", { class: "pick" }, el("span", {}, label),
    el("input", { type: "number", class: "num-in", step: opt.step, min: opt.min, max: opt.max, value: fromV(en[key]),
      onchange: (e) => {
        const x = Number(e.target.value);
        if (e.target.value === "" || !Number.isFinite(x)) { e.target.value = fromV(en[key]); return; }
        set({ [key]: toV(Math.min(opt.max, Math.max(opt.min, x))) });
      } }));
  const elPick = (i) => el("label", { class: "pick" }, el("span", {}, `속성 ${i + 1}`),
    el("select", { onchange: (e) => {
      const els = [...(en.els ?? [])];
      els[i] = e.target.value || null;
      set({ els: [...new Set(els.filter(Boolean))] });
    } }, el("option", { value: "" }, "없음"),
      ENEMY_ELS.map((x) => el("option", { value: x, selected: en.els?.[i] === x ? "" : null }, ELEMENT[x]))));
  const lv = 100, a = lvBase(lv), def = enemyDefOf(en), d = en.lv - lv;
  root.append(
    el("img", { class: "enemy-img", src: "img/kibo/500469.png", alt: "허수아비", title: "허수아비(키보 폴짝 허수아비 그림)" }),
    el("div", { class: "enemy-body" },
      el("div", { class: "enemy-fields", title: ENEMY_REF },
        num("lv", "레벨", { step: 1, min: 1, max: 200 }),
        num("def", "방어 계수", { step: 0.05, min: 0, max: 3 }),
        elPick(0), elPick(1),
        num("res", "속성 저항 %", { step: 1, min: -100, max: 95 }, (x) => x / 100, (x) => Math.round(x * 1000) / 10),
        num("red", "피해 감소 %", { step: 1, min: -100, max: 95 }, (x) => x / 100, (x) => Math.round(x * 1000) / 10),
        el("label", { class: "pick opt", title: "적이 캐릭터·키보보다 레벨이 1~110 높으면 피해 × 0.96^(레벨 차)" },
          el("input", { type: "checkbox", checked: en.press ? "" : null, onchange: (e) => set({ press: e.target.checked }) }), " 레벨 압제"),
        el("label", { class: "pick opt", title: "공식 문서(optimizer formulas-spec 4.1의 8번)는 아군 키보 → 몬스터에도 레벨 압제가 걸린다고 적었지만 게임에서 확인하지 못했습니다.\n키보는 키보 레벨로 계산해서, Lv.70 키보가 Lv.100 적을 치면 × 0.96^30 ≈ 0.29." },
          el("input", { type: "checkbox", checked: en.pressKibo ? "" : null, disabled: en.press ? null : "", onchange: (e) => set({ pressKibo: e.target.checked }) }), " 아군 키보에도 레벨 압제 적용")),
      el("div", { class: "base-note", title: `${ENEMY_REF}\n\n방어 칸 = (500 + 5 × 공격하는 쪽 레벨) / (그 값 + 적 방어력 × (1 − 방어 % 관통))\n적 방어력 = (500 + 5 × 적 레벨) × 방어 계수 × (1 − 방어력 감소)\n속성 칸 = 1 + 속성 피해 증폭 − 속성 저항\n상성 = 적 속성마다 유리 +25% / 불리 −25%\n출처: optimizer formulas-spec 4.1·6.3·7.1` },
        `적 방어력 ${int(def)} · 캐릭터(Lv.${lv}) 방어 칸 ×${(a / (a + def)).toFixed(3)}`,
        en.press && d >= 1 ? ` · 레벨 압제 ×${(0.96 ** d).toFixed(3)}` : "",
        " · 키보는 키보 레벨로 따로 계산 · 멧사 「가시」 방어력 감소·얼음 각인 관통 반영")));
}

// 지금 빌드(state)를 계산: 배율 합계(공격력 대비)와, 스탯이 있으면 실제 피해(build.js stepDamage, 커뮤니티 문서 공식)
function evaluate() {
  return memo("evaluate", evaluateRaw);
}
function evaluateRaw() {
  const marks = simulateMarks(state.steps, comboHits(state.steps));
  const stats = new Map(state.party.filter(Boolean).map((id) => [id, statsOf(byId.get(id))]));
  // 각인 조건 피해 증가(페페·샬레)와 각인을 써서 붙은 효과(멧사·애니스·카타루·「맹렬한 추격」)를 넣은 값
  // 키보 특기를 쓴 뒤 이 캐릭터가 받는 버프(주인마다 쓴 횟수만큼)
  // + 다른 캐릭터 키보가 늘 주는 파티 효과(도깨비불 아군 치명타율 등, 처음부터 끝까지)
  const kiboExtra = (i, target) => [...Object.entries(marks[i].kiboUses).flatMap(([owner, n]) =>
    kiboUseStats(stats.get(Number(owner))?.cs.kibo, n, target)),
    ...[...stats.values()].flatMap((x) => kiboPartyStats(x.cs.kibo, target)),
    ...skillBuffStats(marks[i].skillBuffs, target, marks[i].broken, marks[i].hitN)];
  const after = overAfter(marks); // 초월 뒤 15초 효과(build.js OVER_AFTER)
  const all = state.steps.map((st, i) => {
    const v = stepValue(st);
    if (!v) return null;
    v.value = marks[i].value;
    const fx = after[i];
    let f = stats.get(st.c)?.f;
    if (v.kibo) f = kiboFinal(stats.get(st.c)?.cs.kibo?.ks); // 키보가 주는 피해는 키보 스탯으로
    else if (f) {
      const extra = kiboExtra(i, v.ch);
      if (extra.length) marks[i].kiboFx = [...extra];
      if (fx.overPct) extra.push({ stat: "overPct", v: fx.overPct });
      if (extra.length) f = finalWith(stats.get(st.c).cs, extra);
    }
    if (f && fx.brkEff) f = { ...f, brkEff: (f.brkEff ?? 0) + fx.brkEff };
    marks[i].overAfter = fx;
    const ctx = { pool: marks[i].poolBefore, broken: marks[i].broken, kinds: stepKinds(v.skill, st.param),
      enemy: v.kibo && !state.enemy.pressKibo ? { ...state.enemy, press: false } : state.enemy,
      lv: v.kibo ? kiboLv(state.build[st.c]) : charLv(st.c), defDown: Math.min(1, enemyDefDown(marks[i], v.ch) + (fx.defDown ?? 0)),
      resDown: fx.resDown ?? 0, penUp: v.kibo ? 0 : fx.pen ?? 0 };
    const row = { st, i, v, abs: f ? stepDamage(marks[i].parts, f, ctx) : null, brk: breakDamage(stepBreakCoef(st), f),
      brkOk: stepBreakEntry(st)?.ok !== false };
    if (!marks[i].overHits.length) return [row];
    // 초월 피해는 따로 한 줄(행동별 막대에서 "초월 피해"로 보임). 배율 합계(공격력 대비)에는 안 넣음
    const od = f ? overDamage(marks[i].overHits, f, ctx) : null;
    const taken = marks[i].overHits.reduce((a, h) => Math.max(a, h.taken ?? 0), 0);
    return [row, { st, v: { ...v, value: 0 }, over: true, od, abs: od ? od.total * (1 + taken) : null }];
  }).flat().filter(Boolean);
  // 공격력 기준이 아닌 피해(카타루 방어력 기준 등)는 배율 합계에 못 더한다(실제 피해에는 들어감)
  const baseOf = (r) => (r.over ? "over" : r.v.skill.param_base?.[r.st.param] ?? "atk");
  const rows = all.filter((r) => baseOf(r) === "atk");
  const others = Object.entries(BASE_LABEL).map(([b, label]) => {
    const rs = all.filter((r) => baseOf(r) === b);
    return rs.length ? { label, value: rs.reduce((a, r) => a + r.v.value, 0), n: rs.length } : null;
  }).filter(Boolean);
  const hasAbs = all.length > 0 && all.every((r) => r.abs != null);
  return {
    marks, all, rows, others, hasAbs,
    total: rows.reduce((a, r) => a + r.v.value, 0),
    absTotal: hasAbs ? all.reduce((a, r) => a + r.abs, 0) : null,
    missing: [...stats].filter(([, s]) => !s.f).map(([id]) => byId.get(id).name),
    brkTotal: all.reduce((a, r) => a + (r.brk ?? 0), 0), hasBrk: !!BD.brk,
  };
}

function renderResult() {
  const root = $("#result");
  root.replaceChildren();
  const E = evaluate();
  if (!E.all.length) {
    root.append(el("div", { class: "empty-note" }, "흐름표가 비어 있습니다."));
    return;
  }
  const otherNote = E.others.length
    ? el("div", { class: "base-note" }, `배율 합계에서 뺀 것: ${E.others.map((o) => `${o.label} ${pct(o.value)} (${o.n}단계)`).join(", ")}${E.hasAbs ? " — 실제 피해에는 들어감" : " — 스탯 데이터가 생기면 합칩니다."}`)
    : null;
  const group = (keyOf, valOf, list) => {
    const m = new Map();
    for (const r of list) {
      const key = keyOf(r);
      const cur = m.get(key) ?? { label: key, value: 0, color: elColor(r.v.ch) };
      cur.value += valOf(r);
      m.set(key, cur);
    }
    return [...m.values()];
  };
  const who = (r) => (r.v.kibo ? `키보 ${kiboLabel(r.v.kibo).split(" (")[0]}` : r.v.ch.name);
  const useAbs = E.hasAbs;
  const list = useAbs ? E.all : E.rows;
  const valOf = useAbs ? (r) => r.abs : (r) => r.v.value;
  const total = useAbs ? E.absTotal : E.total;
  const fmt = useAbs ? int : pct;

  root.append(
    el("div", { class: "summary" },
      el("span", { class: "big" }, fmt(total)),
      el("span", { class: "sub" }, useAbs
        ? `실제 피해(적 Lv.${state.enemy.lv} · 방어 계수 ${state.enemy.def}${state.enemy.els.length ? ` · ${state.enemy.els.map((x) => ELEMENT[x]).join("·")}` : ""}) · 배율 합계 ${pct(E.total)} · ${E.all.filter((r) => !r.over).length}단계`
        : `공격력 대비 · ${E.rows.length}단계${E.missing.length ? ` · 스탯 데이터 없음: ${E.missing.join(", ")}` : ""}`)),
    otherNote ?? "",
    overNote(E.marks, E.hasAbs),
    el("label", { class: "base-note opt" },
      el("input", { type: "checkbox", checked: state.broken ? "" : null,
        onchange: (e) => { state.broken = e.target.checked; save(); renderFlow(); renderResult(); } }),
      ` 적 아머가 파괴된 상태로 계산 (모든 피해 ×1.5${E.marks.some((m) => m.hasChase) ? ", 「맹렬한 추격」: 쓴 각인 1개당 받는 피해 +10%·최대 6중첩, 초월 피해엔 안 붙음" : ""})`),
    E.hasBrk ? el("div", { class: "brk-sum" }, el("b", {}, `강인도 피해 ${int(E.brkTotal)}`),
      el("span", { class: "faint" }, " · 행동 계수 × 강인성 파괴치 × (1 + 아머 파괴 효율), 적 쪽 배율·레벨 차 미반영")) : "",
    el("div", { class: "breakdown" },
      bars("캐릭터별", group(who, valOf, list), total, fmt),
      bars("행동별", group((r) => `${who(r)} · ${r.over ? "초월 피해" : actName(r.v.skill, r.st.param)}`, valOf, list), total, fmt),
      E.brkTotal > 0 ? bars("강인도 피해 (행동별)", group((r) => `${who(r)} · ${actName(r.v.skill, r.st.param)}`, (r) => r.brk ?? 0,
        E.all.filter((r) => r.brk > 0)), E.brkTotal, int) : ""),
  );
}

// ---------- 캐릭터 스탯 창 ----------
// 카드의 "스탯" 버튼 → 창: 별의 은총·조율·영자(성급)·장비 고르기 + 최종 스탯과 출처
// 레벨 상한 개방(hero_rank 突破)의 스탯 칸은 게임 화면 값에 안 들어가 계산에서 뺐다(build.js). 이 게임에서 '돌파'라 부르는 건 조율(사용자 12-09)
function statButton(ch) {
  const { f } = statsOf(ch);
  return el("button", { class: "tag stat-btn", title: "캐릭터 세팅과 상세 스탯", onclick: () => openStats(ch) },
    "⚙ 세팅·스탯", f ? el("span", { class: "stat-btn-val" }, `공격력 ${int(f.atk)}`) : null, el("span", { class: "stat-btn-go" }, "›"));
}

function setBuild(ch, patch) {
  state.build[ch.id] = { ...(state.build[ch.id] ?? {}), ...patch };
  save();
  renderAll();
}

function numSelect(value, from, to, label, onPick, fmtOpt = (n) => n) {
  const opts = [];
  for (let n = from; n <= to; n++) opts.push(el("option", { value: n, selected: n === value ? "" : null }, fmtOpt(n)));
  return el("label", { class: "pick" }, el("span", {}, label),
    el("select", { disabled: to < from ? "" : null, onchange: (e) => onPick(Number(e.target.value)) }, opts));
}

const noData = (file) => el("div", { class: "no-data" }, `데이터 없음 (web/data/${file}) — 클라이언트 표를 찾으면 채웁니다.`);

function statContent(ch) {
  const b = state.build[ch.id] ?? {};
  const r = resolveBuild(ch.id, b, BD);
  const { cs, f } = statsPreview(ch); // 스탯 창은 미리보기(최대치 가정 켜면)
  const out = [];

  // 수치가 어디서 왔는지(다른 사람이 푼 클라이언트 표 등) 알린다
  const src = [BD.growth?.[ch.id]?.source, BD.gear?.source, BD.soul?.source].find(Boolean);
  if (src) out.push(el("div", { class: "no-data" }, `수치 출처: ${src}`));
  if (ch.adjusted) out.push(el("div", { class: "no-data warn" }, ch.adjusted));

  // 성장
  out.push(el("h4", {}, "성장"));
  if (!BD.growth?.[ch.id]) out.push(noData("growth.json"));
  else out.push(el("div", { class: "picks" },
    numSelect(r.talent, 0, r.max.talent, "별의 은총", (n) => setBuild(ch, { talent: n }), (n) => `${n}단계`),
    numSelect(r.grade, 0, r.max.grade, "조율", (n) => setBuild(ch, { grade: n }), (n) => `${n}단계`),
    favorMax() ? numSelect(favorLv(b), 0, favorMax(), "캐릭터 호감도",
      (n) => setBuild(ch, { favor: n }), (n) => (n ? `Lv.${n}` : "없음")) : ""));
  // 별의 은총 룬이 정하는 스킬 레벨(칸 0~3 = 일반 공격·액티브·궁극·패시브): Lv.1 + 룬 스킬 레벨업 합
  if (r.max.talent) {
    const SLOT_KO = ["일반 공격", "액티브 스킬", "궁극 스킬", "패시브 스킬"];
    const up = cs.skillUp ?? {};
    out.push(el("div", { class: "base-note" },
      `별의 은총 ${r.talent}단계(= 승급도 ${r.talent}의 룬 5개 + 승급까지) → 스킬 레벨 ${SLOT_KO.map((n, k) => `${n} Lv.${1 + (up[k] ?? 0)}`).join(" · ")}`));
  }
  // 단계별 룬(게임 별의 은총 화면처럼): 룬 이름(azprguide) · 스탯 · 올리는 스킬 레벨(talent_rune.runeSkill) · 승급 보너스
  const tal = BD.growth?.[ch.id]?.talent ?? [];
  if (tal.some((t) => t.runes?.length)) {
    const SK = ["일반 공격", "액티브 스킬", "궁극 스킬", "패시브 스킬"];
    const attrTxt = (a) => Object.entries(a ?? {}).map(([id, v]) => {
      const [k, x] = fromAttrId(Number(id), v);
      return `${statName(k)} +${isPct(k) ? pct(x) : int(x)}`;
    }).join(" · ");
    out.push(el("details", { class: "src runes" }, el("summary", {}, `단계별 룬 (${tal.length}단계, 지금 ${r.talent}단계까지)`),
      tal.map((t, i) => el("div", { class: `rune-stage${i < r.talent ? " on" : ""}` },
        el("b", {}, `승급도 ${i + 1}`),
        el("ul", {}, (t.runes ?? []).map((ru) => el("li", {},
          el("span", { class: "rune-name" }, ru.name ?? `룬 ${ru.id}`), " ",
          attrTxt(ru.attrs),
          ...Object.entries(ru.skillUp ?? {}).map(([k, v]) => el("span", { class: "rune-skill" }, ` ${SK[k] ?? k} Lv +${v}`)))),
          Object.keys(t.promo ?? {}).length ? el("li", { class: "rune-promo" }, `승급 보너스 ${attrTxt(t.promo)}`) : "")))));
  }

  // 영자
  out.push(el("h4", {}, "영자"));
  const souls = BD.soul?.items ?? [];
  if (!souls.length) out.push(noData("soul.json"));
  else {
    const cur = souls.find((x) => x.id === r.soul?.id);
    // 전용 → 직업 일치(게임 "캐릭터 직업 일치") → 모든 직업 → 다른 직업
    const mine = (x) => (x.char === ch.id ? 0 : x.role === ch.role ? 1 : !x.role ? 2 : 3);
    const list = [...souls].sort((x, y) => mine(x) - mine(y) || (y.rarity ?? 0) - (x.rarity ?? 0));
    out.push(el("div", { class: "picks" },
      itemButton("영자", "soul", cur, ch, () => openPicker({
        title: `영자 고르기 · ${ch.name}`, kind: "soul", list, curId: cur?.id, ch,
        onPick: (x) => setBuild(ch, { soul: x ? { id: x.id } : null }) })),
      cur ? numSelect(r.soul.lv ?? cur.maxLv, 1, cur.maxLv, "레벨", (n) => setBuild(ch, { soul: { ...r.soul, lv: n } }), (n) => `Lv.${n}`) : "",
      cur?.skill ? numSelect(soulStar(cur, r.soul.star), 0, soulStarMax(cur), "성급 강화", (n) => setBuild(ch, { soul: { ...r.soul, star: n } }),
        (n) => `${n}단계 · 스킬 Lv.${n + 1}`) : ""));
    if (cur) out.push(soulCard(cur, r.soul, ch));
  }

  // 장비
  out.push(el("h4", {}, "장비"));
  const items = BD.gear?.items ?? [];
  if (!items.length) out.push(noData("gear.json"));
  else {
    const slots = BD.gear.slots ?? ["weapon", "top", "bottom", "earring", "ring"];
    const curSet = gearSetOf(r.gear);
    out.push(el("div", { class: "set-bar" },
      el("button", { class: "ghost set-btn", onclick: () => openPicker({
        title: `세트로 한 번에 장착 · ${ch.name}`, kind: "set", ch, curId: curSet,
        list: [...(BD.gear.sets ?? [])].filter((x) => x.bonus?.length).sort((a, b) => (b.rarity ?? 0) - (a.rarity ?? 0)),
        emptyLabel: "방어구 모두 빼기", emptyNote: "상의·하의·귀걸이·반지 해제(무기는 그대로)",
        onPick: (x) => setBuild(ch, { gear: equipSet(ch, r.gear, x?.id ?? null) }) }) }, "세트로 한 번에 장착"),
      el("span", { class: "faint" }, "부위마다 가장 높은 등급, 같은 등급이면 이 캐릭터 속성 피해가 붙은 것")));
    out.push(el("div", { class: "gear" }, slots.map((slot) => {
      const pick = r.gear[slot];
      const cur = items.find((x) => x.id === pick?.id);
      const setGear = (v) => setBuild(ch, { gear: { ...r.gear, [slot]: v } });
      const stars = Math.max(0, ...(cur?.unique ?? []).map((u) => u.star));
      const slotName = BD.gear.slotName?.[slot] ?? slot;
      const list = items.filter((x) => x.slot === slot).sort((x, y) => (y.rarity ?? 0) - (x.rarity ?? 0) || x.id - y.id);
      return el("div", { class: "picks" },
        itemButton(slotName, "gear", cur, ch, () => openPicker({
          title: `${slotName} 고르기 · ${ch.name}`, kind: "gear", list, curId: cur?.id, ch,
          onPick: (x) => setGear(x ? { id: x.id } : null) })),
        cur ? numSelect(Math.min(pick.lv ?? cur.maxLv, cur.maxLv), 0, cur.maxLv, "강화", (n) => setGear({ ...pick, lv: n }), (n) => `+${n}`) : "",
        cur ? numSelect(gearQ(pick), 1, 5, "주요 속성 보너스", (n) => setGear({ ...pick, q: n }), gearQLabel) : "",
        cur && stars ? numSelect(Math.min(pick.star ?? stars, stars), 0, stars, "별", (n) => setGear({ ...pick, star: n }), (n) => `${n}성`) : "");
    })));
  }

  // 키보: 키보 성장(호감도·원천맥) + 장착 캐릭터에게 주는 것(build.js kiboToCarrier). 캐릭터 성장과 따로(사용자 12-09)
  if (state.kibo[ch.id]) out.push(el("h4", {}, "키보"), el("div", { class: "picks" },
    kiboBondMax() ? numSelect(kiboBondLv(b), 0, kiboBondMax(), "키보 호감도",
      (n) => setBuild(ch, { kiboBond: n }), (n) => (n ? `Lv.${n}` : "없음")) : "",
    BD.kiboFx ? numSelect(kiboSS(b), 1, KIBO_SS_MAX, "키보 원천맥",
      (n) => setBuild(ch, { kiboSS: n }), (n) => (n === KIBO_SS_MAX ? `${n}단계(완료, 키보 Lv.80 이상) · 특기 Lv.5` : `${n}단계 · 특기 Lv.${n}`)) : ""));
  if (cs.kibo) out.push(el("h4", {}, "키보가 주는 것"), kiboCard(cs.kibo, ch));

  // 최종 스탯
  out.push(el("h4", {}, "최종 스탯"));
  if (!f) out.push(el("div", { class: "no-data" }, "기본 스탯 데이터가 없어 계산하지 못합니다. 피해는 공격력 대비 배율(%)로 봅니다."));
  else {
    // 게임 캐릭터 → 속성 보너스 화면과 같은 묶음·순서(사용자 스크린샷 12-09).
    // HP·공격력·방어: 흰 숫자 = 1단계 기본 풀(cs.base), 초록 = 나머지(퍼센트·장비·키보 등)
    const v = (k) => cs.stats[k] ?? 0;
    const split = (k, total) => {
      const base = cs.base?.[k] ?? total;
      const add = Math.round(total) - Math.round(base);
      return add ? [int(base), el("span", { class: "stat-add" }, ` + ${int(add)}`)] : int(total);
    };
    const EL_GAME = ["无", "火", "风", "地", "木", "冰", "水", "雷", "光", "暗"];
    const groups = [
      ["기본 속성", [["HP", split("hp", f.hp)], ["공격력", split("atk", f.atk)], ["방어", split("def", f.def)],
        ["치명타율", pct(f.crit)], ["치명타 피해", pct(f.critDmg)]]],
      ["업그레이드 속성", [["초월 치명타율", pct(f.overCrit)], ["초월 강도", int(f.over)], ["강인성 파괴치", int(v("brk"))],
        ["에너지 회복 증폭", pct(v("energy"))], ["쿨타임 감소", pct(v("cdr"))]]],
      ["원소 속성", EL_GAME.map((e) => [statName(`amp:${e}`), pct(f.amp[e] ?? 0)])],
    ];
    // 게임 화면에 없는 값(피해 증가 등)은 따로
    const shown = new Set(["atk", "atkPct", "def", "defPct", "hp", "hpPct", "over", "overPct", "crit", "critDmg",
      "overCrit", "brk", "energy", "cdr"]);
    const etc = Object.entries(cs.stats).filter(([k]) => !shown.has(k) && !/^(amp|eldmg):/.test(k))
      .map(([k, x]) => [statName(k), isPct(k) ? pct(x) : int(x)]);
    if (!etc.some(([a]) => a === "피해 증가")) etc.unshift(["피해 증가", pct(f.dmg)]);
    groups.push(["그 밖에 (게임 화면에 없음)", etc]);
    out.push(el("table", { class: "stat-table" }, groups.map(([g, rows]) => [
      el("tr", { class: "stat-group" }, el("th", { colspan: 2 }, g)),
      ...rows.map(([a, x]) => el("tr", {}, el("th", {}, a), el("td", {}, x)))]).flat()));
    // 계산 공식: 접어 두고 줄마다 하나씩
    const F = [
      ["공격력", "(기본 + 상한 개방 + 별의 은총 + 영자 + 조율) × (1 + 공격력%) + 장비·키보 정수"],
      ["일반 피해", "공격력 × 스킬 배율 × 속성 피해 × 피해 증가 × 초월 강도(÷4000) × 치명"],
      ["초월 피해", "공격력 × 40% × 쓴 각인 수 × 속성 피해 × 피해 증가 × 초월 강도(÷100) × 초월 치명"],
      ["아머 파괴", "둘 다 ×1.5 · 「맹렬한 추격」은 일반 피해만"],
      ["안 넣은 것", "적 방어·저항·레벨 차"],
    ];
    out.push(el("details", { class: "src formula" }, el("summary", {}, "계산 공식"),
      el("table", { class: "formula-table" }, F.map(([a, x]) => el("tr", {}, el("th", {}, a), el("td", {}, x)))),
      el("div", { class: "faint-note" }, "치명 = 1 + 치명타율 × (치명타 피해 − 1), 초월 치명 = 1 + 초월 치명타율. 출처: 『蓝原数据机制导论』 v2.11 · 아카라이브 공략 글(같은 식). 게임과 다르면 알려 주세요.")));
    // 출처
    const by = new Map();
    for (const l of cs.lines) by.set(l.from, [...(by.get(l.from) ?? []), l]);
    out.push(el("details", { class: "src" }, el("summary", {}, `어디서 왔나 (${by.size}곳)`),
      [...by].map(([from, ls]) => el("div", { class: "src-row" }, el("b", {}, from), " ",
        ls.map((l) => `${statName(l.stat)} +${isPct(l.stat) ? pct(l.v) : int(l.v)}`).join(", ")))));
  }
  // 조건부 효과: "전부 반영"을 누르면 조건이 다 맞고 중첩도 꽉 찼다고 보고 넣는다(build.js fxParse, 사용자 12-09)
  if (cs.fx.length || cs.notes.length) {
    const on = !!b.allFx;
    const n = cs.fx.filter((g) => g.got.length).length;
    const fmtGot = (g) => g.got.map((x) => `${statName(x.stat)} +${isPct(x.stat) ? pct(x.v) : int(x.v)}${x.stacks > 1 ? ` (${x.stacks}중첩)` : ""}`).join(", ");
    out.push(el("div", { class: "fx-head" },
      el("h4", {}, on ? "조건부 효과 — 최대치 가정 미리보기 중" : "조건부 효과"),
      n ? el("button", { class: `fx-btn${on ? " on" : ""}`, onclick: () => setBuild(ch, { allFx: !on }) }, on ? "미리보기 끄기" : `최대치 가정 미리보기 (${n}개)`) : ""));
    out.push(el("div", { class: "faint-note" }, on
      ? "미리보기: 조건이 다 맞고 중첩도 꽉 찼을 때의 최종 스탯을 위 표에 보여 줍니다. 흐름표 피해 계산에는 영향이 없습니다(흐름표는 행동마다 실제로 켜진 효과만)."
      : "흐름표에서는 이 효과들이 조건에 맞는 행동 때 켜집니다(노드 칩). 버튼을 누르면 꽉 찼을 때의 스탯을 위 표에 미리 보여 줍니다(계산에는 영향 없음)."));
    out.push(el("ul", { class: "notes" },
      cs.notes.map((t) => el("li", {}, t)),
      cs.fx.map((g) => el("li", { class: g.got.length ? (on ? "fx-on" : "") : "fx-none" }, el("b", {}, g.from), ": ", g.text,
        el("span", { class: "fx-got" }, g.got.length ? ` → ${fmtGot(g)}` : " → 숫자로 못 읽음")))));
  }
  return out;
}

// 장비 세트: 이름(검색용), 방어구 4칸이 모두 같은 세트면 그 세트, 세트 한 번에 장착
const gearSetName = (it) => BD.gear?.sets?.find((x) => x.id === it?.set)?.name ?? "";
function gearSetOf(gear) {
  const ids = ["top", "bottom", "earring", "ring"].map((k) => BD.gear.items.find((x) => x.id === gear[k]?.id)?.set);
  return ids[0] && ids.every((x) => x === ids[0]) ? ids[0] : null;
}
// 세트 장착: 무기는 그대로, 방어구 칸마다 그 세트에서 등급이 가장 높은 것.
// 같은 등급이면 캐릭터 속성 피해(amp)가 붙은 것. 이미 그 세트를 낀 칸은 그대로(강화·별 유지)
function equipSet(ch, gear0, setId) {
  const gear = { ...gear0 }, els = elements(ch.element);
  const fit = (x) => ([x.main ?? []].flat().some((m) => els.some((e) => m.stat === `amp:${e}` || m.stat === `eldmg:${e}`)) ? 1 : 0);
  for (const slot of ["top", "bottom", "earring", "ring"]) {
    if (!setId) { gear[slot] = null; continue; }
    const cur = BD.gear.items.find((x) => x.id === gear[slot]?.id);
    if (cur?.set === setId) continue;
    const best = BD.gear.items.filter((x) => x.slot === slot && x.set === setId)
      .sort((a, b) => (b.rarity ?? 0) - (a.rarity ?? 0) || fit(b) - fit(a) || a.id - b.id)[0];
    if (best) gear[slot] = { id: best.id };
  }
  return gear;
}

// 키보 상세 스탯: 게임 키보 화면의 6개 값(HP·공격력·방어·치명타율·초월 강도·강인성 파괴치)을 넣으면 그 값을 쓴다.
// 비우면 추정값(회색 글씨). 특기 버프("키보 공격력 100당 +x%")와 키보 피해 계산에 쓰인다
const KIBO_STAT_FIELDS = [["hp", "HP", false], ["atk", "공격력", false], ["def", "방어", false],
  ["crit", "치명타율", true], ["over", "초월 강도", false], ["brk", "강인성 파괴치", false]];
function kiboStatInputs(k, ch) {
  const ks = k.ks, ov = state.build[ch.id]?.kiboStats ?? {};
  const set = (key, isPct, raw) => {
    const n = Number(String(raw).replace(/[,%\s]/g, ""));
    const next = { ...ov };
    if (String(raw).trim() === "" || !Number.isFinite(n)) delete next[key];
    else next[key] = isPct ? n / 100 : n;
    setBuild(ch, { kiboStats: next });
  };
  const fmt = (x, isPct) => (isPct ? `${Math.round(x * 1000) / 10}%` : int(x));
  const b = state.build[ch.id] ?? {};
  // 잠재력 등급(게임 육각형의 글자): D=3·C=4·B=5·A=6·S=7단계. 1·2·8·9단계는 글자를 몰라 숫자로
  const potSel = (key, isPct) => el("select", { class: "pot", title: "잠재력 등급(게임 육각형 글자)",
    onchange: (e) => setBuild(ch, { kiboPot: { ...(b.kiboPot ?? {}), [key]: Number(e.target.value) } }) },
    KIBO_POT_GRADE.map((g, i) => el("option", { value: i + 1, selected: kiboPotLv(b, key) === i + 1 ? "" : null },
      `${g}${/\d/.test(g) ? "단계" : ""} ${isPct ? `+${Math.round(KIBO_POT_CRIT[i] * 1000) / 10}%` : `${Math.round(KIBO_POT[i] * 100)}%`}`)));
  const lvOpts = Array.from({ length: KIBO_LV_MAX }, (_, i) => el("option", { value: i + 1, selected: kiboLv(b) === i + 1 ? "" : null }, `Lv.${i + 1}`));
  return el("div", { class: "kibo-stats" },
    el("div", { class: "dna-head" }, el("b", {}, `${k.name} 상세 스탯`), kiboShotButton(ch),
      el("label", { class: "pick" }, el("span", {}, "키보 레벨"),
        el("select", { onchange: (e) => setBuild(ch, { kiboLv: Number(e.target.value) }) }, lvOpts))),
    // 게임 키보 화면은 HP·공격력·방어만 흰 숫자 + 초록 숫자로 나누고, 나머지는 합계 하나만 보여 준다(optimizer 문서 1.3, 사용자 12-10 "헷갈림")
    el("div", { class: "kibo-stat-grid" }, KIBO_STAT_FIELDS.map(([key, label, isPct]) => {
      const split = ["hp", "atk", "def"].includes(key), wv = ks.white?.[key] ?? 0, tot = ks.est[key];
      return el("label", { class: ks.manual.includes(key) ? "on" : "" },
        el("span", { class: "kst-head" }, label, potSel(key, isPct)),
        el("input", { type: "text", inputmode: "decimal", value: Number.isFinite(ov[key]) ? fmt(ov[key], isPct).replace(/,/g, "") : "",
          placeholder: `추정 ${fmt(tot, isPct)}`,
          title: `칸에는 게임 화면의 합계(흰 + 초록)를 넣습니다. 비우면 추정 ${fmt(tot, isPct)}`,
          onchange: (e) => set(key, isPct, e.target.value) }),
        el("small", { class: "kst-white" }, split
          ? [el("span", { class: "kst-w", title: "흰 숫자 = 키보 레벨 × 잠재력(게임과 같음)" }, `흰 ${fmt(wv, isPct)}`), " + ",
            el("span", { class: "kst-g", title: `초록 숫자 = 원천맥 + 인자 + 호감도로 물려받는 ${ch.name} 스탯(추정)` }, `초록 ≈${fmt(Math.max(0, tot - wv), isPct)}`)]
          : el("span", { title: "게임에서도 흰·초록으로 안 나뉘고 합계만 나오는 값" },
            Math.abs(tot - wv) > 1e-9 ? `합계만 표시 · 기본 ${fmt(wv, isPct)} + 원천맥·인자 ${fmt(tot - wv, isPct)}` : "합계만 표시")));
    })),
    el("div", { class: "faint-note" }, ks.manual.length
      ? `게임 합계 ${ks.manual.length}개를 씁니다. 나머지는 추정(회색).`
      : `칸에는 게임 키보 "상세 능력치"의 합계(흰 + 초록)를 넣으면 그 값을 씁니다. 비우면 회색 추정값. 흰 숫자(레벨 × 잠재력)는 게임과 같고(사파호른으로 확인), 초록(원천맥 ${k.stage}단계 + 인자 + 호감도로 물려받는 ${ch.name} 스탯 ${pct(k.inherit)})은 추정입니다.`));
}

// 인자 등급(게임 색): 희귀 금색 · 우수 보라 · 일반 파랑 · 플래티넘 분홍 · 결함 회색. 선천 인자는 등급 없는 것도 있음
const DNA_GRADE = (d) => (d.kind === "special" ? "플래티넘" : d.kind === "bad" ? "결함" : d.grade ?? (d.kind === "innate" ? "선천" : "일반"));
const DNA_CLS = { "희귀": "g5", "우수": "g4", "일반": "g3", "플래티넘": "g6", "결함": "g1", "선천": "g5" };
// 국服(1.0.1)·일服(1.0.2) 클라이언트 표 모두 설명 문장이 빈 인자(80개). 등급 있는 것은 다른 등급에서 추정(d.est, build_kibo_dna.py)
const DNA_NO_TEXT = "설명 없음(게임 데이터에 문장이 없음)";
const DNA_EST_TIP = "게임 데이터에 이 등급 설명이 없어, 같은 인자 다른 등급 값으로 추정(일반 ×1.5 = 우수, ×2 = 희귀)";
// 인자 효과 한 줄: 키보 자신 스탯 · 캐릭터·아군·적 효과, 없으면 한국어 문장(text_ko: 에너지·치료 등) → 원문(중국어) → "설명 없음"
function dnaFx(d, ks, ch) {
  const self = (d.self ?? []).map((x) => `키보 ${statName(x.stat)} ${x.v >= 0 ? "+" : ""}${isPct(x.stat) ? pct(x.v) : int(x.v)}${x.cond ? "(조건부)" : ""}`);
  const bufs = (d.buffs ?? []).map((bf) => kiboBuffText(bf, ks) + (ch && !kiboBuffHits(bf, ch) ? " (안 걸림)" : ""));
  // d.attr: 설명문이 빈 인자를 클라이언트 능력치 값으로 채운 것(build_kibo_dna.py) — 문장 전체(뜻 모르는 조건부 효과 안내 포함)
  const s = (d.attr && d.text_ko) || [...self, ...bufs].join(" · ") || d.text_ko || d.text || DNA_NO_TEXT;
  return d.est && s !== DNA_NO_TEXT ? `${s} (추정)` : s;
}
// 인자 고르기 창: 등급 칩(희귀·우수·일반·결함) + 검색 + 줄마다 이름·등급·효과
function openDnaPicker({ title, ids, cur, ks, ch, onPick }) {
  $("#pick-dlg")?.remove();
  const D = BD.kiboDna;
  const list = ids.map((id) => ({ id, ...D.dna[id] }));
  const grades = ["희귀", "우수", "일반", "플래티넘", "선천", "결함"].filter((g) => list.some((d) => DNA_GRADE(d) === g));
  let q = "", gf = null;
  const body = el("div", { class: "pick-list" });
  const dlg = el("dialog", { id: "pick-dlg", class: "stat-dlg pick-dlg", onclose: () => dlg.remove(), onclick: (e) => { if (e.target === dlg) dlg.close(); } });
  const choose = (id) => { dlg.close(); onPick(id); };
  const row = (d) => el("button", { class: `pick-row dna-row${(d?.id ?? null) === (cur || null) ? " on" : ""}`, onclick: () => choose(d?.id ?? null) },
    el("span", { class: `dna-badge ${d ? DNA_CLS[DNA_GRADE(d)] : ""}` }, d ? DNA_GRADE(d) : "—"),
    el("span", { class: "item-txt" }, el("b", {}, d ? (d.ko ?? d.zh).split("·")[0] : "없음"),
      el("small", {}, d ? dnaFx(d, ks, ch) : "이 칸 비우기")));
  const draw = () => {
    const shown = list.filter((d) => (!gf || DNA_GRADE(d) === gf) && (!q || `${d.ko} ${d.zh} ${d.text} ${dnaFx(d, ks, ch)}`.includes(q)));
    body.replaceChildren(row(null), ...shown.map(row), shown.length ? "" : el("div", { class: "no-data" }, "맞는 것이 없습니다."));
  };
  const chips = grades.length > 1 ? el("div", { class: "pick-filter" }, [null, ...grades].map((g) => el("button", {
    class: `chip${g === gf ? " on" : ""} ${g ? DNA_CLS[g] : ""}`,
    onclick: (ev) => { gf = g; ev.target.parentNode.querySelectorAll(".chip").forEach((c) => c.classList.toggle("on", c === ev.target)); draw(); } }, g ?? "전체"))) : "";
  dlg.append(
    el("div", { class: "dlg-head" }, el("h3", {}, title), el("button", { class: "ghost", onclick: () => dlg.close() }, "닫기")),
    el("div", { class: "pick-top" }, el("input", { type: "search", placeholder: "이름·효과 검색 (예: 치명타, 바람)", oninput: (e) => { q = e.target.value.trim(); draw(); } }), chips),
    body);
  draw();
  document.body.append(dlg);
  dlg.showModal();
  body.querySelector(".pick-row.on")?.scrollIntoView({ block: "center" });
}

// 인자 고르기: 선천 1(종족 목록) + 인자 최대 7칸 + 플래티넘 1(반짝 키보만, 종족 목록에서 하나 — 인자 한 칸을 대신함)
function kiboDnaPicks(k, ch) {
  const D = BD.kiboDna;
  if (!D) return "";
  const sel = state.build[ch.id]?.kiboDna ?? {};
  const sp = D.species?.[k.id] ?? { innate: [], special: [] };
  const save = (patch) => setBuild(ch, { kiboDna: { ...sel, ...patch } });
  // 일반 인자 목록: 등급 높은 것부터, 같은 등급은 가나다순. 이름이 같은 결함 인자(무모·충동 2개씩)는 하나만
  const seen = new Set();
  const pool = Object.entries(D.dna).filter(([, d]) => d.kind === "normal" || d.kind === "bad")
    .sort((a, b) => b[1].rarity - a[1].rarity || (a[1].ko ?? "").localeCompare(b[1].ko ?? "", "ko"))
    .filter(([, d]) => !seen.has(d.ko) && seen.add(d.ko)).map(([id]) => id);
  const slots = Array.from({ length: kiboDnaSlots(sel) }, (_, i) => (sel.normal ?? [])[i] ?? "");
  const slotBtn = (label, id, open) => {
    const d = id ? D.dna[id] : null;
    return el("button", { class: `dna-slot ${d ? DNA_CLS[DNA_GRADE(d)] : "empty"}`, title: d ? dnaFx(d, k.ks, ch) : "눌러서 고르기", onclick: open },
      el("span", { class: "dna-slot-label" }, label), el("b", {}, d ? (d.ko ?? d.zh) : "없음"));
  };
  const pickFor = (title, ids, cur, apply) => () => openDnaPicker({ title: `${title} · ${k.name}`, ids, cur, ks: k.ks, ch, onPick: apply });
  return el("div", { class: "kibo-dna" },
    el("div", { class: "dna-head" }, el("b", {}, "인자"),
      el("label", { class: `shiny-toggle${sel.shiny ? " on" : ""}`, title: "반짝 태그가 붙은 키보만: 인자 한 칸이 플래티넘 인자(종족 목록에서 하나)로 바뀜" },
        el("input", { type: "checkbox", checked: sel.shiny ? "" : null, onchange: (e) => save({ shiny: e.target.checked }) }), " ✦ 반짝 키보")),
    el("div", { class: "dna-grid" },
      slotBtn("선천", sel.innate, pickFor("선천 인자", sp.innate, sel.innate, (id) => save({ innate: id }))),
      ...slots.map((cur, i) => slotBtn(`인자 ${i + 1}`, cur, pickFor(`인자 ${i + 1}`, pool, cur, (id) => {
        const n = [...slots]; n[i] = id ?? ""; save({ normal: n.filter(Boolean) });
      }))),
      sel.shiny ? slotBtn("✦ 플래티넘", sel.special, pickFor("플래티넘 인자", sp.special, sel.special, (id) => save({ special: id }))) : ""),
    (k.dna ?? []).length ? el("ul", { class: "kibo-list" }, k.dna.map((d) => el("li", { title: (d.text || DNA_NO_TEXT) + (d.est ? `

${DNA_EST_TIP}` : "") },
      el("span", { class: `dna-badge ${DNA_CLS[DNA_GRADE(d)]}` }, DNA_GRADE(d)), " ", el("b", {}, (d.ko ?? d.zh).split("·")[0]), " ", dnaFx(d, k.ks, ch)))) : "",
    el("div", { class: "faint-note" }, "선천 1 + 인자 최대 7칸(반짝 키보는 그중 한 칸이 플래티넘). 선천·플래티넘 목록은 이 키보 종족 것만. 게임 값을 넣었으면 키보 스탯(6개)엔 인자를 다시 더하지 않습니다."));
}

// ---------- 키보 스샷으로 채우기(web/shot.js) ----------
// 게임 「키보 먹이 주기」 화면 캡처를 붙여넣으면 키보·레벨·상세 스탯 6개·잠재력 등급·인자를 읽어 미리보기 → 「적용」
const SHOT_STATS = [["hp", "HP", false], ["atk", "공격력", false], ["def", "방어", false], ["crit", "치명타율", true], ["over", "초월 강도", false], ["brk", "강인성 파괴치", false]];
const SHOT_SLOT_KO = { innate: "선천", special: "✦ 플래티넘", normal: "인자" };
function kiboShotButton(ch) {
  return el("button", { class: "ghost shot-btn", title: "게임 「키보 먹이 주기」·「키보 오두막」·「편성」 화면 스샷을 붙여넣어 키보·레벨·스탯·인자 채우기", onclick: () => openKiboShot(ch) }, "📷 스샷으로 채우기");
}
function openKiboShot(ch) {
  $("#shot-dlg")?.remove();
  const dlg = el("dialog", { id: "shot-dlg", class: "stat-dlg shot-dlg", style: `--el:${elColor(ch)}`,
    onclose: () => { document.removeEventListener("paste", onPaste); dlg.remove(); },
    onclick: (e) => { if (e.target === dlg) dlg.close(); } });
  const body = el("div", { class: "dlg-body" });
  const status = el("div", { class: "faint-note shot-status" });
  const file = el("input", { type: "file", accept: "image/*", style: "display:none", onchange: (e) => e.target.files[0] && run(e.target.files[0]) });
  const drop = el("div", { class: "shot-drop", tabindex: "0", onclick: () => file.click(),
    ondragover: (e) => { e.preventDefault(); drop.classList.add("over"); }, ondragleave: () => drop.classList.remove("over"),
    ondrop: (e) => { e.preventDefault(); drop.classList.remove("over"); const f = [...e.dataTransfer.files].find((x) => x.type.startsWith("image/")); if (f) run(f); } },
    el("b", {}, "여기에 Ctrl+V로 붙여넣기"), el("small", {}, "또는 이미지 파일을 끌어다 놓기 · 눌러서 고르기"));
  function onPaste(e) {
    const f = [...(e.clipboardData?.files ?? [])].find((x) => x.type.startsWith("image/"));
    if (f) { e.preventDefault(); run(f); }
  }
  document.addEventListener("paste", onPaste);
  body.append(
    el("div", { class: "faint-note" }, "게임 「키보 먹이 주기」·「키보 오두막」(키보 하나 고른 상태)·「편성」(키보 정보 창 연 상태) 화면을 통째로 찍어 넣습니다(Win+Shift+S 전체 화면 캡처 또는 PrintScreen). 인자는 화면에 보이는 칸만 읽습니다. 호감도·원천맥(특기 Lv)은 오두막·편성 화면에만, 레벨은 먹이 주기·오두막 화면에만 있습니다."),
    el("div", { class: "faint-note shot-warn" }, "⚠ 16:9 화면(1920×1080, 2560×1440 등) 기준입니다. 울트라와이드·16:10·창모드(제목줄 포함)는 위치를 짐작해 맞추므로 결과를 꼭 확인하세요."),
    drop, file, status);
  dlg.append(el("div", { class: "dlg-head" }, el("h3", {}, `키보 스샷으로 채우기 · ${ch.name}`), el("button", { class: "ghost", onclick: () => dlg.close() }, "닫기")), body);
  document.body.append(dlg);
  dlg.showModal();

  let busy = false;
  async function run(blob) {
    if (busy) return;
    busy = true;
    body.querySelector(".shot-result")?.remove();
    const url = URL.createObjectURL(blob);
    try {
      const img = new Image();
      img.src = url;
      await img.decode();
      const kibos = KIBOS.map((k) => ({ id: k.id, name: k.name_ko })).filter((k) => k.name);
      const dnas = Object.entries(BD.kiboDna?.dna ?? {}).map(([id, d]) => ({ id, name: d.ko ?? d.zh, slot: d.kind === "bad" ? "normal" : d.kind }));
      const r = await readKiboShot(img, { kibos, dnas, onStatus: (t) => { status.textContent = t; } });
      status.textContent = "";
      body.append(shotResult(ch, img, r, () => dlg.close()));
    } catch (e) {
      status.textContent = `읽지 못했습니다: ${e.message ?? e}`;
    } finally {
      URL.revokeObjectURL(url);
      busy = false;
    }
  }
}
// 읽은 결과 미리보기(고칠 수 있음) → 적용
function shotResult(ch, img, r, done) {
  const box = el("div", { class: "shot-result" });
  // 읽은 칸 표시한 축소 그림
  const cv = document.createElement("canvas");
  const sc = Math.min(1, 560 / img.naturalWidth);
  cv.width = Math.round(img.naturalWidth * sc); cv.height = Math.round(img.naturalHeight * sc);
  const g = cv.getContext("2d");
  g.drawImage(img, 0, 0, cv.width, cv.height);
  g.strokeStyle = "#22c55e"; g.lineWidth = 1.5;
  for (const [x0, y0, x1, y1] of r.boxes) g.strokeRect(x0 * sc, y0 * sc, (x1 - x0) * sc, (y1 - y0) * sc);
  cv.className = "shot-preview";
  // 키보
  // 키보: 읽은 이름과 비슷한 것 위에, 그 아래 전체 목록(게임에서 키보 이름을 바꿨으면 여기서 고름)
  const near = r.name.ranked.filter((c) => c.score >= 0.3);
  const nearIds = new Set(near.map((c) => c.id));
  const kSel = el("select", {}, near.map((c, i) => el("option", { value: c.id, selected: i === 0 ? "" : null }, `${c.name}${i === 0 ? "" : ` (비슷 ${Math.round(c.score * 100)}%)`}`)),
    el("option", { value: "" }, "(키보는 그대로 두기)"),
    el("optgroup", { label: "전체 키보" }, KIBOS.filter((k) => k.name_ko && !nearIds.has(k.id)).sort((a, b) => a.name_ko.localeCompare(b.name_ko, "ko"))
      .map((k) => el("option", { value: k.id }, k.name_ko))));
  if (!r.name.ranked.length || r.name.ranked[0].score < 0.5) kSel.value = "";
  const hasSpecial = r.dna.some((d) => d.ranked[0]?.slot === "special");
  const shiny = el("input", { type: "checkbox", checked: r.name.shiny || hasSpecial ? "" : null });
  const lv = el("input", { type: "number", min: 1, max: KIBO_LV_MAX, value: r.lv ?? "", placeholder: "그대로", class: "shot-num" });
  const bondMax = kiboBondMax() || 10;
  const bond = el("input", { type: "number", min: 0, max: bondMax, value: r.bond ?? "", placeholder: "그대로", class: "shot-num" });
  // 특기 Lv = 원천맥 단계(1~5). Lv.5는 5단계·6단계(완료) 둘 다라 지금 6단계면 그대로
  const curSS = state.build[ch.id]?.kiboSS;
  const ss = el("input", { type: "number", min: 1, max: KIBO_SS_MAX, value: r.sp == null ? "" : r.sp === 5 && curSS === KIBO_SS_MAX ? KIBO_SS_MAX : r.sp, placeholder: "그대로", class: "shot-num" });
  const statRows = SHOT_STATS.map(([key, label, isP]) => {
    const s = r.stats[key] ?? {};
    const val = el("input", { type: "text", class: "shot-num", value: s.value == null ? "" : isP ? String(Math.round(s.value * 1000) / 10) : String(s.value) });
    const gSel = el("select", {}, el("option", { value: "" }, "그대로"),
      Object.entries(GRADE_LV).map(([gName, n]) => el("option", { value: n, selected: s.grade === gName ? "" : null }, gName)));
    return { key, isP, val, gSel, row: el("tr", { class: s.value == null ? "bad" : "" }, el("td", {}, label), el("td", {}, gSel), el("td", {}, val, isP ? "%" : ""), el("td", { class: "faint" }, s.raw ?? "")) };
  });
  const dnaRows = r.dna.map((d) => {
    const sel = el("select", {}, d.ranked.filter((c) => c.score >= 0.4).map((c, i) => el("option", { value: c.id, selected: i === 0 ? "" : null },
      `${SHOT_SLOT_KO[c.slot]} · ${c.name}${i === 0 ? "" : ` (${Math.round(c.score * 100)}%)`}`)), el("option", { value: "" }, "(빼기)"));
    return { d, sel, row: el("tr", {}, el("td", { colspan: 3 }, sel), el("td", { class: "faint" }, d.text)) };
  });
  const apply = () => {
    const kid = kSel.value ? Number(kSel.value) : null;
    if (kid && state.kibo[ch.id] !== kid) setKibo(ch, kid);
    const b = state.build[ch.id] ?? {};
    const kiboStats = {}, kiboPot = { ...(b.kiboPot ?? {}) };
    for (const s of statRows) {
      const n = Number(s.val.value.replace(/[,%\s]/g, ""));
      if (s.val.value.trim() !== "" && Number.isFinite(n)) kiboStats[s.key] = s.isP ? n / 100 : n;
      if (s.gSel.value) kiboPot[s.key] = Number(s.gSel.value);
    }
    const kiboDna = { shiny: shiny.checked, normal: [] };
    for (const { sel } of dnaRows) {
      const id = sel.value;
      const d = id && BD.kiboDna?.dna?.[id];
      if (!d) continue;
      if (d.kind === "innate") kiboDna.innate = id;
      else if (d.kind === "special") kiboDna.special = id;
      else kiboDna.normal.push(id);
    }
    const patch = { kiboStats, kiboPot, kiboDna };
    const n = Number(lv.value);
    if (n >= 1 && n <= KIBO_LV_MAX) patch.kiboLv = n;
    const bn = bond.value.trim() === "" ? NaN : Number(bond.value);
    if (bn >= 0 && bn <= bondMax) patch.kiboBond = bn;
    const sn = ss.value.trim() === "" ? NaN : Number(ss.value);
    if (Number.isInteger(sn) && sn >= 1 && sn <= KIBO_SS_MAX) patch.kiboSS = sn;
    setBuild(ch, patch);
    done();
  };
  box.append(
    el("div", { class: "shot-head" }, el("b", {}, "읽은 값"), el("small", { class: "faint" }, ` ${r.screen} 화면 · 배치 ${r.layout}${r.aspectOk ? "" : " — 16:9가 아니라 위치를 짐작함, 값 확인 필요"}`)),
    cv,
    el("div", { class: "shot-grid" },
      el("label", { class: "pick" }, el("span", {}, `키보 (읽은 글자: ${r.name.text || "없음"})`), kSel),
      el("label", { class: "pick" }, el("span", {}, "키보 레벨"), lv),
      el("label", { class: "pick", title: "오두막 화면 키보 그림 오른쪽 아래 클로버 숫자. 먹이 주기 화면엔 없어 비워 두면 그대로" }, el("span", {}, "키보 호감도"), bond),
      el("label", { class: "pick", title: "오두막 화면 특기(키보 특수 스킬) Lv = 원천맥 단계. 특기 Lv.5는 5단계와 6단계(완료)가 같아 보이니 완료면 6으로. 먹이 주기 화면엔 없어 비워 두면 그대로" }, el("span", {}, "원천맥(특기 Lv)"), ss),
      el("label", { class: "pick" }, shiny, el("span", {}, " ✦ 반짝 키보"))),
    el("table", { class: "shot-table" }, el("tbody", {}, statRows.map((s) => s.row))),
    dnaRows.length ? el("table", { class: "shot-table" }, el("tbody", {}, dnaRows.map((x) => x.row))) : el("div", { class: "faint-note" }, "인자를 읽지 못했습니다."),
    el("div", { class: "faint-note" }, "회색 글자는 화면에서 읽은 그대로입니다. 틀린 칸은 고친 뒤 적용하세요. 적용하면 이 키보의 상세 스탯·잠재력 등급·인자를 덮어씁니다."),
    el("div", { class: "shot-actions" }, el("button", { class: "primary", onclick: apply }, "적용"), el("button", { class: "ghost", onclick: done }, "취소")));
  return box;
}

// 키보 카드: 키보 스탯(추정) → 특성 → 특기(버프·각인). 이 캐릭터에게 안 걸리는 버프(속성 조건)는 흐리게
function kiboCard(k, ch) {
  const ks = k.ks;
  const line = (bf) => el("li", { class: kiboBuffHits(bf, ch) ? "" : "off" }, kiboBuffText(bf, ks),
    kiboBuffHits(bf, ch) ? "" : el("span", { class: "soul-off" }, ` — ${ch.name}에게는 안 걸림`));
  const EL = (e) => ELEMENT[e] ?? e;
  const sp = k.special;
  return el("div", { class: "kibo-card" },
    ks ? kiboStatInputs(k, ch) : "",
    kiboDnaPicks(k, ch),
    k.traits.length ? el("div", {}, el("b", {}, "특성"), el("ul", { class: "kibo-list" },
      k.traits.map((t) => [el("li", { class: "faint" }, `「${t.name}」`), ...t.buffs.map(line)]).flat())) : "",
    sp ? el("div", {}, el("b", {}, `특기 「${sp.name}」 Lv.${sp.lv}`), el("ul", { class: "kibo-list" },
      sp.buffs.map(line),
      sp.gain.map((g) => el("li", { class: "mark-line" }, `아군 전체 ${EL(g.el)} 각인 +${g.n}`)),
      sp.use.map((u) => el("li", { class: "mark-line" }, `${EL(u.el)} 각인 ${u.n}개 소모${u.over ? " → 키보가 초월 피해" : ""}`))),
      el("div", { class: "faint-note" }, "특기 버프·각인은 흐름표에서 특기를 쓰면 그다음 단계부터 들어갑니다(쓴 횟수만큼 중첩).")) : "",
    !k.traits.length && !sp ? el("div", { class: "faint-note" }, "이 키보는 장착 캐릭터에게 주는 특성·특기 효과가 없습니다(호감도 스탯만).") : "");
}

// 영자 카드: 게임 장비 교체 → 영자 화면처럼(사용자 스크린샷 12-09)
// 이름·성급 별 → Lv → 주 스탯(HP·공격력·방어·초월 강도 순) → 스킬(이름 Lv, 적용 직업, 문장) → 소개 문장
const SOUL_STAT_ORDER = ["hp", "atk", "def", "over", "brk"];
const SOUL_STAT_NAME = { hp: "HP", atk: "공격력", def: "방어", over: "초월 강도", brk: "강인성 파괴치" };
function soulCard(so, pick, ch) {
  const lv = Math.min(pick.lv ?? so.maxLv, so.maxLv);
  const star = soulStar(so, pick.star);
  const keys = Object.keys(so.main ?? {}).sort((a, b) => (SOUL_STAT_ORDER.indexOf(a) + 1 || 99) - (SOUL_STAT_ORDER.indexOf(b) + 1 || 99));
  const sk = so.skill;
  const off = sk && so.role && ch.role && so.role !== ch.role;
  // 문장 속 {0}·{1}은 파란 글씨 값으로
  const text = sk ? (sk.text ?? sk.text_zh ?? "").split(/(\{\d\})/).map((p) => {
    const m = /^\{(\d)\}$/.exec(p);
    return m ? el("b", { class: "soul-val" }, sk.v[star]?.[m[1]] ?? "?") : p;
  }) : [];
  return el("div", { class: "soul-card" },
    el("div", { class: "soul-head" },
      el("span", { class: "soul-stars", title: `성급 강화 ${star}단계` },
        Array.from({ length: soulStarMax(so) }, (_, i) => el("span", { class: i < star ? "on" : "" }, "★")))),
    el("div", { class: "soul-lv" }, el("span", {}, "Lv."), el("b", {}, lv), el("span", { class: "faint" }, `/${so.maxLv}`)),
    el("div", { class: "soul-stats" }, keys.map((k) => el("div", { class: "soul-stat" },
      el("span", {}, SOUL_STAT_NAME[k] ?? statName(k)),
      el("b", {}, isPct(k) ? pct(so.main[k][lv - 1]) : int(so.main[k][lv - 1]))))),
    sk ? el("div", { class: `soul-skill${off ? " off" : ""}` },
      el("div", { class: "soul-skill-head" }, el("b", {}, sk.name && sk.name !== so.name ? sk.name : "영자 스킬"), el("span", { class: "soul-skill-lv" }, `Lv.${star + 1}`)),
      el("div", { class: "soul-role" },
        so.role ? [img(`img/role/${so.role}.png`, "role-icon"), `다음 효과가 [${ROLE[so.role] ?? so.role}]에 적용됨`] : "다음 효과가 모든 직업에 적용됨",
        off ? el("span", { class: "soul-off" }, ` — ${ch.name}(${ROLE[ch.role] ?? ch.role})에게는 효과 없음`) : ""),
      el("div", { class: "soul-text" }, text),
      el("div", { class: "faint-note" }, sk.stat ? (off ? "직업이 달라 계산에서 뺌" : "조건 없는 효과라 최종 스탯에 넣음")
        : "조건이 붙은 효과라 최종 스탯에 안 넣음(아래 '계산에 안 넣은 효과')")) : "",
    so.flavor ? el("div", { class: "soul-flavor" }, so.flavor) : "");
}

// ---------- 고르기 창 (캐릭터·키보·영자·장비: 아이콘 + 이름 + 속성·태그·스탯) ----------
// 그림: web/img/hero|kibo|soul|gear/<id>.png (tools/build_item_img.py 등). 없으면 글자 한 자/빈 칸.
const ICON_DIR = { char: "hero", kibo: "kibo", soul: "soul", gear: "gear", set: "gear" };
// 세트 그림 = 그 세트 상의(없으면 아무 부위) 그림
// 세트 그림 = 가장 높은 등급(5성) 상의. 한 세트에 4성·5성이 섞여 있어 앞의 4성이 뽑히던 것(사용자 12-10)
const setIcon = (s) => {
  const xs = (BD.gear?.items?.filter((x) => x.set === s.id) ?? []).sort((a, b) => (b.rarity ?? 0) - (a.rarity ?? 0));
  return (xs.find((x) => x.slot === "top") ?? xs[0])?.id;
};
const itemName = (kind, it) => (kind === "kibo" ? kiboLabel(it) : it.name);
const itemIcon = (kind, it) => el("span", { class: `item-icon${kind === "char" ? " hero" : ""}`, style: kind === "char" && it ? `--el:${elColor(it)}` : "" },
  it && kind === "char" ? el("span", { class: "item-letter" }, it.name.slice(0, 1)) : "",
  // 키보 도감 그림(fetch_kibo_icons.py)이 없으면 직접 그린 그림(art.js)
  it && kind === "kibo" ? svgBox(kiboArt(it.id, ELEMENT_COLOR[elements(it.element)[0]] ?? "#9ca3af"), "item-art") : "",
  it ? el("img", { src: `img/${ICON_DIR[kind]}/${kind === "set" ? setIcon(it) : it.id}.png`, alt: "", loading: "lazy",
    onerror: (e) => e.target.remove(), onload: kind === "kibo" ? dropArt : null }) : "");

// 한 줄 요약: 장비·영자 = 최대 단계 주 스탯, 캐릭터 = Lv.100 기본 스탯, 키보 = 종족 특성
function itemStats(kind, it) {
  const fmt = (stat, v) => `${statName(stat)} ${isPct(stat) ? pct(v) : int(v)}`;
  if (kind === "gear") return [it.main ?? []].flat().map((m) => fmt(m.stat, m.v.at(-1)));
  if (kind === "soul") return Object.entries(it.main ?? {}).map(([k, vs]) => fmt(k, vs.at(-1)));
  if (kind === "char") return []; // 캐릭터는 속성·직업만(사용자 12-09)
  if (kind === "set") return (it.bonus ?? []).map((b) => `${b.n}세트: ${b.text.replace(/\n/g, " ")}`);
  return (it.species_traits ?? []).map((t) => kTerm(t.name));
}

// 장비 주 스탯의 속성(amp:雷 / eldmg:雷) → 雷
const itemElement = (it) => [it.main ?? []].flat().map((m) => /^(amp|eldmg):(.)/.exec(m.stat)?.[2]).find(Boolean) ?? null;
// 속성 거르기용: 그 항목의 속성 목록
const itemElements = (kind, it) => (kind === "gear" ? [itemElement(it)].filter(Boolean)
  : kind === "char" || kind === "kibo" ? elements(it.element) : []);

function itemTags(kind, it, ch) {
  const tags = [];
  if (kind === "char") return [...elementTags(it), roleTag(it)]; // 별은 이름 아래 줄(openPicker)
  if (it.rarity) tags.push(el("span", { class: "rar" }, "★".repeat(it.rarity)));
  for (const e of itemElements(kind, it)) tags.push(el("span", { class: "el-tag", style: `--c:${ELEMENT_COLOR[e] ?? "#9ca3af"}` }, ELEMENT[e] ?? e));
  const mini = (t, cls = "") => tags.push(el("span", { class: `mini ${cls}` }, t));
  if (kind === "kibo") { if (it.stage) mini(KIBO_STAGE[it.stage] ?? it.stage); if (it.tag) mini(KIBO_TAG[it.tag] ?? it.tag); }
  if (kind === "gear" && it.weaponType) mini(it.weaponType);
  if (kind === "gear" && it.set) {
    const s = BD.gear?.sets?.find((x) => x.id === it.set);
    if (s) mini(`${s.name} 세트`);
  }
  if (kind === "soul" && it.char === ch?.id) mini("전용", "own");
  // 영자 스킬 적용 직업(게임 "캐릭터 직업 일치"): 맞으면 강조, 다르면 흐리게
  if (kind === "soul" && it.role) mini(`${ROLE[it.role] ?? it.role} 전용 스킬`, ch?.role === it.role ? "own" : "");
  return tags;
}

function itemButton(label, kind, cur, ch, onclick) {
  return el("div", { class: "pick wide" }, el("span", {}, label),
    el("button", { class: "item-btn", onclick },
      itemIcon(kind, cur),
      el("span", { class: "item-txt" },
        el("b", {}, cur ? itemName(kind, cur) : "없음"),
        cur ? el("small", {}, itemStats(kind, cur).join(" · ")) : el("small", {}, "눌러서 고르기"))));
}

// list: 고를 것들, curId: 지금 것, onPick(x | null), busy(x): 못 고르는 이유(예: 다른 칸에 있음)
// tag(x): 고를 수는 있지만 알려 줄 말(예: 다른 칸에 있음 → 자리 바꿈)
function openPicker({ title, kind, list, curId, ch, onPick, busy = () => null, tag = () => null, emptyLabel = "없음", emptyNote = "장착 해제" }) {
  $("#pick-dlg")?.remove();
  let q = "", elf = null;
  const els = [...new Set(list.flatMap((x) => itemElements(kind, x)))];
  const body = el("div", { class: "pick-list" });
  const dlg = el("dialog", { id: "pick-dlg", class: "stat-dlg pick-dlg", style: `--el:${ch ? elColor(ch) : "#9ca3af"}`,
    onclose: () => dlg.remove(), onclick: (e) => { if (e.target === dlg) dlg.close(); } });
  const choose = (x) => { dlg.close(); onPick(x); };
  const row = (x) => {
    const why = x && busy(x), say = x && tag(x);
    return el("button", { class: `pick-row${x?.id === curId || (!x && !curId) ? " on" : ""}`, disabled: why ? "" : null,
      title: why || null, onclick: () => choose(x) },
      itemIcon(kind, x),
      el("span", { class: "item-txt" },
        el("b", {}, x ? itemName(kind, x) : emptyLabel),
        x && kind === "char" ? stars(x.rarity) : "",
        x ? el("span", { class: "tags" }, itemTags(kind, x, ch), why ? el("span", { class: "mini" }, why) : "", say ? el("span", { class: "mini swap" }, say) : "") : "",
        !x ? el("small", {}, emptyNote) : kind === "char" ? "" : el("small", {}, itemStats(kind, x).join(" · ")),
        x && kind === "soul" && x.skill ? el("small", { class: "faint" }, soulSkillText(x, 0)) : ""));
  };
  const draw = () => {
    const shown = list.filter((x) => (!q || [itemName(kind, x), x.name_zh, kind === "gear" ? gearSetName(x) : "", ...itemStats(kind, x)].join(" ").includes(q))
      && (!elf || itemElements(kind, x).includes(elf)));
    body.replaceChildren(row(null), ...shown.map(row), shown.length ? "" : el("div", { class: "no-data" }, "맞는 것이 없습니다."));
  };
  const chips = els.length > 1 ? el("div", { class: "pick-filter" },
    [null, ...els].map((e) => el("button", { class: `chip${e === elf ? " on" : ""}`, onclick: (ev) => {
      elf = e;
      ev.target.parentNode.querySelectorAll(".chip").forEach((c) => c.classList.toggle("on", c === ev.target));
      draw();
    } }, e ? ELEMENT[e] ?? e : "전체"))) : "";
  const hint = { char: "이름 검색", kibo: "이름·특성 검색", soul: "이름·스탯 검색 (예: 공격력)", gear: "이름·세트·스탯 검색 (예: 창공의 협주, 번개)", set: "세트 이름·효과 검색" }[kind];
  dlg.append(
    el("div", { class: "dlg-head" }, el("h3", {}, title), el("button", { class: "ghost", onclick: () => dlg.close() }, "닫기")),
    el("div", { class: "pick-top" },
      el("input", { type: "search", placeholder: hint, oninput: (e) => { q = e.target.value.trim(); draw(); } }),
      chips),
    body);
  draw();
  document.body.append(dlg);
  dlg.showModal();
  body.querySelector(".pick-row.on")?.scrollIntoView({ block: "center" });
}

let openStatId = null; // 다시 그릴 때 창을 유지
// ---------- 계정 공용 버프(요리·키보 도감·하우징 토템) ----------
// 파티 전원에게 붙는다. 빌드마다 state.acct에 따로 저장(비교 화면에서 요리 있을 때/없을 때 비교 가능)
const FOOD_GROUP = [["atk", "공격형 요리"], ["def", "방어형 요리"], ["heal", "회복형 요리"]];
const statText = (x) => `${statName(x.stat)} +${isPct(x.stat) ? pct(x.v) : int(x.v)}`;
const foodText = (f) => [...f.stats.map(statText), f.regen ? `회복 효율 +${pct(f.regen)}(계산 안 함)` : null].filter(Boolean).join(" · ");
function setAcct(patch) {
  state.acct = { ...(state.acct ?? {}), ...patch };
  save();
  renderAll();
  refreshAccount();
}
function accountSummary() {
  const lines = accountLines(state.acct, BD);
  if (!lines.length) return "없음";
  const by = new Map();
  for (const x of lines) by.set(x.stat, (by.get(x.stat) ?? 0) + x.v);
  return [...by].map(([stat, v]) => statText({ stat, v })).join(" · ");
}
function accountButton() {
  if (!BD.account) return "";
  const n = accountLines(state.acct, BD).length;
  return el("button", { class: `tag stat-btn acct-btn${n ? " on" : ""}`, title: `요리·키보 도감 조사·하우징 토템 (파티 전원)\n지금: ${accountSummary()}`,
    onclick: openAccount }, "🍲 요리·도감·토템", el("span", { class: "stat-btn-val" }, n ? `${n}개 적용` : "없음"), el("span", { class: "stat-btn-go" }, "›"));
}
function accountContent() {
  const A = BD.account, a = state.acct ?? {}, out = [];
  out.push(el("div", { class: "base-note" }, "파티 전원에게 붙는 버프입니다. 빌드마다 따로 저장돼서 비교 화면에서 요리 있을 때·없을 때를 견줄 수 있어요."));
  out.push(el("div", { class: "no-data" }, `수치 출처: ${A.source}`));
  // 요리: 같은 묶음끼리는 하나만(world_buff 互斥组), 등급은 지속시간만 다름
  out.push(el("h4", {}, "요리 (묶음마다 하나씩 · 등급은 지속시간만 다름)"));
  // 요리 한국어 이름은 임시 번역이라 화면엔 아이콘(PC 클라이언트 그림, web/img/food). 이름은 툴팁에만
  out.push(el("div", { class: "acct-food" }, FOOD_GROUP.map(([g, label]) => {
    const list = A.food.filter((f) => f.group === g), cur = list.find((f) => f.id === a.food?.[g]);
    const pick = (id) => setAcct({ food: { ...(a.food ?? {}), [g]: id } });
    // 기본 접힘(사용자 12-09): 제목 줄에 고른 요리 아이콘·효과만, 누르면 펼침. 고르면 다시 그려져 접힌다
    return el("details", { class: "food-row" },
      el("summary", { class: "food-head" }, el("b", {}, label),
        cur?.icon ? el("img", { class: "food-mini", src: `img/food/${cur.icon}.png`, alt: "" }) : "",
        el("span", { class: cur ? "food-cur" : "faint" }, cur ? foodText(cur) : "없음"), el("span", { class: "faint food-more" }, `${list.length}종 ▾`)),
      el("div", { class: "food-grid" },
        el("button", { class: `food-tile none${cur ? "" : " on"}`, title: "요리 없음", onclick: () => pick(null) }, "✕"),
        list.map((f) => el("button", {
          class: `food-tile${cur?.id === f.id ? " on" : ""}`,
          title: `${f.name} (임시 번역) · ${f.name_zh}
${foodText(f)}${f.dur ? `
지속 ${f.dur[0]}~${f.dur[1]}초(등급마다 다름)` : ""}`,
          onclick: () => pick(f.id),
        }, f.icon ? el("img", { src: `img/food/${f.icon}.png`, alt: f.name, loading: "lazy" }) : el("span", { class: "food-txt" }, f.name.slice(0, 6)),
        f.rarity ? el("span", { class: "food-r" }, "★".repeat(f.rarity)) : ""))));
  })));
  // 키보 도감: 키보 216종 × 조사 Lv라 게임 화면 합계를 그대로
  out.push(el("h4", {}, "키보 도감 조사 보너스"));
  out.push(el("div", { class: "base-note" }, "게임 「키보 도감」 화면 왼쪽에 보이는 HP·공격력·방어 합계를 그대로 넣으세요(키보마다 조사 레벨 2·4·6·8·10에 붙음)."));
  out.push(el("div", { class: "picks" }, [["hp", "HP"], ["atk", "공격력"], ["def", "방어"]].map(([k, label]) => el("label", { class: "pick" }, el("span", {}, label),
    el("input", { type: "number", min: 0, step: 1, value: a.survey?.[k] ?? "", placeholder: "0", class: "num-in",
      onchange: (e) => setAcct({ survey: { ...(a.survey ?? {}), [k]: Math.max(0, Math.round(Number(e.target.value) || 0)) } }) })))));
  // 하우징 토템
  out.push(el("h4", {}, `하우징 토템 (Lv.0~${TOTEM_MAX})`));
  out.push(el("div", { class: "picks acct-totem" },
    A.totem.map((t) => numSelect(totemLv(a, t.key), 0, TOTEM_MAX, t.name.replace(/ 토템$/, ""),
      (n) => setAcct({ totem: { ...(a.totem ?? {}), [t.key]: n } }),
      (n) => (n ? `Lv.${n} (+${isPct(t.stat) ? pct(t.v[n - 1]) : int(t.v[n - 1])})` : "없음")))),
    el("div", { class: "picks" },
      el("button", { class: "ghost", onclick: () => setAcct({ totem: Object.fromEntries(A.totem.map((t) => [t.key, TOTEM_MAX])) }) }, `토템 전부 Lv.${TOTEM_MAX}`),
      el("button", { class: "ghost", onclick: () => setAcct({ totem: {} }) }, "토템 전부 없음")));
  out.push(el("h4", {}, "합계 (캐릭터 한 명에게 더해지는 것)"));
  out.push(el("div", { class: "base-note" }, accountSummary()));
  out.push(el("div", { class: "faint-note" }, "캐릭터 호감도(Lv.10: 공격력 +18·HP +110)는 캐릭터마다 「세팅·스탯」 창에서 고릅니다. 키보 호감도도 거기 있어요."));
  return out;
}
function openAccount() {
  $("#acct-dlg")?.remove();
  const dlg = el("dialog", { id: "acct-dlg", class: "stat-dlg", onclose: () => dlg.remove(), onclick: (e) => { if (e.target === dlg) dlg.close(); } });
  dlg.append(el("div", { class: "dlg-head" }, el("h3", {}, `🍲 요리·도감·토템 · ${state.name}`), el("button", { class: "ghost", onclick: () => dlg.close() }, "닫기")),
    el("div", { class: "dlg-body" }, accountContent()));
  document.body.append(dlg);
  dlg.showModal();
}
function refreshAccount() {
  const dlg = $("#acct-dlg");
  if (!dlg) return;
  const body = dlg.querySelector(".dlg-body"), y = body.scrollTop;
  body.replaceChildren(...accountContent());
  body.scrollTop = y;
}

// ---------- 일괄 조정 ----------
// 파티 3명의 성장(별의 은총·조율·호감도·키보·장비·영자)과 하우징 토템을 한 번에. 빈 칸은 그대로 둔다.
// 현 버전 최고치 = 지금 게임에서 올릴 수 있는 끝(키보 Lv.70), 시스템상 최고치 = 표의 끝(키보 Lv.100). 나머지는 둘이 같다.
// [키, 이름, 최소, 최대(데이터가 없을 때), 설명]. 칸에 보이는 최대는 bulkHi()가 데이터에서 읽은 값(사용자 12-10: 대충 쓴 숫자 → 실제 최고치)
const BULK_FIELDS = [
  ["talent", "별의 은총 단계", 0, 12], ["grade", "조율 단계", 0, 6], ["favor", "캐릭터 호감도", 0, 10], ["kiboBond", "키보 호감도", 0, 10],
  ["kiboSS", "키보 원천맥", 1, 6, `현 버전 최대 ${KIBO_SS_DEFAULT}`], ["kiboLv", "키보 레벨", 1, 100, `현 버전 최대 ${KIBO_LV_DEFAULT}`],
  ["gearLv", "장비 강화", 0, 15, "장비마다 최대가 달라 넘으면 그 장비 최대로"], ["gearQ", "장비 등급", 1, 5, "1 초보 · 2 숙련 · 3 정예 · 4 영웅 · 5 전설"],
  ["gearStar", "장비 별", 0, 6, "옵션 레벨 · 장비마다 최대가 달라 넘으면 그 장비 최대로"],
  ["soulLv", "영자 레벨", 1, 100], ["soulStar", "영자 성급 강화", 0, 4], ["totem", "하우징 토템", 0, 15, "12속성 전부 같은 레벨로"],
];
function bulkHi() {
  const mx = (xs, d) => (xs.length ? Math.max(...xs) : d);
  const G = Object.values(BD.growth ?? {}).filter((g) => g && typeof g === "object");
  const gear = BD.gear?.items ?? [], souls = BD.soul?.items ?? [];
  const hi = {
    talent: mx(G.map((g) => g.talent?.length ?? 0), 12), grade: mx(G.map((g) => g.grades?.length ?? 0), 6),
    favor: favorMax() || 10, kiboBond: kiboBondMax() || 10, kiboSS: KIBO_SS_MAX, kiboLv: KIBO_LV_MAX,
    gearLv: mx(gear.map((x) => x.maxLv ?? 0), 15), gearQ: 5, gearStar: mx(gear.flatMap((x) => (x.unique ?? []).map((u) => u.star)), 6),
    soulLv: mx(souls.map((x) => x.maxLv ?? 0), 100), soulStar: mx(souls.map((x) => soulStarMax(x)), 4), totem: TOTEM_MAX,
  };
  return Object.fromEntries(BULK_FIELDS.map(([k, , , d]) => [k, hi[k] || d]));
}
function bulkApplyOne(vals) {
  const clampN = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
  for (const id of state.party) {
    const ch = byId.get(id);
    if (!ch) continue;
    const b = { ...(state.build[id] ?? {}) };
    const r = resolveBuild(id, b, BD);
    const set = (k, v) => { if (v === "max") delete b[k]; else if (v != null) b[k] = v; };
    const num = (k) => (vals[k] === "max" ? "max" : Number.isFinite(vals[k]) ? vals[k] : null);
    if (num("talent") != null) set("talent", num("talent") === "max" ? "max" : clampN(num("talent"), 0, r.max.talent));
    if (num("grade") != null) b.grade = num("grade") === "max" ? r.max.grade : clampN(num("grade"), 0, r.max.grade); // 조율은 비우면 0이라 최대도 숫자로
    if (num("favor") != null) set("favor", num("favor") === "max" ? "max" : clampN(num("favor"), 0, favorMax()));
    if (num("kiboBond") != null) set("kiboBond", num("kiboBond") === "max" ? "max" : clampN(num("kiboBond"), 0, kiboBondMax()));
    if (num("kiboSS") != null) set("kiboSS", num("kiboSS") === "max" ? "max" : clampN(num("kiboSS"), 1, KIBO_SS_MAX));
    if (num("kiboLv") != null) b.kiboLv = clampN(num("kiboLv"), 1, KIBO_LV_MAX);
    if (b.gear && (num("gearLv") != null || num("gearStar") != null || num("gearQ") != null)) {
      b.gear = Object.fromEntries(Object.entries(b.gear).map(([slot, pick]) => {
        if (!pick) return [slot, pick];
        const it = BD.gear?.items?.find((x) => x.id === pick.id), p = { ...pick };
        const lv = num("gearLv"), st = num("gearStar");
        if (lv === "max") delete p.lv; else if (lv != null) p.lv = clampN(lv, 0, it?.maxLv ?? lv);
        if (st === "max") delete p.star; else if (st != null) p.star = clampN(st, 0, Math.max(0, ...(it?.unique ?? []).map((u) => u.star)));
        const gq = num("gearQ");
        if (gq === "max") delete p.q; else if (gq != null) p.q = clampN(gq, 1, 5);
        return [slot, p];
      }));
    }
    if (b.soul?.id && (num("soulLv") != null || num("soulStar") != null)) {
      const so = BD.soul?.items?.find((x) => x.id === b.soul.id), p = { ...b.soul };
      const lv = num("soulLv"), st = num("soulStar");
      if (lv === "max") p.lv = null; else if (lv != null) p.lv = clampN(lv, 1, so?.maxLv ?? lv);
      if (st === "max") p.star = null; else if (st != null) p.star = clampN(st, 0, so ? soulStarMax(so) : st);
      b.soul = p;
    }
    state.build[id] = b;
  }
  const t = num0(vals.totem);
  if (t != null && BD.account) state.acct = { ...(state.acct ?? {}), totem: Object.fromEntries(BD.account.totem.map((x) => [x.key, t === "max" ? TOTEM_MAX : Math.max(0, Math.min(TOTEM_MAX, t))])) };
}
const num0 = (v) => (v === "max" ? "max" : Number.isFinite(v) ? v : null);
function bulkApply(vals, allBuilds) {
  if (allBuilds) store.builds.forEach((b) => withBuild(b, () => bulkApplyOne(vals)));
  else bulkApplyOne(vals);
  save();
  renderAll();
}
// 내 프리셋(사용자 12-10): 임의 조정 숫자 묶음에 이름을 붙여 브라우저에 저장. 빌드 저장(STORE_KEY)·빌드 코드와는 따로
const PRESET_KEY = "azur-bulk-presets";
function loadPresets() {
  try { const x = JSON.parse(localStorage.getItem(PRESET_KEY)); return Array.isArray(x) ? x.filter((p) => p?.name && p.vals) : []; } catch { return []; }
}
const savePresets = (list) => localStorage.setItem(PRESET_KEY, JSON.stringify(list));
const presetSummary = (vals) => BULK_FIELDS.filter(([k]) => vals[k] != null).map(([k, label]) => `${label} ${vals[k]}`).join(" · ");
function openBulk() {
  $("#bulk-dlg")?.remove();
  const inputs = {};
  const HI = bulkHi();
  const readInputs = () => Object.fromEntries(Object.entries(inputs).map(([k, i]) => [k, i.value === "" ? null : Math.round(Number(i.value))]));
  const presetBox = el("div", { class: "picks" }), nameIn = el("input", { type: "text", placeholder: "프리셋 이름", maxlength: 20, class: "num-in preset-name" });
  const drawPresets = () => {
    const list = loadPresets();
    presetBox.replaceChildren(...(list.length ? list.map((p) => el("span", { class: "preset" },
      el("button", { class: "stat-btn", title: presetSummary(p.vals), onclick: () => {
        for (const [k, i] of Object.entries(inputs)) i.value = p.vals[k] ?? "";
        bulkApply(p.vals, all.checked); done(`프리셋 「${p.name}」 적용 완료.`);
      } }, p.name),
      el("button", { class: "ghost preset-del", title: `「${p.name}」 지우기`, onclick: () => {
        savePresets(loadPresets().filter((x) => x.name !== p.name)); drawPresets(); done(`프리셋 「${p.name}」 삭제 완료.`);
      } }, "✕")))
      : [el("span", { class: "faint-note" }, "아래 임의 조정 칸에 숫자를 넣고 이름을 붙여 저장하면 여기에 버튼이 생깁니다(이 브라우저에만 저장).")]));
  };
  const all = el("input", { type: "checkbox" });
  const maxVals = (kiboLv, kiboSS) => ({ ...Object.fromEntries(BULK_FIELDS.map(([k]) => [k, "max"])), kiboLv, kiboSS });
  const done = (msg) => { dlg.querySelector(".bulk-msg").textContent = msg; };
  const dlg = el("dialog", { id: "bulk-dlg", class: "stat-dlg", onclose: () => dlg.remove(), onclick: (e) => { if (e.target === dlg) dlg.close(); } });
  dlg.append(
    el("div", { class: "dlg-head" }, el("h3", {}, "⚖ 일괄 조정"), el("button", { class: "ghost", onclick: () => dlg.close() }, "닫기")),
    el("div", { class: "dlg-body" },
      el("div", { class: "base-note" }, "파티 3명의 성장 단계와 하우징 토템을 한 번에 맞춥니다. 장비·영자는 고른 것만 레벨·별을 바꿉니다(비어 있는 칸은 그대로)."),
      el("label", { class: "base-note opt" }, all, " 모든 빌드 탭에 적용 (끄면 지금 빌드만)"),
      el("h4", {}, "최고치로"),
      el("div", { class: "picks" },
        el("button", { class: "stat-btn", title: "지금 게임에서 올릴 수 있는 끝. 키보 Lv.70, 나머지는 표의 최대",
          onclick: () => { bulkApply(maxVals(KIBO_LV_DEFAULT, KIBO_SS_DEFAULT), all.checked); done("현 버전 최고치로 맞췄습니다."); } }, "현 버전 최고치", el("span", { class: "stat-btn-val" }, "키보 Lv.70 · 원천맥 5")),
        el("button", { class: "stat-btn", title: "클라이언트 표가 허용하는 끝. 키보 Lv.100, 나머지는 현 버전과 같음",
          onclick: () => { bulkApply(maxVals(KIBO_LV_MAX, KIBO_SS_MAX), all.checked); done("시스템상 최고치로 맞췄습니다."); } }, "시스템상 최고치", el("span", { class: "stat-btn-val" }, "키보 Lv.100 · 원천맥 6"))),
      el("div", { class: "faint-note" }, "두 최고치는 지금 키보 레벨만 다릅니다(게임 최대 70, 표 최대 100). 조율도 최대 단계로 올라갑니다."),
      el("h4", {}, "내 프리셋 (누르면 바로 적용 · ✕ 지우기)"),
      presetBox,
      el("h4", {}, "임의 조정 (숫자 입력 · 빈 칸은 그대로 · 캐릭터마다 최대를 넘으면 최대로)"),
      el("div", { class: "picks bulk-grid" }, BULK_FIELDS.map(([k, label, lo, , tip]) => el("label", { class: "pick", title: tip ?? "" }, el("span", {}, label),
        inputs[k] = el("input", { type: "number", min: lo, max: HI[k], step: 1, placeholder: `${lo}~${HI[k]}`, class: "num-in" })))),
      el("div", { class: "picks" }, el("button", { class: "stat-btn", onclick: () => {
        const vals = readInputs();
        if (Object.values(vals).every((v) => v == null)) { done("바꿀 숫자를 하나 이상 넣으세요."); return; }
        bulkApply(vals, all.checked); done("넣은 숫자로 맞췄습니다.");
      } }, "임의 조정 적용"),
        nameIn,
        el("button", { class: "stat-btn", title: "지금 넣은 숫자(빈 칸 빼고)를 이 이름으로 저장. 같은 이름이면 덮어씀", onclick: () => {
          const vals = Object.fromEntries(Object.entries(readInputs()).filter(([, v]) => v != null));
          const name = nameIn.value.trim();
          if (!Object.keys(vals).length) { done("저장할 숫자를 하나 이상 넣으세요."); return; }
          if (!name) { done("프리셋 이름을 넣으세요."); nameIn.focus(); return; }
          savePresets([...loadPresets().filter((x) => x.name !== name), { name, vals }]);
          nameIn.value = ""; drawPresets(); done(`프리셋 「${name}」 저장 완료.`);
        } }, "프리셋으로 저장")),
      el("div", { class: "bulk-msg base-note" })));
  drawPresets();
  document.body.append(dlg);
  dlg.showModal();
}

function openStats(ch, scrollTo = null) {
  openStatId = ch.id;
  $("#stat-dlg")?.remove();
  const dlg = el("dialog", { id: "stat-dlg", class: "stat-dlg", style: `--el:${elColor(ch)}`,
    onclose: () => { openStatId = null; dlg.remove(); },
    onclick: (e) => { if (e.target === dlg) dlg.close(); } });
  dlg.append(
    el("div", { class: "dlg-head" }, face(ch), el("h3", {}, `${ch.name} · ${state.name}`),
      el("button", { class: "ghost", onclick: () => dlg.close() }, "닫기")),
    el("div", { class: "dlg-body" }, statContent(ch)));
  document.body.append(dlg);
  dlg.showModal();
  if (scrollTo) dlg.querySelector(scrollTo)?.scrollIntoView({ block: "start" }); // 키보 상세 버튼 → 키보 카드
}
function refreshStats() {
  const dlg = $("#stat-dlg");
  const ch = byId.get(openStatId);
  if (!dlg || !ch || !state.party.includes(ch.id)) { dlg?.close(); return; }
  const body = dlg.querySelector(".dlg-body");
  const y = body.scrollTop;
  body.replaceChildren(...statContent(ch));
  body.scrollTop = y;
}

// ---------- 빌드 코드(내보내기·가져오기) ----------
// 코드 = "AZB1." + base64url(deflate-raw(빌드 JSON)). 압축을 못 쓰는 브라우저는 "AZB0." + base64url(JSON).
// 링크 = 지금 주소 + "#b=코드" — 열면 새 탭으로 들어온다. 파일 = 빌드 JSON 그대로(.json)
const b64u = (bytes) => btoa(Array.from(bytes, (c) => String.fromCharCode(c)).join("")).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
const unb64u = (t) => Uint8Array.from(atob(t.replace(/-/g, "+").replace(/_/g, "/")), (c) => c.charCodeAt(0));
async function pipeBytes(bytes, stream) {
  return new Uint8Array(await new Response(new Blob([bytes]).stream().pipeThrough(stream)).arrayBuffer());
}
async function buildCode(b) {
  const raw = new TextEncoder().encode(JSON.stringify(b));
  if (typeof CompressionStream === "undefined") return `AZB0.${b64u(raw)}`;
  return `AZB1.${b64u(await pipeBytes(raw, new CompressionStream("deflate-raw")))}`;
}
async function readCode(text) {
  const t = String(text ?? "").trim();
  if (t.startsWith("{")) return JSON.parse(t); // 파일 내용(JSON)을 그대로 붙여 넣은 경우
  const m = /(AZB[01])\.([A-Za-z0-9_-]+)/.exec(t); // 링크(#b=…)째로 붙여 넣어도 된다
  if (!m) throw new Error("빌드 코드가 아닙니다");
  const bytes = unb64u(m[2]);
  const raw = m[1] === "AZB1" ? await pipeBytes(bytes, new DecompressionStream("deflate-raw")) : bytes;
  return JSON.parse(new TextDecoder().decode(raw));
}
// 받은 빌드를 새 탭으로(지금 빌드는 그대로)
function addImported(b) {
  if (!b || typeof b !== "object" || !Array.isArray(b.party)) throw new Error("빌드 내용이 아닙니다");
  const nb = fixBuild({ ...blankBuild(""), ...JSON.parse(JSON.stringify(b)) }, store.builds.length);
  if (store.builds.some((x) => x.name === nb.name)) nb.name = `${nb.name} (가져옴)`;
  store.builds.push(nb);
  switchTo(store.builds.length - 1);
  return nb;
}
async function openShare() {
  $("#share-dlg")?.remove();
  const code = await buildCode(state);
  const link = `${location.origin}${location.pathname}#b=${code}`;
  const msg = el("div", { class: "share-msg" });
  const say = (t, bad) => { msg.textContent = t; msg.classList.toggle("bad", !!bad); };
  const copy = async (text, what) => {
    try { await navigator.clipboard.writeText(text); say(`${what}를 복사했습니다.`); }
    catch { say("복사가 막혀 있습니다. 위 칸을 직접 선택해 복사하세요.", true); }
  };
  const input = el("textarea", { class: "share-in", rows: 3, placeholder: "받은 빌드 코드나 링크를 붙여 넣으세요" });
  const tryImport = async (text) => {
    try { const nb = addImported(await readCode(text)); dlg.close(); toast(`"${nb.name}" 빌드를 새 탭으로 불러왔습니다.`); }
    catch (e) { say(`불러오지 못했습니다: ${e.message}`, true); }
  };
  const file = el("input", { type: "file", accept: ".json,application/json", style: "display:none",
    onchange: async (e) => { const f = e.target.files?.[0]; if (f) tryImport(await f.text()); } });
  const dlg = el("dialog", { id: "share-dlg", class: "stat-dlg share-dlg", onclose: () => dlg.remove(),
    onclick: (e) => { if (e.target === dlg) dlg.close(); } },
    el("div", { class: "dlg-head" }, el("h3", {}, `빌드 코드 · ${state.name}`), el("button", { class: "ghost", onclick: () => dlg.close() }, "닫기")),
    el("div", { class: "share-body" },
      el("h4", {}, "내보내기"),
      el("textarea", { class: "share-out", rows: 3, readonly: "", onclick: (e) => e.target.select() }, code),
      el("div", { class: "share-row" },
        el("button", { class: "fx-btn", onclick: () => copy(code, "빌드 코드") }, "코드 복사"),
        el("button", { class: "ghost", onclick: () => copy(link, "링크") }, "링크 복사"),
        el("button", { class: "ghost", onclick: () => {
          const a = el("a", { href: URL.createObjectURL(new Blob([JSON.stringify(state, null, 1)], { type: "application/json" })),
            download: `${state.name.replace(/[\\/:*?"<>|]/g, "_")}.json` });
          a.click(); URL.revokeObjectURL(a.href); say("파일로 저장했습니다.");
        } }, "파일로 저장")),
      el("div", { class: "faint-note" }, "파티·레벨·키보·별의 은총·조율·영자·장비·흐름표까지 모두 들어갑니다. 링크는 이 사이트를 연 주소 기준입니다."),
      el("h4", {}, "가져오기"),
      input,
      el("div", { class: "share-row" },
        el("button", { class: "fx-btn", onclick: () => tryImport(input.value) }, "불러오기 (새 탭)"),
        el("button", { class: "ghost", onclick: () => file.click() }, "파일 열기"), file),
      msg));
  document.body.append(dlg);
  dlg.showModal();
}
// 짧은 알림(아래 가운데, 3초)
function toast(t) {
  const n = el("div", { class: "toast" }, t);
  document.body.append(n);
  setTimeout(() => n.remove(), 3000);
}
// 주소에 #b=코드가 있으면 그 빌드를 새 탭으로 불러오고 주소는 지운다
async function importFromHash() {
  const m = /#b=(AZB[01]\.[A-Za-z0-9_-]+)/.exec(location.hash);
  if (!m) return;
  history.replaceState(null, "", location.pathname + location.search);
  try { const nb = addImported(await readCode(m[1])); toast(`링크의 "${nb.name}" 빌드를 새 탭으로 불러왔습니다.`); }
  catch (e) { toast(`링크의 빌드를 불러오지 못했습니다: ${e.message}`); }
}

// ---------- 탭(빌드 여러 개)과 비교 ----------
function switchTo(i, view = "build") {
  store.active = i;
  store.view = view;
  state = store.builds[i];
  save();
  renderAll();
}

function renderTabs() {
  const root = $("#tabs");
  root.replaceChildren(
    ...store.builds.map((b, i) => el("div", { class: `tab${store.view === "build" && i === store.active ? " on" : ""}` },
      el("button", { class: "tab-name", title: "두 번 누르면 이름 바꾸기",
        onclick: () => switchTo(i),
        ondblclick: () => {
          const name = prompt("빌드 이름", b.name)?.trim();
          if (name) { b.name = name; save(); renderTabs(); }
        } }, b.name),
      store.builds.length > 1 ? el("button", { class: "chip-x", title: "이 빌드 지우기",
        onclick: () => {
          if (!confirm(`"${b.name}" 빌드를 지울까요?`)) return;
          store.builds.splice(i, 1);
          switchTo(Math.min(store.active, store.builds.length - 1), store.view);
        } }, "✕") : "")),
    el("button", { class: "ghost tab-add", title: "빈 빌드 추가",
      onclick: () => { store.builds.push(blankBuild(`빌드 ${store.builds.length + 1}`)); switchTo(store.builds.length - 1); } }, "+ 새 빌드"),
    el("button", { class: "ghost tab-add", title: "지금 빌드를 복사해 새 탭으로",
      onclick: () => {
        const copy = JSON.parse(JSON.stringify(state));
        copy.name = `${state.name} 복사`;
        store.builds.splice(store.active + 1, 0, copy);
        switchTo(store.active + 1);
      } }, "복사"),
    el("button", { class: "ghost tab-add", title: "빌드 코드·링크·파일로 내보내기, 받은 코드 불러오기", onclick: openShare }, "빌드 코드"),
    el("button", { class: `tab-cmp${store.view === "compare" ? " on" : ""}`, onclick: () => switchTo(store.active, "compare") }, "비교"));
}

function renderCompare() {
  const root = $("#compare-body");
  root.replaceChildren();
  const res = store.builds.map((b) => ({ b, E: withBuild(b, evaluate) }));
  const allAbs = res.every((r) => r.E.hasAbs);
  const val = (r) => (allAbs ? r.E.absTotal : r.E.total);
  const fmt = allAbs ? int : pct;
  const best = Math.max(...res.map(val), 0);
  root.append(
    el("div", { class: "base-note" }, "대략 비교용입니다. 맹신 금지."),
    el("table", { class: "cmp-table" },
      el("tr", {}, ["빌드", "파티", "단계", allAbs ? "실제 피해" : "배율 합계", "최고 대비", ""].map((h, i) => el("th", { class: i === 3 || i === 4 ? "num" : "" }, h))),
      res.map((r, i) => el("tr", {},
        el("td", {}, el("b", {}, r.b.name)),
        el("td", {}, el("div", { class: "cmp-party" }, r.b.party.filter(Boolean).map((id) => face(byId.get(id))))),
        el("td", {}, r.E.all.length),
        el("td", { class: "num" }, fmt(val(r))),
        el("td", { class: "num" }, best ? pct(val(r) / best) : "-"),
        el("td", {}, el("button", { class: "ghost", onclick: () => switchTo(i) }, "열기"))))),
    bars("빌드별", res.map((r) => ({ label: r.b.name, value: val(r), color: elColor(byId.get(r.b.party.find(Boolean))) })),
      res.reduce((a, r) => a + val(r), 0), fmt),
    el("h3", { class: "cmp-h" }, "캐릭터별"),
    el("div", { class: "cmp-grid" }, res.map((r) => {
      const m = new Map();
      for (const x of allAbs ? r.E.all : r.E.rows) {
        const cur = m.get(x.v.ch.name) ?? { label: x.v.ch.name, value: 0, color: elColor(x.v.ch) };
        cur.value += allAbs ? x.abs : x.v.value;
        m.set(x.v.ch.name, cur);
      }
      return bars(r.b.name, [...m.values()], val(r), fmt);
    })));
}

function renderAll() {
  REV++;
  renderTabs();
  const cmp = store.view === "compare";
  document.querySelectorAll(".build-view").forEach((s) => { s.hidden = cmp; });
  $("#compare").hidden = !cmp;
  if (cmp) { renderCompare(); return; }
  renderParty();
  renderEnemy();
  renderFlow();
  renderResult();
  refreshStats();
}

async function main() {
  globalThis.azurDebug = { evaluate: () => evaluateRaw(), textBuffDefs, fxParse, descFor, byId: (id) => byId.get(id), all: () => [...byId.values()] }; // 시험용(헤드리스 확인)
  // 출시가 정해진 캐릭터만 data/characters_extra.json(tools/build_extra_chars.py, 12-14 치요 — 12-17 출시 전 베타 값).
  // 그 밖의 미출시 캐릭터는 공개본에 안 넣는다(12-09 사용자: 정식 버전 아니면 책잡힐 위험). 따로 둔 것: data/unreleased/
  let extra = [];
  try { const r = await fetch("data/characters_extra.json?v=6cefab6ea5"); if (r.ok) extra = await r.json(); } catch { /* 없음 */ }
  CHARS = applyCasts(applySkillFix([...(await (await fetch("data/characters.json?v=36869a1574")).json()), ...extra])); // 스킬 보정(web/skillfix.js) + 한 번 시전 묶음(web/casts.js)
  byId = new Map(CHARS.map((c) => [c.id, c]));
  try {
    const r = await fetch("data/kibo.json?v=e80d00b5f2");
    if (r.ok) KIBOS = await r.json();
  } catch { /* 키보 데이터 아직 없음 */ }
  kiboById = new Map(KIBOS.map((k) => [k.id, k]));
  // v0.3 성장·장비·영자(없으면 "데이터 없음")
  await loadBuildData(async (url) => {
    const r = await fetch(url);
    if (!r.ok) throw new Error(url);
    return r.json();
  });
  // 키보 한국어 이름: kibo.json에 없으면 kibo_fx.json(azprguide 이름)에서
  for (const k of KIBOS) k.name_ko ??= BD.kiboFx?.items?.[k.id]?.name_ko ?? null;
  load();
  if (state.party.every((x) => x === null) && CHARS.length) state.party[0] = CHARS[0].id;
  // 다크 모드 전환(index.html 머리 스크립트가 처음 테마를 정함)
  const themeBtn = $("#theme");
  const showTheme = () => { themeBtn.textContent = document.documentElement.dataset.theme === "dark" ? "☀ 밝게" : "🌙 어둡게"; };
  themeBtn.addEventListener("click", () => {
    const next = document.documentElement.dataset.theme === "dark" ? "light" : "dark";
    document.documentElement.dataset.theme = next;
    localStorage.setItem("azur-theme", next);
    showTheme();
  });
  showTheme();
  $("#bulk")?.addEventListener("click", openBulk);
  $("#clear").addEventListener("click", () => changeSteps(() => { state.steps = []; }));
  $("#addBreak").addEventListener("click", () => changeSteps(() => state.steps.push({ mark: "break" })));
  $("#undo").addEventListener("click", () => changeSteps(() => state.steps.pop()));
  renderAll();
  importFromHash();
  window.addEventListener("hashchange", importFromHash);
}

main().catch((e) => {
  document.querySelector("main").prepend(
    el("p", { class: "error" }, `데이터를 못 읽었습니다: ${e.message}. web 폴더에서 python -m http.server 로 여세요.`));
});
