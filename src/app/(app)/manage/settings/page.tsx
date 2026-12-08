import Link from "next/link";
import {
  ArrowLeft,
  Bell,
  BookOpen,
  Bot,
  Building,
  Building2,
  CalendarDays,
  ChevronRight,
  CreditCard,
  Database,
  DoorOpen,
  FileSpreadsheet,
  HardDrive,
  HelpCircle,
  KeyRound,
  MessageSquare,
  MonitorSmartphone,
  ShieldCheck,
  Settings2,
  Sparkles,
  Users,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { PageHeader } from "@/components/shared/page-header";
import { ForbiddenState } from "@/components/shared/forbidden-state";
import { hasPermission } from "@/lib/auth/permissions";
import { requireActor } from "@/lib/auth/session";

export const metadata = {
  title: "Danh mục quản lý - Cài đặt",
  description: "Trung tâm quản lý cấu hình studio, quyền hạn, chi nhánh, AI và tích hợp hệ thống.",
};

type SettingCategoryItem = {
  id: string;
  title: string;
  description: string;
  href: string;
  icon: typeof Building;
  iconBg: string;
  iconColor: string;
  badge?: string;
  external?: boolean;
};

export default async function SettingsHubPage() {
  const actor = await requireActor();
  const canManage =
    hasPermission(actor.permissions, "settings.manage") ||
    hasPermission(actor.permissions, "settings.view");

  if (!canManage) {
    return (
      <ForbiddenState description="Vai trò của bạn không có quyền truy cập Danh mục quản lý." />
    );
  }

  const categories: SettingCategoryItem[] = [
    {
      id: "messaging",
      title: "Cài đặt Tin nhắn",
      description: "Kết nối kênh Facebook Page, Zalo OA, Zalo Cá nhân và quản lý trang.",
      href: "/manage/settings/facebook",
      icon: MessageSquare,
      iconBg: "bg-blue-500/10 dark:bg-blue-500/20",
      iconColor: "text-blue-600 dark:text-blue-400",
    },
    {
      id: "studio",
      title: "Thông tin Studio",
      description: "Quản lý tên studio, logo, hotline, địa chỉ, subdomain riêng...",
      href: "/manage/settings/studio",
      icon: Building,
      iconBg: "bg-blue-500/10 dark:bg-blue-500/20",
      iconColor: "text-blue-600 dark:text-blue-400",
    },
    ...(hasPermission(actor.permissions, "settings.manage")
      ? [
          {
            id: "business-mode",
            title: "Mô hình vận hành",
            description:
              "Sắp xếp thanh công cụ theo nghiệp vụ studio, freelancer, makeup hoặc rental.",
            href: "/manage/settings/mode",
            icon: Settings2,
            iconBg: "bg-violet-500/10 dark:bg-violet-500/20",
            iconColor: "text-violet-600 dark:text-violet-400",
          },
        ]
      : []),
    {
      id: "roles",
      title: "Nhóm quyền & Vai trò",
      description: "Quản lý các nhóm quyền truy cập, phân quyền chi tiết cho nhân sự.",
      href: "/manage/settings/roles",
      icon: ShieldCheck,
      iconBg: "bg-indigo-500/10 dark:bg-indigo-500/20",
      iconColor: "text-indigo-600 dark:text-indigo-400",
    },
    {
      id: "users",
      title: "Người dùng hệ thống",
      description: "Danh sách tài khoản đăng nhập, trạng thái hoạt động và mật khẩu.",
      href: "/manage/settings/users",
      icon: Users,
      iconBg: "bg-cyan-500/10 dark:bg-cyan-500/20",
      iconColor: "text-cyan-600 dark:text-cyan-400",
    },
    {
      id: "branches",
      title: "Danh sách chi nhánh",
      description: "Quản lý các cơ sở studio, chi nhánh hoạt động và cấu hình riêng.",
      href: "/manage/settings/branches",
      icon: Building2,
      iconBg: "bg-amber-500/10 dark:bg-amber-500/20",
      iconColor: "text-amber-600 dark:text-amber-400",
    },
    {
      id: "rooms",
      title: "Phòng chụp chuyên biệt",
      description: "Thiết lập các phòng chụp, studio concept và phân bổ lịch chụp.",
      href: "/manage/settings/rooms",
      icon: DoorOpen,
      iconBg: "bg-teal-500/10 dark:bg-teal-500/20",
      iconColor: "text-teal-600 dark:text-teal-400",
    },
    {
      id: "drive",
      title: "Kết nối Google Drive",
      description: "Kho lưu trữ dữ liệu studio: ảnh chụp, Google API Key, quét thư mục...",
      href: "/manage/settings/integrations",
      icon: HardDrive,
      iconBg: "bg-sky-500/10 dark:bg-sky-500/20",
      iconColor: "text-sky-600 dark:text-sky-400",
    },
    {
      id: "backup",
      title: "Sao lưu & Khôi phục",
      description: "Tải bản sao lưu toàn bộ dữ liệu studio hàng ngày (JSON backup).",
      href: "/api/exports/demo-backup",
      icon: Database,
      iconBg: "bg-violet-500/10 dark:bg-violet-500/20",
      iconColor: "text-violet-600 dark:text-violet-400",
      external: true,
    },
    {
      id: "ai",
      title: "Quản lý AI (API Keys & Tính năng)",
      description: "Pool API Key dùng chung + auto-fallback,...",
      href: "/manage/settings/ai",
      icon: KeyRound,
      iconBg: "bg-blue-500/10 dark:bg-blue-500/20",
      iconColor: "text-blue-600 dark:text-blue-400",
    },
    {
      id: "ai-assistant",
      title: "Trợ lý AI soạn tin",
      description: "Bật/tắt bản nháp từ agent bên ngoài, webhook gom cụm và khóa draft_writer.",
      href: "/manage/settings/ai-assistant",
      icon: Bot,
      iconBg: "bg-indigo-500/10 dark:bg-indigo-500/20",
      iconColor: "text-indigo-600 dark:text-indigo-400",
    },
    {
      id: "billing",
      title: "Quản lý gói cước & Nâng cấp",
      description: "Xem hạn dùng, nâng cấp gói Cơ bản, Pro, Doanh nghiệp tự động qua VietQR.",
      href: "/manage/settings/billing",
      icon: Sparkles,
      iconBg: "bg-amber-500/10 dark:bg-amber-500/20",
      iconColor: "text-amber-600 dark:text-amber-400",
    },
    {
      id: "payments",
      title: "Kết nối SePay (Biến động số dư)",
      description: "Nhận biến động số dư ngân hàng qua SePay Webhook tự động.",
      href: "/manage/settings/sepay",
      icon: CreditCard,
      iconBg: "bg-emerald-500/10 dark:bg-emerald-500/20",
      iconColor: "text-emerald-600 dark:text-emerald-400",
    },
    {
      id: "sessions",
      title: "Phiên đăng nhập & Thiết bị",
      description: "Theo dõi các thiết bị đang đăng nhập, thu hồi phiên làm việc từ xa.",
      href: "/manage/settings/sessions",
      icon: MonitorSmartphone,
      iconBg: "bg-rose-500/10 dark:bg-rose-500/20",
      iconColor: "text-rose-600 dark:text-rose-400",
    },
    {
      id: "calendar",
      title: "Đồng bộ Google Calendar",
      description: "Xem sự kiện Google trong Lịch chụp và đăng ký lịch StudioCore qua iCal.",
      href: "/manage/calendar",
      icon: CalendarDays,
      iconBg: "bg-blue-500/10 dark:bg-blue-500/20",
      iconColor: "text-blue-600 dark:text-blue-400",
    },
    {
      id: "excel",
      title: "Khởi tạo & Xuất dữ liệu Excel",
      description: "Xuất dữ liệu danh sách khách hàng, đơn hàng, hóa đơn kế toán.",
      href: "/api/exports/customers?format=csv",
      icon: FileSpreadsheet,
      iconBg: "bg-emerald-500/10 dark:bg-emerald-500/20",
      iconColor: "text-emerald-600 dark:text-emerald-400",
      external: true,
    },
    {
      id: "notifications",
      title: "Thông báo đẩy (Web Push)",
      description: "Bật thông báo trên điện thoại / desktop để nhận tin nhắn, đơn mới, lịch chụp...",
      href: "/manage/settings/notifications",
      icon: Bell,
      iconBg: "bg-blue-500/10 dark:bg-blue-500/20",
      iconColor: "text-blue-600 dark:text-blue-400",
    },
  ];

  const groupOf: Record<string, string> = {
    studio: "Studio",
    "business-mode": "Studio",
    branches: "Studio",
    rooms: "Studio",
    users: "Tài khoản & quyền",
    roles: "Tài khoản & quyền",
    sessions: "Tài khoản & quyền",
    payments: "Thanh toán",
    messaging: "Kênh liên lạc",
    notifications: "Kênh liên lạc",
    ai: "AI",
    "ai-assistant": "AI",
    drive: "Tích hợp",
    calendar: "Tích hợp",
    billing: "Gói dịch vụ",
    backup: "Dữ liệu",
    excel: "Dữ liệu",
  };
  const order = ["Studio", "Tài khoản & quyền", "Thanh toán", "Kênh liên lạc", "AI", "Tích hợp", "Gói dịch vụ", "Dữ liệu"];
  const grouped = order
    .map((label) => ({ label, items: categories.filter((item) => groupOf[item.id] === label) }))
    .filter((group) => group.items.length > 0);

  return (
    <>
      <PageHeader
        title="Cài đặt"
        description="Cấu hình studio, tài khoản, kênh liên lạc, AI và tích hợp. Cài đặt nhân sự (chấm công, lương, thưởng phạt, hoa hồng) nằm ở mục Nhân sự và Tài chính."
        actions={
          <>
            <Button asChild variant="outline" size="sm">
              <Link href="/guide" target="_blank">
                <BookOpen className="h-3.5 w-3.5" aria-hidden="true" />
                Hướng dẫn sử dụng
              </Link>
            </Button>
            <Button asChild variant="outline" size="sm">
              <Link href="/contact" target="_blank">
                <HelpCircle className="h-3.5 w-3.5" aria-hidden="true" />
                Yêu cầu hỗ trợ
              </Link>
            </Button>
          </>
        }
      />
      <div className="space-y-8">
        {grouped.map((group) => (
          <section key={group.label} aria-labelledby={`settings-${group.label}`}>
            <h2 id={`settings-${group.label}`} className="mb-2 text-base font-semibold">
              {group.label}
            </h2>
            <ul className="divide-y divide-[var(--rule)] border-y border-[var(--rule)]">
              {group.items.map((item) => (
                <li key={item.id}>
                  <Link
                    href={item.href}
                    {...(item.external ? { target: "_blank", download: true, prefetch: false } : {})}
                    className="flex items-center justify-between gap-4 py-3 hover:bg-[var(--raised)]"
                  >
                    <div className="min-w-0">
                      <p className="text-sm font-medium">{item.title}</p>
                      <p className="mt-0.5 text-xs text-muted-foreground">{item.description}</p>
                    </div>
                    <ChevronRight className="h-4 w-4 shrink-0 text-muted-foreground" aria-hidden="true" />
                  </Link>
                </li>
              ))}
            </ul>
          </section>
        ))}
      </div>
    </>
  );
}
