import { jsonrepair } from "jsonrepair";
import { AnalysisResponse, MediaFile, ConditionDetails, HistoryItem, UserProfile } from "../types";
import {
  OPENAI_MODEL,
  OPENAI_REASONING_EFFORT,
  ReasoningEffort,
  SYSTEM_INSTRUCTION,
} from "../constants";

type JsonSchema = {
  type: "object" | "array" | "string" | "integer";
  properties?: Record<string, JsonSchema>;
  items?: JsonSchema;
  enum?: string[];
  required?: string[];
  additionalProperties?: false;
};

type TextPart = { text: string };
type InlinePart = {
  inlineData: {
    mimeType: string;
    data: string;
    name: string;
  };
};
type AudioPart = {
  inputAudio: {
    data: string;
    format: "wav" | "mp3";
  };
};
type AiPart = TextPart | InlinePart | AudioPart;

const apiKey =
  import.meta.env.VITE_OPENAI_API_KEY ||
  import.meta.env.VITE_API_KEY ||
  process.env.OPENAI_API_KEY ||
  process.env.API_KEY;

const responsesUrl =
  import.meta.env.VITE_OPENAI_RESPONSES_URL || "https://api.openai.com/v1/responses";

const normalizeParsedJson = <T>(parsed: unknown): T => {
  if (Array.isArray(parsed)) {
    if (parsed.length === 1 && parsed[0] && typeof parsed[0] === "object") {
      return parsed[0] as T;
    }
  }

  if (!parsed || typeof parsed !== "object") {
    throw new Error("AI response was not a JSON object");
  }

  return parsed as T;
};

// Tolerant JSON parsing because the model may still include extra text if the
// API cannot apply structured output for a given multimodal request.
const safeParseJson = <T>(raw: unknown): T => {
  if (raw === null || raw === undefined) throw new Error("Empty response from AI");

  if (typeof raw === "object") {
    return normalizeParsedJson<T>(raw);
  }

  let text = String(raw).trim();
  if (!text) throw new Error("Empty response from AI");

  text = text.replace(/[\u0900-\u097F]{10,}/g, "");
  text = text.replace(/(.)\1{20,}/g, "");

  try {
    return normalizeParsedJson<T>(JSON.parse(text));
  } catch {
    try {
      const repaired = jsonrepair(text);
      return normalizeParsedJson<T>(JSON.parse(repaired));
    } catch {
      // Continue to extraction fallback
    }
  }

  const startObj = text.indexOf("{");
  const endObj = text.lastIndexOf("}");
  const startArr = text.indexOf("[");
  const endArr = text.lastIndexOf("]");

  let candidate = "";
  if (startObj !== -1 && endObj !== -1 && endObj > startObj) {
    candidate = text.slice(startObj, endObj + 1);
  } else if (startArr !== -1 && endArr !== -1 && endArr > startArr) {
    candidate = text.slice(startArr, endArr + 1);
  }

  if (!candidate) {
    throw new Error("No JSON object found in AI response");
  }

  try {
    return normalizeParsedJson<T>(JSON.parse(candidate));
  } catch {
    try {
      const repaired = jsonrepair(candidate);
      return normalizeParsedJson<T>(JSON.parse(repaired));
    } catch (repairErr) {
      console.error("Failed to parse AI JSON. Raw snippet:", candidate.slice(0, 1200));
      throw repairErr;
    }
  }
};

const extractResponseText = (response: any): string => {
  if (!response) return "";

  if (typeof response.output_text === "string") {
    return response.output_text;
  }

  const output = response.output;
  if (Array.isArray(output)) {
    return output
      .flatMap((item) => (Array.isArray(item?.content) ? item.content : []))
      .map((content) => content?.text ?? "")
      .join("")
      .trim();
  }

  return "";
};

const formatOpenAIError = (response: Response, payload: any): string => {
  const message =
    payload?.error?.message ||
    payload?.message ||
    response.statusText ||
    "Unknown OpenAI API error";

  return `OpenAI API error (${response.status}): ${message}`;
};

const toOpenAIContentPart = (part: AiPart): any[] => {
  if ("text" in part) {
    return [{ type: "input_text", text: part.text }];
  }

  if ("inputAudio" in part) {
    return [
      {
        type: "input_audio",
        input_audio: part.inputAudio,
      },
    ];
  }

  const { mimeType, data, name } = part.inlineData;
  const dataUrl = `data:${mimeType};base64,${data}`;

  if (mimeType.startsWith("image/")) {
    return [{ type: "input_image", image_url: dataUrl, detail: "auto" }];
  }

  if (mimeType === "application/pdf") {
    return [{ type: "input_file", filename: name || "document.pdf", file_data: dataUrl }];
  }

  return [{ type: "input_text", text: `Unsupported attachment skipped: ${name} (${mimeType})` }];
};

