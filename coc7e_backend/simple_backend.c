#include <stdio.h>
#include <stdlib.h>
#include <string.h>
#include <ctype.h>
#include <stdint.h>
#include <time.h>
#include <winsock2.h>
#include <ws2tcpip.h>
#include <windows.h>
#include "cJSON.h"
#include "ai_bridge.h"
#include "room_context.h"
#include "auth.h"
#include "utils.h"
#include "sqlite3.h"
#include "game_actions.h"
#include "config_loader.h"
#include "logger.h"

#pragma comment(lib, "ws2_32.lib")
#define close closesocket

#define SERVER_PORT 8080
#define BUFFER_SIZE 65536
#define MAX_CLIENTS 256
#define WORKER_THREAD_COUNT 4
#define QUEUE_SIZE 1024
#define MAX_ROOMS 256
#define MAX_BODY_SIZE 65536
#define PORTRAIT_MAX_SIZE 524288  // 512KB max portrait file size

typedef struct room_info_t {
    char room_id[64];
    char room_name[128];
    char creator[64];
    char password[64];
    int max_players;
    int current_players;
    int status;
    char script_name[128];
    char notice[512];
    int created_at;
        char members[16][64];
    int member_count;                 // 新增：实际成员数量
} room_info_t;

typedef struct room_clients_t {
    char room_id[64];
    int fds[MAX_CLIENTS];
    int count;
} room_clients_t;

typedef struct task_t {
    int client_fd;
    char *msg;
    char room_id[64];
    char sender[64];
} task_t;

static int client_fds[MAX_CLIENTS] = {0};
static time_t client_last_activity[MAX_CLIENTS] = {0};
static CRITICAL_SECTION client_fds_lock;

static task_t task_queue[QUEUE_SIZE];
static int queue_head = 0, queue_tail = 0;
static CRITICAL_SECTION queue_lock;
static HANDLE queue_semaphore;

static volatile int server_running = 1;
static HANDLE shutdown_event = NULL;

static room_info_t room_list[MAX_ROOMS];
static int room_count = 0;
static CRITICAL_SECTION room_list_lock;

static room_clients_t room_clients[MAX_ROOMS];
static int room_clients_count = 0;
static CRITICAL_SECTION room_clients_lock;

extern sqlite3 *g_db;

static int websocket_handshake(int client, char *buffer);
static void ws_send(int sock, const char *message);
static void ws_broadcast(const char *message);
static void ws_room_broadcast(const char *room_id, const char *message);
static char *websocket_decode(const unsigned char *frame, int frame_len);
static void apply_damage_or_san_loss(RoomContext *ctx, const char *player_id, char *message, size_t msg_size);

// Phase C: GameState ↔ RoomContext 桥接
static void gs_load_player(GameState *gs, RoomContext *ctx, const char *name) {
    game_state_init(gs, name);
    if (!ctx || !name) return;
    PlayerState *ps = find_player(ctx, name);
    if (ps) {
        gs->hp = ps->hp; gs->max_hp = ps->max_hp;
        gs->san = ps->san; gs->max_san = ps->max_san;
        strncpy(gs->buff, ps->temp_buff, sizeof(gs->buff) - 1);
        strncpy(gs->debuff, ps->temp_debuff, sizeof(gs->debuff) - 1);
        strncpy(gs->skills_json, ps->character_json, sizeof(gs->skills_json) - 1);
        // Phase 11C: 同步理智状态
        gs->insanity_state = ps->insanity_state;
        gs->san_loss_this_scene = ps->san_loss_this_scene;
        strncpy(gs->madness_desc, ps->temp_debuff, sizeof(gs->madness_desc) - 1);
    }
    // Phase D: 同步场景状态
    strncpy(gs->scene_tags, ctx->scene.tags, sizeof(gs->scene_tags) - 1);
    strncpy(gs->clues, ctx->scene.discovered_clues, sizeof(gs->clues) - 1);
    strncpy(gs->location, ctx->scene.location, sizeof(gs->location) - 1);
}
static void gs_save_player(const GameState *gs, RoomContext *ctx) {
    if (!gs || !ctx) return;
    PlayerState *ps = find_player(ctx, gs->player_name);
    if (!ps && ctx->player_count < MAX_PLAYERS) {
        ps = &ctx->players[ctx->player_count++];
        strncpy(ps->player_id, gs->player_name, 63);
        ps->max_hp = gs->max_hp; ps->max_san = gs->max_san;
    }
    if (ps) {
        ps->hp = gs->hp; ps->san = gs->san;
        strncpy(ps->temp_buff, gs->buff, sizeof(ps->temp_buff) - 1);
        strncpy(ps->temp_debuff, gs->debuff, sizeof(ps->temp_debuff) - 1);
        // Phase 11C: 同步理智状态
        ps->insanity_state = gs->insanity_state;
        ps->san_loss_this_scene = gs->san_loss_this_scene;
    }
    // Phase D: 同步场景状态回 RoomContext
    scene_set_tag(&ctx->scene, gs->scene_tags);
    scene_set_location(&ctx->scene, gs->location);
    strncpy(ctx->scene.discovered_clues, gs->clues, sizeof(ctx->scene.discovered_clues) - 1);
}
static DWORD WINAPI heartbeat_worker(LPVOID arg);
static DWORD WINAPI worker_thread(LPVOID arg);
static void add_task(task_t *task);
static void send_http_response(int fd, const char *status, const char *body);
static void handle_module_upload(int fd, const char *http_path, char *body);
static void broadcast_temp_status(const char *player_id, const char *temp_buff, const char *temp_debuff);
static void broadcast_full_status(PlayerState *ps);
static void save_room_to_db(room_info_t *room);
static void load_rooms_from_db(void);
static void handle_create_room(int fd, char *body);
static void handle_room_list(int fd);
static void handle_join_room(int fd, char *body);
static void handle_delete_room(int fd, char *body);
static void handle_module_analyze(int fd, char *body);
static void add_client_to_room(int fd, const char *room_id);
static void remove_client_from_all_rooms(int fd);
void sync_room_members_to_context(RoomContext *ctx);

static void handle_create_room(int fd, char *body) {
    cJSON *json = cJSON_Parse(body);
    if (!json) { send_http_response(fd, "400", "{\"error\":\"invalid json\"}"); return; }
    cJSON *name = cJSON_GetObjectItem(json, "roomName");
    cJSON *creator = cJSON_GetObjectItem(json, "creator");
    cJSON *max_players = cJSON_GetObjectItem(json, "maxPlayers");
    cJSON *password = cJSON_GetObjectItem(json, "password");
    if (!name || !creator || !max_players) {
        send_http_response(fd, "400", "{\"error\":\"missing fields\"}");
        cJSON_Delete(json);
        return;
    }
    room_info_t room;
    memset(&room, 0, sizeof(room));
    snprintf(room.room_id, sizeof(room.room_id), "%lld", (long long)time(NULL));
    strncpy(room.room_name, name->valuestring, 127);
    strncpy(room.creator, creator->valuestring, 63);
    if (password && cJSON_IsString(password) && strlen(password->valuestring) > 0) {
        strncpy(room.password, password->valuestring, 63);
    } else {
        room.password[0] = '\0';
    }
    room.max_players = max_players->valueint;
    room.current_players = 1;
    room.status = 0;
    strcpy(room.script_name, "无剧本自由游玩");
    strcpy(room.notice, "欢迎来到跑团房间，请遵守跑团规则~");
    room.created_at = (int)time(NULL);
    room.member_count = 1;
strncpy(room.members[0], creator->valuestring, 63);
    EnterCriticalSection(&room_list_lock);
    if (room_count < MAX_ROOMS) {
        room_list[room_count++] = room;
    } else {
        LeaveCriticalSection(&room_list_lock);
        send_http_response(fd, "500", "{\"error\":\"room limit reached\"}");
        cJSON_Delete(json);
        return;
    }
    save_room_to_db(&room_list[room_count - 1]);  // 持久化到 SQLite（含密码）
    // 将房间成员同步到 RoomContext（方案三主动维护）
    RoomContext *ctx = get_room_context(room.room_id);
    if (ctx) {
        // 确保 ctx 成员列表为空（避免残留）
        ctx->member_count = 0;
        add_member(ctx, room.creator);   // 添加房主
        save_room_context(ctx);
    }
    LeaveCriticalSection(&room_list_lock);
    char resp[128];
    snprintf(resp, sizeof(resp), "{\"success\":true,\"room_id\":\"%s\"}", room.room_id);
    send_http_response(fd, "200", resp);
    cJSON_Delete(json);
}

static void handle_room_list(int fd) {
    log_debug("handle_room_list called, room_count=%d", room_count);
    cJSON *root = cJSON_CreateArray();
    EnterCriticalSection(&room_list_lock);
    for (int i = 0; i < room_count; i++) {
        room_info_t *r = &room_list[i];
        cJSON *item = cJSON_CreateObject();
        cJSON_AddStringToObject(item, "roomId", r->room_id);
        cJSON_AddStringToObject(item, "roomName", r->room_name);
        cJSON_AddStringToObject(item, "creator", r->creator);
        cJSON_AddNumberToObject(item, "maxPlayers", r->max_players);
        cJSON_AddNumberToObject(item, "currentPlayers", r->current_players);
        cJSON_AddNumberToObject(item, "status", r->status);
        cJSON_AddStringToObject(item, "scriptName", r->script_name);
        cJSON_AddStringToObject(item, "notice", r->notice);
        cJSON_AddNumberToObject(item, "hasPassword", strlen(r->password) > 0 ? 1 : 0);
        // 添加成员列表
        cJSON *members_array = cJSON_CreateArray();
        for (int k = 0; k < r->member_count; k++) {
            cJSON_AddItemToArray(members_array, cJSON_CreateString(r->members[k]));
        }
        cJSON_AddItemToObject(item, "members", members_array);
        cJSON_AddItemToArray(root, item);
    }
    LeaveCriticalSection(&room_list_lock);
    char *json_str = cJSON_PrintUnformatted(root);
    cJSON_Delete(root);
    int body_len = strlen("{\"rooms\":}") + strlen(json_str);
    char *body = malloc(body_len + 1);
    snprintf(body, body_len + 1, "{\"rooms\":%s}", json_str);
    free(json_str);
    send_http_response(fd, "200", body);
    free(body);
}

static void handle_join_room(int fd, char *body) {
    cJSON *json = cJSON_Parse(body);
    if (!json) { send_http_response(fd, "400", "{\"error\":\"invalid json\"}"); return; }
    cJSON *room_id = cJSON_GetObjectItem(json, "roomId");
    cJSON *username = cJSON_GetObjectItem(json, "username");
    cJSON *password = cJSON_GetObjectItem(json, "password");
    if (!room_id || !username) {
        send_http_response(fd, "400", "{\"error\":\"missing roomId or username\"}");
        cJSON_Delete(json);
        return;
    }
    int found = 0;
    EnterCriticalSection(&room_list_lock);
    for (int i = 0; i < room_count; i++) {
        if (strcmp(room_list[i].room_id, room_id->valuestring) == 0) {
            found = 1;
            int is_creator = (strcmp(room_list[i].creator, username->valuestring) == 0);
            // 密码验证：非房主需要提供正确密码
            if (!is_creator && strlen(room_list[i].password) > 0) {
                if (!password || !cJSON_IsString(password) || strcmp(password->valuestring, room_list[i].password) != 0) {
                    LeaveCriticalSection(&room_list_lock);
                    send_http_response(fd, "403", "{\"error\":\"invalid password\"}");
                    cJSON_Delete(json);
                    return;
                }
            }
            int already = 0;
            for (int j = 0; j < room_list[i].member_count; j++) {
                if (strcmp(room_list[i].members[j], username->valuestring) == 0) {
                    already = 1;
                    break;
                }
            }
            if (already) {
                send_http_response(fd, "200", "{\"success\":true,\"already\":true}");
            } else if (room_list[i].current_players < room_list[i].max_players) {
                strncpy(room_list[i].members[room_list[i].member_count], username->valuestring, 63);
                room_list[i].member_count++;
                room_list[i].current_players++;
                save_room_to_db(&room_list[i]);
                RoomContext *ctx = get_room_context(room_id->valuestring);
                if (ctx) {
                    add_member(ctx, username->valuestring);
                }
                send_http_response(fd, "200", "{\"success\":true}");
            } else {
                send_http_response(fd, "400", "{\"error\":\"room full\"}");
            }
            break;
        }
    }
    LeaveCriticalSection(&room_list_lock);
    if (!found) send_http_response(fd, "404", "{\"error\":\"room not found\"}");
    cJSON_Delete(json);
}

