// Dynamic Excel / CSV Import Engine & Data Reconciliation Engine
// Supports XLSX, XLS, CSV with dynamic worksheet detection, Arabic/English fuzzy column auto-mapping,
// type validation, mandatory field checks, duplicate detection, inconsistency checks, and batch lineage.

import * as XLSX from 'xlsx';
import type {
  AccountingRecord,
  DataSourceCategory,
  EmployeeRecord,
  FieldSchema,
  LoanRecord,
  ReconciliationResult,
} from '../src/types.ts';

export const CATEGORY_SCHEMAS: Record<DataSourceCategory, FieldSchema[]> = {
  hris: [
    {
      key: 'employeeId',
      label: 'Employee ID',
      labelAr: 'رقم الموظف',
      required: true,
      type: 'string',
      aliases: ['employee_id', 'emp_id', 'emp id', 'id', 'staff id', 'badge', 'رقم الموظف', 'رمز الموظف', 'معرف الموظف'],
      description: 'Unique employee identifier from MeerSon HRIS',
    },
    {
      key: 'fullName',
      label: 'Employee Name',
      labelAr: 'اسم الموظف',
      required: true,
      type: 'string',
      aliases: ['full_name', 'employee_name', 'name', 'staff name', 'employee', 'اسم الموظف', 'الاسم الكامل', 'الاسم'],
      description: 'Full legal name',
    },
    {
      key: 'jobTitle',
      label: 'Job Title',
      labelAr: 'المسمى الوظيفي',
      required: false,
      type: 'string',
      aliases: ['job_title', 'title', 'position', 'role', 'designation', 'المسمى الوظيفي', 'الوظيفة'],
      description: 'Current role or position',
    },
    {
      key: 'department',
      label: 'Department',
      labelAr: 'الإدارة / القسم',
      required: true,
      type: 'string',
      aliases: ['department', 'dept', 'unit', 'division', 'الإدارة', 'القسم'],
      description: 'Organizational department',
    },
    {
      key: 'branch',
      label: 'Branch',
      labelAr: 'الفرع',
      required: true,
      type: 'string',
      aliases: ['branch', 'branch_name', 'office', 'location', 'الفرع', 'المكتب'],
      description: 'Assigned branch or Head Office',
    },
    {
      key: 'supervisor',
      label: 'Direct Supervisor',
      labelAr: 'المسؤول المباشر',
      required: false,
      type: 'string',
      aliases: ['supervisor', 'direct_supervisor', 'manager', 'reports_to', 'المسؤول المباشر', 'المدير المباشر'],
      description: 'Direct reporting manager',
    },
    {
      key: 'employmentStatus',
      label: 'Employment Status',
      labelAr: 'الحالة الوظيفية',
      required: true,
      type: 'string',
      aliases: ['employment_status', 'status', 'active', 'state', 'الحالة الوظيفية', 'الحالة'],
      description: 'Active, On Leave, Resigned, Terminated',
    },
    {
      key: 'hireDate',
      label: 'Hire Date',
      labelAr: 'تاريخ التعيين',
      required: false,
      type: 'date',
      aliases: ['hire_date', 'join_date', 'start_date', 'تاريخ التعيين', 'تاريخ المباشرة'],
      description: 'Employment start date',
    },
    {
      key: 'monthlySalary',
      label: 'Monthly Salary / Payroll',
      labelAr: 'الراتب الشهري',
      required: false,
      type: 'number',
      aliases: ['salary', 'monthly_salary', 'payroll', 'gross_pay', 'net_pay', 'الراتب', 'الراتب الشهري'],
      description: 'Gross monthly payroll amount',
    },
    {
      key: 'absencesDays',
      label: 'Absence Days',
      labelAr: 'أيام الغياب',
      required: false,
      type: 'number',
      aliases: ['absences', 'absence_days', 'absent_days', 'أيام الغياب', 'الغياب'],
      description: 'Unscheduled absences in period',
    },
    {
      key: 'leaveDays',
      label: 'Leave Days',
      labelAr: 'أيام الإجازة',
      required: false,
      type: 'number',
      aliases: ['leave', 'leave_days', 'vacation_days', 'أيام الإجازة', 'الإجازات'],
      description: 'Approved leave days taken',
    },
  ],
  accounting: [
    {
      key: 'accountCode',
      label: 'Account Code',
      labelAr: 'رمز الحساب',
      required: true,
      type: 'string',
      aliases: ['account_code', 'acct_code', 'code', 'gl_code', 'account_no', 'رمز الحساب', 'رقم الحساب'],
      description: 'Chart of Accounts code',
    },
    {
      key: 'accountName',
      label: 'Account Name',
      labelAr: 'اسم الحساب',
      required: true,
      type: 'string',
      aliases: ['account_name', 'acct_name', 'name', 'description', 'title', 'اسم الحساب', 'البيان'],
      description: 'Account title in general ledger',
    },
    {
      key: 'accountType',
      label: 'Account Type',
      labelAr: 'نوع الحساب',
      required: true,
      type: 'string',
      aliases: ['account_type', 'type', 'category', 'class', 'group', 'نوع الحساب', 'الفئة'],
      description: 'Asset, Liability, Equity, Revenue, Expense',
    },
    {
      key: 'branch',
      label: 'Branch',
      labelAr: 'الفرع',
      required: true,
      type: 'string',
      aliases: ['branch', 'cost_center', 'branch_name', 'office', 'الفرع', 'مركز التكلفة'],
      description: 'Branch or cost center',
    },
    {
      key: 'budgetAmount',
      label: 'Budget Amount',
      labelAr: 'الموازنة التقديرية',
      required: false,
      type: 'number',
      aliases: ['budget', 'budget_amount', 'planned', 'target', 'الموازنة', 'المخطط'],
      description: 'Approved budget figure for period',
    },
    {
      key: 'actualAmount',
      label: 'Actual Amount',
      labelAr: 'المبلغ الفعلي',
      required: true,
      type: 'number',
      aliases: ['actual', 'actual_amount', 'amount', 'balance', 'total', 'الفعلي', 'المبلغ', 'الرصيد'],
      description: 'Actual posted amount for period',
    },
    {
      key: 'debitAmount',
      label: 'Debit',
      labelAr: 'مدين',
      required: false,
      type: 'number',
      aliases: ['debit', 'debit_amount', 'dr', 'مدين'],
      description: 'Total debit movements',
    },
    {
      key: 'creditAmount',
      label: 'Credit',
      labelAr: 'دائن',
      required: false,
      type: 'number',
      aliases: ['credit', 'credit_amount', 'cr', 'دائن'],
      description: 'Total credit movements',
    },
    {
      key: 'cashBalance',
      label: 'Cash Balance',
      labelAr: 'رصيد النقدية',
      required: false,
      type: 'number',
      aliases: ['cash', 'cash_balance', 'liquidity', 'النقدية', 'رصيد النقد'],
      description: 'Liquid cash position if cash/bank account',
    },
    {
      key: 'reportingDate',
      label: 'Reporting Date',
      labelAr: 'تاريخ التقرير',
      required: false,
      type: 'date',
      aliases: ['date', 'reporting_date', 'period_date', 'as_of', 'التاريخ', 'تاريخ التقرير'],
      description: 'As-of accounting date',
    },
  ],
  loans: [
    {
      key: 'loanId',
      label: 'Loan Account ID',
      labelAr: 'رقم القرض',
      required: true,
      type: 'string',
      aliases: ['loan_id', 'loan_no', 'account_id', 'loan_account', 'contract_no', 'رقم القرض', 'حساب القرض'],
      description: 'Unique loan account reference',
    },
    {
      key: 'borrowerId',
      label: 'Borrower ID',
      labelAr: 'رقم المقترض',
      required: false,
      type: 'string',
      aliases: ['borrower_id', 'client_id', 'customer_id', 'member_id', 'رقم العميل', 'رقم المقترض'],
      description: 'Borrower unique identifier',
    },
    {
      key: 'borrowerName',
      label: 'Borrower Name',
      labelAr: 'اسم المقترض',
      required: true,
      type: 'string',
      aliases: ['borrower_name', 'borrower', 'client_name', 'customer_name', 'client', 'اسم العميل', 'اسم المقترض'],
      description: 'Borrower full name',
    },
    {
      key: 'branch',
      label: 'Branch',
      labelAr: 'الفرع',
      required: true,
      type: 'string',
      aliases: ['branch', 'branch_name', 'office', 'الفرع'],
      description: 'Originating branch',
    },
    {
      key: 'sector',
      label: 'Economic Sector',
      labelAr: 'القطاع الاقتصادي',
      required: false,
      type: 'string',
      aliases: ['sector', 'industry', 'product', 'loan_purpose', 'القطاع', 'النشاط', 'الغرض'],
      description: 'Agriculture, Trade, Services, Manufacturing, etc.',
    },
    {
      key: 'loanOfficer',
      label: 'Loan Officer',
      labelAr: 'مسؤول القروض',
      required: true,
      type: 'string',
      aliases: ['loan_officer', 'officer', 'credit_officer', 'agent', 'مسؤول القروض', 'أخصائي الائتمان'],
      description: 'Assigned credit officer',
    },
    {
      key: 'disbursedAmount',
      label: 'Disbursed Amount',
      labelAr: 'المبلغ المصروف',
      required: true,
      type: 'number',
      aliases: ['disbursed', 'disbursed_amount', 'principal_disbursed', 'loan_amount', 'مبلغ القرض', 'المبلغ المصروف'],
      description: 'Original loan amount disbursed',
    },
    {
      key: 'outstandingPrincipal',
      label: 'Outstanding Principal',
      labelAr: 'أصل القرض المتبقي',
      required: true,
      type: 'number',
      aliases: ['outstanding', 'outstanding_principal', 'principal_balance', 'balance', 'الرصيد المتبقي', 'الأصل القائم'],
      description: 'Current unpaid principal balance',
    },
    {
      key: 'overdueAmount',
      label: 'Overdue Amount',
      labelAr: 'المبلغ المتأخر',
      required: false,
      type: 'number',
      aliases: ['overdue', 'overdue_amount', 'arrears', 'past_due', 'المتأخرات', 'المبلغ المتأخر'],
      description: 'Past-due installment principal/amount',
    },
    {
      key: 'accruedInterest',
      label: 'Accrued Interest',
      labelAr: 'الفوائد المستحقة',
      required: false,
      type: 'number',
      aliases: ['interest', 'accrued_interest', 'fees_due', 'الفوائد المستحقة', 'الأرباح المستحقة'],
      description: 'Accrued interest / profit share',
    },
    {
      key: 'daysPastDue',
      label: 'Days Past Due (DPD)',
      labelAr: 'أيام التأخير',
      required: true,
      type: 'number',
      aliases: ['dpd', 'days_past_due', 'days_overdue', 'late_days', 'أيام التأخير', 'عدد أيام التأخير'],
      description: 'Number of days oldest unpaid installment is overdue',
    },
    {
      key: 'installmentDue',
      label: 'Installment Due',
      labelAr: 'القسط المستحق',
      required: false,
      type: 'number',
      aliases: ['installment_due', 'amount_due', 'scheduled_payment', 'القسط المستحق'],
      description: 'Expected collection due in reporting period',
    },
    {
      key: 'installmentPaid',
      label: 'Installment Paid',
      labelAr: 'القسط المسدد',
      required: false,
      type: 'number',
      aliases: ['installment_paid', 'amount_paid', 'collected', 'repaid', 'القسط المسدد', 'المحصل'],
      description: 'Actual collected amount in reporting period',
    },
    {
      key: 'restructured',
      label: 'Restructured',
      labelAr: 'معاد جدولته',
      required: false,
      type: 'string',
      aliases: ['restructured', 'rescheduled', 'معاد جدولته'],
      description: 'Yes/No indicator if loan was restructured',
    },
    {
      key: 'writtenOff',
      label: 'Written Off',
      labelAr: 'مشطوب',
      required: false,
      type: 'string',
      aliases: ['written_off', 'writeoff', 'write_off', 'مشطوب'],
      description: 'Yes/No indicator if loan is written off',
    },
    {
      key: 'status',
      label: 'Loan Status',
      labelAr: 'حالة القرض',
      required: false,
      type: 'string',
      aliases: ['status', 'loan_status', 'state', 'حالة القرض', 'الحالة'],
      description: 'Active, Overdue, Restructured, Closed, Written Off',
    },
    {
      key: 'disbursementDate',
      label: 'Disbursement Date',
      labelAr: 'تاريخ الصرف',
      required: false,
      type: 'date',
      aliases: ['disbursement_date', 'issue_date', 'start_date', 'تاريخ الصرف'],
      description: 'Date loan was disbursed',
    },
  ],
};

