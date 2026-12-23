package forgetable.gateway.protocol;

/**
 * Reference to a card, player or stack item by its id: Forge's trackable id, for a card as in CardState.id. kind is
 * "card", "player" or "stack".
 */
public record EntityRef(String kind, int id) {

    public static EntityRef card(int id) {
        return new EntityRef("card", id);
    }

    public static EntityRef player(int id) {
        return new EntityRef("player", id);
    }

    public static EntityRef stack(int id) {
        return new EntityRef("stack", id);
    }
}
