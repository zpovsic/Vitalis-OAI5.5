import {
  AppSettings,
  BootstrapData,
  ChatMessage,
  HistoryItem,
  KnowledgeSearchItem,
  UserProfile,
} from "../types";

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

  bootstrap: async (): Promise<BootstrapData | null> => {
    try {
      const res = await fetch("/api/bootstrap");
      if (!res.ok) return null;
      return (await res.json()) as BootstrapData;
    } catch (e) {
      console.error("DB Bootstrap Error", e);
      return null;
    }
  },

  getProfiles: async (): Promise<UserProfile[]> => {
    try {
      const res = await fetch("/api/profiles");
      if (!res.ok) return [];
      return (await res.json()) as UserProfile[];
    } catch (e) {
      console.error("DB Get Profiles Error", e);
      return [];
    }
  },

  saveProfile: async (profile: UserProfile): Promise<void> => {
    try {
      await fetch("/api/profiles", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(profile),
      });
    } catch (e) {
      console.error("DB Save Profile Error", e);
    }
  },

  syncProfiles: async (profiles: UserProfile[]): Promise<UserProfile[] | null> => {
    try {
      const res = await fetch("/api/profiles", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(profiles),
      });
      if (!res.ok) return null;
      return (await res.json()) as UserProfile[];
    } catch (e) {
      console.error("DB Sync Profiles Error", e);
      return null;
    }
  },

  saveSettings: async (settings: Partial<AppSettings>): Promise<void> => {
    try {
      await fetch("/api/settings", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(settings),
      });
    } catch (e) {
      console.error("DB Save Settings Error", e);
    }
  },

  saveHistory: async (item: HistoryItem) => {
    try {
      if (isElectron) {
        await window.electronAPI!.saveHistory(item);
      } else {
        await fetch("/api/history", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(item),
        });
      }
    } catch (e) {
      console.error("DB Save Error", e);
    }
  },

  getHistory: async (profileId: string): Promise<HistoryItem[]> => {
    try {
      if (isElectron) {
        const data = await window.electronAPI!.getHistory();
        const items: HistoryItem[] = data[profileId] || [];
        return items.sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime());
      }
      const res = await fetch(`/api/history?profileId=${encodeURIComponent(profileId)}`);
      if (!res.ok) return [];
      const items = (await res.json()) as HistoryItem[];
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
        await fetch(`/api/history?profileId=${encodeURIComponent(profileId)}`, {
          method: "DELETE",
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
        await fetch(
          `/api/history?profileId=${encodeURIComponent(profileId)}&itemId=${encodeURIComponent(itemId)}`,
          {
            method: "DELETE",
          },
        );
      }
    } catch (e) {
      console.error("DB Delete Item Error", e);
    }
  },

  getChatMessages: async (profileId: string): Promise<ChatMessage[]> => {
    try {
      const res = await fetch(`/api/chat?profileId=${encodeURIComponent(profileId)}`);
      if (!res.ok) return [];
      return (await res.json()) as ChatMessage[];
    } catch (e) {
      console.error("DB Get Chat Error", e);
      return [];
    }
  },

  getKnowledgeSearches: async (profileId?: string): Promise<KnowledgeSearchItem[]> => {
    try {
      const query = profileId ? `?profileId=${encodeURIComponent(profileId)}` : "";
      const res = await fetch(`/api/knowledge${query}`);
      if (!res.ok) return [];
      return (await res.json()) as KnowledgeSearchItem[];
    } catch (e) {
      console.error("DB Get Knowledge Searches Error", e);
      return [];
    }
  },

  saveKnowledgeSearch: async (entry: KnowledgeSearchItem): Promise<void> => {
    try {
      await fetch("/api/knowledge", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(entry),
      });
    } catch (e) {
      console.error("DB Save Knowledge Search Error", e);
    }
  },

  deleteKnowledgeSearch: async (id: string): Promise<void> => {
    try {
      await fetch(`/api/knowledge?id=${encodeURIComponent(id)}`, {
        method: "DELETE",
      });
    } catch (e) {
      console.error("DB Delete Knowledge Search Error", e);
    }
  },
};
