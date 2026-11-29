import { ForbiddenState } from "@/components/shared/forbidden-state";
import { WebsiteStudioEditor } from "@/components/website/website-studio-editor";
import { hasPermission } from "@/lib/auth/permissions";
import { requireActor } from "@/lib/auth/session";
import { getDb } from "@/lib/db/client";
import {
  getOrCreateWebsite,
  getWebsiteStats,
  listWebsiteEditorAlbums,
  listWebsiteEditorServices,
  listWebsiteLeads,
} from "@/lib/services/website-service";

export const dynamic = "force-dynamic";

export const metadata = { title: "Website Studio" };

export default async function WebsiteStudioPage() {
  const actor = await requireActor();
  if (!hasPermission(actor.permissions, "settings.manage")) {
    return (
      <ForbiddenState description="Chỉ người có quyền quản lý cấu hình mới được sửa Website Studio." />
    );
  }

  const db = getDb();
  const website = getOrCreateWebsite(
    db,
    actor.tenantId,
    actor.tenantSlug,
    actor.tenantName,
  );

  return (
    <div className="space-y-5 pb-10">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">Website Studio</h1>
        <p className="mt-1 text-sm text-muted-foreground">
          Tạo website riêng cho studio, giới thiệu album và nhận yêu cầu đặt lịch.
        </p>
      </div>
      <WebsiteStudioEditor
        config={website.config}
        template={website.template}
        slug={website.slug}
        enabled={website.enabled}
        albums={listWebsiteEditorAlbums(db, actor.tenantId)}
        services={listWebsiteEditorServices(db, actor.tenantId)}
        leads={listWebsiteLeads(db, actor.tenantId)}
        stats={getWebsiteStats(db, actor.tenantId)}
      />
    </div>
  );
}
