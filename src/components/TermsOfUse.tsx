import React from 'react';
import { OPERATOR } from '../shared/company';

const border = { borderColor: 'var(--color-border)' };

const H: React.FC<{ children: React.ReactNode }> = ({ children }) => (
  <h3 className="text-base font-bold text-[#26231E] mt-6 mb-2" style={{ fontFamily: 'var(--font-heading)' }}>
    {children}
  </h3>
);

/**
 * DRAFT terms of use. Should be reviewed by a solicitor before paid plans go
 * live; payment, refund and cancellation terms are not covered yet.
 */
export const TermsOfUse: React.FC<{ onOpenPrivacy?: () => void }> = ({ onOpenPrivacy }) => (
  <div className="bg-white border rounded-[6px] p-6 sm:p-8 text-left text-sm text-[#26231E] leading-relaxed max-w-3xl mx-auto" style={border}>
    <h2 className="text-2xl font-bold" style={{ fontFamily: 'var(--font-heading)' }}>
      Terms of use
    </h2>
    <p className="text-xs text-[#6B6459] mt-1">Draft, pending review.</p>

    <H>Who we are</H>
    <p>
      Valubuild is a product of <strong>{OPERATOR.legalName}</strong>, a company registered in {OPERATOR.registeredIn}{' '}
      (company number {OPERATOR.companyNumber}), registered office {OPERATOR.registeredOffice}. In these terms "we" and
      "us" means {OPERATOR.legalName}. Contact us at <strong>{OPERATOR.contactEmail ?? '[contact email]'}</strong>.
    </p>

    <H>What Valubuild is, and isn't</H>
    <p>
      Valubuild gives planning estimates of what a dental practice might be worth, based on the figures you enter,
      public broker listings and published market surveys. An estimate is not a formal valuation (for example a RICS
      Red Book valuation), not an offer to buy, and not financial, tax, legal or investment advice. Real sale prices
      depend on buyers, diligence, contracts and timing. Before you make a decision, take advice from a qualified
      adviser, broker or valuer.
    </p>

    <H>Your account</H>
    <ul className="list-disc pl-5 space-y-1">
      <li>You need an account to save valuations. Keep your sign-in details private; you're responsible for what happens under your account.</li>
      <li>Only enter figures you're entitled to share. Don't upload other people's personal data unless you have the right to.</li>
      <li>You can delete your saved valuations or your whole account at any time from the valuation page.</li>
    </ul>

    <H>Fair use</H>
    <p>
      Please don't scrape or bulk-download the site, try to re-identify practices or owners from the anonymised data,
      submit invented figures to the pool, or interfere with the service. We may suspend accounts that do.
    </p>

    <H>Our content</H>
    <p>
      The site, its reports, benchmarks and software belong to {OPERATOR.legalName} or its licensors. You can use
      reports about your own practice however you like, including sharing them with your advisers. Market data
      summaries are for your own use and may not be resold.
    </p>

    <H>Accuracy and liability</H>
    <p>
      We work to keep the data and calculations accurate, but market data comes from third parties and may be
      incomplete or out of date, and the free service is provided as it is. To the extent the law allows, we aren't
      liable for decisions made on the basis of an estimate, or for indirect or business losses. Nothing in these terms
      limits liability for death or personal injury caused by negligence, for fraud, or for anything else that can't
      be limited by law.
    </p>

    <H>Privacy</H>
    <p>
      How we use your data is set out in the{' '}
      {onOpenPrivacy ? (
        <button onClick={onOpenPrivacy} className="underline">privacy notice</button>
      ) : (
        'privacy notice'
      )}
      .
    </p>

    <H>Paid plans</H>
    <p>Paid reports and subscriptions are not on sale yet. Their prices, cancellation and refund terms will be set out here before they are.</p>

    <H>Changes and law</H>
    <p>
      We may update these terms; the current version is always on this page. These terms are governed by the law of
      England and Wales, and its courts have jurisdiction.
    </p>
  </div>
);
