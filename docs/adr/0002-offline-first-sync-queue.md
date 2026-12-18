---
status: accepted
---

# Offline-First Local SQLite Sync Queue and Mobile-First Delivery

We persist all Trip starts, ~1 Hz telemetry summaries, opt-in Mileage, Driver Acknowledgements, and Safety Alerts locally in SQLite behind the `SyncQueue` module using idempotent client identifiers, flushing opportunistically over `BackendTransport` when connectivity returns—and we build the mobile application against this seam first before implementing Phase 2 backend changes.

## Considered Options

- **Online-only Trips coupled directly to REST and WebSockets**: Rejected because drivers routinely pass through tunnels and rural dead zones where dropping a connection would kill trip logging, and mobile development would stall waiting for backend P0 fixes.

## Consequences

- Authenticated Drivers can start, run, and complete Trips completely offline without interrupting safety detection or losing historical records.
- Automated tests can exercise `SyncQueue` deterministically against a local in-memory SQLite instance without extra repository mocks.
- Phase 2 backend endpoints must accept client-generated idempotency keys for batch Trip and Safety Alert ingestion and must allow stopping Trips regardless of Safety State (`warning` or `critical`).
