"use client";

import { useCallback, useEffect, useState } from "react";
import { Empty, ErrorText, Field, LabShell, Loading, Notice, SectionTitle } from "./common";

type BoardSummary = {
  id: string;
  name: string;
  code: string;
  ownerId: string;
  isOwner: boolean;
  members: number;
  cards: number;
  createdAt: string;
};

type BoardMember = { userId: string; handle: string; displayName: string; isOwner: boolean; joinedAt: string };
type BoardCard = {
  id: string;
  body: string;
  done: boolean;
  authorId: string;
  authorHandle: string;
  authorName: string;
  createdAt: string;
  updatedAt: string;
};
type BoardDetail = {
  id: string;
  name: string;
  code: string;
  ownerId: string;
  me: string;
  isOwner: boolean;
  createdAt: string;
  members: BoardMember[];
  cards: BoardCard[];
};

async function api<T>(url: string, init?: RequestInit): Promise<T> {
  const res = await fetch(url, { cache: "no-store", ...init });
  const data = (await res.json().catch(() => null)) as (T & { error?: string }) | null;
  if (!res.ok || !data) throw new Error(data?.error || `Request failed (${res.status}).`);
  return data;
}

function CollaborationWorkspace() {
  const [boards, setBoards] = useState<BoardSummary[]>([]);
  const [boardsLoading, setBoardsLoading] = useState(true);
  const [openId, setOpenId] = useState<string | null>(null);
  const [board, setBoard] = useState<BoardDetail | null>(null);
  const [boardLoading, setBoardLoading] = useState(false);
  const [newName, setNewName] = useState("");
  const [joinCode, setJoinCode] = useState("");
  const [cardText, setCardText] = useState("");
  const [renameText, setRenameText] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);

  const loadBoards = useCallback(async () => {
    setBoardsLoading(true);
    try {
      const data = await api<{ ok: true; boards: BoardSummary[] }>("/api/labs/workspace");
      setBoards(data.boards ?? []);
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Could not load your boards.");
    } finally {
      setBoardsLoading(false);
    }
  }, []);

  const refreshBoard = useCallback(async (id: string, quiet = false) => {
    if (!quiet) setBoardLoading(true);
    try {
      const data = await api<{ ok: true; board: BoardDetail }>(`/api/labs/workspace?id=${encodeURIComponent(id)}`);
      setBoard(data.board);
      setRenameText((current) => current || data.board.name);
    } catch (caught) {
      if (!quiet) setError(caught instanceof Error ? caught.message : "Could not load the board.");
    } finally {
      if (!quiet) setBoardLoading(false);
    }
  }, []);

  const openBoard = useCallback(
    async (id: string) => {
      setError(null);
      setNotice(null);
      setOpenId(id);
      setBoard(null);
      setRenameText("");
      await refreshBoard(id);
    },
    [refreshBoard],
  );

  useEffect(() => {
    void loadBoards();
  }, [loadBoards]);

  // Poll the open board every 4 seconds so other members' cards appear.
  useEffect(() => {
    if (!openId) return;
    const timer = setInterval(() => {
      void refreshBoard(openId, true);
    }, 4000);
    return () => clearInterval(timer);
  }, [openId, refreshBoard]);

  const post = async (payload: Record<string, unknown>) => {
    return api<{ ok: true; [key: string]: unknown }>("/api/labs/workspace", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(payload),
    });
  };

  const createBoard = async () => {
    const name = newName.trim();
    if (!name) {
      setError("Give the new board a name.");
      return;
    }
    setBusy("create");
    setError(null);
    setNotice(null);
    try {
      const data = (await post({ action: "create", name })) as { ok: true; id: string; name: string; code: string };
      setNewName("");
      setNotice(`Board "${data.name}" created. Join code: ${data.code}.`);
      await loadBoards();
      await openBoard(data.id);
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Could not create the board.");
    } finally {
      setBusy(null);
    }
  };

  const joinBoard = async () => {
    const code = joinCode.trim().toUpperCase();
    if (code.length !== 8) {
      setError("Enter the 8-character join code.");
      return;
    }
    setBusy("join");
    setError(null);
    setNotice(null);
    try {
      const data = (await post({ action: "join", code })) as { ok: true; id: string; name: string; already: boolean };
      setJoinCode("");
      setNotice(data.already ? `You are already a member of "${data.name}".` : `Joined "${data.name}".`);
      await loadBoards();
      await openBoard(data.id);
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Could not join that board.");
    } finally {
      setBusy(null);
    }
  };

  const addCard = async () => {
    if (!board) return;
    const body = cardText.trim();
    if (!body) {
      setError("Write a card first.");
      return;
    }
    setBusy("card");
    setError(null);
    setNotice(null);
    try {
      await post({ action: "addCard", id: board.id, body });
      setCardText("");
      await refreshBoard(board.id, true);
      setNotice("Card added.");
      void loadBoards();
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Could not add the card.");
    } finally {
      setBusy(null);
    }
  };

  const toggleCard = async (card: BoardCard) => {
    if (!board) return;
    setError(null);
    try {
      await post({ action: "toggleCard", id: board.id, cardId: card.id });
      await refreshBoard(board.id, true);
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Could not update the card.");
    }
  };

  const deleteCard = async (card: BoardCard) => {
    if (!board) return;
    setError(null);
    try {
      await post({ action: "deleteCard", id: board.id, cardId: card.id });
      await refreshBoard(board.id, true);
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Could not delete the card.");
    }
  };

  const renameBoard = async () => {
    if (!board) return;
    const name = renameText.trim();
    if (!name) {
      setError("The board needs a name.");
      return;
    }
    setBusy("rename");
    setError(null);
    setNotice(null);
    try {
      await post({ action: "rename", id: board.id, name });
      await refreshBoard(board.id, true);
      await loadBoards();
      setNotice(`Board renamed to "${name}".`);
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Could not rename the board.");
    } finally {
      setBusy(null);
    }
  };

  const deleteBoard = async () => {
    if (!board) return;
    setBusy("delete");
    setError(null);
    setNotice(null);
    try {
      await post({ action: "delete", id: board.id });
      setOpenId(null);
      setBoard(null);
      setNotice("Board deleted.");
      await loadBoards();
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Could not delete the board.");
    } finally {
      setBusy(null);
    }
  };

  const copyCode = async () => {
    if (!board) return;
    try {
      await navigator.clipboard.writeText(board.code);
      setNotice(`Join code ${board.code} copied.`);
    } catch {
      setNotice(`Join code: ${board.code}`);
    }
  };

  return (
    <div className="grid gap-5 lg:grid-cols-[0.78fr_1.22fr]">
      <aside className="space-y-4">
        <section className="panel p-4">
          <SectionTitle>Create a board</SectionTitle>
          <div className="flex gap-2">
            <input data-testid="workspace-name" className="input flex-1 px-3 py-2" value={newName} onChange={(e) => setNewName(e.target.value)} placeholder="Board name" onKeyDown={(e) => { if (e.key === "Enter") void createBoard(); }} />
            <button type="button" data-testid="workspace-create-btn" className="btn btn-primary btn-sm" onClick={() => void createBoard()} disabled={busy === "create"}>
              {busy === "create" ? "Creating…" : "Create"}
            </button>
          </div>
        </section>
        <section className="panel p-4">
          <SectionTitle>Join with a code</SectionTitle>
          <div className="flex gap-2">
            <input data-testid="workspace-join-code" className="input flex-1 px-3 py-2 font-mono uppercase" value={joinCode} onChange={(e) => setJoinCode(e.target.value.toUpperCase())} placeholder="8-character code" maxLength={8} onKeyDown={(e) => { if (e.key === "Enter") void joinBoard(); }} />
            <button type="button" data-testid="workspace-join-btn" className="btn btn-sm" onClick={() => void joinBoard()} disabled={busy === "join"}>
              {busy === "join" ? "Joining…" : "Join"}
            </button>
          </div>
          <p className="mt-2 text-[0.66rem] leading-relaxed text-[#71728a]">Share the code with another Miraveil account. Members can read and add cards; only the owner can rename or delete the board.</p>
        </section>
        <ErrorText error={error} testId="workspace-error" />
        <Notice text={notice} testId="workspace-notice" />
        <section className="panel p-4">
          <SectionTitle right={<button type="button" className="text-[0.66rem] font-bold text-cyan-300" onClick={() => void loadBoards()}>Refresh</button>}>
            My boards
          </SectionTitle>
          <div className="space-y-2">
            {boardsLoading ? (
              <Loading />
            ) : boards.length === 0 ? (
              <Empty>You are not in a board yet. Create one or join with a code.</Empty>
            ) : (
              boards.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  data-testid="workspace-board-item"
                  className="flex w-full items-center justify-between gap-2 rounded-xl border px-3 py-2.5 text-left transition"
                  style={{
                    borderColor: openId === item.id ? "rgba(103,232,249,0.55)" : "rgba(255,255,255,0.1)",
                    background: openId === item.id ? "rgba(34,211,238,0.08)" : "rgba(255,255,255,0.03)",
                  }}
                  onClick={() => void openBoard(item.id)}
                >
                  <span className="min-w-0">
                    <span className="block truncate text-[0.82rem] font-semibold text-white">{item.name}</span>
                    <span className="block text-[0.64rem] text-[#8b8b9e]">
                      {item.members} member{item.members === 1 ? "" : "s"} · {item.cards} card{item.cards === 1 ? "" : "s"} · code {item.code}
                    </span>
                  </span>
                  <span className="text-[0.62rem] font-bold uppercase tracking-[0.12em] text-cyan-300">{item.isOwner ? "Owner" : "Member"}</span>
                </button>
              ))
            )}
          </div>
        </section>
      </aside>

      <div>
        {!openId ? (
          <div className="panel p-6">
            <Empty>Open a board on the left to see its members and cards. Changes from other members appear within about four seconds.</Empty>
          </div>
        ) : boardLoading && !board ? (
          <div className="panel p-6"><Loading label="Opening board…" /></div>
        ) : board ? (
          <section className="panel p-5" data-testid="workspace-board">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <p className="eyebrow">Shared board</p>
                <h2 className="display mt-1 text-2xl">{board.name}</h2>
                <div className="mt-2 flex flex-wrap items-center gap-2">
                  <span className="text-[0.68rem] uppercase tracking-[0.12em] text-[#8b8b9e]">Join code</span>
                  <code data-testid="workspace-code" className="rounded-lg border border-cyan-300/30 bg-cyan-400/10 px-2.5 py-1 font-mono text-[0.82rem] font-bold tracking-[0.14em] text-cyan-200">{board.code}</code>
                  <button type="button" data-testid="workspace-copy-btn" className="btn btn-sm" onClick={() => void copyCode()}>Copy code</button>
                </div>
                <p data-testid="workspace-members" className="mt-2 text-[0.72rem] text-[#9a9ab0]">
                  Members: {board.members.map((member) => `${member.displayName} (@${member.handle})${member.isOwner ? " · owner" : ""}`).join(", ")}
                </p>
              </div>
              {board.isOwner ? (
                <div className="flex flex-wrap items-center gap-2">
                  <input data-testid="workspace-rename-input" className="input w-40 px-2.5 py-1.5 text-[0.78rem]" value={renameText} onChange={(e) => setRenameText(e.target.value)} aria-label="Board name" />
                  <button type="button" data-testid="workspace-rename-btn" className="btn btn-sm" onClick={() => void renameBoard()} disabled={busy === "rename"}>Rename</button>
                  <button type="button" data-testid="workspace-delete-btn" className="btn btn-sm" onClick={() => void deleteBoard()} disabled={busy === "delete"}>Delete board</button>
                </div>
              ) : null}
            </div>

            <div className="mt-5">
              <SectionTitle>Add a card</SectionTitle>
              <div className="flex gap-2">
                <input data-testid="workspace-card-input" className="input flex-1 px-3 py-2" value={cardText} onChange={(e) => setCardText(e.target.value)} placeholder="Note, task or idea (280 characters)" maxLength={280} onKeyDown={(e) => { if (e.key === "Enter") void addCard(); }} />
                <button type="button" data-testid="workspace-add-card-btn" className="btn btn-primary btn-sm" onClick={() => void addCard()} disabled={busy === "card"}>
                  {busy === "card" ? "Adding…" : "Add card"}
                </button>
              </div>
            </div>

            <div className="mt-4 space-y-2">
              {board.cards.length === 0 ? (
                <Empty>No cards yet. Add the first note or task above.</Empty>
              ) : (
                board.cards.map((card) => (
                  <div key={card.id} data-testid="workspace-card" className="flex items-start gap-3 rounded-xl border border-white/10 bg-white/[0.03] px-3 py-2.5">
                    <button
                      type="button"
                      data-testid="workspace-card-toggle"
                      className="mt-0.5 grid h-5 w-5 flex-none place-items-center rounded-md border text-[0.62rem] font-bold"
                      style={{
                        borderColor: card.done ? "rgba(52,211,153,0.7)" : "rgba(255,255,255,0.25)",
                        background: card.done ? "rgba(52,211,153,0.22)" : "transparent",
                        color: "#a7f3d0",
                      }}
                      aria-label={card.done ? "Mark card as open" : "Mark card as done"}
                      onClick={() => void toggleCard(card)}
                    >
                      {card.done ? "✓" : ""}
                    </button>
                    <div className="min-w-0 flex-1">
                      <p className={`text-[0.82rem] leading-relaxed ${card.done ? "text-[#8b8b9e] line-through" : "text-[#e4e4ef]"}`}>{card.body}</p>
                      <p className="mt-1 text-[0.62rem] text-[#71728a]">
                        {card.authorName} (@{card.authorHandle}) · {new Date(card.createdAt).toLocaleString()}
                        {card.done ? " · done" : ""}
                      </p>
                    </div>
                    {board.isOwner || card.authorId === board.me ? (
                      <button type="button" data-testid="workspace-card-delete" className="btn btn-sm" onClick={() => void deleteCard(card)} aria-label="Delete card">
                        Delete
                      </button>
                    ) : null}
                  </div>
                ))
              )}
            </div>
            <p className="mt-4 text-[0.64rem] leading-relaxed text-[#71728a]">
              Boards are private to their members. The server checks membership on every read and write. Cards refresh by polling every 4 seconds while this board is open.
            </p>
          </section>
        ) : (
          <div className="panel p-6"><Empty>Select a board to open it.</Empty></div>
        )}
      </div>
    </div>
  );
}

export function WorkspaceApp() {
  return (
    <LabShell slug="collaboration-workspace">
      <CollaborationWorkspace />
    </LabShell>
  );
}
