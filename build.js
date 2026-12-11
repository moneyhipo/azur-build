// v0.3 빌드(성장·장비·영자·조율·키보) 계산. 화면 코드 없음 — 데이터 + 빌드 상태 → 최종 스탯.
// 데이터 파일은 전부 없어도 된다(없으면 그 부분만 "데이터 없음"). 형식은 docs/데이터.md "v0.3 데이터 형식".
//
// 스탯은 문자열 키로 통일한다. 퍼센트는 소수(0.05 = 5%), 정수 스탯은 그대로.
//   atk/def/hp            정수 공격력·방어력·HP          atkPct/defPct/hpPct  퍼센트 증가
//   crit/critDmg          치명타율·치명타 피해(기본 5%·150%)
//   over/overPct          초월 강도(정수·퍼센트)         brk  강인성 파괴치
//   mdef                  마법 방어력?(게임 속성 4)        heal 치료 효과
//   amp:<속성>            속성 피해 증폭(예: amp:雷)     dmg  모든 피해 증가
//   pen                   방어 관통                     energy 에너지 회복 증폭
//   eldmg:<속성>          속성 피해(장비 주 스탯 "번개 속성 피해", 无 = 무속성)
//   cdr                   쿨타임 감소                   overCrit 초월 치명타율
// 성장 표(growth.json)는 게임 속성 번호로, 장비·영자(gear/soul.json)는 이 키로 적는다(값은 이미 소수로).
// 게임 속성 번호(클라이언트 표·전투 공식의 pN)는 ATTR_ID로 키에 맞춘다. 모르는 번호는 "attr:<번호>"로 남긴다.

export const STAT = {
  atk: { name: "공격력" }, atkPct: { name: "공격력", pct: true },
  def: { name: "방어력" }, defPct: { name: "방어력", pct: true },
  mdef: { name: "마법 방어력?" },
  hp: { name: "HP" }, hpPct: { name: "HP", pct: true },
  crit: { name: "치명타율", pct: true }, critDmg: { name: "치명타 피해", pct: true },
  over: { name: "초월 강도" }, overPct: { name: "초월 강도", pct: true },
  brk: { name: "강인성 파괴치" }, heal: { name: "치료 효과", pct: true },
  dmg: { name: "피해 증가", pct: true }, pen: { name: "방어 관통", pct: true },
  energy: { name: "에너지 회복 증폭", pct: true },
  cdr: { name: "쿨타임 감소", pct: true }, overCrit: { name: "초월 치명타율", pct: true },
  skillCdr: { name: "액티브 스킬 쿨타임 감소", pct: true },
  dmgRed: { name: "받는 피해 감소", pct: true }, brkEff: { name: "아머 파괴 효율", pct: true },
  overDmg: { name: "초월 피해 증가", pct: true }, ampAll: { name: "모든 속성 피해 증폭", pct: true },
  taken: { name: "적이 받는 피해 증가", pct: true }, takenAll: { name: "적이 받는 모든 속성 피해 증가", pct: true }, defDown: { name: "적 방어력 감소", pct: true },
};
const KIND_NAME = { normal: "일반 공격", heavy: "강공", battle: "액티브 스킬", ultimate: "궁극 스킬", link: "패시브 스킬", chase: "추가 공격" };
const EL_KO = { 火: "불", 水: "물", 风: "바람", 地: "땅", 雷: "번개", 冰: "얼음", 光: "빛", 暗: "어둠", 木: "나무", 无: "무" };
export const statName = (key) => STAT[key]?.name
  ?? (key.startsWith("amp:") ? `${EL_KO[key.slice(4)] ?? key.slice(4)} 속성 피해 증폭`
    : key.startsWith("eldmg:") ? `${EL_KO[key.slice(6)] ?? "무"} 속성 피해`
    : key.startsWith("res:") ? `${EL_KO[key.slice(4)] ?? key.slice(4)} 속성 저항`
    : key.startsWith("kdmg:") ? `${KIND_NAME[key.slice(5)] ?? key.slice(5)} 피해 증가`
    : key.startsWith("kmult:") ? `${KIND_NAME[key.slice(6)] ?? key.slice(6)} 배율 증가`
    : key.startsWith("taken:") ? `적이 받는 ${EL_KO[key.slice(6)] ?? key.slice(6)} 속성 피해 증가`
    : key.startsWith("attr:") ? `속성 ${key.slice(5)}` : key);
export const isPct = (key) => STAT[key]?.pct ?? /^(amp|eldmg|res|kdmg|kmult|taken):/.test(key);

// 게임 속성 번호 → 키, 그리고 나눌 값(퍼센트 스탯은 만분율). 이름은 Lua `L_Const.battleAtt`(docs/Lua_내용_정리.md 1절).
// 2229 = 영자의 초월 강도(정수, 2000 + 229 = 추가 고정값). 퍼센트 스탯의 만분율은 7·8·10xx·58로 확인, 나머지(21·29·33·51~70)는 같은 규칙으로 본다.
const EL_ORDER = ["无", "火", "风", "地", "木", "冰", "水", "雷", "光", "暗"]; // 51~60 / 61~70 순서
export const ATTR_ID = {
  1: ["atk", 1], 3: ["def", 1], 4: ["mdef", 1], 5: ["hp", 1], 7: ["crit", 10000], 8: ["critDmg", 10000],
  21: ["dmg", 10000], 22: ["dmgRed", 10000], 23: ["heal", 10000], 29: ["pen", 10000], 33: ["cdr", 10000],
  105: ["energy", 10000], 115: ["cdr", 10000], 118: ["skillCdr", 10000], // 장비 주 스탯 "에너지 회복 증폭"·"쿨타임 감소"(azprguide 이름과 값으로 확인)
  222: ["brkEff", 10000], // 222: 조율 문장 "아머 파괴 효율이 8% 증가한다"(mainAttr 222#800)로 확인
  231: ["overCrit", 10000], // 231은 battleAtt에 없음 — 조율 문장 "초월 치명타율 +5%"(hero_grade mainAttr 231#500)로 확인
  229: ["over", 1], 230: ["brk", 1], 1001: ["atkPct", 10000], 1003: ["defPct", 10000], 1005: ["hpPct", 10000],
  2001: ["atk", 1], 2003: ["def", 1], 2005: ["hp", 1], 2229: ["over", 1],
  ...Object.fromEntries(EL_ORDER.flatMap((e, i) => [[51 + i, [`amp:${e}`, 10000]], [61 + i, [`res:${e}`, 10000]]])),
};
export function fromAttrId(id, v) {
  const a = ATTR_ID[id];
  return a ? [a[0], v / a[1]] : [`attr:${id}`, v];
}

// 효과 문장("공격력 +10%", "초월 강도 +120pt") → 스탯. 조건이 붙은 문장은 always가 아니다.
// 변환기(tools/build_v03.py)가 같은 규칙으로 미리 풀어 두고, 여기서는 풀린 것만 쓴다.
// effect = { stat, v, always: true|false, party: true|false, text }

// ---------- 데이터 ----------
// GROWTH  data/growth.json  캐릭터별 최대 레벨 기본값·레벨 상한 개방(rank)·별의 은총·조율
// GEAR    data/gear.json    장비 부위·세트·강화
// SOUL    data/soul.json    영자
// KIBO_FX data/kibo_fx.json  키보가 장착 캐릭터에게 주는 것(특성·특기 버프·각인, 키보 스탯) — tools/build_kibo_fx.py
// BRK     data/break.json   행동별 강인도(架势) 계수 — tools/build_break.py
// KIBO_DNA data/kibo_dna.json 키보 인자(선천·일반·플래티넘) — tools/build_kibo_dna.py
// ACCOUNT data/account.json 계정 공용 버프(요리·하우징 토템·캐릭터 호감도) — tools/build_account_buffs.py
export const DATA = { growth: null, gear: null, soul: null, kiboBond: null, kiboFx: null, brk: null, kiboDna: null, account: null };

