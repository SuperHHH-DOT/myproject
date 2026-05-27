# 开发日志

## 2026-05-27 — Phase 13: AI 模组文件读取

### 功能概述
支持上传 .docx/.pdf 模组文件，AI 自动提取结构化数据（职业技能加成、NPC、场景等），并集成到房间创建和角色创建流程。

### Phase C — 类型定义与数据模型
- `src/data/modules.ts` — 新增 `AnalyzedModule` 接口（AI 返回的完整结构化数据）
- `src/data/modules.ts` — 新增 `CustomModule` 接口（扩展 Module，含 rawText + analyzedData）
- 新增 `getCustomModules()` / `saveCustomModule()` / `deleteCustomModule()` / `findModule()` / `generateModuleId()` localStorage CRUD 工具函数
- `getModuleJobs()` 同时支持预设模组和自定义模组（AI 分析出的 bonus 直接可用）

### Phase A — 文件上传与文本提取
- 安装 mammoth（.docx）+ pdfjs-dist（.pdf）
- 新建 `src/services/fileParser.ts`：`extractTextFromFile()` 根据 MIME 路由到对应解析器，`validateModuleFile()` 校验类型和大小（≤20MB）
- 新建 `src/components/FileUploader.tsx`：拖拽/点击上传，提取中显示 spinner，完成后显示 500 字预览，通过 `onTextExtracted(text, fileName)` 回调传递
- `src/services/api.ts` — 新增 `analyzeModule(moduleText)` 调用后端 `/api/module/analyze`

### Phase B — AI 分析后端
- `simple_backend.c` — 新增 `POST /api/module/analyze` 路由
- `handle_module_analyze()` — 解析 module_text（截断至 32KB），构建含 COC 7e 职业加成参考表的分析 prompt，调用 `ai_call_api()`，从 ` ```json ``` ` 代码块提取 AI 返回 JSON，cJSON 验证后返回 `{ success: true, analyzed: { ... } }`

### Phase D — 审核界面与规则应用
- `src/WorkshopPage.tsx` — 完整重写：预设/自定义 Tab 切换，"上传自定义模组"按钮触发三步模态框（上传 → 预览+AI分析 → 可编辑审核表单），8 个编辑区域（基本信息/描述/标签/职业加成/NPC/地点/场景/特殊规则），保存到 localStorage，自定义模组卡片显示删除按钮
- `src/CharacterPage.tsx` — 修复 URL 参数：`searchParams.get('roomId')` → `searchParams.get('moduleId')`；当 `selectedJob.bonus` 非空时显示"应用职业加成"按钮，一键将 AI 分析的技能加成分配到爱好技能点
- `src/RoomHall.tsx` — 模组下拉同时列出预设 + 自定义模组（自定义标注 `[自定义]`），模组名查找改用 `findModule()`

### Phase E — 房间集成
- `src/RoomInside.tsx` — 进入房间时检测 `moduleId` URL 参数，若为自定义模组自动将 rawText 设为 moduleText 并调用 `uploadModuleApi`，AI KP 立即可用
- `src/components/room/KpControlPanel.tsx` — 添加"从文件导入模组"按钮，文本提取后自动填入 moduleText 区域

### 测试结果
- 前端 TypeScript: `npx tsc --noEmit` zero errors
- 后端编译: gcc zero errors（1,536,145 bytes）

### 文件变更
**新增:**
- `src/services/fileParser.ts` — 文件解析服务（mammoth + pdfjs-dist）
- `src/components/FileUploader.tsx` — 拖拽上传组件

**修改:**
- `src/data/modules.ts` — 类型扩展 + CRUD 函数
- `src/services/api.ts` — `analyzeModule()` API 函数
- `src/WorkshopPage.tsx` — 完整重写（自定义模组 + 审核界面）
- `src/CharacterPage.tsx` — moduleId 参数修复 + 职业加成应用
- `src/RoomHall.tsx` — 自定义模组支持
- `src/RoomInside.tsx` — 自动上传模组文本
- `src/components/room/KpControlPanel.tsx` — 文件导入入口
- `D:\coc\coc7e_backend\simple_backend.c` — `/api/module/analyze` 接口
- `package.json` — mammoth + pdfjs-dist 依赖

---

## 2026-05-26 — Phase 6 可靠性

### 房间状态持久化 (#33)
- `load_rooms_from_db()` 之后从 `room_state` 表恢复成员列表到 `room_list[]`
- 服务器重启后房间列表 API 正确显示成员，不再丢失成员信息
- cJSON 解析 state_json 提取 members 数组，同步 member_count 和 current_players

