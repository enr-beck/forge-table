# Phase 019 – Pass until the stack is empty

## Scope
With several triggers on the stack every one of them needs an *OK*. Forge can pass until the stack is empty; the client did not offer it (second half of the backlog entry phase 018 came from).

- **Web:** a button below the stack, shown while something is on it.
- **Gateway:** passes it on as Forge's `YieldUpdate.StackYield`.

Out of scope: a setting for what ends it early.

## Decisions
- **With interrupts** (Forge's "Yield to stack", not "Resolve entire stack"): an opponent's spell or an attack on you ends it, so nobody misses a response. What counts is Forge's default (`YIELD_INTERRUPT_ON_*`); abilities and triggers do not end it.
- **No own display:** Forge's prompt says "Yielding until stack clears" and *Cancel* ends it, as with "pass until end of turn".
- **Empty stack:** the gateway drops the click (the last item may just have resolved).
- **Protocol:** version 18: action `passUntilStackEmpty`. The open branch of phase 016 also uses 18; whoever merges later takes the next number.

## Work packages
- [x] Protocol: both sides, fixtures, contract test
- [x] Gateway: `Seat` + test (`AutoYieldTest`, a real game)
- [x] Web: button, texts, test
- [x] `CHANGELOG.md`, `docs/playing.md`, backlog
- [ ] Playwright smoke test (CI, after the push)

## Status log
- 2026-12-19: Phase created and built. Full gateway suite (112 tests) and web tests green; button checked in a browser with fixture messages.

## Open items
- None.
