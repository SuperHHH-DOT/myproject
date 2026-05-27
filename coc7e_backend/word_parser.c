#include "word_parser.h"
#include "utils.h"
#include <stdio.h>
#include <stdlib.h>
#include <string.h>

static char *run_pandoc(const char *source_path) {
    char output_path[512];
    snprintf(output_path, sizeof(output_path), "%s.txt", source_path);
    char command[1024];
    snprintf(command, sizeof(command), "pandoc \"%s\" -t plain -o \"%s\" 2>nul", source_path, output_path);
    int code = system(command);
    if (code != 0) {
        return NULL;
    }
    char *text = read_file_to_string(output_path);
    return text;
}

char *extract_module_text_from_file(const char *path) {
    if (!path) return NULL;
    if (ends_with(path, ".txt")) {
        return read_file_to_string(path);
    }
    if (ends_with(path, ".docx") || ends_with(path, ".doc")) {
        char *text = run_pandoc(path);
        if (text) return text;
        return strdup("[无法解析 Word 文档。请安装 pandoc 或提供文本格式模组。]");
    }
    return strdup("[不支持的模组格式，仅支持 txt 或 docx。]");
}
