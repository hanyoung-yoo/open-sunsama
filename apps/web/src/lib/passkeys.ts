import { browserSupportsWebAuthn } from "@simplewebauthn/browser";
import { isDesktop } from "./desktop";

export function supportsPasskeys() {
  // Native webviews use an app origin, not the website's relying-party domain.
  return !isDesktop() && window.isSecureContext && browserSupportsWebAuthn();
}

export function passkeyError(error: unknown) {
  if (error instanceof Error && error.name === "NotAllowedError") {
    return "패스키 요청이 취소되었거나 시간이 초과됐어요. 다시 시도해 주세요.";
  }
  if (error instanceof Error && error.name === "InvalidStateError") {
    return "이미 등록된 패스키예요. 다른 인증 수단을 사용해 보세요.";
  }
  return error instanceof Error ? error.message : "패스키를 사용할 수 없어요. 다시 시도해 주세요.";
}
