/**
 * Free illustrated scene art for Anime Studio.
 *
 * The free Pollinations endpoint allows only one image every 45 seconds per
 * network, so it cannot always paint every scene. These original SVG scenes
 * are drawn locally with no network call. They use the chosen art style, the
 * idea keywords and the scene position to build a layered anime-style frame:
 * sky, sun or moon, clouds, skyline or land, a character silhouette and style
 * effects. They are stored and served exactly like AI-painted scenes.
 */

type SceneArtInput = {
  styleId: string;
  prompt: string;
  idea: string;
  index: number;
  total: number;
  format?: "wide" | "portrait";
};

type Palette = {
  sky: [string, string, string, string];
  sun: string;
  glow: string;
  far: string;
  mid: string;
  near: string;
  accent: string;
  accent2: string;
  figure: string;
  rim: string;
  ground: string;
  night: boolean;
};

const PALETTES: Record<string, Palette> = {
  shonen: {
    sky: ["#140b2e", "#5b1f63", "#e8544f", "#ffd27a"],
    sun: "#fff3c4",
    glow: "#ff8a4c",
    far: "#3a1a4e",
    mid: "#221034",
    near: "#0d0718",
    accent: "#ffb347",
    accent2: "#ff5e7e",
    figure: "#0b0614",
    rim: "#ffd9a0",
    ground: "#0d0718",
    night: false,
  },
  shojo: {
    sky: ["#7c5fbf", "#c58fd9", "#f7bcd6", "#ffe9f0"],
    sun: "#fff8fc",
    glow: "#ffd0e4",
    far: "#8a6cbf",
    mid: "#5b438c",
    near: "#2a1c4a",
    accent: "#ff8fb8",
    accent2: "#b892ff",
    figure: "#221638",
    rim: "#fff0f7",
    ground: "#2a1c4a",
    night: false,
  },
  cyberpunk: {
    sky: ["#040512", "#101038", "#2c1a5e", "#0b2946"],
    sun: "#9ff3ff",
    glow: "#22d3ee",
    far: "#0d0a26",
    mid: "#120b2c",
    near: "#06040f",
    accent: "#22d3ee",
    accent2: "#f472b6",
    figure: "#06040d",
    rim: "#67e8f9",
    ground: "#05040d",
    night: true,
  },
  fantasy: {
    sky: ["#03141a", "#0b3134", "#2f6a5d", "#e6c776"],
    sun: "#fff4cf",
    glow: "#f6d37f",
    far: "#123c3c",
    mid: "#0d2a2c",
    near: "#061318",
    accent: "#fbbf24",
    accent2: "#5eead4",
    figure: "#051217",
    rim: "#fde68a",
    ground: "#061318",
    night: false,
  },
  slice: {
    sky: ["#4a7bc4", "#8ebdf0", "#ffd9b0", "#fff0d9"],
    sun: "#fff7e6",
    glow: "#ffe0a8",
    far: "#7d95c2",
    mid: "#4f5f8f",
    near: "#26304f",
    accent: "#ffb26b",
    accent2: "#67c7e8",
    figure: "#1f2742",
    rim: "#fff3dc",
    ground: "#1f2742",
    night: false,
  },
  mecha: {
    sky: ["#050b16", "#122038", "#274769", "#9bd7f0"],
    sun: "#e6f8ff",
    glow: "#38bdf8",
    far: "#152b45",
    mid: "#0d1b2e",
    near: "#050b14",
    accent: "#38bdf8",
    accent2: "#fb923c",
    figure: "#050b14",
    rim: "#93e4ff",
    ground: "#050b14",
    night: true,
  },
  thriller: {
    sky: ["#04050f", "#0d1026", "#241436", "#4b1d3d"],
    sun: "#f4e7ff",
    glow: "#d9465f",
    far: "#14102b",
    mid: "#0c0a1d",
    near: "#05040c",
    accent: "#f43f5e",
    accent2: "#2dd4bf",
    figure: "#04030a",
    rim: "#fda4af",
    ground: "#04030a",
    night: true,
  },
  sports: {
    sky: ["#0c4a8a", "#2a7fd4", "#7cc4f5", "#ffe3a8"],
    sun: "#fffbe8",
    glow: "#ffb347",
    far: "#285a8f",
    mid: "#173a61",
    near: "#0c2038",
    accent: "#ffb347",
    accent2: "#34d399",
    figure: "#0a1930",
    rim: "#fde68a",
    ground: "#0a1930",
    night: false,
  },
};

