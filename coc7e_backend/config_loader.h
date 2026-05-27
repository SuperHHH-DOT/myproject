#ifndef CONFIG_LOADER_H
#define CONFIG_LOADER_H

#define MAX_CONFIG_ENTRIES 64

typedef struct {
    char section[64];
    char key[64];
    char value[256];
} ConfigEntry;

int load_config(const char *path);
const char *config_get_str(const char *section, const char *key, const char *default_val);
int config_get_int(const char *section, const char *key, int default_val);

#endif
