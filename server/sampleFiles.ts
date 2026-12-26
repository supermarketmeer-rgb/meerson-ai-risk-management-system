// Generates realistic downloadable XLSX sample workbooks for HRIS, Accounting, and Loan Portfolio
// using dynamic/varied column headers so users can test auto-mapping, duplicate detection, and reconciliation.

import * as XLSX from 'xlsx';
import type { DataSourceCategory } from '../src/types.ts';

export function buildSampleWorkbookBuffer(category: DataSourceCategory, variant: 'standard' | 'alt_headers' = 'standard'): {
  filename: string;
  buffer: Buffer;
} {
  const wb = XLSX.utils.book_new();

  if (category === 'hris') {
    const rows =
      variant === 'alt_headers'
        ? [
            {
              'رقم الموظف': 'EMP-201',
              'الاسم الكامل': 'Tariq Al-Mansoor',
              'المسمى الوظيفي': 'Branch Manager',
              'القسم': 'Branch Operations',
              'الفرع': 'Riyadh Central',
              'المسؤول المباشر': 'VP Operations',
              'الحالة الوظيفية': 'Active',
              'تاريخ التعيين': '2022-03-14',
              'الراتب الشهري': 14200,
              'أيام الغياب': 1,
              'أيام الإجازة': 2,
            },
            {
              'رقم الموظف': 'EMP-202',
              'الاسم الكامل': 'Lina Haddad',
              'المسمى الوظيفي': 'Senior Loan Officer',
              'القسم': 'Credit Operations',
              'الفرع': 'Jeddah North',
              'المسؤول المباشر': 'Nasser Qasimi',
              'الحالة الوظيفية': 'Active',
              'تاريخ التعيين': '2023-01-10',
              'الراتب الشهري': 9100,
              'أيام الغياب': 0,
              'أيام الإجازة': 1,
            },
            {
              'رقم الموظف': 'EMP-203',
              'الاسم الكامل': 'Karim Saleh',
              'المسمى الوظيفي': 'Internal Auditor',
              'القسم': 'Internal Audit',
              'الفرع': 'Head Office',
              'المسؤول المباشر': 'Chief Audit Officer',
              'الحالة الوظيفية': 'Active',
              'تاريخ التعيين': '2024-02-01',
              'الراتب الشهري': 11500,
              'أيام الغياب': 2,
              'أيام الإجازة': 0,
            },
          ]
        : [
            {
              Emp_ID: 'EMP-101',
              Employee_Name: 'Amira Al-Rashid',
              Title: 'Head of Credit',
              Dept: 'Credit Operations',
              Office: 'Head Office',
              Direct_Supervisor: 'CEO',
              Status: 'Active',
              Join_Date: '2020-04-01',
              Monthly_Salary: 18500,
              Absent_Days: 0,
              Leave_Days: 1,
            },
            {
              Emp_ID: 'EMP-102',
              Employee_Name: 'Omar Farooq',
              Title: 'Branch Manager',
              Dept: 'Branch Operations',
              Office: 'Jeddah North',
              Direct_Supervisor: 'Head of Operations',
              Status: 'Active',
              Join_Date: '2021-06-15',
              Monthly_Salary: 13800,
              Absent_Days: 1,
              Leave_Days: 2,
            },
            {
              Emp_ID: 'EMP-109',
              Employee_Name: 'Yousef Nabil',
              Title: 'Loan Officer',
              Dept: 'Credit Operations',
              Office: 'Dammam East',
              Direct_Supervisor: 'Branch Manager',
              Status: 'Active',
              Join_Date: '2024-09-01',
              Monthly_Salary: 7900,
              Absent_Days: 0,
              Leave_Days: 0,
            },
            {
              Emp_ID: 'EMP-109', // Intentional duplicate for testing detection!
              Employee_Name: 'Yousef Nabil',
              Title: 'Loan Officer',
              Dept: 'Credit Operations',
              Office: 'Dammam East',
              Direct_Supervisor: 'Branch Manager',
              Status: 'Active',
              Join_Date: '2024-09-01',
              Monthly_Salary: 7900,
              Absent_Days: 0,
              Leave_Days: 0,
            },
          ];
    const ws = XLSX.utils.json_to_sheet(rows);
    XLSX.utils.book_append_sheet(wb, ws, 'HRIS_Staff_Export');
    return {
      filename: variant === 'alt_headers' ? 'MeerSon_HRIS_Arabic_Sample.xlsx' : 'MeerSon_HRIS_Employees_Sample.xlsx',
      buffer: XLSX.write(wb, { type: 'buffer', bookType: 'xlsx' }),
    };
  }

  if (category === 'accounting') {
    const rows = [
      {
        GL_Code: '4101',
        Account_Title: 'Microfinance Interest Income',
        Group: 'Revenue',
        Cost_Center: 'Riyadh Central',
        Planned_Budget: 420000,
        Actual_Balance: 405000,
        DR: 0,
        CR: 405000,
        Cash_Position: 0,
        As_Of_Date: '2026-12-31',
      },
      {
        GL_Code: '5201',
        Account_Title: 'Field Branch Operating Expenses',
        Group: 'Expense',
        Cost_Center: 'Jeddah North',
        Planned_Budget: 120000,
        Actual_Balance: 148500,
        DR: 148500,
        CR: 0,
        Cash_Position: 0,
        As_Of_Date: '2026-12-31',
      },
      {
        GL_Code: '1101',
        Account_Title: 'Branch Vault & Bank Cash',
        Group: 'Asset',
        Cost_Center: 'Head Office',
        Planned_Budget: 650000,
        Actual_Balance: 690000,
        DR: 690000,
        CR: 0,
        Cash_Position: 690000,
        As_Of_Date: '2026-12-31',
      },
      {
        GL_Code: '2101',
        Account_Title: 'Short-Term Funding Payables',
        Group: 'Liability',
        Cost_Center: 'Head Office',
        Planned_Budget: 410000,
        Actual_Balance: 433500,
        DR: 0,
        CR: 433500,
        Cash_Position: 0,
        As_Of_Date: '2026-12-31',
      },
    ];
    const ws = XLSX.utils.json_to_sheet(rows);
    XLSX.utils.book_append_sheet(wb, ws, 'Trial_Balance_Dec2026');
    return {
      filename: 'MeerSon_Accounting_TrialBalance_Sample.xlsx',
      buffer: XLSX.write(wb, { type: 'buffer', bookType: 'xlsx' }),
    };
  }

  // Loans
  const rows = [
    {
      Loan_No: 'LN-2026-901',
      Client_ID: 'BR-901',
      Client_Name: 'Al-Noor Bakery LLC',
      Branch_Name: 'Riyadh Central',
      Product_Sector: 'Trade',
      Credit_Officer: 'Hana Al-Otaibi',
      Loan_Amount: 45000,
      Principal_Balance: 32000,
      Arrears_Amount: 0,
      Fees_Due: 420,
      Days_Overdue: 0,
      Scheduled_Payment: 3200,
      Collected_Amount: 3200,
      Restructured: 'No',
      WriteOff: 'No',
      State: 'Active',
      Issue_Date: '2026-04-12',
    },
    {
      Loan_No: 'LN-2026-902',
      Client_ID: 'BR-902',
      Client_Name: 'Maha Sewing Workshop',
      Branch_Name: 'Jeddah North',
      Product_Sector: 'Services',
      Credit_Officer: 'Faisal Al-Harbi',
      Loan_Amount: 28000,
      Principal_Balance: 19500,
      Arrears_Amount: 4600,
      Fees_Due: 310,
      Days_Overdue: 48,
      Scheduled_Payment: 2300,
      Collected_Amount: 0,
      Restructured: 'No',
      WriteOff: 'No',
      State: 'Overdue',
      Issue_Date: '2026-03-01',
    },
    {
      Loan_No: 'LN-2026-903',
      Client_ID: 'BR-903',
      Client_Name: 'Green Valley Dates',
      Branch_Name: 'Dammam East',
      Product_Sector: 'Agriculture',
      Credit_Officer: 'Sami Al-Zahrani',
      Loan_Amount: 60000,
      Principal_Balance: 44000,
      Arrears_Amount: 11000,
      Fees_Due: 680,
      Days_Overdue: 95,
      Scheduled_Payment: 5500,
      Collected_Amount: 1100,
      Restructured: 'Yes',
      WriteOff: 'No',
      State: 'Overdue',
      Issue_Date: '2025-11-18',
    },
  ];
  const ws = XLSX.utils.json_to_sheet(rows);
  XLSX.utils.book_append_sheet(wb, ws, 'Active_Loan_Book');
  return {
    filename: 'MeerSon_Loan_Portfolio_Sample.xlsx',
    buffer: XLSX.write(wb, { type: 'buffer', bookType: 'xlsx' }),
  };
}
