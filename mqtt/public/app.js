const socket = io();

// Element References
const els = {
    temp: document.getElementById('temp-value'),
    tempBar: document.getElementById('temp-bar'),
    hum: document.getElementById('hum-value'),
    humBar: document.getElementById('hum-bar'),
    dist: document.getElementById('dist-debug'),
    feedFill: document.getElementById('feed-fill'),
    feedPercent: document.getElementById('feed-percent'),
    feedStatus: document.getElementById('feed-status'),
    statusIndicator: document.getElementById('status-indicator'),
    statusText: document.getElementById('status-text'),
    lastUpdates: document.querySelectorAll('.last-update'),
    tableBody: document.getElementById('history-table-body'),
    wifiIcon: document.getElementById('wifi-icon'),
    rssiValue: document.getElementById('rssi-value')
};

// Chart Setup
const ctx = document.getElementById('tempHumChart').getContext('2d');
const chart = new Chart(ctx, {
    type: 'line',
    data: {
        labels: [],
        datasets: [
            {
                label: 'Suhu (°C)',
                borderColor: '#f97316', // Orange-500
                backgroundColor: 'rgba(249, 115, 22, 0.4)', // Slightly more opaque
                data: [],
                tension: 0.5, // Smoother curve
                fill: true
            },
            {
                label: 'Batas Aman (35°C)',
                borderColor: '#ef4444', // Red-500
                borderDash: [5, 5],
                pointRadius: 0,
                data: [], 
                fill: false,
                tension: 0 // Straight line
            },
            {
                label: 'Kelembaban (%)',
                borderColor: '#3b82f6', // Blue-500
                backgroundColor: 'rgba(59, 130, 246, 0.4)', // Slightly more opaque
                data: [],
                tension: 0.5, // Smoother curve
                fill: true
            }
        ]
    },
    options: {
        responsive: true,
        plugins: {
            legend: { labels: { color: '#ccc' } }
        },
        scales: {
            y: { ticks: { color: '#888' }, grid: { color: '#444' } },
            x: { ticks: { color: '#888' }, grid: { color: '#444' } }
        }
    }
});

// Configure Container Height for Feed (in cm). 
// Example: If the container is 200cm deep, user can adjust this.
const MAX_DEPTH_CM = 200; 

// Socket Events
socket.on('connect', () => {
    console.log('Connected to server');
    els.statusIndicator.classList.remove('bg-red-500');
    els.statusIndicator.classList.add('bg-green-500');
    els.statusText.innerText = 'Connected';
    
    // Request initial history
    fetchHistory();
});

socket.on('disconnect', () => {
    console.log('Disconnected');
    els.statusIndicator.classList.remove('bg-green-500');
    els.statusIndicator.classList.add('bg-red-500');
    els.statusText.innerText = 'Disconnected';
});

socket.on('mqtt_status', (data) => {
    if (data.status === 'connected') {
        els.statusIndicator.className = "w-3 h-3 bg-green-500 rounded-full";
        els.statusText.innerText = "Connected (Online)";
    } else {
        els.statusIndicator.className = "w-3 h-3 bg-red-500 rounded-full animate-pulse";
        els.statusText.innerText = "System Offline (MQTT)";
    }
});

socket.on('sensor_data', (data) => {
    updateDashboard(data);
});

function updateDashboard(data) {
    // 0. Update WiFi Signal
    const rssi = data.rssi || -100;
    els.rssiValue.innerText = `${rssi} dBm`;
    els.wifiIcon.className = "fas fa-wifi " + 
        (rssi > -60 ? "text-green-500" : 
         rssi > -70 ? "text-yellow-500" : "text-red-500");
    // 1. Update Values
    els.temp.innerText = data.temp.toFixed(1);
    els.hum.innerText = data.hum.toFixed(1);
    els.dist.innerText = data.dist;

    // 2. Visual Bars
    // Temp: assumes 0-50 range for visual
    const tempPercent = Math.min(Math.max((data.temp / 50) * 100, 0), 100);
    els.tempBar.style.width = `${tempPercent}%`;

    // Hum: 0-100 range
    els.humBar.style.width = `${data.hum}%`;

    // Feed: Calculate percentage based on distance
    // Distance 0 means full (0cm gap). Distance MAX_DEPTH_CM means empty.
    // Invert logic: 0 dist = 100% full. MAX_DEPTH dist = 0% full.
    let feedPct = 100 - ((data.dist / MAX_DEPTH_CM) * 100);
    feedPct = Math.min(Math.max(feedPct, 0), 100); // Clamp 0-100
    
    els.feedFill.style.height = `${feedPct}%`;
    els.feedPercent.innerText = Math.round(feedPct);

    // Feed Status Text
    if (feedPct < 20) {
        els.feedStatus.innerText = "Critical Low!";
        els.feedStatus.className = "text-sm mt-1 text-red-500 font-bold blink";
    } else if (feedPct < 50) {
        els.feedStatus.innerText = "Medium";
        els.feedStatus.className = "text-sm mt-1 text-yellow-500";
    } else {
        els.feedStatus.innerText = "Good";
        els.feedStatus.className = "text-sm mt-1 text-green-500";
    }

    // 3. Update Chart
    const timeLabel = new Date().toLocaleTimeString();
    addDataToChart(timeLabel, data.temp, data.hum);

    // 4. Update Time
    const now = new Date().toLocaleTimeString();
    els.lastUpdates.forEach(el => el.innerText = now);

    // 5. Add to Table
    addToTable(now, data);
}

function addDataToChart(label, temp, hum) {
    if (chart.data.labels.length > 10) {
        chart.data.labels.shift();
        chart.data.datasets[0].data.shift();
        chart.data.datasets[1].data.shift();
        chart.data.datasets[2].data.shift();
    }
    chart.data.labels.push(label);
    chart.data.datasets[0].data.push(temp);
    chart.data.datasets[1].data.push(35); // Threshold constant
    chart.data.datasets[2].data.push(hum);
    chart.update();
}

function addToTable(time, data) {
    const row = `
        <tr class="bg-gray-800 border-b border-gray-700 hover:bg-gray-750 transition">
            <td class="px-4 py-3">${time}</td>
            <td class="px-4 py-3 text-orange-400 font-medium">${data.temp.toFixed(1)}°C</td>
            <td class="px-4 py-3 text-blue-400 font-medium">${data.hum.toFixed(0)}%</td>
            <td class="px-4 py-3 text-green-400">${data.dist} </td>
        </tr>
    `;
    els.tableBody.insertAdjacentHTML('afterbegin', row);
    
    // Limit rows
    if (els.tableBody.children.length > 7) {
        els.tableBody.lastElementChild.remove();
    }
}

async function fetchHistory() {
    try {
        const res = await fetch('/api/history');
        const json = await res.json();
        if (json.data && json.data.length > 0) {
            // Reverse to show oldest first in chart
            const history = json.data.reverse();
            history.forEach(item => {
                const time = new Date(item.timestamp).toLocaleTimeString();
                addDataToChart(time, item.temperature, item.humidity);
                // Also add to table (reverse order for table usually newest top, but we just load it)
                // For table, we might want to just clear and load.
            });
        }
    } catch (e) {
        console.error("Failed to load history", e);
    }
}
