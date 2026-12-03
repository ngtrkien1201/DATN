// ============================================================
// 1. ROUTER VIRTUAL (SPA Navigation)
// ============================================================
const menuItems = document.querySelectorAll('.menu-item');
const pages = document.querySelectorAll('.page-content');

function updateActiveCharts(targetId) {
    if (!targetId) {
        const active = document.querySelector('.page-content:not(.hidden)');
        targetId = active ? active.id : 'overview-page';
    }
    if ((targetId === 'overview-page' || targetId === 'p-overview') && charts.overview) {
        charts.overview.update('none');
    } else if (targetId === 'live-page' || targetId === 'p-monitor') {
        if (charts.lmV) charts.lmV.update('none');
        if (charts.lmI) charts.lmI.update('none');
        if (charts.lmT) charts.lmT.update('none');
        if (charts.lmP) charts.lmP.update('none');
    } else if (targetId === 'validation-page' || targetId === 'p-validation') {
        if (charts.valVolt) charts.valVolt.update('none');
        if (charts.valSoc) charts.valSoc.update('none');
        if (charts.valErr) charts.valErr.update('none');
        if (charts.valRes) charts.valRes.update('none');
    }
}

menuItems.forEach(item => {
    item.addEventListener('click', () => {
        menuItems.forEach(i => {
            i.classList.remove('active');
            i.removeAttribute('aria-current');
        });
        item.classList.add('active');
        item.setAttribute('aria-current', 'page');
        
        pages.forEach(p => {
            p.classList.add('hidden');
            p.style.animation = 'none'; // Reset animation
        });
        
        const targetId = item.getAttribute('data-target');
        const targetPage = document.getElementById(targetId);
        if(targetPage) {
            targetPage.classList.remove('hidden');
            // Trigger reflow to restart animation
            void targetPage.offsetWidth; 
            targetPage.style.animation = 'fadeUp 0.5s cubic-bezier(0.16, 1, 0.3, 1) forwards';
            updateActiveCharts(targetId);
            if (window.lucide) lucide.createIcons();
        }
    });
});

// ============================================================
// 2. SCENARIO SIMULATION (WHAT-IF SANDBOX)
// ============================================================
async function runWhatIf() {
    const current = document.getElementById('sim-current').value;
    const duration = document.getElementById('sim-duration').value;
    
    try {
        const res = await fetch(`/api/simulate`, { 
            method: 'POST', 
            headers: {'Content-Type': 'application/json'}, 
            body: JSON.stringify({current: parseFloat(current), duration: parseInt(duration)}) 
        });
        const data = await res.json();
        
        document.getElementById('sim-results').classList.remove('hidden');
        document.getElementById('sim-r-v').innerText = data.sim_voltage + ' V';
        document.getElementById('sim-r-soc').innerText = data.sim_soc + ' %';
        document.getElementById('sim-r-t').innerText = data.sim_temp + ' °C';
        document.getElementById('sim-r-vp').innerText = data.sim_vp + ' V';

        // Khuyến nghị điều hành thông minh
        const statusEl = document.getElementById('sim-r-status');
        const recEl = document.getElementById('sim-r-rec');
        const sopEl = document.getElementById('sim-r-sop');
        if (statusEl && data.status_eval) {
            statusEl.innerText = data.status_eval;
            statusEl.className = data.is_safe ? 'status-badge badge-green' : 'status-badge badge-red';
        }
        if (recEl && data.recommendation) recEl.innerText = data.recommendation;
        if (sopEl && data.max_safe_current) sopEl.innerText = data.max_safe_current + ' A';
    } catch (e) { alert("Lỗi khi chạy mô phỏng kịch bản!"); }
}

// ============================================================
// 3. CHART.JS INITIALIZATION WITH TIME AXIS
// ============================================================
let charts = {};

const commonOptions = {
    responsive: true,
    maintainAspectRatio: false,
    animation: false,
    scales: {
        x: { 
            type: 'time', 
            time: { unit: 'second', displayFormats: { second: 'HH:mm:ss' }, tooltipFormat: 'HH:mm:ss' },
            grid: { color: 'rgba(255,255,255,0.03)' },
            ticks: { color: '#64748b', font: { size: 10 } }
        },
        y: { 
            grid: { color: 'rgba(255,255,255,0.03)' }, 
            ticks: { color: '#64748b', font: { size: 10 } } 
        }
    },
    plugins: {
        legend: { display: false }
    }
};

function createChart(canvasId, datasets, isDual = false) {
    const el = document.getElementById(canvasId);
    if (!el) return null;
    
    let opt = JSON.parse(JSON.stringify(commonOptions));
    if (isDual) {
        opt.plugins.legend = { display: true, labels: { color: '#94a3b8', font: { size: 11 } } };
    }
    
    return new Chart(el.getContext('2d'), {
        type: 'line',
        data: { datasets: datasets },
        options: opt
    });
}

function initCharts() {
    // Overview
    charts.overview = createChart('c-overview', [
        { label: 'Điện áp Pack (V)', data: [], borderColor: '#60a5fa', backgroundColor: 'rgba(96,165,250,.08)', fill: true, tension: 0.35, pointRadius: 0, borderWidth: 2 }
    ]);
    
    // Live Monitoring
    charts.lmV = createChart('c-lm-v', [{ data: [], borderColor: '#3b82f6', backgroundColor: '#3b82f622', fill: true, tension: 0.4, pointRadius: 0, borderWidth: 2 }]);
    charts.lmI = createChart('c-lm-i', [{ data: [], borderColor: '#f59e0b', backgroundColor: '#f59e0b22', fill: true, tension: 0.4, pointRadius: 0, borderWidth: 2 }]);
    charts.lmT = createChart('c-lm-t', [{ data: [], borderColor: '#ef4444', backgroundColor: '#ef444422', fill: true, tension: 0.4, pointRadius: 0, borderWidth: 2 }]);
    charts.lmP = createChart('c-lm-p', [{ data: [], borderColor: '#10b981', backgroundColor: '#10b98122', fill: true, tension: 0.4, pointRadius: 0, borderWidth: 2 }]);
    
    // Validation
    charts.valVolt = createChart('c-val-volt', [
        { label: 'Thực tế (V_meas)', data: [], borderColor: '#3b82f6', tension: 0.4, pointRadius: 0, borderWidth: 2 },
        { label: 'Mô hình (V_twin)', data: [], borderColor: '#10b981', tension: 0.4, pointRadius: 0, borderWidth: 2, borderDash: [6, 4] }
    ], true);
    
    charts.valSoc = createChart('c-val-soc', [
        { label: 'SOC Phần cứng', data: [], borderColor: '#3b82f6', tension: 0.4, pointRadius: 0, borderWidth: 2 },
        { label: 'SOC Digital Twin', data: [], borderColor: '#10b981', tension: 0.4, pointRadius: 0, borderWidth: 2, borderDash: [6, 4] }
    ], true);
    
    charts.valErr = createChart('c-val-err', [{ data: [], borderColor: '#ef4444', backgroundColor: '#ef444422', fill: true, tension: 0.4, pointRadius: 0, borderWidth: 2 }]);
    charts.valRes = createChart('c-val-res', [{ data: [], borderColor: '#f59e0b', backgroundColor: '#f59e0b22', fill: true, tension: 0.4, pointRadius: 0, borderWidth: 2 }]);
}
initCharts();

