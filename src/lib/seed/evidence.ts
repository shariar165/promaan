/** Synthetic evidence libraries. No real person, client or certificate appears here. */
import type { DataClass, EvidenceItem, EvidenceKind } from "../schema";

type T = [kind: EvidenceKind, title: string, body: string, owner: string, expires: string | null, cls: DataClass, source: string, approved?: false];
const make = (prefix: string, org: string, approver: string, rows: T[]): EvidenceItem[] =>
  rows.map(([kind, title, body, owner, expires, cls, source, approved], i) => ({
    id: `${prefix}-${String(i + 1).padStart(2, "0")}`, org_id: org, kind, title, body, owner,
    expires_on: expires ? `${expires}T17:59:00.000Z` : null, approved: approved !== false, approved_by: approved === false ? null : approver,
    class: cls, source, updated_at: `2026-${i % 2 ? "11" : "10"}-${String(3 + (i % 24)).padStart(2, "0")}T06:00:00.000Z`,
  }));

export const MEGHNA = make("ev-m", "org-meghna", "p-farah", [
  ["fact", "Company profile", "Meghna Digital is registered as a legal entity in Bangladesh and holds a valid trade licence. The firm has 11 years of experience in software development, since 2015. It employs 64 people, and 41 of them are engineers.", "p-nusrat", null, "Public", "Company profile 2026, page 1"],
  ["certificate", "Trade licence 2026-27", "Meghna Digital holds trade licence TL-2026-4471, issued by its city corporation. The licence is valid until 30 June 2027.", "p-imran", "2027-06-30", "Public", "Scanned licence"],
  ["certificate", "Tax clearance certificate", "Meghna Digital holds a current tax clearance certificate for the 2026-27 tax year. The certificate is valid until 30 June 2027.", "p-imran", "2027-06-30", "Confidential", "Scanned certificate"],
  ["certificate", "ISO/IEC 27001 certificate", "The information security management system of Meghna Digital was certified to ISO/IEC 27001:2022. The certificate was valid until 30 November 2026.", "p-imran", "2026-11-30", "Public", "Scanned certificate"],
  ["certificate", "ISO 9001 certificate", "The quality management system of Meghna Digital is certified to ISO 9001:2015. The certificate is valid until 15 February 2027.", "p-imran", "2027-02-15", "Public", "Scanned certificate"],
  ["project", "Nodi Hospital Network records system", "Meghna Digital completed a health information project for Nodi Hospital Network between 2022 and 2024. The patient records system holds 410,000 records and opens each record in Bangla or English. The client reference is the network's head of digital services.", "p-nusrat", null, "Public", "Completion letter, May 2024"],
  ["project", "Surma Community Clinics register", "Meghna Digital completed a clinic register for Surma Health Trust in 2023, used by staff in 28 community clinics. The system keeps working offline for up to 96 hours and syncs when the connection returns. The client reference is the trust's programme director.", "p-tanvir", null, "Public", "Completion letter, August 2023"],
  ["project", "Vaccine stock data exchange", "In 2025 Meghna Digital built a vaccine stock service that exchanges data using the HL7 FHIR standard. It links 9 district stores with one national dashboard.", "p-tanvir", null, "Public", "Project summary 2025"],
  ["project", "Paper register migration for Nodi", "Meghna Digital migrated 3 years of paper registers for Nodi Hospital Network. Two people keyed each page separately and a third resolved differences. The final error rate was 0.4 per cent on a sample of 5,000 records.", "p-tanvir", null, "Public", "Migration report 2023"],
  ["cv", "CV: Rezaul Haque, project manager", "Rezaul Haque is the proposed project manager, with 14 years of experience in software projects. He led the Nodi Hospital Network records system from start to finish and holds a master's degree in computer science.", "p-nusrat", null, "Confidential", "CV, updated October 2026"],
  ["cv", "CV: Sadia Rahman, lead software architect", "Sadia Rahman is the proposed lead software architect, with 12 years of experience. She designed the offline sync used by the Surma Community Clinics register and the data exchange for vaccine stock.", "p-nusrat", null, "Confidential", "CV, updated October 2026"],
  ["cv", "CV: Mitu Akter, training lead", "Mitu Akter is the training lead and has trained health workers for 8 years. She writes training materials in Bangla and runs practice sessions in clinics.", "p-nusrat", null, "Confidential", "CV, updated September 2026"],
  ["policy", "Data security policy", "All patient data is encrypted in transit with TLS 1.3 and at rest with AES-256. Access follows each person's role. The system keeps an audit trail of every view and change to a patient record.", "p-imran", "2027-12-31", "Public", "Security policy v4, section 2"],
  ["policy", "Patient privacy policy", "Meghna Digital collects only the patient data a clinic needs and explains to patients how it is used. Data security and patient privacy are protected by yearly checks and by staff training. Any suspected data breach is reported to the client within 24 hours.", "p-imran", "2027-12-31", "Public", "Privacy policy v3, section 1"],
  ["policy", "Backup and recovery plan", "Data is backed up every night to a second site in Bangladesh. A full recovery is tested every 6 months, and the last test took 3 hours.", "p-imran", "2027-09-30", "Confidential", "Recovery plan v2, section 4"],
  ["policy", "Accessibility standard", "New screens are tested against WCAG 2.1 level AA for accessibility before release. Tests include keyboard use, screen readers and large text in Bangla.", "p-tanvir", "2027-12-31", "Public", "Design standard, section 6"],
  ["boilerplate", "Methodology and work plan", "Our methodology has four phases: discovery, build, pilot and rollout. The work plan covers nine months, with a milestone and a client review at the end of each phase. Clinic staff test every release before it reaches other facilities.", "p-nusrat", null, "Public", "Approved text, October 2026"],
  ["boilerplate", "What clinic staff need", "Our understanding of clinic needs comes from weekly visits to 28 community clinics. Clinic staff need short forms, large Bangla text and a system that survives power cuts. Shared computers make fast sign-in as important as security.", "p-nusrat", null, "Public", "Field notes, Surma project"],
  ["boilerplate", "Training approach", "We have trained 1,150 health workers since 2021, in groups of 15 people. Each health worker gets training materials in Bangla and two follow-up visits.", "p-tanvir", null, "Public", "Training record 2026"],
  ["boilerplate", "Help desk and support", "Our help desk is open from 08:00 to 20:00, six days a week. Urgent calls from clinics get a response within 30 minutes.", "p-tanvir", null, "Public", "Support handbook, page 3"],
  ["boilerplate", "Handover and sustainability", "The client's own staff learn to run the system during the last 3 months of the contract. We hand over all source code and documents, and the source code becomes the property of the client.", "p-nusrat", null, "Public", "Approved text, October 2026"],
  ["certificate", "Professional liability insurance", "Meghna Digital holds professional liability insurance, renewed each year for the length of every contract. The present policy is valid until 31 August 2027.", "p-imran", "2027-08-31", "Confidential", "Insurance letter"],
  ["fact", "Penetration test findings 2026", "An outside tester checked the clinic platform in June 2026 and found 2 medium issues. Both were fixed within 10 days.", "p-imran", "2027-06-30", "Restricted", "Test report, summary page"],
  ["fact", "Client satisfaction survey 2026 (draft)", "In a draft survey, 92 per cent of clinic staff said the register saves them time. The method has not been checked yet.", "p-tanvir", null, "Public", "Draft survey", false],
]);