export async function loadBuildData(fetchJson) {
  for (const [k, file] of [["growth", "growth.json"], ["gear", "gear.json"], ["soul", "soul.json"], ["kiboBond", "kibo_bond.json"], ["kiboFx", "kibo_fx.json"], ["brk", "break.json"], ["kiboDna", "kibo_dna.json"], ["account", "account.json"]]) {
    try { DATA[k] = await fetchJson(`data/${file}?v=1b1390d9ce`); } catch { DATA[k] = null; }
  }
  return DATA;
}

// ---------- 빌드 상태 ----------
// state.build[캐릭터 id] = { talent, grade, soul: { id, lv, star }, gear: { <부위>: { id, lv } } }
// 비어 있으면 최대(사용자 12-08: 최대 스탯 기준). 조율은 기본 0(중복 획득이라 최대가 기본이 아님).
// 레벨 상한 개방(hero_rank 突破)의 attribute 칸은 게임 화면 값에 안 들어가 계산에서 뺐다(12-09, 아래 2번).
// 사용자 12-09: 이 게임에서 '돌파'라 부르는 건 조율이다 → 화면에 '돌파'라는 말을 쓰지 않는다.
export function resolveBuild(charId, b = {}, D = DATA) {
  const g = D.growth?.[charId];
  const clamp = (v, max, def) => (Number.isInteger(v) && v >= 0 && v <= max ? v : def);
  const rankMax = g?.rank?.length ?? 0, talentMax = g?.talent?.length ?? 0, gradeMax = g?.grades?.length ?? 0;
  return {
    rank: rankMax,
    talent: clamp(b.talent, talentMax, talentMax),
    grade: clamp(b.grade, gradeMax, 0),
    soul: b.soul?.id ? { id: b.soul.id, lv: b.soul.lv ?? null, star: b.soul.star ?? null } : null,
    gear: b.gear ?? {},
    max: { rank: rankMax, talent: talentMax, grade: gradeMax },
  };
}

// 장비 품급(1~5): 주 스탯 × 1.6·1.7·1.8·1.9·2.0, 0 쪽으로 자름(게임 표 accessory_quality 提升属性比例 6000~10000,
// 문서 7.3·예제 7.8-ex1: 무기 공격력 15% → 5단계 30%). 비어 있으면 5(최대 스탯 기준)
export const GEAR_Q = [1.6, 1.7, 1.8, 1.9, 2.0];
export const GEAR_Q_NAME = ["초보", "숙련", "정예", "영웅", "전설"]; // 新手·进阶·精良·史诗·传奇. 게임 "장비 주요 속성 보너스" +60~100%(사용자 12-09)
export const gearQLabel = (q) => `${GEAR_Q_NAME[q - 1]} +${Math.round((GEAR_Q[q - 1] - 1) * 100)}%`;
export const gearQ = (pick) => (Number.isInteger(pick?.q) && pick.q >= 1 && pick.q <= 5 ? pick.q : 5);
export function gearMainV(stat, v, q) {
  if (!v) return v;
  const Q = GEAR_Q[q - 1];
  return isPct(stat) ? Math.trunc(Math.round(v * 10000) * Q + 1e-6) / 10000 : Math.trunc(v * Q + 1e-6);
}

// 영자 성급 강화 단계(0 ~ 스킬 단계 수 - 1). 비어 있으면 최대
export const soulStarMax = (so) => Math.max(0, (so?.skill?.v?.length ?? 1) - 1);
// 영자 스킬 문장: {0}·{1}에 성급 단계의 값을 넣는다(soul.json skill.text, tools/build_v03.py)
export const soulSkillText = (so, star) => (so.skill.text ?? so.skill.text_zh ?? "").replace(/\{(\d)\}/g, (_, i) => so.skill.v[star]?.[i] ?? "?");
export const soulStar = (so, v) => (Number.isInteger(v) && v >= 0 && v <= soulStarMax(so) ? v : soulStarMax(so));

// 별의 은총 룬이 더하는 스킬 레벨. 룬 runeSkill "칸#레벨"의 칸 0~3 = 일반 공격·액티브·궁극·패시브(驭仙风 같은 4번째 칸)
// 게임 화면으로 확인(12-09, 도산소옥 은총 3단계 + 4단계 룬 4개: 일반 Lv.1»4, 액티브 1»3, 궁극 1»2, 패시브 1»4 — 표 합과 같음)
export const SKILL_UP_SLOT = { normal: 0, battle: 1, ultimate: 2, link: 3 };
// 캐릭터·은총 단계마다 같은 값이라 캐시(흐름표가 행동마다 여러 번 부름)
const skillUpCache = new Map();
export function talentSkillUp(charId, b = {}, D = DATA) {
  const g = D.growth?.[charId];
  const n = resolveBuild(charId, b, D).talent;
  const key = `${charId}:${n}`;
  const hit = skillUpCache.get(key);
  if (hit && hit.g === g) return hit.out;
  const out = {};
  for (const t of g?.talent?.slice(0, n) ?? []) for (const [k, v] of Object.entries(t.skillUp ?? {})) out[k] = (out[k] ?? 0) + v;
  skillUpCache.set(key, { g, out });
  return out;
}

// 키보 호감도 단계(0~10). 비어 있으면 최대
export const kiboBondMax = (D = DATA) => D.kiboBond?.levels?.length ?? 0;
// 원천맥(源脉) 단계 = pet_starsoul 그룹 1~6. n단계 = 1~n−1그룹을 마친 누적, 특기 Lv = min(n, 5).
// 그룹 2·3·4·5는 키보 Lv.50·60·70·80에서 풀림 → 지금 버전(키보 Lv.70) 끝 = 5단계(4그룹까지, 공 +350),
// 표의 끝 = 6단계(전부 완료, 공 +450·치명 +33.75%·파괴치 +25 — 문서 7.4 「满源脉」과 같음). 비어 있으면 5
export const KIBO_SS_MAX = 6, KIBO_SS_DEFAULT = 5;
export const kiboSS = (b = {}) => (Number.isInteger(b?.kiboSS) && b.kiboSS >= 1 && b.kiboSS <= KIBO_SS_MAX ? b.kiboSS : KIBO_SS_DEFAULT);
// 키보 레벨(지금 게임 최대 70)과 잠재력: 능력치마다 1~9단계, 배율 80·90·100·110·120·130·140·150·165%,
// 치명타율은 더하기 0·0.5·1·2·4·8·12·14·18.2%(apc kibo_potentials). 게임 화면 등급 D=3·C=4·B=5·A=6·S=7단계
// (사파호른 Lv.59 상세 능력치 흰 숫자 6개로 확인, 12-09). 8·9단계 = SS·SSS(아카 표 대조 12-10), 1·2단계 글자는 모름
export const KIBO_LV_MAX = 100, KIBO_LV_DEFAULT = 70;
export const kiboLv = (b = {}) => (Number.isInteger(b?.kiboLv) && b.kiboLv >= 1 && b.kiboLv <= KIBO_LV_MAX ? b.kiboLv : KIBO_LV_DEFAULT);
export const KIBO_POT = [0.8, 0.9, 1.0, 1.1, 1.2, 1.3, 1.4, 1.5, 1.65];
export const KIBO_POT_CRIT = [0, 0.005, 0.01, 0.02, 0.04, 0.08, 0.12, 0.14, 0.182];
export const KIBO_POT_GRADE = ["1", "2", "D", "C", "B", "A", "S", "SS", "SSS"]; // SSS = 9단계: 아카 「키보 종족별 기본 능력치 도감」(Lv.70 올 SSS) 표와 ×1.65·치명 +18.2% 정확히 맞음(12-10)
const potLv = (b, k) => { const x = b?.kiboPot?.[k]; return Number.isInteger(x) && x >= 1 && x <= 9 ? x : 3; };
export const kiboPotLv = potLv;
// 흰 숫자(레벨 기본값 × 잠재력) — 게임 키보 "상세 능력치"의 흰 부분
export function kiboWhite(kf, D, b) {
  const lv = kiboLv(b), c = D.kiboFx?.curve?.[lv];
  if (!kf?.tv || !c) return null;
  const [ca, cd, ch, cc, co, cb] = c, t = kf.tv, p = (k) => KIBO_POT[potLv(b, k) - 1];
  return { atk: t.atk * ca / 10000 * p("atk"), def: t.def * cd / 10000 * p("def"), hp: t.hp * ch / 10000 * p("hp"),
    over: t.over * co / 10000 * p("over"), brk: t.brk * cb / 10000 * p("brk"), crit: t.crit * cc / 10000 + KIBO_POT_CRIT[potLv(b, "crit") - 1] };
}
// 캐릭터 호감도 Lv0~10(hero_favorability_info, 모든 캐릭터 같음). 비어 있으면 최대
export const favorMax = (D = DATA) => D.account?.favor?.levels?.length ?? 0;
export const favorLv = (b = {}, D = DATA) => (Number.isInteger(b?.favor) && b.favor >= 0 && b.favor <= favorMax(D) ? b.favor : favorMax(D));
// 계정 공용 버프(빌드마다 state.acct): { food: { atk, def, heal: 요리 id }, survey: { atk, def, hp }, totem: { <키>: Lv } }
export const TOTEM_MAX = 15;
export const totemLv = (acct, key) => { const x = acct?.totem?.[key]; return Number.isInteger(x) && x >= 0 && x <= TOTEM_MAX ? x : 0; };
export function accountLines(acct, D = DATA) {
  const A = D.account, out = [];
  if (!A || !acct) return out;
  for (const g of ["atk", "def", "heal"]) {
    const f = A.food?.find((x) => x.id === acct.food?.[g]);
    for (const x of f?.stats ?? []) out.push({ from: `요리 ${f.name}`, stat: x.stat, v: x.v });
  }
  for (const [k, name] of [["atk", "공격력"], ["def", "방어력"], ["hp", "HP"]]) {
    const v = Number(acct.survey?.[k]) || 0;
    if (v > 0) out.push({ from: "키보 도감 조사", stat: k, v });
  }
  for (const t of A.totem ?? []) {
    const lv = totemLv(acct, t.key);
    if (lv) out.push({ from: `${t.name} Lv.${lv}`, stat: t.stat, v: t.v[lv - 1] });
  }
  return out;
}
export const kiboBondLv = (b = {}, D = DATA) => (Number.isInteger(b?.kiboBond) && b.kiboBond >= 0 && b.kiboBond <= kiboBondMax(D) ? b.kiboBond : kiboBondMax(D));

