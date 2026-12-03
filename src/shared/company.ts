/**
 * The company that owns and runs Valubuild. Shown in the site footer, the
 * privacy notice, the terms of use and outgoing emails (UK company law requires
 * the registered name, number, place of registration and registered office on
 * the website and in business emails).
 *
 * Details from Companies House, checked 26 November 2026. `icoRegistration`
 * and `contactEmail` are null until they exist; pages show a placeholder.
 */
export const OPERATOR = {
  legalName: 'Smile Oasis Limited',
  companyNumber: '16025728',
  registeredIn: 'England and Wales',
  registeredOffice:
    'Chester House, Lloyd Drive, Cheshire Oaks Business Park, Ellesmere Port, Cheshire, CH65 9HQ',
  icoRegistration: null as string | null,
  contactEmail: null as string | null,
} as const;

/** One-line legal disclosure for footers and emails. */
export const OPERATOR_DISCLOSURE =
  `Valubuild is a product of ${OPERATOR.legalName}, registered in ${OPERATOR.registeredIn}, ` +
  `company number ${OPERATOR.companyNumber}. Registered office: ${OPERATOR.registeredOffice}.`;
