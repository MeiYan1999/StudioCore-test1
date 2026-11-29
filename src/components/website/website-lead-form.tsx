"use client";

import { useEffect, useRef, useState, type FormEvent } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { selectWebsiteInquiryTarget } from "@/lib/website/package-inquiry";

type WebsiteLeadFormProps = {
  slug: string;
  services: { id: string; name: string; price: number }[];
  previewOnly?: boolean;
};

export function WebsiteLeadForm({
  slug,
  services,
  previewOnly = false,
}: WebsiteLeadFormProps) {
  const [message, setMessage] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const autoFilledMessage = useRef("");

  useEffect(() => {
    function selectInquiryTarget(event: Event) {
      const target = (
        event as CustomEvent<{ packageName?: string; serviceId?: string }>
      ).detail;
      const serviceSelect = document.getElementById(
        "website-lead-service",
      ) as HTMLSelectElement | null;
      const messageField = document.getElementById(
        "website-lead-message",
      ) as HTMLTextAreaElement | null;
      const selection = selectWebsiteInquiryTarget(
        {
          serviceId: serviceSelect?.value ?? "",
          message: messageField?.value ?? "",
          autoFilledMessage: autoFilledMessage.current,
        },
        target,
        services.map((service) => service.id),
      );
      if (serviceSelect) serviceSelect.value = selection.serviceId;
      if (messageField) messageField.value = selection.message;
      autoFilledMessage.current = selection.autoFilledMessage;
    }

    window.addEventListener("website-package-inquiry", selectInquiryTarget);
    return () =>
      window.removeEventListener("website-package-inquiry", selectInquiryTarget);
  }, [services]);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (previewOnly) return;
    const formElement = event.currentTarget;
    setMessage("");
    setSubmitting(true);
    const form = new FormData(formElement);
    const response = await fetch(`/api/website/${encodeURIComponent(slug)}/lead`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        name: form.get("name"),
        phone: form.get("phone"),
        preferredDate: form.get("preferredDate"),
        serviceId: form.get("serviceId"),
        message: form.get("message"),
        voucherCode: form.get("voucherCode"),
      }),
    }).catch(() => null);

    const result = response
      ? ((await response.json().catch(() => null)) as
          | { error?: string; message?: string }
          | null)
      : null;
    if (response?.ok) {
      formElement.reset();
      setMessage("Đã gửi thông tin. Studio sẽ liên hệ với bạn sớm.");
    } else {
      setMessage(
        result?.error ?? result?.message ?? "Chưa gửi được yêu cầu. Vui lòng thử lại.",
      );
    }
    setSubmitting(false);
  }

  return (
    <form className="space-y-4" onSubmit={submit}>
      <div className="grid gap-4 sm:grid-cols-2">
        <div className="space-y-1.5">
          <Label
            htmlFor="website-lead-name"
            className="text-[var(--website-fg)]"
          >
            Họ và tên
          </Label>
          <Input
            id="website-lead-name"
            name="name"
            autoComplete="name"
            placeholder="Tên của bạn"
            maxLength={120}
            required
            className="border-[var(--website-border)] bg-[var(--website-surface)] text-[var(--website-fg)] placeholder:text-[var(--website-muted)] focus-visible:ring-[var(--website-accent)] focus-visible:ring-offset-[var(--website-bg)]"
          />
        </div>
        <div className="space-y-1.5">
          <Label
            htmlFor="website-lead-phone"
            className="text-[var(--website-fg)]"
          >
            Số điện thoại
          </Label>
          <Input
            id="website-lead-phone"
            name="phone"
            type="tel"
            autoComplete="tel"
            placeholder="09xx xxx xxx"
            maxLength={40}
            required
            className="border-[var(--website-border)] bg-[var(--website-surface)] text-[var(--website-fg)] placeholder:text-[var(--website-muted)] focus-visible:ring-[var(--website-accent)] focus-visible:ring-offset-[var(--website-bg)]"
          />
        </div>
        <div className="space-y-1.5">
          <Label
            htmlFor="website-lead-date"
            className="text-[var(--website-fg)]"
          >
            Ngày mong muốn
          </Label>
          <Input
            id="website-lead-date"
            name="preferredDate"
            type="date"
            className="border-[var(--website-border)] bg-[var(--website-surface)] text-[var(--website-fg)] focus-visible:ring-[var(--website-accent)] focus-visible:ring-offset-[var(--website-bg)]"
          />
        </div>
        <div className="space-y-1.5">
          <Label
            htmlFor="website-lead-service"
            className="text-[var(--website-fg)]"
          >
            Dịch vụ quan tâm
          </Label>
          <select
            id="website-lead-service"
            name="serviceId"
            className="h-10 w-full rounded-lg border border-[var(--website-border)] bg-[var(--website-surface)] px-3 text-sm text-[var(--website-fg)]"
          >
            <option value="">Chưa chọn dịch vụ</option>
            {services.map((service) => (
              <option key={service.id} value={service.id}>
                {service.name} · {service.price.toLocaleString("vi-VN")}đ
              </option>
            ))}
          </select>
        </div>
      </div>
      <div className="space-y-1.5">
        <Label
          htmlFor="website-lead-message"
          className="text-[var(--website-fg)]"
        >
          Lời nhắn
        </Label>
        <textarea
          id="website-lead-message"
          name="message"
          rows={4}
          maxLength={2000}
          placeholder="Bạn muốn studio tư vấn thêm điều gì?"
          className="w-full resize-y rounded-lg border border-[var(--website-border)] bg-[var(--website-surface)] px-3 py-2 text-sm text-[var(--website-fg)] placeholder:text-[var(--website-muted)]"
        />
      </div>
      <div className="space-y-1.5">
        <Label htmlFor="website-lead-voucher" className="text-[var(--website-fg)]">
          Mã giảm giá (nếu có)
        </Label>
        <input
          id="website-lead-voucher"
          name="voucherCode"
          maxLength={24}
          autoComplete="off"
          placeholder="VD: MUACUOI10"
          className="h-10 w-full rounded-lg border border-[var(--website-border)] bg-[var(--website-surface)] px-3 text-sm uppercase text-[var(--website-fg)] placeholder:normal-case placeholder:text-[var(--website-muted)]"
        />
      </div>
      <div className="flex flex-wrap items-center gap-3">
        {previewOnly && (
          <p className="text-sm text-[var(--website-muted)]">
            Đây là bản xem trước — form chỉ hoạt động trên website thật.
          </p>
        )}
        <Button
          type="submit"
          disabled={submitting || previewOnly}
          className="bg-[var(--website-accent)] text-[var(--website-on-accent)] hover:bg-[var(--website-accent)] hover:opacity-90"
        >
          {submitting ? "Đang gửi…" : "Gửi yêu cầu đặt lịch"}
        </Button>
        <p aria-live="polite" className="text-sm text-[var(--website-muted)]">
          {message}
        </p>
      </div>
    </form>
  );
}
