package forgetable.gateway.protocol;

/** A commander as Forge's PlayerView tracks it (phase 039): its name and how often it was cast from the command zone. */
public record CommanderState(String name, int casts) {}
