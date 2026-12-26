package com.f7developer.crustandcrumb;

import android.graphics.Color;
import android.os.Bundle;
import android.view.View;
import android.view.ViewGroup;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.widget.RelativeLayout;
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

        // Apply exact native Android 15/16 system bar padding to root content container so
        // Splash 1, Splash 2, HUD, and AdMob Banner NEVER overlap status bar or Android nav bar!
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

            // Prevent @capacitor-community/admob Android 15+ BannerExecutor from DOUBLE-APPLYING
            // bottomInset on top of contentView's already-safe bottom padding (which floated the
            // banner 47dp too high over the bottom wooden dock icons!).
            if (contentView instanceof ViewGroup && ((ViewGroup) contentView).getChildCount() > 0) {
                View firstChild = ((ViewGroup) contentView).getChildAt(0);
                if (firstChild instanceof ViewGroup) {
                    ViewGroup coordinator = (ViewGroup) firstChild;
                    coordinator.setOnHierarchyChangeListener(new ViewGroup.OnHierarchyChangeListener() {
                        @Override
                        public void onChildViewAdded(View parent, View child) {
                            if (child instanceof RelativeLayout) {
                                clampAdBannerMargin(child);
                                child.addOnLayoutChangeListener((v, l, t, r, b, ol, ot, or, ob) -> clampAdBannerMargin(v));
                            }
                        }

                        @Override
                        public void onChildViewRemoved(View parent, View child) {
                            // no-op
                        }
                    });
                }
            }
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

    private void clampAdBannerMargin(View adContainer) {
        ViewGroup.LayoutParams rawLp = adContainer.getLayoutParams();
        if (rawLp instanceof ViewGroup.MarginLayoutParams) {
            ViewGroup.MarginLayoutParams mlp = (ViewGroup.MarginLayoutParams) rawLp;
            if (mlp.bottomMargin != 0) {
                mlp.bottomMargin = 0;
                adContainer.post(() -> adContainer.setLayoutParams(mlp));
            }
        }
    }
}
