#include "db.h"
#include "utils.h"
#include "config_loader.h"
#include <stdio.h>
#include <stdlib.h>
#include <string.h>
#include <time.h>

static char CARD_DB[256];
static char ROOM_DB[256];
static char MODULE_DIR[256];
static char CHAT_PREFIX[256];
static char BACKUP_DIR[256];
static int paths_initialized = 0;

static void init_paths(void) {
    if (paths_initialized) return;
    const char *data_dir = config_get_str("storage", "data_dir", "data");
    const char *backup_dir = config_get_str("storage", "backup_dir", "backups");
    snprintf(CARD_DB, sizeof(CARD_DB), "%s/cards.ldjson", data_dir);
    snprintf(ROOM_DB, sizeof(ROOM_DB), "%s/rooms.ldjson", data_dir);
    snprintf(MODULE_DIR, sizeof(MODULE_DIR), "%s/modules", data_dir);
    snprintf(CHAT_PREFIX, sizeof(CHAT_PREFIX), "%s/chat_", data_dir);
    snprintf(BACKUP_DIR, sizeof(BACKUP_DIR), "%s/cards", backup_dir);
    paths_initialized = 1;
}

int ensure_data_directories(void) {
    init_paths();
    if (ensure_directory(config_get_str("storage", "data_dir", "data")) != 0) return -1;
    if (ensure_directory(MODULE_DIR) != 0) return -1;
    if (ensure_directory(config_get_str("storage", "backup_dir", "backups")) != 0) return -1;
    if (ensure_directory(BACKUP_DIR) != 0) return -1;
    return 0;
}


static int append_line(const char *path, const char *line) {
    FILE *fp = fopen(path, "a");
    if (!fp) return -1;
    fprintf(fp, "%s\n", line);
    fclose(fp);
    return 0;
}

int save_card_record(const char *owner, const char *nickname, const char *avatar, const char *card_json) {
    if (!owner || !nickname || !card_json) return -1;
    char *owner_e = escape_json_string(owner);
    char *nickname_e = escape_json_string(nickname);
    char *avatar_e = escape_json_string(avatar ? avatar : "?");
    if (!owner_e || !nickname_e || !avatar_e) {
        free(owner_e); free(nickname_e); free(avatar_e);
        return -1;
    }
    char timestamp[32];
    time_t now = time(NULL);
    snprintf(timestamp, sizeof(timestamp), "%ld", (long)now);
    char line[16384];
    snprintf(line, sizeof(line), "{\"owner\": \"%s\", \"nickname\": \"%s\", \"avatar\": \"%s\", \"timestamp\": %s, \"card\": %s}", owner_e, nickname_e, avatar_e, timestamp, card_json);
    int result = append_line(CARD_DB, line);
    free(owner_e); free(nickname_e); free(avatar_e);
    return result;
}

int backup_card_record(const char *owner, const char *card_json) {
    if (!owner || !card_json) return -1;
    char *owner_e = escape_json_string(owner);
    char timestamp[32];
    time_t now = time(NULL);
    snprintf(timestamp, sizeof(timestamp), "%ld", (long)now);
    char filename[512];
    snprintf(filename, sizeof(filename), "%s/card-%s-%s.json", BACKUP_DIR, owner_e ? owner_e : "unknown", timestamp);
    char *content = (char *)card_json;
    FILE *fp = fopen(filename, "w");
    if (!fp) {
        free(owner_e);
        return -1;
    }
    fprintf(fp, "%s\n", content);
    fclose(fp);
    free(owner_e);
    return 0;
}

int save_module_file(const char *room_id, const char *filename, const unsigned char *data, size_t length) {
    if (!room_id || !filename || !data) return -1;
    char path[512];
    snprintf(path, sizeof(path), "%s/%s", MODULE_DIR, filename);
    return write_file_bytes(path, data, length);
}

