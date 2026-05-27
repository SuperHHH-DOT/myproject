// ==================== 类型定义 ====================

export interface Module {
  id: string;
  title: string;
  author: string;
  ruleSystem: "COC 7th" | "D&D 5e" | "通用";
  players: string;
  duration: string;
  difficulty: string;
  tags: string[];
  description: string;
  coverColor: string;
  jobs: { name: string; avatarColor?: string }[];
}

/** AI 分析模组后返回的结构化数据 */
export interface AnalyzedModule {
  title: string;
  description: string;
  ruleSystem: "COC 7th" | "D&D 5e" | "通用";
  difficulty: string;
  players: string;
  duration: string;
  tags: string[];
  jobs: { name: string; bonus: Record<string, number> }[];
  npcs: { name: string; role: string; description: string }[];
  locations: { name: string; description: string }[];
  scenes: { name: string; description: string; order: number }[];
  specialRules: string[];
}

/** 用户上传的自定义模组（含原始文本和 AI 分析结果） */
export interface CustomModule extends Module {
  rawText: string;
  analyzedData?: AnalyzedModule;
  npcs: AnalyzedModule["npcs"];
  locations: AnalyzedModule["locations"];
  scenes: AnalyzedModule["scenes"];
  specialRules: string[];
  source: "preset" | "custom";
  createdAt: string;
}

// ==================== 预设模组数据 ====================

export const PRESET_MODULES: Module[] = [
  {
    id: "1",
    title: "暗夜呢喃",
    author: "官方模组",
    ruleSystem: "COC 7th",
    players: "2-4人",
    duration: "2-3小时",
    difficulty: "中等",
    tags: ["恐怖", "调查", "1920s"],
    description: "一封神秘的信件将调查员们引向一个偏僻的小镇...",
    coverColor: "#2c5f2d",
    jobs: [
      { name: "侦探", avatarColor: "#2c5f2d" },
      { name: "记者", avatarColor: "#5a4a3a" },
      { name: "学者", avatarColor: "#3a3a6e" },
      { name: "医生", avatarColor: "#ffffff" },
      { name: "警察", avatarColor: "#1a3a5c" },
    ],
  },
  {
    id: "2",
    title: "午夜凶宅",
    author: "官方模组",
    ruleSystem: "COC 7th",
    players: "3-5人",
    duration: "3-4小时",
    difficulty: "困难",
    tags: ["恐怖", "生存", "现代"],
    description: "一栋废弃的老宅中传来诡异的声响...",
    coverColor: "#4a1a1a",
    jobs: [
      { name: "侦探", avatarColor: "#2c5f2d" },
      { name: "医生", avatarColor: "#ffffff" },
      { name: "学者", avatarColor: "#3a3a6e" },
      { name: "记者", avatarColor: "#5a4a3a" },
      { name: "司机", avatarColor: "#4a3a2a" },
    ],
  },
  {
    id: "3",
    title: "深山古寺",
    author: "官方模组",
    ruleSystem: "COC 7th",
    players: "1-3人",
    duration: "1-2小时",
    difficulty: "简单",
    tags: ["探索", "神秘", "1920s"],
    description: "深山中的古老寺庙隐藏着被遗忘的传说...",
    coverColor: "#3a3a6e",
    jobs: [
      { name: "考古学家", avatarColor: "#8b6914" },
      { name: "学者", avatarColor: "#3a3a6e" },
      { name: "医生", avatarColor: "#ffffff" },
      { name: "无职业", avatarColor: "#4a4a4a" },
    ],
  },
  {
    id: "4",
    title: "都市怪谈",
    author: "社区创作",
    ruleSystem: "COC 7th",
    players: "4-6人",
    duration: "4-6小时",
    difficulty: "极难",
    tags: ["都市", "调查", "现代"],
    description: "繁华都市的阴影中流传着诡异的怪谈...",
    coverColor: "#5a3a1a",
    jobs: [
      { name: "记者", avatarColor: "#5a4a3a" },
      { name: "警察", avatarColor: "#1a3a5c" },
      { name: "侦探", avatarColor: "#2c5f2d" },
      { name: "医生", avatarColor: "#ffffff" },
      { name: "司机", avatarColor: "#4a3a2a" },
    ],
  },
  {
    id: "5",
    title: "废弃研究所",
    author: "社区创作",
    ruleSystem: "COC 7th",
    players: "3-4人",
    duration: "2-4小时",
    difficulty: "中等",
    tags: ["科幻", "生存", "现代"],
    description: "一座废弃的地下研究所中，失败的实验品仍在游荡...",
    coverColor: "#2a4a4a",
    jobs: [
      { name: "学者", avatarColor: "#3a3a6e" },
      { name: "医生", avatarColor: "#ffffff" },
      { name: "警察", avatarColor: "#1a3a5c" },
      { name: "侦探", avatarColor: "#2c5f2d" },
      { name: "自定义职业", avatarColor: "#3a6e6e" },
    ],
  },
  {
    id: "6",
    title: "龙之巢穴",
    author: "官方模组",
    ruleSystem: "D&D 5e",
    players: "4-6人",
    duration: "4-5小时",
    difficulty: "困难",
    tags: ["奇幻", "战斗", "中世纪"],
    description: "一条远古巨龙在山脉深处筑巢...",
    coverColor: "#8b6914",
    jobs: [
      { name: "战士", avatarColor: "#b8860b" },
      { name: "法师", avatarColor: "#4b0082" },
      { name: "游侠", avatarColor: "#228b22" },
      { name: "牧师", avatarColor: "#ffd700" },
      { name: "盗贼", avatarColor: "#2f4f4f" },
    ],
  },
];

