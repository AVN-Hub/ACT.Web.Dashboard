# ATC Dashboard — Aravind Tuition Center Admin Web App

Admin-only responsive web dashboard for **Aravind Tuition Center**, connected to the same live Supabase backend as the **ATC Portal** mobile app.

**Live URL:** [https://avn-hub.github.io/ATC.Web.Dashboard/](https://avn-hub.github.io/ACT.Web.Dashboard/)  
**Repository:** [https://github.com/AVN-Hub/ACT.Web.Dashboard](https://github.com/AVN-Hub/ACT.Web.Dashboard)

---

## Features
- **Analytics Overview:** Live KPI cards, 14-day attendance area chart, class distribution donut chart, fee collected vs pending bar chart, recent test score stats, today's schedule exceptions, and recent admin activity.
- **Schedule Manager:** Today & Tomorrow × Morning/Evening controls (`On Time`, `Reschedule`, `Cancel`, `Restore`).
- **Attendance:** Morning/Evening session filters, one-click **Mark All Present**, individual Present/Absent, Edit with Include Time toggle, Unmark, and CSV export.
- **Fee Ledger:** Pending/Paid tabs, overdue filters, Mark Paid with `Paid Until` presets, Mark Unpaid, Delete Pending, `+ Add Fee`, Sync Dues, and CSV export.
- **Parents & Students:** Grouped parent family cards, Add Parent / Add Child (multi-batch & session eligibility, Yearly/Advance `Paid Until`, automatic sibling inheritance), Edit Profile, Reset PIN, family-wide Reset Device, Archive / Restore / Permanent Delete.
- **Tests & Results:** Publish tests with live Avg/High/Low preview and strict `0–maxMarks` input bounds, edit marks & metadata with score distribution chart, recalculate stats, notify corrected only vs entire class vs save quietly, and Delete Test.
- **Notices & Study Notes:** Image uploads to `notice-images` with lightbox viewer, Google Drive PDF metadata with expiry presets (`+7d`, `+15d`, `+30d`), and searchable class/student targeting.
- **Notifications Inbox:** View, mark all read, delete single, clear inbox, and click to jump directly to the matching module.
- **Settings & Backups:** Light/Dark/System theme switcher matching **ATC Portal**, Batches & Classes CRUD, Year-End Bulk Promote, and one-click CSV backups.
- **Responsive UI & Custom Dialogs:** Toggleable left sidebar (collapsible icon rail on desktop, slide-over drawer on mobile/tablet) with custom styled confirmation modals and floating toast notifications throughout.

## Security
- **Admin-Only:** Non-admin (parent/student) logins are immediately rejected and signed out.
- **Persistent Admin Session:** Stays logged in across refreshes and browser restarts until you click **Sign Out** (re-verifies active admin role on every load).
- **Safe CI/CD Secrets:** `.env` is excluded via `.gitignore`; GitHub Pages injects only `VITE_SUPABASE_URL` and the public `VITE_SUPABASE_ANON_KEY` (protected by Supabase Row-Level Security) through GitHub Actions Secrets. Never add a Supabase secret/service-role key or Firebase service account JSON to this repo.

## Local Development
```bash
npm install
npm run dev
```

Create a local `.env` (see `.env.example`):
```env
VITE_SUPABASE_URL=your_supabase_url
VITE_SUPABASE_ANON_KEY=your_supabase_anon_key
VITE_USE_DB_WEBHOOK=false
```

Build & type-check:
```bash
npm run typecheck
npm run build
```

## GitHub Pages Deployment
Automated via [`.github/workflows/deploy.yml`](.github/workflows/deploy.yml) on every push to `main`:
1. Add `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY` under **Settings → Secrets and variables → Actions**.
2. Set **Settings → Pages → Build and deployment → Source** to **GitHub Actions**.
3. Push to `main` (or trigger **Run workflow** under **Actions**) to publish to [https://avn-hub.github.io/ACT.Web.Dashboard/](https://avn-hub.github.io/ACT.Web.Dashboard/).