function normalizeHeader(str: string): string {
  return String(str || '')
    .trim()
    .toLowerCase()
    .replace(/[_-]+/g, ' ')
    .replace(/[^\w\s\u0600-\u06FF]/g, '')
    .replace(/\s+/g, ' ');
}

export function suggestColumnMapping(headers: string[], category: DataSourceCategory): Record<string, string> {
  const schema = CATEGORY_SCHEMAS[category];
  const mapping: Record<string, string> = {};
  const usedHeaders = new Set<string>();

  for (const field of schema) {
    const normalizedAliases = [normalizeHeader(field.key), normalizeHeader(field.label), ...field.aliases.map(normalizeHeader)];

    // Pass 1: exact normalized match
    let matched = headers.find((h) => !usedHeaders.has(h) && normalizedAliases.includes(normalizeHeader(h)));

    // Pass 2: contains match
    if (!matched) {
      matched = headers.find((h) => {
        if (usedHeaders.has(h)) return false;
        const nh = normalizeHeader(h);
        if (!nh) return false;
        return normalizedAliases.some((alias) => alias.length >= 3 && (nh.includes(alias) || alias.includes(nh)));
      });
    }

    if (matched) {
      mapping[field.key] = matched;
      usedHeaders.add(matched);
    }
  }
  return mapping;
}

