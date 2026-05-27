// Phase 10B: game_actions 单元测试 (minunit.h)
#include "minunit.h"
#include "../game_actions.h"
#include "../ai_bridge.h"
#include <stdlib.h>
#include <string.h>
#include <time.h>

// ===================== 测试: validate_action =====================

static void test_validate_request_check_valid(void) {
    GameState gs; game_state_init(&gs, "player1");
    AiAction act; memset(&act, 0, sizeof(act));
    act.type = AI_ACT_REQUEST_CHECK;
    strcpy(act.skill_name, "侦查");
    strcpy(act.difficulty, "regular");
    char err[256];
    TEST_ASSERT_INT_EQ(validate_action(&act, &gs, err, sizeof(err)), 0);
}

static void test_validate_request_check_missing_skill(void) {
    GameState gs; game_state_init(&gs, "player1");
    AiAction act; memset(&act, 0, sizeof(act));
    act.type = AI_ACT_REQUEST_CHECK;
    char err[256];
    TEST_ASSERT_INT_EQ(validate_action(&act, &gs, err, sizeof(err)), -1);
}

static void test_validate_request_check_bad_difficulty(void) {
    GameState gs; game_state_init(&gs, "player1");
    AiAction act; memset(&act, 0, sizeof(act));
    act.type = AI_ACT_REQUEST_CHECK;
    strcpy(act.skill_name, "聆听");
    strcpy(act.difficulty, "impossible");
    char err[256];
    TEST_ASSERT_INT_EQ(validate_action(&act, &gs, err, sizeof(err)), -1);
}

static void test_validate_san_check_negative_loss(void) {
    GameState gs; game_state_init(&gs, "player1");
    AiAction act; memset(&act, 0, sizeof(act));
    act.type = AI_ACT_REQUEST_SAN_CHECK;
    act.value1 = -5;
    char err[256];
    TEST_ASSERT_INT_EQ(validate_action(&act, &gs, err, sizeof(err)), -1);
}

static void test_validate_san_check_safe_zone(void) {
    GameState gs; game_state_init(&gs, "player1");
    strcpy(gs.scene_tags, "safe_zone,investigation");
    AiAction act; memset(&act, 0, sizeof(act));
    act.type = AI_ACT_REQUEST_SAN_CHECK;
    act.value1 = 10;
    char err[256];
    TEST_ASSERT_INT_EQ(validate_action(&act, &gs, err, sizeof(err)), -1);
}

static void test_validate_deal_damage_missing_dice(void) {
    GameState gs; game_state_init(&gs, "player1");
    AiAction act; memset(&act, 0, sizeof(act));
    act.type = AI_ACT_DEAL_DAMAGE;
    char err[256];
    TEST_ASSERT_INT_EQ(validate_action(&act, &gs, err, sizeof(err)), -1);
}

static void test_validate_narrate_always_ok(void) {
    GameState gs; game_state_init(&gs, "player1");
    AiAction act; memset(&act, 0, sizeof(act));
    act.type = AI_ACT_NARRATE;
    char err[256];
    TEST_ASSERT_INT_EQ(validate_action(&act, &gs, err, sizeof(err)), 0);
}

// ===================== 测试: execute_action =====================

static void test_execute_request_check(void) {
    srand(42); // 固定种子，期望 roll 不是 100
    GameState gs; game_state_init(&gs, "player1");
    AiAction act; memset(&act, 0, sizeof(act));
    act.type = AI_ACT_REQUEST_CHECK;
    strcpy(act.skill_name, "侦查");
    strcpy(act.difficulty, "regular");
    ActionResult r;
    TEST_ASSERT_INT_EQ(execute_action(&act, &gs, &r), 0);
    TEST_ASSERT(r.roll >= 1 && r.roll <= 100);
    TEST_ASSERT(r.target == 25);  // COC 基础值
}

static void test_execute_request_check_hard(void) {
    srand(100);
    GameState gs; game_state_init(&gs, "player1");
    AiAction act; memset(&act, 0, sizeof(act));
    act.type = AI_ACT_REQUEST_CHECK;
    strcpy(act.skill_name, "侦查");
    strcpy(act.difficulty, "hard");
    ActionResult r;
    TEST_ASSERT_INT_EQ(execute_action(&act, &gs, &r), 0);
    TEST_ASSERT_INT_EQ(r.target, 12);  // 25/2 = 12
}

static void test_execute_san_check_updates_san(void) {
    srand(200);
    GameState gs; game_state_init(&gs, "player1");
    gs.san = 50; gs.max_san = 60;
    AiAction act; memset(&act, 0, sizeof(act));
    act.type = AI_ACT_REQUEST_SAN_CHECK;
    act.value1 = 10;  // san_loss_on_fail
    act.value2 = 3;   // san_loss_on_success
    ActionResult r;
    TEST_ASSERT_INT_EQ(execute_action(&act, &gs, &r), 0);
    TEST_ASSERT(r.san_change <= 0);  // SAN 只减不增
    TEST_ASSERT(gs.san <= 50);
    TEST_ASSERT(gs.san >= 40);  // 最多 -10
}