const callOpenAIJson = async <T>(
  parts: AiPart[],
  schemaName: string,
  schema: JsonSchema,
  instructions: string = SYSTEM_INSTRUCTION,
  effort: ReasoningEffort = OPENAI_REASONING_EFFORT,
): Promise<T> => {
  const trimmedApiKey = String(apiKey || "").trim();
  if (!trimmedApiKey) {
    throw new Error("Missing OpenAI API key. Set VITE_OPENAI_API_KEY or OPENAI_API_KEY.");
  }

  const response = await fetch(responsesUrl, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${trimmedApiKey}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      model: OPENAI_MODEL,
      instructions,
      reasoning: {
        effort,
      },
      input: [
        {
          role: "user",
          content: parts.flatMap(toOpenAIContentPart),
        },
      ],
      text: {
        format: {
          type: "json_schema",
          name: schemaName,
          strict: true,
          schema,
        },
      },
    }),
  });

  const payload = await response.json().catch(() => null);
  if (!response.ok) {
    throw new Error(formatOpenAIError(response, payload));
  }

  const responseText = extractResponseText(payload);
  if (!responseText) throw new Error("Empty response from AI");

  return safeParseJson<T>(responseText);
};

const isNoPagesPdfError = (error: any): boolean => {
  const messageCandidates = [error?.message, error?.error?.message, error?.cause?.message]
    .filter(Boolean)
    .map((value: unknown) => String(value).toLowerCase());

  let serialized = "";
  try {
    serialized = JSON.stringify(error).toLowerCase();
  } catch {
    serialized = String(error ?? "").toLowerCase();
  }

  const text = `${messageCandidates.join(" ")} ${serialized}`;
  return text.includes("document has no pages") || text.includes("no pages");
};

const isLikelyPasswordProtectedPdf = (cleanBase64: string): boolean => {
  const sample = cleanBase64.slice(0, 250000);
  return sample.includes("L0VuY3J5cHQ");
};

const buildAnalysisSchema = (): JsonSchema => ({
  type: "object",
  additionalProperties: false,
  properties: {
    riskLevel: { type: "string", enum: ["Low", "Moderate", "High", "Critical"] },
    urgency: { type: "string", enum: ["Immediate", "Within 24 hours", "Routine"] },
    summary: { type: "string" },
    labAnalysis: { type: "string" },
    labPredictions: { type: "array", items: { type: "string" } },
    suggestedFollowUpTests: { type: "array", items: { type: "string" } },
    possibleConditions: { type: "array", items: { type: "string" } },
    recommendations: { type: "array", items: { type: "string" } },
    doctorSummary: { type: "string" },
    disclaimer: { type: "string" },
    emergencyInstructions: { type: "array", items: { type: "string" } },
    medications: {
      type: "array",
      items: {
        type: "object",
        additionalProperties: false,
        properties: {
          name: { type: "string" },
          purpose: { type: "string" },
          sideEffects: { type: "string" },
          warnings: { type: "string" },
          rationale: { type: "string" },
          alternatives: { type: "string" },
        },
        required: ["name", "purpose", "sideEffects", "warnings", "rationale", "alternatives"],
      },
    },
    interactions: { type: "array", items: { type: "string" } },
    riskScores: {
      type: "array",
      items: {
        type: "object",
        additionalProperties: false,
        properties: {
          category: { type: "string" },
          score: { type: "integer" },
          status: { type: "string", enum: ["Normal", "Elevated", "High", "Critical"] },
        },
        required: ["category", "score", "status"],
      },
    },
    glossary: {
      type: "array",
      items: {
        type: "object",
        additionalProperties: false,
        properties: {
          term: { type: "string" },
          definition: { type: "string" },
        },
        required: ["term", "definition"],
      },
    },
    historicalComparison: { type: "string" },
    followUpQuestions: { type: "array", items: { type: "string" } },
  },
  required: [
    "riskLevel",
    "urgency",
    "summary",
    "labAnalysis",
    "labPredictions",
    "suggestedFollowUpTests",
    "possibleConditions",
    "recommendations",
    "doctorSummary",
    "disclaimer",
    "emergencyInstructions",
    "medications",
    "interactions",
    "riskScores",
    "glossary",
    "historicalComparison",
    "followUpQuestions",
  ],
});

