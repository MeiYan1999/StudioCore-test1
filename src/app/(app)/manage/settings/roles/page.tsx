import Link from "next/link";
import { ArrowLeft, ScrollText, ShieldCheck, Users } from "lucide-react";
import { updateRolePermissionsAction } from "@/lib/actions/staff-actions";
import { Alert } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { PageHeader } from "@/components/shared/page-header";
import { ForbiddenState } from "@/components/shared/forbidden-state";
import { SubmitButton } from "@/components/shared/submit-button";
import { hasPermission } from "@/lib/auth/permissions";
import {
  isRole,
  PERMISSION_GROUPS,
  PERMISSION_LABELS,
  ROLE_LABELS,
  STUDIO_PERMISSION_GROUPS,
} from "@/lib/auth/roles";
import { requireActor } from "@/lib/auth/session";
import { getDb } from "@/lib/db/client";
import { listRoleMatrix } from "@/lib/services/staff-service";

export const metadata = {
  title: "Vai trò & quyền",
};

const STUDIO_26_KEYS = new Set<string>(
  STUDIO_PERMISSION_GROUPS.flatMap(({ items }) => items.map(([permission]) => permission)),
);

const LEGACY_PERMISSION_GROUPS = PERMISSION_GROUPS.map(({ label, permissions }) => ({
  label: `StudioCore · ${label}`,
  items: permissions.flatMap((permission) =>
    permission === "tenants.manage"
      ? []
      : [[permission, PERMISSION_LABELS[permission]] as const],
  ),
}));

const TENANT_PERMISSION_GROUPS = [
  ...STUDIO_PERMISSION_GROUPS,
  ...LEGACY_PERMISSION_GROUPS,
];

const EDITABLE_PERMISSIONS = new Set<string>(
  TENANT_PERMISSION_GROUPS.flatMap(({ items }) => items.map(([permission]) => permission)),
);

