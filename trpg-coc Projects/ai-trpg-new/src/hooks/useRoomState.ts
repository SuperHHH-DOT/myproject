import { useState, useEffect, useCallback } from "react";
import type { RoomInfo } from "@/types/room";
import { fetchRoomList } from "@/services/api";

export function useRoomState(
  roomId: string | undefined,
  currentUser: any,
  addHandler: (type: string, handler: (data: any) => void) => () => void
) {
  const [roomInfo, setRoomInfo] = useState<RoomInfo | null>(null);
  const [isLoading, setIsLoading] = useState(true);

  const loadRoomDetail = useCallback(async () => {
    if (!roomId) return;
    try {
      const data = await fetchRoomList();
      if (data.rooms && Array.isArray(data.rooms)) {
        const room = data.rooms.find((r: any) => r.roomId === roomId);
        if (room) {
          setRoomInfo({
            roomId: room.roomId,
            roomName: room.roomName || "跑团房间",
            maxPlayers: room.maxPlayers || 4,
            currentPlayers: room.currentPlayers || 1,
            members: room.members || [currentUser?.username],
            creator: room.creator || currentUser?.username,
            status: room.status === 1 ? "playing" : "waiting",
            notice: room.notice || "欢迎来到跑团房间~",
            scriptName: room.scriptName || "无剧本自由游玩",
            kpUsers: [],
            moduleId: room.moduleId,
          });
        }
      }
    } catch {
      // 后端不可用时静默失败
    } finally {
      setIsLoading(false);
    }
  }, [roomId, currentUser]);

  useEffect(() => {
    loadRoomDetail();
  }, [loadRoomDetail]);

  // 监听后端广播的 room_state
  useEffect(() => {
    const unsub = addHandler("room_state", (data) => {
      setRoomInfo((prev) =>
        prev
          ? {
              ...prev,
              status: data.state === 1 ? "playing" : "waiting",
              members: data.members || prev.members,
            }
          : prev
      );
    });
    return unsub;
  }, [addHandler]);

  const isOwner = roomInfo?.creator === currentUser?.username;
  const isKP =
    roomInfo?.kpUsers?.includes(currentUser?.username) ||
    roomInfo?.creator === currentUser?.username;

  return { roomInfo, setRoomInfo, isLoading, isOwner, isKP, reloadRoom: loadRoomDetail };
}
