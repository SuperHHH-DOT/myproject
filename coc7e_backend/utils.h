#ifndef UTILS_H
#define UTILS_H

#include <stddef.h>
#include <stdint.h>

// 已有的函数
unsigned char *base64_decode(const char *input, size_t *out_len);
void base64_encode(const unsigned char *input, size_t len, char *output);
void sha1(const char *input, size_t len, unsigned char *hash);
void sha256(const unsigned char *input, size_t len, unsigned char *hash);
void hmac_sha256(const unsigned char *key, size_t key_len, const unsigned char *data, size_t data_len, unsigned char *mac);
int pbkdf2_hmac_sha256(const char *password, size_t password_len, const unsigned char *salt, size_t salt_len, unsigned int iterations, unsigned char *derived_key, size_t key_len);
char *json_extract_string(const char *json, const char *key);
char *json_extract_raw(const char *json, const char *key);
int validate_card_json(const char *card);
char *escape_json_string(const char *str);
int ensure_directory(const char *dir);

// 👇 新增这两个函数声明（解决 db.c 报错）
char* read_file_to_string(const char* path);
int write_file_bytes(const char* path, const void* data, size_t length);

#endif