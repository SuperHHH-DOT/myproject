// 统一的角色卡数据管理工具 - 所有页面都使用这个文件来操作角色卡
import type { Equipment } from "./CharacterPage";

export type SkillEntry = {
  name: string;
  value: number;
  initial?: number;
  jobAllocated?: number;
  hobbyAllocated?: number;
};

// 🔥 扩展类型：新增技能、装备字段（兼容旧角色卡，设为可选）
export type CharacterCard = {
  id: string;
  name: string;
  age: string;
  sex: string;
  str: number;
  con: number;
  siz: number;
  dex: number;
  cha: number;
  int: number;
  pow: number;
  edu: number;
  luc?: number;
  luck: number;
  skills?: string;
  backstory?: string;
  note?: string;
  owner: string;
  createdAt: string;
  baseSkills?: SkillEntry[];
  customSkills?: SkillEntry[];
  equipmentList?: Equipment[];
  job?: string;
  confirmedCustomJobName?: string;
  story?: string;
  jobAvatar?: string;
};

// 保存角色卡到本地存储
export const saveCharacterCard = (card: CharacterCard): void => {
  try {
    const existingCards = getAllCharacterCards();
    const existingIndex = existingCards.findIndex(c => c.id === card.id);
    
    if (existingIndex !== -1) {
      existingCards[existingIndex] = card;
    } else {
      existingCards.push(card);
    }
    
    localStorage.setItem("all_character_cards", JSON.stringify(existingCards));
  } catch (e) {
    throw new Error("角色卡保存失败");
  }
};

// 获取所有角色卡
export const getAllCharacterCards = (): CharacterCard[] => {
  runMigration();
  try {
    const data = localStorage.getItem("all_character_cards");
    if (!data) return [];
    return JSON.parse(data);
  } catch {
    return [];
  }
};

// 一次性迁移：将旧 key 的数据合并到 all_character_cards
function runMigration(): void {
  if (localStorage.getItem("_migrated_v1")) return;

  const existing = JSON.parse(localStorage.getItem("all_character_cards") || "[]") as CharacterCard[];

  // 迁移 all_character_list（旧 ProfilePage 嵌套结构）
  try {
    const oldList = JSON.parse(localStorage.getItem("all_character_list") || "[]");
    for (const old of oldList) {
      if (!old?.baseInfo) continue;
      const exists = existing.find((c) => c.id === old.id);
      if (!exists) {
        existing.push({
          id: old.id || Date.now().toString(),
          name: old.baseInfo.name || old.charName || "未命名",
          age: String(old.baseInfo.age || 20),
          sex: old.baseInfo.gender || "",
          str: old.attributes?.str || 50,
          con: old.attributes?.con || 50,
          siz: 50,
          dex: old.attributes?.dex || 50,
          cha: old.attributes?.cha || 50,
          int: old.attributes?.int || 50,
          pow: old.attributes?.pow || 50,
          edu: 50,
          luck: old.attributes?.luc || 50,
          job: old.baseInfo.job || "无职业",
          story: old.baseInfo.story || "",
          baseSkills: old.baseSkills || [],
          customSkills: old.customSkills || [],
          equipmentList: old.equipmentList || [],
          owner: localStorage.getItem("currentUser")
            ? JSON.parse(localStorage.getItem("currentUser")!).username
            : "unknown",
          createdAt: old.id ? new Date(parseInt(old.id)).toISOString() : new Date().toISOString(),
        });
      }
    }
  } catch { /* ignore parse errors */ }

  // 迁移 coc_character_full（旧 CharacterPage 草稿）
  try {
    const oldDraft = JSON.parse(localStorage.getItem("coc_character_full") || "null");
    if (oldDraft && oldDraft.name) {
      const exists = existing.find((c) => c.id === oldDraft.id);
      if (!exists) {
        existing.push({
          id: oldDraft.id || Date.now().toString(),
          name: oldDraft.name || "未命名",
          age: String(oldDraft.age || 20),
          sex: oldDraft.gender || oldDraft.sex || "",
          str: oldDraft.str || 50,
          con: oldDraft.con || 50,
          siz: oldDraft.siz || 50,
          dex: oldDraft.dex || 50,
          cha: oldDraft.cha || 50,
          int: oldDraft.int || 50,
          pow: oldDraft.pow || 50,
          edu: oldDraft.edu || 50,
          luck: oldDraft.luck || 50,
          job: oldDraft.job || "无职业",
          story: oldDraft.story || oldDraft.backstory || "",
          baseSkills: oldDraft.baseSkills || [],
          customSkills: oldDraft.customSkills || [],
          equipmentList: oldDraft.equipmentList || [],
          owner: oldDraft.owner || (localStorage.getItem("currentUser")
            ? JSON.parse(localStorage.getItem("currentUser")!).username
            : "unknown"),
          createdAt: oldDraft.createdAt || new Date().toISOString(),
          jobAvatar: oldDraft.jobAvatar,
        });
      }
    }
  } catch { /* ignore parse errors */ }

  localStorage.setItem("all_character_cards", JSON.stringify(existing));
  localStorage.setItem("_migrated_v1", "1");
}

// 获取指定用户的所有角色卡
export const getCharacterCardByOwner = (username: string, returnAll: boolean = false): CharacterCard | CharacterCard[] | null => {
  const allCards = getAllCharacterCards();
  const userCards = allCards.filter(card => card.owner === username).map(card => ({
    ...card,
    luck: card.luck || 50,
    baseSkills: card.baseSkills || [],
    customSkills: card.customSkills || [],
    equipmentList: card.equipmentList || []
  }));
  
  if (userCards.length === 0) return null;
  if (returnAll) return userCards;
  
  return userCards.sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime())[0];
};

// 删除角色卡
export const deleteCharacterCard = (cardId: string): void => {
  try {
    const existingCards = getAllCharacterCards();
    const newCards = existingCards.filter(c => c.id !== cardId);
    localStorage.setItem("all_character_cards", JSON.stringify(newCards));
  } catch (e) {
    throw new Error("角色卡删除失败");
  }
};

// 导出角色卡为 JSON 文件
export const exportCharacterCardAsJson = (card: CharacterCard): void => {
  const exportData = { ...card, exportedAt: new Date().toISOString(), version: "1.0" };
  const blob = new Blob([JSON.stringify(exportData, null, 2)], { type: "application/json" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = `${card.name}_${card.id}_coc7e.json`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
};