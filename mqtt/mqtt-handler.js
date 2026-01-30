const mqtt = require('mqtt');
const db = require('./database');

const mqttOptions = {
    host: '18.140.238.101',
    port: 1883,
    username: 'user_iot',
    password: 'rizaldy123',
};

const connectMqtt = (io) => {
    const client = mqtt.connect(`mqtt://${mqttOptions.host}:${mqttOptions.port}`, {
        username: mqttOptions.username,
        password: mqttOptions.password
    });

    client.on('connect', () => {
        console.log('Connected to MQTT Broker');
        io.emit('mqtt_status', { status: 'connected' }); // Emit connected status
        client.subscribe('vps/sensor/data', (err) => {
            if (!err) {
                console.log('Subscribed to vps/sensor/data');
            }
        });
    });

    client.on('offline', () => {
        console.log('MQTT Broker Offline');
        io.emit('mqtt_status', { status: 'disconnected' });
    });

    client.on('reconnect', () => {
        console.log('Reconnecting to MQTT Broker...');
    });

    client.on('message', (topic, message) => {
        if (topic === 'vps/sensor/data') {
            try {
                const data = JSON.parse(message.toString());
                // Data format from Arduino: {"temp":..., "hum":..., "dist":..., "rssi":...}
                
                // Fallback for RSSI if old format
                const rssi = data.rssi !== undefined ? data.rssi : 0; 

                // Save to DB
                const query = `INSERT INTO sensor_logs (temperature, humidity, distance, rssi) VALUES (?, ?, ?, ?)`;
                db.run(query, [data.temp, data.hum, data.dist, rssi], function(err) {
                    if (err) {
                        return console.error(err.message);
                    }
                    console.log(`Data saved: Temp=${data.temp}, Hum=${data.hum}, Dist=${data.dist}, RSSI=${rssi}`);
                });

                // Emit to Frontend
                io.emit('sensor_data', { ...data, rssi });

            } catch (e) {
                console.error('Error parsing MQTT message:', e);
            }
        }
    });

    return client;
};

module.exports = connectMqtt;
