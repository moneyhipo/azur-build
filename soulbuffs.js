// 영자 스킬 중 문장 풀이(app.js textBuffDefs)로 못 읽는 것 — 손으로 정리한 흐름표 버프(12-18).
// 형식은 web/skillbuffs.js와 같다. stats의 i = 영자 스킬 값 칸 번호(성급 강화 단계 값, "5%" → 0.05).
// on에 marks: [[속성, n]] = 그 각인을 n개 이상 가지고 있을 때, kind: "heavy" = 강공.
export const SOUL_BUFFS = {
  10164: [ // 요괴 그림자 섬멸(미나모토 치요 5성 영자): 어둠 각인 2개 이상일 때 강공·액티브·궁극 피해 → 「칼날」 1·2·3중첩
    { id: "soul_blade", label: "영자 「요괴 그림자 섬멸」 「칼날」", to: "self", stack: 4,
      on: [{ kind: "heavy", marks: [["暗", 2]], n: 1 }, { s: 2, k: 0, marks: [["暗", 2]], n: 2 }, { s: 3, marks: [["暗", 2]], n: 3 }],
      stats: [{ stat: "crit", i: 0 }, { stat: "critDmg", i: 1 }],
      note: "12초, 최대 4중첩. 얻는 방식(강공·액티브·궁극)마다 3초 쿨타임 — 흐름표엔 시간이 없어 안 봄" },
  ],
};
