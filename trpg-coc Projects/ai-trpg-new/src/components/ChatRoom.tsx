import { useState, useEffect, useRef } from 'react';

// 1. 扩展接口，新增头像字段
interface Message {
  id: number;
  user: string;
  avatar: string; // 新增头像
  content: string;
  time: string;
}

export default function ChatRoom() {
  const scrollRef = useRef<HTMLDivElement>(null);

  // 2. 聊天记录缓存（兼容旧数据，自动补充头像）
  const [messages, setMessages] = useState<Message[]>(() => {
    const old = localStorage.getItem("chat_msg_list");
    if (old) {
      const list = JSON.parse(old);
      // 兼容旧消息，没有头像的自动补充默认头像
      return list.map((item: any) => ({
        ...item,
        avatar: item.avatar || "https://picsum.photos/seed/default/100/100"
      }));
    }
    return [{ 
      id: 1, 
      user: "系统", 
      avatar: "https://picsum.photos/seed/system/100/100",
      content: "欢迎进入公共聊天室", 
      time: new Date().toLocaleTimeString() 
    }];
  });

  // 3. 读取登录用户：用户名 + 头像（核心修改）
  const [userInfo] = useState(() => {
    try {
      const currentUser = localStorage.getItem("currentUser");
      if (currentUser) {
        const user = JSON.parse(currentUser);
        return {
          username: user.username || "匿名用户",
          // 读取你上传的头像，无头像则用默认图
          avatar: user.avatar || "https://picsum.photos/seed/user/100/100"
        };
      }
    } catch (e) {}
    return { 
      username: "匿名用户", 
      avatar: "https://picsum.photos/seed/user/100/100" 
    };
  });

  const [input, setInput] = useState('');

  // 自动保存聊天记录
  useEffect(() => {
    localStorage.setItem("chat_msg_list", JSON.stringify(messages));
  }, [messages]);

  // 自动滚动到底部
  useEffect(() => {
    if (scrollRef.current) {
      scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
    }
  }, [messages]);

  const sendMessage = (e: React.FormEvent) => {
    e.preventDefault();
    if (!input.trim()) return;

    // 4. 发送消息时带上自己的头像
    const newMsg: Message = {
      id: Date.now(),
      user: userInfo.username,
      avatar: userInfo.avatar,
      content: input.trim(),
      time: new Date().toLocaleTimeString()
    };

    setMessages(prev => [...prev, newMsg]);
    setInput('');
  };

  return (
    <div className="max-w-2xl mx-auto p-4 h-[600px] flex flex-col bg-white rounded-lg shadow">
      <h2 className="text-xl font-bold mb-4 text-center">💬 公共聊天室</h2>

      <div 
        ref={scrollRef}
        className="flex-1 overflow-y-auto p-3 bg-gray-50 rounded mb-4 space-y-3"
      >
        {messages.map(msg => (
          // 5. 布局修改：头像 + 消息气泡
          <div 
            key={msg.id}
            className={`flex items-end gap-2 ${
              msg.user === "系统"
                ? "justify-center"
                : msg.user === userInfo.username
                ? "justify-end"
                : "justify-start"
            }`}
          >
            {/* 左侧头像（别人的消息） */}
            {msg.user !== "系统" && msg.user !== userInfo.username && (
              <img 
                src={msg.avatar} 
                className="w-8 h-8 rounded-full object-cover border" 
                alt="avatar" 
              />
            )}

            {/* 消息气泡（保留你原有样式） */}
            <div className={`max-w-[70%] p-2 rounded-md ${
              msg.user === "系统"
                ? "text-center text-gray-500 bg-gray-100"
                : msg.user === userInfo.username
                ? "bg-blue-500 text-white"
                : "bg-gray-200"
            }`}>
              <div className="text-xs opacity-80 mb-1">
                {msg.user} · {msg.time}
              </div>
              <p>{msg.content}</p>
            </div>

            {/* 右侧头像（自己的消息） */}
            {msg.user !== "系统" && msg.user === userInfo.username && (
              <img 
                src={msg.avatar} 
                className="w-8 h-8 rounded-full object-cover border" 
                alt="avatar" 
              />
            )}
          </div>
        ))}
      </div>

      <form onSubmit={sendMessage} className="flex gap-2">
        <input
          type="text"
          value={input}
          onChange={(e) => setInput(e.target.value)}
          placeholder="输入消息，禁止空发送..."
          className="flex-1 p-2 border rounded"
        />
        <button 
          type="submit" 
          className="px-5 bg-green-500 text-white rounded hover:bg-green-600"
        >
          发送
        </button>
      </form>
    </div>
  );
}