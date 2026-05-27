#include "cJSON.h"
#include "ai_bridge.h"
#include "room_context.h"
#include "db.h"
#include "utils.h"
#include "logger.h"
#include "config_loader.h"
#include <stdio.h>
#include <stdlib.h>
#include <string.h>
#include <ctype.h>
#include "curl/curl.h"


#ifdef _WIN32
#define popen _popen
#define pclose _pclose
#endif

static int ai_available = 0;
static char ai_url[512] = "https://api2.gemai.cc/v1/chat/completions";
static char ai_key[512] = {0};
static char ai_model[128] = "[福利]gemini-3-flash-preview-thinking";

// Phase 10: 工具名称映射（与 AiActionType 枚举对应）
const char *AI_ACTION_NAMES[] = {
    "request_check",
    "request_san_check",
    "deal_damage",
    "apply_buff",
    "apply_debuff",
    "narrate",
    "reveal_clue",
    "set_scene_tags",
    "end_scene",
    "npc_dialogue"
};

// Phase 10: 工具 JSON Schema（注入到 prompt 中）
static const char *TOOLS_JSON_SCHEMA =
    "[\n"
    "  {\"name\":\"request_check\",\"description\":\"要求玩家进行技能检定\",\"params\":{\"skill_name\":\"技能名\",\"difficulty\":\"regular|hard|extreme\",\"bonus_dice\":\"奖励骰数(0-2,默认0)\",\"penalty_dice\":\"惩罚骰数(0-2,默认0)\",\"reason\":\"原因\"}},\n"
    "  {\"name\":\"request_san_check\",\"description\":\"要求理智检定(看到恐怖事物)\",\"params\":{\"san_loss_on_fail\":\"失败损失(整数)\",\"san_loss_on_success\":\"成功损失(整数,可为0)\",\"reason\":\"原因\"}},\n"
    "  {\"name\":\"deal_damage\",\"description\":\"造成伤害\",\"params\":{\"target\":\"目标玩家\",\"damage_dice\":\"伤害骰(如1d6)\",\"damage_type\":\"伤害类型\",\"reason\":\"原因\"}},\n"
    "  {\"name\":\"apply_buff\",\"description\":\"添加增益\",\"params\":{\"target\":\"目标玩家\",\"buff_name\":\"增益名\",\"effect\":\"效果描述\"}},\n"
    "  {\"name\":\"apply_debuff\",\"description\":\"添加减益\",\"params\":{\"target\":\"目标玩家\",\"debuff_name\":\"减益名\",\"effect\":\"效果描述\"}},\n"
    "  {\"name\":\"npc_dialogue\",\"description\":\"以NPC身份说话(扮演NPC与玩家对话)\",\"params\":{\"npc_name\":\"NPC名字\",\"text\":\"对话内容\",\"emotion\":\"语气(neutral/friendly/nervous/hostile/scared/mysterious)\",\"target\":\"对话目标玩家名或all\"}},\n"
    "  {\"name\":\"narrate\",\"description\":\"纯叙事描述(环境、氛围、过渡)\",\"params\":{\"text\":\"叙事文本\"}},\n"
    "  {\"name\":\"reveal_clue\",\"description\":\"标记发现线索\",\"params\":{\"clue_name\":\"线索名\",\"description\":\"线索描述\"}},\n"
    "  {\"name\":\"set_scene_tags\",\"description\":\"设置场景标签\",\"params\":{\"tags\":[\"标签1\",\"标签2\"]}},\n"
    "  {\"name\":\"end_scene\",\"description\":\"结束当前场景\",\"params\":{\"transition_text\":\"过渡描述\"}}\n"
    "]";

