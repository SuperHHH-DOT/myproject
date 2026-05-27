import { useState, useCallback } from "react";
import type { CharBattleState } from "@/types/room";
import { DEFAULT_BATTLE_STATE } from "@/types/room";

export function useBattleState(
  currentUser: any,
  roomId: string | undefined,
  sendMessage: (data: object) => void,
  addHandler: (type: string, handler: (data: any) => void) => () => void
) {
  const [battleStateMap, setBattleStateMap] = useState<
    Record<string, CharBattleState>
  >({});

  // 从后端 temp_status 广播同步战斗状态
  const addBattleHandler = useCallback(() => {
    return addHandler("temp_status", (data: any) => {
      const { player, tempBuff, tempDebuff, hp, san, maxHp, maxSan,
              insanityState, sanLossThisScene } = data;
      setBattleStateMap((prev) => {
        const st = { ...(prev[player] || DEFAULT_BATTLE_STATE) };
        if (tempBuff !== undefined) st.tempBuff = tempBuff;
        if (tempDebuff !== undefined) st.tempDebuff = tempDebuff;
        if (hp !== undefined) st.hp = hp;
        if (san !== undefined) st.san = san;
        if (maxHp !== undefined) st.maxHp = maxHp;
        if (maxSan !== undefined) st.maxSan = maxSan;
        if (insanityState !== undefined) st.insanityState = insanityState;
        if (sanLossThisScene !== undefined) st.sanLossThisScene = sanLossThisScene;
        return { ...prev, [player]: st };
      });
    });
  }, [addHandler]);

  const changeBattleNum = useCallback(
    (username: string, field: "hp" | "san", change: number) => {
      if (!roomId) return;
      sendMessage({
        type: "battle_update",
        roomId,
        player: username,
        field,
        change,
      });
    },
    [roomId, sendMessage]
  );

  const initBattleState = useCallback(() => {
    if (!currentUser || !roomId) return;
    const char = JSON.parse(
      localStorage.getItem("all_character_cards") || "[]"
    ).find((c: any) => c.owner === currentUser.username);
    sendMessage({
      type: "battle_init",
      roomId,
      player: currentUser.username,
      character: char || null,
    });
  }, [currentUser, roomId, sendMessage]);

  const resetBattleState = useCallback(() => {
    initBattleState();
  }, [initBattleState]);

  const kpBatchSan = useCallback(
    (amount: number) => {
      if (!roomId) return;
      sendMessage({ type: "kp_batch_san", roomId, change: amount });
    },
    [roomId, sendMessage]
  );

  const kpResetAll = useCallback(() => {
    if (!roomId) return;
    sendMessage({ type: "kp_reset_all", roomId });
  }, [roomId, sendMessage]);

  const sendAttack = useCallback(
    (targetUsername: string, damageDice: string) => {
      if (!currentUser || !roomId) return;
      sendMessage({
        type: "battle_attack",
        roomId,
        attacker: currentUser.username,
        target: targetUsername,
        damageDice,
      });
    },
    [currentUser, roomId, sendMessage]
  );

  const setLocalStatus = useCallback(
    (username: string, field: "tempBuff" | "tempDebuff", value: string) => {
      setBattleStateMap((prev) => {
        const st = { ...(prev[username] || DEFAULT_BATTLE_STATE) };
        st[field] = value;
        return { ...prev, [username]: st };
      });
      if (roomId) {
        sendMessage({
          type: "temp_status",
          roomId,
          player: username,
          [field]: value,
        });
      }
    },
    [roomId, sendMessage]
  );

  const myState =
    battleStateMap[currentUser?.username] || DEFAULT_BATTLE_STATE;

  return {
    battleStateMap,
    myState,
    changeBattleNum,
    initBattleState,
    resetBattleState,
    kpBatchSan,
    kpResetAll,
    sendAttack,
    addBattleHandler,
    setLocalStatus,
  };
}
