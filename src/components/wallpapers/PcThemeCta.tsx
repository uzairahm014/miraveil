import Link from "next/link";
import { ArrowUpRight, Monitor, Palette } from "lucide-react";

export default function PcThemeCta() {
  return (
    <section className="panel mt-8 flex flex-col gap-4 p-5 sm:flex-row sm:items-center sm:justify-between">
      <div className="flex items-start gap-3">
        <span className="grid h-10 w-10 shrink-0 place-items-center rounded-full bg-white/[0.06]">
          <Monitor size={17} />
        </span>
        <div>
          <p className="text-[0.9rem] font-medium">Make it your home screen and your PC.</p>
          <p className="mt-1 max-w-xl text-[0.75rem] leading-relaxed text-[#8b8b9e]">
            Choose a Miraveil theme, set a wallpaper as the app background, then build a Windows theme pack from Appearance.
            For Windows live wallpaper, Miraveil links to the open-source Lively Wallpaper app. Miraveil does not install
            software or change your desktop without your action.
          </p>
        </div>
      </div>
      <div className="flex shrink-0 flex-wrap gap-2">
        <Link href="/settings?tab=appearance" className="btn btn-primary btn-sm">
          <Palette size={14} /> Open Appearance
        </Link>
        <a
          href="https://github.com/rocksdanister/lively"
          target="_blank"
          rel="noopener noreferrer"
          className="btn btn-sm"
        >
          Get Lively <ArrowUpRight size={13} />
        </a>
      </div>
    </section>
  );
}
