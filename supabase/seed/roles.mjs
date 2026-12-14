// Source of truth for roles and their task types.
// Edit this file, then run `npm run seed:roles` to regenerate the SQL migration
// (supabase/migrations/20261214000300_roles.sql) and apply it.

const GA_INTRO = 'Non-asset, non-Activity related admin work including:';
const GA = [GA_INTRO, 'Emails/support calls', 'Supporting other teams', 'Site visits', 'Violations admin', 'Travel time between sites'];
const GA_REPORTS = [GA_INTRO, 'Emails/support calls', 'Supporting other teams', 'Violations admin', 'Reports'];
const GA_ONCALL = [GA_INTRO, 'Emails/support calls', 'Supporting other teams', 'Site visits', 'Violations admin', 'Afterhour/On-Call Work', 'Travel time between sites'];
const TRAIN = ['ELC courses', 'Mandatory business training'];
const MEET = ['Management Team Meetings', 'CPM', 'Capacity', 'Product', 'AOS', 'CommSol meetings'];
const MEET_SITE = [...MEET, 'Site Ops, Internal Project Meetings'];
const USER_TRAIN = ['Training/Support for other Cross Functional Teams', 'Staff Training'];
const REPORTING = ['Generating and analyzing reports', 'Smartsheet template/workspace creation or enhancement'];
const TICKET = ['Handling issues reported by multiple teams'];
const PRPO = ['Management of Purchase Requisitions (PR) and Purchase Orders (PO)'];
const VENDOR_FULL = [
  'Managing and supporting vendors and suppliers/Contracts/packages',
  'Equipment/Manufacturer Support (on/off site)',
  'Integrating new vendors/suppliers',
];
const VENDOR = ['Managing and supporting vendors and suppliers'];
const CONSTRUCTION = ['Meeting Physical build designs and operational requirements', 'Technical coordination', 'Planning collaboratively'];
const PUE = ['Determine energy efficiency, Monitor energy usage'];
const BUDGET = ['Monitoring budgets, meeting goals'];
const PM_INTERNAL = ['Managing Internal projects (EoL projects, Infrastructure expansion, Sustainability initiatives, etc.)'];
const PM_SIMPLE = ['Managing Internal projects'];
const CUST_DEPLOY = ['Managing Customer Deployments projects.'];
const CUST_ENGAGE = ['Engaging with customers on campus'];
const AUDIT = ['Support audits'];
const PRESALES = ['Address Technical and Financial concerns', 'Pre-sales builds', 'Engage w/ account teams', 'CPMs', 'Site Ops'];

const ENGINEERING = [
  ['General and Administrative', GA_ONCALL],
  ['Training/Safety Mods', TRAIN],
  ['Meeting', MEET_SITE],
  ['User Training/Support', USER_TRAIN],
  ['Budget Management', BUDGET],
  ['Project Management/Support', PM_INTERNAL],
  ['Construction support', CONSTRUCTION],
  ['DCIM/DQ', []],
  ['PUE/Efficiency Support', PUE],
  ['Analysis/Research/Investigation', []],
  ['BMS Maintenance/Enhancements', []],
  ['Incident Management/Support', []],
  ['System Enhancement', []],
  ['Control/Alarming support', []],
  ['Audit support', AUDIT],
  ['Customer Deployment/Support', CUST_DEPLOY],
  [
    'MOP Reviews',
    ['Documented and reviewed MOP (Method of Procedure) details for IBX activities, ensuring accuracy, compliance, and readiness for operational changes.'],
  ],
  [
    'Liquid Cooling',
    ['Maintained project documentation, tracked deployment activities, and supported infrastructure readiness planning for liquid cooling initiatives.'],
  ],
];

