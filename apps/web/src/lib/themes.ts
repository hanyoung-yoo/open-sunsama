/**
 * Theme System for Open Sunsama
 * 8 unique color themes with light/dark variants
 */

export type ThemeMode = "light" | "dark" | "system";

export interface ColorTheme {
  id: string;
  name: string;
  description: string;
  // Primary accent color (used for buttons, links, focus)
  primary: { light: string; dark: string };
  // Preview colors for theme picker
  preview: { light: string; dark: string };
}

export const COLOR_THEMES: ColorTheme[] = [
  {
    id: "default",
    name: "기본",
    description: "차분한 기본 테마",
    primary: { light: "222.2 47.4% 11.2%", dark: "210 40% 98%" },
    preview: { light: "#1f2937", dark: "#f9fafb" },
  },
  {
    id: "ocean",
    name: "오션",
    description: "깊은 바다의 파랑",
    primary: { light: "221 83% 53%", dark: "217 91% 60%" },
    preview: { light: "#3b82f6", dark: "#60a5fa" },
  },
  {
    id: "forest",
    name: "포레스트",
    description: "자연스러운 초록",
    primary: { light: "142 76% 36%", dark: "142 71% 45%" },
    preview: { light: "#16a34a", dark: "#22c55e" },
  },
  {
    id: "sunset",
    name: "선셋",
    description: "따뜻한 주황빛",
    primary: { light: "24 95% 53%", dark: "20 90% 48%" },
    preview: { light: "#f97316", dark: "#ea580c" },
  },
  {
    id: "lavender",
    name: "라벤더",
    description: "부드러운 보라",
    primary: { light: "262 83% 58%", dark: "263 70% 50%" },
    preview: { light: "#8b5cf6", dark: "#a78bfa" },
  },
  {
    id: "rose",
    name: "로즈",
    description: "우아한 분홍",
    primary: { light: "330 81% 60%", dark: "330 90% 66%" },
    preview: { light: "#ec4899", dark: "#f472b6" },
  },
  {
    id: "amber",
    name: "앰버",
    description: "황금빛 온기",
    primary: { light: "45 93% 47%", dark: "43 96% 56%" },
    preview: { light: "#eab308", dark: "#facc15" },
  },
  {
    id: "slate",
    name: "슬레이트",
    description: "차분한 쿨 그레이",
    primary: { light: "215 20% 40%", dark: "215 20% 65%" },
    preview: { light: "#64748b", dark: "#94a3b8" },
  },
];

export type FontFamily = "geist" | "system" | "inter" | "jetbrains";

export interface FontOption {
  id: FontFamily;
  name: string;
  fontFamily: string;
  description: string;
}

export const FONT_OPTIONS: FontOption[] = [
  {
    id: "geist",
    name: "Geist",
    fontFamily: '"Geist", "Geist Sans", system-ui, sans-serif',
    description: "모던한 Vercel 글꼴",
  },
  {
    id: "system",
    name: "시스템",
    fontFamily: '-apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, "Helvetica Neue", Arial, sans-serif',
    description: "기기 기본 글꼴",
  },
  {
    id: "inter",
    name: "Inter",
    fontFamily: '"Inter", system-ui, sans-serif',
    description: "깔끔하고 읽기 쉬운 글꼴",
  },
  {
    id: "jetbrains",
    name: "JetBrains Mono",
    fontFamily: '"JetBrains Mono", "Fira Code", monospace',
    description: "개발자용 고정폭 글꼴",
  },
];

export interface UserPreferences {
  themeMode: ThemeMode;
  colorTheme: string;
  fontFamily: FontFamily;
  workStartHour?: number;
  workEndHour?: number;
  homeTab?: "board" | "tasks" | "calendar";
  addTaskPosition?: "top" | "bottom";
}

export const DEFAULT_PREFERENCES: UserPreferences = {
  themeMode: "system",
  colorTheme: "default",
  fontFamily: "geist",
  workStartHour: 9,
  workEndHour: 18,
  homeTab: "board",
  addTaskPosition: "top",
};

// CSS variable generation for a theme
export function generateThemeCSS(theme: ColorTheme, mode: "light" | "dark"): Record<string, string> {
  const primary = theme.primary[mode];
  
  return {
    "--primary": primary,
    "--primary-foreground": mode === "dark" ? "222.2 47.4% 11.2%" : "210 40% 98%",
    "--ring": primary,
  };
}
