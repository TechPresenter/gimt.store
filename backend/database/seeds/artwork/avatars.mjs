/** Portraits of invented people: odd numbers are women, even numbers men (see content/people.php). */
const SKIN = ['#F2C9A5', '#D9A47A', '#C68A5E', '#E8B68D', '#A96F48', '#E0AE85'];
const HAIR = ['#2A1B16', '#1D1A22', '#3B2318', '#17151C'];
const TOPS = ['#6D28D9', '#0B8A4B', '#E11D48', '#1D4ED8', '#F59E0B', '#0E7490', '#9B5CF6'];
const BACKS = ['#E4D8FE', '#FFE9A8', '#D9F7E7', '#FCE0E8', '#DCE7FF', '#FFE3CC'];

const womanBack = [
  (h) => `<path d="M66 118C60 52 98 34 128 34s68 18 62 84c-3 34 8 62 14 84H52c6-22 17-50 14-84z" fill="${h}"/>`,
  (h) => `<path d="M68 112C64 54 98 38 128 38s64 16 60 74c-2 24 2 40 2 52H66c0-12 4-28 2-52z" fill="${h}"/>`,
  (h) => `<circle cx="128" cy="34" r="25" fill="${h}"/><path d="M70 112C66 58 98 44 128 44s62 14 58 68c0 12-2 22-6 30H76c-4-8-6-18-6-30z" fill="${h}"/>`,
  (h) => `<path d="M68 110C64 54 98 38 128 38s64 16 60 72c-1 14-4 24-8 32H76c-4-8-7-18-8-32z" fill="${h}"/><path d="M178 112c26 12 26 60 8 104-8 8-24 6-26-6 8-30 14-62 2-86z" fill="${h}"/>`,
];
const womanFront = [
  (h) => `<path d="M80 108c2-34 22-50 50-50 26 0 46 16 47 50-20-6-36-18-46-34-10 18-28 30-51 34z" fill="${h}"/>`,
  (h) => `<path d="M80 110c-2-36 20-54 48-54s50 18 48 54c-6-14-14-24-24-30-20 8-52 8-66 4-4 8-6 16-6 26z" fill="${h}"/>`,
  (h) => `<path d="M80 106c2-32 22-48 48-48s46 16 48 48c-10-18-28-30-48-32-20 2-38 14-48 32z" fill="${h}"/>`,
];
const manHair = [
  (h) => `<path d="M76 108C70 60 98 40 130 40c34 0 56 22 50 68-4-14-8-24-16-30-24 6-50 4-68-4-10 8-16 18-20 34z" fill="${h}"/>`,
  (h) => `<path d="M77 106C70 66 92 48 112 46c30-14 76 2 67 60-4-12-8-20-14-26-20 2-40-2-54-12-6 14-24 18-34 38z" fill="${h}"/>`,
  (h) => `<g fill="${h}"><circle cx="90" cy="72" r="17"/><circle cx="108" cy="56" r="18"/><circle cx="131" cy="51" r="19"/><circle cx="153" cy="60" r="17"/><circle cx="167" cy="77" r="15"/><path d="M78 106c0-28 18-46 50-46s50 18 50 46c-4-12-10-20-18-24-22 4-46 4-64 0-8 6-14 14-18 24z"/></g>`,
];

function portrait(index) {
  const isWoman = index % 2 === 1, turn = Math.floor((index - 1) / 2);
  const pick = (list, shift = 0) => list[(turn + shift) % list.length];
  const skin = pick(SKIN, isWoman ? 0 : 2), hair = pick(HAIR, index), top = pick(TOPS, isWoman ? 2 : 0), back = pick(BACKS, isWoman ? 1 : 4);
  const brow = `stroke="${hair}" stroke-width="4" stroke-linecap="round" fill="none"`;
  const beard = !isWoman && turn % 3 === 1 ? `<path d="M81 116c2 40 22 56 47 56s45-16 47-56c-8 18-20 24-28 22-12-5-26-5-38 0-8 2-20-4-28-22z" fill="${hair}" opacity=".92"/>` : '';
  const glasses = turn % 4 === 2 ? '<g fill="#fff" fill-opacity=".25" stroke="#2B2A3D" stroke-width="3.5"><circle cx="108" cy="112" r="14"/><circle cx="148" cy="112" r="14"/><path d="M122 111q6-5 12 0" fill="none"/></g>' : '';
  const collar = isWoman
    ? `<path d="M100 194q28 30 56 0" fill="none" stroke="#fff" stroke-opacity=".55" stroke-width="5"/>`
    : `<path d="M106 188l22 24-20 16-16-32zM150 188l-22 24 20 16 16-32z" fill="#fff" fill-opacity=".85"/>`;
  return `<svg xmlns="http://www.w3.org/2000/svg" width="256" height="256" viewBox="0 0 256 256">
<rect width="256" height="256" fill="${back}"/><circle cx="206" cy="52" r="62" fill="#fff" opacity=".35"/>
${isWoman ? pick(womanBack)(hair) : ''}
<path d="M30 262c0-48 42-72 98-72s98 24 98 72z" fill="${top}"/>
<path d="M106 152h44v38c0 14-10 22-22 22s-22-8-22-22z" fill="${skin}"/><path d="M106 164q22 20 44 0v10q-22 20-44 0z" fill="#000" opacity=".12"/>
${collar}
<circle cx="79" cy="116" r="9" fill="${skin}"/><circle cx="177" cy="116" r="9" fill="${skin}"/>
<path d="M80 100c0-34 20-50 48-50s48 16 48 50c0 44-20 70-48 70s-48-26-48-70z" fill="${skin}"/>
${beard}
<path d="M98 97q10-6 20-1M138 96q10-5 20 1" ${brow}/>
<circle cx="108" cy="112" r="4.6" fill="#1C1A26"/><circle cx="148" cy="112" r="4.6" fill="#1C1A26"/><circle cx="109.6" cy="110.4" r="1.4" fill="#fff"/><circle cx="149.6" cy="110.4" r="1.4" fill="#fff"/>
<path d="M127 116q-5 12 3 13" fill="none" stroke="#000" stroke-opacity=".22" stroke-width="3" stroke-linecap="round"/>
<path d="M112 141q16 16 32 0z" fill="#fff" stroke="#8E3B3B" stroke-width="3" stroke-linejoin="round"/>
<circle cx="95" cy="130" r="8" fill="#E11D48" opacity=".13"/><circle cx="161" cy="130" r="8" fill="#E11D48" opacity=".13"/>
${isWoman ? `<path d="M79 102c0-38 20-56 49-56s49 18 49 56c-10-20-28-34-49-34s-39 14-49 34z" fill="${hair}"/>` + pick(womanFront)(hair) + '<circle cx="79" cy="130" r="3.5" fill="#F9CB1C"/><circle cx="177" cy="130" r="3.5" fill="#F9CB1C"/>' : pick(manHair)(hair)}
${glasses}</svg>`;
}

export const avatars = Object.fromEntries(Array.from({ length: 23 }, (_, i) => [`person-${String(i + 1).padStart(2, '0')}`, portrait(i + 1)]));
