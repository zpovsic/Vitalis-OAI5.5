import React, { useEffect, useState } from "react";
import { fetchConditionDetails } from "../services/openaiService";
import { DBService } from "../services/db";
import { ConditionDetails, KnowledgeSearchItem } from "../types";
import {
  Search,
  BookOpen,
  Activity,
  AlertCircle,
  Stethoscope,
  Pill,
  ShieldCheck,
  ChevronRight,
  ArrowLeft,
  Clock,
  Trash2,
} from "lucide-react";
import { translations, LanguageCode } from "../translations";

interface KnowledgeBaseProps {
  languageCode: string;
  languageName: string;
  activeProfileId?: string;
  initialSearch?: KnowledgeSearchItem | null;
  onActiveSearchChange?: (id: string | null) => void;
}

const KnowledgeBase: React.FC<KnowledgeBaseProps> = ({
  languageCode,
  languageName,
  activeProfileId,
  initialSearch,
  onActiveSearchChange,
}) => {
  const t = translations[languageCode as LanguageCode] || translations.en;
  const [searchTerm, setSearchTerm] = useState(initialSearch?.query || "");
  const [details, setDetails] = useState<ConditionDetails | null>(initialSearch?.details || null);
  const [savedSearches, setSavedSearches] = useState<KnowledgeSearchItem[]>([]);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    void DBService.getKnowledgeSearches(activeProfileId).then((items) => {
      setSavedSearches(items);
    });
  }, [activeProfileId]);

  const handleSearch = async (term: string) => {
    const trimmed = term.trim();
    if (!trimmed) return;

    setIsLoading(true);
    setError(null);
    setDetails(null);

    try {
      const data = await fetchConditionDetails(trimmed, languageName);
      setDetails(data);
      const entry: KnowledgeSearchItem = {
        id: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
        profileId: activeProfileId,
        query: trimmed,
        language: languageName,
        details: data,
        createdAt: new Date().toISOString(),
      };
      await DBService.saveKnowledgeSearch(entry);
      setSavedSearches((prev) => [entry, ...prev]);
      onActiveSearchChange?.(entry.id);
    } catch {
      setError("Could not retrieve information. Please try again.");
    } finally {
      setIsLoading(false);
    }
  };

  const handleDeleteSavedSearch = async (id: string, e: React.MouseEvent) => {
    e.stopPropagation();
    await DBService.deleteKnowledgeSearch(id);
    setSavedSearches((prev) => prev.filter((item) => item.id !== id));
  };

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === "Enter") {
      void handleSearch(searchTerm);
    }
  };

  const clearSearch = () => {
    setDetails(null);
    setSearchTerm("");
    setError(null);
    onActiveSearchChange?.(null);
  };

  return (
    <div className="space-y-6 animate-in fade-in duration-500">
      {!details ? (
        <>
          {/* Search Hero */}
          <div className="bg-white rounded-2xl shadow-sm border border-slate-200 p-8 text-center space-y-6">
            <div className="mx-auto w-12 h-12 bg-blue-100 text-blue-600 rounded-full flex items-center justify-center mb-4">
              <BookOpen size={24} />
            </div>
            <h2 className="text-2xl font-bold text-slate-800">{t.kbTitle}</h2>
            <p className="text-slate-500 max-w-md mx-auto">{t.kbSubtitle}</p>

            <div className="relative max-w-lg mx-auto">
              <input
                type="text"
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                onKeyDown={handleKeyDown}
                placeholder={t.searchPlaceholder}
                className="w-full pl-12 pr-4 py-4 rounded-xl border border-slate-200 bg-slate-50 focus:bg-white focus:ring-2 focus:ring-blue-500 focus:border-transparent transition-all shadow-sm"
              />
              <Search
                className="absolute left-4 top-1/2 -translate-y-1/2 text-slate-400"
                size={20}
              />
              <button
                onClick={() => handleSearch(searchTerm)}
                disabled={isLoading || !searchTerm.trim()}
                className="absolute right-2 top-1/2 -translate-y-1/2 bg-blue-600 hover:bg-blue-700 text-white px-4 py-2 rounded-lg text-sm font-medium transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
              >
                {isLoading ? t.searching : t.searchButton}
              </button>
            </div>
          </div>

          {/* Common Topics */}
          <div>
            <h3 className="text-sm font-semibold text-slate-500 uppercase tracking-wider mb-4 ml-2">
              {t.commonTopics}
            </h3>
            <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
              {(t.commonConditions || []).map((condition) => (
                <button
                  key={condition}
                  onClick={() => {
                    setSearchTerm(condition);
                    void handleSearch(condition);
                  }}
                  className="p-4 bg-white border border-slate-200 rounded-xl text-left hover:border-blue-400 hover:shadow-md transition-all group flex items-center justify-between"
                >
                  <span className="font-medium text-slate-700 group-hover:text-blue-700">
                    {condition}
                  </span>
                  <ChevronRight size={16} className="text-slate-300 group-hover:text-blue-500" />
                </button>
              ))}
            </div>
          </div>

          {savedSearches.length > 0 && (
            <div>
              <h3 className="text-sm font-semibold text-slate-500 uppercase tracking-wider mb-4 ml-2 flex items-center gap-1.5">
                <Clock size={14} /> Saved Lookups
              </h3>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                {savedSearches.map((item) => (
                  <div
                    key={item.id}
                    onClick={() => {
                      setSearchTerm(item.query);
                      setDetails(item.details);
                      onActiveSearchChange?.(item.id);
                    }}
                    className="p-4 bg-white border border-slate-200 rounded-xl hover:border-blue-400 hover:shadow-md transition-all cursor-pointer group flex items-center justify-between gap-3"
                  >
                    <div className="min-w-0">
                      <p className="font-medium text-slate-800 group-hover:text-blue-700 truncate">
                        {item.details.name || item.query}
                      </p>
                      <p className="text-xs text-slate-400 mt-0.5">
                        {new Date(item.createdAt).toLocaleDateString(languageCode)} •{" "}
                        {item.language}
                      </p>
                    </div>
                    <div className="flex items-center gap-1 shrink-0">
                      <button
                        type="button"
                        onClick={(e) => void handleDeleteSavedSearch(item.id, e)}
                        className="p-1.5 text-slate-300 hover:text-red-500 hover:bg-red-50 rounded-lg transition-colors opacity-0 group-hover:opacity-100"
                        title="Delete saved lookup"
                      >
                        <Trash2 size={14} />
                      </button>
                      <ChevronRight
                        size={16}
                        className="text-slate-300 group-hover:text-blue-500"
                      />
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {error && (
            <div className="p-4 bg-red-50 text-red-600 rounded-lg text-center">{error}</div>
          )}
        </>
      ) : (
        /* Detailed View */
        <div className="space-y-6">
          <button
            onClick={clearSearch}
            className="flex items-center gap-2 text-slate-500 hover:text-blue-600 transition-colors font-medium"
          >
            <ArrowLeft size={18} /> {t.backToSearch}
          </button>

          <div className="bg-white rounded-2xl shadow-sm border border-slate-200 overflow-hidden">
            {/* Header */}
            <div className="bg-blue-50/50 border-b border-blue-100 p-8">
              <h1 className="text-3xl font-bold text-slate-900 mb-2">{details.name}</h1>
              <p className="text-lg text-slate-700 leading-relaxed">{details.overview}</p>
            </div>

            <div className="p-8 space-y-10">
              {/* Symptoms & Causes Grid */}
              <div className="grid md:grid-cols-2 gap-8">
                <section>
                  <div className="flex items-center gap-2 mb-4 text-orange-600">
                    <Activity className="w-6 h-6" />
                    <h3 className="text-xl font-bold">{t.symptoms}</h3>
                  </div>
                  <ul className="space-y-3">
                    {details.symptoms.map((symptom, i) => (
                      <li key={i} className="flex items-start gap-3 text-slate-700">
                        <span className="mt-1.5 w-1.5 h-1.5 rounded-full bg-orange-400 shrink-0" />
                        {symptom}
                      </li>
                    ))}
                  </ul>
                </section>

                <section>
                  <div className="flex items-center gap-2 mb-4 text-purple-600">
                    <AlertCircle className="w-6 h-6" />
                    <h3 className="text-xl font-bold">{t.causes}</h3>
                  </div>
                  <ul className="space-y-3">
                    {details.causes.map((cause, i) => (
                      <li key={i} className="flex items-start gap-3 text-slate-700">
                        <span className="mt-1.5 w-1.5 h-1.5 rounded-full bg-purple-400 shrink-0" />
                        {cause}
                      </li>
                    ))}
                  </ul>
                </section>
              </div>

              <hr className="border-slate-100" />

              {/* Diagnosis */}
              <section>
                <div className="flex items-center gap-2 mb-4 text-indigo-600">
                  <Stethoscope className="w-6 h-6" />
                  <h3 className="text-xl font-bold">{t.diagnosis}</h3>
                </div>
                <p className="text-slate-700 leading-relaxed bg-indigo-50/50 p-4 rounded-lg border border-indigo-100">
                  {details.diagnosis}
                </p>
              </section>

              {/* Treatment & Prevention Grid */}
              <div className="grid md:grid-cols-2 gap-8">
                <section>
                  <div className="flex items-center gap-2 mb-4 text-emerald-600">
                    <Pill className="w-6 h-6" />
                    <h3 className="text-xl font-bold">{t.treatment}</h3>
                  </div>
                  <ul className="space-y-3">
                    {details.treatment.map((item, i) => (
                      <li
                        key={i}
                        className="flex items-start gap-3 text-slate-700 p-3 bg-slate-50 rounded-lg border border-slate-100"
                      >
                        <span className="font-bold text-emerald-500">{i + 1}.</span>
                        {item}
                      </li>
                    ))}
                  </ul>
                </section>

                <section>
                  <div className="flex items-center gap-2 mb-4 text-blue-600">
                    <ShieldCheck className="w-6 h-6" />
                    <h3 className="text-xl font-bold">{t.prevention}</h3>
                  </div>
                  <ul className="space-y-3">
                    {details.prevention.map((item, i) => (
                      <li key={i} className="flex items-start gap-3 text-slate-700">
                        <CheckIcon className="w-5 h-5 text-blue-400 shrink-0" />
                        {item}
                      </li>
                    ))}
                  </ul>
                </section>
              </div>
            </div>

            {/* Footer disclaimer for KB */}
            <div className="bg-slate-50 p-4 text-center border-t border-slate-100">
              <p className="text-xs text-slate-400">{t.disclaimer}</p>
            </div>
          </div>
        </div>
      )}

      {isLoading && (
        <div className="fixed inset-0 bg-white/80 backdrop-blur-sm z-50 flex flex-col items-center justify-center">
          <div className="w-12 h-12 border-4 border-blue-100 border-t-blue-500 rounded-full animate-spin mb-4"></div>
          <p className="text-blue-600 font-medium">{t.researching}</p>
        </div>
      )}
    </div>
  );
};

// Simple check icon component for local use
const CheckIcon = ({ className }: { className?: string }) => (
  <svg
    xmlns="http://www.w3.org/2000/svg"
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth="2"
    strokeLinecap="round"
    strokeLinejoin="round"
    className={className}
  >
    <polyline points="20 6 9 17 4 12"></polyline>
  </svg>
);

export default KnowledgeBase;
