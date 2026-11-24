import type { PaymentDriver } from "./types";
import { MockSandboxPaymentDriver } from "./sandbox";
import { XenditPaymentDriver } from "./xendit";

export * from "./types";
export { MockSandboxPaymentDriver, getSandboxWebhookToken } from "./sandbox";
export { XenditPaymentDriver } from "./xendit";

export function isXenditDriverActive(): boolean {
  return process.env.PAYMENT_DRIVER?.trim().toLowerCase() === "xendit";
}

export function getPaymentDriver(): PaymentDriver {
  if (isXenditDriverActive()) {
    return new XenditPaymentDriver();
  }
  return new MockSandboxPaymentDriver();
}
