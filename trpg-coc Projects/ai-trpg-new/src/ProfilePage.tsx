import { useEffect, useState, useRef } from "react";
import { useNavigate } from "react-router-dom";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { showToast } from "@/components/Toast";
import { Textarea } from "@/components/ui/textarea";
import {
  User, Settings, Edit2, Save, X, LogOut, Image, RefreshCw,
  Lock, Trash2, Copy, Plus,
  Users, FolderOpen,
  Sparkles, UserCheck, Camera, Sliders
} from 'lucide-react';
import {
  getAllCharacterCards,
  saveCharacterCard,
  deleteCharacterCard,
} from "@/characterUtils";
import type { CharacterCard } from "@/characterUtils";
import { API_BASE } from "@/config";

type UserData = {
  username: string;
  avatar?: string;
  signature?: string;
};

const DEFAULT_AVATAR = "https://picsum.photos/seed/default-avatar/100/100";

export default function ProfilePage() {
  const navigate = useNavigate();
  const canvasRef = useRef<HTMLCanvasElement>(null);

  const [currentUser, setCurrentUser] = useState<UserData>({
    username: "",
    avatar: DEFAULT_AVATAR,
    signature: "这个人很懒，什么都没写~",
  });

  const [avatarUpload, setAvatarUpload] = useState<string | null>(null);
  const [scale, setScale] = useState(1);
  const [showCrop, setShowCrop] = useState(false);

  const [charList, setCharList] = useState<CharacterCard[]>([]);
  const [activeCharId, setActiveCharId] = useState("");

  const [showEditNickname, setShowEditNickname] = useState(false);
  const [newNickname, setNewNickname] = useState("");
  const [showEditPwd, setShowEditPwd] = useState(false);
  const [newPwd, setNewPwd] = useState("");
  const [confirmPwd, setConfirmPwd] = useState("");
  const [editSignature, setEditSignature] = useState(false);
  const [tempSignature, setTempSignature] = useState("");

  useEffect(() => {
    const userRaw = localStorage.getItem("currentUser");
    if (!userRaw) {
      navigate("/login");
      return;
    }
    const user: UserData = JSON.parse(userRaw);
    if (!user.avatar) user.avatar = DEFAULT_AVATAR;
    setCurrentUser(user);
    setNewNickname(user.username);
    setTempSignature(user.signature || "");

    refreshCharList();
  }, [navigate]);

  const refreshCharList = () => {
    const list = getAllCharacterCards();
    setCharList(list);
    if (list.length > 0 && !activeCharId) setActiveCharId(list[0].id);
  };

  const handleFileSelect = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (!file.type.startsWith("image/")) {
      showToast("请选择图片文件！", "error");
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      setAvatarUpload(reader.result as string);
      setScale(1);
      setShowCrop(true);
    };
    reader.readAsDataURL(file);
  };

  const cropAndSaveAvatar = () => {
    const canvas = canvasRef.current;
    if (!canvas || !avatarUpload) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    const img = document.createElement('img');
    img.onload = () => {
      canvas.width = 200;
      canvas.height = 200;
      ctx.clearRect(0, 0, 200, 200);
      const size = Math.min(img.width, img.height) * scale;
      const x = (img.width - size) / 2;
      const y = (img.height - size) / 2;
      ctx.drawImage(img, x, y, size, size, 0, 0, 200, 200);
      const base64 = canvas.toDataURL("image/png");
      const updated = { ...currentUser, avatar: base64 };
      setCurrentUser(updated);
      localStorage.setItem("currentUser", JSON.stringify(updated));
      setShowCrop(false);
      setAvatarUpload(null);
      showToast("头像保存成功！", "success");
    };
    img.src = avatarUpload;
  };

  const resetAvatar = () => {
    const updated = { ...currentUser, avatar: DEFAULT_AVATAR };
    setCurrentUser(updated);
    localStorage.setItem("currentUser", JSON.stringify(updated));
    showToast("已重置为默认头像", "success");
  };

  const logout = () => {
    localStorage.removeItem("currentUser");
    localStorage.removeItem("auth_token");
    navigate("/login");
  };

  const updateNickname = () => {
    if (!newNickname.trim()) return showToast("昵称不能为空", "error");
    const updated = { ...currentUser, username: newNickname.trim() };
    setCurrentUser(updated);
    localStorage.setItem("currentUser", JSON.stringify(updated));
    setShowEditNickname(false);
    showToast("昵称修改成功", "success");
  };

  const updatePassword = async () => {
    if (!newPwd || !confirmPwd) return showToast("请填写完整", "error");
    if (newPwd !== confirmPwd) return showToast("两次密码不一致", "error");
    const token = localStorage.getItem("auth_token");
    if (!token) { showToast("登录已过期，请重新登录", "error"); return; }
    try {
      const res = await fetch(`${API_BASE}/api/auth/change-password`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ token, newPassword: newPwd }),
      });
      const data = await res.json();
      if (res.ok) {
        setShowEditPwd(false);
        setNewPwd("");
        setConfirmPwd("");
        showToast("密码修改成功", "success");
      } else {
        showToast(data.error || "修改失败", "error");
      }
    } catch {
      showToast("无法连接到服务器", "error");
    }
  };

  const saveSignature = () => {
    const updated = { ...currentUser, signature: tempSignature };
    setCurrentUser(updated);
    localStorage.setItem("currentUser", JSON.stringify(updated));
    setEditSignature(false);
  };

  const createNewChar = () => {
    if (!currentUser.username) return;
    const newChar: CharacterCard = {
      id: Date.now().toString(),
      name: `角色${charList.length + 1}`,
      age: "20",
      sex: "",
      str: 50, con: 50, siz: 50, dex: 50, cha: 50, int: 50, pow: 50, edu: 50,
      luck: 50,
      owner: currentUser.username,
      createdAt: new Date().toISOString(),
      baseSkills: [],
      customSkills: [],
      equipmentList: [],
      job: "无职业",
    };
    saveCharacterCard(newChar);
    refreshCharList();
    setActiveCharId(newChar.id);
  };

  const deleteChar = (id: string) => {
    if (!confirm("确定删除此角色？")) return;
    deleteCharacterCard(id);
    if (activeCharId === id) {
      const newList = charList.filter((c) => c.id !== id);
      setActiveCharId(newList.length > 0 ? newList[0].id : "");
    }
    refreshCharList();
    showToast("角色已删除！", "success");
  };

  const activeChar = charList.find((c) => c.id === activeCharId);

  const copyCharInfo = (char?: CharacterCard) => {
    const target = char || activeChar;
    if (!target) return showToast("暂无角色可复制", "error");
    let text = `【COC角色卡 - ${target.name}】\n`;
    text += `职业：${target.job || "无"}\n`;
    text += `年龄：${target.age} 性别：${target.sex || "?"}\n`;
    text += `八维：STR${target.str} CON${target.con} SIZ${target.siz} DEX${target.dex} INT${target.int} POW${target.pow} CHA${target.cha} EDU${target.edu}\n`;
    if (target.story) text += `背景：${target.story}\n`;
    navigator.clipboard.writeText(text);
    showToast("角色卡已复制！", "success");
  };

  return (
    <>
      <div className="ark-page-bg" />
      <div className="ark-hex-texture" />
      <div className="ark-page-content">
        <div className="w-full py-8 px-4">
          <div className="max-w-4xl mx-auto space-y-6">
            <h1 className="ark-title text-3xl text-center flex items-center justify-center gap-2">
              <User className="w-8 h-8" /> 个人中心
            </h1>

            <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
              <Card className="ark-card text-center">
                <CardContent className="pt-6 pb-4 space-y-4">
                  <div className="relative inline-block">
                    <img
                      src={currentUser.avatar}
                      className="w-24 h-24 rounded-full object-cover border-2 border-[#5bb8c0]/50 shadow-lg mx-auto"
                      alt="avatar"
                    />
                    <div className="absolute bottom-0 right-0 bg-[#3a9ea5] rounded-full p-1.5 border border-black">
                      <Camera className="w-3 h-3 text-white" />
                    </div>
                  </div>
                  <p className="text-xl font-bold text-[#e5e5e5] flex items-center justify-center gap-2">
                    <UserCheck className="w-5 h-5 text-[#5bb8c0]" /> {currentUser.username}
                  </p>
                  <div className="flex justify-center gap-2 flex-wrap">
                    <Label className="cursor-pointer">
                      <span className="ark-btn-primary text-xs px-3 py-1.5 flex items-center gap-1"><Image className="w-3 h-3" /> 更换</span>
                      <input type="file" accept="image/*" className="hidden" onChange={handleFileSelect} />
                    </Label>
                    <button className="ark-btn-outline text-xs px-3 py-1.5 flex items-center gap-1" onClick={resetAvatar}>
                      <RefreshCw className="w-3 h-3" /> 重置
                    </button>
                  </div>
                </CardContent>
              </Card>

              <Card className="ark-card lg:col-span-2">
                <CardHeader className="pb-2">
                  <CardTitle className="ark-title text-lg flex items-center gap-2"><Settings className="w-4 h-4" />基本设置</CardTitle>
                </CardHeader>
                <CardContent className="space-y-4">
                  <div className="flex justify-between items-center">
                    <div>
                      <div className="text-xs text-gray-400">昵称</div>
                      <div className="text-[#e5e5e5]">{currentUser.username}</div>
                    </div>
                    <button className="ark-btn-outline text-xs px-2 py-1" onClick={() => setShowEditNickname(!showEditNickname)}>
                      <Edit2 className="w-3 h-3 mr-1" /> {showEditNickname ? "取消" : "修改"}
                    </button>
                  </div>
                  {showEditNickname && (
                    <div className="flex gap-2 items-center">
                      <Input value={newNickname} onChange={(e) => setNewNickname(e.target.value)} className="ark-input flex-1" />
                      <button className="ark-btn-primary text-xs px-3 py-1" onClick={updateNickname}><Save className="w-3 h-3 mr-1" /> 保存</button>
                    </div>
                  )}

                  <div className="border-t border-gray-700 pt-4">
                    <div className="flex justify-between items-center mb-2">
                      <span className="text-xs text-gray-400">个性签名</span>
                      <button className="ark-btn-outline text-xs px-2 py-1" onClick={() => setEditSignature(!editSignature)}>
                        <Edit2 className="w-3 h-3 mr-1" /> {editSignature ? "取消" : "编辑"}
                      </button>
                    </div>
                    {editSignature ? (
                      <div className="space-y-2">
                        <Textarea value={tempSignature} onChange={(e) => setTempSignature(e.target.value)} className="ark-input" rows={2} />
                        <button className="ark-btn-primary text-xs px-3 py-1" onClick={saveSignature}><Save className="w-3 h-3 mr-1" /> 保存</button>
                      </div>
                    ) : (
                      <p className="p-2 bg-black/30 text-gray-300 text-sm">{currentUser.signature}</p>
                    )}
                  </div>

                  <div className="border-t border-gray-700 pt-4">
                    <div className="flex justify-between items-center mb-2">
                      <span className="text-xs text-gray-400">登录密码</span>
                      <button className="ark-btn-outline text-xs px-2 py-1 flex items-center gap-1 text-red-400" onClick={() => setShowEditPwd(!showEditPwd)}>
                        <Lock className="w-3 h-3" /> {showEditPwd ? "取消" : "修改"}
                      </button>
                    </div>
                    {showEditPwd && (
                      <div className="space-y-2">
                        <Input type="password" value={newPwd} onChange={(e) => setNewPwd(e.target.value)} placeholder="新密码" className="ark-input" />
                        <Input type="password" value={confirmPwd} onChange={(e) => setConfirmPwd(e.target.value)} placeholder="确认密码" className="ark-input" />
                        <button className="ark-btn-primary text-xs px-3 py-1" onClick={updatePassword}><Save className="w-3 h-3 mr-1" /> 保存</button>
                      </div>
                    )}
                  </div>
                </CardContent>
              </Card>
            </div>

            {showCrop && avatarUpload && (
              <Card className="ark-card">
                <CardContent className="space-y-3 p-4">
                  <p className="text-sm font-medium text-[#5bb8c0] flex items-center gap-1"><Sliders className="w-4 h-4" /> 调整头像</p>
                  <div className="relative w-full h-[220px] flex justify-center overflow-hidden bg-black/60 rounded-lg">
                    <img
                      src={avatarUpload}
                      style={{ width: "100%", height: "100%", objectFit: "contain", transform: `scale(${scale})` }}
                      alt="preview"
                    />
                    <div className="absolute inset-0 flex items-center justify-center pointer-events-none">
                      <div className="w-48 h-48 rounded-full border-2 border-[#5bb8c0] bg-transparent"></div>
                    </div>
                  </div>
                  <div className="flex items-center gap-2">
                    <span className="text-sm text-gray-300">缩放：</span>
                    <input type="range" min="0.5" max="2" step="0.05" value={scale} onChange={(e) => setScale(Number(e.target.value))} className="w-full accent-[#3a9ea5]" />
                  </div>
                  <div className="flex gap-2 justify-end">
                    <button className="ark-btn-outline text-sm" onClick={() => setShowCrop(false)}><X className="w-4 h-4 mr-1" /> 取消</button>
                    <button className="ark-btn-primary text-sm" onClick={cropAndSaveAvatar}><Save className="w-4 h-4 mr-1" /> 保存头像</button>
                  </div>
                  <canvas ref={canvasRef} className="hidden" />
                </CardContent>
              </Card>
            )}

            <Card className="ark-card">
              <CardHeader className="flex flex-row justify-between items-center pb-2">
                <CardTitle className="ark-title text-lg flex items-center gap-2"><Users className="w-5 h-5" />角色卡管理</CardTitle>
                <button className="ark-btn-primary text-xs px-3 py-1.5 flex items-center gap-1" onClick={createNewChar}><Plus className="w-3 h-3" /> 新建</button>
              </CardHeader>
              <CardContent>
                {charList.length === 0 ? (
                  <p className="text-center py-6 text-gray-500">暂无角色</p>
                ) : (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    {charList.map((c, idx) => (
                      <div
                        key={c.id}
                        className={`flex items-center justify-between p-2 rounded cursor-pointer transition-all border list-item-animate ${
                          activeCharId === c.id
                            ? "bg-[#3a9ea5]/20 border-[#5bb8c0]/50"
                            : "bg-black/30 border-transparent hover:bg-gray-800/50"
                        }`}
                        style={{ animationDelay: `${idx * 0.03}s` }}
                        onClick={() => setActiveCharId(c.id)}
                      >
                        <div className="flex-1">
                          <div className="font-medium text-[#e5e5e5] text-sm">{c.name}</div>
                          <div className="text-xs text-gray-500">{c.job || "无职业"} · {c.createdAt ? new Date(c.createdAt).toLocaleDateString() : ""}</div>
                        </div>
                        <div className="flex gap-1 ml-2">
                          <button className="ark-btn-outline w-6 h-6 p-0 text-xs" onClick={(e) => { e.stopPropagation(); copyCharInfo(c); }}><Copy className="w-3 h-3" /></button>
                          <button className="ark-btn-outline w-6 h-6 p-0 text-xs text-red-400" onClick={() => deleteChar(c.id)}><Trash2 className="w-3 h-3" /></button>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
                {activeChar && (
                  <button className="w-full mt-3 ark-btn-outline text-xs py-1.5 flex items-center justify-center gap-1" onClick={() => copyCharInfo()}>
                    <Copy className="w-3 h-3" /> 一键复制当前角色卡
                  </button>
                )}
              </CardContent>
            </Card>

            {activeChar && (
              <Card className="ark-card">
                <CardHeader className="pb-2">
                  <CardTitle className="ark-title text-lg flex items-center gap-2"><FolderOpen className="w-5 h-5" />{activeChar.name} 的概览</CardTitle>
                </CardHeader>
                <CardContent>
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-sm">
                    <div className="border border-gray-700 p-2 bg-black/30">
                      <div className="text-xs text-gray-400">职业</div>
                      <div className="text-[#5bb8c0]">{activeChar.job || "无"}</div>
                    </div>
                    <div className="border border-gray-700 p-2 bg-black/30">
                      <div className="text-xs text-gray-400">年龄/性别</div>
                      <div className="text-[#e5e5e5]">{activeChar.age}岁 / {activeChar.sex || "?"}</div>
                    </div>
                    <div className="border border-gray-700 p-2 bg-black/30">
                      <div className="text-xs text-gray-400">STR</div>
                      <div className="text-[#e5e5e5] font-mono">{activeChar.str}</div>
                    </div>
                    <div className="border border-gray-700 p-2 bg-black/30">
                      <div className="text-xs text-gray-400">CON</div>
                      <div className="text-[#e5e5e5] font-mono">{activeChar.con}</div>
                    </div>
                    <div className="border border-gray-700 p-2 bg-black/30">
                      <div className="text-xs text-gray-400">SIZ</div>
                      <div className="text-[#e5e5e5] font-mono">{activeChar.siz}</div>
                    </div>
                    <div className="border border-gray-700 p-2 bg-black/30">
                      <div className="text-xs text-gray-400">DEX</div>
                      <div className="text-[#e5e5e5] font-mono">{activeChar.dex}</div>
                    </div>
                    <div className="border border-gray-700 p-2 bg-black/30">
                      <div className="text-xs text-gray-400">INT</div>
                      <div className="text-[#e5e5e5] font-mono">{activeChar.int}</div>
                    </div>
                    <div className="border border-gray-700 p-2 bg-black/30">
                      <div className="text-xs text-gray-400">POW</div>
                      <div className="text-[#e5e5e5] font-mono">{activeChar.pow}</div>
                    </div>
                    <div className="border border-gray-700 p-2 bg-black/30">
                      <div className="text-xs text-gray-400">CHA</div>
                      <div className="text-[#e5e5e5] font-mono">{activeChar.cha}</div>
                    </div>
                    <div className="border border-gray-700 p-2 bg-black/30">
                      <div className="text-xs text-gray-400">EDU</div>
                      <div className="text-[#e5e5e5] font-mono">{activeChar.edu}</div>
                    </div>
                    <div className="border border-gray-700 p-2 bg-black/30">
                      <div className="text-xs text-gray-400">LUCK</div>
                      <div className="text-[#e5e5e5] font-mono">{activeChar.luck}</div>
                    </div>
                    {activeChar.jobAvatar && (
                      <div className="border border-gray-700 p-2 bg-black/30">
                        <div className="text-xs text-gray-400">职业图标</div>
                        <div className="w-6 h-6 mt-1 rounded" style={{ background: activeChar.jobAvatar }} />
                      </div>
                    )}
                  </div>
                  <div className="border border-gray-700 p-2 bg-black/30 mt-3 text-sm text-gray-300">
                    <span className="text-xs text-gray-400">背景：</span>{activeChar.story || "暂无"}
                  </div>
                </CardContent>
              </Card>
            )}

            <div className="flex gap-4 justify-center flex-wrap">
              <button onClick={() => navigate("/create")} className="ark-btn-primary flex items-center gap-1"><Sparkles className="w-4 h-4" /> 角色编辑器</button>
              <button onClick={() => navigate("/room")} className="ark-btn-outline flex items-center gap-1"><Users className="w-4 h-4" /> 游戏房间</button>
              <button onClick={logout} className="ark-btn-outline flex items-center gap-1 text-red-400"><LogOut className="w-4 h-4" /> 退出登录</button>
            </div>
          </div>
        </div>
      </div>
    </>
  );
}
