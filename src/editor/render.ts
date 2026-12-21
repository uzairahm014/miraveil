import {
  clamp,
  easeValue,
  projectEnd,
  trackOrder,
  valueAt,
  type Clip,
  type Project,
  type TextSpec,
} from "./types";

export type DrawableMedia = HTMLVideoElement | HTMLImageElement;
export type MediaMap = Map<string, HTMLVideoElement | HTMLImageElement | HTMLAudioElement>;

export type RenderOptions = {
  guides?: boolean;
  selectedClipId?: string | null;
  /** Draw the project at this scale. Defaults to 1. */
  scale?: number;
  showLabels?: boolean;
};

let grainPattern: CanvasPattern | null = null;

function noiseCanvas(): HTMLCanvasElement {
  const canvas = document.createElement("canvas");
  canvas.width = 128;
  canvas.height = 128;
  const ctx = canvas.getContext("2d")!;
  const image = ctx.createImageData(128, 128);
  for (let i = 0; i < image.data.length; i += 4) {
    const value = Math.random() * 255;
    image.data[i] = value;
    image.data[i + 1] = value;
    image.data[i + 2] = value;
    image.data[i + 3] = 26;
  }
  ctx.putImageData(image, 0, 0);
  return canvas;
}

function getGrain(ctx: CanvasRenderingContext2D): CanvasPattern | null {
  if (grainPattern) return grainPattern;
  const canvas = noiseCanvas();
  grainPattern = ctx.createPattern(canvas, "repeat");
  return grainPattern;
}

function drawable(media: MediaMap, assetId: string | undefined): DrawableMedia | null {
  if (!assetId) return null;
  const el = media.get(assetId);
  if (!el) return null;
  if (el instanceof HTMLVideoElement) {
    return el.readyState >= 2 && el.videoWidth > 0 ? el : null;
  }
  if (el instanceof HTMLImageElement) {
    return el.complete && el.naturalWidth > 0 ? el : null;
  }
  return null;
}

function mediaSize(el: DrawableMedia): { width: number; height: number } {
  if (el instanceof HTMLVideoElement) return { width: el.videoWidth, height: el.videoHeight };
  return { width: el.naturalWidth, height: el.naturalHeight };
}

function seeded(seed: number): () => number {
  let state = seed || 1;
  return () => {
    state = (state * 1664525 + 1013904223) % 4294967296;
    return state / 4294967296;
  };
}

function activeClip(clip: Clip, time: number): boolean {
  return time >= clip.start && time < clip.start + clip.duration;
}

type DrawOverrides = { alpha?: number; offsetX?: number; scale?: number };