static void handle_delete_room(int fd, char *body) {
    cJSON *json = cJSON_Parse(body);
    if (!json) { send_http_response(fd, "400", "{\"error\":\"invalid json\"}"); return; }
    cJSON *room_id = cJSON_GetObjectItem(json, "roomId");
    cJSON *username = cJSON_GetObjectItem(json, "username");
    if (!room_id || !username) {
        send_http_response(fd, "400", "{\"error\":\"missing roomId or username\"}");
        cJSON_Delete(json);
        return;
    }
    int found = 0;
    EnterCriticalSection(&room_list_lock);
    for (int i = 0; i < room_count; i++) {
        if (strcmp(room_list[i].room_id, room_id->valuestring) == 0) {
            found = 1;
            if (strcmp(room_list[i].creator, username->valuestring) != 0) {
                LeaveCriticalSection(&room_list_lock);
                send_http_response(fd, "403", "{\"error\":\"only room creator can delete\"}");
                cJSON_Delete(json);
                return;
            }
            // 从 SQLite 删除（rooms + room_state）
            sqlite3_stmt *stmt;
            const char *sql1 = "DELETE FROM rooms WHERE room_id = ?";
            if (sqlite3_prepare_v2(g_db, sql1, -1, &stmt, NULL) == SQLITE_OK) {
                sqlite3_bind_text(stmt, 1, room_list[i].room_id, -1, SQLITE_STATIC);
                sqlite3_step(stmt);
                sqlite3_finalize(stmt);
            }
            const char *sql2 = "DELETE FROM room_state WHERE room_id = ?";
            if (sqlite3_prepare_v2(g_db, sql2, -1, &stmt, NULL) == SQLITE_OK) {
                sqlite3_bind_text(stmt, 1, room_list[i].room_id, -1, SQLITE_STATIC);
                sqlite3_step(stmt);
                sqlite3_finalize(stmt);
            }
            // 从 room_list 数组中移除（用最后一个替换）
            if (i < room_count - 1) {
                room_list[i] = room_list[room_count - 1];
            }
            room_count--;
            LeaveCriticalSection(&room_list_lock);
            send_http_response(fd, "200", "{\"success\":true}");
            cJSON_Delete(json);
            return;
        }
    }
    LeaveCriticalSection(&room_list_lock);
    if (!found) send_http_response(fd, "404", "{\"error\":\"room not found\"}");
    cJSON_Delete(json);
}

// ---------------------------- 认证处理 ----------------------------
static void handle_auth_register(int fd, char *body) {
    cJSON *json = cJSON_Parse(body);
    if (!json) { send_http_response(fd, "400", "{\"error\":\"invalid json\"}"); return; }
    cJSON *username = cJSON_GetObjectItem(json, "username");
    cJSON *password = cJSON_GetObjectItem(json, "password");
    if (!username || !password || !cJSON_IsString(username) || !cJSON_IsString(password)) {
        send_http_response(fd, "400", "{\"error\":\"missing username or password\"}");
        cJSON_Delete(json);
        return;
    }
    char error[256];
    if (auth_register(username->valuestring, password->valuestring, error, sizeof(error)) == 0) {
        send_http_response(fd, "200", "{\"success\":true}");
    } else {
        char resp[512];
        snprintf(resp, sizeof(resp), "{\"error\":\"%s\"}", error);
        send_http_response(fd, "400", resp);
    }
    cJSON_Delete(json);
}

static void handle_auth_login(int fd, char *body) {
    cJSON *json = cJSON_Parse(body);
    if (!json) { send_http_response(fd, "400", "{\"error\":\"invalid json\"}"); return; }
    cJSON *username = cJSON_GetObjectItem(json, "username");
    cJSON *password = cJSON_GetObjectItem(json, "password");
    if (!username || !password || !cJSON_IsString(username) || !cJSON_IsString(password)) {
        send_http_response(fd, "400", "{\"error\":\"missing username or password\"}");
        cJSON_Delete(json);
        return;
    }

    // Extract client IP for rate limiting
    char client_ip[64] = "unknown";
    struct sockaddr_in addr;
    int addr_len = sizeof(addr);
    if (getpeername(fd, (struct sockaddr*)&addr, &addr_len) == 0) {
        snprintf(client_ip, sizeof(client_ip), "%s", inet_ntoa(addr.sin_addr));
    }

    // Rate limit check
    char limit_error[256];
    if (auth_check_rate_limit(client_ip, limit_error, sizeof(limit_error)) != 0) {
        char resp[512];
        snprintf(resp, sizeof(resp), "{\"error\":\"%s\"}", limit_error);
        send_http_response(fd, "429", resp);
        cJSON_Delete(json);
        return;
    }

    char token[65];
    char error[256];
    int login_ok = auth_login(username->valuestring, password->valuestring, token, sizeof(token), error, sizeof(error));
    auth_record_login_result(client_ip, login_ok == 0);

    if (login_ok == 0) {
        char resp[256];
        snprintf(resp, sizeof(resp), "{\"success\":true,\"token\":\"%s\",\"username\":\"%s\"}", token, username->valuestring);
        send_http_response(fd, "200", resp);
    } else {
        char resp[512];
        snprintf(resp, sizeof(resp), "{\"error\":\"%s\"}", error);
        send_http_response(fd, "401", resp);
    }
    cJSON_Delete(json);
}

static void handle_auth_change_password(int fd, char *body) {
    cJSON *json = cJSON_Parse(body);
    if (!json) { send_http_response(fd, "400", "{\"error\":\"invalid json\"}"); return; }
    cJSON *token = cJSON_GetObjectItem(json, "token");
    cJSON *new_pwd = cJSON_GetObjectItem(json, "newPassword");
    if (!token || !new_pwd || !cJSON_IsString(token) || !cJSON_IsString(new_pwd)) {
        send_http_response(fd, "400", "{\"error\":\"missing token or newPassword\"}");
        cJSON_Delete(json);
        return;
    }
    char error[256];
    if (auth_change_password_by_token(token->valuestring, new_pwd->valuestring, error, sizeof(error)) == 0) {
        send_http_response(fd, "200", "{\"success\":true}");
    } else {
        char resp[512];
        snprintf(resp, sizeof(resp), "{\"error\":\"%s\"}", error);
        send_http_response(fd, "400", resp);
    }
    cJSON_Delete(json);
}

static void handle_auth_verify(int fd, char *body) {
    cJSON *json = cJSON_Parse(body);
    if (!json) { send_http_response(fd, "400", "{\"error\":\"invalid json\"}"); return; }
    cJSON *token = cJSON_GetObjectItem(json, "token");
    if (!token || !cJSON_IsString(token)) {
        send_http_response(fd, "400", "{\"error\":\"missing token\"}");
        cJSON_Delete(json);
        return;
    }
    char username[64];
    if (auth_verify(token->valuestring, username, sizeof(username)) == 0) {
        char resp[256];
        snprintf(resp, sizeof(resp), "{\"success\":true,\"username\":\"%s\"}", username);
        send_http_response(fd, "200", resp);
    } else {
        send_http_response(fd, "401", "{\"error\":\"invalid token\"}");
    }
    cJSON_Delete(json);
}