// ---------- 스탯 합치기 ----------
// 돌려주는 것: { has: 기본 스탯이 있는지, stats: {키: 값}, lines: [{ from, stat, v }], notes: [문장], party: [파티 효과] }
// preview: "최대치 가정"(build.allFx) 미리보기 — 스탯 창에 보이는 숫자만. 흐름표 계산(preview 없음)에는 안 들어간다

// 장비 옵션 eid·레벨 → 그 레벨의 고유 옵션 칸(문장·효과). 모든 장비에서 모은다
const OPT_AT = new WeakMap();
function optAt(gear, eid, lv) {
  let m = OPT_AT.get(gear);
  if (!m) {
    m = new Map();
    for (const it of gear.items ?? []) for (const u of it.unique ?? []) if (u.eid && !m.has(`${u.eid}:${u.lv}`)) m.set(`${u.eid}:${u.lv}`, u);
    OPT_AT.set(gear, m);
  }
  return m.get(`${eid}:${lv}`);
}

export function charStats(ch, build, kibo, D = DATA, preview = false, acct = null) {
  // base: 1단계 기본 풀(레벨·상한 개방·은총·조율 3·5단계 정수·영자 주 스탯) — 퍼센트 증가가 이 풀에만 붙는다(finalStats)
  // fx: 조건이 붙은 효과(출처마다 문장 하나). build.allFx(스탯 창 "전부 반영")이면 fxParse로 숫자를 뽑아 넣는다
  const out = { has: false, stats: {}, base: {}, lines: [], notes: [], party: [], fx: [], skillLv: 0, skillUp: {} };
  const add = (from, stat, v, pool) => {
    if (!v) return;
    out.stats[stat] = (out.stats[stat] ?? 0) + v;
    if (pool === "base") out.base[stat] = (out.base[stat] ?? 0) + v;
    out.lines.push({ from, stat, v });
  };
  const addAttrs = (from, attrs, pool) => { for (const [id, v] of Object.entries(attrs ?? {})) add(from, ...fromAttrId(Number(id), v), pool); };
  const addEffects = (from, effects) => {
    const pend = [];
    for (const e of effects ?? []) {
      if (e.always && e.stat && !e.party) add(from, e.stat, e.v);
      else pend.push(e);
    }
    // 한 출처의 문장 조각(쉼표로 잘린 "(15초 지속" + "최대 3회 중첩 가능)")은 다시 이어 붙인다
    if (pend.length) out.fx.push({ from, text: pend.map((e) => e.text).join(", "), party: pend.some((e) => e.party) });
  };
  const b = resolveBuild(ch.id, build, D);
  const g = D.growth?.[ch.id];

  // 1) 캐릭터 기본값(최대 레벨)
  if (g?.base) { out.has = true; addAttrs(`Lv.${g.maxLevel ?? "최대"} 기본`, g.base, "base"); }
  // 2) 레벨 상한 개방(Lv.100이면 5번 다)·별의 은총(고른 단계까지)
  // 레벨 상한 개방(hero_rank)의 attribute는 안 넣는다(12-09): 문서 골든 1.11-ex4의 게임 화면 흰 공격력 1583
  //   = Lv.100 기본 635 + 임계 120 + 별의 은총 224 + 영자 604 — hero_rank 공격력 19×5·치명·마법 방어는 빠져 있다.
  // 은총 룬의 스킬 레벨: skillUp 칸 0~3 = hero.skillSystem 순서(일반공격·액티브·궁극·연계, docs/데이터.md)
  g?.talent?.slice(0, b.talent).forEach((t, i) => {
    addAttrs(`별의 은총 ${i + 1}`, t.attrs, "base"); out.skillLv += t.skillLv ?? 0;
    for (const [k, v] of Object.entries(t.skillUp ?? {})) out.skillUp[k] = (out.skillUp[k] ?? 0) + v;
  });
  // 3) 조율: 효과 문장(풀린 것만 스탯으로)
  // 표에 속성(attrs)이 있는 단계는 그 숫자를 그대로, 없는 단계는 문장 풀이(effects)
  g?.grades?.slice(0, b.grade).forEach((t, i) => {
    if (t.attrs && Object.keys(t.attrs).length) addAttrs(`조율 ${i + 1}`, t.attrs, "base");
    else addEffects(`조율 ${i + 1}`, t.effects ?? [{ text: t.text }]);
  });

  // 4) 장비: 주 스탯(강화 레벨 × 품급), 고정 스탯, 고유 옵션(별 단계), 세트 효과
  const sets = new Map(), opts = new Map();
  for (const [slot, pick] of Object.entries(b.gear)) {
    const it = D.gear?.items?.find((x) => x.id === pick?.id);
    if (!it) continue;
    const lv = Math.min(pick.lv ?? it.maxLv, it.maxLv);
    const tag = `${D.gear.slotName?.[slot] ?? slot} ${it.name}`;
    const q = gearQ(pick);
    for (const m of [it.main ?? []].flat()) add(`${tag} 주 스탯 +${lv} · ${gearQLabel(q)}`, m.stat, gearMainV(m.stat, m.v[lv], q)); // 주 스탯은 여러 개일 수 있다
    for (const f of it.fixed ?? []) add(`${tag} 고정`, f.stat, f.v);
    // 옵션은 칸(slot)마다 별 단계가 오를수록 레벨이 오른다 → 칸마다 고른 별 이하 중 가장 높은 것 하나.
    // 같은 옵션(eid)은 장비끼리 레벨을 더해 그 레벨 값 하나만(gear.json entries, 아래 opts)
    const star = pick.star ?? Infinity, best = new Map();
    for (const u of it.unique ?? []) if (u.star <= star && !(best.get(u.slot)?.star > u.star)) best.set(u.slot, u);
    for (const u of best.values()) {
      const E = u.eid && D.gear.entries?.[u.eid];
      if (!E) { addEffects(`${tag} 고유`, u.effects ?? [{ text: u.text }]); continue; }
      const o = opts.get(u.eid) ?? { E, lv: 0, parts: [], u };
      o.lv += u.lv;
      o.parts.push(`${D.gear.slotName?.[slot] ?? slot} Lv.${u.lv}`);
      opts.set(u.eid, o);
    }
    if (it.set) sets.set(it.set, (sets.get(it.set) ?? 0) + 1);
  }
  for (const { E, lv, parts, u } of opts.values()) {
    const L = Math.min(lv, E.max), from = `장비 옵션 ${E.name} Lv.${L}${lv > E.max ? `(합 ${lv}, 최대)` : ""} = ${parts.join(" + ")}`;
    if (E.stats) for (const x of E.stats) add(from, x.stat, x.v[L - 1]);
    else {
      // 조건부 옵션: 합친 레벨 L의 문장을 다른 장비에서 찾아 쓴다(같은 eid·lv면 같은 문장). 없으면 장비 하나 기준
      let uL = L === u.lv ? u : optAt(D.gear, u.eid, L);
      // 그 레벨 장비가 없어도 표에 레벨별 값(params)이 있으면 문장 속 숫자만 바꾼다(절체절명 2%→7.5% 등)
      const p0 = E.params?.[u.lv - 1], pL = E.params?.[L - 1];
      if (!uL && p0 && pL) {
        const f = (x) => `${Math.round(Number(x) * 1000) / 10}%`, t = u.text.replace(f(p0), f(pL));
        if (t !== u.text) uL = { text: t };
      }
      addEffects(uL ? from : `${from} (조건부 — Lv.${L} 문장이 없어 장비 하나 기준)`, (uL ?? u).effects ?? [{ text: (uL ?? u).text }]);
    }
  }
  for (const [setId, n] of sets) {
    const s = D.gear?.sets?.find((x) => x.id === setId);
    for (const bonus of s?.bonus ?? []) if (n >= bonus.n) addEffects(`${s.name} ${bonus.n}세트`, bonus.effects ?? [{ text: bonus.text }]);
  }

  // 5) 영자: 주 스탯(레벨), 스킬(단계)
  const so = b.soul && D.soul?.items?.find((x) => x.id === b.soul.id);
  if (so) {
    const lv = Math.min(b.soul.lv ?? so.maxLv, so.maxLv);
    for (const [stat, vs] of Object.entries(so.main ?? {})) add(`영자 ${so.name} Lv.${lv}`, stat, vs[lv - 1], "base");
    // 성급 강화 0~4단계 = 영자 스킬 Lv.1~5 (soulessence_grade: grade → skillLv, 77개 모두 같음)
    const star = soulStar(so, b.soul.star);
    // 스킬은 적용 직업(so.role, 없으면 모든 직업)이 맞을 때만. 조건 없는 효과(skill.stat)는 계산에 넣고, 나머지는 문장으로
    if (so.skill) {
      const from = `영자 ${so.name} 스킬 Lv.${star + 1}`;
      if (so.role && ch.role && so.role !== ch.role) out.notes.push(`${from}: 직업이 달라 효과 없음`);
      else if (so.skill.stat) add(from, so.skill.stat, so.skill.raw[star]);
      else out.fx.push({ from, text: soulSkillText(so, star) });
    }
  }

  // 6) 키보: 장착 캐릭터에게 주는 것(스탯·특성). 키보 자신에게만 걸리는 건 데이터에서 빼 둔다(기획 7절)
  //    호감도 Lv1~10(pet_favorability.levelEffectHero): 공격력 +10·방어 +2·HP +40·초월 강도 +5 × Lv, 2단계 정수(%에 안 커짐)
  //    순서(문서 3절): 캐릭터 호감도까지 넣은 2단계 스탯을 키보가 물려받고(kiboToCarrier), 그 뒤에 키보 호감도 보너스
  const fv = favorLv(build, D), fr = D.account?.favor?.levels?.find((x) => x.lv === fv);
  for (const [stat, v] of Object.entries(fr?.stats ?? {})) add(`캐릭터 호감도 Lv.${fv}`, stat, v);
  if (kibo) kiboToCarrier(ch, build, kibo, D, out, add);
  if (kibo) {
    const lv = kiboBondLv(build, D);
    const row = D.kiboBond?.levels?.find((x) => x.lv === lv);
    for (const [stat, v] of Object.entries(row?.stats ?? {})) add(`키보 호감도 Lv.${lv}`, stat, v);
  }
  if (kibo?.effects) addEffects(`키보 ${kibo.name_ko ?? kibo.name_zh ?? kibo.id}`, kibo.effects);

  // 6.5) 캐릭터 호감도(위, 2단계 정수: 공격력·HP) + 계정 공용 버프(요리·키보 도감·하우징 토템). 정수는 %에 안 커진다
  for (const x of accountLines(acct, D)) add(x.from, x.stat, x.v);

  // 7) 조건부 효과: "전부 반영"이면 조건이 다 맞고 중첩도 꽉 찼다고 보고 넣는다
  for (const g of out.fx) {
    g.got ??= fxParse(g.text);
    if (build?.allFx && preview) for (const x of g.got) add(`${g.from} (최대치 가정)`, x.stat, x.v);
  }
  return out;
}