int create_room_record(const char *room_id, const char *owner, const char *nickname, const char *avatar, const char *module_name, const char *module_text, int max_players) {
    if (!room_id || !owner || !nickname || !module_name) return -1;
    char *owner_e = escape_json_string(owner);
    char *nickname_e = escape_json_string(nickname);
    char *avatar_e = escape_json_string(avatar ? avatar : "?");
    char *module_name_e = escape_json_string(module_name);
    if (!owner_e || !nickname_e || !avatar_e || !module_name_e) {
        free(owner_e); free(nickname_e); free(avatar_e); free(module_name_e);
        return -1;
    }
    char timestamp[32];
    time_t now = time(NULL);
    snprintf(timestamp, sizeof(timestamp), "%ld", (long)now);
    char line[16384];
    snprintf(line, sizeof(line), "{\"room_id\": \"%s\", \"owner\": \"%s\", \"nickname\": \"%s\", \"avatar\": \"%s\", \"module_name\": \"%s\", \"status\": \"active\", \"created_at\": %s, \"max_players\": %d}", room_id, owner_e, nickname_e, avatar_e, module_name_e, timestamp, max_players);
    int result = append_line(ROOM_DB, line);
    if (result != 0) {
        free(owner_e); free(nickname_e); free(avatar_e); free(module_name_e);
        return result;
    }
    char module_text_path[512];
    snprintf(module_text_path, sizeof(module_text_path), "%s/%s.txt", MODULE_DIR, room_id);
    result = write_file_bytes(module_text_path, (const unsigned char *)module_text, strlen(module_text));
    free(owner_e); free(nickname_e); free(avatar_e); free(module_name_e);
    return result;
}

int append_chat_message(const char *room_id, const char *sender, const char *nickname, const char *avatar, const char *message) {
    if (!room_id || !sender || !nickname || !message) return -1;
    char *sender_e = escape_json_string(sender);
    char *nickname_e = escape_json_string(nickname);
    char *avatar_e = escape_json_string(avatar ? avatar : "?");
    char *message_e = escape_json_string(message);
    if (!sender_e || !nickname_e || !avatar_e || !message_e) {
        free(sender_e); free(nickname_e); free(avatar_e); free(message_e);
        return -1;
    }
    char path[512];
    snprintf(path, sizeof(path), "%s%s.ldjson", CHAT_PREFIX, room_id);
    char timestamp[32];
    time_t now = time(NULL);
    snprintf(timestamp, sizeof(timestamp), "%ld", (long)now);
    char line[16384];
    snprintf(line, sizeof(line), "{\"sender\": \"%s\", \"nickname\": \"%s\", \"avatar\": \"%s\", \"message\": \"%s\", \"timestamp\": %s}", sender_e, nickname_e, avatar_e, message_e, timestamp);
    int result = append_line(path, line);
    free(sender_e); free(nickname_e); free(avatar_e); free(message_e);
    return result;
}

char *load_room_chat(const char *room_id, const char *since_timestamp) {
    char path[512];
    snprintf(path, sizeof(path), "%s%s.ldjson", CHAT_PREFIX, room_id);
    char *content = read_file_to_string(path);
    if (!content) return NULL;
    if (!since_timestamp || strlen(since_timestamp) == 0) {
        size_t len = strlen(content) + 3;
        char *result = (char *)malloc(len);
        if (!result) { free(content); return NULL; }
        snprintf(result, len, "[%s]", content);
        free(content);
        return result;
    }
    char *result = NULL;
    result = (char *)malloc(2);
    if (!result) { free(content); return NULL; }
    strcpy(result, "[");
    int first = 1;
    char *line = strtok(content, "\n");
    while (line) {
        const char *ts_pos = strstr(line, "\"timestamp\":");
        if (ts_pos) {
            ts_pos += strlen("\"timestamp\":");
            long ts = atol(ts_pos);
            long since = atol(since_timestamp);
            if (ts > since) {
                size_t old_len = strlen(result);
                size_t line_len = strlen(line);
                result = (char *)realloc(result, old_len + line_len + 3);
                if (!result) break;
                if (!first) strcat(result, ",");
                strcat(result, line);
                first = 0;
            }
        }
        line = strtok(NULL, "\n");
    }
    size_t final_len = strlen(result);
    result = (char *)realloc(result, final_len + 2);
    strcat(result, "]");
    free(content);
    return result;
}

char *load_room_status(const char *room_id) {
    char *content = read_file_to_string(ROOM_DB);
    if (!content) return NULL;
    char *line = strtok(content, "\n");
    while (line) {
        if (strstr(line, room_id)) {
            char *result = strdup(line);
            free(content);
            return result;
        }
        line = strtok(NULL, "\n");
    }
    free(content);
    return NULL;
}

char *read_module_text(const char *room_id) {
    char path[512];
    snprintf(path, sizeof(path), "%s/%s.txt", MODULE_DIR, room_id);
    return read_file_to_string(path);
}

char *generate_uuid(void) {
    const char *chars = "0123456789abcdef";
    char *uuid = (char *)malloc(37);
    if (!uuid) return NULL;
    srand((unsigned int)time(NULL) ^ (unsigned int)clock());
    for (int i = 0; i < 36; ++i) {
        switch (i) {
        case 8: case 13: case 18: case 23:
            uuid[i] = '-';
            break;
        default:
            uuid[i] = chars[rand() % 16];
            break;
        }
    }
    uuid[36] = '\0';
    return uuid;
}
