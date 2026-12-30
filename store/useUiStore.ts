import { create } from 'zustand';

export type DateRangeOption = '15m' | '1h' | '24h' | '7d' | '30d' | 'custom';
export type Environment = 'production' | 'staging';
export type SystemStatus = 'operational' | 'degraded' | 'outage';

interface UiState {
  sidebarCollapsed: boolean;
  setSidebarCollapsed: (collapsed: boolean) => void;
  toggleSidebar: () => void;

  dateRange: DateRangeOption;
  setDateRange: (range: DateRangeOption) => void;

  selectedVersions: string[];
  setSelectedVersions: (versions: string[]) => void;

  environment: Environment;
  setEnvironment: (env: Environment) => void;

  autoRefreshInterval: number; // in seconds, 0 = off
  setAutoRefreshInterval: (seconds: number) => void;

  isCommandPaletteOpen: boolean;
  setCommandPaletteOpen: (open: boolean) => void;

  isReadOnlyMode: boolean;
  setReadOnlyMode: (readOnly: boolean) => void;

  systemStatus: SystemStatus;
  setSystemStatus: (status: SystemStatus) => void;
}

export const useUiStore = create<UiState>((set) => ({
  sidebarCollapsed: false,
  setSidebarCollapsed: (collapsed) => set({ sidebarCollapsed: collapsed }),
  toggleSidebar: () => set((state) => ({ sidebarCollapsed: !state.sidebarCollapsed })),

  dateRange: '24h',
  setDateRange: (range) => set({ dateRange: range }),

  selectedVersions: ['All Versions'],
  setSelectedVersions: (versions) => set({ selectedVersions: versions }),

  environment: 'production',
  setEnvironment: (env) => set({ environment: env }),

  autoRefreshInterval: 60,
  setAutoRefreshInterval: (seconds) => set({ autoRefreshInterval: seconds }),

  isCommandPaletteOpen: false,
  setCommandPaletteOpen: (open) => set({ isCommandPaletteOpen: open }),

  isReadOnlyMode: false,
  setReadOnlyMode: (readOnly) => set({ isReadOnlyMode: readOnly }),

  systemStatus: 'operational',
  setSystemStatus: (status) => set({ systemStatus: status }),
}));