const MAX_POINTS = 60;
function pushData(chart, datasetIndex, x, y) {
    if(!chart) return;
    const data = chart.data.datasets[datasetIndex].data;
    data.push({ x: x, y: y });
    if (data.length > MAX_POINTS) data.shift();
}

// Bảng ánh xạ nhãn chuyên ngành sang song ngữ dễ hiểu
const STATUS_MODE_MAP = {
    "Discharging": "Đang xả (Discharging)",
    "Charging": "Đang sạc (Charging)",
    "Idle": "Chờ (Idle)"
};

const SYNC_STATUS_MAP = {
    "Synchronized": "Đã đồng bộ (Synchronized)",
    "Syncing": "Đang đồng bộ (Syncing)...",
    "Disconnected": "Mất kết nối (Disconnected)",
    "Connection Weak": "Tín hiệu yếu (Weak)"
};

const AI_CLASS_MAP_VN = {
    "Waiting": "Đang chờ dữ liệu",
    "Normal Operation": "Bình thường (Normal)",
    "Normal": "Bình thường (Normal)",
    "Over-voltage": "Quá áp (Over-voltage)",
    "Under-voltage": "Sụt áp (Under-voltage)",
    "Over-current": "Quá dòng (Over-current)",
    "Over-heat": "Quá nhiệt (Over-temperature)",
    "Cell Imbalance": "Lệch cell (Cell Imbalance)",
    "Cell-Imbalance": "Lệch cell (Cell Imbalance)"
};

const AI_STATUS_LABEL_MAP = {
    "Waiting": "Đang chờ dữ liệu",
    "Normal": "Bình thường (Normal)",
    "Warning": "Cảnh báo (Warning)",
    "Alert": "Nguy hiểm (Alert)"
};

const AGING_STAGE_MAP = {
    "Normal": "Bình thường (Normal)",
    "Degraded": "Suy giảm (Degraded)",
    "End of Life": "Cuối vòng đời (EOL)"
};

function formatLatency(ms) {
    if (ms === undefined || ms === null || isNaN(ms)) return "--";
    const s = ms / 1000;
    if (s < 5) return "Thời gian thực (< 5s)";
    if (s < 60) return `${s.toFixed(1)} s trước`;
    if (s < 3600) return `${Math.floor(s / 60)} phút trước`;
    return `> ${(s / 3600).toFixed(1)} giờ trước`;
}

function updateAlerts(d, timeStr) {
    const alertContainer = document.getElementById('active-alerts');
    if (!alertContainer) return;
    
    let alertsHtml = '';
    const isOnline = d.sync_metrics && d.sync_metrics.status !== "Disconnected";
    
    if (!isOnline) {
        alertsHtml += `<div class="alert-item alert-danger"><i data-lucide="wifi-off"></i> Mất kết nối telemetry với ESP32/STM32 (${timeStr}). Đang chờ dữ liệu...</div>`;
    }
    
    if (d.edge_ai && d.edge_ai.anomaly_score >= 0.7) {
        const faultName = AI_CLASS_MAP_VN[d.edge_ai.anomaly_class] || d.edge_ai.anomaly_class;
        alertsHtml += `<div class="alert-item alert-danger"><i data-lucide="alert-triangle"></i> Cảnh báo Edge AI: Phát hiện bất thường "${faultName}" (Score: ${d.edge_ai.anomaly_score.toFixed(2)}) lúc ${timeStr}.</div>`;
    } else if (d.edge_ai && d.edge_ai.anomaly_score >= 0.3) {
        alertsHtml += `<div class="alert-item alert-warning"><i data-lucide="alert-circle"></i> Chú ý: Chỉ số bất thường tăng nhẹ (${d.edge_ai.anomaly_score.toFixed(2)}). Hệ thống tiếp tục theo dõi.</div>`;
    }
    
    if (d.real.voltage > 16.8) {
        alertsHtml += `<div class="alert-item alert-danger"><i data-lucide="zap"></i> Cảnh báo quá áp Pack: ${d.real.voltage}V vượt ngưỡng an toàn 16.8V!</div>`;
    } else if (d.real.voltage < 10.0 && d.real.voltage > 0) {
        alertsHtml += `<div class="alert-item alert-danger"><i data-lucide="battery-warning"></i> Cảnh báo sụt áp sâu Pack: ${d.real.voltage}V < 10.0V! Cần ngắt tải ngay.</div>`;
    }

    if (d.real && d.real.ocp_latched) {
        alertsHtml += `<div class="alert-item alert-danger" style="display:flex; justify-content:space-between; align-items:center; gap:8px; flex-wrap:wrap;"><span><i data-lucide="shield-alert"></i> Ngắt bảo vệ Quá dòng (OCP Latched): MOSFET PB0 đang khóa tải! Hãy giảm/rút tải rồi mở khóa.</span><button type="button" class="btn-outline" style="padding:4px 10px; font-size:12px; border-color:#ef4444; color:#fecaca;" onclick="unlatchOCP()">Mở khóa tải</button></div>`;
    }

    if (Math.abs(Number(d.real.current || 0)) > 1.5) {
        alertsHtml += `<div class="alert-item alert-danger"><i data-lucide="zap"></i> Cảnh báo quá dòng: ${d.real.current}A vượt ngưỡng an toàn 1.5A!</div>`;
    }
    
    if (d.real.soc <= 15.0 && d.real.soc > 0) {
        alertsHtml += `<div class="alert-item alert-warning"><i data-lucide="battery"></i> Dung lượng pin thấp: SOC = ${d.real.soc}%. Khuyến nghị sạc bổ sung.</div>`;
    }
    
    if (d.real.temperature >= 50.0) {
        alertsHtml += `<div class="alert-item alert-danger"><i data-lucide="thermometer"></i> Ngắt quá nhiệt nguy hiểm: ${d.real.temperature}°C (&ge; 50°C)!</div>`;
    } else if (d.real.temperature >= 45.0) {
        alertsHtml += `<div class="alert-item alert-warning"><i data-lucide="thermometer"></i> Cảnh báo nhiệt độ tăng cao: ${d.real.temperature}°C!</div>`;
    }
    
    if (alertsHtml === '') {
        alertsHtml = `<div class="alert-item alert-success"><i data-lucide="check-circle-2"></i> Hệ thống đang vận hành ổn định. Dữ liệu Digital Twin và Edge AI đồng bộ tốt (${timeStr}).</div>`;
    }
    
    alertContainer.innerHTML = alertsHtml;
    if (window.lucide) lucide.createIcons();
}

// ============================================================
// 3.1 ANOMALY HISTORY TABLE MANAGEMENT
// ============================================================
let lastRecordedAnomaly = null;
let lastRenderedRowKey = null;

function addAnomalyRow(tbody, record) {
    const isWarning = record.level === 'Warning' || record.level === 'Cảnh báo';
    const badgeClass = isWarning ? 'badge-orange' : 'badge-red';
    const badgeText = isWarning ? 'Cảnh báo' : 'Nguy hiểm';
    const iconName = isWarning ? 'alert-circle' : 'alert-triangle';
    const textColorClass = isWarning ? 'text-orange' : 'text-red';
    
    const row = document.createElement('tr');
    row.innerHTML = `
        <td>${record.time}</td>
        <td><span class="${textColorClass}"><i data-lucide="${iconName}"></i> ${record.faultName}</span></td>
        <td><strong>${record.score}</strong></td>
        <td>${record.voltage} V</td>
        <td>${record.current} A</td>
        <td>${record.temperature} °C</td>
        <td><span class="status-badge ${badgeClass}">${badgeText}</span></td>
    `;
    tbody.insertBefore(row, tbody.firstChild);
    if (tbody.children.length > 25) {
        tbody.removeChild(tbody.lastChild);
    }
}

