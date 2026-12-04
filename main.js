import express from "express";
import path from "path";
import fs from "fs";
import dotenv from "dotenv";
import { engine } from "express-handlebars";
import session from 'express-session';
import { fileURLToPath } from "url";
import { sql, setupDB } from "./db.js";
import bcrypt from "bcrypt";
dotenv.config();
console.log(process.env.NODE_ENV);

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const app = express();

const VIEWS_DIR = path.join(__dirname, "views");
const PARTIALS_DIR = path.join(VIEWS_DIR, "partials");
const PUBLIC_DIR = path.join(__dirname, "public");

const PORT = process.env.PORT || 3003;

// Template engine
app.engine("html", engine({ extname: ".html", defaultLayout: false, partialsDir: PARTIALS_DIR }));
app.set("view engine", "html");
app.set("views", VIEWS_DIR);

// Middleware
app.use(express.json());
app.use(express.urlencoded({ extended: true }));
app.use("/public", express.static(PUBLIC_DIR));
app.use(
    session({
        secret: process.env.SESSION_SECRET || "thing-secret",
        resave: false,
        saveUninitialized: true,
    })
);
// Make the logged-in user available to every template
app.use((req, res, next) => {
    res.locals.user = req.session.user || null;
    next();
});

const formatDate = (d) =>
    new Date(d).toLocaleString("en-US", { dateStyle: "medium", timeStyle: "short" });

const isHttpUrl = (value) => {
    try {
        return ["http:", "https:"].includes(new URL(value).protocol);
    } catch {
        return false;
    }
};

function requireLogin(req, res, next) {
    if (!req.session.user) return res.status(401).json({ error: "Please log in first" });
    next();
}

// Routes
app.get("/", (req, res) => {
    res.render("index", { title: "VeloCity" });
});

app.get("/news", async (req, res, next) => {
    try {
        const [articles, links] = await Promise.all([
            sql`SELECT * FROM articles ORDER BY id DESC`,
            sql`SELECT * FROM links ORDER BY id ASC`,
        ]);
        res.render("news", {
            title: "News",
            articles: articles.map((a) => ({ ...a, posted: formatDate(a.created_at) })),
            links,
        });
    } catch (err) {
        next(err);
    }
});

app.get("/chat", async (req, res, next) => {
    try {
        const posts = await sql`
            SELECT c.id, c.content, c.created_at, u.username
            FROM chatposts c JOIN users u ON u.id = c.user_id
            ORDER BY c.id DESC LIMIT 100
        `;
        res.render("chat", {
            title: "Chat",
            posts: posts.map((p) => ({ ...p, posted: formatDate(p.created_at) })),
        });
    } catch (err) {
        next(err);
    }
});

app.get("/chat/:id", async (req, res, next) => {
    const id = Number.parseInt(req.params.id, 10);
    if (!Number.isInteger(id)) return res.status(404).render("404", { title: "Not found", message: "That post doesn't exist." });
    try {
        const [post] = await sql`
            SELECT c.id, c.content, c.created_at, u.username
            FROM chatposts c JOIN users u ON u.id = c.user_id
            WHERE c.id = ${id}
        `;
        if (!post) return res.status(404).render("404", { title: "Not found", message: "That post doesn't exist." });
        res.render("chatpost", { title: "Chat", post: { ...post, posted: formatDate(post.created_at) } });
    } catch (err) {
        next(err);
    }
});

app.get("/contact", (req, res) => {
    res.render("contact", { title: "Contact Us" });
});
app.get("/signup", (req, res) => {
    res.render("user/signup", { title: "Sign up" });
});
app.get("/login", (req, res) => {
    res.render("user/login", { title: "Log in" });
});
app.get("/logout", (req, res) => {
    req.session.destroy(() => res.redirect("/login"));
});

app.get("/profile/:username", async (req, res, next) => {
    try {
        const [profile] = await sql`SELECT id, username, created_at FROM users WHERE username = ${req.params.username}`;
        if (!profile) return res.status(404).render("404", { title: "Not found", message: "That user doesn't exist." });
        const posts = await sql`SELECT id, content, created_at FROM chatposts WHERE user_id = ${profile.id} ORDER BY id DESC`;
        res.render("user", {
            title: profile.username,
            profile: { username: profile.username, joined: formatDate(profile.created_at) },
            posts: posts.map((p) => ({ ...p, posted: formatDate(p.created_at) })),
        });
    } catch (err) {
        next(err);
    }
});

