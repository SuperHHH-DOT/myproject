#include "room_context.h"
#include "utils.h"
#include "cJSON.h"
#include "config_loader.h"
#include "logger.h"
#include <stdio.h>
#include <stdlib.h>
#include <string.h>
#include <time.h>
#include <windows.h>

sqlite3 *g_db = NULL;           // 全局数据库句柄
static CRITICAL_SECTION db_lock;
static int db_initialized = 0;

// 初始化数据库（必须最早调用）
void init_database(void) {
    if (db_initialized) return;
    InitializeCriticalSection(&db_lock);
    const char *db_path = config_get_str("database", "path", "coc_data.db");
    int rc = sqlite3_open(db_path, &g_db);
    if (rc != SQLITE_OK) {
        log_error("无法打开数据库: %s", sqlite3_errmsg(g_db));
        return;
    }
    // 创建房间表（如果不存在）
    const char *sql_rooms =
        "CREATE TABLE IF NOT EXISTS rooms ("
        "room_id TEXT PRIMARY KEY, "
        "room_name TEXT, "
        "creator TEXT, "
        "max_players INTEGER, "
        "current_players INTEGER, "
        "status INTEGER, "
        "script_name TEXT, "
        "notice TEXT, "
        "created_at INTEGER, "
        "module_text TEXT, "
        "last_updated INTEGER)";
    sqlite3_exec(g_db, sql_rooms, NULL, NULL, NULL);
    // Phase 7: 添加 password 列（兼容旧数据库，忽略"列已存在"错误）
    sqlite3_exec(g_db, "ALTER TABLE rooms ADD COLUMN password TEXT DEFAULT ''", NULL, NULL, NULL);
    // 创建房间状态表（用于存储房间上下文 JSON）
    const char *sql_state =
        "CREATE TABLE IF NOT EXISTS room_state ("
        "room_id TEXT PRIMARY KEY, "
        "state_json TEXT, "
        "updated_at INTEGER)";
    sqlite3_exec(g_db, sql_state, NULL, NULL, NULL);
    db_initialized = 1;
    log_info("SQLite 数据库初始化完成");
}

// 内部函数：序列化 RoomContext 为 JSON（增强版，包含房间状态和成员列表）
static char* serialize_context(RoomContext *ctx) {
    cJSON *root = cJSON_CreateObject();
    cJSON_AddStringToObject(root, "room_id", ctx->room_id);
    cJSON_AddStringToObject(root, "password", ctx->password);
    cJSON_AddStringToObject(root, "module_text", ctx->module_text);
    cJSON_AddNumberToObject(root, "room_state", ctx->room_state);
    
    // 成员列表
    cJSON *members_arr = cJSON_CreateArray();
    for (int i = 0; i < ctx->member_count; i++) {
        cJSON_AddItemToArray(members_arr, cJSON_CreateString(ctx->members[i]));
    }
    cJSON_AddItemToObject(root, "members", members_arr);
    cJSON_AddNumberToObject(root, "member_count", ctx->member_count);
    
    // 玩家列表
    cJSON *players = cJSON_AddArrayToObject(root, "players");
    for (int i = 0; i < ctx->player_count; i++) {
        PlayerState *p = &ctx->players[i];
        cJSON *player = cJSON_CreateObject();
        cJSON_AddStringToObject(player, "player_id", p->player_id);
        cJSON_AddStringToObject(player, "character_json", p->character_json);
        cJSON_AddNumberToObject(player, "hp", p->hp);
        cJSON_AddNumberToObject(player, "max_hp", p->max_hp);
        cJSON_AddNumberToObject(player, "san", p->san);
        cJSON_AddNumberToObject(player, "max_san", p->max_san);
        cJSON_AddStringToObject(player, "temp_buff", p->temp_buff);
        cJSON_AddStringToObject(player, "temp_debuff", p->temp_debuff);
        cJSON_AddItemToArray(players, player);
    }
    cJSON_AddNumberToObject(root, "player_count", ctx->player_count);
    cJSON_AddNumberToObject(root, "history_count", ctx->history_count);
    cJSON_AddNumberToObject(root, "history_start", ctx->history_start);
    cJSON *chat_history = cJSON_AddArrayToObject(root, "chat_history");
    for (int i = 0; i < MAX_HISTORY; i++) {
        if (strlen(ctx->chat_history[i]) > 0) {
            cJSON_AddStringToObject(chat_history, NULL, ctx->chat_history[i]);
        }
    }
    char *json_str = cJSON_PrintUnformatted(root);
    cJSON_Delete(root);
    return json_str;
}

