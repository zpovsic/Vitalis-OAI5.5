import React, { useEffect, useState } from "react";
import { HistoryItem, UserProfile } from "../types";
import { DBService } from "../services/db";
import { Calendar, Trash2, ChevronRight, AlertTriangle, User } from "lucide-react";
import { RISK_COLORS } from "../constants";
import { translations, LanguageCode } from "../translations"; // Import translations

interface HistoryProps {
  onSelect: (item: HistoryItem) => void;
  activeProfileId: string;
  language: string; // Receive language code
}

const History: React.FC<HistoryProps> = ({ onSelect, activeProfileId, language }) => {
  const [history, setHistory] = useState<HistoryItem[]>([]);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const t = translations[language as LanguageCode] || translations.en; // Get translations

  useEffect(() => {
    DBService.getHistory(activeProfileId).then((stored) => {
      setHistory(stored);
    });
  }, [activeProfileId]);

  const clearHistory = async () => {
    if (confirm(t.confirmClear)) {
      await DBService.clearHistory(activeProfileId);
      setHistory([]);
    }
  };

  const deleteItem = async (itemId: string) => {
    await DBService.deleteHistoryItem(activeProfileId, itemId);
    setHistory((prev) => prev.filter((i) => i.id !== itemId));
    setConfirmDeleteId(null);
  };

  if (history.length === 0) {
    return (
      <div className="text-center py-20 text-slate-400">
        <Calendar size={48} className="mx-auto mb-4 opacity-20" />
        <p>{t.noHistory}</p>
        <p className="text-sm">{t.startTriage}</p>
      </div>
    );
  }

  return (
    <div className="space-y-6 animate-in fade-in">
      <div className="flex items-center justify-between">
        <h2 className="text-xl font-bold text-slate-800 flex items-center gap-2">
          <User size={20} className="text-slate-400" /> {t.healthHistory}
        </h2>
        <button
          onClick={clearHistory}
          className="text-sm text-red-500 hover:text-red-700 flex items-center gap-1"
        >
          <Trash2 size={14} /> {t.clearHistory}
        </button>
      </div>

      <div className="grid gap-4">
        {history.map((item) => (
          <div
            key={item.id}
            className="bg-white border border-slate-200 rounded-xl overflow-hidden"
          >
            {confirmDeleteId === item.id ? (
              <div className="p-4 bg-red-50 flex items-center justify-between gap-3">
                <p className="text-sm text-red-700 font-medium">{t.confirmDeleteItem}</p>
                <div className="flex gap-2 shrink-0">
                  <button
                    onClick={() => deleteItem(item.id)}
                    className="px-3 py-1.5 bg-red-600 hover:bg-red-700 text-white text-xs font-bold rounded-lg transition-colors"
                  >
                    {t.clearHistory.split(" ")[0] || "Delete"}
                  </button>
                  <button
                    onClick={() => setConfirmDeleteId(null)}
                    className="px-3 py-1.5 bg-slate-200 hover:bg-slate-300 text-slate-700 text-xs font-bold rounded-lg transition-colors"
                  >
                    {t.cancel}
                  </button>
                </div>
              </div>
            ) : (
              <div
                onClick={() => onSelect(item)}
                className="p-4 hover:shadow-md transition-all cursor-pointer group flex items-center justify-between"
              >
                <div className="flex items-start gap-4 flex-1 min-w-0">
                  <div
                    className={`w-12 h-12 rounded-lg flex items-center justify-center shrink-0 ${
                      (RISK_COLORS[item.riskLevel] || "bg-gray-100 text-gray-800").split(" ")[0]
                    }`}
                  >
                    <AlertTriangle
                      size={20}
                      className={
                        (RISK_COLORS[item.riskLevel] || "bg-gray-100 text-gray-800").split(" ")[1]
                      }
                    />
                  </div>
                  <div className="min-w-0">
                    <p className="text-xs text-slate-400 font-medium mb-1">
                      {new Date(item.date).toLocaleDateString(language)} •{" "}
                      {new Date(item.date).toLocaleTimeString(language, {
                        hour: "2-digit",
                        minute: "2-digit",
                      })}
                    </p>
                    <p className="font-semibold text-slate-800 line-clamp-1">
                      {item.userPrompt?.trim() || item.preview}
                    </p>
                    {item.userPrompt?.trim() && (
                      <p className="text-xs text-slate-500 line-clamp-1 mt-0.5">{item.preview}</p>
                    )}
                    <p className="text-sm text-slate-500 mt-1">
                      {t.riskAssess}:{" "}
                      <span
                        className={`font-medium ${
                          (RISK_COLORS[item.riskLevel] || "bg-gray-100 text-gray-800").split(" ")[1]
                        }`}
                      >
                        {t.riskLevels[item.riskLevel]}
                      </span>
                      {item.attachments && item.attachments.length > 0 && (
                        <span className="ml-2 text-xs text-slate-400">
                          • {item.attachments.map((a) => a.name).join(", ")}
                        </span>
                      )}
                    </p>
                  </div>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <button
                    onClick={(e) => {
                      e.stopPropagation();
                      setConfirmDeleteId(item.id);
                    }}
                    className="p-2 text-slate-300 hover:text-red-500 hover:bg-red-50 rounded-lg transition-colors opacity-0 group-hover:opacity-100"
                    title={t.confirmDeleteItem}
                  >
                    <Trash2 size={16} />
                  </button>
                  <ChevronRight className="text-slate-300 group-hover:text-emerald-500 transition-colors" />
                </div>
              </div>
            )}
          </div>
        ))}
      </div>
    </div>
  );
};

export default History;
