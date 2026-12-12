# Technology Stack (100% MERN)

PolicyPrism is engineered exclusively on the **MERN stack** (MongoDB, Express.js, React.js, Node.js) with zero Python, FastAPI, Flask, Django, Streamlit, or SQL dependencies.

| Layer | Technologies Used | Purpose in PolicyPrism |
| :--- | :--- | :--- |
| **Frontend UI** | React 18, Vite 5, JavaScript ES6+, React Router DOM v6 | 11-page responsive enterprise regulatory workstation & SPA routing |
| **Styling & Motion** | Tailwind CSS 3, Framer Motion, Lucide React, Custom SVG | `#080F1E` / `#00D4AA` / `#818CF8` financial terminal aesthetic, optical prism dispersion graphics & pipeline animations |
| **Data Visualization** | Recharts, Custom Interactive SVG Heatmaps & Matrices | Price/fundamental trajectories, halt window shading, 7-axis behavioural radar charts, correlation heatmaps & phase diagrams |
| **Backend API** | Node.js, Express.js, Socket.IO, CORS, Custom Sliding-Window Rate Limiter | 23 REST endpoints, real-time tick & autonomous agent streaming, and public API budget protection |
| **Validation** | Zod | Strict runtime schema validation for compiled policies, LLM trading actions, autonomous tool calls, and market configs |
| **Agentic AI** | `@langchain/core` Messages, Official `openai` Node.js SDK, TrueFoundry AI Gateway | Multi-model structured JSON tool calling, `X-TFY-METADATA` observability, SHA-256 caching & fallback orchestration |
| **Quantitative & Stats** | Custom JS Limit-Order / Call-Auction Engine, `mathjs`, `simple-statistics`, `mulberry32` PRNG | Conserved integer-paise trading, paired bootstrap 95% CIs (`B=1000`), $N_{\text{eff}}$, Pearson correlation & variance decomposition |
| **Database** | MongoDB, Mongoose ODM (13 Schemas) + Local Disk Journal Fallback | Persistent storage for policies, experiments, simulations, trades, events, decisions, fingerprints, stats, traces, reports & gateway logs |
| **Testing** | Vitest, Supertest | Automated verification of simulation invariants, statistical formulas, gateway timeouts, persistence & end-to-end API routes |