async function loadInitialAIHistory() {
    const tbody = document.getElementById('ai-history-body');
    try {
        const res = await fetch('/api/history');
        if (!res.ok) return;
        const data = await res.json();

        // 1. Cập nhật bảng nhật ký telemetry thực tế trong trang Dữ liệu và Live Stream
        renderTelemetryTable(data);
        renderLiveStreamTable(data);

        // 2. Cập nhật bảng sự cố AI trong trang Chẩn đoán AI
        if (tbody) {
            const anomalies = data.filter(d => (d.ai_class && d.ai_class !== 0) || (d.fault_flags && d.fault_flags !== 'NORMAL'));
            if (anomalies.length > 0) {
                tbody.innerHTML = '';
                anomalies.slice(0, 15).forEach(a => {
                    const isWarning = a.ai_class === 5 || (a.fault_flags && a.fault_flags.includes('CI') && !a.fault_flags.includes('OV') && !a.fault_flags.includes('UV') && !a.fault_flags.includes('OC') && !a.fault_flags.includes('OT'));
                    const rawClass = a.ai_class === 1 ? 'Over-voltage' : (a.ai_class === 2 ? 'Under-voltage' : (a.ai_class === 3 ? 'Over-current' : (a.ai_class === 4 ? 'Over-heat' : (a.ai_class === 5 ? 'Cell Imbalance' : a.fault_flags))));
                    const faultName = AI_CLASS_MAP_VN[rawClass] || rawClass;
                    let tStr = a.timestamp || '--:--:--';
                    if (tStr.includes('T')) {
                        const parts = tStr.split('T');
                        tStr = parts[1].slice(0, 8);
                    }
                    const score = isWarning ? '0.55' : '0.99';
                    addAnomalyRow(tbody, {
                        time: tStr,
                        faultName: faultName,
                        score: score,
                        voltage: typeof a.voltage === 'number' ? a.voltage.toFixed(2) : (a.voltage || 0),
                        current: typeof a.current === 'number' ? a.current.toFixed(2) : (a.current || 0),
                        temperature: typeof a.temperature === 'number' ? a.temperature.toFixed(1) : (a.temperature || 0),
                        level: isWarning ? 'Warning' : 'Alert'
                    });
                });
            }
        }
        if (window.lucide) lucide.createIcons();
    } catch(err) {
        console.warn("Could not load initial AI history:", err);
    }
}

function formatTimestampLocal(ts) {
    if (!ts) return '--:--:--';
    if (typeof ts === 'string' && ts.includes('T')) {
        const dt = new Date(ts);
        if (!isNaN(dt.getTime())) return dt.toLocaleTimeString();
        return ts.split('T')[1].slice(0, 8);
    }
    return String(ts);
}

function renderLiveStreamTable(data) {
    const liveTb = document.getElementById('live-table-body');
    if (!liveTb || !Array.isArray(data) || data.length === 0) return;
    liveTb.innerHTML = '';
    const recent = data.slice().reverse().slice(0, 30);
    recent.forEach(row => {
        const tStr = formatTimestampLocal(row.timestamp);
        const v = Number(row.voltage || 0);
        const i = Number(row.current || 0);
        const t = Number(row.temperature || 0);
        const p = row.power !== undefined ? Number(row.power || 0) : +(v * i).toFixed(3);
        const e = row.energy !== undefined ? Number(row.energy || 0) : 0;
        const soc = row.soc !== undefined ? row.soc : '--';
        const tr = document.createElement('tr');
        tr.innerHTML = `<td>${tStr}</td><td>${v} V</td><td>${i} A</td><td>${t} °C</td><td>${p} W</td><td>${e} Wh</td><td class="text-green">${soc} %</td>`;
        liveTb.appendChild(tr);
    });
}

function renderTelemetryTable(data) {
    const tbody = document.getElementById('telemetry-table-body');
    if (!tbody || !Array.isArray(data) || data.length === 0) return;
    tbody.innerHTML = '';
    const recent = data.slice().reverse().slice(0, 15);
    recent.forEach(row => {
        addTelemetryRow(tbody, row);
    });
}

function addTelemetryRow(tbody, row, prepend = false) {
    const tr = document.createElement('tr');
    let tStr = row.timestamp || '--:--:--';
    if (typeof tStr === 'string' && tStr.includes('T')) {
        const parts = tStr.split('T');
        tStr = parts[1].slice(0, 8);
    }

    const v = Number(row.voltage || 0).toFixed(2);
    const i = Number(row.current || 0).toFixed(2);
    const t = Number(row.temperature || 0).toFixed(1);
    const soc = row.soc !== undefined ? row.soc : '--';
    
    let cellStr = '--';
    if (Array.isArray(row.cv) && row.cv.length >= 4) {
        cellStr = row.cv.slice(0, 4).map(c => Number(c || 0).toFixed(2)).join(' | ');
    }
    
    const rawClass = row.ai_class === 1 ? 'Over-voltage' : (row.ai_class === 2 ? 'Under-voltage' : (row.ai_class === 3 ? 'Over-current' : (row.ai_class === 4 ? 'Over-heat' : (row.ai_class === 5 ? 'Cell Imbalance' : (row.fault_flags && row.fault_flags !== 'NORMAL' ? row.fault_flags : 'Normal')))));
    const faultName = AI_CLASS_MAP_VN[rawClass] || (rawClass === 'Normal' ? 'Bình thường' : rawClass);
    const isAlert = row.ai_class && row.ai_class !== 0 && row.ai_class !== 5;
    const isWarning = row.ai_class === 5;
    const badgeClass = isAlert ? 'badge-red' : (isWarning ? 'badge-orange' : 'badge-green');

    tr.innerHTML = `
        <td><strong>${tStr}</strong></td>
        <td>${v} V</td>
        <td>${i} A</td>
        <td>${t} °C</td>
        <td><strong class="text-green">${soc}%</strong></td>
        <td style="font-family: monospace; font-size: 12px; color: #94a3b8;">${cellStr}</td>
        <td><span class="status-badge ${badgeClass}">${faultName}</span></td>
    `;
    if (prepend) {
        tbody.insertBefore(tr, tbody.firstChild);
        while (tbody.children.length > 15) {
            tbody.removeChild(tbody.lastChild);
        }
    } else {
        tbody.appendChild(tr);
    }
}

// ============================================================
// 4. DATA POLLING & UI UPDATE
// ============================================================
let isFetching = false;
let activeDemoScenario = 'off';
const sessionStartTime = Date.now();

