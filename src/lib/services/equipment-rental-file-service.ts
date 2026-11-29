import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { and, asc, eq } from "drizzle-orm";
import type { AppDb } from "../db/client";
import { equipmentRentalFiles, equipmentRentals } from "../db/schema";
import type { ActorContext } from "../auth/types";
import { assertBranchAccess, assertPermission, hasPermission } from "../auth/permissions";
import { NotFoundError, ValidationError } from "../errors";
import { writeAudit } from "../audit";
import { getStorageAdapter, getStorageProvider } from "../adapters/storage";

const ROOT = path.join(process.cwd(), "data", "rental-files");
const MAX_BYTES = 8 * 1024 * 1024;
const MAX_PHOTOS_PER_KIND = 12;

export const RENTAL_FILE_KINDS = ["photo_out", "photo_in", "cccd_front", "cccd_back"] as const;
export type RentalFileKind = (typeof RENTAL_FILE_KINDS)[number];

export const RENTAL_FILE_KIND_LABELS: Record<RentalFileKind, string> = {
  photo_out: "Ảnh lúc giao",
  photo_in: "Ảnh lúc nhận lại",
  cccd_front: "CCCD mặt trước",
  cccd_back: "CCCD mặt sau",
};

export type RentalFileView = { id: string; kind: RentalFileKind; createdAt: Date };

function isIdentityKind(kind: string): boolean {
  return kind === "cccd_front" || kind === "cccd_back";
}

/** Detects the image type from its first bytes; the uploaded name is not trusted. */
function imageExtension(buffer: Buffer): "jpg" | "png" | "webp" | null {
  if (buffer.length >= 3 && buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff) return "jpg";
  if (buffer.length >= 8 && buffer.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))) {
    return "png";
  }
  if (
    buffer.length >= 12 &&
    buffer.subarray(0, 4).toString("ascii") === "RIFF" &&
    buffer.subarray(8, 12).toString("ascii") === "WEBP"
  ) {
    return "webp";
  }
  return null;
}

const MIME: Record<string, string> = { jpg: "image/jpeg", png: "image/png", webp: "image/webp" };

function localPath(key: string): string {
  const full = path.join(ROOT, key);
  if (!full.startsWith(`${ROOT}${path.sep}`)) throw new ValidationError("Đường dẫn file không hợp lệ.");
  return full;
}

function loadRental(db: AppDb, actor: ActorContext, rentalId: string) {
  const rental = db
    .select({ id: equipmentRentals.id, branchId: equipmentRentals.branchId, code: equipmentRentals.code })
    .from(equipmentRentals)
    .where(and(eq(equipmentRentals.id, rentalId), eq(equipmentRentals.tenantId, actor.tenantId)))
    .get();
  if (!rental) throw new NotFoundError("Không tìm thấy đơn thuê.");
  assertBranchAccess(actor, rental.branchId);
  return rental;
}

/** Identity documents are listed only for staff who may manage rentals. */
export function listRentalFiles(db: AppDb, actor: ActorContext, rentalId: string): RentalFileView[] {
  assertPermission(actor, "schedule.view");
  loadRental(db, actor, rentalId);
  const canSeeIdentity = hasPermission(actor.permissions, "schedule.manage");
  return db
    .select({
      id: equipmentRentalFiles.id,
      kind: equipmentRentalFiles.kind,
      createdAt: equipmentRentalFiles.createdAt,
    })
    .from(equipmentRentalFiles)
    .where(
      and(
        eq(equipmentRentalFiles.tenantId, actor.tenantId),
        eq(equipmentRentalFiles.rentalId, rentalId),
      ),
    )
    .orderBy(asc(equipmentRentalFiles.createdAt))
    .all()
    .filter((row) => canSeeIdentity || !isIdentityKind(row.kind))
    .map((row) => ({ ...row, kind: row.kind as RentalFileKind }));
}

async function removeStored(key: string): Promise<void> {
  const full = localPath(key);
  if (fs.existsSync(full)) fs.unlinkSync(full);
  if (getStorageProvider() === "r2") {
    // The database row is already gone; a failed cleanup must not fail the request.
    await getStorageAdapter()
      .remove?.(`rental-files/${key}`)
      .catch((error) => {
        console.error("Không xóa được ảnh đơn thuê trên R2", key, error);
      });
  }
}

