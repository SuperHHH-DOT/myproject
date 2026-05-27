#include "game_actions.h"
#include "cJSON.h"
#include <stdio.h>
#include <stdlib.h>
#include <string.h>
#include <ctype.h>
#include <time.h>

// ===================== 初始化 =====================
void game_state_init(GameState *gs, const char *player_name) {
    memset(gs, 0, sizeof(GameState));
    if (player_name) strncpy(gs->player_name, player_name, 63);
    gs->hp = 10; gs->max_hp = 10;
    gs->san = 50; gs->max_san = 50;
    gs->insanity_state = 0;
    gs->san_loss_this_scene = 0;
}


// ===================== 从 skills JSON 中查找技能值 =====================
static int find_skill_value(const char *skills_json, const char *skill_name) {
    if (!skills_json || !skill_name) return 0;
    cJSON *root = cJSON_Parse(skills_json);
    if (!root) return 0;

    int value = 0;
    // 尝试直接 key 查找
    cJSON *item = cJSON_GetObjectItem(root, skill_name);
    if (item && cJSON_IsNumber(item)) {
        value = item->valueint;
    }
    // 尝试 lower case 匹配
    if (value == 0) {
        char lower[128];
        strncpy(lower, skill_name, 127); lower[127] = '\0';
        for (char *p = lower; *p; p++) *p = (char)tolower((unsigned char)*p);
        // 遍历所有 key 查找匹配
        cJSON *child = root->child;
        while (child) {
            char key_lower[128];
            strncpy(key_lower, child->string, 127); key_lower[127] = '\0';
            for (char *p = key_lower; *p; p++) *p = (char)tolower((unsigned char)*p);
            if (strcmp(key_lower, lower) == 0 && cJSON_IsNumber(child)) {
                value = child->valueint;
                break;
            }
            child = child->next;
        }
    }
    cJSON_Delete(root);
    return value;
}

// ===================== COC 基础属性映射（技能值回退） =====================
static int get_base_attribute(const char *skill_name, const GameState *gs) {
    // 简化版：常用技能→基础属性映射
    // 实际值需要从角色卡获取，这里返回默认 COC 属性值
    // Phase D 将从完整角色卡 JSON 中提取
    struct { const char *skill; int value; } defaults[] = {
        {"力量", 50}, {"体型", 50}, {"敏捷", 50}, {"外貌", 50},
        {"智力", 50}, {"意志", 50}, {"教育", 50}, {"幸运", 50},
        {"体质", 50}, {"力量", 50},
        {"侦查", 25}, {"聆听", 20}, {"图书馆", 20}, {"图书馆使用", 20},
        {"潜行", 20}, {"格斗", 25}, {"闪避", 25}, {"急救", 30},
        {"心理学", 10}, {"话术", 5}, {"说服", 10}, {"恐吓", 15},
        {"魅惑", 15}, {"攀爬", 20}, {"游泳", 20}, {"跳跃", 20},
        {"投掷", 20}, {"手枪", 20}, {"步枪", 20}, {"冲锋枪", 15},
        {"驾驶", 20}, {"机械维修", 10}, {"电气维修", 10},
        {"锁匠", 1}, {"爆破", 1}, {"电脑使用", 5},
        {"神秘学", 5}, {"克苏鲁神话", 0}, {"历史", 5}, {"考古学", 1},
        {"人类学", 1}, {"生物学", 1}, {"化学", 1}, {"地质学", 1},
        {"法律", 5}, {"医学", 1}, {"自然史", 10}, {"药学", 1},
        {"物理学", 1}, {"精神分析", 1},
        {NULL, 0}
    };
    for (int i = 0; defaults[i].skill; i++) {
        if (strcmp(skill_name, defaults[i].skill) == 0)
            return defaults[i].value;
    }
    return 0;
}

// ===================== 骰子解析与掷骰 =====================
static int parse_dice_roll(const char *dice_expr) {
    // 支持格式: "1d6", "2d10", "3d6+2", "1d100"
    if (!dice_expr || !dice_expr[0]) return 0;
    int count = 1, sides = 6, bonus = 0;
    const char *p = dice_expr;
    // 解析数量
    if (*p >= '0' && *p <= '9') {
        count = atoi(p);
        while (*p >= '0' && *p <= '9') p++;
    }
    if (*p == 'd' || *p == 'D') {
        p++;
        sides = atoi(p);
        while (*p >= '0' && *p <= '9') p++;
    }
    if (*p == '+') {
        p++;
        bonus = atoi(p);
    }
    if (*p == '-') {
        p++;
        bonus = -atoi(p);
    }
    if (sides <= 0) sides = 6;
    if (count <= 0) count = 1;
    if (count > 100) count = 100;
    int total = 0;
    for (int i = 0; i < count; i++) {
        total += (rand() % sides) + 1;
    }
    return total + bonus;
}