// ---------------------------- 工作线程 ----------------------------
DWORD WINAPI worker_thread(LPVOID arg) {
    (void)arg;
    HANDLE waits[2] = { queue_semaphore, shutdown_event };
    while (server_running) {
        DWORD result = WaitForMultipleObjects(2, waits, FALSE, INFINITE);
        if (result == WAIT_OBJECT_0 + 1 || result == WAIT_FAILED) {
            break;  // shutdown event signaled or error
        }

        task_t task;
        EnterCriticalSection(&queue_lock);
        if (queue_head != queue_tail) {
            task = task_queue[queue_head];
            queue_head = (queue_head + 1) % QUEUE_SIZE;
        } else {
            LeaveCriticalSection(&queue_lock);
            continue;
        }
        LeaveCriticalSection(&queue_lock);

        // 1. 获取房间上下文
        RoomContext *ctx = get_room_context(task.room_id);
        if (ctx) {
            char formatted[2048];
            snprintf(formatted, sizeof(formatted), "%s: %s", "player", task.msg);
            add_chat_to_history(ctx, "player", formatted);
        }

        add_client_to_room(task.client_fd, task.room_id);

        log_debug("[Worker] 玩家消息: %s", task.msg);

        // 统一解析消息 JSON
        cJSON *root = cJSON_Parse(task.msg);
        if (!root) {
            free(task.msg);
            continue;
        }

        // 检查消息类型
        cJSON *type_obj = cJSON_GetObjectItem(root, "type");
        if (type_obj && cJSON_IsString(type_obj) && strcmp(type_obj->valuestring, "check_result") == 0) {
            // 处理检定结果消息（后端验证骰子结果）
            cJSON *cmd_obj = cJSON_GetObjectItem(root, "command");
            cJSON *roll_obj = cJSON_GetObjectItem(root, "roll");
            cJSON *skill_obj = cJSON_GetObjectItem(root, "skillValue");

            if (cmd_obj && roll_obj && ctx) {
                int roll = roll_obj->valueint;

                // 校验 roll 值在合法范围
                if (roll < 1 || roll > 100) {
                    log_warn("[SECURITY] Invalid roll %d from %s, rejected", roll, task.sender);
                    cJSON_Delete(root);
                    free(task.msg);
                    continue;
                }

                // 从后端角色卡查找真实技能值（不信任前端传来的 skillValue）
                int server_skill_value = 0;
                PlayerState *ps = find_player(ctx, task.sender);
                if (ps && strlen(ps->character_json) > 0) {
                    cJSON *card = cJSON_Parse(ps->character_json);
                    if (card) {
                        // Try skills object first
                        cJSON *skills = cJSON_GetObjectItem(card, "skills");
                        if (skills && cJSON_IsObject(skills)) {
                            cJSON *sv = cJSON_GetObjectItem(skills, cmd_obj->valuestring);
                            if (sv && cJSON_IsNumber(sv)) server_skill_value = sv->valueint;
                        }
                        // Fallback: check base attributes (str, con, dex, etc.)
                        if (server_skill_value == 0) {
                            cJSON *attr = cJSON_GetObjectItem(card, cmd_obj->valuestring);
                            if (attr && cJSON_IsNumber(attr)) server_skill_value = attr->valueint;
                        }
                        cJSON_Delete(card);
                    }
                }

                // Fallback to client-provided value if server can't determine
                if (server_skill_value == 0 && skill_obj && cJSON_IsNumber(skill_obj)) {
                    server_skill_value = skill_obj->valueint;
                }

                // 大成功/大失败判定
                int server_success = (roll <= server_skill_value) ? 1 : 0;
                const char *extra = "";
                if (roll == 1) { server_success = 1; extra = "（大成功！）"; }
                else if (roll == 100) { server_success = 0; extra = "（大失败！）"; }

                // Check for client/server mismatch (log only, don't block)
                cJSON *client_success_obj = cJSON_GetObjectItem(root, "success");
                if (client_success_obj && client_success_obj->valueint != server_success) {
                    log_warn("[SECURITY] Check mismatch for %s: client claims %s, server says %s (roll=%d target=%d)",
                           task.sender,
                           client_success_obj->valueint ? "success" : "fail",
                           server_success ? "success" : "fail",
                           roll, server_skill_value);
                }

                // Phase 10: 使用 Stage 2 叙事函数
                char result_desc[512];
                snprintf(result_desc, sizeof(result_desc),
                    "【%s】检定 %d/%d → %s%s",
                    cmd_obj->valuestring, roll, server_skill_value,
                    server_success ? "成功" : "失败", extra);

                char ai_reply[4096] = {0};
                ai_narrate_results(task.room_id, "system", result_desc,
                                  ctx->module_text, ai_reply, sizeof(ai_reply));
                if (!ai_reply[0])
                    snprintf(ai_reply, sizeof(ai_reply), "KP：检定完成，剧情继续推进...");

                char formatted[8192];
                snprintf(formatted, sizeof(formatted), "KP: %s", ai_reply);
                add_chat_to_history(ctx, "kp", formatted);

                char *escaped = escape_json_string(ai_reply);
                char send_buf[8192];
                snprintf(send_buf, sizeof(send_buf),
                         "{\"sender\":\"kp\",\"nickname\":\"KP\",\"message\":\"%s\",\"avatar\":\"?\"}",
                         escaped ? escaped : ai_reply);
                ws_room_broadcast(task.room_id, send_buf);
                if (escaped) free(escaped);
            }
            cJSON_Delete(root);
            free(task.msg);
            continue;
        }

        // ========== 新增：房间订阅（客户端加入房间时发送） ==========
        if (type_obj && cJSON_IsString(type_obj) && strcmp(type_obj->valuestring, "subscribe") == 0) {
            cJSON *room_id_obj = cJSON_GetObjectItem(root, "roomId");
            if (room_id_obj && cJSON_IsString(room_id_obj)) {
                add_client_to_room(task.client_fd, room_id_obj->valuestring);
                // 发送当前房间状态给新加入的客户端
                RoomContext *sub_ctx = get_room_context(room_id_obj->valuestring);
                if (sub_ctx) {
                    broadcast_room_state(sub_ctx);
                    // 同步所有玩家状态给新客户端
                    for (int i = 0; i < sub_ctx->player_count; i++) {
                        broadcast_full_status(&sub_ctx->players[i]);
                    }
                }
                log_debug("客户端 fd=%d 订阅房间 %s", task.client_fd, room_id_obj->valuestring);
            }
            cJSON_Delete(root);
            free(task.msg);
            continue;
        }

        // ========== 新增：离开房间 ==========
        if (type_obj && cJSON_IsString(type_obj) && strcmp(type_obj->valuestring, "leave_room") == 0) {
            cJSON *username_obj = cJSON_GetObjectItem(root, "username");
            if (username_obj && cJSON_IsString(username_obj) && ctx) {
                remove_member(ctx, username_obj->valuestring);
                // 从 room_list 中同步移除
                EnterCriticalSection(&room_list_lock);
                for (int i = 0; i < room_count; i++) {
                    if (strcmp(room_list[i].room_id, task.room_id) == 0) {
                        for (int j = 0; j < room_list[i].member_count; j++) {
                            if (strcmp(room_list[i].members[j], username_obj->valuestring) == 0) {
                                memmove(&room_list[i].members[j], &room_list[i].members[j+1],
                                        (room_list[i].member_count - j - 1) * sizeof(room_list[i].members[0]));
                                room_list[i].member_count--;
                                room_list[i].current_players--;
                                save_room_to_db(&room_list[i]);
                                break;
                            }
                        }
                        break;
                    }
                }
                LeaveCriticalSection(&room_list_lock);
                remove_client_from_all_rooms(task.client_fd);
                log_info("玩家 %s 离开房间 %s", username_obj->valuestring, task.room_id);
            }
            cJSON_Delete(root);
            free(task.msg);
            continue;
        }

        // ========== 新增：踢出成员（仅房主） ==========
        if (type_obj && cJSON_IsString(type_obj) && strcmp(type_obj->valuestring, "kick_member") == 0) {
            cJSON *target_obj = cJSON_GetObjectItem(root, "target");
            cJSON *requester_obj = cJSON_GetObjectItem(root, "sender");
            if (target_obj && requester_obj && ctx) {
                int is_owner = 0;
                EnterCriticalSection(&room_list_lock);
                for (int i = 0; i < room_count; i++) {
                    if (strcmp(room_list[i].room_id, task.room_id) == 0) {
                        if (strcmp(room_list[i].creator, requester_obj->valuestring) == 0) is_owner = 1;
                        break;
                    }
                }
                LeaveCriticalSection(&room_list_lock);
                if (is_owner) {
                    remove_member(ctx, target_obj->valuestring);
                    EnterCriticalSection(&room_list_lock);
                    for (int i = 0; i < room_count; i++) {
                        if (strcmp(room_list[i].room_id, task.room_id) == 0) {
                            for (int j = 0; j < room_list[i].member_count; j++) {
                                if (strcmp(room_list[i].members[j], target_obj->valuestring) == 0) {
                                    memmove(&room_list[i].members[j], &room_list[i].members[j+1],
                                            (room_list[i].member_count - j - 1) * sizeof(room_list[i].members[0]));
                                    room_list[i].member_count--;
                                    room_list[i].current_players--;
                                    save_room_to_db(&room_list[i]);
                                    break;
                                }
                            }
                            break;
                        }
                    }
                    LeaveCriticalSection(&room_list_lock);
                    // 广播踢出通知
                    char kick_msg[512];
                    snprintf(kick_msg, sizeof(kick_msg),
                             "{\"sender\":\"kp\",\"nickname\":\"KP\",\"message\":\"🚫 %s 已被房主踢出房间\",\"avatar\":\"?\"}",
                             target_obj->valuestring);
                    ws_room_broadcast(task.room_id, kick_msg);
                    log_info("房主 %s 踢出 %s", requester_obj->valuestring, target_obj->valuestring);
                }
            }
            cJSON_Delete(root);
            free(task.msg);
            continue;
        }

        // ========== 新增：处理战斗状态修改请求 ==========
        if (type_obj && cJSON_IsString(type_obj) && strcmp(type_obj->valuestring, "battle_update") == 0) {
            cJSON *player_obj = cJSON_GetObjectItem(root, "player");
            cJSON *field_obj = cJSON_GetObjectItem(root, "field");
            cJSON *change_obj = cJSON_GetObjectItem(root, "change");
            if (player_obj && field_obj && change_obj && ctx) {
                PlayerState *ps = find_player(ctx, player_obj->valuestring);
                if (ps) {
                    if (strcmp(field_obj->valuestring, "hp") == 0) {
                        ps->hp += change_obj->valueint;
                        if (ps->hp < 0) ps->hp = 0;
                        if (ps->hp > ps->max_hp) ps->hp = ps->max_hp;
                    } else if (strcmp(field_obj->valuestring, "san") == 0) {
                        ps->san += change_obj->valueint;
                        if (ps->san < 0) ps->san = 0;
                        if (ps->san > ps->max_san) ps->san = ps->max_san;
                    }
                    save_room_context(ctx);
                    broadcast_full_status(ps);
                }
            }
            cJSON_Delete(root);
            free(task.msg);
            continue;
        }

        // ========== 新增：处理战斗状态初始化请求 ==========
        if (type_obj && cJSON_IsString(type_obj) && strcmp(type_obj->valuestring, "battle_init") == 0) {
            cJSON *player_obj = cJSON_GetObjectItem(root, "player");
            cJSON *char_obj = cJSON_GetObjectItem(root, "character");
            if (player_obj && ctx) {
                PlayerState *ps = find_player(ctx, player_obj->valuestring);
                if (!ps && ctx->player_count < MAX_PLAYERS) {
                    ps = &ctx->players[ctx->player_count++];
                    strncpy(ps->player_id, player_obj->valuestring, 63);
                    ps->max_hp = 10; ps->hp = 10;
                    ps->max_san = 50; ps->san = 50;
                    strcpy(ps->temp_buff, ""); strcpy(ps->temp_debuff, "");
                }
                if (ps && char_obj && char_obj->type == cJSON_Object) {
                    cJSON *con = cJSON_GetObjectItem(char_obj, "con");
                    cJSON *siz = cJSON_GetObjectItem(char_obj, "siz");
                    cJSON *pow = cJSON_GetObjectItem(char_obj, "pow");
                    if (con && siz) {
                        int con_val = con->valueint;
                        int siz_val = siz->valueint;
                        ps->max_hp = (con_val + siz_val + 9) / 10;
                        ps->hp = ps->max_hp;
                    }
                    if (pow) {
                        ps->max_san = pow->valueint;
                        ps->san = ps->max_san;
                    }
                    save_room_context(ctx);
                    broadcast_full_status(ps);
                }
            }
            cJSON_Delete(root);
            free(task.msg);
            continue;
        }

        // ========== 新增：处理 KP 批量理智修改 ==========
        if (type_obj && cJSON_IsString(type_obj) && strcmp(type_obj->valuestring, "kp_batch_san") == 0) {
            cJSON *change_obj = cJSON_GetObjectItem(root, "change");
            if (change_obj && ctx) {
                int change = change_obj->valueint;
                for (int i = 0; i < ctx->player_count; i++) {
                    PlayerState *ps = &ctx->players[i];
                    ps->san += change;
                    if (ps->san < 0) ps->san = 0;
                    if (ps->san > ps->max_san) ps->san = ps->max_san;
                    broadcast_full_status(ps);
                }
                save_room_context(ctx);
            }
            cJSON_Delete(root);
            free(task.msg);
            continue;
        }

        // ========== 新增：处理 KP 重置全员状态 ==========
        if (type_obj && cJSON_IsString(type_obj) && strcmp(type_obj->valuestring, "kp_reset_all") == 0) {
            if (ctx) {
                for (int i = 0; i < ctx->player_count; i++) {
                    PlayerState *ps = &ctx->players[i];
                    cJSON *char_json = cJSON_Parse(ps->character_json);
                    if (char_json) {
                        cJSON *con = cJSON_GetObjectItem(char_json, "con");
                        cJSON *siz = cJSON_GetObjectItem(char_json, "siz");
                        cJSON *pow = cJSON_GetObjectItem(char_json, "pow");
                        if (con && siz) {
                            int con_val = con->valueint;
                            int siz_val = siz->valueint;
                            ps->max_hp = (con_val + siz_val + 9) / 10;
                            ps->hp = ps->max_hp;
                        }
                        if (pow) {
                            ps->max_san = pow->valueint;
                            ps->san = ps->max_san;
                        }
                        cJSON_Delete(char_json);
                    }
                    strcpy(ps->temp_buff, "");
                    strcpy(ps->temp_debuff, "");
                    broadcast_full_status(ps);
                }
                save_room_context(ctx);
            }
            cJSON_Delete(root);
            free(task.msg);
            continue;
        }
                // ========== 处理更改房间状态（仅房主） ==========
        if (type_obj && cJSON_IsString(type_obj) && strcmp(type_obj->valuestring, "change_room_state") == 0) {
            cJSON *new_state = cJSON_GetObjectItem(root, "state");
            if (new_state && ctx) {
                // 权限检查：从 room_list 中获取创建者，比较是否是当前用户
                int is_owner = 0;
                char sender[64] = "player";
                cJSON *sender_obj = cJSON_GetObjectItem(root, "sender");
                if (sender_obj && cJSON_IsString(sender_obj)) {
                    strncpy(sender, sender_obj->valuestring, 63);
                }
                EnterCriticalSection(&room_list_lock);
                for (int i = 0; i < room_count; i++) {
                    if (strcmp(room_list[i].room_id, task.room_id) == 0) {
                        if (strcmp(room_list[i].creator, sender) == 0) is_owner = 1;
                        break;
                    }
                }
                LeaveCriticalSection(&room_list_lock);
                                                if (is_owner) {
                    int new_val = new_state->valueint;
                    if (new_val == 0 || new_val == 1) {
                        // 在改变状态前，确保 ctx 成员列表与 room_list 同步
                        sync_room_members_to_context(ctx);
                        set_room_state(ctx, new_val);
                    }
                }
            } // 添加这个右花括号，关闭 if (new_state && ctx)
            cJSON_Delete(root);
            free(task.msg);
            continue;
        }

                // ========== 处理战斗攻击请求 ==========
        if (type_obj && cJSON_IsString(type_obj) && strcmp(type_obj->valuestring, "battle_attack") == 0) {
            cJSON *attacker_obj = cJSON_GetObjectItem(root, "attacker");
            cJSON *target_obj = cJSON_GetObjectItem(root, "target");
            cJSON *damage_dice_obj = cJSON_GetObjectItem(root, "damageDice");
            if (attacker_obj && target_obj && damage_dice_obj && ctx) {
                PlayerState *attacker = find_player(ctx, attacker_obj->valuestring);
                PlayerState *target = find_player(ctx, target_obj->valuestring);
                if (attacker && target) {
                    // 解析伤害骰子
                    char dice_expr[32];
                    strncpy(dice_expr, damage_dice_obj->valuestring, 31);
                    int damage = 0;
                    char *d = strchr(dice_expr, 'd');
                    if (d) {
                        int dice = 1, sides = 0;
                        if (d > dice_expr) dice = atoi(dice_expr);
                        sides = atoi(d + 1);
                        if (sides >= 2 && dice >= 1 && dice <= 10) {
                            for (int i = 0; i < dice; i++) damage += (rand() % sides) + 1;
                        }
                        char *plus = strchr(dice_expr, '+');
                        if (plus) damage += atoi(plus + 1);
                    } else {
                        damage = atoi(dice_expr);
                    }
                    if (damage < 1) damage = 1;

                    // 获取防御方护甲（从角色卡装备列表中解析）
                    int armor = 0;
                    cJSON *target_char = cJSON_Parse(target->character_json);
                    if (target_char) {
                        cJSON *eq_list = cJSON_GetObjectItem(target_char, "equipmentList");
                        if (eq_list && cJSON_IsArray(eq_list)) {
                            int eq_cnt = cJSON_GetArraySize(eq_list);
                            for (int i = 0; i < eq_cnt; i++) {
                                cJSON *eq = cJSON_GetArrayItem(eq_list, i);
                                cJSON *armor_val = cJSON_GetObjectItem(eq, "armor");
                                if (armor_val && cJSON_IsNumber(armor_val)) {
                                    armor += armor_val->valueint;
                                }
                            }
                        }
                        cJSON_Delete(target_char);
                    }
                    int final_damage = damage - armor;
                    if (final_damage < 1) final_damage = 1;

                    // 扣除目标 HP
                    target->hp -= final_damage;
                    if (target->hp < 0) target->hp = 0;
                    save_room_context(ctx);
                    broadcast_full_status(target);  // 广播更新后的 HP

                    // 构造战斗结果并广播
                    char combat_msg[1024];
                    snprintf(combat_msg, sizeof(combat_msg),
                             "{\"sender\":\"kp\",\"nickname\":\"KP\",\"message\":\"⚔️ %s 攻击 %s，造成 %d 点伤害%s！%s 当前 HP：%d/%d\",\"avatar\":\"?\"}",
                             attacker_obj->valuestring, target_obj->valuestring, final_damage,
                             (armor > 0) ? " (护甲减免)" : "",
                             target_obj->valuestring, target->hp, target->max_hp);
                    ws_room_broadcast(task.room_id, combat_msg);
                }
            }
            cJSON_Delete(root);
            free(task.msg);
            continue;
        }

        // ===================== Phase 10: 双阶段 AI 管线 =====================

        // 提取发送者ID和消息文本
        char sender_id[64] = "player";
        cJSON *sender_obj = cJSON_GetObjectItem(root, "sender");
        if (sender_obj && cJSON_IsString(sender_obj))
            strncpy(sender_id, sender_obj->valuestring, sizeof(sender_id) - 1);

        char msg_text_buf[2048] = {0};
        cJSON *msg_text_obj = cJSON_GetObjectItem(root, "message");
        if (msg_text_obj && cJSON_IsString(msg_text_obj))
            strncpy(msg_text_buf, msg_text_obj->valuestring, sizeof(msg_text_buf) - 1);

        // 解析角色卡
        char *character_json = NULL;
        cJSON *character_obj = cJSON_GetObjectItem(root, "character");
        if (character_obj && character_obj->type == cJSON_Object)
            character_json = cJSON_PrintUnformatted(character_obj);

        // 广播用户消息
        if (msg_text_buf[0]) {
            cJSON *nick = cJSON_GetObjectItem(root, "nickname");
            cJSON *avatar = cJSON_GetObjectItem(root, "avatar");
            char user_buf[4096];
            snprintf(user_buf, sizeof(user_buf),
                "{\"sender\":\"%s\",\"nickname\":\"%s\",\"message\":\"%s\",\"avatar\":\"%s\"}",
                sender_id,
                nick && cJSON_IsString(nick) ? nick->valuestring : sender_id,
                msg_text_buf,
                avatar && cJSON_IsString(avatar) ? avatar->valuestring : "?");
            ws_room_broadcast(task.room_id, user_buf);
        }

        // ---------- 尝试结构化工具调用管线 ----------
        int used_new_pipeline = 0;
        if (ctx && msg_text_buf[0] && ai_is_available()) {
            // 构建历史
            char history_str[8192] = {0};
            int hstart = ctx->history_count > 10 ? ctx->history_count - 10 : 0;
            for (int i = hstart; i < ctx->history_count; i++) {
                int idx = (ctx->history_start + i) % MAX_HISTORY;
                strcat(history_str, ctx->chat_history[idx]);
                strcat(history_str, "\n");
            }

            // Phase 11A: 构建所有玩家上下文（让 AI 了解全队状态）
            PlayerState *ps = find_player(ctx, sender_id);
            char all_players_context[8192] = {0};
            int ctx_pos = 0;
            for (int p = 0; p < ctx->player_count; p++) {
                PlayerState *pst = &ctx->players[p];
                ctx_pos += snprintf(all_players_context + ctx_pos,
                    sizeof(all_players_context) - ctx_pos,
                    "玩家 %s: HP %d/%d, SAN %d/%d",
                    pst->player_id, pst->hp, pst->max_hp, pst->san, pst->max_san);
                // Phase 11C: 理智状态标记
                if (pst->insanity_state == 1)
                    ctx_pos += snprintf(all_players_context + ctx_pos,
                        sizeof(all_players_context) - ctx_pos, " [疯狂发作中!]");
                else if (pst->insanity_state == 2)
                    ctx_pos += snprintf(all_players_context + ctx_pos,
                        sizeof(all_players_context) - ctx_pos, " [临时疯狂]");
                else if (pst->insanity_state == 3)
                    ctx_pos += snprintf(all_players_context + ctx_pos,
                        sizeof(all_players_context) - ctx_pos, " [长期疯狂]");
                if (pst->temp_buff[0])
                    ctx_pos += snprintf(all_players_context + ctx_pos,
                        sizeof(all_players_context) - ctx_pos,
                        ", 增益: %s", pst->temp_buff);
                if (pst->temp_debuff[0])
                    ctx_pos += snprintf(all_players_context + ctx_pos,
                        sizeof(all_players_context) - ctx_pos,
                        ", 减益: %s", pst->temp_debuff);
                if (pst->character_json[0]) {
                    cJSON *card = cJSON_Parse(pst->character_json);
                    if (card) {
                        cJSON *name = cJSON_GetObjectItem(card, "name");
                        cJSON *job = cJSON_GetObjectItem(card, "occupation");
                        if ((name && cJSON_IsString(name)) || (job && cJSON_IsString(job))) {
                            ctx_pos += snprintf(all_players_context + ctx_pos,
                                sizeof(all_players_context) - ctx_pos, " (%s%s%s)",
                                name && cJSON_IsString(name) ? name->valuestring : "",
                                name && job && cJSON_IsString(name) && cJSON_IsString(job) ? " - " : "",
                                job && cJSON_IsString(job) ? job->valuestring : "");
                        }
                        cJSON_Delete(card);
                    }
                }
                ctx_pos += snprintf(all_players_context + ctx_pos,
                    sizeof(all_players_context) - ctx_pos, "\n");
            }
            if (ctx_pos == 0)
                strcpy(all_players_context, "暂无玩家信息");

            // Stage 1: AI 生成工具调用
            char tool_prompt[8192];
            build_tool_call_prompt(sender_id, msg_text_buf, ctx->module_text,
                                   history_str, all_players_context,
                                   tool_prompt, sizeof(tool_prompt));
            char stage1_reply[4096] = {0};
            if (ai_call_api(tool_prompt, stage1_reply, sizeof(stage1_reply)) == 0) {
                AiResponse parsed;
                parse_ai_actions(stage1_reply, &parsed);

                if (parsed.parse_success && parsed.action_count > 0) {
                    log_debug("[Phase10] AI 返回 %d 个工具调用", parsed.action_count);

                    // 加载 GameState 并执行动作
                    GameState gs;
                    gs_load_player(&gs, ctx, sender_id);
                    ActionResult results[MAX_AI_ACTIONS];
                    int result_count = 0;
                    char summary[4096];
                    execute_actions(&parsed, &gs, results, MAX_AI_ACTIONS,
                                   &result_count, summary, sizeof(summary));

                    // 发送 check_request 给前端处理检定
                    for (int i = 0; i < parsed.action_count; i++) {
                        AiAction *act = &parsed.actions[i];
                        if (act->type == AI_ACT_REQUEST_CHECK ||
                            act->type == AI_ACT_REQUEST_SAN_CHECK) {
                            int target_val = 50;
                            if (act->type == AI_ACT_REQUEST_SAN_CHECK) {
                                target_val = gs.san;
                            } else if (ps && strlen(ps->character_json) > 0) {
                                cJSON *card = cJSON_Parse(ps->character_json);
                                if (card) {
                                    // 遍历 baseSkills 和 customSkills 数组查找技能值
                                    const char *skill_arrays[] = {"baseSkills", "customSkills"};
                                    for (int arr_i = 0; arr_i < 2 && target_val == 50; arr_i++) {
                                        cJSON *arr = cJSON_GetObjectItem(card, skill_arrays[arr_i]);
                                        if (arr && cJSON_IsArray(arr)) {
                                            int n = cJSON_GetArraySize(arr);
                                            for (int j = 0; j < n; j++) {
                                                cJSON *sk = cJSON_GetArrayItem(arr, j);
                                                if (!sk) continue;
                                                cJSON *nm = cJSON_GetObjectItem(sk, "name");
                                                cJSON *val = cJSON_GetObjectItem(sk, "value");
                                                cJSON *init = cJSON_GetObjectItem(sk, "initial");
                                                if (nm && cJSON_IsString(nm) &&
                                                    strcmp(nm->valuestring, act->skill_name) == 0) {
                                                    if (val && cJSON_IsNumber(val))
                                                        target_val = val->valueint;
                                                    else if (init && cJSON_IsNumber(init))
                                                        target_val = init->valueint;
                                                    break;
                                                }
                                            }
                                        }
                                    }
                                    // 兜底：检查顶层属性（dex, str, pow, 理智 等）
                                    if (target_val == 50) {
                                        cJSON *attr = cJSON_GetObjectItem(card, act->skill_name);
                                        if (attr && cJSON_IsNumber(attr))
                                            target_val = attr->valueint;
                                    }
                                    cJSON_Delete(card);
                                }
                            }
                            char check_req[768];
                            snprintf(check_req, sizeof(check_req),
                                "{\"type\":\"check_request\",\"skill\":\"%s\","
                                "\"difficulty\":\"%s\",\"target\":%d,\"reason\":\"%s\","
                                "\"bonus_dice\":%d,\"penalty_dice\":%d}",
                                act->type == AI_ACT_REQUEST_SAN_CHECK ? "理智" : act->skill_name,
                                act->difficulty[0] ? act->difficulty : "regular",
                                target_val, act->reason,
                                act->value1 > 0 ? act->value1 : 0,
                                act->value2 > 0 ? act->value2 : 0);
                            ws_room_broadcast(task.room_id, check_req);
                        }
                    }

                    // Phase 11A: 广播 NPC 对话
                    for (int i = 0; i < parsed.action_count; i++) {
                        AiAction *act = &parsed.actions[i];
                        if (act->type == AI_ACT_NPC_DIALOGUE) {
                            char *esc_text = escape_json_string(act->text);
                            char *esc_npc = escape_json_string(act->extra1);
                            char *esc_emotion = escape_json_string(act->extra2);
                            char npc_buf[4096];
                            snprintf(npc_buf, sizeof(npc_buf),
                                "{\"type\":\"npc_dialogue\",\"npc_name\":\"%s\","
                                "\"text\":\"%s\",\"emotion\":\"%s\",\"target\":\"%s\"}",
                                esc_npc ? esc_npc : act->extra1,
                                esc_text ? esc_text : act->text,
                                esc_emotion ? esc_emotion : act->extra2,
                                act->target[0] ? act->target : "all");
                            ws_room_broadcast(task.room_id, npc_buf);
                            if (esc_text) free(esc_text);
                            if (esc_npc) free(esc_npc);
                            if (esc_emotion) free(esc_emotion);
                            char hist[4096];
                            snprintf(hist, sizeof(hist), "[NPC:%s]: %s", act->extra1, act->text);
                            add_chat_to_history(ctx, "npc", hist);
                        }
                    }

                    // 将状态变更写回 RoomContext 并广播
                    gs_save_player(&gs, ctx);
                    if (ps) broadcast_full_status(ps);
                    save_room_context(ctx);
                    // Phase 11E: 广播场景标签到前端
                    if (ctx->scene.tags[0]) {
                        char tag_buf[512];
                        char *esc_tags = escape_json_string(ctx->scene.tags);
                        snprintf(tag_buf, sizeof(tag_buf),
                            "{\"type\":\"scene_tags\",\"tags\":\"%s\",\"location\":\"%s\"}",
                            esc_tags ? esc_tags : ctx->scene.tags,
                            ctx->scene.location[0] ? ctx->scene.location : "未知");
                        ws_room_broadcast(task.room_id, tag_buf);
                        if (esc_tags) free(esc_tags);
                    }

                    // Stage 2: AI 叙事（使用分块检索的场景上下文）
                    ModuleChunk chunks[MAX_MODULE_CHUNKS];
                    int chunk_count = module_chunk_split(ctx->module_text, chunks, MAX_MODULE_CHUNKS);
                    char scene_context[4096];
                    build_narration_context(&ctx->scene, chunks, chunk_count,
                                           scene_context, sizeof(scene_context));
                    char narration[4096] = {0};
                    ai_narrate_results(task.room_id, sender_id, summary,
                                      scene_context, narration, sizeof(narration));

                    if (narration[0]) {
                        char formatted[8192];
                        snprintf(formatted, sizeof(formatted), "KP: %s", narration);
                        add_chat_to_history(ctx, "kp", formatted);
                        char *esc = escape_json_string(narration);
                        char sbuf[8192];
                        snprintf(sbuf, sizeof(sbuf),
                            "{\"sender\":\"kp\",\"nickname\":\"KP\",\"message\":\"%s\",\"avatar\":\"?\"}",
                            esc ? esc : narration);
                        ws_room_broadcast(task.room_id, sbuf);
                        if (esc) free(esc);
                    }
                    used_new_pipeline = 1;
                } else {
                    log_debug("[Phase10] JSON 解析失败或无动作, 回退旧管线");
                }
            }
        }

        // ---------- Fallback: 旧管线 ----------
        if (!used_new_pipeline) {
            char ai_reply[4096] = {0};
            ai_generate_reply(task.room_id, sender_id, task.msg, character_json,
                             ai_reply, sizeof(ai_reply));

            // 关键词注入 (保留旧逻辑)
            int need_skill = 0;
            char skill_name[64] = {0};
            if (msg_text_buf[0]) {
                if (strstr(msg_text_buf, "看看") || strstr(msg_text_buf, "查看") ||
                    strstr(msg_text_buf, "观察") || strstr(msg_text_buf, "侦查")) {
                    need_skill = 1; strcpy(skill_name, "侦查");
                } else if (strstr(msg_text_buf, "听") || strstr(msg_text_buf, "聆听")) {
                    need_skill = 1; strcpy(skill_name, "聆听");
                } else if (strstr(msg_text_buf, "推") || strstr(msg_text_buf, "拉") ||
                           strstr(msg_text_buf, "举") || strstr(msg_text_buf, "开门")) {
                    need_skill = 1; strcpy(skill_name, "力量");
                } else if (strstr(msg_text_buf, "潜行") || strstr(msg_text_buf, "躲藏")) {
                    need_skill = 1; strcpy(skill_name, "潜行");
                } else if (strstr(msg_text_buf, "格斗") || strstr(msg_text_buf, "攻击")) {
                    need_skill = 1; strcpy(skill_name, "格斗");
                } else if (strstr(msg_text_buf, "搜索") || strstr(msg_text_buf, "寻找")) {
                    need_skill = 1; strcpy(skill_name, "搜索");
                }
            }
            if (need_skill && !strstr(ai_reply, "【技能检定】")) {
                int len2 = strlen(ai_reply);
                if (len2 > 0 && ai_reply[len2 - 1] != '\n') strcat(ai_reply, "\n");
                char append[128];
                snprintf(append, sizeof(append), "【技能检定】%s", skill_name);
                strncat(ai_reply, append, sizeof(ai_reply) - strlen(ai_reply) - 1);
            }

            // strstr 后处理 (保留旧逻辑)
            if (ctx) apply_damage_or_san_loss(ctx, sender_id, ai_reply, sizeof(ai_reply));

            // 旧增益/减益解析
            char *gain_ptr = strstr(ai_reply, "【增益】");
            if (gain_ptr && ctx) {
                char *cs = gain_ptr + strlen("【增益】");
                char *sp = strchr(cs, ' ');
                if (sp) {
                    *sp = '\0';
                    int num = atoi(sp + 1);
                    PlayerState *pst = find_player(ctx, sender_id);
                    if (pst) {
                        char nb[256];
                        if (strlen(pst->temp_buff) > 0)
                            snprintf(nb, sizeof(nb), "%s、%s%d", pst->temp_buff, cs, num);
                        else
                            snprintf(nb, sizeof(nb), "%s%d", cs, num);
                        strncpy(pst->temp_buff, nb, 255);
                        save_room_context(ctx);
                        broadcast_full_status(pst);
                    }
                }
            }
            char *debuff_ptr = strstr(ai_reply, "【减益】");
            if (debuff_ptr && ctx) {
                char *cs = debuff_ptr + strlen("【减益】");
                char *sp = strchr(cs, ' ');
                if (sp) {
                    *sp = '\0';
                    int num = atoi(sp + 1);
                    PlayerState *pst = find_player(ctx, sender_id);
                    if (pst) {
                        char nb[256];
                        if (strlen(pst->temp_debuff) > 0)
                            snprintf(nb, sizeof(nb), "%s、%s%d", pst->temp_debuff, cs, num);
                        else
                            snprintf(nb, sizeof(nb), "%s%d", cs, num);
                        strncpy(pst->temp_debuff, nb, 255);
                        save_room_context(ctx);
                        broadcast_full_status(pst);
                    }
                }
            }

            // 广播 KP 回复
            char *escaped_msg = escape_json_string(ai_reply);
            if (!escaped_msg) escaped_msg = strdup(ai_reply);
            char send_buf[8192];
            snprintf(send_buf, sizeof(send_buf),
                "{\"sender\":\"kp\",\"nickname\":\"KP\",\"message\":\"%s\",\"avatar\":\"?\"}",
                escaped_msg);
            ws_room_broadcast(task.room_id, send_buf);
            free(escaped_msg);
        }

        free(character_json);
        cJSON_Delete(root);
        free(task.msg);
    }
    return 0;
}

