import { ApiClientError } from "@/src/lib/api-client";
import { errorText } from "@/src/lib/error-message";
import type { I18nValue } from "@/src/i18n";

export function smsRequestError(failure: unknown, i18n: I18nValue): string {
  if (failure instanceof ApiClientError && ["sms_failed", "network_error", "demo_read_only"].includes(failure.code)) {
    return i18n.locale === "fa"
      ? "ارسال کد انجام نشد. کمی بعد دوباره تلاش کنید یا با پشتیبانی تماس بگیرید."
      : "The code could not be sent. Try again shortly or contact support.";
  }
  return errorText(failure, i18n);
}
