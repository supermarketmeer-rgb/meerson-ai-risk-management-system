// ENGINE A: Independent Deterministic Risk Calculation Engine
// Guaranteed 100% AI-free. All formulas are transparent, configurable, documented, and testable.

import type {
  AccountingRecord,
  CreditMetrics,
  EmployeeRecord,
  FinancialMetrics,
  HrMetrics,
  KriDefinition,
  LoanRecord,
  OrganizationSettings,
  RiskLevel,
} from '../src/types.ts';

export const ENGINE_A_FORMULAS = [
  {
    id: 'inherent_risk',
    name: 'Inherent Risk Score',
    formula: 'Likelihood (1–5) × Impact (1–5)',
    description: 'Raw risk exposure before applying internal control effectiveness.',
  },
  {
    id: 'residual_risk',
    name: 'Residual Risk Score',
    formula: 'round(Inherent Score × (1 - Control Effectiveness Weight))',
    description: 'Net exposure after mitigating control factor (default: Effective 50%, Partially 25%, Ineffective 0%).',
  },
  {
    id: 'par_n',
    name: 'Portfolio at Risk (PAR N)',
    formula: 'Σ(Exposure of loans where Days Past Due >= N) ÷ Σ(Total Portfolio Exposure) × 100',
    description: 'Configurable exposure basis: Outstanding Principal, Gross Exposure, or Principal + Accrued Interest.',
  },
  {
    id: 'collection_rate',
    name: 'Collection Ratio',
    formula: 'Σ(Installments Paid) ÷ Σ(Installments Due) × 100',
    description: 'Measures actual periodic repayment collected against scheduled installment obligations.',
  },
  {
    id: 'default_rate',
    name: 'Default Rate',
    formula: 'Σ(Exposure where DPD >= 90 or Written Off) ÷ Σ(Total Portfolio Exposure) × 100',
    description: 'Share of portfolio in deep default status.',
  },
  {
    id: 'liquidity_ratio',
    name: 'Liquidity Coverage Ratio',
    formula: 'Cash & Liquid Assets ÷ Current Liabilities',
    description: 'Short-term institutional solvency indicator derived from accounting records.',
  },
  {
    id: 'budget_variance',
    name: 'Budget Variance %',
    formula: '(Actual Amount - Budget Amount) ÷ Budget Amount × 100',
    description: 'Monitors spending/revenue deviation from approved financial budget.',
  },
  {
    id: 'kri_status',
    name: 'KRI Threshold Classification',
    formula: 'lower_better: val <= Green -> Green, <= Amber -> Amber, else Red (inverted for higher_better)',
    description: 'Deterministic threshold evaluation for automated alerting.',
  },
];

function safeDiv(numerator: number, denominator: number, multiplier = 1): number {
  if (!Number.isFinite(denominator) || denominator === 0) return 0;
  return Number(((numerator / denominator) * multiplier).toFixed(2));
}

export function classifyRiskLevel(score: number, settings: OrganizationSettings): RiskLevel {
  const { lowMax, moderateMax, highMax } = settings.riskMatrixThresholds;
  if (score <= lowMax) return 'Low';
  if (score <= moderateMax) return 'Moderate';
  if (score <= highMax) return 'High';
  return 'Critical';
}

export function calculateRiskScores(
  likelihood: number,
  impact: number,
  controlEffectiveness: 'Effective' | 'Partially Effective' | 'Ineffective',
  settings: OrganizationSettings
): {
  inherentScore: number;
  residualScore: number;
  riskLevel: RiskLevel;
  residualLevel: RiskLevel;
  appetiteStatus: 'Within Appetite' | 'Near Tolerance' | 'Above Appetite';
} {
  const clampedL = Math.max(1, Math.min(5, Math.round(likelihood)));
  const clampedI = Math.max(1, Math.min(5, Math.round(impact)));
  const inherentScore = clampedL * clampedI;

  let weight = 0;
  if (controlEffectiveness === 'Effective') {
    weight = settings.controlEffectivenessWeights.effective;
  } else if (controlEffectiveness === 'Partially Effective') {
    weight = settings.controlEffectivenessWeights.partiallyEffective;
  } else {
    weight = settings.controlEffectivenessWeights.ineffective;
  }

  const residualScore = Math.max(1, Math.round(inherentScore * (1 - weight)));
  const riskLevel = classifyRiskLevel(inherentScore, settings);
  const residualLevel = classifyRiskLevel(residualScore, settings);

  let appetiteStatus: 'Within Appetite' | 'Near Tolerance' | 'Above Appetite' = 'Within Appetite';
  if (residualScore > settings.riskMatrixThresholds.highMax) {
    appetiteStatus = 'Above Appetite';
  } else if (residualScore > settings.riskMatrixThresholds.moderateMax) {
    appetiteStatus = 'Near Tolerance';
  }

  return { inherentScore, residualScore, riskLevel, residualLevel, appetiteStatus };
}

