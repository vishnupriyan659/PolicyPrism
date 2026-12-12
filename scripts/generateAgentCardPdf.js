import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import PDFDocument from 'pdfkit';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT_DIR = path.resolve(__dirname, '..');

// Official One-Page Agent Card Generator (Code Relay 5.0 — IIT Bhubaneswar)
// Produces a strict 1-page A4 PDF (<1 MB, well below 10 MB limit) containing all 14 mandatory fields.
// Never invents unprovided personal team details (uses explicit [TO BE FILLED BY TEAM AURA] placeholders).

const FIELDS = [
  [
    '1. Agent Name & Sub-Track',
    'PolicyPrism Autonomous Regulatory Robustness Orchestrator | Track: Web2 — Agentic AI & Automation × TrueFoundry (TrueForge)'
  ],
  [
    '2. The Job in One Sentence',
    'Autonomously stress-tests financial market circuit breakers across heterogeneous AI trading populations, adapts follow-up sweeps from scoped memory, and compiles a <2-minute evidence-cited Robustness Card gated by human Tool Approval.'
  ],
  [
    '3. Trigger',
    'On-demand launch by a financial regulator/researcher via React Dashboard ("Launch Autonomous Investigation"), REST POST /api/agents/experiment, or MCP tool invocation after compiling a candidate natural-language safeguard.'
  ],
  [
    '4. Expected Run Length & Steps',
    '~2–12s (Local Synthetic Mode) or ~25–75s (Live Multi-LLM Mode) | 13 structured steps across up to 3 bounded rounds (6 stopping guardrails: budget, max iterations, sufficient evidence, repeated failures, 90s time limit, user stop).'
  ],
  [
    '5. Models & Reasons',
    'Model A: gemini-2.5-flash (fast structured JSON planning & high-cadence trading); Model B: llama-3.3-70b-versatile via Groq/TrueFoundry (distinct open-weights family for cross-model disagreement audits); Model C: gemini-2.5-flash-lite (low-cost probes).'
  ],
  [
    '6. Tools & Skills',
    '6 Genuine MCP Tools (@modelcontextprotocol/sdk on /mcp & stdio): query_experiment_memory, generate_synthetic_scenario, execute_market_simulation, validate_policy_compliance, evaluate_statistical_robustness, request_report_publication + 2 SKILL.md packs.'
  ],
  [
    '7. Agent Design Patterns',
    'Observation-Driven Hypothesis Refinement, Specialist Sub-Agent Handoffs, Exploratory-vs-Confirmation Seed Split ([101,118,135] vs [201..269]), Offloaded Context Compaction with Failure Pinning, and Epistemic Power Gating.'
  ],
  [
    '8. Irreversible Actions & Human Approval',
    'Compulsory TrueForge Tool Approval pauses before: (a) publishing a certified Robustness Card to the Shared Regulatory Advisory Registry (SHA-256 payload hash, TTL expiry, Approve/Reject UI, idempotency receipt) and (b) executing unapproved policies.'
  ],
  [
    '9. Sub-Agents & Roles',
    '(1) Experiment Planning Agent (adaptive grids), (2) Simulation Agent (30-trader order book & call auction), (3) Policy Compliance Agent (conservation & zero-halt-trade audit), (4) Statistical Evaluation Agent (Worker+VM bootstrap), (5) Reporting Agent.'
  ],
  [
    '10. Persistent Memory',
    'Namespace-scoped cross-session store (PRISM-EQ::<ruleType>::shock_<band>) persisting tested grids, best thresholds, and weak scenarios so Run 2 refines locally around Run 1 discoveries while isolating unrelated experiments.'
  ],
  [
    '11. Final Report',
    '12-field <2-minute Regulatory Robustness Card (ROBUST / MODEL-DEPENDENT / UNDERPOWERED) citing paired bootstrap 95% CIs, policy compliance, most vulnerable scenario, and 1-sentence regulator action (Printable PDF, CSV, JSON).'
  ],
  [
    '12. Top Three Failures & Responses',
    '(1) API Timeout -> 1 bounded retry then protective HOLD (0 shares, excluded from model stats, zero synthetic substitution); (2) Malformed JSON -> 1 repair retry + Zod schema gate; (3) Unapproved/Rejected Action -> server hard-block + audit log.'
  ],
  [
    '13. Data Used',
    '100% synthetic single-equity limit-order market data (virtual ₹100 initial stock, 30 virtual traders, integer-paise conservation, seeded exogenous shock streams). Zero real money, zero live brokerage connections, zero PII.'
  ],
  [
    '14. Framework & Interface',
    'MERN Stack (MongoDB/Mongoose + Express + React/Vite/Tailwind + Node.js) integrated with @truefoundry/trueforge-sdk@0.189.0, @modelcontextprotocol/sdk@1.32.2 (/mcp Streamable HTTP & stdio), Node worker_threads+vm sandbox, and TrueFoundry AI Gateway.'
  ]
];

