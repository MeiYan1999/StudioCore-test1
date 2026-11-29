"use client";

import type { ReactNode } from "react";

type WebsitePackageInquiryLinkProps = {
  children: ReactNode;
  packageName?: string;
  serviceId?: string;
  className?: string;
};

export function WebsitePackageInquiryLink({
  children,
  packageName,
  serviceId,
  className,
}: WebsitePackageInquiryLinkProps) {
  function handleClick() {
    window.dispatchEvent(
      new CustomEvent("website-package-inquiry", {
        detail: { packageName, serviceId },
      }),
    );
  }

  return (
    <a href="#dat-lich" className={className} onClick={handleClick}>
      {children}
    </a>
  );
}
