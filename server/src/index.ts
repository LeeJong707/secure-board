import express from "express";
import session from "express-session";
import cookieParser from "cookie-parser";
import multer from "multer";
import "dotenv/config";
import { authRouter } from "./routes/auth.js";
import { postRouter } from "./routes/posts.js";
import { commentRouter } from "./routes/comments.js";
import { adminRouter } from "./routes/admin.js";
import { fileRouter } from "./routes/files.js";
import { requireCsrf } from "./csrf.js";

const app = express();

app.use(express.json());
app.use(express.urlencoded({extended: true}));
app.use(cookieParser());

app.use((req, _res, next) => {
  console.log(`[${new Date().toISOString()}] ${req.method}`);
  next();
});

const sessionSecret = process.env.SESSION_SECRET;
if (!sessionSecret) {
  throw new Error("SESSION_SECRET is required");
}
app.use(session({
  secret: sessionSecret,
  resave: false,
  saveUninitialized: true,
  cookie: {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production"
  }
}));

app.get("/api/health", (_req, res) => {
  res.json({ ok: true });
});

app.use("/api", requireCsrf);

app.use("/api/auth", authRouter);
app.use("/api/posts/:postId/comments", commentRouter);
app.use("/api/posts", postRouter);
app.use("/api/admin", adminRouter);
app.use("/api/files", fileRouter);

app.use((err: any, _req: express.Request, res: express.Response, _next: express.NextFunction) => {
    if (err instanceof multer.MulterError && err.code === "LIMIT_FILE_SIZE") {
    res.status(413).json({ message: "File size exceeds 5 MB" });
    return;
  }
  if (err instanceof Error && err.message === "INVALID_TYPE") {
  res.status(400).json({ message: "Unsupported file extension" });
  return;
}
  console.error("request_failed");
  res.status(500).json({
  message: "Internal server error"
});
});

app.listen(Number(process.env.PORT ?? 3001), () => {
  console.log(`server started: http://localhost:${process.env.PORT ?? 3001}`);
});
