#ifndef DB_H
#define DB_H

#include <stddef.h>

int ensure_data_directories(void);
int validate_card_json(const char *json);
int save_card_record(const char *owner, const char *nickname, const char *avatar, const char *card_json);
int backup_card_record(const char *owner, const char *card_json);
int save_module_file(const char *room_id, const char *filename, const unsigned char *data, size_t length);
int create_room_record(const char *room_id, const char *owner, const char *nickname, const char *avatar, const char *module_name, const char *module_text, int max_players);
int append_chat_message(const char *room_id, const char *sender, const char *nickname, const char *avatar, const char *message);
char *load_room_chat(const char *room_id, const char *since_timestamp);
char *load_room_status(const char *room_id);
char *read_module_text(const char *room_id);
char *generate_uuid(void);

#endif // DB_H
