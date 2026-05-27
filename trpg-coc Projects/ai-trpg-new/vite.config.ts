import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import path from 'path'

export default defineConfig({
  plugins: [react()],
  resolve: {
    alias: {
      '@': path.resolve(__dirname, './src'),
    },
  },
  server: {
    host: '0.0.0.0',
    port: 5173,
    allowedHosts: true,
    open: false,
    // HMR 配置：只改客户端连接的 URL，不在本地额外监听 443
    hmr: {
        protocol: 'wss',                               // 使用安全 WebSocket
        host: 'https://3324f4f5.r7.cpolar.cn/',          // 例如 1a2b3c4d.cpolar.cn
        clientPort: 443                                // 客户端连接 443 端口（cpolar 转发）
    },
    cors: true,
    proxy: {
        '/api/proxy/ark': {
            target: 'https://ark.cn-beijing.volces.com/api/v3',
            changeOrigin: true,
            rewrite: (path) => path.replace(/^\/api\/proxy\/ark/, ''),
        }
    }
}
})