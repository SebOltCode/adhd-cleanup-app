export const colors = {
  background: "#0b1230",
  backgroundTop: "#0b1230",
  backgroundBottom: "#1d1b4f",
  primary: "#4685ff",
  primaryDark: "#244b99",
  primaryDeep: "#152f66",
  violet: "#8b5cf6",
  dopamine: "#ff90e8",
  success: "#34d399",
  gold: "#fbbf24",
  flame: "#fb923c",
  white: "#ffffff",
  ink: "#0b1230",
  muted: "#9ca3af",
  textSoft: "rgba(255,255,255,0.8)",
  textFaint: "rgba(255,255,255,0.6)",
  surface: "rgba(255,255,255,0.1)",
  surfaceStrong: "rgba(255,255,255,0.16)",
  surfaceFaint: "rgba(255,255,255,0.05)",
  border: "rgba(255,255,255,0.3)",
  borderFaint: "rgba(255,255,255,0.12)",
};

export const gradients = {
  screen: [colors.backgroundTop, colors.backgroundBottom] as const,
  task: ["#5b7cff", "#a35cf6", "#ff7ad9"] as const,
  xp: [colors.gold, colors.dopamine] as const,
  cta: ["#ffffff", "#f3e8ff"] as const,
  celebration: [
    "rgba(91,124,255,0.96)",
    "rgba(163,92,246,0.94)",
    "rgba(255,122,217,0.92)",
  ] as const,
};

export const XP_PER_LEVEL = 100;
