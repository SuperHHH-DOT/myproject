// 后端 API 封装 - 所有 HTTP 请求的集中管理
import { API_BASE } from "@/config";

export async function fetchRoomList() {
  const res = await fetch(`${API_BASE}/api/room/list`);
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  return res.json();
}

export async function createRoom(roomName: string, creator: string, maxPlayers: number, password?: string) {
  const res = await fetch(`${API_BASE}/api/room/create`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ roomName, creator, maxPlayers, password: password || "" }),
  });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  return res.json();
}

export async function joinRoom(roomId: string, username: string, password?: string) {
  const res = await fetch(`${API_BASE}/api/room/join`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ roomId, username, password: password || "" }),
  });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  return res.json();
}

export async function uploadModule(roomId: string, moduleText: string) {
  const res = await fetch(`${API_BASE}/api/room/${roomId}/module`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ module_text: moduleText }),
  });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  return res.json();
}

export async function deleteRoom(roomId: string, username: string) {
  const res = await fetch(`${API_BASE}/api/room/delete`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ roomId, username }),
  });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  return res.json();
}

import type { AnalyzedModule } from "@/data/modules";

export async function analyzeModule(moduleText: string): Promise<AnalyzedModule> {
  // 用字节数截断：中文字符 UTF-8 = 3 字节，60KB 安全上限
  const encoder = new TextEncoder();
  let truncated = moduleText;
  if (encoder.encode(truncated).length > 60000) {
    // 二分逼近精确字节边界
    let lo = 0, hi = truncated.length;
    while (lo < hi - 1) {
      const mid = (lo + hi) >> 1;
      if (encoder.encode(truncated.slice(0, mid)).length <= 60000) lo = mid;
      else hi = mid;
    }
    truncated = truncated.slice(0, lo);
  }
  const res = await fetch(`${API_BASE}/api/module/analyze`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ module_text: truncated }),
  });
  if (!res.ok) {
    const errText = await res.text().catch(() => "");
    let errMsg = `HTTP ${res.status}`;
    try { errMsg = JSON.parse(errText).error || errMsg; } catch { /* noop */ }
    throw new Error(errMsg);
  }
  const data = await res.json();
  if (!data.success) throw new Error(data.error || "分析失败");
  return data.analyzed as AnalyzedModule;
}

export async function checkHealth() {
  const res = await fetch(`${API_BASE}/api/health`);
  return res.ok;
}
