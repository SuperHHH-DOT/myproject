import { useCallback } from "react";
import type { DiceResult } from "@/types/room";

export function useDiceSystem() {
  const parseDiceExpression = useCallback(
    (expr: string): DiceResult | null => {
      const regex = /^(\d*)d(\d+)([+-]\d+)?$/i;
      const match = expr.trim().match(regex);
      if (!match) return null;
      const count = match[1] ? parseInt(match[1]) : 1;
      const sides = parseInt(match[2]);
      const modifier = match[3] ? parseInt(match[3]) : 0;
      if (count < 1 || count > 100 || sides < 2 || sides > 1000) return null;

      const rolls: number[] = [];
      for (let i = 0; i < count; i++) {
        rolls.push(Math.floor(Math.random() * sides) + 1);
      }
      const sum = rolls.reduce((a, b) => a + b, 0);
      const total = sum + modifier;

      let details = `${count}d${sides}`;
      if (modifier !== 0)
        details += modifier > 0 ? `+${modifier}` : `${modifier}`;
      details += ` = ${rolls.join("+")}`;
      if (modifier !== 0)
        details += modifier > 0 ? `+${modifier}` : `${modifier}`;
      details += ` = ${total}`;

      let isBigSuccess = false,
        isBigFail = false;
      if (sides === 100 && count === 1) {
        if (rolls[0] === 1) isBigSuccess = true;
        if (rolls[0] === 100) isBigFail = true;
      }
      return { total, details, isBigSuccess, isBigFail };
    },
    []
  );

  const rollDice = useCallback(
    (expr: string): string | null => {
      const result = parseDiceExpression(expr);
      if (!result) return null;
      return `${expr} = ${result.details}`;
    },
    [parseDiceExpression]
  );

  const rollSkillCheck = useCallback(
    (skillName: string, skillValue: number): string => {
      const roll = Math.floor(Math.random() * 100) + 1;
      const success = roll <= skillValue;
      return `【${skillName}检定】${roll}/${skillValue} → ${success ? "成功" : "失败"}`;
    },
    []
  );

  return { parseDiceExpression, rollDice, rollSkillCheck };
}
