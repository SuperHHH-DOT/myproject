#ifndef ROOM_CONTEXT_H
#define ROOM_CONTEXT_H

#include "sqlite3.h"

#define MAX_HISTORY 50
#define MAX_PLAYERS 8
#define MAX_MODULE_CHUNKS 20

// Phase D: 场景状态
typedef struct {
    char tags[512];               // 逗号分隔标签: "horror,combat,investigation"
    char discovered_clues[4096];  // 已发现线索（换行分隔）
    char active_npcs[1024];       // 活跃 NPC（逗号分隔）
    char location[256];           // 当前地点
    char plot_flags[2048];        // 剧情标记 JSON
    // Phase 11D: 游戏内时间
    int game_day;                 // 游戏内日期 (1-31)
    int game_hour;                // 游戏内小时 (0-23)
    char game_date_str[64];       // 游戏内日期字符串 "1925-10-15"
} SceneState;

typedef struct {
    char player_id[64];
    char character_json[4096];
    int hp, max_hp;
    int san, max_san;
    char temp_buff[256];
    char temp_debuff[256];
    // Phase 11C: 理智状态
    int insanity_state;       // 0=正常, 1=疯狂发作, 2=临时疯狂, 3=长期疯狂
    int san_loss_this_scene;  // 当前场景累计理智损失
} PlayerState;

typedef struct {
    char room_id[64];
    char password[64];
    char module_text[16384];
    PlayerState players[MAX_PLAYERS];
    int player_count;
    char chat_history[MAX_HISTORY][2048];
    int history_start;
    int history_count;
    int dirty;          // 标记是否有未保存的更改

    // ========== 新增：房间状态与成员列表（权威后端） ==========
    int room_state;                 // 0 = waiting, 1 = playing
    char members[MAX_PLAYERS][64];  // 成员用户名列表（与 players 同步）
    int member_count;               // 实际成员数量
    // =======================================================

    // Phase D: 场景状态
    SceneState scene;
} RoomContext;

// Phase D: 场景状态辅助函数
void scene_init(SceneState *s);
void scene_set_tag(SceneState *s, const char *tags);
int scene_has_tag(const SceneState *s, const char *tag);
void scene_add_clue(SceneState *s, const char *clue_name, const char *desc);
void scene_set_location(SceneState *s, const char *location);
void scene_set_plot_flag(SceneState *s, const char *key, const char *value);
const char* scene_get_plot_flag(const SceneState *s, const char *key);

// Phase D: 模组文本分块（简易 RAG）
typedef struct {
    char text[4096];
    char keywords[512];
} ModuleChunk;
int module_chunk_split(const char *module_text, ModuleChunk *chunks, int max_chunks);
int module_chunk_search(const ModuleChunk *chunks, int chunk_count,
                        const SceneState *scene, int *indices, int top_n);

// 数据库全局句柄（供外部使用房间管理）
extern sqlite3 *g_db;

// 房间上下文管理
RoomContext* get_room_context(const char* room_id);
void save_room_context(RoomContext* ctx);
void add_chat_to_history(RoomContext* ctx, const char* sender, const char* content);
PlayerState* find_player(RoomContext* ctx, const char* player_id);
void update_player_from_json(RoomContext* ctx, const char* player_id, const char* json);
void free_room_context(RoomContext* ctx);

// 数据库初始化（必须在 main 中调用）
void init_database(void);

// 房间管理辅助函数（供 simple_backend.c 使用）
void db_save_room(const char *room_id, const char *room_name, const char *creator,
                  int max_players, int current_players, int status,
                  const char *script_name, const char *notice, int created_at);
int db_get_room_count(void);
int db_load_all_rooms(void (*callback)(const char *room_id, const char *room_name,
                                       const char *creator, int max_players, int current_players,
                                       int status, const char *script_name, const char *notice,
                                       int created_at));

// ========== 新增：房间状态与成员管理的辅助函数 ==========
void set_room_state(RoomContext* ctx, int new_state);          // 修改房间状态并标记 dirty
void add_member(RoomContext* ctx, const char* username);       // 添加成员
void remove_member(RoomContext* ctx, const char* username);    // 移除成员
int is_member(RoomContext* ctx, const char* username);         // 判断是否已存在
// 广播房间完整状态（需在 simple_backend.c 中实现，因为依赖 ws_room_broadcast）
void broadcast_room_state(RoomContext* ctx);
// =======================================================
// 同步房间成员列表（从全局 room_list 填充到 RoomContext）
void sync_room_members_to_context(RoomContext *ctx);

#endif