// ---------- 키보 → 장착 캐릭터 ----------
// 키보 스탯(추정) = Lv.100 기본(template_value) + 원천맥 단계 누적 + 호감도로 물려받는 캐릭터 최종 스탯(9~18%).
// 잠재력·인자는 개체마다 달라 뺀다. 특기 버프 "키보 공격력 100당 +x%, 최대 y%"는 이 값으로 계산한다.
// 늘 붙는 특성(always)은 바로 넣고, 특기·조건부 특성은 조건부 효과(fx)로 넣는다("전부 반영"을 켜면 계산).
// 각인 얻기·쓰기는 out.kibo에 적어 둔다(흐름표 반영은 다음 단계).
const WHO_KO = { all: "아군 전체", partner: "파트너(장착 캐릭터)", enemy: "적" };
const KIBO_PER_KO = { atk: "공격력", def: "방어력", hp: "최대 HP", over: "초월 강도", crit: "치명타율" };
export function kiboBuffValue(bf, ks) {
  let v = bf.v;
  if (bf.per) v = Math.min(bf.per.cap, v + Math.floor(((bf.per.base ? ks?.base : ks)?.[bf.per.stat] ?? 0) / bf.per.n + 1e-9) * bf.per.v);
  return v * (bf.stacks ?? 1);
}
// 이 버프가 이 캐릭터에게 걸리나: 속성 조건(X 속성 아군)이 맞아야 한다
const charEls = (ch) => String(ch.element ?? "").split(/[、,\s]+/).filter(Boolean);
export const kiboBuffHits = (bf, ch) => bf.who !== "el" || charEls(ch).includes(bf.el);
const buffKeys = (bf) => (bf.els?.length ? bf.els.map((e) => `${bf.stat === "taken" ? "taken" : "amp"}:${e}`) : [bf.stat]);
export function kiboBuffText(bf, ks) {
  const who = bf.who === "el" ? `${EL_KO[bf.el]} 속성 아군` : WHO_KO[bf.who];
  const name = bf.els?.length ? `${bf.els.map((e) => EL_KO[e]).join("·")} 속성 ${bf.stat === "taken" ? "받는 피해" : "피해"}`
    : bf.stat === "taken" ? "받는 피해" : statName(bf.stat);
  const p = (x) => `${Math.round(x * 1000) / 10}%`;
  let t = `${who} ${name} +${p(bf.v)}`;
  if (bf.per) t += ` (키보 ${bf.per.base ? "기본 " : ""}${KIBO_PER_KO[bf.per.stat]} ${bf.per.stat === "crit" ? p(bf.per.n) : bf.per.n}당 +${p(bf.per.v)}, 최대 ${p(bf.per.cap)})`;
  if (bf.stacks > 1) t += `, 최대 ${bf.stacks}중첩`;
  if (bf.per || bf.stacks > 1) t += ` → ${p(kiboBuffValue(bf, ks))}`;
  return t;
}
function kiboToCarrier(ch, build, kibo, D, out, add) {
  const kf = D.kiboFx?.items?.[kibo.id];
  if (!kf) return;
  const stage = kiboSS(build);
  const bond = D.kiboBond?.levels?.find((x) => x.lv === kiboBondLv(build, D));
  const cf = out.has ? finalStats(out) : null;
  // 원천맥 n단계 = 앞 단계(1 ~ n−1)를 마친 누적 스탯. 1단계는 0(사파호른 특기 Lv.1 상세 능력치에 원천맥 몫이 없음, 12-09)
  const ss = stage >= 2 ? D.kiboFx.starsoul?.[kf.ss]?.[stage - 2] ?? {} : {};
  const inh = bond?.inherit ?? 0;
  // 인자(build.kiboDna = { innate, normal: [4칸], special }): 키보 자신의 스탯(self)과 캐릭터·아군·적에게 거는 것(buffs)
  const dnaSel = kiboDnaList(build, D);
  const self = {};
  for (const d of dnaSel) for (const x of d.self ?? []) if (!x.cond) self[x.stat] = (self[x.stat] ?? 0) + x.v;
  const sv = (k) => self[k] ?? 0;
  // 키보 스탯: 게임 키보 화면 값(build.kiboStats)을 넣었으면 그것, 없으면 추정
  //   추정 = (Lv.100 기본 + 원천맥 + 인자 정수) × (1 + 인자 %) + 호감도로 물려받는 캐릭터 스탯(9~18%, 공·방·HP만, 내림 — 문서 3절 Step 3·예제 7.4.3)
  // 흰 숫자 = 레벨 기본값 × 잠재력(정확), 초록 = 원천맥 + 인자 + 호감도로 물려받는 캐릭터 스탯(추정)
  const w = kiboWhite(kf, D, build);
  const est = w ? {
    atk: (w.atk + (ss.atk ?? 0) + sv("atk")) * (1 + sv("atkPct")) + Math.floor(inh * (cf?.atk ?? 0) + 1e-6),
    def: (w.def + (ss.def ?? 0) + sv("def")) * (1 + sv("defPct")) + Math.floor(inh * (cf?.def ?? 0) + 1e-6),
    hp: (w.hp + (ss.hp ?? 0) + sv("hp")) * (1 + sv("hpPct")) + Math.floor(inh * (cf?.hp ?? 0) + 1e-6),
    over: (w.over + (ss.over ?? 0) + sv("over")) * (1 + sv("overPct")),
    crit: w.crit + (ss.crit ?? 0) + sv("crit"),
    brk: w.brk + (ss.brk ?? 0), // 원천맥 강인성 파괴치(최대 +25)는 잠재력 배율을 안 받음(optimizer pet-pulse-stage)
  } : null;
  const ov = build?.kiboStats ?? {};
  const ks = est ? Object.fromEntries(Object.entries(est).map(([k, x]) => [k, Number.isFinite(ov[k]) ? ov[k] : x])) : null;
  if (ks) {
    ks.est = est;
    ks.white = w;
    // 기본 스탯(1단계 = 레벨 × 잠재력 + 원천맥, 문서 2.2) — 특기 "본 키보의 기본 초월 강도 100pt당"(基础超限强度)이 이 값을 본다
    ks.base = { atk: w.atk + (ss.atk ?? 0), def: w.def + (ss.def ?? 0), hp: w.hp + (ss.hp ?? 0), over: w.over + (ss.over ?? 0),
      crit: w.crit + (ss.crit ?? 0), brk: w.brk + (ss.brk ?? 0) };
    ks.manual = Object.keys(ov).filter((k) => Number.isFinite(ov[k]));
    // 키보 화면에 없는 값(치명타 피해·속성 피해 등)은 입력과 상관없이 인자에서
    ks.extra = { critDmg: sv("critDmg"), pen: sv("pen"), dmg: sv("dmg"), ampAll: sv("ampAll"), overCrit: sv("overCrit") + (ss.overCrit ?? 0),
      amp: Object.fromEntries(Object.entries(self).filter(([k]) => k.startsWith("amp:")).map(([k, x]) => [k.slice(4), x])) };
  }
  const name = kibo.name_ko ?? kf.name_ko ?? kibo.name_zh ?? kibo.name ?? kibo.id;
  // onUse: 특기를 쓰면 붙는 버프(특기 버프 + 특기로 켜지는 특성). 흐름표에서 특기 단계 다음부터, 쓴 횟수만큼 중첩
  // party: 늘 붙는 "아군 전체·속성 아군·적" 효과 — 흐름표에서 파티의 다른 캐릭터에게도(kiboPartyStats, 12-10)
  out.kibo = { id: kibo.id, owner: ch.id, name, stage, ks, inherit: inh, traits: [], special: null, onUse: [], party: [] };
  const put = (from, bfs, always) => {
    if (always) for (const bf of bfs) if (bf.who === "all" || bf.who === "el" || bf.who === "enemy") out.kibo.party.push({ from, bf });
    const hit = bfs.filter((bf) => kiboBuffHits(bf, ch));
    if (!hit.length) return;
    const got = hit.flatMap((bf) => buffKeys(bf).map((stat) => ({ stat, v: kiboBuffValue(bf, ks), stacks: bf.stacks ?? 1 })));
    if (always) for (const x of got) add(from, x.stat, x.v);
    else out.fx.push({ from, text: hit.map((bf) => kiboBuffText(bf, ks)).join(" / "), got });
  };
  for (const t of kf.traits ?? []) {
    const tn = t.name_ko ?? t.name;
    out.kibo.traits.push({ name: tn, zh: t.name, text: t.text, buffs: t.buffs });
    put(`키보 ${name} 특성 「${tn}」`, t.buffs.filter((bf) => bf.always), true);
    put(`키보 ${name} 특성 「${tn}」`, t.buffs.filter((bf) => !bf.always && !bf.onSpecial), false);
    t.buffs.forEach((bf, j) => { if (bf.onSpecial) out.kibo.onUse.push({ id: `t${j}:${t.name}`, from: `키보 특성 「${tn}」`, bf }); });
  }
  out.kibo.dna = dnaSel;
  for (const d of dnaSel) {
    const from = `키보 인자 「${d.ko ?? d.zh}」`;
    put(from, d.buffs.filter((bf) => bf.always), true);
    put(from, d.buffs.filter((bf) => !bf.always && !bf.onSpecial), false);
    d.buffs.forEach((bf, j) => { if (bf.onSpecial) out.kibo.onUse.push({ id: `d${j}:${d.id}`, from, bf }); });
  }
  const sp = kf.special, L = sp?.levels?.[Math.min(stage, sp.levels.length) - 1];
  if (L) {
    out.kibo.special = { name: sp.name_ko ?? sp.name, zh: sp.name, lv: Math.min(stage, sp.levels.length), text: sp.text, ...L };
    L.buffs.forEach((bf, j) => out.kibo.onUse.push({ id: `s${j}`, from: `키보 특기 「${out.kibo.special.name}」`, bf }));
  }
}

