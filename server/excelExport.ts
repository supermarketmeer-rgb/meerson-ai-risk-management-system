// Modern Formatted Excel (.xlsx) Export & Department Import Template Engine
// Uses ExcelJS to produce real Excel Formatted Tables (ListObjects), modern typography,
// auto-fitted column widths, frozen headers, number formats, and data-validated import templates.

import ExcelJS from 'exceljs';
import { CATEGORY_SCHEMAS } from './importEngine.ts';
import type { DataSourceCategory } from '../src/types.ts';

export interface FormattedColumn {
  key: string;
  header: string;
  width?: number;
  numFmt?: string;
  align?: 'left' | 'center' | 'right';
}

export interface FormattedTableSheetOptions {
  sheetName: string;
  title: string;
  subtitle?: string;
  tableName: string;
  columns: FormattedColumn[];
  rows: Array<Record<string, unknown>>;
  tableStyle?:
    | 'TableStyleMedium2'
    | 'TableStyleMedium6'
    | 'TableStyleMedium9'
    | 'TableStyleMedium13'
    | 'TableStyleLight9';
  rtl?: boolean;
}

function sanitizeExcelTableName(raw: string): string {
  const cleaned = raw.replace(/[^A-Za-z0-9_]/g, '_').replace(/^[^A-Za-z_]+/, 'T_');
  return (cleaned || 'MeerSonTable').slice(0, 64);
}