// ---------------------------- 队列操作 ----------------------------
static void add_task(task_t *task) {
    EnterCriticalSection(&queue_lock);
    if ((queue_tail + 1) % QUEUE_SIZE == queue_head) {
        log_warn("任务队列已满，丢弃消息");
        LeaveCriticalSection(&queue_lock);
        return;
    }
    task_queue[queue_tail] = *task;
    queue_tail = (queue_tail + 1) % QUEUE_SIZE;
    LeaveCriticalSection(&queue_lock);
    ReleaseSemaphore(queue_semaphore, 1, NULL);
}

// ---------------------------- WebSocket 工具函数 ----------------------------
static void ws_send(int sock, const char *message) {
    int len = strlen(message);
    int header_size;
    if (len <= 125) {
        header_size = 2;
    } else if (len <= 65535) {
        header_size = 4;
    } else {
        header_size = 10;
    }
    unsigned char *frame = malloc(header_size + len);
    if (!frame) return;
    frame[0] = 0x81;
    if (len <= 125) {
        frame[1] = len;
    } else if (len <= 65535) {
        frame[1] = 126;
        frame[2] = (len >> 8) & 0xFF;
        frame[3] = len & 0xFF;
    } else {
        frame[1] = 127;
        uint64_t nlen = len;
        memcpy(frame + 2, &nlen, 8);
    }
    memcpy(frame + header_size, message, len);
    send(sock, (char*)frame, header_size + len, 0);
    free(frame);
}

