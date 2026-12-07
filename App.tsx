import React, { useState, useRef, useEffect } from "react";
import { analyzeHealthData } from "./services/openaiService";
import { DBService } from "./services/db";
import {
  ActiveTab,
  AnalysisResponse,
  MediaFile,
  HistoryItem,
  KnowledgeSearchItem,
  UserProfile,
} from "./types";
import AnalysisResult from "./components/AnalysisResult";
import VoiceInput from "./components/VoiceInput";
import KnowledgeBase from "./components/KnowledgeBase";
import History from "./components/History";
import {
  HeartPulse,
  Upload,
  Image as ImageIcon,
  X,
  Send,
  Loader2,
  FileText,
  Stethoscope,
  BookOpen,
  History as HistoryIcon,
  Glasses,
  Users,
  UserPlus,
  ChevronDown,
  Edit2, // Import Edit icon
  Save, // Import Save icon
  Globe, // Import Globe icon
  Dna, // Import Dna icon
  Activity, // Import Activity icon
} from "lucide-react";
import { translations, LanguageCode } from "./translations";

const LANGUAGES = [
  { code: "en", name: "English", flag: "🇺🇸" },
  { code: "zh", name: "Chinese (Simplified)", flag: "🇨🇳" },
  { code: "es", name: "Spanish", flag: "🇪🇸" },
  { code: "de", name: "German", flag: "🇩🇪" },
  { code: "it", name: "Italian", flag: "🇮🇹" },
  { code: "sl", name: "Slovene", flag: "🇸🇮" },
];

const DEFAULT_PROFILES: UserProfile[] = [
  {
    id: "p1",
    name: "Me",
    role: "Self",
    color: "bg-emerald-100 text-emerald-800",
  },
  {
    id: "p2",
    name: "Mom",
    role: "Parent",
    color: "bg-rose-100 text-rose-800",
  },
  {
    id: "p3",
    name: "Dad",
    role: "Parent",
    color: "bg-blue-100 text-blue-800",
  },
  {
    id: "p4",
    name: "Child",
    role: "Child",
    color: "bg-orange-100 text-orange-800",
  },
  {
    id: "p5",
    name: "My Partner",
    role: "Partner",
    color: "bg-purple-100 text-purple-800",
  },
];

const PROFILE_COLORS = [
  "bg-emerald-100 text-emerald-800",
  "bg-rose-100 text-rose-800",
  "bg-blue-100 text-blue-800",
  "bg-orange-100 text-orange-800",
  "bg-purple-100 text-purple-800",
  "bg-teal-100 text-teal-800",
  "bg-amber-100 text-amber-800",
  "bg-indigo-100 text-indigo-800",
];

const isLikelyPasswordProtectedPdf = (base64Data: string): boolean => {
  const sample = base64Data.slice(0, 250000);
  return sample.includes("L0VuY3J5cHQ");
};

