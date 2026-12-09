// 한 번 시전에 같이 나가는 피해 칸 묶음(12-09). 흐름표 버튼 하나 = 칸 여러 개(속성이 달라도 칸마다 제 속성으로 계산).
// hits: 여러 단계로 나가는 것(페페 각성 강공 최대 4단계) — 누를 때마다 한 단계, 값은 합계 ÷ 단계 수(단계별 배율은 공개 자료에 없음).
// 칸 번호는 web/skillfix.js를 적용한 뒤 번호. 근거는 스킬 설명문(나무위키·공식 한국어).
// 지속 피해·소환수 공격·조건부 협동 공격(메이플 마법진, 난향자 목관 주기 공격, 루루카 정령 공격, 치요 「귀수」)은 따로 둔다.
export const CASTS = {
  101008: { // 페페: 칸 이름이 "… 땅/빛 속성 피해"
    1: [{ ks: [2, 3], hits: 4, label: "각성 강공 (땅+빛)" }], // "최대 4단계의 각성 강공" — 누를 때마다 1단계(합계의 1/4), 콤보 횟수는 안 끊음
    2: [{ ks: [0, 1], label: "액티브 스킬 (땅+빛)" }],
    3: [{ ks: [0, 1], label: "궁극 스킬 (땅+빛)" }],
  },
  108001: { 3: [{ ks: [0, 1], label: "궁극 스킬 (불+바람)" }] }, // 테라라: 두 칸 모두 星决技
  107001: { // 심포리아
    2: [{ ks: [0, 1, 2], label: "액티브 스킬 (나무+바람+루미)" }],
    4: [{ ks: [0, 1], label: "패시브 스킬 (화살)" }, { ks: [2, 3], label: "극한 반격 (나무+화살)" }],
  },
  101014: { 3: [{ ks: [0, 1], label: "궁극 스킬 (+목관 피해)" }] }, // 난향자: "궁극 시전 시 목관 … 얼음 피해"
  108002: { 3: [{ ks: [0, 2], label: "궁극 스킬 (+정령 강림)" }] }, // 루루카: 소환 등장 시 강림
  199001: { 2: [{ ks: [0, 1], label: "액티브 스킬 (+돌진)" }] }, // 성림자: 명중 시 돌진으로 연계
};

// 캐릭터 목록의 스킬에 casts를 붙인다(skill.casts = [{ ks, label }])
export function applyCasts(chars) {
  for (const ch of chars) for (const [slot, list] of Object.entries(CASTS[ch.id] ?? {})) {
    const s = ch.skills.find((x) => x.slot === Number(slot));
    if (s) s.casts = list.filter((g) => g.ks.every((k) => s.param_types?.[k] === "damage"));
  }
  return chars;
}
export const castOf = (skill, k) => skill?.casts?.find((g) => g.ks.includes(k)) ?? null;
