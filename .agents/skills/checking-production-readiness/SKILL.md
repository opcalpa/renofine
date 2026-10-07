---
name: checking-production-readiness
description: "Comprehensive production readiness review: score your codebase across security, performance, testing, and 10 other dimensions, write missing tests (or delegate them as work briefs), and produce a prioritized action plan. Supports re-reviews that diff against the previous report. Use when: production ready, ready to ship, pre-launch review, production check, audit my app, is my code ready, vibe code review, review my codebase, ship to production, go live, launch check, production readiness, re-review, readiness re-check, check everything, full review, how good is my code, is this production ready, before I launch, audit everything."
user-invocable: true
---

# Checking Production Readiness

You're reviewing this entire codebase to answer one question: **is this app ready for real users?**

This is for apps built through vibe coding — they work, but nobody has systematically checked whether they're solid enough to ship. You'll sweep through 13 dimensions, score each one, write tests for untested critical paths (or delegate them as briefs — see the Testing dimension), and produce a report with a clear action plan.

## Before You Start

### 1. Check for a prior review — first review or re-review?

Look for earlier reports (`docs/reviews/`, `docs/`, the project root — grep for "Production Readiness Review"). If one exists, this is a **re-review** and the workflow changes:

- Read the most recent report in full before touching any code.
- **Re-verify every prior finding first**, against current code, before sweeping for new issues. Each prior finding gets an explicit disposition: fixed / partially fixed / still open / no longer applicable.
- "Fixed" requires the propagation check (see The Review below): confirm the fix landed at *all* sites sharing the pattern, not just the originally flagged line. A fix applied to 1 of 5 sibling sites is "partially fixed".
- Keep dimension names, project-specific dimensions, and weights identical to the prior report so the series stays comparable.
- The dashboard shows movement vs the last review (↑ ↓ =). Movement matters more than the absolute number — every score change needs a stated reason in that dimension's section, and an unchanged score over changed findings deserves a sentence too.

### 2. Decide where the report goes

Follow the project's existing convention: if prior reports live somewhere (e.g. `docs/reviews/`), put the new one there with the same naming pattern. Only ask the user when the repo has no precedent at all.

### 3. Detect the stack

Read the project to understand what you're working with:

- **Package files:** `package.json`, `requirements.txt`, `pyproject.toml`, `Cargo.toml`, `go.mod`
- **Frameworks:** `next.config.*`, `vite.config.*`, Django/Flask/Express indicators, Rails, Laravel
- **Infrastructure:** `Dockerfile`, `docker-compose.yml`, `vercel.json`, `.github/workflows/`
- **Database:** `prisma/`, `migrations/`, `*.sql`, ORM config, connection strings
- **Tests:** Test config files, existing test directories and files

Based on what you find, determine which of the 13 standard dimensions apply. The dimensions are numbered 1-13 and must use these exact names in the report — this keeps reports consistent and comparable across projects:

| # | Dimension | Skip only if... |
|---|-----------|-----------------|
| 1 | Security | Only when a dedicated security review workstream covers it separately (see Security split below) |
| 2 | Error Handling & Resilience | Never skip |
| 3 | Data Integrity | No database or persistent data store |
| 4 | Performance & Scalability | Pure static site with no server logic |
| 5 | Observability | Never skip (even simple apps need basic monitoring) |
| 6 | Testing | Never skip |
| 7 | Code Quality & Maintainability | Never skip |
| 8 | Deployment Readiness | Never skip |
| 9 | API Design | No API endpoints (REST, GraphQL, tRPC, MCP) |
| 10 | Frontend Quality | No frontend (HTML, React, Vue, Svelte, etc.) |
| 11 | Dependency Health | Never skip |
| 12 | Configuration & Environment | Never skip |
| 13 | Legal & Compliance | Purely internal tool with no external users AND no personal data stored |

Most web apps need all 13. Legal & Compliance in particular is easy to overlook but critical — if the app stores any user data (even just email for login), it needs a privacy policy. Only skip it for truly internal-only tools.

**Security split:** when the project runs a dedicated security review as a separate workstream, exclude Security here rather than duplicating it — mark it "not evaluated (separate workstream)" in the dashboard. When the separate security score is available, fold it into the weighted total at its 1.5× weight and report both numbers (excluded and folded).

**Project-specific dimensions:** a project may carry extra dimensions beyond the standard 13 (e.g. Architecture, or a domain-specific resilience dimension). Append them after #13 in the dashboard, declare a weight for each (default 1.0×), and reuse exactly the same names and weights in every subsequent re-review.

### 4. Map the critical paths

