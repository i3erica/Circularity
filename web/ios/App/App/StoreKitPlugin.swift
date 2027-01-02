import Foundation
import StoreKit
import Capacitor

/// Zero-tracking StoreKit 2 Capacitor plugin for Circularity Supporter unlocks.
/// Uses Apple's on-device JWS transaction verification only — no external servers
/// or third-party analytics SDKs.
@objc(StoreKitPlugin)
public class StoreKitPlugin: CAPPlugin, CAPBridgedPlugin {
    public let identifier = "StoreKitPlugin"
    public let jsName = "StoreKit"
    public let pluginMethods: [CAPPluginMethod] = [
        CAPPluginMethod(name: "getProducts", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "purchase", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "restorePurchases", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "getActiveEntitlements", returnType: CAPPluginReturnPromise),
    ]

    public static let productIds: [String] = [
        "com.i3erica.circularity.supporter.monthly",
        "com.i3erica.circularity.supporter.yearly",
        "com.i3erica.circularity.supporter.lifetime",
    ]

    private var updatesTask: Task<Void, Never>?

    public override func load() {
        super.load()
        updatesTask = listenForTransactions()
    }

    deinit {
        updatesTask?.cancel()
    }

    private func listenForTransactions() -> Task<Void, Never> {
        Task.detached { [weak self] in
            for await result in Transaction.updates {
                if case .verified(let transaction) = result {
                    await transaction.finish()
                    if let self = self {
                        await self.emitEntitlementUpdate()
                    }
                }
            }
        }
    }

    @MainActor
    private func emitEntitlementUpdate() {
        Task {
            let active = await currentActiveProductIds()
            notifyListeners("entitlementsUpdated", data: [
                "supporter": !active.isEmpty,
                "activeProductIds": active,
            ])
        }
    }

    private func currentActiveProductIds() async -> [String] {
        var active: [String] = []
        for await result in Transaction.currentEntitlements {
            if case .verified(let transaction) = result {
                if Self.productIds.contains(transaction.productID),
                   transaction.revocationDate == nil {
                    active.append(transaction.productID)
                }
            }
        }
        return active
    }

    @objc func getProducts(_ call: CAPPluginCall) {
        let requested = call.getArray("productIds", String.self) ?? Self.productIds
        Task {
            do {
                let products = try await Product.products(for: requested)
                let sorted = products.sorted { $0.price < $1.price }
                let mapped: [[String: Any]] = sorted.map { product in
                    var info: [String: Any] = [
                        "id": product.id,
                        "displayName": product.displayName,
                        "description": product.description,
                        "displayPrice": product.displayPrice,
                        "type": Self.productTypeLabel(product.type),
                    ]
                    if let sub = product.subscription {
                        info["periodUnit"] = String(describing: sub.subscriptionPeriod.unit)
                        info["periodValue"] = sub.subscriptionPeriod.value
                    }
                    return info
                }
                call.resolve(["products": mapped])
            } catch {
                call.reject("Unable to load App Store products.", nil, error)
            }
        }
    }

    @objc func purchase(_ call: CAPPluginCall) {
        guard let productId = call.getString("productId"),
              Self.productIds.contains(productId) else {
            call.reject("Unknown product identifier.")
            return
        }

        Task {
            do {
                let products = try await Product.products(for: [productId])
                guard let product = products.first else {
                    call.reject("Product is not available in this storefront.")
                    return
                }

                let result = try await product.purchase()
                switch result {
                case .success(let verification):
                    switch verification {
                    case .verified(let transaction):
                        await transaction.finish()
                        let active = await currentActiveProductIds()
                        call.resolve([
                            "status": "purchased",
                            "productId": transaction.productID,
                            "supporter": true,
                            "activeProductIds": active,
                        ])
                    case .unverified(_, let error):
                        call.reject("Purchase could not be verified by StoreKit.", nil, error)
                    }
                case .pending:
                    call.resolve([
                        "status": "pending",
                        "supporter": false,
                    ])
                case .userCancelled:
                    call.resolve([
                        "status": "cancelled",
                        "supporter": false,
                    ])
                @unknown default:
                    call.reject("Unexpected purchase result.")
                }
            } catch {
                call.reject("Purchase failed.", nil, error)
            }
        }
    }

    @objc func restorePurchases(_ call: CAPPluginCall) {
        Task {
            do {
                try await AppStore.sync()
                let active = await currentActiveProductIds()
                call.resolve([
                    "supporter": !active.isEmpty,
                    "activeProductIds": active,
                ])
            } catch {
                call.reject("Could not restore App Store purchases.", nil, error)
            }
        }
    }

    @objc func getActiveEntitlements(_ call: CAPPluginCall) {
        Task {
            let active = await currentActiveProductIds()
            call.resolve([
                "supporter": !active.isEmpty,
                "activeProductIds": active,
            ])
        }
    }

    private static func productTypeLabel(_ type: Product.ProductType) -> String {
        switch type {
        case .autoRenewable:
            return "subscription"
        case .nonConsumable:
            return "lifetime"
        case .consumable:
            return "consumable"
        case .nonRenewable:
            return "non_renewable"
        default:
            return "other"
        }
    }
}