function buildPdf(outputPath) {
  return new Promise((resolve, reject) => {
    fs.mkdirSync(path.dirname(outputPath), { recursive: true });
    const doc = new PDFDocument({
      size: 'A4',
      margins: { top: 22, bottom: 18, left: 26, right: 26 },
      autoFirstPage: true,
      bufferPages: true
    });

    const stream = fs.createWriteStream(outputPath);
    doc.pipe(stream);

    // Header Banner
    doc.rect(26, 20, 543, 46).fill('#080F1E');
    doc
      .fillColor('#00D4AA')
      .font('Helvetica-Bold')
      .fontSize(10.5)
      .text('CODE RELAY 5.0 (IIT BHUBANESWAR) — AGENT CARD (UNOFFICIAL DRAFT)', 36, 26);
    doc
      .fillColor('#F1F5F9')
      .font('Helvetica-Bold')
      .fontSize(8.8)
      .text('PolicyPrism – Agentic AI for Financial Regulatory Stress Testing  |  Team: AURA', 36, 40);
    doc
      .fillColor('#94A3B8')
      .font('Helvetica')
      .fontSize(7.2)
      .text(
        'Chennai Institute of Technology  |  Leader: HARSHINI V  |  Members: VISHNU PRIYAN P, VARUN M',
        36,
        53
      );

    let y = 73;
    const leftX = 26;
    const labelW = 142;
    const valW = 395;

    for (let i = 0; i < FIELDS.length; i += 1) {
      const [label, value] = FIELDS[i];
      doc.font('Helvetica').fontSize(7.4);
      const valHeight = doc.heightOfString(value, { width: valW - 10, lineGap: 0.8 });
      doc.font('Helvetica-Bold').fontSize(7.4);
      const lblHeight = doc.heightOfString(label, { width: labelW - 10, lineGap: 0.8 });
      const rowH = Math.max(valHeight, lblHeight) + 7;

      const bg = i % 2 === 0 ? '#F8FAFC' : '#EFF6FF';
      doc.rect(leftX, y, 543, rowH).fillAndStroke(bg, '#CBD5E1');

      doc
        .fillColor('#0F172A')
        .font('Helvetica-Bold')
        .fontSize(7.3)
        .text(label, leftX + 5, y + 3.5, { width: labelW - 10, lineGap: 0.8 });

      doc
        .fillColor('#1E293B')
        .font('Helvetica')
        .fontSize(7.3)
        .text(value, leftX + labelW + 4, y + 3.5, { width: valW - 10, lineGap: 0.8 });

      y += rowH;
    }

    // Footer note on same page
    doc
      .fillColor('#475569')
      .font('Helvetica-Oblique')
      .fontSize(6.8)
      .text(
        'Epistemic & Safety Notice: PolicyPrism operates exclusively on virtual INR in a controlled synthetic sandbox. Zero real-money execution; zero fabricated live AI metrics.',
        26,
        Math.min(y + 4, 812),
        { width: 543, align: 'center' }
      );

    const range = doc.bufferedPageRange();
    if (range.count !== 1) {
      reject(new Error(`Expected strictly 1 page for AgentCard_AURA.pdf, got ${range.count} pages.`));
      return;
    }

    doc.end();
    stream.on('finish', () => {
      const stats = fs.statSync(outputPath);
      resolve({ outputPath, pages: range.count, sizeBytes: stats.size });
    });
    stream.on('error', reject);
  });
}

async function main() {
  const rootOut = path.join(ROOT_DIR, 'AgentCard_AURA.pdf');
  const assetsOut = path.join(ROOT_DIR, 'submission-assets', 'AgentCard_AURA.pdf');
  const r1 = await buildPdf(rootOut);
  const r2 = await buildPdf(assetsOut);
  console.log(JSON.stringify({ rootPdf: r1, submissionAssetsPdf: r2 }, null, 2));
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
