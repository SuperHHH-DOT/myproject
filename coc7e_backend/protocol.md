# 后端 API 协议

前端与后端通过 HTTP JSON 接口对接。默认服务地址为 `http://<ip>:8080`。

## 1. 上传 COC 车卡

- URL: `POST /api/card/upload`
- 内容类型: `application/json`
- 请求体:
```json
{
  "owner": "玩家ID或昵称",
  "nickname": "玩家昵称",
  "avatar": "头像URL或base64占位",
  "card": {
    "name": "角色名",
    "job": "职业",
    "attributes": {
      "STR": 50,
      "CON": 45,
      "DEX": 40,
      "INT": 35,
      "POW": 40,
      "CHA": 30
    },
    "skills": [
      { "name": "侦查", "value": 60 },
      { "name": "交涉", "value": 50 }
    ]
  }
}
```
- 返回数据: `{"success": true, "message": "..."}`

## 2. 上传跑团模组

- URL: `POST /api/module/upload`
- 内容类型: `application/json`
- 请求体:
```json
{
  "room_owner": "房主ID",
  "room_nickname": "房主昵称",
  "room_avatar": "房主头像URL",
  "module_name": "模组名称",
  "module_filename": "scenario.docx",
  "module_base64": "...",
  "max_players": 6
}
```
- 返回数据: `{"success": true, "room_id": "...", "message": "kp已接收模组，即将创建房间"}`

## 3. 创建房间

- URL: `POST /api/room/create`
- 内容类型: `application/json`
- 请求体:
```json
{
  "room_owner": "房主ID",
  "room_nickname": "房主昵称",
  "room_avatar": "房主头像URL",
  "module_id": "...",
  "max_players": 6
}
```
- 返回数据: `{"success": true, "room_id": "..."}`

## 4. 房间聊天

### 发送消息
- URL: `POST /api/room/<room_id>/chat`
- 内容类型: `application/json`
- 请求体:
```json
{
  "sender": "user123",
  "nickname": "玩家昵称",
  "avatar": "头像URL",
  "message": "我想搜索周边环境"
}
```
- 返回数据: `{"success": true}`

### 获取消息
- URL: `GET /api/room/<room_id>/chat?since=<timestamp>`
- 返回数据:
```json
{
  "success": true,
  "messages": [
    { "sender": "user123", "nickname": "玩家A", "avatar": "...", "message": "...", "timestamp": 1680000000 },
    { "sender": "kp", "nickname": "kp", "avatar": "?", "message": "AI回复文本", "timestamp": 1680000001 }
  ]
}
```

## 5. 房间状态

- URL: `GET /api/room/<room_id>/status`
- 返回数据: `{"success": true, "room_id": "...", "status": "active", "module_name": "..."}`

## 6. 心跳

- URL: `GET /api/health`
- 返回数据: `{"success": true, "message": "ok"}`