export async function uploadRentalFile(
  db: AppDb,
  actor: ActorContext,
  input: { rentalId: string; kind: string; buffer: Buffer },
): Promise<string> {
  assertPermission(actor, "schedule.manage");
  if (!(RENTAL_FILE_KINDS as readonly string[]).includes(input.kind)) {
    throw new ValidationError("Loại ảnh không hợp lệ.");
  }
  const rental = loadRental(db, actor, input.rentalId);
  if (input.buffer.length === 0) throw new ValidationError("File rỗng.");
  if (input.buffer.length > MAX_BYTES) throw new ValidationError("Ảnh vượt quá 8MB.");
  const extension = imageExtension(input.buffer);
  if (!extension) throw new ValidationError("Chỉ nhận ảnh JPG, PNG hoặc WebP.");

  const existing = db
    .select({ id: equipmentRentalFiles.id, storageKey: equipmentRentalFiles.storageKey })
    .from(equipmentRentalFiles)
    .where(
      and(
        eq(equipmentRentalFiles.tenantId, actor.tenantId),
        eq(equipmentRentalFiles.rentalId, rental.id),
        eq(equipmentRentalFiles.kind, input.kind),
      ),
    )
    .all();
  if (!isIdentityKind(input.kind) && existing.length >= MAX_PHOTOS_PER_KIND) {
    throw new ValidationError(`Mỗi đơn tối đa ${MAX_PHOTOS_PER_KIND} ảnh cho mỗi lần giao/nhận.`);
  }

  const id = crypto.randomUUID();
  const key = `${actor.tenantId}/${rental.id}/${id}.${extension}`;
  if (getStorageProvider() === "r2") {
    await getStorageAdapter().put(`rental-files/${key}`, input.buffer);
  } else {
    const full = localPath(key);
    fs.mkdirSync(path.dirname(full), { recursive: true });
    fs.writeFileSync(full, input.buffer);
  }
  // Each side of the ID card keeps a single current image.
  if (isIdentityKind(input.kind)) {
    for (const row of existing) {
      db.delete(equipmentRentalFiles).where(eq(equipmentRentalFiles.id, row.id)).run();
      await removeStored(row.storageKey);
    }
  }
  db.insert(equipmentRentalFiles)
    .values({
      id,
      tenantId: actor.tenantId,
      rentalId: rental.id,
      kind: input.kind,
      storageKey: key,
      uploadedBy: actor.staffId,
    })
    .run();
  writeAudit(db, {
    tenantId: actor.tenantId,
    actorId: actor.staffId,
    branchId: rental.branchId,
    action: "equipment_rental_file.upload",
    entity: "equipment_rental",
    entityId: rental.id,
    metadata: { kind: input.kind },
  });
  return id;
}

function loadFile(db: AppDb, actor: ActorContext, fileId: string) {
  const file = db
    .select()
    .from(equipmentRentalFiles)
    .where(and(eq(equipmentRentalFiles.id, fileId), eq(equipmentRentalFiles.tenantId, actor.tenantId)))
    .get();
  if (!file) throw new NotFoundError("Không tìm thấy ảnh.");
  const rental = loadRental(db, actor, file.rentalId);
  return { file, rental };
}

export async function getRentalFile(
  db: AppDb,
  actor: ActorContext,
  fileId: string,
): Promise<{ buffer: Buffer; contentType: string }> {
  assertPermission(actor, "schedule.view");
  const { file, rental } = loadFile(db, actor, fileId);
  if (isIdentityKind(file.kind)) {
    assertPermission(actor, "schedule.manage");
    writeAudit(db, {
      tenantId: actor.tenantId,
      actorId: actor.staffId,
      branchId: rental.branchId,
      action: "equipment_rental_file.view_identity",
      entity: "equipment_rental",
      entityId: rental.id,
      metadata: { kind: file.kind },
    });
  }
  const contentType = MIME[file.storageKey.split(".").pop() ?? ""] ?? "application/octet-stream";
  const full = localPath(file.storageKey);
  if (fs.existsSync(full)) return { buffer: fs.readFileSync(full), contentType };
  if (getStorageProvider() === "r2") {
    return {
      buffer: await getStorageAdapter().read(`rental-files/${file.storageKey}`),
      contentType,
    };
  }
  throw new NotFoundError("Ảnh không còn trên storage.");
}

export async function deleteRentalFile(db: AppDb, actor: ActorContext, fileId: string): Promise<void> {
  assertPermission(actor, "schedule.manage");
  const { file, rental } = loadFile(db, actor, fileId);
  db.delete(equipmentRentalFiles).where(eq(equipmentRentalFiles.id, file.id)).run();
  await removeStored(file.storageKey);
  writeAudit(db, {
    tenantId: actor.tenantId,
    actorId: actor.staffId,
    branchId: rental.branchId,
    action: "equipment_rental_file.delete",
    entity: "equipment_rental",
    entityId: rental.id,
    metadata: { kind: file.kind },
  });
}