export const LAKESHORE = make("ev-l", "org-lakeshore", "p-odera", [
  ["fact", "Organisation profile", "Lakeshore Youth Trust is registered as a non-governmental organisation in Kenya. It has 9 years of experience working with communities around the lake, since 2017.", "p-achieng", null, "Public", "Profile 2026, page 1"],
  ["certificate", "NGO registration certificate", "The registration certificate of Lakeshore Youth Trust is current and valid until 31 December 2027.", "p-achieng", "2027-12-31", "Public", "Scanned certificate"],
  ["fact", "Audited accounts 2024 and 2025", "Audited accounts for the last two years, 2024 and 2025, carry a clean audit opinion.", "p-achieng", null, "Confidential", "Audit reports"],
  ["policy", "Safeguarding policy", "The board approved the safeguarding policy in March 2026. Every staff member and volunteer signs it, and a named officer handles each report within 48 hours.", "p-achieng", "2028-03-31", "Public", "Safeguarding policy v3"],
  ["project", "Flood-ready farms 2024-2025", "The flood-ready farms project worked with 620 farming households in 14 villages. Raised beds and early planting cut crop loss from 45 per cent to 18 per cent in local survey data. Women and young people were 63 per cent of participants.", "p-achieng", null, "Public", "Final report 2025, page 7"],
  ["project", "Youth weather messengers", "Young people in 14 villages share flood warnings by phone and radio. In the 2025 season, warnings reached 3,100 households about 36 hours before the water rose.", "p-achieng", null, "Public", "Learning note 2025"],
  ["boilerplate", "How communities design projects", "Communities helped to design each project in open village meetings. 22 meetings in 2026 chose the priorities, and 540 people took part.", "p-achieng", null, "Public", "Meeting records 2026"],
  ["boilerplate", "Climate risk around the lake", "Floods are the main climate risk for families who farm within 2 km of the shore. Local data from 2023 to 2025 show three floods that each affected over 1,000 households.", "p-achieng", null, "Public", "Risk brief 2026"],
  ["policy", "Monitoring and evaluation plan", "The monitoring and evaluation plan sets a baseline, a midline and an endline survey. A logical framework lists outcomes, indicators and targets, and field staff report every month.", "p-achieng", "2027-12-31", "Public", "M&E handbook, section 2"],
  ["cv", "CV: Brian Otieno, field coordinator", "Brian Otieno is the field coordinator, with 10 years of experience in climate-smart farming around the lake.", "p-achieng", null, "Confidential", "CV, August 2026"],
  ["policy", "Environmental and social screening", "Every project is screened for environmental and social risks before it starts. The screening form covers water, soil, land use and child labour.", "p-achieng", "2027-12-31", "Public", "Screening form v2"],
  ["boilerplate", "How results last", "Village groups keep the tools and a savings fund after the grant ends. 11 of 14 village groups from the last project still meet every month.", "p-achieng", null, "Public", "Follow-up visit 2026"],
]);

