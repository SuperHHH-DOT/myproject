import { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';

function HomePage() {
  const navigate = useNavigate();
  const [hoverIndex, setHoverIndex] = useState<number>(-1);
  const [mousePos, setMousePos] = useState<{ x: number; y: number }>({ x: 0, y: 0 });
  const [activeTab, setActiveTab] = useState<string>('latest');
  const [activeNav, setActiveNav] = useState<string>('index');

  useEffect(() => {
    let raf = 0;
    const move = (e: MouseEvent) => {
      if (raf) return;
      raf = requestAnimationFrame(() => {
        raf = 0;
        setMousePos({
          x: (window.innerWidth / 2 - e.clientX) / 80,
          y: (window.innerHeight / 2 - e.clientY) / 80
        });
      });
    };
    window.addEventListener('mousemove', move, { passive: true });
    return () => {
      window.removeEventListener('mousemove', move);
      cancelAnimationFrame(raf);
    };
  }, []);

  // 左侧主菜单 — 一眼懂、有跑团魂
  const menuItems = [
    { 
      id: 1, 
      label: '开始跑团', 
      en: 'START GAME', 
      bgEn: 'GAME', 
      preview: '创建或加入一场跑团，选择规则、设定场景，召集你的队伍。', 
      path: '/room' 
    },
    { 
      id: 2, 
      label: '模组工坊', 
      en: 'WORKSHOP', 
      bgEn: 'WORKSHOP', 
      preview: '浏览、下载社区创作的剧本与模组，或上传你自己的故事。', 
      path: '/workshop' 
    },
    { 
      id: 3, 
      label: '我的角色', 
      en: 'MY CHARACTERS', 
      bgEn: 'CHARACTERS', 
      preview: '管理你创建的所有调查员/冒险者，查看属性、装备与履历。', 
      path: '/character' 
    },
    { 
      id: 4, 
      label: '规则速查', 
      en: 'QUICK REFERENCE', 
      bgEn: 'RULES', 
      preview: '快速查阅核心规则、骰子判据与技能说明，调整系统设置。', 
      path: '/rulebook' 
    },
    { 
      id: 5, 
      label: '新手引导', 
      en: 'GUIDE', 
      bgEn: 'GUIDE', 
      preview: '跑团规则入门、视频教程、常见问题，快速上手桌面角色扮演。', 
      path: '/guide' 
    },
  ];

  // 右下公告数据（type 对应 tab: 'latest'/'system'/'event'/'module'）
  const newsData = [
    { date: '2026 // 05 / 18', category: '模组', title: '新官方模组《暗夜呢喃》现已上线', type: 'module' },
    { date: '2026 // 05 / 17', category: '活动', title: '[活动预告] 夏日连续跑团挑战赛即将开启', type: 'event' },
    { date: '2026 // 05 / 15', category: '系统', title: '[更新] 角色卡自定义字段功能已实装', type: 'system' },
  ];

  // 顶部透明导航栏 — 浏览/社区类功能
  const navItems = [
    { id: 'index', label: '首页', en: 'HOME', path: '/' },
    { id: 'information', label: '房间列表', en: 'ROOMS', path: '/room' },
    { id: 'operator', label: '角色库', en: 'CHARACTERS', path: '/character' },
    { id: 'world', label: '模组库', en: 'MODULES', path: '/workshop' },
    { id: 'media', label: '跑团日志', en: 'SESSIONS', path: '/log' },
    { id: 'more', label: '辅助工具', en: 'TOOLS', path: '/tools' },
  ];

  // 退出登录
  const handleLogout = () => {
    localStorage.removeItem('currentUser');
    localStorage.removeItem('auth_token');
    localStorage.removeItem('current_room_id');
    navigate('/login');
  };

  return (
    <div className="main-container" style={{ '--mx': mousePos.x, '--my': mousePos.y } as React.CSSProperties}>
      <div className="bg-base" style={{ backgroundImage: `url('/366.jpg')` }}></div>
      <div className="dot-overlay"></div>
      <div className="hex-overlay"></div>

      {/* 四角锁定框 */}
      <div className="corner-decor corner-tl"></div>
      <div className="corner-decor corner-tr"></div>
      <div className="corner-decor corner-bl"></div>
      <div className="corner-decor corner-br"></div>

      {/* 浮动粒子 */}
      <div className="particles">
        <div className="particle p1"></div>
        <div className="particle p2"></div>
        <div className="particle p3"></div>
        <div className="particle p4"></div>
        <div className="particle p5"></div>
      </div>

      {/* 主标题 */}
      <div className="top-menu-header">
        <p className="menu-subtitle">MAIN MENU · 操作台</p>
        <h1 className="menu-title">TABLETOP HUB</h1>
      </div>

      {/* 左侧主菜单 */}
      <div className="menu-list">
        {menuItems.map((item, index) => (
          <button 
            key={item.id} 
            className={`menu-item ${hoverIndex === index ? 'hovered' : ''}`}
            onMouseEnter={() => setHoverIndex(index)} 
            onMouseLeave={() => setHoverIndex(-1)}
            onClick={() => navigate(item.path)}
          >
            <span className="menu-bg-en">{item.bgEn}</span>
            <span className="menu-label">{item.label}</span>
            <span className="menu-en">{item.en}</span>
          </button>
        ))}
      </div>

      {hoverIndex !== -1 && (
        <div className="preview-card">
          <div className="preview-title">{menuItems[hoverIndex].label}</div>
          <div className="preview-desc">{menuItems[hoverIndex].preview}</div>
        </div>
      )}

      {/* 右下角公告模块 */}
      <div className="news-container">
        <div className="news-tabs">
          <button className={`tab-item ${activeTab === 'latest' ? 'active' : ''}`} onClick={() => setActiveTab('latest')}>最新</button>
          <button className={`tab-item ${activeTab === 'system' ? 'active' : ''}`} onClick={() => setActiveTab('system')}>系统</button>
          <button className={`tab-item ${activeTab === 'event' ? 'active' : ''}`} onClick={() => setActiveTab('event')}>活动</button>
          <button className={`tab-item ${activeTab === 'module' ? 'active' : ''}`} onClick={() => setActiveTab('module')}>模组</button>
        </div>
        <div className="news-list">
          {newsData
            .filter((item) => activeTab === 'latest' || item.type === activeTab)
            .map((item, index, filtered) => (
            <div key={item.date} className="news-item">
              <div className="news-date">{item.date}</div>
              <div className="news-content">
                <span className="news-category">{item.category}</span>
                <span className="news-title">{item.title}</span>
              </div>
              {index < filtered.length - 1 && <div className="news-divider"></div>}
            </div>
          ))}
        </div>
        <button className="read-more-btn" onClick={() => navigate('/workshop')}>
          READ MORE <span className="btn-arrow">&gt;</span>
        </button>
      </div>
    </div>
  );
}

export default HomePage;