function getExposureValue(loan: LoanRecord, methodology: OrganizationSettings['parMethodology']): number {
  if (methodology === 'principal_plus_interest') {
    return (loan.outstandingPrincipal || 0) + (loan.accruedInterest || 0);
  }
  if (methodology === 'gross_exposure') {
    return Math.max(loan.outstandingPrincipal || 0, loan.disbursedAmount || 0);
  }
  return loan.outstandingPrincipal || 0;
}

export function calculateCreditMetrics(
  loans: LoanRecord[],
  reportingPeriod: string,
  settings: OrganizationSettings
): CreditMetrics {
  const methodology = settings.parMethodology;
  const activeLoans = loans.filter((l) => !l.writtenOff && l.status.toLowerCase() !== 'closed');

  const totalDisbursed = loans.reduce((s, l) => s + (l.disbursedAmount || 0), 0);
  const totalOutstandingPrincipal = activeLoans.reduce((s, l) => s + (l.outstandingPrincipal || 0), 0);
  const totalExposure = activeLoans.reduce((s, l) => s + getExposureValue(l, methodology), 0);
  const totalOverdueAmount = activeLoans.reduce((s, l) => s + (l.overdueAmount || 0), 0);
  const totalDue = activeLoans.reduce((s, l) => s + (l.installmentDue || 0), 0);
  const totalPaid = activeLoans.reduce((s, l) => s + (l.installmentPaid || 0), 0);

  const calcParBucket = (minDpd: number) => {
    const matched = activeLoans.filter((l) => (l.daysPastDue || 0) >= minDpd);
    const amount = Number(matched.reduce((s, l) => s + getExposureValue(l, methodology), 0).toFixed(2));
    return {
      amount,
      count: matched.length,
      ratio: safeDiv(amount, totalExposure, 100),
    };
  };

  const par1 = calcParBucket(1);
  const par7 = calcParBucket(7);
  const par30 = calcParBucket(30);
  const par60 = calcParBucket(60);
  const par90 = calcParBucket(90);

  const writtenOffAmt = loans.filter((l) => l.writtenOff).reduce((s, l) => s + (l.outstandingPrincipal || 0), 0);
  const restructuredAmt = activeLoans.filter((l) => l.restructured).reduce((s, l) => s + getExposureValue(l, methodology), 0);
  const defaultExposure = par90.amount + writtenOffAmt;
  const totalDenomWithWriteOff = totalExposure + writtenOffAmt;

  // Branch aggregation
  const branchMap = new Map<string, LoanRecord[]>();
  for (const l of activeLoans) {
    const key = l.branch || 'Unassigned';
    const arr = branchMap.get(key) ?? [];
    arr.push(l);
    branchMap.set(key, arr);
  }
  const branchBreakdown = Array.from(branchMap.entries())
    .map(([branch, list]) => {
      const exp = list.reduce((s, l) => s + getExposureValue(l, methodology), 0);
      const ov = list.reduce((s, l) => s + (l.overdueAmount || 0), 0);
      const p30Amt = list.filter((l) => l.daysPastDue >= 30).reduce((s, l) => s + getExposureValue(l, methodology), 0);
      const due = list.reduce((s, l) => s + (l.installmentDue || 0), 0);
      const paid = list.reduce((s, l) => s + (l.installmentPaid || 0), 0);
      return {
        branch,
        loans: list.length,
        outstanding: Number(exp.toFixed(2)),
        overdue: Number(ov.toFixed(2)),
        par30Ratio: safeDiv(p30Amt, exp, 100),
        collectionRate: due > 0 ? Math.min(100, safeDiv(paid, due, 100)) : 0,
        sharePct: safeDiv(exp, totalExposure, 100),
      };
    })
    .sort((a, b) => b.outstanding - a.outstanding);

  // Sector aggregation
  const sectorMap = new Map<string, LoanRecord[]>();
  for (const l of activeLoans) {
    const key = l.sector || 'General';
    const arr = sectorMap.get(key) ?? [];
    arr.push(l);
    sectorMap.set(key, arr);
  }
  const sectorBreakdown = Array.from(sectorMap.entries())
    .map(([sector, list]) => {
      const exp = list.reduce((s, l) => s + getExposureValue(l, methodology), 0);
      const p30Amt = list.filter((l) => l.daysPastDue >= 30).reduce((s, l) => s + getExposureValue(l, methodology), 0);
      return {
        sector,
        loans: list.length,
        outstanding: Number(exp.toFixed(2)),
        sharePct: safeDiv(exp, totalExposure, 100),
        par30Ratio: safeDiv(p30Amt, exp, 100),
      };
    })
    .sort((a, b) => b.outstanding - a.outstanding);

  // Officer aggregation
  const officerMap = new Map<string, LoanRecord[]>();
  for (const l of activeLoans) {
    const key = l.loanOfficer || 'Unassigned';
    const arr = officerMap.get(key) ?? [];
    arr.push(l);
    officerMap.set(key, arr);
  }
  const officerBreakdown = Array.from(officerMap.entries())
    .map(([officer, list]) => {
      const exp = list.reduce((s, l) => s + getExposureValue(l, methodology), 0);
      const ov = list.reduce((s, l) => s + (l.overdueAmount || 0), 0);
      const p30Amt = list.filter((l) => l.daysPastDue >= 30).reduce((s, l) => s + getExposureValue(l, methodology), 0);
      const due = list.reduce((s, l) => s + (l.installmentDue || 0), 0);
      const paid = list.reduce((s, l) => s + (l.installmentPaid || 0), 0);
      return {
        officer,
        branch: list[0]?.branch || 'Unknown',
        loans: list.length,
        outstanding: Number(exp.toFixed(2)),
        overdue: Number(ov.toFixed(2)),
        par30Ratio: safeDiv(p30Amt, exp, 100),
        collectionRate: due > 0 ? Math.min(100, safeDiv(paid, due, 100)) : 0,
      };
    })
    .sort((a, b) => b.par30Ratio - a.par30Ratio);

  // Top 5 borrower concentration
  const borrowerMap = new Map<string, number>();
  for (const l of activeLoans) {
    const bKey = l.borrowerId || l.borrowerName;
    borrowerMap.set(bKey, (borrowerMap.get(bKey) || 0) + getExposureValue(l, methodology));
  }
  const top5Sum = Array.from(borrowerMap.values())
    .sort((a, b) => b - a)
    .slice(0, 5)
    .reduce((s, v) => s + v, 0);

  return {
    reportingPeriod,
    methodology,
    totalLoans: loans.length,
    activeLoans: activeLoans.length,
    totalDisbursed: Number(totalDisbursed.toFixed(2)),
    totalOutstandingPrincipal: Number(totalOutstandingPrincipal.toFixed(2)),
    totalExposure: Number(totalExposure.toFixed(2)),
    totalOverdueAmount: Number(totalOverdueAmount.toFixed(2)),
    delinquentLoansCount: par1.count,
    par1,
    par7,
    par30,
    par60,
    par90,
    defaultRate: safeDiv(defaultExposure, totalDenomWithWriteOff, 100),
    collectionRate: totalDue > 0 ? Math.min(100, safeDiv(totalPaid, totalDue, 100)) : 0,
    repaymentRate: totalDisbursed > 0 ? Math.min(100, safeDiv(totalDisbursed - totalOverdueAmount, totalDisbursed, 100)) : 0,
    writeOffRate: safeDiv(writtenOffAmt, totalDisbursed, 100),
    restructuredRatio: safeDiv(restructuredAmt, totalExposure, 100),
    branchBreakdown,
    sectorBreakdown,
    officerBreakdown,
    borrowerConcentrationTop5Pct: safeDiv(top5Sum, totalExposure, 100),
    layer: 'calculated_indicator',
  };
}