const DEMO_SCENARIOS = {
    normal: { label: 'Bình thường', cells: [3.82, 3.81, 3.83, 3.82], current: 0.45, temperature: 31, soc: 72, ai: 0, cmd: 'NORMAL' },
    imbalance: { label: 'Lệch cell', cells: [3.68, 3.69, 3.94, 3.68], current: 0.45, temperature: 32, soc: 68, ai: 5, cmd: 'IMBALANCE' },
    overvoltage: { label: 'Quá áp', cells: [3.82, 3.81, 4.25, 3.82], current: 0.35, temperature: 33, soc: 84, ai: 1, cmd: 'OV' },
    undervoltage: { label: 'Sụt áp', cells: [3.65, 3.67, 2.90, 3.66], current: 0.40, temperature: 32, soc: 18, ai: 2, cmd: 'UV' },
    overcurrent: { label: 'Quá dòng', cells: [3.78, 3.77, 3.78, 3.79], current: 3.4, temperature: 36, soc: 55, ai: 3, cmd: 'OC' },
    overtemperature: { label: 'Quá nhiệt', cells: [3.78, 3.77, 3.78, 3.79], current: 0.50, temperature: 56, soc: 55, ai: 4, cmd: 'OT' }
};

function applyDemoScenario(data) {
    const scenario = DEMO_SCENARIOS[activeDemoScenario];
    if (!scenario) return data;

    const d = structuredClone(data);
    const packVoltage = scenario.cells.reduce((sum, value) => sum + value, 0);
    const power = scenario.current * packVoltage;
    const aiNames = ['Normal Operation', 'Over-voltage', 'Under-voltage', 'Over-current', 'Over-heat', 'Cell Imbalance'];
    d.real = { ...d.real, voltage: +packVoltage.toFixed(2), current: scenario.current, power: +power.toFixed(2), temperature: scenario.temperature, soc: scenario.soc, status: 'Discharging', ocp_latched: scenario.ai === 3, mosfet_on: (scenario.ai === 0 || scenario.ai === 5) };
    d.cells = { ...d.cells, cv: scenario.cells, csoc: scenario.cells.map(() => scenario.soc), cai_class: scenario.cells.map((_, i) => scenario.ai === 5 ? (i === 2 ? 5 : 0) : scenario.ai) };
    d.edge_ai = { ...d.edge_ai, status: 'Running (DEMO)', status_label: scenario.ai === 0 ? 'Normal' : (scenario.ai === 5 ? 'Warning' : 'Alert'), anomaly_class: aiNames[scenario.ai], anomaly_score: scenario.ai === 0 ? 0.04 : (scenario.ai === 5 ? 0.55 : 0.96), confidence: scenario.ai === 0 ? 96 : 96, inference_time: 1.2 };
    d.twin = { ...d.twin, voltage: +(packVoltage - 0.08).toFixed(2), terminal_voltage: +(packVoltage - 0.08).toFixed(2), ocv: +(packVoltage + 0.12).toFixed(2), soc: Math.max(0, scenario.soc - 1.5), remaining_capacity: +(2.2 * scenario.soc / 100).toFixed(2) };
    d.errors = { ...d.errors, voltage: 0.5, voltage_mv: 80 };
    d.sync_metrics = { ...d.sync_metrics, status: 'Synchronized', latency_ms: 120 };
    d.demo_mode = scenario.label;

    const isImbalance = scenario.cmd === 'IMBALANCE';
    d.cell_twins = [
        { id: 1, v_meas: scenario.cells[0], ocv: +(scenario.cells[0] + 0.03).toFixed(2), v_term: +(scenario.cells[0] - 0.02).toFixed(2), v_p_mv: 12.0, r0_mohm: 44.5, soc: scenario.soc, soh: 98.0, residual_mv: 15.0, status: 'Normal' },
        { id: 2, v_meas: scenario.cells[1], ocv: +(scenario.cells[1] + 0.03).toFixed(2), v_term: +(scenario.cells[1] - 0.02).toFixed(2), v_p_mv: 11.5, r0_mohm: 44.2, soc: scenario.soc, soh: 98.5, residual_mv: 12.0, status: 'Normal' },
        { id: 3, v_meas: scenario.cells[2], ocv: +(scenario.cells[2] + 0.03).toFixed(2), v_term: +(scenario.cells[2] - 0.02).toFixed(2), v_p_mv: isImbalance ? 42.0 : 13.0, r0_mohm: isImbalance ? 78.5 : 45.1, soc: isImbalance ? Math.max(0, scenario.soc - 8) : scenario.soc, soh: isImbalance ? 71.5 : 97.0, residual_mv: isImbalance ? 65.0 : 18.0, status: isImbalance ? 'Degraded' : 'Normal' },
        { id: 4, v_meas: scenario.cells[3], ocv: +(scenario.cells[3] + 0.03).toFixed(2), v_term: +(scenario.cells[3] - 0.02).toFixed(2), v_p_mv: 12.2, r0_mohm: 44.0, soc: scenario.soc, soh: 99.0, residual_mv: 14.0, status: 'Normal' }
    ];

    return d;
}

let latestTwinData = {
    real: { voltage: 15.28, current: 0.45, power: 6.88, energy: 0.012, temperature: 31.0, soc: 72, soh: 99, status: 'Discharging' },
    cells: { cv: [3.82, 3.82, 3.82, 3.82], csoc: [72, 72, 72, 72], cai_class: [0, 0, 0, 0] },
    edge_ai: { status: 'Running', status_label: 'Normal', anomaly_class: 'Normal Operation', anomaly_score: 0.02, confidence: 98, inference_time: 1.2 },
    twin: { voltage: 15.20, terminal_voltage: 15.20, ocv: 15.35, soc: 71.0, cycle_count: 14, polarization_voltage: 0.015, remaining_capacity: 1.58 },
    errors: { voltage: 0.5, voltage_mv: 80 },
    sync_metrics: { status: 'Synchronized', latency_ms: 120 },
    model_parameters: { R0_mOhm: 44.5, R1: 0.02, C1: 1500 }
};

let demoCommandAbortController = null;

async function selectDemoScenario(mode) {
    activeDemoScenario = mode;
    document.querySelectorAll('.demo-mode-btn').forEach(button => {
        button.classList.toggle('active', button.dataset.demo === mode);
    });
    const scenario = DEMO_SCENARIOS[mode];
    const status = document.getElementById('demo-mode-status');
    if (status) {
        status.textContent = scenario ? `Đang áp dụng: ${scenario.label}...` : 'Đang chuyển về dữ liệu thực...';
    }

    // [OPTIMISTIC UI - 0ms]: Cập nhật ngay lập tức giao diện web không cần chờ server mạng
    if (latestTwinData) {
        renderDashboard(applyDemoScenario(latestTwinData));
    }

    // Hủy ngay request cũ đang bay dở dang nếu người dùng bấm nhanh liên tiếp
    if (demoCommandAbortController) {
        demoCommandAbortController.abort();
    }
    demoCommandAbortController = new AbortController();

    // Gửi lệnh đồng bộ phần cứng (MOSFET Quạt STM32, LED, Còi ESP32)
    const cmdMode = scenario ? scenario.cmd : 'OFF';
    try {
        const response = await fetch('/api/command', {
            method: 'POST', 
            headers: {'Content-Type': 'application/json'},
            body: JSON.stringify({command: `DEMO:${cmdMode}`}),
            signal: demoCommandAbortController.signal
        });
        if (response.ok) {
            if (status) {
                if (scenario) {
                    status.textContent = `Đang trình diễn: ${scenario.label}. Lệnh phần cứng đã đồng bộ!`;
                } else {
                    status.textContent = 'Đã thoát chế độ demo. Đang hiển thị dữ liệu thực.';
                }
            }
        } else {
            throw new Error(`HTTP ${response.status}`);
        }
    } catch (error) {
        if (error.name !== 'AbortError') {
            console.warn('Demo command error:', error);
            if (status) {
                if (scenario) {
                    status.textContent = `Đang trình diễn: ${scenario.label} (chế độ mô phỏng Web).`;
                } else {
                    status.textContent = 'Đã chuyển về dữ liệu thực (chế độ mô phỏng Web).';
                }
            }
        }
    }

    // Khi thoát demo hoặc đổi chế độ, gọi fetch lại ngay
    isFetching = false;
    updateTwin();
}

