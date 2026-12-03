import { FileSpreadsheet, FileText, Printer } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { fmtMoney } from '@/lib/format';

export interface CashFlowStatementData {
    from_date: string;
    to_date: string;
    operating: {
        sales_received: number;
        refunds_paid: number;
        expenses_paid: number;
        stock_paid: number;
        net: number;
    };
    financing: {
        owner_contributions: number;
        owner_withdrawals: number;
        net: number;
    };
    beginning_cash_balance: number;
    change_in_cash: number;
    ending_cash_balance: number;
}

type TemplateKey = 'formal' | 'forecast' | 'personal' | 'freelancer' | 'scenario';

const TEMPLATE_OPTIONS: Array<{ value: TemplateKey; label: string; subtitle: string }> = [
    {
        value: 'formal',
        label: '1. Formal Three-Section Cash Flow Statement',
        subtitle:
            'Standard Operating, Investing & Financing Activities statement with Beginning and Ending Cash Balance.',
    },
    {
        value: 'forecast',
        label: '2. Business Cash Flow Forecast (Monthly / 13-Week)',
        subtitle:
            'Rolling Opening Cash, Inflows, Outflows, Net Cash Flow, and Closing Cash Balance projection from live records.',
    },
    {
        value: 'personal',
        label: '3. Personal / Household Cash Flow Tracker',
        subtitle:
            'Inflows vs. Fixed & Variable Expenses with Net Cash Flow, Savings Rate %, and 12-Month Cumulative Balance.',
    },
    {
        value: 'freelancer',
        label: '4. Freelancer / Variable-Income Cash Flow Template',
        subtitle:
            'Variable income tracker with Monthly Survival Floor, Tax-Reserve %, and Running Cash Buffer.',
    },
    {
        value: 'scenario',
        label: '5. Scenario & Sensitivity Cash Flow Model',
        subtitle:
            '12-month Best Case, Base Case, and Worst Case cash projection with adjustable growth & inflation.',
    },
];

const MONTHS_12 = [
    'Month 1',
    'Month 2',
    'Month 3',
    'Month 4',
    'Month 5',
    'Month 6',
    'Month 7',
    'Month 8',
    'Month 9',
    'Month 10',
    'Month 11',
    'Month 12',
];

function escapeHtml(val: string | number): string {
    return String(val)
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;');
}

function buildPrintableHtml(params: {
    title: string;
    shopName: string;
    currencyCode: string;
    period: string;
    headers: string[];
    rows: Array<Array<string | number>>;
    summaryLines?: Array<{ label: string; value: string }>;
}): string {
    const summaryHtml =
        params.summaryLines && params.summaryLines.length > 0
            ? `<div style="margin:14px 0;padding:10px 14px;background:#f8fafc;border:1px solid #e2e8f0;border-radius:6px;">
                ${params.summaryLines
                    .map(
                        (s) =>
                            `<span style="display:inline-block;margin-right:24px;font-size:12px;"><strong>${escapeHtml(s.label)}:</strong> ${escapeHtml(s.value)}</span>`,
                    )
                    .join('')}
               </div>`
            : '';

    const headCells = params.headers
        .map(
            (h, idx) =>
                `<th style="padding:8px 10px;text-align:${idx === 0 ? 'left' : 'right'};background:#1e293b;color:#ffffff;font-size:12px;border:1px solid #cbd5e1;">${escapeHtml(h)}</th>`,
        )
        .join('');

    const bodyRows = params.rows
        .map(
            (r) =>
                `<tr>${r
                    .map(
                        (cell, idx) =>
                            `<td style="padding:7px 10px;text-align:${idx === 0 ? 'left' : 'right'};font-size:12px;border:1px solid #e2e8f0;">${escapeHtml(cell)}</td>`,
                    )
                    .join('')}</tr>`,
        )
        .join('');

    return `<!DOCTYPE html>
<html>
<head>
<meta charset="utf-8" />
<title>${escapeHtml(params.title)}</title>
<style>
  body { font-family: Arial, sans-serif; color: #0f172a; margin: 28px; }
  h1 { margin: 0; font-size: 20px; color: #0f172a; }
  .meta { margin-top: 4px; font-size: 12px; color: #475569; }
  table { width: 100%; border-collapse: collapse; margin-top: 12px; }
  @media print { body { margin: 12mm; } }
</style>
</head>
<body>
  <h1>${escapeHtml(params.title)}</h1>
  <div class="meta">${escapeHtml(params.shopName)} · Figures in ${escapeHtml(params.currencyCode)} · Period: ${escapeHtml(params.period)}</div>
  ${summaryHtml}
  <table>
    <thead><tr>${headCells}</tr></thead>
    <tbody>${bodyRows}</tbody>
  </table>
</body>
</html>`;
}

function downloadBlob(filename: string, content: string, mime: string) {
    const blob = new Blob([content], { type: mime });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    a.click();
    URL.revokeObjectURL(url);
}

function downloadCsv(filename: string, rows: Array<Array<string | number>>) {
    const csv = rows
        .map((r) =>
            r
                .map((cell) => {
                    const str = String(cell);
                    return str.includes(',') || str.includes('"') || str.includes('\n')
                        ? `"${str.replace(/"/g, '""')}"`
                        : str;
                })
                .join(','),
        )
        .join('\r\n');
    downloadBlob(filename, csv, 'text/csv;charset=utf-8;');
}

function openPrintPdfWindow(html: string) {
    const win = window.open('', '_blank', 'width=1024,height=760');
    if (!win) return;
    win.document.open();
    win.document.write(html);
    win.document.close();
    win.focus();
    setTimeout(() => {
        win.print();
    }, 250);
}

function StatementRow({
    label,
    value,
    sym,
    indent = false,
    bold = false,
    bg = '',
}: {
    label: string;
    value: number;
    sym: string;
    indent?: boolean;
    bold?: boolean;
    bg?: string;
}) {
    const formatted =
        value < 0 ? `(${fmtMoney(Math.abs(value), sym)})` : fmtMoney(value, sym);
    return (
        <div
            className={`flex items-center justify-between px-5 py-2.5 ${bg} ${
                bold ? 'font-bold text-foreground' : 'text-foreground/90'
            }`}
        >
            <span className={indent ? 'pl-4 text-muted-foreground' : ''}>{label}</span>
            <span className="dc-num">{formatted}</span>
        </div>
    );
}

