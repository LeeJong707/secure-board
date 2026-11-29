import crypto from "node:crypto";
import type { NextFunction, Request, Response } from "express";

const SAFE_METHODS = ["GET", "HEAD", "OPTIONS"];

export function issueCsrfToken(req: Request, res: Response) {
  if (!req.session.csrfToken) {
    req.session.csrfToken = crypto.randomBytes(32).toString("hex");
  }
  res.json({ csrfToken: req.session.csrfToken });
}

function sameToken(a: string, b: string) {
  const x = Buffer.from(a);
  const y = Buffer.from(b);
  return x.length === y.length && crypto.timingSafeEqual(x, y);
}

export function requireCsrf(req: Request, res: Response, next: NextFunction) {
  if (SAFE_METHODS.includes(req.method)) return next();

  const sent = req.get("X-CSRF-Token");
  const saved = req.session.csrfToken;
  if (!sent || !saved || !sameToken(sent, saved)) {
    return res.status(403).json({ message: "CSRF 토큰이 없거나 올바르지 않습니다" });
  }
  next();
}
