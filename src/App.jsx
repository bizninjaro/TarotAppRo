import React, { useEffect, useMemo, useState } from "react";
import { allCardImages } from "./data/cards";
import { generatePreview, generateFullReading } from "./utils/reading";
import { exportElementToPDF } from "./utils/pdf";

const API_BASE = import.meta.env.VITE_API_BASE || "http://localhost:4242";
const BACK_IMG = "/cards/back.jpg";

const LS_LAST = "tarot_last_reading_v1";
const LS_CHECKOUT = "tarot_checkout_payload";

/* =======================
   HELPERS
======================= */
function shuffle(array) {
  const a = [...array];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

function getQueryParam(name) {
  const url = new URL(window.location.href);
  return url.searchParams.get(name);
}

function clearUrlToHome() {
  window.history.replaceState({}, "", "/");
}

function formatDateDDMMYYYY(date = new Date()) {
  const dd = String(date.getDate()).padStart(2, "0");
  const mm = String(date.getMonth() + 1).padStart(2, "0");
  const yyyy = date.getFullYear();
  return `${dd}-${mm}-${yyyy}`;
}

function nowISO() {
  return new Date().toISOString();
}

function saveJSON(key, value) {
  localStorage.setItem(key, JSON.stringify(value));
}

function loadJSON(key) {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return null;
    return JSON.parse(raw);
  } catch {
    return null;
  }
}

function clearKey(key) {
  localStorage.removeItem(key);
}

