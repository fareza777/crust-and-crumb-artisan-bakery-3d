package com.f7developer.crustandcrumb;

import android.app.Activity;
import androidx.annotation.NonNull;

import com.android.billingclient.api.AcknowledgePurchaseParams;
import com.android.billingclient.api.BillingClient;
import com.android.billingclient.api.BillingClientStateListener;
import com.android.billingclient.api.BillingFlowParams;
import com.android.billingclient.api.BillingResult;
import com.android.billingclient.api.ProductDetails;
import com.android.billingclient.api.Purchase;
import com.android.billingclient.api.PurchasesUpdatedListener;
import com.android.billingclient.api.QueryProductDetailsParams;
import com.android.billingclient.api.QueryPurchasesParams;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import com.google.android.gms.tasks.Task;
import com.google.android.play.core.review.ReviewInfo;
import com.google.android.play.core.review.ReviewManager;
import com.google.android.play.core.review.ReviewManagerFactory;

import java.util.Collections;
import java.util.List;

/**
 * F7 Developer Native Google Play Bridge:
 *  - Non-Consumable Remove Ads IAP (remove_ads_forever @ USD 4.99) via Google Play Billing 7.1.1
 *  - Restore Purchases via BillingClient.queryPurchasesAsync
 *  - Native Rate App via Google Play In-App Review API 2.0.2
 */
@CapacitorPlugin(name = "F7NativePlay")
public class F7NativePlayPlugin extends Plugin implements PurchasesUpdatedListener {

    private BillingClient billingClient;
    private PluginCall pendingPurchaseCall;
    private String pendingProductId = "remove_ads_forever";

    private void ensureBillingConnected(Runnable onReady, PluginCall failCall) {
        if (billingClient == null) {
            billingClient = BillingClient.newBuilder(getContext())
                .setListener(this)
                .enablePendingPurchases(
                    com.android.billingclient.api.PendingPurchasesParams.newBuilder()
                        .enableOneTimeProducts()
                        .build()
                )
                .build();
        }
        if (billingClient.isReady()) {
            onReady.run();
            return;
        }
        billingClient.startConnection(new BillingClientStateListener() {
            @Override
            public void onBillingSetupFinished(@NonNull BillingResult result) {
                if (result.getResponseCode() == BillingClient.BillingResponseCode.OK) {
                    onReady.run();
                } else if (failCall != null) {
                    JSObject ret = new JSObject();
                    ret.put("purchased", false);
                    ret.put("message", "Google Play Billing unavailable (" + result.getDebugMessage() + ")");
                    failCall.resolve(ret);
                }
            }

            @Override
            public void onBillingServiceDisconnected() {
                // Reconnects lazily on next call
            }
        });
    }

    @PluginMethod
    public void purchaseRemoveAds(PluginCall call) {
        String productId = call.getString("productId", "remove_ads_forever");
        pendingProductId = productId;
        pendingPurchaseCall = call;

        ensureBillingConnected(() -> {
            QueryProductDetailsParams.Product product = QueryProductDetailsParams.Product.newBuilder()
                .setProductId(productId)
                .setProductType(BillingClient.ProductType.INAPP)
                .build();
            QueryProductDetailsParams params = QueryProductDetailsParams.newBuilder()
                .setProductList(Collections.singletonList(product))
                .build();

            billingClient.queryProductDetailsAsync(params, (billingResult, productDetailsList) -> {
                if (billingResult.getResponseCode() != BillingClient.BillingResponseCode.OK
                        || productDetailsList == null || productDetailsList.isEmpty()) {
                    JSObject ret = new JSObject();
                    ret.put("purchased", false);
                    ret.put("message", "Remove Ads product is configured for Google Play release builds.");
                    if (pendingPurchaseCall != null) {
                        pendingPurchaseCall.resolve(ret);
                        pendingPurchaseCall = null;
                    }
                    return;
                }

                ProductDetails details = productDetailsList.get(0);
                BillingFlowParams.ProductDetailsParams pdParams = BillingFlowParams.ProductDetailsParams.newBuilder()
                    .setProductDetails(details)
                    .build();
                BillingFlowParams flowParams = BillingFlowParams.newBuilder()
                    .setProductDetailsParamsList(Collections.singletonList(pdParams))
                    .build();

                Activity act = getActivity();
                if (act != null) {
                    act.runOnUiThread(() -> billingClient.launchBillingFlow(act, flowParams));
                }
            });
        }, call);
    }

