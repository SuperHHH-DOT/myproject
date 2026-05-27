#include "auth.h"
#include "utils.h"
#include "sqlite3.h"
#include "logger.h"
#include <stdio.h>
#include <stdlib.h>
#include <string.h>
#include <time.h>
#include <windows.h>

extern sqlite3 *g_db;

// 会话 token 链表节点
typedef struct Session {
    char token[65];
    char username[64];
    time_t created_at;
    struct Session *next;
} Session;

static Session *session_head = NULL;
static CRITICAL_SECTION session_lock;
static int auth_initialized = 0;

// Session TTL: 24 hours
#define SESSION_TTL (24 * 60 * 60)

// ============== 登录速率限制 ==============
#define RATE_LIMIT_MAX_FAILURES  5
#define RATE_LIMIT_WINDOW       60      // 1 minute
#define RATE_LIMIT_BLOCK        900     // 15 minutes
#define RATE_LIMIT_BUCKETS      64

typedef struct RateLimitEntry {
    char ip[64];
    int  failure_count;
    time_t first_failure;
    time_t blocked_until;
    struct RateLimitEntry *next;
} RateLimitEntry;

static RateLimitEntry *rate_limit_buckets[RATE_LIMIT_BUCKETS] = {0};
static CRITICAL_SECTION rate_limit_lock;
static int rate_limit_initialized = 0;

// ============== PBKDF2 密码哈希 ==============
#define PBKDF2_ITERATIONS 100000
#define PBKDF2_SALT_LEN 16
#define PBKDF2_KEY_LEN 32

static void hex_encode(const unsigned char *data, size_t len, char *out) {
    for (size_t i = 0; i < len; i++) {
        sprintf(out + i * 2, "%02x", data[i]);
    }
    out[len * 2] = '\0';
}

// hash_password: 使用 PBKDF2-HMAC-SHA256 哈希密码
// 输出格式: $pbkdf2-sha256$<iterations>$<base64_salt>$<base64_hash>
static void hash_password(const char *password, const char *salt_b64, char *out, size_t out_size) {
    unsigned char salt_bytes[16];
    unsigned char hash[32];
    if (salt_b64) {
        size_t slen;
        unsigned char *decoded = base64_decode(salt_b64, &slen);
        if (decoded && slen == PBKDF2_SALT_LEN) {
            memcpy(salt_bytes, decoded, PBKDF2_SALT_LEN);
        } else {
            for (int i = 0; i < PBKDF2_SALT_LEN; i++) salt_bytes[i] = (unsigned char)(rand() & 0xFF);
        }
        free(decoded);
    } else {
        for (int i = 0; i < PBKDF2_SALT_LEN; i++) salt_bytes[i] = (unsigned char)(rand() & 0xFF);
    }

    pbkdf2_hmac_sha256(password, strlen(password), salt_bytes, PBKDF2_SALT_LEN, PBKDF2_ITERATIONS, hash, PBKDF2_KEY_LEN);

    char salt_base64[32];
    base64_encode(salt_bytes, PBKDF2_SALT_LEN, salt_base64);
    char hash_base64[64];
    base64_encode(hash, PBKDF2_KEY_LEN, hash_base64);

    snprintf(out, out_size, "$pbkdf2-sha256$%u$%s$%s", PBKDF2_ITERATIONS, salt_base64, hash_base64);
}

// verify_password: 验证密码（同时兼容旧 SHA-1 格式并自动升级）
// hash_is_old 输出: 1 表示旧 SHA-1 格式且验证通过（调用方应升级）
static int verify_password(const char *password, const char *stored, int *hash_is_old) {
    if (!password || !stored || !hash_is_old) return 0;
    *hash_is_old = 0;

    // 新格式: $pbkdf2-sha256$<iterations>$<base64_salt>$<base64_hash>
    if (strncmp(stored, "$pbkdf2-sha256$", 15) == 0) {
        char format[512];
        strncpy(format, stored, sizeof(format) - 1);
        format[sizeof(format) - 1] = '\0';

        unsigned int iterations = 0;
        char *iter_str = format + 15;
        char *salt_start = strchr(iter_str, '$');
        if (!salt_start) return 0;
        *salt_start = '\0';
        iterations = (unsigned int)atoi(iter_str);
        salt_start++;

        char *hash_start = strchr(salt_start, '$');
        if (!hash_start) return 0;
        *hash_start = '\0';
        hash_start++;

        size_t salt_len;
        unsigned char *salt_bytes = base64_decode(salt_start, &salt_len);
        if (!salt_bytes || salt_len != PBKDF2_SALT_LEN) { free(salt_bytes); return 0; }

        unsigned char expected_hash[32];
        pbkdf2_hmac_sha256(password, strlen(password), salt_bytes, PBKDF2_SALT_LEN, iterations, expected_hash, PBKDF2_KEY_LEN);
        free(salt_bytes);

        char expected_b64[64];
        base64_encode(expected_hash, PBKDF2_KEY_LEN, expected_b64);

        return strcmp(expected_b64, hash_start) == 0;
    }

    // 旧 SHA-1 格式（40 字符 hex）— 由 auth_login 单独处理
    if (strlen(stored) == 40) {
        return 0;
    }

    return 0;
}

