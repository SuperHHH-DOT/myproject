#include "utils.h"
#include <stdio.h>
#include <stdlib.h>
#include <string.h>
#include <ctype.h>

// ============== Base64 编码/解码 ==============
static const char *b64_chars = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/";

unsigned char *base64_decode(const char *input, size_t *out_len) {
    if (!input || !out_len) return NULL;
    size_t len = strlen(input);
    if (len % 4 != 0) return NULL;
    *out_len = len / 4 * 3;
    if (input[len-1] == '=') (*out_len)--;
    if (input[len-2] == '=') (*out_len)--;

    unsigned char *decoded = malloc(*out_len + 1);
    if (!decoded) return NULL;

    int i, j, k;
    unsigned char sextet[4];
    for (i = 0, j = 0; i < len; i += 4) {
        for (k = 0; k < 4; k++) {
            if (input[i+k] == '=') sextet[k] = 0;
            else if (isalnum((unsigned char)input[i+k])) sextet[k] = strchr(b64_chars, input[i+k]) - b64_chars;
            else if (input[i+k] == '+') sextet[k] = 62;
            else if (input[i+k] == '/') sextet[k] = 63;
            else { free(decoded); return NULL; }
        }
        decoded[j++] = (sextet[0] << 2) | (sextet[1] >> 4);
        if (j < *out_len) decoded[j++] = (sextet[1] << 4) | (sextet[2] >> 2);
        if (j < *out_len) decoded[j++] = (sextet[2] << 6) | sextet[3];
    }
    decoded[*out_len] = '\0';
    return decoded;
}

void base64_encode(const unsigned char *input, size_t len, char *output) {
    if (!input || !output) return;
    int i, j;
    unsigned char sextet[3];
    for (i = 0, j = 0; i < len; i += 3) {
        sextet[0] = i < len ? input[i] : 0;
        sextet[1] = i+1 < len ? input[i+1] : 0;
        sextet[2] = i+2 < len ? input[i+2] : 0;

        output[j++] = b64_chars[sextet[0] >> 2];
        output[j++] = b64_chars[((sextet[0] & 0x03) << 4) | (sextet[1] >> 4)];
        output[j++] = b64_chars[((sextet[1] & 0x0F) << 2) | (sextet[2] >> 6)];
        output[j++] = b64_chars[sextet[2] & 0x3F];
    }
    if (len % 3 == 1) { output[j-2] = '='; output[j-1] = '='; }
    else if (len % 3 == 2) { output[j-1] = '='; }
    output[j] = '\0';
}

// ============== SHA1 哈希 (保留用于旧密码验证) ==============
#define SHA1_ROL(value, bits) (((value) << (bits)) | ((value) >> (32 - (bits))))
void sha1(const char *input, size_t len, unsigned char *hash) {
    uint32_t h0 = 0x67452301;
    uint32_t h1 = 0xEFCDAB89;
    uint32_t h2 = 0x98BADCFE;
    uint32_t h3 = 0x10325476;
    uint32_t h4 = 0xC3D2E1F0;

    size_t new_len = len + 1;
    while (new_len % 64 != 56) new_len++;
    unsigned char *buf = calloc(1, new_len + 64);
    memcpy(buf, input, len);
    buf[len] = 0x80;
    uint64_t bit_len = len * 8;
    for (int i = 0; i < 8; i++) buf[new_len + 7 - i] = (bit_len >> (i*8)) & 0xFF;

    for (int offset = 0; offset < new_len; offset += 64) {
        uint32_t w[80];
        for (int i = 0; i < 16; i++) {
            w[i] = (buf[offset + i*4] << 24) |
                   (buf[offset + i*4 + 1] << 16) |
                   (buf[offset + i*4 + 2] << 8) |
                   buf[offset + i*4 + 3];
        }
        for (int i = 16; i < 80; i++) {
            w[i] = SHA1_ROL(w[i-3] ^ w[i-8] ^ w[i-14] ^ w[i-16], 1);
        }

        uint32_t a = h0, b = h1, c = h2, d = h3, e = h4;
        for (int i = 0; i < 80; i++) {
            uint32_t f, k;
            if (i < 20) { f = (b & c) | (~b & d); k = 0x5A827999; }
            else if (i < 40) { f = b ^ c ^ d; k = 0x6ED9EBA1; }
            else if (i < 60) { f = (b & c) | (b & d) | (c & d); k = 0x8F1BBCDC; }
            else { f = b ^ c ^ d; k = 0xCA62C1D6; }
            uint32_t temp = SHA1_ROL(a, 5) + f + e + k + w[i];
            e = d; d = c; c = SHA1_ROL(b, 30); b = a; a = temp;
        }
        h0 += a; h1 += b; h2 += c; h3 += d; h4 += e;
    }
    free(buf);

    hash[0] = (h0 >> 24) & 0xFF; hash[1] = (h0 >> 16) & 0xFF;
    hash[2] = (h0 >> 8) & 0xFF; hash[3] = h0 & 0xFF;
    hash[4] = (h1 >> 24) & 0xFF; hash[5] = (h1 >> 16) & 0xFF;
    hash[6] = (h1 >> 8) & 0xFF; hash[7] = h1 & 0xFF;
    hash[8] = (h2 >> 24) & 0xFF; hash[9] = (h2 >> 16) & 0xFF;
    hash[10] = (h2 >> 8) & 0xFF; hash[11] = h2 & 0xFF;
    hash[12] = (h3 >> 24) & 0xFF; hash[13] = (h3 >> 16) & 0xFF;
    hash[14] = (h3 >> 8) & 0xFF; hash[15] = h3 & 0xFF;
    hash[16] = (h4 >> 24) & 0xFF; hash[17] = (h4 >> 16) & 0xFF;
    hash[18] = (h4 >> 8) & 0xFF; hash[19] = h4 & 0xFF;
}

