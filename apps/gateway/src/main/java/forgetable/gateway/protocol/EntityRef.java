package forgetable.gateway.protocol;

/** Reference to a card or player by Forge's trackable id. kind is "card" or "player". */
public record EntityRef(String kind, int id) {

    public static EntityRef card(int id) {
        return new EntityRef("card", id);
    }

    public static EntityRef player(int id) {
        return new EntityRef("player", id);
    }
}