// 흐름표: 특기를 n번 쓴 뒤 이 캐릭터(target)가 받는 스탯. kibo = 키보 주인의 cs.kibo, n = 그때까지 쓴 횟수
export function kiboUseStats(kibo, n, target) {
  if (!kibo || !n) return [];
  return kibo.onUse.filter(({ bf }) => kiboBuffHits(bf, target) && (bf.who !== "partner" || target.id === kibo.owner))
    .flatMap(({ bf, from }) => buffKeys(bf).map((stat) => ({
      stat, from, v: kiboBuffValue({ ...bf, stacks: 1 }, kibo.ks) * Math.min(n, bf.stacks ?? 1) })));
}
// 흐름표: 다른 캐릭터의 키보가 늘 주는 파티 효과(특성·인자 "아군 전체"·"X 속성 아군"·적 디버프). 주인은 이미 스탯에 들어 있어 뺌.
// 아카 12-09(소흑소백·흑백무안): 다른 키보의 같은 버프는 따로 들어가 중첩 → 키보마다 더함
export function kiboPartyStats(kibo, target) {
  if (!kibo?.party?.length || target.id === kibo.owner) return [];
  return kibo.party.filter(({ bf }) => kiboBuffHits(bf, target))
    .flatMap(({ bf, from }) => buffKeys(bf).map((stat) => ({ stat, from, v: kiboBuffValue(bf, kibo.ks) })));
}
// 강인도(架势) 피해: 행동 계수 × 강인성 파괴치 × (1 + 아머 파괴 효율). 적 쪽 배율(받는 효율·레벨 차)은 1로 본다.
// 『蓝原数据机制导论』 §5.1(optimizer formulas-spec). coef = break.json 값(이 행동 전체, 일반공격 콤보는 1타 몫)
export const breakDamage = (coef, f) => (coef && f ? coef * (f.brk ?? 0) * (1 + (f.brkEff ?? 0)) : 0);

