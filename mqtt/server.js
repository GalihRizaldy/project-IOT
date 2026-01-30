const express = require('express');
const http = require('http');
const socketIo = require('socket.io');
const path = require('path');
const connectMqtt = require('./mqtt-handler');
const db = require('./database');

const app = express();
const server = http.createServer(app);
const io = socketIo(server);

const PORT = process.env.PORT || 3000;

app.use(express.static(path.join(__dirname, 'public')));
app.use(express.json());

// API to get historical data
app.get('/api/history', (req, res) => {
    db.all("SELECT * FROM sensor_logs ORDER BY timestamp DESC LIMIT 20", [], (err, rows) => {
        if (err) {
            res.status(400).json({ "error": err.message });
            return;
        }
        res.json({
            "message": "success",
            "data": rows
        });
    });
});

io.on('connection', (socket) => {
    console.log('New client connected');
    socket.on('disconnect', () => {
        console.log('Client disconnected');
    });
});

// Start MQTT
connectMqtt(io);

server.listen(PORT, () => {
    console.log(`Server running on port ${PORT}`);
});
