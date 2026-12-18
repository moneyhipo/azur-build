// 속성 각인 규칙. B站 위키 스킬 설명(중국어 원문)을 사람이 읽어 옮긴 표다(12-08).
// 한국판 공식 스킬 설명과 22명 모두 대조함(12-08 밤). 루비 강공의 불 각인 1개(10초에 한 번)는 강공에 피해 칸이 없어 흐름표에 못 넣음.
// 각인은 파티 공용으로 센다(성림자 "全队上次获得的印记", 모르윈이 미티의 번개 각인을 씀).
// 조건(「찬란」, 보호막, 「蓄电」 등)은 갖췄다고 보고 note에 적는다.
//
// on:     { s: 스킬 칸, k: 행동 칸 번호, hit: 일반공격 몇 타 } — 흐름표 단계가 이것과 맞으면 적용
// gain:   [[속성, 개수]]  "last" = 파티가 마지막으로 얻은 속성(성림자)
// use:    { els: [속성…], max, min = 1, pick: "one" | "each", per: "mark" | "el" | "once" | "none" }
//         one  = 적힌 순서대로 각인이 있는 속성 하나에서 최대 max개 ("A 또는 B")
//         each = 속성마다 최대 max개 ("A와 B")
//         per  = 초월 피해 횟수: 각인 1개당 / 속성당 1회 / 몇 개든 1회 / 없음(버프만)
// boost:  { need: [[속성, n]…](하나라도 충족), s, k: 피해 증가 값이 든 칸, to: [피해 칸…] }
//          add: true면 피해 증가가 아니라 그 칸 배율에 더함(샬레 투창)
// after:  { s, k } — 이 행동을 쓴 뒤 처음 한 번만
// every:  n — n번 쓸 때마다 한 번
// resume: 이 행동 뒤 같은 캐릭터의 일반공격이 몇 타부터 이어지는지
// buff:   각인을 실제로 썼을 때만 붙는 효과. 흐름표에 시간이 없어 지속시간 대신 흐름 끝까지 간다고 본다.
//         { id, label, pct, kind: "dmg"(피해 증가, 서로 더함) | "taken"(적이 받는 피해 증가, 따로 곱함),
//           to: { els: [속성…] } | { heavy: true }(강공) | { all: true }, stack: 최대 중첩(쓴 각인 1개당 1중첩),
//           needBreak: 적 아머 파괴 중에만(공식 설명: 「맹렬한 추격」은 초월 피해 불포함) }
// give:   각인과 상관없이 이 행동을 쓰면 붙는 효과(buff와 같은 꼴, 다음 단계부터)
// needBuff: 그 스킬 버프(skillbuffs.js id)가 켜져 있을 때만 이 규칙이 동작(모르윈 「찬란」 4타)
// grade:  조율 N단계부터만(치요)

// 「趁胜追击」: 각인 1개당 1중첩, 적 아머 파괴 중 초월이 아닌 피해 +10%, 최대 6중첩
const CHASE = { id: "趁胜追击", label: "「맹렬한 추격」", pct: 0.1, kind: "taken", to: { all: true }, stack: 6, needBreak: true };

