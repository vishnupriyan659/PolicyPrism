import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { chromium } from 'playwright-core';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const BASE_URL = process.env.E2E_BASE_URL || 'http://localhost:5173';
const SCREENSHOT_DIR = path.resolve(__dirname, '../submission-assets/screenshots');

function findBrowserExecutable() {
  const candidates = [
    'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',
    'C:\\Program Files (x86)\\Google\\Chrome\\Application\\chrome.exe',
    'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe',
    'C:\\Program Files\\Microsoft\\Edge\\Application\\msedge.exe'
  ];
  for (const p of candidates) {
    if (fs.existsSync(p)) return p;
  }
  throw new Error('No local Chrome or Edge executable found for Playwright E2E verification.');
}

function assertCondition(cond, msg) {
  if (!cond) {
    throw new Error(`E2E Assertion Failed: ${msg}`);
  }
}

async function waitForBackendReady(maxWaitMs = 30000) {
  const start = Date.now();
  while (Date.now() - start < maxWaitMs) {
    try {
      const resp = await fetch(`${BASE_URL}/api/health`);
      if (resp.ok) return true;
    } catch {
      // wait for server bootstrap
    }
    await new Promise((r) => setTimeout(r, 750));
  }
  throw new Error(`Backend health endpoint ${BASE_URL}/api/health did not become ready in ${maxWaitMs}ms.`);
}

