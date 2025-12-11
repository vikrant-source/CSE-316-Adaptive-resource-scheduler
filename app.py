from flask import Flask, jsonify, render_template, request
from modules.process_manager import ProcessManager
from modules.resource_allocator import ResourceAllocator


def create_app() -> Flask:
    """Application factory to keep global objects in one place."""
    app = Flask(__name__)

    # Shared state instances
    allocator = ResourceAllocator(total_frames=192, min_frames=4)
    manager = ProcessManager(allocator=allocator)

    @app.route("/")
    def index():
        """Serve the dashboard."""
        return render_template("index.html")

    @app.post("/api/start")
    def start_simulation():
        """Start the background simulation loop."""
        manager.start()
        return jsonify({"status": "running"})

    @app.post("/api/stop")
    def stop_simulation():
        """Stop the simulation loop and freeze metrics."""
        manager.stop()
        return jsonify({"status": "stopped"})

    @app.post("/api/add_process")
    def add_process():
        """
        Add a process to the system.

        Supports three modes:
          * payload[type='custom'] with explicit attributes
          * payload[type='random'] for a single random process
          * payload[type='workload'] with 'intensity'
        """
        payload = request.get_json(force=True) or {}
        mode = payload.get("type", "custom")

        if mode == "random":
            response_body = {"process": manager.add_random_process()}
        elif mode == "workload":
            intensity = payload.get("intensity", "medium")
            response_body = manager.generate_workload(intensity=intensity)
        else:
            response_body = {
                "process": manager.add_process(
                    burst_time=int(payload.get("burst_time", 12)),
                    priority=int(payload.get("priority", 2)),
                    memory_pages=int(payload.get("memory_pages", 8)),
                    io_bound=bool(payload.get("io_bound", False)),
                )
            }

        return jsonify(response_body)

    @app.get("/api/metrics")
    def metrics():
        """Expose latest metrics polled by the dashboard."""
        return jsonify(manager.get_metrics())

    # Attach for easy access in other modules/tests
    app.config["allocator"] = allocator
    app.config["manager"] = manager
    return app


if __name__ == "__main__":
    flask_app = create_app()
    flask_app.run(debug=False)