// ==================== 自定义模组 CRUD ====================

const CUSTOM_MODULES_KEY = "custom_modules";

export function getCustomModules(): CustomModule[] {
  try {
    return JSON.parse(localStorage.getItem(CUSTOM_MODULES_KEY) || "[]");
  } catch {
    return [];
  }
}

export function saveCustomModule(module: CustomModule): void {
  const modules = getCustomModules();
  const idx = modules.findIndex((m) => m.id === module.id);
  if (idx >= 0) modules[idx] = module;
  else modules.push(module);
  localStorage.setItem(CUSTOM_MODULES_KEY, JSON.stringify(modules));
}

export function deleteCustomModule(moduleId: string): void {
  const modules = getCustomModules().filter((m) => m.id !== moduleId);
  localStorage.setItem(CUSTOM_MODULES_KEY, JSON.stringify(modules));
}

export function findModule(moduleId: string): Module | CustomModule | undefined {
  return (
    PRESET_MODULES.find((m) => m.id === moduleId) ||
    getCustomModules().find((m) => m.id === moduleId)
  );
}

export function generateModuleId(): string {
  return "custom_" + Date.now().toString(36) + "_" + Math.random().toString(36).slice(2, 8);
}

// ==================== 职业列表 ====================

export function getModuleJobs(moduleId?: string | null) {
  const defaults = [
    { name: "无职业", bonus: {} as Record<string, number>, avatarColor: "#4a4a4a" },
    { name: "侦探", bonus: {} as Record<string, number>, avatarColor: "#2c5f2d" },
    { name: "医生", bonus: {} as Record<string, number>, avatarColor: "#ffffff" },
    { name: "警察", bonus: {} as Record<string, number>, avatarColor: "#1a3a5c" },
    { name: "记者", bonus: {} as Record<string, number>, avatarColor: "#5a4a3a" },
    { name: "学者", bonus: {} as Record<string, number>, avatarColor: "#3a3a6e" },
    { name: "司机", bonus: {} as Record<string, number>, avatarColor: "#4a3a2a" },
    { name: "考古学家", bonus: {} as Record<string, number>, avatarColor: "#8b6914" },
    { name: "自定义职业", bonus: {} as Record<string, number>, avatarColor: "#3a6e6e" },
  ];
  if (!moduleId) return defaults;

  const module = findModule(moduleId);
  if (!module) return defaults;

  // 自定义模组：使用 AI 分析出的 bonus
  if ((module as CustomModule).source === "custom") {
    const cm = module as CustomModule;
    const aiJobs = cm.analyzedData?.jobs || cm.jobs;
    return aiJobs.map((j) => ({
      name: j.name,
      bonus: (j as { name: string; bonus?: Record<string, number> }).bonus || {},
      avatarColor: (j as { name: string; avatarColor?: string }).avatarColor,
    }));
  }

  // 预设模组
  return module.jobs.map((j) => ({
    name: j.name,
    bonus: {} as Record<string, number>,
    avatarColor: j.avatarColor || "#3a9ea5",
  }));
}