// 키보가 주는 피해용 스탯(키보 추정 스탯. 치명타 피해는 기본 150%로 봄)
export function kiboFinal(ks) {
  if (!ks) return null;
  const x = ks.extra ?? {};
  return { atk: ks.atk, def: ks.def, hp: ks.hp, over: ks.over, crit: ks.crit, critDmg: 1.5 + (x.critDmg ?? 0), dmg: x.dmg ?? 0,
    pen: x.pen ?? 0, overCrit: x.overCrit ?? 0, overDmg: 0, ampAll: x.ampAll ?? 0, taken: 0, takenAll: 0, amp: { ...(x.amp ?? {}) },
    kdmg: {}, kmult: {}, takenEl: {}, brk: ks.brk ?? 0, brkEff: 0 };
}
// 고른 인자(선천 1 + 일반 4칸 + 플래티넘 1). build.kiboDna = { innate, normal: [...], special }
// 게임 화면(12-09): 선천 1 + 인자 최대 7칸. 반짝 키보(sel.shiny)는 그중 한 칸이 플래티넘 인자(종족 목록에서 하나)
export const KIBO_DNA_SLOTS = 7;
export const kiboDnaSlots = (sel = {}) => (sel.shiny ? KIBO_DNA_SLOTS - 1 : KIBO_DNA_SLOTS);
export function kiboDnaList(build, D = DATA) {
  const sel = build?.kiboDna ?? {};
  return [sel.innate, ...(sel.normal ?? []).slice(0, kiboDnaSlots(sel)), sel.shiny ? sel.special : null].filter(Boolean)
    .map((id) => (D.kiboDna?.dna?.[id] ? { id, ...D.kiboDna.dna[id] } : null)).filter(Boolean);
}
// 스탯 몇 개를 더한 최종 스탯(흐름표 단계마다 붙는 키보 버프)
export function finalWith(cs, extra) {
  const stats = { ...cs.stats };
  for (const x of extra) stats[x.stat] = (stats[x.stat] ?? 0) + x.v;
  return finalStats({ ...cs, stats });
}

// ---------- 조건부 효과 문장 → 숫자 ----------
// 조율·장비 고유 옵션·세트·영자·키보의 한국어 문장에서 "스탯 +X%" / "스탯이 X% 증가"를 뽑는다.
// 뒤에 "최대 N회 중첩"이 오면 ×N. "~로 증가"(값 바꾸기)·감소·회복·"~에 해당" 피해는 안 읽는다.
// 행동에만 붙는 것: kdmg:<종류>(피해 증가)·kmult:<종류>(배율 증가). 종류 = normal 일반 공격, heavy 강공,
// battle 액티브, ultimate 궁극, link 패시브, chase 추가 공격. 적에게 거는 것: taken·taken:<속성>(적이 받는 피해)
const EL_ZH = Object.fromEntries(Object.entries(EL_KO).map(([z, k]) => [k, z]));
const KIND_KO = [["일반 공격", "normal"], ["강공", "heavy"], ["액티브 스킬", "battle"], ["궁극 스킬", "ultimate"], ["패시브 스킬", "link"], ["추가 공격", "chase"]];
const elsIn = (t) => [...t.matchAll(/(무|불|바람|땅|나무|얼음|물|번개|빛|어둠) 속성/g)].map((m) => EL_ZH[m[1]]);
const kindsIn = (t) => KIND_KO.filter(([k]) => t.includes(k)).map(([, v]) => v);
function fxStat(ph, unit) {
  const P = ph.trim();
  const last = P.split(/ 시 |때 |면 |뒤 |후 |동안 |의 |이 |가 /).pop(); // 스탯 이름 바로 앞 조각
  if (/키보 파트너가 주는|고정 피해|받는 치료/.test(P)) return [];
  if (/받는 .*피해$/.test(P)) {
    if (!/적/.test(P)) return [];
    if (/모든 속성/.test(P)) return ["takenAll"];
    const e = elsIn(P);
    return e.length ? e.map((x) => `taken:${x}`) : ["taken"];
  }
  if (/취약성$/.test(P)) return [];
  if (/초월 치명타율$/.test(P)) return ["overCrit"];
  if (/초월 (피해 )?강도$/.test(P)) return [unit === "pt" ? "over" : "overPct"];
  if (/초월 피해$/.test(P)) return ["overDmg"];
  if (/(일반 공격|강공)\S* ?치명타/.test(last)) return [];
  if (/치명타 피해( 증폭)?$/.test(P)) return ["critDmg"];
  if (/치명타율$/.test(P)) return ["crit"];
  if (/방어 관통$/.test(P)) return ["pen"];
  if (/방어력$/.test(P)) return /적/.test(P) || unit === "pt" ? [] : ["defPct"];
  if (/아머 파괴 효율$/.test(P)) return kindsIn(last).length ? [] : ["brkEff"];
  if (/에너지 회복 (속도|증폭)$/.test(P)) return ["energy"];
  if (/치료 (효과|보너스)$/.test(P)) return ["heal"];
  if (/공격력( 증폭)?$/.test(P)) return [unit === "pt" ? "atk" : "atkPct"];
  if (unit === "pt") return [];
  if (/피해 배율$/.test(P)) return kindsIn(P).slice(-1).map((k) => `kmult:${k}`);
  if (/피해( 증폭)?$/.test(P)) {
    if (/모든 속성|해당 속성/.test(P)) return ["ampAll"];
    const e = elsIn(last);
    if (e.length) return e.map((x) => `amp:${x}`);
    const k = kindsIn(last);
    return k.length ? k.map((x) => `kdmg:${x}`) : ["dmg"];
  }
  return [];
}
// 같은 문장은 같은 결과라 캐시(스탯 창·흐름표를 그릴 때마다 조건부 효과 수십 줄을 다시 읽지 않게)
const fxCache = new Map();
export function fxParse(text) {
  const t = String(text ?? "");
  if (!fxCache.has(t)) fxCache.set(t, fxParseRaw(t));
  return fxCache.get(t).map((x) => ({ ...x })); // 호출한 쪽이 고쳐도 캐시는 그대로
}
function fxParseRaw(t) {
  const NUM = /\+\s*(\d+(?:\.\d+)?)\s*(%|pt)|(?:이|가)\s*(?:\d+초간\s*)?(?:추가로\s*)?(\d+(?:\.\d+)?)\s*(%|pt)(?!\s*로)(?!\s*(?:감소|에 해당|만큼|이상|이하))/g;
  const hits = [];
  for (const m of t.matchAll(NUM)) {
    const head = t.slice(Math.max(0, m.index - 40), m.index);
    const ph = head.split(/[,.:()「」]/).pop();
    const v = Number(m[1] ?? m[3]), unit = m[2] ?? m[4];
    for (const stat of fxStat(ph, unit)) hits.push({ stat, v: unit === "%" ? v / 100 : v, at: m.index, end: m.index + m[0].length });
  }
  // 중첩: 이 숫자 뒤 ~ 다음 숫자 앞 사이의 "최대 N회 중첩" / "N회 중첩 가능"
  return hits.map((h, i) => {
    const next = hits.find((x) => x.at > h.at)?.at ?? t.length;
    const st = /(?:최대\s*(\d+)\s*회?\s*중첩|(\d+)\s*회\s*중첩\s*가능)/.exec(t.slice(h.end, next));
    const n = st ? Number(st[1] ?? st[2]) : 1;
    return { stat: h.stat, v: h.v * n, stacks: n };
  });
}