function hashString(value: string): number {
  let hash = 2166136261;
  for (let i = 0; i < value.length; i++) {
    hash ^= value.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return hash >>> 0;
}

function makeRng(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function mountains(rng: () => number, baseY: number, height: number, color: string, opacity = 1): string {
  let points = `0,720 0,${baseY}`;
  const steps = 9;
  for (let i = 1; i <= steps; i++) {
    const x = (1280 / steps) * i;
    const peak = baseY - height * (0.35 + rng() * 0.65);
    const valley = baseY - height * (0.05 + rng() * 0.3);
    points += ` ${x - 1280 / steps / 2},${valley.toFixed(1)} ${x},${peak.toFixed(1)}`;
  }
  points += ` 1280,720`;
  return `<polygon points="${points}" fill="${color}" opacity="${opacity}"/>`;
}

function skyline(
  rng: () => number,
  baseY: number,
  maxHeight: number,
  color: string,
  windowColor: string,
  windows = true,
): string {
  let out = "";
  let x = -20;
  while (x < 1300) {
    const width = 34 + rng() * 62;
    const height = maxHeight * (0.3 + rng() * 0.7);
    const y = baseY - height;
    out += `<rect x="${x.toFixed(1)}" y="${y.toFixed(1)}" width="${width.toFixed(1)}" height="${(720 - y).toFixed(1)}" fill="${color}"/>`;
    if (rng() > 0.6) {
      out += `<rect x="${(x + width * 0.3).toFixed(1)}" y="${(y - 18 - rng() * 26).toFixed(1)}" width="4" height="34" fill="${color}"/>`;
    }
    if (windows) {
      for (let wy = y + 10; wy < 700; wy += 15) {
        for (let wx = x + 6; wx < x + width - 6; wx += 11) {
          if (rng() > 0.55) {
            out += `<rect x="${wx.toFixed(1)}" y="${wy.toFixed(1)}" width="4" height="5.5" fill="${rng() > 0.35 ? windowColor : "#fbbf24"}" opacity="${(0.45 + rng() * 0.5).toFixed(2)}"/>`;
          }
        }
      }
    }
    x += width + 3 + rng() * 12;
  }
  return out;
}

function clouds(rng: () => number, color: string, count: number, yMin: number, yMax: number): string {
  let out = "";
  for (let i = 0; i < count; i++) {
    const cx = rng() * 1280;
    const cy = yMin + rng() * (yMax - yMin);
    const scale = 0.7 + rng() * 1.3;
    out += `<g transform="translate(${cx.toFixed(0)},${cy.toFixed(0)}) scale(${scale.toFixed(2)})" fill="${color}" opacity="${(0.25 + rng() * 0.35).toFixed(2)}">`;
    out += `<ellipse cx="0" cy="0" rx="130" ry="34"/><ellipse cx="-80" cy="12" rx="86" ry="26"/><ellipse cx="86" cy="10" rx="98" ry="28"/><ellipse cx="24" cy="-22" rx="68" ry="30"/></g>`;
  }
  return out;
}

function stars(rng: () => number, count = 70): string {
  let out = "";
  for (let i = 0; i < count; i++) {
    const x = rng() * 1280;
    const y = rng() * 380;
    const size = 0.8 + rng() * 2;
    out += `<circle cx="${x.toFixed(0)}" cy="${y.toFixed(0)}" r="${size.toFixed(1)}" fill="#ffffff" opacity="${(0.3 + rng() * 0.7).toFixed(2)}"/>`;
  }
  return out;
}

function petals(rng: () => number, color: string, count = 28): string {
  let out = "";
  for (let i = 0; i < count; i++) {
    const x = rng() * 1280;
    const y = rng() * 720;
    const rot = rng() * 360;
    const s = 0.6 + rng() * 1.2;
    out += `<ellipse cx="${x.toFixed(0)}" cy="${y.toFixed(0)}" rx="${(7 * s).toFixed(1)}" ry="${(3.4 * s).toFixed(1)}" fill="${color}" opacity="${(0.35 + rng() * 0.55).toFixed(2)}" transform="rotate(${rot.toFixed(0)} ${x.toFixed(0)} ${y.toFixed(0)})"/>`;
  }
  return out;
}

function rain(rng: () => number, color: string, count = 90): string {
  let out = "";
  for (let i = 0; i < count; i++) {
    const x = rng() * 1400 - 60;
    const y = rng() * 720;
    const len = 26 + rng() * 46;
    out += `<line x1="${x.toFixed(0)}" y1="${y.toFixed(0)}" x2="${(x - len * 0.32).toFixed(0)}" y2="${(y + len).toFixed(0)}" stroke="${color}" stroke-width="${(1 + rng() * 1.4).toFixed(1)}" opacity="${(0.12 + rng() * 0.35).toFixed(2)}" stroke-linecap="round"/>`;
  }
  return out;
}

function sparkles(rng: () => number, color: string, count = 24): string {
  let out = "";
  for (let i = 0; i < count; i++) {
    const x = rng() * 1280;
    const y = rng() * 560;
    const s = 6 + rng() * 14;
    out += `<path d="M${x.toFixed(0)},${(y - s).toFixed(0)} Q${x.toFixed(0)},${y.toFixed(0)} ${(x + s).toFixed(0)},${y.toFixed(0)} Q${x.toFixed(0)},${y.toFixed(0)} ${x.toFixed(0)},${(y + s).toFixed(0)} Q${x.toFixed(0)},${y.toFixed(0)} ${(x - s).toFixed(0)},${y.toFixed(0)} Q${x.toFixed(0)},${y.toFixed(0)} ${x.toFixed(0)},${(y - s).toFixed(0)} Z" fill="${color}" opacity="${(0.35 + rng() * 0.55).toFixed(2)}"/>`;
  }
  return out;
}

/**
 * A cel-shaded anime character in three-quarter view with rim light: hair
 * volume, a face with one large eye, a trimmed jacket and a flowing scarf.
 */
function figure(
  x: number,
  baseY: number,
  scale: number,
  palette: Palette,
  variant: number,
  wind = 1,
): string {
  const hair = palette.figure;
  const hairLit = palette.near;
  const skin = "#f6d5c0";
  const skinShade = "#d9ad95";
  const jacket = palette.figure;
  const jacketLit = palette.mid;
  const w = wind;
  const backHair =
    variant % 3 === 0
      ? `<path d="M-58,-352 C-84,-300 -70,-262 -96,-228 C-56,-244 -40,-276 -42,-306 Z" fill="${hair}"/>`
      : variant % 3 === 1
        ? `<path d="M-62,-346 C-96,-300 -86,-236 -118,-206 C-74,-216 -58,-264 -46,-310 Z" fill="${hair}"/><path d="M52,-350 C84,-308 78,-246 104,-214 C66,-230 56,-272 48,-316 Z" fill="${hair}"/>`
        : `<path d="M-60,-352 C-72,-392 72,-392 60,-352 Z" fill="${hair}"/><path d="M-64,-330 C-98,-276 -80,-218 -104,-186 C-68,-204 -54,-252 -46,-300 Z" fill="${hair}"/>`;
  const fringe =
    variant % 3 === 0
      ? `<path d="M-60,-338 C-66,-404 -30,-428 6,-430 C44,-426 72,-398 62,-334 L44,-362 L34,-322 L18,-366 L2,-318 L-14,-368 L-30,-324 L-44,-364 Z" fill="${hair}"/>`
      : variant % 3 === 1
        ? `<path d="M-62,-336 C-72,-410 -20,-434 14,-430 C50,-424 74,-392 62,-330 L48,-368 L36,-326 L20,-378 L4,-328 L-12,-380 L-28,-330 L-46,-370 Z" fill="${hair}"/>`
        : `<path d="M-64,-330 C-80,-404 -34,-440 6,-436 C54,-430 84,-392 66,-322 L58,-352 L46,-304 L30,-364 L12,-310 L-6,-372 L-24,-320 L-44,-366 Z" fill="${hair}"/><path d="M62,-334 C86,-296 74,-240 96,-198 C62,-224 56,-278 50,-316 Z" fill="${hair}"/>`;
  const cape =
    variant % 2 === 1
      ? `<path d="M-58,-230 C-${104 + w * 24},-176 -${128 + w * 46},-92 -${118 + w * 58},-10 L-46,-34 L-50,-192 Z" fill="${hair}" opacity="0.96"/><path d="M-${92 + w * 22},-158 C-${100 + w * 30},-116 -${102 + w * 36},-70 -${102 + w * 44},-34" stroke="${palette.accent}" stroke-width="3" fill="none" opacity="0.5"/>`
      : "";
  const scarf = `<g>
    <path d="M-42,-270 C-20,-286 20,-286 42,-270 L37,-236 C16,-250 -16,-250 -37,-236 Z" fill="${palette.accent}"/>
    <path d="M-34,-262 C-96,-272 -${152 + w * 30},-246 -${200 + w * 44},-206 L-${188 + w * 40},-176 C-${144 + w * 28},-212 -84,-232 -30,-230 Z" fill="${palette.accent}"/>
    <path d="M-34,-262 C-96,-272 -${152 + w * 30},-246 -${200 + w * 44},-206" stroke="${palette.rim}" stroke-width="3" fill="none" opacity="0.55"/>
    <path d="M-${160 + w * 32},-224 L-${176 + w * 38},-190" stroke="${palette.accent2}" stroke-width="5" opacity="0.55"/>
  </g>`;
  return `<g transform="translate(${x.toFixed(1)},${baseY.toFixed(1)}) scale(${scale.toFixed(3)})">
    ${backHair}
    ${cape}
    <!-- torso and jacket -->
    <path d="M-122,0 C-118,-72 -96,-142 -58,-176 L-34,-206 L34,-206 L58,-176 C96,-142 118,-72 122,0 Z" fill="${jacket}"/>
    <path d="M-34,-206 L0,-160 L34,-206 L22,-212 L0,-184 L-22,-212 Z" fill="${palette.accent}" opacity="0.9"/>
    <path d="M0,-184 L0,0" stroke="${palette.rim}" stroke-width="3" opacity="0.35"/>
    <path d="M-96,-70 C-84,-118 -66,-148 -48,-170" stroke="${jacketLit}" stroke-width="10" fill="none" opacity="0.8" stroke-linecap="round"/>
    <path d="M96,-70 C84,-118 66,-148 48,-170" stroke="${jacketLit}" stroke-width="10" fill="none" opacity="0.8" stroke-linecap="round"/>
    <path d="M72,-168 C106,-136 122,-84 126,-22" stroke="${palette.rim}" stroke-width="5" fill="none" opacity="0.8" stroke-linecap="round"/>
    <path d="M-74,-30 L-70,-120 L-58,-122 L-60,-28 Z" fill="${palette.accent}" opacity="0.35"/>
    <!-- neck -->
    <path d="M-13,-252 L-10,-210 L10,-210 L13,-252 Z" fill="${skinShade}"/>
    <!-- head -->
    <ellipse cx="0" cy="-330" rx="53" ry="62" fill="${skin}"/>
    <path d="M-53,-330 C-50,-294 -28,-266 -2,-258 C26,-262 50,-292 53,-330 Z" fill="${skin}"/>
    <path d="M-53,-336 C-56,-374 -24,-394 4,-394 C36,-392 56,-368 53,-330 C50,-360 32,-378 8,-380 C-18,-382 -42,-364 -53,-336 Z" fill="${hairLit}" opacity="0.75"/>
    <ellipse cx="-4" cy="-328" rx="53" ry="60" fill="${skin}" opacity="0.55"/>
    <path d="M38,-314 C46,-318 50,-330 49,-340 C44,-334 40,-326 34,-322 Z" fill="${skinShade}" opacity="0.55"/>
    <!-- ear -->
    <ellipse cx="-50" cy="-322" rx="9" ry="15" fill="${skin}"/>
    <!-- hair front -->
    ${fringe}
    <path d="M-44,-368 C-28,-392 2,-402 28,-398" stroke="${palette.rim}" stroke-width="4" fill="none" opacity="0.45" stroke-linecap="round"/>
    <path d="M22,-404 C40,-392 52,-372 54,-352" stroke="${palette.rim}" stroke-width="3.5" fill="none" opacity="0.5" stroke-linecap="round"/>
    <!-- visible eye (three-quarter view) -->
    <path d="M14,-338 C22,-350 40,-350 46,-338 C40,-326 22,-326 14,-338 Z" fill="#fff8f2"/>
    <ellipse cx="31" cy="-338" rx="10" ry="11" fill="${palette.accent}"/>
    <ellipse cx="31" cy="-338" rx="5.5" ry="7" fill="${palette.near}"/>
    <circle cx="28" cy="-342" r="3.4" fill="#ffffff"/>
    <path d="M12,-342 C20,-354 42,-356 48,-342" stroke="${hair}" stroke-width="5" fill="none" stroke-linecap="round"/>
    <path d="M16,-357 C26,-363 38,-363 46,-358" stroke="${hair}" stroke-width="3.5" fill="none" stroke-linecap="round" opacity="0.9"/>
    <!-- far brow and mouth -->
    <path d="M-22,-352 C-14,-358 -6,-358 0,-354" stroke="${hair}" stroke-width="3.5" fill="none" stroke-linecap="round" opacity="0.75"/>
    <path d="M20,-300 C27,-296 34,-297 38,-301" stroke="${palette.near}" stroke-width="3.2" fill="none" stroke-linecap="round"/>
    <!-- cheek rim -->
    <path d="M40,-306 C48,-310 52,-320 52,-330" stroke="${palette.rim}" stroke-width="3" fill="none" opacity="0.5" stroke-linecap="round"/>
    ${scarf}
  </g>`;
}

function mechaSilhouette(x: number, baseY: number, scale: number, palette: Palette, rng: () => number): string {
  let lights = "";
  for (let i = 0; i < 10; i++) {
    lights += `<rect x="${(-130 + rng() * 260).toFixed(0)}" y="${(-360 + rng() * 200).toFixed(0)}" width="7" height="4" fill="${palette.accent2}" opacity="${(0.5 + rng() * 0.5).toFixed(2)}"/>`;
  }
  return `<g transform="translate(${x.toFixed(0)},${baseY.toFixed(0)}) scale(${scale.toFixed(2)})" fill="${palette.figure}">
    <path d="M-150,0 L-120,-250 L-86,-320 L-160,-336 L-186,-300 L-170,-350 L-84,-384 L-58,-470 L-30,-486 L-22,-440 L22,-440 L30,-486 L58,-470 L84,-384 L170,-350 L186,-300 L160,-336 L86,-320 L120,-250 L150,0 Z"/>
    <circle cx="0" cy="-430" r="10" fill="${palette.accent}"/>
    <path d="M-46,-400 L46,-400 L34,-360 L-34,-360 Z" fill="${palette.mid}"/>
    <rect x="-96" y="-240" width="192" height="26" rx="10" fill="${palette.mid}"/>
    <path d="M-96,-214 L-140,-40 L-96,-54 L-62,-214 Z" fill="${palette.figure}"/>
    <path d="M96,-214 L140,-40 L96,-54 L62,-214 Z" fill="${palette.figure}"/>
    ${lights}
    <path d="M-154,-336 L-176,-306 L-166,-346 Z" fill="${palette.rim}" opacity="0.7"/>
    <circle cx="0" cy="-432" r="22" fill="${palette.accent}" opacity="0.25"/>
  </g>`;
}

export function renderSceneArt(input: SceneArtInput): string {
  const styleId = Object.prototype.hasOwnProperty.call(PALETTES, input.styleId) ? input.styleId : "shonen";
  const base = PALETTES[styleId];
  const text = `${input.prompt} ${input.idea}`.toLowerCase();
  const isNight = base.night || /night|midnight|dark|moon|star|space|orbit|galaxy/.test(text);
  const hasRain = /rain|storm|wet|monsoon/.test(text);
  const hasCity = /city|street|neon|shop|stall|tower|cyber|building/.test(text) || styleId === "cyberpunk";
  const hasSea = /sea|ocean|beach|harbor|boat|ship|lake|river|water/.test(text);
  const hasForest = /forest|tree|wood|garden|leaf|flower|blossom|moss/.test(text);
  const hasSpace = /space|orbit|planet|galaxy|star|moon/.test(text);
  const hasMecha = /mecha|robot|titan|pilot|armor|machine/.test(text) || styleId === "mecha";
  const hasPetals = styleId === "shojo" || /sakura|cherry|blossom|petal|spring/.test(text);
  const closeUp = /close-up|close up|low-angle|low angle/.test(text) || (input.index > 0 && input.index < input.total - 1 && input.index % 2 === 1);
  const ending = input.index === input.total - 1;
  const seed = hashString(`${input.prompt}|${input.idea}|${input.index}|${styleId}`);
  const rng = makeRng(seed);
  const palette: Palette = { ...base };

  // Ending scenes lean warmer and calmer.
  if (ending) {
    palette.sky = [base.sky[0], base.sky[1], base.accent2, base.glow] as [string, string, string, string];
    palette.glow = "#ffd6a0";
  }
  if (hasRain) {
    palette.sky = ["#050714", "#0d1230", "#1d2752", "#314b72"];
    palette.night = true;
  }
  if (hasSea) {
    palette.sky = [palette.sky[0], palette.sky[1], "#3d8fb8", "#bfe7f5"] as [string, string, string, string];
  }
  if (hasForest) {
    palette.sky = [palette.sky[0], palette.sky[1], "#4d8a6a", "#d9e8a8"] as [string, string, string, string];
  }

  const horizon = 500 + rng() * 30;
  const sunX = closeUp ? 900 + rng() * 120 : 260 + rng() * 760;
  const sunY = 150 + rng() * 150;
  const sunRadius = 56 + rng() * 70;

  let body = "";

  // Sky and ambient glow.
  body += `<rect width="1280" height="720" fill="url(#sky)"/>`;
  if (isNight || hasSpace) body += stars(rng, hasSpace ? 110 : 75);
  body += `<circle cx="${sunX.toFixed(0)}" cy="${sunY.toFixed(0)}" r="${(sunRadius * 2.6).toFixed(0)}" fill="url(#sunGlow)" opacity="0.7"/>`;
  body += `<circle cx="${sunX.toFixed(0)}" cy="${sunY.toFixed(0)}" r="${sunRadius.toFixed(0)}" fill="${palette.sun}" opacity="0.95"/>`;
  if (styleId === "shojo" || hasPetals) {
    body += `<circle cx="${sunX.toFixed(0)}" cy="${sunY.toFixed(0)}" r="${(sunRadius * 1.35).toFixed(0)}" fill="none" stroke="${palette.glow}" stroke-width="3" opacity="0.5"/>`;
  }
  body += clouds(rng, isNight ? "rgba(160,190,255,0.22)" : "#ffffff", 5, 90, 300);

  // Distant skyline or mountains.
  if (hasCity) {
    body += skyline(rng, horizon, 300, palette.far, palette.accent, true);
    body += `<rect x="0" y="${(horizon + 4).toFixed(0)}" width="1280" height="240" fill="url(#groundFade)"/>`;
    body += skyline(rng, horizon + 70, 180, palette.mid, palette.accent2, true);
  } else {
    body += mountains(rng, horizon, 190, palette.far, 0.9);
    body += mountains(rng, horizon + 55, 130, palette.mid, 0.95);
  }

  // Sea or ground.
  if (hasSea) {
    body += `<rect x="0" y="${(horizon + 30).toFixed(0)}" width="1280" height="${(720 - horizon).toFixed(0)}" fill="url(#water)"/>`;
    for (let i = 0; i < 18; i++) {
      const y = horizon + 50 + i * 11;
      const w = 80 + rng() * 260;
      body += `<rect x="${(sunX - w / 2 + (rng() - 0.5) * 220).toFixed(0)}" y="${y.toFixed(0)}" width="${w.toFixed(0)}" height="3" rx="2" fill="${palette.rim}" opacity="${(0.08 + rng() * 0.22).toFixed(2)}"/>`;
    }
    body += `<rect x="0" y="${(horizon + 24).toFixed(0)}" width="1280" height="8" fill="${palette.rim}" opacity="0.25"/>`;
  } else if (!hasCity) {
    body += `<path d="M0,${(horizon + 80).toFixed(0)} C240,${(horizon + 30).toFixed(0)} 420,${(horizon + 96).toFixed(0)} 640,${(horizon + 62).toFixed(0)} C860,${(horizon + 28).toFixed(0)} 1080,${(horizon + 80).toFixed(0)} 1280,${(horizon + 44).toFixed(0)} L1280,720 L0,720 Z" fill="${palette.ground}"/>`;
  } else {
    body += `<rect x="0" y="${(horizon + 120).toFixed(0)}" width="1280" height="140" fill="${palette.ground}"/>`;
  }

  // Style landmarks.
  if (styleId === "fantasy" || /floating|island|magic|ruin|castle|shrine|torii/.test(text)) {
    // Floating islands and a torii-like gate silhouette.
    for (let i = 0; i < 3; i++) {
      const ix = 180 + rng() * 900;
      const iy = 250 + rng() * 160;
      const iw = 70 + rng() * 90;
      body += `<g opacity="0.9"><ellipse cx="${ix.toFixed(0)}" cy="${iy.toFixed(0)}" rx="${iw.toFixed(0)}" ry="16" fill="${palette.mid}"/><path d="M${(ix - iw * 0.55).toFixed(0)},${iy.toFixed(0)} L${(ix + iw * 0.55).toFixed(0)},${iy.toFixed(0)} L${(ix + iw * 0.18).toFixed(0)},${(iy + 70 + rng() * 50).toFixed(0)} L${(ix - iw * 0.12).toFixed(0)},${(iy + 40).toFixed(0)} Z" fill="${palette.near}"/><rect x="${(ix - 2).toFixed(0)}" y="${(iy - 46).toFixed(0)}" width="4" height="44" fill="${palette.near}"/><circle cx="${ix.toFixed(0)}" cy="${(iy - 52).toFixed(0)}" r="18" fill="${palette.accent}" opacity="0.75"/></g>`;
    }
    const gateX = closeUp ? 1040 : 160;
    body += `<g transform="translate(${gateX},${(horizon + 60).toFixed(0)})" fill="${palette.near}" opacity="0.92"><rect x="-88" y="-170" width="18" height="170"/><rect x="70" y="-170" width="18" height="170"/><path d="M-128,-180 Q-88,-204 -60,-180 L60,-180 Q88,-204 128,-180 L118,-160 Q88,-180 60,-160 L-60,-160 Q-88,-180 -118,-160 Z"/><rect x="-104" y="-126" width="208" height="14"/></g>`;
    for (let i = 0; i < 16; i++) {
      const lx = rng() * 1280;
      const ly = 240 + rng() * 380;
      body += `<circle cx="${lx.toFixed(0)}" cy="${ly.toFixed(0)}" r="${(3 + rng() * 4).toFixed(1)}" fill="${palette.accent}" opacity="0.85"/><circle cx="${lx.toFixed(0)}" cy="${ly.toFixed(0)}" r="16" fill="${palette.glow}" opacity="0.16"/>`;
    }
  }

  if (styleId === "cyberpunk" || hasCity) {
    for (let i = 0; i < 6; i++) {
      const sx = 60 + rng() * 1120;
      const sy = 180 + rng() * 220;
      const sw = 12 + rng() * 20;
      const sh = 46 + rng() * 90;
      const color = i % 2 ? palette.accent : palette.accent2;
      body += `<rect x="${sx.toFixed(0)}" y="${sy.toFixed(0)}" width="${sw.toFixed(0)}" height="${sh.toFixed(0)}" rx="4" fill="${color}" opacity="0.6"/><rect x="${(sx - 8).toFixed(0)}" y="${(sy - 6).toFixed(0)}" width="${(sw + 16).toFixed(0)}" height="${(sh + 12).toFixed(0)}" rx="8" fill="none" stroke="${color}" stroke-width="2" opacity="0.32"/>`;
    }
    // Overhead cables.
    body += `<path d="M0,150 Q320,220 640,160 T1280,180" stroke="${palette.near}" stroke-width="4" fill="none" opacity="0.75"/>`;
    body += `<path d="M0,210 Q400,280 760,214 T1280,250" stroke="${palette.near}" stroke-width="3" fill="none" opacity="0.6"/>`;
    // Warm food-stall lanterns on the ground line.
    for (let i = 0; i < 3; i++) {
      const lx = 140 + i * 78 + rng() * 20;
      const ly = horizon + 34 + i * 14;
      body += `<ellipse cx="${lx.toFixed(0)}" cy="${ly.toFixed(0)}" rx="22" ry="28" fill="#f97316" opacity="0.92"/><ellipse cx="${lx.toFixed(0)}" cy="${ly.toFixed(0)}" rx="46" ry="54" fill="#fb923c" opacity="0.18"/><rect x="${(lx - 14).toFixed(0)}" y="${(ly - 34).toFixed(0)}" width="28" height="6" rx="3" fill="${palette.near}"/>`;
    }
  }

  if (styleId === "slice" || /school|rooftop|town|village|home/.test(text)) {
    // Rooftops and power lines.
    for (let i = 0; i < 4; i++) {
      const rx = 60 + i * 320 + rng() * 60;
      const ry = horizon + 90 + rng() * 40;
      const rw = 210 + rng() * 90;
      body += `<g opacity="0.95"><rect x="${rx.toFixed(0)}" y="${ry.toFixed(0)}" width="${rw.toFixed(0)}" height="${(720 - ry).toFixed(0)}" fill="${palette.mid}"/><polygon points="${(rx - 14).toFixed(0)},${ry.toFixed(0)} ${(rx + rw / 2).toFixed(0)},${(ry - 46).toFixed(0)} ${(rx + rw + 14).toFixed(0)},${ry.toFixed(0)}" fill="${palette.near}"/><rect x="${(rx + rw * 0.2).toFixed(0)}" y="${(ry + 34).toFixed(0)}" width="34" height="28" rx="3" fill="${palette.accent}" opacity="0.55"/><rect x="${(rx + rw * 0.62).toFixed(0)}" y="${(ry + 34).toFixed(0)}" width="34" height="28" rx="3" fill="${palette.accent}" opacity="0.4"/></g>`;
    }
    body += `<g stroke="${palette.near}" stroke-width="4" fill="none" opacity="0.8"><path d="M0,190 Q300,250 600,196 T1280,210"/><path d="M0,250 Q340,308 660,252 T1280,272"/></g>`;
    body += `<g stroke="${palette.near}" stroke-width="6" opacity="0.85"><line x1="1080" y1="300" x2="1080" y2="560"/><line x1="1030" y1="330" x2="1130" y2="330"/></g>`;
  }

  if (styleId === "shonen") {
    // Sun rays and speed lines.
    for (let i = 0; i < 20; i++) {
      const angle = (i / 20) * Math.PI * 2;
      const x1 = 640 + Math.cos(angle) * 220;
      const y1 = 360 + Math.sin(angle) * 130;
      const x2 = 640 + Math.cos(angle) * 1000;
      const y2 = 360 + Math.sin(angle) * 620;
      body += `<line x1="${x1.toFixed(0)}" y1="${y1.toFixed(0)}" x2="${x2.toFixed(0)}" y2="${y2.toFixed(0)}" stroke="${palette.accent}" stroke-width="${(1 + rng() * 3).toFixed(1)}" opacity="${(0.05 + rng() * 0.11).toFixed(2)}"/>`;
    }
  }

  if (styleId === "mecha" || hasMecha) {
    body += `<g opacity="0.22" stroke="${palette.accent}" stroke-width="1"><path d="M0,560 L1280,560 M0,620 L1280,620 M0,680 L1280,680 M180,480 L0,720 M420,480 L260,720 M660,480 L520,720 M900,480 L760,720 M1140,480 L1000,720"/></g>`;
    body += mechaSilhouette(closeUp ? 930 : 980, horizon + 170, closeUp ? 1.25 : 0.98, palette, rng);
  }

  // Character figure.
  const variant = seed % 3;
  if (closeUp) {
    body += figure(390 + rng() * 120, 720 + (variant === 1 ? 20 : 0), 1.2 + rng() * 0.12, palette, variant, 1);
  } else if (ending) {
    body += figure(1010 - rng() * 120, 720, 0.62 + rng() * 0.06, palette, variant, 1);
  } else {
    body += figure(280 + rng() * 720, 720, 0.56 + rng() * 0.08, palette, variant, 1);
  }

  // Weather, particles and foreground shading.
  if (hasRain) body += rain(rng, "#dbeafe", 110);
  if (hasPetals) body += petals(rng, palette.accent, 34);
  if (styleId === "fantasy" || styleId === "shojo") body += sparkles(rng, palette.rim, styleId === "shojo" ? 22 : 16);
  if (styleId === "shonen" || styleId === "mecha") body += sparkles(rng, palette.accent, 14);

  // Ground fog and vignette.
  body += `<rect x="0" y="560" width="1280" height="160" fill="url(#fog)"/>`;
  body += `<rect width="1280" height="720" fill="url(#vignette)"/>`;
  body += `<rect width="1280" height="720" filter="url(#grain)" opacity="0.45"/>`;

  const defs = `
  <defs>
    <linearGradient id="sky" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0" stop-color="${palette.sky[0]}"/>
      <stop offset="0.42" stop-color="${palette.sky[1]}"/>
      <stop offset="0.76" stop-color="${palette.sky[2]}"/>
      <stop offset="1" stop-color="${palette.sky[3]}"/>
    </linearGradient>
    <linearGradient id="tallSky" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0" stop-color="${palette.sky[0]}"/>
      <stop offset="0.4" stop-color="${palette.sky[1]}"/>
      <stop offset="0.72" stop-color="${palette.sky[2]}"/>
      <stop offset="1" stop-color="${palette.near}"/>
    </linearGradient>
    <linearGradient id="bandFade" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0" stop-color="${palette.near}" stop-opacity="0.95"/>
      <stop offset="0.35" stop-color="${palette.near}" stop-opacity="0"/>
      <stop offset="0.65" stop-color="${palette.near}" stop-opacity="0"/>
      <stop offset="1" stop-color="${palette.near}" stop-opacity="0.95"/>
    </linearGradient>
    <radialGradient id="sunGlow">
      <stop offset="0" stop-color="${palette.sun}" stop-opacity="0.95"/>
      <stop offset="0.35" stop-color="${palette.glow}" stop-opacity="0.55"/>
      <stop offset="1" stop-color="${palette.glow}" stop-opacity="0"/>
    </radialGradient>
    <linearGradient id="groundFade" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0" stop-color="${palette.near}" stop-opacity="0"/>
      <stop offset="1" stop-color="${palette.near}" stop-opacity="0.95"/>
    </linearGradient>
    <linearGradient id="water" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0" stop-color="${palette.sky[3]}" stop-opacity="0.85"/>
      <stop offset="0.5" stop-color="${palette.sky[2]}" stop-opacity="0.7"/>
      <stop offset="1" stop-color="${palette.near}"/>
    </linearGradient>
    <linearGradient id="tallGround" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0" stop-color="${palette.near}"/>
      <stop offset="0.5" stop-color="${palette.ground}"/>
      <stop offset="1" stop-color="${palette.sky[0]}"/>
    </linearGradient>
    <linearGradient id="fog" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0" stop-color="${palette.ground}" stop-opacity="0"/>
      <stop offset="1" stop-color="${palette.ground}" stop-opacity="0.72"/>
    </linearGradient>
    <radialGradient id="vignette" cx="50%" cy="44%" r="76%">
      <stop offset="0.5" stop-color="#000000" stop-opacity="0"/>
      <stop offset="1" stop-color="#000000" stop-opacity="0.58"/>
    </radialGradient>
    <filter id="grain" x="0" y="0" width="100%" height="100%">
      <feTurbulence type="fractalNoise" baseFrequency="0.85" numOctaves="2" stitchTiles="stitch" result="noise"/>
      <feColorMatrix in="noise" type="saturate" values="0" result="gray"/>
      <feComponentTransfer in="gray">
        <feFuncA type="linear" slope="0.12"/>
      </feComponentTransfer>
    </filter>
  </defs>`;

  if (input.format === "portrait") {
    // Tall 9:16 frame: the 16:9 illustration fills the middle at full width,
    // with matching sky above, ground below and one sun glow in the sky.
    const bandW = 1000;
    const bandH = 562.5;
    const bandX = (720 - bandW) / 2;
    const bandY = 438;
    return `<svg xmlns="http://www.w3.org/2000/svg" width="720" height="1280" viewBox="0 0 720 1280">
  ${defs}
  <rect width="720" height="1280" fill="${palette.near}"/>
  <rect width="720" height="${bandY + 2}" fill="${palette.sky[0]}"/>
  <g opacity="0.85">${stars(rng, 48)}</g>
  <circle cx="${(sunX * 1000 / 1280 + bandX).toFixed(0)}" cy="${(sunY * 1000 / 1280 + bandY - 170).toFixed(0)}" r="210" fill="url(#sunGlow)" opacity="0.5"/>
  <g opacity="0.32">${clouds(rng, isNight ? "rgba(160,190,255,0.4)" : "#ffffff", 3, 70, 300)}</g>
  <svg x="${bandX}" y="${bandY}" width="${bandW}" height="${bandH}" viewBox="0 0 1280 720" preserveAspectRatio="xMidYMid slice">
    ${body}
  </svg>
  <rect x="0" y="${bandY - 2}" width="720" height="70" fill="url(#bandFade)"/>
  <rect x="0" y="${bandY + bandH - 2}" width="720" height="${1280 - bandY - bandH + 2}" fill="url(#tallGround)"/>
  <g opacity="0.5">${sparkles(rng, palette.rim, 10)}</g>
  <rect width="720" height="1280" fill="url(#vignette)"/>
  <rect width="720" height="1280" filter="url(#grain)" opacity="0.4"/>
</svg>`;
  }

  return `<svg xmlns="http://www.w3.org/2000/svg" width="1280" height="720" viewBox="0 0 1280 720">
  ${defs}
  ${body}
</svg>`;
}
