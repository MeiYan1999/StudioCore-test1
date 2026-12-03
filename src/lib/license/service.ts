import "server-only";
import { randomInt, randomUUID } from "node:crypto";
import { and, desc, eq } from "drizzle-orm";
import { getDb } from "@/lib/db/client";
import {
  licenseContacts,
  licenseDevices,
  licenseKeys,
  type LicenseKey,
} from "@/lib/db/schema";

export const KEY_PREFIX = "STUDIOCORE";
const LEGACY_PREFIXES = ["SSALBUM"];

// Bỏ A/E/O/D/W — IME Telex gõ đôi chữ thành dấu (DD→Đ, AA→Â…)
const KEY_ALPHABET = "BCGHJKLMNPQRSTVXZ23456789";

export function generateKey(): string {
  const seg = () =>
    Array.from({ length: 4 }, () => KEY_ALPHABET[randomInt(KEY_ALPHABET.length)]).join("");
  return `${KEY_PREFIX}-${seg()}-${seg()}-${seg()}-${seg()}`;
}

/** Chuẩn hoá mã người dùng gõ: bỏ dấu tiếng Việt, IME, khoảng trắng; nhận cả prefix cũ. */
export function normalizeKey(raw: string): string {
  const stripped = String(raw ?? "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/Đ/g, "D")
    .replace(/đ/g, "d")
    .toUpperCase()
    .replace(/[^A-Z0-9]/g, "");
  for (const prefix of [KEY_PREFIX, ...LEGACY_PREFIXES]) {
    if (stripped.startsWith(prefix) && stripped.length >= prefix.length + 4) {
      const body = stripped.slice(prefix.length, prefix.length + 16);
      const parts = body.match(/.{1,4}/g) ?? [];
      return `${prefix}-${parts.join("-")}`;
    }
  }
  return stripped;
}

export function normalizeHwid(raw: unknown): string {
  return String(raw ?? "").replace(/\s+/g, "").toLowerCase();
}

export type KeyState = "ok" | "expired" | "off";

export function keyState(row: LicenseKey): KeyState {
  if (!row.active) return "off";
  if (row.expiresAt && row.expiresAt.getTime() < Date.now()) return "expired";
  return "ok";
}

export function findKeyByCode(rawKey: string): LicenseKey | undefined {
  const code = normalizeKey(rawKey);
  if (!code) return undefined;
  return getDb().select().from(licenseKeys).where(eq(licenseKeys.code, code)).get();
}

function iso(d: Date | null | undefined): string | null {
  return d ? d.toISOString().replace(/\.\d{3}Z$/, "Z") : null;
}

/** Bộ quyền gửi về app — giữ đúng schema client mong đợi. */
export function buildQuyen(row: LicenseKey) {
  const forever = !row.expiresAt;
  const plan = row.plan || (forever ? "lifetime" : "pro");
  const den = iso(row.expiresAt) ?? "2099-12-31T00:00:00Z";
  return {
    phienBan: 1,
    choVaoKhongGoi: true,
    plan,
    xuatAllowed: true,
    aiAllowed: true,
    driveAllowed: true,
    vinhVien: forever,
    taiKhoanTrangThai: "active" as const,
    layout: {
      trangThai: "mua",
      goi: plan,
      chuKy: forever ? "vinh_vien" : "nam",
      batDau: iso(row.createdAt),
      den,
    },
    locAnh: {
      trangThai: "mua",
      cheDo: "quyet",
      goi: plan,
      batDau: iso(row.createdAt),
      den,
      vinhVien: forever,
    },
  };
}

export function buildLicense(row: LicenseKey) {
  const quyen = buildQuyen(row);
  const forever = !row.expiresAt;
  const certificate = {
    mode: "license",
    keyCode: row.code,
    plan: quyen.plan,
    batDau: iso(row.createdAt),
    expiresAt: iso(row.expiresAt),
    den: quyen.layout.den,
    vinhVien: forever,
    quyen,
  };
  return {
    mode: "license",
    key_code: row.code,
    keyCode: row.code,
    expiresAt: iso(row.expiresAt),
    certificate,
    quyen,
    plan: quyen.plan,
    vinhVien: forever,
  };
}

function deviceNameFrom(deviceInfo: unknown): string {
  if (deviceInfo && typeof deviceInfo === "object") {
    const d = deviceInfo as Record<string, unknown>;
    return String(d.name ?? d.deviceName ?? "").slice(0, 160);
  }
  if (typeof deviceInfo === "string") return deviceInfo.slice(0, 160);
  return "";
}

/** Ghi nhận máy đã kích hoạt (để nhìn — quyền quyết định nằm ở HWID đăng ký). */
export function touchDevice(row: LicenseKey, hardwareId: string, deviceInfo: unknown): void {
  const hw = normalizeHwid(hardwareId);
  if (!hw) return;
  const db = getDb();
  const name = deviceNameFrom(deviceInfo);
  const existing = db
    .select()
    .from(licenseDevices)
    .where(eq(licenseDevices.keyId, row.id))
    .all()
    .find((d) => d.hardwareId === hw);
  if (existing) {
    db.update(licenseDevices)
      .set({ lastSeenAt: new Date(), deviceName: name || existing.deviceName, updatedAt: new Date() })
      .where(eq(licenseDevices.id, existing.id))
      .run();
  } else {
    db.insert(licenseDevices)
      .values({
        id: randomUUID(),
        keyId: row.id,
        hardwareId: hw,
        deviceName: name,
        firstSeenAt: new Date(),
        lastSeenAt: new Date(),
      })
      .run();
  }
}

export type ActivateResult =
  | { ok: true; license: ReturnType<typeof buildLicense> }
  | { ok: false; error: string };

export function activateLicense(input: {
  keyCode?: unknown;
  hardwareId?: unknown;
  deviceInfo?: unknown;
}): ActivateResult {
  const row = findKeyByCode(String(input.keyCode ?? ""));
  if (!row) return { ok: false, error: "Mã kích hoạt không tồn tại." };
  const state = keyState(row);
  if (state === "off")
    return { ok: false, error: "Mã đã bị khóa. Liên hệ StudioCore để mở lại." };
  if (state === "expired")
    return { ok: false, error: "Mã đã hết hạn — liên hệ StudioCore để gia hạn." };
  const hw = normalizeHwid(input.hardwareId);
  if (!row.isTest && normalizeHwid(row.hwid) !== hw) {
    return {
      ok: false,
      error:
        "Mã này đã đăng ký cho một máy khác (HWID không khớp). " +
        "Gửi mã máy (HWID) của bạn cho StudioCore để được cấp đúng mã.",
    };
  }
  touchDevice(row, hw, input.deviceInfo);
  return { ok: true, license: buildLicense(row) };
}

export type StatusResult =
  | { ok: true; license: ReturnType<typeof buildLicense> }
  | { ok: false; notFound: boolean; error: string; reason?: string; sessionTaken?: boolean };

export function checkStatus(input: {
  keyCode?: unknown;
  hardwareId?: unknown;
  deviceInfo?: unknown;
}): StatusResult {
  const row = findKeyByCode(String(input.keyCode ?? ""));
  if (!row) return { ok: false, notFound: true, error: "Mã không tồn tại." };
  const state = keyState(row);
  if (state === "off")
    return { ok: false, notFound: false, error: "Mã đã bị khóa.", reason: "khoa" };
  if (state === "expired")
    return { ok: false, notFound: false, error: "Mã đã hết hạn.", reason: "het_han" };
  const hw = normalizeHwid(input.hardwareId);
  if (!row.isTest && normalizeHwid(row.hwid) !== hw) {
    return {
      ok: false,
      notFound: false,
      error: "Mã được đăng ký cho máy khác.",
      reason: "sai_may",
      sessionTaken: true,
    };
  }
  touchDevice(row, hw, input.deviceInfo);
  return { ok: true, license: buildLicense(row) };
}

export function releaseDevice(input: { keyCode?: unknown; hardwareId?: unknown }) {
  const row = findKeyByCode(String(input.keyCode ?? ""));
  if (!row) return { ok: false, error: "Mã không tồn tại." };
  const hw = normalizeHwid(input.hardwareId);
  if (hw) {
    getDb()
      .delete(licenseDevices)
      .where(and(eq(licenseDevices.keyId, row.id), eq(licenseDevices.hardwareId, hw)))
      .run();
  }
  return { ok: true };
}

export function saveContact(input: {
  hardwareId?: unknown;
  hoTen?: unknown;
  emailThat?: unknown;
  soDienThoai?: unknown;
  tenStudio?: unknown;
}) {
  const db = getDb();
  const hw = normalizeHwid(input.hardwareId);
  const dev = hw
    ? db
        .select()
        .from(licenseDevices)
        .where(eq(licenseDevices.hardwareId, hw))
        .orderBy(desc(licenseDevices.lastSeenAt))
        .get()
    : undefined;
  db.insert(licenseContacts)
    .values({
      id: randomUUID(),
      keyId: dev?.keyId ?? null,
      hoTen: String(input.hoTen ?? "").slice(0, 120),
      email: String(input.emailThat ?? "").slice(0, 160),
      soDienThoai: String(input.soDienThoai ?? "").slice(0, 40),
      tenStudio: String(input.tenStudio ?? "").slice(0, 160),
    })
    .run();
  return { success: true };
}

export type AdminKeyRow = {
  id: string;
  code: string;
  hwid: string;
  isTest: boolean;
  note: string;
  state: KeyState;
  createdAt: number;
  expiresAt: number | null;
  devices: { hardwareId: string; name: string; lastSeenAt: number }[];
};

export function listKeysForAdmin(): AdminKeyRow[] {
  const db = getDb();
  const keys = db.select().from(licenseKeys).orderBy(desc(licenseKeys.createdAt)).all();
  const devices = db.select().from(licenseDevices).all();
  const byKey = new Map<string, typeof devices>();
  for (const d of devices) {
    const arr = byKey.get(d.keyId) ?? [];
    arr.push(d);
    byKey.set(d.keyId, arr);
  }
  return keys.map((k) => ({
    id: k.id,
    code: k.code,
    hwid: k.hwid,
    isTest: k.isTest,
    note: k.note,
    state: keyState(k),
    createdAt: k.createdAt.getTime(),
    expiresAt: k.expiresAt ? k.expiresAt.getTime() : null,
    devices: (byKey.get(k.id) ?? []).map((d) => ({
      hardwareId: d.hardwareId,
      name: d.deviceName,
      lastSeenAt: d.lastSeenAt.getTime(),
    })),
  }));
}
