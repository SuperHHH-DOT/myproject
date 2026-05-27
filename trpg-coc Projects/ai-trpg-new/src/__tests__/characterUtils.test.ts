import { describe, it, expect, beforeEach } from 'vitest';
import {
  saveCharacterCard,
  getAllCharacterCards,
  getCharacterCardByOwner,
  deleteCharacterCard,
  type CharacterCard,
} from '@/characterUtils';

const mockCard: CharacterCard = {
  id: 'test-001',
  name: 'Test Investigator',
  age: '25',
  sex: 'male',
  str: 60,
  con: 55,
  siz: 50,
  dex: 45,
  cha: 40,
  int: 70,
  pow: 65,
  edu: 60,
  luck: 50,
  owner: 'testuser',
  createdAt: new Date('2026-01-01').toISOString(),
  job: 'Doctor',
  baseSkills: [{ name: '急救', value: 60 }],
  customSkills: [{ name: '特殊技能', value: 30 }],
  equipmentList: [],
};

beforeEach(() => {
  localStorage.clear();
});

describe('characterUtils CRUD', () => {
  it('saves a new character card', () => {
    saveCharacterCard(mockCard);
    const all = getAllCharacterCards();
    expect(all).toHaveLength(1);
    expect(all[0].id).toBe('test-001');
    expect(all[0].name).toBe('Test Investigator');
  });

  it('updates an existing character card', () => {
    saveCharacterCard(mockCard);
    const updated = { ...mockCard, name: 'Updated Name' };
    saveCharacterCard(updated);
    const all = getAllCharacterCards();
    expect(all).toHaveLength(1);
    expect(all[0].name).toBe('Updated Name');
  });

  it('deletes a character card', () => {
    saveCharacterCard(mockCard);
    deleteCharacterCard('test-001');
    const all = getAllCharacterCards();
    expect(all).toHaveLength(0);
  });

  it('returns empty array when no cards exist', () => {
    const all = getAllCharacterCards();
    expect(all).toEqual([]);
  });

  it('returns null when no cards for a user', () => {
    const result = getCharacterCardByOwner('nonexistent');
    expect(result).toBeNull();
  });

  it('returns latest card for a user by default', () => {
    const older = { ...mockCard, id: 'old-001', createdAt: new Date('2025-01-01').toISOString() };
    const newer = { ...mockCard, id: 'new-001', createdAt: new Date('2026-06-01').toISOString() };
    saveCharacterCard(older);
    saveCharacterCard(newer);
    const result = getCharacterCardByOwner('testuser');
    expect(result).not.toBeNull();
    if (result && !Array.isArray(result)) {
      expect(result.id).toBe('new-001');
    }
  });

  it('returns all cards when returnAll is true', () => {
    const card2 = { ...mockCard, id: 'test-002', name: 'Second' };
    saveCharacterCard(mockCard);
    saveCharacterCard(card2);
    const result = getCharacterCardByOwner('testuser', true);
    expect(Array.isArray(result)).toBe(true);
    if (Array.isArray(result)) {
      expect(result).toHaveLength(2);
    }
  });

  it('fills missing luck with default 50', () => {
    const card = { ...mockCard, luck: undefined as unknown as number };
    saveCharacterCard(card);
    const result = getCharacterCardByOwner('testuser');
    expect(result).not.toBeNull();
    if (result && !Array.isArray(result)) {
      expect(result.luck).toBe(50);
    }
  });
});