/* =======================
   APP
======================= */
export default function App() {
  const deck = useMemo(() => allCardImages(), []);
  const [picked, setPicked] = useState([]);
  const [stage, setStage] = useState("pick"); // pick | preview | paywall | success | cancel | full

  const [question, setQuestion] = useState("");
  const [preview, setPreview] = useState(null);
  const [full, setFull] = useState(null);

  // payment UI
  const [payError, setPayError] = useState("");
  const [isVerifying, setIsVerifying] = useState(false);
  const [isPaying, setIsPaying] = useState(false);

  // pdf UI
  const [isExportingPdf, setIsExportingPdf] = useState(false);
  const [pdfError, setPdfError] = useState("");

  // persist UI
  const [hasLast, setHasLast] = useState(false);

  const pickedIds = useMemo(() => new Set(picked.map((c) => c.id)), [picked]);

  /* =======================
     LOAD LAST READING
======================= */
  useEffect(() => {
    const last = loadJSON(LS_LAST);
    setHasLast(!!last?.full && !!last?.picked?.length);
  }, []);

  /* =======================
     ROUTING SIMPLE (success/cancel)
======================= */
  useEffect(() => {
    const path = window.location.pathname;
    if (path === "/success") setStage("success");
    else if (path === "/cancel") setStage("cancel");
  }, []);

  /* =======================
     AUTO UNLOCK ON SUCCESS
======================= */
  useEffect(() => {
    const run = async () => {
      if (stage !== "success") return;

      const session_id = getQueryParam("session_id");
      if (!session_id) {
        setPayError("Lipsește session_id în URL (success).");
        return;
      }

      setIsVerifying(true);
      setPayError("");

      const payload = loadJSON(LS_CHECKOUT);
      if (payload?.picked?.length) setPicked(payload.picked);
      if (payload?.question) setQuestion(payload.question);

      try {
        const resp = await fetch(
          `${API_BASE}/verify-session?session_id=${encodeURIComponent(session_id)}`
        );
        const data = await resp.json();
        if (!resp.ok) throw new Error(data?.error || "Eroare la verificare");

        if (data?.isPaid) {
          const pickedToUse = payload?.picked?.length ? payload.picked : picked;
          const qToUse = payload?.question || question || "";

          const pv = generatePreview(pickedToUse);
          const fr = generateFullReading(pickedToUse, qToUse);

          setPreview(pv);
          setFull(fr);
          setStage("full");

          saveJSON(LS_LAST, {
            savedAt: nowISO(),
            picked: pickedToUse,
            question: qToUse,
            preview: pv,
            full: fr,
          });
          setHasLast(true);

          clearKey(LS_CHECKOUT);
          clearUrlToHome();
        } else {
          setPayError(
            `Plata nu este confirmată încă. payment_status=${data?.payment_status || "?"}`
          );
        }
      } catch (err) {
        setPayError(`Nu am putut verifica plata: ${err?.message || "eroare"}`);
      } finally {
        setIsVerifying(false);
        setIsPaying(false);
      }
    };

    run();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [stage]);

  /* =======================
     ACTIONS
======================= */
  const togglePick = (card) => {
    if (stage !== "pick") return;

    if (pickedIds.has(card.id)) {
      setPicked((prev) => prev.filter((c) => c.id !== card.id));
      return;
    }

    if (picked.length >= 7) return;
    setPicked((prev) => [...prev, card]);
  };

  const random7 = () => {
    if (stage !== "pick") return;
    setPicked(shuffle(deck).slice(0, 7));
  };

  const goPreview = () => {
    if (picked.length !== 7) return;
    const pv = generatePreview(picked);
    setPreview(pv);
    setStage("preview");
  };

  const goPaywall = () => {
    setPayError("");
    setIsPaying(false);
    setStage("paywall");
  };

  const resetAll = () => {
    setPicked([]);
    setStage("pick");
    setQuestion("");
    setPreview(null);
    setFull(null);
    setPayError("");
    setIsVerifying(false);
    setIsPaying(false);
    setIsExportingPdf(false);
    setPdfError("");
    clearUrlToHome();
  };

  const continueLastReading = () => {
    const last = loadJSON(LS_LAST);
    if (!last?.full || !last?.picked?.length) return;

    setPicked(last.picked);
    setQuestion(last.question || "");
    setPreview(last.preview || generatePreview(last.picked));
    setFull(last.full);
    setStage("full");
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  /* =======================
     STRIPE PAY (redirect by session.url)
======================= */
  const payWithStripe = async () => {
    setPayError("");

    if (!question.trim()) {
      setPayError("Scrie întrebarea ta înainte de plată.");
      return;
    }

    setIsPaying(true);

    try {
      saveJSON(LS_CHECKOUT, { picked, question: question.trim() });

      const resp = await fetch(`${API_BASE}/create-checkout-session`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ question: question.trim() }),
      });

      const data = await resp.json();
      if (!resp.ok) throw new Error(data?.error || "Eroare server");
      if (!data?.url) throw new Error("Nu am primit URL Stripe");

      window.location.href = data.url;
    } catch (err) {
      console.error(err);
      setPayError(`Nu am putut porni plata: ${err?.message || "eroare"}`);
      setIsPaying(false);
    }
  };

  /* =======================
     WhatsApp + PDF
======================= */
  const shareWhatsApp = () => {
    const title = "Citire Tarot";
    const date = formatDateDDMMYYYY(new Date()).replaceAll("-", "/");
    const cardsLine = picked.map((c) => c.title).join(", ");
    const q = question?.trim() ? question.trim() : "-";

    const msg =
      `${title} (${date})\n` +
      `Întrebare: ${q}\n` +
      `Cărți: ${cardsLine}\n\n` +
      `— trimis din aplicația Tarot`;

    const text = encodeURIComponent(msg);
    window.open(`https://wa.me/?text=${text}`, "_blank");
  };

  const savePDF = async () => {
    setPdfError("");

    try {
      setIsExportingPdf(true);

      const date = formatDateDDMMYYYY(new Date());
      const filename = `tarot-reading-${date}.pdf`;

      await exportElementToPDF({
        elementId: "pdf-area",
        filename,
        marginMm: 10,
      });
    } catch (e) {
      console.error(e);
      setPdfError("Nu am putut genera PDF-ul. Încearcă din nou.");
    } finally {
      setIsExportingPdf(false);
    }
  };

  /* =======================
     UI
======================= */
  return (
    <div style={ui.page}>
      <header style={ui.header}>
        <div>
          <div style={ui.title}>Tarot</div>
          <div style={ui.subTitle}>
            {stage === "pick" && `Alege 7 cărți (${picked.length}/7)`}
            {stage === "preview" && "Preview (gratuit)"}
            {stage === "paywall" && "Citire completă (10 lei)"}
            {stage === "success" && "Verific plată..."}
            {stage === "cancel" && "Plată anulată"}
            {stage === "full" && "Citire completă"}
          </div>
        </div>

        <div style={{ display: "flex", gap: 10, flexWrap: "wrap" }}>
          {stage === "pick" && (
            <>
              <button style={ui.btn(false)} onClick={random7}>Random 7</button>
              <button style={ui.btn(picked.length !== 7)} disabled={picked.length !== 7} onClick={goPreview}>
                Continuă
              </button>
              {hasLast && (
                <button style={ui.btn(false)} onClick={continueLastReading}>
                  Continuă ultima citire
                </button>
              )}
            </>
          )}

          {stage !== "pick" && (
            <>
              <button style={ui.btn(false)} onClick={resetAll}>Reîncepe</button>

              {stage === "full" && (
                <>
                  <button style={ui.btn(false)} onClick={shareWhatsApp}>WhatsApp</button>
                  <button style={ui.btn(isExportingPdf)} onClick={savePDF} disabled={isExportingPdf}>
                    {isExportingPdf ? "Generez PDF..." : "Salvează PDF"}
                  </button>
                </>
              )}
            </>
          )}
        </div>
      </header>

      <main style={ui.content}>
        {/* PICK */}
        {stage === "pick" && (
          <div style={ui.grid}>
            {deck.map((card) => {
              const selected = pickedIds.has(card.id);
              const disabled = !selected && picked.length >= 7;

              return (
                <button
                  key={card.id}
                  onClick={() => !disabled && togglePick(card)}
                  disabled={disabled}
                  style={{
                    ...ui.card,
                    border: selected ? "2px solid #00ffb3" : "1px solid rgba(255,255,255,0.14)",
                    opacity: disabled ? 0.4 : 1,
                  }}
                  title={card.title}
                >
                  <img
                    src={selected ? card.img : BACK_IMG}
                    alt={card.title}
                    style={ui.cardImg}
                    loading="lazy"
                  />
                  <div style={ui.cardTitle}>{selected ? card.title : ""}</div>
                </button>
              );
            })}
          </div>
        )}

        {/* PREVIEW */}
        {stage === "preview" && preview && (
          <div style={ui.box}>
            <div style={ui.boxTitle}>{preview.headline}</div>

            <div style={ui.lineWrap}>
              <div style={ui.line}>
                {picked.map((c, i) => (
                  <div key={c.id} style={ui.lineItem}>
                    <div style={ui.lineIndex}>#{i + 1}</div>
                    <img src={c.img} alt={c.title} style={ui.lineImg} />
                    <div style={ui.lineTitle}>{c.title}</div>
                  </div>
                ))}
              </div>
            </div>

            <ul style={{ marginTop: 12, lineHeight: 1.6 }}>
              {preview.bullets.map((b, i) => (
                <li key={i}>{b}</li>
              ))}
            </ul>

            <button style={ui.btn(false)} onClick={goPaywall}>
              Deblochează citirea completă (10 lei)
            </button>
          </div>
        )}

        {/* PAYWALL */}
        {stage === "paywall" && (
          <div style={ui.box}>
            <div style={ui.boxTitle}>Citire completă (10 lei)</div>

            <div style={ui.lineWrap}>
              <div style={ui.line}>
                {picked.map((c, i) => (
                  <div key={c.id} style={ui.lineItem}>
                    <div style={ui.lineIndex}>#{i + 1}</div>
                    <img src={c.img} alt={c.title} style={ui.lineImg} />
                    <div style={ui.lineTitle}>{c.title}</div>
                  </div>
                ))}
              </div>
            </div>

            <div style={{ marginTop: 12, opacity: 0.9 }}>
              Scrie întrebarea ta (1 propoziție). Apoi plătești și se deblochează automat.
            </div>

            <input
              value={question}
              onChange={(e) => setQuestion(e.target.value)}
              placeholder="Ex: Ce ar trebui să fac în următoarele 30 de zile?"
              style={ui.input}
            />

            {payError && <div style={ui.error}>{payError}</div>}

            <div style={{ display: "flex", gap: 10, flexWrap: "wrap", marginTop: 12 }}>
              <button style={ui.btn(false)} onClick={() => setStage("preview")} disabled={isPaying}>
                Înapoi
              </button>
              <button style={ui.btn(isPaying || !question.trim())} disabled={isPaying || !question.trim()} onClick={payWithStripe}>
                {isPaying ? "Se deschide Stripe..." : "Plătește 10 lei"}
              </button>
            </div>
          </div>
        )}

        {/* SUCCESS VERIFY */}
        {stage === "success" && (
          <div style={ui.box}>
            <div style={ui.boxTitle}>Verific plată...</div>
            <div style={{ marginTop: 10, opacity: 0.85 }}>
              {isVerifying ? "Așteaptă 1–2 secunde..." : "Verificare finalizată."}
            </div>
            {payError && <div style={ui.error}>{payError}</div>}
            <div style={{ marginTop: 12 }}>
              <button style={ui.btn(false)} onClick={resetAll}>Înapoi</button>
            </div>
          </div>
        )}

        {/* CANCEL */}
        {stage === "cancel" && (
          <div style={ui.box}>
            <div style={ui.boxTitle}>Plata a fost anulată</div>
            <div style={{ marginTop: 10, opacity: 0.85 }}>
              Poți încerca din nou oricând.
            </div>
            <div style={{ marginTop: 12 }}>
              <button style={ui.btn(false)} onClick={resetAll}>Înapoi</button>
            </div>
          </div>
        )}

        {/* FULL */}
        {stage === "full" && full && (
          <>
            {pdfError && <div style={{ ...ui.error, marginBottom: 12 }}>{pdfError}</div>}

            {/* ECRAN: poți păstra ce vrei aici (spread sau alt layout).
               Eu nu schimb experiența ta; PDF-ul se face din containerul ascuns de mai jos. */}
            <div style={ui.box}>
              <div style={ui.boxTitle}>{full.headline}</div>
              <div style={{ marginTop: 8, opacity: 0.9 }}>
                Întrebare: <strong>{full.question || "-"}</strong>
              </div>

              <div style={ui.lineWrap}>
                <div style={ui.line}>
                  {picked.map((c, i) => (
                    <div key={c.id} style={ui.lineItem}>
                      <div style={ui.lineIndex}>#{i + 1}</div>
                      <img src={c.img} alt={c.title} style={ui.lineImg} />
                      <div style={ui.lineTitle}>{c.title}</div>
                    </div>
                  ))}
                </div>
              </div>

              <div style={{ marginTop: 14 }}>
                {full.items.map((it, idx) => (
                  <div key={idx} style={ui.readItem}>
                    <div style={{ fontWeight: 900 }}>
                      {idx + 1}. {it.pos}
                    </div>
                    <div style={{ opacity: 0.85, marginTop: 4 }}>{it.card}</div>
                    <div style={{ marginTop: 8, lineHeight: 1.6 }}>{it.text}</div>
                  </div>
                ))}
              </div>

              <div style={ui.closing}>
                <strong>{full.closing}</strong>
              </div>
            </div>

            {/* PDF-ONLY container (ASCUNS): layout simplu, ca prima versiune */}
            <div
              id="pdf-area"
              style={{
                position: "absolute",
                left: "-99999px",
                top: 0,
                width: "980px",
                padding: "16px",
                borderRadius: "18px",
                border: "1px solid rgba(255,255,255,0.14)",
                background: "rgba(255,255,255,0.04)",
                color: "white",
              }}
            >
              <div style={{ fontSize: 18, fontWeight: 900 }}>Citire Tarot</div>
              <div style={{ opacity: 0.9, marginTop: 6 }}>
                Data: <strong>{formatDateDDMMYYYY(new Date()).replaceAll("-", "/")}</strong>
              </div>
              <div style={{ opacity: 0.9, marginTop: 6 }}>
                Întrebare: <strong>{full.question || "-"}</strong>
              </div>

              <div style={{ marginTop: 14, overflowX: "hidden" }}>
                <div style={{ display: "flex", gap: 10, flexWrap: "wrap" }}>
                  {picked.map((c, i) => (
                    <div
                      key={c.id}
                      style={{
                        width: 170,
                        borderRadius: 14,
                        border: "1px solid rgba(255,255,255,0.12)",
                        background: "rgba(0,0,0,0.25)",
                        padding: 10,
                        textAlign: "center",
                      }}
                    >
                      <div style={{ opacity: 0.7, fontSize: 12 }}>#{i + 1}</div>
                      <img
                        src={c.img}
                        alt={c.title}
                        style={{ width: "100%", height: 220, objectFit: "cover", borderRadius: 12, display: "block" }}
                      />
                      <div style={{ marginTop: 8, fontSize: 12, opacity: 0.92 }}>{c.title}</div>
                    </div>
                  ))}
                </div>
              </div>

              <div style={{ marginTop: 14 }}>
                {full.items.map((it, idx) => (
                  <div
                    key={idx}
                    style={{
                      marginTop: 12,
                      padding: 12,
                      borderRadius: 14,
                      border: "1px solid rgba(255,255,255,0.10)",
                      background: "rgba(0,0,0,0.22)",
                    }}
                  >
                    <div style={{ fontWeight: 900 }}>
                      {idx + 1}. {it.pos}
                    </div>
                    <div style={{ opacity: 0.85, marginTop: 4 }}>{it.card}</div>
                    <div style={{ marginTop: 8, lineHeight: 1.6 }}>{it.text}</div>
                  </div>
                ))}
              </div>

              <div style={{ marginTop: 14, paddingTop: 14, borderTop: "1px solid rgba(255,255,255,0.12)", lineHeight: 1.6 }}>
                <strong>{full.closing}</strong>
              </div>
            </div>
          </>
        )}
      </main>
    </div>
  );
}

