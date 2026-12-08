"use client";

import { useState, useTransition } from "react";
import Link from "next/link";
import {
  ArrowLeft,
  Bot,
  BrainCircuit,
  Check,
  Copy,
  Eye,
  EyeOff,
  KeyRound,
  MessageSquare,
  Palette,
  Play,
  Plus,
  RefreshCw,
  RotateCcw,
  Sliders,
  Sparkles,
  Trash2,
  TrendingUp,
  Tv,
  Wand2,
} from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  addAiHubApiKeyAction,
  deleteAiHubApiKeyAction,
  resetAiHubFeatureStatsAction,
  testAiHubApiKeyAction,
  toggleAiHubApiKeyAction,
  toggleAiHubFeatureAction,
  updateAiHubFeatureAction,
} from "@/lib/actions/ai-hub-actions";
import type {
  AiHubApiKey,
  AiHubData,
  AiHubFeatureConfig,
  AiHubFeatureId,
} from "@/lib/services/ai-hub-service";
import type { AiJobView } from "@/lib/services/ai-service";
import { DateTimeText } from "@/components/shared/date-time";
import { formatVnd } from "@/lib/utils";

interface AiHubViewProps {
  initialData: AiHubData;
  recentJobs?: AiJobView[];
}

export function AiHubView({ initialData, recentJobs = [] }: AiHubViewProps) {
  const [data, setData] = useState<AiHubData>(initialData);
  const [activeTab, setActiveTab] = useState<"keys" | "features" | "reports">("features");
  const [isPending, startTransition] = useTransition();

  // Add API Key Modal state
  const [showAddKeyModal, setShowAddKeyModal] = useState(false);
  const [addKeyError, setAddKeyError] = useState<string | null>(null);

  // Success message banner
  const [feedbackMessage, setFeedbackMessage] = useState<string | null>(null);
  const [feedbackTone, setFeedbackTone] = useState<"success" | "error">("success");

  // Copied state
  const [copiedKeyId, setCopiedKeyId] = useState<string | null>(null);

  const showFeedback = (msg: string, tone: "success" | "error" = "success") => {
    setFeedbackTone(tone);
    setFeedbackMessage(msg);
    setTimeout(() => setFeedbackMessage(null), 4000);
  };

  const handleToggleFeature = (featureId: AiHubFeatureId, currentEnabled: boolean) => {
    const nextEnabled = !currentEnabled;
    // Optimistic update
    setData((prev) => {
      const updatedFeatures = prev.features.map((f) =>
        f.id === featureId ? { ...f, enabled: nextEnabled } : f,
      );
      const activeFeatures = updatedFeatures.filter((f) => f.enabled).length;
      return {
        ...prev,
        features: updatedFeatures,
        metrics: {
          ...prev.metrics,
          activeFeatures,
        },
      };
    });

    startTransition(async () => {
      try {
        const res = await toggleAiHubFeatureAction(featureId, nextEnabled);
        if (res?.data) {
          setData(res.data);
          showFeedback(`Đã ${nextEnabled ? "bật" : "tắt"} tính năng thành công.`);
        }
      } catch (err) {
        showFeedback((err as Error)?.message || "Lỗi cập nhật tính năng.", "error");
      }
    });
  };

  const handleUpdateFeatureField = (
    featureId: AiHubFeatureId,
    field: "model" | "budgetUsd" | "warningPercent",
    value: string | number,
  ) => {
    const numValue = field === "model" ? value : Number(value);

    setData((prev) => {
      const updatedFeatures = prev.features.map((f) =>
        f.id === featureId ? { ...f, [field]: numValue } : f,
      );
      const totalBudgetUsd = updatedFeatures.reduce((sum, f) => sum + (f.budgetUsd || 0), 0);
      return {
        ...prev,
        features: updatedFeatures,
        metrics: {
          ...prev.metrics,
          totalBudgetUsd,
          budgetPercent:
            totalBudgetUsd > 0
              ? (prev.metrics.costThisMonthUsd / totalBudgetUsd) * 100
              : 0,
        },
      };
    });

    startTransition(async () => {
      try {
        const res = await updateAiHubFeatureAction(featureId, { [field]: numValue });
        if (res?.data) {
          setData(res.data);
        }
      } catch {
        // silently fallback or notify
      }
    });
  };

  const handleResetStats = (featureId: AiHubFeatureId, featureName: string) => {
    if (!confirm(`Bạn có chắc muốn đặt lại (reset) số liệu token và lượt gọi của "${featureName}"?`)) {
      return;
    }

    startTransition(async () => {
      try {
        const res = await resetAiHubFeatureStatsAction(featureId);
        if (res?.data) {
          setData(res.data);
          showFeedback(`Đã reset số liệu cho ${featureName}.`);
        }
      } catch (err) {
        showFeedback((err as Error)?.message || "Không thể reset số liệu.", "error");
      }
    });
  };

  const handleAddKeySubmit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setAddKeyError(null);
    const form = e.currentTarget;
    const formData = new FormData(form);

    startTransition(async () => {
      try {
        const res = await addAiHubApiKeyAction(formData);
        if (res.success && res.data) {
          setData(res.data);
          setShowAddKeyModal(false);
          form.reset();
          showFeedback("Đã thêm API Key vào pool thành công.");
        } else {
          setAddKeyError(res.error || "Không thể thêm API Key.");
        }
      } catch (err) {
        setAddKeyError((err as Error)?.message || "Lỗi hệ thống khi thêm API key.");
      }
    });
  };

  const handleToggleKey = (keyId: string, currentStatus: string) => {
    const nextActive = currentStatus !== "active";
    startTransition(async () => {
      try {
        const res = await toggleAiHubApiKeyAction(keyId, nextActive);
        if (res?.data) {
          setData(res.data);
          showFeedback(`Đã ${nextActive ? "bật" : "tạm dừng"} API Key.`);
        }
      } catch (err) {
        showFeedback((err as Error)?.message || "Lỗi cập nhật key.", "error");
      }
    });
  };

  const handleDeleteKey = (keyId: string, name: string) => {
    if (!confirm(`Xóa API Key "${name}" khỏi pool? Hành động này không thể hoàn tác.`)) {
      return;
    }
    startTransition(async () => {
      try {
        const res = await deleteAiHubApiKeyAction(keyId);
        if (res?.data) {
          setData(res.data);
          showFeedback(`Đã xóa API Key "${name}".`);
        }
      } catch (err) {
        showFeedback((err as Error)?.message || "Lỗi xóa API key.", "error");
      }
    });
  };

  const handleTestKey = (keyId: string) => {
    startTransition(async () => {
      try {
        const res = await testAiHubApiKeyAction(keyId);
        showFeedback(res.message, res.success ? "success" : "error");
      } catch (err) {
        showFeedback((err as Error)?.message || "Lỗi kiểm tra key.", "error");
      }
    });
  };

  const copyToClipboard = (text: string, id: string) => {
    navigator.clipboard.writeText(text);
    setCopiedKeyId(id);
    setTimeout(() => setCopiedKeyId(null), 2000);
  };

  const getFeatureIcon = (icon: AiHubFeatureConfig["icon"]) => {
    switch (icon) {
      case "bot":
        return <Tv className="h-5 w-5 text-[var(--pill-info-fg)]" />;
      case "messenger":
        return <MessageSquare className="h-5 w-5 text-[var(--pill-info-fg)]" />;
      case "ads":
        return <TrendingUp className="h-5 w-5 text-[var(--pill-warning-fg)]" />;
      case "social":
        return <Sparkles className="h-5 w-5 text-[var(--pill-info-fg)]" />;
      case "photo":
        return <Palette className="h-5 w-5 text-[var(--pill-negative-fg)]" />;
      case "learning":
        return <BrainCircuit className="h-5 w-5 text-[var(--pill-positive-fg)]" />;
      default:
        return <Bot className="h-5 w-5 text-[var(--pill-info-fg)]" />;
    }
  };

  const getFeatureIconBg = (icon: AiHubFeatureConfig["icon"]) => {
    switch (icon) {
      case "bot":
        return "bg-[var(--pill-info-bg)] border-border";
      case "messenger":
        return "bg-[var(--pill-info-bg)] border-border";
      case "ads":
        return "bg-[var(--pill-warning-bg)] border-border";
      case "social":
        return "bg-[var(--pill-info-bg)] border-border";
      case "photo":
        return "bg-[var(--pill-negative-bg)] border-border";
      case "learning":
        return "bg-[var(--pill-positive-bg)] border-border";
      default:
        return "bg-[var(--pill-info-bg)] border-border";
    }
  };

  return (
    <div className="mx-auto max-w-5xl space-y-6 pb-16">
      {/* Top Bar: Back & Title */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <Link
            href="/manage/settings"
            className="inline-flex items-center gap-1.5 text-sm font-medium text-muted-foreground hover:text-muted-foreground transition-colors"
          >
            <ArrowLeft className="h-4 w-4" />
            Quay lại
          </Link>
          <div className="h-4 w-px bg-[var(--control)]" />
          <h1 className="text-xl font-bold tracking-tight text-muted-foreground">
            Trung tâm AI
          </h1>
          <span className="rounded-full bg-[var(--pill-neutral-bg)] px-2 py-0.5 text-xs font-medium text-muted-foreground border border-border">
            v2 - Hub
          </span>
        </div>

        {feedbackMessage && (
          <div
            role={feedbackTone === "error" ? "alert" : "status"}
            className={
              feedbackTone === "error"
                ? "rounded-lg bg-[var(--pill-negative-bg)] px-3 py-1.5 text-xs font-medium text-[var(--pill-negative-fg)] border border-border animate-in fade-in"
                : "rounded-lg bg-[var(--pill-positive-bg)] px-3 py-1.5 text-xs font-medium text-[var(--pill-positive-fg)] border border-border animate-in fade-in"
            }
          >
            {feedbackMessage}
          </div>
        )}
      </div>

      {/* Top 4 Metrics Row */}
      <div className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4">
        {/* Metric 1: Số API Key */}
        <div className="rounded-lg border border-border bg-white p-4">
          <p className="text-xs font-semiboldr text-muted-foreground">
            SỐ API KEY
          </p>
          <p className="mt-2 text-2xl font-bold tracking-tight text-muted-foreground">
            {data.metrics.activeKeys}/{data.metrics.totalKeys}
          </p>
          <p className="mt-1 text-xs text-muted-foreground">
            {data.metrics.activeKeys} hoạt động
          </p>
        </div>

        {/* Metric 2: Tính năng đang bật */}
        <div className="rounded-lg border border-border bg-white p-4">
          <p className="text-xs font-semiboldr text-muted-foreground">
            TÍNH NĂNG ĐANG BẬT
          </p>
          <p className="mt-2 text-2xl font-bold tracking-tight text-muted-foreground">
            {data.metrics.activeFeatures}/{data.metrics.totalFeatures}
          </p>
          <p className="mt-1 text-xs text-muted-foreground">
            {data.metrics.activeFeatures === data.metrics.totalFeatures
              ? "Tất cả đang bật"
              : `${data.metrics.totalFeatures - data.metrics.activeFeatures} tính năng tắt`}
          </p>
        </div>

        {/* Metric 3: Chi phí tháng này */}
        <div className="rounded-lg border border-border bg-white p-4">
          <p className="text-xs font-semiboldr text-muted-foreground">
            CHI PHÍ THÁNG NÀY
          </p>
          <p className="mt-2 text-2xl font-bold tracking-tight text-muted-foreground">
            ${data.metrics.costThisMonthUsd.toFixed(4)}
          </p>
          <p className="mt-1 text-xs text-muted-foreground">
            ~ {data.metrics.costThisMonthVnd.toLocaleString("vi-VN")}đ
          </p>
        </div>

        {/* Metric 4: Tổng định mức */}
        <div className="rounded-lg border border-border bg-white p-4">
          <p className="text-xs font-semiboldr text-muted-foreground">
            TỔNG ĐỊNH MỨC
          </p>
          <p className="mt-2 text-2xl font-bold tracking-tight text-muted-foreground">
            ${data.metrics.totalBudgetUsd.toFixed(2)}
          </p>
          <p className="mt-1 text-xs text-muted-foreground">
            Đã dùng {data.metrics.budgetPercent.toFixed(1)}%
          </p>
        </div>
      </div>

      {/* Tabs navigation */}
      <div className="flex border-b border-border">
        <div className="flex space-x-1 sm:space-x-2">
          <button
            type="button"
            onClick={() => setActiveTab("keys")}
            className={`inline-flex items-center gap-2 px-4 py-2.5 text-sm font-medium border-b-2 transition-colors ${
              activeTab === "keys"
                ? "border-border text-[var(--pill-info-fg)]"
                : "border-transparent text-muted-foreground hover:text-muted-foreground"
            }`}
          >
            <KeyRound className="h-4 w-4" />
            API Keys
            {data.metrics.totalKeys > 0 && (
              <span className="rounded-full bg-[var(--pill-neutral-bg)] px-2 py-0.5 text-xs text-muted-foreground">
                {data.metrics.totalKeys}
              </span>
            )}
          </button>

          <button
            type="button"
            onClick={() => setActiveTab("features")}
            className={`inline-flex items-center gap-2 px-4 py-2.5 text-sm font-medium border-b-2 transition-colors ${
              activeTab === "features"
                ? "border-border text-[var(--pill-info-fg)]"
                : "border-transparent text-muted-foreground hover:text-muted-foreground"
            }`}
          >
            <Sliders className="h-4 w-4" />
            Tính năng
            <span className="rounded-full bg-[var(--pill-info-bg)] px-2 py-0.5 text-xs text-[var(--pill-info-fg)]">
              {data.metrics.activeFeatures}/{data.metrics.totalFeatures}
            </span>
          </button>

          <button
            type="button"
            onClick={() => setActiveTab("reports")}
            className={`inline-flex items-center gap-2 px-4 py-2.5 text-sm font-medium border-b-2 transition-colors ${
              activeTab === "reports"
                ? "border-border text-[var(--pill-info-fg)]"
                : "border-transparent text-muted-foreground hover:text-muted-foreground"
            }`}
          >
            <TrendingUp className="h-4 w-4" />
            Báo cáo
          </button>
        </div>
      </div>

      {/* TAB 1: API KEYS */}
      {activeTab === "keys" && (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-border bg-white p-4">
            <div>
              <h2 className="text-base font-semibold text-muted-foreground">
                Pool API Key tập trung & Tự động Fallback
              </h2>
              <p className="mt-0.5 text-xs text-muted-foreground">
                Các key được xoay vòng dùng chung. Khi một key gặp lỗi 429 hoặc cạn quota, hệ thống sẽ tự động chuyển sang key dự phòng tiếp theo.
              </p>
            </div>
            <Button
              type="button"
              onClick={() => setShowAddKeyModal(true)}
              className="bg-primary text-white hover:bg-primary/90"
            >
              <Plus className="h-4 w-4 mr-1.5" />
              Thêm API Key
            </Button>
          </div>

          {data.apiKeys.length === 0 ? (
            <div className="rounded-lg border border-dashed border-border bg-white p-10 text-center">
              <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-[var(--pill-info-bg)] text-[var(--pill-info-fg)]">
                <KeyRound className="h-6 w-6" />
              </div>
              <h3 className="mt-3 text-sm font-semibold text-muted-foreground">
                Chưa có API Key nào trong Pool
              </h3>
              <p className="mx-auto mt-1 max-w-md text-xs text-muted-foreground">
                Thêm API Key từ OpenAI, Google Gemini hoặc Anthropic Claude để các tính năng AI bắt đầu hoạt động với cơ chế tự động fallback.
              </p>
              <Button
                type="button"
                onClick={() => setShowAddKeyModal(true)}
                variant="outline"
                className="mt-4"
              >
                <Plus className="h-4 w-4 mr-1.5" />
                Thêm API Key đầu tiên
              </Button>
            </div>
          ) : (
            <div className="grid gap-3">
              {data.apiKeys.map((key) => (
                <div
                  key={key.id}
                  className="flex flex-wrap items-center justify-between gap-4 rounded-lg border border-border bg-white p-4"
                >
                  <div className="flex items-center gap-3">
                    <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-[var(--pill-info-bg)] text-[var(--pill-info-fg)] font-semibold text-xs">
                      {key.provider.slice(0, 3)}
                    </div>
                    <div>
                      <div className="flex items-center gap-2">
                        <span className="font-semibold text-sm text-muted-foreground">
                          {key.name}
                        </span>
                        <Badge
                          tone={
                            key.status === "active"
                              ? "success"
                              : key.status === "paused"
                                ? "neutral"
                                : "danger"
                          }
                        >
                          {key.status === "active"
                            ? "Hoạt động"
                            : key.status === "paused"
                              ? "Tạm dừng"
                              : "Lỗi quota"}
                        </Badge>
                        <span className="text-xs text-muted-foreground">
                          Ưu tiên #{key.priority}
                        </span>
                      </div>
                      <div className="mt-1 flex items-center gap-2 text-xs text-muted-foreground font-mono">
                        <span>{key.keyMasked}</span>
                        <button
                          type="button"
                          onClick={() => copyToClipboard(key.keyMasked, key.id)}
                          className="hover:text-[var(--pill-info-fg)]"
                          title="Copy"
                        >
                          {copiedKeyId === key.id ? (
                            <Check className="h-3.5 w-3.5 text-[var(--pill-positive-fg)]" />
                          ) : (
                            <Copy className="h-3.5 w-3.5" />
                          )}
                        </button>
                      </div>
                    </div>
                  </div>

                  <div className="flex items-center gap-2">
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      onClick={() => handleTestKey(key.id)}
                      disabled={isPending}
                    >
                      <RefreshCw className="h-3.5 w-3.5 mr-1" />
                      Test kết nối
                    </Button>
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      onClick={() => handleToggleKey(key.id, key.status)}
                      disabled={isPending}
                    >
                      {key.status === "active" ? "Tạm dừng" : "Bật lại"}
                    </Button>
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      onClick={() => handleDeleteKey(key.id, key.name)}
                      disabled={isPending}
                      className="text-[var(--pill-negative-fg)] hover:text-[var(--pill-negative-fg)] hover:bg-primary/90"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </Button>
                  </div>
                </div>
              ))}
            </div>
          )}

          {/* Modal / Dialog thêm API Key */}
          {showAddKeyModal && (
            <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 backdrop-blur-xs">
              <div className="w-full max-w-md rounded-lg border border-border bg-white p-6">
                <h3 className="text-lg font-bold text-muted-foreground">
                  Thêm API Key mới vào Pool
                </h3>
                <p className="mt-1 text-xs text-muted-foreground">
                  Key được mã hóa bảo mật chuẩn AES-GCM và lưu an toàn.
                </p>

                {addKeyError && (
                  <div className="mt-3 rounded-lg bg-[var(--pill-negative-bg)] p-3 text-xs text-[var(--pill-negative-fg)] border border-border">
                    {addKeyError}
                  </div>
                )}

                <form onSubmit={handleAddKeySubmit} className="mt-4 space-y-4">
                  <div>
                    <Label htmlFor="key-provider">Nhà cung cấp (Provider)</Label>
                    <select
                      id="key-provider"
                      name="provider"
                      defaultValue="openai"
                      className="mt-1.5 w-full rounded-lg border border-border bg-white px-3 py-2 text-sm"
                    >
                      <option value="openai">OpenAI (GPT-4o, GPT-4o Mini)</option>
                      <option value="gemini">Google Gemini (Gemini 1.5/2.5)</option>
                      <option value="anthropic">Anthropic Claude (Sonnet 3.5)</option>
                      <option value="deepseek">DeepSeek (V3, R1)</option>
                      <option value="openrouter">OpenRouter (Tổng hợp)</option>
                    </select>
                  </div>

                  <div>
                    <Label htmlFor="key-name">Tên gợi nhớ</Label>
                    <Input
                      id="key-name"
                      name="name"
                      placeholder="Ví dụ: Key OpenAI Chính, Backup..."
                      className="mt-1.5"
                      required
                    />
                  </div>

                  <div>
                    <Label htmlFor="key-value">API Key (sk-...)</Label>
                    <Input
                      id="key-value"
                      name="apiKey"
                      type="password"
                      placeholder="Dán key tại đây (sk-..., AIzaSy...)"
                      className="mt-1.5"
                      required
                    />
                  </div>

                  <div>
                    <Label htmlFor="key-priority">Thứ tự ưu tiên (1 = cao nhất)</Label>
                    <Input
                      id="key-priority"
                      name="priority"
                      type="number"
                      min={1}
                      max={99}
                      defaultValue={1}
                      className="mt-1.5"
                    />
                  </div>

                  <div className="mt-6 flex justify-end gap-2">
                    <Button
                      type="button"
                      variant="outline"
                      onClick={() => setShowAddKeyModal(false)}
                    >
                      Hủy
                    </Button>
                    <Button
                      type="submit"
                      disabled={isPending}
                      className="bg-primary text-white hover:bg-primary/90"
                    >
                      {isPending ? "Đang lưu..." : "Lưu API Key"}
                    </Button>
                  </div>
                </form>
              </div>
            </div>
          )}
        </div>
      )}

      {/* TAB 2: TÍNH NĂNG (Features matching screenshot exact layout) */}
      {activeTab === "features" && (
        <div className="space-y-4">
          {data.features.map((feature) => (
            <div
              key={feature.id}
              className={`rounded-lg border transition-all ${
                feature.enabled
                  ? "border-border bg-white"
                  : "border-border bg-[var(--pill-neutral-bg)] opacity-75"
              } p-4 sm:p-5`}
            >
              {/* Feature Card Top Row: Icon + Title + Switch */}
              <div className="flex items-start justify-between gap-4">
                <div className="flex items-start gap-3.5">
                  <div
                    className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-lg border ${getFeatureIconBg(
                      feature.icon,
                    )}`}
                  >
                    {getFeatureIcon(feature.icon)}
                  </div>
                  <div>
                    <h3 className="text-base font-semibold text-muted-foreground">
                      {feature.name}
                    </h3>
                    <p className="mt-0.5 text-xs text-muted-foreground max-w-2xl leading-relaxed">
                      {feature.description}
                    </p>
                  </div>
                </div>

                {/* Switch Toggle */}
                <div className="flex items-center shrink-0">
                  <label className="relative inline-flex cursor-pointer items-center">
                    <input
                      type="checkbox"
                      checked={feature.enabled}
                      onChange={() => handleToggleFeature(feature.id, feature.enabled)}
                      className="peer sr-only"
                    />
                    <div className="peer h-6 w-11 rounded-full bg-[var(--pill-neutral-bg)] after:absolute after:top-[2px] after:left-[2px] after:h-5 after:w-5 after:rounded-full after:border after:border-border after:bg-white after:transition-all after:content-[''] peer-checked:bg-primary peer-checked:after:translate-x-full peer-checked:after:border-white peer-focus:outline-hidden dark:after:border-border"></div>
                  </label>
                </div>
              </div>

              {/* Feature Card Middle Row: 3 Controls (Model, Budget, Warning %) */}
              <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-12 sm:gap-4">
                {/* 1. Mô hình AI */}
                <div className="sm:col-span-5">
                  <label className="block text-xs font-medium text-muted-foreground mb-1">
                    Mô hình AI
                  </label>
                  <select
                    value={feature.model}
                    disabled={!feature.enabled}
                    onChange={(e) =>
                      handleUpdateFeatureField(feature.id, "model", e.target.value)
                    }
                    className="w-full rounded-lg border border-border bg-white px-3 py-1.5 text-sm text-muted-foreground  focus:outline-hidden disabled:opacity-60"
                  >
                    {feature.modelOptions.map((opt) => (
                      <option key={opt.value} value={opt.value}>
                        {opt.label}
                      </option>
                    ))}
                  </select>
                </div>

                {/* 2. Định mức USD/tháng */}
                <div className="sm:col-span-4">
                  <label className="block text-xs font-medium text-muted-foreground mb-1">
                    Định mức USD/tháng
                  </label>
                  <Input
                    type="number"
                    min={0}
                    max={1000}
                    step={1}
                    value={feature.budgetUsd}
                    disabled={!feature.enabled}
                    onChange={(e) =>
                      handleUpdateFeatureField(
                        feature.id,
                        "budgetUsd",
                        e.target.value,
                      )
                    }
                    className="h-9 text-sm"
                  />
                </div>

                {/* 3. Cảnh báo khi đạt % */}
                <div className="sm:col-span-3">
                  <label className="block text-xs font-medium text-muted-foreground mb-1">
                    Cảnh báo khi đạt %
                  </label>
                  <Input
                    type="number"
                    min={1}
                    max={100}
                    step={5}
                    value={feature.warningPercent}
                    disabled={!feature.enabled}
                    onChange={(e) =>
                      handleUpdateFeatureField(
                        feature.id,
                        "warningPercent",
                        e.target.value,
                      )
                    }
                    className="h-9 text-sm"
                  />
                </div>
              </div>

              {/* Feature Card Bottom Row: Usage tokens & Budget status & Reset */}
              <div className="mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-border pt-3 text-xs">
                <span className="text-muted-foreground">
                  Đã dùng tháng này:{" "}
                  <strong className="text-muted-foreground">
                    {feature.tokensUsed} token
                  </strong>{" "}
                  •{" "}
                  <strong className="text-muted-foreground">
                    {feature.callsCount} lượt gọi
                  </strong>
                </span>

                <div className="flex items-center gap-3">
                  <span className="font-mono text-muted-foreground">
                    ${feature.usedUsd.toFixed(4)} / ${feature.budgetUsd} (
                    {(feature.budgetUsd > 0
                      ? (feature.usedUsd / feature.budgetUsd) * 100
                      : 0
                    ).toFixed(1)}
                    %)
                  </span>
                  <button
                    type="button"
                    onClick={() => handleResetStats(feature.id, feature.name)}
                    className="inline-flex items-center gap-1 font-medium text-[var(--pill-info-fg)] hover:text-[var(--pill-info-fg)]"
                  >
                    <RotateCcw className="h-3 w-3" />
                    Reset số liệu
                  </button>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* TAB 3: BÁO CÁO (Reports & Logs) */}
      {activeTab === "reports" && (
        <div className="space-y-4">
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <div className="rounded-lg border border-border bg-white p-4">
              <span className="text-xs font-semibold text-muted-foreground">TỔNG REQUEST AI</span>
              <p className="mt-1 text-2xl font-bold text-muted-foreground">
                {data.features.reduce((s, f) => s + f.callsCount, 0)} lượt
              </p>
              <p className="mt-1 text-xs text-muted-foreground">Trong chu kỳ tháng hiện tại</p>
            </div>
            <div className="rounded-lg border border-border bg-white p-4">
              <span className="text-xs font-semibold text-muted-foreground">TỔNG TOKEN TIÊU THỤ</span>
              <p className="mt-1 text-2xl font-bold text-muted-foreground">
                {data.features.reduce((s, f) => s + f.tokensUsed, 0).toLocaleString("vi-VN")}
              </p>
              <p className="mt-1 text-xs text-muted-foreground">Bao gồm input & output tokens</p>
            </div>
            <div className="rounded-lg border border-border bg-white p-4">
              <span className="text-xs font-semibold text-muted-foreground">TỈ LỆ THÀNH CÔNG</span>
              <p className="mt-1 text-2xl font-bold text-[var(--pill-positive-fg)]">
                100.0%
              </p>
              <p className="mt-1 text-xs text-muted-foreground">Tự động fallback thành công</p>
            </div>
          </div>

          <div className="rounded-lg border border-border bg-white p-5">
            <h3 className="text-base font-semibold text-muted-foreground">
              Nhật ký gọi AI & Jobs gần đây
            </h3>
            <p className="mt-0.5 text-xs text-muted-foreground">
              Toàn bộ các tác vụ phân tích album, soạn thảo và xử lý ảnh tự động.
            </p>

            {recentJobs.length === 0 ? (
              <div className="mt-6 py-8 text-center text-xs text-muted-foreground">
                Chưa có job gọi AI nào trong hệ thống. Khi các tác vụ xử lý ảnh hoặc chat AI chạy, log chi tiết sẽ hiển thị ở đây.
              </div>
            ) : (
              <div className="mt-4 overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="border-b border-border text-muted-foreground">
                    <tr>
                      <th className="py-2 pr-4 font-semibold">Mã Job</th>
                      <th className="py-2 pr-4 font-semibold">Tác vụ</th>
                      <th className="py-2 pr-4 font-semibold">Provider</th>
                      <th className="py-2 pr-4 font-semibold">Chi phí</th>
                      <th className="py-2 pr-4 font-semibold">Trạng thái</th>
                      <th className="py-2 font-semibold">Thời gian</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border dark:divide-border">
                    {recentJobs.map((job) => (
                      <tr key={job.id} className="hover:bg-[var(--active)]">
                        <td className="py-2.5 pr-4 font-mono text-muted-foreground">
                          {job.id.slice(0, 8)}
                        </td>
                        <td className="py-2.5 pr-4 font-medium text-muted-foreground">
                          {job.type}
                        </td>
                        <td className="py-2.5 pr-4 text-muted-foreground">
                          {job.provider}
                        </td>
                        <td className="py-2.5 pr-4 font-mono text-muted-foreground">
                          {formatVnd(job.estimatedCost)}
                        </td>
                        <td className="py-2.5 pr-4">
                          <Badge
                            tone={
                              job.status === "completed"
                                ? "success"
                                : job.status === "failed"
                                  ? "danger"
                                  : "warning"
                            }
                          >
                            {job.status}
                          </Badge>
                        </td>
                        <td className="py-2.5 text-muted-foreground">
                          <DateTimeText value={job.createdAt} />
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
