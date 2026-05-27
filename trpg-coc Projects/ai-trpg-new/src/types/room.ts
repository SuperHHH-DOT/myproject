// 房间相关类型定义 - 统一的类型来源

export type RoomStatus = "waiting" | "playing";

export type RoomInfo = {
  roomId: string;
  roomName: string;
  maxPlayers: number;
  currentPlayers: number;
  members: string[];
  creator: string;
  status: RoomStatus;
  notice: string;
  scriptName: string;
  kpUsers: string[];
  moduleId?: string;
};

export type CharBattleState = {
  hp: number;
  maxHp: number;
  san: number;
  maxSan: number;
  tempBuff: string;
  tempDebuff: string;
  note: string;
  // Phase 11C: 理智状态
  insanityState: number;    // 0=正常, 1=疯狂发作, 2=临时疯狂, 3=长期疯狂
  sanLossThisScene: number; // 当前场景累计SAN损失
};

export type TurnOrderItem = {
  username: string;
  dex: number;
  pow: number;
};

// Phase E: 结构化检定请求
export type CheckRequest = {
  skill: string;
  difficulty: string;
  target: number;
  reason: string;
  bonus_dice: number;   // Phase 11B: 奖励骰数
  penalty_dice: number;  // Phase 11B: 惩罚骰数
};

// Phase 11A: NPC 对话
export type NpcDialogue = {
  npc_name: string;
  text: string;
  emotion: string;
  target: string;
};

export type ChatMessage = {
  sender: string;
  nickname: string;
  avatar: string;
  message: string;
  time: string;
  checkRequest?: CheckRequest;  // Phase E: 结构化检定卡片
  npcDialogue?: NpcDialogue;    // Phase 11A: NPC 对话
};

export type DiceResult = {
  total: number;
  details: string;
  isBigSuccess?: boolean;
  isBigFail?: boolean;
};

export const DEFAULT_BATTLE_STATE: CharBattleState = {
  hp: 0,
  maxHp: 0,
  san: 0,
  maxSan: 0,
  tempBuff: "",
  tempDebuff: "",
  note: "",
  insanityState: 0,
  sanLossThisScene: 0,
};

export const COC_SCRIPT_LIST = [
  "无剧本自由游玩",
  "黑暗深处",
  "午夜凶宅",
  "深山古寺",
  "都市怪谈",
  "废弃研究所",
];
