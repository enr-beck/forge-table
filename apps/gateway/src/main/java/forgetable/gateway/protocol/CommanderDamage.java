package forgetable.gateway.protocol;

/** Combat damage a player has taken from one commander (phase 039), and the id of the commander's owner. */
public record CommanderDamage(String commander, int ownerId, int damage) {}