### 僵尸连接清理 (#34)
- 新增 `client_last_activity[MAX_CLIENTS]` 追踪每个连接最后活动时间
- 新连接/每次收到数据时更新 `last_activity`
- 心跳线程每 30s 检查：无活动 > 30s → `closesocket` + `remove_client_from_all_rooms`
- 正常断开的清理逻辑同步更新（`last_activity = 0`）

### 骰子结果后端验证 (#35)
- `check_result` 处理器重写：后端独立校验骰子结果
- roll 值范围校验（1-100），越界直接丢弃
- 从后端角色卡 JSON 查找真实技能值，不信任前端传来的 skillValue
- 查找顺序：skills 对象 → 基础属性 → 前端值兜底
- 大成功 (roll=1) / 大失败 (roll=100) 由后端判定
- 前端/后端成功/失败不一致时记录 `[SECURITY]` 安全日志

### 测试结果
- 后端: 35 assertions 全部通过
- 前端: 30 tests 全部通过
- 合计: **65 tests/assertions 全部通过，零回归**

### 文件变更
- `simple_backend.c` — load_rooms_from_db 恢复成员列表 + 僵尸检测 + 骰子验证（~120 行新增/修改）
- `devlog/TODO.md` — Phase 6 标记完成

---

## 2026-05-26 — Phase 5 安全加固

### Token 过期机制 (#29)
- session 增加 24h TTL（`SESSION_TTL = 86400`）
- `auth_verify` 遍历链表时自动移除过期 session，过期 token 返回 -1
- 新增 `auth_cleanup_expired_sessions()` — 心跳线程每 30s 调用，批量清理

### 登录速率限制 (#30)
- 同 IP 5 次/分钟失败后封禁 15 分钟（`RATE_LIMIT_WINDOW=60`, `RATE_LIMIT_BLOCK=900`）
- 新增 `auth_check_rate_limit()` / `auth_record_login_result()`
- `handle_auth_login` 通过 `getpeername()` 提取客户端 IP
- 触发限制返回 HTTP 429 + 剩余等待秒数
- IP 哈希表 64 桶，线程安全（独立 `CRITICAL_SECTION`）

### SQL 参数化查询 (#31)
- auth.c 全部 5 处 `snprintf` SQL 拼接替换为 `sqlite3_bind_*` 参数化：
  - 注册重复检查（SELECT）、注册插入（INSERT x4）
  - 登录查询（SELECT）、密码升级（UPDATE x2）、密码修改（UPDATE x2）
- room_context.c 已经使用参数化查询，无需修改

### 请求体大小限制 (#32)
- `parse_content_length()` 解析 HTTP Content-Length 头
- POST 请求 body > 64KB（`MAX_BODY_SIZE=65536`）返回 413 Payload Too Large

### 测试结果
- 后端: 35 assertions 全部通过（test_auth 19 + test_utils 16）
- 前端: 30 tests 全部通过
- 合计: **65 tests/assertions 全部通过，零回归**

### 文件变更
- `auth.c` — Token TTL + 速率限制 + SQL 参数化（~140 行新增/修改）
- `auth.h` — 新增 3 个函数声明
- `simple_backend.c` — 速率限制集成 + 413 检查 + 心跳清理（~30 行新增）
- `devlog/TODO.md` — Phase 5 标记完成

---

## 2026-05-26 — Phase 4 测试体系搭建

### 前端测试 (Vitest + React Testing Library)

**基础设施**
- 安装 Vitest + @testing-library/react + @testing-library/user-event + jsdom
- `vitest.config.ts` — @ 路径别名 + jsdom 环境 + setup 文件
- `npm test` / `npm run test:watch` 脚本

**测试文件 (30 tests, 全部通过)**
- `src/__tests__/characterUtils.test.ts` — 保存/更新/删除/查询/迁移 8 项测试
- `src/__tests__/useDiceSystem.test.ts` — 骰子解析/检定/边界/大成功大失败 14 项测试
- `src/__tests__/components.test.tsx` — ErrorBoundary/SessionLogPage/CharacterModal/AccordionSection/EquipmentBonusesBadge 8 项测试

### 后端测试 (MinUnit 自研框架)

**自研轻量测试框架** (`tests/minunit.h`)
- 宏驱动: `TEST_ASSERT`, `TEST_ASSERT_INT_EQ`, `TEST_ASSERT_STR_EQ`, `RUN_TEST`, `TEST_SUMMARY`
- 单头文件，零外部依赖，~40 行

**测试文件 (35 assertions, 全部通过)**
- `tests/test_utils.c` — SHA-256 (3 vectors)/HMAC-SHA256 (RFC 4231)/PBKDF2 (2 vectors + null params)/Base64 roundtrip/SHA-1 = 9 tests, 16 assertions
- `tests/test_auth.c` — 注册/重复注册/短用户名/短密码/登录成功/错误密码/不存在用户/token 验证/无效 token/修改密码/短新密码/旧哈希兼容 = 12 tests, 19 assertions
- `tests/build_tests.bat` 编译脚本

