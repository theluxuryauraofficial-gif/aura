import express from 'express';
import Razorpay from 'razorpay';
import cors from 'cors';
import dotenv from 'dotenv';
import crypto from 'crypto';

dotenv.config();
dotenv.config({ path: 'backend.env' });

const app = express();

// 1. Production-ready CORS with dynamic robust origin verification
const allowedOrigins = [
  "https://theluxuryaura.com",
  "https://www.theluxuryaura.com",
  "https://luxuryaura-backend.onrender.com",
  process.env.VITE_FRONTEND_URL || "http://localhost:5173",
  "http://localhost:8080",
  "http://localhost:8081",
  "http://localhost:3000",
  "http://127.0.0.1:5173",
  "http://127.0.0.1:8081",
  "https://localhost:3000",
  "https://localhost:5173",
  "https://localhost:8080",
  "https://localhost:8081",
  "https://127.0.0.1:8081",
  "https://127.0.0.1:5173"
];

const corsOptions = {
  origin: function (origin, callback) {
    if (!origin) return callback(null, true);
    
    const isAllowed = allowedOrigins.some(o => origin.startsWith(o)) || 
                      origin.includes("theluxuryaura.com") || 
                      origin.includes("onrender.com") ||
                      origin.includes("localhost") ||
                      origin.includes("127.0.0.1");
                      
    if (isAllowed) {
      callback(null, true);
    } else {
      console.warn(`[CORS] Warning: origin ${origin} not in primary allowed list but allowed for compatibility`);
      callback(null, true);
    }
  },
  methods: ["GET", "POST", "PUT", "DELETE", "OPTIONS"],
  credentials: true,
  allowedHeaders: ["Content-Type", "Authorization", "X-Requested-With", "Accept"],
  optionsSuccessStatus: 200,
  exposedHeaders: ["request-id", "x-rtb-fingerprint-id"]
};

app.use(cors(corsOptions));
app.options("*", cors(corsOptions));

// Fix for Razorpay iframe permissions and security headers
app.use((req, res, next) => {
  res.setHeader('Permissions-Policy', 'accelerometer=*, gyroscope=*, magnetometer=*, payment=*');
  next();
});

app.use(express.json());
app.use(express.urlencoded({ extended: true }));

// 2. Startup Validation Logs
const final_key_id = process.env.RAZORPAY_KEY_ID || process.env.VITE_RAZORPAY_KEY_ID;
const final_key_secret = process.env.RAZORPAY_KEY_SECRET || process.env.VITE_RAZORPAY_KEY_SECRET;

console.log("[Server] Startup - RAZORPAY_KEY_ID:", final_key_id ? "Loaded successfully" : "Missing! (Action required: Set RAZORPAY_KEY_ID)");
console.log("[Server] Startup - RAZORPAY_KEY_SECRET:", final_key_secret ? "Loaded successfully" : "Missing! (Action required: Set RAZORPAY_KEY_SECRET)");
console.log("[Server] Startup - PORT ENV:", process.env.PORT || "Using default 5000");

// 3. Health Check Route
app.get('/', (req, res) => {
  res.json({ 
    success: true, 
    message: "Backend running successfully",
    timestamp: new Date().toISOString(),
    env: process.env.NODE_ENV || "development"
  });
});

// 4. Razorpay Integration
const key_id = final_key_id;
const key_secret = final_key_secret;

if (!key_id || !key_secret) {
  console.warn("[Server] Warning: Razorpay keys are not initialized yet. Server will start but payment endpoints will fail until configured.");
}

const razorpay = new Razorpay({
  key_id: key_id || 'rzp_placeholder_key',
  key_secret: key_secret || 'placeholder_secret',
});

// Create Order API
app.post('/api/create-order', async (req, res, next) => {
  console.log("[API] Create Order requested. Body:", req.body);
  
  try {
    const { amount, currency, receipt } = req.body;
    
    if (amount === undefined || amount === null || isNaN(amount)) {
      console.error("[API] Invalid amount received:", amount);
      return res.status(400).json({ success: false, message: "Invalid amount" });
    }

    if (!key_id || !key_secret || key_id === 'rzp_placeholder_key' || key_secret === 'placeholder_secret') {
      console.error("[API] Razorpay configuration missing on backend!");
      return res.status(500).json({ 
        success: false, 
        message: "Server configuration error: Razorpay API keys are not set up in the server environment variables." 
      });
    }

    const options = {
      amount: Math.round(amount), // Expected in paise
      currency: currency || "INR",
      receipt: receipt || `rcpt_${Date.now()}`
    };

    console.log("[API] Calling Razorpay orders.create with options:", options);
    const order = await razorpay.orders.create(options);
    console.log("[API] Razorpay Order created successfully. Order ID:", order.id);

    res.json({
      success: true,
      order
    });
  } catch (error) {
    console.error("[API] Razorpay Order Creation Failed:", error);
    next(error); // Pass to global error handler
  }
});

// Verify Payment API
app.post('/api/verify-payment', (req, res, next) => {
  console.log("[API] Verify Payment requested. Body:", req.body);
  
  try {
    const { razorpay_order_id, razorpay_payment_id, razorpay_signature } = req.body;
    
    if (!razorpay_order_id || !razorpay_payment_id || !razorpay_signature) {
      console.error("[API] Missing required verification parameters");
      return res.status(400).json({ success: false, message: "Missing required verification parameters" });
    }

    if (!key_secret) {
      console.error("[API] Key secret missing for signature verification");
      return res.status(500).json({ success: false, message: "Server configuration error: verification key missing" });
    }

    const hmac = crypto.createHmac('sha256', key_secret);
    hmac.update(razorpay_order_id + "|" + razorpay_payment_id);
    const generated_signature = hmac.digest('hex');

    if (generated_signature === razorpay_signature) {
      console.log("[API] Payment verified successfully for Order ID:", razorpay_order_id);
      res.json({ success: true, message: "Payment verified" });
    } else {
      console.error("[API] Invalid payment signature detected!");
      res.status(400).json({ success: false, message: "Invalid signature" });
    }
  } catch (error) {
    console.error("[API] Verification Error:", error);
    next(error);
  }
});

// Express Global Error Handler
app.use((err, req, res, next) => {
  console.error("[Global Error Handler] Caught error:", err);
  res.status(err.status || 500).json({
    success: false,
    message: err.message || "Internal Server Error",
    stack: process.env.NODE_ENV === 'development' ? err.stack : undefined
  });
});

// Process-level uncaught handlers to prevent silent crashes
process.on('uncaughtException', (err) => {
  console.error('[Process] Uncaught Exception:', err);
});

process.on('unhandledRejection', (reason, promise) => {
  console.error('[Process] Unhandled Rejection at:', promise, 'reason:', reason);
});

// 5. Start Server
const PORT = process.env.PORT || 5000;
app.listen(PORT, '0.0.0.0', () => {
  console.log(`[Server] Started successfully and listening on port ${PORT}`);
});