// 内部函数：从 JSON 反序列化 RoomContext（增强版）
static RoomContext* deserialize_context(const char *json_str, const char *room_id) {
    if (!json_str) return NULL;
    cJSON *root = cJSON_Parse(json_str);
    if (!root) return NULL;
    RoomContext *ctx = calloc(1, sizeof(RoomContext));
    strncpy(ctx->room_id, room_id, 63);
    
    // 新增：房间状态与成员列表
    cJSON *room_state = cJSON_GetObjectItem(root, "room_state");
    ctx->room_state = (room_state && cJSON_IsNumber(room_state)) ? room_state->valueint : 0;
    cJSON *password = cJSON_GetObjectItem(root, "password");
    if (password && cJSON_IsString(password)) {
        strncpy(ctx->password, password->valuestring, 63);
    } else {
        ctx->password[0] = '\0';
    }
    cJSON *members_arr = cJSON_GetObjectItem(root, "members");
    if (members_arr && cJSON_IsArray(members_arr)) {
        int cnt = cJSON_GetArraySize(members_arr);
        if (cnt > MAX_PLAYERS) cnt = MAX_PLAYERS;
        ctx->member_count = cnt;
        for (int i = 0; i < cnt; i++) {
            cJSON *member = cJSON_GetArrayItem(members_arr, i);
            if (member && cJSON_IsString(member)) {
                strncpy(ctx->members[i], member->valuestring, 63);
            }
        }
    } else {
        ctx->member_count = 0;
    }
    
    cJSON *module_text = cJSON_GetObjectItem(root, "module_text");
    if (module_text && cJSON_IsString(module_text)) {
        strncpy(ctx->module_text, module_text->valuestring, sizeof(ctx->module_text)-1);
    } else {
        strcpy(ctx->module_text, "标准COC模组，未知神秘事件调查。");
    }
    cJSON *players = cJSON_GetObjectItem(root, "players");
    if (players && cJSON_IsArray(players)) {
        int cnt = cJSON_GetArraySize(players);
        if (cnt > MAX_PLAYERS) cnt = MAX_PLAYERS;
        ctx->player_count = cnt;
        for (int i = 0; i < cnt; i++) {
            cJSON *p = cJSON_GetArrayItem(players, i);
            PlayerState *ps = &ctx->players[i];
            cJSON *player_id = cJSON_GetObjectItem(p, "player_id");
            if (player_id && cJSON_IsString(player_id)) strncpy(ps->player_id, player_id->valuestring, 63);
            cJSON *char_json = cJSON_GetObjectItem(p, "character_json");
            if (char_json && cJSON_IsString(char_json)) strncpy(ps->character_json, char_json->valuestring, 4095);
            cJSON *hp = cJSON_GetObjectItem(p, "hp");
            if (hp && cJSON_IsNumber(hp)) ps->hp = hp->valueint;
            cJSON *max_hp = cJSON_GetObjectItem(p, "max_hp");
            if (max_hp && cJSON_IsNumber(max_hp)) ps->max_hp = max_hp->valueint;
            cJSON *san = cJSON_GetObjectItem(p, "san");
            if (san && cJSON_IsNumber(san)) ps->san = san->valueint;
            cJSON *max_san = cJSON_GetObjectItem(p, "max_san");
            if (max_san && cJSON_IsNumber(max_san)) ps->max_san = max_san->valueint;
            cJSON *temp_buff = cJSON_GetObjectItem(p, "temp_buff");
            if (temp_buff && cJSON_IsString(temp_buff)) strncpy(ps->temp_buff, temp_buff->valuestring, 255);
            cJSON *temp_debuff = cJSON_GetObjectItem(p, "temp_debuff");
            if (temp_debuff && cJSON_IsString(temp_debuff)) strncpy(ps->temp_debuff, temp_debuff->valuestring, 255);
        }
    }
    cJSON *history_count = cJSON_GetObjectItem(root, "history_count");
    if (history_count && cJSON_IsNumber(history_count)) ctx->history_count = history_count->valueint;
    cJSON *history_start = cJSON_GetObjectItem(root, "history_start");
    if (history_start && cJSON_IsNumber(history_start)) ctx->history_start = history_start->valueint;
    cJSON *chat_arr = cJSON_GetObjectItem(root, "chat_history");
    if (chat_arr && cJSON_IsArray(chat_arr)) {
        int arr_size = cJSON_GetArraySize(chat_arr);
        for (int i = 0; i < arr_size && i < MAX_HISTORY; i++) {
            cJSON *msg = cJSON_GetArrayItem(chat_arr, i);
            if (msg && cJSON_IsString(msg)) {
                strncpy(ctx->chat_history[i], msg->valuestring, 2047);
            }
        }
    }
    cJSON_Delete(root);
    return ctx;
}

