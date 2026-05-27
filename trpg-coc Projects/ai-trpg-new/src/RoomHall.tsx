import { useState, useEffect } from "react";
import { useNavigate } from "react-router-dom";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { showToast } from "@/components/Toast";
import {
  Users, UserPlus, UserCheck, DoorOpen, Plus,
  LogIn, X, Check, Send, Inbox, List, UserMinus,
  UserCircle, LayoutGrid, FolderOpen, Trash2, Edit, Lock
} from 'lucide-react';
import { PRESET_MODULES, getCustomModules, findModule } from "@/data/modules";
import { API_BASE } from "@/config";
import { deleteRoom } from "@/services/api";

type TRoom = {
  roomId: string;
  roomName: string;
  maxPlayers: number;
  currentPlayers: number;
  creator: string;
  status: "waiting" | "playing";
  scriptName: string;
  notice: string;
  moduleId?: string;
  hasPassword?: number;
};

type Friend = { username: string; time: string };
type FriendRequest = { from: string; to: string; time: string };
type User = { username: string; avatar?: string; signature?: string };
type RoomForm = {
  roomName: string;
  maxPlayers: number;
  isPublic: boolean;
  password: string;
  moduleId?: string;
};

export default function RoomHall() {
  const navigate = useNavigate();
  const [currentUser, setCurrentUser] = useState<User | null>(null);
  const [roomList, setRoomList] = useState<TRoom[]>([]);
  const [searchKey, setSearchKey] = useState("");
  const [activeTab, setActiveTab] = useState<'rooms' | 'myRooms' | 'friends'>('rooms');
  
  const [friends, setFriends] = useState<Friend[]>([]);
  const [friendRequests, setFriendRequests] = useState<FriendRequest[]>([]);
  const [friendInput, setFriendInput] = useState("");
  const [activeFriendTab, setActiveFriendTab] = useState<'send' | 'apply' | 'list'>('send');

  const [showCreateModal, setShowCreateModal] = useState(false);
  const [createForm, setCreateForm] = useState<RoomForm>({
    roomName: "COC7e调查员小队",
    maxPlayers: 4,
    isPublic: true,
    password: "",
    moduleId: undefined,
  });

  const [showJoinModal, setShowJoinModal] = useState(false);
  const [joinRoomId, setJoinRoomId] = useState("");
  const [joinPassword, setJoinPassword] = useState("");

  // 保存房间对应的模组ID（后端不保存模组）
  const [roomModuleMap, setRoomModuleMap] = useState<Record<string, string>>({});

  // ========== 初始化 ==========
  useEffect(() => {
    const userStr = localStorage.getItem("currentUser");
    if (!userStr) {
      showToast("请先登录！", "error");
      navigate("/login");
      return;
    }
    try {
      const user = JSON.parse(userStr);
      setCurrentUser(user);
    } catch (e) {
      localStorage.removeItem("currentUser");
      navigate("/login");
    }
    loadRooms();
    loadFriends();
    // 读取模组映射
    const savedMap = localStorage.getItem("room_module_map");
    if (savedMap) setRoomModuleMap(JSON.parse(savedMap));

    const params = new URLSearchParams(window.location.search);
    const moduleIdFromUrl = params.get('moduleId');
    if (moduleIdFromUrl) {
      setCreateForm(prev => ({ ...prev, moduleId: moduleIdFromUrl }));
      setShowCreateModal(true);
      window.history.replaceState({}, document.title, window.location.pathname);
    }
  }, [navigate]);

  const loadRooms = async () => {
    try {
      const res = await fetch(`${API_BASE}/api/room/list`);
      const data = await res.json();
      if (data.rooms && Array.isArray(data.rooms)) {
        const rooms: TRoom[] = data.rooms.map((r: { roomId: string; roomName?: string; maxPlayers?: number; currentPlayers?: number; creator?: string; status?: number; scriptName?: string; notice?: string }) => ({
          roomId: r.roomId,
          roomName: r.roomName || "未命名",
          maxPlayers: r.maxPlayers || 4,
          currentPlayers: r.currentPlayers || 1,
          creator: r.creator || "未知",
          status: r.status === 1 ? "playing" : "waiting",
          scriptName: r.scriptName || "未知",
          notice: r.notice || "",
          moduleId: roomModuleMap[r.roomId] || undefined,
        }));
        setRoomList(rooms);
      }
    } catch (err) {
      console.error("加载房间列表失败", err);
      showToast("无法连接到服务器", "error");
    }
  };

  const joinRoom = async (roomId: string, password?: string) => {
    if (!currentUser) return;
    try {
      const res = await fetch(`${API_BASE}/api/room/join`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          roomId: roomId,
          username: currentUser.username,
          password: password || "",
        })
      });
      const data = await res.json();
      if (data.success) {
        navigate(`/room/${roomId}`);
      } else {
        showToast(data.error || "加入失败", "error");
      }
    } catch (err) {
      console.error(err);
      showToast("加入房间失败", "error");
    }
  };

  const handleCreateRoom = async () => {
  if (!createForm.roomName.trim()) {
    showToast("请输入房间名", "error");
    return;
  }
  if (!currentUser) return;

  try {
    const res = await fetch(`${API_BASE}/api/room/create`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        roomName: createForm.roomName,
        creator: currentUser.username,
        maxPlayers: createForm.maxPlayers,
        password: createForm.isPublic ? "" : createForm.password,
      })
    });
    const data = await res.json();
    if (data.success && data.room_id) {
      const roomId = data.room_id;
      // 保存模组映射到本地
      if (createForm.moduleId) {
        const newMap = { ...roomModuleMap, [roomId]: createForm.moduleId };
        setRoomModuleMap(newMap);
        localStorage.setItem("room_module_map", JSON.stringify(newMap));
      }
      setShowCreateModal(false);
      setCreateForm({ roomName: "COC7e调查员小队", maxPlayers: 4, isPublic: true, password: "", moduleId: undefined });

      // 不再跳转到 /create，而是直接进入房间
      // 携带 moduleId 参数，以便房间内部识别
      const moduleParam = createForm.moduleId ? `?moduleId=${createForm.moduleId}` : "";
      navigate(`/room/${roomId}${moduleParam}`);
    } else {
      showToast(data.error || "创建失败", "error");
    }
  } catch (err) {
    console.error(err);
    showToast("创建房间失败", "error");
  }
};

  const handleJoinPrivate = () => {
    if (!joinRoomId) {
      showToast("请输入房间号", "error");
      return;
    }
    joinRoom(joinRoomId, joinPassword);
    setShowJoinModal(false);
    setJoinRoomId("");
    setJoinPassword("");
  };

  // ========== 好友功能 ==========
  const loadFriends = () => {
    try {
      const myFriends = localStorage.getItem("coc_friends");
      const requests = localStorage.getItem("coc_friend_requests");
      if (myFriends) setFriends(JSON.parse(myFriends));
      if (requests) setFriendRequests(JSON.parse(requests));
    } catch (e) {
      setFriends([]);
      setFriendRequests([]);
    }
  };

  const saveFriendsToLocal = (newFriends: Friend[]) => {
    localStorage.setItem("coc_friends", JSON.stringify(newFriends));
    setFriends(newFriends);
  };

  const saveRequestsToLocal = (newReqs: FriendRequest[]) => {
    localStorage.setItem("coc_friend_requests", JSON.stringify(newReqs));
    setFriendRequests(newReqs);
  };

  const sendFriendRequest = () => {
    if (!currentUser) return;
    const target = friendInput.trim();
    if (!target) { showToast("请输入用户名", "error"); return; }
    if (target === currentUser.username) { showToast("不能添加自己为好友", "error"); return; }
    const isFriend = friends.some(f => f.username === target);
    if (isFriend) { showToast("对方已是你的好友", "error"); return; }
    const existReq = friendRequests.some(r => r.from === currentUser.username && r.to === target);
    if (existReq) { showToast("已发送过好友申请", "error"); return; }
    const newReq: FriendRequest = { from: currentUser.username, to: target, time: new Date().toLocaleString() };
    const newReqs = [...friendRequests, newReq];
    saveRequestsToLocal(newReqs);
    showToast("好友请求发送成功！", "success");
    setFriendInput("");
  };

  const acceptRequest = (fromUser: string) => {
    if (!currentUser) return;
    const newFriend: Friend = { username: fromUser, time: new Date().toLocaleString() };
    const newFriends = [...friends, newFriend];
    saveFriendsToLocal(newFriends);
    const newReqs = friendRequests.filter(r => r.from !== fromUser);
    saveRequestsToLocal(newReqs);
    showToast("添加好友成功！", "success");
  };

  const rejectRequest = (fromUser: string) => {
    const newReqs = friendRequests.filter(r => r.from !== fromUser);
    saveRequestsToLocal(newReqs);
    showToast("已拒绝好友申请", "info");
  };

  const deleteFriend = (username: string) => {
    if (!confirm("确定要删除该好友吗？")) return;
    const newFriends = friends.filter(f => f.username !== username);
    saveFriendsToLocal(newFriends);
  };

  const handleDeleteRoom = async (roomId: string) => {
    if (!currentUser) return;
    if (!confirm("确定要删除这个房间吗？此操作不可恢复！")) return;
    try {
      await deleteRoom(roomId, currentUser.username);
      showToast("房间已删除", "success");
      loadRooms();
    } catch {
      showToast("删除失败", "error");
    }
  };

  const filteredRooms = roomList.filter(r =>
    r.roomName.includes(searchKey) || r.roomId.includes(searchKey)
  );
  const filteredMyRooms = currentUser ? roomList.filter(r => r.creator === currentUser.username) : [];

  if (!currentUser) return null;

  return (
    <>
      <div className="ark-page-bg" />
      <div className="ark-hex-texture" />
      
      <div className="ark-page-content">
        <div className="w-full max-w-6xl mx-auto px-4">
          <div className="flex flex-col md:flex-row justify-between items-start md:items-center gap-4 mb-8">
            <h1 className="ark-title text-2xl">跑团大厅</h1>
            <div className="flex gap-3">
              <button className="ark-btn-primary" onClick={() => setShowCreateModal(true)}>
                <Plus className="w-4 h-4" /> 创建房间
              </button>
              <button className="ark-btn-outline" onClick={() => setShowJoinModal(true)}>
                <DoorOpen className="w-4 h-4" /> 加入私密房间
              </button>
            </div>
          </div>

          {/* 标签页导航 */}
          <div className="mb-6">
            <div className="flex gap-6 border-b border-gray-700 pb-2">
              <button
                onClick={() => setActiveTab('rooms')}
                className={`text-sm font-medium transition-colors flex items-center gap-1 ${
                  activeTab === 'rooms' ? 'text-[#4deeea]' : 'text-gray-400 hover:text-gray-200'
                }`}
              >
                <LayoutGrid className="w-4 h-4" /> 房间列表
              </button>
              <button
                onClick={() => setActiveTab('myRooms')}
                className={`text-sm font-medium transition-colors flex items-center gap-1 ${
                  activeTab === 'myRooms' ? 'text-[#4deeea]' : 'text-gray-400 hover:text-gray-200'
                }`}
              >
                <FolderOpen className="w-4 h-4" /> 我的房间
              </button>
              <button
                onClick={() => setActiveTab('friends')}
                className={`text-sm font-medium transition-colors flex items-center gap-1 ${
                  activeTab === 'friends' ? 'text-[#4deeea]' : 'text-gray-400 hover:text-gray-200'
                }`}
              >
                <Users className="w-4 h-4" /> 好友系统
              </button>
            </div>
          </div>

          {activeTab === 'rooms' && (
            <div className="mb-4">
              <Input
                placeholder="搜索房间名/房间号"
                value={searchKey}
                onChange={(e) => setSearchKey(e.target.value)}
                className="ark-input w-full md:w-64"
              />
            </div>
          )}

          {/* 房间列表 */}
          {activeTab === 'rooms' && (
            <div>
              {filteredRooms.length === 0 ? (
                <div className="text-center py-10 text-gray-500">暂无公开房间</div>
              ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
                  {filteredRooms.map((room, idx) => {
                    const moduleName = room.moduleId ? findModule(room.moduleId)?.title : null;
                    return (
                      <div 
                        key={room.roomId} 
                        className="ark-card flex flex-wrap items-center justify-between"
                        style={{ animationDelay: `${idx * 0.02}s` }}
                      >
                        <div className="flex-1 min-w-0">
                          <div className="font-medium text-[#e5e5e5] truncate">
                            {room.hasPassword === 1 && <Lock className="w-3 h-3 text-yellow-500 inline mr-1" />}
                            {room.roomName}
                          </div>
                          <div className="text-xs text-gray-400 mt-0.5">
                            房主：{room.creator} · {room.currentPlayers}/{room.maxPlayers}人
                            {moduleName && <span className="ml-2 text-[#5bb8c0]">📘 {moduleName}</span>}
                          </div>
                        </div>
                        <div className="flex items-center gap-3 mt-2 sm:mt-0">
                          <span className="text-xs text-[#4deeea]">{room.status === "waiting" ? "等待中" : "游戏中"}</span>
                          <button className="ark-btn-primary text-xs py-1 px-3" onClick={() => {
                            if (room.hasPassword === 1) {
                              const pw = prompt("请输入房间密码");
                              if (pw === null) return;
                              joinRoom(room.roomId, pw);
                            } else {
                              joinRoom(room.roomId);
                            }
                          }}>
                            加入房间
                          </button>
                          {currentUser.username === room.creator && (
                            <span className="text-xs text-[#4deeea]/70">房主</span>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          )}

          {activeTab === 'myRooms' && (
            <div className="space-y-3">
              {filteredMyRooms.length === 0 ? (
                <div className="text-center py-10 text-gray-500">
                  你还没有创建房间
                  <button className="ark-btn-primary mt-2 block mx-auto" onClick={() => setShowCreateModal(true)}>+ 创建房间</button>
                </div>
              ) : (
                filteredMyRooms.map((room, idx) => {
                  const moduleName = room.moduleId 
                    ? PRESET_MODULES.find(m => m.id === room.moduleId)?.title 
                    : null;
                  return (
                    <div 
                      key={room.roomId} 
                      className="ark-card flex flex-wrap items-center justify-between"
                      style={{ animationDelay: `${idx * 0.02}s` }}
                    >
                      <div className="flex-1 min-w-0">
                        <div className="font-medium text-[#e5e5e5] truncate">
                          {room.hasPassword === 1 && <Lock className="w-3 h-3 text-yellow-500 inline mr-1" />}
                          {room.roomName}
                        </div>
                        <div className="text-xs text-gray-400 mt-0.5">
                          房间号：{room.roomId} · {room.currentPlayers}/{room.maxPlayers}人
                          {moduleName && <span className="ml-2 text-[#5bb8c0]">📘 {moduleName}</span>}
                        </div>
                      </div>
                      <div className="flex items-center gap-2 mt-2 sm:mt-0">
                        <button className="ark-btn-primary text-xs py-1 px-3" onClick={() => joinRoom(room.roomId)}>
                          <LogIn className="w-3 h-3 mr-1" /> 进入房间
                        </button>
                        <button
                          className="ark-btn-outline text-xs py-1 px-2"
                          onClick={() => joinRoom(room.roomId)}
                          title="进入房间编辑"
                        >
                          <Edit className="w-3 h-3" />
                        </button>
                        <button
                          className="bg-red-900/60 hover:bg-red-800 text-xs py-1 px-2 rounded"
                          onClick={() => handleDeleteRoom(room.roomId)}
                          title="删除房间"
                        >
                          <Trash2 className="w-3 h-3" />
                        </button>
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          )}

          {activeTab === 'friends' && (
            <div className="ark-card max-w-2xl mx-auto">
              <div className="flex gap-2 mb-6 border-b border-gray-700 pb-3">
                <button onClick={() => setActiveFriendTab('send')} className={`px-4 py-1 transition-all flex items-center gap-2 ${activeFriendTab === 'send' ? 'bg-[#4deeea]/20 text-[#4deeea]' : 'text-gray-400 hover:text-gray-200'}`}>
                  <Send className="w-4 h-4" /> 添加好友
                </button>
                <button onClick={() => setActiveFriendTab('apply')} className={`px-4 py-1 transition-all flex items-center gap-2 ${activeFriendTab === 'apply' ? 'bg-[#4deeea]/20 text-[#4deeea]' : 'text-gray-400 hover:text-gray-200'}`}>
                  <Inbox className="w-4 h-4" /> 好友申请
                </button>
                <button onClick={() => setActiveFriendTab('list')} className={`px-4 py-1 transition-all flex items-center gap-2 ${activeFriendTab === 'list' ? 'bg-[#4deeea]/20 text-[#4deeea]' : 'text-gray-400 hover:text-gray-200'}`}>
                  <List className="w-4 h-4" /> 我的好友
                </button>
              </div>

              {activeFriendTab === 'send' && (
                <div className="space-y-4">
                  <h3 className="font-medium text-[#4deeea] flex items-center gap-2"><UserPlus className="w-4 h-4" />搜索并添加好友</h3>
                  <Input placeholder="输入对方用户名" value={friendInput} onChange={e => setFriendInput(e.target.value)} className="ark-input" />
                  <button onClick={sendFriendRequest} className="w-full ark-btn-primary flex items-center justify-center gap-2">
                    <Send className="w-4 h-4" /> 发送好友请求
                  </button>
                </div>
              )}

              {activeFriendTab === 'apply' && (
                <div className="space-y-3">
                  <h3 className="font-medium text-[#4deeea] flex items-center gap-2"><UserCheck className="w-4 h-4" />收到的好友申请</h3>
                  {friendRequests.filter(r => r.to === currentUser.username).length === 0 ? (
                    <div className="flex flex-col items-center gap-2 py-8 text-gray-500">
                      <Inbox className="w-10 h-10 opacity-40" />
                      <p>暂无好友申请</p>
                    </div>
                  ) : (
                    friendRequests.filter(r => r.to === currentUser.username).map((req, idx) => (
                      <div 
                        key={idx} 
                        className="flex justify-between items-center p-3 border border-gray-700 bg-black/30"
                        style={{ animationDelay: `${idx * 0.03}s` }}
                      >
                        <span className="text-[#e5e5e5] flex items-center gap-2"><UserCircle className="w-4 h-4" />{req.from}</span>
                        <div className="flex gap-2">
                          <button className="ark-btn-primary text-xs py-1" onClick={() => acceptRequest(req.from)}>
                            <Check className="w-3 h-3" /> 同意
                          </button>
                          <button className="ark-btn-outline text-xs py-1" onClick={() => rejectRequest(req.from)}>
                            <X className="w-3 h-3" /> 拒绝
                          </button>
                        </div>
                      </div>
                    ))
                  )}
                </div>
              )}

              {activeFriendTab === 'list' && (
                <div className="space-y-3">
                  <h3 className="font-medium text-[#4deeea] flex items-center gap-2"><Users className="w-4 h-4" />我的好友 ({friends.length})</h3>
                  {friends.length === 0 ? (
                    <div className="flex flex-col items-center gap-2 py-8 text-gray-500">
                      <UserMinus className="w-10 h-10 opacity-40" />
                      <p>暂无好友，快去添加吧</p>
                    </div>
                  ) : (
                    friends.map((friend, idx) => (
                      <div 
                        key={idx} 
                        className="flex justify-between items-center p-3 border border-gray-700 bg-black/30"
                        style={{ animationDelay: `${idx * 0.03}s` }}
                      >
                        <span className="text-[#e5e5e5] flex items-center gap-2"><UserCircle className="w-4 h-4" />{friend.username}</span>
                        <button className="bg-red-900/80 hover:bg-red-800 text-xs py-1 px-3 flex items-center gap-1" onClick={() => deleteFriend(friend.username)}>
                          <UserMinus className="w-3 h-3" /> 删除
                        </button>
                      </div>
                    ))
                  )}
                </div>
              )}
            </div>
          )}
        </div>
      </div>

      {/* 创建房间弹窗 */}
      {showCreateModal && (
        <div className="fixed inset-0 bg-black/80 flex items-center justify-center z-50" onClick={() => setShowCreateModal(false)}>
          <div className="ark-card w-full max-w-md" onClick={e => e.stopPropagation()}>
            <h3 className="ark-title text-xl mb-4">创建房间</h3>
            <div className="space-y-4">
              <div>
                <Label className="ark-label">房间名</Label>
                <Input value={createForm.roomName} onChange={e => setCreateForm({...createForm, roomName: e.target.value})} className="ark-input" />
              </div>
              <div>
                <Label className="ark-label">最大人数</Label>
                <select value={createForm.maxPlayers} onChange={e => setCreateForm({...createForm, maxPlayers: Number(e.target.value)})} className="ark-input w-full">
                  {[2,3,4,5,6].map(n => <option key={n} value={n}>{n}人</option>)}
                </select>
              </div>
              <div>
                <Label className="ark-label">选择模组（可选）</Label>
                <select 
                  value={createForm.moduleId || ""} 
                  onChange={e => setCreateForm({...createForm, moduleId: e.target.value || undefined})}
                  className="ark-input w-full"
                >
                  <option value="">无模组（自由游玩）</option>
                  {PRESET_MODULES.map(mod => (
                    <option key={mod.id} value={mod.id}>{mod.title} ({mod.ruleSystem})</option>
                  ))}
                  {getCustomModules().map(mod => (
                    <option key={mod.id} value={mod.id}>{mod.title} [自定义] ({mod.ruleSystem})</option>
                  ))}
                </select>
              </div>
              <div className="flex items-center justify-between">
                <Label className="ark-label">公开房间</Label>
                <input type="checkbox" checked={createForm.isPublic} onChange={e => setCreateForm({...createForm, isPublic: e.target.checked})} className="accent-[#4deeea]" />
              </div>
              {!createForm.isPublic && (
                <div>
                  <Label className="ark-label">房间密码</Label>
                  <Input type="password" value={createForm.password} onChange={e => setCreateForm({...createForm, password: e.target.value})} className="ark-input" />
                </div>
              )}
              <div className="flex gap-2 pt-2">
                <button className="flex-1 ark-btn-primary" onClick={handleCreateRoom}>创建</button>
                <button className="flex-1 ark-btn-outline" onClick={() => setShowCreateModal(false)}>取消</button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* 加入私密房间弹窗 */}
      {showJoinModal && (
        <div className="fixed inset-0 bg-black/80 flex items-center justify-center z-50" onClick={() => setShowJoinModal(false)}>
          <div className="ark-card w-full max-w-md" onClick={e => e.stopPropagation()}>
            <h3 className="ark-title text-xl mb-4">加入私密房间</h3>
            <div className="space-y-4">
              <div>
                <Label className="ark-label">房间号</Label>
                <Input value={joinRoomId} onChange={e => setJoinRoomId(e.target.value)} className="ark-input" />
              </div>
              <div>
                <Label className="ark-label">密码</Label>
                <Input type="password" value={joinPassword} onChange={e => setJoinPassword(e.target.value)} className="ark-input" />
              </div>
              <div className="flex gap-2 pt-2">
                <button className="flex-1 ark-btn-primary" onClick={handleJoinPrivate}>加入</button>
                <button className="flex-1 ark-btn-outline" onClick={() => setShowJoinModal(false)}>取消</button>
              </div>
            </div>
          </div>
        </div>
      )}
    </>
  );
}