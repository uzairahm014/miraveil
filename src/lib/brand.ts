export const BRAND = {
  name: "Miraveil",
  wordmark: "MIRAVEIL",
  codename: "Project Afterhour",
  tagline: "Your world after dark.",
  short: "The night-side entertainment platform.",
  description:
    "Miraveil brings anime, manga, a professional editor, wallpapers, community, music, an original game and AI into one dark, cinematic place.",
  supportEmail: "hello@miraveil.app",
  colours: {
    ink: "#05050a",
    charcoal: "#0b0c12",
    violet: "#8b5cf6",
    cyan: "#22d3ee",
    blue: "#4f7cff",
    magenta: "#e879f9",
    text: "#ececf5",
    muted: "#9a9ab0",
  },
} as const;

export const NAV_GROUPS = [
  {
    label: "Discover",
    items: [
      { href: "/", label: "Home", icon: "Home" },
      { href: "/anime", label: "Anime", icon: "Clapperboard" },
      { href: "/manga", label: "Manga", icon: "BookOpen" },
      { href: "/wallpapers", label: "Wallpapers", icon: "Image" },
      { href: "/wallpapers/live", label: "Live Wallpapers", icon: "Waves" },
      { href: "/worlds", label: "Miraveil Worlds", icon: "Globe2" },
      { href: "/aetherveil", label: "Aetherveil Coming Soon", icon: "Sparkles" },
      { href: "/apps", label: "All Apps", icon: "Sparkles" },
    ],
  },
  {
    label: "Create",
    items: [
      { href: "/editor", label: "Editor", icon: "Scissors" },
      { href: "/clips", label: "Clips", icon: "Film" },
      { href: "/studio", label: "Creator Studio", icon: "Radio" },
      { href: "/studio/anime", label: "Create an Anime", icon: "Sparkles" },
    ],
  },
  {
    label: "Intelligence",
    items: [
      { href: "/intel", label: "Anime Intelligence", icon: "BrainCircuit" },
      { href: "/detective", label: "Anime Detective", icon: "Crosshair" },
      { href: "/scene", label: "Scene Explainer", icon: "Clapperboard" },
      { href: "/psychology", label: "Psychology Lab", icon: "HeartHandshake" },
    ],
  },
  {
    label: "Connect",
    items: [
      { href: "/community", label: "Community", icon: "Users" },
      { href: "/messages", label: "Messages", icon: "MessageSquare" },
      { href: "/party", label: "Watch Party", icon: "PhoneCall" },
      { href: "/ai", label: "AI Studio", icon: "BrainCircuit" },
      { href: "/ai/companion", label: "AI Companion", icon: "HeartHandshake" },
    ],
  },
  {
    label: "Play",
    items: [
      { href: "/music", label: "Music", icon: "Music" },
      { href: "/arena", label: "Neon Arena", icon: "Swords" },
      { href: "/worlds/kisetsu-ward", label: "Kisetsu Ward", icon: "Gamepad2" },
    ],
  },
  {
    label: "You",
    items: [
      { href: "/library", label: "Library", icon: "LibraryBig" },
      { href: "/downloads", label: "Downloads", icon: "Download" },
      { href: "/profile", label: "Profile", icon: "User" },
      { href: "/settings", label: "Settings", icon: "Settings" },
      { href: "/updates", label: "Updates", icon: "Megaphone" },
    ],
  },
] as const;

export type NavItem = (typeof NAV_GROUPS)[number]["items"][number];

export const MOBILE_NAV = [
  { href: "/", label: "Home", icon: "Home" },
  { href: "/anime", label: "Anime", icon: "Clapperboard" },
  { href: "/editor", label: "Editor", icon: "Scissors" },
  { href: "/community", label: "Social", icon: "Users" },
  { href: "/library", label: "Library", icon: "LibraryBig" },
] as const;
