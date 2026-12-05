/**
 * Uploads all 577 Brain.fm tracks from the download folders or .data/storage/b2/audio to Backblaze B2.
 * Usage:
 *   SALT_B2_KEY_ID=... SALT_B2_APPLICATION_KEY=... SALT_B2_BUCKET=... SALT_B2_ENDPOINT=https://s3.us-east-005.backblazeb2.com npx tsx scripts/upload-brainfm-to-b2.ts
 */

import { S3Client, PutObjectCommand, HeadObjectCommand } from "@aws-sdk/client-s3";
import { createReadStream } from "node:fs";
import { stat } from "node:fs/promises";
import path from "node:path";
import catalog from "../src/lib/salt/brainfm-catalog.json";

const endpoint = process.env.SALT_B2_ENDPOINT || process.env.B2_ENDPOINT || "https://s3.us-east-005.backblazeb2.com";
const keyId = process.env.SALT_B2_KEY_ID || process.env.B2_KEY_ID;
const appKey = process.env.SALT_B2_APPLICATION_KEY || process.env.B2_APPLICATION_KEY;
const bucket = process.env.SALT_B2_BUCKET || "salt-brainfm";
const region = process.env.SALT_B2_REGION || "us-east-005";

if (!keyId || !appKey) {
  console.error("Missing Backblaze credentials. Set SALT_B2_KEY_ID and SALT_B2_APPLICATION_KEY.");
  process.exit(1);
}

const s3 = new S3Client({
  endpoint,
  region,
  credentials: {
    accessKeyId: keyId,
    secretAccessKey: appKey,
  },
  forcePathStyle: true,
});

async function main() {
  console.log(`Starting upload to Backblaze B2 bucket: ${bucket} at ${endpoint}`);
  const tracks = catalog.tracks;
  console.log(`Found ${tracks.length} tracks to verify/upload...`);

  const storageDir = path.join(process.cwd(), ".data/storage/b2/audio");
  const CONCURRENCY = 6;
  let uploaded = 0;
  let skipped = 0;
  let errors = 0;

  async function uploadOne(t: (typeof tracks)[number], index: number) {
    const key = t.audio.key;
    const localFile = path.join(storageDir, `${t.id}.mp3`);
    try {
      const s = await stat(localFile);
      // Check if already in B2
      try {
        const head = await s3.send(new HeadObjectCommand({ Bucket: bucket, Key: key }));
        if (head.ContentLength === s.size) {
          skipped++;
          return;
        }
      } catch {
        // Doesn't exist yet, proceed with upload
      }

      const stream = createReadStream(localFile);
      await s3.send(
        new PutObjectCommand({
          Bucket: bucket,
          Key: key,
          Body: stream,
          ContentLength: s.size,
          ContentType: "audio/mpeg",
          CacheControl: "public, max-age=31536000, immutable",
        })
      );
      uploaded++;
      if (uploaded % 10 === 0 || uploaded === tracks.length) {
        console.log(`[${index + 1}/${tracks.length}] Uploaded ${t.title} (${(s.size / 1024 / 1024).toFixed(1)} MB)`);
      }
    } catch (err) {
      console.error(`Error uploading ${t.title}:`, err);
      errors++;
    }
  }

  // Run in chunks
  for (let i = 0; i < tracks.length; i += CONCURRENCY) {
    const chunk = tracks.slice(i, i + CONCURRENCY);
    await Promise.all(chunk.map((t, idx) => uploadOne(t, i + idx)));
  }

  console.log(`\nUpload complete! Uploaded: ${uploaded}, Skipped (already exists): ${skipped}, Errors: ${errors}`);
}

main().catch(console.error);