async function runPlaywrightVerification() {
  await waitForBackendReady();
  const executablePath = findBrowserExecutable();
  fs.mkdirSync(SCREENSHOT_DIR, { recursive: true });

  const browser = await chromium.launch({
    executablePath,
    headless: true
  });

  const context = await browser.newContext({
    viewport: { width: 1440, height: 920 },
    deviceScaleFactor: 2
  });

  const page = await context.newPage();
  const consoleErrors = [];
  const pageErrors = [];
  const failedHttpResponses = [];

  page.on('response', (resp) => {
    if (resp.status() >= 400) {
      failedHttpResponses.push(`${resp.status()} ${resp.url()}`);
    }
  });

  page.on('console', (msg) => {
    if (msg.type() === 'error') {
      const text = msg.text();
      const locUrl = msg.location()?.url || '';
      if (!text.includes('favicon.ico') && !locUrl.includes('favicon.ico')) {
        consoleErrors.push(`${text}${locUrl ? ` [${locUrl}]` : ''}`);
      }
    }
  });

  page.on('pageerror', (err) => {
    pageErrors.push(err.message || String(err));
  });

  const results = [];
  const pendingScreenshots = [];

  const queueScreenshot = async (filename) => {
    // Capture buffer in memory; only write to submission-assets/screenshots after ALL verifications succeed
    await page.waitForTimeout(350);
    const buf = await page.screenshot({ fullPage: true });
    pendingScreenshots.push({ filename, buf });
  };

  try {
    // 1. Landing Page
    await page.goto(`${BASE_URL}/`, { waitUntil: 'networkidle' });
    const heroText = await page.textContent('h1');
    assertCondition(
      heroText && heroText.includes('Test the Policy'),
      'Landing Page hero headline missing'
    );
    await page.getByRole('button', { name: /Model Monoculture Dial/i }).click();
    assertCondition(
      (await page.textContent('body')).includes('N_eff = N / (1 + (N - 1)'),
      'Landing Page innovation switcher failed'
    );
    await queueScreenshot('01-landing-page.png');
    results.push({ page: '1. Landing Page (/)', status: 'PASS' });

    // 2. Overview Dashboard + Saved-Experiment Replay Mode + WebSocket badge
    await page.getByRole('link', { name: /Launch Dashboard/i }).first().click();
    await page.waitForURL('**/dashboard');
    await page.waitForSelector('text=Experiments Completed', { timeout: 10000 });
    await page.waitForTimeout(600);

    const chartCountDash = await page.locator('svg.recharts-surface').count();
    assertCondition(chartCountDash >= 2, 'Dashboard Recharts visualizations did not render');

    // Toggle Saved Replay Mode ON and OFF
    await page.getByRole('button', { name: /Saved Replay Mode/i }).click();
    await page.waitForSelector('text=SAVED-EXPERIMENT REPLAY MODE ACTIVE', { timeout: 5000 });
    await page.getByRole('button', { name: /Saved Replay Mode: ON/i }).click();

    await queueScreenshot('02-overview-dashboard.png');
    results.push({ page: '2. Overview Dashboard (/dashboard)', status: 'PASS' });

    // 3. Policy Lab (Natural-language compile, validation, human approval gate)
    await page.getByRole('link', { name: 'Policy Lab' }).click();
    await page.waitForURL('**/policy-lab');
    const textarea = page.locator('textarea');
    await textarea.fill(
      'Suspend trading for four intervals when the stock price falls by 9% from its opening value, cancel outstanding orders, and reopen via single-price call auction.'
    );
    await page.getByRole('button', { name: /Compile Regulation to JSON/i }).click();
    await page.waitForSelector('text=APPROVAL REQUIRED', { timeout: 8000 });
    const preJson = await page.textContent('pre');
    assertCondition(preJson.includes('0.09'), 'Policy Compiler did not parse 9% threshold');

    await page.getByRole('button', { name: /Approve Policy for Execution/i }).click();
    await page.waitForSelector('text=Human Regulatory Approval Granted', { timeout: 8000 });
    await queueScreenshot('03-policy-lab.png');
    results.push({ page: '3. Policy Lab (/policy-lab)', status: 'PASS' });

    // 4. Market Simulator (Live simulation execution, WebSocket status, replay controls, Scenario Comparison tab)
    await page.getByRole('link', { name: 'Market Simulator' }).click();
    await page.waitForURL('**/simulator');
    await page.waitForSelector('text=Start New Simulation', { timeout: 8000 });

    const bodySim = await page.textContent('body');
    assertCondition(
      bodySim.includes('Socket Live') || bodySim.includes('Polling'),
      'Socket status indicator missing'
    );

    await page.getByRole('button', { name: /Start New Simulation/i }).click();
    await page.waitForSelector('text=Fresh Execution', { timeout: 90000 });
    await page.getByRole('button', { name: /Jump to Close/i }).click();
    await page.waitForSelector('text=Cash & Share Conservation Invariant Verified', {
      timeout: 8000
    });

    await queueScreenshot('04-market-simulator.png');

    // Switch to Scenario Comparison tab
    await page.getByRole('button', { name: /Scenario Comparison \(A\/B\/C\)/i }).click();
    await page.waitForSelector('text=Primary & Secondary Regulatory Evaluation Matrix', {
      timeout: 8000
    });
    results.push({ page: '4. Market Simulator & Scenario Comparison (/simulator)', status: 'PASS' });

    // 5. AI Agent Observatory (Filters & observable decision traces)
    await page.getByRole('link', { name: 'AI Agent Observatory' }).click();
    await page.waitForURL('**/observatory');
    await page.waitForSelector('text=Activity & Execution Trace Timeline', { timeout: 8000 });
    const selects = page.locator('select');
    await selects.nth(1).selectOption('momentum');
    await page.waitForTimeout(200);
    await selects.nth(1).selectOption('ALL');
    await queueScreenshot('05-agent-observatory.png');
    results.push({ page: '5. AI Agent Observatory (/observatory)', status: 'PASS' });

    // 6. Monoculture Lab (100%-normalized sliders, roster readout, heatmap, phase diagram)
    await page.getByRole('link', { name: 'Monoculture Lab' }).click();
    await page.waitForURL('**/monoculture');
    await page.getByRole('button', { name: /70% Model A \/ 30% Model B/i }).click();
    assertCondition(
      (await page.textContent('body')).includes('Total = 100%'),
      'Monoculture proportions did not sum to 100%'
    );
    await page.waitForSelector('text=Regulatory Verdict Phase Diagram', { timeout: 8000 });
    await queueScreenshot('06-monoculture-lab.png');
    results.push({ page: '6. Monoculture Lab (/monoculture)', status: 'PASS' });

    // 7. Model Fingerprinting & Surrogates
    await page.getByRole('link', { name: 'Model Fingerprinting' }).click();
    await page.waitForURL('**/fingerprinting');
    await page.waitForSelector('text=7-Axis Behavioural Signature Radar', { timeout: 8000 });
    assertCondition(
      (await page.locator('svg.recharts-surface').count()) >= 1,
      'Fingerprinting Radar chart failed to render'
    );
    await queueScreenshot('07-model-fingerprinting.png');
    results.push({ page: '7. Model Fingerprinting & Surrogates (/fingerprinting)', status: 'PASS' });

    // 8. Regulatory Verdict Audit + Cross-Model Experiment Runner
    // (Use Local Demo Mode toggle for the 12-run UI regression check so Groq 30-RPM pacing does not stall Playwright;
    //  Check #4 and Check #11 test live AI inference, and scripts/verifyLiveDualModel.js tests full live cross-model.)
    await page.getByRole('link', { name: 'Verdict Audit' }).click();
    await page.waitForURL('**/verdict-audit');
    await page.waitForSelector('text=Visual Verdict Matrix', { timeout: 8000 });
    const liveToggleBtn = page.getByRole('button', { name: /Live Agentic AI \(TrueFoundry\)/i });
    const wasLiveOn = await liveToggleBtn.isVisible().catch(() => false);
    if (wasLiveOn) {
      await liveToggleBtn.click();
    }
    await page.getByRole('button', { name: /Run Cross-Model \(25\+5 AI\)/i }).click();
    await page.waitForSelector('text=CROSS-MODEL EXPERIMENT //', { timeout: 60000 });
    await queueScreenshot('08-verdict-audit.png');
    if (wasLiveOn) {
      const restoreBtn = page.getByRole('button', {
        name: /Local Demo Mode \(Synthetic Profiles\)/i
      });
      if (await restoreBtn.isVisible().catch(() => false)) {
        await restoreBtn.click();
      }
    }
    results.push({ page: '8. Regulatory Verdict Audit & Cross-Model (/verdict-audit)', status: 'PASS' });

    // 9. Autonomous Experimentation Agent + Tool Approval Centre + Memory Adaptation + 5-Scenario Failure Drill
    await page.getByRole('link', { name: 'Autonomous Agent' }).click();
    await page.waitForURL('**/autonomous');
    await page.waitForSelector('text=COMPULSORY HUMAN TOOL APPROVAL CENTRE', { timeout: 8000 });

    // Verify Run 1 -> Run 2 Memory Adaptation UI
    await page.getByRole('button', { name: /Verify Run 1→2 Memory/i }).click();
    await page.waitForSelector('text=PLAN VISIBLY ADAPTED: YES', { timeout: 25000 });

    // Verify 5-Scenario Failure Drill UI
    await page.getByRole('button', { name: /Run 5-Scenario Failure Drill/i }).click();
    await page.waitForSelector('text=ALL 8 TELEMETRY FIELDS VERIFIED', { timeout: 10000 });

    // Verify live Human Tool Approval (Approve path)
    await page.getByRole('button', { name: /Stage Report Publication Checkpoint/i }).click();
    await page.waitForSelector('text=Approve Publication', { timeout: 8000 });
    await page.getByRole('button', { name: /Approve Publication/i }).first().click();
    await page.waitForSelector('text=APPROVED_EXECUTED', { timeout: 8000 });

    await queueScreenshot('09-autonomous-agent.png');
    results.push({
      page: '9. Autonomous Agent, Tool Approval Centre, Scoped Memory & Failure Drill (/autonomous)',
      status: 'PASS'
    });

    // 10. Robustness Cards (<2-Min 12-Field Brief), Publication Approval Staging & Exports
    await page.getByRole('link', { name: 'Robustness Cards' }).click();
    await page.waitForURL('**/reports');
    await page.waitForSelector('text=POLICYPRISM 2-MINUTE REGULATORY ROBUSTNESS ASSESSMENT', {
      timeout: 8000
    });
    await page.getByRole('button', { name: /Request Approval to Publish/i }).click();
    await page.waitForSelector('text=Open Tool Approval Centre', { timeout: 8000 });

    const csvResp = await page.request.get(`${BASE_URL}/api/reports/latest/export?format=csv`);
    const jsonResp = await page.request.get(`${BASE_URL}/api/reports/latest/export?format=json`);
    const htmlResp = await page.request.get(`${BASE_URL}/api/reports/latest/export?format=html`);
    assertCondition(csvResp.status() === 200, 'CSV report export failed');
    assertCondition(jsonResp.status() === 200, 'JSON report export failed');
    assertCondition(htmlResp.status() === 200, 'Printable HTML/PDF report export failed');

    await queueScreenshot('10-robustness-card.png');
    results.push({ page: '10. Robustness Cards (<2-Min Brief) & Exports (/reports)', status: 'PASS' });

    // 11. TrueFoundry Monitor
    await page.getByRole('link', { name: 'TrueFoundry Monitor' }).click();
    await page.waitForURL('**/truefoundry');
    await page.getByRole('button', { name: /Test Gateway Connection/i }).click();
    await page.waitForSelector('text=Probe Result', { timeout: 35000 });
    await queueScreenshot('11-truefoundry-monitor.png');
    results.push({ page: '11. TrueFoundry Monitor (/truefoundry)', status: 'PASS' });

    // 12. Complete 11-Step Guided Hackathon Demo Verification
    await page.getByRole('button', { name: /Start Guided Demo/i }).click();
    await page.waitForSelector('text=STEP 1/11', { timeout: 5000 });
    for (let step = 2; step <= 11; step += 1) {
      await page.getByRole('button', { name: /Next Step/i }).click();
      await page.waitForSelector(`text=STEP ${step}/11`, { timeout: 5000 });
    }
    await page.getByRole('button', { name: /Close guided demo/i }).click();
    results.push({ page: '12. Complete 11-Step Guided Demo Tour', status: 'PASS' });

    // 13. Collapsible Sidebar & Mobile Responsive Viewport Verification
    await page.getByRole('button', { name: /Collapse sidebar/i }).click();
    await page.getByRole('button', { name: /Expand sidebar/i }).click();
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto(`${BASE_URL}/dashboard`, { waitUntil: 'networkidle' });
    await page.locator('h1', { hasText: 'Overview Dashboard' }).waitFor({
      state: 'visible',
      timeout: 8000
    });
    await page.getByRole('button', { name: /Toggle mobile navigation/i }).click();
    await page.getByRole('button', { name: /Close mobile drawer/i }).click();
    results.push({ page: '13. Collapsible Sidebar & Mobile Responsive Layout (390x844)', status: 'PASS' });

    assertCondition(
      pageErrors.length === 0,
      `Uncaught page errors detected: ${pageErrors.join(' | ')}`
    );
    assertCondition(
      failedHttpResponses.length === 0,
      `HTTP >=400 responses detected: ${failedHttpResponses.join(' | ')}`
    );
    assertCondition(
      consoleErrors.length === 0,
      `Browser console errors detected: ${consoleErrors.join(' | ')}`
    );

    // Write genuine screenshots only AFTER all assertions and console error checks pass!
    for (const item of pendingScreenshots) {
      fs.writeFileSync(path.join(SCREENSHOT_DIR, item.filename), item.buf);
    }

    // eslint-disable-next-line no-console
    console.log(
      JSON.stringify(
        {
          browserExecutable: executablePath,
          totalChecksPassed: results.length,
          consoleErrorsCount: consoleErrors.length,
          pageErrorsCount: pageErrors.length,
          screenshotsCaptured: pendingScreenshots.map((s) => s.filename),
          results
        },
        null,
        2
      )
    );
  } finally {
    await Promise.race([browser.close(), new Promise((r) => setTimeout(r, 2000))]);
  }
}

runPlaywrightVerification()
  .then(() => process.exit(0))
  .catch((err) => {
  // eslint-disable-next-line no-console
  console.error('[Playwright E2E Failure]:', err);
  process.exit(1);
});