static void load_ai_key(void) {
    // 优先从 config.ini 读取
    const char *cfg_key = config_get_str("ai", "api_key", "");
    if (cfg_key && strlen(cfg_key) > 0) {
        strncpy(ai_key, cfg_key, sizeof(ai_key) - 1);
        log_info("API key loaded from config.ini");
        ai_available = 1;
    }

    // config.ini 未设置时从环境变量读取
    if (!ai_available) {
        const char *env_key = getenv("AI_API_KEY");
        if (env_key && strlen(env_key) > 0) {
            strncpy(ai_key, env_key, sizeof(ai_key) - 1);
            log_info("API key loaded from AI_API_KEY");
            ai_available = 1;
        } else {
            const char *fallback = getenv("AI_API_KEY_FALLBACK");
            if (fallback && strlen(fallback) > 0) {
                strncpy(ai_key, fallback, sizeof(ai_key) - 1);
                log_info("API key loaded from AI_API_KEY_FALLBACK");
                ai_available = 1;
            }
        }
    }

    if (!ai_available) {
        log_warn("No API key set. Configure [ai] api_key in config.ini, or set AI_API_KEY env var.");
    }

    const char *cfg_url = config_get_str("ai", "api_url", "");
    if (cfg_url && strlen(cfg_url) > 0) {
        strncpy(ai_url, cfg_url, sizeof(ai_url) - 1);
        log_info("API URL from config: %s", ai_url);
    } else {
        const char *env_url = getenv("AI_API_URL");
        if (env_url && strlen(env_url) > 0) {
            strncpy(ai_url, env_url, sizeof(ai_url) - 1);
            log_info("API URL from env: %s", ai_url);
        }
    }

    const char *cfg_model = config_get_str("ai", "model", "");
    if (cfg_model && strlen(cfg_model) > 0) {
        strncpy(ai_model, cfg_model, sizeof(ai_model) - 1);
        log_info("AI model from config: %s", ai_model);
    } else {
        const char *env_model = getenv("AI_MODEL");
        if (env_model && strlen(env_model) > 0) {
            strncpy(ai_model, env_model, sizeof(ai_model) - 1);
            log_info("AI model from env: %s", ai_model);
        }
    }
}

typedef struct {
    char *buf;
    size_t buf_size;
    size_t written;
} CurlBuffer;

static size_t write_callback(void *ptr, size_t size, size_t nmemb, void *userdata) {
    size_t total = size * nmemb;
    CurlBuffer *cb = (CurlBuffer *)userdata;
    size_t space = cb->buf_size - cb->written - 1;
    if (total > space) total = space;
    memcpy(cb->buf + cb->written, ptr, total);
    cb->written += total;
    cb->buf[cb->written] = '\0';
    return size * nmemb;
}

int ai_init(void) {
    load_ai_key();
    log_info("AI module initialized (available=%d)", ai_available);
    return 0;
}

int ai_handle_module_received(const char *room_id, const char *module_text, char *out, size_t out_size) {
    if (!room_id || !module_text || !out) return -1;
    snprintf(out, out_size, "模组已加载完成，KP准备就绪！");
    return 0;
}

