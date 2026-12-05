import { z } from "zod";
import { activityPrivacy } from "@/lib/activity";
import { requireUser } from "@/lib/server/auth";
import { repo } from "@/lib/server/db";
import { HttpError, json, readJson, route } from "@/lib/server/http";
import { isActive, isMember } from "@/lib/server/jam";
import { connectionIdFor } from "@/lib/server/social";

const userId = z.string().trim().min(1).max(128).refine((id) => !id.includes("/"), "Invalid Pepper ID");
const connectBody = z.object({ userId });
const actionBody = z.object({ userId, action: z.enum(["accept", "decline"]) });

export const GET = route(async (req) => {
  const user = await requireUser(req);
  const db = await repo();
  const rows = await db.listConnections(user.uid);
  const targets = await Promise.all(rows.map(async (connection) => {
    const userId = connection.requesterUid === user.uid ? connection.otherUid : connection.requesterUid;
    const profile = await db.getUser(userId);
    return { connection, userId, profile };
  }));
  const visible = targets.filter(({ connection, profile }) => {
    if (connection.status !== "accepted" || !profile) return false;
    const privacy = activityPrivacy(profile);
    return privacy.activitySharing && (privacy.activityAudience === "contacts" || privacy.activityVisibleTo.includes(user.uid));
  });
  const activityByUid = new Map((await db.getActivities(visible.map(({ userId }) => userId))).map((activity) => [activity.uid, activity]));
  const now = Date.now();
  const contacts = targets.map(({ connection, userId, profile }) => {
    const activity = activityByUid.get(userId);
    const safeProfile = { uid: profile?.uid ?? userId, name: profile?.name ?? "Pepper listener", photoURL: profile?.photoURL };
    return {
      id: connection.id,
      status: connection.status,
      requestedBy: connection.requesterUid,
      user: safeProfile,
      activity: activity && activity.expiresAt > now ? activity : null,
    };
  });
  const requests = await Promise.all((await db.listJamRequests(user.uid)).map(async (request) => {
    if (request.status !== "pending" && request.status !== "accepted") return request;
    if (request.expiresAt <= now) return { ...request, status: "expired" };
    if (!request.jamId) return request;
    const jam = await db.getJam(request.jamId);
    const removed = jam?.removed.some((uid) => uid === request.fromUid || uid === request.toUid);
    if (!isActive(jam, now) || removed || (request.status === "pending" && !isMember(jam, request.fromUid, now))) {
      return { ...request, status: "expired" };
    }
    return request;
  }));
  return json({ connections: contacts, jamRequests: requests });
});

export const POST = route(async (req) => {
  const user = await requireUser(req);
  const { userId: otherUid } = connectBody.parse(await readJson(req));
  if (otherUid === user.uid) throw new HttpError(400, "You cannot connect to yourself");
  const db = await repo();
  const other = await db.getUser(otherUid);
  if (!other) throw new HttpError(404, "Pepper user not found");
  const id = connectionIdFor(user.uid, otherUid);
  const now = Date.now();
  const connection = await db.updateConnection(id, (current) => {
    if (current?.status === "accepted") return current;
    if (current?.status === "pending" && current.requesterUid !== user.uid) return { ...current, status: "accepted", updatedAt: now };
    if (current?.status === "pending") throw new HttpError(409, "Connection request already sent");
    return { id, requesterUid: user.uid, otherUid, status: "pending", createdAt: now, updatedAt: now };
  });
  return json({ connection });
});

export const PATCH = route(async (req) => {
  const user = await requireUser(req);
  const { userId: otherUid, action } = actionBody.parse(await readJson(req));
  const db = await repo();
  const id = connectionIdFor(user.uid, otherUid);
  const connection = await db.updateConnection(id, (current) => {
    if (!current || current.status !== "pending" || current.requesterUid === user.uid) throw new HttpError(404, "Incoming connection request not found");
    return action === "accept" ? { ...current, status: "accepted", updatedAt: Date.now() } : { ...current, status: "declined", updatedAt: Date.now() };
  });
  return json({ connection });
});

export const DELETE = route(async (req) => {
  const user = await requireUser(req);
  const { userId: otherUid } = connectBody.parse(await readJson(req));
  const db = await repo();
  const id = connectionIdFor(user.uid, otherUid);
  await db.updateConnection(id, (current) => {
    if (!current || (current.requesterUid !== user.uid && current.otherUid !== user.uid)) return current;
    return null;
  });
  const profile = await db.getUser(user.uid);
  if (profile?.activityVisibleTo?.includes(otherUid)) {
    const activityVisibleTo = profile.activityVisibleTo.filter((uid) => uid !== otherUid);
    await db.saveUser({ ...profile, activityVisibleTo });
    if (!activityVisibleTo.length) await db.saveActivity(user.uid, null);
  }
  return json({ ok: true });
});
