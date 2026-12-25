"use client";

import { useState } from "react";
import type { DistrictDef } from "./defs";
import { todayKey } from "./missions";
import {
  ACTIVITY_POINTS,
  GIFT_FAVOURITE_POINTS,
  GIFT_POINTS,
  TALK_POINTS,
  emptyProgress,
  giftsFor,
  levelFor,
  npcsFor,
  slotAt,
  type NpcDef,
  type NpcProgress,
} from "./npc-data";

type Props = {
  def: DistrictDef;
  npc: NpcDef;
  progress: NpcProgress;
  all: Record<string, NpcProgress>;
  onClose: () => void;
  onToast: (text: string) => void;
  /** Store the new relationship record and bump the resident mission when a first daily talk happens. */
  onSave: (npcId: string, next: NpcProgress, mission: "talk" | null) => void;
};

function hourLabel(h: number): string {
  const n = ((h % 24) + 24) % 24;
  return `${String(n).padStart(2, "0")}:00`;
}

/**
 * Resident drawer: today's schedule and activity, relationship level, a chat
 * button that cycles dialogue lines and the once-a-day activity you can join.
 * Everything is stored in the world save under `npcs`.
 */
export default function NpcPanel({ def, npc, progress, all, onClose, onToast, onSave }: Props) {
  const today = todayKey();
  const hour = new Date().getHours();
  const now = slotAt(npc, hour);
  const rel = levelFor(progress.points);
  const [line, setLine] = useState<string>(npc.chat[progress.talks % npc.chat.length]);
  const [note, setNote] = useState<string>(progress.met ? "" : `You have not met ${npc.name.split(" ")[0]} before. Say hello.`);

  const talkedToday = progress.lastTalk === today;
  const joinedToday = progress.lastActivity === today;
  const giftedToday = progress.lastGift === today;
  const first = npc.name.split(" ")[0];
  const gifts = giftsFor(npc.district);

  const talk = () => {
    const first = !talkedToday;
    const idx = (progress.talks + 1) % npc.chat.length;
    const next: NpcProgress = {
      ...progress,
      points: progress.points + (first ? TALK_POINTS : 0),
      talks: progress.talks + 1,
      met: first && !progress.met ? today : progress.met,
      lastTalk: first ? today : progress.lastTalk,
    };
    onSave(npc.id, next, first ? "talk" : null);
    setLine(npc.chat[idx]);
    if (first) {
      setNote(`+${TALK_POINTS} friendship. Come back tomorrow for another first talk.`);
    } else {
      setNote("You already had your first talk today. Chat again for another line, but points come once a day.");
    }
  };

  const joinActivity = () => {
    if (joinedToday) {
      setNote("You already joined today's activity. It comes back tomorrow.");
      return;
    }
    const next: NpcProgress = {
      ...progress,
      points: progress.points + ACTIVITY_POINTS,
      met: progress.met || today,
      lastActivity: today,
    };
    onSave(npc.id, next, null);
    setLine(npc.activity.done);
    setNote(`Activity done with ${npc.name.split(" ")[0]} · +${ACTIVITY_POINTS} friendship`);
    onToast(`${npc.activity.label} · +${ACTIVITY_POINTS} friendship with ${npc.name}`);
  };

  const giveGift = (gift: string) => {
    if (giftedToday) {
      setNote(`You already gave ${first} a gift today. Gifts come back tomorrow.`);
      return;
    }
    const fav = gift === npc.favourite;
    const pts = fav ? GIFT_FAVOURITE_POINTS : GIFT_POINTS;
    const next: NpcProgress = {
      ...progress,
      points: progress.points + pts,
      gifts: (progress.gifts ?? 0) + 1,
      met: progress.met || today,
      lastGift: today,
    };
    onSave(npc.id, next, null);
    setLine(
      fav
        ? `${first} lights up. "This is my favourite. You remembered."`
        : `${first} turns the gift over. "Thank you. I will keep it."`,
    );
    setNote(`Gift: ${gift}${fav ? " · favourite" : ""} · +${pts} friendship`);
    onToast(`Gave ${gift} to ${npc.name} · +${pts} friendship`);
  };

  const residents = npcsFor(def.id);

  return (
    <>
      <div className="mvw-drawer-head">
        <div>
          <div className="mvw-eyebrow" style={{ color: npc.colour }}>
            {def.name} resident · {npc.role}
          </div>
          <h2>
            {npc.name} <span style={{ fontSize: 14, fontWeight: 600, color: "#9fb0d8" }}>{npc.jp}</span>
          </h2>
        </div>
        <button type="button" className="mvw-icon-btn mvw-glass sm" onClick={onClose} aria-label="Close resident panel" data-testid="npc-close">
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round"><path d="M6 6l12 12M18 6L6 18" /></svg>
        </button>
      </div>

      <div className="mvw-npc-now" style={{ borderColor: `${npc.colour}66` }}>
        <div className="mvw-eyebrow">Right now · {hourLabel(hour)}</div>
        <strong>{now.activity}</strong>
        <span>
          {now.place} · there until {hourLabel(now.to)}
        </span>
      </div>

      <div className="mvw-npc-quote" style={{ borderLeftColor: npc.colour }}>
        “{line}”
      </div>
      {note && <p className="mvw-npc-note">{note}</p>}

      <div className="mvw-npc-actions">
        <button type="button" className="mvw-btn" data-testid="npc-talk" onClick={talk}>
          Talk to {first} <span style={{ opacity: 0.7 }}>{talkedToday ? "· chat" : `· +${TALK_POINTS}`}</span>
        </button>
        <button
          type="button"
          className={`mvw-btn${joinedToday ? " mvw-btn-ghost" : ""}`}
          data-testid="npc-activity"
          onClick={joinActivity}
          disabled={joinedToday}
        >
          {joinedToday ? "Activity done today" : `${npc.activity.label} · +${ACTIVITY_POINTS}`}
        </button>
      </div>
      <p className="mvw-npc-hint">{npc.activity.note}</p>

      <h3>Give a gift</h3>
      <div className="mvw-npc-gifts">
        {gifts.map((gift, i) => (
          <button
            key={gift}
            type="button"
            className="mvw-btn mvw-btn-ghost"
            data-testid={`npc-gift-${i}`}
            data-fav={gift === npc.favourite ? "1" : undefined}
            onClick={() => giveGift(gift)}
            disabled={giftedToday}
          >
            {gift}
            {gift === npc.favourite ? " ♥" : ""}
          </button>
        ))}
      </div>
      <p className="mvw-npc-hint" data-testid="npc-gift-hint">
        {giftedToday
          ? `You already gave ${first} a gift today. Gifts come back tomorrow.`
          : `${first} likes ${npc.favourite} best (+${GIFT_FAVOURITE_POINTS}). Any other gift gives +${GIFT_POINTS}. One gift a day.`}
      </p>

      <h3>Relationship</h3>
      <div className="mvw-npc-rel">
        <div className="mvw-npc-rel-top">
          <strong data-testid="npc-level">{rel.name}</strong>
          <span>
            {progress.points} pts · level {rel.level + 1}/{6}
          </span>
        </div>
        <div className="mvw-npc-bar" aria-hidden="true">
          <i style={{ width: `${Math.round(rel.progress * 100)}%`, background: npc.colour }} />
        </div>
        <small>
          {rel.next === null ? "Highest level reached. This friendship is part of the ward now." : `${rel.next - progress.points} more ${rel.next - progress.points === 1 ? "point" : "points"} to the next level.`}
          {progress.talks > 0 ? ` Talks: ${progress.talks}.` : ""}
          {progress.met ? ` Met on ${progress.met}.` : ""}
        </small>
      </div>

      <h3>Daily schedule</h3>
      <ul className="mvw-npc-schedule">
        {npc.schedule.map((s, i) => {
          const active = s === now;
          return (
            <li key={i} className={active ? "on" : ""}>
              <span className="time">
                {hourLabel(s.from)}–{hourLabel(s.to)}
              </span>
              <span>
                <b>{s.activity}</b>
                <small>{s.place}</small>
              </span>
              {active && <em>now</em>}
            </li>
          );
        })}
      </ul>

      <h3>Residents of {def.name}</h3>
      <ul className="mvw-npc-list">
        {residents.map((r) => {
          const p = all[r.id] ?? emptyProgress();
          const lv = levelFor(p.points);
          const sl = slotAt(r, hour);
          return (
            <li key={r.id} className={r.id === npc.id ? "on" : ""}>
              <i style={{ background: r.colour }} />
              <span>
                <b>{r.name}</b>
                <small>
                  {r.role} · {sl.place}
                </small>
              </span>
              <em>{lv.name}</em>
            </li>
          );
        })}
      </ul>
    </>
  );
}