function drawMediaFrame(
  ctx: CanvasRenderingContext2D,
  el: DrawableMedia,
  clip: Clip,
  local: number,
  canvasWidth: number,
  canvasHeight: number,
  time: number,
  overrides: DrawOverrides = {},
) {
  const size = mediaSize(el);
  if (!size.width || !size.height) return;

  const scaleValue = valueAt(clip, "scale", local);
  const x = valueAt(clip, "x", local);
  const y = valueAt(clip, "y", local);
  const rotation = valueAt(clip, "rotation", local);
  const opacity = clamp(valueAt(clip, "opacity", local) * (overrides.alpha ?? 1), 0, 1);
  const blur = Math.max(0, valueAt(clip, "blur", local));
  const brightness = Math.max(0, valueAt(clip, "brightness", local));
  const saturation = Math.max(0, valueAt(clip, "saturation", local));
  const glow = clamp(valueAt(clip, "glow", local), 0, 1);
  const shake = clip.effects.shake;

  const fit = Math.min(canvasWidth / size.width, canvasHeight / size.height) * scaleValue * (overrides.scale ?? 1);
  const drawWidth = size.width * fit;
  const drawHeight = size.height * fit;
  const centreX = canvasWidth / 2 + (x / 100) * canvasWidth + (overrides.offsetX ?? 0);
  const centreY = canvasHeight / 2 + (y / 100) * canvasHeight;
  const shakeX = shake ? Math.sin(time * 61.7) * shake * 16 : 0;
  const shakeY = shake ? Math.cos(time * 47.3) * shake * 11 : 0;

  ctx.save();
  ctx.globalAlpha = opacity;
  ctx.translate(centreX + shakeX, centreY + shakeY);
  ctx.rotate((rotation * Math.PI) / 180);

  const filter = [
    blur > 0 ? `blur(${blur}px)` : "",
    brightness !== 1 ? `brightness(${brightness})` : "",
    clip.effects.contrast !== 1 ? `contrast(${clip.effects.contrast})` : "",
    saturation !== 1 ? `saturate(${saturation})` : "",
  ]
    .filter(Boolean)
    .join(" ");

  if (glow > 0) {
    ctx.save();
    ctx.globalCompositeOperation = "screen";
    ctx.shadowColor = "rgba(139,92,246,0.9)";
    ctx.shadowBlur = 28 + glow * 90;
    ctx.filter = filter || "none";
    ctx.drawImage(el, -drawWidth / 2, -drawHeight / 2, drawWidth, drawHeight);
    ctx.restore();
  }

  ctx.filter = filter || "none";
  ctx.drawImage(el, -drawWidth / 2, -drawHeight / 2, drawWidth, drawHeight);
  ctx.filter = "none";

  // Chromatic aberration approximation: offset tinted copies in screen mode.
  const split = clip.effects.rgbSplit;
  if (split > 0) {
    const distance = split * 14;
    ctx.globalCompositeOperation = "screen";
    ctx.globalAlpha = opacity * 0.45;
    ctx.filter = `hue-rotate(320deg) saturate(2) ${filter}`;
    ctx.drawImage(el, -drawWidth / 2 - distance, -drawHeight / 2, drawWidth, drawHeight);
    ctx.filter = `hue-rotate(180deg) saturate(2) ${filter}`;
    ctx.drawImage(el, -drawWidth / 2 + distance, -drawHeight / 2, drawWidth, drawHeight);
    ctx.filter = "none";
    ctx.globalCompositeOperation = "source-over";
    ctx.globalAlpha = opacity;
  }

  // Glitch slices: deterministic per time so exported frames are stable.
  const glitch = clip.effects.glitch;
  if (glitch > 0) {
    const random = seeded(Math.floor(time * 24) + 7);
    const slices = 3 + Math.floor(glitch * 7);
    for (let i = 0; i < slices; i++) {
      const sy = random() * drawHeight;
      const sh = 2 + random() * 26;
      const dx = (random() - 0.5) * glitch * 90;
      ctx.drawImage(
        el,
        0,
        (sy / drawHeight) * size.height,
        size.width,
        (sh / drawHeight) * size.height,
        -drawWidth / 2 + dx,
        -drawHeight / 2 + sy,
        drawWidth,
        sh,
      );
    }
  }

  // Frame blending: temporal trail, not optical flow.
  if (clip.effects.frameBlend) {
    ctx.globalAlpha = opacity * 0.22;
    ctx.filter = `blur(${1.5 + (1 - Math.min(clip.speedEnd, 1)) * 3}px) ${filter}`;
    ctx.drawImage(el, -drawWidth / 2 - 3, -drawHeight / 2, drawWidth, drawHeight);
    ctx.filter = "none";
    ctx.globalAlpha = opacity;
  }

  if (clip.effects.vignette > 0) {
    const gradient = ctx.createRadialGradient(0, 0, Math.min(drawWidth, drawHeight) * 0.2, 0, 0, Math.max(drawWidth, drawHeight) * 0.72);
    gradient.addColorStop(0, "rgba(0,0,0,0)");
    gradient.addColorStop(1, `rgba(0,0,0,${clip.effects.vignette * 0.9})`);
    ctx.globalAlpha = 1;
    ctx.fillStyle = gradient;
    ctx.fillRect(-drawWidth / 2, -drawHeight / 2, drawWidth, drawHeight);
  }

  ctx.restore();
}

