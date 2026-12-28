// Fixed vector illustrations, no remote assets or user-supplied markup. One per source.
const range = (n, fn) => Array.from({ length: n }, (_, i) => fn(i)).join('');
const group = (content, cls = '', transform = '') =>
  `<g class="${cls}" transform="${transform}">${content}</g>`;
const path = (d, fill = 'none', stroke = 'none', width = 1) =>
  `<path d="${d}" fill="${fill}" stroke="${stroke}" stroke-width="${width}"/>`;
const circle = (x, y, r, fill) => `<circle cx="${x}" cy="${y}" r="${r}" fill="${fill}"/>`;
const star = (x, y, r) =>
  group(
    path('M0 -7Q1 -1 5 0Q1 1 0 7Q-1 1 -5 0Q-1 -1 0 -7', 'white'),
    'spark',
    `translate(${x} ${y}) scale(${r / 7})`,
  );
const stars = () =>
  range(38, (i) => circle((i * 73 + 11) % 186, (i * i * 7 + 15) % 110, 0.5 + (i % 4) / 4, '#ffffffaa')) +
  star(31, 35, 5) +
  star(122, 19, 4) +
  star(154, 66, 7) +
  star(80, 96, 3);
const pine = (x, y, h, c) =>
  group(
    path('M0 -50L-6 -33L-3 -35L-11 -22L-7 -23L-14 -8L-2 -10V0H2V-10L14 -8L7 -23L11 -22L3 -35L6 -33Z', c),
    '',
    `translate(${x} ${y}) scale(${h / 50})`,
  );
const a = 'var(--accent)',
  b = 'var(--second)';
