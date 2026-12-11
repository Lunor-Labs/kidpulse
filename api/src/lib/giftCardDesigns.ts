/**
 * Artwork and text positions for the return-gift cards.
 *
 * This file exists twice, byte for byte: api/src/lib (prints the cards) and
 * web/src/lib (shows the live preview). Change both together; a web test fails
 * if they differ, because the customer must get the card they approved.
 *
 * Units: a card is 900 x 640, printed at 90 x 64 mm.
 */

export const CARD_WIDTH = 900;
export const CARD_HEIGHT = 640;

export interface CardShape {
  /** SVG path data. */
  d: string;
  fill: string;
}

export interface GiftCardDesign {
  id: string;
  label: string;
  background: string;
  heading: string;
  text: string;
  /** Drawn under the white panel that holds the text. */
  back: CardShape[];
  /** Drawn over the panel's edges; must stay clear of the text area. */
  front: CardShape[];
}

/** White rounded panel behind the text. */
export const CARD_PANEL = { x: 100, y: 75, width: 700, height: 465, radius: 36 };

/** Text boxes, centred horizontally and vertically. */
export const CARD_TEXT = {
  heading: { y: 98, height: 90, size: 74 },
  message: { x: 160, y: 190, width: 580, height: 176 },
  sender: { x: 160, y: 372, width: 580, height: 62, size: 52 },
  event: { x: 190, y: 440, width: 520, height: 40, size: 28 },
} as const;

export const CARD_HEADING = 'Thank you!';

export function messageFontSize(message: string): number {
  if (message.length <= 45) return 44;
  if (message.length <= 80) return 36;
  return 30;
}

/** Largest size (up to `max`) at which a single line should fit `width`. */
export function singleLineFontSize(text: string, width: number, max: number): number {
  return Math.min(max, Math.floor(width / (Math.max(1, text.length) * 0.56)));
}

function circle(cx: number, cy: number, r: number): string {
  return `M${cx - r} ${cy}a${r} ${r} 0 1 0 ${r * 2} 0a${r} ${r} 0 1 0 ${-r * 2} 0Z`;
}

function ellipse(cx: number, cy: number, rx: number, ry: number): string {
  return `M${cx - rx} ${cy}a${rx} ${ry} 0 1 0 ${rx * 2} 0a${rx} ${ry} 0 1 0 ${-rx * 2} 0Z`;
}

function polygon(points: Array<[number, number]>): string {
  return `M${points.map(([x, y]) => `${Math.round(x * 10) / 10} ${Math.round(y * 10) / 10}`).join('L')}Z`;
}

function star(cx: number, cy: number, r: number, inner = 0.45): string {
  return polygon(
    Array.from({ length: 10 }, (_, i): [number, number] => {
      const radius = i % 2 === 0 ? r : r * inner;
      const angle = (Math.PI / 5) * i - Math.PI / 2;
      return [cx + radius * Math.cos(angle), cy + radius * Math.sin(angle)];
    })
  );
}

function heart(cx: number, cy: number, s: number): string {
  return (
    `M${cx} ${cy + s}` +
    `C${cx - s * 1.5} ${cy} ${cx - s} ${cy - s * 1.1} ${cx} ${cy - s * 0.4}` +
    `C${cx + s} ${cy - s * 1.1} ${cx + s * 1.5} ${cy} ${cx} ${cy + s}Z`
  );
}

function bolt(x: number, y: number, s: number): string {
  return polygon([
    [x + 30 * s, y], [x, y + 60 * s], [x + 26 * s, y + 60 * s], [x + 10 * s, y + 110 * s],
    [x + 64 * s, y + 42 * s], [x + 36 * s, y + 42 * s], [x + 56 * s, y],
  ]);
}

function wave(y: number, height: number): string {
  let d = `M0 ${y}`;
  for (let x = 0; x < 900; x += 150) d += `Q${x + 37.5} ${y - height} ${x + 75} ${y}Q${x + 112.5} ${y + height} ${x + 150} ${y}`;
  return `${d}L900 640L0 640Z`;
}