export const MARK_RULES = {
  101003: [ // 한요요
    { on: { s: 1, k: 2 }, after: { s: 2, k: 0 }, gain: [["火", 1]], note: "액티브 스킬 뒤 첫 강공 2단" },
    { on: { s: 2, k: 0 }, gain: [["火", 1]] },
    { on: { s: 3, k: 0 }, gain: [["火", 3]], note: "최대 3개" },
    { on: { s: 4, k: 0 }, gain: [["火", 1]] },
  ],
  101007: [ // 펭펭
    { on: { s: 2, k: 0 }, gain: [["地", 1]] },
    { on: { s: 2, k: 0 }, after: { s: 1, k: 2 }, gain: [["地", 1]], note: "연계 강공 뒤 강화 액티브 스킬은 2개" },
    { on: { s: 3, k: 0 }, gain: [["地", 3]] },
    { on: { s: 4, k: 0 }, gain: [["地", 1]] },
    { on: { s: 4, k: 2 }, resume: 3 },
  ],
  101008: [ // 페페
    { on: { s: 1, k: 2 }, boost: { need: [["地", 2], ["光", 2]], s: 1, k: 4, to: [2] }, note: "땅 각인 2개 이상 또는 빛 각인 2개 이상이면 땅 피해 증가" },
    { on: { s: 2, k: 0 }, gain: [["地", 1]] },
    { on: { s: 3, k: 0 }, boost: { need: [["地", 2], ["光", 2]], s: 3, k: 2, to: [0] }, note: "땅 각인 2개 이상 또는 빛 각인 2개 이상이면 땅 피해 증가" },
    { on: { s: 3, k: 0 }, gain: [["地", 1]] },
    { on: { s: 4, k: 0 }, gain: [["地", 1]] },
  ],
  101010: [ // 도산소옥
    { on: { s: 1, k: 0, hit: 5 }, gain: [["风", 1]] },
    // 「인연 맺기」에 들어갈 때 바람 각인 2개(사용자 확인 12-09) → 스킬 버프 dss_bond의 gainMarks(상태가 새로 켜질 때만)
    { on: { s: 1, k: 4 }, use: { els: ["风"], max: 1, pick: "one", per: "mark" }, resume: 3 },
    { on: { s: 1, k: 5 }, use: { els: ["风"], max: 1, pick: "one", per: "mark" }, note: "「인연 맺기」 상태" },
    { on: { s: 2, k: 0 }, use: { els: ["光"], max: 1, pick: "one", per: "mark" } },
    { on: { s: 3, k: 0 }, use: { els: ["风", "光"], max: 3, pick: "each", per: "mark" } },
    { on: { s: 4, k: 0 }, use: { els: ["风"], max: 1, pick: "one", per: "mark" } },
    { on: { s: 4, k: 2 }, resume: 3, note: "완벽 패링 뒤 일반 공격 3단으로 이어짐(可派生普攻第三段)" },
  ],
  101014: [ // 난향자
    { on: { s: 2, k: 0 }, gain: [["冰", 1]] },
    { on: { s: 2, k: 4 }, every: 2, gain: [["冰", 1]], note: "충격 두 번마다" },
    { on: { s: 3, k: 0 }, gain: [["暗", 2]] },
    { on: { s: 4, k: 0 }, gain: [["冰", 1]] },
  ],
  102001: [ // 릴리
    { on: { s: 2, k: 0 }, gain: [["风", 1]] },
    { on: { s: 3, k: 0 }, gain: [["风", 3]], note: "최대 3개" },
  ],
  103002: [ // 루비
    { on: { s: 2, k: 0 }, use: { els: ["火"], max: 1, pick: "one", per: "mark" } },
    { on: { s: 3, k: 0 }, use: { els: ["雷", "火"], max: 1, pick: "each", per: "mark" } },
    { on: { s: 4, k: 0 }, use: { els: ["雷"], max: 1, pick: "one", per: "mark" } },
    { on: { s: 1, k: 4 }, gain: [["火", 1]], note: "강공(재검토로 추가한 버튼). 10초에 한 번만" },
  ],
  104001: [ // 미나모토 치요(12-18, 한국 서버 문장) — 각인은 얻기만 하고 쓰지 않음. 「업화」는 skillbuffs.js chiyo_karma, 조율은 gradebuffs.js
    { on: { s: 2, k: 0 }, gain: [["暗", 1]] },
    { on: { s: 3, k: 0 }, gain: [["暗", 2]] },
    { on: { s: 1, k: 3 }, gain: [["暗", 1]], grade: 2, note: "조율 2: 최대 충전 강공 명중 어둠 각인 +1" },
    { on: { s: 1, k: 1 }, boost: { need: [["暗", 2]], s: 5, k: 0, to: [1] }, note: "어둠 각인 2개 이상이면 「귀수」 피해 +50%(패시브 검심·명경)" },
    { on: { s: 1, k: 6 }, boost: { need: [["暗", 2]], s: 5, k: 0, to: [6] }, note: "어둠 각인 2개 이상이면 「귀수」 피해 +50%(패시브 검심·명경)" },
    { on: { s: 4, k: 2 }, resume: 3 }, // 완벽 패링 뒤 일반 공격은 3단부터
    { on: { s: 2, k: 0 }, resume: 3, grade: 1 }, // 조율 1: 액티브 명중 뒤
    { on: { s: 1, k: 3 }, resume: 3, grade: 2 }, // 조율 2: 최대 충전 강공 명중 뒤
    { on: { s: 3, k: 0 }, resume: 3, grade: 6 }, // 조율 6: 궁극 뒤
  ],
  107001: [ // 심포리아
    { on: { s: 1, k: 4 }, use: { els: ["风", "木"], max: 1, pick: "one", per: "mark" }, note: "「개화」 4중첩" },
    { on: { s: 2, k: 0 }, use: { els: ["木"], max: 1, pick: "one", per: "mark" } },
    { on: { s: 3, k: 0 }, use: { els: ["风", "木"], max: 2, pick: "each", per: "el" }, note: "속성마다 전부 써서 1회" },
    { on: { s: 4, k: 0 }, gain: [["木", 1]] },
  ],
  107002: [ // 멧사
    { on: { s: 2, k: 0 }, gain: [["风", 1]] },
    { on: { s: 3, k: 0 }, gain: [["木", 1], ["风", 1]] },
    { on: { s: 3, k: 0 }, use: { els: ["木", "风"], max: 1, pick: "one", per: "mark" },
      note: "파티 나무·바람 피해 +16%는 스킬 버프(web/skillbuffs.js mes_ult)" },
  ],
  107003: [ // 아비
    { on: { s: 1, k: 5 }, use: { els: ["水", "木"], max: 2, min: 2, pick: "one", per: "once" }, buff: CHASE, note: "2개가 있어야 씀" },
    { on: { s: 2, k: 0 }, gain: [["水", 2]] },
    { on: { s: 3, k: 0 }, use: { els: ["水", "木"], max: 2, pick: "one", per: "once" }, buff: CHASE },
  ],
  108001: [ // 테라라
    { on: { s: 1, k: 0, hit: 5 }, use: { els: ["火"], max: 1, pick: "one", per: "mark" } },
    { on: { s: 1, k: 2 }, use: { els: ["火"], max: 1, pick: "one", per: "mark" } },
    { on: { s: 2, k: 0 }, gain: [["火", 1]] },
    { on: { s: 3, k: 0 }, use: { els: ["火", "风"], max: 2, pick: "each", per: "el" }, note: "속성마다 전부 써서 1회" },
    { on: { s: 4, k: 0 }, gain: [["火", 1]] },
  ],
  108002: [ // 루루카
    { on: { s: 1, k: 3 }, gain: [["水", 1]] },
    { on: { s: 1, k: 4 }, gain: [["水", 1]] },
    { on: { s: 2, k: 0 }, gain: [["水", 1]], note: "2단 충전" },
    { on: { s: 3, k: 0 }, use: { els: ["水", "冰"], max: 1, pick: "one", per: "mark" } },
    { on: { s: 3, k: 2 }, gain: [["冰", 1]] },
  ],
  108003: [ // 미티
    { on: { s: 1, k: 3 }, gain: [["雷", 1]], note: "「전기 충전」 상태 (강공 3단계, 칸 합침 뒤 번호 3)" },
    { on: { s: 2, k: 0 }, gain: [["雷", 1]] },
    { on: { s: 3, k: 0 }, gain: [["雷", 3]] },
    { on: { s: 3, k: 1 }, gain: [["雷", 3]], note: "궁극(연쇄 번개 18회 모두 명중) 버튼" },
    { on: { s: 4, k: 0 }, gain: [["雷", 1]] },
  ],
  108005: [ // 카타루
    { on: { s: 2, k: 0 }, use: { els: ["火", "地"], max: 1, pick: "one", per: "mark" }, note: "보호막이 있을 때 — 적이 받는 피해 +10%는 스킬 버프" },
    { on: { s: 2, k: 0 }, gain: [["地", 1]] },
    { on: { s: 3, k: 0 }, gain: [["地", 1]] },
  ],
  109001: [ // 모르윈
    { on: { s: 1, k: 0, hit: 4 }, use: { els: ["雷"], max: 1, pick: "one", per: "mark" }, needBuff: "radiance", note: "「찬란」 상태" },
    { on: { s: 1, k: 0, hit: 5 }, gain: [["雷", 1]] },
    { on: { s: 2, k: 1 }, use: { els: ["雷"], max: 1, pick: "one", per: "mark" }, resume: 4 },
    { on: { s: 3, k: 0 }, use: { els: ["雷", "风"], max: 2, pick: "each", per: "el" }, note: "속성마다 전부 써서 1회" },
    { on: { s: 4, k: 1 }, use: { els: ["雷"], max: 1, pick: "one", per: "mark" }, resume: 4 },
    { on: { s: 4, k: 3 }, use: { els: ["雷"], max: 1, pick: "one", per: "mark" }, needBuff: "radiance", note: "「찬란」 상태" },
  ],
  109002: [ // 샬레
    { on: { s: 1, k: 0, hit: 6 }, gain: [["水", 1]] },
    { on: { s: 1, k: 3 }, boost: { need: [["水", 2], ["光", 2]], s: 1, k: 4, to: [3], add: true }, resume: 5, note: "액티브 스킬·궁극 스킬 뒤 8초 안, 물 각인 2개 또는 빛 각인 2개면 투창 배율 +300%(피해 증가가 아니라 배율에 더함 — 연습장 12-10)" },
    { on: { s: 3, k: 0 }, gain: [["光", 1]] },
  ],
  111001: [ // 파란타
    { on: { s: 1, k: 2 }, use: { els: ["风", "雷"], max: 1, pick: "one", per: "mark" }, buff: CHASE, note: "추가 공격 2단 또는 3단" },
    { on: { s: 1, k: 3 }, use: { els: ["风", "雷"], max: 1, pick: "one", per: "mark" }, buff: CHASE, note: "추가 공격 2단 또는 3단" },
    { on: { s: 2, k: 0 }, gain: [["风", 2]] },
    { on: { s: 3, k: 0 }, use: { els: ["风", "雷"], max: 2, min: 2, pick: "one", per: "once" }, buff: CHASE, note: "2개가 있어야 씀" },
  ],
  112001: [ // 캐시벨
    { on: { s: 1, k: 2 }, use: { els: ["雷", "暗"], max: 1, pick: "one", per: "mark" }, buff: CHASE },
    { on: { s: 1, k: 4 }, use: { els: ["雷", "暗"], max: 2, pick: "one", per: "mark" }, buff: CHASE },
    { on: { s: 2, k: 0 }, gain: [["雷", 1], ["暗", 1]] },
    { on: { s: 3, k: 0 }, use: { els: ["雷", "暗"], max: 2, pick: "one", per: "mark" }, buff: CHASE },
  ],
  112002: [ // 애니스
    { on: { s: 2, k: 0 }, gain: [["光", 1]] },
    { on: { s: 3, k: 0 }, use: { els: ["光", "地"], max: 1, pick: "one", per: "none" }, note: "초월 피해 없음",
      buff: { id: "애니스 궁극 스킬", label: "파티 강공 피해", pct: 0.15, kind: "dmg", to: { heavy: true } } },
  ],
  199001: [ // 성림자
    { on: { s: 1, k: 3 }, resume: 3 },
    { on: { s: 2, k: 1 }, resume: 3, note: "액티브 돌진 뒤 일반 공격 3단으로 이어짐" },
    { on: { s: 2, k: 0 }, gain: [["last", 1]], note: "파티가 마지막으로 얻은 각인" },
    { on: { s: 3, k: 0 }, gain: [["last", 1]], note: "파티가 마지막으로 얻은 각인" },
    { on: { s: 4, k: 3 }, gain: [["last", 1]], note: "패시브 스킬(퇴장 시, 재검토로 추가한 버튼)" },
  ],
  199003: [ // 노노
    { on: { s: 1, k: 3 }, use: { els: ["地"], max: 1, pick: "one", per: "mark" }, buff: CHASE },
    { on: { s: 2, k: 0 }, gain: [["地", 1]] },
    { on: { s: 3, k: 0 }, use: { els: ["地"], max: 3, pick: "one", per: "once" }, buff: CHASE },
  ],
  199008: [ // 메이플
    // 액티브는 두 행동(web/skillfix.js): 1단 버프(칸 2, 파티 공격력 +5%는 스탯 버프라 아직 안 넣음) / 2단 공격(칸 0, 「냥냥 콤보」 중)
    { on: { s: 2, k: 2 }, gain: [["光", 1]], note: "액티브 1단(파티 공격력 +5%는 스킬 버프)" },
    { on: { s: 2, k: 0 }, gain: [["光", 1]], note: "액티브 2단은 「냥냥 콤보」 중 1단 뒤 10초 안에(파티 피해 +5%는 스킬 버프)" },
    { on: { s: 3, k: 0 }, gain: [["光", 2], ["木", 1]] },
    { on: { s: 4, k: 0 }, gain: [["光", 1]] },
  ],
};

