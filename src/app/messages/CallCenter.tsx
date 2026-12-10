"use client";

import { useEffect, useRef, useState } from "react";
import {
  Mic,
  MicOff,
  Phone,
  PhoneOff,
  SwitchCamera,
  Video,
  VideoOff,
  Volume2,
  VolumeX,
  X,
} from "lucide-react";
import { apiJson, Avatar } from "@/app/community/format";
import type { CallKind, CallParty, CallSignal, CallView } from "@/lib/calls";

type CallThread = {
  id: string;
  kind: string;
  members: CallParty[];
  blocked?: boolean;
};

type Role = "caller" | "callee";
type Phase = "ringing" | "connecting" | "connected" | "ended" | "declined" | "missed" | "failed";

type CallSession = {
  call: CallView;
  role: Role;
  other: CallParty;
  phase: Phase;
  connectedAt: number | null;
  duration: number;
  endReason: string;
  error: string;
  connectionState: string;
  localStream: MediaStream | null;
  remoteStream: MediaStream | null;
  muted: boolean;
  cameraOff: boolean;
  speakerOn: boolean;
  audioLevel: number;
  audioEnergy: number;
  audioBytes: number;
  videoFrames: number;
  videoInputs: number;
};

const NETWORK_MESSAGE = "This network blocks direct calls. A relay is needed.";
const RING_TIMEOUT = 30_000;

