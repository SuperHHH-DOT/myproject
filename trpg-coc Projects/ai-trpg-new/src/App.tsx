import { useState, useEffect } from "react";
import { BrowserRouter as Router, Routes, Route, useLocation, useNavigate } from "react-router-dom";
import HomePage from "./HomePage";
import LoginPage from "./LoginPage";
import RegisterPage from "./RegisterPage";
import CharacterPage from "./CharacterPage";
import RoomHall from "./RoomHall";
import RoomInside from "./RoomInside";
import ProfilePage from "./ProfilePage";
import NewFeaturePage from "./NewFeaturePage";
import RulebookPage from "./RulebookPage";
import WorkshopPage from "./WorkshopPage";
import GuidePage from "./GuidePage";
import ToolsPage from "./ToolsPage";
import SessionLogPage from "./SessionLogPage";
import { ToastContainer } from "./components/Toast";
import ErrorBoundary from "./components/ErrorBoundary";

// 导航项配置
const navItems = [
  { id: "index", label: "首页", en: "HOME", path: "/" },
  { id: "information", label: "房间列表", en: "ROOMS", path: "/room" },
  { id: "operator", label: "角色库", en: "CHARACTERS", path: "/character" },
  { id: "profile", label: "个人资料", en: "PROFILE", path: "/profile" },
  { id: "world", label: "模组库", en: "MODULES", path: "/workshop" },
  { id: "media", label: "跑团日志", en: "SESSIONS", path: "/log" },
  { id: "more", label: "辅助工具", en: "TOOLS", path: "/tools" },
];

// 透明导航栏（根据当前路径自动高亮）
const Navigation = () => {
  const navigate = useNavigate();
  const location = useLocation();
  const [activeNav, setActiveNav] = useState(() => {
    const path = location.pathname;
    const item = navItems.find(i => i.path === path);
    return item ? item.id : "index";
  });

  useEffect(() => {
    const path = location.pathname;
    const item = navItems.find(i => i.path === path);
    if (item) setActiveNav(item.id);
  }, [location.pathname]);

  return (
    <div className="new-top-nav">
      <div className="nav-right-section">
        <div className="nav-items">
          {navItems.map((item) => (
            <div
              key={item.id}
              className={`nav-item ${activeNav === item.id ? "active" : ""}`}
              onClick={() => {
                setActiveNav(item.id);
                navigate(item.path);
              }}
            >
              <span className="nav-en">{item.en}</span>
              <span className="nav-label">{item.label}</span>
            </div>
          ))}
        </div>
        <div className="nav-icons">
          <span className="icon icon-music"></span>
          <span className="icon icon-mic"></span>
          <span
            className="icon icon-user"
            onClick={() => {
              setActiveNav("profile");
              navigate("/profile");
            }}
            style={{ cursor: "pointer" }}
          ></span>
        </div>
      </div>
    </div>
  );
};

// 动画路由
const AnimatedRoutes = () => {
  const location = useLocation();
  return (
    <div key={location.pathname} className="page-transition">
      <Routes location={location}>
        <Route path="/" element={<HomePage />} />
        <Route path="/login" element={<LoginPage />} />
        <Route path="/register" element={<RegisterPage />} />
        <Route path="/create" element={<CharacterPage />} />
        <Route path="/character" element={<NewFeaturePage />} />
        <Route path="/room" element={<RoomHall />} />
        <Route path="/room/:roomId" element={<RoomInside />} />
        <Route path="/profile" element={<ProfilePage />} />
        <Route path="/new-feature" element={<NewFeaturePage />} />
        <Route path="/workshop" element={<WorkshopPage />} />
        <Route path="/rulebook" element={<RulebookPage />} />
        <Route path="/guide" element={<GuidePage />} />
        <Route path="/log" element={<SessionLogPage />} />
        <Route path="/tools" element={<ToolsPage />} />
      </Routes>
    </div>
  );
};

function App() {
  return (
    <div className="min-h-screen aurora-bg">
      <Router>
        <Navigation />
        <ErrorBoundary>
          <AnimatedRoutes />
        </ErrorBoundary>
        <ToastContainer />
      </Router>
    </div>
  );
}

export default App;