document.querySelectorAll('.demo-mode-btn').forEach(button => {
    button.addEventListener('click', () => selectDemoScenario(button.dataset.demo));
});

function renderDashboard(d) {
    const now = new Date();
    const timeStr = now.toLocaleTimeString();

    // ------------------ GLOBAL STATUS BAR ------------------
    document.getElementById('gb-time').innerText = timeStr;
    const isOnline = d.sync_metrics.status !== "Disconnected";
    document.getElementById('gb-sys').innerText = isOnline ? "Đang nhận dữ liệu" : "Mất tín hiệu";
    document.getElementById('gb-sys').className = isOnline ? "text-green" : "text-red";
    
    document.getElementById('gb-esp').innerText = isOnline ? "Đã kết nối" : "Mất kết nối";
    document.getElementById('gb-esp').className = isOnline ? "" : "text-red";
    document.getElementById('gb-mqtt').innerText = "Đã kết nối";
    document.getElementById('gb-mqtt').className = "text-green";
    
    document.getElementById('gb-mode').innerText = d.demo_mode ? `DEMO · ${d.demo_mode}` : (STATUS_MODE_MAP[d.real.status] || d.real.status);
    
    // ------------------ PAGE 1: SYSTEM OVERVIEW ------------------
    if(document.getElementById('ov-v')) document.getElementById('ov-v').innerText = d.real.voltage + ' V';
    if(document.getElementById('ov-i')) document.getElementById('ov-i').innerText = d.real.current + ' A';
    if(document.getElementById('ov-t')) document.getElementById('ov-t').innerText = d.real.temperature + ' °C';
    if(document.getElementById('ov-p')) document.getElementById('ov-p').innerText = (d.real.power || (d.real.voltage * d.real.current).toFixed(3)) + ' W';
    if(document.getElementById('ov-e')) document.getElementById('ov-e').innerText = (d.real.energy || 0.0) + ' Wh';
    
    if(document.getElementById('ov-soc')) document.getElementById('ov-soc').innerText = d.real.soc + ' %';
    if(document.getElementById('ov-soh')) document.getElementById('ov-soh').innerText = d.real.soh + ' %';
    const ovMosEl = document.getElementById('ov-mos');
    if (ovMosEl) {
        if (d.real.ocp_latched) {
            ovMosEl.innerText = 'Khóa OCP (OFF)';
            ovMosEl.className = 'text-red';
        } else if (d.real.mosfet_on === false) {
            ovMosEl.innerText = 'Đang ngắt (OFF)';
            ovMosEl.className = 'text-orange';
        } else {
            ovMosEl.innerText = 'Đang đóng (ON)';
            ovMosEl.className = 'text-green';
        }
    }
    if(document.getElementById('ov-cycle')) document.getElementById('ov-cycle').innerText = d.twin.cycle_count;
    
    if(document.getElementById('ov-tv')) document.getElementById('ov-tv').innerText = d.twin.terminal_voltage + ' V';
    if(document.getElementById('ov-tsoc')) document.getElementById('ov-tsoc').innerText = d.twin.soc + ' %';
    if(document.getElementById('ov-err')) document.getElementById('ov-err').innerText = (d.errors.voltage_mv !== undefined ? d.errors.voltage_mv : (d.errors.voltage * 1000).toFixed(1)) + ' mV';
    if(document.getElementById('ov-sync')) document.getElementById('ov-sync').innerText = SYNC_STATUS_MAP[d.sync_metrics.status] || d.sync_metrics.status;
    
    const anomalyRaw = d.edge_ai ? d.edge_ai.anomaly_class : "Normal Operation";
    if(document.getElementById('ov-anomaly')) document.getElementById('ov-anomaly').innerText = AI_CLASS_MAP_VN[anomalyRaw] || anomalyRaw;
    if(document.getElementById('ov-ascore')) document.getElementById('ov-ascore').innerText = d.edge_ai ? d.edge_ai.anomaly_score : "0.00";
    if(document.getElementById('ov-atime')) document.getElementById('ov-atime').innerText = (d.edge_ai ? d.edge_ai.inference_time : 1) + " ms";
    
    // ------------------ PAGE 1: CELLS DATA (4S) ------------------
    if (d.cells) {
        for (let i = 0; i < 4; i++) {
            const c_v = d.cells.cv[i].toFixed(2);
            const c_soc = d.cells.csoc[i];
            const c_ai = d.cells.cai_class[i];
            let colorClass = "text-green";
            if (c_ai === 5) {
                colorClass = "text-orange";
            } else if (c_ai > 0) {
                colorClass = "text-red";
            }
            
            const cellEl = document.getElementById(`ov-c${i+1}`);
            if (cellEl) {
                const c_status = c_ai === 0 ? "Ổn định" : (`Lỗi C${c_ai}`);
                cellEl.innerHTML = `<span class="${colorClass}">${c_v} V | ${c_soc}% | ${c_status}</span>`;
            }
        }
    }
    
    // ------------------ PAGE 2: LIVE MONITORING ------------------
    if(document.getElementById('lm-v')) document.getElementById('lm-v').innerHTML = `${d.real.voltage} <small>V</small>`;
    if(document.getElementById('lm-i')) document.getElementById('lm-i').innerHTML = `${d.real.current} <small>A</small>`;
    if(document.getElementById('lm-p')) document.getElementById('lm-p').innerHTML = `${d.real.power || (d.real.voltage * d.real.current).toFixed(3)} <small>W</small>`;
    if(document.getElementById('lm-soc')) document.getElementById('lm-soc').innerHTML = `${d.real.soc} <small>%</small>`;
    
    const monitorPage = document.getElementById('live-page');
    if(monitorPage && !monitorPage.classList.contains('hidden') && (isOnline || d.demo_mode)) {
        const liveTb = document.getElementById('live-table-body');
        if(liveTb) {
            const row = document.createElement('tr');
            row.innerHTML = `<td>${timeStr}</td><td>${d.real.voltage} V</td><td>${d.real.current} A</td><td>${d.real.temperature} °C</td><td>${d.real.power || 0} W</td><td>${d.real.energy || 0} Wh</td><td class="text-green">${d.real.soc} %</td>`;
            liveTb.insertBefore(row, liveTb.firstChild);
            if(liveTb.children.length > 50) liveTb.removeChild(liveTb.lastChild);
        }
    }
    
    // ------------------ PAGE 3: DIGITAL TWIN ------------------
    if(document.getElementById('dt-pb-v')) document.getElementById('dt-pb-v').innerText = d.real.voltage + ' V';
    if(document.getElementById('dt-pb-i')) document.getElementById('dt-pb-i').innerText = d.real.current + ' A';
    if(document.getElementById('dt-pb-soc')) document.getElementById('dt-pb-soc').innerText = d.real.soc + ' %';
    if(document.getElementById('dt-pb-fill')) document.getElementById('dt-pb-fill').style.height = `${d.real.soc}%`;
    
    const syncStatusStr = SYNC_STATUS_MAP[d.sync_metrics.status] || d.sync_metrics.status;
    if(document.getElementById('dt-sync-status')) document.getElementById('dt-sync-status').innerText = syncStatusStr;
    if(document.getElementById('dt-sync-pv')) document.getElementById('dt-sync-pv').innerText = d.real.voltage + ' V';
    if(document.getElementById('dt-sync-tv')) document.getElementById('dt-sync-tv').innerText = d.twin.terminal_voltage + ' V';
    
    let residual = Math.abs(d.real.voltage - d.twin.terminal_voltage).toFixed(3);
    if(document.getElementById('dt-sync-res')) document.getElementById('dt-sync-res').innerText = residual + ' V';
    if(document.getElementById('dt-sync-err')) document.getElementById('dt-sync-err').innerText = d.errors.voltage + ' %';
    if(document.getElementById('dt-sync-age')) document.getElementById('dt-sync-age').innerText = formatLatency(d.sync_metrics.latency_ms);
    
    if(document.getElementById('dt-tb-ocv')) document.getElementById('dt-tb-ocv').innerText = d.twin.ocv + ' V';
    if(document.getElementById('dt-tb-tv')) document.getElementById('dt-tb-tv').innerText = d.twin.terminal_voltage + ' V';
    if(document.getElementById('dt-tb-soc')) document.getElementById('dt-tb-soc').innerText = d.twin.soc + ' %';
    if(document.getElementById('dt-tb-fill')) document.getElementById('dt-tb-fill').style.height = `${d.twin.soc}%`;
    
    if(document.getElementById('dt-p-r0')) document.getElementById('dt-p-r0').innerText = d.model_parameters.R0_mOhm + ' mΩ';
    if(document.getElementById('dt-p-r1')) document.getElementById('dt-p-r1').innerText = (d.model_parameters.R1 * 1000).toFixed(1) + ' mΩ';
    if(document.getElementById('dt-p-c1')) document.getElementById('dt-p-c1').innerText = d.model_parameters.C1 + ' F';
    if(document.getElementById('dt-p-vp')) document.getElementById('dt-p-vp').innerText = d.twin.polarization_voltage + ' V';
    
    // ------------------ PAGE 3b: CELL-LEVEL DIGITAL TWIN ------------------
    if (d.cell_twins && Array.isArray(d.cell_twins)) {
        d.cell_twins.forEach((cell, idx) => {
            const i = idx + 1;
            const vEl = document.getElementById(`ct-v-${i}`);
            const ocvEl = document.getElementById(`ct-ocv-${i}`);
            const vpEl = document.getElementById(`ct-vp-${i}`);
            const r0El = document.getElementById(`ct-r0-${i}`);
            const sohEl = document.getElementById(`ct-soh-${i}`);
            const resEl = document.getElementById(`ct-res-${i}`);
            const badgeEl = document.getElementById(`ct-badge-${i}`);
            const cardEl = document.getElementById(`cell-twin-card-${i}`);

            if (vEl) vEl.innerText = (cell.v_meas || 0).toFixed(2) + ' V';
            if (ocvEl) ocvEl.innerText = (cell.ocv || 0).toFixed(2) + ' V';
            if (vpEl) vpEl.innerText = (cell.v_p_mv || 0).toFixed(1) + ' mV';
            if (r0El) {
                const r0_val = cell.r0_mohm || 45.0;
                r0El.innerText = r0_val.toFixed(1) + ' mΩ';
                if (r0_val > 70.0) {
                    r0El.className = 'text-red';
                } else if (r0_val > 55.0) {
                    r0El.className = 'text-orange';
                } else {
                    r0El.className = 'text-green';
                }
            }
            if (sohEl) {
                const soh_val = cell.soh || 100;
                sohEl.innerText = soh_val.toFixed(1) + ' %';
                sohEl.className = soh_val < 80 ? 'text-red' : (soh_val < 90 ? 'text-orange' : 'text-green');
            }
            if (resEl) resEl.innerText = (cell.residual_mv || 0).toFixed(1) + ' mV';

            if (badgeEl && cardEl) {
                if (cell.status === 'Degraded' || (cell.r0_mohm && cell.r0_mohm > 70.0)) {
                    badgeEl.innerText = 'Lão hóa nặng';
                    badgeEl.className = 'status-badge badge-red';
                    cardEl.style.border = '1px solid rgba(239, 68, 68, 0.5)';
                    cardEl.style.boxShadow = '0 0 12px rgba(239, 68, 68, 0.2)';
                } else if (cell.status === 'Warning' || (cell.r0_mohm && cell.r0_mohm > 55.0)) {
                    badgeEl.innerText = 'Chú ý';
                    badgeEl.className = 'status-badge badge-orange';
                    cardEl.style.border = '1px solid rgba(245, 158, 11, 0.5)';
                    cardEl.style.boxShadow = '0 0 12px rgba(245, 158, 11, 0.15)';
                } else {
                    badgeEl.innerText = 'Bình thường';
                    badgeEl.className = 'status-badge badge-green';
                    cardEl.style.border = '1px solid rgba(255, 255, 255, 0.08)';
                    cardEl.style.boxShadow = 'none';
                }
            }
        });
    }
    
    // ------------------ PAGE 4: EDGE AI ------------------
    if(d.edge_ai) {
        const aiAvailable = d.edge_ai.status !== 'Waiting for Data' && d.edge_ai.inference_time > 0;
        const aiScore = aiAvailable ? d.edge_ai.anomaly_score : 0;
        const scoreEl = document.getElementById('ai-score');
        const scoreBar = document.getElementById('ai-score-bar');
        if (scoreEl) scoreEl.innerText = aiAvailable ? aiScore.toFixed(2) : '--';
        
        // Dynamic color for score
        let colorVar = 'var(--emerald)';
        if (d.edge_ai.status_label === 'Alert' || aiScore >= 0.75) {
            colorVar = 'var(--rose)';
        } else if (d.edge_ai.status_label === 'Warning' || aiScore >= 0.3) {
            colorVar = 'var(--orange)';
        }
        
        if (scoreEl) {
            scoreEl.style.color = colorVar;
            scoreEl.style.textShadow = `0 0 20px ${colorVar}66`;
        }
        if (scoreBar) {
            scoreBar.style.width = aiAvailable ? `${Math.min(100, Math.max(0, aiScore * 100))}%` : '0%';
            scoreBar.style.background = colorVar;
        }

        const statusEl = document.getElementById('ai-status');
        if (statusEl) {
            const rawLabel = d.edge_ai.status_label || d.edge_ai.status;
            const statusText = AI_STATUS_LABEL_MAP[rawLabel] || rawLabel;
            statusEl.innerText = aiAvailable
                ? ((isOnline || d.demo_mode) ? statusText : `${statusText} (Dữ liệu gần nhất)`)
                : 'Đang chờ dữ liệu';
            if (d.edge_ai.status_label === 'Normal') {
                statusEl.className = 'text-green';
            } else if (d.edge_ai.status_label === 'Warning') {
                statusEl.className = 'text-orange';
            } else if (!aiAvailable) {
                statusEl.className = 'text-muted';
            } else {
                statusEl.className = 'text-red';
            }
        }

        const rawAiClass = d.edge_ai.anomaly_class;
        if(document.getElementById('ai-class')) {
            document.getElementById('ai-class').innerText = aiAvailable ? (AI_CLASS_MAP_VN[rawAiClass] || rawAiClass) : '--';
        }
        
        const conf = d.edge_ai.confidence;
        if(document.getElementById('ai-conf')) document.getElementById('ai-conf').innerText = aiAvailable ? conf + '%' : '--';
        const confBar = document.getElementById('ai-conf-bar');
        if (confBar) {
            confBar.style.width = aiAvailable ? `${conf}%` : '0%';
        }
        
        if(document.getElementById('ai-time')) document.getElementById('ai-time').innerText = aiAvailable ? d.edge_ai.inference_time + ' ms' : '--';
        
        // Cập nhật bảng Lịch sử phát hiện bất thường (Anomaly History) theo thời gian thực
        if (aiAvailable && (isOnline || d.demo_mode) && (d.edge_ai.status_label === 'Warning' || d.edge_ai.status_label === 'Alert')) {
            const tbody = document.getElementById('ai-history-body');
            if (tbody) {
                const faultName = AI_CLASS_MAP_VN[rawAiClass] || rawAiClass;
                const nowSec = Math.floor(Date.now() / 1000);
                if (!lastRecordedAnomaly || lastRecordedAnomaly.class !== faultName || (nowSec - lastRecordedAnomaly.time > 10)) {
                    const emptyEl = tbody.querySelector('.empty-state');
                    if (emptyEl) tbody.removeChild(emptyEl);
                    addAnomalyRow(tbody, {
                        time: timeStr,
                        faultName: faultName,
                        score: d.edge_ai.anomaly_score.toFixed(2),
                        voltage: Number(d.real.voltage || 0).toFixed(2),
                        current: Number(d.real.current || 0).toFixed(2),
                        temperature: Number(d.real.temperature || 0).toFixed(1),
                        level: d.edge_ai.status_label
                    });
                    if (window.lucide) lucide.createIcons();
                    lastRecordedAnomaly = { class: faultName, time: nowSec };
                }
            }
        }
    }
    
    // ------------------ PAGE 5: SOH & LIFETIME ------------------
    if(document.getElementById('soh-val')) document.getElementById('soh-val').innerText = d.real.soh + ' %';
    if(document.getElementById('soh-fill')) document.getElementById('soh-fill').style.height = `${d.real.soh}%`;
    if(document.getElementById('soh-cyc')) document.getElementById('soh-cyc').innerText = d.twin.cycle_count;
    
    const capFade = (100 - d.real.soh).toFixed(1);
    const r0Nominal = 45.0 * 4; // 180 mOhm cho Pack 4S
    const currentR0mOhm = (d.model_parameters && d.model_parameters.R0_mOhm) ? d.model_parameters.R0_mOhm : (d.twin.internal_resistance || 180.0);
    const resGrow = (((currentR0mOhm - r0Nominal) / r0Nominal) * 100).toFixed(1);
    
    // Cập nhật các chỉ số suy hao trên Page RUL
    if(document.getElementById('rul-fade')) document.getElementById('rul-fade').innerText = (capFade > 0 ? capFade : 0.0) + ' %';
    if(document.getElementById('rul-growth')) document.getElementById('rul-growth').innerText = (resGrow > 0 ? resGrow : 0.0) + ' %';
    if(document.getElementById('rul-soh-cap')) document.getElementById('rul-soh-cap').innerText = d.real.soh + ' %';
    if(document.getElementById('rul-soh-res')) document.getElementById('rul-soh-res').innerText = d.twin.soh + ' %';
    
    // Dung lượng định mức và khả dụng còn lại
    const capNominal = (d.model_parameters && d.model_parameters.capacity_Ah) ? d.model_parameters.capacity_Ah : 2.0;
    const remCap = (capNominal * (d.real.soc / 100.0)).toFixed(2);
    if(document.getElementById('rul-est-cap')) document.getElementById('rul-est-cap').innerText = remCap + ' Ah';
    
    // RUL (Remaining Useful Life - Chỉ tính và hiển thị theo Chu kỳ hoạt động)
    const totalLifetimeCycles = 1000;
    const rulCycles = d.real.soh > 80 ? Math.max(0, Math.round(totalLifetimeCycles * (d.real.soh - 80) / 20)) : 0;
    if(document.getElementById('rul-cycles')) document.getElementById('rul-cycles').innerText = rulCycles;
    if(document.getElementById('rul-conf')) document.getElementById('rul-conf').innerText = `${Math.max(0, rulCycles - 80)} - ${rulCycles + 120} chu kỳ`;
    
    // Trạng thái giai đoạn thoái hóa
    if(document.getElementById('rul-stage')) {
        let stageName = "Bình thường";
        let badgeClass = "badge-green";
        if(d.real.soh <= 80 || parseFloat(resGrow) > 50) {
            stageName = "Hết vòng đời (EOL)";
            badgeClass = "badge-red";
        } else if(d.real.soh <= 90 || parseFloat(resGrow) > 20) {
            stageName = "Bắt đầu suy giảm";
            badgeClass = "badge-orange";
        }
        document.getElementById('rul-stage').innerText = stageName;
        document.getElementById('rul-stage').className = `status-badge ${badgeClass}`;
    }

    // ------------------ PAGE 6: HARDWARE TELEMETRY ------------------
    if(document.getElementById('tel-v')) document.getElementById('tel-v').innerText = d.real.voltage + ' V';
    if(document.getElementById('tel-i')) document.getElementById('tel-i').innerText = d.real.current + ' A';
    if(document.getElementById('tel-p')) document.getElementById('tel-p').innerText = (d.real.power || (d.real.voltage * d.real.current).toFixed(3)) + ' W';
    if(document.getElementById('tel-t')) document.getElementById('tel-t').innerText = d.real.temperature + ' °C';
    if(document.getElementById('tel-e')) document.getElementById('tel-e').innerText = (d.real.energy || 0.0) + ' Wh';
    if(document.getElementById('tel-soc')) document.getElementById('tel-soc').innerText = d.real.soc + ' %';
    if(document.getElementById('tel-soh')) document.getElementById('tel-soh').innerText = d.real.soh + ' %';

    if (d.cells) {
        for (let i = 0; i < 4; i++) {
            const c_v = d.cells.cv[i].toFixed(2);
            const c_soc = d.cells.csoc[i];
            const c_ai = d.cells.cai_class[i];
            let colorClass = "text-green";
            if (c_ai === 5) {
                colorClass = "text-orange";
            } else if (c_ai > 0) {
                colorClass = "text-red";
            }
            const telCellEl = document.getElementById(`tel-c${i+1}`);
            if (telCellEl) {
                const c_status = c_ai === 0 ? "Ổn định" : (`Lỗi C${c_ai}`);
                telCellEl.innerHTML = `<span class="${colorClass}">${c_v} V | ${c_soc}% | ${c_status}</span>`;
            }
        }
    }

    // Tự động đẩy bản ghi telemetry mới vào bảng (khi có tín hiệu phần cứng hoặc chạy demo)
    const telTbody = document.getElementById('tel-tbody');
    const dataTbody = document.getElementById('telemetry-table-body');
    if ((telTbody || dataTbody) && (isOnline || d.demo_mode) && d.real && d.real.voltage > 0) {
        const rawIso = (d.sync_metrics && d.sync_metrics.last_update) || d.timestamp || new Date().toISOString();
        const rowKey = `${rawIso}_${d.real.voltage}_${d.real.current}_${d.real.ocp_latched ? 1 : 0}`;
        
        if (rowKey !== lastRenderedRowKey) {
            lastRenderedRowKey = rowKey;
            
            if (telTbody) {
                const tr = document.createElement('tr');
                tr.innerHTML = `
                    <td>${timeStr}</td>
                    <td><strong>${d.real.voltage}</strong></td>
                    <td>${d.real.current}</td>
                    <td>${(d.real.power || (d.real.voltage * d.real.current)).toFixed(2)}</td>
                    <td>${d.real.temperature}</td>
                    <td class="text-green">${d.real.soc}%</td>
                    <td>${d.real.soh}%</td>
                    <td><span class="status-badge ${d.edge_ai && d.edge_ai.status_label === 'Normal' ? 'badge-green' : 'badge-orange'}">${AI_CLASS_MAP_VN[d.edge_ai ? d.edge_ai.anomaly_class : 'Normal Operation'] || (d.edge_ai ? d.edge_ai.anomaly_class : 'Bình thường')}</span></td>
                `;
                if (telTbody.firstChild) {
                    telTbody.insertBefore(tr, telTbody.firstChild);
                } else {
                    telTbody.appendChild(tr);
                }
                if (telTbody.children.length > 50) {
                    telTbody.removeChild(telTbody.lastChild);
                }
            }

            if (dataTbody) {
                const emptyRow = dataTbody.querySelector('.empty-state');
                if (emptyRow) dataTbody.innerHTML = '';
                const aiLabelMap = { 'Over-voltage': 1, 'Under-voltage': 2, 'Over-current': 3, 'Over-heat': 4, 'Cell Imbalance': 5 };
                const rawClsName = d.edge_ai ? d.edge_ai.anomaly_class : 'Normal Operation';
                addTelemetryRow(dataTbody, {
                    timestamp: timeStr,
                    voltage: d.real.voltage,
                    current: d.real.current,
                    temperature: d.real.temperature,
                    soc: d.real.soc,
                    cv: d.cells ? d.cells.cv : [0, 0, 0, 0],
                    ai_class: d.real.ocp_latched ? 3 : (aiLabelMap[rawClsName] || 0),
                    fault_flags: d.real.ocp_latched ? 'OC' : 'NORMAL'
                }, true);
            }
        }
    }

    // Cập nhật cảnh báo & thông báo động
    updateAlerts(d, timeStr);

    // ------------------ UPDATE CHARTS ------------------
    let timestamp = now.getTime();
    
    pushData(charts.overview, 0, timestamp, d.real.voltage);
    pushData(charts.lmV, 0, timestamp, d.real.voltage);
    pushData(charts.lmI, 0, timestamp, d.real.current);
    pushData(charts.lmT, 0, timestamp, d.real.temperature);
    pushData(charts.lmP, 0, timestamp, d.real.power || (d.real.voltage * d.real.current));
    
    pushData(charts.valVolt, 0, timestamp, d.real.voltage);
    pushData(charts.valVolt, 1, timestamp, d.twin.terminal_voltage);
    pushData(charts.valSoc, 0, timestamp, d.real.soc);
    pushData(charts.valSoc, 1, timestamp, d.twin.soc);
    pushData(charts.valErr, 0, timestamp, residual);
    pushData(charts.valRes, 0, timestamp, d.model_parameters.R0_mOhm);
    
    // Chỉ cập nhật đồ thị trên trang đang hiển thị để tối ưu hiệu năng
    updateActiveCharts();
}

