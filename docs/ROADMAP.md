# Roadmap

| Milestone | Scope | Exit criteria |
|---|---|---|
| Public release candidate | Sanitized V7.5.1, unified synchronization, setup instructions, generated sample, 19 offline tests | No known private identifiers or data in repository; CI passes |
| Reliability validation | Live sample setup, mixed/partial saves, corrections, carryover, backup and restore | Manual acceptance checklist completed with evidence |
| Performance profiling | Measure cold/warm latency and API call counts | Publish reproducible measured benchmarks |
| Training refinement | Independent Sunday timer/log, context-aware graphs, season review | End-to-end tests preserve original programme credit |
| Modular refactor | Separate synchronization, training, analytics and client UI modules | Existing regression suite and live checks pass |
| Stable public release | Review security, documentation and licensing | Explicit release criteria and tagged v1.0.0 |

Gym profiles and workout rescheduling are intentionally out of scope for the current release. No external fitness API is integrated. A multi-user service would require a new security and storage design.