// 从数据库加载房间上下文
static RoomContext* load_from_db(const char* room_id) {
    EnterCriticalSection(&db_lock);
    sqlite3_stmt *stmt;
    const char *sql = "SELECT state_json FROM room_state WHERE room_id = ?";
    RoomContext *ctx = NULL;
    if (sqlite3_prepare_v2(g_db, sql, -1, &stmt, NULL) == SQLITE_OK) {
        sqlite3_bind_text(stmt, 1, room_id, -1, SQLITE_STATIC);
        if (sqlite3_step(stmt) == SQLITE_ROW) {
            const char *json_str = (const char*)sqlite3_column_text(stmt, 0);
            ctx = deserialize_context(json_str, room_id);
        }
        sqlite3_finalize(stmt);
    }
    LeaveCriticalSection(&db_lock);
    if (!ctx) {
        ctx = calloc(1, sizeof(RoomContext));
        strncpy(ctx->room_id, room_id, 63);
        strcpy(ctx->module_text, "标准COC模组，未知神秘事件调查。");
        ctx->room_state = 0;
        ctx->member_count = 0;
    }
    return ctx;
}

// 保存房间上下文到数据库
static void save_to_db(RoomContext* ctx) {
    if (!ctx) return;
    char *json_str = serialize_context(ctx);
    if (!json_str) return;
    EnterCriticalSection(&db_lock);
    const char *sql = "REPLACE INTO room_state (room_id, state_json, updated_at) VALUES (?, ?, ?)";
    sqlite3_stmt *stmt;
    if (sqlite3_prepare_v2(g_db, sql, -1, &stmt, NULL) == SQLITE_OK) {
        sqlite3_bind_text(stmt, 1, ctx->room_id, -1, SQLITE_STATIC);
        sqlite3_bind_text(stmt, 2, json_str, -1, SQLITE_STATIC);
        sqlite3_bind_int64(stmt, 3, time(NULL));
        sqlite3_step(stmt);
        sqlite3_finalize(stmt);
    }
    LeaveCriticalSection(&db_lock);
    free(json_str);
}

// 保存模组背景（单独的表）
static void save_module_text(RoomContext* ctx) {
    if (!ctx) return;
    EnterCriticalSection(&db_lock);
    const char *sql = "REPLACE INTO rooms (room_id, module_text, last_updated) VALUES (?, ?, ?)";
    sqlite3_stmt *stmt;
    if (sqlite3_prepare_v2(g_db, sql, -1, &stmt, NULL) == SQLITE_OK) {
        sqlite3_bind_text(stmt, 1, ctx->room_id, -1, SQLITE_STATIC);
        sqlite3_bind_text(stmt, 2, ctx->module_text, -1, SQLITE_STATIC);
        sqlite3_bind_int64(stmt, 3, time(NULL));
        sqlite3_step(stmt);
        sqlite3_finalize(stmt);
    }
    LeaveCriticalSection(&db_lock);
}

// ---------- 公共接口 ----------
RoomContext* get_room_context(const char* room_id) {
    return load_from_db(room_id);
}

void save_room_context(RoomContext* ctx) {
    if (!ctx) return;
    save_to_db(ctx);
    save_module_text(ctx);
}

void add_chat_to_history(RoomContext* ctx, const char* sender, const char* content) {
    if (!ctx || !sender || !content) return;
    char line[2048];
    snprintf(line, sizeof(line), "%s: %s", sender, content);
    int idx = (ctx->history_start + ctx->history_count) % MAX_HISTORY;
    strncpy(ctx->chat_history[idx], line, 2047);
    if (ctx->history_count < MAX_HISTORY) ctx->history_count++;
    else ctx->history_start = (ctx->history_start + 1) % MAX_HISTORY;
    save_room_context(ctx);
}

