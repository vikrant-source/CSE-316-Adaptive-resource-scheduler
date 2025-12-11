const cpuCtx = document.getElementById("cpuChart").getContext("2d");
const memoryCtx = document.getElementById("memoryChart").getContext("2d");

// Crosshair + latest-value badge plugin for a live, Binance-like feel
const crosshairPlugin = {
  id: 'crosshairBadge',
  afterDraw(chart) {
    const ctx = chart.ctx;
    const tooltip = chart.tooltip;
    const area = chart.chartArea;
    const dataset = chart.data.datasets && chart.data.datasets[0];

    ctx.save();

    // Helper to draw a rounded rectangle
    function roundRect(x, y, w, h, r) {
      ctx.beginPath();
      ctx.moveTo(x + r, y);
      ctx.arcTo(x + w, y, x + w, y + h, r);
      ctx.arcTo(x + w, y + h, x, y + h, r);
      ctx.arcTo(x, y + h, x, y, r);
      ctx.arcTo(x, y, x + w, y, r);
      ctx.closePath();
      ctx.fill();
    }

    // Draw vertical crosshair when hovering
    if (tooltip && tooltip.dataPoints && tooltip.dataPoints.length) {
      const x = tooltip.caretX || tooltip.x;
      ctx.beginPath();
      ctx.moveTo(x, area.top);
      ctx.lineTo(x, area.bottom);
      ctx.lineWidth = 1;
      ctx.strokeStyle = 'rgba(0,122,255,0.12)';
      ctx.stroke();

      // Badge showing the hovered value (formatted by tooltip)
      const dp = tooltip.dataPoints[0];
      const valueText = (dp && dp.formattedValue !== undefined) ? `${dp.formattedValue}%` : '';
      if (valueText) {
        const padding = 8;
        ctx.font = '12px Arial';
        const textW = ctx.measureText(valueText).width;
        const rectW = textW + padding * 2;
        const rectH = 22;
        const rectX = area.right - rectW - 8;
        const rectY = area.top + 8;

        ctx.fillStyle = '#007AFF';
        roundRect(rectX, rectY, rectW, rectH, 6);
        ctx.fillStyle = '#ffffff';
        ctx.textBaseline = 'middle';
        ctx.fillText(valueText, rectX + padding, rectY + rectH / 2);
      }
    } else if (dataset && dataset.data && dataset.data.length) {
      // When not hovering, show a small badge with the latest value
      const last = dataset.data[dataset.data.length - 1];
      const valueText = last !== undefined && last !== null ? `${last}%` : '';
      if (valueText) {
        const padding = 8;
        ctx.font = '12px Arial';
        const textW = ctx.measureText(valueText).width;
        const rectW = textW + padding * 2;
        const rectH = 22;
        const rectX = area.right - rectW - 8;
        const rectY = area.top + 8;

        ctx.fillStyle = 'rgba(0,0,0,0.6)';
        roundRect(rectX, rectY, rectW, rectH, 6);
        ctx.fillStyle = '#ffffff';
        ctx.textBaseline = 'middle';
        ctx.fillText(valueText, rectX + padding, rectY + rectH / 2);
      }
    }

    ctx.restore();
  }
};

// Register plugin globally
if (window.Chart && Chart.register) {
  Chart.register(crosshairPlugin);
}

const cpuChart = new Chart(cpuCtx, {
  type: "line",
  data: {
    labels: [],
    datasets: [
      {
        label: "CPU Utilization %",
        data: [],
        borderColor: "#007AFF",
        backgroundColor: "rgba(0, 122, 255, 0.1)",
        tension: 0.4,
        fill: true,
        pointRadius: 0,
        pointHoverRadius: 6,
      },
    ],
  },
  options: {
    responsive: true,
    maintainAspectRatio: true,
    aspectRatio: 2.5,
    animation: {
      duration: 0,
    },
    interaction: {
      intersect: false,
      mode: 'index',
    },
    plugins: { 
      legend: { display: false },
      tooltip: {
        enabled: true,
        animation: false,
        callbacks: {
          label: function(context) {
            const label = context.dataset && context.dataset.label ? context.dataset.label + ': ' : '';
            return label + (context.formattedValue ?? context.raw) + '%';
          }
        }
      }
    },
    scales: {
      y: { 
        beginAtZero: true, 
        suggestedMax: 100, 
        ticks: { color: "#8E8E93", maxTicksLimit: 6 },
        grid: { color: "rgba(142, 142, 147, 0.1)" }
      },
      x: { 
        ticks: { color: "#8E8E93", maxTicksLimit: 10 },
        grid: { display: false }
      },
    },
  },
});

