#include "config_loader.h"
#include <stdio.h>
#include <stdlib.h>
#include <string.h>
#include <ctype.h>

static ConfigEntry g_config[MAX_CONFIG_ENTRIES];
static int g_config_count = 0;

static void trim(char *str) {
    char *end;
    while (isspace((unsigned char)*str)) str++;
    if (*str == 0) return;
    end = str + strlen(str) - 1;
    while (end > str && isspace((unsigned char)*end)) end--;
    *(end + 1) = 0;
}

int load_config(const char *path) {
    FILE *fp = fopen(path, "r");
    if (!fp) return 0;  // 配置文件不存在不算错误，使用默认值

    g_config_count = 0;
    char line[512];
    char current_section[64] = "";

    while (fgets(line, sizeof(line), fp) && g_config_count < MAX_CONFIG_ENTRIES) {
        trim(line);
        if (line[0] == '#' || line[0] == ';' || line[0] == 0) continue;
        if (line[0] == '[') {
            char *end = strchr(line, ']');
            if (end) {
                *end = 0;
                strncpy(current_section, line + 1, sizeof(current_section) - 1);
                current_section[sizeof(current_section) - 1] = 0;
            }
            continue;
        }
        char *eq = strchr(line, '=');
        if (!eq) continue;
        *eq = 0;
        char *key = line;
        char *value = eq + 1;
        trim(key);
        trim(value);
        if (key[0] == 0 || current_section[0] == 0) continue;

        strncpy(g_config[g_config_count].section, current_section, sizeof(g_config[g_config_count].section) - 1);
        strncpy(g_config[g_config_count].key, key, sizeof(g_config[g_config_count].key) - 1);
        strncpy(g_config[g_config_count].value, value, sizeof(g_config[g_config_count].value) - 1);
        g_config_count++;
    }
    fclose(fp);
    return 1;
}

const char *config_get_str(const char *section, const char *key, const char *default_val) {
    for (int i = 0; i < g_config_count; i++) {
        if (strcmp(g_config[i].section, section) == 0 && strcmp(g_config[i].key, key) == 0) {
            return g_config[i].value;
        }
    }
    return default_val;
}

int config_get_int(const char *section, const char *key, int default_val) {
    const char *str = config_get_str(section, key, NULL);
    if (!str) return default_val;
    return atoi(str);
}
