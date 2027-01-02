<!-- LOVABLE:BEGIN -->
> [!IMPORTANT]
> This project is connected to [Lovable](https://lovable.dev). Avoid rewriting
> published git history — force pushing, or rebasing/amending/squashing commits
> that are already pushed — as it rewrites history on Lovable's side and the
> user will likely lose their project history.
>
> Commits you push to the connected branch sync back to Lovable and show up in
> the editor, so keep the branch in a working state.

## What Lovable manages

Rules outside this block are the project's own. Change the pieces below in
Lovable, not by hand. With the [Lovable MCP](https://mcp.lovable.dev)
connected, `send_message` asks Lovable to do it; otherwise ask the user to
use the editor.

- **Database.** Do not add or edit `supabase/migrations/` or `drizzle/`.
  Ask Lovable to change the schema.
- **Generated files.** Do not edit a file whose header says it is automatically
  generated.
- **AI gateway.** Keep model calls on Lovable's gateway, and keep
  `LOVABLE_API_KEY` out of browser code.
- **Connectors.** Lovable provides native connectors. `list_connectors` shows
  which are enabled; `get_connector_setup_url` only returns the dashboard link. When a
  connector is enabled, calls go through the connector gateway and need
  `LOVABLE_API_KEY`. When Lovable does not provide one, users can bring their
  own key and store it in Secrets.
- **Secrets.** Lovable manages them. Do not put secret values in the repo.
<!-- LOVABLE:END -->
## Project rules
- Grading math (averages, ranks, GPA, pass/fail) lives only in `src/lib/grading.ts` and `src/lib/results.ts`; the SQL functions `cumulative_averages` / `verify_transcript` mirror the same semester → annual → cumulative averaging. Why: rosters, transcripts and QR verification must always agree.
- Access is role-based via `public.user_roles`; `teacher_classes.is_homeroom` and `teacher_subjects` define class responsibilities. Subject writes and workflow RPCs enforce assignments, completeness, and submission locks in the database. Why: subject teachers submit to homeroom teachers, who alone forward complete classes to admin.
- Transcript display uses `TranscriptDocument`; transcript/roster PDF and report-card ZIP generation lives in `src/lib/pdf.ts`, loaded on demand, with document colors read from CSS tokens. Why: the standard, scholarship and combined variants share data without changing grading or official school identity.
- Students have no auth accounts: they sign in with Student ID + `student_logins` password through the public `getMyResult` server fn, which returns only their own card and only semesters with an approved submission. Why: hundreds of students, no emails.
- Spreadsheet import/export goes through `src/lib/excel.ts`, which dynamically imports SheetJS in the browser. Why: keeps the library out of SSR and the initial bundle.
- Public transcript verification only exposes the minimal fields returned by the `verify_transcript` security-definer function, looked up by an unguessable `verification_token`. Why: QR codes are public.
- Staff may sign in with a username: `src/lib/login.ts` maps names without "@" to an internal never-mailed address and strips it for display. Why: the main admin logs in by username, not email.

- Student password checks and lockout transitions run atomically in the service-role-only `check_student_login` database function; workers never hold attempt counters. Why: concurrent requests and worker restarts must not bypass lockouts.
- Resolve the effective year through `current_school_year()` for staff settings and portal reads; retain historical marks and use current-year filtering for marks entry and rosters. Why: rollover must agree with teacher permissions without rewriting old results.
- Keep roster/report-card eligibility in `src/lib/documents.ts` and enforce it in export generators as well as selectors. Why: alternate download paths must follow the same document policy.
- Student entrances are `/` and `/student-portal`; `/auth` is staff-only presentation, with existing authentication and database permissions as the security boundary. Why: separate links do not grant or protect privileges.
- Each transcript format picks one table or four grade tables through `consolidatedTranscript` in `documents.ts` (standard defaults to 2×2, scholarship to one table), for preview and PDF alike. Why: format and layout must agree in every export.

- Detect student section choices from enrollment records through `student-filters.ts`, resetting section when grade changes. Why: static sections produce empty and misleading filters.
- Keep generated teacher credentials only in page memory; combined exports reuse them, and replacing unrecoverable existing passwords requires explicit confirmation. Why: staff passwords must not be stored as recoverable plaintext.
- Save teacher contact information through an admin-checked server function and synchronize linked profile names. Why: teacher records and sidebar identities must agree.
- Use results-inbox helpers to restrict bulk publishing to selected visible submitted rows, scoped to the effective year. Why: filters must never publish hidden or previously reviewed classes.
- Pass authorized short-lived photo URLs into shared transcript previews and PDF generators. Why: photos remain private and all transcript formats share portrait and stamp placement.
- Curriculum grade limits (`CIV`/`HPE` Grades 9–10, `AGR`/`WEB` Grades 11–12) are enforced by `subjectAllowedInGrade` in `src/lib/school.ts` on top of each subject's stored grades. Why: marks entry, rosters and transcripts must agree even if a subject row is edited.
- Office-entered historical marks go through `src/lib/history.ts` (parsing, academic years) and `history-store.ts` (saving); existing marks keep their academic year. Why: the database refuses to move a mark to another year.
- Analytics figures are computed from `src/lib/analytics.ts` over rows the signed-in user may read; no separate grading math. Why: dashboards must agree with rosters and transcripts, and database permissions scope each role.
- Staff accounts are created only through admin server functions; public sign-up is off and new accounts get no role automatically. Why: a role-less or self-made admin account must not be possible.
- School logo files are bundled from `src/assets` (never `lovable-assets` pointers) and papers pick badge or plain through `logoStyle` / `school_settings.document_logo`. Why: the app is also deployed to Vercel, where Lovable asset URLs do not resolve, and every paper must print the same logo.

- Academic-year history lives in `student_enrollments`; promotion and accepting public registrations run atomically in authorized database RPCs. Why: rollover and admission must preserve identity, passwords and historical marks.
