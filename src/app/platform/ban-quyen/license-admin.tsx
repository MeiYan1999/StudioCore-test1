"use client";

import { useCallback, useState } from "react";
import { toast } from "sonner";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

type AdminKeyRow = {
  id: string;
  code: string;
  hwid: string;
  isTest: boolean;
  note: string;
  state: "ok" | "expired" | "off";
  createdAt: number;
  expiresAt: number | null;
  devices: { hardwareId: string; name: string; lastSeenAt: number }[];
};

function fmtDate(ms: number | null): string {
  if (!ms) return "—";
  return new Date(ms).toLocaleString("vi-VN", {
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

async function copyText(text: string, label: string) {
  try {
    await navigator.clipboard.writeText(text);
    toast.success(`Đã copy ${label}`);
  } catch {
    toast.error("Không copy được — chọn và copy thủ công");
  }
}

function StateBadge({ state }: { state: AdminKeyRow["state"] }) {
  if (state === "ok") return <Badge tone="success">Hoạt động</Badge>;
  if (state === "expired") return <Badge tone="danger">Hết hạn</Badge>;
  return <Badge tone="neutral">Đã khóa</Badge>;
}

export function LicenseAdmin({ initial }: { initial: AdminKeyRow[] }) {
  const [keys, setKeys] = useState<AdminKeyRow[]>(initial);
  const [fCount, setFCount] = useState("1");
  const [fDays, setFDays] = useState("365");
  const [fHwid, setFHwid] = useState("");
  const [fNote, setFNote] = useState("");
  const [busy, setBusy] = useState(false);
  const [newCodes, setNewCodes] = useState<string[]>([]);

  const refresh = useCallback(async () => {
    const r = await fetch("/api/platform/licenses", { cache: "no-store" });
    const d = (await r.json()) as { ok: boolean; keys?: AdminKeyRow[] };
    if (d.ok && d.keys) setKeys(d.keys);
  }, []);

  async function createKeys() {
    if (!fHwid.trim()) {
      toast.error("Dán HWID (mã máy) của khách trước");
      return;
    }
    setBusy(true);
    try {
      const r = await fetch("/api/platform/licenses", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          count: Number(fCount) || 1,
          days: Number(fDays) || 0,
          hwid: fHwid,
          note: fNote,
        }),
      });
      const d = (await r.json()) as { ok: boolean; codes?: string[]; error?: string };
      if (d.ok && d.codes) {
        setNewCodes(d.codes);
        setFHwid("");
        toast.success(`Đã tạo ${d.codes.length} key`);
        await refresh();
      } else {
        toast.error(d.error ?? "Lỗi tạo key");
      }
    } finally {
      setBusy(false);
    }
  }

  async function createTestKeys() {
    setBusy(true);
    try {
      const r = await fetch("/api/platform/licenses", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          mode: "test",
          count: Number(fCount) || 1,
          note: fNote || "Key test 7 ngày",
        }),
      });
      const d = (await r.json()) as { ok: boolean; codes?: string[]; error?: string };
      if (d.ok && d.codes) {
        setNewCodes(d.codes);
        toast.success(`Đã tạo ${d.codes.length} key test 7 ngày (không khóa máy)`);
        await refresh();
      } else {
        toast.error(d.error ?? "Lỗi tạo key test");
      }
    } finally {
      setBusy(false);
    }
  }

  async function patch(id: string, body: Record<string, unknown>) {
    setBusy(true);
    try {
      const r = await fetch(`/api/platform/licenses/${id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });
      const d = (await r.json()) as { ok: boolean; error?: string };
      if (d.ok) await refresh();
      else toast.error(d.error ?? "Lỗi thao tác");
      return d.ok;
    } finally {
      setBusy(false);
    }
  }

  async function extend(id: string, days: number) {
    if (await patch(id, { action: "extend", days })) toast.success(`Đã gia hạn +${days} ngày`);
  }

  async function setExpiry(id: string) {
    const v = window.prompt("Ngày hết hạn (YYYY-MM-DD). Để TRỐNG = vĩnh viễn:", "2026-12-31");
    if (v === null) return;
    if (await patch(id, { action: "set_expiry", date: v.trim() })) toast.success("Đã đặt hạn");
  }

  async function setHwid(id: string, current: string) {
    const v = window.prompt("Dán HWID (mã máy) mới của khách:", current);
    if (v === null) return;
    if (await patch(id, { action: "set_hwid", hwid: v.trim() }))
      toast.success("Đã đổi HWID — khách mở app nhập lại key");
  }

  async function toggle(id: string) {
    if (await patch(id, { action: "toggle" })) toast.success("Đã đổi trạng thái khóa");
  }

  async function del(id: string) {
    if (!window.confirm("Xoá vĩnh viễn key này?")) return;
    setBusy(true);
    try {
      const r = await fetch(`/api/platform/licenses/${id}`, { method: "DELETE" });
      const d = (await r.json()) as { ok: boolean };
      if (d.ok) {
        toast.success("Đã xoá key");
        await refresh();
      }
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="space-y-6">
      <Card>
        <CardContent className="space-y-4 p-5">
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
            <div>
              <Label htmlFor="fCount" className="mb-1.5">
                Số lượng key
              </Label>
              <Input id="fCount" type="number" min={1} max={100} value={fCount} onChange={(e) => setFCount(e.target.value)} />
            </div>
            <div>
              <Label htmlFor="fDays" className="mb-1.5">
                Hạn (ngày, 0 = vĩnh viễn)
              </Label>
              <Input id="fDays" type="number" min={0} value={fDays} onChange={(e) => setFDays(e.target.value)} />
            </div>
            <div className="sm:col-span-2">
              <Label htmlFor="fHwid" className="mb-1.5">
                HWID — mã máy của khách (bắt buộc)
              </Label>
              <Input
                id="fHwid"
                value={fHwid}
                onChange={(e) => setFHwid(e.target.value)}
                placeholder="Khách mở app → màn nhập key → Sao chép MÃ MÁY (HWID) → gửi bạn"
                className="font-mono text-xs"
              />
            </div>
            <div>
              <Label htmlFor="fNote" className="mb-1.5">
                Ghi chú
              </Label>
              <Input id="fNote" value={fNote} onChange={(e) => setFNote(e.target.value)} placeholder="VD: Chị Lan – 0909…" />
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-3">
            <Button onClick={createKeys} disabled={busy}>
              + Tạo key
            </Button>
            <Button variant="secondary" onClick={createTestKeys} disabled={busy}>
              🧪 Tạo key test 7 ngày
            </Button>
            <Button variant="outline" onClick={() => void refresh()} disabled={busy}>
              ⟳ Làm mới danh sách
            </Button>
            <p className="text-xs text-muted-foreground">
              Key dạng <span className="font-mono">STUDIOCORE-XXXX-XXXX-XXXX-XXXX</span> — chỉ chạy trên đúng máy có HWID trên.
            </p>
          </div>
          {newCodes.length > 0 && (
            <div className="rounded-xl border border-border bg-surface p-3">
              <p className="mb-1 text-xs font-semibold text-muted-foreground">Key mới (bấm để copy):</p>
              {newCodes.map((c) => (
                <button
                  key={c}
                  type="button"
                  onClick={() => void copyText(c, c)}
                  className="block font-mono text-sm font-semibold text-primary hover:underline"
                >
                  {c}
                </button>
              ))}
            </div>
          )}
        </CardContent>
      </Card>

      <Card>
        <CardContent className="overflow-x-auto p-0">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-border text-left text-xs text-muted-foreground">
                <th className="px-4 py-3 font-semibold">Mã key</th>
                <th className="px-4 py-3 font-semibold">HWID đăng ký</th>
                <th className="px-4 py-3 font-semibold">Trạng thái</th>
                <th className="px-4 py-3 font-semibold">Hết hạn</th>
                <th className="px-4 py-3 font-semibold">Ghi chú</th>
                <th className="px-4 py-3 font-semibold">Thao tác</th>
              </tr>
            </thead>
            <tbody>
              {keys.length === 0 && (
                <tr>
                  <td colSpan={6} className="px-4 py-8 text-center text-muted-foreground">
                    Chưa có key nào — tạo key đầu tiên ở trên.
                  </td>
                </tr>
              )}
              {keys.map((k) => (
                <tr key={k.id} className="border-b border-border/60 align-top">
                  <td className="px-4 py-3">
                    <button
                      type="button"
                      onClick={() => void copyText(k.code, k.code)}
                      className="font-mono text-[13px] font-semibold text-primary hover:underline"
                      title="Bấm để copy"
                    >
                      {k.code}
                    </button>
                    {k.isTest ? <Badge tone="warning" className="ml-2 align-middle">TEST 7 NGÀY · không khóa máy</Badge> : null}
                    <p className="mt-0.5 text-[11px] text-muted-foreground">Tạo: {fmtDate(k.createdAt)}</p>
                  </td>
                  <td className="px-4 py-3">
                    {k.isTest ? (
                      <span className="text-xs text-muted-foreground">Mọi máy (key test)</span>
                    ) : (
                    <button
                      type="button"
                      onClick={() => void copyText(k.hwid, "HWID")}
                      className="font-mono text-[11px] text-foreground/80 hover:underline"
                      title={k.hwid}
                    >
                      {k.hwid.slice(0, 16)}…
                    </button>
                    )}
                    {k.devices
                      .filter((d) => d.hardwareId === k.hwid)
                      .map((d) => (
                        <p key={d.hardwareId} className="mt-1 text-[11px] text-muted-foreground">
                          {d.name || "Máy"} — hoạt động {fmtDate(d.lastSeenAt)}
                        </p>
                      ))}
                  </td>
                  <td className="px-4 py-3">
                    <StateBadge state={k.state} />
                  </td>
                  <td className="px-4 py-3">
                    {k.expiresAt ? fmtDate(k.expiresAt) : <b className="text-primary">Vĩnh viễn</b>}
                  </td>
                  <td className="max-w-[180px] px-4 py-3 text-xs text-muted-foreground">{k.note}</td>
                  <td className="px-4 py-3">
                    <div className="flex flex-wrap gap-1.5">
                      <Button size="sm" variant="outline" disabled={busy} onClick={() => void extend(k.id, 30)}>
                        +30d
                      </Button>
                      <Button size="sm" variant="outline" disabled={busy} onClick={() => void extend(k.id, 90)}>
                        +90d
                      </Button>
                      <Button size="sm" variant="outline" disabled={busy} onClick={() => void extend(k.id, 365)}>
                        +365d
                      </Button>
                      <Button size="sm" variant="outline" disabled={busy} onClick={() => void setExpiry(k.id)}>
                        Đặt hạn…
                      </Button>
                      {k.isTest ? null : (
                        <Button size="sm" variant="outline" disabled={busy} onClick={() => void setHwid(k.id, k.hwid)}>
                          Đổi HWID…
                        </Button>
                      )}
                      <Button size="sm" variant="ghost" disabled={busy} onClick={() => void toggle(k.id)}>
                        {k.state === "off" ? "Mở khóa" : "Khóa"}
                      </Button>
                      <Button
                        size="sm"
                        variant="ghost"
                        className="text-red-600"
                        disabled={busy}
                        onClick={() => void del(k.id)}
                      >
                        Xoá
                      </Button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </CardContent>
      </Card>
    </div>
  );
}