PlayerState* find_player(RoomContext* ctx, const char* player_id) {
    if (!ctx || !player_id) return NULL;
    for (int i = 0; i < ctx->player_count; i++) {
        if (strcmp(ctx->players[i].player_id, player_id) == 0)
            return &ctx->players[i];
    }
    return NULL;
}

void update_player_from_json(RoomContext* ctx, const char* player_id, const char* json) {
    if (!ctx || !player_id || !json) return;
    PlayerState *p = find_player(ctx, player_id);
    if (!p && ctx->player_count < MAX_PLAYERS) {
        p = &ctx->players[ctx->player_count++];
        strncpy(p->player_id, player_id, 63);
        p->max_hp = 10; p->hp = 10;
        p->max_san = 50; p->san = 50;
        strcpy(p->temp_buff, ""); strcpy(p->temp_debuff, "");
    }
    if (p) {
        strncpy(p->character_json, json, 4095);
        save_room_context(ctx);
    }
}

void free_room_context(RoomContext* ctx) {
    if (ctx) free(ctx);
}

// ---------- 房间管理辅助函数（供 simple_backend.c 使用）----------
void db_save_room(const char *room_id, const char *room_name, const char *creator,
                  int max_players, int current_players, int status,
                  const char *script_name, const char *notice, int created_at) {
    EnterCriticalSection(&db_lock);
    const char *sql = "REPLACE INTO rooms (room_id, room_name, creator, max_players, current_players, status, script_name, notice, created_at, password) VALUES (?,?,?,?,?,?,?,?,?,?)";
    sqlite3_stmt *stmt;
    if (sqlite3_prepare_v2(g_db, sql, -1, &stmt, NULL) == SQLITE_OK) {
        sqlite3_bind_text(stmt, 1, room_id, -1, SQLITE_STATIC);
        sqlite3_bind_text(stmt, 2, room_name, -1, SQLITE_STATIC);
        sqlite3_bind_text(stmt, 3, creator, -1, SQLITE_STATIC);
        sqlite3_bind_int(stmt, 4, max_players);
        sqlite3_bind_int(stmt, 5, current_players);
        sqlite3_bind_int(stmt, 6, status);
        sqlite3_bind_text(stmt, 7, script_name, -1, SQLITE_STATIC);
        sqlite3_bind_text(stmt, 8, notice, -1, SQLITE_STATIC);
        sqlite3_bind_int(stmt, 9, created_at);
        sqlite3_bind_text(stmt, 10, "", -1, SQLITE_STATIC);  // password not stored here, see simple_backend.c
        sqlite3_step(stmt);
        sqlite3_finalize(stmt);
    }
    LeaveCriticalSection(&db_lock);
}

int db_get_room_count(void) {
    int count = 0;
    EnterCriticalSection(&db_lock);
    sqlite3_stmt *stmt;
    if (sqlite3_prepare_v2(g_db, "SELECT COUNT(*) FROM rooms", -1, &stmt, NULL) == SQLITE_OK) {
        if (sqlite3_step(stmt) == SQLITE_ROW) {
            count = sqlite3_column_int(stmt, 0);
        }
        sqlite3_finalize(stmt);
    }
    LeaveCriticalSection(&db_lock);
    return count;
}

int db_load_all_rooms(void (*callback)(const char *room_id, const char *room_name,
                                       const char *creator, int max_players, int current_players,
                                       int status, const char *script_name, const char *notice,
                                       int created_at)) {
    int loaded = 0;
    EnterCriticalSection(&db_lock);
    sqlite3_stmt *stmt;
    const char *sql = "SELECT room_id, room_name, creator, max_players, current_players, status, script_name, notice, created_at, password FROM rooms";
    if (sqlite3_prepare_v2(g_db, sql, -1, &stmt, NULL) == SQLITE_OK) {
        while (sqlite3_step(stmt) == SQLITE_ROW) {
            callback((const char*)sqlite3_column_text(stmt, 0),
                     (const char*)sqlite3_column_text(stmt, 1),
                     (const char*)sqlite3_column_text(stmt, 2),
                     sqlite3_column_int(stmt, 3),
                     sqlite3_column_int(stmt, 4),
                     sqlite3_column_int(stmt, 5),
                     (const char*)sqlite3_column_text(stmt, 6),
                     (const char*)sqlite3_column_text(stmt, 7),
                     sqlite3_column_int(stmt, 8));
            loaded++;
        }
        sqlite3_finalize(stmt);
    }
    LeaveCriticalSection(&db_lock);
    return loaded;
}