const artwork = {
  moon: () =>
    stars() +
    circle(79, 57, 51, '#afadff12') +
    circle(79, 57, 39, '#9b94ff30') +
    group(
      path('M94 30A31 31 0 1 0 110 69A29 29 0 0 1 94 30', '#fff5d5') + star(99, 47, 10) + star(112, 35, 4),
      'float',
    ) +
    path('M0 89L20 77L44 88L64 80L106 104L140 79L146 80L165 69L210 103V140H0Z', '#7861c6') +
    path('M0 65L27 83L41 80L99 112L142 93L190 105L238 74V140H0Z', '#443c99') +
    path('M0 92Q80 85 115 119Q164 110 225 91V140H0Z', '#292557') +
    range(18, (i) => pine(i * 13, 146, 25 + Math.cos(i * 0.38) * 12 + ((i * 31) % 22), '#171632')) +
    path('M0 125Q55 108 77 126T240 105V140H0Z', '#14152e'),
  tide: () =>
    circle(90, 63, 38, b) +
    circle(90, 63, 33, '#ff754c') +
    path('M7 23H63M21 29H48M125 54H185M144 48H169M80 80H109', 'none', '#f8e6bf', 2) +
    range(3, (i) => path(`M${120 + i * 16} ${22 + i * 6}q6 -3 9 2q4 -6 9 -5`, 'none', '#082c40', 1.8)) +
    range(4, (i) =>
      group(
        path(
          'M-16 82Q25 37 61 85T151 90T254 83V171H-16Z',
          ['#b3ddda', '#41b7bf', '#08728a', '#084660'][i],
          '#e7ffed',
          2,
        ) +
          range(5, (j) =>
            path(`M-16 ${88 + j * 5}Q25 ${43 + j * 5} 61 ${91 + j * 5}t90 5t103 -7`, 'none', '#d5fff993', 1),
          ),
        'swell',
        `translate(${-i * 9} ${i * 13})`,
      ),
    ) +
    path('M-10 56Q41 -3 84 54Q46 42 39 85T-10 141Z', '#106083', '#e2f5e9', 3) +
    path('M0 54Q50 4 85 54Q72 44 66 64L61 50L50 62L50 48Q24 46 0 76Z', '#f4f4dc') +
    range(12, (i) => circle(13 + i * 7, 24 + ((i * i * 3) % 23), (i % 3) + 1, '#f4fcf6')),
  rpm: () =>
    range(7, (i) => path(`M${100 + i * 18} 0l-78 140h8L${108 + i * 18} 0Z`, i % 3 === 0 ? b : '#ffffff16')) +
    range(
      36,
      (i) =>
        `<rect x="${(i % 9) * 13}" y="${Math.floor(i / 9) * 13}" width="13.2" height="13.2" transform="skewX(-23)" fill="${i % 2 ? '#ffffffba' : '#0a111f'}"/>`,
    ) +
    circle(89, 80, 61, '#131622') +
    circle(89, 80, 56, '#2c303a') +
    circle(89, 80, 54, '#11131e') +
    range(41, (i) =>
      group(
        path('M89 31V' + (i % 5 === 0 ? 46 : 37), 'none', i >= 30 ? a : '#f5fcff', i % 5 === 0 ? 3.5 : 1.6),
        '',
        `rotate(${-122 + i * 6} 89 80)`,
      ),
    ) +
    group(path('M84 74L130 54L92 85Z', a), 'needle') +
    circle(89, 80, 9, '#060810') +
    circle(89, 80, 6, '#d7e2ea') +
    range(5, (i) => path(`M${62 + 11 * i} 101h8l-5 10h-8Z`, i === 4 ? a : b)),
  tape: () =>
    stars() +
    range(4, (i) => path(`M0 ${100 + i * 6}L180 ${28 + i * 6}`, 'none', [a, '#fe9553', b, '#e3b1ff'][i], 5)) +
    group(
      `<rect x="17" y="24" rx="8" width="140" height="91" stroke="#351838" stroke-width="4" fill="#ffb5ab"/>
    <rect x="23" y="30" rx="5" width="128" height="79" fill="#643974"/>
    <rect x="30" y="36" rx="4" width="114" height="55" fill="#ffefc2"/>
    <path d="M37 43h65m7 0h24" stroke="#ae7186" stroke-width="2"/>
    <path d="M30 66H144" stroke="#e85a87" stroke-width="29"/>
    <path d="M30 66H144" stroke="#ff9442" stroke-width="12"/>
    <rect x="45" y="54" rx="14" width="84" height="26" fill="#2c143e"/>
    <path d="M49 114L57 95H118L126 114Z" fill="#aa658d" stroke="#381948" stroke-width="2"/>` +
        [60, 114]
          .map(
            (x) =>
              circle(x, 67, 10, '#fdf1cd') +
              group(
                range(8, (i) =>
                  path(`M${x} 59v5`, 'none', '#553762', 2).replace(
                    '/>',
                    ` transform="rotate(${45 * i} ${x} 67)"/>`,
                  ),
                ),
                'spool',
              ) +
              circle(x, 67, 4, '#2c143e') +
              circle(x, 105, 4, '#331e49'),
          )
          .join(''),
      '',
      'rotate(-11 88 70)',
    ) +
    star(160, 93, 13) +
    star(18, 53, 8),
  ruby: () =>
    range(14, (i) =>
      group(
        path('M78 80 Q60 46 78 -9 Q96 46 78 80', 'none', '#fed49342', 1),
        '',
        `rotate(${(i * 360) / 14} 78 80)`,
      ),
    ) +
    path('M75 41Q52 4 14 29Q39 54 75 41M92 39Q118 8 155 17Q144 48 92 39', '#44958b', '#f2ca78', 1.5) +
    path('M24 28Q73 31 80 46M88 43Q125 22 148 20', 'none', '#ffda7f', 1.4) +
    group(
      path('M62 42L55 19L73 27L81 8L89 27L108 18L100 44Z', '#ec3956', '#ffe4a6', 2) +
        circle(81, 81, 49, '#bd123f') +
        circle(81, 81, 44, '#ffd9a1') +
        circle(81, 81, 40, '#8e1534') +
        range(6, (i) =>
          group(
            path('M81 81L82 39', 'none', '#ffd9a1', 3) +
              range(5, (j) =>
                group(
                  path(
                    'M0 -7 Q-11 0 -4 5 Q3 10 5 2 Q7 -3 0 -7',
                    j % 2 ? '#f84365' : '#ce1748',
                    '#f87878',
                    1,
                  ) + circle(-1, -2, 1.8, '#fff2dc'),
                  '',
                  'translate(' + [89, 101, 108, 95, 89][j] + ' ' + [50, 55, 64, 65, 73][j] + ')',
                ),
              ),
            '',
            `rotate(${60 * i} 81 81)`,
          ),
        ) +
        circle(81, 81, 6, '#ffd9a1'),
      '',
      'rotate(-13 81 81)',
    ) +
    star(137, 84, 8) +
    star(29, 56, 6) +
    star(17, 97, 5),
  camp: () =>
    circle(108, 43, 29, '#ffe9a7') +
    path('M0 51L34 28L57 48L85 30L123 61L154 40L198 55L222 119H0Z', '#5d9891') +
    path('M0 67L71 53L131 84L194 64L230 124H0Z', '#2e7168') +
    range(19, (i) => pine(i * 12, 114, ((i * 17) % 47) + 34, '#144d4b')) +
    path('M0 102Q50 82 110 103T240 100V140H0Z', '#0e3537') +
    pine(19, 113, 113, '#092e30') +
    pine(159, 112, 92, '#092e30') +
    pine(182, 122, 110, '#092e30') +
    path('M37 112L71 61L103 62L135 106L104 115Z', '#ff9d38', '#ffe4ae', 2) +
    path('M39 112L71 61L104 115Z', '#ffd98c') +
    path('M56 113L71 74L86 114Z', '#983e22') +
    group(
      path('M88 126Q73 120 90 102Q88 111 97 111Q103 123 88 126', '#ff6534') + circle(89, 121, 5, '#fff595'),
      'flame',
    ) +
    path('M78 129l25 -3m-26 0l23 5', 'none', '#b96a31', 4) +
    star(57, 24, 4),
};
export function illustrate(stage, card, edition, kind) {
  const scene = Object.hasOwn(artwork, edition) && kind !== 'scene' ? edition : '';
  if (stage.dataset.art === scene) return;
  card.querySelector('.landscape')?.remove();
  stage.dataset.art = scene;
  if (!scene) return;
  const layer = document.createElement('div');
  layer.className = 'landscape';
  layer.setAttribute('aria-hidden', 'true');
  // Parse only the closed set of local vector primitives above.
  const svg = new DOMParser().parseFromString(
    `<svg xmlns="${card.querySelector('svg').namespaceURI}"  viewBox="0 0 220 140" preserveAspectRatio="xMinYMid meet">${artwork[scene]()}</svg>`,
    'image/svg+xml',
  );
  layer.append(document.importNode(svg.documentElement, true));
  card.prepend(layer);
}
