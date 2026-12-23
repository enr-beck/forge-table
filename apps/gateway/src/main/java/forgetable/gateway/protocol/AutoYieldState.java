package forgetable.gateway.protocol;

/**
 * An ability Forge handles by itself. answer: "pass" (it passes priority for it, phase 018), "yes" or "no" (its
 * answer to the "you may" question, phase 076). text: as it was on the stack.
 */
public record AutoYieldState(int id, String text, String answer) {}