// 使用 cJSON + libcurl 调用 AI API（不再依赖外部 curl.exe）
static int call_external_ai(const char *prompt, char *out, size_t out_size) {
    if (!ai_available || !prompt || !out) {
        log_error("AI call failed: invalid parameters");
        return -1;
    }

    log_debug("Original prompt (length %zu): %s", strlen(prompt), prompt);

    // 1. 使用 cJSON 构建请求体（自动转义特殊字符）
    cJSON *root = cJSON_CreateObject();
    if (!root) {
        log_error("Failed to create JSON root");
        return -1;
    }
    cJSON_AddStringToObject(root, "model", ai_model);
    cJSON *messages = cJSON_AddArrayToObject(root, "messages");
    cJSON *msg = cJSON_CreateObject();
    cJSON_AddStringToObject(msg, "role", "user");
    cJSON_AddStringToObject(msg, "content", prompt);
    cJSON_AddItemToArray(messages, msg);
    cJSON_AddNumberToObject(root, "temperature", 0.7);

    char *post_data = cJSON_PrintUnformatted(root);
    cJSON_Delete(root);
    if (!post_data) {
        log_error("cJSON_PrintUnformatted failed");
        return -1;
    }

    log_debug("Request JSON: %s", post_data);

    // 2. libcurl 发送请求
    CURL *curl = curl_easy_init();
    if (!curl) {
        free(post_data);
        log_error("curl_easy_init failed");
        return -1;
    }

    struct curl_slist *headers = NULL;
    headers = curl_slist_append(headers, "Content-Type: application/json");
    char auth_header[512];
    snprintf(auth_header, sizeof(auth_header), "Authorization: Bearer %s", ai_key);
    headers = curl_slist_append(headers, auth_header);

    curl_easy_setopt(curl, CURLOPT_URL, ai_url);
    curl_easy_setopt(curl, CURLOPT_HTTPHEADER, headers);
    curl_easy_setopt(curl, CURLOPT_POSTFIELDS, post_data);
    curl_easy_setopt(curl, CURLOPT_TIMEOUT, 90L);

    char response[65536] = {0};
    CurlBuffer curl_buf = { response, sizeof(response), 0 };
    curl_easy_setopt(curl, CURLOPT_WRITEFUNCTION, write_callback);
    curl_easy_setopt(curl, CURLOPT_WRITEDATA, (void *)&curl_buf);

    CURLcode res = curl_easy_perform(curl);
    curl_easy_cleanup(curl);
    curl_slist_free_all(headers);
    free(post_data);

    if (res != CURLE_OK) {
        log_error("curl_easy_perform failed: %s", curl_easy_strerror(res));
        return -1;
    }

    log_debug("API raw response: %s", response);

    // 3. 解析响应中的 content 字段
    cJSON *resp_json = cJSON_Parse(response);
    if (!resp_json) {
        log_error("Failed to parse response JSON: %s", response);
        return -1;
    }

    cJSON *choices = cJSON_GetObjectItem(resp_json, "choices");
    if (!choices || !cJSON_IsArray(choices) || cJSON_GetArraySize(choices) == 0) {
        log_error("No choices in response: %s", response);
        cJSON_Delete(resp_json);
        return -1;
    }

    cJSON *first = cJSON_GetArrayItem(choices, 0);
    cJSON *message = cJSON_GetObjectItem(first, "message");
    if (!message) {
        cJSON_Delete(resp_json);
        log_error("No message in choice");
        return -1;
    }

    cJSON *content = cJSON_GetObjectItem(message, "content");
    if (!content || !cJSON_IsString(content)) {
        cJSON_Delete(resp_json);
        // 打印错误详情，帮助调试
        char *err_str = cJSON_Print(resp_json);
        log_error("No content string in response: %s", err_str ? err_str : "(null)");
        free(err_str);
        cJSON_Delete(resp_json);
        return -1;
    }

    const char *ai_content = content->valuestring;
    size_t len = strlen(ai_content);
    if (len >= out_size) len = out_size - 1;
    strncpy(out, ai_content, len);
    out[len] = '\0';
    cJSON_Delete(resp_json);

    log_debug("AI response parsed: %s", out);
    return 0;
}

static void build_ai_prompt(RoomContext *ctx, const char *sender, const char *message, char *prompt, size_t prompt_size) {
    if (!ctx || !sender || !message) return;
    char history_str[8192] = {0};
    int start = ctx->history_count > 10 ? ctx->history_count - 10 : 0;
    for (int i = start; i < ctx->history_count; i++) {
        int idx = (ctx->history_start + i) % MAX_HISTORY;
        strcat(history_str, ctx->chat_history[idx]);
        strcat(history_str, "\n");
    }
    PlayerState *ps = find_player(ctx, sender);
    char hp_san_str[256] = {0};
    if (ps) {
        snprintf(hp_san_str, sizeof(hp_san_str),
            "当前HP: %d/%d, SAN: %d/%d, 增益: %s, 减益: %s",
            ps->hp, ps->max_hp, ps->san, ps->max_san,
            ps->temp_buff, ps->temp_debuff);
    }
    const char *char_json = ps ? ps->character_json : "无角色卡";
    snprintf(prompt, prompt_size,
    "你是一个严格遵循COC7th规则的守秘人(KP)。你的回复必须遵守以下绝对禁令：\n"
    "❌ 绝对禁止：在没有玩家掷骰之前，描述任何技能检定的结果（成功、失败、发现、未发现等）。\n"
    "❌ 绝对禁止：代替玩家进行任何掷骰或判定。\n"
    "✅ 必须做：当玩家行动涉及技能时（如侦查、聆听、图书馆、格斗、潜行等），你的回复必须只包含剧情描述 + 指令【技能检定】技能名，然后立刻结束。\n"
    "✅ 示例1：玩家说'我看看桌子上有什么' → 你回复：'你凑近桌子，仔细查看上面的物品。【技能检定】侦查'\n"
    "✅ 示例2：玩家说'我要推开铁门' → 你回复：'你双手抵住铁门，用力推去。【技能检定】力量'\n"
    "✅ 示例3：玩家说'我聆听走廊的声音' → 你回复：'你竖起耳朵，仔细倾听。【技能检定】聆听'\n"
    "⚠️ 只有在你已输出【技能检定】且玩家掷骰后，才会得到检定结果。在此之前，绝对不要描述任何结果。\n"
    "⚠️ 理智损失：只有在真正的超自然恐怖事件发生时才能输出【理智损失】，日常调查绝不扣理智。\n\n"
    "【模组背景】\n%s\n\n"
    "【最近对话】\n%s\n\n"
    "【玩家角色卡】\n%s\n\n"
    "【玩家状态】\n%s\n\n"
    "玩家 %s 的行动：%s\n\n"
    "请严格按照上述规则，以KP身份回应：",
    ctx->module_text, history_str, char_json, hp_san_str, sender, message);
}

