package app.journal.diary;

/** One occurrence in the phone's calendar store. The text is someone else's. */
public final class StoredEvent {

    public long id;
    public String title;
    public String location;
    public String description;
    public String calendar;
    /** Null where the store has none. */
    public Integer color;
    public boolean allDay;
    public boolean declined;
    /** Epoch ms. An all-day one's days are UTC midnights, the end after its last. */
    public long begin;
    public long end;
}