static void ws_broadcast(const char *message) {
    EnterCriticalSection(&client_fds_lock);
    for (int i = 0; i < MAX_CLIENTS; i++) {
        if (client_fds[i] > 0) {
            ws_send(client_fds[i], message);
        }
    }
    LeaveCriticalSection(&client_fds_lock);
}

static void ws_room_broadcast(const char *room_id, const char *message) {
    if (!room_id || !message) return;
    EnterCriticalSection(&room_clients_lock);
    for (int i = 0; i < room_clients_count; i++) {
        if (strcmp(room_clients[i].room_id, room_id) == 0) {
            for (int j = 0; j < room_clients[i].count; j++) {
                ws_send(room_clients[i].fds[j], message);
            }
            break;
        }
    }
    LeaveCriticalSection(&room_clients_lock);
}

static int websocket_handshake(int client, char *buffer) {
    char key[256] = {0};
    char *k = strstr(buffer, "Sec-WebSocket-Key: ");
    if (!k) return 0;
    k += 19;
    char *end = strstr(k, "\r\n");
    if (!end) return 0;
    *end = 0;
    strncpy(key, k, sizeof(key)-1);

    char magic[300];
    snprintf(magic, sizeof(magic), "%s258EAFA5-E914-47DA-95CA-C5AB0DC85B11", key);
    unsigned char hash[20];
    sha1(magic, strlen(magic), hash);

    char accept[32];
    base64_encode(hash, 20, accept);

    char response[1024];
    snprintf(response, sizeof(response),
        "HTTP/1.1 101 Switching Protocols\r\n"
        "Upgrade: websocket\r\n"
        "Connection: Upgrade\r\n"
        "Sec-WebSocket-Accept: %s\r\n"
        "Access-Control-Allow-Origin: *\r\n\r\n", accept);
    send(client, response, strlen(response), 0);
    return 1;
}

static void ws_send_raw(int sock, const unsigned char *data, int len) {
    send(sock, (const char*)data, len, 0);
}

static char *websocket_decode(const unsigned char *frame, int frame_len) {
    if (frame_len < 6) return NULL;
    int opcode = frame[0] & 0x0F;
    if (opcode != 1) return NULL;

    int mask = frame[1] >> 7;
    uint64_t payload_len = frame[1] & 0x7F;
    int pos = 2;
    if (payload_len == 126) {
        payload_len = (frame[2] << 8) | frame[3];
        pos = 4;
    } else if (payload_len == 127) {
        memcpy(&payload_len, frame+2, 8);
        pos = 10;
    }
    if (!mask) return NULL;

    unsigned char mask_key[4];
    memcpy(mask_key, frame+pos, 4);
    pos += 4;

    char *payload = (char*)malloc(payload_len + 1);
    if (!payload) return NULL;
    for (uint64_t i = 0; i < payload_len; i++) {
        payload[i] = frame[pos+i] ^ mask_key[i%4];
    }
    payload[payload_len] = 0;
    return payload;
}

// 处理 WebSocket 控制帧（close, ping, pong），返回 1 表示连接应关闭
static int handle_ws_control_frame(int fd, const unsigned char *frame, int frame_len) {
    if (frame_len < 2) return 0;
    int opcode = frame[0] & 0x0F;
    int mask = frame[1] >> 7;
    uint64_t payload_len = frame[1] & 0x7F;
    int pos = 2;
    if (payload_len == 126) pos = 4;
    else if (payload_len == 127) pos = 10;

    if (opcode == 0x8) {
        // Close frame: echo back and close
        unsigned char close_frame[128];
        int reply_len = 0;
        close_frame[0] = 0x88;
        if (payload_len > 125) payload_len = 0;
        close_frame[1] = (unsigned char)(payload_len);
        if (mask && payload_len > 0) {
            unsigned char mask_key[4];
            if (pos + 4 <= frame_len) {
                memcpy(mask_key, frame + pos, 4);
                pos += 4;
            }
            for (uint64_t i = 0; i < payload_len && pos + i < (uint64_t)frame_len; i++) {
                close_frame[2 + i] = frame[pos + i] ^ mask_key[i % 4];
            }
            reply_len = 2 + (int)payload_len;
        } else {
            reply_len = 2;
        }
        send(fd, (char*)close_frame, reply_len, 0);
        return 1;
    } else if (opcode == 0x9) {
        // Ping: reply with pong
        unsigned char pong[128];
        int pong_len = 2;
        pong[0] = 0x8A;
        if (payload_len <= 125) {
            pong[1] = (unsigned char)payload_len;
            if (mask && payload_len > 0) {
                unsigned char mask_key[4];
                if (pos + 4 <= frame_len) {
                    memcpy(mask_key, frame + pos, 4);
                    pos += 4;
                }
                for (uint64_t i = 0; i < payload_len && pos + i < (uint64_t)frame_len; i++) {
                    pong[2 + i] = frame[pos + i] ^ mask_key[i % 4];
                }
                pong_len += (int)payload_len;
            }
        }
        send(fd, (char*)pong, pong_len, 0);
    }
    // Pong (0xA): silently ignore
    return 0;
}

// 处理理智损失和伤害
static void apply_damage_or_san_loss(RoomContext *ctx, const char *player_id, char *message, size_t msg_size) {
    if (!ctx || !player_id || !message) return;
    
    PlayerState *ps = find_player(ctx, player_id);
    if (!ps) return;
    
    char *san_loss = strstr(message, "【理智损失】");
    if (san_loss) {
        char *expr_start = san_loss + strlen("【理智损失】");
        char expr[32] = {0};
        sscanf(expr_start, "%31s", expr);
        int total = 0;
        char *d = strchr(expr, 'd');
        if (d) {
            int dice = 1, sides = 0;
            if (d > expr) dice = atoi(expr);
            sides = atoi(d + 1);
            if (sides >= 2 && dice >= 1 && dice <= 10) {
                for (int i = 0; i < dice; i++) total += (rand() % sides) + 1;
            }
        } else {
            total = atoi(expr);
        }
        ps->san -= total;
        if (ps->san < 0) ps->san = 0;
        save_room_context(ctx);
        
        char result[128];
        snprintf(result, sizeof(result), "扣除%d点理智，当前SAN：%d/%d", total, ps->san, ps->max_san);
        size_t len = strlen(message);
        char *pos = san_loss;
        size_t offset = pos - message;
        size_t instr_len = strlen("【理智损失】") + strlen(expr);
        memmove(message + offset, result, strlen(result));
        memmove(message + offset + strlen(result), message + offset + instr_len, len - offset - instr_len + 1);
    }
    
    char *damage = strstr(message, "【伤害】");
    if (damage) {
        char *expr_start = damage + strlen("【伤害】");
        char expr[32] = {0};
        sscanf(expr_start, "%31s", expr);
        int total = 0;
        char *d = strchr(expr, 'd');
        if (d) {
            int dice = 1, sides = 0;
            if (d > expr) dice = atoi(expr);
            sides = atoi(d + 1);
            if (sides >= 2 && dice >= 1 && dice <= 10) {
                for (int i = 0; i < dice; i++) total += (rand() % sides) + 1;
            }
        } else {
            total = atoi(expr);
        }
        ps->hp -= total;
        if (ps->hp < 0) ps->hp = 0;
        save_room_context(ctx);
        
        char result[128];
        snprintf(result, sizeof(result), "造成%d点伤害，当前HP：%d/%d", total, ps->hp, ps->max_hp);
        size_t len = strlen(message);
        char *pos = damage;
        size_t offset = pos - message;
        size_t instr_len = strlen("【伤害】") + strlen(expr);
        memmove(message + offset, result, strlen(result));
        memmove(message + offset + strlen(result), message + offset + instr_len, len - offset - instr_len + 1);
    }
}

// ========== 立绘/肖像文件管理 ==========

// Admin password for portrait upload (env var or default)
static const char* get_admin_password(void) {
    static char admin_pw[64] = "";
    if (admin_pw[0] == '\0') {
        const char *env = getenv("ADMIN_KEY");
        if (env && strlen(env) > 0) {
            strncpy(admin_pw, env, 63);
        } else {
            strcpy(admin_pw, "coc_admin_2024");  // default password
        }
    }
    return admin_pw;
}

