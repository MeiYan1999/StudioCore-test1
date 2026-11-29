"use client";

import { useState } from "react";
import { Columns2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";

type Photo = { id: string; name: string; url: string };

export function usePhotoComparison() {
  const [photos, setPhotos] = useState<Photo[]>([]);

  function toggle(photo: Photo) {
    setPhotos((current) => current.some(({ id }) => id === photo.id)
      ? current.filter(({ id }) => id !== photo.id)
      : [...current.slice(-1), photo]);
  }

  return { photos, toggle, clear: () => setPhotos([]) };
}

export function ComparePhotoButton({ name, selected, onClick }: {
  name: string;
  selected: boolean;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      aria-label={`So sánh ${name}`}
      aria-pressed={selected}
      title={selected ? "Bỏ khỏi so sánh" : "Thêm vào so sánh"}
      onClick={onClick}
      className="absolute bottom-2 right-2 flex size-8 items-center justify-center rounded-full bg-black/65 text-white hover:bg-black/90 aria-pressed:bg-blue-600"
    >
      <Columns2 className="size-4" aria-hidden />
    </button>
  );
}

export function PhotoComparison({ photos, clear }: { photos: Photo[]; clear: () => void }) {
  return (
    <div className="flex items-center gap-1">
      <Dialog>
        <DialogTrigger asChild>
          <Button variant="outline" size="sm" disabled={photos.length !== 2} title="Chọn 2 ảnh bằng biểu tượng so sánh trên ảnh">
            <Columns2 className="size-4" aria-hidden />
            So sánh ({photos.length}/2)
          </Button>
        </DialogTrigger>
        <DialogContent className="w-[calc(100%-1rem)] max-w-6xl">
          <DialogHeader>
            <DialogTitle>So sánh 2 ảnh</DialogTitle>
            <DialogDescription>Xem hai ảnh cạnh nhau để chọn ảnh ưng ý.</DialogDescription>
          </DialogHeader>
          <div className="grid grid-cols-2 gap-2 sm:gap-4">
            {photos.map((photo) => (
              <figure key={photo.id} className="flex min-w-0 flex-col gap-2">
                <div className="flex h-[min(65vh,40rem)] items-center justify-center overflow-hidden rounded-lg bg-black/5 dark:bg-black/30">
                  {/* eslint-disable-next-line @next/next/no-img-element -- reuse authenticated, unoptimized preview URLs */}
                  <img src={photo.url} alt={photo.name} referrerPolicy="no-referrer" className="h-full w-full object-contain" />
                </div>
                <figcaption className="break-words text-center text-sm">{photo.name}</figcaption>
              </figure>
            ))}
          </div>
        </DialogContent>
      </Dialog>
      {photos.length ? <Button variant="ghost" size="sm" onClick={clear}>Bỏ so sánh</Button> : null}
    </div>
  );
}