### Bug 修复

**auth.c PBKDF2 前缀长度 Bug (测试发现)**
- `$pbkdf2-sha256$` 为 15 字符，`strncmp(stored, "...", 16)` 将 `1` (来自 `100000`) 与 `\0` 比较 → 格式识别永远失败 → 所有新用户登录返回"用户名或密码错误"
- 测试中 PBKDF2 roundtrip 验证通过但 login 仍返回 -1，追踪到 off-by-one
- 修正 `verify_password` 和 `auth_login` 中 `16→15` (strncmp 长度 + 指针偏移)

### 文件变更

**前端新增:**
- `vitest.config.ts` — Vitest 配置
- `src/__tests__/setup.ts` — jsdom matchers
- `src/__tests__/characterUtils.test.ts`
- `src/__tests__/useDiceSystem.test.ts`
- `src/__tests__/components.test.tsx`

**前端修改:**
- `package.json` — test/test:watch 脚本

**后端新增:**
- `tests/minunit.h` — 测试框架
- `tests/test_utils.c` — SHA/PBKDF2/Base64 测试
- `tests/test_auth.c` — 认证模块测试
- `tests/build_tests.bat` — 编译脚本

**后端修改:**
- `auth.c` — 修复 `strncmp("$pbkdf2-sha256$", 16)→15` off-by-one (2 处)

---

## 2026-05-26 — Phase 3 安全升级 & 代码收尾

### 安全升级

**密码哈希: SHA-1 → PBKDF2-HMAC-SHA256**
- `utils.c` 新增 SHA-256、HMAC-SHA256、PBKDF2-HMAC-SHA256 完整实现（~180 行，无外部依赖）
- `auth.c` 注册/密码修改使用 PBKDF2-HMAC-SHA256，100,000 次迭代，16 字节随机盐
- 存储格式: `$pbkdf2-sha256$100000$<salt_base64>$<hash_base64>`
- 旧 SHA-1 密码首次登录时自动验证并升级（零停机迁移）
- SHA-1 实现保留用于旧密码兼容

**清理硬编码 API Key**
- `ai_bridge.c` — 移除硬编码的 API key，仅从 `AI_API_KEY` 或 `AI_API_KEY_FALLBACK` 环境变量读取
- 无有效 key 时 AI 模块自动禁用（`ai_available = 0`）

### 前端新增

**Error Boundary**
- 新增 `src/components/ErrorBoundary.tsx` — React 类组件错误边界
- App.tsx 包裹 AnimatedRoutes，渲染崩溃时显示降级 UI 并提供刷新/返回首页按钮

**`any` 类型全面消除**
- SessionLogPage, CharacterPage, NewFeaturePage, RoomInside — 替换所有 `any` 类型
- 新增 `import type { User } from "@/types"` 到 RoomInside
- 全项目 `.tsx` 文件零 `any` 使用，TypeScript 编译零错误

### 代码清理

- 删除 `src/components/ChatRoom.tsx` — 死代码（聊天功能早已合并到 WebSocket 房间系统）

### SessionLogPage 改进

- 里程碑从 `all_character_cards` 正确生成，每位角色独立记录
- 团队里程碑：角色 ≥2 时自动生成
- 统计面板显示角色数量；检定数据（成功/大成功/大失败）标记为 "—" 等待后端 API
- 添加提示说明："检定数据将在接入后端跑团记录后自动同步"

### 文件变更

**后端新增/修改:**
- `utils.h` / `utils.c` — 新增 SHA-256、HMAC-SHA256、PBKDF2-HMAC-SHA256
- `auth.c` — 注册/登录/修改密码全部切换为 PBKDF2
- `ai_bridge.c` — 移除硬编码 API key

**前端新增:**
- `src/components/ErrorBoundary.tsx` — 错误边界组件

**前端修改:**
- `src/App.tsx` — 集成 ErrorBoundary
- `src/SessionLogPage.tsx` — 里程碑和统计改进
- `src/NewFeaturePage.tsx` — 消除 any 类型
- `src/CharacterPage.tsx` — 消除 any 类型
- `src/RoomInside.tsx` — 消除 any 类型，导入 User 类型

**前端删除:**
- `src/components/ChatRoom.tsx` — 死代码清理

---

## 2026-05-26 — Phase 2 功能完善 & 代码去重

### 前端重构

**代码去重**
- 提取 `AccordionSection` 组件 — GuidePage.tsx 和 RulebookPage.tsx 共享，消除 ~80 行重复 JSX
- 提取 `getModuleJobs()` 到 `src/data/modules.ts` — CharacterPage.tsx 和 CharCreationDialog.tsx 共享
- 提取 `EquipmentBonusesBadge` 组件 — CharacterPage.tsx 和 NewFeaturePage.tsx 共享装备加成展示
- ToolsPage.tsx 骰子解析统一使用 `useDiceSystem` hook