static void test_execute_deal_damage_reduces_hp(void) {
    srand(300);
    GameState gs; game_state_init(&gs, "player1");
    gs.hp = 12; gs.max_hp = 12;
    AiAction act; memset(&act, 0, sizeof(act));
    act.type = AI_ACT_DEAL_DAMAGE;
    strcpy(act.damage_dice, "1d6");
    strcpy(act.damage_type, "物理");
    ActionResult r;
    TEST_ASSERT_INT_EQ(execute_action(&act, &gs, &r), 0);
    TEST_ASSERT(r.hp_change < 0);  // 伤害导致 HP 降低
    // 1d6 min 1, min HP after = 12-1 = 11, but with different seed might be less
    TEST_ASSERT(gs.hp <= 11);
}

static void test_execute_apply_buff(void) {
    GameState gs; game_state_init(&gs, "player1");
    AiAction act; memset(&act, 0, sizeof(act));
    act.type = AI_ACT_APPLY_BUFF;
    strcpy(act.extra1, "力量强化");
    ActionResult r;
    TEST_ASSERT_INT_EQ(execute_action(&act, &gs, &r), 0);
    TEST_ASSERT(strstr(gs.buff, "力量强化") != NULL);
}

static void test_execute_set_scene_tags(void) {
    GameState gs; game_state_init(&gs, "player1");
    AiAction act; memset(&act, 0, sizeof(act));
    act.type = AI_ACT_SET_SCENE_TAGS;
    strcpy(act.tags, "horror,dark");
    ActionResult r;
    TEST_ASSERT_INT_EQ(execute_action(&act, &gs, &r), 0);
    TEST_ASSERT(strstr(gs.scene_tags, "horror") != NULL);
}

// ===================== 测试: execute_actions (批量) =====================

static void test_execute_actions_batch(void) {
    srand(400);
    GameState gs; game_state_init(&gs, "player1");
    AiResponse resp; memset(&resp, 0, sizeof(resp));
    resp.action_count = 2;
    resp.actions[0].type = AI_ACT_NARRATE;
    strcpy(resp.actions[0].text, "你走进昏暗的房间");
    resp.actions[1].type = AI_ACT_REQUEST_CHECK;
    strcpy(resp.actions[1].skill_name, "侦查");
    ActionResult results[4];
    int count = 0;
    char summary[2048];
    TEST_ASSERT_INT_EQ(execute_actions(&resp, &gs, results, 4, &count, summary, sizeof(summary)), 0);
    TEST_ASSERT_INT_EQ(count, 2);
    TEST_ASSERT(strlen(summary) > 0);
}

static void test_execute_actions_partial_failure(void) {
    srand(500);
    GameState gs; game_state_init(&gs, "player1");
    AiResponse resp; memset(&resp, 0, sizeof(resp));
    resp.action_count = 2;
    // 第一个有效
    resp.actions[0].type = AI_ACT_NARRATE;
    strcpy(resp.actions[0].text, "test");
    // 第二个是未知类型（default case）→ execute_action returns -1
    resp.actions[1].type = (AiActionType)99;
    ActionResult results[4];
    int count = 0;
    char summary[2048];
    TEST_ASSERT_INT_EQ(execute_actions(&resp, &gs, results, 4, &count, summary, sizeof(summary)), 0);
    TEST_ASSERT_INT_EQ(count, 1);  // 只有第一个成功
}

// ===================== 测试: parse_dice_roll (via execute) =====================

static void test_damage_dice_various(void) {
    srand(600);
    GameState gs; game_state_init(&gs, "player1");
    gs.hp = 100; gs.max_hp = 100;
    AiAction act; memset(&act, 0, sizeof(act));
    act.type = AI_ACT_DEAL_DAMAGE;
    strcpy(act.damage_dice, "2d6+3");
    ActionResult r;
    TEST_ASSERT_INT_EQ(execute_action(&act, &gs, &r), 0);
    // 2d6+3 = min 5, so HP <= 95
    TEST_ASSERT(gs.hp <= 95);
    TEST_ASSERT(gs.hp >= 81);  // 2d6+3 = max 15, HP >= 85
}

// ===================== main =====================
int main(void) {
    printf("=== Game Actions Tests ===\n");

    RUN_TEST(test_validate_request_check_valid);
    RUN_TEST(test_validate_request_check_missing_skill);
    RUN_TEST(test_validate_request_check_bad_difficulty);
    RUN_TEST(test_validate_san_check_negative_loss);
    RUN_TEST(test_validate_san_check_safe_zone);
    RUN_TEST(test_validate_deal_damage_missing_dice);
    RUN_TEST(test_validate_narrate_always_ok);
    RUN_TEST(test_execute_request_check);
    RUN_TEST(test_execute_request_check_hard);
    RUN_TEST(test_execute_san_check_updates_san);
    RUN_TEST(test_execute_deal_damage_reduces_hp);
    RUN_TEST(test_execute_apply_buff);
    RUN_TEST(test_execute_set_scene_tags);
    RUN_TEST(test_execute_actions_batch);
    RUN_TEST(test_execute_actions_partial_failure);
    RUN_TEST(test_damage_dice_various);

    TEST_SUMMARY();
    return tests_failed > 0 ? 1 : 0;
}
