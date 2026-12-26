package app.journal.diary;

import android.app.Activity;
import android.content.ActivityNotFoundException;
import android.content.ContentResolver;
import android.content.Intent;
import android.net.Uri;
import android.os.SystemClock;
import android.provider.CalendarContract;
import android.provider.DocumentsContract;
import android.util.Base64;
import android.view.Window;
import android.view.WindowManager;
import android.widget.Toast;
import androidx.activity.result.ActivityResult;
import com.getcapacitor.JSArray;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.ActivityCallback;
import com.getcapacitor.annotation.CapacitorPlugin;
import java.io.FileNotFoundException;
import java.io.IOException;
import java.io.OutputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.util.StringJoiner;

/**
 * Switches Tailscale on for the web app (plugin methods) and for the local
 * error page, which has no bridge and uses journal-shell:// links.
 * Also saves the web app's files, since its WebView can't download them,
 * opens a new event in the calendar app, keeps the screen on and matches the
 * system bars' icons to the page.
 */
@CapacitorPlugin(name = "JournalShell")
public class JournalShellPlugin extends Plugin {

    private static final String TAILSCALE = "com.tailscale.ipn";
    private static final String CONNECT_ACTION = TAILSCALE + ".CONNECT_VPN";
    private static final String PLAY_STORE_URL = "https://play.google.com/store/apps/details?id=" + TAILSCALE;
    private static final int REQUEST_TIMEOUT_MS = 2000;
    private static final long POLL_INTERVAL_MS = 2000;
    private static final long GIVE_UP_MS = 30000;
    // By ISO weekday, Monday first.
    private static final String[] RULE_DAYS = { "MO", "TU", "WE", "TH", "FR", "SA", "SU" };

    // The running health poll. Read and written on the UI thread only.
    private Thread poll;

    // The file waiting on "Save as". Held only in memory: decrypted audio never goes to app storage.
    // Not left in the call either: Android saves the call's data with the activity, and a few MB there
    // crashes with TransactionTooLargeException.
    private volatile byte[] pendingFile;

    @PluginMethod
    public void connectTailscale(PluginCall call) {
        askTailscaleToConnect();
        call.resolve();
    }

    @PluginMethod
    public void openTailscale(PluginCall call) {
        openTailscaleApp();
        call.resolve();
    }

    // The calendar app's own editor saves the event, so no calendar permission.
    @PluginMethod
    public void blockTime(PluginCall call) {
        String title = call.getString("title");
        if (title == null) {
            call.reject("Nothing to block time for");
            return;
        }

        Intent intent = new Intent(Intent.ACTION_INSERT)
            .setData(CalendarContract.Events.CONTENT_URI)
            .putExtra(CalendarContract.Events.TITLE, title);

        // All three or none: without them the editor picks the time.
        String rule = "FREQ=WEEKLY";
        long start = call.getData().optLong("start");
        Integer minutes = call.getInt("minutes");
        JSArray days = call.getArray("days");
        if (start > 0 && minutes != null && days != null) {
            intent
                .putExtra(CalendarContract.EXTRA_EVENT_BEGIN_TIME, start)
                .putExtra(CalendarContract.EXTRA_EVENT_END_TIME, start + minutes * 60_000L);
            rule += ";BYDAY=" + byDay(days);
        }
        intent.putExtra(CalendarContract.Events.RRULE, rule);

        try {
            getActivity().startActivity(intent);
        } catch (ActivityNotFoundException e) {
            call.reject("This phone has no calendar app");
            return;
        }

        call.resolve();
    }

    @PluginMethod
    public void keepScreenOn(PluginCall call) {
        boolean on = call.getBoolean("on", false);

        getActivity().runOnUiThread(() -> {
            Window window = getActivity().getWindow();
            if (on) {
                window.addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
            } else {
                window.clearFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
            }
            call.resolve();
        });
    }

    @PluginMethod
    public void matchSystemBars(PluginCall call) {
        boolean dark = call.getBoolean("dark", false);

        getActivity().runOnUiThread(() -> {
            ((MainActivity) getActivity()).matchSystemBars(dark);
            call.resolve();
        });
    }

    @PluginMethod
    public void saveFile(PluginCall call) {
        String filename = call.getString("filename");
        String mimeType = call.getString("mimeType");
        String base64 = call.getString("base64");
        if (filename == null || mimeType == null || base64 == null) {
            call.reject("Nothing to save");
            return;
        }
        if (pendingFile != null) {
            call.reject("Already saving a file");
            return;
        }

        pendingFile = Base64.decode(base64, Base64.DEFAULT);
        call.getData().remove("base64");

        Intent intent = new Intent(Intent.ACTION_CREATE_DOCUMENT)
            .addCategory(Intent.CATEGORY_OPENABLE)
            // Without a ";codecs=..." parameter.
            .setType(mimeType.split(";")[0])
            .putExtra(Intent.EXTRA_TITLE, filename);
        try {
            startActivityForResult(call, intent, "onSaveLocationPicked");
        } catch (ActivityNotFoundException e) {
            pendingFile = null;
            call.reject("This phone has no app for saving files");
        }
    }

