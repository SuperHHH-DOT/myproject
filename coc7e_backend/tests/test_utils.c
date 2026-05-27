#include "minunit.h"
#include <stdlib.h>
#include <string.h>

// Include the source to test internal functions
#include "../utils.h"

void test_sha256_known_vector(void) {
    // "abc" → ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad
    const char *input = "abc";
    unsigned char hash[32];
    sha256((const unsigned char *)input, strlen(input), hash);

    char hex[65];
    for (int i = 0; i < 32; i++)
        sprintf(hex + i*2, "%02x", hash[i]);
    hex[64] = '\0';

    TEST_ASSERT_STR_EQ(hex, "ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad");
}

void test_sha256_empty(void) {
    // empty string → e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855
    unsigned char hash[32];
    sha256((const unsigned char *)"", 0, hash);

    char hex[65];
    for (int i = 0; i < 32; i++)
        sprintf(hex + i*2, "%02x", hash[i]);
    hex[64] = '\0';

    TEST_ASSERT_STR_EQ(hex, "e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855");
}

void test_sha256_long(void) {
    // "abcdbcdecdefdefgefghfghighijhijkijkljklmklmnlmnomnopnopq" (448 bits)
    const char *input = "abcdbcdecdefdefgefghfghighijhijkijkljklmklmnlmnomnopnopq";
    unsigned char hash[32];
    sha256((const unsigned char *)input, strlen(input), hash);

    char hex[65];
    for (int i = 0; i < 32; i++)
        sprintf(hex + i*2, "%02x", hash[i]);
    hex[64] = '\0';

    TEST_ASSERT_STR_EQ(hex, "248d6a61d20638b8e5c026930c3e6039a33ce45964ff2167f6ecedd419db06c1");
}

void test_hmac_sha256_known_vector(void) {
    // RFC 4231 Test Case 1
    // key = 0x0b * 20, data = "Hi There" → specified HMAC
    unsigned char key[20];
    memset(key, 0x0b, 20);
    const char *data = "Hi There";
    unsigned char mac[32];

    hmac_sha256(key, 20, (const unsigned char *)data, strlen(data), mac);

    // Expected: b0344c61d8db38535ca8afceaf0bf12b881dc200c9833da726e9376c2e32cff7
    char hex[65];
    for (int i = 0; i < 32; i++)
        sprintf(hex + i*2, "%02x", mac[i]);
    hex[64] = '\0';

    TEST_ASSERT_STR_EQ(hex, "b0344c61d8db38535ca8afceaf0bf12b881dc200c9833da726e9376c2e32cff7");
}

void test_pbkdf2_derives_key(void) {
    const char *password = "password";
    unsigned char salt[4] = {0x73, 0x61, 0x6c, 0x74}; // "salt"
    unsigned char derived[32];

    int ret = pbkdf2_hmac_sha256(password, strlen(password), salt, 4, 1, derived, 32);
    TEST_ASSERT_INT_EQ(ret, 0);

    char hex[65];
    for (int i = 0; i < 32; i++)
        sprintf(hex + i*2, "%02x", derived[i]);
    hex[64] = '\0';

    // PBKDF2-HMAC-SHA256, 1 iteration, password="password", salt="salt"
    TEST_ASSERT_STR_EQ(hex, "120fb6cffcf8b32c43e7225256c4f837a86548c92ccc35480805987cb70be17b");
}

void test_pbkdf2_with_iterations(void) {
    const char *password = "password";
    unsigned char salt[4] = {0x73, 0x61, 0x6c, 0x74};
    unsigned char derived[32];

    int ret = pbkdf2_hmac_sha256(password, strlen(password), salt, 4, 2, derived, 32);
    TEST_ASSERT_INT_EQ(ret, 0);

    char hex[65];
    for (int i = 0; i < 32; i++)
        sprintf(hex + i*2, "%02x", derived[i]);
    hex[64] = '\0';

    // 2 iterations should differ from 1 iteration
    TEST_ASSERT(strcmp(hex, "120fb6cffcf8b32c43e7225256c4f837a86548c92ccc35480805987cb70be17b") != 0);
}

void test_pbkdf2_null_params(void) {
    unsigned char salt[4] = {0};
    unsigned char out[32];
    TEST_ASSERT_INT_EQ(pbkdf2_hmac_sha256(NULL, 8, salt, 4, 1000, out, 32), -1);
    TEST_ASSERT_INT_EQ(pbkdf2_hmac_sha256("pw", 2, NULL, 4, 1000, out, 32), -1);
    TEST_ASSERT_INT_EQ(pbkdf2_hmac_sha256("pw", 2, salt, 4, 1000, NULL, 32), -1);
    TEST_ASSERT_INT_EQ(pbkdf2_hmac_sha256("pw", 2, salt, 4, 0, out, 32), -1);
}

void test_base64_roundtrip(void) {
    const unsigned char original[] = "Hello, World! This is a test.";
    size_t len = strlen((const char *)original);
    char encoded[64];
    base64_encode(original, len, encoded);

    size_t decoded_len;
    unsigned char *decoded = base64_decode(encoded, &decoded_len);
    TEST_ASSERT_PTR_NOT_NULL(decoded);
    TEST_ASSERT_INT_EQ((int)decoded_len, (int)len);
    TEST_ASSERT_INT_EQ(memcmp(original, decoded, len), 0);
    free(decoded);
}

void test_sha1_known_vector(void) {
    // "abc" → a9993e364706816aba3e25717850c26c9cd0d89d
    const char *input = "abc";
    unsigned char hash[20];
    sha1(input, strlen(input), hash);

    char hex[41];
    for (int i = 0; i < 20; i++)
        sprintf(hex + i*2, "%02x", hash[i]);
    hex[40] = '\0';

    TEST_ASSERT_STR_EQ(hex, "a9993e364706816aba3e25717850c26c9cd0d89d");
}

int main(void) {
    printf("=== Utils Tests ===\n");
    RUN_TEST(test_sha256_known_vector);
    RUN_TEST(test_sha256_empty);
    RUN_TEST(test_sha256_long);
    RUN_TEST(test_hmac_sha256_known_vector);
    RUN_TEST(test_pbkdf2_derives_key);
    RUN_TEST(test_pbkdf2_with_iterations);
    RUN_TEST(test_pbkdf2_null_params);
    RUN_TEST(test_base64_roundtrip);
    RUN_TEST(test_sha1_known_vector);
    TEST_SUMMARY();
    return tests_failed > 0 ? 1 : 0;
}
