/**
 * 主题 token。目前只有亮色一套,组件直接引用这些值。
 * (尚不支持暗黑模式 —— 没有 dark 主题,也没有切换机制。)
 */
export const theme = {
  colors: {
    bg: "#ffffff",
    surface: "#f7f8fa",
    text: "#1a1a1a",
    textMuted: "#6b7280",
    primary: "#2563eb",
    border: "#e5e7eb",
    danger: "#dc2626",
  },
  radius: { sm: "4px", md: "8px" },
  space: (n: number) => `${n * 4}px`,
} as const;

export type Theme = typeof theme;