**Bug 修复**
- KpControlPanel: 未选目标玩家时操作增加 toast 提示
- ToolsPage: 骰子按钮改为调用 `handleRollDice` 以正确更新 state

**聊天系统合并**
- 移除独立 ChatPage.tsx（WebSocket /chat 端点后端未实现，非功能性）
- `/chat` 路由重定向至 `/room` 房间系统
- ProfilePage "聊天室" 按钮改为 "游戏房间"

**用户认证迁移到后端**
- 登录/注册改为调用后端 HTTP API（`POST /api/auth/login`, `/api/auth/register`）
- 密码使用 SHA-1 + 盐哈希存储于 SQLite users 表（不再明文存储于 localStorage）
- 登录后返回 session token，存入 `auth_token`
- `currentUser` 对象不再包含密码字段
- 密码修改通过 `POST /api/auth/change-password` 后端验证
- 旧 localStorage 用户自动迁移到后端（首次登录时触发）

### 后端新增 (coc7e_backend)
- `auth.h` / `auth.c` — 用户认证模块（用户表、注册、登录、token 验证、密码修改）
- `POST /api/auth/register` — 注册新用户
- `POST /api/auth/login` — 登录，返回 session token
- `POST /api/auth/verify` — 验证 token 有效性
- `POST /api/auth/change-password` — 通过 token 修改密码
- `build.bat` 编译列表新增 `auth.c`

### 新增文件
- `src/components/AccordionSection.tsx` — 可复用手风琴卡片组件
- `src/components/EquipmentBonusesBadge.tsx` — 装备加成徽章组件
- `D:\coc\coc7e_backend\auth.h` — 认证模块头文件
- `D:\coc\coc7e_backend\auth.c` — 认证模块实现

### 修改文件
- `src/data/modules.ts` — 新增 `getModuleJobs()` 导出函数
- `src/GuidePage.tsx` — 使用 AccordionSection
- `src/RulebookPage.tsx` — 使用 AccordionSection
- `src/CharacterPage.tsx` — 使用共享 getModuleJobs 和 EquipmentBonusesBadge
- `src/NewFeaturePage.tsx` — 使用 EquipmentBonusesBadge
- `src/components/room/CharCreationDialog.tsx` — 使用共享 getModuleJobs
- `src/App.tsx` — 移除 ChatPage 路由和导航项
- `src/LoginPage.tsx` — 后端 API 登录 + 旧账号自动迁移
- `src/RegisterPage.tsx` — 后端 API 注册
- `src/ProfilePage.tsx` — 移除 user_list，密码修改走后端
- `D:\coc\coc7e_backend\simple_backend.c` — 新增 4 个认证路由
- `D:\coc\coc7e_backend\build.bat` — 编译新增 auth.c

---

## 2026-05-26 — Phase 1 安全加固完成

### 后端关键修复 (coc7e_backend)

**ws_send 缓冲区溢出** (`simple_backend.c`)
- 将 1024 字节栈上固定缓冲区改为 `malloc` 动态分配，支持任意长度消息
- 修复前 AI 长回复会导致栈溢出崩溃

**get_room_context 释放后使用** (`room_context.c`)
- 移除不安全的单条目缓存，每次从 DB 加载独立副本
- 修复前多房间并发时 thread A 的指针被 thread B 释放导致 crash

**API Key 硬编码** (`ai_bridge.c`)
- 从环境变量 `AI_API_KEY` 或 `AI_API_KEY_FALLBACK` 读取
- 无有效 Key 时禁用 AI 模块并打印警告

**TerminateThread 强制杀线程** (`simple_backend.c`)
- 新增 `shutdown_event` 事件对象
- Worker 线程使用 `WaitForMultipleObjects` 等待信号量或关闭事件
- 心跳线程使用可中断的 `WaitForSingleObject` 替代 `Sleep`
- 主线程优雅通知 + 等待线程退出（5s 超时）

**SQLite schema 修复** (`room_context.c`)
- `rooms` 表新增 `module_text` 和 `last_updated` 列，修复 `save_module_text` 静默失败

### 前端修复

**角色卡 Schema 统一**
- `ProfilePage.tsx`：从 `all_character_list` + 嵌套 CharacterData 迁移到 `getAllCharacterCards()` + `CharacterCard`
- `CharacterPage.tsx` / `NewFeaturePage.tsx`：草稿键 `coc_character_full` → `character_draft`
- `characterUtils.ts`：新增 `runMigration()` 自动将旧 key 数据迁移到 `all_character_cards`
- `SessionLogPage.tsx`：已在上轮修复中使用 `all_character_cards`

