// ENGINE B: Independent Data Analytics Engine
// Historical comparisons, monthly trends, branch/department benchmarks,
// rule-based anomaly detection, and data quality monitoring — ZERO AI API required.

import type {
  AccountingRecord,
  ActionPlanItem,
  AnalyticsReport,
  Branch,
  CreditMetrics,
  Department,
  EmployeeRecord,
  FinancialMetrics,
  HrMetrics,
  ImportBatch,
  IncidentItem,
  LoanRecord,
  OrganizationSettings,
  RiskItem,
} from '../src/types.ts';
import { calculateCreditMetrics } from './riskEngine.ts';

export function runDataAnalyticsEngine(params: {
  branches: Branch[];
  departments: Department[];
  risks: RiskItem[];
  incidents: IncidentItem[];
  actions: ActionPlanItem[];
  loans: LoanRecord[];
  accounting: AccountingRecord[];
  employees: EmployeeRecord[];
  batches: ImportBatch[];
  creditMetrics: CreditMetrics;
  financialMetrics: FinancialMetrics;
  hrMetrics: HrMetrics;
  settings: OrganizationSettings;
}): AnalyticsReport {
  const {
    branches,
    departments,
    risks,
    incidents,
    actions,
    loans,
    accounting,
    employees,
    batches,
    creditMetrics,
    financialMetrics,
    hrMetrics,
    settings,
  } = params;

  // 1. Historical Credit Trends across stored reporting periods
  const periods = Array.from(new Set(loans.map((l) => l.lineage.reportingPeriod))).sort();
  const historicalCreditTrends = periods.map((period) => {
    const periodLoans = loans.filter((l) => l.lineage.reportingPeriod === period);
    const m = calculateCreditMetrics(periodLoans, period, settings);
    return {
      period,
      outstanding: m.totalExposure,
      par30Ratio: m.par30.ratio,
      par90Ratio: m.par90.ratio,
      collectionRate: m.collectionRate,
      loanCount: m.activeLoans,
    };
  });

  // 2. Branch Comparison
  const branchComparison = branches.map((b) => {
    const bRisks = risks.filter((r) => r.branchId === b.id && r.status !== 'Archived' && r.status !== 'Closed');
    const criticalHighRisks = bRisks.filter((r) => r.residualLevel === 'Critical' || r.residualLevel === 'High').length;
    const bIncidents = incidents.filter((i) => i.branchId === b.id);
    const incidentLoss = bIncidents.reduce((s, i) => s + (i.financialImpact || 0), 0);
    const creditBranch = creditMetrics.branchBreakdown.find(
      (cb) => cb.branch.toLowerCase() === b.name.toLowerCase() || cb.branch.toLowerCase() === b.code.toLowerCase()
    );
    const hrBranch = hrMetrics.branchStaffing.find(
      (hb) => hb.branch.toLowerCase() === b.name.toLowerCase() || hb.branch.toLowerCase() === b.code.toLowerCase()
    );
    const par30Ratio = creditBranch?.par30Ratio ?? 0;
    const compositeRiskIndex = Number(
      Math.min(100, criticalHighRisks * 14 + bIncidents.length * 7 + par30Ratio * 4.5).toFixed(1)
    );
    return {
      branch: b.name,
      openRisks: bRisks.length,
      criticalHighRisks,
      incidents: bIncidents.length,
      incidentLoss,
      par30Ratio,
      headcount: hrBranch?.headcount ?? 0,
      compositeRiskIndex,
    };
  });

  // 3. Department Comparison
  const departmentComparison = departments.map((d) => {
    const dRisks = risks.filter((r) => r.departmentId === d.id && r.status !== 'Archived');
    const avgResidualScore =
      dRisks.length > 0
        ? Number((dRisks.reduce((s, r) => s + r.residualScore, 0) / dRisks.length).toFixed(1))
        : 0;
    const openActions = actions.filter((a) => a.departmentId === d.id && a.status !== 'Completed').length;
    const dIncidents = incidents.filter((i) => i.departmentId === d.id).length;
    return {
      department: d.name,
      risks: dRisks.length,
      avgResidualScore,
      openActions,
      incidents: dIncidents,
    };
  });

  // 4. Rule-Based Anomaly Detection (100% deterministic thresholds)
  const anomalies: AnalyticsReport['anomalies'] = [];

  if (creditMetrics.par30.ratio > settings.parThresholds.par30Max) {
    anomalies.push({
      id: 'ANOM-CR-PAR30',
      domain: 'Credit',
      severity: creditMetrics.par30.ratio > settings.parThresholds.par30Max * 1.4 ? 'Critical' : 'Warning',
      title: 'Portfolio at Risk (PAR 30) Exceeds Threshold',
      metric: 'PAR 30',
      observedValue: `${creditMetrics.par30.ratio}%`,
      thresholdValue: `<= ${settings.parThresholds.par30Max}%`,
      rule: 'credit.par30 > org.parThresholds.par30Max',
      sourcePeriod: creditMetrics.reportingPeriod,
    });
  }

  for (const b of creditMetrics.branchBreakdown) {
    if (b.par30Ratio > settings.parThresholds.par30Max * 1.25) {
      anomalies.push({
        id: `ANOM-BR-${b.branch.replace(/\s+/g, '-')}`,
        domain: 'Credit',
        severity: 'Critical',
        title: `Elevated Delinquency in ${b.branch}`,
        metric: 'Branch PAR 30',
        observedValue: `${b.par30Ratio}%`,
        thresholdValue: `<= ${(settings.parThresholds.par30Max * 1.25).toFixed(1)}%`,
        rule: 'branch.par30 > par30Max × 1.25',
        sourcePeriod: creditMetrics.reportingPeriod,
      });
    }
    if (b.sharePct > settings.concentrationLimits.maxBranchSharePct) {
      anomalies.push({
        id: `ANOM-CONC-${b.branch.replace(/\s+/g, '-')}`,
        domain: 'Credit',
        severity: 'Warning',
        title: `Branch Portfolio Concentration Exceeded (${b.branch})`,
        metric: 'Branch Share %',
        observedValue: `${b.sharePct}%`,
        thresholdValue: `<= ${settings.concentrationLimits.maxBranchSharePct}%`,
        rule: 'branch.sharePct > org.maxBranchSharePct',
        sourcePeriod: creditMetrics.reportingPeriod,
      });
    }
  }

  for (const s of creditMetrics.sectorBreakdown) {
    if (s.sharePct > settings.concentrationLimits.maxSectorSharePct) {
      anomalies.push({
        id: `ANOM-SEC-${s.sector.replace(/\s+/g, '-')}`,
        domain: 'Credit',
        severity: 'Warning',
        title: `Sector Concentration Limit Exceeded (${s.sector})`,
        metric: 'Sector Share %',
        observedValue: `${s.sharePct}%`,
        thresholdValue: `<= ${settings.concentrationLimits.maxSectorSharePct}%`,
        rule: 'sector.sharePct > org.maxSectorSharePct',
        sourcePeriod: creditMetrics.reportingPeriod,
      });
    }
  }

  if (Math.abs(financialMetrics.trialBalanceDifference) > 0.01) {
    anomalies.push({
      id: 'ANOM-FIN-TB',
      domain: 'Financial',
      severity: 'Critical',
      title: 'Trial Balance Out of Balance',
      metric: 'Debits - Credits',
      observedValue: `${financialMetrics.trialBalanceDifference.toLocaleString()}`,
      thresholdValue: '0.00',
      rule: 'abs(totalDebits - totalCredits) > 0.01',
      sourcePeriod: financialMetrics.reportingPeriod,
    });
  }

  if (Math.abs(financialMetrics.budgetVariancePct) > 10) {
    anomalies.push({
      id: 'ANOM-FIN-BUD',
      domain: 'Financial',
      severity: Math.abs(financialMetrics.budgetVariancePct) > 20 ? 'Critical' : 'Warning',
      title: 'Significant Budget Variance Detected',
      metric: 'Budget Variance',
      observedValue: `${financialMetrics.budgetVariancePct}%`,
      thresholdValue: '±10%',
      rule: 'abs(budgetVariancePct) > 10',
      sourcePeriod: financialMetrics.reportingPeriod,
    });
  }

  if (hrMetrics.turnoverRatePct > 12) {
    anomalies.push({
      id: 'ANOM-HR-TURN',
      domain: 'HR',
      severity: 'Warning',
      title: 'Elevated Staff Turnover / Inactive Ratio',
      metric: 'Inactive Ratio',
      observedValue: `${hrMetrics.turnoverRatePct}%`,
      thresholdValue: '<= 12%',
      rule: 'hr.turnoverRatePct > 12',
      sourcePeriod: hrMetrics.reportingPeriod,
    });
  }

  // Repeated incident detection rule (>= 2 incidents same branch & category)
  const incCounts = new Map<string, number>();
  for (const inc of incidents) {
    const key = `${inc.branchId}|${inc.category}`;
    incCounts.set(key, (incCounts.get(key) || 0) + 1);
  }
  for (const [key, count] of incCounts.entries()) {
    if (count >= 2) {
      const [branchId, category] = key.split('|');
      const bName = branches.find((b) => b.id === branchId)?.name || branchId;
      anomalies.push({
        id: `ANOM-INC-${branchId}-${category}`,
        domain: 'Operational',
        severity: count >= 3 ? 'Critical' : 'Warning',
        title: `Repeated ${category} Incidents at ${bName}`,
        metric: 'Incident Count',
        observedValue: `${count} events`,
        thresholdValue: '< 2 per category/branch',
        rule: 'count(branch, category) >= 2',
        sourcePeriod: creditMetrics.reportingPeriod,
      });
    }
  }

  // 5. Data Quality Monitoring
  const loanComplete =
    loans.length === 0
      ? 100
      : Number(
          (
            (loans.filter((l) => l.loanId && l.branch && l.loanOfficer && l.outstandingPrincipal >= 0).length /
              loans.length) *
            100
          ).toFixed(1)
        );
  const accComplete =
    accounting.length === 0
      ? 100
      : Number(
          (
            (accounting.filter((a) => a.accountCode && a.accountName && a.branch).length / accounting.length) *
            100
          ).toFixed(1)
        );
  const hrComplete =
    employees.length === 0
      ? 100
      : Number(
          (
            (employees.filter((e) => e.employeeId && e.fullName && e.branch && e.department).length /
              employees.length) *
            100
          ).toFixed(1)
        );

  const totalImported = batches.reduce((s, b) => s + b.totalRecords, 0);
  const totalDuplicates = batches.reduce((s, b) => s + b.duplicateRecords, 0);
  const totalRejected = batches.reduce((s, b) => s + b.rejectedRecords, 0);
  const duplicateRatePct = totalImported > 0 ? Number(((totalDuplicates / totalImported) * 100).toFixed(2)) : 0;
  const rejectedRatePct = totalImported > 0 ? Number(((totalRejected / totalImported) * 100).toFixed(2)) : 0;

  const overallScorePct = Number(
    Math.max(0, (loanComplete + accComplete + hrComplete) / 3 - duplicateRatePct * 0.5 - rejectedRatePct * 0.5).toFixed(1)
  );

  const issues: string[] = [];
  if (Math.abs(financialMetrics.trialBalanceDifference) > 0.01) {
    issues.push(`Trial balance discrepancy of ${financialMetrics.trialBalanceDifference.toLocaleString()}.`);
  }
  if (totalRejected > 0) {
    issues.push(`${totalRejected} record(s) rejected across historical import batches.`);
  }
  if (totalDuplicates > 0) {
    issues.push(`${totalDuplicates} duplicate record(s) flagged during import validation.`);
  }
  if (loans.length === 0) issues.push('No loan portfolio records imported yet.');

  return {
    generatedAt: new Date().toISOString(),
    engine: 'Data Analytics Engine (Rule-Based, Zero AI)',
    historicalCreditTrends,
    branchComparison,
    departmentComparison,
    anomalies,
    dataQuality: {
      overallScorePct,
      loanCompletenessPct: loanComplete,
      accountingCompletenessPct: accComplete,
      hrCompletenessPct: hrComplete,
      duplicateRatePct,
      rejectedRatePct,
      issues,
    },
  };
}
