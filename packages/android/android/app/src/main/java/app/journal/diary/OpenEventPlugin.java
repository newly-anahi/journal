package app.journal.diary;

import android.content.ActivityNotFoundException;
import android.content.ContentUris;
import android.content.Intent;
import android.net.Uri;
import android.provider.CalendarContract;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

/**
 * Opens one event in the phone's calendar app. Needs no permission: opening isn't writing.
 * A plugin of its own: the page can tell which plugins an installed app has, not which methods.
 */
@CapacitorPlugin(name = "OpenEvent")
public class OpenEventPlugin extends Plugin {

    // The event's `id`, and one occurrence's `begin` and `end` in epoch ms.
    @PluginMethod
    public void open(PluginCall call) {
        long id = call.getData().optLong("id", -1);
        long begin = call.getData().optLong("begin", -1);
        long end = call.getData().optLong("end", -1);
        if (id < 0 || begin < 0 || end < begin) {
            call.reject("No event to open");
            return;
        }

        Uri event = ContentUris.withAppendedId(CalendarContract.Events.CONTENT_URI, id);
        // Without them a repeating event opens on its first day.
        Intent intent = new Intent(Intent.ACTION_VIEW, event)
            .putExtra(CalendarContract.EXTRA_EVENT_BEGIN_TIME, begin)
            .putExtra(CalendarContract.EXTRA_EVENT_END_TIME, end);

        try {
            getActivity().startActivity(intent);
        } catch (ActivityNotFoundException e) {
            call.reject("This phone has no calendar app");
            return;
        }

        call.resolve();
    }
}
