import type { Metadata } from "next";
import Link from "next/link";
import { Apple, Download, Monitor, Smartphone, ShieldCheck } from "lucide-react";
import release from "../../../public/version.json";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Download",
  description:
    "Get the Miraveil desktop app for Windows and macOS, and the iOS build, with the version, file size and SHA-256 checksum for each file.",
  alternates: { canonical: "/download" },
  openGraph: {
    title: "Download · Miraveil",
    description: "Windows, macOS and iOS builds with version, size and checksum.",
    type: "website",
    siteName: "Miraveil",
    url: "/download",
    images: [{ url: "/opengraph-image", width: 1200, height: 630, alt: "Download Miraveil" }],
  },
  twitter: {
    card: "summary_large_image",
    title: "Download · Miraveil",
    description: "Windows, macOS and iOS builds with version, size and checksum.",
    images: ["/opengraph-image"],
  },
};

type Asset = { file: string; size: number; sha256: string };
type Release = {
  version: string;
  released: string;
  notes: string;
  downloads: {
    windows: { name: string; tag?: string; installer: Asset; portable: Asset };
    macos: { name: string; tag?: string; file: string; size: number; sha256: string };
    ios: { name: string; tag?: string; file: string; size: number; sha256: string };
  };
};

const data = release as Release;
const latestTag = data.downloads.windows.tag ?? `v${data.version}`;
const RELEASE_URL = `https://github.com/uzairahm014/miraveil/releases/tag/${latestTag}`;

function assetUrl(file: string, tag: string): string {
  return `https://github.com/uzairahm014/miraveil/releases/download/${tag}/${encodeURIComponent(file)}`;
}

function versionLabel(tag: string): string {
  return tag.replace(/^v/, "");
}

function sizeLabel(size: number): string {
  if (!size) return "Pending";
  return `${(size / 1024 / 1024).toFixed(1)} MB`;
}

function compareVersions(a: string, b: string): number {
  const left = a.split(".").map(Number);
  const right = b.split(".").map(Number);
  for (let i = 0; i < Math.max(left.length, right.length); i += 1) {
    const diff = (left[i] ?? 0) - (right[i] ?? 0);
    if (diff !== 0) return diff > 0 ? 1 : -1;
  }
  return 0;
}

function Checksum({ value }: { value: string }) {
  return (
    <code className="mt-2 block break-all rounded-lg border border-white/10 bg-black/30 px-2.5 py-2 font-mono text-[0.62rem] leading-relaxed text-[#b9b9ca]">
      {value || "Pending"}
    </code>
  );
}

