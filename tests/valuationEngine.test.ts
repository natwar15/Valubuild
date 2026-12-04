import { test } from 'node:test';
import assert from 'node:assert/strict';
import { calculateDentalValuation, resolveEbitdaBasis } from '../src/utils/valuationEngine.ts';
import {
  ASSOCIATE_LED_MULTIPLE,
  GOODWILL_PCT_OF_FEES,
  OWNER_OPERATED_MULTIPLE,
} from '../src/data/valuationBenchmarks.ts';
import { backtestReport, loadBacktestCases } from '../scripts/engineBacktest.ts';
import type { DentalIntakeData, PracticeType } from '../src/types.ts';

/** A plain practice: Midlands, 3 surgeries, no premiums or discounts. */
const practice = (o: Partial<DentalIntakeData> = {}): DentalIntakeData => ({
  practiceName: 'Test',
  practiceType: 'Mixed Practice',
  address: '-',
  postcode: '-',
  region: 'Midlands',
  yearsEstablished: 15,
  surgeriesCount: 3,
  floorAreaSqFt: 1800,
  tenure: 'Leasehold',
  hasDeconRoom: true,
  hasOpgCbctRoom: false,
  disabledAccess: true,
  turnover: 600000,
  nhsAnnualValue: 240000,
  udaRequirement: 8000,
  udaRate: 33,
  clawbackAmount: 0,
  privateFpiTurnover: 360000,
  privatePlanTurnover: 0,
  specialistReferralTurnover: 0,
  materialsAndLabCostPercent: 0,
  directAssociateTherapistCostPercent: 0,
  staffWagesPa: 0,
  adjustedEbitda: 0,
  principalChairHoursPerWeek: 30,
  associateRemunerationModel: 'percentage_split_bda',
  associateContracts: 'informal_some_covenants',
  surgeryChairUtilisationPercent: 80,
  hygieneTherapistModel: 'direct_access_active',
  cqcStatus: 'Good / Outstanding',
  ...o,
});

const near = (actual: number, expected: number, tolPct: number, msg: string) =>
  assert.ok(Math.abs(actual / expected - 1) <= tolPct / 100, `${msg}: ${actual} vs ${expected} (±${tolPct}%)`);

test('owner-operated profit is valued at the owner-operated multiple, not ~7x', () => {
  const r = calculateDentalValuation(practice({ adjustedEbitda: 210000, ebitdaBasis: 'owner_operated' }));
  near(r.mv1MarketValueGoodwill / 210000, OWNER_OPERATED_MULTIPLE['Mixed Practice'], 5, 'multiple of owner EBITDA');
});

test('associate-led profit in a fully managed practice is valued at the associate-led multiple', () => {
  const r = calculateDentalValuation(
    practice({ adjustedEbitda: 110000, ebitdaBasis: 'associate_led', principalChairHoursPerWeek: 5 }),
  );
  near(r.mv1MarketValueGoodwill / 110000, ASSOCIATE_LED_MULTIPLE['Mixed Practice'], 5, 'multiple of associate EBITDA');
});

test('for a working principal, the same profit is worth much less if it is owner-operated', () => {
  const owner = calculateDentalValuation(practice({ adjustedEbitda: 200000, ebitdaBasis: 'owner_operated' }));
  const assoc = calculateDentalValuation(practice({ adjustedEbitda: 200000, ebitdaBasis: 'associate_led' }));
  assert.ok(owner.mv1MarketValueGoodwill < assoc.mv1MarketValueGoodwill * 0.75, `${owner.mv1MarketValueGoodwill} vs ${assoc.mv1MarketValueGoodwill}`);
});

test('a practice quoted on either profit basis gets a similar value', () => {
  // Owner-operated profit = associate-led profit + the principal's replacement cost.
  const base = practice({ principalChairHoursPerWeek: 20 });
  const asOwner = calculateDentalValuation({ ...base, adjustedEbitda: 210000, ebitdaBasis: 'owner_operated' });
  const replacement = asOwner.methodologyComparison.reconstitutedNetProfit.principalClinicalSalaryAllowance;
  const asAssoc = calculateDentalValuation({ ...base, adjustedEbitda: 210000 - replacement, ebitdaBasis: 'associate_led' });
  near(asOwner.mv1MarketValueGoodwill, asAssoc.mv1MarketValueGoodwill, 1, 'owner vs associate basis');
});

