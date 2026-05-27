#include "logger.h"
#include <stdio.h>
#include <stdlib.h>
#include <string.h>
#include <time.h>
#include <stdarg.h>
#include <windows.h>

static FILE *g_log_file = NULL;
static int g_log_level = LOG_INFO;
static int g_max_size_mb = 10;
static char g_log_path[512] = "";
static CRITICAL_SECTION g_log_lock;
static int g_log_initialized = 0;

static const char *level_names[] = { "DEBUG", "INFO", "WARN", "ERROR" };

void log_init(const char *file_path, int level, int max_size_mb) {
    if (g_log_initialized) return;
    InitializeCriticalSection(&g_log_lock);
    g_log_level = level;
    g_max_size_mb = max_size_mb;
    strncpy(g_log_path, file_path, sizeof(g_log_path) - 1);
    g_log_path[sizeof(g_log_path) - 1] = 0;

    // 创建日志目录
    char dir[512];
    strncpy(dir, file_path, sizeof(dir) - 1);
    dir[sizeof(dir) - 1] = 0;
    char *last_slash = strrchr(dir, '/');
    if (!last_slash) last_slash = strrchr(dir, '\\');
    if (last_slash) {
        *last_slash = 0;
        CreateDirectory(dir, NULL);
    }

    g_log_initialized = 1;
}

static void rotate_log(void) {
    if (!g_log_file || strlen(g_log_path) == 0) return;
    long size = ftell(g_log_file);
    if (size < g_max_size_mb * 1024 * 1024) return;

    fclose(g_log_file);
    g_log_file = NULL;

    // 轮转: backend.log → backend.log.1 → backend.log.2
    char old_path[512], new_path[512];
    for (int i = 3; i >= 0; i--) {
        if (i == 0) {
            snprintf(old_path, sizeof(old_path), "%s", g_log_path);
        } else {
            snprintf(old_path, sizeof(old_path), "%s.%d", g_log_path, i);
        }
        snprintf(new_path, sizeof(new_path), "%s.%d", g_log_path, i + 1);
        if (i == 3) {
            DeleteFile(new_path);
        } else {
            MoveFile(old_path, new_path);
        }
    }

    g_log_file = fopen(g_log_path, "a");
}

static void log_write(int level, const char *fmt, va_list args) {
    if (!g_log_initialized) return;
    if (level < g_log_level) return;

    EnterCriticalSection(&g_log_lock);

    // 时间戳
    char timestamp[32];
    time_t now = time(NULL);
    struct tm *tm_info = localtime(&now);
    strftime(timestamp, sizeof(timestamp), "%Y-%m-%d %H:%M:%S", tm_info);

    // 格式化消息
    char message[4096];
    va_list args_copy;
    va_copy(args_copy, args);
    vsnprintf(message, sizeof(message), fmt, args_copy);
    va_end(args_copy);

    // 命令行输出
    printf("[%s] [%s] %s\n", timestamp, level_names[level], message);
    fflush(stdout);

    // 文件输出
    if (g_log_path[0] && g_log_file) {
        rotate_log();
        if (g_log_file) {
            fprintf(g_log_file, "[%s] [%s] %s\n", timestamp, level_names[level], message);
            fflush(g_log_file);
        }
    } else if (g_log_path[0] && !g_log_file) {
        g_log_file = fopen(g_log_path, "a");
        if (g_log_file) {
            fprintf(g_log_file, "[%s] [%s] %s\n", timestamp, level_names[level], message);
            fflush(g_log_file);
        }
    }

    LeaveCriticalSection(&g_log_lock);
}

void log_debug(const char *fmt, ...) {
    va_list args;
    va_start(args, fmt);
    log_write(LOG_DEBUG, fmt, args);
    va_end(args);
}

void log_info(const char *fmt, ...) {
    va_list args;
    va_start(args, fmt);
    log_write(LOG_INFO, fmt, args);
    va_end(args);
}

void log_warn(const char *fmt, ...) {
    va_list args;
    va_start(args, fmt);
    log_write(LOG_WARN, fmt, args);
    va_end(args);
}

void log_error(const char *fmt, ...) {
    va_list args;
    va_start(args, fmt);
    log_write(LOG_ERROR, fmt, args);
    va_end(args);
}