// 속성 각인 자체의 효과(어느 캐릭터가 얻고 쓰든 같음). 1개당 수치, 속성마다 최대 5개.
// 출처: 『蓝原数据机制导论』 6.1·6.2(optimizer formulas-spec), 아카라이브 「인겜 툴팁에 없는 각인 보유 효과, 소모시 효과 정리」(12-02)
// — 두 곳 숫자가 같음. calc: 피해 합계에 넣는지(hold = build.js markHold, use = build.js overDamage)
//   15초 효과는 흐름표에 시간 축이 없어 안 넣음, 방어·관통은 적 방어(v0.4) 전이라 안 넣음
export const MARK_EFFECTS = {
  "风": { hold: "파티 궁극 에너지 회복 효율 +0.4%", use: "쓴 캐릭터 궁극 에너지 +0.3" },
  "水": { hold: "파티 피해 +0.4%", holdCalc: true, use: "적 방어력 −0.5% (15초)" },
  "火": { hold: "파티 공격력 +0.5%", holdCalc: true, use: "6초 지속 초월 피해(1초마다 공격력 10%, 중첩 안 됨)", useCalc: true },
  "地": { hold: "파티 아머 파괴 효율 +0.6%", use: "적 아머 파괴 취약 +0.2% (15초)" },
  "木": { hold: "파티 초월 치명타율 +0.2%", holdCalc: true, use: "파티 초월 강도 +0.6% (15초)" },
  "冰": { hold: "파티 방어 관통 +0.3%", use: "적 동결 0.5초" },
  "雷": { hold: "파티 치명타율 +0.2%·치명타 피해 +0.4%", holdCalc: true, use: "쓴 캐릭터 방어 관통 +0.3% (15초)" },
  "暗": { hold: "파티 모든 속성 피해 +0.4%", holdCalc: true, use: "적 모든 속성 저항 −0.4% (15초)" },
  "光": { hold: "5초마다 다음 공격에 공격력 1% 초월 추가 피해", use: "공격력 30% 고정 피해", useCalc: true },
};
