package com.brc.finance;

import android.Manifest;
import android.annotation.SuppressLint;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.content.Context;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.os.Build;
import android.os.Bundle;
import android.provider.Settings;
import android.webkit.JavascriptInterface;
import android.webkit.WebChromeClient;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.Toast;

import androidx.appcompat.app.AppCompatActivity;
import androidx.core.app.ActivityCompat;
import androidx.core.app.NotificationCompat;
import androidx.core.content.ContextCompat;

public class MainActivity extends AppCompatActivity {

    private static final String CHANNEL_ID = "brc_finance_alerts";
    private static final String EXPECTED_PACKAGE = "com.brc.finance";
    private WebView webView;

    @SuppressLint("SetJavaScriptEnabled")
    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);

        // 1. Proteksi Anti-Clone (Paket & jalur penyimpanan)
        if (isClonedOrTampered()) {
            Toast.makeText(this, "Akses ditolak: Aplikasi terdeteksi hasil clone/modifikasi.", Toast.LENGTH_LONG).show();
            finishAffinity();
            return;
        }

        // 2. Sengaja TANPA FLAG_SECURE agar pengguna bebas screenshot & share ke status
        createNotificationChannel();
        requestNotificationPermission();

        // 3. Setup WebView
        webView = new WebView(this);
        WebSettings settings = webView.getSettings();
        settings.setJavaScriptEnabled(true);
        settings.setDomStorageEnabled(true);
        settings.setDatabaseEnabled(true);
        settings.setAllowFileAccess(true);
        settings.setAllowContentAccess(true);
        settings.setCacheMode(WebSettings.LOAD_DEFAULT);

        webView.setWebViewClient(new WebViewClient());
        webView.setWebChromeClient(new WebChromeClient());
        webView.addJavascriptInterface(new BrcBridge(this), "BRCAndroid");

        setContentView(webView);
        webView.loadUrl("file:///android_asset/index.html");
    }

    private boolean isClonedOrTampered() {
        try {
            if (!EXPECTED_PACKAGE.equals(getPackageName())) {
                return true;
            }
            String path = getFilesDir().getAbsolutePath().toLowerCase();
            String[] badSignatures = {
                "dual", "parallel", "virtual", "clone", "multiapp", "lbe", "dkplugin", "sandbox", "999"
            };
            for (String sig : badSignatures) {
                if (path.contains(sig)) {
                    return true;
                }
            }
            return false;
        } catch (Exception e) {
            return false;
        }
    }

    private void createNotificationChannel() {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            NotificationChannel channel = new NotificationChannel(
                CHANNEL_ID,
                "Peringatan Boros BRC Finance",
                NotificationManager.IMPORTANCE_HIGH
            );
            channel.setDescription("Notifikasi otomatis saat pengeluaran melewati batas aman");
            NotificationManager manager = getSystemService(NotificationManager.class);
            if (manager != null) {
                manager.createNotificationChannel(channel);
            }
        }
    }

    private void requestNotificationPermission() {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
            if (ContextCompat.checkSelfPermission(this, Manifest.permission.POST_NOTIFICATIONS)
                    != PackageManager.PERMISSION_GRANTED) {
                ActivityCompat.requestPermissions(
                    this,
                    new String[]{Manifest.permission.POST_NOTIFICATIONS},
                    101
                );
            }
        }
    }

    @Override
    public void onBackPressed() {
        if (webView != null && webView.canGoBack()) {
            webView.goBack();
        } else {
            super.onBackPressed();
        }
    }

    public static class BrcBridge {
        private final Context context;

        BrcBridge(Context ctx) {
            this.context = ctx;
        }

        @JavascriptInterface
        public String getDeviceId() {
            try {
                String id = Settings.Secure.getString(
                    context.getContentResolver(),
                    Settings.Secure.ANDROID_ID
                );
                return (id != null && !id.isEmpty()) ? "BRC-" + id.toUpperCase() : "BRC-UNKNOWN";
            } catch (Exception e) {
                return "BRC-UNKNOWN";
            }
        }

        @JavascriptInterface
        public void showNotification(String title, String message) {
            NotificationManager manager =
                (NotificationManager) context.getSystemService(Context.NOTIFICATION_SERVICE);
            if (manager == null) return;

            NotificationCompat.Builder builder = new NotificationCompat.Builder(context, CHANNEL_ID)
                .setSmallIcon(android.R.drawable.ic_dialog_alert)
                .setContentTitle(title)
                .setContentText(message)
                .setStyle(new NotificationCompat.BigTextStyle().bigText(message))
                .setPriority(NotificationCompat.PRIORITY_HIGH)
                .setAutoCancel(true);

            int notifId = (int) (System.currentTimeMillis() & 0xFFFFFFF);
            manager.notify(notifId, builder.build());
        }

        @JavascriptInterface
        public void shareText(String text) {
            Intent sendIntent = new Intent(Intent.ACTION_SEND);
            sendIntent.putExtra(Intent.EXTRA_TEXT, text);
            sendIntent.setType("text/plain");
            Intent shareIntent = Intent.createChooser(sendIntent, "Bagikan Skor BRC Finance");
            shareIntent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
            context.startActivity(shareIntent);
        }

        @JavascriptInterface
        public String getAppVersion() {
            return "1.0.0";
        }
    }
}
