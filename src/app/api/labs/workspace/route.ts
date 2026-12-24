import crypto from "node:crypto";
import { AiError, jsonError } from "@/lib/ai";
import { all, get, run, uid } from "@/lib/db";
import { requireLabUser } from "@/lib/labs-server";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

const CODE_ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";

function makeCode(): string {
  const bytes = crypto.randomBytes(8);
  let code = "";
  for (let i = 0; i < 8; i += 1) code += CODE_ALPHABET[bytes[i] % CODE_ALPHABET.length];
  return code;
}

function cleanText(value: unknown, max: number): string {
  return String(value ?? "").replace(/\s+/g, " ").trim().slice(0, max);
}

async function isMember(workspaceId: string, userId: string): Promise<boolean> {
  return Boolean(await get("SELECT 1 AS x FROM lab_workspace_members WHERE workspace_id = ? AND user_id = ?", workspaceId, userId));
}

async function requireMember(workspaceId: string, userId: string) {
  if (!(await isMember(workspaceId, userId))) throw new AiError("You are not a member of this board.", 403);
}

async function boardDetail(workspaceId: string, userId: string) {
  const board = await get<{ id: string; name: string; code: string; owner_id: string; created_at: string }>(
    "SELECT id, name, code, owner_id, created_at FROM lab_workspaces WHERE id = ?",
    workspaceId,
  );
  if (!board) throw new AiError("Board not found.", 404);
  await requireMember(workspaceId, userId);
  const memberRows = await all<{ user_id: string; handle: string; display_name: string | null; joined_at: string }>(
    `SELECT m.user_id, u.handle, u.display_name, m.joined_at
     FROM lab_workspace_members m JOIN users u ON u.id = m.user_id
     WHERE m.workspace_id = ? ORDER BY m.joined_at ASC`,
    workspaceId,
  );
  const cardRows = await all<{
    id: string;
    body: string;
    done: number;
    author_id: string;
    created_at: string;
    updated_at: string;
    handle: string;
    display_name: string | null;
  }>(
    `SELECT c.id, c.body, c.done, c.author_id, c.created_at, c.updated_at, u.handle, u.display_name
     FROM lab_workspace_cards c JOIN users u ON u.id = c.author_id
     WHERE c.workspace_id = ? ORDER BY c.created_at ASC`,
    workspaceId,
  );
  return {
    id: board.id,
    name: board.name,
    code: board.code,
    ownerId: board.owner_id,
    me: userId,
    isOwner: board.owner_id === userId,
    createdAt: board.created_at,
    members: memberRows.map((m) => ({
      userId: m.user_id,
      handle: m.handle,
      displayName: m.display_name || m.handle,
      isOwner: m.user_id === board.owner_id,
      joinedAt: m.joined_at,
    })),
    cards: cardRows.map((c) => ({
      id: c.id,
      body: c.body,
      done: Number(c.done) === 1,
      authorId: c.author_id,
      authorHandle: c.handle,
      authorName: c.display_name || c.handle,
      createdAt: c.created_at,
      updatedAt: c.updated_at,
    })),
  };
}

/** GET lists my boards, or ?id= returns one board with members and cards (membership checked). */
export async function GET(request: Request) {
  try {
    const user = await requireLabUser();
    const url = new URL(request.url);
    const id = url.searchParams.get("id");
    if (id) {
      return Response.json({ ok: true, board: await boardDetail(id, user.id) });
    }
    const rows = await all<{
      id: string;
      name: string;
      code: string;
      owner_id: string;
      created_at: string;
      members: number | string;
      cards: number | string;
    }>(
      `SELECT w.id, w.name, w.code, w.owner_id, w.created_at,
        (SELECT COUNT(*) FROM lab_workspace_members m WHERE m.workspace_id = w.id) AS members,
        (SELECT COUNT(*) FROM lab_workspace_cards c WHERE c.workspace_id = w.id) AS cards
       FROM lab_workspaces w
       JOIN lab_workspace_members me ON me.workspace_id = w.id AND me.user_id = ?
       ORDER BY w.created_at DESC LIMIT 50`,
      user.id,
    );
    return Response.json({
      ok: true,
      boards: rows.map((row) => ({
        id: row.id,
        name: row.name,
        code: row.code,
        ownerId: row.owner_id,
        isOwner: row.owner_id === user.id,
        members: Number(row.members ?? 0),
        cards: Number(row.cards ?? 0),
        createdAt: row.created_at,
      })),
    });
  } catch (error) {
    return jsonError(error);
  }
}

