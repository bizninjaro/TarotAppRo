const express = require("express");
const cors = require("cors");
const dotenv = require("dotenv");
const Stripe = require("stripe");

dotenv.config();

const app = express();

const PORT = process.env.PORT || 4242;
const CLIENT_ORIGIN = process.env.CLIENT_ORIGIN || "http://localhost:5173";

if (!process.env.STRIPE_SECRET_KEY) {
  console.error("Missing STRIPE_SECRET_KEY in server/.env");
  process.exit(1);
}

const stripe = new Stripe(process.env.STRIPE_SECRET_KEY);

// CORS + JSON (atenție: webhook folosește raw)
app.use(cors({ origin: CLIENT_ORIGIN }));

// -------------------------
// Rate limit simplu (dev)
// -------------------------
const rateState = new Map(); // ip -> {count, resetAt}
function rateLimit(req, res, next) {
  const ip = req.headers["x-forwarded-for"]?.toString()?.split(",")[0]?.trim() || req.socket.remoteAddress || "unknown";
  const now = Date.now();
  const windowMs = 60_000; // 1 min
  const max = 25;

  const entry = rateState.get(ip);
  if (!entry || entry.resetAt < now) {
    rateState.set(ip, { count: 1, resetAt: now + windowMs });
    return next();
  }

  entry.count += 1;
  if (entry.count > max) {
    return res.status(429).json({ error: "Too many requests. Try again in a minute." });
  }
  return next();
}

// JSON parser (pentru endpoints normale)
app.use(express.json());

// -------------------------
// CREATE CHECKOUT SESSION
// -------------------------
app.post("/create-checkout-session", rateLimit, async (req, res) => {
  try {
    const { question } = req.body || {};

    const session = await stripe.checkout.sessions.create({
      mode: "payment",
      payment_method_types: ["card"],
      line_items: [
        {
          price_data: {
            currency: "ron",
            product_data: {
              name: "Tarot – Citire completă",
              description: "Deblochează citirea completă pentru întrebarea ta.",
            },
            unit_amount: 1000, // 10 lei
          },
          quantity: 1,
        },
      ],
      metadata: {
        question: (question || "").slice(0, 450),
      },
      success_url: `${CLIENT_ORIGIN}/success?session_id={CHECKOUT_SESSION_ID}`,
      cancel_url: `${CLIENT_ORIGIN}/cancel`,
    });

    res.json({ id: session.id, url: session.url });
  } catch (err) {
    console.error("create-checkout-session error:", err?.message || err);
    res.status(500).json({ error: "Stripe error (create session)" });
  }
});

// -------------------------
// VERIFY SESSION
// -------------------------
app.get("/verify-session", rateLimit, async (req, res) => {
  try {
    const session_id = req.query.session_id;
    if (!session_id) return res.status(400).json({ error: "Missing session_id" });

    const session = await stripe.checkout.sessions.retrieve(session_id);

    const isPaid = session.payment_status === "paid";

    res.json({
      isPaid,
      payment_status: session.payment_status,
      status: session.status,
      metadata: session.metadata || {},
    });
  } catch (err) {
    console.error("verify-session error:", err?.message || err);
    res.status(500).json({ error: "Stripe error (verify session)" });
  }
});

// -------------------------
// WEBHOOK (opțional - recomandat pentru LIVE)
// -------------------------
// IMPORTANT: Webhook trebuie raw body, deci folosim express.raw DOAR pe ruta asta
app.post("/webhook", express.raw({ type: "application/json" }), (req, res) => {
  const sig = req.headers["stripe-signature"];
  const secret = process.env.STRIPE_WEBHOOK_SECRET;

  if (!secret) {
    // În TEST/DEV poți să nu ai webhook.
    return res.status(200).send("Webhook secret not set; ignoring.");
  }

  let event;
  try {
    event = stripe.webhooks.constructEvent(req.body, sig, secret);
  } catch (err) {
    console.error("Webhook signature verify failed:", err?.message || err);
    return res.status(400).send(`Webhook Error: ${err.message}`);
  }

  // Aici ai evenimentele utile:
  // checkout.session.completed (de obicei)
  if (event.type === "checkout.session.completed") {
    const session = event.data.object;
    console.log("✅ checkout.session.completed:", session.id, session.payment_status);
  }

  res.json({ received: true });
});

app.listen(PORT, () => {
  console.log(`Stripe server running on http://localhost:${PORT}`);
  console.log(`CLIENT_ORIGIN allowed: ${CLIENT_ORIGIN}`);
});
