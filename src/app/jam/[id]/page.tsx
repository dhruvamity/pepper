"use client";

import { useParams, useRouter } from "next/navigation";
import { useState } from "react";
import useSWR from "swr";
import { PersonAvatar } from "@/components/kit/avatar";
import { Button } from "@/components/kit/button";
import { Plate } from "@/components/kit/plate";
import { TopBar } from "@/components/nav/top-bar";
import { joinListeningJam, sendJamAction, setJamOpen, useJam } from "@/lib/client/jam";
import { HeadphonesIcon, SpeakerIcon, UsersIcon } from "@/components/icons";

export default function JamInvitePage() {
  const { id } = useParams<{ id: string }>();
  const router = useRouter();
  const room = useJam((s) => s.room);
  const uid = useJam((s) => s.uid);
  const { data, error, isLoading } = useSWR<{ host: string; count: number }>(`/api/jams/${id}`, { shouldRetryOnError: false });
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const join = async (mode: "remote" | "in-person") => {
    setBusy(true);
    setMessage("");
    try {
      await joinListeningJam(id, mode);
    } catch (err) {
      setMessage((err as Error).message);
    } finally {
      setBusy(false);
    }
  };
  const inThisJam = room?.id === id;
  const listening = inThisJam ? room.members.length : data?.count;

  return (
    <>
      <TopBar />
      <div className="mx-auto max-w-md px-3 py-6">
        <Plate hue="var(--color-accent)" glow={0.4} grain className="flex flex-col items-center gap-4 rounded-sheet px-6 py-8 text-center">
          {data && !inThisJam ? (
            <PersonAvatar name={data.host} size={76} className="ring-4 ring-sel" />
          ) : (
            <span className="grid h-[76px] w-[76px] place-items-center rounded-full bg-accent/15 text-accent">
              <UsersIcon size={34} />
            </span>
          )}
          <h1 className="text-balance text-3xl font-semibold tracking-tight">{inThisJam ? "You’re in this Jam" : data ? `Join ${data.host}’s Jam` : "Pepper Jam"}</h1>
          {listening !== undefined && !error && (
            <p className="inline-flex items-center gap-2 rounded-full bg-well px-3 py-1.5 text-[13px] font-semibold">
              <span aria-hidden className="relative h-2 w-2">
                <span className="absolute inset-0 animate-ping rounded-full bg-accent motion-reduce:animate-none" />
                <span className="absolute inset-0 rounded-full bg-accent" />
              </span>
              <span className="meta">Live · {listening} listening</span>
            </p>
          )}
          {inThisJam ? (
            <div className="w-full space-y-2">
              <Button variant="primary" size="lg" block onClick={() => setJamOpen(true)}>Open Jam</Button>
              <Button variant="ghost" size="lg" block onClick={() => router.push("/")}>Back to Home</Button>
            </div>
          ) : error ? (
            <p role="alert" className="text-sm text-subdued">{(error as Error).message}</p>
          ) : (
            <>
              {isLoading && <p className="text-sm text-subdued">Loading invite…</p>}
              {data && room && (
                <div className="w-full space-y-3 rounded-card bg-well p-4">
                  <p className="text-sm text-subdued">You’re in another Jam. Leave it to join this one.</p>
                  <Button
                    disabled={busy}
                    onClick={async () => {
                      setBusy(true);
                      await sendJamAction({ type: "leave" });
                      setBusy(false);
                    }}
                  >
                    {room.hostUid === uid ? "End current Jam" : "Leave current Jam"}
                  </Button>
                </div>
              )}
              {data && !room && (
                <div className="w-full space-y-3">
                  <p className="text-sm text-subdued">Join to control playback and add songs.</p>
                  <Button variant="primary" size="lg" block disabled={busy} onClick={() => void join("remote")} icon={<HeadphonesIcon size={18} />}>Listen on this device</Button>
                  <Button variant="ghost" size="lg" block disabled={busy} onClick={() => void join("in-person")} icon={<SpeakerIcon size={18} />}>Join in person</Button>
                </div>
              )}
              {message && <p role="alert" className="text-sm text-danger">{message}</p>}
            </>
          )}
        </Plate>
      </div>
    </>
  );
}
