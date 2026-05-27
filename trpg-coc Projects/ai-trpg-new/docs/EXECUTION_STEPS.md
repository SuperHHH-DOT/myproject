# 执行步骤

## 环境准备

### 前置要求

- Node.js ≥ 18
- npm ≥ 9
- GCC（MinGW-w64 on Windows, gcc on Linux）
- Windows / Linux

### 安装依赖

```bash
# 前端
cd "d:\trpg-coc Projects\ai-trpg-new"
npm install

# 后端（无需额外依赖，sqlite3 和 cJSON 已合并到源码）
cd D:\coc\coc7e_backend
```

## 启动开发环境

### 1. 启动后端

```bash
cd D:\coc\coc7e_backend
build.bat          # Windows 编译
# 或
gcc -O2 simple_backend.c room_context.c ai_bridge.c db.c utils.c cJSON.c sqlite3.c -lws2_32 -lpthread -o coc_server.exe

coc_server.exe     # 启动服务，监听 8080 端口
```

后端启动后：
- HTTP API: `http://localhost:8080`
- WebSocket: `ws://localhost:8080/ws`
- 健康检查: `GET /api/health`

### 2. 启动前端

```bash
cd "d:\trpg-coc Projects\ai-trpg-new"
npm run dev         # Vite 开发服务器，默认 http://localhost:5173
```

### 3. 访问应用

浏览器打开 `http://localhost:5173`

## 开发工作流

### 分支策略（建议）

- `main` — 稳定版本
- `dev` — 开发分支
- `feature/xxx` — 功能分支
- `fix/xxx` — 修复分支

### 提交规范

```
<type>: <简短描述>

类型：
- feat: 新功能
- fix: 修复 Bug
- refactor: 重构
- style: 样式调整
- docs: 文档更新
- chore: 构建/工具变更
```

### 代码审查清单

- [ ] TypeScript 无错误和警告
- [ ] 组件遵循单一职责原则
- [ ] 数据流通过 WebSocket/后端，不直接写 localStorage
- [ ] 新功能添加了对应的消息类型处理
- [ ] 没有硬编码的 URL 或魔法数字
- [ ] 没有 console.log 遗留

## 编译与构建

### 前端构建

```bash
npm run build       # 生产构建，输出到 dist/
npm run preview     # 预览生产构建
```

### 后端编译

```bash
# Windows (MinGW)
gcc -O2 simple_backend.c room_context.c ai_bridge.c db.c utils.c cJSON.c sqlite3.c -lws2_32 -lpthread -o coc_server.exe

# Linux
gcc -O2 simple_backend.c room_context.c ai_bridge.c db.c utils.c cJSON.c sqlite3.c -lpthread -o coc_server
```

## 数据库

- 文件：`coc_data.db`（SQLite 3）
- 表：`rooms`, `room_members`, `player_states`, `chat_history`
- 后端启动时自动创建表和索引
- 删除 `.db` 文件即可重置所有数据

## 调试

### 查看 WebSocket 消息

浏览器 DevTools → Network → WS → 选择 `/ws` 连接 → Messages 面板

### 查看 localStorage

```javascript
// 浏览器 Console
JSON.parse(localStorage.getItem("all_character_cards"))
JSON.parse(localStorage.getItem("currentUser"))
JSON.parse(localStorage.getItem("user_list"))
```

### 后端日志

后端在控制台输出连接和消息处理日志，包括：
- 新连接 accept
- 消息类型和处理结果
- 房间创建/加入/退出
- 数据库操作结果
