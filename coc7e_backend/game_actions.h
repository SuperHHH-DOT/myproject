#ifndef GAME_ACTIONS_H
#define GAME_ACTIONS_H

#include "ai_bridge.h"

// 单次动作执行结果
typedef struct {
    int roll;           // d100 掷骰结果（0 表示无需掷骰）
    int target;         // 目标值（0 表示无需检定）
    int success;        // 1=成功, 0=失败, -1=无需判定
    int hp_change;      // HP 变化量
    int san_change;     // SAN 变化量
    char desc[512];     // 人类可读的结果描述
} ActionResult;

// 可变的游戏状态（Phase D 会迁移到 RoomContext）
typedef struct {
    // 当前行动玩家状态
    char player_name[64];
    int hp, max_hp;
    int san, max_san;
    char buff[256];
    char debuff[256];
    // 场景状态
    char scene_tags[512];       // 逗号分隔的场景标签
    char clues[2048];           // 已发现的线索（换行分隔）
    char location[128];         // 当前地点
    // 角色卡技能 JSON（用于技能值查找）
    char skills_json[4096];
    // Phase 11C: 理智状态追踪
    int insanity_state;         // 0=正常, 1=疯狂发作中, 2=临时疯狂, 3=长期疯狂
    char madness_desc[256];     // 疯狂症状描述
    int san_loss_this_scene;    // 当前场景累计理智损失（用于触发阈值）
} GameState;

// 初始化游戏状态
void game_state_init(GameState *gs, const char *player_name);

// 校验单个动作（0=通过, -1=失败并将错误写入 err_out）
int validate_action(const AiAction *action, const GameState *gs,
                    char *err_out, size_t err_size);

// 执行单个已校验的动作
int execute_action(const AiAction *action, GameState *gs,
                   ActionResult *result);

// 批量执行 AiResponse 中的所有动作，生成 Stage 2 摘要
int execute_actions(const AiResponse *response, GameState *gs,
                    ActionResult *results, int max_results,
                    int *result_count,
                    char *summary_out, size_t summary_size);

#endif // GAME_ACTIONS_H