static int roll_d100(void) {
    return (rand() % 100) + 1;
}

// Phase 11B: 奖励骰/惩罚骰 — 掷两个十面骰取优/取劣
static int roll_d100_with_bp(int bonus_dice, int penalty_dice) {
    int units = (rand() % 10);       // 个位数 0-9
    int tens = (rand() % 10);        // 十位数 0-9 (主)
    int result = (tens * 10) + units + 1;  // 1-100

    // 取所有额外十位骰
    int all_tens[5] = {tens};  // 最多 1 主 + 2 奖励 + 2 惩罚 = 5
    int all_count = 1;

    for (int i = 0; i < bonus_dice && all_count < 5; i++)
        all_tens[all_count++] = rand() % 10;

    for (int i = 0; i < penalty_dice && all_count < 5; i++)
        all_tens[all_count++] = rand() % 10;

    if (bonus_dice > 0 && penalty_dice == 0) {
        // 奖励骰：取最低十位数
        int best = all_tens[0];
        for (int i = 1; i < all_count; i++)
            if (all_tens[i] < best) best = all_tens[i];
        result = (best * 10) + units + 1;
    } else if (penalty_dice > 0 && bonus_dice == 0) {
        // 惩罚骰：取最高十位数
        int worst = all_tens[0];
        for (int i = 1; i < all_count; i++)
            if (all_tens[i] > worst) worst = all_tens[i];
        result = (worst * 10) + units + 1;
    }
    // bonus 和 penalty 同时存在则互相抵消（取主骰，即默认）

    if (result < 1) result = 1;
    if (result > 100) result = 100;
    return result;
}

// ===================== 校验 =====================
int validate_action(const AiAction *action, const GameState *gs,
                    char *err_out, size_t err_size) {
    if (!action || !gs) { snprintf(err_out, err_size, "参数为空"); return -1; }
    err_out[0] = '\0';

    switch (action->type) {
    case AI_ACT_REQUEST_CHECK: {
        if (!action->skill_name[0]) {
            snprintf(err_out, err_size, "request_check 缺少 skill_name");
            return -1;
        }
        const char *diff = action->difficulty;
        if (diff[0] && strcmp(diff, "regular") != 0 && strcmp(diff, "hard") != 0
            && strcmp(diff, "extreme") != 0) {
            snprintf(err_out, err_size, "无效的难度: %s (应为 regular/hard/extreme)", diff);
            return -1;
        }
        // 检查技能值是否存在
        int sv = find_skill_value(gs->skills_json, action->skill_name);
        if (sv == 0) sv = get_base_attribute(action->skill_name, gs);
        if (sv == 0) {
            // 不阻塞，允许 AI 请求非标准技能检定（如特定COC模组自定义技能）
            // 兜底值: 50 (类似属性检定)
        }
        return 0;
    }
    case AI_ACT_REQUEST_SAN_CHECK: {
        if (action->value1 < 0) {
            snprintf(err_out, err_size, "san_loss_on_fail 不能为负数");
            return -1;
        }
        // safe_zone 场景拒绝 SAN check（简化版，D 阶段完善）
        if (gs->scene_tags[0] && strstr(gs->scene_tags, "safe_zone")) {
            snprintf(err_out, err_size, "safe_zone 场景不允许理智检定");
            return -1;
        }
        return 0;
    }
    case AI_ACT_DEAL_DAMAGE: {
        if (!action->damage_dice[0]) {
            snprintf(err_out, err_size, "deal_damage 缺少 damage_dice");
            return -1;
        }
        // 简单格式校验: 必须包含 'd'
        if (!strchr(action->damage_dice, 'd') && !strchr(action->damage_dice, 'D')) {
            snprintf(err_out, err_size, "无效骰子表达式: %s", action->damage_dice);
            return -1;
        }
        return 0;
    }
    case AI_ACT_APPLY_BUFF:
        if (!action->extra1[0]) {
            snprintf(err_out, err_size, "apply_buff 缺少 buff_name");
            return -1;
        }
        return 0;
    case AI_ACT_APPLY_DEBUFF:
        if (!action->extra1[0]) {
            snprintf(err_out, err_size, "apply_debuff 缺少 debuff_name");
            return -1;
        }
        return 0;
    case AI_ACT_NARRATE:
    case AI_ACT_REVEAL_CLUE:
    case AI_ACT_SET_SCENE_TAGS:
    case AI_ACT_END_SCENE:
    case AI_ACT_NPC_DIALOGUE:
        return 0;  // 这些类型不需要特殊校验
    default:
        snprintf(err_out, err_size, "未知动作类型: %d", (int)action->type);
        return -1;
    }
}