// API: ARTICLES
app.get(["/api/articles", "/articles"], async (req, res) => {
    try {
        res.json(await sql`SELECT * FROM articles ORDER BY id DESC`);
    } catch (err) {
        console.error(err);
        res.status(500).json({ error: "Failed to fetch articles" });
    }
});
app.post("/api/articles", requireLogin, async (req, res) => {
    const { title, url, icon, publisher } = req.body ?? {};
    if (!title || !url) return res.status(400).json({ error: "Title and URL are required" });
    if (!isHttpUrl(url)) return res.status(400).json({ error: "URL must start with http:// or https://" });
    if (icon && !isHttpUrl(icon)) return res.status(400).json({ error: "Icon must be an http(s) URL" });
    try {
        await sql`
            INSERT INTO articles (title, url, icon, publisher)
            VALUES (${title}, ${url}, ${icon || null}, ${publisher || null})
        `;
        res.status(201).json({ success: true, message: "Article added" });
    } catch (err) {
        console.error(err);
        res.status(500).json({ error: "Failed to add article" });
    }
});

// API: LINKS
app.get(["/api/links", "/links"], async (req, res) => {
    try {
        res.json(await sql`SELECT * FROM links ORDER BY id ASC`);
    } catch (err) {
        console.error(err);
        res.status(500).json({ error: "Failed to fetch links" });
    }
});
app.post("/api/links", requireLogin, async (req, res) => {
    const { title, url, icon } = req.body ?? {};
    if (!title || !url) return res.status(400).json({ error: "Title and URL are required" });
    if (!isHttpUrl(url)) return res.status(400).json({ error: "URL must start with http:// or https://" });
    try {
        await sql`INSERT INTO links (title, url, icon) VALUES (${title}, ${url}, ${icon || null})`;
        res.status(201).json({ success: true, message: "Link added" });
    } catch (err) {
        console.error(err);
        res.status(500).json({ error: "Failed to add link" });
    }
});

// API: CHAT
app.get("/api/chat", async (req, res) => {
    try {
        res.json(await sql`
            SELECT c.id, c.content, c.created_at, u.username
            FROM chatposts c JOIN users u ON u.id = c.user_id
            ORDER BY c.id DESC LIMIT 100
        `);
    } catch (err) {
        console.error(err);
        res.status(500).json({ error: "Failed to fetch chat" });
    }
});
app.post("/api/chat", requireLogin, async (req, res) => {
    const content = (req.body?.content || "").trim();
    if (!content) return res.status(400).json({ error: "Post can't be empty" });
    if (content.length > 1000) return res.status(400).json({ error: "Post is too long" });
    try {
        const [post] = await sql`
            INSERT INTO chatposts (user_id, content) VALUES (${req.session.user.id}, ${content})
            RETURNING id
        `;
        res.status(201).json({ success: true, id: post.id });
    } catch (err) {
        console.error(err);
        res.status(500).json({ error: "Failed to post" });
    }
});

// API: CONTACT
app.post("/api/contact", async (req, res) => {
    const { name, email, message } = req.body ?? {};
    if (!name || !email || !message) return res.status(400).json({ error: "All fields are required" });
    try {
        await sql`INSERT INTO contact_messages (name, email, message) VALUES (${name}, ${email}, ${message})`;
        res.status(201).json({ success: true, message: "Thanks! We'll be in touch." });
    } catch (err) {
        console.error(err);
        res.status(500).json({ error: "Failed to send message" });
    }
});

// API: USERS
app.post("/api/signup", async (req, res) => {
    const { username, email, password } = req.body ?? {};
    if (!username || !password || !email) return res.status(400).json({ error: "Username, email and password are required" });
    if (!/^[A-Za-z0-9_-]{3,30}$/.test(username)) {
        return res.status(400).json({ error: "Username must be 3-30 letters, numbers, - or _" });
    }
    if (password.length < 8) return res.status(400).json({ error: "Password must be at least 8 characters" });
    const hashedPassword = await bcrypt.hash(password, 12);
    try {
        const [user] = await sql`
            INSERT INTO users (username, email, password_hash)
            VALUES (${username}, ${email}, ${hashedPassword})
            RETURNING id, username
        `;
        req.session.user = { id: user.id, username: user.username };
        res.status(201).json({ message: "User created", username: user.username });
    } catch (err) {
        if (err.code === "23505") return res.status(400).json({ error: "That username or email is already taken" });
        console.error(err);
        res.status(500).json({ error: "Failed to create account" });
    }
});
app.post("/api/login", async (req, res) => {
    const { email, password } = req.body ?? {};
    if (!email || !password) return res.status(400).json({ error: "Missing credentials" });
    try {
        const [user] = await sql`SELECT * FROM users WHERE email = ${email}`;
        const valid = user && (await bcrypt.compare(password, user.password_hash));
        if (!valid) return res.status(401).json({ error: "Wrong email or password" });
        req.session.user = { id: user.id, username: user.username };
        res.json({ message: "Login successful", username: user.username });
    } catch (err) {
        console.error(err);
        res.status(500).json({ error: "Login failed" });
    }
});

// Errors
app.use((req, res) => {
    res.status(404).render("404", { title: "Not found", message: "That page doesn't exist." });
});
app.use((err, req, res, next) => {
    console.error(err);
    res.status(500).send("Something went wrong");
});

// Start server
await setupDB();
app.listen(PORT, () => {
    console.log(`🚀 Server running at http://localhost:${PORT}`);
});