function drawColourFrame(
  ctx: CanvasRenderingContext2D,
  clip: Clip,
  local: number,
  canvasWidth: number,
  canvasHeight: number,
  overrides: DrawOverrides = {},
) {
  const opacity = clamp(valueAt(clip, "opacity", local) * (overrides.alpha ?? 1), 0, 1);
  const scaleValue = valueAt(clip, "scale", local);
  const x = valueAt(clip, "x", local);
  const y = valueAt(clip, "y", local);
  const rotation = valueAt(clip, "rotation", local);
  ctx.save();
  ctx.globalAlpha = opacity;
  ctx.translate(
    canvasWidth / 2 + (x / 100) * canvasWidth + (overrides.offsetX ?? 0),
    canvasHeight / 2 + (y / 100) * canvasHeight,
  );
  ctx.rotate((rotation * Math.PI) / 180);
  ctx.scale(scaleValue * (overrides.scale ?? 1), scaleValue * (overrides.scale ?? 1));
  ctx.fillStyle = clip.colour || "#0b0c12";
  ctx.fillRect(-canvasWidth / 2, -canvasHeight / 2, canvasWidth, canvasHeight);
  const gradient = ctx.createLinearGradient(-canvasWidth / 2, -canvasHeight / 2, canvasWidth / 2, canvasHeight / 2);
  gradient.addColorStop(0, "rgba(139,92,246,0.18)");
  gradient.addColorStop(0.55, "rgba(5,5,10,0)");
  gradient.addColorStop(1, "rgba(34,211,238,0.14)");
  ctx.fillStyle = gradient;
  ctx.fillRect(-canvasWidth / 2, -canvasHeight / 2, canvasWidth, canvasHeight);
  ctx.restore();
}

function textAnimation(spec: TextSpec, local: number, duration: number): { alpha: number; offsetY: number; scale: number } {
  const intro = clamp(local / 0.4, 0, 1);
  const outro = clamp((duration - local) / 0.35, 0, 1);
  const alpha = Math.min(intro, outro);
  switch (spec.animation) {
    case "fade":
      return { alpha, offsetY: 0, scale: 1 };
    case "slideUp":
      return { alpha, offsetY: (1 - easeValue("easeOut", intro)) * 70, scale: 1 };
    case "pop":
      return { alpha, offsetY: 0, scale: 0.72 + easeValue("easeOut", intro) * 0.28 };
    case "typewriter":
      return { alpha: Math.min(1, outro), offsetY: 0, scale: 1 };
    default:
      return { alpha: 1, offsetY: 0, scale: 1 };
  }
}

function wrapLines(ctx: CanvasRenderingContext2D, text: string, maxWidth: number): string[] {
  const lines: string[] = [];
  for (const paragraph of text.split("\n")) {
    const words = paragraph.split(/\s+/).filter(Boolean);
    if (words.length === 0) {
      lines.push("");
      continue;
    }
    let current = words[0];
    for (let i = 1; i < words.length; i++) {
      const candidate = `${current} ${words[i]}`;
      if (ctx.measureText(candidate).width > maxWidth) {
        lines.push(current);
        current = words[i];
      } else {
        current = candidate;
      }
    }
    lines.push(current);
  }
  return lines;
}

function drawSticker(ctx: CanvasRenderingContext2D, clip: Clip, local: number, canvasWidth: number, canvasHeight: number) {
  const sticker = clip.sticker || "✨";
  const opacity = clamp(valueAt(clip, "opacity", local), 0, 1);
  const intro = clamp(local / 0.3, 0, 1);
  const outro = clamp((clip.duration - local) / 0.3, 0, 1);
  const alpha = Math.min(intro, outro);
  const scaleValue = valueAt(clip, "scale", local) * (0.8 + easeValue("easeOut", intro) * 0.2);
  const x = valueAt(clip, "x", local);
  const y = valueAt(clip, "y", local);
  const rotation = valueAt(clip, "rotation", local);
  ctx.save();
  ctx.globalAlpha = opacity * alpha;
  ctx.translate(canvasWidth / 2 + (x / 100) * canvasWidth, canvasHeight / 2 + (y / 100) * canvasHeight);
  ctx.rotate((rotation * Math.PI) / 180);
  ctx.scale(scaleValue, scaleValue);
  ctx.font = `${Math.min(canvasWidth, canvasHeight) * 0.24}px "Apple Color Emoji", "Segoe UI Emoji", "Noto Color Emoji", sans-serif`;
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.shadowColor = "rgba(0,0,0,0.35)";
  ctx.shadowBlur = 18;
  ctx.shadowOffsetY = 6;
  ctx.fillText(sticker, 0, 0);
  ctx.restore();
}