    @ActivityCallback
    private void onSaveLocationPicked(PluginCall call, ActivityResult result) {
        byte[] file = pendingFile;
        pendingFile = null;

        Intent data = result.getData();
        Uri uri = data == null ? null : data.getData();
        // Backed out of "Save as".
        if (result.getResultCode() != Activity.RESULT_OK || uri == null) {
            if (call != null) call.resolve();
            return;
        }

        // Android killed the app behind "Save as", taking the bytes with it.
        if (file == null) {
            getBridge().execute(() -> deleteDocument(uri));
            // The page reloaded too, so nothing there hears the rejection.
            Toast.makeText(getContext(), "File not saved. Try again", Toast.LENGTH_LONG).show();
            if (call != null) call.reject("Try again");
            return;
        }

        getBridge().execute(() -> writeDocument(call, uri, file));
    }

    @Override
    public Boolean shouldOverrideLoad(Uri url) {
        if (!"journal-shell".equals(url.getScheme())) return null;

        String host = String.valueOf(url.getHost());
        switch (host) {
            case "connect-tailscale":
                askTailscaleToConnect();
                startPoll();
                break;
            case "open-tailscale":
                openTailscaleApp();
                break;
            case "retry":
                // A poll left running would reload the journal again, over anything typed since.
                stopPoll();
                loadJournal();
                break;
        }
        return true;
    }

    @Override
    protected void handleOnDestroy() {
        stopPoll();
    }

    // "MO,TU" from ISO weekdays.
    private String byDay(JSArray days) {
        StringJoiner names = new StringJoiner(",");
        for (int i = 0; i < days.length(); i++) {
            names.add(RULE_DAYS[days.optInt(i) - 1]);
        }
        return names.toString();
    }

    // Newer Tailscale has a no-UI activity for this; older versions only the receiver.
    private void askTailscaleToConnect() {
        Intent activity = new Intent(CONNECT_ACTION)
            .setClassName(TAILSCALE, TAILSCALE + ".AutomationActivity")
            .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
        try {
            getContext().startActivity(activity);
        } catch (ActivityNotFoundException | SecurityException e) {
            Intent broadcast = new Intent(CONNECT_ACTION).setClassName(TAILSCALE, TAILSCALE + ".IPNReceiver");
            getContext().sendBroadcast(broadcast);
        }
    }

    private void openTailscaleApp() {
        Intent intent = getContext().getPackageManager().getLaunchIntentForPackage(TAILSCALE);
        if (intent == null) {
            intent = new Intent(Intent.ACTION_VIEW, Uri.parse(PLAY_STORE_URL));
        }
        intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
        getContext().startActivity(intent);
    }

    private void writeDocument(PluginCall call, Uri uri, byte[] file) {
        ContentResolver resolver = getContext().getContentResolver();

        try (OutputStream out = resolver.openOutputStream(uri)) {
            if (out == null) throw new IOException("No stream for " + uri);
            out.write(file);
        } catch (IOException | RuntimeException e) {
            deleteDocument(uri);
            call.reject("Couldn't write the file. Try again", e);
            return;
        }

        call.resolve();
    }

    // "Save as" creates the document before anything is written to it.
    private void deleteDocument(Uri uri) {
        try {
            DocumentsContract.deleteDocument(getContext().getContentResolver(), uri);
        } catch (FileNotFoundException | RuntimeException e) {
            // Best effort: not every storage provider can delete, and an empty file is harmless.
        }
    }

    private void loadJournal() {
        getBridge().getWebView().loadUrl(getBridge().getAppUrl());
    }

    private void startPoll() {
        if (poll != null) return;

        poll = new Thread(this::waitForJournal);
        poll.start();
    }

    private void stopPoll() {
        if (poll == null) return;

        poll.interrupt();
        poll = null;
    }

    // Loads the journal once it answers, or after giving up, which brings the error page back.
    private void waitForJournal() {
        Thread self = Thread.currentThread();
        long deadline = SystemClock.elapsedRealtime() + GIVE_UP_MS;

        try {
            while (!isJournalUp() && SystemClock.elapsedRealtime() < deadline) {
                Thread.sleep(POLL_INTERVAL_MS);
            }
        } catch (InterruptedException e) {
            return;
        }

        getActivity().runOnUiThread(() -> {
            // Stopped while this was queued.
            if (poll != self) return;

            poll = null;
            loadJournal();
        });
    }

    private boolean isJournalUp() {
        Uri health = Uri.parse(getBridge().getAppUrl()).buildUpon().path("/api/health").clearQuery().fragment(null).build();

        HttpURLConnection connection = null;
        try {
            connection = (HttpURLConnection) new URL(health.toString()).openConnection();
            connection.setConnectTimeout(REQUEST_TIMEOUT_MS);
            connection.setReadTimeout(REQUEST_TIMEOUT_MS);
            return connection.getResponseCode() == HttpURLConnection.HTTP_OK;
        } catch (IOException e) {
            return false;
        } finally {
            if (connection != null) connection.disconnect();
        }
    }
}