// ===================== Phase 10: 新工具调用 Prompt =====================
void build_tool_call_prompt(const char *sender, const char *message,
                            const char *module_text, const char *history,
                            const char *all_players_context,
                            char *prompt, size_t prompt_size) {
    // Phase D: 简易 RAG — 只注入最相关的模组片段
    char module_context[4096] = {0};
    if (module_text && module_text[0]) {
        size_t mlen = strlen(module_text);
        if (mlen < 2000) {
            // 小模组直接用全文
            strncpy(module_context, module_text, sizeof(module_context) - 1);
        } else {
            // 大模组分块：取前 3000 字符作为摘要
            strncpy(module_context, module_text, sizeof(module_context) - 1);
            if (mlen > 3000) {
                module_context[3000] = '\0';
                strcat(module_context, "\n...(模组后续内容省略，KP已知完整剧情)");
            }
        }
    } else {
        strcpy(module_context, "无预设模组，自由跑团模式");
    }

    snprintf(prompt, prompt_size,
        "你是一个严格遵循COC7th规则的守秘人(KP)。\n\n"
        "【核心规则】\n"
        "1. 你通过\"工具调用\"来控制游戏。你的回复必须是合法的 JSON 数组。\n"
        "2. 技能检定：当玩家行动涉及技能时，使用 request_check，绝对不要在 narrate 中描述检定结果。\n"
        "3. NPC对话：当你需要以NPC身份说话时，使用 npc_dialogue 工具，要模仿NPC的语气、性格和知识范围。\n"
        "4. 理智：只有真正的超自然恐怖事件才触发 request_san_check，日常调查绝不扣理智。\n"
        "5. 氛围描写：narrate 中要多感官描写——气味、声音、温度、光线、质感，营造1920年代克苏鲁恐怖氛围。\n"
        "6. 每个NPC只能知道自己知道的事，不要全知全能。\n"
        "7. 每次回复必须包含至少一个工具调用。\n"
        "8. COC 7e 奖励骰/惩罚骰规则：\n"
        "   - 情况有利（良好光线、趁手工具、充足时间）→ bonus_dice=1（有利）或 2（极有利）\n"
        "   - 情况不利（黑暗、恶劣天气、时间紧迫）→ penalty_dice=1（不利）或 2（极不利）\n"
        "   - 正常情况不填或设为 0\n\n"
        "9. COC 7e 疯狂/理智系统（非常重要）：\n"
        "   a) 疯狂发作(bout of madness)：当玩家单次理智损失 >= 5 点时自动触发。\n"
        "      玩家会不受控制地反应——尖叫、逃跑、僵住、暴力行为等，持续 1d10 战斗轮。\n"
        "      你必须用 narrate 描述疯狂发作的具体表现。\n"
        "   b) 智力检定(INT roll)：疯狂发作后，必须用 request_check(智力) 要求玩家进行智力检定。\n"
        "      - 成功(≤INT)：玩家理解了自己看到的恐怖真相 → 陷入临时疯狂(1d10小时)\n"
        "      - 失败(>INT)：大脑压抑了记忆 → 不会临时疯狂，但可能产生心理阴影\n"
        "   c) 临时疯狂症状（每次随机选择一个）：\n"
        "      失忆/昏厥、随机恐惧症、幻觉、强迫行为、偏执妄想、癔症性失明/失聪\n"
        "   d) 长期疯狂：SAN 归零时触发，效果永久。\n"
        "   请用 apply_debuff 施加疯狂相关的减益（如\"恐高症\"、\"幻觉\"等）。\n\n"
        "10. COC 7e 孤注一掷(Push Roll)：\n"
        "   a) 玩家检定失败后，可以声明\"孤注一掷\"——用更冒险的方式重试。\n"
        "   b) 如果孤注一掷成功 → 检定按正常成功处理。\n"
        "   c) 如果孤注一掷失败 → 后果必须极其严重（远糟于普通失败）。\n"
        "      例如：开锁失败→撬锁时撬棍断裂发出巨响引来守卫\n"
        "           说服失败→对方被彻底激怒，叫来警察\n"
        "           攀爬失败→摔落受到2d6伤害+装备损坏\n"
        "   d) 孤注一掷只能尝试一次。\n"
        "   e) 当玩家说\"孤注一掷\"或\"再试一次\"或\"push\"时，发出新的 request_check（可施加惩罚骰）\n"
        "      并在同一轮中准备好失败后果（deal_damage / request_san_check / apply_debuff）。\n\n"
        "11. COC 7e 幸运(Luck)规则：\n"
        "   a) 每个玩家都有幸运值（默认50）。\n"
        "   b) 玩家可以消耗幸运值来改善检定结果：每消耗1点幸运 → 检定结果-1（更容易成功）。\n"
        "   c) 幸运检定：使用 request_check(幸运) 来测试运气。\n"
        "   d) 幸运值不会自动回复，只有守秘人(KP)在模组结束时允许恢复少许。\n"
        "   e) 重大事件时可用 request_check(幸运) 决定对谁有利。\n\n"
        "12. 时间追踪：\n"
        "   请在 narrate 中适时提及游戏内时间（1920年代），帮助营造时代氛围。\n"
        "   注意时间流逝——调查、旅行、等待都应该消耗合理的时间。\n\n"
        "【可用工具】\n"
        "%s\n\n"
        "【输出格式】\n"
        "严格输出 JSON，用 ```json 包裹，格式如下：\n"
        "```json\n"
        "{\"actions\":[{\"tool\":\"工具名\",\"params\":{...}}]}\n"
        "```\n"
        "params 中的字段必须使用上面工具定义中列出的字段名，不要自己编造。\n\n"
        "【模组背景】\n%s\n\n"
        "【最近对话】\n%s\n\n"
        "%s\n\n"
        "玩家 %s 的行动：%s\n\n"
        "请按照上述规则，输出工具调用 JSON：",
        TOOLS_JSON_SCHEMA, module_context, history, all_players_context, sender, message);
}

