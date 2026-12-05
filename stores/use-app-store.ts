"use client";

import { create } from "zustand";
import { createJSONStorage, persist } from "zustand/middleware";
import { formatDhakaDateString } from "@/lib/date";
import type { Locale } from "@/lib/i18n";
import type {
  PrescriptionMedicineInput,
  PrescriptionVitalsInput,
} from "@/lib/validations";

export interface DraftRxPayload {
  vitals?: PrescriptionVitalsInput;
  symptoms?: string;
  diagnosis?: string;
  advice?: string;
  recommendedTests?: string[];
  followUpDate?: string | null;
  medicines?: PrescriptionMedicineInput[];
  updatedAt: string;
}

interface AppStoreState {
  activeBranchId: string | null;
  activeDate: string;
  locale: Locale;
  soundEnabled: boolean;
  prescriptionDrafts: Record<string, DraftRxPayload>;

  setActiveBranchId: (branchId: string | null) => void;
  setActiveDate: (date: string) => void;
  resetDateToToday: () => void;
  setLocale: (locale: Locale) => void;
  toggleLocale: () => void;
  setSoundEnabled: (enabled: boolean) => void;
  savePrescriptionDraft: (
    tokenId: string,
    draft: Omit<DraftRxPayload, "updatedAt">,
  ) => void;
  clearPrescriptionDraft: (tokenId: string) => void;
  clearAllDrafts: () => void;
}

export const useAppStore = create<AppStoreState>()(
  persist(
    (set) => ({
      activeBranchId: null,
      activeDate: formatDhakaDateString(),
      locale: "en",
      soundEnabled: true,
      prescriptionDrafts: {},

      setActiveBranchId: (branchId) => set({ activeBranchId: branchId }),

      setActiveDate: (date) => set({ activeDate: date }),

      resetDateToToday: () => set({ activeDate: formatDhakaDateString() }),

      setLocale: (locale) => set({ locale }),

      toggleLocale: () =>
        set((state) => ({ locale: state.locale === "en" ? "bn" : "en" })),

      setSoundEnabled: (enabled) => set({ soundEnabled: enabled }),

      savePrescriptionDraft: (tokenId, draft) =>
        set((state) => ({
          prescriptionDrafts: {
            ...state.prescriptionDrafts,
            [tokenId]: {
              ...draft,
              updatedAt: new Date().toISOString(),
            },
          },
        })),

      clearPrescriptionDraft: (tokenId) =>
        set((state) => {
          const rest = { ...state.prescriptionDrafts };
          delete rest[tokenId];
          return { prescriptionDrafts: rest };
        }),

      clearAllDrafts: () => set({ prescriptionDrafts: {} }),
    }),
    {
      name: "shuvoclinic-app-store",
      storage: createJSONStorage(() => localStorage),
      partialize: (state) => ({
        activeBranchId: state.activeBranchId,
        locale: state.locale,
        soundEnabled: state.soundEnabled,
        prescriptionDrafts: state.prescriptionDrafts,
      }),
    },
  ),
);
