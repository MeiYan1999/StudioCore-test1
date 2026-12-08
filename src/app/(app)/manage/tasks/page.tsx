import { ListToolbar } from "@/components/shared/list-toolbar";
import { notFound } from "next/navigation";
import { AuthorizationError, NotFoundError } from "@/lib/errors";
import { ClipboardList } from "lucide-react";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select } from "@/components/ui/select";
import { Button } from "@/components/ui/button";
import { PageHeader } from "@/components/shared/page-header";
import { ForbiddenState } from "@/components/shared/forbidden-state";
import { TaskBoard } from "@/components/tasks/task-board";
import { hasPermission } from "@/lib/auth/permissions";
import { requireActor } from "@/lib/auth/session";
import { getDb } from "@/lib/db/client";
import {
  getTaskDetail,
  listTaskAssignees,
  listTaskLinkOptions,
  listTasks,
} from "@/lib/services/task-service";
import {
  TASK_PRIORITIES,
  TASK_PRIORITY_META,
  TASK_STATUSES,
  TASK_STATUS_META,
} from "@/lib/tasks/constants";

export const dynamic = "force-dynamic";

export const metadata = { title: "Công việc" };

export default async function TasksPage({
  searchParams,
}: {
  searchParams: Promise<{
    taskId?: string;
    overdue?: string;
    q?: string;
    status?: string;
    priority?: string;
    assigneeId?: string;
    customerId?: string;
  }>;
}) {
  const actor = await requireActor();
  if (!hasPermission(actor.permissions, "tasks.view")) {
    return <ForbiddenState description="Vai trò của bạn không có quyền xem công việc." />;
  }
  const params = await searchParams;
  const db = getDb();
  let initialDetail = null;
  if (params.taskId) {
    try { initialDetail = getTaskDetail(db, actor, params.taskId); }
    catch (error) {
      if (error instanceof AuthorizationError || error instanceof NotFoundError) notFound();
      throw error;
    }
  }
  const tasks = listTasks(db, actor, params);
  const assignees = listTaskAssignees(db, actor);
  const linkOptions = listTaskLinkOptions(db, actor);
  const canManage = hasPermission(actor.permissions, "tasks.manage");
  const overdue = tasks.filter((task) => task.overdue).length;
  const defaultBranchId = actor.activeBranchId ?? actor.branches[0]?.id ?? "";

  return (
    <div>
      <PageHeader
        title="Công việc"
        description={`${tasks.length} task trong phạm vi xem · ${overdue} quá hạn. Board/list, assignee, deadline, comment và mention.`}
        actions={<ClipboardList className="h-5 w-5 text-muted-foreground" aria-hidden />}
      />
      <ListToolbar
        search={{ value: params.q ?? "", placeholder: "Tìm tiêu đề, mô tả..." }}
        filters={[
          { name: "status", label: "Trạng thái", value: params.status ?? "", options: TASK_STATUSES.map((s) => ({ value: s, label: TASK_STATUS_META[s].label })) },
          { name: "priority", label: "Ưu tiên", value: params.priority ?? "", options: TASK_PRIORITIES.map((p) => ({ value: p, label: TASK_PRIORITY_META[p].label })) },
          { name: "assigneeId", label: "Phụ trách", value: params.assigneeId ?? "", options: assignees.map((a) => ({ value: a.id, label: a.name })) },
          { name: "overdue", label: "Hạn xử lý", value: params.overdue ?? "", options: [{ value: "1", label: "Chỉ việc quá hạn" }] },
        ]}
        clearHref="/manage/tasks"
      />

      <TaskBoard selfId={actor.readOnly||actor.planLapsed ? "" : actor.staffId} key={params.taskId ?? ""} initialDetail={initialDetail}
        tasks={tasks}
        branches={actor.branches}
        assignees={assignees}
        orders={linkOptions.orders}
        customers={linkOptions.customers}
        albums={linkOptions.albums}
        defaultBranchId={defaultBranchId}
        defaultCustomerId={params.customerId}
        canManage={canManage}
      />
    </div>
  );
}