/** @type {{ name: string, tasks: [string, string[]][] }[]} */
export const ROLES = [
  {
    name: 'Operations Project Management',
    tasks: [
      ['General and Administrative', GA_REPORTS],
      ['Training', TRAIN],
      ['Meeting', MEET],
      ['IBX/Project Walkthroughs', ['Travel time between the sites']],
      ['Vendor Management', VENDOR_FULL],
      ['Finance Management', [...BUDGET, ...PRPO, 'Procurement', 'FP&A Support']],
      [
        'Project Administration',
        [
          'EOL planning',
          'Supporting other teams',
          'Site visits',
          'Management Team Meetings',
          "Project preparation (RFP's)",
          'Legal Support - internal',
          'Customer builds (FLEX/Capacity expansion)',
        ],
      ],
      ['Reporting and Analysis', REPORTING],
      ['Contract Management', ['Manage the contracts for customers and suppliers in the Contract Management System']],
      ['Construction Support', ['Meeting Physical build designs and operational requirements', 'Technician co-ordination and planning collaboratively']],
    ],
  },
  {
    name: 'Technical Development Management',
    tasks: [
      ['General and Administrative', GA_REPORTS],
      ['Training/Safety Mods', TRAIN],
      ['Meeting', ['Project Meetings']],
      ['Vendor Management/Onboarding support', VENDOR_FULL],
      ['Reporting and Analysis', REPORTING],
      ['Ticket Management', TICKET],
      ['PR/PO Lifecycle', PRPO],
      ['Deployment Project Management, Reporting & Comms', PM_SIMPLE],
      ['Construction support', CONSTRUCTION],
      ['Customer Engagement', ['Working with customers on campus']],
      ['Contract Management', ['Contract creation', 'Manage the contracts for customers and suppliers in the Contract Management System']],
      ['IBX/Project Walkthroughs', ['Travel time between sites or metros and time spent working on cage builds, engagement with Site Ops, QA, etc.']],
      ['Capacity Support', []],
      ['Finance Support', ['Managers Operations spends significant time on budgetary management.']],
      ['Data Audit', AUDIT],
      ['Pre-sales Support', PRESALES],
    ],
  },
  {
    name: 'Maximo Administration',
    tasks: [
      ['General and Administrative', GA],
      ['Training/Safety Mods', TRAIN],
      ['Meeting', MEET],
      ['Audit Support', AUDIT],
      ['User Training/Support', USER_TRAIN],
      ['Reporting and Analysis', REPORTING],
      ['Ticket Management', TICKET],
      ['Project Management/Support', PM_SIMPLE],
      ['PUE/Efficiency Support', PUE],
      ['Vendor Management Support', VENDOR_FULL],
      ['Capacity Support', []],
      ['Customer Engagement', CUST_ENGAGE],
      ['Analysis/Research/Investigation', []],
      ['QA', []],
      ['Incident Management/Support', []],
      ['Asset Management', ['Verifying assets and Data clean up in Maximo']],
    ],
  },
  {
    name: 'Physical Security Operations',
    tasks: [
      ['General and Administrative', GA],
      ['Training/Safety Mods', ['Capture training and safety responsibilities for IBX personnel']],
      ['Meeting', ['Internal Project Meetings', 'Site Ops, Internal Project Meetings']],
      ['Vendor Management', ['Seeking quotes, on-site assistance, escorting, and administration for vendors (e.g. access approvals)']],
      ['Audit Support', ['Security audits']],
      [
        'Security Services',
        ['Non-technical security work - e.g., footage reviews, security planning, working with teams to implement security to facilitate IBX business.'],
      ],
      [
        'Security Systems Installation/Repair',
        [
          'Capture time spent for installs, repairs, project work, for internal business partners and customers, including time spent securing operational activities such as integrating security systems in new cage builds.',
          'For example repair of lock strike plates and doors, cameras, or Access Control Systems down, firmware upgrades, etc.',
        ],
      ],
      ['Finance Management', ['Managers Security Operations spends significant time on budgetary management.']],
      ['Customer Deployment/Support', CUST_DEPLOY],
      ['Project Management/Support', PM_INTERNAL],
    ],
  },
  {
    name: 'Compliance',
    tasks: [
      ['General and Administrative', GA],
      ['Training/Safety Mods', TRAIN],
      ['Meeting', MEET],
      ['Audit Support', ['Support standards and regulatory audits']],
      ['User Training/Support', USER_TRAIN],
      ['Reporting and Analysis', REPORTING],
      ['Ticket Management', TICKET],
      ['Project Management/Support', PM_SIMPLE],
      [
        'Lifecycle planning',
        ['Planning Preventive maintenance, planning of regulatory controls and decommissioning further to EOL and Equinix HSE policies'],
      ],
      ['Pre-sales Support', PRESALES],
      [
        'On-site Inspections',
        [
          'To cover all types of inspections: safety inspections, security and physical access reviews, environmental or operational inspections, vendor-compliance checks, documentation verification, follow-up inspections, etc.',
        ],
      ],
      ['Equinix standard requirements', []],
      ['Financial support', []],
      ['Capacity Support', []],
      ['Customer Engagement', []],
      ['Analysis/Research/Investigation', []],
      ['Incident Management/Support', []],
      ['Vendor Management Support', VENDOR],
      ['Vendor Onboarding Support', ['Integrate new vendors/suppliers and support in call for tender for suppliers/contractors']],
      ['PR/PO Lifecycle', ['Manages Purchase Requisitions (PR) and Purchase Orders (PO)']],
      ['Regulatory Management', ['Manages and communicates regulatory controls and changes linked to EHS and Sustainability']],
      [
        'Certification Support',
        [
          'Ensuring continuous compliance, coordinating internal and external audits, document management, findings management, maintaining evidence repositories, reporting to management and governance bodies, etc.',
        ],
      ],
      [
        'Operations Support',
        [
          'Policy and procedure implementation support, risk management & control guidance, regulatory support, incident response & escalation support, training & awareness, support on operational procedures & documentation, vendor compliance support, continuous improvement, day-to-day operational queries, etc.',
        ],
      ],
    ],
  },
  {
    name: 'Cross Functional Engineering',
    tasks: [
      ['General and Administrative', GA],
      ['Training/Safety Mods', TRAIN],
      ['Meeting', MEET_SITE],
      ['Audit Support', AUDIT],
      ['User Training/Support', USER_TRAIN],
      ['Vendor Management Support', VENDOR],
      ['Reporting and Analysis', REPORTING],
      ['Ticket Management', TICKET],
      ['Budget Management', BUDGET],
      ['PR/PO Lifecycle', PRPO],
      ['Project Management/Support', PM_INTERNAL],
      ['Construction support', CONSTRUCTION],
      ['Lifecycle planning', ['Maintenance, planning and decommissioning']],
      ['Workplace Inspection', []],
      ['PUE/Efficiency Support', PUE],
      ['Financial support', []],
      ['Capacity Support', []],
      ['Customer Deployment/Support', CUST_DEPLOY],
    ],
  },
  {
    name: 'Finance Expense Management',
    tasks: [
      ['General and Administrative', GA],
      ['Training/Safety Mods', TRAIN],
      ['Meeting', MEET],
      [
        'Invoice/AP',
        ['Follow up missing invoices', 'Follow up and resolve on Hold Invoices', 'Follow up Disputed Invoices', 'Create and submit UPR form for payment approval'],
      ],
      ['User Training/Support', USER_TRAIN],
      ['Vendor Management Support', ['Managing and supporting vendors and suppliers, Agiloft/legal work']],
      [
        'Reporting and Analysis',
        [
          'Generating and analyzing reports',
          'Review month end Open POs',
          'Monthly CAPEX Flux Variances',
          'Monthly OPEX Flux Variances',
          'Smartsheet template/workspace creation or enhancement',
        ],
      ],
      ['Budget Management', [...BUDGET, 'Creating Budget Template', 'Budget Review meeting', 'Quarterly Budget Forecast']],
      ['PR/PO Lifecycle', [...PRPO, 'Submit a Change Order']],
      ['Financial support', [...CONSTRUCTION, 'Ad-hoc financial request']],
      ['PO Support', ['Projects support']],
    ],
  },
  { name: 'Controls Engineering', tasks: ENGINEERING },
  {
    name: 'Ops Support',
    tasks: [
      ['General and Administrative', GA],
      ['Training/Safety Mods', TRAIN],
      ['Meeting', MEET],
      ['Audit Support', AUDIT],
      ['User Training/Support', USER_TRAIN],
      ['Reporting and Analysis', REPORTING],
      ['Ticket Management', TICKET],
      ['Project Management/Support', PM_SIMPLE],
      ['Capacity Support', ['Supporting CFR and Caplogix team']],
      ['System Enhancement', ['Raising Enhancements or Change requests']],
      ['Incident Management/Support', ['Supporting INC']],
      [
        'Contract Management',
        [
          'Creation of contracts upon request from Operations (NDA, framework agreement, application contract, amendments)',
          'Review of contracts',
          'Negotiation of contract terms',
          'Organization of or participation in QBRs (local or global/regional procurement)',
        ],
      ],
      [
        'RFP Management',
        [
          'Management and support of contracts within Procurement’s scope in collaboration with them',
          'Monitoring of contract execution (SLA compliance, deliverables, KPIs, etc.)',
          'Claim management (from Equinix to the supplier or from the supplier to Equinix)',
          'Supporting operations in the management of day-to-day activities related to suppliers and the contractual relationship',
          'Supplier relationship management',
          'Contract management organizational matters',
        ],
      ],
      ['PUE/Efficiency Support', PUE],
      ['Vendor Management Support', VENDOR_FULL],
      ['Customer Engagement', CUST_ENGAGE],
      ['Analysis/Research/Investigation', []],
      ['QA', []],
      ['Asset Management', ['Verifying assets and Data clean up in Maximo, Planned maintenance management systems (PMS)']],
    ],
  },
  { name: 'Telecom Engineering', tasks: ENGINEERING },
  { name: 'Electrical Engineering', tasks: ENGINEERING },
  { name: 'Mechanical Engineering', tasks: ENGINEERING },
];