Before diving into dimensions, identify the app's 3-5 most critical user flows. These are the paths where a failure would be most damaging — the flows that handle money, authentication, core business logic, or user data. You'll reference these throughout the review, especially when deciding which tests to write.

### 5. Choose the review method

- **Small codebase** (comfortably readable in one context): work through the dimensions sequentially yourself, as described below.
- **Large codebase:** spawn one read-only review agent per dimension, in parallel. Each agent's brief must include: the dimension's checklist from this skill, the critical paths, the severity definitions and scoring principles, and — on a re-review — every prior finding for that dimension to re-verify first. Agents return strengths, findings (severity, file:line, propagation list), prior-finding dispositions, and a proposed score. You then spot-verify anything surprising, normalize scores across dimensions (agents grade on different curves), and compile the report yourself.

---

## The Review

Work through each applicable dimension one at a time. For each one:

1. **Read the relevant code carefully** — don't skim. Open the files that matter for this dimension and understand what's happening.
2. **Note both strengths and findings.** Strengths show what the project does well — this matters because it tells the user what NOT to touch and builds confidence in the review. Findings are problems to fix, each tagged with a severity level:
   - **Critical** — Could cause a security breach, data loss, or crash in production. Must fix before launch.
   - **Important** — Will cause problems under load, make debugging hard, or create maintenance headaches. Should fix before launch.
   - **Recommended** — Would improve quality but won't cause immediate problems. Fix when you have time.
3. **Run the propagation check on every finding.** A flaw found at one site usually exists at sibling sites that share the same pattern. Grep for the pattern, list every affected site in the finding, and scope the fix to all of them. This is a recurring lesson from real reviews: fixes land excellently at the flagged site and silently miss the siblings — a finding that names only one site invites a partial fix.
4. **Score the dimension 1-10** based on what you found.

Use this format for each dimension in the detailed findings:

```
### [Dimension Name] — [N]/10

**Strengths:**
- [What the project does well in this area]

**Findings:**
- **[Critical]** Description with file path and what to fix
- **[Important]** Description...
- **[Recommended]** Description...
```

This strengths-and-findings format is important — it makes each section scannable and lets the user quickly see "what's solid" vs "what needs work."

### Scoring principles

- **9-10:** Production-grade. No critical issues, maybe minor recommendations.
- **7-8:** Solid. No critical issues, a few important ones. Ready to ship with minor work.
- **5-6:** Functional but has gaps. Important issues that should be addressed before launch.
- **3-4:** Significant concerns. Multiple important issues or at least one critical one.
- **1-2:** Major problems. Critical issues that must be fixed before any user touches this.

Be honest but fair. A vibe-coded app that handles auth correctly and validates input can score well even if it's not architecturally elegant. The question is "will this cause problems for real users?" — not "would a senior engineer write it differently?"

---

### Dimension 1: Security

Look for:

- **Input validation** — Is user input sanitized before use in SQL queries, HTML output, shell commands, file paths? Check every route handler and form processor.
- **Authentication** — Are protected routes actually protected? Can you access admin endpoints without auth? Are passwords hashed properly (bcrypt/argon2, not MD5/SHA1)?
- **Authorization** — Can user A access user B's data? Are there ownership checks on every data-access endpoint?
- **Secrets** — Any API keys, tokens, or passwords hardcoded in source files? Is `.env` in `.gitignore`? Check git history for previously committed secrets.
- **Dependencies** — Run `npm audit` / `pip audit` / equivalent. Flag high and critical vulnerabilities.
- **Headers & CORS** — Is CORS set to `*` in production? Are security headers configured (CSP, HSTS, X-Frame-Options)?
- **Rate limiting** — Are login endpoints, signup, password reset, and public API routes rate-limited?
- **File uploads** — If the app accepts uploads: are file types validated server-side? Size limits enforced? Storage location outside the web root?

### Dimension 2: Error Handling & Resilience

Look for:

- **Unhandled exceptions** — Are there try/catch blocks around I/O operations (database calls, API requests, file reads)? What happens when they fail?
- **Error boundaries** — In React/Vue/Svelte apps, are there error boundaries so one component crashing doesn't blank the whole page?
- **API error responses** — Do errors use a consistent shape? Do they avoid leaking stack traces, file paths, or SQL queries to the client?
- **Graceful degradation** — What happens when an external service (payment provider, email, third-party API) is down? Does the whole app crash or does it handle the failure?
- **Retry logic** — Are transient failures (network timeouts, rate limits) retried with backoff for critical operations?
- **User-facing errors** — Are validation messages helpful? ("Email is required" vs "Internal server error")