export function calculateFinancialMetrics(
  records: AccountingRecord[],
  reportingPeriod: string
): FinancialMetrics {
  let totalRevenue = 0;
  let totalExpenses = 0;
  let totalBudget = 0;
  let totalActual = 0;
  let cashAndLiquidity = 0;
  let currentLiabilities = 0;
  let totalDebits = 0;
  let totalCredits = 0;

  const branchMap = new Map<
    string,
    { revenue: number; expenses: number; budget: number; actual: number; cashBalance: number }
  >();

  for (const r of records) {
    const t = (r.accountType || '').toLowerCase();
    const bKey = r.branch || 'Head Office';
    const bEntry = branchMap.get(bKey) || { revenue: 0, expenses: 0, budget: 0, actual: 0, cashBalance: 0 };

    totalBudget += r.budgetAmount || 0;
    totalActual += r.actualAmount || 0;
    totalDebits += r.debitAmount || 0;
    totalCredits += r.creditAmount || 0;
    bEntry.budget += r.budgetAmount || 0;
    bEntry.actual += r.actualAmount || 0;

    if (t.includes('revenue') || t.includes('income')) {
      totalRevenue += r.actualAmount || r.creditAmount || 0;
      bEntry.revenue += r.actualAmount || r.creditAmount || 0;
    } else if (t.includes('expense') || t.includes('cost')) {
      totalExpenses += r.actualAmount || r.debitAmount || 0;
      bEntry.expenses += r.actualAmount || r.debitAmount || 0;
    } else if (t.includes('asset') || t.includes('cash')) {
      cashAndLiquidity += r.cashBalance || r.actualAmount || r.debitAmount || 0;
      bEntry.cashBalance += r.cashBalance || r.actualAmount || 0;
    } else if (t.includes('liabilit')) {
      currentLiabilities += r.actualAmount || r.creditAmount || 0;
    } else if (r.cashBalance) {
      cashAndLiquidity += r.cashBalance;
      bEntry.cashBalance += r.cashBalance;
    }

    branchMap.set(bKey, bEntry);
  }

  const budgetVarianceAmount = Number((totalActual - totalBudget).toFixed(2));

  return {
    reportingPeriod,
    totalRevenue: Number(totalRevenue.toFixed(2)),
    totalExpenses: Number(totalExpenses.toFixed(2)),
    netSurplus: Number((totalRevenue - totalExpenses).toFixed(2)),
    totalBudget: Number(totalBudget.toFixed(2)),
    totalActual: Number(totalActual.toFixed(2)),
    budgetVarianceAmount,
    budgetVariancePct: safeDiv(budgetVarianceAmount, totalBudget, 100),
    cashAndLiquidity: Number(cashAndLiquidity.toFixed(2)),
    currentLiabilities: Number(currentLiabilities.toFixed(2)),
    liquidityRatio: currentLiabilities > 0 ? safeDiv(cashAndLiquidity, currentLiabilities, 1) : 0,
    expenseToRevenueRatio: totalRevenue > 0 ? safeDiv(totalExpenses, totalRevenue, 100) : 0,
    totalDebits: Number(totalDebits.toFixed(2)),
    totalCredits: Number(totalCredits.toFixed(2)),
    trialBalanceDifference: Number((totalDebits - totalCredits).toFixed(2)),
    branchFinancials: Array.from(branchMap.entries()).map(([branch, v]) => ({
      branch,
      revenue: Number(v.revenue.toFixed(2)),
      expenses: Number(v.expenses.toFixed(2)),
      budget: Number(v.budget.toFixed(2)),
      actual: Number(v.actual.toFixed(2)),
      variancePct: safeDiv(v.actual - v.budget, v.budget, 100),
      cashBalance: Number(v.cashBalance.toFixed(2)),
    })),
    layer: 'calculated_indicator',
  };
}