export function parseSpreadsheetBuffer(
  buffer: Buffer,
  requestedSheet?: string
): {
  sheets: string[];
  selectedSheet: string;
  headers: string[];
  rows: Record<string, unknown>[];
  totalRows: number;
} {
  const workbook = XLSX.read(buffer, { type: 'buffer', cellDates: true });
  const sheets = workbook.SheetNames;
  if (sheets.length === 0) {
    throw new Error('The uploaded file contains no worksheets.');
  }
  const selectedSheet = requestedSheet && sheets.includes(requestedSheet) ? requestedSheet : sheets[0];
  const ws = workbook.Sheets[selectedSheet];

  // Extract raw matrix to detect header row intelligently (skip blank/title banner rows if any)
  const matrix = XLSX.utils.sheet_to_json<unknown[]>(ws, { header: 1, defval: '' });
  let headerRowIdx = 0;
  for (let i = 0; i < Math.min(10, matrix.length); i++) {
    const row = matrix[i] || [];
    const nonEmpty = row.filter((c) => String(c ?? '').trim() !== '').length;
    if (nonEmpty >= 3) {
      headerRowIdx = i;
      break;
    }
  }

  const rawHeaders = (matrix[headerRowIdx] || []).map((h, idx) => {
    const s = String(h ?? '').trim();
    return s || `Column_${idx + 1}`;
  });

  const rows: Record<string, unknown>[] = [];
  for (let r = headerRowIdx + 1; r < matrix.length; r++) {
    const arr = matrix[r];
    if (!arr || arr.every((c) => String(c ?? '').trim() === '')) continue;
    const obj: Record<string, unknown> = {};
    for (let c = 0; c < rawHeaders.length; c++) {
      const val = arr[c];
      obj[rawHeaders[c]] = val instanceof Date ? val.toISOString().slice(0, 10) : val ?? '';
    }
    rows.push(obj);
  }

  return {
    sheets,
    selectedSheet,
    headers: rawHeaders,
    rows,
    totalRows: rows.length,
  };
}

