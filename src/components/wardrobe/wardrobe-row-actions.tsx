"use client";

import Link from "next/link";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { RowMenu } from "@/components/shared/row-menu";
import { WardrobeItemSheet } from "@/components/wardrobe/wardrobe-item-sheet";

type SheetProps = React.ComponentProps<typeof WardrobeItemSheet>;

export function WardrobeRowActions({ item, branches, canManage }: { item: NonNullable<SheetProps["item"]>; branches: SheetProps["branches"]; canManage: boolean }) {
  const [editOpen, setEditOpen] = useState(false);
  return (
    <div className="flex items-center justify-end gap-1">
      <Button asChild variant="outline" size="sm">
        <Link href={`/manage/wardrobe/${item.id}`}>Mở</Link>
      </Button>
      {canManage ? (
        <>
          <RowMenu items={[{ label: "Sửa trang phục", onSelect: () => setEditOpen(true) }]} />
          <WardrobeItemSheet item={item} branches={branches} open={editOpen} onOpenChange={setEditOpen} hideTrigger />
        </>
      ) : null}
    </div>
  );
}
