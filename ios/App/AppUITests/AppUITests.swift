import StoreKitTest
import XCTest

// Uses the app the way a person would, with taps. CI records the screen while this runs.
@MainActor
final class AppUITests: XCTestCase {
    private var app: XCUIApplication!
    private var session: SKTestSession!
    private let springboard = XCUIApplication(bundleIdentifier: "com.apple.springboard")

    override func setUp() async throws {
        continueAfterFailure = false
        session = try SKTestSession(configurationFileNamed: "UnmetPlus")
        session.resetToDefaultState()
        session.clearTransactions()
        app = XCUIApplication()
        app.launch()
    }

    private func shot(_ name: String) {
        let a = XCTAttachment(screenshot: XCUIScreen.main.screenshot())
        a.name = name
        a.lifetime = .keepAlways
        add(a)
    }

    private func button(_ label: String) -> XCUIElement {
        app.webViews.buttons.matching(NSPredicate(format: "label CONTAINS %@", label)).firstMatch
    }

    private func pause(_ s: Double = 1.5) { Thread.sleep(forTimeInterval: s) }

    // Needs the demo data from tests/ios/demo-data.mjs in the app's Library folder.
    func testWalkthrough() throws {
        XCTAssertTrue(button("Calendar").waitForExistence(timeout: 40), app.debugDescription)
        pause(3)
        shot("1-home")
        button("Consistency").tap()
        pause(2.5)
        shot("2-circle-detail")
        button("Consistency").tap()
        app.swipeUp()
        pause()
        shot("3-day")
        button("Calendar").tap()
        pause(2)
        shot("4-calendar")
        button("Journal").tap()
        pause(2)
        shot("5-journal")
        button("Goals").tap()
        pause(2)
        shot("6-goals")

        button("Settings").tap()
        XCTAssertTrue(button("See plans").waitForExistence(timeout: 10), app.debugDescription)
        pause()
        shot("7-settings")
        button("See plans").tap()
        // The simulator's test store can take a moment to answer the first time.
        for _ in 0..<4 where !button("Subscribe").waitForExistence(timeout: 8) {
            if button("Try again").exists { button("Try again").tap() }
        }
        XCTAssertTrue(button("Subscribe").exists, app.debugDescription)
        pause(2)
        shot("8-unmet-plus")
        button("Subscribe").tap()
        // Apple's sheet belongs to another process, which differs between iOS versions.
        let hosts = [springboard, app!] + ["com.apple.AMSUIPaymentViewService", "com.apple.ios.StoreKitUIService", "com.apple.PassbookUIService"].map { XCUIApplication(bundleIdentifier: $0) }
        let confirm = NSPredicate(format: "label IN {'Subscribe', 'Confirm', 'Purchase', 'OK', 'Double Click to Subscribe'}")
        let end = Date().addingTimeInterval(40)
        var seen = false
        while Date() < end, !button("Manage subscription").exists {
            for host in hosts where host.state == .runningForeground || host.state == .runningBackground {
                let found = host.buttons.matching(confirm).allElementsBoundByIndex.last { $0.isHittable && $0.isEnabled }
                guard let found else { continue }
                if !seen { pause(1.5); shot("9-apple-payment"); seen = true }
                print("PAY error: none, tapped \(found.label) in \(host)")
                found.tap()
                pause(2.5)
                break
            }
            pause(1)
        }
        if !seen { shot("9-apple-payment"); hosts.forEach { print("PAY error: host \($0) state \($0.state.rawValue)") } }
        shot("10-after-payment")
        XCTAssertTrue(button("Manage subscription").waitForExistence(timeout: 20), app.debugDescription)
        shot("11-active")
    }

    // On iOS 27 the top bar once opened underneath the clock, where Settings can't be tapped.
    func testTopBarStaysBelowTheClock() throws {
        for i in 1...6 {
            if i > 1 { app.terminate(); app.launch() }
            XCTAssertTrue(button("Settings").waitForExistence(timeout: 40), app.debugDescription)
            pause(1)
            let y = button("Settings").frame.minY
            print("TOPBAR launch \(i): Settings starts at \(y)")
            if y < 50 { shot("top-bar-under-clock") }
            XCTAssertGreaterThanOrEqual(y, 50, "launch \(i)")
        }
        button("Settings").tap()
        XCTAssertTrue(button("See plans").waitForExistence(timeout: 10), app.debugDescription)
    }

    func testReminders() throws {
        XCTAssertTrue(button("Settings").waitForExistence(timeout: 40), app.debugDescription)
        button("Settings").tap()
        let toggle = app.webViews.descendants(matching: .any).matching(NSPredicate(format: "label CONTAINS 'Remind me about my habits' AND (elementType == %d OR elementType == %d)", XCUIElement.ElementType.switch.rawValue, XCUIElement.ElementType.checkBox.rawValue)).firstMatch
        XCTAssertTrue(toggle.waitForExistence(timeout: 10), app.debugDescription)
        // Clear of the bottom bar, not just on screen.
        for _ in 0..<8 where toggle.frame.maxY > app.frame.height * 0.75 { app.swipeUp(velocity: .slow); pause(1) }
        shot("11b-reminders")
        toggle.tap()
        let allow = springboard.buttons["Allow"]
        XCTAssertTrue(allow.waitForExistence(timeout: 10), "no permission question")
        shot("12-permission")
        allow.tap()
        let test = button("Send a test")
        XCTAssertTrue(test.waitForExistence(timeout: 10), app.debugDescription)
        test.tap()
        XCUIDevice.shared.press(.home) // the reminder must arrive with the app in the background
        let banner = springboard.descendants(matching: .any).matching(NSPredicate(format: "label CONTAINS[c] 'Reminders are working'")).firstMatch
        let arrived = banner.waitForExistence(timeout: 15)
        shot("13-reminder")
        XCTAssertTrue(arrived, "no reminder on screen")
    }
}