export function parseNumeric(val: unknown): number | null {
  if (val === null || val === undefined || String(val).trim() === '') return null;
  if (typeof val === 'number') return Number.isFinite(val) ? val : null;
  const cleaned = String(val).replace(/[,$\s€£%]/g, '').replace(/[()]/g, (m) => (m === '(' ? '-' : ''));
  const num = Number(cleaned);
  return Number.isFinite(num) ? num : null;
}

export function parseBooleanLike(val: unknown): boolean {
  const s = String(val ?? '').trim().toLowerCase();
  return ['yes', 'y', 'true', '1', 'نعم'].includes(s);
}

export function validateMappedRows(params: {
  rows: Record<string, unknown>[];
  category: DataSourceCategory;
  columnMapping: Record<string, string>;
  existingKeys: Set<string>;
}): {
  validRows: Array<{ rowNum: number; raw: Record<string, unknown>; normalized: Record<string, unknown>; key: string; isDuplicate: boolean }>;
  errors: Array<{ row: number; field: string; value: string; reason: string }>;
  duplicateCount: number;
  inconsistentCount: number;
  summaryTotals: Record<string, number>;
} {
  const { rows, category, columnMapping, existingKeys } = params;
  const schema = CATEGORY_SCHEMAS[category];
  const primaryKeyField = category === 'hris' ? 'employeeId' : category === 'accounting' ? 'accountCode' : 'loanId';

  const seenInFile = new Set<string>();
  const errors: Array<{ row: number; field: string; value: string; reason: string }> = [];
  const validRows: Array<{ rowNum: number; raw: Record<string, unknown>; normalized: Record<string, unknown>; key: string; isDuplicate: boolean }> = [];

  let duplicateCount = 0;
  let inconsistentCount = 0;
  const summaryTotals: Record<string, number> = {};

  rows.forEach((raw, idx) => {
    const rowNum = idx + 2; // 1-based accounting for header
    const normalized: Record<string, unknown> = {};
    let rowHasFatalError = false;

    for (const field of schema) {
      const sourceCol = columnMapping[field.key];
      const rawVal = sourceCol ? raw[sourceCol] : undefined;
      const strVal = rawVal !== undefined && rawVal !== null ? String(rawVal).trim() : '';

      if (field.required && !strVal) {
        errors.push({
          row: rowNum,
          field: field.label,
          value: '',
          reason: `Mandatory field "${field.label}" is missing.`,
        });
        rowHasFatalError = true;
        continue;
      }

      if (field.type === 'number') {
        if (strVal !== '') {
          const parsed = parseNumeric(rawVal);
          if (parsed === null) {
            errors.push({
              row: rowNum,
              field: field.label,
              value: strVal,
              reason: `Expected numeric value for "${field.label}".`,
            });
            rowHasFatalError = true;
          } else {
            normalized[field.key] = parsed;
            summaryTotals[field.key] = Number(((summaryTotals[field.key] || 0) + parsed).toFixed(2));
          }
        } else {
          normalized[field.key] = 0;
        }
      } else {
        normalized[field.key] = strVal;
      }
    }

    // Domain-specific consistency checks
    if (category === 'loans' && !rowHasFatalError) {
      const disbursed = Number(normalized.disbursedAmount || 0);
      const outstanding = Number(normalized.outstandingPrincipal || 0);
      const overdue = Number(normalized.overdueAmount || 0);
      const dpd = Number(normalized.daysPastDue || 0);
      if (outstanding < 0 || disbursed < 0 || dpd < 0) {
        errors.push({
          row: rowNum,
          field: 'Consistency',
          value: `Out:${outstanding} DPD:${dpd}`,
          reason: 'Negative loan principal, disbursed amount, or days past due detected.',
        });
        inconsistentCount++;
        rowHasFatalError = true;
      } else if (overdue > outstanding && outstanding > 0) {
        errors.push({
          row: rowNum,
          field: 'Overdue Amount',
          value: String(overdue),
          reason: `Inconsistency: Overdue (${overdue}) exceeds Outstanding Principal (${outstanding}).`,
        });
        inconsistentCount++;
      } else if (dpd > 0 && overdue === 0) {
        errors.push({
          row: rowNum,
          field: 'Days Past Due',
          value: String(dpd),
          reason: `Warning: Loan has ${dpd} DPD but Overdue Amount is 0.`,
        });
        inconsistentCount++;
      }
    }

    if (category === 'accounting' && !rowHasFatalError) {
      const debit = Number(normalized.debitAmount || 0);
      const credit = Number(normalized.creditAmount || 0);
      if (debit < 0 || credit < 0) {
        errors.push({
          row: rowNum,
          field: 'Debit/Credit',
          value: `Dr:${debit} Cr:${credit}`,
          reason: 'Negative debit or credit entry flagged.',
        });
        inconsistentCount++;
      }
    }

    const keyBase = String(normalized[primaryKeyField] || '').trim();
    const key =
      category === 'accounting'
        ? `${keyBase}|${String(normalized.branch || '').trim()}`
        : keyBase;

    let isDuplicate = false;
    if (key) {
      if (seenInFile.has(key)) {
        isDuplicate = true;
        duplicateCount++;
        errors.push({
          row: rowNum,
          field: primaryKeyField,
          value: key,
          reason: 'Duplicate record identifier detected inside uploaded file.',
        });
      } else if (existingKeys.has(key)) {
        isDuplicate = true;
        duplicateCount++;
      }
      seenInFile.add(key);
    }

    if (!rowHasFatalError) {
      validRows.push({ rowNum, raw, normalized, key, isDuplicate });
    }
  });

  return { validRows, errors, duplicateCount, inconsistentCount, summaryTotals };
}