static void generate_token(char *token, size_t size) {
    static const char hex[] = "0123456789abcdef";
    for (size_t i = 0; i < size - 1; i++) {
        token[i] = hex[rand() % 16];
    }
    token[size - 1] = '\0';
}

int auth_init(void) {
    if (auth_initialized) return 0;
    srand((unsigned)time(NULL));
    InitializeCriticalSection(&session_lock);
    InitializeCriticalSection(&rate_limit_lock);
    rate_limit_initialized = 1;

    if (!g_db) {
        log_error("Database not initialized");
        return -1;
    }

    const char *sql =
        "CREATE TABLE IF NOT EXISTS users ("
        "id INTEGER PRIMARY KEY AUTOINCREMENT, "
        "username TEXT UNIQUE NOT NULL, "
        "password_hash TEXT NOT NULL, "
        "salt TEXT NOT NULL, "
        "created_at INTEGER NOT NULL)";
    char *err = NULL;
    int rc = sqlite3_exec(g_db, sql, NULL, NULL, &err);
    if (rc != SQLITE_OK) {
        log_error("Failed to create users table: %s", err ? err : "unknown");
        if (err) sqlite3_free(err);
        return -1;
    }
    auth_initialized = 1;
    log_info("Initialized (users table ready)");
    return 0;
}

int auth_register(const char *username, const char *password, char *error, size_t error_size) {
    if (!auth_initialized || !username || !password || !error) return -1;
    if (strlen(username) < 2 || strlen(username) > 32) {
        snprintf(error, error_size, "用户名长度需在 2-32 字符之间");
        return -1;
    }
    if (strlen(password) < 4 || strlen(password) > 64) {
        snprintf(error, error_size, "密码长度需在 4-64 字符之间");
        return -1;
    }

    // 检查用户名是否已存在（参数化查询）
    const char *check_sql = "SELECT id FROM users WHERE username=?";
    sqlite3_stmt *stmt;
    if (sqlite3_prepare_v2(g_db, check_sql, -1, &stmt, NULL) == SQLITE_OK) {
        sqlite3_bind_text(stmt, 1, username, -1, SQLITE_STATIC);
        if (sqlite3_step(stmt) == SQLITE_ROW) {
            snprintf(error, error_size, "用户名已存在");
            sqlite3_finalize(stmt);
            return -1;
        }
        sqlite3_finalize(stmt);
    }

    // 使用 PBKDF2-HMAC-SHA256 哈希密码（salt 嵌入 password_hash 字段）
    char password_hash[512];
    hash_password(password, NULL, password_hash, sizeof(password_hash));

    // 插入数据库（参数化查询；salt 列置空，已嵌入 password_hash）
    const char *insert_sql =
        "INSERT INTO users (username, password_hash, salt, created_at) VALUES (?,?,?,?)";
    sqlite3_stmt *istmt;
    if (sqlite3_prepare_v2(g_db, insert_sql, -1, &istmt, NULL) == SQLITE_OK) {
        sqlite3_bind_text(istmt, 1, username, -1, SQLITE_STATIC);
        sqlite3_bind_text(istmt, 2, password_hash, -1, SQLITE_STATIC);
        sqlite3_bind_text(istmt, 3, "", -1, SQLITE_STATIC);
        sqlite3_bind_int64(istmt, 4, (long long)time(NULL));
        if (sqlite3_step(istmt) != SQLITE_DONE) {
            snprintf(error, error_size, "注册失败: %s", sqlite3_errmsg(g_db));
            sqlite3_finalize(istmt);
            return -1;
        }
        sqlite3_finalize(istmt);
    } else {
        snprintf(error, error_size, "注册失败: 数据库错误");
        return -1;
    }
    return 0;
}

