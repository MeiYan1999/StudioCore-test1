"use client";

import { useState, type FormEvent } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

type WebsiteLeadFormProps = {
  slug: string;
  services: { id: string; name: string; price: number }[];
};

export function WebsiteLeadForm({ slug, services }: WebsiteLeadFormProps) {
  const [message, setMessage] = useState("");
  const [submitting, setSubmitting] = useState(false);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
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
          <Label htmlFor="website-lead-name">Họ và tên</Label>
          <Input
            id="website-lead-name"
            name="name"
            autoComplete="name"
            placeholder="Tên của bạn"
            maxLength={120}
            required
          />
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="website-lead-phone">Số điện thoại</Label>
          <Input
            id="website-lead-phone"
            name="phone"
            type="tel"
            autoComplete="tel"
            placeholder="09xx xxx xxx"
            maxLength={40}
            required
          />
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="website-lead-date">Ngày mong muốn</Label>
          <Input id="website-lead-date" name="preferredDate" type="date" />
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="website-lead-service">Dịch vụ quan tâm</Label>
          <select
            id="website-lead-service"
            name="serviceId"
            className="h-10 w-full rounded-lg border border-[var(--input-border)] bg-white px-3 text-sm"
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
        <Label htmlFor="website-lead-message">Lời nhắn</Label>
        <textarea
          id="website-lead-message"
          name="message"
          rows={4}
          maxLength={2000}
          placeholder="Bạn muốn studio tư vấn thêm điều gì?"
          className="w-full resize-y rounded-lg border border-[var(--input-border)] bg-white px-3 py-2 text-sm"
        />
      </div>
      <div className="flex flex-wrap items-center gap-3">
        <Button
          type="submit"
          disabled={submitting}
          className="bg-[var(--website-accent)] text-white hover:opacity-90"
        >
          {submitting ? "Đang gửi…" : "Gửi yêu cầu đặt lịch"}
        </Button>
        <p aria-live="polite" className="text-sm text-muted-foreground">
          {message}
        </p>
      </div>
    </form>
  );
}