export const CEDAR = make("ev-c", "org-cedar", "p-marcus", [
  ["fact", "Organization profile", "Cedar Bay Learning is a nonprofit with current 501(c)(3) status. It has 12 years of experience running programs for school-age children.", "p-laura", null, "Public", "Profile 2026"],
  ["certificate", "Certificate of good standing", "Cedar Bay Learning is registered to do business in the state and is in good standing until June 30, 2027.", "p-laura", "2027-06-30", "Public", "State certificate"],
  ["fact", "Audited financial statements 2025", "The most recent audited financial statements, for 2025, carry a clean opinion.", "p-laura", null, "Confidential", "Audit report 2025"],
  ["fact", "Federal award status", "Cedar Bay Learning is not suspended or debarred from federal awards. The federal record was last checked on December 1, 2026.", "p-laura", "2027-06-01", "Public", "Record check"],
  ["project", "Riverside after-school program", "The Riverside after-school program served 310 students in grades 3 to 8 across five school sites in 2025. Average daily attendance was 87 per cent. The program ran for three hours each school day.", "p-laura", null, "Public", "Annual report 2025, page 4"],
  ["project", "Reading results 2023-2025", "In the past three years, 71 per cent of students who attended regularly moved up at least one reading level. An outside evaluator checked the results.", "p-laura", null, "Public", "Evaluation 2025, page 12"],
  ["policy", "Staff hiring and training", "All staff pass a background check before they work with students. We recruit local teachers and college students and train each of them for 40 hours. To keep staff we pay for planning time, and 82 per cent stayed for a second year.", "p-laura", "2027-08-31", "Public", "Staff handbook, chapter 2"],
  ["policy", "Emergency and dismissal plan", "Each site has a written emergency and dismissal plan, practiced every month. One adult is responsible for no more than 10 students.", "p-laura", "2027-08-31", "Public", "Safety plan 2026"],
  ["policy", "Student records policy", "Student records are protected under FERPA. Only named staff can open them, and access is reviewed every quarter.", "p-laura", "2027-08-31", "Public", "Records policy v2"],
  ["boilerplate", "Program model and weekly schedule", "Our program model joins homework help, hands-on science activities and free play. The weekly schedule gives four days to small groups and one day to projects that students choose.", "p-laura", null, "Public", "Program guide, page 2"],
  ["boilerplate", "Inclusion", "The program is open to students with disabilities and to English learners. Each site has one inclusion specialist and materials in 3 languages.", "p-laura", null, "Public", "Program guide, page 9"],
  ["certificate", "General liability insurance", "Cedar Bay Learning carries general liability insurance of $2,000,000 for each occurrence, valid until July 31, 2027.", "p-laura", "2027-07-31", "Confidential", "Insurance certificate"],
]);

/** The rulebook bid cites this app itself. */
export const PRODUCT = make("ev-p", "org-promaan", "p-shariar", [
  ["fact", "Master prompt", "The app was built from one master prompt, saved as PROMAAN_PROMPT.md. The page /prompt shows the file.", "p-shariar", null, "Public", "PROMAAN_PROMPT.md"],
  ["fact", "Live demo and repository", "The live demo link and the public repository link are on the /docs page.", "p-shariar", null, "Public", "/docs"],
  ["fact", "Open routes", "Every public page opens without login, including the landing page, the app, the demo user and demo admin pages, admin, audit, data, security, architecture, docs, prompt, self-audit, presentation and pitch deck.", "p-shariar", null, "Public", "/api/self-audit"],
]);
export const ALL_EVIDENCE = [...MEGHNA, ...LAKESHORE, ...CEDAR, ...PRODUCT];
