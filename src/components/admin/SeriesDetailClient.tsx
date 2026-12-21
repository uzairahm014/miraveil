"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { CheckCircle2, ExternalLink, Loader2, Plus, Upload } from "lucide-react";
import { adminJson, uploadAdminFile } from "@/lib/admin-client";
import type { AdminSeries } from "@/lib/admin";

async function subtitleAsWebVtt(file: File): Promise<File> {
  const text = (await file.text()).replace(/^\uFEFF/, "").replace(/\r+/g, "");
  const body = text.replace(/(\d{2}:\d{2}:\d{2}),(\d{3})/g, "$1.$2");
  const vtt = /^WEBVTT(?:[ \t]|$)/m.test(body) ? body : `WEBVTT\n\n${body}`;
  if (!vtt.includes("-->")) throw new Error("Subtitle file needs WebVTT or SRT cue timings.");
  const name = file.name.replace(/\.(srt|vtt)$/i, "") || "episode-subtitles";
  return new File([vtt], `${name}.vtt`, { type: "text/vtt" });
}

export default function SeriesDetailClient({ series }: { series: AdminSeries }) {
  const router = useRouter();
  const [notice, setNotice] = useState("");
  const [busy, setBusy] = useState("");
  const [seasonNumber, setSeasonNumber] = useState("1");
  const [seasonTitle, setSeasonTitle] = useState("Season 1");
  const [seasonId, setSeasonId] = useState(series.seasons[0]?.id ?? "");
  const [episodeNumber, setEpisodeNumber] = useState("1");
  const [episodeTitle, setEpisodeTitle] = useState("");
  const [episodeDescription, setEpisodeDescription] = useState("");
  const [runtime, setRuntime] = useState("24");
  const [sourceKind, setSourceKind] = useState<"none" | "upload" | "url">("upload");
  const [video, setVideo] = useState<File | null>(null);
  const [secondVideo, setSecondVideo] = useState<File | null>(null);
  const [quality, setQuality] = useState("Original");
  const [secondQuality, setSecondQuality] = useState("Low");
  const [externalUrl, setExternalUrl] = useState("");
  const [subtitleUrl, setSubtitleUrl] = useState("");
  const [dubAudioUrl, setDubAudioUrl] = useState("");
  const [subtitleFile, setSubtitleFile] = useState<File | null>(null);
  const [dubAudioFile, setDubAudioFile] = useState<File | null>(null);
  const [sourceEditor, setSourceEditor] = useState("");
  const [editKind, setEditKind] = useState<"upload" | "url">("url");
  const [editVideo, setEditVideo] = useState<File | null>(null);
  const [editUrl, setEditUrl] = useState("");

  async function addSeason(event: React.FormEvent) {
    event.preventDefault();
    setBusy("season");
    setNotice("");
    try {
      await adminJson(`/api/admin/series/${series.id}/seasons`, { number: seasonNumber, title: seasonTitle });
      setNotice("Season added.");
      router.refresh();
    } catch (error) {
      setNotice(error instanceof Error ? error.message : "The season could not be added.");
    } finally {
      setBusy("");
    }
  }

  async function addEpisode(event: React.FormEvent) {
    event.preventDefault();
    setBusy("episode");
    setNotice("");
    try {
      const selectedSeason = seasonId || series.seasons[0]?.id;
      if (!selectedSeason) throw new Error("Add a season first.");
      const sources: Array<{ kind: "upload" | "url"; uploadId?: string; url?: string; quality: string }> = [];
      if (sourceKind === "upload") {
        if (!video) throw new Error("Choose a video file.");
        const uploaded = await uploadAdminFile(video);
        sources.push({ kind: "upload", uploadId: uploaded.id, quality: quality || "Original" });
        if (secondVideo) {
          const second = await uploadAdminFile(secondVideo);
          sources.push({ kind: "upload", uploadId: second.id, quality: secondQuality || "Low" });
        }
      } else if (sourceKind === "url") {
        if (!externalUrl.trim()) throw new Error("Add an external stream URL.");
        sources.push({ kind: "url", url: externalUrl.trim(), quality: "External" });
      }
      let savedSubtitleUrl = subtitleUrl.trim();
      if (subtitleFile) savedSubtitleUrl = (await uploadAdminFile(await subtitleAsWebVtt(subtitleFile))).url;
      let savedDubAudioUrl = dubAudioUrl.trim();
      if (dubAudioFile) savedDubAudioUrl = (await uploadAdminFile(dubAudioFile)).url;
      await adminJson(`/api/admin/series/${series.id}/episodes`, {
        seasonId: selectedSeason,
        number: episodeNumber,
        title: episodeTitle,
        description: episodeDescription,
        runtime,
        subtitleUrl: savedSubtitleUrl,
        dubAudioUrl: savedDubAudioUrl,
        sources,
      });
      setNotice("Episode added as a draft.");
      setEpisodeTitle("");
      setEpisodeDescription("");
      setVideo(null);
      setSecondVideo(null);
      setExternalUrl("");
      setSubtitleUrl("");
      setDubAudioUrl("");
      setSubtitleFile(null);
      setDubAudioFile(null);
      router.refresh();
    } catch (error) {
      setNotice(error instanceof Error ? error.message : "The episode could not be added.");
    } finally {
      setBusy("");
    }
  }

  async function saveEpisodeSource(episodeId: string) {
    setBusy(`source-${episodeId}`);
    setNotice("");
    try {
      const sources: Array<{ kind: "upload" | "url"; uploadId?: string; url?: string; quality: string }> = [];
      if (editKind === "upload") {
        if (!editVideo) throw new Error("Choose a video file.");
        const uploaded = await uploadAdminFile(editVideo);
        sources.push({ kind: "upload", uploadId: uploaded.id, quality: "Original" });
      } else {
        if (!editUrl.trim()) throw new Error("Add an external stream URL.");
        sources.push({ kind: "url", url: editUrl.trim(), quality: "External" });
      }
      const result = await adminJson<{ notified: number; pushSent: number }>(
        `/api/admin/episodes/${episodeId}/sources`,
        { sources },
        "PATCH",
      );
      setNotice(
        result.notified
          ? `Source saved. Notified ${result.notified} follower(s); sent ${result.pushSent ?? 0} push(es).`
          : "Source saved.",
      );
      setSourceEditor("");
      setEditVideo(null);
      setEditUrl("");
      router.refresh();
    } catch (error) {
      setNotice(error instanceof Error ? error.message : "The source could not be saved.");
    } finally {
      setBusy("");
    }
  }

  async function publishSeries() {
    setBusy("series-publish");
    setNotice("");
    try {
      await adminJson(`/api/admin/series/${series.id}/publish`, {});
      setNotice("Series published. Followers can now open it.");
      router.refresh();
    } catch (error) {
      setNotice(error instanceof Error ? error.message : "The series could not be published.");
    } finally {
      setBusy("");
    }
  }

  async function publishEpisode(id: string) {
    setBusy(id);
    setNotice("");
    try {
      const result = await adminJson<{ notified: number; pushSent: number; planned?: boolean }>(`/api/admin/episodes/${id}/publish`, {});
      setNotice(
        result.planned
          ? "Planned episode published. It has no source yet, so no notification was sent."
          : `Episode published. Notified ${result.notified ?? 0} follower(s); sent ${result.pushSent ?? 0} push(es).`,
      );
      router.refresh();
    } catch (error) {
      setNotice(error instanceof Error ? error.message : "The episode could not be published.");
    } finally {
      setBusy("");
    }
  }

  async function deleteSeries() {
    if (!window.confirm("Delete this series, its seasons, episodes and uploaded files?")) return;
    setBusy("delete");
    try {
      await adminJson(`/api/admin/series/${series.id}`, { id: series.id }, "DELETE");
      router.push("/admin/series");
      router.refresh();
    } catch (error) {
      setNotice(error instanceof Error ? error.message : "The series could not be deleted.");
      setBusy("");
    }
  }

  return (
    <div className="grid gap-4 lg:grid-cols-[minmax(0,1.2fr)_minmax(0,1fr)]">
      <section className="panel overflow-hidden">
        <div className="flex gap-4 p-5">
          {series.cover ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={series.cover} alt="" className="h-36 w-24 rounded-xl object-cover" />
          ) : <span className="h-36 w-24 rounded-xl bg-white/5" />}
          <div className="min-w-0 flex-1">
            <p className="eyebrow">{series.published ? "Published" : "Draft"} · {series.status.replaceAll("_", " ").toLowerCase()}</p>
            <h2 className="display mt-1 text-2xl">{series.title}</h2>
            <p className="mt-1 line-clamp-3 text-[0.72rem] leading-relaxed text-[#8b8b9e]">{series.description || "No description."}</p>
            <div className="mt-3 flex flex-wrap gap-1.5">
              {series.genres.map((genre) => <span key={genre} className="chip !px-2 !py-0.5 text-[0.6rem]">{genre}</span>)}
            </div>
          </div>
        </div>
        <div className="flex flex-wrap gap-2 border-t border-white/10 bg-white/[0.02] px-5 py-3">
          <button className="btn btn-primary btn-sm" onClick={() => void publishSeries()} disabled={Boolean(busy) || series.published}>
            {busy === "series-publish" ? <Loader2 size={12} className="animate-spin" /> : <CheckCircle2 size={12} />}
            {series.published ? "Series published" : "Publish series"}
          </button>
          <Link href={`/anime/${series.id}`} className="btn btn-sm"><ExternalLink size={12} /> Preview page</Link>
          <button className="btn btn-sm ml-auto text-rose-200" onClick={() => void deleteSeries()} disabled={Boolean(busy)}>
            Delete series
          </button>
        </div>
      </section>

      <section className="panel p-5">
        <p className="eyebrow">Seasons</p>
        <h2 className="display mt-1 text-2xl">Set the order</h2>
        <form onSubmit={addSeason} className="mt-3 grid gap-2 sm:grid-cols-[90px_1fr_auto]">
          <input className="input" type="number" min={1} value={seasonNumber} onChange={(event) => setSeasonNumber(event.target.value)} aria-label="Season number" data-testid="season-number" />
          <input className="input" value={seasonTitle} onChange={(event) => setSeasonTitle(event.target.value)} placeholder="Season title" aria-label="Season title" data-testid="season-title" />
          <button className="btn btn-sm" disabled={Boolean(busy)} type="submit"><Plus size={12} /> Add</button>
        </form>
        {series.seasons.length === 0 ? (
          <p className="mt-3 text-[0.7rem] text-[#71728a]">Add a season before you add an episode.</p>
        ) : (
          <div className="mt-3 space-y-1.5">
            {series.seasons.map((season) => (
              <div key={season.id} className="flex items-center justify-between rounded-lg border border-white/[0.07] px-3 py-2 text-[0.72rem]">
                <span>Season {season.number}{season.title ? ` · ${season.title}` : ""}</span>
                <span className="text-[#61627a]">{season.episodes.length} episode(s)</span>
              </div>
            ))}
          </div>
        )}
      </section>

      <section className="panel p-5 lg:col-span-2">
        <p className="eyebrow">Episodes</p>
        <h2 className="display mt-1 text-2xl">Sources and releases</h2>
        {notice && <p className="mt-3 rounded-xl border border-lilac/25 bg-lilac/10 px-3 py-2 text-[0.72rem] text-[#e4e0f5]" role="status" data-testid="admin-series-notice">{notice}</p>}
        {!series.seasons.length ? (
          <p className="mt-3 text-[0.74rem] text-[#8b8b9e]">Add a season first.</p>
        ) : (
          <form onSubmit={addEpisode} className="mt-4 grid gap-3 rounded-2xl border border-white/[0.08] p-4" data-testid="admin-episode-form">
            <div className="grid gap-3 sm:grid-cols-3">
              <label className="text-[0.7rem] text-[#b9b9c9]">Season
                <select className="select mt-1 w-full" value={seasonId} onChange={(event) => setSeasonId(event.target.value)} data-testid="episode-season">
                  {series.seasons.map((season) => <option key={season.id} value={season.id}>Season {season.number}</option>)}
                </select>
              </label>
              <label className="text-[0.7rem] text-[#b9b9c9]">Episode number
                <input className="input mt-1 w-full" type="number" min={1} value={episodeNumber} onChange={(event) => setEpisodeNumber(event.target.value)} data-testid="episode-number" />
              </label>
              <label className="text-[0.7rem] text-[#b9b9c9]">Runtime (minutes)
                <input className="input mt-1 w-full" type="number" min={0} max={600} value={runtime} onChange={(event) => setRuntime(event.target.value)} data-testid="episode-runtime" />
              </label>
            </div>
            <label className="text-[0.7rem] text-[#b9b9c9]">Title
              <input className="input mt-1 w-full" value={episodeTitle} onChange={(event) => setEpisodeTitle(event.target.value)} placeholder="The street that remembers" required data-testid="episode-title" />
            </label>
            <label className="text-[0.7rem] text-[#b9b9c9]">Description
              <textarea className="input mt-1 min-h-20 w-full" value={episodeDescription} onChange={(event) => setEpisodeDescription(event.target.value)} data-testid="episode-description" />
            </label>
            <div className="grid gap-3 sm:grid-cols-2">
              <label className="text-[0.7rem] text-[#b9b9c9]">Source
                <select
                  className="select mt-1 w-full"
                  value={sourceKind}
                  onChange={(event) => {
                    const next = event.target.value;
                    setSourceKind(next === "url" ? "url" : next === "none" ? "none" : "upload");
                  }}
                  data-testid="episode-source-kind"
                >
                  <option value="upload">Uploaded video file</option>
                  <option value="url">External stream URL</option>
                  <option value="none">No source yet (planned)</option>
                </select>
              </label>
              {sourceKind === "upload" ? (
                <label className="text-[0.7rem] text-[#b9b9c9]">Video (up to 30 GB with SSD or object storage)
                  <span className="mt-1 flex cursor-pointer items-center gap-2 rounded-xl border border-dashed border-white/15 px-3 py-2 text-[0.68rem] text-[#8b8b9e]">
                    <Upload size={13} /> {video ? video.name : "Choose MP4, WebM or MOV"}
                    <input type="file" accept="video/mp4,video/webm,video/quicktime" className="sr-only" onChange={(event) => setVideo(event.target.files?.[0] ?? null)} data-testid="episode-video" />
                  </span>
                </label>
              ) : sourceKind === "url" ? (
                <label className="text-[0.7rem] text-[#b9b9c9]">External URL
                  <input className="input mt-1 w-full" type="url" value={externalUrl} onChange={(event) => setExternalUrl(event.target.value)} placeholder="https://example.com/episode.mp4 or .m3u8" data-testid="episode-url" />
                </label>
              ) : (
                <p className="self-end rounded-xl border border-white/[0.08] bg-white/[0.025] px-3 py-2 text-[0.68rem] leading-relaxed text-[#8b8b9e]" data-testid="episode-no-source-note">
                  Save this planned episode now. You can publish it later; the player will show “No playable source yet.”
                </p>
              )}
            </div>
            {sourceKind === "upload" && (
              <div className="grid gap-3 rounded-xl bg-white/[0.025] p-3 sm:grid-cols-2">
                <label className="text-[0.68rem] text-[#b9b9c9]">Quality label
                  <input className="input mt-1 w-full" value={quality} onChange={(event) => setQuality(event.target.value)} placeholder="Original" data-testid="episode-quality" />
                </label>
                <label className="text-[0.68rem] text-[#b9b9c9]">Second version (optional)
                  <span className="mt-1 flex cursor-pointer items-center gap-2 rounded-xl border border-dashed border-white/15 px-3 py-2 text-[0.66rem] text-[#8b8b9e]">
                    <Upload size={13} /> {secondVideo ? secondVideo.name : "Add another quality"}
                    <input type="file" accept="video/mp4,video/webm,video/quicktime" className="sr-only" onChange={(event) => setSecondVideo(event.target.files?.[0] ?? null)} data-testid="episode-video-2" />
                  </span>
                </label>
                {secondVideo && <label className="text-[0.68rem] text-[#b9b9c9]">Second quality label
                  <input className="input mt-1 w-full" value={secondQuality} onChange={(event) => setSecondQuality(event.target.value)} data-testid="episode-quality-2" />
                </label>}
              </div>
            )}
            <div className="grid gap-3 rounded-xl bg-white/[0.025] p-3 sm:grid-cols-2" data-testid="episode-tracks">
                <label className="text-[0.68rem] text-[#b9b9c9]">English subtitle track (optional)
                <span className="mt-1 flex cursor-pointer items-center gap-2 rounded-xl border border-dashed border-white/15 px-3 py-2 text-[0.66rem] text-[#8b8b9e]">
                  <Upload size={13} /> {subtitleFile ? subtitleFile.name : "Upload .vtt or .srt"}
                  <input type="file" accept=".vtt,.srt,text/vtt,application/x-subrip" className="sr-only" onChange={(event) => setSubtitleFile(event.target.files?.[0] ?? null)} data-testid="episode-subtitle-file" />
                </span>
                <input
                  className="input mt-1 w-full"
                  type="text"
                  value={subtitleUrl}
                  onChange={(event) => setSubtitleUrl(event.target.value)}
                  placeholder="or paste an HTTPS .vtt URL"
                  data-testid="episode-subtitles"
                />
                <span className="mt-1 block text-[0.6rem] leading-relaxed text-[#61627a]">Uploaded SRT is converted to WebVTT. The player loads these captions with the video.</span>
              </label>
              <label className="text-[0.68rem] text-[#b9b9c9]">English dub audio (optional)
                <span className="mt-1 flex cursor-pointer items-center gap-2 rounded-xl border border-dashed border-white/15 px-3 py-2 text-[0.66rem] text-[#8b8b9e]">
                  <Upload size={13} /> {dubAudioFile ? dubAudioFile.name : "Upload M4A, MP3 or WAV"}
                  <input type="file" accept="audio/mp4,audio/mpeg,audio/wav,audio/x-wav,audio/ogg,audio/webm" className="sr-only" onChange={(event) => setDubAudioFile(event.target.files?.[0] ?? null)} data-testid="episode-dub-file" />
                </span>
                <input
                  className="input mt-1 w-full"
                  type="text"
                  value={dubAudioUrl}
                  onChange={(event) => setDubAudioUrl(event.target.value)}
                  placeholder="or paste an HTTPS audio URL"
                  data-testid="episode-dub"
                />
                <span className="mt-1 block text-[0.6rem] leading-relaxed text-[#61627a]">The player syncs this file to the video and offers Original or English dub.</span>
              </label>
            </div>
            <p className="text-[0.64rem] leading-relaxed text-[#61627a]">
              Only upload media you own or have distribution rights to. With SSD-node or object storage configured, videos up to 30 GB upload in resumable chunks; without it, the server keeps the 200 MB fallback limit. Subtitles and dub audio are shared with viewers when the episode is published.
            </p>
            <button className="btn btn-primary btn-sm" type="submit" disabled={Boolean(busy)}>
              {busy === "episode" ? <Loader2 size={12} className="animate-spin" /> : <Plus size={12} />} Add episode draft
            </button>
          </form>
        )}

        <div className="mt-5 space-y-2">
          {series.seasons.flatMap((season) => season.episodes).map((episode) => (
            <div key={episode.id} className="rounded-xl border border-white/[0.07] p-3" data-testid="admin-episode-row">
              <div className="flex flex-wrap items-center gap-2">
                <p className="text-[0.8rem] font-medium">S{episode.seasonNumber}E{episode.number} · {episode.title}</p>
                <span className="chip !px-2 !py-0.5 text-[0.58rem]">{episode.published ? "published" : "draft"}</span>
                <span className="text-[0.62rem] text-[#61627a]">{episode.runtime} min</span>
                {episode.sources.length === 0 && (
                  <button
                    className="btn btn-sm ml-auto"
                    onClick={() => {
                      setSourceEditor((current) => (current === episode.id ? "" : episode.id));
                      setEditKind("url");
                      setEditVideo(null);
                      setEditUrl("");
                    }}
                    disabled={Boolean(busy)}
                    type="button"
                    data-testid="episode-add-source"
                  >
                    <Plus size={11} /> Add source
                  </button>
                )}
                <button
                  className={`btn btn-sm ${episode.sources.length === 0 ? "" : "ml-auto"}`}
                  onClick={() => void publishEpisode(episode.id)}
                  disabled={Boolean(busy) || episode.published}
                  type="button"
                >
                  {busy === episode.id ? <Loader2 size={11} className="animate-spin" /> : <CheckCircle2 size={11} />}
                  {episode.published ? "Published" : "Publish episode"}
                </button>
              </div>
              {sourceEditor === episode.id && (
                <form
                  onSubmit={(event) => {
                    event.preventDefault();
                    void saveEpisodeSource(episode.id);
                  }}
                  className="mt-3 grid gap-2 rounded-xl border border-lilac/20 bg-lilac/[0.04] p-3"
                  data-testid="source-editor"
                >
                  <label className="text-[0.68rem] text-[#b9b9c9]">Source type
                    <select
                      className="select mt-1 w-full"
                      value={editKind}
                      onChange={(event) => setEditKind(event.target.value === "upload" ? "upload" : "url")}
                      data-testid="source-edit-kind"
                    >
                      <option value="url">External stream URL</option>
                      <option value="upload">Uploaded video file</option>
                    </select>
                  </label>
                  {editKind === "upload" ? (
                    <label className="text-[0.68rem] text-[#b9b9c9]">Video (up to 30 GB with SSD or object storage)
                      <span className="mt-1 flex cursor-pointer items-center gap-2 rounded-xl border border-dashed border-white/15 px-3 py-2 text-[0.66rem] text-[#8b8b9e]">
                        <Upload size={13} /> {editVideo ? editVideo.name : "Choose MP4, WebM or MOV"}
                        <input
                          type="file"
                          accept="video/mp4,video/webm,video/quicktime"
                          className="sr-only"
                          onChange={(event) => setEditVideo(event.target.files?.[0] ?? null)}
                          data-testid="source-edit-video"
                        />
                      </span>
                    </label>
                  ) : (
                    <label className="text-[0.68rem] text-[#b9b9c9]">External URL
                      <input
                        className="input mt-1 w-full"
                        type="url"
                        value={editUrl}
                        onChange={(event) => setEditUrl(event.target.value)}
                        placeholder="https://example.com/episode.mp4 or .m3u8"
                        data-testid="source-edit-url"
                      />
                    </label>
                  )}
                  <div className="flex gap-2">
                    <button className="btn btn-primary btn-sm" type="submit" disabled={Boolean(busy)} data-testid="source-edit-save">
                      {busy === `source-${episode.id}` ? <Loader2 size={11} className="animate-spin" /> : <CheckCircle2 size={11} />} Save source
                    </button>
                    <button className="btn btn-ghost btn-sm" type="button" onClick={() => setSourceEditor("")} disabled={Boolean(busy)}>
                      Cancel
                    </button>
                  </div>
                </form>
              )}
              <p className="mt-1 text-[0.68rem] text-[#8b8b9e]">{episode.description || "No episode description."}</p>
              <div className="mt-2 flex flex-wrap gap-1.5">
                {episode.sources.length === 0 ? (
                  <span className="chip !px-2 !py-0.5 text-[0.6rem] text-[#fbbf24]">No source yet · planned</span>
                ) : (
                  episode.sources.map((source) => (
                    <span key={source.id} className="chip !px-2 !py-0.5 text-[0.6rem]">
                      {source.kind === "upload" ? "Uploaded" : "External"} · {source.quality}
                    </span>
                  ))
                )}
              </div>
            </div>
          ))}
          {series.seasons.every((season) => season.episodes.length === 0) && (
            <p className="text-[0.72rem] text-[#71728a]">No episodes yet. Add the first draft above.</p>
          )}
        </div>
      </section>
    </div>
  );
}