function iceServers(): RTCIceServer[] {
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

function otherParty(call: CallView, role: Role): CallParty {
  return role === "caller" ? call.callee : call.caller;
}

function newSession(call: CallView, role: Role): CallSession {
  return {
    call,
    role,
    other: otherParty(call, role),
    phase: role === "caller" ? "ringing" : "connecting",
    connectedAt: null,
    duration: 0,
    endReason: "",
    error: "",
    connectionState: "new",
    localStream: null,
    remoteStream: null,
    muted: false,
    cameraOff: false,
    speakerOn: true,
    audioLevel: 0,
    audioEnergy: 0,
    audioBytes: 0,
    videoFrames: 0,
    videoInputs: 0,
  };
}

function mapPhase(status: string): Phase {
  if (status === "declined") return "declined";
  if (status === "missed") return "missed";
  if (status === "failed") return "failed";
  if (status === "ended") return "ended";
  return "ended";
}

function terminalReason(call: CallView): { reason: string; error: string } {
  if (call.status === "missed") return { reason: "No answer", error: "" };
  if (call.status === "declined") return { reason: "Call declined", error: "" };
  if (call.status === "failed") {
    return {
      reason: "Call failed",
      error: call.endReason === "failed" || call.endReason === "network" ? NETWORK_MESSAGE : "The call could not connect.",
    };
  }
  if (call.endReason === "cancelled") return { reason: "Call cancelled", error: "" };
  if (call.endReason === "permission") {
    return { reason: "Call failed", error: "Microphone or camera permission was refused." };
  }
  return { reason: "Call ended", error: "" };
}

function formatDuration(seconds: number): string {
  const total = Math.max(0, Math.floor(seconds));
  return `${Math.floor(total / 60)}:${String(total % 60).padStart(2, "0")}`;
}

export function useCallController({
  viewerId,
  detail,
  onOpenThread,
  onChanged,
}: {
  viewerId: string;
  detail: CallThread | null;
  onOpenThread: (threadId: string) => void;
  onChanged: () => void;
}) {
  const [session, setSession] = useState<CallSession | null>(null);
  const [incoming, setIncoming] = useState<CallView | null>(null);
  const [support, setSupport] = useState({ voice: false, video: false });
  const [starting, setStarting] = useState(false);
  const [error, setError] = useState("");
  const sessionRef = useRef<CallSession | null>(null);
  const incomingRef = useRef<CallView | null>(null);
  const mountedRef = useRef(true);
  const pcRef = useRef<RTCPeerConnection | null>(null);
  const localStreamRef = useRef<MediaStream | null>(null);
  const remoteStreamRef = useRef<MediaStream | null>(null);
  const cursorRef = useRef(0);
  const pollBusyRef = useRef(false);
  const queuedCandidatesRef = useRef<RTCIceCandidateInit[]>([]);
  const pendingOfferRef = useRef<string | null>(null);
  const offerCreatedRef = useRef(false);
  const answerCreatedRef = useRef(false);
  const setupStartedRef = useRef(false);
  const finishingRef = useRef(false);
  const disconnectTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const connectTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const statsTimerRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const ringTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const changedRef = useRef(onChanged);
  const openThreadRef = useRef(onOpenThread);
  const viewerIdRef = useRef(viewerId);

  useEffect(() => {
    changedRef.current = onChanged;
    openThreadRef.current = onOpenThread;
    viewerIdRef.current = viewerId;
  }, [onChanged, onOpenThread, viewerId]);

  function updateSession(updater: (current: CallSession) => CallSession | null) {
    setSession((current) => {
      if (!current) return current;
      const next = updater(current);
      sessionRef.current = next;
      return next;
    });
  }

  function setIncomingSafe(call: CallView | null) {
    incomingRef.current = call;
    setIncoming(call);
  }

  function clearTimers() {
    if (statsTimerRef.current) clearInterval(statsTimerRef.current);
    if (ringTimerRef.current) clearTimeout(ringTimerRef.current);
    if (disconnectTimerRef.current) clearTimeout(disconnectTimerRef.current);
    if (connectTimerRef.current) clearTimeout(connectTimerRef.current);
    statsTimerRef.current = null;
    ringTimerRef.current = null;
    disconnectTimerRef.current = null;
    connectTimerRef.current = null;
  }

  function stopPeer() {
    clearTimers();
    if (pcRef.current) {
      pcRef.current.onicecandidate = null;
      pcRef.current.ontrack = null;
      pcRef.current.onconnectionstatechange = null;
      pcRef.current.oniceconnectionstatechange = null;
      try {
        pcRef.current.close();
      } catch {
        /* already closed */
      }
    }
    pcRef.current = null;
    localStreamRef.current?.getTracks().forEach((track) => track.stop());
    localStreamRef.current = null;
    remoteStreamRef.current = null;
    queuedCandidatesRef.current = [];
    pendingOfferRef.current = null;
    offerCreatedRef.current = false;
    answerCreatedRef.current = false;
    setupStartedRef.current = false;
  }

  function hangupOnExit() {
    const current = sessionRef.current;
    if (!current || finishingRef.current) return;
    finishingRef.current = true;
    stopPeer();
    void fetch(`/api/calls/${current.call.id}/end`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ reason: "hangup" }),
      keepalive: true,
    }).catch(() => undefined);
  }

  useEffect(() => {
    mountedRef.current = true;
    const onPageHide = () => hangupOnExit();
    window.addEventListener("pagehide", onPageHide);
    return () => {
      mountedRef.current = false;
      window.removeEventListener("pagehide", onPageHide);
      hangupOnExit();
      stopPeer();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (typeof window === "undefined") return;
    if (typeof RTCPeerConnection === "undefined" || !navigator.mediaDevices?.getUserMedia) {
      setSupport({ voice: false, video: false });
      return;
    }
    let live = true;
    navigator.mediaDevices
      .enumerateDevices()
      .then((devices) => {
        if (!live) return;
        const hasAudio = devices.some((device) => device.kind === "audioinput");
        const hasVideo = devices.some((device) => device.kind === "videoinput");
        // Some browsers hide device kinds until permission. If they return an
        // empty list, leave the buttons available and let the permission prompt decide.
        setSupport({
          voice: hasAudio || devices.length === 0,
          video: (hasVideo && hasAudio) || devices.length === 0,
        });
      })
      .catch(() => {
        if (live) setSupport({ voice: true, video: true });
      });
    return () => {
      live = false;
    };
  }, []);

  // Poll for an incoming call even when no conversation is open in the detail pane.
  useEffect(() => {
    let live = true;
    async function pollIncoming() {
      if (document.hidden || sessionRef.current) return;
      try {
        const data = await apiJson<{ calls: CallView[] }>("/api/calls/incoming");
        if (!live || sessionRef.current) return;
        const next = data.calls[0] ?? null;
        if (!next && incomingRef.current) changedRef.current();
        setIncomingSafe(next);
      } catch {
        /* the next poll will retry */
      }
    }
    void pollIncoming();
    const timer = setInterval(() => void pollIncoming(), 1500);
    return () => {
      live = false;
      clearInterval(timer);
    };
  }, []);

  useEffect(() => {
    if (!session || session.role !== "caller" || session.phase !== "ringing") return;
    ringTimerRef.current = setTimeout(() => void end("missed"), RING_TIMEOUT);
    return () => {
      if (ringTimerRef.current) clearTimeout(ringTimerRef.current);
      ringTimerRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [session?.call.id, session?.role, session?.phase]);

  useEffect(() => {
    if (!session?.connectedAt) return;
    const timer = setInterval(() => {
      updateSession((current) => {
        if (!current.connectedAt || current.phase !== "connected") return current;
        return { ...current, duration: Math.floor((Date.now() - current.connectedAt) / 1000) };
      });
    }, 1000);
    return () => clearInterval(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [session?.connectedAt]);

  // One poll per second while a call exists. Signals are ordered by the database cursor.
  useEffect(() => {
    const callId = session?.call.id;
    if (!callId) return;
    let live = true;
    async function tick() {
      // A call must keep polling in a background tab; the peer connection stays live.
      if (!live || pollBusyRef.current) return;
      pollBusyRef.current = true;
      try {
        const data = await apiJson<{ call: CallView; signals: CallSignal[]; cursor: number }>(
          `/api/calls/${callId}/signals?since=${cursorRef.current}`,
        );
        if (!live || !sessionRef.current || sessionRef.current.call.id !== callId) return;
        cursorRef.current = Math.max(cursorRef.current, data.cursor);
        updateServerCall(data.call);
        for (const signal of data.signals) {
          if (signal.fromUserId === viewerIdRef.current) continue;
          await handleSignal(signal);
        }
      } catch {
        /* polling is retried; a failed connection is handled by the peer timers */
      } finally {
        pollBusyRef.current = false;
      }
    }
    void tick();
    const timer = setInterval(() => void tick(), 1000);
    return () => {
      live = false;
      clearInterval(timer);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [session?.call.id]);

  async function start(kind: CallKind) {
    if (!canStart(kind) || starting) return;
    setStarting(true);
    setError("");
    try {
      const data = await apiJson<{ call: CallView }>("/api/calls", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ threadId: detail?.id, kind }),
      });
      if (!mountedRef.current) {
        void fetch(`/api/calls/${data.call.id}/end`, {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ reason: "cancelled" }),
          keepalive: true,
        }).catch(() => undefined);
        return;
      }
      finishingRef.current = false;
      cursorRef.current = 0;
      const next = newSession(data.call, "caller");
      sessionRef.current = next;
      setSession(next);
      setIncomingSafe(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not start the call.");
    } finally {
      setStarting(false);
    }
  }

  async function accept() {
    const call = incomingRef.current;
    if (!call || sessionRef.current) return;
    setError("");
    try {
      const data = await apiJson<{ call: CallView }>(`/api/calls/${call.id}/accept`, { method: "POST" });
      if (data.call.status !== "active") {
        setError("That call has already ended.");
        setIncomingSafe(null);
        changedRef.current();
        return;
      }
      if (!mountedRef.current) {
        void fetch(`/api/calls/${call.id}/end`, {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ reason: "hangup" }),
          keepalive: true,
        }).catch(() => undefined);
        return;
      }
      setIncomingSafe(null);
      finishingRef.current = false;
      cursorRef.current = 0;
      const next = newSession(data.call, "callee");
      sessionRef.current = next;
      setSession(next);
      openThreadRef.current(call.threadId);
      changedRef.current();
      void setupPeer(data.call, "callee");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not answer the call.");
      setIncomingSafe(null);
      changedRef.current();
    }
  }

  async function decline() {
    const call = incomingRef.current;
    if (!call) return;
    setIncomingSafe(null);
    try {
      await apiJson(`/api/calls/${call.id}/end`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ reason: "declined" }),
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not decline the call.");
    } finally {
      changedRef.current();
    }
  }

  async function sendSignal(type: "offer" | "answer" | "candidate", payload: string) {
    const current = sessionRef.current;
    if (!current) return;
    await apiJson(`/api/calls/${current.call.id}/signals`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        type,
        payload,
        toUserId: current.other.id,
      }),
    });
  }

  async function setupPeer(call: CallView, role: Role) {
    if (setupStartedRef.current || finishingRef.current) return;
    setupStartedRef.current = true;
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: true,
        video: call.kind === "video",
      });
      if (
        !mountedRef.current ||
        finishingRef.current ||
        !sessionRef.current ||
        sessionRef.current.call.id !== call.id ||
        sessionRef.current.phase === "ended" ||
        sessionRef.current.phase === "failed"
      ) {
        stream.getTracks().forEach((track) => track.stop());
        return;
      }
      localStreamRef.current = stream;
      const pc = new RTCPeerConnection({ iceServers: iceServers() });
      pcRef.current = pc;
      const remote = new MediaStream();
      remoteStreamRef.current = remote;
      stream.getTracks().forEach((track) => pc.addTrack(track, stream));
      pc.ontrack = (event) => {
        const incomingStream = event.streams[0];
        if (incomingStream) {
          remoteStreamRef.current = incomingStream;
          updateSession((current) => (current ? { ...current, remoteStream: incomingStream } : current));
          return;
        }
        if (!remote.getTracks().some((track) => track.id === event.track.id)) remote.addTrack(event.track);
        updateSession((current) => (current ? { ...current, remoteStream: remote } : current));
      };
      pc.onicecandidate = (event) => {
        if (!event.candidate) return;
        void sendSignal("candidate", JSON.stringify(event.candidate.toJSON())).catch(() => undefined);
      };
      pc.onconnectionstatechange = () => {
        updateSession((current) => (current ? { ...current, connectionState: pc.connectionState } : current));
        if (pc.connectionState === "connected") {
          if (disconnectTimerRef.current) clearTimeout(disconnectTimerRef.current);
          if (connectTimerRef.current) clearTimeout(connectTimerRef.current);
          disconnectTimerRef.current = null;
          connectTimerRef.current = null;
          updateSession((current) => {
            if (!current || current.phase === "ended" || current.phase === "failed") return current;
            return {
              ...current,
              phase: "connected",
              connectedAt: current.connectedAt ?? Date.now(),
              connectionState: "connected",
            };
          });
        } else if (pc.connectionState === "failed") {
          void end("failed", NETWORK_MESSAGE);
        } else if (pc.connectionState === "disconnected") {
          if (disconnectTimerRef.current) clearTimeout(disconnectTimerRef.current);
          disconnectTimerRef.current = setTimeout(() => {
            if (pcRef.current?.connectionState !== "connected") void end("failed", NETWORK_MESSAGE);
          }, 8000);
        }
      };
      pc.oniceconnectionstatechange = () => {
        if (pc.iceConnectionState === "failed") void end("failed", NETWORK_MESSAGE);
        if (pc.iceConnectionState === "connected" || pc.iceConnectionState === "completed") {
          updateSession((current) => (current ? { ...current, connectionState: pc.iceConnectionState } : current));
        }
      };

      updateSession((current) =>
        current
          ? {
              ...current,
              localStream: stream,
              remoteStream: remote,
              phase: "connecting",
              connectionState: pc.connectionState,
              videoInputs: stream.getVideoTracks().length,
            }
          : current,
      );

      if (call.kind === "video") {
        navigator.mediaDevices
          .enumerateDevices()
          .then((devices) => {
            const count = devices.filter((device) => device.kind === "videoinput").length;
            updateSession((current) => (current ? { ...current, videoInputs: count } : current));
          })
          .catch(() => undefined);
      }

      if (connectTimerRef.current) clearTimeout(connectTimerRef.current);
      connectTimerRef.current = setTimeout(() => {
        if (pcRef.current?.connectionState !== "connected") {
          void end("failed", "The call could not connect. A relay may be needed.");
        }
      }, 25_000);

      if (statsTimerRef.current) clearInterval(statsTimerRef.current);
      statsTimerRef.current = setInterval(async () => {
        const peer = pcRef.current;
        if (!peer) return;
        try {
          const stats = await peer.getStats();
          let audioLevel = 0;
          let audioEnergy = 0;
          let audioBytes = 0;
          let videoFrames = 0;
          stats.forEach((report) => {
            const kind = (report as RTCRtpStreamStats & { kind?: string; mediaType?: string }).kind
              ?? (report as RTCRtpStreamStats & { mediaType?: string }).mediaType;
            if (report.type === "inbound-rtp" && kind === "audio") {
              const audio = report as RTCInboundRtpStreamStats;
              audioLevel = Math.max(audioLevel, Number(audio.audioLevel ?? 0));
              audioEnergy = Math.max(audioEnergy, Number(audio.totalAudioEnergy ?? 0));
              audioBytes = Math.max(audioBytes, Number(audio.bytesReceived ?? 0));
            }
            if (report.type === "inbound-rtp" && kind === "video") {
              const video = report as RTCInboundRtpStreamStats & {
                framesDecoded?: number;
                framesReceived?: number;
              };
              videoFrames = Math.max(videoFrames, Number(video.framesDecoded ?? video.framesReceived ?? 0));
            }
          });
          updateSession((current) => {
            if (!current) return current;
            return {
              ...current,
              audioLevel,
              audioEnergy,
              audioBytes,
              videoFrames,
              connectionState: peer.connectionState,
            };
          });
        } catch {
          /* stats can fail while the peer closes */
        }
      }, 1000);

      if (role === "caller") {
        const offer = await pc.createOffer();
        if (
          !mountedRef.current ||
          finishingRef.current ||
          !sessionRef.current ||
          sessionRef.current.call.id !== call.id
        ) {
          stopPeer();
          return;
        }
        await pc.setLocalDescription(offer);
        offerCreatedRef.current = true;
        if (pc.localDescription) await sendSignal("offer", JSON.stringify(pc.localDescription));
      } else if (pendingOfferRef.current && !answerCreatedRef.current) {
        const pending = pendingOfferRef.current;
        pendingOfferRef.current = null;
        await applyOffer(pending);
      }
    } catch (err) {
      setError("Microphone or camera permission was refused.");
      await end("permission", "Microphone or camera permission was refused.");
    }
  }

  async function applyOffer(payload: string) {
    const pc = pcRef.current;
    if (!pc || answerCreatedRef.current) return;
    try {
      await pc.setRemoteDescription(JSON.parse(payload) as RTCSessionDescriptionInit);
      if (finishingRef.current || pcRef.current !== pc) return;
      await flushCandidates();
      const answer = await pc.createAnswer();
      if (finishingRef.current || pcRef.current !== pc) return;
      await pc.setLocalDescription(answer);
      answerCreatedRef.current = true;
      if (pc.localDescription) await sendSignal("answer", JSON.stringify(pc.localDescription));
    } catch {
      void end("failed", "The call could not connect. A relay may be needed.");
    }
  }

  async function flushCandidates() {
    const pc = pcRef.current;
    if (!pc || !pc.remoteDescription) return;
    const queued = queuedCandidatesRef.current;
    queuedCandidatesRef.current = [];
    for (const candidate of queued) {
      try {
        await pc.addIceCandidate(candidate);
      } catch {
        /* one late candidate does not end the call */
      }
    }
  }

  async function handleSignal(signal: CallSignal) {
    if (!signal.payload) return;
    if (signal.type === "offer") {
      if (sessionRef.current?.role !== "callee") return;
      if (!pcRef.current) {
        pendingOfferRef.current = signal.payload;
        return;
      }
      await applyOffer(signal.payload);
      return;
    }
    if (signal.type === "answer") {
      if (sessionRef.current?.role !== "caller") return;
      const pc = pcRef.current;
      if (!pc || pc.remoteDescription) return;
      try {
        await pc.setRemoteDescription(JSON.parse(signal.payload) as RTCSessionDescriptionInit);
        await flushCandidates();
      } catch {
        void end("failed", NETWORK_MESSAGE);
      }
      return;
    }
    if (signal.type === "candidate") {
      let candidate: RTCIceCandidateInit;
      try {
        candidate = JSON.parse(signal.payload) as RTCIceCandidateInit;
      } catch {
        return;
      }
      const pc = pcRef.current;
      if (!pc || !pc.remoteDescription) {
        queuedCandidatesRef.current.push(candidate);
        return;
      }
      try {
        await pc.addIceCandidate(candidate);
      } catch {
        /* ignore an unusable late candidate */
      }
    }
  }

  function updateServerCall(call: CallView) {
    const current = sessionRef.current;
    if (!current || current.call.id !== call.id) return;
    if (call.status === "ended" || call.status === "declined" || call.status === "missed" || call.status === "failed") {
      if (!finishingRef.current) applyRemoteEnd(call);
      return;
    }
    updateSession((state) =>
      state
        ? {
            ...state,
            call,
            other: otherParty(call, state.role),
            duration: call.duration ?? state.duration,
          }
        : state,
    );
    if (call.status === "active" && current.role === "caller" && !setupStartedRef.current && !finishingRef.current) {
      void setupPeer(call, "caller");
    }
  }

  function applyRemoteEnd(call: CallView) {
    if (finishingRef.current) return;
    finishingRef.current = true;
    stopPeer();
    const copy = terminalReason(call);
    updateSession((current) =>
      current
        ? {
            ...current,
            call,
            phase: mapPhase(call.status),
            endReason: copy.reason,
            error: copy.error,
            duration: call.duration ?? current.duration,
            localStream: null,
            remoteStream: null,
          }
        : current,
    );
    changedRef.current();
  }

  async function end(reason: string, customError = "") {
    const current = sessionRef.current;
    if (!current || finishingRef.current) return;
    const wasRinging = current.phase === "ringing";
    finishingRef.current = true;
    stopPeer();
    const failed = reason === "failed" || reason === "network";
    const phase: Phase =
      reason === "missed"
        ? "missed"
        : reason === "declined"
          ? "declined"
          : failed || reason === "permission"
            ? "failed"
            : "ended";
    const endReason =
      reason === "missed"
        ? "No answer"
        : reason === "declined"
          ? "Call declined"
          : reason === "permission"
            ? "Call failed"
            : failed
              ? "Call failed"
              : reason === "hangup" && wasRinging
                ? "Call cancelled"
                : "Call ended";
    updateSession((state) =>
      state
        ? {
            ...state,
            phase,
            endReason,
            error: customError || (failed ? NETWORK_MESSAGE : state.error),
            localStream: null,
            remoteStream: null,
          }
        : state,
    );
    try {
      const data = await apiJson<{ call: CallView }>(`/api/calls/${current.call.id}/end`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ reason }),
      });
      updateSession((state) =>
        state
          ? {
              ...state,
              call: data.call,
              duration: data.call.duration ?? state.duration,
            }
          : state,
      );
    } catch {
      /* the local end state stays; the server will expire the ringing call */
    } finally {
      changedRef.current();
    }
  }

  function close() {
    if (!sessionRef.current) return;
    stopPeer();
    finishingRef.current = false;
    sessionRef.current = null;
    setSession(null);
    setError("");
  }

  async function toggleMute() {
    const current = sessionRef.current;
    if (!current?.localStream) return;
    const nextMuted = !current.muted;
    current.localStream.getAudioTracks().forEach((track) => {
      track.enabled = !nextMuted;
    });
    updateSession((state) => (state ? { ...state, muted: nextMuted } : state));
  }

  async function toggleCamera() {
    const current = sessionRef.current;
    if (!current?.localStream) return;
    const nextOff = !current.cameraOff;
    current.localStream.getVideoTracks().forEach((track) => {
      track.enabled = !nextOff;
    });
    updateSession((state) => (state ? { ...state, cameraOff: nextOff } : state));
  }

  async function toggleSpeaker() {
    updateSession((state) => (state ? { ...state, speakerOn: !state.speakerOn } : state));
  }

  async function switchCamera() {
    const current = sessionRef.current;
    const pc = pcRef.current;
    if (!current?.localStream || !pc || current.call.kind !== "video") return;
    try {
      const devices = await navigator.mediaDevices.enumerateDevices();
      const cameras = devices.filter((device) => device.kind === "videoinput");
      if (cameras.length < 2) return;
      const oldTrack = current.localStream.getVideoTracks()[0];
      const oldIndex = cameras.findIndex((camera) => camera.deviceId === oldTrack?.getSettings().deviceId);
      const nextCamera = cameras[(oldIndex + 1 + cameras.length) % cameras.length];
      const replacement = await navigator.mediaDevices.getUserMedia({
        audio: false,
        video: nextCamera.deviceId ? { deviceId: { exact: nextCamera.deviceId } } : true,
      });
      const newTrack = replacement.getVideoTracks()[0];
      if (!newTrack) return;
      const sender = pc.getSenders().find((item) => item.track?.kind === "video");
      await sender?.replaceTrack(newTrack);
      if (oldTrack) {
        current.localStream.removeTrack(oldTrack);
        oldTrack.stop();
      }
      current.localStream.addTrack(newTrack);
      newTrack.enabled = !current.cameraOff;
      updateSession((state) => (state ? { ...state, localStream: current.localStream } : state));
    } catch {
      setError("Could not switch the camera.");
    }
  }

  const other = detail?.members.find((member) => member.id !== viewerId);
  const canCallBase = Boolean(
    detail &&
      detail.kind === "dm" &&
      detail.members.length === 2 &&
      other &&
      !detail.blocked &&
      !session &&
      !incoming,
  );
  const canStart = (kind: CallKind) =>
    canCallBase && !starting && (kind === "video" ? support.video : support.voice);

  return {
    session,
    incoming,
    error,
    starting,
    canStartVoice: canStart("voice"),
    canStartVideo: canStart("video"),
    start,
    accept,
    decline,
    end,
    close,
    toggleMute,
    toggleCamera,
    toggleSpeaker,
    switchCamera,
    clearError: () => setError(""),
  };
}

