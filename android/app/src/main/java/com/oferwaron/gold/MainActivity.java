package com.oferwaron.gold;

import android.os.Bundle;
import com.getcapacitor.BridgeActivity;
import java.lang.ref.WeakReference;

public class MainActivity extends BridgeActivity {

    // Read by AlertMessagingService (no notification while the app is on screen -
    // the in-app pop-ups show the alert) and ExitReceiver ("Exit app" button)
    private static WeakReference<MainActivity> current = new WeakReference<>(null);
    private static volatile boolean inForeground = false;

    static boolean isInForeground() {
        return inForeground;
    }

    // "Exit app" on a notification: close the app and remove it from recents
    static void exitIfRunning() {
        MainActivity activity = current.get();
        if (activity != null) {
            activity.runOnUiThread(activity::finishAndRemoveTask);
        }
    }

    @Override
    public void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        current = new WeakReference<>(this);
    }

    @Override
    public void onResume() {
        super.onResume();
        inForeground = true;
    }

    @Override
    public void onPause() {
        inForeground = false;
        super.onPause();
    }
}