/** A fish whose nose points right (dir 1) or left (dir -1). */
function fish(cx: number, cy: number, s: number, dir: 1 | -1, body: string, fin: string): CardShape[] {
  return [
    { d: polygon([[cx - 45 * s * dir, cy], [cx - 95 * s * dir, cy - 36 * s], [cx - 95 * s * dir, cy + 36 * s]]), fill: fin },
    { d: ellipse(cx, cy, 60 * s, 38 * s), fill: body },
    { d: polygon([[cx - 20 * s * dir, cy - 4 * s], [cx - 20 * s * dir, cy + 26 * s], [cx + 14 * s * dir, cy + 8 * s]]), fill: fin },
    { d: circle(cx + 32 * s * dir, cy - 10 * s, 10 * s), fill: '#ffffff' },
    { d: circle(cx + 35 * s * dir, cy - 10 * s, 5 * s), fill: '#1c1530' },
  ];
}

function paw(cx: number, cy: number, s: number, fill: string): CardShape[] {
  return [
    { d: ellipse(cx, cy + 14 * s, 24 * s, 19 * s), fill },
    { d: circle(cx - 27 * s, cy - 8 * s, 9 * s), fill },
    { d: circle(cx - 10 * s, cy - 22 * s, 10 * s), fill },
    { d: circle(cx + 10 * s, cy - 22 * s, 10 * s), fill },
    { d: circle(cx + 27 * s, cy - 8 * s, 9 * s), fill },
  ];
}

function lion(cx: number, cy: number): CardShape[] {
  const mane = Array.from({ length: 12 }, (_, i) => {
    const a = (Math.PI / 6) * i;
    return circle(Math.round(cx + 62 * Math.cos(a)), Math.round(cy + 62 * Math.sin(a)), 25);
  });
  return [
    ...mane.map((d) => ({ d, fill: '#d9782d' })),
    { d: circle(cx, cy, 66), fill: '#d9782d' },
    { d: circle(cx - 44, cy - 42, 18), fill: '#f7b955' },
    { d: circle(cx + 44, cy - 42, 18), fill: '#f7b955' },
    { d: circle(cx, cy, 58), fill: '#ffcf70' },
    { d: ellipse(cx, cy + 24, 30, 23), fill: '#fff4e0' },
    { d: circle(cx - 22, cy - 10, 8), fill: '#1c1530' },
    { d: circle(cx + 22, cy - 10, 8), fill: '#1c1530' },
    { d: polygon([[cx - 12, cy + 10], [cx + 12, cy + 10], [cx, cy + 24]]), fill: '#7a3b1a' },
    { d: circle(cx - 38, cy + 14, 9), fill: '#f9a26c' },
    { d: circle(cx + 38, cy + 14, 9), fill: '#f9a26c' },
  ];
}

function elephant(cx: number, cy: number): CardShape[] {
  return [
    { d: circle(cx - 62, cy - 6, 42), fill: '#8fa3bd' },
    { d: circle(cx + 62, cy - 6, 42), fill: '#8fa3bd' },
    { d: circle(cx - 62, cy - 6, 27), fill: '#f4b6c6' },
    { d: circle(cx + 62, cy - 6, 27), fill: '#f4b6c6' },
    { d: circle(cx, cy, 58), fill: '#a9bad0' },
    { d: `M${cx - 17} ${cy + 6}L${cx + 17} ${cy + 6}L${cx + 14} ${cy + 78}Q${cx} ${cy + 92} ${cx - 14} ${cy + 78}Z`, fill: '#8fa3bd' },
    { d: circle(cx - 26, cy - 10, 8), fill: '#1c1530' },
    { d: circle(cx + 26, cy - 10, 8), fill: '#1c1530' },
    { d: circle(cx - 38, cy + 16, 9), fill: '#f4b6c6' },
    { d: circle(cx + 38, cy + 16, 9), fill: '#f4b6c6' },
  ];
}

function leaf(x: number, y: number, dx: number, dy: number, fill: string): CardShape {
  // A leaf from (x, y) to (x + dx, y + dy), bulging both sides of that line.
  const mx = x + dx / 2;
  const my = y + dy / 2;
  const bx = -dy * 0.32;
  const by = dx * 0.32;
  return { d: `M${x} ${y}Q${mx + bx} ${my + by} ${x + dx} ${y + dy}Q${mx - bx} ${my - by} ${x} ${y}Z`, fill };
}

function tower(x: number, y: number, w: number, wall: string, roof: string): CardShape[] {
  return [
    { d: `M${x} ${y}h${w}V640h${-w}Z`, fill: wall },
    { d: polygon([[x - 12, y], [x + w / 2, y - w * 1.1], [x + w + 12, y]]), fill: roof },
    { d: `M${x + w / 2 - 11} ${y + 62}v-24a11 11 0 0 1 22 0v24Z`, fill: '#fff4e0' },
  ];
}

