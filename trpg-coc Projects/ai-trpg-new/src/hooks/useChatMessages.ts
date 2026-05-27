import { useState, useCallback, useEffect } from "react";
import type { ChatMessage, CheckRequest, NpcDialogue } from "@/types/room";

export function useChatMessages(
  currentUser: any,
  roomId: string | undefined,
  sendMessage: (data: object) => void,
  addHandler: (type: string, handler: (data: any) => void) => () => void
) {
  const [chatList, setChatList] = useState<ChatMessage[]>([]);

  // 监听聊天消息（来自 WebSocket 广播）
  useEffect(() => {
    const unsub = addHandler("chat", (data: any) => {
      if (data.sender && data.message) {
        const newMsg: ChatMessage = {
          sender: data.sender,
          nickname: data.nickname || data.sender,
          avatar: data.avatar || "?",
          message: data.message,
          time: new Date().toLocaleTimeString(),
        };
        setChatList((prev) => [...prev, newMsg]);
      }
    });
    return unsub;
  }, [addHandler]);

  // Phase E: 监听结构化检定请求
  useEffect(() => {
    const unsub = addHandler("check_request", (data: any) => {
      if (data.skill && data.target) {
        const bd = data.bonus_dice || 0;
        const pd = data.penalty_dice || 0;
        const cr: CheckRequest = {
          skill: data.skill || "未知",
          difficulty: data.difficulty || "regular",
          target: data.target || 50,
          reason: data.reason || "",
          bonus_dice: bd,
          penalty_dice: pd,
        };
        let bpTag = "";
        if (bd > 0) bpTag = ` [${bd}奖励骰]`;
        else if (pd > 0) bpTag = ` [${pd}惩罚骰]`;
        const newMsg: ChatMessage = {
          sender: "kp",
          nickname: "KP",
          avatar: "?",
          message: `【检定请求】${cr.skill}${bpTag} (目标${cr.target})`,
          time: new Date().toLocaleTimeString(),
          checkRequest: cr,
        };
        setChatList((prev) => [...prev, newMsg]);
      }
    });
    return unsub;
  }, [addHandler]);

  // Phase 11A: 监听 NPC 对话
  useEffect(() => {
    const unsub = addHandler("npc_dialogue", (data: any) => {
      if (data.npc_name && data.text) {
        const nd: NpcDialogue = {
          npc_name: data.npc_name,
          text: data.text,
          emotion: data.emotion || "neutral",
          target: data.target || "all",
        };
        const emotionLabel =
          nd.emotion === "friendly" ? "友好地" :
          nd.emotion === "nervous" ? "紧张地" :
          nd.emotion === "hostile" ? "敌意地" :
          nd.emotion === "scared" ? "恐惧地" :
          nd.emotion === "mysterious" ? "神秘地" : "";
        const newMsg: ChatMessage = {
          sender: "npc",
          nickname: nd.npc_name,
          avatar: "?",
          message: `${emotionLabel}${emotionLabel ? "说：" : ""}${nd.text}`,
          time: new Date().toLocaleTimeString(),
          npcDialogue: nd,
        };
        setChatList((prev) => [...prev, newMsg]);
      }
    });
    return unsub;
  }, [addHandler]);

  const sendChat = useCallback(
    (content: string) => {
      if (!content.trim() || !currentUser || !roomId) return;
      const cards = JSON.parse(
        localStorage.getItem("all_character_cards") || "[]"
      );
      const character =
        cards.find((c: any) => c.owner === currentUser.username) || null;
      sendMessage({
        roomId,
        sender: currentUser.username,
        nickname: currentUser.username,
        message: content,
        avatar: "?",
        character,
        battleState: null,
      });
    },
    [currentUser, roomId, sendMessage]
  );

  return { chatList, sendChat };
}
