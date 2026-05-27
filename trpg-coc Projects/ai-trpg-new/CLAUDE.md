# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Project Overview

AI TRPG platform for Call of Cthulhu (COC 7e). Two-part architecture:

- **Frontend**: `d:\trpg-coc Projects\ai-trpg-new` — React 19 + TypeScript + Vite 8 + Tailwind CSS 4
- **Backend**: `D:\coc\coc7e_backend` — C (simple_backend.c) + SQLite + WebSocket + multi-threaded worker pool

The backend is the single source of truth. Game state flows: user action → WebSocket → backend process → broadcast → all clients update. localStorage stores only login session and character card drafts — never game state.

## Build & Run

### Frontend

```bash
cd "d:\trpg-coc Projects\ai-trpg-new"
npm install
npm run dev           # dev server at localhost:5173
npm run build         # production build to dist/
npx tsc --noEmit      # TypeScript type check only
```

### Backend

```bash
cd D:\coc\coc7e_backend
build.bat             # compile with gcc (MinGW-w64)
coc7e_backend.exe     # starts on port 8080
```

The backend compiles these files (see `build.bat`): `simple_backend.c room_context.c utils.c ai_bridge.c auth.c db.c sqlite3.c cJSON.c`, linked with `-lcurl -lws2_32 -lpthread`.

Backend provides HTTP API on port 8080 and WebSocket on `ws://localhost:8080/ws`. Health check: `GET /api/health`.

API host/port configurable via `VITE_API_HOST` / `VITE_API_PORT` env vars (see `src/config.ts`).

## Architecture

### Data Flow

```
Browser (React SPA)
    ├── HTTP (port 8080) ──→ C Backend
    └── WebSocket ────────→   ├── SQLite (coc_data.db)
                              ├── AI Bridge (external AI via libcurl)
                              └── 4-worker thread pool
```

- All game state (rooms, battle, chat) syncs through WebSocket broadcasts
- HTTP used only for auth (register/login/change-password) and room CRUD (create/list/join)
- Frontend hooks (`useWebSocket`, `useRoomState`, `useBattleState`, `useChatMessages`) manage WS message dispatch

### WebSocket Message Protocol

Messages are JSON with a `type` field. Key types: `subscribe`, `chat`, `room_state`, `battle_update`, `battle_init`, `battle_attack`, `check_result`, `kp_batch_san`, `kp_reset_all`, `change_room_state`, `leave_room`, `kick_member`.

### HTTP API Endpoints

| Method | Path | Purpose |
|--------|------|---------|
| POST | `/api/auth/register` | Register (body: `{username, password}`) |
| POST | `/api/auth/login` | Login (returns `{token, username}`) |
| POST | `/api/auth/verify` | Verify session token |
| POST | `/api/auth/change-password` | Change password (body: `{token, newPassword}`) |
| POST | `/api/room/create` | Create room |
| GET | `/api/room/list` | List rooms |
| POST | `/api/room/join` | Join room |
| POST | `/api/room/*/module` | Upload module background |
| GET | `/api/health` | Health check |

### Frontend Structure

```
src/
├── components/
│   ├── room/          # Room sub-components (ChatArea, KpControlPanel, etc.)
│   ├── ui/            # Base UI (Card, Input, Button, etc.)
│   ├── AccordionSection.tsx   # Reusable accordion card
│   ├── EquipmentBonusesBadge.tsx  # Equipment bonus chips
│   └── Toast.tsx
├── hooks/             # useWebSocket, useRoomState, useBattleState, useChatMessages, useTurnOrder, useDiceSystem
├── services/          # api.ts — HTTP API wrappers
├── types/             # Shared TypeScript types
├── data/              # modules.ts — preset module config + getModuleJobs()
├── config.ts          # API_BASE, WS_URL (env-overridable)
├── characterUtils.ts  # CharacterCard type, CRUD, migration
└── App.tsx            # Routes and nav
```

### Backend Structure

| File | Role |
|------|------|
| `simple_backend.c` | HTTP routing + WebSocket + worker pool + message dispatch |
| `room_context.c/h` | Room state, members, persistence to SQLite |
| `ai_bridge.c/h` | External AI API calls (KP replies) |
| `auth.c/h` | User auth: SHA-1+salt hashing, session tokens, users table |
| `db.c/h` | Card/module/chat file-based storage |
| `utils.c/h` | SHA-1, Base64, JSON escape, directory utils |
| `cJSON.c/h` | JSON parse/serialize library |
| `sqlite3.c/h` | SQLite embedded database |

Thread model: main thread accepts connections and enqueues tasks; 4 worker threads dequeue and process. Each room has a `RoomContext` with members and player state. Thread safety via `CRITICAL_SECTION` locks and a shutdown event object (no more `TerminateThread`).

### Auth System

Passwords hashed with SHA-1 + random 16-char salt, stored in SQLite `users` table. Login returns a random 64-char hex session token stored in an in-memory linked list. Frontend stores `auth_token` and `currentUser` (without password) in localStorage. Legacy localStorage accounts (`user_list`) auto-migrate to backend on first login attempt.

## Key Conventions

- Import paths use `@/` alias for `src/` (e.g. `import { foo } from "@/services/api"`)
- Components: `export default function`, props as inline `type Props = {...}`
- Event handlers: `handle + Action` (e.g. `handleSendChat`, `handleRollDice`)
- C functions: `snake_case`, structs: `PascalCase`, globals: `g_` prefix
- No `console.log` of sensitive data (passwords, tokens, PII)
- `@/` alias defined in both `tsconfig.json` and `vite.config.ts`