const memoryChart = new Chart(memoryCtx, {
  type: "bar",
  data: {
    labels: [],
    datasets: [
      {
        label: "Frames",
        data: [],
        backgroundColor: "rgba(0, 122, 255, 0.6)",
      },
      {
        label: "Demand",
        data: [],
        backgroundColor: "rgba(255, 59, 48, 0.5)",
      },
    ],
  },
  options: {
    responsive: true,
    maintainAspectRatio: true,
    aspectRatio: 2.5,
    animation: {
      duration: 0,
    },
    plugins: { 
      legend: { labels: { color: "#8E8E93" } },
      tooltip: {
        animation: false,
      }
    },
    scales: {
      x: { 
        stacked: false, 
        ticks: { color: "#8E8E93", maxRotation: 45, minRotation: 0 },
        grid: { display: false }
      },
      y: { 
        beginAtZero: true, 
        ticks: { color: "#8E8E93", maxTicksLimit: 8 },
        grid: { color: "rgba(142, 142, 147, 0.1)" }
      },
    },
  },
});

// Helper to POST JSON payloads
async function postJSON(url, body = {}) {
  const res = await fetch(url, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  return res.json();
}

// UI bindings with visual feedback
const startBtn = document.getElementById("startBtn");
const stopBtn = document.getElementById("stopBtn");

function setButtonState(isRunning) {
  if (isRunning) {
    startBtn.textContent = "Started";
    startBtn.classList.add("btn-active");
    stopBtn.textContent = "Stop";
    stopBtn.classList.remove("btn-active");
  } else {
    stopBtn.textContent = "Stopped";
    stopBtn.classList.add("btn-active");
    startBtn.textContent = "Start";
    startBtn.classList.remove("btn-active");
  }
}

// Default state before metrics arrive
setButtonState(false);

startBtn.addEventListener("click", async () => {
  startBtn.style.transform = "scale(0.97)";
  setTimeout(() => (startBtn.style.transform = "scale(1)"), 120);
  try {
    await postJSON("/api/start");
    setButtonState(true);
  } catch (error) {
    startBtn.textContent = "Retry Start";
  }
});

stopBtn.addEventListener("click", async () => {
  stopBtn.style.transform = "scale(0.97)";
  setTimeout(() => (stopBtn.style.transform = "scale(1)"), 120);
  try {
    await postJSON("/api/stop");
    setButtonState(false);
  } catch (error) {
    stopBtn.textContent = "Retry Stop";
  }
});

document.getElementById("customForm").addEventListener("submit", async (event) => {
  event.preventDefault();
  const submitBtn = event.target.querySelector('button[type="submit"]');
  const originalText = submitBtn.textContent;
  
  submitBtn.textContent = "Adding...";
  submitBtn.disabled = true;
  
  const formData = new FormData(event.target);
  const payload = Object.fromEntries(formData.entries());
  payload.io_bound = formData.get("io_bound") === "on";
  payload.type = "custom";
  
  try {
    await postJSON("/api/add_process", payload);
    submitBtn.textContent = "Added";
    setTimeout(() => {
      submitBtn.textContent = originalText;
      submitBtn.disabled = false;
    }, 1000);
    event.target.reset();
  } catch (error) {
    submitBtn.textContent = originalText;
    submitBtn.disabled = false;
  }
});

document.getElementById("randomBtn").addEventListener("click", async () => {
  const btn = document.getElementById("randomBtn");
  const originalText = btn.textContent;
  btn.textContent = "Adding...";
  btn.disabled = true;
  
  try {
    await postJSON("/api/add_process", { type: "random" });
    btn.textContent = "Added";
    setTimeout(() => {
      btn.textContent = originalText;
      btn.disabled = false;
    }, 1000);
  } catch (error) {
    btn.textContent = originalText;
    btn.disabled = false;
  }
});

document.querySelectorAll(".workload-group button").forEach((btn) => {
  btn.addEventListener("click", async () => {
    const originalText = btn.textContent;
    btn.textContent = "Loading...";
    btn.disabled = true;
    
    try {
      await postJSON("/api/add_process", { type: "workload", intensity: btn.dataset.intensity });
      btn.textContent = "Done";
      setTimeout(() => {
        btn.textContent = originalText;
        btn.disabled = false;
      }, 1500);
    } catch (error) {
      btn.textContent = originalText;
      btn.disabled = false;
    }
  });
});

// Metrics polling with request throttling
let isFetching = false;
let lastUpdateTime = 0;
const MIN_UPDATE_INTERVAL = 800; // Update every 800ms

// Cache for smart updates
let lastProcessData = null;
let lastMetricsData = null;
let lastTimelineData = null;
let lastAlertsData = null;

async function fetchMetrics() {
  if (isFetching) return;
  
  const now = Date.now();
  if (now - lastUpdateTime < MIN_UPDATE_INTERVAL) {
    return;
  }
  
  isFetching = true;
  lastUpdateTime = now;
  
  try {
    const res = await fetch("/api/metrics");
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const data = await res.json();
    
    requestAnimationFrame(() => {
      updateCharts(data);
      renderProcesses(data.processes || []);
      renderTimeline(data.timeline || []);
      renderPerformanceMetrics(data);
      renderBottleneckAlerts(data);
      setButtonState(data.running);
    });
  } catch (error) {
    console.error("Metrics fetch error:", error);
  } finally {
    isFetching = false;
  }
}

function updateCharts(data) {
  const label = new Date().toLocaleTimeString();
  // Normalize CPU value to percent (handles either 0-1 fraction or 0-100 percent)
  let cpuValue = data.running ? (data.cpu_utilization || 0) : 0;
  if (cpuValue <= 1.05) cpuValue = cpuValue * 100; // treat as fraction when <= ~1
  // Keep a single decimal for display
  cpuValue = Math.round(cpuValue * 10) / 10;
  
  cpuChart.data.labels.push(label);
  cpuChart.data.datasets[0].data.push(cpuValue);
  
  if (cpuChart.data.labels.length > 30) {
    cpuChart.data.labels.shift();
    cpuChart.data.datasets[0].data.shift();
  }
  
  cpuChart.update('none');

  const memory = data.memory || [];
  memoryChart.data.labels = memory.map((entry) => entry.pid);
  memoryChart.data.datasets[0].data = memory.map((entry) => entry.frames);
  memoryChart.data.datasets[1].data = memory.map((entry) => entry.demand);
  memoryChart.update('none');
}

function renderProcesses(processes) {
  const tbody = document.getElementById("processTable");
  const currentData = JSON.stringify(processes);
  
  // Only update if data actually changed
  if (currentData === lastProcessData) return;
  lastProcessData = currentData;
  
  // Smart update: only replace if structure changed significantly
  const existingRows = Array.from(tbody.children);
  const processMap = new Map(processes.map(p => [p.pid, p]));
  
  // Update existing rows or create new ones
  existingRows.forEach((row, index) => {
    const pid = row.dataset.pid;
    const proc = processMap.get(pid);
    
    if (proc) {
      // Update existing row
      updateProcessRow(row, proc);
      processMap.delete(pid);
    } else {
      // Remove row that no longer exists
      row.style.opacity = '0';
      setTimeout(() => row.remove(), 200);
    }
  });
  
  // Add new processes
  processMap.forEach((proc) => {
    const row = createProcessRow(proc);
    tbody.appendChild(row);
  });
}

function createProcessRow(proc) {
  const row = document.createElement("tr");
  row.dataset.pid = proc.pid;
  updateProcessRow(row, proc);
  row.style.opacity = '0';
  setTimeout(() => row.style.opacity = '1', 10);
  return row;
}

function updateProcessRow(row, proc) {
  const stateClass = proc.state.toLowerCase();
  const stateBadge = `<span class="state-badge ${stateClass}">${proc.state}</span>`;
  const priorityColor =
    proc.priority <= 2 ? "#30d158" : proc.priority <= 5 ? "#ffd60a" : "#ff453a";
  
  row.innerHTML = `
    <td><strong>${proc.pid}</strong></td>
    <td style="color:${priorityColor};font-weight:600;">${proc.priority}</td>
    <td>${proc.remaining_burst}</td>
    <td>${stateBadge}</td>
    <td>${proc.memory_pages} / ${proc.working_set}</td>
  `;
}

function renderTimeline(entries) {
  const wrap = document.getElementById("timeline");
  const currentData = JSON.stringify(entries);
  
  if (currentData === lastTimelineData) return;
  lastTimelineData = currentData;
  
  // Only add truly new entries
  const existingIds = new Set(Array.from(wrap.children).map(el => el.dataset.timelineId));
  
  entries.slice().reverse().forEach((slice) => {
    const id = `${slice.pid}-${slice.timestamp}`;
    if (!existingIds.has(id)) {
      const chip = document.createElement("div");
      chip.className = "timeline-chip";
      chip.dataset.timelineId = id;
      chip.textContent = `${slice.pid} • ${slice.duration} ms`;
      wrap.insertBefore(chip, wrap.firstChild);
      
      while (wrap.children.length > 12) {
        wrap.removeChild(wrap.lastChild);
      }
    }
  });
}

function renderPerformanceMetrics(data) {
  const container = document.getElementById("performanceMetrics");
  const currentData = JSON.stringify({
    throughput: data.throughput,
    avg_waiting_time: data.avg_waiting_time,
    avg_turnaround_time: data.avg_turnaround_time,
    completed_processes: data.completed_processes,
    ready_queue_length: data.ready_queue_length,
    active_count: (data.processes || []).filter(p => p.state !== "finished").length
  });
  
  if (currentData === lastMetricsData) return;
  lastMetricsData = currentData;
  
  const activeCount = (data.processes || []).filter(p => p.state !== "finished").length;
  
  // Update values without recreating DOM
  const items = container.children;
  if (items.length === 6) {
    items[0].querySelector('.metric-value').textContent = `${data.throughput || 0} proc/100 ms`;
    items[1].querySelector('.metric-value').textContent = `${data.avg_waiting_time || 0} ms`;
    items[2].querySelector('.metric-value').textContent = `${data.avg_turnaround_time || 0}s`;
    items[3].querySelector('.metric-value').textContent = data.completed_processes || 0;
    items[4].querySelector('.metric-value').textContent = data.ready_queue_length || 0;
    items[5].querySelector('.metric-value').textContent = activeCount;
  } else {
    container.innerHTML = `
      <div class="metric-item">
        <div class="metric-label">Throughput</div>
        <div class="metric-value">${data.throughput || 0} proc/100 ms</div>
      </div>
      <div class="metric-item">
        <div class="metric-label">Avg Waiting Time</div>
        <div class="metric-value">${data.avg_waiting_time || 0} ms</div>
      </div>
      <div class="metric-item">
        <div class="metric-label">Avg Turnaround</div>
        <div class="metric-value">${data.avg_turnaround_time || 0}s</div>
      </div>
      <div class="metric-item">
        <div class="metric-label">Completed</div>
        <div class="metric-value">${data.completed_processes || 0}</div>
      </div>
      <div class="metric-item">
        <div class="metric-label">Ready Queue</div>
        <div class="metric-value">${data.ready_queue_length || 0}</div>
      </div>
      <div class="metric-item">
        <div class="metric-label">Active Processes</div>
        <div class="metric-value">${activeCount}</div>
      </div>
    `;
  }
}

function renderBottleneckAlerts(data) {
  const container = document.getElementById("bottleneckAlerts");
  const currentData = JSON.stringify({
    cpu_bottleneck: data.cpu_bottleneck,
    memory_pressure: data.memory_pressure
  });
  
  if (currentData === lastAlertsData) return;
  lastAlertsData = currentData;
  
  const alerts = [];
  
  if (data.cpu_bottleneck) {
    alerts.push({
      type: "critical",
      icon: "⚠",
      message: "CPU Bottleneck: Ready queue too long. Priority boosts activated."
    });
  } else {
    alerts.push({
      type: "ok",
      icon: "✓",
      message: "CPU: Normal operation"
    });
  }
  
  if (data.memory_pressure) {
    alerts.push({
      type: "warning",
      icon: "📊",
      message: "Memory Pressure: High utilization. Reallocation active."
    });
  } else {
    alerts.push({
      type: "ok",
      icon: "✓",
      message: "Memory: Adequate resources"
    });
  }
  
  container.innerHTML = alerts.map(alert => `
    <div class="alert ${alert.type}">
      <span class="alert-icon">${alert.icon}</span>
      <span>${alert.message}</span>
    </div>
  `).join("");
}

// Optimized polling
let metricsInterval;
let isPolling = false;

async function startPolling() {
  if (isPolling) return;
  isPolling = true;
  
  await fetchMetrics().catch(console.error);
  
  function poll() {
    if (!isPolling) return;
    fetchMetrics().catch(console.error).finally(() => {
      if (isPolling) {
        metricsInterval = setTimeout(poll, 1000);
      }
    });
  }
  
  metricsInterval = setTimeout(poll, 1000);
}

function stopPolling() {
  isPolling = false;
  if (metricsInterval) {
    clearTimeout(metricsInterval);
  }
}

startPolling();
window.addEventListener('beforeunload', stopPolling);