int is_member(RoomContext* ctx, const char* username) {
    if (!ctx || !username) return 0;
    for (int i = 0; i < ctx->member_count; i++) {
        if (strcmp(ctx->members[i], username) == 0) return 1;
    }
    return 0;
}

void add_member(RoomContext* ctx, const char* username) {
    if (!ctx || !username) return;
    if (is_member(ctx, username)) return;
    if (ctx->member_count >= MAX_PLAYERS) return;
    strncpy(ctx->members[ctx->member_count], username, 63);
    ctx->member_count++;
    ctx->dirty = 1;
    save_room_context(ctx);
    broadcast_room_state(ctx);
}

void remove_member(RoomContext* ctx, const char* username) {
    if (!ctx || !username) return;
    for (int i = 0; i < ctx->member_count; i++) {
        if (strcmp(ctx->members[i], username) == 0) {
            memmove(&ctx->members[i], &ctx->members[i+1], (ctx->member_count - i - 1) * sizeof(ctx->members[0]));
            ctx->member_count--;
            ctx->dirty = 1;
            save_room_context(ctx);
            broadcast_room_state(ctx);
            break;
        }
    }
}

void set_room_state(RoomContext* ctx, int new_state) {
    if (!ctx) return;
    if (ctx->room_state != new_state) {
        ctx->room_state = new_state;
        save_room_context(ctx);
        broadcast_room_state(ctx);   // 这个函数在 simple_backend.c 中实现，已在 room_context.h 中声明
    }
}

// ===================== Phase D: 场景状态辅助函数 =====================

void scene_init(SceneState *s) {
    if (!s) return;
    memset(s, 0, sizeof(SceneState));
}

void scene_set_tag(SceneState *s, const char *tags) {
    if (!s || !tags) return;
    strncpy(s->tags, tags, sizeof(s->tags) - 1);
    s->tags[sizeof(s->tags) - 1] = '\0';
}

int scene_has_tag(const SceneState *s, const char *tag) {
    if (!s || !tag || !s->tags[0]) return 0;
    const char *found = strstr(s->tags, tag);
    if (!found) return 0;
    // 确认是完整标签匹配（边界检查）
    int ok_start = (found == s->tags || found[-1] == ',');
    int tag_len = (int)strlen(tag);
    int ok_end = (found[tag_len] == '\0' || found[tag_len] == ',');
    return ok_start && ok_end;
}

void scene_add_clue(SceneState *s, const char *clue_name, const char *desc) {
    if (!s || !clue_name) return;
    size_t cur = strlen(s->discovered_clues);
    size_t remain = sizeof(s->discovered_clues) - cur - 1;
    if (remain < 10) return;
    if (cur > 0 && cur < sizeof(s->discovered_clues) - 2) {
        s->discovered_clues[cur] = '\n'; cur++;
    }
    snprintf(s->discovered_clues + cur, remain, "[%s] %s",
             clue_name, desc ? desc : "");
}

void scene_set_location(SceneState *s, const char *location) {
    if (!s || !location) return;
    strncpy(s->location, location, sizeof(s->location) - 1);
    s->location[sizeof(s->location) - 1] = '\0';
}

void scene_set_plot_flag(SceneState *s, const char *key, const char *value) {
    if (!s || !key) return;
    cJSON *flags = cJSON_Parse(s->plot_flags);
    if (!flags) flags = cJSON_CreateObject();
    if (!flags) return;
    cJSON_DeleteItemFromObject(flags, key);
    if (value)
        cJSON_AddStringToObject(flags, key, value);
    else
        cJSON_AddNullToObject(flags, key);
    char *printed = cJSON_PrintUnformatted(flags);
    if (printed) {
        strncpy(s->plot_flags, printed, sizeof(s->plot_flags) - 1);
        s->plot_flags[sizeof(s->plot_flags) - 1] = '\0';
        free(printed);
    }
    cJSON_Delete(flags);
}

const char* scene_get_plot_flag(const SceneState *s, const char *key) {
    if (!s || !key) return NULL;
    cJSON *flags = cJSON_Parse(s->plot_flags);
    if (!flags) return NULL;
    cJSON *item = cJSON_GetObjectItem(flags, key);
    const char *result = NULL;
    if (item && cJSON_IsString(item)) {
        // 返回静态缓冲区（注意：非线程安全，够用了）
        static char buf[256];
        strncpy(buf, item->valuestring, sizeof(buf) - 1);
        buf[sizeof(buf) - 1] = '\0';
        result = buf;
    }
    cJSON_Delete(flags);
    return result;
}

