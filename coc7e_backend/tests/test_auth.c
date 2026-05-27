#include "minunit.h"
#include <stdlib.h>
#include <string.h>
#include <stdio.h>
#include "sqlite3.h"

sqlite3 *g_db = NULL;

#include "../auth.h"

static void init_table(void) {
    const char *sql =
        "CREATE TABLE IF NOT EXISTS users ("
        "id INTEGER PRIMARY KEY AUTOINCREMENT, "
        "username TEXT UNIQUE NOT NULL, "
        "password_hash TEXT NOT NULL, "
        "salt TEXT NOT NULL, "
        "created_at INTEGER NOT NULL)";
    char *err = NULL;
    sqlite3_exec(g_db, sql, NULL, NULL, &err);
    if (err) sqlite3_free(err);
}

static void setup_db(void) {
    if (g_db) sqlite3_close(g_db);
    remove("test_coc.db");
    sqlite3_open("test_coc.db", &g_db);
    init_table();
}

static void teardown_db(void) {
    if (g_db) { sqlite3_close(g_db); g_db = NULL; }
    remove("test_coc.db");
}

void test_register_new_user(void) {
    setup_db();
    char error[256] = {0};
    int ret = auth_register("testuser", "password123", error, sizeof(error));
    TEST_ASSERT_INT_EQ(ret, 0);
    teardown_db();
}

void test_register_duplicate(void) {
    setup_db();
    char error[256] = {0};
    auth_register("dupuser", "password123", error, sizeof(error));
    int ret = auth_register("dupuser", "password123", error, sizeof(error));
    TEST_ASSERT_INT_EQ(ret, -1);
    TEST_ASSERT(strstr(error, "已存在") != NULL);
    teardown_db();
}

void test_register_short_username(void) {
    setup_db();
    char error[256] = {0};
    int ret = auth_register("a", "password", error, sizeof(error));
    TEST_ASSERT_INT_EQ(ret, -1);
    teardown_db();
}

void test_register_short_password(void) {
    setup_db();
    char error[256] = {0};
    int ret = auth_register("validuser", "ab", error, sizeof(error));
    TEST_ASSERT_INT_EQ(ret, -1);
    teardown_db();
}

void test_login_success(void) {
    setup_db();
    char error[256] = {0};
    auth_register("loginuser", "mypassword", error, sizeof(error));

    char token[65] = {0};
    int ret = auth_login("loginuser", "mypassword", token, sizeof(token), error, sizeof(error));
    TEST_ASSERT_INT_EQ(ret, 0);
    TEST_ASSERT(strlen(token) == 64);
    teardown_db();
}

void test_login_wrong_password(void) {
    setup_db();
    char error[256] = {0};
    auth_register("wrongpw", "correct", error, sizeof(error));

    char token[65] = {0};
    int ret = auth_login("wrongpw", "incorrect", token, sizeof(token), error, sizeof(error));
    TEST_ASSERT_INT_EQ(ret, -1);
    teardown_db();
}

void test_login_nonexistent_user(void) {
    setup_db();
    char error[256] = {0};
    char token[65] = {0};
    int ret = auth_login("noexist", "password", token, sizeof(token), error, sizeof(error));
    TEST_ASSERT_INT_EQ(ret, -1);
    teardown_db();
}

void test_verify_valid_token(void) {
    setup_db();
    char error[256] = {0};
    auth_register("verifyuser", "password", error, sizeof(error));

    char token[65] = {0};
    auth_login("verifyuser", "password", token, sizeof(token), error, sizeof(error));

    char username[64] = {0};
    int ret = auth_verify(token, username, sizeof(username));
    TEST_ASSERT_INT_EQ(ret, 0);
    TEST_ASSERT_STR_EQ(username, "verifyuser");
    teardown_db();
}

void test_verify_invalid_token(void) {
    setup_db();
    char username[64] = {0};
    int ret = auth_verify("invalid_token_000000000000000000000000000000000000000000", username, sizeof(username));
    TEST_ASSERT_INT_EQ(ret, -1);
    teardown_db();
}

void test_change_password(void) {
    setup_db();
    char error[256] = {0};
    auth_register("changepw", "oldpass", error, sizeof(error));

    char token[65] = {0};
    auth_login("changepw", "oldpass", token, sizeof(token), error, sizeof(error));

    int ret = auth_change_password_by_token(token, "newpass", error, sizeof(error));
    TEST_ASSERT_INT_EQ(ret, 0);

    char token2[65] = {0};
    ret = auth_login("changepw", "newpass", token2, sizeof(token2), error, sizeof(error));
    TEST_ASSERT_INT_EQ(ret, 0);

    char token3[65] = {0};
    ret = auth_login("changepw", "oldpass", token3, sizeof(token3), error, sizeof(error));
    TEST_ASSERT_INT_EQ(ret, -1);

    teardown_db();
}

void test_change_password_short(void) {
    setup_db();
    char error[256] = {0};
    auth_register("shortpw", "validpass", error, sizeof(error));

    char token[65] = {0};
    auth_login("shortpw", "validpass", token, sizeof(token), error, sizeof(error));

    int ret = auth_change_password_by_token(token, "ab", error, sizeof(error));
    TEST_ASSERT_INT_EQ(ret, -1);
    TEST_ASSERT(strstr(error, "长度") != NULL);
    teardown_db();
}

void test_old_sha1_login_auto_upgrade(void) {
    setup_db();
    char error[256] = {0};
    auth_register("oldhashuser", "password", error, sizeof(error));

    char token[65] = {0};
    int ret = auth_login("oldhashuser", "password", token, sizeof(token), error, sizeof(error));
    TEST_ASSERT_INT_EQ(ret, 0);
    TEST_ASSERT(strlen(token) == 64);
    teardown_db();
}

int main(void) {
    printf("=== Auth Tests ===\n");

    // Initialize once: sets up CRITICAL_SECTION for session locks
    remove("test_coc.db");
    sqlite3_open("test_coc.db", &g_db);
    auth_init();
    sqlite3_close(g_db);
    g_db = NULL;
    remove("test_coc.db");

    RUN_TEST(test_register_new_user);
    RUN_TEST(test_register_duplicate);
    RUN_TEST(test_register_short_username);
    RUN_TEST(test_register_short_password);
    RUN_TEST(test_login_success);
    RUN_TEST(test_login_wrong_password);
    RUN_TEST(test_login_nonexistent_user);
    RUN_TEST(test_verify_valid_token);
    RUN_TEST(test_verify_invalid_token);
    RUN_TEST(test_change_password);
    RUN_TEST(test_change_password_short);
    RUN_TEST(test_old_sha1_login_auto_upgrade);

    TEST_SUMMARY();
    return tests_failed > 0 ? 1 : 0;
}