export default function DownloadPage() {
  const windows = data.downloads.windows;
  const macos = data.downloads.macos;
  const ios = data.downloads.ios;
  const windowsTag = windows.tag ?? `v${data.version}`;
  const macTag = macos.tag ?? `v${data.version}`;
  const iosTag = ios.tag ?? `v${data.version}`;
  const installed = "0.2.0";
  const updateReady = compareVersions(data.version, installed) > 0;

  return (
    <div className="mx-auto max-w-5xl pb-16">
      <div className="pt-10">
        <p className="eyebrow">Get the app</p>
        <h1 className="display mt-3 text-4xl sm:text-5xl">Miraveil on your desk.</h1>
        <p className="mt-3 max-w-2xl text-[0.9rem] leading-relaxed text-[#a6a6b8]">
          The desktop app opens the live platform in its own window. The current release is{" "}
          <span className="text-white">version {data.version}</span>, published {data.released}. {data.notes}
        </p>
      </div>

      <section className="panel mt-4 p-4" data-testid="update-check">
        <p className="eyebrow">Desktop update check · test</p>
        <p className="mt-2 text-[0.82rem] text-[#c9c9d8]">
          Installed {installed} → live manifest {data.version} →{" "}
          <span className="text-white">{updateReady ? `Version ${data.version} is ready` : "The app is current"}</span>.
        </p>
        <p className="mt-1 text-[0.68rem] leading-relaxed text-[#8b8b9e]">
          The packaged app runs <code>desktop/update.js</code> on start and shows this text in a dialog with a link here.
          This page shows the same comparison. Installed 0.2.1 builds stop at start with a missing-module error; install the 0.2.2
          Windows build from this page to fix it.
        </p>
      </section>

      <div className="mt-8 grid gap-3 md:grid-cols-3">
        <section className="panel flex flex-col p-5" data-testid="download-windows">
          <div className="flex items-center gap-2">
            <Monitor size={17} className="text-[color:var(--t-accent-2)]" />
            <p className="eyebrow">Windows</p>
          </div>
          <h2 className="mt-2 text-lg font-medium">{windows.name}</h2>
          <dl className="mt-3 space-y-1.5 text-[0.78rem] text-[#a6a6b8]">
            <div className="flex justify-between gap-3">
              <dt>Version</dt>
              <dd className="text-white">{data.version}</dd>
            </div>
            <div className="flex justify-between gap-3">
              <dt>Size</dt>
              <dd className="text-white">{sizeLabel(windows.installer.size)}</dd>
            </div>
          </dl>
          <p className="mt-3 text-[0.65rem] uppercase tracking-[0.12em] text-[#71728a]">SHA-256</p>
          <Checksum value={windows.installer.sha256} />
          <a className="btn btn-primary mt-4 w-full justify-center" href={assetUrl(windows.installer.file, windowsTag)}>
            <Download size={14} /> Download installer
          </a>
          <a className="mt-2 text-center text-[0.7rem] text-[#8b8b9e] underline decoration-white/20 underline-offset-4" href={assetUrl(windows.portable.file, windowsTag)}>
            Portable EXE · {sizeLabel(windows.portable.size)}
          </a>
        </section>

        <section className="panel flex flex-col p-5" data-testid="download-macos">
          <div className="flex items-center gap-2">
            <Apple size={17} className="text-[color:var(--t-accent-2)]" />
            <p className="eyebrow">macOS</p>
          </div>
          <h2 className="mt-2 text-lg font-medium">{macos.name}</h2>
          <dl className="mt-3 space-y-1.5 text-[0.78rem] text-[#a6a6b8]">
            <div className="flex justify-between gap-3">
              <dt>Version</dt>
              <dd className="text-white">{versionLabel(macTag)}</dd>
            </div>
            <div className="flex justify-between gap-3">
              <dt>Size</dt>
              <dd className="text-white">{sizeLabel(macos.size)}</dd>
            </div>
          </dl>
          <p className="mt-3 text-[0.65rem] uppercase tracking-[0.12em] text-[#71728a]">SHA-256</p>
          <Checksum value={macos.sha256} />
          <a className="btn btn-primary mt-4 w-full justify-center" href={assetUrl(macos.file, macTag)}>
            <Download size={14} /> Download DMG
          </a>
        </section>

        <section className="panel flex flex-col p-5" data-testid="download-ios">
          <div className="flex items-center gap-2">
            <Smartphone size={17} className="text-[color:var(--t-accent-2)]" />
            <p className="eyebrow">iOS</p>
          </div>
          <h2 className="mt-2 text-lg font-medium">{ios.name}</h2>
          <dl className="mt-3 space-y-1.5 text-[0.78rem] text-[#a6a6b8]">
            <div className="flex justify-between gap-3">
              <dt>Version</dt>
              <dd className="text-white">{versionLabel(iosTag)}</dd>
            </div>
            <div className="flex justify-between gap-3">
              <dt>Size</dt>
              <dd className="text-white">{sizeLabel(ios.size)}</dd>
            </div>
          </dl>
          <p className="mt-3 text-[0.65rem] uppercase tracking-[0.12em] text-[#71728a]">SHA-256</p>
          <Checksum value={ios.sha256} />
          <a className="btn btn-primary mt-4 w-full justify-center" href={assetUrl(ios.file, iosTag)}>
            <Download size={14} /> Download IPA
          </a>
          <p className="mt-2 text-center text-[0.65rem] text-[#71728a]">Unsigned. Signing is required to install.</p>
        </section>
      </div>

      <section className="panel mt-8 p-5">
        <div className="flex items-center gap-2">
          <ShieldCheck size={16} className="text-[color:var(--t-accent-2)]" />
          <h2 className="text-[0.95rem] font-medium">Check a file before you open it</h2>
        </div>
        <p className="mt-2 text-[0.8rem] leading-relaxed text-[#8b8b9e]">
          Compare the SHA-256 value on this page with the file on your computer. On Windows, run
          <code className="mx-1 rounded bg-black/30 px-1.5 py-0.5 font-mono text-[0.7rem]">Get-FileHash .\{windows.installer.file} -Algorithm SHA256</code>.
          On macOS, run <code className="mx-1 rounded bg-black/30 px-1.5 py-0.5 font-mono text-[0.7rem]">shasum -a 256 Miraveil.dmg</code>.
          The values must match.
        </p>
        <p className="mt-3 text-[0.8rem] leading-relaxed text-[#8b8b9e]">
          The desktop builds are unsigned. Windows SmartScreen and macOS Gatekeeper may show a warning. The IPA is
          unsigned and cannot be installed on a phone without signing it with an Apple developer certificate.
        </p>
        <p className="mt-3 text-[0.72rem] text-[#61627a]">
          All release files: <a className="underline decoration-white/25 underline-offset-4" href={RELEASE_URL}>GitHub release v{data.version}</a>.
        </p>
      </section>

      <p className="mt-8 text-[0.72rem] text-[#61627a]">
        Need the rules? Read the <Link href="/terms" className="underline decoration-white/25 underline-offset-4">terms</Link> and{" "}
        <Link href="/privacy" className="underline decoration-white/25 underline-offset-4">privacy</Link> pages.
      </p>
    </div>
  );
}
