"use client";

/* eslint-disable @next/next/no-img-element */

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Hls from "hls.js";
import {
  ArrowLeft,
  Check,
  Copy,
  Crown,
  Loader2,
  LogOut,
  Mic,
  MicOff,
  PhoneCall,
  PhoneOff,
  Play,
  Users,
} from "lucide-react";

type Member = {
  userId: string;
  handle: string;
  displayName: string;
  avatarUrl: string | null;
  isHost: boolean;
  isSelf: boolean;
  inVoice: boolean;
  micOn: boolean;
};

type Room = {
  id: string;
  animeId: number;
  episode: number;
  audio: "sub" | "dub";
  title: string;
  cover: string | null;
  hostUserId: string;
  host: boolean;
  position: number;
  playing: boolean;
  active: boolean;
  updatedAt: string;
  expiresAt: string;
  memberCount: number;
};

type Signal = {
  seq: number;
  fromUserId: string;
  toUserId: string;
  kind: "offer" | "answer" | "candidate";
  payload: string;
  createdAt: string;
};

type State = {
  room: Room;
  members: Member[];
  me: { userId: string; handle: string; displayName: string; avatarUrl: string | null };
};

type Source = {
  ok: boolean;
  kind: "hls" | "direct";
  hlsUrl?: string;
  url?: string;
  ref?: string;
  audioTrack?: string | null;
  masterPlaylist?: string;
  subtitles?: { file: string; label?: string }[];
  label?: string;
};

const POLL_MS = 1000;

let iceCache: RTCIceServer[] | null = null;
let icePromise: Promise<RTCIceServer[]> | null = null;

function fallbackIceServers(): RTCIceServer[] {
  const servers: RTCIceServer[] = [
    { urls: ["stun:stun.l.google.com:19302", "stun:stun1.l.google.com:19302"] },
  ];
  const url = process.env.NEXT_PUBLIC_TURN_URL;
  if (url) {
    servers.push({
      urls: url,
      username: process.env.NEXT_PUBLIC_TURN_USERNAME || undefined,
      credential: process.env.NEXT_PUBLIC_TURN_PASSWORD || undefined,
    });
  }
  return servers;
}

function iceServers(): RTCIceServer[] {
  return iceCache ?? fallbackIceServers();
}

/**
 * Ask the server for ICE servers. When MIRAVEIL_TURN_* env vars are set on the
 * server, the voice call uses the TURN relay for strict networks; otherwise it
 * stays on public STUN.
 */
function loadIceServers(): Promise<RTCIceServer[]> {
  if (iceCache) return Promise.resolve(iceCache);
  if (!icePromise) {
    icePromise = (async () => {
      try {
        const res = await fetch("/api/party/ice", { cache: "no-store" });
        if (res.ok) {
          const data = (await res.json()) as { iceServers?: RTCIceServer[] };
          if (Array.isArray(data.iceServers) && data.iceServers.length > 0) {
            iceCache = data.iceServers;
            return iceCache;
          }
        }
      } catch {
        /* keep STUN fallback */
      }
      return fallbackIceServers();
    })();
  }
  return icePromise;
}

function initials(name: string): string {
  return (name || "MV").trim().slice(0, 2).toUpperCase();
}

