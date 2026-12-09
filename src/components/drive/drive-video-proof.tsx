"use client";

import { useEffect, useRef, useState } from "react";
import { Trash2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { formatVideoTime } from "@/lib/drive/video-time";
import type { DriveVideoComment } from "@/lib/services/drive-video-comments";

const endpoint = "/api/g/video-comment";

async function readComments(response: Response): Promise<DriveVideoComment[]> {
  const data = await response.json().catch(() => null);
  if (!response.ok || !data) throw new Error(data?.error ?? "Không tải được bình luận video.");
  return data.comments;
}

export function DriveVideoProof({ slug, videoId, url }: { slug: string; videoId: string; url: string }) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const [comments, setComments] = useState<DriveVideoComment[] | null>(null);
  const [error, setError] = useState("");
  const [draft, setDraft] = useState("");
  const [time, setTime] = useState(0);
  const [ready, setReady] = useState(false);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    const controller = new AbortController();
    fetch(`${endpoint}?${new URLSearchParams({ slug, videoId })}`, { signal: controller.signal })
      .then(readComments)
      .then(setComments)
      .catch((reason: Error) => {
        if (!controller.signal.aborted) setError(reason.message);
      });
    return () => controller.abort();
  }, [slug, videoId]);

  async function write(method: "POST" | "DELETE", atSeconds: number, body: string, commentId?: string) {
    setBusy(true);
    try {
      const response = await fetch(endpoint, {
        method,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ slug, videoId, atSeconds, body, commentId }),
      });
      setComments(await readComments(response));
      if (method === "POST") setDraft("");
    } catch (reason) {
      toast.error(reason instanceof Error ? reason.message : "Không lưu được bình luận video.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="absolute inset-0 flex min-h-0 flex-col gap-2 px-12 pb-14 sm:flex-row sm:gap-4">
      <div className="flex min-h-0 min-w-0 flex-1 items-center justify-center">
        <video
          ref={videoRef}
          src={url}
          controls
          playsInline
          preload="metadata"
          onLoadedMetadata={() => setReady(true)}
          onTimeUpdate={(event) => setTime(event.currentTarget.currentTime)}
          className="max-h-full max-w-full"
        />
      </div>
      <section aria-label="Bình luận video" className="flex max-h-[55%] min-h-0 shrink-0 flex-col gap-2 overflow-auto rounded-lg bg-[var(--control)] p-3 text-sm text-white sm:max-h-full sm:w-60">
        <h2 className="font-semibold">Bình luận video</h2>
        {error ? <p role="alert">{error}</p> : comments === null ? <p>Đang tải…</p> : (
          <>
            {comments.length ? (
              <ul className="space-y-2">
                {comments.map((comment) => (
                  <li key={comment.id} className="flex min-w-0 items-start gap-2">
                    <button
                      type="button"
                      className="shrink-0 rounded bg-white/10 px-1.5 py-0.5 font-mono text-[var(--pill-info-fg)] hover:bg-white/20"
                      disabled={!ready}
                      aria-label={`Tua đến ${formatVideoTime(comment.atSeconds)}`}
                      onClick={() => {
                        if (videoRef.current) videoRef.current.currentTime = comment.atSeconds;
                      }}
                    >
                      {formatVideoTime(comment.atSeconds)}
                    </button>
                    <span className="min-w-0 flex-1 whitespace-pre-wrap break-words">{comment.body}</span>
                    <button
                      type="button"
                      aria-label={`Xóa bình luận: ${comment.body}`}
                      disabled={busy}
                      className="shrink-0 rounded p-1 text-white/65 hover:bg-white/20"
                      onClick={() => void write("DELETE", comment.atSeconds, comment.body, comment.id)}
                    >
                      <Trash2 className="size-3.5" aria-hidden />
                    </button>
                  </li>
                ))}
              </ul>
            ) : <p className="text-white/65">Chưa có bình luận.</p>}
            <form className="space-y-2" onSubmit={(event) => {
              event.preventDefault();
              if (videoRef.current && draft.trim() && ready && !busy) {
                void write("POST", videoRef.current.currentTime, draft.trim());
              }
            }}>
              <Textarea aria-label="Nội dung bình luận video" value={draft} onChange={(event) => setDraft(event.target.value)}
                maxLength={500} rows={2} className="min-h-12 bg-black/30 text-white" placeholder="Nhập bình luận" />
              <Button type="submit" size="sm" disabled={!ready || busy || !draft.trim()}>
                Gửi tại {formatVideoTime(time)}
              </Button>
            </form>
          </>
        )}
      </section>
    </div>
  );
}