**代码清理**
- `CharacterPage.tsx`：移除未使用的 Select 系列导入
- 全项目 TypeScript 编译零错误

### 迁移说明

**后端 API Key**：编译后设置环境变量
```bash
set AI_API_KEY=sk-your-key-here
coc_server.exe
```

**数据库**：若已有 `coc_data.db`，需删除后重启让后端重建（新增了两列）。

---

## 2026-05-26 — Bug 批量修复 & 文档完善

### 完成事项

**配置集中化**
- [x] 新增 `src/config.ts` — 集中管理 API 和 WebSocket URL，支持环境变量覆盖
- [x] 更新 `api.ts`, `RoomHall.tsx`, `useWebSocket.ts`, `ChatPage.tsx` 使用 config 导入

**Bug 修复**
- [x] MessageBubble 骰子消息样式生效（条件判断顺序修正）
- [x] 满血/满SAN 按钮：发送差值而非累加值
- [x] 增益/减益输入框：连接 `setLocalStatus` 实现可编辑
- [x] 公告/剧本修改：发送 WebSocket 消息通知后端
- [x] WebSocket 断线重连：指数退避，最大 30s 延迟

**代码清理**
- [x] 移除 `characterUtils.ts` 中泄露角色数据的 console.log
- [x] 移除 `LoginPage.tsx` 中泄露凭据的 console.log，修复无效 JSX 注释
- [x] 移除 `useWebSocket.ts`, `useRoomState.ts` 中的 console.log/error
- [x] 清理 `RoomHall.tsx`, `ChatPage.tsx`, `ProfilePage.tsx` 未使用的导入
- [x] 新增 `src/types/index.ts` 共享 User 类型

**ChatPage 修复**
- [x] 使用 React Router `useNavigate` 替代 `window.location.href`
- [x] 使用 config 导入替代硬编码 URL
- [x] 清理 7 个未使用的图标导入

**SessionLogPage 修复**
- [x] 使用正确的 `all_character_cards` 键读取角色数据
- [x] 移除虚构的统计公式
- [x] 移除对不存在 localStorage 键的读取

**文档**
- [x] 新增 `docs/TECHNICAL_SPECS.md` — 技术规范（架构、数据流、协议）
- [x] 新增 `docs/DESIGN_STANDARDS.md` — 设计规范（色彩、组件、游戏规则）
- [x] 新增 `docs/EXECUTION_STEPS.md` — 执行步骤（环境、编译、调试）
- [x] 新增 `docs/CODING_CONVENTIONS.md` — 编码规范（TS/React/C 命名与风格）
- [x] 更新 `devlog/TODO.md` — 标记已修复项

---

## 2026-05-27 — Phase 12: 全项目审计 + 多项修复

### 审计范围
对全部 30+ 个 TSX 文件进行系统性代码审查，覆盖 10 个页面、8 个共享组件、2 个工具模块。共发现 **51 个问题**（10 Critical / 28 Warning / 13 Suggestion）。

### 关键修复（15+ 项）

**HomePage**
- 退出登录：从只删除 `current_room_id` → 统一删除 `currentUser` + `auth_token` + `current_room_id`
- 公告 tab 筛选：`type` 字段对齐 tab name（module/system/event），`latest` 显示全部，其他按类型筛选

**ProfilePage**
- 复制角色卡：列表按钮传入角色对象参数，不再总是复制已选中角色
- 删除角色：添加 `confirm()` 确认弹窗

**SessionLogPage**
- 统计面板：5 个字段从死值 `-1`（永远显示 "---"）→ `0`，判定逻辑修正
- JSON 解析：`localStorage` 读取加 try-catch，防止损坏数据白屏

**ChatPage**
- 连接错误提示：`alert()` → `showToast()` 统一体验
- WebSocket 消息解析加 try-catch

**WorkshopPage**
- 搜索框：死控件 → 接 `useState` 过滤模组名称/标签
- 筛选按钮：纯装饰 → 难度下拉菜单（简单/中等/困难/极难）

**RoomHall → 新增房间删除**
- 后端: `POST /api/room/delete` — 验证房主身份，删除 `rooms` + `room_state` 表记录，清理内存数组
- 前端: `api.ts` 新增 `deleteRoom()`，"我的房间" tab 删除/编辑按钮启用

**ChatArea 布局**
- 骰子面板改为相对于外层容器绝对定位，不再受内部 flex 影响
- 横幅移到消息列表上方，输入区始终固定在底部
- 移动端自适应（全宽），桌面端固定 320px

**CharacterPage 编辑修复**
- `buildCardFromState` 保留原卡片 `id`，编辑不再创建重复卡
- `Skill[]` → `SkillEntry[]` 类型转换修复

