import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { showToast } from "@/components/Toast";
import { UserPlus, LogIn } from "lucide-react";
import { API_BASE } from "@/config";

export default function RegisterPage() {
  const navigate = useNavigate();
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [loading, setLoading] = useState(false);

  const handleRegister = async () => {
    if (!username || !password) {
      showToast("请填写用户名和密码！", "error");
      return;
    }
    if (password !== confirmPassword) {
      showToast("两次输入的密码不一致！", "error");
      return;
    }
    setLoading(true);
    try {
      const res = await fetch(`${API_BASE}/api/auth/register`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ username, password }),
      });
      const data = await res.json();
      if (res.ok) {
        showToast("注册成功！请登录", "success");
        navigate("/login");
      } else {
        showToast(data.error || "注册失败", "error");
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
            <UserPlus className="w-6 h-6" />
            用户注册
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
            <div>
              <div className="ark-label">确认密码</div>
              <input
                type="password"
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
                placeholder="请再次输入密码"
                className="ark-input"
              />
            </div>
            <button
              className="w-full ark-btn-primary font-bold"
              onClick={handleRegister}
              disabled={loading}
            >
              <UserPlus className="w-4 h-4" />
              {loading ? "注册中..." : "注册"}
            </button>
            <button
              className="w-full ark-btn-outline font-bold"
              onClick={() => navigate("/login")}
            >
              <LogIn className="w-4 h-4" />
              已有账号？去登录
            </button>
          </div>
        </div>
      </div>
    </>
  );
}