// POST /api/character/portrait
static void handle_portrait_upload(int fd, char *body) {
    cJSON *json = cJSON_Parse(body);
    if (!json) { send_http_response(fd, "400", "{\"error\":\"invalid json\"}"); return; }

    cJSON *pw_obj = cJSON_GetObjectItem(json, "adminPassword");
    cJSON *char_id_obj = cJSON_GetObjectItem(json, "characterId");
    cJSON *img_obj = cJSON_GetObjectItem(json, "imageBase64");

    if (!pw_obj || !char_id_obj || !img_obj ||
        !cJSON_IsString(pw_obj) || !cJSON_IsString(char_id_obj) || !cJSON_IsString(img_obj)) {
        send_http_response(fd, "400", "{\"error\":\"missing adminPassword, characterId, or imageBase64\"}");
        cJSON_Delete(json);
        return;
    }

    if (strcmp(pw_obj->valuestring, get_admin_password()) != 0) {
        send_http_response(fd, "403", "{\"error\":\"unauthorized: invalid admin password\"}");
        cJSON_Delete(json);
        return;
    }

    // Sanitize character ID for filename
    char safe_id[128];
    int sidx = 0;
    const char *cid = char_id_obj->valuestring;
    for (size_t i = 0; i < strlen(cid) && sidx < 120; i++) {
        char c = cid[i];
        if ((c >= 'a' && c <= 'z') || (c >= 'A' && c <= 'Z') ||
            (c >= '0' && c <= '9') || c == '_' || c == '-') {
            safe_id[sidx++] = c;
        }
    }
    safe_id[sidx] = '\0';
    if (sidx == 0) {
        send_http_response(fd, "400", "{\"error\":\"invalid characterId\"}");
        cJSON_Delete(json);
        return;
    }

    // Decode base64
    size_t decoded_len;
    unsigned char *decoded = base64_decode(img_obj->valuestring, &decoded_len);
    if (!decoded || decoded_len == 0 || decoded_len > PORTRAIT_MAX_SIZE) {
        if (decoded) free(decoded);
        send_http_response(fd, "400",
            decoded_len > PORTRAIT_MAX_SIZE ?
            "{\"error\":\"image too large, max 512KB\"}" :
            "{\"error\":\"invalid base64 image\"}");
        cJSON_Delete(json);
        return;
    }

    // Save to portraits/ directory
    char filepath[256];
    snprintf(filepath, sizeof(filepath), "portraits/%s.png", safe_id);
    FILE *fp = fopen(filepath, "wb");
    if (!fp) {
        send_http_response(fd, "500", "{\"error\":\"failed to write file\"}");
        free(decoded);
        cJSON_Delete(json);
        return;
    }
    fwrite(decoded, 1, decoded_len, fp);
    fclose(fp);
    free(decoded);

    char resp[256];
    snprintf(resp, sizeof(resp),
        "{\"success\":true,\"portraitUrl\":\"/portraits/%s.png\"}", safe_id);
    send_http_response(fd, "200", resp);
    log_info("[PORTRAIT] Saved portrait for character '%s' (%zu bytes)", safe_id, decoded_len);
    cJSON_Delete(json);
}

// GET /portraits/*
static void serve_portrait_file(int fd, const char *path) {
    // path looks like "/portraits/char123.png"
    const char *filename = path + 10;  // skip "/portraits/"
    if (strlen(filename) == 0) {
        send_http_response(fd, "400", "{\"error\":\"missing filename\"}");
        return;
    }

    // Sanitize: prevent directory traversal
    if (strstr(filename, "..") || strstr(filename, "/") || strstr(filename, "\\")) {
        send_http_response(fd, "403", "{\"error\":\"forbidden\"}");
        return;
    }

    char filepath[256];
    snprintf(filepath, sizeof(filepath), "portraits/%s", filename);

    FILE *fp = fopen(filepath, "rb");
    if (!fp) {
        send_http_response(fd, "404", "{\"error\":\"portrait not found\"}");
        return;
    }

    fseek(fp, 0, SEEK_END);
    long fsize = ftell(fp);
    fseek(fp, 0, SEEK_SET);

    if (fsize <= 0 || fsize > PORTRAIT_MAX_SIZE) {
        fclose(fp);
        send_http_response(fd, "500", "{\"error\":\"invalid file size\"}");
        return;
    }

    char *fdata = malloc(fsize);
    if (!fdata) {
        fclose(fp);
        send_http_response(fd, "500", "{\"error\":\"out of memory\"}");
        return;
    }
    fread(fdata, 1, fsize, fp);
    fclose(fp);

    // Build HTTP response with image/png content type
    char header[256];
    int header_len = snprintf(header, sizeof(header),
        "HTTP/1.1 200 OK\r\nContent-Type: image/png\r\n"
        "Access-Control-Allow-Origin: *\r\n"
        "Cache-Control: max-age=3600\r\n"
        "Content-Length: %ld\r\n\r\n", fsize);
    send(fd, header, header_len, 0);
    send(fd, fdata, fsize, 0);
    free(fdata);
}

static void send_http_response(int fd, const char *status, const char *body) {
    char header[512];
    int body_len = (int)strlen(body);
    int header_len = snprintf(header, sizeof(header),
        "HTTP/1.1 %s\r\nContent-Type: application/json\r\nAccess-Control-Allow-Origin: *\r\nContent-Length: %d\r\n\r\n",
        status, body_len);
    send(fd, header, header_len, 0);
    send(fd, body, body_len, 0);
}

static void handle_module_upload(int fd, const char *http_path, char *body) {
    char room_id[64] = {0};
    char *p = strstr(http_path, "/api/room/");
    if (p) {
        p += 10;
        char *slash = strchr(p, '/');
        if (slash) {
            size_t len = slash - p;
            if (len < sizeof(room_id)) {
                strncpy(room_id, p, len);
                room_id[len] = 0;
            }
        }
    }
    if (body && room_id[0]) {
        cJSON *json = cJSON_Parse(body);
        if (json) {
            cJSON *module_text = cJSON_GetObjectItem(json, "module_text");
            if (module_text && cJSON_IsString(module_text)) {
                RoomContext *ctx = get_room_context(room_id);
                if (ctx) {
                    strncpy(ctx->module_text, module_text->valuestring, sizeof(ctx->module_text)-1);
                    save_room_context(ctx);
                    send_http_response(fd, "200 OK", "{\"success\":true}");
                } else {
                    send_http_response(fd, "500 Internal Server Error", "{\"success\":false}");
                }
            } else {
                send_http_response(fd, "400 Bad Request", "{\"success\":false}");
            }
            cJSON_Delete(json);
        } else {
            send_http_response(fd, "400 Bad Request", "{\"success\":false}");
        }
    } else {
        send_http_response(fd, "400 Bad Request", "{\"success\":false}");
    }
}

static void handle_module_analyze(int fd, char *body) {
    // 刷新活动时间戳，防止 AI 调用期间被心跳线程当作僵尸连接关闭
    EnterCriticalSection(&client_fds_lock);
    for (int i = 0; i < MAX_CLIENTS; i++) {
        if (client_fds[i] == fd) {
            client_last_activity[i] = time(NULL);
            break;
        }
    }
    LeaveCriticalSection(&client_fds_lock);

    cJSON *json = cJSON_Parse(body);
    if (!json) {
        send_http_response(fd, "400 Bad Request", "{\"error\":\"invalid json\"}");
        return;
    }
    cJSON *module_text = cJSON_GetObjectItem(json, "module_text");
    if (!module_text || !cJSON_IsString(module_text)) {
        send_http_response(fd, "400 Bad Request", "{\"error\":\"missing module_text\"}");
        cJSON_Delete(json);
        return;
    }

    const char *text = module_text->valuestring;
    size_t text_len = strlen(text);
    if (text_len < 50) {
        send_http_response(fd, "400 Bad Request", "{\"error\":\"module text too short\"}");
        cJSON_Delete(json);
        return;
    }

    // 截断文本用于 AI 分析（最多 30KB）
    char truncated[32768];
    if (text_len > 32767) text_len = 32767;
    memcpy(truncated, text, text_len);
    truncated[text_len] = '\0';

    // 构建分析 prompt
    char prompt[65536];
    int prompt_len = snprintf(prompt, sizeof(prompt),
        "你是一个TRPG模组分析专家。请分析以下COC跑团模组文本，提取结构化信息。\n"
        "严格按照JSON格式输出，不要添加任何解释文字，只输出JSON对象。\n\n"
        "【模组文本】\n%s\n\n"
        "请输出以下JSON结构（所有字段都必须填写，未知的填空字符串\"\"或空数组[]）：\n"
        "{\n"
        "  \"title\": \"模组标题\",\n"
        "  \"author\": \"模组作者（未知则填\\\"未知\\\"）\",\n"
        "  \"description\": \"模组简述(100字以内，描述核心剧情和氛围)\",\n"
        "  \"ruleSystem\": \"COC 7th 或 D&D 5e 或 通用\",\n"
        "  \"difficulty\": \"简单 或 中等 或 困难 或 极难\",\n"
        "  \"players\": \"推荐的玩家数量(如\\\"2-4人\\\")\",\n"
        "  \"duration\": \"预计时长(如\\\"2-3小时\\\")\",\n"
        "  \"tags\": [\"恐怖\", \"调查\", \"1920s\"],\n"
        "  \"coverColor\": \"推荐封面主色调(如#2c5f2d)\",\n"
        "  \"jobs\": [\n"
        "    {\"name\": \"职业名\", \"bonus\": {\"技能名\": 加成值}, \"avatarColor\": \"#颜色\"}\n"
        "  ],\n"
        "  \"npcs\": [\n"
        "    {\"name\": \"NPC名字\", \"role\": \"角色定位\", \"description\": \"简要描述\"}\n"
        "  ],\n"
        "  \"locations\": [\n"
        "    {\"name\": \"地点名\", \"description\": \"地点描述\"}\n"
        "  ],\n"
        "  \"scenes\": [\n"
        "    {\"name\": \"场景名\", \"description\": \"场景描述\", \"order\": 1}\n"
        "  ],\n"
        "  \"specialRules\": [\"特殊规则1\", \"特殊规则2\"]\n"
        "}\n\n"
        "重要提示：\n"
        "1. jobs 的 bonus 字段是职业技能加成。参考值：侦探{侦查:20,话术:10,潜行:10}，"
        "医生{医疗:30,药学:20,急救:15}，记者{话术:15,图书馆使用:15,侦查:10}，"
        "学者{图书馆使用:20,神秘学:15,历史:15}，警察{格斗:20,射击:15,侦查:10}，"
        "考古学家{历史:20,图书馆使用:15,神秘学:10}，"
        "司机{驾驶:30,机械维修:15,侦查:10}\n"
        "2. 从模组文本中识别实际提到的职业，不要编造不存在的职业\n"
        "3. 所有字段都必须存在，即使值为空也要写\"\"或[]",
        truncated);

    if (prompt_len < 0 || prompt_len >= (int)sizeof(prompt)) {
        send_http_response(fd, "500 Internal Server Error", "{\"error\":\"prompt too large\"}");
        cJSON_Delete(json);
        return;
    }

    // 调用 AI
    char ai_reply[65536] = {0};
    if (ai_call_api(prompt, ai_reply, sizeof(ai_reply)) != 0) {
        send_http_response(fd, "500 Internal Server Error", "{\"error\":\"AI analysis failed\"}");
        cJSON_Delete(json);
        return;
    }

    // 从 AI 回复中提取 JSON
    char *json_start = strstr(ai_reply, "```json");
    if (!json_start) json_start = strstr(ai_reply, "```");
    if (json_start) {
        json_start = strchr(json_start, '\n');
        if (json_start) json_start++;
        else json_start = strstr(ai_reply, "```") + 3;
    }
    if (!json_start || json_start[0] != '{') {
        // 尝试直接找 { 开头
        json_start = strchr(ai_reply, '{');
    }

    char *json_end = NULL;
    if (json_start && json_start[0] == '{') {
        json_end = strstr(json_start, "```");
        if (!json_end) {
            // 找最后一个 }
            char *last_brace = strrchr(json_start, '}');
            if (last_brace) json_end = last_brace + 1;
        }
    }

    if (json_start && json_start[0] == '{' && json_end && json_end > json_start) {
        size_t json_len = json_end - json_start;
        char *json_buf = (char *)malloc(json_len + 1);
        if (!json_buf) {
            send_http_response(fd, "500 Internal Server Error", "{\"error\":\"memory error\"}");
            cJSON_Delete(json);
            return;
        }
        memcpy(json_buf, json_start, json_len);
        json_buf[json_len] = '\0';

        // 验证是否为有效 JSON
        cJSON *parsed = cJSON_Parse(json_buf);
        if (parsed) {
            // 构建响应
            size_t resp_size = json_len + 64;
            char *resp_buf = (char *)malloc(resp_size);
            if (resp_buf) {
                int written = snprintf(resp_buf, resp_size,
                    "{\"success\":true,\"analyzed\":%s}", json_buf);
                if (written > 0 && written < (int)resp_size) {
                    send_http_response(fd, "200 OK", resp_buf);
                } else {
                    send_http_response(fd, "500 Internal Server Error", "{\"error\":\"response too large\"}");
                }
                free(resp_buf);
            } else {
                send_http_response(fd, "500 Internal Server Error", "{\"error\":\"memory error\"}");
            }
            cJSON_Delete(parsed);
        } else {
            send_http_response(fd, "500 Internal Server Error", "{\"error\":\"AI returned invalid JSON\"}");
        }
        free(json_buf);
    } else {
        send_http_response(fd, "500 Internal Server Error", "{\"error\":\"could not parse AI response\"}");
    }

    cJSON_Delete(json);
}

