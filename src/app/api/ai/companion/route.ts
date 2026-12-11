import { getSessionUser } from "@/lib/auth";
import {
  AiError,
  clearMessages,
  completeChat,
  getMessages,
  jsonError,
  rateLimit,
  resolveActiveConnection,
  saveMessage,
} from "@/lib/ai";
import { imageLimitFor } from "@/lib/premium";
import { roomItem } from "@/lib/companionCatalog";
import { transaction } from "@/lib/db";
import {
  ACTIONS,
  applyAction,
  companionSystemPrompt,
  deleteCompanion,
  getCompanion,
  routineFor,
  saveCompanion,
  saveCompanionWith,
  scriptedReply,
  syncNeeds,
  validateConfig,
  type CompanionAction,
  type CompanionConfig,
  type CompanionState,
} from "@/lib/companion";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";
export const maxDuration = 180;

async function payload(userId: string, userPlan: string, points = 0) {
  return { plan: userPlan, imageQuotaPerDay: await imageLimitFor(userId), points };
}

export async function GET(request: Request) {
  const user = await getSessionUser();
  if (!user) return Response.json({ error: "Sign in to meet your companion." }, { status: 401 });
  const existing = await getCompanion(user.id);
  if (!existing) {
    return Response.json({
      companion: null,
      routine: routineFor(),
      hasModel: Boolean(await resolveActiveConnection(user.id)),
      account: await payload(user.id, user.plan, user.points),
    });
  }
  const now = new Date();
  const hourParam = Number(new URL(request.url).searchParams.get("hour"));
  const hour = Number.isInteger(hourParam) && hourParam >= 0 && hourParam <= 23 ? hourParam : undefined;
  const synced = syncNeeds(existing.state, now);
  await saveCompanion(user.id, existing.config, synced.state);
  return Response.json({
    companion: {
      config: existing.config,
      state: synced.state,
      routine: routineFor(now, hour),
      awaySummary: synced.awaySummary,
    },
    hasModel: Boolean(await resolveActiveConnection(user.id)),
    account: await payload(user.id, user.plan, user.points),
  });
}

