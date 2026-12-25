import type { Metadata } from "next";
import Link from "next/link";
import { ArrowRight, Gamepad2, MapPin, Play, Sparkles, Swords } from "lucide-react";

export const dynamic = "force-static";

export const metadata: Metadata = {
  title: "Aetherveil — Coming Soon",
  description:
    "Aetherveil is the next chapter of Miraveil Worlds. The sky-terrace district is playable now. The story chapter is in development.",
  alternates: { canonical: "/aetherveil" },
  openGraph: {
    title: "Aetherveil — Coming Soon · Miraveil",
    description: "The next chapter of Miraveil Worlds is in development. Play the Aetherveil district now.",
    type: "website",
    siteName: "Miraveil",
    url: "/aetherveil",
    images: [{ url: "/brand/keyart/worlds-keyart-1280.jpg", width: 1280, height: 692, alt: "Aetherveil key art" }],
  },
  twitter: {
    card: "summary_large_image",
    title: "Aetherveil — Coming Soon · Miraveil",
    description: "The next chapter of Miraveil Worlds is in development. Play the Aetherveil district now.",
    images: ["/brand/keyart/worlds-keyart-1280.jpg"],
  },
};

const LIVE = [
  {
    icon: MapPin,
    title: "Aetherveil district",
    text: "The rooftop sky terrace above the floating-ring city. Walk the South Gate, Cast Hall, Veil Arcade and Sky Ring Overlook in 3D.",
    href: "/worlds/aetherveil",
    cta: "Enter Aetherveil",
  },
  {
    icon: Sparkles,
    title: "The Aetherveil cast",
    text: "Seven original cast figures wait on the terrace. Find six aether shards, change your avatar at Cast Hall and shoot photos at the overlook.",
    href: "/worlds/aetherveil",
    cta: "Meet the cast",
  },
  {
    icon: Gamepad2,
    title: "Miraveil Worlds today",
    text: "Five 3D districts are playable: Neon Downtown, Sakura District, Rooftop Loft, Aetherveil and the open-world Kisetsu Ward.",
    href: "/worlds",
    cta: "See all worlds",
  },
];

const COMING = [
  {
    img: "/brand/keyart/worlds-keyart-1280.jpg",
    alt: "Aetherveil key art: the cast on a sky terrace above the floating-ring city at dusk",
    tag: "Aetherveil · In development",
    title: "Chapter One — The Sky Ring",
    text: "A story chapter set in Aetherveil. New scenes, new cast dialogue and new places above the ring. Not playable yet. The district below it is open now.",
    href: "/worlds/aetherveil",
    cta: "Play the district now",
  },
  {
    img: "/brand/keyart/nightfall-keyart-1280.jpg",
    alt: "Nightfall key art: a swordswoman faces shadow enemies on a rain-soaked station platform",
    tag: "Nightfall · In development",
    title: "Nightfall — The Last Train",
    text: "A close-combat action game in the rain. Fights, enemies and a train-line route are in development. Not playable yet. Today the district is playable as Kisetsu Ward.",
    href: "/worlds/kisetsu-ward",
    cta: "Visit Kisetsu Ward",
  },
  {
    img: "/brand/keyart/neon-keyart-1280.jpg",
    alt: "Neon nights key art: two characters and a supercar on a rain-soaked crossing",
    tag: "Worlds · In development",
    title: "Night Streets",
    text: "Denser night streets, more shop life and more street stories in the wards. This work lands in small updates after the Aetherveil chapter.",
    href: "/updates",
    cta: "Read the update log",
  },
];

const GALLERY = [
  { src: "/brand/keyart/worlds-keyart-1280.jpg", alt: "The cast on the Aetherveil sky terrace at dusk", cap: "Aetherveil — The Sky Ring" },
  { src: "/brand/keyart/neon-keyart-1280.jpg", alt: "Rain-soaked neon crossing at midnight", cap: "Neon Downtown — Night Streets" },
  { src: "/brand/keyart/nightfall-keyart-1280.jpg", alt: "Nightfall swordswoman against shadow enemies on a midnight train platform", cap: "Nightfall — The Last Train" },
];

