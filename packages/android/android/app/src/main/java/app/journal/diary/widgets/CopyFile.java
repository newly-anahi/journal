package app.journal.diary.widgets;

import android.content.Context;
import android.util.AtomicFile;
import java.io.File;
import java.io.FileOutputStream;
import java.io.IOException;
import java.nio.charset.StandardCharsets;
import org.json.JSONArray;
import org.json.JSONException;
import org.json.JSONObject;

/**
 * The page's copy in the app's private storage, kept out of backups. It holds
 * names: never logged.
 */
public final class CopyFile {

    private static final String NAME = "widget-copy.json";
    private static final String LOCKED = "{\"locked\":true}";

    private CopyFile() {}

    public static synchronized void write(Context context, String json) throws IOException {
        AtomicFile file = file(context);
        FileOutputStream out = file.startWrite();
        try {
            out.write(json.getBytes(StandardCharsets.UTF_8));
        } catch (IOException e) {
            file.failWrite(out);
            throw e;
        }
        file.finishWrite(out);
    }

    /** Removes the copy. What stays says only that the journal is locked. */
    public static synchronized void lock(Context context) throws IOException {
        // First: no copy at all beats the old one, should the write fail.
        file(context).delete();
        write(context, LOCKED);
    }

    /** Null when there is none, or it can't be read. */
    static synchronized Copy read(Context context) {
        try {
            String json = new String(file(context).readFully(), StandardCharsets.UTF_8);
            return parse(new JSONObject(json));
        } catch (IOException | JSONException | RuntimeException e) {
            return null;
        }
    }

    private static AtomicFile file(Context context) {
        return new AtomicFile(new File(context.getFilesDir(), NAME));
    }

    private static Copy parse(JSONObject json) throws JSONException {
        Copy copy = new Copy();
        if (json.optBoolean("locked")) {
            copy.locked = true;
            return copy;
        }

        JSONArray days = json.getJSONArray("days");
        for (int i = 0; i < days.length(); i++) {
            copy.days.add(parseDay(days.getJSONObject(i)));
        }
        return copy;
    }

    private static Copy.Day parseDay(JSONObject json) throws JSONException {
        Copy.Day day = new Copy.Day(json.getString("day"));
        if (!day.day.matches("\\d{4}-\\d{2}-\\d{2}")) throw new JSONException("No day");

        readRows(json.getJSONArray("todos"), day.todos);
        readRows(json.getJSONArray("habits"), day.habits);

        JSONArray events = json.getJSONArray("events");
        for (int i = 0; i < events.length(); i++) {
            JSONObject event = events.getJSONObject(i);
            day.events.add(
                new Copy.Own(event.getString("name"), event.optInt("start", -1), event.optInt("end", -1))
            );
        }
        return day;
    }

    private static void readRows(JSONArray rows, java.util.List<Copy.Row> into) throws JSONException {
        for (int i = 0; i < rows.length(); i++) {
            JSONObject row = rows.getJSONObject(i);
            String time = row.has("time") ? row.getString("time") : null;
            into.add(new Copy.Row(row.getString("name"), time, row.optBoolean("held")));
        }
    }
}
