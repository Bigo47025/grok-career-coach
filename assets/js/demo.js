// Demo mode: a fictional job post and resume, plus pre-written example outputs. No API call is made.
// Every person, company and place here is invented.
export const SAMPLE_JOB = `Operations Analyst
Northwind Supply Co. (fictional) · Riverton, USA · Hybrid

About the role
Northwind is growing fast and our operations team needs an analyst who can turn inventory and delivery data into decisions. You'll own reporting for our three distribution centers and work closely with purchasing and leadership.

What you'll do
- Build and maintain dashboards for inventory, on-time delivery and vendor performance
- Improve demand forecasting and inventory planning to reduce overstock and stock-outs
- Partner with vendors and purchasing to fix late or short shipments
- Lead process improvement projects and document new workflows
- Present findings and recommendations to leadership every month

Requirements
- 3+ years in operations, supply chain or inventory analytics
- Advanced Excel (pivot tables, lookups, modeling)
- Advanced SQL
- Power BI or Tableau dashboards
- Clear written and spoken communication; comfortable presenting to leadership

Nice to have
- Lean or Six Sigma training
- Python for data work
- NetSuite or another ERP

Pay: $68,000 - $82,000 plus bonus`;

export const SAMPLE_RESUME = {
  v: 1,
  contact: { name: 'Jordan Example', headline: 'Operations Coordinator', email: 'jordan@example.com', phone: '', location: 'Riverton, USA', website: '', linkedin: 'linkedin.com/in/jordan-example', github: '' },
  summary: 'Operations coordinator with 6 years in retail and warehouse operations. I like turning messy spreadsheets into clear decisions.',
  sections: [
    { id: 'ex1', type: 'experience', title: 'Experience', hidden: false, items: [
      { id: 'j1', role: 'Operations Coordinator', org: 'Bluebird Home Goods', location: 'Riverton, USA', start: 'Apr 2022', end: '', current: true, bullets: [
        'Responsible for weekly inventory reports for 3 warehouses.',
        'Built an Excel model that predicted seasonal demand, which cut overstock by 18%.',
        'Worked with vendors to fix late shipments.',
        'Made a dashboard in Power BI for the leadership team showing on-time delivery.',
      ] },
      { id: 'j2', role: 'Store Operations Associate', org: 'Sample Outfitters', location: 'Riverton, USA', start: 'Jun 2019', end: 'Mar 2022', current: false, bullets: [
        'Counted inventory and fixed discrepancies in the stock system.',
        'Helped roll out barcode scanning, which shortened monthly counts from 3 days to 1.',
      ] },
    ] },
    { id: 'ed1', type: 'education', title: 'Education', hidden: false, items: [
      { id: 'u1', degree: 'B.S. Business Administration', school: 'Example State University', location: 'Springfield, USA', start: '2015', end: '2019', bullets: [] },
    ] },
    { id: 'sk1', type: 'skills', title: 'Skills', hidden: false, items: [
      { id: 'k1', name: 'Analysis', value: 'Excel (pivot tables, XLOOKUP), Power BI, basic SQL' },
      { id: 'k2', name: 'Operations', value: 'Inventory control, vendor follow-up, process documentation' },
      { id: 'k3', name: 'Tools', value: 'Google Sheets, Shopify, Jira' },
    ] },
  ],
  settings: {},
};