test('both bases at market margins land near the published % of fees', () => {
  // Christie: owner-operated margin ~33%, associate-led ~17%. A benchmark
  // practice should then sit near NASDAL's goodwill % of fees (95-135%) and
  // under the listings' asking median (~140%).
  const types: PracticeType[] = ['NHS Practice', 'Mixed Practice', 'Private Practice', 'Specialist Practice'];
  for (const practiceType of types) {
    const owner = calculateDentalValuation(practice({ practiceType, adjustedEbitda: 0.33 * 600000, ebitdaBasis: 'owner_operated' }));
    const assoc = calculateDentalValuation(
      practice({ practiceType, adjustedEbitda: 0.17 * 600000, ebitdaBasis: 'associate_led', principalChairHoursPerWeek: 5 }),
    );
    for (const r of [owner, assoc]) {
      const pct = (r.mv1MarketValueGoodwill / 600000) * 100;
      assert.ok(pct >= 90 && pct <= 150, `${practiceType}: ${pct.toFixed(0)}% of fees`);
    }
  }
});

test('fee-only valuation uses the NASDAL segment figure', () => {
  const r = calculateDentalValuation(practice({ practiceType: 'NHS Practice' }));
  assert.equal(r.methodologyComparison.grossFeesTurnover.adoptedPercent, GOODWILL_PCT_OF_FEES['NHS Practice']);
});

test('older intakes without a basis: busy principal means owner-operated', () => {
  assert.equal(resolveEbitdaBasis(practice({ principalChairHoursPerWeek: 30 })), 'owner_operated');
  assert.equal(resolveEbitdaBasis(practice({ principalChairHoursPerWeek: 6 })), 'associate_led');
  assert.equal(resolveEbitdaBasis(practice({ principalChairHoursPerWeek: 30, ebitdaBasis: 'associate_led' })), 'associate_led');
});

test('reported FMOP x YP reconciles to the headline value, and fixes are positive', () => {
  const r = calculateDentalValuation(
    practice({ adjustedEbitda: 200000, ebitdaBasis: 'owner_operated', clawbackAmount: 30000, surgeryChairUtilisationPercent: 65 }),
  );
  near(r.fmop * r.ypMultiplierAdopted, r.mv1MarketValueGoodwill, 1, 'FMOP x YP');
  assert.ok(r.topFixes.length > 0);
  for (const f of r.topFixes) {
    assert.ok(f.estimatedPoundImpactMin > 0 && f.estimatedPoundImpactMin <= f.estimatedPoundImpactMax, f.id);
  }
  assert.ok(r.potentialUpsidePounds >= 0);
});

// Back-test against broker asking prices. Needs the private listings file
// (MARKET_DATA_DIR, default data/market); skipped when it isn't there.
const cases = loadBacktestCases();
test('back-test against broker listings', { skip: cases ? false : 'no listings_all.csv in MARKET_DATA_DIR' }, () => {
  const report = backtestReport(cases!);
  console.table(report);
  const all = report['All listings'];
  const owner = report['Profit given: owner_operated'];
  const assoc = report['Profit given: associate_led'];
  assert.ok(all.n >= 100, `only ${all.n} listings`);
  // Old engine: 35.8% median error overall, 55% (and 1.55x too high) on owner-operated profit.
  assert.ok(all.medianAbsPctError <= 27, `overall error ${all.medianAbsPctError}%`);
  for (const [name, s] of [['owner-operated', owner], ['associate-led', assoc]] as const) {
    assert.ok(s.medianAbsPctError <= 23, `${name} error ${s.medianAbsPctError}%`);
    assert.ok(s.medianRatio >= 0.9 && s.medianRatio <= 1.1, `${name} bias ${s.medianRatio}`);
  }
});

// ---------------------------------------------------------------------------
// What-if sliders
// ---------------------------------------------------------------------------
import { sensitivityBaseline, sensitivityGoodwill, applySensitivity } from '../src/utils/valuationEngine.ts';

