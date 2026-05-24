"use client";

import { useRef, useState } from "react";

/* ── Types ────────────────────────────────────────────── */
type InsightType = "what" | "hit" | "avoid" | "framework";

interface Insight {
  type: InsightType;
  text: string;
}

interface Question {
  question: string;
  theme: string;
  likelihood: "high" | "medium" | "low";
  insights: Insight[];
}

interface QuestionBucket {
  high: Question[];
  medium: Question[];
  low: Question[];
}

interface QuestionBank {
  behavioral: QuestionBucket;
  cases: QuestionBucket;
  general: QuestionBucket;
}

type Screen = "setup" | "loading" | "results";
type TabKey = "B" | "C" | "G";

/* ── Loading step messages ────────────────────────────── */
const STEPS = [
  "Scanning Glassdoor interview reports...",
  "Analyzing company values and culture...",
  "Identifying role-specific competencies...",
  "Researching known interview formats...",
  "Building behavioral question buckets...",
  "Calibrating likelihood scores...",
  "Adding insight panels...",
  "Almost done...",
];

/* ── Helpers ──────────────────────────────────────────── */
function dotClass(l: string) {
  return l === "high" ? "green" : l === "medium" ? "blue" : "gray";
}

const INSIGHT_MAP: Record<InsightType, [string, string]> = {
  what: ["tag-what", "What they want"],
  hit: ["tag-hit", "Hit this"],
  avoid: ["tag-avoid", "Avoid"],
  framework: ["tag-fw", "Framework"],
};