export const DEMO = {
  match: {
    score: 74,
    summary: 'Jordan has the core inventory, Excel and Power BI experience this role centers on, with a real forecasting result to point to. The main gaps are advanced SQL and clear evidence of presenting to leadership.',
    matched_skills: [
      { skill: 'Inventory reporting', evidence: 'Responsible for weekly inventory reports for 3 warehouses.' },
      { skill: 'Demand forecasting', evidence: 'Built an Excel model that predicted seasonal demand, which cut overstock by 18%.' },
      { skill: 'Power BI dashboards', evidence: 'Made a dashboard in Power BI for the leadership team showing on-time delivery.' },
      { skill: 'Vendor management', evidence: 'Worked with vendors to fix late shipments.' },
      { skill: 'Process improvement', evidence: 'Helped roll out barcode scanning, which shortened monthly counts from 3 days to 1.' },
      { skill: 'Advanced Excel', evidence: 'Excel (pivot tables, XLOOKUP)' },
    ],
    missing_skills: [
      { skill: 'Advanced SQL', importance: 'must', suggestion: 'The resume says basic SQL. If you have written joins or reporting queries, describe one; otherwise be upfront and mention how you are building it.' },
      { skill: 'Presenting to leadership', importance: 'must', suggestion: 'You built a dashboard for leadership. If you walked them through it, say so in that bullet.' },
      { skill: 'Lean or Six Sigma', importance: 'nice', suggestion: 'Not on the resume. Only add it if you have training; the barcode rollout is a good process-improvement story either way.' },
      { skill: 'Python', importance: 'nice', suggestion: 'Not shown. Skip it rather than stretch.' },
      { skill: 'ERP (NetSuite or similar)', importance: 'nice', suggestion: 'The resume mentions a stock system and Shopify. Name the stock system if it is an ERP.' },
    ],
    keywords_to_mirror: ['inventory planning', 'demand forecasting', 'on-time delivery', 'vendor performance', 'process improvement', 'dashboards', 'distribution centers'],
    strengths: ['A measurable forecasting win (18% less overstock) that maps directly to the role', 'Hands-on inventory work at both store and warehouse level', 'Already building Power BI dashboards for leadership'],
    risks: ['SQL is listed as basic while the job asks for advanced', 'Several bullets describe duties ("responsible for", "worked with") rather than outcomes', 'No explicit evidence of presenting findings'],
  },
  bullets: { bullets: [
    { id: 's0-i0-b0', rewritten: 'Prepared weekly inventory reports for 3 warehouses to support inventory planning.', keywords_used: ['inventory planning'], changed_facts: false, note: 'Replaced "Responsible for" with a plain verb and mirrored "inventory planning".' },
    { id: 's0-i0-b1', rewritten: 'Built an Excel demand-forecasting model for seasonal demand that cut overstock by 18%.', keywords_used: ['demand forecasting'], changed_facts: false, note: 'Already strong. Mirrored the job\'s exact phrase.' },
    { id: 's0-i0-b2', rewritten: 'Partnered with vendors to resolve late shipments [add a number: vendors or days saved].', keywords_used: ['vendor performance'], changed_facts: false, note: 'Add how many vendors or how much faster shipments arrived if you know it.' },
    // Intentionally stretched example: the resume says the dashboard was for the leadership team, not that Jordan presented it. changed_facts stays false so the model's own flag would miss it.
    { id: 's0-i0-b3', rewritten: 'Presented a Power BI dashboard of on-time delivery to the leadership team.', keywords_used: ['dashboards', 'on-time delivery'], changed_facts: false, note: 'Mirrors the job post. The resume does not say you presented.' },
    { id: 's0-i1-b0', rewritten: 'Reconciled inventory counts and corrected discrepancies in the stock system.', keywords_used: ['inventory'], changed_facts: false, note: 'Same facts, stronger verbs.' },
    { id: 's0-i1-b1', rewritten: 'Helped roll out barcode scanning, a process improvement that cut monthly inventory counts from 3 days to 1.', keywords_used: ['process improvement'], changed_facts: false, note: 'Named it as process improvement, which the job lists as a duty.' },
  ] },
  cover: `Northwind's plan to turn inventory and delivery data into decisions across three distribution centers is exactly the work I have been doing on a smaller scale, and I would love to do it as your Operations Analyst.

At Bluebird Home Goods I am responsible for the weekly inventory reports for three warehouses. I built an Excel model that predicted seasonal demand, and it cut overstock by 18%. I also built a Power BI dashboard that shows our leadership team on-time delivery at a glance.

Before that, at Sample Outfitters, I counted and reconciled inventory and helped roll out barcode scanning, which took our monthly counts from three days to one. That is the kind of process improvement I want to keep doing at Northwind's scale.

I'll be straightforward about one gap: my SQL is at a basic level today, and I know this role asks for more. I learn tools quickly when there is a real problem attached, and I would welcome the chance to grow that skill on Northwind's data.

Thank you for considering my application. I would be glad to walk you through the forecasting model and dashboard in more detail.

Jordan Example`,
  interview: { questions: [
    { question: 'Tell me about a time you used data to change an operational decision.', type: 'behavioral', why_asked: 'Checks whether you turn analysis into action, the core of the role.', star: { situation: 'Seasonal swings at Bluebird Home Goods left too much stock on hand.', task: 'Predict seasonal demand so ordering matched it better.', action: 'Built an Excel model that predicted seasonal demand and used it to guide orders.', result: 'Overstock dropped by 18%.' }, source_bullet: 'Built an Excel model that predicted seasonal demand, which cut overstock by 18%.' },
    { question: 'How would you design a dashboard for on-time delivery and vendor performance?', type: 'role', why_asked: 'The job lists building and maintaining these dashboards.', star: { situation: 'Leadership needed one view of on-time delivery.', task: 'Give them a dashboard they would actually use.', action: 'Built it in Power BI. Be ready to explain the measures you chose and how often it refreshed.', result: 'Describe how leadership used it. The resume does not say, so prepare a real example.' }, source_bullet: 'Made a dashboard in Power BI for the leadership team showing on-time delivery.' },
    { question: 'Walk me through how you handle a vendor who keeps shipping late.', type: 'behavioral', why_asked: 'Tests vendor management and follow-through with purchasing.', star: { situation: 'Late shipments were hurting availability.', task: 'Get vendors back on schedule.', action: 'Worked directly with vendors to fix the late shipments. Prepare one specific vendor story.', result: 'Have a number ready, such as days saved or on-time rate, if you know it.' }, source_bullet: 'Worked with vendors to fix late shipments.' },
    { question: 'Tell me about a process you improved. How did you get people to adopt it?', type: 'behavioral', why_asked: 'Process improvement is listed as a duty; adoption shows leadership.', star: { situation: 'Monthly inventory counts at Sample Outfitters took 3 days.', task: 'Help make counts faster and more accurate.', action: 'Helped roll out barcode scanning and supported staff through the change.', result: 'Counts went from 3 days to 1.' }, source_bullet: 'Helped roll out barcode scanning, which shortened monthly counts from 3 days to 1.' },
    { question: 'This role needs advanced SQL. Where are you today, and how would you close the gap?', type: 'gap', why_asked: 'Your resume lists basic SQL; they want to see self-awareness and a plan.', star: { situation: 'No resume story covers advanced SQL.', task: 'Show honest self-assessment and a plan.', action: 'Describe the SQL you have actually written and a concrete learning plan.', result: 'Point to how quickly you picked up Power BI and Excel modeling.' }, source_bullet: '' },
    { question: 'How do you explain a data finding to leaders who are short on time?', type: 'role', why_asked: 'Monthly presentations to leadership are part of the job.', star: { situation: 'The leadership team needed on-time delivery numbers.', task: 'Make the finding clear and quick to act on.', action: 'Built a focused Power BI view. Prepare how you would summarize it in three sentences.', result: 'The resume does not show a presentation outcome; prepare one if you have it.' }, source_bullet: 'Made a dashboard in Power BI for the leadership team showing on-time delivery.' },
  ] },
};