### Dimension 3: Data Integrity

Look for:

- **Schema design** — Are there proper constraints (NOT NULL, UNIQUE, foreign keys)? Or is everything nullable and unconstrained?
- **Migrations** — Are schema changes versioned and reversible? Or is the database modified manually?
- **Transactions** — Operations that must succeed or fail together (money transfers, creating user + profile + settings) — are they wrapped in transactions?
- **Race conditions** — Can two simultaneous requests create duplicate records? Is there optimistic locking or unique constraints where needed?
- **Edge cases** — What happens with empty strings, null values, extremely long inputs, Unicode, special characters?

### Dimension 4: Performance & Scalability

Look for:

- **N+1 queries** — Loops that make individual database calls instead of batch queries. This is the single most common performance killer in vibe-coded apps.
- **Missing pagination** — List endpoints that return all records. Fine with 10 items, catastrophic with 10,000.
- **Missing indexes** — Database queries that filter or sort on columns without indexes.
- **Caching** — Are expensive computations or frequently-read data cached? Even basic in-memory caching for hot paths.
- **Connection pooling** — Is the app creating a new database connection per request instead of using a pool?
- **Bundle size** (frontend) — Massive libraries imported for trivial functionality? Is tree-shaking working? Run a bundle analysis if possible.
- **Images** — Are images optimized? Using responsive sizes? Lazy loaded below the fold?

### Dimension 5: Observability

Look for:

- **Logging** — Does the app log anything useful? Are logs structured (JSON) or just `console.log` scattered around? Can you trace a request through the system?
- **Health checks** — Is there a `/health` or `/status` endpoint that monitoring tools can hit?
- **Error tracking** — Is Sentry or equivalent configured? Will anyone know when errors happen in production?
- **Request IDs** — Can you correlate all logs from a single user request?
- **Metrics** — Are response times, error rates, or queue depths being tracked anywhere?

### Dimension 6: Testing

Look for:

- **Critical path coverage** — Are the most important user flows tested at all? (signup, login, core business logic, payments)
- **Test quality** — Do tests verify actual behavior, or just assert that functions return truthy values?
- **Integration tests** — Are there tests that verify components work together (API + database, frontend + API)?
- **CI pipeline** — Do tests run automatically on push or PR?
- **Edge cases** — Are boundary conditions tested (empty input, max values, concurrent operations)?

**After evaluating, pick the output mode:**

- **Direct mode** (default for standalone projects): actually write the test files. This is one of the most valuable parts of the review — don't just list what should be tested, create the files. Use whatever test framework the project already has (check for vitest.config, jest.config, pytest.ini, etc.). If none exists, set one up.
- **Delegated mode** (when the review must stay read-only, or the project routes changes through a worker lane / review process): don't write files. Instead convert each test gap into a self-contained work brief or tracked task — the flow to cover, the failure it guards against, and the full propagation list of sites the test must exercise. Note in the report that tests were delegated rather than written.

The guidance below applies in both modes (in delegated mode it shapes the briefs). Focus on:
1. Authentication and authorization flows
2. Core business logic — the thing the app actually does
3. Data validation at API boundaries
4. Payment or financial operations (if any)
5. Any Critical or Important finding from other dimensions that a test could catch

Write 5-15 test files covering the most dangerous gaps. The goal isn't 100% coverage — it's catching the bugs that would hurt real users most.

