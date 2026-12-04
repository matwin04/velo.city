import postgres from "postgres";
import dotenv from "dotenv";
dotenv.config();
const sql = postgres(process.env.DB_POSTGRES_URL_NO_SSL);

async function setupDB() {
    console.log("Starting DB...");
    try {
        await sql`
        CREATE TABLE IF NOT EXISTS Systems (
                country_code TEXT,
                name TEXT,
                location TEXT,
                system_id TEXT PRIMARY KEY,
                url TEXT,
                auto_discovery_url TEXT,
                supported_versions TEXT,
                authentication_info_url TEXT,
                authentication_type TEXT,
                authentication_parameter_name TEXT,
                metro_code TEXT
        )
        `;
        await sql`
            CREATE TABLE IF NOT EXISTS users (
                id SERIAL PRIMARY KEY,
                username TEXT UNIQUE NOT NULL,
                email TEXT UNIQUE NOT NULL,
                password_hash TEXT NOT NULL,
                created_at TIMESTAMPTZ DEFAULT now()
            )
        `;
        await sql`
            CREATE TABLE IF NOT EXISTS links (
                id SERIAL PRIMARY KEY,
                title TEXT NOT NULL,
                url TEXT NOT NULL,
                icon TEXT,
                created_at TIMESTAMPTZ DEFAULT now()
            )
        `;
        await sql`
            CREATE TABLE IF NOT EXISTS articles (
                id SERIAL PRIMARY KEY,
                title TEXT NOT NULL,
                url TEXT NOT NULL,
                icon TEXT,
                publisher TEXT,
                created_at TIMESTAMPTZ DEFAULT now()
            )
        `;
        await sql`
            CREATE TABLE IF NOT EXISTS chatposts (
                id SERIAL PRIMARY KEY,
                user_id INTEGER REFERENCES users(id) ON DELETE CASCADE,
                content TEXT NOT NULL,
                created_at TIMESTAMPTZ DEFAULT now()
            )
        `;
        await sql`
            CREATE TABLE IF NOT EXISTS contact_messages (
                id SERIAL PRIMARY KEY,
                name TEXT NOT NULL,
                email TEXT NOT NULL,
                message TEXT NOT NULL,
                created_at TIMESTAMPTZ DEFAULT now()
            )
        `;
        console.log("Database ready");
    } catch (err) {
        console.error(err);
    }
}
export { sql, setupDB };