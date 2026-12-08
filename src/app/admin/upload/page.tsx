"use client";

import Link from "next/link";
import { useRef, useState } from "react";
import { useSWRConfig } from "swr";
import { cleanMeta, TrackForm } from "@/components/admin/track-form";
import { EditIcon, MusicNoteIcon, RetryIcon } from "@/components/icons";
import { Button, buttonClass } from "@/components/kit/button";
import { UploadQueue, UploadRow, DropZone } from "@/components/kit/widgets/upload-queue";
import { queueTotals, UPLOAD_STAGES, uploadStages } from "@/lib/admin-metrics";
import { addFiles, upload, uploadAllReady, useUploads, type UploadItem } from "@/lib/client/upload/queue";
import { toast } from "@/lib/client/toast";
import { formatBytes, formatDuration } from "@/lib/util";

const STATUS: Record<UploadItem["status"], string> = {
  queued: "Waiting…",
  reading: "Reading tags & artwork…",
  analyzing: "Analysing audio (tempo, energy)…",
  ready: "Ready to upload",
  uploading: "Uploading",
  saving: "Saving to library…",
  done: "Added to library",
  duplicate: "Already in library",
  error: "Failed",
};

function Tag({ children, strong }: { children: React.ReactNode; strong?: boolean }) {
  return <span className={`inline-flex items-center rounded-full px-2 py-0.5 text-[11px] shadow-[inset_0_0_0_1px_var(--color-hair)] ${strong ? "bg-sel font-semibold text-essential" : "bg-well text-subdued"}`}>{children}</span>;
}

function Row({ it, onUploaded }: { it: UploadItem; onUploaded: () => void }) {
  const [open, setOpen] = useState(false);
  const update = useUploads((s) => s.update);
  const remove = useUploads((s) => s.remove);
  const m = it.meta;
  const busy = it.status === "uploading" || it.status === "saving";
  const waiting = it.status === "ready" || it.status === "error";
  const name = m?.title ?? it.file.name;
  const stages = uploadStages({ status: it.status, progress: it.progress, hasMeta: Boolean(it.meta), hashed: Boolean(it.sha256) });
  const status =
    it.status === "error"
      ? (it.error ?? STATUS.error)
      : it.status === "duplicate"
        ? `${STATUS.duplicate}${it.duplicateOf ? ` (“${it.duplicateOf}”)` : ""}`
        : it.status === "uploading"
          ? `${STATUS.uploading} ${Math.round(it.progress * 100)}% of ${formatBytes(it.file.size)}`
          : STATUS[it.status];

  return (
    <UploadRow
      art={
        <div className="relative h-20 w-20 shrink-0 overflow-hidden rounded-cover bg-well shadow-[inset_0_0_0_1px_var(--color-hair)]">
          {it.cover ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={it.cover.previewUrl} alt="" className="h-full w-full object-cover" />
          ) : (
            <div aria-hidden className="grid h-full place-items-center text-subdued">
              <MusicNoteIcon size={24} />
            </div>
          )}
          {it.cover && <span className="absolute bottom-1 left-1 h-3 w-3 rounded-full ring-2 ring-black/40" style={{ backgroundColor: it.cover.color }} title={`Accent colour ${it.cover.color}`} />}
        </div>
      }
      name={name}
      detail={
        <>
          {m?.subtitle && <div className="truncate text-xs text-subdued">{m.subtitle}</div>}
          <div className="truncate text-sm text-subdued">{m ? m.artists.join(", ") : <span className="meta">{formatBytes(it.file.size)}</span>}</div>
          {m && (
            <div className="truncate text-xs text-subdued">
              {m.album}
              {m.year ? ` · ${m.year}` : ""}
            </div>
          )}
        </>
      }
      tags={
        m || it.draft ? (
          <>
            {m?.genres.map((g) => <Tag key={g}>{g}</Tag>)}
            {it.draft?.durationMs ? (
              <Tag>
                <span className="meta">{formatDuration(it.draft.durationMs)}</span>
              </Tag>
            ) : null}
            <Tag>
              <span className="meta">{formatBytes(it.file.size)}</span>
            </Tag>
            {it.draft?.format.bitrate ? (
              <Tag>
                <span className="meta">{Math.round(it.draft.format.bitrate / 1000)} kbps</span>
              </Tag>
            ) : null}
            {it.features?.bpm ? (
              <Tag>
                <span className="meta">{it.features.bpm} BPM</span>
              </Tag>
            ) : null}
            {it.features ? <Tag>Energy {Math.round(it.features.energy * 100)}</Tag> : null}
            {it.lyrics ? <Tag strong>{it.lyrics.synced?.length ? "Synced lyrics" : "Lyrics"}</Tag> : null}
            {m?.label ? <Tag>{m.label}</Tag> : null}
            {it.provider ? <Tag strong>→ {it.provider}</Tag> : null}
          </>
        ) : undefined
      }
      stages={UPLOAD_STAGES.map((stage, i) => ({ name: stage, state: stages[i] }))}
      status={status}
      tone={it.status === "done" ? "done" : it.status === "duplicate" ? "warning" : it.status === "error" ? "danger" : "quiet"}
      progress={it.status === "uploading" ? it.progress : undefined}
      warnings={it.status === "done" ? undefined : it.warnings}
      onRemove={busy ? undefined : () => remove(it.id)}
      actions={
        <>
          {it.status === "done" && it.trackId && (
            <>
              <Link href={`/track/${it.trackId}`} className={buttonClass({ variant: "ghost", size: "sm" })}>
                Open song
              </Link>
              <Link href={`/admin/library?edit=${it.trackId}`} className={buttonClass({ variant: "ghost", size: "sm" })}>
                Edit
              </Link>
            </>
          )}
          {m && waiting && (
            <Button size="sm" variant="ghost" aria-expanded={open} icon={<EditIcon size={13} />} onClick={() => setOpen(!open)}>
              {open ? "Done editing" : "Edit details"}
            </Button>
          )}
          {waiting && it.sha256 && (
            <Button size="sm" icon={it.status === "error" ? <RetryIcon size={13} /> : undefined} onClick={() => upload(it.id, onUploaded)}>
              {it.status === "error" ? "Retry" : "Upload"}
            </Button>
          )}
        </>
      }
    >
      {open && m && (
        <>
          <TrackForm value={m} onChange={(v) => update(it.id, { meta: v })} />
          <p className="mt-3 text-xs text-subdued">
            Preview of what will be saved: {cleanMeta(m).title} — {cleanMeta(m).artists.join(", ")}
          </p>
        </>
      )}
    </UploadRow>
  );
}

