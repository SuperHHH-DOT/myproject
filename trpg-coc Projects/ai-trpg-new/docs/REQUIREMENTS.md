# 项目开发需求文档

## 项目概述

**项目名称**：AI TRPG 跑团平台 (ai-trpg-new)  
**类型**：网页应用（SPA）  
**前端技术栈**：React 19 + TypeScript + Vite 8 + Tailwind CSS  
**后端技术栈**：C 语言 + SQLite + WebSocket  
**目标用户**：COC（克苏鲁的呼唤）桌面角色扮演游戏爱好者  
**当前阶段**：开发测试阶段

---

## 核心功能需求

### 1. 用户系统
- 用户注册/登录（当前为客户端 localStorage 实现，需迁移至后端）
- 个人资料管理（头像、昵称、密码修改）
- 好友系统（添加/删除好友、好友申请）

### 2. 角色卡系统
- 创建/编辑 COC 7 版调查员角色卡
- 支持 8 种基础属性（STR/CON/SIZ/DEX/CHA/INT/POW/EDU）+ 幸运
- 基础技能 + 自定义技能管理
- 职业选择（侦探、医生、警察、记者、学者等）
- 装备管理（武器、护甲、伤害骰子）
- 角色卡查看/导出

### 3. 跑团房间
- 创建/加入/退出房间
- 房间状态管理（等待/游戏中）
- 房间公告编辑
- 剧本选择
- 成员列表与踢人
- 模组背景上传

### 4. 实时聊天与 AI 主持
- WebSocket 实时消息广播
- AI（KP）自动回复玩家描述
- 剧情播报
- 群骰/暗骰

### 5. 骰子与检定系统
- 标准骰子表达式（d100/d20/d10/d6 等）
- 技能检定（侦查、聆听、潜行、格斗等）
- 大成功/大失败判定（d100 出 1 为大成功，出 100 为大失败）
- 骰子动画效果

### 6. 战斗系统
- HP（生命值）和 SAN（理智值）管理
- 按敏捷排序的行动顺序表
- 自动轮换计时器
- 玩家间攻击（含护甲减免）
- 增益/减益/异常状态标记
- 装备属性加成（HP加成、护甲、伤害骰、力量/敏捷加成）
- KP 批量调控（全员 ±SAN、重置、单人调控）
- 战后统计（检定次数、大成功/大失败、伤害、理智损失）

### 7. 模组工坊
- 预设模组浏览（暗夜呢喃、古宅惊魂等 6 个）
- 模组详情查看（含标签、推荐职业）
- 从模组创建房间

### 8. 辅助工具
- 独立骰子工具
- 规则速查
- 新手引导
- 跑团日志/成就系统

---

## 页面路由表

| 路由 | 页面 | 功能 |
|------|------|------|
| `/` | HomePage | 主菜单首页 |
| `/login` | LoginPage | 登录 |
| `/register` | RegisterPage | 注册 |
| `/room` | RoomHall | 房间大厅（创建/加入） |
| `/room/:roomId` | RoomInside | 跑团房间（核心页面） |
| `/character` | CharacterPage | 角色卡创建/管理 |
| `/create` | CharacterPage | 同上 |
| `/profile` | ProfilePage | 个人资料 |
| `/chat` | ChatPage | 独立聊天室 |
| `/workshop` | WorkshopPage | 模组工坊 |
| `/rulebook` | RulebookPage | 规则速查 |
| `/guide` | GuidePage | 新手引导 |
| `/tools` | ToolsPage | 辅助工具 |
| `/log` | SessionLogPage | 跑团日志 |

---

## 前后端通信协议

### HTTP API（端口 8080）
| 方法 | 路径 | 用途 |
|------|------|------|
| POST | `/api/card/upload` | 上传角色卡 |
| POST | `/api/module/upload` | 上传模组 |
| POST | `/api/room/create` | 创建房间 |
| GET | `/api/room/list` | 获取房间列表 |
| POST | `/api/room/join` | 加入房间 |
| POST | `/api/room/:id/chat` | 发送聊天消息 |
| GET | `/api/room/:id/chat` | 获取聊天记录 |
| POST | `/api/room/:id/module` | 上传模组背景 |
| GET | `/api/health` | 健康检查 |

### WebSocket（ws://localhost:8080/ws）
| 消息 type | 方向 | 用途 |
|-----------|------|------|
| `subscribe` | 客户端→服务端 | 订阅房间 |
| `chat` | 双向 | 聊天消息 |
| `battle_update` | 客户端→服务端 | 修改 HP/SAN |
| `battle_init` | 客户端→服务端 | 初始化战斗状态 |
| `battle_attack` | 客户端→服务端 | 玩家攻击 |
| `check_result` | 双向 | 技能检定结果 |
| `kp_batch_san` | 客户端→服务端 | KP 批量调理智 |
| `kp_reset_all` | 客户端→服务端 | KP 重置全员 |
| `change_room_state` | 客户端→服务端 | 切换房间状态 |
| `leave_room` | 客户端→服务端 | 退出房间 |
| `kick_member` | 客户端→服务端 | 踢出成员 |
| `room_state` | 服务端→客户端 | 房间状态广播 |
| `temp_status` | 服务端→客户端 | 玩家战斗状态广播 |

---

## 技术债务

1. **前后端 URL 硬编码** — 4 个文件中硬编码 `localhost:8080`
2. **角色卡数据三套不兼容 schema** — 需统一到 CharacterCard
3. **明文密码存储** — 需迁移认证到后端
4. **WebSocket 无断线重连** — 需增加指数退避重连逻辑
5. **多处重复代码** — 骰子解析、角色属性计算、装备加成展示
6. **多处使用 any 类型** — 需创建共享 User 接口

---

## 项目结构

```
ai-trpg-new/
├── src/
│   ├── components/
│   │   ├── room/           # 房间子组件（ChatArea, MemberList, KpPanel 等）
│   │   └── ui/             # 基础 UI 组件（Button, Input, Card 等）
│   ├── hooks/              # 自定义 hooks（useWebSocket, useRoomState 等）
│   ├── services/           # API 封装层
│   ├── types/              # TypeScript 类型定义
│   ├── data/               # 静态数据（模组、剧本列表）
│   └── lib/                # 工具函数
├── docs/                   # 项目文档
├── devlog/                 # 开发日志
└── public/                 # 静态资源
```

---

## 后端项目

```
coc7e_backend/
├── simple_backend.c        # 主服务（HTTP + WebSocket + 多线程）
├── room_context.c/.h       # 房间上下文管理（数据库读写）
├── ai_bridge.c/.h          # AI 桥接（调用外部 AI 服务）
├── db.c/.h                 # 数据库操作
├── utils.c/.h              # 工具函数（SHA1, Base64, JSON 转义）
├── cJSON.c/.h              # JSON 解析库
├── sqlite3.c/.h            # SQLite 嵌入式数据库
├── coc_data.db             # 数据库文件
└── build.bat               # 编译脚本
```