int auth_login(const char *username, const char *password, char *token, size_t token_size, char *error, size_t error_size) {
    if (!auth_initialized || !username || !password || !token || !error) return -1;

    // 查询用户（参数化查询）
    const char *query = "SELECT password_hash, salt FROM users WHERE username=?";
    sqlite3_stmt *stmt;
    if (sqlite3_prepare_v2(g_db, query, -1, &stmt, NULL) != SQLITE_OK) {
        snprintf(error, error_size, "数据库查询失败");
        return -1;
    }
    sqlite3_bind_text(stmt, 1, username, -1, SQLITE_STATIC);
    if (sqlite3_step(stmt) != SQLITE_ROW) {
        snprintf(error, error_size, "用户名或密码错误");
        sqlite3_finalize(stmt);
        return -1;
    }
    const char *stored_hash = (const char *)sqlite3_column_text(stmt, 0);
    const char *stored_salt = (const char *)sqlite3_column_text(stmt, 1);

    int verified = 0;
    int needs_upgrade = 0;

    // 新格式: $pbkdf2-sha256$...
    if (strncmp(stored_hash, "$pbkdf2-sha256$", 15) == 0) {
        int dummy;
        verified = verify_password(password, stored_hash, &dummy);
    }
    // 旧 SHA-1 格式（40 字符 hex hash + salt）
    else if (strlen(stored_hash) == 40 && stored_salt && strlen(stored_salt) > 0) {
        char salted[128];
        snprintf(salted, sizeof(salted), "%s%s", stored_salt, password);
        unsigned char hash[20];
        sha1(salted, strlen(salted), hash);
        char hash_hex[41];
        hex_encode(hash, 20, hash_hex);
        if (strcmp(hash_hex, stored_hash) == 0) {
            verified = 1;
            needs_upgrade = 1;
        }
    }

    if (!verified) {
        snprintf(error, error_size, "用户名或密码错误");
        sqlite3_finalize(stmt);
        return -1;
    }
    sqlite3_finalize(stmt);

    // 自动升级旧哈希到 PBKDF2（参数化查询）
    if (needs_upgrade) {
        char new_hash[512];
        hash_password(password, NULL, new_hash, sizeof(new_hash));
        const char *upgrade_sql =
            "UPDATE users SET password_hash=?, salt='' WHERE username=?";
        sqlite3_stmt *ustmt;
        if (sqlite3_prepare_v2(g_db, upgrade_sql, -1, &ustmt, NULL) == SQLITE_OK) {
            sqlite3_bind_text(ustmt, 1, new_hash, -1, SQLITE_STATIC);
            sqlite3_bind_text(ustmt, 2, username, -1, SQLITE_STATIC);
            sqlite3_step(ustmt);
            sqlite3_finalize(ustmt);
        }
        log_info("Auto-upgraded password hash for user '%s' to PBKDF2", username);
    }

    // 生成 token
    generate_token(token, token_size);

    // 存储会话
    EnterCriticalSection(&session_lock);
    Session *s = malloc(sizeof(Session));
    if (s) {
        strncpy(s->token, token, 64);
        s->token[64] = '\0';
        strncpy(s->username, username, 63);
        s->username[63] = '\0';
        s->created_at = time(NULL);
        s->next = session_head;
        session_head = s;
    }
    LeaveCriticalSection(&session_lock);

    if (!s) {
        snprintf(error, error_size, "服务器内部错误");
        return -1;
    }
    return 0;
}

int auth_change_password_by_token(const char *token, const char *new_password, char *error, size_t error_size) {
    if (!auth_initialized || !token || !new_password || !error) return -1;
    if (strlen(new_password) < 4 || strlen(new_password) > 64) {
        snprintf(error, error_size, "新密码长度需在 4-64 字符之间");
        return -1;
    }

    // 通过 token 验证身份
    char username[64];
    if (auth_verify(token, username, sizeof(username)) != 0) {
        snprintf(error, error_size, "登录已过期，请重新登录");
        return -1;
    }

    // 使用 PBKDF2-HMAC-SHA256 生成新哈希
    char new_hash[512];
    hash_password(new_password, NULL, new_hash, sizeof(new_hash));

    // 参数化查询更新密码
    const char *update_sql =
        "UPDATE users SET password_hash=?, salt='' WHERE username=?";
    sqlite3_stmt *ustmt;
    if (sqlite3_prepare_v2(g_db, update_sql, -1, &ustmt, NULL) == SQLITE_OK) {
        sqlite3_bind_text(ustmt, 1, new_hash, -1, SQLITE_STATIC);
        sqlite3_bind_text(ustmt, 2, username, -1, SQLITE_STATIC);
        if (sqlite3_step(ustmt) != SQLITE_DONE) {
            snprintf(error, error_size, "更新失败: %s", sqlite3_errmsg(g_db));
            sqlite3_finalize(ustmt);
            return -1;
        }
        sqlite3_finalize(ustmt);
    } else {
        snprintf(error, error_size, "更新失败: 数据库错误");
        return -1;
    }
    return 0;
}