export function calculateHrMetrics(records: EmployeeRecord[], reportingPeriod: string): HrMetrics {
  const totalEmployees = records.length;
  const activeEmployees = records.filter((r) => {
    const s = (r.employmentStatus || '').toLowerCase();
    return s === 'active' || s === 'employed' || s === 'full-time' || s === '';
  }).length;
  const inactiveEmployees = Math.max(0, totalEmployees - activeEmployees);
  const totalPayroll = records.reduce((s, r) => s + (r.monthlySalary || 0), 0);
  const totalAbsences = records.reduce((s, r) => s + (r.absencesDays || 0), 0);
  const expectedWorkDays = Math.max(1, activeEmployees * 22);

  const branchMap = new Map<string, { headcount: number; active: number; absences: number; payroll: number }>();
  const deptMap = new Map<string, { headcount: number; payroll: number }>();

  for (const r of records) {
    const bKey = r.branch || 'Head Office';
    const b = branchMap.get(bKey) || { headcount: 0, active: 0, absences: 0, payroll: 0 };
    b.headcount += 1;
    const isActive = (r.employmentStatus || '').toLowerCase() === 'active';
    if (isActive) b.active += 1;
    b.absences += r.absencesDays || 0;
    b.payroll += r.monthlySalary || 0;
    branchMap.set(bKey, b);

    const dKey = r.department || 'General';
    const d = deptMap.get(dKey) || { headcount: 0, payroll: 0 };
    d.headcount += 1;
    d.payroll += r.monthlySalary || 0;
    deptMap.set(dKey, d);
  }

  return {
    reportingPeriod,
    totalEmployees,
    activeEmployees,
    inactiveEmployees,
    turnoverRatePct: safeDiv(inactiveEmployees, totalEmployees, 100),
    absenceRatePct: safeDiv(totalAbsences, expectedWorkDays, 100),
    totalPayroll: Number(totalPayroll.toFixed(2)),
    branchStaffing: Array.from(branchMap.entries()).map(([branch, v]) => ({
      branch,
      headcount: v.headcount,
      active: v.active,
      absences: v.absences,
      payroll: Number(v.payroll.toFixed(2)),
    })),
    departmentStaffing: Array.from(deptMap.entries()).map(([department, v]) => ({
      department,
      headcount: v.headcount,
      payroll: Number(v.payroll.toFixed(2)),
    })),
    layer: 'calculated_indicator',
  };
}

