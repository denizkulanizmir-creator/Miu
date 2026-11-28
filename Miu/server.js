// Miu — anonim konuşma platformu
require("dotenv").config();
const express = require("express");
const cors = require("cors");
const mysql = require("mysql2/promise");
const { spawn } = require("child_process");
const crypto = require("crypto");
const path = require("path");

const app = express();
app.use(cors());
app.use(express.json({ limit: "1mb" }));
app.use(express.static(path.join(__dirname, "public")));

const pool = mysql.createPool({
  host: process.env.DB_HOST || "localhost",
  user: process.env.DB_USER || "root",
  password: process.env.DB_PASSWORD || "",
  database: process.env.DB_NAME || "miu",
  waitForConnections: true,
  connectionLimit: 10,
  charset: "utf8mb4",
});

const SALT = process.env.SALT || "miu-default-salt";

function ipHash(req) {
  const ip =
    (req.headers["x-forwarded-for"] || "").toString().split(",")[0].trim() ||
    req.socket.remoteAddress ||
    "0.0.0.0";
  return crypto.createHash("sha256").update(ip + SALT).digest("hex");
}

// Metin motoru
function runProcessor(text) {
  return new Promise((resolve, reject) => {
    const py = process.env.PYTHON_PATH || "python3";
    const script = path.join(__dirname, "python", "filter_engine.py");
    const child = spawn(py, [script], { stdio: ["pipe", "pipe", "pipe"] });

    let out = "";
    let err = "";
    child.stdout.on("data", (d) => (out += d.toString("utf8")));
    child.stderr.on("data", (d) => (err += d.toString("utf8")));
    child.on("close", (code) => {
      if (code !== 0) return reject(new Error(err || "python error"));
      try {
        resolve(JSON.parse(out));
      } catch (e) {
        reject(e);
      }
    });
    child.stdin.write(JSON.stringify({ text }));
    child.stdin.end();
  });
}

// Metin işleme endpoint (arayüzde kullanılmıyor, dahili)
app.post("/api/process", async (req, res) => {
  const { text } = req.body || {};
  if (typeof text !== "string" || !text.trim()) {
    return res.status(400).json({ error: "text gerekli" });
  }
  try {
    const result = await runProcessor(text);
    await pool.query(
      "INSERT INTO logs (input_text, output_text, matches_count) VALUES (?, ?, ?)",
      [text, result.output, result.matches]
    );
    res.json(result);
  } catch (e) {
    console.error(e);
    res.status(500).json({ error: "işlem hatası", detail: e.message });
  }
});

// Konular
app.get("/api/threads", async (_req, res) => {
  try {
    const [rows] = await pool.query(
      `SELECT t.id, t.title, t.created_at, t.bumped_at,
              (SELECT COUNT(*) FROM posts p WHERE p.thread_id = t.id) AS reply_count,
              (SELECT p.content FROM posts p WHERE p.thread_id = t.id AND p.is_op = 1 LIMIT 1) AS op_preview
       FROM threads t
       WHERE t.is_locked = 0
       ORDER BY t.bumped_at DESC
       LIMIT 100`
    );
    res.json(rows);
  } catch (e) {
    res.status(500).json({ error: e.message });
  }
});

app.get("/api/threads/:id", async (req, res) => {
  try {
    const [threads] = await pool.query("SELECT * FROM threads WHERE id = ?", [req.params.id]);
    if (!threads.length) return res.status(404).json({ error: "konu yok" });
    const [posts] = await pool.query(
      "SELECT id, is_op, author_name, content, image_url, created_at FROM posts WHERE thread_id = ? ORDER BY id ASC",
      [req.params.id]
    );
    res.json({ thread: threads[0], posts });
  } catch (e) {
    res.status(500).json({ error: e.message });
  }
});

app.post("/api/threads", async (req, res) => {
  const { title, content, image_url, author_name } = req.body || {};
  if (typeof content !== "string" || !content.trim()) {
    return res.status(400).json({ error: "içerik gerekli" });
  }
  try {
    const processed = await runProcessor(content);
    const [t] = await pool.query(
      "INSERT INTO threads (title) VALUES (?)",
      [(title || "").toString().slice(0, 200) || null]
    );
    const [p] = await pool.query(
      `INSERT INTO posts (thread_id, is_op, author_name, content, content_original, image_url, ip_hash)
       VALUES (?, 1, ?, ?, ?, ?, ?)`,
      [
        t.insertId,
        (author_name || "Anonim").toString().slice(0, 40),
        processed.output,
        content,
        image_url || null,
        ipHash(req),
      ]
    );
    res.json({ thread_id: t.insertId, post_id: p.insertId });
  } catch (e) {
    res.status(500).json({ error: e.message });
  }
});

app.post("/api/threads/:id/reply", async (req, res) => {
  const { content, image_url, author_name } = req.body || {};
  if (typeof content !== "string" || !content.trim()) {
    return res.status(400).json({ error: "içerik gerekli" });
  }
  try {
    const processed = await runProcessor(content);
    const [p] = await pool.query(
      `INSERT INTO posts (thread_id, is_op, author_name, content, content_original, image_url, ip_hash)
       VALUES (?, 0, ?, ?, ?, ?, ?)`,
      [
        req.params.id,
        (author_name || "Anonim").toString().slice(0, 40),
        processed.output,
        content,
        image_url || null,
        ipHash(req),
      ]
    );
    await pool.query("UPDATE threads SET bumped_at = NOW() WHERE id = ?", [req.params.id]);
    res.json({ post_id: p.insertId });
  } catch (e) {
    res.status(500).json({ error: e.message });
  }
});

// Sözlük
app.get("/api/words", async (_req, res) => {
  try {
    const [rows] = await pool.query(
      "SELECT id, word, language, severity FROM filters ORDER BY language, word"
    );
    res.json(rows);
  } catch (e) {
    res.status(500).json({ error: e.message });
  }
});

app.post("/api/words", async (req, res) => {
  const { word, language = "xx", severity = 1 } = req.body || {};
  if (!word) return res.status(400).json({ error: "word gerekli" });
  try {
    await pool.query(
      "INSERT IGNORE INTO filters (word, language, severity) VALUES (?, ?, ?)",
      [word, language, severity]
    );
    res.json({ ok: true });
  } catch (e) {
    res.status(500).json({ error: e.message });
  }
});

const PORT = process.env.PORT || 3000;
app.listen(PORT, () => {
  console.log(`🐾 Miu çalışıyor: http://localhost:${PORT}`);
});