// Phase D: 构建带场景上下文的 prompt（用于 Stage 2 叙事和 check_result）
void build_narration_context(const SceneState *scene, const ModuleChunk *chunks,
                             int chunk_count, char *out, size_t out_size) {
    if (!out || !out_size) return;
    out[0] = '\0';

    char buf[4096] = {0};
    if (scene) {
        if (scene->location[0]) {
            snprintf(buf + strlen(buf), sizeof(buf) - strlen(buf) - 1,
                     "当前地点: %s\n", scene->location);
        }
        if (scene->tags[0]) {
            snprintf(buf + strlen(buf), sizeof(buf) - strlen(buf) - 1,
                     "场景氛围: %s\n", scene->tags);
        }
        if (scene->active_npcs[0]) {
            snprintf(buf + strlen(buf), sizeof(buf) - strlen(buf) - 1,
                     "在场NPC: %s\n", scene->active_npcs);
        }
        if (scene->discovered_clues[0]) {
            snprintf(buf + strlen(buf), sizeof(buf) - strlen(buf) - 1,
                     "已发现线索:\n%s\n", scene->discovered_clues);
        }
    }

    // 添加相关模组片段
    if (chunks && chunk_count > 0) {
        int indices[3];
        int n = module_chunk_search(chunks, chunk_count, scene, indices, 2);
        if (n > 0) {
            strcat(buf, "【相关模组内容】\n");
            for (int i = 0; i < n; i++) {
                strncat(buf, chunks[indices[i]].text,
                        sizeof(buf) - strlen(buf) - 1);
                if (buf[strlen(buf) - 1] != '\n') strcat(buf, "\n");
            }
        }
    }

    strncpy(out, buf, out_size - 1);
    out[out_size - 1] = '\0';
}

