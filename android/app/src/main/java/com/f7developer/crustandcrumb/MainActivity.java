package com.f7developer.crustandcrumb;

import android.graphics.Color;
import android.os.Bundle;
import android.view.View;
import android.view.ViewGroup;
import android.webkit.WebSettings;
import android.webkit.WebView;
import androidx.core.graphics.Insets;
import androidx.core.view.ViewCompat;
import androidx.core.view.WindowCompat;
import androidx.core.view.WindowInsetsCompat;
import androidx.core.view.WindowInsetsControllerCompat;
import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {
    @Override
    public void onCreate(Bundle savedInstanceState) {
        // Register custom F7 Developer Google Play Billing (USD 4.99 Remove Ads) + In-App Review plugin
        registerPlugin(F7NativePlayPlugin.class);
        super.onCreate(savedInstanceState);

        // Configure crisp dark status-bar icons on warm sunlit cream default Light Mode
        WindowCompat.setDecorFitsSystemWindows(getWindow(), false);
        getWindow().setStatusBarColor(Color.parseColor("#F6ECDB"));
        getWindow().setNavigationBarColor(Color.parseColor("#2A180D"));
        WindowInsetsControllerCompat controller = WindowCompat.getInsetsController(getWindow(), getWindow().getDecorView());
        if (controller != null) {
            controller.setAppearanceLightStatusBars(true);
            controller.setAppearanceLightNavigationBars(false);
        }

        // Apply exact native Android 15/16 system bar margins to the root content container so
        // Splash 1, Splash 2, Onboarding, HUD, and AdMob Banner NEVER overlap status bar or nav bar!
        View contentView = findViewById(android.R.id.content);
        if (contentView != null) {
            contentView.setBackgroundColor(Color.parseColor("#F6ECDB"));
            ViewCompat.setOnApplyWindowInsetsListener(contentView, (v, windowInsets) -> {
                Insets bars = windowInsets.getInsets(
                    WindowInsetsCompat.Type.systemBars() | WindowInsetsCompat.Type.displayCutout()
                );
                v.setPadding(bars.left, bars.top, bars.right, bars.bottom);
                return WindowInsetsCompat.CONSUMED;
            });
            ViewCompat.requestApplyInsets(contentView);
        }

        // Ensure smooth hardware-accelerated WebGL2 & silent F7 splash video autoplay
        if (this.bridge != null && this.bridge.getWebView() != null) {
            WebView webView = this.bridge.getWebView();
            WebSettings settings = webView.getSettings();
            settings.setMediaPlaybackRequiresUserGesture(false);
            settings.setDomStorageEnabled(true);
            webView.setBackgroundColor(Color.parseColor("#F6ECDB"));
            webView.setLayerType(View.LAYER_TYPE_HARDWARE, null);
            ViewGroup.LayoutParams lp = webView.getLayoutParams();
            if (lp != null) {
                lp.width = ViewGroup.LayoutParams.MATCH_PARENT;
                lp.height = ViewGroup.LayoutParams.MATCH_PARENT;
                webView.setLayoutParams(lp);
            }
        }
    }
}
