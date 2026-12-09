// 이 웹에서 직접 그린 그림(게임 그림은 쓰지 않는다). 전부 SVG 문자열로 만든다.
// - 속성 아이콘: 단순한 기호
// - 스킬 아이콘: 행동 종류별 기호
// - 키보: id로 정해지는 좌우 대칭 픽셀 생물(임의 모양, 게임 도트와 무관)

const svg = (body, size = 24, view = 24) =>
  `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${view} ${view}" width="${size}" height="${size}" aria-hidden="true">${body}</svg>`;

const S = 'fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"';

// 속성 기호 (흰색 선, 배경색은 바깥에서 칠함)
const ELEMENT_GLYPH = {
  "火": `<path ${S} d="M12 3c1 4 5 5 5 10a5 5 0 0 1-10 0c0-3 2-4 2-6 2 1 3 3 3 5"/>`,
  "水": `<path ${S} d="M12 3c3 5 6 8 6 11a6 6 0 0 1-12 0c0-3 3-6 6-11z"/>`,
  "冰": `<path ${S} d="M12 3v18M4.2 7.5l15.6 9M4.2 16.5l15.6-9M10 4.5l2 2 2-2M10 19.5l2-2 2 2"/>`,
  "风": `<path ${S} d="M3 9h11a3 3 0 1 0-3-3M3 15h15a3 3 0 1 1-3 3M3 12h8"/>`,
  "雷": `<path ${S} d="M13 2 5 13h6l-1 9 8-11h-6z"/>`,
  "光": `<circle ${S} cx="12" cy="12" r="4"/><path ${S} d="M12 2v3M12 19v3M2 12h3M19 12h3M5 5l2 2M17 17l2 2M5 19l2-2M17 7l2-2"/>`,
  "暗": `<path ${S} d="M20 14A8 8 0 1 1 10 4a6 6 0 0 0 10 10z"/>`,
  "木": `<path ${S} d="M5 19C5 10 11 5 20 4c0 9-5 15-14 15zM5 19l8-8"/>`,
  "地": `<path ${S} d="M2 20 9 8l4 6 3-4 6 10z"/>`,
  "无": `<circle ${S} cx="12" cy="12" r="7"/>`,
};

export const elementIcon = (e, size = 14) => svg(ELEMENT_GLYPH[e] ?? ELEMENT_GLYPH["无"], size);

// 행동 종류 기호
const KIND_GLYPH = {
  normal: `<path ${S} d="M5 19 17 7M14 4h6v6M7 14l3 3M4 20l2-2"/>`,
  battle: `<path ${S} d="M12 3l2.5 6.5L21 12l-6.5 2.5L12 21l-2.5-6.5L3 12l6.5-2.5z"/>`,
  ultimate: `<circle ${S} cx="12" cy="12" r="3"/><path ${S} d="M12 2v5M12 17v5M2 12h5M17 12h5M5 5l3.5 3.5M15.5 15.5 19 19M5 19l3.5-3.5M15.5 8.5 19 5"/>`,
  link: `<path ${S} d="M10 14a4 4 0 0 0 5.7 0l3-3a4 4 0 0 0-5.7-5.7l-1 1M14 10a4 4 0 0 0-5.7 0l-3 3a4 4 0 0 0 5.7 5.7l1-1"/>`,
  passive: `<path ${S} d="M12 3 20 6v6c0 5-3.5 8-8 9-4.5-1-8-4-8-9V6z"/>`,
  other: `<circle ${S} cx="12" cy="12" r="2"/>`,
};

export const kindIcon = (kind, size = 18) => svg(KIND_GLYPH[kind] ?? KIND_GLYPH.other, size);

// ---------- 키보: id로 정해지는 픽셀 생물 ----------
// 같은 id면 늘 같은 모양. 몸(좌우 대칭) + 눈 두 개. 색은 키보 속성 색.

function rng(seed) {
  let s = seed >>> 0 || 1;
  return () => {
    s ^= s << 13; s >>>= 0; s ^= s >>> 17; s ^= s << 5; s >>>= 0;
    return s / 4294967296;
  };
}

function shade(hex, f) {
  const n = parseInt(hex.slice(1), 16);
  const ch = (v) => Math.max(0, Math.min(255, Math.round(v * f)));
  return `rgb(${ch(n >> 16)},${ch((n >> 8) & 255)},${ch(n & 255)})`;
}

const N = 10; // 10×10 칸, 왼쪽 5칸을 정하고 뒤집어 붙인다

export function kiboArt(id, color = "#9ca3af", size = 80) {
  const r = rng(id * 2654435761);
  const half = N / 2;
  const on = Array.from({ length: N }, () => Array(N).fill(0));
  // 몸통: 가운데가 꽉 찬 둥근 덩어리 + 가장자리는 무작위
  for (let y = 1; y < N - 1; y++) {
    for (let x = 0; x < half; x++) {
      const dx = half - 0.5 - x, dy = y - (N - 1) / 2 - 0.5;
      const d = Math.hypot(dx * 1.1, dy);
      const p = d < 2.6 ? 1 : d < 4.2 ? 0.55 : 0.08;
      if (r() < p) on[y][x] = on[y][N - 1 - x] = 1;
    }
  }
  // 귀·뿔(위쪽 돌기)과 발(아래쪽)
  const ear = 1 + Math.floor(r() * 3);
  on[1][ear] = on[1][N - 1 - ear] = 1;
  if (r() < 0.6) on[0][ear] = on[0][N - 1 - ear] = 1;
  const foot = 2 + Math.floor(r() * 2);
  on[N - 2][foot] = on[N - 2][N - 1 - foot] = 1;
  on[N - 1][foot] = on[N - 1][N - 1 - foot] = 1;

  const dark = shade(color, 0.6), light = shade(color, 1.25);
  const eyeY = 4 + Math.floor(r() * 2), eyeX = 3;
  let body = "";
  for (let y = 0; y < N; y++) {
    for (let x = 0; x < N; x++) {
      if (!on[y][x]) continue;
      // 바깥쪽 칸(옆에 빈칸이 있음)은 어둡게 → 테두리처럼 보이게
      const edge = [[1, 0], [-1, 0], [0, 1], [0, -1]].some(([a, b]) => !on[y + b]?.[x + a]);
      const fill = edge ? dark : (y < 4 ? light : color);
      body += `<rect x="${x}" y="${y}" width="1.02" height="1.02" fill="${fill}"/>`;
    }
  }
  // 눈(몸 위에 덮어 그림)
  for (const x of [eyeX, N - 1 - eyeX]) {
    body += `<rect x="${x}" y="${eyeY}" width="1" height="1" fill="#fff"/>`;
    body += `<rect x="${x}" y="${eyeY + 0.5}" width="1" height="0.5" fill="#111827"/>`;
  }
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${N} ${N}" width="${size}" height="${size}" shape-rendering="crispEdges" aria-hidden="true">${body}</svg>`;
}
