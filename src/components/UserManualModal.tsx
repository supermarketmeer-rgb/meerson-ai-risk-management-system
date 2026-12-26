import React, { useEffect, useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  ArrowLeft,
  ArrowRight,
  BookOpen,
  ExternalLink,
  Printer,
  Search,
  X,
} from 'lucide-react';
import type { Language } from '../types';
import type { NavSection } from '../i18n';

interface ManualSection {
  id: string;
  num: string;
  navTarget?: NavSection;
  titleAr: string;
  titleEn: string;
  summaryAr: string;
  summaryEn: string;
  stepsAr: string[];
  stepsEn: string[];
  tipsAr: string[];
  tipsEn: string[];
}

const MANUAL_SECTIONS: ManualSection[] = [
  {
    id: 'overview',
    num: '01',
    navTarget: 'dashboard',
    titleAr: 'نظرة عامة والبدء السريع',
    titleEn: 'Overview & Quick Start',
    summaryAr:
      'منصة ميرسون هي نظام متكامل لإدارة مخاطر التمويل الأصغر يعمل بثلاثة محركات مستقلة: المحرك أ (حسابات حتمية للمخاطر و PAR والمالية والموارد البشرية)، المحرك ب (تحليلات وقواعد كشف الشذوذ وجودة البيانات)، والمحرك ج (ذكاء اصطناعي اختياري).',
    summaryEn:
      'MeerSon is an enterprise microfinance risk platform powered by three independent engines: Engine A (deterministic risk, PAR, financial, and HR calculations), Engine B (rule-based analytics, anomalies, and data quality), and Engine C (optional AI intelligence).',
    stepsAr: [
      'استخدم القائمة الجانبية للتنقل بين وحدات الإشراف، البيانات والائتمان، الحوكمة، والنظام.',
      'اختر فترة التقرير (مثل 2026-12) من الشريط العلوي لتحديث جميع المؤشرات والرسوم تلقائياً.',
      'بدّل العملة الفورية بين الدينار العراقي (IQD) والدولار الأمريكي (USD) من زر العملة في الشريط العلوي.',
      'بدّل اللغة (العربية / English) والمظهر (فاتح / داكن) من نفس الشريط العلوي.',
    ],
    stepsEn: [
      'Use the left sidebar to navigate between Oversight, Data & Credit, Governance, and System modules.',
      'Select the reporting period (e.g., 2026-12) from the top bar to refresh all metrics and charts.',
      'Switch display currency instantaneously between Iraqi Dinar (IQD) and US Dollar (USD) from the top bar.',
      'Toggle language (Arabic RTL / English LTR) and Light/Dark theme from the header toolbar.',
    ],
    tipsAr: [
      'جميع الحسابات الأساسية والتقارير والاستيراد والمطابقة تعمل بالكامل حتى عند تعطيل الذكاء الاصطناعي.',
    ],
    tipsEn: [
      'All core calculations, imports, reconciliations, dashboards, and reports work 100% even with AI disabled.',
    ],
  },
  {
    id: 'dashboard',
    num: '02',
    navTarget: 'dashboard',
    titleAr: 'لوحة الإدارة التنفيذية',
    titleEn: 'Executive Dashboard',
    summaryAr:
      'عرض موجز لصحة المخاطر على مستوى المؤسسة يشمل مؤشرات الأداء الرئيسية، مقارنة الفروع، وتطور PAR 30 ونسبة التحصيل والمخاطر الحرجة.',
    summaryEn:
      'Executive overview of institutional risk posture featuring KPI cards, branch comparisons, PAR 30 trends, collection rates, and critical risk summaries.',
    stepsAr: [
      'استخدم مرشحات الفرع والفئة أعلى اللوحة لتضييق نطاق العرض.',
      'راجع بطاقات إجمالي المخاطر، حجم المحفظة (بالدينار والدولار)، PAR 30، نسبة التحصيل، وانحراف الموازنة.',
      'اضغط على "اسأل AI" لفتح المساعد الذكي بسياق اللوحة التنفيذية مباشرة.',
    ],
    stepsEn: [
      'Use the Branch and Category filters at the top to narrow the dashboard view.',
      'Review KPI cards for Registered Risks, Portfolio Exposure (IQD & USD), PAR 30, Collection Rate, and Budget Variance.',
      'Click "Ask AI" to launch the AI Risk Assistant pre-loaded with executive context.',
    ],
    tipsAr: ['مرر المؤشر على أي مبلغ مالي في الجداول لعرض القيمة المزدوجة بالدينار والدولار.'],
    tipsEn: ['Hover over monetary cells in tables to inspect the dual IQD/USD tooltip value.'],
  },
  {
    id: 'risks',
    num: '03',
    navTarget: 'risks',
    titleAr: 'سجل المخاطر',
    titleEn: 'Risk Register',
    summaryAr:
      'قاعدة بيانات موحدة لتسجيل وتقييم ومتابعة جميع مخاطر المؤسسة (ائتمانية، تشغيلية، مالية، التزام، موارد بشرية، تقنية معلومات، استمرارية أعمال).',
    summaryEn:
      'Central register for logging, scoring, tracking, and governing enterprise risks across Credit, Operational, Financial, Compliance, HR, IT, and BCP.',
    stepsAr: [
      'اضغط على "تسجيل خطر" لإضافة خطر جديد مع تحديد الاحتمالية (1–5) والأثر (1–5) وفعالية الضوابط.',
      'يحسب المحرك أ تلقائياً الدرجة الكامنة والمتبقية ومستوى الخطر (منخفض، متوسط، عالي، حرج).',
      'انقر على أي خطر لعرض تفاصيله وتغيير حالته أو ربطه بالإجراءات والحوادث.',
      'صدّر السجل الكامل إلى ملف Excel عبر زر "تصدير إكسل".',
    ],
    stepsEn: [
      'Click "Register Risk" to add a risk with Likelihood (1–5), Impact (1–5), and Control Effectiveness.',
      'Engine A automatically computes inherent/residual scores and severity levels.',
      'Click any row to open details, update lifecycle status, or review linked controls and actions.',
      'Export the full register to Excel using "Export Excel".',
    ],
    tipsAr: ['تُحفظ كل تعديلات المخاطر في سجل التدقيق غير القابل للتعديل.'],
    tipsEn: ['Every risk addition or status change is automatically recorded in the audit log.'],
  },
  {
    id: 'heatmap',
    num: '04',
    navTarget: 'heatmap',
    titleAr: 'خريطة المخاطر الحرارية (5×5)',
    titleEn: 'Risk Heat Map (5×5)',
    summaryAr:
      'تمثيل بصري تفاعلي لتوزيع المخاطر وفق مصفوفة الاحتمالية × الأثر مع إمكانية التبديل بين المخاطر الكامنة والمتبقية.',
    summaryEn:
      'Interactive 5×5 likelihood-by-impact matrix allowing instant comparison between Inherent Risk and Residual Risk exposure.',
    stepsAr: [
      'بدّل بين "المخاطر الكامنة" و"المخاطر المتبقية" لرؤية أثر الضوابط الرقابية.',
      'استخدم فلتر الفرع لعرض تعرض فرع محدد.',
      'انقر على أي خلية في المصفوفة لعرض قائمة المخاطر الواقعة ضمنها.',
    ],
    stepsEn: [
      'Toggle between Inherent Risk and Residual Risk to evaluate control reduction.',
      'Filter by branch to inspect localized exposure clusters.',
      'Click any matrix cell to list the exact risks mapped to that score.',
    ],
    tipsAr: ['يمكن تعديل حدود الألوان (منخفض/متوسط/عالي/حرج) من صفحة الإعدادات والمحركات.'],
    tipsEn: ['Matrix thresholds (Low/Moderate/High/Critical) are configurable in Settings & Engines.'],
  },
  {
    id: 'credit',
    num: '05',
    navTarget: 'credit',
    titleAr: 'مخاطر الائتمان و PAR',
    titleEn: 'Credit Risk & PAR',
    summaryAr:
      'تحليل تفصيلي لمحفظة القروض المستوردة يشمل شرائح المحفظة المعرضة للخطر (PAR 1, 7, 30, 60, 90)، نسب التحصيل، التركز القطاعي، وأداء الفروع ومسؤولي القروض.',
    summaryEn:
      'Deterministic loan portfolio analytics covering PAR 1/7/30/60/90 aging buckets, collection ratios, borrower concentration, branch exposure, and officer performance.',
    stepsAr: [
      'راجع جدول شرائح PAR مقارنةً بالحدود المعتمدة (تُلون التجاوزات بالأحمر تلقائياً).',
      'بدّل العملة بين IQD وUSD لمراجعة إجمالي التعرض والمتأخرات وأرصدة مسؤولي القروض.',
      'صدّر محفظة القروض إلى Excel أو اضغط "اسأل AI عن مخاطر الائتمان" للتحليل.',
    ],
    stepsEn: [
      'Review the PAR aging table against approved policy thresholds (breaches highlight in red).',
      'Switch between IQD and USD to inspect exposure, overdue balances, and loan officer portfolios.',
      'Export loan records to Excel or click "Ask AI about Credit Risk" for guided interpretation.',
    ],
    tipsAr: ['لا يقوم النظام بأي موافقات أو رفض ائتماني آلي؛ التحليلات استشارية فقط.'],
    tipsEn: ['All credit outputs are advisory analytics only—no automated loan decisions are executed.'],
  },
  {
    id: 'external-import',
    num: '06',
    navTarget: 'external-import',
    titleAr: 'استيراد البيانات الخارجية وإدارتها',
    titleEn: 'External Data Import & Management',
    summaryAr:
      'بوابة متكاملة لاستيراد بيانات الموارد البشرية (HRIS)، المحاسبة، ومحفظة القروض من ملفات XLSX أو XLS أو CSV قبل توفر الربط البرمجي (API)، مع حفظ القوالب وسجل الإصدارات ومطابقة البيانات.',
    summaryEn:
      'Dedicated hub for importing HRIS, Accounting, and Loan Management spreadsheets (XLSX/XLS/CSV) prior to API readiness, with templates, batch versioning, and reconciliation.',
    stepsAr: [
      'في تبويب "استيراد إكسل الديناميكي": اختر نوع البيانات والفترة، ارفع الملف، واختر ورقة العمل.',
      'راجع المطابقة التلقائية للأعمدة (يدعم العربية والإنجليزية) وعدّل أي عمود يدوياً عند الحاجة.',
      'شغّل التحقق لاكتشاف الحقول الناقصة والسجلات المكررة وغير المتسقة ثم اعتمد الاستيراد.',
      'استخدم تبويب "مطابقة البيانات" لمقارنة فترتين أو مراجعة إجماليات المراقبة.',
      'استخدم تبويب "إدارة مصادر البيانات" لتبديل طريقة المصدر مستقبلاً إلى REST API دون تعديل الكود.',
    ],
    stepsEn: [
      'In Dynamic Excel Import: pick category and period, upload XLSX/XLS/CSV, and choose the worksheet.',
      'Review fuzzy Arabic/English auto-mapping and adjust any column mapping manually.',
      'Run validation to inspect missing required fields, duplicates, and inconsistencies before committing.',
      'Use Data Reconciliation to compare two periods or validate HR/financial control totals.',
      'Use Data Source Management to switch methods to REST API later without code changes.',
    ],
    tipsAr: ['لا يحذف الاستيراد الجديد الفترات التاريخية تلقائياً إلا عند اختيار سياسة "استبدال الفترة".'],
    tipsEn: ['Previous reporting periods are preserved historically unless "Replace Period" is explicitly selected.'],
  },
  {
    id: 'operations',
    num: '07',
    navTarget: 'operations',
    titleAr: 'الحوادث والمؤشرات (KRI) وخطط المعالجة',
    titleEn: 'KRIs, Incidents & Action Plans',
    summaryAr:
      'إدارة مؤشرات المخاطر الرئيسية (أخضر/أصفر/أحمر)، تسجيل وتتبع الحوادث التشغيلية والتقنية، ومتابعة خطط العمل التصحيحية والوقائية وتواريخ استحقاقها.',
    summaryEn:
      'Tracks Green/Amber/Red Key Risk Indicators, operational/IT incident workflows, and preventive/corrective mitigation action plans with due dates.',
    stepsAr: [
      'انتقل بين تبويبات: المؤشرات (KRI)، الحوادث، وخطط العمل.',
      'سجّل حادثاً جديداً مع تحديد السبب الجذري، الأثر المالي، والإجراء الفوري.',
      'راقب الخطط المتأخرة واستخدم زر "اسأل AI" للتصعيد والتحليل.',
    ],
    stepsEn: [
      'Switch between KRI, Incidents, and Action Plans tabs.',
      'Log new incidents with root cause, financial impact, and immediate containment steps.',
      'Monitor overdue actions and click the contextual Ask AI button for remediation insights.',
    ],
    tipsAr: ['تُحدَّث مؤشرات PAR ونسبة التحصيل ودوران الموظفين وعدد الحوادث تلقائياً بعد كل استيراد.'],
    tipsEn: ['Calculated KRIs automatically recompute after every data import or settings change.'],
  },
  {
    id: 'governance',
    num: '08',
    navTarget: 'governance',
    titleAr: 'الضوابط والالتزام والتدقيق واستمرارية الأعمال',
    titleEn: 'Controls, Compliance, Audit & BCP',
    summaryAr:
      'متابعة اختبارات فعالية الضوابط الداخلية، متطلبات الالتزام التنظيمي (مثل KYC/AML)، ملاحظات التدقيق الداخلي، وخطط استمرارية الأعمال (BCP).',
    summaryEn:
      'Governs internal control testing, regulatory compliance tracking (KYC/AML), internal audit findings, and Business Continuity Plans (RTO/RPO).',
    stepsAr: [
      'راجع الضوابط التي سجلت "فشل" أو "فعالية جزئية" لمعالجتها فوراً.',
      'تأكد من إغلاق ملاحظات التدقيق الحرجة والمتأخرة.',
      'استخدم زر "اسأل AI" داخل كل تبويب للحصول على ملخص مخصص للالتزام أو التدقيق أو تقنية المعلومات.',
    ],
    stepsEn: [
      'Review controls marked "Fail" or "Partially Effective" to prioritize remediation.',
      'Track open and overdue internal audit findings through verification.',
      'Use the tab-aware Ask AI button for Compliance, Controls & Audit, or IT Continuity questions.',
    ],
    tipsAr: ['الروابط المرجعية تربط كل ضابط وملاحظة تدقيق بالخطر المقابل في سجل المخاطر.'],
    tipsEn: ['Reference IDs cross-link controls and audit findings directly back to registered risks.'],
  },
  {
    id: 'ai',
    num: '09',
    navTarget: 'ai',
    titleAr: 'المساعد الذكي لإدارة المخاطر (FAQ والمحادثات)',
    titleEn: 'AI Risk Assistant & FAQ Library',
    summaryAr:
      'مساعد تفاعلي ثنائي اللغة يضم 8 فئات رئيسية (37 سؤالاً جاهزاً قابلاً للإدارة)، بحثاً فورياً، حقل سؤال مخصص، سجل محادثات، وتصديراً إلى Excel وPDF.',
    summaryEn:
      'Bilingual interactive assistant with 8 categorized FAQ groups (37 editable questions), instant search, custom questions, conversation history, and Excel/PDF export.',
    stepsAr: [
      'ابحث في مكتبة الأسئلة الشائعة أو اختر فئة (المخاطر العامة، الائتمان، التشغيلية، المالية، الالتزام، HR، IT، المعالجة والتدقيق).',
      'انقر على أي سؤال للحصول على تحليل من الذكاء الاصطناعي أو اضغط "بيانات فورية" للحصول على إجابة حتمية دون استدعاء API.',
      'اكتب أي سؤال خاص في حقل "اطرح سؤالاً غير مدرج أعلاه..." ثم اضغط "اسأل AI" أو "بيانات فقط".',
      'تُعرض الإجابة مقسمة بوضوح إلى: بيانات موثقة، مقارنات تاريخية، تفسيرات تحليلية، توقعات، توصيات، ومعلومات مفقودة.',
      'للمسؤولين فقط: اضغط "إدارة الأسئلة الشائعة" لإضافة أو تعديل أو ترجمة أو تعطيل أو حذف الأسئلة.',
    ],
    stepsEn: [
      'Search FAQs or filter by any of the 8 risk modules (General, Credit, Operational, Financial, Compliance, HR, IT, Treatment & Audit).',
      'Click a question for AI-assisted analysis, or click "Instant Data" for zero-API deterministic guidance.',
      'Type custom queries in "Ask a question not listed above..." and choose "Ask AI" or "Data Only".',
      'Answers clearly separate Verified Facts, Historical Comparisons, Interpretations, Predictions, Recommended Actions, and Missing Information.',
      'Administrators can click "Manage FAQs" to add, edit, translate, toggle, reorder, or delete questions.',
    ],
    tipsAr: [
      'يطبق المساعد صلاحيات المستخدم ونطاق الفرع على الخادم؛ مدير الفرع يرى بيانات فرعه فقط ولا يطّلع على إجماليات الرواتب.',
      'عند نفاد الميزانية أو تعطيل AI لا تُرسل أي طلبات مدفوعة وتستمر الإرشادات الفورية وسجل المحادثات.',
    ],
    tipsEn: [
      'Server-side RBAC restricts Branch Managers to their own branch data and hides aggregate payroll totals.',
      'When AI is disabled or hits a budget cap, zero paid requests are sent and instant verified guidance remains active.',
    ],
  },
  {
    id: 'ai-subscription',
    num: '10',
    navTarget: 'ai-subscription',
    titleAr: 'إدارة اشتراك ومزودي الذكاء الاصطناعي',
    titleEn: 'AI Subscription & Provider Settings',
    summaryAr:
      'تحكم كامل بمزودي AI (Google Gemini، OpenAI، Anthropic Claude، REST متوافق، أو Ollama المحلي)، حدود الميزانية الشهرية واليومية، بوابات الخصوصية، وسجل تدقيق AI.',
    summaryEn:
      'Configures modular AI adapters (Gemini, OpenAI, Anthropic, Compatible REST, Local Ollama), operating modes, budget/usage hard stops, privacy masking, and AI audit logs.',
    stepsAr: [
      'اختر وضع التشغيل: سحابي (Cloud AI)، محلي (Local AI)، أو معطل (Disabled).',
      'فعّل أو عطّل الذكاء الاصطناعي لكل وحدة بشكل مستقل وتحكم بمنع إرسال البيانات للسحابة.',
      'اضبط حدود الميزانية الشهرية وعتبات التنبيه (70%، 85%، 100%) والتعليق التلقائي عند بلوغ الحد.',
      'استخدم زر "اختبار الاتصال" للتحقق من جاهزية كل مزود دون كشف أي مفاتيح API.',
    ],
    stepsEn: [
      'Select operating mode: Cloud AI API, Local AI (Ollama), or AI Disabled.',
      'Toggle AI features per module and restrict external cloud transmission individually.',
      'Configure monthly budget limits, warning thresholds (70%, 85%, 100%), and auto-suspend protection.',
      'Use "Test Connection" to verify provider status honestly without exposing API keys.',
    ],
    tipsAr: [
      'تُدار مفاتيح API عبر متغيرات بيئة الخادم الآمنة فقط ولا تُدخل أو تُعرض داخل المتصفح.',
    ],
    tipsEn: [
      'API keys are strictly managed via server environment variables and never entered or exposed in the browser.',
    ],
  },
  {
    id: 'reports',
    num: '11',
    navTarget: 'reports',
    titleAr: 'التقارير والتصدير',
    titleEn: 'Reports & Excel/PDF Exports',
    summaryAr:
      'توليد تقارير تنفيذية جاهزة للطباعة (PDF) وتحميل ملفات Excel حقيقية للملخص التنفيذي وسجل المخاطر ومحفظة القروض ومؤشرات KRI وسجل الاستيراد.',
    summaryEn:
      'Produces print-ready executive summaries (PDF) and downloadable Excel workbooks for Executive Summary, Risk Register, Loan Portfolio, KRIs, and Import History.',
    stepsAr: [
      'اختر أي تقرير لتحميل ملف `.xlsx` مباشرة من الخادم.',
      'اضغط "طباعة التقرير" لحفظ نسخة PDF منسقة.',
    ],
    stepsEn: [
      'Click any export card to download a real server-generated `.xlsx` workbook.',
      'Click "Print Report" to generate a clean print/PDF executive summary.',
    ],
    tipsAr: ['التقارير تُنشأ مباشرة من المحركات الحتمية ولا تعتمد على AI.'],
    tipsEn: ['Reports are generated deterministically with zero AI dependency.'],
  },
  {
    id: 'settings',
    num: '12',
    navTarget: 'settings',
    titleAr: 'الإعدادات والمحركات والعملات (IQD / USD)',
    titleEn: 'Settings, Engines & Currencies (IQD / USD)',
    summaryAr:
      'تهيئة اسم المؤسسة، العملة الأساسية (الدينار العراقي أو الدولار الأمريكي)، سعر الصرف، منهجية PAR، أوزان الضوابط، والاختبار الذاتي للمحرك أ.',
    summaryEn:
      'Configures organization identity, primary currency (IQD / USD), USD-to-IQD exchange rate, PAR methodology, risk matrix thresholds, and Engine A self-tests.',
    stepsAr: [
      'اختر العملة الأساسية (IQD أو USD) وحدّث سعر الصرف (الافتراضي: 1 USD = 1,310 IQD).',
      'عند تعديل منهجية PAR أو حدود المصفوفة والضغط على "حفظ التغييرات"، يعاد حساب جميع المخاطر و KRI تلقائياً.',
      'شغّل "اختبار المحرك أ" للتحقق من سلامة المعادلات الحسابية في أي وقت.',
    ],
    stepsEn: [
      'Choose primary currency (IQD or USD) and update the exchange rate (default: 1 USD = 1,310 IQD).',
      'Saving PAR methodology or matrix thresholds deterministically recalculates all risk scores and KRIs.',
      'Run the deterministic Engine A self-test at any time to verify calculation accuracy.',
    ],
    tipsAr: ['يتزامن خيار تفعيل AI هنا تلقائياً مع صفحة اشتراك ومزودي الذكاء الاصطناعي.'],
    tipsEn: ['The AI enable toggle here automatically stays synced with AI Subscription & Provider Settings.'],
  },
  {
    id: 'security',
    num: '13',
    titleAr: 'الأمان والصلاحيات وسجل التدقيق',
    titleEn: 'Security, RBAC & Audit Trail',
    summaryAr:
      'ضمان عزل البيانات وتقييد الوصول حسب الدور الوظيفي والفرع مع تسجيل كامل للعمليات الحساسة وتشفير/إخفاء البيانات الشخصية قبل إرسالها لمزودي AI.',
    summaryEn:
      'Protects institutional records through server-side role/branch isolation, comprehensive audit logging, and PII exclusion/masking prior to external AI calls.',
    stepsAr: [
      'يمكن اختبار نطاق الصلاحيات مباشرة من قائمة الدور داخل شاشة المساعد الذكي (CRO، مدير نظام، مدير فرع، مدقق داخلي).',
      'يرفض الخادم تلقائياً (403) أي محاولة لتعديل الأسئلة الشائعة أو قراءة محادثات خارج صلاحيات المستخدم.',
      'لا يسمح النظام أبداً للذكاء الاصطناعي بتوليد استعلامات قاعدة بيانات حرة.',
    ],
    stepsEn: [
      'Verify scoping live via the role switcher in AI Risk Assistant (CRO, Super Admin, Branch Manager, Internal Auditor).',
      'The server returns 403 Forbidden for unauthorized FAQ edits or cross-user conversation access.',
      'AI models never execute unrestricted database queries.',
    ],
    tipsAr: ['يمكن إيقاف إرسال أي بيانات للسحابة عالمياً أو لكل وحدة من إعدادات AI.'],
    tipsEn: ['External cloud transmission can be locked globally or per module in AI settings.'],
  },
];

