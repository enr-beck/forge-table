package forgetable.gateway.server;

import forgetable.gateway.draft.DraftSets;
import forgetable.gateway.draft.DraftThemes;
import forgetable.gateway.draft.ForgeCubes;
import forgetable.gateway.protocol.ClientMessage;
import forgetable.gateway.protocol.ServerMessage;

/**
 * Messages about drafts and sealed events (phase 010), and the draft seat of this connection. It is independent of the
 * room: a drafter keeps it while playing a match.
 */
final class DraftMessages {

    private final Session session;
    private final RoomRegistry registry;

    private volatile DraftPod pod;
    private volatile DraftSeat seat;

    DraftMessages(Session session, RoomRegistry registry) {
        this.session = session;
        this.registry = registry;
    }

    /** False = not one of these messages. */
    boolean handle(ClientMessage message) {
        if (message instanceof ClientMessage.ReplayDraft m) {
            registry.replays().start(m.log(), session::send);
        } else if (message instanceof ClientMessage.GetDraftSets) {
            session.send(new ServerMessage.DraftSets(
                    DraftSets.cached(), registry.draftSettings().defaultSet(), ForgeCubes.list(), DraftThemes.list()));
        } else if (message instanceof ClientMessage.CreateDraft m) {
            requireNoSeat();
            enter(registry.createDraft(m));
        } else if (message instanceof ClientMessage.JoinDraft m) {
            requireNoSeat();
            session.attempt(() -> enter(registry.joinDraft(m.code(), m.playerName())));
        } else if (message instanceof ClientMessage.ResumeDraft m) {
            requireNoSeat();
            session.attempt(() -> enter(registry.resumeDraft(m.token())));
        } else if (message instanceof ClientMessage.ConfigureDraft m) {
            requireDraft().configure(requireSeat(), m);
        } else if (message instanceof ClientMessage.StartDraft) {
            requireDraft().start(requireSeat());
        } else if (message instanceof ClientMessage.DraftPickMessage m) {
            requireDraft().pick(requireSeat(), m.step(), m.index());
        } else if (message instanceof ClientMessage.HandToAi m) {
            requireDraft().handToAi(requireSeat(), m.seat());
        } else if (message instanceof ClientMessage.SubmitDraftDeck m) {
            session.send(requireDraft().submitDeck(requireSeat(), m.main(), m.lands()));
        } else if (message instanceof ClientMessage.SuggestLands m) {
            session.send(requireDraft().suggestLands(requireSeat(), m.main()));
        } else if (message instanceof ClientMessage.SuggestDeck) {
            session.send(requireDraft().suggestDeck(requireSeat()));
        } else if (message instanceof ClientMessage.ChooseOpponent m) {
            requireDraft().chooseOpponent(requireSeat(), m.seat());
        } else if (message instanceof ClientMessage.LeaveDraft) {
            DraftPod p = requireDraft();
            DraftSeat s = requireSeat();
            pod = null;
            seat = null;
            registry.leaveDraft(p, s);
        } else {
            return false;
        }
        return true;
    }

    private void enter(RoomRegistry.DraftMembership m) {
        pod = m.pod();
        seat = m.seat();
        m.pod().attach(m.seat(), session, m.token());
        if (session.isClosed()) {
            detachSeat();
        }
    }

    private void requireNoSeat() {
        if (seat != null) {
            throw new RoomException(
                    "already_in_draft", "This connection already has a draft seat. Send leaveDraft first.");
        }
    }

    private DraftPod requireDraft() {
        DraftPod p = pod;
        if (p == null) {
            throw new RoomException("no_draft", "Create or join a draft first.");
        }
        return p;
    }

    private DraftSeat requireSeat() {
        DraftSeat s = seat;
        if (s == null) {
            throw new RoomException("no_draft", "Create or join a draft first.");
        }
        return s;
    }

    void detachSeat() {
        DraftPod p = pod;
        DraftSeat ds = seat;
        if (p != null && ds != null) {
            p.detach(ds, session);
        }
        pod = null;
        seat = null;
    }

    /** The seat is gone (draft removed, or opened in another window). */
    void forget() {
        pod = null;
        seat = null;
    }
}