// ===================== 执行 =====================
int execute_action(const AiAction *action, GameState *gs, ActionResult *result) {
    if (!action || !gs || !result) return -1;
    memset(result, 0, sizeof(ActionResult));
    result->success = -1;  // 默认无判定

    switch (action->type) {
    case AI_ACT_REQUEST_CHECK: {
        int skill = find_skill_value(gs->skills_json, action->skill_name);
        if (skill == 0) skill = get_base_attribute(action->skill_name, gs);
        if (skill == 0) skill = 50;  // 兜底
        result->target = skill;
        // 应用难度修正
        if (strcmp(action->difficulty, "hard") == 0)
            result->target = skill / 2;
        else if (strcmp(action->difficulty, "extreme") == 0)
            result->target = skill / 5;
        // Phase 11B: 奖励骰/惩罚骰
        int bd = action->value1 > 0 ? action->value1 : 0;
        int pd = action->value2 > 0 ? action->value2 : 0;
        if (bd > 0 || pd > 0)
            result->roll = roll_d100_with_bp(bd, pd);
        else
            result->roll = roll_d100();
        result->success = (result->roll <= result->target) ? 1 : 0;
        if (result->roll == 1) result->success = 1;   // 大成功
        if (result->roll == 100) result->success = 0;  // 大失败
        // 描述中加入奖励/惩罚骰标记
        char bp_mark[32] = {0};
        if (bd > 0) snprintf(bp_mark, sizeof(bp_mark), " [%d奖励骰]", bd);
        else if (pd > 0) snprintf(bp_mark, sizeof(bp_mark), " [%d惩罚骰]", pd);
        snprintf(result->desc, sizeof(result->desc),
            "%s检定%s %d/%d %s",
            action->skill_name, bp_mark, result->roll, result->target,
            result->success ? "成功" : "失败");
        break;
    }
    case AI_ACT_REQUEST_SAN_CHECK: {
        result->target = gs->san;
        result->roll = roll_d100();
        result->success = (result->roll <= result->target) ? 1 : 0;
        if (result->success) {
            result->san_change = -action->value2;  // 成功损失 value2
        } else {
            result->san_change = -action->value1;  // 失败损失 value1
        }
        gs->san += result->san_change;
        if (gs->san < 0) gs->san = 0;
        if (gs->san > gs->max_san) gs->san = gs->max_san;

        // Phase 11C: 追踪场景累计理智损失
        gs->san_loss_this_scene += (result->san_change < 0 ? -result->san_change : 0);

        // Phase 11C: 疯狂发作检测 — 单次损失 >= 5
        int loss = result->san_change < 0 ? -result->san_change : 0;
        int triggered_bout = 0;
        if (loss >= 5 || gs->insanity_state == 1) {
            triggered_bout = 1;
            if (gs->insanity_state == 0) {
                gs->insanity_state = 1;  // 疯狂发作
            }
        }
        // Phase 11C: 长期疯狂检测 — SAN 归零
        if (gs->san <= 0 && gs->insanity_state < 3) {
            gs->insanity_state = 3;  // 长期疯狂
            strncpy(gs->madness_desc, "SAN归零，陷入长期疯狂", sizeof(gs->madness_desc) - 1);
        }

        char madness_note[128] = {0};
        if (triggered_bout && gs->insanity_state == 1 && loss >= 5)
            snprintf(madness_note, sizeof(madness_note),
                " [疯狂发作! 需进行智力检定以决定是否陷入临时疯狂]");
        else if (gs->insanity_state == 3)
            snprintf(madness_note, sizeof(madness_note),
                " [长期疯狂: %s]", gs->madness_desc);

        snprintf(result->desc, sizeof(result->desc),
            "理智检定 %d/%d %s (SAN %+d, 当前 %d)%s",
            result->roll, result->target,
            result->success ? "成功" : "失败",
            result->san_change, gs->san, madness_note);
        break;
    }
    case AI_ACT_DEAL_DAMAGE: {
        int dmg = parse_dice_roll(action->damage_dice);
        int armor = 0;  // Phase D: 从装备获取护甲
        int actual = dmg - armor;
        if (actual < 0) actual = 0;
        result->hp_change = -actual;
        gs->hp += result->hp_change;
        if (gs->hp < 0) gs->hp = 0;
        if (gs->hp > gs->max_hp) gs->hp = gs->max_hp;
        snprintf(result->desc, sizeof(result->desc),
            "受到 %d 点%s伤害 (%s: %d - %d 护甲), HP 当前 %d/%d",
            actual, action->damage_type[0] ? action->damage_type : "",
            action->damage_dice, dmg, armor, gs->hp, gs->max_hp);
        break;
    }
    case AI_ACT_APPLY_BUFF: {
        char new_buff[256];
        if (gs->buff[0]) {
            snprintf(new_buff, sizeof(new_buff), "%s, %s", gs->buff, action->extra1);
        } else {
            strncpy(new_buff, action->extra1, sizeof(new_buff) - 1);
        }
        strncpy(gs->buff, new_buff, sizeof(gs->buff) - 1);
        snprintf(result->desc, sizeof(result->desc), "获得增益: %s", action->extra1);
        break;
    }
    case AI_ACT_APPLY_DEBUFF: {
        char new_debuff[256];
        if (gs->debuff[0]) {
            snprintf(new_debuff, sizeof(new_debuff), "%s, %s", gs->debuff, action->extra1);
        } else {
            strncpy(new_debuff, action->extra1, sizeof(new_debuff) - 1);
        }
        strncpy(gs->debuff, new_debuff, sizeof(gs->debuff) - 1);
        snprintf(result->desc, sizeof(result->desc), "获得减益: %s", action->extra1);
        break;
    }
    case AI_ACT_NARRATE: {
        strncpy(result->desc, action->text, sizeof(result->desc) - 1);
        break;
    }
    case AI_ACT_REVEAL_CLUE: {
        size_t cur = strlen(gs->clues);
        if (cur > 0 && cur < sizeof(gs->clues) - 2) {
            gs->clues[cur] = '\n'; cur++;
        }
        snprintf(gs->clues + cur, sizeof(gs->clues) - cur - 1,
            "[%s] %s", action->extra1, action->extra2);
        snprintf(result->desc, sizeof(result->desc), "发现线索: %s", action->extra1);
        break;
    }
    case AI_ACT_SET_SCENE_TAGS: {
        strncpy(gs->scene_tags, action->tags, sizeof(gs->scene_tags) - 1);
        snprintf(result->desc, sizeof(result->desc), "场景标签更新: %s",
            action->tags[0] ? action->tags : "无");
        break;
    }
    case AI_ACT_END_SCENE: {
        gs->scene_tags[0] = '\0';  // 清除场景标签
        snprintf(result->desc, sizeof(result->desc), "场景切换: %s",
            action->text[0] ? action->text : "进入新场景");
        break;
    }
    case AI_ACT_NPC_DIALOGUE: {
        snprintf(result->desc, sizeof(result->desc),
            "[%s]%s: \"%s\"",
            action->extra2[0] ? action->extra2 : "",
            action->extra1,
            action->text);
        break;
    }
    default:
        snprintf(result->desc, sizeof(result->desc), "未知动作: %d", (int)action->type);
        return -1;
    }
    return 0;
}