// ---------- 최종 스탯·피해 공식 ----------
// 출처: 커뮤니티 연구 문서 『蓝原数据机制导论』 v2.11(중국, PDF)을 정리한 azurpromilia-optimizer의
// data/overrides/formulas-spec.md(github.com/reimuprpr/azurpromilia-optimizer). 우리 클라이언트 표에는
// 이 집계 공식이 없다(C# 코드 쪽). 문서의 예제 21개로 검증됐다고 함 — 게임 화면과 맞춰 볼 것. docs/데이터.md "공식".
//
// 스탯(2단계 면판): 최종 = 1단계 기본 풀 × (1 + 퍼센트 합) + 그 밖의 정수(장비 주·부 스탯 정수, 고유 옵션 정수 등)
//   1단계 기본 풀 = 레벨 기본 + 레벨 상한 개방 + 별의 은총 + 영자 주 스탯 + 조율 3·5단계 정수 → cs.base
//   초월 강도도 같은 꼴. 치명타율·치명타 피해는 기본(5%·150%)에 더하기.
export function finalStats(cs) {
  const s = cs.stats, v = (k) => s[k] ?? 0, b = (k) => cs.base?.[k] ?? 0;
  const pick = (pre) => Object.fromEntries(Object.entries(s).filter(([k]) => k.startsWith(pre)).map(([k, x]) => [k.slice(pre.length), x]));
  const two = (k, pk) => b(k) * (1 + v(pk)) + (v(k) - b(k));
  return {
    atk: two("atk", "atkPct"),
    def: two("def", "defPct"),
    hp: Math.trunc(two("hp", "hpPct")), // HP는 0 쪽으로 자름(문서 1.3)
    over: two("over", "overPct"),
    crit: v("crit"), critDmg: v("critDmg"), dmg: v("dmg"), pen: v("pen"), overCrit: v("overCrit"),
    brk: v("brk"), brkEff: v("brkEff"), // 강인성 파괴치·아머 파괴 효율(강인도 피해)
    overDmg: v("overDmg"), ampAll: v("ampAll"), taken: v("taken"), takenAll: v("takenAll"),
    // 행동별(kdmg·kmult)·적 속성별(taken:) 값: { 종류/속성: 값 }
    kdmg: pick("kdmg:"), kmult: pick("kmult:"), takenEl: pick("taken:"),
    // 속성 피해 증폭(51~60) — 장비 "X 속성 피해"(eldmg)도 같은 번호(58 등)라 같은 칸
    amp: Object.entries(s).reduce((m, [k, x]) => {
      const e = k.startsWith("amp:") ? k.slice(4) : k.startsWith("eldmg:") ? k.slice(6) : null;
      if (e) m[e] = (m[e] ?? 0) + x;
      return m;
    }, {}),
  };
}

// 치명 기대값: 1 + 치명타율(0~100%) × (max(1, 치명타 피해) − 1) (문서 4.1의 7)
export const critFactor = (f) => 1 + Math.min(Math.max(f.crit, 0), 1) * (Math.max(f.critDmg, 1) - 1);

// 초월 강도 일반 피해 칸: 1 + 초월 강도 / 4000 (문서 4.1의 5). 초월 피해는 1 + 초월 강도 / 100 (overDamage)
export const masteryFactor = (f) => 1 + (f.over ?? 0) / 4000;

// ---------- 각인(조율 인장) 보유 효과 ----------
// 속성마다 0~5개, 파티 공용. 1개당 효과(5개면 5배). 출처 두 곳이 같은 숫자:
//   『蓝原数据机制导论』 6.1(optimizer formulas-spec), 아카라이브 「각인 보유 효과, 소모시 효과 정리」(12-02)
// 땅(아머 파괴 효율)·바람(궁극 에너지)·빛(5초마다 추가 피해)은 피해 계산에 안 들어가거나 시간 축이 없어 뺌. 얼음 = 방어 % 관통(적 계산)
export const MARK_MAX = 5;
const MARK_HOLD = {
  "火": { atkPct: 0.005 }, "水": { dmg: 0.004 }, "暗": { ampAll: 0.004 },
  "木": { overCrit: 0.002 }, "雷": { crit: 0.002, critDmg: 0.004 }, "冰": { pen: 0.003 },
};
export function markHold(pool = {}) {
  const h = { atkPct: 0, dmg: 0, ampAll: 0, overCrit: 0, crit: 0, critDmg: 0, pen: 0 };
  for (const [e, n] of Object.entries(pool)) for (const [k, x] of Object.entries(MARK_HOLD[e] ?? {})) h[k] += x * Math.min(n, MARK_MAX);
  return h;
}
// 아머 파괴 중 공통 배율(적 기본 1.5). 「맹렬한 추격」(parts의 q.taken)은 일반 피해에만 따로 곱한다(초월 제외, 문서 4.1의 12)
export const BREAK_MULT = 1.5;

// 각인 보유 효과를 얹은 스탯(전투 중 단계: 공격력 × (1 + 불 각인 %))
function withHold(f, h) {
  return { ...f, atk: f.atk * (1 + h.atkPct), crit: f.crit + h.crit, critDmg: f.critDmg + h.critDmg,
    overCrit: (f.overCrit ?? 0) + h.overCrit, dmg: f.dmg + h.dmg, ampAll: (f.ampAll ?? 0) + h.ampAll, pen: (f.pen ?? 0) + h.pen };
}

// ---------- 적(v0.4) ----------
// 문서 4.1의 2(방어)·3(속성 저항)·8(레벨 압제)·9(속성 상성)번, 7.1(적 방어 모델), 6.3(상성표).
//   적 방어력 = (500 + 5 × 적 레벨) × 방어 계수 × (1 − 방어력 감소)   ← 멧사 「가시」 등
//   방어 칸 = (500 + 5 × 공격하는 쪽 레벨) / (그 값 + 적 방어력 × (1 − 방어 % 관통))
//   속성 칸 = 1 + 속성 피해 증폭 − 적 속성 저항(일반 칸 앞에서 같이 더함)
//   레벨 압제 = 적이 1~110 높으면 0.96^차이(캐릭터·키보 → 몬스터, 압제가 켜진 적만)
//   상성 = 적 속성마다 유리 +0.25 / 불리 −0.25를 더해 1 + 합(속성 둘이면 둘 다 셈)
// 방어 계수(게임 표 template_value 속성 3, 등급별 중앙값): 보스 1.15 · 엘리트 1.00 · 일반 0.85. 적 표의 속성 저항(61~70)은 전부 0
// 빛 초월의 고정 피해(문서 4.3)는 방어·저항·압제·상성을 다 건너뛴다
export const ENEMY_ELS = ["火", "水", "冰", "风", "木", "地", "雷", "光", "暗"];
const COUNTER = {
  "火": ["冰", "木"], "水": ["火", "地"], "冰": ["木", "雷"], "风": ["冰", "地"], "木": ["水", "风"],
  "地": ["火", "雷"], "雷": ["水", "风"], "光": ["暗"], "暗": ["光"],
};
// 값은 사용자가 직접 넣는다(임의 조정). 참고 값은 화면 툴팁에만(ENEMY_REF)
// pressKibo: 키보 피해에도 레벨 압제(문서 4.1의 8번 "玩家/己方奇波 → 怪物". 게임 확인 못 함 → 사용자가 끌 수 있게)
export const ENEMY_DEFAULT = { lv: 100, def: 1.15, res: 0, red: 0, press: true, pressKibo: true, els: [] };
export const ENEMY_REF = ["참고(게임 표 template_value, 등급별 방어 계수 중앙값·범위)",
  "· 일반: 0.85 (0.60~1.10)", "· 엘리트: 1.00 (0.78~1.14)", "· 보스: 1.15 (0.10~1.25)",
  "적 표의 속성 저항은 전부 0%. 레벨 압제는 적 배치 대부분(1,253/1,271)에서 켜짐"].join("\n");
