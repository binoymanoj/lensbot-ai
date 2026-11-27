import type { KbCategory } from '../models/KnowledgeDocument.model.js';

export interface SeedKbDoc {
  title: string;
  category: KbCategory;
  sourceUrl: string;
  content: string;
}

export const VIRALLENS_SEED_DOCS: SeedKbDoc[] = [
  {
    title: 'ViralLens Company Overview, Offices & Contact Directory',
    category: 'company',
    sourceUrl: 'https://www.virallens.com',
    content: `# About ViralLens (Virallens Advertising Pvt. Ltd.)
ViralLens (Virallens Advertising Pvt. Ltd.) is an AI-native technology engineering, applied AI research, digital marketing, and creative company founded in 2014 (incorporated as a Private Limited company in July 2017).
ViralLens transforms businesses with AI-native solutions built around exhaustive research, precise problem definition, and rigorous engineering—designed to improve accuracy, remove operational inefficiencies, and solve specific gaps left behind by standard off-the-shelf systems.

## Leadership & Track Record
- Founder: Dirgha Mehta
- Directors: Vineeth Nambiar, Panjikallu Pradeepa
- Experience & Team: 10+ years in operation (since 2014), 25-member specialist team, 300+ brands served globally.

## Why Clients Trust ViralLens
- **Context-aware prescription**: Understanding the business, systems, and constraints before deciding what should be built.
- **Expertise without silos**: Technology, research, business, and creative expertise unified around the problem.
- **Accuracy engineered in**: Code, outputs, and system logic are tested, validated, and reviewed throughout development.
- **Research-led development**: Technical discovery, benchmarking, feasibility testing, and evidence review inform every build.
- **Built for change**: Modular, maintainable, extensible architectures.

## Headquarters & Global Contact Directory
- **Bengaluru Office (Primary Address / Privacy Contact):** 792, 1st Cross Rd, 12th Main Rd, Indiranagar, 1st Stage, Bengaluru, Karnataka 560038, India.
- **Registered Office Reference:** MNR Pride, No. 14, 3rd Floor, Domlur Service Road, HAL Old Airport Road, Domlur, Indiranagar, Bengaluru, Karnataka 560038, India.
- **Primary Business & Growth Email:** growth@virallens.com
- **ABA Growth Marketing Email:** info@virallens.com
- **Regional Phone Numbers:**
  - United States: +1 574 318 1442 (Education Marketing US line: +1 312 753 8995)
  - United Arab Emirates: +971 521 449 864 (Clinics & Education UAE line: +971 58 235 4591)
  - Australia: +61 429 951 760
  - India: +91 97411 70698`,
  },
  {
    title: 'ViralLens Subdomains & Digital Ecosystem Map',
    category: 'company',
    sourceUrl: 'https://www.virallens.com',
    content: `# ViralLens Subdomains & Specialized Portals
ViralLens operates dedicated web portals and subdomains tailored to specific services, verticals, resources, and recruitment:

1. **Main Corporate Website (https://www.virallens.com)**
   - \`/tech-solutions\` — Custom software, SaaS, AI agents, RAG, automation, and MVP engineering.
   - \`/research\` — Applied AI research labs (deterministic systems, LLM swarms, agentic systems, legal document filtration paper).
   - \`/digital-marketing\` — Brand strategy, paid media, SEO/GEO/AEO, CRM lifecycle growth, retail & e-commerce.
   - \`/works\` — Creative campaigns, websites, and branding portfolio.
   - \`/privacy-policy\` — Data privacy, cookies, and user rights.
2. **AI Work Showcase & GEO (https://ai.virallens.com)**
   - \`/\` & \`/portfolio\` — AI-Powered Creative Studio and synthetic AI video showcase (Levi & Korsinsky, Jewellery Brand, International School).
   - \`/geo\` — Generative Engine Optimization (GEO) platform, compliance (\`llms.txt\`), and INR monthly/annual pricing tiers.
   - \`/geo-playbook\` & \`/geo-education-institutes\` — GEO guides and signups.
3. **Education Marketing & Admissions Automation (https://education.virallens.com)**
   - \`/\` — Education marketing for schools, colleges, and universities (since 2014).
   - \`/admissions-automation\` — 24/7 AI enquiry qualification across WhatsApp, SMS, and call + single-tenant or customer-cloud CRM.
   - \`/geo\` — Education-specific Generative Engine Optimization and $500 2-week AI Visibility Audit.
   - \`/contact\` — Free admissions marketing proposal & audit request.
4. **Virallens for Clinics (https://clinics.virallens.com & https://clinics.virallens.com/ar)**
   - AI patient acquisition, <60-second AI enquiry response, and human-verified booking for dental, ABA, aesthetics, physio, wellness, and multi-site clinics (with Arabic support at \`/ar\`, representative app view at \`app.virallens.com/clinics\`).
5. **ABA Growth Marketing (https://aba.virallens.com)**
   - Ethical, education-led parent acquisition for Autism & ABA therapy centres, featuring a $5,000 30–45 day pilot program.
6. **Resources & Ebooks Hub (https://resources.virallens.com)**
   - Free research reports and ebooks, including *"What Parents Really Want in a School (2025 Edition)"* and *"How We Help ABA Therapy Centres Acquire Consistent Parent Enquiries"*.
7. **Pre-Sales Project Discovery Brief (https://start.virallens.com)**
   - Interactive 6-step project discovery brief for Website Design + Development, Performance Marketing, Social Media + Content, AI Video, SEO + GEO Visibility, Brand Strategy + Design, and Education/Admissions.
8. **Engineering & AI Careers Portal (https://dev.virallens.com & https://dev.virallens.com/careers)**
   - Open full-time engineering, AI research, and project management roles in Bangalore.`,
  },
  {
    title: 'AI & Tech Solutions — Custom Software, Agents, RAG & MVPs',
    category: 'ai_tech',
    sourceUrl: 'https://www.virallens.com/tech-solutions',
    content: `# ViralLens Tech Solutions (virallens.com/tech-solutions)
ViralLens engineers custom AI-native applications, automation pipelines, and full-stack digital products around exact business workflows.

## 01. Build What's Missing (Custom Applications)
- **Full-stack web applications**: Purpose-built software in React, Next.js, Node.js, Python, Go, or the stack best suited to the problem.
- **SaaS product development**: Subscription platforms from zero to scale, including authentication, billing, and multi-tenancy.
- **Internal tools & dashboards**: Admin panels, reporting systems, and operational tools.
- **API development & integrations**: RESTful APIs, GraphQL, webhooks, and third-party integrations.
- **Mobile applications**: Native and cross-platform apps (iOS, Android, React Native).

## 02. Make Operations Smarter (AI Solutions & Agents)
- **Custom AI development**: AI agents, copilots, human-in-the-loop systems, and custom models trained on business data.
- **LLM integration & fine-tuning**: Integrating OpenAI, Claude, or open-source LLMs (such as Llama) and fine-tuning models.
- **Predictive models & recommendations**: Forecasting, lead/patient scoring, and personalization.
- **AI document processing**: Extracting, classifying, and acting on unstructured PDFs, contracts, forms, and images.

## 03. Turn Information into Intelligence (RAG & Knowledge Systems)
- **RAG Systems & Semantic Search**: Hybrid retrieval, vector search, knowledge graphs, and decision-support systems over fragmented corporate documents and databases.
- **Analytics & Data Infrastructure**: Warehouses, data pipelines, and real-time operational dashboards.

## 04. Automation & System Integration
- **Business process automation**: Eliminating repetitive manual work across systems.
- **n8n & low-code workflows**: Visual automation workflows maintainable by non-developers.
- **System integrations & middleware**: Real-time sync across CRM, ERP, and marketing tools.
- **Desktop & browser automation**: RPA for legacy tasks without APIs.

## 05. Web Development & Rapid Validation / MVP
- **Web development**: Design-to-deployment custom sites, Webflow, WordPress, headless CMS (Strapi, Contentful), interactive calculators/configurators, and web modernization.
- **Rapid Validation & MVP**: Idea-to-MVP in weeks, technical feasibility assessments, investor-ready prototypes, and **"Vibe code to production"** (hardening rough prototypes into production-ready, scalable systems).`,
  },
  {
    title: 'Applied AI Research & Experimental Systems',
    category: 'ai_research',
    sourceUrl: 'https://www.virallens.com/research',
    content: `# ViralLens Applied Intelligence Research (virallens.com/research)
ViralLens Research Labs explores how probabilistic AI models can be structured into reliable, deterministic, coordinated, and autonomous production systems.

## Core Research Pillars
1. **Deterministic Systems**: Mathematical, algorithmic, and structural foundations governing AI system behaviour—including probabilistic modelling, simulation, optimization, boundary testing, and empirical validation.
2. **LLM Swarms**: Coordinating multiple specialized models and agents to distribute tasks, cross-check outputs, and solve complex multi-step problems beyond single-model limits.
3. **Agentic Systems**: Autonomous and semi-autonomous agents capable of reasoning, planning, tool usage, and multi-step execution under strict defined constraints.
4. **Experimental Tools**: Plug-and-play utilities designed for rapid integration into production workflows.

## Published Research Highlight
- **Paper:** *"Cost-effective fast document filtration for legal corpora"*
- **Summary:** Leverages classical ML and NLP systems to classify legal data as relevant or irrelevant to court filings rapidly without relying on dense encoders or computationally expensive architectures.`,
  },
  {
    title: 'Digital Marketing, Brand Growth & Retail / E-Commerce',
    category: 'marketing_growth',
    sourceUrl: 'https://www.virallens.com/digital-marketing',
    content: `# ViralLens Digital Marketing & Brand Growth (virallens.com/digital-marketing)
ViralLens connects audience intelligence, channel strategy, data, and AI technology to turn brand strategy into measurable performance.

## Core Marketing Capabilities
- **Brand Making**: Brand positioning strategy, go-to-market (GTM) roadmaps, audience & market intelligence, and social media marketing.
- **Growth, Media & Digital Experience**: Paid media & acquisition (Google Search, Meta, YouTube, TikTok, LinkedIn), technical SEO, GEO (Generative Engine Optimization), AEO (Answer Engine Optimization), conversion-focused websites/landing pages, and CRM/EDM/retargeting lifecycle automation.
- **Content, Creative & Influence**: Creative communication, scalable content systems, AI creative production, and influencer/creator ecosystems.
- **Measure, Automate & Optimise**: GA4/GTM attribution tracking, live dashboards, CRM/lead-flow integrations, and continuous conversion optimization.

## Specialized Verticals
- **Education** (\`education.virallens.com\`): Full-funnel student & parent acquisition + Admissions Automation.
- **Clinics & Healthcare** (\`clinics.virallens.com\` & \`aba.virallens.com\`): Patient acquisition + AI booking under 60s.
- **Retail, FMCG & E-Commerce**: Growth systems, e-commerce conversion, Quick Commerce visibility, and creator/content engines for consumer brands.`,
  },
  {
    title: 'AI-Powered Creative Studio & Showcase Portfolio',
    category: 'creative_studio',
    sourceUrl: 'https://ai.virallens.com/portfolio',
    content: `# ViralLens AI-Powered Creative Studio (ai.virallens.com)
ViralLens operates an AI-Powered Creative Studio producing videos, brand films, ads, and visual campaigns where every frame, voice, and concept can be generated with AI—without traditional physical shoots, actors, or stock footage.

## Key Advantages
- **80% Lower Video Production Costs** (highlighted across education & brand campaigns) while scaling content variations rapidly.
- **Capabilities**: Neural intelligence for customer behavior prediction, AI-amplified creative visuals and copy, synthetic brand films, localized ad creatives, and predictive analytics.

## Featured Portfolio Work (ai.virallens.com & virallens.com/works)
- **Levi & Korsinsky (Sue Wall St)**: *"Reframing Investor Justice as a Takedown"* — AI-crafted campaign video.
- **Jewellery Brand**: *"Inheritor of Earth"* — AI-crafted brand film.
- **International School**: *"Imagination At Work"* — AI-crafted school campaign film.
- **Additional Brand Works**: DriveU (TV Series Campaign, Merchandise, Website), Paradise (Website), Ryan International (Website & Print), IFIM Events (Website), AIbono (Social Media), Practo (Print), Funcity (Print), Rock Interview (Social Media).`,
  },
  {
    title: 'Generative Engine Optimization (GEO) & Pricing',
    category: 'geo_seo',
    sourceUrl: 'https://ai.virallens.com/geo',
    content: `# Generative Engine Optimization (GEO) — ai.virallens.com/geo & education.virallens.com/geo
While traditional SEO targets search engine rankings, **GEO** ensures brands and institutions appear accurately and favorably inside synthesized answers on **ChatGPT, Google Gemini, Perplexity, Claude, and Google AI Overviews**.

## Three-Pillar GEO System
1. **Visibility (Strategic Layer)**: Track 40–150 high-intent category prompts weekly across 4 AI platforms, benchmark share of voice vs. named competitors, and fix inaccurate fees, rankings, or brand facts at their source.
2. **Compliance (Technical Layer)**: Implement \`llms.txt\` protocols (mini & full Markdown), structured schema markup, Wikipedia/Wikidata entity hygiene, Google Business Profile hygiene, and LLM crawl monitoring.
3. **Monitoring & Content Engine**: Publish AI-citable comparison pages, structured FAQ hubs, and authoritative third-party aggregator citations with ongoing monthly/bi-monthly reporting.

## Published GEO Pricing & Packages
- **Brand GEO Packages (\`ai.virallens.com/geo\` — Monthly with 20% off vs standard):**
  - **Starter:** ₹60,000/month (standard ₹75,000) — Audit, optimization for top 25 prompts, monthly visibility tracking, basic competitive benchmarking.
  - **Growth (Most Popular):** ₹104,000/month (standard ₹130,000) — Audit, optimization for 50 prompts, competitive benchmarking, bi-monthly reporting, strategic content optimization.
  - **Dominance:** Custom pricing — Full monitoring & optimization for 100+ prompts, continuous tracking, quarterly growth reports, advanced competitive intelligence, priority support.
- **Education GEO Audit & Programs (\`education.virallens.com/geo\`):**
  - **AI Visibility Audit:** **$500** (delivered in 2 weeks; runs 40+ real student-intent prompts across ChatGPT, Gemini, Perplexity & Google AI Overviews vs. 3 named competitors; **100% credited** toward any 12-month GEO program signed within 30 days).
  - **12-Month Education GEO Tiers:** *Visibility* (baseline tracking & technical foundation), *Growth* (tracking + AI-citable content & citation engine), and *Dominance* (multi-program + paid-media integration).`,
  },
  {
    title: 'Education Marketing & Admissions Automation',
    category: 'education',
    sourceUrl: 'https://education.virallens.com',
    content: `# ViralLens Education Marketing & Admissions Automation (education.virallens.com)
ViralLens has been an education marketing specialist since 2014, serving K-12 schools, boarding schools, junior colleges, universities, business schools, and coaching institutes across the US, Australia, UAE, and India.

## Proven Case Studies
- **IMT Hyderabad (Business School):** 3x more reach, +30% increase in applications, -20% cost per lead.
- **Kautilya School of Public Policy:** +42% increase in applications, -25% acquisition cost, 23 states reached via live dashboards and automation.
- **Indus International School (3 locations):** 5x lead volume, +50% applications, 1,200 new students.
- **MIT Vishwashanti Gurukul (IB World School, Pune):** 4x lead volume, +60% applications, -35% cost per lead.
- **Other Trusted Education Clients:** Ryan International School, IFIM Business School, Ramaiah Institute of Management (MSRIM), Ajeenkya DY Patil University, Pearson India, Bangalore International School, Kodaikanal International School, GIIS, OWIS, NPS Bangalore, MIT Academy of Engineering.

## Admissions Automation Platform (education.virallens.com/admissions-automation)
- **Under 5-Minute First Response (24/7):** Instant outreach via WhatsApp, SMS, and voice call upon form submission—qualifying grade, program interest, intake, and timeline.
- **Seamless Counsellor Handoff:** Routes pre-qualified enquiries with full history directly to admissions counsellors.
- **CRM & Cloud Flexibility:** Integrates with **Meritto, LeadSquared, HubSpot**, or runs on a dedicated single-tenant CRM. Optional full deployment inside the institution's own **AWS, Azure, or GCP** cloud.
- **Live in 7 Days** with regulatory alignment for **GDPR (EU), FERPA (US), and DPDP (India)**.`,
  },
  {
    title: 'Virallens for Clinics — AI Patient Acquisition & Booking',
    category: 'clinics_healthcare',
    sourceUrl: 'https://clinics.virallens.com',
    content: `# Virallens for Clinics (clinics.virallens.com & clinics.virallens.com/ar)
An end-to-end AI patient acquisition and automated booking system for clinics in the US, Australia, UAE (including Arabic support at \`clinics.virallens.com/ar\`), India, and worldwide.

## How the Engine Works (Live in 7 Days)
1. **Healthcare-Compliant Paid Acquisition:** Google, Meta, and TikTok ads + dedicated single-treatment landing pages refreshed monthly.
2. **AI Receptionist & Booking Agent (<60 Seconds):** Responds to every enquiry in under 60 seconds via call, SMS, or WhatsApp, qualifies against clinic criteria, books directly into your calendar/practice software, and every booking is human-verified.
3. **Show-Rate & Follow-Up Automation:** Automated reminder sequences, no-show recovery, and old enquiry reactivation.
4. **Unified Accountability Dashboard:** Tracks spend, enquiries, bookings, show rate, and cost per booked/attended patient (performance-linked pricing options available).

## Clinic Verticals Served
- Dental & implant clinics, Therapy & ABA centres, Cosmetic & aesthetics med-spas, Physiotherapy & chiropractic/rehab, Fertility & specialist clinics, Multi-site clinic groups, and Yoga/wellness/counselling studios.

## Regional Healthcare Compliance & On-Premise Option
- **United States:** Business Associate Agreements (BAA) + HIPAA-aware processes.
- **Australia:** AHPRA advertising guideline compliance.
- **UAE:** DHA and DoH health advertising alignment.
- **India:** NMC advertising norms + DPDP Act data handling.
- **On-Premise / Self-Hosted Option:** Clinics and hospital groups with strict privacy rules can deploy the full stack inside their own infrastructure.`,
  },
  {
    title: 'ABA Growth Marketing & $5,000 Pilot Program',
    category: 'clinics_healthcare',
    sourceUrl: 'https://aba.virallens.com',
    content: `# ABA Growth Marketing for Autism & ABA Therapy Centres (aba.virallens.com)
Specialized, ethical, education-led parent acquisition system designed for ABA therapy centres—built around long parent research cycles, trust over urgency, and strict healthcare advertising compliance.

## The 6-Step ABA Growth Framework
1. **Intent Discovery:** Capture parents actively researching autism and ABA therapy via Google Search & Performance Max.
2. **Parent Behaviour Mapping:** Build high-intent lookalike audiences from search behaviour.
3. **Education-Led Funnel Design:** Guide parents through awareness, understanding, and trust.
4. **Authority Content Creation:** Ebooks, blogs, and AI-based audio/podcast resources.
5. **Conversion Optimisation:** Reassuring, anxiety-reducing landing experiences.
6. **Continuous Refinement:** Ongoing optimization based on search terms and conversion signals.

## Real ABA Case Studies
- **KiwiKids ABA (Colorado, USA):** +60% increase in qualified parent lead volume.
- **StarRise ABA (North Carolina, USA):** 100x conversion growth launching an in-home ABA therapy brand from zero digital presence.

## $5,000 Pilot Program (30–45 Days)
- **Investment:** $5,000 one-time pilot (no long-term commitment).
- **Includes:** Market & intent analysis, Google Search/Performance Max setup, education asset integration (ebook + content), conversion-focused landing experience, and 30–45 days of live market data validation.
- **Contact:** info@virallens.com | India: +91 97411 70698 | Australia: +61 429 951 760.`,
  },
  {
    title: 'Notable Clients, Testimonials & Free Ebooks / Resources',
    category: 'marketing_growth',
    sourceUrl: 'https://resources.virallens.com',
    content: `# ViralLens Clients, Testimonials & Free Resources

## Selected Client Roster (300+ Brands Served)
- **Enterprise, Tech & Consumer Brands:** Landmark Group, Harman, Thoughtworks, Mindtree, Pearson, Philips, Tata Global Beverages, Practo, DTDC, DriveU, Levi & Korsinsky (Sue Wall St), Plooto, Quantilus, Bay Dynamics, Digité, Aditi Consulting, RMZ, TiE Seattle, Amanté, AMC Cookware, Amplifon, Bambino, Sheenlac, Paradise, Echoes of Earth, Zenify.
- **Education & Healthcare:** MIT Vishwashanti Gurukul, IMT Hyderabad, IMT Nagpur, IFIM Business School, Kautilya School of Public Policy, Ramaiah Institute of Management (MSRIM), Ajeenkya DY Patil University, Indus International School, Ryan International School, Bangalore International School, Kodaikanal International School, GIIS, OWIS, NPS Bangalore, KiwiKids ABA, StarRise ABA.

## Verified Client Feedback Highlights
- **MIT Vishwashanti Gurukul (Udayan Verma, CAO):** Praised ViralLens search ads strategy and real-time dashboard monitoring for elevating lead quality, quantity, and admissions.
- **Pearson India (Manish Mahendra, Marketing):** Highlighted ViralLens delivering an urgent stop-motion video project under a tight deadline with speed and process discipline.
- **IMT Hyderabad (Oindrilla Sarkar, Marketing Head) & IFIM Business School (Himanshu Dandotiya):** Highlighted improved lead quality, thorough analytics, and exceeded application targets.

## Free Ebooks & Research Guides (resources.virallens.com)
- *What Parents Really Want in a School (2025 Edition)* — Insights from 1,000+ parents and 300+ school campaigns (5,000+ education professionals reached).
- *How AI-Driven Search Is Rewriting Education Marketing (GEO Ebook)*
- *The GEO Playbook*
- *How We Help ABA Therapy Centres Acquire Consistent Parent Enquiries*`,
  },
  {
    title: 'Careers, Privacy Policy, Pre-Sales Onboarding & FAQ',
    category: 'faq_support',
    sourceUrl: 'https://dev.virallens.com/careers',
    content: `# ViralLens Careers, Privacy Policy & Onboarding FAQ

## Open Engineering & Product Roles (dev.virallens.com/careers — Bangalore, Full-Time)
- **Senior AI Engineer (5+ yrs):** Python, TensorFlow/PyTorch, scalable RAG pipelines, hybrid retrieval, re-ranking, vector databases (Milvus, pgvector, FAISS, Weaviate), knowledge graphs (Neo4j/RDF), LLM evaluation & tuning.
- **AI Engineer (3+ yrs):** Production RAG systems, embeddings optimization, hybrid search, metadata filtering, LLM comparisons.
- **Full Stack Developer – Go Lang:** Expert Golang, TypeScript, React.js, Node.js, RAG databases, WebSockets, AWS/GCP, Jest/Playwright/Vitest.
- **Full Stack Developer – Hybrid (Go / MERN):** TypeScript, React 19+, Next.js 15+, Node.js, Golang, RAG stores, SaaS architecture.
- **Full Stack Engineer (2–5 yrs):** TypeScript, React, Next.js, Node.js, PostgreSQL/Supabase, RAG databases, Voice AI (Twilio), browser automation.
- **Project Manager (4+ yrs):** High-velocity delivery across web, mobile, AI, and growth projects (Jira/Linear, CI/CD, QA/UAT).

## Starting a Project (start.virallens.com & Support Escalation)
- Prospective clients can complete the 6-step **Project Discovery Brief** at \`https://start.virallens.com/\`, email \`growth@virallens.com\`, call regional lines (US \`+1 574 318 1442\`, UAE \`+971 521 449 864\`, AU \`+61 429 951 760\`, IN \`+91 97411 70698\`), or click **"Talk to a Human"** in LensBot to open a support ticket.
- Standard proposal/consultation turnaround is **within 24 hours** (custom education proposals delivered within 3 working days).

## Privacy Policy Summary (virallens.com/privacy-policy — Effective Nov 21, 2024)
- **No Data Selling:** ViralLens does not sell, rent, or trade personal information.
- **User Rights:** Access, correction, deletion, marketing opt-out, and data portability requests can be sent to \`growth@virallens.com\`.
- **Contact Address:** 792, 1st Cross Rd, 12th Main Rd, Indiranagar, 1st Stage, Bengaluru, Karnataka 560038.`,
  },
];