export default async function RolesPage({
  searchParams,
}: {
  searchParams: Promise<{ saved?: string; error?: string }>;
}) {
  const actor = await requireActor();

  if (!hasPermission(actor.permissions, "vaitro.quanly")) {
    return (
      <ForbiddenState description="Bạn không có quyền quản lý vai trò và phân quyền." />
    );
  }

  const { saved, error } = await searchParams;
  const roles = listRoleMatrix(getDb(), actor);

  return (
    <div className="space-y-5">
      <PageHeader
        title="Vai trò & phân quyền"
        description="Phân quyền chi tiết 26 quyền Studio chia theo 8 nhóm nghiệp vụ. Mọi thay đổi được lưu theo tenant và kiểm tra lại ở server."
        actions={
          <Button asChild variant="outline" size="sm">
            <Link href="/manage/settings">
              <ArrowLeft className="h-4 w-4" aria-hidden />
              Cài đặt
            </Link>
          </Button>
        }
      />

      {/* Sub-navigation: Staff / Roles / Audit Log */}
      <nav aria-label="Điều hướng nhân sự và phân quyền" className="flex flex-wrap items-center gap-2">
        {hasPermission(actor.permissions, "staff.view") && (
          <Button asChild variant="outline" size="sm">
            <Link href="/manage/staff">
              <Users className="h-4 w-4" aria-hidden="true" />
              Nhân sự
            </Link>
          </Button>
        )}
        <Button asChild variant="primary" size="sm">
          <Link href="/manage/settings/roles" aria-current="page">
            <ShieldCheck className="h-4 w-4" aria-hidden="true" />
            Vai trò &amp; 26 quyền
          </Link>
        </Button>
        {hasPermission(actor.permissions, "nhatky.xem") && (
          <Button asChild variant="outline" size="sm">
            <Link href="/manage/activity-log">
              <ScrollText className="h-4 w-4" aria-hidden="true" />
              Nhật ký hoạt động
            </Link>
          </Button>
        )}
        <Badge tone="neutral" className="ml-auto">
          {STUDIO_PERMISSION_GROUPS.length} nhóm · {STUDIO_26_KEYS.size} quyền chuẩn Studio
        </Badge>
      </nav>

      {saved ? (
        <Alert tone="success">
          Đã cập nhật quyền cho{" "}
          {isRole(saved) ? ROLE_LABELS[saved] : "vai trò đã chọn"}.
        </Alert>
      ) : null}
      {error ? <Alert tone="danger">{error}</Alert> : null}

      <div className="grid gap-6 xl:grid-cols-2">
        {roles.map((role) => {
          const studioCount = role.permissions.filter((p) => STUDIO_26_KEYS.has(p)).length;
          const totalEditableCount = role.permissions.filter((p) =>
            EDITABLE_PERMISSIONS.has(p),
          ).length;

          return (
            <Card key={role.role}>
              <CardHeader>
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <CardTitle>{role.label}</CardTitle>
                  <div className="flex flex-wrap items-center gap-1.5">
                    <Badge tone={role.readOnly ? "neutral" : "info"}>
                      {role.readOnly
                        ? "Cố định"
                        : `${studioCount}/${STUDIO_26_KEYS.size} quyền Studio`}
                    </Badge>
                    {!role.readOnly && (
                      <Badge tone="neutral">{totalEditableCount} tổng</Badge>
                    )}
                  </div>
                </div>
                <CardDescription>{role.description}</CardDescription>
              </CardHeader>
              <CardContent>
                {role.readOnly ? (
                  <div className="rounded-lg bg-surface-muted p-4 text-sm text-muted-foreground">
                    {role.role === "owner"
                      ? "Chủ studio có toàn bộ 26/26 quyền nghiệp vụ trong tenant, trừ quản trị nền tảng. Vai trò này không thể chỉnh sửa."
                      : "Quản trị nền tảng chỉ quản lý vòng đời tenant và gói dịch vụ. Không truy cập dữ liệu nghiệp vụ mặc định."}
                  </div>
                ) : (
                  <form action={updateRolePermissionsAction} className="space-y-5">
                    <input type="hidden" name="role" value={role.role} />
                    {STUDIO_PERMISSION_GROUPS.map((group) => (
                      <fieldset key={group.label}>
                        <legend className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                          {group.label} ({group.items.length})
                        </legend>
                        <div className="mt-2 grid gap-2 sm:grid-cols-2">
                          {group.items.map(([permission, label]) => {
                            const id = `${role.role}-${permission}`;
                            return (
                              <label
                                key={permission}
                                htmlFor={id}
                                className="flex cursor-pointer items-start gap-2 rounded-lg border border-border px-3 py-2 text-sm hover:bg-surface-muted/50"
                              >
                                <input
                                  id={id}
                                  type="checkbox"
                                  name="permissions"
                                  value={permission}
                                  defaultChecked={role.permissions.includes(permission)}
                                  className="mt-1 h-4 w-4 rounded border-[var(--input-border)]"
                                />
                                <span>
                                  <span className="block text-foreground">{label}</span>
                                  <span className="block font-mono text-[11px] text-muted-foreground">
                                    {permission}
                                  </span>
                                </span>
                              </label>
                            );
                          })}
                        </div>
                      </fieldset>
                    ))}

                    <details className="rounded-xl border border-border bg-surface-muted/30 p-3">
                      <summary className="cursor-pointer text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                        Quyền mở rộng StudioCore ({LEGACY_PERMISSION_GROUPS.reduce((s, g) => s + g.items.length, 0)})
                      </summary>
                      <div className="mt-3 space-y-4">
                        {LEGACY_PERMISSION_GROUPS.map((group) => (
                          <fieldset key={group.label}>
                            <legend className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                              {group.label}
                            </legend>
                            <div className="mt-2 grid gap-2 sm:grid-cols-2">
                              {group.items.map(([permission, label]) => {
                                const id = `${role.role}-${permission}`;
                                return (
                                  <label
                                    key={permission}
                                    htmlFor={id}
                                    className="flex cursor-pointer items-start gap-2 rounded-lg border border-border bg-surface px-3 py-2 text-sm"
                                  >
                                    <input
                                      id={id}
                                      type="checkbox"
                                      name="permissions"
                                      value={permission}
                                      defaultChecked={role.permissions.includes(permission)}
                                      className="mt-1 h-4 w-4 rounded border-[var(--input-border)]"
                                    />
                                    <span>
                                      <span className="block text-foreground">{label}</span>
                                      <span className="block font-mono text-[11px] text-muted-foreground">
                                        {permission}
                                      </span>
                                    </span>
                                  </label>
                                );
                              })}
                            </div>
                          </fieldset>
                        ))}
                      </div>
                    </details>

                    <div className="flex justify-end">
                      <SubmitButton pendingLabel="Đang lưu quyền...">
                        Lưu quyền
                      </SubmitButton>
                    </div>
                  </form>
                )}
              </CardContent>
            </Card>
          );
        })}
      </div>
    </div>
  );
}