// ===================== Phase 10: JSON 动作解析器 =====================
static AiActionType map_tool_name(const char *name) {
    for (int i = 0; i < AI_ACTION_NAMES_COUNT; i++) {
        if (strcmp(name, AI_ACTION_NAMES[i]) == 0) return (AiActionType)i;
    }
    return AI_ACT_NARRATE; // 未知工具降级为纯叙事
}

static void parse_single_action(cJSON *item, AiAction *act) {
    memset(act, 0, sizeof(AiAction));
    cJSON *tool = cJSON_GetObjectItem(item, "tool");
    cJSON *params = cJSON_GetObjectItem(item, "params");
    if (!tool || !cJSON_IsString(tool)) { act->type = AI_ACT_NARRATE; return; }
    act->type = map_tool_name(tool->valuestring);
    if (!params) return;

    #define GET_STR(dst, key) do { cJSON *f = cJSON_GetObjectItem(params, key); if (f && cJSON_IsString(f)) strncpy(dst, f->valuestring, sizeof(dst)-1); } while(0)
    #define GET_INT(dst, key) do { cJSON *f = cJSON_GetObjectItem(params, key); if (f && cJSON_IsNumber(f)) dst = f->valueint; } while(0)

    GET_STR(act->skill_name, "skill_name");
    GET_STR(act->difficulty, "difficulty");
    GET_STR(act->reason, "reason");
    GET_STR(act->target, "target");
    GET_STR(act->damage_dice, "damage_dice");
    GET_STR(act->damage_type, "damage_type");
    GET_STR(act->text, "text");

    // 按工具类型分派共享字段，避免互相覆盖
    switch (act->type) {
    case AI_ACT_REQUEST_CHECK:
        GET_INT(act->value1, "bonus_dice");
        GET_INT(act->value2, "penalty_dice");
        break;
    case AI_ACT_APPLY_BUFF:
        GET_STR(act->extra1, "buff_name");
        GET_STR(act->extra2, "effect");
        break;
    case AI_ACT_APPLY_DEBUFF:
        GET_STR(act->extra1, "debuff_name");
        GET_STR(act->extra2, "effect");
        break;
    case AI_ACT_REVEAL_CLUE:
        GET_STR(act->extra1, "clue_name");
        GET_STR(act->extra2, "description");
        break;
    case AI_ACT_END_SCENE:
        GET_STR(act->text, "transition_text");
        break;
    case AI_ACT_NPC_DIALOGUE:
        GET_STR(act->extra1, "npc_name");
        GET_STR(act->extra2, "emotion");
        GET_STR(act->text, "text");
        break;
    default:
        break;
    }
    GET_INT(act->value1, "san_loss_on_fail");
    GET_INT(act->value2, "san_loss_on_success");

    // tags: 可能是字符串或数组
    cJSON *tags = cJSON_GetObjectItem(params, "tags");
    if (tags) {
        if (cJSON_IsString(tags)) {
            strncpy(act->tags, tags->valuestring, sizeof(act->tags) - 1);
        } else if (cJSON_IsArray(tags)) {
            int len = cJSON_GetArraySize(tags);
            int pos = 0;
            for (int i = 0; i < len && pos < (int)sizeof(act->tags) - 2; i++) {
                cJSON *t = cJSON_GetArrayItem(tags, i);
                if (t && cJSON_IsString(t)) {
                    if (i > 0) act->tags[pos++] = ',';
                    int tlen = (int)strlen(t->valuestring);
                    if (pos + tlen >= (int)sizeof(act->tags) - 1) break;
                    strncpy(act->tags + pos, t->valuestring, sizeof(act->tags) - pos - 1);
                    pos += tlen;
                }
            }
            act->tags[pos] = '\0';
        }
    }

    #undef GET_STR
    #undef GET_INT
}

