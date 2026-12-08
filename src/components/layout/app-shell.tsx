"use client";

import Link from "next/link";
import { usePathname, useSearchParams } from "next/navigation";
import { useRef, useState } from "react";
import {
  Banknote,
  BarChart3,
  Bell,
  Boxes,
  BrainCircuit,
  Building2,
  CalendarDays,
  Camera,
  ChevronRight,
  ClipboardList,
  CreditCard,
  DoorOpen,
  FileText,
  Globe,
  HardDrive,
  Images,
  KeyRound,
  LayoutDashboard,
  ListFilter,
  LogOut,
  Megaphone,
  Menu,
  MessageSquare,
  MonitorSmartphone,
  Package,
  PackageOpen,
  Percent,
  Plug,
  ReceiptText,
  Scale,
  ScrollText,
  Settings,
  Settings2,
  ShieldCheck,
  Shirt,
  Ticket,
  UserCog,
  Users,
  UsersRound,
  Wallet,
  type LucideIcon,
} from "lucide-react";
import { logoutAction, switchBranchAction } from "@/lib/auth/actions";
import { markAllNotificationsReadAction } from "@/lib/actions/notification-actions";
import { cn, initials } from "@/lib/utils";
import { BrandIcon } from "@/components/brand/brand-logo";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
import {
  Tooltip,
  TooltipContent,
  TooltipProvider,
  TooltipTrigger,
} from "@/components/ui/tooltip";
import { ThemeToggle } from "./theme-toggle";

export type NavIcon =
  | "dashboard"
  | "customers"
  | "orders"
  | "services"
  | "vouchers"
  | "products"
  | "calendar"
  | "rooms"
  | "photos"
  | "drive"
  | "filter"
  | "ai"
  | "integrations"
  | "wardrobe"
  | "rentals"
  | "equipment"
  | "users"
  | "roles"
  | "sessions"
  | "finance"
  | "invoices"
  | "debts"
  | "commissions"
  | "payroll"
  | "reports"
  | "tasks"
  | "documents"
  | "campaigns"
  | "inbox"
  | "staff"
  | "audit"
  | "studio"
  | "website"
  | "branches"
  | "billing"
  | "settings";

export type NavItem = {
  href: string;
  label: string;
  icon: NavIcon;
  alsoActive?: string[];
};

export type NavGroup = {
  label: string;
  items: NavItem[];
};

export type NotificationView = {
  id: string;
  title: string;
  content: string;
  link: string | null;
  createdAtLabel: string;
  read: boolean;
};

export type ShellActor = {
  staffName: string;
  staffCode: string;
  staffEmail: string | null;
  roleLabel: string;
  tenantName: string;
  activeBranchId: string | null;
  isOwner: boolean;
  readOnly?: boolean;
  planLapsed?: boolean;
  canRenewPlan?: boolean;
  canChangePassword: boolean;
  branches: { id: string; name: string }[];
};

const ICONS: Record<NavIcon, LucideIcon> = {
  dashboard: LayoutDashboard,
  customers: UsersRound,
  orders: ReceiptText,
  services: Package,
  vouchers: Ticket,
  products: Boxes,
  calendar: CalendarDays,
  rooms: DoorOpen,
  photos: Images,
  drive: HardDrive,
  filter: ListFilter,
  ai: BrainCircuit,
  integrations: Plug,
  wardrobe: Shirt,
  rentals: PackageOpen,
  equipment: Camera,
  users: Users,
  roles: ShieldCheck,
  sessions: MonitorSmartphone,
  finance: Wallet,
  invoices: ReceiptText,
  debts: Scale,
  commissions: Percent,
  payroll: Banknote,
  reports: BarChart3,
  tasks: ClipboardList,
  documents: FileText,
  campaigns: Megaphone,
  inbox: MessageSquare,
  staff: UserCog,
  audit: ScrollText,
  studio: Settings2,
  website: Globe,
  branches: Building2,
  billing: CreditCard,
  settings: Settings,
};

