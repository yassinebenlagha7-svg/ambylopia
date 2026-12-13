/**
 * Dichoptic colour model for red/cyan anaglyph glasses.
 *
 * Each game object is assigned to an eye. An object meant for one eye differs from
 * the background only in that eye's colour channel, so through the other lens it
 * has the same luminance as the background and disappears. Contrast is the size of
 * that deviation: fellow-eye objects are scaled by `fellowContrast`, and per-screen
 * calibration gains compensate for glasses/monitor crosstalk.
 */
import type { TrainingSettings } from "../api";

export type Eye = "amblyopic" | "fellow" | "both";
export type Channel = "red" | "cyan";

export interface DisplayParams {
  redGain: number;
  cyanGain: number;
  fellowChannel: Channel;
  fellowContrast: number;
}

export interface Rgb {
  r: number;
  g: number;
  b: number;
}

/** Shared dark background; objects deviate from it in one channel only. */
export const BACKGROUND: Rgb = { r: 20, g: 26, b: 38 };
const BINOCULAR: Rgb = { r: 225, g: 230, b: 240 };

export const clamp = (value: number, min: number, max: number) =>
  Math.min(max, Math.max(min, value));

export function channelFor(eye: Eye, params: DisplayParams): Channel | "both" {
  if (eye === "both") return "both";
  if (eye === "fellow") return params.fellowChannel;
  return params.fellowChannel === "red" ? "cyan" : "red";
}

/** Effective multipliers on the red and cyan (green+blue) deviations from background. */
export function channelGains(params: DisplayParams): {
  red: number;
  cyan: number;
} {
  const contrast = clamp(params.fellowContrast, 0.1, 1);
  return {
    red:
      clamp(params.redGain, 0, 1) *
      (params.fellowChannel === "red" ? contrast : 1),
    cyan:
      clamp(params.cyanGain, 0, 1) *
      (params.fellowChannel === "cyan" ? contrast : 1),
  };
}

/**
 * Colour of an object for the given eye. `intensity` (0-1) scales the object's own
 * contrast further, e.g. for a contrast staircase.
 */
export function eyeRgb(eye: Eye, params: DisplayParams, intensity = 1): Rgb {
  const channel = channelFor(eye, params);
  const target: Rgb =
    channel === "red"
      ? { r: 255, g: BACKGROUND.g, b: BACKGROUND.b }
      : channel === "cyan"
        ? { r: BACKGROUND.r, g: 255, b: 255 }
        : BINOCULAR;
  const gains = channelGains(params);
  const k = clamp(intensity, 0, 1);
  const mix = (bg: number, to: number, gain: number) =>
    Math.round(clamp(bg + (to - bg) * gain * k, 0, 255));
  return {
    r: mix(BACKGROUND.r, target.r, gains.red),
    g: mix(BACKGROUND.g, target.g, gains.cyan),
    b: mix(BACKGROUND.b, target.b, gains.cyan),
  };
}

export const toHex = ({ r, g, b }: Rgb) => (r << 16) | (g << 8) | b;
export const toCss = (rgb: Rgb) =>
  `#${toHex(rgb).toString(16).padStart(6, "0")}`;
export const eyeColor = (eye: Eye, params: DisplayParams, intensity = 1) =>
  toHex(eyeRgb(eye, params, intensity));

export function displayParams(
  s: Pick<
    TrainingSettings,
    "red_gain" | "cyan_gain" | "fellow_channel" | "fellow_contrast"
  >,
): DisplayParams {
  return {
    redGain: s.red_gain,
    cyanGain: s.cyan_gain,
    fellowChannel: s.fellow_channel,
    fellowContrast: s.fellow_contrast,
  };
}
