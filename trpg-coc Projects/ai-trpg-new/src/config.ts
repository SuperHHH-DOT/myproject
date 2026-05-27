const API_HOST = import.meta.env.VITE_API_HOST || "localhost";
const API_PORT = import.meta.env.VITE_API_PORT || "8080";

// 优先使用完整地址，否则自动拼接
export const API_BASE = import.meta.env.VITE_API_BASE_URL ||
  `http://${API_HOST}:${API_PORT}`;
export const WS_URL = import.meta.env.VITE_WS_URL ||
  `ws://${API_HOST}:${API_PORT}/ws`;