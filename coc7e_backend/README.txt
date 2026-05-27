# COC 7e 后端服务

这是一个基于 C 的后端项目，旨在与前端 `ai-trpg-new` 对接，实现 COC 7e 车卡存储、AI 主持和实时跑团基础服务。

## 功能

- HTTP 服务接口，监听默认端口 `8080`
- 接收前端上传的 COC 7e 车卡数据，自动验证并写入数据库，同时备份
- 接收前端上传的跑团模组文件，保存原始文件并提取文本内容
- 提供房间创建、聊天记录、AI 回复等接口
- 简单的 AI 桥接器，可调用外部 AI 服务或使用内置默认回复
- 数据存储使用项目目录下的 `data/` 和 `backups/`

## 快速开始

1. 将本项目放到 `F:\coc\coc7e_backend`
2. Windows 下需要安装 `gcc` 和 `curl`
3. 可选：安装 `pandoc` 用于 DOCX 文档解析
4. 在命令行中运行：

```powershell
cd F:\coc\coc7e_backend
make
```

5. 运行服务：

```powershell
./coc7e_backend
```

## AI 配置

若需要对接外部 AI，请设置环境变量：

- `AI_API_URL` - AI 服务 URL
- `AI_API_KEY` - AI 访问令牌
- `AI_MODEL` - AI 模型名称（可选）

默认情况下，若未配置 AI 服务，后端会返回简化的内置主持回复。

## 数据目录

- `data/cards.ldjson` - 每行一条车卡 JSON
- `data/rooms.ldjson` - 房间记录
- `data/chat_<room_id>.ldjson` - 房间聊天记录
- `data/modules/` - 上传的模组原始文件
- `backups/cards/` - 车卡备份文件

## 前端对接

请参考 `protocol.md` 中定义的 HTTP 接口和数据格式。