export async function POST(request: Request) {
  const user = await getSessionUser();
  if (!user) return Response.json({ error: "Sign in to meet your companion." }, { status: 401 });
  try {
    const body = (await request.json()) as Record<string, unknown>;
    const action = String(body.action ?? "");
    const existing = await getCompanion(user.id);
    const now = new Date();

    if (action === "create" || action === "update") {
      if (action === "create" && existing) throw new AiError("You already have a companion.", 409);
      const incoming = body.config && typeof body.config === "object" ? (body.config as Record<string, unknown>) : {};
      const safeIncoming = { ...incoming };
      // The shop owns these fields. A normal profile update must not grant items
      // or overwrite a purchase made in another tab.
      delete safeIncoming.ownedItems;
      delete safeIncoming.roomItems;
      const config = validateConfig({ ...(existing?.config ?? {}), ...safeIncoming });
      if (action === "update" && existing) config.createdAt = existing.config.createdAt;
      const state = existing?.state ?? {
        energy: 82,
        mood: 74,
        hunger: 28,
        affection: 12,
        lastSeen: now.toISOString(),
        lastInteraction: null,
        needsAt: now.toISOString(),
        log: [],
      };
      await saveCompanion(user.id, config, state);
      return Response.json({
        companion: { config, state, routine: routineFor(now), awaySummary: null },
        hasModel: Boolean(await resolveActiveConnection(user.id)),
      });
    }

    if (!existing) throw new AiError("Create a companion first.", 404);
    const synced = syncNeeds(existing.state, now);
    let config: CompanionConfig = existing.config;
    let accountPoints = Number(user.points ?? 0);
    let state: CompanionState = synced.state;
    let message: string | null = null;

    if (action === "buy") {
      const item = roomItem(String(body.itemId ?? ""));
      if (!item) throw new AiError("Unknown room item.", 400);
      const bought = await transaction(async (client) => {
        const locked = await client.query<{ config: string }>(
          "SELECT config FROM companions WHERE user_id = $1 FOR UPDATE",
          [user.id],
        );
        let current = config;
        if (locked.rows[0]) {
          try {
            current = validateConfig({ ...JSON.parse(locked.rows[0].config), name: config.name });
          } catch {
            current = config;
          }
        }
        if (current.ownedItems.includes(item.id)) throw new AiError("You already own this item.", 409);
        const balance = await client.query<{ points: number }>(
          "UPDATE users SET points = points - $1 WHERE id = $2 AND points >= $1 RETURNING points",
          [item.price, user.id],
        );
        if (!balance.rows[0]) throw new AiError(`You need ${item.price - accountPoints} more points for ${item.name}.`, 400);
        const nextConfig = { ...current, ownedItems: [...current.ownedItems, item.id] };
        await saveCompanionWith(client, user.id, nextConfig, state);
        return { config: nextConfig, points: Number(balance.rows[0].points) };
      });
      config = bought.config;
      accountPoints = bought.points;
      message = `${item.name} bought for ${item.price} points.`;
    } else if (action === "place") {
      const item = roomItem(String(body.itemId ?? ""));
      if (!item) throw new AiError("Unknown room item.", 400);
      if (!config.ownedItems.includes(item.id)) throw new AiError("Buy this item first.", 400);
      const x = Math.min(2.2, Math.max(-2.2, Number(body.x ?? item.defaultX)));
      const z = Math.min(1.0, Math.max(-2.0, Number(body.z ?? item.defaultZ)));
      const rotation = Math.min(Math.PI, Math.max(-Math.PI, Number(body.rotation ?? item.rotation)));
      config = {
        ...config,
        roomItems: [...config.roomItems.filter((entry) => entry.itemId !== item.id), { itemId: item.id, x, z, rotation }],
      };
      message = `${item.name} placed in the room.`;
    } else if (action === "move") {
      const item = roomItem(String(body.itemId ?? ""));
      if (!item) throw new AiError("Unknown room item.", 400);
      const placed = config.roomItems.find((entry) => entry.itemId === item.id);
      if (!placed) throw new AiError("Place this item first.", 400);
      const x = Math.min(2.2, Math.max(-2.2, Number(body.x ?? placed.x)));
      const z = Math.min(1.0, Math.max(-2.0, Number(body.z ?? placed.z)));
      config = {
        ...config,
        roomItems: config.roomItems.map((entry) => (entry.itemId === item.id ? { ...entry, x, z } : entry)),
      };
      message = `${item.name} moved.`;
    } else if (action === "remove") {
      const item = roomItem(String(body.itemId ?? ""));
      if (!item) throw new AiError("Unknown room item.", 400);
      config = { ...config, roomItems: config.roomItems.filter((entry) => entry.itemId !== item.id) };
      message = `${item.name} put away.`;
    } else if (action === "act") {
      const which = String(body.which ?? "");
      if (!ACTIONS.includes(which as CompanionAction)) throw new AiError("Unknown action.", 400);
      const result = applyAction(state, which as CompanionAction);
      state = result.state;
      message = result.message;
    } else if (action === "talk") {
      const text = typeof body.message === "string" ? body.message.trim().slice(0, 1000) : "";
      if (!text) throw new AiError("Write something first.", 400);
      const limited = rateLimit(`companion:${user.id}`, 20, 5 * 60_000);
      if (!limited.ok) throw new AiError(`She needs a moment. Try again in ${limited.retryAfter}s.`, 429);
      const routine = routineFor(now);
      const connection = await resolveActiveConnection(user.id);
      await saveMessage(user.id, "companion", "user", text);
      let reply = "";
      let source: "model" | "scripted" = "scripted";
      let notice: string | null = null;

      if (connection) {
        try {
          const history = (await getMessages(user.id, "companion", 12)).slice(0, -1);
          const answer = await completeChat(
            connection,
            [
              { role: "system", content: companionSystemPrompt(config, state, routine) },
              ...history
                .filter((item) => item.role === "user" || item.role === "assistant")
                .map((item) => ({ role: item.role as "user" | "assistant", content: item.content })),
              { role: "user", content: text },
            ],
            { temperature: 0.9, maxTokens: 500, timeoutMs: 90_000 },
          );
          reply = answer;
          source = "model";
        } catch (error) {
          notice = error instanceof Error ? error.message : "The model did not answer.";
        }
      }
      if (!reply) {
        reply = scriptedReply(config, state, now);
        source = "scripted";
        if (!connection) notice = "Scripted persona line. Connect a model for free-form chat.";
      }
      await saveMessage(user.id, "companion", "assistant", reply);
      state = {
        ...state,
        affection: Math.min(100, state.affection + 1),
        mood: Math.min(100, state.mood + 1),
        lastInteraction: now.toISOString(),
        log: [...state.log, { at: now.toISOString(), text: `Talked with you. Reply source: ${source}.` }].slice(-20),
      };
      await saveCompanion(user.id, config, state);
      return Response.json({
        companion: { config, state, routine, awaySummary: synced.awaySummary },
        reply: { text: reply, source, notice },
        hasModel: Boolean(connection),
      });
    } else if (action === "reset") {
      await clearMessages(user.id, "companion");
      await deleteCompanion(user.id);
      return Response.json({ companion: null, hasModel: Boolean(await resolveActiveConnection(user.id)) });
    } else {
      throw new AiError("Unknown action.", 400);
    }

    await saveCompanion(user.id, config, state);
    return Response.json({
      companion: { config, state, routine: routineFor(now), awaySummary: synced.awaySummary },
      message,
      account: await payload(user.id, user.plan, accountPoints),
      hasModel: Boolean(await resolveActiveConnection(user.id)),
    });
  } catch (error) {
    return jsonError(error);
  }
}
