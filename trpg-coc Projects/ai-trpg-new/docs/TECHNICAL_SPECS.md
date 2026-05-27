# 技术规范

## 系统架构

```
浏览器 (React SPA)
    │
    ├── HTTP (端口 8080) ──→ C 后端 (simple_backend.c)
    │                             │
    └── WebSocket (ws://) ──→    ├── SQLite (coc_data.db)
                                  ├── AI Bridge (外部 AI 服务)
                                  └── 多线程 Worker Pool
```

## 技术栈

| 层 | 技术 | 版本 |
|----|------|------|
| 前端框架 | React | 19 |
| 类型系统 | TypeScript | ~5.7 |
| 构建工具 | Vite | 8 |
| CSS 框架 | Tailwind CSS | 4 |
| 后端语言 | C | C11 |
| 数据库 | SQLite | 3 |
| 协议 | WebSocket + HTTP/1.1 | — |
| JSON 解析 | cJSON | 1.7 |

## 数据流架构

### 单一真相来源原则

```
用户操作 → WebSocket 消息 → 后端处理 → 广播给所有客户端 → UI 更新
```

- 后端是唯一权威数据源
- 前端 localStorage 仅保存登录凭据和角色卡草稿
- 游戏状态（房间、战斗、聊天）全部通过 WebSocket 实时同步
- 前端不使用 localStorage 存储游戏数据

### WebSocket 消息协议

| 消息类型 | 方向 | 用途 |
|----------|------|------|
| `subscribe` | C→S | 订阅房间 |
| `chat` | 双向 | 聊天消息广播 |
| `room_state` | S→C | 房间状态同步 |
| `battle_update` | C→S | 修改 HP/SAN |
| `battle_init` | C→S | 初始化战斗状态 |
| `battle_attack` | C→S | 玩家攻击 |
| `check_result` | 双向 | 技能检定结果 |
| `temp_status` | S→C | 玩家增益/减益状态 |
| `kp_batch_san` | C→S | KP 批量调控理智 |
| `kp_reset_all` | C→S | KP 重置全员 |
| `change_room_state` | C→S | 切换房间状态 |
| `leave_room` | C→S | 退出房间 |
| `kick_member` | C→S | 踢出成员 |

### HTTP API 端点

| 方法 | 路径 | 用途 |
|------|------|------|
| POST | `/api/card/upload` | 上传角色卡 |
| POST | `/api/module/upload` | 上传模组 |
| POST | `/api/room/create` | 创建房间 |
| GET | `/api/room/list` | 获取房间列表 |
| POST | `/api/room/join` | 加入房间 |
| POST | `/api/room/:id/chat` | 发送聊天 |
| GET | `/api/room/:id/chat` | 获取聊天记录 |
| POST | `/api/room/:id/module` | 上传模组背景 |
| GET | `/api/health` | 健康检查 |

## 前端架构

### 目录结构

```
src/
├── components/
│   ├── room/          # 房间子组件 (11 个)
│   └── ui/            # 基础 UI 组件
├── hooks/             # 自定义 Hooks (6 个)
├── services/          # API 封装层
├── types/             # TypeScript 类型定义
├── data/              # 静态数据（模组列表）
└── lib/               # 工具函数
```

### 自定义 Hooks 职责

| Hook | 职责 |
|------|------|
| `useWebSocket` | WebSocket 连接管理、消息分发、断线重连 |
| `useRoomState` | 房间信息同步、状态变更监听 |
| `useBattleState` | 战斗数据同步、HP/SAN/增益/减益管理 |
| `useChatMessages` | 聊天消息收发、历史同步 |
| `useTurnOrder` | 行动顺序管理、排序、轮换 |
| `useDiceSystem` | 骰子表达式解析、技能检定 |

## 后端架构

### C 后端模块

| 文件 | 职责 |
|------|------|
| `simple_backend.c` | 主服务：HTTP 路由 + WebSocket 握手 + 多线程任务队列 |
| `room_context.c/h` | 房间上下文：成员管理、状态读写、数据库持久化 |
| `ai_bridge.c/h` | AI 桥接：调用外部 AI 服务获取 KP 回复 |
| `db.c/h` | 数据库操作：SQLite 读写封装 |
| `utils.c/h` | 工具函数：SHA1、Base64、JSON 转义 |
| `cJSON.c/h` | JSON 解析库 |
| `sqlite3.c/h` | SQLite 嵌入式数据库 |

### 线程模型

- 主线程：监听端口，accept 连接，入队任务
- Worker 线程（4个）：从任务队列取任务，处理 HTTP/WS 消息
- 每个房间维护一个 RoomContext，包含成员列表和玩家状态

## 环境配置

通过 `src/config.ts` 集中管理，支持环境变量覆盖：

| 变量 | 默认值 | 说明 |
|------|--------|------|
| `VITE_API_HOST` | `localhost` | 后端主机 |
| `VITE_API_PORT` | `8080` | 后端端口 |