const sliderCases: Array<[string, DentalIntakeData]> = [
  ['estimated profit', practice()],
  ['typed owner profit', practice({ adjustedEbitda: 180000, ebitdaBasis: 'owner_operated' })],
  ['cost split', practice({ materialsAndLabCostPercent: 15, directAssociateTherapistCostPercent: 40, staffWagesPa: 110000 })],
  ['associate-led, clawback', practice({ adjustedEbitda: 120000, ebitdaBasis: 'associate_led', principalChairHoursPerWeek: 8, clawbackAmount: 20000 })],
];

test('sliders left at their starting values give exactly the headline valuation', () => {
  for (const [name, d] of sliderCases) {
    const base = calculateDentalValuation(d).mv1MarketValueGoodwill;
    assert.equal(sensitivityGoodwill(d, {}), base, name);
    assert.equal(sensitivityGoodwill(d, sensitivityBaseline(d)), base, name);
  }
});

test('each slider moves the valuation the expected way', () => {
  for (const [name, d] of sliderCases) {
    const b = sensitivityBaseline(d);
    const base = sensitivityGoodwill(d, {});
    const up = (k: keyof typeof b, v: number) => sensitivityGoodwill(d, { [k]: v });
    assert.ok(up('feeIncome', b.feeIncome * 1.2) > base, `${name}: more fees`);
    assert.ok(up('profit', b.profit * 1.2) > base, `${name}: more profit`);
    assert.ok(up('associateCostPct', b.associateCostPct + 5) < base, `${name}: dearer associates`);
    assert.ok(up('materialsLabPct', b.materialsLabPct + 5) < base, `${name}: dearer materials`);
    assert.ok(up('staffWages', b.staffWages + 40000) < base, `${name}: higher wages`);
    assert.ok(up('udaRate', b.udaRate + 4) > base, `${name}: better UDA rate`);
    assert.ok(up('utilisationPct', b.utilisationPct + 10) > base, `${name}: fuller chairs`);
    assert.ok(up('planIncome', d.turnover * 0.4) >= base, `${name}: more plan income`);
    assert.ok(up('clawback', b.clawback + 30000) < base, `${name}: more clawback`);
  }
});

test('profit slider is valued at the same multiple as the headline', () => {
  const d = practice({ adjustedEbitda: 200000, ebitdaBasis: 'owner_operated' });
  const base = sensitivityGoodwill(d, {});
  const plus = sensitivityGoodwill(d, { profit: 220000 });
  near(plus - base, base / 10, 15, '10% more profit is ~10% more value');
});

test('moving the NHS share across 70% reclassifies the practice', () => {
  const d = practice();
  assert.equal(applySensitivity(d, { nhsSharePct: 85 }).practiceType, 'NHS Practice');
  assert.equal(applySensitivity(d, { nhsSharePct: 10 }).practiceType, 'Private Practice');
  assert.equal(applySensitivity(d, { nhsSharePct: 45 }).practiceType, 'Mixed Practice');
});

test('working more chair hours never raises the value in a what-if', () => {
  const cases: DentalIntakeData[] = [
    ...sliderCases.map(([, d]) => d),
    practice({ adjustedEbitda: 150000, ebitdaBasis: 'associate_led', principalChairHoursPerWeek: 24, turnover: 720000 }),
    practice({ adjustedEbitda: 260000, ebitdaBasis: 'owner_operated', principalChairHoursPerWeek: 35 }),
  ];
  // Not covered: a practice worth less fully managed than owner-operated (little
  // profit left once the principal is replaced), whose value rests on a working owner.
  const managedWorthMore = (d: DentalIntakeData) => {
    const m = calculateDentalValuation(d).methodologyComparison;
    return m.corporateEbitda.valuationGbp >= m.reconstitutedNetProfit.valuationGbp;
  };
  const covered = cases.filter(managedWorthMore);
  assert.ok(covered.length >= 4, 'enough cases covered');
  for (const d of covered) {
    let previous = Infinity;
    for (let h = 0; h <= 45; h += 1) {
      const v = sensitivityGoodwill(d, { principalHours: h });
      assert.ok(v <= previous, `${d.ebitdaBasis ?? 'estimated'} profit: ${h} hrs ${v} > ${h - 1} hrs ${previous}`);
      previous = v;
    }
  }
});
