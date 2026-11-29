import { ForbiddenState } from "@/components/shared/forbidden-state";
import { CodeFilterTool } from "@/components/photos/code-filter-tool";
import { hasPermission } from "@/lib/auth/permissions";
import { requireActor } from "@/lib/auth/session";
import { getDb } from "@/lib/db/client";
import { albumFilterOptions } from "@/lib/services/album-service";
import { getAlbumFilterSource } from "@/lib/services/photo-filter-service";

export const dynamic = "force-dynamic";

export const metadata = {
  title: "Lọc ảnh khách chọn — StudioCore",
};

type SearchParams = { q?: string; albumId?: string };

export default async function PhotosFilterPage({
  searchParams,
}: {
  searchParams: Promise<SearchParams>;
}) {
  const actor = await requireActor();
  if (!hasPermission(actor.permissions, "albums.view")) {
    return (
      <ForbiddenState description="Vai trò của bạn không có quyền lọc ảnh khách chọn." />
    );
  }
  const params = await searchParams;
  const db = getDb();
  const options = albumFilterOptions(db, actor);

  const selectedAlbumId =
    params.albumId ||
    (options.albums.length > 0 ? options.albums[0]?.id ?? "" : "");

  let source = null;
  if (selectedAlbumId) {
    try {
      source = getAlbumFilterSource(db, actor, selectedAlbumId);
    } catch {
      // Bỏ qua nếu không tải được album mặc định
    }
  }

  return (
    <div className="space-y-6 pb-12">
      <CodeFilterTool
        albumId={source?.albumId}
        albumTitle={source?.title}
        albumFiles={source?.albumFiles ?? []}
        initialCodes={source?.selectedCodes ?? []}
        albumsList={options.albums}
      />

    </div>
  );
}
