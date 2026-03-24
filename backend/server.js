const express = require('express');
const cors = require('cors');
const pool = require('./db');

const app = express();
const PORT = 3000;

app.use(express.json());
app.use(cors());

// TEST
app.get('/', (req, res) => {
    res.send('Metro Backend Running');
});

// GET STATIONS
app.get('/stations', async (req, res) => {
    try {
        const result = await pool.query('SELECT * FROM stations');
        res.json(result.rows);
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

// CHECK PASSENGER EXISTS (for frontend validation)
app.get('/api/passengers/:id', async (req, res) => {
    try {
        const id = parseInt(req.params.id);

        if (!Number.isInteger(id) || id <= 0) {
            return res.status(400).json({ error: 'Invalid ID' });
        }
        const result = await pool.query(
            'SELECT passenger_id FROM passengers WHERE passenger_id = $1',
            [id]
        );

        if (result.rowCount === 0) {
            return res.status(404).json({ exists: false });
        }

        res.json({ exists: true });

    } catch (error) {
        res.status(500).json({ error: 'Validation failed' });
    }
});

// ISSUE TICKET
// ISSUE TICKET
app.post('/api/tickets/issue', async (req, res) => {
    try {
        const { 
            passenger_id, 
            entry_station, 
            exit_station, 
            full_name, 
            phone_number, 
            email 
        } = req.body;

        // ✅ Validation
        if (!passenger_id || !entry_station || !exit_station) {
            return res.status(400).json({ error: 'Missing required fields' });
        }

        // ✅ Insert / Update passenger
        await pool.query(
            `INSERT INTO passengers (passenger_id, full_name, phone_number, email)
             VALUES ($1, $2, $3, $4)
             ON CONFLICT (passenger_id) DO UPDATE
             SET full_name = EXCLUDED.full_name,
                 phone_number = EXCLUDED.phone_number,
                 email = EXCLUDED.email`,
            [
                passenger_id,
                full_name || 'Guest User',
                phone_number || null,
                email || null
            ]
        );

        // ✅ SIMPLE FARE LOGIC (can improve later)
        const fare = 20;

        // ✅ Insert ticket
        const result = await pool.query(
            `INSERT INTO tickets 
             (passenger_id, entry_station_id, exit_station_id, valid_until)
             VALUES ($1, $2, $3, NOW() + INTERVAL '2 hours')
             RETURNING ticket_id`,
            [passenger_id, entry_station, exit_station]
        );

        // ✅ GET TRAIN LINE
        const line = await pool.query(
            `SELECT ml.line_name
             FROM connections c
             JOIN metro_lines ml ON c.line_id = ml.line_id
             WHERE c.station_id = $1
             LIMIT 1`,
            [entry_station]
        );

        // ✅ GET ARRIVAL TIME
        const schedule = await pool.query(
            `SELECT arrival_time
             FROM train_schedule
             WHERE station_id = $1
             LIMIT 1`,
            [entry_station]
        );

        // ✅ FINAL RESPONSE
        res.json({
            message: 'Ticket Issued Successfully',
            ticket_id: result.rows[0].ticket_id,
            fare: fare,
            line: line.rows[0]?.line_name || 'N/A',
            arrival_time: schedule.rows[0]?.arrival_time || 'N/A'
        });

    } catch (error) {
        console.error(error);
        res.status(500).json({ error: 'Failed to issue ticket' });
    }
});

// MAKE PAYMENT
// MAKE PAYMENT
app.post('/api/tickets/pay', async (req, res) => {
    try {
        const { ticket_id, payment_method } = req.body;

        // 🔹 ADD THIS BLOCK HERE
        const t = await pool.query(
            'SELECT status FROM tickets WHERE ticket_id = $1',
            [ticket_id]
        );

        if (t.rowCount === 0) {
            return res.status(404).json({ error: 'Ticket not found' });
        }

        if (t.rows[0].status !== 'ACTIVE') {
            return res.status(400).json({ error: 'Ticket not active' });
        }
        // 🔹 END OF BLOCK

        // 🔹 EXISTING INSERT
        const result = await pool.query(
            'INSERT INTO payments (ticket_id, payment_method) VALUES ($1, $2) RETURNING *',
            [ticket_id, payment_method || 'CARD']
        );

        res.json({
            message: 'Payment Successful',
            data: result.rows[0]
        });

    } catch (error) {
        console.error(error);
        res.status(500).json({ error: 'Payment failed' });
    }
});

// EXIT (USE TICKET)
app.post('/api/tickets/exit', async (req, res) => {
    try {
        const { ticket_id, exit_station_id } = req.body;

        const result = await pool.query(
            `UPDATE tickets 
             SET status = 'USED', exit_station_id = $2 
             WHERE ticket_id = $1 
             RETURNING *`,
            [ticket_id, exit_station_id]
        );

        if (result.rowCount === 0) {
            return res.status(404).json({ error: 'Ticket not found' });
        }

        res.json({
            message: 'Exit Successful',
            data: result.rows[0]
        });

    } catch (error) {
        res.status(403).json({
            error: error.message
        });
    }
});

// CANCEL
app.post('/api/tickets/cancel', async (req, res) => {
    try {
        const { ticket_id } = req.body;

        const result = await pool.query(
            `UPDATE tickets 
             SET status = 'CANCELLED' 
             WHERE ticket_id = $1 
             RETURNING *`,
            [ticket_id]
        );

        if (result.rowCount === 0) {
            return res.status(404).json({ error: 'Ticket not found' });
        }

        res.json({
            message: 'Ticket Cancelled',
            data: result.rows[0]
        });

    } catch (error) {
        res.status(500).json({ error: 'Cancel failed' });
    }
});

app.listen(PORT, () => {
    console.log(`🚇 Metro Server running at http://localhost:${PORT}`);
});