export const lvBase = (lv) => 500 + 5 * lv;
export const enemyDefOf = (en, defDown = 0) => lvBase(en.lv) * en.def * Math.max(0, 1 - defDown);
export function counterOf(el, els = []) {
  let c = 0;
  for (const t of els) {
    if (COUNTER[el]?.includes(t)) c += 0.25;
    else if (COUNTER[t]?.includes(el)) c -= 0.25;
  }
  return 1 + c;
}
// 속성 저항을 뺀 나머지(방어·압제·상성)를 곱한 값. ctx = { enemy, lv: 공격하는 쪽 레벨, defDown }
export function enemyMult(f, el, ctx) {
  const en = ctx?.enemy;
  if (!en) return 1;
  const a = lvBase(ctx.lv ?? 100);
  const def = enemyDefOf(en, ctx.defDown) * (1 - Math.min(Math.max((f.pen ?? 0) + (ctx.penUp ?? 0), 0), 1));
  const d = en.lv - (ctx.lv ?? 100);
  const press = en.press && d >= 1 && d <= 110 ? 0.96 ** d : 1;
  return (a / (a + Math.max(0, def))) * press * counterOf(el, en.els);
}
// 적 피해 감소(속성 22, 문서 4.1의 4번): 일반 칸에서 뺀다(1 + 피해 증가 − 피해 감소), −100%~95%
const redOf = (ctx) => (ctx?.enemy ? Math.min(Math.max(ctx.enemy.red ?? 0, -1), 0.95) : 0);
const resOf = (ctx) => (ctx?.enemy ? (ctx.enemy.res ?? 0) - (ctx.resDown ?? 0) : 0);

// 초월 뒤 15초 효과(문서 6.2, 층당 값). 흐름표에 시간 축이 없어 초월이 난 다음 단계부터 끝까지 건다.
// 같은 속성 초월이 또 나면 마지막 층수로 바꾼다. 물·어둠·땅 = 적에게(키보 피해에도), 번개 = 행동하는 캐릭터, 나무 = 캐릭터 전원
export const OVER_AFTER = { 水: { defDown: 0.005 }, 雷: { pen: 0.003 }, 暗: { resDown: 0.004 }, 木: { overPct: 0.006 }, 地: { brkEff: 0.002 } };
export function overAfter(marks) {
  const cur = {};
  return marks.map((m) => {
    const fx = {};
    for (const [e, n] of Object.entries(cur)) for (const [k, v] of Object.entries(OVER_AFTER[e])) fx[k] = (fx[k] ?? 0) + v * n;
    for (const h of m.overHits ?? []) if (OVER_AFTER[h.el]) cur[h.el] = Math.min(h.n, 5);
    return fx;
  });
}

// 한 단계의 일반(비초월) 피해. 문서 4.1 순서대로 곱한다(적 방어·저항·레벨 압제·상성은 enemyMult):
//   기준 스탯 × 배율 × 속성 칸(1 + 속성 피해 증폭) × 일반 칸(1 + 피해 증가 + 각인·버프 피해 증가)
//   × 초월 강도 칸(/4000) × 치명 기대값 × 받는 피해 증가(「맹렬한 추격」 등) × 아머 파괴 1.5
// parts = [{ el, v(배율), dmg(각인·버프 피해 증가), taken(받는 피해 증가), base: "atk"|"def"|"hp" }]
// ctx = { pool: 이 단계 때 각인 수, broken, kinds: 이 행동의 종류(["heavy"] 등, 조건부 효과의 강공 피해 증가 등이 붙는 곳),
//         enemy: 적(ENEMY_DEFAULT 꼴), lv: 공격하는 쪽 레벨, defDown: 적 방어력 감소 }
const sumOf = (obj, keys) => (keys ?? []).reduce((a, k) => a + (obj?.[k] ?? 0), 0);
// 적이 받는 피해(아카라이브 「받는 속성 피해 << 과연 고밸류 디버프일까?」 12-09 실측, 문서 4.1의 3·4):
//   "적이 받는 X/모든 속성 피해"는 적 속성 저항을 깎는 것이라 속성 칸(속성 피해 증폭)에 더하고,
//   속성 없는 "적이 받는 피해"는 적 피해 감소를 깎는 것이라 일반 칸(피해 증가)에 더한다.
//   따로 곱하는 건 아머 파괴 중 「맹렬한 추격」(속성 234, parts의 q.taken)뿐
const takenElOf = (f, el) => (f.takenAll ?? 0) + (f.takenEl?.[el] ?? 0);
export function stepDamage(parts, f0, ctx = {}) {
  const f = withHold(f0, markHold(ctx.pool));
  const brk = ctx.broken ? BREAK_MULT : 1;
  const kd = sumOf(f.kdmg, ctx.kinds), km = 1 + sumOf(f.kmult, ctx.kinds);
  return parts.reduce((a, q) => {
    const stat = { atk: f.atk, def: f.def, hp: f.hp }[q.base ?? "atk"] ?? f.atk;
    return a + stat * q.v * km
      * Math.max(0, 1 + (f.amp[q.el] ?? 0) + f.ampAll + takenElOf(f, q.el) - resOf(ctx))
      * Math.max(0, 1 + (q.dmg ?? 0) + f.dmg + kd + (f.taken ?? 0) - redOf(ctx))
      * masteryFactor(f) * critFactor(f) * (1 + (q.taken ?? 0)) * brk * enemyMult(f, q.el, ctx);
  }, 0);
}

// 초월 피해(각인 소모). 문서 4.2·6.2와 아카라이브 「딜계산 공식」(12-01)·「초월/각인 시스템 총정리」(12-08):
//   공격력 × 40% × 소모 각인 수 × 속성 칸 × 일반 칸 × 초월 치명(율은 초월 치명타율, 터지면 ×2)
//   × (1 + 초월 강도 / 100) × 아머 파괴 1.5(「맹렬한 추격」 제외). 일반 치명타·스킬 전용 피해 증가는 안 받는다
// 불은 6초 지속 피해(1초마다 공격력 10% × 각인 수, 6번)가 더 붙는다 — "초월" 꼬리표가 없어 초월 피해 증가(overDmg)는 안 받음(문서 4.2 표).
// 빛은 고정 피해(문서 4.3): 공격력 30% × 각인 수 × (1 + 초월 강도/4000) × 아머 파괴 1.5. 방어·속성·치명·적 칸을 다 건너뜀
// hits = [{ el, n, dmg(각인 효과 피해 증가) }]
export function overDamage(hits, f0, ctx = {}) {
  const f = withHold(f0, markHold(ctx.pool));
  const brk = ctx.broken ? BREAK_MULT : 1;
  // 초월 피해 증가(overDmg)는 일반 칸에 더한다(추정). 적이 받는 피해는 stepDamage와 같은 칸에 더한다(「맹렬한 추격」은 초월 제외)
  const zone = (el, dmg, tagged = true) => Math.max(0, 1 + (f.amp[el] ?? 0) + f.ampAll + takenElOf(f, el) - resOf(ctx))
    * Math.max(0, 1 + (dmg ?? 0) + f.dmg + (f.taken ?? 0) + (tagged ? f.overDmg ?? 0 : 0) - redOf(ctx))
    * (1 + Math.min(Math.max(f.overCrit, 0), 1)) * Math.max(1, 1 + (f.over ?? 0) / 100) * brk * enemyMult(f, el, ctx);
  const out = { burst: 0, burn: 0, light: 0 };
  for (const h of hits) {
    out.burst += f.atk * 0.4 * h.n * zone(h.el, h.dmg);
    if (h.el === "火") out.burn += f.atk * 0.1 * h.n * 6 * zone(h.el, h.dmg, false);
    if (h.el === "光") out.light += f.atk * 0.3 * h.n * masteryFactor(f) * brk;
  }
  out.total = out.burst + out.burn + out.light;
  return out;
}
