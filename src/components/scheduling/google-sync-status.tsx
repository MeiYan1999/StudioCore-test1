"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";

type Status =
  | { connected: false }
  | { connected: true; canWrite: boolean; lastSyncedAt: number | null; lastError: string | null; realtime: boolean; paused?: boolean };

const time = new Intl.DateTimeFormat("vi-VN", { timeZone: "Asia/Ho_Chi_Minh", hour: "2-digit", minute: "2-digit", hour12: false });

export function GoogleSyncStatus({
  initial,
  canManage,
  retryAction,
}: {
  initial: Status;
  canManage: boolean;
  retryAction?: () => Promise<void>;
}) {
  const router = useRouter();
  const [status, setStatus] = useState<Status>(initial);
  const last = useRef(initial.connected ? initial.lastSyncedAt : null);

  useEffect(() => {
    let cancelled = false;
    async function poll() {
      if (document.visibilityState !== "visible") return;
      try {
        const response = await fetch("/api/calendar/google/status", { cache: "no-store" });
        if (!response.ok || cancelled) return;
        const next = (await response.json()) as Status;
        setStatus(next);
        const stamp = next.connected ? next.lastSyncedAt : null;
        if (stamp !== last.current) {
          last.current = stamp;
          router.refresh();
        }
      } catch {
        /* keep the last known state */
      }
    }
    const timer = window.setInterval(poll, 15_000);
    return () => {
      cancelled = true;
      window.clearInterval(timer);
    };
  }, [router]);

  if (!status.connected) return null;
  if (status.paused) {
    return (
      <p className="text-sm text-muted-foreground" role="status">
        Tạm dừng đồng bộ vì gói đã hết hạn.
      </p>
    );
  }
  if (!status.canWrite) {
    return (
      <p className="flex flex-wrap items-center gap-2 text-sm text-muted-foreground" role="status">
        Google Lịch đang ở chế độ chỉ xem.
        {canManage ? (
          <Button asChild variant="outline" size="sm">
            <a href="/api/calendar/google/connect?reconsent=1">Cấp quyền chỉnh sửa để đồng bộ hai chiều</a>
          </Button>
        ) : null}
      </p>
    );
  }
  return (
    <p className="flex flex-wrap items-center gap-2 text-sm text-muted-foreground" role="status">
      {status.lastError ? (
        <span className="text-[var(--negative)]">Lỗi đồng bộ: {status.lastError}</span>
      ) : status.lastSyncedAt ? (
        <span>Đã đồng bộ lúc {time.format(new Date(status.lastSyncedAt))}</span>
      ) : (
        <span>Đang đồng bộ…</span>
      )}
      {status.realtime ? <span>· thời gian thực</span> : null}
      {status.lastError && canManage && retryAction ? (
        <form action={retryAction}>
          <Button type="submit" variant="outline" size="sm">
            Thử lại
          </Button>
        </form>
      ) : null}
    </p>
  );
}
