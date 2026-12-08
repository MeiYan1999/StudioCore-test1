"use client";

import { TabPanels } from "@/components/shared/tab-panels";

export function CustomerTabs({
  overview,
  orders,
  interactions,
}: {
  overview: React.ReactNode;
  orders: React.ReactNode;
  interactions: React.ReactNode;
}) {
  return (
    <TabPanels
      panels={[
        { id: "overview", label: "Tổng quan", content: overview },
        { id: "orders", label: "Đơn hàng", content: orders },
        { id: "interactions", label: "Tương tác", content: interactions },
      ]}
    />
  );
}