/** First matching rule wins: same kind of task → same emoji + colour across roles. */
export const STYLE_RULES = [
  [/user training/, '🧑‍🏫', '#00B5B8'],
  [/^training/, '🎓', '#8E7CFF'],
  [/general/, '📋', '#F5B82E'],
  [/meeting/, '💬', '#FF7675'],
  [/walkthrough/, '🚶', '#E17055'],
  [/vendor/, '🤝', '#00B894'],
  [/invoice/, '🧾', '#EB4D4B'],
  [/pr\/po|po support/, '🧾', '#C56CF0'],
  [/budget/, '💰', '#F0932B'],
  [/financ/, '💰', '#E1A21C'],
  [/customer deployment/, '🚀', '#686DE0'],
  [/project/, '🗂️', '#6C5CE7'],
  [/report/, '📊', '#4DA3FF'],
  [/rfp/, '📨', '#6AB04C'],
  [/contract/, '📝', '#E77F67'],
  [/construction/, '🏗️', '#D4A017'],
  [/ticket/, '🎫', '#FD79A8'],
  [/customer/, '🙋', '#F368E0'],
  [/capacity/, '📦', '#2EAADC'],
  [/audit/, '🔍', '#0ABDE3'],
  [/pre-sales/, '💼', '#10AC84'],
  [/pue/, '⚡', '#F7B731'],
  [/analysis/, '🔬', '#7158E2'],
  [/^qa$/, '✅', '#1DD1A1'],
  [/incident/, '🚨', '#EE5253'],
  [/asset/, '🏷️', '#8395A7'],
  [/security services/, '🛡️', '#4B4BC3'],
  [/security systems/, '🔐', '#576574'],
  [/lifecycle/, '♻️', '#27AE60'],
  [/inspection/, '🦺', '#FF9F43'],
  [/standard/, '📏', '#54A0FF'],
  [/regulatory/, '⚖️', '#B33771'],
  [/certification/, '📜', '#D980FA'],
  [/operations support/, '🧭', '#3B3B98'],
  [/dcim/, '🖥️', '#22A6B3'],
  [/bms/, '🛠️', '#7F8FA6'],
  [/system enhancement/, '✨', '#9B59B6'],
  [/alarm/, '🔔', '#E84393'],
  [/mop/, '📘', '#0984E3'],
  [/liquid/, '💧', '#00CEC9'],
];

export function styleFor(name) {
  const n = name.toLowerCase();
  for (const [re, emoji, color] of STYLE_RULES) if (re.test(n)) return { emoji, color };
  return { emoji: '⏱️', color: '#6C5CE7' };
}