int auth_verify(const char *token, char *username, size_t username_size) {
    if (!token || !username) return -1;

    time_t now = time(NULL);
    EnterCriticalSection(&session_lock);

    // Walk the linked list, removing expired sessions as we go
    Session *prev = NULL;
    Session *s = session_head;
    while (s) {
        if (now - s->created_at > SESSION_TTL) {
            // Expired — unlink and free
            Session *expired = s;
            if (prev) prev->next = s->next;
            else session_head = s->next;
            s = s->next;
            free(expired);
            continue;
        }
        if (strcmp(s->token, token) == 0) {
            strncpy(username, s->username, username_size - 1);
            username[username_size - 1] = '\0';
            LeaveCriticalSection(&session_lock);
            return 0;
        }
        prev = s;
        s = s->next;
    }
    LeaveCriticalSection(&session_lock);
    return -1;
}

void auth_cleanup_expired_sessions(void) {
    EnterCriticalSection(&session_lock);
    time_t now = time(NULL);
    Session *prev = NULL;
    Session *s = session_head;
    int removed = 0;
    while (s) {
        if (now - s->created_at > SESSION_TTL) {
            Session *expired = s;
            if (prev) prev->next = s->next;
            else session_head = s->next;
            s = s->next;
            free(expired);
            removed++;
            continue;
        }
        prev = s;
        s = s->next;
    }
    LeaveCriticalSection(&session_lock);
    if (removed > 0) {
        log_info("Cleaned up %d expired session(s)", removed);
    }
}

// ============== 速率限制实现 ==============
static unsigned int hash_ip(const char *ip) {
    unsigned int h = 5381;
    while (*ip) { h = ((h << 5) + h) + (unsigned char)*ip; ip++; }
    return h % RATE_LIMIT_BUCKETS;
}

int auth_check_rate_limit(const char *ip, char *error, size_t error_size) {
    if (!ip || !error) return -1;
    if (!rate_limit_initialized) return 0;

    time_t now = time(NULL);
    unsigned int bucket = hash_ip(ip);

    EnterCriticalSection(&rate_limit_lock);
    RateLimitEntry *entry = rate_limit_buckets[bucket];
    while (entry) {
        if (strcmp(entry->ip, ip) == 0) break;
        entry = entry->next;
    }

    if (entry) {
        // Check if currently blocked
        if (entry->blocked_until > 0 && now < entry->blocked_until) {
            int remaining = (int)(entry->blocked_until - now);
            snprintf(error, error_size,
                     "登录尝试过于频繁，请在 %d 秒后重试", remaining);
            LeaveCriticalSection(&rate_limit_lock);
            return -1;
        }
        // Reset window if expired
        if (now - entry->first_failure > RATE_LIMIT_WINDOW) {
            entry->failure_count = 0;
            entry->first_failure = now;
            entry->blocked_until = 0;
        }
    }
    LeaveCriticalSection(&rate_limit_lock);
    return 0;
}

void auth_record_login_result(const char *ip, int success) {
    if (!ip || !rate_limit_initialized) return;

    time_t now = time(NULL);
    unsigned int bucket = hash_ip(ip);

    EnterCriticalSection(&rate_limit_lock);
    RateLimitEntry *prev = NULL;
    RateLimitEntry *entry = rate_limit_buckets[bucket];
    while (entry) {
        if (strcmp(entry->ip, ip) == 0) break;
        prev = entry;
        entry = entry->next;
    }

    if (!entry) {
        // New entry
        entry = malloc(sizeof(RateLimitEntry));
        if (!entry) { LeaveCriticalSection(&rate_limit_lock); return; }
        memset(entry, 0, sizeof(RateLimitEntry));
        strncpy(entry->ip, ip, 63);
        entry->next = rate_limit_buckets[bucket];
        rate_limit_buckets[bucket] = entry;
    }

    if (success) {
        // Clear on success
        entry->failure_count = 0;
        entry->blocked_until = 0;
    } else {
        // Record failure
        if (entry->failure_count == 0 || now - entry->first_failure > RATE_LIMIT_WINDOW) {
            entry->first_failure = now;
            entry->failure_count = 1;
        } else {
            entry->failure_count++;
        }
        if (entry->failure_count >= RATE_LIMIT_MAX_FAILURES) {
            entry->blocked_until = now + RATE_LIMIT_BLOCK;
            log_warn("IP %s blocked for %d seconds (%d failures)",
                   ip, RATE_LIMIT_BLOCK, entry->failure_count);
        }
    }
    LeaveCriticalSection(&rate_limit_lock);
}
