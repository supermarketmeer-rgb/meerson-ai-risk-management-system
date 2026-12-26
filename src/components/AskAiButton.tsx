import React from 'react';
import { Bot } from 'lucide-react';
import type { AssistantContextPreset, FaqCategoryId, Language } from '../types';

const CATEGORY_MAP: Record<
  FaqCategoryId,
  { featureKey: AssistantContextPreset['featureKey']; en: string; ar: string }
> = {
  general: { featureKey: 'risk_assistant', en: 'Risk Management', ar: 'إدارة المخاطر' },
  credit: { featureKey: 'credit_risk', en: 'Credit Risk', ar: 'مخاطر الائتمان' },
  operational: { featureKey: 'operational_risk', en: 'Operational Risk', ar: 'المخاطر التشغيلية' },
  financial: { featureKey: 'financial_risk', en: 'Financial Risk', ar: 'المخاطر المالية' },
  compliance: { featureKey: 'compliance', en: 'Compliance', ar: 'الالتزام' },
  hr: { featureKey: 'hr_risk', en: 'HR Risk', ar: 'مخاطر الموارد البشرية' },
  it: { featureKey: 'it_risk', en: 'IT Risk', ar: 'مخاطر تقنية المعلومات' },
  treatment_audit: { featureKey: 'risk_register', en: 'Risk Treatment & Audit', ar: 'المعالجة والتدقيق' },
};

interface AskAiButtonProps {
  category: FaqCategoryId;
  language: Language;
  labelEn?: string;
  labelAr?: string;
  onAskAi?: (preset: AssistantContextPreset) => void;
  className?: string;
}

export const AskAiButton: React.FC<AskAiButtonProps> = ({
  category,
  language,
  labelEn,
  labelAr,
  onAskAi,
  className = '',
}) => {
  if (!onAskAi) return null;
  const meta = CATEGORY_MAP[category];
  const label =
    language === 'ar'
      ? labelAr || `اسأل المساعد عن ${meta.ar}`
      : labelEn || `Ask AI about ${meta.en}`;

  return (
    <button
      type="button"
      onClick={() =>
        onAskAi({
          category,
          featureKey: meta.featureKey,
          sourceLabelEn: meta.en,
          sourceLabelAr: meta.ar,
        })
      }
      className={`h-9 px-3 rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-medium text-slate-800 dark:text-slate-100 hover:bg-slate-100 dark:hover:bg-slate-800 inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 transition-colors print:hidden ${className}`}
    >
      <Bot className="w-3.5 h-3.5 text-sky-600 dark:text-sky-400 shrink-0" />
      <span>{label}</span>
    </button>
  );
};
