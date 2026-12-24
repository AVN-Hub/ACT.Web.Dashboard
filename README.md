# ATC Dashboard — Desktop Admin Web Console

Desktop web browser dashboard strictly for **Aravind Tuition Center** admins. Connected to the exact same Supabase backend as the **ATC Portal** mobile app.

## Security Guarantees
- **Admin-Only:** Non-admin (parent/student) logins are rejected immediately and signed out.
- **Persistent Session:** Stays logged in across refreshes and browser restarts until you click **Sign Out** (re-verifies active admin role on every load).

## Features
- **Analytics Overview:** Live KPI cards, 14-day attendance area chart, class distribution donut, fee paid vs pending bar chart, test performance trends, today's schedule exceptions, and recent activity.
- **Schedule Manager:** Today & Tomorrow × Morning/Evening controls (`On Time`, `Reschedule`, `Cancel`, `Restore`).
- **Attendance:** Morning/Evening filters, one-click **Mark All Present**, individual Present/Absent, Edit with Include Time toggle, Unmark, and CSV export.
- **Fee Ledger:** Pending/Paid tabs, overdue filters, Mark Paid with `Paid Until` presets, Mark Unpaid, Delete Pending, + Add Fee, Sync Dues, and CSV export.
- **Parents & Students:** Grouped family cards, Add Parent / Add Child (multi-batch & session eligibility, Yearly/Advance `Paid Until`), Edit Profile, Reset PIN, family-wide Reset Device, Archive/Restore/Permanent Delete.
- **Tests & Results:** Publish tests with live Avg/High/Low preview, edit marks + metadata with score distribution chart, recalculate stats, and notify corrected only vs entire class.
- **Notices & Study Notes:** Image uploads to `notice-images`, Google Drive PDF metadata with expiry presets, searchable class & student targeting.
- **Notifications Inbox:** View, mark read, delete, clear, and jump straight to the matching module.
- **Settings & Backups:** Light/Dark/System theme switcher matching ATC Portal, Batches & Classes CRUD, Year-End Bulk Promote, and one-click CSV backups.

## Run Locally
```bash
npm install
npm run dev
```
Ensure `.env` contains:
```env
VITE_SUPABASE_URL=your_supabase_url
VITE_SUPABASE_ANON_KEY=your_supabase_anon_key
```

## Free Deployment (Optional)
Deploy the static build (`npm run build` → `dist/`) to **Vercel**, **Netlify**, or **Cloudflare Pages** (Free Tier). Add `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY` in the platform's environment variables.
