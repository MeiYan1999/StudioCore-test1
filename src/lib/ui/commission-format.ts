export function describeCommission(setting: { mode: "default" | "percent" | "fixed" | "none"; value: number }): string {
  if (setting.mode === "percent") return `${setting.value}%`;
  if (setting.mode === "fixed") return `${setting.value.toLocaleString("vi-VN")} ₫/đơn`;
  if (setting.mode === "none") return "Không";
  return "Theo vai trò";
}