function balloon(cx: number, cy: number, s: number, fill: string): CardShape[] {
  return [
    { d: `M${cx - 1.5} ${cy + 60 * s}h3l5 ${110 * s}h-3Z`, fill: '#b9b2cc' },
    { d: polygon([[cx, cy + 50 * s], [cx - 10 * s, cy + 68 * s], [cx + 10 * s, cy + 68 * s]]), fill },
    { d: ellipse(cx, cy, 46 * s, 56 * s), fill },
    { d: ellipse(cx - 16 * s, cy - 22 * s, 8 * s, 14 * s), fill: '#ffffff' },
  ];
}

const BUNTING = ['#ed3f7f', '#ffc300', '#38b6ff', '#8fb821', '#8a5cf0'];

function bunting(): CardShape[] {
  return Array.from({ length: 12 }, (_, i) => {
    const x = i * 75;
    return { d: polygon([[x + 4, 0], [x + 71, 0], [x + 37.5, 62]]), fill: BUNTING[i % BUNTING.length] };
  });
}

function rays(fill: string): CardShape[] {
  return Array.from({ length: 12 }, (_, i) => {
    const a = (Math.PI / 6) * i;
    const b = a + Math.PI / 12;
    return {
      d: polygon([
        [450, 310],
        [450 + 620 * Math.cos(a), 310 + 620 * Math.sin(a)],
        [450 + 620 * Math.cos(b), 310 + 620 * Math.sin(b)],
      ]),
      fill,
    };
  });
}

export const GIFT_CARD_DESIGNS: GiftCardDesign[] = [
  {
    id: 'sea',
    label: 'Under the sea',
    background: '#d4f0ff',
    heading: '#1377b8',
    text: '#123a5c',
    back: [
      { d: circle(52, 120, 22), fill: '#ffffff' },
      { d: circle(84, 64, 12), fill: '#ffffff' },
      { d: circle(40, 232, 13), fill: '#ffffff' },
      { d: circle(850, 250, 18), fill: '#ffffff' },
      { d: circle(862, 190, 10), fill: '#ffffff' },
      { d: wave(500, 34), fill: '#93d8ff' },
    ],
    front: [
      { d: star(812, 98, 58, 0.52), fill: '#ff9f43' },
      { d: circle(800, 94, 5), fill: '#1c1530' },
      { d: circle(824, 94, 5), fill: '#1c1530' },
      { d: wave(578, 22), fill: '#38b6ff' },
      ...fish(140, 530, 0.95, 1, '#ff7d5c', '#ffc300'),
      ...fish(770, 540, 0.7, -1, '#ffc300', '#ed3f7f'),
    ],
  },
  {
    id: 'safari',
    label: 'Jungle friends',
    background: '#e3f2c1',
    heading: '#4f7a0c',
    text: '#33421a',
    back: [
      { d: 'M0 470Q220 380 450 480T900 450L900 640L0 640Z', fill: '#b9d977' },
      ...paw(50, 260, 0.9, '#c5e08b'),
      ...paw(850, 330, 0.9, '#c5e08b'),
      ...paw(845, 200, 0.7, '#c5e08b'),
    ],
    front: [
      leaf(0, 0, 190, 70, '#5e9418'),
      leaf(0, 0, 80, 190, '#79b324'),
      leaf(0, 0, 150, 140, '#8fb821'),
      leaf(900, 0, -190, 70, '#5e9418'),
      leaf(900, 0, -80, 190, '#79b324'),
      leaf(900, 0, -150, 140, '#8fb821'),
      ...elephant(112, 530),
      ...lion(790, 535),
    ],
  },
  {
    id: 'princess',
    label: 'Princess castle',
    background: '#ffe0ee',
    heading: '#d12d68',
    text: '#5f2546',
    back: [
      ...tower(22, 300, 60, '#f9b9d3', '#ed3f7f'),
      ...tower(818, 300, 60, '#f9b9d3', '#ed3f7f'),
      { d: 'M0 520h60v-24h40v24h60v-24h40v24h60v-24h40v24h300v-24h40v24h60v-24h40v24h60v-24h40v24h60V640H0Z', fill: '#f9b9d3' },
      { d: star(50, 90, 24), fill: '#ffc300' },
      { d: star(850, 90, 24), fill: '#ffc300' },
    ],
    front: [
      { d: 'M390 96L378 22L420 56L450 10L480 56L522 22L510 96Z', fill: '#ffc300' },
      { d: circle(378, 22, 9), fill: '#ed3f7f' },
      { d: circle(450, 10, 9), fill: '#38b6ff' },
      { d: circle(522, 22, 9), fill: '#ed3f7f' },
      { d: heart(450, 72, 15), fill: '#ed3f7f' },
      { d: heart(108, 516, 40), fill: '#ed3f7f' },
      { d: heart(166, 560, 22), fill: '#f77fae' },
      { d: heart(792, 516, 40), fill: '#ed3f7f' },
      { d: heart(734, 560, 22), fill: '#f77fae' },
    ],
  },
  {
    id: 'superhero',
    label: 'Superhero',
    background: '#1b0b80',
    heading: '#e02020',
    text: '#1b0b80',
    back: [
      ...rays('#2c1aa8'),
      { d: 'M0 640V470h70v-50h60v90h60v60h520v-70h60v-90h60v60h70V640Z', fill: '#130860' },
      { d: 'M20 490h16v20h-16ZM84 440h14v18h-14ZM108 474h14v18h-14ZM20 536h16v20h-16ZM846 494h16v20h-16ZM790 440h14v18h-14ZM846 540h16v20h-16Z', fill: '#ffc300' },
    ],
    front: [
      { d: bolt(60, 34, 1.25), fill: '#ffc300' },
      { d: bolt(758, 34, 1.25), fill: '#ffc300' },
      { d: star(118, 530, 52), fill: '#e02020' },
      { d: star(118, 530, 30), fill: '#ffc300' },
      { d: star(782, 530, 52), fill: '#e02020' },
      { d: star(782, 530, 30), fill: '#ffc300' },
      { d: polygon([[300, 566], [345, 552], [390, 566], [345, 580]]), fill: '#ffc300' },
      { d: polygon([[510, 566], [555, 552], [600, 566], [555, 580]]), fill: '#ffc300' },
      { d: star(450, 566, 26), fill: '#ffc300' },
    ],
  },
  {
    id: 'party',
    label: 'Balloon party',
    background: '#fff1d6',
    heading: '#ed3f7f',
    text: '#1b0b80',
    back: [
      ...bunting(),
      { d: circle(36, 250, 9), fill: '#8fb821' },
      { d: circle(862, 250, 9), fill: '#ed3f7f' },
      { d: circle(250, 592, 10), fill: '#38b6ff' },
      { d: circle(340, 570, 7), fill: '#ed3f7f' },
      { d: circle(450, 600, 9), fill: '#ffc300' },
      { d: circle(560, 570, 7), fill: '#8fb821' },
      { d: circle(650, 592, 10), fill: '#8a5cf0' },
      { d: star(300, 610, 13), fill: '#ffc300' },
      { d: star(600, 610, 13), fill: '#ed3f7f' },
    ],
    front: [
      ...balloon(52, 380, 0.95, '#38b6ff'),
      ...balloon(116, 468, 0.95, '#ed3f7f'),
      ...balloon(848, 380, 0.95, '#ffc300'),
      ...balloon(784, 468, 0.95, '#8a5cf0'),
    ],
  },
];