static DWORD WINAPI heartbeat_worker(LPVOID arg) {
    (void)arg;
    while (server_running) {
        DWORD result = WaitForSingleObject(shutdown_event, 30000);
        if (result == WAIT_OBJECT_0) break;

        time_t now = time(NULL);
        int zombies[MAX_CLIENTS];
        int zombie_count = 0;

        EnterCriticalSection(&client_fds_lock);
        for (int i = 0; i < MAX_CLIENTS; i++) {
            int fd = client_fds[i];
            if (fd > 0) {
                // Check for zombie (no activity in 120s)
                if (now - client_last_activity[i] > 120) {
                    zombies[zombie_count++] = i;
                } else {
                    unsigned char ping[] = {0x89, 0x00};
                    send(fd, (char*)ping, 2, 0);
                }
            }
        }
        LeaveCriticalSection(&client_fds_lock);

        // Kick zombie connections
        for (int zi = 0; zi < zombie_count; zi++) {
            int idx = zombies[zi];
            EnterCriticalSection(&client_fds_lock);
            int fd = client_fds[idx];
            if (fd > 0) {
                client_fds[idx] = 0;
                client_last_activity[idx] = 0;
            }
            LeaveCriticalSection(&client_fds_lock);
            if (fd > 0) {
                log_warn("踢出僵尸连接 fd=%d (30s无活动)", fd);
                closesocket(fd);
                remove_client_from_all_rooms(fd);
            }
        }

        // Periodic auth cleanup
        auth_cleanup_expired_sessions();
    }
    return 0;
}

static void broadcast_temp_status(const char *player_id, const char *temp_buff, const char *temp_debuff) {
    char msg[1024];
    snprintf(msg, sizeof(msg),
             "{\"type\":\"temp_status\",\"player\":\"%s\",\"tempBuff\":\"%s\",\"tempDebuff\":\"%s\"}",
             player_id, temp_buff, temp_debuff);
    ws_broadcast(msg);
}

// ========== 新增：广播完整玩家状态 ==========
static void broadcast_full_status(PlayerState *ps) {
    if (!ps) return;
    char msg[1280];
    snprintf(msg, sizeof(msg),
             "{\"type\":\"temp_status\",\"player\":\"%s\",\"hp\":%d,\"san\":%d,\"maxHp\":%d,\"maxSan\":%d,"
             "\"tempBuff\":\"%s\",\"tempDebuff\":\"%s\","
             "\"insanityState\":%d,\"sanLossThisScene\":%d}",
             ps->player_id, ps->hp, ps->san, ps->max_hp, ps->max_san,
             ps->temp_buff, ps->temp_debuff,
             ps->insanity_state, ps->san_loss_this_scene);
    ws_broadcast(msg);
}

// 广播房间完整状态（权威）
void broadcast_room_state(RoomContext *ctx) {
    if (!ctx) return;
    cJSON *root = cJSON_CreateObject();
    cJSON_AddStringToObject(root, "type", "room_state");
    cJSON_AddNumberToObject(root, "state", ctx->room_state);
    cJSON *members_arr = cJSON_CreateArray();
    for (int i = 0; i < ctx->member_count; i++) {
        cJSON_AddItemToArray(members_arr, cJSON_CreateString(ctx->members[i]));
    }
    cJSON_AddItemToObject(root, "members", members_arr);
    char *msg = cJSON_PrintUnformatted(root);
    ws_room_broadcast(ctx->room_id, msg);
    free(msg);
    cJSON_Delete(root);
}

// 从全局 room_list 同步成员列表到 RoomContext（兜底同步）
void sync_room_members_to_context(RoomContext *ctx) {
    if (!ctx) return;
    EnterCriticalSection(&room_list_lock);
    for (int i = 0; i < room_count; i++) {
        if (strcmp(room_list[i].room_id, ctx->room_id) == 0) {
            ctx->member_count = 0;
            for (int j = 0; j < room_list[i].member_count && ctx->member_count < MAX_PLAYERS; j++) {
                strncpy(ctx->members[ctx->member_count], room_list[i].members[j], 63);
                ctx->member_count++;
            }
            break;
        }
    }
    LeaveCriticalSection(&room_list_lock);
}

// ---------------------------- 数据库房间管理函数 ----------------------------
static void load_rooms_from_db(void) {
    sqlite3_stmt *stmt;
    const char *sql = "SELECT room_id, room_name, creator, max_players, current_players, status, script_name, notice, created_at, password FROM rooms";
    if (sqlite3_prepare_v2(g_db, sql, -1, &stmt, NULL) == SQLITE_OK) {
        EnterCriticalSection(&room_list_lock);
        room_count = 0;
        while (sqlite3_step(stmt) == SQLITE_ROW && room_count < MAX_ROOMS) {
            room_info_t *r = &room_list[room_count++];
            const char *col;
            col = (const char*)sqlite3_column_text(stmt, 0);
            if (col) strncpy(r->room_id, col, 63); else r->room_id[0] = '\0';
            col = (const char*)sqlite3_column_text(stmt, 1);
            if (col) strncpy(r->room_name, col, 127); else r->room_name[0] = '\0';
            col = (const char*)sqlite3_column_text(stmt, 2);
            if (col) strncpy(r->creator, col, 63); else r->creator[0] = '\0';
            r->max_players = sqlite3_column_int(stmt, 3);
            r->current_players = sqlite3_column_int(stmt, 4);
            r->status = sqlite3_column_int(stmt, 5);
            col = (const char*)sqlite3_column_text(stmt, 6);
            if (col) strncpy(r->script_name, col, 127); else r->script_name[0] = '\0';
            col = (const char*)sqlite3_column_text(stmt, 7);
            if (col) strncpy(r->notice, col, 511); else r->notice[0] = '\0';
            r->created_at = sqlite3_column_int(stmt, 8);
            col = (const char*)sqlite3_column_text(stmt, 9);
            if (col) strncpy(r->password, col, 63); else r->password[0] = '\0';
            r->member_count = 0;
        }
        LeaveCriticalSection(&room_list_lock);
        sqlite3_finalize(stmt);
    }

    // 从 room_state 表恢复成员列表（服务器重启后恢复）
    const char *state_sql = "SELECT room_id, state_json FROM room_state";
    if (sqlite3_prepare_v2(g_db, state_sql, -1, &stmt, NULL) == SQLITE_OK) {
        while (sqlite3_step(stmt) == SQLITE_ROW) {
            const char *rid = (const char*)sqlite3_column_text(stmt, 0);
            const char *json_str = (const char*)sqlite3_column_text(stmt, 1);
            if (!rid || !json_str) continue;
            cJSON *root = cJSON_Parse(json_str);
            if (!root) continue;
            cJSON *members_arr = cJSON_GetObjectItem(root, "members");
            if (members_arr && cJSON_IsArray(members_arr)) {
                int cnt = cJSON_GetArraySize(members_arr);
                if (cnt > 16) cnt = 16;
                EnterCriticalSection(&room_list_lock);
                for (int i = 0; i < room_count; i++) {
                    if (strcmp(room_list[i].room_id, rid) == 0) {
                        room_list[i].member_count = cnt;
                        room_list[i].current_players = cnt;
                        for (int j = 0; j < cnt; j++) {
                            cJSON *m = cJSON_GetArrayItem(members_arr, j);
                            if (m && cJSON_IsString(m)) {
                                strncpy(room_list[i].members[j], m->valuestring, 63);
                            }
                        }
                        break;
                    }
                }
                LeaveCriticalSection(&room_list_lock);
            }
            cJSON_Delete(root);
        }
        sqlite3_finalize(stmt);
        log_info("[RECOVERY] Restored member lists from room_state table");
    }
}

static void save_room_to_db(room_info_t *room) {
    sqlite3_stmt *stmt;
    const char *sql = "REPLACE INTO rooms (room_id, room_name, creator, max_players, current_players, status, script_name, notice, created_at, password) VALUES (?,?,?,?,?,?,?,?,?,?)";
    if (sqlite3_prepare_v2(g_db, sql, -1, &stmt, NULL) == SQLITE_OK) {
        sqlite3_bind_text(stmt, 1, room->room_id, -1, SQLITE_STATIC);
        sqlite3_bind_text(stmt, 2, room->room_name, -1, SQLITE_STATIC);
        sqlite3_bind_text(stmt, 3, room->creator, -1, SQLITE_STATIC);
        sqlite3_bind_int(stmt, 4, room->max_players);
        sqlite3_bind_int(stmt, 5, room->current_players);
        sqlite3_bind_int(stmt, 6, room->status);
        sqlite3_bind_text(stmt, 7, room->script_name, -1, SQLITE_STATIC);
        sqlite3_bind_text(stmt, 8, room->notice, -1, SQLITE_STATIC);
        sqlite3_bind_int(stmt, 9, room->created_at);
        sqlite3_bind_text(stmt, 10, room->password, -1, SQLITE_STATIC);
        sqlite3_step(stmt);
        sqlite3_finalize(stmt);
    }
}

// 房间客户端映射函数实现
static void add_client_to_room(int fd, const char *room_id) {
    if (!room_id) return;
    EnterCriticalSection(&room_clients_lock);
    room_clients_t *rc = NULL;
    for (int i = 0; i < room_clients_count; i++) {
        if (strcmp(room_clients[i].room_id, room_id) == 0) {
            rc = &room_clients[i];
            break;
        }
    }
    if (!rc && room_clients_count < MAX_ROOMS) {
        rc = &room_clients[room_clients_count++];
        strncpy(rc->room_id, room_id, 63);
        rc->count = 0;
    }
    if (rc) {
        for (int i = 0; i < rc->count; i++) {
            if (rc->fds[i] == fd) {
                LeaveCriticalSection(&room_clients_lock);
                return;
            }
        }
        if (rc->count < MAX_CLIENTS) {
            rc->fds[rc->count++] = fd;
        }
    }
    LeaveCriticalSection(&room_clients_lock);
}

static void remove_client_from_all_rooms(int fd) {
    EnterCriticalSection(&room_clients_lock);
    for (int i = 0; i < room_clients_count; i++) {
        room_clients_t *rc = &room_clients[i];
        for (int j = 0; j < rc->count; j++) {
            if (rc->fds[j] == fd) {
                memmove(&rc->fds[j], &rc->fds[j+1], (rc->count - j - 1) * sizeof(int));
                rc->count--;
                break;
            }
        }
    }
    LeaveCriticalSection(&room_clients_lock);
}

// ---------------------------- HTTP 请求解析 ----------------------------

// Parse Content-Length from HTTP headers, returns -1 if missing or invalid
static int parse_content_length(const char *buffer) {
    const char *cl = strstr(buffer, "Content-Length:");
    if (!cl) {
        cl = strstr(buffer, "content-length:");
        if (!cl) return -1;
    }
    cl += 15; // skip "Content-Length:"
    while (*cl == ' ' || *cl == '\t') cl++;
    return atoi(cl);
}

static int parse_http_request(const char *buffer, char *method, size_t method_size, char *path, size_t path_size) {
    const char *sp1 = strchr(buffer, ' ');
    if (!sp1) return -1;
    size_t method_len = sp1 - buffer;
    if (method_len >= method_size) return -1;
    memcpy(method, buffer, method_len);
    method[method_len] = '\0';

    const char *sp2 = strchr(sp1 + 1, ' ');
    if (!sp2) return -1;
    size_t path_len = sp2 - sp1 - 1;
    if (path_len >= path_size) return -1;
    memcpy(path, sp1 + 1, path_len);
    path[path_len] = '\0';

    return 0;
}

static int http_path_has_prefix(const char *path, const char *prefix) {
    size_t prefix_len = strlen(prefix);
    if (strlen(path) < prefix_len) return 0;
    if (strncmp(path, prefix, prefix_len) != 0) return 0;
    // 确保是路径段边界：要么恰好匹配，要么下一字符是 /
    return (path[prefix_len] == '\0' || path[prefix_len] == '/');
}

