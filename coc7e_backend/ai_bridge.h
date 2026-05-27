#ifndef AI_BRIDGE_H
#define AI_BRIDGE_H

#include <stddef.h>
#include "room_context.h"

// ===================== Phase 10: 结构化工具调用 =====================
#define MAX_AI_ACTIONS 8
#define AI_ACTION_NAMES_COUNT 10

typedef enum {
    AI_ACT_REQUEST_CHECK = 0,    // 请求技能检定
    AI_ACT_REQUEST_SAN_CHECK,    // 请求理智检定
    AI_ACT_DEAL_DAMAGE,          // 造成伤害
    AI_ACT_APPLY_BUFF,           // 添加增益
    AI_ACT_APPLY_DEBUFF,         // 添加减益
    AI_ACT_NARRATE,              // 纯叙事（兜底工具）
    AI_ACT_REVEAL_CLUE,          // 揭示线索
    AI_ACT_SET_SCENE_TAGS,       // 设置场景标签
    AI_ACT_END_SCENE,            // 切换场景
    AI_ACT_NPC_DIALOGUE          // NPC 对话扮演
} AiActionType;

extern const char *AI_ACTION_NAMES[];

// 单个工具调用
typedef struct {
    AiActionType type;
    char target[64];          // 目标玩家名
    char skill_name[128];     // 技能名
    char difficulty[32];      // regular / hard / extreme
    char reason[256];         // 原因简述
    char text[2048];          // 叙事文本 / 过渡文本
    int value1;               // san_loss_on_fail / damage 等
    int value2;               // san_loss_on_success 等
    char extra1[256];         // buff_name / debuff_name / clue_name
    char extra2[512];         // effect / clue_description
    char tags[512];           // 场景标签（逗号分隔）
    char damage_dice[32];     // 伤害骰表达式
    char damage_type[64];     // 伤害类型
} AiAction;

// 解析后的 AI 响应
typedef struct {
    AiAction actions[MAX_AI_ACTIONS];
    int action_count;
    int parse_success;           // 1 = JSON 解析成功, 0 = fallback 旧标记
    char fallback_text[4096];    // 原始文本，供 fallback 使用
} AiResponse;

// 原有接口
int ai_init(void);
int ai_handle_module_received(const char *room_id, const char *module_text, char *out, size_t out_size);

// Phase 10 新增
void build_tool_call_prompt(const char *sender, const char *message,
                            const char *module_text, const char *history,
                            const char *all_players_context,
                            char *prompt, size_t prompt_size);
int parse_ai_actions(const char *ai_reply, AiResponse *out);
int ai_narrate_results(const char *room_id, const char *sender,
                       const char *action_results, const char *scene_context,
                       char *out, size_t out_size);
int ai_call_api(const char *prompt, char *out, size_t out_size);
int ai_is_available(void);

// Phase D: 构建带场景上下文的叙事 prompt
void build_narration_context(const SceneState *scene, const ModuleChunk *chunks,
                             int chunk_count, char *out, size_t out_size);

// 旧接口保留（内部会调用新管线，失败时 fallback）
int ai_generate_reply(const char *room_id, const char *sender,
                      const char *message, const char *character_json,
                      char *out, size_t out_size);

#endif // AI_BRIDGE_H