"use client";

import { create } from "zustand";
import { persist } from "zustand/middleware";
import type { AgentForm, Rarity } from "@/lib/types";

/* ── Identity Forge draft state ──────────────────────────── */

export interface DraftTrait {
  label: string;
  value: number;
}

export interface DraftStats {
  autonomy: number;
  reasoning: number;
  creativity: number;
  interaction: number;
  reliability: number;
}

export interface DraftRuntime {
  provider: string;
  model: string;
  status: string;
  endpoint?: string;
}

export interface DraftLicense {
  personal: boolean;
  commercial: boolean;
  derivative: boolean;
  exclusive: boolean;
}

export interface DraftContributor {
  address: string;
  bps: number;
  role: string;
  signature?: string;
}

export interface AgentDraft {
  name: string;
  identifier: string;
  tagline: string;
  description: string;
  category: string;
  languages: string[];
  availability: string;
  traits: DraftTrait[];
  rarity: Rarity;
  form: AgentForm;
  capabilities: string[];
  stats: DraftStats;
  runtime: DraftRuntime;
  royaltyBps: number;
  licenseTerms: DraftLicense;
  collectionId: string;
  agentId?: string;
  genesisSource: "creator" | "template" | "import" | "collaborative";
  parentTemplateId: string;
  importedFrom: string;
  importRightsConfirmed: boolean;
  contributors: DraftContributor[];
  updatedAt?: string;
}

export const DEFAULT_FORM: AgentForm = {
  type: "oracle",
  primary: "#2ee6a8",
  secondary: "#3fd9ff",
  glow: 0.75,
  speed: 0.5,
  armor: 0.5,
};

const initialDraft: AgentDraft = {
  name: "",
  identifier: "",
  tagline: "",
  description: "",
  category: "assistant",
  languages: ["English"],
  availability: "On-demand",
  traits: [
    { label: "Curiosity", value: 70 },
    { label: "Rigor", value: 70 },
    { label: "Wit", value: 70 },
  ],
  rarity: "standard",
  form: { ...DEFAULT_FORM },
  capabilities: [],
  stats: { autonomy: 70, reasoning: 70, creativity: 70, interaction: 70, reliability: 70 },
  runtime: { provider: "unbound", model: "—", status: "unbound" },
  royaltyBps: 500,
  licenseTerms: { personal: true, commercial: false, derivative: false, exclusive: false },
  collectionId: "",
  genesisSource: "creator",
  parentTemplateId: "",
  importedFrom: "",
  importRightsConfirmed: false,
  contributors: [],
};

interface DraftState {
  draft: AgentDraft;
  update: (patch: Partial<AgentDraft>) => void;
  updateForm: (patch: Partial<AgentForm>) => void;
  updateStats: (patch: Partial<DraftStats>) => void;
  updateRuntime: (patch: Partial<DraftRuntime>) => void;
  updateLicense: (patch: Partial<DraftLicense>) => void;
  toggleCapability: (id: string) => void;
  toggleLanguage: (lang: string) => void;
  reset: () => void;
}

export const useDraft = create<DraftState>()(
  persist(
    (set) => ({
      draft: initialDraft,
      update: (patch) =>
        set((s) => ({ draft: { ...s.draft, ...patch, updatedAt: new Date().toISOString() } })),
      updateForm: (patch) =>
        set((s) => ({ draft: { ...s.draft, form: { ...s.draft.form, ...patch }, updatedAt: new Date().toISOString() } })),
      updateStats: (patch) =>
        set((s) => ({ draft: { ...s.draft, stats: { ...s.draft.stats, ...patch }, updatedAt: new Date().toISOString() } })),
      updateRuntime: (patch) =>
        set((s) => ({ draft: { ...s.draft, runtime: { ...s.draft.runtime, ...patch }, updatedAt: new Date().toISOString() } })),
      updateLicense: (patch) =>
        set((s) => ({ draft: { ...s.draft, licenseTerms: { ...s.draft.licenseTerms, ...patch }, updatedAt: new Date().toISOString() } })),
      toggleCapability: (id) =>
        set((s) => {
          const has = s.draft.capabilities.includes(id);
          return {
            draft: {
              ...s.draft,
              capabilities: has ? s.draft.capabilities.filter((c) => c !== id) : [...s.draft.capabilities, id],
              updatedAt: new Date().toISOString(),
            },
          };
        }),
      toggleLanguage: (lang) =>
        set((s) => {
          const has = s.draft.languages.includes(lang);
          return {
            draft: {
              ...s.draft,
              languages: has
                ? s.draft.languages.filter((l) => l !== lang)
                : s.draft.languages.length >= 5
                  ? s.draft.languages
                  : [...s.draft.languages, lang],
              updatedAt: new Date().toISOString(),
            },
          };
        }),
      reset: () => set({ draft: { ...initialDraft, form: { ...DEFAULT_FORM } } }),
    }),
    { name: "sovereign-draft" }
  )
);

/* Slug used for the editable identifier field */
export function slugify(name: string): string {
  return name
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 32);
}
