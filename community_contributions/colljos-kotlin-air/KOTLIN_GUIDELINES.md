# KOTLIN_GUIDELINES.md

Guidance for Agents when working on Kotlin projects.

## Project Overview

This is a Kotlin application built with **Hexagonal Architecture** (Ports and Adapters). The goal is a clean, testable core with technology details pushed to the edges. Prefer clarity and simplicity over cleverness.

## Architecture

Organize code into three concentric layers:

- **Domain** — Entities, value objects, domain services, and business rules. Pure Kotlin, no framework or I/O dependencies.
- **Application** — Use cases and port definitions (interfaces). Orchestrates the domain; depends only on the domain.
- **Adapters** — Driving adapters (HTTP, CLI, messaging) and driven adapters (persistence, external APIs). Implement ports and translate between the outside world and the core.

**Dependency rule:** dependencies point inward. The domain knows nothing about Ktor, databases, or serialization formats. Ports belong to the application layer; adapters depend on ports, never the reverse.

Suggested package layout:

```text
com.example.app
├── domain
│   ├── model
│   └── service
├── application
│   ├── port
│   │   ├── inbound
│   │   └── outbound
│   └── usecase
└── adapter
    ├── inbound
    │   ├── http
    │   └── cli
    └── outbound
        ├── persistence
        └── client
```

## Kotlin Preferences

Use native Kotlin constructs and libraries first. Avoid adding a dependency when the standard library already solves the problem.

- **Language:** data classes, sealed interfaces/classes, value classes, extension functions, scope functions, and `when` expressions.
- **Collections:** immutable collections (`listOf`, `mapOf`, `setOf`) by default; expose `List`/`Map`/`Set` rather than mutable types.
- **Concurrency:** coroutines and structured concurrency (`coroutineScope`, `supervisorScope`); avoid raw threads and blocking calls in suspend functions.
- **Serialization:** `kotlinx.serialization` with `@Serializable`; keep DTOs in adapters and map them to domain types.
- **I/O:** `kotlinx-io` or `java.nio` where appropriate; use `use` for resource management.
- **Date and time:** `kotlinx-datetime` (`Instant`, `LocalDate`, `Clock`); inject `Clock` for testability.
- **Testing:** `kotlin.test` and coroutine test utilities; prefer fakes over mocks at port boundaries.

## Frameworks

- **Ktor** — HTTP driving adapter. Keep routes thin: validate input, call a use case, map the result. Do not put business logic in routes or plugins.
- **Embabel** — Agentic/application workflow orchestration. Keep workflow definitions in the application layer and isolate external actions behind ports.
- **Koog** — AI agent workflows. Treat agents as adapters or application services; keep prompts and model clients out of the domain.

## Design and Architecture Patterns

Apply patterns only when they earn their place:

- **Ports and Adapters** for all external boundaries.
- **Repository** for persistence access, defined as an outbound port.
- **Use Case / Command** for application operations.
- **Factory** for complex domain object creation.
- **Strategy** for interchangeable algorithms.
- **Decorator** for cross-cutting concerns such as logging, metrics, and retries.
- **Result/Either-style sealed types** for explicit error handling instead of exceptions for expected failures.

## Principles

- **SOLID:** single responsibility per class, depend on abstractions, keep interfaces small and focused.
- **DRY:** extract shared behavior, but do not couple unrelated concepts just to remove duplication.
- **KISS:** prefer the simplest design that satisfies the requirement.
- **YAGNI:** do not build abstractions for hypothetical future needs.
- **Composition over inheritance.**
- **Explicit over implicit:** clear names, explicit types at public boundaries, and no hidden global state.

## Testing

- Unit-test the domain and use cases without frameworks or I/O.
- Test adapters with integration tests against real or in-memory implementations.
- Use fakes for outbound ports; avoid mocking the domain.
- Name tests descriptively: `should reject order when stock is insufficient`.
- Keep tests fast, deterministic, and independent.

## Code Style

- Follow official Kotlin coding conventions and the project's formatter/linter.
- Prefer `val` over `var`; keep functions small and expression-oriented where readable.
- Use meaningful names; avoid abbreviations.
- Handle errors explicitly; do not swallow exceptions.
- Keep public APIs minimal and documented when behavior is non-obvious.

## Commands

Use the project's build tool consistently:

```bash
./gradlew build        # compile and run tests
./gradlew test         # run tests
./gradlew ktlintCheck  # lint, if configured
./gradlew detekt       # static analysis, if configured
```

## Guardrails

- Do not leak framework types into the domain or application layers.
- Do not add dependencies without a clear need.
- Do not put business logic in controllers, routes, or persistence adapters.
- Do not use mutable shared state without explicit synchronization.
- Prefer small, focused changes that preserve the architecture.