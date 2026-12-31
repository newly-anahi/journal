package app.journal.diary;

import android.content.Intent;
import app.journal.diary.widgets.CopyFile;
import app.journal.diary.widgets.WidgetRefresh;
import app.journal.diary.widgets.WidgetTap;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import java.io.IOException;

/**
 * Keeps the page's copy for the home screen widgets, and passes on their taps.
 * The copy holds names: never logged.
 * A plugin of its own: the page can tell which plugins an installed app has, not which methods.
 */
@CapacitorPlugin(name = "Widgets")
public class WidgetsPlugin extends Plugin {

    @PluginMethod
    public void save(PluginCall call) {
        String copy = call.getString("copy");
        if (copy == null) {
            call.reject("Nothing to show on the widgets");
            return;
        }

        try {
            CopyFile.write(getContext(), copy);
        } catch (IOException e) {
            call.reject("Couldn't update the widgets");
            return;
        }

        WidgetRefresh.drawLater(getContext());
        call.resolve();
    }

    // For Lock and a lost session: the widgets say "Locked" from now on.
    @PluginMethod
    public void remove(PluginCall call) {
        try {
            CopyFile.lock(getContext());
        } catch (IOException e) {
            call.reject("Couldn't clear the widgets");
            return;
        } finally {
            WidgetRefresh.drawLater(getContext());
        }

        call.resolve();
    }

    // Capacitor hands the start's intent over too.
    @Override
    protected void handleOnNewIntent(Intent intent) {
        WidgetTap tap = WidgetTap.read(intent);
        if (tap == null) return;

        WidgetTap.forget(intent);
        JSObject data = new JSObject().put("place", tap.place);
        if (tap.day != null) data.put("day", tap.day);
        // Kept until the page listens.
        notifyListeners("tap", data, true);
    }
}