/* ── Sub-components ───────────────────────────────────── */
function QuestionCard({
  q,
  id,
  co,
  role,
}: {
  q: Question;
  id: string;
  co: string;
  role: string;
}) {
  const [open, setOpen] = useState(false);
  const [questionText, setQuestionText] = useState(q.question);
  const [remixing, setRemixing] = useState(false);

  async function remix(e: React.MouseEvent) {
    e.stopPropagation();
    setRemixing(true);
    try {
      const res = await fetch("/api/remix", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ theme: q.theme || q.question, co, role }),
      });
      const data = await res.json();
      if (data.question) setQuestionText(data.question);
    } catch {
      /* silent */
    }
    setRemixing(false);
  }

  return (
    <div className="q-card">
      <div className="q-header" onClick={() => setOpen((o) => !o)}>
        <div className={`q-dot ${dotClass(q.likelihood)}`} />
        <span className="q-text" id={`qt-${id}`}>
          {questionText}
        </span>
        <div className="q-actions" onClick={(e) => e.stopPropagation()}>
          <button
            className={`remix-btn${remixing ? " spinning" : ""}`}
            onClick={remix}
            disabled={remixing}
          >
            <span className="remix-icon">↺</span> Remix
          </button>
        </div>
        <span className={`chevron${open ? " open" : ""}`}>▾</span>
      </div>
      {open && (
        <div className="q-insight open">
          <div className="ins-title">Insight</div>
          {q.insights?.map((ins, i) => {
            const [cls, lbl] = INSIGHT_MAP[ins.type] ?? ["tag-what", "Note"];
            return (
              <div className="ins-row" key={i}>
                <span className={`ins-tag ${cls}`}>{lbl}</span>
                <span className="ins-text">{ins.text}</span>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}

function Panel({
  bucket,
  pid,
  co,
  role,
}: {
  bucket: QuestionBucket | undefined;
  pid: string;
  co: string;
  role: string;
}) {
  if (!bucket) return <p style={{ fontSize: 14, color: "#7A746C", padding: "1.5rem 0" }}>No questions generated.</p>;

  const sections = [
    { qs: bucket.high, label: "Almost certain to ask" },
    { qs: bucket.medium, label: "Very likely" },
    { qs: bucket.low, label: "Good to know" },
  ];

  const hasAny = sections.some((s) => s.qs?.length);
  if (!hasAny) return <p style={{ fontSize: 14, color: "#7A746C", padding: "1.5rem 0" }}>No questions generated for this section.</p>;

  return (
    <>
      {sections.map((s) =>
        s.qs?.length ? (
          <div key={s.label}>
            <div className="sec-label">{s.label}</div>
            {s.qs.map((q, i) => (
              <QuestionCard
                key={i}
                q={q}
                id={`${pid}-${s.label.replace(/\W/g, "")}-${i}`}
                co={co}
                role={role}
              />
            ))}
          </div>
        ) : null
      )}
    </>
  );
}

/* ── Main page ────────────────────────────────────────── */
export default function Home() {
  const [screen, setScreen] = useState<Screen>("setup");
  const [activeTab, setActiveTab] = useState<TabKey>("B");
  const [loadStep, setLoadStep] = useState(STEPS[0]);
  const [error, setError] = useState("");

  const [co, setCo] = useState("");
  const [role, setRole] = useState("");
  const [ind, setInd] = useState("");
  const [jd, setJd] = useState("");

  const [imgB64, setImgB64] = useState<string | null>(null);
  const [imgMime, setImgMime] = useState<string | null>(null);
  const [imgName, setImgName] = useState("");

  const [bank, setBank] = useState<QuestionBank | null>(null);
  const [resultTitle, setResultTitle] = useState("");
  const [resultSub, setResultSub] = useState("");

  const fileRef = useRef<HTMLInputElement>(null);

  /* ── Image handling ─────────────────────────────────── */
  function handleImg(e: React.ChangeEvent<HTMLInputElement>) {
    const f = e.target.files?.[0];
    if (!f) return;
    if (f.size > 5 * 1024 * 1024) {
      alert("Image must be under 5MB");
      return;
    }
    const reader = new FileReader();
    reader.onload = (ev) => {
      const result = ev.target?.result as string;
      setImgB64(result.split(",")[1]);
      setImgMime(f.type);
      setImgName(f.name);
    };
    reader.readAsDataURL(f);
  }

  function clearImg() {
    setImgB64(null);
    setImgMime(null);
    setImgName("");
    if (fileRef.current) fileRef.current.value = "";
  }

  /* ── Generate ───────────────────────────────────────── */
  async function go() {
    setError("");

    if (!co.trim() || !role.trim() || !ind.trim()) {
      setError("Please fill in company, role, and industry.");
      return;
    }

    setResultTitle(`${co} — ${role}`);
    setResultSub(`${ind} · AI-researched question bank`);
    setScreen("loading");

    let mi = 0;
    setLoadStep(STEPS[0]);
    const ticker = setInterval(() => {
      mi = Math.min(mi + 1, STEPS.length - 1);
      setLoadStep(STEPS[mi]);
    }, 2800);

    try {
      const res = await fetch("/api/generate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          co: co.trim(),
          role: role.trim(),
          ind: ind.trim(),
          jd: jd.trim(),
          imgB64,
          imgMime,
        }),
      });

      clearInterval(ticker);

      const data = await res.json();

      if (!res.ok || data.error) {
        throw new Error(data.error || "Failed to generate questions.");
      }

      setBank(data);
      setActiveTab("B");
      setScreen("results");
    } catch (err: unknown) {
      clearInterval(ticker);
      setError(err instanceof Error ? err.message : "Unexpected error.");
      setScreen("setup");
    }
  }

  function goBack() {
    setScreen("setup");
    setBank(null);
    setError("");
  }

  /* ── Render ─────────────────────────────────────────── */
  return (
    <div className="page">
      <div className="wordmark">
        Prep<span>IQ</span>
      </div>

      {/* ══ SETUP ══════════════════════════════════════════ */}
      {screen === "setup" && (
        <div>
          <div className="setup-hero">
            <h1>
              Your <em>researched</em>
              <br />
              interview question bank
            </h1>
            <p>
              Enter the company, role, and industry. PrepIQ uses AI to surface
              what they actually ask — behavioral, case, and general — bucketed
              by likelihood.
            </p>
          </div>

          <div className="card">
            <div className="field">
              <label>Company</label>
              <input
                type="text"
                value={co}
                onChange={(e) => setCo(e.target.value)}
                placeholder="e.g. PepsiCo, Nike, Adobe, McKinsey"
                onKeyDown={(e) => {
                  if (e.key === "Enter")
                    (document.getElementById("iRole") as HTMLInputElement)?.focus();
                }}
              />
            </div>

            <div className="row2">
              <div className="field">
                <label>Role / job title</label>
                <input
                  id="iRole"
                  type="text"
                  value={role}
                  onChange={(e) => setRole(e.target.value)}
                  placeholder="e.g. Brand Management Intern"
                  onKeyDown={(e) => {
                    if (e.key === "Enter")
                      (document.getElementById("iInd") as HTMLInputElement)?.focus();
                  }}
                />
              </div>
              <div className="field">
                <label>Industry</label>
                <input
                  id="iInd"
                  type="text"
                  value={ind}
                  onChange={(e) => setInd(e.target.value)}
                  placeholder="e.g. CPG, Tech, Consulting"
                  onKeyDown={(e) => {
                    if (e.key === "Enter") go();
                  }}
                />
              </div>
            </div>

            <div className="divider" />

            <div className="field">
              <label>Job description — optional, paste for higher accuracy</label>
              <textarea
                value={jd}
                onChange={(e) => setJd(e.target.value)}
                placeholder="Paste the job posting text here..."
              />
            </div>

            <div className="field">
              <label>Job posting screenshot — optional</label>
              {!imgB64 ? (
                <div className="upload-area">
                  <input
                    type="file"
                    accept="image/*"
                    ref={fileRef}
                    onChange={handleImg}
                  />
                  <div className="up-icon">📎</div>
                  <strong>Drop image or click to upload</strong>
                  <p>PNG, JPG, WEBP up to 5MB</p>
                </div>
              ) : (
                <div className="img-attached show">
                  <span>✓</span>
                  <span>{imgName}</span>
                  <button onClick={clearImg} aria-label="Remove image">
                    ×
                  </button>
                </div>
              )}
            </div>

            <button className="gen-btn" onClick={go}>
              Generate question bank →
            </button>

            {error && (
              <div className="err-msg">
                <strong>Error:</strong> {error}
              </div>
            )}
          </div>
        </div>
      )}

      {/* ══ LOADING ════════════════════════════════════════ */}
      {screen === "loading" && (
        <div className="loading-wrap">
          <div className="spinner-ring" />
          <div>
            <h2>Researching your interview</h2>
            <p>
              Analyzing company culture, values, Glassdoor signals, and
              role-specific competencies.
            </p>
          </div>
          <p className="load-step">{loadStep}</p>
        </div>
      )}

      {/* ══ RESULTS ════════════════════════════════════════ */}
      {screen === "results" && bank && (
        <div>
          <div className="res-header">
            <div>
              <h2>{resultTitle}</h2>
              <p>{resultSub}</p>
            </div>
            <button className="new-search-btn" onClick={goBack}>
              ← New search
            </button>
          </div>

          <div className="legend">
            <div className="leg-item">
              <div className="leg-dot green" />
              Almost certain to ask
            </div>
            <div className="leg-item">
              <div className="leg-dot blue" />
              Very likely
            </div>
            <div className="leg-item">
              <div className="leg-dot gray" />
              Good to know
            </div>
          </div>

          <div className="tabs">
            {(
              [
                { key: "B" as TabKey, label: "Behavioral" },
                { key: "C" as TabKey, label: "Case / technical" },
                { key: "G" as TabKey, label: "General" },
              ] as const
            ).map(({ key, label }) => (
              <button
                key={key}
                className={`tab-btn${activeTab === key ? " active" : ""}`}
                onClick={() => setActiveTab(key)}
              >
                {label}
              </button>
            ))}
          </div>

          {activeTab === "B" && (
            <Panel bucket={bank.behavioral} pid="pB" co={co} role={role} />
          )}
          {activeTab === "C" && (
            <Panel bucket={bank.cases} pid="pC" co={co} role={role} />
          )}
          {activeTab === "G" && (
            <Panel bucket={bank.general} pid="pG" co={co} role={role} />
          )}
        </div>
      )}
    </div>
  );
}
