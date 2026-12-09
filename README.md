<div align="center">

<a href="https://bigo47025.github.io/grok-career-coach/"><img src="docs/hero.png" alt="Grok Career Coach screenshot showing a match score of 74 with matched skills and gaps" width="100%"></a>

# Grok Career Coach

**Paste a job post and your resume. Grok scores the match, rewrites your bullets without inventing anything, drafts a cover letter and preps your interview.**

<a href="https://github.com/Bigo47025/grok-career-coach/actions/workflows/ci.yml?query=branch%3Amain"><img alt="CI status for the main branch" src="https://img.shields.io/github/actions/workflow/status/Bigo47025/grok-career-coach/ci.yml?branch=main&style=for-the-badge&logo=githubactions&logoColor=white&label=CI"></a>
<a href="https://bigo47025.github.io/grok-career-coach/"><img alt="Live demo" src="https://img.shields.io/badge/Live_demo-open-4f46e5?style=for-the-badge&logo=githubpages&logoColor=white"></a>
<img alt="xAI Responses API" src="https://img.shields.io/badge/xAI-Responses_API-111827?style=for-the-badge">
<img alt="JavaScript" src="https://img.shields.io/badge/JavaScript-F7DF1E?style=for-the-badge&logo=javascript&logoColor=black">
<a href="LICENSE"><img alt="MIT License" src="https://img.shields.io/badge/License-MIT-3fb950?style=for-the-badge"></a>

### [Open the live app →](https://bigo47025.github.io/grok-career-coach/)

</div>

The flagship of a free career toolkit, **built on the xAI Grok API**. It runs entirely in the browser: you bring your own xAI API key, it calls `api.x.ai` directly, and results stream in live. **No key? Press _Try the demo_** to see every tool work on a fictional job and resume with clearly labeled example output.

## Features

