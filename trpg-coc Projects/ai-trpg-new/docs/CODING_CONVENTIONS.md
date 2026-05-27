# 编码规范

## TypeScript

### 类型定义

- 所有共享类型放在 `src/types/` 目录
- 页面特有的类型定义在页面文件首部
- 避免使用 `any`，使用 `unknown` 或具体类型
- Props 使用内联 type 定义

```typescript
// ✅ 正确
type Props = {
  roomInfo: RoomInfo;
  onClose: () => void;
};

// ❌ 错误
type Props = {
  roomInfo: any;
  onClose: any;
};
```

### 导入路径

使用 `@/` 别名引用 src 目录：

```typescript
import { fetchRoomList } from "@/services/api";
import type { RoomInfo } from "@/types/room";
import ChatArea from "@/components/room/ChatArea";
```

### 类型导出

- 类型文件只导出类型，不导出逻辑
- 使用 `export type` 明确标识纯类型导出

## React 组件

### 函数组件

- 使用 `export default function`
- 在文件顶部导入类型，按类型→组件→工具的顺序排列
- Props 使用解构，类型单独定义

### Hooks 使用顺序

1. `useState` — 所有状态
2. `useRef` — 所有引用
3. 自定义 Hooks
4. `useEffect` — 副作用
5. `useCallback` / `useMemo` — 性能优化

### 事件处理

- 命名：`handle + 动作`，如 `handleSendChat`、`handleQuitRoom`
- 使用 `useCallback` 包裹传递给子组件的回调

## 命名规范

### 文件

| 类型 | 格式 | 示例 |
|------|------|------|
| 页面组件 | PascalCase | `RoomInside.tsx` |
| 子组件 | PascalCase | `ChatArea.tsx` |
| Hook | use + PascalCase | `useWebSocket.ts` |
| 工具函数 | camelCase | `characterUtils.ts` |
| 类型定义 | kebab-case / 小写 | `room.ts` |
| 配置文件 | 小写 | `config.ts` |

### 变量

| 类型 | 格式 | 示例 |
|------|------|------|
| 组件 | PascalCase | `ChatArea` |
| 函数/方法 | camelCase | `handleSendChat` |
| 常量 | UPPER_SNAKE_CASE | `DEFAULT_BATTLE_STATE` |
| 布尔值 | is/has/can 前缀 | `isLoading`, `hasCharacter` |
| 状态+setter | [value, setValue] | `[chatMsg, setChatMsg]` |
| 回调 props | on + 动作 | `onClose`, `onChangeHp` |

## C 语言规范

### 命名

- 函数：`snake_case`，如 `ws_room_broadcast`
- 结构体：`PascalCase`，如 `RoomContext`、`PlayerState`
- 宏/常量：`UPPER_SNAKE_CASE`，如 `MAX_CLIENTS`、`PORT`
- 全局变量：`g_` 前缀，如 `g_clients`

### 函数

- 每个函数职责单一，不超过 80 行
- 公开函数在头文件声明，静态函数用 `static` 限定
- 错误通过返回值传递（NULL / -1）

### 内存管理

- 每个 `malloc` 必须对应 `free`
- 每个 `pthread_mutex_lock` 必须对应 `pthread_mutex_unlock`
- 使用 `snprintf` 而非 `sprintf`

## 测试规范

- 单元测试：`npm run test`（vitest）
- 类型检查：`npm run typecheck`（tsc --noEmit）
- 后端测试：手动 WebSocket 客户端测试

## 安全规范

- 禁止在客户端存储明文密码
- 禁止 `console.log` 输出用户敏感信息（密码、token）
- 后端校验所有客户端输入
- WebSocket 消息需校验 type 字段后再处理
- SQL 查询使用参数化，禁止字符串拼接
