import type { RoomTheme } from "@/types";

export const ROOM_THEME_MAP: Record<string, string> = {
  'coc': 'theme-coc',
  'dnd': 'theme-dnd',  // 预留
};

export const getRoomThemeClass = (ruleset?: string): string => {
  if (!ruleset) return '';
  return ROOM_THEME_MAP[ruleset.toLowerCase()] || '';
};

export const getRoomRuleset = (moduleName?: string): RoomTheme => {
  if (!moduleName) return 'neutral';
  // 根据模组名推断规则：未来可扩展更多规则匹配
  const lower = moduleName.toLowerCase();
  if (lower.includes('dnd') || lower.includes('龙与地下城')) return 'dnd';
  // 默认 COC（当前主规则）
  return 'coc';
};