// ===================== 批量执行 =====================
int execute_actions(const AiResponse *response, GameState *gs,
                    ActionResult *results, int max_results,
                    int *result_count,
                    char *summary_out, size_t summary_size) {
    if (!response || !gs || !results || !result_count || !summary_out) return -1;
    *result_count = 0;
    summary_out[0] = '\0';

    char buf[4096] = {0};
    size_t pos = 0;

    for (int i = 0; i < response->action_count && i < max_results; i++) {
        ActionResult *r = &results[i];
        if (execute_action(&response->actions[i], gs, r) != 0) continue;
        (*result_count)++;

        // 追加到摘要
        size_t remaining = sizeof(buf) - pos - 1;
        if (remaining > 100) {
            int n = snprintf(buf + pos, remaining, "[动作%d] %s\n", i + 1, r->desc);
            if (n > 0) pos += n;
        }
    }

    // 添加状态摘要
    snprintf(buf + pos, sizeof(buf) - pos - 1,
        "\n【当前状态】HP: %d/%d, SAN: %d/%d",
        gs->hp, gs->max_hp, gs->san, gs->max_san);
    if (gs->buff[0])
        snprintf(buf + strlen(buf), sizeof(buf) - strlen(buf) - 1, ", 增益: %s", gs->buff);
    if (gs->debuff[0])
        snprintf(buf + strlen(buf), sizeof(buf) - strlen(buf) - 1, ", 减益: %s", gs->debuff);

    strncpy(summary_out, buf, summary_size - 1);
    return 0;
}
