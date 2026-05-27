import { useState, useEffect, useRef } from "react";
import { useNavigate } from "react-router-dom";
import { Input } from "@/components/ui/input";
import {
  Send, Users, MessageSquare, LogOut,
  Plus, User, Menu
} from 'lucide-react';
import { WS_URL } from "@/config";
import { showToast } from "@/components/Toast";

type ChatMessage = {
  id: string;
  username: string;
  content: string;
  timestamp: number;
  roomId: string;
};

type UserInfo = {
  username: string;
  avatar?: string;
};

export default function ChatPage() {
  const navigate = useNavigate();
  const [currentUser, setCurrentUser] = useState<UserInfo | null>(null);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [inputMsg, setInputMsg] = useState("");
  const [onlineUsers, setOnlineUsers] = useState<string[]>([]);
  const [roomList, setRoomList] = useState<string[]>(["大厅"]);
  const [currentRoom, setCurrentRoom] = useState("大厅");
  const [ws, setWs] = useState<WebSocket | null>(null);
  const [showUserPanel, setShowUserPanel] = useState(true);
  const messagesEndRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    const userStr = localStorage.getItem("currentUser");
    if (!userStr) {
      navigate("/login");
      return;
    }
    const user = JSON.parse(userStr);
    setCurrentUser({ username: user.username, avatar: user.avatar });
  }, [navigate]);

  useEffect(() => {
    if (!currentUser) return;

    const websocket = new WebSocket(`${WS_URL}/chat?username=${encodeURIComponent(currentUser.username)}`);
    setWs(websocket);

    websocket.onmessage = (event) => {
      let data: any;
      try { data = JSON.parse(event.data); }
      catch { return; }

      switch (data.type) {
        case "message":
          setMessages(prev => [...prev, {
            id: Date.now().toString(),
            username: data.username,
            content: data.content,
            timestamp: data.timestamp,
            roomId: data.roomId || currentRoom,
          }]);
          break;
        case "online_users":
          setOnlineUsers(data.users);
          break;
        case "room_list":
          setRoomList(prev => [...new Set([...prev, ...data.rooms])]);
          break;
        case "join_room":
          if (data.roomName) {
            setRoomList(prev => [...new Set([...prev, data.roomName])]);
          }
          break;
        case "system":
          setMessages(prev => [...prev, {
            id: Date.now().toString(),
            username: "系统",
            content: data.content,
            timestamp: Date.now(),
            roomId: currentRoom,
          }]);
          break;
      }
    };

    return () => {
      websocket.close();
    };
  }, [currentUser]);

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages]);

  const sendMessage = () => {
    if (!inputMsg.trim()) return;
    if (!ws || ws.readyState !== WebSocket.OPEN) {
      showToast("连接未建立，请稍后再试", "error");
      return;
    }

    ws.send(JSON.stringify({
      type: "message",
      roomId: currentRoom,
      content: inputMsg,
      username: currentUser?.username,
    }));
    setInputMsg("");
    inputRef.current?.focus();
  };

  const joinRoom = (roomName: string) => {
    if (!roomName.trim()) return;
    if (!ws || ws.readyState !== WebSocket.OPEN) return;

    ws.send(JSON.stringify({
      type: "join_room",
      roomId: roomName,
      username: currentUser?.username,
    }));
    setCurrentRoom(roomName);
  };

  const createRoom = () => {
    const name = prompt("请输入房间名称");
    if (name && name.trim()) {
      joinRoom(name.trim());
    }
  };

  const logout = () => {
    localStorage.removeItem("currentUser");
    localStorage.removeItem("auth_token");
    navigate("/login");
  };

  if (!currentUser) return null;

  return (
    <>
      <div className="ark-page-bg" />
      <div className="ark-hex-texture" />
      <div className="ark-page-content">
        <div className="flex h-screen w-full overflow-hidden">
          <div className={`${showUserPanel ? 'w-64' : 'w-12'} transition-all duration-300 bg-black/30 border-r border-gray-700 flex flex-col`}>
            <button
              onClick={() => setShowUserPanel(!showUserPanel)}
              className="p-3 text-[#5bb8c0] hover:bg-gray-800/50 transition-colors flex items-center gap-2 border-b border-gray-700"
            >
              <Menu className="w-5 h-5" />
              {showUserPanel && <span>菜单</span>}
            </button>

            {showUserPanel && (
              <div className="flex-1 overflow-y-auto p-4 space-y-6">
                <div className="border-b border-gray-700 pb-3">
                  <div className="flex items-center gap-2 text-gray-300">
                    <User className="w-5 h-5" />
                    <span className="truncate">{currentUser.username}</span>
                  </div>
                </div>

                <div>
                  <h3 className="text-sm font-semibold text-[#5bb8c0] mb-2 flex items-center gap-1">
                    <Users className="w-4 h-4" /> 在线用户 ({onlineUsers.length})
                  </h3>
                  <div className="space-y-1">
                    {onlineUsers.map(user => (
                      <div key={user} className="text-sm text-gray-400 truncate flex items-center gap-1">
                        <div className="w-2 h-2 rounded-full bg-green-500 animate-pulse"></div>
                        {user}
                      </div>
                    ))}
                  </div>
                </div>

                <div>
                  <div className="flex justify-between items-center mb-2">
                    <h3 className="text-sm font-semibold text-[#5bb8c0] flex items-center gap-1">
                      <MessageSquare className="w-4 h-4" /> 房间列表
                    </h3>
                    <button onClick={createRoom} className="text-[#5bb8c0] hover:text-white">
                      <Plus className="w-4 h-4" />
                    </button>
                  </div>
                  <div className="space-y-1">
                    {roomList.map(room => (
                      <button
                        key={room}
                        onClick={() => joinRoom(room)}
                        className={`w-full text-left px-2 py-1 rounded text-sm transition-colors ${
                          currentRoom === room
                            ? 'bg-[#3a9ea5]/30 text-white'
                            : 'text-gray-400 hover:bg-gray-800/50'
                        }`}
                      >
                        # {room}
                      </button>
                    ))}
                  </div>
                </div>

                <button
                  onClick={logout}
                  className="w-full mt-4 ark-btn-outline text-sm flex items-center justify-center gap-1 py-1.5 text-red-400"
                >
                  <LogOut className="w-4 h-4" /> 退出登录
                </button>
              </div>
            )}
          </div>

          <div className="flex-1 flex flex-col">
            <div className="bg-black/30 border-b border-gray-700 px-4 py-3 flex justify-between items-center">
              <div className="flex items-center gap-2">
                <MessageSquare className="w-5 h-5 text-[#5bb8c0]" />
                <span className="font-semibold text-[#e5e5e5]">当前房间：{currentRoom}</span>
              </div>
              <div className="text-xs text-gray-500">
                在线人数: {onlineUsers.length}
              </div>
            </div>

            <div className="flex-1 overflow-y-auto p-4 space-y-3">
              {messages.filter(m => m.roomId === currentRoom).map((msg) => (
                <div key={msg.id} className={`flex ${msg.username === currentUser.username ? 'justify-end' : 'justify-start'}`}>
                  {msg.username !== currentUser.username && (
                    <div className="flex-shrink-0 mr-2">
                      <div className="w-8 h-8 rounded-full bg-[#3a9ea5]/30 flex items-center justify-center text-[#5bb8c0] text-xs">
                        {msg.username.charAt(0).toUpperCase()}
                      </div>
                    </div>
                  )}
                  <div className={`max-w-[70%] rounded-lg px-3 py-2 ${
                    msg.username === currentUser.username
                      ? 'bg-[#3a9ea5]/40 text-white rounded-tr-none'
                      : msg.username === "系统"
                      ? 'bg-gray-800/60 text-[#5bb8c0] italic rounded-full text-xs'
                      : 'bg-gray-800/80 text-gray-200 rounded-tl-none'
                  }`}>
                    {msg.username !== "系统" && (
                      <div className="text-xs text-[#5bb8c0]/80 mb-1">
                        {msg.username}
                      </div>
                    )}
                    <div className="text-sm break-words">{msg.content}</div>
                    <div className="text-xs text-gray-500 mt-1 text-right">
                      {new Date(msg.timestamp).toLocaleTimeString()}
                    </div>
                  </div>
                </div>
              ))}
              <div ref={messagesEndRef} />
            </div>

            <div className="p-4 border-t border-gray-700 bg-black/30">
              <div className="flex gap-2">
                <Input
                  ref={inputRef}
                  value={inputMsg}
                  onChange={(e) => setInputMsg(e.target.value)}
                  onKeyDown={(e) => e.key === "Enter" && sendMessage()}
                  placeholder="输入消息..."
                  className="flex-1 ark-input h-10"
                />
                <button onClick={sendMessage} className="ark-btn-primary h-10 flex items-center gap-1">
                  <Send className="w-4 h-4" /> 发送
                </button>
              </div>
            </div>
          </div>
        </div>
      </div>
    </>
  );
}
