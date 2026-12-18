// 조율(돌파) 단계의 조건부 효과 — 손으로 정리한 흐름표 버프(사용자 12-09 "조율은 딜에 영향 크니 반영").
// 자동 문장 풀이(app.js textBuffDefs)가 발동 조건·중첩·대상을 틀리거나 못 읽는 것만 여기 적는다.
// 여기 적은 (캐릭터, 조율 단계)는 자동 풀이를 쓰지 않는다 → 그 단계의 효과는 전부 여기 있어야 한다(늘 붙는 배율 증가 포함).
// 형식은 web/skillbuffs.js와 같다 + grade(이 조율 단계부터). patch: 기존 스킬 버프(id)를 고침(set 덮어쓰기, addStats 더하기).
// skip: 그 단계 자동 풀이만 끄고 넣을 것 없음(에너지·쿨타임·생존 등 딜과 무관하거나 흐름표로 못 나타냄).
// on: { s: 스킬 칸, k: 행동 칸 } | { use: true } 각인 소모 | { over: true } 초월 피해 | { any: true } 아무 행동. always: 처음부터.
// need: 다른 버프 id가 켜져 있을 때만. 지속 시간은 흐름표에 시간 축이 없어 끝까지 유지.
const P = (stat, v) => ({ stat, v });
export const GRADE_BUFFS = {
  101003: [ // 한요요
    { grade: 1, id: "g1", label: "조율 1: 「불꽃」 폭발한 적이 받는 불 피해 +12%", to: "enemy", on: [{ s: 1, k: 3 }], stats: [P("taken:火", 0.12)], note: "24초" },
    { grade: 2, id: "g2", label: "조율 2: 액티브 배율 +8%", to: "self", always: true, stats: [P("kmult:battle", 0.08)] },
    { grade: 4, id: "g4", label: "조율 4: 궁극 배율 +10%", to: "self", always: true, stats: [P("kmult:ultimate", 0.1)] },
    { grade: 6, id: "g6", label: "조율 6: 궁극 명중 → 파티 불 피해 +16%", to: "party", on: [{ s: 3 }], stats: [P("amp:火", 0.16)], note: "24초" },
  ],
  101007: [ // 펭펭
    { grade: 1, id: "g1", label: "조율 1: 액티브 배율 +8%", to: "self", always: true, stats: [P("kmult:battle", 0.08)] },
    { grade: 4, id: "g4", label: "조율 4: 4단 일반 공격 명중 → 적이 받는 땅·불 피해 +2%/중첩", to: "enemy", on: [{ s: 1, k: 0, hit: 4 }], stack: 8,
      stats: [P("taken:地", 0.02), P("taken:火", 0.02)], note: "24초, 최대 8중첩" },
    { grade: 6, id: "g6", label: "조율 6: 궁극 마지막 타 → 땅 각인 +1·공격력 +15%", to: "self", on: [{ s: 3 }], gainMarks: [["地", 1]], stats: [P("atkPct", 0.15)], note: "24초" },
  ],
  101008: [ // 페페
    { grade: 1, id: "g1", label: "조율 1: 액티브 명중 → 적 방어 −20%·자신 공격력 +20%", to: "self", on: [{ s: 2 }], stats: [P("atkPct", 0.2)], note: "10초" },
    { grade: 1, id: "g1e", label: "조율 1: 액티브 명중 → 적 방어 −20%", to: "enemy", on: [{ s: 2 }], stats: [P("defDown", 0.2)], note: "10초" },
    { grade: 6, id: "g6", label: "조율 6: 각성 강공 배율 +35%", to: "self", always: true, stats: [P("kmult:heavy", 0.35)] },
  ],
  101010: [ // 도산소옥
    { grade: 1, id: "g1", label: "조율 1: 「인연 맺기」 중 입히는 피해 +20%", to: "self", always: true, need: "dss_bond", stats: [P("dmg", 0.2)] },
    { grade: 6, id: "g6", label: "조율 6: 초월 피해 → 초월 치명타율 +15%", to: "self", on: [{ over: true }], stats: [P("overCrit", 0.15)], note: "15초" },
    { grade: 6, id: "g6b", label: "조율 6: 「인연 맺기」 중 초월 피해 +30%", to: "self", always: true, need: "dss_bond", stats: [P("overDmg", 0.3)] },
  ],
  103002: [ // 루비
    // 12-11 공지(문구 수정): 성휴 스킬은 각인을 안 써도 발동 — 실제 효과가 원래 그랬음
    { grade: 1, id: "g1", label: "조율 1: 성휴 스킬·각인 소모 → 치명타 피해 +20%", to: "self", on: [{ use: true }, { s: 4, k: 0 }], stats: [P("critDmg", 0.2)], note: "15초" },
    { grade: 2, id: "g2", label: "조율 2: 궁극 마지막 타 → 공격력 +10%", to: "self", on: [{ s: 3 }], stats: [P("atkPct", 0.1)], note: "30초" },
    { grade: 4, patch: "ruby_rage", set: { stack: 9 }, onN: { "3:0": 9 }, addStats: [P("dmg", 0.02)], note: "궁극 「분노」 +3(=9), 최대 9중첩, 중첩당 피해 +2%" },
    { grade: 6, id: "g6", label: "조율 6: 강화 일반 공격 배율 +15%", to: "self", always: true, stats: [P("kmult:normal", 0.15)], note: "강화 일반 공격만이지만 일반 공격 전체에 붙음(행동 종류가 같아서)" },
    { grade: 6, id: "g6b", label: "조율 6: 강화 일반 공격마다 방어 관통 +0.6%", to: "self", on: [{ s: 1, k: 1 }], stack: 50, stats: [P("pen", 0.006)], note: "전투 끝까지, 최대 50중첩" },
  ],
  104001: [ // 미나모토 치요(12-18, 한국 서버 조율 문장). 3·5단계는 표 속성(mainAttr)이라 자동
    // 1: 패시브(교체 등장) 명중 업화 +1 · 업화 얻을 때 치명타율 +5%(15초, 6중첩) · 액티브 명중 뒤 일반 공격 3단부터(marks.js)
    { grade: 1, patch: "chiyo_karma", onN: { "4:0": 3 }, note: "교체 등장 명중 「업화」 +1(=3)" },
    { grade: 1, id: "g1", label: "조율 1: 업화 얻을 때마다 치명타율 +5%", to: "self", on: [{ gained: "chiyo_karma" }], stack: 6, stats: [P("crit", 0.05)], note: "15초, 최대 6중첩" },
    // 2: 최대 충전 강공 명중 업화 +1·어둠 각인 +1(marks.js)·뒤 일반 공격 3단부터 · 5단 귀수 명중 업화 +2 · 강공 배율 +100%
    { grade: 2, patch: "chiyo_karma", onN: { "1:3": 4 }, addOn: [{ s: 1, k: 1, follow: 5, n: 2 }], note: "최대 충전 강공 「업화」 +1(=4), 5단 「귀수」 명중 +2" },
    { grade: 2, id: "g2", label: "조율 2: 강공 배율 +100%", to: "self", always: true, stats: [P("kmult:heavy", 1)] },
    // 4: 업화 소모 1회마다 어둠 피해 +8%(15초, 6중첩)
    { grade: 4, id: "g4", label: "조율 4: 업화 쓸 때마다 어둠 속성 피해 +8%", to: "self", on: [{ spent: "chiyo_karma" }], stack: 6, stats: [P("eldmg:暗", 0.08)], note: "15초, 최대 6중첩(쓴 「업화」 1중첩당 1)" },
    // 6: 궁극이 업화를 모두 쓰고 6중첩으로 채움 · 궁극 뒤 일반 공격 3단부터(marks.js) · 일반 공격 3·4·5단 배율 +100%
    { grade: 6, patch: "chiyo_karma", onN: { "3:0": 6 }, addSpend: [{ s: 3, k: 0, all: true }], note: "궁극: 「업화」 모두 쓰고 6중첩" },
    { grade: 6, id: "g6", label: "조율 6: 일반 공격 3·4·5단 배율 +100%", to: "self", always: true, stats: [{ stat: "kmult:normal", v: 1, hits: [3, 4, 5] }] },
  ],
  107002: [ // 멧사
    { grade: 1, id: "g1", label: "조율 1: 궁극 배율 +12%", to: "self", always: true, stats: [P("kmult:ultimate", 0.12)] },
    { grade: 2, id: "g2", label: "조율 2: 4단 일반 공격·강공·정확한 방어 → 적이 받는 나무·바람 피해 +15%", to: "enemy", on: [{ s: 1, k: 0, hit: 4 }, { s: 1, k: 2 }, { s: 4, k: 2 }],
      stats: [P("taken:木", 0.15), P("taken:风", 0.15)], note: "24초" },
    { grade: 4, id: "g4", label: "조율 4: 액티브 배율 +10%", to: "self", always: true, stats: [P("kmult:battle", 0.1)] },
    { grade: 4, id: "g4b", label: "조율 4: 궁극 각인 소모 → 파티 나무·바람 피해 +16%", to: "party", on: [{ s: 3 }], stats: [P("amp:木", 0.16), P("amp:风", 0.16)] },
    { grade: 6, id: "g6", label: "조율 6: 궁극·패시브 치료 → 파티 나무·바람 피해 +4%/중첩", to: "party", on: [{ s: 3 }, { s: 4 }], stack: 6,
      stats: [P("amp:木", 0.04), P("amp:风", 0.04)], note: "24초, 최대 6중첩" },
  ],
  107003: [ // 아비
    { grade: 1, id: "g1", label: "조율 1: 패시브 → 아머 파괴 효율 +20%", to: "self", on: [{ s: 4 }], stats: [P("brkEff", 0.2)], note: "8초" },
    { grade: 2, id: "g2", label: "조율 2: 초월 피해 → 입히는 피해 +12%", to: "self", on: [{ over: true }], stats: [P("dmg", 0.12)], note: "10초" },
    { grade: 4, id: "g4", label: "조율 4: 강공 배율 +10%", to: "self", always: true, stats: [P("kmult:heavy", 0.1)] },
    { grade: 6, id: "g6", label: "조율 6: 강공·궁극 → 파티 강공 피해 +18%", to: "party", on: [{ s: 1, k: 1 }, { s: 3 }], stats: [P("kdmg:heavy", 0.18)], note: "24초" },
  ],
  108001: [ // 테라라: 발동이 흐름표에 없는 상태(HP 80% 이상·「타오르는 불길」)는 켜진 것으로 봄
    { grade: 1, id: "g1", label: "조율 1: HP 80% 이상 → 공격력 +12%", to: "self", always: true, stats: [P("atkPct", 0.12)] },
    { grade: 2, id: "g2", label: "조율 2: 「타오르는 불길」 → 공격력 +8%", to: "self", always: true, stats: [P("atkPct", 0.08)] },
    { grade: 4, id: "g4", label: "조율 4: 연계 강공 마지막 타 → 방어 관통 +20%", to: "self", on: [{ s: 1, k: 2 }], stats: [P("pen", 0.2)], note: "24초" },
    { grade: 6, id: "g6", label: "조율 6: 「타오르는 불길」 → 초월 강도 +4%×3", to: "self", always: true, stats: [P("overPct", 0.12)], note: "최대 3중첩을 켜진 것으로" },
  ],
  108002: [ // 루루카
    { grade: 1, id: "g1", label: "조율 1: 「지혜의 영혼」 소환 → 파티 치명타 피해 +20%", to: "party", on: [{ s: 3 }, { s: 4 }], stats: [P("critDmg", 0.2)], note: "24초. 정령 소환을 궁극·패시브로 봄" },
    { grade: 2, skip: true },
    { grade: 4, skip: true },
    { grade: 6, id: "g6", label: "조율 6: 공격 명중 → 적 방어 −20%", to: "enemy", on: [{ any: true }], stats: [P("defDown", 0.2)], note: "6초" },
    { grade: 6, id: "g6b", label: "조율 6: 특성 치명타 피해 +30%", to: "party", always: true, stats: [P("critDmg", 0.3)] },
  ],
  108005: [ // 카타루: 실드는 늘 있다고 봄
    { grade: 1, id: "g1", label: "조율 1: 실드 중 아머 파괴 효율 +10%", to: "self", always: true, stats: [P("brkEff", 0.1)] },
    { grade: 2, id: "g2", label: "조율 2: 실드 중 메인 캐릭터 피해 +10%", to: "party", always: true, stats: [P("dmg", 0.1)] },
    // 조율 6(사용자 12-10 확인 요청): 액티브 「엄호 돌진」 적이 받는 피해 10% → 20%, 퇴장 「불굴자」 방어력 20% → 기본 방어력 40%
    { grade: 6, patch: "katarun-taken", set: { stats: [{ stat: "taken", v: 0.2 }] } },
    { grade: 6, patch: "katarun-atk", set: { stats: [{ stat: "atk", scale: 0.4, of: "base:def" }] } },
  ],
  109002: [ // 샬레
    { grade: 2, id: "g2", label: "조율 2: 강공 2형 배율 +15%", to: "self", always: true, stats: [P("kmult:heavy", 0.15)] },
    { grade: 2, id: "g2b", label: "조율 2: 「용맹」 → 빛 피해 +10%", to: "self", always: true, stats: [P("amp:光", 0.1)], note: "15초, 켜진 것으로 봄" },
    { grade: 6, id: "g6", label: "조율 6: 아머 파괴된 적에게 피해 +20%", to: "self", always: true, needBreak: true, stats: [P("dmg", 0.2)] },
  ],
  112002: [ // 애니스
    { grade: 4, id: "g4", label: "조율 4: 치료 → 파티 강공 피해 +10%", to: "party", on: [{ s: 2 }, { s: 3 }], stats: [P("kdmg:heavy", 0.1)], note: "24초. 치료를 액티브·궁극으로 봄" },
  ],
  199001: [ // 성림자
    { grade: 1, id: "g1", label: "조율 1: 궁극 배율 +10%", to: "self", always: true, stats: [P("kmult:ultimate", 0.1)] },
    { grade: 2, id: "g2", label: "조율 2: 액티브 → 「성림의 순간」 모든 속성 피해 +15%", to: "self", on: [{ s: 2 }], stats: [P("ampAll", 0.15)], note: "24초" },
    { grade: 6, id: "g6", label: "조율 6: 궁극 → 파티 「성림의 순간」 모든 속성 피해 +15%", to: "party", on: [{ s: 3 }], stats: [P("ampAll", 0.15)], note: "24초(조율 2와 같은 효과라 자신은 겹치지 않을 수 있음)" },
    { grade: 6, id: "g6b", label: "조율 6: 궁극 배율 +15%", to: "self", always: true, stats: [P("kmult:ultimate", 0.15)] },
  ],
  199003: [ // 노노
    { grade: 2, id: "g2", label: "조율 2: 패시브 → 땅 각인 2개·아머 파괴 효율 +20%", to: "self", on: [{ s: 4 }], gainMarks: [["地", 2]], stats: [P("brkEff", 0.2)], note: "15초" },
    { grade: 4, id: "g4", label: "조율 4: 3단계 충전 강공 → 강공 피해 +15%", to: "self", on: [{ s: 1, k: 3 }], stats: [P("kdmg:heavy", 0.15)], note: "15초" },
    { grade: 6, id: "g6", label: "조율 6: 초월 피해 → 파티 공격력 +5%/중첩", to: "party", on: [{ over: true }], stack: 3, stats: [P("atkPct", 0.05)], note: "24초, 최대 3중첩" },
  ],
  199008: [ // 메이플
    { grade: 6, id: "g6", label: "조율 6: 액티브 → 파티 초월 강도 +6%/중첩", to: "party", on: [{ s: 2 }], stack: 2, stats: [P("overPct", 0.06)], note: "20초, 최대 2중첩" },
  ],
  102001: [ // 릴리: 「의지」 발동 = 정확한 방어(s4 k2)
    { grade: 1, id: "g1", label: "조율 1: 「의지」 정확한 방어 → 적이 받는 바람 피해 +15%", to: "enemy", on: [{ s: 4, k: 2 }], stats: [P("taken:风", 0.15)], note: "15초" },
    { grade: 2, id: "g2", label: "조율 2: 패시브 → 파티 바람 피해 +15%", to: "party", on: [{ s: 4, k: 0 }], stats: [P("amp:风", 0.15)], note: "15초" },
    { grade: 4, id: "g4", label: "조율 4: 「의지」 정확한 방어 → 메인 캐릭터 공격력 +10%", to: "party", on: [{ s: 4, k: 2 }], stats: [P("atkPct", 0.1)], note: "24초" },
    { grade: 4, id: "g4b", label: "조율 4: 액티브 배율 +20%", to: "self", always: true, stats: [P("kmult:battle", 0.2)] },
    { grade: 6, id: "g6", label: "조율 6: 「의지」 공격력 버프 10% → 15%", to: "party", on: [{ s: 4, k: 2 }], stats: [P("atkPct", 0.05)], note: "조율 4에 더해 합 15%" },
    { grade: 6, id: "g6b", label: "조율 6: 액티브 배율 +20%", to: "self", always: true, stats: [P("kmult:battle", 0.2)] },
  ],
  107001: [ // 심포리아
    { grade: 2, id: "g2", label: "조율 2: 「바람의 숨결」 중 초월 강도 +150", to: "self", always: true, need: "sym_breath", stats: [P("over", 150)], note: "15초" },
    { grade: 6, id: "g6", label: "조율 6: 강공 명중 → 초월 치명타율 +5%/중첩", to: "self", on: [{ s: 1, k: 3 }, { s: 1, k: 4 }], stack: 4, stats: [P("overCrit", 0.05)], note: "20초, 최대 4중첩" },
  ],
  109001: [ // 모르윈
    { grade: 2, id: "g2", label: "조율 2: 초월 피해 → 초월 강도 +20%", to: "self", on: [{ over: true }], stats: [P("overPct", 0.2)], note: "15초" },
    { grade: 4, id: "g4", label: "조율 4: 바람·번개 각인 소모 → 속성 피해 +20%", to: "self", on: [{ use: true }], stats: [P("amp:风", 0.2), P("amp:雷", 0.2)], note: "10초(소모한 속성만이지만 둘 다로 봄)" },
    { grade: 6, id: "g6", label: "조율 6: 번개 각인 소모 → 초월 치명타율 +20%", to: "self", on: [{ use: true }], stats: [P("overCrit", 0.2)], note: "12초" },
    { grade: 6, id: "g6b", label: "조율 6: 「찬란」 획득 → 초월 강도 +10%/중첩", to: "self", on: [{ s: 2, k: 1 }, { s: 4, k: 1 }, { s: 4, k: 2 }], off: [{ s: 3 }], stack: 3,
      stats: [P("overPct", 0.1)], note: "8초, 최대 3중첩, 궁극 때 없어짐" },
  ],
  111001: [ // 파란타
    { grade: 6, id: "g6", label: "조율 6: 초월 피해 → 적이 받는 피해 +4%/중첩", to: "enemy", on: [{ over: true }], stack: 5, stats: [P("taken", 0.04)], note: "20초, 최대 5중첩(받는 속성 피해지만 전체로 봄)" },
  ],
  112001: [ // 캐시벨
    { grade: 2, id: "g2", label: "조율 2: 패시브·완벽 패링·액티브·연계 강공 명중 → 번개 피해 +9%/중첩", to: "self", on: [{ s: 4 }, { s: 2 }, { s: 1, k: 2 }, { s: 1, k: 4 }],
      stack: 3, stats: [P("amp:雷", 0.09)], note: "15초, 최대 3중첩" },
  ],
};