const SEGMENT_LABELS: Record<string, string> = {
  manage: "Quản trị",
  dashboard: "Tổng quan",
  customers: "Khách hàng",
  orders: "Đơn hàng",
  services: "Dịch vụ",
  vouchers: "Voucher",
  products: "Sản phẩm",
  calendar: "Lịch chụp",
  rooms: "Phòng chụp",
  photos: "Album ảnh",
  albums: "Album",
  filter: "Lọc ảnh",
  notes: "Ghi chú ảnh",
  ai: "AI Hub",
  integrations: "Tích hợp",
  share: "PhotoShare",
  drive: "StudioCore Drive",
  finance: "Sổ quỹ",
  invoices: "Hoá đơn",
  debts: "Công nợ",
  commissions: "Hoa hồng",
  payroll: "Bảng lương",
  reports: "Báo cáo",
  tasks: "Công việc",
  documents: "Tài liệu",
  campaigns: "Chiến dịch",
  inbox: "Inbox",
  staff: "Nhân sự",
  attendance: "Chấm công",
  leave: "Nghỉ phép",
  audit: "Nhật ký",
  "activity-log": "Nhật ký hoạt động",
  studio: "Cài đặt studio",
  branches: "Chi nhánh",
  payments: "Thanh toán",
  sandbox: "Sandbox",
  wardrobe: "Kho trang phục",
  rentals: "Phiếu thuê",
  "makeup-jobs": "Job makeup",
  maintenance: "Bảo trì",
  kits: "Combo Kit",
  equipment: "Thiết bị",
  contract: "Hợp đồng",
  receipt: "Phiếu thu",
  billing: "Quản lý gói",
  settings: "Cài đặt",
  users: "Người dùng",
  roles: "Vai trò & quyền",
  sessions: "Phiên đăng nhập",
  forbidden: "Không có quyền",
  "website-studio": "Website Studio",
  "sepay": "SePay",
  "ai-assistant": "Trợ lý AI",
  "facebook": "Facebook & tin nhắn",
  "notifications": "Thông báo",
  "mode": "Chế độ kinh doanh",
  "fanpage": "Fanpage",
  "so-quy": "Sổ quỹ",
  "de-xuat": "Đề xuất báo giá",
  "hau-ky": "Hậu kỳ",
  "crm": "Kinh doanh",
  "check-in": "Check-in",
};

const DETAIL_PARENTS = new Set(["customers", "orders", "albums", "users"]);

function getBreadcrumbs(pathname: string): string[] {
  if (pathname === "/manage/dashboard") {
    return ["Tổng quan"];
  }

  const parts = pathname.split("/").filter(Boolean);
  const crumbs = parts[0] === "manage" ? parts.slice(1) : parts;
  return crumbs.map((part, index) => {
    const known = SEGMENT_LABELS[part];
    if (known) {
      return known;
    }
    if (part.length > 20 || DETAIL_PARENTS.has(crumbs[index - 1] ?? "")) {
      return "Chi tiết";
    }
    return part;
  });
}

function matchLength(pathname: string, prefix: string): number {
  return pathname === prefix || pathname.startsWith(`${prefix}/`) ? prefix.length : 0;
}

function activeHrefFor(pathname: string, nav: NavGroup[]): string | null {
  let best: { href: string; length: number } | null = null;
  for (const item of nav.flatMap((group) => group.items)) {
    const length = Math.max(matchLength(pathname, item.href), ...(item.alsoActive ?? []).map((prefix) => matchLength(pathname, prefix)));
    if (length > 0 && (!best || length > best.length)) best = { href: item.href, length };
  }
  return best?.href ?? null;
}

function BranchSwitcher({
  actor,
  compact = false,
}: {
  actor: ShellActor;
  compact?: boolean;
}) {
  const pathname = usePathname();
  const formRef = useRef<HTMLFormElement>(null);

  if (actor.branches.length === 0) {
    return (
      <span className="text-xs text-muted-foreground">Chưa gán chi nhánh</span>
    );
  }

  return (
    <form
      key={actor.activeBranchId ?? "all-branches"}
      ref={formRef}
      action={switchBranchAction}
      className="flex items-center gap-2"
    >
      <input type="hidden" name="returnTo" value={pathname} />
      <Building2
        className="h-4 w-4 shrink-0 text-muted-foreground"
        aria-hidden="true"
      />
      <label htmlFor={compact ? "branch-switcher-mobile" : "branch-switcher"} className="sr-only">
        Chọn chi nhánh
      </label>
      <select
        id={compact ? "branch-switcher-mobile" : "branch-switcher"}
        name="branchId"
        defaultValue={actor.activeBranchId ?? ""}
        onChange={() => formRef.current?.requestSubmit()}
        className={cn(
          "h-8 rounded-md border border-[var(--control)] bg-surface px-2 text-xs text-foreground focus-visible:ring-2 focus-visible:ring-[var(--focus)]",
          compact ? "w-full" : "w-36 sm:w-44",
        )}
      >
        {actor.isOwner ? <option value="">Tất cả chi nhánh</option> : null}
        {actor.branches.map((branch) => (
          <option key={branch.id} value={branch.id}>
            {branch.name}
          </option>
        ))}
      </select>
      <noscript>
        <button type="submit" className="text-xs underline">
          Áp dụng
        </button>
      </noscript>
    </form>
  );
}

