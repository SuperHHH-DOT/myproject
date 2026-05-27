#ifndef AUTH_H
#define AUTH_H

#include <stddef.h>

int auth_init(void);
int auth_register(const char *username, const char *password, char *error, size_t error_size);
int auth_login(const char *username, const char *password, char *token, size_t token_size, char *error, size_t error_size);
int auth_verify(const char *token, char *username, size_t username_size);
int auth_change_password_by_token(const char *token, const char *new_password, char *error, size_t error_size);
void auth_cleanup_expired_sessions(void);
int  auth_check_rate_limit(const char *ip, char *error, size_t error_size);
void auth_record_login_result(const char *ip, int success);

#endif