function navSectionToManualId(section: NavSection): string {
  const found = MANUAL_SECTIONS.find((s) => s.navTarget === section);
  return found ? found.id : 'overview';
}

interface Props {
  open: boolean;
  onClose: () => void;
  language: Language;
  activeSection: NavSection;
  onNavigate: (section: NavSection) => void;
}

export const UserManualModal: React.FC<Props> = ({
  open,
  onClose,
  language,
  activeSection,
  onNavigate,
}) => {
  const isAr = language === 'ar';
  const [selectedId, setSelectedId] = useState<string>(() => navSectionToManualId(activeSection));
  const [search, setSearch] = useState('');

  useEffect(() => {
    if (open) {
      setSelectedId(navSectionToManualId(activeSection));
      setSearch('');
    }
  }, [open, activeSection]);

  useEffect(() => {
    if (!open) return;
    document.body.classList.add('manual-modal-open');
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => {
      document.body.classList.remove('manual-modal-open');
      window.removeEventListener('keydown', onKey);
    };
  }, [open, onClose]);

  const filteredSections = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return MANUAL_SECTIONS;
    return MANUAL_SECTIONS.filter((s) => {
      const blob = [
        s.num,
        s.titleAr,
        s.titleEn,
        s.summaryAr,
        s.summaryEn,
        ...s.stepsAr,
        ...s.stepsEn,
        ...s.tipsAr,
        ...s.tipsEn,
      ]
        .join(' ')
        .toLowerCase();
      return blob.includes(q);
    });
  }, [search]);

  if (!open) return null;

  const activeIdx = MANUAL_SECTIONS.findIndex((s) => s.id === selectedId);
  const current =
    filteredSections.find((s) => s.id === selectedId) ||
    filteredSections[0] ||
    MANUAL_SECTIONS[0];
  const prevSec = activeIdx > 0 ? MANUAL_SECTIONS[activeIdx - 1] : null;
  const nextSec = activeIdx >= 0 && activeIdx < MANUAL_SECTIONS.length - 1 ? MANUAL_SECTIONS[activeIdx + 1] : null;

  return (
    <>
      <div
        className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/50 backdrop-blur-[2px] p-3 sm:p-6 print:hidden"
        role="dialog"
      aria-modal="true"
      aria-label={isAr ? 'كتيب استخدام التطبيق' : 'Application User Manual'}
      onClick={onClose}
    >
      <div
        className="bg-white dark:bg-[#0F172A] border border-slate-200 dark:border-slate-800 rounded-xl shadow-2xl w-full max-w-5xl h-[86vh] flex flex-col overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="px-5 py-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-3 shrink-0">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-8 h-8 rounded-lg bg-slate-900 dark:bg-sky-600 text-white flex items-center justify-center shrink-0">
              <BookOpen className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <h2 className="text-sm sm:text-base font-semibold text-slate-900 dark:text-slate-100 truncate">
                {isAr
                  ? 'كتيب استخدام نظام ميرسون لإدارة المخاطر'
                  : 'MeerSon Risk Management — User Manual'}
              </h2>
              <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                {isAr
                  ? 'دليل مفهرس لجميع الوحدات، المؤشرات، استيراد البيانات، والمساعد الذكي'
                  : 'Indexed guide covering every module, indicator, data import workflow, and AI feature'}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-1.5 shrink-0 print:hidden">
            <button
              type="button"
              onClick={() => window.print()}
              className="h-8 px-2.5 rounded-md border border-slate-200 dark:border-slate-700 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 inline-flex items-center gap-1"
              title={isAr ? 'طباعة الكتيب' : 'Print manual'}
            >
              <Printer className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">{isAr ? 'طباعة' : 'Print'}</span>
            </button>
            <button
              type="button"
              onClick={onClose}
              className="h-8 w-8 rounded-md border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 inline-flex items-center justify-center"
              aria-label={isAr ? 'إغلاق الكتيب' : 'Close manual'}
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Body: Indexed TOC + Content */}
        <div className="flex-1 min-h-0 flex flex-col md:flex-row">
          {/* Indexed Sidebar TOC */}
          <aside className="w-full md:w-72 border-b md:border-b-0 md:border-e border-slate-200 dark:border-slate-800 flex flex-col min-h-0 max-h-52 md:max-h-none bg-slate-50/70 dark:bg-slate-900/40 shrink-0">
            <div className="p-3 border-b border-slate-200 dark:border-slate-800 shrink-0">
              <div className="relative">
                <Search className="w-3.5 h-3.5 text-slate-400 absolute start-2.5 top-2.5" />
                <input
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder={isAr ? 'ابحث في فهرس الكتيب...' : 'Search manual index...'}
                  className="w-full h-8 ps-8 pe-3 text-xs rounded-md border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-800 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-sky-500/30"
                />
              </div>
              <div className="mt-2 px-1 text-[10px] font-medium text-slate-400 flex items-center justify-between">
                <span>{isAr ? 'الفهرس' : 'Table of Contents'}</span>
                <span className="font-mono tabular-nums">
                  {filteredSections.length} / {MANUAL_SECTIONS.length}
                </span>
              </div>
            </div>

            <nav className="flex-1 overflow-y-auto p-2 space-y-0.5">
              {filteredSections.length === 0 ? (
                <p className="text-xs text-slate-400 p-3 text-center">
                  {isAr ? 'لا توجد أقسام مطابقة.' : 'No matching sections.'}
                </p>
              ) : (
                filteredSections.map((s) => {
                  const isActive = s.id === current.id;
                  return (
                    <button
                      key={s.id}
                      type="button"
                      onClick={() => setSelectedId(s.id)}
                      className={`w-full flex items-start gap-2 px-2.5 py-2 rounded-md text-xs text-start transition-colors ${
                        isActive
                          ? 'bg-slate-900 dark:bg-sky-600 text-white font-medium'
                          : 'text-slate-700 dark:text-slate-300 hover:bg-slate-200/60 dark:hover:bg-slate-800/70'
                      }`}
                    >
                      <span
                        className={`font-mono text-[10px] mt-0.5 shrink-0 ${
                          isActive ? 'text-white/80' : 'text-slate-400'
                        }`}
                      >
                        {s.num}
                      </span>
                      <span className="leading-snug">{isAr ? s.titleAr : s.titleEn}</span>
                    </button>
                  );
                })
              )}
            </nav>
          </aside>

          {/* Main Section Detail */}
          <main className="flex-1 overflow-y-auto p-5 sm:p-7 space-y-6">
            <div className="flex flex-wrap items-start justify-between gap-3 pb-4 border-b border-slate-100 dark:border-slate-800">
              <div>
                <div className="text-[11px] font-mono text-slate-400">
                  {isAr ? `القسم ${current.num} من ${MANUAL_SECTIONS.length}` : `Chapter ${current.num} of ${MANUAL_SECTIONS.length}`}
                </div>
                <h3 className="text-xl font-semibold text-slate-900 dark:text-slate-100 mt-1">
                  {isAr ? current.titleAr : current.titleEn}
                </h3>
              </div>
              {current.navTarget && (
                <button
                  type="button"
                  onClick={() => {
                    onNavigate(current.navTarget!);
                    onClose();
                  }}
                  className="h-8 px-3 rounded-md border border-slate-300 dark:border-slate-700 text-xs font-medium text-slate-800 dark:text-slate-100 hover:bg-slate-100 dark:hover:bg-slate-800 inline-flex items-center gap-1.5 print:hidden"
                >
                  <ExternalLink className="w-3.5 h-3.5" />
                  {isAr ? 'الانتقال إلى هذه الشاشة' : 'Open This Module'}
                </button>
              )}
            </div>

            <p className="text-sm leading-relaxed text-slate-700 dark:text-slate-300">
              {isAr ? current.summaryAr : current.summaryEn}
            </p>

            <div className="space-y-2.5">
              <h4 className="text-xs font-semibold text-slate-900 dark:text-slate-100">
                {isAr ? 'خطوات الاستخدام الرئيسية' : 'How to Use'}
              </h4>
              <ol className="space-y-2">
                {(isAr ? current.stepsAr : current.stepsEn).map((step, i) => (
                  <li
                    key={i}
                    className="flex items-start gap-2.5 p-3 rounded-md border border-slate-200 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-900/40 text-xs text-slate-700 dark:text-slate-200 leading-relaxed"
                  >
                    <span className="w-5 h-5 rounded-full bg-slate-200 dark:bg-slate-800 text-slate-700 dark:text-slate-300 font-mono text-[10px] font-semibold flex items-center justify-center shrink-0 mt-0.5">
                      {i + 1}
                    </span>
                    <span>{step}</span>
                  </li>
                ))}
              </ol>
            </div>

            {(isAr ? current.tipsAr : current.tipsEn).length > 0 && (
              <div className="p-4 rounded-md border border-sky-200 dark:border-sky-900/70 bg-sky-50/50 dark:bg-sky-950/20 space-y-1.5">
                <div className="text-xs font-semibold text-sky-900 dark:text-sky-200">
                  {isAr ? 'ملاحظات مهمة' : 'Key Notes'}
                </div>
                <ul className="list-disc ps-5 space-y-1 text-xs text-slate-700 dark:text-slate-300 leading-relaxed">
                  {(isAr ? current.tipsAr : current.tipsEn).map((tip, idx) => (
                    <li key={idx}>{tip}</li>
                  ))}
                </ul>
              </div>
            )}

            {/* Prev / Next Navigation */}
            <div className="pt-4 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between gap-3 print:hidden">
              {prevSec ? (
                <button
                  type="button"
                  onClick={() => setSelectedId(prevSec.id)}
                  className="text-xs text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white inline-flex items-center gap-1.5"
                >
                  {isAr ? <ArrowRight className="w-3.5 h-3.5" /> : <ArrowLeft className="w-3.5 h-3.5" />}
                  <span>
                    {prevSec.num} · {isAr ? prevSec.titleAr : prevSec.titleEn}
                  </span>
                </button>
              ) : (
                <span />
              )}
              {nextSec ? (
                <button
                  type="button"
                  onClick={() => setSelectedId(nextSec.id)}
                  className="text-xs text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white inline-flex items-center gap-1.5"
                >
                  <span>
                    {nextSec.num} · {isAr ? nextSec.titleAr : nextSec.titleEn}
                  </span>
                  {isAr ? <ArrowLeft className="w-3.5 h-3.5" /> : <ArrowRight className="w-3.5 h-3.5" />}
                </button>
              ) : (
                <span />
              )}
            </div>
          </main>
        </div>
      </div>
    </div>

      {createPortal(
        <div
          className="hidden print:block manual-print-document bg-white text-slate-900 text-[12px] leading-relaxed"
          dir={isAr ? 'rtl' : 'ltr'}
        >
          {/* A4 Document Title Header */}
          <div className="pb-5 mb-6 border-b-2 border-slate-900 flex items-start justify-between gap-4">
            <div className="flex items-start gap-3">
              <div className="w-10 h-10 rounded-lg bg-slate-900 text-white flex items-center justify-center shrink-0 mt-0.5">
                <BookOpen className="w-5 h-5" />
              </div>
              <div>
                <h1 className="text-xl font-bold text-slate-900">
                  {isAr
                    ? 'كتيب استخدام نظام ميرسون لإدارة المخاطر'
                    : 'MeerSon Risk Management — User Manual'}
                </h1>
                <p className="text-xs text-slate-600 mt-1">
                  {isAr
                    ? 'دليل مفهرس لجميع الوحدات، المؤشرات، استيراد البيانات، والمساعد الذكي'
                    : 'Indexed guide covering every module, indicator, data import workflow, and AI feature'}
                </p>
              </div>
            </div>
            <div className="text-[11px] text-slate-500 text-end shrink-0 font-mono">
              <div>MeerSon MFI</div>
              <div>{isAr ? `${MANUAL_SECTIONS.length} قسماً` : `${MANUAL_SECTIONS.length} Chapters`}</div>
            </div>
          </div>

          {/* Sequential Table of Contents */}
          <div className="mb-7 p-4 rounded-lg border border-slate-200 bg-slate-50 manual-keep-together">
            <h2 className="text-xs font-bold text-slate-900 mb-2.5 uppercase tracking-wide">
              {isAr ? 'فهرس المحتويات' : 'Table of Contents'}
            </h2>
            <div className="grid grid-cols-2 gap-x-6 gap-y-1.5">
              {MANUAL_SECTIONS.map((s) => (
                <div key={s.id} className="flex items-baseline gap-2 text-[11px] text-slate-700">
                  <span className="font-mono font-semibold text-slate-500 shrink-0">{s.num}</span>
                  <span>{isAr ? s.titleAr : s.titleEn}</span>
                </div>
              ))}
            </div>
          </div>

          {/* All Sections Sequentially across A4 Pages */}
          <div className="space-y-7">
            {MANUAL_SECTIONS.map((sec) => {
              const steps = isAr ? sec.stepsAr : sec.stepsEn;
              const tips = isAr ? sec.tipsAr : sec.tipsEn;
              return (
                <section key={sec.id} className="pb-6 border-b border-slate-200 last:border-b-0">
                  <div className="manual-heading mb-2.5">
                    <div className="text-[10px] font-mono font-semibold text-slate-500">
                      {isAr
                        ? `القسم ${sec.num} من ${MANUAL_SECTIONS.length}`
                        : `Chapter ${sec.num} of ${MANUAL_SECTIONS.length}`}
                    </div>
                    <h2 className="text-base font-bold text-slate-900 mt-0.5">
                      {sec.num}. {isAr ? sec.titleAr : sec.titleEn}
                    </h2>
                  </div>

                  <p className="text-xs text-slate-700 leading-relaxed mb-3">
                    {isAr ? sec.summaryAr : sec.summaryEn}
                  </p>

                  <div className="space-y-1.5 mb-3">
                    <h3 className="text-[11px] font-bold text-slate-900 manual-heading">
                      {isAr ? 'خطوات الاستخدام الرئيسية' : 'How to Use'}
                    </h3>
                    <ol className="space-y-1.5">
                      {steps.map((step, i) => (
                        <li
                          key={i}
                          className="manual-keep-together flex items-start gap-2.5 px-3 py-2 rounded border border-slate-200 bg-slate-50/60 text-[11px] text-slate-800 leading-relaxed"
                        >
                          <span className="w-4 h-4 rounded-full bg-slate-200 text-slate-800 font-mono text-[10px] font-semibold flex items-center justify-center shrink-0 mt-0.5">
                            {i + 1}
                          </span>
                          <span>{step}</span>
                        </li>
                      ))}
                    </ol>
                  </div>

                  {tips.length > 0 && (
                    <div className="manual-keep-together p-3 rounded border border-sky-200 bg-sky-50/60 space-y-1">
                      <div className="text-[11px] font-bold text-sky-900">
                        {isAr ? 'ملاحظات مهمة' : 'Key Notes'}
                      </div>
                      <ul className="list-disc ps-5 space-y-0.5 text-[11px] text-slate-700 leading-relaxed">
                        {tips.map((tip, idx) => (
                          <li key={idx}>{tip}</li>
                        ))}
                      </ul>
                    </div>
                  )}
                </section>
              );
            })}
          </div>
        </div>,
        document.body
      )}
    </>
  );
};
