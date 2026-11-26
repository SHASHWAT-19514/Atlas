# Atlas Resolve

**Multi-Supplier Travel Inventory Optimization Platform** — Entity resolution, package & room equivalence mapping, content enrichment, 30-day pricing intelligence, and conversion-aware ranking for Sightseeing and Hotel feeds.

---

### Quick Navigation

[What Does It Do?](#-what-does-atlas-resolve-do) · [Pipeline Architecture](#-pipeline-architecture) · [Installation & Setup](#-installation--setup) · [How to Use (Interactive Guide)](#-how-to-use-interactive-guide) · [Problem-to-Solution Map](#-problem-to-solution-map) · [Project Structure & Scripts](#-project-structure--scripts) · [Branches](#-git-branches)

---

## 🎯 What Does Atlas Resolve Do?

Travel booking platforms ingest inventory from multiple third-party suppliers (wholesalers, OTAs, DMCs, direct feeds). The same physical hotel or sightseeing attraction often arrives multiple times with:
- Different titles (`Taj Mahal Guided Tour` vs. `Agra Taj Mahal Tour` vs. `Taj Mahal Premium Experience`)
- Different room labels (`Deluxe Double Room` vs. `Double Deluxe` vs. `Premium King Room`)
- Hidden package differences (entry-only vs. lunch included vs. hotel transfer)
- Incomplete descriptions or missing photos, plus varying prices, availability, cancellation policies, and supplier reliability SLAs.

**Atlas Resolve** solves both sides of the problem—**Entity Resolution** and **Decision Optimization**:
1. **Identifies true duplicates** across suppliers without collapsing meaningful differences (meals, transfers, access types, duration, room tier, bedding, view, breakfast).
2. **Enriches canonical product quality** by merging descriptions, facilities, inclusions, and verified photo galleries across feeds.
3. **Compares bookable options side by side** on price, stock availability, cancellation policy, payment terms, and historical supplier reliability.
4. **Ranks results dynamically** to surface the highest-converting, most competitive option at the top.

---

## 🔀 Pipeline Architecture

```mermaid
flowchart LR
    A["Raw Supplier Feeds<br/>(Sightseeing & Hotels)"] --> B["Normalization Engine<br/>(Text, Geo, Room Signatures)"]
    B --> C["Entity Resolution<br/>(Anchor + Token + Attribute Matching)"]
    C --> D{"Same Product?"}
    D -- "Exact Match" --> E["Merge Into Same Offer Group"]
    D -- "Variant Match" --> F["Group Under Canonical Parent<br/>Preserve Package / Room Tier"]
    E --> G["Content & Media Enrichment"]
    F --> G
    G --> H["Multi-Objective Ranking &<br/>Conversion Optimizer"]
    H --> I["Optimized Booking UI +<br/>30-Day Trends + Advisor Chat"]
```

---

## 🚀 Installation & Setup

Follow the interactive checklist below to run Atlas Resolve locally.

### Prerequisites
- **Node.js** `v20+` (recommended `v20` or `v22`)
- **npm** (bundled with Node.js)
- Optional: A **Gemini API Key** from Google AI Studio if you want live responses in **Optimization Chat** (all core entity resolution, matching, filtering, pricing trends, and ranking work offline without an API key).

### Step-by-Step Installation Checklist

- [ ] **Step 1 — Get the repository**

<details>
<summary><strong>Option A: Restore from the downloaded Git bundle (keeps all branches & commits)</strong></summary>

If you downloaded `atlas-resolve.bundle` from the app's **Export Git (.bundle)** button:

```bash
git clone atlas-resolve.bundle atlas-resolve
cd atlas-resolve
git branch -a
```

To check out local branches for each feature stage:
```bash
git checkout main
git checkout feat/pricing-trends
git checkout feat/gemini-chatbot
git checkout feat/supplier-filter
```

</details>

<details>
<summary><strong>Option B: Use an extracted ZIP / existing folder</strong></summary>

```bash
cd atlas-resolve
```

</details>

- [ ] **Step 2 — Install dependencies**

```bash
npm install
```

- [ ] **Step 3 — Configure environment variables**

Create a `.env` file in the project root based on `.env.example`:

```bash
cp .env.example .env
```

Edit `.env`:
```env
# Optional: Enables live multi-turn AI advice in the "Optimization Chat" tab
GEMINI_API_KEY="your_gemini_api_key_here"

# Optional: Public URL of your deployment (defaults to http://localhost:3000)
APP_URL="http://localhost:3000"
```

- [ ] **Step 4 — Start the application**

<details open>
<summary><strong>Development Mode (Express + Vite on Port 3000)</strong></summary>

```bash
npm run dev
```

Open **[http://localhost:3000](http://localhost:3000)** in your browser.

</details>

<details>
<summary><strong>Production Build & Server</strong></summary>

```bash
npm run build
NODE_ENV=production npm start
```

</details>

- [ ] **Step 5 — Run automated verification (16 unit tests + TypeScript check)**

```bash
npm run lint
npx tsx --test src/engine/engine.test.ts
```

---

## 🧭 How to Use (Interactive Guide)

Click any section below to step through the workspace views and workflows.

<details open>
<summary><strong>1. Inventory Optimizer (Main Workspace)</strong></summary>

Use **Inventory Optimizer** to explore deduplicated products, compare supplier offers, and tune ranking priorities:

1. **KPI Summary Strip**: Track **Raw Supplier Listings**, **Canonical Products**, **Duplicates & Rooms Resolved**, and **Content & Conversion Uplift** in real time.
2. **Search & Filters**:
   - Search by landmark, city, synonym, or room tier (e.g., `Taj Mahal`, `London`, `Deluxe Double`, `Skip-the-Line`).
   - Open **Suppliers (4/4)** to toggle individual supplier providers on/off and watch KPIs and clusters recalculate immediately.
   - Switch between **All**, **Sightseeing**, and **Hotels**.
3. **Ranking Objective Presets & Sliders**:
   - Switch presets (**Balanced Value**, **Max Reliability**, **Price First**, **Flexible & Rich**) or click **Tune Weights** to adjust exact weights for Price, Reliability, Cancellation Flexibility, Availability, and Content Quality.
4. **Cluster Inspector (Right Panel)**:
   - Click any product in **Smart Search Ranking** to inspect its **Recommended Booking Option** and **Conversion Readiness** score.
   - Compare distinct **Packages** (Sightseeing) or **Room Tiers** (Hotels) in the **Comparison Matrix**, and sort offers by *Recommended Score*, *Lowest Price*, *Highest Availability*, *Highest Reliability*, or *Most Flexible Policy*.
   - Switch to **Content & Media** to inspect consolidated descriptions, amenities, gallery images, and completeness gain.
   - Switch to **Raw Supplier Feeds** to audit the unmerged incoming supplier payloads.
   - Click **Select Offer** on any row to simulate selecting the winning bookable option.

</details>

<details>
<summary><strong>2. 30-Day Pricing Trends (Inside Cluster Inspector)</strong></summary>

Scroll to the **Pricing Trends** card at the bottom of **Cluster Inspector**:
- Compare 30-day **Low / Avg / High** metrics across all active supplier feeds for the selected product.
- Toggle supplier series pills (`MRDN`, `GTIX`, `HRZN`, `VOYA`) to isolate specific suppliers on the SVG chart.
- Drag the **Inspect Day** slider across the 30-day window to read exact historical daily prices per supplier.

</details>

<details>
<summary><strong>3. Entity Matcher (Pairwise Resolution Inspector)</strong></summary>

Open **Entity Matcher** from the left navigation bar to verify *why* two listings merge or stay separate:
1. Choose one of the quick presets (e.g., *Taj Mahal Duplicates*, *Taj Mahal Package Difference*, *London Equivalent Room*, *London Distinct Tier*) or pick any two listings from the dropdowns.
2. Inspect the verdict (**Exact Match**, **Same Product · Variant Difference**, or **Different Product**), confidence percentage, geographic distance, and 4 similarity meters (*Entity Anchor*, *Title Token Jaccard*, *Character Bigram Dice*, *Attribute Overlap*).
3. Switch to **Custom Room Sandbox** to type arbitrary hotel names and room labels (such as `Deluxe Double Room` vs. `Double Deluxe`) and test normalization live.

</details>

<details>
<summary><strong>4. Supplier Matrix (Reliability & Win-Rate Analytics)</strong></summary>

Open **Supplier Matrix** to audit partner performance under your active optimization weights:
- Compare **Confirmation Rate**, **Supplier Cancel Risk**, **Avg API Latency (ms)**, **Active Listings**, **Avg Price**, **Avg Optimization Score**, and **Recommended Wins**.

</details>

<details>
<summary><strong>5. Ingest Listing (Live Feed Resolution)</strong></summary>

Click **+ Ingest Listing** in the top header to simulate receiving a brand-new supplier feed:
1. Use a quick-fill preset (**London Equivalent Room** or **Taj Mahal New Variant**) or enter custom hotel/sightseeing fields, inclusions, access type, cancellation policy, and price.
2. Click **Resolve & Add to Catalog** — Atlas Resolve runs entity resolution immediately, merges or groups the listing into the matching canonical cluster, and highlights it in the optimizer.

</details>

<details>
<summary><strong>6. Optimization Chat (Gemini Advisor)</strong></summary>

Open **Optimization Chat** to ask multi-turn questions grounded in your live catalog state:
- Choose an advisor persona (**Inventory Analyst**, **Pricing Strategist**, or **Supplier Auditor**) and response speed (**Standard** or **Fast**).
- Ask about price spreads, package deduplication decisions, or supplier reliability trade-offs. *(Requires `GEMINI_API_KEY` in `.env`.)*

</details>

---

## 🧩 Problem-to-Solution Map

<details>
<summary><strong>Expand to see how every Sightseeing & Hotel problem is solved in code</strong></summary>

| Domain | Problem / Subproblem | How Atlas Resolve Solves It | Module |
| :--- | :--- | :--- | :--- |
| **Sightseeing** | Duplicate attractions with varied names | City-anchored + alias-normalized token/bigram entity matching | `src/engine/entityResolution.ts` |
| **Sightseeing** | Preserving package differences (meals, transfers, access, duration) | Builds distinct package signatures (`inclusions`, `accessType`, `groupType`, `durationHours`) so variants stay separate | `src/engine/entityResolution.ts` |
| **Hotels** | Consolidating duplicate physical hotels | Geo-coordinate proximity + normalized brand anchor clustering | `src/engine/entityResolution.ts` |
| **Hotels** | Equivalent room mapping (`Deluxe Double` vs. `Double Deluxe`) | Order-independent room signature parser separating bed, tier, view, and breakfast | `src/engine/entityResolution.ts` |
| **Quality** | Incomplete descriptions, facilities, and images | Multi-feed content & media consolidation with completeness uplift scoring | `src/engine/entityResolution.ts`, `src/components/ClusterInspector.tsx` |
| **Pricing & Terms** | Comparing price, stock, cancellation, payment, & supplier SLA | Normalized multi-attribute offer tables + 30-day deterministic price history | `src/engine/optimizer.ts`, `src/components/PricingTrendsSection.tsx` |
| **Ranking & Conversion** | Surfacing the best bookable option first | Weighted multi-objective scoring + conversion readiness & uplift metrics | `src/engine/optimizer.ts`, `src/components/OptimizationControls.tsx` |

</details>

---

## 📁 Project Structure & Scripts

```text
atlas-resolve/
├── server.ts                        # Express server + Vite dev middleware + /api/chat & /api/export-git-bundle
├── server/
│   └── geminiChat.ts                # Multi-turn Gemini SDK integration & persona instructions
├── src/
│   ├── App.tsx                      # Main workspace shell, KPIs, search/filters, navigation
│   ├── components/
│   │   ├── ClusterInspector.tsx     # Package/room comparison matrix, Content & Media, Raw Feeds
│   │   ├── PricingTrendsSection.tsx # Interactive 30-day SVG price chart & day scrubber
│   │   ├── OptimizationControls.tsx # Ranking objective presets & custom weight sliders
│   │   ├── SupplierFilterDropdown.tsx # Multi-select supplier visibility filter
│   │   ├── PairwiseMatcherView.tsx  # Pairwise entity similarity inspector & room sandbox
│   │   ├── SupplierMatrixView.tsx   # Supplier SLA & recommendation win-rate table
│   │   ├── IngestListingModal.tsx   # Live supplier listing ingestion modal
│   │   ├── GeminiChatPanel.tsx      # Multi-turn Optimization Advisor chat UI
│   │   └── ImageWithFallback.tsx    # Resilient media renderer with curated fallbacks
│   └── engine/
│       ├── types.ts                 # Core domain types
│       ├── seedData.ts              # Realistic multi-supplier Sightseeing & Hotel catalog
│       ├── entityResolution.ts      # Normalization, clustering, room/package signatures, media uplift
│       ├── optimizer.ts             # Multi-objective scoring, ranking drivers, supplier filtering
│       ├── pricingTrends.ts         # 30-day price history generator & stats builder
│       ├── chatContext.ts           # Catalog snapshot builder for Gemini advisor context
│       └── engine.test.ts           # 16 unit tests (node:test)
├── .env.example                     # Environment variable template
└── package.json                     # Dependencies & npm scripts
```

| Command | Purpose |
| :--- | :--- |
| `npm run dev` | Start Express + Vite development server on port `3000` |
| `npm run build` | Build production frontend bundle to `dist/` |
| `npm start` | Start production Node server (`server.ts`) |
| `npm run lint` | Run TypeScript typechecking (`tsc --noEmit`) |
| `npx tsx --test src/engine/engine.test.ts` | Run all 16 engine unit tests |

---

## 🌿 Git Branches

- `main` — Core Atlas Resolve multi-supplier optimization platform
- `feat/pricing-trends` — Adds the 30-day Pricing Trends chart in `ClusterInspector`
- `feat/gemini-chatbot` — Adds multi-turn Gemini advisor chat with role system instructions
- `feat/supplier-filter` *(HEAD)* — Adds the multi-select supplier provider filter, full problem-spec enhancements, and bug fixes
