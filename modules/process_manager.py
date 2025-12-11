import math
import random
import threading
import time
import uuid
from dataclasses import dataclass, field
from typing import Dict, List, Optional


@dataclass
class Process:
    """
    Lightweight model of a process under the adaptive scheduler.

    Tracks both CPU-burst state and memory demand estimates so that
    scheduler and allocator modules can cooperate.
    """

    pid: str
    burst_time: int
    remaining_burst: int
    priority: int
    memory_pages: int
    io_bound: bool = False
    state: str = "ready"
    waiting_ticks: int = 0
    last_run_ts: float = field(default_factory=time.time)
    working_set_estimate: int = field(default=0)

    def to_dict(self) -> Dict:
        """Serialize the process for API responses."""
        return {
            "pid": self.pid,
            "burst_time": self.burst_time,
            "remaining_burst": self.remaining_burst,
            "priority": self.priority,
            "memory_pages": self.memory_pages,
            "working_set": self.working_set_estimate,
            "io_bound": self.io_bound,
            "state": self.state,
        }


class ProcessManager:
    """
    Coordinates CPU scheduling and interacts with the resource allocator.

    The hybrid scheduler blends Dynamic Round-Robin (variable quantum) with
    priority feedback queues. Priority values are lower-is-better, and
    starvation boosts happen whenever a process waits beyond a threshold.
    """

    def __init__(self, allocator, tick_duration: float = 0.2):
        self.allocator = allocator
        self.tick_duration = tick_duration
        self.processes: Dict[str, Process] = {}
        self.timeline: List[Dict] = []
        self.cpu_busy_ticks = 0
        self.cpu_total_ticks = 0
        self.lock = threading.Lock()
        self._running = False
        self._stop_event = threading.Event()
        self._thread: Optional[threading.Thread] = None
        # Performance metrics for bottleneck detection
        self.completed_processes = 0
        self.total_waiting_time = 0
        self.total_turnaround_time = 0
        self.process_start_times: Dict[str, float] = {}
        self.process_completion_times: List[float] = []
        # Rolling window for recent CPU utilization (last 50 ms slices)
        self.recent_busy_ticks = []
        self.recent_total_ticks = []
        self.window_size = 50

    def start(self):
        """Start the simulation thread if it is not already running."""
        if self._running:
            return

        self._running = True
        self._stop_event.clear()
        # Reset rolling window when starting fresh
        if self.cpu_total_ticks == 0:
            self.recent_busy_ticks = []
            self.recent_total_ticks = []
        self._thread = threading.Thread(target=self._run_loop, daemon=True)
        self._thread.start()

    def stop(self):
        """Stop the simulation loop gracefully."""
        if not self._running:
            return

        self._stop_event.set()
        if self._thread:
            self._thread.join(timeout=2)
        self._running = False

    def _generate_pid(self) -> str:
        return f"P{str(uuid.uuid4())[:4]}"

    def add_process(
        self,
        burst_time: int,
        priority: int,
        memory_pages: int,
        io_bound: bool = False,
    ) -> Dict:
        """
        Register a process with both scheduler and allocator.

        Burst time is in milliseconds, memory_pages approximates demand, and
        io_bound flag increases the chance of short CPU bursts.
        """
        pid = self._generate_pid()
        process = Process(
            pid=pid,
            burst_time=burst_time,
            remaining_burst=burst_time,
            priority=max(0, priority),
            memory_pages=max(1, memory_pages),
            io_bound=io_bound,
        )

        with self.lock:
            self.processes[pid] = process
            self.allocator.register_process(pid, process.memory_pages)
            self.process_start_times[pid] = time.time()

        return process.to_dict()

    def add_random_process(self) -> Dict:
        """Create a single random process for quick experiments."""
        burst = random.randint(6, 40)
        priority = random.randint(0, 4)
        memory = random.randint(4, 32)
        io_bound = random.random() < 0.4
        return self.add_process(burst, priority, memory, io_bound)

    def generate_workload(self, intensity: str) -> Dict:
        """
        Inject a workload preset: light, medium, or heavy.

        Returns metrics snapshot after enqueuing the batch.
        """
        presets = {
            "light": (3, 12, 4, 16),
            "medium": (6, 40, 8, 32),
            "heavy": (10, 60, 16, 48),
        }
        count, max_burst, min_mem, max_mem = presets.get(
            intensity.lower(), presets["medium"]
        )
        created = []
        for _ in range(count):
            process = self.add_process(
                burst_time=random.randint(6, max_burst),
                priority=random.randint(0, 6),
                memory_pages=random.randint(min_mem, max_mem),
                io_bound=random.random() < 0.5,
            )
            created.append(process)
        return {"workload": intensity, "created": created}

    def _run_loop(self):
        """Main loop that performs scheduling slices indefinitely."""
        while not self._stop_event.is_set():
            with self.lock:
                ready = [
                    proc
                    for proc in self.processes.values()
                    if proc.state in {"ready", "running", "blocked"}
                    and proc.remaining_burst > 0
                ]
                if not ready:
                    self.cpu_total_ticks += 1
                    # Track idle time in rolling window
                    self.recent_busy_ticks.append(0)
                    self.recent_total_ticks.append(1)
                    if len(self.recent_busy_ticks) > self.window_size:
                        self.recent_busy_ticks.pop(0)
                        self.recent_total_ticks.pop(0)
                    idle = self.tick_duration
                    next_sleep = idle
                    self._maybe_release_finished()
                else:
                    # Choose next candidate based on priority feedback
                    ready_count = len(ready)
                    cpu_bottleneck = ready_count > 8
                    for proc in ready:
                        self._apply_feedback(proc, cpu_bottleneck)
                    ready.sort(key=lambda p: (p.priority, p.waiting_ticks * -1))
                    current = ready[0]
                    quantum = self._dynamic_quantum(len(ready))
                    slice_ticks = min(quantum, current.remaining_burst)
                    self._execute_slice(current, slice_ticks)
                    next_sleep = self.tick_duration * slice_ticks
            time.sleep(next_sleep)

    def _execute_slice(self, process: Process, slice_ticks: int):
        """Run a process for slice_ticks and update accounting."""
        process.state = "running"
        for _ in range(slice_ticks):
            process.remaining_burst -= 1
            process.last_run_ts = time.time()
            process.working_set_estimate = max(
                process.memory_pages,
                int(process.memory_pages * random.uniform(0.6, 1.4)),
            )
            self.cpu_busy_ticks += 1
            self.cpu_total_ticks += 1
            # Track busy time in rolling window
            self.recent_busy_ticks.append(1)
            self.recent_total_ticks.append(1)
            if len(self.recent_busy_ticks) > self.window_size:
                self.recent_busy_ticks.pop(0)
                self.recent_total_ticks.pop(0)
            self._age_other_processes(exclude=process.pid)
            if process.remaining_burst <= 0:
                process.state = "finished"
                # Track completion metrics
                completion_time = time.time()
                start_time = self.process_start_times.get(process.pid, completion_time)
                turnaround = completion_time - start_time
                self.total_turnaround_time += turnaround
                self.completed_processes += 1
                self.process_completion_times.append(completion_time)
                self.allocator.release_process(process.pid)
                break
            # Random I/O blocking to showcase priority boost
            if process.io_bound and random.random() < 0.15:
                process.state = "blocked"
                break
        else:
            # If loop didn't break, process returns to ready
            if process.state != "finished":
                process.state = "ready"

        self.timeline.append(
            {
                "pid": process.pid,
                "duration": slice_ticks,
                "remaining": process.remaining_burst,
                "timestamp": time.time(),
            }
        )
        self.timeline = self.timeline[-24:]
        self.allocator.rebalance(self.processes)
        self._maybe_release_finished()

    def _age_other_processes(self, exclude: str):
        """Age waiting processes to estimate starvation."""
        for pid, proc in self.processes.items():
            if pid == exclude or proc.state in {"finished"}:
                continue
            proc.waiting_ticks += 1
            if proc.state == "blocked" and proc.waiting_ticks > 4:
                proc.state = "ready"

    def _maybe_release_finished(self):
        """Clear finished processes from allocator quickly."""
        finished = [pid for pid, proc in self.processes.items() if proc.state == "finished"]
        for pid in finished:
            self.allocator.release_process(pid)

    def _dynamic_quantum(self, ready_count: int) -> int:
        """Quantum grows sub-linearly with the size of the ready queue."""
        base = 2
        adjustment = math.ceil(math.log2(max(ready_count, 1) + 1))
        return max(1, min(8, base + adjustment))

    def _apply_feedback(self, proc: Process, cpu_bottleneck: bool = False):
        """
        Priority boosts when the process is starving or I/O bound.
        
        Also implements bottleneck prevention by detecting system-wide
        pressure and adjusting priorities more aggressively.
        """
        starvation_threshold = 10
        
        if proc.waiting_ticks > starvation_threshold:
            # More aggressive boost if CPU bottleneck detected
            boost = 2 if cpu_bottleneck else 1
            proc.priority = max(0, proc.priority - boost)
            proc.waiting_ticks = 0
        if proc.io_bound:
            proc.priority = max(0, proc.priority - 1)
        
        # Track waiting time for metrics
        if proc.state == "ready":
            self.total_waiting_time += 1

    def get_metrics(self) -> Dict:
        """
        Expose a snapshot of scheduler + allocator state with performance metrics.
        
        Includes bottleneck detection and system performance indicators for
        real-time resource allocation optimization.
        """
        with self.lock:
            # Use rolling window for more accurate recent utilization
            # Falls back to cumulative if window is too small
            if len(self.recent_total_ticks) >= 10:
                recent_busy = sum(self.recent_busy_ticks)
                recent_total = sum(self.recent_total_ticks)
                utilization = (recent_busy / recent_total * 100) if recent_total > 0 else 0
            else:
                # Use cumulative for initial period
                utilization = (
                    (self.cpu_busy_ticks / self.cpu_total_ticks) * 100
                    if self.cpu_total_ticks
                    else 0
                )
            
            # Calculate performance metrics
            active_processes = [p for p in self.processes.values() 
                              if p.state != "finished"]
            ready_count = len([p for p in active_processes 
                             if p.state in {"ready", "running"}])
            
            # Throughput: processes completed per 100 ms-equivalent slices
            throughput = (self.completed_processes / max(self.cpu_total_ticks, 1)) * 100
            
            # Average waiting time
            avg_waiting = (self.total_waiting_time / max(len(active_processes), 1))
            
            # Average turnaround time
            avg_turnaround = (self.total_turnaround_time / max(self.completed_processes, 1))
            
            # Bottleneck detection
            cpu_bottleneck = ready_count > 8
            memory_pressure = self.allocator.detect_memory_pressure()
            
            process_payload = [proc.to_dict() for proc in self.processes.values()]
            memory_view = self.allocator.get_memory_snapshot()
            
            return {
                "cpu_utilization": round(utilization, 2),
                "processes": process_payload,
                "memory": memory_view,
                "timeline": self.timeline[-12:],
                "running": self._running and not self._stop_event.is_set(),
                # Performance metrics
                "throughput": round(throughput, 2),
                "avg_waiting_time": round(avg_waiting, 2),
                "avg_turnaround_time": round(avg_turnaround, 2),
                "completed_processes": self.completed_processes,
                "ready_queue_length": ready_count,
                # Bottleneck indicators
                "cpu_bottleneck": cpu_bottleneck,
                "memory_pressure": memory_pressure,
            }


