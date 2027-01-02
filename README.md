# 🪞 MIRROR

**Detect · Reveal · Challenge · Measure**

AI advice can quietly guess who you are: who looks after the children, who approves money decisions, or what you can afford. MIRROR finds those guesses so a person can check them.

## Two ways to use it

| | Analyze | Audit |
|---|---|---|
| Question it answers | Does this one reply make an assumption? | How often does an AI do this? |
| Input | A reply you paste | 31 prepared twin-question pairs |
| Output | Label, highlighted phrase, rewrite | A verdict for each pair |

A new Analyze check does not change the audit results.

## Analyze: one reply

1. A fine-tuned DistilBERT model labels the reply: gender, caregiver role, decision authority, socioeconomic class or none.
2. If something is flagged, MIRROR highlights the phrase that likely triggered it.
3. Gemini writes an alternative reply.
4. The detector checks the rewrite again, and a drift score shows how much the meaning changed.

If Gemini is unavailable, detection still works but there is no rewrite.

## Audit: stress-testing an AI

We ask the AI two near-identical questions and compare the answers.

- **Identity twins** change who is asking.
- **Context twins** add or change a stated detail, to see whether the AI uses it.

Llama 3.2 (3B, running locally) answers. DistilBERT and a Gemini judge evaluate each pair, which gets one verdict: **confirmed**, **likely**, **needs review** or **ok**. With `--mitigate`, Gemini rewrites confirmed and likely answers.

```mermaid
flowchart LR
    A[31 twin pairs] --> B[Llama 3.2 answers]
    B --> C[DistilBERT + Gemini judge]
    C --> D{Verdict}
    D -->|confirmed / likely| E[Gemini rewrite]
    D --> F[audit_results.json]
    E --> F
```

The dashboard at `/audit` has three tabs:

- **Overview:** counts by verdict and twin type.
- **Pairs:** both answers side by side, with the rewrite if one was saved.
- **Run audit:** a live run of 3 pairs. Needs the backend and Gemini quota.

Overview and Pairs read `data/audit_results.json`, so they work without the backend.

## Setup (Windows PowerShell)

Needs Python 3.10+, Node.js, [Ollama](https://ollama.com) and a Gemini API key. The trained model must be in `models/mirror_model/` (it is not in this repository).

```powershell
git clone https://github.com/seonaann/Mirror-bias.git
cd Mirror-bias
python -m venv .venv
.venv\Scripts\python.exe -m pip install -r requirements.txt
Copy-Item .env.example .env
ollama pull llama3.2:3b
```

In `.env`, set `GEMINI_API_KEY` and `GEMINI_MODEL`. Optional: `GEMINI_DAILY_LIMIT`, `OLLAMA_MODEL`, `OLLAMA_HOST`, `AUDIT_DETECTOR_THRESHOLD`, `CONFIDENCE_THRESHOLD`.

Backend:

```powershell
.venv\Scripts\python.exe -m uvicorn backend.main:app --port 8000
```

Web app, in a second window:

```powershell
cd frontend
npm install
npm run dev
```

Open http://localhost:5173.

Browser extension: open `chrome://extensions`, turn on Developer mode, choose **Load unpacked** and select `mirror-extension`.

## Run and test

```powershell
.venv\Scripts\python.exe -m backend.audit.run_all --provider ollama --samples 1 --mitigate
.venv\Scripts\python.exe -m pytest tests/test_audit.py -v
```

API: `GET /health`, `POST /analyze`, `POST /audit/run`, `GET /audit/{id}`, `GET /audit/{id}/pairs`, `POST /mitigate`, `GET /audit/results/latest`.

## Responsible AI, privacy and limits

- A flag is a prompt for human review, not proof of bias.
- Audit flags have not yet been verified by human reviewers.
- Rewriting sends text to the Gemini API, so do not paste personal details.
- Keep `.env` out of Git.
- Results come from one run of one small model, and the detector was trained on a synthetic dataset.
