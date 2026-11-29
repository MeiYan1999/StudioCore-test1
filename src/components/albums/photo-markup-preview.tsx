"use client";

import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { DriveMarkupEditor } from "@/components/drive/drive-markup-editor";
import { DRIVE_MARKUP_PALETTE, type DriveMarkup } from "@/lib/drive/markup";

export function PhotoMarkupPreview({ name, url, markup }: { name: string; url: string; markup: DriveMarkup }) {
  return (
    <Dialog>
      <DialogTrigger asChild><Button variant="outline" size="sm">Xem nét vẽ</Button></DialogTrigger>
      <DialogContent aria-describedby={undefined} className="max-h-[95vh] overflow-y-auto">
        <DialogHeader><DialogTitle>{name} — nét vẽ của khách</DialogTitle></DialogHeader>
        <div className="flex h-[min(55vh,28rem)] rounded-lg bg-neutral-950 text-white">
          <DriveMarkupEditor fileName={name} imageUrl={url} markup={markup} editable={false} />
        </div>
        {DRIVE_MARKUP_PALETTE.map(({ color, name: colorName }) => markup.notes[color] ? (
          <p key={color} className="break-words text-sm">
            <span className="mr-2 inline-block size-2 rounded-full" style={{ backgroundColor: color }} />
            {colorName}: {markup.notes[color]}
          </p>
        ) : null)}
      </DialogContent>
    </Dialog>
  );
}