// ---------------------------- main ----------------------------
int main(void) {
    WSADATA wsa;
    if (WSAStartup(MAKEWORD(2,2), &wsa) != 0) {
        log_error("网络初始化失败");
        return 1;
    }

    srand((unsigned int)time(NULL));
    load_config("config.ini");

    // 初始化日志系统（必须在 ai_init 之前，否则 AI 初始化日志被吞掉）
    {
        const char *level_str = config_get_str("logging", "level", "INFO");
        int log_level = LOG_INFO;
        if (strcmp(level_str, "DEBUG") == 0) log_level = LOG_DEBUG;
        else if (strcmp(level_str, "WARN") == 0) log_level = LOG_WARN;
        else if (strcmp(level_str, "ERROR") == 0) log_level = LOG_ERROR;
        log_init(config_get_str("logging", "file", "logs/backend.log"),
                 log_level,
                 config_get_int("logging", "max_size_mb", 10));
    }

    ai_init();

    int server_port = config_get_int("server", "port", SERVER_PORT);

    InitializeCriticalSection(&client_fds_lock);
    InitializeCriticalSection(&room_list_lock);
    init_database();
    auth_init();
    load_rooms_from_db();
    InitializeCriticalSection(&queue_lock);
    InitializeCriticalSection(&room_clients_lock);
    shutdown_event = CreateEvent(NULL, TRUE, FALSE, NULL);
    queue_semaphore = CreateSemaphore(NULL, 0, QUEUE_SIZE, NULL);
    if (!queue_semaphore) {
        log_error("创建信号量失败");
        return 1;
    }

    HANDLE workers[WORKER_THREAD_COUNT];
    for (int i = 0; i < WORKER_THREAD_COUNT; i++) {
        workers[i] = CreateThread(NULL, 0, worker_thread, NULL, 0, NULL);
        if (!workers[i]) {
            log_error("创建工作线程失败");
            return 1;
        }
    }

    HANDLE heartbeat_thread = CreateThread(NULL, 0, heartbeat_worker, NULL, 0, NULL);
    if (!heartbeat_thread) {
        log_error("创建心跳线程失败");
    }

    int server_fd = socket(AF_INET, SOCK_STREAM, 0);
    if (server_fd == INVALID_SOCKET) {
        log_error("Socket创建失败");
        WSACleanup();
        return 1;
    }

    struct sockaddr_in addr = {0};
    addr.sin_family = AF_INET;
    addr.sin_port = htons(server_port);
    addr.sin_addr.s_addr = INADDR_ANY;

    if (bind(server_fd, (struct sockaddr*)&addr, sizeof(addr)) == SOCKET_ERROR) {
        log_error("端口绑定失败");
        closesocket(server_fd);
        WSACleanup();
        return 1;
    }

    listen(server_fd, SOMAXCONN);
    log_info("COC AI 跑团后端启动成功！多线程模式，工作线程数: %d", WORKER_THREAD_COUNT);
    log_info("ws://localhost:%d", server_port);
    log_info("=========================================");

    while (server_running) {
        fd_set read_fds;
        FD_ZERO(&read_fds);
        FD_SET(server_fd, &read_fds);
        int max_fd = server_fd;

        EnterCriticalSection(&client_fds_lock);
        for (int i = 0; i < MAX_CLIENTS; i++) {
            if (client_fds[i] > 0) {
                FD_SET(client_fds[i], &read_fds);
                if (client_fds[i] > max_fd) max_fd = client_fds[i];
            }
        }
        LeaveCriticalSection(&client_fds_lock);

        struct timeval tv = {0, 100000};
        int ret = select(max_fd + 1, &read_fds, NULL, NULL, &tv);
        if (ret < 0) break;

        if (FD_ISSET(server_fd, &read_fds)) {
            int client = accept(server_fd, NULL, NULL);
            if (client != INVALID_SOCKET) {
                EnterCriticalSection(&client_fds_lock);
                for (int i = 0; i < MAX_CLIENTS; i++) {
                    if (client_fds[i] == 0) {
                        client_fds[i] = client;
                        client_last_activity[i] = time(NULL);
                        log_info("新客户端连接成功, fd=%d", client);
                        break;
                    }
                }
                LeaveCriticalSection(&client_fds_lock);
            }
        }

        EnterCriticalSection(&client_fds_lock);
        int active_fds[MAX_CLIENTS];
        int active_count = 0;
        for (int i = 0; i < MAX_CLIENTS; i++) {
            if (client_fds[i] > 0 && FD_ISSET(client_fds[i], &read_fds)) {
                active_fds[active_count++] = client_fds[i];
            }
        }
        LeaveCriticalSection(&client_fds_lock);

        for (int idx = 0; idx < active_count; idx++) {
            int fd = active_fds[idx];
            unsigned char buffer[BUFFER_SIZE] = {0};
            int recv_len = recv(fd, (char*)buffer, BUFFER_SIZE, 0);

            if (recv_len <= 0) {
                closesocket(fd);
                EnterCriticalSection(&client_fds_lock);
                for (int i = 0; i < MAX_CLIENTS; i++) {
                    if (client_fds[i] == fd) {
                        client_fds[i] = 0;
                        client_last_activity[i] = 0;
                        break;
                    }
                }
                LeaveCriticalSection(&client_fds_lock);
                remove_client_from_all_rooms(fd);
                log_debug("客户端断开连接, fd=%d", fd);
                continue;
            }

            // Mark activity on successful receive
            EnterCriticalSection(&client_fds_lock);
            for (int i = 0; i < MAX_CLIENTS; i++) {
                if (client_fds[i] == fd) {
                    client_last_activity[i] = time(NULL);
                    break;
                }
            }
            LeaveCriticalSection(&client_fds_lock);

            // 解析 HTTP 请求行
            char method[8] = "", path[256] = "";
            int is_http = (parse_http_request((char*)buffer, method, sizeof(method), path, sizeof(path)) == 0);

            if (is_http && strcmp(method, "OPTIONS") == 0) {
                const char resp[] = "HTTP/1.1 204 No Content\r\nAccess-Control-Allow-Origin: *\r\nAccess-Control-Allow-Methods: GET,POST,OPTIONS\r\nAccess-Control-Allow-Headers: Content-Type\r\n\r\n";
                send(fd, resp, strlen(resp), 0);
                continue;
            }

            if (strstr((char*)buffer, "Upgrade: websocket")) {
                if (websocket_handshake(fd, (char*)buffer)) {
                    log_info("WebSocket握手成功, fd=%d", fd);
                } else {
                    closesocket(fd);
                    EnterCriticalSection(&client_fds_lock);
                    for (int i = 0; i < MAX_CLIENTS; i++) {
                        if (client_fds[i] == fd) {
                            client_fds[i] = 0;
                            break;
                        }
                    }
                    LeaveCriticalSection(&client_fds_lock);
                    log_warn("WebSocket握手失败");
                }
                continue;
            }

            if (is_http) {
                char *body_start = strstr((char*)buffer, "\r\n\r\n");
                char *body = body_start ? body_start + 4 : NULL;

                // Request body size limit (413 Payload Too Large)
                char *full_body_buf = NULL;
                if (strcmp(method, "POST") == 0 && body) {
                    int content_length = parse_content_length((char*)buffer);
                    // module/analyze gets a larger limit (512KB)
                    int body_limit = (strcmp(path, "/api/module/analyze") == 0)
                        ? 524288 : MAX_BODY_SIZE;
                    if (content_length > body_limit) {
                        send_http_response(fd, "413 Payload Too Large",
                            "{\"error\":\"request body too large\"}");
                        continue;
                    }
                    // Multi-recv: read full body if it spans TCP segments
                    if (content_length > 0 && content_length <= body_limit) {
                        int header_size = (int)(body - (char*)buffer);
                        int already_received = recv_len - header_size;
                        if (already_received < content_length) {
                            full_body_buf = (char*)malloc(content_length + 1);
                            if (full_body_buf) {
                                memcpy(full_body_buf, body, already_received);
                                int total = already_received;
                                while (total < content_length) {
                                    int r = recv(fd, full_body_buf + total,
                                                 content_length - total, 0);
                                    if (r <= 0) break;
                                    total += r;
                                }
                                full_body_buf[total] = '\0';
                                body = full_body_buf;
                            }
                        }
                    }
                }

                if (strcmp(method, "POST") == 0 && http_path_has_prefix(path, "/api/room/") && strstr(path, "/module")) {
                    if (body) handle_module_upload(fd, path, body);
                    else send_http_response(fd, "400", "{\"error\":\"no body\"}");
                } else if (strcmp(method, "POST") == 0 && strcmp(path, "/api/room/create") == 0) {
                    if (body) handle_create_room(fd, body);
                    else send_http_response(fd, "400", "{\"error\":\"no body\"}");
                } else if (strcmp(method, "GET") == 0 && strcmp(path, "/api/room/list") == 0) {
                    handle_room_list(fd);
                } else if (strcmp(method, "POST") == 0 && strcmp(path, "/api/room/join") == 0) {
                    if (body) handle_join_room(fd, body);
                    else send_http_response(fd, "400", "{\"error\":\"no body\"}");
                } else if (strcmp(method, "POST") == 0 && strcmp(path, "/api/room/delete") == 0) {
                    if (body) handle_delete_room(fd, body);
                    else send_http_response(fd, "400", "{\"error\":\"no body\"}");
                } else if (strcmp(method, "POST") == 0 && strcmp(path, "/api/auth/register") == 0) {
                    if (body) handle_auth_register(fd, body);
                    else send_http_response(fd, "400", "{\"error\":\"no body\"}");
                } else if (strcmp(method, "POST") == 0 && strcmp(path, "/api/auth/login") == 0) {
                    if (body) handle_auth_login(fd, body);
                    else send_http_response(fd, "400", "{\"error\":\"no body\"}");
                } else if (strcmp(method, "POST") == 0 && strcmp(path, "/api/auth/verify") == 0) {
                    if (body) handle_auth_verify(fd, body);
                    else send_http_response(fd, "400", "{\"error\":\"no body\"}");
                } else if (strcmp(method, "POST") == 0 && strcmp(path, "/api/auth/change-password") == 0) {
                    if (body) handle_auth_change_password(fd, body);
                    else send_http_response(fd, "400", "{\"error\":\"no body\"}");
                } else if (strcmp(method, "POST") == 0 && strcmp(path, "/api/character/portrait") == 0) {
                    if (body) handle_portrait_upload(fd, body);
                    else send_http_response(fd, "400", "{\"error\":\"no body\"}");
                } else if (strcmp(method, "POST") == 0 && strcmp(path, "/api/module/analyze") == 0) {
                    if (body) handle_module_analyze(fd, body);
                    else send_http_response(fd, "400", "{\"error\":\"no body\"}");
                } else if (strcmp(method, "GET") == 0 && strncmp(path, "/portraits/", 11) == 0) {
                    serve_portrait_file(fd, path);
                } else if (strcmp(method, "GET") == 0 && strcmp(path, "/api/health") == 0) {
                    send_http_response(fd, "200", "{\"status\":\"ok\"}");
                } else {
                    send_http_response(fd, "404", "{\"error\":\"not found\"}");
                }
                if (full_body_buf) free(full_body_buf);
                continue;
            }

            // 处理 WebSocket 控制帧
            if (handle_ws_control_frame(fd, buffer, recv_len)) {
                // 客户端发送了 close 帧，关闭连接
                closesocket(fd);
                EnterCriticalSection(&client_fds_lock);
                for (int i = 0; i < MAX_CLIENTS; i++) {
                    if (client_fds[i] == fd) {
                        client_fds[i] = 0;
                        break;
                    }
                }
                LeaveCriticalSection(&client_fds_lock);
                remove_client_from_all_rooms(fd);
                continue;
            }

            char *msg = websocket_decode(buffer, recv_len);
            if (!msg) continue;

            char room_id[64] = "default_room";
            char sender[64] = "player";
            cJSON *root = cJSON_Parse(msg);
            if (root) {
                cJSON *room_id_obj = cJSON_GetObjectItem(root, "roomId");
                if (room_id_obj && cJSON_IsString(room_id_obj)) {
                    strncpy(room_id, room_id_obj->valuestring, sizeof(room_id)-1);
                }
                cJSON *sender_obj = cJSON_GetObjectItem(root, "sender");
                if (sender_obj && cJSON_IsString(sender_obj)) {
                    strncpy(sender, sender_obj->valuestring, sizeof(sender)-1);
                }
                cJSON_Delete(root);
            }

            task_t task;
            task.client_fd = fd;
            task.msg = strdup(msg);
            strncpy(task.room_id, room_id, sizeof(task.room_id)-1);
            strncpy(task.sender, sender, sizeof(task.sender)-1);
            add_task(&task);
            free(msg);
        }
    }

    SetEvent(shutdown_event);
    WaitForMultipleObjects(WORKER_THREAD_COUNT, workers, TRUE, 5000);
    WaitForSingleObject(heartbeat_thread, 3000);
    for (int i = 0; i < WORKER_THREAD_COUNT; i++) {
        CloseHandle(workers[i]);
    }
    CloseHandle(heartbeat_thread);
    CloseHandle(shutdown_event);
    CloseHandle(queue_semaphore);
    DeleteCriticalSection(&queue_lock);
    DeleteCriticalSection(&client_fds_lock);
    DeleteCriticalSection(&room_clients_lock);
    closesocket(server_fd);
    WSACleanup();
    return 0;
}
