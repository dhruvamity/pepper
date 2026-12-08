import { createReadStream } from "node:fs";
import { stat } from "node:fs/promises";
import path from "node:path";
import { Readable } from "node:stream";
import { getBrainFmTrack } from "@/lib/salt/brainfm";
import { requireUser } from "@/lib/server/auth";
import { HttpError, route } from "@/lib/server/http";

export const GET = route<{ params: Promise<{ id: string }> }>(async (req, ctx) => {
  const { id } = await ctx.params;
  const track = getBrainFmTrack(id);
  if (!track) throw new HttpError(404, "Soundscape not found");

  const candidatePaths = [
    path.join(process.cwd(), ".data/storage/b2", track.audio.key),
    path.join(process.cwd(), ".data/storage/r2", track.audio.key),
    path.join(process.cwd(), ".data/storage/b2/audio", `${id}.mp3`),
    path.join("/Users/dhruv/Downloads/Pepper/.data/storage/b2/audio", `${id}.mp3`),
  ];

  let resolvedFile: string | null = null;
  let fileStat: import("node:fs").Stats | null = null;

  for (const p of candidatePaths) {
    try {
      const s = await stat(p);
      if (s.isFile()) {
        resolvedFile = p;
        fileStat = s;
        break;
      }
    } catch {
      // not found in this path
    }
  }

  if (!resolvedFile || !fileStat) {
    throw new HttpError(404, "Audio file not found on disk");
  }

  const totalSize = fileStat.size;
  const range = req.headers.get("range")?.match(/^bytes=(\d*)-(\d*)$/);

  if (range) {
    let start = range[1] ? Number(range[1]) : NaN;
    let end = range[2] ? Number(range[2]) : NaN;
    if (Number.isNaN(start)) {
      start = Math.max(0, totalSize - end);
      end = totalSize - 1;
    } else if (Number.isNaN(end) || end >= totalSize) {
      end = totalSize - 1;
    }

    if (start > end || start >= totalSize) {
      return new Response(null, {
        status: 416,
        headers: { "Content-Range": `bytes */${totalSize}` },
      });
    }

    const chunkSize = end - start + 1;
    return new Response(Readable.toWeb(createReadStream(resolvedFile, { start, end })) as ReadableStream, {
      status: 206,
      headers: {
        "Content-Range": `bytes ${start}-${end}/${totalSize}`,
        "Accept-Ranges": "bytes",
        "Content-Length": String(chunkSize),
        "Content-Type": "audio/mpeg",
        "Cache-Control": "public, max-age=86400, immutable",
      },
    });
  }

  return new Response(Readable.toWeb(createReadStream(resolvedFile)) as ReadableStream, {
    status: 200,
    headers: {
      "Content-Length": String(totalSize),
      "Content-Type": "audio/mpeg",
      "Accept-Ranges": "bytes",
      "Cache-Control": "public, max-age=86400, immutable",
    },
  });
});
