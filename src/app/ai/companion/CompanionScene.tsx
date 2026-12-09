"use client";

import { useId } from "react";
import styles from "./companion.module.css";
import type { CompanionConfig, CompanionState, Routine } from "./types";

type Expression = "happy" | "sleepy" | "hungry" | "neutral";

function expressionFor(state: CompanionState): Expression {
  if (state.energy < 30) return "sleepy";
  if (state.hunger > 66) return "hungry";
  if (state.mood > 66) return "happy";
  return "neutral";
}

export default function CompanionScene({
  config,
  state,
  routine,
  compact = false,
}: {
  config: CompanionConfig;
  state: CompanionState;
  routine: Routine;
  compact?: boolean;
}) {
  const rawId = useId();
  const id = rawId.replace(/[^a-zA-Z0-9_-]/g, "");
  const expression = expressionFor(state);
  const skin = "#f6d9c9";
  const skinShade = "#e8b9a6";
  const hair = config.hairColor;
  const eye = config.eyeColor;
  const outfit = config.outfitColor;
  const blush = Math.min(
    0.74,
    0.14 +
      state.affection / 200 +
      (config.relationship === "partner" ? 0.14 : config.relationship === "close" ? 0.08 : 0) +
      (expression === "happy" ? 0.12 : 0),
  );

  return (
    <div className={styles.scene}>
      <svg
        viewBox="0 0 420 460"
        role="img"
        aria-label={`${config.name}, a ${config.personality} anime companion, in a ${config.room} room. Routine: ${routine.activity}.`}
      >
        <defs>
          <linearGradient id={`${id}-sky`} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" stopColor="#0b1230" />
            <stop offset="0.6" stopColor="#141a3a" />
            <stop offset="1" stopColor="#241738" />
          </linearGradient>
          <linearGradient id={`${id}-outfit`} x1="0" y1="0" x2="1" y2="1">
            <stop offset="0" stopColor={outfit} />
            <stop offset="1" stopColor="#0d0c16" />
          </linearGradient>
          <linearGradient id={`${id}-hair`} x1="0" y1="0" x2="0.8" y2="1">
            <stop offset="0" stopColor={hair} />
            <stop offset="1" stopColor={hair} stopOpacity="0.82" />
          </linearGradient>
          <radialGradient id={`${id}-lamp`}>
            <stop offset="0" stopColor="#ffd9a0" stopOpacity="0.55" />
            <stop offset="1" stopColor="#ffd9a0" stopOpacity="0" />
          </radialGradient>
          <linearGradient id={`${id}-floor`} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" stopColor="#141220" />
            <stop offset="1" stopColor="#080810" />
          </linearGradient>
          <linearGradient id={`${id}-neon`} x1="0" y1="0" x2="1" y2="1">
            <stop offset="0" stopColor="#22d3ee" />
            <stop offset="1" stopColor="#e879f9" />
          </linearGradient>
        </defs>

        <rect width="420" height="460" fill="#080910" />
        <RoomArt room={config.room} id={id} />

        {/* character */}
        <g className={styles.breathe}>
          {/* long back hair */}
          {config.hair === "long" && (
            <path
              d="M136 208 C128 136 168 112 210 112 C252 112 292 136 284 208 C286 270 294 340 288 408 C260 424 240 400 232 360 L188 360 C180 400 160 424 132 408 C126 340 134 270 136 208 Z"
              fill={`url(#${id}-hair)`}
            />
          )}
          {/* twin tails behind */}
          {config.hair === "twin" && (
            <>
              <path d="M142 214 C112 236 104 310 116 396 C134 404 150 376 150 340 C150 300 154 268 158 246 Z" fill={`url(#${id}-hair)`} />
              <path d="M278 214 C308 236 316 310 304 396 C286 404 270 376 270 340 C270 300 266 268 262 246 Z" fill={`url(#${id}-hair)`} />
            </>
          )}

          {/* neck and shoulders */}
          <rect x="196" y="262" width="28" height="48" rx="12" fill={skinShade} />
          <path d="M118 460 L138 356 C148 324 176 308 210 308 C244 308 272 324 282 356 L302 460 Z" fill={`url(#${id}-outfit)`} />
          {config.outfitStyle === "dress" && (
            <path d="M126 402 C140 458 168 474 210 474 C252 474 280 458 294 402 C268 432 244 446 210 446 C176 446 152 432 126 402 Z" fill={`url(#${id}-outfit)`} opacity="0.96" />
          )}
          {config.outfitStyle === "hoodie" && (
            <>
              <path d="M158 320 C170 348 190 360 210 360 C230 360 250 348 262 320 C244 306 228 300 210 300 C192 300 176 306 158 320 Z" fill={`url(#${id}-outfit)`} />
              <path d="M170 388 h80 l6 42 h-92 Z" fill="#05050a" opacity="0.22" />
              <path d="M198 336 l-6 28 M222 336 l6 28" stroke="#f5f1ff" strokeOpacity="0.55" strokeWidth="2" strokeLinecap="round" />
            </>
          )}
          {config.outfitStyle === "uniform" && (
            <>
              <path d="M176 310 L210 348 L244 310 L256 322 L226 372 L210 354 L194 372 L164 322 Z" fill="#f5f1ff" opacity="0.92" />
              <path d="M210 348 l-7 44 h14 Z" fill="#7f1d3a" />
            </>
          )}
          {config.outfitStyle !== "uniform" && (
            <path d="M178 312 L210 344 L242 312 L232 304 L210 326 L188 304 Z" fill="#efe9f7" opacity="0.9" />
          )}
          <path d="M148 370 C158 392 176 402 210 402 C244 402 262 392 272 370" fill="none" stroke="#ffffff" strokeOpacity="0.08" strokeWidth="2" />
          <path d="M150 360 L170 460 M270 360 L250 460" stroke="#000000" strokeOpacity="0.18" strokeWidth="2" />
          <circle cx="214" cy="366" r="2.8" fill="#fcd34d" opacity="0.9" />

          {/* ears */}
          <ellipse cx="146" cy="214" rx="10" ry="15" fill={skin} />
          <ellipse cx="274" cy="214" rx="10" ry="15" fill={skin} />

          {/* head */}
          <ellipse cx="210" cy="206" rx="64" ry="71" fill={skin} />
          <path d="M146 206 C146 262 170 280 210 280 C250 280 274 262 274 206 L274 196 L146 196 Z" fill={skin} />

          {/* back hair cap for bob */}
          <path
            d="M140 214 C132 142 168 116 210 116 C252 116 288 142 280 214 C280 250 288 286 276 304 C266 286 268 258 264 238 L156 238 C152 258 154 286 144 304 C132 286 140 250 140 214 Z"
            fill={`url(#${id}-hair)`}
          />
          {/* bangs */}
          <path
            d="M144 204 C148 144 174 126 210 126 C246 126 272 144 276 204 C260 184 250 172 238 190 C230 164 216 158 208 184 C198 160 184 166 176 192 C166 172 152 184 144 204 Z"
            fill={`url(#${id}-hair)`}
          />
          <path d="M176 150 C190 138 210 136 224 144" stroke="#ffffff" strokeOpacity="0.18" strokeWidth="3" fill="none" strokeLinecap="round" />

          {/* side locks */}
          <path d="M146 190 C138 232 140 268 152 292 C160 272 158 234 162 210 Z" fill={`url(#${id}-hair)`} />
          <path d="M274 190 C282 232 280 268 268 292 C260 272 262 234 258 210 Z" fill={`url(#${id}-hair)`} />
          {config.hair === "twin" && (
            <>
              <circle cx="148" cy="238" r="7" fill="#e879f9" opacity="0.9" />
              <circle cx="272" cy="238" r="7" fill="#e879f9" opacity="0.9" />
            </>
          )}

          {/* brows */}
          <path d="M176 191 q13 -6 25 1" stroke="#3a2b3a" strokeWidth="2.4" fill="none" strokeLinecap="round" opacity={config.hairColor === "#f5e6ff" ? 0.7 : 0.55} />
          <path d="M219 192 q13 -7 25 -1" stroke="#3a2b3a" strokeWidth="2.4" fill="none" strokeLinecap="round" opacity={config.hairColor === "#f5e6ff" ? 0.7 : 0.55} />

          {/* eyes */}
          <g className={expression === "neutral" || expression === "hungry" ? styles.blink : undefined}>
            {expression === "happy" && (
              <>
                <path d="M176 219 q11 -10 23 0" stroke="#2a2030" strokeWidth="3.2" fill="none" strokeLinecap="round" />
                <path d="M221 219 q11 -10 23 0" stroke="#2a2030" strokeWidth="3.2" fill="none" strokeLinecap="round" />
              </>
            )}
            {expression === "sleepy" && (
              <>
                <path d="M176 220 q11 7 23 0" stroke="#2a2030" strokeWidth="3" fill="none" strokeLinecap="round" />
                <path d="M221 220 q11 7 23 0" stroke="#2a2030" strokeWidth="3" fill="none" strokeLinecap="round" />
              </>
            )}
            {(expression === "neutral" || expression === "hungry") && (
              <>
                <ellipse cx="187" cy="219" rx="11" ry="13.5" fill="#fffaff" />
                <ellipse cx="233" cy="219" rx="11" ry="13.5" fill="#fffaff" />
                <ellipse cx="188" cy="220" rx={expression === "hungry" ? 5 : 7} ry={expression === "hungry" ? 9 : 10} fill={eye} />
                <ellipse cx="232" cy="220" rx={expression === "hungry" ? 5 : 7} ry={expression === "hungry" ? 9 : 10} fill={eye} />
                <circle cx="188" cy="220" r="3" fill="#17101f" />
                <circle cx="232" cy="220" r="3" fill="#17101f" />
                <circle cx="185" cy="215" r="2.2" fill="#ffffff" />
                <circle cx="229" cy="215" r="2.2" fill="#ffffff" />
                <circle cx="192" cy="226" r="1.3" fill="#ffffff" opacity="0.8" />
                <circle cx="236" cy="226" r="1.3" fill="#ffffff" opacity="0.8" />
              </>
            )}
          </g>

          {/* lashes */}
          <path d="M172 206 l-5 -4 M248 206 l5 -4" stroke="#2a2030" strokeWidth="2" strokeLinecap="round" opacity="0.7" />

          {/* nose and mouth */}
          <path d="M210 232 q3 4 -1 5" stroke={skinShade} strokeWidth="2" fill="none" strokeLinecap="round" />
          {expression === "happy" && <path d="M200 250 q10 9 20 0" stroke="#b85b6a" strokeWidth="2.8" fill="none" strokeLinecap="round" />}
          {expression === "sleepy" && <path d="M204 252 q6 3 12 0" stroke="#b85b6a" strokeWidth="2.4" fill="none" strokeLinecap="round" />}
          {expression === "hungry" && <ellipse cx="210" cy="252" rx="6" ry="7.5" fill="#b85b6a" />}
          {expression === "neutral" && <path d="M202 251 q8 5 16 0" stroke="#b85b6a" strokeWidth="2.6" fill="none" strokeLinecap="round" />}

          {/* blush */}
          <ellipse cx="171" cy="241" rx="12" ry="6" fill="#f472b6" opacity={blush} />
          <ellipse cx="249" cy="241" rx="12" ry="6" fill="#f472b6" opacity={blush} />

          {config.accessory === "glasses" && (
            <g fill="none" stroke="#d9d5ea" strokeWidth="2.2" opacity="0.9">
              <rect x="170" y="207" width="34" height="25" rx="7" />
              <rect x="216" y="207" width="34" height="25" rx="7" />
              <path d="M204 218 h12 M170 214 l-12 -5 M250 214 l12 -5" />
            </g>
          )}
          {config.accessory === "headphones" && (
            <g>
              <path d="M138 214 C138 130 282 130 282 214" fill="none" stroke="#11101c" strokeWidth="10" strokeLinecap="round" />
              <path d="M138 214 C138 130 282 130 282 214" fill="none" stroke="#22d3ee" strokeWidth="2" strokeLinecap="round" opacity="0.7" />
              <rect x="126" y="206" width="22" height="34" rx="9" fill="#171526" stroke="#22d3ee" strokeOpacity="0.5" />
              <rect x="272" y="206" width="22" height="34" rx="9" fill="#171526" stroke="#22d3ee" strokeOpacity="0.5" />
            </g>
          )}
          {config.accessory === "ribbon" && (
            <g transform="translate(262 168) rotate(14)">
              <path d="M0 0 C-16 -14 -26 2 -8 10 C-22 22 -8 28 0 12 Z" fill="#f472b6" />
              <path d="M0 0 C16 -14 26 2 8 10 C22 22 8 28 0 12 Z" fill="#f472b6" />
              <circle cx="0" cy="8" r="4" fill="#fbcfe8" />
            </g>
          )}

          {/* hairpin */}
          <path
            d="M266 164 l3.4 8.4 9 0.8 -6.8 6 2 8.8 -7.6 -4.6 -7.6 4.6 2 -8.8 -6.8 -6 9 -0.8 Z"
            fill="#fcd34d"
            opacity="0.95"
          />
        </g>

        {/* window light overlay */}
        <rect width="420" height="460" fill={`url(#${id}-lamp)`} opacity="0.16" />

        {!compact && (
          <g>
            <rect x="18" y="16" width="196" height="28" rx="14" fill="#05050a" opacity="0.62" />
            <circle cx="34" cy="30" r="3" fill="#22d3ee">
              <animate attributeName="opacity" values="0.4;1;0.4" dur="3s" repeatCount="indefinite" />
            </circle>
            <text x="44" y="34" fill="#d5d5e2" fontSize="11" fontFamily="ui-sans-serif, system-ui">
              {routine.activity}
            </text>
          </g>
        )}
      </svg>
    </div>
  );
}

