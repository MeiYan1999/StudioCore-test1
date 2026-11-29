import { describe, expect, it } from "vitest";
import { selectWebsiteInquiryTarget } from "@/lib/website/package-inquiry";

describe("website package inquiry selection", () => {
  it("selects a service and clears an auto-filled custom package", () => {
    expect(
      selectWebsiteInquiryTarget(
        {
          serviceId: "",
          message: "Tôi muốn tư vấn gói Chụp cưới",
          autoFilledMessage: "Tôi muốn tư vấn gói Chụp cưới",
        },
        { serviceId: "service-wedding" },
        ["service-wedding"],
      ),
    ).toEqual({
      serviceId: "service-wedding",
      message: "",
      autoFilledMessage: "",
    });
  });

  it("clears the service for a custom package and prefills an empty message", () => {
    expect(
      selectWebsiteInquiryTarget(
        {
          serviceId: "service-wedding",
          message: "",
          autoFilledMessage: "",
        },
        { packageName: "Gói trọn ngày" },
        ["service-wedding"],
      ),
    ).toEqual({
      serviceId: "",
      message: "Tôi muốn tư vấn gói Gói trọn ngày",
      autoFilledMessage: "Tôi muốn tư vấn gói Gói trọn ngày",
    });
  });

  it("replaces only the previous preset and preserves text the visitor entered", () => {
    const currentPreset = {
      serviceId: "",
      message: "Tôi muốn tư vấn gói Gói cơ bản",
      autoFilledMessage: "Tôi muốn tư vấn gói Gói cơ bản",
    };
    expect(
      selectWebsiteInquiryTarget(
        currentPreset,
        { packageName: "Gói cao cấp" },
        [],
      ).message,
    ).toBe("Tôi muốn tư vấn gói Gói cao cấp");

    expect(
      selectWebsiteInquiryTarget(
        {
          serviceId: "service-wedding",
          message: "Tôi đang cần chụp vào tháng sau",
          autoFilledMessage: "",
        },
        { packageName: "Gói cao cấp" },
        ["service-wedding"],
      ),
    ).toEqual({
      serviceId: "",
      message: "Tôi đang cần chụp vào tháng sau",
      autoFilledMessage: "",
    });
  });
});
