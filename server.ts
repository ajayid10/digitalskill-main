import express from "express";
import { createServer as createViteServer } from "vite";
import path from "path";
import fs from "fs";
import bcrypt from "bcryptjs";
import jwt from "jsonwebtoken";
import mysql from "mysql2/promise";
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

async function startServer() {
  const app = express();
  const PORT = 4000;
  const SECRET = process.env.JWT_SECRET || "supersecuresecret";

  // RDS Connection Pool (MySQL)
  let pool: any = null;
  let useRDS = false;

  if (process.env.DB_USER && process.env.DB_HOST) {
    const useSSL = process.env.DB_SSL !== "false";
    const sslConfig = useSSL ? {
      rejectUnauthorized: true,
      ca: fs.readFileSync(path.join(__dirname, "global-bundle.pem"))
    } : undefined;

    pool = mysql.createPool({
      host: process.env.DB_HOST,
      port: parseInt(process.env.DB_PORT || "3306"),
      user: process.env.DB_USER,
      password: process.env.DB_PASSWORD,
      database: process.env.DB_NAME,
      ssl: sslConfig,
      waitForConnections: true,
      connectionLimit: 5,
      queueLimit: 0,
      connectTimeout: 10000 // Increased timeout for SSL
    });
    useRDS = true;
  }

  // Initialize Database Tables
  const initDb = async () => {
    if (!useRDS) {
      console.log("RDS not configured, using in-memory storage.");
      return;
    }
    try {
      // Test connection
      console.log(`Attempting to connect to RDS at ${process.env.DB_HOST}:${process.env.DB_PORT || "3306"}...`);
      const conn = await pool.getConnection();
      console.log("Successfully connected to RDS.");
      conn.release();

      await pool.query(`
        CREATE TABLE IF NOT EXISTS users (
          id INT AUTO_INCREMENT PRIMARY KEY,
          name TEXT NOT NULL,
          email VARCHAR(255) UNIQUE NOT NULL,
          password TEXT NOT NULL,
          role TEXT
        )
      `);
      // ... rest of tables ...
      await pool.query(`
        CREATE TABLE IF NOT EXISTS progress (
          email VARCHAR(255) PRIMARY KEY,
          completed_lessons JSON
        )
      `);
      await pool.query(`
        CREATE TABLE IF NOT EXISTS typing_scores (
          id INT AUTO_INCREMENT PRIMARY KEY,
          email VARCHAR(255) NOT NULL,
          wpm INTEGER NOT NULL,
          accuracy INTEGER NOT NULL,
          created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
        )
      `);
      await pool.query(`
        CREATE TABLE IF NOT EXISTS generated_videos (
          id INT AUTO_INCREMENT PRIMARY KEY,
          email VARCHAR(255) NOT NULL,
          lesson_id TEXT NOT NULL,
          video_url TEXT NOT NULL,
          created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
        )
      `);
      console.log("RDS Tables initialized successfully.");
    } catch (err: any) {
      console.error("RDS Initialization Error:", err);
      if (err.code === 'ETIMEDOUT') {
        console.error("Troubleshooting Tip: This ETIMEDOUT error usually means the database is unreachable.");
        console.error("1. Ensure your RDS instance is 'Publicly Accessible' in the AWS Console.");
        console.error("2. Check your AWS Security Group to allow inbound traffic on port 3306 from 0.0.0.0/0 (or the app's IP).");
        console.error(`3. Verify that DB_HOST (${process.env.DB_HOST}) and DB_PORT (${process.env.DB_PORT || "3306"}) are correct.`);
      }
      console.log("Falling back to in-memory storage due to connection failure.");
      useRDS = false;
    }
  };
  await initDb();

  app.use(express.json());

  /* Health Check */
  app.get("/api/health", async (req, res) => {
    const debug: any = {
      timestamp: new Date().toISOString(),
      env: {
        hasHost: !!process.env.DB_HOST,
        hasUser: !!process.env.DB_USER,
        hasPass: !!process.env.DB_PASSWORD,
        hasName: !!process.env.DB_NAME,
        port: process.env.DB_PORT || "3306",
        ssl: process.env.DB_SSL !== "false"
      }
    };

    if (!useRDS) {
      return res.json({ status: "ok", mode: "in-memory", debug });
    }

    try {
      const start = Date.now();
      const [rows]: any = await pool.query("SELECT 1 as ok");
      res.json({ 
        status: "ok", 
        mode: "rds", 
        latency: `${Date.now() - start}ms`,
        db: rows[0].ok === 1,
        debug
      });
    } catch (err: any) {
      console.error("Health Check Failed:", err);
      res.status(500).json({ 
        status: "error", 
        mode: "rds", 
        message: err.message,
        code: err.code,
        errno: err.errno,
        syscall: err.syscall,
        debug,
        tip: err.code === 'ETIMEDOUT' 
          ? "The connection timed out. This is almost always an AWS Security Group issue. Ensure port 3306 is open to 0.0.0.0/0 in the RDS Security Group." 
          : "Check your database credentials and SSL configuration."
      });
    }
  });

  /* Persistence (demo storage) */
  const STORAGE_FILE = path.join(__dirname, "storage.json");

  let users: any[] = [];
  let progress: Record<string, string[]> = {};
  let generatedVideos: any[] = [];
  let typingScores: any[] = [];

  const loadStorage = () => {
    if (!fs.existsSync(STORAGE_FILE)) return;
    try {
      const raw = fs.readFileSync(STORAGE_FILE, "utf-8");
      const data = JSON.parse(raw);
      const rawUsers = Array.isArray(data.users) ? data.users : [];
      const userMap = new Map<string, any>();
      for (const user of rawUsers) {
        if (user && typeof user.email === "string") {
          const normalizedEmail = user.email.trim().toLowerCase();
          userMap.set(normalizedEmail, { ...user, email: normalizedEmail });
        }
      }
      users = Array.from(userMap.values());
      if (users.length !== rawUsers.length) {
        saveStorage();
      }
      progress = data.progress && typeof data.progress === "object" ? data.progress : {};
      generatedVideos = Array.isArray(data.generatedVideos) ? data.generatedVideos : [];
      typingScores = Array.isArray(data.typingScores) ? data.typingScores : [];
    } catch (err: any) {
      console.error("Failed to load storage.json:", err.message);
    }
  };

  const saveStorage = () => {
    try {
      fs.writeFileSync(STORAGE_FILE, JSON.stringify({ users, progress, generatedVideos, typingScores }, null, 2), "utf-8");
    } catch (err: any) {
      console.error("Failed to save storage.json:", err.message);
    }
  };

  loadStorage();

  /* Signup */
  app.post("/api/signup", async (req, res) => {
    const { name, email, password } = req.body;
    if (!name || !email || !password) {
      return res.status(400).json({ message: "Missing fields" });
    }
    const normalizedEmail = email.trim().toLowerCase();
    const hash = await bcrypt.hash(password, 10);
    
    if (useRDS) {
      try {
        await pool.query(
          "INSERT INTO users (name, email, password) VALUES (?, ?, ?)",
          [name, normalizedEmail, hash]
        );
        return res.json({ message: "Account created" });
      } catch (err: any) {
        console.error("Signup DB Error:", err);
        if (err.code === 'ER_DUP_ENTRY') return res.status(400).json({ message: "Email already exists" });
        return res.status(500).json({ message: `Database error: ${err.message || 'Unknown error'}` });
      }
    }

    if (users.some((u) => u.email === normalizedEmail)) {
      return res.status(400).json({ message: "Email already exists" });
    }

    users.push({ name, email: normalizedEmail, password: hash, role: "student" });
    saveStorage();
    res.json({ message: "Account created (In-memory)" });
  });

  /* Login */
  app.post("/api/login", async (req, res) => {
    const { email, password } = req.body;
    if (!email || !password) {
      return res.status(400).json({ message: "Missing email or password" });
    }

    const normalizedEmail = email.trim().toLowerCase();
    let user;
    let valid = false;

    try {
      if (useRDS) {
        const [rows]: any = await pool.query("SELECT * FROM users WHERE LOWER(email) = ?", [normalizedEmail]);
        for (const candidate of rows) {
          if (candidate && candidate.password && await bcrypt.compare(password, candidate.password)) {
            user = candidate;
            valid = true;
            break;
          }
        }
      } else {
        const candidates = users.filter((u) => u.email === normalizedEmail);
        for (const candidate of candidates) {
          if (await bcrypt.compare(password, candidate.password)) {
            user = candidate;
            valid = true;
            break;
          }
        }
      }

      if (!user || !valid) return res.status(401).json({ message: "Invalid credentials" });

      const token = jwt.sign({ email: normalizedEmail, name: user.name }, SECRET);
      res.json({ token, name: user.name, email: user.email });
    } catch (err: any) {
      console.error("Login DB Error:", err);
      res.status(500).json({ message: `Database error: ${err.message}` });
    }
  });

  /* Save progress */
  app.post("/api/progress", async (req, res) => {
    const { email, completedLessons } = req.body;
    if (!email || !Array.isArray(completedLessons)) {
      return res.status(400).json({ message: "Invalid data" });
    }

    try {
      if (useRDS) {
        await pool.query(
          "INSERT INTO progress (email, completed_lessons) VALUES (?, ?) ON DUPLICATE KEY UPDATE completed_lessons = ?",
          [email, JSON.stringify(completedLessons), JSON.stringify(completedLessons)]
        );
      } else {
        progress[email] = completedLessons;
        saveStorage();
      }
      res.json({ message: "Progress saved" });
    } catch (err: any) {
      console.error("Progress Save Error:", err);
      res.status(500).json({ message: "Database error" });
    }
  });

  /* Get progress */
  app.get("/api/progress/:email", async (req, res) => {
    const { email } = req.params;
    
    try {
      if (useRDS) {
        const [rows]: any = await pool.query("SELECT completed_lessons FROM progress WHERE email = ?", [email]);
        let lessons = rows[0]?.completed_lessons || [];
        if (typeof lessons === 'string') lessons = JSON.parse(lessons);
        return res.json({ completedLessons: lessons });
      }
      res.json({ completedLessons: progress[email] || [] });
    } catch (err: any) {
      console.error("Progress Get Error:", err);
      res.json({ completedLessons: [] });
    }
  });

  /* Save Generated Video */
  app.post("/api/save-video", async (req, res) => {
    const { email, lessonId, videoUrl } = req.body;
    if (!email || !lessonId || !videoUrl) return res.status(400).json({ message: "Missing data" });

    try {
      if (useRDS) {
        await pool.query(
          "INSERT INTO generated_videos (email, lesson_id, video_url) VALUES (?, ?, ?)",
          [email, lessonId, videoUrl]
        );
        return res.json({ message: "Video saved to RDS" });
      }
      generatedVideos.push({ id: generatedVideos.length + 1, email, lesson_id: lessonId, video_url: videoUrl, created_at: new Date().toISOString() });
      saveStorage();
      res.json({ message: "Video saved (In-memory)" });
    } catch (err: any) {
      console.error("Video Save Error:", err);
      res.status(500).json({ message: "Database error" });
    }
  });

  /* Get Saved Videos */
  app.get("/api/videos/:email", async (req, res) => {
    const { email } = req.params;
    try {
      if (useRDS) {
        const [rows]: any = await pool.query("SELECT * FROM generated_videos WHERE email = ? ORDER BY created_at DESC", [email]);
        return res.json({ videos: rows });
      }
      res.json({ videos: generatedVideos.filter((video) => video.email === email).sort((a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime()) });
    } catch (err: any) {
      console.error("Videos Get Error:", err);
      res.json({ videos: [] });
    }
  });

  /* Save Typing Score */
  app.post("/api/typing-score", async (req, res) => {
    const { email, wpm, accuracy } = req.body;
    if (!email || wpm === undefined || accuracy === undefined) {
      return res.status(400).json({ message: "Missing data" });
    }

    try {
      if (useRDS) {
        await pool.query(
          "INSERT INTO typing_scores (email, wpm, accuracy) VALUES (?, ?, ?)",
          [email, wpm, accuracy]
        );
        return res.json({ message: "Score saved to RDS" });
      }
      typingScores.push({ id: typingScores.length + 1, email, wpm, accuracy, created_at: new Date().toISOString() });
      saveStorage();
      res.json({ message: "Score saved (In-memory)" });
    } catch (err: any) {
      console.error("Typing Score Save Error:", err);
      res.status(500).json({ message: "Database error" });
    }
  });

  /* Get Typing Scores */
  app.get("/api/typing-scores/:email", async (req, res) => {
    const { email } = req.params;
    try {
      if (useRDS) {
        const [rows]: any = await pool.query("SELECT * FROM typing_scores WHERE email = ? ORDER BY wpm DESC LIMIT 5", [email]);
        return res.json({ scores: rows });
      }
      res.json({ scores: typingScores.filter((score) => score.email === email).sort((a, b) => b.wpm - a.wpm).slice(0, 5) });
    } catch (err: any) {
      console.error("Typing Scores Get Error:", err);
      res.json({ scores: [] });
    }
  });

  // Global error handler for Express
  app.use((err: any, req: any, res: any, next: any) => {
    console.error("Unhandled request error:", err);
    if (res.headersSent) {
      return next(err);
    }
    res.status(500).json({ message: "Internal server error" });
  });

  // Vite middleware for development
  if (process.env.NODE_ENV !== "production") {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: "spa",
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.join(process.cwd(), "dist");
    app.use(express.static(distPath));
    app.get("*", (req, res) => {
      res.sendFile(path.join(distPath, "index.html"));
    });
  }

  const tryListen = async (port: number, attempts = 0): Promise<number> => {
    return new Promise((resolve, reject) => {
      const server = app.listen(port, "0.0.0.0", () => {
        console.log(`Server running on http://localhost:${port}`);
        resolve(port);
      });

      server.on("error", (err: any) => {
        if (err.code === "EADDRINUSE" && attempts < 5) {
          console.warn(`Port ${port} is already in use. Trying port ${port + 1}...`);
          server.close(() => {
            tryListen(port + 1, attempts + 1).then(resolve).catch(reject);
          });
        } else {
          reject(err);
        }
      });
    });
  };

  await tryListen(PORT);
}

process.on('unhandledRejection', (reason, promise) => {
  console.error('Unhandled Rejection at:', promise, 'reason:', reason);
});

process.on('uncaughtException', (err) => {
  console.error('Uncaught Exception:', err);
});

process.on('SIGINT', () => {
  console.log('Gracefully shutting down from SIGINT');
  process.exit(0);
});

process.on('SIGTERM', () => {
  console.log('Gracefully shutting down from SIGTERM');
  process.exit(0);
});

startServer().catch((err) => {
  console.error("Failed to start server:", err);
  process.exit(1);
});