// ===================== Phase D: 模组文本分块（简易 RAG） =====================

int module_chunk_split(const char *module_text, ModuleChunk *chunks, int max_chunks) {
    if (!module_text || !chunks || max_chunks <= 0) return 0;
    int count = 0;
    const char *p = module_text;
    const char *end = module_text + strlen(module_text);

    while (p < end && count < max_chunks) {
        // 跳过空白
        while (p < end && (*p == '\n' || *p == '\r' || *p == ' ')) p++;
        if (p >= end) break;

        // 找下一个分块标记
        const char *next = p;
        const char *markers[] = { "## ", "### ", "第", "场景", "【场景", "---", NULL };
        const char *found = NULL;
        const char *found_pos = NULL;
        for (int m = 0; markers[m]; m++) {
            const char *pos = strstr(next + 1, markers[m]);
            if (pos && (!found_pos || pos < found_pos)) {
                found = markers[m];
                found_pos = pos;
            }
        }

        const char *chunk_end;
        if (found_pos) {
            chunk_end = found_pos;
        } else {
            chunk_end = end;
        }

        // 复制分块文本
        size_t len = chunk_end - p;
        if (len >= sizeof(chunks[count].text)) len = sizeof(chunks[count].text) - 1;
        memcpy(chunks[count].text, p, len);
        chunks[count].text[len] = '\0';

        // 提取关键词
        chunks[count].keywords[0] = '\0';
        // 简单提取：取前几个有意义的词
        char kw_buf[512] = {0};
        int kw_pos = 0;
        for (const char *cp = p; cp < chunk_end && kw_pos < (int)sizeof(kw_buf) - 2; cp++) {
            if (*cp == '#' || *cp == '*' || *cp == '`') continue;
            kw_buf[kw_pos++] = *cp;
        }
        kw_buf[kw_pos] = '\0';
        // 取前 500 字符作为关键词索引
        strncpy(chunks[count].keywords, kw_buf,
                sizeof(chunks[count].keywords) - 1);

        count++;
        p = chunk_end;
    }
    return count;
}

int module_chunk_search(const ModuleChunk *chunks, int chunk_count,
                        const SceneState *scene, int *indices, int top_n) {
    if (!chunks || !indices || chunk_count <= 0 || top_n <= 0) return 0;

    // 简单评分: 每块一个分数
    int scores[MAX_MODULE_CHUNKS] = {0};

    for (int i = 0; i < chunk_count; i++) {
        int score = 0;
        // 地点匹配 → +3
        if (scene && scene->location[0] && strstr(chunks[i].keywords, scene->location))
            score += 3;
        // 标签匹配 → +2 per tag
        if (scene && scene->tags[0]) {
            char tags_copy[512];
            strncpy(tags_copy, scene->tags, sizeof(tags_copy) - 1);
            char *tok = strtok(tags_copy, ",");
            while (tok) {
                if (strstr(chunks[i].keywords, tok)) score += 2;
                tok = strtok(NULL, ",");
            }
        }
        // 线索匹配 → +1
        if (scene && scene->discovered_clues[0]) {
            char clues_copy[4096];
            strncpy(clues_copy, scene->discovered_clues, sizeof(clues_copy) - 1);
            char *line = strtok(clues_copy, "\n");
            while (line) {
                // 提取 [clue_name] 部分
                if (line[0] == '[') {
                    char *end = strchr(line, ']');
                    if (end) {
                        *end = '\0';
                        if (strstr(chunks[i].keywords, line + 1)) score += 1;
                        *end = ']';
                    }
                }
                line = strtok(NULL, "\n");
            }
        }
        scores[i] = score;
    }

    // 贪心选择 top_n（按分数降序）
    int selected = 0;
    int used[MAX_MODULE_CHUNKS] = {0};
    for (int round = 0; round < top_n && selected < top_n && selected < chunk_count; round++) {
        int best_idx = -1, best_score = -1;
        for (int i = 0; i < chunk_count; i++) {
            if (!used[i] && scores[i] > best_score) {
                best_score = scores[i];
                best_idx = i;
            }
        }
        if (best_idx < 0) break;
        used[best_idx] = 1;
        indices[selected++] = best_idx;
    }

    return selected;
}