/* =======================
   STYLES
======================= */
const ui = {
  page: { minHeight: "100vh", width: "100vw", background: "#0b0b10", color: "white" },
  header: {
    padding: "16px 20px",
    display: "flex",
    justifyContent: "space-between",
    alignItems: "center",
    gap: 12,
    flexWrap: "wrap",
    borderBottom: "1px solid rgba(255,255,255,0.10)",
    position: "sticky",
    top: 0,
    backdropFilter: "blur(10px)",
    background: "rgba(11,11,16,0.78)",
    zIndex: 10,
  },
  title: { fontSize: 32, fontWeight: 900 },
  subTitle: { opacity: 0.8, marginTop: 4 },

  content: { padding: "18px 20px 30px", width: "100%" },

  grid: {
    display: "grid",
    gap: 14,
    gridTemplateColumns: "repeat(auto-fit, minmax(260px, 1fr))",
    alignItems: "start",
  },

  card: {
    borderRadius: 16,
    overflow: "hidden",
    background: "rgba(255,255,255,0.05)",
    padding: 10,
    textAlign: "left",
  },
  cardImg: { width: "100%", height: 340, objectFit: "cover", borderRadius: 14, display: "block" },
  cardTitle: { marginTop: 8, fontSize: 12, opacity: 0.9, textAlign: "center" },

  box: {
    border: "1px solid rgba(255,255,255,0.14)",
    background: "rgba(255,255,255,0.04)",
    borderRadius: 18,
    padding: 16,
    maxWidth: 1100,
  },
  boxTitle: { fontSize: 18, fontWeight: 900 },

  lineWrap: { marginTop: 14, overflowX: "auto", paddingBottom: 6 },
  line: { display: "flex", gap: 12, alignItems: "flex-start", width: "max-content" },
  lineItem: {
    width: 160,
    textAlign: "center",
    borderRadius: 14,
    border: "1px solid rgba(255,255,255,0.12)",
    background: "rgba(0,0,0,0.25)",
    padding: 10,
  },
  lineIndex: { opacity: 0.7, fontSize: 12, marginBottom: 6 },
  lineImg: { width: "100%", height: 220, objectFit: "cover", borderRadius: 12, display: "block" },
  lineTitle: { marginTop: 8, fontSize: 12, opacity: 0.92 },

  input: {
    width: "100%",
    marginTop: 12,
    padding: 12,
    borderRadius: 12,
    background: "rgba(0,0,0,0.35)",
    border: "1px solid rgba(255,255,255,0.14)",
    color: "white",
    outline: "none",
  },

  error: { marginTop: 12, color: "#ff6b6b", fontWeight: 800 },

  readItem: {
    marginTop: 12,
    padding: 12,
    borderRadius: 14,
    border: "1px solid rgba(255,255,255,0.10)",
    background: "rgba(0,0,0,0.22)",
  },

  closing: { marginTop: 14, paddingTop: 14, borderTop: "1px solid rgba(255,255,255,0.12)", lineHeight: 1.6 },

  btn: (disabled) => ({
    padding: "10px 14px",
    borderRadius: 12,
    border: "1px solid rgba(255,255,255,0.2)",
    background: disabled ? "rgba(255,255,255,0.06)" : "rgba(255,255,255,0.12)",
    color: "white",
    fontWeight: 800,
    cursor: disabled ? "not-allowed" : "pointer",
  }),
};