function NotificationsMenu({
  notifications,
  unreadCount,
}: {
  notifications: NotificationView[];
  unreadCount: number;
}) {
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button
          variant="ghost"
          size="icon"
          className="relative"
          aria-label={`Thông báo, ${unreadCount} chưa đọc`}
        >
          <Bell className="h-4 w-4" aria-hidden="true" />
          {unreadCount > 0 ? (
            <span className="absolute right-1.5 top-1.5 flex h-4 min-w-4 items-center justify-center rounded-full bg-[var(--negative)] px-1 text-[11px] font-semibold text-white">
              {unreadCount > 9 ? "9+" : unreadCount}
            </span>
          ) : null}
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-80 p-0">
        <div className="flex items-center justify-between gap-2 border-b border-[var(--rule)] px-3 py-2.5">
          <p className="text-sm font-semibold text-foreground">Thông báo</p>
          {unreadCount > 0 ? (
            <form action={markAllNotificationsReadAction}>
              <button
                type="submit"
                className="text-xs font-medium text-primary hover:underline"
              >
                Đọc tất cả
              </button>
            </form>
          ) : null}
        </div>
        {notifications.length === 0 ? (
          <div className="px-4 py-6 text-center text-sm text-muted-foreground">
            Chưa có thông báo nào.
          </div>
        ) : (
          <div className="max-h-80 overflow-y-auto p-1">
            {notifications.map((notification) => {
              const content = (
                <div className="flex items-start gap-2">
                  {!notification.read ? (
                    <span
                      className="mt-1.5 h-2 w-2 shrink-0 rounded-full bg-primary"
                      aria-label="Chưa đọc"
                    />
                  ) : (
                    <span className="mt-1.5 h-2 w-2 shrink-0" aria-hidden="true" />
                  )}
                  <div className="min-w-0">
                    <p className="truncate text-sm font-medium text-foreground">
                      {notification.title}
                    </p>
                    <p className="line-clamp-2 text-xs text-muted-foreground">
                      {notification.content}
                    </p>
                    <p className="mt-1 text-xs text-muted-foreground">
                      {notification.createdAtLabel}
                    </p>
                  </div>
                </div>
              );

              return notification.link ? (
                <DropdownMenuItem key={notification.id} asChild>
                  <Link href={notification.link}>{content}</Link>
                </DropdownMenuItem>
              ) : (
                <div key={notification.id} className="rounded-md px-3 py-2">
                  {content}
                </div>
              );
            })}
          </div>
        )}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

function UserMenu({ actor, pathname }: { actor: ShellActor; pathname: string }) {
  const query = useSearchParams().toString();
  const returnTo = query ? `${pathname}?${query}` : pathname;

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button variant="ghost" className="h-8 gap-2 px-1.5" aria-label="Mở menu tài khoản">
          <span className="flex h-6 w-6 items-center justify-center rounded-full bg-[var(--active)] text-[11px] font-semibold text-foreground">
            {initials(actor.staffName)}
          </span>
          <span className="hidden max-w-28 truncate text-sm font-medium md:block">
            {actor.staffName}
          </span>
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-64">
        <DropdownMenuLabel className="normal-case tracking-normal">
          <span className="block text-sm font-semibold text-foreground">
            {actor.staffName}
          </span>
          <span className="mt-0.5 block text-xs font-normal text-muted-foreground">
            {actor.roleLabel} · {actor.tenantName}
          </span>
          <span className="mt-0.5 block text-xs font-normal text-muted-foreground">
            {actor.staffCode}
            {actor.staffEmail ? ` · ${actor.staffEmail}` : ""}
          </span>
        </DropdownMenuLabel>
        <DropdownMenuSeparator />
        {actor.canChangePassword ? (
          <DropdownMenuItem asChild>
            <Link href={{ pathname: "/change-password", query: { returnTo } }}>
              <KeyRound className="h-4 w-4" aria-hidden="true" />
              Đổi mật khẩu
            </Link>
          </DropdownMenuItem>
        ) : null}
        <form action={logoutAction}>
          <button
            type="submit"
            className="flex w-full cursor-pointer items-center gap-2 rounded-md px-3 py-2 text-left text-sm text-foreground hover:bg-accent focus-visible:bg-accent"
          >
            <LogOut className="h-4 w-4" aria-hidden="true" />
            Đăng xuất
          </button>
        </form>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

function SidebarContent({
  actor,
  nav,
  onNavigate,
}: {
  actor: ShellActor;
  nav: NavGroup[];
  onNavigate?: () => void;
}) {
  const pathname = usePathname();
  const activeHref = activeHrefFor(pathname, nav);

  return (
    <div className="flex h-full flex-col">
      <div className="flex h-12 shrink-0 items-center gap-2.5 px-4">
        <BrandIcon className="size-7 shrink-0" />
        <div className="min-w-0 leading-tight">
          <p className="truncate text-sm font-semibold text-foreground">StudioCore</p>
          <p className="truncate text-xs text-muted-foreground">{actor.tenantName}</p>
        </div>
      </div>

      <div className="px-4 pb-2 pt-1 lg:hidden">
        <BranchSwitcher actor={actor} compact />
      </div>

      <nav className="flex-1 overflow-y-auto px-2 pb-4 pt-2" aria-label="Điều hướng chính">
        {nav.map((group, groupIndex) => (
          <div key={group.label || `group-${groupIndex}`} className={groupIndex > 0 ? "mt-6" : undefined}>
            {group.label ? (
              <p className="px-2.5 pb-1.5 text-xs text-muted-foreground">{group.label}</p>
            ) : null}
            <ul className="space-y-0.5">
              {group.items.map((item) => {
                const Icon = ICONS[item.icon];
                const active = item.href === activeHref;
                return (
                  <li key={item.href}>
                    <Link
                      href={item.href}
                      onClick={onNavigate}
                      aria-current={active ? "page" : undefined}
                      className={cn(
                        "flex h-8 items-center gap-2.5 rounded-lg px-2.5 text-sm transition-colors focus-visible:ring-2 focus-visible:ring-[var(--focus)]",
                        active
                          ? "bg-[var(--active)] font-medium text-foreground"
                          : "text-muted-foreground hover:bg-[var(--active)]/60 hover:text-foreground",
                      )}
                    >
                      <Icon className="h-4 w-4 shrink-0" strokeWidth={1.5} aria-hidden="true" />
                      <span className="truncate">{item.label}</span>
                    </Link>
                  </li>
                );
              })}
            </ul>
          </div>
        ))}
      </nav>
    </div>
  );
}

export function AppShell({
  actor,
  nav,
  notifications,
  unreadCount,
  children,
}: {
  actor: ShellActor;
  nav: NavGroup[];
  notifications: NotificationView[];
  unreadCount: number;
  children: React.ReactNode;
}) {
  const [mobileOpen, setMobileOpen] = useState(false);
  const pathname = usePathname();
  const breadcrumbs = getBreadcrumbs(pathname);

  return (
    <TooltipProvider delayDuration={200}>
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-50 focus:rounded-md focus:bg-primary focus:px-4 focus:py-2 focus:text-primary-foreground"
      >
        Bỏ qua điều hướng
      </a>

      <div className="min-h-screen bg-[var(--ground)] lg:flex">
        <aside className="hidden w-[var(--sidebar-width)] shrink-0 lg:sticky lg:top-0 lg:flex lg:h-screen lg:flex-col">
          <SidebarContent actor={actor} nav={nav} />
        </aside>

        <Sheet open={mobileOpen} onOpenChange={setMobileOpen}>
          <SheetContent side="left" className="w-72 max-w-[85vw] bg-[var(--ground)] p-0">
            <SheetHeader className="sr-only">
              <SheetTitle>Điều hướng StudioCore</SheetTitle>
              <SheetDescription>Menu điều hướng và chọn chi nhánh.</SheetDescription>
            </SheetHeader>
            <SidebarContent
              actor={actor}
              nav={nav}
              onNavigate={() => setMobileOpen(false)}
            />
          </SheetContent>
        </Sheet>

        <div className="flex min-w-0 flex-1 flex-col">
          <header className="sticky top-0 z-20 flex h-[var(--topbar-height)] shrink-0 items-center gap-2 bg-[var(--ground)] px-3 lg:px-4">
            <Button
              variant="ghost"
              size="icon"
              className="lg:hidden"
              onClick={() => setMobileOpen(true)}
              aria-label="Mở menu điều hướng"
            >
              <Menu className="h-5 w-5" aria-hidden="true" />
            </Button>

            <nav aria-label="Breadcrumb" className="flex min-w-0 items-center gap-1 text-sm">
              {breadcrumbs.map((crumb, index) => (
                <span
                  key={`${crumb}-${index}`}
                  className={cn(
                    "flex min-w-0 items-center gap-1",
                    index < breadcrumbs.length - 1 && "max-sm:hidden",
                  )}
                >
                  {index > 0 ? (
                    <ChevronRight className="h-3.5 w-3.5 shrink-0 text-muted-foreground" aria-hidden="true" />
                  ) : null}
                  <span
                    className={cn(
                      "truncate",
                      index === breadcrumbs.length - 1
                        ? "font-medium text-foreground"
                        : "text-muted-foreground",
                    )}
                  >
                    {crumb}
                  </span>
                </span>
              ))}
            </nav>

            <div className="ml-auto flex items-center gap-1 sm:gap-2">
              <div className="hidden md:block">
                <BranchSwitcher actor={actor} />
              </div>
              <NotificationsMenu
                notifications={notifications}
                unreadCount={unreadCount}
              />
              <Tooltip>
                <TooltipTrigger asChild>
                  <span>
                    <ThemeToggle />
                  </span>
                </TooltipTrigger>
                <TooltipContent>Đổi giao diện sáng/tối</TooltipContent>
              </Tooltip>
              <UserMenu actor={actor} pathname={pathname} />
            </div>
          </header>

          <div className="min-w-0 flex-1 bg-surface lg:mb-[var(--sheet-inset)] lg:mr-[var(--sheet-inset)] lg:rounded-[var(--radius-sheet)] lg:border lg:border-border">
            {actor.planLapsed ? (
              <div className="rounded-t-[inherit] bg-[var(--pill-warning-bg)] px-4 py-2 text-sm text-[var(--pill-warning-fg)] lg:px-6">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span>
                    Gói dịch vụ đã hết hạn quá 7 ngày. Studio đang ở chế độ chỉ xem: vẫn xem và xuất
                    được dữ liệu, các thao tác ghi bị chặn cho đến khi gia hạn.
                  </span>
                  {actor.canRenewPlan ? (
                    <a href="/manage/settings/billing" className="font-semibold underline">
                      Gia hạn gói
                    </a>
                  ) : (
                    <span>Liên hệ chủ studio để gia hạn.</span>
                  )}
                </div>
              </div>
            ) : null}
            {actor.readOnly ? (
              <div className="rounded-t-[inherit] bg-[var(--pill-warning-bg)] px-4 py-2 text-sm text-[var(--pill-warning-fg)] lg:px-6">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span>
                    Đây là dữ liệu demo. Chế độ chỉ xem: mọi thao tác ghi đều bị chặn ở server.
                  </span>
                  <span className="flex gap-3">
                    <a href="/register" className="font-semibold underline">
                      Đăng ký dùng thử
                    </a>
                    <a href="/pricing" className="underline">
                      Xem gói cước
                    </a>
                  </span>
                </div>
              </div>
            ) : null}
            <main id="main-content" className="mx-auto w-full min-w-0 max-w-[1600px] p-4 sm:p-6">
              {children}
            </main>
          </div>
        </div>
      </div>
    </TooltipProvider>
  );
}
