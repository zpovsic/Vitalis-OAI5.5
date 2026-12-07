import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import type { IncomingMessage, ServerResponse } from "node:http";
import { DatabaseSync, type SQLOutputValue } from "node:sqlite";
import type {
  ActiveTab,
  AnalysisResponse,
  AppSettings,
  AttachmentMeta,
  BootstrapData,
  ChatMessage,
  ConditionDetails,
  HistoryItem,
  KnowledgeSearchItem,
  RiskLevel,
  UserProfile,
} from "../types";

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

const DEFAULT_SETTINGS: AppSettings = {
  activeProfileId: "p1",
  languageCode: "en",
  isElderMode: false,
  hasVisited: false,
  activeTab: "triage",
  lastAnalysisId: null,
  lastKnowledgeSearchId: null,
  draftInputText: "",
};

const VALID_TABS: readonly ActiveTab[] = ["triage", "history", "knowledge"];

const resolveDatabasePath = (): string => {
  if (process.env.VITALIS_DB_PATH?.trim()) {
    return path.resolve(process.env.VITALIS_DB_PATH.trim());
  }

  if (process.platform === "win32") {
    const baseDir = process.env.LOCALAPPDATA || path.join(os.homedir(), "AppData", "Local");
    return path.join(baseDir, "Vitalis", "vitalis.db");
  }

  if (process.platform === "darwin") {
    return path.join(os.homedir(), "Library", "Application Support", "Vitalis", "vitalis.db");
  }

  const baseDir = process.env.XDG_DATA_HOME || path.join(os.homedir(), ".local", "share");
  return path.join(baseDir, "vitalis", "vitalis.db");
};

const migrateProjectLocalDbIfNeeded = (rootDir: string, targetDbPath: string): void => {
  if (fs.existsSync(targetDbPath)) return;

  const localDbPath = path.resolve(rootDir, "vitalis.db");
  if (!fs.existsSync(localDbPath) || path.resolve(localDbPath) === path.resolve(targetDbPath)) {
    return;
  }

  try {
    // Flush any WAL frames into the main SQLite file before copying
    const legacyDb = new DatabaseSync(localDbPath);
    try {
      legacyDb.exec("PRAGMA wal_checkpoint(TRUNCATE);");
    } finally {
      legacyDb.close();
    }
  } catch {
    // Proceed with direct copy if checkpoint isn't applicable
  }

  fs.mkdirSync(path.dirname(targetDbPath), { recursive: true });
  fs.copyFileSync(localDbPath, targetDbPath);
};