// Profile Editor Modal Component
const ProfileEditor: React.FC<{
  profile: UserProfile;
  onSave: (p: UserProfile) => void;
  onCancel: () => void;
  isFirstUse?: boolean;
  t: any;
}> = ({ profile, onSave, onCancel, isFirstUse, t }) => {
  const [formData, setFormData] = useState(profile);

  // Sync form data if profile prop changes
  useEffect(() => {
    setFormData(profile);
  }, [profile]);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    onSave(formData);
  };

  return (
    <div className="fixed inset-0 z-[60] flex items-center justify-center p-4 bg-black/50 backdrop-blur-sm animate-in fade-in">
      <div className="bg-white rounded-2xl shadow-xl max-w-md w-full overflow-hidden max-h-[90vh] overflow-y-auto">
        <div className="p-6 border-b border-slate-100">
          <h3 className="text-xl font-bold text-slate-800">
            {isFirstUse ? t.welcomeProfile : t.editProfile}
          </h3>
          {isFirstUse && <p className="text-sm text-slate-500 mt-1">{t.enterDetails}</p>}
        </div>
        <form onSubmit={handleSubmit} className="p-6 space-y-4">
          <div>
            <label className="block text-sm font-medium text-slate-700 mb-1">{t.nameLabel}</label>
            <input
              type="text"
              required
              title="Name"
              placeholder="Your Name"
              value={formData.name}
              onChange={(e) => setFormData({ ...formData, name: e.target.value })}
              className="w-full px-3 py-2 border border-slate-300 rounded-lg focus:ring-2 focus:ring-emerald-500 focus:border-transparent outline-none"
            />
          </div>

          <div className="grid grid-cols-2 gap-4">
            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1">
                {t.birthYearLabel}
              </label>
              <input
                type="number"
                placeholder="YYYY"
                min="1900"
                max={new Date().getFullYear()}
                value={formData.birthYear || ""}
                onChange={(e) =>
                  setFormData({
                    ...formData,
                    birthYear: parseInt(e.target.value) || undefined,
                  })
                }
                className="w-full px-3 py-2 border border-slate-300 rounded-lg focus:ring-2 focus:ring-emerald-500 focus:border-transparent outline-none"
              />
            </div>
            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1">{t.sexLabel}</label>
              <select
                title="Gender"
                value={formData.gender || ""}
                onChange={(e) =>
                  setFormData({
                    ...formData,
                    gender: e.target.value as "Male" | "Female" | undefined,
                  })
                }
                className="w-full px-3 py-2 border border-slate-300 rounded-lg focus:ring-2 focus:ring-emerald-500 focus:border-transparent outline-none"
              >
                <option value="">Select</option>
                <option value="Male">{t.male}</option>
                <option value="Female">{t.female}</option>
              </select>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-4">
            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1">
                {t.heightLabel} (cm)
              </label>
              <input
                type="number"
                placeholder="cm"
                min="0"
                max="300"
                value={formData.height || ""}
                onChange={(e) =>
                  setFormData({
                    ...formData,
                    height: parseInt(e.target.value) || undefined,
                  })
                }
                className="w-full px-3 py-2 border border-slate-300 rounded-lg focus:ring-2 focus:ring-emerald-500 focus:border-transparent outline-none"
              />
            </div>
            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1">
                {t.weightLabel} (kg)
              </label>
              <input
                type="number"
                placeholder="kg"
                min="0"
                max="500"
                value={formData.weight || ""}
                onChange={(e) =>
                  setFormData({
                    ...formData,
                    weight: parseInt(e.target.value) || undefined,
                  })
                }
                className="w-full px-3 py-2 border border-slate-300 rounded-lg focus:ring-2 focus:ring-emerald-500 focus:border-transparent outline-none"
              />
            </div>
          </div>

          <div className="flex gap-3 pt-4">
            {!isFirstUse && (
              <button
                type="button"
                onClick={onCancel}
                className="flex-1 py-2.5 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-xl font-semibold transition-colors"
              >
                {t.cancel}
              </button>
            )}
            <button
              type="submit"
              className="flex-1 py-2.5 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl font-semibold shadow-lg shadow-emerald-200 transition-colors flex items-center justify-center gap-2"
            >
              <Save size={18} /> {isFirstUse ? t.startApp : t.saveProfile}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};

