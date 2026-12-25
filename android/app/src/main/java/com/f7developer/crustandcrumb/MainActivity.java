package com.f7developer.crustandcrumb;

import android.os.Bundle;
import android.webkit.WebSettings;
import android.webkit.WebView;
import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {
    @Override
    public void onCreate(Bundle savedInstanceState) {
        // Register custom F7 Developer Google Play Billing (USD 4.99 Remove Ads) + In-App Review plugin
        registerPlugin(F7NativePlayPlugin.class);
        super.onCreate(savedInstanceState);

        // Ensure smooth hardware-accelerated WebGL2 & silent F7 splash video autoplay
        if (this.bridge != null && this.bridge.getWebView() != null) {
            WebView webView = this.bridge.getWebView();
            WebSettings settings = webView.getSettings();
            settings.setMediaPlaybackRequiresUserGesture(false);
            settings.setDomStorageEnabled(true);
            webView.setBackgroundColor(0xFFFBF3E4);
        }
    }
}
