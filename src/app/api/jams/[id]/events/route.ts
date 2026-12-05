import { requireUser } from "@/lib/server/auth";
import { repo } from "@/lib/server/db";
import { HttpError, readJson, route } from "@/lib/server/http";
import { changeJamPresence, jamId, jamSessionId, jamSnapshot } from "@/lib/server/jam";

export const maxDuration = 60;

type Ctx = { params: Promise<{ id: string }> };

export const POST = route<Ctx>(async (req, { params }) => {
  const { uid } = await requireUser(req);
  const id = jamId.parse((await params).id);
  const session = jamSessionId.parse((await readJson<{ session?: string }>(req))?.session);
  await changeJamPresence(id, uid, session, true);
  return new Response(null, { status: 204 });
});

export const GET = route<Ctx>(async (req, { params }) => {
  const { uid } = await requireUser(req);
  const id = jamId.parse((await params).id);
  const session = new URL(req.url).searchParams.get("session");
  const db = await repo();
  const initial = session === null ? await db.getJam(id) : await changeJamPresence(id, uid, jamSessionId.parse(session));
  const first = jamSnapshot(initial, uid);
  if (!first.jam) throw new HttpError(404, "You are no longer in this Jam", "jam_inactive");

  const encoder = new TextEncoder();
  let dispose = () => {};
  const stream = new ReadableStream<Uint8Array>({
    start(controller) {
      const send = (value: unknown) => controller.enqueue(encoder.encode(JSON.stringify(value) + "\n"));
      const finish = () => {
        if (!active) return;
        dispose();
        controller.close();
      };
      // Reconnect periodically to stay within serverless request limits and recheck auth.
      const timeout = setTimeout(finish, Math.min(50_000, first.jam!.expiresAt - Date.now()));
      let unwatch = () => {};
      let active = true;
      let doc = initial;
      let last = first;
      const publish = (heartbeat = false) => {
        if (!active) return;
        const snapshot = jamSnapshot(doc, uid);
        if (!snapshot.jam) {
          send(snapshot);
          finish();
          return;
        }
        const members = last.jam!.members;
        if (snapshot.jam.version > last.jam!.version || snapshot.jam.members.length !== members.length ||
            snapshot.jam.members.some((member, index) => member.uid !== members[index].uid)) {
          last = snapshot;
          send(snapshot);
        } else if (heartbeat) send({ serverTime: snapshot.serverTime });
      };
      const heartbeat = setInterval(() => publish(true), 6_000);
      dispose = () => {
        if (!active) return;
        active = false;
        clearTimeout(timeout);
        clearInterval(heartbeat);
        unwatch();
        req.signal.removeEventListener("abort", finish);
      };
      send(first);
      try {
        unwatch = db.watchJam(id, (next) => {
          if (next && doc && next.version < doc.version) return;
          doc = next;
          publish();
        }, (error) => {
          if (!active) return;
          dispose();
          controller.error(error);
        });
      } catch (error) {
        dispose();
        throw error;
      }
      if (req.signal.aborted) finish();
      else req.signal.addEventListener("abort", finish, { once: true });
    },
    cancel() {
      dispose();
    },
  });
  return new Response(stream, {
    headers: {
      "Content-Type": "application/x-ndjson; charset=utf-8",
      "Cache-Control": "private, no-store, no-transform",
      "X-Accel-Buffering": "no",
    },
  });
});