### 共享组件修复
- **ErrorBoundary**: 移除无效 `setState`（`location.reload()` 前设 state 无意义），主题从 amber/slate → ark 黑/青
- **Toast**: `setTimeout` 用 `useRef` 追踪，组件卸载时 `clearTimeout` 防止泄漏；弹窗时长 3s → 4s

### 测试结果
- 后端编译: gcc zero errors
- 前端 TypeScript: `tsc --noEmit` zero errors

### 文件变更
- `simple_backend.c` — 新增 `handle_delete_room` + 路由（~50 行）
- `src/services/api.ts` — 新增 `deleteRoom()`
- `src/RoomHall.tsx` — 启用删除/编辑按钮 + `handleDeleteRoom`
- `src/ChatArea.tsx` — 布局重构（工具面板定位方式变更）
- `src/CharacterPage.tsx` — 编辑保留 ID + Skill 类型转换
- `src/NewFeaturePage.tsx` — 编辑传递原始 ID
- `src/HomePage.tsx` — 统一 logout + tab 筛选修复
- `src/ProfilePage.tsx` — copyCharInfo 参数化 + 删除确认
- `src/SessionLogPage.tsx` — stats 修复 + try-catch
- `src/ChatPage.tsx` — alert→toast + JSON try-catch
- `src/WorkshopPage.tsx` — 搜索/筛选功能化
- `src/components/ErrorBoundary.tsx` — 主题统一 + 清理无效代码
- `src/components/Toast.tsx` — setTimeout 清理修复

---

## 2026-05-27 — Phase 11E: UI/UX 深度打磨

### SAN/HP 条视觉增强
- HP 条：绿色→橙色→红色渐变，rounded-full 圆角，500ms 平滑过渡
- SAN 条：绿色→黄色→红色渐变，**疯狂状态脉冲动画**（animate-pulse 红/紫边框）
- 条高从 h-2.5 升级到 h-3，等宽数字字体

### 场景氛围指示器
- `simple_backend.c` — 新增 `scene_tags` WebSocket 广播（每次 AI 更新场景标签时推送）
- `RoomHeader.tsx` — 顶部新增场景氛围栏：地点（MapPin 图标）+ 标签徽章
- 7 种 COC 氛围标签配色：恐怖(红)、战斗(橙)、调查(蓝)、安全区(绿)、潜行(紫)、追逐(黄)、仪式(粉)

### 骰子历史面板
- `RoomInside.tsx` — `doCheckRoll` 自动记录每次掷骰（时间/结果/详情）
- 工具标签页新增掷骰记录区域：古金色数值 + 等宽字体，最高 50 条上限
- 清空按钮重置历史

### 孤注一掷 UI
- 检定失败后自动显示红色横幅 "【技能】检定失败 — 是否孤注一掷？"
- 孤注一掷按钮直接发送 WebSocket 消息给 AI

### 状态
- 后端编译通过（1.53MB），前端 tsc 零错误
- COC 7e 核心规则差距全部关闭

---

## 2026-05-27 — Phase 11D: 孤注一掷 + 幸运 + 时间系统

### AI Prompt 规则扩展
- 第 10 条：COC 7e 孤注一掷规则 — 失败后可重试、成功正常、失败后果极严重、只能一次
- 第 11 条：幸运规则 — 消耗幸运改善检定、幸运检定、KP 控制恢复
- 第 12 条：时间追踪 — 1920 年代氛围、调查/旅行时间消耗

### 前端孤注一掷
- `RoomInside.tsx` — `pushableCheck` 状态跟踪最近一次失败检定
- `RoomInside.tsx` — `handlePushRoll()` 直接发送 WebSocket 消息触发 AI 重新检定
- `ChatArea.tsx` — 红色横幅 "检定失败 — 是否孤注一掷？" + 孤注一掷/放弃按钮

### 游戏时间追踪
- `SceneState` 新增 `game_day` / `game_hour` / `game_date_str` 字段

### 状态
- 后端编译通过（1.53MB），前端 tsc 零错误

---

## 2026-05-27 — Phase 11C: COC 7e 疯狂/理智系统

### 疯狂发作 (Bout of Madness)
- `game_actions.c` — `execute_action` SAN_CHECK：单次损失 >= 5 点自动触发疯狂发作（`insanity_state = 1`）
- 结果描述自动追加 `[疯狂发作! 需进行智力检定以决定是否陷入临时疯狂]`
- SAN 归零自动触发长期疯狂（`insanity_state = 3`）

