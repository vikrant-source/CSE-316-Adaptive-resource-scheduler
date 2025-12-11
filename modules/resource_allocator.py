from typing import Dict, List


class ResourceAllocator:
    """
    Working-set inspired allocator that distributes frames dynamically.

    Each process is guaranteed a minimum frame set, and the remaining pool
    is shared proportional to the most recent working-set estimate.
    """

    def __init__(self, total_frames: int = 256, min_frames: int = 4):
        self.total_frames = total_frames
        self.min_frames = min_frames
        self.allocations: Dict[str, int] = {}
        self.demands: Dict[str, int] = {}

    def register_process(self, pid: str, demand_pages: int):
        """Track a process entering memory management."""
        self.demands[pid] = max(demand_pages, self.min_frames)
        self.allocations.setdefault(pid, self.min_frames)
        self.rebalance({})

    def release_process(self, pid: str):
        """Release frames when a process finishes."""
        self.allocations.pop(pid, None)
        self.demands.pop(pid, None)

    def rebalance(self, processes):
        """
        Redistribute frames using the latest working-set estimates.
        
        Implements adaptive reallocation: when memory pressure is detected,
        more aggressive redistribution occurs to prevent bottlenecks.

        'processes' is a mapping of pid -> Process records supplied by the
        scheduler so that allocator decisions remain decoupled.
        """
        if not processes:
            return

        total_demand = 0
        for pid, proc in processes.items():
            if proc.state == "finished":
                continue
            estimate = max(proc.working_set_estimate or proc.memory_pages, self.min_frames)
            self.demands[pid] = estimate
            total_demand += estimate

        if total_demand == 0:
            return

        # Detect pressure and adjust allocation strategy
        pressure = self.detect_memory_pressure()
        
        for pid, demand in self.demands.items():
            share = demand / total_demand
            # Under pressure: more aggressive allocation to high-demand processes
            if pressure and demand > self.min_frames * 2:
                # Boost allocation for memory-intensive processes
                share *= 1.15
            frames = max(self.min_frames, int(share * self.total_frames))
            self.allocations[pid] = frames

    def detect_memory_pressure(self) -> bool:
        """
        Detect memory bottleneck: when total demand exceeds available frames.
        
        Returns True if memory pressure is high, triggering reallocation.
        """
        total_allocated = sum(self.allocations.values())
        total_demand = sum(self.demands.values())
        utilization = (total_allocated / self.total_frames) * 100 if self.total_frames > 0 else 0
        
        # Pressure if utilization > 85% or demand significantly exceeds allocation
        return utilization > 85 or (total_demand > total_allocated * 1.2)
    
    def get_memory_snapshot(self) -> List[Dict]:
        """Expose allocation summary for the dashboard."""
        return [
            {
                "pid": pid,
                "frames": frames,
                "demand": self.demands.get(pid, 0),
            }
            for pid, frames in self.allocations.items()
        ]