const CONCEPT = [
  { src: "/brand/keyart/aetherveil-concept-1.jpg", alt: "Concept key art: Beyond the Veil", cap: "Beyond the Veil" },
  { src: "/brand/keyart/aetherveil-concept-2.jpg", alt: "Concept key art: Characters at dusk", cap: "Characters at dusk" },
  { src: "/brand/keyart/aetherveil-concept-3.jpg", alt: "Concept key art: Ensemble city", cap: "Ensemble city" },
  { src: "/brand/keyart/aetherveil-concept-4.jpg", alt: "Concept key art: Floating city at twilight", cap: "Floating city at twilight" },
];

const ROADMAP = [
  {
    phase: "Now",
    items: [
      "Aetherveil district is playable in Miraveil Worlds.",
      "Kisetsu Ward is open with residents, shops, gifts and routines.",
      "Every release is listed on the Updates tab.",
    ],
  },
  {
    phase: "Next",
    items: [
      "Aetherveil Chapter One: new scenes, cast dialogue and places.",
      "More Aetherveil art and photo spots.",
      "A first playable build of Nightfall.",
    ],
  },
  {
    phase: "Later",
    items: [
      "Nightfall full release with fights and a train-line route.",
      "More districts and night-street stories.",
      "Deeper cast routines in every world.",
    ],
  },
];

