import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  Bot,
  ChevronDown,
  ChevronUp,
  Download,
  Edit3,
  FileText,
  HelpCircle,
  MessageSquarePlus,
  Plus,
  Printer,
  Search,
  Send,
  Shield,
  Sliders,
  Trash2,
  X,
} from 'lucide-react';
import { api, setApiActorUserId, type BootstrapPayload } from '../api';
import type {
  AiConversation,
  AiConversationMessage,
  AssistantContextPreset,
  FaqCategoryId,
  FaqItem,
  Language,
} from '../types';
import { TRANSLATIONS, type NavSection } from '../i18n';

interface Props {
  data: BootstrapPayload;
  language: Language;
  onRefresh: () => void;
  onNavigate: (section: NavSection) => void;
  contextPreset?: AssistantContextPreset | null;
  onClearPreset?: () => void;
}

export const AiAssistantView: React.FC<Props> = ({
  data,
  language,
  onRefresh,
  onNavigate,
  contextPreset,
  onClearPreset,
}) => {
  const t = TRANSLATIONS[language];
  const isAr = language === 'ar';

  const [tab, setTab] = useState<'assistant' | 'manage'>('assistant');
  const [selectedCategory, setSelectedCategory] = useState<FaqCategoryId | 'all'>(
    contextPreset?.category || 'all'
  );
  const [faqSearch, setFaqSearch] = useState('');
  const [customQuery, setCustomQuery] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const questionInputRef = useRef<HTMLInputElement | null>(null);
  const [activeConvId, setActiveConvId] = useState<string | null>(
    data.aiConversations[0]?.id || null
  );
  const [expandedRecords, setExpandedRecords] = useState<Record<string, boolean>>({});
  const [confirmDeleteConvId, setConfirmDeleteConvId] = useState<string | null>(null);

  // Admin FAQ manager state
  const [editingFaqId, setEditingFaqId] = useState<string | null>(null);
  const [faqForm, setFaqForm] = useState<{
    category: FaqCategoryId;
    questionEn: string;
    questionAr: string;
    active: boolean;
    displayOrder: number;
  }>({
    category: 'general',
    questionEn: '',
    questionAr: '',
    active: true,
    displayOrder: data.faqItems.length + 1,
  });
  const [faqSaving, setFaqSaving] = useState(false);
  const [faqMsg, setFaqMsg] = useState<string | null>(null);

  useEffect(() => {
    if (contextPreset?.category) {
      setSelectedCategory(contextPreset.category);
      setTab('assistant');
    }
  }, [contextPreset]);

  useEffect(() => {
    if (activeConvId && !data.aiConversations.some((c) => c.id === activeConvId)) {
      setActiveConvId(data.aiConversations[0]?.id || null);
    }
  }, [data.aiConversations, activeConvId]);

  const activeConversation: AiConversation | null = useMemo(
    () => data.aiConversations.find((c) => c.id === activeConvId) || null,
    [data.aiConversations, activeConvId]
  );

  const categoryLabel = (id: FaqCategoryId | 'all') => {
    if (id === 'all') return isAr ? 'الكل' : 'All Modules';
    const found = data.faqCategories.find((c) => c.id === id);
    if (!found) return id;
    return isAr ? found.labelAr : found.labelEn;
  };

  const filteredFaqs = useMemo(() => {
    const q = faqSearch.trim().toLowerCase();
    return data.faqItems
      .filter((f) => f.active)
      .filter((f) => (selectedCategory === 'all' ? true : f.category === selectedCategory))
      .filter((f) => {
        if (!q) return true;
        return (
          f.questionEn.toLowerCase().includes(q) ||
          f.questionAr.toLowerCase().includes(q) ||
          f.category.toLowerCase().includes(q)
        );
      })
      .sort((a, b) => a.displayOrder - b.displayOrder);
  }, [data.faqItems, selectedCategory, faqSearch]);

  const aiUnavailable =
    !data.aiSubscription.aiEnabled ||
    data.aiSubscription.operatingMode === 'disabled' ||
    data.aiStatusBadge === 'Budget Limit Reached' ||
    data.aiStatusBadge === 'Usage Limit Reached';

  const handleActorSwitch = async (userId: string) => {
    setApiActorUserId(userId);
    setTab('assistant');
    setError(null);
    onRefresh();
  };

  const handleNewConversation = async () => {
    setError(null);
    try {
      const cat = selectedCategory === 'all' ? 'general' : selectedCategory;
      const conv = await api.createConversation({
        category: cat,
        language,
        title: isAr ? 'محادثة مخاطر جديدة' : 'New Risk Conversation',
      });
      setActiveConvId(conv.id);
      onRefresh();
      setTimeout(() => {
        questionInputRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' });
        questionInputRef.current?.focus();
      }, 60);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not create conversation.');
    }
  };

  const handleDeleteConversation = async (id: string) => {
    setError(null);
    try {
      await api.deleteConversation(id);
      setConfirmDeleteConvId(null);
      if (activeConvId === id) setActiveConvId(null);
      onRefresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not delete conversation.');
    }
  };

  const handleAsk = async (options: {
    queryText: string;
    category?: FaqCategoryId;
    faqId?: string;
    useOfflineOnly?: boolean;
  }) => {
    const trimmed = options.queryText.trim();
    if (!trimmed) return;
    setLoading(true);
    setError(null);
    try {
      const res = await api.askAssistant({
        conversationId: activeConvId || undefined,
        query: trimmed,
        language,
        category:
          options.category ||
          (selectedCategory === 'all' ? undefined : selectedCategory),
        faqId: options.faqId,
        useOfflineOnly: options.useOfflineOnly,
        period: data.period,
      });
      setActiveConvId(res.conversation.id);
      setCustomQuery('');
      onRefresh();
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : isAr
            ? 'تعذر تنفيذ السؤال. بقيت جميع وحدات المخاطر الأساسية فعالة.'
            : 'Unable to process question. Core risk modules remain fully operational.'
      );
    } finally {
      setLoading(false);
    }
  };

  const handleExportExcel = async (msgId: string) => {
    if (!activeConversation) return;
    try {
      await api.exportAssistantExcel(activeConversation.id, msgId);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Excel export failed.');
    }
  };

  // Admin FAQ CRUD handlers
  const resetFaqForm = () => {
    setEditingFaqId(null);
    setFaqForm({
      category: 'general',
      questionEn: '',
      questionAr: '',
      active: true,
      displayOrder: data.faqItems.length + 1,
    });
  };

  const startEditFaq = (item: FaqItem) => {
    setEditingFaqId(item.id);
    setFaqForm({
      category: item.category,
      questionEn: item.questionEn,
      questionAr: item.questionAr,
      active: item.active,
      displayOrder: item.displayOrder,
    });
    setFaqMsg(null);
  };

  const saveFaq = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!faqForm.questionEn.trim() || !faqForm.questionAr.trim()) {
      setFaqMsg(isAr ? 'يرجى إدخال السؤال بالعربية والإنجليزية.' : 'Both English and Arabic questions are required.');
      return;
    }
    setFaqSaving(true);
    setFaqMsg(null);
    try {
      if (editingFaqId) {
        await api.updateFaq(editingFaqId, faqForm);
        setFaqMsg(isAr ? 'تم تحديث السؤال بنجاح.' : 'FAQ updated.');
      } else {
        await api.createFaq(faqForm);
        setFaqMsg(isAr ? 'تمت إضافة السؤال بنجاح.' : 'FAQ added.');
      }
      resetFaqForm();
      onRefresh();
    } catch (err) {
      setFaqMsg(err instanceof Error ? err.message : 'Failed to save FAQ.');
    } finally {
      setFaqSaving(false);
    }
  };

  const toggleFaqActive = async (item: FaqItem) => {
    try {
      await api.updateFaq(item.id, { active: !item.active });
      onRefresh();
    } catch (err) {
      setFaqMsg(err instanceof Error ? err.message : 'Update failed.');
    }
  };

  const removeFaq = async (id: string) => {
    try {
      await api.deleteFaq(id);
      if (editingFaqId === id) resetFaqForm();
      onRefresh();
    } catch (err) {
      setFaqMsg(err instanceof Error ? err.message : 'Delete failed.');
    }
  };

  const renderStructuredAnswer = (msg: AiConversationMessage) => {
    const st = msg.structured;
    const isExpanded = Boolean(expandedRecords[msg.id]);

    return (
      <div className="bg-white dark:bg-[#0F172A] border border-slate-200 dark:border-slate-800 rounded-lg p-5 space-y-4">
        <div className="flex flex-wrap items-start justify-between gap-3 border-b border-slate-100 dark:border-slate-800 pb-3">
          <div className="space-y-1 min-w-0">
            <div className="flex flex-wrap items-center gap-2 text-[11px] font-mono text-slate-500 dark:text-slate-400">
              <span className="inline-flex items-center gap-1 font-medium text-slate-700 dark:text-slate-200">
                <Bot className="w-3.5 h-3.5 text-sky-600 dark:text-sky-400" />
                {msg.isOfflineGuidance
                  ? isAr
                    ? 'بيانات حتمية محلية (بدون API)'
                    : 'Verified Data Guidance (Zero API)'
                  : `${msg.providerName || msg.mode} · ${msg.model || ''}`}
              </span>
              <span>·</span>
              <span>{categoryLabel(msg.category)}</span>
              {msg.isLocal && <span>· LOCAL</span>}
              {msg.usedFallback && <span>· FALLBACK</span>}
              {msg.maskedFieldsApplied && <span>· MASKED</span>}
              {st?.riskSeverity && (
                <>
                  <span>·</span>
                  <span
                    className={
                      st.riskSeverity === 'Critical'
                        ? 'text-red-600 dark:text-red-400 font-semibold'
                        : st.riskSeverity === 'High'
                          ? 'text-amber-600 dark:text-amber-400 font-semibold'
                          : 'text-emerald-600 dark:text-emerald-400'
                    }
                  >
                    {st.riskSeverity}
                  </span>
                </>
              )}
            </div>
            <p className="text-sm leading-relaxed text-slate-800 dark:text-slate-100">{msg.text}</p>
          </div>
          <div className="flex items-center gap-1.5 print:hidden shrink-0">
            <button
              type="button"
              onClick={() => handleExportExcel(msg.id)}
              className="h-8 px-2.5 rounded border border-slate-200 dark:border-slate-700 text-[11px] font-medium hover:bg-slate-50 dark:hover:bg-slate-800 inline-flex items-center gap-1"
              title="Export answer to Excel"
            >
              <Download className="w-3 h-3" /> Excel
            </button>
            <button
              type="button"
              onClick={() => window.print()}
              className="h-8 px-2.5 rounded border border-slate-200 dark:border-slate-700 text-[11px] font-medium hover:bg-slate-50 dark:hover:bg-slate-800 inline-flex items-center gap-1"
              title="Print / Save PDF"
            >
              <Printer className="w-3 h-3" /> PDF
            </button>
          </div>
        </div>

        {st && (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs">
            <div className="p-3.5 rounded-md border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-900/50 space-y-1.5">
              <div className="font-semibold text-slate-900 dark:text-slate-100">
                {isAr ? 'البيانات الموثقة والمؤشرات المحسوبة' : 'Verified Data & Calculated Indicators'}
              </div>
              <ul className="space-y-1 text-slate-700 dark:text-slate-300 list-disc ps-4 tabular-nums">
                {st.verifiedFacts.map((f, idx) => (
                  <li key={idx}>{f}</li>
                ))}
              </ul>
            </div>

            <div className="p-3.5 rounded-md border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-900/50 space-y-1.5">
              <div className="font-semibold text-slate-900 dark:text-slate-100">
                {isAr ? 'المقارنات التاريخية' : 'Historical Comparisons'}
              </div>
              {st.historicalComparisons.length > 0 ? (
                <ul className="space-y-1 text-slate-700 dark:text-slate-300 list-disc ps-4 tabular-nums">
                  {st.historicalComparisons.map((f, idx) => (
                    <li key={idx}>{f}</li>
                  ))}
                </ul>
              ) : (
                <p className="text-slate-500">
                  {isAr
                    ? 'لا تتوفر فترة مقارنة سابقة كافية ضمن هذا النطاق.'
                    : 'No prior comparison period available within this module scope.'}
                </p>
              )}
            </div>

            <div className="p-3.5 rounded-md border border-slate-200 dark:border-slate-800 space-y-1.5">
              <div className="font-semibold text-slate-900 dark:text-slate-100">
                {isAr ? 'التفسيرات التحليلية' : 'Analytical Interpretations'}
              </div>
              <ul className="space-y-1 text-slate-700 dark:text-slate-300 list-disc ps-4">
                {st.analyticalInterpretations.map((f, idx) => (
                  <li key={idx}>{f}</li>
                ))}
              </ul>
            </div>

            <div className="p-3.5 rounded-md border border-slate-200 dark:border-slate-800 space-y-1.5">
              <div className="font-semibold text-slate-900 dark:text-slate-100">
                {isAr ? 'التوقعات والتقديرات' : 'Predictions & Estimates'}
              </div>
              {st.predictionsAndEstimates.length > 0 ? (
                <ul className="space-y-1 text-slate-700 dark:text-slate-300 list-disc ps-4">
                  {st.predictionsAndEstimates.map((f, idx) => (
                    <li key={idx}>{f}</li>
                  ))}
                </ul>
              ) : (
                <p className="text-slate-500">
                  {isAr ? 'لا توجد توقعات إحصائية مطلوبة لهذا السؤال.' : 'No projection issued for this query.'}
                </p>
              )}
            </div>

            <div className="md:col-span-2 p-3.5 rounded-md border border-sky-200 dark:border-sky-900/70 bg-sky-50/50 dark:bg-sky-950/20 space-y-1.5">
              <div className="font-semibold text-sky-900 dark:text-sky-200">
                {isAr ? 'التوصيات والإجراءات المقترحة (تتطلب مراجعة إدارية)' : 'Recommended Actions (Require Management Review)'}
              </div>
              <ul className="space-y-1 text-slate-800 dark:text-slate-200 list-disc ps-4">
                {st.recommendedActions.map((f, idx) => (
                  <li key={idx}>{f}</li>
                ))}
              </ul>
            </div>
          </div>
        )}

        {st && st.missingInformation.length > 0 && (
          <div className="p-3.5 rounded-md border border-amber-200 dark:border-amber-900 bg-amber-50/70 dark:bg-amber-950/30 text-xs text-amber-900 dark:text-amber-200 space-y-1">
            <div className="font-semibold inline-flex items-center gap-1.5">
              <AlertTriangle className="w-3.5 h-3.5" />
              {isAr ? 'معلومات مفقودة أو غير متاحة (لم يتم اختلاق أي أرقام)' : 'Missing / Unavailable Information (Nothing Fabricated)'}
            </div>
            <ul className="list-disc ps-5 space-y-0.5">
              {st.missingInformation.map((m, idx) => (
                <li key={idx}>{m}</li>
              ))}
            </ul>
          </div>
        )}

        {st && st.supportingRecords.length > 0 && (
          <div className="border-t border-slate-100 dark:border-slate-800 pt-3">
            <button
              type="button"
              onClick={() =>
                setExpandedRecords((prev) => ({ ...prev, [msg.id]: !prev[msg.id] }))
              }
              className="text-xs font-medium text-slate-700 dark:text-slate-300 inline-flex items-center gap-1 hover:underline"
            >
              {isExpanded ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
              {isAr
                ? `السجلات الداعمة (${st.supportingRecords.length})`
                : `Supporting Records (${st.supportingRecords.length})`}
            </button>
            {isExpanded && (
              <div className="mt-2 overflow-x-auto border border-slate-200 dark:border-slate-800 rounded-md">
                <table className="w-full text-xs text-start">
                  <thead className="bg-slate-50 dark:bg-slate-900 text-slate-500">
                    <tr>
                      <th className="py-2 px-3 text-start font-medium">{isAr ? 'المرجع' : 'Ref'}</th>
                      <th className="py-2 px-3 text-start font-medium">{isAr ? 'البند' : 'Record'}</th>
                      <th className="py-2 px-3 text-start font-medium">{isAr ? 'القيمة / الحالة' : 'Value / Status'}</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                    {st.supportingRecords.map((rec, i) => (
                      <tr key={i}>
                        <td className="py-2 px-3 font-mono text-[11px] text-slate-500 whitespace-nowrap">
                          {rec.refId || '—'}
                        </td>
                        <td className="py-2 px-3 text-slate-800 dark:text-slate-200">{rec.label}</td>
                        <td className="py-2 px-3 font-mono text-[11px] tabular-nums text-slate-600 dark:text-slate-300">
                          {rec.value}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        )}

        <div className="pt-2 border-t border-slate-100 dark:border-slate-800 flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-500">
          <div className="flex flex-wrap gap-x-3 gap-y-1">
            <span>
              <strong>{isAr ? 'الفترة:' : 'Period:'}</strong> {st?.reportingPeriod || data.period}
            </span>
            <span>
              <strong>{isAr ? 'تاريخ الحساب:' : 'Calc Date:'}</strong> {st?.calculationDate || msg.timestamp.slice(0, 10)}
            </span>
            {st?.relevantIndicator && (
              <span>
                <strong>{isAr ? 'المؤشر:' : 'Indicator:'}</strong> {st.relevantIndicator}
              </span>
            )}
            <span>
              <strong>{isAr ? 'النطاق:' : 'Scope:'}</strong> {msg.authorizedScopeSummary}
            </span>
          </div>
          {msg.tokenUsageSource && msg.tokenUsageSource !== 'unavailable' && (
            <span className="font-mono">
              Tokens: {(msg.inputTokens || 0) + (msg.outputTokens || 0)} ({msg.tokenUsageSource}) · Est. $
              {Number(msg.estimatedCostUsd || 0).toFixed(5)}
            </span>
          )}
        </div>
      </div>
    );
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4 pb-4 border-b border-slate-200 dark:border-slate-800">
        <div>
          <p className="text-xs text-slate-500">
            {t.layerAi} · {data.aiStatusBadge} · {data.period}
          </p>
          <p className="text-xs text-slate-500 mt-1">
            {isAr
              ? 'اختر سؤالاً من مكتبة الأسئلة الشائعة أو اطرح سؤالاً مخصصاً. تعتمد جميع الإجابات على البيانات الفعلية المصرح بها فقط.'
              : 'Browse curated risk FAQs or ask a custom question. Every answer is grounded strictly in authorized MeerSon records.'}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 print:hidden">
          <label className="text-[11px] text-slate-500 inline-flex items-center gap-1.5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-md px-2 h-9">
            <Shield className="w-3.5 h-3.5 text-slate-400" />
            <select
              value={data.activeActor.id}
              onChange={(e) => handleActorSwitch(e.target.value)}
              aria-label="Active User Role Scope"
              className="bg-transparent text-xs font-medium text-slate-800 dark:text-slate-100 focus:outline-none"
            >
              {data.users.map((u) => (
                <option key={u.id} value={u.id}>
                  {u.name} · {u.roleName} ({u.branchScope})
                </option>
              ))}
            </select>
          </label>

          <button
            type="button"
            onClick={() => onNavigate('ai-subscription')}
            className="h-9 px-3 rounded-md border border-slate-200 dark:border-slate-700 text-xs font-medium inline-flex items-center gap-1.5 hover:bg-slate-100 dark:hover:bg-slate-800"
          >
            <Sliders className="w-3.5 h-3.5" /> {t.navAiSub}
          </button>

          {data.activeActor.isAdmin && (
            <button
              type="button"
              onClick={() => setTab(tab === 'manage' ? 'assistant' : 'manage')}
              className={`h-9 px-3 rounded-md text-xs font-medium inline-flex items-center gap-1.5 border ${
                tab === 'manage'
                  ? 'bg-slate-900 dark:bg-sky-600 text-white border-slate-900 dark:border-sky-600'
                  : 'border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800'
              }`}
            >
              <HelpCircle className="w-3.5 h-3.5" />
              {tab === 'manage'
                ? isAr
                  ? 'العودة للمساعد'
                  : 'Back to Assistant'
                : isAr
                  ? 'إدارة الأسئلة الشائعة'
                  : 'Manage FAQs'}
            </button>
          )}
        </div>
      </div>

      {/* Availability Notice */}
      {aiUnavailable && (
        <div className="p-4 rounded-lg bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-900 text-xs text-amber-900 dark:text-amber-200 flex flex-wrap items-center justify-between gap-2">
          <span>
            {isAr
              ? `حالة الذكاء الاصطناعي: ${data.aiStatusBadge}. لن تُرسل أي طلبات API مدفوعة، وتستمر الإرشادات الفورية المبنية على البيانات الحقيقية وسجل المحادثات في العمل.`
              : `AI status is "${data.aiStatusBadge}". No paid API calls will be submitted. Instant verified FAQ guidance, existing conversations, and all core risk modules remain fully operational.`}
          </span>
          <button
            type="button"
            onClick={() => onNavigate('ai-subscription')}
            className="underline font-medium"
          >
            {isAr ? 'مراجعة الإعدادات' : 'Review Provider Settings'}
          </button>
        </div>
      )}

      {/* Contextual preset banner */}
      {contextPreset && tab === 'assistant' && (
        <div className="px-4 py-2.5 rounded-md border border-sky-200 dark:border-sky-900 bg-sky-50/70 dark:bg-sky-950/20 text-xs text-sky-900 dark:text-sky-200 flex items-center justify-between gap-3">
          <span>
            {isAr
              ? `سياق الوحدة: ${contextPreset.sourceLabelAr} — تم تصفية الأسئلة الشائعة ذات الصلة تلقائياً.`
              : `Module context: ${contextPreset.sourceLabelEn} — displaying relevant FAQs and scoped data.`}
          </span>
          {onClearPreset && (
            <button
              type="button"
              onClick={() => {
                setSelectedCategory('all');
                onClearPreset();
              }}
              className="inline-flex items-center gap-1 hover:underline shrink-0"
            >
              <X className="w-3.5 h-3.5" /> {isAr ? 'عرض الكل' : 'All Modules'}
            </button>
          )}
        </div>
      )}

      {tab === 'manage' && data.activeActor.isAdmin ? (
        /* ---------- Admin FAQ Manager ---------- */
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <form
            onSubmit={saveFaq}
            className="lg:col-span-4 bg-white dark:bg-[#0F172A] border border-slate-200 dark:border-slate-800 rounded-lg p-5 space-y-4 h-fit"
          >
            <h3 className="text-sm font-semibold">
              {editingFaqId
                ? isAr
                  ? 'تعديل سؤال شائع'
                  : 'Edit FAQ Question'
                : isAr
                  ? 'إضافة سؤال شائع جديد'
                  : 'Add New FAQ Question'}
            </h3>

            <div>
              <label className="text-xs text-slate-500 block mb-1">{isAr ? 'الوحدة / الفئة' : 'Category'}</label>
              <select
                value={faqForm.category}
                onChange={(e) => setFaqForm({ ...faqForm, category: e.target.value as FaqCategoryId })}
                className="w-full h-9 px-2.5 text-xs rounded border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900"
              >
                {data.faqCategories.map((c) => (
                  <option key={c.id} value={c.id}>
                    {isAr ? c.labelAr : c.labelEn}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="text-xs text-slate-500 block mb-1">{isAr ? 'السؤال بالإنجليزية' : 'Question (English)'}</label>
              <textarea
                rows={2}
                value={faqForm.questionEn}
                onChange={(e) => setFaqForm({ ...faqForm, questionEn: e.target.value })}
                className="w-full p-2.5 text-xs rounded border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900"
              />
            </div>

            <div>
              <label className="text-xs text-slate-500 block mb-1">{isAr ? 'السؤال بالعربية' : 'Question (Arabic)'}</label>
              <textarea
                rows={2}
                dir="rtl"
                value={faqForm.questionAr}
                onChange={(e) => setFaqForm({ ...faqForm, questionAr: e.target.value })}
                className="w-full p-2.5 text-xs rounded border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900"
              />
            </div>

            <div className="flex items-center justify-between gap-3">
              <label className="text-xs text-slate-500 flex items-center gap-2">
                {isAr ? 'الترتيب:' : 'Order:'}
                <input
                  type="number"
                  min={1}
                  value={faqForm.displayOrder}
                  onChange={(e) => setFaqForm({ ...faqForm, displayOrder: Number(e.target.value) || 1 })}
                  className="w-16 h-8 px-2 text-xs rounded border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900"
                />
              </label>
              <label className="text-xs inline-flex items-center gap-2">
                <input
                  type="checkbox"
                  checked={faqForm.active}
                  onChange={(e) => setFaqForm({ ...faqForm, active: e.target.checked })}
                />
                {isAr ? 'نشط' : 'Active'}
              </label>
            </div>

            {faqMsg && <p className="text-xs text-sky-700 dark:text-sky-300">{faqMsg}</p>}

            <div className="flex gap-2">
              <button
                type="submit"
                disabled={faqSaving}
                className="flex-1 h-9 rounded-md bg-slate-900 dark:bg-sky-600 text-white text-xs font-medium inline-flex items-center justify-center gap-1.5"
              >
                <Plus className="w-3.5 h-3.5" />
                {editingFaqId ? (isAr ? 'حفظ التعديل' : 'Update FAQ') : isAr ? 'إضافة سؤال' : 'Add FAQ'}
              </button>
              {editingFaqId && (
                <button
                  type="button"
                  onClick={resetFaqForm}
                  className="h-9 px-3 rounded-md border border-slate-200 dark:border-slate-700 text-xs"
                >
                  {t.cancel}
                </button>
              )}
            </div>
          </form>

          <div className="lg:col-span-8 bg-white dark:bg-[#0F172A] border border-slate-200 dark:border-slate-800 rounded-lg p-5 space-y-3">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-semibold">
                {isAr
                  ? `قائمة الأسئلة الشائعة (${data.faqItems.length})`
                  : `FAQ Library (${data.faqItems.length} Questions)`}
              </h3>
              <span className="text-[11px] text-slate-500">
                {isAr ? 'التغييرات محفوظة فوراً في سجل التدقيق' : 'All changes logged to Audit Trail'}
              </span>
            </div>
            <div className="divide-y divide-slate-100 dark:divide-slate-800 max-h-[600px] overflow-y-auto">
              {[...data.faqItems]
                .sort((a, b) => a.displayOrder - b.displayOrder)
                .map((item) => (
                  <div key={item.id} className="py-3 flex flex-wrap items-start justify-between gap-3">
                    <div className="min-w-0 flex-1">
                      <div className="text-[11px] font-mono text-slate-400">
                        #{item.displayOrder} · {categoryLabel(item.category)} · {item.active ? 'Active' : 'Inactive'}
                      </div>
                      <div className="text-xs font-medium text-slate-800 dark:text-slate-100 mt-0.5">
                        {item.questionEn}
                      </div>
                      <div className="text-xs text-slate-500 mt-0.5" dir="rtl">
                        {item.questionAr}
                      </div>
                    </div>
                    <div className="flex items-center gap-1.5 shrink-0">
                      <button
                        type="button"
                        onClick={() => toggleFaqActive(item)}
                        className="h-7 px-2 rounded border border-slate-200 dark:border-slate-700 text-[11px]"
                      >
                        {item.active ? (isAr ? 'تعطيل' : 'Disable') : isAr ? 'تفعيل' : 'Activate'}
                      </button>
                      <button
                        type="button"
                        onClick={() => startEditFaq(item)}
                        className="h-7 w-7 rounded border border-slate-200 dark:border-slate-700 inline-flex items-center justify-center hover:bg-slate-50 dark:hover:bg-slate-800"
                        title="Edit"
                      >
                        <Edit3 className="w-3 h-3" />
                      </button>
                      <button
                        type="button"
                        onClick={() => removeFaq(item.id)}
                        className="h-7 w-7 rounded border border-slate-200 dark:border-slate-700 text-red-600 inline-flex items-center justify-center hover:bg-red-50 dark:hover:bg-red-950/30"
                        title="Delete"
                      >
                        <Trash2 className="w-3 h-3" />
                      </button>
                    </div>
                  </div>
                ))}
            </div>
          </div>
        </div>
      ) : (
        /* ---------- Main Assistant Workspace ---------- */
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          {/* Left: Conversation History */}
          <aside className="lg:col-span-3 space-y-3 print:hidden">
            <button
              type="button"
              onClick={handleNewConversation}
              className="w-full h-10 px-3 rounded-md bg-slate-900 dark:bg-sky-600 text-white text-xs font-medium inline-flex items-center justify-center gap-1.5 hover:opacity-95"
            >
              <MessageSquarePlus className="w-4 h-4" />
              {isAr ? 'محادثة جديدة' : 'New Conversation'}
            </button>

            <div className="bg-white dark:bg-[#0F172A] border border-slate-200 dark:border-slate-800 rounded-lg p-3 space-y-2">
              <div className="flex items-center justify-between px-1">
                <h3 className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                  {isAr
                    ? `سجل المحادثات (${data.aiConversations.length})`
                    : `Conversations (${data.aiConversations.length})`}
                </h3>
                <span className="text-[10px] font-mono text-slate-400">
                  {data.aiSubscription.recordHistoryRetentionDays}d
                </span>
              </div>

              <div className="space-y-1.5 max-h-[520px] overflow-y-auto">
                {data.aiConversations.length === 0 ? (
                  <p className="text-xs text-slate-400 px-1 py-4 text-center">
                    {isAr ? 'لا توجد محادثات محفوظة بعد.' : 'No saved conversations yet.'}
                  </p>
                ) : (
                  data.aiConversations.map((c) => {
                    const isSelected = c.id === activeConvId;
                    return (
                      <div
                        key={c.id}
                        className={`p-2.5 rounded-md border text-xs transition-colors ${
                          isSelected
                            ? 'border-slate-900 dark:border-sky-500 bg-slate-50 dark:bg-slate-800/70'
                            : 'border-slate-200 dark:border-slate-800 hover:bg-slate-50 dark:hover:bg-slate-800/30'
                        }`}
                      >
                        <button
                          type="button"
                          onClick={() => {
                            setActiveConvId(c.id);
                            setTimeout(() => {
                              questionInputRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' });
                              questionInputRef.current?.focus();
                            }, 60);
                          }}
                          className="w-full text-start"
                        >
                          <div className="font-medium text-slate-800 dark:text-slate-100 truncate">
                            {c.title}
                          </div>
                          <div className="text-[10px] font-mono text-slate-400 mt-1 flex items-center justify-between gap-1">
                            <span>{categoryLabel(c.category)}</span>
                            <span>{c.updatedAt.slice(0, 10)}</span>
                          </div>
                        </button>
                        <div className="flex items-center justify-between mt-1.5 pt-1.5 border-t border-slate-100 dark:border-slate-800">
                          <span className="text-[10px] text-slate-400">
                            {c.messages.length} {isAr ? 'رسائل' : 'msgs'}
                          </span>
                          {confirmDeleteConvId === c.id ? (
                            <div className="flex items-center gap-1 text-[10px]">
                              <button
                                type="button"
                                onClick={() => handleDeleteConversation(c.id)}
                                className="text-red-600 font-semibold hover:underline"
                              >
                                {isAr ? 'تأكيد' : 'Confirm'}
                              </button>
                              <button
                                type="button"
                                onClick={() => setConfirmDeleteConvId(null)}
                                className="text-slate-400 hover:underline"
                              >
                                {isAr ? 'إلغاء' : 'Cancel'}
                              </button>
                            </div>
                          ) : (
                            <button
                              type="button"
                              onClick={() => setConfirmDeleteConvId(c.id)}
                              className="text-slate-400 hover:text-red-600"
                              title="Delete conversation"
                            >
                              <Trash2 className="w-3 h-3" />
                            </button>
                          )}
                        </div>
                      </div>
                    );
                  })
                )}
              </div>
            </div>
          </aside>

          {/* Right: FAQ Library + Custom Input + Conversation Thread */}
          <div className="lg:col-span-9 space-y-5 min-w-0">
            {/* FAQ Browser */}
            <div className="bg-white dark:bg-[#0F172A] border border-slate-200 dark:border-slate-800 rounded-lg p-5 space-y-4 print:hidden">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div>
                  <h3 className="text-sm font-semibold">
                    {isAr ? 'الأسئلة الشائعة (FAQ)' : 'Frequently Asked Questions'}
                  </h3>
                  <p className="text-[11px] text-slate-500">
                    {isAr
                      ? 'اضغط على أي سؤال للحصول على تحليل فوري من البيانات الحقيقية أو باستخدام مزود الذكاء الاصطناعي.'
                      : 'Click any question for an AI-assisted answer or instant verified data guidance (zero API).'}
                  </p>
                </div>
                <div className="relative w-full sm:w-64">
                  <Search className="w-3.5 h-3.5 text-slate-400 absolute start-2.5 top-2.5" />
                  <input
                    value={faqSearch}
                    onChange={(e) => setFaqSearch(e.target.value)}
                    placeholder={isAr ? 'ابحث في الأسئلة الشائعة...' : 'Search FAQ...'}
                    className="w-full h-8 ps-8 pe-3 text-xs rounded-md border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900"
                  />
                </div>
              </div>

              {/* Category Tabs */}
              <div className="flex flex-wrap gap-1.5">
                <button
                  type="button"
                  onClick={() => setSelectedCategory('all')}
                  className={`h-7 px-2.5 rounded text-[11px] font-medium border transition-colors ${
                    selectedCategory === 'all'
                      ? 'bg-slate-900 dark:bg-sky-600 text-white border-slate-900 dark:border-sky-600'
                      : 'border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800'
                  }`}
                >
                  {categoryLabel('all')}
                </button>
                {data.faqCategories.map((c) => (
                  <button
                    key={c.id}
                    type="button"
                    onClick={() => setSelectedCategory(c.id)}
                    className={`h-7 px-2.5 rounded text-[11px] font-medium border transition-colors ${
                      selectedCategory === c.id
                        ? 'bg-slate-900 dark:bg-sky-600 text-white border-slate-900 dark:border-sky-600'
                        : 'border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800'
                    }`}
                  >
                    {isAr ? c.labelAr : c.labelEn}
                  </button>
                ))}
              </div>

              {/* FAQ Grid */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-2 max-h-[260px] overflow-y-auto pe-1">
                {filteredFaqs.length === 0 ? (
                  <p className="text-xs text-slate-400 col-span-2 py-4 text-center">
                    {isAr ? 'لا توجد أسئلة مطابقة لبحثك.' : 'No FAQ items match your search.'}
                  </p>
                ) : (
                  filteredFaqs.map((faq) => {
                    const text = isAr ? faq.questionAr : faq.questionEn;
                    return (
                      <div
                        key={faq.id}
                        className="p-2.5 rounded-md border border-slate-200 dark:border-slate-800 hover:border-slate-300 dark:hover:border-slate-700 flex flex-col justify-between gap-2"
                      >
                        <button
                          type="button"
                          disabled={loading}
                          onClick={() =>
                            handleAsk({
                              queryText: text,
                              category: faq.category,
                              faqId: faq.id,
                              useOfflineOnly: aiUnavailable,
                            })
                          }
                          className="text-start text-xs text-slate-800 dark:text-slate-100 hover:text-sky-700 dark:hover:text-sky-300 font-medium leading-snug"
                        >
                          {text}
                        </button>
                        <div className="flex items-center justify-between text-[10px] text-slate-400">
                          <span>{categoryLabel(faq.category)}</span>
                          <button
                            type="button"
                            disabled={loading}
                            onClick={() =>
                              handleAsk({
                                queryText: text,
                                category: faq.category,
                                faqId: faq.id,
                                useOfflineOnly: true,
                              })
                            }
                            className="inline-flex items-center gap-1 hover:text-slate-700 dark:hover:text-slate-200"
                          >
                            <FileText className="w-2.5 h-2.5" />
                            {isAr ? 'بيانات فورية' : 'Instant Data'}
                          </button>
                        </div>
                      </div>
                    );
                  })
                )}
              </div>

              {/* Custom Question Input */}
              <div className="pt-3 border-t border-slate-100 dark:border-slate-800 space-y-2">
                <label className="text-xs font-medium text-slate-700 dark:text-slate-200 block">
                  {isAr ? 'اطرح سؤالاً غير مدرج أعلاه...' : 'Ask a question not listed above...'}
                </label>
                <div className="flex flex-col sm:flex-row gap-2">
                  <input
                    ref={questionInputRef}
                    type="text"
                    value={customQuery}
                    onChange={(e) => setCustomQuery(e.target.value)}
                    onKeyDown={(e) =>
                      e.key === 'Enter' &&
                      customQuery.trim() &&
                      handleAsk({ queryText: customQuery, useOfflineOnly: aiUnavailable })
                    }
                    placeholder={
                      isAr
                        ? 'اكتب أي سؤال حول المخاطر أو الائتمان أو الالتزام أو الموارد البشرية...'
                        : 'Ask a question not listed above...'
                    }
                    className="flex-1 h-10 px-3 text-xs rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 caret-sky-600 focus:outline-none focus:ring-2 focus:ring-sky-500/40 focus:border-sky-500"
                  />
                  <button
                    type="button"
                    disabled={loading || !customQuery.trim()}
                    onClick={() => handleAsk({ queryText: customQuery, useOfflineOnly: false })}
                    className="h-10 px-4 rounded-md bg-slate-900 dark:bg-sky-600 text-white text-xs font-medium inline-flex items-center justify-center gap-1.5 disabled:opacity-50 whitespace-nowrap"
                  >
                    <Send className="w-3.5 h-3.5" />
                    {loading ? (isAr ? 'جاري التحليل...' : 'Analyzing...') : isAr ? 'اسأل AI' : 'Ask AI'}
                  </button>
                  <button
                    type="button"
                    disabled={loading || !customQuery.trim()}
                    onClick={() => handleAsk({ queryText: customQuery, useOfflineOnly: true })}
                    className="h-10 px-3 rounded-md border border-slate-200 dark:border-slate-700 text-xs font-medium hover:bg-slate-50 dark:hover:bg-slate-800 disabled:opacity-50 whitespace-nowrap"
                  >
                    {isAr ? 'بيانات فقط' : 'Data Only'}
                  </button>
                </div>
                {error && <p className="text-xs text-red-600 dark:text-red-400">{error}</p>}
              </div>
            </div>

            {/* Active Conversation Thread */}
            <div className="space-y-4">
              {activeConversation && activeConversation.messages.length > 0 ? (
                <>
                  <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500">
                    <span className="font-medium text-slate-800 dark:text-slate-100">
                      {activeConversation.title}
                    </span>
                    <span className="font-mono text-[11px]">
                      {activeConversation.createdByName} · {activeConversation.branchScope} ·{' '}
                      {activeConversation.updatedAt.slice(0, 16).replace('T', ' ')}
                    </span>
                  </div>
                  {activeConversation.messages.map((msg) =>
                    msg.role === 'user' ? (
                      <div key={msg.id} className="flex justify-end">
                        <div className="max-w-2xl bg-slate-900 dark:bg-sky-600 text-white rounded-lg px-4 py-2.5 text-xs leading-relaxed">
                          <div className="text-[10px] opacity-75 mb-0.5 font-mono">
                            {categoryLabel(msg.category)} · {msg.timestamp.slice(11, 16)}
                          </div>
                          {msg.text}
                        </div>
                      </div>
                    ) : (
                      <div key={msg.id}>{renderStructuredAnswer(msg)}</div>
                    )
                  )}
                </>
              ) : (
                <div className="bg-white dark:bg-[#0F172A] border border-slate-200 dark:border-slate-800 rounded-lg p-10 text-center space-y-2">
                  <Bot className="w-7 h-7 text-sky-600 dark:text-sky-400 mx-auto" />
                  <h4 className="text-sm font-semibold">
                    {isAr
                      ? 'مرحباً بك في المساعد الذكي لإدارة المخاطر'
                      : 'Welcome to the AI Risk Assistant'}
                  </h4>
                  <p className="text-xs text-slate-500 max-w-md mx-auto">
                    {isAr
                      ? 'اختر أي سؤال من قائمة الأسئلة الشائعة أعلاه أو اكتب سؤالك المخصص. سيتم تطبيق صلاحيات الدور والفرع تلقائياً.'
                      : 'Select any FAQ question above or type your own question. Your role and branch access restrictions are automatically enforced on the server.'}
                  </p>
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
