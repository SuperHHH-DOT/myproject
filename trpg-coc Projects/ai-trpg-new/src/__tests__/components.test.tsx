import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import ErrorBoundary from '@/components/ErrorBoundary';
import SessionLogPage from '@/SessionLogPage';
import CharacterModal from '@/components/room/CharacterModal';
import AccordionSection from '@/components/AccordionSection';
import EquipmentBonusesBadge from '@/components/EquipmentBonusesBadge';

// Mock lucide-react icons
vi.mock('lucide-react', () => ({
  X: () => <span data-testid="icon-x">X</span>,
  Shield: () => <span data-testid="icon-shield">Shield</span>,
  Sword: () => <span data-testid="icon-sword">Sword</span>,
  Users: () => <span data-testid="icon-users">Users</span>,
  BookOpen: () => <span data-testid="icon-book">Book</span>,
  Award: () => <span data-testid="icon-award">Award</span>,
  Star: () => <span data-testid="icon-star">Star</span>,
  Zap: () => <span data-testid="icon-zap">Zap</span>,
  Crosshair: () => <span data-testid="icon-crosshair">Crosshair</span>,
  Target: () => <span data-testid="icon-target">Target</span>,
  FolderOpen: () => <span data-testid="icon-folder">Folder</span>,
  AlertTriangle: () => <span data-testid="icon-alert">Alert</span>,
  RefreshCw: () => <span data-testid="icon-refresh">Refresh</span>,
  User: () => <span data-testid="icon-user">User</span>,
  Settings: () => <span data-testid="icon-settings">Settings</span>,
  BarChart2: () => <span data-testid="icon-chart">Chart</span>,
  Dice6: () => <span data-testid="icon-dice">Dice</span>,
  Plus: () => <span data-testid="icon-plus">Plus</span>,
  Minus: () => <span data-testid="icon-minus">Minus</span>,
  ChevronRight: () => <span data-testid="icon-chevron">Chevron</span>,
  Camera: () => <span data-testid="icon-camera">Camera</span>,
  Trash2: () => <span data-testid="icon-trash">Trash</span>,
  Edit2: () => <span data-testid="icon-edit">Edit</span>,
  Sparkles: () => <span data-testid="icon-sparkles">Sparkles</span>,
}));

// Mock toast
vi.mock('@/components/Toast', () => ({
  showToast: vi.fn(),
  ToastContainer: () => null,
}));

// Mock useNavigate
vi.mock('react-router-dom', async () => {
  const actual = await vi.importActual<typeof import('react-router-dom')>('react-router-dom');
  return {
    ...actual,
    useNavigate: () => vi.fn(),
  };
});

beforeEach(() => {
  localStorage.clear();
  vi.clearAllMocks();
});

describe('ErrorBoundary', () => {
  it('renders fallback UI on error', () => {
    const ThrowError = () => {
      throw new Error('Test crash');
    };

    const suppressError = vi.spyOn(console, 'error').mockImplementation(() => {});

    const { container } = render(
      <MemoryRouter>
        <ErrorBoundary>
          <ThrowError />
        </ErrorBoundary>
      </MemoryRouter>
    );

    expect(container.textContent).toContain('页面加载异常');
    expect(container.textContent).toContain('Test crash');

    suppressError.mockRestore();
  });
});

describe('SessionLogPage', () => {
  it('renders with empty milestone list', () => {
    render(
      <MemoryRouter>
        <SessionLogPage />
      </MemoryRouter>
    );

    expect(screen.getByText('探险里程碑')).toBeTruthy();
  });

  it('renders character count from localStorage', () => {
    const testCard = {
      id: 'test-1',
      name: 'Test Char',
      age: '30',
      sex: 'male',
      str: 50, con: 50, siz: 50, dex: 50, cha: 50,
      int: 50, pow: 50, edu: 50, luck: 50,
      owner: 'testuser',
      createdAt: new Date().toISOString(),
    };
    localStorage.setItem('all_character_cards', JSON.stringify([testCard]));

    render(
      <MemoryRouter>
        <SessionLogPage />
      </MemoryRouter>
    );

    expect(screen.getByText('1')).toBeTruthy();
  });

  it('generates milestone for each character', () => {
    const cards = [
      {
        id: 'test-1', name: 'First', age: '30', sex: 'male',
        str: 50, con: 50, siz: 50, dex: 50, cha: 50,
        int: 50, pow: 50, edu: 50, luck: 50,
        owner: 'testuser', createdAt: new Date('2026-01-01').toISOString(),
      },
      {
        id: 'test-2', name: 'Second', age: '25', sex: 'female',
        str: 40, con: 60, siz: 55, dex: 70, cha: 50,
        int: 60, pow: 55, edu: 65, luck: 45,
        owner: 'testuser', job: 'Detective',
        createdAt: new Date('2026-03-01').toISOString(),
      },
    ];
    localStorage.setItem('all_character_cards', JSON.stringify(cards));

    render(
      <MemoryRouter>
        <SessionLogPage />
      </MemoryRouter>
    );

    expect(screen.getByText('最初の调查员')).toBeTruthy();
    expect(screen.getByText('新调查员加入')).toBeTruthy();
    expect(screen.getByText(/调查员团队/)).toBeTruthy();
  });
});

describe('CharacterModal', () => {
  it('renders character basic info', () => {
    const char = {
      id: 'test-1',
      name: 'Test Char',
      owner: 'testuser',
      age: '30',
      sex: 'male',
      str: 60, con: 55, siz: 50, dex: 45, cha: 40,
      int: 70, pow: 65, edu: 60, luck: 50,
      baseSkills: [{ name: '急救', value: 60 }],
      customSkills: [],
      job: 'Doctor',
      createdAt: new Date().toISOString(),
    };

    render(
      <MemoryRouter>
        <CharacterModal character={char} onClose={vi.fn()} />
      </MemoryRouter>
    );

    expect(screen.getByText(/角色卡 - Test Char/)).toBeTruthy();
    expect(screen.getByText(/玩家：testuser/)).toBeTruthy();
    expect(screen.getByText(/力量 STR：60/)).toBeTruthy();
    expect(screen.getByText(/急救：60/)).toBeTruthy();
  });
});

describe('AccordionSection', () => {
  it('shows content when open', () => {
    const section = {
      id: 'test',
      title: 'Test Section',
      icon: <span>Icon</span>,
      content: ['Line 1', 'Line 2'],
    };

    render(
      <MemoryRouter>
        <AccordionSection section={section} isOpen={true} onToggle={vi.fn()} />
      </MemoryRouter>
    );

    expect(screen.getByText('Test Section')).toBeTruthy();
    expect(screen.getByText('Line 1')).toBeTruthy();
    expect(screen.getByText('Line 2')).toBeTruthy();
  });
});

describe('EquipmentBonusesBadge', () => {
  it('returns null when no bonuses', () => {
    const { container } = render(
      <EquipmentBonusesBadge hpBonus={0} armor={0} damageDice="" strBonus={0} dexBonus={0} />
    );
    expect(container.innerHTML).toBe('');
  });

  it('renders badges when bonuses present', () => {
    render(
      <EquipmentBonusesBadge hpBonus={5} armor={2} damageDice="1d6" strBonus={1} dexBonus={0} />
    );
    expect(screen.getByText(/HP\+5/)).toBeTruthy();
    expect(screen.getByText(/护甲\+2/)).toBeTruthy();
    expect(screen.getByText(/1d6/)).toBeTruthy();
  });
});
