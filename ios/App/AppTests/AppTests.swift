import StoreKit
import StoreKitTest
import WebKit
import XCTest

// Runs inside the real app on a simulator and drives its web view, with Apple's local StoreKit
// test server standing in for the App Store (no account, no money).
@MainActor
final class AppTests: XCTestCase {
    private var session: SKTestSession!

    override func setUp() async throws {
        session = try SKTestSession(configurationFileNamed: "UnmetPlus")
        session.resetToDefaultState()
        session.disableDialogs = true
        session.clearTransactions()
        // The simulator's test store can take a moment to answer the first time.
        for _ in 0..<20 where try await Product.products(for: ["unmet_plus_monthly"]).isEmpty {
            try await Task.sleep(nanoseconds: 1_000_000_000)
        }
    }

    private func webView() throws -> WKWebView {
        func find(_ view: UIView) -> WKWebView? {
            (view as? WKWebView) ?? view.subviews.lazy.compactMap(find).first
        }
        let windows = UIApplication.shared.connectedScenes.compactMap { $0 as? UIWindowScene }.flatMap(\.windows)
        return try XCTUnwrap(windows.lazy.compactMap(find).first, "no web view")
    }

    @discardableResult
    private func js(_ code: String) async throws -> Any? {
        try await webView().callAsyncJavaScript(code, arguments: [:], in: nil, contentWorld: .page)
    }

    private func wait(_ condition: String, _ what: String, seconds: Double = 25) async throws {
        let end = Date().addingTimeInterval(seconds)
        while Date() < end {
            if let ok = try? await js("return !!(\(condition))") as? Bool, ok { return }
            try await Task.sleep(nanoseconds: 250_000_000)
        }
        let page = try? await js("return document.body.innerText.slice(0, 1500)") as? String
        XCTFail("timed out: \(what)\n\(page ?? "")")
        throw XCTSkip("stopped after: \(what)")
    }

    private func openHome() async throws {
        try await wait("document.querySelector('#nameForm, .bottom-nav')", "app starts")
        try await js("if (document.querySelector('.bottom-nav')) location.hash = '#/'")
        try await js("""
            const input = document.querySelector('#nameForm #nameInput');
            if (input) { input.value = 'Test'; document.querySelector('#startBtn').click(); }
            """)
        try await wait("document.querySelector('.circles')", "home shows the circles")
    }

    private func openPlus() async throws {
        try await js("location.hash = '#/settings'")
        try await wait("document.querySelector('#plusBtn')", "settings show Unmet+")
        try await js("document.querySelector('#plusBtn').click()")
    }

    // Must hold after a reload too, which clears what the app had told the page.
    func testPageKnowsTheRoomForTheClock() async throws {
        try await openHome()
        for step in ["launch", "reload"] {
            let read = "parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--native-top'))"
            try await wait("\(read) >= 20 && document.querySelector('.topbar')", "top room after \(step)")
            let seen = try await js("return \(read) + ' px from the app, bar padding ' + getComputedStyle(document.querySelector('.topbar')).paddingTop")
            print("TOPBAR \(step): \(seen ?? "-")")
            if step == "launch" {
                try await js("setTimeout(() => location.reload(), 0)")
                try await Task.sleep(nanoseconds: 1_000_000_000)
            }
        }
    }

    func testDataSurvivesLosingWebStorage() async throws {
        try await openHome()
        let file = FileManager.default.urls(for: .libraryDirectory, in: .userDomainMask)[0].appendingPathComponent("unmet-data.json")
        try await Task.sleep(nanoseconds: 2_000_000_000)
        XCTAssertTrue(try String(contentsOf: file, encoding: .utf8).contains("unmet_profile"))
        try await js("localStorage.removeItem('unmet_profile'); setTimeout(() => location.reload(), 0)")
        try await Task.sleep(nanoseconds: 1_000_000_000)
        try await wait("document.querySelector('.circles') && localStorage.getItem('unmet_profile')", "data is put back")
    }

    func testAppleOffersBothPlans() async throws {
        let products = try await Product.products(for: ["unmet_plus_monthly", "unmet_plus_yearly"])
        XCTAssertEqual(products.map(\.displayPrice).count, 2, "prices: \(products.map(\.displayPrice))")
        print("PRICES error: none \(products.map { "\($0.id) \($0.displayPrice)" })")
    }

    func testBuyMonthly() async throws {
        try await openHome()
        try await openPlus()
        try await wait("document.querySelectorAll('.plus-plan').length === 2", "two plans load")
        let text = try await js("return document.querySelector('.plus-plans').innerText") as? String ?? ""
        XCTAssertTrue(text.contains("21.99") && text.contains("149.99"), text)
        try await js("document.querySelector('[data-plan=monthly]').click(); document.querySelector('#plusBuy').click()")
        try await wait("document.querySelector('.plus-active')", "the purchase turns Unmet+ on")
        XCTAssertEqual(session.allTransactions().map(\.productIdentifier), ["unmet_plus_monthly"])

        // A refund from Apple turns it off again without anyone touching the app.
        let id = try XCTUnwrap(session.allTransactions().first?.identifier)
        try session.refundTransaction(identifier: id)
        try await wait("!document.querySelector('.plus-active') && document.querySelector('.plus-plans')", "a refund turns Unmet+ off")
    }

    func testRestoreWithoutPurchaseAndFailedPurchase() async throws {
        try await openHome()
        try await openPlus()
        try await wait("document.querySelector('#plusBuy')", "plans load")
        try await js("document.querySelector('#plusRestore').click()")
        try await wait("document.querySelector('#plusMessage')", "restore answers")
        session.failTransactionsEnabled = true
        try await js("document.querySelector('#plusBuy').click()")
        try await wait("document.querySelector('#plusMessage') && !document.querySelector('#plusBuy').disabled", "a failed purchase is explained")
        let active = try await js("return !!document.querySelector('.plus-active')") as? Bool
        XCTAssertEqual(active, false)
    }
}
