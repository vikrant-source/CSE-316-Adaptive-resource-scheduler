# Adaptive Resource Allocation Simulator

Flask-based teaching simulator that demonstrates a hybrid CPU scheduler (Dynamic Round-Robin + Priority Feedback) and a working-set inspired memory manager. The dashboard renders live metrics using Chart.js and offers interactive workload controls.

---

## 🚀 Quick Start

```bash
python -m venv venv
venv\Scripts\activate  # On PowerShell
pip install -r requirements.txt  # (see inline deps below)
python app.py
```

Open `http://localhost:5000/` in your browser.

> **Dependencies**: Flask 3+, itsdangerous, click, Jinja2 (install via `pip install flask`).

---

## 📂 Project Layout

```
adaptive-resource-scheduler/
├── app.py
├── modules/
│   ├── process_manager.py
│   └── resource_allocator.py
├── static/
│   ├── main.js
│   └── style.css
├── templates/
│   └── index.html
└── README.md
```

---

## 🧠 Key Concepts

- **Hybrid Adaptive Scheduler**  
  Dynamic Round-Robin adjusts its quantum with respect to ready-queue size, while Priority Feedback boosts starving and I/O-bound jobs.
- **Working-Set Memory Allocation**  
  Live working-set estimates dictate proportional frame distribution, enforcing a minimum per process to avoid thrashing.
- **Bottleneck Detection & Prevention**  
  Real-time monitoring detects CPU bottlenecks (long ready queues) and memory pressure (high utilization). Automatic reallocation triggers when thresholds are exceeded.
- **Performance Metrics**  
  Tracks throughput, average waiting time, turnaround time, and completed processes for system performance analysis.
- **Real-time Dashboard**  
  CPU utilization line chart, memory bar chart, process table, performance metrics, bottleneck alerts, and a simplified Gantt chip timeline.
- **Workload Tools**  
  Add custom/random processes or auto-generate light/medium/heavy bursts.

---

## 🛠️ API Reference

| Endpoint | Method | Description |
| --- | --- | --- |
| `/api/start` | POST | Begin the simulation loop |
| `/api/stop` | POST | Pause the loop |
| `/api/add_process` | POST | Add custom/random/workload processes |
| `/api/metrics` | GET | Fetch latest metrics snapshot |

Payload examples:

- Custom process:
  ```json
  {
    "type": "custom",
    "burst_time": 24,
    "priority": 3,
    "memory_pages": 12,
    "io_bound": true
  }
  ```
- Random process:
  ```json
  { "type": "random" }
  ```
- Workload batch:
  ```json
  { "type": "workload", "intensity": "heavy" }
  ```

---

## 📊 Dashboard Widgets

- **CPU Utilization (Chart.js line)**  
  Rolling window of scheduler efficiency.
- **Memory Allocation (Chart.js bar)**  
  Frames vs. demand per active process.
- **Process Table**  
  PID, priority, burst remaining, state, memory footprint.
- **System Performance Metrics**  
  Throughput, average waiting time, turnaround time, completed processes, ready queue length.
- **Bottleneck Detection Alerts**  
  Real-time indicators for CPU bottlenecks and memory pressure with automatic mitigation.
- **Gantt Timeline**  
  Recent CPU slices displayed as chips.

---

## 📝 Screenshots Placeholder

| Figure | Description | Placeholder |
| --- | --- | --- |
| Fig 1 | Landing dashboard | `screenshots/fig1-dashboard.png` |
| Fig 2 | CPU spike after heavy load | `screenshots/fig2-heavy-load.png` |
| Fig 3 | Memory balancing | `screenshots/fig3-memory.png` |

(Add actual PNGs before submission.)

---

## 🗂️ Suggested GitHub Revision Checkpoints

1. `init-structure` – scaffold Flask app + folders.  
2. `scheduler-core` – implement `ProcessManager`.  
3. `memory-manager` – add working-set allocator.  
4. `api-wireup` – expose REST endpoints.  
5. `frontend-dashboard` – build template + styles.  
6. `chartjs-integration` – hook live charts/polling.  
7. `docs-and-polish` – README, comments, cleanup.

---

## 🎓 Viva Q&A Cheatsheet

1. **Why combine Round-Robin and Priority Feedback?**  
   RR ensures fairness, while feedback priority speeds up interactive/IO-bound tasks; blending keeps responsiveness without starving CPU-bound jobs.
2. **How is quantum chosen here?**  
   Quantum grows logarithmically with ready-queue length, so more contention grants longer slices to amortize context-switch overhead.
3. **What drives memory frame allocation?**  
   Each process reports a working-set estimate; frames are distributed proportionally while enforcing a minimum to avoid thrashing.
4. **How does the simulator detect starvation?**  
   Waiting time (in ms) accumulates while a process is not running; crossing a threshold triggers a priority boost (aging).
5. **Why sample metrics every second?**  
   1 Hz polling keeps UI responsive without overwhelming the Flask server, matching the tick granularity of the simulation.
6. **How does bottleneck detection work?**  
   CPU bottlenecks are detected when ready queue length exceeds 8 processes, triggering aggressive priority boosts. Memory pressure is detected when utilization > 85% or demand exceeds allocation by 20%, activating enhanced reallocation.
7. **What performance metrics are tracked?**  
   The system tracks throughput (processes per 100 ms), average waiting time, average turnaround time, completed processes count, and ready queue length for comprehensive performance analysis.

---

## ✅ Verification Checklist

- [x] Flask server boots with `python app.py`.  
- [x] Start/Stop buttons toggle simulation.  
- [x] Processes can be added via all three modes.  
- [x] Charts refresh in near real-time.  
- [x] README contains screenshots placeholder & viva prep.  
- [x] At least seven revision checkpoints outlined.  
- [x] Comments added to critical functions.