export default function CashFlowTemplates({
    statement,
    shopName,
    currencyCode,
    sym,
    fromDate,
    toDate,
}: {
    statement: CashFlowStatementData;
    shopName: string;
    currencyCode: string;
    sym: string;
    fromDate: string;
    toDate: string;
}) {
    const [template, setTemplate] = useState<TemplateKey>('formal');

    // Derive live dynamic baselines strictly from statement (no sample data!)
    const liveOpeningCash = Math.round((statement.beginning_cash_balance || 0) * 100) / 100;
    const liveEndingCash = Math.round((statement.ending_cash_balance || 0) * 100) / 100;
    const liveSales = Math.round(Math.max(0, statement.operating.sales_received || 0) * 100) / 100;
    const liveOtherIn = Math.round(Math.max(0, statement.financing.owner_contributions || 0) * 100) / 100;
    const liveExpenses = Math.round(Math.abs(statement.operating.expenses_paid || 0) * 100) / 100;
    const liveStock = Math.round(Math.abs(statement.operating.stock_paid || 0) * 100) / 100;
    const liveWithdrawals = Math.round(Math.abs(statement.financing.owner_withdrawals || 0) * 100) / 100;

    // Actual period label from statement.from_date (e.g. "December 2026")
    const actualMonthLabel = useMemo(() => {
        const d = new Date(`${statement.from_date}T00:00:00`);
        if (Number.isNaN(d.getTime())) return `${statement.from_date} to ${statement.to_date}`;
        return d.toLocaleString('en-US', { month: 'long', year: 'numeric' });
    }, [statement.from_date, statement.to_date]);

    // Template 1: Formal Investing
    const [investingPurchases, setInvestingPurchases] = useState('0');
    const [investingDisposals, setInvestingDisposals] = useState('0');

    // Template 2: Business Forecast (default: actual 1-month period, no fake repetition)
    const [forecastHorizon, setForecastHorizon] = useState<'actual' | '12m' | '13w'>('actual');
    const [fOpening, setFOpening] = useState(String(liveOpeningCash));
    const [fSales, setFSales] = useState(String(liveSales));
    const [fOtherIn, setFOtherIn] = useState(String(liveOtherIn));
    const [fExpenses, setFExpenses] = useState(String(liveExpenses));
    const [fSuppliers, setFSuppliers] = useState(String(liveStock));
    const [fTaxesLoans, setFTaxesLoans] = useState(String(liveWithdrawals));

    // Template 3: Personal / Household (default: actual 1-month period)
    const [personalHorizon, setPersonalHorizon] = useState<'actual' | '12m'>('actual');
    const [pSalary, setPSalary] = useState(String(liveSales));
    const [pSide, setPSide] = useState(String(liveOtherIn));
    const [pFixed, setPFixed] = useState(String(liveExpenses));
    const [pVariable, setPVariable] = useState(String(liveStock));
    const [pSavingsTransfer, setPSavingsTransfer] = useState(String(liveWithdrawals));

    // Template 4: Freelancer / Variable-Income (default: actual 1-month period)
    const [freelancerHorizon, setFreelancerHorizon] = useState<'actual' | '12m'>('actual');
    const [flBaseIncome, setFlBaseIncome] = useState(String(liveSales + liveOtherIn));
    const [flSurvivalFloor, setFlSurvivalFloor] = useState(String(liveExpenses + liveStock));
    const [flTaxRate, setFlTaxRate] = useState('0');
    const [flStartBuffer, setFlStartBuffer] = useState(String(liveOpeningCash));

    // Template 5: Scenario & Sensitivity (default: actual 1-month period)
    const [scenarioHorizon, setScenarioHorizon] = useState<'actual' | '12m'>('actual');
    const [scOpening, setScOpening] = useState(String(liveOpeningCash));
    const [scBaseRev, setScBaseRev] = useState(String(liveSales));
    const [scBaseExp, setScBaseExp] = useState(String(liveExpenses + liveStock));
    const [scRevGrowth, setScRevGrowth] = useState('0');
    const [scExpInflation, setScExpInflation] = useState('0');
    const [scBestBoost, setScBestBoost] = useState('20');
    const [scWorstDrop, setScWorstDrop] = useState('20');

    // Re-sync live values whenever date range / statement refreshes
    useEffect(() => {
        setFOpening(String(liveOpeningCash));
        setFSales(String(liveSales));
        setFOtherIn(String(liveOtherIn));
        setFExpenses(String(liveExpenses));
        setFSuppliers(String(liveStock));
        setFTaxesLoans(String(liveWithdrawals));

        setPSalary(String(liveSales));
        setPSide(String(liveOtherIn));
        setPFixed(String(liveExpenses));
        setPVariable(String(liveStock));
        setPSavingsTransfer(String(liveWithdrawals));

        setFlBaseIncome(String(liveSales + liveOtherIn));
        setFlSurvivalFloor(String(liveExpenses + liveStock));
        setFlStartBuffer(String(liveOpeningCash));

        setScOpening(String(liveOpeningCash));
        setScBaseRev(String(liveSales));
        setScBaseExp(String(liveExpenses + liveStock));
    }, [
        liveOpeningCash,
        liveEndingCash,
        liveSales,
        liveOtherIn,
        liveExpenses,
        liveStock,
        liveWithdrawals,
    ]);

    const activeMeta =
        TEMPLATE_OPTIONS.find((t) => t.value === template) ?? TEMPLATE_OPTIONS[0];

    // Template 1 calculations
    const invPurchNum = Math.abs(Number(investingPurchases || 0));
    const invDispNum = Math.abs(Number(investingDisposals || 0));
    const investingNet = Math.round((invDispNum - invPurchNum) * 100) / 100;
    const formalChangeInCash =
        Math.round((statement.operating.net + investingNet + statement.financing.net) * 100) / 100;
    const formalEndingCash =
        Math.round((statement.beginning_cash_balance + formalChangeInCash) * 100) / 100;

    // Template 2 calculations
    const forecastRows = useMemo(() => {
        const periods = forecastHorizon === 'actual' ? 1 : forecastHorizon === '12m' ? 12 : 13;
        const scale = forecastHorizon === '13w' ? 0.25 : 1;
        let opening = Number(fOpening || 0);
        const inflows = (Number(fSales || 0) + Number(fOtherIn || 0)) * scale;
        const outflows =
            (Number(fExpenses || 0) + Number(fSuppliers || 0) + Number(fTaxesLoans || 0)) * scale;

        return Array.from({ length: periods }, (_, idx) => {
            const net = Math.round((inflows - outflows) * 100) / 100;
            const closing = Math.round((opening + net) * 100) / 100;
            const row = {
                label:
                    forecastHorizon === 'actual'
                        ? actualMonthLabel
                        : forecastHorizon === '12m'
                          ? `Month ${idx + 1}`
                          : `Week ${idx + 1}`,
                opening: Math.round(opening * 100) / 100,
                inflows: Math.round(inflows * 100) / 100,
                outflows: Math.round(outflows * 100) / 100,
                net,
                closing,
            };
            opening = closing;
            return row;
        });
    }, [forecastHorizon, actualMonthLabel, fOpening, fSales, fOtherIn, fExpenses, fSuppliers, fTaxesLoans]);

    // Template 3 calculations
    const personalRows = useMemo(() => {
        const inflow = Number(pSalary || 0) + Number(pSide || 0);
        const fixed = Number(pFixed || 0);
        const variable = Number(pVariable || 0);
        const savings = Number(pSavingsTransfer || 0);
        const net = Math.round((inflow - fixed - variable - savings) * 100) / 100;
        const savingsRate =
            inflow > 0 ? Math.round(((savings + Math.max(0, net)) / inflow) * 1000) / 10 : 0;

        const labels = personalHorizon === 'actual' ? [actualMonthLabel] : MONTHS_12;
        let cumulative = 0;
        return {
            inflow,
            fixed,
            variable,
            savings,
            net,
            savingsRate,
            months: labels.map((m) => {
                cumulative = Math.round((cumulative + net) * 100) / 100;
                return { month: m, inflow, fixed, variable, savings, net, cumulative };
            }),
        };
    }, [personalHorizon, actualMonthLabel, pSalary, pSide, pFixed, pVariable, pSavingsTransfer]);

    // Template 4 calculations (purely dynamic, 1 month by default)
    const freelancerRows = useMemo(() => {
        const base = Number(flBaseIncome || 0);
        const floor = Number(flSurvivalFloor || 0);
        const taxPct = Math.max(0, Math.min(60, Number(flTaxRate || 0))) / 100;
        const labels = freelancerHorizon === 'actual' ? [actualMonthLabel] : MONTHS_12;
        let buffer = Number(flStartBuffer || 0);

        return labels.map((m) => {
            const gross = Math.round(base * 100) / 100;
            const taxReserve = Math.round(gross * taxPct * 100) / 100;
            const afterTax = Math.round((gross - taxReserve) * 100) / 100;
            const surplusDeficit = Math.round((afterTax - floor) * 100) / 100;
            buffer = Math.round((buffer + surplusDeficit) * 100) / 100;
            return { month: m, gross, taxReserve, afterTax, floor, surplusDeficit, buffer };
        });
    }, [freelancerHorizon, actualMonthLabel, flBaseIncome, flSurvivalFloor, flTaxRate, flStartBuffer]);

    // Template 5 calculations (1 month by default)
    const scenarioRows = useMemo(() => {
        const growth = Number(scRevGrowth || 0) / 100;
        const inflation = Number(scExpInflation || 0) / 100;
        const bestFactor = 1 + Number(scBestBoost || 0) / 100;
        const worstFactor = Math.max(0.1, 1 - Number(scWorstDrop || 0) / 100);
        const baseRev0 = Number(scBaseRev || 0);
        const baseExp0 = Number(scBaseExp || 0);
        const labels = scenarioHorizon === 'actual' ? [actualMonthLabel] : MONTHS_12;

        let bestBal = Number(scOpening || 0);
        let baseBal = Number(scOpening || 0);
        let worstBal = Number(scOpening || 0);

        return labels.map((m, idx) => {
            const revBase = baseRev0 * Math.pow(1 + growth, idx);
            const expBase = baseExp0 * Math.pow(1 + inflation, idx);

            const bestNet = revBase * bestFactor - expBase;
            const baseNet = revBase - expBase;
            const worstNet = revBase * worstFactor - expBase;

            bestBal = Math.round((bestBal + bestNet) * 100) / 100;
            baseBal = Math.round((baseBal + baseNet) * 100) / 100;
            worstBal = Math.round((worstBal + worstNet) * 100) / 100;

            return { month: m, bestBal, baseBal, worstBal };
        });
    }, [scenarioHorizon, actualMonthLabel, scOpening, scBaseRev, scBaseExp, scRevGrowth, scExpInflation, scBestBoost, scWorstDrop]);

    // Unified export payload builder for templates 2–5
    const getActiveExportPayload = () => {
        const periodStr = `${statement.from_date} to ${statement.to_date}`;

        if (template === 'forecast') {
            const headers = [
                'Period',
                'Opening Cash',
                'Cash Inflows',
                'Cash Outflows',
                'Net Cash Flow',
                'Closing Cash',
            ];
            const displayRows = forecastRows.map((r) => [
                r.label,
                fmtMoney(r.opening, sym),
                fmtMoney(r.inflows, sym),
                fmtMoney(r.outflows, sym),
                fmtMoney(r.net, sym),
                fmtMoney(r.closing, sym),
            ]);
            const formulaRows: Array<Array<string | number>> = [headers];
            forecastRows.forEach((r, idx) => {
                const rowNum = idx + 2;
                formulaRows.push([
                    r.label,
                    idx === 0 ? r.opening : `=F${rowNum - 1}`,
                    r.inflows,
                    r.outflows,
                    `=C${rowNum}-D${rowNum}`,
                    `=B${rowNum}+E${rowNum}`,
                ]);
            });
            return {
                slug: `business-cashflow-forecast-${forecastHorizon}`,
                title: `Business Cash Flow Forecast (${forecastHorizon === '12m' ? '12-Month' : '13-Week'})`,
                period: periodStr,
                headers,
                displayRows,
                formulaRows,
                summaryLines: [
                    { label: 'Opening Cash', value: fmtMoney(Number(fOpening || 0), sym) },
                    {
                        label: 'Ending Cash',
                        value: fmtMoney(forecastRows[forecastRows.length - 1]?.closing ?? 0, sym),
                    },
                ],
            };
        }

        if (template === 'personal') {
            const headers = [
                'Month',
                'Inflows',
                'Fixed Expenses',
                'Variable Expenses',
                'Savings Transfer',
                'Net Cash Flow',
                'Cumulative Cash',
            ];
            const displayRows = personalRows.months.map((r) => [
                r.month,
                fmtMoney(r.inflow, sym),
                fmtMoney(r.fixed, sym),
                fmtMoney(r.variable, sym),
                fmtMoney(r.savings, sym),
                fmtMoney(r.net, sym),
                fmtMoney(r.cumulative, sym),
            ]);
            const formulaRows: Array<Array<string | number>> = [headers];
            personalRows.months.forEach((r, idx) => {
                const rowNum = idx + 2;
                formulaRows.push([
                    r.month,
                    r.inflow,
                    r.fixed,
                    r.variable,
                    r.savings,
                    `=B${rowNum}-C${rowNum}-D${rowNum}-E${rowNum}`,
                    idx === 0 ? `=F${rowNum}` : `=G${rowNum - 1}+F${rowNum}`,
                ]);
            });
            return {
                slug: 'personal-cashflow-tracker',
                title: 'Personal / Household Cash Flow Tracker',
                period: periodStr,
                headers,
                displayRows,
                formulaRows,
                summaryLines: [
                    { label: 'Net Monthly Flow', value: fmtMoney(personalRows.net, sym) },
                    { label: 'Savings Rate', value: `${personalRows.savingsRate}%` },
                    {
                        label: '12-Month Cumulative',
                        value: fmtMoney(personalRows.months[11]?.cumulative ?? 0, sym),
                    },
                ],
            };
        }

        if (template === 'freelancer') {
            const headers = [
                'Month',
                'Income',
                `Tax Reserve (${flTaxRate}%)`,
                'After-Tax Income',
                'Survival Floor',
                'Surplus / Deficit',
                'Running Buffer',
            ];
            const displayRows = freelancerRows.map((r) => [
                r.month,
                fmtMoney(r.gross, sym),
                fmtMoney(r.taxReserve, sym),
                fmtMoney(r.afterTax, sym),
                fmtMoney(r.floor, sym),
                fmtMoney(r.surplusDeficit, sym),
                fmtMoney(r.buffer, sym),
            ]);
            const taxDec = Number(flTaxRate || 0) / 100;
            const formulaRows: Array<Array<string | number>> = [headers];
            freelancerRows.forEach((r, idx) => {
                const rowNum = idx + 2;
                formulaRows.push([
                    r.month,
                    r.gross,
                    `=B${rowNum}*${taxDec}`,
                    `=B${rowNum}-C${rowNum}`,
                    r.floor,
                    `=D${rowNum}-E${rowNum}`,
                    idx === 0
                        ? `=${Number(flStartBuffer || 0)}+F${rowNum}`
                        : `=G${rowNum - 1}+F${rowNum}`,
                ]);
            });
            return {
                slug: 'freelancer-variable-income-cashflow',
                title: 'Freelancer / Variable-Income Cash Flow Template',
                period: periodStr,
                headers,
                displayRows,
                formulaRows,
                summaryLines: [
                    { label: 'Survival Floor', value: fmtMoney(Number(flSurvivalFloor || 0), sym) },
                    { label: 'Tax Reserve', value: `${flTaxRate}%` },
                    {
                        label: 'Month 12 Buffer',
                        value: fmtMoney(freelancerRows[11]?.buffer ?? 0, sym),
                    },
                ],
            };
        }

        // Scenario & Sensitivity
        const headers = [
            'Month',
            'Best Case Ending Cash',
            'Base Case Ending Cash',
            'Worst Case Ending Cash',
        ];
        const displayRows = scenarioRows.map((r) => [
            r.month,
            fmtMoney(r.bestBal, sym),
            fmtMoney(r.baseBal, sym),
            fmtMoney(r.worstBal, sym),
        ]);
        const formulaRows: Array<Array<string | number>> = [
            headers,
            ...scenarioRows.map((r) => [r.month, r.bestBal, r.baseBal, r.worstBal]),
        ];
        return {
            slug: 'scenario-sensitivity-cashflow',
            title: 'Scenario & Sensitivity Cash Flow Model (12-Month)',
            period: periodStr,
            headers,
            displayRows,
            formulaRows,
            summaryLines: [
                { label: 'Best Case (M12)', value: fmtMoney(scenarioRows[11]?.bestBal ?? 0, sym) },
                { label: 'Base Case (M12)', value: fmtMoney(scenarioRows[11]?.baseBal ?? 0, sym) },
                { label: 'Worst Case (M12)', value: fmtMoney(scenarioRows[11]?.worstBal ?? 0, sym) },
            ],
        };
    };

    const handleExportExcel = () => {
        const payload = getActiveExportPayload();
        downloadCsv(`${payload.slug}.csv`, payload.formulaRows);
    };

    const handleExportWord = () => {
        const payload = getActiveExportPayload();
        const html = buildPrintableHtml({
            title: payload.title,
            shopName,
            currencyCode,
            period: payload.period,
            headers: payload.headers,
            rows: payload.displayRows,
            summaryLines: payload.summaryLines,
        });
        downloadBlob(`${payload.slug}.doc`, html, 'application/msword;charset=utf-8;');
    };

    const handleExportPdf = () => {
        const payload = getActiveExportPayload();
        const html = buildPrintableHtml({
            title: payload.title,
            shopName,
            currencyCode,
            period: payload.period,
            headers: payload.headers,
            rows: payload.displayRows,
            summaryLines: payload.summaryLines,
        });
        openPrintPdfWindow(html);
    };

    return (
        <div className="coffee-card overflow-hidden rounded-[10px] p-5">
            {/* Header + Template Selector Dropdown + Export Excel / Word / PDF for ALL Templates */}
            <div className="mb-4 flex flex-wrap items-start justify-between gap-3">
                <div className="min-w-[260px] flex-1">
                    <div className="flex flex-wrap items-center gap-2.5">
                        <h3 className="dc-h text-xl text-foreground">
                            Cash Flow Statement & Templates
                        </h3>
                        <select
                            value={template}
                            onChange={(e) => setTemplate(e.target.value as TemplateKey)}
                            aria-label="Select Cash Flow Template"
                            className="coffee-input rounded-lg px-3 py-1.5 text-xs font-bold text-foreground sm:text-sm"
                        >
                            {TEMPLATE_OPTIONS.map((opt) => (
                                <option key={opt.value} value={opt.value}>
                                    {opt.label}
                                </option>
                            ))}
                        </select>
                    </div>
                    <p className="mt-1 text-xs text-muted-foreground">{activeMeta.subtitle}</p>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                    {template === 'formal' ? (
                        <>
                            <a
                                href={`/cash-flow/export/excel?from_date=${fromDate}&to_date=${toDate}`}
                                className="inline-flex items-center gap-1.5 rounded-[6px] border border-border bg-card px-3 py-2 text-xs font-semibold text-foreground transition hover:border-primary/40 hover:bg-dc-highlight/60 hover:text-primary"
                            >
                                <FileSpreadsheet className="size-3.5 text-emerald-700" />
                                Export Excel
                            </a>
                            <a
                                href={`/cash-flow/export/doc?from_date=${fromDate}&to_date=${toDate}`}
                                className="inline-flex items-center gap-1.5 rounded-[6px] border border-border bg-card px-3 py-2 text-xs font-semibold text-foreground transition hover:border-primary/40 hover:bg-dc-highlight/60 hover:text-primary"
                            >
                                <FileText className="size-3.5 text-primary" />
                                Export Word
                            </a>
                            <a
                                href={`/cash-flow/export/pdf?from_date=${fromDate}&to_date=${toDate}`}
                                target="_blank"
                                rel="noreferrer"
                                className="inline-flex items-center gap-1.5 rounded-[6px] bg-primary px-3 py-2 text-xs font-semibold text-primary-foreground transition hover:bg-primary/90"
                            >
                                <Printer className="size-3.5" />
                                Export PDF
                            </a>
                        </>
                    ) : (
                        <>
                            <button
                                type="button"
                                onClick={handleExportExcel}
                                className="inline-flex cursor-pointer items-center gap-1.5 rounded-[6px] border border-border bg-card px-3 py-2 text-xs font-semibold text-foreground transition hover:border-primary/40 hover:bg-dc-highlight/60 hover:text-primary"
                            >
                                <FileSpreadsheet className="size-3.5 text-emerald-700" />
                                Export Excel
                            </button>
                            <button
                                type="button"
                                onClick={handleExportWord}
                                className="inline-flex cursor-pointer items-center gap-1.5 rounded-[6px] border border-border bg-card px-3 py-2 text-xs font-semibold text-foreground transition hover:border-primary/40 hover:bg-dc-highlight/60 hover:text-primary"
                            >
                                <FileText className="size-3.5 text-primary" />
                                Export Word
                            </button>
                            <button
                                type="button"
                                onClick={handleExportPdf}
                                className="inline-flex cursor-pointer items-center gap-1.5 rounded-[6px] bg-primary px-3 py-2 text-xs font-semibold text-primary-foreground transition hover:bg-primary/90"
                            >
                                <Printer className="size-3.5" />
                                Export PDF
                            </button>
                        </>
                    )}
                </div>
            </div>

            {/* TEMPLATE 1: Formal Three-Section Cash Flow Statement */}
            {template === 'formal' && (
                <div className="overflow-hidden rounded-[10px] border border-border bg-card">
                    <div className="bg-primary px-5 py-3.5 text-primary-foreground">
                        <div className="dc-h text-center text-2xl tracking-wide">
                            Formal Three-Section Cash Flow Statement
                        </div>
                        <div className="mt-1 flex justify-between text-xs italic text-white/85">
                            <span>
                                {shopName} · Figures in {currencyCode} (Direct Method)
                            </span>
                            <span>
                                {statement.from_date} to {statement.to_date}
                            </span>
                        </div>
                    </div>

                    <div className="divide-y divide-border/70 text-xs sm:text-sm">
                        <div className="px-5 py-2.5 font-bold text-foreground">
                            Operating Activities
                        </div>
                        <StatementRow
                            label="Cash Received from Sales"
                            value={statement.operating.sales_received}
                            sym={sym}
                            indent
                        />
                        <StatementRow
                            label="Customer Refunds Paid"
                            value={statement.operating.refunds_paid}
                            sym={sym}
                            indent
                        />
                        <StatementRow
                            label="Operating Expenses Paid"
                            value={statement.operating.expenses_paid}
                            sym={sym}
                            indent
                        />
                        <StatementRow
                            label="Inventory & Packaging Stock Paid"
                            value={statement.operating.stock_paid}
                            sym={sym}
                            indent
                        />
                        <StatementRow
                            label="Cash Flow from Operating Activities"
                            value={statement.operating.net}
                            sym={sym}
                            bold
                            bg="bg-background/70"
                        />

                        <div className="flex flex-wrap items-center justify-between gap-2 px-5 py-2.5 font-bold text-foreground">
                            <span>Investing Activities</span>
                            <div className="flex flex-wrap items-center gap-2 text-xs font-normal">
                                <label className="inline-flex items-center gap-1 text-muted-foreground">
                                    Equipment Bought:
                                    <input
                                        type="number"
                                        min="0"
                                        value={investingPurchases}
                                        onChange={(e) => setInvestingPurchases(e.target.value)}
                                        className="coffee-input dc-num w-24 rounded px-2 py-0.5 text-xs"
                                    />
                                </label>
                                <label className="inline-flex items-center gap-1 text-muted-foreground">
                                    Asset Sales:
                                    <input
                                        type="number"
                                        min="0"
                                        value={investingDisposals}
                                        onChange={(e) => setInvestingDisposals(e.target.value)}
                                        className="coffee-input dc-num w-24 rounded px-2 py-0.5 text-xs"
                                    />
                                </label>
                            </div>
                        </div>
                        <StatementRow
                            label="Purchase of Equipment / Assets"
                            value={-invPurchNum}
                            sym={sym}
                            indent
                        />
                        <StatementRow
                            label="Proceeds from Asset Disposals"
                            value={invDispNum}
                            sym={sym}
                            indent
                        />
                        <StatementRow
                            label="Cash Flow from Investing Activities"
                            value={investingNet}
                            sym={sym}
                            bold
                            bg="bg-background/70"
                        />

                        <div className="px-5 py-2.5 font-bold text-foreground">
                            Financing Activities
                        </div>
                        <StatementRow
                            label="Owner Contributions"
                            value={statement.financing.owner_contributions}
                            sym={sym}
                            indent
                        />
                        <StatementRow
                            label="Owner Withdrawals"
                            value={statement.financing.owner_withdrawals}
                            sym={sym}
                            indent
                        />
                        <StatementRow
                            label="Cash Flow from Financing Activities"
                            value={statement.financing.net}
                            sym={sym}
                            bold
                            bg="bg-background/70"
                        />

                        <StatementRow
                            label="Beginning Cash Balance"
                            value={statement.beginning_cash_balance}
                            sym={sym}
                        />
                        <StatementRow
                            label="Net Increase / (Decrease) in Cash"
                            value={formalChangeInCash}
                            sym={sym}
                        />
                        <StatementRow
                            label="Ending Cash Balance"
                            value={formalEndingCash}
                            sym={sym}
                            bold
                            bg="dc-band border-t-2 border-primary"
                        />
                    </div>
                </div>
            )}

            {/* TEMPLATE 2: Business Cash Flow Forecast */}
            {template === 'forecast' && (
                <div className="space-y-4">
                    <div className="grid grid-cols-2 gap-3 rounded-xl border border-border bg-background/60 p-4 sm:grid-cols-3 lg:grid-cols-7">
                        <div>
                            <label className="text-[11px] font-semibold text-muted-foreground">
                                Horizon
                            </label>
                            <select
                                value={forecastHorizon}
                                onChange={(e) =>
                                    setForecastHorizon(e.target.value as 'actual' | '12m' | '13w')
                                }
                                className="coffee-input mt-1 w-full rounded-lg px-2 py-1.5 text-xs font-bold"
                            >
                                <option value="actual">Actual ({actualMonthLabel})</option>
                                <option value="12m">12-Month Projection</option>
                                <option value="13w">13-Week Projection</option>
                            </select>
                        </div>
                        <div>
                            <label className="text-[11px] font-semibold text-muted-foreground">
                                Opening Cash
                            </label>
                            <input
                                type="number"
                                value={fOpening}
                                onChange={(e) => setFOpening(e.target.value)}
                                className="coffee-input dc-num mt-1 w-full rounded-lg px-2 py-1.5 text-xs"
                            />
                        </div>
                        <div>
                            <label className="text-[11px] font-semibold text-muted-foreground">
                                Sales Inflow
                            </label>
                            <input
                                type="number"
                                value={fSales}
                                onChange={(e) => setFSales(e.target.value)}
                                className="coffee-input dc-num mt-1 w-full rounded-lg px-2 py-1.5 text-xs"
                            />
                        </div>
                        <div>
                            <label className="text-[11px] font-semibold text-muted-foreground">
                                Other Income
                            </label>
                            <input
                                type="number"
                                value={fOtherIn}
                                onChange={(e) => setFOtherIn(e.target.value)}
                                className="coffee-input dc-num mt-1 w-full rounded-lg px-2 py-1.5 text-xs"
                            />
                        </div>
                        <div>
                            <label className="text-[11px] font-semibold text-muted-foreground">
                                Operating Expenses
                            </label>
                            <input
                                type="number"
                                value={fExpenses}
                                onChange={(e) => setFExpenses(e.target.value)}
                                className="coffee-input dc-num mt-1 w-full rounded-lg px-2 py-1.5 text-xs"
                            />
                        </div>
                        <div>
                            <label className="text-[11px] font-semibold text-muted-foreground">
                                Suppliers / Stock
                            </label>
                            <input
                                type="number"
                                value={fSuppliers}
                                onChange={(e) => setFSuppliers(e.target.value)}
                                className="coffee-input dc-num mt-1 w-full rounded-lg px-2 py-1.5 text-xs"
                            />
                        </div>
                        <div>
                            <label className="text-[11px] font-semibold text-muted-foreground">
                                Withdrawals / Loans
                            </label>
                            <input
                                type="number"
                                value={fTaxesLoans}
                                onChange={(e) => setFTaxesLoans(e.target.value)}
                                className="coffee-input dc-num mt-1 w-full rounded-lg px-2 py-1.5 text-xs"
                            />
                        </div>
                    </div>

                    <div className="overflow-x-auto rounded-[10px] border border-border bg-card">
                        <table className="w-full text-left text-xs sm:text-sm">
                            <thead className="bg-primary text-primary-foreground">
                                <tr>
                                    <th className="px-4 py-2.5">Period</th>
                                    <th className="px-4 py-2.5 text-right">Opening Cash</th>
                                    <th className="px-4 py-2.5 text-right">Cash Inflows</th>
                                    <th className="px-4 py-2.5 text-right">Cash Outflows</th>
                                    <th className="px-4 py-2.5 text-right">Net Cash Flow</th>
                                    <th className="px-4 py-2.5 text-right">Closing Cash</th>
                                </tr>
                            </thead>
                            <tbody className="divide-y divide-border/70">
                                {forecastRows.map((r) => (
                                    <tr key={r.label} className="hover:bg-background/60">
                                        <td className="px-4 py-2 font-semibold">{r.label}</td>
                                        <td className="dc-num px-4 py-2 text-right">
                                            {fmtMoney(r.opening, sym)}
                                        </td>
                                        <td className="dc-num px-4 py-2 text-right text-emerald-700">
                                            {fmtMoney(r.inflows, sym)}
                                        </td>
                                        <td className="dc-num px-4 py-2 text-right text-rose-600">
                                            {fmtMoney(r.outflows, sym)}
                                        </td>
                                        <td
                                            className={`dc-num px-4 py-2 text-right font-bold ${
                                                r.net >= 0 ? 'text-emerald-700' : 'text-rose-600'
                                            }`}
                                        >
                                            {fmtMoney(r.net, sym)}
                                        </td>
                                        <td className="dc-num px-4 py-2 text-right font-extrabold text-foreground">
                                            {fmtMoney(r.closing, sym)}
                                        </td>
                                    </tr>
                                ))}
                            </tbody>
                        </table>
                    </div>
                </div>
            )}

            {/* TEMPLATE 3: Personal / Household Cash Flow Tracker */}
            {template === 'personal' && (
                <div className="space-y-4">
                    <div className="grid grid-cols-2 gap-3 rounded-xl border border-border bg-background/60 p-4 sm:grid-cols-5">
                        <div>
                            <label className="text-[11px] font-semibold text-muted-foreground">
                                Primary Income
                            </label>
                            <input
                                type="number"
                                value={pSalary}
                                onChange={(e) => setPSalary(e.target.value)}
                                className="coffee-input dc-num mt-1 w-full rounded-lg px-2 py-1.5 text-xs"
                            />
                        </div>
                        <div>
                            <label className="text-[11px] font-semibold text-muted-foreground">
                                Other / Side Income
                            </label>
                            <input
                                type="number"
                                value={pSide}
                                onChange={(e) => setPSide(e.target.value)}
                                className="coffee-input dc-num mt-1 w-full rounded-lg px-2 py-1.5 text-xs"
                            />
                        </div>
                        <div>
                            <label className="text-[11px] font-semibold text-muted-foreground">
                                Fixed Expenses
                            </label>
                            <input
                                type="number"
                                value={pFixed}
                                onChange={(e) => setPFixed(e.target.value)}
                                className="coffee-input dc-num mt-1 w-full rounded-lg px-2 py-1.5 text-xs"
                            />
                        </div>
                        <div>
                            <label className="text-[11px] font-semibold text-muted-foreground">
                                Variable Expenses
                            </label>
                            <input
                                type="number"
                                value={pVariable}
                                onChange={(e) => setPVariable(e.target.value)}
                                className="coffee-input dc-num mt-1 w-full rounded-lg px-2 py-1.5 text-xs"
                            />
                        </div>
                        <div>
                            <label className="text-[11px] font-semibold text-muted-foreground">
                                Savings Transfer
                            </label>
                            <input
                                type="number"
                                value={pSavingsTransfer}
                                onChange={(e) => setPSavingsTransfer(e.target.value)}
                                className="coffee-input dc-num mt-1 w-full rounded-lg px-2 py-1.5 text-xs"
                            />
                        </div>
                    </div>

                    <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                        <div className="rounded-xl border border-border bg-white/70 p-4">
                            <div className="text-xs font-semibold text-muted-foreground">
                                Net Monthly Cash Flow
                            </div>
                            <div
                                className={`dc-num mt-1 text-2xl font-extrabold ${
                                    personalRows.net >= 0 ? 'text-emerald-700' : 'text-rose-600'
                                }`}
                            >
                                {fmtMoney(personalRows.net, sym)}
                            </div>
                        </div>
                        <div className="rounded-xl border border-border bg-white/70 p-4">
                            <div className="text-xs font-semibold text-muted-foreground">
                                Savings Rate
                            </div>
                            <div className="dc-num mt-1 text-2xl font-extrabold text-primary">
                                {personalRows.savingsRate}%
                            </div>
                        </div>
                        <div className="rounded-xl border border-border bg-white/70 p-4">
                            <div className="text-xs font-semibold text-muted-foreground">
                                {personalHorizon === 'actual' ? `${actualMonthLabel} Balance` : '12-Month Cumulative Balance'}
                            </div>
                            <div className="dc-num mt-1 text-2xl font-extrabold text-foreground">
                                {fmtMoney(
                                    personalRows.months[personalRows.months.length - 1]?.cumulative ?? 0,
                                    sym,
                                )}
                            </div>
                        </div>
                    </div>

                    <div className="overflow-x-auto rounded-[10px] border border-border bg-card">
                        <table className="w-full text-left text-xs sm:text-sm">
                            <thead className="bg-primary text-primary-foreground">
                                <tr>
                                    <th className="px-4 py-2.5">Month</th>
                                    <th className="px-4 py-2.5 text-right">Inflows</th>
                                    <th className="px-4 py-2.5 text-right">Fixed</th>
                                    <th className="px-4 py-2.5 text-right">Variable</th>
                                    <th className="px-4 py-2.5 text-right">Savings</th>
                                    <th className="px-4 py-2.5 text-right">Net Flow</th>
                                    <th className="px-4 py-2.5 text-right">Cumulative</th>
                                </tr>
                            </thead>
                            <tbody className="divide-y divide-border/70">
                                {personalRows.months.map((r) => (
                                    <tr key={r.month}>
                                        <td className="px-4 py-2 font-semibold">{r.month}</td>
                                        <td className="dc-num px-4 py-2 text-right text-emerald-700">
                                            {fmtMoney(r.inflow, sym)}
                                        </td>
                                        <td className="dc-num px-4 py-2 text-right">
                                            {fmtMoney(r.fixed, sym)}
                                        </td>
                                        <td className="dc-num px-4 py-2 text-right">
                                            {fmtMoney(r.variable, sym)}
                                        </td>
                                        <td className="dc-num px-4 py-2 text-right text-primary">
                                            {fmtMoney(r.savings, sym)}
                                        </td>
                                        <td
                                            className={`dc-num px-4 py-2 text-right font-bold ${
                                                r.net >= 0 ? 'text-emerald-700' : 'text-rose-600'
                                            }`}
                                        >
                                            {fmtMoney(r.net, sym)}
                                        </td>
                                        <td className="dc-num px-4 py-2 text-right font-extrabold">
                                            {fmtMoney(r.cumulative, sym)}
                                        </td>
                                    </tr>
                                ))}
                            </tbody>
                        </table>
                    </div>
                </div>
            )}

            {/* TEMPLATE 4: Freelancer / Variable-Income Cash Flow */}
            {template === 'freelancer' && (
                <div className="space-y-4">
                    <div className="grid grid-cols-2 gap-3 rounded-xl border border-border bg-background/60 p-4 sm:grid-cols-4">
                        <div>
                            <label className="text-[11px] font-semibold text-muted-foreground">
                                Monthly Income (Live)
                            </label>
                            <input
                                type="number"
                                value={flBaseIncome}
                                onChange={(e) => setFlBaseIncome(e.target.value)}
                                className="coffee-input dc-num mt-1 w-full rounded-lg px-2 py-1.5 text-xs"
                            />
                        </div>
                        <div>
                            <label className="text-[11px] font-semibold text-muted-foreground">
                                Monthly Survival Floor
                            </label>
                            <input
                                type="number"
                                value={flSurvivalFloor}
                                onChange={(e) => setFlSurvivalFloor(e.target.value)}
                                className="coffee-input dc-num mt-1 w-full rounded-lg px-2 py-1.5 text-xs"
                            />
                        </div>
                        <div>
                            <label className="text-[11px] font-semibold text-muted-foreground">
                                Tax Reserve (%)
                            </label>
                            <input
                                type="number"
                                min="0"
                                max="60"
                                value={flTaxRate}
                                onChange={(e) => setFlTaxRate(e.target.value)}
                                className="coffee-input dc-num mt-1 w-full rounded-lg px-2 py-1.5 text-xs"
                            />
                        </div>
                        <div>
                            <label className="text-[11px] font-semibold text-muted-foreground">
                                Starting Cash Buffer
                            </label>
                            <input
                                type="number"
                                value={flStartBuffer}
                                onChange={(e) => setFlStartBuffer(e.target.value)}
                                className="coffee-input dc-num mt-1 w-full rounded-lg px-2 py-1.5 text-xs"
                            />
                        </div>
                    </div>

                    <div className="overflow-x-auto rounded-[10px] border border-border bg-card">
                        <table className="w-full text-left text-xs sm:text-sm">
                            <thead className="bg-primary text-primary-foreground">
                                <tr>
                                    <th className="px-4 py-2.5">Month</th>
                                    <th className="px-4 py-2.5 text-right">Income</th>
                                    <th className="px-4 py-2.5 text-right">
                                        Tax Reserve ({flTaxRate}%)
                                    </th>
                                    <th className="px-4 py-2.5 text-right">After-Tax</th>
                                    <th className="px-4 py-2.5 text-right">Survival Floor</th>
                                    <th className="px-4 py-2.5 text-right">Surplus / Deficit</th>
                                    <th className="px-4 py-2.5 text-right">Running Buffer</th>
                                </tr>
                            </thead>
                            <tbody className="divide-y divide-border/70">
                                {freelancerRows.map((r) => (
                                    <tr key={r.month}>
                                        <td className="px-4 py-2 font-semibold">{r.month}</td>
                                        <td className="dc-num px-4 py-2 text-right">
                                            {fmtMoney(r.gross, sym)}
                                        </td>
                                        <td className="dc-num px-4 py-2 text-right text-amber-700">
                                            {fmtMoney(r.taxReserve, sym)}
                                        </td>
                                        <td className="dc-num px-4 py-2 text-right">
                                            {fmtMoney(r.afterTax, sym)}
                                        </td>
                                        <td className="dc-num px-4 py-2 text-right">
                                            {fmtMoney(r.floor, sym)}
                                        </td>
                                        <td
                                            className={`dc-num px-4 py-2 text-right font-bold ${
                                                r.surplusDeficit >= 0
                                                    ? 'text-emerald-700'
                                                    : 'text-rose-600'
                                            }`}
                                        >
                                            {r.surplusDeficit >= 0 ? '+' : ''}
                                            {fmtMoney(r.surplusDeficit, sym)}
                                        </td>
                                        <td
                                            className={`dc-num px-4 py-2 text-right font-extrabold ${
                                                r.buffer >= 0
                                                    ? 'text-foreground'
                                                    : 'text-rose-700'
                                            }`}
                                        >
                                            {fmtMoney(r.buffer, sym)}
                                        </td>
                                    </tr>
                                ))}
                            </tbody>
                        </table>
                    </div>
                </div>
            )}

            {/* TEMPLATE 5: Scenario & Sensitivity Cash Flow Model */}
            {template === 'scenario' && (
                <div className="space-y-4">
                    <div className="grid grid-cols-2 gap-3 rounded-xl border border-border bg-background/60 p-4 sm:grid-cols-4 lg:grid-cols-7">
                        <div>
                            <label className="text-[11px] font-semibold text-muted-foreground">
                                Opening Cash
                            </label>
                            <input
                                type="number"
                                value={scOpening}
                                onChange={(e) => setScOpening(e.target.value)}
                                className="coffee-input dc-num mt-1 w-full rounded-lg px-2 py-1.5 text-xs"
                            />
                        </div>
                        <div>
                            <label className="text-[11px] font-semibold text-muted-foreground">
                                Base Revenue
                            </label>
                            <input
                                type="number"
                                value={scBaseRev}
                                onChange={(e) => setScBaseRev(e.target.value)}
                                className="coffee-input dc-num mt-1 w-full rounded-lg px-2 py-1.5 text-xs"
                            />
                        </div>
                        <div>
                            <label className="text-[11px] font-semibold text-muted-foreground">
                                Base Expenses
                            </label>
                            <input
                                type="number"
                                value={scBaseExp}
                                onChange={(e) => setScBaseExp(e.target.value)}
                                className="coffee-input dc-num mt-1 w-full rounded-lg px-2 py-1.5 text-xs"
                            />
                        </div>
                        <div>
                            <label className="text-[11px] font-semibold text-muted-foreground">
                                Rev Growth %
                            </label>
                            <input
                                type="number"
                                value={scRevGrowth}
                                onChange={(e) => setScRevGrowth(e.target.value)}
                                className="coffee-input dc-num mt-1 w-full rounded-lg px-2 py-1.5 text-xs"
                            />
                        </div>
                        <div>
                            <label className="text-[11px] font-semibold text-muted-foreground">
                                Exp Inflation %
                            </label>
                            <input
                                type="number"
                                value={scExpInflation}
                                onChange={(e) => setScExpInflation(e.target.value)}
                                className="coffee-input dc-num mt-1 w-full rounded-lg px-2 py-1.5 text-xs"
                            />
                        </div>
                        <div>
                            <label className="text-[11px] font-semibold text-muted-foreground">
                                Best Boost (+%)
                            </label>
                            <input
                                type="number"
                                value={scBestBoost}
                                onChange={(e) => setScBestBoost(e.target.value)}
                                className="coffee-input dc-num mt-1 w-full rounded-lg px-2 py-1.5 text-xs"
                            />
                        </div>
                        <div>
                            <label className="text-[11px] font-semibold text-muted-foreground">
                                Worst Drop (-%)
                            </label>
                            <input
                                type="number"
                                value={scWorstDrop}
                                onChange={(e) => setScWorstDrop(e.target.value)}
                                className="coffee-input dc-num mt-1 w-full rounded-lg px-2 py-1.5 text-xs"
                            />
                        </div>
                    </div>

                    <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                        <div className="rounded-xl border border-emerald-300 bg-emerald-50/70 p-4">
                            <div className="text-xs font-bold uppercase text-emerald-800">
                                Best Case ({scenarioHorizon === 'actual' ? actualMonthLabel : 'Month 12'})
                            </div>
                            <div className="dc-num mt-1 text-2xl font-extrabold text-emerald-700">
                                {fmtMoney(scenarioRows[scenarioRows.length - 1]?.bestBal ?? 0, sym)}
                            </div>
                        </div>
                        <div className="rounded-xl border border-primary/30 bg-primary/10 p-4">
                            <div className="text-xs font-bold uppercase text-primary">
                                Base Case ({scenarioHorizon === 'actual' ? actualMonthLabel : 'Month 12'})
                            </div>
                            <div className="dc-num mt-1 text-2xl font-extrabold text-primary">
                                {fmtMoney(scenarioRows[scenarioRows.length - 1]?.baseBal ?? 0, sym)}
                            </div>
                        </div>
                        <div className="rounded-xl border border-rose-300 bg-rose-50/70 p-4">
                            <div className="text-xs font-bold uppercase text-rose-800">
                                Worst Case ({scenarioHorizon === 'actual' ? actualMonthLabel : 'Month 12'})
                            </div>
                            <div className="dc-num mt-1 text-2xl font-extrabold text-rose-700">
                                {fmtMoney(scenarioRows[scenarioRows.length - 1]?.worstBal ?? 0, sym)}
                            </div>
                        </div>
                    </div>

                    <div className="overflow-x-auto rounded-[10px] border border-border bg-card">
                        <table className="w-full text-left text-xs sm:text-sm">
                            <thead className="bg-primary text-primary-foreground">
                                <tr>
                                    <th className="px-4 py-2.5">Month</th>
                                    <th className="px-4 py-2.5 text-right">Best Case Cash</th>
                                    <th className="px-4 py-2.5 text-right">Base Case Cash</th>
                                    <th className="px-4 py-2.5 text-right">Worst Case Cash</th>
                                </tr>
                            </thead>
                            <tbody className="divide-y divide-border/70">
                                {scenarioRows.map((r) => (
                                    <tr key={r.month}>
                                        <td className="px-4 py-2 font-semibold">{r.month}</td>
                                        <td className="dc-num px-4 py-2 text-right font-bold text-emerald-700">
                                            {fmtMoney(r.bestBal, sym)}
                                        </td>
                                        <td className="dc-num px-4 py-2 text-right font-bold text-primary">
                                            {fmtMoney(r.baseBal, sym)}
                                        </td>
                                        <td
                                            className={`dc-num px-4 py-2 text-right font-bold ${
                                                r.worstBal >= 0
                                                    ? 'text-amber-800'
                                                    : 'text-rose-700'
                                            }`}
                                        >
                                            {fmtMoney(r.worstBal, sym)}
                                        </td>
                                    </tr>
                                ))}
                            </tbody>
                        </table>
                    </div>
                </div>
            )}
        </div>
    );
}