const buildConditionSchema = (): JsonSchema => ({
  type: "object",
  additionalProperties: false,
  properties: {
    name: { type: "string" },
    overview: { type: "string" },
    symptoms: { type: "array", items: { type: "string" } },
    causes: { type: "array", items: { type: "string" } },
    diagnosis: { type: "string" },
    treatment: { type: "array", items: { type: "string" } },
    prevention: { type: "array", items: { type: "string" } },
  },
  required: ["name", "overview", "symptoms", "causes", "diagnosis", "treatment", "prevention"],
});

const callOpenAIAnalysis = async (parts: AiPart[]): Promise<AnalysisResponse> => {
  return callOpenAIJson<AnalysisResponse>(parts, "health_analysis", buildAnalysisSchema());
};

export const analyzeHealthData = async (
  text: string,
  files: MediaFile[],
  audioData?: string,
  language: string = "English",
  history: HistoryItem[] = [],
  userProfile?: UserProfile,
): Promise<AnalysisResponse> => {
  try {
    const parts: AiPart[] = [];
    let hasPdfParts = false;
    let skippedUnsupportedFileCount = 0;
    let skippedEncryptedPdfCount = 0;

    files.forEach((file) => {
      const cleanData = file.data.replace(/^data:.*?;base64,/, "").replace(/\s/g, "");
      const detectedPdfByHeader = cleanData.startsWith("JVBERi0");
      const isPdf = file.mimeType === "application/pdf" || detectedPdfByHeader;
      const isImage = file.mimeType.startsWith("image/");

      if (!isPdf && !isImage) {
        skippedUnsupportedFileCount += 1;
        console.warn(`[OpenAI] Skipping unsupported inline file ${file.name} (${file.mimeType})`);
        return;
      }

      if (isPdf) {
        if (!cleanData.startsWith("JVBERi0")) {
          console.warn(
            `[OpenAI] Skipping ${file.name} - base64 does not start with PDF header (got: ${cleanData.substring(0, 10)})`,
          );
          return;
        }
        if (isLikelyPasswordProtectedPdf(cleanData)) {
          skippedEncryptedPdfCount += 1;
          console.warn(`[OpenAI] Skipping encrypted/password-protected PDF ${file.name}`);
          return;
        }
        if (cleanData.length < 2000) {
          console.warn(
            `[OpenAI] Skipping PDF ${file.name} - likely too short to contain valid pages (${cleanData.length} chars)`,
          );
          return;
        }
      }

      if (cleanData.length < 50) {
        console.warn(
          `[OpenAI] Skipping file ${file.name} - data too short to be a valid document/image (${cleanData.length} chars)`,
        );
        return;
      }

      const header = cleanData.substring(0, 10);
      console.log(
        `[OpenAI] Appending part: ${file.name} (${file.mimeType}), length: ${cleanData.length}, header: ${header}`,
      );

      parts.push({
        inlineData: {
          mimeType: isPdf ? "application/pdf" : file.mimeType,
          data: cleanData,
          name: file.name,
        },
      });
      if (isPdf) hasPdfParts = true;
    });

    if (audioData) {
      parts.push({
        inputAudio: {
          data: audioData.replace(/^data:.*?;base64,/, "").replace(/\s/g, ""),
          format: "wav",
        },
      });
    }

    const hasInlineFiles = parts.some((p) => "inlineData" in p || "inputAudio" in p);

    if (history && history.length > 0) {
      const fullHistory = [...history].sort(
        (a, b) => new Date(a.date).getTime() - new Date(b.date).getTime(),
      );

      const historyContext = fullHistory
        .map((item, idx) => {
          const d = item.data;
          const date = new Date(item.date).toLocaleString();
          const lines: string[] = [
            `### Triage #${idx + 1} [${date}] — Risk: ${d.riskLevel} | Urgency: ${d.urgency || "N/A"}`,
          ];

          if (item.userPrompt?.trim()) {
            lines.push(`Patient Query/Symptoms: ${item.userPrompt.trim()}`);
          }
          if (item.attachments && item.attachments.length > 0) {
            lines.push(`Attachments: ${item.attachments.map((a) => a.name).join(", ")}`);
          }
          if (d.possibleConditions && d.possibleConditions.length > 0) {
            lines.push(`Possible Conditions: ${d.possibleConditions.join(", ")}`);
          }
          if (d.medications && d.medications.length > 0) {
            const meds = d.medications
              .map((m) => (m.purpose ? `${m.name} (${m.purpose})` : m.name))
              .join("; ");
            lines.push(`Medications: ${meds}`);
          }
          if (d.interactions && d.interactions.length > 0) {
            lines.push(`Interactions: ${d.interactions.join("; ")}`);
          }
          if (d.labAnalysis?.trim()) {
            lines.push(`Lab Analysis: ${d.labAnalysis.trim()}`);
          }
          if (d.labPredictions && d.labPredictions.length > 0) {
            lines.push(`Lab Predictions: ${d.labPredictions.join("; ")}`);
          }
          if (d.riskScores && d.riskScores.length > 0) {
            const scores = d.riskScores
              .map((r) => `${r.category}: ${r.score}/100 (${r.status})`)
              .join(", ");
            lines.push(`Risk Scores: ${scores}`);
          }
          if (d.summary?.trim()) {
            lines.push(`Summary: ${d.summary.trim()}`);
          }
          if (d.doctorSummary?.trim()) {
            lines.push(`Clinical SBAR Summary: ${d.doctorSummary.trim()}`);
          }
          if (d.recommendations && d.recommendations.length > 0) {
            lines.push(`Recommendations: ${d.recommendations.join("; ")}`);
          }

          return lines.join("\n");
        })
        .join("\n\n");

      parts.push({
        text: `--- Complete Patient Triage History (${fullHistory.length} previous triages, chronological oldest to newest) ---\n${historyContext}\n--- End Patient History ---`,
      });
    }

    if (userProfile) {
      const age = userProfile.birthYear ? new Date().getFullYear() - userProfile.birthYear : null;
      const profileParts = [
        userProfile.name ? `Name: ${userProfile.name}` : null,
        age ? `Age: ${age}` : null,
        userProfile.gender ? `Sex: ${userProfile.gender}` : null,
        userProfile.weight ? `Weight: ${userProfile.weight}kg` : null,
        userProfile.height ? `Height: ${userProfile.height}cm` : null,
      ]
        .filter(Boolean)
        .join(", ");
      if (profileParts) {
        parts.push({ text: `Patient Profile: ${profileParts}` });
      }
    }

    if (text) {
      parts.push({ text: `Current Symptoms/Query: ${text}` });
    } else if (hasInlineFiles) {
      parts.push({ text: "Please analyze the attached medical document, image, or voice note." });
    } else if (skippedEncryptedPdfCount > 0) {
      throw new Error(
        "Password-protected PDF detected. Please remove the password first or upload a screenshot/image of the document.",
      );
    } else if (skippedUnsupportedFileCount > 0) {
      parts.push({
        text: `The user attached ${skippedUnsupportedFileCount} unsupported file(s). Ask for an image (JPG/PNG/WebP) or a valid PDF screenshot and provide best-effort guidance from any available text.`,
      });
    }

    parts.push({ text: `Please provide your analysis in ${language}.` });

    if (parts.length === 0) {
      throw new Error("No input provided for analysis.");
    }

    try {
      return await callOpenAIAnalysis(parts);
    } catch (firstError: any) {
      if (hasPdfParts && isNoPagesPdfError(firstError)) {
        console.warn('[OpenAI] PDF "no pages" error - retrying without PDF attachments');
        const nonPdfParts = parts.filter(
          (p) => !("inlineData" in p && p.inlineData.mimeType === "application/pdf"),
        );
        const hasContent = nonPdfParts.some(
          (p) =>
            "text" in p ||
            ("inlineData" in p && p.inlineData.mimeType !== "application/pdf") ||
            "inputAudio" in p,
        );
        if (!hasContent) {
          nonPdfParts.push({
            text: "The user uploaded a PDF document but it could not be processed. Please provide general health guidance based on any available text.",
          });
          nonPdfParts.push({ text: `Please provide your analysis in ${language}.` });
        }
        return await callOpenAIAnalysis(nonPdfParts);
      }
      throw firstError;
    }
  } catch (error: any) {
    console.error("OpenAI Analysis Error:", error);

    const loweredMessage = String(error?.message ?? "").toLowerCase();
    if (loweredMessage.includes("password-protected pdf detected")) {
      throw error;
    }

    if (isNoPagesPdfError(error)) {
      throw new Error(
        "Could not read the document pages. The PDF might be password-protected, encrypted, empty, or corrupted. Please remove password protection or upload a screenshot instead.",
      );
    }

    throw error;
  }
};

export const fetchConditionDetails = async (
  condition: string,
  language: string = "English",
): Promise<ConditionDetails> => {
  try {
    return await callOpenAIJson<ConditionDetails>(
      [
        {
          text: `Provide a comprehensive medical knowledge base article for the condition: "${condition}".
Ensure the language is accessible to a general audience but clinically accurate.
Provide the content in ${language}.
If the input is not a recognized medical condition, provide the closest match or a generic explanation of why it might not be found in the overview and name fields.`,
        },
      ],
      "condition_details",
      buildConditionSchema(),
      "You are Vitalis.ai, a clinically careful medical knowledge assistant. Return only valid JSON matching the requested schema.",
    );
  } catch (error) {
    console.error("OpenAI Knowledge Base Error:", error);
    throw error;
  }
};
