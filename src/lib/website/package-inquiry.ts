export type WebsiteInquirySelection = {
  serviceId: string;
  message: string;
  autoFilledMessage: string;
};

export type WebsiteInquiryTarget = {
  packageName?: string;
  serviceId?: string;
};

export function selectWebsiteInquiryTarget(
  selection: WebsiteInquirySelection,
  target: WebsiteInquiryTarget,
  serviceIds: string[],
): WebsiteInquirySelection {
  if (target.serviceId && serviceIds.includes(target.serviceId)) {
    const messageWasAutoFilled =
      selection.autoFilledMessage !== "" &&
      selection.message === selection.autoFilledMessage;
    return {
      serviceId: target.serviceId,
      message: messageWasAutoFilled ? "" : selection.message,
      autoFilledMessage: "",
    };
  }

  if (!target.serviceId && target.packageName) {
    const messageWasAutoFilled =
      selection.autoFilledMessage !== "" &&
      selection.message === selection.autoFilledMessage;
    const mayPrefill = selection.message === "" || messageWasAutoFilled;
    const message = `Tôi muốn tư vấn gói ${target.packageName}`;
    return {
      serviceId: "",
      message: mayPrefill ? message : selection.message,
      autoFilledMessage: mayPrefill ? message : selection.autoFilledMessage,
    };
  }

  return selection;
}
