"use client";

import { QRCodeSVG } from "qrcode.react";
import { formatVnd } from "@/lib/utils";

export function PortalPayment({ payment }: { payment: {
  payload: string;
  bankName: string;
  accountNumber: string;
  accountName: string;
  amount: number;
  content: string;
} }) {
  return <div className="flex flex-wrap items-center gap-4 rounded-lg bg-surface-muted p-4">
    <div className="rounded-lg bg-white p-2">
      <QRCodeSVG value={payment.payload} size={154} marginSize={4} title={`VietQR ${formatVnd(payment.amount)}`} />
    </div>
    <dl className="min-w-0 space-y-1 text-sm">
      <div><dt className="sr-only">Ngân hàng</dt><dd className="font-semibold">VietQR · {payment.bankName}</dd></div>
      <div><dt className="inline">Tài khoản: </dt><dd className="inline break-words">{payment.accountNumber} · {payment.accountName}</dd></div>
      <div><dt className="inline">Số tiền: </dt><dd className="inline font-semibold">{formatVnd(payment.amount)}</dd></div>
      <div><dt className="inline">Nội dung: </dt><dd className="inline break-words">{payment.content}</dd></div>
    </dl>
  </div>;
}
