import { useState, useCallback } from "react";
import type { TurnOrderItem } from "@/types/room";

export function useTurnOrder(
  roomInfo: any,
  getCharacterCard: (username: string) => any,
  getEquipmentBonuses?: (username: string) => { dexBonus: number }
) {
  const [turnOrderList, setTurnOrderList] = useState<TurnOrderItem[]>([]);
  const [nowTurnIndex, setNowTurnIndex] = useState(-1);

  const addAllMembers = useCallback(() => {
    if (!roomInfo) return;
    const list: TurnOrderItem[] = roomInfo.members.map((name: string) => {
      const char = getCharacterCard(name) || { dex: 10, pow: 10 };
      const bonuses = getEquipmentBonuses ? getEquipmentBonuses(name) : { dexBonus: 0 };
      const adjustedDex = (char.dex || 10) + (bonuses.dexBonus || 0);
      return { username: name, dex: adjustedDex, pow: char.pow || 10 };
    });
    list.sort((a, b) => b.dex - a.dex);
    setTurnOrderList(list);
    setNowTurnIndex(-1);
  }, [roomInfo, getCharacterCard, getEquipmentBonuses]);

  const sortByDex = useCallback(() => {
    setTurnOrderList([...turnOrderList].sort((a, b) => b.dex - a.dex));
  }, [turnOrderList]);

  const sortByPow = useCallback(() => {
    setTurnOrderList([...turnOrderList].sort((a, b) => b.pow - a.pow));
  }, [turnOrderList]);

  const moveUp = useCallback(
    (idx: number) => {
      if (idx <= 0) return;
      const arr = [...turnOrderList];
      [arr[idx], arr[idx - 1]] = [arr[idx - 1], arr[idx]];
      setTurnOrderList(arr);
    },
    [turnOrderList]
  );

  const moveDown = useCallback(
    (idx: number) => {
      if (idx >= turnOrderList.length - 1) return;
      const arr = [...turnOrderList];
      [arr[idx], arr[idx + 1]] = [arr[idx + 1], arr[idx]];
      setTurnOrderList(arr);
    },
    [turnOrderList]
  );

  const removeItem = useCallback(
    (idx: number) => {
      const arr = turnOrderList.filter((_, i) => i !== idx);
      setTurnOrderList(arr);
      if (nowTurnIndex >= arr.length) setNowTurnIndex(-1);
    },
    [turnOrderList, nowTurnIndex]
  );

  const clearAll = useCallback(() => {
    setTurnOrderList([]);
    setNowTurnIndex(-1);
  }, []);

  const nextTurn = useCallback(() => {
    if (turnOrderList.length === 0) return;
    setNowTurnIndex((prev) =>
      prev >= turnOrderList.length - 1 ? 0 : prev + 1
    );
  }, [turnOrderList]);

  const startCombat = useCallback(() => {
    if (!roomInfo) return "";
    const list: TurnOrderItem[] = roomInfo.members.map((name: string) => {
      const char = getCharacterCard(name) || { dex: 10, pow: 10 };
      const bonuses = getEquipmentBonuses ? getEquipmentBonuses(name) : { dexBonus: 0 };
      const adjustedDex = (char.dex || 10) + (bonuses.dexBonus || 0);
      return { username: name, dex: adjustedDex, pow: char.pow || 10 };
    });
    list.sort((a, b) => b.dex - a.dex);
    setTurnOrderList(list);
    setNowTurnIndex(0);
    let result = "【行动顺序】战斗开始！按敏捷排序：\n";
    list.forEach((item, idx) => {
      result += `${idx + 1}. ${item.username} (DEX: ${item.dex})\n`;
    });
    return result;
  }, [roomInfo, getCharacterCard, getEquipmentBonuses]);

  return {
    turnOrderList,
    nowTurnIndex,
    setNowTurnIndex,
    addAllMembers,
    sortByDex,
    sortByPow,
    moveUp,
    moveDown,
    removeItem,
    clearAll,
    nextTurn,
    startCombat,
  };
}