/** POST action-based board operations: create, join, rename, delete, addCard, toggleCard, deleteCard. */
export async function POST(request: Request) {
  try {
    const user = await requireLabUser();
    const body = (await request.json().catch(() => null)) as Record<string, unknown> | null;
    if (!body) throw new AiError("Send a JSON body.", 400);
    const action = String(body.action ?? "");

    if (action === "create") {
      const name = cleanText(body.name, 60);
      if (name.length < 1) throw new AiError("Give the board a name.", 400);
      const owned = await get<{ n: number | string }>("SELECT COUNT(*) AS n FROM lab_workspaces WHERE owner_id = ?", user.id);
      if (Number(owned?.n ?? 0) >= 20) throw new AiError("You already own 20 boards. Delete one first.", 400);
      let code = makeCode();
      for (let attempt = 0; attempt < 6; attempt += 1) {
        const taken = await get("SELECT 1 AS x FROM lab_workspaces WHERE code = ?", code);
        if (!taken) break;
        code = makeCode();
      }
      const id = uid("ws_");
      const now = new Date().toISOString();
      await run(
        "INSERT INTO lab_workspaces (id, name, code, owner_id, created_at) VALUES (?, ?, ?, ?, ?)",
        id,
        name,
        code,
        user.id,
        now,
      );
      await run(
        "INSERT INTO lab_workspace_members (workspace_id, user_id, joined_at) VALUES (?, ?, ?) ON CONFLICT DO NOTHING",
        id,
        user.id,
        now,
      );
      return Response.json({ ok: true, id, name, code });
    }

    if (action === "join") {
      const code = String(body.code ?? "").trim().toUpperCase().replace(/[^A-Z0-9]/g, "");
      if (code.length !== 8) throw new AiError("Enter the 8-character join code.", 400);
      const board = await get<{ id: string; name: string }>("SELECT id, name FROM lab_workspaces WHERE code = ?", code);
      if (!board) throw new AiError("No board uses that code.", 404);
      const existing = await isMember(board.id, user.id);
      if (!existing) {
        const memberCount = await get<{ n: number | string }>("SELECT COUNT(*) AS n FROM lab_workspace_members WHERE workspace_id = ?", board.id);
        if (Number(memberCount?.n ?? 0) >= 30) throw new AiError("This board is full (30 members).", 400);
        await run(
          "INSERT INTO lab_workspace_members (workspace_id, user_id, joined_at) VALUES (?, ?, ?) ON CONFLICT DO NOTHING",
          board.id,
          user.id,
          new Date().toISOString(),
        );
      }
      return Response.json({ ok: true, id: board.id, name: board.name, already: existing });
    }

    const id = String(body.id ?? "");
    if (!id) throw new AiError("Missing board id.", 400);
    const board = await get<{ id: string; owner_id: string; name: string }>(
      "SELECT id, owner_id, name FROM lab_workspaces WHERE id = ?",
      id,
    );
    if (!board) throw new AiError("Board not found.", 404);

    if (action === "rename") {
      if (board.owner_id !== user.id) throw new AiError("Only the board owner can rename it.", 403);
      const name = cleanText(body.name, 60);
      if (name.length < 1) throw new AiError("Give the board a name.", 400);
      await run("UPDATE lab_workspaces SET name = ? WHERE id = ?", name, id);
      return Response.json({ ok: true, id, name });
    }

    if (action === "delete") {
      if (board.owner_id !== user.id) throw new AiError("Only the board owner can delete it.", 403);
      await run("DELETE FROM lab_workspace_cards WHERE workspace_id = ?", id);
      await run("DELETE FROM lab_workspace_members WHERE workspace_id = ?", id);
      await run("DELETE FROM lab_workspaces WHERE id = ?", id);
      return Response.json({ ok: true });
    }

    await requireMember(id, user.id);

    if (action === "addCard") {
      const text = cleanText(body.body, 280);
      if (text.length < 1) throw new AiError("Write a card first.", 400);
      const cardCount = await get<{ n: number | string }>("SELECT COUNT(*) AS n FROM lab_workspace_cards WHERE workspace_id = ?", id);
      if (Number(cardCount?.n ?? 0) >= 300) throw new AiError("This board already holds 300 cards. Delete one first.", 400);
      const now = new Date().toISOString();
      const cardId = uid("wc_");
      await run(
        "INSERT INTO lab_workspace_cards (id, workspace_id, author_id, body, done, created_at, updated_at) VALUES (?, ?, ?, ?, 0, ?, ?)",
        cardId,
        id,
        user.id,
        text,
        now,
        now,
      );
      return Response.json({ ok: true, cardId });
    }

    if (action === "toggleCard" || action === "deleteCard") {
      const cardId = String(body.cardId ?? "");
      const card = await get<{ id: string; author_id: string; done: number }>(
        "SELECT id, author_id, done FROM lab_workspace_cards WHERE id = ? AND workspace_id = ?",
        cardId,
        id,
      );
      if (!card) throw new AiError("Card not found on this board.", 404);
      if (action === "toggleCard") {
        await run(
          "UPDATE lab_workspace_cards SET done = ?, updated_at = ? WHERE id = ?",
          Number(card.done) === 1 ? 0 : 1,
          new Date().toISOString(),
          cardId,
        );
        return Response.json({ ok: true, done: Number(card.done) !== 1 });
      }
      if (card.author_id !== user.id && board.owner_id !== user.id) {
        throw new AiError("Only the card author or the board owner can delete this card.", 403);
      }
      await run("DELETE FROM lab_workspace_cards WHERE id = ?", cardId);
      return Response.json({ ok: true });
    }

    throw new AiError("Unknown action.", 400);
  } catch (error) {
    return jsonError(error);
  }
}