Save tests alongside existing test files (follow the project's convention for test location — `__tests__/`, `src/test/`, `tests/`, colocated `.test.ts` files, etc.). If you're unsure, put them where existing tests live.

### Dimension 7: Code Quality & Maintainability

Look for:

- **Dead code** — Unused functions, unreachable branches, commented-out blocks that will never be uncommented
- **Duplication** — Same logic copy-pasted in multiple places (a bug fix in one copy won't fix the others)
- **Complexity** — Functions longer than ~50 lines, deeply nested conditionals (3+ levels), God objects that do everything
- **Naming** — Can you understand what a function does from its name? Are variable names meaningful or cryptic?
- **File organization** — Is related code grouped together? Can you find things without searching?
- **Consistency** — Does the codebase follow its own patterns, or does every file do things differently?

### Dimension 8: Deployment Readiness

Look for:

- **Build process** — Does the build command succeed cleanly? Is the build reproducible?
- **Environment config** — Are environment-specific values (API URLs, database connections) in env vars, not hardcoded?
- **Migrations** — Will the database schema be correct after deploy? Are migrations run automatically?
- **Static assets** — Are images, fonts, and CSS optimized for production?
- **Hosting config** — Is there a `Dockerfile`, `vercel.json`, `Procfile`, or equivalent? Can someone deploy this without tribal knowledge?
- **Rollback plan** — If the deploy breaks, can you go back quickly? Is the previous version still available?

### Dimension 9: API Design (skip if no API)

Look for:

- **Consistency** — Do all endpoints follow the same naming convention and response format?
- **Status codes** — Are HTTP status codes used correctly? (404 for not found, 401 for unauthorized — not 200 for everything)
- **Validation** — Are request bodies validated before processing? Do invalid requests get helpful error messages?
- **Documentation** — Is there any API documentation? An OpenAPI spec, route comments, or at minimum a list of endpoints?
- **Pagination** — Do list endpoints support pagination, filtering, and sorting?
- **Versioning** — Is there a strategy for making breaking changes without breaking existing clients?

### Dimension 10: Frontend Quality (skip if no frontend)

Look for:

- **Loading states** — Do pages show spinners, skeletons, or progress indicators while data loads? Or just a blank screen?
- **Error states** — What does the user see when an API call fails? A blank page, a cryptic error, or a helpful message with a retry option?
- **Empty states** — What does a list page look like with zero items? Is it helpful ("No orders yet — create your first one") or confusing (just... nothing)?
- **Responsive design** — Does the app work on mobile and tablet? Or only on the developer's monitor?
- **Accessibility** — Semantic HTML, keyboard navigation, sufficient color contrast, alt text on images, ARIA labels on interactive elements. Run Lighthouse if possible.
- **SEO** (if public-facing) — Meta tags, OpenGraph tags, semantic markup, sitemap.

### Dimension 11: Dependency Health

Look for:

- **Known vulnerabilities** — Run the package manager's audit command (`npm audit`, `pip audit`, etc.). Note severity counts and whether vulnerabilities are in production or dev dependencies.
- **Beta/unstable packages in critical paths** — Is the auth library a beta? Is the database driver a release candidate? Beta packages in critical infrastructure (auth, payments, data layer) are high-risk — they may have undiscovered vulnerabilities and can receive breaking changes.
- **Unpinned versions** — Are critical dependencies using `^` ranges that could pull in breaking changes on install? Pin exact versions for anything in the critical path.
- **Outdated packages** — Major version updates available? Some include security fixes.
- **Unused dependencies** — Packages listed in package.json or requirements.txt that aren't imported anywhere
- **Dev dependencies in production** — Test frameworks, linters, or build tools that are in `dependencies` instead of `devDependencies` bloat the production bundle.
- **Heavy dependencies** — Massive libraries imported for tiny functionality (all of lodash for one function, moment.js when you need one date format)
- **License compatibility** — GPL-licensed packages in a commercial closed-source app? This is a legal issue.

### Dimension 12: Configuration & Environment

Look for:

- **Secrets in source code** — Search for API keys, tokens, passwords, connection strings in source files
- **`.env` in `.gitignore`** — Is the .env file ignored? Also check git history — was it ever committed?
- **`.env.example`** — Is there a template so someone new knows what environment variables are needed?
- **Dev/prod separation** — Are there different configs for development vs production? Or does the dev database accidentally get used in production?
- **Hardcoded values** — URLs, port numbers, feature flags buried in source code that should be configurable

### Dimension 13: Legal & Compliance (skip if purely internal tool)

Look for:

- **Privacy policy** — If the app collects any user data (even just email for login), is there a privacy policy?
- **Cookie consent** — Are cookies set without consent in jurisdictions that require it (EU/GDPR)?
- **Data collection scope** — What personal data is stored? Is it all necessary? Could it be minimized?
- **Third-party disclosure** — Are analytics, error tracking, and payment services disclosed to users?
- **GDPR basics** — Can users see what data you have on them? Can they request deletion?
- **Terms of service** — If users pay or create accounts, are there terms?

---

## Writing the Report

After completing all dimensions, compile the full report.

### Report template

Use these exact dimension names in the dashboard (omit any that were skipped). This keeps reports consistent and comparable.

```markdown
# Production Readiness Review

**Project:** [name]
**Stack:** [detected technologies]
**Reviewed:** [date, plus the commit/branch reviewed]
**Dimensions evaluated:** [N] of 13 standard (+ project-specific ones) — name any excluded dimension and why
**Method:** [sequential | N parallel review agents · first review | re-review vs report of DATE · direct | delegated test mode]

---

## Overall Score: [X.X] / 10

Security              [bars]  [N]/10
Error Handling        [bars]  [N]/10
Data Integrity        [bars]  [N]/10
Performance           [bars]  [N]/10
Observability         [bars]  [N]/10
Testing               [bars]  [N]/10
Code Quality          [bars]  [N]/10
Deployment            [bars]  [N]/10
API Design            [bars]  [N]/10
Frontend Quality      [bars]  [N]/10
Dependencies          [bars]  [N]/10
Configuration         [bars]  [N]/10
Legal & Compliance    [bars]  [N]/10
[Project-specific]    [bars]  [N]/10
Security              — not evaluated (separate workstream)   [only if excluded]

[On a re-review, append movement to each line: `(↑ from 6)`, `(↓ from 7)`, or `(=)`.]

**Summary:** [2-3 sentence plain-language assessment. Is this ready to ship? What's the biggest risk? On a re-review: what moved and why.]

---

## Prior Findings (re-review only)

[Disposition of every finding from the previous report: fixed / partially fixed / still open / no longer applicable — with propagation evidence for anything marked fixed.]

## Critical Issues (fix before launch)

[Numbered list — all Critical findings from every dimension. Include the dimension name, what's wrong, and what to do about it.]

## Important Issues (fix soon)

[All Important findings, same format]

## Recommendations (improve when you can)

[All Recommended findings, same format]

---

## Detailed Findings

### Security — [N]/10

**Strengths:**
- [What the project does well]

**Findings:**
- **[Critical/Important/Recommended]** Description with file path

### Error Handling & Resilience — [N]/10

[Same strengths-and-findings format]

[...continue for each evaluated dimension, using the exact names above...]

---

## Tests Written [direct mode] / Test Briefs Created [delegated mode]

| File or brief | What it tests | Dimension |
|---------------|---------------|-----------|
| [path, or task/brief reference] | [description] | [which dimension] |

---

## Action Plan

| # | Item | Effort | Priority |
|---|------|--------|----------|
| 1 | **[Most critical]** — what to do and why | [time estimate] | Critical |
| 2 | ... | ... | ... |

[Up to 10 items. Mix of quick wins and larger efforts.]

---

*Generated by production readiness review*
```

### Calculating the overall score

Weighted average of all evaluated dimensions:

| Dimension | Weight | Why |
|-----------|--------|-----|
| Security | 1.5x | A security breach can end a business |
| Data Integrity | 1.3x | Data loss erodes trust permanently |
| Error Handling | 1.2x | Crashes are the most visible failure |
| Testing | 1.2x | Tests catch everything else |
| All others | 1.0x | Important but less catastrophic if weak |
| Project-specific | as declared | Use the weight declared when the dimension was added — same in every review |

**Formula:** sum(score x weight) / sum(weights), for evaluated dimensions only. If Security was excluded for a separate workstream, report the score as "[X.X] (security excluded)"; once the separate security score exists, also report the folded number with Security at its 1.5x weight.

### ASCII progress bars

Use filled blocks and empty blocks, always 10 characters wide. Filled blocks = the score.

```
Score 8:  ████████░░  8/10
Score 3:  ███░░░░░░░  3/10
```

---

## Before Finishing: Self-Check

Before writing the final report, verify:

1. **All applicable dimensions covered?** Walk through the 13 standard dimensions plus any project-specific ones and confirm each was either evaluated or explicitly skipped/excluded with justification. It's easy to lose track during a long review — a dimension evaluated in your head but missing from the report is a gap the user will notice.
2. **Legal & Compliance included?** If the app has users or stores any personal data, this dimension must be in the report. This is the most commonly overlooked dimension and often the most urgent.
3. **Every finding carries its propagation list?** A finding that names one site when five share the pattern will produce a partial fix. Grep before you finalize.
4. **On a re-review: every prior finding dispositioned?** Fixed / partially fixed / still open / no longer applicable — none silently dropped, and every score change has a stated reason.
5. **Tests actually delivered in the chosen mode?** Direct mode: real test files exist in the project. Delegated mode: real briefs/tasks exist, each self-contained enough to implement without this session.
6. **Dashboard uses the standard dimension names?** The exact names from the dimension list (Security, Error Handling, Data Integrity, etc.), plus any project-specific dimensions under their established names — not renamed or reorganized categories.

## After the Report

Once the report and tests are written, give a concise summary:

> Your app scored **[X.X/10]** for production readiness[, up/down from [Y.Y] last review]. The biggest risks are [top 1-2 critical issues]. I wrote [N] tests / created [N] test briefs covering [brief description]. The full report is at [path].
>
> Want me to start fixing the critical issues?

If there are quick wins among the critical issues (missing .gitignore entry, CORS misconfiguration, exposed secrets), offer to fix those immediately.
