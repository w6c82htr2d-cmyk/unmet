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
        XCTAssertTrue(button("Subscribe").waitForExistence(timeout: 20), app.debugDescription)
        pause(2)
        shot("8-unmet-plus")
        button("Subscribe").tap()
        pause(5)
        shot("9-apple-payment")
        print("SPRINGBOARD-TREE\n\(springboard.debugDescription)\nEND-TREE")
        print("APP-TREE\n\(app.debugDescription)\nEND-TREE")
        for label in ["Subscribe", "Confirm", "Purchase", "OK"] {
            for host in [app!, springboard] {
                let b = host.buttons.matching(NSPredicate(format: "label == %@", label)).allElementsBoundByIndex.last { $0.isHittable }
                if let b { b.tap(); pause(3); break }
            }
            if button("Manage subscription").exists { break }
        }
        shot("10-after-payment")
        XCTAssertTrue(button("Manage subscription").waitForExistence(timeout: 20), app.debugDescription)
        shot("11-active")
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
        let banner = springboard.otherElements.matching(NSPredicate(format: "label CONTAINS[c] 'Reminders are working'")).firstMatch
        XCTAssertTrue(banner.waitForExistence(timeout: 15), springboard.debugDescription)
        shot("13-reminder")
    }
}
