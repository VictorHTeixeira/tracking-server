import express from 'express';
import bodyParser from 'body-parser';
import pkg from 'pg';
const { Pool } = pkg;

const app = express();
const pool = new Pool({
  connectionString: process.env.DATABASE_URL,
  ssl: { rejectUnauthorized: false }
});

app.use(bodyParser.json());

app.post('/events', async (req, res) => {
  try {
    const {
      session_id, event_type, timestamp, utm_source, utm_medium, utm_campaign,
      utm_content, utm_term, path, value_cents, currency
    } = req.body;

    // Grava ou atualiza sessão
    await pool.query(
      `INSERT INTO sessions (id, first_seen, last_seen, utm_source, utm_medium, utm_campaign, utm_content, utm_term)
       VALUES ($1, $2, $2, $3, $4, $5, $6, $7)
       ON CONFLICT (id) DO UPDATE SET last_seen = $2;`,
      [session_id, timestamp, utm_source, utm_medium, utm_campaign, utm_content, utm_term]
    );

    // Registra evento
    await pool.query(
      `INSERT INTO events (session_id, event_type, timestamp, path, value_cents, currency, unique_key)
       VALUES ($1, $2, $3, $4, $5, $6, md5(random()::text || clock_timestamp()::text));`,
      [session_id, event_type, timestamp, path, value_cents, currency]
    );

    // Se for compra → registra purchase
    if (event_type === 'purchase') {
      const s = await pool.query('SELECT * FROM sessions WHERE id=$1', [session_id]);
      const row = s.rows[0];
      await pool.query(
        `INSERT INTO purchases (session_id, value_cents, currency, purchased_at, utm_source, utm_medium, utm_campaign, utm_content, utm_term)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9);`,
        [session_id, value_cents, currency, timestamp, row.utm_source, row.utm_medium, row.utm_campaign, row.utm_content, row.utm_term]
      );
    }

    res.status(200).json({ ok: true });
  } catch (err) {
    console.error('Erro /events:', err);
    res.status(500).json({ error: err.message });
  }
});

const PORT = process.env.PORT || 8080;
app.listen(PORT, () => console.log('🚀 API /events ativa na porta', PORT));