// ============== SHA256 哈希 (FIPS 180-4) ==============
#define SHA256_ROTR(x, n) (((x) >> (n)) | ((x) << (32 - (n))))
#define SHA256_CH(x, y, z) (((x) & (y)) ^ (~(x) & (z)))
#define SHA256_MAJ(x, y, z) (((x) & (y)) ^ ((x) & (z)) ^ ((y) & (z)))
#define SHA256_BSIG0(x) (SHA256_ROTR(x, 2) ^ SHA256_ROTR(x, 13) ^ SHA256_ROTR(x, 22))
#define SHA256_BSIG1(x) (SHA256_ROTR(x, 6) ^ SHA256_ROTR(x, 11) ^ SHA256_ROTR(x, 25))
#define SHA256_SSIG0(x) (SHA256_ROTR(x, 7) ^ SHA256_ROTR(x, 18) ^ ((x) >> 3))
#define SHA256_SSIG1(x) (SHA256_ROTR(x, 17) ^ SHA256_ROTR(x, 19) ^ ((x) >> 10))

static const uint32_t sha256_k[64] = {
    0x428a2f98, 0x71374491, 0xb5c0fbcf, 0xe9b5dba5,
    0x3956c25b, 0x59f111f1, 0x923f82a4, 0xab1c5ed5,
    0xd807aa98, 0x12835b01, 0x243185be, 0x550c7dc3,
    0x72be5d74, 0x80deb1fe, 0x9bdc06a7, 0xc19bf174,
    0xe49b69c1, 0xefbe4786, 0x0fc19dc6, 0x240ca1cc,
    0x2de92c6f, 0x4a7484aa, 0x5cb0a9dc, 0x76f988da,
    0x983e5152, 0xa831c66d, 0xb00327c8, 0xbf597fc7,
    0xc6e00bf3, 0xd5a79147, 0x06ca6351, 0x14292967,
    0x27b70a85, 0x2e1b2138, 0x4d2c6dfc, 0x53380d13,
    0x650a7354, 0x766a0abb, 0x81c2c92e, 0x92722c85,
    0xa2bfe8a1, 0xa81a664b, 0xc24b8b70, 0xc76c51a3,
    0xd192e819, 0xd6990624, 0xf40e3585, 0x106aa070,
    0x19a4c116, 0x1e376c08, 0x2748774c, 0x34b0bcb5,
    0x391c0cb3, 0x4ed8aa4a, 0x5b9cca4f, 0x682e6ff3,
    0x748f82ee, 0x78a5636f, 0x84c87814, 0x8cc70208,
    0x90befffa, 0xa4506ceb, 0xbef9a3f7, 0xc67178f2
};