export function evaluateKriStatus(
  value: number,
  greenThreshold: number,
  amberThreshold: number,
  direction: 'lower_better' | 'higher_better'
): 'Green' | 'Amber' | 'Red' {
  if (direction === 'lower_better') {
    if (value <= greenThreshold) return 'Green';
    if (value <= amberThreshold) return 'Amber';
    return 'Red';
  }
  if (value >= greenThreshold) return 'Green';
  if (value >= amberThreshold) return 'Amber';
  return 'Red';
}

export function runDeterministicEngineSelfTest(settings: OrganizationSettings): {
  passed: number;
  failed: number;
  cases: Array<{ name: string; expected: string; actual: string; ok: boolean }>;
} {
  const cases: Array<{ name: string; expected: string; actual: string; ok: boolean }> = [];

  // Test 1: Inherent & Residual Score
  const r = calculateRiskScores(4, 4, 'Effective', settings);
  cases.push({
    name: 'Inherent Risk (4 × 4)',
    expected: '16 (High)',
    actual: `${r.inherentScore} (${r.riskLevel})`,
    ok: r.inherentScore === 16,
  });

  // Test 2: PAR 30 on deterministic fixture
  const sampleLoans: LoanRecord[] = [
    {
      internalId: 't1', loanId: 'T-1', borrowerId: 'B1', borrowerName: 'A', branch: 'North', sector: 'Trade',
      loanOfficer: 'O1', disbursedAmount: 1000, outstandingPrincipal: 800, overdueAmount: 0, accruedInterest: 20,
      daysPastDue: 0, installmentDue: 100, installmentPaid: 100, restructured: false, writtenOff: false, status: 'Active',
      disbursementDate: '2026-01-01', rawOriginal: {},
      lineage: { sourceSystem: 'Test', importBatchId: 'T', reportingPeriod: '2026-12', importedAt: '', dataVersion: 1, validationStatus: 'valid', layer: 'normalized_internal' },
    },
    {
      internalId: 't2', loanId: 'T-2', borrowerId: 'B2', borrowerName: 'B', branch: 'North', sector: 'Agri',
      loanOfficer: 'O1', disbursedAmount: 1000, outstandingPrincipal: 200, overdueAmount: 100, accruedInterest: 10,
      daysPastDue: 45, installmentDue: 100, installmentPaid: 50, restructured: false, writtenOff: false, status: 'Overdue',
      disbursementDate: '2026-01-01', rawOriginal: {},
      lineage: { sourceSystem: 'Test', importBatchId: 'T', reportingPeriod: '2026-12', importedAt: '', dataVersion: 1, validationStatus: 'valid', layer: 'normalized_internal' },
    },
  ];
  const cm = calculateCreditMetrics(sampleLoans, '2026-12', { ...settings, parMethodology: 'outstanding_principal' });
  cases.push({
    name: 'PAR 30 Calculation (200 / 1000)',
    expected: '20%',
    actual: `${cm.par30.ratio}%`,
    ok: cm.par30.ratio === 20,
  });
  cases.push({
    name: 'Collection Ratio (150 / 200)',
    expected: '75%',
    actual: `${cm.collectionRate}%`,
    ok: cm.collectionRate === 75,
  });

  // Test 3: KRI Evaluation
  const k1 = evaluateKriStatus(6.5, 3, 5, 'lower_better');
  cases.push({
    name: 'KRI Threshold Breach (6.5 vs Amber 5)',
    expected: 'Red',
    actual: k1,
    ok: k1 === 'Red',
  });
  const k2 = evaluateKriStatus(96, 95, 90, 'higher_better');
  cases.push({
    name: 'KRI Higher-is-Better (96 vs Green 95)',
    expected: 'Green',
    actual: k2,
    ok: k2 === 'Green',
  });

  const passed = cases.filter((c) => c.ok).length;
  return { passed, failed: cases.length - passed, cases };
}