function RoomArt({ room, id }: { room: CompanionConfig["room"]; id: string }) {
  if (room === "garden") {
    return (
      <g>
        <rect width="420" height="460" fill="#050f0d" />
        <rect x="36" y="62" width="348" height="238" rx="14" fill={`url(#${id}-sky)`} opacity="0.7" />
        <circle cx="300" cy="118" r="26" fill="#e7f7d8" opacity="0.85" />
        <circle cx="300" cy="118" r="40" fill="#e7f7d8" opacity="0.08" />
        {[
          [78, 104],
          [126, 148],
          [204, 96],
          [252, 164],
          [334, 186],
          [164, 190],
        ].map(([x, y], index) => (
          <circle key={index} cx={x} cy={y} r={index % 2 ? 1.3 : 2} fill="#d9f99d" className={styles.twinkle} style={{ animationDelay: `${index * 0.6}s` }} />
        ))}
        <path d="M36 300 C90 260 130 288 170 264 C220 234 268 276 384 248 L384 320 L36 320 Z" fill="#0d2419" opacity="0.9" />
        {[60, 96, 340, 372].map((x, index) => (
          <path key={index} d={`M${x} 300 q-18 -46 6 -74 q18 34 2 74 Z`} fill="#14532d" opacity="0.9" />
        ))}
        <path d="M30 48 C140 96 280 96 392 54" stroke="#1f2a22" strokeWidth="1.5" fill="none" />
        {[62, 110, 164, 220, 276, 330, 378].map((x, index) => (
          <circle key={x} cx={x} cy={54 + Math.sin(index) * 10} r="3.4" fill="#fef3c7">
            <animate attributeName="opacity" values="0.55;1;0.55" dur={`${3 + index * 0.4}s`} repeatCount="indefinite" />
          </circle>
        ))}
        <rect y="388" width="420" height="72" fill={`url(#${id}-floor)`} />
        <ellipse cx="210" cy="404" rx="120" ry="16" fill="#22d3ee" opacity="0.05" />
      </g>
    );
  }

  if (room === "arcade") {
    return (
      <g>
        <rect width="420" height="460" fill="#07060f" />
        <rect x="28" y="42" width="152" height="58" rx="8" fill="none" stroke={`url(#${id}-neon)`} strokeWidth="2" opacity="0.75" />
        <text x="46" y="78" fontSize="20" fontFamily="ui-monospace, monospace" fill="#22d3ee" opacity="0.9">
          NIGHT
        </text>
        <rect x="242" y="66" width="148" height="48" rx="8" fill="none" stroke="#e879f9" strokeWidth="2" opacity="0.55" />
        <text x="262" y="96" fontSize="17" fontFamily="ui-monospace, monospace" fill="#e879f9" opacity="0.85">
          ARCADE
        </text>
        <g opacity="0.6">
          <rect x="24" y="156" width="86" height="192" rx="8" fill="#120f22" stroke="#22d3ee" strokeOpacity="0.25" />
          <rect x="40" y="176" width="54" height="62" rx="4" fill="#1b2440" />
          <circle cx="52" cy="300" r="4" fill="#f87171" />
          <circle cx="70" cy="306" r="4" fill="#fbbf24" />
          <circle cx="88" cy="300" r="4" fill="#34d399" />
          <rect x="310" y="170" width="86" height="188" rx="8" fill="#120f22" stroke="#e879f9" strokeOpacity="0.25" />
          <rect x="326" y="190" width="54" height="58" rx="4" fill="#261a35" />
          <circle cx="338" cy="312" r="4" fill="#22d3ee" />
          <circle cx="356" cy="306" r="4" fill="#f472b6" />
        </g>
        <path d="M0 388 L420 388" stroke="#22d3ee" strokeOpacity="0.3" />
        {[0, 1, 2, 3].map((index) => (
          <path key={index} d={`M0 ${400 + index * 18} L420 ${400 + index * 18}`} stroke="#e879f9" strokeOpacity={0.1 - index * 0.02} />
        ))}
        {[60, 150, 270, 360].map((x, index) => (
          <path key={x} d={`M${x} 460 L${210 + (x - 210) * 0.4} 388`} stroke="#22d3ee" strokeOpacity="0.12" />
        ))}
        <rect y="388" width="420" height="72" fill={`url(#${id}-floor)`} />
        <ellipse cx="210" cy="420" rx="150" ry="24" fill="#e879f9" opacity="0.06" />
      </g>
    );
  }

  return (
    <g>
      <rect width="420" height="460" fill="#080910" />
      <rect x="34" y="52" width="352" height="242" rx="12" fill={`url(#${id}-sky)`} />
      <circle cx="312" cy="112" r="27" fill="#f2ecff" opacity="0.92" />
      <circle cx="312" cy="112" r="46" fill="#f2ecff" opacity="0.06" />
      {[
        [76, 96],
        [118, 128],
        [168, 88],
        [238, 146],
        [356, 92],
        [268, 200],
      ].map(([x, y], index) => (
        <circle
          key={index}
          cx={x}
          cy={y}
          r={index % 2 ? 1.4 : 2.1}
          fill="#e9e9ff"
          className={styles.twinkle}
          style={{ animationDelay: `${index * 0.55}s` }}
        />
      ))}
      {[
        [52, 222, 42, 72],
        [98, 196, 34, 98],
        [136, 236, 30, 58],
        [172, 210, 40, 84],
        [216, 242, 26, 52],
        [246, 188, 44, 106],
        [294, 228, 32, 66],
        [330, 202, 50, 92],
      ].map(([x, y, width, height], index) => (
        <g key={index}>
          <rect x={x} y={y} width={width} height={height} fill="#131a33" opacity="0.9" />
          {Array.from({ length: 3 }).map((_, row) =>
            Array.from({ length: 2 }).map((__, column) => (
              <rect
                key={`${row}-${column}`}
                x={x + 6 + column * (width / 2.2)}
                y={y + 8 + row * (height / 3.4)}
                width={width / 5}
                height="4"
                fill={index % 3 === 0 ? "#fbbf24" : "#7dd3fc"}
                opacity={((index + row + column) % 3) * 0.18 + 0.28}
              />
            )),
          )}
        </g>
      ))}
      <path d="M34 294 H386 M212 52 V294" stroke="#0a0a14" strokeWidth="6" opacity="0.85" />
      <rect x="34" y="288" width="352" height="8" fill="#0a0a14" opacity="0.85" />

      <rect x="300" y="318" width="66" height="10" rx="3" fill="#2a2130" />
      <path d="M330 328 V380" stroke="#2a2130" strokeWidth="4" />
      <path d="M312 318 L330 286 L348 318 Z" fill="#4b3a54" />
      <circle cx="330" cy="320" r="7" fill="#ffd9a0" opacity="0.9" />
      <circle cx="330" cy="340" r="58" fill={`url(#${id}-lamp)`} opacity="0.45" />

      <g opacity="0.8">
        <path d="M70 352 q-14 -34 4 -52 q16 26 4 52 Z" fill="#14532d" />
        <path d="M70 352 q-28 -18 -24 -44 q24 8 26 44 Z" fill="#166534" />
        <path d="M70 352 q28 -20 26 -44 q-24 8 -26 44 Z" fill="#166534" />
        <path d="M56 352 h32 l-5 30 h-22 Z" fill="#3f2a3a" />
      </g>

      <rect y="388" width="420" height="72" fill={`url(#${id}-floor)`} />
      <ellipse cx="210" cy="420" rx="140" ry="20" fill="#22d3ee" opacity="0.05" />
      <path d="M0 388 H420" stroke="#ffffff" strokeOpacity="0.06" />
    </g>
  );
}
