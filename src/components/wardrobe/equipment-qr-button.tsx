"use client";

import { useState } from "react";
import { Printer, QrCode as QrCodeIcon } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { QrCode } from "@/components/wardrobe/qr-code";

export function EquipmentQrButton({
  id,
  name,
  serialNumber,
  categoryLabel,
  open: controlledOpen,
  onOpenChange,
  hideTrigger = false,
}: {
  id: string;
  name: string;
  serialNumber: string;
  categoryLabel: string;
  open?: boolean;
  onOpenChange?: (open: boolean) => void;
  hideTrigger?: boolean;
}) {
  const [internalOpen, setInternalOpen] = useState(false);
  const open = controlledOpen ?? internalOpen;
  const setOpen = onOpenChange ?? setInternalOpen;
  const qrValue = `EQ:${serialNumber || id}`;

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      {hideTrigger ? null : (
        <DialogTrigger asChild>
          <Button type="button" variant="outline" size="sm" aria-label={`Tem QR ${name}`}>
            <QrCodeIcon className="h-3.5 w-3.5" aria-hidden="true" />
            Tem QR
          </Button>
        </DialogTrigger>
      )}
      <DialogContent className="sm:max-w-sm">
        <DialogHeader>
          <DialogTitle>Tem QR thiết bị</DialogTitle>
          <DialogDescription>
            Dán lên thân thiết bị hoặc vali đựng để quét khi bàn giao / nhận trả.
          </DialogDescription>
        </DialogHeader>
        <div className="flex flex-col items-center gap-3 rounded-lg border border-border bg-surface-muted/40 p-5 text-center">
          <QrCode value={qrValue} size={180} />
          <div className="space-y-0.5">
            <p className="text-sm font-semibold text-foreground">{name}</p>
            <p className="font-mono text-xs text-muted-foreground">{serialNumber}</p>
            <p className="text-xs text-muted-foreground">{categoryLabel}</p>
          </div>
        </div>
        <div className="flex justify-end gap-2">
          <Button type="button" variant="outline" size="sm" onClick={() => window.print()}>
            <Printer className="h-3.5 w-3.5" aria-hidden="true" />
            In tem
          </Button>
          <Button type="button" size="sm" onClick={() => setOpen(false)}>
            Đóng
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}