### AI Prompt 更新
- 新增第 9 条规则：完整 COC 7e 疯狂/理智系统说明
- AI 被教导：疯狂发作后 → 使用 `request_check(智力)` → 成功=临时疯狂(1d10h) / 失败=压抑记忆
- 6 种临时疯狂症状：失忆/昏厥、恐惧症、幻觉、强迫行为、偏执妄想、癔症
- 使用 `apply_debuff` 施加疯狂相关减益（如"恐高症"、"幻觉"等）

### 状态持久化
- `PlayerState` 新增 `insanity_state` / `san_loss_this_scene` — 跨回合持久化
- `broadcast_full_status()` 广播理智状态到前端
- `all_players_context` 向 AI 展示全队理智状态（正常/疯狂发作中/临时疯狂/长期疯狂）

### 前端展示
- `BattleStatusBar.tsx` — 理智状态指示器：红色边框=疯狂发作 / 紫色=临时疯狂 / 灰色=长期疯狂
- `MemberList.tsx` — 悬停弹窗显示其他玩家理智状态
- `useBattleState.ts` — 解析 `insanityState` / `sanLossThisScene` 字段

### 状态
- 后端编译通过，前端 tsc 零错误

---

## 2026-05-27 — Phase 11B: COC 7e 奖励骰/惩罚骰

### 后端
- `game_actions.c` — 新增 `roll_d100_with_bp()`：掷主十面骰 + 额外奖励/惩罚骰，取最低/最高十位数
- `game_actions.c` — `execute_action` REQUEST_CHECK：从 `value1=bonus_dice` / `value2=penalty_dice` 读取 bp
- `ai_bridge.c` — TOOLS_JSON_SCHEMA request_check 新增 `bonus_dice`(0-2) / `penalty_dice`(0-2) 参数
- `ai_bridge.c` — prompt 新增第 8 条规则：COC 7e 奖励/惩罚骰触发条件（光线/工具/时间/环境）
- `ai_bridge.c` — `parse_single_action` 新增 REQUEST_CHECK case 解析 bp
- `simple_backend.c` — check_request 广播包含 `bonus_dice` / `penalty_dice` 字段

### 前端
- `types/room.ts` — CheckRequest 新增 `bonus_dice` / `penalty_dice` 字段
- `useChatMessages.ts` — 解析 bp 并在消息摘要中显示 `[N奖励骰]` / `[N惩罚骰]`
- `MessageBubble.tsx` — 检定卡片顶部显示 bp 徽章（绿色奖励骰 / 红色惩罚骰）
- `ChatArea.tsx` — 检定横幅显示 bp 标记
- `RoomInside.tsx` — `doCheckRoll` 实现前端 bp 掷骰（多十面骰取优/取劣）

### COC 7e 规则
- **奖励骰**: 额外掷一个十面骰，取更低的十位数（有利于玩家）
- **惩罚骰**: 额外掷一个十面骰，取更高的十位数（不利于玩家）
- AI 根据场景情况（光线、工具、时间、环境）自动判断施加几颗 bp
- bp 互斥（不同时存在），与难度修正（regular/hard/extreme）叠加

### 状态
- 后端编译通过，前端 tsc 零错误

---

## 2026-05-27 — Phase 11A: 多人上下文 + NPC 对话系统

### 多人玩家上下文 (Multi-Player Context)
- `simple_backend.c` 聊天管线：从只传单个玩家状态改为遍历 `ctx->players[]` 构建全队上下文
- 每个玩家条目包含：HP/SAN/增益/减益 + 角色名/职业（从 character_json 提取）
- `build_tool_call_prompt()` 参数签名更新：`character_json` + `hp_san` → `all_players_context`
- AI 守秘人现在知道所有玩家的状态，可以针对特定玩家做 NPC 对话或差异化叙事

### NPC 对话工具 (npc_dialogue)
- `ai_bridge.h` — AiActionType 枚举新增 `AI_ACT_NPC_DIALOGUE = 9`
- `ai_bridge.c` — TOOLS_JSON_SCHEMA 新增 npc_dialogue 工具定义（npc_name/text/emotion/target）
- `ai_bridge.c` — parse_single_action 新增 NPC_DIALOGUE case 解析
- `game_actions.c` — validate_action / execute_action 新增 NPC_DIALOGUE 支持
- `simple_backend.c` — 新增 NPC 对话广播循环：发送 `npc_dialogue` WebSocket 消息 + 写入聊天历史

### 前端 NPC 对话渲染
- `types/room.ts` — 新增 `NpcDialogue` 类型，`ChatMessage` 扩展 `npcDialogue` 字段
- `useChatMessages.ts` — 新增 `npc_dialogue` WebSocket 消息处理器，情绪标签自动中文化
- `MessageBubble.tsx` — NPC 对话独立气泡样式：深石色背景 + 琥珀边框 + 斜体衬线字体 + 引号对话内容

### 状态
- 后端编译通过（1.5MB exe），前端 tsc 零错误

---

