# EcoPulse: AI-Driven Campus & Commuter Carbon Intelligence System
**MIT Academy of Engineering (MITAOE), Alandi, Pune — EVS Major Project (UN SDG 12 & 13)**

## What's Inside This ZIP Package
- `web/index.html`: Google Fonts (`Plus Jakarta Sans` & `Space Grotesk`) setup matching the Stitch Dark Telemetry UI.
- `web/api/eco-coach.js`: Vercel Serverless Function powered by `gemini-3.5-flash-lite` with structured JSON outputs for natural-language auto-logging.
- `web/src/App.jsx`: Multi-tab Stitch dark-slate dashboard (`#031427` / `#102034` / `#4edea3`) featuring:
  1. **Dashboard & AI Coach** (Live Supabase sync + conversational auto-logger + Chart.js analytics)
  2. **Climate Offsets Hub** (Maharashtra coastal mangrove, biochar, and rooftop solar simulations + downloadable MITAOE Green Impact Certificate)
  3. **MITAOE Squads** (Live division/squad carbon leaderboard ranked by lowest daily emissions)
- `web/src/carbonEngine.js` & `mobile/carbonEngine.js`: Standardized Indian CEA grid factor (`0.82 kg CO2e/kWh`), transport, diet, and solid waste calculation engine.
- `web/src/supabaseClient.js` & `mobile/supabaseClient.js`: Supabase cloud client connectors.
- `mobile/App.js`: Matching Stitch dark-slate React Native Expo mobile app with conversational AI auto-logging.
- `supabase_migration.sql`: SQL snippet to add the `squad_name` column to `activity_logs`.