export type CallController = ReturnType<typeof useCallController>;

export function CallLayer({ controller }: { controller: CallController }) {
  const { session, incoming, error } = controller;
  const remoteVideoRef = useRef<HTMLVideoElement>(null);
  const localVideoRef = useRef<HTMLVideoElement>(null);
  const remoteAudioRef = useRef<HTMLAudioElement>(null);

  useEffect(() => {
    if (remoteVideoRef.current) remoteVideoRef.current.srcObject = session?.remoteStream ?? null;
  }, [session?.remoteStream, session?.phase, session?.call.kind]);

  useEffect(() => {
    if (localVideoRef.current) localVideoRef.current.srcObject = session?.localStream ?? null;
  }, [session?.localStream, session?.phase, session?.call.kind]);

  useEffect(() => {
    const audio = remoteAudioRef.current;
    if (!audio) return;
    audio.srcObject = session?.remoteStream ?? null;
    audio.muted = !(session?.speakerOn ?? true);
  }, [session?.remoteStream, session?.speakerOn, session?.phase]);

  if (incoming && !session) {
    return (
      <div
        data-testid="incoming-call"
        role="alertdialog"
        aria-label={`Incoming ${incoming.kind} call from ${incoming.caller.displayName}`}
        className="fixed inset-x-3 top-[4.5rem] z-[95] mx-auto max-w-sm rounded-2xl border border-white/15 bg-[#10111b]/95 p-3 shadow-2xl backdrop-blur-xl sm:inset-x-auto sm:right-5 sm:top-24"
      >
        <div className="flex items-center gap-3">
          <span className="relative grid h-11 w-11 shrink-0 place-items-center">
            <span className="absolute inset-0 animate-ping rounded-full bg-[color:var(--t-accent)]/20" />
            <Avatar src={incoming.caller.avatarUrl} name={incoming.caller.displayName} size={44} />
          </span>
          <div className="min-w-0 flex-1">
            <p className="truncate text-[0.82rem] font-medium">{incoming.caller.displayName}</p>
            <p className="mt-0.5 flex items-center gap-1 text-[0.68rem] text-[#b9b9ca]">
              {incoming.kind === "video" ? <Video size={12} /> : <Phone size={12} />}
              Incoming {incoming.kind} call
            </p>
            <p className="text-[0.62rem] text-[#77788e]">@{incoming.caller.handle}</p>
          </div>
        </div>
        <div className="mt-3 grid grid-cols-2 gap-2">
          <button
            data-testid="accept-call"
            className="btn btn-primary h-9 justify-center text-[0.76rem]"
            onClick={() => void controller.accept()}
          >
            <Phone size={14} /> Accept
          </button>
          <button
            data-testid="decline-call"
            className="btn h-9 justify-center border-rose-400/30 bg-rose-500/15 text-[0.76rem] text-rose-200"
            onClick={() => void controller.decline()}
          >
            <PhoneOff size={14} /> Decline
          </button>
        </div>
      </div>
    );
  }

  if (!session) {
    if (!error) return null;
    return (
      <div className="fixed inset-x-3 top-[4.5rem] z-[95] mx-auto flex max-w-sm items-start justify-between gap-2 rounded-xl border border-rose-500/25 bg-[#1d0d14]/95 px-3 py-2 text-[0.74rem] text-rose-200 shadow-xl">
        <span>{error}</span>
        <button onClick={controller.clearError} aria-label="Dismiss call error">
          <X size={13} />
        </button>
      </div>
    );
  }

  const isVideo = session.call.kind === "video";
  const isTerminal = session.phase === "ended" || session.phase === "declined" || session.phase === "missed" || session.phase === "failed";
  const connected = session.phase === "connected";
  const receivedAudio = session.audioBytes > 0 || session.audioEnergy > 0 || session.audioLevel > 0;
  const statusText =
    session.phase === "ringing"
      ? "Ringing…"
      : session.phase === "connecting"
        ? "Connecting…"
        : connected
          ? "Connected"
          : session.endReason;

  return (
    <div
      data-testid="call-overlay"
      data-call-state={session.phase}
      data-call-role={session.role}
      data-connection-state={session.connectionState}
      data-audio-level={session.audioLevel}
      data-audio-energy={session.audioEnergy}
      data-audio-bytes={session.audioBytes}
      data-video-frames={session.videoFrames}
      data-call-duration={session.duration}
      data-end-reason={session.endReason}
      className="fixed inset-0 z-[100] overflow-hidden bg-[#07070d] text-white"
    >
      {isVideo && session.remoteStream && !isTerminal && (
        <video
          ref={remoteVideoRef}
          autoPlay
          playsInline
          muted
          className="absolute inset-0 h-full w-full object-cover opacity-90"
          aria-label="Remote video"
        />
      )}
      <div className="absolute inset-0 bg-[radial-gradient(circle_at_20%_10%,rgba(143,107,255,0.25),transparent_45%),radial-gradient(circle_at_85%_85%,rgba(64,209,255,0.14),transparent_45%)]" />
      <div className="pointer-events-none absolute inset-0 bg-gradient-to-b from-black/35 via-transparent to-black/85" />

      <div className="relative z-10 flex h-full flex-col">
        <div className="flex items-start justify-between gap-3 px-5 pt-5">
          <div className="min-w-0">
            <p className="text-[0.62rem] uppercase tracking-[0.2em] text-white/55">
              {isVideo ? "Video call" : "Voice call"}
            </p>
            <h2 className="mt-0.5 truncate text-lg font-medium">{session.other.displayName}</h2>
            <p className="truncate text-[0.68rem] text-white/55">@{session.other.handle}</p>
          </div>
          {isTerminal && (
            <button
              data-testid="close-call"
              className="grid h-8 w-8 place-items-center rounded-full bg-white/10 text-white/80 hover:bg-white/20"
              onClick={controller.close}
              aria-label="Close call"
            >
              <X size={16} />
            </button>
          )}
        </div>

        {isVideo && session.localStream && !isTerminal && (
          <video
            ref={localVideoRef}
            autoPlay
            playsInline
            muted
            className="absolute right-4 top-24 z-10 h-36 w-24 rounded-2xl border border-white/20 bg-black object-cover shadow-2xl sm:h-40 sm:w-28"
            aria-label="Your camera"
          />
        )}

        <div className="relative flex flex-1 flex-col items-center justify-center px-6 text-center">
          {!isVideo && (
            <div className="relative mb-5 grid place-items-center">
              {!isTerminal && session.phase !== "connecting" && (
                <span className="absolute h-32 w-32 animate-ping rounded-full bg-white/[0.07]" />
              )}
              <Avatar src={session.other.avatarUrl} name={session.other.displayName} size={104} />
            </div>
          )}
          {isVideo && !session.remoteStream && !isTerminal && (
            <div className="mb-4 grid h-28 w-28 place-items-center rounded-full bg-white/[0.08]">
              <Avatar src={session.other.avatarUrl} name={session.other.displayName} size={96} />
            </div>
          )}
          {!isTerminal && (
            <>
              <p className="text-[0.82rem] text-white/75">{statusText}</p>
              <p className="mt-2 font-mono text-4xl tabular-nums tracking-tight" data-testid="call-timer">
                {formatDuration(session.duration)}
              </p>
            </>
          )}
          {isTerminal && (
            <div className="max-w-sm">
              <p className="text-2xl font-medium">{session.endReason}</p>
              <p className="mt-2 text-3xl font-mono tabular-nums text-white/85">{formatDuration(session.duration)}</p>
              {session.error && <p className="mt-3 text-[0.8rem] leading-relaxed text-rose-200">{session.error}</p>}
              <button className="btn mt-5" onClick={controller.close}>
                Close
              </button>
            </div>
          )}
          {connected && (
            <div className="mt-4 flex items-center gap-2 rounded-full border border-white/10 bg-black/25 px-2.5 py-1 text-[0.62rem] text-white/65">
              <span className={`h-1.5 w-1.5 rounded-full ${receivedAudio ? "bg-emerald-400" : "bg-white/30"}`} />
              {receivedAudio ? "Audio received" : "Waiting for audio"}
              {isVideo && (
                <>
                  <span className="text-white/25">·</span>
                  <span>{session.videoFrames > 0 ? `${session.videoFrames} video frames` : "Waiting for video"}</span>
                </>
              )}
            </div>
          )}
        </div>

        <audio ref={remoteAudioRef} autoPlay playsInline muted={!session.speakerOn} />

        {!isTerminal && (
          <div className="px-5 pb-[max(1.5rem,env(safe-area-inset-bottom))]">
            <div className="mx-auto flex max-w-sm items-center justify-center gap-2.5">
              <button
                className={`grid h-12 w-12 place-items-center rounded-full border text-white ${
                  session.muted ? "border-white/40 bg-white text-[#07070d]" : "border-white/10 bg-white/10"
                }`}
                onClick={() => void controller.toggleMute()}
                aria-label={session.muted ? "Unmute microphone" : "Mute microphone"}
                title={session.muted ? "Unmute" : "Mute"}
              >
                {session.muted ? <MicOff size={19} /> : <Mic size={19} />}
              </button>
              {isVideo && (
                <button
                  className={`grid h-12 w-12 place-items-center rounded-full border text-white ${
                    session.cameraOff ? "border-white/40 bg-white text-[#07070d]" : "border-white/10 bg-white/10"
                  }`}
                  onClick={() => void controller.toggleCamera()}
                  aria-label={session.cameraOff ? "Turn camera on" : "Turn camera off"}
                  title={session.cameraOff ? "Camera on" : "Camera off"}
                >
                  {session.cameraOff ? <VideoOff size={19} /> : <Video size={19} />}
                </button>
              )}
              <button
                className={`grid h-12 w-12 place-items-center rounded-full border text-white ${
                  session.speakerOn ? "border-white/10 bg-white/10" : "border-white/40 bg-white text-[#07070d]"
                }`}
                onClick={() => void controller.toggleSpeaker()}
                aria-label={session.speakerOn ? "Turn speaker off" : "Turn speaker on"}
                title={session.speakerOn ? "Speaker off" : "Speaker on"}
              >
                {session.speakerOn ? <Volume2 size={19} /> : <VolumeX size={19} />}
              </button>
              {isVideo && session.videoInputs > 1 && (
                <button
                  className="grid h-12 w-12 place-items-center rounded-full border border-white/10 bg-white/10 text-white"
                  onClick={() => void controller.switchCamera()}
                  aria-label="Switch camera"
                  title="Switch camera"
                >
                  <SwitchCamera size={19} />
                </button>
              )}
              <button
                data-testid="hangup-call"
                className="grid h-12 w-12 place-items-center rounded-full bg-rose-500 text-white shadow-lg shadow-rose-500/20 hover:bg-rose-400"
                onClick={() => void controller.end("hangup")}
                aria-label="Hang up"
                title="Hang up"
              >
                <PhoneOff size={20} />
              </button>
            </div>
            <p className="mt-2 text-center text-[0.6rem] text-white/40">
              Voice is sent peer-to-peer. Public STUN only; a relay is needed on strict networks.
            </p>
          </div>
        )}
      </div>
    </div>
  );
}
