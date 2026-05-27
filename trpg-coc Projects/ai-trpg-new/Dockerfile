# 多阶段构建 — Windows 容器
# 阶段 1: 前端构建
FROM node:20-alpine AS frontend-builder
WORKDIR /app
COPY package*.json ./
RUN npm ci
COPY . .
RUN npm run build

# 阶段 2: 后端编译 (需要 Windows + MinGW)
# 使用 Windows Server Core + Chocolatey 安装 MinGW
FROM mcr.microsoft.com/windows/servercore:ltsc2022 AS backend-builder
WORKDIR /app
COPY D:/coc/coc7e_backend/ .
RUN choco install -y mingw
RUN gcc -o coc7e_backend.exe simple_backend.c room_context.c utils.c ai_bridge.c auth.c db.c sqlite3.c cJSON.c config_loader.c logger.c -L. -lcurl -lws2_32 -lpthread

# 阶段 3: 运行镜像
FROM mcr.microsoft.com/windows/servercore:ltsc2022
WORKDIR /app

# 安装 Nginx
RUN choco install -y nginx

# 复制前端构建产物
COPY --from=frontend-builder /app/dist C:/nginx/html

# 复制后端可执行文件
COPY --from=backend-builder /app/coc7e_backend.exe .
COPY --from=backend-builder /app/config.ini .
COPY --from=backend-builder /app/libcurl-x64.dll .

# 复制 Nginx 配置和启动脚本
COPY nginx.conf C:/nginx/conf/nginx.conf
COPY run.bat .

EXPOSE 80
CMD ["run.bat"]