function drawText(ctx: CanvasRenderingContext2D, clip: Clip, local: number, canvasWidth: number, canvasHeight: number) {
  const spec = clip.text;
  if (!spec) return;
  const opacity = clamp(valueAt(clip, "opacity", local), 0, 1);
  const animation = textAnimation(spec, local, clip.duration);
  const scaleValue = valueAt(clip, "scale", local) * animation.scale;
  const x = valueAt(clip, "x", local);
  const y = valueAt(clip, "y", local);
  const rotation = valueAt(clip, "rotation", local);

  let content = spec.content;
  if (spec.animation === "typewriter") {
    const progress = clamp(local / Math.max(0.3, clip.duration * 0.65), 0, 1);
    content = content.slice(0, Math.floor(content.length * progress));
  }

  const weight = spec.weight;
  ctx.save();
  ctx.globalAlpha = opacity * animation.alpha;
  ctx.translate(canvasWidth / 2 + (x / 100) * canvasWidth, canvasHeight / 2 + (y / 100) * canvasHeight + animation.offsetY);
  ctx.rotate((rotation * Math.PI) / 180);
  ctx.scale(scaleValue, scaleValue);
  ctx.font = `${weight} ${spec.fontSize}px ${spec.fontFamily}`;
  ctx.textBaseline = "middle";
  ctx.textAlign = spec.align;
  if (spec.shadow > 0) {
    ctx.shadowColor = `rgba(0,0,0,${spec.shadow})`;
    ctx.shadowBlur = 24 * spec.shadow;
    ctx.shadowOffsetY = 8 * spec.shadow;
  }

  const maxWidth = canvasWidth * 0.86;
  const lines = wrapLines(ctx, content, maxWidth);
  const lineHeight = spec.fontSize * spec.lineHeight;
  const totalHeight = lines.length * lineHeight;
  const startY = -totalHeight / 2 + lineHeight / 2;

  const textWidth = Math.max(...lines.map((line) => ctx.measureText(line).width), 1);
  const anchorX = spec.align === "left" ? -textWidth / 2 : spec.align === "right" ? textWidth / 2 : 0;

  lines.forEach((line, index) => {
    const lineY = startY + index * lineHeight;
    // Manual tracking: draw each character so letter spacing is real.
    if (spec.tracking !== 0) {
      const widths = [...line].map((char) => ctx.measureText(char).width);
      const total = widths.reduce((sum, width) => sum + width, 0) + spec.tracking * (line.length - 1);
      let cursor = anchorX + (spec.align === "center" ? -total / 2 : spec.align === "right" ? -total : -total / 2);
      [...line].forEach((char, charIndex) => {
        if (spec.outlineWidth > 0) {
          ctx.lineWidth = spec.outlineWidth;
          ctx.strokeStyle = spec.outlineColor;
          ctx.lineJoin = "round";
          ctx.strokeText(char, cursor, lineY);
        }
        ctx.fillStyle = spec.color;
        ctx.fillText(char, cursor, lineY);
        cursor += widths[charIndex] + spec.tracking;
      });
      return;
    }
    if (spec.outlineWidth > 0) {
      ctx.lineWidth = spec.outlineWidth;
      ctx.strokeStyle = spec.outlineColor;
      ctx.lineJoin = "round";
      ctx.strokeText(line, 0, lineY);
    }
    ctx.fillStyle = spec.color;
    ctx.fillText(line, 0, lineY);
  });

  ctx.restore();
}