    @Override
    public void onPurchasesUpdated(@NonNull BillingResult billingResult, List<Purchase> purchases) {
        if (pendingPurchaseCall == null) return;
        JSObject ret = new JSObject();

        if (billingResult.getResponseCode() == BillingClient.BillingResponseCode.OK && purchases != null) {
            boolean owned = false;
            for (Purchase p : purchases) {
                if (p.getProducts().contains(pendingProductId)
                        && p.getPurchaseState() == Purchase.PurchaseState.PURCHASED) {
                    owned = true;
                    acknowledgeIfNeeded(p);
                }
            }
            ret.put("purchased", owned);
            ret.put("message", owned ? "Remove Ads activated permanently!" : "Purchase pending.");
        } else if (billingResult.getResponseCode() == BillingClient.BillingResponseCode.ITEM_ALREADY_OWNED) {
            ret.put("purchased", true);
            ret.put("message", "Remove Ads already owned and restored!");
        } else {
            ret.put("purchased", false);
            ret.put("message", "Purchase cancelled.");
        }

        pendingPurchaseCall.resolve(ret);
        pendingPurchaseCall = null;
    }

    private void acknowledgeIfNeeded(Purchase purchase) {
        if (!purchase.isAcknowledged() && billingClient != null) {
            AcknowledgePurchaseParams params = AcknowledgePurchaseParams.newBuilder()
                .setPurchaseToken(purchase.getPurchaseToken())
                .build();
            billingClient.acknowledgePurchase(params, r -> {});
        }
    }

    @PluginMethod
    public void restorePurchases(PluginCall call) {
        String productId = call.getString("productId", "remove_ads_forever");
        ensureBillingConnected(() -> {
            QueryPurchasesParams params = QueryPurchasesParams.newBuilder()
                .setProductType(BillingClient.ProductType.INAPP)
                .build();
            billingClient.queryPurchasesAsync(params, (billingResult, purchases) -> {
                boolean owned = false;
                if (billingResult.getResponseCode() == BillingClient.BillingResponseCode.OK && purchases != null) {
                    for (Purchase p : purchases) {
                        if (p.getProducts().contains(productId)
                                && p.getPurchaseState() == Purchase.PurchaseState.PURCHASED) {
                            owned = true;
                            acknowledgeIfNeeded(p);
                        }
                    }
                }
                JSObject ret = new JSObject();
                ret.put("purchased", owned);
                ret.put("message", owned
                    ? "Remove Ads purchase restored from Google Play!"
                    : "No previous Remove Ads purchase found.");
                call.resolve(ret);
            });
        }, call);
    }

    @PluginMethod
    public void requestInAppReview(PluginCall call) {
        Activity act = getActivity();
        if (act == null) {
            JSObject ret = new JSObject();
            ret.put("launched", false);
            call.resolve(ret);
            return;
        }
        ReviewManager manager = ReviewManagerFactory.create(act);
        Task<ReviewInfo> request = manager.requestReviewFlow();
        request.addOnCompleteListener(task -> {
            if (task.isSuccessful()) {
                ReviewInfo reviewInfo = task.getResult();
                Task<Void> flow = manager.launchReviewFlow(act, reviewInfo);
                flow.addOnCompleteListener(f -> {
                    JSObject ret = new JSObject();
                    ret.put("launched", true);
                    call.resolve(ret);
                });
            } else {
                JSObject ret = new JSObject();
                ret.put("launched", false);
                call.resolve(ret);
            }
        });
    }
}
