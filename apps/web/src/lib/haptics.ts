/**
 * Haptic feedback for touch gestures, on the two routes the web has.
 *
 * - Android (and any browser with it): `navigator.vibrate`.
 * - iOS Safari and home-screen apps have no `vibrate`. From iOS 18,
 *   toggling a native switch (`<input type="checkbox" switch>`) plays the
 *   system's selection tick, and clicking a `<label>` tied to a hidden
 *   one toggles it. WebKit may only allow that during a user gesture, so
 *   a tick from a timer or a scroll frame can be silent. It can only be
 *   checked on a real iPhone.
 *
 * Reduced motion doesn't silence haptics: they replace movement the user
 * asked to tone down rather than add to it.
 */

export type HapticKind =
  /** A long press took hold of a block. */
  | "select"
  /** A drag crossed into the next 15-minute slot. */
  | "tick"
  /** The finger let go of a drag. */
  | "release";

export type HapticRoute = "vibrate" | "ios-switch" | "none";

/** Vibration length (ms) per kind, for `navigator.vibrate`. */
export const VIBRATE_MS: Record<HapticKind, number> = {
  select: 15,
  tick: 4,
  release: 10,
};

export interface HapticEnvironment {
  /** `navigator.vibrate` is a function. */
  hasVibrate: boolean;
  /** An `<input>` knows the `switch` attribute (Safari 17.4+). */
  hasSwitchInput: boolean;
  /** Touch-first Apple device (iPhone, iPad). */
  isAppleTouch: boolean;
}

/** Which route plays haptics here; `vibrate` wins when both exist. */
export function hapticRoute(env: HapticEnvironment): HapticRoute {
  if (env.hasVibrate) return "vibrate";
  if (env.hasSwitchInput && env.isAppleTouch) return "ios-switch";
  return "none";
}

function detectEnvironment(): HapticEnvironment {
  if (typeof window === "undefined" || typeof navigator === "undefined") {
    return { hasVibrate: false, hasSwitchInput: false, isAppleTouch: false };
  }
  const ua = navigator.userAgent;
  return {
    hasVibrate: typeof navigator.vibrate === "function",
    hasSwitchInput: "switch" in document.createElement("input"),
    // iPadOS reports itself as a Mac; touch points tell them apart.
    isAppleTouch:
      /iPhone|iPad|iPod/.test(ua) ||
      (/Macintosh/.test(ua) && navigator.maxTouchPoints > 1),
  };
}

let route: HapticRoute | null = null;
let switchLabel: HTMLLabelElement | null = null;

/** A label tied to a hidden native switch, made once and kept in the body. */
function iosSwitchLabel(): HTMLLabelElement {
  if (switchLabel?.isConnected) return switchLabel;
  const id = "haptic-switch";
  const input = document.createElement("input");
  input.type = "checkbox";
  input.setAttribute("switch", "");
  input.id = id;
  input.tabIndex = -1;
  input.setAttribute("aria-hidden", "true");
  const label = document.createElement("label");
  label.htmlFor = id;
  label.setAttribute("aria-hidden", "true");
  // Out of sight and out of the way, but rendered: a `display: none`
  // switch plays nothing.
  label.style.cssText =
    "position:fixed;left:-9999px;top:0;width:1px;height:1px;overflow:hidden;opacity:0;pointer-events:none;";
  label.appendChild(input);
  document.body.appendChild(label);
  switchLabel = label;
  return label;
}

/** Plays a haptic of `kind` if this device has a way to. Never throws. */
export function haptic(kind: HapticKind): void {
  try {
    route ??= hapticRoute(detectEnvironment());
    if (route === "vibrate") {
      navigator.vibrate(VIBRATE_MS[kind]);
    } else if (route === "ios-switch") {
      iosSwitchLabel().click();
    }
  } catch {
    /* feedback is a nicety; never break the gesture over it */
  }
}