function sanitizeSheetName(raw: string): string {
  return raw.replace(/[\\/*?:[\]]/g, '_').slice(0, 31) || 'Sheet1';
}

function computeColWidth(header: string, values: unknown[], explicit?: number): number {
  if (explicit) return explicit;
  let maxLen = header.length;
  for (const v of values.slice(0, 200)) {
    const len = v === null || v === undefined ? 0 : String(v).length;
    if (len > maxLen) maxLen = len;
  }
  return Math.min(Math.max(maxLen + 5, 13), 42);
}

export async function createFormattedWorkbook(): Promise<ExcelJS.Workbook> {
  const wb = new ExcelJS.Workbook();
  wb.creator = 'MeerSon AI Risk Management System';
  wb.created = new Date();
  wb.modified = new Date();
  return wb;
}

export function addFormattedTableSheet(wb: ExcelJS.Workbook, opts: FormattedTableSheetOptions): ExcelJS.Worksheet {
  const ws = wb.addWorksheet(sanitizeSheetName(opts.sheetName), {
    views: [{ state: 'frozen', ySplit: 4, rightToLeft: Boolean(opts.rtl) }],
    properties: { defaultRowHeight: 20 },
  });

  const colCount = Math.max(opts.columns.length, 1);

  // Row 1: Title Banner
  ws.mergeCells(1, 1, 1, colCount);
  const titleCell = ws.getCell(1, 1);
  titleCell.value = opts.title;
  titleCell.font = { name: 'Calibri', size: 13, bold: true, color: { argb: 'FFFFFFFF' } };
  titleCell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF0F172A' } };
  titleCell.alignment = { vertical: 'middle', horizontal: opts.rtl ? 'right' : 'left', indent: 1 };
  ws.getRow(1).height = 28;

  // Row 2: Subtitle / Metadata
  ws.mergeCells(2, 1, 2, colCount);
  const subCell = ws.getCell(2, 1);
  subCell.value =
    opts.subtitle ||
    `MeerSon Microfinance Institution · Generated ${new Date().toISOString().slice(0, 16).replace('T', ' ')} UTC`;
  subCell.font = { name: 'Calibri', size: 9.5, italic: true, color: { argb: 'FF475569' } };
  subCell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFF1F5F9' } };
  subCell.alignment = { vertical: 'middle', horizontal: opts.rtl ? 'right' : 'left', indent: 1 };
  ws.getRow(2).height = 20;

  // Row 3: Spacer
  ws.getRow(3).height = 8;

  // Prepare rows (ExcelJS addTable requires at least 1 row)
  const safeRows =
    opts.rows.length > 0
      ? opts.rows.map((r) => opts.columns.map((c) => (r[c.key] === undefined ? '' : r[c.key])))
      : [opts.columns.map(() => '')];

  // Row 4+: Real Excel Formatted Table (ListObject)
  ws.addTable({
    name: sanitizeExcelTableName(opts.tableName),
    ref: 'A4',
    headerRow: true,
    totalsRow: false,
    style: {
      theme: opts.tableStyle || 'TableStyleMedium2',
      showRowStripes: true,
    },
    columns: opts.columns.map((c) => ({
      name: c.header,
      filterButton: true,
    })),
    rows: safeRows,
  });

  // Style Header Row (Row 4)
  const headerRow = ws.getRow(4);
  headerRow.height = 25;
  headerRow.eachCell((cell) => {
    cell.font = { name: 'Calibri', size: 10.5, bold: true, color: { argb: 'FFFFFFFF' } };
    cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF1E293B' } };
    cell.alignment = { vertical: 'middle', horizontal: 'center', wrapText: true };
    cell.border = {
      top: { style: 'thin', color: { argb: 'FF334155' } },
      bottom: { style: 'medium', color: { argb: 'FF0284C7' } },
      left: { style: 'thin', color: { argb: 'FF334155' } },
      right: { style: 'thin', color: { argb: 'FF334155' } },
    };
  });

  // Column widths & data cell formatting
  opts.columns.forEach((col, idx) => {
    const colIndex = idx + 1;
    const excelCol = ws.getColumn(colIndex);
    const colValues = opts.rows.map((r) => r[col.key]);
    excelCol.width = computeColWidth(col.header, colValues, col.width);

    for (let rIdx = 0; rIdx < safeRows.length; rIdx++) {
      const rowNum = 5 + rIdx;
      const cell = ws.getRow(rowNum).getCell(colIndex);
      cell.font = { name: 'Calibri', size: 10, color: { argb: 'FF0F172A' } };
      if (col.numFmt) {
        cell.numFmt = col.numFmt;
      }
      const isNum = typeof safeRows[rIdx][idx] === 'number';
      cell.alignment = {
        vertical: 'middle',
        horizontal: col.align || (isNum ? 'right' : opts.rtl ? 'right' : 'left'),
        wrapText: true,
      };
      cell.border = {
        bottom: { style: 'thin', color: { argb: 'FFE2E8F0' } },
        left: { style: 'thin', color: { argb: 'FFF1F5F9' } },
        right: { style: 'thin', color: { argb: 'FFF1F5F9' } },
      };
    }
  });

  return ws;
}

export async function workbookToBuffer(wb: ExcelJS.Workbook): Promise<Buffer> {
  const arrBuf = await wb.xlsx.writeBuffer();
  return Buffer.from(arrBuf);
}

// ============================================================================
// Department Import Templates (100% aligned with importEngine CATEGORY_SCHEMAS)
// ============================================================================

export type DepartmentTemplateKey = 'loans' | 'accounting' | 'hris' | 'it' | 'operations' | 'all';

interface ExtraDeptColumn {
  key: string;
  label: string;
  labelAr: string;
  required: boolean;
  type: 'string' | 'number' | 'date' | 'enum';
  description: string;
  example: string | number;
  dropdown?: string[];
  numFmt?: string;
}

const SAMPLE_VALUES_BY_CATEGORY: Record<DataSourceCategory, Record<string, string | number>> = {
  loans: {
    loanId: 'LN-2026-9001',
    borrowerId: 'BRW-9001',
    borrowerName: 'Ali Hassan Al-Dulaimi',
    branch: 'Riyadh Central',
    sector: 'Trade',
    loanOfficer: 'Nasser Qasimi',
    disbursedAmount: 50000,
    outstandingPrincipal: 42500,
    overdueAmount: 0,
    accruedInterest: 1250,
    daysPastDue: 0,
    installmentDue: 2500,
    installmentPaid: 2500,
    restructured: 'No',
    writtenOff: 'No',
    status: 'Active',
    disbursementDate: '2026-06-15',
  },
  accounting: {
    accountCode: '1010-CASH',
    accountName: 'Cash & Bank Balances',
    accountType: 'Asset',
    branch: 'Head Office',
    budgetAmount: 500000,
    actualAmount: 515000,
    debitAmount: 515000,
    creditAmount: 0,
    cashBalance: 515000,
    reportingDate: '2026-12-31',
  },
  hris: {
    employeeId: 'EMP-301',
    fullName: 'Sara Mohammed Al-Otaibi',
    jobTitle: 'Credit Analyst',
    department: 'Credit Operations',
    branch: 'Head Office',
    supervisor: 'Amira Al-Rashid',
    employmentStatus: 'Active',
    hireDate: '2024-03-01',
    monthlySalary: 11500,
    absencesDays: 0,
    leaveDays: 1,
  },
};

const DROPDOWNS_BY_FIELD: Record<string, string[]> = {
  employmentStatus: ['Active', 'On Leave', 'Resigned', 'Terminated'],
  accountType: ['Asset', 'Liability', 'Equity', 'Revenue', 'Expense'],
  status: ['Active', 'Overdue', 'Restructured', 'Closed', 'Written Off'],
  restructured: ['Yes', 'No'],
  writtenOff: ['Yes', 'No'],
  branch: ['Head Office', 'Riyadh Central', 'Jeddah North', 'Dammam East', 'Abha South'],
};

const IT_DEPARTMENT_COLUMNS: ExtraDeptColumn[] = [
  { key: 'assetOrRiskId', label: 'IT Risk / Asset ID', labelAr: 'رمز الخطر / الأصل التقني', required: true, type: 'string', description: 'Unique IT risk or system identifier (e.g. IT-RSK-001)', example: 'IT-RSK-001' },
  { key: 'title', label: 'Risk / Incident Title', labelAr: 'عنوان الخطر / الحادثة', required: true, type: 'string', description: 'Clear description of the IT/cyber risk or issue', example: 'Core Banking Server Patch Delay' },
  { key: 'itDomain', label: 'IT Domain', labelAr: 'المجال التقني', required: true, type: 'string', description: 'Cybersecurity, Core Banking, Infrastructure, Access Control, Data Privacy', example: 'Cybersecurity', dropdown: ['Cybersecurity', 'Core Banking', 'Infrastructure', 'Access Control', 'Data Privacy', 'Business Continuity'] },
  { key: 'branch', label: 'Branch / Location', labelAr: 'الفرع / الموقع', required: true, type: 'string', description: 'Affected branch or Head Office', example: 'Head Office', dropdown: ['Head Office', 'Riyadh Central', 'Jeddah North', 'Dammam East', 'Abha South'] },
  { key: 'likelihood', label: 'Likelihood (1-5)', labelAr: 'الاحتمالية (1-5)', required: true, type: 'number', description: 'Integer from 1 (Rare) to 5 (Almost Certain)', example: 3, numFmt: '0' },
  { key: 'impact', label: 'Impact (1-5)', labelAr: 'الأثر (1-5)', required: true, type: 'number', description: 'Integer from 1 (Negligible) to 5 (Catastrophic)', example: 4, numFmt: '0' },
  { key: 'controlEffectiveness', label: 'Control Effectiveness (%)', labelAr: 'فعالية الضوابط (%)', required: false, type: 'number', description: 'Percentage 0-100', example: 60, numFmt: '0' },
  { key: 'owner', label: 'IT Owner', labelAr: 'المسؤول التقني', required: true, type: 'string', description: 'Assigned IT lead or engineer', example: 'IT Security Lead' },
  { key: 'status', label: 'Status', labelAr: 'الحالة', required: true, type: 'string', description: 'Open, Mitigated, Escalated, Closed', example: 'Open', dropdown: ['Open', 'Mitigated', 'Escalated', 'Closed'] },
  { key: 'targetDate', label: 'Target Remediation Date', labelAr: 'تاريخ المعالجة المستهدف', required: false, type: 'date', description: 'YYYY-MM-DD', example: '2027-01-31' },
];

const OPS_DEPARTMENT_COLUMNS: ExtraDeptColumn[] = [
  { key: 'riskId', label: 'Operations Risk ID', labelAr: 'رمز خطر العمليات', required: true, type: 'string', description: 'Unique operational risk identifier', example: 'OPS-RSK-001' },
  { key: 'title', label: 'Risk / Control Issue Title', labelAr: 'عنوان الخطر / الملاحظة', required: true, type: 'string', description: 'Description of operational or compliance issue', example: 'Cash Vault Dual-Custody Exception' },
  { key: 'department', label: 'Department', labelAr: 'القسم', required: true, type: 'string', description: 'Branch Operations, Compliance & Risk, Internal Audit', example: 'Branch Operations', dropdown: ['Branch Operations', 'Compliance & Risk', 'Internal Audit', 'Credit Operations'] },
  { key: 'branch', label: 'Branch', labelAr: 'الفرع', required: true, type: 'string', description: 'Branch name', example: 'Jeddah North', dropdown: ['Head Office', 'Riyadh Central', 'Jeddah North', 'Dammam East', 'Abha South'] },
  { key: 'likelihood', label: 'Likelihood (1-5)', labelAr: 'الاحتمالية (1-5)', required: true, type: 'number', description: 'Integer 1 to 5', example: 3, numFmt: '0' },
  { key: 'impact', label: 'Impact (1-5)', labelAr: 'الأثر (1-5)', required: true, type: 'number', description: 'Integer 1 to 5', example: 4, numFmt: '0' },
  { key: 'controlEffectiveness', label: 'Control Effectiveness (%)', labelAr: 'فعالية الضوابط (%)', required: false, type: 'number', description: 'Percentage 0-100', example: 50, numFmt: '0' },
  { key: 'owner', label: 'Risk Owner', labelAr: 'مالك الخطر', required: true, type: 'string', description: 'Responsible manager', example: 'Salim Al-Badr' },
  { key: 'status', label: 'Status', labelAr: 'الحالة', required: true, type: 'string', description: 'Open, Mitigated, Escalated, Closed', example: 'Open', dropdown: ['Open', 'Mitigated', 'Escalated', 'Closed'] },
  { key: 'reviewDate', label: 'Review Date', labelAr: 'تاريخ المراجعة', required: false, type: 'date', description: 'YYYY-MM-DD', example: '2027-01-15' },
];

function appendTemplateSheetsForCategory(
  wb: ExcelJS.Workbook,
  opts: {
    sheetName: string;
    guideSheetName: string;
    title: string;
    subtitle: string;
    tableName: string;
    columns: ExtraDeptColumn[];
    emptyRowCount?: number;
  }
) {
  const emptyCount = opts.emptyRowCount ?? 20;
  const exampleRow: Record<string, unknown> = {};
  opts.columns.forEach((c) => {
    exampleRow[c.key] = c.example;
  });
  const emptyRows = Array.from({ length: emptyCount }, () => {
    const r: Record<string, unknown> = {};
    opts.columns.forEach((c) => {
      r[c.key] = '';
    });
    return r;
  });

  const ws = addFormattedTableSheet(wb, {
    sheetName: opts.sheetName,
    title: opts.title,
    subtitle: opts.subtitle,
    tableName: opts.tableName,
    tableStyle: 'TableStyleMedium2',
    columns: opts.columns.map((c) => ({
      key: c.key,
      header: c.label,
      numFmt: c.numFmt || (c.type === 'number' ? '#,##0.##' : c.type === 'date' ? 'yyyy-mm-dd' : undefined),
    })),
    rows: [exampleRow, ...emptyRows],
  });

  // Highlight required column headers with subtle sky accent + add cell comments & dropdown validations
  opts.columns.forEach((c, idx) => {
    const colIdx = idx + 1;
    const headerCell = ws.getRow(4).getCell(colIdx);
    headerCell.note = `${c.labelAr}\n${c.required ? 'REQUIRED / إجباري' : 'Optional / اختياري'}\nType: ${c.type}\n${c.description}`;
    if (c.required) {
      headerCell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF0369A1' } };
    }
    if (c.dropdown && c.dropdown.length > 0) {
      const listFormula = `"${c.dropdown.join(',')}"`;
      for (let r = 5; r <= 5 + emptyCount; r++) {
        ws.getCell(r, colIdx).dataValidation = {
          type: 'list',
          allowBlank: !c.required,
          formulae: [listFormula],
          showErrorMessage: true,
          errorTitle: 'Invalid Value',
          error: `Please select one of: ${c.dropdown.join(', ')}`,
        };
      }
    }
  });

  // Add Field Guide sheet explaining every column
  addFormattedTableSheet(wb, {
    sheetName: opts.guideSheetName,
    title: `${opts.title} — Column Guide / دليل الأعمدة`,
    subtitle: 'Fill Row 5+ in the data sheet. Keep Row 4 headers unchanged for 100% error-free auto-mapping.',
    tableName: `${opts.tableName}_Guide`,
    tableStyle: 'TableStyleMedium6',
    columns: [
      { key: 'columnName', header: 'Column Header (EN)', width: 26 },
      { key: 'columnNameAr', header: 'اسم العمود (AR)', width: 26 },
      { key: 'required', header: 'Required?', width: 14, align: 'center' },
      { key: 'type', header: 'Data Type', width: 12, align: 'center' },
      { key: 'example', header: 'Example Value', width: 24 },
      { key: 'description', header: 'Description & Notes', width: 42 },
    ],
    rows: opts.columns.map((c) => ({
      columnName: c.label,
      columnNameAr: c.labelAr,
      required: c.required ? 'YES (Required)' : 'Optional',
      type: c.type.toUpperCase(),
      example: c.example,
      description: c.dropdown ? `${c.description} | Allowed: ${c.dropdown.join(', ')}` : c.description,
    })),
  });
}

function schemaToTemplateColumns(category: DataSourceCategory): ExtraDeptColumn[] {
  const samples = SAMPLE_VALUES_BY_CATEGORY[category];
  return CATEGORY_SCHEMAS[category].map((f) => ({
    key: f.key,
    label: f.label,
    labelAr: f.labelAr,
    required: f.required,
    type: f.type,
    description: f.description,
    example: samples[f.key] ?? '',
    dropdown: DROPDOWNS_BY_FIELD[f.key],
  }));
}

export async function buildDepartmentTemplateBuffer(key: DepartmentTemplateKey): Promise<{
  filename: string;
  buffer: Buffer;
}> {
  const wb = await createFormattedWorkbook();

  const addLoans = () =>
    appendTemplateSheetsForCategory(wb, {
      sheetName: 'Portfolio_Loans',
      guideSheetName: 'Portfolio_Guide',
      title: 'Portfolio & Credit Department — Import Template',
      subtitle: 'قسم المحفظة والائتمان (البورتفوليو) · Blue headers = Required fields · Row 5 is an example row',
      tableName: 'Tbl_Portfolio_Loans',
      columns: schemaToTemplateColumns('loans'),
    });

  const addAccounting = () =>
    appendTemplateSheetsForCategory(wb, {
      sheetName: 'Finance_Accounting',
      guideSheetName: 'Finance_Guide',
      title: 'Finance & Accounting Department — Import Template',
      subtitle: 'قسم المالية والمحاسبة · Blue headers = Required fields · Row 5 is an example row',
      tableName: 'Tbl_Finance_Accounting',
      columns: schemaToTemplateColumns('accounting'),
    });

  const addHris = () =>
    appendTemplateSheetsForCategory(wb, {
      sheetName: 'HRIS_Employees',
      guideSheetName: 'HRIS_Guide',
      title: 'Human Resources (HRIS) Department — Import Template',
      subtitle: 'قسم الموارد البشرية · Blue headers = Required fields · Row 5 is an example row',
      tableName: 'Tbl_HRIS_Employees',
      columns: schemaToTemplateColumns('hris'),
    });

  const addIt = () =>
    appendTemplateSheetsForCategory(wb, {
      sheetName: 'IT_Risk_Register',
      guideSheetName: 'IT_Guide',
      title: 'IT & Cybersecurity Department — Risk & Controls Template',
      subtitle: 'قسم تقنية المعلومات (IT) · Blue headers = Required fields · Row 5 is an example row',
      tableName: 'Tbl_IT_Department',
      columns: IT_DEPARTMENT_COLUMNS,
    });

  const addOps = () =>
    appendTemplateSheetsForCategory(wb, {
      sheetName: 'Operations_Compliance',
      guideSheetName: 'Operations_Guide',
      title: 'Operations, Compliance & Audit — Risk Template',
      subtitle: 'قسم العمليات والالتزام والتدقيق · Blue headers = Required fields · Row 5 is an example row',
      tableName: 'Tbl_Operations_Compliance',
      columns: OPS_DEPARTMENT_COLUMNS,
    });

  let filename = 'MeerSon_Import_Template.xlsx';

  if (key === 'loans') {
    addLoans();
    filename = 'MeerSon_Portfolio_Loans_Template.xlsx';
  } else if (key === 'accounting') {
    addAccounting();
    filename = 'MeerSon_Finance_Accounting_Template.xlsx';
  } else if (key === 'hris') {
    addHris();
    filename = 'MeerSon_HRIS_Employees_Template.xlsx';
  } else if (key === 'it') {
    addIt();
    filename = 'MeerSon_IT_Department_Template.xlsx';
  } else if (key === 'operations') {
    addOps();
    filename = 'MeerSon_Operations_Compliance_Template.xlsx';
  } else {
    // 'all' — Master Multi-Department Workbook
    addLoans();
    addAccounting();
    addHris();
    addIt();
    addOps();
    filename = 'MeerSon_All_Departments_Templates.xlsx';
  }

  return {
    filename,
    buffer: await workbookToBuffer(wb),
  };
}
