import React, { useMemo, useState } from 'react';
import { RotateCcw } from 'lucide-react';
import { DentalIntakeData, BankStandardValuationResult } from '../types';
import {
  applySensitivity,
  calculateDentalValuation,
  formatGbp,
  sensitivityBaseline,
  sensitivityGoodwill,
  type SensitivityInputs,
  type SensitivityKey,
} from '../utils/valuationEngine';

interface Props {
  intakeData: DentalIntakeData;
  report: BankStandardValuationResult;
  onOpenCapture: (source: string) => void;
}

interface SliderDef {
  key: SensitivityKey;
  label: string;
  help: string;
  min: number;
  max: number;
  step: number;
  format: (v: number) => string;
}

const gbp = (v: number) => `£${Math.round(v).toLocaleString('en-GB')}`;
const pct = (v: number) => `${v}%`;
const roundTo = (v: number, step: number) => Math.round(v / step) * step;

const signedGbp = (delta: number) => {
  if (delta === 0) return '£0';
  return `${delta > 0 ? '+' : '−'}${formatGbp(Math.abs(delta))}`;
};

const deltaClass = (delta: number) =>
  delta > 0 ? 'text-emerald-700' : delta < 0 ? 'text-red-700' : 'text-gray-500';

function buildSliders(data: DentalIntakeData, b: SensitivityInputs): SliderDef[] {
  const hasNhs = data.practiceType === 'NHS Practice' || data.practiceType === 'Mixed Practice';
  const feeStep = b.feeIncome >= 1000000 ? 10000 : 5000;
  const profitStep = 1000;
  const sliders: SliderDef[] = [
    {
      key: 'feeIncome',
      label: 'Fee income',
      help: 'Total fees per year, same NHS / private mix.',
      min: roundTo(b.feeIncome * 0.5, feeStep),
      max: roundTo(b.feeIncome * 1.5, feeStep),
      step: feeStep,
      format: gbp,
    },
    {
      key: 'profit',
      label: 'Profit (EBITDA)',
      help: data.adjustedEbitda > 0
        ? 'The profit you entered, before any of the cost changes below.'
        : 'Our estimate of your profit, as you did not enter one.',
      min: Math.max(roundTo(b.profit * 0.5, profitStep), 0),
      max: Math.max(roundTo(b.profit * 1.5, profitStep), 50000),
      step: profitStep,
      format: gbp,
    },
    {
      key: 'associateCostPct',
      label: 'Associate & therapist costs',
      help: 'Share of fees paid to associates and therapists.',
      min: 20,
      max: 60,
      step: 1,
      format: pct,
    },
    {
      key: 'materialsLabPct',
      label: 'Materials & lab costs',
      help: 'Share of fees spent on materials and lab work.',
      min: 5,
      max: 30,
      step: 1,
      format: pct,
    },
    {
      key: 'staffWages',
      label: 'Staff wages',
      help: 'Nurses, reception and practice manager, per year.',
      min: roundTo(b.staffWages * 0.5, 5000),
      max: roundTo(b.staffWages * 1.5, 5000),
      step: 5000,
      format: gbp,
    },
    {
      key: 'planIncome',
      label: 'Patient plan income',
      help: 'Denplan / Practice Plan income, moved from fee-per-item (fees unchanged). Buyers pay more once plans reach 20% and 35% of fees.',
      min: 0,
      max: roundTo(b.feeIncome * 0.7, 5000),
      step: 5000,
      format: gbp,
    },
  ];
  if (data.practiceType !== 'Specialist Practice') {
    sliders.push({
      key: 'nhsSharePct',
      label: 'NHS share of fees',
      help: 'NHS v private mix. At 70% NHS a buyer sees an NHS practice; at 30% or less, a private one.',
      min: 0,
      max: 100,
      step: 5,
      format: pct,
    });
  }
  if (hasNhs) {
    sliders.push(
      {
        key: 'udaRate',
        label: 'UDA value',
        help: `£ per UDA on your ${(data.udaRequirement || 0).toLocaleString('en-GB')} contracted UDAs. £38+ earns a premium, £28 or less a discount.`,
        min: 20,
        max: 50,
        step: 0.5,
        format: (v) => `£${v.toFixed(2)}`,
      },
      {
        key: 'clawback',
        label: 'NHS clawback',
        help: 'Money handed back for UDAs not delivered, per year.',
        min: 0,
        max: Math.max(roundTo(b.clawback * 2, 5000), 50000),
        step: 1000,
        format: gbp,
      },
    );
  }
  sliders.push(
    {
      key: 'principalHours',
      label: 'Your chair hours',
      help: 'Hours a week you treat patients. Buyers pay more the less the practice relies on you.',
      min: 0,
      max: 45,
      step: 1,
      format: (v) => `${v} hrs/wk`,
    },
    {
      key: 'utilisationPct',
      label: 'Chair utilisation',
      help: 'How full the surgeries are. Fees rise or fall in proportion.',
      min: 40,
      max: 100,
      step: 5,
      format: pct,
    },
  );
  // Starting values must sit on the slider even if they fall outside the usual range.
  return sliders.map((s) => ({
    ...s,
    min: Math.min(s.min, b[s.key]),
    max: Math.max(s.max, b[s.key]),
  }));
}

