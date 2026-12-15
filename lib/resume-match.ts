/**
 * A small, auditable vocabulary. Missing text is not evidence of a missing
 * qualification. Include the text on both sides so students can check it.
 */
const vocabulary = [
  "Python", "Java", "JavaScript|Java Script", "TypeScript|Type Script", "C++", "C#", ".NET|dotnet", "SQL",
  "PostgreSQL|Postgres", "MySQL", "NoSQL", "React|React.js|ReactJS", "Angular", "Vue|Vue.js",
  "Node.js|NodeJS|Node JS", "Next.js|NextJS", "HTML|HTML5", "CSS|CSS3", "Swift", "Kotlin", "Rust",
  "Golang", "APIs|API|RESTful", "GraphQL", "Django", "Flask", "Spring Boot", "Git", "GitHub", "Linux",
  "Docker", "Kubernetes|K8s", "AWS|Amazon Web Services", "Azure", "Google Cloud|GCP", "CI/CD",
  "Machine learning|ML", "Deep learning", "Artificial intelligence|AI", "LLMs|LLM|large language models",
  "PyTorch", "TensorFlow", "pandas", "NumPy", "Spark", "Tableau", "Power BI|PowerBI", "Data analysis|data analytics",
  "Data visualization|data visualisation", "Statistics|statistical analysis", "A/B testing|A/B tests", "ETL",
  "Excel|Microsoft Excel", "PowerPoint", "Google Sheets", "Jira", "Agile", "Scrum", "Product management",
  "Project management", "User research|UX research", "Wireframes|wireframing", "Prototyping|prototypes",
  "UX|User experience", "UI|User interface", "Figma", "Illustrator", "Photoshop", "InDesign", "Graphic design",
  "Financial modeling|financial modelling", "Financial analysis", "Accounting", "Forecasting", "Budgeting",
  "Valuation", "Bloomberg", "GAAP", "Salesforce", "CRM", "Sales", "Customer service", "Customer success",
  "Marketing", "Copywriting", "SEO|Search engine optimization", "Social media", "Google Analytics|GA4", "HubSpot",
  "Market research", "Supply chain", "Operations research", "Logistics", "Procurement", "Inventory management",
  "SolidWorks", "AutoCAD", "CAD", "MATLAB", "Simulink", "PLC", "PCB", "Circuit design", "3D printing",
  "Robotics", "Embedded systems", "LabVIEW", "Lean manufacturing", "Six Sigma", "Quality assurance|QA",
  "Technical writing", "Public speaking", "Leadership", "Mentoring", "Tutoring", "Event planning", "Fundraising",
  "Grant writing", "Community outreach", "Research methods", "Qualitative research", "Quantitative research",
  "Policy analysis", "Survey design", "Spanish", "French", "Mandarin", "Photography", "Video editing",
];

const clean = (s: string) => s.normalize("NFKC").replace(/[‐‑–—]/g, "-").replace(/\s+/g, " ").trim();
const lowercase = (s: string) => clean(s).toLowerCase();
const word = /[\p{L}\p{N}_+#]/u;
function contains(line: string, value: string) {
  if (!value) return false;
  for (let i = line.indexOf(value); i >= 0; i = line.indexOf(value, i + 1)) {
    if (value === "qa" && (line[i - 1] === "-" || line[i + value.length] === "-")) continue;
    if (!word.test(line[i - 1] ?? "") && !word.test(line[i + value.length] ?? "")) return true;
  }
  return false;
}

// Remove contact details before extracting either skills or evidence. A
// GitHub URL or an email alias can otherwise look like project experience.
const contact = /(?:https?:\/\/|www\.|(?:github|linkedin)\.com\/)\S+|[^\s@]+@[^\s@]+/gi;

function lines(text: string) {
  return text.slice(0, 30000).replace(contact, " ").split(/(?:[\n•]+|(?<=[.!?])\s+(?=[A-Z]))/)
    .map(part => clean(part).replace(/^[-*]\s+/, "")).filter(Boolean)
    .map(original => ({ original, normal: lowercase(original) }));
}

const outcome = /(?:\d+\s*%|\$\s*\d|\d+\+?\s+(?:users|hours|students|customers|members|teams|people|clients|days|minutes|projects|orders|attendees|records|reports)\b)/i;
const action = /^(built|created|designed|improved|implemented|taught|led|managed|wrote|trained|analyzed|analysed|developed|launched|grew|organized|increased|reduced|delivered|coordinated|tested|presented|supported|automated|collaborated|conducted|planned|optimized|maintained)\b/i;
export function bulletTip(text: string) {
  if (!text.trim()) return "Start with something you did for a project, class, club or job.";
  if (!action.test(text)) return "Lead with your contribution. Try an action verb such as Built, Analyzed or Organized.";
  if (!outcome.test(text)) return "Show who benefited or what changed. Add real scope or results if you have them.";
  return "This line includes an action and a measure. Make sure the number is accurate and your role is clear.";
}

export function compareResume(posting: string, resume: string, custom = "") {
  const job = lines(posting);
  const cv = lines(resume);
  const extra = custom.slice(0, 400).split(",").map(clean).filter(term => term && term.length <= 50).slice(0, 12);
  const terms = vocabulary.map(entry => entry.split("|"));
  const known = new Set(terms.flat().map(lowercase));
  for (const name of extra) {
    if (!known.has(lowercase(name))) terms.push([name]);
    known.add(lowercase(name));
  }
  const points = new Map<string, string[]>();
  const skills = terms.flatMap(aliases => {
    const keywords = aliases.map(lowercase);
    const has = (line: {normal: string}) => keywords.some(term => contains(line.normal, term));
    const requested = job.find(has);
    if (!requested) return [];
    const proof = cv.filter(has);
    for (const line of proof) {
      const labels = points.get(line.original) ?? [];
      if (!labels.includes(aliases[0])) labels.push(aliases[0]);
      points.set(line.original, labels);
    }
    const strongest = proof.find(line => action.test(line.original) && outcome.test(line.original)) ??
      proof.find(line => action.test(line.original)) ?? proof[0];
    return [{ name: aliases[0], posting: requested.original, evidence: strongest?.original ?? "" }];
  });
  const highlights = [...points].filter(([text]) => text.length >= 20 && text.length <= 480 &&
      !/@|https?:\/\/|^(?:technical )?skills\b/i.test(text))
    .map(([text, labels]) => ({ text, labels, score: Math.min(labels.length, 4) + (action.test(text) ? 4 : 0) + (outcome.test(text) ? 3 : 0) }))
    .sort((a, b) => b.score - a.score).slice(0, 3);
  return { matched: skills.filter(skill => skill.evidence), missing: skills.filter(skill => !skill.evidence), highlights };
}

export function prepQuestions(matches: ReturnType<typeof compareResume>) {
  const skill = matches.matched[0]?.name;
  const learn = matches.missing[0]?.name;
  return [
    skill ? "Tell me about a time you used " + skill + ". What did you do yourself, and how did you know it worked?"
      : "Which project best prepared you for this role? What changed because of your work?",
    learn ? "How would you get up to speed on " + learn + "? Describe a related skill you learned recently."
      : "What trade-off did you make on that project, and what would you do differently?",
    "What would you want to learn from this team in your first month?",
  ];
}
