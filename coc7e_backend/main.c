#include <stdio.h>
#include <stdlib.h>
#include <string.h>
#include <ctype.h>
#include <time.h>
#include "db.h"
#include "ai_bridge.h"
#include "word_parser.h"
#include "utils.h"

#ifdef _WIN32
#include <winsock2.h>
#include <ws2tcpip.h>
#include <windows.h>
#pragma comment(lib, "ws2_32.lib")
#define close closesocket
#else
#include <sys/types.h>
#include <sys/socket.h>
#include <netinet/in.h>
#include <arpa/inet.h>
#include <unistd.h>
#include <pthread.h>
#endif

#define SERVER_PORT 8080
#define BUFFER_SIZE 65536
#define MAX_WS_CLIENTS 32
#define WS_KEY_LEN 256

// WebSocket 客户端管理
static int ws_clients[MAX_WS_CLIENTS] = {0};
static int client_count = 0;

#ifdef _WIN32
CRITICAL_SECTION ws_mutex;
#else
pthread_mutex_t ws_mutex = PTHREAD_MUTEX_INITIALIZER;
#endif

static void normalize_path(char *path) {
    for (size_t i = 0; path[i]; ++i) {
        if (path[i] == '\\') path[i] = '/';
    }
}

// 线程安全：添加WebSocket客户端
static void add_ws_client(int sock) {
#ifdef _WIN32
    EnterCriticalSection(&ws_mutex);
#else
    pthread_mutex_lock(&ws_mutex);
#endif
    for (int i = 0; i < MAX_WS_CLIENTS; i++) {
        if (ws_clients[i] == 0) {
            ws_clients[i] = sock;
            client_count++;
            break;
        }
    }
#ifdef _WIN32
    LeaveCriticalSection(&ws_mutex);
#else
    pthread_mutex_unlock(&ws_mutex);
#endif
}

// 线程安全：移除WebSocket客户端
static void remove_ws_client(int sock) {
#ifdef _WIN32
    EnterCriticalSection(&ws_mutex);
#else
    pthread_mutex_lock(&ws_mutex);
#endif
    for (int i = 0; i < MAX_WS_CLIENTS; i++) {
        if (ws_clients[i] == sock) {
            ws_clients[i] = 0;
            client_count--;
            break;
        }
    }
#ifdef _WIN32
    LeaveCriticalSection(&ws_mutex);
#else
    pthread_mutex_unlock(&ws_mutex);
#endif
}

// WebSocket 广播消息（所有在线客户端）
void ws_broadcast(const char *message) {
    if (client_count == 0) return;

#ifdef _WIN32
    EnterCriticalSection(&ws_mutex);
#else
    pthread_mutex_lock(&ws_mutex);
#endif

    for (int i = 0; i < MAX_WS_CLIENTS; i++) {
        int sock = ws_clients[i];
        if (sock <= 0) continue;

        unsigned char frame[1024];
        int len = strlen(message);
        frame[0] = 0x81;
        frame[1] = (len <= 125) ? len : 126;
        int pos = 2;

        if (len > 125) {
            frame[2] = (len >> 8) & 0xFF;
            frame[3] = len & 0xFF;
            pos = 4;
        }

        memcpy(frame + pos, message, len);
        send(sock, (char*)frame, pos + len, 0);
    }

#ifdef _WIN32
    LeaveCriticalSection(&ws_mutex);
#else
    pthread_mutex_unlock(&ws_mutex);
#endif
}

// 计算WebSocket Accept Key
static void compute_accept_key(const char *key, char *out) {
    const char *magic = "258EAFA5-E914-47DA-95CA-C5AB0DC85B11";
    char buf[WS_KEY_LEN];
    snprintf(buf, sizeof(buf), "%s%s", key, magic);
    
    unsigned char hash[20];
    sha1(buf, strlen(buf), hash);
    
    base64_encode(hash, 20, out);
}

// WebSocket 握手
static int websocket_handshake(int client, char *buffer) {
    char key[WS_KEY_LEN] = {0};
    char *k = strstr(buffer, "Sec-WebSocket-Key: ");
    if (!k) return 0;
    k += 19;
    char *end = strstr(k, "\r\n");
    if (!end) return 0;
    *end = 0;
    strncpy(key, k, sizeof(key)-1);

    char accept[WS_KEY_LEN] = {0};
    compute_accept_key(key, accept);

    char response[2048];
    snprintf(response, sizeof(response),
        "HTTP/1.1 101 Switching Protocols\r\n"
        "Upgrade: websocket\r\n"
        "Connection: Upgrade\r\n"
        "Sec-WebSocket-Accept: %s\r\n"
        "Access-Control-Allow-Origin: *\r\n\r\n",
        accept);

    send(client, response, strlen(response), 0);
    add_ws_client(client);
    return 1;
}

// 统一响应（带跨域）
static void send_response(int client, const char *status, const char *body) {
    char header[1024];
    int body_length = (int)strlen(body);
    snprintf(header, sizeof(header),
    "HTTP/1.1 %s\r\n"
    "Content-Type: application/json; charset=utf-8\r\n"
    "Access-Control-Allow-Origin: *\r\n"
    "Access-Control-Allow-Methods: GET, POST, OPTIONS\r\n"
    "Access-Control-Allow-Headers: Content-Type\r\n"
    "Content-Length: %d\r\n\r\n",
    status, body_length);

    send(client, header, strlen(header), 0);
    send(client, body, body_length, 0);
}

