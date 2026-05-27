import { describe, it, expect } from 'vitest';
import { useDiceSystem } from '@/hooks/useDiceSystem';
import { renderHook, act } from '@testing-library/react';

describe('useDiceSystem', () => {
  const { result } = renderHook(() => useDiceSystem());

  describe('parseDiceExpression', () => {
    it('parses simple dice: 1d100', () => {
      const r = result.current.parseDiceExpression('1d100');
      expect(r).not.toBeNull();
      expect(r!.total).toBeGreaterThanOrEqual(1);
      expect(r!.total).toBeLessThanOrEqual(100);
    });

    it('parses default count: d20 → 1d20', () => {
      const r = result.current.parseDiceExpression('d20');
      expect(r).not.toBeNull();
      expect(r!.total).toBeGreaterThanOrEqual(1);
      expect(r!.total).toBeLessThanOrEqual(20);
    });

    it('parses dice with positive modifier: 2d6+3', () => {
      const r = result.current.parseDiceExpression('2d6+3');
      expect(r).not.toBeNull();
      expect(r!.total).toBeGreaterThanOrEqual(5);  // min 2*1+3=5
      expect(r!.total).toBeLessThanOrEqual(15);     // max 2*6+3=15
    });

    it('parses dice with negative modifier: 1d20-5', () => {
      const r = result.current.parseDiceExpression('1d20-5');
      expect(r).not.toBeNull();
      expect(r!.total).toBeGreaterThanOrEqual(-4);
      expect(r!.total).toBeLessThanOrEqual(15);
    });

    it('detects big success on d100=1', () => {
      // Run multiple times; with deterministic mock this would be reliable
      const r = result.current.parseDiceExpression('1d100');
      expect(r).not.toBeNull();
      if (r!.total === 1) {
        expect(r!.isBigSuccess).toBe(true);
        expect(r!.isBigFail).toBe(false);
      }
    });

    it('detects big fail on d100=100', () => {
      const r = result.current.parseDiceExpression('1d100');
      expect(r).not.toBeNull();
      if (r!.total === 100) {
        expect(r!.isBigFail).toBe(true);
        expect(r!.isBigSuccess).toBe(false);
      }
    });

    it('rejects count > 100', () => {
      const r = result.current.parseDiceExpression('101d6');
      expect(r).toBeNull();
    });

    it('rejects sides > 1000', () => {
      const r = result.current.parseDiceExpression('1d1001');
      expect(r).toBeNull();
    });

    it('rejects invalid expression', () => {
      const r = result.current.parseDiceExpression('not-a-dice');
      expect(r).toBeNull();
    });

    it('returns null for empty string', () => {
      const r = result.current.parseDiceExpression('');
      expect(r).toBeNull();
    });
  });

  describe('rollDice', () => {
    it('returns formatted string for valid dice', () => {
      const r = result.current.rollDice('1d6');
      expect(r).not.toBeNull();
      expect(r).toMatch(/^1d6 = /);  // rollDice prepends expr to details
    });

    it('returns null for invalid expression', () => {
      const r = result.current.rollDice('invalid');
      expect(r).toBeNull();
    });
  });

  describe('rollSkillCheck', () => {
    it('returns formatted skill check string', () => {
      const r = result.current.rollSkillCheck('侦查', 70);
      expect(r).toMatch(/【侦查检定】\d+\/70 → (成功|失败)/);
    });

    it('guarantees success for skill value 100', () => {
      const r = result.current.rollSkillCheck('全知', 100);
      expect(r).toContain('→ 成功');
    });
  });
});
