// 预设角色立绘 — 按职业自动分配，开发者可修改 JOB_PORTRAIT_MAP 调整映射
// 如需添加真实 PNG，放入 public/portraits/ 后更新对应 dataUrl

const generateSvgDataUrl = (bgColor: string, fgColor: string): string => {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="200" height="240" viewBox="0 0 200 240">
  <rect width="200" height="240" fill="${bgColor}" rx="10"/>
  <circle cx="100" cy="70" r="35" fill="${fgColor}" opacity="0.8"/>
  <ellipse cx="100" cy="160" rx="45" ry="55" fill="${fgColor}" opacity="0.5"/>
  <rect x="55" y="195" width="90" height="10" rx="5" fill="${fgColor}" opacity="0.3"/>
</svg>`;
  return `data:image/svg+xml;base64,${btoa(unescape(encodeURIComponent(svg)))}`;
};

// 职业立绘映射 — 开发者在此配置每个职业对应的立绘
const JOB_PORTRAIT_MAP: Record<string, string> = {
  "侦探":       generateSvgDataUrl("#2c5f2d", "#c9a96e"),
  "医生":       generateSvgDataUrl("#1a3a3a", "#ffffff"),
  "警察":       generateSvgDataUrl("#1a3a5c", "#8ab4d8"),
  "记者":       generateSvgDataUrl("#5a4a3a", "#d4a574"),
  "学者":       generateSvgDataUrl("#3a3a6e", "#c9a0dc"),
  "司机":       generateSvgDataUrl("#4a3a2a", "#b4a86a"),
  "考古学家":   generateSvgDataUrl("#8b6914", "#5bb8c0"),
  "无职业":     generateSvgDataUrl("#4a4a4a", "#888888"),
  "自定义职业": generateSvgDataUrl("#3a6e6e", "#5bb8c0"),
};

const DEFAULT_PORTRAIT = generateSvgDataUrl("#1a1a2e", "#5bb8c0");

export const getJobPortrait = (job?: string): string => {
  if (!job) return DEFAULT_PORTRAIT;
  // 精确匹配优先，否则尝试模糊匹配
  if (JOB_PORTRAIT_MAP[job]) return JOB_PORTRAIT_MAP[job];
  for (const [key, url] of Object.entries(JOB_PORTRAIT_MAP)) {
    if (job.includes(key) || key.includes(job)) return url;
  }
  return DEFAULT_PORTRAIT;
};