function previousVisualClip(project: Project, clip: Clip): Clip | null {
  let best: Clip | null = null;
  let bestEnd = -Infinity;
  for (const other of project.clips) {
    if (other.id === clip.id || other.trackId !== clip.trackId) continue;
    if (other.kind !== "video" && other.kind !== "image") continue;
    const end = other.start + other.duration;
    if (end > clip.start + 0.02 || clip.start - end > 0.75) continue;
    if (end > bestEnd) {
      best = other;
      bestEnd = end;
    }
  }
  return best;
}

function drawClipContent(
  ctx: CanvasRenderingContext2D,
  clip: Clip,
  local: number,
  time: number,
  media: MediaMap,
  canvasWidth: number,
  canvasHeight: number,
  overrides: DrawOverrides = {},
) {
  const el = drawable(media, clip.assetId);
  if (el) drawMediaFrame(ctx, el, clip, local, canvasWidth, canvasHeight, time, overrides);
  else drawColourFrame(ctx, clip, local, canvasWidth, canvasHeight, overrides);
}

/** Draws the incoming clip over the previous clip's last frame using a real canvas transition. */
function drawTransition(
  ctx: CanvasRenderingContext2D,
  project: Project,
  clip: Clip,
  local: number,
  time: number,
  media: MediaMap,
  canvasWidth: number,
  canvasHeight: number,
): boolean {
  const transition = clip.transition;
  if (!transition || transition.duration <= 0 || local >= transition.duration) return false;
  const previous = previousVisualClip(project, clip);
  if (!previous) return false;
  const progress = clamp(local / transition.duration, 0, 1);
  const previousLocal = Math.max(0, previous.duration - 0.001);

  if (transition.type === "fade") {
    if (progress < 0.5) {
      drawClipContent(ctx, previous, previousLocal, time, media, canvasWidth, canvasHeight, { alpha: 1 - progress * 2 });
    } else {
      drawClipContent(ctx, clip, local, time, media, canvasWidth, canvasHeight, { alpha: (progress - 0.5) * 2 });
    }
    return true;
  }

  if (transition.type === "slide") {
    drawClipContent(ctx, previous, previousLocal, time, media, canvasWidth, canvasHeight);
    drawClipContent(ctx, clip, local, time, media, canvasWidth, canvasHeight, {
      offsetX: (1 - progress) * canvasWidth,
    });
    return true;
  }

  if (transition.type === "wipe") {
    drawClipContent(ctx, previous, previousLocal, time, media, canvasWidth, canvasHeight);
    ctx.save();
    ctx.beginPath();
    ctx.rect(0, 0, canvasWidth * progress, canvasHeight);
    ctx.clip();
    drawClipContent(ctx, clip, local, time, media, canvasWidth, canvasHeight);
    ctx.restore();
    return true;
  }

  if (transition.type === "zoom") {
    drawClipContent(ctx, previous, previousLocal, time, media, canvasWidth, canvasHeight);
    drawClipContent(ctx, clip, local, time, media, canvasWidth, canvasHeight, {
      alpha: progress,
      scale: 1.18 - 0.18 * progress,
    });
    return true;
  }

  if (transition.type === "flash") {
    drawClipContent(ctx, previous, previousLocal, time, media, canvasWidth, canvasHeight);
    drawClipContent(ctx, clip, local, time, media, canvasWidth, canvasHeight, { alpha: progress });
    ctx.save();
    ctx.globalAlpha = Math.sin(progress * Math.PI) * 0.65;
    ctx.fillStyle = "#ffffff";
    ctx.fillRect(0, 0, canvasWidth, canvasHeight);
    ctx.restore();
    return true;
  }

  drawClipContent(ctx, previous, previousLocal, time, media, canvasWidth, canvasHeight);
  drawClipContent(ctx, clip, local, time, media, canvasWidth, canvasHeight, { alpha: progress });
  return true;
}

