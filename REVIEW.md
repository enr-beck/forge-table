# Review instructions

Failure in this repo means a player sees information they must not see (an opponent's hand cards,
the library order, face-down or morph cards of others), or the game plays by rules that are not Forge's.
That's always Important.

- A claim about behavior needs a file and a line as evidence.
- If a bug is part of a pattern, say so, so every case gets fixed.
- When the gateway's view filtering or `forgetable.gateway.protocol` changes, check that the filtering still
  uses Forge's visibility (`IMayViewCards`, `CardView.canBeShownTo…`) and that `HiddenInfoTest` covers the case.
- Rules or card logic in `apps/gateway` or `apps/web` (deciding what is legal instead of offering what Forge offers) is Important.
- A protocol change must touch both `packages/protocol` and `forgetable.gateway.protocol`, with fixture and test,
  and raise the protocol version once per phase.
- Session tokens stored or logged in clear, operational limits as constants instead of `FT_` settings, and
  tests that load card images from Scryfall are Important.
- Skip lockfiles, `vendor/forge`, generated fixtures, and anything CI already checks (formatting, lint, types, tests).
- Style and naming are a Nit. Report five of those at most.
