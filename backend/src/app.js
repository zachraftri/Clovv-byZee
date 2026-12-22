import "dotenv/config";
import cookieParser from "cookie-parser";
import cors from "cors";
import express from "express";
import { optionalAuth } from "../middleware/auth.js";
import { errorHandler, notFound } from "../middleware/errorHandler.js";
import { trustedOrigin } from "../middleware/trustedOrigin.js";
import apiRoutes from "../routes/index.js";
import { HttpError } from "../utils/httpError.js";

const app = express();
const allowedOrigins = (process.env.FRONTEND_ORIGINS || "http://localhost:8443")
  .split(",")
  .map((origin) => origin.trim())
  .filter(Boolean);

if (process.env.TRUST_PROXY) app.set("trust proxy", Number(process.env.TRUST_PROXY));
app.disable("x-powered-by");
app.use(cors({
  origin(origin, callback) {
    if (!origin || allowedOrigins.includes(origin)) return callback(null, true);
    return callback(new HttpError(403, "Origin tidak diizinkan."));
  },
  credentials: true,
  allowedHeaders: ["Content-Type", "Accept", "X-Requested-With"],
  methods: ["GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"],
}));
app.use(express.json({ limit: "100kb" }));
app.use(cookieParser());
app.use(trustedOrigin);
app.get("/health", (req, res) => res.json({ status: "ok" }));
app.use("/api/nexora", optionalAuth, apiRoutes);
app.use(notFound);
app.use(errorHandler);

export default app;