void sha256(const unsigned char *input, size_t len, unsigned char *hash) {
    uint32_t h[8] = {
        0x6a09e667, 0xbb67ae85, 0x3c6ef372, 0xa54ff53a,
        0x510e527f, 0x9b05688c, 0x1f83d9ab, 0x5be0cd19
    };

    size_t new_len = len + 1 + 8;
    size_t padded_len = ((new_len + 63) / 64) * 64;
    unsigned char *buf = calloc(1, padded_len);
    if (!buf) return;
    memcpy(buf, input, len);
    buf[len] = 0x80;

    uint64_t bit_len = len * 8;
    for (int i = 0; i < 8; i++)
        buf[padded_len - 1 - i] = (bit_len >> (i * 8)) & 0xFF;

    for (size_t offset = 0; offset < padded_len; offset += 64) {
        uint32_t w[64];
        for (int i = 0; i < 16; i++) {
            w[i] = ((uint32_t)buf[offset + i*4] << 24) |
                   ((uint32_t)buf[offset + i*4 + 1] << 16) |
                   ((uint32_t)buf[offset + i*4 + 2] << 8) |
                   (uint32_t)buf[offset + i*4 + 3];
        }
        for (int i = 16; i < 64; i++) {
            w[i] = SHA256_SSIG1(w[i-2]) + w[i-7] + SHA256_SSIG0(w[i-15]) + w[i-16];
        }

        uint32_t a = h[0], b = h[1], c = h[2], d = h[3];
        uint32_t e = h[4], f = h[5], g = h[6], h_val = h[7];

        for (int i = 0; i < 64; i++) {
            uint32_t t1 = h_val + SHA256_BSIG1(e) + SHA256_CH(e, f, g) + sha256_k[i] + w[i];
            uint32_t t2 = SHA256_BSIG0(a) + SHA256_MAJ(a, b, c);
            h_val = g; g = f; f = e; e = d + t1;
            d = c; c = b; b = a; a = t1 + t2;
        }

        h[0] += a; h[1] += b; h[2] += c; h[3] += d;
        h[4] += e; h[5] += f; h[6] += g; h[7] += h_val;
    }
    free(buf);

    for (int i = 0; i < 8; i++) {
        hash[i*4] = (h[i] >> 24) & 0xFF;
        hash[i*4+1] = (h[i] >> 16) & 0xFF;
        hash[i*4+2] = (h[i] >> 8) & 0xFF;
        hash[i*4+3] = h[i] & 0xFF;
    }
}

void hmac_sha256(const unsigned char *key, size_t key_len, const unsigned char *data, size_t data_len, unsigned char *mac) {
    unsigned char block_key[64];
    unsigned char o_key_pad[64];
    unsigned char i_key_pad[64];
    unsigned char inner_hash[32];

    if (key_len > 64) {
        sha256(key, key_len, block_key);
        memset(block_key + 32, 0, 32);
    } else {
        memcpy(block_key, key, key_len);
        memset(block_key + key_len, 0, 64 - key_len);
    }

    for (int i = 0; i < 64; i++) {
        i_key_pad[i] = block_key[i] ^ 0x36;
        o_key_pad[i] = block_key[i] ^ 0x5c;
    }

    unsigned char *inner_data = malloc(64 + data_len);
    if (!inner_data) return;
    memcpy(inner_data, i_key_pad, 64);
    memcpy(inner_data + 64, data, data_len);
    sha256(inner_data, 64 + data_len, inner_hash);
    free(inner_data);

    unsigned char *outer_data = malloc(64 + 32);
    if (!outer_data) return;
    memcpy(outer_data, o_key_pad, 64);
    memcpy(outer_data + 64, inner_hash, 32);
    sha256(outer_data, 64 + 32, mac);
    free(outer_data);
}