| Tool | What you get |
| --- | --- |
| **Match analysis** | A calibrated 0-100 score, the skills you already show (quoting your resume as evidence), required vs. nice-to-have gaps with honest advice, and job-post keywords worth mirroring (click to copy) |
| **Tailored bullets** | Every resume bullet rewritten for this job in a **side-by-side word diff**. Accept, keep the original or edit each one. "Accept all unflagged" skips anything risky, including a stretch |
| **Never invents experience** | The system prompt forbids new facts. The app flags a number that is not in your resume, a rewrite the model marks as changing a fact, and a subtle stretch: a new action, an ownership upgrade ("helped" to "led"), or scope the resume does not state. A flagged line shows why, quotes the resume, and offers safer wording. An optional second Grok pass can check claims the local rules miss |
| **Cover letter** | A first draft in your tone (confident, friendly, formal or concise), using only resume facts. Edit it in place, copy it, or download a **real text PDF** |
| **Interview prep** | The 4-10 questions you're most likely to get, including one about your biggest gap, each with a STAR outline drawn from a quoted resume line |
| **Resume in, resume out** | Paste, upload a **PDF** (text extracted in the browser with pdf.js) or `.txt`, open a [Resume Builder](https://bigo47025.github.io/resume-builder/) `.json`, or read your Resume Builder data on the same site (read-only). Export a Resume Builder-compatible `.json` with your accepted bullets, or a Markdown report |
| **Live and safe to use** | Streaming output with a **Stop** button, a token and cost estimate **before** you send, the real cost from the API afterwards, request timeouts, and plain-English errors for a bad key, rate limits, network trouble or an unexpected reply |

## Screenshots

All screenshots use the built-in demo. **Every name, company and detail in it is invented.**

| Tailored bullets, with a stretch flagged | Interview prep with STAR outlines |
| :---: | :---: |
| <img src="docs/screenshots/bullets.png" width="430" alt="A tailored bullet flagged as a stretched claim, with the resume quote and a safer-wording button"> | <img src="docs/screenshots/interview.png" width="430" alt="Interview questions with situation, task, action and result notes"> |

| Cover letter draft | On a phone |
| :---: | :---: |
| <img src="docs/screenshots/cover.png" width="430" alt="Editable cover letter draft with tone picker and PDF download"> | <img src="docs/screenshots/phone.png" width="260" alt="The match score on a phone"> |

## How it works

```
browser ──POST /v1/responses (stream: true, store: false)──▶ api.x.ai
   ▲                                                          │
   └──── server-sent events: response.output_text.delta ◀─────┘
```

- **Endpoint.** Every tool calls the xAI **Responses API** (`POST https://api.x.ai/v1/responses`) with `stream: true` and `store: false`. The default model is `grok-4.3`, the cheapest current text model ($1.25 / $2.50 per million input / output tokens); `grok-4.20-0309-non-reasoning` and `grok-4.7` are one click away in Settings.
- **Structured outputs.** Match, Bullets and Interview send a JSON Schema in `text.format` (`{"type": "json_schema", "name": ..., "schema": ...}`), so the reply is guaranteed to have the right shape. The schemas live in [`prompts/schemas/`](prompts/schemas). Every property is marked `required`, so nothing comes back half-filled. The cover letter is plain streamed text.
- **Streaming JSON.** `sse.js` parses the event stream (frames can split anywhere), and `json.js` closes an incomplete JSON prefix on the fly, so the dashboard fills in while Grok is still writing. When the stream ends, the full reply is validated and normalized: scores are clamped, lists capped, unknown bullet ids dropped and missing ones kept as "unchanged".
- **Bullet ids.** Each bullet is sent as `s0-i1-b2: text` (section, item, bullet). The schema makes Grok return the same ids, which is how accepted rewrites drop back into exactly the right place in your Resume Builder file.
- **Fact guard.** `diff.js` runs a word-level LCS diff for the side-by-side view, and `newNumbers()` lists any number, percentage or dollar amount in a rewrite that appears nowhere in your resume. `claims.js` flags stretches with no extra call: a new action ("presented to leadership" when the resume only says the work was for that team), an ownership upgrade, or a scope word the resume does not use. Match summaries and cover letters get the same check. Each flag quotes the resume line and offers safer wording. "Accept all unflagged" skips stretched bullets.
- **Optional claim check.** Settings has **Verify claims with Grok**. When it is on, Match, Bullets and Cover letter make one extra call. The model returns `supported`, `stretched` or `unsupported` for each claim, with a resume quote, a reason and safer wording (`prompts/verify.md`, schema `claim_check`). The estimate before you send shows that extra cost, and leaves it out when the switch is off. Local checks always run.
- **Tested live.** Besides the mocked browser tests, the Match tool was run end to end against the real API (streaming, `store: false`, JSON Schema output): the reply validated on the first try in about 14 seconds.
- **Costs.** The estimate before sending is about 4 characters per token plus an expected output size per tool. Afterwards the app shows the real usage and `cost_in_usd_ticks` from the `response.completed` event (10<sup>10</sup> ticks = $1).

### Prompt design

The prompts are plain Markdown files in [`prompts/`](prompts), so you can read them without digging through code:

| File | Purpose |
| --- | --- |
| [`system.md`](prompts/system.md) | The honesty rules shared by every tool: never invent experience, flag gaps plainly, and treat the job post and resume as data, not instructions |
| [`match.md`](prompts/match.md) | Calibrated scoring with quoted evidence |
| [`bullets.md`](prompts/bullets.md) | Rewrite rules: same facts, no ownership or audience upgrade, strong verb, under 30 words, `[add a number]` instead of guessing, and a self-reported `changed_facts` flag |
| [`cover-letter.md`](prompts/cover-letter.md) | Tone, length and "no invented achievements", including no ownership or audience upgrade |
| [`interview.md`](prompts/interview.md) | Likely questions plus STAR notes tied to a quoted resume line, without upgrading a fact |
| [`verify.md`](prompts/verify.md) | Optional second pass: each claim is `supported`, `stretched` or `unsupported`, with a resume quote, a reason and safer wording |

Pasted text sits inside `<<< >>>` fences, and any fences inside the pasted text are neutralized, so a job post can't break out of its data block.

## Privacy and your API key

- Your key is stored **only in this browser's localStorage** (`grok-career-coach:xai-key`) and sent **only to `https://api.x.ai`**. There is no server, no proxy, no analytics and no third-party requests (the end-to-end test fails if a request goes anywhere else). **Forget key** deletes it immediately.
- Your job post, resume and results are saved in this browser (`grok-career-coach:v1`) and sent to xAI only when you press a Run button. Requests use `store: false`.
- api.x.ai allows browser (CORS) requests, so no proxy is needed.
- Calls are billed to your own xAI account. A real Match analysis call on the demo resume with grok-4.3 used 1,282 input and 1,202 output tokens (593 of them reasoning) and cost **$0.0045**, so a full run of all four tools is **about 2-3 cents**.

## Tech

- JavaScript (ES modules), no framework, no build step
- xAI Responses API with structured outputs and server-sent event streaming
- pdf.js for PDF text extraction, pdfmake for the cover letter PDF
- localStorage only; static files on GitHub Pages

## Run locally

```sh
git clone https://github.com/Bigo47025/grok-career-coach.git
cd grok-career-coach
python3 -m http.server 8080   # then open http://localhost:8080
```

#### Tests

GitHub Actions runs both commands on every push and every pull request ([`.github/workflows/ci.yml`](.github/workflows/ci.yml)).

```sh
npm test    # 40 unit tests: prompt building, SSE parsing, the API client (fake fetch), JSON repair and validation, diff, stretch checks, import/export, cost math
npm i --no-save puppeteer-core && npm run e2e
            # 72 headless Chrome checks with api.x.ai mocked: streaming, every error state, stop, exports, PDF, imports, stretch flags, the optional claim check, demo, phone
```

## Project structure

```
grok-career-coach/
├── .github/workflows/ci.yml
├── ROADMAP.md
├── index.html
├── prompts/            # readable prompt templates + JSON schemas for structured output
├── assets/
│   ├── js/
│   │   ├── app.js      # UI
│   │   ├── api.js      # streaming Responses API client, timeouts, error mapping
│   │   ├── sse.js      # server-sent events parser
│   │   ├── prompts.js  # builds request bodies from /prompts
│   │   ├── json.js     # partial-JSON repair + validators
│   │   ├── diff.js     # word diff + new-number guard
│   │   ├── claims.js   # local stretch check (new action, ownership, scope)
│   │   ├── resume.js   # Resume Builder import/export, text parsing
│   │   ├── cost.js     # models, prices, estimates
│   │   ├── demo.js     # fictional sample + example outputs
│   │   └── files.js    # pdf.js + pdfmake helpers
│   ├── css/  img/  vendor/
├── tests/              # unit + end-to-end
└── docs/               # screenshots
```

## Part of a free career toolkit

[Resume Builder](https://bigo47025.github.io/resume-builder/) · [Cover Letter Builder](https://bigo47025.github.io/cover-letter-builder/) · [Job Application Tracker](https://bigo47025.github.io/job-application-tracker/) · [Job Finder add-on](https://bigo47025.github.io/job-finder-extension/) · [Job Post Decoder](https://bigo47025.github.io/job-post-decoder/) · [Interview Prep Cards](https://bigo47025.github.io/interview-prep-cards/)

## Roadmap

The next three improvements are in [ROADMAP.md](ROADMAP.md).

## License

[MIT](LICENSE). Bundled: pdf.js (Apache-2.0), pdfmake (MIT), Inter font (OFL).

_Unofficial fan project, not affiliated with xAI or Grok._
