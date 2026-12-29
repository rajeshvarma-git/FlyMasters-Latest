package com.flymasters.app;

import android.os.Build;
import android.os.Bundle;
import android.view.View;
import androidx.core.graphics.Insets;
import androidx.core.view.ViewCompat;
import androidx.core.view.WindowInsetsCompat;
import com.getcapacitor.BridgeActivity;
import io.sentry.Sentry;
import io.sentry.SentryEvent;
import io.sentry.SentryLevel;
import io.sentry.protocol.Message;

public class MainActivity extends BridgeActivity {
    @Override
    public void onCreate(Bundle state) {
        // The WebView reports JS independently. Capture uncaught JVM errors without Android
        // device context, screenshots, thread dumps, logcat, exception strings or user fields.
        if (!BuildConfig.VITE_SENTRY_DSN_ANDROID.isEmpty() && !Sentry.isEnabled()) {
            io.sentry.android.core.SentryAndroid.init(getApplicationContext(), options -> {
                options.setEnableNdk(true);
                options.setEnableAutoSessionTracking(false);
                options.setAttachScreenshot(false);
                options.setAttachViewHierarchy(false);
                options.setDsn(BuildConfig.VITE_SENTRY_DSN_ANDROID);
                options.setEnvironment(BuildConfig.APP_ENV);
                options.setRelease(BuildConfig.GITHUB_SHA);
                options.setSendDefaultPii(false);
                options.setTracesSampleRate(0.1);
                options.setMaxBreadcrumbs(0);
                options.setBeforeSend((event, hint) -> {
                    SentryEvent clean = new SentryEvent();
                    clean.setEventId(event.getEventId());
                    clean.setEnvironment(BuildConfig.APP_ENV);
                    clean.setRelease(BuildConfig.GITHUB_SHA);
                    clean.setLevel(SentryLevel.ERROR);
                    clean.setTag("portal", "student");
                    if (event.getExceptions() != null) {
                        for (var exception : event.getExceptions()) {
                            exception.setValue(null);
                            if (exception.getStacktrace() != null && exception.getStacktrace().getFrames() != null) {
                                for (var frame : exception.getStacktrace().getFrames()) {
                                    frame.setAbsPath(null);
                                    frame.setVars(null);
                                }
                            }
                        }
                        clean.setExceptions(event.getExceptions());
                    }
                    Message message = new Message();
                    message.setFormatted("Android runtime failure");
                    clean.setMessage(message);
                    return clean;
                });
            });
        }
        super.onCreate(state);
        makeRoomForKeyboard();
    }

    /**
     * From Android 15 an app fills the whole screen, and an open keyboard covers it instead of making it
     * smaller. The box a student types in was then behind the keyboard. Here the page gives that space up.
     * Older versions do it themselves (adjustResize in the manifest).
     */
    private void makeRoomForKeyboard() {
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.VANILLA_ICE_CREAM) return;
        View content = findViewById(android.R.id.content);
        ViewCompat.setOnApplyWindowInsetsListener(content, (view, insets) -> {
            Insets keyboard = insets.getInsets(WindowInsetsCompat.Type.ime());
            Insets bars = insets.getInsets(WindowInsetsCompat.Type.systemBars());
            view.setPadding(0, 0, 0, Math.max(0, keyboard.bottom - bars.bottom));
            return insets;
        });
    }
}