export const SensitivitySliders: React.FC<Props> = ({ intakeData, report, onOpenCapture }) => {
  const baseline = useMemo(() => sensitivityBaseline(intakeData), [intakeData]);
  const sliders = useMemo(() => buildSliders(intakeData, baseline), [intakeData, baseline]);
  const [values, setValues] = useState<SensitivityInputs>(baseline);
  // A new intake resets the sliders.
  const [seenIntake, setSeenIntake] = useState(intakeData);
  if (seenIntake !== intakeData) {
    setSeenIntake(intakeData);
    setValues(baseline);
  }

  const base = report.mv1MarketValueGoodwill;
  const changed = sliders.filter((s) => values[s.key] !== baseline[s.key]);
  const changes = Object.fromEntries(changed.map((s) => [s.key, values[s.key]])) as Partial<SensitivityInputs>;

  const scenario = useMemo(
    () => calculateDentalValuation(applySensitivity(intakeData, changes)),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [intakeData, JSON.stringify(changes)],
  );
  const total = scenario.mv1MarketValueGoodwill - base;

  // Effect of each slider on its own, holding every other input where it started.
  const ownEffect = (key: SensitivityKey) =>
    values[key] === baseline[key] ? 0 : sensitivityGoodwill(intakeData, { [key]: values[key] }) - base;

  const set = (key: SensitivityKey, v: number) => setValues((prev) => ({ ...prev, [key]: v }));

  return (
    <div className="space-y-6">
      <div className="p-4 sm:p-6 rounded-[6px] border bg-[#FAF5EE]" style={{ borderColor: '#D6BC9E' }}>
        <div className="flex flex-col md:flex-row md:items-center justify-between pb-4 mb-4 border-b border-[#D6BC9E] gap-4">
          <div>
            <span className="text-xs font-bold uppercase tracking-wider text-[#A6521C] block mb-1">
              What-if sliders
            </span>
            <h4 className="text-xl font-bold text-gray-900" style={{ fontFamily: 'var(--font-heading)' }}>
              See how each number moves your valuation
            </h4>
            <p className="text-xs text-gray-600 mt-1 max-w-xl">
              Each slider starts at your figure. Move it up or down to see the £ change to your goodwill value. The
              figure under each slider is that change on its own; the total includes every change together. Uses the
              same valuation model as your headline figure.
            </p>
          </div>

          <div className="p-4 rounded-[6px] bg-white border border-[#D6BC9E] md:text-right flex-shrink-0" aria-live="polite">
            <span className="text-xs uppercase font-bold text-gray-500 block">Goodwill value</span>
            <div className="text-3xl font-bold text-[#A6521C]" style={{ fontFamily: 'var(--font-heading)' }}>
              {formatGbp(scenario.mv1MarketValueGoodwill)}
            </div>
            <span className={`text-sm font-bold block mt-0.5 ${deltaClass(total)}`}>
              {signedGbp(total)} vs your {formatGbp(base)}
            </span>
            <span className="text-[11px] text-gray-500 block">
              {scenario.ypMultiplierAdopted}x on {gbp(scenario.fmop)} profit
            </span>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {sliders.map((s) => {
            const v = values[s.key];
            const effect = ownEffect(s.key);
            const isMoved = v !== baseline[s.key];
            return (
              <div key={s.key} className="bg-white p-4 rounded-[6px] border" style={{ borderColor: 'var(--color-border)' }}>
                <div className="flex justify-between items-baseline gap-2 mb-1">
                  <label htmlFor={`sens-${s.key}`} className="text-xs font-bold uppercase text-gray-800">
                    {s.label}
                  </label>
                  <span className="text-sm font-bold text-[#A6521C] whitespace-nowrap">{s.format(v)}</span>
                </div>
                <p className="text-[11px] text-gray-500 mb-2">{s.help}</p>
                <input
                  id={`sens-${s.key}`}
                  type="range"
                  min={s.min}
                  max={s.max}
                  step={s.step}
                  value={v}
                  onChange={(e) => set(s.key, Number(e.target.value))}
                  className="w-full accent-[#A6521C]"
                />
                <div className="flex justify-between items-center text-[11px] mt-1">
                  <span className="text-gray-400">
                    Yours: {s.format(baseline[s.key])}
                    {isMoved && (
                      <button
                        type="button"
                        onClick={() => set(s.key, baseline[s.key])}
                        className="ml-2 underline text-gray-500 hover:text-gray-800"
                      >
                        reset
                      </button>
                    )}
                  </span>
                  <span className={`font-bold ${deltaClass(effect)}`}>
                    {isMoved ? `${signedGbp(effect)} on value` : 'No change'}
                  </span>
                </div>
              </div>
            );
          })}
        </div>

        <div className="mt-6 pt-4 border-t border-[#D6BC9E] flex flex-col sm:flex-row sm:items-center justify-between gap-4 text-xs">
          <div className="text-gray-600 space-y-0.5">
            <span className="block">
              Your valuation: <strong>{formatGbp(base)}</strong> ({report.ypMultiplierAdopted}x)
            </span>
            <span className={`block font-bold ${deltaClass(total)}`}>
              With these changes: {formatGbp(scenario.mv1MarketValueGoodwill)} ({signedGbp(total)})
            </span>
            <span className="block text-[11px] text-gray-500">
              Values round to the nearest £10K, so small moves can show £0.
            </span>
          </div>
          <div className="flex gap-2">
            <button
              type="button"
              onClick={() => setValues(baseline)}
              disabled={changed.length === 0}
              className="inline-flex items-center gap-1 px-3 py-2 rounded-[6px] border text-xs font-bold text-gray-700 bg-white disabled:opacity-40"
              style={{ borderColor: 'var(--color-border)' }}
            >
              <RotateCcw className="w-3.5 h-3.5" /> Reset all
            </button>
            <button onClick={() => onOpenCapture('Simulator Pre-Sale Sprint')} className="btn-primary !py-2 !px-4 text-xs font-bold">
              Implement This Action Plan &rarr;
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