export const GIFT_CARD_DESIGN_IDS = GIFT_CARD_DESIGNS.map((d) => d.id);

export function findGiftCardDesign(id: string): GiftCardDesign {
  return GIFT_CARD_DESIGNS.find((d) => d.id === id) ?? GIFT_CARD_DESIGNS[0];
}

export interface GiftCardText {
  childName: string;
  age: number | null;
  /** YYYY-MM-DD */
  partyDate: string;
}

function ordinal(n: number): string {
  const tens = n % 100;
  if (tens >= 11 && tens <= 13) return `${n}th`;
  return `${n}${({ 1: 'st', 2: 'nd', 3: 'rd' } as Record<number, string>)[n % 10] ?? 'th'}`;
}

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

/** "2026-12-20" -> "20 Dec 2026". Works on the text, so no time zone can shift it. */
export function formatPartyDate(date: string): string {
  const [y, m, d] = date.split('-').map(Number);
  if (!y || !m || !d) return '';
  return `${d} ${MONTHS[m - 1]} ${y}`;
}

/** "Love, Senuri" */
export function senderLine(card: GiftCardText): string {
  return `Love, ${card.childName}`;
}

/** "Senuri's 5th birthday · 20 Dec 2026" */
export function eventLine(card: GiftCardText): string {
  const what = card.age ? `${ordinal(card.age)} birthday` : 'party';
  const when = formatPartyDate(card.partyDate);
  return `${card.childName}'s ${what}${when ? ` · ${when}` : ''}`;
}
