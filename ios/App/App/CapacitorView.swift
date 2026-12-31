import SwiftUI
import Capacitor

public struct CapacitorView: UIViewControllerRepresentable {
    public func makeUIViewController(context: Context) -> CAPBridgeViewController {
        UnmetViewController()
    }

    public func updateUIViewController(_ vc: CAPBridgeViewController, context: Context) {}
}

// Tells the page how much room the clock and the home bar need. The page normally learns this from
// CSS env(safe-area-inset-*), but on iOS 27 that can stay 0 after a launch, which put the top bar
// (with Settings) under the clock. native.css uses whichever value is larger.
final class UnmetViewController: CAPBridgeViewController {
    private var loading: NSKeyValueObservation?

    override func viewDidLoad() {
        super.viewDidLoad()
        // A page load starts with empty styles, so send the values again after each one.
        loading = webView?.observe(\.isLoading) { [weak self] _, _ in
            DispatchQueue.main.async { self?.sendInsets() }
        }
    }

    override func viewDidAppear(_ animated: Bool) {
        super.viewDidAppear(animated)
        sendInsets()
    }

    override func viewDidLayoutSubviews() {
        super.viewDidLayoutSubviews()
        sendInsets()
    }

    override func viewSafeAreaInsetsDidChange() {
        super.viewSafeAreaInsetsDidChange()
        sendInsets()
    }

    private func sendInsets() {
        guard let insets = view.window?.safeAreaInsets else { return }
        webView?.evaluateJavaScript("""
            document.documentElement.style.setProperty('--native-top', '\(insets.top)px');
            document.documentElement.style.setProperty('--native-bottom', '\(insets.bottom)px');
            """, completionHandler: nil)
    }
}
