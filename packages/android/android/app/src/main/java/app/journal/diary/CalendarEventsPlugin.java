package app.journal.diary;

import android.Manifest;
import android.content.ActivityNotFoundException;
import android.content.Intent;
import android.net.Uri;
import android.provider.Settings;
import com.getcapacitor.JSArray;
import com.getcapacitor.JSObject;
import com.getcapacitor.PermissionState;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import com.getcapacitor.annotation.Permission;
import java.text.SimpleDateFormat;
import java.util.Date;
import java.util.Locale;
import java.util.TimeZone;
import org.json.JSONObject;

/**
 * Reads the events in Android's own calendar store, where each account's sync puts them.
 * Writes, caches and logs nothing. The page asks for the permission through
 * checkPermissions and requestPermissions, which every plugin has.
 */
@CapacitorPlugin(
    name = "CalendarEvents",
    permissions = { @Permission(alias = "calendar", strings = { Manifest.permission.READ_CALENDAR }) }
)
public class CalendarEventsPlugin extends Plugin {

    // Every occurrence overlapping `from` to `to`, in epoch ms, repeating ones expanded.
    @PluginMethod
    public void events(PluginCall call) {
        long from = call.getData().optLong("from", -1);
        long to = call.getData().optLong("to", -1);
        if (from < 0 || to < from) {
            call.reject("No dates to read the calendar for");
            return;
        }

        read(call, "events", () -> {
            JSArray rows = new JSArray();
            for (StoredEvent event : CalendarStore.events(getContext().getContentResolver(), from, to)) {
                rows.put(toEvent(event));
            }
            return rows;
        });
    }

    @PluginMethod
    public void calendars(PluginCall call) {
        read(call, "calendars", () -> {
            JSArray rows = new JSArray();
            for (StoredCalendar calendar : CalendarStore.calendars(getContext().getContentResolver())) {
                rows.put(toCalendar(calendar));
            }
            return rows;
        });
    }

    // This app's details screen in Android's settings, which leads to its permissions.
    @PluginMethod
    public void openSettings(PluginCall call) {
        Uri app = Uri.fromParts("package", getContext().getPackageName(), null);

        try {
            getActivity().startActivity(new Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS, app));
        } catch (ActivityNotFoundException e) {
            call.reject("Couldn't open Android's settings");
            return;
        }

        call.resolve();
    }

    private interface Rows {
        JSArray read() throws CalendarStore.NoAnswerException;
    }

    // Resolves with every row under `name`, or rejects: never a short list.
    private void read(PluginCall call, String name, Rows rows) {
        if (getPermissionState("calendar") != PermissionState.GRANTED) {
            call.reject("Journal isn't allowed to read your calendar");
            return;
        }

        JSArray read;
        try {
            read = rows.read();
        } catch (CalendarStore.NoAnswerException e) {
            call.reject("The phone's calendar didn't answer");
            return;
        } catch (RuntimeException e) {
            call.reject("The phone's calendar couldn't be read");
            return;
        }

        call.resolve(new JSObject().put(name, read));
    }

    private JSObject toEvent(StoredEvent stored) {
        JSObject event = new JSObject();
        event.put("id", stored.id);
        event.put("title", orNull(stored.title));
        event.put("allDay", stored.allDay);
        if (stored.allDay) {
            event.put("start", toUtcDate(stored.begin));
            event.put("end", toUtcDate(stored.end));
        } else {
            event.put("start", stored.begin);
            event.put("end", stored.end);
        }
        event.put("place", orNull(stored.location));
        event.put("description", orNull(stored.description));
        event.put("calendar", orNull(stored.calendar));
        event.put("color", colorText(stored.color));
        event.put("declined", stored.declined);
        return event;
    }

    private JSObject toCalendar(StoredCalendar stored) {
        JSObject calendar = new JSObject();
        calendar.put("name", orNull(stored.name));
        calendar.put("accountType", orNull(stored.accountType));
        calendar.put("visible", stored.visible);
        calendar.put("synced", stored.synced);
        return calendar;
    }

    // JSONObject drops a key set to Java's null.
    private Object orNull(String text) {
        return text == null ? JSONObject.NULL : text;
    }

    // "#RRGGBB", or null.
    private Object colorText(Integer color) {
        if (color == null) return JSONObject.NULL;

        return String.format(Locale.ROOT, "#%06X", color & 0xFFFFFF);
    }

    // An all-day event is stored at UTC midnight, its end on the day after its last.
    private String toUtcDate(long millis) {
        SimpleDateFormat format = new SimpleDateFormat("yyyy-MM-dd", Locale.ROOT);
        format.setTimeZone(TimeZone.getTimeZone("UTC"));
        return format.format(new Date(millis));
    }
}
