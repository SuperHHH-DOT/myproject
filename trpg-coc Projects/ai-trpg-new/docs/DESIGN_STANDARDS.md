# 设计规范

## UI 设计系统

### 色彩体系

| 用途 | 颜色 | Tailwind Class |
|------|------|---------------|
| 主色调 | `#3a9ea5` (青绿) | `bg-[#3a9ea5]` |
| 高亮文字 | `#5bb8c0` (浅青) | `text-[#5bb8c0]` |
| 强调色 | `#4deeea` (霓虹青) | `text-[#4deeea]` |
| 正文 | `#e5e5e5` (浅灰白) | `text-[#e5e5e5]` |
| 背景 | 纯黑 | `bg-black` |
| 卡片背景 | 黑 + 30% 透明 | `bg-black/30` |
| 输入框边框 | `#3a3a3a` | `border-[#3a3a3a]` |

### 通用 CSS Class

| Class | 用途 |
|-------|------|
| `ark-page-bg` | 全屏纯黑背景 |
| `ark-hex-texture` | 六边形暗纹叠加层 |
| `ark-page-content` | 内容区容器（相对定位，避开导航栏） |
| `ark-card` | 卡片容器（边框、内边距、背景） |
| `ark-title` | 标题文字样式 |
| `ark-label` | 表单标签样式 |
| `ark-input` | 输入框统一样式 |
| `ark-btn-primary` | 主按钮（青绿色背景） |
| `ark-btn-outline` | 边框按钮 |
| `list-item-animate` | 列表项入场动画 |

### 组件设计原则

1. **单一职责**：每个组件只负责一个功能区域
2. **Props 驱动**：组件通过 Props 接收数据，不直接访问全局状态
3. **回调分离**：每个回调只做一件事，命名清晰（`onXxxChange`）
4. **无内部请求**：子组件不发起 HTTP/WS 请求，通过回调通知父组件

### 页面布局规范

- 背景层：`ark-page-bg` (fixed, inset-0, z-0)
- 纹理层：`ark-hex-texture` (fixed, inset-0, z-10)
- 内容层：`ark-page-content` (relative, z-20, 避开导航栏的 padding-top)

## 组件开发规范

### 文件命名

- 页面组件：PascalCase，如 `RoomInside.tsx`
- 子组件：PascalCase，如 `ChatArea.tsx`
- 自定义 Hook：use 前缀，如 `useWebSocket.ts`
- 类型文件：描述性命名，如 `room.ts`
- 工具函数：camelCase，如 `characterUtils.ts`

### 组件模板

```tsx
import type { SomeType } from "@/types/xxx";

type Props = {
  data: SomeType;
  onAction: (value: string) => void;
};

export default function ComponentName({ data, onAction }: Props) {
  return <div>...</div>;
}
```

### Hook 模板

```tsx
export function useCustomHook(param: string) {
  const [state, setState] = useState<Type>(initialValue);

  const action = useCallback(() => {
    // logic
  }, [param]);

  return { state, action };
}
```

## 游戏设计规则

### COC 7 版检定机制

- 骰子：d100（1-100）
- 成功：投掷结果 ≤ 技能值
- 大成功：投掷结果 = 1
- 大失败：投掷结果 = 100
- 困难成功：投掷结果 ≤ 技能值的一半
- 极难成功：投掷结果 ≤ 技能值的五分之一

### 战斗系统规则

- HP = (CON + SIZ) / 10（由 CharacterCard 提供）
- SAN = POW（意志值）
- 行动顺序按 DEX（敏捷）降序排列
- 攻击伤害 = 武器伤害骰 - 目标护甲值
- 临时增益/减益由 KP 手动管理

### 角色属性

| 属性 | 英文 | 范围 | 计算 |
|------|------|------|------|
| 力量 | STR | 15-90 | 3d6×5 |
| 体质 | CON | 15-90 | 3d6×5 |
| 体型 | SIZ | 40-90 | 2d6+6×5 |
| 敏捷 | DEX | 15-90 | 3d6×5 |
| 魅力 | CHA | 15-90 | 3d6×5 |
| 智力 | INT | 40-90 | 2d6+6×5 |
| 意志 | POW | 15-90 | 3d6×5 |
| 教育 | EDU | 40-90 | 2d6+6×5 |
| 幸运 | LUCK | 15-90 | 3d6×5 |
