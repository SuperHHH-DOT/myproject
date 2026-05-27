#ifndef MINUNIT_H
#define MINUNIT_H

#include <stdio.h>
#include <string.h>

static int tests_run = 0;
static int tests_failed = 0;
static const char *current_test = NULL;

#define TEST_ASSERT(expr) do { \
    tests_run++; \
    if (!(expr)) { \
        printf("  FAIL [%s:%d] %s — %s\n", __FILE__, __LINE__, current_test, #expr); \
        tests_failed++; \
        return; \
    } \
} while(0)

#define TEST_ASSERT_STR_EQ(a, b) do { \
    tests_run++; \
    if (strcmp((a), (b)) != 0) { \
        printf("  FAIL [%s:%d] %s — '%s' != '%s'\n", __FILE__, __LINE__, current_test, (a), (b)); \
        tests_failed++; \
        return; \
    } \
} while(0)

#define TEST_ASSERT_INT_EQ(a, b) do { \
    tests_run++; \
    if ((a) != (b)) { \
        printf("  FAIL [%s:%d] %s — expected %d, got %d\n", __FILE__, __LINE__, current_test, (int)(b), (int)(a)); \
        tests_failed++; \
        return; \
    } \
} while(0)

#define TEST_ASSERT_PTR_NOT_NULL(p) do { \
    tests_run++; \
    if ((p) == NULL) { \
        printf("  FAIL [%s:%d] %s — %s is NULL\n", __FILE__, __LINE__, current_test, #p); \
        tests_failed++; \
        return; \
    } \
} while(0)

#define RUN_TEST(name) do { \
    current_test = #name; \
    printf("  %s...\n", #name); \
    name(); \
} while(0)

#define TEST_SUMMARY() do { \
    printf("\n%d/%d assertions passed", tests_run - tests_failed, tests_run); \
    if (tests_failed > 0) printf(" (%d FAILED)", tests_failed); \
    printf("\n"); \
} while(0)

#endif
