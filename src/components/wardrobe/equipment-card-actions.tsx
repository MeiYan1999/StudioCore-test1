"use client";

import Link from "next/link";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { RowMenu } from "@/components/shared/row-menu";
import { EquipmentQrButton } from "@/components/wardrobe/equipment-qr-button";
import { EquipmentSheet } from "@/components/wardrobe/equipment-sheet";

type SheetProps = React.ComponentProps<typeof EquipmentSheet>;

export function EquipmentCardActions({
  equipment,
  branches,
  canManage,
  categoryLabel,
}: {
  equipment: NonNullable<SheetProps["equipment"]>;
  branches: SheetProps["branches"];
  canManage: boolean;
  categoryLabel: string;
}) {
  const [qrOpen, setQrOpen] = useState(false);
  const [editOpen, setEditOpen] = useState(false);
  return (
    <div className="flex items-center justify-between gap-2 pt-3">
      <Button asChild variant="outline" size="sm">
        <Link href={`/manage/equipment/${equipment.id}`}>Lịch sử</Link>
      </Button>
      <RowMenu
        items={[
          { label: "Tem QR", onSelect: () => setQrOpen(true) },
          ...(canManage ? [{ label: "Sửa thiết bị", onSelect: () => setEditOpen(true) }] : []),
        ]}
      />
      <EquipmentQrButton
        id={equipment.id}
        name={equipment.name}
        serialNumber={equipment.serialNumber}
        categoryLabel={categoryLabel}
        open={qrOpen}
        onOpenChange={setQrOpen}
        hideTrigger
      />
      {canManage ? (
        <EquipmentSheet equipment={equipment} branches={branches} open={editOpen} onOpenChange={setEditOpen} hideTrigger />
      ) : null}
    </div>
  );
}
