import { useState } from "react";
import { showToast } from "@/components/Toast";
import { useNavigate } from "react-router-dom";
import { LogIn, UserPlus } from "lucide-react";
import { API_BASE } from "@/config";
import type { User } from "@/types";

export default function LoginPage() {
  const navigate = useNavigate();
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [loading, setLoading] = useState(false);

  const handleLogin = async () => {
    if (!username || !password) {
      showToast("请输入账号密码！", "error");
      return;
    }
    setLoading(true);
    try {
      const res = await fetch(`${API_BASE}/api/auth/login`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ username, password }),
      });
      const data = await res.json();
      if (res.ok && data.success) {
        localStorage.setItem("auth_token", data.token);
        localStorage.setItem("currentUser", JSON.stringify({ username: data.username }));
        showToast("登录成功！", "success");
        navigate("/");
      } else {
        // 后端登录失败，尝试从 localStorage 迁移旧账号
        const userList = JSON.parse(localStorage.getItem("user_list") || "[]");
        const legacyUser = userList.find((u: User) => u.username === username && u.password === password);
        if (legacyUser) {
          // 自动迁移到后端
          const regRes = await fetch(`${API_BASE}/api/auth/register`, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ username, password }),
          });
          const regData = await regRes.json();
          if (regRes.ok) {
            // 迁移成功，重新登录
            const reRes = await fetch(`${API_BASE}/api/auth/login`, {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({ username, password }),
            });
            const reData = await reRes.json();
            if (reRes.ok && reData.success) {
              localStorage.setItem("auth_token", reData.token);
              localStorage.setItem("currentUser", JSON.stringify({ username: reData.username }));
              // 清理旧数据
              const updatedList = userList.filter((u: User) => u.username !== username);
              localStorage.setItem("user_list", JSON.stringify(updatedList));
              showToast("账号已迁移到服务器，登录成功！", "success");
              navigate("/");
              return;
            }
          }
          showToast(regData.error || "账号迁移失败", "error");
        } else {
          showToast(data.error || "账号或密码错误！", "error");
        }
      }
    } catch {
      showToast("无法连接到服务器，请确认后端已启动", "error");
    } finally {
      setLoading(false);
    }
  };

  return (
    <>
      <div className="ark-page-bg" />
      <div className="ark-hex-texture" />
      <div className="ark-page-content">
        <div className="w-full max-w-md ark-card">
          <h2 className="ark-title text-center mb-6 flex items-center justify-center gap-2">
            <LogIn className="w-6 h-6" />
            用户登录
          </h2>
          <div className="space-y-4">
            <div>
              <div className="ark-label">用户名</div>
              <input
                value={username}
                onChange={(e) => setUsername(e.target.value)}
                placeholder="请输入用户名"
                className="ark-input"
              />
            </div>
            <div>
              <div className="ark-label">密码</div>
              <input
                type="password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="请输入密码"
                className="ark-input"
              />
            </div>
            <button
              className="w-full ark-btn-primary"
              style={{ fontWeight: 700 }}
              onClick={handleLogin}
              disabled={loading}
            >
              <LogIn className="w-4 h-4" />
              {loading ? "登录中..." : "登录"}
            </button>
            <button
              className="w-full ark-btn-outline font-bold"
              onClick={() => navigate("/register")}
            >
              <UserPlus className="w-4 h-4" />
              没有账号？去注册
            </button>
          </div>
        </div>
      </div>
    </>
  );
}