export default function PartyRoom({ roomId }: { roomId: string }) {
  const router = useRouter();
  const [state, setState] = useState<State | null>(null);
  const [ended, setEnded] = useState(false);
  const [loadError, setLoadError] = useState("");
  const [source, setSource] = useState<Source | null>(null);
  const [sourceLoading, setSourceLoading] = useState(true);
  const [sourceError, setSourceError] = useState("");
  const [tracks, setTracks] = useState<{ url: string; label: string }[]>([]);
  const [videoError, setVideoError] = useState("");
  const [needTap, setNeedTap] = useState(false);
  const [notice, setNotice] = useState("");
  const [copied, setCopied] = useState(false);

  const [voiceBusy, setVoiceBusy] = useState(false);
  const [voiceOn, setVoiceOn] = useState(false);
  const [micOn, setMicOn] = useState(true);
  const [voiceError, setVoiceError] = useState("");
  const [peerStates, setPeerStates] = useState<Record<string, string>>({});
  const [remoteStreams, setRemoteStreams] = useState<Record<string, MediaStream>>({});

  const [episodeDraft, setEpisodeDraft] = useState("");
  const [switching, setSwitching] = useState(false);

  const videoRef = useRef<HTMLVideoElement | null>(null);
  const hlsRef = useRef<Hls | null>(null);
  const stateRef = useRef<State | null>(null);
  const sinceRef = useRef(0);
  const hostResumedRef = useRef(false);
  const lastPublishedRef = useRef(0);

  const voiceOnRef = useRef(false);
  const localStreamRef = useRef<MediaStream | null>(null);
  const peersRef = useRef<Map<string, RTCPeerConnection>>(new Map());
  const offerAtRef = useRef<Map<string, number>>(new Map());
  const remoteStreamsRef = useRef<Map<string, MediaStream>>(new Map());
  const pendingCandidatesRef = useRef<Map<string, RTCIceCandidateInit[]>>(new Map());

  const isHost = Boolean(state?.room.host);

  /* ------------------------------- polling ------------------------------- */

  const postSignal = useCallback(
    async (toUserId: string, kind: Signal["kind"], payload: unknown) => {
      await fetch(`/api/party/${roomId}/signal`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ toUserId, kind, payload: JSON.stringify(payload) }),
      }).catch(() => undefined);
    },
    [roomId],
  );

  const closePeer = useCallback((peerId: string) => {
    const pc = peersRef.current.get(peerId);
    if (pc) {
      try {
        pc.onicecandidate = null;
        pc.ontrack = null;
        pc.onconnectionstatechange = null;
        pc.close();
      } catch {
        /* already closed */
      }
    }
    peersRef.current.delete(peerId);
    offerAtRef.current.delete(peerId);
    pendingCandidatesRef.current.delete(peerId);
    if (remoteStreamsRef.current.delete(peerId)) {
      setRemoteStreams(Object.fromEntries(remoteStreamsRef.current));
    }
    setPeerStates((previous) => {
      if (!(peerId in previous)) return previous;
      const next = { ...previous };
      delete next[peerId];
      return next;
    });
  }, []);

  const flushCandidates = useCallback(async (peerId: string, pc: RTCPeerConnection) => {
    const list = pendingCandidatesRef.current.get(peerId);
    if (!list || list.length === 0) return;
    pendingCandidatesRef.current.delete(peerId);
    for (const candidate of list) {
      await pc.addIceCandidate(candidate).catch(() => undefined);
    }
  }, []);

  const createPeer = useCallback(
    (peerId: string, initiator: boolean): RTCPeerConnection => {
      const existing = peersRef.current.get(peerId);
      if (existing) return existing;
      const pc = new RTCPeerConnection({ iceServers: iceServers() });
      peersRef.current.set(peerId, pc);
      const stream = localStreamRef.current;
      if (stream) for (const track of stream.getTracks()) pc.addTrack(track, stream);
      pc.onicecandidate = (event) => {
        if (event.candidate) void postSignal(peerId, "candidate", event.candidate.toJSON());
      };
      pc.ontrack = (event) => {
        if (event.streams[0]) {
          remoteStreamsRef.current.set(peerId, event.streams[0]);
        } else {
          const remote = remoteStreamsRef.current.get(peerId) ?? new MediaStream();
          if (!remote.getTracks().some((item) => item.id === event.track.id)) remote.addTrack(event.track);
          remoteStreamsRef.current.set(peerId, remote);
        }
        setRemoteStreams(Object.fromEntries(remoteStreamsRef.current));
      };
      pc.onconnectionstatechange = () => {
        setPeerStates((previous) => ({ ...previous, [peerId]: pc.connectionState }));
        if (pc.connectionState === "failed") closePeer(peerId);
      };
      if (initiator) {
        offerAtRef.current.set(peerId, Date.now());
        void (async () => {
          try {
            const offer = await pc.createOffer();
            await pc.setLocalDescription(offer);
            await postSignal(peerId, "offer", pc.localDescription);
          } catch {
            /* next poll tries again */
          }
        })();
      }
      return pc;
    },
    [closePeer, postSignal],
  );

  const handleSignals = useCallback(
    async (signals: Signal[]) => {
      for (const signal of signals) {
        try {
          if (signal.kind === "offer") {
            if (!voiceOnRef.current) continue;
            const pc = createPeer(signal.fromUserId, false);
            await pc.setRemoteDescription(JSON.parse(signal.payload) as RTCSessionDescriptionInit);
            const answer = await pc.createAnswer();
            await pc.setLocalDescription(answer);
            await postSignal(signal.fromUserId, "answer", pc.localDescription);
            await flushCandidates(signal.fromUserId, pc);
          } else if (signal.kind === "answer") {
            const pc = peersRef.current.get(signal.fromUserId);
            if (!pc) continue;
            await pc.setRemoteDescription(JSON.parse(signal.payload) as RTCSessionDescriptionInit);
            await flushCandidates(signal.fromUserId, pc);
          } else if (signal.kind === "candidate") {
            const pc = peersRef.current.get(signal.fromUserId);
            const candidate = JSON.parse(signal.payload) as RTCIceCandidateInit;
            if (pc && pc.remoteDescription) {
              await pc.addIceCandidate(candidate).catch(() => undefined);
            } else {
              const list = pendingCandidatesRef.current.get(signal.fromUserId) ?? [];
              list.push(candidate);
              pendingCandidatesRef.current.set(signal.fromUserId, list);
            }
          }
        } catch {
          /* one bad signal must not stop the rest */
        }
      }
    },
    [createPeer, flushCandidates, postSignal],
  );

  const syncPeers = useCallback(
    (members: Member[], meId: string) => {
      if (!voiceOnRef.current) {
        for (const pid of [...peersRef.current.keys()]) closePeer(pid);
        return;
      }
      const wanted = new Set(
        members.filter((member) => member.inVoice && member.userId !== meId).map((member) => member.userId),
      );
      for (const pid of [...peersRef.current.keys()]) {
        if (!wanted.has(pid)) closePeer(pid);
      }
      for (const member of members) {
        if (!member.inVoice || member.userId === meId) continue;
        const existing = peersRef.current.get(member.userId);
        if (!existing) {
          // The member with the smaller id makes the offer, so the two sides never clash.
          if (meId < member.userId) createPeer(member.userId, true);
          continue;
        }
        if (
          meId < member.userId &&
          existing.signalingState === "have-local-offer" &&
          Date.now() - (offerAtRef.current.get(member.userId) ?? 0) > 5000
        ) {
          closePeer(member.userId);
          createPeer(member.userId, true);
        }
      }
    },
    [closePeer, createPeer],
  );

  useEffect(() => {
    void loadIceServers();
    let dead = false;
    let timer: number | null = null;
    async function poll() {
      try {
        const response = await fetch(`/api/party/${roomId}?since=${sinceRef.current}`, { cache: "no-store" });
        if (response.status === 410) {
          if (!dead) setEnded(true);
          return;
        }
        const data = await response.json().catch(() => ({}));
        if (!response.ok) throw new Error(data.error || "The watch party could not be loaded.");
        if (dead) return;
        sinceRef.current = Math.max(sinceRef.current, Number(data.cursor) || 0);
        const next: State = {
          room: data.room,
          members: Array.isArray(data.members) ? data.members : [],
          me: data.me,
        };
        stateRef.current = next;
        setState(next);
        setLoadError("");
        if (Array.isArray(data.signals) && data.signals.length > 0) await handleSignals(data.signals);
        syncPeers(next.members, next.me.userId);
      } catch (error) {
        if (!dead) setLoadError(error instanceof Error ? error.message : "Connection lost. Trying again…");
      } finally {
        if (!dead) timer = window.setTimeout(() => void poll(), POLL_MS);
      }
    }
    void poll();
    return () => {
      dead = true;
      if (timer) window.clearTimeout(timer);
    };
  }, [roomId, handleSignals, syncPeers]);

  useEffect(() => {
    const episode = state?.room.episode;
    if (episode) setEpisodeDraft(String(episode));
  }, [state?.room.episode]);

  /* ------------------------------ voice call ----------------------------- */

  const leaveVoice = useCallback(async () => {
    voiceOnRef.current = false;
    setVoiceOn(false);
    for (const pid of [...peersRef.current.keys()]) closePeer(pid);
    localStreamRef.current?.getTracks().forEach((track) => track.stop());
    localStreamRef.current = null;
    setRemoteStreams({});
    setPeerStates({});
    await fetch(`/api/party/${roomId}/voice`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ inVoice: false, micOn: false }),
      keepalive: true,
    }).catch(() => undefined);
  }, [closePeer, roomId]);

  async function joinVoice() {
    if (voiceBusy) return;
    setVoiceBusy(true);
    setVoiceError("");
    let stream: MediaStream | null = null;
    try {
      if (!navigator.mediaDevices?.getUserMedia) throw new Error("This browser cannot use the microphone.");
      // Load the ICE list (STUN plus any server TURN relay) before peers exist,
      // so the first peer connection never skips a configured relay.
      await loadIceServers();
      stream = await navigator.mediaDevices.getUserMedia({
        audio: { echoCancellation: true, noiseSuppression: true },
        video: false,
      });
      localStreamRef.current = stream;
      for (const track of stream.getAudioTracks()) track.enabled = micOn;
      voiceOnRef.current = true;
      setVoiceOn(true);
      const response = await fetch(`/api/party/${roomId}/voice`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ inVoice: true, micOn }),
      });
      if (!response.ok) {
        const data = await response.json().catch(() => ({}));
        throw new Error(data.error || "Could not join the voice call.");
      }
    } catch (error) {
      stream?.getTracks().forEach((track) => track.stop());
      localStreamRef.current = null;
      voiceOnRef.current = false;
      setVoiceOn(false);
      const message =
        error instanceof DOMException && (error.name === "NotAllowedError" || error.name === "SecurityError")
          ? "Microphone access was blocked. Allow the microphone for this site and try again."
          : error instanceof Error
            ? error.message
            : "Could not join the voice call.";
      setVoiceError(message);
    } finally {
      setVoiceBusy(false);
    }
  }

  async function toggleMic() {
    const next = !micOn;
    setMicOn(next);
    const stream = localStreamRef.current;
    if (stream) for (const track of stream.getAudioTracks()) track.enabled = next;
    if (voiceOnRef.current) {
      await fetch(`/api/party/${roomId}/voice`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ inVoice: true, micOn: next }),
      }).catch(() => undefined);
    }
  }

  useEffect(() => {
    const onPageHide = () => {
      try {
        navigator.sendBeacon?.(
          `/api/party/${roomId}/voice`,
          new Blob([JSON.stringify({ leave: true })], { type: "application/json" }),
        );
      } catch {
        /* page is closing */
      }
    };
    window.addEventListener("pagehide", onPageHide);
    return () => {
      window.removeEventListener("pagehide", onPageHide);
      for (const pid of [...peersRef.current.keys()]) closePeer(pid);
      localStreamRef.current?.getTracks().forEach((track) => track.stop());
      localStreamRef.current = null;
      void fetch(`/api/party/${roomId}/voice`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ leave: true }),
        keepalive: true,
      }).catch(() => undefined);
    };
  }, [closePeer, roomId]);

  /* ------------------------------- playback ------------------------------ */

  useEffect(() => {
    let dead = false;
    setSource(null);
    setSourceError("");
    setVideoError("");
    setSourceLoading(true);
    setNeedTap(false);
    fetch(`/api/party/${roomId}/source`, { cache: "no-store" })
      .then(async (response) => {
        const data = await response.json().catch(() => ({}));
        if (!response.ok || !data.ok) throw new Error(data.error || "No playable stream for this episode.");
        return data as Source;
      })
      .then((data) => {
        if (dead) return;
        setSource(data);
        setSourceLoading(false);
      })
      .catch((error) => {
        if (dead) return;
        setSourceError(error instanceof Error ? error.message : "No playable stream for this episode.");
        setSourceLoading(false);
      });
    return () => {
      dead = true;
    };
  }, [roomId, state?.room.episode, state?.room.audio]);

  useEffect(() => {
    const video = videoRef.current;
    if (!video || !source) return;
    let hls: Hls | null = null;
    hostResumedRef.current = false;
    setVideoError("");
    const rawUrl = source.kind === "hls" ? source.hlsUrl || "" : source.url || "";
    if (!rawUrl) {
      setVideoError("This episode has no playable stream.");
      return;
    }
    const isHls = source.kind === "hls" || /\.m3u8(?:$|[?#])/i.test(rawUrl);
    // ACDN's protected master playlist comes with the source response, already rewritten to
    // this proxy. Play it from a blob so the protected master URL is not fetched twice.
    let masterBlobUrl = "";
    if (!isHls) {
      video.src = rawUrl;
      video.load();
    } else {
      const playlistUrl =
        source.kind === "hls"
          ? `/api/stream/hls?url=${encodeURIComponent(rawUrl)}&ref=${encodeURIComponent(source.ref || "playapi")}&pl=1`
          : rawUrl;
      let loadUrl = playlistUrl;
      if (Hls.isSupported() && source.kind === "hls" && typeof source.masterPlaylist === "string" && source.masterPlaylist.includes("#EXTM3U")) {
        // Blob playlists have no usable base URL, so proxy paths must be absolute.
        const origin = window.location.origin;
        const master = source.masterPlaylist
          .replace(/URI="(\/api\/stream\/hls\?[^"]+)"/g, (_m, path) => `URI="${origin}${path}"`)
          .replace(/^(\/api\/stream\/hls\?[^\r\n]+)$/gm, (_m, path) => `${origin}${path}`);
        masterBlobUrl = URL.createObjectURL(new Blob([master], { type: "application/vnd.apple.mpegurl" }));
        loadUrl = masterBlobUrl;
      }
      if (Hls.isSupported()) {
        hls = new Hls({
          enableWorker: true,
          maxBufferLength: 30,
          maxMaxBufferLength: 90,
          manifestLoadingTimeOut: 20000,
          fragLoadingTimeOut: 35000,
        });
        hlsRef.current = hls;
        // Streams with separate audio renditions (for example ACDN) list every language;
        // pick the one for the room's audio (SUB = Japanese, DUB = English).
        const pickAudioTrack = () => {
          const want = source.audioTrack;
          if (!want || !hls) return;
          const list = hls.audioTracks || [];
          if (!list.length) return;
          const index = list.findIndex((track) => {
            const lang = String(track?.lang || "").toLowerCase();
            const name = String(track?.name || "").toLowerCase();
            if (want === "eng") return lang.startsWith("en") || /english|dub/.test(name);
            return lang.startsWith("ja") || /japan/.test(name);
          });
          if (index >= 0 && hls.audioTrack !== index) hls.audioTrack = index;
        };
        hls.on(Hls.Events.MANIFEST_PARSED, pickAudioTrack);
        hls.on(Hls.Events.AUDIO_TRACKS_UPDATED, pickAudioTrack);
        hls.attachMedia(video);
        hls.on(Hls.Events.MEDIA_ATTACHED, () => hls?.loadSource(loadUrl));
        hls.on(Hls.Events.ERROR, (_event, data) => {
          if (data?.fatal) setVideoError("The stream stopped loading. Try another episode or reload the room.");
        });
      } else if (video.canPlayType("application/vnd.apple.mpegurl")) {
        video.src = playlistUrl;
        video.load();
      } else {
        setVideoError("This browser cannot play HLS video.");
      }
    }
    return () => {
      if (masterBlobUrl) URL.revokeObjectURL(masterBlobUrl);
      if (hls) hls.destroy();
      if (hlsRef.current === hls) hlsRef.current = null;
      try {
        video.pause();
        video.removeAttribute("src");
        video.load();
      } catch {
        /* element already gone */
      }
    };
  }, [source]);

  useEffect(() => {
    let dead = false;
    const urls: string[] = [];
    setTracks([]);
    if (!source || source.kind !== "hls" || !source.subtitles?.length) return;
    (async () => {
      const loaded: { url: string; label: string }[] = [];
      for (const subtitle of source.subtitles!.slice(0, 4)) {
        if (!subtitle?.file) continue;
        try {
          const response = await fetch(
            `/api/stream/hls?url=${encodeURIComponent(subtitle.file)}&ref=${encodeURIComponent(source.ref || "playapi")}&raw=1`,
          );
          if (!response.ok) continue;
          const text = await response.text();
          if (!text.includes("WEBVTT")) continue;
          const url = URL.createObjectURL(new Blob([text], { type: "text/vtt" }));
          urls.push(url);
          loaded.push({ url, label: subtitle.label || `Subtitle ${loaded.length + 1}` });
        } catch {
          /* skip a broken subtitle */
        }
      }
      if (dead) urls.forEach((url) => URL.revokeObjectURL(url));
      else setTracks(loaded);
    })();
    return () => {
      dead = true;
      urls.forEach((url) => URL.revokeObjectURL(url));
    };
  }, [source]);

  const applyGuestSync = useCallback((room: Room | null | undefined) => {
    const video = videoRef.current;
    if (!room || !video || room.host) return;
    const updated = Date.parse(room.updatedAt);
    const elapsed = Number.isFinite(updated) ? Math.max(0, (Date.now() - updated) / 1000) : 0;
    const target = Math.max(0, Number(room.position) + (room.playing ? elapsed : 0));
    if (Number.isFinite(video.duration) && video.duration > 0 && target > video.duration + 3) return;
    if (Math.abs(video.currentTime - target) > 1.15) {
      try {
        video.currentTime = target;
      } catch {
        /* stream not ready yet */
      }
    }
    if (room.playing) {
      if (video.paused && video.readyState >= 2) {
        void video
          .play()
          .then(() => setNeedTap(false))
          .catch(() => setNeedTap(true));
      }
    } else if (!video.paused) {
      video.pause();
    }
  }, []);

  useEffect(() => {
    applyGuestSync(state?.room);
  }, [state, applyGuestSync]);

  const publish = useCallback(
    async (force: boolean) => {
      const current = stateRef.current;
      const video = videoRef.current;
      if (!current || !video || !current.room.host) return;
      const now = Date.now();
      if (!force && now - lastPublishedRef.current < 3000) return;
      lastPublishedRef.current = now;
      await fetch(`/api/party/${roomId}`, {
        method: "PATCH",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ position: video.currentTime || 0, playing: !video.paused && !video.ended }),
        keepalive: true,
      }).catch(() => undefined);
    },
    [roomId],
  );

  async function syncNowForGuests() {
    await publish(true);
    setNotice("Everyone was moved to your current time.");
  }

  async function copyInvite() {
    try {
      await navigator.clipboard.writeText(window.location.href);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      setNotice("Clipboard access is blocked. Copy the address bar link to invite people.");
    }
  }

  async function endParty() {
    const response = await fetch(`/api/party/${roomId}`, {
      method: "PATCH",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ active: false }),
    }).catch(() => null);
    if (response && response.ok) {
      router.push("/party");
      return;
    }
    const data = await response?.json().catch(() => ({}));
    setNotice(data?.error || "The party could not be ended.");
  }

  async function leaveRoom() {
    await leaveVoice();
    await fetch(`/api/party/${roomId}/voice`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ leave: true }),
    }).catch(() => undefined);
    router.push("/party");
  }

  async function switchEpisode() {
    const episode = Number(episodeDraft);
    if (!Number.isInteger(episode) || episode < 1 || episode > 5000) {
      setNotice("Enter an episode number between 1 and 5000.");
      return;
    }
    setSwitching(true);
    setNotice("");
    try {
      const response = await fetch(`/api/party/${roomId}`, {
        method: "PATCH",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ episode }),
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(data.error || "Could not switch the episode.");
      hostResumedRef.current = false;
      setNotice(`Episode ${episode} starts now for everyone.`);
    } catch (error) {
      setNotice(error instanceof Error ? error.message : "Could not switch the episode.");
    } finally {
      setSwitching(false);
    }
  }

  const room = state?.room ?? null;
  const members = state?.members ?? [];
  const remoteEntries = useMemo(() => Object.entries(remoteStreams), [remoteStreams]);

  if (ended) {
    return (
      <div className="mx-auto max-w-xl pb-16 pt-10 text-center" data-testid="party-ended">
        <div className="panel p-8">
          <p className="eyebrow">Watch party</p>
          <h1 className="mt-2 text-2xl font-semibold">This watch party has ended.</h1>
          <p className="mt-2 text-[0.8rem] leading-relaxed text-[#8b8b9e]">
            Start a new room and share the fresh invite link with your friends.
          </p>
          <Link href="/party" className="btn btn-primary btn-sm mt-5 inline-flex">
            <Users size={13} /> Watch Party home
          </Link>
        </div>
      </div>
    );
  }

  if (!room) {
    return (
      <div className="mx-auto max-w-xl pb-16 pt-10 text-center" data-testid="party-loading">
        <div className="panel p-8">
          {loadError ? (
            <>
              <p className="text-[0.84rem] text-rose-200" role="alert">{loadError}</p>
              <button type="button" className="btn btn-sm mt-4" onClick={() => window.location.reload()}>
                Try again
              </button>
            </>
          ) : (
            <>
              <Loader2 size={20} className="mx-auto animate-spin text-cyan-300" />
              <p className="mt-3 text-[0.8rem] text-[#9a9ab0]">Opening the watch party…</p>
            </>
          )}
          <p className="mt-4">
            <Link href="/party" className="text-[0.72rem] text-[#8b8b9e] underline">Watch Party home</Link>
          </p>
        </div>
      </div>
    );
  }

  return (
    <div className="pb-14">
      {remoteEntries.map(([peerId, stream]) => (
        <audio
          key={peerId}
          data-testid={`party-audio-${peerId}`}
          autoPlay
          ref={(element) => {
            if (element && element.srcObject !== stream) {
              element.srcObject = stream;
              void element.play().catch(() => undefined);
            }
          }}
        />
      ))}

      <div className="flex flex-wrap items-center justify-between gap-3">
        <Link href="/party" className="inline-flex items-center gap-1.5 text-[0.72rem] text-[#a6a6b8] hover:text-white">
          <ArrowLeft size={13} /> Watch Party
        </Link>
        <span className="chip"><PhoneCall size={11} /> Synced playback + voice call</span>
      </div>

      <div className="mt-3 flex flex-wrap items-start justify-between gap-3">
        <div className="flex min-w-0 items-center gap-3">
          {room.cover ? (
            <img src={room.cover} alt="" className="h-16 w-12 shrink-0 rounded-lg border border-white/10 object-cover" />
          ) : null}
          <div className="min-w-0">
            <p className="eyebrow flex items-center gap-1.5"><Users size={12} /> Watch party</p>
            <h1 className="mt-1 truncate text-2xl font-semibold tracking-tight" data-testid="party-title">{room.title}</h1>
            <p className="mt-0.5 text-[0.72rem] text-[#8b8b9e]" data-testid="party-episode">
              Episode {room.episode} · {room.audio.toUpperCase()} · {room.host ? "You are the host" : "Host controls playback"}
            </p>
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button type="button" className="btn btn-sm" onClick={() => void copyInvite()} data-testid="party-copy">
            {copied ? <Check size={12} /> : <Copy size={12} />}{copied ? "Invite copied" : "Copy invite link"}
          </button>
          {room.host ? (
            <button type="button" className="btn btn-sm" onClick={() => void endParty()} data-testid="party-end">
              <LogOut size={12} /> End party
            </button>
          ) : (
            <button type="button" className="btn btn-sm" onClick={() => void leaveRoom()} data-testid="party-leave">
              <LogOut size={12} /> Leave room
            </button>
          )}
        </div>
      </div>

      {loadError ? (
        <p className="mt-2 text-[0.7rem] text-amber-200" role="status">{loadError}</p>
      ) : null}

      <div className="mt-4 grid gap-4 xl:grid-cols-[minmax(0,1fr)_320px]">
        <div className="min-w-0">
          <div
            className="relative overflow-hidden rounded-2xl border border-white/10 bg-black"
            style={{ aspectRatio: "16 / 9" }}
          >
            <video
              ref={videoRef}
              data-testid="party-video"
              className="h-full w-full bg-black"
              controls
              playsInline
              preload="metadata"
              onLoadedMetadata={() => {
                const video = videoRef.current;
                const current = stateRef.current?.room;
                if (!video || !current) return;
                if (!current.host) {
                  applyGuestSync(current);
                  return;
                }
                if (hostResumedRef.current) return;
                hostResumedRef.current = true;
                const updated = Date.parse(current.updatedAt);
                const elapsed = Number.isFinite(updated) ? Math.max(0, (Date.now() - updated) / 1000) : 0;
                const target = Math.max(0, current.position + (current.playing ? elapsed : 0));
                if (target > 0.5 && (!Number.isFinite(video.duration) || target < video.duration - 2)) {
                  try {
                    video.currentTime = target;
                  } catch {
                    /* not seekable yet */
                  }
                  if (current.playing) void video.play().catch(() => undefined);
                }
              }}
              onCanPlay={() => {
                if (stateRef.current?.room.host) return;
                applyGuestSync(stateRef.current?.room);
              }}
              onPlay={() => {
                if (stateRef.current?.room.host) void publish(true);
              }}
              onPause={() => {
                if (stateRef.current?.room.host) void publish(true);
              }}
              onSeeked={() => {
                if (stateRef.current?.room.host) void publish(true);
              }}
              onTimeUpdate={() => {
                if (stateRef.current?.room.host) void publish(false);
              }}
              onError={() => {
                if (source) setVideoError("The stream could not be loaded in this browser. Try another episode or reload the room.");
              }}
            >
              {tracks.map((track, index) => (
                <track
                  key={track.url}
                  kind="subtitles"
                  label={track.label}
                  src={track.url}
                  srcLang={index === 0 ? "en" : undefined}
                  default={index === 0}
                />
              ))}
            </video>

            {sourceLoading ? (
              <div className="absolute inset-0 grid place-items-center bg-black/75 p-4 text-center" data-testid="party-source-loading">
                <div>
                  <Loader2 size={22} className="mx-auto animate-spin text-cyan-300" />
                  <p className="mt-2 text-[0.78rem] text-[#c9c9d8]">Finding the stream for episode {room.episode}…</p>
                </div>
              </div>
            ) : null}

            {!sourceLoading && (sourceError || videoError) ? (
              <div className="absolute inset-0 grid place-items-center bg-black/85 p-4 text-center" data-testid="party-source-error">
                <div>
                  <p className="text-[0.82rem] text-[#f5d0d0]" role="alert">{sourceError || videoError}</p>
                  <p className="mt-2 text-[0.68rem] text-[#9a9ab0]">
                    {room.host ? "Pick another episode on the right." : "The host can switch the episode."}
                  </p>
                </div>
              </div>
            ) : null}

            {needTap && !sourceLoading && !sourceError && !videoError ? (
              <button
                type="button"
                className="absolute inset-0 grid place-items-center bg-black/60"
                data-testid="party-tap"
                onClick={() => {
                  const video = videoRef.current;
                  if (video) {
                    void video
                      .play()
                      .then(() => setNeedTap(false))
                      .catch(() => setNeedTap(true));
                  }
                }}
              >
                <span className="btn btn-primary"><Play size={14} /> Tap to watch in sync</span>
              </button>
            ) : null}
          </div>

          <div className="mt-2 flex flex-wrap items-center gap-2">
            {room.host ? (
              <>
                <span className="chip chip-accent"><Crown size={11} /> Host</span>
                <span className="text-[0.68rem] text-[#8b8b9e]">
                  Your Play, Pause and seek go to everyone in the room.
                </span>
                <button
                  type="button"
                  className="btn btn-sm ml-auto"
                  onClick={() => void syncNowForGuests()}
                  data-testid="party-resync"
                >
                  Sync everyone to me
                </button>
              </>
            ) : (
              <>
                <span className="chip">Following the host</span>
                <span className="text-[0.68rem] text-[#8b8b9e]">
                  Playback follows the host. Use the player controls for volume and fullscreen.
                </span>
                <button
                  type="button"
                  className="btn btn-sm ml-auto"
                  onClick={() => {
                    applyGuestSync(stateRef.current?.room);
                    setNotice("Moved to the host's time.");
                  }}
                  data-testid="party-follow-now"
                >
                  Sync now
                </button>
              </>
            )}
          </div>

          {notice ? (
            <p className="mt-2 text-[0.7rem] leading-relaxed text-cyan-200/90" role="status" data-testid="party-notice">
              {notice}
            </p>
          ) : null}
        </div>

        <aside className="space-y-4">
          <section className="panel p-4">
            <div className="flex items-center justify-between">
              <p className="eyebrow">In the room</p>
              <span className="text-[0.64rem] text-[#77788c]" data-testid="party-members-count">
                {members.length}/{12}
              </span>
            </div>
            <ul className="mt-3 space-y-1.5" data-testid="party-members">
              {members.map((member) => {
                const connection = member.isSelf ? "self" : peerStates[member.userId] || "none";
                const stateLabel = !member.inVoice
                  ? "not in the call"
                  : member.isSelf
                    ? micOn
                      ? "in the call · mic on"
                      : "in the call · mic muted"
                    : connection === "connected"
                      ? "voice connected"
                      : "voice connecting…";
                return (
                  <li
                    key={member.userId}
                    data-testid={`party-member-${member.isSelf ? "self" : member.handle}`}
                    data-user={member.userId}
                    data-self={member.isSelf ? "1" : "0"}
                    data-voice={member.inVoice ? "on" : "off"}
                    data-mic={member.micOn ? "on" : "off"}
                    data-connection={connection}
                    className="flex items-center gap-2 rounded-lg border border-white/[0.05] bg-white/[0.02] px-2 py-1.5"
                  >
                    <span className="grid h-7 w-7 shrink-0 place-items-center overflow-hidden rounded-full bg-[#191a28] text-[0.6rem] font-semibold text-[#c9c9d8]">
                      {member.avatarUrl ? (
                        <img src={member.avatarUrl} alt="" className="h-full w-full object-cover" />
                      ) : (
                        initials(member.displayName || member.handle)
                      )}
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-[0.72rem]">
                        {member.displayName}
                        {member.isSelf ? " (you)" : ""}
                        {member.isHost ? <Crown size={10} className="ml-1 inline text-amber-300" /> : null}
                      </span>
                      <span className="block truncate text-[0.58rem] text-[#77788c]">{stateLabel}</span>
                    </span>
                    {member.inVoice ? (
                      member.micOn ? (
                        <Mic size={12} className="shrink-0 text-emerald-300" />
                      ) : (
                        <MicOff size={12} className="shrink-0 text-[#8b8b9e]" />
                      )
                    ) : null}
                  </li>
                );
              })}
            </ul>
          </section>

          <section className="panel p-4">
            <p className="eyebrow">Voice call</p>
            <p className="mt-1.5 text-[0.68rem] leading-relaxed text-[#8b8b9e]">
              Browser-to-browser audio (WebRTC). The microphone starts only when you join the call. Allow microphone access when the browser asks.
            </p>
            <div className="mt-3 flex flex-wrap gap-2">
              {!voiceOn ? (
                <button
                  type="button"
                  className="btn btn-primary btn-sm"
                  onClick={() => void joinVoice()}
                  disabled={voiceBusy}
                  data-testid="party-join-voice"
                >
                  {voiceBusy ? <Loader2 size={12} className="animate-spin" /> : <PhoneCall size={12} />}
                  {voiceBusy ? "Connecting…" : "Join voice call"}
                </button>
              ) : (
                <>
                  <button
                    type="button"
                    className="btn btn-sm"
                    onClick={() => void toggleMic()}
                    data-testid="party-mic"
                    aria-pressed={micOn}
                  >
                    {micOn ? <Mic size={12} /> : <MicOff size={12} />}
                    {micOn ? "Mute mic" : "Unmute mic"}
                  </button>
                  <button
                    type="button"
                    className="btn btn-sm"
                    onClick={() => void leaveVoice()}
                    data-testid="party-leave-voice"
                  >
                    <PhoneOff size={12} /> Leave call
                  </button>
                </>
              )}
            </div>
            {voiceOn ? (
              <p className="mt-2 text-[0.64rem] text-emerald-200/90" data-testid="party-voice-status">
                You are in the voice call{micOn ? " · mic on" : " · mic muted"}.
              </p>
            ) : null}
            {voiceError ? (
              <p className="mt-2 text-[0.68rem] leading-relaxed text-rose-200" role="alert" data-testid="party-voice-error">
                {voiceError}
              </p>
            ) : null}
          </section>

          {room.host ? (
            <section className="panel p-4">
              <p className="eyebrow">Episode</p>
              <p className="mt-1 text-[0.72rem] text-[#c2c2d1]">
                Now playing EP {room.episode} · {room.audio.toUpperCase()}
              </p>
              <div className="mt-2 flex items-center gap-2">
                <label className="text-[0.66rem] text-[#8b8b9e]" htmlFor="party-episode-input">Switch to EP</label>
                <input
                  id="party-episode-input"
                  type="number"
                  min={1}
                  max={5000}
                  value={episodeDraft}
                  onChange={(event) => setEpisodeDraft(event.target.value)}
                  className="input !w-20 !py-1 !text-[0.72rem]"
                  data-testid="party-episode-input"
                />
                <button
                  type="button"
                  className="btn btn-sm"
                  onClick={() => void switchEpisode()}
                  disabled={switching || !episodeDraft}
                  data-testid="party-switch-episode"
                >
                  {switching ? <Loader2 size={12} className="animate-spin" /> : null}Switch
                </button>
              </div>
              <p className="mt-1.5 text-[0.6rem] leading-relaxed text-[#64657a]">
                The new episode restarts at 00:00 for everyone. The room closes when you end it or after 12 hours.
              </p>
            </section>
          ) : null}

          <p className="text-[0.6rem] leading-relaxed text-[#64657a]">
            Synced playback needs a direct stream. Catalogue titles play the built-in HD stream; Miraveil original episodes play their uploaded source. Pages inside a third-party provider frame cannot be controlled from here.
          </p>
        </aside>
      </div>
    </div>
  );
}