const App: React.FC = () => {
  const [activeTab, setActiveTab] = useState<ActiveTab>("triage");
  const [isElderMode, setIsElderMode] = useState(false);
  const [isBootstrapped, setIsBootstrapped] = useState(false);

  // Use state for profiles to allow editing & adding people
  const [profiles, setProfiles] = useState<UserProfile[]>(DEFAULT_PROFILES);
  // Manage modal visibility and First Use state
  const [showProfileMenu, setShowProfileMenu] = useState(false);
  const [showProfileEditor, setShowProfileEditor] = useState(false);
  const [editingProfile, setEditingProfile] = useState<UserProfile | null>(null);
  const [isFirstUse, setIsFirstUse] = useState(false);

  const [activeProfile, setActiveProfile] = useState<UserProfile>(profiles[0]);
  const [initialKnowledgeSearch, setInitialKnowledgeSearch] = useState<KnowledgeSearchItem | null>(
    null,
  );

  // Language State
  const [language, setLanguage] = useState(LANGUAGES[0]);
  const [showLanguageMenu, setShowLanguageMenu] = useState(false);

  const t = translations[language.code as LanguageCode]; // Get current translations

  // Triage State
  const [inputText, setInputText] = useState("");
  const [files, setFiles] = useState<MediaFile[]>([]);
  const [audioData, setAudioData] = useState<string | undefined>(undefined);
  const [isLoading, setIsLoading] = useState(false);
  const [result, setResult] = useState<AnalysisResponse | null>(null);
  const [activePrompt, setActivePrompt] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  // Load profiles, settings, and last session state from SQLite DB
  useEffect(() => {
    let isMounted = true;

    const loadFromDb = async () => {
      const boot = await DBService.bootstrap();
      if (!isMounted) return;

      if (boot) {
        let loadedProfiles = boot.profiles.length > 0 ? boot.profiles : DEFAULT_PROFILES;
        let hasVisited = boot.settings.hasVisited;

        if (!hasVisited) {
          const savedLocalProfiles = localStorage.getItem("vitalis_profiles");
          const localVisited = localStorage.getItem("vitalis_has_visited") === "true";
          if (savedLocalProfiles) {
            try {
              const parsed = JSON.parse(savedLocalProfiles) as UserProfile[];
              if (Array.isArray(parsed) && parsed.length > 0) {
                const synced = await DBService.syncProfiles(parsed);
                if (synced && synced.length > 0) {
                  loadedProfiles = synced;
                }
                hasVisited = true;
                await DBService.saveSettings({ hasVisited: true });
              }
            } catch {
              // Ignore malformed localStorage cache
            }
          } else if (localVisited) {
            hasVisited = true;
            await DBService.saveSettings({ hasVisited: true });
          }
        }

        if (!isMounted) return;
        setProfiles(loadedProfiles);

        const preferredProfile =
          loadedProfiles.find((p) => p.id === boot.settings.activeProfileId) || loadedProfiles[0];
        if (preferredProfile) {
          setActiveProfile(preferredProfile);
        }

        const savedLang = LANGUAGES.find((l) => l.code === boot.settings.languageCode);
        if (savedLang) {
          setLanguage(savedLang);
        }

        setIsElderMode(boot.settings.isElderMode);
        setActiveTab(boot.settings.activeTab || "triage");
        setInputText(boot.settings.draftInputText || "");

        if (boot.lastAnalysis) {
          setResult(boot.lastAnalysis.data);
          setActivePrompt(boot.lastAnalysis.userPrompt || null);
        }

        if (boot.lastKnowledgeSearch) {
          setInitialKnowledgeSearch(boot.lastKnowledgeSearch);
        }

        if (!hasVisited) {
          setIsFirstUse(true);
          setEditingProfile(preferredProfile || loadedProfiles[0]);
          setShowProfileEditor(true);
        }

        setIsBootstrapped(true);
        return;
      }

      // Fallback to localStorage if DB API is unreachable
      const savedProfiles = localStorage.getItem("vitalis_profiles");
      if (savedProfiles) {
        setProfiles(JSON.parse(savedProfiles));
      }

      const hasVisited = localStorage.getItem("vitalis_has_visited");
      if (!hasVisited) {
        setIsFirstUse(true);
        setEditingProfile(profiles[0]);
        setShowProfileEditor(true);
      }
      setIsBootstrapped(true);
    };

    void loadFromDb();

    return () => {
      isMounted = false;
    };
  }, []);

  // Persist draft symptoms text to SQLite so unfinished input survives restarts
  useEffect(() => {
    if (!isBootstrapped) return;
    const timer = window.setTimeout(() => {
      void DBService.saveSettings({ draftInputText: inputText });
    }, 400);
    return () => window.clearTimeout(timer);
  }, [inputText, isBootstrapped]);

  // Sync active profile whenever profiles list updates
  useEffect(() => {
    const current = profiles.find((p) => p.id === activeProfile.id);
    if (current) {
      setActiveProfile(current);
    } else if (profiles.length > 0) {
      setActiveProfile(profiles[0]);
    }
  }, [profiles]);

  const handleTabChange = (tab: ActiveTab) => {
    setActiveTab(tab);
    void DBService.saveSettings({ activeTab: tab });
  };

  const handleOpenAddPerson = () => {
    const nextColor = PROFILE_COLORS[profiles.length % PROFILE_COLORS.length];
    const newPerson: UserProfile = {
      id: `p_${Date.now()}`,
      name: "",
      role: "Other",
      color: nextColor,
    };
    setEditingProfile(newPerson);
    setShowProfileMenu(false);
    setShowProfileEditor(true);
  };

  const handleSaveProfile = (updatedProfile: UserProfile) => {
    const trimmedName = updatedProfile.name.trim();
    const cleanedProfile: UserProfile = {
      ...updatedProfile,
      name: trimmedName || updatedProfile.name,
    };

    const exists = profiles.some((p) => p.id === cleanedProfile.id);
    const newProfiles = exists
      ? profiles.map((p) => (p.id === cleanedProfile.id ? cleanedProfile : p))
      : [...profiles, cleanedProfile];

    setProfiles(newProfiles);
    setActiveProfile(cleanedProfile);
    localStorage.setItem("vitalis_profiles", JSON.stringify(newProfiles));
    void DBService.saveProfile(cleanedProfile);

    if (isFirstUse) {
      localStorage.setItem("vitalis_has_visited", "true");
      void DBService.saveSettings({ hasVisited: true, activeProfileId: cleanedProfile.id });
      setIsFirstUse(false);
    } else {
      void DBService.saveSettings({ activeProfileId: cleanedProfile.id });
    }

    setEditingProfile(null);
    setShowProfileEditor(false);
  };

  const fileInputRef = useRef<HTMLInputElement>(null);

  const handleFileUpload = (event: React.ChangeEvent<HTMLInputElement>) => {
    const fileList = event.target.files;
    if (!fileList) return;

    Array.from(fileList).forEach((file: File) => {
      const reader = new FileReader();
      reader.onloadend = () => {
        const result = reader.result as string;
        if (!result) return;

        // Extract base64 and ensure it's clean
        const commaIndex = result.indexOf(",");
        if (commaIndex === -1) return;
        const base64Data = result.substring(commaIndex + 1);

        // Detect real MIME type or fallback to extension
        let mimeType = file.type;
        const fileName = file.name.toLowerCase();

        // Validate if it's actually a PDF by checking the start of the base64 string
        // %PDF- in base64 starts with JVBERi0
        const isPdfByContent = base64Data.startsWith("JVBERi0");
        const isPdfByExt = fileName.endsWith(".pdf");

        if (isPdfByContent) {
          mimeType = "application/pdf";
        } else if (isPdfByExt) {
          // It's labeled as PDF but lacking the magic bytes.
          // If it's small, it's likely not a valid PDF.
          if (base64Data.length < 500) {
            console.warn(`File ${file.name} looks like a non-PDF file. Treating as text/plain.`);
            mimeType = "text/plain";
          } else {
            mimeType = "application/pdf";
          }
        } else if (fileName.match(/\.(jpg|jpeg|png|webp|gif)$/)) {
          mimeType = file.type?.startsWith("image/") ? file.type : "image/jpeg";
        } else if (!mimeType) {
          mimeType = "application/octet-stream";
        }

        if (mimeType === "application/pdf" && isLikelyPasswordProtectedPdf(base64Data)) {
          setError(
            `File "${file.name}" is password-protected. Remove the PDF password or upload a screenshot/image instead.`,
          );
          return;
        }

        console.log(
          `File added: ${file.name}, type: ${mimeType}, size: ${base64Data.length} chars`,
        );

        setFiles((prev) => [
          ...prev,
          {
            mimeType,
            data: base64Data,
            name: file.name,
            previewUrl: mimeType.startsWith("image/") ? result : undefined,
          },
        ]);
      };
      reader.readAsDataURL(file);
    });
    // Reset input so same file can be selected again if needed
    if (fileInputRef.current) fileInputRef.current.value = "";
  };

  const removeFile = (index: number) => {
    setFiles((prev) => prev.filter((_, i) => i !== index));
  };

  const handleAnalysis = async () => {
    if (files.length === 0 && !audioData && inputText.length <= 3) {
      setError(
        "Please provide more detailed symptoms (at least 4 characters), or add an image/voice note.",
      );
      return;
    }

    setIsLoading(true);
    setError(null);
    setResult(null);

    try {
      const trimmedPrompt = inputText.trim();
      const attachmentsMeta = files.map((file) => ({
        name: file.name,
        mimeType: file.mimeType,
        size: file.data.length,
      }));
      const history = await DBService.getHistory(activeProfile.id);
      const data = await analyzeHealthData(
        inputText,
        files,
        audioData,
        language.name,
        history,
        activeProfile,
      );
      const newItemId = Date.now().toString();
      setResult(data);
      setActivePrompt(trimmedPrompt || null);
      setInputText("");
      await DBService.saveHistory({
        id: newItemId,
        profileId: activeProfile.id,
        date: new Date().toISOString(),
        preview: data.summary.substring(0, 60) + "...",
        riskLevel: data.riskLevel,
        userPrompt: trimmedPrompt || undefined,
        language: language.name,
        hadAudio: Boolean(audioData),
        attachments: attachmentsMeta.length > 0 ? attachmentsMeta : undefined,
        data: data,
      });
      void DBService.saveSettings({
        activeTab: "triage",
        lastAnalysisId: newItemId,
        draftInputText: "",
      });
    } catch (err: any) {
      console.error(err);
      setError(err.message || "Something went wrong during analysis. Please try again.");
    } finally {
      setIsLoading(false);
    }
  };

  const handleFollowUpClick = (question: string) => {
    setResult(null);
    setActivePrompt(null);
    setInputText(question);
    void DBService.saveSettings({ lastAnalysisId: null, draftInputText: question });
    // Optional: Auto-submit
    // handleAnalysis();
    // Usually better to let user review/add detail before sending.
  };

  const resetAll = () => {
    setResult(null);
    setActivePrompt(null);
    setInputText("");
    setFiles([]);
    setAudioData(undefined);
    setError(null);
    void DBService.saveSettings({ lastAnalysisId: null, draftInputText: "" });
  };

  const loadFromHistory = (item: HistoryItem) => {
    setResult(item.data);
    setActivePrompt(item.userPrompt || null);
    setActiveTab("triage");
    void DBService.saveSettings({ activeTab: "triage", lastAnalysisId: item.id });
  };

  return (
    <div
      className={`min-h-screen flex flex-col bg-slate-50 text-slate-900 font-sans transition-all ${
        isElderMode ? "text-lg" : ""
      }`}
    >
      {/* Header */}
      <header className="sticky top-0 z-50 bg-white/80 backdrop-blur-md border-b border-slate-200 shadow-sm">
        <div className="max-w-5xl mx-auto px-4">
          <div className="h-16 flex items-center justify-between">
            <div
              className="flex items-center gap-2 cursor-pointer"
              onClick={() => {
                handleTabChange("triage");
                resetAll();
              }}
            >
              <div className="bg-emerald-600 p-1.5 rounded-lg text-white">
                <Dna size={isElderMode ? 28 : 24} />
              </div>
              <h1
                className={`font-bold tracking-tight text-slate-800 hidden sm:block ${
                  isElderMode ? "text-2xl" : "text-xl"
                }`}
              >
                Vitalis<span className="text-emerald-600">.ai</span>
              </h1>
            </div>

            {/* Navigation Tabs */}
            <div className="flex bg-slate-100 p-1 rounded-lg overflow-x-auto no-scrollbar mx-2">
              <button
                onClick={() => handleTabChange("triage")}
                className={`flex items-center gap-2 px-3 sm:px-4 py-1.5 rounded-md font-medium transition-all whitespace-nowrap ${
                  activeTab === "triage"
                    ? "bg-white text-emerald-700 shadow-sm"
                    : "text-slate-500 hover:text-slate-700"
                } ${isElderMode ? "text-base" : "text-sm"}`}
              >
                <Activity size={16} />
                <span className="hidden sm:inline">{t.scan}</span>
              </button>
              <button
                onClick={() => handleTabChange("history")}
                className={`flex items-center gap-2 px-3 sm:px-4 py-1.5 rounded-md font-medium transition-all whitespace-nowrap ${
                  activeTab === "history"
                    ? "bg-white text-orange-700 shadow-sm"
                    : "text-slate-500 hover:text-slate-700"
                } ${isElderMode ? "text-base" : "text-sm"}`}
              >
                <HistoryIcon size={16} />
                <span className="hidden sm:inline">{t.history}</span>
              </button>
              <button
                onClick={() => handleTabChange("knowledge")}
                className={`flex items-center gap-2 px-3 sm:px-4 py-1.5 rounded-md font-medium transition-all whitespace-nowrap ${
                  activeTab === "knowledge"
                    ? "bg-white text-blue-700 shadow-sm"
                    : "text-slate-500 hover:text-slate-700"
                } ${isElderMode ? "text-base" : "text-sm"}`}
              >
                <BookOpen size={16} />
                <span className="hidden sm:inline">{t.knowledge}</span>
              </button>
            </div>

            <div className="flex items-center gap-2">
              {/* Language Switcher */}
              <div className="relative">
                <button
                  onClick={() => setShowLanguageMenu(!showLanguageMenu)}
                  className={`flex items-center gap-2 px-3 py-1.5 rounded-lg transition-colors border border-transparent hover:border-slate-200 hover:bg-slate-50 ${
                    isElderMode ? "text-base" : "text-sm"
                  } text-slate-600`}
                >
                  <Globe size={16} />
                  <span className="font-medium hidden sm:inline">{language.name}</span>
                  <span className="sm:hidden">{language.flag}</span>
                  <ChevronDown size={14} />
                </button>

                {showLanguageMenu && (
                  <div className="absolute right-0 top-full mt-2 w-48 bg-white rounded-xl shadow-lg border border-slate-200 overflow-hidden z-50 animate-in fade-in slide-in-from-top-2">
                    <div className="p-2">
                      <p className="text-xs font-semibold text-slate-400 px-2 py-1 uppercase tracking-wider">
                        Select Language
                      </p>
                      {LANGUAGES.map((lang) => (
                        <button
                          key={lang.code}
                          className={`w-full px-3 py-2 rounded-lg text-sm font-medium transition-colors flex items-center justify-between ${
                            language.code === lang.code
                              ? "bg-emerald-50 text-emerald-700"
                              : "text-slate-600 hover:bg-slate-50"
                          }`}
                          onClick={() => {
                            setLanguage(lang);
                            setShowLanguageMenu(false);
                            void DBService.saveSettings({ languageCode: lang.code });
                          }}
                        >
                          <span className="flex items-center gap-2">
                            <span>{lang.flag}</span> {lang.name}
                          </span>
                        </button>
                      ))}
                    </div>
                  </div>
                )}
              </div>

              {/* Profile Switcher */}
              <div className="relative">
                <button
                  onClick={() => setShowProfileMenu(!showProfileMenu)}
                  className={`flex items-center gap-2 px-3 py-1.5 rounded-lg transition-colors border border-transparent hover:border-slate-200 ${
                    activeProfile.color
                  } ${isElderMode ? "text-base" : "text-sm"}`}
                >
                  <Users size={16} />
                  <span className="font-semibold">{activeProfile.name}</span>
                  <ChevronDown size={14} />
                </button>

                {showProfileMenu && (
                  <div className="absolute right-0 top-full mt-2 w-48 bg-white rounded-xl shadow-lg border border-slate-200 overflow-hidden z-50 animate-in fade-in slide-in-from-top-2">
                    <div className="p-2">
                      <p className="text-xs font-semibold text-slate-400 px-2 py-1 uppercase tracking-wider">
                        {t.selectProfile}
                      </p>
                      {profiles.map((p) => (
                        <div
                          key={p.id}
                          className={`w-full group px-3 py-2 rounded-lg text-sm font-medium transition-colors flex items-center justify-between cursor-pointer ${
                            activeProfile.id === p.id
                              ? "bg-slate-100 text-slate-900"
                              : "text-slate-600 hover:bg-slate-50"
                          }`}
                          onClick={() => {
                            if (p.id !== activeProfile.id) {
                              setActiveProfile(p);
                              setResult(null);
                              setActivePrompt(null);
                              void DBService.saveSettings({
                                activeProfileId: p.id,
                                lastAnalysisId: null,
                              });
                            }
                            setShowProfileMenu(false);
                          }}
                        >
                          <span className="flex-1 truncate">{p.name}</span>
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              setEditingProfile(p);
                              setShowProfileEditor(true);
                              setShowProfileMenu(false);
                            }}
                            className="p-1 text-slate-400 hover:text-emerald-600 hover:bg-emerald-50 rounded opacity-0 group-hover:opacity-100 transition-all"
                            title="Edit Profile"
                          >
                            <Edit2 size={12} />
                          </button>
                        </div>
                      ))}
                      <div className="border-t border-slate-100 mt-1 pt-1">
                        <button
                          type="button"
                          onClick={handleOpenAddPerson}
                          className="w-full px-3 py-2 rounded-lg text-sm font-medium text-emerald-700 hover:bg-emerald-50 transition-colors flex items-center gap-2"
                        >
                          <UserPlus size={14} /> Add Person
                        </button>
                      </div>
                    </div>
                  </div>
                )}
              </div>

              {/* Elder Mode Toggle */}
              <button
                type="button"
                aria-label="Toggle Elder Mode"
                onClick={() => {
                  const next = !isElderMode;
                  setIsElderMode(next);
                  void DBService.saveSettings({ isElderMode: next });
                }}
                className={`hidden sm:flex flex-col items-center justify-center p-2 rounded-lg transition-colors ${
                  isElderMode
                    ? "bg-purple-100 text-purple-700"
                    : "text-slate-400 hover:bg-slate-100"
                }`}
                title="Toggle Elder Mode (Larger Text)"
              >
                <Glasses size={20} />
              </button>
            </div>
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main className="flex-1 w-full max-w-4xl mx-auto px-4 py-8">
        {/* Profile Editor Modal */}
        {showProfileEditor && (
          <ProfileEditor
            profile={editingProfile || activeProfile}
            onSave={handleSaveProfile}
            onCancel={() => {
              setEditingProfile(null);
              setShowProfileEditor(false);
            }}
            isFirstUse={isFirstUse}
            t={t}
          />
        )}

        {activeTab === "knowledge" && (
          <KnowledgeBase
            languageCode={language.code}
            languageName={language.name}
            activeProfileId={activeProfile.id}
            initialSearch={initialKnowledgeSearch}
            onActiveSearchChange={(id) => {
              if (!id) setInitialKnowledgeSearch(null);
              void DBService.saveSettings({ lastKnowledgeSearchId: id });
            }}
          />
        )}

        {activeTab === "history" && (
          <History
            onSelect={loadFromHistory}
            activeProfileId={activeProfile.id}
            language={language.code as LanguageCode}
          />
        )}

        {activeTab === "triage" && (
          <>
            {/* Triage Mode */}

            {/* Intro / Empty State */}
            {!result && !isLoading && (
              <div className="text-center mb-10 space-y-3">
                <div className="flex flex-col items-center gap-2 mb-4">
                  <div
                    className={`inline-flex items-center gap-2 px-4 py-1.5 rounded-full text-sm font-bold cursor-pointer hover:ring-2 ring-emerald-200 transition-all relative group ${activeProfile.color}`}
                    onClick={() => {
                      setEditingProfile(activeProfile);
                      setShowProfileEditor(true);
                    }}
                  >
                    <Users size={16} /> {t.analyzingFor}: {activeProfile.name}
                    <div className="absolute -right-2 -top-2 bg-white text-slate-400 p-1 rounded-full shadow-sm border border-slate-200 opacity-0 group-hover:opacity-100 transition-opacity">
                      <Edit2 size={12} />
                    </div>
                  </div>
                </div>
                <h2
                  className={`font-extrabold text-slate-800 ${
                    isElderMode ? "text-4xl" : "text-3xl md:text-4xl"
                  }`}
                >
                  {t.aiAssistantTitle}
                </h2>
                <p
                  className={`text-slate-500 max-w-lg mx-auto ${
                    isElderMode ? "text-xl" : "text-lg"
                  }`}
                >
                  {t.aiAssistantSubtitle}
                </p>
              </div>
            )}

            {/* Input Section - Only show if no result is displayed */}
            {!result && !isLoading && (
              <div className="bg-white rounded-2xl shadow-sm border border-slate-200 overflow-hidden transition-all">
                <div className={`space-y-6 ${isElderMode ? "p-8" : "p-6"}`}>
                  {/* Text Input */}
                  <div>
                    <label
                      className={`block font-medium text-slate-700 mb-2 ${
                        isElderMode ? "text-lg" : "text-sm"
                      }`}
                    >
                      {t.symptomsPlaceholder}
                    </label>
                    <textarea
                      value={inputText}
                      onChange={(e) => setInputText(e.target.value)}
                      placeholder={t.symptomsExample}
                      className={`w-full p-4 rounded-xl border border-slate-200 bg-slate-50 focus:bg-white focus:ring-2 focus:ring-emerald-500 focus:border-transparent resize-none transition-all placeholder:text-slate-400 ${
                        isElderMode ? "h-40 text-lg" : "h-32"
                      }`}
                    />
                  </div>

                  {/* Media Inputs Bar */}
                  <div className="flex flex-wrap items-center gap-4">
                    {/* File Upload */}
                    <input
                      type="file"
                      multiple
                      ref={fileInputRef}
                      onChange={handleFileUpload}
                      accept="image/*,application/pdf"
                      className="hidden"
                      title="Upload Reports/Images"
                    />
                    <button
                      onClick={() => fileInputRef.current?.click()}
                      className={`flex items-center gap-2 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-full transition-colors font-medium ${
                        isElderMode ? "px-6 py-3 text-lg" : "px-4 py-2 text-sm"
                      }`}
                    >
                      <Upload size={isElderMode ? 24 : 18} />
                      {t.uploadButton}
                    </button>

                    {/* Voice Input */}
                    <VoiceInput
                      onAudioRecorded={setAudioData}
                      onClear={() => setAudioData(undefined)}
                      language={language.code as LanguageCode}
                    />
                  </div>

                  {/* Attachments Preview */}
                  {files.length > 0 && (
                    <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-4 pt-2">
                      {files.map((file, index) => (
                        <div
                          key={index}
                          className="relative group rounded-lg overflow-hidden border border-slate-200 bg-slate-50 aspect-square flex flex-col items-center justify-center"
                        >
                          {file.mimeType.startsWith("image") ? (
                            <img
                              src={file.previewUrl}
                              alt="preview"
                              className="w-full h-full object-cover"
                            />
                          ) : (
                            <div className="text-slate-400 flex flex-col items-center p-2 text-center">
                              <FileText size={32} />
                              <span className="text-xs mt-2 break-all line-clamp-2">
                                {file.name}
                              </span>
                            </div>
                          )}
                          <button
                            type="button"
                            aria-label="Remove file"
                            title="Remove file"
                            onClick={() => removeFile(index)}
                            className="absolute top-1 right-1 bg-black/50 hover:bg-red-500 text-white p-1 rounded-full opacity-0 group-hover:opacity-100 transition-opacity"
                          >
                            <X size={14} />
                          </button>
                        </div>
                      ))}
                    </div>
                  )}

                  {/* Error Message */}
                  {error && (
                    <div className="p-4 bg-red-50 text-red-600 rounded-lg text-sm flex items-center gap-2">
                      <X size={16} /> {error}
                    </div>
                  )}

                  {/* Submit Button */}
                  <button
                    onClick={handleAnalysis}
                    disabled={files.length === 0 && !audioData && inputText.length <= 3}
                    className={`w-full bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 disabled:cursor-not-allowed text-white rounded-xl font-bold shadow-lg shadow-emerald-200 transition-all flex items-center justify-center gap-2 ${
                      isElderMode ? "py-6 text-2xl" : "py-4 text-lg"
                    }`}
                  >
                    {t.analyzeButton} <Send size={isElderMode ? 28 : 20} />
                  </button>
                </div>
              </div>
            )}

            {/* Loading State */}
            {isLoading && (
              <div className="flex flex-col items-center justify-center py-20 space-y-6 animate-in fade-in">
                <div className="relative">
                  <div className="w-16 h-16 border-4 border-emerald-100 border-t-emerald-500 rounded-full animate-spin"></div>
                  <div className="absolute inset-0 flex items-center justify-center">
                    <Dna className="text-emerald-600 animate-pulse" size={24} />
                  </div>
                </div>
                <div className="text-center space-y-2">
                  <h3
                    className={`font-semibold text-slate-800 ${
                      isElderMode ? "text-2xl" : "text-xl"
                    }`}
                  >
                    {t.analyzingTitle}
                  </h3>
                  <p className={`text-slate-500 ${isElderMode ? "text-lg" : ""}`}>
                    {t.analyzingSubtitle}
                  </p>
                </div>
              </div>
            )}

            {/* Results Section */}
            {result && (
              <div className="space-y-6">
                <button
                  onClick={resetAll}
                  className={`text-slate-500 hover:text-emerald-600 flex items-center gap-1 mb-4 ${
                    isElderMode ? "text-lg" : "text-sm"
                  }`}
                >
                  ← {t.startNewAnalysis}
                </button>
                {activePrompt && (
                  <div className="bg-white border border-slate-200 rounded-xl p-4 shadow-sm">
                    <p className="text-xs font-semibold uppercase tracking-wider text-slate-400 mb-1">
                      {activeProfile.name}
                    </p>
                    <p className="text-slate-700 whitespace-pre-wrap">{activePrompt}</p>
                  </div>
                )}
                <AnalysisResult
                  data={result}
                  isElderMode={isElderMode}
                  onFollowUpClick={handleFollowUpClick}
                  language={language.code as LanguageCode}
                />
              </div>
            )}
          </>
        )}
      </main>

      {/* Footer */}
      <footer className="bg-sky-50 border-t border-sky-100 py-4 mt-auto">
        <div className="max-w-4xl mx-auto px-4 flex flex-col sm:flex-row items-center justify-center gap-x-6 gap-y-2 text-sm text-slate-500">
          <span className="font-semibold text-slate-700">Vitalis Health AI</span>
          <span>Version {__APP_VERSION__}</span>
          <a
            href="mailto:support@vitalis.ai"
            className="text-emerald-600 hover:text-emerald-700 font-medium hover:underline"
          >
            Report bugs or suggestions: support@vitalis.ai
          </a>
        </div>
      </footer>
    </div>
  );
};

export default App;
