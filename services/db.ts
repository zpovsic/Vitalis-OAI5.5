import { HistoryItem } from '../types';

declare global {
  interface Window {
    electronAPI?: {
      getHistory: () => Promise<Record<string, HistoryItem[]>>;
      saveHistory: (item: HistoryItem) => Promise<{ success: boolean }>;
      clearHistory: (profileId: string) => Promise<{ success: boolean }>;
      deleteHistoryItem: (profileId: string, itemId: string) => Promise<{ success: boolean }>;
    };
  }
}

const isElectron = !!window.electronAPI;

export const DBService = {
  init: () => {},

  saveHistory: async (item: HistoryItem) => {
    try {
      if (isElectron) {
        await window.electronAPI!.saveHistory(item);
      } else {
        await fetch('/api/history', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(item),
        });
      }
    } catch (e) {
      console.error("DB Save Error", e);
    }
  },

  getHistory: async (profileId: string): Promise<HistoryItem[]> => {
    try {
      let data: Record<string, HistoryItem[]>;
      if (isElectron) {
        data = await window.electronAPI!.getHistory();
      } else {
        const res = await fetch('/api/history');
        data = await res.json();
      }
      const items: HistoryItem[] = data[profileId] || [];
      return items.sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime());
    } catch (e) {
      console.error("DB Get Error", e);
      return [];
    }
  },

  clearHistory: async (profileId: string) => {
    try {
      if (isElectron) {
        await window.electronAPI!.clearHistory(profileId);
      } else {
        await fetch(`/api/history?profileId=${profileId}`, {
          method: 'DELETE',
        });
      }
    } catch (e) {
      console.error("DB Clear Error", e);
    }
  },

  deleteHistoryItem: async (profileId: string, itemId: string) => {
    try {
      if (isElectron) {
        await window.electronAPI!.deleteHistoryItem(profileId, itemId);
      } else {
        await fetch(`/api/history?profileId=${profileId}&itemId=${itemId}`, {
          method: 'DELETE',
        });
      }
    } catch (e) {
      console.error("DB Delete Item Error", e);
    }
  },
};

