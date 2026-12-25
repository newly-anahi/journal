package app.journal.diary;

import android.content.ActivityNotFoundException;
import android.content.Intent;
import android.net.Uri;
import android.os.Build;
import android.provider.Settings;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

/**
 * Opens Android's notification settings for this app.
 * A plugin of its own: the page can tell which plugins an installed app has, not which methods.
 */
@CapacitorPlugin(name = "NotificationSettings")
public class NotificationSettingsPlugin extends Plugin {

    @PluginMethod
    public void open(PluginCall call) {
        try {
            getActivity().startActivity(settingsIntent());
        } catch (ActivityNotFoundException e) {
            call.reject("Couldn't open Android's settings");
            return;
        }

        call.resolve();
    }

    private Intent settingsIntent() {
        String packageName = getContext().getPackageName();
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            return new Intent(Settings.ACTION_APP_NOTIFICATION_SETTINGS).putExtra(Settings.EXTRA_APP_PACKAGE, packageName);
        }

        // No notification screen yet: the app's details screen leads there.
        Uri app = Uri.fromParts("package", packageName, null);
        return new Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS, app);
    }
}
