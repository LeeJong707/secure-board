import { Router } from "express";
import multer from "multer";
import path from "node:path";
import fs from "node:fs";
import { pool } from "../db/pool.js";
import { positiveId } from "../validation.js";
import { requireLogin } from "../requireLogin.js";
import { randomUUID } from "node:crypto";

export const fileRouter = Router();

const uploadDir = path.join(process.cwd(), "uploads");
fs.mkdirSync(uploadDir, { recursive: true });

const ALLOWED = new Set([".jpg", ".jpeg", ".png", ".gif", ".pdf", ".txt"]);
const upload = multer({
  storage: multer.diskStorage({
    destination: (_req, _file, cb) => {
      fs.mkdirSync(uploadDir, { recursive: true });
      cb(null, uploadDir);
    },
    filename: (_req, file, cb) => {
      // 브라우저가 보낸 한글 파일명이 깨지지 않도록 UTF-8로 다시 읽음
      file.originalname = Buffer.from(file.originalname, "latin1").toString("utf8");
      const ext = path.extname(file.originalname).toLowerCase();
cb(null, `${randomUUID()}${ext}`);
    }
  }),
    limits: { fileSize: 5 * 1024 * 1024 },
  fileFilter: (_req, file, cb) => {
    const ext = path.extname(file.originalname).toLowerCase();
    if (!ALLOWED.has(ext)) return cb(new Error("INVALID_TYPE"));
    cb(null, true);
  }
});

fileRouter.post("/upload", requireLogin, upload.single("file"), async (req, res) => {
  const user = req.session.user as any;
  const file = req.file;
  if (!file) return res.status(400).json({ message: "no file" });

  const postId = positiveId(req.body?.postId);
  if (postId === null) {
    return res.status(400).json({ message: "postId must be a positive integer" });
  }

  await pool.execute(
    `INSERT INTO attachments(post_id, user_id, original_name, stored_name, mime_type, size)
     VALUES (?, ?, ?, ?, ?, ?)`,
    [postId, user?.id ?? 1, file.originalname, file.filename, file.mimetype, file.size]
  );
  res.json({ message: "uploaded" });
});

fileRouter.get("/:id", requireLogin, async (req, res) => {
  const id = positiveId(req.params.id);
  if (id === null) {
    return res.status(400).json({ message: "id must be a positive integer" });
  }

  // 실제로 존재하는 글에 첨부된 파일만 내려준다 (R14-6)
  const [rows]: any = await pool.execute(
    `SELECT a.stored_name, a.original_name
     FROM attachments a JOIN posts p ON p.id = a.post_id
     WHERE a.id = ?`,
    [id]
  );
  if (rows.length === 0) {
    return res.status(404).json({ message: "file not found" });
  }

  // DB 값이라도 업로드 폴더 밖을 가리키면 거부한다 (R14-5)
  const target = path.resolve(uploadDir, rows[0].stored_name);
  if (!target.startsWith(uploadDir + path.sep)) {
    return res.status(404).json({ message: "file not found" });
  }

  // 브라우저가 열지 않고 저장하도록 한다 (R14-7)
  res.set("X-Content-Type-Options", "nosniff");
  res.download(target, rows[0].original_name, err => {
    if (err && !res.headersSent) {
      res.status(404).json({ message: "file not found" });
    }
  });
});