async function updateTwin() {
    if (isFetching) return;
    isFetching = true;
    try {
        const res = await fetch(`/api/digital-twin`);
        if (!res.ok) throw new Error(`Dashboard API returned ${res.status}`);
        latestTwinData = await res.json();
        const d = applyDemoScenario(latestTwinData);
        renderDashboard(d);
        
    } catch (e) {
        console.error("Fetch error: ", e);
        const telemetryStatus = document.getElementById('gb-sys');
        const backendStatus = document.getElementById('gb-mqtt');
        if (telemetryStatus) {
            telemetryStatus.innerText = "Chưa có dữ liệu";
            telemetryStatus.className = "text-orange";
        }
        if (backendStatus) {
            backendStatus.innerText = "Không kết nối được";
            backendStatus.className = "text-red";
        }
    } finally {
        isFetching = false;
    }
}

// Khởi tạo icon Lucide 1 lần duy nhất khi tải trang
document.addEventListener('DOMContentLoaded', () => {
    if (window.lucide) lucide.createIcons();
    loadInitialAIHistory();
});

// Polling mỗi 1.5 giây
setInterval(() => {
    if (!isFetching) updateTwin();
}, 1500);
updateTwin();

// ============================================================
// 5. SYSTEM CONFIGURATION
// ============================================================
async function updateBatteryConfig() {
    const selectEl = document.getElementById('config-battery-type');
    const batteryId = selectEl.value;
    const batteryText = selectEl.options[selectEl.selectedIndex].text;
    const cmdStr = `SET_PIN:${batteryId}`;
    
    // Parse dung lượng từ text (VD: "Generic 18650 3.0Ah" -> 3.0)
    let capacity = 2.0;
    const match = batteryText.match(/(\d+(?:\.\d+)?)\s*Ah/i);
    if(match) capacity = parseFloat(match[1]);

    try {
        const res = await fetch('/api/command', {
            method: 'POST',
            headers: {'Content-Type': 'application/json'},
            body: JSON.stringify({ command: cmdStr, capacity: capacity })
        });
        
        if(res.ok) {
            alert(`Đã gửi cấu hình thành công! Loại pin đã chuyển sang: ${batteryText}.`);
        } else {
            alert("Lỗi khi gửi cấu hình xuống thiết bị.");
        }
    } catch (e) {
        console.error("Config error:", e);
        alert("Lỗi kết nối khi gửi cấu hình.");
    }
}

