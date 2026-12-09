// 스킬 데이터 보정: 클라이언트 표의 "값 칸"과 게임에서 실제로 누르는 행동이 다른 스킬을 손본다.
// characters.json(tools/build_data.py)을 읽은 뒤 화면에 쓰기 전에 적용한다. 사용자가 게임으로 알려 준 것만 넣는다.
//
// rename: { 칸 번호: 새 이름 }
// add:    [{ name, zh, value(모든 레벨 같은 값) }] — 피해 없는 행동(버프·각인만) 버튼을 덧붙인다(칸 번호는 뒤에 붙음)
// first:  true — 덧붙인 행동 버튼을 맨 앞에 보이게(param_order)
// scale:  { 칸: 배수 } — 표 값이 1회분인 칸을 합계로(한요요 강공 ×4 등)
// merge:  { into, from, times } — from 칸 값 × times를 into 칸에 더하고 from 칸은 없앤다(초당 피해를 한 행동으로)
export const SKILL_FIX = {
  199008: [ // 메이플(사용자 12-09)
    // 액티브: 1단은 순수 버프(파티 공격력 +5%·빛 각인 1개). 표의 {0} 490%는 「냥냥 콤보」 중에만 나가는 2단 공격
    { slot: 2, rename: { 0: "액티브 2단 (「냥냥 콤보」 중)" }, add: [{ name: "액티브 1단 (버프)", zh: "星鸣技第一段", value: 0, first: true }] },
    // 궁극: 본 공격 {0} + 마법진 10초 동안 초당 {1} → 한 행동
    { slot: 3, merge: { into: 0, from: 1, times: 10 }, rename: { 0: "궁극 스킬 (마법진 10초 포함)" } },
  ],
};

import { AUDIT_FIX } from "./skillfix_audit.js"; // 스킬 재검토(12-09, tools/build_skill_buffs.py)

const PER_PARAM = ["params", "param_ko", "param_types", "param_element", "param_base"];

export function applySkillFix(chars) {
  for (const ch of chars) {
    for (const fx of [...(SKILL_FIX[ch.id] ?? []), ...(AUDIT_FIX[ch.id] ?? [])]) {
      const s = ch.skills.find((x) => x.slot === fx.slot);
      if (!s) continue;
      if (fx.merge) {
        const { into, from, times } = fx.merge;
        for (const row of s.levels) {
          row[into] = (row[into] ?? 0) + (row[from] ?? 0) * times;
          row.splice(from, 1);
        }
        for (const k of PER_PARAM) if (Array.isArray(s[k])) s[k].splice(from, 1);
      }
      for (const a of fx.add ?? []) {
        s.params.push(a.zh);
        if (Array.isArray(s.param_ko)) s.param_ko.push(a.name);
        else s.param_ko = [...s.params.slice(0, -1).map(() => null), a.name];
        s.param_types.push("damage");
        if (Array.isArray(s.param_element)) s.param_element.push(s.param_element[0]);
        if (Array.isArray(s.param_base)) s.param_base.push(s.param_base[0] ?? "atk");
        for (const row of s.levels) row.push(a.value);
        if (a.first) s.param_order = [s.params.length - 1, ...s.params.map((_, i) => i).slice(0, -1)];
      }
      for (const [k, f] of Object.entries(fx.scale ?? {})) for (const row of s.levels) row[k] = (row[k] ?? 0) * f;
      for (const [k, name] of Object.entries(fx.rename ?? {})) {
        s.param_ko ??= s.params.map(() => null);
        s.param_ko[k] = name;
      }
    }
  }
  return chars;
}