export default function AetherveilComingSoonPage() {
  return (
    <div className="mx-auto max-w-5xl pb-16" data-testid="aetherveil-coming-soon">
      {/* hero */}
      <section className="relative overflow-hidden rounded-[26px] border border-white/10" data-testid="aetherveil-hero">
        <img
          src="/brand/keyart/worlds-keyart-1280.jpg"
          alt="Aetherveil key art: the cast on a sky terrace above the floating-ring city at dusk"
          className="absolute inset-0 h-full w-full object-cover"
          fetchPriority="high"
        />
        <div className="absolute inset-0 bg-[linear-gradient(180deg,rgba(8,6,22,0.28)_0%,rgba(8,6,22,0.62)_52%,rgba(8,6,22,0.94)_100%)]" />
        <div className="relative flex min-h-[440px] flex-col justify-end px-5 pb-8 pt-16 sm:min-h-[520px] sm:px-9 sm:pb-10">
          <p className="eyebrow flex items-center gap-2 text-white/80">
            <Sparkles size={12} /> Aetherveil · In development
          </p>
          <h1 className="display mt-3 text-5xl leading-[0.95] text-white sm:text-7xl" data-testid="aetherveil-title">
            AETHERVEIL
          </h1>
          <p className="mt-2 text-lg font-semibold uppercase tracking-[0.28em] text-[color:var(--t-accent-2)] sm:text-xl">
            Coming Soon
          </p>
          <p className="mt-4 max-w-2xl text-[0.92rem] leading-relaxed text-[#e6e3f5]">
            The next chapter of Miraveil Worlds. A new story above the floating ring is in development.
            The Aetherveil sky-terrace district is playable now.
          </p>
          <div className="mt-6 flex flex-wrap gap-2">
            <Link href="/worlds/aetherveil" className="btn btn-primary" data-testid="aetherveil-play">
              <Play size={14} /> Play Aetherveil now
            </Link>
            <Link href="/worlds" className="btn">
              Explore Worlds <ArrowRight size={14} />
            </Link>
            <Link href="/updates" className="btn">
              Follow updates
            </Link>
          </div>
        </div>
      </section>

      {/* live now */}
      <section className="mt-10" aria-label="Playable now">
        <div className="section-head">
          <h2>Playable now</h2>
          <span className="chip">Live in Miraveil Worlds</span>
        </div>
        <div className="mt-3 grid gap-3 sm:grid-cols-3">
          {LIVE.map((card) => (
            <Link key={card.title} href={card.href} className="panel panel-hover group p-5" data-testid="aetherveil-live-card">
              <card.icon size={18} className="text-[color:var(--t-accent-2)]" />
              <h3 className="mt-3 text-[0.95rem] font-semibold text-white">{card.title}</h3>
              <p className="mt-1.5 text-[0.79rem] leading-relaxed text-[#a6a6b8]">{card.text}</p>
              <span className="mt-3 inline-flex items-center gap-1 text-[0.62rem] font-medium uppercase tracking-[0.16em] text-[#a9a9c0] transition-colors group-hover:text-white">
                {card.cta} <ArrowRight size={11} />
              </span>
            </Link>
          ))}
        </div>
      </section>

      {/* in development */}
      <section className="mt-10" aria-label="In development">
        <div className="section-head">
          <h2>In development</h2>
          <span className="chip">Not playable yet</span>
        </div>
        <div className="mt-3 grid gap-4">
          {COMING.map((item) => (
            <article key={item.title} className="panel overflow-hidden md:grid md:grid-cols-[300px_1fr]" data-testid="aetherveil-coming-card">
              <div className="relative aspect-[16/9] md:aspect-auto md:min-h-[190px]">
                <img src={item.img} alt={item.alt} loading="lazy" className="absolute inset-0 h-full w-full object-cover" />
              </div>
              <div className="p-5">
                <span className="tag">{item.tag}</span>
                <h3 className="display mt-3 text-xl text-white">{item.title}</h3>
                <p className="mt-2 text-[0.82rem] leading-relaxed text-[#a6a6b8]">{item.text}</p>
                <Link href={item.href} className="btn btn-sm mt-4">
                  {item.cta} <ArrowRight size={12} />
                </Link>
              </div>
            </article>
          ))}
        </div>
      </section>

      {/* key art gallery */}
      <section className="mt-10" aria-label="Key art" data-testid="aetherveil-keyart">
        <div className="section-head">
          <h2>Key art</h2>
          <span className="chip">Original art for this page</span>
        </div>
        <div className="mt-3 grid gap-3 md:grid-cols-3">
          {GALLERY.map((art) => (
            <figure key={art.cap} className="panel overflow-hidden">
              <img src={art.src} alt={art.alt} width={1280} height={692} loading="lazy" className="w-full object-cover" />
              <figcaption className="px-4 py-3 text-[0.72rem] text-[#a6a6b8]">{art.cap}</figcaption>
            </figure>
          ))}
        </div>
      </section>

      {/* supplied concept board */}
      <section className="mt-10" aria-label="Aetherveil concept board">
        <div className="section-head">
          <h2>Concept board</h2>
          <span className="chip">The Aetherveil art that set the look</span>
        </div>
        <p className="mt-1 text-[0.8rem] leading-relaxed text-[#8b8b9e]">
          The new key art above builds on these Aetherveil reference pieces: the floating ring, the dusk terrace, the cast and the supercar.
        </p>
        <div className="mt-3 grid grid-cols-2 gap-3 md:grid-cols-4">
          {CONCEPT.map((art) => (
            <figure key={art.cap} className="panel overflow-hidden">
              <img src={art.src} alt={art.alt} width={960} height={540} loading="lazy" className="w-full object-cover" />
              <figcaption className="px-3 py-2 text-[0.68rem] text-[#a6a6b8]">{art.cap}</figcaption>
            </figure>
          ))}
        </div>
      </section>

      {/* roadmap */}
      <section className="mt-10" aria-label="Roadmap">
        <div className="section-head">
          <h2>Roadmap</h2>
          <span className="chip">No dates set</span>
        </div>
        <div className="mt-3 grid gap-3 sm:grid-cols-3">
          {ROADMAP.map((col) => (
            <div key={col.phase} className="panel p-5">
              <p className="eyebrow">{col.phase}</p>
              <ul className="mt-3 space-y-2">
                {col.items.map((line) => (
                  <li key={line} className="flex gap-2 text-[0.79rem] leading-relaxed text-[#a6a6b8]">
                    <span className="mt-[7px] h-1 w-1 shrink-0 rounded-full bg-[color:var(--t-accent-2)]" />
                    <span>{line}</span>
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </div>
        <p className="mt-4 text-[0.72rem] text-[#61627a]">
          Work ships when it is ready. This page does not collect email. Progress is posted on the{" "}
          <Link href="/updates" className="underline decoration-white/25 underline-offset-4">Updates tab</Link>.
        </p>
      </section>

      {/* close */}
      <section className="panel mt-8 flex flex-col items-start justify-between gap-4 p-6 sm:flex-row sm:items-center">
        <div>
          <h2 className="display text-xl text-white">The ring is open today.</h2>
          <p className="mt-1 text-[0.82rem] text-[#a6a6b8]">Step onto the Aetherveil terrace, or open the full Worlds map.</p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Link href="/worlds/aetherveil" className="btn btn-primary">
            <Swords size={14} /> Enter Aetherveil
          </Link>
          <Link href="/worlds" className="btn">
            All worlds
          </Link>
        </div>
      </section>
    </div>
  );
}