export function renderFrame(
  ctx: CanvasRenderingContext2D,
  project: Project,
  time: number,
  media: MediaMap,
  options: RenderOptions = {},
) {
  const canvasWidth = ctx.canvas.width;
  const canvasHeight = ctx.canvas.height;
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.globalAlpha = 1;
  ctx.globalCompositeOperation = "source-over";
  ctx.filter = "none";
  ctx.fillStyle = project.background || "#05050a";
  ctx.fillRect(0, 0, canvasWidth, canvasHeight);

  const tracks = trackOrder(project);

  for (const track of tracks) {
    if (track.hidden || track.kind === "audio" || track.kind === "music") continue;
    const clips = project.clips.filter((clip) => clip.trackId === track.id && activeClip(clip, time));
    for (const clip of clips) {
      const local = time - clip.start;
      if (clip.kind === "text") {
        drawText(ctx, clip, local, canvasWidth, canvasHeight);
        continue;
      }
      if (clip.kind === "sticker") {
        drawSticker(ctx, clip, local, canvasWidth, canvasHeight);
        continue;
      }
      if (drawTransition(ctx, project, clip, local, time, media, canvasWidth, canvasHeight)) continue;
      drawClipContent(ctx, clip, local, time, media, canvasWidth, canvasHeight);
    }
  }

  // Grain pass.
  const maxGrain = project.clips.reduce((max, clip) => {
    if (!activeClip(clip, time)) return max;
    const track = project.tracks.find((t) => t.id === clip.trackId);
    if (!track || track.hidden) return max;
    return Math.max(max, clip.effects.grain);
  }, 0);
  if (maxGrain > 0) {
    const pattern = getGrain(ctx);
    if (pattern) {
      ctx.save();
      const random = seeded(Math.floor(time * 30) + 3);
      ctx.globalAlpha = maxGrain * 0.5;
      ctx.globalCompositeOperation = "overlay";
      ctx.translate(-random() * 128, -random() * 128);
      ctx.fillStyle = pattern;
      ctx.fillRect(0, 0, canvasWidth + 128, canvasHeight + 128);
      ctx.restore();
    }
  }

  if (options.selectedClipId) {
    const clip = project.clips.find((c) => c.id === options.selectedClipId);
    if (clip && clip.kind !== "text" && clip.kind !== "sticker" && activeClip(clip, time)) {
      ctx.save();
      ctx.strokeStyle = "rgba(34,211,238,0.8)";
      ctx.lineWidth = 1.5;
      ctx.setLineDash([7, 6]);
      ctx.strokeRect(canvasWidth * 0.06, canvasHeight * 0.06, canvasWidth * 0.88, canvasHeight * 0.88);
      ctx.restore();
    }
  }

  if (options.guides) {
    ctx.save();
    ctx.strokeStyle = "rgba(255,255,255,0.16)";
    ctx.lineWidth = 1;
    for (let i = 1; i < 3; i++) {
      ctx.beginPath();
      ctx.moveTo((canvasWidth / 3) * i, 0);
      ctx.lineTo((canvasWidth / 3) * i, canvasHeight);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(0, (canvasHeight / 3) * i);
      ctx.lineTo(canvasWidth, (canvasHeight / 3) * i);
      ctx.stroke();
    }
    ctx.strokeStyle = "rgba(34,211,238,0.32)";
    ctx.strokeRect(canvasWidth * 0.05, canvasHeight * 0.05, canvasWidth * 0.9, canvasHeight * 0.9);
    ctx.restore();
  }

  const end = projectEnd(project);
  if (time > end) {
    ctx.fillStyle = "rgba(0,0,0,0.5)";
    ctx.fillRect(0, 0, canvasWidth, canvasHeight);
  }
}

export function renderThumbnail(project: Project, time: number, media: MediaMap, width = 480): string | null {
  if (typeof document === "undefined") return null;
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = Math.round((width * project.height) / project.width);
  const ctx = canvas.getContext("2d");
  if (!ctx) return null;
  renderFrame(ctx, project, time, media);
  try {
    return canvas.toDataURL("image/jpeg", 0.62);
  } catch {
    return null;
  }
}

export function assetUrl(map: Map<string, string>, assetId?: string): string | null {
  if (!assetId) return null;
  return map.get(assetId) ?? null;
}