const safeJsonParse = <T>(raw: string | null | undefined, fallback: T): T => {
  if (!raw) return fallback;
  try {
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
};

export class VitalisDatabase {
  private readonly db: DatabaseSync;
  readonly dbPath: string;

  constructor(rootDir: string) {
    this.dbPath = resolveDatabasePath();
    fs.mkdirSync(path.dirname(this.dbPath), { recursive: true });
    migrateProjectLocalDbIfNeeded(rootDir, this.dbPath);

    this.db = new DatabaseSync(this.dbPath);
    this.db.exec("PRAGMA journal_mode = WAL;");
    this.db.exec("PRAGMA foreign_keys = ON;");
    this.initSchema();
    this.seedDefaults();
    this.migrateLegacyHistoryJson(path.resolve(rootDir, "history_db.json"));
  }

  private initSchema(): void {
    this.db.exec(`
      CREATE TABLE IF NOT EXISTS profiles (
        id TEXT PRIMARY KEY,
        name TEXT NOT NULL,
        role TEXT NOT NULL,
        color TEXT NOT NULL,
        birth_year INTEGER,
        weight REAL,
        height REAL,
        gender TEXT,
        sort_order INTEGER NOT NULL DEFAULT 0,
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL
      );

      CREATE TABLE IF NOT EXISTS settings (
        key TEXT PRIMARY KEY,
        value TEXT NOT NULL,
        updated_at TEXT NOT NULL
      );

      CREATE TABLE IF NOT EXISTS analyses (
        id TEXT PRIMARY KEY,
        profile_id TEXT NOT NULL,
        date TEXT NOT NULL,
        preview TEXT NOT NULL,
        risk_level TEXT NOT NULL,
        user_prompt TEXT,
        language TEXT,
        had_audio INTEGER NOT NULL DEFAULT 0,
        attachments_json TEXT,
        response_json TEXT NOT NULL,
        created_at TEXT NOT NULL
      );

      CREATE INDEX IF NOT EXISTS idx_analyses_profile_date
        ON analyses (profile_id, date DESC);

      CREATE TABLE IF NOT EXISTS chat_messages (
        id TEXT PRIMARY KEY,
        profile_id TEXT NOT NULL,
        analysis_id TEXT,
        role TEXT NOT NULL CHECK (role IN ('user', 'assistant')),
        content TEXT NOT NULL,
        attachments_json TEXT,
        created_at TEXT NOT NULL
      );

      CREATE INDEX IF NOT EXISTS idx_chat_messages_profile_created
        ON chat_messages (profile_id, created_at ASC);

      CREATE INDEX IF NOT EXISTS idx_chat_messages_analysis
        ON chat_messages (analysis_id);

      CREATE TABLE IF NOT EXISTS knowledge_searches (
        id TEXT PRIMARY KEY,
        profile_id TEXT,
        query TEXT NOT NULL,
        language TEXT NOT NULL,
        details_json TEXT NOT NULL,
        created_at TEXT NOT NULL
      );

      CREATE INDEX IF NOT EXISTS idx_knowledge_searches_created
        ON knowledge_searches (created_at DESC);

      PRAGMA user_version = 1;
    `);
  }

  private seedDefaults(): void {
    const row = this.db.prepare("SELECT COUNT(*) AS count FROM profiles").get();
    const count = Number(row?.count ?? 0);
    if (count === 0) {
      const now = new Date().toISOString();
      const stmt = this.db.prepare(`
        INSERT OR IGNORE INTO profiles
          (id, name, role, color, birth_year, weight, height, gender, sort_order, created_at, updated_at)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      `);
      DEFAULT_PROFILES.forEach((p, idx) => {
        stmt.run(
          p.id,
          p.name,
          p.role,
          p.color,
          p.birthYear ?? null,
          p.weight ?? null,
          p.height ?? null,
          p.gender ?? null,
          idx,
          now,
          now,
        );
      });
    }
  }

  private migrateLegacyHistoryJson(legacyPath: string): void {
    if (!fs.existsSync(legacyPath)) return;

    let legacyData: Record<string, HistoryItem[]>;
    try {
      const raw = fs.readFileSync(legacyPath, "utf-8");
      const parsed = JSON.parse(raw);
      if (!parsed || typeof parsed !== "object") return;
      legacyData = parsed as Record<string, HistoryItem[]>;
    } catch {
      return;
    }

    const insertAnalysis = this.db.prepare(`
      INSERT OR IGNORE INTO analyses
        (id, profile_id, date, preview, risk_level, user_prompt, language, had_audio, attachments_json, response_json, created_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);

    const insertChat = this.db.prepare(`
      INSERT OR IGNORE INTO chat_messages
        (id, profile_id, analysis_id, role, content, attachments_json, created_at)
      VALUES (?, ?, ?, ?, ?, ?, ?)
    `);

    this.db.exec("BEGIN");
    try {
      for (const [bucketProfileId, items] of Object.entries(legacyData)) {
        if (!Array.isArray(items)) continue;
        for (const item of items) {
          if (!item || !item.id || !item.data) continue;
          const profileId = item.profileId || bucketProfileId || "p1";
          const date = item.date || new Date().toISOString();
          const preview = item.preview || item.data.summary?.slice(0, 60) || "Health analysis";
          const riskLevel = item.riskLevel || item.data.riskLevel || "Low";

          insertAnalysis.run(
            String(item.id),
            profileId,
            date,
            preview,
            String(riskLevel),
            item.userPrompt ?? null,
            item.language ?? null,
            item.hadAudio ? 1 : 0,
            item.attachments ? JSON.stringify(item.attachments) : null,
            JSON.stringify(item.data),
            date,
          );

          if (item.userPrompt) {
            insertChat.run(
              `${item.id}:user`,
              profileId,
              String(item.id),
              "user",
              item.userPrompt,
              item.attachments ? JSON.stringify(item.attachments) : null,
              date,
            );
          }

          const assistantContent = item.data.summary || preview;
          insertChat.run(
            `${item.id}:assistant`,
            profileId,
            String(item.id),
            "assistant",
            assistantContent,
            null,
            date,
          );
        }
      }
      this.db.exec("COMMIT");
    } catch (err) {
      this.db.exec("ROLLBACK");
      throw err;
    }
  }

  getProfiles(): UserProfile[] {
    const rows = this.db
      .prepare(
        `SELECT id, name, role, color, birth_year, weight, height, gender
         FROM profiles
         ORDER BY sort_order ASC, created_at ASC`,
      )
      .all();

    return rows.map((row) => ({
      id: String(row.id),
      name: String(row.name),
      role: String(row.role) as UserProfile["role"],
      color: String(row.color),
      birthYear: row.birth_year !== null ? Number(row.birth_year) : undefined,
      weight: row.weight !== null ? Number(row.weight) : undefined,
      height: row.height !== null ? Number(row.height) : undefined,
      gender: row.gender !== null ? (String(row.gender) as "Male" | "Female") : undefined,
    }));
  }

  upsertProfile(profile: UserProfile): UserProfile {
    const now = new Date().toISOString();
    const existing = this.db
      .prepare("SELECT sort_order, created_at FROM profiles WHERE id = ?")
      .get(profile.id);

    const sortOrder =
      existing !== undefined
        ? Number(existing.sort_order)
        : Number(
            this.db.prepare("SELECT COALESCE(MAX(sort_order), -1) + 1 AS next FROM profiles").get()
              ?.next ?? 0,
          );
    const createdAt = existing !== undefined ? String(existing.created_at) : now;

    this.db
      .prepare(
        `INSERT INTO profiles
          (id, name, role, color, birth_year, weight, height, gender, sort_order, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
         ON CONFLICT(id) DO UPDATE SET
          name = excluded.name,
          role = excluded.role,
          color = excluded.color,
          birth_year = excluded.birth_year,
          weight = excluded.weight,
          height = excluded.height,
          gender = excluded.gender,
          updated_at = excluded.updated_at`,
      )
      .run(
        profile.id,
        profile.name,
        profile.role,
        profile.color,
        profile.birthYear ?? null,
        profile.weight ?? null,
        profile.height ?? null,
        profile.gender ?? null,
        sortOrder,
        createdAt,
        now,
      );

    return profile;
  }

  upsertProfiles(profiles: UserProfile[]): UserProfile[] {
    this.db.exec("BEGIN");
    try {
      for (const profile of profiles) {
        this.upsertProfile(profile);
      }
      this.db.exec("COMMIT");
    } catch (err) {
      this.db.exec("ROLLBACK");
      throw err;
    }
    return this.getProfiles();
  }

  getSettings(): AppSettings {
    const rows = this.db.prepare("SELECT key, value FROM settings").all();
    const map = new Map<string, string>();
    for (const row of rows) {
      map.set(String(row.key), String(row.value));
    }

    const rawTab = map.get("activeTab") as ActiveTab | undefined;
    const activeTab = rawTab && VALID_TABS.includes(rawTab) ? rawTab : DEFAULT_SETTINGS.activeTab;

    const rawLastAnalysisId = map.get("lastAnalysisId");
    const rawLastKbId = map.get("lastKnowledgeSearchId");

    return {
      activeProfileId: map.get("activeProfileId") ?? DEFAULT_SETTINGS.activeProfileId,
      languageCode: map.get("languageCode") ?? DEFAULT_SETTINGS.languageCode,
      isElderMode: map.get("isElderMode") === "true",
      hasVisited: map.get("hasVisited") === "true",
      activeTab,
      lastAnalysisId: rawLastAnalysisId && rawLastAnalysisId.length > 0 ? rawLastAnalysisId : null,
      lastKnowledgeSearchId: rawLastKbId && rawLastKbId.length > 0 ? rawLastKbId : null,
      draftInputText: map.get("draftInputText") ?? DEFAULT_SETTINGS.draftInputText,
    };
  }

  updateSettings(partial: Partial<AppSettings>): AppSettings {
    const now = new Date().toISOString();
    const stmt = this.db.prepare(`
      INSERT INTO settings (key, value, updated_at)
      VALUES (?, ?, ?)
      ON CONFLICT(key) DO UPDATE SET
        value = excluded.value,
        updated_at = excluded.updated_at
    `);

    this.db.exec("BEGIN");
    try {
      if (partial.activeProfileId !== undefined) {
        stmt.run("activeProfileId", String(partial.activeProfileId), now);
      }
      if (partial.languageCode !== undefined) {
        stmt.run("languageCode", String(partial.languageCode), now);
      }
      if (partial.isElderMode !== undefined) {
        stmt.run("isElderMode", String(Boolean(partial.isElderMode)), now);
      }
      if (partial.hasVisited !== undefined) {
        stmt.run("hasVisited", String(Boolean(partial.hasVisited)), now);
      }
      if (partial.activeTab !== undefined && VALID_TABS.includes(partial.activeTab)) {
        stmt.run("activeTab", partial.activeTab, now);
      }
      if (partial.lastAnalysisId !== undefined) {
        stmt.run("lastAnalysisId", partial.lastAnalysisId ?? "", now);
      }
      if (partial.lastKnowledgeSearchId !== undefined) {
        stmt.run("lastKnowledgeSearchId", partial.lastKnowledgeSearchId ?? "", now);
      }
      if (partial.draftInputText !== undefined) {
        stmt.run("draftInputText", partial.draftInputText, now);
      }
      this.db.exec("COMMIT");
    } catch (err) {
      this.db.exec("ROLLBACK");
      throw err;
    }

    return this.getSettings();
  }

  getAnalysisById(id: string): HistoryItem | null {
    const row = this.db
      .prepare(
        `SELECT id, profile_id, date, preview, risk_level, user_prompt, language, had_audio, attachments_json, response_json
         FROM analyses
         WHERE id = ?`,
      )
      .get(id);

    return row ? this.mapAnalysisRow(row) : null;
  }

  getKnowledgeSearchById(id: string): KnowledgeSearchItem | null {
    const row = this.db
      .prepare(
        `SELECT id, profile_id, query, language, details_json, created_at
         FROM knowledge_searches
         WHERE id = ?`,
      )
      .get(id);

    if (!row) return null;
    return {
      id: typeof row.id === "string" ? row.id : String(row.id ?? ""),
      profileId: typeof row.profile_id === "string" ? row.profile_id : undefined,
      query: typeof row.query === "string" ? row.query : String(row.query ?? ""),
      language: typeof row.language === "string" ? row.language : String(row.language ?? ""),
      details: safeJsonParse<ConditionDetails>(
        typeof row.details_json === "string" ? row.details_json : "{}",
        {
          name: typeof row.query === "string" ? row.query : "",
          overview: "",
          symptoms: [],
          causes: [],
          diagnosis: "",
          treatment: [],
          prevention: [],
        },
      ),
      createdAt: typeof row.created_at === "string" ? row.created_at : String(row.created_at ?? ""),
    };
  }

  getBootstrap(): BootstrapData {
    const profiles = this.getProfiles();
    const settings = this.getSettings();
    const lastAnalysis = settings.lastAnalysisId
      ? this.getAnalysisById(settings.lastAnalysisId)
      : null;
    const lastKnowledgeSearch = settings.lastKnowledgeSearchId
      ? this.getKnowledgeSearchById(settings.lastKnowledgeSearchId)
      : null;

    return {
      profiles,
      settings,
      lastAnalysis:
        lastAnalysis && lastAnalysis.profileId === settings.activeProfileId ? lastAnalysis : null,
      lastKnowledgeSearch,
    };
  }

  private mapAnalysisRow(row: Record<string, SQLOutputValue>): HistoryItem {
    const responseText = typeof row.response_json === "string" ? row.response_json : "{}";
    const data = safeJsonParse<AnalysisResponse>(responseText, {
      riskLevel: "Low" as RiskLevel,
      urgency: "Routine",
      summary: "",
      possibleConditions: [],
      recommendations: [],
      doctorSummary: "",
      disclaimer: "",
      medications: [],
      interactions: [],
      riskScores: [],
      glossary: [],
    });

    const attachmentsText =
      typeof row.attachments_json === "string" ? row.attachments_json : undefined;
    const attachments = attachmentsText
      ? safeJsonParse<AttachmentMeta[]>(attachmentsText, [])
      : undefined;

    return {
      id: typeof row.id === "string" ? row.id : String(row.id ?? ""),
      profileId: typeof row.profile_id === "string" ? row.profile_id : String(row.profile_id ?? ""),
      date: typeof row.date === "string" ? row.date : String(row.date ?? ""),
      preview: typeof row.preview === "string" ? row.preview : String(row.preview ?? ""),
      riskLevel: (typeof row.risk_level === "string" ? row.risk_level : "Low") as RiskLevel,
      userPrompt: typeof row.user_prompt === "string" ? row.user_prompt : undefined,
      language: typeof row.language === "string" ? row.language : undefined,
      hadAudio: Number(row.had_audio ?? 0) === 1,
      attachments: attachments && attachments.length > 0 ? attachments : undefined,
      data,
    };
  }

  getAllHistoryByProfile(): Record<string, HistoryItem[]> {
    const rows = this.db
      .prepare(
        `SELECT id, profile_id, date, preview, risk_level, user_prompt, language, had_audio, attachments_json, response_json
         FROM analyses
         ORDER BY date DESC`,
      )
      .all();

    const grouped: Record<string, HistoryItem[]> = {};
    for (const row of rows) {
      const item = this.mapAnalysisRow(row);
      if (!grouped[item.profileId]) {
        grouped[item.profileId] = [];
      }
      grouped[item.profileId].push(item);
    }
    return grouped;
  }

  getHistoryForProfile(profileId: string): HistoryItem[] {
    const rows = this.db
      .prepare(
        `SELECT id, profile_id, date, preview, risk_level, user_prompt, language, had_audio, attachments_json, response_json
         FROM analyses
         WHERE profile_id = ?
         ORDER BY date DESC`,
      )
      .all(profileId);

    return rows.map((row) => this.mapAnalysisRow(row));
  }

  saveAnalysis(item: HistoryItem): void {
    const now = item.date || new Date().toISOString();
    const attachmentsJson =
      item.attachments && item.attachments.length > 0 ? JSON.stringify(item.attachments) : null;

    this.db.exec("BEGIN");
    try {
      this.db
        .prepare(
          `INSERT INTO analyses
            (id, profile_id, date, preview, risk_level, user_prompt, language, had_audio, attachments_json, response_json, created_at)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
           ON CONFLICT(id) DO UPDATE SET
            preview = excluded.preview,
            risk_level = excluded.risk_level,
            user_prompt = excluded.user_prompt,
            language = excluded.language,
            had_audio = excluded.had_audio,
            attachments_json = excluded.attachments_json,
            response_json = excluded.response_json`,
        )
        .run(
          item.id,
          item.profileId,
          now,
          item.preview,
          item.riskLevel,
          item.userPrompt ?? null,
          item.language ?? null,
          item.hadAudio ? 1 : 0,
          attachmentsJson,
          JSON.stringify(item.data),
          now,
        );

      const userParts: string[] = [];
      if (item.userPrompt?.trim()) {
        userParts.push(item.userPrompt.trim());
      }
      if (item.attachments && item.attachments.length > 0) {
        userParts.push(`[Files: ${item.attachments.map((f) => f.name).join(", ")}]`);
      }
      if (item.hadAudio) {
        userParts.push("[Voice Note]");
      }
      const userContent = userParts.join(" ") || "Health consultation";

      const insertChat = this.db.prepare(`
        INSERT OR REPLACE INTO chat_messages
          (id, profile_id, analysis_id, role, content, attachments_json, created_at)
        VALUES (?, ?, ?, ?, ?, ?, ?)
      `);

      insertChat.run(
        `${item.id}:user`,
        item.profileId,
        item.id,
        "user",
        userContent,
        attachmentsJson,
        now,
      );

      insertChat.run(
        `${item.id}:assistant`,
        item.profileId,
        item.id,
        "assistant",
        item.data.summary || item.preview,
        null,
        now,
      );

      this.db.exec("COMMIT");
    } catch (err) {
      this.db.exec("ROLLBACK");
      throw err;
    }
  }

  deleteAnalysis(profileId: string, itemId: string): void {
    this.db.exec("BEGIN");
    try {
      this.db
        .prepare("DELETE FROM chat_messages WHERE profile_id = ? AND analysis_id = ?")
        .run(profileId, itemId);
      this.db
        .prepare("DELETE FROM analyses WHERE profile_id = ? AND id = ?")
        .run(profileId, itemId);
      this.db
        .prepare("DELETE FROM settings WHERE key = 'lastAnalysisId' AND value = ?")
        .run(itemId);
      this.db.exec("COMMIT");
    } catch (err) {
      this.db.exec("ROLLBACK");
      throw err;
    }
  }

  clearHistory(profileId: string): void {
    this.db.exec("BEGIN");
    try {
      this.db.prepare("DELETE FROM chat_messages WHERE profile_id = ?").run(profileId);
      this.db.prepare("DELETE FROM analyses WHERE profile_id = ?").run(profileId);
      this.db
        .prepare(
          `DELETE FROM settings
           WHERE key = 'lastAnalysisId'
             AND value NOT IN (SELECT id FROM analyses)`,
        )
        .run();
      this.db.exec("COMMIT");
    } catch (err) {
      this.db.exec("ROLLBACK");
      throw err;
    }
  }

  getChatMessages(profileId: string): ChatMessage[] {
    const rows = this.db
      .prepare(
        `SELECT id, profile_id, analysis_id, role, content, attachments_json, created_at
         FROM chat_messages
         WHERE profile_id = ?
         ORDER BY created_at ASC`,
      )
      .all(profileId);

    return rows.map((row) => ({
      id: String(row.id),
      profileId: String(row.profile_id),
      analysisId: row.analysis_id !== null ? String(row.analysis_id) : undefined,
      role: String(row.role) as "user" | "assistant",
      content: String(row.content),
      attachments: row.attachments_json
        ? safeJsonParse<AttachmentMeta[]>(String(row.attachments_json), [])
        : undefined,
      createdAt: String(row.created_at),
    }));
  }

  getKnowledgeSearches(profileId?: string): KnowledgeSearchItem[] {
    const rows = profileId
      ? this.db
          .prepare(
            `SELECT id, profile_id, query, language, details_json, created_at
             FROM knowledge_searches
             WHERE profile_id = ? OR profile_id IS NULL
             ORDER BY created_at DESC
             LIMIT 50`,
          )
          .all(profileId)
      : this.db
          .prepare(
            `SELECT id, profile_id, query, language, details_json, created_at
             FROM knowledge_searches
             ORDER BY created_at DESC
             LIMIT 50`,
          )
          .all();

    return rows.map((row) => ({
      id: String(row.id),
      profileId: row.profile_id !== null ? String(row.profile_id) : undefined,
      query: String(row.query),
      language: String(row.language),
      details: safeJsonParse<ConditionDetails>(String(row.details_json ?? "{}"), {
        name: String(row.query),
        overview: "",
        symptoms: [],
        causes: [],
        diagnosis: "",
        treatment: [],
        prevention: [],
      }),
      createdAt: String(row.created_at),
    }));
  }

  saveKnowledgeSearch(entry: KnowledgeSearchItem): KnowledgeSearchItem {
    const createdAt = entry.createdAt || new Date().toISOString();
    this.db
      .prepare(
        `INSERT INTO knowledge_searches
          (id, profile_id, query, language, details_json, created_at)
         VALUES (?, ?, ?, ?, ?, ?)
         ON CONFLICT(id) DO UPDATE SET
          query = excluded.query,
          language = excluded.language,
          details_json = excluded.details_json`,
      )
      .run(
        entry.id,
        entry.profileId ?? null,
        entry.query,
        entry.language,
        JSON.stringify(entry.details),
        createdAt,
      );

    return { ...entry, createdAt };
  }

  deleteKnowledgeSearch(id: string): void {
    this.db.prepare("DELETE FROM knowledge_searches WHERE id = ?").run(id);
    this.db
      .prepare("DELETE FROM settings WHERE key = 'lastKnowledgeSearchId' AND value = ?")
      .run(id);
  }
}

const dbCache = new Map<string, VitalisDatabase>();

export const getVitalisDatabase = (rootDir: string): VitalisDatabase => {
  const key = path.resolve(rootDir);
  let instance = dbCache.get(key);
  if (!instance) {
    instance = new VitalisDatabase(key);
    dbCache.set(key, instance);
  }
  return instance;
};

const readJsonBody = <T>(req: IncomingMessage): Promise<T> =>
  new Promise((resolve, reject) => {
    let body = "";
    req.on("data", (chunk: Buffer | string) => {
      body += chunk.toString();
    });
    req.on("end", () => {
      try {
        resolve(JSON.parse(body || "{}") as T);
      } catch (err) {
        reject(err);
      }
    });
    req.on("error", reject);
  });

const sendJson = (res: ServerResponse, statusCode: number, data: unknown): void => {
  res.statusCode = statusCode;
  res.setHeader("Content-Type", "application/json");
  res.end(JSON.stringify(data));
};

export const createVitalisApiMiddleware = (rootDir: string) => {
  const db = getVitalisDatabase(rootDir);

  return (req: IncomingMessage, res: ServerResponse, next: () => void): void => {
    const reqUrl = req.url || "";
    if (!reqUrl.startsWith("/api/")) {
      next();
      return;
    }

    const parsedUrl = new URL(reqUrl, `http://${req.headers.host || "localhost"}`);
    const pathname = parsedUrl.pathname;
    const method = (req.method || "GET").toUpperCase();

    const handleAsync = async () => {
      if (pathname === "/api/bootstrap" && method === "GET") {
        sendJson(res, 200, db.getBootstrap());
        return;
      }

      if (pathname === "/api/profiles") {
        if (method === "GET") {
          sendJson(res, 200, db.getProfiles());
          return;
        }
        if (method === "PUT" || method === "POST") {
          const payload = await readJsonBody<UserProfile | UserProfile[]>(req);
          if (Array.isArray(payload)) {
            sendJson(res, 200, db.upsertProfiles(payload));
          } else {
            sendJson(res, 200, db.upsertProfile(payload));
          }
          return;
        }
      }

      if (pathname === "/api/settings") {
        if (method === "GET") {
          sendJson(res, 200, db.getSettings());
          return;
        }
        if (method === "PATCH" || method === "PUT" || method === "POST") {
          const payload = await readJsonBody<Partial<AppSettings>>(req);
          sendJson(res, 200, db.updateSettings(payload));
          return;
        }
      }

      if (pathname === "/api/history") {
        if (method === "GET") {
          const profileId = parsedUrl.searchParams.get("profileId");
          if (profileId) {
            sendJson(res, 200, db.getHistoryForProfile(profileId));
          } else {
            sendJson(res, 200, db.getAllHistoryByProfile());
          }
          return;
        }
        if (method === "POST") {
          const item = await readJsonBody<HistoryItem>(req);
          db.saveAnalysis(item);
          sendJson(res, 200, { success: true });
          return;
        }
        if (method === "DELETE") {
          const profileId = parsedUrl.searchParams.get("profileId");
          const itemId = parsedUrl.searchParams.get("itemId");
          if (profileId) {
            if (itemId) {
              db.deleteAnalysis(profileId, itemId);
            } else {
              db.clearHistory(profileId);
            }
          }
          sendJson(res, 200, { success: true });
          return;
        }
      }

      if (pathname === "/api/chat" && method === "GET") {
        const profileId = parsedUrl.searchParams.get("profileId") || "p1";
        sendJson(res, 200, db.getChatMessages(profileId));
        return;
      }

      if (pathname === "/api/knowledge") {
        if (method === "GET") {
          const profileId = parsedUrl.searchParams.get("profileId") || undefined;
          sendJson(res, 200, db.getKnowledgeSearches(profileId));
          return;
        }
        if (method === "POST") {
          const entry = await readJsonBody<KnowledgeSearchItem>(req);
          const saved = db.saveKnowledgeSearch(entry);
          sendJson(res, 200, saved);
          return;
        }
        if (method === "DELETE") {
          const id = parsedUrl.searchParams.get("id");
          if (id) {
            db.deleteKnowledgeSearch(id);
          }
          sendJson(res, 200, { success: true });
          return;
        }
      }

      sendJson(res, 404, { error: `Unknown API route: ${method} ${pathname}` });
    };

    void handleAsync().catch((err: unknown) => {
      console.error("[Vitalis DB API Error]", err);
      sendJson(res, 500, {
        error: err instanceof Error ? err.message : "Database error",
      });
    });
  };
};
