import Capacitor

/// Custom bridge view controller that registers Circularity's local StoreKit 2 plugin
/// without modifying the CLI-managed CapApp-SPM Package.swift.
class CircularityBridgeViewController: CAPBridgeViewController {
    override func capacitorDidLoad() {
        bridge?.registerPluginInstance(StoreKitPlugin())
    }
}