int parse_ai_actions(const char *ai_reply, AiResponse *out) {
    if (!ai_reply || !out) return -1;
    memset(out, 0, sizeof(AiResponse));
    strncpy(out->fallback_text, ai_reply, sizeof(out->fallback_text) - 1);

    // 查找 ```json 块
    const char *start = strstr(ai_reply, "```json");
    if (!start) start = strstr(ai_reply, "```");
    if (!start) { out->parse_success = 0; return 0; }

    start = strchr(start, '\n');
    if (!start) { out->parse_success = 0; return 0; }
    start++; // 跳过换行符

    const char *end = strstr(start, "```");
    if (!end) { out->parse_success = 0; return 0; }

    // 提取 JSON 文本
    size_t json_len = end - start;
    if (json_len >= 16384) json_len = 16383;
    char json_buf[16384];
    memcpy(json_buf, start, json_len);
    json_buf[json_len] = '\0';

    cJSON *root = cJSON_Parse(json_buf);
    if (!root) { out->parse_success = 0; return 0; }

    cJSON *actions_arr = cJSON_GetObjectItem(root, "actions");
    if (!actions_arr || !cJSON_IsArray(actions_arr)) {
        cJSON_Delete(root);
        out->parse_success = 0;
        return 0;
    }

    int count = cJSON_GetArraySize(actions_arr);
    if (count > MAX_AI_ACTIONS) count = MAX_AI_ACTIONS;
    for (int i = 0; i < count; i++) {
        cJSON *item = cJSON_GetArrayItem(actions_arr, i);
        if (item) parse_single_action(item, &out->actions[i]);
    }
    out->action_count = count;
    out->parse_success = 1;

    cJSON_Delete(root);
    return 0;
}

// ===================== Phase 10: Stage 2 纯叙事 =====================
int ai_narrate_results(const char *room_id, const char *sender,
                       const char *action_results, const char *scene_context,
                       char *out, size_t out_size) {
    if (!room_id || !sender || !action_results || !out) return -1;
    if (!ai_available) {
        snprintf(out, out_size, "KP：剧情继续推进中...");
        return 0;
    }

    char prompt[4096];
    snprintf(prompt, sizeof(prompt),
        "你是COC7th规则的守秘人(KP)。根据以下检定/动作结果，用生动的文字叙述发生了什么。\n"
        "直接输出叙事文本，不要用JSON，不要用工具调用。\n\n"
        "【场景信息】\n%s\n\n"
        "【动作结果】\n%s\n\n"
        "请以KP身份叙述：",
        scene_context ? scene_context : "无特殊场景",
        action_results);

    return call_external_ai(prompt, out, out_size);
}

int ai_call_api(const char *prompt, char *out, size_t out_size) {
    return call_external_ai(prompt, out, out_size);
}

int ai_is_available(void) {
    return ai_available;
}

int ai_generate_reply(const char *room_id, const char *sender, const char *message, const char *character_json, char *out, size_t out_size) {
    if (!room_id || !sender || !message || !out) return -1;
    RoomContext *ctx = get_room_context(room_id);
    if (!ctx) return -1;
    if (character_json && strlen(character_json) > 0) {
        update_player_from_json(ctx, sender, character_json);
    }
    char prompt[8192];
    build_ai_prompt(ctx, sender, message, prompt, sizeof(prompt));
    if (call_external_ai(prompt, out, out_size) == 0) {
        char formatted[2048];
        snprintf(formatted, sizeof(formatted), "KP: %s", out);
        add_chat_to_history(ctx, "kp", formatted);
        save_room_context(ctx);
        return 0;
    }
    snprintf(out, out_size, "KP：%s，我收到啦！继续你的行动吧~", sender);
    return 0;
}