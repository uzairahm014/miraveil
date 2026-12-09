import fs from "node:fs";
import path from "node:path";
import { execFileSync } from "node:child_process";

const OUT = path.join(process.cwd(), "public", "clips");
const THUMBS = path.join(OUT, "thumbs");
const DATA = path.join(process.cwd(), "src", "data");
fs.mkdirSync(OUT, { recursive: true });
fs.mkdirSync(THUMBS, { recursive: true });
fs.mkdirSync(DATA, { recursive: true });

const W = 1280;
const H = 720;
const FPS = 30;

const CLIPS = [
  {
    id: "aurora-drift",
    title: "Aurora Drift",
    category: "Overlays",
    tags: "aurora, gradient, atmosphere, loop",
    filter:
      "gradients=s=1280x720:rate=30:duration=6:c0=0x1b0b32:c1=0x22d3ee:x0=0:y0=0:x1=1280:y1=720:speed=0.035,noise=alls=9:allf=t+u,vignette=PI/5",
    description: "A slow violet-to-cyan gradient drift with fine grain. Use it as an atmospheric overlay.",
  },
  {
    id: "light-leak-warm",
    title: "Warm Light Leak",
    category: "Transitions",
    tags: "light leak, warm, flash, transition",
    filter:
      "gradients=s=1280x720:rate=30:duration=6:c0=0x2b0b05:c1=0xffb26b:x0=300:y0=720:x1=0:y1=0:speed=0.05,gblur=sigma=28,noise=alls=6:allf=t,vignette=PI/4",
    description: "Soft amber light bleed. Layer it with screen blending for an emotional transition.",
  },
  {
    id: "rgb-glitch",
    title: "RGB Glitch",
    category: "Effects",
    tags: "glitch, rgb, digital, impact",
    filter:
      "gradients=s=1280x720:rate=30:duration=6:c0=0x070a12:c1=0x2a0a3d:x0=0:y0=720:x1=1280:y1=0:speed=0.09,rgbashift=rh=12:bh=-12,noise=alls=24:allf=t,vignette=PI/5",
    description: "Channel-split digital noise for hard cuts and impact frames.",
  },
  {
    id: "film-grain-dark",
    title: "Film Grain Dark",
    category: "Effects",
    tags: "grain, film, texture, overlay",
    filter:
      "color=c=0x09090f:s=1280x720:r=30:d=6,noise=alls=34:allf=t+u,gblur=sigma=0.6,vignette=PI/3.5",
    description: "A full-frame grain plate. Set it to overlay or soft-light at 20–40% opacity.",
  },
  {
    id: "scanline-pulse",
    title: "Scanline Pulse",
    category: "Overlays",
    tags: "scanlines, crt, retro, pulse",
    filter:
      "gradients=s=1280x720:rate=30:duration=6:c0=0x04121a:c1=0x0a2f4a:x0=0:y0=0:x1=1280:y1=720:speed=0.03,drawgrid=w=iw:h=4:t=1:c=black@0.35,vignette=PI/4.5",
    description: "CRT-style scanlines with a slow cool pulse.",
  },
  {
    id: "bokeh-dust",
    title: "Bokeh Dust",
    category: "Overlays",
    tags: "bokeh, dust, particles, dream",
    filter:
      "gradients=s=1280x720:rate=30:duration=6:c0=0x110a1c:c1=0x2b1a44:x0=640:y0=0:x1=640:y1=720:speed=0.04,gblur=sigma=18,noise=alls=12:allf=t,vignette=PI/4",
    description: "Soft bokeh haze with drifting dust. Good for romance and memory scenes.",
  },
  {
    id: "neon-bloom",
    title: "Neon Bloom",
    category: "Transitions",
    tags: "neon, bloom, cut, flash",
    filter:
      "gradients=s=1280x720:rate=30:duration=6:c0=0x1a0630:c1=0xff4fd8:x0=1280:y0=0:x1=0:y1=720:speed=0.06,gblur=sigma=22,eq=brightness=0.06:saturation=1.4,vignette=PI/5",
    description: "A magenta bloom wipe for fast edits and beat cuts.",
  },
  {
    id: "blue-hour-loop",
    title: "Blue Hour Loop",
    category: "Loops",
    tags: "loop, blue, calm, background",
    filter:
      "gradients=s=1280x720:rate=30:duration=8:c0=0x050b17:c1=0x1b4f7a:x0=0:y0=0:x1=1280:y1=720:speed=0.02,noise=alls=4:allf=t,gblur=sigma=3,vignette=PI/4",
    description: "An eight-second calm blue loop for backgrounds and music beds.",
  },
];

const manifest = [];

for (const clip of CLIPS) {
  const file = path.join(OUT, `${clip.id}.mp4`);
  const thumb = path.join(THUMBS, `${clip.id}.jpg`);
  console.log(`Rendering ${clip.title}...`);
  execFileSync("ffmpeg", [
    "-y",
    "-loglevel",
    "error",
    "-f",
    "lavfi",
    "-i",
    clip.filter,
    "-t",
    clip.id === "blue-hour-loop" ? "8" : "6",
    "-r",
    String(FPS),
    "-c:v",
    "libx264",
    "-preset",
    "medium",
    "-crf",
    "25",
    "-pix_fmt",
    "yuv420p",
    "-movflags",
    "+faststart",
    "-an",
    file,
  ]);
  execFileSync("ffmpeg", ["-y", "-loglevel", "error", "-i", file, "-ss", "2", "-frames:v", "1", "-q:v", "4", thumb]);
  const size = fs.statSync(file).size;
  manifest.push({
    id: clip.id,
    title: clip.title,
    category: clip.category,
    tags: clip.tags,
    description: clip.description,
    src: `/clips/${clip.id}.mp4`,
    thumb: `/clips/thumbs/${clip.id}.jpg`,
    width: W,
    height: H,
    fps: FPS,
    duration: clip.id === "blue-hour-loop" ? 8 : 6,
    size,
    license: "Original — generated for Miraveil",
  });
}

fs.writeFileSync(path.join(DATA, "clips.json"), JSON.stringify(manifest, null, 2));
console.log(`Wrote ${manifest.length} clips and src/data/clips.json`);