async function unlatchOCP() {
    if (!confirm("Xác nhận bạn đã rút hoặc giảm tải xuống dưới 1.5 A và muốn mở khóa MOSFET cấp điện lại?")) {
        return;
    }

    try {
        const res = await fetch('/api/command', {
            method: 'POST',
            headers: {'Content-Type': 'application/json'},
            body: JSON.stringify({ command: 'UNLATCH' })
        });

        if (res.ok) {
            alert("Đã gửi lệnh UNLATCH mở khóa bảo vệ quá dòng xuống thiết bị!");
        } else {
            alert("Lỗi khi gửi lệnh mở khóa quá dòng.");
        }
    } catch (e) {
        console.error("Unlatch error:", e);
        alert("Lỗi kết nối tới Server.");
    }
}

async function resetBatterySOH() {
    if(!confirm("CẢNH BÁO: Hành động này sẽ xóa bộ nhớ Flash trên STM32 và khôi phục tuổi thọ SOH về 100%. Bạn có chắc chắn mình đã lắp 4 viên pin mới vào không?")) {
        return;
    }
    
    try {
        const res = await fetch('/api/reset_soh', {
            method: 'POST',
            headers: {'Content-Type': 'application/json'}
        });
        
        if(res.ok) {
            alert("Lệnh RESET SOH đã được chuyển xuống phần cứng thành công!");
        } else {
            alert("Lỗi khi gửi lệnh reset.");
        }
    } catch (e) {
        console.error("Reset error:", e);
        alert("Lỗi kết nối tới Server.");
    }
}