static int read_request(int client, char *method, char *path, char **body) {
    char buffer[BUFFER_SIZE];
    int received = recv(client, buffer, sizeof(buffer)-1, 0);
    if (received <= 0) return 0;
    buffer[received] = '\0';

    char *header_end = strstr(buffer, "\r\n\r\n");
    if (!header_end) return 0;
    *header_end = 0;

    char *line = strtok(buffer, "\r\n");
    if (!line || sscanf(line, "%15s %255s", method, path) != 2) return 0;
    normalize_path(path);

    int content_length = 0;
    char *cursor = line;
    while ((cursor = strstr(cursor, "Content-Length:"))) {
        cursor += 16;
        content_length = atoi(cursor);
    }

    *body = NULL;
    if (content_length > 0) {
        char *start = header_end + 4;
        *body = malloc(content_length + 1);
        memcpy(*body, start, received - (start - buffer));
        (*body)[content_length] = 0;
    }
    return 1;
}

static void handle_card_upload(int client, const char *body) {
    if (!body) { send_response(client, "400", "{\"success\":0}"); return; }
    char *owner = json_extract_string(body, "owner");
    char *nick = json_extract_string(body, "nickname");
    char *avatar = json_extract_string(body, "avatar");
    char *card = json_extract_raw(body, "card");
    if (!owner || !nick || !card) { send_response(client, "400", "{}"); goto end; }
    save_card_record(owner, nick, avatar?avatar:"?", card);
    send_response(client, "200 OK", "{\"success\":true}");
end:
    free(owner); free(nick); free(avatar); free(card);
}

static void handle_module_upload(int client, const char *body) {
    if (!body) { send_response(client, "400", "{}"); return; }
    send_response(client, "200 OK", "{\"success\":true,\"room_id\":\"test\"}");
}

static void handle_room_chat_post(int client, const char *path, const char *body) {
    const char *room_id = path + 10;
    char *slash = strchr(room_id, '/');
    if (!slash || strcmp(slash, "/chat")) { send_response(client, "404", "{}"); return; }

    char room[64] = {0};
    strncpy(room, room_id, slash - room_id);
    if (!body) { send_response(client, "400", "{}"); return; }

    char *sender = json_extract_string(body, "sender");
    char *nick = json_extract_string(body, "nickname");
    char *avatar = json_extract_string(body, "avatar");
    char *msg = json_extract_string(body, "message");
    if (!sender || !nick || !msg) goto end;

    append_chat_message(room, sender, nick, avatar?avatar:"?", msg);
    ws_broadcast(msg); // 实时推送到前端

    // AI 自动回复
    if (strcmp(sender, "kp")) {
        char ai[2048];
        if (ai_generate_reply(room, sender, msg, ai, sizeof(ai)) == 0) {
            append_chat_message(room, "kp", "kp", "?", ai);
            ws_broadcast(ai);
        }
    }
    send_response(client, "200 OK", "{\"success\":true}");
end:
    free(sender); free(nick); free(avatar); free(msg);
}

static void handle_room_chat_get(int client, const char *path) {
    send_response(client, "200 OK", "{\"success\":true,\"messages\":[]}");
}

int main(void) {
#ifdef _WIN32
    InitializeCriticalSection(&ws_mutex);
    WSADATA wsa; WSAStartup(MAKEWORD(2,2), &wsa);
#endif

    int server = socket(AF_INET, SOCK_STREAM, 0);
    struct sockaddr_in addr = {AF_INET, htons(SERVER_PORT), INADDR_ANY};
    bind(server, (struct sockaddr*)&addr, sizeof(addr));
    listen(server, 10);
    printf("COC7e 后端已启动 → HTTP:8080 | WebSocket: ws://localhost:8080/ws\n");

    while (1) {
        int client = accept(server, NULL, NULL);
        char method[16], path[512];
        char *body = NULL;

        if (!read_request(client, method, path, &body)) {
            close(client); free(body); continue;
        }

        // 处理 WebSocket 连接
        if (strcmp(path, "/ws") == 0 && strstr(body, "Upgrade: websocket")) {
            websocket_handshake(client, body);
            free(body);
            continue;
        }

        // 处理 OPTIONS 跨域预检
        if (strcmp(method, "OPTIONS") == 0) {
            send_response(client, "204 No Content", "");
            close(client); free(body); continue;
        }

        // 原有 HTTP 路由
        if (strcmp(method, "POST") == 0 && !strcmp(path, "/api/card/upload"))
            handle_card_upload(client, body);
        else if (strcmp(method, "POST") == 0 && !strcmp(path, "/api/module/upload"))
            handle_module_upload(client, body);
        else if (strcmp(method, "POST") == 0 && !strncmp(path, "/api/room/", 10))
            handle_room_chat_post(client, path, body);
        else if (strcmp(method, "GET") == 0 && !strncmp(path, "/api/room/", 10))
            handle_room_chat_get(client, path);
        else
            send_response(client, "404 Not Found", "{\"success\":false}");

        free(body);
        close(client);
    }

#ifdef _WIN32
    WSACleanup();
    DeleteCriticalSection(&ws_mutex);
#endif
    return 0;
}