int pbkdf2_hmac_sha256(const char *password, size_t password_len, const unsigned char *salt, size_t salt_len, unsigned int iterations, unsigned char *derived_key, size_t key_len) {
    if (!password || !salt || !derived_key || iterations == 0 || key_len == 0) return -1;
    if (key_len > ((size_t)-1) / 2) return -1;

    unsigned char block[32];
    unsigned char *accumulator = malloc(key_len + 32);
    if (!accumulator) return -1;
    memset(accumulator, 0, key_len + 32);

    size_t blocks = (key_len + 31) / 32;

    for (size_t block_idx = 0; block_idx < blocks; block_idx++) {
        uint32_t counter = block_idx + 1;
        uint32_t be_counter;
        unsigned char *be_bytes = (unsigned char *)&be_counter;
        be_bytes[0] = (counter >> 24) & 0xFF;
        be_bytes[1] = (counter >> 16) & 0xFF;
        be_bytes[2] = (counter >> 8) & 0xFF;
        be_bytes[3] = counter & 0xFF;
        size_t salt_counter_len = salt_len + 4;
        unsigned char *salt_counter = malloc(salt_counter_len);
        if (!salt_counter) { free(accumulator); return -1; }
        memcpy(salt_counter, salt, salt_len);
        memcpy(salt_counter + salt_len, &be_counter, 4);

        hmac_sha256((const unsigned char *)password, password_len, salt_counter, salt_counter_len, block);
        unsigned char *u_result = malloc(32);
        if (!u_result) { free(salt_counter); free(accumulator); return -1; }
        memcpy(u_result, block, 32);

        for (unsigned int iter = 1; iter < iterations; iter++) {
            hmac_sha256((const unsigned char *)password, password_len, u_result, 32, u_result);
            for (int j = 0; j < 32; j++) block[j] ^= u_result[j];
        }

        size_t copy_len = (block_idx + 1) * 32 <= key_len ? 32 : key_len - block_idx * 32;
        memcpy(accumulator + block_idx * 32, block, copy_len);
        free(salt_counter);
        free(u_result);
    }

    memcpy(derived_key, accumulator, key_len);
    free(accumulator);
    return 0;
}

// ============== JSON 工具函数 ==============
char *json_extract_string(const char *json, const char *key) {
    (void)json; (void)key; return NULL;
}
char *json_extract_raw(const char *json, const char *key) {
    (void)json; (void)key; return NULL;
}
int validate_card_json(const char *card) {
    (void)card; return 1;
}

// JSON 转义（AI 必需）
char* escape_json_string(const char* str) {
    if (!str) return NULL;
    size_t len = strlen(str);
    char* out = malloc(len * 2 + 1);
    if (!out) return NULL;

    size_t j = 0;
    for (size_t i = 0; i < len; i++) {
        switch (str[i]) {
            case '"':  out[j++] = '\\'; out[j++] = '"'; break;
            case '\\': out[j++] = '\\'; out[j++] = '\\'; break;
            case '\n': out[j++] = '\\'; out[j++] = 'n'; break;
            case '\r': out[j++] = '\\'; out[j++] = 'r'; break;
            case '\t': out[j++] = '\\'; out[j++] = 't'; break;
            default: out[j++] = str[i]; break;
        }
    }
    out[j] = '\0';
    return out;
}

// ============== 目录创建（Windows 兼容） ==============
int ensure_directory(const char* dir) {
    if (!dir) return -1;
#ifdef _WIN32
    char cmd[512];
    snprintf(cmd, sizeof(cmd), "mkdir \"%s\" 2>nul", dir);
    system(cmd);
#else
    char cmd[512];
    snprintf(cmd, sizeof(cmd), "mkdir -p \"%s\"", dir);
    system(cmd);
#endif
    return 0;
}
// ============== 新增：文件读写工具函数（解决 db.c 报错） ==============
char* read_file_to_string(const char* path) {
    if (!path) return NULL;
    FILE* f = fopen(path, "rb");
    if (!f) return NULL;

    // 获取文件大小
    fseek(f, 0, SEEK_END);
    long len = ftell(f);
    rewind(f);

    // 分配内存并读取
    char* data = malloc(len + 1);
    if (!data) {
        fclose(f);
        return NULL;
    }
    size_t read_len = fread(data, 1, len, f);
    data[read_len] = '\0'; // 字符串结尾
    fclose(f);
    return data;
}

int write_file_bytes(const char* path, const void* data, size_t length) {
    if (!path || !data) return -1;
    FILE* f = fopen(path, "wb");
    if (!f) return -1;

    size_t written = fwrite(data, 1, length, f);
    fclose(f);
    return (written == length) ? 0 : -1;
}