function Option({ label, checked, onChange }: { label: string; checked: boolean; onChange: (on: boolean) => void }) {
  return (
    <label className="flex items-center gap-3 py-1 text-sm">
      <input type="checkbox" role="switch" className="switch" checked={checked} onChange={(e) => onChange(e.target.checked)} />
      {label}
    </label>
  );
}

export default function UploadPage() {
  const { mutate } = useSWRConfig();
  const onUploaded = () => {
    void mutate("/api/catalog");
    void mutate("/api/home");
  };
  const items = useUploads((s) => s.items);
  const autoUpload = useUploads((s) => s.autoUpload);
  const enrichLyrics = useUploads((s) => s.enrichLyrics);
  const enrichImages = useUploads((s) => s.enrichImages);
  const setOpts = useUploads((s) => s.set);
  const clearFinished = useUploads((s) => s.clearFinished);
  const fileRef = useRef<HTMLInputElement>(null);
  const folderRef = useRef<HTMLInputElement>(null);
  const totals = queueTotals(items.map((i) => ({ status: i.status, progress: i.progress, size: i.file.size })));
  const ready = items.filter((i) => i.status === "ready").length;
  const take = (files: FileList | File[] | null) => {
    if (!files?.length) return;
    const r = addFiles(files, onUploaded);
    if (!r.audio) toast("No audio files found in that selection", "error");
  };
  const picked = (e: React.ChangeEvent<HTMLInputElement>) => {
    take(e.target.files);
    e.target.value = "";
  };

  return (
    <div className="px-4 pb-6 sm:px-6">
      <UploadQueue
        title="Upload music"
        summary={
          items.length
            ? {
                overall: totals.overall,
                size: formatBytes(totals.bytes),
                totals: [
                  { label: "Queued", value: totals.queued },
                  { label: "Uploading", value: totals.uploading },
                  { label: "Done", value: totals.done },
                  { label: "Failed", value: totals.failed, danger: true },
                ],
              }
            : null
        }
        actions={
          <>
            {ready > 0 && (
              <Button size="sm" onClick={() => uploadAllReady(onUploaded)}>
                Upload {ready} ready
              </Button>
            )}
            {totals.done + totals.duplicate > 0 && (
              <Button size="sm" variant="ghost" onClick={clearFinished}>
                Clear finished
              </Button>
            )}
          </>
        }
        zone={
          <DropZone
            onFiles={take}
            title="Drop music here"
            hint={
              <>
                MP3, M4A, FLAC, OGG, OPUS or WAV. Title, artists, album, cover art, genre, year, label and embedded lyrics are read from the file automatically. Drop matching
                <code className="meta mx-1 text-essential">.lrc</code>files or <code className="meta mx-1 text-essential">cover.jpg</code> alongside to add synced lyrics or artwork.
              </>
            }
          >
            <Button variant="primary" onClick={() => fileRef.current?.click()}>
              Choose files
            </Button>
            <Button variant="ghost" onClick={() => folderRef.current?.click()}>
              Choose a folder
            </Button>
            <input ref={fileRef} type="file" multiple accept="audio/*,.mp3,.m4a,.flac,.ogg,.opus,.wav,.aac,.lrc,image/*" className="hidden" data-testid="file-input" onChange={picked} />
            <input ref={folderRef} type="file" multiple className="hidden" {...({ webkitdirectory: "", directory: "" } as Record<string, string>)} onChange={picked} />
          </DropZone>
        }
        options={
          <div className="flex flex-wrap gap-x-6 gap-y-1">
            <Option label="Upload automatically after reading" checked={autoUpload} onChange={(on) => setOpts({ autoUpload: on })} />
            <Option label="Find synced lyrics (LRCLIB)" checked={enrichLyrics} onChange={(on) => setOpts({ enrichLyrics: on })} />
            <Option label="Find artist photos (Deezer)" checked={enrichImages} onChange={(on) => setOpts({ enrichImages: on })} />
          </div>
        }
      >
        {items.length > 0 && (
          <ul aria-label="Upload queue" className="grid grid-cols-1 gap-3 lg:grid-cols-2">
            {items.map((it) => (
              <Row key={it.id} it={it} onUploaded={onUploaded} />
            ))}
          </ul>
        )}
        {totals.duplicate > 0 && (
          <p className="text-xs text-subdued">
            {totals.duplicate} already in the library.
          </p>
        )}
      </UploadQueue>
    </div>
  );
}
