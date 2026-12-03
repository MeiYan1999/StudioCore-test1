import Link from "next/link";
import { ArrowLeft, KeyRound } from "lucide-react";
import { BrandIcon } from "@/components/brand/brand-logo";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { ForbiddenState } from "@/components/shared/forbidden-state";
import { hasPermission } from "@/lib/auth/permissions";
import { requireActor } from "@/lib/auth/session";
import { logoutAction } from "@/lib/auth/actions";
import { listKeysForAdmin } from "@/lib/license/service";
import { LicenseAdmin } from "./license-admin";

export const dynamic = "force-dynamic";

export const metadata = {
  title: "Bản quyền phần mềm — StudioCore Platform",
  robots: { index: false, follow: false },
};

export default async function LicensePage() {
  const actor = await requireActor();
  if (!hasPermission(actor.permissions, "tenants.manage")) {
    return (
      <div className="mx-auto max-w-3xl px-4 py-10">
        <ForbiddenState description="Chỉ platform admin được truy cập khu vực quản lý bản quyền." />
      </div>
    );
  }

  const keys = listKeysForAdmin();

  return (
    <div className="min-h-screen bg-background">
      <header className="border-b border-border bg-surface">
        <div className="mx-auto flex max-w-[1360px] flex-wrap items-center justify-between gap-3 px-4 py-3 sm:px-6">
          <div className="flex items-center gap-2.5">
            <BrandIcon />
            <div>
              <p className="text-sm font-semibold">StudioCore SuperAdmin</p>
              <p className="text-[11px] text-muted-foreground">
                Bản quyền app desktop · {actor.staffName}
              </p>
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <Button asChild variant="outline" size="sm">
              <Link href="/platform">
                <ArrowLeft className="mr-1.5 h-3.5 w-3.5" aria-hidden />
                Quản trị nền tảng
              </Link>
            </Button>
            <Button asChild variant="outline" size="sm">
              <Link href="/">Xem website</Link>
            </Button>
            <form action={logoutAction}>
              <Button type="submit" variant="ghost" size="sm">
                Đăng xuất
              </Button>
            </form>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-[1360px] px-4 py-8 sm:px-6">
        <div className="mb-6">
          <Badge tone="info">
            <KeyRound className="mr-1 h-3.5 w-3.5" aria-hidden />
            StudioCore Album · key gắn cứng 1 HWID
          </Badge>
          <h1 className="mt-2 text-2xl font-bold tracking-tight">Bản quyền phần mềm</h1>
          <p className="mt-1 text-sm text-muted-foreground">
            Tạo key theo mã máy (HWID) khách gửi, gia hạn, đổi máy, khóa và xuất key cho app desktop StudioCore Album.
          </p>
        </div>
        <LicenseAdmin initial={keys} />
      </main>
    </div>
  );
}