## 2026-05-27 — Phase 10: AI KP 结构化 JSON 工具调用

### 架构
```
旧: 玩家消息 → AI 自由文本(含伪标记) → 后端 strstr 提取 → 广播
新: 玩家消息 → Stage1 AI(JSON工具调用) → 后端校验执行 → Stage2 AI(叙事) → 广播
```

### Phase 10A — AI 工具调用系统
- `ai_bridge.h` — 定义 9 种工具类型枚举 + AiAction/AiResponse 数据结构
- `ai_bridge.c` — 重写 `build_tool_call_prompt()`，注入完整 JSON Schema 工具定义
- `ai_bridge.c` — 新增 `parse_ai_actions()` JSON 解析器，失败时 fallback 旧标记
- `ai_bridge.c` — 新增 `ai_narrate_results()` Stage 2 纯叙事
- `ai_bridge.c` — 新增 `ai_call_api()` / `ai_is_available()` 公共接口

### Phase 10B — 校验与执行层
- 新建 `game_actions.c/h` — validate_action / execute_action / execute_actions
- 支持：技能检定、理智检定、造成伤害、增益/减益、叙事、线索、场景标签、切换场景
- 单元测试：16 tests / 31 assertions 全部通过

### Phase 10C — 双阶段管线集成
- `simple_backend.c` 聊天处理改为 Stage1 → execute → Stage2 流程
- check_result 处理器简化为 `ai_narrate_results()`
- 移除关键词强制注入 + strstr 后处理（保留在 fallback 分支）
- 新增 `check_request` 结构化消息类型广播

### Phase 10D — 场景状态 + 模组分块 RAG
- RoomContext 新增 SceneState（tags, clues, NPCs, location, plot_flags）
- ModuleChunk 结构 + `module_chunk_split()` / `module_chunk_search()` 简易 RAG
- `build_narration_context()` 结合场景状态 + 相关模组片段

### Phase 10E — 前端适配
- `types/room.ts` — CheckRequest 类型，ChatMessage 扩展 checkRequest 字段
- `useChatMessages.ts` — 监听 check_request WebSocket 消息
- `MessageBubble.tsx` — 结构化检定卡片（琥珀色、技能名、目标值、一键掷骰按钮）
- `RoomInside.tsx` — check_request 处理器 + 角色技能值自动查找

### Bug 修复
- `load_ai_key()` 忽略硬编码默认 key 导致 AI 不可用 → 修正为环境变量优先但保留代码默认值
- cJSON 技能值查找始终返回 0 → 改为遍历 baseSkills/customSkills 数组匹配 name 字段
- `CURLOPT_WRITEDATA` 类型警告 → 添加 `(void *)` 转换

---

## 2026-05-26 — RoomInside 全面重构

### 完成事项

**后端改动 (simple_backend.c)**
- [x] 新增 `subscribe_room` 消息类型：客户端连入时订阅房间，后端自动绑定并广播当前状态
- [x] 修复聊天广播 Bug：`ws_room_broadcast` 改为发给房间内所有人（含发送者），之前发送者看不到自己的消息
- [x] 新增 `leave_room` 消息处理：玩家退房时通知后端，同步清理 RoomContext 和 room_list
- [x] 新增 `kick_member` 消息处理：房主踢人时通知后端，广播踢出通知并同步成员列表

**前端重构**
- [x] 新增 `src/types/room.ts` — 统一房间相关类型定义
- [x] 新增 `src/services/api.ts` — 集中管理后端 HTTP API 调用
- [x] 新增 `src/hooks/useWebSocket.ts` — WebSocket 连接管理、消息分发
- [x] 新增 `src/hooks/useRoomState.ts` — 房间状态从后端同步
- [x] 新增 `src/hooks/useBattleState.ts` — 战斗状态（HP/SAN）从后端同步
- [x] 新增 `src/hooks/useChatMessages.ts` — 聊天消息从后端同步
- [x] 新增 `src/hooks/useTurnOrder.ts` — 行动顺序管理
- [x] 新增 `src/hooks/useDiceSystem.ts` — 骰子解析和检定
- [x] 新增 11 个 room 子组件：RoomHeader, ChatArea, MessageBubble, MemberList, KpControlPanel, BattleStatusBar, TurnOrderPanel, SettingsPanel, CharacterModal, CharCreationDialog, PostGameStats
- [x] 重写 RoomInside.tsx：1642行 → ~400行，只负责组合 hooks 和子组件

### 架构变更
- **数据流统一**：用户操作 → WebSocket → 后端处理 → 广播 → 前端所有客户端同步更新
- **单一真相来源**：后端是唯一权威，localStorage 不再存储游戏数据（只保留用户登录信息）
- **组件职责分离**：每个组件只负责一个功能区域
