# ADR-004: BullMQ on Redis replaces JCL batch scheduling and MQ

**Status**: Accepted
**Date**: 2024-03-01

## Context

The original system had two async processing patterns:

1. **JCL batch jobs** — nightly settlement jobs (POSTTRAN, INTCALC, CREASTMT) submitted to the z/OS Job Entry Subsystem (JES2) and executed sequentially by the internal job scheduler. These ran on a fixed overnight schedule.

2. **IBM MQ (WebSphere MQ)** — used by `COPAUA0C.cbl` to receive real-time authorization requests from POS terminals and process them asynchronously. The program consumed messages from a trigger queue.

Both patterns share a need for: reliable job delivery (no lost jobs on restart), queue depth visibility, retry on failure, and concurrency control.

## Decision

Use a single **BullMQ** library backed by **Redis 7** to replace both patterns.

| Legacy | Replacement |
|--------|-------------|
| JES2 + JCL POSTTRAN | BullMQ Queue `transaction-posting`, Kubernetes CronJob at 2AM |
| JES2 + JCL INTCALC  | BullMQ Queue `interest-calculation`, Kubernetes CronJob at 3AM |
| JES2 + JCL CREASTMT | BullMQ Queue `statement-generation`, Kubernetes CronJob at 4AM |
| JES2 + JCL CBPAUP0J | BullMQ Queue `authorization-purge`, Kubernetes CronJob Sunday 1AM |
| IBM MQ trigger queue | BullMQ Queue `auth.requests`, Worker with concurrency 500 |

All queues share the same Redis instance. Jobs are submitted via `submitJob.ts` (a CLI entry point that replaces JCL job card submission) or directly by the authorization consumer.

**Why not separate infrastructure for batch vs. real-time?**

- A single Redis instance is operationally simpler than maintaining both Redis and an IBM MQ broker.
- BullMQ supports both delayed jobs (for scheduled batch work) and immediate processing (for real-time authorization), unifying both patterns under one abstraction.
- Redis AOF persistence ensures jobs survive API pod restarts — equivalent to JES2's job queue persistence across IPLs.

## Consequences

**Positive:**
- One queue infrastructure for all async work — single Redis instance to monitor and operate.
- BullMQ's Bull Board (optional) provides a dashboard equivalent to JES2 spool monitoring.
- `concurrencyPolicy: Forbid` in Kubernetes CronJobs replicates JCL's sequential job stream — only one instance of each batch job runs at a time.
- The authorization Worker's `concurrency: 500` replicates MQ's ability to process many messages in parallel.

**Negative / trade-offs:**
- Redis is an additional operational dependency that VSAM and z/OS systems did not require.
- BullMQ's `QueueEvents` pattern for `submitAuthorizationRequest()` (request-reply over a queue) adds latency vs. IBM MQ's native request-reply; 10-second timeout is generous but adds worst-case authorization latency.
- Redis must be persisted with `appendonly yes` in production to prevent job loss on restart — not configured in the development `docker-compose.yml`.