export function reconcileBatches(params: {
  category: DataSourceCategory;
  leftRecords: Array<EmployeeRecord | AccountingRecord | LoanRecord>;
  rightRecords: Array<EmployeeRecord | AccountingRecord | LoanRecord>;
  leftBatchId: string;
  leftLabel: string;
  rightBatchId: string;
  rightLabel: string;
  hrControlHeadcount?: number;
}): ReconciliationResult {
  const { category, leftRecords, rightRecords, leftBatchId, leftLabel, rightBatchId, rightLabel, hrControlHeadcount } = params;

  const getKey = (r: EmployeeRecord | AccountingRecord | LoanRecord) => {
    if (category === 'hris') return (r as EmployeeRecord).employeeId;
    if (category === 'accounting') {
      const a = r as AccountingRecord;
      return `${a.accountCode}|${a.branch}`;
    }
    return (r as LoanRecord).loanId;
  };

  const getAmount = (r: EmployeeRecord | AccountingRecord | LoanRecord) => {
    if (category === 'hris') return (r as EmployeeRecord).monthlySalary || 0;
    if (category === 'accounting') return (r as AccountingRecord).actualAmount || 0;
    return (r as LoanRecord).outstandingPrincipal || 0;
  };

  const compareFields: string[] =
    category === 'hris'
      ? ['department', 'branch', 'employmentStatus', 'monthlySalary', 'jobTitle']
      : category === 'accounting'
      ? ['actualAmount', 'budgetAmount', 'debitAmount', 'creditAmount']
      : ['outstandingPrincipal', 'overdueAmount', 'daysPastDue', 'status', 'loanOfficer'];

  const leftMap = new Map<string, EmployeeRecord | AccountingRecord | LoanRecord>();
  const rightMap = new Map<string, EmployeeRecord | AccountingRecord | LoanRecord>();
  const discrepancies: ReconciliationResult['discrepancies'] = [];
  let duplicatesDetected = 0;

  for (const r of leftRecords) {
    const k = getKey(r);
    if (leftMap.has(k)) {
      duplicatesDetected++;
      discrepancies.push({ key: k, type: 'duplicate', detail: `Duplicate key found in ${leftLabel}` });
    }
    leftMap.set(k, r);
  }
  for (const r of rightRecords) {
    const k = getKey(r);
    if (rightMap.has(k)) {
      duplicatesDetected++;
      discrepancies.push({ key: k, type: 'duplicate', detail: `Duplicate key found in ${rightLabel}` });
    }
    rightMap.set(k, r);
  }

  let missingInRight = 0;
  let addedInRight = 0;
  let changedRecords = 0;

  for (const [key, lRec] of leftMap.entries()) {
    const rRec = rightMap.get(key);
    if (!rRec) {
      missingInRight++;
      discrepancies.push({
        key,
        type: 'missing',
        leftValue: getAmount(lRec),
        detail: `Present in ${leftLabel} but missing in ${rightLabel}.`,
      });
      continue;
    }
    let recChanged = false;
    for (const f of compareFields) {
      const lv = (lRec as unknown as Record<string, unknown>)[f];
      const rv = (rRec as unknown as Record<string, unknown>)[f];
      if (String(lv ?? '') !== String(rv ?? '')) {
        recChanged = true;
        const diff = typeof lv === 'number' && typeof rv === 'number' ? Number((rv - lv).toFixed(2)) : undefined;
        discrepancies.push({
          key,
          type: 'changed',
          field: f,
          leftValue: lv as string | number,
          rightValue: rv as string | number,
          difference: diff,
          detail: `${f} changed from ${String(lv ?? '')} to ${String(rv ?? '')}.`,
        });
      }
    }
    if (recChanged) changedRecords++;
  }

  for (const [key, rRec] of rightMap.entries()) {
    if (!leftMap.has(key)) {
      addedInRight++;
      discrepancies.push({
        key,
        type: 'added',
        rightValue: getAmount(rRec),
        detail: `New record present in ${rightLabel} but absent in ${leftLabel}.`,
      });
    }
  }

  const leftTotalAmount = Number(leftRecords.reduce((s, r) => s + getAmount(r), 0).toFixed(2));
  const rightTotalAmount = Number(rightRecords.reduce((s, r) => s + getAmount(r), 0).toFixed(2));
  const financialDifference = Number((rightTotalAmount - leftTotalAmount).toFixed(2));

  const hrCountVariance =
    category === 'hris' && hrControlHeadcount !== undefined
      ? rightRecords.length - hrControlHeadcount
      : undefined;

  return {
    id: `REC-${Date.now()}`,
    category,
    leftBatchId,
    leftLabel,
    rightBatchId,
    rightLabel,
    generatedAt: new Date().toISOString(),
    summary: {
      leftCount: leftMap.size,
      rightCount: rightMap.size,
      missingInRight,
      addedInRight,
      changedRecords,
      duplicatesDetected,
      unmatchedKeys: missingInRight + addedInRight,
      financialDifference,
      leftTotalAmount,
      rightTotalAmount,
      hrControlHeadcount,
      hrCountVariance,
    },
    discrepancies: discrepancies.slice(0, 200),
  };
}
